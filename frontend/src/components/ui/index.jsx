import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';

/**
 * Shared aixohr Design System UI Library (Fluent #0078D4 Style)
 * Primary: #0078D4, Hover: #106EBE
 * Surfaces: #F5F5F5 page background, #FFFFFF cards, #1B1B1B primary text, #616161 secondary, #E5E5E5 borders
 * Radii: cards 8px, buttons & inputs 4px
 */

const BUTTON_VARIANTS = {
  primary:
    'bg-[var(--brand-btn,#0078D4)] text-white border border-[var(--brand-btn,#0078D4)] hover:bg-[var(--brand-btn-hover,#106EBE)] hover:border-[var(--brand-btn-hover,#106EBE)]',
  secondary:
    'bg-[var(--bg-card,#FFFFFF)] border border-[var(--border-strong,#D1D1D1)] text-[var(--ink,#1B1B1B)] hover:border-[var(--brand-btn,#0078D4)] hover:text-[var(--brand-link,#0078D4)] hover:bg-[var(--bg-soft,#F0F0F0)]',
  ghost:
    'bg-transparent border border-transparent text-[var(--text-muted,#616161)] hover:bg-[var(--bg-soft,#F0F0F0)] hover:text-[var(--ink,#1B1B1B)]',
  destructive:
    'bg-[#C42B1C] border border-[#C42B1C] text-white hover:bg-[#A4262C] hover:border-[#A4262C]',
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
    sm: 'min-h-[32px] px-3 text-[13px] rounded-[4px]',
    md: 'min-h-[36px] px-4 text-[14px] rounded-[4px]',
    lg: 'min-h-[40px] px-5 text-[14px] rounded-[4px]',
    icon: 'min-h-[32px] min-w-[32px] p-0 rounded-[4px]',
  };
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 font-semibold leading-none transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[#0078D4] focus-visible:outline-offset-2 ${BUTTON_VARIANTS[variant] || BUTTON_VARIANTS.primary} ${sizes[size] || sizes.md} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function Card({ className = '', hover = false, children, ...props }) {
  return (
    <div
      className={`bg-[var(--bg-card,#FFFFFF)] border border-[var(--border,#E5E5E5)] rounded-[8px] shadow-[var(--shadow-card)] ${hover ? 'hover:border-[var(--border-strong,#D1D1D1)] hover:shadow-[var(--shadow-hover)] transition-shadow duration-150' : ''} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CollapsibleCard({
  icon: Icon,
  title,
  description,
  defaultOpen = true,
  headerRight,
  className = '',
  bodyClassName = '',
  children,
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div
      className={`bg-[var(--bg-card,#FFFFFF)] border border-[var(--border,#E5E5E5)] rounded-[8px] shadow-[var(--shadow-card)] overflow-hidden ${className}`}
    >
      <div className="px-5 py-4 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex-1 min-w-0 flex items-center gap-3.5 text-left cursor-pointer group"
        >
          {Icon && (
            <div className="w-9 h-9 rounded-full bg-[var(--brand-soft,#EBF3FC)] text-[var(--brand-btn,#0078D4)] flex items-center justify-center shrink-0">
              <Icon className="w-[18px] h-[18px]" strokeWidth={1.75} />
            </div>
          )}
          <div className="min-w-0">
            <h3 className="text-[16px] font-semibold text-[var(--ink,#1B1B1B)] leading-snug group-hover:text-[var(--brand-link,#0078D4)] transition-colors">
              {title}
            </h3>
            {description && (
              <p className="text-[12px] text-[var(--text-muted,#616161)] mt-0.5 leading-snug">
                {description}
              </p>
            )}
          </div>
        </button>
        <div className="flex items-center gap-2 shrink-0">
          {headerRight}
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? `Collapse ${title}` : `Expand ${title}`}
            className="w-8 h-8 rounded-[4px] flex items-center justify-center text-[var(--text-muted,#616161)] hover:bg-[var(--bg-soft,#F0F0F0)] hover:text-[var(--ink,#1B1B1B)] cursor-pointer transition-colors"
          >
            {open ? <ChevronUp className="w-4 h-4" strokeWidth={1.75} /> : <ChevronDown className="w-4 h-4" strokeWidth={1.75} />}
          </button>
        </div>
      </div>
      {open && (
        <div className={`px-5 pb-5 pt-2 border-t border-[var(--border,#E5E5E5)] ${bodyClassName}`}>
          {children}
        </div>
      )}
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

const ACCENT_ICON_STYLE = {
  magenta: { bg: 'var(--brand-soft, #EBF3FC)', fg: 'var(--brand-btn, #0078D4)' },
  orange: { bg: 'var(--warning-soft, #FFF4EC)', fg: '#C2410C' },
  gold: { bg: 'var(--brand-gold-soft, #FFF4CE)', fg: '#92400E' },
  ink: { bg: 'var(--bg-soft, #F0F0F0)', fg: 'var(--ink, #1B1B1B)' },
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
  const iconStyle = ACCENT_ICON_STYLE[accent] || ACCENT_ICON_STYLE.magenta;

  return (
    <Comp
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`group relative overflow-hidden border rounded-[8px] p-5 text-left flex items-start justify-between gap-4 transition-colors duration-150 ${
        onClick ? 'hover:border-[var(--brand-btn,#0078D4)] cursor-pointer' : ''
      } ${className}`}
      style={{
        backgroundColor: 'var(--bg-card)',
        borderColor: featured ? 'var(--brand-btn)' : 'var(--border-primary)',
        boxShadow: 'var(--shadow-card)',
      }}
    >
      {featured && (
        <span
          aria-hidden="true"
          className="absolute top-0 left-0 right-0 h-[3px] bg-[#0078D4]"
        />
      )}
      <div className="min-w-0">
        <div
          className="text-[12px] font-semibold leading-tight"
          style={{ color: 'var(--text-secondary)' }}
        >
          {label}
        </div>
        <div
          className="text-[28px] sm:text-[30px] font-semibold mt-2 tabular-nums leading-none tracking-[-0.02em]"
          style={{ color: 'var(--text-primary)' }}
        >
          {shownValue}
        </div>
        {sub && (
          <div
            className="text-[12px] mt-2 leading-snug"
            style={{ color: 'var(--text-secondary)' }}
          >
            {sub}
          </div>
        )}
      </div>
      {Icon && (
        <div
          className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
          style={{ backgroundColor: iconStyle.bg, color: iconStyle.fg }}
        >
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
    wrap: 'bg-[var(--brand-soft,#EBF3FC)] text-[var(--brand-link,#0078D4)] border-[#0078D4]/25',
    dot: 'bg-[#0078D4]',
  },
  gold: {
    wrap: 'bg-[var(--warning-soft,#FFF4EC)] text-[#9A3412] border-[#F97316]/30',
    dot: 'bg-[#C2410C]',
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
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[4px] border text-[11px] font-semibold leading-tight whitespace-nowrap ${t.wrap} ${className}`}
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
        <label htmlFor={htmlFor} className="block text-[13px] font-semibold text-[var(--ink)]">
          {label}
        </label>
      )}
      {children}
      {error && <p className="text-[12px] font-semibold text-[var(--danger-text)]">{error}</p>}
      {!error && hint && <p className="text-[12px] text-[var(--text-muted)]">{hint}</p>}
    </div>
  );
}

const CONTROL_BASE =
  'w-full min-h-[36px] px-3 py-1.5 rounded-[4px] border border-[var(--border-strong,#D1D1D1)] bg-[var(--bg-input,#FFFFFF)] text-[14px] text-[var(--ink,#1B1B1B)] placeholder:text-[var(--text-muted,#616161)] focus:outline-none focus:border-[#0078D4] focus:ring-1 focus:ring-[#0078D4] disabled:opacity-60 disabled:bg-[var(--bg-subtle)] transition-colors duration-150';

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
  return <textarea rows={rows} className={`${CONTROL_BASE} min-h-[84px] ${className}`} {...props} />;
}

export function TableWrap({ className = '', children }) {
  return <div className={`ax-table-wrap shadow-[var(--shadow-card)] rounded-[8px] ${className}`}>{children}</div>;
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
      className="fixed inset-0 z-50 bg-[var(--overlay)] backdrop-blur-[4px] flex items-center justify-center p-4 ax-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`bg-[var(--bg-card,#FFFFFF)] border border-[var(--border)] rounded-[8px] shadow-[var(--shadow-overlay)] w-full ${maxWidth} max-h-[90dvh] flex flex-col overflow-hidden text-[var(--ink)] ax-modal-in`}
      >
        {(title || onClose) && (
          <div className="px-5 py-4 border-b border-[var(--border)] flex items-start justify-between gap-4 shrink-0">
            <div>
              {title && <h3 className="text-[16px] font-semibold text-[var(--ink)] leading-snug">{title}</h3>}
              {subtitle && <p className="text-[12px] text-[var(--text-muted)] mt-0.5">{subtitle}</p>}
            </div>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close dialog"
                className="min-w-[32px] min-h-[32px] rounded-[4px] flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--bg-soft)] hover:text-[var(--ink)] cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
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
    <div className="fixed inset-0 z-50 flex justify-end bg-[var(--overlay)] backdrop-blur-[3px] ax-fade-in">
      <div className="flex-1" onClick={onClose} />
      <aside className={`w-full ${width} h-full bg-[var(--bg-card,#FFFFFF)] border-l border-[var(--border)] shadow-[var(--shadow-overlay)] flex flex-col overflow-hidden`}>
        <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between gap-4 shrink-0">
          <h3 className="text-[16px] font-semibold text-[var(--ink)]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="min-w-[32px] min-h-[32px] rounded-[4px] flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--bg-soft)] hover:text-[var(--ink)] cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto nx-scroll">{children}</div>
      </aside>
    </div>
  );
}

export function Tabs({ items = [], activeId, onChange, className = '' }) {
  return (
    <nav
      className={`flex flex-nowrap items-center gap-6 overflow-x-auto overflow-y-hidden nx-scroll border-b border-[var(--border)] ${className}`}
      role="tablist"
    >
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
            className={`shrink-0 whitespace-nowrap inline-flex items-center gap-2 py-2.5 px-0.5 text-[14px] border-b-2 -mb-[1px] transition-colors cursor-pointer ${
              active
                ? 'border-[#0078D4] text-[var(--ink)] font-semibold'
                : 'border-transparent text-[var(--text-muted)] font-normal hover:text-[var(--ink)] hover:border-[var(--border-strong)]'
            }`}
          >
            {Icon && <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#0078D4]' : ''}`} strokeWidth={1.75} />}
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

export function Pagination({ page, totalPages, summary, onPageChange }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-[12px] text-[var(--text-muted)]">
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

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="py-10 px-6 text-center flex flex-col items-center justify-center gap-2.5">
      {Icon && (
        <div className="w-11 h-11 rounded-full bg-[var(--brand-soft,#EBF3FC)] text-[#0078D4] flex items-center justify-center">
          <Icon className="w-5 h-5" strokeWidth={1.75} />
        </div>
      )}
      <p className="text-[14px] font-semibold text-[var(--ink)]">{title}</p>
      {description && <p className="text-[12px] text-[var(--text-muted)] max-w-sm">{description}</p>}
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}

export function Skeleton({ className = 'h-4 w-full' }) {
  return <div className={`animate-pulse rounded-[4px] bg-[var(--bg-soft)] ${className}`} />;
}

export function SectionHeader({ title, subtitle, action, className = '' }) {
  return (
    <div className={`flex flex-wrap items-center justify-between gap-4 ${className}`}>
      <div>
        <h2 className="text-[18px] font-semibold text-[var(--ink)] leading-snug">{title}</h2>
        {subtitle && <p className="text-[13px] text-[var(--text-muted)] mt-0.5">{subtitle}</p>}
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
      className="fixed bottom-5 right-5 z-50 bg-[#1B1B1B] text-white px-4 py-2.5 rounded-[4px] shadow-[var(--shadow-overlay)] border border-white/15 text-[13px] font-semibold flex items-center gap-2.5 ax-modal-in"
    >
      <span className="w-2 h-2 rounded-full bg-[#38BDF8] shrink-0" />
      <span>{message}</span>
    </div>
  );
}
