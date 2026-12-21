import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { SHOW_TRANSLATOR_LINK } from '../src/lib/nav-items';
import { skipHomeIntro } from './support/intro';
import { installExternalGuard } from './support/network';

// B4 covers the footer grid across breakpoints. In #103, a line outside its cell became an
// extra track. Below 48rem the footer must stack.

// B1.3 weights the intro track. The 2026-09-19 and 2026-11-14 rulings add Site, Members and
// Mail and lists to the sitemap. TIN-3814 adds the xoxd.ai group. From 48rem to 64rem the seven
// groups take four columns in two rows beside the intro cell. From 64rem the footer is one row of
// eight tracks. Every case has eight cells: the intro and the seven groups.
const GRID_CASES = [
	{ label: 'tablet', width: 768, columns: 5, rows: 2 },
	{ label: 'wide tablet', width: 900, columns: 5, rows: 2 },
	{ label: 'small desktop', width: 1024, columns: 8, rows: 1 },
	{ label: 'desktop', width: 1440, columns: 8, rows: 1 },
];
const FOOTER_CELLS = 8;

for (const { label, width, columns, rows } of GRID_CASES) {
	test(`footer grid resolves ${columns} columns and ${rows} row(s) at ${label} (${width}px)`, async ({ page }) => {
		await page.setViewportSize({ width, height: 1200 });
		await page.goto('/');
		await page.waitForLoadState('networkidle');
		const resolved = await page.locator('.site-footer__inner').evaluate((inner) => ({
			template: getComputedStyle(inner).gridTemplateColumns,
			rowTemplate: getComputedStyle(inner).gridTemplateRows,
			directChildren: inner.children.length,
		}));
		// getComputedStyle on a rendered grid returns the used track list
		// ("Xpx Ypx"), so the counts below are the numbers of resolved tracks.
		expect(resolved.template.split(' ').length, `computed tracks: ${resolved.template}`).toBe(columns);
		expect(resolved.rowTemplate.split(' ').length, `computed rows: ${resolved.rowTemplate}`).toBe(rows);
		// Keep the location and provenance inside the intro cell to avoid the extra track from #103.
		expect(resolved.directChildren, 'one direct grid child per footer cell').toBe(FOOTER_CELLS);
	});
}

// Every footer label stays inside its own cell, so it never runs into the gap or the next column,
// and the page never scrolls sideways. Each text line is measured, the [↗] marks included.
for (const width of [390, 768, 900, 1024, 1280, 1440]) {
	test(`no footer label runs past its cell at ${width}px`, async ({ page }) => {
		await page.setViewportSize({ width, height: 1200 });
		await page.goto('/');
		await page.waitForLoadState('networkidle');
		const measured = await page.locator('.site-footer__inner').evaluate((inner) => {
			const overruns: string[] = [];
			for (const cell of Array.from(inner.children)) {
				const box = cell.getBoundingClientRect();
				const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
				for (let node = walker.nextNode(); node; node = walker.nextNode()) {
					const text = node.textContent?.trim() ?? '';
					if (!text || node.parentElement?.closest('.sr-only')) continue;
					const range = document.createRange();
					range.selectNodeContents(node);
					for (const line of Array.from(range.getClientRects())) {
						const over = Math.max(line.right - box.right, box.left - line.left);
						if (over > 0.5) overruns.push(`${text} by ${over.toFixed(1)}px`);
					}
				}
			}
			return {
				overruns,
				scrollWidth: document.documentElement.scrollWidth,
				clientWidth: document.documentElement.clientWidth,
			};
		});
		expect(measured.overruns, 'labels past their cell').toEqual([]);
		expect(measured.scrollWidth, 'no sideways scroll').toBeLessThanOrEqual(measured.clientWidth);
	});
}

test('footer stacks to a single column below 48rem', async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 1200 });
	await page.goto('/');
	await page.waitForLoadState('networkidle');
	const stacked = await page.locator('.site-footer__inner').evaluate((inner) => {
		const style = getComputedStyle(inner);
		const cells = Array.from(inner.children).map((cell) => cell.getBoundingClientRect());
		return {
			display: style.display,
			// Chrome reports an implicit grid column in pixels. A non-grid element returns 'none', which
			// also splits to one item. Check display and reject 'none'.
			template: style.gridTemplateColumns,
			directChildren: inner.children.length,
			sameColumn: cells.every((cell) => Math.abs(cell.left - cells[0].left) < 1),
			flows: cells.every((cell, index) => index === 0 || cell.top >= cells[index - 1].bottom),
		};
	});
	expect(stacked.display, 'the footer is still a grid below 48rem').toBe('grid');
	expect(stacked.template, 'a resolved implicit track, not a non-grid none').not.toBe('none');
	expect(stacked.template.split(' ').length, `one resolved column below 48rem: ${stacked.template}`).toBe(1);
	// The #103 structural pin at mobile too: intro lines stay nested inside
	// their cell, never as direct grid children. Eight cells: intro + the seven
	// nav groups (Members / Mail and lists / About / Get involved / Site / xoxd.ai / Meta).
	expect(stacked.directChildren, 'one direct grid child per cell at 375').toBe(FOOTER_CELLS);
	expect(stacked.sameColumn, 'every footer cell shares the single column').toBe(true);
	expect(stacked.flows, 'footer cells stack in document order').toBe(true);
});

test('the location line nests inside the intro cell, never as a grid child', async ({ page }) => {
	await page.goto('/');
	await page.waitForLoadState('networkidle');
	const intro = page.locator('.site-footer__intro');
	await expect(intro).toContainText('Lewiston');
	// src/lib/build-info.ts adds provenance only when the build has a commit identity. It belongs
	// inside the intro cell under #103.
	const provenance = page.locator('.site-footer__provenance');
	expect(await provenance.count()).toBe(await intro.locator('.site-footer__provenance').count());
	// The logo designer credit (board instruction 2026-09-20) is always
	// rendered, and it nests inside the same intro cell the same way.
	const credit = page.locator('.site-footer__credit');
	await expect(credit).toHaveText('Logo by Chris H.');
	expect(await credit.count()).toBe(await intro.locator('.site-footer__credit').count());
});

// The site search is a plain GET form to search.xoxd.ai. With scripts on, a submit first asks the
// same service for the results as JSON and lists them under the box. Every request to that host
// is answered here, so the suite never reaches the real service.
interface SearchRequest {
	method: string;
	url: string;
	referer: string | undefined;
}

const WIDGET_PATH = '/widget/gftb/search';
// A tool that has a page in this build: the first of the generated tools manifest.
const TOOL = (
	JSON.parse(readFileSync(new URL('../src/lib/generated/tools-manifest.json', import.meta.url), 'utf8')) as {
		tools: Array<{ slug: string; name: string }>;
	}
).tools[0];
const WIDGET_HITS = {
	query: 'sewing',
	ready: true,
	results: [
		{
			url: `https://greatfallstoolbus.org/tools/${TOOL.slug}/`,
			title: `${TOOL.name} | Great Falls Tool Bus`,
			content: 'Home Tools  and the\ntext of the page',
		},
		{ url: 'https://greatfallstoolbus.org/join/', title: 'Join | Great Falls Tool Bus', content: 'How to join.' },
		{ url: 'https://example.org/elsewhere', title: 'Another site', content: 'Dropped.' },
	],
};

/**
 * Answers every request to search.xoxd.ai. The results page is a fixture page. The JSON read gets
 * `widget`, or an HTML answer when `widget` is null, which the form cannot use.
 */
async function captureSearch(page: Page, baseURL: string, widget: unknown = null): Promise<SearchRequest[]> {
	const seen: SearchRequest[] = [];
	await skipHomeIntro(page);
	await installExternalGuard(page, baseURL);
	await page.route('https://search.xoxd.ai/**', async (route) => {
		const request = route.request();
		const headers = await request.allHeaders();
		seen.push({ method: request.method(), url: request.url(), referer: headers.referer });
		if (new URL(request.url()).pathname === WIDGET_PATH && widget !== null) {
			await route.fulfill({
				status: 200,
				contentType: 'application/json',
				headers: { 'access-control-allow-origin': headers.origin ?? '*' },
				body: JSON.stringify(widget),
			});
			return;
		}
		await route.fulfill({
			status: 200,
			contentType: 'text/html',
			headers: { 'access-control-allow-origin': headers.origin ?? '*' },
			body: '<!doctype html><title>Results fixture</title>',
		});
	});
	return seen;
}

const pathOf = (request: SearchRequest) => new URL(request.url).pathname;

/** The JSON reads: each a GET with q alone and no referrer. */
function expectWidgetReads(seen: SearchRequest[], words: string, count: number) {
	const reads = seen.filter((request) => pathOf(request) === WIDGET_PATH);
	expect(reads).toHaveLength(count);
	for (const read of reads) {
		expect(read.method).toBe('GET');
		expect([...new URL(read.url).searchParams.entries()]).toEqual([['q', words]]);
		expect(read.referer).toBeUndefined();
	}
}

/** One GET to /search with exactly q and engines. The referrer is absent or the bare site address, never a page. */
function expectOneSearch(seen: SearchRequest[], words: string, origin: string) {
	const plain = seen.filter((request) => pathOf(request) !== WIDGET_PATH);
	expect(plain).toHaveLength(1);
	const url = new URL(plain[0].url);
	expect(plain[0].method).toBe('GET');
	expect(`${url.origin}${url.pathname}`).toBe('https://search.xoxd.ai/search');
	expect([...url.searchParams.entries()].sort()).toEqual([
		['engines', 'gftb'],
		['q', words],
	]);
	expect(url.hash).toBe('');
	// Chromium does not apply rel="noreferrer" to a form, so its default policy
	// sends the site's origin alone. No path, query or fragment may ride along.
	if (plain[0].referer !== undefined) expect(plain[0].referer).toBe(`${new URL(origin).origin}/`);
}

test('every page has one site search in the footer, and asks search.xoxd.ai for nothing', async ({ page, baseURL }) => {
	const seen = await captureSearch(page, baseURL ?? '');
	for (const path of [
		'/',
		'/join/',
		'/contact/',
		'/log/',
		'/legal/',
		'/privacy/',
		'/refund-policy/',
		'/tools/',
		'/nope',
	]) {
		await page.goto(path);
		await page.waitForLoadState('networkidle');
		await expect(page.locator('.site-search'), path).toHaveCount(1);
		const form = page.locator('.site-footer .site-search');
		await expect(form, path).toHaveCount(1);
		await expect(form.locator('label'), path).toHaveText('Search this site');
		// With scripts on the results show here, so the note about search.xoxd.ai is gone.
		// The page for a missing address runs no script, so it keeps the note.
		await expect(form.locator('#site-search-note'), path).toHaveCount(path === '/nope' ? 1 : 0);
		await expect(form.locator('.site-search__results'), path).toHaveCount(0);
		// Typing sends nothing either. Only a submit does.
		await form.locator('#site-search').fill('sewing machine');
	}
	// An empty field is stopped by the browser.
	await page.locator('#site-search').fill('');
	await page.locator('.site-search').getByRole('button', { name: 'Search' }).click();
	await expect(page.locator('#site-search')).toBeFocused();
	expect(seen).toEqual([]);
});

test('the site search lists the results under the box, keeps focus and says how many', async ({ page, baseURL }) => {
	const seen = await captureSearch(page, baseURL ?? '', WIDGET_HITS);
	await page.goto('/contact/');
	await page.waitForLoadState('networkidle');
	await page.locator('#site-search').fill('sewing');
	await page.locator('#site-search').press('Enter');
	const results = page.locator('.site-search__results li');
	await expect(results).toHaveCount(2);
	await expect(results.locator('a')).toHaveText([TOOL.name, 'Join']);
	await expect(results.locator('span').first()).toHaveText('Home Tools and the text of the page');
	expect(await results.locator('a').evaluateAll((links) => links.map((a) => a.getAttribute('href')))).toEqual([
		`/tools/${TOOL.slug}/`,
		'/join/',
	]);
	await expect(page.locator('.site-search__status')).toHaveText('2 results for sewing');
	await expect(page.locator('.site-search__status')).toHaveAttribute('aria-live', 'polite');
	await expect(page.locator('#site-search')).toBeFocused();
	expect(new URL(page.url()).pathname).toBe('/contact/');
	expectWidgetReads(seen, 'sewing', 1);
	expect(seen).toHaveLength(1);
	// A result is a link on this site. Following it clears the list.
	await results.locator('a').first().click();
	await expect(page.locator('h1')).toHaveText(TOOL.name);
	await expect(page.locator('.site-search__results')).toHaveCount(0);
});

for (const [label, widget] of [
	['an index that is not ready', { query: 'refund', ready: false, results: [] }],
	['no result', { query: 'refund', ready: true, results: [] }],
	['an answer that is not JSON', null],
] as const) {
	test(`the site search opens the plain results page on ${label}`, async ({ page, baseURL }) => {
		const seen = await captureSearch(page, baseURL ?? '', widget);
		await page.goto('/contact/');
		await page.waitForLoadState('networkidle');
		await page.locator('#site-search').fill('refund');
		await page.locator('.site-search').getByRole('button', { name: 'Search' }).click();
		await expect(page).toHaveTitle('Results fixture');
		expectWidgetReads(seen, 'refund', 1);
		expectOneSearch(seen, 'refund', baseURL ?? '');
	});
}

test('the site search sends exactly q and engines, in the same tab, and never the page address', async ({
	page,
	baseURL,
}) => {
	const seen = await captureSearch(page, baseURL ?? '');
	await page.goto('/');
	await page.waitForLoadState('networkidle');
	await page.locator('#site-search').fill('sewing & mending');
	await page.locator('.site-search').getByRole('button', { name: 'Search' }).click();
	await expect(page).toHaveTitle('Results fixture');
	expect(page.context().pages()).toHaveLength(1);
	expectWidgetReads(seen, 'sewing & mending', 1);
	expectOneSearch(seen, 'sewing & mending', baseURL ?? '');
});

test('the home page names its two searches apart', async ({ page, baseURL }) => {
	await captureSearch(page, baseURL ?? '');
	await page.goto('/');
	await expect(page.locator('form[role="search"] label')).toHaveText(['Search the tools', 'Search this site']);
	await expect(page.locator('.site-header form')).toHaveCount(0);
});

for (const width of [320, 390, 768, 1280]) {
	test(`the site search fits the footer at ${width}px`, async ({ page, baseURL }) => {
		await captureSearch(page, baseURL ?? '');
		await page.setViewportSize({ width, height: 1200 });
		await page.goto('/contact/');
		await page.waitForLoadState('networkidle');
		const box = await page.evaluate(() => {
			const edge = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
			return {
				left: edge('.site-search').left - edge('.site-footer__inner').left,
				over: edge('.site-search .button').right - edge('.site-footer__inner').right,
				button: edge('.site-search .button').height,
				scroll: document.documentElement.scrollWidth - document.documentElement.clientWidth,
			};
		});
		expect(Math.abs(box.left)).toBeLessThan(1);
		expect(box.over).toBeLessThanOrEqual(0);
		expect(box.button).toBeGreaterThanOrEqual(44);
		expect(box.scroll).toBeLessThanOrEqual(0);
	});
}

test.describe('the site search with scripts off', () => {
	test.use({ javaScriptEnabled: false });

	test('works the same', async ({ page, baseURL }) => {
		const seen = await captureSearch(page, baseURL ?? '');
		await page.goto('/contact/');
		expect(seen).toEqual([]);
		await expect(page.locator('.site-search')).toContainText('Results open on search.xoxd.ai.');
		await page.locator('#site-search').fill('refund');
		await page.locator('#site-search').press('Enter');
		await expect(page).toHaveTitle('Results fixture');
		expectOneSearch(seen, 'refund', baseURL ?? '');
	});
});

// TIN-3814: two outside services, each by its own page title, at its bare home page. They open in
// a new tab with no referrer, and the address carries no query or fragment.
test('the xoxd.ai group links search and the translator by their own names', async ({ page }) => {
	await page.goto('/');
	const group = page.locator('.site-footer nav[aria-label="xoxd.ai"]');
	await expect(group.locator('h2')).toHaveText('xoxd.ai');
	const links = await group.locator('a').evaluateAll((anchors) =>
		anchors.map((a) => ({
			text: Array.from(a.childNodes)
				.filter((node) => node.nodeType === Node.TEXT_NODE)
				.map((node) => node.textContent)
				.join('')
				.trim(),
			href: a.getAttribute('href'),
			rel: a.getAttribute('rel'),
			target: a.getAttribute('target'),
		})),
	);
	expect(links).toEqual([
		{
			text: 'Great Falls Metasearch',
			href: 'https://search.xoxd.ai/',
			rel: 'external noopener noreferrer',
			target: '_blank',
		},
		...(SHOW_TRANSLATOR_LINK
			? [
					{
						text: 'LA voice translator',
						href: 'https://latranslate.xoxd.ai/',
						rel: 'external noopener noreferrer',
						target: '_blank',
					},
				]
			: []),
	]);
});
