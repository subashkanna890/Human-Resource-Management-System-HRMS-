import React, { useState } from 'react';
import { Plus, Edit2, Play, CheckCircle2, AlertCircle, Trash2, X } from 'lucide-react';
import { api } from '../../api';

const CALC_METHODS = [
  { id: 'fixed', label: 'Fixed Amount' },
  { id: 'pct_ctc', label: 'Percentage of CTC' },
  { id: 'pct_gross', label: 'Percentage of Gross Target' },
  { id: 'pct_basic', label: 'Percentage of Basic Salary' },
  { id: 'pct_component', label: 'Percentage of Another Component' },
  { id: 'balance', label: 'Balance Remainder' },
  { id: 'formula', label: 'Formula-Based (Safe AST)' },
  { id: 'attendance', label: 'Attendance-Based' },
  { id: 'daily', label: 'Daily Rate' },
  { id: 'hourly', label: 'Hourly / Overtime Rate' },
  { id: 'statutory', label: 'Statutory / Slab-Based' },
];

export default function SalaryRulesTab({ rules = [], components = [], structures = [], reloadAll, notify, canConfigure }) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [validationMsg, setValidationMsg] = useState(null);
  const [previewGross, setPreviewGross] = useState(50000);
  const [previewOut, setPreviewOut] = useState(null);

  const [form, setForm] = useState({
    name: '', code: '', description: '', category: 'earning',
    component_id: components[0]?.id || 1, sequence: 10, is_active: true,
    effective_from: '2026-04-01', effective_to: '', calc_method: 'fixed',
    base_component_code: 'BASIC', percentage: 0, fixed_amount: 0,
    formula_expr: '', statutory_type: '', is_prorated: true, rounding_mode: 'nearest_rupee',
    conditions: [],
  });

  const openNew = () => {
    setEditingId(null);
    setValidationMsg(null);
    setForm({
      name: '', code: '', description: '', category: 'earning',
      component_id: components[0]?.id || 1, sequence: 45, is_active: true,
      effective_from: '2026-04-01', effective_to: '', calc_method: 'formula',
      base_component_code: 'BASIC', percentage: 0, fixed_amount: 0,
      formula_expr: 'BASIC * 0.50', statutory_type: '', is_prorated: true, rounding_mode: 'nearest_rupee',
      conditions: [],
    });
    setModalOpen(true);
  };

  const openEdit = (r) => {
    setEditingId(r.id);
    setValidationMsg(null);
    setForm({ ...r, conditions: r.conditions || [] });
    setModalOpen(true);
  };

  const appendToken = (tok) => {
    setForm((prev) => ({ ...prev, formula_expr: `${prev.formula_expr}${prev.formula_expr && !prev.formula_expr.endsWith(' ') ? ' ' : ''}${tok}` }));
  };

  const handleValidate = async () => {
    try {
      const res = await api.validateSalaryFormula({ formula_expr: form.formula_expr, rule_code: form.code || 'CUSTOM' });
      setValidationMsg(res);
    } catch (err) {
      setValidationMsg({ valid: false, error: err.message });
    }
  };

  const handlePreview = async () => {
    try {
      const res = await api.previewSalaryRules({
        monthly_gross_target: Number(previewGross),
        annual_ctc: Number(previewGross) * 12,
        formula_expr: form.calc_method === 'formula' ? form.formula_expr : undefined,
      });
      setPreviewOut(res);
    } catch (err) {
      notify(err.message);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      if (editingId) {
        await api.updateSalaryRule(editingId, form);
        notify(`Saved rule ${form.code}`);
      } else {
        await api.createSalaryRule(form);
        notify(`Created rule ${form.code}`);
      }
      setModalOpen(false);
      reloadAll();
    } catch (err) {
      notify(err.message);
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-slate-800">Dynamic Salary Rules ({rules.length})</h3>
            {canConfigure && (
              <button onClick={openNew} className="o_btn_primary px-3.5 py-2 text-xs flex items-center gap-1.5 cursor-pointer">
                <Plus className="w-3.5 h-3.5" /> Add Salary Rule
              </button>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b text-slate-600 uppercase">
                <tr>
                  <th className="p-3">Seq</th>
                  <th className="p-3">Rule</th>
                  <th className="p-3">Method</th>
                  <th className="p-3">Config / Safe Formula</th>
                  <th className="p-3">Conditions</th>
                  {canConfigure && <th className="p-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y">
                {rules.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="p-3 font-mono">{r.sequence}</td>
                    <td className="p-3">
                      <div className="font-bold text-slate-900">{r.name}</div>
                      <div className="font-mono text-[#2C5A82]">{r.code} ({r.category})</div>
                    </td>
                    <td className="p-3 capitalize">{r.calc_method.replace('_', ' ')}</td>
                    <td className="p-3 font-mono text-[11px]">
                      {r.calc_method === 'fixed' && `₹${r.fixed_amount}`}
                      {['pct_gross', 'pct_ctc', 'pct_basic'].includes(r.calc_method) && `${r.percentage}%`}
                      {r.calc_method === 'pct_component' && `${r.percentage}% of ${r.base_component_code}`}
                      {['formula', 'balance'].includes(r.calc_method) && (r.formula_expr || 'Balance')}
                      {r.calc_method === 'statutory' && `Statutory (${r.statutory_type})`}
                      {r.calc_method === 'hourly' && `OT Hours × ₹${r.fixed_amount}`}
                    </td>
                    <td className="p-3">
                      {(r.conditions || []).length > 0 ? `${r.conditions.length} rule(s)` : 'Always'}
                    </td>
                    {canConfigure && (
                      <td className="p-3 text-right whitespace-nowrap">
                        <div className="inline-flex gap-1">
                          <button onClick={() => openEdit(r)} className="p-1.5 border rounded hover:bg-slate-100 cursor-pointer"><Edit2 className="w-3.5 h-3.5" /></button>
                          <button onClick={async () => { await api.deleteSalaryRule(r.id); notify(`Deleted rule ${r.code}`); reloadAll(); }} className="p-1.5 border rounded hover:bg-rose-50 cursor-pointer"><Trash2 className="w-3.5 h-3.5 text-rose-600" /></button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Live Rule Simulator */}
        <div className="lg:col-span-4 o_form_sheet p-5 space-y-4">
          <h3 className="font-bold text-sm text-slate-900 border-b pb-2">Live Rules Simulator</h3>
          <div className="flex items-end gap-2 text-xs">
            <div className="flex-1">
              <label className="font-semibold block mb-1">Sample Gross Target (₹)</label>
              <input type="number" value={previewGross} onChange={(e) => setPreviewGross(Number(e.target.value))} className="w-full border rounded px-3 py-1.5" />
            </div>
            <button onClick={handlePreview} className="o_btn_primary px-3.5 py-2 text-xs flex items-center gap-1 cursor-pointer">
              <Play className="w-3.5 h-3.5" /> Simulate
            </button>
          </div>
          {previewOut && (
            <div className="space-y-2 text-xs border-t pt-3">
              {(previewOut.lines || []).map((l) => (
                <div key={l.rule_code} className="flex justify-between">
                  <span className="text-slate-600">{l.component_name} <span className="text-[10px] uppercase">({l.category.split('_')[0]})</span></span>
                  <span className="font-mono font-bold">₹{Number(l.prorated_amount).toLocaleString()}</span>
                </div>
              ))}
              <div className="border-t pt-2 flex justify-between font-bold text-emerald-700 text-sm">
                <span>Estimated Net</span>
                <span className="font-mono">₹{Number(previewOut.net_payable).toLocaleString()}</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Rule + Visual Formula + Condition Builder Modal */}
      {modalOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleSave} className="bg-white rounded-lg shadow-xl w-full max-w-3xl border overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-5 py-3.5 bg-[#12283D] text-white flex justify-between items-center font-bold text-sm">
              <span>{editingId ? `Edit Salary Rule: ${form.code}` : 'Create Dynamic Salary Rule'}</span>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4 text-xs sm:text-sm">
              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Rule Name</label>
                  <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full border rounded px-3 py-1.5" />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Rule Code</label>
                  <input required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} className="w-full border rounded px-3 py-1.5 font-mono" />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Salary Component</label>
                  <select value={form.component_id} onChange={(e) => setForm({ ...form, component_id: Number(e.target.value) })} className="w-full border rounded px-3 py-1.5">
                    {components.map((c) => <option key={c.id} value={c.id}>{c.code} — {c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">Category</label>
                  <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full border rounded px-3 py-1.5">
                    <option value="earning">Earning</option>
                    <option value="employee_deduction">Employee Deduction</option>
                    <option value="employer_contribution">Employer Contribution</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">Calculation Method</label>
                  <select value={form.calc_method} onChange={(e) => setForm({ ...form, calc_method: e.target.value })} className="w-full border rounded px-3 py-1.5">
                    {CALC_METHODS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">Sequence</label>
                  <input type="number" value={form.sequence} onChange={(e) => setForm({ ...form, sequence: Number(e.target.value) })} className="w-full border rounded px-3 py-1.5" />
                </div>
              </div>

              {['fixed', 'attendance', 'daily', 'hourly'].includes(form.calc_method) && (
                <div>
                  <label className="font-semibold block mb-1">Fixed / Rate Amount (₹)</label>
                  <input type="number" step="0.01" value={form.fixed_amount} onChange={(e) => setForm({ ...form, fixed_amount: Number(e.target.value) })} className="w-48 border rounded px-3 py-1.5" />
                </div>
              )}

              {['pct_ctc', 'pct_gross', 'pct_basic', 'pct_component'].includes(form.calc_method) && (
                <div className="flex flex-wrap gap-3">
                  <div>
                    <label className="font-semibold block mb-1">Percentage (%)</label>
                    <input type="number" step="0.01" value={form.percentage} onChange={(e) => setForm({ ...form, percentage: Number(e.target.value) })} className="w-36 border rounded px-3 py-1.5" />
                  </div>
                  {form.calc_method === 'pct_component' && (
                    <div>
                      <label className="font-semibold block mb-1">Base Component</label>
                      <select value={form.base_component_code} onChange={(e) => setForm({ ...form, base_component_code: e.target.value })} className="border rounded px-3 py-1.5">
                        {components.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
                      </select>
                    </div>
                  )}
                </div>
              )}

              {['formula', 'balance'].includes(form.calc_method) && (
                <div className="bg-slate-50 border rounded p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs uppercase text-slate-700">Visual Formula Builder (Safe AST Parser)</span>
                    <button type="button" onClick={handleValidate} className="px-2.5 py-1 bg-[#1B3A57] text-white rounded text-xs font-semibold cursor-pointer">
                      Validate Syntax &amp; Dependencies
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {['GROSS_TARGET', 'BASIC', 'HRA', 'CONVEYANCE', 'CTC', 'MONTHLY_CTC', 'TOTAL_EARNINGS', 'PAYABLE_DAYS', 'SCHEDULED_DAYS', 'OVERTIME_HOURS', 'PF_CEILING', 'min(', 'max(', 'round(', 'pct('].map((tok) => (
                      <button key={tok} type="button" onClick={() => appendToken(tok)} className="px-2 py-0.5 bg-white border rounded font-mono text-[11px] hover:bg-[#E3ECF5] cursor-pointer">
                        {tok}
                      </button>
                    ))}
                  </div>
                  <input
                    value={form.formula_expr}
                    onChange={(e) => setForm({ ...form, formula_expr: e.target.value })}
                    placeholder="e.g. BASIC * 0.50 or GROSS_TARGET - (BASIC + HRA + CONVEYANCE)"
                    className="w-full border rounded px-3 py-2 font-mono text-xs bg-white"
                  />
                  {validationMsg && (
                    <div className={`p-2 rounded text-xs flex items-center gap-1.5 ${validationMsg.valid ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-700'}`}>
                      {validationMsg.valid ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                      <span>{validationMsg.valid ? `Valid formula! Sample output: ₹${validationMsg.sample_output}` : validationMsg.error}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Structured Condition Builder */}
              <div className="bg-slate-50 border rounded p-3.5 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-xs uppercase text-slate-700">Conditional Rule Execution</span>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, conditions: [...form.conditions, { logic_op: 'AND', left_operand: 'employee.pf_applicable', operator: 'eq', right_value: 'true' }] })}
                    className="text-xs font-bold text-[#2C5A82] cursor-pointer"
                  >
                    + Add Condition
                  </button>
                </div>
                {form.conditions.map((cond, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <select value={cond.logic_op} onChange={(e) => { const next = [...form.conditions]; next[idx].logic_op = e.target.value; setForm({ ...form, conditions: next }); }} className="col-span-2 border rounded px-2 py-1 text-xs">
                      <option value="AND">AND</option><option value="OR">OR</option>
                    </select>
                    <select value={cond.left_operand} onChange={(e) => { const next = [...form.conditions]; next[idx].left_operand = e.target.value; setForm({ ...form, conditions: next }); }} className="col-span-4 border rounded px-2 py-1 text-xs">
                      <option value="employee.pf_applicable">employee.pf_applicable</option>
                      <option value="employee.esi_applicable">employee.esi_applicable</option>
                      <option value="employee.pt_applicable">employee.pt_applicable</option>
                      <option value="employee.tds_applicable">employee.tds_applicable</option>
                      <option value="employee.department">employee.department</option>
                      <option value="attendance.unpaid_leave_days">attendance.unpaid_leave_days</option>
                      <option value="attendance.overtime_hours">attendance.overtime_hours</option>
                    </select>
                    <select value={cond.operator} onChange={(e) => { const next = [...form.conditions]; next[idx].operator = e.target.value; setForm({ ...form, conditions: next }); }} className="col-span-2 border rounded px-2 py-1 text-xs">
                      <option value="eq">=</option><option value="neq">!=</option>
                      <option value="gt">&gt;</option><option value="lt">&lt;</option>
                      <option value="gte">&gt;=</option><option value="lte">&lt;=</option>
                      <option value="contains">contains</option>
                    </select>
                    <input value={cond.right_value} onChange={(e) => { const next = [...form.conditions]; next[idx].right_value = e.target.value; setForm({ ...form, conditions: next }); }} className="col-span-3 border rounded px-2 py-1 text-xs" />
                    <button type="button" onClick={() => setForm({ ...form, conditions: form.conditions.filter((_, i) => i !== idx) })} className="col-span-1 text-rose-600 text-xs font-bold cursor-pointer">×</button>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-4 items-center">
                <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={form.is_prorated} onChange={(e) => setForm({ ...form, is_prorated: e.target.checked })} /> Prorate by Attendance</label>
                <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> Active</label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="o_btn_secondary">Cancel</button>
                <button type="submit" className="o_btn_primary">Save Salary Rule</button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
