import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const workflow = readFileSync(new URL('../.github/workflows/publish.yml', import.meta.url), 'utf8');
const releaseVersion = new URL('../scripts/release-version.ts', import.meta.url);
const releaseContext = new URL('../scripts/release-context.ts', import.meta.url);
const realGit = execFileSync('which', [ 'git' ], { encoding: 'utf8' }).trim();
const roots: string[] = [];

function step(name: string): string {
	const lines = workflow.split('\n');
	const start = lines.indexOf(`      - name: ${name}`);
	const run = lines.findIndex((line, index) => index > start && line === '        run: |');
	const end = lines.findIndex((line, index) => index > run && line !== '' && !line.startsWith('          '));
	if (start < 0 || run < 0) { throw new Error(`Workflow step not found: ${name}`) }

	return lines.slice(run + 1, end < 0 ? undefined : end).map((line) => line.slice(10)).join('\n');
}

function fixture(feature = true): { root: string; repo: string; remote: string; writer: string; env: NodeJS.ProcessEnv } {
	const root = mkdtempSync(join(tmpdir(), 'tslint-release-'));
	roots.push(root);
	const repo = join(root, 'repo');
	const remote = join(root, 'remote.git');
	const writer = join(root, 'writer');
	const bin = join(root, 'bin');
	const runner = join(root, 'runner');
	for (const path of [ repo, bin, runner ]) { mkdirSync(path) }
	const git = (cwd: string, ...args: string[]): string => execFileSync(realGit, args, { cwd, encoding: 'utf8', stdio: 'pipe' }).trim();
	git(root, 'init', '--bare', '--initial-branch=main', remote);
	git(repo, 'init', '--initial-branch=main');
	git(repo, 'config', 'user.name', 'Test');
	git(repo, 'config', 'user.email', 'test@example.com');
	writeFileSync(join(repo, 'package.json'), '{"version":"0.0.0"}\n');
	writeFileSync(join(repo, 'CHANGELOG.md'), '# Changelog\n');
	writeFileSync(join(repo, '.gitignore'), 'release-notes.md\n');
	mkdirSync(join(repo, 'scripts'));
	symlinkSync(releaseVersion.pathname, join(repo, 'scripts', 'release-version.ts'));
	symlinkSync(releaseContext.pathname, join(repo, 'scripts', 'release-context.ts'));
	git(repo, 'add', '.');
	git(repo, 'commit', '-m', 'chore: initialize');
	if (feature) {
		writeFileSync(join(repo, 'feature.txt'), 'feature\n');
		git(repo, 'add', 'feature.txt');
		git(repo, 'commit', '-m', 'feat: initial');
	}
	git(repo, 'remote', 'add', 'origin', remote);
	git(repo, 'push', '-u', 'origin', 'main');
	git(repo, 'switch', '--detach', 'HEAD');
	git(root, 'clone', remote, writer);
	git(writer, 'config', 'user.name', 'Test');
	git(writer, 'config', 'user.email', 'test@example.com');

	const commands = {
		git: `#!/bin/bash
set -eu
if [[ "$1" == push && "\${RACE:-}" == push && ! -f "$RACE_MARKER" ]]; then
  touch "$RACE_MARKER"
  printf 'race\\n' > "$WRITER/race.txt"
  "$REAL_GIT" -C "$WRITER" add race.txt
  "$REAL_GIT" -C "$WRITER" commit -m 'feat: concurrent change'
  "$REAL_GIT" -C "$WRITER" push origin main
fi
if [[ "$1" == push ]]; then printf '%s\\n' "$*" >> "$RUNNER_TEMP/pushes"; fi
if [[ "$1" == push && "\${FAIL_PUSH:-}" == true ]]; then exit 1; fi
exec "$REAL_GIT" "$@"
`,
		'git-cliff': `#!/bin/bash
set -eu
context_next=false
for arg; do
  if [[ "$context_next" == true ]]; then context=$arg; context_next=false; fi
  if [[ "$arg" == --from-context ]]; then context_next=true; fi
done
version=$(node -p 'require(process.argv[1])[0].version.slice(1)' "$context")
if [[ "$*" == *--strip* ]]; then
  printf '## [%s]\\n\\nRelease notes\\n' "$version" > "$RUNNER_TEMP/notes"
else
  printf '# Changelog\\n\\n## [%s]\\n\\nRelease notes\\n' "$version" > CHANGELOG.md
fi
`,
		pnpm: `#!/bin/bash
set -eu
if [[ "$1" == publish ]]; then printf 'publish\\n' >> "$RUNNER_TEMP/publications"; fi
if [[ "$1" == lint ]]; then
  printf 'lint\\n' >> "$RUNNER_TEMP/validations"
  if [[ "\${RACE:-}" == validation && ! -f "$RACE_MARKER" ]]; then
    touch "$RACE_MARKER"
    printf 'race\\n' > "$WRITER/race.txt"
    "$REAL_GIT" -C "$WRITER" add race.txt
    "$REAL_GIT" -C "$WRITER" commit -m 'feat: concurrent change'
    "$REAL_GIT" -C "$WRITER" push origin main
  fi
fi
`,
		npm: `#!/bin/bash
set -eu
if [[ "$1" == view ]]; then
  if [[ "$NPM_STATE" == published ]]; then echo "$VERSION"; exit 0; fi
  echo 'npm error code E404' >&2
  exit 1
fi
if [[ "$1" == publish ]]; then
  if [[ -n "\${NODE_AUTH_TOKEN:-}" ]]; then exit 1; fi
  printf 'publish\\n' >> "$RUNNER_TEMP/publications"
  printf '%s\\n' "$@" > "$RUNNER_TEMP/publish-args"
  exit 0
fi
node -e 'const fs = require("node:fs"); const pkg = JSON.parse(fs.readFileSync("package.json")); pkg.version = process.argv[1]; fs.writeFileSync("package.json", JSON.stringify(pkg) + "\\n")' "$2"
`,
		gh: `#!/bin/bash
set -eu
if [[ "$GH_STATE" == missing ]]; then
  echo 'release not found' >&2
  exit 1
fi
echo "$GH_STATE"
`
	};
	for (const [ name, script ] of Object.entries(commands)) {
		const path = join(bin, name);
		writeFileSync(path, script);
		chmodSync(path, 0o755);
	}
	writeFileSync(join(runner, 'output'), '');
	return {
		root, repo, remote, writer,
		env: {
			...process.env, PATH: `${bin}:${process.env['PATH']}`, REAL_GIT: realGit, WRITER: writer,
			RUNNER_TEMP: runner, GITHUB_OUTPUT: join(runner, 'output'), GITHUB_REPOSITORY: 'owner/repo',
			GH_STATE: 'missing', NPM_STATE: 'missing', RACE_MARKER: join(runner, 'race'), CI_SHA: git(repo, 'rev-parse', 'HEAD')
		}
	};
}

function run(repo: string, env: NodeJS.ProcessEnv, name: string): void {
	const script = step(name).replaceAll('/tmp/release-notes.md', '"$RUNNER_TEMP/notes"');
	execFileSync('bash', [ '-euo', 'pipefail', '-c', script ], { cwd: repo, env, stdio: 'pipe' });
}

function git(repo: string, ...args: string[]): string {
	const command = repo.endsWith('.git') ? [ `--git-dir=${repo}`, ...args ] : args;
	return execFileSync(realGit, command, { cwd: repo, encoding: 'utf8', stdio: 'pipe' }).trim();
}

afterEach(() => {
	for (const root of roots.splice(0)) { rmSync(root, { recursive: true, force: true }) }
});

describe('release workflow', () => {
	it('rebases onto latest main and atomically pushes the tag before publication', () => {
		const { repo, remote, writer, env } = fixture();
		writeFileSync(join(writer, 'main.txt'), 'latest\n');
		git(writer, 'add', 'main.txt');
		git(writer, 'commit', '-m', 'docs: latest main');
		git(writer, 'push', 'origin', 'main');
		run(repo, env, 'Rebase the CI commit onto latest main');
		run(repo, env, 'Prepare, validate and push the release');

		const head = git(repo, 'rev-parse', 'HEAD');
		expect(git(remote, 'rev-parse', 'main')).toBe(head);
		expect(git(remote, 'rev-parse', 'refs/tags/v0.1.0')).toBe(head);
		expect(git(repo, 'show', '-s', '--format=%s', 'HEAD')).toBe('chore(release): 0.1.0 [skip ci]');
		expect(readFileSync(join(env['RUNNER_TEMP']!, 'pushes'), 'utf8')).toContain('--atomic --force-with-lease=refs/heads/main:');
		const steps = workflow.split('\n').filter((line) => line.startsWith('      - name:'));
		expect(steps.findIndex((line) => line.includes('Prepare, validate and push'))).toBeLessThan(steps.findIndex((line) => line.includes('Publish package')));
		expect(steps.findIndex((line) => line.includes('Create draft GitHub release'))).toBeLessThan(steps.findIndex((line) => line.includes('Publish package')));
		expect(steps.findIndex((line) => line.includes('Publish package'))).toBeLessThan(steps.findIndex((line) => line.includes('Publish GitHub release')));
	});

	it.each([ 'validation', 'push' ])('revalidates if main moves during %s and never publishes a stale release', (race) => {
		const { repo, remote, env } = fixture();
		run(repo, env, 'Rebase the CI commit onto latest main');
		run(repo, { ...env, RACE: race }, 'Prepare, validate and push the release');

		const head = git(repo, 'rev-parse', 'HEAD');
		expect(git(remote, 'rev-parse', 'main')).toBe(head);
		expect(git(remote, 'rev-parse', 'refs/tags/v0.1.0')).toBe(head);
		expect(git(repo, 'show', 'HEAD^:race.txt')).toBe('race');
		expect(readFileSync(join(env['RUNNER_TEMP']!, 'validations'), 'utf8').trim().split('\n')).toHaveLength(2);
	});

	it('resumes a pushed release without another Git push', () => {
		const { repo, remote, env } = fixture();
		run(repo, env, 'Rebase the CI commit onto latest main');
		run(repo, env, 'Prepare, validate and push the release');
		git(repo, 'switch', '--detach', 'HEAD^');
		run(repo, { ...env, GH_STATE: 'true' }, 'Rebase the CI commit onto latest main');
		run(repo, { ...env, GH_STATE: 'true' }, 'Prepare, validate and push the release');

		expect(git(remote, 'rev-parse', 'refs/tags/v0.1.0')).toBe(git(repo, 'rev-parse', 'HEAD'));
		expect(readFileSync(join(env['RUNNER_TEMP']!, 'pushes'), 'utf8').trim().split('\n')).toHaveLength(1);
		expect(readFileSync(join(env['RUNNER_TEMP']!, 'output'), 'utf8')).toContain('eligible=true\nversion=0.1.0');
	});

	it('refuses to publish if an atomic push fails without main moving', () => {
		const { repo, remote, env } = fixture();
		run(repo, env, 'Rebase the CI commit onto latest main');
		expect(() => run(repo, { ...env, FAIL_PUSH: 'true' }, 'Prepare, validate and push the release')).toThrow();

		expect(git(remote, 'tag')).toBe('');
		expect(readFileSync(join(env['RUNNER_TEMP']!, 'output'), 'utf8')).toBe('');
	});

	it('skips npm when a retry finds the version already published', () => {
		const { repo, env } = fixture();
		run(repo, { ...env, VERSION: '0.1.0', NPM_STATE: 'published' }, 'Publish package');
		expect(() => readFileSync(join(env['RUNNER_TEMP']!, 'publications'), 'utf8')).toThrow();
		expect(workflow).not.toContain('registry-url:');
		run(repo, { ...env, VERSION: '0.1.0', NODE_AUTH_TOKEN: 'placeholder' }, 'Publish package');
		expect(readFileSync(join(env['RUNNER_TEMP']!, 'publications'), 'utf8')).toBe('publish\n');
		expect(readFileSync(join(env['RUNNER_TEMP']!, 'publish-args'), 'utf8')).toBe('publish\n--access\npublic\n--provenance\n--loglevel\nverbose\n');
	});

	it('does not push when there are no release-triggering commits', () => {
		const { repo, remote, env } = fixture(false);
		run(repo, env, 'Rebase the CI commit onto latest main');
		run(repo, env, 'Prepare, validate and push the release');

		expect(git(remote, 'tag')).toBe('');
		expect(readFileSync(join(env['RUNNER_TEMP']!, 'output'), 'utf8')).toBe('eligible=false\nversion=0.0.0\n');
	});
});
