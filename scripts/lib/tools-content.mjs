// The public tool pages' data: what `just tools-manifest-build` keeps from the
// members site's public cards feed, and how it is written and compared.
//
// The feed is the one the home page's Tools window reads in the browser
// (src/lib/tools/cards.ts). It holds what the members Tools page shows a
// signed-out visitor. This module keeps a fixed list of fields and nothing
// else: the slug, the public name, the use, the category label, the public
// photo with its alt text, the public description and the list of what comes
// with the tool. The last two are kept when the feed carries them and are
// empty when it does not. Any other field in the feed is dropped and named in
// the report, so a field that says where a tool lives or who holds it can
// never reach a page or this repository. The status line is dropped too: a
// built page would show a stale one.

/** The members Tools page. Tool pages and photos live under it. */
export const TOOLS_URL = 'https://members.greatfallstoolbus.org/tools';
/** The public cards feed. */
export const CARDS_URL = `${TOOLS_URL}/cards.json`;

/** Every field of a feed row this module reads. `availability` is read and never kept. */
const KNOWN_FIELDS = new Set([
	'slug',
	'name',
	'use',
	'category',
	'categoryLabel',
	'availability',
	'photo',
	'description',
	'comesWith',
]);
const KNOWN_PHOTO_FIELDS = new Set(['src', 'srcset', 'width', 'height', 'alt']);
/** A field name that would say where a tool is or whose it is. Reported loudly. */
const PRIVATE_FIELD = /lives|place|location|address|where|shelf|holder|owner|member|person|donor|email|phone|contact/iu;

const USES = ['build', 'grow', 'camp', 'cook', 'sew', 'ride', 'play', 'more'];
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const SLUG_MAX = 64;
const NAME_MAX = 120;
const LABEL_MAX = 60;
const ALT_MAX = 300;
// The members feed's own caps for the two fields. A longer value is dropped,
// never cut, as the feed does.
const DESCRIPTION_MAX = 4000;
const ITEM_MAX = 200;
const ITEMS_MAX = 100;
/**
 * Free text that would say where a tool is or how to reach a person: a mail
 * address, a telephone number, a web address, markup or the members page's
 * "Lives" line. Text that matches is dropped whole and named in the report.
 * It is a second check. The members site decides what is public.
 */
const PRIVATE_TEXT =
	/@|[<>]|https?:|www\.|\bLives\s*(?::|\b(?:at|in|on|with)\b)|\b\d{3}[\s.-]?\d{3}[\s.-]?\d{4}\b|\(\d{3}\)\s*\d{3}/iu;
/** The search index reads at most 200 pages, and the site has others. */
export const TOOLS_MAX = 150;
const PHOTO = /^https:\/\/members\.greatfallstoolbus\.org\/tools\/photo\/[0-9a-f]{64}\/(?:480|960|1600)\.jpg$/u;

function text(value, max) {
	if (typeof value !== 'string') return null;
	const trimmed = value.replace(/\s+/gu, ' ').trim();
	return trimmed.length > 0 && trimmed.length <= max ? trimmed : null;
}

/**
 * The public description: plain text, with a blank line between paragraphs.
 * '' when the feed has none, when it is too long or when it looks private.
 */
function keepDescription(value, refused, slug) {
	if (typeof value !== 'string') return '';
	const paragraphs = value
		.split(/\n\s*\n|\r\n\s*\r\n/u)
		.map((paragraph) => paragraph.replace(/\s+/gu, ' ').trim())
		.filter((paragraph) => paragraph !== '');
	const joined = paragraphs.join('\n\n');
	if (joined === '') return '';
	if (joined.length > DESCRIPTION_MAX || PRIVATE_TEXT.test(joined)) {
		refused.push(`${slug}: description`);
		return '';
	}
	return joined;
}

/** What comes with the tool: short lines of plain text. [] when the feed has none. */
function keepComesWith(value, refused, slug) {
	if (!Array.isArray(value)) return [];
	const items = [];
	for (const raw of value.slice(0, ITEMS_MAX)) {
		const item = text(raw, ITEM_MAX);
		if (!item) continue;
		if (PRIVATE_TEXT.test(item)) {
			refused.push(`${slug}: comesWith`);
			return [];
		}
		if (!items.includes(item)) items.push(item);
	}
	return items;
}

function keepPhoto(value, refused, slug) {
	if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
	const { src, srcset, width, height, alt } = value;
	if (typeof src !== 'string' || !PHOTO.test(src) || typeof srcset !== 'string') return null;
	const candidates = srcset.split(',').map((candidate) => candidate.trim());
	if (candidates.length === 0 || candidates.length > 4) return null;
	for (const candidate of candidates) {
		const [address, descriptor, ...rest] = candidate.split(/\s+/u);
		if (rest.length > 0 || !PHOTO.test(address ?? '') || !/^\d{3,4}w$/u.test(descriptor ?? '')) return null;
	}
	if (!Number.isInteger(width) || !Number.isInteger(height)) return null;
	if (width < 1 || height < 1 || width > 4000 || height > 4000) return null;
	let altText = typeof alt === 'string' ? alt.replace(/\s+/gu, ' ').trim().slice(0, ALT_MAX).trimEnd() : '';
	if (PRIVATE_TEXT.test(altText)) {
		refused.push(`${slug}: photo.alt`);
		altText = '';
	}
	return { src, srcset: candidates.join(', '), width, height, alt: altText };
}

/**
 * Reads a parsed feed answer. Returns the kept tools in the feed's order, the
 * names of every field that was dropped, and those of them that look private.
 * A row with no good slug or name is skipped and counted. Never throws.
 *
 * @param {unknown} value
 */
export function readToolsFeed(value) {
	const tools = [];
	const dropped = new Set();
	/** Text that was dropped because it looks private, as "slug: field". */
	const refused = [];
	let skipped = 0;
	const rows =
		typeof value === 'object' && value !== null && !Array.isArray(value) && Array.isArray(value.tools)
			? value.tools
			: null;
	if (rows === null) return { ok: false, tools, dropped: [], private: [], refused, skipped };
	const seen = new Set();
	for (const raw of rows.slice(0, TOOLS_MAX)) {
		if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
			skipped += 1;
			continue;
		}
		for (const key of Object.keys(raw)) if (!KNOWN_FIELDS.has(key)) dropped.add(key);
		if (typeof raw.photo === 'object' && raw.photo !== null) {
			for (const key of Object.keys(raw.photo)) if (!KNOWN_PHOTO_FIELDS.has(key)) dropped.add(`photo.${key}`);
		}
		const name = text(raw.name, NAME_MAX);
		const slug = raw.slug;
		if (typeof slug !== 'string' || slug.length > SLUG_MAX || !SLUG.test(slug) || seen.has(slug) || !name) {
			skipped += 1;
			continue;
		}
		// A name that looks private takes its whole row with it: a tool has no page without a name.
		if (PRIVATE_TEXT.test(name)) {
			refused.push(`${slug}: name`);
			skipped += 1;
			continue;
		}
		seen.add(slug);
		let label = text(raw.categoryLabel, LABEL_MAX);
		if (label && PRIVATE_TEXT.test(label)) {
			refused.push(`${slug}: categoryLabel`);
			label = null;
		}
		tools.push({
			slug,
			name,
			use: USES.includes(raw.use) ? raw.use : 'more',
			// "Other" says nothing about a tool, so a page shows no category for it.
			category: label && raw.category !== 'other' ? label : '',
			photo: keepPhoto(raw.photo, refused, slug),
			description: keepDescription(raw.description, refused, slug),
			comesWith: keepComesWith(raw.comesWith, refused, slug),
		});
	}
	const names = [...dropped].sort();
	return {
		ok: true,
		tools,
		dropped: names,
		private: names.filter((key) => PRIVATE_FIELD.test(key)),
		refused,
		skipped: skipped + Math.max(0, rows.length - TOOLS_MAX),
	};
}

/**
 * The generated file. `fetchedAt` is the time of the read, in UTC to the
 * second. Written by JSON.stringify with tabs, which is also how Prettier
 * leaves it.
 *
 * @param {ReturnType<typeof readToolsFeed>['tools']} tools
 * @param {string} fetchedAt
 */
export function renderToolsManifest(tools, fetchedAt) {
	return `${JSON.stringify(
		{
			$generated: 'generated by just tools-manifest-build from the public cards feed; do not edit by hand',
			source: CARDS_URL,
			fetchedAt,
			tools,
		},
		null,
		'\t',
	)}\n`;
}

/**
 * Reads a committed manifest back. The tools go through readToolsFeed again,
 * so a field added by hand does not survive a second render.
 *
 * @param {string} source
 */
export function readToolsManifest(source) {
	const parsed = JSON.parse(source);
	const fetchedAt = typeof parsed?.fetchedAt === 'string' ? parsed.fetchedAt : '';
	if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/u.test(fetchedAt)) throw new Error('tools manifest: bad fetchedAt');
	// A kept row has no categoryLabel: its label is already in `category`.
	const rows = Array.isArray(parsed.tools)
		? parsed.tools.map((tool) => ({ ...tool, categoryLabel: tool?.category, category: undefined }))
		: null;
	const read = readToolsFeed({ tools: rows });
	if (!read.ok || read.skipped > 0 || read.refused.length > 0)
		throw new Error('tools manifest: a row is not a well-formed tool');
	return { fetchedAt, tools: read.tools, extra: Object.keys(parsed).filter((key) => !MANIFEST_KEYS.has(key)) };
}

const MANIFEST_KEYS = new Set(['$generated', 'source', 'fetchedAt', 'tools']);

/**
 * What differs between the committed tools and the live ones, as plain lines.
 * Empty when every page matches the feed.
 *
 * @param {ReturnType<typeof readToolsFeed>['tools']} committed
 * @param {ReturnType<typeof readToolsFeed>['tools']} live
 */
export function diffTools(committed, live) {
	const lines = [];
	const before = new Map(committed.map((tool) => [tool.slug, tool]));
	const after = new Map(live.map((tool) => [tool.slug, tool]));
	for (const tool of live) if (!before.has(tool.slug)) lines.push(`new tool with no page: ${tool.slug}`);
	for (const tool of committed) {
		const now = after.get(tool.slug);
		if (!now) lines.push(`page for a tool the feed no longer lists: ${tool.slug}`);
		else if (JSON.stringify(now) !== JSON.stringify(tool)) lines.push(`changed in the feed: ${tool.slug}`);
	}
	if (lines.length === 0 && committed.map((tool) => tool.slug).join() !== live.map((tool) => tool.slug).join())
		lines.push('the feed lists the tools in another order');
	return lines;
}
