<script lang="ts">
	// The card step of the public give page. The browser posts the
	// amount and an ALTCHA proof to the members site, which makes a Stripe-hosted
	// Checkout and answers its address. This component then sends the browser
	// there. No card field exists on this site. The members site refuses with
	// 404 while its switch is closed and with 503 while card giving is not
	// open, and the component says so. The closed 404 carries no cross-origin
	// header, so the browser reports it as a failed request: failureAfterNoAnswer
	// in #lib/give.js tells it from a network that is down.
	//
	// The proof of work starts when the visitor first focuses the form, or at
	// the latest on submit, never at page load. So opening the page sends
	// nothing to the members site, and a closed members switch shows no error
	// until the visitor acts.
	import {
		checkoutUrlFrom,
		failureAfterNoAnswer,
		GIFT_PRESETS,
		giftDollars,
		giveFailureFor,
		GIVE_CHALLENGE_URL,
		GIVE_CHECKOUT_URL,
		proofFor,
		startProofWhenReady,
		toGivePayload,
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
	let formEl = $state<HTMLFormElement | undefined>();
	let proofStarted = false;

	// A visitor can focus the form before the page hydrates, when no focus
	// handler is attached yet. Start the proof then too.
	onMount(() => {
		if (formEl?.contains(document.activeElement)) startProof();
	});

	const dollars = $derived(preset === 'other' ? giftDollars(other) : giftDollars(preset));

	$effect(() => {
		loadAltchaWidget();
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
				// No readable answer: a closed members switch, or no network.
				fail(
					await failureAfterNoAnswer(() =>
						fetch(GIVE_CHALLENGE_URL, {
							mode: 'no-cors',
							cache: 'no-store',
							signal: AbortSignal.timeout(requestTimeoutMs),
						}),
					),
				);
			}
		} finally {
			clearTimeout(timer);
		}
	}
</script>

<form
	bind:this={formEl}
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
<noscript><p>{GIVE_COPY.cardNoScript}</p></noscript>
