import js from '@eslint/js';
import jsdoc from 'eslint-plugin-jsdoc';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import stylistic from '@stylistic/eslint-plugin';
import { defineConfig, globalIgnores } from 'eslint/config';
import { createRequire } from 'node:module';
import type { Linter } from 'eslint';
import type CompatPlugin from 'eslint-plugin-compat';
import type EsXPlugin from 'eslint-plugin-es-x';

type Config = Linter.Config;
type Rules = Partial<Linter.RulesRecord>;
type Globals = Linter.Globals;
type ParserOptions = Linter.ParserOptions;

/** Named environment presets from the `globals` package. */
type Environment = 'node' | 'browser' | 'shared-node-browser' | 'worker' | 'serviceworker';

/** ECMAScript editions supported by the ES-X restriction presets. */
type EsXTarget = 'es2015' | 'es2016' | 'es2017' | 'es2018' | 'es2019' | 'es2020' | 'es2021' | 'es2022' | 'es2023' | 'es2024' | 'es2025';

/** Options accepted by {@link tslint}. */
type TsLintOptions = {
	/** Directory used to resolve `tsconfig.json` files. Pass `import.meta.dirname` from `eslint.config.ts`. Defaults to `process.cwd()`. */
	tsconfigRootDir?: string;
	/** Files the TypeScript config applies to. Defaults to {@link defaultFiles} (all TypeScript sources). */
	files?: string[];
	/** Additional glob patterns to ignore, appended to {@link defaultIgnores}. Defaults to `[]`. */
	ignores?: string[];
	/** Environment preset name(s) or a custom globals object. Defaults to `node`. */
	globals?: Environment | Environment[] | Globals;
	/** Enable the formatting rules (tabs, single quotes, semicolons, unix line endings, no trailing commas). Defaults to `true`. */
	stylistic?: boolean;
	/** Enable JSDoc rules. Defaults to `true`. */
	jsdoc?: boolean;
	/** Check browser API support against the project's browserslist with `eslint-plugin-compat`. Defaults to `false`. */
	compat?: boolean;
	/** Restrict ECMAScript features and optionally Intl APIs using `eslint-plugin-es-x`. */
	esX?: { target: EsXTarget; intl?: boolean };
	/** Enable type-aware rules and the TypeScript project service. Defaults to `true`. */
	typeChecked?: boolean;
	/** Relax type-safety and JSDoc rules for test files. Pass `false` to disable or a list of globs to override {@link defaultTestFiles}. Defaults to `true`. */
	tests?: boolean | string[];
	/** Extra parser options merged over `{ projectService: true, tsconfigRootDir, warnOnUnsupportedTypeScriptVersion: false }`. Defaults to `{}`. */
	parserOptions?: ParserOptions;
	/** Rule overrides applied last to {@link TsLintOptions.files}. Defaults to `{}`. */
	rules?: Rules;
};

/** Glob patterns ignored by default. Config files are ignored because tools such as ESLint and Vitest require their default export. */
const defaultIgnores: readonly string[] = [ '**/node_modules/**', '**/dist/**', '**/coverage/**', '**/*.config.{js,mjs,cjs,ts,mts,cts}' ];

/** TypeScript source globs linted by default. */
const defaultFiles: readonly string[] = [ '**/*.ts', '**/*.tsx', '**/*.mts', '**/*.cts' ];

/** Test file globs that receive relaxed rules by default. */
const defaultTestFiles: readonly string[] = [ 'tests/**/*.ts', 'test/**/*.ts', '**/*.{test,spec}.{ts,tsx,mts,cts}' ];

/** JSDoc rules shared by every D1g1talEntr0py project. */
const jsdocRules: Rules = {
	'jsdoc/require-returns': 'off',
	'jsdoc/tag-lines': 'off',
	'jsdoc/no-defaults': 'off',
	'jsdoc/check-param-names': [ 'error', { checkDestructured: false } ],
	'jsdoc/require-param': [ 'error', { checkDestructured: false } ],
	'jsdoc/require-jsdoc': [ 'error', {
		exemptEmptyConstructors: true,
		checkConstructors: false,
		require: { ArrowFunctionExpression: true, ClassDeclaration: true, FunctionExpression: true, MethodDefinition: true }
	} ]
};

/** typescript-eslint rule adjustments shared by every D1g1talEntr0py project. */
const typeScriptRules: Rules = {
	'@typescript-eslint/unbound-method': 'off',
	'@typescript-eslint/restrict-template-expressions': 'off',
	'@typescript-eslint/no-unsafe-enum-comparison': 'off',
	'@typescript-eslint/method-signature-style': [ 'error', 'property' ],
	'@typescript-eslint/no-unused-vars': [ 'error', {
		args: 'all',
		argsIgnorePattern: '^_',
		caughtErrors: 'all',
		caughtErrorsIgnorePattern: '^_',
		destructuredArrayIgnorePattern: '^_',
		varsIgnorePattern: '^_',
		ignoreRestSiblings: true
	} ]
};

/** Module rules shared by every D1g1talEntr0py project. Default exports are disallowed in favour of named exports. */
const moduleRules: Rules = {
	'no-restricted-exports': [ 'error', { restrictDefaultExports: { direct: true, named: true, defaultFrom: true, namedFrom: true, namespaceFrom: true } } ]
};

/** Formatting rules (tabs, single quotes, semicolons, unix line endings, no trailing commas). */
const stylisticRules: Rules = {
	'@stylistic/comma-dangle': [ 'error', 'never' ],
	'@stylistic/indent': [ 'error', 'tab', { SwitchCase: 1 } ],
	'@stylistic/linebreak-style': [ 'error', 'unix' ],
	'@stylistic/quotes': [ 'error', 'single' ],
	'@stylistic/semi': [ 'error', 'always', { omitLastInOneLineBlock: true, omitLastInOneLineClassBody: true } ]
};

/** Rules disabled for test files, where loose typing and missing docs are expected. */
const testRules: Rules = {
	'@typescript-eslint/no-explicit-any': 'off',
	'@typescript-eslint/no-unsafe-assignment': 'off',
	'@typescript-eslint/no-unsafe-call': 'off',
	'@typescript-eslint/no-unsafe-member-access': 'off',
	'@typescript-eslint/no-unsafe-argument': 'off',
	'@typescript-eslint/no-unsafe-return': 'off',
	'@typescript-eslint/no-floating-promises': 'off',
	'@typescript-eslint/require-await': 'off'
};

/**
 * Loads the `eslint-plugin-compat` recommended config on demand, avoiding its startup cost when the option is disabled.
 * @param files The files the config applies to.
 * @returns The browser compatibility config.
 */
function compatConfig(files: string[]): Config {
	let compat: typeof CompatPlugin;

	try {
		compat = createRequire(import.meta.url)('eslint-plugin-compat') as typeof CompatPlugin;
	} catch (error) {
		if (error instanceof Error && 'code' in error && error.code === 'MODULE_NOT_FOUND' && error.message.includes('eslint-plugin-compat')) {
			throw new Error('compat: true requires eslint-plugin-compat. Install it with `pnpm add -D eslint-plugin-compat`.', { cause: error });
		}

		throw error;
	}

	const { configs } = compat;

	return { ...configs['flat/recommended'], name: '@d1g1tal/tslint/compat', files };
}

/**
 * Loads ES-X restriction presets only when requested.
 * @param files The files the configs apply to.
 * @param options The target edition and Intl setting.
 * @returns The selected restriction configs.
 */
function esXConfigs(files: string[], options: NonNullable<TsLintOptions['esX']>): Config[] {
	let plugin: typeof EsXPlugin;

	try {
		plugin = createRequire(import.meta.url)('eslint-plugin-es-x') as typeof EsXPlugin;
	} catch (error) {
		if (error instanceof Error && 'code' in error && error.code === 'MODULE_NOT_FOUND' && error.message.includes('eslint-plugin-es-x')) {
			throw new Error('esX requires eslint-plugin-es-x. Install it with `pnpm add -D eslint-plugin-es-x`.', { cause: error });
		}

		throw error;
	}

	const base = plugin.configs[`flat/restrict-to-${options.target}`];
	const intl = options.intl ? plugin.configs[`flat/restrict-to-${options.target}-intl-api`] : undefined;

	if (!base || (options.intl && !intl)) { throw new Error(`Unsupported ES-X target: ${options.target}`) }

	return [ base, ...(intl ? [ intl ] : []) ].map((config) => ({ ...config, files }));
}

/**
 * Resolves the `globals` option into a globals object.
 * @param option The environment name(s) or a custom globals object.
 * @returns The merged globals.
 */
function resolveGlobals(option: TsLintOptions['globals'] = 'node'): Globals {
	if (typeof option === 'string') { return { ...globals[option] } }

	if (Array.isArray(option)) { return Object.assign({}, ...option.map((environment) => globals[environment])) as Globals }

	return option;
}

/**
 * Creates the opinionated, type-aware ESLint flat config for TypeScript projects.
 * @example
 * // eslint.config.ts
 * import { tslint } from '@d1g1tal/tslint';
 *
 * export default tslint({ tsconfigRootDir: import.meta.dirname });
 * @param options Customizations for the generated config.
 * @param configs Additional flat configs appended after the defaults (highest precedence).
 * @returns The flat config array to export from `eslint.config.ts`.
 */
function tslint(options: TsLintOptions = {}, ...configs: Config[]): Config[] {
	const { tsconfigRootDir = process.cwd(), files = [ ...defaultFiles ], ignores = [], stylistic: enableStylistic = true, jsdoc: enableJsdoc = true, compat = false, esX, typeChecked = true, tests = true, parserOptions = {}, rules = {} } = options;
	const testFiles = tests === true ? [ ...defaultTestFiles ] : tests || [];

	return defineConfig(
		globalIgnores([ ...defaultIgnores, ...ignores ], '@d1g1tal/tslint/ignores'),
		{
			name: '@d1g1tal/tslint/typescript',
			files,
			extends: [
				js.configs.recommended,
				typeChecked ? tseslint.configs.recommendedTypeChecked : tseslint.configs.recommended,
				...(enableJsdoc ? [ jsdoc.configs['flat/recommended-typescript'] ] : [])
			],
			plugins: { '@stylistic': stylistic },
			languageOptions: {
				globals: resolveGlobals(options.globals),
				parserOptions: { ...(typeChecked ? { projectService: true } : {}), tsconfigRootDir, warnOnUnsupportedTypeScriptVersion: false, ...parserOptions }
			},
			...(enableJsdoc ? { settings: { jsdoc: { mode: 'typescript', structuredTags: { template: { name: 'namepath-defining', type: true } } } } } : {}),
			rules: { ...(enableJsdoc ? jsdocRules : {}), ...moduleRules, ...(enableStylistic ? stylisticRules : {}), ...typeScriptRules }
		},
		compat ? compatConfig(files) : [],
		esX ? esXConfigs(files, esX) : [],
		Object.keys(rules).length > 0 ? { name: '@d1g1tal/tslint/overrides', files, rules } : [],
		testFiles.length > 0 ? {
			name: '@d1g1tal/tslint/tests',
			files: testFiles,
			rules: { ...testRules, ...(enableJsdoc ? { 'jsdoc/require-jsdoc': 'off' } : {}) }
		} : [],
		configs
	);
}

export { tslint, defineConfig, globalIgnores, defaultIgnores, defaultFiles, defaultTestFiles, jsdocRules, moduleRules, typeScriptRules, stylisticRules, testRules };
export { js, tseslint, jsdoc, stylistic, globals };
export type { TsLintOptions, Environment, EsXTarget, Config, Rules };
