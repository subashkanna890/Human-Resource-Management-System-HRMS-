import React, { useState } from 'react';
import { Play, Send, CheckCircle2, Lock, Plus, Eye, X, SlidersHorizontal } from 'lucide-react';
import { api } from '../../api';

export default function PayrollProcessingTab({
  periods = [], runs = [], departments = [], employees = [], reloadAll, notify, canCreate, canApprove,
}) {
  const [periodModal, setPeriodModal] = useState(false);
  const [runForm, setRunForm] = useState({ period_id: periods[0]?.id || 1, department_filter: 'ALL', notes: '' });
  const [previewData, setPreviewData] = useState(null);
  const [adjModal, setAdjModal] = useState(false);
  const [adjForm, setAdjForm] = useState({
    employee_id: employees[0]?.id || 1, period_id: periods[0]?.id || 1,
    adjustment_type: 'bonus', component_code: 'BONUS', amount: 5000, reason: '',
  });
  const [pForm, setPForm] = useState({
    name: 'January 2027', period_code: '2027-01', year: 2027, month: 1,
    date_start: '2027-01-01', date_end: '2027-01-31', calendar_days: 31, scheduled_working_days: 22,
    proration_policy: 'working_days',
  });

  const handleCreatePeriod = async (e) => {
    e.preventDefault();
    try {
      const p = await api.createPayrollPeriod(pForm);
      setRunForm({ ...runForm, period_id: p.id });
      setPeriodModal(false);
      notify(`Period ${p.name} ready`);
      reloadAll();
    } catch (err) {
      notify(err.message);
    }
  };

  const handleStartAndCalculate = async (e) => {
    e.preventDefault();
    try {
      const run = await api.createPayrollRun({ ...runForm, period_id: Number(runForm.period_id || periods[0]?.id) });
      const res = await api.calculatePayrollRun(run.id);
      setPreviewData(res);
      notify(`Calculated payroll run ${run.run_number}`);
      reloadAll();
    } catch (err) {
      notify(err.message);
    }
  };

  return (
    <div className="space-y-5">
      {/* Step 1: Select Period & Start Run */}
      {canCreate && (
        <div className="o_form_sheet p-4 flex flex-wrap items-end justify-between gap-3 text-xs sm:text-sm">
          <form onSubmit={handleStartAndCalculate} className="flex flex-wrap items-end gap-2.5 flex-1">
            <div>
              <label className="text-xs font-semibold block mb-1">Payroll Period</label>
              <select value={runForm.period_id || periods[0]?.id || ''} onChange={(e) => setRunForm({ ...runForm, period_id: Number(e.target.value) })} className="border rounded px-3 py-1.5">
                {periods.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.period_code}) [{p.status}]</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Department Scope</label>
              <select value={runForm.department_filter} onChange={(e) => setRunForm({ ...runForm, department_filter: e.target.value })} className="border rounded px-3 py-1.5">
                <option value="ALL">All Departments</option>
                {departments.map((d) => <option key={d.id} value={d.name}>{d.name}</option>)}
              </select>
            </div>
            <button type="submit" className="o_btn_primary px-4 py-2 text-xs flex items-center gap-1.5 cursor-pointer">
              <Play className="w-3.5 h-3.5" /> Create &amp; Calculate Payroll Run
            </button>
          </form>
          <div className="flex gap-2">
            <button onClick={() => setAdjModal(true)} className="o_btn_secondary px-3 py-2 text-xs flex items-center gap-1 cursor-pointer">
              <SlidersHorizontal className="w-3.5 h-3.5" /> Add Adjustment / Bonus
            </button>
            <button onClick={() => setPeriodModal(true)} className="o_btn_secondary px-3 py-2 text-xs flex items-center gap-1 cursor-pointer">
              <Plus className="w-3.5 h-3.5" /> New Period
            </button>
          </div>
        </div>
      )}

      {/* Payroll Runs Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b text-slate-600 uppercase">
            <tr>
              <th className="p-3">Run No</th>
              <th className="p-3">Period</th>
              <th className="p-3">Employees</th>
              <th className="p-3 text-right">Gross</th>
              <th className="p-3 text-right">Deductions</th>
              <th className="p-3 text-right">Employer Cost</th>
              <th className="p-3 text-right">Net Payable</th>
              <th className="p-3">Status</th>
              <th className="p-3 text-right">Workflow Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {runs.map((r) => (
              <tr key={r.id} className="hover:bg-slate-50/70">
                <td className="p-3 font-mono font-bold text-[#2C5A82]">{r.run_number}</td>
                <td className="p-3">{r.period_name} ({r.department_filter})</td>
                <td className="p-3 font-semibold">{r.employee_count}</td>
                <td className="p-3 text-right font-mono">₹{Number(r.total_gross).toLocaleString()}</td>
                <td className="p-3 text-right font-mono text-rose-700">-₹{Number(r.total_employee_deductions).toLocaleString()}</td>
                <td className="p-3 text-right font-mono text-slate-600">₹{Number(r.total_employer_contributions).toLocaleString()}</td>
                <td className="p-3 text-right font-mono font-bold text-emerald-700">₹{Number(r.total_net_payable).toLocaleString()}</td>
                <td className="p-3">
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                    r.status === 'locked' ? 'bg-slate-800 text-white' :
                    r.status === 'approved' ? 'bg-emerald-100 text-emerald-800' :
                    r.status === 'submitted' ? 'bg-amber-100 text-amber-800' : 'bg-[#E3ECF5] text-[#1B3A57]'
                  }`}>{r.status}</span>
                </td>
                <td className="p-3 text-right whitespace-nowrap">
                  <div className="inline-flex gap-1.5">
                    <button
                      onClick={async () => setPreviewData(await api.previewPayrollRun(r.id))}
                      className="px-2.5 py-1 border rounded hover:bg-slate-100 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3 h-3" /> Preview
                    </button>
                    {canCreate && ['draft', 'calculated', 'under_review', 'submitted'].includes(r.status) && (
                      <button
                        onClick={async () => {
                          try { setPreviewData(await api.calculatePayrollRun(r.id)); notify('Recalculated'); reloadAll(); }
                          catch (err) { notify(err.message); }
                        }}
                        className="px-2.5 py-1 border rounded hover:bg-slate-100 cursor-pointer"
                      >
                        Recalc
                      </button>
                    )}
                    {canCreate && r.status === 'calculated' && (
                      <button
                        onClick={async () => { await api.submitPayrollRun(r.id); notify('Submitted for Admin approval'); reloadAll(); }}
                        className="px-2.5 py-1 bg-[#2C5A82] text-white rounded inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Send className="w-3 h-3" /> Submit
                      </button>
                    )}
                    {canApprove && ['calculated', 'submitted'].includes(r.status) && (
                      <button
                        onClick={async () => { await api.approvePayrollRun(r.id); notify('Payroll approved'); reloadAll(); }}
                        className="px-2.5 py-1 bg-emerald-700 text-white rounded inline-flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3 h-3" /> Approve
                      </button>
                    )}
                    {canApprove && r.status === 'approved' && (
                      <button
                        onClick={async () => { await api.lockPayrollRun(r.id); notify('Payroll locked & payslips published!'); reloadAll(); }}
                        className="px-2.5 py-1 bg-slate-900 text-white rounded inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Lock className="w-3 h-3" /> Lock &amp; Publish
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {runs.length === 0 && (
              <tr><td colSpan={9} className="p-6 text-center text-slate-500">Click &ldquo;Create &amp; Calculate Payroll Run&rdquo; above to run dynamic payroll calculation.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Run Preview Detail Table */}
      {previewData && (
        <div className="o_form_sheet p-5 space-y-4">
          <div className="flex items-center justify-between border-b pb-2">
            <div>
              <h4 className="font-bold text-sm text-slate-900">Run Preview: {previewData.run?.run_number} ({previewData.run?.status?.toUpperCase()})</h4>
              <p className="text-xs text-slate-500">Calculated dynamically via Salary Rules Engine &amp; Attendance Summary</p>
            </div>
            <button onClick={() => setPreviewData(null)} className="text-slate-400 hover:text-slate-700"><X className="w-4 h-4" /></button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b uppercase text-slate-600">
                <tr>
                  <th className="p-2.5">Employee</th>
                  <th className="p-2.5">Payable Days</th>
                  <th className="p-2.5">Breakdown (Earnings / Deductions)</th>
                  <th className="p-2.5 text-right">Gross</th>
                  <th className="p-2.5 text-right">Deductions</th>
                  <th className="p-2.5 text-right">Employer</th>
                  <th className="p-2.5 text-right">Net Payable</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(previewData.payslips || []).map((ps) => (
                  <tr key={ps.id}>
                    <td className="p-2.5 font-bold">{ps.employee_name} <div className="text-[11px] text-slate-500 font-normal">{ps.employee_code}</div></td>
                    <td className="p-2.5 font-mono">{ps.payable_days} / {ps.scheduled_days} (Unpaid: {ps.unpaid_leave_days})</td>
                    <td className="p-2.5 text-[11px] space-y-0.5">
                      {(ps.lines || []).map((l) => (
                        <div key={l.id} className="flex justify-between gap-4">
                          <span className={l.category === 'employee_deduction' ? 'text-rose-700' : l.category === 'employer_contribution' ? 'text-slate-500' : 'text-slate-800'}>
                            {l.component_code}
                          </span>
                          <span className="font-mono">₹{Number(l.prorated_amount).toLocaleString()}</span>
                        </div>
                      ))}
                    </td>
                    <td className="p-2.5 text-right font-mono font-semibold">₹{Number(ps.gross_earnings).toLocaleString()}</td>
                    <td className="p-2.5 text-right font-mono text-rose-700">-₹{Number(ps.total_deductions).toLocaleString()}</td>
                    <td className="p-2.5 text-right font-mono text-slate-500">₹{Number(ps.employer_contributions).toLocaleString()}</td>
                    <td className="p-2.5 text-right font-mono font-bold text-emerald-700">₹{Number(ps.net_payable).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* New Period Modal */}
      {periodModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleCreatePeriod} className="bg-white rounded-lg shadow-xl w-full max-w-md border overflow-hidden">
            <div className="px-5 py-3 bg-[#12283D] text-white flex justify-between items-center font-bold text-sm">
              <span>Create Payroll Period</span>
              <button type="button" onClick={() => setPeriodModal(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 grid grid-cols-2 gap-3 text-xs">
              <div className="col-span-2"><label className="font-semibold block mb-1">Period Name</label><input required value={pForm.name} onChange={(e) => setPForm({ ...pForm, name: e.target.value })} className="w-full border rounded px-3 py-1.5" /></div>
              <div><label className="font-semibold block mb-1">Code (YYYY-MM)</label><input required value={pForm.period_code} onChange={(e) => setPForm({ ...pForm, period_code: e.target.value })} className="w-full border rounded px-3 py-1.5" /></div>
              <div><label className="font-semibold block mb-1">Scheduled Days</label><input type="number" value={pForm.scheduled_working_days} onChange={(e) => setPForm({ ...pForm, scheduled_working_days: Number(e.target.value) })} className="w-full border rounded px-3 py-1.5" /></div>
              <div><label className="font-semibold block mb-1">Start Date</label><input type="date" value={pForm.date_start} onChange={(e) => setPForm({ ...pForm, date_start: e.target.value })} className="w-full border rounded px-3 py-1.5" /></div>
              <div><label className="font-semibold block mb-1">End Date</label><input type="date" value={pForm.date_end} onChange={(e) => setPForm({ ...pForm, date_end: e.target.value })} className="w-full border rounded px-3 py-1.5" /></div>
              <div className="col-span-2 flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPeriodModal(false)} className="o_btn_secondary">Cancel</button>
                <button type="submit" className="o_btn_primary">Create Period</button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Adjustment Modal */}
      {adjModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.createPayrollAdjustment(adjForm);
              setAdjModal(false);
              notify('Payroll adjustment recorded');
              reloadAll();
            }}
            className="bg-white rounded-lg shadow-xl w-full max-w-md border overflow-hidden"
          >
            <div className="px-5 py-3 bg-[#12283D] text-white flex justify-between items-center font-bold text-sm">
              <span>Controlled Payroll Adjustment</span>
              <button type="button" onClick={() => setAdjModal(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Employee</label>
                <select value={adjForm.employee_id} onChange={(e) => setAdjForm({ ...adjForm, employee_id: Number(e.target.value) })} className="w-full border rounded px-3 py-1.5">
                  {employees.map((e) => <option key={e.id} value={e.id}>{e.employee_code} — {e.name}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Type</label>
                  <select value={adjForm.adjustment_type} onChange={(e) => setAdjForm({ ...adjForm, adjustment_type: e.target.value, component_code: e.target.value.toUpperCase() })} className="w-full border rounded px-3 py-1.5">
                    <option value="bonus">Bonus (+)</option>
                    <option value="arrears">Arrears (+)</option>
                    <option value="loan_recovery">Loan Recovery (-)</option>
                    <option value="advance_recovery">Salary Advance Recovery (-)</option>
                    <option value="deduction">Other Deduction (-)</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">Amount (₹)</label>
                  <input type="number" required value={adjForm.amount} onChange={(e) => setAdjForm({ ...adjForm, amount: Number(e.target.value) })} className="w-full border rounded px-3 py-1.5" />
                </div>
              </div>
              <div>
                <label className="font-semibold block mb-1">Reason / Reference</label>
                <input required value={adjForm.reason} onChange={(e) => setAdjForm({ ...adjForm, reason: e.target.value })} placeholder="Q4 Bonus / Arrears" className="w-full border rounded px-3 py-1.5" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAdjModal(false)} className="o_btn_secondary">Cancel</button>
                <button type="submit" className="o_btn_primary">Save Adjustment</button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
