<script lang="ts">
	// The Tools shop front, one component for every page that shows it
	// (operator direction of December 12, 2026: tools "featured / listed like a
	// shop in the carusel, on the home page, throughout"; and, the same day, an
	// "easy and appealing way for visitors to flick through and explore our
	// tools"). A heading, links by use, a row of tools, then the
	// search box and one link to every tool.
	//
	// Served HTML: the heading, the links by use, the search form and the "See
	// every tool" link. They work with scripts off. The tools arrive only in
	// the browser, from the members app (src/lib/tools/cards.ts). If that read
	// fails the row stays away and the links and the search box are the way in.
	//
	// A tool is drawn as on the members Tools page. With a photo: the photo,
	// then the name. With no photo: the name is the tile, set large on a block
	// in the colour of its use, with a small drawn mark. Tools with a photo
	// come first. A tile names its status only when the tool cannot go out
	// today.
	//
	// The row is a plain list that scrolls sideways: a swipe on a phone, the
	// arrow keys once it has focus, Tab from tool to tool, or the two buttons
	// beside the heading. It never moves by itself. Under reduced motion the
	// buttons jump with no glide. Every tile is one real link to the tool's
	// page on the members site.
	import { onMount } from 'svelte';
	import { CARDS_SHOWN, TOOLS_URL, loadCards, toolHref, type ToolCard } from '#lib/tools/cards.js';
	import { TOOLS_SECTION, TOOLS_SHOP, TOOLS_USES } from '#lib/tools-copy.js';
	import ToolUseMark from './ToolUseMark.svelte';

	interface Props {
		/** The section id. One carousel to a page, so the default serves every page. */
		id?: string;
		/** Extra classes on the section, such as the home page's reveal class. */
		class?: string;
	}

	let { id = 'tools', class: klass = '' }: Props = $props();

	type State = 'idle' | 'loading' | 'ready' | 'failed';
	let status = $state<State>('idle');
	let cards = $state<ToolCard[]>([]);
	let row = $state<HTMLElement | null>(null);
	let atStart = $state(true);
	let atEnd = $state(false);
	let overflows = $state(false);

	function measure(): void {
		if (!row) return;
		const max = row.scrollWidth - row.clientWidth;
		overflows = max > 4;
		atStart = row.scrollLeft <= 2;
		atEnd = row.scrollLeft >= max - 2;
	}

	function step(direction: -1 | 1): void {
		if (!row) return;
		const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		row.scrollBy({ left: direction * row.clientWidth * 0.85, behavior: reduce ? 'instant' : 'smooth' });
	}

	onMount(() => {
		status = 'loading';
		let live = true;
		void loadCards().then((loaded) => {
			if (!live) return;
			cards = (loaded ?? []).slice(0, CARDS_SHOWN);
			status = cards.length > 0 ? 'ready' : 'failed';
		});
		return () => {
			live = false;
		};
	});

	$effect(() => {
		if (!row || cards.length === 0) return;
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(row);
		return () => observer.disconnect();
	});
</script>

<section class="section tools-shop {klass}" {id} aria-labelledby="{id}-title" data-tools-shop={status}>
	<div class="tools-shop__head">
		<div>
			<h2 id="{id}-title">{TOOLS_SECTION.heading}</h2>
			<p>{TOOLS_SECTION.paragraphs.join(' ')}</p>
		</div>
		{#if overflows}
			<div class="tools-shop__steps">
				<button
					type="button"
					class="button button--secondary"
					aria-disabled={atStart}
					onclick={() => {
						if (!atStart) step(-1);
					}}>{TOOLS_SHOP.earlier}</button
				>
				<button
					type="button"
					class="button button--secondary"
					aria-disabled={atEnd}
					onclick={() => {
						if (!atEnd) step(1);
					}}>{TOOLS_SHOP.later}</button
				>
			</div>
		{/if}
	</div>

	<!-- Links by use, in the served HTML: each opens the members Tools page at
	     that use, so they work with scripts off. -->
	<nav class="tools-shop__uses" aria-label={TOOLS_SHOP.usesLabel}>
		<ul>
			{#each TOOLS_USES as use (use.key)}
				<li><a data-public-member="tools" href="{TOOLS_URL}?use={use.key}">{use.label}</a></li>
			{/each}
		</ul>
	</nav>

	<!-- The row holds its place while the tools load in a browser with scripts
	     on (app.css), and takes none with scripts off or after a failed read. -->
	<div class="tools-shop__rail">
		{#if cards.length > 0}
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div
				class="tools-shop__row"
				role="region"
				aria-label={TOOLS_SHOP.rowLabel}
				tabindex="0"
				bind:this={row}
				onscroll={measure}
			>
				<ul>
					{#each cards as card (card.slug)}
						<li class="tools-shop__card" class:tools-shop__card--named={!card.photo} data-use={card.use}>
							{#if card.photo}
								<img
									class="tools-shop__photo"
									src={card.photo.src}
									srcset={card.photo.srcset}
									sizes="(min-width: 48rem) 15rem, 62vw"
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
			</div>
		{/if}
	</div>

	<!-- A plain GET form: the members Tools page runs the search, so it works
	     with scripts off. The link to every tool sits beside it. -->
	<div class="tools-shop__foot">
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
				<button class="button" type="submit">{TOOLS_SHOP.searchButton}</button>
			</div>
		</form>
		<p class="tools-shop__all">
			<a class="button button--secondary" data-public-member="tools" href={TOOLS_URL}>{TOOLS_SECTION.linkLabel}</a>
		</p>
	</div>
</section>
