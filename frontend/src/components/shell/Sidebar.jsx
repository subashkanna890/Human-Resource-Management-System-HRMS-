import React from 'react';
import { ChevronDown, ChevronRight, LayoutDashboard, X } from 'lucide-react';

export default function Sidebar({
  user,
  t,
  sections,
  activeApp,
  navigateTo,
  expandedGroups,
  setExpandedGroups,
  payrollMenuOpen,
  setPayrollMenuOpen,
  payrollSection,
  setPayrollSection,
  setTargetEmpId,
  mobileOpen,
  onCloseMobile,
}) {
  const initials = (user?.name || 'U')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  const profileBlock = (
    <div className="px-4 pt-5 pb-4 flex items-center gap-3 shrink-0">
      <div className="w-11 h-11 rounded-full bg-[#0078D4] text-white font-semibold text-[15px] flex items-center justify-center shrink-0">
        {initials}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[14px] font-semibold text-[var(--ink)] truncate leading-snug">
          {user?.name || 'User'}
        </div>
        <div className="text-[12px] text-[var(--text-muted)] truncate leading-snug">
          {user?.email || ''}
        </div>
        <button
          type="button"
          onClick={() => {
            setTargetEmpId(user?.employee_id || 1);
            navigateTo('employees');
          }}
          className="text-[12px] font-medium text-[var(--brand-link,#0078D4)] hover:underline mt-0.5 cursor-pointer"
        >
          View my profile
        </button>
      </div>
    </div>
  );

  const navContent = (
    <nav className="flex-1 min-h-0 px-3 pb-4 space-y-0.5 overflow-y-auto nx-scroll text-[14px]" aria-label="Main navigation">
      <button
        type="button"
        onClick={() => navigateTo('home')}
        className={`ax-fluent-nav-item w-full text-left px-3 flex items-center gap-3 cursor-pointer ${
          activeApp === 'home' ? 'active' : ''
        }`}
      >
        <LayoutDashboard className="w-[18px] h-[18px] shrink-0" strokeWidth={1.65} />
        <span className="truncate">{t.dashboard}</span>
      </button>

      {sections.map((sec) => {
        const allowed = user?.allowed_modules;
        const suiteIds = ['appraisals', 'shift_planning', 'helpdesk_assets', 'announcements'];
        const visibleItems = allowed
          ? sec.items.filter((it) => allowed.includes(it.id) || suiteIds.includes(it.id))
          : sec.items;
        if (visibleItems.length === 0) return null;

        const sectionLabel =
          sec.id === 'core'
            ? t.workforce
            : sec.id === 'time'
              ? t.timeAttendance
              : sec.id === 'comp'
                ? t.payrollCompliance
                : sec.id === 'suite'
                  ? t.employeeExperience
                  : t.administration;

        return (
          <div key={sec.id} className="pt-3.5">
            <button
              type="button"
              onClick={() => setExpandedGroups((g) => ({ ...g, [sec.id]: !g[sec.id] }))}
              className="w-full flex items-center justify-between px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)] hover:text-[var(--ink)] transition-colors cursor-pointer"
            >
              <span>{sectionLabel}</span>
              {expandedGroups[sec.id] ? (
                <ChevronDown className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
              )}
            </button>

            {expandedGroups[sec.id] && (
              <div className="mt-0.5 space-y-0.5">
                {visibleItems.map((item) => {
                  const isPayroll = item.id === 'payroll';
                  return (
                    <div key={item.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setTargetEmpId(null);
                          if (isPayroll && activeApp === 'payroll') {
                            setPayrollMenuOpen((v) => !v);
                          } else {
                            if (isPayroll) setPayrollMenuOpen(true);
                            navigateTo(item.id);
                          }
                        }}
                        className={`ax-fluent-nav-item w-full text-left px-3 flex items-center justify-between gap-2 cursor-pointer ${
                          activeApp === item.id ? 'active' : ''
                        }`}
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <item.icon className="w-[18px] h-[18px] shrink-0" strokeWidth={1.65} />
                          <span className="truncate">{t[item.id] || item.label}</span>
                        </span>
                        {isPayroll && (
                          payrollMenuOpen
                            ? <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" />
                            : <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-70" />
                        )}
                      </button>

                      {isPayroll && payrollMenuOpen && (
                        <div className="mt-0.5 ml-6 pl-2.5 space-y-0.5">
                          {[
                            { id: 'overview', label: t.overview || 'Overview' },
                            { id: 'work_entries', label: t.workEntries || 'Work Entries' },
                            { id: 'pay_runs', label: t.payRuns || 'Pay Runs' },
                            { id: 'payslips', label: t.payslips || 'Payslips' },
                            { id: 'reports', label: t.reports || 'Reports' },
                            { id: 'settings', label: t.settings || 'Settings' },
                          ].map((sub) => {
                            const subActive = activeApp === 'payroll' && payrollSection === sub.id;
                            return (
                              <button
                                key={sub.id}
                                type="button"
                                onClick={() => {
                                  setPayrollSection(sub.id);
                                  navigateTo('payroll');
                                }}
                                className={`w-full text-left px-2.5 py-1.5 rounded-[4px] text-[13px] transition-colors cursor-pointer ${
                                  subActive
                                    ? 'font-semibold text-[#0078D4] bg-[var(--brand-soft)]'
                                    : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink)]'
                                }`}
                              >
                                {sub.label}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );

  return (
    <>
      {/* Mobile Slide-out Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex ax-fade-in">
          <div className="fixed inset-0 bg-[var(--overlay)]" onClick={onCloseMobile} />
          <aside className="ax-fluent-sidebar relative w-[260px] max-w-[85vw] flex flex-col h-full overflow-hidden z-10 shadow-[var(--shadow-overlay)]">
            <div className="h-[48px] px-4 flex items-center justify-between bg-[#0078D4] text-white shrink-0">
              <span className="text-[15px] font-semibold">aixohr</span>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation"
                className="w-8 h-8 rounded-[4px] hover:bg-white/15 flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>
            {profileBlock}
            {navContent}
          </aside>
        </div>
      )}

      {/* Desktop Borderless Fluent Sidebar (~240px, same #F5F5F5 background as page) */}
      <aside className="ax-fluent-sidebar hidden lg:flex flex-col w-[240px] shrink-0 h-full overflow-hidden">
        {profileBlock}
        {navContent}
      </aside>
    </>
  );
}
