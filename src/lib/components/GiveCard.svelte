<script lang="ts">
	// The card step of the public give page. The browser posts the
	// amount and an ALTCHA proof to the members site, which makes a Stripe-hosted
	// Checkout and answers its address. This component then sends the browser
	// there. No card field exists on this site. The members site refuses with
	// 404 while its switch is closed and with 503 while card giving is not
	// open, and the component says so. The closed 404 carries no cross-origin
	// header, so the browser reports it as a failed request: cardGivingState
	// in #lib/give.js tells it from a network that is down.
	//
	// After the page loads, the component asks the members site once whether
	// card giving is open. Closed, it shows the closed line in place of the form
	// and its check box, so a visitor fills in nothing first and the widget never
	// loads. The card lead and the recipient line show only while it is open.
	// Without script the page cannot ask, so the served HTML has no form and
	// its noscript line says card giving needs JavaScript, which is true whether
	// card giving is open or closed.
	//
	// The proof of work starts when the visitor first focuses the form, or at
	// the latest on submit, never at page load.
	import {
		cardGivingState,
		checkoutUrlFrom,
		GIFT_PRESETS,
		giftDollars,
		giveFailureFor,
		GIVE_CHALLENGE_URL,
		GIVE_CHECKOUT_URL,
		proofFor,
		startProofWhenReady,
		toGivePayload,
		type CardGiving,
		type GiveFailure,
	} from '#lib/give.js';
	import { GIVE_COPY, GIVE_FAILURE_COPY } from '#lib/give-copy.js';
	import { loadAltchaWidget, resolveAltcha, watchAltcha } from '#lib/altcha-loader.js';
	import { onMount } from 'svelte';

	const requestTimeoutMs = 15_000;
	type Status = 'idle' | 'submitting' | 'error';

	let status = $state<Status>('idle');
	let preset = $state<string>(String(GIFT_PRESETS[1]));
	let other = $state('');
	let website = $state('');
	let failure = $state<GiveFailure | null>(null);
	let altchaPayload = $state('');
	let widgetEl = $state<HTMLElement | undefined>();
	let proofStarted = false;

	// 'checking' until the members site has answered the one question.
	let giving = $state<'checking' | CardGiving>('checking');

	function askMembers(): Promise<CardGiving> {
		return cardGivingState((mode) =>
			fetch(GIVE_CHALLENGE_URL, { mode, cache: 'no-store', signal: AbortSignal.timeout(requestTimeoutMs) }),
		);
	}

	onMount(() => {
		void askMembers().then((answer) => {
			giving = answer;
		});
	});

	const dollars = $derived(preset === 'other' ? giftDollars(other) : giftDollars(preset));

	$effect(() => {
		if (giving === 'open') loadAltchaWidget();
	});

	$effect(() => {
		const element = widgetEl;
		if (!element) return;
		return watchAltcha(element, (payload) => {
			altchaPayload = payload;
		});
	});

	function startProof() {
		if (proofStarted) return;
		proofStarted = true;
		startProofWhenReady(widgetEl as (HTMLElement & { solve?: () => unknown }) | undefined);
	}

	function fail(next: GiveFailure) {
		status = 'error';
		failure = next;
		// A closed answer puts the closed line in place of the form.
		if (next === 'closed') giving = 'closed';
		altchaPayload = '';
		resolveAltcha(widgetEl);
	}

	async function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		failure = null;
		if (dollars === null) {
			fail('amount');
			document.getElementById('give-other')?.focus();
			return;
		}
		status = 'submitting';
		proofStarted = true;
		const proof = altchaPayload || (await proofFor(widgetEl, requestTimeoutMs));
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), requestTimeoutMs);
		try {
			const response = await fetch(GIVE_CHECKOUT_URL, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(toGivePayload(dollars, website, proof)),
				signal: controller.signal,
			});
			const body: unknown = await response.json().catch(() => null);
			if (!response.ok) {
				fail(giveFailureFor(response.status, body));
				return;
			}
			const url = checkoutUrlFrom(body);
			if (!url) {
				fail('unreachable');
				return;
			}
			window.location.assign(url);
		} catch (error) {
			if (error instanceof DOMException && error.name === 'AbortError') {
				fail('timeout');
			} else {
				// No readable answer. Ask again whether card giving is open: an
				// open switch and a dead network both read as unreachable.
				fail((await askMembers()) === 'closed' ? 'closed' : 'unreachable');
			}
		} finally {
			clearTimeout(timer);
		}
	}
</script>

{#if giving === 'open'}
	<p>{GIVE_COPY.cardBody}</p>
	<p data-testid="give-recipient">{GIVE_COPY.cardRecipient}</p>
	<form
		class="contact-form give-card"
		data-testid="give-card"
		onsubmit={handleSubmit}
		onfocusin={startProof}
		novalidate
	>
		{#if status === 'error' && failure}
			<div id="give-card-error" class="form-notice form-notice--error" role="alert" data-testid="give-card-error">
				<p>{GIVE_FAILURE_COPY[failure]}</p>
			</div>
		{/if}

		<fieldset class="give-amounts">
			<legend>{GIVE_COPY.cardAmountLegend}</legend>
			{#each GIFT_PRESETS as amount (amount)}
				<label class="give-amount">
					<input type="radio" name="give-amount" value={String(amount)} bind:group={preset} />
					${amount}
				</label>
			{/each}
			<label class="give-amount">
				<input type="radio" name="give-amount" value="other" bind:group={preset} />
				Other
			</label>
		</fieldset>

		{#if preset === 'other'}
			<label for="give-other">{GIVE_COPY.cardOtherLabel}</label>
			<input
				id="give-other"
				name="amount"
				inputmode="numeric"
				pattern="[0-9]*"
				bind:value={other}
				aria-invalid={failure === 'amount' ? 'true' : undefined}
				aria-describedby={failure === 'amount' ? 'give-card-error' : undefined}
			/>
		{/if}

		<div class="honeypot" aria-hidden="true">
			<label for="give-website">Website (leave blank)</label>
			<input id="give-website" name="website" tabindex="-1" autocomplete="off" bind:value={website} />
		</div>

		<altcha-widget
			bind:this={widgetEl}
			challengeurl={GIVE_CHALLENGE_URL}
			name="altcha"
			auto="off"
			label="Human verification"
		></altcha-widget>

		<button class="button" type="submit" disabled={status === 'submitting'}>
			{status === 'submitting' ? GIVE_COPY.cardBusy : GIVE_COPY.cardButton}
		</button>
	</form>
{:else if giving === 'closed'}
	<p data-testid="give-card-closed">{GIVE_FAILURE_COPY.closed}</p>
{:else if giving === 'unreachable'}
	<p data-testid="give-card-unreachable">{GIVE_FAILURE_COPY.unreachable}</p>
{/if}
<noscript><p>{GIVE_COPY.cardNoScript}</p></noscript>
