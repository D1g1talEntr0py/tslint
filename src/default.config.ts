import { tslint, type Config } from './index.ts';

const config: Config[] = tslint({ tsconfigRootDir: process.cwd() });

export default config;
