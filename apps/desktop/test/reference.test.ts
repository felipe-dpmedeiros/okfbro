import type { ConversionResult, OcrReport } from '@okfbro/worker-client';
import { describe, expect, it } from 'vitest';
import { auditRequest, ocrPageNumbers, referenceTexts, unreadPageNumbers } from '../src/main/core/reference';
import { buildPullRequestBody } from '../src/main/core/report';

const OCR: OcrReport = {
  engine: 'rapidocr',
  version: '3.10.1',
  model: 'PP-OCRv6 small, multilíngue (pt)',
  language: 'pt',
  dpi: 200,
  pages: [{ page: 2, lines: 3, confidence: 0.99, text: 'Visão geral\n\nSão Paulo' }],
};

function conversion(overrides: Partial<ConversionResult> = {}): ConversionResult {
  return {
    engine: 'basic',
    markdown: '# Título\n\nVisão geral',
    sourcemap: [],
    figures: [],
    warnings: [],
    removed_lines: ['Rodapé'],
    title: 'Título',
    document_date: null,
    sha256: 'sha256:0',
    pages: 2,
    stats: {},
    ...overrides,
  };
}

describe('referência da auditoria com OCR', () => {
  it('sem OCR, a referência é a própria camada de texto do original', () => {
    expect(referenceTexts(['Capa', 'Corpo'], null)).toEqual(['Capa', 'Corpo']);
  });

  it('a página lida por OCR usa o texto lido; as outras ficam como estão', () => {
    expect(referenceTexts(['Capa', ''], OCR)).toEqual(['Capa', 'Visão geral\n\nSão Paulo']);
  });

  it('lista as páginas lidas por OCR, em ordem', () => {
    expect(ocrPageNumbers(OCR)).toEqual([2]);
    expect(ocrPageNumbers(null)).toEqual([]);
  });

  it('página digitalizada sem leitura vira não lida, uma vez só e em ordem', () => {
    const warnings = [
      { kind: 'ocr_needed', page: 3, message: 'a página 3 é imagem sem texto lido' },
      { kind: 'empty_page', page: 4, message: 'a página 4 está vazia' },
      { kind: 'ocr_needed', page: 3, message: 'repetido' },
      { kind: 'ocr_needed', message: 'sem número de página' },
    ];
    expect(unreadPageNumbers(warnings)).toEqual([3]);
  });

  it('o pedido de auditoria leva as páginas de OCR, as não lidas e as linhas removidas', () => {
    const result = conversion({ ocr: OCR, warnings: [{ kind: 'ocr_needed', page: 3, message: 'x' }] });
    expect(auditRequest(['Capa', 'Visão geral'], result)).toEqual({
      pages: ['Capa', 'Visão geral'],
      markdown: '# Título\n\nVisão geral',
      ignore_lines: ['Rodapé'],
      ocr_pages: [2],
      unread_pages: [3],
    });
  });

  it('a reauditoria usa o Markdown editado e mantém as mesmas páginas de referência', () => {
    const result = conversion({ ocr: OCR });
    expect(auditRequest(['Capa', 'Visão geral'], result, 'Texto editado').markdown).toBe('Texto editado');
    expect(auditRequest(['Capa', 'Visão geral'], result, 'Texto editado').ocr_pages).toEqual([2]);
  });

  it('o corpo do PR diz conferir, e não revisar, para uma fonte lida por OCR', () => {
    const body = buildPullRequestBody({
      description: '',
      changes: { added: [], modified: [], deleted: [] },
      sources: [
        { concept: 'arquitetura/digitalizado.md', filename: 'Digitalizado.pdf', documentDate: '2026-11-30', sha256: 'sha256:abcdef1234567890', verdict: 'conferir', coverage: 1 },
      ],
      validation: { errors: 0, warnings: 0 },
      appVersion: '0.1.0',
    });
    expect(body).toContain('| conferir (100.0% do texto) |');
    expect(body).not.toContain('revisar (100.0%');
  });
});
