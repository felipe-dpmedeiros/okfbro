import type { CompareParams, ConversionResult, ConversionWarning, OcrReport } from '@okfbro/worker-client';

/**
 * Texto de referência da auditoria, página por página. Numa página digitalizada a
 * referência é o que o OCR leu: a conferência compara o Markdown com a leitura, e o
 * veredito "conferir" manda a pessoa olhar a imagem da página, que é a única
 * referência independente.
 */
export function referenceTexts(layer: readonly string[], ocr: OcrReport | null | undefined): string[] {
  const read = new Map((ocr?.pages ?? []).map((page) => [page.page, page.text] as const));
  return layer.map((text, index) => read.get(index + 1) ?? text);
}

/** Páginas que o OCR leu, em ordem. */
export function ocrPageNumbers(ocr: OcrReport | null | undefined): number[] {
  return (ocr?.pages ?? []).map((page) => page.page);
}

/** Páginas digitalizadas que entraram como figura, sem texto: a conferência não as aprova. */
export function unreadPageNumbers(warnings: readonly ConversionWarning[]): number[] {
  const numbers = warnings
    .filter((warning) => warning.kind === 'ocr_needed' && typeof warning.page === 'number')
    .map((warning) => warning.page as number);
  return [...new Set(numbers)].sort((a, b) => a - b);
}

/** O pedido de auditoria de uma conversão, igual na primeira conferência e nas seguintes. */
export function auditRequest(pages: string[], result: ConversionResult, markdown: string = result.markdown): CompareParams {
  return {
    pages,
    markdown,
    ignore_lines: result.removed_lines,
    ocr_pages: ocrPageNumbers(result.ocr),
    unread_pages: unreadPageNumbers(result.warnings),
  };
}
