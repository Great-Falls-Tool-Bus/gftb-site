<script lang="ts">
	import ContactForm from '#lib/components/ContactForm.svelte';
	import GiveCard from '#lib/components/GiveCard.svelte';
	import SourceLink from '#lib/components/SourceLink.svelte';
	import { TOOL_DONATION_TOPIC } from '#lib/contact-form.js';
	import { giftReturnFrom, type GiftReturn } from '#lib/give.js';
	import { GIVE_COPY } from '#lib/give-copy.js';
	import { onMount } from 'svelte';

	// The public give page: anyone can give, by card, cash, check or a tool
	// donation inquiry. Only src/routes/give/+page.ts imports this, and only in
	// a build with PUBLIC_GIVE_PAGE=1. The card step posts to the members site.
	// GiveCard holds everything under the Card heading. While the members give
	// switch is closed it shows the closed line alone, and with scripts off the
	// JavaScript line alone. The other three ways work. Cash and check are handed to
	// a keyholder. The tool inquiry is the contact form with its topic, which
	// mails each keyholder. Jess ratified the copy on December 16, 2026
	// (src/lib/give-copy.ts).

	// Stripe sends the giver back here with ?gift=thanks or ?gift=cancelled.
	// The served HTML has neither notice. It is read after mount.
	let returned = $state<GiftReturn>(null);
	onMount(() => {
		returned = giftReturnFrom(window.location.search);
	});
</script>

<div class="page-shell">
	<nav class="breadcrumbs" aria-label="Breadcrumb">
		<ol>
			<li><a href="/">Home</a></li>
			<li aria-current="page">Give</li>
		</ol>
	</nav>

	<article class="log-entry" aria-labelledby="give-title">
		<header class="log-entry__header">
			<h1 id="give-title">{GIVE_COPY.title}</h1>
			<p>{GIVE_COPY.lead}</p>
		</header>

		{#if returned === 'thanks'}
			<div class="form-notice form-notice--success" role="status" data-testid="give-thanks">
				<p>{GIVE_COPY.thanks}</p>
			</div>
		{:else if returned === 'cancelled'}
			<div class="form-notice" role="status" data-testid="give-cancelled">
				<p>{GIVE_COPY.cancelled}</p>
			</div>
		{/if}

		<div class="log-entry__body">
			<h2>{GIVE_COPY.waysTitle}</h2>

			<section id="card" aria-labelledby="card-title">
				<h3 id="card-title">{GIVE_COPY.cardTitle}</h3>
				<GiveCard />
			</section>

			<section id="cash" aria-labelledby="cash-title">
				<h3 id="cash-title">{GIVE_COPY.cashTitle}</h3>
				<p>{GIVE_COPY.cashBody}</p>
			</section>

			<section id="check" aria-labelledby="check-title">
				<h3 id="check-title">{GIVE_COPY.checkTitle}</h3>
				<p>{GIVE_COPY.checkBody}</p>
			</section>

			<section id="tools" aria-labelledby="tools-title">
				<h3 id="tools-title">{GIVE_COPY.toolsTitle}</h3>
				<p>{GIVE_COPY.toolsBody}</p>
				<ContactForm topic={TOOL_DONATION_TOPIC} messageLabel={GIVE_COPY.toolsMessageLabel} />
			</section>

			<section id="fine-print" aria-labelledby="fine-title">
				<h2 id="fine-title">{GIVE_COPY.fineTitle}</h2>
				<p>{GIVE_COPY.fineSeparate}</p>
				<p>{GIVE_COPY.fineTax}</p>
				<p><a href="/refund-policy/">{GIVE_COPY.fineRefund}</a></p>
			</section>

			<!-- A committed picture, so it shows and prints with scripts off.
			     src/lib/saturn-qr.test.ts holds its bytes and its address. It
			     loads eagerly, so a page printed before a scroll prints it. -->
			<figure class="give-qr">
				<img
					class="qr"
					src="/qr/give-saturn.svg"
					alt={GIVE_COPY.qrAlt}
					width="288"
					height="223"
					loading="eager"
					decoding="async"
				/>
				<figcaption>
					<span>{GIVE_COPY.qrCaption}</span>
					<a href="/qr/give-saturn.pdf">{GIVE_COPY.qrPrint}</a>
				</figcaption>
			</figure>
		</div>
	</article>

	<SourceLink routeId="/give" />
</div>
