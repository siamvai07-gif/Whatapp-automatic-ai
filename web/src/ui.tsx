import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { cx } from './lib/format';

/* ---------------- Buttons ---------------- */
export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className,
  loading,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'ghost' | 'danger' | 'subtle';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
}) {
  const sizes = { sm: 'px-3.5 py-2 text-sm', md: 'px-5 py-3 text-sm', lg: 'px-6 py-3.5 text-base' };
  const variants = {
    primary: 'bg-emerald text-black hover:bg-emerald-bright shadow-glow font-bold',
    ghost: 'bg-surface2 text-ink border border-line hover:border-line2 hover:bg-surface3 font-semibold',
    danger: 'bg-danger/15 text-danger border border-danger/30 hover:bg-danger/25 font-semibold',
    subtle: 'bg-transparent text-ink-muted hover:text-ink hover:bg-surface2 font-semibold',
  };
  return (
    <button
      className={cx('btn', sizes[size], variants[variant], className)}
      disabled={loading || rest.disabled}
      {...rest}
    >
      {loading && (
        <span className="h-4 w-4 rounded-full border-2 border-current border-t-transparent animate-spin" />
      )}
      {children}
    </button>
  );
}

/* ---------------- Card ---------------- */
export function Card({
  children,
  className,
  hover,
  onClick,
}: {
  children: ReactNode;
  className?: string;
  hover?: boolean;
  onClick?: () => void;
}) {
  return (
    <div
      onClick={onClick}
      className={cx('card p-4', hover && 'card-hover cursor-pointer', className)}
    >
      {children}
    </div>
  );
}

/* ---------------- Inputs ---------------- */
export function Input({
  label,
  hint,
  className,
  ...rest
}: React.InputHTMLAttributes<HTMLInputElement> & { label?: string; hint?: string }) {
  return (
    <div className={cx('w-full', className)}>
      {label && <label className="label">{label}</label>}
      <input className="input" {...rest} />
      {hint && <p className="text-xs text-ink-faint mt-1.5">{hint}</p>}
    </div>
  );
}

export function Textarea({
  label,
  hint,
  className,
  ...rest
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string; hint?: string }) {
  return (
    <div className={cx('w-full', className)}>
      {label && <label className="label">{label}</label>}
      <textarea className="input min-h-[100px] resize-y" {...rest} />
      {hint && <p className="text-xs text-ink-faint mt-1.5">{hint}</p>}
    </div>
  );
}

export function Select({
  label,
  children,
  className,
  ...rest
}: React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string }) {
  return (
    <div className={cx('w-full', className)}>
      {label && <label className="label">{label}</label>}
      <select className="input appearance-none cursor-pointer" {...rest}>
        {children}
      </select>
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx(
        'flex items-center justify-between gap-4 w-full text-left rounded-xl px-1 py-1.5',
        disabled && 'opacity-50'
      )}
    >
      {(label || description) && (
        <span className="min-w-0">
          {label && <span className="block text-sm font-semibold text-ink">{label}</span>}
          {description && <span className="block text-xs text-ink-faint mt-0.5">{description}</span>}
        </span>
      )}
      <span
        className={cx(
          'relative shrink-0 w-[52px] h-[30px] rounded-full transition-colors duration-200 border',
          checked ? 'bg-emerald border-emerald' : 'bg-surface3 border-line2'
        )}
      >
        <span
          className={cx(
            'absolute top-[3px] h-[22px] w-[22px] rounded-full bg-black transition-all duration-200 shadow',
            checked ? 'left-[26px]' : 'left-[3px]'
          )}
        />
      </span>
    </button>
  );
}

/* ---------------- Badge / Chip ---------------- */
export function Badge({
  children,
  tone = 'neutral',
  className,
}: {
  children: ReactNode;
  tone?: 'neutral' | 'green' | 'red' | 'yellow' | 'blue' | 'purple';
  className?: string;
}) {
  const tones = {
    neutral: 'bg-surface3 text-ink-muted border-line',
    green: 'bg-emerald/12 text-emerald-bright border-emerald/30',
    red: 'bg-danger/12 text-danger border-danger/30',
    yellow: 'bg-warn/12 text-warn border-warn/30',
    blue: 'bg-info/12 text-info border-info/30',
    purple: 'bg-purple-400/12 text-purple-300 border-purple-400/30',
  };
  return (
    <span className={cx('chip border', tones[tone], className)}>{children}</span>
  );
}

/* ---------------- Stat Card ---------------- */
export function Stat({
  icon,
  label,
  value,
  sub,
  tone = 'emerald',
  loading,
}: {
  icon?: ReactNode;
  label: string;
  value: ReactNode;
  sub?: string;
  tone?: 'emerald' | 'green' | 'blue' | 'purple' | 'yellow' | 'red';
  loading?: boolean;
}) {
  const glows = {
    emerald: 'from-emerald/16 text-emerald-bright',
    green: 'from-emerald/16 text-emerald-bright',
    blue: 'from-info/16 text-info',
    purple: 'from-purple-400/16 text-purple-300',
    yellow: 'from-warn/16 text-warn',
    red: 'from-danger/16 text-danger',
  };
  return (
    <div className="card p-4 relative overflow-hidden">
      <div className={cx('absolute inset-0 bg-gradient-to-br to-transparent opacity-60', glows[tone])} />
      <div className="relative">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">{label}</p>
          {icon && <span className="opacity-90">{icon}</span>}
        </div>
        {loading ? (
          <div className="h-8 w-16 skeleton mt-2" />
        ) : (
          <p className="text-2xl font-display font-extrabold mt-1.5 text-ink">{value}</p>
        )}
        {sub && <p className="text-xs text-ink-faint mt-1">{sub}</p>}
      </div>
    </div>
  );
}

/* ---------------- Modal ---------------- */
export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/75 backdrop-blur-sm" onClick={onClose} />
      <div
        className={cx(
          'relative w-full bg-surface border border-line rounded-t-3xl sm:rounded-2xl shadow-pop animate-fadeUp max-h-[88vh] overflow-y-auto',
          wide ? 'sm:max-w-2xl' : 'sm:max-w-md'
        )}
      >
        <div className="sticky top-0 bg-surface/95 backdrop-blur border-b border-line px-5 py-4 flex items-center justify-between z-10">
          <h3 className="font-display font-bold text-lg">{title}</h3>
          <button
            onClick={onClose}
            className="h-9 w-9 rounded-full bg-surface2 border border-line flex items-center justify-center text-ink-muted hover:text-ink"
          >
            ✕
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

/* ---------------- Empty state ---------------- */
export function Empty({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="card p-8 text-center">
      {icon && <div className="mx-auto mb-3 h-14 w-14 rounded-2xl bg-surface2 border border-line flex items-center justify-center text-emerald">{icon}</div>}
      <h3 className="font-display font-bold text-ink">{title}</h3>
      {description && <p className="text-sm text-ink-muted mt-1.5 max-w-sm mx-auto">{description}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

/* ---------------- Spinner / Skeleton ---------------- */
export function Spinner({ className }: { className?: string }) {
  return (
    <div className={cx('h-8 w-8 rounded-full border-2 border-emerald border-t-transparent animate-spin mx-auto', className)} />
  );
}

export function PageLoader({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 gap-3">
      <Spinner />
      {label && <p className="text-sm text-ink-muted animate-pulseSoft">{label}</p>}
    </div>
  );
}

/* ---------------- Tabs ---------------- */
export function Tabs({
  tabs,
  value,
  onChange,
}: {
  tabs: Array<{ id: string; label: string; count?: number }>;
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
      {tabs.map((t) => (
        <button
          key={t.id}
          onClick={() => onChange(t.id)}
          className={cx(
            'px-4 py-2 rounded-full text-sm font-semibold whitespace-nowrap border transition-colors',
            value === t.id
              ? 'bg-emerald text-black border-emerald shadow-glow'
              : 'bg-surface2 text-ink-muted border-line hover:border-line2'
          )}
        >
          {t.label}
          {t.count !== undefined && (
            <span className={cx('ml-1.5 text-xs', value === t.id ? 'text-black/70' : 'text-ink-faint')}>
              {t.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

/* ---------------- Charts (dependency-free SVG) ---------------- */
export function BarChart({
  data,
  height = 160,
  color = '#10B981',
  formatValue = (v: number) => String(v),
}: {
  data: Array<{ label: string; value: number }>;
  height?: number;
  color?: string;
  formatValue?: (v: number) => string;
}) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div>
      <div className="flex items-end gap-1.5" style={{ height }}>
        {data.map((d, i) => (
          <div key={i} className="flex-1 flex flex-col items-center justify-end gap-1.5 min-w-0 group">
            <span className="text-[9px] text-ink-faint opacity-0 group-hover:opacity-100 transition-opacity">
              {formatValue(d.value)}
            </span>
            <div
              className="w-full rounded-t-lg transition-all duration-300"
              style={{
                height: `${Math.max(3, (d.value / max) * (height - 30))}px`,
                background: `linear-gradient(180deg, ${color}, ${color}55)`,
              }}
            />
          </div>
        ))}
      </div>
      <div className="flex gap-1.5 mt-2">
        {data.map((d, i) => (
          <div key={i} className="flex-1 text-center text-[9px] text-ink-faint truncate">
            {d.label}
          </div>
        ))}
      </div>
    </div>
  );
}

export function LineChart({
  data,
  height = 160,
  color = '#34D399',
}: {
  data: Array<{ label: string; value: number }>;
  height?: number;
  color?: string;
}) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const w = 300;
  const h = 100;
  const pts = data.map((d, i) => {
    const x = data.length > 1 ? (i / (data.length - 1)) * w : 0;
    const y = h - (d.value / max) * h;
    return `${x},${y}`;
  });
  return (
    <div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full" style={{ height }} preserveAspectRatio="none">
        <defs>
          <linearGradient id="lineFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.35" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {data.length > 1 && (
          <>
            <polygon points={`0,${h} ${pts.join(' ')} ${w},${h}`} fill="url(#lineFill)" />
            <polyline points={pts.join(' ')} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </>
        )}
      </svg>
      <div className="flex gap-1 mt-1">
        {data.map((d, i) => (
          <div key={i} className="flex-1 text-center text-[9px] text-ink-faint truncate">
            {d.label}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------- Confirm helper ---------------- */
export function ConfirmButton({
  onConfirm,
  children,
  className,
  confirmLabel = 'Confirm?',
}: {
  onConfirm: () => void;
  children: ReactNode;
  className?: string;
  confirmLabel?: string;
}) {
  const [armed, setArmed] = useState(false);
  const timer = useRef<number | null>(null);
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);
  return (
    <button
      className={className}
      onClick={() => {
        if (armed) {
          setArmed(false);
          onConfirm();
        } else {
          setArmed(true);
          timer.current = window.setTimeout(() => setArmed(false), 2600);
        }
      }}
    >
      {armed ? confirmLabel : children}
    </button>
  );
}

/* ---------------- Status dot ---------------- */
export function StatusDot({ status }: { status: string }) {
  const map: Record<string, string> = {
    connected: 'bg-emerald shadow-[0_0_10px_rgba(16,185,129,0.9)]',
    qr_pending: 'bg-warn animate-pulseSoft',
    pairing: 'bg-warn animate-pulseSoft',
    connecting: 'bg-info animate-pulseSoft',
    error: 'bg-danger',
    disconnected: 'bg-ink-faint',
    online: 'bg-emerald shadow-[0_0_10px_rgba(16,185,129,0.9)]',
    offline: 'bg-ink-faint',
  };
  return <span className={cx('inline-block h-2.5 w-2.5 rounded-full', map[status] || 'bg-ink-faint')} />;
}
