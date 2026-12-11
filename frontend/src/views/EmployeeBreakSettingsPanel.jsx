import React, { useState } from 'react';
import {
  Check, Clock, Edit3, Lock, Plus, ShieldCheck, Timer, Trash2, Users, X,
} from 'lucide-react';
import { api } from '../api';

export default function EmployeeBreakSettingsPanel({ user, data, refresh, notify, embedded = false }) {
  const isManager = user?.role_key === 'manager';
  const breakSettings = data?.break_settings || {};
  const breakTypes = breakSettings.break_types || [];
  const empOverrides = breakSettings.employee_overrides || {};
  const employees = data?.employees || [];

  const [modalOpen, setModalOpen] = useState(false);
  const [editingBreak, setEditingBreak] = useState(null);
  const [form, setForm] = useState({ name: '', code: '', duration_minutes: 30, description: '', is_active: true });
  const [saving, setSaving] = useState(false);

  const [overrideEmp, setOverrideEmp] = useState(null);
  const [overrideDraft, setOverrideDraft] = useState({});
  const [savingOverride, setSavingOverride] = useState(false);

  const openCreateModal = () => {
    if (!isManager) return;
    setEditingBreak(null);
    setForm({ name: '', code: '', duration_minutes: 30, description: '', is_active: true });
    setModalOpen(true);
  };

  const openEditModal = (brk) => {
    if (!isManager) return;
    setEditingBreak(brk);
    setForm({
      name: brk.name || '',
      code: brk.code || '',
      duration_minutes: Number(brk.duration_minutes || 15),
      description: brk.description || '',
      is_active: brk.is_active !== false,
    });
    setModalOpen(true);
  };

  const handleSaveBreak = async (e) => {
    e.preventDefault();
    if (!isManager) return;
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        code: form.code.trim(),
        duration_minutes: Number(form.duration_minutes || 15),
        description: form.description.trim(),
        is_active: Boolean(form.is_active),
      };
      if (editingBreak) {
        await api.updateBreakOption(editingBreak.id, payload);
        notify(`Updated break option "${payload.name}" (${payload.duration_minutes} min)`);
      } else {
        await api.createBreakOption(payload);
        notify(`Created break option "${payload.name}" (${payload.duration_minutes} min)`);
      }
      setModalOpen(false);
      await refresh();
    } catch (err) {
      notify(err.message || 'Could not save break setting');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteBreak = async (brk) => {
    if (!isManager) return;
    try {
      await api.deleteBreakOption(brk.id);
      notify(`Deleted break option "${brk.name}"`);
      await refresh();
    } catch (err) {
      notify(err.message || 'Cannot delete break option');
    }
  };

  const openOverrideEditor = (emp) => {
    if (!isManager) return;
    const current = empOverrides[String(emp.id)] || {};
    const draft = {};
    breakTypes.forEach((b) => {
      draft[b.code] = current[b.code] ?? '';
    });
    setOverrideEmp(emp);
    setOverrideDraft(draft);
  };

  const handleSaveOverrides = async (e) => {
    e.preventDefault();
    if (!isManager || !overrideEmp) return;
    setSavingOverride(true);
    try {
      await api.updateEmployeeBreakOverrides(overrideEmp.id, overrideDraft);
      notify(`Saved custom break durations for ${overrideEmp.name}`);
      setOverrideEmp(null);
      await refresh();
    } catch (err) {
      notify(err.message || 'Could not update employee break overrides');
    } finally {
      setSavingOverride(false);
    }
  };

  return (
    <div className={embedded ? 'w-full space-y-5 pt-2' : 'p-5 lg:p-7 max-w-6xl mx-auto w-full space-y-6'}>
      {/* Header & Access Banner */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-blue-600" />
            <h2 className="text-lg font-bold text-slate-900">Break Checkout Time Settings</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Configure Break Check-Out options (Lunch Break, Short Break, Other Break) and countdown durations shown in the Attendance systray for all users. Create &amp; edit access restricted to Manager.
          </p>
        </div>

        {isManager && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" /> Create Break Option
          </button>
        )}
      </div>

      {/* Role Access Indicator */}
      {isManager ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 flex items-center gap-3 text-xs text-emerald-900">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          <div>
            <strong>Manager Access Active:</strong> You can create, edit, activate/deactivate break options and customize per-employee break times.
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 flex items-center gap-3 text-xs text-amber-900">
          <Lock className="w-4 h-4 text-amber-600 shrink-0" />
          <div>
            <strong>View Only ({user?.role || 'Restricted'}):</strong> Create and edit access to Employee Break Settings is strictly restricted to the <strong>Manager</strong> role.
          </div>
        </div>
      )}

      {/* Break Options Master Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div className="font-semibold text-sm text-slate-800 flex items-center gap-2">
            <Timer className="w-4 h-4 text-blue-600" /> Configured Break Check-Out Options ({breakTypes.length})
          </div>
          <span className="text-[11px] text-slate-500">Countdown timer automatically loads using configured minutes on checkout</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/70 border-b border-slate-200 text-slate-500 uppercase text-[11px]">
              <tr>
                <th className="p-3.5">Break Option</th>
                <th className="p-3.5">Code</th>
                <th className="p-3.5">Allowed Time</th>
                <th className="p-3.5">Description</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {breakTypes.map((brk) => (
                <tr key={brk.id} className="hover:bg-slate-50/60">
                  <td className="p-3.5 font-semibold text-slate-900">{brk.name}</td>
                  <td className="p-3.5 font-mono text-blue-700 font-semibold">{brk.code}</td>
                  <td className="p-3.5">
                    <span className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-700 font-mono font-bold">
                      {brk.duration_minutes} mins
                    </span>
                  </td>
                  <td className="p-3.5 text-slate-600">{brk.description || '—'}</td>
                  <td className="p-3.5">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      brk.is_active !== false ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                    }`}>
                      {brk.is_active !== false ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="p-3.5 text-right">
                    {isManager ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(brk)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 bg-white hover:border-blue-400 text-slate-700 hover:text-blue-600 font-medium cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteBreak(brk)}
                          className="p-1.5 rounded border border-slate-200 bg-white hover:border-rose-300 text-slate-500 hover:text-rose-600 cursor-pointer"
                          title="Delete Break Option"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                        <Lock className="w-3 h-3" /> Manager Only
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Per-Employee Break Time Overrides Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div className="font-semibold text-sm text-slate-800 flex items-center gap-2">
            <Users className="w-4 h-4 text-blue-600" /> Employee Break Allowance Schedules
          </div>
          <span className="text-[11px] text-slate-500">Defaults apply unless overridden per employee</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/70 border-b border-slate-200 text-slate-500 uppercase text-[11px]">
              <tr>
                <th className="p-3.5">Employee</th>
                <th className="p-3.5">Department</th>
                <th className="p-3.5">Current Status</th>
                {breakTypes.filter((b) => b.is_active !== false).map((b) => (
                  <th key={b.code} className="p-3.5">{b.name}</th>
                ))}
                <th className="p-3.5 text-right">Configure</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {employees.map((emp) => {
                const ov = empOverrides[String(emp.id)] || {};
                const st = emp.attendance_state;
                return (
                  <tr key={emp.id} className="hover:bg-slate-50/60">
                    <td className="p-3.5 font-semibold text-slate-900">
                      {emp.name} <span className="text-slate-400 font-normal">({emp.employee_code})</span>
                    </td>
                    <td className="p-3.5 text-slate-600">{emp.department_name || '—'}</td>
                    <td className="p-3.5">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        st === 'on_break'
                          ? 'bg-amber-100 text-amber-800'
                          : st === 'present'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-600'
                      }`}>
                        {st === 'on_break' ? `On ${emp.active_break_name || 'Break'}` : st === 'present' ? 'Checked In' : 'Checked Out'}
                      </span>
                    </td>
                    {breakTypes.filter((b) => b.is_active !== false).map((b) => {
                      const customVal = ov[b.code];
                      return (
                        <td key={b.code} className="p-3.5 font-mono">
                          {customVal ? (
                            <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 font-bold">
                              {customVal}m (Custom)
                            </span>
                          ) : (
                            <span className="text-slate-600">{b.duration_minutes}m</span>
                          )}
                        </td>
                      );
                    })}
                    <td className="p-3.5 text-right">
                      {isManager ? (
                        <button
                          type="button"
                          onClick={() => openOverrideEditor(emp)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 bg-white hover:border-blue-400 text-slate-700 hover:text-blue-600 font-medium cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> Edit Times
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400 inline-flex items-center gap-1">
                          <Lock className="w-3 h-3" /> Read-only
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Break Option Modal (Manager Only) */}
      {modalOpen && isManager && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveBreak} className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900">
                {editingBreak ? `Edit Break Option: ${editingBreak.name}` : 'Create Break Option'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Break Name *</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g., Lunch Break, Prayer Break, Other Break"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Allowed Minutes *</label>
                  <input
                    required
                    type="number"
                    min="1"
                    max="480"
                    value={form.duration_minutes}
                    onChange={(e) => setForm({ ...form, duration_minutes: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Code</label>
                  <input
                    disabled={Boolean(editingBreak)}
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                    placeholder="Auto-generated"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono bg-slate-50 disabled:text-slate-500"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Description</label>
                <input
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Shown in Attendance Systray Break Check Out list"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <label className="flex items-center gap-2 font-medium text-slate-700 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.is_active)}
                  onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                />
                <span>Active &amp; visible in Attendance Systray</span>
              </label>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="o_btn_secondary px-4 py-1.5 text-xs cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="inline-flex items-center gap-1 px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer">
                <Check className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Break Setting'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Per-Employee Override Modal (Manager Only) */}
      {overrideEmp && isManager && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveOverrides} className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900">
                Break Time Override — {overrideEmp.name}
              </h3>
              <button type="button" onClick={() => setOverrideEmp(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <p className="text-slate-500">Leave a field blank to inherit the default Employee Settings duration.</p>
              {breakTypes.map((b) => (
                <div key={b.code} className="grid grid-cols-2 items-center gap-3">
                  <div>
                    <div className="font-semibold text-slate-800">{b.name}</div>
                    <div className="text-[11px] text-slate-400">Default: {b.duration_minutes} mins</div>
                  </div>
                  <input
                    type="number"
                    min="1"
                    max="480"
                    value={overrideDraft[b.code] ?? ''}
                    onChange={(e) => setOverrideDraft({ ...overrideDraft, [b.code]: e.target.value })}
                    placeholder={`${b.duration_minutes} (default)`}
                    className="px-3 py-1.5 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              ))}
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button type="button" onClick={() => setOverrideEmp(null)} className="o_btn_secondary px-4 py-1.5 text-xs cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={savingOverride} className="inline-flex items-center gap-1 px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer">
                <Check className="w-3.5 h-3.5" /> {savingOverride ? 'Saving...' : 'Save Overrides'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
