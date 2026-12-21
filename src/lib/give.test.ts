import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { toContactPayload, TOOL_DONATION_TOPIC } from './contact-form';
import {
	cardGivingState,
	checkoutUrlFrom,
	GIFT_MAX_DOLLARS,
	GIFT_MIN_DOLLARS,
	GIFT_PRESETS,
	giftDollars,
	giftReturnFrom,
	giveFailureFor,
	GIVE_CHALLENGE_URL,
	GIVE_CHECKOUT_URL,
	proofFor,
	startProofWhenReady,
	toGivePayload,
} from './give';
import { GIVE_COPY, GIVE_FAILURE_COPY } from './give-copy';
import { membershipCopyViolations, sentences, visibleSourceText } from './membership-copy';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (relative: string) => readFileSync(path.join(ROOT, relative), 'utf8');
const ALL_COPY = [...Object.values(GIVE_COPY), ...Object.values(GIVE_FAILURE_COPY)];

describe('the give page flag', () => {
	it('imports the page only behind the build-time constant', () => {
		const load = read('src/routes/give/+page.ts');
		expect(load).toContain("const givePage = __GIVE_PAGE__ ? () => import('#lib/components/GivePage.svelte') : null;");
		// The route's own component holds no copy and no give import.
		expect(read('src/routes/give/+page.svelte')).not.toMatch(/give-copy|#lib\/give|GiveCard/u);
	});

	// The committed //:build leaving PUBLIC_GIVE_PAGE unset is held by
	// scripts/test-bazel-cutover-contracts.py, which reads BUILD.bazel.
	it('is read from exactly PUBLIC_GIVE_PAGE=1', () => {
		expect(read('vite.config.ts')).toContain("__GIVE_PAGE__: JSON.stringify(process.env.PUBLIC_GIVE_PAGE === '1')");
	});

	it('links the page from the footer and the sitemap, and only in a build that has it', () => {
		expect(read('src/lib/nav-items.ts')).toMatch(
			/\.\.\.\(GIVE_PAGE_BUILT\s*\?\s*\[\s*\{\s*label: 'Give',\s*href: '\/give\/',[^}]*footerGroup: 'Get involved' as const\s*\}\s*,?\s*\]\s*:\s*\[\]\)/u,
		);
		expect(read('src/lib/nav-items.ts')).toContain(
			"const GIVE_PAGE_BUILT: boolean = typeof __GIVE_PAGE__ === 'undefined' ? false : __GIVE_PAGE__ === true;",
		);
		expect(read('src/routes/sitemap.xml/+server.ts')).toContain("if (__GIVE_PAGE__) pages.push('/give/');");
		// The header, the home page and the join page each hold one Give link,
		// inside a block the same constant opens, so a build without the page
		// links to it from nowhere. The Contribute menu holds none.
		const guarded = /\{#if GIVE_PAGE_BUILT\}[\s\S]*?\{\/if\}/gu;
		const literal = /["'`/]give\//u;
		for (const source of ['src/routes/+layout.svelte', 'src/routes/+page.svelte', 'src/routes/join/+page.svelte']) {
			const blocks = read(source).match(guarded) ?? [];
			expect(blocks, source).toHaveLength(1);
			expect((blocks[0] ?? '').match(/href="\/give\/"/gu) ?? [], source).toHaveLength(1);
			expect(read(source).replace(guarded, ''), source).not.toMatch(literal);
		}
		expect(read('src/lib/components/ContributeMenu.svelte')).not.toMatch(literal);
	});

	it('words the Give links without pressure and without the word the copy rule refuses', () => {
		for (const source of ['src/routes/+layout.svelte', 'src/routes/+page.svelte', 'src/routes/join/+page.svelte']) {
			for (const block of read(source).match(/\{#if GIVE_PAGE_BUILT\}[\s\S]*?\{\/if\}/gu) ?? []) {
				const text = visibleSourceText(block);
				expect(text, source).not.toMatch(/donat/iu);
				expect(membershipCopyViolations(text), source).toEqual([]);
			}
		}
	});
});

describe('the gift amount', () => {
	it('matches the members site rule and the presets sit inside it', () => {
		expect([GIFT_MIN_DOLLARS, GIFT_MAX_DOLLARS]).toEqual([5, 500]);
		for (const preset of GIFT_PRESETS) expect(giftDollars(String(preset))).toBe(preset);
	});

	it.each([['4'], ['501'], ['0'], ['12.50'], ['1e2'], ['-5'], [''], ['ten'], ['00005000']])('refuses %j', (text) => {
		expect(giftDollars(text)).toBeNull();
	});

	it('accepts whole dollars with spaces around', () => {
		expect(giftDollars(' 25 ')).toBe(25);
	});
});

describe('the card step', () => {
	it('posts to the two members give routes only', () => {
		expect(GIVE_CHECKOUT_URL).toBe('https://members.greatfallstoolbus.org/api/give/checkout');
		expect(GIVE_CHALLENGE_URL).toBe('https://members.greatfallstoolbus.org/api/give/challenge');
	});

	it('sends the amount, the honeypot and the proof, and nothing about the giver', () => {
		expect(toGivePayload(20, '', 'proof')).toEqual({ amount: 20, website: '', altcha: 'proof' });
		expect(toGivePayload(20, '')).toEqual({ amount: 20, website: '' });
	});

	it('follows only a Stripe Checkout address', () => {
		expect(checkoutUrlFrom({ ok: true, url: 'https://checkout.stripe.com/c/pay/cs_test_x' })).toBe(
			'https://checkout.stripe.com/c/pay/cs_test_x',
		);
		for (const body of [
			{ ok: true, url: 'https://evil.example.invalid/c/pay' },
			{ ok: true, url: 'http://checkout.stripe.com/c/pay' },
			{ ok: true, url: 'https://checkout.stripe.com.evil.example.invalid/' },
			{ ok: true, url: 'javascript:alert(1)' },
			{ ok: true },
			null,
		]) {
			expect(checkoutUrlFrom(body), JSON.stringify(body)).toBeNull();
		}
	});

	it.each([
		[400, { error: 'amount must be whole dollars from 5 to 500' }, 'amount'],
		[400, { error: 'verification failed' }, 'verification'],
		[400, { error: 'verification already used' }, 'verification'],
		[429, { error: 'rate limited' }, 'rate-limited'],
		[429, { error: 'address limit reached' }, 'address-limit'],
		[429, { error: 'too many gifts this hour' }, 'busy'],
		[404, null, 'closed'],
		[503, { error: 'card giving unavailable' }, 'closed'],
		[500, null, 'unreachable'],
	])('reads %i %j as %s', (status, body, failure) => {
		expect(giveFailureFor(status, body)).toBe(failure);
	});

	it.each([
		['rate limited', 'Too many tries from this connection. Wait a few minutes and try again.'],
		['address limit reached', 'Too many tries from this connection. Try again in an hour.'],
		['too many gifts this hour', 'Card giving is busy this hour. Try again later, or give by cash or check.'],
	])('shows the true wait for a 429 that says %j', (error, line) => {
		expect(GIVE_FAILURE_COPY[giveFailureFor(429, { ok: false, error })]).toBe(line);
	});

	it('asks the members site whether card giving is open', async () => {
		const hidden = () => Promise.reject(new TypeError('Failed to fetch'));
		const modes: string[] = [];
		const ask = (cors: () => Promise<{ status: number }>, noCors: () => Promise<{ status: number }>) =>
			cardGivingState((mode) => {
				modes.push(mode);
				return mode === 'cors' ? cors() : noCors();
			});
		// Open: the challenge is readable. No second request is made.
		expect(await ask(() => Promise.resolve({ status: 200 }), hidden)).toBe('open');
		expect(modes).toEqual(['cors']);
		// A readable 429 still comes from an open route.
		expect(await ask(() => Promise.resolve({ status: 429 }), hidden)).toBe('open');
		// Closed, as the members site answers today: 404 with no cross-origin header.
		expect(await ask(hidden, () => Promise.resolve({ status: 0 }))).toBe('closed');
		expect(await ask(() => Promise.resolve({ status: 404 }), hidden)).toBe('closed');
		expect(await ask(() => Promise.resolve({ status: 503 }), hidden)).toBe('closed');
		// Nothing answered at all.
		expect(await ask(hidden, hidden)).toBe('unreachable');
		expect(GIVE_FAILURE_COPY.closed).toBe('Card giving is not open yet. Cash, check and tools work today.');
		expect(GIVE_FAILURE_COPY.unreachable).toBe('The members site could not be reached. Try again in a moment.');
	});

	it('says a card gift is possible only while card giving is open', () => {
		const card = read('src/lib/components/GiveCard.svelte');
		const open = card.slice(card.indexOf("{#if giving === 'open'}"), card.indexOf("{:else if giving === 'closed'}"));
		const rest = card.slice(card.indexOf("{:else if giving === 'closed'}"));
		for (const line of ['{GIVE_COPY.cardBody}', '{GIVE_COPY.cardRecipient}', 'GIVE_COPY.cardButton']) {
			expect(open, line).toContain(line);
			expect(rest, line).not.toContain(line);
		}
		// Scripts off: the JavaScript line, which is true open or closed.
		expect(rest).toContain('<noscript><p>{GIVE_COPY.cardNoScript}</p></noscript>');
		expect(read('src/lib/components/GivePage.svelte')).not.toMatch(/cardBody|cardRecipient|cardNoScript/u);
	});

	it('reads the Stripe return', () => {
		expect(giftReturnFrom('?gift=thanks')).toBe('thanks');
		expect(giftReturnFrom('?gift=cancelled')).toBe('cancelled');
		expect(giftReturnFrom('?gift=other')).toBeNull();
		expect(giftReturnFrom('')).toBeNull();
	});
});

describe('the tool donation inquiry', () => {
	it('is a contact post with its topic', () => {
		const values = { name: ' Visitor ', email: 'visitor@example.invalid', message: 'A drill press', website: '' };
		expect(toContactPayload(values, 'proof', TOOL_DONATION_TOPIC)).toEqual({
			name: 'Visitor',
			email: 'visitor@example.invalid',
			message: 'A drill press',
			website: '',
			altcha: 'proof',
			topic: 'tool_donation',
		});
		expect(toContactPayload(values)).not.toHaveProperty('topic');
	});
});

describe('the give copy', () => {
	it('keeps the house copy rules', () => {
		for (const text of ALL_COPY) {
			expect(text, text).not.toContain(String.fromCodePoint(0x2014));
			expect(text, text).not.toMatch(new RegExp(`\\s${String.fromCodePoint(0x2013)}\\s|\\s--\\s`, 'u'));
			for (const sentence of sentences(text)) expect(sentence, sentence).not.toMatch(/;/u);
		}
	});

	it('makes no tax, status, recipient or address claim', () => {
		const claim =
			/\b(?:nonprofit|non-profit|charit\w*|501|LLC|corporation|EIN|registered|payable to|P\.?O\.? Box|street|donat\w*)\b/iu;
		for (const text of ALL_COPY) expect(text, text).not.toMatch(claim);
		// The one tax sentence promises nothing, and no other sentence names tax.
		expect(GIVE_COPY.fineTax).toBe('The Tool Bus makes no promise that a gift is tax deductible.');
		for (const text of ALL_COPY.filter((text) => text !== GIVE_COPY.fineTax)) {
			expect(text, text).not.toMatch(/\btax|deductib/iu);
		}
	});

	it('names the recipient and the merchant of a card gift, by first name only', () => {
		// Decision 0026 section 3 item 3. The full merchant name is Jess's to give.
		expect(GIVE_COPY.cardRecipient).toMatch(/\bJess is the recipient and the merchant\./u);
		expect(GIVE_COPY.cardRecipient).not.toMatch(/Jess\s+[A-Z]/u);
		expect(read('src/lib/components/GiveCard.svelte')).toContain('{GIVE_COPY.cardRecipient}');
	});

	it('never ties membership to money on the page', () => {
		for (const text of ALL_COPY) expect(membershipCopyViolations(text), text).toEqual([]);
		for (const source of ['src/lib/components/GivePage.svelte', 'src/lib/components/GiveCard.svelte']) {
			expect(membershipCopyViolations(visibleSourceText(read(source))), source).toEqual([]);
		}
		expect(GIVE_COPY.lead).toMatch(/never changes anyone’s membership/u);
	});

	it('says nothing on the return line that an unchecked link could make false', () => {
		// Anyone can open ?gift=thanks: the line claims no payment and no receipt.
		expect(GIVE_COPY.thanks).not.toMatch(/receipt|has your payment|was received|charged/iu);
	});
});

describe('proofFor', () => {
	class FakeWidget extends EventTarget {
		payload = '';
		solve = vi.fn();
		emit(state: string, payload = '') {
			this.dispatchEvent(new CustomEvent('statechange', { detail: { state, payload } }));
		}
	}

	it('answers a proof already made without starting another', async () => {
		const widget = new FakeWidget();
		widget.payload = 'made';
		expect(await proofFor(widget, 1_000)).toBe('made');
		expect(widget.solve).not.toHaveBeenCalled();
	});

	it('starts the widget and waits for it to verify', async () => {
		const widget = new FakeWidget();
		const proof = proofFor(widget, 1_000);
		expect(widget.solve).toHaveBeenCalledTimes(1);
		widget.emit('verifying');
		widget.emit('verified', 'fresh');
		expect(await proof).toBe('fresh');
	});

	it('answers no proof on an error, a timeout or no widget', async () => {
		const failing = new FakeWidget();
		const errored = proofFor(failing, 1_000);
		failing.emit('error');
		expect(await errored).toBe('');
		expect(await proofFor(new FakeWidget(), 5)).toBe('');
		expect(await proofFor(undefined, 5)).toBe('');
	});
});

describe('startProofWhenReady', () => {
	it('solves at once when the widget is defined', () => {
		const solve = vi.fn();
		startProofWhenReady({ solve }, { whenDefined: vi.fn() });
		expect(solve).toHaveBeenCalledTimes(1);
	});

	it('waits for the widget definition when the visitor acts first', async () => {
		let define: () => void = () => {};
		const defined = new Promise<CustomElementConstructor>((resolve) => {
			define = () => resolve((() => {}) as unknown as CustomElementConstructor);
		});
		const widget: { solve?: () => unknown } = {};
		const whenDefined = vi.fn(() => defined);
		startProofWhenReady(widget, { whenDefined });
		expect(whenDefined).toHaveBeenCalledWith('altcha-widget');
		const solve = vi.fn();
		widget.solve = solve;
		define();
		await defined;
		await Promise.resolve();
		expect(solve).toHaveBeenCalledTimes(1);
	});
});
