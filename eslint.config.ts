import { tslint } from './src/index.ts';

export default tslint({ tsconfigRootDir: import.meta.dirname, ignores: [ 'tests/fixtures/**' ] });
