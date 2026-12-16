<script lang="ts">
	// The page body lives in #lib/components/GivePage.svelte and comes from the
	// load, so a build without PUBLIC_GIVE_PAGE=1 bundles none of it.
	const { data } = $props();
</script>

<data.GivePage />
