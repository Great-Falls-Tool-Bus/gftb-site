import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import manifest from './generated/tools-manifest.json';
import {
	TOOL_PAGES,
	publicTool,
	publicTools,
	toolDescription,
	toolKind,
	toolPath,
	TOOLS_READ_AT,
} from './public-tools';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

describe('the generated tools manifest', () => {
	it('names its source and the time it was read', () => {
		expect(manifest.source).toBe('https://members.greatfallstoolbus.org/tools/cards.json');
		expect(TOOLS_READ_AT).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/u);
		expect(Object.keys(manifest).sort()).toEqual(['$generated', 'fetchedAt', 'source', 'tools']);
	});

	it('holds seven public fields for a tool and no other', () => {
		expect(manifest.tools.length).toBeGreaterThan(0);
		for (const tool of manifest.tools) {
			expect(Object.keys(tool).sort(), tool.slug).toEqual([
				'category',
				'comesWith',
				'description',
				'name',
				'photo',
				'slug',
				'use',
			]);
			expect(typeof tool.description, tool.slug).toBe('string');
			expect(Array.isArray(tool.comesWith), tool.slug).toBe(true);
			if (tool.photo) {
				expect(Object.keys(tool.photo).sort(), tool.slug).toEqual(['alt', 'height', 'src', 'srcset', 'width']);
			}
		}
	});

	it('holds no place, person or status word as a key anywhere', () => {
		const source = readFileSync(path.join(ROOT, 'src/lib/generated/tools-manifest.json'), 'utf8');
		const keys = [...source.matchAll(/"([^"\\]+)"\s*:/gu)].map((match) => match[1]);
		for (const key of keys) {
			expect(key).not.toMatch(/lives|place|location|address|holder|owner|member|person|email|phone|availab|status/iu);
		}
		expect(source).not.toMatch(/[\w.+-]+@[\w-]+\.[a-z]{2,}/iu);
	});
});

describe('publicTools', () => {
	it('has one tool for each row, in the feed order', () => {
		expect(publicTools.map((tool) => tool.slug)).toEqual(manifest.tools.map((tool) => tool.slug));
	});

	it('gives every tool a name of its own, numbering a repeat', () => {
		const names = publicTools.map((tool) => tool.name.toLowerCase());
		expect(new Set(names).size).toBe(names.length);
		for (const [index, tool] of publicTools.entries()) {
			const raw = manifest.tools[index].name;
			expect(tool.name === raw || /^.+ \(\d+\)$/u.test(tool.name), tool.name).toBe(true);
			expect(tool.name.startsWith(raw)).toBe(true);
		}
	});

	it('finds a tool by slug and gives it a path under /tools/', () => {
		const first = publicTools[0];
		expect(publicTool(first.slug)).toBe(first);
		expect(publicTool('no-such-tool')).toBeUndefined();
		expect(toolPath(first.slug)).toBe(`/tools/${first.slug}/`);
	});

	it('describes every tool by its name', () => {
		// The feed's own words are not held to this site's house style.
		for (const tool of publicTools) {
			const description = toolDescription(tool);
			expect(description.startsWith(`${tool.name}. `)).toBe(true);
			if (tool.description.length === 0 && toolKind(tool)) expect(description).toContain('Listed under');
		}
	});

	it('writes its own description with no em dash and no status', () => {
		const tool = { slug: 'drill', name: 'Drill', use: 'build' as const, category: 'Power tools', photo: null };
		const description = toolDescription({ ...tool, description: [], comesWith: [] });
		expect(description).toBe(
			'Drill. A tool members can borrow from the Great Falls Tool Bus in Lewiston–Auburn, Maine. Listed under Build and fix, Power tools.',
		);
		expect(description).not.toMatch(/\u2014|;|available|on loan/iu);
	});

	it('describes a tool by the feed description when it has one, cut at a word', () => {
		const base = { slug: 'drill', name: 'Drill', use: 'build' as const, category: '', photo: null, comesWith: [] };
		expect(toolDescription({ ...base, description: ['An 18 volt drill.', 'Charge it first.'] })).toBe(
			'Drill. An 18 volt drill. Charge it first.',
		);
		const long = toolDescription({ ...base, description: ['word '.repeat(80).trim()] });
		expect(long.length).toBeLessThanOrEqual(208);
		expect(long.endsWith('word…')).toBe(true);
		expect(toolDescription({ ...base, description: [] })).toContain('A tool members can borrow');
	});

	it('gives each tool its description as paragraphs and its list, empty when the feed has none', () => {
		for (const [index, tool] of publicTools.entries()) {
			const raw = manifest.tools[index];
			expect(tool.description.join('\n\n')).toBe(raw.description);
			expect(tool.comesWith).toEqual(raw.comesWith);
		}
	});
});

describe('the tool routes', () => {
	const read = (file: string) => readFileSync(path.join(ROOT, file), 'utf8');

	it('list every tool page in the sitemap', () => {
		const sitemap = read('src/routes/sitemap.xml/+server.ts');
		expect(sitemap).toContain("pages.push('/tools/')");
		expect(sitemap).toContain('for (const tool of publicTools) pages.push(toolPath(tool.slug))');
	});

	it("give the layout each page's own title and description, from its load", () => {
		const route = read('src/routes/tools/[slug]/+page.ts');
		expect(route).toContain('return { slug: tool.slug, title: tool.name, description: toolDescription(tool) };');
		expect(read('src/routes/tools/+page.ts')).toContain('({ description: TOOL_PAGES.listDescription })');
		const layout = read('src/routes/+layout.svelte');
		expect(layout).toContain('namedTitle(ownTitle)');
		expect(layout).toContain(': ownDescription || description,');
		// The tool list reaches no module that every page loads.
		for (const shared of ['src/routes/+layout.svelte', 'src/lib/page-title.ts', 'src/lib/site-search.ts']) {
			expect(read(shared), shared).not.toMatch(/public-tools|tools-manifest/u);
		}
		expect(TOOL_PAGES.listName).toBe('Tools');
	});

	it('prerender one page for each tool', () => {
		const route = read('src/routes/tools/[slug]/+page.ts');
		expect(route).toContain('export const prerender = true');
		expect(route).toContain('publicTools.map((tool) => ({ slug: tool.slug }))');
	});

	it('show the description and the list only when the tool has them', () => {
		const page = read('src/routes/tools/[slug]/+page.svelte');
		expect(page).toContain('{#each tool.description as paragraph, index (index)}');
		expect(page).toContain('{#if tool.comesWith.length > 0}');
		expect(page.split('TOOL_PAGES.comesWithLabel')).toHaveLength(2);
	});

	it('serve no status in the tool page: the browser reads it', () => {
		const page = read('src/routes/tools/[slug]/+page.svelte');
		expect(page).toContain('$effect(');
		expect(page).toContain('loadCards()');
		expect(page).not.toMatch(/tool\.(?:availability|status)/u);
	});
});
