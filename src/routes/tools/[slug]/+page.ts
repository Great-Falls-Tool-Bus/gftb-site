import { error } from '@sveltejs/kit';
import { publicTools } from '#lib/public-tools.js';
import type { EntryGenerator, PageLoad } from './$types';

// One prerendered page for each tool in the generated tools manifest.
export const prerender = true;

// The static server serves directory URLs without extension rewriting.
export const trailingSlash = 'always';

export const entries: EntryGenerator = () => publicTools.map((tool) => ({ slug: tool.slug }));

export const load: PageLoad = ({ params }) => {
	if (!publicTools.some((tool) => tool.slug === params.slug)) error(404, 'no such tool');
	return { slug: params.slug };
};
