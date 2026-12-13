// Every public string for the Tools shop front on this site: the links into
// the members Tools pages and the Tools window (operator answers on the
// public Tools pages: they live in the members app, opened up).
// Shipped as drafted. The operator edits after (TIN-3814 6fe9e590).
//
// Operator direction of December 12, 2026: "I think there should be tools
// featured / listed like a shop in the carusel, on the home page, throughout.
// it shouldbe really easy / obvious to find, search for and try to borrow
// tools, even as a guest to drive membership". So this site now shows tools:
// the window reads public tool cards from the members app in the visitor's
// browser (src/lib/tools/cards.ts). December 13, 2026, on the sideways row it
// first shipped as: "relying on side scroll for homepage tool view" is "sorta
// amateurish". The row and its two step buttons are gone. That replaces the earlier rule that this
// site shows no tool data. The served HTML still carries none, so a page
// cannot ship a stale tool.
//
// This module holds words only. The members addresses live in
// src/lib/tools/cards.ts and in the markup. The gated-member-app-url leak-scan
// rule passes the public members Tools pages and the application form, and
// still refuses every other members address.
//
// The due-back sentence follows the members app: platform
// src/lib/server/inventory/public-tools.ts dueBackDateSql drops the date once
// the day has passed, and the card then says "On loan" alone (TIN-3814).

/** The header and footer item for the members Tools pages. */
export const TOOLS_LINK_LABEL = 'Tools';

/**
 * The Tools window section: its heading, its short body and the one link that
 * always renders. The body is the members Tools page's own lead line. The
 * link reads `linkLabel` in the served HTML and `seeAllLabel` once the count
 * is known.
 */
export const TOOLS_SECTION = {
	heading: 'Tools to borrow',
	paragraphs: ['Anyone can look.', 'Members borrow a tool for seven days.'],
	linkLabel: 'See all the tools',
} as const;

/** The same link once the members app has said how many tools it lists. */
export function seeAllLabel(count: number): string {
	return `See all ${count} tools`;
}

/**
 * Browse by use (TIN-9181): plain links under the heading into the members
 * Tools page, one for each use that has tools today. The key is the members
 * page's `use` value (platform src/lib/tools/uses.ts) and the label is the
 * members page's own. Add a row when the bus gains a tool of another use.
 */
export const TOOLS_USES = [
	{ key: 'build', label: 'Build and fix' },
	{ key: 'camp', label: 'Camp and hike' },
	{ key: 'cook', label: 'Cook and preserve' },
	{ key: 'sew', label: 'Sew and mend' },
	{ key: 'play', label: 'Play' },
] as const;

/** The other words of the window and of the hero button. */
export const TOOLS_SHOP = {
	/** The main button of the home hero. */
	heroLabel: 'Browse tools',
	searchLabel: 'Search the tools',
	searchButton: 'Search',
	/** The name of the links by use, for a screen reader. */
	usesLabel: 'Browse by what you are doing',
} as const;
