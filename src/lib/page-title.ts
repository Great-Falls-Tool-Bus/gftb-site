import { publicLogs } from './public-logs';
import { TOOL_PAGES, publicTool, toolDescription } from './public-tools';

// Each public page's own document title, "Page name | Great Falls Tool Bus"
// (operator approval 2026-11-14). Tabs, history and screen readers then tell
// pages apart. The home page keeps the bare site name. The error surfaces
// keep their own title in the layout.

export const SITE_NAME = 'Great Falls Tool Bus';

/** Page names by path, without the trailing slash the static output adds. */
const PAGE_NAMES: Readonly<Record<string, string>> = {
	'/log': 'Public log',
	'/contact': 'Contact',
	'/give': 'Give',
	'/join': 'Join',
	'/legal': 'Legal',
	'/privacy': 'Privacy',
	'/refund-policy': 'Contribution refunds',
	'/tools': TOOL_PAGES.listName,
};

function pageName(path: string): string | null {
	const named = PAGE_NAMES[path];
	if (named) return named;
	const archive = /^\/log\/page\/(\d+)$/u.exec(path);
	if (archive) return `Public log, page ${archive[1]}`;
	const entry = /^\/log\/([^/]+)$/u.exec(path);
	if (entry) return publicLogs.find((log) => log.slug === entry[1])?.metadata.title ?? null;
	const tool = toolAt(path);
	if (tool) return tool.name;
	return null;
}

function toolAt(path: string) {
	const match = /^\/tools\/([^/]+)$/u.exec(path);
	return match ? publicTool(match[1]) : undefined;
}

/** The document title for a path. Unknown paths get the bare site name. */
export function pageTitle(pathname: string): string {
	const path = pathname.replace(/\/+$/u, '') || '/';
	if (path === '/') return SITE_NAME;
	const name = pageName(path);
	return name ? `${name} | ${SITE_NAME}` : SITE_NAME;
}

/**
 * A page's own meta description, or null for a page that keeps the site's.
 * Each tool page and the tool list have one, so a search for a tool's name
 * finds its page.
 */
export function pageDescription(pathname: string): string | null {
	const path = pathname.replace(/\/+$/u, '') || '/';
	if (path === '/tools') return TOOL_PAGES.listDescription;
	const tool = toolAt(path);
	return tool ? toolDescription(tool) : null;
}
