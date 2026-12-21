// The site search's results in place. The footer form is a plain GET form to
// search.xoxd.ai, and it stays one: with scripts off the browser opens the
// results there. With scripts on, a submit first asks the same service for the
// results as JSON and the form lists them under the box. Any answer this
// module cannot use resolves to null, and the form then submits itself the
// plain way, so a visitor always gets an answer.
//
// The request carries the words and nothing else: no cookie, no referrer. It
// is sent only on a submit. No script from another origin is loaded.
import { SITE_NAME } from './page-title';

/** The JSON results for the club's own pages. */
export const SITE_SEARCH_URL = 'https://search.xoxd.ai/widget/gftb/search';
/** How long the read may take before the form falls back. */
export const SITE_SEARCH_TIMEOUT_MS = 4000;
/** The service answers ten at most. */
export const SITE_SEARCH_MAX = 10;

const SITE = 'https://greatfallstoolbus.org';
const TITLE_MAX = 160;
const LINE_MAX = 200;

export interface SiteSearchResult {
	/** A path on this site, so the link stays on it. */
	path: string;
	title: string;
	/** One line of the page's text, or ''. */
	line: string;
}

function clean(value: unknown, max: number): string {
	if (typeof value !== 'string') return '';
	const text = value.replace(/\s+/gu, ' ').trim();
	return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/** This site's path for a result address, or null for any other site or form of address. */
function ownPath(value: unknown): string | null {
	if (typeof value !== 'string' || !value.startsWith(`${SITE}/`)) return null;
	try {
		const url = new URL(value);
		if (url.origin !== SITE || url.username !== '' || url.password !== '') return null;
		const path = `${url.pathname}${url.search}`;
		// A path that starts with two slashes is another site's address to a
		// browser. Read the path back as a link on this site before keeping it.
		if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) return null;
		if (new URL(path, `${SITE}/`).origin !== SITE) return null;
		return path;
	} catch {
		return null;
	}
}

/**
 * Reads a parsed answer. Returns the results it can show, or null when the
 * index is not ready, the list is empty or the answer has another shape.
 * A result that is not a page of this site is dropped. Never throws.
 */
export function parseSiteSearch(value: unknown): SiteSearchResult[] | null {
	if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
	const { ready, results } = value as { ready?: unknown; results?: unknown };
	if (ready !== true || !Array.isArray(results)) return null;
	const kept: SiteSearchResult[] = [];
	const seen = new Set<string>();
	for (const raw of results.slice(0, SITE_SEARCH_MAX)) {
		if (typeof raw !== 'object' || raw === null) continue;
		const { url, title, content } = raw as Record<string, unknown>;
		const path = ownPath(url);
		if (path === null || seen.has(path)) continue;
		const name = clean(title, TITLE_MAX);
		const suffix = ` | ${SITE_NAME}`;
		const shown = name.endsWith(suffix) ? name.slice(0, -suffix.length) : name;
		if (shown === '') continue;
		seen.add(path);
		kept.push({ path, title: shown, line: clean(content, LINE_MAX) });
	}
	return kept.length > 0 ? kept : null;
}

/** The line a screen reader hears once the results are listed. */
export function resultCountLine(count: number, words: string): string {
	return `${count === 1 ? '1 result' : `${count} results`} for ${words}`;
}

export interface SiteSearchSeams {
	fetchImpl?: typeof fetch;
	timeoutMs?: number;
	url?: string;
}

/**
 * Asks for the results once. Null for empty words, a network error, a
 * timeout, any status but 200, a body that is not JSON, an index that is not
 * ready or an empty list. Sends no cookie and no referrer. Never rejects.
 */
export async function fetchSiteSearch(words: string, seams: SiteSearchSeams = {}): Promise<SiteSearchResult[] | null> {
	const {
		fetchImpl = (input, init) => fetch(input, init),
		timeoutMs = SITE_SEARCH_TIMEOUT_MS,
		url = SITE_SEARCH_URL,
	} = seams;
	const query = words.trim();
	if (query === '') return null;
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), timeoutMs);
	try {
		const response = await fetchImpl(`${url}?${new URLSearchParams({ q: query }).toString()}`, {
			method: 'GET',
			credentials: 'omit',
			referrerPolicy: 'no-referrer',
			cache: 'no-store',
			signal: controller.signal,
		});
		if (response.status !== 200) return null;
		if (!/^application\/json\s*(?:;|$)/iu.test(response.headers.get('content-type') ?? '')) return null;
		return parseSiteSearch(await response.json());
	} catch {
		return null;
	} finally {
		clearTimeout(timer);
	}
}
