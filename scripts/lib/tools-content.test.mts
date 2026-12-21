import { describe, expect, it } from 'vitest';
import { parseCards } from '../../src/lib/tools/cards';
import { diffTools, readToolsFeed, readToolsManifest, renderToolsManifest, TOOLS_MAX } from './tools-content.mjs';

const HASH = 'a'.repeat(64);
const PHOTO = {
	src: `https://members.greatfallstoolbus.org/tools/photo/${HASH}/480.jpg`,
	srcset: `https://members.greatfallstoolbus.org/tools/photo/${HASH}/480.jpg 480w, https://members.greatfallstoolbus.org/tools/photo/${HASH}/960.jpg 960w`,
	width: 480,
	height: 320,
	alt: 'A drill on a bench.',
};

function row(extra: Record<string, unknown> = {}) {
	return {
		slug: 'cordless-drill',
		name: 'Cordless drill',
		category: 'power_tools',
		categoryLabel: 'Power tools',
		use: 'build',
		availability: { status: 'on_loan', text: 'On loan' },
		photo: PHOTO,
		...extra,
	};
}

const KEPT_KEYS = ['category', 'comesWith', 'description', 'name', 'photo', 'slug', 'use'];

describe('readToolsFeed', () => {
	it('keeps the seven public fields and nothing else', () => {
		const read = readToolsFeed({ tools: [row()] });
		expect(read.ok).toBe(true);
		expect(read.tools).toEqual([
			{
				slug: 'cordless-drill',
				name: 'Cordless drill',
				use: 'build',
				category: 'Power tools',
				photo: PHOTO,
				description: '',
				comesWith: [],
			},
		]);
		expect(Object.keys(read.tools[0]).sort()).toEqual(KEPT_KEYS);
		expect(read.dropped).toEqual([]);
	});

	it('never keeps the status line, which a built page would show stale', () => {
		const read = readToolsFeed({ tools: [row()] });
		expect(JSON.stringify(read.tools)).not.toMatch(/on_loan|On loan|availability/u);
	});

	it.each(['livesAt', 'lives_at', 'location', 'placeText', 'holderName', 'ownerEmail', 'memberId', 'contact'])(
		'drops a %s field, names it and marks it private',
		(field) => {
			const read = readToolsFeed({ tools: [row({ [field]: 'the blue shed, Pat Example' })] });
			expect(read.tools).toHaveLength(1);
			expect(Object.keys(read.tools[0]).sort()).toEqual(KEPT_KEYS);
			expect(JSON.stringify(read.tools)).not.toContain('blue shed');
			expect(read.dropped).toEqual([field]);
			expect(read.private).toEqual([field]);
			expect(renderToolsManifest(read.tools, '2026-12-20T00:00:00Z')).not.toContain('blue shed');
		},
	);

	it('keeps a description and what comes with the tool when the feed carries them', () => {
		const read = readToolsFeed({
			tools: [
				row({
					description: '  An 18 volt drill.\nGood for decks. \n\n  Charge it first. ',
					comesWith: [' Two batteries ', 'Charger', 'Charger', '', 7, 'Case'],
				}),
			],
		});
		expect(read.tools[0].description).toBe('An 18 volt drill. Good for decks.\n\nCharge it first.');
		expect(read.tools[0].comesWith).toEqual(['Two batteries', 'Charger', 'Case']);
		expect(read.dropped).toEqual([]);
		expect(read.refused).toEqual([]);
	});

	it('reads a missing or malformed description and list as none', () => {
		for (const extra of [
			{},
			{ description: null, comesWith: null },
			{ description: 7, comesWith: 'a case' },
			{ description: '   ', comesWith: [] },
		]) {
			const read = readToolsFeed({ tools: [row(extra)] });
			expect(read.tools[0]).toMatchObject({ description: '', comesWith: [] });
			expect(read.refused).toEqual([]);
		}
	});

	it.each([
		['a mail address', 'Ask pat@example.org for the key.'],
		['a telephone number', 'Call 207-555-0100 to pick it up.'],
		['the place line', 'A good drill. Lives: the blue shed.'],
	])('drops a description that carries %s, and says so', (_label, description) => {
		const read = readToolsFeed({ tools: [row({ description, comesWith: ['Case', description] })] });
		expect(read.tools[0]).toMatchObject({ description: '', comesWith: [] });
		expect(read.refused).toEqual(['cordless-drill: description', 'cordless-drill: comesWith']);
		expect(JSON.stringify(read.tools)).not.toMatch(/example\.org|555|blue shed/u);
	});

	it.each([
		['the place line with no colon', 'Lives at the barn'],
		['ten digits in a row', 'Call 2075550100'],
		['a web address', 'See https://example.org/drill'],
		['markup', 'A <b>good</b> drill'],
	])('drops a description that carries %s', (_label, description) => {
		const read = readToolsFeed({ tools: [row({ description })] });
		expect(read.tools[0].description).toBe('');
		expect(read.refused).toEqual(['cordless-drill: description']);
	});

	it('skips a tool whose name looks private, and empties such an alt text or category', () => {
		const named = readToolsFeed({ tools: [row({ name: 'Saw, ask pat@example.org' }), row({ slug: 'saw' })] });
		expect(named.tools.map((tool) => tool.slug)).toEqual(['saw']);
		expect(named.refused).toEqual(['cordless-drill: name']);
		const other = readToolsFeed({
			tools: [row({ categoryLabel: 'Lives in the shed', photo: { ...PHOTO, alt: 'Call 207-555-0100' } })],
		});
		expect(other.tools[0]).toMatchObject({ category: '', photo: { ...PHOTO, alt: '' } });
		expect(other.refused).toEqual(['cordless-drill: categoryLabel', 'cordless-drill: photo.alt']);
	});

	it('cuts a long alt text to bytes that read back the same', () => {
		const alt = `${'x'.repeat(299)} yz`;
		const tools = readToolsFeed({ tools: [row({ photo: { ...PHOTO, alt } })] }).tools;
		expect(tools[0].photo?.alt).toBe('x'.repeat(299));
		const source = renderToolsManifest(tools, '2026-12-20T19:00:00Z');
		const back = readToolsManifest(source);
		expect(renderToolsManifest(back.tools, back.fetchedAt)).toBe(source);
		expect(diffTools(back.tools, tools)).toEqual([]);
	});

	it('keeps a description and a label as long as the members feed allows', () => {
		const description = 'word '.repeat(799).trim();
		const label = 'x'.repeat(200);
		const read = readToolsFeed({ tools: [row({ description, comesWith: [label, 'y'.repeat(201)] })] });
		expect(read.tools[0].description).toBe(description);
		expect(read.tools[0].comesWith).toEqual([label]);
		expect(read.refused).toEqual([]);
	});

	it('drops a description that is too long', () => {
		const read = readToolsFeed({ tools: [row({ description: 'word '.repeat(900) })] });
		expect(read.tools[0].description).toBe('');
		expect(read.refused).toEqual(['cordless-drill: description']);
	});

	it('drops an unknown field inside the photo', () => {
		const read = readToolsFeed({ tools: [row({ photo: { ...PHOTO, takenAt: 'the blue shed' } })] });
		expect(read.tools[0].photo).toEqual(PHOTO);
		expect(read.dropped).toEqual(['photo.takenAt']);
	});

	it('refuses a photo that is not a members tool photo', () => {
		for (const src of [
			'https://example.org/a.jpg',
			`https://members.greatfallstoolbus.org/tools/photo/${HASH}/480.png`,
		]) {
			expect(readToolsFeed({ tools: [row({ photo: { ...PHOTO, src } })] }).tools[0].photo).toBeNull();
		}
	});

	it('shows no category for "Other" and reads an unknown use as "more"', () => {
		const read = readToolsFeed({ tools: [row({ category: 'other', categoryLabel: 'Other', use: 'juggle' })] });
		expect(read.tools[0]).toMatchObject({ category: '', use: 'more' });
	});

	it('skips a row with a bad slug, a repeated slug or no name, and counts it', () => {
		const read = readToolsFeed({
			tools: [row(), row(), row({ slug: '../etc' }), row({ slug: 'x', name: '  ' }), 'nope', row({ slug: 'saw' })],
		});
		expect(read.tools.map((tool) => tool.slug)).toEqual(['cordless-drill', 'saw']);
		expect(read.skipped).toBe(4);
	});

	it('reads no more rows than the cap', () => {
		const tools = Array.from({ length: TOOLS_MAX + 5 }, (_, index) => row({ slug: `tool-${index}` }));
		const read = readToolsFeed({ tools });
		expect(read.tools).toHaveLength(TOOLS_MAX);
		expect(read.skipped).toBe(5);
	});

	it('is not ok for an answer with no list', () => {
		for (const value of [null, [], {}, { tools: 'x' }, 'text']) expect(readToolsFeed(value).ok).toBe(false);
	});

	it('keeps the tools the Tools window keeps, by slug and name', () => {
		const feed = { tools: [row(), row({ slug: 'saw', name: 'Saw', photo: null }), row({ slug: 'Bad Slug' })] };
		const cards = parseCards(feed);
		const read = readToolsFeed(feed);
		expect(read.tools.map(({ slug, name, use }) => ({ slug, name, use }))).toEqual(
			cards.map(({ slug, name, use }) => ({ slug, name, use })),
		);
		expect(read.tools.map((tool) => tool.photo)).toEqual(cards.map((card) => card.photo));
	});
});

describe('the manifest file', () => {
	const tools = readToolsFeed({
		tools: [
			row({ description: 'An 18 volt drill.\n\nCharge it first.', comesWith: ['Two batteries', 'Charger'] }),
			row({ slug: 'saw', name: 'Saw', category: 'other', photo: null }),
		],
	}).tools;
	const source = renderToolsManifest(tools, '2026-12-20T19:00:00Z');

	it('reads back to the same bytes', () => {
		const back = readToolsManifest(source);
		expect(back.extra).toEqual([]);
		expect(renderToolsManifest(back.tools, back.fetchedAt)).toBe(source);
	});

	it('does not carry a field added by hand through a second render', () => {
		const edited = JSON.parse(source);
		edited.tools[0].livesAt = 'the blue shed';
		const back = readToolsManifest(JSON.stringify(edited));
		expect(renderToolsManifest(back.tools, back.fetchedAt)).toBe(source);
		expect(renderToolsManifest(back.tools, back.fetchedAt)).not.toBe(`${JSON.stringify(edited, null, '\t')}\n`);
	});

	it('names an unexpected top-level key and refuses a bad time or row', () => {
		expect(readToolsManifest(JSON.stringify({ ...JSON.parse(source), note: 'x' })).extra).toEqual(['note']);
		expect(() => readToolsManifest(JSON.stringify({ ...JSON.parse(source), fetchedAt: 'today' }))).toThrow();
		expect(() => readToolsManifest(JSON.stringify({ ...JSON.parse(source), tools: [{ slug: 'x' }] }))).toThrow();
	});
});

describe('diffTools', () => {
	const committed = readToolsFeed({ tools: [row(), row({ slug: 'saw', name: 'Saw' })] }).tools;

	it('is empty when the pages match the feed', () => {
		expect(diffTools(committed, structuredClone(committed))).toEqual([]);
	});

	it('names a new tool, a removed tool and a changed one', () => {
		const live = readToolsFeed({
			tools: [row({ name: 'Cordless drill, 18 volt' }), row({ slug: 'tent', name: 'Tent' })],
		}).tools;
		expect(diffTools(committed, live)).toEqual([
			'new tool with no page: tent',
			'changed in the feed: cordless-drill',
			'page for a tool the feed no longer lists: saw',
		]);
	});

	it('names a change of order alone', () => {
		expect(diffTools(committed, [...committed].reverse())).toEqual(['the feed lists the tools in another order']);
	});
});
