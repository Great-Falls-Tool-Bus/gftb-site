# Great Falls Tool Bus public static site
set dotenv-load
set shell := ["bash", "-euo", "pipefail", "-c"]

root := justfile_directory()

# The tailnet probe the footer button asks (operator ruling 2026-10-05). The
# URL is not a secret: it ships in the public bundle and the leak scan allows
# exactly this host (scripts/bazel/workspace-status.sh stamps it). A caller may
# override it, or set it empty for a build that carries no tailnet name.
export PUBLIC_TAILNET_PROBE_URL := env_var_or_default("PUBLIC_TAILNET_PROBE_URL", "https://gftb-probe.taila4c78d.ts.net/v1/tailnet")

# C8 (TIN-7477): aspect_tools_telemetry otherwise runs a host curl to
# telemetry.aspect.build from every lane that evaluates the rules_js graph.
export ASPECT_TOOLS_TELEMETRY := "off"

_default:
    @just --list --unsorted

# Install the git hooks, then give editors a node_modules/ and the SvelteKit
# types (R577, R583, TIN-7477). No host package manager runs: //:ide_setup
# links node_modules/ into the Bazel-built package store and copies $app and
# .svelte-kit from //:sveltekit_types. The lock itself changes only in
# xoxd-ai/bazel-payloads (its lock-update workflow), never here.
setup: hooks-install
    cd {{ root }} && bazelisk run //:ide_setup

# Regenerate the Bazel module graph, including every declared extension.
# Run from a clean checkout in the locked Nix shell; review MODULE.bazel.lock.
# One-shot tooling call: --batch leaves no resident server behind (R472).
module-lock:
    cd {{ root }} && USE_BAZEL_VERSION="$(cat .bazelversion)" BAZELISK_SKIP_WRAPPER=1 bazelisk --nosystem_rc --nohome_rc --batch mod deps --lockfile_mode=update

flake-lock:
    cd {{ root }} && nix flake lock

# Interactive dev server: a local Bazel server by design, not a check.
# The server exits after the idle limit (120 s from .bazelrc unless a home rc
# or the command line sets another); `bazelisk shutdown` ends it now.
dev:
    cd {{ root }} && bazelisk run //:dev

dev-open:
    cd {{ root }} && bazelisk run //:dev -- --open

# Local/operator materialization of the same fail-closed //:scanned_build graph
# packaged by //:deployment_bundle. The action fabric executes the finite plan
# through the compiled client; this recipe is not a CI or execution fallback.
#
# //:scanned_build copies //:build and leak-scans that copy in one Bazel action.
# A failed scan yields no declared output, so an unscanned build cannot reach
# this recipe or the owner publication transaction.
# Materialization is publish-once: the destination must be absent, and any
# existing output or transaction residue fails closed and remains untouched.
build:
    cd {{ root }} && bazelisk build //:scanned_build
    cd {{ root }} && python3 scripts/bazel_output.py materialize --source bazel-bin/scanned-build --destination build

preview port="4173": build
    cd {{ root }} && python3 scripts/bazel_output.py preview --port {{ port }}

preview-only port="4173":
    cd {{ root }} && python3 scripts/bazel_output.py preview --port {{ port }}

clean:
    rm -rf {{ root }}/build {{ root }}/.svelte-kit {{ root }}/.bundle-stats

typecheck:
    cd {{ root }} && bazelisk test //:svelte_check_test

# svelte_check_bin runs in BUILD_WORKSPACE_DIRECTORY under --watch, so it
# watches the checkout, not the runfiles.
typecheck-watch:
    cd {{ root }} && bazelisk run //:ide_setup
    cd {{ root }} && bazelisk run //:svelte_check_bin -- --watch

lint:
    cd {{ root }} && bazelisk test //:lint_suite

[positional-arguments]
format *paths=".": format-nix
    cd {{ root }} && bazelisk run //:prettier_write -- "$@"

format-nix:
    cd {{ root }} && nixfmt flake.nix

format-check: format-check-nix
    cd {{ root }} && bazelisk test //:prettier_check_test

format-check-nix:
    cd {{ root }} && nixfmt --check flake.nix

test-unit:
    cd {{ root }} && bazelisk test //:unit_tests

test-coverage:
    cd {{ root }} && bazelisk build //:unit_test_coverage
    cd {{ root }} && python3 scripts/bazel_output.py materialize --source bazel-bin/coverage --destination coverage --required-path index.html

# All 29 e2e specs (R583, TIN-7477) against the declared //:build, with the
# Chromium that tools/chromium resolves from the Nix store
# (tools/chromium/nix-paths.json, refreshed by `just chromium-pin`). No CDN
# browser, no patchelf, no preview server.
test-e2e:
    cd {{ root }} && BUILD_COMMIT_SHA="${BUILD_COMMIT_SHA:-$(git rev-parse HEAD)}" bazelisk test //:e2e_test

# The public give page spec alone over //:build (TIN-3818), and the check that
# both members give addresses and every give copy string are in that build.
test-give-page:
    cd {{ root }} && BUILD_COMMIT_SHA="${BUILD_COMMIT_SHA:-$(git rev-parse HEAD)}" bazelisk test //:give_page_browser_test //:give_page_on_build_test

# Refresh tools/chromium/nix-paths.json from the flake's e2e-chromium output
# and realise it for this host. The Chromium revision must equal the one the
# locked @playwright/test drives; tools/chromium/pin.py refuses otherwise.
chromium-pin:
    cd {{ root }} && python3 tools/chromium/pin.py --write

# R575 closure test (TIN-7477, contract test 2): vendor //:lint_suite into a
# fresh directory with a fresh repository cache and fail unless (a) no npm
# sources repository exists beside the __links repositories, (b) no fetch
# event names registry.npmjs.org or nodejs.org, (c) every lint-closure entry
# of the P0 lock has a replacement tag, and (d) no chromium_nix repository was
# fetched (critique N1).
lint-closure:
    cd {{ root }} && python3 scripts/bazel/lint_closure.py

secrets-scan-dir:
    cd {{ root }} && gitleaks dir --config .gitleaks.toml --redact --verbose .

secrets-scan:
    cd {{ root }} && gitleaks git --config .gitleaks.toml --redact --verbose .

endpoint-check:
    @cd {{ root }} && if grep -RInE '(grpc|grpcs)://|https?://[^[:space:]"]*(bazel-cache|reapi)|10\.[0-9]+\.[0-9]+\.[0-9]+' \
      --exclude-dir=.git --exclude-dir=.direnv --exclude-dir=node_modules --exclude='*.lock' \
      .bazelrc .github/workflows BUILD.bazel MODULE.bazel flake.nix 2>/dev/null; then \
      echo "endpoint-check: forbidden endpoint literal found" >&2; exit 1; \
    else echo "endpoint-check: no cache, executor, or private-network endpoint literals"; fi

# Derive the page/post source map (demo #94 pattern; addendum B1.2 wires the
# "Edit this page" affordance per log post). Agent-surface bans (no /agent
# route, no llms.txt, no agent-map.md) are enforced by
# scripts/lib/leak-scan-rules.json (source-map-or-dev-artifact) and
# test_public_agent_artifacts_are_absent in scripts/test-bazel-cutover-contracts.py.
source-map-build:
    cd {{ root }} && bazelisk run //:source_map_write

source-map-check:
    cd {{ root }} && bazelisk test //:source_map_drift_test

# Derive src/lib/generated/log-manifest.ts from src/content/log/*.svx —
# PUBLISHED entries only (B1 fix, PR #33 review: an eager glob over every
# entry, published or not, shipped every draft's prose to every visitor).
# src/lib/public-logs.ts imports this file and nothing else content-shaped,
# so an unpublished draft has no path into the client bundle. Mirrors
# source-map-build/-check exactly.
log-manifest-build:
    cd {{ root }} && bazelisk run //:log_manifest_write

log-manifest-check:
    cd {{ root }} && bazelisk test //:log_manifest_drift_test

# Derive src/lib/generated/goals-manifest.ts from src/content/goals/*.md,
# PUBLISHED entries only: the log-manifest pattern for the home page's
# near-term goals, help asks, and member benefits (operator ruling 2026-08-31).
goals-manifest-build:
    cd {{ root }} && bazelisk run //:goals_manifest_write

goals-manifest-check:
    cd {{ root }} && bazelisk test //:goals_manifest_drift_test

# Derive src/lib/generated/hours-manifest.ts from src/content/hours/*.json,
# PUBLISHED entries only and clock-free: the goals-manifest pattern for the
# staffed work sessions on the bus (operator interview 2026-10-02).
hours-manifest-build:
    cd {{ root }} && bazelisk run //:hours_manifest_write

hours-manifest-check:
    cd {{ root }} && bazelisk test //:hours_manifest_drift_test

# Read the members site's public cards feed and write
# src/lib/generated/tools-manifest.json, the data of the public tool pages and
# their sitemap rows. Run it, commit the file and release when a tool is added,
# renamed or removed. It keeps the slug, name, use, category, public photo,
# description and list of what comes with the tool, and drops every other
# field of the feed. The daily tools-manifest-refresh workflow runs the live
# check below and then this recipe.
tools-manifest-build:
    cd {{ root }} && bazelisk run //:tools_manifest_write

# No network: the committed file is what the generator writes.
tools-manifest-check:
    cd {{ root }} && bazelisk test //:tools_manifest_drift_test

# Network: fail when the committed tool pages differ from the live feed.
tools-manifest-check-live:
    cd {{ root }} && bazelisk run //:tools_manifest_write -- --check-live

conformance:
    cd {{ root }} && bazelisk test //:bazel_output_contract_test

# Git hooks (fork-first contribution; see CONTRIBUTING.md).
# The hook files, byte-identical to the organization .github mirror.
hook_files := "_lib.sh pre-commit commit-msg pre-push test.sh tooling-paths.txt"
hooks_mirror := "https://raw.githubusercontent.com/Great-Falls-Tool-Bus/.github/main/githooks"

# Use .githooks for this clone, push to the fork by default, and disable pushes to upstream.
hooks-install:
    #!/usr/bin/env bash
    set -euo pipefail
    cd "{{ root }}"
    git config core.hooksPath .githooks
    git config remote.pushDefault origin
    if git remote get-url upstream >/dev/null 2>&1; then
      git remote set-url --push upstream DISABLED-fork-first
    fi
    if [ "$(git config --get commit.gpgsign || true)" != "true" ]; then
      echo "warning: commit.gpgsign is not set; the pre-push hook refuses unsigned commits." >&2
      echo "         run: git config --global commit.gpgsign true (with a signing key configured)" >&2
    fi
    echo "Git hooks installed from .githooks; pushes default to origin."

# Fail when .githooks differs from the organization .github mirror.
hooks-check:
    #!/usr/bin/env bash
    set -euo pipefail
    cd "{{ root }}"
    tmp="$(mktemp -d)"
    trap 'rm -rf "$tmp"' EXIT
    status=0
    for f in {{ hook_files }}; do
      curl -fsSL "{{ hooks_mirror }}/$f" -o "$tmp/$f"
      if ! cmp -s "$tmp/$f" ".githooks/$f"; then
        echo "hooks-check: .githooks/$f differs from {{ hooks_mirror }}/$f" >&2
        status=1
      fi
    done
    [ "$status" -eq 0 ] && echo "hooks-check: .githooks matches the organization mirror."
    exit "$status"

# Run the hook self-test against a throwaway repository.
hooks-test:
    cd {{ root }} && bash .githooks/test.sh

# Byte-reproducibility proof for the printed apex QR: regenerate the code from
# the canonical URL and compare it to the committed artefact. The pinned URL is
# first cross-checked against package.json's `homepage` — the independent pin
# the retired decode test held — so a payload typo needs a coordinated edit in
# two files to pass. Independent DECODE verification is a manual scan, per the
# failure guidance below.
#
# Local consequence of the same source tree consumed by the finite v4 actions.
# The protected suite pins the operator-approved SVG bytes, payload, and
# parameters cacheably; this recipe additionally reproduces the bytes with
# qrencode for a maintainer changing the approved artifact.
#
# The `<!-- Created with qrencode X.Y.Z ... -->` provenance line is stripped from
# BOTH sides before comparing. It records the encoder build, not the symbol, so a
# nixpkgs patch bump of qrencode would otherwise break this gate for every
# developer with an opaque `cmp: differ: byte N`. The strip is anchored to the
# exact comment shape (only the version digits may vary): anything else on that
# line survives into the byte-compare and fails it. Every module, dimension and
# path command is still compared exactly.
qr-verify:
    #!/usr/bin/env bash
    set -euo pipefail
    cd {{ root }}
    committed="static/qr/greatfallstoolbus-apex.svg"
    umask 077
    tmp="$(mktemp -d)"
    tmp_parent="$(dirname -- "$tmp")"
    tmp_name="$(basename -- "$tmp")"
    [[ -n "$tmp" && -d "$tmp" && ! -L "$tmp" && -O "$tmp" && "$(stat -c '%a' -- "$tmp")" == "700" ]] || {
      echo "qr-verify: mktemp did not create a private owned directory" >&2
      exit 1
    }
    cleanup() {
      if [[ -z "$tmp" || ! -d "$tmp" || -L "$tmp" || ! -O "$tmp" || "$(dirname -- "$tmp")" != "$tmp_parent" || "$(basename -- "$tmp")" != "$tmp_name" || "$(stat -c '%a' -- "$tmp")" != "700" ]]; then
        echo "qr-verify: refusing unsafe temporary-directory cleanup target" >&2
        return 1
      fi
      rm -f -- "$tmp/apex.svg" "$tmp/committed.stripped" "$tmp/fresh.stripped" "$tmp/diff"
      rmdir -- "$tmp"
    }
    trap cleanup EXIT
    pinned_url="https://greatfallstoolbus.org/"
    homepage="$(python3 -c 'import json; print(json.load(open("package.json"))["homepage"])')"
    if [[ "${homepage}/" != "$pinned_url" ]]; then
      echo "qr-verify: pinned payload URL ($pinned_url) does not match package.json homepage ($homepage) — the two pins must agree" >&2
      exit 1
    fi
    qrencode --type=SVG --svg-path --level=H --margin=2 --size=4 --output="$tmp/apex.svg" "$pinned_url"
    strip_provenance='\|^<!-- Created with qrencode [0-9][0-9]*\.[0-9][0-9]*\.[0-9][0-9]* (https://fukuchi\.org/works/qrencode/index\.html) -->$|d'
    sed "$strip_provenance" "$committed" >"$tmp/committed.stripped"
    sed "$strip_provenance" "$tmp/apex.svg" >"$tmp/fresh.stripped"
    if ! diff -u "$tmp/committed.stripped" "$tmp/fresh.stripped" >"$tmp/diff"; then
      # The module path is one very long line; truncate it so the guidance below
      # is not pushed off the top of a CI log.
      echo "--- committed (a) vs fresh qrencode run (b), long lines truncated to 160 columns ---" >&2
      cut -c1-160 "$tmp/diff" | head -40 >&2
      cat >&2 <<'GUIDANCE'
    qr-verify FAILED: the committed printed QR is not what `just qr-generate` now produces.
    The encoder-version comment line is already ignored, so this is a real difference
    in the symbol, its geometry, or the encoder's output format.

    What to do:
      1. Did the payload change? The canonical apex URL is pinned in BOTH
         `just qr-generate` and `just qr-verify`. It must stay https://greatfallstoolbus.org/.
      2. Did the encoder parameters change? They are pinned to
         --type=SVG --svg-path --level=H --margin=2 --size=4 in both recipes.
      3. If the difference is intended, regenerate and RE-PROVE the artefact:
           just qr-generate
           just qr-verify
         then scan the regenerated code with a real reader and confirm it still
         yields the apex URL: nobody can proofread a printed QR code by eye.
    GUIDANCE
      exit 1
    fi
    echo "qr-verify: $committed matches a fresh qrencode run (encoder-version comment ignored, $(grep -c '' "$tmp/committed.stripped") lines compared)"

# Leak scan over a built artefact. scripts/check-build-output.mjs is a thin
# runner over scripts/lib/leak-scan.mjs — the same module src/lib/leak-scan.test.ts
# exercises, so the gate and its tests are one implementation, not two.
#
# Local artifact validation. //:deployment_bundle, which can package only
# //:scanned_build, stays on the lab-host gate (TIN-7477).
#
# Fails closed in three ways: a missing/empty directory is not a pass (exit 2), a
# file whose extension the scanner has no verdict for is not a pass (exit 2), and
# any finding is a failure (exit 1). Set GFTB_LEAK_SCAN_DENY to add operator-held
# literals; never commit them.
# Stamped-artifact leak-scan (review B1 regression row). A local `just build`
# stamps the literal 'unknown', so the footer provenance branch never renders
# and the ordinary artifact scan cannot see what a PUBLISH-lane build emits:
# .github/workflows/container-ghcr.yml sets BUILD_COMMIT_SHA, and its `build`
# dependency materializes //:scanned_build — so a stamped-only finding
# red-lines the OCI lane. This recipe closes that blind spot: build with a FIXED
# fake sha (constant on purpose —
# the stamped stable-status is identical across runs, so caches still hit
# when sources are unchanged), prove the stamp actually rendered, and scan
# the scanned Bazel output in place. No second tree is materialized or cleaned.
leak-scan-stamped:
    cd {{ root }} && BUILD_COMMIT_SHA=deadbeefdeadbeefdeadbeefdeadbeefdeadbeef bazelisk build //:scanned_build
    cd {{ root }} && grep -q "deadbee" bazel-bin/scanned-build/index.html

leak-scan build_dir="build":
    cd {{ root }} && bazelisk run //:leak_scan_build_bin -- "$(realpath -- '{{ build_dir }}')"

# Local entrypoint for the full cacheable suite. The v4 `validate` action
# selects only //:lint_suite (TIN-7477); this suite stays a lab-host gate until
# it is ported. //:deployment_bundle independently enforces the scanned
# artifact boundary.
#
# The suite is the merge gate, so it stamps the checked-out commit:
# //:browser_smoke_test asserts the footer provenance that only a stamped
# build renders. An explicit BUILD_COMMIT_SHA wins. `just build` stays
# unstamped unless one is supplied.
check: hooks-check
    cd {{ root }} && BUILD_COMMIT_SHA="${BUILD_COMMIT_SHA:-$(git rev-parse HEAD)}" bazelisk test //:ci_validation_suite
    # Operator ruling 2026-10-02: the gate also builds and leak-scans the publishable tree,
    # stamped like the suite above and the publish lane, so a stamped-only finding fails here.
    cd {{ root }} && BUILD_COMMIT_SHA="${BUILD_COMMIT_SHA:-$(git rev-parse HEAD)}" bazelisk build //:scanned_build
    @echo "All checks passed."

# The merge and release gate (TIN-7477, operator direction 2026-10-28: CI runs
# only what proves a deploy is safe). The same stamped suite and scanned build
# as `check`, without the browser specs (tag browser-acceptance) and the hooks
# mirror. No browser run blocks a release (TIN-9179 56d24149). ESLint and Prettier (tag lint) run here too, by operator
# ruling TIN-8092 (2026-11-09), because the GF validate lane runs //:lint_suite
# and a format drift otherwise surfaced only at the GF proof. `check` stays the
# full local suite. A test added to //:ci_validation_suite runs here unless it
# carries the browser-acceptance tag.
gate-deploy:
    cd {{ root }} && BUILD_COMMIT_SHA="${BUILD_COMMIT_SHA:-$(git rev-parse HEAD)}" bazelisk test //:ci_validation_suite --test_tag_filters=-browser-acceptance
    cd {{ root }} && BUILD_COMMIT_SHA="${BUILD_COMMIT_SHA:-$(git rev-parse HEAD)}" bazelisk build //:scanned_build
    @echo "Deploy gate passed."

# Local convenience aggregate. The v4 dispatcher does not invoke it.
ci: check test-e2e

sbom out_dir="build/sbom":
    cd {{ root }} && mkdir -p "{{ out_dir }}" && version="$(jq -r '.version' package.json)" && \
      syft scan dir:. --source-name gftb-site --source-version "$version" \
        --exclude './.git/**' --exclude './.direnv/**' --exclude './node_modules/**' \
        --exclude './build/**' --exclude './.svelte-kit/**' --exclude './bazel-*' \
        -o cyclonedx-json="{{ out_dir }}/gftb-site.cyclonedx.json" \
        -o spdx-json="{{ out_dir }}/gftb-site.spdx.json"

container-image-context:
    cd {{ root }} && bazelisk build //:container_image_context

# Linux-only, daemonless candidate publication. Builds through the canonical
# Bazel entrypoint, then packages the materialized static artifact with Nix.
container-image-publish: build container-image-context
    #!/usr/bin/env bash
    set -euo pipefail
    cd {{ root }}
    [[ "$(uname -s)" == "Linux" ]] || { echo "container-image-publish requires Linux" >&2; exit 2; }
    : "${GHCR_USER:?GHCR_USER is required}"
    : "${GHCR_TOKEN:?GHCR_TOKEN is required}"
    export BUILD_COMMIT_SHA="${BUILD_COMMIT_SHA:-$(git rev-parse HEAD)}"
    [[ "$BUILD_COMMIT_SHA" =~ ^[0-9a-f]{40}$ ]] || { echo "BUILD_COMMIT_SHA must be 40 lowercase hex characters" >&2; exit 2; }
    export BUILD_COMMIT_REF="${BUILD_COMMIT_REF:-$(git rev-parse --abbrev-ref HEAD)}"
    export BUILD_DATE="$(git show -s --format=%cI "$BUILD_COMMIT_SHA")"
    export IMAGE_REF="ghcr.io/great-falls-tool-bus/gftb-site"
    export APP_BUILD="$PWD/build"
    nix run --impure .#image.copyToRegistry -- --dest-creds "${GHCR_USER}:${GHCR_TOKEN}"
    echo "published ${IMAGE_REF}:sha-${BUILD_COMMIT_SHA} (resolve and consume by digest)"

# Generate the SvelteKit types for editors and watch mode: //:ide_setup copies
# node_modules/$app (the parent tsconfig that tsconfig.json extends, and
# `$app/types`) and .svelte-kit from //:sveltekit_types.
sync:
    cd {{ root }} && bazelisk run //:ide_setup

analyze:
    cd {{ root }} && bazelisk build //:analyze
    cd {{ root }} && python3 scripts/bazel_output.py materialize --source bazel-bin/build-analyze --destination build
    cd {{ root }} && python3 scripts/bazel_output.py materialize --source bazel-bin/.bundle-stats --destination .bundle-stats --required-path stats.html

qr-generate:
    cd {{ root }} && mkdir -p static/qr && qrencode --type=SVG --svg-path --level=H --margin=2 --size=4 --output=static/qr/greatfallstoolbus-apex.svg "https://greatfallstoolbus.org/"
