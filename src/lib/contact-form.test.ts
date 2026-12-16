import { describe, expect, it } from 'vitest';
import {
	buildMailtoHref,
	CONTACT_API_URL,
	CONTACT_FAILURE_COPY,
	contactFailureField,
	contactFailureFor,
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
			'ada[x]@example.org',
			'ada@[192.0.2.1].example.org',
			'ada\\x@example.org',
			'ada\u0000@example.org',
			'ada\u0085@example.org',
			`${'a'.repeat(250)}@example.org`,
		]) {
			expect(isReplyAddress(bad), bad).toBe(false);
		}
	});

	it('reads each refusal of the members site and gives it its own line', () => {
		const refusal = (status: number, error?: string) => contactFailureFor(status, error ? { ok: false, error } : null);
		expect(refusal(400, 'a valid email is required')).toBe('invalid-email');
		expect(refusal(400, 'name must be 1 to 200 characters')).toBe('name');
		expect(refusal(400, 'name contains a control character')).toBe('name');
		expect(refusal(400, 'message must be 1 to 5000 characters')).toBe('message');
		expect(refusal(400, 'message contains a control character')).toBe('message');
		expect(refusal(400, 'verification required')).toBe('verification');
		expect(refusal(400, 'verification failed')).toBe('verification');
		expect(refusal(400, 'verification already used')).toBe('verification');
		expect(refusal(400, 'unexpected field')).toBe('rejected');
		expect(refusal(400)).toBe('rejected');
		expect(refusal(413, 'payload too large')).toBe('message');
		expect(refusal(429, 'rate limited')).toBe('rate-limited');
		expect(refusal(429, 'too many messages this hour')).toBe('busy');
		expect(refusal(503, 'unavailable')).toBe('server');
		expect(refusal(403, 'origin not allowed')).toBe('rejected');
		expect(contactFailureFor(400, 'not an object')).toBe('rejected');

		const lines = Object.values(CONTACT_FAILURE_COPY);
		expect(new Set(lines).size).toBe(lines.length);
		expect(CONTACT_FAILURE_COPY['rate-limited']).toContain('Try again in 15 minutes');
		expect(CONTACT_FAILURE_COPY.busy).toContain('Try again later');
		expect(contactFailureField('invalid-email')).toBe('email');
		expect(contactFailureField('name')).toBe('name');
		expect(contactFailureField('message')).toBe('message');
		expect(contactFailureField('busy')).toBeNull();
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
