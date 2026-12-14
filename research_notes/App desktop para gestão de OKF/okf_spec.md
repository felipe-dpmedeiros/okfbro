# Open Knowledge Format (OKF): spec reference, version history and ecosystem (state as of 2026-12-12)

Method note: the spec texts were read raw from GitHub (current `main`, plus historical commits of all three repositories that have hosted the spec), along with the reference validator, skills and sample bundles, every GitHub issue and PR on both spec repositories, the four Google Cloud blog posts, and the Karpathy gist and Agent Skills spec. Secondary sites were used only to find leads. Version tags such as **[v0.1]**, **[v0.2]** and **[v0.3]** mark which spec version each rule comes from. Where no tag appears, the rule is current v0.3.

## Q1. Where do the canonical spec and reference repo live now? What is the latest version, and what changed in each version?

### Takeaway
The canonical spec is `SPEC.md` in **github.com/open-knowledge-format/open-knowledge-format** (Apache-2.0). Its header has said **"Version 0.3"** since 2026-11-18, and no later version exists: there is no v0.4 draft, tag or release. The spec has moved twice:
1. It started as v0.1 in `GoogleCloudPlatform/knowledge-catalog/okf` (2026-06-12).
2. v0.2 shipped there on 2026-07-24, and the spec was copied to `GoogleCloudPlatform/open-knowledge-format` in August.
3. v0.3 was drafted in the new neutral org from 2026-10-23 and finalized on 2026-11-18. The same day, the GoogleCloudPlatform copy was marked deprecated.

v0.2 added the five trust families. v0.3 added two breaking changes (file-relative path fields; only "current" verifications count), plus `superseded_by`, bundle metadata, `x-` extension keys, strict syntax profiles and new consumer rules.

### Cited Findings

#### Locations, dates, governance
- The current repository is `open-knowledge-format/open-knowledge-format`. It was created 2026-10-07, last pushed 2026-12-09, and is licensed Apache-2.0. As of 2026-12-12 it has 647 stars and 27 open issues and PRs, **no tags and no releases**, and the branches `main`, `experimental`, `full-content`, `okf-iso-datetimes` and `add-ossie-usecase` — [GitHub repo](https://github.com/open-knowledge-format/open-knowledge-format) (metadata read through the GitHub API on 2026-12-12).
- The README headline is "Read the Open Knowledge Format v0.3 specification → SPEC.md". The README also says the format is the contribution and that the agent and visualizer are proofs of concept — [README](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/README.md).
- The `SPEC.md` history in the new repo shows three post-v0.2 commits:
  - 2026-10-23 "Update to OKF v0.3: spec, example bundles, and tooling". The header then read "Version 0.3 (draft)".
  - 2026-11-18, two "Update SPEC.md" commits. They changed the header from `**Version 0.3 (draft)**` to `**Version 0.3**` and removed the sentence that made RFC 2119 keyword meanings explicit.
  - Sources: [SPEC.md history](https://github.com/open-knowledge-format/open-knowledge-format/commits/main/SPEC.md), [commit f097ae8](https://github.com/open-knowledge-format/open-knowledge-format/commit/f097ae8ef309be3fafbe5cd2db21f135ac2d6bd1), [commit 527e81a](https://github.com/open-knowledge-format/open-knowledge-format/commit/527e81aff55992be21507e97004286789126f88c), [v0.3 draft commit](https://github.com/open-knowledge-format/open-knowledge-format/commit/9506f310ed17c4f7c4ec942fb5a4aadce6152629).
- **Original home (v0.1 and v0.2).** The v0.1 and v0.2 blog posts point to `https://github.com/GoogleCloudPlatform/knowledge-catalog/tree/main/okf` — [v0.1 blog](https://cloud.google.com/blog/products/data-analytics/how-the-open-knowledge-format-can-improve-data-sharing), [v0.2 blog](https://cloud.google.com/blog/products/data-analytics/okf-v0-2-adds-trust-signals). The `okf/` history in that repo:
  - 2026-06-12 "Import Open Knowledge Format reference enrichment agent (#28)" (v0.1)
  - 2026-06-13 "Fix OKF cross-links to use file-relative paths so bundles render on GitHub (#45)"
  - 2026-07-24 "okf: migrate format and tooling to Open Knowledge Format v0.2 (#227)"
  - 2026-08-21 "okf: point readers at the dedicated OKF repository (#324)"
  - Source: [knowledge-catalog okf/ history](https://github.com/GoogleCloudPlatform/knowledge-catalog/commits/main/okf)
- **Intermediate home.** `GoogleCloudPlatform/open-knowledge-format` was created 2026-08-11. PR #1 was "Import Open Knowledge Format from knowledge-catalog", and the 2026-08-15 commit was "Restore the full repository contents". The repo is not archived, but its README and SPEC.md now open with "**This repository is deprecated.** OKF development has moved to open-knowledge-format/open-knowledge-format, which has the latest spec (v0.3)…". The deprecation was "Mark the repository as deprecated (#63)", merged 2026-11-18. The repo still has 1,681 stars and 46 open issues and PRs that were not migrated — [old repo](https://github.com/GoogleCloudPlatform/open-knowledge-format), [PR #63](https://github.com/GoogleCloudPlatform/open-knowledge-format/pull/63).
- A maintainer gave the reason for the move in PR #63: "This repository is tied to Google and Google Cloud. We are moving the code to a repository that's neutral and allow for all industry players to contribute to it." — [PR #63](https://github.com/GoogleCloudPlatform/open-knowledge-format/pull/63). The v0.3 blog gives the reason as "to make cross-organization collaboration easier" — [v0.3 blog](https://cloud.google.com/blog/products/data-analytics/introducing-okf-v0-3).
- **Governance is still Google-run in practice.**
  - CONTRIBUTING requires the Google CLA (cla.developers.google.com), and spec changes "are held to a higher bar" (open an issue first) — [CONTRIBUTING.md](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/CONTRIBUTING.md).
  - The `google-cla[bot]` gates PRs in the new org — [PR #43](https://github.com/open-knowledge-format/open-knowledge-format/pull/43).
  - Source files carry "Copyright 2026 Google LLC" — [validate.py](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/skills/okf-generate/scripts/validate.py).
  - Commits are by Google staff (amirhormati, firat-elbey) — [SPEC history](https://github.com/open-knowledge-format/open-knowledge-format/commits/main/SPEC.md).
- **Blog posts, all by Sam McVeety and Amir Hormati unless noted:**
  - "Introducing the Open Knowledge Format", 2026-06-12 (v0.1) — [blog](https://cloud.google.com/blog/products/data-analytics/how-the-open-knowledge-format-can-improve-data-sharing)
  - "Open Knowledge format v0.2 tackles agentic trust", 2026-07-24 — [blog](https://cloud.google.com/blog/products/data-analytics/okf-v0-2-adds-trust-signals)
  - "Using OKF with Knowledge Catalog to serve context for agents", 2026-08-26, by Firat Elbey and Sam McVeety — [blog](https://cloud.google.com/blog/products/data-analytics/scale-okf-bundles-across-an-organization-with-knowledge-catalog)
  - "What's new in OKF v0.3: enterprise-ready knowledge, use cases, and skills" (tab title "Introducing OKF v0.3"), 2026-11-18 — [blog](https://cloud.google.com/blog/products/data-analytics/introducing-okf-v0-3)
- **Inconsistency in the v0.3 blog.** It announces the new org, but its "spec" link still points to `GoogleCloudPlatform/open-knowledge-format/blob/main/SPEC.md`. That page is the deprecated copy and shows v0.2 — [v0.3 blog](https://cloud.google.com/blog/products/data-analytics/introducing-okf-v0-3), [old SPEC.md](https://github.com/GoogleCloudPlatform/open-knowledge-format/blob/main/SPEC.md).
- **Nothing after v0.3.** `SPEC.md` on `main` says "This document specifies OKF version **0.3**". The latest commits are an Apache Ossie use case (merged 2026-12-09) — [SPEC.md](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md), [commits](https://github.com/open-knowledge-format/open-knowledge-format/commits/main). The only open spec-text change is inside PR #26: a §5.3 sentence for an unparseable `generated.at` — [PR #26](https://github.com/open-knowledge-format/open-knowledge-format/pull/26).
- **Permanent links to each spec text:**
  - v0.1 — [knowledge-catalog@ee67a5c okf/SPEC.md](https://github.com/GoogleCloudPlatform/knowledge-catalog/blob/ee67a5ca27044ebe7c38385f5b6cffc2305a9c1a/okf/SPEC.md)
  - v0.2 as released — [knowledge-catalog@3fcbb9f okf/SPEC.md](https://github.com/GoogleCloudPlatform/knowledge-catalog/blob/3fcbb9f828c2f23d109c855ee403c3a4c81f3a96/okf/SPEC.md)
  - v0.2 after the 2026-08-21 erratum — [open-knowledge-format(GCP)@0b87c52 SPEC.md](https://github.com/GoogleCloudPlatform/open-knowledge-format/blob/0b87c52c6ef999286c745e19998fdfcd03d5dbee/SPEC.md)
  - v0.3 final — [open-knowledge-format@527e81a SPEC.md](https://github.com/open-knowledge-format/open-knowledge-format/blob/527e81aff55992be21507e97004286789126f88c/SPEC.md)

#### v0.1 (2026-06-12; header "Version 0.1 — Draft") — exact rules
- Frontmatter template **[v0.1]** — [v0.1 SPEC §4.1](https://github.com/GoogleCloudPlatform/knowledge-catalog/blob/ee67a5ca27044ebe7c38385f5b6cffc2305a9c1a/okf/SPEC.md):
  ```yaml
  ---
  type: <Type name>                  # REQUIRED
  title: <Optional display name>
  description: <Optional one-line summary>
  resource: <Optional canonical URI for the underlying asset>
  tags: [<tag>, <tag>, …]            # Optional
  timestamp: <ISO 8601 datetime>     # Optional last-modified time
  # … other producer-defined key/value pairs
  ---
  ```
  `type` is REQUIRED. The other keys are "Recommended (in priority order)": `title`, `description`, `resource`, `tags`, and `timestamp` ("ISO 8601 datetime of last meaningful change"). On extensions: "Consumers SHOULD preserve unknown keys when round-tripping and SHOULD NOT reject documents with unrecognized fields." — [v0.1 SPEC](https://github.com/GoogleCloudPlatform/knowledge-catalog/blob/ee67a5ca27044ebe7c38385f5b6cffc2305a9c1a/okf/SPEC.md)
- **[v0.1] Conventional headings and citations.** The conventional headings were `# Schema`, `# Examples` and `# Citations`. Citations were a numbered list at the bottom, `[1] [Title](url)`. Citation links could be absolute URLs, bundle-relative paths, or paths into `references/` — [v0.1 SPEC §4.2, §8](https://github.com/GoogleCloudPlatform/knowledge-catalog/blob/ee67a5ca27044ebe7c38385f5b6cffc2305a9c1a/okf/SPEC.md)
- **[v0.1] Links.** Absolute links (bundle-relative, starting with `/`) were "the **recommended** form", alongside relative links. Consumers "MUST tolerate broken links" — [v0.1 SPEC §5](https://github.com/GoogleCloudPlatform/knowledge-catalog/blob/ee67a5ca27044ebe7c38385f5b6cffc2305a9c1a/okf/SPEC.md)
- **[v0.1] Conformance.**
  1. Every non-reserved `.md` file has parseable YAML frontmatter.
  2. Every frontmatter block has a non-empty `type`.
  3. `index.md` and `log.md` follow §6/§7.
  
  Consumers MUST NOT reject a bundle for missing optional fields, unknown types, unknown keys, broken links, or missing `index.md`. `okf_version: "0.1"` was allowed only in the bundle-root `index.md` frontmatter ("the only place frontmatter is permitted in an `index.md`") — [v0.1 SPEC §9, §11](https://github.com/GoogleCloudPlatform/knowledge-catalog/blob/ee67a5ca27044ebe7c38385f5b6cffc2305a9c1a/okf/SPEC.md)
- The v0.1 blog described the field set as `type`, `title`, `description`, `resource`, `tags`, `timestamp`, and said "the file path is the concept's identity" — [v0.1 blog](https://cloud.google.com/blog/products/data-analytics/how-the-open-knowledge-format-can-improve-data-sharing)

#### v0.2 (2026-07-24) — what changed
- **[v0.2] Two breaking renames** ("deliberate breaking changes"):
  - `timestamp` → `generated.at`. Consumers MAY fall back to a legacy `timestamp`.
  - Body `# Citations` → frontmatter `sources` plus footnotes. Consumers MAY parse a legacy `# Citations` list.
  - Source: [v0.2 SPEC §13.1](https://github.com/GoogleCloudPlatform/open-knowledge-format/blob/0b87c52c6ef999286c745e19998fdfcd03d5dbee/SPEC.md)
- **[v0.2] Additive changes:**
  - `sources` with the credibility signals `author`, `usage_count` and `last_modified`, and the `usage_window` sibling
  - `generated`, `verified`, `status` and `stale_after`
  - the type `Attested Computation`, with `runtime`, `parameters`, `computation`, `executor` and `attester`
  - the heading `# Computation`
  - the actor convention
  - Source: [v0.2 SPEC §13.2](https://github.com/GoogleCloudPlatform/open-knowledge-format/blob/0b87c52c6ef999286c745e19998fdfcd03d5dbee/SPEC.md)
- **[v0.2] Conformance** was unchanged from v0.1: every non-reserved `.md` needs frontmatter with a non-empty `type`. Consumers "MUST treat a bare `verified` mapping as a one-element list" — [v0.2 SPEC §11](https://github.com/GoogleCloudPlatform/open-knowledge-format/blob/0b87c52c6ef999286c745e19998fdfcd03d5dbee/SPEC.md)
- **[v0.2] Trust tiers came from any `verified` event, regardless of age:**
  - "No `verified` key ⇒ **unverified**"
  - "non-`human:` actors only ⇒ **machine-confirmed**"
  - "a `human:<id>` actor ⇒ **human-reviewed**"
  - Source: [v0.2 SPEC §5.3](https://github.com/GoogleCloudPlatform/open-knowledge-format/blob/0b87c52c6ef999286c745e19998fdfcd03d5dbee/SPEC.md)
- **[v0.2] Path fields** (`resource`, `sources[].resource`, `computation`, `executor.resource`, `attester.resource`) could be an absolute URL, a `/`-rooted path, or a relative path. The v0.2 examples wrote root-relative paths with no leading slash, such as `references/skills/run-on-bq.md` — [v0.2 SPEC §6.2, §10.2](https://github.com/GoogleCloudPlatform/open-knowledge-format/blob/0b87c52c6ef999286c745e19998fdfcd03d5dbee/SPEC.md)
- **[v0.2] Timestamp forms changed after release.**
  - As released on 2026-07-24, `stale_after`, `last_modified` and `usage_window` were dates (`YYYY-MM-DD`), for example `stale_after: 2026-09-23   # absolute date` — [v0.2 as released](https://github.com/GoogleCloudPlatform/knowledge-catalog/blob/3fcbb9f828c2f23d109c855ee403c3a4c81f3a96/okf/SPEC.md)
  - On 2026-08-21, PR #6 rewrote the text to "Every timestamp-valued key in OKF is an ISO 8601 datetime with an explicit UTC offset" without a version bump — [PR #6](https://github.com/GoogleCloudPlatform/open-knowledge-format/pull/6), [v0.2 SPEC §5](https://github.com/GoogleCloudPlatform/open-knowledge-format/blob/0b87c52c6ef999286c745e19998fdfcd03d5dbee/SPEC.md)
  - Issue #24 objected that `okf_version: "0.2"` now named two documents — [issue #24](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/24)
- The v0.2 blog says: "v0.2 is a minor version bump that is additive, backward-compatible, with two deliberate renames: `timestamp` is superseded by `generated.at`, and the body `# Citations` list is superseded by `sources`". It adds "A v0.1 bundle drops in unchanged." The spec text instead labels the same two items "deliberate breaking changes" (§13), so the framing differs between the two — [v0.2 blog](https://cloud.google.com/blog/products/data-analytics/okf-v0-2-adds-trust-signals), [v0.2 SPEC §13](https://github.com/GoogleCloudPlatform/open-knowledge-format/blob/0b87c52c6ef999286c745e19998fdfcd03d5dbee/SPEC.md)

#### v0.3 (draft 2026-10-23; final 2026-11-18) — what changed (spec §13 and Appendix B)
- **[v0.3] Breaking change 1.** "A path field without a leading `/` resolves from the directory of its file (§6.2)." Fallback (§12.1): for bundles that declare `okf_version` 0.2 or earlier, or no version, consumers MAY try the bundle root — [SPEC §13.1](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md)
- **[v0.3] Breaking change 2.** "Only current verification events give the trust tier (§5.3)." No fallback is needed, because "The tier can only go down" — [SPEC §13.1](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md)
- **[v0.3] Additive changes:**
  - `superseded_by`, plus guidance for retiring and moving concepts
  - bundle metadata (`title`, `description`, `license`) in the root `index.md`. Regenerators "must keep this frontmatter".
  - extension keys are allowed at all levels, and "future versions will not define keys that start with `x-`"
  - Source: [SPEC §13.3](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md)
- **[v0.3] Clarifications** (§13.2) — [SPEC §13.2](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md):
  - New definitions: bundle root, producer, consumer, asset, path field, extension key.
  - "only the directory tree defines parent/child structure"; a link is an untyped, directed relationship (okf#34).
  - Concept-detection rules. A `.md` without `type` is not a concept, non-`.md` files are assets, and dot-paths are excluded.
  - Frontmatter must be a YAML 1.2 core-schema mapping, with no duplicate keys and no custom tags. Number- and boolean-looking values should be quoted, and unchanged values should not be re-serialized.
  - The body dialect is CommonMark with GFM tables and `[^label]` footnotes.
  - A list of the timestamp keys. Values are RFC 3339 `date-time` (with offset) or `full-date`. The v0.3 text notes that the post-release v0.2 change "required an offset (okf#24)" and that v0.3 "accepts date-only values again, with a fixed meaning". "A date-time without an offset stays invalid."
  - An unknown `status` is not `stable`.
  - An unparseable `stale_after` is never fresh.
  - One resolution rule for links and path fields. "the spec no longer recommends one form (v0.2 recommended `/` for links)".
  - New `team:` actor scheme. `sources[].author` uses the actor convention.
  - `log.md` has no frontmatter.
  - `parameters` entries require `name` and `type`; `required` defaults to `false`.
  - A rule for locating the computation.
  - An attester verdict has at least `ok` and optionally `reason`.
  - Conformance no longer requires frontmatter in every `.md`.
  - A versioning policy for versions before 1.0.
- **[v0.3] Versioning policy.**
  - "**Before 1.0**, a minor version MAY contain breaking changes", and each must be listed with a fallback.
  - "**From 1.0**, a minor version contains only backward-compatible additions".
  - "After the release of a version, a change to its normative text requires a new version."
  - Consumers that don't know a declared version "SHOULD try best-effort consumption".
  - Source: [SPEC §12](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md)
- **[v0.3] Deferred to a future version** — [SPEC §12.2](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md):
  - the runtime protocol (receipt and verdict wire formats)
  - the attester ABI, portability and sandboxes ("possibly come with future work on serving and Skills")
  - attestation caches
  - semantic-layer templates (Looker, dbt)
  - typed relationships between concepts
  - validity windows, source drift signals, and a `refuted` verification event

#### Field-by-version matrix (derived from the three spec texts above)
| Key | v0.1 | v0.2 | v0.3 |
|---|---|---|---|
| `type` | REQUIRED in every non-reserved `.md` | same | REQUIRED for a file to *be* a concept; a `.md` without it is a skipped non-concept |
| `title`, `description`, `resource`, `tags` | Recommended | Recommended | Optional |
| `timestamp` | Recommended (ISO 8601) | superseded by `generated.at` (fallback) | legacy fallback only (App. B, §12.1) |
| `sources[]` (`id`, `resource`*, `title`, `author`, `usage_count`, `last_modified`) + `usage_window` | — | added | same; extension keys allowed inside entries; `author` is an actor |
| `generated {by*, at}` | — | added | `at` = last *meaningful* change; trivial edits do not bump it |
| `verified [{by*, at*}]` | — | added | only events with `at >= generated.at` count |
| `status` (`draft`, `stable`, `deprecated`) | — | added | unknown value ⇒ not current |
| `superseded_by` | — | — | added |
| `stale_after` | — | added (date, then date-time after the 2026-08-21 erratum) | RFC 3339 date-time or full-date |
| `runtime`*, `parameters`, `computation`, `executor{resource, receipt}`, `attester{resource}` | — | added | `parameters[]` need `name` and `type`; `required` defaults to `false` |
| root `index.md` frontmatter | `okf_version` only | `okf_version` only | `okf_version`, `title`, `description`, `license`, extensions |

(* = required within its mapping.) Sources: [v0.1](https://github.com/GoogleCloudPlatform/knowledge-catalog/blob/ee67a5ca27044ebe7c38385f5b6cffc2305a9c1a/okf/SPEC.md), [v0.2](https://github.com/GoogleCloudPlatform/open-knowledge-format/blob/0b87c52c6ef999286c745e19998fdfcd03d5dbee/SPEC.md), [v0.3](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md).

### Inferences
- An app should target v0.3, write `okf_version: "0.3"`, and implement the §12.1 fallbacks: the bundle-root path fallback, `timestamp`, and `# Citations`. In the wild, many v0.1 and v0.2 bundles exist. Their paths are root-relative without a leading `/`, and their timestamps may be date-only.
- The spec is pre-1.0 and its policy allows breaking minor versions. Version handling should therefore be pluggable: dispatch rules on the declared `okf_version`, and best-effort for unknown versions.
- "Neutral org" is a hosting change, not a governance change. The Google CLA, Google copyright headers and Google maintainers remain. There is no foundation or steering document.

### Gaps
- I found no published release cadence or roadmap date for v0.4 or v1.0. Nothing states when the deferred items in §12.2 will land.
- I found no formal governance charter or editor list for the new org.

## Q2. What is a "bundle"? Layout, root files, `type` values, required vs optional fields, IDs and filenames, linking, assets, size guidance

### Takeaway
A bundle is a directory tree of UTF-8 Markdown files with YAML frontmatter. The only reserved names are `index.md` and `log.md`, and both are optional at every level. There is no manifest file. Bundle metadata lives in the frontmatter of the root `index.md` (v0.3). A concept is any non-reserved `.md` file whose frontmatter has a non-empty `type`. Its ID is its path without `.md`. Links must be standard Markdown links (`[[wikilinks]]` are explicitly *not* links). Since v0.3, non-`.md` files are "assets" that can be linked or embedded. The spec gives **no** size or chunking limits.

### Cited Findings

#### Layout and reserved files
- The canonical tree is shown below. A bundle MAY ship as a git repository (RECOMMENDED), a tarball or zip, or a subdirectory of a larger repository — [SPEC §3](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md).
  ```
  path/to/bundle/                 # The bundle root.
    index.md                      # Optional. Directory listing, and bundle metadata (§8).
    log.md                        # Optional. Chronological history of changes (§9).
    <concept>.md
    <asset>                       # Optional. An image, code, or other non-Markdown file.
    <subdirectory>/
      index.md
      <concept>.md
  ```
- Reserved filenames are `index.md` and `log.md` "at all levels". "Producers MUST NOT use them for concepts. Consumers MUST NOT treat them as concepts, whatever frontmatter they contain." OKF defines no tag-collection file; tag views are built from frontmatter — [SPEC §3.1](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md).
- **[v0.3] Concept-detection rules** — [SPEC §3.2](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md):
  1. `.md` + not reserved + frontmatter with non-empty `type` ⇒ concept.
  2. A `.md` with no frontmatter or no `type` is not a concept. Consumers skip it, conformance is unaffected, and "Validators SHOULD warn about it". This lets `README.md`, `AGENTS.md`, `CONTRIBUTING.md` and `SKILL.md` live inside a bundle.
  3. A non-`.md` file is an **asset**. It "MAY be the target of a link or of a path field. A body MAY embed an image asset. An asset is not a concept."
  4. Names starting with `.` are not part of the bundle.
  5. Consumers do not follow symlinks out of the bundle root.
- The **bundle root** is identified by a root `index.md` with frontmatter (§8.1) when the bundle is a subdirectory of a larger repository — [SPEC §2](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md). The official consumer skill looks first for an `index.md` with frontmatter. Failing that, it uses "the top directory whose `.md` files have frontmatter with a `type` field" — [okf-consume SKILL.md](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/skills/okf-consume/SKILL.md).
- **There is no separate manifest file.** Bundle metadata is the root `index.md` frontmatter (all keys optional):
  ```yaml
  ---
  okf_version: "0.3"
  title: Acme retail analytics
  description: Tables, metrics, and sanctioned computations for Acme retail. Use it for sales and margin questions.
  license: CC-BY-4.0
  ---
  ```
  - `okf_version` is "A quoted string".
  - `description` is one sentence about scope, so that "An agent that has access to many bundles can read this sentence to select a bundle".
  - `license` is "an SPDX expression or … a path (§6.2) to a license file in the bundle".
  - Extension keys are permitted.
  - "A producer that regenerates `index.md` MUST keep the existing frontmatter". Producers SHOULD put a root `index.md` with `okf_version` in each bundle.
  - Source: [SPEC §8.1](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md)
- **Index file format** — [SPEC §8](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md):
  - "An index file in a subdirectory has no frontmatter".
  - The body is one or more headed sections of `* [Title 1](relative-url-1) - short description of item 1` entries. Subdirectories are listed as `* [Subdirectory](subdir/) - …`.
  - "Entries SHOULD include the `description` from the frontmatter of the linked concept".
  - Producers MAY auto-generate index files, and consumers MAY synthesize them.
- The reference generator groups entries under `# <type>` headings sorted alphabetically, with subdirectories under `# Subdirectories` linking to `<dir>/index.md`. It keeps an existing root frontmatter block verbatim, and writes `okf_version: "0.3"` for a new bundle. Directory descriptions are LLM-synthesized (`gemini-flash-latest` fallback) — [reference_agent/bundle/index.py](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/src/reference_agent/bundle/index.py).
- **Log file format** — [SPEC §9](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md):
  - A "flat list of entries that are grouped by date, with the newest date first".
  - "Date headings MUST use the ISO 8601 `YYYY-MM-DD` form".
  - Entries are prose. A leading bold word (`**Update**`, `**Creation**`, `**Deprecation**`) "is a convention, not a requirement".
  - **[v0.3]** "`log.md` has no frontmatter". The v0.2 to v0.3 migration removes any log frontmatter — [migration.md](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/skills/okf-generate/references/migration.md).
  - Example: `# Directory Update Log` / `## 2026-05-22` / `* **Update**: Added … [Customer Metrics](tables/customer-metrics.md).` The official acme_retail log uses `# Bundle history`, `## 2026-10-28`, and `- **Updated** …` bullets — [acme_retail/log.md](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/bundles/acme_retail/log.md).

#### Frontmatter syntax (v0.3 §4)
- **Syntax rules** — [SPEC §4](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md):
  - The file MUST start with a line that is exactly `---`, and the block ends at the next line that is exactly `---`.
  - The block MUST parse as a "YAML 1.2 mapping with the core schema".
  - "Producers MUST NOT write duplicate keys", and consumers MAY reject them.
  - Producers SHOULD quote number- and boolean-looking values (e.g., `okf_version: "0.3"`).
  - Producers SHOULD NOT use custom YAML tags.
  - "A producer that modifies an existing file SHOULD NOT re-serialize values that it did not change."
- **Core fields** — [SPEC §4.1](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md):
  - `type` (REQUIRED; "the only key that is always required"; "A concept that has only `type` is fully conformant").
  - `title` (optional; consumers MAY derive it from the filename).
  - `description` (one sentence).
  - `resource` (URI of the underlying asset; absent for abstract ideas).
  - `tags` (YAML list of short strings).
- **Extensions** — [SPEC §4.1](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md):
  - "Producers MAY add keys at any level, also inside mappings that this specification defines (for example a `sources` entry, `generated`, a `verified` entry, `executor`, or `attester`)."
  - "Consumers MUST NOT reject documents that contain unknown keys. A producer that modifies an existing file MUST keep the keys that it does not know."
  - "Future OKF versions will not define keys that start with `x-`". Producers SHOULD use `x-<producer>-<name>`, e.g. `x-acme-owner`.
  - The official sample uses a structured extension, `x-acme-not:` (a list of `{term, why, instead}`) — [acme_retail/metrics/gross-margin.md](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/bundles/acme_retail/metrics/gross-margin.md).
- **Robustness rules** — [SPEC §11.2](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md):
  - null, `""` and `[]` count as absent.
  - For list fields (`tags`, `sources`, `verified`, `parameters`), a single item is a one-item list. "A scalar `tags` value is one tag. Consumers MUST NOT split it at commas."
  - Entries missing their REQUIRED key are ignored, with a SHOULD-warn.
  - Out-of-vocabulary values are kept, and consumers MAY warn.

#### `type` values
- There is no registry. "Consumers MUST accept unknown types", and usually treat them as generic. The spec's examples are `BigQuery Table`, `BigQuery Dataset`, `API Endpoint`, `Metric`, `Playbook`, `Reference` and `Attested Computation`. Only `Attested Computation` has defined semantics (§10) — [SPEC §4.1, §10](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md).
- Type values used in the official sample bundles (tallied from 53 concept files): `BigQuery Table`, `Reference`, `BigQuery Dataset`, `Metric`, `Policy`, `Attested Computation`, `Skill` — [bundles/](https://github.com/open-knowledge-format/open-knowledge-format/tree/main/bundles).
- Google's Knowledge Compiler uses `raw-source`, `source-summary`, `entity`, `concept` and `synthesis` — [knowledge-compiler okf_spec.md](https://github.com/GoogleCloudPlatform/knowledge-compiler/blob/main/skills/ingest/references/okf_spec.md).
- Knowledge Catalog stores a normalized slug (e.g. `table-context`) and carries the author's original `type` label separately for lossless round-trips — [knowledge-catalog PR #717](https://github.com/GoogleCloudPlatform/knowledge-catalog/pull/717).

#### IDs, slugs, filenames
- "**Concept ID**: The path of the concept's file within the bundle, with the `.md` suffix removed" — [SPEC §2](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md). For example, `tables/users.md` has the concept ID `tables/users` — [v0.1 SPEC §2](https://github.com/GoogleCloudPlatform/knowledge-catalog/blob/ee67a5ca27044ebe7c38385f5b6cffc2305a9c1a/okf/SPEC.md).
- **Identifier rules** — [SPEC §6](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md):
  - Link targets and path values are RFC 3986 URI references.
  - "A value that contains a space or another reserved character MUST be percent-encoded, for example `my%20concept.md`."
  - "Paths are case-sensitive. Producers SHOULD NOT make two paths that differ only by case."
- **No normative slug algorithm exists.**
  - The official generator skill says to "Use stable lowercase file names, and never two paths that differ only by case", and to reuse existing directory names such as `datasets/`, `tables/`, `metrics/`, `computations/`, `policies/`, `playbooks/` and `references/` — [okf-generate SKILL.md](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/skills/okf-generate/SKILL.md).
  - The reference agent validates each ID segment against `[A-Za-z0-9_][A-Za-z0-9_.\-]*` (implementation, not spec) — [paths.py](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/src/reference_agent/bundle/paths.py).
  - Knowledge Compiler uses Title-Case names with spaces (e.g. `wiki/concepts/BigQuery Partitioning and Clustering.md`) and `%20` in links — [starter-vault source summary](https://github.com/GoogleCloudPlatform/knowledge-compiler/blob/main/examples/starter-vault/wiki/sources/BigQuery%20Governance%20Notes%20Summary.md).

#### Linking
- **Resolution (one rule for links and path fields)** — [SPEC §6](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md):
  1. A value with a URI scheme is an absolute URL.
  2. A value starting with `/` resolves from the bundle root.
  3. Anything else resolves from the directory of the containing file.
  
  "Consumers MUST resolve both forms." A value that resolves outside the root is external, and consumers "MUST NOT read it from the local file system".
- "A link refers to a concept when its target, without a `#fragment`, resolves (§6) to a concept file." Links to assets or directories are valid but are not concept references. "Only `[text](target)` links (and reference-style links) are links. Other syntaxes, for example `[[wikilinks]]`, are not links in OKF." "Consumers MUST accept broken links." — [SPEC §6.1](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md)
- **The bundle graph** has two kinds of directed edges: concept-to-concept links, and path fields that resolve to a concept. A link carries an untyped relationship whose kind is given by nearby prose. "Only the directory tree gives the implicit parent/child structure." — [SPEC §2, §6.1, §6.4](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md)
- **Official authoring guidance** — [okf-generate SKILL.md](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/skills/okf-generate/SKILL.md):
  - Write *body links* relative to the file (e.g. `../tables/orders.md`) "because that form displays correctly on GitHub".
  - Write *path fields* with a leading `/` (e.g. `/references/attesters/sql-equality.py`).
  - Link "once per section and not from headings or code".
- The `references/` directory is a convention only, for "copies of external material, run instructions, and code" — [SPEC §6.3](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md).
- **Wikilinks.**
  - A request to permit `[[concept]]` (MediaWiki/Obsidian style) is still open and unanswered — [old repo issue #9](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/9).
  - Google's own Knowledge Compiler reference card still tells agents to "Use `[[Target]]` or `[[Target|Alias]]`". Its README, however, ships `vault-lint --fix --portable-links` to convert wikilinks into OKF relative links, and reports the starter vault as "`434` standard inter-note relative Markdown links, `0` prose wikilinks".
  - Sources: [okf_spec.md](https://github.com/GoogleCloudPlatform/knowledge-compiler/blob/main/skills/ingest/references/okf_spec.md), [Knowledge Compiler README](https://github.com/GoogleCloudPlatform/knowledge-compiler/blob/main/README.md)
- **Use-case extension: `#fragment` links into non-OKF artifacts.**
  - The Ossie use case links prose to entities inside a semantic model with `#` fragments, e.g. `[net_revenue_retention](/domains/revenue/models/revenue.ossie.yaml#metric:net_revenue_retention)`.
  - It pins the model with `semantic_model: <path>` and `semantic_model_version: sha256:…`.
  - Use cases are "layered on the core spec, not part of it".
  - Sources: [usecases/ossie/README.md](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/usecases/ossie/README.md), [README Use cases](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/README.md)

#### Assets (images, diagrams, tables, attachments)
- **[v0.3]** Assets are first-class only in the sense of §3.2 rule 3: link targets, path-field targets, and embeddable images. **[v0.1/v0.2]** had no asset concept: "All other `.md` files are concept documents" — [SPEC §3.2](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md), [v0.2 SPEC §3.1](https://github.com/GoogleCloudPlatform/open-knowledge-format/blob/0b87c52c6ef999286c745e19998fdfcd03d5dbee/SPEC.md).
- Tables use GFM tables. The conventional `# Schema` section is a table, and the body dialect is CommonMark + GFM tables + `[^label]` footnotes. Producers "SHOULD NOT depend on other extensions" — [SPEC §4.2](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md).
- A community question, "I wonder if there's plan for OKF to support diagrams and/or images?", is open with no maintainer reply — [knowledge-catalog issue #237](https://github.com/GoogleCloudPlatform/knowledge-catalog/issues/237).
- The reference validator's link regex skips image embeds (`(?<!!)\[…\](…)`), so `![alt](img.png)` targets are not checked for existence. Reference-style links are also not checked — [validate.py](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/skills/okf-generate/scripts/validate.py).
- The Knowledge Catalog connector carries "Only `.md` files … Anything else in the bundle — images, HTML, CSV — is ignored in both directions" — [connectors/gcp-knowledge-catalog.md](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/connectors/gcp-knowledge-catalog.md).
- Precedents for storing binaries:
  - Knowledge Compiler extracts embedded media into `raw/assets/<Title>/` and keeps the extracted text at `raw/<Title>.md`. Its starter vault uses inline Mermaid fenced diagrams (10) and GFM tables (33) — [extract_source.py](https://github.com/GoogleCloudPlatform/knowledge-compiler/blob/main/scripts/extract_source.py), [README](https://github.com/GoogleCloudPlatform/knowledge-compiler/blob/main/README.md).
  - Karpathy's pattern downloads images to `raw/assets/` and notes that "LLMs can't natively read markdown with inline images in one pass" — [LLM Wiki gist](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f).
  - The official acme_retail bundle stores attester code (`attesters/sql_equality.py`) and a generated `viz.html` as assets — [acme_retail](https://github.com/open-knowledge-format/open-knowledge-format/tree/main/bundles/acme_retail).

#### Size and chunking
- The v0.3 spec contains no file-size, token or chunking limits. The only scale mechanism is progressive disclosure through `index.md` — [SPEC §8](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md).
- Indirect guidance:
  - okf-generate: "If you plan more than 10 files, show the planned tree to the user" and "Plan one concept per file" — [okf-generate SKILL.md](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/skills/okf-generate/SKILL.md).
  - The Knowledge Catalog connector: "Scale is untested beyond the 14-file demo … Dataplex enforces quotas" — [connector](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/connectors/gcp-knowledge-catalog.md).
  - LookupContext returns at most ten entries per call, with a `context_budget` — [KC blog](https://cloud.google.com/blog/products/data-analytics/scale-okf-bundles-across-an-organization-with-knowledge-catalog).
  - Karpathy says index-first navigation works "at moderate scale (~100 sources, ~hundreds of pages)" — [gist](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f).
- Reported real-world scale: about 10,000 concepts produced in about 100 zip parts ([old repo issue #26](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/26)), and a 3,800-concept private v0.3 bundle ([issue #35](https://github.com/open-knowledge-format/open-knowledge-format/issues/35)).

#### Conformance (v0.3) and what the reference validator checks
- A bundle is conformant when "Each frontmatter block in a `.md` file under the bundle root … parses as a YAML mapping" and "Each reserved file (`index.md`, `log.md`) agrees with §8 and §9 when it is present". A `.md` without frontmatter or `type` "does not make the bundle non-conformant" — [SPEC §11.1](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md).
- **Consumer MUSTs** — [SPEC §11.2](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md):
  - resolve both in-bundle link forms
  - never read outside the root
  - never treat `index.md` or `log.md` as concepts
  - never reject unknown keys
  - never treat an unparseable `stale_after` as fresh
  - never show a value as attested without `runtime` and `attester`
  - never reject for a missing optional family
  - compute trust tiers only from current events
  - never reject a bundle for missing optional fields, unknown types, unknown extension keys, broken links, or missing `index.md`
- **The reference validator** (`validate.py BUNDLE_ROOT [--json] [--strict] [--now DATETIME]`) — [validate.py](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/skills/okf-generate/scripts/validate.py):
  - Exit codes are 0 (ok), 1 (errors, or warnings with `--strict`) and 2 (usage).
  - It uses PyYAML with timestamp auto-resolution disabled and duplicate keys rejected. It skips dot-paths and paths outside the root. JSON output carries `bundle`, `okf_version`, `files_checked`, `errors`, `warnings`, `info` and `findings[{path,line,level,code,message}]`.
  - **Errors** (conformance):
    - `E002` frontmatter is not a YAML mapping
    - `E004` a non-root `index.md` has frontmatter
    - `E005` a `##` heading in `log.md` is not `YYYY-MM-DD`
    - `E006` `log.md` has frontmatter
    - `E007` duplicate key
  - **Warnings:**
    - `W101` malformed timestamp, `usage_window` or `stale_after`
    - `W102` `generated` not a mapping with `by`
    - `W103` actor not `<producer>/<version>` or `<scheme>:<id>`
    - `W104` `verified[i]` missing `by` or `at`
    - `W105` status outside `draft|stable|deprecated`
    - `W106` source without `resource`
    - `W107` duplicate source `id`
    - `W108` footnote label with no matching `sources[].id`
    - `W109` `usage_count` without a `usage_window`
    - `W110` `tags` not a list
    - `W111` Attested Computation without `runtime`
    - `W112` computation missing, or both a field and a fence present
    - `W113` parameter without `name` or `type`
    - `W114` `executor` or `attester` shape (or `receipt` not a list)
    - `W115` body link target not in bundle
    - `W116` path field or `license` doesn't resolve
    - `W117` non-string `type`, `title`, `description`, `status` or `okf_version`
    - `W118` log dates not newest-first
    - `W119` path resolves only through the v0.2 root fallback
    - `W120` `.md` that is not a concept
    - `W122` date-only `generated.at` or `verified[].at`
    - `W123` `superseded_by` without `status: deprecated`
    - `W125` no root `index.md` or no `okf_version`
    - `W126` more than one fence in Computation
  - **Info:**
    - `I201` stale
    - `I203` "extension keys without the x- prefix"
    - `I204` no current verification
    - `I205` no attester
  - Known keys (no `I203`): `type`, `title`, `description`, `resource`, `tags`, `sources`, `usage_window`, `generated`, `verified`, `status`, `superseded_by`, `stale_after`, `runtime`, `parameters`, `computation`, `executor`, `attester`, `timestamp`.

### Inferences
- An editor must preserve the original YAML **text**: unknown keys, comments, quoting and key order. §4 says not to re-serialize unchanged values. The validator, the KC round-trip notes and the `I203` code all show that tools differ on YAML styling. A CST- or AST-preserving YAML library is effectively required.
- Concept detection must use the exact v0.3 rule (extension `.md` only, case-sensitive). `.MD` and `.mdx` files are assets (see issue #42 in Q6).
- On macOS (APFS is case-insensitive by default) and Windows, an app must itself enforce the "no two paths differing only by case" rule, and resolve links case-sensitively, to match other consumers.
- Write body links file-relative and path fields `/`-rooted, matching the official generator. Accept both forms on read.
- A validator should also check for `[[wikilinks]]` (warn: "not a link in OKF") and for image and asset targets. The reference validator skips both.

### Gaps
- There is no normative rule for slugging titles into filenames, for the maximum file or bundle size, or for how to split long documents into multiple concepts.
- No maintainer has stated whether images should get companion `.md` "concept cards", or what alt-text, caption or license metadata assets should carry.
- The index body grammar is only exemplified, not specified. For example, heading levels and `-` vs `*` bullets are not fixed. The official samples vary.

## Q3. Trust fields (v0.2+), recording the origin of a converted source file (e.g., a PDF), and expressing updates, supersession, deprecation and archival

### Takeaway
v0.2 introduced the five trust families, and v0.3 tightened them:
- `sources[]` (provenance, with `author`, `usage_count`, `last_modified` and a sibling `usage_window`)
- `generated {by, at}` and `verified [{by, at}]` (trust; tiers are computed only from current events since v0.3)
- `status` (`draft`, `stable`, `deprecated`) and `superseded_by` (v0.3)
- `stale_after` (freshness)
- `Attested Computation` (attestation)

OKF has **no standard field** for a source file's hash, filename, publication or effective date, version or retrieval date. All of these are open proposals or deferred items. Today they must go in `x-<producer>-<name>` extension keys, which v0.3 allows inside `sources` entries. There is no "archived", "removed" or tombstone state.

### Cited Findings

#### Provenance: `sources` (v0.2+, v0.3 wording)
- **Example and entry keys** — [SPEC §5.1](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md):
  ```yaml
  sources:
    - id: ga4-schema
      resource: https://developers.google.com/analytics/bigquery/export-schema
      title: GA4 BigQuery Export schema
      author: "team:ga4-docs"
      usage_count: 5000
      last_modified: "2026-05-30T00:00:00Z"
  usage_window: { from: "2026-06-01T00:00:00Z", to: "2026-06-30T00:00:00Z" }
  ```
  - `resource` is REQUIRED. It is a followable artifact (an absolute URL, or an in-bundle path per §6.2) or a non-followable scope descriptor such as `all queries in BigQuery project X`.
  - `id` is optional, but "SHOULD be present when the body cites the source".
  - `title` is optional.
- **Credibility signals.** OKF "does not store a credibility score" because it is subjective, not portable, and becomes stale — [SPEC §5.1](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md):
  - `author` is an actor (authority signal).
  - `usage_count` is uses during `usage_window` (adoption and liveness). It is "a coarse signal" for order-of-magnitude comparisons only.
  - `last_modified` is "When the source itself last changed", which is different from `generated.at`.
  - `usage_window` is a sibling `{from, to}`. One entry MAY carry its own.
- **Lineage** goes through links. When `sources[].resource` points at another in-bundle concept, consumers "MAY read the `sources` of that concept recursively and let credibility propagate". "Deeper lineage (an explicit external `derived_from`, or data lineage) is out of scope for v0.3." — [SPEC §5.1](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md)
- **Per-claim attribution** uses a footnote whose label equals a `sources[].id`, e.g. `…sharded daily as events_YYYYMMDD.[^ga4-schema]` with `[^ga4-schema]: GA4 BigQuery Export schema`. Consumers join on the label and "do not parse the footnote text". Labels are keyed, not positional, because agents reorder lists. "Do not use a list of citations in the body." — [SPEC §4.2, §5.1](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md). The official generator adds "Do not use numbered labels such as `[^1]`" — [okf-generate SKILL.md](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/skills/okf-generate/SKILL.md).

#### Trust: `generated` / `verified` / tiers
- **`generated`** — [SPEC §5.2](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md):
  - Example: `generated: { by: reference_agent/gemini-2.5-pro, at: "2026-06-20T22:53:05Z" }`.
  - `generated.by` is REQUIRED within `generated` and is an actor.
  - `generated.at` is "The time of the last meaningful change to the content. A trivial edit (format, whitespace, link repair) does not change `generated.at`."
- **`verified`** — [SPEC §5.2](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md):
  - It is a list of `{ by, at }` events, and "Both keys are REQUIRED in an event". Consumers ignore incomplete events.
  - A bare mapping `verified: { by: "human:ahormati", at: "2026-06-25T09:00:00Z" }` MUST be treated as a one-item list.
- **[v0.3] Tier rule** — [SPEC §5.3](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md):
  - "A verification event is **current** when its `at` is equal to or later than `generated.at`, or when `generated` is absent."
  - No current event ⇒ **unverified**.
  - Current events only from non-`human:` actors ⇒ **machine-confirmed**.
  - Any current `human:<id>` event ⇒ **human-reviewed**.
  - Older events stay as history, and consumers MAY show them as "verified before the last change". "Trust tiers are advisory signals, not access control."
- **Actors** — [SPEC §7](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md):
  - The form is `<producer>/<version>` (e.g., `reference_agent/gemini-2.5-pro`) or `<scheme>:<id>`, with `human:`, `team:` and `process:` defined.
  - Other schemes are allowed and treated as non-human.
  - "Only the `human:` scheme gives the human-reviewed trust tier". A `team:` actor in `verified` gives machine-confirmed.
- **Official producer rules for recording verification** — [okf-generate SKILL.md](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/skills/okf-generate/SKILL.md):
  - "Do not add a `verified` entry to content that you generated in this run."
  - Add `human:<id>` "only when that person confirmed the content, asked you to record it, and stated their id. Never infer an id from the machine, such as a login name or git configuration."
  - `generated.by` should be "`<tool>/<model>`, where `<tool>` is the agent product, such as `claude-code`, `codex`, or `antigravity`".
  - Bump `generated.at` only for a change in meaning, and keep every existing `verified` entry.
- **Official consumer conflict order** (first difference decides): status-current (stable or draft) > trust tier > not stale > later `generated.at` — [okf-consume trust.md](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/skills/okf-consume/references/trust.md).

#### Lifecycle and freshness
- **`status`** — [SPEC §5.4](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md):
  - `status: stable        # draft | stable | deprecated`, where `draft` means "Not yet reviewed. Possibly incomplete", `stable` is "The default", and `deprecated` means "Kept for links and history. Not current."
  - "When `status` is absent, the value is `stable`. A value that is not in this list is not `stable`." Consumers that filter to current knowledge exclude it and "SHOULD show the raw value".
- **[v0.3] `superseded_by`** — [SPEC §5.4](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md):
  - Example: `status: deprecated` + `superseded_by: /metrics/gross-margin.md`.
  - It is "One path (§6.2) to the concept that replaces this concept. It has a meaning only with `status: deprecated`."
  - Current-knowledge filters "SHOULD follow it".
  - Informative guidance: "To retire a concept, keep the file and set `status: deprecated` … When you move or rename a concept, keep a short deprecated concept at the old path, with `superseded_by` set to the new path."
- The official generator adds: on retirement, keep the definition and `verified` history and "state the reason in the body". On a move, keep `generated` and `verified`, "because a move does not change its meaning" — [okf-generate SKILL.md](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/skills/okf-generate/SKILL.md).
- Official deprecated example — [acme_retail/metrics/gross-margin-legacy.md](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/bundles/acme_retail/metrics/gross-margin-legacy.md):
  ```yaml
  ---
  type: Metric
  title: Gross Margin (legacy, pre-FY2026)
  description: Retired gross-margin definition that included only product cost. Preserved for historical query reproducibility. Do not use for new analyses.
  tags: [finance, margin, deprecated]
  generated: { by: human:jsmith@acme, at: 2024-01-15T10:00:00Z }
  verified:
    - { by: human:jsmith@acme, at: 2024-01-15T10:00:00Z }
  status: deprecated
  superseded_by: /metrics/gross-margin.md
  ---
  ```
- **`stale_after`** — [SPEC §5.5](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md):
  - Example: `stale_after: "2026-09-23T00:00:00Z"`. It is an absolute instant, and the concept is stale when `now >= stale_after`.
  - "Stale means that a person or a process must check the content again. It does not mean that the content is false."
  - "Omit `stale_after` when no review date is known. Do not invent one."
  - Empty or null means absent. An unparseable value MUST NOT be treated as fresh.
- **[v0.3] Timestamp keys and forms** — [SPEC §5](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md):
  - The timestamp keys are `generated.at`, `verified[].at`, `stale_after`, `sources[].last_modified`, `usage_window.from` and `usage_window.to`.
  - Each value is an RFC 3339 `date-time` (e.g. `"2026-06-30T14:00:00Z"`) or a `full-date` (`"2026-06-30"`, meaning 00:00 UTC). "No other form is valid."
  - Both quoted and YAML-native values MUST be accepted.
  - Producers SHOULD use date-time for `generated.at` and `verified[].at`.

#### Attestation: `type: Attested Computation` (v0.2+; v0.3 wording)
- **Contract fields** — [SPEC §10.2](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md):
  - `runtime` is REQUIRED for this type (e.g. `bigquery`, `postgres`, `dbt`, `python`, `Looker`).
  - `parameters` is a list of `{ name, type, required }`, where `name` and `type` are REQUIRED and `required` defaults to `false`. Common types are `string`, `integer`, `number`, `boolean`, `date` and `timestamp`.
  - `computation` is an optional path to a file.
  - `executor.resource` is a path to run instructions or code. `executor.receipt` is a list of fields a run must return, e.g. `[job_id, executed_sql, result]`.
  - `attester.resource` is a path to deterministic, no-LLM code.
  - "Consumers MUST NOT show a value as attested when the concept has no `runtime` or no `attester`."
- **Locating the computation.** If `computation` is set, use that file. Otherwise use the first fenced block in the section headed `Computation` (any ATX level), which ends at the next same-or-higher heading. If neither exists, the concept is "not attestable". The verdict is a mapping with `ok` (bool) and optional `reason`. The agent "MUST NOT write or edit the computation". — [SPEC §10.3, §10.5](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md)
- **Verification vs attestation.** `verified` covers the *definition*: it is slow, doc-level, and recorded in the bundle. Attestation covers each *run*: it happens at runtime and is not recorded in the bundle — [SPEC §10.6](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md).

#### Recording the origin of a converted file (PDF etc.): what exists, what is proposed
- No OKF version defines keys for file hash or digest, original filename, publication date, effective date, document version or revision, retrieval date, or page count. The only per-source timestamp is `last_modified`. "Validity windows, source drift signals, and a `refuted` verification event" are deferred: "Use extension keys until the community agrees on one form." — [SPEC §5.1, §12.2](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md)
- **Open proposals for exactly these needs (none accepted):**
  - An optional `digest` on a `sources` entry. It notes that earlier digest proposals (knowledge-catalog #50 and #92) were not adopted in v0.2 — [old repo #45](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/45).
  - An optional `revision` on a `sources` entry (a commit id, page version or ETag) — [old repo #46](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/46).
  - `sources[].retrieved` or `accessed` for snapshot retrieval dates. Today such a key triggers validator info `I203` — [issue #30](https://github.com/open-knowledge-format/open-knowledge-format/issues/30).
  - A per-source checked-version fingerprint (SHA-256 of normalized text) plus the instant it became the checked version. This has run for a month in production on a 3,800-concept bundle — [issue #35](https://github.com/open-knowledge-format/open-knowledge-format/issues/35).
  - `digest: "sha256:…"` inside `verified` events, so that unreported edits drop the human-reviewed tier — [issue #45](https://github.com/open-knowledge-format/open-knowledge-format/issues/45).
  - The "OKF Corpus is not bitemporal" issue — [knowledge-catalog #253](https://github.com/GoogleCloudPlatform/knowledge-catalog/issues/253).
- **What Google's own converter writes today.** Knowledge Compiler's `extract_source.py` writes the extracted PDF text to `raw/<Title>.md` with top-level, *unprefixed* keys:
  ```yaml
  ---
  title: "<clean title>"
  type: raw-source
  source_file: "<original file name>"
  source_sha256: "<hex sha-256 of the original file>"
  extracted_at: "<UTC ISO timestamp>"
  pages_count: <n>
  ---
  ```
  PPTX uses `slides_count` and `assets_count`. It keeps a `.ingest_cache.json` SHA-256 cache for idempotency. Derived `type: source-summary` pages then cite the raw file with `sources: - id: … resource: "/raw/<name>.md"`, plus `generated: { by: "knowledge-compiler/1.2.0", at: … }` and relation extensions `x-kc-corroborates` and `x-kc-extends` — [extract_source.py](https://github.com/GoogleCloudPlatform/knowledge-compiler/blob/main/scripts/extract_source.py), [starter-vault source summary](https://github.com/GoogleCloudPlatform/knowledge-compiler/blob/main/examples/starter-vault/wiki/sources/BigQuery%20Governance%20Notes%20Summary.md).
- A related precedent pins an external artifact by content hash: `semantic_model_version: sha256:9f3c1a…` in the Ossie use case — [usecases/ossie](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/usecases/ossie/README.md).
- **[v0.1] → [v0.3] migration for older provenance:** replace `timestamp` with `generated: { by, at }` when the producer is known, otherwise keep `timestamp`. Convert `# Citations` lists to `sources` entries plus footnotes — [migration.md](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/skills/okf-generate/references/migration.md).

#### Updates, removal, archival
- **Updates.** Bump `generated.at` only for meaningful changes, which resets the human-reviewed tier until re-verification. Record the change in `log.md` (`**Update**`, `**Deprecation**` conventions) — [SPEC §5.2, §5.3, §9](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md).
- **Removal.** There is no tombstone or "removed" state. A deleted concept is indistinguishable from one never written — [old repo #11 "Deletion semantics"](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/11).
- **Archival.** "Archived" is not a status value. Any unknown status (e.g. `archived`) is conformant but read as "not current", and its raw value is shown — [SPEC §5.4, §11.2](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md).

### Inferences
- **Recommended pattern for a PDF-derived document (my synthesis; not normative):**
  1. Keep the original binary as an asset, e.g. `/references/originals/travel-policy-v3.pdf`. §3.2 allows assets as path-field targets, and §6.3 names `references/`.
  2. Write a `type: Reference` (or `Source Document`) concept for the converted text, e.g. `/references/travel-policy-v3.md`.
  3. Record the origin inside that concept's `sources` entry with `x-`-prefixed keys, since extensions are allowed inside `sources` entries (§4.1):
  ```yaml
  ---
  type: Reference
  title: Travel policy v3
  description: Text of the corporate travel policy, version 3, converted from the official PDF.
  resource: https://intranet.example/policies/travel-v3.pdf
  tags: [policy, travel]
  status: draft                                  # until a human confirms the conversion
  generated: { by: "okfbro/0.1.0", at: "2026-12-12T10:00:00Z" }
  sources:
    - id: travel-pdf
      resource: /references/originals/travel-policy-v3.pdf
      title: Travel policy v3 (PDF)
      author: "team:finance-policy"
      last_modified: "2026-03-01"
      x-okfbro-filename: "Travel Policy v3.pdf"
      x-okfbro-sha256: "sha256:<hex>"
      x-okfbro-published: "2026-02-15"
      x-okfbro-effective: "2026-03-01"
      x-okfbro-version: "3.0"
      x-okfbro-retrieved: "2026-12-12T09:58:00Z"
      x-okfbro-pages: 14
  ---
  ```
  Other concepts derived from it then cite `resource: /references/travel-policy-v3.md`. This creates a graph edge, and credibility propagates under §5.1. Claims are footnoted with `[^travel-pdf]`. A new PDF version becomes a new concept, and the old one becomes `status: deprecated` + `superseded_by`.
- Keep the `x-okfbro-*` names stable, and plan to migrate them if #45 (`digest`), #46 (`revision`) or #30 (`retrieved`) land in core. Otherwise the official validator will report `I203` on any unprefixed keys, as Knowledge Compiler's `source_sha256` and `extracted_at` would get.
- Do not express "effective until" through `stale_after`. Stale means "re-check", not "invalid". Use an extension key for the validity window until §12.2 is resolved.
- An editor's "Verify" action should append `{by: "human:<id>", at: <now>}` only when the user explicitly confirms, using an id the user configured. It should never derive the id from the OS or git, and never write it for machine-generated content in the same run. This matches the okf-generate rules and Prisment's "Verify / withdraw" behavior. Prisment is described in Q4.
- Since tiers are computed from `generated.at`, the editor must decide which edits are "meaningful". Issue #45 shows this is gameable. Offering an optional content digest (as an `x-` key on the event) would be forward-compatible.

### Gaps
- No maintainer response yet to the digest, revision or retrieved proposals (#45, #46, #30, #35), so the eventual core key names are unknown.
- There is no spec guidance on recording page-level citations (e.g. a page number in a footnote or source entry) for paginated sources.
- No spec text covers withdrawal of a verification (removing vs. appending a negative event). `refuted` is deferred.

## Q4. Tooling: validators, CLIs, SDKs, JSON Schemas, converters, editors and viewers, GitHub Actions, agent skills, and Knowledge Catalog ingestion

### Takeaway
The official tooling is small and Python-based, all Apache-2.0 in the OKF repo:
- `validate.py`, the de-facto conformance checker
- `scan.py`, a frontmatter scanner
- two Agent Skills, `okf-generate` and `okf-consume` (v0.1.0)
- a BigQuery-only reference agent and a `viz.html` viewer, both proofs of concept
- a Knowledge Catalog connector guide

There is no official JSON Schema, no published SDK package, no official GitHub Action, no VS Code extension and no official PDF converter in the spec repo. Google separately ships **Knowledge Compiler** (Apache-2.0), which converts PDF, Office and HTML files into OKF v0.3 and includes skills. A large but young community ecosystem exists, mostly v0.2-era and pre-1.0. It includes Go, Rust, TypeScript and Python CLIs, MCP servers, a JSON-Schema project, a GitHub Action, an Obsidian plugin and at least one desktop editor (Prisment).

### Cited Findings

#### Official (spec repo)
- **`validate.py`**:
  - Python ≥3.9 + PyYAML. Usage `python3 scripts/validate.py <bundle-root>`, with `--json`, `--strict` and `--now`. Finding codes are listed in Q2.
  - Distributed inside the `okf-generate` skill, not as a package — [okf-generate SKILL.md](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/skills/okf-generate/SKILL.md), [validate.py](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/skills/okf-generate/scripts/validate.py).
  - Open bugs: crashes on non-UTF-8 files (#21) and on list-valued keys (#32); rejects actor ids with whitespace (#22); treats `##` lines inside fenced code in `log.md` as date headings (#27); reports `W115` on escaped `]` (#16); never opens `.mdx` (#42); needs a PyYAML install, which conflicts with PEP 668 on Homebrew Python (#18) — [issues](https://github.com/open-knowledge-format/open-knowledge-format/issues).
- **`scan.py`** (`okf-consume`) — [scan.py](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/skills/okf-consume/scripts/scan.py):
  - Usage `scan.py BUNDLE_ROOT [--type TYPE] [--tag TAG] [--grep TEXT] [--current] [--stale] [--deprecated] [--unverified] [--now DATETIME] [--json]`.
  - It reads frontmatter only, then prints the ID, type, trust tier, status, freshness, title and description.
- **Agent Skills `okf-generate` and `okf-consume`:**
  - Frontmatter has `license: Apache-2.0` and `metadata: {version: "0.1.0", publisher: google}`. `okf-consume` is read-only and must "Not change the bundle" — [okf-generate](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/skills/okf-generate/SKILL.md), [okf-consume](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/skills/okf-consume/SKILL.md).
  - Install for Claude Code: `/plugin marketplace add open-knowledge-format/open-knowledge-format`, then `/plugin install okf@open-knowledge-format`.
  - Codex CLI: `codex plugin marketplace add …` and `codex plugin add okf@open-knowledge-format`.
  - Antigravity CLI ≥1.3.2: `agy plugin install https://github.com/open-knowledge-format/open-knowledge-format`.
  - Otherwise, copy the folder into `~/.agents/skills/` or `~/.gemini/config/skills/` — [README](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/README.md).
  - Gemini CLI: `gemini skills install https://github.com/open-knowledge-format/open-knowledge-format --path skills/okf-generate` — [v0.3 blog](https://cloud.google.com/blog/products/data-analytics/introducing-okf-v0-3).
  - Plugin name `okf` version 0.1.0, owner "Open Knowledge Format contributors" — [marketplace.json](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/.claude-plugin/marketplace.json).
- **Templates.** The skill ships copy-paste templates: asset concept, idea concept, Attested Computation, deprecated concept, Playbook, root index, directory index and log — [templates.md](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/skills/okf-generate/references/templates.md).
- **Reference agent** — [README](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/README.md), [pyproject.toml](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/pyproject.toml):
  - Package `reference-agent` 0.1.0, Python ≥3.11, depends on `google-adk>=2.0`, `google-cloud-bigquery`, `pyyaml`, `pydantic` and `markdownify`.
  - Commands: `python -m reference_agent enrich --source bq --dataset <project>.<dataset> --web-seed-file … --out ./bundles/<name>`, and `visualize --bundle …`, which writes a self-contained `viz.html` (Cytoscape.js + marked loaded from a CDN).
  - The only source is BigQuery, plus a web crawl pass. It is described as a "proof of concept".
- **Viewer bugs (old repo, open):** `</script>` in a concept breaks `viz.html` (#65), and `log.md` is rendered as a concept (#55) — [old issues](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues).
- **Sample bundles:** `ga4`, `stackoverflow`, `crypto_bitcoin` (agent-generated) and `acme_retail` (hand-written, attested computations) — [README](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/README.md).

#### Google Cloud Knowledge Catalog (formerly Dataplex) ingestion
- **Mapping** — [KC blog 2026-08-26](https://cloud.google.com/blog/products/data-analytics/scale-okf-bundles-across-an-organization-with-knowledge-catalog):
  - Setup creates an EntryGroup (default `okf_demo`), an EntryType `okf-bundle` and an AspectType `okf`.
  - Each concept becomes an Entry. The body goes in an `overview` aspect (`contentType: MARKDOWN`). Display name, description and tags go on the Entry.
  - The `okf` aspect has 13 fields: `okf_type`, `generated`, `sources`, `verified`, `status`, `stale_after`, `usage_window`, `runtime`, `parameters`, `computation`, `executor`, `attester` and `extra`. `extra` holds unmodeled keys as JSON `[path, value]` pairs, "lossless".
  - IAM: publish with `roles/dataplex.catalogEditor`, read with `roles/dataplex.catalogViewer`.
  - Agents use searchEntries (aspect predicates), LookupContext (up to 10 entries, `context_budget`) and `entries.get view=ALL` for the trust fields.
- **Workflow (connector guide in the OKF repo)** — [connectors/gcp-knowledge-catalog.md](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/connectors/gcp-knowledge-catalog.md):
  - Requirements: `gcloud`, Bun, and `kcmd` built from `knowledge-catalog/toolbox/mdcode`. Commands are `bun setup.ts`, `bun push.ts` and `bun pull.ts`.
  - The first pull normalizes YAML: "timestamps unquoted, mapping keys reordered".
- **Connector limitations as listed:**
  - "Seven frontmatter keys are carried". Only `.md` files are carried, and cross-links "resolve to nothing".
  - Tags become labels set to `"true"`, with label keys capped at 128 characters.
  - Renames orphan catalog state, and deletes leave entries behind.
  - There is no entry-level access control.
  - Scale is untested beyond 14 files.
  - **Conflict:** this "seven keys" list contradicts the blog's 13-field aspect with `extra`. kcmd's OKF support changed several times in Nov–Dec 2026: it was scoped to v0.2 (#649, #672), then v0.3 support and "value-lossless round-trip" were restored on 2026-12-07 (#717) — [connector](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/connectors/gcp-knowledge-catalog.md) vs [KC blog](https://cloud.google.com/blog/products/data-analytics/scale-okf-bundles-across-an-organization-with-knowledge-catalog); [KC PR #717](https://github.com/GoogleCloudPlatform/knowledge-catalog/pull/717).
- **DataHub also imports OKF bundles** — [DataHub docs](https://docs.datahub.com/docs/standards/okf):
  - Enable with `enable_okf: true` on GitHub or GitLab sources. The server needs the `okfProperties` aspect.
  - It maps `owners`, `tags` and `glossary_terms`, and stores `status`, `stale_after`, `generated` and `verified` as metadata.
  - The docs describe v0.2 but accept `"0.3"`.

#### Google's separate converter: Knowledge Compiler
- `GoogleCloudPlatform/knowledge-compiler` is Apache-2.0, Python, created 2026-11-04 and pushed 2026-12-11, with 289 stars. Its description: "compile decks, PDFs, docs, and chats into an OKF v0.3 Markdown wiki and 3D WebGL graph" — [repo](https://github.com/GoogleCloudPlatform/knowledge-compiler).
- **Features** — [README](https://github.com/GoogleCloudPlatform/knowledge-compiler/blob/main/README.md):
  - `vault-extract` handles `.pptx`, `.pdf`, `.docx`, `.xlsx`, `.html`, `.mhtml` and URLs, with SHA-256 caching. PDFs go through `pypdf` or `pdftotext`, with no OCR mentioned.
  - `vault-lint` covers v0.3 and v0.2 schemas, links, wikilinks, footnotes, `--migrate-v03` and `--portable-links`.
  - Also included: `vault-query`, `vault-graph` (a 3D viewer), an MCP server with a Cloud Run deployment, and 10 SKILL.md skills (ingest, vault-lint, vault-query, distill-session, wikiskill and others).
  - The README claims the starter vault passes upstream `validate.py --strict` with 0/0/0.

#### Community tools (verified on GitHub on 2026-12-12 unless marked; stars as of that date)
- **Go CLIs:**
  - `okfctl` — authoring, validating, linting and search; Apache-2.0; 9★; pushed 2026-12-08 — [repo](https://github.com/cwest/okfctl)
  - `okfcli/okf` — "Create, validate, lint, index, search, and graph OKF bundles"; Apache-2.0; 34★ — [repo](https://github.com/okfcli/okf)
  - `openknowledge-sh/openknowledge` — Apache-2.0; 84★; last push 2026-10-26 — [repo](https://github.com/openknowledge-sh/openknowledge)
  - `paultyng/go-okf` (library) — MIT; 0★ — [repo](https://github.com/paultyng/go-okf)
- **TypeScript/JS:** `okf-bundle-checker` — offline CLI plus TypeScript engine, `npx okf-bundle-checker@alpha`; MIT; 2★ — [repo](https://github.com/ivan-bustos/okf-bundle-checker)
- **JSON Schema:** `gsemet/okf-schema` (PyPI `okf-schema`) — "Open Knowledge Format with JSONSchema", with per-type schemas plus `validate`, `lint` and `index` commands; MIT; 25★ — [repo](https://github.com/gsemet/okf-schema). An **official** JSON Schema was requested on 2026-08-23 and is still open — [old repo #8](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/8).
- **Ruby:** `serradura/okf` (gem `okf`) — skill, CLI and local server; `okf skill .claude` installs the skill; Apache-2.0; 196★ — [repo](https://github.com/serradura/okf), [KC #198](https://github.com/GoogleCloudPlatform/knowledge-catalog/issues/198)
- **Skills:** `xSAVIKx/okf-skills` — Apache-2.0; 42★ — [repo](https://github.com/xSAVIKx/okf-skills). `mesilov/llm-wiki-skill` — MIT; keeps a local wiki as an OKF v0.3 bundle with `raw/YYYY-MM-DD-slug/README.md` snapshot units of `type: Source` — [repo](https://github.com/mesilov/llm-wiki-skill), [issue #30](https://github.com/open-knowledge-format/open-knowledge-format/issues/30)
- **MCP and memory servers:**
  - `fellowgeek/mcp-memory` — SQLite FTS5; MIT; 226★ — [repo](https://github.com/fellowgeek/mcp-memory)
  - `roee-fs/keepsake` — Postgres with row-level security; MCP tools `okf_list`, `okf_search`, `okf_grep`, `okf_read`, `okf_create`, `okf_update`, `okf_relate`; byte-for-byte import/export; MIT — [repo](https://github.com/roee-fs/keepsake), [KC #467](https://github.com/GoogleCloudPlatform/knowledge-catalog/issues/467)
  - `PoorvaJ-WW/okft` — lint plus MCP; v0.1 only; no pushes since 2026-07-14; Apache-2.0 — [repo](https://github.com/PoorvaJ-WW/okft)
- **Content safety for conversions:** `darshanNhb/okf-guard` scans PDF, DOCX, PPTX, spreadsheets and HTML for hidden text and prompt-injection before writing OKF. It "deliberately never writes a verified field". Apache-2.0 — [repo](https://github.com/darshanNhb/okf-guard), [KC #356](https://github.com/GoogleCloudPlatform/knowledge-catalog/issues/356)
- **Desktop editor/viewer (closest comparable to a desktop OKF app): Prisment** — [prisment.io](https://prisment.io/):
  - Free, local-first Markdown workspace on the web and on macOS, Windows and Linux. No license is stated, and one article calls it "not open source".
  - Reads OKF v0.3, v0.2 and v0.1. Shows tiers and a "Changed since verified" signal.
  - Writes and withdraws the user's own `human:<id>` `verified` entry. Keeps every frontmatter key and YAML comment editable.
  - Creates or updates `index.md` (add-only, with a preview).
  - "Project Review" covers conformance checks plus questions about stale, deprecated-but-linked and unlisted concepts.
  - Its PDF→Markdown conversion is "not an OKF import".
- **Community catalogue.** `okf.md/tools` is community-run: MIT, its footer reads "Based on the Google Cloud Markdown spec", and it links a personal GitHub repo — [okf.md/tools](https://okf.md/tools/). It lists further tools I did not individually verify, including:
  - **GitHub Action:** `okforest/validate-action` (Apache-2.0), plus `okforest/cli` (version-aware validator)
  - **Obsidian plugin:** `okvault` (MIT, v0.2 only)
  - **Rust:** `W4G1/okf` (crate, Apache-2.0, v0.3), `Roteiro`
  - **Python:** `okflint` (MIT)
  - **Converters:** `KL4A` (SOPs, policies and PDF → claims; pre-alpha), `superops-team/okf` (Go; PDF, DOCX and XLSX import)
  - **Other:** `signed-okf` (signing), `perishables` (trust auditor), the web validator `openknowledgeformat.com`, and `AI-XF` (a v0.3 superset)
  - The page itself rates most entries 🟡 Early or 🔴 Pre-alpha.

### Inferences
- For a desktop app, the safest conformance oracle is to port `validate.py`'s checks and finding codes 1:1, so users get results identical to the upstream skill. Then add the missing checks (assets, wikilinks, `.mdx`/`.MD`, case collisions, UTF-8) and fix the known false positives (#16, #22, #27).
- No official machine-readable schema exists. A JSON Schema the app derives from §4–§10 (allowing `x-` and unknown keys everywhere) would be an original contribution. `gsemet/okf-schema` is a possible starting point; it is MIT but its version coverage is unverified.
- Prisment already covers "verify button", "index regeneration" and "project review" in a free desktop app. A new app should differentiate on conversion with provenance (PDF hash, dates), validation fidelity to upstream, and Git workflows.
- Knowledge Catalog export would drop assets (PDFs, images) and would rewrite YAML styling on pull. An app should treat Git or the filesystem as the source of truth, as the connector itself advises ("Treat git as authoritative").

### Gaps
- I found no Copilot-specific OKF skill or extension and no VS Code extension. The okf.md catalogue also lists none.
- I did not verify maturity, test coverage or v0.3 compliance for most community tools beyond their GitHub metadata.
- I found no official Google Cloud *documentation* page (docs.cloud.google.com) for OKF ingestion; only the blog post and the repo guide exist.

## Q5. How does OKF relate to Karpathy's "LLM Wiki", Agent Skills, AGENTS.md and llms.txt? When should knowledge be a bundle versus a skill?

### Takeaway
Google explicitly says OKF "formalizes the LLM-wiki pattern into a portable, interoperable format". The mapping is direct:
- `index.md` and `log.md` come from Karpathy.
- His "raw sources" map to OKF `sources` and the `references/` (or `raw/`) convention.
- His "schema" file (CLAUDE.md/AGENTS.md) maps to the spec plus an optional non-concept AGENTS.md inside the bundle.

OKF diverges on two points: links must be Markdown (no wikilinks), and the log format is `## YYYY-MM-DD`, newest first. Agent Skills are procedural packages (SKILL.md with `name` and `description`, progressive disclosure). OKF bundles are declarative, trust-annotated knowledge. Since v0.3, SKILL.md and AGENTS.md can live inside a bundle as non-concepts, and OKF's own tooling ships as skills. llms.txt is a site-level index for LLM navigation. It is comparable to an OKF root `index.md`, but has no per-document metadata or trust.

### Cited Findings
- **The v0.1 blog** says OKF "formalizes the LLM-wiki pattern into a portable, interoperable format", links Karpathy's gist, and names related patterns: Obsidian vaults wired to agents, AGENTS.md/CLAUDE.md files, repos with `index.md` and `log.md`, and "metadata as code" — [v0.1 blog](https://cloud.google.com/blog/products/data-analytics/how-the-open-knowledge-format-can-improve-data-sharing).
- **The v0.1 spec** lists "LLM 'wiki' repositories", Obsidian and Notion, and "Metadata as code" as close relatives. It says "OKF differs primarily in being **specified**" — [v0.1 SPEC §10](https://github.com/GoogleCloudPlatform/knowledge-catalog/blob/ee67a5ca27044ebe7c38385f5b6cffc2305a9c1a/okf/SPEC.md).
- **Karpathy's LLM Wiki** — [gist](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f):
  - Three layers:
    - "**Raw sources** … immutable — the LLM reads from them but never modifies them"
    - "**The wiki** — a directory of LLM-generated markdown files"
    - "**The schema** — a document (e.g. CLAUDE.md … or AGENTS.md …)"
  - Operations: Ingest, Query, Lint.
  - "**index.md** is content-oriented … each page listed with a link, a one-line summary".
  - "**log.md** is chronological … append-only", with the suggested prefix `## [2026-04-02] ingest | Article Title`.
  - Optional YAML frontmatter used for Obsidian Dataview queries.
- **Agent Skills spec** — [agentskills.io specification](https://agentskills.io/specification):
  - A skill is a directory with `SKILL.md` plus optional `scripts/`, `references/` and `assets/`.
  - Frontmatter:
    - `name`: required; 1–64 chars; lowercase a–z, 0–9 and hyphens; no leading, trailing or double hyphens; must match the parent directory.
    - `description`: required; 1–1024 chars; "what the skill does and when to use it".
    - Optional: `license`, `compatibility` (≤500 chars), `metadata` (string→string map), and the experimental `allowed-tools`.
  - Progressive disclosure: about 100 tokens of metadata loaded at startup, a SKILL.md body under 5,000 tokens and under 500 lines, and resources loaded on demand.
  - Validated with `skills-ref validate ./my-skill`.
- **Skills inside and around bundles.**
  - v0.3 permits `SKILL.md`, `AGENTS.md`, `README.md` and `CONTRIBUTING.md` inside a bundle as non-concepts (a `.md` without `type`) — [SPEC §3.2](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md).
  - Executors may be skills: "A Skill, a script, or a container can be behind a `resource`. This is a packaging decision. OKF fixes the interface, not the packaging" — [SPEC §10.2](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md).
  - The official sample models its executor as a concept, `type: Skill` ("Run an Attested Computation on BigQuery") — [acme_retail/skills/run-on-bq.md](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/bundles/acme_retail/skills/run-on-bq.md).
  - The attester ABI is deferred, "possibly … with future work on serving and Skills" — [SPEC §12.2](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md).
  - OKF's own producer and consumer logic ships as Agent Skills (`okf-generate`, `okf-consume`) "that teach coding agents to work with OKF" — [README](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/README.md).
- **Bundle-as-skill-layer and skill-as-bundle precedents:**
  - An open PR presents "a skill collection's reference layer as an OKF bundle": 21 typed concepts (`Skill`, `Probe Prompt`, `Model`, `Template`, `Doctrine`, `Playbook`) with `index.md` and `log.md` — [knowledge-catalog PR #313](https://github.com/GoogleCloudPlatform/knowledge-catalog/pull/313).
  - Google's WikiSkill framework (in Knowledge Compiler) separates "Layer 1: Raw … (`raw/`)", "Layer 2: Persistent Wiki Layer (`wiki/`, `index.md`, `log.md`)" and "Layer 3: Executable Directives Layer (`skills/`…)" — [wikiskill_framework.md](https://github.com/GoogleCloudPlatform/knowledge-compiler/blob/main/docs/wikiskill_framework.md).
  - A proposal would record the skills a generating actor used, as `generated.with_skills` — [old repo #64](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/64).
- **AGENTS.md** is "a README for agents" in plain Markdown with no required fields. The nearest file in the directory tree takes precedence. It is stewarded by the Agentic AI Foundation under the Linux Foundation — [agents.md](https://agents.md/).
- **llms.txt** — [llmstxt.org](https://llmstxt.org/):
  - Proposed by Jeremy Howard on 2024-09-03; now v2.1.
  - Lives at `/llms.txt` or a subpath. An H1 is required; then a blockquote summary, an optional `Base URL:`, and H2 sections of `- [name](url): notes`.
  - Pages get `.md` companions.
  - Aimed at inference-time navigation.
- **Root index as router.** The OKF root `index.md` `description` is "written for routing", the bundle-selection analogue of a skill `description` — [v0.3 blog](https://cloud.google.com/blog/products/data-analytics/introducing-okf-v0-3), [SPEC §8.1](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md).
- **How Knowledge Compiler adapts the Karpathy log.** It specifies "strictly `## YYYY-MM-DD` date headings (newest date first) with operation bullets underneath (`- **ingest** | ...`)" — [knowledge-compiler okf_spec.md](https://github.com/GoogleCloudPlatform/knowledge-compiler/blob/main/skills/ingest/references/okf_spec.md).
- **The reference validator rejects Karpathy-style log headings.** Any `## ` line in `log.md` that is not exactly `YYYY-MM-DD` is error `E005`, and dates out of newest-first order are warning `W118` — [validate.py](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/skills/okf-generate/scripts/validate.py).

### Inferences
- **Use an OKF bundle** for declarative, citable knowledge that many agents, tools and catalogs should read: facts, policies, definitions, converted documents. This applies especially when provenance, trust tier, freshness and deprecation must be machine-readable.
- **Use an Agent Skill** for procedures the agent executes: how to ingest a PDF, how to query the bundle, how to run an executor. Skills are triggered by `description` and may bundle scripts.
- The two compose. A skill can be the "schema" and maintenance layer (Karpathy's third layer) that writes and reads a bundle, as `okf-generate` and `okf-consume` do.
- **Exposing a bundle to agents as a skill** is possible and spec-compatible. Ship a `SKILL.md` without `type` at or next to the bundle root, so it is not a concept. Set its `name` to the bundle folder slug (which must satisfy the skill naming rules) and its `description` derived from the root `index.md` `description`. Its body should instruct the agent to read `index.md` first, open concepts progressively, and apply the trust, freshness and deprecation rules. It can reuse `okf-consume`'s procedure or `scan.py`.
  - Caveats: the skill `name` must match its directory name, and the SKILL.md body should stay under about 5,000 tokens. It must not duplicate the bundle content.
- **Interop for a desktop app:**
  - Import Karpathy-style vaults by converting `[[wikilinks]]` to relative links and rewriting log headings to `## YYYY-MM-DD` newest-first (moving the op/title into bullets).
  - Treat AGENTS.md/CLAUDE.md as non-concept "schema" files.
  - Optionally emit an `llms.txt` generated from `index.md` files for web publishing. Kiso, per okf.md/tools, does this, but it is unverified.

### Gaps
- The OKF maintainers have published no guidance on "bundle vs skill" or on packaging a bundle as a skill. The above is inference from the specs and Google's adjacent projects.
- I found no primary source relating OKF to llms.txt.

## Q6. Criticisms, open issues, proposals and known gaps a tool builder should anticipate

### Takeaway
The main friction points:
- **Trust semantics are gameable or ambiguous**: self-reported "meaningful change", `generated` without `at`, self-verification.
- **Provenance lacks hashes, revisions and retrieval dates.**
- **No typed relationships.**
- **No deletion or tombstones, and no archival state.**
- **No images or assets story beyond "assets exist."**
- **No JSON Schema.**
- **`.mdx` is silently ignored.**
- **Reference-tool bugs.**

Forty-six issues and proposals in the deprecated repo were never migrated, so community proposals are split across three repositories. None has been accepted into the spec since v0.3. The spec defers most of them to "extension keys until the community agrees".

### Cited Findings

#### Trust and verification semantics
- Bind verification to content: an optional `digest` on `verified` events, because an agent "that changes one sentence and calls it a fix leaves `generated.at` alone" and keeps the human-reviewed tier — [issue #45 (2026-12-11)](https://github.com/open-knowledge-format/open-knowledge-format/issues/45).
- Is a verification current when `generated` has no `at`? Implementations disagree: literal reading vs lenient reading. PR #26 proposes "When `generated.at` is present but is not a timestamp, no event is current … When `generated` is absent, or `generated.at` is absent or empty, every usable event is current." A commenter also asks validators to flag a future `generated.at` — [issue #34](https://github.com/open-knowledge-format/open-knowledge-format/issues/34), [PR #26](https://github.com/open-knowledge-format/open-knowledge-format/pull/26).
- A `verified` event by the same producer as `generated.by` still yields machine-confirmed. The proposal is to discount self-verification — [issue #17](https://github.com/open-knowledge-format/open-knowledge-format/issues/17), [old #60](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/60).
- `generated` is overloaded: it means "last change", so the original producer is lost after a human edit. The proposal adds a `revised` or `edited` key (16 comments) — [old #28](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/28).
- A `refuted` verification event is proposed ([old #13](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/13)) and deferred in §12.2. `imported` would attribute concepts copied from another bundle without inheriting trust ([old #15](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/15)). Partial visibility of sources across trust boundaries is also open ([old #32](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/32)).

#### Provenance
- `digest` and `revision` on sources ([old #45](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/45), [old #46](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/46)), retrieval date ([#30](https://github.com/open-knowledge-format/open-knowledge-format/issues/30)), source drift fingerprints ([#35](https://github.com/open-knowledge-format/open-knowledge-format/issues/35)), and the corpus not being bitemporal ([KC #253](https://github.com/GoogleCloudPlatform/knowledge-catalog/issues/253)). Details are in Q3.

#### Graph and relationships
- Typed, directed, trust-bearing `relationships` have the most-discussed proposal (28 comments) — [old #16](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/16). Related: [old #30](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/30) and [KC #463](https://github.com/GoogleCloudPlatform/knowledge-catalog/issues/463) on evolving into a typed knowledge graph, and `supersedes`/`contested_by` semantics ([old #22](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/22); an earlier PR [KC #195](https://github.com/GoogleCloudPlatform/knowledge-catalog/pull/195) was closed).
- The newest shape proposed is `relations: [{ type: supported_by|contradicted_by…, target: <path>, kind: change_over_time… }]` — [issue #11](https://github.com/open-knowledge-format/open-knowledge-format/issues/11). The spec defers typed relationships (§12.2).
- In the wild, Knowledge Compiler uses `x-kc-corroborates` and `x-kc-extends` lists of paths — [starter-vault source summary](https://github.com/GoogleCloudPlatform/knowledge-compiler/blob/main/examples/starter-vault/wiki/sources/BigQuery%20Governance%20Notes%20Summary.md).

#### Structure, lifecycle and packaging
- Deletion semantics: there is no tombstone, so removed and never-written concepts look the same — [old #11](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/11).
- Producing a bundle in parts: reserved filenames collide on merge, and a regenerated root `index.md` may drop `okf_version` (the latter is fixed in v0.3 §8.1 "MUST keep") — [old #26](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/26).
- An optional single-file `.okf` container: length-framed UTF-8, a JSON manifest, one SHA-256 over the listing, base64 binaries, an optional `.okf.gz` — [issue #41](https://github.com/open-knowledge-format/open-knowledge-format/issues/41).
- `.mdx` is never a concept, and `validate.py` reports a bundle conformant with zero concepts. Options are to recognize `.mdx` or to warn — [issue #42](https://github.com/open-knowledge-format/open-knowledge-format/issues/42).
- A `tasks.md` reserved file for interrupted agent work — [issue #15](https://github.com/open-knowledge-format/open-knowledge-format/issues/15). An `.okfignore` convention, an erasure conformance profile and agent-routing hint fields were proposed as PRs on v0.1 and never merged — [KC PRs #189–#191](https://github.com/GoogleCloudPlatform/knowledge-catalog/pull/190).
- An `okf_profile` declaration (12 comments; [KC #212](https://github.com/GoogleCloudPlatform/knowledge-catalog/issues/212)), a governance profile `x-okgf-*` ([KC #469](https://github.com/GoogleCloudPlatform/knowledge-catalog/issues/469)), and extensible root frontmatter for discovery ([KC PR #303](https://github.com/GoogleCloudPlatform/knowledge-catalog/pull/303)).
- Routing and metadata proposals: `language` (BCP-47) ([old #49](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/49)), `priority`/`scope` ([old #52](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/52)), a `sections` registry for sub-file addressing ([old #51](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/51)), and type-conditioned SHOULD headings ([old #50](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/50)).
- Syntax requests: wikilinks ([old #9](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/9)), YAML in a leading HTML comment for GitHub Wiki ([old #27](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/27)), and an official JSON Schema ([old #8](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/8)). Images and diagrams are unanswered ([KC #237](https://github.com/GoogleCloudPlatform/knowledge-catalog/issues/237)). "Do you have any plans to have authoritative site for OKF?" is open ([KC #231](https://github.com/GoogleCloudPlatform/knowledge-catalog/issues/231)).

#### Issues already resolved by v0.3 (useful for understanding the current text)
- `team:` actors were undefined ([old #57](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/57)).
- Unquoted timestamps and digit strings were coerced by YAML parsers ([old #56](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/56)).
- Non-concept Markdown such as README and AGENTS needed a place ([old #58](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/58)).
- `/`-links broke on Git hosting when the bundle is a subdirectory ([old #59](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/59)).
- Producer key namespacing and `status` values outside §5.4 needed rules ([old #61](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/61)).
- The spec's "standard markdown" claim conflicted with YAML-bound footnotes ([old #67](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/67)).
- Links were read as parent/child ([old #34](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/34)).
- §13.2 of the v0.3 spec cites okf#34 and okf#24 explicitly — [SPEC §13.2](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md).

#### Reference tool defects to avoid copying
- validate.py and scan.py: non-UTF-8 crashes ([#21](https://github.com/open-knowledge-format/open-knowledge-format/issues/21)), list-key crash ([#32](https://github.com/open-knowledge-format/open-knowledge-format/issues/32)), whitespace actor ids ([#22](https://github.com/open-knowledge-format/open-knowledge-format/issues/22)), fenced `##` in `log.md` ([#27](https://github.com/open-knowledge-format/open-knowledge-format/issues/27)), and scan.py silently accepting duplicate keys while validate.py rejects them ([#28](https://github.com/open-knowledge-format/open-knowledge-format/issues/28)).
- The reference agent replaces the whole frontmatter on write, so keeping unknown keys "is left to the model" ([#23](https://github.com/open-knowledge-format/open-knowledge-format/issues/23)).
- Viewer: `</script>` injection ([old #65](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/65)), and `log.md` rendered as a concept ([old #55](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/55)).
- PR #26 adds a CI workflow (`.github/workflows/ci.yml`), a YAML 1.2 loader (`yaml12.py`), a vendored Cytoscape and the §5.3 text. It is open — [PR #26](https://github.com/open-knowledge-format/open-knowledge-format/pull/26).

#### Process and ecosystem criticisms
- v0.2's normative text was changed after release without a version bump: the offset requirement ([old #24](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues/24)). v0.3 now forbids this (§12).
- The v0.3 blog links the spec in the deprecated repo ([v0.3 blog](https://cloud.google.com/blog/products/data-analytics/introducing-okf-v0-3)).
- The 46 open items in the old repo were not migrated ([old repo issues](https://github.com/GoogleCloudPlatform/open-knowledge-format/issues)).
- Google's own Knowledge Compiler reference card recommends wikilinks, contrary to SPEC §6.1 ([okf_spec.md](https://github.com/GoogleCloudPlatform/knowledge-compiler/blob/main/skills/ingest/references/okf_spec.md)). Its extractor writes unprefixed keys (`source_file`, `source_sha256`, `extracted_at`), contrary to the `x-` naming SHOULD ([extract_source.py](https://github.com/GoogleCloudPlatform/knowledge-compiler/blob/main/scripts/extract_source.py), [SPEC §4.1](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md)).
- The Knowledge Catalog round trip rewrites YAML styling (unquoted timestamps, reordered keys) ([connector](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/connectors/gcp-knowledge-catalog.md)), which conflicts with SPEC §4's advice not to re-serialize unchanged values ([SPEC §4](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md)).
- "OKF" collides with the unrelated Open Knowledge Foundation. The v0.2 blog's share text itself said "Open Knowledge Foundation" — [v0.2 blog](https://cloud.google.com/blog/products/data-analytics/okf-v0-2-adds-trust-signals).

### Inferences
- **Design for change:**
  - Isolate the trust-tier computation behind a versioned rule set, since §5.3 edge cases (#34, #45, #17) are likely to change in the next version.
  - Store app-specific provenance under one `x-<app>-` namespace with a migration path.
  - Treat `relations`, `digest`, `revision` and `retrieved` as probable future core keys. Avoid colliding names (e.g., do not use unprefixed `digest` with different semantics).
- **Validation strategy:** report spec errors (§11.1), spec warnings (upstream `W1xx` and `I2xx` codes) and app-specific lint (wikilinks, assets, case collisions, `.mdx`, non-UTF-8, future `generated.at`, self-verification) as separate classes. Several known upstream bugs would otherwise produce false results.
- **Distribution:** support a folder, Git and zip (spec-listed). Single-file `.okf` packaging is only a proposal (#41) and should not be relied on.

### Gaps
- Most proposals have no maintainer response in the new repo. Since v0.3, maintainer activity has been limited to skills, use cases and spec finalization, so the direction of v0.4 is unknown.
- I did not read all 28 comments on old #16 or all 16 on old #28 in full. The proposal bodies are summarized above, and no maintainer comments were found on them.
