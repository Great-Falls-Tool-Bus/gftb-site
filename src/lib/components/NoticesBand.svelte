<script lang="ts">
	// The Notices band on the home page (TIN-3944; Jess, December 12, 2026,
	// "Megaphone decisions": the public site shows a keyholder notice live, as
	// it shows tools). Built like the Tools carousel.
	//
	// Served HTML: nothing. The notices arrive only in the browser, from the
	// members app (src/lib/notices/feed.ts). With scripts off, with no notice
	// in the last 14 days, or when the read fails, the band renders nothing and
	// takes no room. Each notice is shown as text: its title, the day it is
	// about, its words and one link to its page on the members site.
	import { onMount } from 'svelte';
	import { NOTICES_URL, fetchNotices, formatNoticeDay, type Notice } from '#lib/notices/feed.js';
	import { NOTICES_SECTION } from '#lib/notices-copy.js';

	interface Props {
		id?: string;
		class?: string;
	}

	let { id = 'notices', class: klass = '' }: Props = $props();
	let notices = $state<Notice[]>([]);

	onMount(() => {
		let live = true;
		void fetchNotices().then((loaded) => {
			if (live) notices = loaded ?? [];
		});
		return () => {
			live = false;
		};
	});
</script>

{#if notices.length > 0}
	<section class="section notices-band {klass}" {id} aria-labelledby="{id}-title">
		<h2 id="{id}-title">{NOTICES_SECTION.heading}</h2>
		<ul class="notices-band__list">
			{#each notices as notice (notice.url)}
				<li class="notices-band__item">
					<h3 class="notices-band__title"><a href={notice.url}>{notice.title}</a></h3>
					<p class="notices-band__date">{NOTICES_SECTION.dateLabel} {formatNoticeDay(notice.date)}</p>
					<p class="notices-band__body">{notice.body}</p>
				</li>
			{/each}
		</ul>
		<p class="notices-band__all"><a href={NOTICES_URL}>{NOTICES_SECTION.linkLabel}</a></p>
	</section>
{/if}
