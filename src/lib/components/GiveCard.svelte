<script lang="ts">
	// The card step of the public give page (TIN-3818). The browser posts the
	// amount and an ALTCHA proof to the members site, which makes a Stripe-hosted
	// Checkout and answers its address. This component then sends the browser
	// there. No card field exists on this site. The members site refuses with
	// 404 while its switch is closed and with 503 while card giving is not
	// open, and the component says so.
	import {
		checkoutUrlFrom,
		GIFT_MAX_DOLLARS,
		GIFT_MIN_DOLLARS,
		GIFT_PRESETS,
		giftDollars,
		giveFailureFor,
		GIVE_CHALLENGE_URL,
		GIVE_CHECKOUT_URL,
		toGivePayload,
		type GiveFailure,
	} from '#lib/give.js';
	import { GIVE_COPY, GIVE_FAILURE_COPY } from '#lib/give-copy.js';
	import { loadAltchaWidget, resolveAltcha, watchAltcha } from '#lib/altcha-loader.js';

	const requestTimeoutMs = 15_000;
	type Status = 'idle' | 'submitting' | 'error';

	let status = $state<Status>('idle');
	let preset = $state<string>(String(GIFT_PRESETS[1]));
	let other = $state('');
	let website = $state('');
	let failure = $state<GiveFailure | null>(null);
	let altchaPayload = $state('');
	let widgetEl = $state<HTMLElement | undefined>();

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
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), requestTimeoutMs);
		try {
			const response = await fetch(GIVE_CHECKOUT_URL, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(toGivePayload(dollars, website, altchaPayload)),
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
			fail(error instanceof DOMException && error.name === 'AbortError' ? 'timeout' : 'unreachable');
		} finally {
			clearTimeout(timer);
		}
	}
</script>

<form class="contact-form give-card" data-testid="give-card" onsubmit={handleSubmit} novalidate>
	{#if status === 'error' && failure}
		<div class="form-notice form-notice--error" role="alert" data-testid="give-card-error">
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
			min={GIFT_MIN_DOLLARS}
			max={GIFT_MAX_DOLLARS}
			bind:value={other}
			aria-invalid={failure === 'amount' ? 'true' : undefined}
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
		auto="onload"
		label="Human verification"
	></altcha-widget>

	<button class="button" type="submit" disabled={status === 'submitting'}>
		{status === 'submitting' ? GIVE_COPY.cardBusy : GIVE_COPY.cardButton}
	</button>
</form>
<noscript><p>{GIVE_COPY.cardNoScript}</p></noscript>
