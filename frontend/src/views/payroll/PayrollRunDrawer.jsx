import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileCheck2,
  History,
  Lock,
  Search,
  Send,
  UserCheck,
  Users,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { api } from '../../api';
import SalarySlipPreviewCard from './SalarySlipPreviewCard';

export const RUN_STATUS_META = {
  draft: { label: 'Draft', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  calculated: { label: 'Calculated', cls: 'bg-[var(--bg-soft)] text-[var(--brand-magenta)] border-[var(--border)]' },
  under_review: { label: 'Under Review', cls: 'bg-[var(--bg-soft)] text-[var(--brand-magenta)] border-[var(--border)]' },
  submitted: { label: 'Submitted', cls: 'bg-[var(--bg-soft)] text-[var(--brand-magenta-hover)] border-[var(--border-strong)]' },
  approved: { label: 'Approved', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  locked: { label: 'Locked', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  paid: { label: 'Paid', cls: 'bg-emerald-100 text-emerald-900 border-emerald-300' },
  cancelled: { label: 'Cancelled', cls: 'bg-red-50 text-red-700 border-red-200' },
};

export function formatInr(value) {
  const num = Number(value || 0);
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}

export default function PayrollRunDrawer({
  open,
  onClose,
  run,
  previewData,
  loading,
  canCreate,
  canApprove,
  onWorkflowAction,
  onSwitchTab,
  notify,
}) {
  const [drawerTab, setDrawerTab] = useState('employees');
  const [empSearch, setEmpSearch] = useState('');
  const [selectedSlip, setSelectedSlip] = useState(null);
  const [empViewMode, setEmpViewMode] = useState('breakdown');

  useEffect(() => {
    setSelectedSlip(null);
    setEmpSearch('');
    setDrawerTab('employees');
    setEmpViewMode('breakdown');
  }, [run?.id, open]);

  const activeRun = previewData?.run || run;
  const payslips = previewData?.payslips || [];
  const approvals = activeRun?.approvals || [];

  const filteredSlips = useMemo(() => {
    const q = empSearch.trim().toLowerCase();
    if (!q) return payslips;
    return payslips.filter(
      (ps) =>
        (ps.employee_name || '').toLowerCase().includes(q) ||
        (ps.employee_code || '').toLowerCase().includes(q) ||
        (ps.department_name || '').toLowerCase().includes(q)
    );
  }, [payslips, empSearch]);

  if (!open || !activeRun) return null;

  const badge = RUN_STATUS_META[activeRun.status] || RUN_STATUS_META.draft;
  const createdDate = activeRun.created_at ? String(activeRun.created_at).slice(0, 10) : '—';

  const renderLineSection = (title, lines, tone) => (
    <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
      <div className={`px-3.5 py-2 text-xs font-semibold border-b border-slate-200 ${tone}`}>
        {title} ({lines.length})
      </div>
      {lines.length === 0 ? (
        <div className="p-4 text-xs text-slate-400">No items computed in this category.</div>
      ) : (
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
            <tr>
              <th className="px-3 py-2 font-medium">Component</th>
              <th className="px-3 py-2 font-medium">Rule</th>
              <th className="px-3 py-2 font-medium text-right">Monthly Target</th>
              <th className="px-3 py-2 font-medium text-right">Computed</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {lines.map((l) => (
              <tr key={`${l.component_code}-${l.id || l.sequence}`} className="hover:bg-slate-50/70">
                <td className="px-3 py-2">
                  <div className="font-semibold text-slate-800">{l.component_name}</div>
                  <div className="text-[11px] text-slate-400">{l.formula_trace || l.component_code}</div>
                </td>
                <td className="px-3 py-2 font-mono text-[11px] text-slate-500">{l.rule_code || l.component_code}</td>
                <td className="px-3 py-2 text-right tabular-nums text-slate-500">{formatInr(l.full_amount)}</td>
                <td className="px-3 py-2 text-right tabular-nums font-semibold text-slate-900">{formatInr(l.prorated_amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]">
      <div className="w-full max-w-4xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
        {/* Drawer Header */}
        <div className="px-5 py-4 border-b border-slate-200 bg-white flex items-center justify-between gap-3">
          {selectedSlip ? (
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setSelectedSlip(null)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-slate-900 truncate">{selectedSlip.employee_name}</h3>
                  <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                    {selectedSlip.employee_code}
                  </span>
                </div>
                <p className="text-xs text-slate-500 truncate">
                  {selectedSlip.department_name || 'General'} · {selectedSlip.designation || 'Employee'} · Payslip {selectedSlip.payslip_number}
                </p>
              </div>
            </div>
          ) : (
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm font-bold text-slate-900">{activeRun.run_number}</span>
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${badge.cls}`}>
                  {badge.label}
                </span>
                {activeRun.period_code && (
                  <span className="text-xs font-medium text-slate-500">
                    {activeRun.period_name} ({activeRun.period_code})
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Created {createdDate} {activeRun.calculated_by ? `· Prepared by ${activeRun.calculated_by}` : ''}
              </p>
            </div>
          )}

          <button
            onClick={onClose}
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
            title="Close details"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-5 bg-[var(--bg-subtle)] space-y-4">
          {selectedSlip ? (
            /* Separate Employee Breakdown Details View */
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-3.5 py-2">
                <div className="flex items-center gap-1.5 text-xs">
                  <button
                    onClick={() => setEmpViewMode('breakdown')}
                    className={`px-3 py-1 rounded-md font-semibold cursor-pointer ${
                      empViewMode === 'breakdown' ? 'bg-[var(--bg-soft)] text-[var(--brand-magenta)]' : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Rule Formula Trace &amp; Attendance
                  </button>
                  <button
                    onClick={() => setEmpViewMode('slip')}
                    className={`px-3 py-1 rounded-md font-semibold cursor-pointer ${
                      empViewMode === 'slip' ? 'bg-[var(--bg-soft)] text-[var(--brand-magenta)]' : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Salary Slip Format Preview
                  </button>
                </div>
                <button
                  onClick={async () => {
                    try {
                      await api.downloadPayrollFile(
                        `/payroll/payslips/${selectedSlip.id}/pdf`,
                        `${selectedSlip.payslip_number.replace(/\//g, '_')}.pdf`
                      );
                      notify?.(`Downloaded PDF payslip for ${selectedSlip.employee_name}`);
                    } catch (err) {
                      notify?.(err.message || 'Failed to download PDF');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#D4147A] hover:bg-[#B51067] text-white text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> PDF Payslip
                </button>
              </div>

              {empViewMode === 'slip' ? (
                <SalarySlipPreviewCard payslip={selectedSlip} />
              ) : (
                <>
                  <div className="bg-white border border-slate-200 rounded-lg p-4 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <div className="text-slate-400">Joining Date</div>
                      <div className="font-semibold text-slate-800 mt-0.5">{selectedSlip.joining_date || '—'}</div>
                    </div>
                    <div>
                      <div className="text-slate-400">Bank Account</div>
                      <div className="font-mono font-semibold text-slate-800 mt-0.5">{selectedSlip.masked_bank || '—'}</div>
                    </div>
                    <div>
                      <div className="text-slate-400">PAN / UAN</div>
                      <div className="font-mono font-semibold text-slate-800 mt-0.5">
                        {selectedSlip.pan_number || '—'} / {selectedSlip.uan_number || '—'}
                      </div>
                    </div>
                  </div>

              {/* Attendance & Proration Strip */}
              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="text-xs font-semibold text-slate-700 mb-2.5 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[var(--brand-magenta)]" /> Attendance & Salary Proration Summary
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
                  {[
                    ['Calendar', `${selectedSlip.calendar_days ?? 0}d`],
                    ['Scheduled', `${selectedSlip.scheduled_days ?? 0}d`],
                    ['Present', `${selectedSlip.present_days ?? 0}d`],
                    ['Paid Leave', `${selectedSlip.paid_leave_days ?? 0}d`],
                    ['Unpaid LOP', `${selectedSlip.unpaid_leave_days ?? 0}d`],
                    ['Payable', `${selectedSlip.payable_days ?? 0}d`],
                  ].map(([k, v]) => (
                    <div key={k} className="bg-slate-50 border border-slate-200/80 rounded-md py-2 px-1">
                      <div className="text-[11px] text-slate-500">{k}</div>
                      <div className="text-sm font-bold tabular-nums text-slate-900">{v}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {renderLineSection(
                  'Earnings',
                  (selectedSlip.lines || []).filter((l) => l.category === 'earning'),
                  'bg-[var(--bg-soft)] text-[var(--brand-magenta)]'
                )}
                {renderLineSection(
                  'Employee Deductions',
                  (selectedSlip.lines || []).filter((l) => l.category === 'employee_deduction'),
                  'bg-slate-100 text-slate-800'
                )}
              </div>

              {renderLineSection(
                'Employer Contributions (Excluded from Net Pay)',
                (selectedSlip.lines || []).filter((l) => l.category === 'employer_contribution'),
                'bg-slate-50 text-slate-700'
              )}

              <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs text-slate-500">Amount in Words</div>
                  <div className="text-xs font-semibold text-slate-800 mt-0.5">
                    {selectedSlip.amount_in_words || '—'}
                  </div>
                </div>
                <div className="flex items-center gap-6 text-right tabular-nums">
                  <div>
                    <div className="text-[11px] text-slate-500">Gross Earnings</div>
                    <div className="text-sm font-bold text-slate-900">{formatInr(selectedSlip.gross_earnings)}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Deductions</div>
                    <div className="text-sm font-bold text-slate-700">{formatInr(selectedSlip.total_deductions)}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[var(--brand-magenta)] font-medium">Net Payable</div>
                    <div className="text-lg font-bold text-[var(--brand-magenta)]">{formatInr(selectedSlip.net_payable)}</div>
                  </div>
                </div>
              </div>
                </>
              )}
            </div>
          ) : (
            /* Main Payroll Run Overview */
            <>
              {(activeRun.error_message || activeRun.status === 'cancelled') && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-3.5 flex items-start gap-2.5 text-xs text-red-700">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">
                      {activeRun.status === 'cancelled' ? 'Payroll Run Cancelled' : 'Attention Required'}
                    </div>
                    <div className="mt-0.5">{activeRun.error_message || 'This payroll run has been cancelled.'}</div>
                  </div>
                </div>
              )}

              {activeRun.rejected_reason && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-3.5 flex items-start gap-2.5 text-xs text-red-700">
                  <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">
                      Returned by {activeRun.rejected_by || 'Approver'} for Revision
                    </div>
                    <div className="mt-0.5">{activeRun.rejected_reason}</div>
                  </div>
                </div>
              )}

              {activeRun.status === 'paid' && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3.5 flex items-start gap-2.5 text-xs text-emerald-800">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                  <div>
                    <div className="font-semibold">Disbursement Completed</div>
                    <div className="mt-0.5">
                      Reference: <span className="font-mono font-semibold">{activeRun.payment_reference || 'Recorded'}</span>
                      {activeRun.paid_by ? ` · Processed by ${activeRun.paid_by}` : ''}
                      {activeRun.paid_at ? ` on ${String(activeRun.paid_at).slice(0, 10)}` : ''}
                    </div>
                  </div>
                </div>
              )}

              {/* Run Metadata Overview Card */}
              <div className="bg-white border border-slate-200 rounded-lg p-4 grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <div className="text-slate-400">Payroll Period</div>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {activeRun.period_name || '—'} ({activeRun.period_code || ''})
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Department Scope</div>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {activeRun.department_filter === 'ALL' ? 'All Departments' : activeRun.department_filter}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Location / Category Scope</div>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {activeRun.location_filter === 'ALL' || !activeRun.location_filter ? 'All Locations' : activeRun.location_filter}
                    {' · '}
                    {activeRun.category_filter === 'ALL' || !activeRun.category_filter ? 'All Categories' : activeRun.category_filter}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Included Employees</div>
                  <div className="font-semibold text-slate-900 mt-0.5">{activeRun.employee_count ?? 0} employees</div>
                </div>
                <div>
                  <div className="text-slate-400">Workflow Sign-off</div>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {activeRun.approved_by
                      ? `Approved by ${activeRun.approved_by}`
                      : activeRun.submitted_by
                      ? `Submitted by ${activeRun.submitted_by}`
                      : 'Pending submission'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Notes</div>
                  <div className="font-medium text-slate-700 mt-0.5 truncate">{activeRun.notes || '—'}</div>
                </div>
              </div>

              {/* 4 Financial Summary Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-white border border-slate-200 rounded-lg p-3.5">
                  <div className="text-[11px] font-medium text-slate-500">Gross Earnings</div>
                  <div className="text-lg font-bold tabular-nums text-slate-900 mt-1">
                    {formatInr(activeRun.total_gross)}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-3.5">
                  <div className="text-[11px] font-medium text-slate-500">Employee Deductions</div>
                  <div className="text-lg font-bold tabular-nums text-slate-800 mt-1">
                    {formatInr(activeRun.total_employee_deductions)}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-3.5">
                  <div className="text-[11px] font-medium text-slate-500">Employer Contributions</div>
                  <div className="text-lg font-bold tabular-nums text-slate-700 mt-1">
                    {formatInr(activeRun.total_employer_contributions)}
                  </div>
                </div>
                <div className="bg-[var(--bg-soft)] border border-[var(--border)] rounded-lg p-3.5">
                  <div className="text-[11px] font-medium text-[var(--brand-magenta)]">Net Payable</div>
                  <div className="text-lg font-bold tabular-nums text-[var(--brand-magenta-hover)] mt-1">
                    {formatInr(activeRun.total_net_payable)}
                  </div>
                </div>
              </div>

              {/* Sub-tabs: Employee Breakdown vs Approval Audit */}
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setDrawerTab('employees')}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                        drawerTab === 'employees'
                          ? 'bg-[var(--bg-soft)] text-[var(--brand-magenta)]'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <Users className="w-3.5 h-3.5" /> Employee Breakdown ({payslips.length})
                    </button>
                    <button
                      onClick={() => setDrawerTab('history')}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                        drawerTab === 'history'
                          ? 'bg-[var(--bg-soft)] text-[var(--brand-magenta)]'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <History className="w-3.5 h-3.5" /> Approval & Audit Trail ({approvals.length})
                    </button>
                  </div>

                  {drawerTab === 'employees' && (
                    <div className="relative w-full sm:w-56">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                      <input
                        type="text"
                        value={empSearch}
                        onChange={(e) => setEmpSearch(e.target.value)}
                        placeholder="Search employee or dept..."
                        className="w-full pl-8 pr-3 py-1 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-[var(--brand-magenta)]"
                      />
                    </div>
                  )}
                </div>

                {loading ? (
                  <div className="p-8 text-center text-xs text-slate-500">Loading payroll calculation details...</div>
                ) : drawerTab === 'employees' ? (
                  filteredSlips.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">
                      {payslips.length === 0
                        ? 'No payslips calculated yet. Run calculation to generate employee breakdowns.'
                        : 'No employees matched your search query.'}
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                          <tr>
                            <th className="px-4 py-2.5 font-medium">Employee ID</th>
                            <th className="px-4 py-2.5 font-medium">Employee Name</th>
                            <th className="px-4 py-2.5 font-medium">Department</th>
                            <th className="px-4 py-2.5 font-medium text-right">Gross</th>
                            <th className="px-4 py-2.5 font-medium text-right">Deductions</th>
                            <th className="px-4 py-2.5 font-medium text-right">Net Salary</th>
                            <th className="px-4 py-2.5 font-medium">Status</th>
                            <th className="px-4 py-2.5 font-medium text-right">View</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredSlips.map((ps) => {
                            const psMeta = RUN_STATUS_META[ps.status] || RUN_STATUS_META.calculated;
                            return (
                              <tr
                                key={ps.id}
                                onClick={() => setSelectedSlip(ps)}
                                className="hover:bg-slate-50 cursor-pointer transition-colors"
                              >
                                <td className="px-4 py-2.5 font-mono text-slate-600">{ps.employee_code}</td>
                                <td className="px-4 py-2.5 font-semibold text-slate-900">{ps.employee_name}</td>
                                <td className="px-4 py-2.5 text-slate-600">{ps.department_name || '—'}</td>
                                <td className="px-4 py-2.5 text-right tabular-nums text-slate-800">{formatInr(ps.gross_earnings)}</td>
                                <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">{formatInr(ps.total_deductions)}</td>
                                <td className="px-4 py-2.5 text-right tabular-nums font-bold text-[var(--brand-magenta)]">{formatInr(ps.net_payable)}</td>
                                <td className="px-4 py-2.5">
                                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${psMeta.cls}`}>
                                    {psMeta.label}
                                  </span>
                                </td>
                                <td className="px-4 py-2.5 text-right">
                                  <span className="text-[var(--brand-magenta)] font-semibold hover:underline">Details</span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )
                ) : approvals.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">No workflow transitions logged yet.</div>
                ) : (
                  <div className="p-4 space-y-2.5">
                    {approvals.map((a) => (
                      <div key={a.id} className="flex items-start justify-between gap-3 border border-slate-200 rounded-md p-3 bg-slate-50/50">
                        <div className="flex items-start gap-2.5">
                          <Clock className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                          <div>
                            <div className="text-xs font-semibold text-slate-900">
                              <span className="font-mono text-[var(--brand-magenta)] mr-1.5">{a.action}</span>
                              by {a.actor_name} <span className="text-slate-400 font-normal">({a.actor_role})</span>
                            </div>
                            <div className="text-xs text-slate-600 mt-0.5">{a.comments || '—'}</div>
                          </div>
                        </div>
                        <span className="text-[11px] font-mono text-slate-400 shrink-0">
                          {a.created_at ? String(a.created_at).slice(0, 16).replace('T', ' ') : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Drawer Footer */}
        {!selectedSlip && (
          <div className="px-5 py-3.5 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-500">
              {activeRun.status === 'locked' || activeRun.status === 'paid'
                ? 'Payroll period figures are locked and preserved for statutory audits.'
                : 'Follow approval stages in sequence before locking payslips.'}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {activeRun.status === 'draft' && canCreate && (
                <button
                  onClick={() => onWorkflowAction?.('calculate', activeRun)}
                  className="px-3.5 py-1.5 rounded-md bg-[#D4147A] hover:bg-[#B51067] text-white text-xs font-semibold cursor-pointer"
                >
                  Calculate Payroll
                </button>
              )}
              {activeRun.status === 'calculated' && canCreate && (
                <>
                  <button
                    onClick={() => onWorkflowAction?.('calculate', activeRun)}
                    className="o_btn_secondary px-3 py-1.5 text-xs cursor-pointer"
                  >
                    Recalculate
                  </button>
                  <button
                    onClick={() => onWorkflowAction?.('review', activeRun)}
                    className="o_btn_secondary px-3 py-1.5 text-xs cursor-pointer"
                  >
                    Move to Review
                  </button>
                  <button
                    onClick={() => onWorkflowAction?.('submit', activeRun)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#D4147A] hover:bg-[#B51067] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" /> Submit for Approval
                  </button>
                </>
              )}
              {activeRun.status === 'under_review' && (
                <>
                  {canCreate && (
                    <button
                      onClick={() => onWorkflowAction?.('submit', activeRun)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#D4147A] hover:bg-[#B51067] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" /> Submit
                    </button>
                  )}
                  {canApprove && (
                    <button
                      onClick={() => onWorkflowAction?.('reject', activeRun)}
                      className="px-3 py-1.5 rounded-md border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold cursor-pointer"
                    >
                      Reject
                    </button>
                  )}
                </>
              )}
              {activeRun.status === 'submitted' && canApprove && (
                <>
                  <button
                    onClick={() => onWorkflowAction?.('reject', activeRun)}
                    className="px-3 py-1.5 rounded-md border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold cursor-pointer"
                  >
                    Reject
                  </button>
                  <button
                    onClick={() => onWorkflowAction?.('approve', activeRun)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    <UserCheck className="w-3.5 h-3.5" /> Approve Run
                  </button>
                </>
              )}
              {activeRun.status === 'approved' && canApprove && (
                <button
                  onClick={() => onWorkflowAction?.('lock', activeRun)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#D4147A] hover:bg-[#B51067] text-white text-xs font-semibold cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" /> Lock & Publish Payslips
                </button>
              )}
              {activeRun.status === 'locked' && (
                <>
                  <button
                    onClick={() => { onClose(); onSwitchTab?.('payslips'); }}
                    className="o_btn_secondary px-3 py-1.5 text-xs cursor-pointer"
                  >
                    View Payslips
                  </button>
                  {canApprove && (
                    <button
                      onClick={() => onWorkflowAction?.('pay', activeRun)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Wallet className="w-3.5 h-3.5" /> Mark as Paid
                    </button>
                  )}
                </>
              )}
              {activeRun.status === 'paid' && (
                <button
                  onClick={() => { onClose(); onSwitchTab?.('payslips'); }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#D4147A] hover:bg-[#B51067] text-white text-xs font-semibold cursor-pointer"
                >
                  <FileCheck2 className="w-3.5 h-3.5" /> Download Payslips
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
