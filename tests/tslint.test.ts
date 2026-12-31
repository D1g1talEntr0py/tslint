import { ESLint, type Linter } from 'eslint';
import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';
import { tslint, defaultIgnores, defaultTestFiles, globals, moduleRules, stylisticRules, testRules } from '../src/index.ts';
import { addEslintHoistPattern, init } from '../src/init.ts';

const root = join(import.meta.dirname, '..');
const fixture = join(import.meta.dirname, 'fixtures', 'project');
const run = promisify(execFile);

const byName = (configs: Linter.Config[], name: string): Linter.Config[] => configs.filter((config) => config.name?.startsWith(name));
const ruleIds = (result: ESLint.LintResult): string[] => [ ...new Set(result.messages.map(({ ruleId }) => ruleId ?? 'fatal')) ].sort();

async function lint(file: string): Promise<ESLint.LintResult> {
	const eslint = new ESLint({ cwd: fixture, overrideConfigFile: true, overrideConfig: tslint({ tsconfigRootDir: fixture }) });
	const [ result ] = await eslint.lintFiles([ file ]);

	return result;
}

describe('tslint()', () => {
	it('starts with the global ignores and appends user ignores', () => {
		const [ ignores ] = tslint({ ignores: [ 'src/@types/**' ] });

		expect(ignores).toEqual({ name: '@d1g1tal/tslint/ignores', ignores: [ ...defaultIgnores, 'src/@types/**' ] });
	});

	it('applies the house rules to TypeScript files with the project service', () => {
		const [ main ] = byName(tslint({ tsconfigRootDir: '/project' }), '@d1g1tal/tslint/typescript').slice(-1);

		expect(main?.files).toContain('**/*.ts');
		expect(main?.languageOptions?.['parserOptions']).toMatchObject({ projectService: true, tsconfigRootDir: '/project' });
		expect(main?.rules).toMatchObject({ ...stylisticRules, ...moduleRules, 'jsdoc/require-returns': 'off', '@typescript-eslint/method-signature-style': [ 'error', 'property' ] });
	});

	it('omits the formatting rules when stylistic is false', () => {
		const [ main ] = byName(tslint({ stylistic: false }), '@d1g1tal/tslint/typescript').slice(-1);

		for (const rule of Object.keys(stylisticRules)) { expect(main?.rules).not.toHaveProperty(rule) }
	});

	it('omits JSDoc rules and settings when jsdoc is false', () => {
		const config = tslint({ jsdoc: false });
		const [ main ] = byName(config, '@d1g1tal/tslint/typescript').slice(-1);

		expect(config.some(({ plugins }) => plugins?.['jsdoc'])).toBe(false);
		expect(main).not.toHaveProperty('settings');
		expect(main?.rules).not.toHaveProperty('jsdoc/require-jsdoc');
	});

	it('merges rule and parser option overrides', () => {
		const config = tslint({ rules: { quotes: [ 'error', 'double' ] }, parserOptions: { projectService: { allowDefaultProject: [ '*.js' ] } } });
		const [ main ] = byName(config, '@d1g1tal/tslint/typescript').slice(-1);

		expect(byName(config, '@d1g1tal/tslint/overrides')[0]?.rules?.['quotes']).toEqual([ 'error', 'double' ]);
		expect(main?.languageOptions?.['parserOptions']).toMatchObject({ projectService: { allowDefaultProject: [ '*.js' ] } });
	});

	it('resolves globals from presets, preset lists and custom objects', () => {
		const globalsOf = (option: Parameters<typeof tslint>[0]): unknown => byName(tslint(option), '@d1g1tal/tslint/typescript').slice(-1)[0]?.languageOptions?.['globals'];

		expect(globalsOf({})).toEqual(globals.node);
		expect(globalsOf({ globals: [ 'browser', 'node' ] })).toEqual({ ...globals.browser, ...globals.node });
		expect(globalsOf({ globals: { custom: 'readonly' } })).toEqual({ custom: 'readonly' });
	});

	it('relaxes rules for tests unless disabled', () => {
		expect(byName(tslint(), '@d1g1tal/tslint/tests')).toEqual([ {
			name: '@d1g1tal/tslint/tests',
			files: [ ...defaultTestFiles ],
			rules: { ...testRules, 'jsdoc/require-jsdoc': 'off' }
		} ]);
		expect(byName(tslint({ tests: [ 'spec/**/*.ts' ] }), '@d1g1tal/tslint/tests')[0]?.files).toEqual([ 'spec/**/*.ts' ]);
		expect(byName(tslint({ tests: false }), '@d1g1tal/tslint/tests')).toHaveLength(0);
		expect(byName(tslint({ jsdoc: false }), '@d1g1tal/tslint/tests')[0]?.rules).not.toHaveProperty('jsdoc/require-jsdoc');
	});

	it('appends extra configs last', () => {
		const extra = { name: 'extra', rules: { 'no-console': 'error' } } satisfies Linter.Config;

		expect(tslint({}, extra).at(-1)).toBe(extra);
	});
});

describe('linting', () => {
	it('reports nothing for a clean, documented file', async () => {
		expect((await lint('src/clean.ts')).messages).toEqual([]);
	});

	it('reports type-aware, JSDoc and formatting problems', async () => {
		expect(ruleIds(await lint('src/dirty.ts'))).toEqual([
			'@stylistic/comma-dangle',
			'@stylistic/indent',
			'@stylistic/quotes',
			'@stylistic/semi',
			'@typescript-eslint/method-signature-style',
			'@typescript-eslint/no-explicit-any',
			'@typescript-eslint/no-floating-promises',
			'@typescript-eslint/no-unsafe-call',
			'@typescript-eslint/no-unsafe-member-access',
			'@typescript-eslint/no-unused-vars',
			'jsdoc/require-jsdoc',
			'no-restricted-exports'
		]);
	});

	it('requires JSDoc on named arrow functions but not inline callbacks', async () => {
		const { messages } = await lint('src/arrows.ts');

		expect(messages.map(({ ruleId, line }) => ({ ruleId, line }))).toEqual([ { ruleId: 'jsdoc/require-jsdoc', line: 1 } ]);
	});

	it('relaxes type-safety rules in tests', async () => {
		expect(ruleIds(await lint('tests/sample.test.ts'))).toEqual([]);
	});

	it('supports untyped linting outside a TypeScript project', async () => {
		const cwd = await mkdtemp(join(tmpdir(), 'tslint-untyped-'));

		try {
			const eslint = new ESLint({ cwd, overrideConfigFile: true, overrideConfig: tslint({ tsconfigRootDir: cwd, typeChecked: false, jsdoc: false, stylistic: false }) });
			const [ result ] = await eslint.lintText('const value: any = 1;\n', { filePath: 'file.ts' });

			expect(ruleIds(result)).toContain('@typescript-eslint/no-explicit-any');
			expect(ruleIds(result)).not.toContain('fatal');
		} finally {
			await rm(cwd, { recursive: true, force: true });
		}
	});
});

describe('compat', () => {
	it('is disabled by default', () => {
		expect(byName(tslint(), '@d1g1tal/tslint/compat')).toHaveLength(0);
	});

	it('adds the eslint-plugin-compat recommended config for the linted files', () => {
		const [ config ] = byName(tslint({ compat: true, files: [ 'src/**/*.ts' ] }), '@d1g1tal/tslint/compat');

		expect(config?.files).toEqual([ 'src/**/*.ts' ]);
		expect(config?.plugins).toHaveProperty('compat');
		expect(config?.rules).toHaveProperty('compat/compat');
	});

	it('allows rules to override the optional compatibility preset', async () => {
		const eslint = new ESLint({ cwd: fixture, overrideConfigFile: true, overrideConfig: tslint({ tsconfigRootDir: fixture, compat: true, rules: { 'compat/compat': 'off' } }) });
		const config = await eslint.calculateConfigForFile('src/clean.ts');

		expect(config?.rules?.['compat/compat']?.[0]).toBe(0);
	});
});

describe('esX', () => {
	it('checks ECMAScript and Intl features against the selected edition', async () => {
		const eslint = new ESLint({
			cwd: fixture,
			overrideConfigFile: true,
			overrideConfig: tslint({ tsconfigRootDir: fixture, typeChecked: false, jsdoc: false, stylistic: false, esX: { target: 'es2024', intl: true } })
		});
		const config = await eslint.calculateConfigForFile('src/clean.ts');
		const [ result ] = await eslint.lintText('export const data = Uint8Array.fromBase64("AA==");', { filePath: 'src/feature.ts' });

		expect(config?.rules?.['es-x/no-intl-durationformat']?.[0]).toBe(2);
		expect(ruleIds(result)).toContain('es-x/no-uint8array-frombase64');
	});

	it('does not apply restrictions outside the configured files', async () => {
		const eslint = new ESLint({
			cwd: fixture,
			overrideConfigFile: true,
			overrideConfig: tslint({ files: [ 'src/**/*.ts' ], typeChecked: false, esX: { target: 'es2024' } })
		});
		const config = await eslint.calculateConfigForFile('tests/sample.test.ts');

		expect(config?.rules?.['es-x/no-uint8array-frombase64']).toBeUndefined();
	});

	it('allows opting out of Intl restrictions and overriding ES-X rules', async () => {
		const eslint = new ESLint({
			cwd: fixture,
			overrideConfigFile: true,
			overrideConfig: tslint({ typeChecked: false, esX: { target: 'es2024' }, rules: { 'es-x/no-uint8array-frombase64': 'off' } })
		});
		const config = await eslint.calculateConfigForFile('src/clean.ts');

		expect(config?.rules?.['es-x/no-intl-durationformat']).toBeUndefined();
		expect(config?.rules?.['es-x/no-uint8array-frombase64']?.[0]).toBe(0);
	});
});

describe('init', () => {
	it.each([
		[ 'creates the setting in an empty file', '', 'publicHoistPattern:\n  - eslint\n' ],
		[ 'appends the setting after other settings', 'allowBuilds:\n  esbuild: true', 'allowBuilds:\n  esbuild: true\npublicHoistPattern:\n  - eslint\n' ],
		[ 'appends to a block list, keeping its indentation', 'publicHoistPattern:\n    - prettier\n\npackages:\n  - a\n', 'publicHoistPattern:\n    - prettier\n    - eslint\n\npackages:\n  - a\n' ],
		[ 'keeps a comment on the key when appending to a block list', 'publicHoistPattern: # [hoisted]\n  - prettier\n', 'publicHoistPattern: # [hoisted]\n  - prettier\n  - eslint\n' ],
		[ 'appends to a flow list', 'publicHoistPattern: [ prettier ] # hoisted\n', 'publicHoistPattern: [ prettier, eslint ]\n' ],
		[ 'appends to an empty flow list', 'publicHoistPattern: []\n', 'publicHoistPattern: [ eslint ]\n' ],
		[ 'keeps commas inside single-quoted patterns', 'publicHoistPattern: [ \'{eslint,prettier}\', typescript ]\n', 'publicHoistPattern: [ \'{eslint,prettier}\', typescript, eslint ]\n' ],
		[ 'keeps commas and escaped quotes inside double-quoted patterns', 'publicHoistPattern: ["{eslint,prettier}", "a\\",b", plain,]\n', 'publicHoistPattern: [ "{eslint,prettier}", "a\\",b", plain, eslint ]\n' ],
		[ 'keeps doubled single quotes, hashes and brackets inside patterns', 'publicHoistPattern: [ \'a\'\'b,c\', \'#hash, [x]\', plain#hash ] # ignored ], more\n', 'publicHoistPattern: [ \'a\'\'b,c\', \'#hash, [x]\', plain#hash, eslint ]\n' ],
		[ 'handles a quoted scalar containing commas and hashes', 'publicHoistPattern: "{eslint,prettier} #literal" # ignored\n', 'publicHoistPattern: [ "{eslint,prettier} #literal", eslint ]\n' ]
	])('%s', (_name, yaml, expected) => {
		expect(addEslintHoistPattern(yaml)).toBe(expected);
		expect(addEslintHoistPattern(expected)).toBeUndefined();
	});

	it('leaves patterns that already hoist eslint untouched', () => {
		expect(addEslintHoistPattern('publicHoistPattern:\n  - \'*eslint*\'\n')).toBeUndefined();
		expect(addEslintHoistPattern('publicHoistPattern: [ "eslint" ]\n')).toBeUndefined();
	});

	it('creates the config and hoists eslint once in pnpm projects', async () => {
		const cwd = await mkdtemp(join(tmpdir(), 'tslint-init-'));

		try {
			await writeFile(join(cwd, 'pnpm-lock.yaml'), '');

			expect(init(cwd)).toEqual({ config: join(cwd, 'eslint.config.ts'), workspace: join(cwd, 'pnpm-workspace.yaml') });
			await expect(readFile(join(cwd, 'eslint.config.ts'), 'utf8')).resolves.toContain('tslint({ tsconfigRootDir: import.meta.dirname })');
			await expect(readFile(join(cwd, 'pnpm-workspace.yaml'), 'utf8')).resolves.toBe('publicHoistPattern:\n  - eslint\n');
			expect(init(cwd)).toEqual({});
		} finally {
			await rm(cwd, { recursive: true, force: true });
		}
	});

	it('keeps existing configs and skips hoisting outside pnpm projects', async () => {
		const cwd = await mkdtemp(join(tmpdir(), 'tslint-init-'));

		try {
			await writeFile(join(cwd, 'eslint.config.js'), 'export default [];\n');

			expect(init(cwd)).toEqual({});
			await expect(readdir(cwd)).resolves.toEqual([ 'eslint.config.js' ]);
		} finally {
			await rm(cwd, { recursive: true, force: true });
		}
	});
});

describe('cli', () => {
	const cli = join(root, 'src', 'cli.ts');

	it('runs init instead of ESLint for --init', async () => {
		const cwd = await mkdtemp(join(tmpdir(), 'tslint-cli-'));

		try {
			await writeFile(join(cwd, 'eslint.config.js'), 'export default [];\n');

			await expect(run(process.execPath, [ cli, '--init' ], { cwd, env: { ...process.env, ESLINT_FLAGS: 'unstable_native_nodejs_ts_config' } })).resolves.toMatchObject({ stdout: 'Already set up.\n' });
		} finally {
			await rm(cwd, { recursive: true, force: true });
		}
	});

	it('exports a built-in config rooted at the consumer working directory', async () => {
		const { default: config } = await import('../src/default.config.ts');
		const [typescriptConfig] = byName(config, '@d1g1tal/tslint/typescript').slice(-1);

		expect(typescriptConfig?.languageOptions?.['parserOptions']).toMatchObject({ tsconfigRootDir: process.cwd() });
	});

	it('runs the bundled ESLint against a native TypeScript config', async () => {
		const error = await run(process.execPath, [ cli, 'src' ], { cwd: fixture }).catch((reason: unknown) => reason as { code: number; stdout: string });

		expect(error).toMatchObject({ code: 1 });
		expect((error as { stdout: string }).stdout).toContain('@typescript-eslint/no-floating-promises');
	});

	it('exits cleanly when there are no problems', async () => {
		await expect(run(process.execPath, [ cli, 'src/clean.ts' ], { cwd: fixture })).resolves.toMatchObject({ stdout: '' });
	});

	it('forwards ESLint arguments', async () => {
		const { stdout } = await run(process.execPath, [ cli, '--version' ], { cwd: fixture });

		expect(stdout.trim()).toMatch(/^v10\./);
	});

	it('uses the built-in config when the consumer has no ESLint config', async () => {
		const cwd = await mkdtemp(join(tmpdir(), 'tslint-cli-'));

		try {
			await symlink(join(root, 'node_modules'), join(cwd, 'node_modules'), 'dir');
			await mkdir(join(cwd, 'src'));
			await writeFile(join(cwd, 'tsconfig.json'), JSON.stringify({ compilerOptions: { strict: true, module: 'preserve', types: [] }, include: [ './src' ] }));
			await writeFile(join(cwd, 'src', 'clean.ts'), 'export const value = 1;\n');

			await expect(run(process.execPath, [ cli, 'src' ], { cwd })).resolves.toMatchObject({ stdout: '' });
		} finally {
			await rm(cwd, { recursive: true, force: true });
		}
	});
});
