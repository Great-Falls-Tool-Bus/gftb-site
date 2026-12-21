<script lang="ts">
	// One tool's public page. The served HTML holds the tool's name, its use
	// and category, its public photo and one button to the tool on the members
	// site. When the feed carries a description or a list of what comes with
	// the tool, the page shows them, and nothing in their place when it does
	// not. It holds no status: a built page would show a stale one.
	//
	// In the browser the page reads the members site's public cards once, the
	// read the Tools window shares. It then shows the tool's status line as the
	// members site words it today. If the members site no longer lists the
	// tool, the page says so. A failed read changes nothing.
	import { loadCards, toolHref } from '#lib/tools/cards.js';
	import { TOOL_PAGES, publicTools, toolKind } from '#lib/public-tools.js';

	let { data } = $props();

	const tool = $derived(publicTools.find((candidate) => candidate.slug === data.slug)!);
	const kind = $derived(toolKind(tool));

	/** The status line read in the browser, or '' before the read and after a failed one. */
	let live = $state('');

	// An effect and not onMount: a visitor can go from one tool's page to
	// another, and the component is kept.
	$effect(() => {
		const slug = data.slug;
		let current = true;
		live = '';
		void loadCards().then((cards) => {
			if (!current || cards === null) return;
			const card = cards.find((candidate) => candidate.slug === slug);
			live = card ? card.availability : TOOL_PAGES.goneLine;
		});
		return () => {
			current = false;
		};
	});
</script>

<!-- +layout.svelte sets the title and the description through SEOHead. -->
<div class="page-shell">
	<nav class="breadcrumbs" aria-label="Breadcrumb">
		<ol>
			<li><a href="/">Home</a></li>
			<li><a href="/tools/">{TOOL_PAGES.listName}</a></li>
			<li aria-current="page">{tool.name}</li>
		</ol>
	</nav>

	<article class="section tool-page">
		<div class="tool-page__text">
			<h1>{tool.name}</h1>
			{#if kind}<p class="tool-page__kind muted">{kind}</p>{/if}
			{#each tool.description as paragraph, index (index)}
				<p>{paragraph}</p>
			{/each}
			{#if tool.comesWith.length > 0}
				<h2 class="tool-page__label" id="tool-comes-with">{TOOL_PAGES.comesWithLabel}</h2>
				<ul class="tool-page__items" aria-labelledby="tool-comes-with">
					{#each tool.comesWith as item (item)}
						<li>{item}</li>
					{/each}
				</ul>
			{/if}
			<p>{TOOL_PAGES.listLead}</p>
			<!-- Empty in the served HTML. The browser fills it from the members site. -->
			<p class="tool-page__status" role="status">{live}</p>
			<p class="tool-page__action">
				<a class="button" href={toolHref(tool.slug)}>{TOOL_PAGES.availabilityLabel}</a>
			</p>
		</div>
		{#if tool.photo}
			<img
				class="tool-page__photo"
				src={tool.photo.src}
				srcset={tool.photo.srcset}
				sizes="(min-width: 48rem) 30rem, 92vw"
				alt={tool.photo.alt}
				width={tool.photo.width}
				height={tool.photo.height}
				decoding="async"
				referrerpolicy="no-referrer"
			/>
		{/if}
	</article>
</div>
