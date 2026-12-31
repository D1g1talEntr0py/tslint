import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		environment: 'node',
		globals: false,
		include: [ 'tests/**/*.test.ts' ],
		exclude: [ 'tests/fixtures/**' ],
		pool: 'forks',
		testTimeout: 60_000,
		coverage: {
			reporter: [ 'text', 'json' ],
			reportsDirectory: 'tests/coverage',
			include: [ 'src/**/*.ts' ],
			exclude: [ 'src/cli.ts' ]
		}
	}
});
