import React, { useState } from 'react';
import { Plus, Search, Edit2, Archive, Trash2, X } from 'lucide-react';
import { api } from '../../api';

const EMPTY_COMP = {
  name: '', code: '', category: 'earning', component_type: 'fixed',
  calculation_method: 'fixed', taxability: 'taxable',
  is_pf_wage: false, is_esi_wage: true, is_active: true, sequence: 10, description: '',
};

export default function SalaryComponentsTab({ components = [], reloadAll, notify, canEdit }) {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_COMP);
  const pageSize = 8;

  const filtered = components.filter((c) => {
    if (catFilter !== 'ALL' && c.category !== catFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q);
    }
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const openNew = () => {
    setEditingId(null);
    setForm(EMPTY_COMP);
    setModalOpen(true);
  };

  const openEdit = (c) => {
    setEditingId(c.id);
    setForm({ ...EMPTY_COMP, ...c });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      if (editingId) {
        await api.updateSalaryComponent(editingId, form);
        notify(`Updated component ${form.code}`);
      } else {
        await api.createSalaryComponent(form);
        notify(`Created component ${form.code}`);
      }
      setModalOpen(false);
      reloadAll();
    } catch (err) {
      notify(err.message);
    }
  };

  return (
    <div className="space-y-4">
      <div className="o_form_sheet p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Search name or code..."
              className="pl-9 pr-3 py-1.5 border border-slate-300 rounded text-sm w-full"
            />
          </div>
          <select value={catFilter} onChange={(e) => { setCatFilter(e.target.value); setPage(1); }} className="border border-slate-300 rounded px-3 py-1.5 text-sm">
            <option value="ALL">All Categories</option>
            <option value="earning">Earnings</option>
            <option value="employee_deduction">Employee Deductions</option>
            <option value="employer_contribution">Employer Contributions</option>
          </select>
        </div>
        {canEdit && (
          <button onClick={openNew} className="o_btn_primary px-4 py-2 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
            <Plus className="w-4 h-4" /> Add Component
          </button>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
        <table className="w-full text-left text-xs sm:text-sm">
          <thead className="bg-slate-50 border-b text-slate-600 uppercase text-xs">
            <tr>
              <th className="p-3">Seq</th>
              <th className="p-3">Code</th>
              <th className="p-3">Component Name</th>
              <th className="p-3">Category</th>
              <th className="p-3">Type</th>
              <th className="p-3">Taxability</th>
              <th className="p-3">PF/ESI Base</th>
              <th className="p-3">Status</th>
              {canEdit && <th className="p-3 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y">
            {paged.map((c) => (
              <tr key={c.id} className="hover:bg-slate-50/70">
                <td className="p-3 font-mono text-slate-500">{c.sequence}</td>
                <td className="p-3 font-mono font-bold text-[var(--brand-magenta)]">{c.code}</td>
                <td className="p-3 font-semibold text-slate-900">{c.name}</td>
                <td className="p-3 capitalize">{c.category.replace('_', ' ')}</td>
                <td className="p-3 capitalize">{c.component_type.replace('_', ' ')}</td>
                <td className="p-3 capitalize">{c.taxability.replace('_', ' ')}</td>
                <td className="p-3 text-xs">
                  {c.is_pf_wage ? 'PF ' : ''}{c.is_esi_wage ? 'ESI' : (!c.is_pf_wage ? '—' : '')}
                </td>
                <td className="p-3">
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${c.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>
                    {c.is_active ? 'Active' : 'Archived'}
                  </span>
                </td>
                {canEdit && (
                  <td className="p-3 text-right whitespace-nowrap">
                    <div className="inline-flex gap-1.5">
                      <button onClick={() => openEdit(c)} className="p-1.5 border rounded hover:bg-slate-100 cursor-pointer" title="Edit"><Edit2 className="w-3.5 h-3.5" /></button>
                      <button
                        onClick={async () => { await api.deleteSalaryComponent(c.id, true); notify(`Archived ${c.code}`); reloadAll(); }}
                        className="p-1.5 border rounded hover:bg-amber-50 cursor-pointer" title="Archive"
                      >
                        <Archive className="w-3.5 h-3.5 text-amber-700" />
                      </button>
                      <button
                        onClick={async () => {
                          try { await api.deleteSalaryComponent(c.id, false); notify(`Deleted ${c.code}`); reloadAll(); }
                          catch (err) { notify(err.message); }
                        }}
                        className="p-1.5 border rounded hover:bg-rose-50 cursor-pointer" title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between text-xs text-slate-600">
        <span>Showing {paged.length} of {filtered.length} components</span>
        <div className="flex gap-1.5">
          <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="px-3 py-1 border rounded disabled:opacity-40 cursor-pointer">Prev</button>
          <span className="px-2 py-1 font-semibold">Page {page} / {totalPages}</span>
          <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="px-3 py-1 border rounded disabled:opacity-40 cursor-pointer">Next</button>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 bg-black/45 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleSave} className="bg-white rounded-lg shadow-xl w-full max-w-lg border overflow-hidden">
            <div className="px-5 py-3.5 bg-[#111111] text-white flex justify-between items-center font-bold text-sm">
              <span>{editingId ? 'Edit Salary Component' : 'Add Salary Component'}</span>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 grid grid-cols-2 gap-3.5 text-xs sm:text-sm">
              <div>
                <label className="font-semibold block mb-1">Component Name</label>
                <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full border rounded px-3 py-1.5" />
              </div>
              <div>
                <label className="font-semibold block mb-1">Code</label>
                <input required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="e.g. HRA" className="w-full border rounded px-3 py-1.5 font-mono" />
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
                <label className="font-semibold block mb-1">Type</label>
                <select value={form.component_type} onChange={(e) => setForm({ ...form, component_type: e.target.value })} className="w-full border rounded px-3 py-1.5">
                  <option value="fixed">Fixed</option>
                  <option value="variable">Variable</option>
                  <option value="statutory">Statutory</option>
                  <option value="reimbursement">Reimbursement</option>
                  <option value="employer_contribution">Employer Contribution</option>
                </select>
              </div>
              <div>
                <label className="font-semibold block mb-1">Taxability</label>
                <select value={form.taxability} onChange={(e) => setForm({ ...form, taxability: e.target.value })} className="w-full border rounded px-3 py-1.5">
                  <option value="taxable">Taxable</option>
                  <option value="exempt">Exempt</option>
                  <option value="partially_exempt">Partially Exempt</option>
                </select>
              </div>
              <div>
                <label className="font-semibold block mb-1">Sequence</label>
                <input type="number" value={form.sequence} onChange={(e) => setForm({ ...form, sequence: Number(e.target.value) })} className="w-full border rounded px-3 py-1.5" />
              </div>
              <div className="col-span-2 flex flex-wrap gap-4 pt-1">
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={form.is_pf_wage} onChange={(e) => setForm({ ...form, is_pf_wage: e.target.checked })} /> Include in PF Wage</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={form.is_esi_wage} onChange={(e) => setForm({ ...form, is_esi_wage: e.target.checked })} /> Include in ESI Wage</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> Active</label>
              </div>
              <div className="col-span-2">
                <label className="font-semibold block mb-1">Description</label>
                <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full border rounded px-3 py-1.5" />
              </div>
              <div className="col-span-2 flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="o_btn_secondary">Cancel</button>
                <button type="submit" className="o_btn_primary">Save Component</button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
