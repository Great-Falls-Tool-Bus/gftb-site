<script lang="ts">
	// The Tools shop window, one component for every page that shows it
	// (operator direction of December 12, 2026: tools "featured / listed like a
	// shop", "really easy / obvious to find, search for and try to borrow
	// tools, even as a guest"; and of December 13, 2026, on the row this
	// replaces: "relying on side scroll for homepage tool view" is "sorta
	// amateurish"). A heading with the search box beside it, links by use, a
	// few tools set out as a window, then one link to all of them.
	//
	// Nothing here scrolls sideways at any width. The home page shows seven
	// tools: one large, six small beside or under it. The foot of /join and
	// /log shows four small ones (`compact`). Which tools, and in what order,
	// is shopWindow in src/lib/tools/cards.ts: photographs first, then a
	// spread across uses, dressed anew each day.
	//
	// Served HTML: the heading, the search form, the links by use and the link
	// to all the tools. They work with scripts off. The tools arrive only in
	// the browser, from the members app. If that read fails the window takes
	// no room, and the search box and the links are the way in.
	//
	// Every tile is a block in the colour of the tool's use. With a photo: the
	// photo, then the name on the block. With no photo: the name is the tile,
	// set large, with a small drawn mark. A tile names its status only when
	// the tool cannot go out today. Every tile is one real link to the tool's
	// page on the members site, in reading order. Nothing moves by itself.
	import { onMount } from 'svelte';
	import {
		TOOLS_URL,
		WINDOW_COMPACT,
		WINDOW_HOME,
		loadCards,
		shopWindow,
		toolHref,
		windowDay,
		type ToolCard,
	} from '#lib/tools/cards.js';
	import { TOOLS_SECTION, TOOLS_SHOP, TOOLS_USES, seeAllLabel } from '#lib/tools-copy.js';
	import ToolUseMark from './ToolUseMark.svelte';

	interface Props {
		/** The section id. One window to a page, so the default serves every page. */
		id?: string;
		/** The smaller window at the foot of a page: four tools, no links by use. */
		compact?: boolean;
		/** Extra classes on the section, such as the home page's reveal class. */
		class?: string;
	}

	let { id = 'tools', compact = false, class: klass = '' }: Props = $props();

	type State = 'idle' | 'loading' | 'ready' | 'failed';
	let status = $state<State>('idle');
	let cards = $state<ToolCard[]>([]);
	/** How many tools the members page lists, once known. */
	let total = $state(0);

	onMount(() => {
		status = 'loading';
		let live = true;
		void loadCards().then((loaded) => {
			if (!live) return;
			const all = loaded ?? [];
			total = all.length;
			cards = shopWindow(all, compact ? WINDOW_COMPACT : WINDOW_HOME, windowDay());
			status = cards.length > 0 ? 'ready' : 'failed';
		});
		return () => {
			live = false;
		};
	});
</script>

<section
	class="section tools-shop {klass}"
	class:tools-shop--compact={compact}
	{id}
	aria-labelledby="{id}-title"
	data-tools-shop={status}
>
	<div class="tools-shop__head">
		<div class="tools-shop__intro">
			<h2 id="{id}-title">{TOOLS_SECTION.heading}</h2>
			<p>{TOOLS_SECTION.paragraphs.join(' ')}</p>
		</div>
		<!-- A plain GET form: the members Tools page runs the search, so it works
		     with scripts off. -->
		<form class="tools-shop__search" role="search" method="GET" action="https://members.greatfallstoolbus.org/tools">
			<label for="{id}-search">{TOOLS_SHOP.searchLabel}</label>
			<div class="tools-shop__search-row">
				<input
					id="{id}-search"
					name="q"
					type="search"
					maxlength="80"
					autocomplete="off"
					spellcheck="false"
					enterkeyhint="search"
				/>
				<button class="button button--secondary" type="submit">{TOOLS_SHOP.searchButton}</button>
			</div>
		</form>
	</div>

	{#if !compact}
		<!-- Links by use, in the served HTML: each opens the members Tools page at
		     that use, so they work with scripts off. -->
		<nav class="tools-shop__uses" aria-label={TOOLS_SHOP.usesLabel}>
			<ul>
				{#each TOOLS_USES as use (use.key)}
					<li><a data-public-member="tools" href="{TOOLS_URL}?use={use.key}">{use.label}</a></li>
				{/each}
			</ul>
		</nav>
	{/if}

	<!-- The window holds its exact place while the tools load in a browser with
	     scripts on (app.css), and takes none with scripts off or after a failed
	     read. -->
	<div class="tools-shop__window">
		<div class="tools-shop__frame">
			{#if cards.length > 0}
				<ul class="tools-shop__tiles">
					{#each cards as card, index (card.slug)}
						<li class="tools-shop__card" class:tools-shop__card--named={!card.photo} data-use={card.use}>
							{#if card.photo}
								<img
									class="tools-shop__photo"
									src={card.photo.src}
									srcset={card.photo.srcset}
									sizes={!compact && index === 0
										? '(min-width: 48rem) 27rem, 92vw'
										: compact
											? '(min-width: 48rem) 17rem, 46vw'
											: '(min-width: 48rem) 13rem, 46vw'}
									alt={card.photo.alt}
									width={card.photo.width}
									height={card.photo.height}
									loading="lazy"
									decoding="async"
									referrerpolicy="no-referrer"
								/>
							{/if}
							<h3 class="tools-shop__name">
								{#if !card.photo}<ToolUseMark use={card.use} />{/if}
								<a href={toolHref(card.slug)}>{card.name}</a>
							</h3>
							{#if card.status !== '' && card.status !== 'available'}
								<p class="tools-shop__status">{card.availability}</p>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
		</div>
	</div>

	<!-- The one link to all the tools. It names the count once the members app
	     has answered. -->
	<p class="tools-shop__all">
		<a class="button" data-public-member="tools" href={TOOLS_URL}
			>{total > 1 ? seeAllLabel(total) : TOOLS_SECTION.linkLabel}</a
		>
	</p>
</section>
