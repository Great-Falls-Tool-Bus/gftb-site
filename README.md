# Great Falls Tool Bus public site

This repository holds the pages, goals and build logs for the Great Falls Tool Bus in Lewiston and Auburn, Maine.
SvelteKit builds the static site. The contact form and the work session RSVP send requests to the members site at
`members.greatfallstoolbus.org`. The list signup sends requests to `forms.latoolb.us`. The footer search opens `search.xoxd.ai`.

Fork the repository and start the development server in its pinned Nix shell.

```sh
gh repo fork Great-Falls-Tool-Bus/gftb-site --clone --remote
cd gftb-site
nix develop
just setup
just dev
```

To write a post, you need only a GitHub account and a browser.
[Write a post](docs/write-a-post.md) has the links that open a ready-made file.
A maintainer merges it, and it shows on the site at the next site release.

Content editing needs no site `.env` file. Drafts are public on GitHub. See the [content guide](docs/content-train.md) before sharing a log entry.
Run `just check` for the full local suite. The Linux lab merge gate is `just gate-deploy`.
The [Justfile](Justfile) lists the recipes. Submit signed changes from your fork under the [contribution contract](CONTRIBUTING.md) and [standing rules](docs/operating-rules.md).

Tinyland, Inc. provides the infrastructure. GFTB is an alpha adopter of the GloriousFlywheel build system.
The [owner release runbook](https://github.com/Great-Falls-Tool-Bus/great-falls-tool-bus-infra/blob/main/docs/runbooks/oncluster-web-cutover.md) covers deployment and credential custody.

Software uses the zlib license. GFTB writing uses CC BY-SA 4.0. Third-party
credits are in [NOTICE](NOTICE) and [the attribution record](docs/attribution.md).
