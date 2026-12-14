import { useState, type DragEvent } from 'react';
import type { ConversionSession, SaveResult } from '../../../shared/api';
import { messageOf, useApi } from '../api';
import { Badge, Button, Empty, Icon, ScreenHead, type Tone } from '../components/ui';
import { basename, bytes, day, plural, stem } from '../format';
import { useApp, type QueueItem } from '../state';
import { Review } from './Review';

const STATUS: Record<QueueItem['status'], { label: string; tone: Tone }> = {
  inspecting: { label: 'Lendo', tone: 'muted' },
  ready: { label: 'Na fila', tone: 'ink' },
  converting: { label: 'Convertendo', tone: 'blue' },
  review: { label: 'Em revisão', tone: 'ochre' },
  saved: { label: 'Salvo', tone: 'green' },
  error: { label: 'Erro', tone: 'red' },
};

const ACCEPTED = /\.(pdf|docx)$/i;

export function ImportScreen({ active }: { active: boolean }) {
  const api = useApi();
  const { vault, setVault, queue, setQueue, notify, go } = useApp();
  const [folder, setFolder] = useState('');
  // Conversões já feitas, por arquivo: voltar à fila não joga a revisão fora.
  const [sessions, setSessions] = useState<Record<string, { value: ConversionSession; folder: string }>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [picking, setPicking] = useState(false);

  const update = (path: string, patch: Partial<QueueItem>) =>
    setQueue((items) => items.map((item) => (item.path === path ? { ...item, ...patch } : item)));

  async function add(paths: string[]) {
    const known = new Set(queue.map((item) => item.path));
    const fresh = [...new Set(paths)].filter((path) => !known.has(path));
    const ignored = paths.filter((path) => !ACCEPTED.test(path));
    if (ignored.length > 0) notify('info', `Só PDF e Word (.docx): ${plural(ignored.length, 'arquivo ficou de fora', 'arquivos ficaram de fora')}.`);
    const accepted = fresh.filter((path) => ACCEPTED.test(path));
    if (accepted.length === 0) return;
    setQueue((items) => [...items, ...accepted.map((path) => ({ path, name: basename(path), info: null, status: 'inspecting' as const }))]);
    // Um documento por vez: o worker trabalha em fila de qualquer jeito.
    for (const path of accepted) {
      try {
        const info = await api.inspectDocument(path);
        update(path, { info, status: 'ready' });
      } catch (error) {
        update(path, { status: 'error', error: messageOf(error) });
      }
    }
  }

  async function pick() {
    setPicking(true);
    try {
      await add(await api.chooseDocuments());
    } catch (error) {
      notify('error', messageOf(error));
    } finally {
      setPicking(false);
    }
  }

  async function convert(item: QueueItem) {
    if (sessions[item.path] && item.status === 'review') {
      setOpen(item.path);
      return;
    }
    if (!vault) {
      notify('error', 'Abra um vault antes de converter.');
      go('vault');
      return;
    }
    update(item.path, { status: 'converting', error: undefined });
    try {
      const value = await api.convertDocument({ path: item.path, folder, title: item.info?.title ?? stem(item.name) });
      update(item.path, { status: 'review' });
      setSessions((current) => ({ ...current, [item.path]: { value, folder } }));
      setOpen(item.path);
    } catch (error) {
      const message = messageOf(error);
      update(item.path, message.includes('cancel') ? { status: 'ready' } : { status: 'error', error: message });
    }
  }

  function saved(path: string, result: SaveResult) {
    update(path, { status: 'saved', savedPath: result.conceptPath });
    setVault(result.summary);
    setSessions(({ [path]: _done, ...rest }) => rest);
    setOpen(null);
    notify('ok', `Salvo em ${result.conceptPath}. Índice e log atualizados.`);
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    const paths = [...event.dataTransfer.files].map((file) => api.pathForFile(file)).filter((path): path is string => Boolean(path));
    if (paths.length > 0) void add(paths);
  }

  const session = open ? sessions[open] : undefined;
  if (open && session) {
    return (
      <section className="screen screen-full" hidden={!active}>
        <Review key={session.value.id} session={session.value} folder={session.folder} onSaved={(result) => saved(open, result)} onClose={() => setOpen(null)} />
      </section>
    );
  }

  const next = queue.find((item) => item.status === 'ready');
  const converting = queue.some((item) => item.status === 'converting');
  const done = queue.filter((item) => item.status === 'saved').length;

  return (
    <section className="screen" hidden={!active}>
      <ScreenHead
        eyebrow="Importar"
        title="PDF e Word para OKF"
        subtitle="Quantos documentos quiser: o app converte um por vez, confere o texto com o original e só salva depois da sua revisão."
      >
        {converting ? (
          <Button icon="close" onClick={() => void api.cancelConversion()}>
            Cancelar conversão
          </Button>
        ) : null}
        <Button variant="primary" icon="pen" disabled={!next || converting} onClick={() => next && void convert(next)}>
          Converter o próximo
        </Button>
      </ScreenHead>

      <div className="import-grid">
        <div
          className={`dropzone${dragging ? ' is-over' : ''}`}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <Icon name="import" size={34} />
          <strong>Arraste PDFs e arquivos Word para cá</strong>
          <span>ou</span>
          <Button icon="folder" busy={picking} onClick={() => void pick()}>
            Escolher arquivos
          </Button>
          <small>O original fica guardado com a data do documento; nada sai do computador até você publicar.</small>
        </div>

        <div className="import-target panel">
          <h3>Destino</h3>
          {vault ? (
            <>
              <p className="muted">
                Vault <strong>{vault.label}</strong>
              </p>
              <label className="field">
                <span className="field-label">Pasta para os novos conceitos</span>
                <input list="okfbro-import-folders" value={folder} onChange={(event) => setFolder(event.target.value)} placeholder="raiz do vault" />
                <datalist id="okfbro-import-folders">
                  {vault.folders.filter(Boolean).map((item) => <option key={item} value={item} />)}
                </datalist>
                <span className="field-hint">Dá para trocar na ficha de cada documento.</span>
              </label>
            </>
          ) : (
            <>
              <p className="muted">Nenhum vault aberto.</p>
              <Button icon="vault" onClick={() => go('vault')}>
                Abrir um vault
              </Button>
            </>
          )}
          {queue.length > 0 ? (
            <p className="import-tally">
              {plural(queue.length, 'documento', 'documentos')} na lista · {plural(done, 'salvo', 'salvos')}
            </p>
          ) : null}
        </div>
      </div>

      {queue.length === 0 ? (
        <Empty icon="doc" title="A fila está vazia">
          <p>Os documentos escolhidos aparecem aqui com páginas, data e avisos, antes de converter.</p>
        </Empty>
      ) : (
        <div className="panel">
          <table className="ledger queue">
            <thead>
              <tr>
                <th>Documento</th>
                <th className="num">Páginas</th>
                <th className="num">Data</th>
                <th className="num">Tamanho</th>
                <th>Situação</th>
                <th aria-label="Ações" />
              </tr>
            </thead>
            <tbody>
              {queue.map((item) => {
                const info = item.info;
                const status = STATUS[item.status];
                return (
                  <tr key={item.path}>
                    <td>
                      <span className="row-title">
                        <Badge tone="ink">{info?.kind.toUpperCase() ?? item.name.split('.').pop()?.toUpperCase()}</Badge>
                        {item.name}
                      </span>
                      <span className="row-notes">
                        {info?.duplicateOf ? (
                          <span className="note tone-ochre">
                            <Icon name="alert" size={14} /> Já está no vault: {info.duplicateOf}
                          </span>
                        ) : null}
                        {info && info.pagesWithoutText.length > 0 ? (
                          <span className="note tone-ochre">
                            <Icon name="alert" size={14} />{' '}
                            {info.pages && info.pagesWithoutText.length >= info.pages
                              ? 'Documento todo escaneado: o texto será lido por OCR. Confira na revisão.'
                              : info.pagesWithoutText.length === 1
                                ? `A página ${info.pagesWithoutText[0]} é imagem escaneada: o texto dela será lido por OCR.`
                                : `${plural(info.pagesWithoutText.length, 'página é', 'páginas são')} imagem escaneada (${info.pagesWithoutText.slice(0, 6).join(', ')}${info.pagesWithoutText.length > 6 ? '…' : ''}): o texto delas será lido por OCR.`}
                          </span>
                        ) : null}
                        {item.error ? (
                          <span className="note tone-red">
                            <Icon name="alert" size={14} /> {item.error}
                          </span>
                        ) : null}
                        {item.savedPath ? (
                          <span className="note tone-green">
                            <Icon name="check" size={14} /> {item.savedPath}
                          </span>
                        ) : null}
                      </span>
                    </td>
                    <td className="num">{info?.pages ?? '—'}</td>
                    <td className="num">{day(info?.documentDate)}</td>
                    <td className="num">{info ? bytes(info.bytes) : '—'}</td>
                    <td>
                      <Badge tone={status.tone}>
                        {item.status === 'converting' || item.status === 'inspecting' ? <span className="spinner spinner-tiny" /> : null}
                        {status.label}
                      </Badge>
                    </td>
                    <td className="row-actions">
                      {item.status === 'ready' || item.status === 'error' || item.status === 'review' ? (
                        <Button small variant={item.status === 'review' ? 'primary' : 'secondary'} disabled={converting || !info} onClick={() => void convert(item)}>
                          {item.status === 'review' ? 'Revisar' : item.status === 'error' ? 'Tentar de novo' : 'Converter'}
                        </Button>
                      ) : null}
                      {item.status !== 'converting' ? (
                        <Button
                          small
                          variant="ghost"
                          icon="close"
                          aria-label="Tirar da lista"
                          onClick={() => setQueue((items) => items.filter((entry) => entry.path !== item.path))}
                        />
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
