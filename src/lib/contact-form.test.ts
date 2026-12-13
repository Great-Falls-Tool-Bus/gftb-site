import { describe, expect, it } from 'vitest';
import {
	buildMailtoHref,
	CONTACT_API_URL,
	CONTACT_CHALLENGE_URL,
	formsChallengeUrl,
	isReplyAddress,
	emptyContactValues,
	hasErrors,
	isHoneypotTripped,
	toContactPayload,
	validateContactForm,
	type ContactFormValues,
} from './contact-form';

const values = (overrides: Partial<ContactFormValues> = {}): ContactFormValues => ({
	name: 'Ada',
	email: 'ada@example.org',
	message: 'I would like to help repair tools.',
	website: '',
	...overrides,
});

describe('contact form decisions', () => {
	it('accepts a human-shaped form and silently detects the honeypot', () => {
		expect(hasErrors(validateContactForm(values()))).toBe(false);
		expect(isHoneypotTripped(values())).toBe(false);
		expect(isHoneypotTripped(values({ website: 'https://spam.example' }))).toBe(true);
	});

	it('reports all visible field errors', () => {
		expect(validateContactForm(values({ name: '', email: 'bad', message: 'short' }))).toEqual({
			name: 'Tell us who you are.',
			email: 'That email does not look right. Check it and try again.',
			message: 'Add a little more about what you are reaching out about.',
		});
	});

	it('trims the payload and attaches a solved proof only when present', () => {
		expect(toContactPayload(values({ name: ' Ada ', email: ' ada@example.org ' }))).toEqual({
			name: 'Ada',
			email: 'ada@example.org',
			message: 'I would like to help repair tools.',
			website: '',
		});
		expect(toContactPayload(values(), 'proof').altcha).toBe('proof');
	});

	it('posts to the members site and keeps the form handler challenge for the list signup', () => {
		expect(CONTACT_API_URL).toBe('https://members.greatfallstoolbus.org/api/contact');
		expect(CONTACT_CHALLENGE_URL).toBe('https://members.greatfallstoolbus.org/api/contact/challenge');
		expect(formsChallengeUrl('https://forms.latoolb.us///')).toBe('https://forms.latoolb.us/api/challenge');
	});

	it('accepts only the plain reply address the members site accepts', () => {
		expect(isReplyAddress('ada@example.org')).toBe(true);
		for (const bad of [
			'ada@example.org, bob@example.org',
			'Ada <ada@example.org>',
			'"ada"@example.org',
			'ada(x)@example.org',
			'ada;@example.org',
			'ada:x@example.org',
			"o'hara@example.org",
			'ada @example.org',
			`${'a'.repeat(250)}@example.org`,
		]) {
			expect(isReplyAddress(bad), bad).toBe(false);
		}
	});

	it('provides an equivalent email fallback', () => {
		const href = buildMailtoHref('keyholders@latoolb.us', values());
		expect(href).toContain('mailto:keyholders@latoolb.us?');
		expect(decodeURIComponent(href)).toContain('I would like to help repair tools.');
	});

	it('seeds a blank form', () => {
		expect(emptyContactValues()).toEqual({ name: '', email: '', message: '', website: '' });
	});
});
