// Build-time flag for the public give page (TIN-3818).
//
// vite.config.ts defines __GIVE_PAGE__ from PUBLIC_GIVE_PAGE at build time,
// exactly `1` for on. The default is off: the /give route answers 404 at
// prerender, so no page is written, and nothing links to it. vitest evaluates
// modules without Vite's define step, so the global can be absent; the typeof
// guard keeps that path off.
export const GIVE_PAGE_ENABLED: boolean = typeof __GIVE_PAGE__ === 'undefined' ? false : __GIVE_PAGE__ === true;
