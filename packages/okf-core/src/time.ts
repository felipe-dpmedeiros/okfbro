/**
 * Datas da OKF (§5): só as formas `date-time` e `full-date` da RFC 3339.
 * Uma data sem hora vale como o início do dia em UTC.
 */

export const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
export const DATETIME_RE = /^(\d{4})-(\d{2})-(\d{2})[Tt](\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?([Zz]|[+-]\d{2}:\d{2})$/;

/** Um instante em segundos desde 1970-01-01T00:00:00Z mais microssegundos. */
export interface Instant {
  readonly seconds: number;
  readonly micros: number;
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    return leap ? 29 : 28;
  }
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

/** Dias desde 1970-01-01 para uma data do calendário gregoriano. */
function daysFromCivil(year: number, month: number, day: number): number {
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

function validDate(year: number, month: number, day: number): boolean {
  return year >= 1 && month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

/** Lê um timestamp da OKF. Devolve null quando o valor não está numa das duas formas. */
export function parseTimestamp(value: unknown): Instant | null {
  if (typeof value !== 'string') return null;
  const date = DATE_RE.exec(value);
  if (date) {
    const [year, month, day] = [Number(date[1]), Number(date[2]), Number(date[3])];
    if (!validDate(year, month, day)) return null;
    return { seconds: daysFromCivil(year, month, day) * 86400, micros: 0 };
  }
  const m = DATETIME_RE.exec(value);
  if (!m) return null;
  const [year, month, day, hour, minute, second] = [1, 2, 3, 4, 5, 6].map((i) => Number(m[i]));
  if (
    year === undefined || month === undefined || day === undefined ||
    hour === undefined || minute === undefined || second === undefined
  ) return null;
  if (!validDate(year, month, day) || hour > 23 || minute > 59 || second > 59) return null;
  const micros = Number(((m[7] ?? '') + '000000').slice(0, 6));
  let offset = 0;
  const zone = m[8] ?? 'Z';
  if (zone !== 'Z' && zone !== 'z') {
    const sign = zone.startsWith('-') ? -1 : 1;
    const oh = Number(zone.slice(1, 3));
    const om = Number(zone.slice(4, 6));
    if (oh > 23 || om > 59) return null;
    offset = sign * (oh * 3600 + om * 60);
  }
  const seconds = daysFromCivil(year, month, day) * 86400 + hour * 3600 + minute * 60 + second - offset;
  return { seconds, micros };
}

export function isDateOnly(value: unknown): boolean {
  return typeof value === 'string' && DATE_RE.test(value);
}

export function compareInstants(a: Instant, b: Instant): number {
  return a.seconds - b.seconds || a.micros - b.micros;
}

export function instantFromDate(date: Date): Instant {
  const ms = date.getTime();
  const seconds = Math.floor(ms / 1000);
  return { seconds, micros: (ms - seconds * 1000) * 1000 };
}

export function nowInstant(): Instant {
  return instantFromDate(new Date());
}

/** Instante em ISO 8601 UTC, para mostrar. */
export function formatInstant(instant: Instant): string {
  return new Date(instant.seconds * 1000 + Math.floor(instant.micros / 1000)).toISOString();
}

/** Lê o valor de `--now` ou de uma opção: Instant, Date ou texto RFC 3339. */
export function toInstant(value: Instant | Date | string | undefined): Instant | null {
  if (value === undefined) return nowInstant();
  if (value instanceof Date) return instantFromDate(value);
  if (typeof value === 'string') return parseTimestamp(value);
  return value;
}
