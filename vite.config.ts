import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { accessibilityPlugin } from '@tummycrypt/vite-plugin-a11y';
import { defineConfig, type Plugin, type PluginOption } from 'vite';
import kitConfig from './kit.config.js';
import pkg from './package.json';

// Stamped Bazel build actions set BUILD_COMMIT_SHA from their stable-status
// input. Dev runs may supply it explicitly; otherwise they report unknown.
// The stamp (scripts/bazel/workspace-status.sh) carries an EXPLICITLY
// supplied identity only and is already truncated to 7 chars at that source,
// so no 40-hex value can ever be inlined below. The footer provenance line
// (src/lib/build-info.ts) consumes __COMMIT_SHORT__ and renders nothing for
// 'unknown', which keeps local builds provenance-free.
const commitHash = process.env.BUILD_COMMIT_SHA || 'unknown';
const buildInfo = {
	version: pkg.version,
	commitHash,
	commitShort: commitHash === 'unknown' ? 'unknown' : commitHash.slice(0, 7),
};

// Bundle profiling: `ANALYZE=1 just build` (or `just analyze`) emits an
// interactive treemap at .bundle-stats/stats.html. Loaded lazily at module
// scope so ordinary builds never touch the plugin (it is a devDependency
// only). BUILD_ANALYZE is honored for backwards compatibility with the old
// Justfile recipe. Mirrors MassageIthaca/vite.config.ts.
const analyzePlugins: PluginOption[] = [];
const analyzeRequested =
	process.env.ANALYZE === '1' ||
	process.env.ANALYZE === 'true' ||
	process.env.BUILD_ANALYZE === '1' ||
	process.env.BUILD_ANALYZE === 'true';
if (analyzeRequested) {
	const { visualizer } = await import('rollup-plugin-visualizer');
	analyzePlugins.push(
		visualizer({
			filename: process.env.ANALYZE_OUTPUT_PATH ?? '.bundle-stats/stats.html',
			template: 'treemap',
			gzipSize: true,
			brotliSize: true,
		}) as Plugin,
	);
}

// Rehearsal-only list-signup capture modal (src/lib/components/SubscribeCapture.svelte),
// off unless the build sets PUBLIC_SUBSCRIBE_CAPTURE=1 (or true). The flag is
// exported to the app as __SUBSCRIBE_CAPTURE__ (below) so an off build
// tree-shakes the mount; this plugin closes the remaining gap, because the
// bundler still emits a chunk for a dynamic import it has resolved even once
// the call site is gone. With the flag off, the component's one import edge
// (src/lib/subscribe-capture-load.ts) resolves to a stub that exports null,
// so no byte of the component, its copy or its endpoint reaches the artifact.
const subscribeCaptureEnabled =
	process.env.PUBLIC_SUBSCRIBE_CAPTURE === '1' || process.env.PUBLIC_SUBSCRIBE_CAPTURE === 'true';
const SUBSCRIBE_CAPTURE_OFF_ID = '\0gftb:subscribe-capture-off';
function subscribeCaptureFlagPlugin(enabled: boolean): Plugin {
	return {
		name: 'gftb-subscribe-capture-flag',
		enforce: 'pre',
		resolveId(source) {
			if (enabled) return null;
			return source.endsWith('components/SubscribeCapture.svelte') ? SUBSCRIBE_CAPTURE_OFF_ID : null;
		},
		load(id) {
			return id === SUBSCRIBE_CAPTURE_OFF_ID ? 'export default null;' : null;
		},
	};
}

export default defineConfig({
	plugins: [
		subscribeCaptureFlagPlugin(subscribeCaptureEnabled),
		tailwindcss(),
		accessibilityPlugin({
			wcagLevel: 'AA',
			failOnError: false,
		}),
		// SvelteKit 3: the former svelte.config.js options live in kit.config.js
		// and are passed to the plugin here.
		sveltekit(kitConfig),
		...analyzePlugins,
	],

	// Build-time constants. Source that reads __VERSION__ / __COMMIT_HASH__
	// should declare them as ambient globals (see src/app.d.ts when needed).
	define: {
		__VERSION__: JSON.stringify(buildInfo.version),
		__COMMIT_HASH__: JSON.stringify(buildInfo.commitHash),
		__COMMIT_SHORT__: JSON.stringify(buildInfo.commitShort),
		// Rehearsal-only list-signup capture modal. Off unless the build sets
		// PUBLIC_SUBSCRIBE_CAPTURE=1 (or true); off means the component is
		// neither imported nor mounted (src/lib/subscribe-capture-flag.ts).
		__SUBSCRIBE_CAPTURE__: JSON.stringify(subscribeCaptureEnabled),
		// Gated membership surface tailnet source (src/lib/gated/manifest.ts).
		// Empty unless the build sets PUBLIC_TAILNET_PROBE_URL; empty skips it,
		// so a public build carries no tailnet hostname or address.
		__TAILNET_PROBE_URL__: JSON.stringify(process.env.PUBLIC_TAILNET_PROBE_URL ?? ''),
		// Reviewer and dev builds only: PUBLIC_MEMBERSHIP_FIXTURE=1 (or true)
		// lets ?flags=membership serve a fixture manifest. Any other build
		// dead-code-eliminates the fixture module and its links.
		// Public opening (O-M6, TIN-3847): PUBLIC_MEMBERSHIP_PUBLIC=1 fetches the
		// manifest with no cookie, because every visitor may read it then. Off by
		// default, exactly 1 turns it on.
		__MEMBERSHIP_PUBLIC__: JSON.stringify(process.env.PUBLIC_MEMBERSHIP_PUBLIC === '1'),
		__MEMBERSHIP_FIXTURE__: JSON.stringify(['1', 'true'].includes(process.env.PUBLIC_MEMBERSHIP_FIXTURE ?? '')),
		// The public give page (TIN-3818). Off by default, exactly 1 builds
		// /give. The committed //:build leaves it off, so production has no
		// /give until Jess opens it (src/lib/give-flag.ts).
		__GIVE_PAGE__: JSON.stringify(process.env.PUBLIC_GIVE_PAGE === '1'),
	},

	build: {
		reportCompressedSize: true,
		chunkSizeWarningLimit: 250,

		// CSS code splitting + Lightning CSS minification (mirrors MI).
		cssCodeSplit: true,
		cssMinify: 'lightningcss',
	},
});
