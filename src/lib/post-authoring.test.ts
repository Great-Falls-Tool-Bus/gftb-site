import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseLogFrontmatter } from '../../scripts/lib/log-content.mjs';
import { assertPublicLogText, forbiddenPublicPatterns } from '../../scripts/lib/log-source-guard.mjs';
import { assertPublicLogMetadata } from './public-log-schema';

// docs/write-a-post.md carries one "new post" link per starter. Each link opens the GitHub
// web editor with the starter as the file body, so the link and the starter must stay the
// same bytes. A failing row prints the link to paste into the guide.

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const guidePath = path.join(repoRoot, 'docs/write-a-post.md');
const editorBase = 'https://github.com/Great-Falls-Tool-Bus/gftb-site/new/main/src/content/log';
const starterFilename = '2000-01-01-replace-this-title.svx';

// Measured against github.com on December 13, 2026: a request line of 8,196 characters
// returns 414, and a signed-out visitor is sent to the sign-in page up to 6,496.
const MAX_LINK_LENGTH = 4000;

const starters = [
	{ label: 'New post', file: 'public-log.svx' },
	{ label: 'New post with a photo', file: 'public-log-with-image.svx' },
];

// encodeURIComponent leaves these five characters bare. A bare parenthesis ends a Markdown link.
const encodeValue = (value: string) =>
	encodeURIComponent(value).replace(/[!'()*]/gu, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);

const readStarter = (file: string) => readFileSync(path.join(repoRoot, 'src/content/templates', file), 'utf8');

const linkFor = (file: string) => `${editorBase}?filename=${starterFilename}&value=${encodeValue(readStarter(file))}`;

describe('post authoring from the GitHub web editor', () => {
	const guide = readFileSync(guidePath, 'utf8');

	for (const { label, file } of starters) {
		it(`the "${label}" link in the guide carries ${file} byte for byte`, () => {
			const expected = `[${label}](${linkFor(file)})`;
			expect(guide.includes(expected), `docs/write-a-post.md needs this link:\n${expected}\n`).toBe(true);

			const url = new URL(linkFor(file));
			expect(url.searchParams.get('value')).toBe(readStarter(file));
			expect(url.searchParams.get('filename')).toMatch(/^\d{4}-\d{2}-\d{2}-[a-z0-9-]+\.svx$/u);
			expect(linkFor(file).length).toBeLessThan(MAX_LINK_LENGTH);
		});

		it(`${file} passes the checks a saved post meets`, () => {
			const raw = readStarter(file);
			const parsed = parseLogFrontmatter(raw, file);
			const metadata = assertPublicLogMetadata(parsed.metadata, file);
			// The prefilled file name and the starter date agree, as the log rows require.
			expect(starterFilename.startsWith(metadata.date)).toBe(true);
			expect(metadata.published).toBe(false);
			expect(raw).toContain('TODO(jess)');
			expect(raw.endsWith('\n')).toBe(true);
			expect(() => assertPublicLogText(raw)).not.toThrow();
			for (const [name, pattern] of forbiddenPublicPatterns) {
				expect(raw, `${file} contains a forbidden ${name}`).not.toMatch(pattern);
			}
			expect(raw).not.toContain('\u2014');
		});
	}

	it('keeps the post checklist beside the default pull request form', () => {
		const postTemplate = path.join(repoRoot, '.github/PULL_REQUEST_TEMPLATE/post.md');
		expect(existsSync(postTemplate)).toBe(true);
		const checklist = readFileSync(postTemplate, 'utf8');
		expect(checklist).toMatch(/^Linear: /u);
		expect(checklist).toContain('alt text');
		expect(checklist).toContain('private details about a person');
		// The guide names the query that selects it.
		expect(guide).toContain('template=post.md');
	});
});
