import Logo from './components/Logo';
import { AixoBrandIntro, AixoBusyLoader, AixoSideLogo } from './components/AixoMotion';
import PasswordDialog from './components/PasswordDialog';
import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { activeCompanyId, saveCompanyId, scopeToCompany } from './utils/companyScope';
import {
  Users, Clock, CalendarDays, Wallet, Briefcase, Receipt,
  Timer, UserMinus, Building2, Globe, LogOut,
  ChevronDown, ChevronRight, ChevronLeft, User, Settings, X, ArrowLeft,
  Search, Bell, LayoutDashboard, Monitor, Sun, Moon,
  KeyRound, Menu, Award, Headphones, Megaphone, CalendarClock,
} from 'lucide-react';
import { api, subscribeApiBusy } from './api';
import { UI_TRANSLATIONS } from './i18n';
import OdooWebsitePortal from './components/OdooWebsitePortal';
import EmployeesModule from './views/EmployeesModule';
import AttendanceDevicesModule from './views/AttendanceDevicesModule';
import TimeOffModule from './views/TimeOffModule';
import PayrollWorkEntriesModule from './views/PayrollWorkEntriesModule';
import HrOperationsModules from './views/HrOperationsModules';
import SettingsModule from './views/SettingsModule';
import RoleDashboard from './views/RoleDashboard';
import HrEnterpriseSuiteModule from './views/HrEnterpriseSuiteModule';
import HrDesk from './views/HrDesk';
import AttendanceSystray from './components/AttendanceSystray';
import { Button, Modal, Toast } from './components/ui';

const MODULE_META = {
  home: { name: 'Dashboard', icon: LayoutDashboard },
  employees: { name: 'Employees', icon: Users },
  attendance: { name: 'Attendances', icon: Clock },
  timeoff: { name: 'Time Off', icon: CalendarDays },
  payroll: { name: 'Payroll & Work Entries', icon: Wallet },
  recruitment: { name: 'Recruitment', icon: Briefcase },
  expenses: { name: 'Expenses', icon: Receipt },
  timesheets_fleet: { name: 'Timesheets & Fleet', icon: Timer },
  separation: { name: 'Separation & EOSB', icon: UserMinus },
  appraisals: { name: 'Appraisals & Goals', icon: Award },
  shift_planning: { name: 'Shift Planning', icon: CalendarClock },
  helpdesk_assets: { name: 'Helpdesk & Assets', icon: Headphones },
  announcements: { name: 'Announcements', icon: Megaphone },
  companies: { name: 'Multi-Country Setup', icon: Building2 },
  settings: { name: 'Settings', icon: Settings },
  hr_requests: { name: 'Requests & Loans', icon: Wallet },
  hr_hiring: { name: 'Interviews', icon: CalendarClock },
  hr_onboarding: { name: 'Onboarding & Documents', icon: Users },
  hr_training: { name: 'Training', icon: Award },
  hr_setup: { name: 'Company Set-up', icon: Building2 },
  hr_settlement: { name: 'Settlement & Bank File', icon: Wallet },
};

// Open to every role unless it lists the roles that may see it.
const DESK_ITEMS = [
  { id: 'hr_requests', label: 'Requests & Loans', icon: Wallet },
  { id: 'hr_onboarding', label: 'Onboarding & Documents', icon: Users },
  { id: 'hr_training', label: 'Training', icon: Award },
  { id: 'hr_hiring', label: 'Interviews', icon: CalendarClock, roles: ['hr_admin', 'system_admin', 'manager'] },
  { id: 'hr_settlement', label: 'Settlement & Bank File', icon: Wallet, roles: ['hr_admin', 'system_admin'] },
  { id: 'hr_setup', label: 'Company Set-up', icon: Building2, roles: ['hr_admin', 'system_admin'] },
];
const forRole = (items, role) => items.filter((it) => !it.roles || it.roles.includes(role));

const SIDEBAR_SECTIONS = [
  {
    id: 'core',
    label: 'Workforce',
    items: [
      { id: 'employees', label: 'Employees', icon: Users },
      { id: 'recruitment', label: 'Recruitment', icon: Briefcase },
    ],
  },
  {
    id: 'time',
    label: 'Time & Attendance',
    items: [
      { id: 'attendance', label: 'Attendances', icon: Clock },
      { id: 'timeoff', label: 'Time Off', icon: CalendarDays },
      { id: 'timesheets_fleet', label: 'Timesheets & Fleet', icon: Timer },
    ],
  },
  {
    id: 'comp',
    label: 'Payroll & Compliance',
    items: [
      { id: 'payroll', label: 'Payroll & Work Entries', icon: Wallet },
      { id: 'expenses', label: 'Expenses', icon: Receipt },
      { id: 'separation', label: 'Separation & EOSB', icon: UserMinus },
    ],
  },
  {
    id: 'suite',
    label: 'Employee Experience',
    items: [
      { id: 'appraisals', label: 'Appraisals & Goals', icon: Award },
      { id: 'shift_planning', label: 'Shift Planning', icon: CalendarClock },
      { id: 'helpdesk_assets', label: 'Helpdesk & Assets', icon: Headphones },
      { id: 'announcements', label: 'Announcements', icon: Megaphone },
    ],
  },
  { id: 'desk', label: 'HR Desk', items: DESK_ITEMS },
  {
    id: 'admin',
    label: 'Administration',
    items: [
      { id: 'companies', label: 'Companies', icon: Building2 },
      { id: 'settings', label: 'System Settings & RBAC', icon: Settings },
    ],
  },
];

const WORLD_LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'ta', label: 'தமிழ் (Tamil)' },
  { code: 'ml', label: 'മലയാളം (Malayalam)' },
  { code: 'hi', label: 'हिन्दी (Hindi)' },
  { code: 'ar', label: 'العربية (Arabic)' },
  { code: 'es', label: 'Español (Spanish)' },
  { code: 'fr', label: 'Français (French)' },
  { code: 'de', label: 'Deutsch (German)' },
  { code: 'zh', label: '中文 (Chinese)' },
  { code: 'ja', label: '日本語 (Japanese)' },
  { code: 'pt', label: 'Português (Portuguese)' },
  { code: 'ru', label: 'Русский (Russian)' },
];

export default function App() {
  const [user, setUser] = useState(() => {
    try {
      const token = localStorage.getItem('nx_token');
      const saved = localStorage.getItem('nx_user');
      return token && saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [activeApp, setActiveApp] = useState(() => {
    try {
      return localStorage.getItem('nx_active_app') || 'home';
    } catch {
      return 'home';
    }
  });
  const [payrollSection, setPayrollSection] = useState(() => {
    try {
      return localStorage.getItem('nx_payroll_section') || 'overview';
    } catch {
      return 'overview';
    }
  });
  const [payrollMenuOpen, setPayrollMenuOpen] = useState(true);
  const [navHistory, setNavHistory] = useState([]);
  const [company, setCompany] = useState(activeCompanyId);
  const [lang, setLang] = useState(() => {
    try {
      return localStorage.getItem('nx_lang') || 'en';
    } catch {
      return 'en';
    }
  });
  const [themeMode, setThemeMode] = useState(() => localStorage.getItem('nexus_theme') || 'light'); // system | light | dark
  const [allData, setData] = useState(null);
  const data = useMemo(() => scopeToCompany(allData, company), [allData, company]);
  const selectCompany = (id) => {
    saveCompanyId(id);
    setCompany(Number(id) || 0);
  };
  const [toast, setToast] = useState('');
  const [booting, setBooting] = useState(true);
  const [apiBusy, setApiBusy] = useState(false);

  useEffect(() => subscribeApiBusy((busy) => setApiBusy(busy)), []);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [companyMenuOpen, setCompanyMenuOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [emailNotifs, setEmailNotifs] = useState(true);
  const [targetEmpId, setTargetEmpId] = useState(null);
  const [empFilterPreset, setEmpFilterPreset] = useState('all');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState({ core: true, time: true, comp: true, suite: true, admin: true, desk: true });
  const [globalQuery, setGlobalQuery] = useState('');
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const searchRef = useRef(null);
  const notifRef = useRef(null);
  const userMenuRef = useRef(null);
  const companyMenuRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
      if (companyMenuRef.current && !companyMenuRef.current.contains(e.target)) {
        setCompanyMenuOpen(false);
      }
      if (searchRef.current && !searchRef.current.parentElement?.contains(e.target)) {
        setGlobalQuery('');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    try { localStorage.setItem('nx_lang', lang); } catch { /* ignore */ }
    document.documentElement.dir = 'ltr';
    document.documentElement.lang = lang;
  }, [lang]);

  // Persist current module & payroll sub-section so refresh stays on the exact same screen
  useEffect(() => {
    if (user) {
      localStorage.setItem('nx_active_app', activeApp);
      localStorage.setItem('nx_payroll_section', payrollSection);
    }
  }, [user, activeApp, payrollSection]);

  // Silently re-validate stored token against /auth/me on startup
  useEffect(() => {
    const token = localStorage.getItem('nx_token');
    if (!token) return;
    api.me()
      .then((freshUser) => {
        if (freshUser && freshUser.email) {
          localStorage.setItem('nx_user', JSON.stringify(freshUser));
          setUser(freshUser);
        }
      })
      .catch(() => {
        localStorage.removeItem('nx_token');
        localStorage.removeItem('nx_user');
        localStorage.removeItem('nx_active_app');
        localStorage.removeItem('nx_payroll_section');
        setUser(null);
      });
  }, []);

  const themeFrameRef = useRef(0);
  useEffect(() => {
    localStorage.setItem('nexus_theme', themeMode);
    const isDark =
      themeMode === 'dark' ||
      (themeMode === 'system' && window.matchMedia?.('(prefers-color-scheme: dark)').matches);
    const theme = isDark ? 'dark' : 'light';
    const root = document.documentElement;
    cancelAnimationFrame(themeFrameRef.current);
    root.classList.add('theme-switching');
    root.dataset.theme = theme;
    root.classList.toggle('theme-dark', isDark);
    root.style.colorScheme = theme;
    themeFrameRef.current = requestAnimationFrame(() => {
      themeFrameRef.current = requestAnimationFrame(() => {
        root.classList.remove('theme-switching');
      });
    });
    return () => cancelAnimationFrame(themeFrameRef.current);
  }, [themeMode]);

  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === 'nexus_theme' && e.newValue) {
        setThemeMode(e.newValue);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const notify = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  }, []);

  const refresh = useCallback(async () => {
    try {
      // Signed out, only the published job openings are available.
      const res = user ? await api.bootstrap('ALL') : await api.publicJobs();
      setData(res);
    } catch (err) {
      console.error(err);
    } finally {
      setBooting(false);
    }
  }, [user?.email]);

  useEffect(() => {
    refresh();
  }, [user?.email, refresh]);

  const navigateTo = useCallback((nextApp, filterPreset = 'all') => {
    if (nextApp === 'employees') {
      setEmpFilterPreset(filterPreset);
    }
    setMobileNavOpen(false);
    setActiveApp((prev) => {
      if (prev !== nextApp) {
        setNavHistory((h) => [...h, prev]);
      }
      return nextApp;
    });
  }, []);

  const handleBack = useCallback(() => {
    setNavHistory((h) => {
      if (h.length === 0) {
        setActiveApp('home');
        return h;
      }
      const prev = h[h.length - 1];
      setActiveApp(prev);
      return h.slice(0, -1);
    });
  }, []);

  const handleLogin = (loggedUser) => {
    try {
      localStorage.setItem('nx_user', JSON.stringify(loggedUser));
      localStorage.setItem('nx_active_app', 'home');
    } catch { /* ignore storage errors */ }
    setUser(loggedUser);
    setActiveApp('home');
    setNavHistory([]);
    setUserMenuOpen(false);
    setMobileNavOpen(false);
  };

  if (!user) {
    return (
      <>
        <AixoBrandIntro active={booting} />
        <OdooWebsitePortal jobs={data?.jobs || []} onLoginSuccess={handleLogin} />
      </>
    );
  }

  const t = UI_TRANSLATIONS[lang] || UI_TRANSLATIONS.en;
  const currentMeta = MODULE_META[activeApp] || MODULE_META.home;
  const currentTitle = t[activeApp] || currentMeta.name;

  const searchMatches = globalQuery.trim()
    ? [
        ...Object.entries(MODULE_META)
          .filter(([, v]) => v.name.toLowerCase().includes(globalQuery.toLowerCase()))
          .map(([id, v]) => ({ type: 'Module', label: v.name, app: id })),
        ...(data?.employees || [])
          .filter((e) => e.name.toLowerCase().includes(globalQuery.toLowerCase()))
          .slice(0, 5)
          .map((e) => ({ type: 'Employee', label: `${e.name} (${e.employee_code})`, app: 'employees', empId: e.id })),
      ]
    : [];

  const renderSidebarNav = () => (
    <nav className="flex-1 min-h-0 py-4 px-3 space-y-1 overflow-y-auto nx-scroll text-[14px]" aria-label="Main navigation">
      <button
        type="button"
        onClick={() => navigateTo('home')}
        className={`nx-sidebar-item w-full text-left px-3.5 flex items-center gap-3 cursor-pointer ${
          activeApp === 'home' ? 'active' : ''
        }`}
      >
        <LayoutDashboard className="w-5 h-5 shrink-0" strokeWidth={1.75} />
        <span className="truncate">{t.dashboard}</span>
      </button>

      {SIDEBAR_SECTIONS.map((sec) => {
        const allowed = user?.allowed_modules;
        const suiteIds = ['appraisals', 'shift_planning', 'helpdesk_assets', 'announcements'];
        const visibleItems = sec.id === 'desk'
          ? forRole(sec.items, user?.role_key)
          : allowed ? sec.items.filter((it) => allowed.includes(it.id) || suiteIds.includes(it.id)) : sec.items;
        if (visibleItems.length === 0) return null;
        return (
          <div key={sec.id} className="pt-4">
            <button
              type="button"
              onClick={() => setExpandedGroups((g) => ({ ...g, [sec.id]: !g[sec.id] }))}
              className="w-full flex items-center justify-between px-3.5 py-2 text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-[var(--sidebar-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <span>
                {sec.id === 'core'
                  ? t.workforce
                  : sec.id === 'time'
                    ? t.timeAttendance
                    : sec.id === 'comp'
                      ? t.payrollCompliance
                      : sec.id === 'suite'
                        ? t.employeeExperience
                        : sec.id === 'desk' ? sec.label : t.administration}
              </span>
              {expandedGroups[sec.id] ? (
                <ChevronDown className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
              )}
            </button>
            {expandedGroups[sec.id] && (
              <div className="mt-1 space-y-0.5">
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
                        className={`nx-sidebar-item w-full text-left px-3.5 flex items-center justify-between gap-2 cursor-pointer ${
                          activeApp === item.id ? 'active' : ''
                        }`}
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <item.icon className="w-5 h-5 shrink-0" strokeWidth={1.75} />
                          <span className="truncate">{t[item.id] || item.label}</span>
                        </span>
                        {isPayroll && (
                          payrollMenuOpen
                            ? <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-80" />
                            : <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-80" />
                        )}
                      </button>
                      {isPayroll && payrollMenuOpen && (
                        <div className="mt-1 ml-5 pl-3 border-l border-[var(--sidebar-border)] space-y-0.5">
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
                                className={`w-full text-left px-3 py-1.5 rounded-[8px] text-[13px] transition-colors cursor-pointer ${
                                  subActive
                                    ? 'font-bold bg-[var(--bg-selected)] text-[var(--text-link)]'
                                    : 'font-medium text-[var(--sidebar-muted)] hover:bg-[var(--sidebar-hover)] hover:text-[var(--sidebar-text)]'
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

  const allowedNavItems = SIDEBAR_SECTIONS.flatMap((sec) => {
    const allowed = user?.allowed_modules;
    const suiteIds = ['appraisals', 'shift_planning', 'helpdesk_assets', 'announcements'];
    if (sec.id === 'desk') return forRole(sec.items, user?.role_key);
    return allowed ? sec.items.filter((it) => allowed.includes(it.id) || suiteIds.includes(it.id)) : sec.items;
  });

  const hasUnread = (data?.kpis?.pending_leaves || 0) > 0;

  return (
    <div className="h-screen overflow-hidden bg-[var(--bg-subtle)] text-[var(--ink)] flex">
      <AixoBrandIntro active={booting} />
      {passwordOpen && <PasswordDialog onClose={() => setPasswordOpen(false)} onDone={notify} />}

      {/* Subtle global 180ms+ API busy indicator */}
      {apiBusy && (
        <div className="fixed bottom-4 right-4 z-[60] pointer-events-none">
          <AixoBusyLoader active={apiBusy} size={28} delayMs={180} className="w-11 h-11 rounded-full bg-[var(--bg-card)] border border-[var(--border-primary)] shadow-[var(--shadow-overlay)]" />
        </div>
      )}

      {/* Mobile Overlay Drawer (< 1024px) */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex ax-fade-in">
          <div className="fixed inset-0 bg-[var(--overlay)] backdrop-blur-[4px]" onClick={() => setMobileNavOpen(false)} />
          <aside className="ax-dark-sidebar relative w-[250px] max-w-[85vw] flex flex-col h-full overflow-hidden z-10 shadow-[var(--shadow-overlay)]">
            <div className="h-[72px] pl-[22px] pr-4 flex items-center justify-between shrink-0 border-b border-[var(--border-primary)]">
              <button type="button" onClick={() => navigateTo('home')} className="flex items-center shrink-0 cursor-pointer" aria-label="aixohr home">
                <Logo variant="full" height={32} surface="auto" />
              </button>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation"
                className="min-w-[36px] min-h-[36px] rounded-full flex items-center justify-center text-[var(--icon-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--icon-primary)] cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" strokeWidth={1.75} />
              </button>
            </div>
            {renderSidebarNav()}
          </aside>
        </div>
      )}

      {/* Single Persistent Desktop Sidebar (248px expanded / 72px collapsed, 220ms smooth transition) */}
      <aside
        className={`ax-dark-sidebar shrink-0 hidden lg:flex flex-col h-full overflow-hidden transition-[width] duration-[220ms] ease-out ${
          sidebarOpen ? 'w-[248px]' : 'w-[72px]'
        }`}
      >
        {/* Fixed-height left-aligned header: A symbol stays stationary at pl-[20px] */}
        <div className="h-[72px] pl-[20px] pr-3 flex items-center shrink-0 border-b border-[var(--border-primary)] overflow-hidden">
          <button
            type="button"
            onClick={() => navigateTo('home')}
            className="flex items-center shrink-0 cursor-pointer text-[var(--text-primary)]"
            aria-label="AixoHR home"
            title="AixoHR"
          >
            <AixoSideLogo collapsed={!sidebarOpen} width={146} />
          </button>
        </div>

        {sidebarOpen ? (
          renderSidebarNav()
        ) : (
          <nav className="flex-1 min-h-0 py-4 px-2 space-y-1.5 overflow-y-auto nx-scroll flex flex-col items-center w-full" aria-label="Collapsed navigation">
            <button
              type="button"
              onClick={() => navigateTo('home')}
              title={t.dashboard}
              aria-label={t.dashboard}
              className={`nx-sidebar-item w-11 h-11 flex items-center justify-center cursor-pointer ${
                activeApp === 'home' ? 'active' : ''
              }`}
            >
              <LayoutDashboard className="w-5 h-5" strokeWidth={1.75} />
            </button>
            {allowedNavItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTargetEmpId(null);
                  navigateTo(item.id);
                }}
                title={t[item.id] || item.label}
                aria-label={t[item.id] || item.label}
                className={`nx-sidebar-item w-11 h-11 flex items-center justify-center cursor-pointer ${
                  activeApp === item.id ? 'active' : ''
                }`}
              >
                <item.icon className="w-5 h-5" strokeWidth={1.75} />
              </button>
            ))}
          </nav>
        )}

        <div className={`w-full shrink-0 py-3 border-t border-[var(--border-primary)] flex items-center ${sidebarOpen ? 'px-3 justify-between' : 'justify-center'}`}>
          {sidebarOpen && (
            <span className="text-[11px] font-semibold text-[var(--sidebar-muted)] pl-1 whitespace-nowrap overflow-hidden">IN · OM · SA · AE</span>
          )}
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
            title={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
            className="ax-sidebar-toggle shrink-0"
          >
            {sidebarOpen ? <ChevronLeft className="w-4 h-4" strokeWidth={2} /> : <ChevronRight className="w-4 h-4" strokeWidth={2} />}
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Sticky Top Header (72px, crisp semantic --bg-header surface) */}
        <header className="relative h-[72px] bg-[var(--bg-header)] border-b border-[var(--border)] px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden min-w-[44px] min-h-[44px] rounded-[var(--radius-control)] border border-[var(--border)] flex items-center justify-center text-[var(--ink)] hover:bg-[var(--bg-soft)] cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" strokeWidth={1.75} />
            </button>

            {activeApp !== 'home' && (
              <button
                type="button"
                onClick={handleBack}
                className="min-h-[40px] px-3.5 rounded-[var(--radius-pill)] border border-[var(--border)] bg-[var(--bg)] hover:bg-[var(--bg-soft)] hover:border-[var(--border-strong)] text-[var(--ink)] text-[13px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" strokeWidth={1.75} />
                <span className="hidden sm:inline">{t.back}</span>
              </button>
            )}

            <h1 className="text-[16px] font-extrabold text-[var(--ink)] truncate leading-tight min-w-0">
              {currentTitle}
            </h1>
          </div>

          <div className="shrink-0 sm:shrink sm:flex-1 sm:min-w-0 ml-auto flex items-center justify-end gap-1 sm:gap-3">
            {/* Pill Search (>= 640px: grows left toward page title, capped at 520px so long titles never clip) */}
            <div className="relative hidden sm:block flex-1 min-w-[180px] max-w-[520px]">
              <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.75} />
              <input
                ref={searchRef}
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder={t.searchPlaceholder || 'Search employees or modules...'}
                aria-label={t.searchPlaceholder || 'Search employees or modules'}
                className="ax-pill-input w-full pl-10 pr-4 text-[13px] font-semibold placeholder:text-[var(--text-muted)]"
              />
              {searchMatches.length > 0 && (
                <div className="absolute left-0 right-0 mt-2 bg-[var(--bg)] border border-[var(--border)] rounded-[var(--radius-card)] shadow-[var(--shadow-overlay)] py-2 z-50 text-[13px]">
                  {searchMatches.map((m, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setGlobalQuery('');
                        setTargetEmpId(m.empId || null);
                        navigateTo(m.app);
                      }}
                      className="w-full text-left px-4 py-2.5 hover:bg-[var(--bg-soft)] flex items-center justify-between gap-2 cursor-pointer transition-colors"
                    >
                      <span className="font-bold text-[var(--ink)] truncate">{m.label}</span>
                      <span className="text-[11px] text-[var(--brand-magenta)] font-extrabold uppercase shrink-0">{m.type}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Mobile Search Icon Button (< 640px) */}
            <button
              type="button"
              onClick={() => setMobileSearchOpen((o) => !o)}
              aria-label="Open search"
              className="sm:hidden min-w-[44px] min-h-[44px] rounded-[var(--radius-pill)] hover:bg-[var(--bg-soft)] text-[var(--ink)] flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <Search className="w-5 h-5" strokeWidth={1.75} />
            </button>

            {/* All Companies Selector (custom pill dropdown for consistent cross-browser chevron alignment) */}
            <div className="relative hidden sm:block shrink-0" ref={companyMenuRef}>
              <button
                type="button"
                aria-label="Select company"
                aria-expanded={companyMenuOpen}
                onClick={() => {
                  setCompanyMenuOpen((o) => !o);
                  setNotifOpen(false);
                  setUserMenuOpen(false);
                }}
                className="ax-pill-input px-4 h-11 min-w-[152px] max-w-[190px] text-[13px] font-bold flex items-center justify-between gap-2.5 whitespace-nowrap cursor-pointer"
              >
                <span className="truncate">
                  {company
                    ? ((allData?.companies || []).find((c) => Number(c.id) === Number(company))?.name || t.allCompanies || 'All Companies')
                    : (t.allCompanies || 'All Companies')}
                </span>
                <ChevronDown className="w-4 h-4 text-[var(--text-muted)] shrink-0" strokeWidth={2} />
              </button>
              {companyMenuOpen && (
                <div className="absolute right-0 mt-2 w-60 bg-[var(--bg)] border border-[var(--border)] rounded-[var(--radius-card)] shadow-[var(--shadow-overlay)] py-2 z-50 text-[13px]">
                  <button
                    type="button"
                    onClick={() => {
                      selectCompany(0);
                      setCompanyMenuOpen(false);
                    }}
                    className={`w-full text-left px-4 py-2.5 font-bold transition-colors cursor-pointer ${
                      !company ? 'bg-[var(--bg-soft)] text-[var(--brand-magenta)]' : 'text-[var(--ink)] hover:bg-[var(--bg-soft)]'
                    }`}
                  >
                    All Companies
                  </button>
                  {(allData?.companies || []).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        selectCompany(c.id);
                        setCompanyMenuOpen(false);
                      }}
                      className={`w-full text-left px-4 py-2.5 font-bold transition-colors cursor-pointer truncate ${
                        Number(company) === Number(c.id)
                          ? 'bg-[var(--bg-soft)] text-[var(--brand-magenta)]'
                          : 'text-[var(--ink)] hover:bg-[var(--bg-soft)]'
                      }`}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Notification Bell */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setUserMenuOpen(false);
                }}
                aria-label="Notifications"
                title="Notifications"
                className="min-w-[44px] min-h-[44px] rounded-[var(--radius-pill)] hover:bg-[var(--bg-soft)] text-[var(--ink)] flex items-center justify-center relative transition-colors cursor-pointer"
              >
                <Bell className="w-5 h-5" strokeWidth={1.75} />
                {hasUnread && (
                  <span
                    aria-label="Unread notifications"
                    className="w-2.5 h-2.5 rounded-full bg-[var(--brand-orange)] ring-2 ring-[var(--bg)] absolute top-2.5 right-2.5"
                  />
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-[var(--bg)] border border-[var(--border)] rounded-[var(--radius-card)] shadow-[var(--shadow-overlay)] p-4 z-50 text-[13px] space-y-3">
                  <div className="flex items-center justify-between border-b border-[var(--border)] pb-2.5">
                    <span className="font-extrabold text-[var(--ink)]">Notifications</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.markNotificationsRead();
                        refresh();
                      }}
                      className="text-[12px] font-bold text-[var(--brand-magenta)] hover:underline cursor-pointer"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="space-y-2 max-h-56 overflow-y-auto nx-scroll">
                    {(data?.notifications || []).slice(0, 6).map((n) => (
                      <div key={n.id} className="p-3 rounded-[var(--radius-control)] bg-[var(--bg-soft)] border border-[var(--border)]">
                        <div className="font-extrabold text-[var(--ink)]">{n.title}</div>
                        <div className="text-[12px] text-[var(--text-muted)] mt-0.5">{n.message}</div>
                      </div>
                    ))}
                    {(!data?.notifications || data.notifications.length === 0) && (
                      <div className="text-[var(--text-muted)] text-[12px]">• {data?.kpis?.pending_leaves || 0} pending leave request(s)</div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => { setNotifOpen(false); navigateTo('timeoff'); }}
                    className="text-[12px] text-[var(--brand-magenta)] font-extrabold hover:underline cursor-pointer"
                  >
                    Review Time Off →
                  </button>
                </div>
              )}
            </div>

            {/* Quick Light / Dark Mode Toggle */}
            <button
              type="button"
              onClick={() => setThemeMode((m) => (m === 'dark' ? 'light' : 'dark'))}
              aria-label={themeMode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={themeMode === 'dark' ? 'Light mode' : 'Dark mode'}
              className="min-w-[40px] min-h-[40px] rounded-full hover:bg-[var(--bg-soft)] text-[var(--ink)] flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              {themeMode === 'dark' ? (
                <Sun className="w-[18px] h-[18px] text-[#FFB800]" strokeWidth={1.85} />
              ) : (
                <Moon className="w-[18px] h-[18px]" strokeWidth={1.85} />
              )}
            </button>

            <AttendanceSystray user={user} data={data} refresh={refresh} notify={notify} navigateTo={navigateTo} />

            {/* User Profile Dropdown (First-letter circular avatar button only) */}
            <div className="relative shrink-0" ref={userMenuRef}>
              <button
                type="button"
                onClick={() => {
                  setUserMenuOpen((o) => !o);
                  setNotifOpen(false);
                  setCompanyMenuOpen(false);
                }}
                aria-label={user.name ? `User menu (${user.name})` : 'User menu'}
                title={user.name || 'User menu'}
                className="w-10 h-10 rounded-full bg-[#D41473] hover:bg-[#B81063] text-white font-bold text-[14px] leading-none flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                {(user.name || 'U')[0].toUpperCase()}
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-[var(--bg)] rounded-[var(--radius-card)] shadow-[var(--shadow-overlay)] border border-[var(--border)] py-2.5 z-50 text-[14px]">
                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      setTargetEmpId(user.employee_id || 1);
                      navigateTo('employees');
                    }}
                    className="w-full text-left px-5 min-h-[44px] text-[14px] font-bold text-[var(--ink)] hover:bg-[var(--bg-soft)] flex items-center gap-3 transition-colors cursor-pointer"
                  >
                    <User className="w-5 h-5 text-[var(--text-muted)]" strokeWidth={1.75} /> {t.profile}
                  </button>

                  <div className="px-5 min-h-[44px] py-2 flex items-center justify-between gap-3">
                    <span className="flex items-center gap-3 text-[14px] font-bold text-[var(--ink)]">
                      <Globe className="w-5 h-5 text-[var(--text-muted)]" strokeWidth={1.75} /> {t.language}
                    </span>
                    <select
                      value={lang}
                      onChange={(e) => {
                        setLang(e.target.value);
                        notify(`Language switched to ${WORLD_LANGUAGES.find((l) => l.code === e.target.value)?.label || e.target.value}`);
                      }}
                      aria-label="Language"
                      className="border border-[var(--border)] bg-[var(--bg-subtle)] rounded-[var(--radius-control)] px-2.5 py-1.5 text-[12px] font-bold text-[var(--brand-magenta)] max-w-[140px] cursor-pointer"
                    >
                      {WORLD_LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>{l.label}</option>
                      ))}
                    </select>
                  </div>

                  <div className="px-5 min-h-[44px] py-2 flex items-center justify-between">
                    <span className="flex items-center gap-3 text-[14px] font-bold text-[var(--ink)]">
                      <Monitor className="w-5 h-5 text-[var(--text-muted)]" strokeWidth={1.75} /> {t.visualMode}
                    </span>
                    <div className="flex items-center gap-1">
                      {[
                        { id: 'system', icon: Monitor, title: 'System' },
                        { id: 'light', icon: Sun, title: 'Light Mode' },
                        { id: 'dark', icon: Moon, title: 'Dark Mode' },
                      ].map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setThemeMode(m.id)}
                          title={m.title}
                          aria-label={m.title}
                          className={`min-w-[36px] min-h-[36px] rounded-[var(--radius-control)] flex items-center justify-center transition-colors cursor-pointer ${
                            themeMode === m.id
                              ? 'bg-[var(--bg-soft)] text-[var(--brand-magenta)]'
                              : 'text-[var(--text-muted)] hover:text-[var(--ink)] hover:bg-[var(--bg-soft)]'
                          }`}
                        >
                          <m.icon className="w-4 h-4" strokeWidth={1.75} />
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      navigateTo('settings');
                    }}
                    className="w-full text-left px-5 min-h-[44px] text-[14px] font-bold text-[var(--ink)] hover:bg-[var(--bg-soft)] flex items-center gap-3 transition-colors cursor-pointer"
                  >
                    <Settings className="w-5 h-5 text-[var(--text-muted)]" strokeWidth={1.75} /> {t.settings}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      setPasswordOpen(true);
                    }}
                    className="w-full text-left px-5 min-h-[44px] text-[14px] font-bold text-[var(--ink)] hover:bg-[var(--bg-soft)] flex items-center gap-3 transition-colors cursor-pointer"
                  >
                    <KeyRound className="w-5 h-5 text-[var(--text-muted)]" strokeWidth={1.75} /> Change password
                  </button>

                  <div className="border-t border-[var(--border)] my-2" />

                  <div className="px-4 pt-1">
                    <Button
                      variant="destructive"
                      className="w-full"
                      onClick={() => {
                        setUserMenuOpen(false);
                        localStorage.removeItem('nx_token');
                        localStorage.removeItem('nx_user');
                        localStorage.removeItem('nx_active_app');
                        localStorage.removeItem('nx_payroll_section');
                        setUser(null);
                      }}
                    >
                      <LogOut className="w-4 h-4" strokeWidth={1.75} /> {t.signOut}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Expandable Search Bar for Mobile (< 640px) */}
        {mobileSearchOpen && (
          <div className="sm:hidden bg-[var(--bg)] border-b border-[var(--border)] px-4 py-2.5 shrink-0 relative z-20">
            <div className="relative flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.75} />
                <input
                  autoFocus
                  value={globalQuery}
                  onChange={(e) => setGlobalQuery(e.target.value)}
                  placeholder="Search employees or modules..."
                  aria-label="Search employees or modules"
                  className="ax-pill-input w-full pl-10 pr-4 text-[13px] font-semibold placeholder:text-[var(--text-muted)]"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setMobileSearchOpen(false);
                  setGlobalQuery('');
                }}
                aria-label="Close search"
                className="min-w-[44px] min-h-[44px] rounded-[var(--radius-pill)] hover:bg-[var(--bg-soft)] text-[var(--text-muted)] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" strokeWidth={1.75} />
              </button>
            </div>
            {searchMatches.length > 0 && (
              <div className="absolute left-4 right-4 mt-2 bg-[var(--bg)] border border-[var(--border)] rounded-[var(--radius-card)] shadow-[var(--shadow-overlay)] py-2 z-50 text-[13px]">
                {searchMatches.map((m, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setGlobalQuery('');
                      setMobileSearchOpen(false);
                      setTargetEmpId(m.empId || null);
                      navigateTo(m.app);
                    }}
                    className="w-full text-left px-4 py-2.5 hover:bg-[var(--bg-soft)] flex items-center justify-between gap-2 cursor-pointer transition-colors"
                  >
                    <span className="font-bold text-[var(--ink)] truncate">{m.label}</span>
                    <span className="text-[11px] text-[var(--brand-magenta)] font-extrabold uppercase shrink-0">{m.type}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Main Workspace */}
        <main
          key={activeApp}
          className="ax-page-in flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden bg-[var(--bg-subtle)]"
        >
          {activeApp === 'home' && (
            <div className="flex-1 min-h-0 overflow-y-auto nx-scroll">
              <div className="max-w-[1440px] mx-auto w-full p-4 sm:p-6 lg:p-8">
                <RoleDashboard
                  user={user}
                  data={data}
                  refresh={refresh}
                  notify={notify}
                  navigateTo={navigateTo}
                  t={t}
                />
              </div>
            </div>
          )}

          {activeApp === 'employees' && (
            <EmployeesModule
              user={user}
              data={data}
              refresh={refresh}
              notify={notify}
              onNavigateApp={navigateTo}
              initialEmployeeId={targetEmpId}
              initialFilter={empFilterPreset}
            />
          )}
          {activeApp === 'attendance' && <AttendanceDevicesModule data={data} refresh={refresh} notify={notify} currentUser={user} />}
          {activeApp === 'timeoff' && <TimeOffModule data={data} refresh={refresh} notify={notify} currentUser={user} />}
          {activeApp === 'payroll' && (
            <PayrollWorkEntriesModule
              key={company}
              data={data}
              refresh={refresh}
              notify={notify}
              currentUser={user}
              activeSection={payrollSection}
              onSectionChange={setPayrollSection}
            />
          )}
          {['recruitment', 'expenses', 'timesheets_fleet', 'separation', 'companies'].includes(activeApp) && (
            <div className="flex-1 min-h-0 overflow-y-auto nx-scroll">
              <div className="max-w-[1440px] mx-auto w-full p-4 sm:p-6 lg:p-8">
                <HrOperationsModules activeApp={activeApp} data={data} refresh={refresh} notify={notify} />
              </div>
            </div>
          )}
          {['appraisals', 'shift_planning', 'helpdesk_assets', 'announcements'].includes(activeApp) && (
            <HrEnterpriseSuiteModule section={activeApp} data={data} user={user} notify={notify} />
          )}
          {activeApp.startsWith('hr_') && <HrDesk section={activeApp} data={data} user={user} notify={notify} />}
          {activeApp === 'settings' && <SettingsModule user={user} data={data} refresh={refresh} notify={notify} />}
        </main>
      </div>

      {/* Preferences Modal */}
      <Modal open={prefsOpen} title="User Preferences" onClose={() => setPrefsOpen(false)}>
        <div className="p-6 space-y-4 text-[14px]">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-[12px] font-extrabold text-[var(--text-muted)] block mb-1.5">Language</label>
              <select
                value={lang}
                onChange={(e) => setLang(e.target.value)}
                className="w-full min-h-[44px] border border-[var(--border)] rounded-[var(--radius-control)] px-3 bg-[var(--bg)] text-[var(--ink)]"
              >
                <option value="en">English (US)</option>
                <option value="ar">Arabic (RTL)</option>
              </select>
            </div>
            <div>
              <label className="text-[12px] font-extrabold text-[var(--text-muted)] block mb-1.5">Company</label>
              <select
                value={company}
                onChange={(e) => selectCompany(e.target.value)}
                className="w-full min-h-[44px] border border-[var(--border)] rounded-[var(--radius-control)] px-3 bg-[var(--bg)] text-[var(--ink)]"
              >
                <option value={0}>All Companies</option>
                {(allData?.companies || []).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          </div>
          <label className="flex items-center gap-2.5 text-[13px] font-semibold cursor-pointer">
            <input type="checkbox" checked={emailNotifs} onChange={(e) => setEmailNotifs(e.target.checked)} />
            <span>Receive email &amp; push notifications</span>
          </label>
          <div className="flex justify-end gap-2.5 pt-4 border-t border-[var(--border)]">
            <Button variant="secondary" onClick={() => setPrefsOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={() => { setPrefsOpen(false); notify('Preferences saved'); }}>Save</Button>
          </div>
        </div>
      </Modal>

      <Toast message={toast} />
    </div>
  );
}
