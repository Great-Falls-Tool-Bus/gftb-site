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
}

/** Shared by the contact form and the list signup: one email shape, one home. */
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * The reply address rule of the members site's contact route: one plain
 * address of at most 254 characters, with no comma, angle bracket, quote,
 * parenthesis, semicolon or colon. The route puts it in Reply-To only.
 */
export const REPLY_ADDRESS_RE = /^[^\s@,<>"'();:]+@[^\s@,<>"'();:]+\.[^\s@,<>"'();:]+$/;
export const REPLY_ADDRESS_MAX = 254;

export function isReplyAddress(email: string): boolean {
	return email.length <= REPLY_ADDRESS_MAX && REPLY_ADDRESS_RE.test(email);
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

export function toContactPayload(values: ContactFormValues, altcha = ''): ContactPayload {
	const payload: ContactPayload = {
		name: values.name.trim(),
		email: values.email.trim(),
		message: values.message.trim(),
		website: values.website,
	};
	if (altcha) payload.altcha = altcha;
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
