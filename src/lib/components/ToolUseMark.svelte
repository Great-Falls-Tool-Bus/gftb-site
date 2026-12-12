<script lang="ts">
	// The small drawn mark of a use, in the corner of a tool's name block. The
	// same eight drawings as the members Tools page: one 24 unit box, one
	// stroke weight, round joins, no fill. Decoration only: the tool's name is
	// the text.
	import type { ToolUse } from '#lib/tools/cards.js';

	let { use }: { use: ToolUse } = $props();
</script>

<svg
	class="tools-shop__mark"
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="1.75"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
	focusable="false"
>
	{#if use === 'build'}
		<path d="M11 7l3.5-3.5 6 6L17 13z" />
		<path d="M13 11l-8.5 8.5" />
	{:else if use === 'grow'}
		<path d="M12 21v-9" />
		<path d="M12 12c0-3.5-2.5-6-7-6 0 4 2.5 6 7 6z" />
		<path d="M12 15c0-3 2-5 6.5-5 0 3.5-2 5-6.5 5z" />
	{:else if use === 'camp'}
		<path d="M3 19.5 12 4.5l9 15z" />
		<path d="M12 4.5v15" />
		<path d="M9 19.5l3-5 3 5" />
	{:else if use === 'cook'}
		<path d="M8 3.5h8v3H8z" />
		<path d="M8.5 6.5c-1.5 1-2 2-2 3.5v8.5a2 2 0 0 0 2 2h7a2 2 0 0 0 2-2V10c0-1.5-.5-2.5-2-3.5" />
		<path d="M6.5 13h11" />
	{:else if use === 'sew'}
		<path d="M7 4h10M7 20h10" />
		<path d="M8.5 4v16M15.5 4v16" />
		<path d="M8.5 9l7 2M8.5 13l7 2" />
	{:else if use === 'ride'}
		<circle cx="12" cy="12" r="8.5" />
		<circle cx="12" cy="12" r="1.5" />
		<path d="M12 3.5v7M12 13.5v7M3.5 12h7M13.5 12h7" />
	{:else if use === 'play'}
		<path d="M9 17.5V6l10-2v11.5" />
		<circle cx="6.5" cy="17.5" r="2.5" />
		<circle cx="16.5" cy="15.5" r="2.5" />
	{:else}
		<path d="M4 12.5 12.5 4H20v7.5L11.5 20z" />
		<circle cx="16" cy="8" r="1.25" />
	{/if}
</svg>
