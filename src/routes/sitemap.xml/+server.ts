// The sitemap shares the published log manifest with the archive and permalinks.
import { logPageCount, publicLogs } from '#lib/public-logs.js';
import { publicTools, toolPath } from '#lib/public-tools.js';
import type { RequestHandler } from './$types';

const SITE = 'https://greatfallstoolbus.org';

export const prerender = true;

export const GET: RequestHandler = () => {
	// /join was left out while the membership surface was gated (operator
	// rulings 2026-10-03). The operator ruling of 2026-11-14 lists it.
	// Nested pages are directory-shaped (trailingSlash 'always'), so their
	// canonical URLs carry the trailing slash the server redirects to.
	const pages: string[] = ['/', '/log/', '/contact/', '/privacy/', '/refund-policy/', '/legal/', '/join/'];
	// The give page is listed only in a build that has it.
	if (__GIVE_PAGE__) pages.push('/give/');
	for (let n = 2; n <= logPageCount(); n += 1) pages.push(`/log/page/${n}/`);
	for (const entry of publicLogs) pages.push(`/log/${entry.slug}/`);
	// The tool list and one page for each tool, from the generated tools
	// manifest, so the site search finds a tool by its name.
	pages.push('/tools/');
	for (const tool of publicTools) pages.push(toolPath(tool.slug));

	const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map((p) => `  <url><loc>${SITE}${p}</loc></url>`).join('\n')}
</urlset>
`;
	return new Response(xml, {
		headers: {
			'content-type': 'application/xml; charset=utf-8',
		},
	});
};
