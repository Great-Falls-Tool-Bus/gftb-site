<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { page } from '$app/state';
	import { TinyVectors } from '@tummycrypt/tinyvectors';
	import { setDeviceTilt } from '#lib/motion/device-tilt.svelte.js';
	import SEOHead from '#lib/components/SEOHead.svelte';
	import ExternalLink from '#lib/components/ExternalLink.svelte';
	import SiteSearch from '#lib/components/SiteSearch.svelte';
	import ThemeSwitcher from '#lib/components/ThemeSwitcher.svelte';
	import ContributeMenu from '#lib/components/ContributeMenu.svelte';
	import { buildShaShort } from '#lib/build-info.js';
	import { footerNavGroups, isActivePath, primaryNavItems } from '#lib/nav-items.js';
	import TailnetPrompt from '#lib/components/TailnetPrompt.svelte';
	import { gatedSurface } from '#lib/gated/surface.svelte.js';
	import { namedTitle, pageTitle } from '#lib/page-title.js';
	import { TOOLS_LINK_LABEL } from '#lib/tools-copy.js';
	import BusMark from '#lib/components/BusMark.svelte';
	import ToolBusMark from '#lib/components/ToolBusMark.svelte';
	import { theme } from '#lib/theme.svelte.js';
	import { createDeviceMotionHandshake, type DeviceMotionTarget } from '#lib/device-motion-permission.js';
	import sourceMap from '#lib/generated/source-map.json';
	import { SUBSCRIBE_CAPTURE_ENABLED } from '#lib/subscribe-capture-flag.js';
	import { loadSubscribeCapture } from '#lib/subscribe-capture-load.js';
	import '../app.css';

	let { children } = $props();

	// TinyVectors mounts on browser idle, not during hydration. Mounting the
	// blob layer inside the first hydration pass measurably delayed the
	// page's progressive enhancements (the goals rotator's `enhanced` flip,
	// the contact widget's onload challenge fetch) enough that the acceptance
	// suite's post-domcontentloaded samples caught the page mid-enhancement.
	// The blobs are pure decoration with no focusables and no network
	// traffic, so deferring them to idle restores the pre-blob enhancement
	// timeline while changing nothing the visitor can interact with.
	let brandVectorsReady = $state(false);
	/** Longest the brand layer waits for an idle period before mounting anyway. */
	const BRAND_VECTORS_IDLE_TIMEOUT_MS = 1500;
	let tinyVectorsRef = $state<DeviceMotionTarget>();
	// The list-signup capture modal (rehearsal only). Behind the build-time
	// PUBLIC_SUBSCRIBE_CAPTURE flag: an off build never imports the component
	// (the dynamic import sits inside the dead branch), and an on build loads
	// it on browser idle, after the brand layer, so the first-load intro and
	// every progressive enhancement keep their timeline. The component itself
	// never arms while the intro is live; see SubscribeCapture.svelte.
	// Typed from the loader: under svelte-check --tsgo a `#lib/*.svelte` type
	// import resolves to the ambient `*.svelte` declaration (patches/README.md).
	let SubscribeCapture = $state<Awaited<ReturnType<typeof loadSubscribeCapture>>>();
	const SUBSCRIBE_CAPTURE_IDLE_TIMEOUT_MS = 4000;
	let motionHandshake = $state<ReturnType<typeof createDeviceMotionHandshake>>();

	// The component binds after the idle callback, potentially long after
	// onMount. Track that binding rather than sampling an absent ref once.
	$effect(() => {
		const handshake = motionHandshake;
		const target = tinyVectorsRef;
		untrack(() => handshake?.setTarget(target));
	});

	onMount(() => {
		// First-gesture phone-motion handshake (operator ruling 2026-09-09): no control is rendered. Browsers that gate the sensor
		// behind a gesture (iOS Safari) borrow the visitor's first neutral tap
		// inside main; taps on links, buttons and fields are never borrowed,
		// the contact page never prompts, reduced motion never arms, and
		// desktop/Android never need it (the package self-starts there). The
		// state is published on <html data-motion-handshake> for the e2e.
		const main = document.getElementById('main-content');
		const handshake = createDeviceMotionHandshake(
			window.matchMedia('(prefers-reduced-motion: reduce)'),
			main ?? document,
			{
				root: main,
				eligible: () => !window.location.pathname.startsWith('/contact'),
				publish: (state) => {
					if (state === 'idle') delete document.documentElement.dataset.motionHandshake;
					else document.documentElement.dataset.motionHandshake = state;
				},
			},
		);
		motionHandshake = handshake;
		return () => handshake.destroy();
	});

	if (SUBSCRIBE_CAPTURE_ENABLED) {
		// The whole registration sits inside the constant branch so an off
		// build tree-shakes the dynamic import away with it.
		onMount(() => {
			let cancelled = false;
			const load = () => {
				void loadSubscribeCapture().then((component) => {
					if (!cancelled) SubscribeCapture = component;
				});
			};
			if (typeof window.requestIdleCallback === 'function') {
				const idleHandle = window.requestIdleCallback(load, { timeout: SUBSCRIBE_CAPTURE_IDLE_TIMEOUT_MS });
				return () => {
					cancelled = true;
					window.cancelIdleCallback(idleHandle);
				};
			}
			const timeoutHandle = setTimeout(load, 0);
			return () => {
				cancelled = true;
				clearTimeout(timeoutHandle);
			};
		});
	}

	onMount(() => {
		// Hydrate the theme store from localStorage so the mode switch
		// reflects the persisted choice on reload (the app.html FOUC script
		// sets the DOM attributes pre-paint, but the reactive store still
		// needs to catch up, otherwise the switch reads its default state
		// after a refresh).
		theme.init();

		// Cancel the reveal fail-open timer (see src/app.html): hydration
		// succeeded, so `use:reveal` will run and no forced un-hide is needed.
		const w = window as unknown as { __gftbRevealFailsafe?: ReturnType<typeof setTimeout> };
		if (w.__gftbRevealFailsafe) clearTimeout(w.__gftbRevealFailsafe);

		// Idle deferral for the brand-vectors layer (see the state's comment).
		// Safari still ships no requestIdleCallback, so fall back to a macrotask.
		// The timeout bounds the wait: a page whose animation frames leave no
		// idle period (the GPU scene on a software renderer) still mounts the
		// layer within the budget instead of never.
		if (typeof window.requestIdleCallback === 'function') {
			const idleHandle = window.requestIdleCallback(
				() => {
					brandVectorsReady = true;
				},
				{ timeout: BRAND_VECTORS_IDLE_TIMEOUT_MS },
			);
			return () => window.cancelIdleCallback(idleHandle);
		}
		const timeoutHandle = setTimeout(() => {
			brandVectorsReady = true;
		}, 0);
		return () => clearTimeout(timeoutHandle);
	});

	// Header + footer structure is the demo site's +layout.svelte shape
	// (greatfallstoolbus.org@origin/main): nav renders from the
	// #lib/nav-items SSOT, and the footer is the intro-weighted five-group
	// grid (intro / About / Get involved / Site / Meta), extended by the
	// operator's 2026-09-19 fuller footer sitemap ruling. The old apex #103
	// cell-nesting lesson holds: every line of the intro column — location,
	// provenance, licensing — lives INSIDE the one intro cell, never as a
	// direct child of the footer grid. e2e/footer.spec.ts asserts the
	// computed track count.
	//
	// TODO(jess): footer wording — the rendered strings below are yours to
	// final-word: the intro/location line (the exact line the site already
	// shipped) and the provenance string. Nothing new was worded here.

	const siteUrl = 'https://greatfallstoolbus.org';
	// TODO(jess): document title. The tagline "— tools, skills, and shared
	// work" was stripped (salvaged from restoration PR-5: em-dash AI-tell +
	// triad); the interim title is the bare project name. Every other page
	// adds its own name in front (src/lib/page-title.ts).
	// TODO(jess): site description. "mobile" was stripped (the bus is
	// permanently parked; salvaged from restoration PR-5). SEOHead writes the
	// one <meta name="description"> of every page from it, and the JSON-LD
	// below reuses this constant. src/app.html carries no second copy, so a
	// tool page has its own description and no other.
	// e2e/acceptance-copy-deslop.spec.ts pins both.
	const description = 'A community-run tool library taking shape in Lewiston–Auburn, Maine.';
	const repoUrl = sourceMap.repoUrl;
	const jsonLd = {
		'@context': 'https://schema.org',
		'@type': 'Organization',
		name: 'Great Falls Tool Bus',
		url: siteUrl,
		description,
		areaServed: 'Lewiston–Auburn, Maine',
	};

	// Both error surfaces pass through this layout: the prerendered /404 route,
	// whose bytes Caddy serves for any missing path, and +error.svelte for a
	// client-router failure. SEOHead is rendered here for every route, so this is
	// the only place the head can be decided once — setting <title> or robots in
	// the error components as well produced two conflicting elements per
	// document, and the layout's copy, not the error page's, is the one that won.
	//
	// The prerendered route renders with status 200 (it is a successful
	// prerender of /404), so the path is what identifies it, not the status.
	const isErrorSurface = $derived(page.url.pathname === '/404' || page.status >= 400);
	// The "·" separator replaces an em-dash (salvaged from restoration PR-5;
	// "·" is the separator the site already uses in the footer).
	// A tool page and the tool list name and describe themselves, through their
	// own load. Every other page keeps the site's description.
	const ownTitle = $derived(typeof page.data.title === 'string' ? page.data.title : '');
	const ownDescription = $derived(typeof page.data.description === 'string' ? page.data.description : '');
	const headTitle = $derived(
		isErrorSurface
			? 'Page not found · Great Falls Tool Bus'
			: ownTitle
				? namedTitle(ownTitle)
				: pageTitle(page.url.pathname),
	);
	const headDescription = $derived(
		isErrorSurface
			? 'This address is not part of the Great Falls Tool Bus site.'
			: ownDescription || description,
	);

	const currentPath = $derived(page.url.pathname || '/');
</script>

<SEOHead
	title={headTitle}
	description={headDescription}
	siteName="Great Falls Tool Bus"
	origin={siteUrl}
	noindex={isErrorSurface}
	canonical={isErrorSurface ? null : undefined}
	jsonLd={isErrorSurface ? null : jsonLd}
	image={`${siteUrl}/og/toolbus-1200x630.png`}
	imageAlt="The Great Falls Tool Bus mark: a purple bus drawn as a toolbox with a mustard lid"
/>

<!-- App shell (operator diagnosis 2026-08-20: /log footer cascade fix). The
     v5 Skeleton layout pattern demo fa5552c +layout.svelte:77/:206 ships —
     min-h-screen flex column, main takes the remaining space — so the
     footer sits at the viewport base on any page shorter than the
     viewport. One shell for every route through this layout (incl. /log,
     /contact, and the prerendered /404), so there is no per-page footer
     hack. -->
<div class="app-shell">
	<!-- TinyVectors warm Tinyland background — the same brand-blob layer the
	     members site ships in its own +layout.svelte, restored to the apex at
	     the tinyvectors 0.3.7 idle-drift floor. Gated on brandVectorsReady
	     (browser idle, see the script comment) rather than `browser`: the
	     component drives window/navigator APIs and Svelte effects that crash
	     under SSR anyway, and every apex route prerenders. Fixed
	     full-viewport, below content (.brand-vectors-bg in app.css), low
	     opacity, behind the hero's own isolated backdrop stack. v0.3.7 makes
	     idle drift/bounce the desktop default and honors
	     prefers-reduced-motion internally, so this call site adds NO motion
	     logic — config only. Pointer physics is OFF: in the package the
	     pointer field is a cursor attractor that also steers the scroll
	     physics toward the cursor, which pooled the blobs under a resting
	     mouse; with it off the scroll effect pulls toward the field centre
	     instead, the way the operator's blog runs (a centre attraction, not
	     a sweep). Browsers that gate the sensor behind a gesture get the
	     silent first-tap handshake wired in onMount above. -->
	{#if brandVectorsReady}
		<div class="brand-vectors-bg" aria-hidden="true" data-testid="brand-vectors-bg">
			<TinyVectors
				bind:this={tinyVectorsRef}
				theme="custom"
				colors={['#cb6738', '#d99d6a', '#a14a52', '#6b4f3a', '#3d6b8c']}
				opacity={0.15}
				blobCount={5}
				enableScrollPhysics={true}
				enableDeviceMotion={true}
				enablePointerPhysics={false}
				onDeviceMotion={setDeviceTilt}
			/>
		</div>
	{/if}
	<a class="skip-link" href="#main-content">Skip to content</a>

	<header class="site-header">
		<div class="site-header__inner">
			<a class="brand" href="/" aria-label="Great Falls Tool Bus home">
				<!-- The toolbox-bus glyph (operator ruling 2026-09-19); the anchor's
				     aria-label carries the name, so the mark is decorative. -->
				<ToolBusMark variant="glyph" class="brand__mark" />
				<!-- D12 residual: the wordmark carries the uppercase tracked
				     Fraunces .font-display lockup (apex +layout.svelte:107-114,
				     Wordmark.svelte). -->
				<span class="font-display">Great Falls Tool Bus</span>
			</a>
			<nav class="site-nav" aria-label="Main navigation">
				{#each primaryNavItems as item (item.href)}
					{#if item.external}
						<ExternalLink href={item.href}>{item.label}</ExternalLink>
					{:else}
						<a href={item.href} aria-current={isActivePath(currentPath, item.match) ? 'page' : undefined}
							>{item.label}</a
						>
					{/if}
				{/each}
				<!-- Join and Sign in are plain links in the served HTML (operator
				     rulings 2026-11-14, which narrow the 2026-10-04 gated-surface
				     ruling). data-public-join and data-public-member mark the
				     sanctioned anchors that the gated-join-link and
				     gated-member-app-url leak-scan rules let through. Keep each mark
				     before its href, and the members URLs exact. The manifest's
				     header-join item is no longer rendered. Tools sits with them, a
				     plain link to this site's own list of tools (operator answer of
				     December 20, 2026: "Header link to the list"). The footer's
				     Members column still opens the members Tools pages. -->
				<a href="/tools/" aria-current={isActivePath(currentPath, ['/tools']) ? 'page' : undefined}
					>{TOOLS_LINK_LABEL}</a
				>
				<a
					data-public-join="header"
					href="/join/"
					aria-current={isActivePath(currentPath, ['/join']) ? 'page' : undefined}>Join</a
				>
				<a data-public-member="sign-in" href="https://members.greatfallstoolbus.org/login">Sign in</a>
				<!-- D01 placement: the mode switch rides the third header column
				     beside the anchors — the demo's AppBar.Trail position. -->
				<ThemeSwitcher />
			</nav>
		</div>
	</header>

	<main id="main-content" class="site-main" tabindex="-1">
		{@render children?.()}
	</main>

	<footer class="site-footer">
		<!-- Above the footer grid, so the grid keeps one child per track. -->
		<SiteSearch />
		<div class="site-footer__inner">
			<div class="site-footer__intro">
				<BusMark class="site-footer__mark" />
				<p>Great Falls Tool Bus · Lewiston–Auburn, Maine</p>
				<!-- Build provenance (D10, demo #140 fe32de1): the short sha only.
				     Degrade-to-nothing on
				     local/unstamped builds is already the build-info contract.
				     DELIBERATELY NO ANCHOR (review B1): this repository is public
				     now, but the leak-scan internal-tracker-reference rule still bans
				     the repo's pull/issues/commit path segments in the artifact by
				     name (docs/operating-rules.md sanctions exactly one repository pointer, the
				     SourceLink affordance) — no sha length escapes a path-segment
				     ban, and a stamped `just build` fails on the href. The
				     leak-scan-stamped gate and src/lib/leak-scan.test.ts pin this;
				     the link half of D10 is a recorded residual behind an operator
				     ruling that would widen the sanctioned exception. -->
				{#if buildShaShort}
					<p class="site-footer__provenance">
						built from <code>{buildShaShort}</code>
					</p>
				{/if}
				<p class="site-footer__licensing">
					Content <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>
				</p>
				<!-- Logo designer credit (board instruction 2026-09-20), in the
				     designer's requested form. Its own element with a closing tag:
				     the leak-scan private-personal-name rule reads an initial
				     followed by a capitalised word as a name, even across a
				     newline, so the credit never runs into the next line's text. -->
				<p class="site-footer__credit muted">Logo by Chris H.</p>
			</div>
			<!-- The members area's own footer links, on the main site (operator
			     ruling 2026-11-14): the member-facing pages only, never the role
			     pages. Each members URL is exact and carries its data-public-member
			     mark before the href, which is what the gated-member-app-url
			     leak-scan rule lets through. A signed-out visitor who follows
			     Membership, Contribution or Mailbox name is sent to sign in by the
			     members area. Tools opens the members Tools pages, which need no
			     sign in. -->
			<nav class="site-footer__group" aria-label="Members">
				<h2>Members</h2>
				<ul>
					<li><a data-public-member="sign-in" href="https://members.greatfallstoolbus.org/login">Sign in</a></li>
					<li><a data-public-join="footer" href="/join/">Join</a></li>
					<li>
						<a data-public-member="membership" href="https://members.greatfallstoolbus.org/membership">Membership</a>
					</li>
					<li>
						<a data-public-member="tools" href="https://members.greatfallstoolbus.org/tools">{TOOLS_LINK_LABEL}</a>
					</li>
					<li>
						<a data-public-member="contribution" href="https://members.greatfallstoolbus.org/contribution"
							>Contribution</a
						>
					</li>
				</ul>
			</nav>
			<!-- Mail and lists says only what is live: the public discuss archive,
			     and the members area page where a member chooses a mailbox name.
			     No setup guide and no server name: mailboxes are not open yet. -->
			<nav class="site-footer__group" aria-label="Mail and lists">
				<h2>Mail and lists</h2>
				<ul>
					<li>
						<ExternalLink href="https://lists.latoolb.us/hyperkitty/list/discuss@latoolb.us/"
							>Discussion archive</ExternalLink
						>
					</li>
					<li>
						<a data-public-member="mailbox" href="https://members.greatfallstoolbus.org/membership">Mailbox name</a>
					</li>
				</ul>
			</nav>
			{#each footerNavGroups as group (group.heading)}
				<nav class="site-footer__group" aria-label={group.heading}>
					<h2>{group.heading}</h2>
					<ul>
						{#each group.items as item (item.label)}
							<li>
								{#if item.external}
									<ExternalLink href={item.href}>{item.label}</ExternalLink>
								{:else}
									<a href={item.href}>{item.label}</a>
								{/if}
							</li>
						{/each}
					</ul>
				</nav>
			{/each}
			<nav class="site-footer__group" aria-label="Meta">
				<h2>Meta</h2>
				<ul>
					<!-- D11's AX/agent row was retired by operator ruling 2026-08-31.
					     The site repository is public, so Source opens it. Security
					     opens its SECURITY.md policy page, which says to report a
					     problem by email. The advisory form is not linked: private
					     vulnerability reporting is off on the repository, so the form
					     does not open. D06: outbound meta links ride ExternalLink. -->
					<li><ExternalLink href={repoUrl}>Source</ExternalLink></li>
					<li><ExternalLink href={`${repoUrl}/security/policy`}>Security</ExternalLink></li>
					<!-- The tailnet button mounts in the browser only, with a stamped probe
					     URL, and leaves no empty item behind for anyone else. -->
					{#if gatedSurface.showTailnetButton}
						<li>
							<button
								type="button"
								class="site-footer__network"
								data-testid="tailnet-open"
								onclick={() => (gatedSurface.promptOpen = true)}>On the tool bus network?</button
							>
						</li>
					{/if}
				</ul>
			</nav>
		</div>
	</footer>

	<!-- Mounted ONCE so it rides every route (ContributeMenu.svelte, review
	     finding C). Its absolute position is anchored to .app-shell's reserved
	     footer rail, after the footer in both DOM and visual custody. -->
	<ContributeMenu />

	<TailnetPrompt />

	<!-- Rehearsal-only list-signup capture: absent from an off build, mounted
	     on idle after the footer and the Contribute rail on an on build. -->
	{#if SUBSCRIBE_CAPTURE_ENABLED && SubscribeCapture}
		<SubscribeCapture />
	{/if}
</div>
