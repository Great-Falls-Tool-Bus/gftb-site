<script lang="ts">
	// The list of every tool with a page on this site. The names and links are
	// in the served HTML, from the generated tools manifest. The search box is
	// the members Tools search, as on the home page.
	import ToolsSearch from '#lib/components/ToolsSearch.svelte';
	import { TOOL_PAGES, TOOLS_URL, publicTools, toolCountLine, toolPath, useLabel } from '#lib/public-tools.js';
</script>

<div class="page-shell">
	<nav class="breadcrumbs" aria-label="Breadcrumb">
		<ol>
			<li><a href="/">Home</a></li>
			<li aria-current="page">{TOOL_PAGES.listName}</li>
		</ol>
	</nav>

	<section class="section tool-list" aria-labelledby="tool-list-title">
		<div class="tools-shop__head">
			<div class="tools-shop__intro">
				<h1 id="tool-list-title">{TOOL_PAGES.listHeading}</h1>
				<p>{TOOL_PAGES.listLead}</p>
			</div>
			<ToolsSearch id="tool-list-search" />
		</div>

		<p class="tool-list__count muted">{toolCountLine(publicTools.length)}</p>
		<ul class="tool-list__items">
			{#each publicTools as tool (tool.slug)}
				<li>
					<a href={toolPath(tool.slug)}>{tool.name}</a>
					{#if useLabel(tool.use)}<span class="muted">{useLabel(tool.use)}</span>{/if}
				</li>
			{/each}
		</ul>

		<p class="section-more">
			<a class="button button--secondary" data-public-member="tools" href={TOOLS_URL}>{TOOL_PAGES.membersListLabel}</a>
		</p>
	</section>
</div>
