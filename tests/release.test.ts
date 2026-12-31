import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { releaseContext } from '../scripts/release-context.ts';
import { releasePlan } from '../scripts/release-version.ts';

describe('release version', () => {
	it('supports the first release without a git tag', () => {
		expect(releasePlan('0.0.0', [ 'feat: initial release' ])).toEqual({ eligible: true, version: '0.1.0' });
		expect(releasePlan('0.0.0', [ 'fix: initial release' ])).toEqual({ eligible: true, version: '0.0.1' });
	});

	it('selects the highest bump and resets lower components', () => {
		expect(releasePlan('1.2.3', [ 'fix: a fix', 'feat(cli): an addition' ])).toEqual({ eligible: true, version: '1.3.0' });
		expect(releasePlan('1.2.3', [ 'perf: improve speed', 'revert: undo change' ])).toEqual({ eligible: true, version: '1.2.4' });
		expect(releasePlan('1.2.3', [ 'feat: addition', 'fix!: breaking fix' ])).toEqual({ eligible: true, version: '2.0.0' });
		expect(releasePlan('1.2.3', [ 'chore: cleanup\n\nBREAKING-CHANGE: incompatible' ])).toEqual({ eligible: true, version: '2.0.0' });
	});

	it('ignores non-triggering and unconventional commits', () => {
		expect(releasePlan('1.2.3', [ 'docs: update', 'refactor: cleanup', 'test: add', 'merge branch', 'chore: release' ])).toEqual({ eligible: false, version: '1.2.3' });
		expect(releasePlan('1.2.3', [])).toEqual({ eligible: false, version: '1.2.3' });
	});

	it('rejects invalid versions rather than publishing them', () => {
		expect(() => releasePlan('0.0.0-semantic-release', [ 'feat: initial release' ])).toThrow('Invalid package version');
	});
});

describe('release context', () => {
	it('collects SHA-256 commits and preserves historical release boundaries', () => {
		const directory = mkdtempSync(join(tmpdir(), 'tslint-release-'));
		const git = (...args: string[]): string => execFileSync('git', args, { cwd: directory, encoding: 'utf8' }).trim();
		try {
			git('init', '-b', 'main', '--object-format=sha256');
			git('config', 'user.name', 'Test');
			git('config', 'user.email', 'test@example.com');
			git('commit', '--allow-empty', '-m', 'feat(cli): first feature');
			git('tag', 'v0.1.0');
			git('commit', '--allow-empty', '-m', 'fix: correct output');
			git('commit', '--allow-empty', '-m', 'chore: cleanup\n\nBREAKING-CHANGE: incompatible');
			const head = git('rev-parse', 'HEAD');
			const current = releaseContext('v1.0.0', false, directory);
			expect(current).toHaveLength(1);
			expect(current[0]?.previous?.version).toBe('v0.1.0');
			expect(current[0]?.commit_id).toBe(head);
			expect(head).toHaveLength(64);
			expect(current[0]?.commits.map(({ id, group, scope }) => ({ id, group, scope }))).toEqual([
				{ id: git('rev-parse', 'HEAD~1'), group: 'Bug Fixes', scope: null },
				{ id: head, group: 'Breaking Changes', scope: null }
			]);
			const full = releaseContext('v1.0.0', true, directory);
			expect(full).toHaveLength(2);
			expect(full[1]?.version).toBe('v0.1.0');
			expect(full[1]?.previous).toBeNull();
			expect(full[1]?.commits[0]?.scope).toBe('cli');
			expect(full[1]?.commits[0]?.group).toBe('Features');
		} finally {
			rmSync(directory, { recursive: true, force: true });
		}
	});
});
