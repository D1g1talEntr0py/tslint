# @d1g1tal/tslint

[![CI](https://github.com/D1g1talEntr0py/tslint/actions/workflows/ci.yml/badge.svg)](https://github.com/D1g1talEntr0py/tslint/actions/workflows/ci.yml)
[![Release](https://github.com/D1g1talEntr0py/tslint/actions/workflows/publish.yml/badge.svg)](https://github.com/D1g1talEntr0py/tslint/actions/workflows/publish.yml)
[![npm version](https://img.shields.io/npm/v/%40d1g1tal%2Ftslint?color=2f855a)](https://www.npmjs.com/package/@d1g1tal/tslint)
[![npm downloads](https://img.shields.io/npm/dm/%40d1g1tal%2Ftslint?color=0b7285)](https://www.npmjs.com/package/@d1g1tal/tslint)
[![License: MIT](https://img.shields.io/badge/license-MIT-1f6feb.svg)](./LICENSE)

One dependency to lint TypeScript projects with ESLint.

`@d1g1tal/tslint` bundles [`eslint`](https://eslint.org), [`typescript-eslint`](https://typescript-eslint.io), [`@eslint/js`](https://www.npmjs.com/package/@eslint/js), [`@stylistic/eslint-plugin`](https://eslint.style/), [`eslint-plugin-jsdoc`](https://github.com/gajus/eslint-plugin-jsdoc) and [`globals`](https://github.com/sindresorhus/globals), plus an opinionated, type-aware flat config and a `tslint` CLI. ESM only, Node.js 24+.

## Install

```sh
pnpm add -D @d1g1tal/tslint
pnpm tslint --init
```

`tslint --init` creates `eslint.config.ts` when the project has no ESLint config. In pnpm projects it also adds `eslint` to `publicHoistPattern` in `pnpm-workspace.yaml`, preserving existing patterns, and reinstalls, so editors can find ESLint (see [Editor integration](#editor-integration)). Running it again changes nothing.

`typescript-eslint` needs the TypeScript 6 API, so the package bundles `typescript@^6` for type-aware linting. Your own `typescript` (including the native TypeScript 7 compiler) is left alone.

## Usage

```ts
// eslint.config.ts
import { tslint } from '@d1g1tal/tslint';

export default tslint({ tsconfigRootDir: import.meta.dirname });
```

The package only uses named exports. `eslint.config.ts` itself must `export default`, because that is how ESLint loads it.

```jsonc
// package.json
"scripts": { "lint": "tslint ./src" }
```

`tslint` runs the bundled ESLint (forwarding every argument) with native Node.js TypeScript config loading enabled, so `eslint.config.ts` works without `jiti` and without adding `eslint` to your own dependencies. If no ESLint config exists, the CLI uses the package defaults automatically; add `eslint.config.ts` only when you want to customize them.

## What's included

| Layer | Source |
| --- | --- |
| Recommended JavaScript rules | `@eslint/js` `recommended` |
| Type-aware TypeScript rules | `typescript-eslint` `recommendedTypeChecked` using the project service |
| JSDoc rules | `eslint-plugin-jsdoc` `flat/recommended-typescript` (reported as warnings) |
| House rules | `jsdocRules` (JSDoc required as an error on classes, methods, functions and named arrow functions; inline callbacks, interfaces and type aliases are exempt), `moduleRules` (no default exports), `typeScriptRules`, `stylisticRules` (tabs, single quotes, semicolons, LF, no trailing commas) |
| Browser API support (opt-in) | Optional peer `eslint-plugin-compat` `flat/recommended` via `compat: true` |
| ECMAScript/Intl support (opt-in) | Optional peer `eslint-plugin-es-x` restriction presets via `esX` |
| Test relaxations | `testRules` applied to `tests/**`, `test/**`, `*.test.ts`, `*.spec.ts` |

Ignored by default: `node_modules`, `dist`, `coverage` and `*.config.*` files (config files are exempt because their tools require a default export).

## Options

```ts
tslint({
	tsconfigRootDir: import.meta.dirname,    // default: process.cwd()
	files: [ 'src/**/*.ts' ],                 // default: all .ts/.tsx/.mts/.cts files
	ignores: [ 'src/@types/**' ],            // appended to the defaults
	globals: 'browser',                      // preset, list of presets or a custom object (default: 'node')
	stylistic: false,                        // drop formatting rules (e.g. when using a formatter)
	jsdoc: false,                            // disable JSDoc rules
	compat: true,                            // check browser API support against your browserslist
	esX: { target: 'es2024', intl: true },   // restrict newer ECMAScript and Intl features
	typeChecked: false,                      // use syntax-only TypeScript rules without a tsconfig
	tests: [ 'spec/**/*.ts' ],               // custom test globs, or false to disable relaxations
	parserOptions: { projectService: { allowDefaultProject: [ 'scripts/*.ts' ] } },
	rules: { 'jsdoc/require-jsdoc': 'off' }  // applied last to `files`
}, {
	// any number of extra flat configs, appended with the highest precedence
	files: [ 'src/cli.ts' ],
	rules: { 'no-console': 'off' }
});
```

| Option | Default | Description |
| --- | --- | --- |
| `tsconfigRootDir` | `process.cwd()` | Directory used to resolve `tsconfig.json` files. Pass `import.meta.dirname`. |
| `files` | `defaultFiles`: `**/*.ts`, `**/*.tsx`, `**/*.mts`, `**/*.cts` | Files the TypeScript config applies to. |
| `ignores` | `[]` | Extra ignore globs, appended to `defaultIgnores`: `**/node_modules/**`, `**/dist/**`, `**/coverage/**`, `**/*.config.{js,mjs,cjs,ts,mts,cts}`. |
| `globals` | `'node'` | Environment preset, list of presets, or a custom globals object. |
| `stylistic` | `true` | Formatting rules (tabs, single quotes, semicolons, LF line endings, no trailing commas). |
| `jsdoc` | `true` | JSDoc rules. |
| `compat` | `false` | Browser API support checks against your browserslist. Requires `eslint-plugin-compat`. |
| `esX` | omitted | Restrict ECMAScript features to `target` (`es2015` through `es2025`); set `intl: true` to also restrict Intl APIs. Requires `eslint-plugin-es-x`. |
| `typeChecked` | `true` | Set to `false` to use `typescript-eslint`'s untyped recommended rules without the project service. |
| `tests` | `true` (`defaultTestFiles`: `tests/**/*.ts`, `test/**/*.ts`, `**/*.{test,spec}.{ts,tsx,mts,cts}`) | Relaxed rules for test files. `false` disables them; a list of globs replaces the defaults. |
| `parserOptions` | `{}` | Merged over `{ projectService: true, tsconfigRootDir, warnOnUnsupportedTypeScriptVersion: false }`; the project service is omitted when `typeChecked` is `false`. |
| `rules` | `{}` | Rule overrides for `files`, applied after optional plugin presets but before test relaxations and extra configs. |

The compat plugin is not installed unless requested. To enable it, install the optional peer and set `compat: true`:

```sh
pnpm add -D eslint-plugin-compat
```

For ES-X restrictions, install `eslint-plugin-es-x` separately. Version 10.1 requires Node.js `^22.23.0`, `^24.18.0`, or `>=26.4.0`, which is stricter than this package's base requirement. The restrictions apply to `files`; use an extra config to exempt tests or scripts.

```sh
pnpm add -D eslint-plugin-es-x
```

Stylistic rules use `@stylistic/eslint-plugin`; set `stylistic: false` to omit them. JSDoc rules can be omitted with `jsdoc: false`.

The [project configuration inventory](docs/project-eslint-inventory.md) records the existing local configurations and migration differences.

### Building blocks

The core building blocks are re-exported for advanced setups (optional plugins remain separate dependencies):

```ts
import { defineConfig, globalIgnores, js, tseslint, jsdoc, stylistic, globals, jsdocRules, moduleRules, typeScriptRules, stylisticRules, testRules } from '@d1g1tal/tslint';
```

## Editor integration

The VS Code ESLint extension loads `eslint` from your project root; with pnpm, `tslint --init` hoists it there. To load `eslint.config.ts` without `jiti`, the extension needs ESLint's native TypeScript config flag. Set it once per machine in your shell profile:

```sh
export ESLINT_FLAGS=unstable_native_nodejs_ts_config
```

Or set `"eslint.options": { "flags": [ "unstable_native_nodejs_ts_config" ] }` in your VS Code user settings.

### Using with `pnpm link`

A linked package's dependencies are not installed into the consumer, so the extension cannot find ESLint there. Add this once to your VS Code user (or remote) settings. It points the extension at the linked package's ESLint and falls back to normal resolution in other projects:

```jsonc
{ "eslint.nodePath": "node_modules/@d1g1tal/tslint/node_modules" }
```

The extension's ESLint server reloads `eslint.config.ts` when it changes, but not the modules it imports. After upgrading `@d1g1tal/tslint` or editing a file imported by your config, run **ESLint: Restart ESLint Server** to pick up the new rules.

## Development

```sh
pnpm install
pnpm lint        # lints this package with its own config
pnpm type-check
pnpm test
pnpm build
```

### Publishing

Releases are automated after a successful CI push to `main`, or can be started manually from `main` in GitHub Actions. Use Conventional Commits: `feat` triggers a minor release; `fix`, `perf`, and `revert` trigger a patch; a `!` marker or `BREAKING CHANGE:` / `BREAKING-CHANGE:` footer triggers a major release. Other types appear in the changelog but do not trigger a release. The first release starts from `0.0.0`: `feat` yields `0.1.0`, `fix` yields `0.0.1`, and breaking changes yield `1.0.0`.

The release workflow starts from the successful CI commit, rebases onto the latest `main`, and reruns release preparation and validation if `main` moves during the run. It runs lint, type-check, coverage, build, and `pnpm pack`, then atomically pushes the changelog/version commit and `vX.Y.Z` tag with a branch lease before publishing to npm with provenance through the npm CLI. A stale or failed push stops publication; rerun the workflow to retry. The tarball is attached to a draft GitHub release before npm publication, and the release is published afterward. Rerunning also resumes an unfinished tagged release and skips an already-published npm version. git-cliff renders from native Git history because its libgit2 backend cannot open SHA-256 repositories directly. Do not manually update the version or publish as part of ordinary contributions.

For the first setup:

1. Create a **public** GitHub repository named `D1g1talEntr0py/tslint`, add it as `origin`, and push `main` (this checkout currently has no remote). Start with a non-release commit such as `chore: initialize repository` to avoid triggering a release before npm trust is ready. Under **Settings → Actions → General → Workflow permissions**, set **Read and write permissions** (the release also explicitly requests `contents: write`). Allow Actions to run and, if branch protection is enabled, allow `github-actions[bot]` to push the release commit and `v*` tags to `main`.
2. Create a GitHub **environment** named exactly `npm` under **Settings → Environments**. Optional required reviewers are supported; the workflow waits for approval before running. The workflow is `publish.yml`; the npm configuration must use that filename only, without `.github/workflows/`.
3. Enable npm account 2FA. The npm organization/scope `@d1g1tal` must exist and your account must have publishing access. For a brand-new package, npm's package-settings page is not available yet: run `npm login`, then `npm publish --access public --tag bootstrap` locally once to create it (or `npm stage publish` and approve the staged package with 2FA). The manual first publish should use a version that will not conflict with the first automated release; for example, publish `0.0.0` after a build, followed by a release-triggering commit. Never reuse a published version.
4. On [npmjs.com](https://www.npmjs.com), open `@d1g1tal/tslint` → **Settings → Trusted publishing**, select **GitHub Actions**, and enter owner `D1g1talEntr0py`, repository `tslint`, workflow `publish.yml`, and environment `npm`. Enable **npm publish** (not just staging). Complete a successful automated publish within two days of configuring trust; otherwise recreate the expired configuration.
5. Once trusted publishing works, optionally select **Require two-factor authentication and disallow tokens** in npm package settings and revoke any obsolete npm tokens. No `NPM_TOKEN` GitHub secret is needed for trusted publishing.

See [npm trusted publishing](https://docs.npmjs.com/trusted-publishers) and [GitHub deployment environments](https://docs.github.com/en/actions/deployment/targeting-different-environments/using-environments-for-deployment).

## License

MIT
