import { defineConfig } from '@playwright/test';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import e2e from './e2e.config.ts';

// //:give_page_browser_test: the public give page spec (TIN-3818) over
// //:build_give_page, the same static build with PUBLIC_GIVE_PAGE=1, so its
// open rows run. Over the committed //:build, in //:e2e_test, the same spec
// runs its closed rows only.
const testDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export default defineConfig({
	...e2e,
	testMatch: [resolve(testDir, 'give.spec.ts')],
});
