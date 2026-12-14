import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type RefObject } from 'react';
import type { AuditReport, ConversionSession, SaveResult } from '../../../shared/api';
import { messageOf, useApi } from '../api';
import { Badge, Button, Field, Icon, Meter, Stamp, Tabs, type Tone } from '../components/ui';
import { day, percent, plural } from '../format';
import { useApp } from '../state';

/** Altura de uma linha do editor, igual à do CSS (`--editor-line`). */
const LINE = 21;

function lineAt(text: string, offset: number): number {
  let line = 1;
  for (let index = 0; index < offset && index < text.length; index++) if (text.charCodeAt(index) === 10) line++;
  return line;
}

function selectLines(area: HTMLTextAreaElement, first: number, last: number): void {
  const lines = area.value.split('\n');
  let from = 0;
  for (let index = 0; index < first - 1 && index < lines.length; index++) from += (lines[index]?.length ?? 0) + 1;
  let to = from;
  for (let index = first - 1; index < last && index < lines.length; index++) to += (lines[index]?.length ?? 0) + 1;
  area.focus();
  area.setSelectionRange(from, Math.max(from, to - 1));
  area.scrollTop = Math.max(0, (first - 5) * LINE);
}

function coverageTone(value: number, tokens: number): Tone {
  if (tokens === 0) return 'muted';
  if (value >= 0.97) return 'green';
  if (value >= 0.85) return 'ochre';
  return 'red';
}

function PageView({ sessionId, page, pages, onPage, enabled }: { sessionId: string; page: number; pages: number; onPage(page: number): void; enabled: boolean }) {
  const api = useApi();
  const cache = useRef(new Map<number, string>());
  const [image, setImage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const cached = cache.current.get(page);
    setError(null);
    if (cached) {
      setImage(cached);
      return;
    }
    setImage(null);
    api.renderPage(sessionId, page).then(
      (url) => {
        cache.current.set(page, url);
        if (live) setImage(url);
      },
      (caught) => live && setError(messageOf(caught)),
    );
    return () => {
      live = false;
    };
  }, [api, sessionId, page, enabled]);

  if (!enabled) {
    return (
      <div className="page-view is-empty">
        <Icon name="doc" size={28} />
        <p>A imagem da página existe só para PDF. Para Word, a conferência ao lado compara o texto do arquivo com o Markdown.</p>
      </div>
    );
  }

  return (
    <div className="page-view">
      <div className="page-tools">
        <Button small variant="ghost" icon="left" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Página anterior" />
        <span className="page-number">
          Página <strong>{page}</strong> de {pages}
        </span>
        <Button small variant="ghost" icon="right" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Próxima página" />
        <span className="page-tools-gap" />
        <Button small variant="ghost" icon="minus" disabled={zoom <= 0.6} onClick={() => setZoom((value) => Math.max(0.6, value - 0.2))} aria-label="Diminuir" />
        <span className="page-zoom">{Math.round(zoom * 100)}%</span>
        <Button small variant="ghost" icon="plus" disabled={zoom >= 2.2} onClick={() => setZoom((value) => Math.min(2.2, value + 0.2))} aria-label="Aumentar" />
      </div>
      <div className="page-scroll">
        {error ? <p className="error-text pad">{error}</p> : null}
        {image ? (
          <img className="page-image" src={image} alt={`Página ${page} do original`} style={{ width: `${zoom * 100}%` }} />
        ) : error ? null : (
          <div className="page-placeholder" style={{ width: `${zoom * 100}%` }}>
            <span className="spinner" />
          </div>
        )}
      </div>
    </div>
  );
}

function Editor({
  value,
  onChange,
  flagged,
  caretLine,
  onCaret,
  area,
}: {
  value: string;
  onChange(value: string): void;
  flagged: Set<number>;
  caretLine: number;
  onCaret(line: number): void;
  area: RefObject<HTMLTextAreaElement | null>;
}) {
  const box = useRef<HTMLDivElement>(null);
  const count = useMemo(() => value.split('\n').length, [value]);
  const numbers = useMemo(() => Array.from({ length: count }, (_, index) => index + 1).join('\n'), [count]);
  const report = (target: HTMLTextAreaElement) => onCaret(lineAt(target.value, target.selectionStart));
  const at = (line: number) => ({ '--line': line - 1 }) as CSSProperties;

  return (
    <div className="editor" ref={box}>
      {/* Números e marcas ficam atrás do texto e rolam junto com ele (variável --scroll). */}
      <div className="editor-marks" aria-hidden="true">
        <div className="editor-caret" style={at(caretLine)} />
        {[...flagged].map((line) => (
          <div key={line} className="editor-flag" style={at(line)} />
        ))}
      </div>
      <div className="editor-gutter" aria-hidden="true">
        <pre>{numbers}</pre>
      </div>
      <textarea
        ref={area}
        className="editor-area"
        wrap="off"
        spellCheck={false}
        value={value}
        aria-label="Markdown do conceito"
        onChange={(event) => {
          onChange(event.target.value);
          report(event.target);
        }}
        onScroll={(event) => box.current?.style.setProperty('--scroll', `${event.currentTarget.scrollTop}px`)}
        onSelect={(event) => report(event.currentTarget)}
        onKeyDown={(event: KeyboardEvent<HTMLTextAreaElement>) => {
          // Tab insere dois espaços (lista aninhada), em vez de sair do editor.
          if (event.key !== 'Tab' || event.shiftKey) return;
          event.preventDefault();
          const target = event.currentTarget;
          const start = target.selectionStart;
          const next = `${target.value.slice(0, start)}  ${target.value.slice(target.selectionEnd)}`;
          onChange(next);
          requestAnimationFrame(() => target.setSelectionRange(start + 2, start + 2));
        }}
      />
    </div>
  );
}

function AuditPanel({
  audit,
  stale,
  auditing,
  session,
  onAudit,
  onPage,
  onLines,
}: {
  audit: AuditReport;
  stale: boolean;
  auditing: boolean;
  session: ConversionSession;
  onAudit(): void;
  onPage(page: number): void;
  onLines(first: number, last: number): void;
}) {
  const ok = audit.verdict === 'ok';
  const read = audit.verdict === 'conferir';
  const warnings = session.result.warnings;
  return (
    <div className="audit">
      <div className={`verdict${stale ? ' is-stale' : ''}`}>
        <Stamp key={`${audit.verdict}-${audit.coverage}`} tone={ok ? 'green' : read ? 'ochre' : 'red'} faded={stale}>
          {ok ? 'Confere' : read ? 'Conferir' : 'Revisar'}
        </Stamp>
        <dl className="verdict-figures">
          <div>
            <dt>Do original no Markdown</dt>
            <dd>{percent(audit.coverage)}</dd>
            <Meter value={audit.coverage} tone={audit.coverage >= audit.thresholds.coverage ? 'green' : 'red'} />
          </div>
          <div>
            <dt>Texto sem origem</dt>
            <dd>{percent(audit.invented_ratio)}</dd>
            <Meter value={Math.min(1, audit.invented_ratio * 10)} tone={audit.invented_ratio <= audit.thresholds.invented ? 'green' : 'red'} />
          </div>
        </dl>
        <p className="verdict-note">
          {stale
            ? 'O Markdown mudou depois desta conferência.'
            : ok
              ? 'Dentro da margem: o texto do original está no Markdown e não há texto sem origem.'
              : read
                ? `Páginas lidas por OCR (${(audit.ocr_pages ?? []).join(', ')}): o original é só imagem; confira o texto com a página ao lado.`
                : audit.reason ?? 'Confira os pontos abaixo antes de salvar.'}
        </p>
        <Button small variant={stale ? 'primary' : 'secondary'} icon="refresh" busy={auditing} onClick={onAudit}>
          Conferir de novo
        </Button>
      </div>

      {audit.pages.length > 1 ? (
        <section className="audit-section">
          <h3>Página por página</h3>
          <div className="page-bars">
            {audit.pages.map((item) => (
              <button
                key={item.page}
                type="button"
                className={`page-bar tone-${coverageTone(item.coverage, item.tokens)}`}
                title={item.tokens === 0 ? `Página ${item.page}: sem texto` : `Página ${item.page}: ${percent(item.coverage)}`}
                onClick={() => onPage(item.page)}
              >
                <span style={{ height: `${item.tokens === 0 ? 12 : Math.max(8, item.coverage * 100)}%` }} />
                <em>{item.page}</em>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {audit.missing_spans.length > 0 ? (
        <section className="audit-section">
          <h3>
            Faltou no Markdown <Badge tone="red">{audit.missing_spans.length}</Badge>
          </h3>
          <ul className="spans">
            {audit.missing_spans.map((span, index) => (
              <li key={index}>
                <button type="button" onClick={() => onPage(span.page)}>
                  <span className="span-where">pág. {span.page}</span>
                  <span className="span-text">{span.text.length > 220 ? `${span.text.slice(0, 220)}…` : span.text}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {audit.invented_spans.length > 0 ? (
        <section className="audit-section">
          <h3>
            Sem origem no documento <Badge tone="red">{audit.invented_spans.length}</Badge>
          </h3>
          <ul className="spans">
            {audit.invented_spans.map((span, index) => (
              <li key={index}>
                <button type="button" onClick={() => onLines(span.line, span.end_line)}>
                  <span className="span-where">linha {span.line}</span>
                  <span className="span-text">{span.text.length > 220 ? `${span.text.slice(0, 220)}…` : span.text}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {audit.invented_numbers.length + audit.missing_numbers.length > 0 ? (
        <section className="audit-section">
          <h3>Números</h3>
          {audit.invented_numbers.length > 0 ? (
            <p className="numbers">
              <span className="numbers-label">Não estão no original:</span>
              {audit.invented_numbers.map((number) => (
                <Badge key={number} tone="red">
                  {number}
                </Badge>
              ))}
            </p>
          ) : null}
          {audit.missing_numbers.length > 0 ? (
            <p className="numbers">
              <span className="numbers-label">Sumiram do Markdown:</span>
              {audit.missing_numbers.map((number) => (
                <Badge key={number} tone="ochre">
                  {number}
                </Badge>
              ))}
            </p>
          ) : null}
        </section>
      ) : null}

      {warnings.length > 0 || session.result.removed_lines.length > 0 ? (
        <section className="audit-section">
          <h3>Avisos da conversão</h3>
          <ul className="warnings">
            {warnings.map((warning, index) => (
              <li key={index}>
                <Icon name="alert" size={15} />
                <span>
                  {warning.message}{' '}
                  {warning.page ? (
                    <button type="button" className="link" onClick={() => onPage(warning.page ?? 1)}>
                      ver pág. {warning.page}
                    </button>
                  ) : null}
                </span>
              </li>
            ))}
            {session.result.removed_lines.length > 0 ? (
              <li>
                <Icon name="info" size={15} />
                <details>
                  <summary>{plural(session.result.removed_lines.length, 'linha de cabeçalho ou rodapé tirada', 'linhas de cabeçalho ou rodapé tiradas')}</summary>
                  <ul className="removed">
                    {session.result.removed_lines.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </details>
              </li>
            ) : null}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

interface Card {
  title: string;
  folder: string;
  type: string;
  description: string;
  tags: string;
  documentDate: string;
  storeSource: boolean;
}

export function Review({ session, folder, onSaved, onClose }: { session: ConversionSession; folder: string; onSaved(result: SaveResult): void; onClose(): void }) {
  const api = useApi();
  const { vault, settings, attempt } = useApp();
  const area = useRef<HTMLTextAreaElement>(null);
  const [markdown, setMarkdown] = useState(session.result.markdown);
  const [audit, setAudit] = useState(session.audit);
  const [audited, setAudited] = useState(session.result.markdown);
  const [auditing, setAuditing] = useState(false);
  const [tab, setTab] = useState<'audit' | 'card'>('audit');
  const [page, setPage] = useState(1);
  const [follow, setFollow] = useState(true);
  const [caretLine, setCaretLine] = useState(1);
  const [saving, setSaving] = useState(false);
  const [card, setCard] = useState<Card>({
    title: session.result.title || session.info.title || session.slug,
    folder,
    type: settings.defaultType || 'Reference',
    description: '',
    tags: '',
    documentDate: session.info.documentDate ?? '',
    storeSource: Boolean(settings.sourcesDir),
  });

  const isPdf = session.info.kind === 'pdf';
  const pages = session.info.pages ?? 1;
  const stale = markdown !== audited;
  const pendingFigures = useMemo(() => markdown.split('\n').filter((line) => line.startsWith('>') && line.includes('PENDENTE')).length, [markdown]);
  const flagged = useMemo(() => {
    const lines = new Set<number>();
    if (!stale) for (const span of audit.invented_spans) for (let line = span.line; line <= span.end_line; line++) lines.add(line);
    return lines;
  }, [audit, stale]);
  const problems = [
    !card.title.trim() ? 'Falta o título.' : null,
    !card.type.trim() ? 'Falta o tipo.' : null,
    !card.description.trim() ? 'Falta a descrição: ela aparece no índice e ajuda a IA a achar o documento.' : null,
  ].filter((item): item is string => item !== null);

  useEffect(() => {
    if (!follow || !isPdf) return;
    const entry = session.result.sourcemap.find((item) => item.lines[0] <= caretLine && caretLine <= item.lines[1]);
    const target = entry?.pages[0];
    if (target && target !== page) setPage(target);
    // Só a linha do cursor manda aqui; a página pode mudar à mão sem voltar.
  }, [caretLine, follow, isPdf, session.result.sourcemap]);

  async function reaudit() {
    setAuditing(true);
    const text = markdown;
    const report = await attempt(() => api.auditMarkdown(session.id, text));
    setAuditing(false);
    if (report) {
      setAudit(report);
      setAudited(text);
    }
  }

  async function save() {
    if (problems.length > 0) {
      setTab('card');
      return;
    }
    if (pendingFigures > 0 && !window.confirm(`${plural(pendingFigures, 'figura ainda está', 'figuras ainda estão')} sem descrição. Salvar assim mesmo?`)) return;
    setSaving(true);
    const result = await attempt(() =>
      api.saveDocument({
        sessionId: session.id,
        folder: card.folder,
        type: card.type.trim(),
        title: card.title.trim(),
        description: card.description.trim(),
        tags: card.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
        documentDate: card.documentDate || null,
        markdown,
        storeSource: card.storeSource,
      }),
    );
    setSaving(false);
    if (result) onSaved(result);
  }

  const set = <K extends keyof Card>(key: K, value: Card[K]) => setCard((current) => ({ ...current, [key]: value }));

  return (
    <div className="review">
      <header className="review-head">
        <Button variant="ghost" icon="left" onClick={onClose}>
          Fila
        </Button>
        <div className="review-title">
          <span className="eyebrow">Revisão · {session.info.kind.toUpperCase()}</span>
          <h1>{session.info.name}</h1>
          <span className="review-meta">
            {session.info.pages ? `${plural(session.info.pages, 'página', 'páginas')} · ` : ''}documento de {day(card.documentDate || null)} · conversor{' '}
            {session.result.engine}
          </span>
        </div>
        <div className="review-actions">
          {pendingFigures > 0 ? (
            <Badge tone="ochre" title="Descreva as figuras no Markdown: a IA não vê a imagem">
              {plural(pendingFigures, 'figura sem descrição', 'figuras sem descrição')}
            </Badge>
          ) : null}
          <Button variant="primary" icon="check" busy={saving} onClick={() => void save()}>
            Salvar no vault
          </Button>
        </div>
      </header>

      <div className="review-grid">
        <section className="column">
          <div className="column-head">
            <h2>Original</h2>
            {isPdf ? (
              <label className="toggle" title="A página acompanha a linha onde está o cursor no Markdown">
                <input type="checkbox" checked={follow} onChange={(event) => setFollow(event.target.checked)} />
                Acompanhar o cursor
              </label>
            ) : null}
          </div>
          <PageView sessionId={session.id} page={page} pages={pages} onPage={setPage} enabled={isPdf} />
        </section>

        <section className="column">
          <div className="column-head">
            <h2>Markdown</h2>
            <span className="column-note">
              linha {caretLine} · uma frase por linha{stale ? ' · editado' : ''}
            </span>
          </div>
          <Editor value={markdown} onChange={setMarkdown} flagged={flagged} caretLine={caretLine} onCaret={setCaretLine} area={area} />
        </section>

        <section className="column column-side">
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { value: 'audit', label: 'Conferência' },
              { value: 'card', label: <>Ficha{problems.length > 0 ? <span className="tab-dot" aria-label="campos faltando" /> : null}</> },
            ]}
          />
          <div className="side-scroll">
            {tab === 'audit' ? (
              <AuditPanel
                audit={audit}
                stale={stale}
                auditing={auditing}
                session={session}
                onAudit={() => void reaudit()}
                onPage={(target) => {
                  setFollow(false);
                  setPage(target);
                }}
                onLines={(first, last) => {
                  if (area.current) selectLines(area.current, first, last);
                }}
              />
            ) : (
              <div className="card-form">
                <p className="card-intro">A ficha vira o frontmatter do conceito e a linha dele no índice.</p>
                <Field label="Título">
                  <input value={card.title} onChange={(event) => set('title', event.target.value)} />
                </Field>
                <Field label="Descrição" hint="Uma ou duas frases: do que o documento trata e quando usar.">
                  <textarea rows={3} value={card.description} onChange={(event) => set('description', event.target.value)} />
                </Field>
                <Field label="Pasta no vault">
                  <input list="okfbro-folders" value={card.folder} onChange={(event) => set('folder', event.target.value)} placeholder="raiz do vault" />
                  <datalist id="okfbro-folders">
                    {vault?.folders.filter(Boolean).map((item) => <option key={item} value={item} />)}
                  </datalist>
                </Field>
                <div className="field-row">
                  <Field label="Tipo">
                    <input list="okfbro-types" value={card.type} onChange={(event) => set('type', event.target.value)} />
                    <datalist id="okfbro-types">
                      {vault?.types.map((item) => <option key={item} value={item} />)}
                    </datalist>
                  </Field>
                  <Field label="Data do documento">
                    <input type="date" value={card.documentDate} onChange={(event) => set('documentDate', event.target.value)} />
                  </Field>
                </div>
                <Field label="Tags" hint="Separe por vírgula.">
                  <input value={card.tags} onChange={(event) => set('tags', event.target.value)} placeholder="arquitetura, sistema-x" />
                </Field>
                <label className="check">
                  <input type="checkbox" checked={card.storeSource} disabled={!settings.sourcesDir} onChange={(event) => set('storeSource', event.target.checked)} />
                  <span>
                    Guardar o arquivo original no vault
                    <em>{settings.sourcesDir ? `em ${settings.sourcesDir}/` : 'defina a pasta dos originais em Ajustes'}</em>
                  </span>
                </label>
                {problems.length > 0 ? (
                  <ul className="card-problems">
                    {problems.map((problem) => (
                      <li key={problem}>{problem}</li>
                    ))}
                  </ul>
                ) : null}
                <dl className="card-facts">
                  <div>
                    <dt>Arquivo</dt>
                    <dd>{session.info.name}</dd>
                  </div>
                  <div>
                    <dt>SHA-256</dt>
                    <dd>
                      <code>{session.info.sha256.replace(/^sha256:/, '').slice(0, 16)}…</code>
                    </dd>
                  </div>
                  <div>
                    <dt>Figuras</dt>
                    <dd>{session.result.figures.length}</dd>
                  </div>
                </dl>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
