import React from 'react';

export default function PageHeader({
  title,
  subtitle,
  quickActions = [],
  tabs,
  className = '',
}) {
  return (
    <div className={`space-y-4 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[24px] font-semibold text-[var(--ink,#1B1B1B)] leading-tight tracking-[-0.01em]">
            {title}
          </h1>
          {subtitle && (
            <p className="text-[13px] text-[var(--text-muted,#616161)] mt-1">
              {subtitle}
            </p>
          )}
        </div>

        {quickActions.length > 0 && (
          <div className="flex flex-wrap items-center gap-4">
            {quickActions.map((act, idx) => {
              const Icon = act.icon;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={act.onClick}
                  className="inline-flex items-center gap-2.5 text-left group cursor-pointer"
                >
                  {Icon && (
                    <span className="w-9 h-9 rounded-full bg-[var(--brand-soft,#EBF3FC)] text-[#0078D4] flex items-center justify-center shrink-0 group-hover:bg-[#0078D4] group-hover:text-white transition-colors">
                      <Icon className="w-[18px] h-[18px]" strokeWidth={1.75} />
                    </span>
                  )}
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold text-[var(--ink,#1B1B1B)] leading-tight group-hover:text-[#0078D4] transition-colors">
                      {act.label}
                    </span>
                    {act.sub && (
                      <span className="block text-[11px] text-[var(--text-muted,#616161)] leading-tight mt-0.5">
                        {act.sub}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {tabs}
    </div>
  );
}
