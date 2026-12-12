// Every new public string for the links into the members Tools pages (operator
// answers on the public Tools pages: they live in the members app, opened up).
// Shipped as drafted. The operator edits after (TIN-3814 6fe9e590).
//
// This module holds words only. The members address stays a literal in the
// markup of src/routes/+layout.svelte and src/routes/+page.svelte, because the
// gated-member-app-url leak-scan rule passes a members URL only on an anchor
// whose data-public-member mark comes before its exact href. A URL constant here
// would reach the client bundle as a bare string and fail that rule.
//
// The members pages carry the tool data: names, photos, status and where each
// tool lives. This site shows none of it, so nothing here can go stale.
//
// The due-back sentence follows the members app: platform
// src/lib/server/inventory/public-tools.ts dueBackDateSql drops the date once
// the day has passed, and the page then says "On loan" alone (TIN-3814).

/** The header and footer item for the members Tools pages. */
export const TOOLS_LINK_LABEL = 'Tools';

/** The home section that sends visitors to the members Tools pages. */
export const TOOLS_SECTION = {
	heading: 'Tools to borrow',
	paragraphs: [
		'Members borrow tools from the Tool Bus for their projects and repairs.',
		'Anyone can search them and see a photo of each tool and where it lives, since not every tool lives on the bus.',
		'When a tool is out on loan, its page shows the day it is due back, until that day passes.',
	],
	linkLabel: 'Browse the tools',
} as const;
