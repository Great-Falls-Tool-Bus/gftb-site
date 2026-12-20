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

const KEPT_KEYS = ['category', 'name', 'photo', 'slug', 'use'];

describe('readToolsFeed', () => {
	it('keeps the five public fields and nothing else', () => {
		const read = readToolsFeed({ tools: [row()] });
		expect(read.ok).toBe(true);
		expect(read.tools).toEqual([
			{ slug: 'cordless-drill', name: 'Cordless drill', use: 'build', category: 'Power tools', photo: PHOTO },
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
		tools: [row(), row({ slug: 'saw', name: 'Saw', category: 'other', photo: null })],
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
