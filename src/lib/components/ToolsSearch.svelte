<script lang="ts">
	// The "Search the tools" box, one component for the Tools window and the
	// tool list. A plain GET form: the members Tools page runs the search, so
	// it works with scripts off.
	import { TOOLS_SHOP } from '#lib/tools-copy.js';

	interface Props {
		/** The field's id. One to a page. */
		id: string;
	}

	let { id }: Props = $props();
</script>

<form class="tools-shop__search" role="search" method="GET" action="https://members.greatfallstoolbus.org/tools">
	<label for={id}>{TOOLS_SHOP.searchLabel}</label>
	<div class="tools-shop__search-row">
		<input {id} name="q" type="search" maxlength="80" autocomplete="off" spellcheck="false" enterkeyhint="search" />
		<button class="button button--secondary" type="submit">{TOOLS_SHOP.searchButton}</button>
	</div>
</form>
