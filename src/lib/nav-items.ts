// Single source of truth for navigation, ported from the demo site's
// src/lib/nav-items.ts SSOT pattern (greatfallstoolbus.org@origin/main): the
// header bar and the grouped footer both render from this one array, so the
// two can never drift apart. Icons are deliberately not ported — this
// microsite ships no icon dependency.
//
// Scope note (ADR 0014 §1 / launch-authority-flow): this is the PUBLIC
// microsite. Platform-owned surfaces (/cells*, /cell-sheets*, /keyholders,
// /discuss) live in gftb-platform and are not navigation here. Borrowing a
// tool is the platform's too. This site's /tools/ pages are public pages
// about each tool, built from the platform's public cards (operator decision
// of December 19, 2026: public tool pages).

interface NavItemBase {
	label: string;
	href: string;
	/** Base-relative path patterns that light this item as the active section. */
	match: string[];
}

/**
 * Rendered in the header bar. Since the operator ruling of 2026-08-31 (GitHub
 * in the header) a primary item may leave the site; the header then renders
 * it through ExternalLink, never a bare `<a>`, so rel/target cannot drift
 * (the PR #35 EDIT-2 concern, now enforced at the render site).
 */
interface HeaderNavItem extends NavItemBase {
	primary: true;
	footerGroup?: never;
	external?: boolean;
}

/** Demoted into a footer group instead of the header bar. */
interface FooterNavItem extends NavItemBase {
	primary?: never;
	/** Which footer group this item is demoted into. */
	footerGroup: 'About' | 'Get involved' | 'Site' | 'xoxd.ai';
	/**
	 * Destination leaves the site — the footer renders it through
	 * ExternalLink (rel/target + the [↗] mark) instead of a bare anchor.
	 */
	external?: boolean;
}

export type NavItem = HeaderNavItem | FooterNavItem;

// The LA voice translator link stays out of the footer until a visitor can
// open a room from outside its private network (Jess, December 16, 2026:
// "Hide until it works"). Set this to true to put the link back. The footer
// spec reads it, and the leak scan still allows the address.
export const SHOW_TRANSLATOR_LINK: boolean = false;

// The give page exists only in a build with PUBLIC_GIVE_PAGE=1, which //:build
// sets (TIN-3818). vite.config.ts defines the constant. A plain build, a unit
// test and a browser spec that imports this file see no constant and no link.
const GIVE_PAGE_BUILT: boolean = typeof __GIVE_PAGE__ === 'undefined' ? false : __GIVE_PAGE__ === true;

export const navItems: NavItem[] = [
	{ label: 'Log', href: '/log/', match: ['/log'], primary: true },
	{ label: 'Contact', href: '/contact/', match: ['/contact'], primary: true },
	// Operator ruling 2026-09-19: FAQ in the header, linking to the home
	// FAQ section. The footer's own "Questions" row is retired in the same
	// ruling; the fuller footer sitemap (below) carries FAQ instead.
	{ label: 'FAQ', href: '/#faq', match: [], primary: true },
	// Join is not a nav item: the header Join is a plain link in the layout,
	// marked data-public-join (operator ruling 2026-11-14).
	// Operator ruling 2026-08-31: GitHub in the header. The org page is the
	// target: it lists every public repository of the club.
	{ label: 'GitHub', href: 'https://github.com/Great-Falls-Tool-Bus', match: [], primary: true, external: true },
	// Public HyperKitty archive UI for discuss@ — promoted from the footer to
	// the header by operator ruling 2026-09-01 (the discuss board is a
	// top-level nav item; anyone can read, writing requires membership).
	// Header-only, the GitHub precedent — the footer row moved here rather
	// than duplicating. The href stays the deep link to the discuss@ list
	// overview, NOT the /hyperkitty/ root: the deep link is the
	// Anubis-exempted anonymous read path (TIN-2559), while the root's list
	// index invites discovery of the private list's 403 surface. The PRIVATE
	// keyholders@ archive never gets a public link — see
	// scripts/lib/leak-scan-rules.json's private-list-archive rule.
	{
		// LOW-1 (PR #35 review): home and contact both name this destination
		// "public discussion archive"; "Discussion archive" reads unambiguously
		// alongside them and, per the scope note above, keeps clear of
		// gftb-platform's own /discuss surface — "Discuss archive" read like a
		// third name for a fourth thing.
		label: 'Discussion archive',
		href: 'https://lists.latoolb.us/hyperkitty/list/discuss@latoolb.us/',
		match: [],
		primary: true,
		external: true,
	},
	// Footer navigation: the fuller tinyland.dev-pattern sitemap (operator
	// ruling 2026-09-19). These are separate objects from their header/body
	// counterparts on purpose, since a footer row can carry its own label while
	// still pointing at the same destination, as the "Log archive" row below
	// does. The discuss archive keeps one name, "Discussion archive", in the
	// header and the footer.
	{ label: 'Home', href: '/', match: ['/'], footerGroup: 'About' },
	{ label: 'FAQ', href: '/#faq', match: [], footerGroup: 'About' },
	{ label: 'Notes & Goals', href: '/#goals', match: [], footerGroup: 'About' },
	{ label: 'Log archive', href: '/log/', match: ['/log'], footerGroup: 'About' },
	// The list of tool pages on this site. The header and Members links named
	// Tools open the members Tools pages. This one opens /tools/.
	{ label: 'Tool list', href: '/tools/', match: ['/tools'], footerGroup: 'About' },
	// The footer's Members and Mail and lists columns are static markup in the
	// layout, not entries here: their member-area links must stay exact literal
	// anchors for the gated-member-app-url leak-scan rule (operator ruling
	// 2026-11-14). The discuss archive moved there from Get involved.
	{ label: 'Contact a keyholder', href: '/contact/', match: ['/contact'], footerGroup: 'Get involved' },
	{
		label: 'GitHub',
		href: 'https://github.com/Great-Falls-Tool-Bus',
		match: [],
		footerGroup: 'Get involved',
		external: true,
	},
	...(GIVE_PAGE_BUILT
		? [{ label: 'Give', href: '/give/', match: ['/give'], footerGroup: 'Get involved' as const }]
		: []),
	{ label: 'Privacy', href: '/privacy/', match: ['/privacy'], footerGroup: 'Site' },
	{ label: 'Refund policy', href: '/refund-policy/', match: ['/refund-policy'], footerGroup: 'Site' },
	{ label: 'Legal', href: '/legal/', match: ['/legal'], footerGroup: 'Site' },
	// Same-origin resource, not an outbound destination, so a plain anchor.
	{ label: 'Sitemap', href: '/sitemap.xml', match: [], footerGroup: 'Site' },
	// Public services run by xoxd.ai in Lewiston (Jess, December 16, 2026,
	// TIN-3814 comment 2c94aef3). Each label is the service's own page title.
	// The address is its bare home page: no query, no tracking parameter and
	// nothing about the visitor. ExternalLink sends no referrer.
	{
		label: 'Great Falls Metasearch',
		href: 'https://search.xoxd.ai/',
		match: [],
		footerGroup: 'xoxd.ai',
		external: true,
	},
	...(SHOW_TRANSLATOR_LINK
		? [
				{
					label: 'LA voice translator',
					href: 'https://latranslate.xoxd.ai/',
					match: [],
					footerGroup: 'xoxd.ai' as const,
					external: true,
				},
			]
		: []),
];

/** Header bar items — derived, never hand-duplicated. */
export const primaryNavItems: NavItem[] = navItems.filter((item) => item.primary);

/** Footer-demoted items, grouped in `navItems` order within each group. */
export const footerNavGroups: Array<{ heading: string; items: NavItem[] }> = (
	['About', 'Get involved', 'Site', 'xoxd.ai'] as const
).map((heading) => ({
	heading,
	items: navItems.filter((item) => item.footerGroup === heading),
}));

/**
 * True when `pathname` (base-stripped, "/" for root) is at or under any of
 * `patterns`. Exact for "/", prefix for everything else. (Demo pattern.)
 */
export const isActivePath = (pathname: string, patterns: string[]): boolean => {
	for (const pattern of patterns) {
		if (pattern === '/') {
			if (pathname === '/') return true;
		} else if (pathname === pattern || pathname.startsWith(pattern + '/')) {
			return true;
		}
	}
	return false;
};
