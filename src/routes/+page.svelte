<script lang="ts">
	import { publicLogs, formatLogDate, summaryDiffersFromTitle, HOME_LOG_COUNT } from '#lib/public-logs.js';
	import { publicGoals, publicHelpAsks, memberBenefits, type PublicGoal } from '#lib/public-goals.js';
	import FeaturedImage from '#lib/components/FeaturedImage.svelte';
	import NotesAndGoals from '#lib/components/NotesAndGoals.svelte';
	import SourceLink from '#lib/components/SourceLink.svelte';
	import HomeIntro from '#lib/components/HomeIntro.svelte';
	import HoursBand from '#lib/components/HoursBand.svelte';
	import RsvpDialog from '#lib/components/RsvpDialog.svelte';
	import ExternalLink from '#lib/components/ExternalLink.svelte';
	import { reveal } from '#lib/motion.svelte.js';
	import GatedSlot from '#lib/components/GatedSlot.svelte';
	import { INTEREST_PATH, MEMBER_INTAKE } from '#lib/membership.js';
	import ToolsWindow from '#lib/components/ToolsWindow.svelte';
	import NoticesBand from '#lib/components/NoticesBand.svelte';
	import { TOOLS_SHOP } from '#lib/tools-copy.js';

	// Scroll-reveal (D04): each below-hero section arms with a per-item
	// 70ms stagger. The hidden start state only exists under
	// html.motion-safe-ready (app.html sync script), with a 3s fail-open
	// failsafe, so no-JS / reduced-motion / dead-bundle visitors always see
	// content at rest — see src/lib/motion.svelte.ts.

	// Front-page copy follows the operator's current content selections.
	// Logs, goals and navigation render from their source files and manifests.

	// Operator ruling 2026-09-01: latest five minified logs on home —
	// supersedes the 2026-08-30 single-row scope (the citation form and
	// never-inline-body clauses stand). Fewer than five published entries
	// render however many exist.
	const latestLogs = publicLogs.slice(0, HOME_LOG_COUNT);

	// The public join path (src/lib/membership.ts): Apply follows the one
	// intake switch, and Sign in always points at the member app.

	// Notes & Goals, help asks, and member benefits render from
	// src/content/goals/*.md through the drift-checked manifest
	// (src/lib/public-goals.ts), the log pattern. Operator-authored
	// 2026-08-31 (timelines penciled in by the operator; the earlier
	// no-calendar-promises posture is superseded for these rows). The
	// three swept goal cards (2026-08-19) stay retired.

	// TODO(jess): needs list. The five specific asks (bus-seat removal help,
	// sheet metal/plastic, a 9/16-inch impact or breaker bar, cleaning
	// supplies, Security Torx + imperial square bits) were swept as
	// unverified specifics (restoration PR-5); restore the ones that are
	// real. Until then the page points people at the contact page instead of
	// asserting needs.

	// The 3070x1851 master was served to every visitor at 2.35 MB. The published
	// renditions are downscales of it, recorded in NOTICE and
	// docs/attribution.md; a phone now pulls the 640 or 1280 candidate instead.
	const photoBase = '/photos/great-falls-lewiston-1930s';
	const photoWidths = [640, 1280, 1920];

	// The decorative hero uses the licensed postcard renditions credited in
	// NOTICE and docs/attribution.md. Its sizes value matches the full viewport
	// width so the browser selects a rendition large enough for the backdrop.
	const heroPhoto = {
		webp: photoWidths.map((width) => `${photoBase}-${width}.webp ${width}w`).join(', '),
		jpeg: photoWidths.map((width) => `${photoBase}-${width}.jpg ${width}w`).join(', '),
		fallback: `${photoBase}-1280.jpg`,
		sizes: '100vw',
	};
</script>

<!-- Row 1 (spec §3 :85): project name, one-sentence purpose, current status.
     Full-bleed band, demo #90 geometry; the drift is CSS-only scroll-driven
     animation (restoration PR-7, ratified Q&A-12 ruling: no JS, static under
     reduced motion and without support). The headline block sits on the
     demo's featured-glass panel, on the role layer. -->
<!-- The first-load veil (operator ruling 2026-09-10): prerendered so it can
     paint before hydration, hidden unless app.html armed it, driven by
     src/lib/intro once mounted. Home route only, by living here. -->
<HomeIntro />

<section class="hero" aria-labelledby="page-title">
	<div class="hero__media" aria-hidden="true">
		<picture class="hero__drift">
			<source type="image/webp" srcset={heroPhoto.webp} sizes={heroPhoto.sizes} />
			<img
				src={heroPhoto.fallback}
				srcset={heroPhoto.jpeg}
				sizes={heroPhoto.sizes}
				alt=""
				width="1280"
				height="771"
				loading="eager"
				fetchpriority="low"
				decoding="async"
			/>
		</picture>
		<div class="hero__scrim"></div>
	</div>
	<div class="hero__inner">
		<div class="hero-glass">
			<!-- TODO(jess): headline. "Tools belong in motion." was stripped — the
			     bus is permanently parked and never moves (operator fact,
			     2026-08-19; salvaged from restoration PR-5). The interim text is
			     the project name (spec §3 row 1); the real headline is yours. -->
			<h1 id="page-title">Great Falls Tool Bus</h1>
			<!-- TODO(jess): lede. Salvaged from restoration PR-5: "mobile" was
			     stripped (the bus is parked; this phrase changes atomically with
			     the meta description carriers, pinned by
			     e2e/acceptance-copy-deslop.spec.ts) and the triad tail was
			     removed as motion slop. -->
			<p class="lede">The Great Falls Tool Bus is a community-run tool library.</p>
			<!-- The pitch (operator ruling 2026-09-19): a club member's four
			     invitation lines, verbatim, as part of the hero rather than as
			     Notes & Goals rows. The author credit is live in the consented
			     form (naming consent 2026-09-21). -->
			<ul class="pitch">
				<li>Work and learn together! Hop on the Great Falls Tool Bus</li>
				<li>Take a ride on the Great Falls Tool Bus and join a community of makers and builders</li>
				<li>
					Have a tool that you don't use often? Want a tool for a special project? Join the Great Falls Tool Bus and
					share the love
				</li>
				<li>Try out a new winter sport this season by joining the Great Falls Tool Bus</li>
			</ul>
			<!-- Row 3 (spec §3 :87): the join path leads, the contact page
			     follows (operator approval 2026-11-14). Join is a plain link in the
			     served HTML (operator ruling 2026-11-14, narrowing the 2026-10-04
			     gated-surface ruling for /join only), so it is there without
			     JavaScript and nothing shifts when the manifest arrives. The
			     data-public-join mark is what the gated-join-link leak-scan rule
			     lets through, in the header and here only.
			     The main button opens the members Tools page (operator direction of
			     December 12, 2026: tools should be easy to find, search and try to
			     borrow, even as a guest). Join and the contact page follow.
			     TODO(jess): CTA wording (interim label salvaged from PR-5). -->
			<div class="button-row">
				<a class="button" data-public-member="tools" href="https://members.greatfallstoolbus.org/tools"
					>{TOOLS_SHOP.heroLabel}</a
				>
				<a class="button button--secondary" data-public-join="hero" href="/join/">Join</a>
				<a class="button button--secondary" href="/contact">Help build the bus</a>
			</div>
		</div>

		<aside class="status-card hero-glass" id="status" aria-labelledby="status-title">
			<!-- What we are about (operator ruling 2026-09-19): the box carries the
			     club in one statement and two callouts from Katherine T.'s copy
			     notes, in place of the old status panel and its nested subheading.
			     Exactly one direct-child paragraph, because an acceptance row counts
			     them; the credit is a small rather than a paragraph so that count
			     holds and the muted ink role keeps real markup to measure (not a
			     footer: e2e/acceptance-copy-deslop.spec.ts pins why). The
			     recurring hours moved to the FAQ, where the questions people
			     actually ask already live. -->
			<h2 id="status-title">What we are about</h2>
			<p>We are a community of diverse folks with tools, gear, and skills to share.</p>
			<ul class="callouts">
				<li><strong>Lend equipment and expertise</strong> to others!</li>
				<li>Repair, reuse, and reduced consumerism.</li>
			</ul>
			<small class="credit muted">Words by Tool Bus Member Katherine T.</small>
		</aside>
	</div>
</section>

<div class="page-shell">
	<!-- Tools to borrow, directly under the hero (operator direction of December
	     12, 2026): the shared Tools window, with a search box that opens the
	     members Tools page. Seven tools, one large, and no sideways scroll
	     (operator direction of December 13, 2026). The served HTML holds the
	     heading, the search form, the links by use and the "See all the tools"
	     link. The cards arrive in the browser from the members app, so no tool
	     data ships in this page and none can go stale. The first-load intro
	     lands here (src/lib/intro/controller.ts). -->
	<ToolsWindow />

	<!-- Keyholder notices: read from the members app in the browser,
	     shown for 14 days after posting. The served HTML holds none, and the
	     band takes no room when there is nothing to show or the read fails. -->
	<NoticesBand />

	<!-- Row 4 (spec §3 :88): notes, goals and specific ways to help. -->
	<section
		class="section section--bare reveal-armed"
		use:reveal={{ delay: 70 }}
		id="goals"
		aria-labelledby="goals-title"
	>
		<div class="section-heading">
			<h2 id="goals-title">Notes &amp; Goals</h2>
		</div>

		{#if publicGoals.length > 0}
			<!-- Notes & Goals: the borderless rows (never-cards stands: title,
			     plain window, one sentence, at most one CTA per row) as a plain grid
			     in every state. Operator ruling 2026-09-09: the wiper rotator is off
			     the public surface until the ratified replacement lands; the served
			     HTML, reduced motion and paper all show this same grid. See
			     NotesAndGoals.svelte for the goal rows and their Edit links.

			     The designed `media` snippet below consumes ONLY the schema's
			     frontmatter group (src/lib/featured-image-schema.ts) and is graceful
			     in absence (an imageless goal renders no figure and no reserved box).
			     The .goal-media crop box (app.css) fixes the media height from CSS
			     before any bytes arrive, so lazy-loading cannot shift layout; a goal's
			     own image_aspect overrides the default crop inline. -->
			<NotesAndGoals goals={publicGoals} labelledby="goals-title">
				{#snippet media(goal: PublicGoal)}
					{#if goal.metadata.image}
						<figure class="goal-media">
							<img
								src={goal.metadata.image}
								alt={goal.metadata.image_alt ?? ''}
								loading="lazy"
								decoding="async"
								style:aspect-ratio={goal.metadata.image_aspect}
							/>
						</figure>
					{/if}
				{/snippet}
			</NotesAndGoals>
		{:else}
			<p>Notes, goals and specific ways to help will be posted here.</p>
		{/if}

		{#if memberBenefits.length > 0 || publicHelpAsks.length > 0}
			<div class="goal-asides">
				{#if memberBenefits.length > 0}
					<div class="goal-aside" id="benefits">
						<h3>What members get</h3>
						<!-- What is live today and what is still coming, in the benefit
						     rows themselves (src/content/goals/8x-benefit-*.md). A row
						     that is not live says so in its own words. -->
						<p class="muted">
							{MEMBER_INTAKE === 'open'
								? 'Applications are open. Members get:'
								: 'Applications are not open yet. Members get:'}
						</p>
						<ul class="plain-list">
							{#each memberBenefits as benefit (benefit.slug)}
								<li>{benefit.text ? `${benefit.metadata.title} ${benefit.text}` : benefit.metadata.title}</li>
							{/each}
						</ul>
						<GatedSlot slot="how-membership" tag="p" />
					</div>
				{/if}
				{#if publicHelpAsks.length > 0}
					<div class="goal-aside" id="help">
						<h3>Ways to help</h3>
						<ul class="plain-list">
							{#each publicHelpAsks as ask (ask.slug)}
								<li>
									{ask.metadata.title}
									{#if ask.metadata.cta_label && ask.metadata.cta_href}
										<a href={ask.metadata.cta_href}>{ask.metadata.cta_label}</a>
									{/if}
								</li>
							{/each}
						</ul>
					</div>
				{/if}
			</div>
		{/if}
	</section>

	<!-- Questions people ask (Katherine T.'s copy, 2026-09-19, verbatim except
	     the nonprofit line, which the operator set as a status in progress rather
	     than a subsection claim). Plain definition list: no cards, no widget, so
	     the no-JS and paper renderings are the same text. -->
	<section class="section reveal-armed" use:reveal={{ delay: 140 }} id="faq" aria-labelledby="faq-title">
		<div class="section-heading">
			<h2 id="faq-title">Questions people ask</h2>
		</div>
		<div class="faq-body">
			<dl class="faq">
				<dt>What is the Great Falls Tool Bus?</dt>
				<dd>
					We are a community of diverse folks with tools, gear, and skills to share! We joined together to lend
					equipment and expertise to others. The tool library and our skills workshops encourage creativity, friendship,
					and environmental conscientiousness with repair, reuse, and reduced consumerism.
					<!-- KT copy, 2026-09-19; the author credit is live in the consented form (naming consent 2026-09-21) -->
				</dd>
				<!-- The membership answers (operator ruling 2026-10-03): the earlier
				     answer conditioned membership on a donation and a minimum pledge,
				     which the ratified membership rules forbid. Membership comes from
				     an application, a tour, and a keyholder's approval; a contribution
				     is optional, separate, and may be $0. The opening line is still
				     Katherine T.'s. src/lib/membership-copy.ts holds the invariant
				     both test suites apply to this copy. The links and buttons into
				     /join and the member app are not in this markup at all: they come
				     from the gated manifest (operator interview 2026-10-04,
				     src/lib/gated/manifest.ts) and mount only for a member; the prose
				     itself is public. -->
				<dt id="faq-membership">This sounds awesome! How do I become a member?</dt>
				<dd>
					<p>
						I'm glad you asked, we're always looking for more people to join the club! Members are adults 18 and older.
						To join, you apply, take an in-person tour of the bus with a keyholder, and a keyholder approves your
						application.
						<GatedSlot slot="how-membership" tag="span" after="." />
					</p>
					{#if MEMBER_INTAKE === 'closed'}
						<p>
							Applications are not open yet. Until they are, <a href={INTEREST_PATH}>send us a message</a> and we will let
							you know when they open.
						</p>
					{/if}
					<GatedSlot slot="faq-actions" tag="div" class="join-actions" />
				</dd>
				<dt id="faq-contributions">Do I need to contribute money or tools to join?</dt>
				<dd>
					No. Contributions are optional and separate from membership, and $0 is always an option. Once you are a member
					you can choose to contribute money, including by cash or check, if you want to. Gear and tools help too: power
					tools, specialized hand tools like awls or precision screwdrivers, life vests (personal floatation devices),
					skis and ski poles, snowshoes, sleds, and toboggans. Items should be in good condition and working, and if
					you're not sure if we'd want something, <a href="/contact">send us a message</a>.
				</dd>
				<dt>Why do you have a purple bus? Is the Tool Bus part of CityLink?</dt>
				<dd>
					We are not affiliated with CityLink, any transit agency, or the city of Lewiston or Auburn. We are an
					independent, member-run club; our nonprofit status is in progress. One of our founding members purchased the
					purple bus at auction, and we made it our home! Several members worked to remove seats, add shelves, and make
					the purple bus into the Tool Bus. We hope you like our unique community-built spot in town. Do you see
					anything you want to fix or change about the bus? Join us and add decorations, artwork, or more to the bus!
					<!-- TODO(jess): KT copy, 2026-09-19; the 501(c) line replaced by the operator's ruling -->
				</dd>
				<!-- The recurring hours moved here from the hero box (operator ruling
				     2026-09-19). One spelling of the hours inside this section; the two
				     Notes and Goals panes carry the same window in their own
				     frontmatter. Operator interview 2026-10-02: the Thursday window is
				     3 to 4 PM ET; dated sessions appear in the work sessions band right
				     after this section, and this answer points at it (#hours). Naming consent
				     covers the schedule, not a live location. -->
				<dt>When can I visit the bus?</dt>
				<dd>
					Jess is usually working on the bus Thursdays, 3 to 4 PM ET. Please use the
					<a href="/contact">contact form</a> to confirm before traveling. Exact location details are shared directly,
					and dated sessions are listed under <a href="#hours">Work sessions on the bus</a> just below.
				</dd>
			</dl>
			<p class="credit muted">
				Answers by Tool Bus Member Katherine T., except the membership answers and the visiting hours.
			</p>
		</div>
	</section>

	<!-- Work sessions on the bus (operator interview 2026-10-02; placement
	     revised the same day): the band sits between the FAQ and the log, a
	     full-width marquee whose cards scroll right to left and hold still
	     under a pointer, a press, a hand scroll, keyboard focus and the open
	     RSVP dialog; a static list under reduced motion and without
	     JavaScript. It reveals in the same stagger as its neighbours. -->
	<HoursBand revealDelay={210} />

	<!-- Rows 5 and 6 (spec §3 :89-91): the latest five log entries, then
	     older entries through the paginated /log archive (its pagination is
	     plain prerendered links — the no-JavaScript path). Operator ruling
	     2026-09-01: latest five minified logs on home supersedes the
	     one-entry row this comment used to describe. -->
	<section class="section reveal-armed" use:reveal={{ delay: 280 }} id="log" aria-labelledby="log-title">
		<div class="section-heading">
			<h2 id="log-title">Public log</h2>
		</div>

		{#if latestLogs.length > 0}
			<!-- Operator ruling 2026-08-30: the home row is a concise citation
			     (title, date, summary, one read-more link), never the inline
			     body. The full entry lives on its permalink. Superseded in
			     scope by operator ruling 2026-09-01: latest five minified logs
			     on home — up to five citation rows render instead of one; the
			     citation form and never-inline-body clauses stand. -->
			{#each latestLogs as entry (entry.slug)}
				<article class="log-entry">
					<!-- Featured-image home integration (deferred item of the
					     2026-09-01 batch): an entry that ships the frontmatter
					     image group gets the same small archive-row thumb the
					     /log rows render — the card-free affordance above
					     title+meta, never the inline body (the citation form and
					     never-inline-body clauses stand; a thumbnail is entry
					     metadata, not body). The 2026-08-11 row currently renders
					     its manifest image; imageless entries render NOTHING — no
					     markup and no reserved box. The thumb's fixed CSS crop box
					     means a lazy-loading image cannot shift the rows below it. -->
					<FeaturedImage
						variant="thumb"
						src={entry.metadata.image}
						alt={entry.metadata.image_alt}
						aspect={entry.metadata.image_aspect}
					/>
					<header class="log-entry__header">
						<h3><a href={`/log/${entry.slug}`}>{entry.metadata.title}</a></h3>
						<p class="log-meta">{formatLogDate(entry.metadata.date)}</p>
						{#if summaryDiffersFromTitle(entry.metadata)}
							<p>{entry.metadata.summary}</p>
						{/if}
						<p class="log-entry__more"><a href={`/log/${entry.slug}`}>Read the full entry</a></p>
					</header>
				</article>
			{/each}
		{:else}
			<!-- TODO(jess): the first entry is a published:false draft awaiting
			     your write-up (addendum B1.2: agent-drafted posts never
			     publish). This honest empty state renders until then. -->
			<p class="muted">No log entries have been published yet.</p>
		{/if}

		<p><a href="/log">Older log entries</a></p>
	</section>

	<!-- The contact form lives on its own page; home links to it. Operator
	     ruling 2026-09-19: a button row under the sentence, the same house
	     pattern as the hero CTA row, pointing at the contact page and the
	     sanctioned public discussion board (already a nav-items.ts
	     destination). -->
	<section class="section reveal-armed" use:reveal={{ delay: 350 }} id="contact" aria-labelledby="contact-title">
		<div class="section-heading">
			<h2 id="contact-title">Contact and discussion</h2>
			<p>Reach a keyholder through the <a href="/contact">contact page</a>.</p>
		</div>
		<div class="button-row">
			<a class="button" href="/contact">Contact a keyholder</a>
			<ExternalLink href="https://lists.latoolb.us/hyperkitty/list/discuss@latoolb.us/" class="button button--secondary"
				>Discussion board</ExternalLink
			>
		</div>
	</section>

	<SourceLink routeId="/" />
</div>

<!-- The one RSVP dialog for the band's sessions (operator interview
     2026-10-02): it takes the band's open event, and renders nothing until
     a visitor opens it. Outside the page shell so the shell's children are
     only the page's sections. -->
<RsvpDialog />
