import type { Page, Route } from '@playwright/test';
import { MANIFEST_URL } from '../../src/lib/gated/manifest';
import { FIXTURE_ITEMS } from '../../src/lib/gated/fixture';
import { CARDS_URL } from '../../src/lib/tools/cards';
import { NOTICES_FEED_URL as NOTICES_FEED } from '../../src/lib/notices/feed';
import { CONTACT_API_URL, CONTACT_CHALLENGE_URL } from '../../src/lib/contact-form';

/**
 * Shared network harness for the acceptance specs.
 *
 * The published page posts to two separately owned services: the members
 * site's contact route (the contact form and the RSVP dialog) and the
 * `forms.latoolb.us` list signup. These specs never touch either. Everything
 * off-origin is intercepted here, so a run cannot reach a live endpoint, and so
 * "no console errors" means the page's own behaviour rather than the weather.
 */

/** The form handler: the list signup and its challenge only. */
export const FORM_ORIGIN = 'https://forms.latoolb.us';
export const SUBSCRIBE_URL = `${FORM_ORIGIN}/api/subscribe`;
export const FORMS_CHALLENGE_URL = `${FORM_ORIGIN}/api/challenge`;
/** The members site: the contact form and the RSVP dialog post here. */
export const CONTACT_ORIGIN = 'https://members.greatfallstoolbus.org';
export const CONTACT_URL = CONTACT_API_URL;
export const CHALLENGE_URL = CONTACT_CHALLENGE_URL;

/** A pre-solved ALTCHA challenge: sha256('test7'), so the widget finishes fast. */
export const SOLVABLE_CHALLENGE = {
	algorithm: 'SHA-256',
	challenge: 'bd7c911264aae15b66d4291b6850829aa96986b1d3ead34d1fdbfef27056c112',
	salt: 'test',
	signature: 'a'.repeat(64),
	maxnumber: 50,
};

export interface ExternalGuard {
	/** Every off-origin URL the page tried to reach, in request order. */
	readonly attempted: string[];
}

function isSameOrigin(url: string, baseURL: string): boolean {
	try {
		return new URL(url).origin === new URL(baseURL).origin;
	} catch {
		return false;
	}
}

function manifestCors(route: Route): Record<string, string> {
	return {
		'access-control-allow-origin': route.request().headers().origin ?? 'http://localhost',
		'access-control-allow-credentials': 'true',
	};
}

/** The anonymous answer: Access's login page, HTML, refused by the resolver on content type. */
async function fulfillAnonymousManifest(route: Route): Promise<void> {
	await route.fulfill({
		status: 200,
		contentType: 'text/html',
		headers: manifestCors(route),
		body: '<!doctype html><title>Sign in</title>',
	});
}

/**
 * Serve the anonymous manifest response locally for specs without an external guard.
 */
export async function stubAnonymousManifest(page: Page): Promise<void> {
	await page.route(MANIFEST_URL, fulfillAnonymousManifest);
	// The Tools window's read stays local too, with no tools.
	await page.route(CARDS_URL, (route) => fulfillToolCards(route, { tools: [] }));
}

/** Two public tool cards as the members app serves them: one with a photo, one with none yet. */
export const TOOL_CARDS = {
	tools: [
		{
			slug: 'cordless-drill',
			name: 'Cordless drill',
			category: 'power_tools',
			categoryLabel: 'Power tools',
			use: 'build',
			availability: { status: 'available', text: 'Available' },
			photo: {
				src: `https://members.greatfallstoolbus.org/tools/photo/${'a'.repeat(64)}/480.jpg`,
				srcset: `https://members.greatfallstoolbus.org/tools/photo/${'a'.repeat(64)}/480.jpg 480w, https://members.greatfallstoolbus.org/tools/photo/${'a'.repeat(64)}/960.jpg 960w`,
				width: 480,
				height: 320,
				alt: 'A yellow cordless drill on a bench',
			},
		},
		{
			slug: 'hand-saw',
			name: 'Hand saw',
			category: 'hand_tools',
			categoryLabel: 'Hand tools',
			use: 'build',
			availability: { status: 'on_loan', text: 'On loan, due back Sat, Dec 19, 2026' },
			photo: null,
		},
	],
};

/** A one pixel JPEG stands in for every tool photo. */
const PIXEL_JPEG = Buffer.from(
	'/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
	'base64',
);

async function fulfillToolCards(route: Route, body: unknown): Promise<void> {
	await route.fulfill({
		status: 200,
		contentType: 'application/json',
		headers: { 'access-control-allow-origin': route.request().headers().origin ?? 'http://localhost' },
		body: JSON.stringify(body),
	});
}

/**
 * Answers the Tools window's read (src/lib/tools/cards.ts) and every tool
 * photo. Register after the external guard. Pass `null` for a members app that
 * is down.
 */
export async function routeToolCards(page: Page, body: unknown = TOOL_CARDS): Promise<void> {
	await page.route(CARDS_URL, async (route) => {
		if (body === null) await route.fulfill({ status: 503, contentType: 'application/json', body: '{}' });
		else await fulfillToolCards(route, body);
	});
	await page.route('https://members.greatfallstoolbus.org/tools/photo/**', (route) =>
		route.fulfill({ status: 200, contentType: 'image/jpeg', body: PIXEL_JPEG }),
	);
}

/** The member's manifest: every slot, as the member app serves it while intake is closed. */
export const MEMBER_MANIFEST = { items: FIXTURE_ITEMS };

const MEMBERS_APPLY = 'https://members.greatfallstoolbus.org/apply';

/**
 * Match the open-intake manifest in greatfallstoolbus.org `src/lib/server/public-surface.ts`.
 * The FAQ and /join then offer the application link.
 */
export const OPEN_MEMBER_MANIFEST = {
	items: [
		...FIXTURE_ITEMS.map((item) => (item.kind === 'apply' ? { ...item, href: MEMBERS_APPLY } : item)),
		{ slot: 'join-sign-in', kind: 'apply', label: 'Apply', href: MEMBERS_APPLY },
	],
};

/**
 * Answers the gated manifest as the member app does for a visitor with an
 * Access session. Register after the external guard.
 */
export async function routeMemberManifest(page: Page, body: unknown = MEMBER_MANIFEST): Promise<void> {
	await page.route(MANIFEST_URL, (route) =>
		route.fulfill({
			status: 200,
			contentType: 'application/json',
			headers: manifestCors(route),
			body: JSON.stringify(body),
		}),
	);
}

/**
 * Aborts every off-origin request that no other route has already claimed.
 * Install it first; more specific routes registered later take precedence
 * because Playwright matches routes in reverse registration order.
 */
export async function installExternalGuard(page: Page, baseURL: string): Promise<ExternalGuard> {
	const attempted: string[] = [];
	await page.route('**/*', async (route: Route) => {
		const url = route.request().url();
		if (isSameOrigin(url, baseURL) || url.startsWith('data:') || url.startsWith('blob:')) {
			await route.continue();
			return;
		}
		attempted.push(url);
		// The gated membership manifest (src/lib/gated/manifest.ts) gets what an
		// anonymous visitor gets: Access's login page, HTML, which the resolver
		// refuses by content type. CORS headers are added so the browser does not
		// log a network error no real visitor's test run should carry. A spec
		// that needs a member routes the manifest itself (routes registered
		// later win): see routeMemberManifest.
		if (url === MANIFEST_URL) {
			await fulfillAnonymousManifest(route);
			return;
		}
		// The Tools window's read (src/lib/tools/cards.ts) gets an answer with
		// no tools, so the window stays away and the console stays clean. A spec that
		// needs cards routes them itself: see routeToolCards.
		if (url === CARDS_URL) {
			await fulfillToolCards(route, { tools: [] });
			return;
		}
		// The Notices band's read (src/lib/notices/feed.ts) gets an answer with no
		// notice, for the same reason.
		if (url === NOTICES_FEED) {
			await fulfillToolCards(route, { notices: [] });
			return;
		}
		await route.abort('blockedbyclient');
	});
	return { attempted };
}

/** Serves the ALTCHA challenge locally, on both challenge routes, so a widget can verify without a live endpoint. */
export async function stubChallenge(
	page: Page,
	body: unknown = SOLVABLE_CHALLENGE,
	status = 200,
	origin?: string,
): Promise<void> {
	for (const url of [CHALLENGE_URL, FORMS_CHALLENGE_URL]) {
		await page.route(url, async (route) => {
			await route.fulfill({
				status,
				contentType: 'application/json',
				headers: {
					'access-control-allow-origin':
						origin ?? new URL(route.request().headers().origin ?? 'http://localhost').origin,
				},
				body: JSON.stringify(body),
			});
		});
	}
}

export interface ContactCapture {
	/** Parsed JSON bodies of every POST the page made to the contact endpoint. */
	readonly payloads: Array<Record<string, unknown>>;
	/** Raw request headers for each POST, lowercased by Playwright. */
	readonly headers: Array<Record<string, string>>;
}

export interface ContactStubOptions {
	status?: number;
	/**
	 * Value for `Access-Control-Allow-Origin`. `'exact'` echoes the requesting
	 * origin (what an exact-origin CORS policy does for an allowed caller);
	 * any other string is sent verbatim, which lets a spec prove the browser
	 * rejects a response addressed to a different origin.
	 */
	allowOrigin?: 'exact' | 'omit' | string;
	body?: unknown;
	/** Abort instead of answering, standing in for an endpoint that is down. */
	abort?: boolean;
	/** Answer only once this settles, so a spec can act while a send is in flight. */
	hold?: Promise<void>;
}

export async function stubContactEndpoint(
	page: Page,
	options: ContactStubOptions = {},
	url: string = CONTACT_URL,
): Promise<ContactCapture> {
	const payloads: Array<Record<string, unknown>> = [];
	const headers: Array<Record<string, string>> = [];

	await page.route(url, async (route) => {
		const request = route.request();

		// The browser preflights a JSON POST. The preflight response enforces the exact-origin
		// policy.
		if (request.method() === 'OPTIONS') {
			const preflightOrigin = request.headers().origin ?? '';
			const allowed = options.allowOrigin ?? 'exact';
			const preflightHeaders: Record<string, string> = {
				'access-control-allow-methods': 'POST, OPTIONS',
				'access-control-allow-headers': 'content-type',
				'access-control-max-age': '0',
			};
			if (allowed === 'exact') preflightHeaders['access-control-allow-origin'] = preflightOrigin;
			else if (allowed !== 'omit') preflightHeaders['access-control-allow-origin'] = allowed;
			await route.fulfill({ status: 204, headers: preflightHeaders, body: '' });
			return;
		}

		headers.push(request.headers());
		try {
			payloads.push(JSON.parse(request.postData() ?? '{}'));
		} catch {
			payloads.push({ unparseableBody: request.postData() ?? '' });
		}

		if (options.hold) await options.hold;

		if (options.abort) {
			await route.abort('connectionrefused');
			return;
		}

		const requestOrigin = request.headers().origin ?? '';
		const allow = options.allowOrigin ?? 'exact';
		const responseHeaders: Record<string, string> = { 'content-type': 'application/json' };
		if (allow === 'exact') responseHeaders['access-control-allow-origin'] = requestOrigin;
		else if (allow !== 'omit') responseHeaders['access-control-allow-origin'] = allow;

		await route.fulfill({
			status: options.status ?? 200,
			headers: responseHeaders,
			body: JSON.stringify(options.body ?? { ok: true }),
		});
	});

	return { payloads, headers };
}
