// Every public string of the Notices band on the home page (TIN-3944). New
// copy, shipped as drafted under Jess's rule of December 12, 2026: she edits
// after. The notices themselves come from the members app in the browser
// (src/lib/notices/feed.ts).

export const NOTICES_SECTION = {
	heading: 'Notices',
	/** The link under the band to every notice on the members site. */
	linkLabel: 'All notices',
	/** Before the date a notice is about. */
	dateLabel: 'For',
} as const;
