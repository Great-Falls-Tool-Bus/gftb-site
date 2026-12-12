import { describe, expect, it, vi } from 'vitest';
import {
	NOTICES_FEED_URL,
	NOTICES_SHOWN,
	NOTICES_URL,
	fetchNotices,
	formatNoticeDay,
	parseNotices,
} from './feed';

const MEMBERS = 'https://members.greatfallstoolbus.org';
const ID = '33333333-3333-4333-8333-333333333333';
const notice = {
	title: 'Bus at the library Saturday',
	body: 'We park at the library from ten to two.\nBring a bag.',
	date: '2026-12-19',
	postedAt: '2026-12-12T18:00:00.000Z',
	url: `${MEMBERS}/notices/${ID}`,
};

const json = (body: unknown, status = 200, type = 'application/json') =>
	new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'content-type': type } });

// The Notices band's read of the members app (TIN-3944). The members app is
// another origin: nothing it sends is trusted beyond the fields checked here.
describe('notices feed', () => {
	it('names the members notices page and the feed', () => {
		expect(NOTICES_URL).toBe(`${MEMBERS}/notices`);
		expect(NOTICES_FEED_URL).toBe(`${MEMBERS}/notices.json`);
	});

	it('keeps exactly the fields a notice shows and drops every other field', () => {
		const notices = parseNotices({ notices: [{ ...notice, author: 'PERSON', personId: 'ID', email: 'MAIL' }] });
		expect(notices).toEqual([notice]);
		expect(Object.keys(notices[0]).sort()).toEqual(['body', 'date', 'postedAt', 'title', 'url']);
		expect(JSON.stringify(notices)).not.toMatch(/PERSON|"ID"|MAIL/u);
	});

	it('keeps markup in a body as text, for the band to escape', () => {
		const [read] = parseNotices({ notices: [{ ...notice, body: '<img src=x onerror=alert(1)>' }] });
		expect(read.body).toBe('<img src=x onerror=alert(1)>');
	});

	it('drops a notice whose link is not one members notice page', () => {
		for (const url of [
			`${MEMBERS}/notices`,
			`${MEMBERS}/notices/${ID}?x=1`,
			`${MEMBERS}/review/${ID}`,
			`http://members.greatfallstoolbus.org/notices/${ID}`,
			`https://evil.example/notices/${ID}`,
			'javascript:alert(1)',
			7,
		]) {
			expect(parseNotices({ notices: [{ ...notice, url }] }), String(url)).toEqual([]);
		}
	});

	it('drops a notice with a bad title, body, date or time, and a repeat', () => {
		for (const bad of [
			{ title: '' },
			{ title: 'x'.repeat(81) },
			{ body: '   ' },
			{ body: 'x'.repeat(601) },
			{ date: '12/19/2026' },
			{ postedAt: 'soon' },
		]) {
			expect(parseNotices({ notices: [{ ...notice, ...bad }] }), JSON.stringify(bad)).toEqual([]);
		}
		expect(parseNotices({ notices: [notice, { ...notice, title: 'Again' }] })).toHaveLength(1);
	});

	it('returns nothing for an answer of the wrong shape, and at most the shown count', () => {
		for (const value of [null, undefined, 'x', 7, [], {}, { notices: 'x' }, { notices: [null, 'x', 3] }])
			expect(parseNotices(value)).toEqual([]);
		const many = {
			notices: Array.from({ length: 10 }, (_, index) => ({
				...notice,
				url: `${MEMBERS}/notices/33333333-3333-4333-8333-33333333333${index}`,
			})),
		};
		expect(parseNotices(many)).toHaveLength(NOTICES_SHOWN);
	});

	it('formats the day without a time zone shift', () => {
		expect(formatNoticeDay('2026-12-19')).toBe('Sat, Dec 19, 2026');
		expect(formatNoticeDay('soon')).toBe('');
	});

	it('reads with no cookie and no referrer', async () => {
		const fetchImpl = vi.fn(async () => json({ notices: [notice] }));
		expect(await fetchNotices({ fetchImpl: fetchImpl as unknown as typeof fetch })).toEqual([notice]);
		const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
		expect(url).toBe(NOTICES_FEED_URL);
		expect(init).toMatchObject({ method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer' });
	});

	it('resolves to null, and never rejects, when the members app fails, is closed or has nothing', async () => {
		const answers: Array<() => Promise<Response>> = [
			async () => json({ notices: [notice] }, 404),
			async () => json({ notices: [notice] }, 503),
			async () => json({ notices: [notice] }, 429),
			async () => json({ notices: [notice] }, 200, 'text/html'),
			async () => json('{not json'),
			async () => json({ notices: [] }),
			async () => {
				throw new TypeError('network');
			},
		];
		for (const answer of answers)
			expect(await fetchNotices({ fetchImpl: answer as unknown as typeof fetch })).toBeNull();
	});

	it('gives up after the timeout', async () => {
		const never = (_url: unknown, init?: RequestInit) =>
			new Promise<Response>((_resolve, reject) => {
				init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
			});
		expect(await fetchNotices({ fetchImpl: never as unknown as typeof fetch, timeoutMs: 10 })).toBeNull();
	});
});
