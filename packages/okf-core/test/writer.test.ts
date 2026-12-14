import { describe, expect, it } from 'vitest';
import { memorySource, renderConcept, slugify, splitFrontmatter, stringifyFrontmatter, ulid, uniqueName, validateBundle } from '../src/index.js';

describe('nomes', () => {
  it('gera nomes de arquivo sem acento e únicos ignorando maiúsculas', () => {
    expect(slugify('Arquitetura do Sistema X — versão 3 (FINAL)')).toBe('arquitetura-do-sistema-x-versao-3-final');
    expect(slugify('Ação & Reação: Guia Prático')).toBe('acao-reacao-guia-pratico');
    expect(slugify('***')).toBe('documento');
    expect(slugify('palavra '.repeat(20), 30)).toBe('palavra-palavra-palavra');
    expect(uniqueName('sistema-x', ['Sistema-X', 'sistema-x-2'])).toBe('sistema-x-3');
    expect(uniqueName('novo', ['sistema-x'])).toBe('novo');
  });

  it('gera ids ordenáveis no tempo', () => {
    const a = ulid(1_700_000_000_000, new Uint8Array(10));
    const b = ulid(1_700_000_000_001, new Uint8Array(10).fill(255));
    expect(a).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
    expect(a < b).toBe(true);
    expect(a.slice(0, 10)).toBe('01HF7YAT00');
  });
});

describe('frontmatter', () => {
  it('põe aspas no que o YAML 1.1 leria como data, número ou booleano', () => {
    const yaml = stringifyFrontmatter({
      date: '2026-11-30',
      at: '2026-12-12T10:00:00-03:00',
      version: '3.0',
      yes: 'on',
      empty: '',
      title: 'Arquitetura: visão geral',
      plain: 'texto comum',
      tags: ['a', 'b'],
    }, { flowLists: ['tags'] });
    expect(yaml).toBe(
      'date: "2026-11-30"\nat: "2026-12-12T10:00:00-03:00"\nversion: "3.0"\n"yes": "on"\nempty: ""\ntitle: "Arquitetura: visão geral"\nplain: texto comum\ntags: [a, b]\n',
    );
  });

  it('grava um conceito convertido que passa no validador', async () => {
    const text = renderConcept({
      type: 'Reference',
      title: 'Arquitetura do Sistema X',
      description: 'Visão de arquitetura do Sistema X.',
      tags: ['arquitetura', 'sistema-x'],
      status: 'draft',
      okfbroId: 'doc_01JF8Q2Z7K0000000000000000',
      generated: { by: 'okfbro/0.1.0', at: '2026-12-12T10:00:00-03:00' },
      sources: [
        {
          id: 'sistema-x-pdf',
          resource: '/references/originais/sistema-x.pdf',
          title: 'Arquitetura do Sistema X (PDF original)',
          lastModified: '2026-11-30',
          extensions: { 'x-okfbro-sha256': 'sha256:abc', 'x-okfbro-pages': 3, 'x-okfbro-filename': 'Sistema X v3 FINAL (1).pdf', 'x-okfbro-vazio': '' },
        },
      ],
      body: '# Arquitetura do Sistema X\n\nTexto.',
    });
    expect(text).toBe(`---
type: Reference
title: Arquitetura do Sistema X
description: Visão de arquitetura do Sistema X.
tags: [arquitetura, sistema-x]
status: draft
x-okfbro-id: doc_01JF8Q2Z7K0000000000000000
generated:
  by: okfbro/0.1.0
  at: "2026-12-12T10:00:00-03:00"
sources:
  - id: sistema-x-pdf
    resource: /references/originais/sistema-x.pdf
    title: Arquitetura do Sistema X (PDF original)
    last_modified: "2026-11-30"
    x-okfbro-sha256: sha256:abc
    x-okfbro-pages: 3
    x-okfbro-filename: Sistema X v3 FINAL (1).pdf
---

# Arquitetura do Sistema X

Texto.
`);
    const split = splitFrontmatter(text);
    expect(split.state.kind).toBe('ok');
    const report = await validateBundle(
      memorySource({
        'index.md': '---\nokf_version: "0.3"\n---\n# Vault\n\n* [Arquitetura](arquitetura/index.md) - Arquitetura.\n',
        'arquitetura/index.md': '# Arquitetura\n\n* [Arquitetura do Sistema X](sistema-x.md) - Visão de arquitetura do Sistema X.\n',
        'arquitetura/sistema-x.md': text,
        'references/originais/sistema-x.pdf': '%PDF-1.4',
      }),
      { now: '2026-12-12T00:00:00Z' },
    );
    expect(report.findings.filter((finding) => finding.level !== 'info')).toEqual([]);
  });
});
