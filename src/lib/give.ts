// The public give page (TIN-3818; Jess, December 16, 2026: "Yes, anyone can
// give"). Card gifts post to the members site, which makes a Stripe-hosted
// Checkout and answers its address. The site holds no key, no payment and no
// record. Each address is written out whole: the leak scan allows these two
// members addresses and no bare origin.

/** Where the card step posts. */
export const GIVE_CHECKOUT_URL = 'https://members.greatfallstoolbus.org/api/give/checkout';
/** Where its proof-of-work widget fetches its challenge. */
export const GIVE_CHALLENGE_URL = 'https://members.greatfallstoolbus.org/api/give/challenge';

/** Whole dollars, the members site's rule (`$lib/server/give/amount.ts` there). */
export const GIFT_MIN_DOLLARS = 5;
export const GIFT_MAX_DOLLARS = 500;
/** The preset buttons. Jess ratified the figures on December 16, 2026. */
export const GIFT_PRESETS = [10, 20, 50] as const;

/** The amount as whole dollars, or null when it is outside the rule. */
export function giftDollars(text: string): number | null {
	const trimmed = text.trim();
	if (!/^\d{1,4}$/u.test(trimmed)) return null;
	const dollars = Number(trimmed);
	return dollars >= GIFT_MIN_DOLLARS && dollars <= GIFT_MAX_DOLLARS ? dollars : null;
}

export interface GivePayload {
	amount: number;
	website: string;
	altcha?: string;
}

export function toGivePayload(amount: number, website: string, altcha = ''): GivePayload {
	const payload: GivePayload = { amount, website };
	if (altcha) payload.altcha = altcha;
	return payload;
}

/** Why the card step did not go on to Stripe. */
export type GiveFailure =
	'amount' | 'verification' | 'rate-limited' | 'address-limit' | 'busy' | 'closed' | 'unreachable' | 'timeout';

/** Read a refusal of the members site's give route, `{ ok: false, error }`. */
export function giveFailureFor(status: number, body: unknown = null): GiveFailure {
	const message =
		body && typeof body === 'object' && 'error' in body && typeof body.error === 'string' ? body.error : '';
	if (status === 400) return /^amount /iu.test(message) ? 'amount' : 'verification';
	if (status === 429) {
		// The address limit lasts an hour, so it gets its own line.
		if (message === 'address limit reached') return 'address-limit';
		return /hour/iu.test(message) ? 'busy' : 'rate-limited';
	}
	if (status === 404 || status === 503) return 'closed';
	return 'unreachable';
}

/** Whether the members site takes card gifts now. */
export type CardGiving = 'open' | 'closed' | 'unreachable';

/**
 * Ask the members site whether card giving is open. `get` requests the give
 * challenge in the given mode. Open, that route answers with the cross-origin
 * header, so the page can read it. While the members give switch is closed,
 * the route answers 404 with no such header: the browser hides the answer and
 * the request rejects exactly as it does when the network is down. A second
 * request in no-cors mode tells the two apart. It resolves when the members
 * site answered anything at all and rejects when nothing answered.
 */
export async function cardGivingState(
	get: (mode: 'cors' | 'no-cors') => Promise<{ readonly status: number }>,
): Promise<CardGiving> {
	try {
		const answer = await get('cors');
		return answer.status === 404 || answer.status === 503 ? 'closed' : 'open';
	} catch {
		try {
			await get('no-cors');
			return 'closed';
		} catch {
			return 'unreachable';
		}
	}
}

/** The Stripe page the members site answered, or null when the answer is not one. */
export function checkoutUrlFrom(body: unknown): string | null {
	if (!body || typeof body !== 'object' || !('url' in body) || typeof body.url !== 'string') return null;
	try {
		const url = new URL(body.url);
		return url.protocol === 'https:' && url.hostname === 'checkout.stripe.com' ? url.href : null;
	} catch {
		return null;
	}
}

/** What the page says after Stripe sends the giver back, read from `?gift=`. */
export type GiftReturn = 'thanks' | 'cancelled' | null;

export function giftReturnFrom(search: string): GiftReturn {
	const value = new URLSearchParams(search).get('gift');
	return value === 'thanks' || value === 'cancelled' ? value : null;
}

/** The widget surface the card step uses. */
interface ProofWidget {
	readonly payload?: string;
	solve?: () => unknown;
	addEventListener: EventTarget['addEventListener'];
	removeEventListener: EventTarget['removeEventListener'];
}

/**
 * Start the widget's proof of work. The widget script loads after the page,
 * so a visitor can act before `altcha-widget` is defined and has no `solve`
 * yet. Then the solve waits for the definition.
 */
export function startProofWhenReady(
	widget: Pick<ProofWidget, 'solve'> | undefined,
	registry: Pick<CustomElementRegistry, 'whenDefined'> | undefined = globalThis.customElements,
): void {
	if (!widget) return;
	if (typeof widget.solve === 'function') {
		widget.solve();
		return;
	}
	void registry?.whenDefined('altcha-widget').then(() => widget.solve?.());
}

/**
 * Start the card step's proof of work now and wait for it. The widget does not
 * start at page load (`auto="off"`), so no request reaches the members site
 * until the visitor acts. Resolves to the proof, or to an empty string when
 * the widget errs or `timeoutMs` passes: the post then goes without one and
 * the members site says why.
 */
export function proofFor(widget: ProofWidget | undefined, timeoutMs: number): Promise<string> {
	if (!widget) return Promise.resolve('');
	if (widget.payload) return Promise.resolve(widget.payload);
	return new Promise((resolve) => {
		const done = (payload: string) => {
			clearTimeout(timer);
			widget.removeEventListener('statechange', onState);
			resolve(payload);
		};
		const onState = (event: Event) => {
			const detail = (event as CustomEvent<{ state?: string; payload?: string }>).detail;
			if (detail?.state === 'verified') done(detail.payload ?? widget.payload ?? '');
			else if (detail?.state === 'error') done('');
		};
		const timer = setTimeout(() => done(''), timeoutMs);
		widget.addEventListener('statechange', onState);
		startProofWhenReady(widget);
	});
}
