import React from 'react';
import { X } from 'lucide-react';

/**
 * Shared aixohr Design System UI Library
 * Uses CSS custom properties from src/styles/tokens.css only.
 */

const BUTTON_VARIANTS = {
  primary: 'bg-[#D4147A] border border-[#D4147A] text-white hover:bg-[#B51067] hover:border-[#B51067]',
  secondary: 'bg-[var(--bg)] border-2 border-[var(--ink)] text-[var(--ink)] hover:bg-[var(--bg-soft)]',
  ghost: 'bg-transparent border border-transparent text-[var(--text-muted)] hover:bg-[var(--bg-soft)] hover:text-[var(--ink)]',
  destructive: 'bg-[var(--danger)] border border-[var(--danger)] text-white hover:bg-[#B42318] hover:border-[#B42318]',
};

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  children,
  ...props
}) {
  const sizes = {
    sm: 'min-h-[36px] px-3 text-xs rounded-[var(--radius-control)]',
    md: 'min-h-[44px] px-[18px] text-sm rounded-[var(--radius-control)]',
    lg: 'min-h-[52px] px-7 text-[15px] rounded-[var(--radius-control)]',
    icon: 'min-h-[44px] min-w-[44px] p-0 rounded-[var(--radius-control)]',
  };
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 font-bold leading-none transition-[background-color,border-color,color,box-shadow] duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[var(--brand-magenta)] focus-visible:outline-offset-2 ${BUTTON_VARIANTS[variant] || BUTTON_VARIANTS.primary} ${sizes[size] || sizes.md} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function Card({ className = '', hover = false, children, ...props }) {
  return (
    <div
      className={`bg-[var(--bg)] border border-[var(--border)] rounded-[var(--radius-card)] ${hover ? 'hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-hover)] transition-[border-color,box-shadow] duration-150' : ''} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

const ACCENT_BAR_MAP = {
  magenta: 'bg-[var(--brand-magenta)]',
  orange: 'bg-[var(--brand-orange)]',
  gold: 'bg-[var(--brand-gold)]',
  ink: 'bg-[var(--ink)]',
  success: 'bg-[var(--success)]',
};

export function KpiCard({
  label,
  value,
  sub,
  icon: Icon,
  accent = 'magenta',
  onClick,
  className = '',
}) {
  const Comp = onClick ? 'button' : 'div';
  return (
    <Comp
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`relative overflow-hidden bg-[var(--bg)] border border-[var(--border)] rounded-[var(--radius-card)] p-6 text-left flex items-start justify-between gap-4 transition-[border-color,box-shadow] duration-150 ${onClick ? 'hover:border-[var(--brand-magenta)] hover:shadow-[var(--shadow-hover)] cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--brand-magenta)] focus-visible:outline-offset-2' : ''} ${className}`}
    >
      <span
        aria-hidden="true"
        className={`absolute top-0 left-0 right-0 h-1 ${ACCENT_BAR_MAP[accent] || ACCENT_BAR_MAP.magenta}`}
      />
      <div className="min-w-0 pt-1">
        <div className="text-[12px] font-extrabold uppercase tracking-[1px] text-[var(--text-muted)] leading-tight">
          {label}
        </div>
        <div className="text-[40px] font-black text-[var(--ink)] mt-3 tabular-nums leading-none tracking-[-0.02em]">
          {value}
        </div>
        {sub && (
          <div className="text-[12px] font-semibold text-[var(--text-muted)] mt-3 leading-snug">
            {sub}
          </div>
        )}
      </div>
      {Icon && (
        <div className="w-10 h-10 rounded-[var(--radius-control)] bg-[var(--bg-soft)] text-[var(--brand-magenta)] flex items-center justify-center shrink-0 mt-1">
          <Icon className="w-5 h-5" strokeWidth={1.75} />
        </div>
      )}
    </Comp>
  );
}

const BADGE_TONES = {
  neutral: {
    wrap: 'bg-[var(--bg-subtle)] text-[var(--text-muted)] border-[var(--border)]',
    dot: 'bg-[var(--text-muted)]',
  },
  magenta: {
    wrap: 'bg-[var(--brand-magenta-soft)] text-[var(--brand-magenta)] border-[var(--border)]',
    dot: 'bg-[var(--brand-magenta)]',
  },
  gold: {
    wrap: 'bg-[var(--brand-gold)] text-[#111111] border-transparent',
    dot: 'bg-[#111111]',
  },
  success: {
    wrap: 'bg-[var(--success-soft)] text-[var(--success-text)] border-[var(--success-border)]',
    dot: 'bg-[var(--success)]',
  },
  warning: {
    wrap: 'bg-[var(--warning-soft)] text-[var(--warning-text)] border-[var(--warning-border)]',
    dot: 'bg-[var(--warning)]',
  },
  danger: {
    wrap: 'bg-[var(--danger-soft)] text-[var(--danger-text)] border-[var(--danger-border)]',
    dot: 'bg-[var(--danger)]',
  },
  info: {
    wrap: 'bg-[var(--info-soft)] text-[var(--info-text)] border-[var(--info-border)]',
    dot: 'bg-[var(--info)]',
  },
};

export function Badge({ tone = 'neutral', dot = true, className = '', children }) {
  const t = BADGE_TONES[tone] || BADGE_TONES.neutral;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-pill)] border text-[12px] font-bold leading-none whitespace-nowrap ${t.wrap} ${className}`}
    >
      {dot && <span aria-hidden="true" className={`w-1.5 h-1.5 rounded-full shrink-0 ${t.dot}`} />}
      {children}
    </span>
  );
}

export function Field({ label, htmlFor, error, hint, className = '', children }) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      {label && (
        <label htmlFor={htmlFor} className="block text-[12px] font-extrabold text-[var(--ink)] tracking-[0.02em]">
          {label}
        </label>
      )}
      {children}
      {error && <p className="text-[12px] font-semibold text-[var(--danger-text)]">{error}</p>}
      {!error && hint && <p className="text-[12px] font-semibold text-[var(--text-muted)]">{hint}</p>}
    </div>
  );
}

const CONTROL_BASE =
  'w-full min-h-[44px] px-3.5 py-2 rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--bg)] text-[14px] font-semibold text-[var(--ink)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--brand-magenta)] focus:shadow-[var(--focus-ring)] disabled:opacity-60 disabled:bg-[var(--bg-subtle)]';

export function Input({ className = '', ...props }) {
  return <input className={`${CONTROL_BASE} ${className}`} {...props} />;
}

export function Select({ className = '', children, ...props }) {
  return (
    <select className={`${CONTROL_BASE} ${className}`} {...props}>
      {children}
    </select>
  );
}

export function Textarea({ className = '', rows = 3, ...props }) {
  return <textarea rows={rows} className={`${CONTROL_BASE} min-h-[88px] ${className}`} {...props} />;
}

export function TableWrap({ className = '', children }) {
  return <div className={`ax-table-wrap ${className}`}>{children}</div>;
}

export function Modal({ open = true, title, subtitle, onClose, maxWidth = 'max-w-lg', children }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-[var(--overlay)] backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className={`bg-[var(--bg)] border border-[var(--border)] rounded-[var(--radius-card)] shadow-[var(--shadow-overlay)] w-full ${maxWidth} overflow-hidden text-[var(--ink)]`}>
        {(title || onClose) && (
          <div className="px-6 py-4 border-b border-[var(--border)] flex items-start justify-between gap-4">
            <div>
              {title && <h3 className="text-[20px] font-extrabold text-[var(--ink)] leading-snug">{title}</h3>}
              {subtitle && <p className="text-[12px] font-semibold text-[var(--text-muted)] mt-0.5">{subtitle}</p>}
            </div>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close dialog"
                className="min-w-[36px] min-h-[36px] rounded-[var(--radius-control)] flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--bg-soft)] hover:text-[var(--ink)] cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" strokeWidth={1.75} />
              </button>
            )}
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

export function Drawer({ open, title, onClose, width = 'max-w-2xl', children }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[var(--overlay)] backdrop-blur-[2px]">
      <div className="flex-1" onClick={onClose} />
      <aside className={`w-full ${width} h-full bg-[var(--bg)] border-l border-[var(--border)] shadow-[var(--shadow-overlay)] flex flex-col overflow-hidden`}>
        <div className="px-6 py-4 border-b border-[var(--border)] flex items-center justify-between gap-4 shrink-0">
          <h3 className="text-[20px] font-extrabold text-[var(--ink)]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="min-w-[36px] min-h-[36px] rounded-[var(--radius-control)] flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--bg-soft)] hover:text-[var(--ink)] cursor-pointer"
          >
            <X className="w-5 h-5" strokeWidth={1.75} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto nx-scroll">{children}</div>
      </aside>
    </div>
  );
}

export function Tabs({ items = [], activeId, onChange, className = '' }) {
  return (
    <nav className={`flex flex-nowrap items-center gap-1 overflow-x-auto nx-scroll ${className}`} role="tablist">
      {items.map((item) => {
        const Icon = item.icon;
        const active = activeId === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={`shrink-0 whitespace-nowrap inline-flex items-center gap-2 min-h-[40px] px-3.5 rounded-[var(--radius-control)] text-[13px] font-bold transition-[background-color,color,border-color] duration-150 cursor-pointer border ${
              active
                ? 'bg-[var(--bg-soft)] text-[var(--brand-magenta)] border-[var(--border)]'
                : 'bg-transparent text-[var(--text-muted)] border-transparent hover:bg-[var(--bg-soft)] hover:text-[var(--ink)]'
            }`}
          >
            {Icon && <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} />}
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

export function Pagination({ page, totalPages, summary, onPageChange }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-[12px] font-semibold text-[var(--text-muted)]">
      <span>{summary || `Page ${page} of ${totalPages}`}</span>
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" disabled={page <= 1} onClick={() => onPageChange(Math.max(1, page - 1))}>
          Prev
        </Button>
        <span className="px-2 font-mono text-[var(--ink)]">{page} / {totalPages}</span>
        <Button variant="ghost" size="sm" disabled={page >= totalPages} onClick={() => onPageChange(Math.min(totalPages, page + 1))}>
          Next
        </Button>
      </div>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, action }) {
  return (
    <div className="py-12 px-6 text-center flex flex-col items-center justify-center gap-3">
      {Icon && (
        <div className="w-12 h-12 rounded-[var(--radius-card)] bg-[var(--bg-soft)] text-[var(--brand-magenta)] flex items-center justify-center">
          <Icon className="w-6 h-6" strokeWidth={1.75} />
        </div>
      )}
      <p className="text-[14px] font-semibold text-[var(--text-muted)]">{title}</p>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}

export function Skeleton({ className = 'h-4 w-full' }) {
  return <div className={`animate-pulse rounded-[var(--radius-control)] bg-[var(--bg-soft)] ${className}`} />;
}

export function SectionHeader({ title, subtitle, action, className = '' }) {
  return (
    <div className={`flex flex-wrap items-center justify-between gap-4 ${className}`}>
      <div>
        <h2 className="text-[20px] font-extrabold text-[var(--ink)] leading-snug">{title}</h2>
        {subtitle && <p className="text-[14px] font-semibold text-[var(--text-muted)] mt-0.5">{subtitle}</p>}
      </div>
      {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}

export function Toast({ message }) {
  if (!message) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 bg-[#111111] text-white px-4 py-3 rounded-[var(--radius-control)] shadow-[var(--shadow-overlay)] border border-[#2A2429] text-[13px] font-bold flex items-center gap-2.5"
    >
      <span className="w-2 h-2 rounded-full bg-[var(--success)] shrink-0" />
      <span>{message}</span>
    </div>
  );
}
