// `just tools-manifest-build`: read the members site's public cards feed and
// write src/lib/generated/tools-manifest.json, the data every public tool page
// and the sitemap are prerendered from. The build itself reads no network, so
// this is the one place tool data enters the repository. Nobody types it in.
//
// Three modes:
//   (none)        read the live feed and write the file, with the time of the read.
//   --check       no network. The committed file must be exactly what this
//                 generator writes from its own rows, so a hand edit or an
//                 extra field fails. `//:tools_manifest_drift_test` runs it.
//   --check-live  read the live feed and fail when a page would differ from
//                 it: a new tool, a removed tool, a changed name or photo.
//                 `just tools-manifest-check-live` runs it. It writes nothing.
//
// A field of the feed that this site does not show is dropped and named in the
// output. A dropped field whose name looks private is named on its own line.
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { CARDS_URL, diffTools, readToolsFeed, readToolsManifest, renderToolsManifest } from './lib/tools-content.mjs';

// `bazel run //:*_write` (tools/bazel/in_workspace.mjs) names the checkout;
// the read-only drift test and a direct run use this file's own tree.
const ROOT = process.env.GFTB_WORKSPACE_ROOT ?? fileURLToPath(new URL('..', import.meta.url));
const OUT_FILE = path.join(ROOT, 'src', 'lib', 'generated', 'tools-manifest.json');
const FETCH_TIMEOUT_MS = 15_000;

function mode(args) {
	if (args.length === 0) return 'write';
	if (args.length === 1 && args[0] === '--check') return 'check';
	if (args.length === 1 && args[0] === '--check-live') return 'check-live';
	throw new Error(`unsupported arguments: ${args.join(' ')}`);
}

async function readLiveFeed() {
	const response = await fetch(CARDS_URL, {
		redirect: 'error',
		signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
		headers: { accept: 'application/json' },
	});
	if (response.status !== 200) throw new Error(`the cards feed answered ${response.status}`);
	const read = readToolsFeed(await response.json());
	if (!read.ok) throw new Error('the cards feed has no list of tools');
	// An empty answer would delete every page. Refuse it. The operator removes
	// the last tool's page by hand if the shelf is ever truly empty.
	if (read.tools.length === 0) throw new Error('the cards feed lists no tool. Nothing was written');
	return read;
}

function report(read) {
	if (read.skipped > 0) console.warn(`tools-manifest: skipped ${read.skipped} row(s) with no good slug or name`);
	if (read.dropped.length > 0)
		console.log(`tools-manifest: dropped feed field(s) not shown here: ${read.dropped.join(', ')}`);
	if (read.private.length > 0)
		console.warn(`tools-manifest: PRIVATE-LOOKING FIELD IN THE PUBLIC FEED, dropped: ${read.private.join(', ')}`);
	if (read.refused.length > 0)
		console.warn(
			`tools-manifest: TEXT IN THE PUBLIC FEED THAT IS TOO LONG OR LOOKS PRIVATE, dropped: ${read.refused.join(', ')}`,
		);
}

async function main() {
	const selected = mode(process.argv.slice(2));

	if (selected === 'check') {
		const committed = await fs.readFile(OUT_FILE, 'utf8');
		const { fetchedAt, tools, extra } = readToolsManifest(committed);
		if (extra.length > 0) throw new Error(`tools-manifest-check: unexpected key(s): ${extra.join(', ')}`);
		if (renderToolsManifest(tools, fetchedAt) !== committed)
			throw new Error(
				'tools-manifest-check: the committed file is not what the generator writes. Run just tools-manifest-build',
			);
		console.log(`tools-manifest-check: ${tools.length} tool(s), read ${fetchedAt}, generator-shaped`);
		return;
	}

	const read = await readLiveFeed();
	report(read);

	if (selected === 'check-live') {
		const { fetchedAt, tools } = readToolsManifest(await fs.readFile(OUT_FILE, 'utf8'));
		const lines = diffTools(tools, read.tools);
		if (lines.length > 0) {
			for (const line of lines) console.error(`tools-manifest-check-live: ${line}`);
			throw new Error(
				`tools-manifest-check-live: the pages built from the read of ${fetchedAt} differ from the live feed. Run just tools-manifest-build, commit and release`,
			);
		}
		console.log(`tools-manifest-check-live: ${tools.length} tool page(s) match the live feed (read ${fetchedAt})`);
		return;
	}

	// The time changes only when a tool does, so a rebuild with no change in
	// the feed leaves the file byte for byte as it was.
	let fetchedAt = `${new Date().toISOString().slice(0, 19)}Z`;
	try {
		const before = readToolsManifest(await fs.readFile(OUT_FILE, 'utf8'));
		if (diffTools(before.tools, read.tools).length === 0) fetchedAt = before.fetchedAt;
	} catch {
		// No file yet, or one this generator did not write.
	}
	await fs.mkdir(path.dirname(OUT_FILE), { recursive: true });
	await fs.writeFile(OUT_FILE, renderToolsManifest(read.tools, fetchedAt));
	console.log(
		`tools-manifest-build: ${read.tools.length} tool(s) -> src/lib/generated/tools-manifest.json (read ${fetchedAt})`,
	);
}

main().catch((err) => {
	console.error(err instanceof Error ? err.message : err);
	process.exit(1);
});
