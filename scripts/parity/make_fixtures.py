"""Cria os bundles de paridade em packages/okf-core/test/fixtures/parity/.

Cada bundle exercita códigos do validador oficial. Evita construções em que o
OKFBro diverge de propósito (colchetes escapados, títulos dentro de cercas,
arquivos que não são UTF-8, diferenças de maiúsculas).
"""
import pathlib
import shutil
import sys

ROOT = pathlib.Path(sys.argv[1])
FENCE = "`" * 3

BUNDLES = {
    "v03": {
        "index.md": """---
okf_version: "0.3"
title: Torture v0.3
license: Not An SPDX!
---

# Subdirectories

* [sub](sub/index.md) - Sub.
""",
        "log.md": """---
title: nope
---
# Histórico

## 2026-12-01

* **Update**: algo.

## ontem

* x

## 2026-11-01

* y

## 2026-11-15

* z
""",
        "sub/index.md": """---
title: sub index
---
* [A](a.md)
""",
        "sub/a.md": """---
type: Note
title: A
---
Body.
""",
        "sub/log.md": """# Sub

## 2026-01-02

* ok
""",
        "dup.md": """---
type: Note
title: One
title: Two
---
""",
        "nested-dup.md": """---
type: Note
generated:
  by: agent/1
  by: agent/2
---
""",
        "broken.md": """---
type: [unclosed
---
""",
        "unclosed.md": """---
type: Note
""",
        "notmap.md": """---
- a
- b
---
""",
        "scalar.md": """---
just text
---
""",
        "empty-fm.md": """---
---
body
""",
        "readme.md": "# Leia-me\n\nSem frontmatter.\n",
        "notype.md": """---
title: x
---
""",
        "strings.md": """---
type: Note
title: 123
description: true
status: 1
---
""",
        "tags-comma.md": """---
type: Note
tags: "a, b"
---
""",
        "tags-map.md": """---
type: Note
tags: {a: 1}
---
""",
        "tags-ok.md": """---
type: Note
tags: [a, b]
---
""",
        "lifecycle.md": """---
type: Note
status: archived
superseded_by: /missing.md
---
""",
        "deprecated-ok.md": """---
type: Note
status: deprecated
superseded_by: sub/a.md
---
""",
        "generated-bad.md": """---
type: Note
generated: agent
---
""",
        "generated-actor.md": """---
type: Note
generated: {by: "bad actor", at: "2026-01-01"}
---
""",
        "generated-time.md": """---
type: Note
generated: {by: agent/1, at: "not a time"}
---
""",
        "verified.md": """---
type: Note
generated: { by: "agent/1", at: "2026-06-01T00:00:00Z" }
verified:
  - { by: "human:ana", at: "2026-05-01T00:00:00Z" }
  - { by: "human:bia" }
  - { by: "process:x", at: "2026-05-02" }
---
""",
        "verified-single.md": """---
type: Note
generated: { by: "agent/1", at: "2026-06-01T00:00:00Z" }
verified: { by: "team:x", at: "2026-07-01T00:00:00+02:00" }
---
""",
        "sources.md": """---
type: Note
sources:
  - id: s1
    resource: https://example.com/a
  - id: s1
    resource: https://example.com/b
  - title: sem resource
  - id: s3
    resource: /missing.pdf
    author: "bad actor"
    last_modified: "2026/01/01"
    usage_count: 5
  - id: s4
    resource: all queries in project X
    usage_window: { from: "2026-01-01" }
---
Claim.[^s1] Other.[^nope]

Again [^nope].
""",
        "usage-shared.md": """---
type: Note
usage_window: last month
sources:
  - resource: https://example.com/x
    usage_count: 3
---
""",
        "stale.md": """---
type: Note
stale_after: "2020-01-01"
---
""",
        "stale-bad.md": """---
type: Note
stale_after: soon
---
""",
        "stale-fresh.md": """---
type: Note
stale_after: "2099-01-01T00:00:00Z"
---
""",
        "resource.md": """---
type: Note
resource: missing-local.md
---
""",
        "resource-ok.md": """---
type: Note
resource: https://example.com/x
---
""",
        "body.md": f"""---
type: Note
---
Link to [missing](missing.md) and [anchor](#x) and [ext](https://example.com).
Link to [ok](sub/a.md) and [dir](sub/) and [self](body.md#top).

{FENCE}text
[in code](nowhere.md)
{FENCE}

Inline `[code](nowhere2.md)` is fine.

Footnote [^nosrc] here, and a [second broken](../outside.md) link.

| Col | Link |
| --- | --- |
| a | [table link](also-missing.md) |
""",
        "computation.md": """---
type: Attested Computation
parameters:
  - name: a
executor: { resource: /missing-exec.md }
---
No computation here.
""",
        "computation2.md": f"""---
type: Attested Computation
runtime: bigquery
computation: /missing.sql
attester: {{ resource: https://example.com/att }}
---
# Computation

{FENCE}sql
SELECT 1
{FENCE}
""",
        "computation3.md": f"""---
type: Attested Computation
runtime: bigquery
attester: "just a string"
---
## Computation

{FENCE}sql
SELECT 1
{FENCE}

{FENCE}sql
SELECT 2
{FENCE}

## Other

{FENCE}sql
SELECT 3
{FENCE}
""",
        "extkeys.md": """---
type: Note
owner: ana
x-acme-owner: ana
zeta: 1
timestamp: x
---
""",
    },
    "v02": {
        "index.md": """---
okf_version: 0.2
---

# Subdirectories

* [tables](tables/index.md)
""",
        "tables/x.md": """---
type: Table
---
""",
        "metrics/m.md": """---
type: Metric
status: deprecated
resource: tables/x.md
superseded_by: tables/nope.md
sources:
  - resource: tables/x.md
---
See [x](tables/x.md) and [root](/tables/x.md).
""",
    },
    "no-root-index": {
        "a.md": """---
type: Note
---
""",
    },
    "root-no-frontmatter": {
        "index.md": "# Index\n",
        "a.md": """---
type: Note
resource: a.md
---
""",
    },
    "root-no-version": {
        "index.md": """---
title: X
license: LICENSE.txt
---
""",
        "LICENSE.txt": "texto\n",
    },
    "root-unparsable": {
        "index.md": """---
okf_version: "0.3
---
""",
    },
}

if ROOT.exists():
    shutil.rmtree(ROOT)
for name, files in BUNDLES.items():
    for rel, content in files.items():
        path = ROOT / name / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf-8")
print("bundles:", ", ".join(BUNDLES))
