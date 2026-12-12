// The public tool cards, read from the members app in the visitor's browser
// (operator direction of December 12, 2026: tools "featured / listed like a
// shop in the carusel, on the home page, throughout"). The members app serves
// them at /tools/cards.json for this site's origin only. Each card holds what
// the public members Tools page already shows a signed-out visitor: the public
// name, category, the status line and the photo. It holds no Tool ID, no
// person and no place text, and this module keeps only the fields named here.
//
// Nothing here runs at build time: the served HTML carries no tool data, so a
// page never ships a stale tool. Every failure resolves to null, and the
// carousel then shows its plain link to the members Tools page.

/** The members Tools page. Tool pages and photos live under it. */
export const TOOLS_URL = 'https://members.greatfallstoolbus.org/tools';
/** The cards endpoint. */
export const CARDS_URL = 'https://members.greatfallstoolbus.org/tools/cards.json';

/** How many cards the carousel shows. The rest are one tap away on the members page. */
export const CARDS_SHOWN = 12;
/** How long the read may take before the carousel gives up. */
export const CARDS_TIMEOUT_MS = 4000;

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const SLUG_MAX = 64;
const NAME_MAX = 120;
const LINE_MAX = 120;
const ALT_MAX = 300;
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
	categoryLabel: string;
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
 * Validates a parsed answer. Returns only well-formed cards, at most `limit`,
 * and drops everything else, including any field this site does not show.
 * Never throws.
 */
export function parseCards(value: unknown, limit: number = CARDS_SHOWN): ToolCard[] {
	if (typeof value !== 'object' || value === null || Array.isArray(value)) return [];
	const tools = (value as { tools?: unknown }).tools;
	if (!Array.isArray(tools)) return [];
	const cards: ToolCard[] = [];
	const seen = new Set<string>();
	for (const raw of tools) {
		if (cards.length >= limit) break;
		if (typeof raw !== 'object' || raw === null) continue;
		const { slug, name, categoryLabel, availability, photo } = raw as Record<string, unknown>;
		if (typeof slug !== 'string' || slug.length > SLUG_MAX || !SLUG.test(slug) || seen.has(slug)) continue;
		const publicName = text(name, NAME_MAX);
		if (!publicName) continue;
		const status =
			typeof availability === 'object' && availability !== null
				? text((availability as { text?: unknown }).text, LINE_MAX)
				: null;
		seen.add(slug);
		cards.push({
			slug,
			name: publicName,
			categoryLabel: text(categoryLabel, LINE_MAX) ?? '',
			availability: status ?? '',
			photo: parsePhoto(photo),
		});
	}
	return cards;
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
 * The one read every carousel on a visit shares, so moving between pages asks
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
