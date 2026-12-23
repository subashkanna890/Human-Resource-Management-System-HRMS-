import { activeCompanyId } from '../utils/companyScope';
import React, { useState, useEffect } from 'react';
import {
  Users, Clock, CalendarDays, Wallet, Check, X as XIcon, Shield,
  Server, Activity, AlertTriangle, ChevronRight, Receipt, Send, ArrowRight,
} from 'lucide-react';
import { api } from '../api';
import { Badge, Button, Card, EmptyState, Field, Input, KpiCard, Modal, Textarea } from '../components/ui';

function auditBadgeTone(action = '') {
  const a = String(action).toUpperCase();
  if (a.includes('PASSWORD') || a.includes('RESET') || a.includes('REVOKE') || a.includes('LOCK')) return 'warning';
  if (a.includes('FAIL') || a.includes('DELETE') || a.includes('DENY') || a.includes('REFUSE')) return 'danger';
  if (a.includes('LOGIN') || a.includes('APPROV') || a.includes('CREATE') || a.includes('ACTIVATE') || a.includes('SUCCESS')) return 'success';
  return 'neutral';
}

function statusBadgeTone(state = '') {
  const s = String(state).toLowerCase();
  if (['validate', 'approved', 'settled', 'present', 'active'].includes(s)) return 'success';
  if (['refuse', 'rejected', 'absent', 'danger'].includes(s)) return 'danger';
  if (['confirm', 'validate1', 'pending', 'manager_pending', 'reported', 'on_break'].includes(s)) return 'warning';
  return 'neutral';
}

function greetingText(t) {
  const hr = new Date().getHours();
  if (hr < 12) return t?.goodMorning || 'Good Morning';
  if (hr < 17) return t?.goodAfternoon || 'Good Afternoon';
  return t?.goodEvening || 'Good Evening';
}

function WelcomeBanner({ user, subtitle, actionLabel, onAction, t }) {
  const todayLabel = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const firstName = (user?.name || 'there').split(' ')[0];
  return (
    <div
      className="relative overflow-hidden rounded-[18px] px-6 py-6 sm:px-8 sm:py-7 flex flex-col sm:flex-row sm:items-center justify-between gap-6 border transition-all duration-250"
      style={{
        background: 'var(--banner-bg)',
        borderColor: 'var(--banner-border)',
        boxShadow: 'var(--banner-shadow)',
      }}
    >
      <div className="relative z-10 space-y-1.5 min-w-0">
        <div
          className="text-[11px] font-bold uppercase tracking-[0.14em]"
          style={{ color: 'var(--banner-date)' }}
        >
          {todayLabel}
        </div>
        <h2
          className="text-[24px] sm:text-[28px] font-extrabold tracking-[-0.03em] leading-tight"
          style={{ color: 'var(--banner-heading)' }}
        >
          {greetingText(t)},{' '}
          <span className="bg-gradient-to-r from-[#D41473] via-[#FF5C16] to-[#FFB800] bg-clip-text text-transparent">
            {firstName}
          </span>
        </h2>
        <p
          className="text-[14px] max-w-xl leading-relaxed"
          style={{ color: 'var(--banner-desc)' }}
        >
          {subtitle}
        </p>
      </div>

      <div className="relative z-10 flex items-center gap-3 shrink-0">
        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            className="inline-flex items-center gap-2 min-h-[42px] px-5 rounded-[10px] text-[13px] font-bold text-white hover:-translate-y-[1px] hover:brightness-105 transition-all cursor-pointer"
            style={{
              background: 'linear-gradient(115deg, #D41473, #FF5C16)',
              boxShadow: 'var(--banner-btn-shadow)',
            }}
          >
            {actionLabel} <ArrowRight className="w-4 h-4" strokeWidth={2} />
          </button>
        )}
      </div>
    </div>
  );
}

export default function RoleDashboard({ user, data, refresh, notify, navigateTo, t }) {
  const roleKey = user?.role_key || user?.dashboard_type || 'hr_admin';
  const [corrForm, setCorrForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    requested_check_in: '09:00',
    requested_check_out: '18:00',
    reason: '',
  });
  const [showCorrModal, setShowCorrModal] = useState(false);
  const [allInbox, setInbox] = useState([]);
  // With one company selected, only that company's requests are listed.
  const companyIds = activeCompanyId() ? new Set((data?.employees || []).map((e) => e.id)) : null;
  const inbox = companyIds ? allInbox.filter((i) => companyIds.has(i.employee_id)) : allInbox;
  const [inboxTab, setInboxTab] = useState('pending'); // all | leave | attendance | expenses | pending | approved | rejected

  useEffect(() => {
    if (roleKey === 'manager' || roleKey === 'hr_admin') {
      api.getMyInbox().then(setInbox).catch(() => {});
    }
  }, [roleKey, data]);

  const employees = data?.employees || [];
  const attendances = data?.attendances || [];
  const leaves = data?.leaves || [];
  const expenses = data?.expenses || [];
  const payslips = data?.payslips || [];
  const holidays = data?.holidays || [];
  const corrections = data?.attendance_corrections || [];
  const users = data?.users || [];
  const auditLogs = data?.audit_logs || [];
  const notifications = data?.notifications || [];

  // 1. EMPLOYEE DASHBOARD (My Workspace)
  if (roleKey === 'employee') {
    const me = employees[0] || {};
    const myLeaves = leaves;
    const myPending = myLeaves.filter((l) => l.state === 'confirm' || l.state === 'validate1');
    const latestAtt = attendances[0];
    const latestSlip = payslips[0];

    const myAllocs = (data?.leave_allocations || []).filter(
      (a) => a.employee_id === (user.employee_id || me.id) && a.state === 'validate'
    );
    const totalAllocated = myAllocs.reduce((sum, a) => sum + Number(a.number_of_days || 0), 0);
    const totalTaken = myLeaves
      .filter((l) => l.state === 'validate')
      .reduce((sum, l) => sum + Number(l.number_of_days || 0), 0);
    const remainingLeave = myAllocs.length > 0 ? Math.max(0, totalAllocated - totalTaken) : null;

    return (
      <div className="space-y-6">
        <WelcomeBanner
          user={user}
          subtitle="Here is your personal workspace overview for today."
          actionLabel="View Attendance"
          onAction={() => navigateTo('attendance')}
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
          <KpiCard
            label="Attendance Status"
            value={me.attendance_state === 'present' ? 'In' : 'Out'}
            sub={latestAtt ? `In: ${latestAtt.check_in?.slice(11, 16) || '—'}` : 'No punch today'}
            icon={Clock}
            accent="magenta"
            onClick={() => navigateTo('attendance')}
          />
          <KpiCard
            label="Leave Balance"
            value={remainingLeave !== null ? `${remainingLeave}d` : '—'}
            sub={`${myPending.length} pending request(s)`}
            icon={CalendarDays}
            accent="orange"
            onClick={() => navigateTo('timeoff')}
          />
          <KpiCard
            label="Latest Payslip"
            value={latestSlip ? `${latestSlip.net_salary?.toLocaleString()}` : '—'}
            sub={latestSlip ? `${latestSlip.currency} • ${latestSlip.period_label || 'Latest'}` : 'No payslip'}
            icon={Wallet}
            accent="gold"
            onClick={() => navigateTo('payroll')}
          />
          <KpiCard
            label="My Expenses"
            value={expenses.length}
            sub={`${expenses.filter((x) => x.state === 'reported').length} awaiting approval`}
            icon={Receipt}
            accent="magenta"
            onClick={() => navigateTo('expenses')}
          />
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2 p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
              <h2 className="text-[20px] font-extrabold text-[var(--ink)]">My Workspace — Personal HR Actions</h2>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={async () => {
                    await api.punchAttendance({ employee_id: user.employee_id || me.id || 5, mode: 'web_kiosk' });
                    notify('Attendance punch recorded');
                    refresh();
                  }}
                >
                  <Clock className="w-4 h-4" strokeWidth={1.75} /> {me.attendance_state === 'present' ? 'Check Out' : 'Check In'}
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setShowCorrModal(true)}>
                  Request Attendance Correction
                </Button>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-5">
              <div className="space-y-2.5">
                <div className="text-[12px] font-extrabold uppercase tracking-[1px] text-[var(--text-muted)]">My Recent Leave Requests</div>
                {myLeaves.slice(0, 4).map((lv) => (
                  <div key={lv.id} className="p-3.5 rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--bg-soft)] flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-bold text-[14px] text-[var(--ink)] truncate">{lv.leave_type_name}</div>
                      <div className="text-[12px] font-mono text-[var(--text-muted)] mt-0.5">{lv.date_from} → {lv.date_to} ({lv.number_of_days}d)</div>
                    </div>
                    <Badge tone={statusBadgeTone(lv.state)}>{lv.state}</Badge>
                  </div>
                ))}
                {myLeaves.length === 0 && <EmptyState icon={CalendarDays} title="No leave requests submitted." />}
              </div>

              <div className="space-y-2.5">
                <div className="text-[12px] font-extrabold uppercase tracking-[1px] text-[var(--text-muted)]">Attendance Corrections</div>
                {corrections.slice(0, 4).map((c) => (
                  <div key={c.id} className="p-3.5 rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--bg-soft)] flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-bold text-[14px] text-[var(--ink)] font-mono">{c.date} ({c.requested_check_in}–{c.requested_check_out})</div>
                      <div className="text-[12px] text-[var(--text-muted)] mt-0.5 truncate">{c.reason || 'Correction request'}</div>
                    </div>
                    <Badge tone={statusBadgeTone(c.state)}>{c.state}</Badge>
                  </div>
                ))}
                {corrections.length === 0 && <EmptyState icon={Clock} title="No attendance correction requests." />}
              </div>
            </div>
          </Card>

          <Card className="p-6 space-y-4">
            <h2 className="text-[20px] font-extrabold text-[var(--ink)] border-b border-[var(--border)] pb-4">Upcoming Holidays &amp; Alerts</h2>
            <div className="space-y-3 text-[14px]">
              {holidays.slice(0, 4).map((h) => (
                <div key={h.id} className="flex items-center justify-between gap-3 border-b border-[var(--border)] pb-2.5 last:border-none">
                  <div className="min-w-0">
                    <div className="font-bold text-[var(--ink)] truncate">{h.name}</div>
                    <div className="text-[12px] text-[var(--text-muted)]">{h.country_code}</div>
                  </div>
                  <span className="font-mono text-[12px] font-bold text-[var(--brand-magenta)] shrink-0">{h.date}</span>
                </div>
              ))}
              {notifications.slice(0, 2).map((n) => (
                <div key={n.id} className="p-3.5 rounded-[var(--radius-control)] bg-[var(--bg-soft)] border border-[var(--border)]">
                  <div className="font-bold text-[13px] text-[var(--ink)]">{n.title}</div>
                  <div className="text-[12px] text-[var(--text-muted)] mt-0.5">{n.message}</div>
                </div>
              ))}
            </div>
          </Card>
        </div>

        <Modal open={showCorrModal} title="Request Attendance Correction" onClose={() => setShowCorrModal(false)} maxWidth="max-w-md">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.createAttendanceCorrection({ ...corrForm, employee_id: user.employee_id || me.id });
              setShowCorrModal(false);
              setCorrForm({ ...corrForm, reason: '' });
              notify('Attendance correction submitted to Manager');
              refresh();
            }}
            className="p-6 space-y-4"
          >
            <Field label="Date">
              <Input type="date" required value={corrForm.date} onChange={(e) => setCorrForm({ ...corrForm, date: e.target.value })} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Check-In">
                <Input type="time" required value={corrForm.requested_check_in} onChange={(e) => setCorrForm({ ...corrForm, requested_check_in: e.target.value })} />
              </Field>
              <Field label="Check-Out">
                <Input type="time" required value={corrForm.requested_check_out} onChange={(e) => setCorrForm({ ...corrForm, requested_check_out: e.target.value })} />
              </Field>
            </div>
            <Field label="Reason">
              <Textarea required value={corrForm.reason} onChange={(e) => setCorrForm({ ...corrForm, reason: e.target.value })} placeholder="Biometric missed / Client visit..." rows={2} />
            </Field>
            <Button type="submit" variant="primary" className="w-full">
              <Send className="w-4 h-4" strokeWidth={1.75} /> Submit for Manager Approval
            </Button>
          </form>
        </Modal>
      </div>
    );
  }

  // 2. MANAGER DASHBOARD (Team Workspace)
  if (roleKey === 'manager') {
    const presentCount = employees.filter((e) => e.attendance_state === 'present').length;
    const absentCount = Math.max(0, employees.length - presentCount);
    const pendingLeaves = leaves.filter((l) => l.state === 'confirm' && l.employee_id !== user.employee_id);
    const pendingCorr = corrections.filter((c) => c.state === 'manager_pending');
    const pendingExp = expenses.filter((x) => x.state === 'reported' && x.employee_id !== user.employee_id);

    return (
      <div className="space-y-6">
        <WelcomeBanner
          user={user}
          subtitle="Here is your team attendance and approval overview for today."
          actionLabel="Open Time Off"
          onAction={() => navigateTo('timeoff')}
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
          <KpiCard label="Team Members" value={employees.length} sub={`${presentCount} present • ${absentCount} away`} icon={Users} accent="magenta" onClick={() => navigateTo('employees')} />
          <KpiCard label="Pending Leave Approvals" value={pendingLeaves.length} sub="Awaiting manager review" icon={CalendarDays} accent="orange" onClick={() => navigateTo('timeoff')} />
          <KpiCard label="Attendance Corrections" value={pendingCorr.length} sub="Team requests" icon={Clock} accent="gold" onClick={() => navigateTo('attendance')} />
          <KpiCard label="Expense Approvals" value={pendingExp.length} sub="Team claims" icon={Receipt} accent="magenta" onClick={() => navigateTo('expenses')} />
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          <Card className="p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
              <h2 className="text-[20px] font-extrabold text-[var(--ink)]">Centralized Approval Inbox</h2>
              <div className="flex flex-wrap gap-1.5">
                {['pending', 'all', 'leave', 'attendance', 'expenses', 'approved', 'rejected'].map((tb) => (
                  <button
                    key={tb}
                    type="button"
                    onClick={() => setInboxTab(tb)}
                    className={`px-3 py-1.5 text-[11px] font-extrabold uppercase rounded-[var(--radius-pill)] border transition-colors cursor-pointer ${
                      inboxTab === tb
                        ? 'bg-[var(--brand-btn)] border-[var(--brand-btn)] text-white'
                        : 'bg-[var(--bg-soft)] border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {tb}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2.5 max-h-96 overflow-y-auto nx-scroll pr-1">
              {inbox
                .filter((item) => {
                  if (inboxTab === 'all') return true;
                  if (['pending', 'approved', 'rejected'].includes(inboxTab)) return item.status === inboxTab;
                  return item.module === inboxTab;
                })
                .filter((item) => item.employee_id !== user.employee_id)
                .map((item) => (
                  <div key={item.uid} className="p-3.5 rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--bg-soft)] flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-bold text-[14px] text-[var(--ink)]">{item.employee_name} — {item.request_type}</div>
                      <div className="text-[12px] text-[var(--text-muted)] mt-0.5">{item.details} • <span className="font-bold uppercase">{item.previous_stage}</span></div>
                    </div>
                    {item.status === 'pending' ? (
                      <div className="flex gap-2 shrink-0">
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={async () => {
                            await api.actionApproval(item.module, item.record_id, 'approve');
                            notify('Approved and forwarded');
                            refresh();
                          }}
                        >
                          <Check className="w-3.5 h-3.5" strokeWidth={2} /> Approve
                        </Button>
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={async () => {
                            await api.actionApproval(item.module, item.record_id, 'reject');
                            notify('Request rejected');
                            refresh();
                          }}
                        >
                          Reject
                        </Button>
                      </div>
                    ) : (
                      <Badge tone={statusBadgeTone(item.status)}>{item.status}</Badge>
                    )}
                  </div>
                ))}
              {inbox.filter((i) => i.employee_id !== user.employee_id).length === 0 && (
                <EmptyState icon={Check} title="No team requests in this view." />
              )}
            </div>
          </Card>

          <Card className="p-6 space-y-4">
            <h2 className="text-[20px] font-extrabold text-[var(--ink)] border-b border-[var(--border)] pb-4">Assigned Team Roster</h2>
            <div className="space-y-2.5 max-h-96 overflow-y-auto nx-scroll pr-1">
              {employees.map((e) => (
                <div key={e.id} className="p-3.5 rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--bg-soft)] flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-bold text-[14px] text-[var(--ink)] truncate">{e.name}</div>
                    <div className="text-[12px] text-[var(--text-muted)] truncate">{e.job_title} • {e.department_name}</div>
                  </div>
                  <Badge tone={e.attendance_state === 'present' ? 'success' : 'warning'}>
                    {e.attendance_state === 'present' ? 'Present' : 'Away'}
                  </Badge>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    );
  }

  // 3. SYSTEM ADMINISTRATOR DASHBOARD (System Workspace)
  if (roleKey === 'system_admin') {
    const activeUsers = users.filter((u) => u.active !== false).length;
    const inactiveUsers = users.length - activeUsers;

    return (
      <div className="space-y-6">
        <WelcomeBanner
          user={user}
          subtitle="System health, access control, and security audit overview."
          actionLabel="Open Settings"
          onAction={() => navigateTo('settings')}
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
          <KpiCard
            label="Total App Users"
            value={users.length}
            sub={`${activeUsers} active • ${inactiveUsers} inactive`}
            icon={Users}
            accent="magenta"
            onClick={() => navigateTo('settings')}
          />
          <KpiCard
            label="System Health"
            value="100%"
            sub="FastAPI + SQLite Online"
            icon={Server}
            accent="orange"
            onClick={() => navigateTo('settings')}
          />
          <KpiCard
            label="Companies Configured"
            value={(data?.companies || []).length}
            sub="Multi-country entities"
            icon={Shield}
            accent="gold"
            onClick={() => navigateTo('companies')}
          />
          <KpiCard
            label="Audit Events"
            value={auditLogs.length}
            sub="Security & access log"
            icon={Activity}
            accent="magenta"
            onClick={() => navigateTo('settings')}
          />
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          {/* Left Card: Recent Security & System Audit Logs */}
          <Card className="lg:col-span-2 p-6 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
              <h2 className="text-[20px] font-extrabold text-[var(--ink)]">Recent Security &amp; System Audit Logs</h2>
              <button
                type="button"
                onClick={() => navigateTo('settings')}
                className="inline-flex items-center gap-1.5 text-[13px] font-extrabold text-[var(--brand-magenta)] hover:underline cursor-pointer"
              >
                Manage RBAC &amp; Logs <ArrowRight className="w-4 h-4" strokeWidth={2} />
              </button>
            </div>
            <div className="space-y-2.5 max-h-[380px] overflow-y-auto nx-scroll pr-1">
              {auditLogs.slice(0, 12).map((log, i) => {
                const ts = String(log.timestamp || '');
                const tsLabel = ts.includes('UTC') ? ts : `${ts} UTC`;
                return (
                  <div
                    key={i}
                    className="p-3.5 rounded-[var(--radius-control)] bg-[var(--bg-soft)] border border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex flex-col gap-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-[12px] text-[var(--ink)]">{log.action}</span>
                        <Badge tone={auditBadgeTone(log.action)}>
                          {auditBadgeTone(log.action) === 'warning' ? 'Security' : auditBadgeTone(log.action) === 'danger' ? 'Alert' : 'OK'}
                        </Badge>
                      </div>
                      <div className="text-[14px] font-semibold text-[var(--ink)] leading-snug">
                        by {log.user_name} <span className="text-[var(--text-muted)]">({log.module})</span>
                        {log.new_value && (
                          <span className="text-[13px] text-[var(--text-muted)]"> → {log.new_value}</span>
                        )}
                      </div>
                    </div>
                    <span className="font-mono text-[12px] font-semibold text-[var(--text-muted)] whitespace-nowrap shrink-0">
                      {tsLabel}
                    </span>
                  </div>
                );
              })}
              {auditLogs.length === 0 && (
                <EmptyState icon={Activity} title="No audit events recorded yet." />
              )}
            </div>
          </Card>

          {/* Right Card: System Administration */}
          <Card className="p-6 space-y-4">
            <h2 className="text-[20px] font-extrabold text-[var(--ink)] border-b border-[var(--border)] pb-4">
              System Administration
            </h2>
            <div className="space-y-3">
              {[
                { label: 'User & Role Management', sub: 'Create users, assign roles', go: 'settings' },
                { label: 'Permission Matrix (RBAC)', sub: 'Configure module & scope rules', go: 'settings' },
                { label: 'Approval Workflows', sub: 'Leave, Attendance, Expense stages', go: 'settings' },
                { label: 'Company & Branch Setup', sub: 'Multi-country configuration', go: 'companies' },
              ].map((qa) => (
                <button
                  key={qa.label}
                  type="button"
                  onClick={() => navigateTo(qa.go)}
                  className="ax-action-row w-full text-left p-4 flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="font-extrabold text-[14px] text-[var(--ink)]">{qa.label}</div>
                    <div className="text-[12px] font-semibold text-[var(--text-muted)] mt-0.5">{qa.sub}</div>
                  </div>
                  <ChevronRight className="ax-chevron w-5 h-5 text-[var(--text-muted)] shrink-0" strokeWidth={1.75} />
                </button>
              ))}
            </div>
          </Card>
        </div>
      </div>
    );
  }

  // 4. HR ADMINISTRATOR DASHBOARD (HR Workspace - Default)
  const expiringContracts = employees.filter((e) => e.contract_end && e.contract_end <= '2027-06-30');

  return (
    <div className="space-y-6">
      <WelcomeBanner
        user={user}
        t={t}
        subtitle={t.hrSubtitle || 'Here is your workforce overview for today.'}
        actionLabel={t.runPayroll || 'Run Payroll'}
        onAction={() => navigateTo('payroll')}
      />
      {data?.kpis && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
          <KpiCard featured label={t.totalEmployees} value={data.kpis.total_employees} sub={t.activeWorkforce || 'Active workforce'} icon={Users} accent="magenta" onClick={() => navigateTo('employees')} />
          <KpiCard label={t.presentToday} value={data.kpis.present_today} sub={t.checkedInNow || 'Checked in now'} icon={Clock} accent="orange" onClick={() => navigateTo('attendance')} />
          <KpiCard label={t.pendingLeaves} value={data.kpis.pending_leaves} sub={t.awaitingApproval || 'Awaiting HR approval'} icon={CalendarDays} accent="gold" onClick={() => navigateTo('timeoff')} />
          <KpiCard label={t.payslipsGenerated} value={data.kpis.total_payslips} sub={t.fourCountryPayroll || '4-country payroll'} icon={Wallet} accent="magenta" onClick={() => navigateTo('payroll')} />
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
            <h2 className="text-[20px] font-extrabold text-[var(--ink)]">{t.regionalDist}</h2>
            <button
              type="button"
              onClick={() => navigateTo('companies')}
              className="inline-flex items-center gap-1.5 text-[13px] font-extrabold text-[var(--brand-magenta)] hover:underline cursor-pointer"
            >
              {t.companySetup || 'Company Setup'} <ArrowRight className="w-4 h-4" strokeWidth={2} />
            </button>
          </div>
          <div className="space-y-4">
            {[
              { code: 'IN', name: 'India (INR)', count: employees.filter((e) => e.country_code === 'IN').length, color: 'bg-[#D41473]' },
              { code: 'OM', name: 'Oman (OMR)', count: employees.filter((e) => e.country_code === 'OM').length, color: 'bg-[#FF5C16]' },
              { code: 'SA', name: 'Saudi Arabia (SAR)', count: employees.filter((e) => e.country_code === 'SA').length, color: 'bg-[#FFB800]' },
              { code: 'AE', name: 'United Arab Emirates (AED)', count: employees.filter((e) => e.country_code === 'AE').length, color: 'bg-[#64748B]' },
            ].map((r) => (
              <div key={r.code} className="space-y-2">
                <div className="flex justify-between text-[14px]">
                  <span className="font-bold text-[var(--ink)]">{r.name}</span>
                  <span className="font-mono text-[13px] text-[var(--text-muted)] font-bold tabular-nums">{r.count} {r.count === 1 ? 'employee' : 'employees'}</span>
                </div>
                <div className="w-full bg-[var(--bg-soft)] border border-[var(--border)] h-2.5 rounded-[var(--radius-pill)] overflow-hidden">
                  <div className={`${r.color} h-full rounded-[var(--radius-pill)]`} style={{ width: `${Math.max(8, (r.count / Math.max(1, employees.length)) * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
          {expiringContracts.length > 0 && (
            <button
              type="button"
              onClick={() => navigateTo('employees', 'contract_warning')}
              className="w-full p-3.5 rounded-[var(--radius-control)] bg-[var(--warning-soft)] border border-[var(--warning-border)] flex items-center justify-between gap-3 text-[13px] text-[var(--warning-text)] font-bold hover:border-[var(--brand-magenta)] transition-colors cursor-pointer text-left"
            >
              <span className="flex items-center gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={2} />
                <span>{expiringContracts.length} employee contract(s) / document(s) approaching renewal.</span>
              </span>
              <span className="text-[var(--brand-magenta)] font-extrabold shrink-0">View Employees →</span>
            </button>
          )}
        </Card>

        <Card className="p-6 space-y-4">
          <h2 className="text-[20px] font-extrabold text-[var(--ink)] border-b border-[var(--border)] pb-4">{t.quickActions}</h2>
          <div className="space-y-2.5">
            {[
              { label: t.reviewLeaves || 'Review Leave Approvals', sub: `${data?.kpis?.pending_leaves || 0} pending`, go: 'timeoff' },
              { label: t.syncBiometrics || 'Sync Biometric Terminals', sub: `${data?.devices?.length || 0} devices`, go: 'attendance' },
              { label: t.runMonthlyPayroll || 'Run Monthly Payroll', sub: 'EPF, SPF, GOSI, GPSSA', go: 'payroll' },
              { label: t.recruitmentPipeline || 'Recruitment Pipeline', sub: `${data?.kpis?.open_applicants || 0} applicants`, go: 'recruitment' },
              { label: t.companyBranchSetup || 'Company & Branch Setup', sub: `${(data?.companies || []).length} companies`, go: 'companies' },
            ].map((qa) => (
              <button
                key={qa.label}
                type="button"
                onClick={() => navigateTo(qa.go)}
                className="ax-action-row w-full text-left p-3.5 flex items-center justify-between gap-3 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="font-extrabold text-[14px] text-[var(--ink)]">{qa.label}</div>
                  <div className="text-[12px] font-semibold text-[var(--text-muted)] mt-0.5">{qa.sub}</div>
                </div>
                <ChevronRight className="ax-chevron w-5 h-5 text-[var(--text-muted)] shrink-0" strokeWidth={1.75} />
              </button>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
