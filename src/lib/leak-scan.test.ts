import { mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
	ALLOWED_HOSTS,
	ALLOWED_MAILBOXES,
	LEAK_RULES,
	PERMITTED_HOST_INITIAL,
	REPO_ROOT,
	SKIP_EXTENSIONS,
	TEXT_EXTENSIONS,
	UnclassifiedOutputError,
	collectFiles,
	formatFindings,
	scanBuildDirectory,
	scanFiles,
	scanText,
	tailnetProbeHost,
} from '../../scripts/lib/leak-scan.mjs';
import { distinctiveDraftLiterals, readLogEntries } from '../../scripts/lib/log-content.mjs';

// Acceptance row: nothing private reaches the published artefact. The rules are
// proven here against synthetic material; `//:scanned_build` runs the same
// rules over a copied real build (see scripts/check-build-output.mjs), which is
// the variant that cannot live in the unit suite.

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const ruleIds = LEAK_RULES.map((rule) => rule.id);
const idsFiring = (text: string) => new Set(scanText('fixture.html', text).map((finding) => finding.ruleId));

describe('leak-scan rule set', () => {
	it('declares unique, compilable rules', () => {
		expect(ruleIds.length).toBeGreaterThan(10);
		expect(new Set(ruleIds).size).toBe(ruleIds.length);
		for (const rule of LEAK_RULES) {
			expect(rule.description, `${rule.id} description`).toBeTruthy();
			expect(() => new RegExp(rule.pattern, `${rule.flags}g`)).not.toThrow();
		}
	});

	it('covers every category the public-content boundary names', () => {
		for (const required of [
			'secret-pem-block',
			'secret-cloud-access-key',
			'secret-json-web-token',
			'kubeconfig-fragment',
			'internal-hostname',
			'private-network-address',
			'cache-or-executor-endpoint',
			'private-personal-name',
			'private-list-archive',
			'gated-member-app-url',
			'gated-join-link',
			'gated-member-label',
			'source-map-or-dev-artifact',
			'internal-tracker-reference',
		]) {
			expect(ruleIds).toContain(required);
		}
	});
});

// A sequential, never-issued forge token shaped like a real one. Assembled at
// run time so no gitleaks release (whose github-pat rule fires on the
// contiguous literal) sees a token in this file; the scanner under test
// still receives the full string.
const FAKE_FORGE_TOKEN = ['ghp_', '0123456789abcdefghijklmnopqrstuvwxyz'].join('');

describe('leak-scan detections', () => {
	it('catches secret material', () => {
		expect(idsFiring('-----BEGIN RSA PRIVATE KEY-----')).toContain('secret-pem-block');
		expect(idsFiring('AKIAIOSFODNN7EXAMPLE')).toContain('secret-cloud-access-key');
		expect(idsFiring(FAKE_FORGE_TOKEN)).toContain('secret-forge-token');
		// Assembled at run time so this fixture is not itself a contiguous JWT:
		// `just secrets-scan-dir` would otherwise flag the test that proves the
		// rule works. FAKE_FORGE_TOKEN is assembled for the same reason.
		const jwtFixture = ['eyJhbGciOiJIUzI1NiJ9', 'eyJzdWIiOiIxMjM0NTY3ODkwIn0', 'dBjftJeZ4CVPmB92K27uhbUJU1p1r'].join(
			'.',
		);
		expect(idsFiring(jwtFixture)).toContain('secret-json-web-token');
		expect(idsFiring('api_key = "s3cret-value-abcdefghij"')).toContain('secret-assignment');
	});

	it('catches cluster and kubeconfig fragments', () => {
		expect(idsFiring('client-certificate-data: LS0tLS1CRUdJTg==')).toContain('kubeconfig-fragment');
		expect(idsFiring('current-context: production')).toContain('kubeconfig-fragment');
		expect(idsFiring('forms.default.svc.cluster.local')).toContain('internal-hostname');
		expect(idsFiring('runner.example.ts.net')).toContain('internal-hostname');
		expect(idsFiring('10.20.30.40')).toContain('private-network-address');
		expect(idsFiring('100.101.102.103')).toContain('private-network-address');
		expect(idsFiring('grpcs://cache.example.invalid')).toContain('cache-or-executor-endpoint');
		expect(idsFiring('https://bazel-cache.example.invalid/x')).toContain('cache-or-executor-endpoint');
		expect(idsFiring('http://localhost:3000/')).toContain('localhost-reference');
	});

	it('catches developer and tracker artefacts', () => {
		expect(idsFiring('//# sourceMappingURL=app.js.map')).toContain('source-map-or-dev-artifact');
		expect(idsFiring('/Users/example/git/gftb-site/src')).toContain('developer-filesystem-path');
		expect(idsFiring('closes TIN-1234')).toContain('internal-tracker-reference');
		expect(idsFiring('see https://github.com/example/repo')).toContain('internal-tracker-reference');
		expect(idsFiring('deployed 0123456789abcdef0123456789abcdef01234567')).toContain('internal-tracker-reference');
	});

	it('sanctions only the SourceLink surfaces of the site repo, never its tracker pages', () => {
		// The edit-this-page affordance (demo #94, addendum B1.2) publishes the
		// repo root plus /edit/, /blob/ and /tree/ source links and the security policy page.
		// Every OTHER repo, and this repo's PR/issue/commit surfaces, stay
		// banned repository pointers.
		expect(idsFiring('https://github.com/Great-Falls-Tool-Bus/gftb-site')).not.toContain('internal-tracker-reference');
		// The footer Security link opens the repository's SECURITY.md policy page.
		expect(idsFiring('https://github.com/Great-Falls-Tool-Bus/gftb-site/security/policy')).not.toContain(
			'internal-tracker-reference',
		);
		expect(
			idsFiring('https://github.com/Great-Falls-Tool-Bus/gftb-site/edit/main/src/content/log/x.svx'),
		).not.toContain('internal-tracker-reference');
		expect(
			idsFiring('https://github.com/Great-Falls-Tool-Bus/gftb-site/blob/main/src/routes/+page.svelte'),
		).not.toContain('internal-tracker-reference');
		// The Notes & Goals surface (operator ruling 2026-09-08) extends the
		// same exception to the collection tree and the per-row edit links.
		expect(idsFiring('https://github.com/Great-Falls-Tool-Bus/gftb-site/tree/main/src/content/goals')).not.toContain(
			'internal-tracker-reference',
		);
		expect(
			idsFiring('https://github.com/Great-Falls-Tool-Bus/gftb-site/edit/main/src/content/goals/10-form-the-club.md'),
		).not.toContain('internal-tracker-reference');
		expect(idsFiring('https://github.com/Great-Falls-Tool-Bus/gftb-site/pull/25')).toContain(
			'internal-tracker-reference',
		);
		expect(idsFiring('https://github.com/Great-Falls-Tool-Bus/gftb-site/issues/1')).toContain(
			'internal-tracker-reference',
		);
		expect(idsFiring('https://github.com/Great-Falls-Tool-Bus/gftb-platform')).toContain('internal-tracker-reference');
	});

	it('permits only the initial the bus host consented to publish', () => {
		expect(PERMITTED_HOST_INITIAL).toBe('J.');
		expect(idsFiring('Ask J. when you arrive.')).not.toContain('private-personal-name');
		// The review's hostile table (E1), row by row: every real-name shape
		// fires — WITH and WITHOUT the space after the initial — while
		// minified member access stays silent. The discriminator is the
		// preceding context (start / whitespace / tag-close / quote / paren:
		// where prose happens), not the name shape: `H.Started` in a shipped
		// bundle sits behind an operator character, `J.Doe` in prerendered
		// HTML never does.
		expect(idsFiring('Ask J. Doe when you arrive.')).toContain('private-personal-name');
		expect(idsFiring('Ask Jane Q. Doe when you arrive.')).toContain('private-personal-name');
		expect(idsFiring('Ask J.Doe when you arrive.')).toContain('private-personal-name');
		expect(idsFiring('Ask Jane Q.Doe when you arrive.')).toContain('private-personal-name');
		expect(idsFiring('<p>J.Doe</p>')).toContain('private-personal-name');
		expect(idsFiring('(J.Doe) signed the sheet')).toContain('private-personal-name');
		// The footer logo credit (board instruction 2026-09-20) is an initial
		// closed by its own tag, so the rule stays silent; the same initial
		// followed by a capitalised word still fires.
		expect(idsFiring('<p class="site-footer__credit muted">Logo by Chris H.</p>')).not.toContain(
			'private-personal-name',
		);
		expect(idsFiring('Chris H. Great')).toContain('private-personal-name');
		// The Zag machine false-positive class (first mounted Skeleton
		// component): enum member reads behind = / ! / ; never fire.
		expect(idsFiring('if(S===H.Started)return;u.current=d.current')).not.toContain('private-personal-name');
		expect(idsFiring('let e=S===H.Started;S=H.Stopped')).not.toContain('private-personal-name');
	});

	it('bans the repo commit path a stamped footer link would emit, at any sha length', () => {
		// Review B1: the D10 footer sha must stay a bare <code> — the
		// internal-tracker-reference rule bans this repo's pull/issues/commit
		// path segments in published output (docs/operating-rules.md sanctions exactly one
		// repository pointer, the SourceLink affordance), and no sha length
		// escapes a path-segment ban. Local builds stamp 'unknown' and render
		// no provenance line at all, so these rows plus the `just
		// //:scanned_build and leak-scan-stamped gates keep the stamped artifact honest.
		expect(idsFiring('https://github.com/Great-Falls-Tool-Bus/gftb-site/commit/deadbee')).toContain(
			'internal-tracker-reference',
		);
		expect(
			idsFiring('https://github.com/Great-Falls-Tool-Bus/gftb-site/commit/deadbeefdeadbeefdeadbeefdeadbeefdeadbeef'),
		).toContain('internal-tracker-reference');
		// The shape the fixed footer actually renders when stamped is clean.
		expect([...idsFiring('built from <code>deadbee</code>')]).toEqual([]);
	});

	it('keeps the layout from rebuilding a commit URL at the provenance site', () => {
		// Structural half of the same guard: the one place the stamped sha
		// reaches markup must never interpolate it into a /commit/ path.
		const layout = readFileSync(path.join(REPO_ROOT, 'src/routes/+layout.svelte'), 'utf8');
		expect(layout).not.toMatch(/\/commit\//u);
	});

	it('flags a private list archive but not the public one', () => {
		expect(idsFiring('https://lists.latoolb.us/hyperkitty/list/keyholders@latoolb.us/')).toContain(
			'private-list-archive',
		);
		expect(idsFiring('https://lists.latoolb.us/hyperkitty/list/discuss@latoolb.us/')).not.toContain(
			'private-list-archive',
		);
	});

	// Operator interview 2026-10-04 (TIN-5371, TIN-5351): the gated membership
	// links live in the member app's manifest, never in public HTML or JS. The
	// manifest URL itself is the one member-app address the bundle may hold.
	// Operator rulings 2026-11-14 narrow that: the header, hero and footer Join
	// links, marked data-public-join, may be plain links, and so may the exact
	// sign-in and member-area links of the members footer, each marked
	// data-public-member with its paired value. The operator direction of
	// December 12, 2026 adds the public members Tools pages and the application
	// form, marked or not. Every other /join anchor and every other member-app
	// address stays forbidden.
	it('forbids member-app addresses and /join links in public output, but allows the manifest URL', () => {
		const manifest = 'https://members.greatfallstoolbus.org/api/public-surface';
		expect(idsFiring(`const u="${manifest}";`)).not.toContain('gated-member-app-url');
		expect(idsFiring(`fetch('${manifest}',{credentials:'include'})`)).not.toContain('gated-member-app-url');
		for (const leaked of [
			'<a href="https://members.greatfallstoolbus.org/login">Sign in</a>',
			'<a href="https://members.greatfallstoolbus.org/apply/verify">Apply</a>',
			'href:"https://members.greatfallstoolbus.org/"',
			'https://members.greatfallstoolbus.org',
			`${manifest}/extra`,
			'https://members.greatfallstoolbus.org/api/public-surface-v2',
		]) {
			expect(idsFiring(leaked), leaked).toContain('gated-member-app-url');
		}
		for (const leaked of [
			'<a href="/join">Join</a>',
			'<a href="/join/">Join</a>',
			"<a class=x href='/join'>Join</a>",
			'<a href=/join>Join</a>',
			'<a href="/join#applications">Join</a>',
			'<a href="https://greatfallstoolbus.org/join">Join</a>',
			'{href:"/join",label:"Join"}',
			'$.set_attribute(a,"href","/join")',
			// Only the header, hero and footer marks pass, and a mark covers its own anchor only.
			'<a data-public-join="sidebar" href="/join/">Join</a>',
			'<a data-public-join="heroic" href="/join/">Join</a>',
			'<a data-public-join="" href="/join/">Join</a>',
			'<a data-public-join="hero" href="/join/">Join</a><a href="/join/">Join</a>',
			'<a class="button" href="/join/" title="data-public-join=hero">Join</a>',
		]) {
			expect(idsFiring(leaked), leaked).toContain('gated-join-link');
		}
		// The plain header and hero Join links (operator ruling 2026-11-14), as the
		// prerendered HTML and the compiled client template carry them.
		for (const sanctioned of [
			'<a data-public-join="header" href="/join/">Join</a>',
			'<a data-public-join="header" href="/join/" aria-current="page">Join</a>',
			'<a class="button" data-public-join="hero" href="/join/">Join</a>',
			'`<a data-public-join="header" href="/join/">Join</a>`',
			'<a data-public-join=hero href=/join/>Join</a>',
			'<a data-public-join="footer" href="/join/">Join</a>',
		]) {
			expect(idsFiring(sanctioned), sanctioned).not.toContain('gated-join-link');
		}
		// The members footer and header sign in (operator ruling 2026-11-14): each
		// exact URL passes only on an anchor whose mark, before the href, is its pair.
		const MEMBERS = 'https://members.greatfallstoolbus.org';
		for (const sanctioned of [
			`<a data-public-member="sign-in" href="${MEMBERS}/login">Sign in</a>`,
			`<a data-public-member="membership" href="${MEMBERS}/membership">Membership</a>`,
			`<a data-public-member="tools" href="${MEMBERS}/tools">Tools</a>`,
			`<a data-public-member="contribution" href="${MEMBERS}/contribution">Contribution</a>`,
			`<a data-public-member="mailbox" href="${MEMBERS}/membership">Mailbox name</a>`,
			`<a class="x" data-public-member="tools" href="${MEMBERS}/tools">Tools</a>`,
			// The home Tools button (TIN-3814): a class before the mark still passes.
			`<a class="button" data-public-member="tools" href="${MEMBERS}/tools">Browse the tools</a>`,
			`\`<li><a data-public-member="sign-in" href="${MEMBERS}/login">Sign in</a></li>\``,
		]) {
			expect(idsFiring(sanctioned), sanctioned).not.toContain('gated-member-app-url');
		}
		// Jess, December 12, 2026, "Megaphone decisions": the public
		// members notices page, the feed the Notices band reads and one notice page.
		for (const sanctioned of [
			`fetch("${MEMBERS}/notices.json",{credentials:"omit"})`,
			`<a href="${MEMBERS}/notices">All notices</a>`,
			`<a href="${MEMBERS}/notices/33333333-3333-4333-8333-333333333333">Bus day</a>`,
		]) {
			expect(idsFiring(sanctioned), sanctioned).not.toContain('gated-member-app-url');
		}
		// Jess, December 13, 2026, "Mail each keyholder directly (Recommended)":
		// the contact form and the RSVP dialog post to the members contact route.
		for (const sanctioned of [`const u="${MEMBERS}/api/contact";`, `challengeurl="${MEMBERS}/api/contact/challenge"`]) {
			expect(idsFiring(sanctioned), sanctioned).not.toContain('gated-member-app-url');
		}
		for (const leaked of [
			`"${MEMBERS}/api/contacts"`,
			`"${MEMBERS}/api/contact/other"`,
			`"${MEMBERS}/api/contact/challenge/x"`,
			`"${MEMBERS}/api/contact.json"`,
		]) {
			expect(idsFiring(leaked), leaked).toContain('gated-member-app-url');
		}
		// Jess, December 16, 2026, "Yes, anyone can give": the give page's card
		// step posts to the members give route and fetches its challenge.
		for (const sanctioned of [
			`const u="${MEMBERS}/api/give/checkout";`,
			`challengeurl="${MEMBERS}/api/give/challenge"`,
		]) {
			expect(idsFiring(sanctioned), sanctioned).not.toContain('gated-member-app-url');
		}
		for (const leaked of [
			`"${MEMBERS}/api/give"`,
			`"${MEMBERS}/api/give/other"`,
			`"${MEMBERS}/api/give/checkout/x"`,
			`"${MEMBERS}/api/give/challenge.json"`,
			`"${MEMBERS}/api/gifts"`,
		]) {
			expect(idsFiring(leaked), leaked).toContain('gated-member-app-url');
		}
		// Anything else that only starts like a notices address still fails.
		for (const leaked of [
			`"${MEMBERS}/notices-admin"`,
			`"${MEMBERS}/notices/new"`,
			`"${MEMBERS}/notices/33333333-3333-4333-8333-333333333333/edit"`,
			`"${MEMBERS}/notices.json/extra"`,
			`"${MEMBERS}/megaphone"`,
		]) {
			expect(idsFiring(leaked), leaked).toContain('gated-member-app-url');
		}
		for (const leaked of [
			// a members URL with no mark, or the mark after the href
			`<a href="${MEMBERS}/login">Sign in</a>`,
			`<a href="${MEMBERS}/login" data-public-member="sign-in">Sign in</a>`,
			// a mark on the wrong URL, or a mark value outside the fixed set
			`<a data-public-member="tools" href="${MEMBERS}/login">x</a>`,
			// the retired tools target, and paths that only start like a public one
			`<a data-public-member="tools" href="${MEMBERS}/scan">Tools</a>`,
			`<a data-public-member="tools" href="${MEMBERS}/toolshed">x</a>`,
			`<a data-public-member="tools" href="${MEMBERS}/tools-admin">x</a>`,
			`"${MEMBERS}/tool-care"`,
			`"${MEMBERS}/intake/listings"`,
			`<a data-public-member="sign-in" href="${MEMBERS}/membership">x</a>`,
			`<a data-public-member="keyholder" href="${MEMBERS}/review">Review</a>`,
			`<a data-public-member="apply" href="${MEMBERS}/apply/withdraw">x</a>`,
			`"${MEMBERS}/applying"`,
			`"${MEMBERS}/applications"`,
			// anything beyond the exact URL: a query, a deeper path, http
			`<a data-public-member="sign-in" href="${MEMBERS}/login?returnTo=/home">x</a>`,
			`<a data-public-member="membership" href="${MEMBERS}/membership/leave">x</a>`,
			`<a data-public-member="sign-in" href="http://members.greatfallstoolbus.org/login">x</a>`,
			// a bare URL or a script form, even of an allowed path
			`${MEMBERS}/login`,
			`{href:"${MEMBERS}/login"}`,
			`<a data-public-member="sign-in" href="/x">x</a> "${MEMBERS}/login"`,
			// role pages stay forbidden whatever the mark
			`<a data-public-member="membership" href="${MEMBERS}/review">x</a>`,
			`<a data-public-member="contribution" href="${MEMBERS}/contributions">x</a>`,
		]) {
			expect(idsFiring(leaked), leaked).toContain('gated-member-app-url');
		}
		// The mark lifts nothing else: a marked anchor to the member host still fails.
		for (const leaked of [
			'<a data-public-join="header" href="https://members.greatfallstoolbus.org/review">Review</a>',
			'<a data-public-join="hero" href="https://members.greatfallstoolbus.org/login">Sign in</a>',
		]) {
			expect(idsFiring(leaked), leaked).toContain('gated-member-app-url');
		}
		// Operator direction of December 12, 2026: this site shows tools like a
		// shop. The public members Tools pages and everything under them (the
		// cards the window reads, each tool page and each photo) and the
		// application form may appear in markup and in script, marked or not.
		for (const sanctioned of [
			`fetch("${MEMBERS}/tools/cards.json",{credentials:"omit"})`,
			`const t="${MEMBERS}/tools";`,
			'`' + MEMBERS + '/tools/${e}`',
			`<a href="${MEMBERS}/tools/cordless-drill">Cordless drill</a>`,
			`<a data-public-member="tools" href="${MEMBERS}/tools?q=drill">x</a>`,
			`<form role="search" method="GET" action="${MEMBERS}/tools">`,
			`<img src="${MEMBERS}/tools/photo/${'a'.repeat(64)}/480.jpg" alt="">`,
			`<a class="button" data-public-member="apply" href="${MEMBERS}/apply">Apply</a>`,
			`<a href="${MEMBERS}/apply?tool=cordless-drill">Join to borrow</a>`,
		]) {
			expect(idsFiring(sanctioned), sanctioned).not.toContain('gated-member-app-url');
		}
		for (const fine of [
			'<a href="/joinery">x</a>',
			'<link rel="canonical" href="https://greatfallstoolbus.org/">',
			'<link rel="canonical" href="https://greatfallstoolbus.org/join/">',
			'<meta property="og:url" content="https://greatfallstoolbus.org/join/">',
			'<a href="/contact">Tell us you are interested</a>',
			'pathname === "/join"',
			'<h2>How membership works</h2>',
		]) {
			expect(idsFiring(fine), fine).not.toContain('gated-join-link');
		}
		expect(idsFiring('<a>Member sign in</a>')).toContain('gated-member-label');
		expect(idsFiring('<a>Sign in</a>')).not.toContain('gated-member-label');
	});

	it('flags any outbound host or mailbox that has not been reviewed', () => {
		expect(idsFiring('<a href="https://analytics.example.com/x">x</a>')).toContain('unreviewed-outbound-host');
		expect(idsFiring('<a href="https://greatfallstoolbus.org/">home</a>')).not.toContain('unreviewed-outbound-host');
		expect(idsFiring('mailto:someone@example.com')).toContain('unreviewed-mailbox');
		expect(idsFiring('mailto:keyholders@latoolb.us')).not.toContain('unreviewed-mailbox');
	});

	it('accepts operator-supplied literals without them ever being checked in', () => {
		const findings = scanText('fixture.html', 'The host is Someone Private.', {
			deniedLiterals: ['Someone Private'],
		});
		expect(findings.map((finding) => finding.ruleId)).toContain('operator-denied-literal');
		expect(scanText('fixture.html', 'The host is Someone Private.').map((f) => f.ruleId)).not.toContain(
			'operator-denied-literal',
		);
	});

	it('redacts the matched material in its own report', () => {
		const report = formatFindings(scanText('fixture.html', `token: ${FAKE_FORGE_TOKEN}`));
		expect(report).toContain('<<redacted>>');
		expect(report).not.toContain(FAKE_FORGE_TOKEN);
	});

	it('reports the file and line of each finding', () => {
		const findings = scanFiles([{ path: 'a.html', text: 'ok\nok\n10.0.0.1\n' }]);
		expect(findings).toHaveLength(1);
		expect(findings[0]).toMatchObject({ file: 'a.html', line: 3, ruleId: 'private-network-address' });
	});
});

describe('leak-scan over the checked-in public inputs', () => {
	// The published artefact is gated by `//:scanned_build`; this proves the same
	// rules already hold for the reviewed sources that produce it.
	const publicRoots = ['src/routes', 'src/content', 'src/lib/components', 'static'];
	const textExtensions = new Set(['.html', '.svelte', '.svx', '.svg', '.txt', '.xml', '.css', '.ts', '.js']);

	const files: Array<{ path: string; text: string }> = [];
	for (const root of publicRoots) {
		const walk = (directory: string) => {
			for (const entry of readdirSync(directory)) {
				const absolute = path.join(directory, entry);
				if (statSync(absolute).isDirectory()) {
					walk(absolute);
					continue;
				}
				if (!textExtensions.has(path.extname(absolute).toLowerCase())) continue;
				files.push({ path: path.relative(repoRoot, absolute), text: readFileSync(absolute, 'utf8') });
			}
		};
		walk(path.join(repoRoot, root));
	}

	it('found the public inputs it claims to scan', () => {
		expect(files.length).toBeGreaterThan(5);
		expect(files.map((file) => file.path)).toContain('src/routes/+page.svelte');
	});

	it('carries no leak-scan findings', () => {
		const findings = scanFiles(files);
		expect(formatFindings(findings)).toBe('leak-scan: no findings');
	});

	it('keeps the reviewed allowlists tight', () => {
		expect(ALLOWED_MAILBOXES).toEqual(['keyholders@latoolb.us', 'discuss@latoolb.us']);
		for (const host of ALLOWED_HOSTS) expect(host).not.toMatch(/^\*|\s/u);
		expect(ALLOWED_HOSTS).toContain('greatfallstoolbus.org');
		// The form handler keeps the list signup. The contact form and the RSVP
		// dialog post to the members host below.
		expect(ALLOWED_HOSTS).toContain('forms.latoolb.us');
		// The gated manifest's host, protected by Cloudflare Access (operator
		// interview 2026-10-04). Only the manifest URL may name it: the
		// gated-member-app-url rule refuses every other member-app address.
		expect(ALLOWED_HOSTS).toContain('members.greatfallstoolbus.org');
		// The footer's xoxd.ai group links each service's bare home page
		// (TIN-3814). The translator link is off (SHOW_TRANSLATOR_LINK in
		// src/lib/nav-items.ts), and its address stays allowed so that one line
		// puts it back. The bare apex xoxd.ai stays off the list.
		expect(ALLOWED_HOSTS).toContain('search.xoxd.ai');
		expect(ALLOWED_HOSTS).toContain('latranslate.xoxd.ai');
		expect(ALLOWED_HOSTS).not.toContain('xoxd.ai');
	});
});

// B1 regression gate (PR #33 review comment
// https://github.com/Great-Falls-Tool-Bus/gftb-site/pull/33#issuecomment-5364998251):
// an eager `import.meta.glob` over src/content/log/*.svx made every draft's
// title, summary, and full body a static import, so it shipped to every
// visitor in build/_app/immutable/chunks/* regardless of the `published`
// runtime filter — proven by grepping a real build for the exact draft
// prose. The fix (src/lib/generated/log-manifest.ts,
// scripts/build-log-manifest.mjs) excludes unpublished entries at
// generation time, outside Vite's module graph entirely. This does not
// re-run a real `vite build` (`//:scanned_build` does that, for the reason its
// own comment gives: it needs a real build and so cannot live in the unit
// suite) — it proves the DETECTION mechanism that
// scripts/check-build-output.mjs runs against the copied build would catch
// a regression, against a synthetic "leaked chunk" shaped exactly like the
// review's grep proof.
describe('content-train B1: unpublished drafts never reach a build artefact', () => {
	const logDir = path.join(repoRoot, 'src/content/log');
	const draftLiterals = distinctiveDraftLiterals(readLogEntries(logDir));

	it('finds at least one published:false draft to test against', () => {
		expect(draftLiterals.length).toBeGreaterThan(0);
	});

	it('every distinctive draft literal is absent from the checked-in, client-reachable manifest', () => {
		const manifest = readFileSync(path.join(repoRoot, 'src/lib/generated/log-manifest.ts'), 'utf8');
		for (const literal of draftLiterals) {
			expect(manifest, `"${literal}" leaked into log-manifest.ts`).not.toContain(literal);
		}
	});

	it('would catch the exact review-proven leak shape if it ever regressed', () => {
		// Shaped like the review's own grep proof: a minified bundle chunk that
		// inlines a draft's metadata object literal, unrelated bytes around it.
		const leakedChunk = `…,M={date:\`2026-08-20\`,title:\`${draftLiterals[0]}\`,summary:\`x\`,tags:[],published:!1}…`;
		const root = mkdtempSync(path.join(tmpdir(), 'gftb-b1-regression-'));
		writeFileSync(path.join(root, 'chunk.js'), leakedChunk, 'utf8');
		const report = scanBuildDirectory(root, { deniedLiterals: draftLiterals });
		expect(report.findings.map((finding) => finding.ruleId)).toContain('operator-denied-literal');
	});

	it('scripts/check-build-output.mjs always folds draft literals into the denylist, unconditionally', () => {
		// Belt and braces over the wiring: this is what makes `//:scanned_build`
		// and `just leak-scan-stamped` (both real-artefact gates) enforce the row
		// above on the actual build/ directory, without an operator having to
		// remember to set GFTB_LEAK_SCAN_DENY.
		const runner = readFileSync(path.join(repoRoot, 'scripts/check-build-output.mjs'), 'utf8');
		expect(runner).toContain("from './lib/log-content.mjs'");
		expect(runner).toContain('distinctiveDraftLiterals');
	});
});

describe('collectFiles fails closed on unknown file types', () => {
	// A scanner whose stated purpose is proving the ABSENCE of secrets must never
	// report "clean" over bytes it silently declined to open. Anything in neither
	// TEXT_EXTENSIONS nor SKIP_EXTENSIONS is a human decision, not a default.
	const publishedTree = (files: Record<string, string>) => {
		const root = mkdtempSync(path.join(tmpdir(), 'gftb-leak-scan-'));
		for (const [relative, text] of Object.entries(files)) {
			const absolute = path.join(root, relative);
			mkdirSync(path.dirname(absolute), { recursive: true });
			writeFileSync(absolute, text, 'utf8');
		}
		return root;
	};

	it('classifies every extension it walks as text or knowingly-opaque', () => {
		for (const extension of TEXT_EXTENSIONS) expect(SKIP_EXTENSIONS.has(extension)).toBe(false);
		expect(TEXT_EXTENSIONS.has('')).toBe(true);
	});

	it('collects the text output and skips the opaque output', () => {
		const root = publishedTree({
			'index.html': '<!doctype html>',
			_headers: 'X-Frame-Options: DENY',
			'nested/app.js': 'export {};',
			'font.woff2': 'binary',
			'photo.png': 'binary',
		});
		expect(collectFiles(root).map((file) => path.relative(root, file))).toEqual([
			'_headers',
			'index.html',
			path.join('nested', 'app.js'),
		]);
	});

	it('throws, naming every offending file, rather than skipping an unknown type', () => {
		const root = publishedTree({
			'index.html': '<!doctype html>',
			'site.csv': 'a,b',
			'nested/schedule.ics': 'BEGIN:VCALENDAR',
		});
		let raised: unknown;
		try {
			collectFiles(root);
		} catch (error) {
			raised = error;
		}
		expect(raised).toBeInstanceOf(UnclassifiedOutputError);
		const message = (raised as Error).message;
		expect(message).toContain('site.csv');
		expect(message).toContain('schedule.ics');
		expect(message).toContain('TEXT_EXTENSIONS');
		expect(message).toContain('SKIP_EXTENSIONS');
	});

	it('propagates the same failure through the directory scan the gate runs', () => {
		const root = publishedTree({ 'index.html': '<!doctype html>', 'notes.md': '# hi' });
		expect(() => scanBuildDirectory(root)).toThrow(UnclassifiedOutputError);
	});

	it('scans a clean published tree end to end', () => {
		const root = publishedTree({ 'index.html': '<a href="https://greatfallstoolbus.org/">home</a>' });
		const report = scanBuildDirectory(root);
		expect(report.files).toHaveLength(1);
		expect(report.findings).toEqual([]);
	});
});

describe('the leak-scan gate has exactly one implementation', () => {
	const runner = readFileSync(path.join(repoRoot, 'scripts/check-build-output.mjs'), 'utf8');

	it('imports the tested module instead of re-deriving the scan', () => {
		expect(runner).toContain("from './lib/leak-scan.mjs'");
		// The runner may only do CLI work: argv, exit codes, printing. Any of these
		// tokens reappearing here means a second copy of the scanner has grown back.
		for (const forbidden of ['function scanText', 'function collectFiles', 'matchAll(', 'new RegExp(', 'rules:']) {
			expect(runner, `check-build-output.mjs must not re-implement ${forbidden}`).not.toContain(forbidden);
		}
	});
});

describe('the credential ruleset stays unreachable from shipped code', () => {
	// Belt and braces over the file location: scripts/lib is outside the SvelteKit
	// library root, so #lib cannot resolve it, and eslint.config.ts adds a
	// no-restricted-imports guard. This proves the guard's premise still holds.
	const routeFiles: string[] = [];
	const walk = (directory: string) => {
		for (const entry of readdirSync(directory)) {
			const absolute = path.join(directory, entry);
			if (statSync(absolute).isDirectory()) {
				walk(absolute);
				continue;
			}
			if (/\.(svelte|ts|js)$/u.test(absolute)) routeFiles.push(absolute);
		}
	};
	walk(path.join(repoRoot, 'src/routes'));
	walk(path.join(repoRoot, 'src/lib/components'));

	it('found the shipped sources it claims to check', () => {
		expect(routeFiles.length).toBeGreaterThan(3);
	});

	it('never imports the test-only modules under scripts/lib', () => {
		for (const file of routeFiles) {
			const source = readFileSync(file, 'utf8');
			expect(source, `${path.relative(repoRoot, file)} imports scripts/lib`).not.toMatch(
				/from\s+['"][^'"]*scripts\/lib\//u,
			);
		}
	});
});

describe('stamped tailnet probe host allowance', () => {
	const probeUrl = 'https://gftb-probe.example.ts.net/probe.svg';
	const probeHost = 'gftb-probe.example.ts.net';
	const bundle = `const u="${probeUrl}";`;
	const ids = (text: string, host?: string) =>
		new Set(scanText('fixture.js', text, { allowedTailnetProbeHost: host }).map((finding) => finding.ruleId));

	it('rejects the probe URL when no host is stamped', () => {
		const fired = ids(bundle);
		expect(fired).toContain('internal-hostname');
		expect(fired).toContain('unreviewed-outbound-host');
	});

	it('allows exactly the stamped host and nothing else', () => {
		expect(ids(bundle, probeHost).size).toBe(0);
		expect(ids('const u="https://other.example.ts.net/probe.svg";', probeHost)).toContain('internal-hostname');
		expect(ids('const u="https://x.gftb-probe.example.ts.net/";', probeHost)).toContain('internal-hostname');
		expect(ids('const u="https://api.svc.cluster.local/";', probeHost)).toContain('internal-hostname');
		expect(ids('const a="100.101.102.103";', probeHost)).toContain('private-network-address');
	});

	it('parses only https://<node>.<tailnet>.ts.net/<path>', () => {
		expect(tailnetProbeHost('')).toBe('');
		expect(tailnetProbeHost(undefined)).toBe('');
		expect(tailnetProbeHost('__EMPTY__')).toBe('');
		expect(tailnetProbeHost(probeUrl)).toBe(probeHost);
		for (const bad of [
			'http://gftb-probe.example.ts.net/probe.svg',
			'https://gftb-probe.example.ts.net:443/probe.svg',
			'https://gftb-probe.example.ts.net/probe.svg?x=1',
			'https://user@gftb-probe.example.ts.net/probe.svg',
			'https://a.b.example.ts.net/probe.svg',
			'https://example.ts.net/probe.svg',
			'https://gftb-probe.example.com/probe.svg',
			'https://GFTB-PROBE.example.ts.net/probe.svg',
		]) {
			expect(() => tailnetProbeHost(bad), bad).toThrow(/must be https:/u);
		}
	});

	it('rejects a malformed allowance instead of widening the scan', () => {
		expect(() => scanText('fixture.js', bundle, { allowedTailnetProbeHost: 'svc.cluster.local' })).toThrow();
	});
});
