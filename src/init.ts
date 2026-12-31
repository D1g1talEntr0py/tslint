import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

/** Files created or updated by {@link init}. */
export interface InitResult {
	/** The ESLint config file that was created. */
	config?: string;
	/** The pnpm workspace file that was created or updated to hoist ESLint. */
	workspace?: string;
}

/** ESLint config file names, in ESLint's lookup order. */
export const configNames: readonly string[] = [ 'eslint.config.js', 'eslint.config.mjs', 'eslint.config.cjs', 'eslint.config.ts', 'eslint.config.mts', 'eslint.config.cts' ];

const configTemplate = 'import { tslint } from \'@d1g1tal/tslint\';\n\nexport default tslint({ tsconfigRootDir: import.meta.dirname });\n';
const hoistKey = 'publicHoistPattern:';

/**
 * Finds the closest directory, starting at `directory`, that contains one of the given files.
 * @param directory The directory to start searching from.
 * @param names The file names to look for.
 * @returns The matching directory, or `undefined` when no ancestor contains any of the files.
 */
export function findUp(directory: string, names: readonly string[]): string | undefined {
	let current = resolve(directory);

	while (true) {
		if (names.some((name) => existsSync(join(current, name)))) { return current }

		const parent = dirname(current);
		if (parent === current) { return undefined }
		current = parent;
	}
}

/**
 * Checks whether a pnpm hoist pattern matches the `eslint` package.
 * @param pattern The pattern, optionally quoted.
 * @returns Whether the pattern matches `eslint`.
 */
function matchesEslint(pattern: string): boolean {
	const glob = pattern.trim().replace(/^(['"])(.*)\1$/, '$2');

	return new RegExp(`^${glob.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*')}$`).test('eslint');
}

/**
 * Splits a flow sequence without splitting quoted patterns or treating quoted hashes as comments.
 * @param value The YAML value following `publicHoistPattern:`.
 * @returns The original pattern tokens without surrounding whitespace.
 */
function splitHoistPatterns(value: string): string[] {
	const flow = value.trimStart().startsWith('[');
	const patterns: string[] = [];
	let start = flow ? value.indexOf('[') + 1 : 0;
	let end = value.length;
	let quote = '';

	for (let index = start; index < value.length; index++) {
		const character = value[index];

		if (quote !== '') {
			if (character === '\\' && quote === '"') { index++ } else if (character === quote) {
				if (quote === '\'' && value[index + 1] === '\'') { index++ } else { quote = '' }
			}
		} else if ((character === '\'' || character === '"') && value.slice(start, index).trim() === '') {
			quote = character;
		} else if (character === '#' && (index === 0 || /\s/.test(value[index - 1] ?? ''))) {
			end = index;
			break;
		} else if (flow && (character === ',' || character === ']')) {
			const pattern = value.slice(start, index).trim();
			if (pattern !== '') { patterns.push(pattern) }
			if (character === ']') { return patterns }
			start = index + 1;
		}
	}

	const pattern = value.slice(start, end).trim();
	if (pattern !== '') { patterns.push(pattern) }

	return patterns;
}

/**
 * Adds `eslint` to `publicHoistPattern` in a `pnpm-workspace.yaml` document, so editors can load ESLint from the project root.
 * @param yaml The current document, or an empty string for a new file.
 * @returns The updated document, or `undefined` when an existing pattern already hoists ESLint.
 */
export function addEslintHoistPattern(yaml: string): string | undefined {
	const lines = yaml.split('\n');
	const index = lines.findIndex((line) => line.startsWith(hoistKey));

	if (index === -1) { return `${yaml}${yaml === '' || yaml.endsWith('\n') ? '' : '\n'}${hoistKey}\n  - eslint\n` }

	const inline = (lines[index] ?? '').slice(hoistKey.length);
	const patterns = splitHoistPatterns(inline);

	if (patterns.length !== 0 || inline.trimStart().startsWith('[')) {
		if (patterns.some(matchesEslint)) { return undefined }

		lines[index] = `${hoistKey} [ ${[ ...patterns, 'eslint' ].join(', ')} ]`;

		return lines.join('\n');
	}

	let last = index;
	let indent = '  ';

	for (let line = index + 1; line < lines.length; line++) {
		const text = lines[line] ?? '';
		const item = /^([ \t]*)-[ \t]*(.*?)[ \t]*(?:#.*)?$/.exec(text);

		if (item) {
			if (matchesEslint(item[2] ?? '')) { return undefined }
			indent = item[1] ?? indent;
			last = line;
		} else if (!/^\s*(?:#.*)?$/.test(text)) {
			break;
		}
	}

	lines.splice(last + 1, 0, `${indent}- eslint`);

	return lines.join('\n');
}

/**
 * Sets up a project to lint with this package: creates `eslint.config.ts` when no ESLint config is found, and in pnpm projects
 * hoists `eslint` to the project root so the VS Code ESLint extension can load it.
 * @param cwd The project directory.
 * @returns The files that were created or updated.
 */
export function init(cwd: string): InitResult {
	const result: InitResult = {};

	if (findUp(cwd, configNames) === undefined) {
		result.config = join(cwd, 'eslint.config.ts');
		writeFileSync(result.config, configTemplate);
	}

	const pnpmRoot = findUp(cwd, [ 'pnpm-workspace.yaml' ]) ?? (existsSync(join(cwd, 'pnpm-lock.yaml')) ? resolve(cwd) : undefined);

	if (pnpmRoot !== undefined) {
		const workspace = join(pnpmRoot, 'pnpm-workspace.yaml');
		const updated = addEslintHoistPattern(existsSync(workspace) ? readFileSync(workspace, 'utf8') : '');

		if (updated !== undefined) {
			writeFileSync(workspace, updated);
			result.workspace = workspace;
		}
	}

	return result;
}
