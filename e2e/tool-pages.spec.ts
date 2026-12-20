import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { installExternalGuard, routeToolCards } from './support/network';

// The public tool pages: /tools/ lists every tool of the generated tools manifest, and each tool
// has a page of its own with its name in the title and in the one meta description. The sitemap
// names them all, which is how the site search finds a tool. A page serves no status. The browser
// reads it from the members site's public cards. Nothing here reaches a live service.

interface ManifestTool {
	slug: string;
	name: string;
	use: string;
	category: string;
	photo: { src: string; alt: string } | null;
}

const TOOLS = (
	JSON.parse(readFileSync(new URL('../src/lib/generated/tools-manifest.json', import.meta.url), 'utf8')) as {
		tools: ManifestTool[];
	}
).tools;
const FIRST = TOOLS[0];
const MEMBERS_TOOLS = 'https://members.greatfallstoolbus.org/tools';
const BUTTON = 'See if it is available';

test('the sitemap lists the tool list and every tool page', async ({ request }) => {
	const sitemap = await (await request.get('/sitemap.xml')).text();
	expect(sitemap).toContain('<loc>https://greatfallstoolbus.org/tools/</loc>');
	for (const tool of TOOLS) {
		expect(sitemap, tool.slug).toContain(`<loc>https://greatfallstoolbus.org/tools/${tool.slug}/</loc>`);
	}
});

test.describe('with scripts off', () => {
	test.use({ javaScriptEnabled: false });

	test('the tool list links every tool page and keeps the tools search', async ({ page, baseURL }) => {
		await installExternalGuard(page, baseURL ?? '');
		await page.goto('/tools/');
		await expect(page).toHaveTitle('Tools | Great Falls Tool Bus');
		await expect(page.locator('meta[name="description"]')).toHaveCount(1);
		await expect(page.locator('h1')).toHaveText('Tools to borrow');
		const links = page.locator('.tool-list__items a');
		await expect(links).toHaveCount(TOOLS.length);
		expect(await links.evaluateAll((anchors) => anchors.map((a) => a.getAttribute('href')))).toEqual(
			TOOLS.map((tool) => `/tools/${tool.slug}/`),
		);
		const search = page.locator('.tool-list form[role="search"]');
		await expect(search).toHaveAttribute('action', MEMBERS_TOOLS);
		await expect(search.locator('label')).toHaveText('Search the tools');
	});

	test('a tool page names the tool in its title, its one description and its heading', async ({ page, baseURL }) => {
		await installExternalGuard(page, baseURL ?? '');
		for (const tool of [FIRST, TOOLS.find((candidate) => candidate.photo) ?? FIRST]) {
			await page.goto(`/tools/${tool.slug}/`);
			await expect(page, tool.slug).toHaveTitle(`${tool.name} | Great Falls Tool Bus`);
			const description = page.locator('meta[name="description"]');
			await expect(description, tool.slug).toHaveCount(1);
			expect(await description.getAttribute('content'), tool.slug).toContain(`${tool.name}. A tool members can borrow`);
			await expect(page.locator('h1'), tool.slug).toHaveText(tool.name);
			await expect(page.locator('link[rel="canonical"]'), tool.slug).toHaveAttribute(
				'href',
				`https://greatfallstoolbus.org/tools/${tool.slug}`,
			);
			// One button, to the tool on the members site. No status in the served page.
			const actions = page.locator('.tool-page a');
			await expect(actions, tool.slug).toHaveCount(1);
			await expect(actions, tool.slug).toHaveText(BUTTON);
			await expect(actions, tool.slug).toHaveAttribute('href', `${MEMBERS_TOOLS}/${tool.slug}`);
			await expect(page.locator('.tool-page__status'), tool.slug).toHaveText('');
			await expect(page.locator('.tool-page'), tool.slug).not.toContainText(/available today|on loan|lives/iu);
			if (tool.photo) {
				await expect(page.locator('.tool-page__photo'), tool.slug).toHaveAttribute('src', tool.photo.src);
				await expect(page.locator('.tool-page__photo'), tool.slug).toHaveAttribute('alt', tool.photo.alt);
			} else {
				await expect(page.locator('.tool-page img'), tool.slug).toHaveCount(0);
			}
		}
	});
});

test('a tool page shows the status the members site gives today', async ({ page, baseURL }) => {
	await installExternalGuard(page, baseURL ?? '');
	await routeToolCards(page, {
		tools: [
			{
				slug: FIRST.slug,
				name: FIRST.name,
				use: 'build',
				availability: { status: 'on_loan', text: 'On loan' },
				photo: null,
			},
		],
	});
	await page.goto(`/tools/${FIRST.slug}/`);
	await expect(page.locator('.tool-page__status')).toHaveText('On loan');
});

test('a tool page says so when the members site no longer lists the tool', async ({ page, baseURL }) => {
	await installExternalGuard(page, baseURL ?? '');
	await routeToolCards(page, {
		tools: [{ slug: 'some-other-tool', name: 'Some other tool', use: 'build', availability: null, photo: null }],
	});
	await page.goto(`/tools/${FIRST.slug}/`);
	await expect(page.locator('.tool-page__status')).toHaveText('The members site no longer lists this tool.');
});

test('a tool page shows no status when the members site does not answer', async ({ page, baseURL }) => {
	await installExternalGuard(page, baseURL ?? '');
	await routeToolCards(page, null);
	await page.goto(`/tools/${FIRST.slug}/`);
	await page.waitForLoadState('networkidle');
	await expect(page.locator('.tool-page__status')).toHaveText('');
});

for (const width of [320, 390, 1280]) {
	test(`the tool list and a tool page do not scroll sideways at ${width}px`, async ({ page, baseURL }) => {
		await installExternalGuard(page, baseURL ?? '');
		await page.setViewportSize({ width, height: 900 });
		for (const path of ['/tools/', `/tools/${(TOOLS.find((tool) => tool.photo) ?? FIRST).slug}/`]) {
			await page.goto(path);
			await page.waitForLoadState('networkidle');
			const over = await page.evaluate(
				() => document.documentElement.scrollWidth - document.documentElement.clientWidth,
			);
			expect(over, path).toBeLessThanOrEqual(0);
			const button = await page.locator('main .button').last().boundingBox();
			expect(button?.height ?? 0, path).toBeGreaterThanOrEqual(44);
		}
	});
}
