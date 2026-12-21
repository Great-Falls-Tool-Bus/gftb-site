<script lang="ts">
	import SourceLink from '#lib/components/SourceLink.svelte';

	// The private meta repository builds each agreement from LaTeX with tectonic. MODULE.bazel
	// pins the public release URL and sha256. Serve the PDFs from /agreements/ so they stay
	// outside this route’s output directory. Each document carries its own date.
	//
	// Every version of the Member Agreement is listed here, newest first. The highest version
	// is the current one, the version a member agrees to on the members site, and every other
	// version is marked superseded. Version 2 has no public release yet, so it has no PDF here
	// (the members site's legal index says the same: Version 1 is the only one published as a
	// PDF).
	interface MemberAgreementVersion {
		version: number;
		file: string | null;
	}
	const memberAgreementVersions: readonly MemberAgreementVersion[] = [
		{ version: 2, file: null },
		{ version: 1, file: '/agreements/member-agreement-v1.pdf' },
	];
	const currentVersion = Math.max(...memberAgreementVersions.map((entry) => entry.version));

	interface LegalDocument {
		id: string;
		title: string;
		file: string | null;
		label: string;
		note: string | null;
	}
	const documents: readonly LegalDocument[] = [
		...memberAgreementVersions.map((entry) => ({
			id: entry.version === currentVersion ? 'member-agreement' : `member-agreement-v${entry.version}`,
			title: `Member Agreement, Version ${entry.version}`,
			file: entry.file,
			label: `Member Agreement v${entry.version}`,
			note:
				entry.version === currentVersion
					? 'The current version. A member agrees to it on the members site when a membership becomes active. It has no PDF on this site yet.'
					: `Superseded by Version ${currentVersion}. A member who agreed to Version ${entry.version} stays on it.`,
		})),
		{
			id: 'code-of-conduct',
			title: 'Code of Conduct',
			file: '/agreements/code-of-conduct.pdf',
			label: 'Code of Conduct',
			note: null,
		},
	];
</script>

<div class="page-shell">
	<nav class="breadcrumbs" aria-label="Breadcrumb">
		<ol>
			<li><a href="/">Home</a></li>
			<li aria-current="page">Legal</li>
		</ol>
	</nav>

	<article class="log-entry">
		<header class="log-entry__header">
			<h1>Legal</h1>
			<p>
				The club's agreements, as the documents themselves. Each published one opens inline and downloads as a
				PDF.
			</p>
		</header>

		<div class="log-entry__body">
			{#each documents as doc (doc.id)}
				<section id={doc.id} aria-labelledby={`${doc.id}-title`}>
					<h2 id={`${doc.id}-title`}>{doc.title}</h2>
					{#if doc.note}<p class="legal-version-note">{doc.note}</p>{/if}
					{#if doc.file}
						<object data={doc.file} type="application/pdf" class="pdf-embed" aria-label={doc.title}>
							<p>Your browser does not show PDFs inline. <a href={doc.file}>Open the {doc.label} (PDF)</a>.</p>
						</object>
						<p class="pdf-print-link"><a href={doc.file}>{doc.label} (PDF)</a></p>
						<p><a href={doc.file} download>Download the {doc.label}</a></p>
					{/if}
				</section>
			{/each}
			<p>
				Questions about any of these documents go through the <a href="/contact">contact page</a>. Privacy has its own
				<a href="/privacy">page</a>.
			</p>
		</div>
	</article>

	<SourceLink routeId="/legal" />
</div>
