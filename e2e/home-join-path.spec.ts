import type { Page } from '@playwright/test';
import { expect, test } from './support/fixtures';
import { MEMBER_INTAKE } from '../src/lib/membership';
import { membershipCopyViolations } from '../src/lib/membership-copy';
import { MANIFEST_URL } from '../src/lib/gated/manifest';
import { TOOLS_SECTION, TOOLS_SHOP, TOOLS_USES, seeAllLabel } from '../src/lib/tools-copy';
import {
	MEMBER_MANIFEST,
	OPEN_MEMBER_MANIFEST,
	TOOL_CARDS,
	installExternalGuard,
	routeMemberManifest,
	routeToolCards,
	stubChallenge,
} from './support/network';
import { skipHomeIntro } from './support/intro';

// The public join path and the membership copy invariant, over the served
// build: the home FAQ answers how to join without conditioning membership on
// money, gear, tools or a pledge.
//
// Every membership link or button is a gated item (operator interview
// 2026-10-04, src/lib/gated/manifest.ts): it is absent from the served HTML
// and JavaScript and is fetched as data from the member app's host behind
// Access. An anonymous visitor sees the prose and none of the links, and the
// layout has no gap where they would be. A member (the manifest route mocked as
// the member app answers it for an Access session) sees them mount, and the
// layout reflows around them. Rows run at a phone width and a desktop width.

const MEMBERS_HOST = 'https://members.greatfallstoolbus.org';
const SIGN_IN_URL = `${MEMBERS_HOST}/login`;
/** The members URLs the served pages link, by mark (operator ruling 2026-11-14). */
const PUBLIC_MEMBER_URLS = new Set([
	SIGN_IN_URL,
	`${MEMBERS_HOST}/membership`,
	`${MEMBERS_HOST}/tools`,
	`${MEMBERS_HOST}/contribution`,
	// The application form, a plain link on /join (operator direction of December 12, 2026).
	`${MEMBERS_HOST}/apply`,
	// The Tools window's links by use (TIN-9181): the members Tools page at one use.
	...TOOLS_USES.map((use) => `${MEMBERS_HOST}/tools?use=${use.key}`),
]);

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

const widths = [
	{ label: 'phone', width: 375 },
	{ label: 'desktop', width: 1280 },
];

async function horizontalOverflow(page: Page): Promise<number> {
	return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

async function expectInsideViewport(page: Page, selector: string, minHeight = 44) {
	const box = await page.locator(selector).first().boundingBox();
	expect(box, `${selector} has a box`).not.toBeNull();
	const width = page.viewportSize()?.width ?? 0;
	expect(box!.x).toBeGreaterThanOrEqual(0);
	expect(box!.x + box!.width).toBeLessThanOrEqual(width);
	// The house tap height (.button and the sign-in link are 3rem); header
	// links meet the 24px target floor.
	expect(box!.height).toBeGreaterThanOrEqual(minHeight);
}

/** Opens `path` as a member: the manifest route answers as the member app does. */
async function asMember(page: Page, baseUrl: string, path = '/', body: unknown = MEMBER_MANIFEST): Promise<Page> {
	// Guard first so the manifest route registered after it takes precedence.
	await installExternalGuard(page, baseUrl);
	await stubChallenge(page);
	await routeMemberManifest(page, body);
	await page.goto(path);
	await page.waitForLoadState('domcontentloaded');
	return page;
}

test.beforeEach(async ({ page }) => {
	await skipHomeIntro(page);
});

test('intake is open in this build, so the rows below test the open path', () => {
	expect(MEMBER_INTAKE).toBe('open');
});

for (const { label, width } of widths) {
	test.describe(`join path at ${label} width (${width}px)`, () => {
		test.beforeEach(async ({ page }) => {
			await page.setViewportSize({ width, height: 900 });
		});

		test('an anonymous visitor has only the plain Join and members links, and no wrapper left behind', async ({
			guardedPage,
		}) => {
			const page = await guardedPage('/');
			await expect(page.locator('#faq-membership + dd')).not.toContainText('Applications are not open yet.');
			// Let the one manifest request come back as an anonymous visitor's does
			// (Access's HTML, refused by content type) before reading the page.
			await page.waitForLoadState('networkidle');
			await expect(page.locator(GATED_LINKS)).toHaveCount(0);
			await expect(page.getByRole('link', { name: /^Member sign in/u })).toHaveCount(0);
			await expect(page.getByRole('link', { name: 'Apply', exact: true })).toHaveCount(0);
			await expect(page.getByRole('link', { name: 'How membership works' })).toHaveCount(0);
			const navJoin = page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Join' });
			await expect(navJoin).toHaveCount(1);
			await expect(navJoin).toHaveAttribute('href', '/join/');
			await expect(page.locator('a[data-public-join]')).toHaveCount(3);
			// The six members links of 2026-11-14 plus the header Tools link
			// (TIN-3814), the hero's Browse tools button and the window's "See
			// all the tools" link (operator direction of December 12, 2026), and
			// the window's links by use (TIN-9181).
			await expect(page.locator('a[data-public-member]')).toHaveCount(9 + TOOLS_USES.length);
			const navSignIn = page
				.getByRole('navigation', { name: 'Main navigation' })
				.getByRole('link', { name: 'Sign in' });
			await expect(navSignIn).toHaveAttribute('href', SIGN_IN_URL);
			// No reserved space: not even an empty actions row or footer item.
			await expect(page.locator('#faq-membership + dd .join-actions')).toHaveCount(0);
			await expect(page.locator('.site-footer li:empty')).toHaveCount(0);
			expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
		});

		test('an anonymous visitor to /join sees the explanation that applications are open, no sign in', async ({
			guardedPage,
		}) => {
			const page = await guardedPage('/join/');
			await page.waitForLoadState('networkidle');
			await expect(page.getByRole('heading', { level: 1 })).toHaveText('Join the Tool Bus');
			await expect(page.locator('#applications')).toContainText('Applications are open.');
			await expect(page.locator(GATED_LINKS)).toHaveCount(0);
			// Apply and Sign in are plain links here, with no manifest.
			const actions = page.locator('#applications .join-actions');
			await expect(actions.getByRole('link', { name: 'Apply', exact: true })).toHaveAttribute(
				'href',
				`${MEMBERS_HOST}/apply`,
			);
			await expect(actions.getByRole('link', { name: 'Sign in', exact: true })).toHaveAttribute('href', SIGN_IN_URL);
			await expectInsideViewport(page, '#applications .join-actions .button');
			await expect(page.locator('#steps ol li')).toHaveCount(5);
			expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
		});

		test('a member sees the header Join and the FAQ Apply and Sign in mount, with honest targets', async ({
			page,
			baseUrl,
		}) => {
			await asMember(page, baseUrl);
			const join = page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Join' });
			await expect(join).toHaveAttribute('href', '/join/');
			await expect(join).not.toHaveAttribute('target', '_blank');
			await expectInsideViewport(page, '.site-nav a[href="/join/"]', 24);
			const answer = page.locator('#faq-membership + dd');
			const apply = answer.getByRole('link', { name: 'Apply', exact: true });
			await expect(apply).toHaveAttribute('href', '/join');
			await expect(apply).not.toHaveAttribute('target', '_blank');
			const signIn = answer.getByRole('link', { name: /^Member sign in/u });
			await expect(signIn).toHaveAttribute('href', SIGN_IN_URL);
			await expect(signIn).toHaveAttribute('target', '_blank');
			await expect(signIn).toHaveAttribute('rel', /noopener/u);
			await expect(answer.getByRole('link', { name: 'How membership works' })).toHaveAttribute('href', '/join');
			await expect(answer).not.toContainText('Applications are not open yet.');

			await apply.scrollIntoViewIfNeeded();
			await expectInsideViewport(page, '#faq-membership + dd .join-actions .button');
			await expectInsideViewport(page, '#faq-membership + dd .join-actions__sign-in');
			expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
		});

		test('for a member, the FAQ Apply of the closed fixture leads to the explanation, with its plain Apply and Sign in', async ({
			page,
			baseUrl,
		}) => {
			await asMember(page, baseUrl);
			await page.locator('#faq-membership + dd').getByRole('link', { name: 'Apply', exact: true }).click();
			await expect(page).toHaveURL(/\/join\/?$/u);
			await expect(page.getByRole('heading', { level: 1 })).toHaveText('Join the Tool Bus');
			const applications = page.locator('#applications');
			await expect(applications).toContainText('Applications are open.');
			await expect(applications.getByRole('link', { name: 'Sign in', exact: true })).toHaveAttribute(
				'href',
				SIGN_IN_URL,
			);
			await expect(applications.getByRole('link', { name: 'Apply', exact: true })).toHaveAttribute(
				'href',
				`${MEMBERS_HOST}/apply`,
			);
			// The manifest adds nothing to this page: one Apply and one Sign in.
			await expect(applications.locator('.join-actions a')).toHaveCount(2);
			await expect(page.locator('#steps ol li')).toHaveCount(5);
			await expectInsideViewport(page, '#applications .join-actions a');
			expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
		});
	});
}

// The open manifest, as production serves it since the opening (TIN-3847): the
// rows above use the closed fixture, where Apply leads to /join.
test.describe('with the open manifest', () => {
	const APPLY_URL = `${MEMBERS_HOST}/apply`;

	test('the FAQ Apply on / goes to the application form', async ({ page, baseUrl }) => {
		await asMember(page, baseUrl, '/', OPEN_MEMBER_MANIFEST);
		const answer = page.locator('#faq-membership + dd');
		// An off-site link's name carries its new-tab notice, so match the start.
		await expect(answer.getByRole('link', { name: /^Apply\b/u })).toHaveAttribute('href', APPLY_URL);
		await expect(answer.getByRole('link', { name: /^Member sign in/u })).toHaveAttribute('href', SIGN_IN_URL);
	});

	test('the hero leads with Browse tools, then Join, then Contact', async ({ page, baseUrl }) => {
		await asMember(page, baseUrl, '/', OPEN_MEMBER_MANIFEST);
		const actions = page.locator('.hero .button-row a');
		await expect(actions).toHaveCount(3);
		await expect(actions.nth(0)).toHaveText(TOOLS_SHOP.heroLabel);
		await expect(actions.nth(0)).toHaveAttribute('href', `${MEMBERS_HOST}/tools`);
		await expect(actions.nth(0)).toHaveClass('button');
		await expect(actions.nth(1)).toHaveText('Join');
		await expect(actions.nth(1)).toHaveAttribute('href', '/join/');
		await expect(actions.nth(1)).toHaveAttribute('data-public-join', 'hero');
		await expect(actions.nth(2)).toHaveText('Help build the bus');
		await expect(actions.nth(2)).toHaveAttribute('href', '/contact');
	});

	test('/join shows that applications are open and links the application form', async ({ page, baseUrl }) => {
		await asMember(page, baseUrl, '/join/', OPEN_MEMBER_MANIFEST);
		const applications = page.locator('#applications');
		await expect(applications).toContainText('Applications are open.');
		await expect(applications.getByRole('link', { name: /^Apply\b/u })).toHaveAttribute('href', APPLY_URL);
		await expect(applications.getByRole('link', { name: 'Sign in', exact: true })).toHaveAttribute('href', SIGN_IN_URL);
		// The manifest draws no second Apply or sign in on this page.
		await expect(applications.getByRole('link', { name: /^Apply\b/u })).toHaveCount(1);
		await expect(applications.getByRole('link', { name: /^Member sign in/u })).toHaveCount(0);
		// The closed path's contact call to action is gone while intake is open.
		await expect(applications.getByRole('link', { name: "Tell us you're interested" })).toHaveCount(0);
		expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
	});
});

test('the layout shifts with the gated items: a member page is taller, an anonymous page leaves no gap', async ({
	page,
	baseUrl,
	guardedPage,
}) => {
	await page.setViewportSize({ width: 375, height: 900 });
	const anonymous = await guardedPage('/');
	await anonymous.waitForLoadState('networkidle');
	const measure = (target: Page) =>
		target.evaluate(() => ({
			faq: document.querySelector('#faq-membership + dd')?.getBoundingClientRect().height ?? Number.NaN,
			footer: Array.from(document.querySelectorAll('.site-footer a')).map((link) => link.textContent?.trim() ?? ''),
		}));
	// The footer's Join and Sign in are static since the members footer ruling
	// (2026-11-14), so the manifest adds no footer link: only the FAQ answer
	// grows. The footer's height can still change, because the tool bus
	// network button shows only while the manifest has no items, so the row
	// compares the footer's links, not its height.
	const before = await measure(anonymous);

	const memberPage = await page.context().newPage();
	await memberPage.setViewportSize({ width: 375, height: 900 });
	await skipHomeIntro(memberPage);
	await asMember(memberPage, baseUrl);
	await expect(memberPage.locator('#faq-membership + dd .join-actions')).toHaveCount(1);
	await expect(memberPage.locator('.site-footer').getByRole('link', { name: 'Join', exact: true })).toHaveCount(1);
	const after = await measure(memberPage);
	expect(after.faq, 'the FAQ answer grows by the actions row').toBeGreaterThan(before.faq);
	expect(after.footer, 'the manifest adds or removes no footer link').toEqual(before.footer);
});

test('the 320px header fits when Join mounts', async ({ page, baseUrl }) => {
	await page.setViewportSize({ width: 320, height: 667 });
	await asMember(page, baseUrl);
	await expect(
		page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Join' }),
	).toHaveCount(1);
	const state = await page.evaluate(() => ({
		scrollWidth: document.documentElement.scrollWidth,
		innerWidth: window.innerWidth,
		headerHeight: document.querySelector('.site-header')?.getBoundingClientRect().height ?? Number.NaN,
		navLinks: Array.from(document.querySelectorAll('.site-nav a')).map((element) => {
			const rect = element.getBoundingClientRect();
			return { text: element.textContent?.trim(), inside: rect.left >= 0 && rect.right <= window.innerWidth };
		}),
	}));
	expect(state.navLinks.some((link) => link.text === 'Join')).toBe(true);
	expect(
		state.navLinks.filter((link) => !link.inside),
		'nav links off-screen with Join mounted',
	).toEqual([]);
	expect(state.scrollWidth, 'document overflow with Join mounted').toBeLessThanOrEqual(state.innerWidth + 1);
	// Join may wrap the nav onto another row (the layout reflows by ruling);
	// the sticky header must still leave most of a phone screen to the page.
	expect(state.headerHeight, 'sticky header height with Join mounted').toBeLessThanOrEqual(160);
});

test('a manifest that fails, or lies, mounts nothing', async ({ page, baseUrl }) => {
	await installExternalGuard(page, baseUrl);
	await stubChallenge(page);
	const answers: Array<{ status: number; type: string; body: string }> = [
		{ status: 500, type: 'application/json', body: JSON.stringify(MEMBER_MANIFEST) },
		{ status: 200, type: 'text/html', body: JSON.stringify(MEMBER_MANIFEST) },
		{ status: 200, type: 'application/json', body: '{not json' },
		{
			status: 200,
			type: 'application/json',
			body: JSON.stringify({
				items: [{ slot: 'how-membership', kind: 'how-membership', label: 'How', href: 'https://evil.example/join' }],
			}),
		},
	];
	for (const answer of answers) {
		await page.unroute(MANIFEST_URL).catch(() => undefined);
		await page.route(MANIFEST_URL, (route) =>
			route.fulfill({
				status: answer.status,
				contentType: answer.type,
				headers: {
					'access-control-allow-origin': route.request().headers().origin ?? 'http://localhost',
					'access-control-allow-credentials': 'true',
				},
				body: answer.body,
			}),
		);
		await page.goto('/');
		await page.waitForLoadState('networkidle');
		await expect(page.locator(GATED_LINKS), JSON.stringify(answer.status + answer.type)).toHaveCount(0);
		await expect(page.locator('a[href*="evil.example"]')).toHaveCount(0);
	}
});

test('only /join links the application form, and every members link is a public one', async ({ page, baseUrl }) => {
	await asMember(page, baseUrl);
	for (const path of ['/', '/join/', '/contact']) {
		await page.goto(path);
		await expect(page.locator('footer').getByRole('link', { name: 'Sign in', exact: true }), path).toHaveCount(1);
		await expect(page.locator(`a[href^="${MEMBERS_HOST}/apply"]`), path).toHaveCount(path === '/join/' ? 1 : 0);
		// Every link into the member app is the sign-in entry or one of the
		// members footer's member-area pages, never a role page.
		const memberLinks = await page
			.locator(`a[href^="${MEMBERS_HOST}"]`)
			.evaluateAll((links) => links.map((link) => link.getAttribute('href')));
		for (const href of memberLinks) expect(PUBLIC_MEMBER_URLS.has(href ?? ''), `${path} ${href}`).toBe(true);
	}
});

test('rendered membership copy never conditions membership on money, gear or a pledge', async ({ guardedPage }) => {
	const home = await guardedPage('/');
	const faq = await home.locator('#faq').innerText();
	expect(membershipCopyViolations(faq)).toEqual([]);
	expect(faq).not.toMatch(/pledge|\$100/iu);
	await expect(home.locator('#faq-contributions + dd')).toContainText('Contributions are optional and separate');

	await home.goto('/join/');
	const body = await home.locator('main').innerText();
	expect(membershipCopyViolations(body)).toEqual([]);
	await expect(home.locator('#contributions')).toContainText('Membership never depends on money, gear, or tools.');
});

test('/join is indexed and in the sitemap, and the footer rows and sharp edges hold for a member', async ({
	page,
	baseUrl,
	request,
}) => {
	await asMember(page, baseUrl, '/join/');
	// Operator ruling 2026-11-14: /join is indexed and listed. It still carries no edit link.
	await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /^index/u);
	await expect(page.locator('a[href*="/edit/"][href*="join"]')).toHaveCount(0);
	const footer = page.locator('footer');
	await expect(footer.getByRole('link', { name: 'Join', exact: true })).toHaveAttribute('href', '/join/');
	await expect(footer.getByRole('link', { name: 'Sign in', exact: true })).toHaveAttribute('href', SIGN_IN_URL);
	const rounded = await page.evaluate(() =>
		[...document.querySelectorAll('main *')]
			.filter((el) => getComputedStyle(el).borderRadius !== '0px')
			.map((el) => el.tagName + '.' + el.className),
	);
	expect(rounded).toEqual([]);
	const sitemap = await request.get('/sitemap.xml');
	expect(await sitemap.text()).toContain('<loc>https://greatfallstoolbus.org/join/</loc>');

	await page.goto('/');
	await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /^index/u);
});

// The Tools window (operator direction of December 12, 2026: tools "featured
// / listed like a shop", and of December 13, 2026: no "side scroll for
// homepage tool view"). One shared component: seven tools on /, four at the
// foot of /join and /log. The cards come from the members app in the browser.
// These rows answer that read locally.
test.describe('the Tools window', () => {
	const TOOLS = `${MEMBERS_HOST}/tools`;
	const SHELF_USES = ['build', 'camp', 'cook', 'sew', 'play'];
	/** Twelve tools over five uses, the first two with a photo. */
	const SHELF = {
		tools: Array.from({ length: 12 }, (_, index) => ({
			...TOOL_CARDS.tools[index < 2 ? 0 : 1],
			slug: `tool-${index + 1}`,
			name: `Tool ${index + 1}`,
			use: SHELF_USES[index % SHELF_USES.length],
			availability: { status: 'available', text: 'Available' },
		})),
	};

	async function withCards(page: Page, baseUrl: string, path: string, body: unknown = TOOL_CARDS): Promise<void> {
		await installExternalGuard(page, baseUrl);
		await stubChallenge(page);
		await routeToolCards(page, body);
		await page.goto(path);
		await page.waitForLoadState('networkidle');
	}

	/** Every element in the section that could scroll sideways, by class name. */
	async function sidewaysScrollers(page: Page): Promise<string[]> {
		return page.locator('#tools').evaluate((section) =>
			[section, ...section.querySelectorAll('*')]
				.filter((element) => {
					const overflow = getComputedStyle(element).overflowX;
					return element.scrollWidth > element.clientWidth + 1 && (overflow === 'auto' || overflow === 'scroll');
				})
				.map((element) => element.className.toString()),
		);
	}

	for (const path of ['/', '/join/', '/log/']) {
		test(`shows each tool as one real link with its photo or its name block on ${path}`, async ({ page, baseUrl }) => {
			await page.setViewportSize({ width: 375, height: 900 });
			await withCards(page, baseUrl, path);
			const shop = page.locator('#tools');
			await expect(shop).toHaveAttribute('data-tools-shop', 'ready');
			await expect(shop.getByRole('heading', { name: TOOLS_SECTION.heading, level: 2 })).toBeVisible();
			const cards = shop.locator('.tools-shop__card');
			await expect(cards).toHaveCount(2);
			const drill = cards.nth(0);
			await expect(drill.getByRole('link', { name: 'Cordless drill' })).toHaveAttribute(
				'href',
				`${TOOLS}/cordless-drill`,
			);
			await expect(drill.getByRole('img', { name: 'A yellow cordless drill on a bench' })).toBeVisible();
			// "Available" is the normal state: a tile names its status only when the tool cannot go out.
			await expect(drill).not.toContainText('Available');
			const saw = cards.nth(1);
			await expect(saw.getByRole('link', { name: 'Hand saw' })).toHaveAttribute('href', `${TOOLS}/hand-saw`);
			await expect(saw.locator('img')).toHaveCount(0);
			// No photo: the name is the tile, on a block in the colour of its use.
			await expect(saw).toHaveClass(/tools-shop__card--named/u);
			await expect(saw).toHaveAttribute('data-use', 'build');
			await expect(saw).not.toContainText('No photo yet');
			await expect(saw).toContainText('On loan, due back Sat, Dec 19, 2026');
			// One link to each tool and the link to all of them. The home page adds
			// one to each use. Nothing else leaves the section.
			const uses = path === '/' ? TOOLS_USES.length : 0;
			await expect(shop.getByRole('link')).toHaveCount(3 + uses);
			await expect(shop.getByRole('link', { name: TOOLS_USES[0].label })).toHaveCount(path === '/' ? 1 : 0);
			// The link names the count the members app sent.
			await expect(shop.getByRole('link', { name: seeAllLabel(2) })).toHaveAttribute('href', TOOLS);
			await expect(shop.locator('form[role="search"]')).toHaveAttribute('action', TOOLS);
			expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
		});
	}

	test('sits directly under the hero on the home page, above Notes & Goals', async ({ page, baseUrl }) => {
		await withCards(page, baseUrl, '/');
		await expect(page.locator('.page-shell > #tools:first-child + #goals')).toHaveCount(1);
	});

	// Operator direction of December 13, 2026: no side scroll. Seven tools on
	// the home page and four at the foot of a page, in full rows, at a phone, a
	// tablet and a laptop width.
	for (const width of [320, 390, 768, 1280]) {
		test(`nothing in the window scrolls sideways at ${width}px`, async ({ page, baseUrl }) => {
			await page.setViewportSize({ width, height: 900 });
			for (const [path, count] of [
				['/', 7],
				['/join/', 4],
			] as const) {
				await withCards(page, baseUrl, path, SHELF);
				const shop = page.locator('#tools');
				const cards = shop.locator('.tools-shop__card');
				await expect(cards).toHaveCount(count);
				// The window opens on the photographs.
				await expect(cards.nth(0).locator('img')).toHaveCount(1);
				await expect(cards.nth(1).locator('img')).toHaveCount(1);
				await expect(shop.getByRole('link', { name: seeAllLabel(12) })).toHaveAttribute('href', TOOLS);
				expect(await sidewaysScrollers(page), path).toEqual([]);
				expect(await horizontalOverflow(page), path).toBeLessThanOrEqual(0);
				// No button steps through tools: the search button is the only one.
				await expect(shop.getByRole('button')).toHaveCount(1);
				// Every tile sits whole inside the pane, and no row ends short.
				const pane = (await shop.boundingBox())!;
				const boxes = await cards.evaluateAll((tiles) =>
					tiles.map((tile) => {
						const box = tile.getBoundingClientRect();
						return { left: box.left, right: box.right, top: box.top, bottom: box.bottom };
					}),
				);
				for (const box of boxes) {
					expect(box.left, path).toBeGreaterThanOrEqual(pane.x);
					expect(box.right, path).toBeLessThanOrEqual(pane.x + pane.width + 0.5);
				}
				const right = Math.max(...boxes.map((box) => box.right));
				const bottom = Math.max(...boxes.map((box) => box.bottom));
				const last = boxes.filter((box) => Math.abs(box.bottom - bottom) < 1);
				expect(Math.max(...last.map((box) => box.right)), `${path} last row is full`).toBeCloseTo(right, 0);
				await page.unrouteAll({ behavior: 'ignoreErrors' });
			}
		});
	}

	test('the window holds its place while the tools load, so the page below does not jump', async ({
		page,
		baseUrl,
	}) => {
		for (const width of [390, 768, 1280]) {
			await page.setViewportSize({ width, height: 900 });
			await installExternalGuard(page, baseUrl);
			await stubChallenge(page);
			await routeToolCards(page, SHELF);
			let release: () => void = () => {};
			const held = new Promise<void>((resolve) => (release = resolve));
			await page.route(`${TOOLS}/cards.json`, async (route) => {
				await held;
				await route.fallback();
			});
			await page.goto('/');
			const shop = page.locator('#tools');
			await expect(shop).toHaveAttribute('data-tools-shop', 'loading');
			const below = () => page.locator('#goals').evaluate((element) => element.getBoundingClientRect().top + scrollY);
			const before = await below();
			release();
			await expect(shop).toHaveAttribute('data-tools-shop', 'ready');
			await expect(shop.locator('.tools-shop__card')).toHaveCount(7);
			expect(Math.abs((await below()) - before), `at ${width}px`).toBeLessThanOrEqual(1);
			await page.unrouteAll({ behavior: 'ignoreErrors' });
		}
	});

	test('shows only what a card may show: no place, no person, no Tool ID, no money word', async ({ page, baseUrl }) => {
		const extra = {
			tools: [
				{
					...TOOL_CARDS.tools[0],
					livesAt: 'PLACE-MARK',
					summary: 'SUMMARY-MARK',
					owner: 'PERSON-MARK',
					shortId: 'ID-MARK',
				},
			],
		};
		await withCards(page, baseUrl, '/', extra);
		const text = await page.locator('#tools').innerText();
		for (const mark of ['PLACE-MARK', 'SUMMARY-MARK', 'PERSON-MARK', 'ID-MARK']) expect(text).not.toContain(mark);
		expect(text).not.toMatch(/\$|\b(?:price|fee|fine|free|buy|owe)\b/iu);
	});

	test('a members app that is down, or lies, leaves the search box and the one link', async ({ page, baseUrl }) => {
		const lies = {
			tools: [
				{ ...TOOL_CARDS.tools[0], slug: '../login' },
				{ ...TOOL_CARDS.tools[1], slug: 'javascript:alert(1)' },
				{
					...TOOL_CARDS.tools[0],
					slug: 'ok-tool',
					photo: { ...TOOL_CARDS.tools[0].photo, src: 'https://evil.example/x.jpg' },
				},
			],
		};
		for (const body of [null, { tools: [] }, { nope: true }]) {
			await withCards(page, baseUrl, '/', body);
			const shop = page.locator('#tools');
			await expect(shop).toHaveAttribute('data-tools-shop', 'failed');
			await expect(shop.locator('.tools-shop__card')).toHaveCount(0);
			// The links by use and the link to all the tools stay: they are in the served HTML.
			await expect(shop.getByRole('link')).toHaveCount(1 + TOOLS_USES.length);
			await expect(shop.getByRole('link', { name: TOOLS_SECTION.linkLabel })).toHaveAttribute('href', TOOLS);
			await expect(shop.getByLabel(TOOLS_SHOP.searchLabel)).toBeVisible();
			const frame = await shop.locator('.tools-shop__window').boundingBox();
			expect(frame?.height ?? 0).toBe(0);
			await page.unrouteAll({ behavior: 'ignoreErrors' });
		}
		await withCards(page, baseUrl, '/', lies);
		const shop = page.locator('#tools');
		// Only the well-formed slug survives, and its foreign photo is dropped for the tile.
		await expect(shop.locator('.tools-shop__card')).toHaveCount(1);
		await expect(shop.locator('.tools-shop__card a')).toHaveAttribute('href', `${TOOLS}/ok-tool`);
		await expect(shop.locator('img')).toHaveCount(0);
		await expect(page.locator('a[href*="evil.example"], img[src*="evil.example"]')).toHaveCount(0);
	});

	test('the search box sends the words to the members Tools page', async ({ page, baseUrl }) => {
		await withCards(page, baseUrl, '/');
		await page.route(`${TOOLS}?**`, (route) =>
			route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>Tools</title>' }),
		);
		await page.locator('#tools').getByLabel(TOOLS_SHOP.searchLabel).fill('drill');
		await page.locator('#tools').getByRole('button', { name: TOOLS_SHOP.searchButton }).click();
		await expect(page).toHaveURL(`${TOOLS}?q=drill`);
	});

	test('Tab walks the search box, the uses, each tool and then the one link, and nothing moves by itself', async ({
		page,
		baseUrl,
	}) => {
		await page.setViewportSize({ width: 390, height: 900 });
		await withCards(page, baseUrl, '/', SHELF);
		const shop = page.locator('#tools');
		const tiles = shop.locator('.tools-shop__card a');
		const order = await shop.evaluate((section) =>
			[...section.querySelectorAll('input, button, a')].map((element) => element.textContent?.trim() ?? ''),
		);
		const names = await tiles.allInnerTexts();
		expect(order).toEqual([
			'',
			TOOLS_SHOP.searchButton,
			...TOOLS_USES.map((use) => use.label),
			...names,
			seeAllLabel(12),
		]);
		// No tab stop but real controls: the window itself takes no focus.
		await expect(shop.locator('[tabindex]')).toHaveCount(0);
		// A focused tile shows a ring.
		await tiles.first().focus();
		const ring = await shop
			.locator('.tools-shop__card')
			.first()
			.evaluate((tile) => getComputedStyle(tile).outlineStyle);
		expect(ring).toBe('solid');
		// The same tools stay put while nobody touches the page.
		await page.waitForTimeout(1200);
		expect(await tiles.allInnerTexts()).toEqual(names);
	});
});
