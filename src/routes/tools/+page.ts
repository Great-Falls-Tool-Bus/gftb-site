import { TOOL_PAGES } from '#lib/public-tools.js';
import type { PageLoad } from './$types';

// Prerender an index.html file so the static server can serve the directory URL.
export const trailingSlash = 'always';

// The layout reads the page's own description from here.
export const load: PageLoad = () => ({ description: TOOL_PAGES.listDescription });
