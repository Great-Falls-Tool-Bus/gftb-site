export type ContactField = 'name' | 'email' | 'message';

export interface ContactFormValues {
	name: string;
	email: string;
	message: string;
	/** Honeypot: people never see or fill this field. */
	website: string;
}

export type ContactFieldErrors = Partial<Record<ContactField, string>>;

export interface ContactPayload {
	name: string;
	email: string;
	message: string;
	website: string;
	altcha?: string;
	/** The give page's tool inquiry (TIN-3818): same route, its own subject. */
	topic?: ContactTopic;
}

/** The one topic the members site's contact route admits. */
export const TOOL_DONATION_TOPIC = 'tool_donation';
export type ContactTopic = typeof TOOL_DONATION_TOPIC;

/** Shared by the contact form and the list signup: one email shape, one home. */
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * The reply address rule of the members site's contact route, character for
 * character (`isPlainReplyAddress` there): one plain address of at most 254
 * characters, with no comma, angle bracket, quote, parenthesis, semicolon,
 * colon, backslash, square bracket, white space or control character. The
 * route puts it in Reply-To only.
 */
export const REPLY_ADDRESS_RE = /^[^\s@,<>"'();:\\[\]]+@[^\s@,<>"'();:\\[\]]+\.[^\s@,<>"'();:\\[\]]+$/;
export const REPLY_ADDRESS_MAX = 254;
// eslint-disable-next-line no-control-regex
const REPLY_ADDRESS_CONTROL_RE = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;

export function isReplyAddress(email: string): boolean {
	return email.length <= REPLY_ADDRESS_MAX && !REPLY_ADDRESS_CONTROL_RE.test(email) && REPLY_ADDRESS_RE.test(email);
}

export function emptyContactValues(): ContactFormValues {
	return { name: '', email: '', message: '', website: '' };
}

export function isHoneypotTripped(values: Pick<ContactFormValues, 'website'>): boolean {
	return values.website.trim().length > 0;
}

export function validateContactForm(values: ContactFormValues): ContactFieldErrors {
	const errors: ContactFieldErrors = {};
	if (!values.name.trim()) errors.name = 'Tell us who you are.';

	const email = values.email.trim();
	if (!email) errors.email = 'We need an email so a keyholder can reply.';
	else if (!isReplyAddress(email)) errors.email = 'That email does not look right. Check it and try again.';

	if (values.message.trim().length < 10) {
		errors.message = 'Add a little more about what you are reaching out about.';
	}
	return errors;
}

export function hasErrors(errors: ContactFieldErrors): boolean {
	return Object.keys(errors).length > 0;
}

export function toContactPayload(values: ContactFormValues, altcha = '', topic?: ContactTopic): ContactPayload {
	const payload: ContactPayload = {
		name: values.name.trim(),
		email: values.email.trim(),
		message: values.message.trim(),
		website: values.website,
	};
	if (altcha) payload.altcha = altcha;
	if (topic) payload.topic = topic;
	return payload;
}

// The contact form and the work session RSVP dialog post to the members
// platform, which mails each keyholder directly (Jess, December 13, 2026:
// "Mail each keyholder directly (Recommended)"). Each address is written out
// whole: the leak scan allows these two members addresses and no bare origin.
/** Where the contact form and the RSVP dialog post. */
export const CONTACT_API_URL = 'https://members.greatfallstoolbus.org/api/contact';
/** Where their proof-of-work widget fetches its challenge. */
export const CONTACT_CHALLENGE_URL = 'https://members.greatfallstoolbus.org/api/contact/challenge';

/** Why a send did not go through, so the form can say what to do next. */
export type ContactFailure =
	| 'invalid-email'
	| 'name'
	| 'message'
	| 'verification'
	| 'rate-limited'
	| 'busy'
	| 'server'
	| 'rejected'
	| 'unreachable'
	| 'timeout';

/**
 * Read a refusal of the members site's contact route, `{ ok: false, error }`.
 * A 400 names what it refused: the proof of work, the email, the name or the
 * message. A 413 is a message that is too long. A 429 is this connection's
 * limit of 10 posts in 15 minutes, or the hourly total for everyone.
 */
export function contactFailureFor(status: number, body: unknown = null): ContactFailure {
	const message =
		body && typeof body === 'object' && 'error' in body && typeof body.error === 'string' ? body.error : '';
	if (status === 400) {
		if (/verif/iu.test(message)) return 'verification';
		if (/email/iu.test(message)) return 'invalid-email';
		if (/^name /iu.test(message)) return 'name';
		if (/^message /iu.test(message)) return 'message';
		return 'rejected';
	}
	if (status === 413) return 'message';
	if (status === 429) return /hour/iu.test(message) ? 'busy' : 'rate-limited';
	if (status >= 500) return 'server';
	return 'rejected';
}

export const CONTACT_FAILURE_COPY: Record<ContactFailure, string> = {
	'invalid-email':
		'The contact service did not accept that email address. Use one plain address with no spaces, commas or brackets.',
	name: 'The contact service did not accept the name. Keep it on one line, 200 characters at most.',
	message: 'The contact service did not accept the message. Keep it to 5000 characters.',
	verification: 'The human check needs to run again. Wait a moment, then try again.',
	'rate-limited': 'Too many messages came from this connection. Try again in 15 minutes.',
	busy: 'The keyholders got many messages this hour. Try again later.',
	server: 'The contact service had a problem on its side. Try again in a few minutes.',
	rejected: 'The contact service did not accept the message.',
	unreachable: 'We could not reach the contact service.',
	timeout: 'The contact service took too long to answer.',
};

/** The field a refusal points at, when it names one. */
export function contactFailureField(failure: ContactFailure): ContactField | null {
	if (failure === 'invalid-email') return 'email';
	return failure === 'name' || failure === 'message' ? failure : null;
}

/** The form handler's challenge route. The list signup alone still uses it. */
export function formsChallengeUrl(endpoint: string): string {
	return `${endpoint.replace(/\/+$/, '')}/api/challenge`;
}

export function buildMailtoHref(to: string, values: ContactFormValues): string {
	const name = values.name.trim();
	const subject = `Tool Bus contact: ${name || 'website visitor'}`;
	const body = `Name: ${name}\nEmail: ${values.email.trim()}\n\n${values.message.trim()}`;
	return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
