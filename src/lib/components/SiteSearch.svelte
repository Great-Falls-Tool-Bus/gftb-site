<script lang="ts">
	// Search of this site's public pages, in the footer of every page. A plain
	// GET form: no script, and the browser asks search.xoxd.ai for nothing until
	// a person submits it. `engines=gftb` limits the search to the club's own
	// pages, so the words reach no outside search engine. `rel="noreferrer"`
	// asks the browser to send no referrer. A browser that ignores it on a form
	// sends the site's address alone, by its default policy, and not the page.
	// It is separate from the Tools window's search, which opens the members
	// Tools page.
</script>

<form
	class="site-search"
	role="search"
	aria-label="This site"
	method="GET"
	action="https://search.xoxd.ai/search"
	rel="noreferrer"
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
			aria-describedby="site-search-note"
			required
		/>
		<button class="button button--secondary" type="submit">Search</button>
	</div>
	<p id="site-search-note">Results open on search.xoxd.ai.</p>
</form>
