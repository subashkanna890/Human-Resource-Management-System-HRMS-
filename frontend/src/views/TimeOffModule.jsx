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
    <div className="space-y-5">
      {/* Sub-Menu Navigation */}
      <div className="bg-white border-b border-[#E2E8F0] px-6 lg:px-10 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'requests', label: 'Leave Requests' },
            { id: 'allocations', label: 'Leave Allocations' },
            { id: 'types', label: 'Leave Types' },
            { id: 'holidays', label: 'Public Holidays' },
          ].map((m) => (
            <button
              key={m.id}
              onClick={() => setSubMenu(m.id)}
              className={`px-3.5 py-1.5 rounded text-sm font-semibold transition ${
                subMenu === m.id ? 'bg-indigo-600/12 text-indigo-600' : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <button onClick={() => setShowNew(true)} className="o_btn_primary px-4 py-2 text-sm flex items-center gap-1.5">
          <Plus className="w-4 h-4" /> New Time Off
        </button>
      </div>

      {subMenu === 'requests' && (
        <div className="w-full max-w-[1600px] mx-auto px-6 lg:px-10 grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-5">
            <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead className="bg-gray-50 border-b border-gray-200 text-gray-600 uppercase text-xs">
                  <tr>
                    <th className="p-4">Employee</th>
                    <th className="p-4">Time Off Type</th>
                    <th className="p-4">Dates</th>
                    <th className="p-4">Days</th>
                    <th className="p-4">Status</th>
                    <th className="p-4">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {(data?.leaves || []).map((lv) => (
                    <tr key={lv.id} onClick={() => setSelected(lv)} className="hover:bg-indigo-600/5 cursor-pointer">
                      <td className="p-4 font-bold text-gray-900">{lv.employee_name} ({lv.country_code})</td>
                      <td className="p-4">{lv.leave_type_name}</td>
                      <td className="p-4 font-mono text-xs">{lv.date_from} → {lv.date_to}</td>
                      <td className="p-4 font-semibold">{lv.number_of_days}d {lv.half_day ? '(Half)' : ''}</td>
                      <td className="p-4">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                          lv.state === 'validate' ? 'bg-emerald-100 text-emerald-800' :
                          lv.state === 'refuse' ? 'bg-rose-100 text-rose-800' :
                          'bg-amber-100 text-amber-800'
                        }`}>
                          {STATE_LABELS[lv.state] || lv.state}
                        </span>
                      </td>
                      <td className="p-4 flex gap-1.5" onClick={(e) => e.stopPropagation()}>
                        {lv.state === 'confirm' && (
                          <button onClick={() => handleAction(lv.id, 'validate1')} className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded text-xs font-semibold">
                            1st Approve
                          </button>
                        )}
                        {(lv.state === 'confirm' || lv.state === 'validate1') && (
                          <>
                            <button onClick={() => handleAction(lv.id, 'validate')} className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded text-xs font-semibold flex items-center gap-1">
                              <Check className="w-3.5 h-3.5" /> Validate
                            </button>
                            <button onClick={() => handleAction(lv.id, 'refuse')} className="px-2.5 py-1 bg-rose-600 text-white rounded text-xs font-semibold">
                              Refuse
                            </button>
                          </>
                        )}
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

          <div className="o_form_sheet p-6 h-fit">
            <h3 className="font-bold text-gray-900 text-base mb-4 flex items-center gap-2">
              <CalendarDays className="w-5 h-5 text-indigo-600" /> Country Public Holidays
            </h3>
            <div className="space-y-3 text-sm">
              {(data?.holidays || []).map((h) => (
                <div key={h.id} className="flex items-center justify-between border-b border-gray-100 pb-2.5">
                  <div>
                    <div className="font-semibold text-gray-800">{h.name}</div>
                    <div className="text-xs text-gray-500">{h.country_code} {h.is_optional ? '• Optional Holiday' : ''}</div>
                  </div>
                  <span className="font-mono text-indigo-600 font-semibold text-xs">{h.date}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {subMenu === 'allocations' && (
        <div className="w-full max-w-[1600px] mx-auto px-6 lg:px-10 space-y-5">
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

          <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 border-b text-xs uppercase text-gray-600">
                <tr><th className="p-4">Employee</th><th className="p-4">Leave Type</th><th className="p-4">Allocated Days</th><th className="p-4">Status</th></tr>
              </thead>
              <tbody className="divide-y">
                {(data?.leave_allocations || []).map((a) => (
                  <tr key={a.id}>
                    <td className="p-4 font-bold">{a.employee_name}</td>
                    <td className="p-4">{a.leave_type_name}</td>
                    <td className="p-4 font-bold text-indigo-600">{a.number_of_days} days</td>
                    <td className="p-4"><span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">Approved</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subMenu === 'types' && (
        <div className="w-full max-w-[1600px] mx-auto px-6 lg:px-10 grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {(data?.leave_types || []).map((lt) => (
            <div key={lt.id} className="o_form_sheet p-5 text-sm">
              <div className="flex justify-between items-center mb-2">
                <span className="font-bold text-gray-900">{lt.name}</span>
                <span className="text-xs font-bold px-2 py-0.5 rounded bg-indigo-600/10 text-indigo-600">{lt.country_code}</span>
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
        <div className="w-full max-w-[1600px] mx-auto px-6 lg:px-10 space-y-5">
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
                <span className="font-mono font-bold text-indigo-600">{h.date}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* New Leave Modal */}
      {showNew && (
        <div className="fixed inset-0 bg-black/45 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleCreate} className="bg-white rounded-lg shadow-xl w-full max-w-md border border-gray-200 overflow-hidden">
            <div className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-6 py-4 flex items-center justify-between">
              <span className="font-semibold text-base">New Time Off Request</span>
              <button type="button" onClick={() => setShowNew(false)}><XIcon className="w-5 h-5" /></button>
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
