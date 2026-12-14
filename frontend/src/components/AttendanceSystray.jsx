import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle, Camera, CheckCircle2, Clock, Coffee,
  LogIn, LogOut, Timer, Utensils, X,
} from 'lucide-react';
import { api } from '../api';

function formatCountdown(totalSeconds) {
  const abs = Math.max(0, Math.floor(Math.abs(totalSeconds)));
  const hrs = Math.floor(abs / 3600);
  const mins = Math.floor((abs % 3600) / 60);
  const secs = abs % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

function getBreakIcon(code = '') {
  const c = String(code).toUpperCase();
  if (c.includes('LUNCH')) return Utensils;
  if (c.includes('TEA') || c.includes('SHORT') || c.includes('COFFEE')) return Coffee;
  return Timer;
}

export default function AttendanceSystray({ user, data, refresh, notify }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState('attendance'); // attendance | timesheets
  const [gpsPrompt, setGpsPrompt] = useState(false);
  const [selectedBreakCode, setSelectedBreakCode] = useState('');
  const [breakReason, setBreakReason] = useState('');
  const [pendingAction, setPendingAction] = useState('shift'); // shift | break
  const [submitting, setSubmitting] = useState(false);
  const [tsForm, setTsForm] = useState({ project_name: 'HRMS Flutter App', task_name: '', unit_amount: 1.0 });

  // Synced UTC tick for break countdown
  const clockOffsetRef = useRef(0);
  const [tickNow, setTickNow] = useState(() => Date.now());

  useEffect(() => {
    if (data?.server_now_utc) {
      const serverMs = Date.parse(data.server_now_utc);
      if (!Number.isNaN(serverMs)) {
        clockOffsetRef.current = serverMs - Date.now();
        setTickNow(serverMs);
      }
    }
  }, [data?.server_now_utc]);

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
      attendance_state: 'present',
    };
  const empId = Number(emp?.id ?? rawEmpId);
  const attState = emp?.attendance_state || 'absent';
  const isCheckedIn = attState === 'present';
  const isOnBreak = attState === 'on_break';

  const mySessions =
    (currentMatchesUser ? data?.current_attendances : null) ||
    (rawEmpId > 0 ? (data?.attendances || []).filter((a) => a.employee_id === empId) : []);
  const totalWorked = mySessions.slice(0, 6).reduce((acc, s) => acc + Number(s.worked_hours || 0), 0);
  const totalBreak = mySessions.slice(0, 6).reduce((acc, s) => acc + Number(s.break_minutes || 0), 0);

  const breakSettings = data?.break_settings || {};
  const overrideKey = empId > 0 ? String(empId) : `user:${String(user?.email || '').toLowerCase()}`;
  const overridesForEmp = (breakSettings.employee_overrides || {})[overrideKey] || {};

  const activeBreakOptions = useMemo(
    () =>
      (breakSettings.break_types || [])
        .filter((b) => b.is_active !== false)
        .map((b) => ({
          ...b,
          effective_minutes: Number(overridesForEmp[b.code] || b.duration_minutes || 15),
        })),
    [breakSettings.break_types, overridesForEmp],
  );

  const selectedBreak = activeBreakOptions.find((b) => b.code === selectedBreakCode) || null;

  useEffect(() => {
    if (!isOnBreak) return undefined;
    setTickNow(Date.now() + clockOffsetRef.current);
    const id = setInterval(() => {
      setTickNow(Date.now() + clockOffsetRef.current);
    }, 1000);
    return () => clearInterval(id);
  }, [isOnBreak, emp?.break_expected_end_at]);

  // Compute remaining break countdown
  const breakExpectedMs = emp?.break_expected_end_at ? Date.parse(emp.break_expected_end_at) : 0;
  const breakStartMs = emp?.break_started_at ? Date.parse(emp.break_started_at) : 0;
  const totalAllowedSecs = Math.max(60, Number(emp?.active_break_minutes || 15) * 60);
  const remainingSecs = isOnBreak && breakExpectedMs
    ? Math.floor((breakExpectedMs - tickNow) / 1000)
    : totalAllowedSecs;
  const isOverdue = isOnBreak && remainingSecs <= 0;
  const remainingPct = isOnBreak
    ? Math.max(0, Math.min(100, (remainingSecs / totalAllowedSecs) * 100))
    : 0;
  const elapsedSecs = isOnBreak && breakStartMs
    ? Math.max(0, Math.floor((tickNow - breakStartMs) / 1000))
    : 0;

  const executePunch = async (gpsCoords = '', modeType = pendingAction) => {
    setGpsPrompt(false);
    setSubmitting(true);
    const useBreak = isCheckedIn && modeType === 'break' && selectedBreak;
    if (settings.take_pictures_on_checkin && !isCheckedIn && !isOnBreak) {
      if (!navigator.mediaDevices?.getUserMedia) {
        notify('Camera not available — check-in recorded without picture.');
      }
    }
    try {
      const res = await api.punchAttendance({
        employee_id: empId,
        user_email: user?.email || '',
        user_name: user?.name || '',
        mode: 'systray',
        location_name: gpsCoords ? `GPS (${gpsCoords})` : 'Web Systray',
        gps_coords: gpsCoords,
        browser_info: navigator.userAgent.slice(0, 60),
        punch_type: useBreak ? 'break' : 'shift',
        break_code: useBreak ? selectedBreak.code : '',
        break_name: useBreak ? selectedBreak.name : '',
        break_reason: useBreak ? breakReason : '',
      });
      if (res.server_now_utc) {
        const sMs = Date.parse(res.server_now_utc);
        if (!Number.isNaN(sMs)) clockOffsetRef.current = sMs - Date.now();
      }
      if (res.action === 'break_check_out') {
        notify(`Break Check Out: ${res.break_name} (${res.allowed_minutes} min timer started)`);
        setSelectedBreakCode('');
        setBreakReason('');
      } else if (res.action === 'check_in' && res.resumed_from_break) {
        notify(`Checked In from ${res.break_name} (${res.actual_break_minutes} min break recorded)`);
      } else {
        notify(`${res.action === 'check_in' ? 'Checked In' : 'Checked Out'} at ${res.time}`);
        setSelectedBreakCode('');
        setBreakReason('');
      }
      await refresh();
    } catch (err) {
      notify(err.message || 'Attendance punch failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePunchClick = (forceMode = null) => {
    const modeType = forceMode || (isCheckedIn && selectedBreak ? 'break' : 'shift');
    setPendingAction(modeType);
    if (settings.device_location_tracking && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => executePunch(`${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}`, modeType),
        () => executePunch('', modeType),
        { timeout: 1500 },
      );
    } else {
      executePunch('', modeType);
    }
  };

  const statusBadgeClass = isOnBreak
    ? 'bg-[var(--warning-soft)] text-[var(--warning-text)] border border-[var(--warning-border)]'
    : isCheckedIn
      ? 'bg-[var(--success-soft)] text-[var(--success-text)] border border-[var(--success-border)]'
      : 'bg-[var(--danger-soft)] text-[var(--danger-text)] border border-[var(--danger-border)]';

  const statusLabel = isOnBreak
    ? `On ${emp?.active_break_name || 'Break'}`
    : isCheckedIn
      ? 'Checked In'
      : 'Checked Out';

  return (
    <div className="relative">
      {/* Attendance Status Indicator in Top Navbar */}
      <button
        type="button"
        aria-label="Attendance status"
        onClick={() => setOpen(!open)}
        className="min-w-[44px] min-h-[44px] px-2 rounded-[var(--radius-pill)] hover:bg-[var(--bg-soft)] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
        title={
          isOnBreak
            ? `On ${emp?.active_break_name || 'Break'} — ${isOverdue ? 'Overdue' : `${formatCountdown(remainingSecs)} left`}`
            : isCheckedIn
              ? 'Checked In (Click for Break / Check Out)'
              : 'Not Checked In (Click to Check In)'
        }
      >
        <span
          className={`w-3 h-3 rounded-full ring-2 ring-[var(--bg)] ${
            isOnBreak
              ? 'bg-[var(--brand-orange)] animate-pulse'
              : isCheckedIn
                ? 'bg-[var(--success)]'
                : 'bg-[var(--danger)]'
          }`}
        />
        {isOnBreak && (
          <span className={`hidden md:inline text-[11px] font-mono font-bold px-2 py-0.5 rounded-[var(--radius-pill)] ${
            isOverdue ? 'bg-[var(--danger-soft)] text-[var(--danger-text)]' : 'bg-[var(--warning-soft)] text-[var(--warning-text)]'
          }`}>
            {isOverdue ? `+${formatCountdown(remainingSecs)}` : formatCountdown(remainingSecs)}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 mt-2 w-96 max-w-[92vw] bg-[var(--bg)] text-[var(--ink)] rounded-[var(--radius-card)] shadow-[var(--shadow-overlay)] border border-[var(--border)] z-50 overflow-hidden">
            {/* Header */}
            <div className="p-4 border-b border-[var(--border)] bg-[var(--bg-soft)] flex items-center justify-between">
              <div>
                <div className="font-extrabold text-[14px] text-[var(--ink)]">Welcome, {emp?.name || user.name}!</div>
                <div className="text-[12px] font-semibold text-[var(--text-muted)]">{new Date().toDateString()}</div>
              </div>
              <span className={`px-2.5 py-1 rounded-[var(--radius-pill)] text-[11px] font-bold ${statusBadgeClass}`}>
                {statusLabel}
              </span>
            </div>

            {/* Tabs when Checked In or On Break */}
            {(isCheckedIn || isOnBreak) && (
              <div className="flex border-b border-[var(--border)] text-[13px] font-bold">
                <button
                  type="button"
                  onClick={() => setTab('attendance')}
                  className={`flex-1 py-2.5 border-b-2 cursor-pointer transition-colors ${
                    tab === 'attendance' ? 'border-[var(--brand-magenta)] text-[var(--brand-magenta)]' : 'border-transparent text-[var(--text-muted)]'
                  }`}
                >
                  Attendance
                </button>
                <button
                  type="button"
                  onClick={() => setTab('timesheets')}
                  className={`flex-1 py-2.5 border-b-2 cursor-pointer transition-colors ${
                    tab === 'timesheets' ? 'border-[var(--brand-magenta)] text-[var(--brand-magenta)]' : 'border-transparent text-[var(--text-muted)]'
                  }`}
                >
                  Timesheets
                </button>
              </div>
            )}

            {tab === 'attendance' ? (
              <div className="p-4 space-y-4">
                {gpsPrompt ? (
                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs space-y-2">
                    <div className="flex items-center gap-1.5 font-bold text-amber-800">
                      <AlertTriangle className="w-4 h-4" /> Location permission unavailable
                    </div>
                    <p className="text-amber-700">No valid GPS coordinates could be retrieved. Proceed anyway?</p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => executePunch('', pendingAction)}
                        className="bg-[#D4147A] hover:bg-[#B51067] text-white font-bold px-3 py-1.5 rounded-[var(--radius-control)] cursor-pointer"
                      >
                        Proceed Anyway
                      </button>
                      <button type="button" onClick={() => setGpsPrompt(false)} className="o_btn_secondary px-3 py-1.5 cursor-pointer">
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : isOnBreak ? (
                  /* ON BREAK: Live Remaining Time Countdown Loading Screen until Check In */
                  <div className="space-y-4">
                    <div className={`rounded-[var(--radius-card)] border p-4 space-y-3 ${
                      isOverdue ? 'bg-[var(--danger-soft)] border-[var(--danger-border)]' : 'bg-[var(--bg-soft)] border-[var(--border)]'
                    }`}>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className={`w-2.5 h-2.5 rounded-full animate-ping ${isOverdue ? 'bg-[var(--danger)]' : 'bg-[var(--brand-orange)]'}`} />
                          <span className="font-extrabold text-[12px] uppercase tracking-wider text-[var(--ink)]">
                            {emp?.active_break_name || 'Break'} Active
                          </span>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-[var(--radius-pill)] bg-[var(--bg)] border border-[var(--border)] text-[11px] font-bold text-[var(--ink)]">
                          Limit: {emp?.active_break_minutes || 15} min
                        </span>
                      </div>

                      <div className="text-center py-1">
                        <div className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wide">
                          {isOverdue ? 'Break Time Exceeded — Ready to Check In' : 'Remaining Time for Check In'}
                        </div>
                        <div
                          data-testid="break-remaining-countdown"
                          className={`text-3xl font-mono font-extrabold tracking-tight mt-1 ${
                            isOverdue ? 'text-[var(--danger-text)]' : 'text-[var(--ink)]'
                          }`}
                        >
                          {isOverdue ? `+${formatCountdown(remainingSecs)}` : formatCountdown(remainingSecs)}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] mt-1 flex items-center justify-center gap-2">
                          <span>Elapsed: {formatCountdown(elapsedSecs)}</span>
                          {breakExpectedMs > 0 && (
                            <>
                              <span>•</span>
                              <span>
                                Return by {new Date(breakExpectedMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Animated loading / countdown progress bar */}
                      <div className="space-y-1">
                        <div className="w-full h-2.5 bg-[var(--bg)] border border-[var(--border)] rounded-[var(--radius-pill)] overflow-hidden">
                          <div
                            className={`h-full rounded-[var(--radius-pill)] transition-all duration-700 ${
                              isOverdue
                                ? 'bg-[var(--danger)] w-full animate-pulse'
                                : remainingPct <= 25
                                  ? 'bg-[var(--brand-orange)]'
                                  : 'bg-[var(--brand-magenta)]'
                            }`}
                            style={{ width: isOverdue ? '100%' : `${Math.max(4, remainingPct)}%` }}
                          />
                        </div>
                        {emp?.break_reason && (
                          <div className="text-[11px] text-[var(--text-muted)] pt-0.5 truncate" title={emp.break_reason}>
                            Note: {emp.break_reason}
                          </div>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handlePunchClick('shift')}
                      className="w-full min-h-[44px] py-2.5 rounded-[var(--radius-control)] font-bold text-sm text-white bg-[var(--success)] hover:bg-[#168043] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                    >
                      <LogIn className="w-4 h-4" />
                      {submitting ? 'Checking In...' : 'Check In (End Break)'}
                    </button>
                  </div>
                ) : (
                  /* CHECKED IN OR CHECKED OUT */
                  <>
                    <div className="flex items-center justify-between gap-3">
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handlePunchClick()}
                        className={`flex-1 min-h-[44px] py-2.5 rounded-[var(--radius-control)] font-bold text-sm text-white flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-colors ${
                          isCheckedIn
                            ? 'bg-[#D4147A] hover:bg-[#B51067]'
                            : 'bg-[#D4147A] hover:bg-[#B51067]'
                        }`}
                      >
                        {isCheckedIn ? (
                          <>
                            <LogOut className="w-4 h-4" />
                            {selectedBreak
                              ? `Check out (${selectedBreak.name} · ${selectedBreak.effective_minutes}m)`
                              : 'Check out'}
                          </>
                        ) : (
                          <>
                            <LogIn className="w-4 h-4" /> Check in
                          </>
                        )}
                      </button>

                      {mySessions.length > 0 && (
                        <div className="text-right text-[12px] shrink-0">
                          <div className="font-extrabold text-[var(--ink)]">Worked: {totalWorked.toFixed(1)}h</div>
                          <div className="text-[var(--text-muted)]">Break: {totalBreak}m</div>
                        </div>
                      )}
                    </div>

                    {settings.take_pictures_on_checkin && !isCheckedIn && (
                      <div className="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5">
                        <Camera className="w-3.5 h-3.5 text-[var(--brand-magenta)]" /> Picture capture enabled on check-in
                      </div>
                    )}

                    {/* Break Check Out Selector (Replaces Recent Sessions — Visible to All Users) */}
                    <div className="space-y-2.5 border-t border-[var(--border)] pt-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-[var(--text-muted)] flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-[var(--brand-orange)]" /> Break Check Out
                        </span>
                        {!isCheckedIn ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-[var(--radius-pill)] bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                            Check in to start break
                          </span>
                        ) : selectedBreak ? (
                          <button
                            type="button"
                            onClick={() => { setSelectedBreakCode(''); setBreakReason(''); }}
                            className="text-[11px] font-bold text-[var(--text-muted)] hover:text-[var(--ink)] inline-flex items-center gap-0.5 cursor-pointer"
                          >
                            <X className="w-3 h-3" /> Clear
                          </button>
                        ) : null}
                      </div>

                      {activeBreakOptions.length === 0 ? (
                        <div className="p-3 rounded-[var(--radius-control)] bg-[var(--bg-soft)] border border-[var(--border)] text-[12px] text-[var(--text-muted)]">
                          No active break options configured. Managers can add breaks under Attendances → Break Checkout Settings.
                        </div>
                      ) : (
                        <div className="space-y-1.5 max-h-52 overflow-y-auto nx-scroll pr-0.5">
                          {activeBreakOptions.map((brk) => {
                            const Icon = getBreakIcon(brk.code);
                            const isSel = isCheckedIn && selectedBreakCode === brk.code;
                            return (
                              <button
                                key={brk.code}
                                type="button"
                                onClick={() => {
                                  if (!isCheckedIn) {
                                    notify('Click "Check in" above first, then select a Break Check Out option.');
                                    return;
                                  }
                                  setSelectedBreakCode(isSel ? '' : brk.code);
                                }}
                                className={`w-full text-left px-3 py-2.5 rounded-[var(--radius-control)] border transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                                  !isCheckedIn
                                    ? 'border-[var(--border)] bg-[var(--bg-subtle)] opacity-85 hover:opacity-100'
                                    : isSel
                                      ? 'border-[var(--brand-magenta)] bg-[var(--bg-soft)]'
                                      : 'border-[var(--border)] bg-[var(--bg)] hover:border-[var(--brand-magenta)] hover:bg-[var(--bg-soft)]'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className={`w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0 ${
                                    isSel ? 'bg-[#D4147A] text-white' : 'bg-[var(--bg-soft)] text-[var(--brand-magenta)] border border-[var(--border)]'
                                  }`}>
                                    <Icon className="w-4 h-4" strokeWidth={1.75} />
                                  </div>
                                  <div className="min-w-0">
                                    <div className="text-[13px] font-bold text-[var(--ink)] truncate flex items-center gap-1.5">
                                      {brk.name}
                                      {isSel && <CheckCircle2 className="w-3.5 h-3.5 text-[var(--brand-magenta)] shrink-0" />}
                                    </div>
                                    <div className="text-[11px] font-semibold text-[var(--text-muted)] truncate">
                                      {brk.description || 'Temporary break check out'}
                                    </div>
                                  </div>
                                </div>
                                <span className={`px-2 py-0.5 rounded-[var(--radius-pill)] text-[11px] font-mono font-bold shrink-0 ${
                                  isSel ? 'bg-[#D4147A] text-white' : 'bg-[var(--bg-subtle)] text-[var(--ink)]'
                                }`}>
                                  {brk.effective_minutes}m
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {isCheckedIn && selectedBreak && (
                        <div className="space-y-2 pt-1">
                          <input
                            type="text"
                            value={breakReason}
                            onChange={(e) => setBreakReason(e.target.value)}
                            placeholder={`Optional note for ${selectedBreak.name}...`}
                            className="w-full min-h-[40px] px-3 py-1.5 border border-[var(--border)] rounded-[var(--radius-control)] text-[12px] bg-[var(--bg)] text-[var(--ink)]"
                          />
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => handlePunchClick('break')}
                            className="w-full min-h-[44px] py-2 rounded-[var(--radius-control)] bg-[#D4147A] hover:bg-[#B51067] text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                          >
                            <Timer className="w-4 h-4" />
                            Start {selectedBreak.name} Check Out ({selectedBreak.effective_minutes} min countdown)
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            ) : (
              /* Timesheets Tab inside Systray */
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await api.createTimesheet({ employee_id: empId, ...tsForm, date: new Date().toISOString().slice(0, 10) });
                  setTsForm({ ...tsForm, task_name: '' });
                  notify('Timesheet logged from systray');
                  refresh();
                }}
                className="p-4 space-y-3 text-[12px]"
              >
                <div>
                  <label className="font-bold text-[var(--ink)] block mb-1">Project</label>
                  <input value={tsForm.project_name} onChange={(e) => setTsForm({ ...tsForm, project_name: e.target.value })} className="w-full min-h-[40px] border border-[var(--border)] rounded-[var(--radius-control)] px-3 py-1.5 bg-[var(--bg)] text-[var(--ink)]" />
                </div>
                <div>
                  <label className="font-bold text-[var(--ink)] block mb-1">Task Description</label>
                  <input required value={tsForm.task_name} onChange={(e) => setTsForm({ ...tsForm, task_name: e.target.value })} placeholder="What are you working on?" className="w-full min-h-[40px] border border-[var(--border)] rounded-[var(--radius-control)] px-3 py-1.5 bg-[var(--bg)] text-[var(--ink)]" />
                </div>
                <div>
                  <label className="font-bold text-[var(--ink)] block mb-1">Hours</label>
                  <input type="number" step="0.5" value={tsForm.unit_amount} onChange={(e) => setTsForm({ ...tsForm, unit_amount: Number(e.target.value) })} className="w-full min-h-[40px] border border-[var(--border)] rounded-[var(--radius-control)] px-3 py-1.5 bg-[var(--bg)] text-[var(--ink)]" />
                </div>
                <button type="submit" className="w-full min-h-[44px] bg-[#D4147A] hover:bg-[#B51067] text-white font-bold py-2 rounded-[var(--radius-control)] cursor-pointer">Record Time</button>
              </form>
            )}
          </div>
        </>
      )}
    </div>
  );
}
