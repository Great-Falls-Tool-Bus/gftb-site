import type { Page } from '@playwright/test';
import { expect, test } from './support/fixtures';

import { primaryNavItems } from '../src/lib/nav-items';
import { MANIFEST_URL } from '../src/lib/gated/manifest';
import { HOME_LOG_COUNT, publicLogs } from '../src/lib/public-logs';
import { TOOLS_SECTION, TOOLS_SHOP, TOOLS_USES } from '../src/lib/tools-copy';
import { NOTICES_FEED_URL } from '../src/lib/notices/feed';
import { CARDS_URL } from '../src/lib/tools/cards';
import {
	CHALLENGE_URL,
	CONTACT_ORIGIN,
	CONTACT_URL,
	FORM_ORIGIN,
	installExternalGuard,
	stubChallenge,
} from './support/network';
import { forceTierMax } from './support/wiper-tier';

/**
 * The three reads of the members app a page makes in the browser: the gated
 * manifest, the Tools window's cards and the Notices band's feed.
 */
const MEMBER_READS = [MANIFEST_URL, CARDS_URL, NOTICES_FEED_URL];

/**
 * Every link into the member app or the /join explainer, however spelled,
 * except the plain Join links (data-public-join) and the members footer and
 * header Sign in links (data-public-member), operator rulings 2026-11-14.
 */
const GATED_LINKS = [
	'a[href*="members.greatfallstoolbus.org"]:not([data-public-member])',
	'a[href="/join"]:not([data-public-join])',
	'a[href^="/join/"]:not([data-public-join])',
	'a[href^="/join#"]:not([data-public-join])',
	'a[href^="https://greatfallstoolbus.org/join"]',
].join(', ');

/** The members Tools pages, open to everyone (TIN-3814). */
const TOOLS_URL = 'https://members.greatfallstoolbus.org/tools';

async function unresolvedHomeHashes(page: Page): Promise<string[]> {
	return page.evaluate(() => {
		const hashes = Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href]'))
			.map((anchor) => anchor.getAttribute('href') ?? '')
			.filter((href) => href.startsWith('/#') || href.startsWith('#'))
			.map((href) => (href.startsWith('/#') ? href.slice(1) : href));
		return [...new Set(hashes)].filter((hash) => hash.length > 1 && !document.querySelector(hash));
	});
}

// Acceptance row (§3): core content works with JavaScript disabled, and the
// JavaScript-enabled page logs no console errors.
//
// The site is prerendered by adapter-static, so "works without JavaScript" is a
// claim about the shipped HTML rather than about hydration. These tests assert
// the claim on a context that never runs a script.

test.describe('JavaScript disabled', () => {
	test.use({ javaScriptEnabled: false });

	test('the whole public narrative is present in the served HTML', async ({ page }) => {
		await page.goto('/');

		// Heading strings are interim placeholders pending Jess's final copy
		// (restoration PR-5); update in lockstep with src/routes/+page.svelte.
		await expect(page.getByRole('heading', { name: 'Great Falls Tool Bus', level: 1 })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'What we are about' })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Questions people ask' })).toBeVisible();
		// Operator interview 2026-10-02: the work sessions band sits under the
		// hero, and the Thursday window is 3 to 4 PM ET.
		await expect(page.getByRole('heading', { name: 'Work sessions on the bus' })).toBeVisible();
		await expect(page.locator('#faq')).toContainText('Thursdays, 3 to 4 PM ET');
		await expect(page.locator('#faq').getByText(/Thursdays, 3 to 4 PM ET/u)).toHaveCount(1);
		await expect(page.getByRole('heading', { name: 'Notes & Goals' })).toBeVisible();
		// The Tools window sits directly under the hero (operator direction of
		// December 12, 2026). With scripts off it is the heading, the search
		// form, the links by use and one link to the members Tools pages: no
		// card and no empty window.
		await expect(page.getByRole('heading', { name: TOOLS_SECTION.heading, level: 2 })).toBeVisible();
		await expect(page.locator('.page-shell > #tools:first-child + #goals + #faq')).toHaveCount(1);
		await expect(page.locator('#tools').getByRole('link')).toHaveCount(1 + TOOLS_USES.length);
		for (const use of TOOLS_USES)
			await expect(page.locator('#tools').getByRole('link', { name: use.label })).toHaveAttribute(
				'href',
				`${TOOLS_URL}?use=${use.key}`,
			);
		await expect(page.locator('#tools').getByRole('link', { name: TOOLS_SECTION.linkLabel })).toHaveAttribute(
			'href',
			TOOLS_URL,
		);
		const search = page.locator('#tools form[role="search"]');
		await expect(search).toHaveAttribute('action', TOOLS_URL);
		await expect(search).toHaveAttribute('method', 'GET');
		await expect(search.getByLabel(TOOLS_SHOP.searchLabel)).toHaveAttribute('name', 'q');
		await expect(search.getByRole('button', { name: TOOLS_SHOP.searchButton })).toBeVisible();
		await expect(page.locator('#tools .tools-shop__card')).toHaveCount(0);
		const frame = await page.locator('#tools .tools-shop__window').boundingBox();
		expect(frame?.height ?? 0, 'the window takes no room with scripts off').toBe(0);
		// exact: the log entry's own title ("First public log entry") would
		// otherwise substring-match this heading query.
		await expect(page.getByRole('heading', { name: 'Public log', exact: true })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'History', exact: true })).toHaveCount(0);
		await expect(page.getByRole('heading', { name: 'Contact and discussion' })).toBeVisible();
	});

	test('the public log row and archive render their real state from the static build', async ({ page }) => {
		// Addendum B1.2 rendered the newest reviewed entry alone; operator
		// ruling 2026-09-01: latest five minified logs on home — the homepage
		// now renders min(5, published) citation rows, newest first, and the
		// archive still renders the complete approved batch from the
		// prerendered artifact. The remaining published:false draft must not
		// leak into either surface. Counts and ordering derive from the
		// manifest-driven loader so they cannot drift as entries publish.
		const expectedRows = publicLogs.slice(0, HOME_LOG_COUNT);
		await page.goto('/');
		const rows = page.locator('.log-entry');
		await expect(rows).toHaveCount(Math.min(HOME_LOG_COUNT, publicLogs.length));
		for (const [index, entry] of expectedRows.entries()) {
			const row = rows.nth(index);
			const titleLink = row.locator('h3 a');
			await expect(titleLink).toHaveText(entry.metadata.title);
			await expect(titleLink).toHaveAttribute('href', `/log/${entry.slug}`);
			// Operator ruling 2026-08-30: each home row is a citation with a
			// read-more link (scope superseded 2026-09-01: five rows, not one;
			// the citation form stands).
			await expect(row.getByRole('link', { name: 'Read the full entry' })).toHaveAttribute(
				'href',
				`/log/${entry.slug}`,
			);
			// Each title renders exactly once on the homepage.
			await expect(page.getByRole('heading', { level: 3, name: entry.metadata.title, exact: true })).toHaveCount(1);
			// Featured-image home integration (the 2026-09-01 batch's deferred
			// item) evolves the 2026-08-30 no-body-media pin: an entry that
			// ships the frontmatter image group renders exactly that archive
			// thumb and alt text; an imageless entry still ships NO media markup.
			// The citation form and never-inline-body clauses stand — the
			// thumb is entry metadata, and every expectation derives from the
			// manifest so this pin stays honest as entries gain or lose images.
			const media = row.locator('.featured-image--thumb');
			if (entry.metadata.image) {
				const expectedAlt = entry.metadata.image_alt ?? '';
				expect(expectedAlt).not.toBe('');
				await expect(media).toHaveCount(1);
				const image = media.locator('img');
				await expect(image).toHaveCount(1);
				await expect(image).toHaveAttribute('src', entry.metadata.image);
				await expect(image).toHaveAttribute('alt', expectedAlt);
			} else {
				await expect(media).toHaveCount(0);
				await expect(row.locator('img')).toHaveCount(0);
			}
		}
		await expect(rows.locator('img')).toHaveCount(
			expectedRows.filter((entry) => entry.metadata.image !== undefined).length,
		);

		await page.goto('/log');
		await expect(page.locator('.log-list li')).toHaveCount(publicLogs.length);
		const html = await page.content();
		expect(html).not.toContain('Mapping MVP, V0 and beyond');
	});

	test('navigation, images and the printed address all work without scripts', async ({ page }) => {
		await page.goto('/');
		// The nav SSOT's primary items (Log, Contact, FAQ since the operator
		// ruling of 2026-09-19, GitHub since 2026-08-31, Discussion archive since
		// 2026-09-01); the count derives from the SSOT so it cannot drift. Join
		// and Sign in are not in the SSOT: they are plain links after the SSOT
		// items in the served HTML (operator rulings 2026-11-14), so they are
		// there without scripts. Tools (TIN-3814) is a plain link to the members
		// Tools pages, just before Join, for the same reason.
		const headerLinks = page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link');
		await expect(headerLinks).toHaveCount(primaryNavItems.length + 3);
		await expect(page.locator(`.site-nav a[data-public-member="tools"][href="${TOOLS_URL}"]`)).toHaveCount(1);
		await expect(page.locator('.site-nav a[data-public-join="header"][href="/join/"]')).toHaveCount(1);
		await expect(
			page.locator('.site-nav a[data-public-member="sign-in"][href="https://members.greatfallstoolbus.org/login"]'),
		).toHaveCount(1);
		await expect(headerLinks).toHaveText([
			'Log',
			'Contact',
			'FAQ',
			/^GitHub/u,
			/^Discussion archive/u,
			'Tools',
			'Join',
			'Sign in',
		]);

		expect(await unresolvedHomeHashes(page), 'scriptless home hash targets without matching elements').toEqual([]);

		// The printed QR rides the contact page (B1.4).
		await page.goto('/contact');
		await expect(page.locator('img.qr')).toHaveAttribute('src', '/qr/greatfallstoolbus-apex.svg');
		await expect(page.getByText('greatfallstoolbus.org')).toBeVisible();
	});

	// Operator interview 2026-10-04 (TIN-5371, TIN-5351): the gated membership
	// links are not in the served HTML at all. Operator rulings 2026-11-14 lift
	// that for the Join links in the header, the footer and the home hero, and
	// for the members footer and header Sign in. Everything else stays absent,
	// and the raw markup carries no other member-app address.
	test('only the marked Join and members links are in the HTML without scripts', async ({ page, request }) => {
		for (const path of ['/', '/join/', '/contact']) {
			await page.goto(path);
			await expect(page.locator(GATED_LINKS), path).toHaveCount(0);
			await expect(page.getByRole('link', { name: /^Member sign in/u }), path).toHaveCount(0);
			await expect(page.locator('.site-nav a[data-public-join="header"][href="/join/"]'), path).toHaveCount(1);
			await expect(page.locator('a[data-public-join="hero"]'), path).toHaveCount(path === '/' ? 1 : 0);
			await expect(page.locator('#faq-membership + dd .join-actions'), path).toHaveCount(0);
			const html = await (await request.get(path)).text();
			// Every members address is a marked anchor to its exact paired URL.
			const memberUrls = html.match(/https?:\/\/members\.greatfallstoolbus\.org[^"'\s<>]*/gu) ?? [];
			const memberAnchors = [
				...html.matchAll(
					/<a\b[^>]*\sdata-public-member="([\w-]+)"[^>]*\shref="https:\/\/members\.greatfallstoolbus\.org(\/[\w-]+)"/gu,
				),
			].map((m) => `${m[1]} ${m[2]}`);
			// Header Tools and Sign in. On / the hero's Browse tools button and the
			// window's "See all the tools" link. On /join the plain Apply and Sign in
			// and the window's link (operator direction of December 12, 2026).
			// Then the members footer, whose Tools link opens /tools (TIN-3814).
			const page_ = {
				'/': ['tools /tools', 'tools /tools'],
				'/join/': ['apply /apply', 'sign-in /login', 'tools /tools'],
				'/contact': [],
			}[path];
			expect(memberAnchors, path).toEqual([
				'tools /tools',
				'sign-in /login',
				...(page_ ?? []),
				'sign-in /login',
				'membership /membership',
				'tools /tools',
				'contribution /contribution',
				'mailbox /membership',
			]);
			// The home window's links by use: marked anchors to the members Tools
			// page at one use. The smaller window on /join has none.
			const useAnchors = [
				...html.matchAll(
					/<a\b[^>]*\sdata-public-member="tools"[^>]*\shref="https:\/\/members\.greatfallstoolbus\.org\/tools\?use=([a-z]+)"/gu,
				),
			].map((m) => m[1]);
			expect(useAnchors, path).toEqual(path === '/' ? TOOLS_USES.map((use) => use.key) : []);
			// The members addresses that are not anchors: the window's search form,
			// and on /contact the contact form's action and its challenge address.
			const searchForms = html.match(/<form\b[^>]*\saction="https:\/\/members\.greatfallstoolbus\.org\/tools"/gu) ?? [];
			expect(searchForms.length, path).toBe(path === '/contact' ? 0 : 1);
			const contactRoute = memberUrls.filter((url) => url === CONTACT_URL || url === CHALLENGE_URL);
			expect(contactRoute, path).toEqual(path === '/contact' ? [CONTACT_URL, CHALLENGE_URL] : []);
			expect(memberUrls.length, path).toBe(
				memberAnchors.length + useAnchors.length + searchForms.length + contactRoute.length,
			);
			const joinAnchors = html.match(/<a\b[^>]*\shref=["']?(?:https:\/\/greatfallstoolbus\.org)?\/join[^>]*>/gu) ?? [];
			expect(joinAnchors.length, path).toBe(path === '/' ? 3 : 2);
			for (const anchor of joinAnchors) expect(anchor, path).toMatch(/\sdata-public-join="(?:header|hero|footer)"/u);
			expect(html, path).not.toContain('Member sign in');
		}
		// The hero leads with Browse tools, then Join and Contact, already in the
		// served HTML, so nothing in the row moves when the manifest arrives.
		await page.goto('/');
		const actions = page.locator('.hero .button-row a');
		await expect(actions).toHaveCount(3);
		await expect(actions.nth(0)).toHaveText(TOOLS_SHOP.heroLabel);
		await expect(actions.nth(0)).toHaveAttribute('href', TOOLS_URL);
		await expect(actions.nth(1)).toHaveText('Join');
		await expect(actions.nth(2)).toHaveText('Help build the bus');
		// The explainer page stays reachable by its own address, with its prose.
		await page.goto('/join/');
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Join the Tool Bus');
		await expect(page.locator('#steps ol li')).toHaveCount(6);
		await expect(page.locator('#applications')).toContainText('Applications are open.');
		// Apply is a plain link to the application form, so it needs no script.
		await expect(page.locator('#applications').getByRole('link', { name: 'Apply', exact: true })).toHaveAttribute(
			'href',
			'https://members.greatfallstoolbus.org/apply',
		);
		// The smaller window closes the page, again as a heading, a search form and one link.
		await expect(page.locator('.page-shell > #tools').getByRole('link')).toHaveCount(1);
		await expect(page.locator('.page-shell > #tools form[role="search"]')).toHaveCount(1);
	});

	test('the contact form degrades to a plain POST plus an email fallback', async ({ page }) => {
		await page.goto('/contact');
		const form = page.locator('form.contact-form');
		await expect(form).toHaveAttribute('method', 'post');
		await expect(form).toHaveAttribute('action', CONTACT_URL);
		await expect(form.locator('#contact-name')).toHaveAttribute('required', '');
		await expect(form.locator('#contact-email')).toHaveAttribute('type', 'email');

		// The <noscript> fallback is inert markup to Playwright's DOM query, so
		// assert on its source rather than on visibility.
		const html = await page.content();
		expect(html).toContain('<noscript>');
		expect(html).toContain('mailto:keyholders@latoolb.us');
		expect(html).toContain('if JavaScript is unavailable');
	});

	test('no script-only content is load bearing', async ({ page }) => {
		await page.goto('/');
		// Nothing on the page may start hidden and wait for hydration to appear.
		const hiddenSections = await page.evaluate(() =>
			Array.from(document.querySelectorAll<HTMLElement>('section, main, header, footer'))
				.filter((element) => {
					const style = getComputedStyle(element);
					return style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0;
				})
				.map((element) => element.id || element.tagName.toLowerCase()),
		);
		expect(hiddenSections).toEqual([]);
	});
});

test.describe('JavaScript enabled', () => {
	// The console gate runs twice: once as the browser is (the top rung the
	// ladder can reach), once capped at WebGL2 from outside. Three exemptions,
	// each by exact shape: headless Chromium on software GL relays its own
	// driver performance notices through the page console, and a headless
	// shell with no WebGPU adapter says so once when the ladder asks; a GPU
	// browser emits neither and neither is the page's doing. The capped run
	// never asks for an adapter, so it carries the first exemption only.
	const cleanConsole = async (
		page: Page,
		baseUrl: string,
		options: { cap?: 'webgl2'; allowAdapterNotice: boolean },
	) => {
		const consoleErrors: string[] = [];
		const pageErrors: string[] = [];
		page.on('console', (message) => {
			if (message.type() === 'error' || message.type() === 'warning') {
				if (message.type() === 'warning' && /GL Driver Message \(OpenGL, Performance,/u.test(message.text())) return;
				// The browser's own word that it has no WebGPU adapter for the ladder
				// to take: Chromium's exact notice, and Firefox's blocklist notice as
				// it reaches Playwright. Renderer output is never exempt.
				if (
					options.allowAdapterNotice &&
					message.type() === 'warning' &&
					(message.text() === 'No available adapters.' ||
						message.text() === 'A valid external Instance reference no longer exists.' ||
						/^\[JavaScript Warning: "WebGPU is disabled by blocklist\."/u.test(message.text()))
				)
					return;
				consoleErrors.push(`${message.type()}: ${message.text()}`);
			}
		});
		page.on('pageerror', (error) => pageErrors.push(error.message));

		if (options.cap) await forceTierMax(page, options.cap);
		const guard = await installExternalGuard(page, baseUrl);
		await stubChallenge(page);
		const response = await page.goto('/');
		await page.waitForLoadState('networkidle');
		// Temporary source-test diagnostic, not SLO evidence. Retire after the
		// missing-document cause is fixed and both console cases qualify.
		const responseUrl = new URL(response?.url() ?? page.url());
		const finalUrl = new URL(page.url());
		console.log(
			`[console-navigation:${options.cap ?? 'default'}] status=${response?.status() ?? 'none'} response=${responseUrl.origin}${responseUrl.pathname} final=${finalUrl.origin}${finalUrl.pathname} goals=${await page.locator('#goals').count()}`,
		);
		// Bring the Notes & Goals scene into view and let it run: the strongest
		// console gate on the site must cover the renderer, not only the load.
		await page.locator('#goals').scrollIntoViewIfNeeded();
		await page.waitForTimeout(2000);

		expect(await unresolvedHomeHashes(page), 'hydrated home hash targets without matching elements').toEqual([]);
		expect(pageErrors, 'uncaught page errors').toEqual([]);
		expect(consoleErrors, 'console errors and warnings').toEqual([]);
		// The only third parties the page may talk to are the form handler, the
		// members contact route and its challenge,
		// the gated membership manifest, one credentialed fetch (operator
		// interview 2026-10-04, src/lib/gated/manifest.ts), the Tools window's one
		// read with no cookie (src/lib/tools/cards.ts) and the Notices band's
		// (src/lib/notices/feed.ts).
		for (const url of guard.attempted) {
			expect(
				url.startsWith(FORM_ORIGIN) || url === CONTACT_URL || url === CHALLENGE_URL || MEMBER_READS.includes(url),
				url,
			).toBe(true);
		}
	};

	test('the page loads with a clean console', async ({ page, baseUrl }) => {
		await cleanConsole(page, baseUrl, { allowAdapterNotice: true });
	});

	test('the page loads with a clean console capped at WebGL2', async ({ page, baseUrl }) => {
		await cleanConsole(page, baseUrl, { cap: 'webgl2', allowAdapterNotice: false });
	});

	test('no request leaves the page for an unexpected origin', async ({ page, baseUrl }) => {
		const requested: string[] = [];
		page.on('request', (request) => requested.push(request.url()));
		await installExternalGuard(page, baseUrl);
		await stubChallenge(page);

		// The root page talks to nobody: the form (and its ALTCHA challenge
		// fetch) moved to /contact (B1.4).
		await page.goto('/');
		await page.waitForLoadState('networkidle');
		// The gated membership manifest (src/lib/gated/manifest.ts), the Tools
		// window's read (src/lib/tools/cards.ts) and the Notices band's read
		// (src/lib/notices/feed.ts) are the exceptions.
		const rootOrigins = new Set(
			requested.filter((url) => !MEMBER_READS.includes(url)).map((url) => new URL(url).origin),
		);
		rootOrigins.delete(new URL(baseUrl).origin);
		expect([...rootOrigins]).toEqual([]);

		// The contact page may talk to exactly the members contact route's origin.
		requested.length = 0;
		// Idle can precede hydration and its auto=onload challenge fetch.
		const challenge = page.waitForRequest((request) => request.url() === CHALLENGE_URL && request.method() === 'GET');
		await Promise.all([challenge, page.goto('/contact')]);
		await page.waitForLoadState('networkidle');
		const contactOrigins = new Set(
			requested.filter((url) => !MEMBER_READS.includes(url)).map((url) => new URL(url).origin),
		);
		contactOrigins.delete(new URL(baseUrl).origin);
		expect([...contactOrigins]).toEqual([CONTACT_ORIGIN]);
	});
});
