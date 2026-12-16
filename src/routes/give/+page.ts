import { error } from '@sveltejs/kit';

// The public give page is built only when PUBLIC_GIVE_PAGE is exactly 1
// (vite.config.ts defines __GIVE_PAGE__ from it). The import sits behind that
// build-time constant, so the bundler drops it from any other build: no give
// code, no members give address and none of the draft copy ships there. Off,
// the route answers 404 at prerender, so no /give page is written, and nothing
// links to it. scripts/check-give-page-off.mjs checks the off build's output.
const givePage = __GIVE_PAGE__ ? () => import('#lib/components/GivePage.svelte') : null;

export const trailingSlash = 'always';

export async function load() {
	if (!givePage) error(404, 'Not found');
	const { default: GivePage } = await givePage();
	return { GivePage };
}
