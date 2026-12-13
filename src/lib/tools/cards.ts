// The public tool cards, read from the members app in the visitor's browser
// (operator direction of December 12, 2026: tools "featured / listed like a
// shop in the carusel, on the home page, throughout"). The members app serves
// them at /tools/cards.json for this site's origin only. Each card holds what
// the public members Tools page already shows a signed-out visitor: the public
// name, its use (build, camp, cook), the status line and the photo. It holds
// no Tool ID, no person and no place text, and this module keeps only the
// fields named here.
//
// The window (TIN-9181, operator direction of December 12, 2026: an "easy and
// appealing way for visitors to flick through and explore our tools"; and of
// December 13, 2026: no "side scroll for homepage tool view"): a page shows a
// few tools, not the whole list. shopWindow picks them: tools with a photo
// first, then a spread across uses. A tool with no photo is drawn as its own
// name on a block in the colour of its use.
//
// Nothing here runs at build time: the served HTML carries no tool data, so a
// page never ships a stale tool. Every failure resolves to null, and the
// window then shows its plain link to the members Tools page.

/** The members Tools page. Tool pages and photos live under it. */
export const TOOLS_URL = 'https://members.greatfallstoolbus.org/tools';
/** The cards endpoint. */
export const CARDS_URL = 'https://members.greatfallstoolbus.org/tools/cards.json';

/**
 * How many tools the home page's window shows: one large and six small. The
 * count fills every row at each width (src/app.css). The rest are one tap
 * away on the members page.
 */
export const WINDOW_HOME = 7;
/** How many the smaller window at the foot of /join and /log shows. */
export const WINDOW_COMPACT = 4;
/** How long the read may take before the window gives up. */
export const CARDS_TIMEOUT_MS = 4000;

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const SLUG_MAX = 64;
const NAME_MAX = 120;
const LINE_MAX = 120;
const ALT_MAX = 300;
/** How many rows of an answer are read at all. The members list holds far fewer. */
const ROWS_MAX = 500;

/**
 * The uses the members app names (platform src/lib/tools/uses.ts). A card with
 * any other value, or none, is drawn as 'more'.
 */
export const TOOL_USES = ['build', 'grow', 'camp', 'cook', 'sew', 'ride', 'play', 'more'] as const;
export type ToolUse = (typeof TOOL_USES)[number];
const STATUSES = ['available', 'on_loan', 'not_available'] as const;
export type ToolStatus = (typeof STATUSES)[number];
/** A photo address is a members tool photo rendition and nothing else. */
const PHOTO = /^https:\/\/members\.greatfallstoolbus\.org\/tools\/photo\/[0-9a-f]{64}\/(?:480|960|1600)\.jpg$/u;

export interface ToolCardPhoto {
	src: string;
	srcset: string;
	width: number;
	height: number;
	alt: string;
}

export interface ToolCard {
	slug: string;
	name: string;
	/** What a visitor would do with it. Sets the colour and mark of a tool with no photo. */
	use: ToolUse;
	/** The status, or '' when the members page shows none. */
	status: ToolStatus | '';
	/** The status line as the members page shows it, or '' when it shows none. */
	availability: string;
	/** Null for a tool with no photo yet. */
	photo: ToolCardPhoto | null;
}

/** The tool's own page on the members site. */
export function toolHref(slug: string): string {
	return `${TOOLS_URL}/${slug}`;
}

function text(value: unknown, max: number): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim();
	return trimmed.length > 0 && trimmed.length <= max ? trimmed : null;
}

function parsePhoto(value: unknown): ToolCardPhoto | null {
	if (typeof value !== 'object' || value === null) return null;
	const { src, srcset, width, height, alt } = value as Record<string, unknown>;
	if (typeof src !== 'string' || !PHOTO.test(src)) return null;
	if (typeof srcset !== 'string') return null;
	const candidates = srcset.split(',').map((candidate) => candidate.trim());
	if (candidates.length === 0 || candidates.length > 4) return null;
	for (const candidate of candidates) {
		const [address, descriptor, ...rest] = candidate.split(/\s+/u);
		if (rest.length > 0 || !PHOTO.test(address ?? '') || !/^\d{3,4}w$/u.test(descriptor ?? '')) return null;
	}
	if (typeof width !== 'number' || typeof height !== 'number') return null;
	if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > 4000 || height > 4000)
		return null;
	return {
		src,
		srcset: candidates.join(', '),
		width,
		height,
		alt: typeof alt === 'string' ? alt.trim().slice(0, ALT_MAX) : '',
	};
}

/**
 * Validates a parsed answer. Returns every well-formed card in the members
 * order, and drops everything else, including any field this site does not
 * show. Never throws.
 */
export function parseCards(value: unknown): ToolCard[] {
	if (typeof value !== 'object' || value === null || Array.isArray(value)) return [];
	const tools = (value as { tools?: unknown }).tools;
	if (!Array.isArray(tools)) return [];
	const cards: ToolCard[] = [];
	const seen = new Set<string>();
	for (const raw of tools.slice(0, ROWS_MAX)) {
		if (typeof raw !== 'object' || raw === null) continue;
		const { slug, name, use, availability, photo } = raw as Record<string, unknown>;
		if (typeof slug !== 'string' || slug.length > SLUG_MAX || !SLUG.test(slug) || seen.has(slug)) continue;
		const publicName = text(name, NAME_MAX);
		if (!publicName) continue;
		const state =
			typeof availability === 'object' && availability !== null
				? (availability as { status?: unknown; text?: unknown })
				: null;
		const line = state ? text(state.text, LINE_MAX) : null;
		const status = STATUSES.find((known) => known === state?.status);
		seen.add(slug);
		cards.push({
			slug,
			name: publicName,
			use: TOOL_USES.find((known) => known === use) ?? 'more',
			// A status with no line, or a line with no known status, shows nothing.
			status: line && status ? status : '',
			availability: line && status ? line : '',
			photo: parsePhoto(photo),
		});
	}
	return cards;
}

/** The visitor's own calendar day, as a whole number. It turns the window once a day. */
export function windowDay(now: Date = new Date()): number {
	return Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / 86_400_000);
}

/**
 * Picks the tools a window shows, at most `count`, from every card.
 *
 * 1. Tools with a photo come first, so the window opens on a photograph.
 * 2. Each pick comes from the use with the fewest tools in the window so far,
 *    so it reads as a spread of the shelf and not as seven saws.
 * 3. A name already in the window is passed over while another tool is left.
 *    Three tools are named "Circular saw", and one stands for them.
 * 4. `day` turns each list by one place, so the window changes from day to
 *    day and every tool takes its turn. Within a day it holds still.
 *
 * Pure: the same cards, count and day give the same window.
 */
export function shopWindow(cards: readonly ToolCard[], count: number, day = 0): ToolCard[] {
	const turn = <T>(list: T[]): T[] => {
		if (list.length < 2) return list;
		const from = ((Math.trunc(day) % list.length) + list.length) % list.length;
		return [...list.slice(from), ...list.slice(0, from)];
	};
	const picked: ToolCard[] = [];
	const passed: ToolCard[] = [];
	const names = new Set<string>();
	const shown = new Map<ToolUse, number>();
	const take = (pool: ToolCard[]): void => {
		const shelves = turn(
			TOOL_USES.map((use) => turn(pool.filter((card) => card.use === use))).filter((shelf) => shelf.length > 0),
		);
		while (picked.length < count) {
			let next: ToolCard[] | null = null;
			for (const shelf of shelves) {
				if (shelf.length === 0) continue;
				if (next === null || (shown.get(shelf[0].use) ?? 0) < (shown.get(next[0].use) ?? 0)) next = shelf;
			}
			const card = next?.shift();
			if (!card) return;
			const name = card.name.toLowerCase();
			if (names.has(name)) {
				passed.push(card);
				continue;
			}
			names.add(name);
			shown.set(card.use, (shown.get(card.use) ?? 0) + 1);
			picked.push(card);
		}
	};
	take(cards.filter((card) => card.photo !== null));
	take(cards.filter((card) => card.photo === null));
	// Only repeats of a name are left: better a second "Circular saw" than a gap.
	return [...picked, ...passed].slice(0, Math.max(0, count));
}

export interface CardsSeams {
	fetchImpl?: typeof fetch;
	timeoutMs?: number;
	url?: string;
}

/**
 * Reads the cards once. Null for a network error, a timeout, any status but
 * 200, a body that is not JSON, or an answer with no well-formed card. Sends
 * no cookie and no referrer. Never rejects.
 */
export async function fetchCards(seams: CardsSeams = {}): Promise<ToolCard[] | null> {
	const { fetchImpl = (input, init) => fetch(input, init), timeoutMs = CARDS_TIMEOUT_MS, url = CARDS_URL } = seams;
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), timeoutMs);
	try {
		const response = await fetchImpl(url, {
			method: 'GET',
			credentials: 'omit',
			referrerPolicy: 'no-referrer',
			signal: controller.signal,
		});
		if (response.status !== 200) return null;
		if (!/^application\/json\s*(?:;|$)/iu.test(response.headers.get('content-type') ?? '')) return null;
		const cards = parseCards(await response.json());
		return cards.length > 0 ? cards : null;
	} catch {
		return null;
	} finally {
		clearTimeout(timer);
	}
}

let shared: Promise<ToolCard[] | null> | null = null;

/**
 * The one read every window on a visit shares, so moving between pages asks
 * the members app once. Browser only. A failed read is not kept, so the next
 * page tries again.
 */
export function loadCards(seams?: CardsSeams): Promise<ToolCard[] | null> {
	if (typeof window === 'undefined') return Promise.resolve(null);
	if (!shared) {
		const read = fetchCards(seams);
		shared = read;
		void read.then((cards) => {
			if (cards === null && shared === read) shared = null;
		});
	}
	return shared;
}

/** Test seam: forget the shared read. */
export function resetCards(): void {
	shared = null;
}
