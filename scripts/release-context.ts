import { execFileSync } from 'node:child_process';

const conventionalHeader = /^([a-z][a-z0-9-]*)(?:\(([^)\r\n]+)\))?(!)?: (.+)/;
const groups: Record<string, string> = {
	feat: 'Features',
	fix: 'Bug Fixes',
	perf: 'Performance Improvements',
	revert: 'Reverts',
	docs: 'Documentation',
	style: 'Styles',
	chore: 'Chores',
	refactor: 'Code Refactoring',
	test: 'Tests',
	build: 'Build System',
	ci: 'Continuous Integration'
};

/** A commit as consumed by git-cliff's context replay. */
interface ContextCommit {
	id: string;
	message: string;
	raw_message: string;
	group: string;
	scope: string | null;
	links: never[];
	author: { name: string; email: string; timestamp: number };
	committer: { name: string; email: string; timestamp: number };
	merge_commit: boolean;
	github: object;
	gitlab: object;
	gitea: object;
	bitbucket: object;
	azure_devops: object;
}

/** A release as consumed by git-cliff's context replay. */
interface ContextRelease {
	version: string | null;
	commits: ContextCommit[];
	commit_id: string | null;
	timestamp: number | null;
	previous: ContextRelease | null;
	submodule_commits: object;
	github: { contributors: never[] };
	gitlab: { contributors: never[] };
	gitea: { contributors: never[] };
	bitbucket: { contributors: never[] };
	azure_devops: { contributors: never[] };
}

const emptyRemote = { contributors: [] };
const emptyContributor = { pr_labels: [], pr_numbers: [], is_first_time: false };

/**
 * Get the release group and scope using the same rules as cliff.toml.
 * @param message The full commit message.
 * @returns The changelog group and scope.
 */
function commitDetails(message: string): { group: string; scope: string | null } {
	const [ title = '', ...lines ] = message.trim().split(/\r?\n/);
	const header = conventionalHeader.exec(title);
	const breaking = Boolean(header?.[3]) || lines.some((line) => /^BREAKING[- ]CHANGE:\s*\S/.test(line));
	if (breaking) { return { group: 'Breaking Changes', scope: header?.[2] ?? null } }

	return { group: groups[header?.[1] ?? ''] ?? 'Other Changes', scope: header?.[2] ?? null };
}

/**
 * Construct a context release without recursively duplicating earlier history.
 * @param version The release tag.
 * @param commits The commits included in this release.
 * @param commitId The tagged commit.
 * @param timestamp The release timestamp.
 * @param previous The previous release tag.
 * @returns A git-cliff release object.
 */
function release(version: string | null, commits: ContextCommit[] = [], commitId: string | null = null, timestamp: number | null = null, previous: string | null = null): ContextRelease {
	return {
		version,
		commits,
		commit_id: commitId,
		timestamp,
		previous: previous ? release(previous) : null,
		submodule_commits: {},
		github: emptyRemote,
		gitlab: emptyRemote,
		gitea: emptyRemote,
		bitbucket: emptyRemote,
		azure_devops: emptyRemote
	};
}

/**
 * Collect Git history natively so libgit2 does not have to read a SHA-256 repository.
 * @param version The new release tag.
 * @param all Whether to include historical releases.
 * @param cwd The Git working directory.
 * @returns The git-cliff context, newest release first.
 */
export function releaseContext(version: string, all: boolean = false, cwd: string = process.cwd()): ContextRelease[] {
	/**
	 * Run Git in the requested working directory.
	 * @param args The Git arguments.
	 * @returns The command output.
	 */
	const git = (args: string[]): string => execFileSync('git', args, { cwd, encoding: 'utf8' });
	const tags = git([ 'tag', '--merged', 'HEAD', '--list', 'v[0-9]*', '--sort=version:refname' ]).trim().split('\n')
		.filter((tag) => /^v\d+\.\d+\.\d+$/.test(tag));
	const latest = tags.at(-1) ?? null;
	/**
	 * Collect commits in chronological order.
	 * @param range The Git revision range.
	 * @returns The commits for the range.
	 */
	const getCommits = (range: string): ContextCommit[] => {
		const fields = git([ 'log', '-z', '--reverse', '--format=%H%x00%B%x00%an%x00%ae%x00%at%x00%cn%x00%ce%x00%ct%x00%P', range ]).split('\0');
		const commits: ContextCommit[] = [];
		for (let index = 0; index + 8 < fields.length; index += 9) {
			const [ id = '', message = '', author = '', authorEmail = '', authorTime = '', committer = '', committerEmail = '', committerTime = '', parents = '' ] = fields.slice(index, index + 9);
			const raw = message.trimEnd();
			commits.push({
				id, message: raw, raw_message: raw, ...commitDetails(raw), links: [],
				author: { name: author, email: authorEmail, timestamp: Number(authorTime) },
				committer: { name: committer, email: committerEmail, timestamp: Number(committerTime) },
				merge_commit: parents.trim().split(/\s+/).filter(Boolean).length > 1,
				github: emptyContributor, gitlab: emptyContributor, gitea: emptyContributor, bitbucket: emptyContributor, azure_devops: emptyContributor
			});
		}
		return commits;
	};
	const head = git([ 'rev-parse', 'HEAD' ]).trim();
	const history = [ release(version, getCommits(latest ? `${latest}..HEAD` : 'HEAD'), head, Math.floor(Date.now() / 1000), latest) ];
	if (all) {
		for (let index = tags.length - 1; index >= 0; index--) {
			const tag = tags[index] ?? '';
			const previous = tags[index - 1] ?? null;
			const [ commit = '', timestamp = '' ] = git([ 'show', '-s', '--format=%H%x00%ct', tag ]).split('\0');
			history.push(release(tag, getCommits(previous ? `${previous}..${tag}` : tag), commit, Number(timestamp), previous));
		}
	}
	return history;
}

if (import.meta.main) {
	const [ version, flag ] = process.argv.slice(2);
	if (!version || !/^v\d+\.\d+\.\d+$/.test(version) || (flag !== undefined && flag !== '--all')) {
		throw new Error('Usage: node scripts/release-context.ts vX.Y.Z [--all]');
	}
	process.stdout.write(JSON.stringify(releaseContext(version, flag === '--all')));
}
