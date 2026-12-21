<script lang="ts">
	// Search of this site's public pages, in the footer of every page. In the
	// served HTML it is a plain GET form: no script, and the browser asks
	// search.xoxd.ai for nothing until a person submits it. `engines=gftb`
	// limits the search to the club's own pages, so the words reach no outside
	// search engine. `rel="noreferrer"` asks the browser to send no referrer. A
	// browser that ignores it on a form sends the site's address alone, by its
	// default policy, and not the page.
	//
	// With scripts on, a submit lists the results under the box, read as JSON
	// from the same service by this site's own code (src/lib/site-search.ts).
	// Focus stays where it was and a status line says how many there are. If
	// that read fails, the index is not ready or it finds nothing, the form
	// submits itself the plain way and the results open on search.xoxd.ai.
	//
	// It is separate from the Tools window's search, which opens the members
	// Tools page.
	import { onMount } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { fetchSiteSearch, resultCountLine, type SiteSearchResult } from '#lib/site-search.js';

	let form = $state<HTMLFormElement>();
	let enhanced = $state(false);
	let results = $state<SiteSearchResult[]>([]);
	let status = $state('');

	onMount(() => {
		enhanced = true;
	});

	// The footer outlives a page change. A result that was followed takes the
	// old list with it.
	// Each submit and each page change takes a new number. An answer that
	// comes back under an old number is dropped, so a slow search cannot
	// change a page the visitor has already gone to, or send them off it.
	let asked = 0;

	afterNavigate(({ type }) => {
		if (type === 'enter') return;
		asked += 1;
		results = [];
		status = '';
	});

	async function search(event: SubmitEvent) {
		const field = form?.elements.namedItem('q');
		if (!(field instanceof HTMLInputElement) || !form) return;
		event.preventDefault();
		// A new submit while a read runs takes a new number, so the older
		// answer is dropped and the newer words are searched.
		const words = field.value.trim();
		if (words === '') {
			// Spaces alone: the browser's own "fill this in" message.
			field.value = '';
			field.reportValidity();
			return;
		}
		asked += 1;
		const mine = asked;
		status = 'Searching';
		const found = await fetchSiteSearch(words);
		if (mine !== asked) return;
		if (found === null) {
			// The plain form. submit() fires no submit event, so this runs once.
			status = '';
			form.submit();
			return;
		}
		results = found;
		status = resultCountLine(found.length, words);
	}
</script>

<form
	bind:this={form}
	class="site-search"
	role="search"
	aria-label="This site"
	method="GET"
	action="https://search.xoxd.ai/search"
	rel="noreferrer"
	onsubmit={search}
>
	<input type="hidden" name="engines" value="gftb" />
	<label for="site-search">Search this site</label>
	<div class="site-search__row">
		<input
			id="site-search"
			name="q"
			type="search"
			maxlength="200"
			autocomplete="off"
			spellcheck="false"
			enterkeyhint="search"
			aria-describedby={enhanced ? undefined : 'site-search-note'}
			required
		/>
		<button class="button button--secondary" type="submit">Search</button>
	</div>
	{#if !enhanced}
		<p id="site-search-note">Results open on search.xoxd.ai.</p>
	{/if}
	<!-- A live region with no status role: the footer is on every page, and a
	     page's own status line, such as the contact form's, stays the one
	     status there. -->
	<p class="site-search__status" aria-live="polite" aria-atomic="true">{status}</p>
	{#if results.length > 0}
		<ol class="site-search__results">
			{#each results as result (result.path)}
				<li>
					<a href={result.path}>{result.title}</a>
					{#if result.line}<span>{result.line}</span>{/if}
				</li>
			{/each}
		</ol>
	{/if}
</form>
