/**
 * Leitura do lado do consumidor: nível de confiança (§5.3), ciclo de vida
 * (§5.4) e validade (§5.5) de um conceito. É o que o app mostra em selos.
 */
import { asList, isBlank, isRecord } from './text.js';
import { compareInstants, parseTimestamp, type Instant } from './time.js';

export type TrustTier = 'unverified' | 'machine-confirmed' | 'human-reviewed';

export const TRUST_LABELS: Readonly<Record<TrustTier, string>> = {
  unverified: 'Não verificado',
  'machine-confirmed': 'Confirmado por processo',
  'human-reviewed': 'Revisado por pessoa',
};

export interface VerificationEvent {
  by: string;
  at: string;
  /** A verificação é igual ou posterior a `generated.at` (§5.3). */
  current: boolean;
  human: boolean;
}

export interface TrustInfo {
  tier: TrustTier;
  generatedBy: string | null;
  generatedAt: string | null;
  /** Verificações válidas, da mais recente para a mais antiga. */
  events: VerificationEvent[];
}

/** §5.3: o nível vem só das verificações atuais. */
export function trustOf(meta: Record<string, unknown>): TrustInfo {
  const generated = meta['generated'];
  const generatedBy = isRecord(generated) && typeof generated['by'] === 'string' ? generated['by'] : null;
  const generatedAtRaw = isRecord(generated) && typeof generated['at'] === 'string' ? generated['at'] : null;
  const generatedAt: Instant | null = parseTimestamp(generatedAtRaw);

  const events: Array<VerificationEvent & { instant: Instant | null }> = [];
  for (const event of asList(meta['verified'])) {
    if (!isRecord(event)) continue;
    const by = event['by'];
    const at = event['at'];
    if (typeof by !== 'string' || isBlank(by) || typeof at !== 'string' || isBlank(at)) continue;
    const instant = parseTimestamp(at);
    // Sem generated.at não há com o que comparar: a verificação conta como atual.
    const current = generatedAt === null ? true : instant !== null && compareInstants(instant, generatedAt) >= 0;
    events.push({ by, at, current, human: by.startsWith('human:'), instant });
  }
  events.sort((a, b) => (a.instant && b.instant ? compareInstants(b.instant, a.instant) : 0));

  const currentEvents = events.filter((event) => event.current);
  const tier: TrustTier = currentEvents.some((event) => event.human)
    ? 'human-reviewed'
    : currentEvents.length > 0
      ? 'machine-confirmed'
      : 'unverified';
  return {
    tier,
    generatedBy,
    generatedAt: generatedAtRaw,
    events: events.map(({ instant: _instant, ...event }) => event),
  };
}

export type LifecycleStatus = 'draft' | 'stable' | 'deprecated' | 'other';

export interface Lifecycle {
  status: LifecycleStatus;
  /** Valor escrito no arquivo, quando não é um dos três conhecidos (§11.2). */
  raw: unknown;
  supersededBy: string | null;
  /** Conta como conhecimento atual: `stable` ou sem status (§5.4). */
  current: boolean;
}

export function lifecycleOf(meta: Record<string, unknown>): Lifecycle {
  const raw = meta['status'];
  const status: LifecycleStatus = isBlank(raw)
    ? 'stable'
    : raw === 'draft' || raw === 'stable' || raw === 'deprecated'
      ? raw
      : 'other';
  const superseded = meta['superseded_by'];
  return {
    status,
    raw: status === 'other' ? raw : null,
    supersededBy: status === 'deprecated' && typeof superseded === 'string' && superseded !== '' ? superseded : null,
    current: status === 'stable',
  };
}

export type Freshness =
  | { state: 'none' }
  | { state: 'fresh' | 'stale'; staleAfter: string }
  /** Valor ilegível: nunca conta como atual (§5.5). */
  | { state: 'malformed'; raw: unknown };

export function freshnessOf(meta: Record<string, unknown>, now: Instant): Freshness {
  const value = meta['stale_after'];
  if (isBlank(value)) return { state: 'none' };
  const moment = parseTimestamp(value);
  if (moment === null || typeof value !== 'string') return { state: 'malformed', raw: value };
  return { state: compareInstants(now, moment) >= 0 ? 'stale' : 'fresh', staleAfter: value };
}
