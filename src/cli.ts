#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { configNames, findUp, init } from './init.ts';

const nativeTsConfigFlag = 'unstable_native_nodejs_ts_config';

/**
 * Locates the ESLint executable bundled with this package, so consumers never need `eslint` as a direct dependency.
 * @returns The absolute path to ESLint's bin script.
 */
function resolveEslintBin(): string {
	const require = createRequire(import.meta.url);
	const packageJsonPath = require.resolve('eslint/package.json');
	const { bin } = require(packageJsonPath) as { bin: string | Record<string, string> };

	return join(dirname(packageJsonPath), typeof bin === 'string' ? bin : bin['eslint'] ?? 'bin/eslint.js');
}

/**
 * Splits a comma separated `ESLINT_FLAGS` value.
 * @param flags The `ESLINT_FLAGS` value.
 * @returns The individual flags.
 */
function parseFlags(flags = ''): string[] {
	return flags.split(',').map((flag) => flag.trim()).filter(Boolean);
}

/**
 * Adds the native Node.js TypeScript config loader flag, so `eslint.config.ts` loads without `jiti`.
 * @param flags The existing comma separated `ESLINT_FLAGS` value.
 * @returns The flags including the native TypeScript config flag.
 */
function withNativeTsConfig(flags?: string): string {
	const list = parseFlags(flags);

	return (list.includes(nativeTsConfigFlag) ? list : [ ...list, nativeTsConfigFlag ]).join(',');
}

/**
 * Runs `tslint --init`: creates `eslint.config.ts` when missing and, in pnpm projects, hoists `eslint` and reinstalls.
 */
function runInit(): void {
	const cwd = process.cwd();
	const { config, workspace } = init(cwd);

	if (config !== undefined) { console.log(`Created ${relative(cwd, config)}`) }

	if (workspace !== undefined) {
		console.log(`Added eslint to publicHoistPattern in ${relative(cwd, workspace)}, running pnpm install`);
		const { status } = spawnSync('pnpm', [ 'install' ], { cwd: dirname(workspace), stdio: 'inherit', shell: process.platform === 'win32' });
		process.exitCode = status ?? 1;
	}

	if (config === undefined && workspace === undefined) { console.log('Already set up.') }

	if (!parseFlags(process.env['ESLINT_FLAGS']).includes(nativeTsConfigFlag)) {
		console.log(`Editors load eslint.config.ts natively only with ESLINT_FLAGS=${nativeTsConfigFlag}. Add \`export ESLINT_FLAGS=${nativeTsConfigFlag}\` to your shell profile.`);
	}
}

/**
 * Runs the bundled ESLint, falling back to the built-in config when the project has none.
 * @param args The ESLint command line arguments.
 */
function runEslint(args: string[]): void {
	const hasExplicitConfig = args.some((argument) => argument === '--config' || argument === '-c' || argument.startsWith('--config=') || argument.startsWith('-c=') || argument === '--no-config-lookup');

	if (!hasExplicitConfig && findUp(process.cwd(), configNames) === undefined) {
		const extension = extname(fileURLToPath(import.meta.url));
		const defaultConfig = join(dirname(fileURLToPath(import.meta.url)), `default.config${extension}`);
		args.unshift('--config', defaultConfig);
	}

	const child = spawn(process.execPath, [ resolveEslintBin(), ...args ], {
		stdio: 'inherit',
		env: { ...process.env, ESLINT_FLAGS: withNativeTsConfig(process.env['ESLINT_FLAGS']) }
	});

	for (const signal of [ 'SIGINT', 'SIGTERM' ] as const) { process.on(signal, () => child.kill(signal)) }

	child.on('exit', (code, signal) => {
		if (signal) { process.kill(process.pid, signal) } else { process.exitCode = code ?? 1 }
	});
}

const args = process.argv.slice(2);

if (args.includes('--init')) { runInit() } else { runEslint(args) }
