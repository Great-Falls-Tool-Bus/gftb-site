<script lang="ts">
	import {
		buildMailtoHref,
		CONTACT_API_URL,
		CONTACT_FAILURE_COPY,
		contactFailureField,
		contactFailureFor,
		CONTACT_CHALLENGE_URL,
		emptyContactValues,
		hasErrors,
		isHoneypotTripped,
		toContactPayload,
		validateContactForm,
		type ContactFailure,
		type ContactFieldErrors,
		type ContactFormValues,
		type ContactTopic,
	} from '#lib/contact-form.js';
	import { loadAltchaWidget, resolveAltcha, watchAltcha } from '#lib/altcha-loader.js';
	import { CONTACT_NEXT_STEP, CONTACT_SENT_NEXT_STEP } from '#lib/contact-copy.js';

	// The give page's tool inquiry (TIN-3818) passes its topic and its own
	// question. The contact page passes neither.
	const {
		topic,
		messageLabel = 'What would you like to ask or help with?',
	}: { topic?: ContactTopic; messageLabel?: string } = $props();

	const keyholders = 'keyholders@latoolb.us';
	const requestTimeoutMs = 15_000;
	type Status = 'idle' | 'submitting' | 'success' | 'error';

	let status = $state<Status>('idle');
	let values = $state<ContactFormValues>(emptyContactValues());
	let fieldErrors = $state<ContactFieldErrors>({});
	let submitError = $state('');
	let altchaPayload = $state('');
	let widgetEl = $state<HTMLElement | undefined>();
	const mailtoHref = $derived(buildMailtoHref(keyholders, values));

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

	function focusFirstError() {
		for (const field of ['name', 'email', 'message'] as const) {
			if (fieldErrors[field]) {
				document.getElementById(`contact-${field}`)?.focus();
				return;
			}
		}
	}

	function fail(failure: ContactFailure) {
		status = 'error';
		submitError = CONTACT_FAILURE_COPY[failure];
		const field = contactFailureField(failure);
		if (field) fieldErrors = { [field]: 'Check this and try again.' };
	}

	async function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		submitError = '';
		if (isHoneypotTripped(values)) {
			status = 'success';
			return;
		}

		fieldErrors = validateContactForm(values);
		if (hasErrors(fieldErrors)) {
			focusFirstError();
			return;
		}

		status = 'submitting';
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), requestTimeoutMs);
		try {
			const response = await fetch(CONTACT_API_URL, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(toContactPayload(values, altchaPayload, topic)),
				signal: controller.signal,
			});
			if (!response.ok) {
				// The members site says why it refused. Each reason gets its own line.
				const body: unknown = await response.json().catch(() => null);
				fail(contactFailureFor(response.status, body));
				return;
			}
			status = 'success';
		} catch (error) {
			fail(error instanceof DOMException && error.name === 'AbortError' ? 'timeout' : 'unreachable');
		} finally {
			clearTimeout(timer);
		}
	}

	function retry() {
		status = 'idle';
		submitError = '';
		altchaPayload = '';
		resolveAltcha(widgetEl);
	}
</script>

<!-- NON-ADOPTION RECORD (FR-9, Skeleton audit §a) — do not "fix": these
     inline role="status" / role="alert" notices STAY inline; the v5 Toast
     tier was considered and rejected for this surface. An ephemeral toast is
     a worse fit than an in-place notice for the one async interaction this
     site has (spec §3:118-128 asks for a persistent, readable outcome), and
     the Toast tier is a deferred slice gated behind the forms-relay ruling —
     do not build it early. -->
{#if status === 'success'}
	<div class="form-notice form-notice--success" role="status" aria-live="polite">
		<!-- TODO(jess): success wording. "Thanks — your note is on its way." was
		     stripped (em-dash AI-tell + motion phrase; salvaged from
		     restoration PR-5); the interim states the fact the UI actually
		     knows: the request was accepted. -->
		<h3>Thanks. Your note has been sent.</h3>
		<p>A keyholder will reply to the email address you provided.</p>
		<p>{CONTACT_SENT_NEXT_STEP}</p>
	</div>
{:else}
	<form class="contact-form" method="post" action={CONTACT_API_URL} onsubmit={handleSubmit} novalidate>
		{#if status === 'error'}
			<div class="form-notice form-notice--error" role="alert">
				<p>{submitError} You can retry or <a href={mailtoHref}>send the same note by email</a>.</p>
				<button class="text-button" type="button" onclick={retry}>Try again</button>
			</div>
		{/if}

		<label for="contact-name">Name</label>
		<input
			id="contact-name"
			name="name"
			autocomplete="name"
			bind:value={values.name}
			aria-invalid={fieldErrors.name ? 'true' : undefined}
			aria-describedby={fieldErrors.name ? 'contact-name-error' : undefined}
			required
		/>
		{#if fieldErrors.name}<p id="contact-name-error" class="field-error">{fieldErrors.name}</p>{/if}

		<label for="contact-email">Email</label>
		<input
			id="contact-email"
			name="email"
			type="email"
			autocomplete="email"
			bind:value={values.email}
			aria-invalid={fieldErrors.email ? 'true' : undefined}
			aria-describedby={fieldErrors.email ? 'contact-email-error' : undefined}
			required
		/>
		{#if fieldErrors.email}<p id="contact-email-error" class="field-error">{fieldErrors.email}</p>{/if}

		<label for="contact-message">{messageLabel}</label>
		<textarea
			id="contact-message"
			name="message"
			rows="5"
			bind:value={values.message}
			aria-invalid={fieldErrors.message ? 'true' : undefined}
			aria-describedby={fieldErrors.message ? 'contact-message-error' : undefined}
			required></textarea>
		{#if fieldErrors.message}<p id="contact-message-error" class="field-error">{fieldErrors.message}</p>{/if}

		<div class="honeypot" aria-hidden="true">
			<label for="contact-website">Website (leave blank)</label>
			<input id="contact-website" name="website" tabindex="-1" autocomplete="off" bind:value={values.website} />
		</div>

		<altcha-widget
			bind:this={widgetEl}
			challengeurl={CONTACT_CHALLENGE_URL}
			name="altcha"
			auto="onload"
			label="Human verification"
		></altcha-widget>
		<p class="form-help">
			A private, puzzle-free proof-of-work check runs in your browser before the message goes. If it cannot run, email
			us instead.
		</p>

		<button class="button" type="submit" disabled={status === 'submitting'}>
			{status === 'submitting' ? 'Sending…' : 'Send to keyholders'}
		</button>
		<p>A keyholder reads every message and replies by email, usually within three business days.</p>
		<p>{CONTACT_NEXT_STEP}</p>
		<noscript>
			<p>Email <a href={`mailto:${keyholders}`}>{keyholders}</a> if JavaScript is unavailable.</p>
		</noscript>
	</form>
{/if}
