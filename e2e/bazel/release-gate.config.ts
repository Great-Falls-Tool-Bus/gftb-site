import { defineConfig } from '@playwright/test';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import smoke from './browser-acceptance.config.ts';

// //:release_gate_browser_test: what a visitor needs from a release. Links,
// the page with scripts off and contrast. The wiper, parallax, glass and
// reveal specs stay in //:browser_smoke_test and //:e2e_test and do not block
// a release (docs/operating-rules.md, "Release gate").
const testDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export const RELEASE_GATE_SPECS = [
	'acceptance-404.spec.ts',
	'acceptance-contrast.spec.ts',
	'acceptance-no-js.spec.ts',
	'home-join-path.spec.ts',
];

export default defineConfig({
	...smoke,
	testMatch: RELEASE_GATE_SPECS.map((name) => resolve(testDir, name)),
});
