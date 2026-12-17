import { defineConfig } from '@playwright/test';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import e2e from './e2e.config.ts';

// //:give_page_browser_test: the public give page spec (TIN-3818) alone over
// //:build, which sets PUBLIC_GIVE_PAGE=1. //:e2e_test runs the same spec
// with every other one.
const testDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export default defineConfig({
	...e2e,
	testMatch: [resolve(testDir, 'give.spec.ts')],
});
