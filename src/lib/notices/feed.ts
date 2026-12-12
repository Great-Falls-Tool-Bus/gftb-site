// The keyholder notices, read from the members app in the visitor's browser
// (Jess, December 12, 2026, "Megaphone decisions": a notice lives in the
// members site and the public site shows it live, as it shows tools). Built
// exactly like the tool cards reader (src/lib/tools/cards.ts).
//
// The members app serves the notices posted in the last 14 days at
// /notices.json for this site's origin only. Each holds a title, a plain-text
// body, the day it is about, when it was posted and a link to its page on the
// members site. Never an author or a person. This module keeps only the fields
// named here and drops every other field.
//
// Nothing here runs at build time: the served HTML carries no notice, so a
// page never ships a stale one. Every failure resolves to null, and the band
// then takes no room.

/** The members notices page. Each notice's page lives under it. */
export const NOTICES_URL = 'https://members.greatfallstoolbus.org/notices';
/** The feed endpoint. */
export const NOTICES_FEED_URL = 'https://members.greatfallstoolbus.org/notices.json';

/** How many notices the band shows. The rest are one tap away on the members page. */
export const NOTICES_SHOWN = 3;
/** How long the read may take before the band gives up. */
export const NOTICES_TIMEOUT_MS = 4000;

const TITLE_MAX = 80;
const BODY_MAX = 600;
/** How many rows of an answer are read at all. */
const ROWS_MAX = 100;
const DAY = /^\d{4}-\d{2}-\d{2}$/u;
/** A notice link is one members notice page and nothing else. */
const NOTICE_PAGE =
	/^https:\/\/members\.greatfallstoolbus\.org\/notices\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

export interface Notice {
	title: string;
	/** Plain text. The band shows it as text, never as markup. */
	body: string;
	/** `YYYY-MM-DD`, the day the notice is about. */
	date: string;
	/** ISO 8601 instant the notice went up. */
	postedAt: string;
	/** The notice's page on the members site. */
	url: string;
}

function text(value: unknown, max: number): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim();
	return trimmed.length > 0 && [...trimmed].length <= max ? trimmed : null;
}

/**
 * Validates a parsed answer. Returns only well-formed notices, newest first as
 * the members app sends them, at most `limit`. Never throws.
 */
export function parseNotices(value: unknown, limit: number = NOTICES_SHOWN): Notice[] {
	if (typeof value !== 'object' || value === null || Array.isArray(value)) return [];
	const rows = (value as { notices?: unknown }).notices;
	if (!Array.isArray(rows)) return [];
	const notices: Notice[] = [];
	const seen = new Set<string>();
	for (const raw of rows.slice(0, ROWS_MAX)) {
		if (typeof raw !== 'object' || raw === null) continue;
		const { title, body, date, postedAt, url } = raw as Record<string, unknown>;
		const heading = text(title, TITLE_MAX);
		const words = text(body, BODY_MAX);
		if (!heading || !words) continue;
		if (typeof date !== 'string' || !DAY.test(date)) continue;
		if (typeof postedAt !== 'string' || !Number.isFinite(Date.parse(postedAt))) continue;
		if (typeof url !== 'string' || !NOTICE_PAGE.test(url) || seen.has(url)) continue;
		seen.add(url);
		notices.push({ title: heading, body: words, date, postedAt, url });
	}
	return notices.slice(0, Math.max(0, limit));
}

const dayFormat = new Intl.DateTimeFormat('en-US', {
	timeZone: 'America/New_York',
	weekday: 'short',
	month: 'short',
	day: 'numeric',
	year: 'numeric',
});

/** "Sat, Dec 19, 2026" for a `YYYY-MM-DD` day, read at noon so no time zone moves it. */
export function formatNoticeDay(day: string): string {
	if (!DAY.test(day)) return '';
	const at = new Date(`${day}T12:00:00Z`);
	return Number.isFinite(at.getTime()) ? dayFormat.format(at) : '';
}

export interface NoticesSeams {
	fetchImpl?: typeof fetch;
	timeoutMs?: number;
	url?: string;
}

/**
 * Reads the notices once. Null for a network error, a timeout, any status but
 * 200, a body that is not JSON, or an answer with no well-formed notice. Sends
 * no cookie and no referrer. Never rejects.
 */
export async function fetchNotices(seams: NoticesSeams = {}): Promise<Notice[] | null> {
	const {
		fetchImpl = (input, init) => fetch(input, init),
		timeoutMs = NOTICES_TIMEOUT_MS,
		url = NOTICES_FEED_URL,
	} = seams;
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
		const notices = parseNotices(await response.json());
		return notices.length > 0 ? notices : null;
	} catch {
		return null;
	} finally {
		clearTimeout(timer);
	}
}
