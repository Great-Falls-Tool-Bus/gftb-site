import { error } from '@sveltejs/kit';
import { publicTool, publicTools, toolDescription } from '#lib/public-tools.js';
import type { EntryGenerator, PageLoad } from './$types';

// One prerendered page for each tool in the generated tools manifest.
export const prerender = true;

// The static server serves directory URLs without extension rewriting.
export const trailingSlash = 'always';

export const entries: EntryGenerator = () => publicTools.map((tool) => ({ slug: tool.slug }));

export const load: PageLoad = ({ params }) => {
	const tool = publicTool(params.slug);
	if (!tool) error(404, 'no such tool');
	// The layout reads the page's title and description from here.
	return { slug: tool.slug, title: tool.name, description: toolDescription(tool) };
};
