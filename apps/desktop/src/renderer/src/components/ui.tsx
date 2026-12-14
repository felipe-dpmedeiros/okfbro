import type { ButtonHTMLAttributes, ReactNode } from 'react';

const ICONS = {
  vault: 'M4 9h16v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V9Z M2.5 4.5h19V9h-19z M10 13h4',
  import: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z M14 3v5h5 M12 11v6 M9.5 14.5 12 17l2.5-2.5',
  branch:
    'M6 3.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4Z M6 16.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4Z M18 5.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4Z M6 7.5v9 M18 9.5c0 4.5-12 2.5-12 7',
  sliders: 'M4 7h9 M17 7h3 M4 17h3 M11 17h9 M15 5v4 M9 15v4',
  check: 'M5 12.5 10 17 19 7',
  alert: 'M12 4 2.8 19.5h18.4L12 4Z M12 10v4.2 M12 16.8v.2',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M12 11v5 M12 8v.2',
  close: 'M6 6l12 12 M18 6 6 18',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  external: 'M14 4h6v6 M20 4l-9 9 M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  refresh: 'M20 12a8 8 0 1 1-2.34-5.66 M20 4v4h-4',
  upload: 'M12 16V4 M7 9l5-5 5 5 M4 20h16',
  download: 'M12 4v12 M7 11l5 5 5-5 M4 20h16',
  trash: 'M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13',
  copy: 'M9 9h11v11H9z M5 15H4V4h11v1',
  folder: 'M3 6.5a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-12Z',
  doc: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z M14 3v5h5 M9 13h6 M9 17h4',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z M20 20l-4-4',
  plus: 'M12 5v14 M5 12h14',
  minus: 'M5 12h14',
  pulse: 'M3 12h4l3-7 4 14 3-7h4',
  link: 'M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1 M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1',
  key: 'M14.5 13a4.5 4.5 0 1 0-4-2.4L4 17v3h3v-2h2v-2h2l1.6-1.6A4.5 4.5 0 0 0 14.5 13Z M16 8.5v.2',
  eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  pen: 'M4 20h4L19 9l-4-4L4 16v4Z M13.5 6.5l4 4',
  sync: 'M4 10a8 8 0 0 1 14-4l2 2 M20 4v4h-4 M20 14a8 8 0 0 1-14 4l-2-2 M4 20v-4h4',
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 18, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={ICONS[name]} />
    </svg>
  );
}

export type Tone = 'ink' | 'red' | 'green' | 'ochre' | 'blue' | 'muted';

export function Badge({ tone = 'ink', children, title }: { tone?: Tone; children: ReactNode; title?: string }) {
  return (
    <span className={`badge tone-${tone}`} title={title}>
      {children}
    </span>
  );
}

/** O carimbo: o resultado de uma conferência, como na mesa de revisão. */
export function Stamp({ tone, children, faded }: { tone: Tone; children: ReactNode; faded?: boolean }) {
  return <span className={`stamp tone-${tone}${faded ? ' is-faded' : ''}`}>{children}</span>;
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  icon?: IconName;
  busy?: boolean;
  small?: boolean;
}

export function Button({ variant = 'secondary', icon, busy, small, children, className, disabled, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      className={`btn btn-${variant}${small ? ' btn-small' : ''}${busy ? ' is-busy' : ''}${className ? ` ${className}` : ''}`}
      disabled={disabled || busy}
      {...rest}
    >
      {busy ? <span className="spinner" aria-hidden="true" /> : icon ? <Icon name={icon} size={small ? 15 : 17} /> : null}
      {children ? <span>{children}</span> : null}
    </button>
  );
}

export function Field({ label, hint, children, wide }: { label: string; hint?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <label className={`field${wide ? ' is-wide' : ''}`}>
      <span className="field-label">{label}</span>
      {children}
      {hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  );
}

export function ScreenHead({ eyebrow, title, subtitle, children }: { eyebrow: string; title: ReactNode; subtitle?: ReactNode; children?: ReactNode }) {
  return (
    <header className="screen-head">
      <div className="screen-title">
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        {subtitle ? <p className="screen-subtitle">{subtitle}</p> : null}
      </div>
      {children ? <div className="screen-actions">{children}</div> : null}
    </header>
  );
}

export function Empty({ icon, title, children }: { icon: IconName; title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-mark">
        <Icon name={icon} size={30} />
      </div>
      <h2>{title}</h2>
      {children}
    </div>
  );
}

export function Figure({ value, label, tone }: { value: ReactNode; label: string; tone?: Tone }) {
  return (
    <div className={`figure${tone ? ` tone-${tone}` : ''}`}>
      <span className="figure-value">{value}</span>
      <span className="figure-label">{label}</span>
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange(value: NoInfer<T>): void; items: { value: NoInfer<T>; label: ReactNode }[] }) {
  return (
    <div className="tabs" role="tablist">
      {items.map((item) => (
        <button
          key={item.value}
          type="button"
          role="tab"
          aria-selected={item.value === value}
          className={`tab${item.value === value ? ' is-active' : ''}`}
          onClick={() => onChange(item.value)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

/** Barra fina de proporção, com a cor do resultado. */
export function Meter({ value, tone }: { value: number; tone: Tone }) {
  return (
    <span className={`meter tone-${tone}`} aria-hidden="true">
      <span style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </span>
  );
}

export function levelTone(level: string): Tone {
  return level === 'error' ? 'red' : level === 'warning' ? 'ochre' : 'blue';
}

export function levelLabel(level: string): string {
  return level === 'error' ? 'Erro' : level === 'warning' ? 'Aviso' : 'Nota';
}
