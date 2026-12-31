import { describe, expect, it } from 'vitest';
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
