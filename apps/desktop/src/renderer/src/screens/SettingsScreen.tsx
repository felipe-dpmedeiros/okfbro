import { useState } from 'react';
import type { AppInfo, DiagnosticsReport, Settings } from '../../../shared/api';
import { useApi } from '../api';
import { Button, Field, Icon, ScreenHead, Stamp } from '../components/ui';
import { useApp } from '../state';

type Editable = Omit<Settings, 'lastVault' | 'repository' | 'vaultPath'>;

export function SettingsScreen({ active, info }: { active: boolean; info: AppInfo | null }) {
  const api = useApi();
  const { settings, setSettings, attempt, notify } = useApp();
  const [form, setForm] = useState<Editable>({
    githubHost: settings.githubHost,
    githubClientId: settings.githubClientId,
    verifierId: settings.verifierId,
    sourcesDir: settings.sourcesDir,
    defaultType: settings.defaultType,
  });
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [report, setReport] = useState<DiagnosticsReport | null>(null);

  const set = <K extends keyof Editable>(key: K, value: Editable[K]) => setForm((current) => ({ ...current, [key]: value }));
  const dirty = (Object.keys(form) as (keyof Editable)[]).some((key) => form[key] !== settings[key]);

  return (
    <section className="screen" hidden={!active}>
      <ScreenHead eyebrow="Ajustes" title="Conexão e diagnóstico" subtitle="O que a equipe combina uma vez: onde fica o GitHub, como guardar os originais e quem revisa." />

      <div className="settings-grid">
        <form
          className="panel settings-form"
          onSubmit={(event) => {
            event.preventDefault();
            void (async () => {
              setSaving(true);
              const next = await attempt(() => api.saveSettings(form));
              setSaving(false);
              if (next) {
                setSettings(next);
                notify('ok', 'Ajustes salvos.');
              }
            })();
          }}
        >
          <h3>GitHub</h3>
          <Field label="Endereço do GitHub" hint="github.com, ou o endereço do GitHub Enterprise da empresa.">
            <input value={form.githubHost} onChange={(event) => set('githubHost', event.target.value)} />
          </Field>
          <Field label="Client ID do GitHub App" hint="Para entrar pelo navegador. Quem administra a organização cria o app uma vez e passa este código.">
            <input value={form.githubClientId} onChange={(event) => set('githubClientId', event.target.value)} placeholder="Iv23li…" />
          </Field>
          <h3>Documentos</h3>
          <Field label="Pasta dos originais no vault" hint="Os PDFs e arquivos Word ficam aqui, ao lado dos conceitos. Vazio para não guardar.">
            <input value={form.sourcesDir} onChange={(event) => set('sourcesDir', event.target.value)} placeholder="references/originais" />
          </Field>
          <Field label="Tipo sugerido para documentos novos" hint="O campo type do OKF. Por exemplo Reference, Process, Policy.">
            <input value={form.defaultType} onChange={(event) => set('defaultType', event.target.value)} />
          </Field>
          <Field label="Quem revisa" hint="Para registrar verificação humana, no formato human:usuario.">
            <input value={form.verifierId} onChange={(event) => set('verifierId', event.target.value)} placeholder="human:ana.souza" />
          </Field>
          <div className="row">
            <Button type="submit" variant="primary" busy={saving} disabled={!dirty}>
              Salvar ajustes
            </Button>
          </div>
        </form>

        <section className="panel diagnostics">
          <div className="panel-head">
            <h3>Diagnóstico</h3>
            <Button
              icon="pulse"
              busy={running}
              onClick={() =>
                void (async () => {
                  setRunning(true);
                  const next = await attempt(() => api.runDiagnostics());
                  setRunning(false);
                  if (next) setReport(next);
                })()
              }
            >
              {report ? 'Rodar de novo' : 'Rodar diagnóstico'}
            </Button>
          </div>
          <p className="muted">Confere o Python embutido, o proxy, o acesso ao GitHub e o cofre de senhas. Útil para mandar ao suporte quando algo não funciona.</p>
          {report ? (
            <>
              <ul className="checks">
                {report.checks.map((check) => (
                  <li key={check.name}>
                    <Stamp tone={check.ok === true ? 'green' : check.ok === false ? 'red' : 'muted'}>{check.ok === true ? 'ok' : check.ok === false ? 'falha' : 'info'}</Stamp>
                    <div>
                      <strong>{check.name}</strong>
                      <span>{check.detail}</span>
                    </div>
                  </li>
                ))}
              </ul>
              <Button
                small
                icon="copy"
                onClick={() =>
                  void navigator.clipboard.writeText(report.text).then(
                    () => notify('ok', 'Relatório copiado. Ele não tem o token nem senhas.'),
                    () => notify('error', 'Não deu para copiar.'),
                  )
                }
              >
                Copiar relatório
              </Button>
            </>
          ) : null}
          {info ? (
            <dl className="about">
              <div>
                <dt>Versão</dt>
                <dd>OKFBro {info.version}</dd>
              </div>
              <div>
                <dt>Electron</dt>
                <dd>
                  {info.electron} · Chromium {info.chrome}
                </dd>
              </div>
              <div>
                <dt>Sistema</dt>
                <dd>
                  {info.platform} {info.arch}
                </dd>
              </div>
              <div>
                <dt>Dados do app</dt>
                <dd>
                  <code>{info.userData}</code>
                </dd>
              </div>
            </dl>
          ) : null}
          <p className="fine">
            <Icon name="info" size={14} /> O token do GitHub fica no cofre do sistema (Keychain no Mac, DPAPI no Windows) e nunca aparece em relatórios.
          </p>
        </section>
      </div>
    </section>
  );
}
