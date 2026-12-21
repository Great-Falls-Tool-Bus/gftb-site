// The public give page (TIN-3818; Jess, December 16, 2026: "Yes, anyone can
// give", and giving opens when checks pass). //:build sets PUBLIC_GIVE_PAGE,
// so /give is built and the open rows below run in //:e2e_test and in
// //:give_page_browser_test. A plain build without the flag runs the closed
// row. Every members address is stubbed: no request reaches the members site
// or Stripe, and no real person's details are used.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
import { GIVE_CHALLENGE_URL, GIVE_CHECKOUT_URL } from '../src/lib/give';
import { GIVE_COPY, GIVE_FAILURE_COPY } from '../src/lib/give-copy';
import { expect, test } from './support/fixtures';
import { installExternalGuard, SOLVABLE_CHALLENGE, stubChallenge, stubContactEndpoint } from './support/network';

const STRIPE_PAGE = 'https://checkout.stripe.com/c/pay/cs_test_e2efixture';
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function pageIsBuilt(page: Page): Promise<boolean> {
	const response = await page.request.get('/give/');
	return response.status() === 200;
}

async function stubGiveChallenge(page: Page, requests: string[] = []): Promise<void> {
	await page.route(GIVE_CHALLENGE_URL, (route) => {
		requests.push(route.request().url());
		return route.fulfill({
			status: 200,
			contentType: 'application/json',
			headers: {
				'access-control-allow-origin': new URL(route.request().headers().origin ?? 'http://localhost').origin,
			},
			body: JSON.stringify(SOLVABLE_CHALLENGE),
		});
	});
}

interface CheckoutCapture {
	readonly payloads: Array<Record<string, unknown>>;
}

async function stubCheckout(page: Page, answer: { status: number; body: unknown }): Promise<CheckoutCapture> {
	const payloads: Array<Record<string, unknown>> = [];
	await page.route(GIVE_CHECKOUT_URL, async (route) => {
		payloads.push(JSON.parse(route.request().postData() ?? '{}'));
		await route.fulfill({
			status: answer.status,
			contentType: 'application/json',
			headers: {
				'access-control-allow-origin': new URL(route.request().headers().origin ?? 'http://localhost').origin,
			},
			body: JSON.stringify(answer.body),
		});
	});
	// The hosted page stands in as a blank page on Stripe's address.
	await page.route('https://checkout.stripe.com/**', (route) =>
		route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>Stripe fixture</title>' }),
	);
	return { payloads };
}

async function openGive(page: Page, baseUrl: string, path = '/give/', challenges: string[] = []): Promise<void> {
	await installExternalGuard(page, baseUrl);
	// The tool inquiry's widget solves the contact challenge, the card step's the give one.
	await stubChallenge(page);
	await stubGiveChallenge(page, challenges);
	await page.goto(path);
	await page.waitForLoadState('domcontentloaded');
}

async function waitForProof(page: Page): Promise<void> {
	// The card step's proof starts when the visitor first focuses its form.
	await page.getByTestId('give-card').getByRole('radio').first().focus();
	const widget = page.getByTestId('give-card').locator('altcha-widget');
	await expect
		.poll(async () => widget.evaluate((element) => (element as { state?: string }).state), { timeout: 15_000 })
		.toBe('verified');
}

test.describe('give page, closed build', () => {
	test('is not built and nothing links to it', async ({ page, guardedPage }) => {
		test.skip(await pageIsBuilt(page), 'this build carries the give page');
		const response = await page.request.get('/give/');
		expect(response.status()).toBe(404);
		for (const path of ['/', '/join/', '/contact/']) {
			await guardedPage(path);
			await expect(page.locator('a[href^="/give"]')).toHaveCount(0);
		}
	});
});

test.describe('give page, open build', () => {
	test('is built, and the footer and the sitemap link to it', async ({ page, guardedPage, request }) => {
		test.skip(!(await pageIsBuilt(page)), 'the give page is off in this build');
		for (const path of ['/', '/join/', '/contact/', '/give/']) {
			await guardedPage(path);
			const link = page.locator('.site-footer a[href="/give/"]');
			await expect(link, path).toHaveCount(1);
			await expect(link, path).toHaveText('Give');
		}
		const sitemap = await request.get('/sitemap.xml');
		expect(await sitemap.text()).toContain('<loc>https://greatfallstoolbus.org/give/</loc>');
	});

	// Give is a header link at every width, and the home and join pages each say so once.
	for (const width of [390, 450, 480, 520, 600, 768, 1024, 1280]) {
		test(`the header links Give at ${width} pixels, on screen and without sideways scroll`, async ({
			page,
			guardedPage,
		}) => {
			test.skip(!(await pageIsBuilt(page)), 'the give page is off in this build');
			await page.setViewportSize({ width, height: 900 });
			for (const route of ['/', '/join/', '/give/']) {
				await guardedPage(route);
				const link = page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Give' });
				await expect(link, route).toHaveCount(1);
				await expect(link, route).toHaveAttribute('href', '/give/');
				const measured = await link.evaluate((element) => {
					const rect = element.getBoundingClientRect();
					const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
					const brand = document.querySelector('.brand span')!;
					const lineHeight = parseFloat(getComputedStyle(brand).lineHeight);
					// A clamped wordmark measures as many lines as the clamp allows,
					// so compare its height with the clamp lifted.
					const clampedHeight = brand.getBoundingClientRect().height;
					(brand as HTMLElement).style.setProperty('-webkit-line-clamp', 'none');
					const fullHeight = brand.getBoundingClientRect().height;
					(brand as HTMLElement).style.removeProperty('-webkit-line-clamp');
					return {
						brandClipped: fullHeight > clampedHeight + 1,
						inside: rect.left >= 0 && rect.right <= window.innerWidth,
						hittable: hit !== null && (element === hit || element.contains(hit)),
						height: rect.height,
						brandLines: Math.round(brand.getBoundingClientRect().height / lineHeight),
						brandWidth: brand.getBoundingClientRect().width,
						header: document.querySelector('.site-header')!.getBoundingClientRect().height,
						scroll: document.documentElement.scrollWidth - document.documentElement.clientWidth,
					};
				});
				expect(measured.inside, route).toBe(true);
				expect(measured.hittable, route).toBe(true);
				expect(measured.height, route).toBeGreaterThanOrEqual(24);
				// The four words take one line each below 48rem and fewer from there up.
				const mostLines = width < 768 ? 4 : width < 1024 ? 3 : 2;
				expect(measured.brandLines, `${route}: wordmark lines`).toBeLessThanOrEqual(mostLines);
				expect(measured.brandClipped, `${route}: the whole wordmark shows`).toBe(false);
				expect(measured.brandWidth, `${route}: the wordmark column`).toBeGreaterThan(40);
				expect(measured.header, `${route}: header height`).toBeLessThanOrEqual(92);
				expect(measured.scroll, route).toBeLessThanOrEqual(0);
			}
			await guardedPage('/give/');
			await expect(
				page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Give' }),
			).toHaveAttribute('aria-current', 'page');
		});
	}

	test('the home and join pages each link the give page once in their text', async ({ page, guardedPage }) => {
		test.skip(!(await pageIsBuilt(page)), 'the give page is off in this build');
		await guardedPage('/');
		await expect(page.locator('main a[href="/give/"]')).toHaveCount(1);
		await expect(page.locator('#faq [data-give="home"]')).toHaveText('Anyone can give on the Give page.');
		await guardedPage('/join/');
		await expect(page.locator('main a[href="/give/"]')).toHaveCount(1);
		await expect(page.locator('#contributions [data-give="join"]')).toHaveText(
			'Anyone can give on the Give page, member or not.',
		);
		await expect(page.locator('#contributions')).toContainText('$0 is always an option.');
	});

	test('shows its QR code with a caption and a print size, with scripts off', async ({ browser, baseUrl, page }) => {
		test.skip(!(await pageIsBuilt(page)), 'the give page is off in this build');
		const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
		const noScript = await context.newPage();
		await installExternalGuard(noScript, baseUrl);
		await noScript.goto('/give/');
		const figure = noScript.locator('figure.give-qr');
		const image = figure.locator('img.qr');
		await image.scrollIntoViewIfNeeded();
		await expect(image).toHaveAttribute('src', '/qr/give-saturn.svg');
		await expect(image).toHaveAttribute('alt', GIVE_COPY.qrAlt);
		await expect(figure.locator('figcaption')).toContainText(GIVE_COPY.qrCaption);
		await expect(figure.getByRole('link', { name: GIVE_COPY.qrPrint })).toHaveAttribute('href', '/qr/give-saturn.pdf');
		const drawn = await image.evaluate(async (element: HTMLImageElement) => {
			await element.decode();
			const style = getComputedStyle(element);
			const rect = element.getBoundingClientRect();
			return {
				natural: element.naturalWidth,
				width: rect.width,
				right: rect.right,
				background: style.backgroundColor,
				viewport: window.innerWidth,
			};
		});
		expect(drawn.natural).toBeGreaterThan(0);
		expect(drawn.width).toBeGreaterThanOrEqual(200);
		expect(drawn.right).toBeLessThanOrEqual(drawn.viewport);
		expect(drawn.background).toBe('rgb(255, 255, 255)');
		// The served files are the committed ones, byte for byte.
		for (const [served, type] of [
			['/qr/give-saturn.svg', 'image/svg+xml'],
			['/qr/give-saturn.pdf', 'application/pdf'],
			['/qr/greatfallstoolbus-saturn.svg', 'image/svg+xml'],
		] as const) {
			const response = await noScript.request.get(served);
			expect(response.status(), served).toBe(200);
			expect(response.headers()['content-type'] ?? '', served).toContain(type);
			const committed = readFileSync(path.join(repoRoot, 'static', served));
			expect(Buffer.compare(await response.body(), committed), served).toBe(0);
		}
		await noScript.emulateMedia({ media: 'print' });
		const printed = await image.evaluate((element) => element.getBoundingClientRect().width);
		expect(Math.round(printed), 'three inches on paper').toBe(288);
		await context.close();
	});

	test('shows the four ways to give, with scripts off', async ({ browser, baseUrl, page }) => {
		test.skip(!(await pageIsBuilt(page)), 'the give page is off in this build');
		const context = await browser.newContext({ javaScriptEnabled: false });
		const noScript = await context.newPage();
		await installExternalGuard(noScript, baseUrl);
		const response = await noScript.goto('/give/');
		expect(response?.status()).toBe(200);
		await expect(noScript.getByRole('heading', { level: 1, name: GIVE_COPY.title })).toBeVisible();
		for (const name of [GIVE_COPY.cardTitle, GIVE_COPY.cashTitle, GIVE_COPY.checkTitle, GIVE_COPY.toolsTitle]) {
			await expect(noScript.getByRole('heading', { level: 3, name })).toBeVisible();
		}
		await expect(noScript.getByText(GIVE_COPY.cashBody)).toBeVisible();
		await expect(noScript.getByText(GIVE_COPY.checkBody)).toBeVisible();
		await expect(noScript.getByText(GIVE_COPY.fineTax)).toBeVisible();
		await expect(noScript.locator('#fine-print').getByRole('link', { name: GIVE_COPY.fineRefund })).toHaveAttribute(
			'href',
			'/refund-policy/',
		);
		expect(await noScript.title()).toBe('Give | Great Falls Tool Bus');
		await context.close();
	});

	test('the card step posts the amount and proof, then opens the Stripe page', async ({ page, baseUrl }) => {
		test.skip(!(await pageIsBuilt(page)), 'the give page is off in this build');
		await openGive(page, baseUrl);
		const capture = await stubCheckout(page, { status: 200, body: { ok: true, url: STRIPE_PAGE } });
		await page.getByRole('radio', { name: '$50' }).check();
		// No wait for the proof: the submit waits for it.
		await page.getByRole('button', { name: GIVE_COPY.cardButton }).click();
		await page.waitForURL(STRIPE_PAGE);
		expect(capture.payloads).toHaveLength(1);
		expect(capture.payloads[0]).toMatchObject({ amount: 50, website: '' });
		expect(typeof capture.payloads[0].altcha).toBe('string');
		expect(Object.keys(capture.payloads[0]).sort()).toEqual(['altcha', 'amount', 'website']);
	});

	test('opening the page asks the members site once whether card giving is open, and shows no error', async ({
		page,
		baseUrl,
	}) => {
		test.skip(!(await pageIsBuilt(page)), 'the give page is off in this build');
		const challenges: string[] = [];
		await openGive(page, baseUrl, '/give/', challenges);
		await expect(page.getByTestId('give-card')).toBeVisible();
		await page.waitForTimeout(2_000);
		expect(challenges).toHaveLength(1);
		await expect(page.getByTestId('give-card-error')).toHaveCount(0);
		await expect(page.getByTestId('give-card-closed')).toHaveCount(0);
		await waitForProof(page);
		expect(challenges).toHaveLength(2);
	});

	test('does not scroll sideways at 768 pixels with the two-row footer', async ({ page, baseUrl }) => {
		test.skip(!(await pageIsBuilt(page)), 'the give page is off in this build');
		await page.setViewportSize({ width: 768, height: 1024 });
		await openGive(page, baseUrl);
		await expect(page.locator('.site-footer__inner')).toBeVisible();
		const measured = await page.evaluate(() => ({
			scrollWidth: document.documentElement.scrollWidth,
			clientWidth: document.documentElement.clientWidth,
		}));
		expect(measured.scrollWidth, 'no sideways scroll').toBeLessThanOrEqual(measured.clientWidth);
	});

	test('an other amount out of range stays on the page and posts nothing', async ({ page, baseUrl }) => {
		test.skip(!(await pageIsBuilt(page)), 'the give page is off in this build');
		await openGive(page, baseUrl);
		const capture = await stubCheckout(page, { status: 200, body: { ok: true, url: STRIPE_PAGE } });
		await page.getByRole('radio', { name: 'Other' }).check();
		await page.getByLabel(GIVE_COPY.cardOtherLabel).fill('3');
		await page.getByRole('button', { name: GIVE_COPY.cardButton }).click();
		await expect(page.getByTestId('give-card-error')).toHaveText(GIVE_FAILURE_COPY.amount);
		await expect(page.getByLabel(GIVE_COPY.cardOtherLabel)).toHaveAttribute('aria-describedby', 'give-card-error');
		expect(capture.payloads).toHaveLength(0);
	});

	// The members site as it answers today, with its give switch closed: 404 on
	// both routes and no cross-origin header, so the browser hides the answer.
	// This is also the page after a back-out on the members side. Playwright
	// lets the page read any answer it fulfills, so the hidden answer is played
	// as the browser reports it: the first request fails, and the no-cors
	// follow-up gets its 404.
	test('a closed members switch shows the closed line in place of the card form, and the other ways stay', async ({
		page,
		baseUrl,
	}) => {
		test.skip(!(await pageIsBuilt(page)), 'the give page is off in this build');
		await installExternalGuard(page, baseUrl);
		await stubChallenge(page);
		const asked: string[] = [];
		await page.route(GIVE_CHECKOUT_URL, (route) => {
			asked.push(`${route.request().method()} ${GIVE_CHECKOUT_URL}`);
			return route.abort('failed');
		});
		await page.route(GIVE_CHALLENGE_URL, async (route) => {
			asked.push(`${route.request().method()} ${GIVE_CHALLENGE_URL}`);
			if (asked.length === 1) await route.abort('failed');
			else
				await route.fulfill({ status: 404, contentType: 'text/html', body: '<!doctype html><title>Not found</title>' });
		});
		await page.goto('/give/');
		await expect(page.getByTestId('give-card-closed')).toHaveText(
			'Card giving is not open yet. Cash, check and tools work today.',
		);
		// No card form, no check box and no error: there is nothing to fill in.
		await expect(page.getByTestId('give-card')).toHaveCount(0);
		await expect(page.locator('#card altcha-widget')).toHaveCount(0);
		await expect(page.getByRole('button', { name: GIVE_COPY.cardButton })).toHaveCount(0);
		await expect(page.getByTestId('give-card-error')).toHaveCount(0);
		// No sentence says a card gift is possible.
		await expect(page.getByTestId('give-recipient')).toHaveCount(0);
		await expect(page.getByText(GIVE_COPY.cardBody)).toHaveCount(0);
		await expect(page.locator('#card p')).toHaveCount(1);
		await expect(page.getByText(GIVE_COPY.cashBody)).toBeVisible();
		await expect(page.getByText(GIVE_COPY.checkBody)).toBeVisible();
		await expect(page.locator('#tools').getByRole('button', { name: 'Send to keyholders' })).toBeVisible();
		// One question and its follow-up, both to the challenge. Nothing is posted.
		expect(asked).toEqual([`GET ${GIVE_CHALLENGE_URL}`, `GET ${GIVE_CHALLENGE_URL}`]);
	});

	test('a members site that does not answer at load shows the unreachable line in place of the card form', async ({
		page,
		baseUrl,
	}) => {
		test.skip(!(await pageIsBuilt(page)), 'the give page is off in this build');
		await installExternalGuard(page, baseUrl);
		await stubChallenge(page);
		const asked: string[] = [];
		for (const url of [GIVE_CHALLENGE_URL, GIVE_CHECKOUT_URL]) {
			await page.route(url, (route) => {
				asked.push(`${route.request().method()} ${url}`);
				return route.abort('failed');
			});
		}
		await page.goto('/give/');
		await expect(page.getByTestId('give-card-unreachable')).toHaveText(
			'The members site could not be reached. Try again in a moment.',
		);
		await expect(page.getByTestId('give-card')).toHaveCount(0);
		await expect(page.getByTestId('give-card-closed')).toHaveCount(0);
		await expect(page.getByTestId('give-recipient')).toHaveCount(0);
		await expect(page.getByText(GIVE_COPY.cardBody)).toHaveCount(0);
		await expect(page.locator('#card p')).toHaveCount(1);
		await expect(page.getByText(GIVE_COPY.cashBody)).toBeVisible();
		await expect(page.getByText(GIVE_COPY.checkBody)).toBeVisible();
		await expect(page.locator('#tools').getByRole('button', { name: 'Send to keyholders' })).toBeVisible();
		expect(asked).toEqual([`GET ${GIVE_CHALLENGE_URL}`, `GET ${GIVE_CHALLENGE_URL}`]);
	});

	test('with scripts off, the card form is absent and the other ways stay', async ({ browser, baseUrl, page }) => {
		test.skip(!(await pageIsBuilt(page)), 'the give page is off in this build');
		const context = await browser.newContext({ javaScriptEnabled: false });
		const noScript = await context.newPage();
		await installExternalGuard(noScript, baseUrl);
		await noScript.goto('/give/');
		await expect(noScript.getByTestId('give-card')).toHaveCount(0);
		// The <noscript> line is inert markup to Playwright's DOM query, so read the HTML.
		const html = await noScript.content();
		expect(html).toContain(`<noscript><p>${GIVE_COPY.cardNoScript}</p></noscript>`);
		// The JavaScript line is true open or closed. No other card sentence is served.
		for (const line of [GIVE_COPY.cardBody, GIVE_COPY.cardRecipient, GIVE_COPY.cardButton, GIVE_FAILURE_COPY.closed]) {
			expect(html, line).not.toContain(line);
		}
		await expect(noScript.getByText(GIVE_COPY.cashBody)).toBeVisible();
		await expect(noScript.getByText(GIVE_COPY.checkBody)).toBeVisible();
		await context.close();
	});

	test('a card post refused with 503 puts the closed line in place of the form', async ({ page, baseUrl }) => {
		test.skip(!(await pageIsBuilt(page)), 'the give page is off in this build');
		await openGive(page, baseUrl);
		await stubCheckout(page, { status: 503, body: { ok: false, error: 'card giving unavailable' } });
		await waitForProof(page);
		await page.getByRole('button', { name: GIVE_COPY.cardButton }).click();
		await expect(page.getByTestId('give-card-closed')).toHaveText(GIVE_FAILURE_COPY.closed);
		await expect(page.getByTestId('give-card')).toHaveCount(0);
		expect(new URL(page.url()).pathname).toBe('/give/');
	});

	test('a readable 404 from the members site does the same', async ({ page, baseUrl }) => {
		test.skip(!(await pageIsBuilt(page)), 'the give page is off in this build');
		await openGive(page, baseUrl);
		await stubCheckout(page, { status: 404, body: { ok: false, error: 'not found' } });
		await waitForProof(page);
		await page.getByRole('button', { name: GIVE_COPY.cardButton }).click();
		await expect(page.getByTestId('give-card-closed')).toHaveText(GIVE_FAILURE_COPY.closed);
	});

	// An answer with no cross-origin header while the switch is open, such as
	// one from the edge: the page cannot read it, and the switch is not closed.
	// The hidden answer is played as the failed request the browser reports.
	test('a hidden answer while card giving is open says the members site could not be reached', async ({
		page,
		baseUrl,
	}) => {
		test.skip(!(await pageIsBuilt(page)), 'the give page is off in this build');
		await openGive(page, baseUrl);
		await page.route(GIVE_CHECKOUT_URL, (route) => route.abort('failed'));
		await waitForProof(page);
		await page.getByRole('button', { name: GIVE_COPY.cardButton }).click();
		await expect(page.getByTestId('give-card-error')).toHaveText(
			'The members site could not be reached. Try again in a moment.',
		);
		await expect(page.getByTestId('give-card')).toBeVisible();
		await expect(page.getByTestId('give-card-closed')).toHaveCount(0);
	});

	for (const [error, line] of [
		['rate limited', 'Too many tries from this connection. Wait a few minutes and try again.'],
		['address limit reached', 'Too many tries from this connection. Try again in an hour.'],
		['too many gifts this hour', 'Card giving is busy this hour. Try again later, or give by cash or check.'],
	] as const) {
		test(`a 429 that says "${error}" shows its own line`, async ({ page, baseUrl }) => {
			test.skip(!(await pageIsBuilt(page)), 'the give page is off in this build');
			await openGive(page, baseUrl);
			await stubCheckout(page, { status: 429, body: { ok: false, error } });
			await waitForProof(page);
			await page.getByRole('button', { name: GIVE_COPY.cardButton }).click();
			await expect(page.getByTestId('give-card-error')).toHaveText(line);
			expect(new URL(page.url()).pathname).toBe('/give/');
		});
	}

	test('an answer that is not a Stripe page is never followed', async ({ page, baseUrl }) => {
		test.skip(!(await pageIsBuilt(page)), 'the give page is off in this build');
		await openGive(page, baseUrl);
		await stubCheckout(page, { status: 200, body: { ok: true, url: 'https://evil.example.invalid/pay' } });
		await waitForProof(page);
		await page.getByRole('button', { name: GIVE_COPY.cardButton }).click();
		await expect(page.getByTestId('give-card-error')).toHaveText(GIVE_FAILURE_COPY.unreachable);
		expect(new URL(page.url()).pathname).toBe('/give/');
	});

	test('the tool inquiry posts to the contact route with its topic', async ({ page, baseUrl }) => {
		test.skip(!(await pageIsBuilt(page)), 'the give page is off in this build');
		await openGive(page, baseUrl);
		const capture = await stubContactEndpoint(page, { status: 200, body: { ok: true } });
		const tools = page.locator('#tools');
		await tools.locator('#contact-name').fill('Visitor Fixture');
		await tools.locator('#contact-email').fill('visitor@example.invalid');
		await tools.getByLabel(GIVE_COPY.toolsMessageLabel).fill('A bench grinder in good working order.');
		await tools.getByRole('button', { name: 'Send to keyholders' }).click();
		await expect(tools.getByRole('status')).toContainText('Your note has been sent');
		expect(capture.payloads).toHaveLength(1);
		expect(capture.payloads[0]).toMatchObject({
			name: 'Visitor Fixture',
			email: 'visitor@example.invalid',
			message: 'A bench grinder in good working order.',
			topic: 'tool_donation',
		});
	});

	test('says thanks or cancelled when Stripe sends the giver back', async ({ page, baseUrl }) => {
		test.skip(!(await pageIsBuilt(page)), 'the give page is off in this build');
		await openGive(page, baseUrl, '/give/?gift=thanks');
		await expect(page.getByTestId('give-thanks')).toHaveText(GIVE_COPY.thanks);
		await page.goto('/give/?gift=cancelled');
		await expect(page.getByTestId('give-cancelled')).toHaveText(GIVE_COPY.cancelled);
	});
});
