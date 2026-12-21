// The public tool pages: one page for each tool the members site lists in
// public, and the /tools/ list of them. The sitemap names every one, so the
// site search finds a tool by its name.
//
// The data is src/lib/generated/tools-manifest.json, which `just
// tools-manifest-build` writes from the members site's public cards feed. It
// holds a tool's slug, public name, use, category and public photo, and its
// public description and what comes with it when the feed carries them. It
// holds no status, no place and no person. A page shows the status only in the
// browser, read fresh from the same feed (src/lib/tools/cards.ts).
import manifest from './generated/tools-manifest.json';
import { TOOL_USES, TOOLS_URL, type ToolCardPhoto, type ToolUse } from './tools/cards';
import { TOOLS_USES } from './tools-copy';

export interface PublicTool {
	slug: string;
	/** The public name, with a number after it when an earlier tool has the same name. */
	name: string;
	use: ToolUse;
	/** The members site's category label, or '' when it has none worth showing. */
	category: string;
	photo: ToolCardPhoto | null;
	/** The public description as paragraphs, or none when the feed carries none. */
	description: readonly string[];
	/** What comes with the tool, or none when the feed carries none. */
	comesWith: readonly string[];
}

/** When the tool list was read from the members site, in UTC. */
export const TOOLS_READ_AT: string = manifest.fetchedAt;

function paragraphs(text: string): string[] {
	return text
		.split('\n\n')
		.map((paragraph) => paragraph.trim())
		.filter((paragraph) => paragraph !== '');
}

// Two tools can share a name: the bus has three circular saws. The second and
// later ones get a number after the name, so no two pages have the same title.
const taken = new Set<string>();

function ownName(name: string): string {
	let own = name;
	for (let nth = 2; taken.has(own.toLowerCase()); nth += 1) own = `${name} (${nth})`;
	taken.add(own.toLowerCase());
	return own;
}

export const publicTools: readonly PublicTool[] = manifest.tools.map((tool) => {
	return {
		slug: tool.slug,
		name: ownName(tool.name),
		use: TOOL_USES.find((known) => known === tool.use) ?? 'more',
		category: tool.category,
		photo: tool.photo,
		description: paragraphs(tool.description),
		comesWith: tool.comesWith,
	};
});

export function publicTool(slug: string): PublicTool | undefined {
	return publicTools.find((tool) => tool.slug === slug);
}

/** This site's page for a tool. */
export function toolPath(slug: string): string {
	return `/tools/${slug}/`;
}

/** The members site's words for a use, or '' for a use it has no words for here. */
export function useLabel(use: ToolUse): string {
	return TOOLS_USES.find((known) => known.key === use)?.label ?? '';
}

/** The short line under a tool's name: its use and its category. */
export function toolKind(tool: PublicTool): string {
	return [useLabel(tool.use), tool.category].filter((part) => part !== '').join(' · ');
}

/** The words of the tool pages. */
export const TOOL_PAGES = {
	listName: 'Tools',
	listHeading: 'Tools to borrow',
	listLead: 'Members borrow a tool for seven days.',
	listDescription:
		'Every tool members can borrow from the Great Falls Tool Bus in Lewiston–Auburn, Maine, each with its own page.',
	/** The one button on a tool's page. It opens the tool on the members site. */
	availabilityLabel: 'See if it is available',
	/** Shown in the browser when the members site no longer lists the tool. */
	goneLine: 'The members site no longer lists this tool.',
	membersListLabel: 'Open the list on the members site',
	/** The label over the list of what comes with a tool. */
	comesWithLabel: 'Comes with',
} as const;

const DESCRIPTION_MAX = 200;

/**
 * A tool's own meta description. With a description from the feed: the name
 * and the start of that description. Without one: the name, what the tool is
 * for and where.
 */
export function toolDescription(tool: PublicTool): string {
	if (tool.description.length > 0) {
		const text = tool.description.join(' ');
		const cut = text.length > DESCRIPTION_MAX ? `${text.slice(0, DESCRIPTION_MAX).replace(/\s+\S*$/u, '')}…` : text;
		return `${tool.name}. ${cut}`;
	}
	const kind = toolKind(tool).replace(' · ', ', ');
	return `${tool.name}. A tool members can borrow from the Great Falls Tool Bus in Lewiston–Auburn, Maine.${kind ? ` Listed under ${kind}.` : ''}`;
}

/** The count line of the list page. */
export function toolCountLine(count: number): string {
	return count === 1 ? '1 tool' : `${count} tools`;
}

export { TOOLS_URL };
