import { error } from '@sveltejs/kit';
import { GIVE_PAGE_ENABLED } from '#lib/give-flag.js';

// The public give page (TIN-3818) is built only when PUBLIC_GIVE_PAGE is
// exactly 1 (src/lib/give-flag.ts). Off, the route answers 404 at prerender,
// so no /give page is written, and nothing links to it.
export const trailingSlash = 'always';

export function load() {
	if (!GIVE_PAGE_ENABLED) error(404, 'Not found');
	return {};
}
