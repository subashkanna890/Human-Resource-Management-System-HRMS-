import React, { useState, useRef, useEffect } from 'react';
import {
  Search, Bell, Sun, Moon, HelpCircle, ChevronDown,
  Menu, Grip, Globe, Monitor, Settings, KeyRound, LogOut, User,
} from 'lucide-react';
import AttendanceSystray from '../AttendanceSystray';
import { Button } from '../ui';

export default function TopBar({
  user,
  t,
  data,
  allData,
  company,
  selectCompany,
  globalQuery,
  setGlobalQuery,
  searchMatches,
  setTargetEmpId,
  navigateTo,
  themeMode,
  setThemeMode,
  lang,
  setLang,
  worldLanguages,
  notify,
  refresh,
  onOpenMobileNav,
  onOpenMobileSearch,
  onOpenPassword,
  onSignOut,
  hasUnread,
  onMarkAllRead,
  moduleMeta,
}) {
  const [launcherOpen, setLauncherOpen] = useState(false);
  const [companyOpen, setCompanyOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const launcherRef = useRef(null);
  const companyRef = useRef(null);
  const notifRef = useRef(null);
  const userRef = useRef(null);
  const helpRef = useRef(null);
  const searchWrapRef = useRef(null);

  useEffect(() => {
    const onDown = (e) => {
      if (launcherRef.current && !launcherRef.current.contains(e.target)) setLauncherOpen(false);
      if (companyRef.current && !companyRef.current.contains(e.target)) setCompanyOpen(false);
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false);
      if (userRef.current && !userRef.current.contains(e.target)) setUserOpen(false);
      if (helpRef.current && !helpRef.current.contains(e.target)) setHelpOpen(false);
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target)) setGlobalQuery('');
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [setGlobalQuery]);

  const activeCompanyName = company
    ? ((allData?.companies || []).find((c) => Number(c.id) === Number(company))?.name || t.allCompanies || 'All Companies')
    : (t.allCompanies || 'All Companies');

  const launcherModules = Object.entries(moduleMeta || {}).slice(0, 12);

  return (
    <header className="h-[48px] w-full bg-[#0078D4] text-white flex items-center justify-between px-2 sm:px-3 shrink-0 z-40 select-none">
      {/* Left: Mobile Drawer Button + App Launcher + Product Name */}
      <div className="flex items-center gap-1 min-w-0 shrink-0">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation"
          className="lg:hidden w-9 h-9 rounded-[4px] hover:bg-white/15 flex items-center justify-center text-white cursor-pointer"
        >
          <Menu className="w-[18px] h-[18px]" strokeWidth={1.75} />
        </button>

        {/* 3x3 App Launcher Grid Icon */}
        <div className="relative" ref={launcherRef}>
          <button
            type="button"
            onClick={() => {
              setLauncherOpen((v) => !v);
              setCompanyOpen(false);
              setNotifOpen(false);
              setUserOpen(false);
              setHelpOpen(false);
            }}
            aria-label="App launcher"
            title="App launcher"
            className="w-10 h-10 rounded-[4px] hover:bg-white/15 flex items-center justify-center text-white cursor-pointer transition-colors"
          >
            <Grip className="w-[18px] h-[18px]" strokeWidth={1.75} />
          </button>
          {launcherOpen && (
            <div className="absolute left-0 top-[44px] w-[300px] bg-[var(--bg-card)] text-[var(--ink)] border border-[var(--border)] rounded-[8px] shadow-[var(--shadow-overlay)] p-3 z-50">
              <div className="text-[12px] font-semibold text-[var(--text-muted)] px-2 pb-2 mb-1 border-b border-[var(--border)]">
                aixohr Apps
              </div>
              <div className="grid grid-cols-3 gap-1">
                {launcherModules.map(([id, meta]) => {
                  const Icon = meta.icon;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setLauncherOpen(false);
                        navigateTo(id);
                      }}
                      className="flex flex-col items-center justify-center gap-1.5 p-2 rounded-[4px] hover:bg-[var(--bg-soft)] text-center cursor-pointer transition-colors"
                    >
                      <span className="w-8 h-8 rounded-full bg-[var(--brand-soft)] text-[#0078D4] flex items-center justify-center">
                        <Icon className="w-4 h-4" strokeWidth={1.75} />
                      </span>
                      <span className="text-[11px] font-medium text-[var(--ink)] leading-tight line-clamp-2">
                        {t[id] || meta.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Product Name (aixohr) */}
        <button
          type="button"
          onClick={() => navigateTo('home')}
          className="flex items-center gap-2 px-2 h-9 rounded-[4px] hover:bg-white/15 transition-colors cursor-pointer"
          aria-label="aixohr home"
        >
          <span className="text-[15px] font-semibold tracking-[-0.01em] text-white whitespace-nowrap">
            aixohr
          </span>
        </button>
      </div>

      {/* Center / Right Controls */}
      <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
        {/* Search Input (Desktop) */}
        <div className="relative hidden md:block w-[220px] lg:w-[280px] mr-1" ref={searchWrapRef}>
          <Search
            className="w-3.5 h-3.5 text-white/80 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            strokeWidth={1.75}
          />
          <input
            value={globalQuery}
            onChange={(e) => setGlobalQuery(e.target.value)}
            placeholder={t.searchPlaceholder || 'Search employees or modules...'}
            aria-label={t.searchPlaceholder || 'Search employees or modules'}
            className="w-full h-[30px] pl-8 pr-3 rounded-[4px] bg-white/15 hover:bg-white/20 focus:bg-white focus:text-[#1B1B1B] focus:placeholder:text-[#616161] text-white placeholder:text-white/80 text-[13px] outline-none transition-colors"
          />
          {searchMatches.length > 0 && (
            <div className="absolute right-0 left-0 mt-1.5 bg-[var(--bg-card)] text-[var(--ink)] border border-[var(--border)] rounded-[8px] shadow-[var(--shadow-overlay)] py-1.5 z-50 text-[13px]">
              {searchMatches.map((m, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setGlobalQuery('');
                    setTargetEmpId(m.empId || null);
                    navigateTo(m.app);
                  }}
                  className="w-full text-left px-3 py-2 hover:bg-[var(--bg-soft)] flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="font-semibold text-[var(--ink)] truncate">{m.label}</span>
                  <span className="text-[11px] text-[#0078D4] font-semibold uppercase shrink-0">{m.type}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Mobile Search Icon */}
        <button
          type="button"
          onClick={onOpenMobileSearch}
          aria-label="Open search"
          className="md:hidden w-9 h-9 rounded-[4px] hover:bg-white/15 flex items-center justify-center text-white cursor-pointer"
        >
          <Search className="w-[17px] h-[17px]" strokeWidth={1.75} />
        </button>

        {/* Company Selector */}
        <div className="relative hidden sm:block" ref={companyRef}>
          <button
            type="button"
            onClick={() => {
              setCompanyOpen((v) => !v);
              setNotifOpen(false);
              setUserOpen(false);
              setHelpOpen(false);
            }}
            className="h-[32px] px-2.5 rounded-[4px] hover:bg-white/15 text-white text-[12.5px] font-medium flex items-center gap-1.5 max-w-[170px] cursor-pointer transition-colors"
            aria-label="Select company"
          >
            <span className="truncate">{activeCompanyName}</span>
            <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-90" strokeWidth={1.75} />
          </button>
          {companyOpen && (
            <div className="absolute right-0 mt-1.5 w-60 bg-[var(--bg-card)] text-[var(--ink)] border border-[var(--border)] rounded-[8px] shadow-[var(--shadow-overlay)] py-1.5 z-50 text-[13px]">
              <button
                type="button"
                onClick={() => { selectCompany(0); setCompanyOpen(false); }}
                className={`w-full text-left px-3.5 py-2 cursor-pointer transition-colors ${
                  !company ? 'bg-[var(--brand-soft)] text-[#0078D4] font-semibold' : 'text-[var(--ink)] hover:bg-[var(--bg-soft)]'
                }`}
              >
                {t.allCompanies || 'All Companies'}
              </button>
              {(allData?.companies || []).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => { selectCompany(c.id); setCompanyOpen(false); }}
                  className={`w-full text-left px-3.5 py-2 truncate cursor-pointer transition-colors ${
                    Number(company) === Number(c.id)
                      ? 'bg-[var(--brand-soft)] text-[#0078D4] font-semibold'
                      : 'text-[var(--ink)] hover:bg-[var(--bg-soft)]'
                  }`}
                >
                  {c.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Notifications */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => {
              setNotifOpen((v) => !v);
              setCompanyOpen(false);
              setUserOpen(false);
              setHelpOpen(false);
            }}
            aria-label="Notifications"
            title="Notifications"
            className="w-9 h-9 rounded-[4px] hover:bg-white/15 flex items-center justify-center text-white relative cursor-pointer transition-colors"
          >
            <Bell className="w-[17px] h-[17px]" strokeWidth={1.75} />
            {hasUnread && (
              <span className="w-2 h-2 rounded-full bg-[#FFB800] ring-2 ring-[#0078D4] absolute top-1.5 right-1.5" />
            )}
          </button>
          {notifOpen && (
            <div className="absolute right-0 mt-1.5 w-80 bg-[var(--bg-card)] text-[var(--ink)] border border-[var(--border)] rounded-[8px] shadow-[var(--shadow-overlay)] p-3.5 z-50 text-[13px] space-y-2.5">
              <div className="flex items-center justify-between border-b border-[var(--border)] pb-2">
                <span className="font-semibold text-[var(--ink)]">Notifications</span>
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="text-[12px] font-semibold text-[#0078D4] hover:underline cursor-pointer"
                >
                  Mark all read
                </button>
              </div>
              <div className="space-y-1.5 max-h-56 overflow-y-auto nx-scroll">
                {(data?.notifications || []).slice(0, 6).map((n) => (
                  <div key={n.id} className="p-2.5 rounded-[4px] bg-[var(--bg-soft)] border border-[var(--border)]">
                    <div className="font-semibold text-[var(--ink)] text-[13px]">{n.title}</div>
                    <div className="text-[12px] text-[var(--text-muted)] mt-0.5">{n.message}</div>
                  </div>
                ))}
                {(!data?.notifications || data.notifications.length === 0) && (
                  <div className="text-[var(--text-muted)] text-[12px] py-1">
                    {data?.kpis?.pending_leaves || 0} pending leave request(s)
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => { setNotifOpen(false); navigateTo('timeoff'); }}
                className="text-[12px] text-[#0078D4] font-semibold hover:underline cursor-pointer"
              >
                Review Time Off
              </button>
            </div>
          )}
        </div>

        {/* Attendance quick systray */}
        <div className="hidden sm:flex items-center">
          <AttendanceSystray user={user} data={data} refresh={refresh} notify={notify} navigateTo={navigateTo} />
        </div>

        {/* Theme Toggle */}
        <button
          type="button"
          onClick={() => setThemeMode((m) => (m === 'dark' ? 'light' : 'dark'))}
          aria-label={themeMode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          title={themeMode === 'dark' ? 'Light mode' : 'Dark mode'}
          className="w-9 h-9 rounded-[4px] hover:bg-white/15 flex items-center justify-center text-white cursor-pointer transition-colors"
        >
          {themeMode === 'dark' ? (
            <Sun className="w-[17px] h-[17px] text-[#FFE082]" strokeWidth={1.75} />
          ) : (
            <Moon className="w-[17px] h-[17px]" strokeWidth={1.75} />
          )}
        </button>

        {/* Help Button (?) */}
        <div className="relative" ref={helpRef}>
          <button
            type="button"
            onClick={() => {
              setHelpOpen((v) => !v);
              setNotifOpen(false);
              setUserOpen(false);
              setCompanyOpen(false);
            }}
            aria-label="Help"
            title="Help"
            className="w-9 h-9 rounded-[4px] hover:bg-white/15 flex items-center justify-center text-white cursor-pointer transition-colors"
          >
            <HelpCircle className="w-[17px] h-[17px]" strokeWidth={1.75} />
          </button>
          {helpOpen && (
            <div className="absolute right-0 mt-1.5 w-64 bg-[var(--bg-card)] text-[var(--ink)] border border-[var(--border)] rounded-[8px] shadow-[var(--shadow-overlay)] p-3.5 z-50 text-[13px] space-y-2">
              <div className="font-semibold text-[var(--ink)]">aixohr Help</div>
              <p className="text-[12px] text-[var(--text-muted)] leading-relaxed">
                Need HR or payroll support? Raise a ticket in Helpdesk &amp; Assets or contact your system administrator.
              </p>
              <button
                type="button"
                onClick={() => { setHelpOpen(false); navigateTo('helpdesk_assets'); }}
                className="text-[12px] font-semibold text-[#0078D4] hover:underline cursor-pointer"
              >
                Open Helpdesk &amp; Assets
              </button>
            </div>
          )}
        </div>

        {/* User Avatar Menu */}
        <div className="relative ml-0.5" ref={userRef}>
          <button
            type="button"
            onClick={() => {
              setUserOpen((v) => !v);
              setNotifOpen(false);
              setCompanyOpen(false);
              setHelpOpen(false);
            }}
            aria-label={user.name ? `User menu (${user.name})` : 'User menu'}
            title={user.name || 'User menu'}
            className="w-8 h-8 rounded-full bg-white text-[#0078D4] font-semibold text-[13px] flex items-center justify-center cursor-pointer ring-1 ring-white/40 hover:ring-white transition-all"
          >
            {(user.name || 'U')[0].toUpperCase()}
          </button>

          {userOpen && (
            <div className="absolute right-0 mt-1.5 w-72 bg-[var(--bg-card)] text-[var(--ink)] rounded-[8px] shadow-[var(--shadow-overlay)] border border-[var(--border)] py-2 z-50 text-[13.5px]">
              <div className="px-4 py-2.5 border-b border-[var(--border)]">
                <div className="font-semibold text-[var(--ink)] truncate">{user.name}</div>
                <div className="text-[12px] text-[var(--text-muted)] truncate">{user.email}</div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setUserOpen(false);
                  setTargetEmpId(user.employee_id || 1);
                  navigateTo('employees');
                }}
                className="w-full text-left px-4 py-2 text-[var(--ink)] hover:bg-[var(--bg-soft)] flex items-center gap-2.5 cursor-pointer"
              >
                <User className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.75} /> {t.profile}
              </button>

              <div className="px-4 py-2 flex items-center justify-between gap-2">
                <span className="flex items-center gap-2.5 text-[var(--ink)]">
                  <Globe className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.75} /> {t.language}
                </span>
                <select
                  value={lang}
                  onChange={(e) => {
                    setLang(e.target.value);
                    notify(`Language switched to ${worldLanguages.find((l) => l.code === e.target.value)?.label || e.target.value}`);
                  }}
                  aria-label="Language"
                  className="border border-[var(--border-strong)] bg-[var(--bg-input)] rounded-[4px] px-2 py-1 text-[12px] font-medium text-[var(--ink)] max-w-[130px] cursor-pointer"
                >
                  {worldLanguages.map((l) => (
                    <option key={l.code} value={l.code}>{l.label}</option>
                  ))}
                </select>
              </div>

              <div className="px-4 py-2 flex items-center justify-between gap-2">
                <span className="flex items-center gap-2.5 text-[var(--ink)]">
                  <Monitor className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.75} /> {t.visualMode}
                </span>
                <div className="flex items-center gap-0.5">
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
                      className={`w-7 h-7 rounded-[4px] flex items-center justify-center cursor-pointer transition-colors ${
                        themeMode === m.id
                          ? 'bg-[var(--brand-soft)] text-[#0078D4]'
                          : 'text-[var(--text-muted)] hover:bg-[var(--bg-soft)]'
                      }`}
                    >
                      <m.icon className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => { setUserOpen(false); navigateTo('settings'); }}
                className="w-full text-left px-4 py-2 text-[var(--ink)] hover:bg-[var(--bg-soft)] flex items-center gap-2.5 cursor-pointer"
              >
                <Settings className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.75} /> {t.settings}
              </button>

              <button
                type="button"
                onClick={() => { setUserOpen(false); onOpenPassword(); }}
                className="w-full text-left px-4 py-2 text-[var(--ink)] hover:bg-[var(--bg-soft)] flex items-center gap-2.5 cursor-pointer"
              >
                <KeyRound className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.75} /> Change password
              </button>

              <div className="border-t border-[var(--border)] my-1.5" />
              <div className="px-3 pt-1">
                <Button variant="secondary" size="sm" className="w-full" onClick={() => { setUserOpen(false); onSignOut(); }}>
                  <LogOut className="w-3.5 h-3.5" strokeWidth={1.75} /> {t.signOut}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
