import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Users, Clock, CalendarDays, Wallet, Briefcase, Receipt,
  Timer, UserMinus, Building2, Globe, LogOut, CheckCircle2, RefreshCw,
  ChevronDown, ChevronRight, ChevronLeft, User, Settings, X, ArrowLeft,
  Search, Bell, LayoutDashboard, Plus, Monitor, Sun, Moon
} from 'lucide-react';
import { api } from './api';
import { UI_TRANSLATIONS } from './i18n';
import OdooWebsitePortal from './components/OdooWebsitePortal';
import EmployeesModule from './views/EmployeesModule';
import AttendanceDevicesModule from './views/AttendanceDevicesModule';
import TimeOffModule from './views/TimeOffModule';
import PayrollWorkEntriesModule from './views/PayrollWorkEntriesModule';
import HrOperationsModules from './views/HrOperationsModules';
import SettingsModule from './views/SettingsModule';
import AttendanceSystray from './components/AttendanceSystray';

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
    id: 'admin',
    label: 'Administration',
    items: [
      { id: 'companies', label: 'Multi-Country Setup', icon: Building2 },
    ],
  },
];

const WORLD_LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'ar', label: 'Arabic (العربية)' },
  { code: 'es', label: 'Spanish (Español)' },
  { code: 'fr', label: 'French (Français)' },
  { code: 'de', label: 'German (Deutsch)' },
  { code: 'hi', label: 'Hindi (हिन्दी)' },
  { code: 'zh', label: 'Chinese (中文)' },
  { code: 'ja', label: 'Japanese (日本語)' },
  { code: 'pt', label: 'Portuguese (Português)' },
  { code: 'ru', label: 'Russian (Русский)' },
];

export default function App() {
  const [user, setUser] = useState(null);
  const [activeApp, setActiveApp] = useState('home');
  const [navHistory, setNavHistory] = useState([]);
  const [country, setCountry] = useState('ALL');
  const [lang, setLang] = useState('en');
  const [themeMode, setThemeMode] = useState(() => localStorage.getItem('nexus_theme') || 'light'); // system | light | dark
  const [data, setData] = useState(null);
  const [toast, setToast] = useState('');
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [emailNotifs, setEmailNotifs] = useState(true);
  const [targetEmpId, setTargetEmpId] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [expandedGroups, setExpandedGroups] = useState({ core: true, time: true, comp: true, admin: true });
  const [globalQuery, setGlobalQuery] = useState('');
  const searchRef = useRef(null);
  const notifRef = useRef(null);
  const userMenuRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
      if (searchRef.current && !searchRef.current.parentElement?.contains(e.target)) {
        setGlobalQuery('');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    document.documentElement.dir = 'ltr';
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    localStorage.setItem('nexus_theme', themeMode);
    const isDark =
      themeMode === 'dark' ||
      (themeMode === 'system' && window.matchMedia?.('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('theme-dark', isDark);
  }, [themeMode]);

  const notify = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  }, []);

  const refresh = useCallback(async (scopeOverride) => {
    const scope = scopeOverride ?? country;
    try {
      const res = await api.bootstrap(scope);
      setData(res);
    } catch (err) {
      console.error(err);
    }
  }, [country]);

  useEffect(() => {
    refresh(country);
  }, [country, refresh]);

  const navigateTo = useCallback((nextApp) => {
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
    setUser(loggedUser);
    setCountry(loggedUser.country_scope || 'ALL');
    setActiveApp('home');
    setNavHistory([]);
    setUserMenuOpen(false);
  };

  if (!user) {
    return <OdooWebsitePortal jobs={data?.jobs || []} onLoginSuccess={handleLogin} />;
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

  const allEmps = data?.employees || [];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex">
      {/* Left Navigation Sidebar */}
      {sidebarOpen ? (
        <aside className="w-64 bg-white border-r border-slate-200 shrink-0 hidden md:flex flex-col">
          <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
            <button onClick={() => navigateTo('home')} className="flex items-center gap-1.5 font-extrabold text-lg tracking-tight text-slate-900">
              <span>NEXUS</span>
              <span className="text-[#FFCA01]">//</span>
              <span>HRMS</span>
            </button>
            <button onClick={() => setSidebarOpen(false)} className="p-1.5 rounded hover:bg-slate-100 text-slate-500" title="Collapse sidebar">
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>

          <nav className="flex-1 py-4 px-3 space-y-1 overflow-y-auto text-sm">
            <button
              onClick={() => navigateTo('home')}
              className={`nx-sidebar-item w-full text-left px-3 py-2 rounded-lg flex items-center gap-3 transition ${
                activeApp === 'home' ? 'active font-semibold' : 'text-slate-600'
              }`}
            >
              <LayoutDashboard className="w-4 h-4 shrink-0" /> {t.dashboard}
            </button>

            {SIDEBAR_SECTIONS.map((sec) => (
              <div key={sec.id} className="pt-3">
                <button
                  onClick={() => setExpandedGroups((g) => ({ ...g, [sec.id]: !g[sec.id] }))}
                  className="w-full flex items-center justify-between px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400 hover:text-slate-600"
                >
                  <span>{sec.id === 'core' ? t.workforce : sec.id === 'time' ? t.timeAttendance : sec.id === 'comp' ? t.payrollCompliance : t.administration}</span>
                  {expandedGroups[sec.id] ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </button>
                {expandedGroups[sec.id] && (
                  <div className="mt-1 space-y-0.5">
                    {sec.items.map((item) => (
                      <button
                        key={item.id}
                        onClick={() => {
                          setTargetEmpId(null);
                          navigateTo(item.id);
                        }}
                        className={`nx-sidebar-item w-full text-left px-3 py-2 rounded-lg flex items-center gap-3 transition ${
                          activeApp === item.id
                            ? 'active font-semibold'
                            : 'text-slate-600'
                        }`}
                      >
                        <item.icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{t[item.id] || item.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </nav>
        </aside>
      ) : (
        <aside className="w-16 bg-white border-r border-slate-200 hidden md:flex flex-col items-center shrink-0">
          <div className="h-16 w-full flex items-center justify-center border-b border-slate-200">
            <button onClick={() => setSidebarOpen(true)} className="p-2 rounded-lg hover:bg-slate-100 text-slate-600" title="Expand sidebar">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <nav className="flex-1 py-4 px-2 space-y-1.5 overflow-y-auto flex flex-col items-center w-full">
            <button
              onClick={() => navigateTo('home')}
              title="Dashboard"
              className={`nx-sidebar-item w-10 h-10 rounded-lg flex items-center justify-center transition ${
                activeApp === 'home' ? 'active' : 'text-slate-500'
              }`}
            >
              <LayoutDashboard className="w-4 h-4" />
            </button>
            {SIDEBAR_SECTIONS.flatMap((sec) => sec.items).map((item) => (
              <button
                key={item.id}
                onClick={() => {
                  setTargetEmpId(null);
                  navigateTo(item.id);
                }}
                title={item.label}
                className={`nx-sidebar-item w-10 h-10 rounded-lg flex items-center justify-center transition ${
                  activeApp === item.id
                    ? 'active'
                    : 'text-slate-500'
                }`}
              >
                <item.icon className="w-4 h-4" />
              </button>
            ))}
          </nav>
        </aside>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            {activeApp !== 'home' && (
              <button
                onClick={handleBack}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> {t.back}
              </button>
            )}
            <div className="flex items-center gap-2 text-sm">
              <button onClick={() => navigateTo('home')} className="text-slate-400 hover:text-indigo-600 font-medium hidden sm:inline">
                NexusHRMS
              </button>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-bold text-slate-900 truncate">{currentTitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Search */}
            <div className="relative hidden lg:block w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                ref={searchRef}
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder="Search employees or modules..."
                className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-9 pr-3 py-1.5 text-sm focus:outline-none focus:border-indigo-500 focus:bg-white"
              />
              {searchMatches.length > 0 && (
                <div className="absolute left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-50 text-xs">
                  {searchMatches.map((m, idx) => (
                    <button
                      key={idx}
                      onClick={() => {
                        setGlobalQuery('');
                        setTargetEmpId(m.empId || null);
                        navigateTo(m.app);
                      }}
                      className="w-full text-left px-3.5 py-2 hover:bg-indigo-50 flex items-center justify-between"
                    >
                      <span className="font-medium text-slate-900">{m.label}</span>
                      <span className="text-[11px] text-indigo-600 font-semibold">{m.type}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <select
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="bg-slate-50 text-slate-700 border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-medium focus:outline-none focus:border-indigo-500"
            >
              <option value="ALL">All Countries</option>
              <option value="IN">India (INR)</option>
              <option value="OM">Oman (OMR)</option>
              <option value="SA">Saudi Arabia (SAR)</option>
              <option value="AE">UAE (AED)</option>
            </select>

            <div className="relative" ref={notifRef}>
              <button
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setUserMenuOpen(false);
                }}
                className="p-2 rounded-lg hover:bg-slate-100 text-slate-600 relative"
                title="Notifications"
              >
                <Bell className="w-4 h-4" />
                {(data?.kpis?.pending_leaves || 0) > 0 && (
                  <span className="w-2 h-2 rounded-full bg-indigo-600 absolute top-1.5 right-1.5" />
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-72 bg-white border border-slate-200 rounded-xl shadow-lg p-4 z-50 text-xs space-y-2">
                  <div className="font-bold text-slate-900 border-b border-slate-100 pb-2">Notifications</div>
                  <div className="text-slate-600">• {data?.kpis?.pending_leaves || 0} pending leave request(s)</div>
                  <div className="text-slate-600">• {data?.devices?.length || 0} biometric devices online</div>
                  <button onClick={() => { setNotifOpen(false); navigateTo('timeoff'); }} className="text-indigo-600 font-semibold hover:underline">
                    Review Time Off →
                  </button>
                </div>
              )}
            </div>

            <AttendanceSystray user={user} data={data} refresh={refresh} notify={notify} />

            {/* User Profile Dropdown */}
            <div className="relative" ref={userMenuRef}>
              <button
                onClick={() => {
                  setUserMenuOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 px-3 py-1.5 rounded-lg transition"
              >
                <span className="w-6 h-6 rounded-full bg-indigo-600 text-white font-bold text-xs flex items-center justify-center">
                  {user.name[0]}
                </span>
                <span className="hidden sm:inline text-xs font-semibold text-slate-800">{user.name}</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl shadow-2xl border border-slate-200 py-3 z-50 text-sm">
                  <button
                    onClick={() => {
                      setUserMenuOpen(false);
                      setTargetEmpId(user.employee_id || 1);
                      navigateTo('employees');
                    }}
                    className="w-full text-left px-5 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50 flex items-center gap-3 transition"
                  >
                    <User className="w-4 h-4 text-slate-500" /> {t.profile}
                  </button>

                  <div className="px-5 py-3 flex items-center justify-between gap-3">
                    <span className="flex items-center gap-3 text-sm font-bold text-slate-800">
                      <Globe className="w-4 h-4 text-slate-500" /> {t.language}
                    </span>
                    <select
                      value={lang}
                      onChange={(e) => {
                        setLang(e.target.value);
                        notify(`Language switched to ${WORLD_LANGUAGES.find((l) => l.code === e.target.value)?.label || e.target.value}`);
                      }}
                      className="border border-slate-200 bg-slate-50 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-indigo-600 focus:outline-none focus:border-indigo-500 max-w-[150px]"
                    >
                      {WORLD_LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>{l.label}</option>
                      ))}
                    </select>
                  </div>

                  <div className="px-5 py-3 flex items-center justify-between">
                    <span className="flex items-center gap-3 text-sm font-bold text-slate-800">
                      <Monitor className="w-4 h-4 text-slate-500" /> {t.visualMode}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {[
                        { id: 'system', icon: Monitor, title: 'System' },
                        { id: 'light', icon: Sun, title: 'Light Mode' },
                        { id: 'dark', icon: Moon, title: 'Dark Mode' },
                      ].map((m) => (
                        <button
                          key={m.id}
                          onClick={() => setThemeMode(m.id)}
                          title={m.title}
                          className={`p-2 rounded-lg transition ${
                            themeMode === m.id ? 'bg-indigo-100 text-indigo-600' : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <m.icon className="w-4 h-4" />
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      setUserMenuOpen(false);
                      navigateTo('settings');
                    }}
                    className="w-full text-left px-5 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50 flex items-center gap-3 transition"
                  >
                    <Settings className="w-4 h-4 text-slate-500" /> {t.settings}
                  </button>

                  <div className="border-t border-slate-100 my-2" />

                  <div className="px-4 pt-1">
                    <button
                      onClick={() => {
                        setUserMenuOpen(false);
                        setUser(null);
                      }}
                      className="w-full py-2.5 px-4 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white font-bold text-sm flex items-center justify-center gap-2 transition"
                    >
                      <LogOut className="w-4 h-4" /> {t.signOut}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Workspace */}
        <main className="flex-1 pb-6 min-w-0">
          {activeApp === 'home' && (
            <div className="w-full px-4 sm:px-6 py-5 space-y-6">
              {/* Architectural Hero Banner (#12283D + Blueprint Grid + 4-color Brand Bar) */}
              <div className="relative bg-[#12283D] text-white border border-[#2F4B69] p-6 sm:p-7 overflow-hidden">
                <div className="absolute inset-0 hc-grid-dark opacity-70 pointer-events-none" />
                <div
                  className="absolute -top-16 right-1/4 w-72 h-72 rounded-full pointer-events-none blur-3xl opacity-30"
                  style={{ background: 'radial-gradient(circle, #4D87C6 0%, transparent 70%)' }}
                />
                <div className="relative z-10 flex flex-wrap items-center justify-between gap-5">
                  <div className="space-y-2">
                    <div className="grid grid-cols-4 w-28 h-1">
                      <span className="bg-[#FFCA01]" />
                      <span className="bg-[#64BE69]" />
                      <span className="bg-[#4D87C6]" />
                      <span className="bg-[#EF4945]" />
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                      {t.welcome}, {user.name}
                    </h1>
                    <p className="text-sm text-[#BFCDDC]">{t.subtitle}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      onClick={() => refresh()}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[4px] border border-white/30 bg-transparent hover:bg-white/10 text-white text-xs font-bold transition cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> {t.refresh}
                    </button>
                    <button
                      onClick={() => navigateTo('employees')}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[4px] bg-white hover:bg-[#E3ECF5] text-[#1B3A57] text-xs font-bold transition cursor-pointer"
                    >
                      <Plus className="w-4 h-4" /> {t.manageEmployees}
                    </button>
                  </div>
                </div>
              </div>

              {/* 4 Architectural KPI Cards */}
              {data?.kpis && (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  {[
                    { label: t.totalEmployees, val: data.kpis.total_employees, sub: 'Active workforce', icon: Users, accent: 'border-t-[#FFCA01]', go: 'employees' },
                    { label: t.presentToday, val: data.kpis.present_today, sub: 'Checked in now', icon: Clock, accent: 'border-t-[#64BE69]', go: 'attendance' },
                    { label: t.pendingLeaves, val: data.kpis.pending_leaves, sub: 'Awaiting approval', icon: CalendarDays, accent: 'border-t-[#4D87C6]', go: 'timeoff' },
                    { label: t.payslipsGenerated, val: data.kpis.total_payslips, sub: '4-country payroll', icon: Wallet, accent: 'border-t-[#2C5A82]', go: 'payroll' },
                  ].map((k) => (
                    <button
                      key={k.label}
                      onClick={() => navigateTo(k.go)}
                      className={`bg-white border border-[#D3DDE8] border-t-4 ${k.accent} p-5 text-left hover:border-[#4D87C6] transition flex items-start justify-between cursor-pointer`}
                    >
                      <div>
                        <div className="text-xs font-bold uppercase tracking-wider text-[#56697C]">{k.label}</div>
                        <div className="text-3xl font-extrabold text-[#13263A] mt-2 tabular-nums leading-none">{k.val}</div>
                        <div className="text-xs text-[#56697C] mt-2">{k.sub}</div>
                      </div>
                      <div className="w-9 h-9 bg-[#E3ECF5] text-[#1B3A57] flex items-center justify-center shrink-0">
                        <k.icon className="w-4 h-4" />
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {/* Regional Breakdown & Quick Actions */}
              <div className="grid lg:grid-cols-3 gap-5">
                <div className="lg:col-span-2 bg-white border border-[#D3DDE8] border-l-4 border-l-[#FFCA01] p-6 space-y-4">
                  <div className="flex items-center justify-between border-b border-[#D3DDE8] pb-3">
                    <h2 className="font-bold text-base text-[#13263A]">{t.regionalDist}</h2>
                    <button onClick={() => navigateTo('companies')} className="text-xs font-bold text-[#2C5A82] hover:underline cursor-pointer">
                      Company Setup →
                    </button>
                  </div>
                  <div className="space-y-4">
                    {[
                      { code: 'IN', name: 'India (INR)', count: allEmps.filter((e) => e.country_code === 'IN').length, color: 'bg-[#FFCA01]' },
                      { code: 'OM', name: 'Oman (OMR)', count: allEmps.filter((e) => e.country_code === 'OM').length, color: 'bg-[#64BE69]' },
                      { code: 'SA', name: 'Saudi Arabia (SAR)', count: allEmps.filter((e) => e.country_code === 'SA').length, color: 'bg-[#4D87C6]' },
                      { code: 'AE', name: 'United Arab Emirates (AED)', count: allEmps.filter((e) => e.country_code === 'AE').length, color: 'bg-[#2C5A82]' },
                    ].map((r) => (
                      <div key={r.code} className="space-y-1.5">
                        <div className="flex justify-between text-xs font-semibold">
                          <span className="text-[#3B4D5F]">{r.name}</span>
                          <span className="text-[#13263A] tabular-nums font-bold">{r.count} employees</span>
                        </div>
                        <div className="w-full bg-[#E3ECF5] h-2 overflow-hidden">
                          <div className={`${r.color} h-2`} style={{ width: `${Math.max(8, (r.count / Math.max(1, allEmps.length)) * 100)}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-white border border-[#D3DDE8] p-6 space-y-3">
                  <h2 className="font-bold text-base text-[#13263A] border-b border-[#D3DDE8] pb-3 mb-2">{t.quickActions}</h2>
                  {[
                    { label: 'Review Leave Approvals', sub: `${data?.kpis?.pending_leaves || 0} pending`, go: 'timeoff' },
                    { label: 'Sync Biometric Terminals', sub: `${data?.devices?.length || 0} devices`, go: 'attendance' },
                    { label: 'Run Monthly Payroll', sub: 'EPF, SPF, GOSI, GPSSA', go: 'payroll' },
                    { label: 'Recruitment Pipeline', sub: `${data?.kpis?.open_applicants || 0} applicants`, go: 'recruitment' },
                    { label: 'Settings', sub: 'Users & attendance rules', go: 'settings' },
                  ].map((qa) => (
                    <button
                      key={qa.label}
                      onClick={() => navigateTo(qa.go)}
                      className="w-full text-left p-3 border border-[#D3DDE8] bg-[#F5F8FB] hover:border-[#4D87C6] transition flex items-center justify-between cursor-pointer"
                    >
                      <div>
                        <div className="font-bold text-xs text-[#13263A]">{qa.label}</div>
                        <div className="text-[11px] text-[#56697C]">{qa.sub}</div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#4D87C6]" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeApp === 'employees' && (
            <EmployeesModule
              data={data}
              refresh={refresh}
              notify={notify}
              onNavigateApp={navigateTo}
              initialEmployeeId={targetEmpId}
            />
          )}
          {activeApp === 'attendance' && <AttendanceDevicesModule data={data} refresh={refresh} notify={notify} currentUser={user} />}
          {activeApp === 'timeoff' && <TimeOffModule data={data} refresh={refresh} notify={notify} currentUser={user} />}
          {activeApp === 'payroll' && <PayrollWorkEntriesModule data={data} refresh={refresh} notify={notify} />}
          {['recruitment', 'expenses', 'timesheets_fleet', 'separation', 'companies'].includes(activeApp) && (
            <HrOperationsModules activeApp={activeApp} data={data} refresh={refresh} notify={notify} />
          )}
          {activeApp === 'settings' && <SettingsModule data={data} refresh={refresh} notify={notify} />}
        </main>
      </div>

      {/* Preferences Modal */}
      {prefsOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <span className="font-bold text-base text-slate-900">User Preferences</span>
              <button onClick={() => setPrefsOpen(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <div className="p-6 space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-slate-600 block mb-1">Language</label>
                  <select value={lang} onChange={(e) => setLang(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2">
                    <option value="en">English (US)</option>
                    <option value="ar">Arabic (RTL)</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600 block mb-1">Default Region</label>
                  <select value={country} onChange={(e) => setCountry(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2">
                    <option value="ALL">All Countries</option>
                    <option value="IN">India (INR)</option>
                    <option value="OM">Oman (OMR)</option>
                    <option value="SA">Saudi Arabia (SAR)</option>
                    <option value="AE">UAE (AED)</option>
                  </select>
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs">
                <input type="checkbox" checked={emailNotifs} onChange={(e) => setEmailNotifs(e.target.checked)} className="accent-indigo-600" />
                <span>Receive email &amp; push notifications</span>
              </label>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button onClick={() => setPrefsOpen(false)} className="o_btn_secondary">Cancel</button>
                <button onClick={() => { setPrefsOpen(false); notify('Preferences saved'); }} className="o_btn_primary">
                  Save
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-lg text-xs font-semibold flex items-center gap-2 border border-slate-700">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" /> {toast}
        </div>
      )}
    </div>
  );
}
