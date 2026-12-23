import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown, Coffee, LogIn, LogOut, MapPin, Timer, Utensils, X,
} from 'lucide-react';
import { api } from '../api';
import {
  computeTodaySummary,
  detectDeviceLocation,
  evaluateClientGeofence,
  formatClock12,
  formatDurationHMS,
  formatFullDate,
} from '../utils/attendanceUtils';

function getBreakIcon(code = '') {
  const c = String(code).toUpperCase();
  if (c.includes('LUNCH')) return Utensils;
  if (c.includes('TEA') || c.includes('SHORT') || c.includes('COFFEE')) return Coffee;
  return Timer;
}

export default function AttendanceSystray({ user, data, refresh, notify, navigateTo }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState('attendance'); // attendance | timesheets
  const [breakMenuOpen, setBreakMenuOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [locSummary, setLocSummary] = useState(null);
  const [tsForm, setTsForm] = useState({ project_name: 'HRMS Flutter App', task_name: '', unit_amount: 1.0 });

  const clockOffsetRef = useRef(0);
  const [tickNow, setTickNow] = useState(() => Date.now());
  useEffect(() => {
    if (data?.server_now_utc) {
      const sMs = Date.parse(data.server_now_utc);
      if (!Number.isNaN(sMs)) {
        clockOffsetRef.current = sMs - Date.now();
        setTickNow(sMs);
      }
    }
  }, [data?.server_now_utc]);

  useEffect(() => {
    if (!open) return undefined;
    const id = setInterval(() => setTickNow(Date.now() + clockOffsetRef.current), 1000);
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setBreakMenuOpen(false);
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearInterval(id);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  // Fetch compact location status when popup opens
  useEffect(() => {
    if (!open || locSummary || data?.geofence_settings?.enable_location_attendance === false) return;
    detectDeviceLocation()
      .then((loc) => setLocSummary({ ok: true, loc }))
      .catch((err) => setLocSummary({ ok: false, message: err?.message || 'Location unavailable' }));
  }, [open, locSummary, data?.geofence_settings?.enable_location_attendance]);

  const settings = data?.settings || {};
  if (settings.attendances_from_backend === false) return null;

  const rawEmpId = Number(user?.employee_id ?? 0);
  const currentEmp = data?.current_employee;
  const currentMatchesUser =
    Boolean(currentEmp) &&
    (rawEmpId > 0
      ? Number(currentEmp.id) === rawEmpId
      : Number(currentEmp.id || 0) <= 0 &&
        (!user?.email || !currentEmp.work_email || currentEmp.work_email.toLowerCase() === user.email.toLowerCase()));
  const emp =
    (currentMatchesUser ? currentEmp : null) ||
    (rawEmpId > 0 ? (data?.employees || []).find((e) => e.id === rawEmpId) : null) || {
      id: rawEmpId,
      name: user?.name || 'User',
      attendance_state: 'absent',
    };
  const empId = Number(emp?.id ?? rawEmpId);
  const attState = emp?.attendance_state || 'absent';
  const isCheckedIn = attState === 'present';
  const isOnBreak = attState === 'on_break';

  const mySessions = useMemo(
    () =>
      (currentMatchesUser ? data?.current_attendances : null) ||
      (rawEmpId > 0 ? (data?.attendances || []).filter((a) => a.employee_id === empId) : []),
    [currentMatchesUser, data?.current_attendances, data?.attendances, rawEmpId, empId],
  );
  const todaySummary = useMemo(() => computeTodaySummary(mySessions, tickNow), [mySessions, tickNow]);

  const breakSettings = data?.break_settings || {};
  const overrideKey = empId > 0 ? String(empId) : `user:${String(user?.email || '').toLowerCase()}`;
  const overridesForEmp = (breakSettings.employee_overrides || {})[overrideKey] || {};
  const breakOptions = useMemo(
    () =>
      (breakSettings.break_types || [])
        .filter((b) => b.is_active !== false)
        .map((b) => ({ ...b, effective_minutes: Number(overridesForEmp[b.code] || b.duration_minutes || 15) })),
    [breakSettings.break_types, overridesForEmp],
  );

  const geofence = evaluateClientGeofence(
    locSummary?.loc?.coords,
    locSummary?.loc?.accuracy,
    data?.geofence_settings,
  );

  const breakStartMs = emp?.break_started_at ? Date.parse(emp.break_started_at) : 0;
  const breakElapsedSecs = isOnBreak && breakStartMs ? Math.max(0, Math.floor((tickNow - breakStartMs) / 1000)) : 0;

  const executePunch = async (punchType = 'shift', brk = null) => {
    setSubmitting(true);
    setBreakMenuOpen(false);
    try {
      const loc = locSummary?.ok ? locSummary.loc : null;
      const useBreak = isCheckedIn && punchType === 'break' && brk;
      const res = await api.punchAttendance({
        employee_id: empId,
        user_email: user?.email || '',
        user_name: user?.name || '',
        mode: 'systray',
        location_name: geofence.office || loc?.address || 'Web Attendance',
        location_address: loc?.address || '',
        gps_coords: loc?.coordsString || '',
        gps_accuracy: loc?.accuracy || 0,
        browser_info: navigator.userAgent.slice(0, 60),
        punch_type: useBreak ? 'break' : 'shift',
        break_code: useBreak ? brk.code : '',
        break_name: useBreak ? brk.name : '',
      });
      if (res.action === 'break_check_out') {
        notify(`${res.break_name} started (${res.allowed_minutes}m)`);
      } else if (res.action === 'check_in' && res.resumed_from_break) {
        notify(`Resumed work from ${res.break_name}`);
      } else {
        notify(`${res.action === 'check_in' ? 'Checked in' : 'Checked out'}`);
      }
      await refresh();
    } catch (err) {
      notify(err.message || 'Attendance action failed');
    } finally {
      setSubmitting(false);
    }
  };

  const statusBadge = isOnBreak
    ? { label: `On ${emp?.active_break_name || 'Break'}`, bg: 'var(--warning-soft)', color: 'var(--warning-text)', border: 'var(--warning-border)', dot: 'var(--warning)' }
    : isCheckedIn
      ? { label: 'Checked in', bg: 'var(--success-soft)', color: 'var(--success-text)', border: 'var(--success-border)', dot: 'var(--success)' }
      : { label: 'Not checked in', bg: 'var(--bg-secondary)', color: 'var(--text-secondary)', border: 'var(--border-primary)', dot: 'var(--text-secondary)' };

  const nowDate = new Date(tickNow);

  return (
    <div className="relative">
      {/* Top Navbar Status Dot */}
      <button
        type="button"
        aria-label="Attendance status"
        onClick={() => setOpen((o) => !o)}
        className="min-w-[44px] min-h-[44px] px-2 rounded-full hover:bg-[var(--bg-hover)] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
        title={statusBadge.label}
      >
        <span
          className={`w-3 h-3 rounded-full ring-2 ring-[var(--bg-header)] ${
            isOnBreak ? 'bg-[#FF601B] animate-pulse' : isCheckedIn ? 'bg-[#16A34A]' : 'bg-[#DC2626]'
          }`}
        />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40 bg-black/25 sm:bg-transparent" onClick={() => setOpen(false)} />

          {/* Desktop 360px Popup / Mobile Bottom Sheet */}
          <div className="fixed sm:absolute bottom-0 sm:bottom-auto left-0 sm:left-auto right-0 sm:mt-2 w-full sm:w-[360px] max-h-[85vh] overflow-y-auto nx-scroll bg-[var(--bg-modal)] text-[var(--text-primary)] rounded-t-[20px] sm:rounded-[18px] shadow-[var(--shadow-overlay)] border border-[var(--border-primary)] z-50 p-5 space-y-4">
            {/* Header */}
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-bold text-[15px] text-[var(--text-primary)] truncate">{emp?.name || user?.name}</div>
                <span
                  className="inline-flex items-center gap-1.5 mt-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border"
                  style={{
                    backgroundColor: statusBadge.bg,
                    color: statusBadge.color,
                    borderColor: statusBadge.border,
                  }}
                >
                  <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: statusBadge.dot }} />
                  {statusBadge.label}
                </span>
              </div>
              <button
                type="button"
                aria-label="Close attendance popup"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-[8px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Secondary Tabs */}
            <div className="flex gap-4 border-b border-[var(--border-primary)] text-[13px] font-bold">
              <button
                type="button"
                onClick={() => setTab('attendance')}
                className={`pb-2 border-b-2 cursor-pointer transition-colors ${tab === 'attendance' ? 'border-[#DB1577] text-[#DB1577]' : 'border-transparent text-[var(--text-secondary)]'}`}
              >
                Attendance
              </button>
              <button
                type="button"
                onClick={() => setTab('timesheets')}
                className={`pb-2 border-b-2 cursor-pointer transition-colors ${tab === 'timesheets' ? 'border-[#DB1577] text-[#DB1577]' : 'border-transparent text-[var(--text-secondary)]'}`}
              >
                Timesheets
              </button>
            </div>

            {tab === 'attendance' ? (
              <div className="space-y-4">
                {/* Time + Worked Duration */}
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <div className="text-[28px] font-bold leading-none tabular-nums text-[var(--text-primary)]">
                      {formatClock12(nowDate)}
                    </div>
                    <div className="text-[12px] text-[var(--text-secondary)] mt-1">{formatFullDate(nowDate)}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                      {isOnBreak ? 'Break' : 'Worked'}
                    </div>
                    <div className={`text-[15px] font-bold tabular-nums ${isOnBreak ? 'text-[#FF601B]' : 'text-[var(--text-primary)]'}`}>
                      {isOnBreak ? formatDurationHMS(breakElapsedSecs) : formatDurationHMS(todaySummary.totalSecondsToday)}
                    </div>
                  </div>
                </div>

                {/* Compact Location Summary */}
                <div className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-[12px] bg-[var(--bg-secondary)] border border-[var(--border-primary)] text-[12px]">
                  <span className="flex items-center gap-2 min-w-0 text-[var(--text-primary)]">
                    <MapPin className="w-4 h-4 text-[#DB1577] shrink-0" />
                    <span className="truncate">
                      {locSummary?.ok
                        ? (geofence.office || locSummary.loc.address)
                        : (locSummary?.message || 'Detecting location…')}
                    </span>
                  </span>
                  {navigateTo && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        navigateTo('attendance');
                      }}
                      className="text-[#DB1577] font-bold whitespace-nowrap shrink-0 hover:underline cursor-pointer"
                    >
                      View Map
                    </button>
                  )}
                </div>

                {/* Primary Check In / Check Out / Resume Work */}
                {isOnBreak ? (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => executePunch('shift')}
                    className="w-full h-[48px] rounded-[12px] text-white font-bold text-[14px] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                    style={{ background: 'linear-gradient(110deg, #16A34A 0%, #15803D 100%)' }}
                  >
                    <LogIn className="w-4 h-4" />
                    {submitting ? 'Resuming…' : 'Resume Work'}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => executePunch('shift')}
                    className="w-full h-[48px] rounded-[12px] text-white font-bold text-[14px] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 hover:brightness-105 transition-all"
                    style={{ background: 'linear-gradient(110deg, #DB1577 0%, #FF601B 100%)' }}
                  >
                    {isCheckedIn ? <LogOut className="w-4 h-4" /> : <LogIn className="w-4 h-4" />}
                    {submitting ? 'Processing…' : isCheckedIn ? 'Check out' : 'Check in'}
                  </button>
                )}

                {/* Compact Break Dropdown */}
                {isCheckedIn && breakOptions.length > 0 && (
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() => setBreakMenuOpen((v) => !v)}
                      className="w-full h-[40px] rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] text-[13px] font-semibold text-[var(--text-primary)] flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Coffee className="w-4 h-4 text-[#FF601B]" />
                      Take a Break
                      <ChevronDown className={`w-4 h-4 text-[var(--text-secondary)] transition-transform ${breakMenuOpen ? 'rotate-180' : ''}`} />
                    </button>
                    {breakMenuOpen && (
                      <div className="border border-[var(--border-primary)] rounded-[12px] p-1.5 space-y-1 bg-[var(--bg-secondary)]">
                        {breakOptions.map((brk) => {
                          const Icon = getBreakIcon(brk.code);
                          return (
                            <button
                              key={brk.code}
                              type="button"
                              onClick={() => executePunch('break', brk)}
                              className="w-full px-3 py-2 rounded-[8px] hover:bg-[var(--bg-card)] flex items-center justify-between text-[12.5px] font-semibold text-[var(--text-primary)] cursor-pointer"
                            >
                              <span className="flex items-center gap-2">
                                <Icon className="w-3.5 h-3.5 text-[#DB1577]" /> {brk.name}
                              </span>
                              <span className="text-[11px] font-mono text-[var(--text-secondary)]">{brk.effective_minutes}m</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {navigateTo && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      navigateTo('attendance');
                    }}
                    className="w-full text-center text-[13px] font-bold text-[#DB1577] hover:underline pt-1 cursor-pointer"
                  >
                    View My Attendance →
                  </button>
                )}
              </div>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await api.createTimesheet({ employee_id: empId, ...tsForm, date: new Date().toISOString().slice(0, 10) });
                  setTsForm({ ...tsForm, task_name: '' });
                  notify('Timesheet logged');
                  refresh();
                }}
                className="space-y-3 text-[12.5px]"
              >
                <div>
                  <label className="font-semibold text-[var(--text-secondary)] block mb-1">Project</label>
                  <input value={tsForm.project_name} onChange={(e) => setTsForm({ ...tsForm, project_name: e.target.value })} className="w-full border border-[var(--border-primary)] rounded-[10px] px-3 py-2 bg-[var(--bg-input)] text-[var(--text-primary)]" />
                </div>
                <div>
                  <label className="font-semibold text-[var(--text-secondary)] block mb-1">Task Description</label>
                  <input required value={tsForm.task_name} onChange={(e) => setTsForm({ ...tsForm, task_name: e.target.value })} placeholder="What are you working on?" className="w-full border border-[var(--border-primary)] rounded-[10px] px-3 py-2 bg-[var(--bg-input)] text-[var(--text-primary)]" />
                </div>
                <div>
                  <label className="font-semibold text-[var(--text-secondary)] block mb-1">Hours</label>
                  <input type="number" step="0.5" min="0.25" value={tsForm.unit_amount} onChange={(e) => setTsForm({ ...tsForm, unit_amount: Number(e.target.value) })} className="w-full border border-[var(--border-primary)] rounded-[10px] px-3 py-2 bg-[var(--bg-input)] text-[var(--text-primary)]" />
                </div>
                <button type="submit" className="w-full h-[42px] bg-[#DB1577] hover:bg-[#BE1266] text-white font-bold rounded-[10px] cursor-pointer">
                  Record Time
                </button>
              </form>
            )}
          </div>
        </>
      )}
    </div>
  );
}
