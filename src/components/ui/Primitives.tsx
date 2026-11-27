import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Inbox,
  RotateCcw,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { formatNum, formatResetCountdown, formatUsd } from '../../domain/i18n.ts';

/* ============================================================
   MATERIAL DESIGN 3 SWITCH (Signature Thumb + Active Check Icon)
   ============================================================ */
export const Switch: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  ariaLabel?: string;
  size?: 'sm' | 'md';
}> = ({ checked, onChange, disabled = false, ariaLabel, size = 'md' }) => {
  const isSm = size === 'sm';
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        if (!disabled) onChange(!checked);
      }}
      className={`relative inline-flex shrink-0 cursor-pointer items-center rounded-full border-2 transition-all duration-200 focus-visible:outline-2 focus-visible:outline-[var(--m3-primary)] disabled:cursor-not-allowed disabled:opacity-45 ${
        isSm ? 'h-6 w-10.5' : 'h-7 w-12.5'
      } ${
        checked
          ? 'border-[var(--m3-primary)] bg-[var(--m3-primary)]'
          : 'border-[var(--m3-outline)] bg-[var(--m3-surface-highest)]'
      }`}
    >
      <span
        className={`pointer-events-none flex items-center justify-center rounded-full shadow-xs transition-all duration-200 ${
          checked
            ? isSm
              ? 'h-4.5 w-4.5 bg-[var(--m3-on-primary)] text-[var(--m3-primary)] ltr:translate-x-[18px] rtl:-translate-x-[18px]'
              : 'h-5.5 w-5.5 bg-[var(--m3-on-primary)] text-[var(--m3-primary)] ltr:translate-x-[22px] rtl:-translate-x-[22px]'
            : isSm
            ? 'h-3.5 w-3.5 bg-[var(--m3-outline)] text-transparent ltr:translate-x-[3px] rtl:-translate-x-[3px]'
            : 'h-4 w-4 bg-[var(--m3-outline)] text-transparent ltr:translate-x-[4px] rtl:-translate-x-[4px]'
        }`}
      >
        {checked && <Check className={isSm ? 'h-2.5 w-2.5 stroke-[3]' : 'h-3 w-3 stroke-[3]'} />}
      </span>
    </button>
  );
};

/* ============================================================
   M3 PAGE HEADER (Expressive Display Headline + Tonal Back Action)
   ============================================================ */
export const PageHeader: React.FC<{
  title: string;
  subtitle?: string;
  backLabel?: string;
  onBack?: () => void;
  actions?: React.ReactNode;
}> = ({ title, subtitle, backLabel, onBack, actions }) => (
  <header className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
    <div className="min-w-0">
      {onBack && backLabel && (
        <button
          type="button"
          onClick={onBack}
          className="mb-2.5 inline-flex items-center gap-1.5 rounded-full bg-[var(--m3-surface-container)] px-3 py-1 text-xs font-semibold text-[var(--m3-primary)] transition-colors hover:bg-[var(--m3-primary-container)]"
        >
          <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
          <span>{backLabel}</span>
        </button>
      )}
      <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--m3-text)] text-balance sm:text-[32px] sm:leading-[1.18]">
        {title}
      </h1>
      {subtitle && (
        <p className="mt-1.5 max-w-2xl text-sm text-[var(--m3-text-secondary)]">{subtitle}</p>
      )}
    </div>
    {actions && (
      <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>
    )}
  </header>
);

/* ============================================================
   MATERIAL DESIGN 3 SEGMENTED BUTTON GROUP (Pill + Leading Check)
   ============================================================ */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  size = 'md',
}: {
  options: Array<{ id: T; label: string }>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel?: string;
  size?: 'sm' | 'md';
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="inline-flex max-w-full items-center overflow-x-auto rounded-full border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] divide-x divide-[var(--m3-outline-subtle)] rtl:divide-x-reverse m3-surface-elevation-1"
    >
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.id)}
            className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 font-semibold transition-colors duration-150 ${
              size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-xs sm:text-[13px]'
            } ${
              active
                ? 'bg-[var(--m3-secondary-container)] text-[var(--m3-on-secondary-container)]'
                : 'text-[var(--m3-text-secondary)] hover:bg-[var(--m3-surface-low)] hover:text-[var(--m3-text)]'
            }`}
          >
            {active && <Check className="h-3.5 w-3.5 shrink-0 stroke-[2.5]" />}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ============================================================
   M3 EXPRESSIVE LINEAR PROGRESS INDICATOR (3-State Usage Bar)
   ============================================================ */
export const UsageBar: React.FC<{
  used: number;
  cap: number | null | undefined;
  unit: 'usd' | 'requests' | 'tokens';
  label?: string;
  windowType?: 'hourly' | 'five' | 'daily' | 'weekly' | 'monthly';
  compact?: boolean;
}> = ({ used, cap, unit, label, windowType = 'daily', compact = false }) => {
  const { lang, latinDigits, tr } = useApp();
  const fmt = (v: number) => {
    if (unit === 'usd') return formatUsd(v, lang, latinDigits);
    if (unit === 'tokens') {
      const compactStr = formatNum(Math.round(v), lang, latinDigits, {
        notation: 'compact',
        maximumFractionDigits: 1,
      });
      return `${compactStr} ${tr('tok', 'توکن')}`;
    }
    return `${formatNum(Math.round(v), lang, latinDigits)} ${tr('req', 'درخواست')}`;
  };

  if (cap == null || cap <= 0) {
    return (
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-[var(--m3-text-secondary)]">
            {label ? `${label} · ` : ''}
            <strong className="font-mono tabular-nums text-[var(--m3-text)] ltr-isolate">
              {fmt(used)}
            </strong>
          </span>
          <span className="text-[var(--m3-text-muted)]">{tr('Unlimited', 'نامحدود')}</span>
        </div>
      </div>
    );
  }

  const pct = Math.min(100, Math.round((used / cap) * 100));
  const state = used >= cap ? 'full' : pct >= 80 ? 'warn' : 'ok';
  const fillClass =
    state === 'full'
      ? 'bg-[var(--m3-error)]'
      : state === 'warn'
      ? 'bg-[var(--m3-warning)]'
      : unit === 'tokens'
      ? 'bg-[var(--m3-success)]'
      : 'bg-[var(--m3-primary)]';
  const textClass =
    state === 'full'
      ? 'text-[var(--m3-error)]'
      : state === 'warn'
      ? 'text-[var(--m3-warning)]'
      : 'text-[var(--m3-text-secondary)]';

  const resetText =
    windowType === 'hourly'
      ? tr('Resets every hour', 'بازنشانی هر ساعت')
      : formatResetCountdown(windowType, lang, latinDigits);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="tabular-nums text-[var(--m3-text-secondary)]">
          {label ? `${label} · ` : ''}
          <strong className="font-mono text-[var(--m3-text)] ltr-isolate">{fmt(used)}</strong>{' '}
          <span className="text-[var(--m3-text-muted)]">
            {tr('of', 'از')} <span className="font-mono ltr-isolate">{fmt(cap)}</span>
          </span>
        </span>
        <span className={`font-mono font-semibold tabular-nums ${textClass}`}>
          {formatNum(pct, lang, latinDigits)}%
        </span>
      </div>
      {/* M3 Expressive Linear Progress Track with Stop Indicator */}
      <div
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        className="relative flex h-2 w-full items-center overflow-hidden rounded-full bg-[var(--m3-surface-highest)]"
      >
        <div
          className={`h-full rounded-full transition-all duration-300 ${fillClass}`}
          style={{ width: `${Math.max(pct, pct > 0 ? 3 : 0)}%` }}
        />
        {pct < 98 && (
          <span
            aria-hidden="true"
            className={`absolute end-1 h-1 w-1 rounded-full ${fillClass} opacity-70`}
          />
        )}
      </div>
      {!compact && (
        <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--m3-text-muted)]">
          <span>{resetText}</span>
          {state === 'full' && (
            <span className="font-semibold text-[var(--m3-error)]">
              {tr('Limit reached', 'به سقف رسیده')}
            </span>
          )}
          {state === 'warn' && (
            <span className="font-semibold text-[var(--m3-warning)]">
              {tr('Approaching limit', 'نزدیک به سقف')}
            </span>
          )}
        </div>
      )}
    </div>
  );
};

/* ============================================================
   M3 ASSIST CHIPS — CLICKABLE COPYABLE MODEL CHIPS
   ============================================================ */
export const ModelChips: React.FC<{
  models: string[];
  patterns?: string[];
  max?: number;
}> = ({ models, patterns = [], max = 4 }) => {
  const { copyToClipboard, tr, lang, latinDigits } = useApp();
  const [expanded, setExpanded] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (!models.length && !patterns.length) {
    return <span className="text-xs text-[var(--m3-text-muted)]">{tr('No models', 'بدون مدل')}</span>;
  }

  const visibleModels = max && !expanded ? models.slice(0, max) : models;
  const hiddenCount = max && !expanded ? Math.max(0, models.length - max) : 0;

  const handleCopy = (id: string) => {
    copyToClipboard(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1400);
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {visibleModels.map((id) => (
        <button
          key={id}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleCopy(id);
          }}
          title={tr('Click to copy model ID', 'برای کپی شناسهٔ مدل کلیک کنید')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-2.5 py-1 font-mono text-[11px] font-medium text-[var(--m3-text)] transition-colors hover:border-[var(--m3-primary)] hover:bg-[var(--m3-primary-container)]/50 hover:text-[var(--m3-primary)] ltr-isolate"
        >
          <span>{id}</span>
          {copiedId === id ? (
            <Check className="h-3 w-3 text-[var(--m3-success)]" />
          ) : (
            <Copy className="h-3 w-3 opacity-50" />
          )}
        </button>
      ))}
      {patterns.map((p) => (
        <button
          key={`pat-${p}`}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleCopy(p);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--m3-tertiary-container)] px-2.5 py-1 font-mono text-[11px] font-medium text-[var(--m3-on-tertiary-container)] transition-opacity hover:opacity-90 ltr-isolate"
        >
          <span>{p}</span>
          <Copy className="h-3 w-3 opacity-70" />
        </button>
      ))}
      {hiddenCount > 0 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setExpanded(true);
          }}
          className="rounded-lg bg-[var(--m3-surface-container)] px-2.5 py-1 text-[11px] font-semibold text-[var(--m3-text-secondary)] hover:bg-[var(--m3-secondary-container)] hover:text-[var(--m3-on-secondary-container)]"
        >
          +{formatNum(hiddenCount, lang, latinDigits)}
        </button>
      )}
    </div>
  );
};

/* ============================================================
   M3 FILLED COPYABLE FIELD (Base URL / API Key)
   ============================================================ */
export const CopyField: React.FC<{
  label: string;
  value: string;
  hint?: string;
}> = ({ label, value, hint }) => {
  const { copyToClipboard, tr } = useApp();
  const [done, setDone] = useState(false);
  return (
    <div className="space-y-1.5">
      <div className="text-xs font-semibold text-[var(--m3-text-secondary)]">{label}</div>
      <div className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-3.5 py-2.5">
        <code className="truncate font-mono text-xs text-[var(--m3-text)] ltr-isolate">{value}</code>
        <button
          type="button"
          onClick={() => {
            copyToClipboard(value);
            setDone(true);
            setTimeout(() => setDone(false), 1500);
          }}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--m3-secondary-container)] px-3 py-1.5 text-xs font-semibold text-[var(--m3-on-secondary-container)] transition-all hover:brightness-95 whitespace-nowrap"
        >
          {done ? <Check className="h-3.5 w-3.5 text-[var(--m3-success)]" /> : <Copy className="h-3.5 w-3.5" />}
          <span>{done ? tr('Copied', 'کپی شد') : tr('Copy', 'کپی')}</span>
        </button>
      </div>
      {hint && <p className="text-xs text-[var(--m3-text-muted)]">{hint}</p>}
    </div>
  );
};

/* ============================================================
   M3 MODAL SIDE SHEET (28px Inner Corners + Surface Container)
   ============================================================ */
export const Drawer: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  widthClass?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, widthClass = 'max-w-xl', footer, children }) => {
  const { tr } = useApp();
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className={`relative z-10 flex h-full w-full ${widthClass} flex-col rounded-s-[28px] bg-[var(--m3-surface)] m3-surface-elevation-3 overflow-hidden`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)]/60 px-6 py-5">
          <div className="min-w-0">
            <h2 className="font-display text-xl font-semibold text-[var(--m3-text)]">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-[var(--m3-text-secondary)]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr('Close', 'بستن')}
            className="m3-icon-btn h-9 w-9 shrink-0"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2.5 border-t border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-6 py-4">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

/* ============================================================
   M3 ALERT DIALOG (28px Corners + Tonal Impact Callout + Pill CTAs)
   ============================================================ */
export const ConfirmModal: React.FC<{
  open: boolean;
  title: string;
  description: string;
  impact?: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({ open, title, description, impact, confirmLabel, danger = true, onConfirm, onCancel }) => {
  const { tr } = useApp();
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="fixed inset-0 bg-black/45 backdrop-blur-[2px]" onClick={onCancel} aria-hidden="true" />
      <div className="relative z-10 w-full max-w-md rounded-[28px] bg-[var(--m3-surface)] p-6 m3-surface-elevation-3">
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--m3-error-bg)] text-[var(--m3-error)]">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <h2 className="font-display text-xl font-semibold text-[var(--m3-text)]">{title}</h2>
        {impact && (
          <div className="mt-3 flex items-start gap-2.5 rounded-2xl bg-[var(--m3-error-bg)] p-3.5 text-xs font-medium text-[var(--m3-on-error-container)]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--m3-error)]" />
            <span>{impact}</span>
          </div>
        )}
        <p className="mt-3 text-sm leading-relaxed text-[var(--m3-text-secondary)]">{description}</p>
        <div className="mt-6 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-full px-5 py-2.5 text-sm font-semibold text-[var(--m3-primary)] hover:bg-[var(--m3-surface-container)]"
          >
            {tr('Cancel', 'انصراف')}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`rounded-full px-5 py-2.5 text-sm font-semibold transition-all ${
              danger
                ? 'bg-[var(--m3-error)] text-[var(--m3-on-error)] hover:opacity-90'
                : 'bg-[var(--m3-primary)] text-[var(--m3-on-primary)] hover:bg-[var(--m3-primary-hover)]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

/* ============================================================
   M3 EMPTY STATE
   ============================================================ */
export const EmptyState: React.FC<{
  title: string;
  description?: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
    <div className="mb-3.5 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--m3-surface-container)] text-[var(--m3-primary)]">
      <Inbox className="h-6 w-6" />
    </div>
    <p className="font-display text-base font-semibold text-[var(--m3-text)]">{title}</p>
    {description && (
      <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[var(--m3-text-secondary)]">
        {description}
      </p>
    )}
    {action && <div className="mt-5">{action}</div>}
  </div>
);

/* ============================================================
   M3 INVERSE SURFACE SNACKBAR (Floating Toasts with Undo)
   ============================================================ */
export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast, tr } = useApp();
  if (!toasts.length) return null;
  return (
    <div
      className="fixed bottom-5 end-5 z-50 flex w-full max-w-sm flex-col gap-2.5 pointer-events-none"
      role="status"
      aria-live="polite"
    >
      {toasts.map((item) => (
        <div
          key={item.id}
          className="pointer-events-auto flex items-center gap-3 rounded-2xl bg-[var(--m3-inverse-surface)] px-4 py-3.5 text-sm text-[var(--m3-inverse-on-surface)] m3-surface-elevation-3"
        >
          {item.problem ? (
            <AlertTriangle className="h-4.5 w-4.5 shrink-0 text-[var(--m3-error)]" />
          ) : (
            <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-[var(--m3-inverse-primary)]" />
          )}
          <span className="flex-1 text-xs font-medium leading-snug">{item.message}</span>
          {item.undo && (
            <button
              type="button"
              onClick={() => {
                item.undo?.();
                dismissToast(item.id);
              }}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-[var(--m3-inverse-primary)] hover:bg-white/10"
            >
              <RotateCcw className="h-3 w-3" />
              {tr('Undo', 'برگرداندن')}
            </button>
          )}
          <button
            type="button"
            onClick={() => dismissToast(item.id)}
            aria-label={tr('Dismiss', 'بستن')}
            className="rounded-full p-1 opacity-75 hover:bg-white/10 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
