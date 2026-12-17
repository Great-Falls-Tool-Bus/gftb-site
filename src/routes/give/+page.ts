import { error } from '@sveltejs/kit';

// The public give page is built only when PUBLIC_GIVE_PAGE is exactly 1
// (vite.config.ts defines __GIVE_PAGE__ from it). //:build sets it. The import
// sits behind that build-time constant, so the bundler drops it from a build
// without the flag: no give code and no members give address ship there, the
// route answers 404 at prerender and the footer and sitemap leave /give out.
// scripts/check-give-page-off.mjs reads a build's output for both cases.
const givePage = __GIVE_PAGE__ ? () => import('#lib/components/GivePage.svelte') : null;

export const trailingSlash = 'always';

export async function load() {
	if (!givePage) error(404, 'Not found');
	const { default: GivePage } = await givePage();
	return { GivePage };
}
