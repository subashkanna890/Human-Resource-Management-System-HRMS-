import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';

/**
 * Shared aixohr Design System UI Library
 * Original AixoHR identity: Pink #D41473, Orange #FF5C16, Gold #FFB800,
 * calm #F7F8FA light canvas, #FFFFFF surfaces, and #101014 dark surfaces.
 */

const BUTTON_VARIANTS = {
  primary:
    'text-white border border-transparent [background:var(--brand-gradient-btn)] shadow-[0_8px_20px_-8px_rgba(212,20,115,0.45)] hover:-translate-y-[2px] hover:shadow-[0_12px_26px_-8px_rgba(212,20,115,0.55)] hover:brightness-105',
  secondary:
    'bg-[var(--bg)] border border-[var(--border-strong)] text-[var(--ink)] hover:border-[#D41473] hover:text-[#D41473] hover:bg-[var(--bg-soft)] hover:-translate-y-[1px]',
  ghost:
    'bg-transparent border border-transparent text-[var(--text-muted)] hover:bg-[var(--bg-soft)] hover:text-[var(--ink)]',
  destructive:
    'bg-[#DC2626] border border-[#DC2626] text-white hover:bg-[#B91C1C] hover:border-[#B91C1C] hover:-translate-y-[1px]',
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
    sm: 'min-h-[36px] px-3.5 text-xs rounded-[8px]',
    md: 'min-h-[42px] px-5 text-[13.5px] rounded-[10px]',
    lg: 'min-h-[48px] px-7 text-[14px] rounded-[10px]',
    icon: 'min-h-[40px] min-w-[40px] p-0 rounded-[10px]',
  };
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 font-bold leading-none transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none focus-visible:outline-2 focus-visible:outline-[#D41473] focus-visible:outline-offset-2 ${BUTTON_VARIANTS[variant] || BUTTON_VARIANTS.primary} ${sizes[size] || sizes.md} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function Card({ className = '', hover = false, children, ...props }) {
  return (
    <div
      className={`bg-[var(--bg)] border border-[var(--border)] rounded-[16px] shadow-[var(--shadow-card)] ${hover ? 'hover:border-[#D41473]/50 hover:shadow-[var(--shadow-hover)] hover:-translate-y-[2px] transition-all duration-200' : ''} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

function useAnimatedValue(rawValue) {
  const isPureNumber = typeof rawValue === 'number' && Number.isFinite(rawValue);
  const [display, setDisplay] = useState(isPureNumber ? 0 : rawValue);

  useEffect(() => {
    if (!isPureNumber) {
      setDisplay(rawValue);
      return;
    }
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced || rawValue === 0) {
      setDisplay(rawValue);
      return;
    }
    const start = performance.now();
    const duration = 500;
    let raf = 0;
    const tick = (now) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(Math.round(rawValue * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [rawValue, isPureNumber]);

  return isPureNumber ? display : rawValue;
}

const ACCENT_ICON_BG = {
  magenta: '#D41473',
  orange: '#FF5C16',
  gold: '#FFB800',
  ink: '#101014',
};

export function KpiCard({
  label,
  value,
  sub,
  icon: Icon,
  accent = 'magenta',
  featured = false,
  onClick,
  className = '',
}) {
  const Comp = onClick ? 'button' : 'div';
  const shownValue = useAnimatedValue(value);
  const iconBg = ACCENT_ICON_BG[accent] || '#D41473';
  const iconColor = accent === 'gold' ? '#101014' : '#FFFFFF';

  return (
    <Comp
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`group relative overflow-hidden border rounded-[16px] p-5 sm:p-6 text-left flex items-start justify-between gap-4 transition-all duration-200 ${
        featured
          ? 'bg-[#101014] border-[#101014] text-white shadow-[0_14px_30px_-14px_rgba(16,16,20,0.45)]'
          : 'bg-[var(--bg)] border-[var(--border)] text-[var(--ink)] shadow-[var(--shadow-card)]'
      } ${
        onClick
          ? 'hover:border-[#D41473] hover:shadow-[var(--shadow-hover)] hover:-translate-y-[2px] cursor-pointer'
          : ''
      } ${className}`}
    >
      {featured && (
        <span
          aria-hidden="true"
          className="absolute top-0 left-0 right-0 h-1"
          style={{ background: 'linear-gradient(90deg, #D41473, #FF5C16, #FFB800)' }}
        />
      )}
      <div className="min-w-0">
        <div
          className={`text-[11px] font-bold uppercase tracking-[0.1em] leading-tight ${
            featured ? 'text-white/60' : 'text-[var(--text-muted)]'
          }`}
        >
          {label}
        </div>
        <div
          className={`text-[32px] sm:text-[36px] font-extrabold mt-2.5 tabular-nums leading-none tracking-[-0.03em] ${
            featured ? 'text-white' : 'text-[var(--ink)]'
          }`}
        >
          {shownValue}
        </div>
        {sub && (
          <div
            className={`text-[12px] font-medium mt-2.5 leading-snug ${
              featured ? 'text-white/65' : 'text-[var(--text-muted)]'
            }`}
          >
            {sub}
          </div>
        )}
      </div>
      {Icon && (
        <div
          className="w-11 h-11 rounded-[12px] flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105"
          style={{ backgroundColor: iconBg, color: iconColor }}
        >
          <Icon className="w-5 h-5" strokeWidth={1.85} />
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
    wrap: 'bg-[var(--brand-magenta-soft)] text-[var(--brand-magenta)] border-[#D41473]/25',
    dot: 'bg-[#D41473]',
  },
  gold: {
    wrap: 'bg-[var(--brand-gold-soft)] text-[#92400E] border-[#FFB800]/50',
    dot: 'bg-[#FFB800]',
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
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold leading-none whitespace-nowrap ${t.wrap} ${className}`}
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
        <label htmlFor={htmlFor} className="block text-[12px] font-semibold text-[var(--ink)] tracking-[0.01em]">
          {label}
        </label>
      )}
      {children}
      {error && <p className="text-[12px] font-semibold text-[var(--danger-text)]">{error}</p>}
      {!error && hint && <p className="text-[12px] font-medium text-[var(--text-muted)]">{hint}</p>}
    </div>
  );
}

const CONTROL_BASE =
  'w-full min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border)] bg-[var(--bg)] text-[14px] font-medium text-[var(--ink)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#D41473] focus:shadow-[var(--focus-ring-soft)] disabled:opacity-60 disabled:bg-[var(--bg-subtle)] transition-all duration-150';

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
  return <div className={`ax-table-wrap shadow-[var(--shadow-card)] ${className}`}>{children}</div>;
}

export function Modal({ open = true, title, subtitle, onClose, maxWidth = 'max-w-lg', children }) {
  useEffect(() => {
    if (!open || !onClose) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 bg-[var(--overlay)] backdrop-blur-[10px] flex items-center justify-center p-4 ax-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`bg-[var(--bg)] border border-[var(--border)] rounded-[22px] shadow-[var(--shadow-overlay)] w-full ${maxWidth} max-h-[90dvh] flex flex-col overflow-hidden text-[var(--ink)] ax-modal-in`}
      >
        {(title || onClose) && (
          <div className="px-6 py-4 border-b border-[var(--border)] flex items-start justify-between gap-4 shrink-0">
            <div>
              {title && <h3 className="text-[18px] font-bold text-[var(--ink)] leading-snug tracking-tight">{title}</h3>}
              {subtitle && <p className="text-[12.5px] font-medium text-[var(--text-muted)] mt-0.5">{subtitle}</p>}
            </div>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close dialog"
                className="min-w-[36px] min-h-[36px] rounded-[10px] flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--bg-soft)] hover:text-[var(--ink)] cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" strokeWidth={1.75} />
              </button>
            )}
          </div>
        )}
        <div className="overflow-y-auto nx-scroll flex-1">{children}</div>
      </div>
    </div>
  );
}

export function Drawer({ open, title, onClose, width = 'max-w-2xl', children }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[var(--overlay)] backdrop-blur-[6px] ax-fade-in">
      <div className="flex-1" onClick={onClose} />
      <aside className={`w-full ${width} h-full bg-[var(--bg)] border-l border-[var(--border)] shadow-[var(--shadow-overlay)] flex flex-col overflow-hidden`}>
        <div className="px-6 py-4 border-b border-[var(--border)] flex items-center justify-between gap-4 shrink-0">
          <h3 className="text-[18px] font-bold text-[var(--ink)] tracking-tight">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="min-w-[36px] min-h-[36px] rounded-[10px] flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--bg-soft)] hover:text-[var(--ink)] cursor-pointer"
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
    <nav className={`flex flex-nowrap items-center gap-1.5 overflow-x-auto nx-scroll ${className}`} role="tablist">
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
            className={`shrink-0 whitespace-nowrap inline-flex items-center gap-2 min-h-[38px] px-4 rounded-[10px] text-[13px] font-semibold transition-all duration-200 cursor-pointer border ${
              active
                ? 'bg-[#D41473] text-white border-[#D41473] font-bold'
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
        <div className="w-12 h-12 rounded-[14px] bg-[var(--brand-magenta-soft)] text-[#D41473] flex items-center justify-center">
          <Icon className="w-6 h-6" strokeWidth={1.75} />
        </div>
      )}
      <p className="text-[14px] font-medium text-[var(--text-muted)]">{title}</p>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}

export function Skeleton({ className = 'h-4 w-full' }) {
  return <div className={`animate-pulse rounded-[10px] bg-[var(--bg-soft)] ${className}`} />;
}

export function SectionHeader({ title, subtitle, action, className = '' }) {
  return (
    <div className={`flex flex-wrap items-center justify-between gap-4 ${className}`}>
      <div>
        <h2 className="text-[20px] font-bold text-[var(--ink)] leading-snug tracking-tight">{title}</h2>
        {subtitle && <p className="text-[13.5px] font-medium text-[var(--text-muted)] mt-0.5">{subtitle}</p>}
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
      className="fixed bottom-5 right-5 z-50 bg-[#101014] text-white px-4 py-3 rounded-[12px] shadow-[var(--shadow-overlay)] border border-white/12 text-[13px] font-semibold flex items-center gap-2.5 ax-modal-in"
    >
      <span className="w-2 h-2 rounded-full bg-[#4ADE80] shrink-0" />
      <span>{message}</span>
    </div>
  );
}
