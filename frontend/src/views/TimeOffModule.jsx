import React, { useState } from 'react';
import { CalendarDays, Plus, Check, X as XIcon } from 'lucide-react';
import { api } from '../api';
import OdooChatter from '../components/OdooChatter';

const STATE_LABELS = {
  confirm: 'To Approve',
  validate1: 'Second Approval',
  validate: 'Approved',
  refuse: 'Refused',
  cancel: 'Cancelled',
};

export default function TimeOffModule({ data, refresh, notify, currentUser }) {
  const [subMenu, setSubMenu] = useState('requests'); // requests | allocations | types | holidays
  const [selected, setSelected] = useState(null);
  const [showNew, setShowNew] = useState(false);
  const [allocForm, setAllocForm] = useState({ employee_id: 1, leave_type_name: 'Privilege / Annual Leave', number_of_days: 10 });
  const [holForm, setHolForm] = useState({ name: '', country_code: 'IN', date: '2026-12-25', is_optional: false });
  const [form, setForm] = useState({
    employee_id: currentUser?.employee_id || 1,
    leave_type_name: 'Privilege / Annual Leave',
    date_from: '2026-12-20',
    date_to: '2026-12-21',
    number_of_days: 2,
    half_day: false,
    reason: '',
  });

  const handleCreate = async (e) => {
    e.preventDefault();
    await api.createLeave(form);
    setShowNew(false);
    notify('Time Off request submitted (State: To Approve)');
    refresh();
  };

  const handleAction = async (id, action) => {
    const updated = await api.actionLeave(id, action, `Actioned via Time Off (${action})`);
    setSelected(updated);
    notify(`Leave request moved to ${STATE_LABELS[action]}`);
    refresh();
  };

  return (
    <div className="flex-1 h-full min-h-0 flex flex-col overflow-hidden">
      {/* Sub-Menu Navigation (Pinned & Independently Scrollable) */}
      <div className="bg-[var(--bg)] border-b border-[var(--border)] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex flex-nowrap items-center gap-2 overflow-x-auto nx-scroll max-w-full pb-0.5">
          {[
            { id: 'requests', label: 'Leave Requests' },
            { id: 'allocations', label: 'Leave Allocations' },
            { id: 'types', label: 'Leave Types' },
            { id: 'holidays', label: 'Public Holidays' },
          ].map((m) => (
            <button
              key={m.id}
              onClick={() => setSubMenu(m.id)}
              className={`ax-tab min-h-[38px] px-3.5 py-1.5 text-[14px] whitespace-nowrap shrink-0 ${
                subMenu === m.id ? 'active' : ''
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <button onClick={() => setShowNew(true)} className="o_btn_primary whitespace-nowrap shrink-0">
          <Plus className="w-4 h-4" /> New Time Off
        </button>
      </div>

      {/* Main Scrollable Content */}
      <div className="flex-1 min-h-0 overflow-y-auto nx-scroll py-4 space-y-4">

      {subMenu === 'requests' && (
        <div className="w-full px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_236px] gap-4 items-start">
          <div className="min-w-0 space-y-4">
            <div className="ax-table-wrap">
              <table className="w-full text-left border-collapse text-[12.5px]">
                <thead>
                  <tr>
                    <th className="px-2 py-2.5 whitespace-nowrap">Employee</th>
                    <th className="px-2 py-2.5">Type</th>
                    <th className="px-2 py-2.5 whitespace-nowrap">Dates</th>
                    <th className="px-2 py-2.5 whitespace-nowrap">Days</th>
                    <th className="px-2 py-2.5 whitespace-nowrap">Status</th>
                    <th className="px-2 py-2.5 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.leaves || []).map((lv) => (
                    <tr key={lv.id} onClick={() => setSelected(lv)} className="hover:bg-[var(--bg-soft)] cursor-pointer">
                      <td className="px-2 py-2.5 font-semibold text-gray-900 leading-snug">{lv.employee_name} <span className="text-[11px] font-normal text-gray-500">({lv.country_code})</span></td>
                      <td className="px-2 py-2.5 text-gray-700 leading-snug">{lv.leave_type_name}</td>
                      <td className="px-2 py-2.5 font-mono text-[11px] leading-tight whitespace-nowrap">
                        <div>{lv.date_from}</div>
                        <div className="text-gray-500">→ {lv.date_to}</div>
                      </td>
                      <td className="px-2 py-2.5 font-semibold whitespace-nowrap">{lv.number_of_days}d {lv.half_day ? <span className="block text-[10.5px] font-normal text-gray-500">(Half)</span> : null}</td>
                      <td className="px-2 py-2.5 whitespace-nowrap">
                        <span className={`inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          lv.state === 'validate' ? 'bg-emerald-100 text-emerald-800' :
                          lv.state === 'refuse' ? 'bg-rose-100 text-rose-800' :
                          'bg-amber-100 text-amber-800'
                        }`}>
                          {STATE_LABELS[lv.state] || lv.state}
                        </span>
                      </td>
                      <td className="px-2 py-2.5" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1 whitespace-nowrap">
                          {lv.state === 'confirm' && (
                            <button
                              onClick={() => handleAction(lv.id, 'validate1')}
                              className="inline-flex items-center justify-center h-7 px-2 bg-[var(--brand-btn)] hover:bg-[var(--brand-btn-hover)] text-white rounded-[4px] text-[11px] font-semibold whitespace-nowrap shrink-0 transition cursor-pointer"
                            >
                              1st Approve
                            </button>
                          )}
                          {(lv.state === 'confirm' || lv.state === 'validate1') && (
                            <>
                              <button
                                onClick={() => handleAction(lv.id, 'validate')}
                                className="inline-flex items-center justify-center gap-1 h-7 px-2 bg-[var(--brand-btn)] hover:bg-[var(--brand-btn-hover)] text-white rounded-[4px] text-[11px] font-semibold whitespace-nowrap shrink-0 transition cursor-pointer"
                              >
                                <Check className="w-3 h-3" /> Validate
                              </button>
                              <button
                                onClick={() => handleAction(lv.id, 'refuse')}
                                className="inline-flex items-center justify-center h-7 px-2 bg-rose-600 hover:bg-rose-700 text-white rounded-[4px] text-[11px] font-semibold whitespace-nowrap shrink-0 transition cursor-pointer"
                              >
                                Refuse
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {selected && (
              <div className="o_form_sheet p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
                  <div>
                    <h3 className="font-bold text-lg text-gray-900">{selected.employee_name} — {selected.leave_type_name}</h3>
                    <p className="text-sm text-gray-500">{selected.date_from} to {selected.date_to} ({selected.number_of_days} days)</p>
                  </div>
                  <div className="flex">
                    {['confirm', 'validate1', 'validate'].map((st) => (
                      <span key={st} className={`o_statusbar_arrow ${selected.state === st ? 'active' : ''}`}>
                        {STATE_LABELS[st]}
                      </span>
                    ))}
                  </div>
                </div>
                <p className="text-sm text-gray-700"><strong>Reason:</strong> {selected.reason || '—'}</p>
                <OdooChatter modelName="hr.leave" resId={selected.id} />
              </div>
            )}
          </div>

          <div className="o_form_sheet p-4 h-fit min-w-0">
            <h3 className="font-semibold text-gray-900 text-[15px] mb-3.5 flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-[var(--brand-link)] shrink-0" /> Country Public Holidays
            </h3>
            <div className="space-y-2.5 text-[13px]">
              {(data?.holidays || []).map((h) => (
                <div key={h.id} className="flex items-start justify-between gap-2 border-b border-gray-100 pb-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-gray-800 leading-snug">{h.name}</div>
                    <div className="text-[11.5px] text-gray-500">{h.country_code} {h.is_optional ? '• Optional Holiday' : ''}</div>
                  </div>
                  <span className="font-mono text-[var(--brand-link)] font-semibold text-[11.5px] whitespace-nowrap shrink-0">{h.date}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {subMenu === 'allocations' && (
        <div className="w-full px-4 sm:px-6 space-y-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.createLeaveAllocation(allocForm);
              notify('Leave allocation granted');
              refresh();
            }}
            className="o_form_sheet p-5 flex flex-wrap gap-3 items-end text-sm"
          >
            <div>
              <label className="text-xs font-semibold block mb-1">Employee</label>
              <select value={allocForm.employee_id} onChange={(e) => setAllocForm({ ...allocForm, employee_id: Number(e.target.value) })} className="border border-gray-300 rounded px-3 py-2">
                {(data?.employees || []).map((e) => <option key={e.id} value={e.id}>{e.name} ({e.country_code})</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Leave Type</label>
              <select value={allocForm.leave_type_name} onChange={(e) => setAllocForm({ ...allocForm, leave_type_name: e.target.value })} className="border border-gray-300 rounded px-3 py-2">
                {(data?.leave_types || []).map((lt) => <option key={lt.id} value={lt.name}>{lt.name}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Days</label>
              <input type="number" value={allocForm.number_of_days} onChange={(e) => setAllocForm({ ...allocForm, number_of_days: Number(e.target.value) })} className="w-24 border border-gray-300 rounded px-3 py-2" />
            </div>
            <button type="submit" className="o_btn_primary px-4 py-2">Grant Allocation</button>
          </form>

          <div className="bg-white border border-[var(--border)] rounded-lg overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 border-b text-xs uppercase text-gray-600">
                <tr><th className="p-4">Employee</th><th className="p-4">Leave Type</th><th className="p-4">Allocated Days</th><th className="p-4">Status</th></tr>
              </thead>
              <tbody className="divide-y">
                {(data?.leave_allocations || []).map((a) => (
                  <tr key={a.id}>
                    <td className="p-4 font-bold">{a.employee_name}</td>
                    <td className="p-4">{a.leave_type_name}</td>
                    <td className="p-4 font-bold text-[var(--brand-magenta)]">{a.number_of_days} days</td>
                    <td className="p-4"><span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">Approved</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subMenu === 'types' && (
        <div className="w-full px-4 sm:px-6 grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {(data?.leave_types || []).map((lt) => (
            <div key={lt.id} className="o_form_sheet p-5 text-sm">
              <div className="flex justify-between items-center mb-2">
                <span className="font-bold text-gray-900">{lt.name}</span>
                <span className="text-xs font-bold px-2 py-0.5 rounded bg-[var(--bg-soft)] text-[var(--brand-magenta)]">{lt.country_code}</span>
              </div>
              <div className="text-xs text-gray-600 space-y-1">
                <div>Annual Entitlement: <strong>{lt.max_leaves} days</strong></div>
                <div>Carry Forward: {lt.carry_forward ? 'Yes' : 'No'} • Encashable: {lt.encashable ? 'Yes' : 'No'}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {subMenu === 'holidays' && (
        <div className="w-full px-4 sm:px-6 space-y-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.createHoliday(holForm);
              setHolForm({ ...holForm, name: '' });
              notify('Public holiday added');
              refresh();
            }}
            className="o_form_sheet p-5 flex flex-wrap gap-3 items-end text-sm"
          >
            <div className="flex-1 min-w-[200px]">
              <label className="text-xs font-semibold block mb-1">Holiday Name</label>
              <input required value={holForm.name} onChange={(e) => setHolForm({ ...holForm, name: e.target.value })} placeholder="e.g. Eid Al-Fitr" className="w-full border border-gray-300 rounded px-3 py-2" />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Country</label>
              <select value={holForm.country_code} onChange={(e) => setHolForm({ ...holForm, country_code: e.target.value })} className="border border-gray-300 rounded px-3 py-2">
                <option value="IN">India</option><option value="OM">Oman</option><option value="SA">Saudi Arabia</option><option value="AE">UAE</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Date</label>
              <input type="date" value={holForm.date} onChange={(e) => setHolForm({ ...holForm, date: e.target.value })} className="border border-gray-300 rounded px-3 py-2" />
            </div>
            <button type="submit" className="o_btn_primary px-4 py-2">Add Holiday</button>
          </form>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {(data?.holidays || []).map((h) => (
              <div key={h.id} className="o_form_sheet p-4 flex justify-between items-center text-sm">
                <div>
                  <div className="font-bold">{h.name}</div>
                  <div className="text-xs text-gray-500">{h.country_code} {h.is_optional ? '• Optional' : ''}</div>
                </div>
                <span className="font-mono font-bold text-[var(--brand-magenta)]">{h.date}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      </div>

      {/* New Leave Modal */}
      {showNew && (
        <div className="fixed inset-0 bg-[var(--overlay)] backdrop-blur-[2px] z-50 flex items-center justify-center p-4">
          <form onSubmit={handleCreate} className="bg-[var(--bg)] rounded-[var(--radius-card)] shadow-[var(--shadow-overlay)] w-full max-w-md border border-[var(--border)] overflow-hidden">
            <div className="px-6 py-4 border-b border-[var(--border)] flex items-center justify-between">
              <span className="font-extrabold text-[18px] text-[var(--ink)]">New Time Off Request</span>
              <button type="button" onClick={() => setShowNew(false)} aria-label="Close" className="text-[var(--text-muted)] hover:text-[var(--ink)] cursor-pointer"><XIcon className="w-5 h-5" /></button>
            </div>
            <div className="p-6 space-y-3.5 text-sm">
              <div>
                <label className="font-semibold block mb-1">Employee</label>
                <select value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: Number(e.target.value) })} className="w-full border border-gray-300 rounded px-3 py-2">
                  {(data?.employees || []).map((e) => (
                    <option key={e.id} value={e.id}>{e.name} ({e.country_code})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold block mb-1">Time Off Type</label>
                <select value={form.leave_type_name} onChange={(e) => setForm({ ...form, leave_type_name: e.target.value })} className="w-full border border-gray-300 rounded px-3 py-2">
                  {(data?.leave_types || []).map((lt) => (
                    <option key={lt.id} value={lt.name}>{lt.name} ({lt.country_code})</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">From</label>
                  <input type="date" value={form.date_from} onChange={(e) => setForm({ ...form, date_from: e.target.value })} className="w-full border border-gray-300 rounded px-3 py-2" />
                </div>
                <div>
                  <label className="font-semibold block mb-1">To</label>
                  <input type="date" value={form.date_to} onChange={(e) => setForm({ ...form, date_to: e.target.value })} className="w-full border border-gray-300 rounded px-3 py-2" />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input type="checkbox" checked={form.half_day} onChange={(e) => setForm({ ...form, half_day: e.target.checked })} />
                <span>Half Day</span>
              </div>
              <div>
                <label className="font-semibold block mb-1">Reason</label>
                <textarea required value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} className="w-full border border-gray-300 rounded px-3 py-2" rows={2} />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowNew(false)} className="o_btn_secondary px-4 py-2">Cancel</button>
                <button type="submit" className="o_btn_primary px-4 py-2">Submit</button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
