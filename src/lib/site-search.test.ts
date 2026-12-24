import { describe, expect, it, vi } from 'vitest';
import { fetchSiteSearch, parseSiteSearch, resultCountLine, SITE_SEARCH_MAX, SITE_SEARCH_URL } from './site-search';

const HIT = {
	url: 'https://greatfallstoolbus.org/tools/sewing-machine/',
	title: 'Sewing machine | Great Falls Tool Bus',
	content: 'Home  Tools  Sewing machine\nSew and mend',
};

function answer(body: unknown, init: { status?: number; type?: string } = {}) {
	return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
		status: init.status ?? 200,
		headers: { 'content-type': init.type ?? 'application/json' },
	});
}

describe('parseSiteSearch', () => {
	it('keeps a result of this site as a path, a title without the site name and one line', () => {
		expect(parseSiteSearch({ query: 'sewing', ready: true, results: [HIT] })).toEqual([
			{ path: '/tools/sewing-machine/', title: 'Sewing machine', line: 'Home Tools Sewing machine Sew and mend' },
		]);
	});

	it('is null when the index is not ready, the list is empty or the shape is wrong', () => {
		for (const value of [
			null,
			[],
			'text',
			{},
			{ ready: false, results: [HIT] },
			{ ready: 'true', results: [HIT] },
			{ ready: true, results: [] },
			{ ready: true, results: 'x' },
			{ ready: true },
		]) {
			expect(parseSiteSearch(value)).toBeNull();
		}
	});

	it('drops a result that is not a page of this site', () => {
		const results = [
			{ ...HIT, url: 'https://example.org/tools/' },
			{ ...HIT, url: 'https://greatfallstoolbus.org.example.org/x' },
			{ ...HIT, url: 'https://members.greatfallstoolbus.org/tools/saw' },
			{ ...HIT, url: 'http://greatfallstoolbus.org/log/' },
			{ ...HIT, url: 'javascript:alert(1)' },
			{ ...HIT, url: '//example.org/' },
			{ ...HIT, url: 'https://greatfallstoolbus.org//example.org/x' },
			{ ...HIT, url: 'https://greatfallstoolbus.org/\\example.org/x' },
			{ ...HIT, url: 'https://greatfallstoolbus.org/./\\example.org' },
			{ ...HIT, url: 'https://greatfallstoolbus.org///example.org' },
			{ ...HIT, url: 7 },
			{ ...HIT, title: '' },
			'nope',
		];
		// Only the first ten rows of an answer are read, so each bad row is tried alone.
		for (const bad of results) expect(parseSiteSearch({ ready: true, results: [bad] }), JSON.stringify(bad)).toBeNull();
		expect(parseSiteSearch({ ready: true, results: [HIT, ...results] })).toHaveLength(1);
	});

	it('lists a page once and reads ten results at most', () => {
		const many = Array.from({ length: 14 }, (_, index) => ({
			...HIT,
			url: `https://greatfallstoolbus.org/log/${index}/`,
		}));
		expect(parseSiteSearch({ ready: true, results: many })).toHaveLength(SITE_SEARCH_MAX);
		expect(parseSiteSearch({ ready: true, results: [HIT, HIT] })).toHaveLength(1);
	});

	it('cuts a long line and tolerates a missing one', () => {
		const [long] = parseSiteSearch({ ready: true, results: [{ ...HIT, content: 'word '.repeat(100) }] })!;
		expect(long.line.length).toBeLessThanOrEqual(200);
		expect(long.line.endsWith('…')).toBe(true);
		const [bare] = parseSiteSearch({ ready: true, results: [{ url: HIT.url, title: 'Saw' }] })!;
		expect(bare).toEqual({ path: '/tools/sewing-machine/', title: 'Saw', line: '' });
	});
});

describe('resultCountLine', () => {
	it('says how many, in words a screen reader can read', () => {
		expect(resultCountLine(1, 'saw')).toBe('1 result for saw');
		expect(resultCountLine(3, 'sewing machine')).toBe('3 results for sewing machine');
	});
});

describe('fetchSiteSearch', () => {
	it('asks once with the words alone, no cookie and no referrer', async () => {
		const fetchImpl = vi.fn(async () => answer({ ready: true, results: [HIT] }));
		const found = await fetchSiteSearch('  sewing & mending ', { fetchImpl });
		expect(found).toHaveLength(1);
		expect(fetchImpl).toHaveBeenCalledTimes(1);
		const [address, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
		const url = new URL(address);
		expect(`${url.origin}${url.pathname}`).toBe(SITE_SEARCH_URL);
		expect([...url.searchParams.entries()]).toEqual([['q', 'sewing & mending']]);
		expect(init.method).toBe('GET');
		expect(init.credentials).toBe('omit');
		expect(init.referrerPolicy).toBe('no-referrer');
		expect(init.headers).toBeUndefined();
	});

	it('sends nothing for empty words', async () => {
		const fetchImpl = vi.fn(async () => answer({ ready: true, results: [HIT] }));
		expect(await fetchSiteSearch('   ', { fetchImpl })).toBeNull();
		expect(fetchImpl).not.toHaveBeenCalled();
	});

	it('is null for any answer the form cannot show, so the plain form takes over', async () => {
		const cases: Array<() => Promise<Response>> = [
			async () => answer({ ready: false, results: [] }),
			async () => answer({ ready: true, results: [] }),
			async () => answer({ error: 'bad' }, { status: 400 }),
			async () => answer({ ready: true, results: [HIT] }, { status: 503 }),
			async () => answer('<!doctype html>', { type: 'text/html' }),
			async () => answer('not json'),
			async () => {
				throw new TypeError('network');
			},
		];
		for (const fetchImpl of cases) {
			expect(await fetchSiteSearch('saw', { fetchImpl: fetchImpl as unknown as typeof fetch })).toBeNull();
		}
	});

	it('gives up after the timeout', async () => {
		const fetchImpl = ((_input: unknown, init?: RequestInit) =>
			new Promise<Response>((_resolve, reject) => {
				init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
			})) as unknown as typeof fetch;
		expect(await fetchSiteSearch('saw', { fetchImpl, timeoutMs: 5 })).toBeNull();
	});
});
