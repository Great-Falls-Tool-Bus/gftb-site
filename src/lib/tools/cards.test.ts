import { afterEach, describe, expect, it, vi } from 'vitest';
import { CARDS_SHOWN, CARDS_URL, TOOLS_URL, fetchCards, loadCards, parseCards, resetCards, toolHref } from './cards';

const MEMBERS = 'https://members.greatfallstoolbus.org';
const DIGEST = 'a'.repeat(64);
const photo = {
	src: `${MEMBERS}/tools/photo/${DIGEST}/480.jpg`,
	srcset: `${MEMBERS}/tools/photo/${DIGEST}/480.jpg 480w, ${MEMBERS}/tools/photo/${DIGEST}/960.jpg 960w`,
	width: 480,
	height: 320,
	alt: 'A yellow drill on a bench',
};
const drill = {
	slug: 'cordless-drill',
	name: 'Cordless drill',
	category: 'power_tools',
	categoryLabel: 'Power tools',
	use: 'build',
	availability: { status: 'available', text: 'Available' },
	photo,
};

const json = (body: unknown, status = 200, type = 'application/json') =>
	new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'content-type': type } });

afterEach(() => {
	resetCards();
	vi.unstubAllGlobals();
});

// The Tools carousel's read of the members app (operator direction of
// December 12, 2026). The members app is another origin: nothing it sends is
// trusted beyond the fields and shapes checked here.
describe('tool cards', () => {
	it('names the members Tools page, the cards under it and a tool page by slug', () => {
		expect(TOOLS_URL).toBe(`${MEMBERS}/tools`);
		expect(CARDS_URL).toBe(`${MEMBERS}/tools/cards.json`);
		expect(toolHref('cordless-drill')).toBe(`${MEMBERS}/tools/cordless-drill`);
	});

	it('keeps exactly the fields a card shows and drops every other field', () => {
		const cards = parseCards({
			tools: [{ ...drill, livesAt: 'PLACE', summary: 'SUMMARY', owner: 'PERSON', shortId: 'ID', condition: 'NOTE' }],
		});
		expect(cards).toEqual([
			{
				slug: 'cordless-drill',
				name: 'Cordless drill',
				use: 'build',
				status: 'available',
				availability: 'Available',
				photo,
			},
		]);
		expect(Object.keys(cards[0]).sort()).toEqual(['availability', 'name', 'photo', 'slug', 'status', 'use']);
		expect(JSON.stringify(cards)).not.toMatch(/PLACE|SUMMARY|PERSON|"ID"|NOTE/u);
	});

	it('reads a tool with no photo yet, and one with no status, as a card', () => {
		expect(parseCards({ tools: [{ ...drill, photo: null, availability: null }] })).toEqual([
			{ slug: 'cordless-drill', name: 'Cordless drill', use: 'build', status: '', availability: '', photo: null },
		]);
	});

	it('reads the use the members app names, and "more" for any other value or none', () => {
		for (const use of ['build', 'grow', 'camp', 'cook', 'sew', 'ride', 'play', 'more'])
			expect(parseCards({ tools: [{ ...drill, use }] })[0].use).toBe(use);
		for (const use of [undefined, null, 'people', 7, '<b>', 'Build'])
			expect(parseCards({ tools: [{ ...drill, use }] })[0].use, String(use)).toBe('more');
	});

	it('shows no status for one the members app does not name, or one with no line', () => {
		for (const availability of [{ status: 'late', text: 'Late' }, { status: 'on_loan' }, { text: 'On loan' }, 'x']) {
			const [card] = parseCards({ tools: [{ ...drill, availability }] });
			expect([card.status, card.availability], JSON.stringify(availability)).toEqual(['', '']);
		}
	});

	it('puts tools with a photo first, in the members order otherwise, before it counts', () => {
		const bare = Array.from({ length: 14 }, (_, index) => ({ ...drill, slug: `bare-${index}`, photo: null }));
		const cards = parseCards({ tools: [...bare, { ...drill, slug: 'pictured' }] });
		expect(cards).toHaveLength(CARDS_SHOWN);
		expect(cards.map((card) => card.slug).slice(0, 3)).toEqual(['pictured', 'bare-0', 'bare-1']);
	});

	it('drops a card whose slug or name is not well formed, and a repeat of a slug', () => {
		for (const slug of ['../login', 'Cordless', 'a b', '', 'x'.repeat(65), 'javascript:alert(1)', 'a--b', 7])
			expect(parseCards({ tools: [{ ...drill, slug }] }), String(slug)).toEqual([]);
		for (const name of ['', '   ', 'x'.repeat(121), null, 5])
			expect(parseCards({ tools: [{ ...drill, name }] }), String(name)).toEqual([]);
		expect(parseCards({ tools: [drill, { ...drill, name: 'Second' }] })).toHaveLength(1);
	});

	it('shows the tile, not a picture, for a photo that is not a members tool photo', () => {
		for (const bad of [
			{ ...photo, src: 'https://evil.example/tools/photo/x/480.jpg' },
			{ ...photo, src: `http://members.greatfallstoolbus.org/tools/photo/${DIGEST}/480.jpg` },
			{ ...photo, src: `${MEMBERS}/tools/photo/${DIGEST}/480.jpg?x=1` },
			{ ...photo, src: `${MEMBERS}/api/media/${DIGEST}` },
			{ ...photo, srcset: `${photo.src} 480w, https://evil.example/x.jpg 960w` },
			{ ...photo, srcset: `${photo.src} 480w onerror` },
			{ ...photo, width: '480' },
			{ ...photo, height: 0 },
			'photo',
		]) {
			const [card] = parseCards({ tools: [{ ...drill, photo: bad }] });
			expect(card.photo, JSON.stringify(bad)).toBeNull();
		}
	});

	it('returns no card for an answer of the wrong shape, and at most the shown count', () => {
		for (const value of [null, undefined, 'x', 7, [], {}, { tools: 'x' }, { tools: [null, 'x', 3] }])
			expect(parseCards(value)).toEqual([]);
		const many = { tools: Array.from({ length: 40 }, (_, index) => ({ ...drill, slug: `tool-${index}` })) };
		expect(parseCards(many)).toHaveLength(CARDS_SHOWN);
		expect(parseCards(many, 3)).toHaveLength(3);
	});

	it('reads with no cookie and no referrer', async () => {
		const fetchImpl = vi.fn(async () => json({ tools: [drill] }));
		const cards = await fetchCards({ fetchImpl: fetchImpl as unknown as typeof fetch });
		expect(cards).toHaveLength(1);
		expect(fetchImpl).toHaveBeenCalledTimes(1);
		const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
		expect(url).toBe(CARDS_URL);
		expect(init).toMatchObject({ method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer' });
	});

	it('resolves to null, and never rejects, when the members app fails or lies', async () => {
		const answers: Array<() => Promise<Response>> = [
			async () => json({ tools: [drill] }, 503),
			async () => json({ tools: [drill] }, 429),
			async () => json({ tools: [drill] }, 200, 'text/html'),
			async () => json('{not json'),
			async () => json({ tools: [] }),
			async () => json({ nope: true }),
			async () => {
				throw new TypeError('network');
			},
		];
		for (const answer of answers) expect(await fetchCards({ fetchImpl: answer as unknown as typeof fetch })).toBeNull();
	});

	it('gives up after the timeout', async () => {
		const never = (_url: unknown, init?: RequestInit) =>
			new Promise<Response>((_resolve, reject) => {
				init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
			});
		expect(await fetchCards({ fetchImpl: never as unknown as typeof fetch, timeoutMs: 5 })).toBeNull();
	});

	it('shares one read across carousels, tries again after a failure, and reads nothing at build time', async () => {
		expect(await loadCards()).toBeNull();
		vi.stubGlobal('window', {});
		const fetchImpl = vi.fn(async () => json({ tools: [drill] }));
		const seams = { fetchImpl: fetchImpl as unknown as typeof fetch };
		const [first, second] = await Promise.all([loadCards(seams), loadCards(seams)]);
		expect(first).toHaveLength(1);
		expect(second).toBe(first);
		expect(fetchImpl).toHaveBeenCalledTimes(1);
		resetCards();
		const failing = vi.fn(async () => json({}, 503));
		expect(await loadCards({ fetchImpl: failing as unknown as typeof fetch })).toBeNull();
		await Promise.resolve();
		expect(await loadCards(seams)).toHaveLength(1);
		expect(fetchImpl).toHaveBeenCalledTimes(2);
	});
});
