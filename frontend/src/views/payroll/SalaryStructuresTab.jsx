import React, { useState } from 'react';
import { Plus, Copy, Edit2, X, Layers } from 'lucide-react';
import { api } from '../../api';

export default function SalaryStructuresTab({ structures = [], components = [], rules = [], reloadAll, notify, canEdit }) {
  const [selected, setSelected] = useState(structures[0] || null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    name: '', code: '', country_code: 'IN', state_name: 'Karnataka',
    pay_frequency: 'monthly', structure_basis: 'gross', effective_from: '2026-04-01',
    description: '', status: 'active', lines: [],
  });

  const activeStruct = structures.find((s) => s.id === selected?.id) || structures[0] || null;

  const openNew = () => {
    setEditingId(null);
    setForm({
      name: '', code: '', country_code: 'IN', state_name: 'Karnataka',
      pay_frequency: 'monthly', structure_basis: 'gross', effective_from: '2026-04-01',
      description: '', status: 'active',
      lines: rules.slice(0, 4).map((r) => ({
        component_id: r.component_id, rule_id: r.id, sequence: r.sequence,
        calculation_basis: r.calc_method, percentage: r.percentage, fixed_amount: r.fixed_amount,
        condition_summary: 'Active', effective_date: '2026-04-01',
      })),
    });
    setModalOpen(true);
  };

  const openEdit = (st) => {
    setEditingId(st.id);
    setForm({
      ...st,
      lines: (st.lines || []).map((l) => ({
        component_id: l.component_id, rule_id: l.rule_id, sequence: l.sequence,
        calculation_basis: l.calculation_basis, percentage: l.percentage, fixed_amount: l.fixed_amount,
        condition_summary: l.condition_summary, effective_date: l.effective_date,
      })),
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      if (editingId) {
        await api.updateSalaryStructure(editingId, form);
        notify(`Updated structure ${form.code}`);
      } else {
        await api.createSalaryStructure(form);
        notify(`Created structure ${form.code}`);
      }
      setModalOpen(false);
      reloadAll();
    } catch (err) {
      notify(err.message);
    }
  };

  return (
    <div className="grid lg:grid-cols-12 gap-5">
      <div className="lg:col-span-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-sm text-slate-800 flex items-center gap-2"><Layers className="w-4 h-4 text-[#2C5A82]" /> Salary Structures</h3>
          {canEdit && (
            <button onClick={openNew} className="o_btn_primary px-3 py-1.5 text-xs flex items-center gap-1 cursor-pointer">
              <Plus className="w-3.5 h-3.5" /> New Structure
            </button>
          )}
        </div>
        {structures.map((st) => (
          <div
            key={st.id}
            onClick={() => setSelected(st)}
            className={`o_form_sheet p-4 cursor-pointer transition space-y-1.5 ${activeStruct?.id === st.id ? 'border-[#1B3A57] ring-1 ring-[#1B3A57]' : ''}`}
          >
            <div className="flex justify-between items-center gap-2">
              <span className="font-bold text-sm text-slate-900">{st.name}</span>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold uppercase bg-emerald-100 text-emerald-800">{st.status}</span>
            </div>
            <div className="text-xs text-slate-600 font-mono">{st.code} • {st.pay_frequency} • Basis: {st.structure_basis.toUpperCase()} • {st.state_name}</div>
            <div className="text-xs text-slate-500">{st.lines?.length || 0} components configured</div>
          </div>
        ))}
      </div>

      <div className="lg:col-span-7 o_form_sheet p-5 space-y-4 h-fit">
        {activeStruct ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
              <div>
                <div className="font-mono text-xs text-[#2C5A82] font-bold">{activeStruct.code} • {activeStruct.country_code} / {activeStruct.state_name}</div>
                <h3 className="font-bold text-lg text-slate-900">{activeStruct.name}</h3>
                <p className="text-xs text-slate-500 mt-0.5">{activeStruct.description}</p>
              </div>
              {canEdit && (
                <div className="flex gap-2">
                  <button onClick={() => openEdit(activeStruct)} className="o_btn_secondary px-3 py-1.5 text-xs flex items-center gap-1 cursor-pointer">
                    <Edit2 className="w-3.5 h-3.5" /> Edit
                  </button>
                  <button
                    onClick={async () => {
                      await api.duplicateSalaryStructure(activeStruct.id);
                      notify('Copied salary structure');
                      reloadAll();
                    }}
                    className="o_btn_secondary px-3 py-1.5 text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy
                  </button>
                </div>
              )}
            </div>

            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b text-slate-600 uppercase">
                <tr>
                  <th className="p-2.5">Seq</th>
                  <th className="p-2.5">Component</th>
                  <th className="p-2.5">Rule</th>
                  <th className="p-2.5">Basis</th>
                  <th className="p-2.5">Value</th>
                  <th className="p-2.5">Condition</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(activeStruct.lines || []).map((ln) => (
                  <tr key={ln.id}>
                    <td className="p-2.5 font-mono">{ln.sequence}</td>
                    <td className="p-2.5 font-semibold">{ln.component_name} <span className="font-mono text-slate-400">({ln.component_code})</span></td>
                    <td className="p-2.5">{ln.rule_name || '—'}</td>
                    <td className="p-2.5 capitalize">{ln.calculation_basis}</td>
                    <td className="p-2.5 font-mono">{ln.percentage > 0 ? `${ln.percentage}%` : ln.fixed_amount > 0 ? `₹${ln.fixed_amount}` : 'Dynamic'}</td>
                    <td className="p-2.5 text-slate-500">{ln.condition_summary || 'Always'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : (
          <p className="text-sm text-slate-500">Select a salary structure to inspect its rules and lines.</p>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 bg-black/45 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleSave} className="bg-white rounded-lg shadow-xl w-full max-w-2xl border overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-5 py-3.5 bg-[#12283D] text-white flex justify-between items-center font-bold text-sm">
              <span>{editingId ? 'Edit Salary Structure' : 'Create Salary Structure'}</span>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4 text-xs sm:text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Structure Name</label>
                  <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full border rounded px-3 py-1.5" />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Code</label>
                  <input required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} className="w-full border rounded px-3 py-1.5 font-mono" />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Pay Frequency</label>
                  <select value={form.pay_frequency} onChange={(e) => setForm({ ...form, pay_frequency: e.target.value })} className="w-full border rounded px-3 py-1.5">
                    <option value="monthly">Monthly Salary</option>
                    <option value="daily">Daily Wage</option>
                    <option value="hourly">Hourly Wage</option>
                    <option value="annual">Annual CTC</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">Calculation Basis</label>
                  <select value={form.structure_basis} onChange={(e) => setForm({ ...form, structure_basis: e.target.value })} className="w-full border rounded px-3 py-1.5">
                    <option value="gross">Gross-Salary Based</option>
                    <option value="ctc">CTC-Based</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">State</label>
                  <input value={form.state_name} onChange={(e) => setForm({ ...form, state_name: e.target.value })} className="w-full border rounded px-3 py-1.5" />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Status</label>
                  <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="w-full border rounded px-3 py-1.5">
                    <option value="active">Active</option>
                    <option value="draft">Draft</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-xs uppercase text-slate-600">Structure Rules / Lines</span>
                  <button
                    type="button"
                    onClick={() => setForm({
                      ...form,
                      lines: [...form.lines, { component_id: components[0]?.id || 1, rule_id: rules[0]?.id || null, sequence: (form.lines.length + 1) * 10, calculation_basis: 'rule', percentage: 0, fixed_amount: 0, condition_summary: '', effective_date: '2026-04-01' }],
                    })}
                    className="text-xs font-bold text-[#2C5A82] cursor-pointer"
                  >
                    + Add Line
                  </button>
                </div>
                {form.lines.map((ln, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-slate-50 p-2 rounded border">
                    <select
                      value={ln.rule_id || ''}
                      onChange={(e) => {
                        const rid = Number(e.target.value);
                        const r = rules.find((x) => x.id === rid);
                        const next = [...form.lines];
                        next[idx] = { ...ln, rule_id: rid || null, component_id: r?.component_id || ln.component_id, sequence: r?.sequence || ln.sequence, calculation_basis: r?.calc_method || 'rule', percentage: r?.percentage || 0, fixed_amount: r?.fixed_amount || 0 };
                        setForm({ ...form, lines: next });
                      }}
                      className="col-span-7 border rounded px-2 py-1 text-xs"
                    >
                      <option value="">Select Rule...</option>
                      {rules.map((r) => <option key={r.id} value={r.id}>{r.code} — {r.name}</option>)}
                    </select>
                    <input
                      type="number"
                      value={ln.sequence}
                      onChange={(e) => {
                        const next = [...form.lines];
                        next[idx] = { ...ln, sequence: Number(e.target.value) };
                        setForm({ ...form, lines: next });
                      }}
                      className="col-span-3 border rounded px-2 py-1 text-xs"
                      placeholder="Seq"
                    />
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, lines: form.lines.filter((_, i) => i !== idx) })}
                      className="col-span-2 text-rose-600 text-xs font-semibold cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="o_btn_secondary">Cancel</button>
                <button type="submit" className="o_btn_primary">Save Structure</button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
