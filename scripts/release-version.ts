import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';

const conventionalHeader = /^([a-z][a-z0-9-]*)(?:\([^\r\n)]*\))?(!)?: .+/;
const versionPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

/**
 * Calculate the next release from commits since the latest stable tag.
 * @param currentVersion The current package version.
 * @param commits The commit messages since the latest tag.
 * @returns Whether to publish and the resulting version.
 */
export function releasePlan(currentVersion: string, commits: string[]): { eligible: boolean; version: string } {
	const version = versionPattern.exec(currentVersion);
	if (!version) {
		throw new Error(`Invalid package version: ${currentVersion}`);
	}

	let bump = 0;
	for (const commit of commits) {
		const [ firstLine = '', ...lines ] = commit.trim().split(/\r?\n/);
		const header = conventionalHeader.exec(firstLine);
		if (!header) { continue }

		const [ , type, breakingMarker ] = header;
		if (breakingMarker || lines.some((line) => /^BREAKING(?: |-)CHANGE:\s*\S/.test(line))) {
			bump = 3;
			break;
		}
		if (type === 'feat') { bump = Math.max(bump, 2) }
		if (type === 'fix' || type === 'perf' || type === 'revert') { bump = Math.max(bump, 1) }
	}

	if (bump === 0) { return { eligible: false, version: currentVersion } }

	const [ , major = '', minor = '', patch = '' ] = version;
	const next = [ Number(major), Number(minor), Number(patch) ];
	if (bump === 3) { next[0]++; next[1] = 0; next[2] = 0 }
	else if (bump === 2) { next[1]++; next[2] = 0 }
	else { next[2]++ }

	return { eligible: true, version: next.join('.') };
}

/** Read git history and write the release decision for GitHub Actions. */
export function writeReleasePlan(): void {
	/**
	 * Run git and return its output.
	 * @param args The git arguments.
	 * @returns The command output.
	 */
	const git = (args: string[]): string => execFileSync('git', args, { encoding: 'utf8' });
	const tags = git([ 'tag', '--merged', 'HEAD', '--list', 'v[0-9]*', '--sort=-version:refname' ]).trim().split('\n');
	const latestTag = tags.find((tag) => /^v\d+\.\d+\.\d+$/.test(tag));
	const range = latestTag ? [ `${latestTag}..HEAD` ] : [ 'HEAD' ];
	const commits = git([ 'log', ...range, '--format=%B%x00' ]).split('\0').filter((commit) => commit.trim());
	const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
	const plan = releasePlan(pkg.version, commits);
	const output = process.env['GITHUB_OUTPUT'];
	if (!output) { throw new Error('GITHUB_OUTPUT is required') }

	appendFileSync(output, `eligible=${plan.eligible}\nversion=${plan.version}\n`);
	console.log(plan.eligible ? `Release eligible: ${plan.version}` : 'No release-triggering commits since the latest tag.');
}

if (import.meta.main) { writeReleasePlan() }
