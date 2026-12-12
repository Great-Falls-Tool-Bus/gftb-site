// Every public string for the Tools shop front on this site: the links into
// the members Tools pages and the Tools carousel (operator answers on the
// public Tools pages: they live in the members app, opened up).
// Shipped as drafted. The operator edits after (TIN-3814 6fe9e590).
//
// Operator direction of December 12, 2026: "I think there should be tools
// featured / listed like a shop in the carusel, on the home page, throughout.
// it shouldbe really easy / obvious to find, search for and try to borrow
// tools, even as a guest to drive membership". So this site now shows tools:
// the carousel reads public tool cards from the members app in the visitor's
// browser (src/lib/tools/cards.ts). That replaces the earlier rule that this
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

/** The Tools carousel section: its heading, its short body and the one link that always renders. */
export const TOOLS_SECTION = {
	heading: 'Tools to borrow',
	paragraphs: ['Members borrow these tools for their projects and repairs.', 'Anyone can look through them.'],
	linkLabel: 'See every tool',
} as const;

/** The other words of the carousel and of the hero button. */
export const TOOLS_SHOP = {
	/** The main button of the home hero. */
	heroLabel: 'Browse tools',
	searchLabel: 'Search the tools',
	searchButton: 'Search',
	/** The tile for a tool with no photo yet (operator ruling of December 12, 2026). */
	noPhoto: 'No photo yet',
	/** The name of the row of cards, for a screen reader. */
	rowLabel: 'Tools to borrow, in a row',
	earlier: 'Earlier tools',
	later: 'More tools',
} as const;
