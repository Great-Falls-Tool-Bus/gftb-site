import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { membershipCopyViolations, sentences } from './membership-copy';
import { TOOLS_LINK_LABEL, TOOLS_SECTION, TOOLS_SHOP, TOOLS_USES } from './tools-copy';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (relative: string) => readFileSync(path.join(ROOT, relative), 'utf8');

const allCopy = [
	TOOLS_LINK_LABEL,
	TOOLS_SECTION.heading,
	...TOOLS_SECTION.paragraphs,
	TOOLS_SECTION.linkLabel,
	...Object.values(TOOLS_SHOP),
	...TOOLS_USES.map((use) => use.label),
];

// The Tools shop front (TIN-3814): the links into the members Tools pages and
// the carousel's words. The tools themselves arrive in the browser.
describe('tools copy', () => {
	it('holds a label, a heading, a short body and one link, and nothing else', () => {
		expect(Object.keys(TOOLS_SECTION).sort()).toEqual(['heading', 'linkLabel', 'paragraphs']);
		for (const text of allCopy) expect(text.trim().length, text).toBeGreaterThan(0);
		// A heading, two or three sentences and one strong link.
		const body = sentences(TOOLS_SECTION.paragraphs.join(' '));
		expect(body.length).toBeGreaterThanOrEqual(2);
		expect(body.length).toBeLessThanOrEqual(3);
	});

	it('keeps the house copy rules', () => {
		for (const text of allCopy) {
			expect(text, text).not.toContain('\u2014');
			expect(text, text).not.toContain(';');
			// The bus is permanently parked (e2e/acceptance-copy-deslop.spec.ts).
			expect(text, text).not.toMatch(/\b(?:mobile|motion|moving|circulating|rolling)\b|on its way/iu);
			// The inventory vocabulary the members app bans, and the pickup list words.
			expect(text, text).not.toMatch(/\b(?:catalog\w*|enrol\w*|ingest\w*|steward\w*|cart|reserv\w*)\b/iu);
			// No address on the main site, members or otherwise.
			expect(text, text).not.toMatch(/https?:|greatfallstoolbus|\.org\b/iu);
		}
		expect(membershipCopyViolations(allCopy.join(' '))).toEqual([]);
	});

	it('uses no money word, since a members loan is not a sale', () => {
		for (const text of allCopy)
			expect(text, text).not.toMatch(/\$|\b(?:free|price|fee|fine|charge|penalty|owe|buy)\b/iu);
	});

	it('renders through the layout, the home hero and the one shared carousel', () => {
		const layout = read('src/routes/+layout.svelte');
		const home = read('src/routes/+page.svelte');
		const carousel = read('src/lib/components/ToolsCarousel.svelte');
		const anchor =
			'<a data-public-member="tools" href="https://members.greatfallstoolbus.org/tools">{TOOLS_LINK_LABEL}</a>';
		// One in the header nav, one in the footer Members column.
		expect(layout.split(anchor)).toHaveLength(3);
		expect(layout).not.toContain('members.greatfallstoolbus.org/scan');
		// The hero's main button opens the members Tools page.
		expect(home).toMatch(
			/<a class="button" data-public-member="tools" href="https:\/\/members\.greatfallstoolbus\.org\/tools"\s*>\{TOOLS_SHOP\.heroLabel\}<\/a/u,
		);
		const buttons = home.slice(home.indexOf('<div class="button-row">'), home.indexOf('<aside class="status-card'));
		expect(buttons.indexOf('TOOLS_SHOP.heroLabel')).toBeLessThan(buttons.indexOf('data-public-join="hero"'));
		// The carousel is one component, directly under the hero on the home page
		// and at the foot of /join and /log. No page carries a copy of its markup.
		expect(home).toMatch(/<div class="page-shell">\s*<!--[\s\S]*?-->\s*<ToolsCarousel \/>/u);
		for (const page of ['src/routes/+page.svelte', 'src/routes/join/+page.svelte', 'src/routes/log/+page.svelte']) {
			const source = read(page);
			expect(source.split('<ToolsCarousel />'), page).toHaveLength(2);
			expect(source, page).not.toContain('tools-shop');
		}
		expect(carousel).toContain('<h2 id="{id}-title">{TOOLS_SECTION.heading}</h2>');
		expect(carousel).toMatch(
			/<a class="button button--secondary" data-public-member="tools" href=\{TOOLS_URL\}>\{TOOLS_SECTION\.linkLabel\}<\/a/u,
		);
		// The search box is a plain GET form to the members Tools page.
		expect(carousel).toContain('role="search" method="GET" action="https://members.greatfallstoolbus.org/tools"');
		expect(carousel).toContain('name="q"');
		// Links by use are plain links in the served HTML, to the members Tools page at that use.
		expect(carousel).toContain(
			'<li><a data-public-member="tools" href="{TOOLS_URL}?use={use.key}">{use.label}</a></li>',
		);
		for (const use of TOOLS_USES) expect(use.key).toMatch(/^[a-z]+$/u);
		// A tool with no photo is its name on a block, with a drawn mark. No "No photo yet" tile.
		expect(carousel).toContain('class:tools-shop__card--named={!card.photo}');
		expect(carousel).not.toMatch(/no-photo|noPhoto/u);
		// A tile names its status only when the tool cannot go out today.
		expect(carousel).toContain("{#if card.status !== '' && card.status !== 'available'}");
		// Nothing moves by itself: no timer and no animation frame loop.
		expect(carousel).not.toMatch(/setInterval|setTimeout|requestAnimationFrame|autoplay/u);
	});
});
