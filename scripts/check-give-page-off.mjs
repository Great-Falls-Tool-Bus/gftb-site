#!/usr/bin/env node
// Reads every file a build writes for the give page: the members give address
// ("/api/give"), every plain string literal of src/lib/give-copy.ts and the
// /give page.
//
// With --expect present, every one of those strings must be there. //:build
// carries the give page (PUBLIC_GIVE_PAGE=1), and //:give_page_on_build_test
// runs this mode over it. With --expect absent, the default, none may be
// there: a build without the flag ships no give code.
//
// Usage: node scripts/check-give-page-off.mjs <build-dir> <give-copy.ts> [--expect absent|present]
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const MIN_LENGTH = 16;

/** The single-quoted copy literals with a space and at least MIN_LENGTH characters, so a short label shared with other pages is not counted. */
export function copyLiterals(source) {
	const found = new Set();
	const code = source
		.split('\n')
		.filter((line) => !line.trim().startsWith('//'))
		.join('\n');
	for (const match of code.matchAll(/'((?:[^'\\\n]|\\.)*)'/gu)) {
		const text = match[1];
		if (text.length >= MIN_LENGTH && text.includes(' ') && !text.includes('\\')) found.add(text);
	}
	return [...found];
}

function files(root) {
	const out = [];
	const walk = (dir) => {
		for (const name of readdirSync(dir)) {
			const path = join(dir, name);
			if (statSync(path).isDirectory()) walk(path);
			else out.push(path);
		}
	};
	walk(root);
	return out;
}

/** A literal as it can appear in output: raw, or with non-ASCII as \uXXXX escapes. */
function forms(text) {
	const escaped = text.replace(/[^\x20-\x7e]/gu, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
	return escaped === text ? [text] : [text, escaped];
}

export function check(buildDir, copySource, expect = 'absent') {
	const literals = copyLiterals(copySource);
	if (literals.length < 10) return [`only ${literals.length} copy literals were found: the check would be vacuous`];
	const needles = ['/api/give', ...literals];
	const all = files(buildDir);
	if (!all.some((path) => path.endsWith('.js'))) return [`no JavaScript under ${buildDir}`];
	const problems = [];
	const seen = new Set();
	for (const path of all) {
		const rel = relative(buildDir, path);
		if (expect === 'absent' && /^give(\/|\.html$)/u.test(rel)) problems.push(`${rel}: a /give page was written`);
		if (!/\.(?:js|html|json|txt|xml|css|map)$/u.test(path)) continue;
		const text = readFileSync(path, 'utf8');
		for (const needle of needles) {
			if (forms(needle).some((form) => text.includes(form))) {
				seen.add(needle);
				if (expect === 'absent') problems.push(`${rel}: carries ${JSON.stringify(needle)}`);
			}
		}
	}
	if (expect === 'present') {
		for (const needle of needles) if (!seen.has(needle)) problems.push(`missing ${JSON.stringify(needle)}`);
	}
	return problems;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname);
if (isMain) {
	const [buildDir, copyPath, flag, mode] = process.argv.slice(2);
	if (
		!buildDir ||
		!copyPath ||
		(flag !== undefined && flag !== '--expect') ||
		!['absent', 'present', undefined].includes(mode)
	) {
		console.error('usage: check-give-page-off.mjs <build-dir> <give-copy.ts> [--expect absent|present]');
		process.exit(2);
	}
	const expect = mode ?? 'absent';
	const problems = check(buildDir, readFileSync(copyPath, 'utf8'), expect);
	if (problems.length > 0) {
		for (const problem of problems) console.error(`check-give-page-off (${expect}): ${problem}`);
		process.exit(1);
	}
	console.log(`check-give-page-off (${expect}): ok`);
}
