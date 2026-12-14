# Change management for AI-ready Markdown: detecting source changes, 3-way merging curated Markdown, visual review and provenance (survey as of Dec 2026)

Scope: algorithms, libraries and UI patterns for a desktop app (Electron/TypeScript main+renderer, Python worker) that (1) keeps every version of each source PDF/Word document with its dates, (2) re-converts a new source version and 3-way merges it into human-curated Markdown, (3) offers side-by-side visual review (PDF page vs Markdown) and diff views, and (4) keeps provenance from each Markdown section back to source pages. OKF is covered only for its provenance/freshness/lifecycle fields; another researcher covers OKF in depth.

---

## 1. 3-way merge for text, and the "pristine machine conversion as merge base" pattern

### Takeaway
The proven pattern is to keep three artefacts: the untouched machine conversion of the previous source version (the merge base), the human-curated Markdown ("ours"), and the untouched conversion of the new source version ("theirs"). Then run a diff3-style merge (`git merge-file curated base_conv new_conv`), as Subversion's "vendor branch" pattern does. node-diff3 (MIT, TS/JS) or a bundled `git merge-file` are the best fits for Electron. Python `merge3` works, but it is GPL. Localization tools (gettext msgmerge/po4a, Weblate) add the missing review policy: when the source of a curated segment changes, keep the human text but flag it "fuzzy" / "needs editing" until someone reviews it.

### Cited Findings

**Git / diff3 semantics**
- `git merge-file <current> <base> <other>` applies the changes from `<base>` to `<other>` onto `<current>`. By default it overwrites `<current>`. `-p/--stdout` writes to stdout instead. Exit code: 0 for a clean merge, otherwise the number of conflicts (capped at 127), negative on error. — [git-merge-file docs (2.54)](https://git-scm.com/docs/git-merge-file/2.54.0)
- Options relevant to an app: `-L` (up to three labels for the conflict markers), `--diff3` (conflict hunks also show the base text), `--zdiff3`, `--ours/--theirs/--union` (resolve conflicts automatically), `--marker-size`, `--object-id` (operate on blob IDs in a repo) and `--diff-algorithm={patience|minimal|histogram|myers}`. The default is myers. The docs say `histogram` "can avoid mismerges caused by unimportant matching lines". — [git-merge-file docs (2.54)](https://git-scm.com/docs/git-merge-file/2.54.0)
- The diff3 conflict style adds a section between `|||||||` and `=======` that holds the common base. zdiff3 also includes the base but trims common lines out of the conflict region, giving shorter but more ambiguous hunks. This description comes from search summaries of the manual pages. — [git-merge-file man page](https://man.archlinux.org/man/extra/git/git-merge-file.1.en); [gitmergeconflicts](https://kernel.org/pub/software/scm/git/docs/gitmergeconflicts.html)

**TypeScript / JavaScript libraries**
- **node-diff3**:
  - 3-way functions: `diff3Merge(a, o, b)` returns alternating "ok" and "conflict" blocks. `merge()` returns a result with conflict markers. `mergeDiff3()` also includes the `|||||||` base section, like git diff3. `mergeDigIn()` produces a "dig-in" style result. `diff3MergeRegions()` is the low-level primitive.
  - 2-way functions: `diffPatch`/`patch`/`invertPatch`/`stripPatch`, `diffComm`, `diffIndices`, `LCS`.
  - Options:
    - `excludeFalseConflicts`: when both sides make the same change, it is not reported as a conflict.
    - `stringSeparator`: string inputs are split on whitespace (`/\s+/`) by default, so merges are word-level unless you pass a different separator.
    - `label`: sets the conflict marker labels.
  - Packaging and license: ships CJS + ESM plus a browser bundle. MIT licensed, derived from Synchrotron. — [node-diff3 README (3.2.0)](https://cdn.jsdelivr.net/npm/node-diff3@3.2.0/README.md)
  - Latest version 3.2.0 per the registry index. — [ecosyste.ms registry](https://packages.ecosyste.ms/api/v1/registries/npmjs.org/packages/node-diff3)
- **three-way-merge** (npm) is a smaller alternative that "works similar to git merge". — [three-way-merge on npm](https://www.npmjs.com/package/three-way-merge)
- **jsdiff** (`diff` on npm):
  - The npm listing shows 8.0.2 with built-in TypeScript types.
  - `applyPatch` accepts a unified-diff string or the output of `parsePatch`/`structuredPatch`.
  - `fuzzFactor` is the "number of lines that are allowed to differ before rejecting a patch" (default 0).
  - `structuredPatch` returns hunk objects.
  - `diffWords` tokenizes words and punctuation and ignores whitespace. `diffWordsWithSpace` keeps whitespace. An optional `intlSegmenter` uses `Intl.Segmenter` for word splitting.
  - Sources: [diff on npm](https://www.npmjs.com/diff); [jsdiff README (vendored copy)](https://chromium.googlesource.com/devtools/devtools-frontend/+/4e4bf88d736e8fbd0d18efda5b4eed094a25b79b/node_modules/diff/README.md)
- **diff-match-patch**:
  - Google's original library has been archived since August 2024. The Python package now tracks a maintained fork. — [diff-match-patch (Python)](https://github.com/diff-match-patch-python/diff-match-patch)
  - Its fuzzy patching is controlled by three settings. `Match_Threshold` is the cut-off for a valid fuzzy match. `Match_Distance` is how far from the expected location a match may sit (default 1000). `Patch_DeleteThreshold` is how closely deleted text must match, and the docs advise setting it equal to `Match_Threshold`. The Python and Ruby ports default both thresholds to 0.5. — [Python port source (Debian)](https://sources.debian.org/data/main/d/diff-match-patch/20121121-2/python3/diff_match_patch.py)
  - `@sanity/diff-match-patch` is a TypeScript fork that merges long-standing bug-fix PRs. It is not a drop-in replacement. — [@sanity/diff-match-patch](https://www.npmjs.com/package/@sanity/diff-match-patch)
- **isomorphic-git**:
  - `merge` uses the diff3 algorithm by default and throws if a conflict cannot be resolved.
  - With `abortOnConflict: false`, it writes the incomplete merge, conflict markers included, to the working directory and throws `MergeConflictError`.
  - There is no `merge --continue`.
  - A custom `mergeDriver` can replace the default resolution.
  - Sources: [isomorphic-git merge](https://isomorphic-git.org/docs/en/merge); [mergeDriver](https://isomorphic-git.org/docs/en/mergeDriver)

**Python**
- **merge3** (maintained by the Breezy developers) is "a Python implementation of 3-way merge of texts". It provides a `Merge3` class with `merge_annotated()` and a CLI, `python -m merge3 mine base other`, and requires Python ≥3.9. — [merge3 on PyPI](https://pypi.org/project/merge3)
  - Latest packaged version found: 0.0.16. — [Gentoo ebuild](https://mirrors.edge.kernel.org/gentoo-portage/dev-python/merge3/merge3-0.0.16.ebuild)
  - License: GPL-2.0-or-later. — [MSYS2 package](https://packages.msys2.org/base/python-merge3)
- difflib's `SequenceMatcher` is what simple PDF text-diff tools use; for example, pdfdelta flattens all pages and diffs them with it. — [pdfdelta](https://pypi.org/project/pdfdelta/)

**Analogous patterns: vendor branch, docs localization, translation memory**
- Subversion "vendor branch" pattern:
  - Keep an unmodified copy of each upstream drop in a vendor branch.
  - When a new release arrives, merge the difference between the old and new vendor drops into your customized main line, resolving conflicts during that merge (2-URL `svn merge`).
  - The 2013 revision of the book says there is "no single best way" to manage vendor branches.
  - Source: [SVN Book 1.8, Vendor Branches](https://svnbook.red-bean.com/en/1.8/svn.advanced.vendorbr.html)
- gettext `msgmerge` merges an existing translation file with a new template. "Where an exact match cannot be found, fuzzy matching is used". `--previous` keeps the previous msgids of translated messages, `-N/--no-fuzzy-matching` disables fuzzy matching, and `-U/--update` updates in place. — [msgmerge(1)](https://man.archlinux.org/man/msgmerge.1.en)
- po4a (the documentation translator that sits on top of gettext) keeps existing translations when the source document changes, marks changed segments "fuzzy", and requires that marker to be removed before `po4a-translate` uses the translation. — [po4a doc strings (Launchpad)](https://translations.launchpad.net/ubuntu/jaunty/+source/po4a/+pots/po4a-pod/tr/+translate?start=77)
  - po4a is used on Markdown documents. A 2015 list thread discusses fuzzy/no-wrap flags interfering with Markdown structure. — [po4a-devel thread](https://lists.alioth.debian.org/pipermail/po4a-devel/2015-January/002308.html)
- KDE's Pology tooling has a dedicated "PO Embedded Diffing" feature for showing source changes next to translations. — [KDE TechBase: Pology PO Embedded Diffing](https://techbase.kde.org/Localization/Tools/Pology/PO_Embedded_Diffing)
- Weblate:
  - When a source string changes, Weblate flags the translation "Needs editing". A reported bug says this state lives only in Weblate's database and is not written to PO files as fuzzy. — [Weblate issue #8036](https://github.com/WeblateOrg/weblate/issues/8036)
  - Users with more than 10k flagged strings lacked a bulk-clear tool. — [Weblate issue #11596](https://www.github.com/WeblateOrg/weblate/issues/11596)
  - Weblate 5.15 added an add-on that flags translations updated from the repository as "Needs editing". — [Weblate 5.15 changes](https://docs.weblate.org/en/weblate-5.15/changes.html)

### Inferences
- **Core merge recipe.** Merge with base = pristine conversion of the source version the curated text was last synced to, ours = curated Markdown, theirs = pristine conversion of the new version. This maps 1:1 onto `git merge-file curated.md base_conv.md new_conv.md` and onto the SVN vendor-branch workflow. The app should persist every pristine conversion, never only the latest one.
- **Converter determinism is a precondition.** Pin the converter name, version and options (plus a hash of the options) in each conversion record. If the converter changes, re-convert the old source version with the new converter and use that as the base ("re-baselining"). Otherwise the merge mixes converter noise with real document changes. This is why the raw source bytes of every version must be kept.
- **Granularity matters for prose.**
  - Line-based diff3 treats a whole paragraph as one line, so any curator edit and any source edit in the same paragraph conflict.
  - Better options: (a) merge block-by-block after aligning mdast blocks (section 2), and inside a block use word-level node-diff3 (its default whitespace tokenization); or (b) normalize all three inputs to one sentence per line before merging and re-flow afterwards.
  - `excludeFalseConflicts` helps when the curator and the new conversion fix the same OCR error.
- **Review policy borrowed from localization.**
  - Every curated block whose source changed gets a "needs review" state, even when the merge was clean, as in gettext fuzzy or Weblate "Needs editing".
  - Store the previous source text of the block (as `msgmerge --previous` does) so the reviewer sees what changed in the source, not only in the Markdown.
- **No-base fallback for legacy content.** If the old source version is gone but a curated Markdown exists, there is no true base. Fall back to: (a) 2-way, section-aligned review of curated vs new conversion; or (b) a diff-match-patch fuzzy patch of old_conv→new_conv applied to curated, if any old conversion still exists.
- **Implementation choice for Electron.**
  - node-diff3 (MIT, pure JS) runs in the main process or a worker thread.
  - Shelling out to `git merge-file` gives histogram/zdiff3 and battle-tested semantics, but the git binary must be bundled.
  - Python merge3 is viable in the worker, but its GPL-2.0+ license may matter for distribution.

### Gaps
- No benchmark was found comparing merge quality of node-diff3, `git merge-file` (myers vs histogram) and merge3 on prose Markdown.
- I did not verify whether jsdiff v8 has any 3-way merge helper. I treat it as a 2-way diff/patch library only.
- Translation-memory tools (TMX/CAT segment matching, "context matches") were not researched beyond gettext/po4a/Weblate.
- The exact zdiff3 trimming rule was not read from the primary `merge.conflictStyle` docs.
- isomorphic-git's maintenance status as of Dec 2026 was not checked.

---

## 2. Structure-aware Markdown diffs (mdast/remark), section and table alignment, moved blocks, normalization

### Takeaway
No mature, maintained "mdast diff with section alignment" library exists. There are several small projects (markdown-ast-diff, markdown-diff-viewer, mddiff) and well-studied tree-diff algorithms (GumTree for moves, 3DM for 3-way XML merge with moves). The practical design is two-level: align blocks/sections on the mdast tree (heading path plus content similarity), then run word-level diffs inside matched blocks. Most diff noise from PDFs goes away with aggressive normalization before comparing: drop page headers and footers ("furniture"), normalize whitespace and hyphens, use semantic line breaks, and serialize Markdown canonically.

### Cited Findings
**mdast-based diff projects**
- `mdast-util-from-markdown` turns Markdown into an mdast syntax tree, the standard building block of remark pipelines. — [mdast-util-from-markdown](https://github.com/syntax-tree/mdast-util-from-markdown/blob/main/readme.md)
- markdown-ast-diff compares two Markdown documents via their ASTs and produces an AST of the differences. It uses a "BULD" algorithm based on lowdown's approach and can run as a remark plugin. — [markdown-ast-diff](https://github.com/acdzh/markdown-ast-diff)
- markdown-diff-viewer:
  - Parses both files with remark.
  - Uses "a similarity-based LCS algorithm to match paragraphs, even when they've been moved or partially edited".
  - Diffs at block level and character level, renders a side-by-side rich diff, and exposes a library API.
  - Source: [markdown-diff-viewer](https://github.com/PiotrTrzpil/markdown-diff-viewer)
- mddiff (semantic AST diff) is marked experimental and not production-ready. — [mddiff](https://github.com/nono/mddiff)
- markdowndiff offers a `diff_trees` entry point; which AST it uses was not confirmed. — [markdowndiff](https://github.com/AutoriteDeLaConcurrence/markdowndiff)
- md-diff renders both files to HTML via pandoc and diffs the rendered structure. — [md-diff](https://github.com/DavidISteele/md-diff)

**Tree diff, 3-way tree merge and move detection**
- GumTree (Falleri et al., ASE 2014) is AST differencing with move actions.
  - Computing a minimum edit script that includes moves is NP-hard, so GumTree uses heuristics: a greedy top-down pass that anchors identical subtrees, a bottom-up pass for container mappings, and a recovery pass.
  - The heuristic is O(n²), against O(n³) for optimal tree differencing without moves.
  - Source: [GumTree paper (ASE'14)](https://www.labri.fr/perso/xblanc/data/papers/ASE14.pdf)
  - Follow-up work improved move and update accuracy (IJM). — [Frick et al. 2018](https://vis.informatik.uni-due.de/fileadmin/migratedchairt3assets/file/Frick2018-ijm.pdf)
  - A 2025 paper proposes block-aware text differencing (BDiff). — [BDiff, arXiv 2510.21094](https://arxiv.org/pdf/2510.21094)
- 3DM (Lindholm, ACM DocEng 2004) is a three-way merge for XML "targeted at merging formats that model human-edited documents". Edits are detected against the base rather than taken from an edit trace. — [Lindholm 2004 (PDF)](https://typeset.io/pdf/a-three-way-merge-for-xml-documents-390ravev9p.pdf); [bibtex](https://researchr.org/publication/Lindholm04/bibtex)
  - A Rust port (xml-3dm) supports insert, delete, update, move and copy of subtrees. It handles one branch moving content while the other edits it, and reports conflicting moves. — [xml-3dm crate](https://docs.rs/crate/xml-3dm/0.1.3)
- Git `--color-moved` detects moved lines in diffs. `zebra` is the default mode; `dimmed-zebra` dims the uninteresting parts of moved blocks. `--color-moved-ws` (e.g., `allow-indentation-change`) controls whitespace handling during move detection. — [git diff-options](https://git-scm.com/docs/diff-options/2.18.0); [DEV tutorial](https://dev.to/cloudx/how-to-color-the-moved-code-in-git-10ei)
- VS Code 1.82 (Monaco-based diff editor):
  - Added moved-code detection (`"diffEditor.experimental.showMoves": true`), with arrows that show where blocks moved, including slightly modified ones.
  - Collapsing unchanged regions (`"diffEditor.hideUnchangedRegions.enabled": true`) shows breadcrumbs of the collapsed content.
  - The editor switches to inline view when space is narrow (`diffEditor.useInlineViewWhenSpaceIsLimited`).
  - Source: [VS Code 1.82 release notes](https://code.visualstudio.com/updates/v1_82)

**Normalization to reduce noise**
- DiffPDF's Words mode is "lenient about whitespace", tries to ignore layout changes within a page, and normalizes all hyphen types to a plain hyphen. Its "Exclude Margins" option ignores text outside configured top/bottom/left/right margins, which is how it skips headers and footers. — [DiffPDF help](https://sources.debian.org/data/main/d/diffpdf/2.1.3-2/help.html)
- Docling labels running headers and page numbers `page_header`/`page_footer`, puts them in the furniture layer, and `export_to_markdown()` omits furniture by default. Caveat from the same tutorial: a real footnote was mis-tagged as `page_footer` and silently dropped. — [Docling tutorial](https://lucaberton.com/blog/docling-tutorial-pdf-to-markdown-rag/)
  - Layers can be included explicitly with `iterate_items(included_content_layers={ContentLayer.FURNITURE, ContentLayer.BODY})`. — [Docling discussion #2319](https://github.com/docling-project/docling/discussions/2319)
  - The furniture tree holds "all items that don't belong into the body (headers, footers, ...)". — [Docling concepts](https://docling-project.github.io/docling/concepts/docling_document/)
- Semantic Line Breaks (SemBr):
  - Breaks "must not" change the rendered output.
  - Lines should be at most 80 characters, broken after substantial units of thought, and never splitting hyphenated words.
  - The FAQ suggests `git diff --word-diff` for readable diffs.
  - Sources: [SemBr spec](https://github.com/sembr/specification); [sembr.org mirror](https://gwern.net/docs/www/sembr.org/ac853de1a0d7c7da21880a7b54fad27f27da70f1.html)
  - A Transformer-based tool inserts semantic breaks automatically. — [sembr tool](https://github.com/admk/sembr)
- Word-level diff helpers:
  - CodeMirror's `presentableDiff` drops short unchanged ranges and aligns changes to word boundaries for display.
  - Its `DiffConfig` `scanLimit`/`timeout` fall back to a faster, less precise algorithm on big inputs.
  - Source: [@codemirror/merge typings](https://cdn.jsdelivr.net/npm/@codemirror/merge@6.12.1/dist/index.d.ts)
  - jsdiff `diffWords` ignores whitespace and can use `Intl.Segmenter`. — [diff on npm](https://www.npmjs.com/diff)

### Inferences
- **Two-level diff design.**
  - Level 1: parse both Markdown versions to mdast and build a flat list of blocks. Each block carries its heading path (H1>H2>H3), node type (paragraph, list, table, code, blockquote), normalized text and a content hash. Align the two lists with LCS on exact hashes first, then match the remaining blocks by similarity (Jaccard/MinHash over word shingles, the same idea as markdown-diff-viewer's similarity-based LCS).
  - Classify each block as equal, modified, added, deleted, moved, or moved+modified. Exact-hash matches outside LCS order are moves; similarity matches outside LCS order are moved+modified, as VS Code's move arrows show.
  - Level 2: run a word-level diff (jsdiff `diffWords` or CM `presentableDiff`) inside each modified block.
- **Section alignment.** Key sections by a normalized heading path: strip numbering such as "3.2.1", case, punctuation and trailing colons. Fall back to content similarity when a heading is renamed. Treat a heading change with mostly unchanged content as a "rename", not delete+add.
- **Tables.**
  - Treat each GFM table as a single block for alignment.
  - Inside it, align rows by a key column (first column or a detected ID column) or by row similarity, then diff cells word-wise. Render the result as a table with per-cell highlights instead of a text diff of pipe syntax.
  - Very wide tables re-flowed by the converter are a classic source of noise. Canonical serialization (fixed column padding off, fixed escaping) avoids "pipe alignment" diffs.
- **Normalization pipeline, for comparison and hashing only; the curated file is never stored normalized:**
  - Unicode NFC.
  - Strip soft hyphens and zero-width characters.
  - Unify quotes and dashes.
  - Collapse whitespace.
  - Join end-of-line hyphenation only when the joined word exists in the document's vocabulary.
  - Drop furniture layers (page headers and footers, page numbers), but audit them because of the footnote mis-tag risk above.
  - Drop page-break artefacts.
  - Run a canonical remark-stringify with fixed options so both pristine conversions are serialized identically.
  - Optionally put one sentence per line (SemBr-like).
- 3DM-style tree 3-way merge is the "ideal" for structured Markdown. Block-aligned 3-way plus word-level diff3 inside blocks is a pragmatic approximation that fits the available JS libraries.

### Gaps
- No maintained, production-grade npm library was found that does mdast-level 3-way merge, table-aware diff, or heading/section alignment out of the box. The candidates (markdown-ast-diff, markdown-diff-viewer, mddiff) are small projects with unverified maintenance and licenses.
- No source was found on robust automatic dehyphenation for PDF-extracted text beyond DiffPDF's hyphen normalization.
- The BDiff paper was not read beyond its title.

---

## 3. PDF version comparison: tools and libraries, text vs pixel diff, aligning pages when they shift

### Takeaway
There are two complementary families. Text-layer diffs (PyMuPDF words with bounding boxes, pdf-diff, DiffPDF Words mode, Draftable) say what changed. Pixel diffs (diff-pdf, DiffPDF Appearance mode) catch visual-only changes such as figures, fonts and stamps. Classic tools pair pages by position and need manual page-range mapping when pages shift. The robust technique is to flatten all pages into one word stream that keeps page and bbox on each token, diff the streams, and map the changes back to page coordinates. That handles inserted and removed pages automatically.

### Cited Findings
- **diff-pdf (vslavik), visual comparison:**
  - `diff-pdf a.pdf b.pdf` returns only an exit code: 0 if identical, 1 if they differ.
  - `--output-diff=diff.pdf` writes a PDF highlighting the differences.
  - `--view` opens a GUI to view pages, zoom, and shift pages relative to each other (Ctrl/Cmd-arrows).
  - Builds on wxWidgets, Cairo and Poppler. Installs via Homebrew, MacPorts or Chocolatey.
  - Source: [diff-pdf README](https://raw.githubusercontent.com/vslavik/diff-pdf/master/README.md)
- **DiffPDF (Mark Summerfield):**
  - Three modes. Words (the default) does a "smart" word-by-word comparison per page pair. Characters is meant for CJK text. Appearance compares pages pixel by pixel and catches font and diagram changes; its "Square Size" sets highlight granularity.
  - By default it pairs pages by position. For an inserted page you type page ranges, e.g., `1-12` vs `1-3, 5-13`.
  - "Exclude Margins" ignores headers and footers. Experimental "Zoning" helps tables and mixed scripts.
  - Compare is fast and rough. Rare false positives are possible, but "There are no false negatives".
  - Results can be saved as PDF with highlights.
  - Source: [DiffPDF 2.1.3 help (Debian)](https://sources.debian.org/data/main/d/diffpdf/2.1.3-2/help.html)
  - Later versions are separate commercial releases (DiffPDF 6). — [DiffPDF 6 manual](https://mark-summerfield.github.io/DiffPDF-6.pdf); [open-source edition page](https://diffpdf.appspot.com/diffpdf-foss.html)
- **PyMuPDF word-level diff recipe:** extract `get_text('words')` (word text plus rectangle) from both PDFs, diff the word lists, then call `add_highlight_annot` on the affected rectangles, with different colors for deletions, insertions and replacements. — [pdfspotthediff (cr.yp.to, 2025-12-30)](https://cr.yp.to/2025/pdfspotthediff-20251230)
- **pdfdelta** flattens all pages into one sequence and runs a `SequenceMatcher` diff. — [pdfdelta](https://pypi.org/project/pdfdelta/)
- **pdf-diff** compares the text layers of two PDFs, outputs JSON bounding boxes of changed text, and can render PNGs with red outlines. — [pdf-diff on PyPI](https://pypi.org/project/pdf-diff/0.9.0)
- **py-pdf-compare** uses PyMuPDF to build a side-by-side visual diff report. — [py-pdf-compare](https://pypi.org/project/py-pdf-compare/)
- Extracting text with pypdf plus difflib loses word coordinates, so it cannot place bbox highlights without PyMuPDF. — [Medium: PDF diff checker in Python](https://medium.com/@progsly/building-a-pdf-diff-checker-in-python-text-and-visual-differences-ead769fbacd9)
- **Apryse** (commercial SDK) offers semantic text compare with highlighted text differences. — [Apryse text diff guide](https://docs.apryse.com/web/guides/textdiff/textdiff)
- **Draftable** (commercial):
  - REST API at `https://api.draftable.com/v1`. You create a comparison with `POST /v1/comparisons` and two files.
  - Accepts PDF, Word, PowerPoint, RTF and plain text, and can compare across formats (Word vs PDF).
  - Processing is asynchronous: `ready: false` until done, plus a `wait` parameter.
  - The viewer shows documents side by side or as a single document with the changes marked. Results can be exported to PDF.
  - SDKs for .NET, Node.js, Python and Java. A self-hosted option is priced per instance.
  - Sources: [Draftable API getting started](https://help.draftable.com/hc/en-us/articles/Draftable-API-getting-started); [creating a comparison](https://help.draftable.com/hc/en-us/articles/Draftable-API-creating-a-comparison); [Draftable REST API page](https://draftable.com/rest-api)

### Inferences
- **Recommended three-tier comparison in the Python worker:**
  - **Identity:** SHA-256 of the bytes. Equal hashes mean an identical file; stop.
  - **Text tier (primary):**
    - Use the converter's structured output (Docling items with page and bbox) or PyMuPDF words with rectangles.
    - Normalize as in section 2, flatten all pages into one token stream keeping (page, bbox, item ref) on each token, and diff the streams (difflib or a histogram/patience-style diff).
    - Page shifts are absorbed because alignment is document-wide.
    - Project the changes back to rectangles in both PDFs (old: deletions; new: insertions) to drive highlights in pdf.js.
  - **Visual tier (optional):** render matched page pairs at a fixed DPI and pixel-diff them to catch figure, stamp and signature changes that carry no text (DiffPDF Appearance analog). Choose the pairs from the text alignment, not page numbers.
- **Page alignment fallback when pages have little text:** compute a per-page signature (MinHash of words, or a perceptual hash of the rendering) and run sequence alignment over the pages, allowing insertions and deletions. This automates what DiffPDF needs manual ranges for.
- **Word (.docx) sources:** text-level comparison can use the converter's structure directly. Page and bbox provenance needs a rendered PDF (e.g., a headless office conversion), so keep a "rendition" PDF per DOCX version for visual review.
- Use change density per section to rank the human review queue (most-changed sections first). Show "only furniture changed" (dates in footers, page numbers) as a low-priority category.

### Gaps
- No maintained pdf.js-based text-diff library was found. A renderer-side diff would be custom code; doing it in the Python worker is better supported.
- Draftable's structured change list (JSON of individual changes) was not confirmed in the public docs I read.
- Licenses not verified in this pass: diff-pdf, the DiffPDF open-source edition, and especially PyMuPDF (believed to be AGPL with a commercial option). Verify before bundling in a desktop app.
- No benchmark of text-diff accuracy on reflowed or re-paginated PDFs was found.

---

## 4. Content-addressable storage and fingerprinting (SHA-256, per-section hashes, simhash/minhash, near-duplicate names)

### Takeaway
Use a hash hierarchy:
- **SHA-256 of raw bytes:** content-addressed storage and exact-duplicate detection.
- **Hashes of normalized text:** "same content, re-saved file".
- **Per-block hashes:** which sections changed.
- **MinHash/LSH signatures:** near-duplicates, "is this upload a new version of document X?", and moved-and-edited sections.

File names should never be identity. Fuzzy name matching (RapidFuzz) is only a weak signal, and its set-based scorers produce false positives.

### Cited Findings
- **Git's object model as reference:**
  - Git is a content-addressable filesystem.
  - After the 2017 SHAttered collision it chose SHA-256 (in 2018) as the successor to SHA-1.
  - A SHA-256 object name is computed over the object's type, length, a NUL byte and the content, and is 64 hex digits long.
  - Source: [Git hash-function-transition](https://git-scm.com/docs/hash-function-transition)
- **Unstructured element IDs:**
  - By default `element_id` is a SHA-256 hash of the element's text, its position on the page, the page number and the file name, "to ensure that the ID is deterministic and unique at the file level".
  - `unique_element_ids=True` switches to UUIDs, recommended when IDs serve as database primary keys.
  - Some connectors use UUIDv4. A row-level `id` is a UUIDv5 derived from namespace, element ID and record ID.
  - Sources: [Unstructured document elements](https://docs.unstructured.io/open-source/concepts/document-elements); [record element id](https://docs.unstructured.io/api-reference/record-element-id)
- **LangChain indexing API (incremental sync pattern):**
  - Hashes each document and stores the hash, write time and source id in a RecordManager, so unchanged content is skipped.
  - Incremental cleanup deletes outdated documents for the source ids seen during the run. A modified document becomes "add new + delete old".
  - The hash function is configurable: sha1 by default; sha256, sha512 and blake2b were added in langchain-core 0.3.66.
  - Sources: [LangChain indexing how-to](https://python.langchain.com/docs/how_to/indexing); [indexing API reference](https://reference.langchain.com/python/langchain-core/indexing/api/index)
- **MinHash vs SimHash:**
  - Shrivastava & Li argue MinHash "virtually always outperforms" SimHash on binary (set-like) data, such as shingled text. — [In Defense of MinHash over SimHash](https://arxiv.org/pdf/1407.4416)
  - The text-dedup README reports an Adjusted Rand Index of 0.742 for MinHash vs 0.612 for SimHash on NEWS-COPY. This is self-reported, not peer-reviewed. — [text-dedup](https://github.com/ChenghaoMou/text-dedup)
  - The typical datasketch pattern: build a `MinHashLSH` index with a similarity threshold and permutation count, then query it with MinHash signatures. — [Practical near-dup detection with datasketch](https://yorko.github.io/2023/practical-near-dup-detection)
- **Winnowing** (Schleimer, Wilkerson, Aiken; SIGMOD 2003):
  - A local document-fingerprinting algorithm (the basis of MOSS) that selects hashes of k-grams.
  - Density is about 2/(w+1), against a proven lower bound of about 1.5/(w+1) for local algorithms.
  - It is guaranteed to detect matches above a minimum length.
  - Source: [paper PDF](https://www.cs.princeton.edu/courses/archive/spring05/cos598E/bib/p76-schleimer.pdf)
  - The author's page says the related patent only covers comparing a query document against web content. — [author page](https://sschleimer.warwick.ac.uk/Maths/winnowing.html)
- **RapidFuzz:**
  - `token_set_ratio` returns 100 when one string's tokens are a subset of the other's. For example, "report" vs "report final v2" scores 100, so it can create false duplicates.
  - `process.cdist` computes all-pairs scores with a `scorer`, `processor`, `score_cutoff` and multi-threaded `workers`.
  - Sources: [RapidFuzz README](https://github.com/rapidfuzz/RapidFuzz); [process docs](https://rapidfuzz.github.io/RapidFuzz/Usage/process.html)

### Inferences
- **Storage layout:** an immutable blob store addressed by SHA-256 (e.g., `blobs/sha256/ab/cd/<hash>`) for source bytes, pristine conversions (Markdown + JSON) and renditions. Dedup is automatic and integrity is checkable. A metadata DB (SQLite) maps document → versions → blobs.
- **Fingerprint levels per version:**
  1. `bytes_sha256`.
  2. `text_sha256` of the normalized full text: catches re-saved or re-exported files whose bytes differ but whose content does not.
  3. A per-block `block_sha256` of normalized block text: the change set between versions.
  4. A per-block MinHash, e.g., 128 permutations over 5-word shingles: matches moved or edited blocks and drives section alignment.
  5. A document-level MinHash/LSH index: on upload, query for candidate "same document, new version".
- **Upload triage to fix the "similar file names" confusion:**
  - An exact `bytes_sha256` match is a duplicate.
  - High content Jaccard with an existing document means "probably a new version of X". Ask the user to confirm and to set the document/effective date.
  - Low Jaccard but a similar name means "possibly related", and needs an explicit choice.
  - Names are normalized before matching: strip extensions, dates, version tokens such as "v2", "final" or "rev", and separators. Pair RapidFuzz `ratio`/`token_sort_ratio` with a stricter check, because `token_set_ratio` over-matches subsets.
- **IDs:** content hashes detect change; they are not stable identity. A position-dependent hash such as Unstructured's default changes when pages shift. Give curated blocks a stable anchor ID assigned at first curation and carried forward via alignment (section 2), and store their content hash separately.
- **Implementation split:** datasketch and RapidFuzz in the Python worker. Node's `crypto.createHash('sha256')` for byte hashes in Electron main, streaming large files.

### Gaps
- No JS/TS MinHash/SimHash library was evaluated. Doing this in the Python worker avoids the need.
- No published guidance was found on Jaccard thresholds for "new version vs new document" in policy or regulatory document sets. These must be tuned on the team's corpus.

---

## 5. Provenance / source maps: Docling provenance, pdf.js jump-to-source, W3C PROV, OKF v0.2 fields

### Takeaway
Docling (and LlamaParse/LiteParse) already emit per-item provenance (page number, bounding box with explicit coordinate origin, character span). pdf.js exposes what "jump to source" needs: `scrollPageIntoView` with XYZ/FitR destinations, coordinate conversion, and page and scroll events. The missing piece is a source map that links curated Markdown blocks to source items, kept across edits and versions. SyncTeX (TeX↔PDF forward and inverse search) is the conceptual model. W3C PROV gives the vocabulary for versions and derivations. OKF v0.2 adds concept-level `sources` (with markdown footnote citations), `generated`/`verified`, `stale_after` and `status`, but no page-level anchors and no supersession or effective-date fields.

### Cited Findings
**Docling and similar converters**
- DoclingDocument holds `texts`, `tables`, `pictures` and `key_value_items`. A `body` tree gives the reading order, and a `furniture` tree holds headers and footers. Items reference each other with JSON pointers such as `#/texts/1`. It stores provenance and layout bounding boxes "if available". — [Docling concepts](https://docling-project.github.io/docling/concepts/docling_document/)
- `ProvenanceItem` has `page_no`, `bbox` and `charspan`. `BoundingBox` has `l`, `t`, `r`, `b`, `coord_origin` (`CoordOrigin.TOPLEFT` / `BOTTOMLEFT`) and `to_top_left_origin()`. — [Docling API reference](https://docling-project.github.io/docling/reference/docling_document/)
- There is no direct method for a whole table's bounding box; you combine the cell boxes yourself. — [Docling discussion #2368](https://github.com/docling-project/docling/discussions/2368)
- docling-graph uses its own provenance ledger with pixel, top-left-origin boxes, which differ from DoclingDocument's native bbox. — [docling-graph provenance](https://docling-project.github.io/docling-graph/fundamentals/graph-management/provenance/)
- Docling's web components render each document item as a bounding box over the page image. — [@docling/docling-components README](https://unpkg.com/@docling/docling-components@0.0.5/README.md)
- LlamaParse:
  - Returns an `items` tree per page: typed elements (heading, text, table, image, header), each with its markdown and a bbox.
  - The docs explain scaling from PDF points to pixels and handling rotation.
  - `metadata.pages[].printed_page_number` gives the page number as printed, for citations.
  - Granular word, line and cell boxes let a product "jump to the exact source page and highlight".
  - Sources: [LlamaParse layout & bounding boxes](https://developers.llamaindex.ai/llamaparse/parse/features/layout-and-bounding-boxes/); [granular bbox announcement](https://llamaindex.ai/blog/announcing-granular-bounding-boxes-in-llamaparse)
  - The open-source LiteParse documents the same "visual citations" pattern. — [LiteParse visual citations](https://developers.llamaindex.ai/liteparse/guides/visual-citations/)

**pdf.js and highlight libraries**
- `PDFViewer.scrollPageIntoView({pageNumber, destArray, allowNegativeOffset, ignoreDestinationZoom, center})`:
  - Supported destinations: `XYZ` (x, y, zoom; a null y means top of page), `Fit`/`FitB`, `FitH`/`FitBH`, `FitV`/`FitBV`, and `FitR` (fit a rectangle).
  - It converts PDF to viewport coordinates with `viewport.convertToViewportPoint`.
  - The viewer dispatches `pagechanging`, `updateviewarea`, `scalechanging`, `rotationchanging`, `scrollmodechanged` and `spreadmodechanged`.
  - Source: [pdf.js web/pdf_viewer.js](https://raw.githubusercontent.com/mozilla/pdf.js/master/web/pdf_viewer.js)
- `viewport.convertToViewportRectangle` maps PDF-space rectangles to screen space for overlay highlights. — [Nutrient: pdf.js coordinate systems](https://www.nutrient.io/blog/pdfjs-coordinate-systems-pdf-to-screen/)
  - `PDFLinkService.goToDestination` with an XYZ destination gives precise scrolling. — [Nutrient: pdf.js navigation](https://www.nutrient.io/blog/pdfjs-navigation-zoom-rotation/)
- react-pdf-highlighter-extended keeps highlight data "independent of the viewport" so it can be saved, and provides helpers such as `viewportToScaled`. — [react-pdf-highlighter-extended](https://github.com/DanielArnould/react-pdf-highlighter-extended)

**SyncTeX analogy**
- Forward search maps a source file and line to a PDF position. Inverse search maps a PDF location to a file and line. Both use `.synctex(.gz)` files written by TeX engines run with `-synctex=1`. — [SyncTeX parser docs](https://zerodep.readthedocs.io/en/latest/modules/synctex/)
- Standard reference: Laurens, TUGboat 2008. — [Direct and reverse synchronization with SyncTeX](https://tug.org/tugboat/tb29-3/tb93laurens.pdf)

**W3C PROV**
- `prov:wasRevisionOf` is a strict sub-relation of `prov:wasDerivedFrom`, used when the newer entity "contains substantial content" from the original (e.g., editions of a book).
- `prov:specializationOf` links a more specific entity to a more general one (a dated front page vs the home page).
- `prov:alternateOf` links entities presenting aspects of the same thing.
- The PROV-O example models post versions as alternates of each other, each a `specializationOf` the post's permalink.
- Source: [PROV-O expanded terms](https://dvcs.w3.org/hg/prov/raw-file/tip/ontology/prov-o-html-sections/description-expanded-terms.inc.html)
- W3C also published a note mapping Dublin Core terms to PROV. — [PROV-DC note (2013)](https://www.w3.org/TR/2013/NOTE-prov-dc-20130430/)

**OKF v0.2 (only the provenance/freshness/lifecycle parts)**
- **`sources`:**
  - Entries carry `id`, `resource`, `title`, `author`, `usage_count` and `last_modified`.
  - A `resource` can be an external doc, a bundle-relative path, or a scope descriptor.
  - Body citations use Markdown footnotes keyed to the source id (`[^warehouse-schema]`), replacing the v0.1 `# Citations` list.
  - OKF deliberately records signals, not a credibility score.
- **`generated: {by, at}`:** how and when the content was produced; supersedes v0.1 `timestamp`.
- **`verified: [{by, at}]`:** independent confirmations. They derive an advisory trust tier: no `verified` means unverified, machine actors only means machine-confirmed, any `human:<id>` means human-reviewed.
- **`stale_after`:** an absolute ISO 8601 date, not a relative TTL. After it, consumers should warn or refuse.
- **`status`:** `draft → stable → deprecated`; absent means stable. Deprecated definitions are kept for historical reproducibility but not surfaced to new work.
- All of these fields are opt-in and backward compatible, and `type` remains the only required field.
- Release dated July 24, 2026 on the blog.
- Source: [Google Cloud blog: OKF v0.2 adds trust signals](https://cloud.google.com/blog/products/data-analytics/okf-v0-2-adds-trust-signals)
- The `okf/` folder in knowledge-catalog is a frozen snapshot; the canonical spec "now lives in the open-knowledge-format repository". The latest version named is v0.2. Frontmatter fields named: `type`, `resource`, `tags`, `sources`, `stale_after`, `status`, `generated`, `verified`. No `supersedes`, `replaced_by`, version or effective-date fields appear. — [knowledge-catalog/okf](https://github.com/GoogleCloudPlatform/knowledge-catalog/tree/main/okf)

### Inferences
- **Source-map model (sidecar JSON per curated file, keyed by stable block anchor IDs):** for each Markdown block, store `{anchor_id, content_sha256, provenance: [{doc_id, version_id, item_ref (Docling self_ref, e.g. "#/texts/42"), page_no, bbox normalized to top-left origin in PDF points, charspan}], last_synced_version_id, review_state}`. Anchors can also live inline as invisible HTML comments (`<!-- src:anchor_id -->`) so they survive copy/paste and reordering. A sidecar keeps the Markdown clean for AI consumers.
- **Forward and inverse navigation (SyncTeX model):**
  - Markdown → PDF: cursor in block → anchor → provenance → `scrollPageIntoView({pageNumber, destArray: [ref, {name: 'XYZ'}, x, y, null]})` plus an overlay rectangle from `convertToViewportRectangle`.
  - PDF → Markdown: click → find the provenance bbox containing the point (R-tree or linear scan per page) → scroll the editor to the anchor.
- **Carry provenance across versions** using the block alignment from section 2: matched blocks get their refs re-pointed to the new version's items. Blocks that cannot be re-anchored are flagged "orphaned" for review, the equivalent of gettext obsolete or fuzzy.
- **PROV mapping for the app's internal graph:**
  - Document (work) = entity. Each source version is a `prov:specializationOf` the work, and `v(n+1) prov:wasRevisionOf v(n)`.
  - Each pristine conversion `prov:wasDerivedFrom` a source version, via a conversion activity whose software agent carries the converter name and version.
  - The curated Markdown `prov:wasRevisionOf` its base conversion. Each merge is an activity that used base, ours and theirs.
- **Mapping onto OKF v0.2:**
  - One `sources` entry per source document version:
    - `id`: a stable slug plus the version, e.g., `policy-x@2026-11-03`.
    - `resource`: a bundle-relative path or library URI of that version.
    - `title`.
    - `author`: owner or team.
    - `last_modified`: the document date of that version.
  - Section-level `[^id]` footnotes, with page detail in the footnote text (e.g., "p. 12").
  - `generated` records the converter and merge actor and time.
  - `verified` is cleared, or considered stale, when the underlying source version changes.
  - `stale_after` = last verification + review cadence.
  - `status: deprecated` when the source is superseded or withdrawn.
  - Page/bbox anchors and supersession stay in the app's own metadata, because OKF has no fields for them.

### Gaps
- The exact semantics of Docling's `charspan` (offsets into which string) and its bbox units were not verified from primary source code in this pass.
- No standard "source map" format for Markdown↔PDF (a SyncTeX equivalent) was found; it must be custom.
- OKF has no section- or page-level provenance and no supersession or effective-date fields as of v0.2. The OKF researcher should confirm whether the canonical open-knowledge-format repo added anything after v0.2.
- Secondary write-ups disagree on details: the release date (July 24 vs 25, 2026), and in one case lifecycle values listed as draft/active/deprecated/archived. These differences appeared in search summaries and are not attributed to a specific page here. The official Google Cloud blog (draft/stable/deprecated) is authoritative.

---

## 6. UI building blocks and reference products for PDF ↔ Markdown review

### Takeaway
For the Markdown side:
- **CodeMirror 6 (`@codemirror/merge`):** the most flexible choice. It has a side-by-side MergeView, a unified view with per-chunk accept/reject, collapse-unchanged, chunk navigation, and pluggable diff functions. It is 2-way only, so a 3-way UI must be composed.
- **Monaco's diff editor:** heavier but polished, with moved-code detection, hidden unchanged regions and an auto-inline layout.
- **react-diff-viewer-continued:** fine for read-only diffs.

For the PDF side, pdf.js gives navigation, coordinate conversion and events, but synchronized PDF↔Markdown scrolling must be custom-built. In the products surveyed, usable review comes from bbox overlays on the page image, click-to-highlight in both directions, run history with side-by-side comparison, word-level highlights, collapsing unchanged content, and manual override of page pairing.

### Cited Findings
- **`@codemirror/merge` (6.12.1, changelog dated 2026-03-11):**
  - **MergeView** (two editors `a`/`b`):
    - `orientation`.
    - `revertControls` (`"a-to-b"`/`"b-to-a"`) with `renderRevertControl`.
    - `highlightChanges` and `gutter`.
    - `collapseUnchanged {margin (default 3), minSize (default 4)}`.
    - `diffConfig`; the merge view's `scanLimit` defaults to 500.
  - **`unifiedMergeView`:**
    - `original`.
    - `mergeControls`: accept/reject buttons per chunk.
    - `allowInlineDiffs`.
    - `syntaxHighlightDeletions`.
    - `collapseUnchanged`.
  - **Helpers:**
    - `getChunks`, `goToNextChunk`/`goToPreviousChunk`.
    - `acceptChunk`/`rejectChunk`.
    - `updateOriginalDoc`/`originalDocChangeEffect`, `getOriginalDoc`.
    - `mergeViewSiblings`, `uncollapseUnchanged`.
    - `diff`/`presentableDiff`.
    - `DiffConfig.override` plugs in a custom diff function.
  - Sources: [@codemirror/merge typings](https://cdn.jsdelivr.net/npm/@codemirror/merge@6.12.1/dist/index.d.ts); [changelog](https://cdn.jsdelivr.net/npm/@codemirror/merge@6.12.1/CHANGELOG.md)
  - Community threads show people building their own 3-way merge UIs on CM6, and custom hooks for chunk accept/reject events. — [CM forum: 3-way merge attempt](https://discuss.codemirror.net/t/collapse-unchanged-not-working/8171); [CM forum: chunk approve/reject callback](https://discuss.codemirror.net/t/codemirror-merge-calling-a-function-on-chunk-approval-reject/8636)
  - There is a React wrapper. — [react-codemirror-merge](https://npmjs.com/package/react-codemirror-merge)
- **Monaco diff editor**, per its changelog:
  - 0.38: `diffAlgorithm` values renamed `smart`→`legacy`, `experimental`→`advanced`.
  - 0.42: new diff widget by default; inline mode on small widths (`useInlineViewWhenSpaceIsLimited`).
  - 0.44: old implementation removed; custom diff algorithms now via a service, not options.
  - 0.45: `goToDiff`/`revealFirstDiff`.
  - 0.48: `renderGutterMenu`.
  - 0.56: `advanced-external` and `advanced-wasm` algorithms.
  - 0.57: `DiffEditorViewMode` type exported.
  - Source: [Monaco CHANGELOG (0.57.0)](https://cdn.jsdelivr.net/npm/monaco-editor@0.57.0/CHANGELOG.md)
  - Conflict: a search summary of another changelog copy placed the old-editor removal at 0.53 and the new algorithms at 0.57. The fetched 0.57.0 changelog says 0.44 and 0.56.
- VS Code's diff editor, built on the same component, exposes moved-code detection with arrows, collapsed unchanged regions with breadcrumbs, and automatic inline/side-by-side switching. — [VS Code 1.82 release notes](https://code.visualstudio.com/updates/v1_82)
- **react-diff-viewer-continued:** a maintained continuation of react-diff-viewer. `splitView` defaults to true, word diff is on by default (`disableWordDiff`), and `compareMethod` sets the granularity (chars, words, lines). — [GitHub repo](https://github.com/Kirbo/react-diff-viewer-continued); [README 4.2.2](https://cdn.jsdelivr.net/npm/react-diff-viewer-continued@4.2.2/README.md)
- **Reducto Studio:**
  - The results tab "displays the original document with bounding box overlays alongside the parse output". — [Reducto playground docs](https://docs.reducto.ai/playground)
  - Studio saves every run, lets users iterate on configs, and compares results side by side. — [Launch HN: Reducto Studio](https://hn.svelte.dev/item/44356799)
- **Marker (Datalab):** a public playground is linked from PyPI, and the package ships a local browser UI (`marker_gui`). I found no source confirming a side-by-side PDF↔Markdown view. — [marker-pdf on PyPI](https://pypi.org/project/marker-pdf/)
- **Docling:**
  - Web components overlay item bounding boxes on the page. — [docling-components README](https://unpkg.com/@docling/docling-components@0.0.5/README.md)
  - A tutorial shows `export_to_html(..., split_page_view=True)`, but does not describe its layout. — [Docling + granite-docling tutorial](https://hsiangjenli.github.io/blog/tutorial-docling-ibm-granite-granite-docling-258m.en)
- **LlamaParse:** bboxes are meant for "jump to the exact source page and highlight". The viewer is built by the integrator. — [LlamaParse layout & bounding boxes](https://developers.llamaindex.ai/llamaparse/parse/features/layout-and-bounding-boxes/)
- **Commercial React PDF kit (react-pdf.dev):** documents "highlight with bbox coordinates programmatically" and "jump to the next bbox highlight area" patterns. — [highlight with bbox](https://docs.react-pdf.dev/examples/highlight-with-bbox-coordinates-programmatically); [jump to next bbox](https://docs.react-pdf.dev/examples/jump-to-next-bbox-highlight-area-programmatically/)
- **PDF diff UIs:**
  - DiffPDF shows page pairs side by side with highlights, margin rules marking difference positions, and margin exclusion. — [DiffPDF help](https://sources.debian.org/data/main/d/diffpdf/2.1.3-2/help.html)
  - diff-pdf's viewer lets users shift pages relative to each other and toggle between the left, right and diff views. — [diff-pdf README](https://raw.githubusercontent.com/vslavik/diff-pdf/master/README.md)

### Inferences
- **Review screen layout:**
  - **Left:** PDF via pdf.js `PDFViewer`, with an old/new version toggle or a stacked pair, bbox overlays for the focused block, and change highlights from the text-tier diff (red for deleted, on the old PDF; green for inserted, on the new PDF).
  - **Center:** CM6. Either `unifiedMergeView` with `original` = current curated text and doc = proposed auto-merge (accept/reject each chunk), or `MergeView` side by side for "curated vs incoming".
  - **Right or tab:** rendered Markdown preview.
- **Three-way presentation without a 3-pane widget:**
  - Show the source-side change (old_conv → new_conv) as a read-only diff, which is the "what changed in the source" panel, as in Weblate/gettext `--previous`.
  - Below it, show the curated block with the proposed merge as accept/reject chunks.
  - For conflicts, show the diff3 hunk (base/ours/theirs) and let the user pick or edit.
  - This avoids building a full 3-pane editor, which neither CM6 nor monaco-editor provides out of the box.
- **Sync scrolling:**
  - Drive PDF from editor: on cursor or viewport change in CM6, take the top visible anchor → `scrollPageIntoView` (XYZ/FitR).
  - Drive editor from PDF: listen to `pagechanging`/`updateviewarea`, find the first anchor whose provenance is on that page and scroll CM6.
  - Debounce and use a "leader" flag to avoid feedback loops.
- **CM6 vs Monaco:** CM6 is lighter, modular, has native accept/reject chunks and lets you plug in your own block-aware diff via `diffConfig.override`. Monaco gives move detection and polished collapse, but is heavier and less customizable for Markdown-specific diffs. Monaco remains an option if the team already uses it.
- **Usability checklist distilled from the products:**
  - Bbox overlays on page images.
  - Click-to-highlight in both directions.
  - Next/previous change navigation.
  - Collapse unchanged content.
  - Word-level highlights inside changed blocks.
  - Move indicators.
  - A filter for "furniture-only" changes.
  - Manual override of page pairing (as in DiffPDF ranges and diff-pdf shifting).
  - Run and version history with side-by-side comparison (as in Reducto Studio).
  - Per-block review state badges: unchanged, auto-merged needs review, conflict, orphaned.

### Gaps
- No independent, hands-on UX reviews of the Marker playground, Reducto Studio or LlamaParse UI were found; the evidence is vendor documentation.
- No off-the-shelf component for synchronized PDF↔Markdown scrolling or highlighting was found.
- The standalone `monaco-editor` option names that correspond to VS Code's `showMoves`/`hideUnchangedRegions` were not verified in the Monaco typings.
- react-diff-viewer-continued: sources disagree on the latest version (4.2.2 vs 4.4.0).
- react-pdf (React wrapper of pdf.js) was not examined in detail.

---

## 7. Metadata model for source documents (dates, versions, supersession, owner, review cadence; Dublin Core)

### Takeaway
Separate the document (the "work", stable identity) from its versions (immutable, content-addressed files), and record distinct dates on each version:
- **document date:** issued/created, as printed.
- **effective period:** `dcterms:valid`.
- **approval date:** `dcterms:dateAccepted`.
- **ingestion time:** the app's own record.
- **modified:** `dcterms:modified`.

Add supersession links (`dcterms:replaces`/`isReplacedBy`; PROV `wasRevisionOf`), owner and rights holder, and a review cadence that compiles to OKF's absolute `stale_after`. OKF v0.2 covers trust, freshness and lifecycle at the concept level only, so version and supersession data must live in the app's library metadata.

### Cited Findings
- **DCMI Metadata Terms** (DCMI Recommendation, dated 2020-01-20):
  - **Dates:**
    - `created`: the date the resource was originally produced.
    - `issued`: formally released.
    - `modified`: last altered.
    - `valid`: the date or date range during which the resource remains in force.
    - `dateAccepted`: approved.
    - `available`: accessible.
    - `date`: a generic life-cycle event.
  - **Relations:**
    - `isVersionOf`/`hasVersion`.
    - `replaces`/`isReplacedBy`: supersedes / is superseded by.
    - `source`: derived from.
  - **Other terms:**
    - `identifier`.
    - `conformsTo`.
    - `provenance`: "significant changes in ownership and custody", which is not the same as derivation provenance.
    - `creator`, `publisher`, `rightsHolder`.
  - Source: [DCMI Metadata Terms](https://www.dublincore.org/specifications/dublin-core/dcmi-terms/)
- **W3C PROV** (versions vs the general document): `wasRevisionOf` for successive versions, and `specializationOf` to tie a dated version to the general resource. — [PROV-O expanded terms](https://dvcs.w3.org/hg/prov/raw-file/tip/ontology/prov-o-html-sections/description-expanded-terms.inc.html)
  - A W3C note maps Dublin Core to PROV. — [PROV-DC](https://www.w3.org/TR/2013/NOTE-prov-dc-20130430/)
- **OKF v0.2 time and lifecycle fields:**
  - `sources[].last_modified`, `generated.at`, `verified[].at`.
  - `stale_after` as an absolute date.
  - `status` draft/stable/deprecated, where deprecated content is kept but not surfaced to new work.
  - Source: [Google Cloud blog: OKF v0.2](https://cloud.google.com/blog/products/data-analytics/okf-v0-2-adds-trust-signals)
  - No supersession, version or effective-date fields are in the spec snapshot. — [knowledge-catalog/okf](https://github.com/GoogleCloudPlatform/knowledge-catalog/tree/main/okf)
- Converters separate the printed page label from the physical page index; for example, LlamaParse's `printed_page_number` is for citations. Citations should store both. — [LlamaParse layout & bounding boxes](https://developers.llamaindex.ai/llamaparse/parse/features/layout-and-bounding-boxes/)
- Ingestion bookkeeping in RAG indexing stores a content hash, write time and source id per record. — [LangChain indexing how-to](https://python.langchain.com/docs/how_to/indexing)

### Inferences
- **Suggested schema (SQLite in Electron main):**
  - **`document`** (the work):
    - `doc_id` (UUID) and canonical title.
    - Aliases: the file names seen, kept for search, never for identity.
    - `owner` (team/person, cf. `dcterms:creator`/`rightsHolder`) and `publisher` (issuing body).
    - `doc_type`, tags.
    - `review_cadence` (ISO 8601 duration, e.g., `P6M`).
    - `lifecycle_status` (active/superseded/withdrawn).
    - `current_version_id`.
  - **`document_version`:**
    - `version_id` and `doc_id`.
    - `bytes_sha256` (blob key), `mime`, `original_filename`, `page_count`.
    - `version_label` as printed (e.g., "Rev. 3", "v2.1").
    - `document_date` (`dcterms:issued`/`created`), `effective_from`/`effective_to` (`dcterms:valid`), `approved_at` (`dcterms:dateAccepted`).
    - `ingested_at` and `ingested_by`.
    - `supersedes_version_id` (`dcterms:replaces`; PROV `wasRevisionOf`).
    - `text_sha256`, `doc_minhash`.
    - `notes` (change summary).
  - **`conversion`:**
    - `conversion_id`, `version_id`.
    - `converter` name, version and options hash.
    - `md_blob`, `json_blob`, `created_at`.
    - `is_base_for` (which curated files use it as their merge base).
  - **`curated_artifact`:**
    - Path of the curated Markdown and its sidecar source map.
    - `synced_to_version_id` and `base_conversion_id`.
    - `verified_by`/`verified_at`.
    - `stale_after` (= `verified_at` + `review_cadence`).
    - OKF `status`.
- **Ordering rule:** determine "latest" by effective date (if present), then document date, never by ingestion time. Uploads can arrive out of order, for example an older revision found later. The merge base must always be the version the curated text was last synced to, not "the previous version by date".
- **Supersession effects:**
  - When a new version supersedes the synced one, curated artefacts become "needs sync".
  - When a document is withdrawn or replaced by a different document, set OKF `status: deprecated` on the derived concepts but keep them for historical reproducibility, as OKF intends.
- **UX against the "similar names" problem:** show the canonical title, version label, document date and effective period in every list. Display the uploaded file name only as secondary metadata.

### Gaps
- No standard specifically for "review cadence" was researched. ISO 15489 records management, ISO 82045 document management and schema.org `CreativeWork` (`version`, `datePublished`, `dateModified`, `expires`) were not examined and could inform field names.
- No source was found on how regulated industries map "effective date" vs "issue date" in document control systems. This needs domain input from the team.
