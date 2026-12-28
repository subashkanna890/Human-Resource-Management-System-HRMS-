import { AixoBrandIntro, AixoBusyLoader } from './components/AixoMotion';
import PasswordDialog from './components/PasswordDialog';
import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { activeCompanyId, saveCompanyId, scopeToCompany } from './utils/companyScope';
import {
  Users, Clock, CalendarDays, Wallet, Briefcase, Receipt,
  Timer, UserMinus, Building2,
  Settings, X, Search, LayoutDashboard,
  Award, Headphones, Megaphone, CalendarClock,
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
import TopBar from './components/shell/TopBar';
import Sidebar from './components/shell/Sidebar';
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
};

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
  const [expandedGroups, setExpandedGroups] = useState({ core: true, time: true, comp: true, suite: true, admin: true });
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

  const handleSignOut = () => {
    localStorage.removeItem('nx_token');
    localStorage.removeItem('nx_user');
    localStorage.removeItem('nx_active_app');
    localStorage.removeItem('nx_payroll_section');
    setUser(null);
  };

  const hasUnread = (data?.kpis?.pending_leaves || 0) > 0;

  return (
    <div className="h-screen overflow-hidden bg-[var(--bg-page,#F5F5F5)] text-[var(--ink)] flex flex-col">
      <AixoBrandIntro active={booting} />
      {passwordOpen && <PasswordDialog onClose={() => setPasswordOpen(false)} onDone={notify} />}

      {/* Subtle global 180ms+ API busy indicator */}
      {apiBusy && (
        <div className="fixed bottom-4 right-4 z-[60] pointer-events-none">
          <AixoBusyLoader active={apiBusy} size={28} delayMs={180} className="w-11 h-11 rounded-full bg-[var(--bg-card)] border border-[var(--border-primary)] shadow-[var(--shadow-overlay)]" />
        </div>
      )}

      {/* Full-width 48px Solid #0078D4 Top Bar */}
      <TopBar
        user={user}
        t={t}
        data={data}
        allData={allData}
        company={company}
        selectCompany={selectCompany}
        globalQuery={globalQuery}
        setGlobalQuery={setGlobalQuery}
        searchMatches={searchMatches}
        setTargetEmpId={setTargetEmpId}
        navigateTo={navigateTo}
        themeMode={themeMode}
        setThemeMode={setThemeMode}
        lang={lang}
        setLang={setLang}
        worldLanguages={WORLD_LANGUAGES}
        notify={notify}
        refresh={refresh}
        onOpenMobileNav={() => setMobileNavOpen(true)}
        onOpenMobileSearch={() => setMobileSearchOpen((o) => !o)}
        onOpenPassword={() => setPasswordOpen(true)}
        onSignOut={handleSignOut}
        hasUnread={hasUnread}
        onMarkAllRead={async () => {
          await api.markNotificationsRead();
          refresh();
        }}
        moduleMeta={MODULE_META}
      />

      {/* Expandable Search Bar for Mobile (< 768px) */}
      {mobileSearchOpen && (
        <div className="md:hidden bg-[var(--bg-card)] border-b border-[var(--border)] px-3 py-2 shrink-0 relative z-30">
          <div className="relative flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.75} />
              <input
                autoFocus
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder={t.searchPlaceholder || 'Search employees or modules...'}
                aria-label={t.searchPlaceholder || 'Search employees or modules'}
                className="w-full h-9 pl-9 pr-3 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-input)] text-[13px] text-[var(--ink)] outline-none focus:border-[#0078D4]"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setMobileSearchOpen(false);
                setGlobalQuery('');
              }}
              aria-label="Close search"
              className="w-9 h-9 rounded-[4px] hover:bg-[var(--bg-soft)] text-[var(--text-muted)] flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>
          {searchMatches.length > 0 && (
            <div className="absolute left-3 right-3 mt-1.5 bg-[var(--bg-card)] border border-[var(--border)] rounded-[8px] shadow-[var(--shadow-overlay)] py-1.5 z-50 text-[13px]">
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
                  className="w-full text-left px-3.5 py-2 hover:bg-[var(--bg-soft)] flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="font-semibold text-[var(--ink)] truncate">{m.label}</span>
                  <span className="text-[11px] text-[#0078D4] font-semibold uppercase shrink-0">{m.type}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Body: Borderless 240px Sidebar + Centered Main Workspace */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <Sidebar
          user={user}
          t={t}
          sections={SIDEBAR_SECTIONS}
          activeApp={activeApp}
          navigateTo={navigateTo}
          expandedGroups={expandedGroups}
          setExpandedGroups={setExpandedGroups}
          payrollMenuOpen={payrollMenuOpen}
          setPayrollMenuOpen={setPayrollMenuOpen}
          payrollSection={payrollSection}
          setPayrollSection={setPayrollSection}
          setTargetEmpId={setTargetEmpId}
          mobileOpen={mobileNavOpen}
          onCloseMobile={() => setMobileNavOpen(false)}
        />

        {/* Main Workspace */}
        <main
          key={activeApp}
          className="ax-page-in flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden bg-[var(--bg-page,#F5F5F5)]"
        >
          {activeApp === 'home' && (
            <div className="flex-1 min-h-0 overflow-y-auto nx-scroll">
              <div className="max-w-[1040px] mx-auto w-full px-4 sm:px-6 lg:px-8 py-6">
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
              <div className="max-w-[1040px] mx-auto w-full px-4 sm:px-6 lg:px-8 py-6">
                <HrOperationsModules activeApp={activeApp} data={data} refresh={refresh} notify={notify} />
              </div>
            </div>
          )}
          {['appraisals', 'shift_planning', 'helpdesk_assets', 'announcements'].includes(activeApp) && (
            <HrEnterpriseSuiteModule section={activeApp} data={data} user={user} notify={notify} />
          )}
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
