<script lang="ts">
	// The Tools shop front, one component for every page that shows it
	// (operator direction of December 12, 2026: tools "featured / listed like a
	// shop in the carusel, on the home page, throughout"). A heading, a search
	// box that opens the members Tools page, a row of tool cards and one link to
	// every tool.
	//
	// Served HTML: the heading, the search form and the "See every tool" link.
	// They work with scripts off. The cards arrive only in the browser, from the
	// members app (src/lib/tools/cards.ts). If that read fails the row stays
	// away and the link and the search box are the way in.
	//
	// The row is a plain list that scrolls sideways: a swipe on a phone, the
	// arrow keys once it has focus, Tab from card to card, or the two buttons.
	// It never moves by itself. Under reduced motion the buttons jump with no
	// glide. Every card is one real link to the tool's page on the members site.
	import { onMount } from 'svelte';
	import { CARDS_SHOWN, TOOLS_URL, loadCards, toolHref, type ToolCard } from '#lib/tools/cards.js';
	import { TOOLS_SECTION, TOOLS_SHOP } from '#lib/tools-copy.js';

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
			<button class="button" type="submit">{TOOLS_SHOP.searchButton}</button>
		</div>
	</form>

	<!-- The row holds its place while the cards load in a browser with scripts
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
						<li class="tools-shop__card">
							{#if card.photo}
								<img
									class="tools-shop__photo"
									src={card.photo.src}
									srcset={card.photo.srcset}
									sizes="(min-width: 48rem) 16rem, 70vw"
									alt={card.photo.alt}
									width={card.photo.width}
									height={card.photo.height}
									loading="lazy"
									decoding="async"
									referrerpolicy="no-referrer"
								/>
							{:else}
								<p class="tools-shop__no-photo">
									<svg viewBox="0 0 48 36" aria-hidden="true" focusable="false">
										<rect x="5" y="9" width="38" height="23" fill="none" stroke="currentColor" stroke-width="2.5" />
										<path d="M17 9l3-5h8l3 5" fill="none" stroke="currentColor" stroke-width="2.5" />
										<circle cx="24" cy="20.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.5" />
										<path d="M6 33L42 4" stroke="currentColor" stroke-width="3" />
									</svg>
									<span>{TOOLS_SHOP.noPhoto}</span>
								</p>
							{/if}
							<h3 class="tools-shop__name"><a href={toolHref(card.slug)}>{card.name}</a></h3>
							{#if card.availability}<p class="tools-shop__status">{card.availability}</p>{/if}
						</li>
					{/each}
				</ul>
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
		{/if}
	</div>

	<p class="tools-shop__all">
		<a class="button button--secondary" data-public-member="tools" href={TOOLS_URL}>{TOOLS_SECTION.linkLabel}</a>
	</p>
</section>
