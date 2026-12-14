import React, { useState, useEffect } from 'react';
import { Edit2, Download, X, ShieldCheck, BarChart3 } from 'lucide-react';
import { api } from '../../api';

const REPORT_LIST = [
  { key: 'salary_register', label: '1. Monthly Salary Register' },
  { key: 'employee_salary', label: '2. Employee Salary Report' },
  { key: 'department_salary', label: '3. Department Salary Report' },
  { key: 'earnings', label: '4. Earnings Report' },
  { key: 'deductions', label: '5. Deductions Report' },
  { key: 'pf', label: '6. PF Contribution Report' },
  { key: 'esi', label: '7. ESI Contribution Report' },
  { key: 'pt', label: '8. Professional Tax Report' },
  { key: 'tds', label: '9. TDS Deduction Report' },
  { key: 'employer_contribution', label: '10. Employer Contribution Report' },
  { key: 'payroll_cost', label: '11. Payroll Cost Report' },
  { key: 'salary_revision', label: '12. Salary Revision Report' },
  { key: 'payslip_history', label: '13. Payslip History' },
];

export function StatutorySettingsTab({ statutory = [], reloadAll, notify, canConfigure }) {
  const [editing, setEditing] = useState(null);

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      await api.updateStatutoryConfig(editing.id, editing);
      setEditing(null);
      notify(`Updated statutory config ${editing.statutory_type}`);
      reloadAll();
    } catch (err) {
      notify(err.message);
    }
  };

  return (
    <div className="space-y-4">
      <div className="o_form_sheet p-4 flex items-center justify-between">
        <div>
          <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-[var(--brand-magenta)]" /> Indian Statutory Settings (Effective-Dated &amp; Slabs)</h3>
          <p className="text-xs text-slate-500">Configurable PF, ESI, state-specific Professional Tax slabs, FY TDS regimes, Gratuity &amp; LWF.</p>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {statutory.map((sc) => (
          <div key={sc.id} className="o_form_sheet p-4 space-y-2 text-xs">
            <div className="flex justify-between items-center border-b pb-2">
              <div>
                <span className="font-mono font-bold text-sm text-[var(--brand-magenta)]">{sc.statutory_type}</span>
                <span className="ml-2 px-2 py-0.5 bg-[var(--bg-soft)] text-[var(--brand-magenta)] rounded font-semibold">{sc.state_name}</span>
                {sc.tax_regime && sc.statutory_type === 'TDS' && <span className="ml-1 px-2 py-0.5 bg-amber-100 text-amber-800 rounded">{sc.tax_regime}</span>}
              </div>
              {canConfigure && (
                <button onClick={() => setEditing({ ...sc })} className="px-2.5 py-1 border rounded hover:bg-slate-100 inline-flex items-center gap-1 cursor-pointer">
                  <Edit2 className="w-3 h-3" /> Edit
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div><span className="text-slate-500">Basis:</span> <strong>{sc.wage_basis}</strong></div>
              <div><span className="text-slate-500">Rate:</span> <strong>{sc.percentage}%</strong></div>
              <div><span className="text-slate-500">Ceiling:</span> <strong>{sc.wage_ceiling > 0 ? `₹${Number(sc.wage_ceiling).toLocaleString()}` : 'Slab/None'}</strong></div>
            </div>
            <div className="text-slate-500">Effective: {sc.effective_from} → {sc.effective_to || 'Open'} • FY {sc.financial_year}</div>
            {(sc.slabs || []).length > 0 && (
              <div className="bg-slate-50 p-2 rounded border space-y-1">
                {sc.slabs.map((sb, i) => (
                  <div key={i} className="flex justify-between font-mono text-[11px]">
                    <span>₹{Number(sb.min_wage).toLocaleString()} – {sb.max_wage ? `₹${Number(sb.max_wage).toLocaleString()}` : 'Above'}</span>
                    <span>{sb.fixed_amount > 0 ? `₹${sb.fixed_amount}` : `${sb.rate_pct}%`}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {editing && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleSave} className="bg-white rounded-lg shadow-xl w-full max-w-lg border overflow-hidden">
            <div className="px-5 py-3 bg-[#111111] text-white flex justify-between items-center font-bold text-sm">
              <span>Edit Statutory Rule: {editing.statutory_type} ({editing.state_name})</span>
              <button type="button" onClick={() => setEditing(null)}><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 grid grid-cols-2 gap-3 text-xs">
              <div><label className="font-semibold block mb-1">Percentage (%)</label><input type="number" step="0.01" value={editing.percentage} onChange={(e) => setEditing({ ...editing, percentage: Number(e.target.value) })} className="w-full border rounded px-3 py-1.5" /></div>
              <div><label className="font-semibold block mb-1">Wage Ceiling (₹)</label><input type="number" value={editing.wage_ceiling} onChange={(e) => setEditing({ ...editing, wage_ceiling: Number(e.target.value) })} className="w-full border rounded px-3 py-1.5" /></div>
              <div><label className="font-semibold block mb-1">Effective From</label><input type="date" value={editing.effective_from} onChange={(e) => setEditing({ ...editing, effective_from: e.target.value })} className="w-full border rounded px-3 py-1.5" /></div>
              <div><label className="font-semibold block mb-1">Effective To</label><input type="date" value={editing.effective_to} onChange={(e) => setEditing({ ...editing, effective_to: e.target.value })} className="w-full border rounded px-3 py-1.5" /></div>
              <div className="col-span-2 flex gap-4">
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={editing.enforce_ceiling} onChange={(e) => setEditing({ ...editing, enforce_ceiling: e.target.checked })} /> Enforce Wage Ceiling</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={editing.is_active} onChange={(e) => setEditing({ ...editing, is_active: e.target.checked })} /> Active</label>
              </div>
              <div className="col-span-2 flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditing(null)} className="o_btn_secondary">Cancel</button>
                <button type="submit" className="o_btn_primary">Save Statutory Config</button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export function PayrollReportsTab({ periods = [], departments = [], notify }) {
  const [reportKey, setReportKey] = useState('salary_register');
  const [periodCode, setPeriodCode] = useState('ALL');
  const [dept, setDept] = useState('ALL');
  const [reportData, setReportData] = useState({ headers: [], rows: [] });

  const loadReport = async (k = reportKey, p = periodCode, d = dept) => {
    try {
      const q = new URLSearchParams({ period_code: p, department: d }).toString();
      const res = await api.getPayrollReport(k, q);
      setReportData(res);
    } catch (err) {
      notify(err.message);
    }
  };

  useEffect(() => { loadReport(); }, [reportKey, periodCode, dept]);

  const handleExport = async (fmt) => {
    try {
      const q = new URLSearchParams({ period_code: periodCode, department: dept, export: fmt }).toString();
      await api.downloadPayrollFile(`/payroll/reports/${reportKey}?${q}`, `${reportKey}.${fmt}`);
      notify(`Exported ${reportKey}.${fmt}`);
    } catch (err) {
      notify(err.message);
    }
  };

  return (
    <div className="space-y-4">
      <div className="o_form_sheet p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <BarChart3 className="w-4 h-4 text-[var(--brand-magenta)]" />
          <select value={reportKey} onChange={(e) => setReportKey(e.target.value)} className="border rounded px-3 py-1.5 font-semibold">
            {REPORT_LIST.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
          </select>
          <select value={periodCode} onChange={(e) => setPeriodCode(e.target.value)} className="border rounded px-3 py-1.5">
            <option value="ALL">All Periods</option>
            {periods.map((p) => <option key={p.id} value={p.period_code}>{p.period_code}</option>)}
          </select>
          <select value={dept} onChange={(e) => setDept(e.target.value)} className="border rounded px-3 py-1.5">
            <option value="ALL">All Departments</option>
            {departments.map((d) => <option key={d.id} value={d.name}>{d.name}</option>)}
          </select>
        </div>
        <div className="flex gap-2">
          <button onClick={() => handleExport('pdf')} className="o_btn_secondary px-3 py-1.5 text-xs flex items-center gap-1 cursor-pointer"><Download className="w-3.5 h-3.5" /> PDF</button>
          <button onClick={() => handleExport('xls')} className="o_btn_secondary px-3 py-1.5 text-xs flex items-center gap-1 cursor-pointer"><Download className="w-3.5 h-3.5" /> Excel</button>
          <button onClick={() => handleExport('csv')} className="o_btn_primary px-3 py-1.5 text-xs flex items-center gap-1 cursor-pointer"><Download className="w-3.5 h-3.5" /> CSV</button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b text-slate-600 uppercase">
            <tr>{(reportData.headers || []).map((h) => <th key={h} className="p-3">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y">
            {(reportData.rows || []).map((row, idx) => (
              <tr key={idx} className="hover:bg-slate-50">
                {row.map((cell, ci) => <td key={ci} className="p-3 font-mono">{String(cell)}</td>)}
              </tr>
            ))}
            {(reportData.rows || []).length === 0 && (
              <tr><td colSpan={Math.max(1, (reportData.headers || []).length)} className="p-6 text-center text-slate-500">No report rows available for the selected filters.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
