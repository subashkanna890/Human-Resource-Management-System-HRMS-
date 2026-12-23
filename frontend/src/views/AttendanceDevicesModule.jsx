import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle, ChevronDown, Clock, Coffee, Fingerprint, Info,
  LogIn, LogOut, MapPin, Plus, RefreshCw, ShieldCheck, Timer,
  User, Utensils, X,
} from 'lucide-react';
import { api } from '../api';
import AttendanceMap from '../components/attendance/AttendanceMap';
import GeofenceSettingsPanel from '../components/attendance/GeofenceSettingsPanel';
import EmployeeBreakSettingsPanel from './EmployeeBreakSettingsPanel';
import {
  computeTodaySummary,
  detectDeviceLocation,
  evaluateClientGeofence,
  formatClock12,
  formatDateRow,
  formatDurationHMS,
  formatFullDate,
  formatTimeShort,
  getTimezoneShort,
} from '../utils/attendanceUtils';

function getBreakIcon(code = '') {
  const c = String(code).toUpperCase();
  if (c.includes('LUNCH')) return Utensils;
  if (c.includes('TEA') || c.includes('SHORT') || c.includes('COFFEE')) return Coffee;
  return Timer;
}

export default function AttendanceDevicesModule({ data, refresh, notify, currentUser }) {
  const roleKey = currentUser?.role_key || currentUser?.dashboard_type || 'employee';
  const canManage = roleKey === 'system_admin' || roleKey === 'hr_admin' || roleKey === 'manager';

  const [activeTab, setActiveTab] = useState('my'); // my | team | kiosk | settings
  const [settingsSub, setSettingsSub] = useState('geofence'); // geofence | devices | overtime | breaks
  const [historyFilter, setHistoryFilter] = useState('week'); // today | week | month | custom
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [historyPage, setHistoryPage] = useState(1);
  const [teamQuery, setTeamQuery] = useState('');

  // Kiosk (admin only)
  const [kioskEmpId, setKioskEmpId] = useState(currentUser?.employee_id || (data?.employees?.[0]?.id ?? 1));
  const [syncingId, setSyncingId] = useState(null);
  const [newDev, setNewDev] = useState({ name: '', ip_address: '', protocol: 'ZKTeco TCP/IP', branch: 'Head Office', company_id: 1 });

  // Live clock (synced to server offset)
  const clockOffsetRef = useRef(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (data?.server_now_utc) {
      const sMs = Date.parse(data.server_now_utc);
      if (!Number.isNaN(sMs)) {
        clockOffsetRef.current = sMs - Date.now();
        setNowMs(sMs);
      }
    }
  }, [data?.server_now_utc]);
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now() + clockOffsetRef.current), 1000);
    return () => clearInterval(id);
  }, []);

  // Real browser GPS state (zero hardcoded locations)
  const [location, setLocation] = useState(null);
  const [locStatus, setLocStatus] = useState('idle'); // idle | loading | ready | denied | timeout | unavailable
  const [locError, setLocError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Break dropdown
  const [breakMenuOpen, setBreakMenuOpen] = useState(false);
  const [breakReason, setBreakReason] = useState('');
  const breakMenuRef = useRef(null);

  // Exception dialog (never silently discard checkout or outside-zone punch)
  const [exceptionOpen, setExceptionOpen] = useState(false);
  const [exceptionText, setExceptionText] = useState('');
  const [exceptionPromptMsg, setExceptionPromptMsg] = useState('');
  const [pendingAction, setPendingAction] = useState('shift'); // shift | break
  const [pendingBreak, setPendingBreak] = useState(null);

  // Mobile expandable map
  const [mobileMapOpen, setMobileMapOpen] = useState(true);

  useEffect(() => {
    const onDocClick = (e) => {
      if (breakMenuRef.current && !breakMenuRef.current.contains(e.target)) {
        setBreakMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const refreshLocation = useCallback(async (silent = false) => {
    setLocStatus('loading');
    setLocError('');
    try {
      const detected = await detectDeviceLocation();
      setLocation(detected);
      setLocStatus('ready');
      return detected;
    } catch (err) {
      const code = err?.code || 'UNAVAILABLE';
      setLocStatus(code === 'DENIED' ? 'denied' : code === 'TIMEOUT' ? 'timeout' : 'unavailable');
      setLocError(err?.message || 'Unable to detect location.');
      if (!silent) notify(err?.message || 'Unable to detect location.');
      return null;
    }
  }, [notify]);

  // Attempt initial real location fetch on mount (no hardcoded fallback)
  useEffect(() => {
    if (data?.geofence_settings?.enable_location_attendance !== false && locStatus === 'idle') {
      refreshLocation(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Logged-in employee identification (no manual switching on personal screen)
  const rawEmpId = Number(currentUser?.employee_id ?? 0);
  const currentEmp = data?.current_employee;
  const currentMatchesUser =
    Boolean(currentEmp) &&
    (rawEmpId > 0
      ? Number(currentEmp.id) === rawEmpId
      : Number(currentEmp.id || 0) <= 0 &&
        (!currentUser?.email || !currentEmp.work_email || currentEmp.work_email.toLowerCase() === currentUser.email.toLowerCase()));
  const me =
    (currentMatchesUser ? currentEmp : null) ||
    (rawEmpId > 0 ? (data?.employees || []).find((e) => e.id === rawEmpId) : null) || {
      id: rawEmpId,
      name: currentUser?.name || 'Employee',
      attendance_state: 'absent',
      avatar_url: '',
    };
  const empId = Number(me?.id ?? rawEmpId);
  const attState = me?.attendance_state || 'absent';
  const isCheckedIn = attState === 'present';
  const isOnBreak = attState === 'on_break';

  const mySessions = useMemo(
    () =>
      (currentMatchesUser ? data?.current_attendances : null) ||
      (rawEmpId > 0 ? (data?.attendances || []).filter((a) => a.employee_id === empId) : []),
    [currentMatchesUser, data?.current_attendances, data?.attendances, rawEmpId, empId],
  );

  const todaySummary = useMemo(() => computeTodaySummary(mySessions, nowMs), [mySessions, nowMs]);
  const isCheckedOutToday = !isCheckedIn && !isOnBreak && Boolean(todaySummary.latestCompleted);

  const breakSettings = data?.break_settings || {};
  const overrideKey = empId > 0 ? String(empId) : `user:${String(currentUser?.email || '').toLowerCase()}`;
  const overridesForEmp = (breakSettings.employee_overrides || {})[overrideKey] || {};
  const breakOptions = useMemo(
    () =>
      (breakSettings.break_types || [])
        .filter((b) => b.is_active !== false)
        .map((b) => ({ ...b, effective_minutes: Number(overridesForEmp[b.code] || b.duration_minutes || 15) })),
    [breakSettings.break_types, overridesForEmp],
  );

  const geofenceSettings = data?.geofence_settings || { enable_location_attendance: true };
  const geofence = useMemo(
    () => evaluateClientGeofence(location?.coords, location?.accuracy, geofenceSettings),
    [location?.coords, location?.accuracy, geofenceSettings],
  );

  // Break live timer
  const breakStartMs = me?.break_started_at ? Date.parse(me.break_started_at) : 0;
  const breakElapsedSecs = isOnBreak && breakStartMs ? Math.max(0, Math.floor((nowMs - breakStartMs) / 1000)) : 0;

  const submitPunch = async (actionType = 'shift', breakObj = null, exceptionReason = '') => {
    setSubmitting(true);
    setBreakMenuOpen(false);
    try {
      let loc = location;
      if (geofenceSettings.enable_location_attendance !== false && !exceptionReason) {
        const refreshed = await refreshLocation(true);
        if (refreshed) loc = refreshed;
      }
      const geoCheck = evaluateClientGeofence(loc?.coords, loc?.accuracy, geofenceSettings);
      const isCheckingIn = !isCheckedIn && !isOnBreak;

      if (isCheckingIn && geofenceSettings.require_gps && !loc && !exceptionReason) {
        setPendingAction(actionType);
        setPendingBreak(breakObj);
        setExceptionPromptMsg('GPS location is required for check-in. Enter a reason to submit an exception request.');
        setExceptionOpen(true);
        return;
      }

      if (isCheckingIn && geofenceSettings.enable_geofencing && geoCheck.status === 'outside_zone' && !geofenceSettings.allow_remote && !exceptionReason) {
        setPendingAction(actionType);
        setPendingBreak(breakObj);
        setExceptionPromptMsg(`You are ${geoCheck.distance} m outside ${geoCheck.office}. Submit a reason to continue.`);
        setExceptionOpen(true);
        return;
      }

      const useBreak = isCheckedIn && actionType === 'break' && breakObj;
      const res = await api.punchAttendance({
        employee_id: empId,
        user_email: currentUser?.email || '',
        user_name: currentUser?.name || '',
        mode: 'web_attendance',
        location_name: geoCheck.office || loc?.address || 'Web Attendance',
        location_address: loc?.address || '',
        gps_coords: loc?.coordsString || '',
        gps_accuracy: loc?.accuracy || 0,
        exception_reason: exceptionReason,
        browser_info: navigator.userAgent.slice(0, 80),
        punch_type: useBreak ? 'break' : 'shift',
        break_code: useBreak ? breakObj.code : '',
        break_name: useBreak ? breakObj.name : '',
        break_reason: useBreak ? breakReason : '',
      });

      if (res.action === 'break_check_out') {
        notify(`${res.break_name} started (${res.allowed_minutes}m)`);
        setBreakReason('');
      } else if (res.action === 'check_in' && res.resumed_from_break) {
        notify(`Resumed work from ${res.break_name}`);
      } else if (res.action === 'check_out') {
        notify(res.needs_review
          ? `Checked out (${res.worked_hours} hrs — flagged for HR review)`
          : `Checked out at ${formatTimeShort(res.time)}`);
      } else {
        notify(`Checked in at ${formatTimeShort(res.time)}`);
      }
      setExceptionOpen(false);
      setExceptionText('');
      await refresh();
    } catch (err) {
      notify(err.message || 'Attendance action failed');
    } finally {
      setSubmitting(false);
    }
  };

  // Filtered personal attendance history
  const filteredHistory = useMemo(() => {
    const now = new Date(nowMs);
    const todayStr = now.toISOString().slice(0, 10);
    const weekAgo = new Date(now.getTime() - 7 * 86400000).toISOString().slice(0, 10);
    const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    return mySessions.filter((s) => {
      const d = String(s.check_in || '').slice(0, 10);
      if (historyFilter === 'today') return d === todayStr;
      if (historyFilter === 'week') return d >= weekAgo;
      if (historyFilter === 'month') return d >= monthStart;
      if (historyFilter === 'custom') {
        if (customFrom && d < customFrom) return false;
        if (customTo && d > customTo) return false;
      }
      return true;
    });
  }, [mySessions, historyFilter, customFrom, customTo, nowMs]);

  const pageSize = 8;
  const totalPages = Math.max(1, Math.ceil(filteredHistory.length / pageSize));
  const pageItems = filteredHistory.slice((historyPage - 1) * pageSize, historyPage * pageSize);

  const nowDate = new Date(nowMs);
  const tzShort = getTimezoneShort(nowDate);
  const initials = String(me?.name || currentUser?.name || 'U')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

  const statusBadge = isOnBreak
    ? { label: `On ${me?.active_break_name || 'Break'}`, bg: 'var(--warning-soft)', color: 'var(--warning-text)', border: 'var(--warning-border)', dot: 'var(--warning)' }
    : isCheckedIn
      ? { label: 'Checked in', bg: 'var(--success-soft)', color: 'var(--success-text)', border: 'var(--success-border)', dot: 'var(--success)' }
      : isCheckedOutToday
        ? { label: 'Checked out', bg: 'var(--bg-secondary)', color: 'var(--text-secondary)', border: 'var(--border-primary)', dot: 'var(--text-secondary)' }
        : { label: 'Not checked in', bg: 'var(--bg-secondary)', color: 'var(--text-secondary)', border: 'var(--border-primary)', dot: 'var(--text-secondary)' };

  const locationSummaryStyle =
    geofence.status === 'within_zone'
      ? { backgroundColor: 'var(--success-soft)', color: 'var(--success-text)' }
      : geofence.status === 'outside_zone' || locStatus === 'denied' || locStatus === 'timeout' || locStatus === 'unavailable' || geofence.status === 'low_accuracy'
        ? { backgroundColor: 'var(--warning-soft)', color: 'var(--warning-text)' }
        : { backgroundColor: 'var(--brand-magenta-soft)', color: 'var(--brand-link)' };

  const tabs = [
    { id: 'my', label: 'My attendance' },
    ...(canManage ? [{ id: 'team', label: 'Team logs' }] : []),
    ...(canManage ? [{ id: 'kiosk', label: 'Kiosk' }] : []),
    ...(canManage ? [{ id: 'settings', label: 'Settings' }] : []),
  ];

  const handleKioskPunch = async () => {
    try {
      const res = await api.punchAttendance({
        employee_id: Number(kioskEmpId),
        mode: 'web_kiosk',
        location_name: 'Office Kiosk',
      });
      notify(`${res.employee}: ${res.action.replace('_', ' ').toUpperCase()} at ${formatTimeShort(res.time)}`);
      refresh();
    } catch (err) {
      notify(err.message || 'Kiosk punch failed');
    }
  };

  const handleSync = async (id) => {
    setSyncingId(id);
    try {
      await api.syncDevice(id);
      notify('Biometric terminal synchronized');
      refresh();
    } catch (err) {
      notify(err.message || 'Sync failed');
    } finally {
      setSyncingId(null);
    }
  };

  const teamRows = (data?.attendances || []).filter((a) => {
    if (!teamQuery.trim()) return true;
    const q = teamQuery.toLowerCase();
    return String(a.employee_name || '').toLowerCase().includes(q) || String(a.location_name || '').toLowerCase().includes(q);
  });

  return (
    <div className="flex-1 h-full min-h-0 flex flex-col overflow-hidden bg-[var(--bg-primary)]">
      {/* Horizontal Underline Tab Navigation */}
      <div className="bg-[var(--bg-card)] border-b border-[var(--border-primary)] px-4 sm:px-6 shrink-0">
        <div className="flex items-center gap-6 overflow-x-auto no-scrollbar">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`py-3.5 text-[14px] font-bold whitespace-nowrap shrink-0 border-b-2 transition-colors duration-200 cursor-pointer ${
                  active
                    ? 'border-[#DB1577] text-[#DB1577]'
                    : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Scrollable Content */}
      <div className="flex-1 min-h-0 overflow-y-auto nx-scroll px-4 sm:px-6 py-5 sm:py-6 space-y-5">
        {activeTab === 'my' && (
          <div className="max-w-[1280px] mx-auto space-y-5">
            {/* Main Horizontal Attendance Card (42% Left / 58% Right, auto height) */}
            <div className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-[20px] p-5 sm:p-7 shadow-[0_2px_12px_rgba(17,24,39,0.04)] grid grid-cols-1 lg:grid-cols-[42%_1fr] gap-6 items-start">
              {/* LEFT SECTION (42%) */}
              <div className="flex flex-col justify-between gap-5 lg:pr-6 lg:border-r lg:border-[var(--border-primary)]">
                {/* Employee Profile + Status */}
                <div className="flex items-center gap-3.5">
                  {me?.avatar_url ? (
                    <img
                      src={me.avatar_url}
                      alt={me.name}
                      className="w-12 h-12 rounded-full object-cover border border-[var(--border-primary)] shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-[#FDF0F6] text-[#DB1577] border border-[#FBCFE8] flex items-center justify-center font-extrabold text-[15px] shrink-0">
                      {initials}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                    <h2 className="text-[19px] sm:text-[20px] font-bold text-[var(--text-primary)] truncate">
                      {me?.name || currentUser?.name}
                    </h2>
                    <span
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-bold border whitespace-nowrap"
                      style={{
                        backgroundColor: statusBadge.bg,
                        color: statusBadge.color,
                        borderColor: statusBadge.border,
                      }}
                    >
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: statusBadge.dot }} />
                      {statusBadge.label}
                    </span>
                  </div>
                </div>

                {/* Live Digital Clock + Date */}
                <div className="space-y-1">
                  <div className="flex items-baseline gap-2.5">
                    <span className="text-[44px] sm:text-[56px] xl:text-[60px] font-bold tracking-[-0.03em] leading-none text-[var(--text-primary)] tabular-nums">
                      {formatClock12(nowDate)}
                    </span>
                    {tzShort && (
                      <span className="text-[14px] font-semibold text-[var(--text-secondary)] uppercase">
                        {tzShort}
                      </span>
                    )}
                  </div>
                  <div className="text-[14px] text-[var(--text-secondary)]">
                    {formatFullDate(nowDate)}
                  </div>
                </div>

                {/* Live Worked / Break Summary */}
                {(isCheckedIn || isOnBreak || isCheckedOutToday) && (
                  <div className="grid grid-cols-2 gap-3 p-3.5 rounded-[14px] bg-[var(--bg-secondary)] border border-[var(--border-primary)]">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                        {isOnBreak ? 'Break Timer' : "Today's Worked"}
                      </div>
                      <div className={`text-[18px] font-bold tabular-nums mt-0.5 ${isOnBreak ? 'text-[#EA580C]' : 'text-[var(--text-primary)]'}`}>
                        {isOnBreak
                          ? formatDurationHMS(breakElapsedSecs)
                          : formatDurationHMS(todaySummary.totalSecondsToday)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                        {isCheckedOutToday ? 'Check In / Out' : 'Total Break'}
                      </div>
                      <div className="text-[14px] font-bold text-[var(--text-primary)] mt-1">
                        {isCheckedOutToday
                          ? `${formatTimeShort(todaySummary.latestCompleted?.check_in)} – ${formatTimeShort(todaySummary.latestCompleted?.check_out)}`
                          : `${todaySummary.totalBreakMinutes}m`}
                      </div>
                    </div>
                  </div>
                )}

                {todaySummary.hasStaleOpen && (
                  <div className="flex items-start gap-2 p-3 rounded-[12px] bg-[#FFF7ED] border border-[#FED7AA] text-[#C2410C] text-[12px] font-medium">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>Open session exceeds 16 hours. Checking out will flag it for HR review.</span>
                  </div>
                )}

                {/* Primary Actions */}
                <div className="space-y-2.5">
                  {isOnBreak ? (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => submitPunch('shift')}
                      className="w-full h-[56px] rounded-[14px] text-white font-bold text-[15px] flex items-center justify-center gap-2.5 transition-all duration-200 hover:brightness-105 active:scale-[0.99] cursor-pointer disabled:opacity-60"
                      style={{ background: 'linear-gradient(110deg, #16A34A 0%, #15803D 100%)' }}
                    >
                      <LogIn className="w-5 h-5" />
                      {submitting ? 'Resuming…' : `Resume Work (End ${me?.active_break_name || 'Break'})`}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => submitPunch('shift')}
                      className="w-full h-[56px] rounded-[14px] text-white font-bold text-[15px] flex items-center justify-center gap-2.5 transition-all duration-200 hover:brightness-105 active:scale-[0.99] cursor-pointer disabled:opacity-60"
                      style={{ background: 'linear-gradient(110deg, #DB1577 0%, #FF601B 100%)' }}
                    >
                      {isCheckedIn ? <LogOut className="w-5 h-5" /> : <LogIn className="w-5 h-5" />}
                      {submitting
                        ? 'Processing…'
                        : isCheckedIn
                          ? 'Check out'
                          : isCheckedOutToday
                            ? 'Check in again'
                            : 'Check in'}
                    </button>
                  )}

                  {/* Compact Take a Break Dropdown (only when checked in) */}
                  {isCheckedIn && breakOptions.length > 0 && (
                    <div className="relative" ref={breakMenuRef}>
                      <button
                        type="button"
                        onClick={() => setBreakMenuOpen((o) => !o)}
                        className="w-full h-[42px] rounded-[12px] border border-[var(--border-primary)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] font-semibold text-[13px] flex items-center justify-center gap-2 cursor-pointer transition-colors"
                      >
                        <Coffee className="w-4 h-4 text-[#FF601B]" />
                        Take a Break
                        <ChevronDown className={`w-4 h-4 text-[var(--text-secondary)] transition-transform ${breakMenuOpen ? 'rotate-180' : ''}`} />
                      </button>
                      {breakMenuOpen && (
                        <div className="absolute left-0 right-0 mt-2 bg-[var(--bg-dropdown)] border border-[var(--border-primary)] rounded-[14px] shadow-[var(--shadow-overlay)] p-2 z-30 space-y-1">
                          {breakOptions.map((brk) => {
                            const Icon = getBreakIcon(brk.code);
                            return (
                              <button
                                key={brk.code}
                                type="button"
                                onClick={() => submitPunch('break', brk)}
                                className="w-full px-3 py-2.5 rounded-[10px] hover:bg-[var(--bg-hover)] flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
                              >
                                <span className="flex items-center gap-2.5 text-[13px] font-semibold text-[var(--text-primary)]">
                                  <Icon className="w-4 h-4 text-[#DB1577]" />
                                  {brk.name}
                                </span>
                                <span className="text-[11px] font-mono font-semibold text-[var(--text-secondary)]">
                                  {brk.effective_minutes}m
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* RIGHT SECTION (58%) — Real Interactive Leaflet Map */}
              <div className="flex flex-col gap-3">
                <div className="flex sm:hidden items-center justify-between">
                  <span className="text-[12px] font-semibold text-[var(--text-secondary)]">Location Map</span>
                  <button
                    type="button"
                    onClick={() => setMobileMapOpen((v) => !v)}
                    className="text-[12px] font-bold text-[#DB1577] cursor-pointer"
                  >
                    {mobileMapOpen ? 'Hide map' : 'Show map'}
                  </button>
                </div>

                <div className={mobileMapOpen ? 'block' : 'hidden sm:block'}>
                  <AttendanceMap
                    location={location}
                    geofence={geofence}
                    status={locStatus}
                    errorMessage={locError}
                    onRetry={() => refreshLocation(false)}
                  />
                </div>

                {/* Location Summary Row */}
                <div className="flex items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-[12px] flex items-center justify-center shrink-0" style={locationSummaryStyle}>
                      <MapPin className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[14px] font-bold text-[var(--text-primary)] truncate">
                        {geofence.office || location?.address || (locStatus === 'loading' ? 'Getting your location…' : 'Location unavailable')}
                      </div>
                      <div className="text-[12px] text-[var(--text-secondary)] flex flex-wrap items-center gap-x-1.5">
                        <span>{locStatus === 'loading' ? 'Detecting GPS coordinates…' : geofence.label}</span>
                        {location?.accuracy != null && (
                          <span>· Accuracy ±{location.accuracy} m</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => refreshLocation(false)}
                    disabled={locStatus === 'loading'}
                    aria-label="Refresh location"
                    title="Refresh location"
                    className="w-10 h-10 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] flex items-center justify-center shrink-0 cursor-pointer transition-colors disabled:opacity-60"
                  >
                    <RefreshCw className={`w-4 h-4 ${locStatus === 'loading' ? 'animate-spin' : ''}`} />
                  </button>
                </div>

                <div className="text-[12px] text-[var(--text-secondary)] flex items-center gap-1.5 pt-0.5 border-t border-[var(--border-primary)]/70">
                  <Info className="w-3.5 h-3.5 shrink-0" />
                  <span>Location captured at check-in and check-out only.</span>
                </div>
              </div>
            </div>

            {/* Full-Width Attendance History Card */}
            <div className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-[18px] overflow-hidden shadow-[0_2px_10px_rgba(17,24,39,0.03)]">
              <div className="px-5 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-primary)]">
                <h3 className="text-[17px] font-bold text-[var(--text-primary)]">My attendance history</h3>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={historyFilter}
                    onChange={(e) => {
                      setHistoryFilter(e.target.value);
                      setHistoryPage(1);
                    }}
                    className="px-3.5 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-card)] text-[var(--text-primary)] text-[13px] font-semibold cursor-pointer"
                  >
                    <option value="today">Today</option>
                    <option value="week">This week</option>
                    <option value="month">This month</option>
                    <option value="custom">Custom range</option>
                  </select>
                  {historyFilter === 'custom' && (
                    <div className="flex items-center gap-1.5 text-[12px]">
                      <input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} className="px-2.5 py-1.5 rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]" />
                      <span className="text-[var(--text-secondary)]">to</span>
                      <input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} className="px-2.5 py-1.5 rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]" />
                    </div>
                  )}
                </div>
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-[13.5px]">
                  <thead className="bg-[var(--bg-table-header)] text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                    <tr>
                      <th className="px-6 py-3.5">Date</th>
                      <th className="px-4 py-3.5">Check In</th>
                      <th className="px-4 py-3.5">Check Out</th>
                      <th className="px-4 py-3.5">Break</th>
                      <th className="px-4 py-3.5">Worked</th>
                      <th className="px-4 py-3.5">Location</th>
                      <th className="px-6 py-3.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-primary)]">
                    {pageItems.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-6 py-8 text-center text-[var(--text-secondary)]">
                          No attendance records for the selected period.
                        </td>
                      </tr>
                    ) : pageItems.map((a) => {
                      const hrs = Number(a.worked_hours || 0);
                      const flagged = hrs > 16;
                      return (
                        <tr key={a.id} className="hover:bg-[var(--bg-hover)] transition-colors">
                          <td className="px-6 py-3.5 font-semibold text-[var(--text-primary)] whitespace-nowrap">{formatDateRow(a.check_in)}</td>
                          <td className="px-4 py-3.5 font-mono text-[12.5px] text-[var(--text-primary)] whitespace-nowrap">{formatTimeShort(a.check_in)}</td>
                          <td className="px-4 py-3.5 font-mono text-[12.5px] text-[var(--text-primary)] whitespace-nowrap">
                            {a.check_out ? formatTimeShort(a.check_out) : <span className="font-sans font-semibold text-[#16A34A]">Active</span>}
                          </td>
                          <td className="px-4 py-3.5 text-[var(--text-secondary)]">{a.break_minutes ? `${a.break_minutes}m` : '—'}</td>
                          <td className="px-4 py-3.5 font-bold text-[var(--text-primary)] tabular-nums">
                            {a.check_out ? `${hrs.toFixed(2)} hrs` : '—'}
                          </td>
                          <td className="px-4 py-3.5 text-[var(--text-secondary)] max-w-[200px] truncate">{a.location_name || '—'}</td>
                          <td className="px-6 py-3.5">
                            {flagged ? (
                              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FFF7ED] text-[#C2410C] border border-[#FED7AA]">
                                Review
                              </span>
                            ) : !a.check_out ? (
                              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#ECFDF3] text-[#15803D] border border-[#BBF7D0]">
                                Active
                              </span>
                            ) : a.check_out_type === 'break' ? (
                              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FFF7ED] text-[#C2410C] border border-[#FED7AA]">
                                {a.break_type_name || 'Break'}
                              </span>
                            ) : (
                              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--bg-secondary)] text-[var(--text-secondary)]">
                                Complete
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Compact Cards */}
              <div className="md:hidden divide-y divide-[var(--border-primary)]">
                {pageItems.length === 0 ? (
                  <div className="p-6 text-center text-[13px] text-[var(--text-secondary)]">
                    No attendance records for the selected period.
                  </div>
                ) : pageItems.map((a) => (
                  <div key={a.id} className="p-4 space-y-2 text-[13px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[var(--text-primary)]">{formatDateRow(a.check_in)}</span>
                      <span className="font-bold text-[var(--text-primary)] tabular-nums">
                        {a.check_out ? `${Number(a.worked_hours || 0).toFixed(2)} hrs` : 'Active'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[12px] text-[var(--text-secondary)]">
                      <span>{formatTimeShort(a.check_in)} → {a.check_out ? formatTimeShort(a.check_out) : 'Now'}</span>
                      <span>Break: {a.break_minutes ? `${a.break_minutes}m` : '—'}</span>
                    </div>
                    <div className="text-[12px] text-[var(--text-secondary)] truncate">{a.location_name || '—'}</div>
                  </div>
                ))}
              </div>

              {totalPages > 1 && (
                <div className="px-6 py-3 border-t border-[var(--border-primary)] flex items-center justify-between text-[12px] text-[var(--text-secondary)]">
                  <span>Page {historyPage} of {totalPages}</span>
                  <div className="flex gap-2">
                    <button type="button" disabled={historyPage <= 1} onClick={() => setHistoryPage((p) => p - 1)} className="px-3 py-1 rounded-[8px] border border-[var(--border-primary)] disabled:opacity-40 cursor-pointer">Prev</button>
                    <button type="button" disabled={historyPage >= totalPages} onClick={() => setHistoryPage((p) => p + 1)} className="px-3 py-1 rounded-[8px] border border-[var(--border-primary)] disabled:opacity-40 cursor-pointer">Next</button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Authorized TEAM LOGS tab */}
        {activeTab === 'team' && canManage && (
          <div className="max-w-[1280px] mx-auto bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-[18px] overflow-hidden">
            <div className="px-6 py-4 border-b border-[var(--border-primary)] flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-[17px] font-bold text-[var(--text-primary)]">Team Attendance Logs</h3>
              <input
                value={teamQuery}
                onChange={(e) => setTeamQuery(e.target.value)}
                placeholder="Search employee or location…"
                className="px-3.5 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)] text-[13px] w-full sm:w-72"
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[13.5px]">
                <thead className="bg-[var(--bg-table-header)] text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  <tr>
                    <th className="px-6 py-3">Employee</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Check In</th>
                    <th className="px-4 py-3">Check Out</th>
                    <th className="px-4 py-3">Break</th>
                    <th className="px-4 py-3">Worked</th>
                    <th className="px-4 py-3">Location</th>
                    <th className="px-6 py-3">Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-primary)]">
                  {teamRows.map((a) => (
                    <tr key={a.id} className="hover:bg-[var(--bg-hover)]">
                      <td className="px-6 py-3 font-bold text-[var(--text-primary)]">{a.employee_name}</td>
                      <td className="px-4 py-3 text-[var(--text-secondary)] whitespace-nowrap">{formatDateRow(a.check_in)}</td>
                      <td className="px-4 py-3 font-mono text-[12px] text-[var(--text-primary)]">{formatTimeShort(a.check_in)}</td>
                      <td className="px-4 py-3 font-mono text-[12px] text-[var(--text-primary)]">
                        {a.check_out ? formatTimeShort(a.check_out) : <span className="font-sans font-semibold text-[#16A34A]">Active</span>}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">{a.break_minutes ? `${a.break_minutes}m` : '—'}</td>
                      <td className="px-4 py-3 font-bold text-[var(--text-primary)] tabular-nums">
                        {a.check_out ? `${Number(a.worked_hours || 0).toFixed(2)} hrs` : '—'}
                        {Number(a.worked_hours || 0) > 16 && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[#FFF7ED] text-[#C2410C] text-[10px] font-bold">Review</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-secondary)] max-w-[180px] truncate">{a.location_name || '—'}</td>
                      <td className="px-6 py-3 capitalize text-[var(--text-secondary)]">{String(a.in_mode || '').replace('_', ' ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Authorized KIOSK tab */}
        {activeTab === 'kiosk' && canManage && (
          <div className="max-w-lg mx-auto bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-[20px] p-7 space-y-5 shadow-[var(--shadow-card)]">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-[12px] bg-[#FDF0F6] text-[#DB1577] flex items-center justify-center">
                <User className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-[17px] font-bold text-[var(--text-primary)]">Office Kiosk Mode</h3>
                <p className="text-[13px] text-[var(--text-secondary)]">Authorized terminal punch for shared front-desk devices.</p>
              </div>
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[var(--text-secondary)] mb-1.5">Select Employee</label>
              <select
                value={kioskEmpId}
                onChange={(e) => setKioskEmpId(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)] text-[14px]"
              >
                {(data?.employees || []).map((e) => (
                  <option key={e.id} value={e.id}>{e.name} ({e.employee_code})</option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={handleKioskPunch}
              className="w-full h-[52px] rounded-[14px] text-white font-bold text-[15px] flex items-center justify-center gap-2 cursor-pointer hover:brightness-105 transition-all"
              style={{ background: 'linear-gradient(110deg, #DB1577 0%, #FF601B 100%)' }}
            >
              <ShieldCheck className="w-5 h-5" /> Record Kiosk Punch
            </button>
          </div>
        )}

        {/* Authorized SETTINGS tab (Geofencing, Biometric Devices, Overtime, Breaks) */}
        {activeTab === 'settings' && canManage && (
          <div className="max-w-[1280px] mx-auto space-y-5">
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'geofence', label: 'Location & Geofencing' },
                { id: 'devices', label: 'Biometric Devices' },
                { id: 'overtime', label: 'Overtime & Extra Hours' },
                { id: 'breaks', label: 'Break Checkout Settings' },
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSettingsSub(s.id)}
                  className={`px-4 py-2 rounded-[10px] text-[13px] font-bold border transition-colors cursor-pointer ${
                    settingsSub === s.id
                      ? 'bg-[#DB1577] border-[#DB1577] text-white'
                      : 'bg-[var(--bg-card)] border-[var(--border-primary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {settingsSub === 'geofence' && (
              <GeofenceSettingsPanel data={data} refresh={refresh} notify={notify} />
            )}

            {settingsSub === 'devices' && (
              <div className="space-y-4">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await api.createDevice(newDev);
                    setNewDev({ ...newDev, name: '', ip_address: '' });
                    notify('Biometric device registered');
                    refresh();
                  }}
                  className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-[16px] p-5 flex flex-wrap gap-3 items-end text-[13px]"
                >
                  <div className="flex-1 min-w-[180px]">
                    <label className="text-[12px] font-semibold text-[var(--text-secondary)] block mb-1">Device Name</label>
                    <input required value={newDev.name} onChange={(e) => setNewDev({ ...newDev, name: e.target.value })} placeholder="e.g. DXB-ZKTeco-02" className="w-full border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)] rounded-[10px] px-3 py-2" />
                  </div>
                  <div>
                    <label className="text-[12px] font-semibold text-[var(--text-secondary)] block mb-1">IP : Port</label>
                    <input required value={newDev.ip_address} onChange={(e) => setNewDev({ ...newDev, ip_address: e.target.value })} placeholder="10.40.2.20:4370" className="border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)] rounded-[10px] px-3 py-2" />
                  </div>
                  <div>
                    <label className="text-[12px] font-semibold text-[var(--text-secondary)] block mb-1">Protocol</label>
                    <select value={newDev.protocol} onChange={(e) => setNewDev({ ...newDev, protocol: e.target.value })} className="border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)] rounded-[10px] px-3 py-2">
                      <option>ZKTeco TCP/IP</option><option>Suprema BioStar API</option><option>Hikvision ISAPI Webhook</option><option>Matrix COSEC SDK</option>
                    </select>
                  </div>
                  <button type="submit" className="h-[38px] px-4 rounded-[10px] bg-[#DB1577] text-white font-bold flex items-center gap-1.5 cursor-pointer"><Plus className="w-4 h-4" /> Add Device</button>
                </form>

                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {(data?.devices || []).map((dev) => (
                    <div key={dev.id} className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-[16px] p-5 flex items-center justify-between gap-3">
                      <div>
                        <div className="font-bold text-[15px] text-[var(--text-primary)] flex items-center gap-2">
                          <Fingerprint className="w-4 h-4 text-[#DB1577]" /> {dev.name}
                        </div>
                        <div className="text-[12px] text-[var(--text-secondary)] mt-1">{dev.protocol} · {dev.ip_address}</div>
                        <div className="text-[12px] text-[#DB1577] mt-1.5 font-semibold">
                          Punches: {dev.total_punches} · Sync: {dev.last_sync}
                        </div>
                      </div>
                      <button type="button" onClick={() => handleSync(dev.id)} className="px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] text-[12px] font-bold text-[var(--text-primary)] flex items-center gap-1.5 cursor-pointer">
                        <RefreshCw className={`w-4 h-4 ${syncingId === dev.id ? 'animate-spin' : ''}`} /> Sync
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {settingsSub === 'overtime' && (
              <div className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-[16px] overflow-hidden">
                <div className="px-6 py-4 border-b border-[var(--border-primary)] font-bold text-[15px] text-[var(--text-primary)] flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#DB1577]" /> Overtime &amp; Extra Hours Summary
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[13.5px]">
                    <thead className="bg-[var(--bg-table-header)] text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                      <tr><th className="px-6 py-3">Employee</th><th className="px-4 py-3">Country</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Worked</th><th className="px-6 py-3">Overtime</th></tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-primary)]">
                      {(data?.attendances || []).filter((a) => a.overtime_hours > 0).map((a) => (
                        <tr key={a.id}>
                          <td className="px-6 py-3 font-bold text-[var(--text-primary)]">{a.employee_name}</td>
                          <td className="px-4 py-3 text-[var(--text-secondary)]">{a.country_code}</td>
                          <td className="px-4 py-3 text-[var(--text-secondary)]">{formatDateRow(a.check_in)}</td>
                          <td className="px-4 py-3 text-[var(--text-primary)] tabular-nums">{Number(a.worked_hours || 0).toFixed(2)} hrs</td>
                          <td className="px-6 py-3 font-bold text-[#DB1577] tabular-nums">+{Number(a.overtime_hours || 0).toFixed(2)} hrs</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {settingsSub === 'breaks' && (
              <EmployeeBreakSettingsPanel user={currentUser} data={data} refresh={refresh} notify={notify} />
            )}
          </div>
        )}
      </div>

      {/* Outside-Zone / GPS-Required Exception Modal */}
      {exceptionOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]">
          <div className="w-full max-w-md bg-[var(--bg-modal)] border border-[var(--border-primary)] rounded-[18px] shadow-[var(--shadow-overlay)] p-6 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-[#EA580C] font-bold text-[15px]">
                <AlertTriangle className="w-5 h-5" /> Location Exception Request
              </div>
              <button type="button" onClick={() => setExceptionOpen(false)} className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-[13px] text-[var(--text-secondary)]">{exceptionPromptMsg}</p>
            <textarea
              rows={3}
              value={exceptionText}
              onChange={(e) => setExceptionText(e.target.value)}
              placeholder="Explain why you are checking in outside the approved zone or without GPS…"
              className="w-full p-3 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)] text-[13px]"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setExceptionOpen(false)} className="px-4 py-2 rounded-[10px] border border-[var(--border-primary)] text-[13px] font-semibold text-[var(--text-primary)] cursor-pointer">
                Cancel
              </button>
              <button
                type="button"
                disabled={!exceptionText.trim() || submitting}
                onClick={() => submitPunch(pendingAction, pendingBreak, exceptionText.trim())}
                className="px-4 py-2 rounded-[10px] bg-[#DB1577] text-white text-[13px] font-bold disabled:opacity-50 cursor-pointer"
              >
                Submit Exception &amp; Proceed
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
