import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { toContactPayload, TOOL_DONATION_TOPIC } from './contact-form';
import {
	checkoutUrlFrom,
	GIFT_MAX_DOLLARS,
	GIFT_MIN_DOLLARS,
	GIFT_PRESETS,
	giftDollars,
	giftReturnFrom,
	giveFailureFor,
	GIVE_CHALLENGE_URL,
	GIVE_CHECKOUT_URL,
	toGivePayload,
} from './give';
import { GIVE_COPY, GIVE_FAILURE_COPY } from './give-copy';
import { GIVE_PAGE_ENABLED } from './give-flag';
import { membershipCopyViolations, sentences, visibleSourceText } from './membership-copy';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (relative: string) => readFileSync(path.join(ROOT, relative), 'utf8');
const ALL_COPY = [...Object.values(GIVE_COPY), ...Object.values(GIVE_FAILURE_COPY)];

describe('the give page flag', () => {
	it('is off outside a build that sets it', () => {
		expect(GIVE_PAGE_ENABLED).toBe(false);
	});

	it('is read from exactly PUBLIC_GIVE_PAGE=1 and the committed build leaves it unset', () => {
		expect(read('vite.config.ts')).toContain("__GIVE_PAGE__: JSON.stringify(process.env.PUBLIC_GIVE_PAGE === '1')");
		const build = /js_run_binary\(\s*name = "build",[\s\S]*?\n\)/u.exec(read('BUILD.bazel'))?.[0] ?? '';
		expect(build).toContain('name = "build"');
		expect(build).not.toContain('PUBLIC_GIVE_PAGE');
	});

	it('links the page from nowhere while it is closed', () => {
		for (const source of [
			'src/routes/+layout.svelte',
			'src/routes/+page.svelte',
			'src/routes/join/+page.svelte',
			'src/lib/nav-items.ts',
			'src/lib/components/ContributeMenu.svelte',
			'src/routes/sitemap.xml/+server.ts',
		]) {
			expect(read(source), source).not.toMatch(/["'`/]give\//u);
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
		[429, { error: 'too many gifts this hour' }, 'busy'],
		[404, null, 'closed'],
		[503, { error: 'card giving unavailable' }, 'closed'],
		[500, null, 'unreachable'],
	])('reads %i %j as %s', (status, body, failure) => {
		expect(giveFailureFor(status, body)).toBe(failure);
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

	it('never ties membership to money on the page', () => {
		for (const text of ALL_COPY) expect(membershipCopyViolations(text), text).toEqual([]);
		expect(membershipCopyViolations(visibleSourceText(read('src/routes/give/+page.svelte')))).toEqual([]);
		expect(GIVE_COPY.lead).toMatch(/never changes anyone’s membership/u);
	});
});
