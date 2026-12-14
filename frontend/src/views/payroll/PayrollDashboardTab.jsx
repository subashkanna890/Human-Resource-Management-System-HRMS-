import React, { useState, useEffect } from 'react';
import { Users, Wallet, TrendingDown, Building2, AlertTriangle, CheckCircle2, Clock } from 'lucide-react';
import { api } from '../../api';

export default function PayrollDashboardTab({ periods = [], departments = [], onOpenRunStatus }) {
  const [periodCode, setPeriodCode] = useState('ALL');
  const [dept, setDept] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [dash, setDash] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadDash = async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams({ period_code: periodCode, department: dept, status }).toString();
      const res = await api.getPayrollDashboard(q);
      setDash(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadDash(); }, [periodCode, dept, status]);

  const kpis = dash?.kpis || {};
  const maxTrend = Math.max(1, ...(dash?.monthly_trend || []).map((t) => t.gross || 0));

  return (
    <div className="space-y-5">
      {/* Filters */}
      <div className="o_form_sheet p-4 flex flex-wrap items-center justify-between gap-3 text-sm">
        <div className="font-bold text-slate-800">Payroll Overview &amp; Live Ledger</div>
        <div className="flex flex-wrap items-center gap-2.5">
          <select value={periodCode} onChange={(e) => setPeriodCode(e.target.value)} className="border border-slate-300 rounded px-3 py-1.5 text-xs">
            <option value="ALL">All Periods</option>
            {periods.map((p) => <option key={p.id} value={p.period_code}>{p.name} ({p.period_code})</option>)}
          </select>
          <select value={dept} onChange={(e) => setDept(e.target.value)} className="border border-slate-300 rounded px-3 py-1.5 text-xs">
            <option value="ALL">All Departments</option>
            {departments.map((d) => <option key={d.id} value={d.name}>{d.name}</option>)}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="border border-slate-300 rounded px-3 py-1.5 text-xs">
            <option value="ALL">All Statuses</option>
            <option value="calculated">Calculated</option>
            <option value="submitted">Submitted</option>
            <option value="approved">Approved</option>
            <option value="locked">Locked</option>
          </select>
        </div>
      </div>

      {/* Statutory Warnings */}
      {(dash?.statutory_warnings || []).length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3.5 text-xs text-amber-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{dash.statutory_warnings.join(' | ')}</span>
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        {[
          { label: 'Eligible Employees', val: `${kpis.eligible_employees || 0} / ${kpis.total_employees || 0}`, icon: Users, sub: `${kpis.payslips_count || 0} payslip(s) generated`, bar: 'bg-[var(--brand-magenta)]' },
          { label: 'Total Gross Salary', val: `₹${Number(kpis.total_gross || 0).toLocaleString()}`, icon: Wallet, sub: 'Prorated period earnings', bar: 'bg-[var(--brand-orange)]' },
          { label: 'Employee Deductions', val: `₹${Number(kpis.total_deductions || 0).toLocaleString()}`, icon: TrendingDown, sub: 'PF, ESI, PT, TDS, Recoveries', bar: 'bg-[var(--brand-gold)]' },
          { label: 'Total Net Payroll', val: `₹${Number(kpis.total_net || 0).toLocaleString()}`, icon: CheckCircle2, sub: `Employer Cost: ₹${Number(kpis.total_employer_contributions || 0).toLocaleString()}`, bar: 'bg-[var(--brand-magenta)]' },
        ].map((card) => (
          <div key={card.label} className="relative overflow-hidden bg-[var(--bg)] border border-[var(--border)] rounded-[var(--radius-card)] p-5 flex items-start justify-between gap-3">
            <span aria-hidden="true" className={`absolute top-0 left-0 right-0 h-1 ${card.bar}`} />
            <div className="min-w-0 pt-1">
              <div className="text-[12px] font-extrabold text-[var(--text-muted)] uppercase tracking-[1px]">{card.label}</div>
              <div className="text-[30px] font-black text-[var(--ink)] mt-2 tabular-nums leading-none">{loading ? '…' : card.val}</div>
              <div className="text-[12px] font-semibold text-[var(--text-muted)] mt-2.5">{card.sub}</div>
            </div>
            <div className="w-10 h-10 rounded-[var(--radius-control)] bg-[var(--bg-soft)] text-[var(--brand-magenta)] flex items-center justify-center shrink-0 mt-1">
              <card.icon className="w-5 h-5" strokeWidth={1.75} />
            </div>
          </div>
        ))}
      </div>

      {/* Runs Status + Trend + Department Breakdown */}
      <div className="grid lg:grid-cols-3 gap-5">
        <div className="o_form_sheet p-5 space-y-4 min-w-0 overflow-hidden">
          <div className="flex items-center justify-between border-b pb-2">
            <h3 className="font-bold text-sm text-slate-800">Payroll Run Status</h3>
            <Clock className="w-4 h-4 text-[var(--brand-magenta)]" />
          </div>
          <div className="grid grid-cols-3 gap-2.5 text-center">
            {[
              {
                bucket: 'pending',
                count: kpis.pending_payroll_runs || 0,
                label: 'Pending',
                countCls: 'text-amber-700',
                title: 'View pending payroll runs in Payroll Processing',
              },
              {
                bucket: 'approved_locked',
                count: kpis.approved_payroll_runs || 0,
                label: 'Approved / Locked',
                countCls: 'text-emerald-700',
                title: 'View approved and locked payroll runs in Payroll Processing',
              },
              {
                bucket: 'paid',
                count: kpis.paid_payroll_runs || 0,
                label: 'Paid',
                countCls: 'text-[var(--brand-magenta)]',
                title: 'View paid payroll runs in Payroll Processing',
              },
            ].map((tile) => (
              <button
                key={tile.bucket}
                type="button"
                onClick={() => onOpenRunStatus?.(tile.bucket)}
                title={tile.title}
                className="group min-w-0 overflow-hidden px-2 py-2.5 bg-[var(--bg-soft)] rounded-[var(--radius-control)] border border-[var(--border)] flex flex-col items-center justify-center min-h-[72px] cursor-pointer transition-colors hover:border-[var(--brand-magenta)] focus:outline-none focus:ring-2 focus:ring-[#D4147A]/25"
              >
                <div className={`text-lg font-bold leading-tight tabular-nums ${tile.countCls}`}>{tile.count}</div>
                <div className="mt-1 text-[11px] font-medium leading-tight text-slate-600 group-hover:text-[var(--brand-magenta)] break-words w-full">
                  {tile.label}
                </div>
              </button>
            ))}
          </div>

          <div className="pt-2 space-y-2.5">
            <div className="text-xs font-bold uppercase text-slate-500">Monthly Gross vs Net Trend</div>
            {(dash?.monthly_trend || []).map((t) => (
              <div key={t.period_code} className="space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="font-semibold text-slate-700">{t.name}</span>
                  <span className="font-mono text-slate-900">₹{t.net.toLocaleString()} / ₹{t.gross.toLocaleString()}</span>
                </div>
                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-full bg-[var(--brand-magenta)]" style={{ width: `${Math.min(100, (t.gross / maxTrend) * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-2 o_form_sheet p-5 space-y-3 overflow-x-auto">
          <div className="flex items-center justify-between border-b pb-2">
            <h3 className="font-bold text-sm text-slate-800 flex items-center gap-2"><Building2 className="w-4 h-4 text-[var(--brand-magenta)]" /> Department-Wise Payroll Cost</h3>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b text-slate-600 uppercase">
              <tr>
                <th className="p-2.5">Department</th>
                <th className="p-2.5 text-right">Headcount</th>
                <th className="p-2.5 text-right">Gross</th>
                <th className="p-2.5 text-right">Deductions</th>
                <th className="p-2.5 text-right">Employer Cost</th>
                <th className="p-2.5 text-right">Net Payable</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(dash?.department_breakdown || []).map((d) => (
                <tr key={d.department}>
                  <td className="p-2.5 font-semibold text-slate-900">{d.department}</td>
                  <td className="p-2.5 text-right">{d.headcount}</td>
                  <td className="p-2.5 text-right font-mono">₹{d.gross.toLocaleString()}</td>
                  <td className="p-2.5 text-right font-mono text-rose-700">-₹{d.deductions.toLocaleString()}</td>
                  <td className="p-2.5 text-right font-mono text-slate-600">₹{d.employer.toLocaleString()}</td>
                  <td className="p-2.5 text-right font-mono font-bold text-emerald-700">₹{d.net.toLocaleString()}</td>
                </tr>
              ))}
              {(dash?.department_breakdown || []).length === 0 && (
                <tr><td colSpan={6} className="p-6 text-center text-slate-500">Calculate a payroll run under Payroll Processing to populate live payroll analytics.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
