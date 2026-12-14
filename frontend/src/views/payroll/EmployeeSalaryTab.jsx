import React, { useState } from 'react';
import { Plus, TrendingUp, History, X } from 'lucide-react';
import { api } from '../../api';

export default function EmployeeSalaryTab({
  contracts = [], employees = [], structures = [], components = [], reloadAll, notify, canEdit, isEmployeeView,
}) {
  const [assignModal, setAssignModal] = useState(false);
  const [revModal, setRevModal] = useState(null);
  const [histModal, setHistModal] = useState(null);

  const [assignForm, setAssignForm] = useState({
    employee_id: employees[0]?.id || 1,
    structure_id: structures[0]?.id || 1,
    monthly_gross_target: 50000,
    annual_ctc: 600000,
    overtime_hourly_rate: 500,
    pf_applicable: true,
    esi_applicable: false,
    pt_applicable: true,
    tds_applicable: true,
    tax_regime: 'new_regime',
    state_name: 'Karnataka',
    uan_number: '',
    pan_number: '',
    proration_policy: 'working_days',
    effective_from: '2026-04-01',
    overrides: [],
  });

  const [revForm, setRevForm] = useState({
    new_gross: 55000,
    effective_date: '2026-12-01',
    reason: 'Annual Performance Revision',
    structure_id: null,
  });

  const handleAssign = async (e) => {
    e.preventDefault();
    try {
      await api.assignEmployeeSalary(assignForm);
      setAssignModal(false);
      notify('Employee salary structure assigned');
      reloadAll();
    } catch (err) {
      notify(err.message);
    }
  };

  const handleRevision = async (e) => {
    e.preventDefault();
    try {
      await api.reviseEmployeeSalary(revModal.employee_id, revForm);
      setRevModal(null);
      notify('Salary revision saved (historical payslips preserved)');
      reloadAll();
    } catch (err) {
      notify(err.message);
    }
  };

  const openHistory = async (empId) => {
    try {
      const res = await api.getEmployeeSalary(empId);
      setHistModal(res);
    } catch (err) {
      notify(err.message);
    }
  };

  return (
    <div className="space-y-4">
      <div className="o_form_sheet p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-sm text-slate-900">{isEmployeeView ? 'My Salary Configuration & Revisions' : 'Employee Salary Assignments & Version History'}</h3>
          <p className="text-xs text-slate-500">Versioned contracts — new salary revisions never alter historical approved payslips.</p>
        </div>
        {canEdit && (
          <button onClick={() => setAssignModal(true)} className="o_btn_primary px-4 py-2 text-xs flex items-center gap-1.5 cursor-pointer">
            <Plus className="w-4 h-4" /> Assign Salary Structure
          </button>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b text-slate-600 uppercase">
            <tr>
              <th className="p-3">Employee ID</th>
              <th className="p-3">Employee Name</th>
              <th className="p-3">Dept / Designation</th>
              <th className="p-3">Salary Structure</th>
              <th className="p-3 text-right">Monthly Gross</th>
              <th className="p-3 text-right">Annual CTC</th>
              <th className="p-3">Statutory Flags</th>
              <th className="p-3">Effective / Ver</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {contracts.map((c) => (
              <tr key={c.id} className="hover:bg-slate-50/70">
                <td className="p-3 font-mono font-bold text-[var(--brand-magenta)]">{c.employee_code}</td>
                <td className="p-3 font-bold text-slate-900">{c.employee_name}</td>
                <td className="p-3">{c.department_name}<div className="text-[11px] text-slate-500">{c.designation}</div></td>
                <td className="p-3">{c.structure_name}</td>
                <td className="p-3 text-right font-mono font-bold">₹{Number(c.monthly_gross_target).toLocaleString()}</td>
                <td className="p-3 text-right font-mono">₹{Number(c.annual_ctc).toLocaleString()}</td>
                <td className="p-3 text-[11px]">
                  {[c.pf_applicable && 'PF', c.esi_applicable && 'ESI', c.pt_applicable && 'PT', c.tds_applicable && 'TDS'].filter(Boolean).join(' • ') || 'None'}
                </td>
                <td className="p-3 font-mono text-[11px]">{c.effective_from} <span className="px-1.5 py-0.5 bg-[var(--bg-soft)] text-[var(--brand-magenta)] rounded font-bold">v{c.version}</span></td>
                <td className="p-3 text-right whitespace-nowrap">
                  <div className="inline-flex gap-1.5">
                    <button onClick={() => openHistory(c.employee_id)} className="px-2.5 py-1 border rounded hover:bg-slate-100 inline-flex items-center gap-1 cursor-pointer">
                      <History className="w-3.5 h-3.5" /> History
                    </button>
                    {canEdit && (
                      <button
                        onClick={() => {
                          setRevModal(c);
                          setRevForm({ new_gross: c.monthly_gross_target, effective_date: new Date().toISOString().slice(0, 10), reason: 'Increment / Revision', structure_id: c.structure_id });
                        }}
                        className="px-2.5 py-1 bg-[#D4147A] text-white rounded hover:bg-[var(--brand-magenta)] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <TrendingUp className="w-3.5 h-3.5" /> Revise
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {contracts.length === 0 && (
              <tr><td colSpan={9} className="p-6 text-center text-slate-500">No active employee salary contracts found for your scope.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Assign Salary Modal */}
      {assignModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleAssign} className="bg-white rounded-lg shadow-xl w-full max-w-2xl border overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-5 py-3.5 bg-[#111111] text-white flex justify-between items-center font-bold text-sm">
              <span>Assign Salary Structure &amp; Targets</span>
              <button type="button" onClick={() => setAssignModal(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 overflow-y-auto grid sm:grid-cols-2 gap-3.5 text-xs sm:text-sm">
              <div>
                <label className="font-semibold block mb-1">Employee</label>
                <select value={assignForm.employee_id} onChange={(e) => setAssignForm({ ...assignForm, employee_id: Number(e.target.value) })} className="w-full border rounded px-3 py-1.5">
                  {employees.map((e) => <option key={e.id} value={e.id}>{e.employee_code} — {e.name}</option>)}
                </select>
              </div>
              <div>
                <label className="font-semibold block mb-1">Salary Structure</label>
                <select value={assignForm.structure_id} onChange={(e) => setAssignForm({ ...assignForm, structure_id: Number(e.target.value) })} className="w-full border rounded px-3 py-1.5">
                  {structures.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div>
                <label className="font-semibold block mb-1">Monthly Gross Target (₹)</label>
                <input
                  type="number" required value={assignForm.monthly_gross_target}
                  onChange={(e) => {
                    const g = Number(e.target.value);
                    setAssignForm({ ...assignForm, monthly_gross_target: g, annual_ctc: g * 12 });
                  }}
                  className="w-full border rounded px-3 py-1.5"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Annual CTC (₹)</label>
                <input type="number" value={assignForm.annual_ctc} onChange={(e) => setAssignForm({ ...assignForm, annual_ctc: Number(e.target.value) })} className="w-full border rounded px-3 py-1.5" />
              </div>
              <div>
                <label className="font-semibold block mb-1">State (for PT Slabs)</label>
                <select value={assignForm.state_name} onChange={(e) => setAssignForm({ ...assignForm, state_name: e.target.value })} className="w-full border rounded px-3 py-1.5">
                  <option value="Karnataka">Karnataka</option>
                  <option value="Maharashtra">Maharashtra</option>
                </select>
              </div>
              <div>
                <label className="font-semibold block mb-1">Income Tax Regime</label>
                <select value={assignForm.tax_regime} onChange={(e) => setAssignForm({ ...assignForm, tax_regime: e.target.value })} className="w-full border rounded px-3 py-1.5">
                  <option value="new_regime">New Tax Regime (FY 2026-27)</option>
                  <option value="old_regime">Old Tax Regime</option>
                </select>
              </div>
              <div>
                <label className="font-semibold block mb-1">Proration Policy</label>
                <select value={assignForm.proration_policy} onChange={(e) => setAssignForm({ ...assignForm, proration_policy: e.target.value })} className="w-full border rounded px-3 py-1.5">
                  <option value="working_days">Scheduled Working Days</option>
                  <option value="calendar_days">Calendar Days</option>
                </select>
              </div>
              <div>
                <label className="font-semibold block mb-1">Effective From</label>
                <input type="date" value={assignForm.effective_from} onChange={(e) => setAssignForm({ ...assignForm, effective_from: e.target.value })} className="w-full border rounded px-3 py-1.5" />
              </div>
              <div className="sm:col-span-2 flex flex-wrap gap-4 pt-1 text-xs">
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={assignForm.pf_applicable} onChange={(e) => setAssignForm({ ...assignForm, pf_applicable: e.target.checked })} /> PF Applicable</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={assignForm.esi_applicable} onChange={(e) => setAssignForm({ ...assignForm, esi_applicable: e.target.checked })} /> ESI Applicable</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={assignForm.pt_applicable} onChange={(e) => setAssignForm({ ...assignForm, pt_applicable: e.target.checked })} /> PT Applicable</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={assignForm.tds_applicable} onChange={(e) => setAssignForm({ ...assignForm, tds_applicable: e.target.checked })} /> TDS Applicable</label>
              </div>
              <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAssignModal(false)} className="o_btn_secondary">Cancel</button>
                <button type="submit" className="o_btn_primary">Save Assignment</button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Salary Revision Modal */}
      {revModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleRevision} className="bg-white rounded-lg shadow-xl w-full max-w-md border overflow-hidden">
            <div className="px-5 py-3.5 bg-[#111111] text-white flex justify-between items-center font-bold text-sm">
              <span>Salary Revision — {revModal.employee_name}</span>
              <button type="button" onClick={() => setRevModal(null)}><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 space-y-3 text-xs sm:text-sm">
              <div className="p-2.5 bg-slate-50 rounded text-xs">Current Gross: <strong>₹{Number(revModal.monthly_gross_target).toLocaleString()}</strong> (v{revModal.version})</div>
              <div>
                <label className="font-semibold block mb-1">New Monthly Gross Target (₹)</label>
                <input type="number" required value={revForm.new_gross} onChange={(e) => setRevForm({ ...revForm, new_gross: Number(e.target.value) })} className="w-full border rounded px-3 py-1.5" />
              </div>
              <div>
                <label className="font-semibold block mb-1">Effective Date</label>
                <input type="date" required value={revForm.effective_date} onChange={(e) => setRevForm({ ...revForm, effective_date: e.target.value })} className="w-full border rounded px-3 py-1.5" />
              </div>
              <div>
                <label className="font-semibold block mb-1">Reason</label>
                <input required value={revForm.reason} onChange={(e) => setRevForm({ ...revForm, reason: e.target.value })} className="w-full border rounded px-3 py-1.5" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setRevModal(null)} className="o_btn_secondary">Cancel</button>
                <button type="submit" className="o_btn_primary">Process Revision</button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Versioned History Modal */}
      {histModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl border overflow-hidden">
            <div className="px-5 py-3.5 bg-[#111111] text-white flex justify-between items-center font-bold text-sm">
              <span>Salary Revision &amp; Contract History</span>
              <button onClick={() => setHistModal(null)}><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
              <div>
                <div className="font-bold uppercase text-slate-600 mb-2">Contract Versions</div>
                <table className="w-full text-left border">
                  <thead className="bg-slate-50 border-b"><tr><th className="p-2">Ver</th><th className="p-2">Structure</th><th className="p-2">Gross Target</th><th className="p-2">Effective</th><th className="p-2">Status</th></tr></thead>
                  <tbody className="divide-y">
                    {(histModal.history || []).map((h) => (
                      <tr key={h.id}><td className="p-2 font-bold">v{h.version}</td><td className="p-2">{h.structure_name}</td><td className="p-2 font-mono">₹{Number(h.monthly_gross_target).toLocaleString()}</td><td className="p-2">{h.effective_from}</td><td className="p-2 uppercase">{h.status}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {(histModal.revisions || []).length > 0 && (
                <div>
                  <div className="font-bold uppercase text-slate-600 mb-2">Revision Audit Trail</div>
                  <div className="space-y-2">
                    {histModal.revisions.map((r) => (
                      <div key={r.id} className="p-2.5 bg-slate-50 border rounded flex justify-between">
                        <span><strong>{r.effective_date}</strong>: ₹{Number(r.old_gross).toLocaleString()} → ₹{Number(r.new_gross).toLocaleString()} ({r.reason})</span>
                        <span className="text-slate-500">by {r.revised_by}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
