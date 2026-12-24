import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { GIVE_COPY } from './give-copy';

// The Saturn QR codes in static/qr/ are committed pictures. They were drawn
// by the saturn_qr rule of the xoxd_theme Bazel module (qr/, at the commit in
// the record), which this public repository cannot fetch: the release that
// carries qr/ is not in the public registry yet. scripts/lib/saturn-qr.json
// records each file, the address it was drawn from, the settings and the
// decode run. This test holds the committed bytes to that record. It does not
// decode a picture: the repository has no QR decoder. docs/attribution.md
// says how to draw them again.

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (relative: string) => readFileSync(path.join(ROOT, relative));
const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

interface SaturnFile {
	path: string;
	sha256: string;
	widthInches: number;
	caption: boolean;
	moduleMillimetres: number;
	narrowestWidthInches: number;
}

interface SaturnCode {
	id: string;
	title: string;
	address: string;
	qrVersion: number;
	files: SaturnFile[];
}

interface SaturnRecord {
	rule: string;
	module: string;
	commit: string;
	ink: string;
	smallestModuleMillimetres: number;
	decode: { reads: number; exact: number; decoders: string[]; conditions: string };
	codes: SaturnCode[];
}

const record = JSON.parse(read('scripts/lib/saturn-qr.json').toString('utf8')) as SaturnRecord;
const homepage = (JSON.parse(read('package.json').toString('utf8')) as { homepage: string }).homepage;

describe('the Saturn QR codes', () => {
	it('are drawn for exactly the give page and the home page', () => {
		expect(record.codes.map((code) => [code.id, code.address])).toEqual([
			['give', 'https://greatfallstoolbus.org/give/'],
			['greatfallstoolbus', 'https://greatfallstoolbus.org/'],
		]);
		expect(record.codes[1].address).toBe(`${homepage}/`);
		expect(record.codes[0].address).toBe(`${homepage}/give/`);
	});

	it('are the recorded bytes', () => {
		const files = record.codes.flatMap((code) => code.files);
		expect(files.map((file) => file.path).sort()).toEqual([
			'static/qr/give-saturn.pdf',
			'static/qr/give-saturn.svg',
			'static/qr/greatfallstoolbus-saturn.svg',
		]);
		for (const file of files) expect(sha256(read(file.path)), file.path).toBe(file.sha256);
	});

	it('name their own address and title, and hold shapes only', () => {
		const unescape = (text: string) => text.replace(/&amp;/gu, '&');
		for (const code of record.codes) {
			for (const file of code.files.filter((entry) => entry.path.endsWith('.svg'))) {
				const svg = read(file.path).toString('utf8');
				expect(unescape(svg.match(/<desc>([^<]*)<\/desc>/u)?.[1] ?? ''), file.path).toBe(code.address);
				expect(unescape(svg.match(/<title>([^<]*)<\/title>/u)?.[1] ?? ''), file.path).toBe(code.title);
				// No script, picture, link, font or text element: nothing loads and nothing runs.
				expect(svg, file.path).not.toMatch(
					/<(?:script|image|a|text|style|foreignObject|use)\b|href=|url\(\s*["']?https?:/iu,
				);
			}
		}
	});

	it('print no module below the size the decode run read', () => {
		expect(record.smallestModuleMillimetres).toBe(0.33);
		for (const file of record.codes.flatMap((code) => code.files)) {
			expect(file.moduleMillimetres, file.path).toBeGreaterThanOrEqual(record.smallestModuleMillimetres);
			expect(file.widthInches, file.path).toBeGreaterThanOrEqual(file.narrowestWidthInches);
		}
	});

	it('record a decode run in which every read gave the address', () => {
		expect(record.decode.decoders).toEqual(['zxing-cpp', 'zbar']);
		// At least one read of each committed file.
		expect(record.decode.reads).toBeGreaterThanOrEqual(record.codes.flatMap((code) => code.files).length);
		expect(record.decode.exact).toBe(record.decode.reads);
		expect(record.decode.conditions).not.toBe('');
	});

	it('are shown on the give page with the caption and the print size', () => {
		const page = read('src/lib/components/GivePage.svelte').toString('utf8');
		expect(page).toContain('src="/qr/give-saturn.svg"');
		expect(page).toContain('href="/qr/give-saturn.pdf"');
		expect(page).toContain('alt={GIVE_COPY.qrAlt}');
		expect(page).toContain('{GIVE_COPY.qrCaption}');
		expect(GIVE_COPY.qrCaption).toContain('greatfallstoolbus.org/give');
		expect(GIVE_COPY.qrAlt).toContain('greatfallstoolbus.org/give');
	});
});
