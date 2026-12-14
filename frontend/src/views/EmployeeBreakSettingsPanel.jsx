import React, { useState } from 'react';
import {
  Check, Clock, Edit3, Lock, Plus, ShieldCheck, Timer, Trash2, X,
} from 'lucide-react';
import { api } from '../api';

export default function EmployeeBreakSettingsPanel({ user, data, refresh, notify, embedded = false }) {
  const isManager = user?.role_key === 'manager';
  const breakSettings = data?.break_settings || {};
  const breakTypes = breakSettings.break_types || [];

  const [modalOpen, setModalOpen] = useState(false);
  const [editingBreak, setEditingBreak] = useState(null);
  const [form, setForm] = useState({ name: '', code: '', duration_minutes: 30, description: '', is_active: true });
  const [saving, setSaving] = useState(false);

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

  return (
    <div className={embedded ? 'w-full space-y-5 pt-2' : 'p-5 lg:p-7 max-w-6xl mx-auto w-full space-y-6'}>
      {/* Header & Access Banner */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-[var(--brand-magenta)]" />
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
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#D4147A] hover:bg-[#B51067] text-white text-xs font-semibold cursor-pointer shadow-xs"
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
            <strong>Manager Access Active:</strong> You can create, edit, and activate/deactivate break options and countdown durations.
          </div>
        </div>
      ) : (
        <div className="rounded-[var(--radius-card)] border border-[var(--warning-border)] bg-[var(--warning-soft)] px-4 py-3 flex items-center gap-3 text-xs text-[var(--warning-text)]">
          <Lock className="w-4 h-4 shrink-0" />
          <div>
            <strong>View Only ({user?.role || 'Restricted'}):</strong> Create and edit access to Employee Break Settings is strictly restricted to the <strong>Manager</strong> role.
          </div>
        </div>
      )}

      {/* Break Options Master Table */}
      <div className="ax-table-wrap overflow-hidden">
        <div className="px-4 py-3.5 bg-[var(--bg-soft)] border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
          <div className="font-extrabold text-[14px] text-[var(--ink)] flex items-center gap-2">
            <Timer className="w-4 h-4 text-[var(--brand-magenta)]" strokeWidth={1.75} /> Configured Break Check-Out Options ({breakTypes.length})
          </div>
          <span className="text-[12px] font-semibold text-[var(--text-muted)]">Countdown timer automatically loads using configured minutes on checkout</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr>
                <th className="p-3.5">Break Option</th>
                <th className="p-3.5">Code</th>
                <th className="p-3.5">Allowed Time</th>
                <th className="p-3.5">Description</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {breakTypes.map((brk) => (
                <tr key={brk.id}>
                  <td className="p-3.5 font-extrabold text-[var(--ink)]">{brk.name}</td>
                  <td className="p-3.5 font-mono text-[var(--brand-magenta)] font-bold">{brk.code}</td>
                  <td className="p-3.5">
                    <span className="px-2.5 py-0.5 rounded-[var(--radius-pill)] bg-[var(--bg-soft)] border border-[var(--border)] text-[var(--brand-magenta)] font-mono font-bold">
                      {brk.duration_minutes} mins
                    </span>
                  </td>
                  <td className="p-3.5 text-[var(--text-muted)]">{brk.description || '—'}</td>
                  <td className="p-3.5">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[var(--radius-pill)] text-[11px] font-bold border ${
                      brk.is_active !== false ? 'bg-[var(--success-soft)] text-[var(--success-text)] border-[var(--success-border)]' : 'bg-[var(--bg-subtle)] text-[var(--text-muted)] border-[var(--border)]'
                    }`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${brk.is_active !== false ? 'bg-[var(--success)]' : 'bg-[var(--text-muted)]'}`} />
                      {brk.is_active !== false ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="p-3.5 text-right">
                    {isManager ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(brk)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 bg-white hover:border-[var(--brand-magenta)] text-slate-700 hover:text-[var(--brand-magenta)] font-medium cursor-pointer"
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
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[var(--brand-magenta)]"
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
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono focus:outline-none focus:border-[var(--brand-magenta)]"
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
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[var(--brand-magenta)]"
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
              <button type="submit" disabled={saving} className="inline-flex items-center gap-1 px-4 py-1.5 rounded-lg bg-[#D4147A] hover:bg-[#B51067] text-white text-xs font-semibold cursor-pointer">
                <Check className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Break Setting'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
