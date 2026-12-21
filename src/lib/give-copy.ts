// Copy for the public give page (TIN-3818). Jess read and ratified this
// wording on December 16, 2026, the recipient line included. It carries dollar
// amounts, recipient wording and the cash and check steps, which the operating
// rules hold for her read (docs/operating-rules.md, "Page copy"), so a change
// to any of it goes back to her.
//
// Rules this copy keeps: no tax deductibility claim, no nonprofit or entity
// status, no address and no payee name for a check, none of which is in the
// records. The card recipient is named by first name only.
// "Contribution" over "donation" for money (ADR 0016 section 2 item 2).

import { GIFT_MAX_DOLLARS, GIFT_MIN_DOLLARS } from './give.js';

export const GIVE_COPY = Object.freeze({
	title: 'Give to the Tool Bus',
	lead: 'Anyone can give, member or not. Giving is voluntary and never changes anyone’s membership.',
	waysTitle: 'Ways to give',

	cardTitle: 'Card',
	cardBody: 'Give once by card on a page Stripe hosts. The Tool Bus never sees your card number.',
	// Decision 0026 section 3 item 3 asks the page to name the recipient and
	// the merchant before any live card gift. Item 1 names them: a personal
	// Stripe account controlled by Jess, for now. Ratified by Jess on
	// December 16, 2026. The merchant name as Stripe shows it is not written here.
	cardRecipient:
		'For now, card gifts go to a personal Stripe account that Jess controls. Jess is the recipient and the merchant.',
	cardAmountLegend: 'Amount',
	cardOtherLabel: `Other amount, whole dollars from ${GIFT_MIN_DOLLARS} to ${GIFT_MAX_DOLLARS}`,
	cardAmountError: `Pick an amount, or type whole dollars from ${GIFT_MIN_DOLLARS} to ${GIFT_MAX_DOLLARS}.`,
	cardButton: 'Continue to Stripe',
	cardBusy: 'Opening Stripe…',
	cardNoScript: 'Card giving needs JavaScript. Cash, check and tools work without it.',

	cashTitle: 'Cash',
	cashBody: 'Bring cash to a work session and hand it to a keyholder.',

	checkTitle: 'Check',
	checkBody: 'Bring a check to a work session and hand it to a keyholder. Ask the keyholder who to make it out to.',

	toolsTitle: 'Tools',
	toolsBody:
		'Have a tool to give? Tell the keyholders what it is and what shape it is in, and a keyholder will reply by email.',
	toolsMessageLabel: 'What would you like to give?',

	fineTitle: 'Good to know',
	fineSeparate: 'Giving is separate from membership. It never starts, changes or ends a membership.',
	fineTax: 'The Tool Bus makes no promise that a gift is tax deductible.',
	fineRefund: 'Refund policy',

	// The QR code under the page (Jess, December 20, 2026). The caption says
	// where a scan goes, because the picture itself holds no readable text.
	qrAlt: 'QR code for greatfallstoolbus.org/give',
	qrCaption: 'Scan to open this page: greatfallstoolbus.org/give',
	qrPrint: 'Print size (PDF)',

	// Anyone can open ?gift=thanks, and nothing checks it against a payment,
	// so the line claims neither a payment nor a receipt.
	thanks: 'You are back from Stripe. If you finished paying there, thank you.',
	cancelled: 'Your card payment was cancelled. Nothing was charged.',
});

/** Why the card step stopped, in the page's words. */
export const GIVE_FAILURE_COPY = Object.freeze({
	amount: GIVE_COPY.cardAmountError,
	verification: 'The check that you are a person did not pass. Try again.',
	'rate-limited': 'Too many tries from this connection. Wait a few minutes and try again.',
	'address-limit': 'Too many tries from this connection. Try again in an hour.',
	busy: 'Card giving is busy this hour. Try again later, or give by cash or check.',
	closed: 'Card giving is not open yet. Cash, check and tools work today.',
	unreachable: 'The members site could not be reached. Try again in a moment.',
	timeout: 'The members site took too long to answer. Try again in a moment.',
} as const);
