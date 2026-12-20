import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { membershipCopyViolations, sentences } from './membership-copy';
import { TOOLS_LINK_LABEL, TOOLS_SECTION, TOOLS_SHOP, TOOLS_USES, seeAllLabel } from './tools-copy';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (relative: string) => readFileSync(path.join(ROOT, relative), 'utf8');

const allCopy = [
	TOOLS_LINK_LABEL,
	TOOLS_SECTION.heading,
	...TOOLS_SECTION.paragraphs,
	TOOLS_SECTION.linkLabel,
	seeAllLabel(25),
	...Object.values(TOOLS_SHOP),
	...TOOLS_USES.map((use) => use.label),
];

// The Tools shop front (TIN-3814): the links into the members Tools pages and
// the window's words. The tools themselves arrive in the browser.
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

	it('names the live count in the one link', () => {
		expect(seeAllLabel(25)).toBe('See all 25 tools');
		expect(TOOLS_SECTION.linkLabel).toBe('See all the tools');
	});

	// Operator direction of December 13, 2026: no "side scroll for homepage
	// tool view". The row, its two step buttons and their words are gone.
	it('has no sideways row: no step button, no scroll code and no scrolling style', () => {
		const window_ = read('src/lib/components/ToolsWindow.svelte');
		const css = read('src/app.css');
		const shop = css.slice(css.indexOf('/* The Tools shop window'), css.indexOf('\n.grid {'));
		expect(shop.length).toBeGreaterThan(1000);
		expect(Object.keys(TOOLS_SHOP).sort()).toEqual(['heroLabel', 'searchButton', 'searchLabel', 'usesLabel']);
		for (const text of allCopy) expect(text, text).not.toMatch(/\b(?:earlier|more) tools\b|in a row/iu);
		const markup = window_.slice(window_.indexOf('</script>'));
		expect(markup).not.toMatch(/tabindex|role="region"|onscroll|onclick/u);
		// The window's one button is the search box's, in the shared ToolsSearch.
		expect(markup).not.toContain('<button');
		expect(read('src/lib/components/ToolsSearch.svelte').split('<button')).toHaveLength(2);
		expect(window_).not.toMatch(/scrollBy|scrollLeft|scrollWidth|scrollTo|ResizeObserver/u);
		expect(shop).not.toMatch(/overflow(?:-x)?\s*:|scroll-snap|scrollbar|nowrap/u);
		// The window sets its tools on a grid whose room is known before they arrive.
		expect(shop).toContain('grid-auto-rows: minmax(var(--row), auto);');
		expect(shop).toMatch(/\[data-tools-shop='loading'\]\) \.tools-shop__frame \{\s*min-height:/u);
	});

	it('renders through the layout, the home hero and the one shared window', () => {
		const layout = read('src/routes/+layout.svelte');
		const home = read('src/routes/+page.svelte');
		const shopWindowSource = read('src/lib/components/ToolsWindow.svelte');
		const anchor =
			'<a data-public-member="tools" href="https://members.greatfallstoolbus.org/tools">{TOOLS_LINK_LABEL}</a>';
		// One, in the footer Members column. The header's Tools link opens this
		// site's own list of tools.
		expect(layout.split(anchor)).toHaveLength(2);
		expect(layout).toMatch(/<a href="\/tools\/" aria-current=\{[^}]*\}\s*>\{TOOLS_LINK_LABEL\}<\/a\s*>/u);
		expect(layout).not.toContain('members.greatfallstoolbus.org/scan');
		// The hero's main button opens the members Tools page.
		expect(home).toMatch(
			/<a class="button" data-public-member="tools" href="https:\/\/members\.greatfallstoolbus\.org\/tools"\s*>\{TOOLS_SHOP\.heroLabel\}<\/a/u,
		);
		const buttons = home.slice(home.indexOf('<div class="button-row">'), home.indexOf('<aside class="status-card'));
		expect(buttons.indexOf('TOOLS_SHOP.heroLabel')).toBeLessThan(buttons.indexOf('data-public-join="hero"'));
		// The window is one component: the full one directly under the hero on the
		// home page, the smaller one at the foot of /join and /log. No page
		// carries a copy of its markup.
		expect(home).toMatch(/<div class="page-shell">\s*<!--[\s\S]*?-->\s*<ToolsWindow \/>/u);
		for (const [page, tag] of [
			['src/routes/+page.svelte', '<ToolsWindow />'],
			['src/routes/join/+page.svelte', '<ToolsWindow compact />'],
			['src/routes/log/+page.svelte', '<ToolsWindow compact />'],
		]) {
			const source = read(page);
			expect(source.split('<ToolsWindow'), page).toHaveLength(2);
			expect(source.split(tag), page).toHaveLength(2);
			expect(source, page).not.toContain('tools-shop');
		}
		expect(shopWindowSource).toContain('<h2 id="{id}-title">{TOOLS_SECTION.heading}</h2>');
		// The one link to all the tools, with the count once it is known.
		expect(shopWindowSource).toMatch(
			/<a class="button" data-public-member="tools" href=\{TOOLS_URL\}\s*>\{total > 1 \? seeAllLabel\(total\) : TOOLS_SECTION\.linkLabel\}<\/a\s*>/u,
		);
		expect(shopWindowSource.split('data-public-member="tools" href={TOOLS_URL}')).toHaveLength(2);
		// The search box is a plain GET form to the members Tools page. The window
		// and the tool list share the one component.
		const search = read('src/lib/components/ToolsSearch.svelte');
		expect(shopWindowSource).toContain('<ToolsSearch id="{id}-search" />');
		expect(read('src/routes/tools/+page.svelte')).toContain('<ToolsSearch id="tool-list-search" />');
		expect(search).toContain('role="search" method="GET" action="https://members.greatfallstoolbus.org/tools"');
		expect(search).toContain('name="q"');
		expect(search).not.toMatch(/onsubmit|onMount|fetch\(/u);
		// Links by use are plain links in the served HTML, to the members Tools page at that use.
		expect(shopWindowSource).toContain(
			'<li><a data-public-member="tools" href="{TOOLS_URL}?use={use.key}">{use.label}</a></li>',
		);
		for (const use of TOOLS_USES) expect(use.key).toMatch(/^[a-z]+$/u);
		// A tool with no photo is its name on a block, with a drawn mark. No "No photo yet" tile.
		expect(shopWindowSource).toContain('class:tools-shop__card--named={!card.photo}');
		expect(shopWindowSource).not.toMatch(/no-photo|noPhoto/u);
		// A tile names its status only when the tool cannot go out today.
		expect(shopWindowSource).toContain("{#if card.status !== '' && card.status !== 'available'}");
		// Nothing moves by itself: no timer and no animation frame loop.
		expect(shopWindowSource).not.toMatch(/setInterval|setTimeout|requestAnimationFrame|autoplay/u);
	});
});
