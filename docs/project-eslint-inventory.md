# Local ESLint configuration inventory

Snapshot of the projects under `/home/d1g1tal/development/projects`, excluding `loadr`, `schemastore` and `tsconfig`. Active configuration is recorded below; commented-out configurations are not active. This is a migration inventory, not a claim that the shared defaults reproduce every project's rules exactly.

Most standalone configurations combine `@eslint/js` recommended, `typescript-eslint` recommended and recommended-type-checked, and `eslint-plugin-jsdoc` flat/recommended-typescript. They use the TypeScript parser, TypeScript-mode JSDoc with a structured `template` tag, and disable `@typescript-eslint/unbound-method`, `restrict-template-expressions` and `no-unsafe-enum-comparison`. Their unused-variable rules ignore underscore-prefixed arguments, variables, caught errors and array elements, and ignore rest siblings. Common JSDoc overrides disable `tag-lines` and `no-defaults` and do not check destructured parameter names. Most use tabs, LF, single quotes and semicolons; some also prohibit trailing commas. The shared config implements these using `@stylistic` rules rather than deprecated core formatting rules.

| Project | Active config and deviations |
| --- | --- |
| `chrysalis` | Type-checked with `project: true`; compat recommended, `lintAllEsApis: true`; ignores tests, dist and config files. JSDoc returns remain required by its recommended preset; no custom `require-jsdoc` or trailing-comma rule. |
| `collections` | Type-checked with project service; compat recommended; shared Node/browser globals; ignores tests and `benchmark`; disallows types in JSDoc, requires docs on arrows/classes/function expressions/methods, and disables type checking for scripts. |
| `date-time-js` | JavaScript flat config with untyped TypeScript recommended rules; Node globals; ignores tests, benchmarks, `src/@types` and config files; permits explicit `any`. No active JSDoc, compatibility or formatting preset. |
| `esbuild-library` | Type-checked with project service; JSDoc required on classes/function expressions/methods; ignores tests and disables type checking for scripts. |
| `esbuild-plugin-swc-minify` | As `esbuild-library`, with shared Node/browser globals, trailing-comma restriction, JSDoc returns disabled and property method signatures. Restricts direct TypeScript imports in `src/errors.ts` and `src/tsbuild.ts`. |
| `esbuild-plugin-tsbuild` | No ESLint configuration, lint script or ESLint dependencies. |
| `evicting-cache` | Uses `tslint({ tsconfigRootDir: import.meta.dirname, compat: true })`; lints `src` and `tests`. |
| `krypton` | Type-checked with project service; compat recommended and `lintAllEsApis: true`; ignores tests and disables type checking for scripts. JSDoc returns remain required by the recommended preset; no custom `require-jsdoc` or trailing-comma rule. |
| `media-type` | Type-checked with project service; compat recommended; JSDoc required on arrows/classes/function expressions/methods; trailing commas prohibited; property method signatures; ignores tests and disables type checking for scripts. |
| `subscribr` | Same active ESLint configuration pattern as `krypton`. |
| `transportr` | Type-checked with project service; compat recommended, `lintAllEsApis: true`, and ES-X `restrict-to-es2024` plus `restrict-to-es2024-intl-api`; JSDoc required on classes/function expressions/methods but not arrows; trailing commas prohibited; property method signatures; ignores tests and disables type checking for scripts. |
| `tsbuild` | Type-checked with project service; JSDoc returns disabled, classes/function expressions/methods documented, trailing commas prohibited and property method signatures; ignores tests and disables type checking for scripts. Restricts TypeScript imports in `src/shared/errors.ts` and `src/cli.ts`. |
| `tslint` | Uses its own shared config, ignoring `tests/fixtures`; lints `src` and `tests`. |
| `tsnode` | As `tsbuild`, without restricted imports; explicitly enables `no-unnecessary-type-assertion` and configures `jsdoc/multiline-blocks` with `noZeroLineText: false`. |
| `type-guardian` | Uses `tslint({ tsconfigRootDir: import.meta.dirname, compat: true })`; lints `src` and `tests`. |
| `watchr` | Type-checked with `project: true`; JSDoc returns disabled, classes/function expressions/methods documented and trailing commas prohibited; tests have relaxed type-safety and JSDoc rules. Ignores `src/@types`, coverage and `tests/dist-smoke`; disables type checking for scripts. |

The standalone configurations with TypeScript 7 import a local TypeScript 6 resolution hook, except `chrysalis` and `date-time-js`. The shared package instead provides TypeScript 6 to its own `typescript-eslint`. The browser-targeted projects with active compat are `chrysalis`, `collections`, `evicting-cache`, `krypton`, `media-type`, `subscribr`, `transportr` and `type-guardian`. `transportr` alone uses ES-X. Some projects declare `@eslint/compat`, `globals`, or separate TypeScript ESLint packages without using them in their active config.

## Declared lint dependencies

These are manifest ranges, not necessarily installed versions. All standalone configurations below declare `@eslint/js` `^10.0.1`. `globals` is listed when declared, even if the config does not import it.

| Project | ESLint | typescript-eslint | JSDoc | Other lint dependencies |
| --- | --- | --- | --- | --- |
| `chrysalis` | `^10.14.0` | `^8.72.1` | `^65.4.5` | compat `^7.0.2`, globals `^17.14.0` |
| `collections` | `^10.17.0` | `8.79.0` | `^65.10.4` | `@eslint/compat` `^2.1.1`, compat `^7.0.2`, globals `^17.15.1` |
| `date-time-js` | `^10.5.0` | `^8.61.0` | `^63.0.2` | `@eslint/eslintrc` `^3.3.5`, parser and plugin `^8.61.0`, globals `^17.6.0` |
| `esbuild-library` | `^10.17.0` | `^8.77.0` | `^65.9.2` | `@typescript-eslint/eslint-plugin` `^8.77.0` |
| `esbuild-plugin-swc-minify` | `^10.17.0` | `^8.77.0` | `^65.9.2` | globals `^17.15.1` |
| `esbuild-plugin-tsbuild` | — | — | — | none |
| `evicting-cache` | bundled | bundled | bundled | `@d1g1tal/tslint` `../tslint` |
| `krypton` | `^10.17.0` | `^8.77.0` | `^65.9.2` | `@eslint/compat` `^2.1.1`, compat `^7.0.2` |
| `media-type` | `^10.17.0` | `^8.77.0` | `^65.9.2` | compat `^7.0.2` |
| `subscribr` | `^10.17.0` | `^8.77.0` | `^65.9.2` | `@eslint/compat` `^2.1.1`, compat `^7.0.2` |
| `transportr` | `^10.17.0` | `^8.77.0` | `^65.10.0` | compat `^7.0.2`, ES-X `^10.1.0`, globals `^17.15.1` |
| `tsbuild` | `^10.17.0` | `^8.79.0` | `^65.11.0` | — |
| `tslint` | `^10.17.0` | `^8.79.0` | `^65.11.0` | `@stylistic/eslint-plugin` `^6.1.2`, globals `^17.15.1`; optional peers compat `^7.0.2`, ES-X `^10.1.0` |
| `tsnode` | `^10.17.0` | `^8.76.0` | `^65.9.0` | — |
| `type-guardian` | bundled | bundled | bundled | `@d1g1tal/tslint` `../tslint` |
| `watchr` | `^10.17.0` | `^8.77.0` | `^65.9.3` | — |

`compat` means `eslint-plugin-compat`, JSDoc means `eslint-plugin-jsdoc`, and ES-X means `eslint-plugin-es-x`. The shared package declares its optional peers separately; the two local consumers do not declare compat directly.

## Mapping differences

Use `typeChecked: false`, `jsdoc: false`, `stylistic: false`, `tests: false`, custom `ignores` and `rules` for `date-time-js`-style syntax-only linting. Disable `no-restricted-exports` as well if default exports must remain permitted. Other defaults such as underscore-aware unused-variable handling are still opinionated and can be overridden. For exact parity, scope `files` to the original source globs.

For `transportr`, install both optional plugins and set `compat: true` and `esX: { target: 'es2024', intl: true }`. Add `{ files: [ 'src/**/*.ts' ], settings: { lintAllEsApis: true } }` as an extra config for projects that use that setting. Extra flat configs can also express per-file import restrictions, JSDoc differences, test exclusions or the existing scripts override:

```ts
import { tslint, tseslint } from '@d1g1tal/tslint';

export default tslint({
	tsconfigRootDir: import.meta.dirname,
	ignores: [ 'tests/**' ]
}, {
	...tseslint.configs.disableTypeChecked,
	files: [ 'scripts/**/*.ts' ]
});
```

The shared defaults deliberately differ from many older configurations: they apply to all TypeScript files, enable named-arrow documentation and prohibit default exports. `compat` and ES-X apply to the configured `files`, including tests unless an additional config disables their rules there. Set `parserOptions: { projectService: false, project: true }` to use the older `project: true` behavior instead of the default project service. Projects with separate test tsconfigs should preserve their applicable parser settings.
