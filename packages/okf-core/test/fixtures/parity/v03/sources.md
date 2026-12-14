---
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
