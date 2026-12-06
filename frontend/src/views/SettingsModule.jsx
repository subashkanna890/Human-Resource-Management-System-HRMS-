import React, { useState, useEffect } from 'react';
import { Settings, Users, Shield, Globe, Check, Building2 } from 'lucide-react';
import { api } from '../api';

export default function SettingsModule({ data, refresh, notify }) {
  const [section, setSection] = useState('attendances'); // attendances | users | portal | access
  const [cfg, setCfg] = useState(data?.settings || {});
  const [inviteEmail, setInviteEmail] = useState('');
  const [selectedUser, setSelectedUser] = useState(null);

  useEffect(() => {
    if (data?.settings) setCfg(data.settings);
  }, [data?.settings]);

  const handleSaveSettings = async () => {
    await api.updateSettings(cfg);
    notify('Settings saved');
    refresh();
  };

  const handleInvite = async (e) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    await api.createUser({
      name: inviteEmail.split('@')[0].replace('.', ' ').toUpperCase(),
      email: inviteEmail.trim(),
      role: 'User',
    });
    setInviteEmail('');
    notify('User invited');
    refresh();
  };

  const users = data?.users || [];

  return (
    <div className="min-h-[calc(100vh-56px)] flex bg-[#F9FAFB]">
      {/* Left Sidebar (Clean White Light Theme) */}
      <aside className="w-60 bg-white border-r border-slate-200 text-slate-700 shrink-0 py-4 px-3 space-y-1 text-sm">
        {[
          { id: 'attendances', label: 'Attendance & General', icon: Settings },
          { id: 'users', label: 'Users & Companies', icon: Users },
          { id: 'portal', label: 'Portal Access Management', icon: Globe },
          { id: 'access', label: 'Access Rights Matrix', icon: Shield },
        ].map((item) => (
          <button
            key={item.id}
            onClick={() => {
              setSection(item.id);
              setSelectedUser(null);
            }}
            className={`w-full text-left px-3.5 py-2.5 rounded-lg flex items-center gap-3 transition ${
              section === item.id ? 'bg-indigo-50 text-indigo-700 font-semibold' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <item.icon className="w-4 h-4 shrink-0" /> {item.label}
          </button>
        ))}
      </aside>

      {/* Main Content */}
      <div className="flex-1 p-6 lg:p-8 space-y-6">
        {section === 'attendances' && (
          <div className="space-y-5 max-w-5xl">
            <div className="flex items-center justify-between border-b pb-4">
              <div>
                <h2 className="text-xl font-bold text-gray-900">Settings — Attendances &amp; System</h2>
                <p className="text-xs text-gray-500">Configure Backend Check-In/Out Systray, GPS Tracking, Break Management &amp; Single Check-In.</p>
              </div>
              <div className="flex gap-2">
                <button onClick={handleSaveSettings} className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-5 py-2 rounded text-xs font-semibold uppercase">Save</button>
                <button onClick={() => setCfg(data?.settings || {})} className="o_btn_secondary px-4 py-2 text-xs uppercase font-semibold">Discard</button>
              </div>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded divide-y">
              {[
                { key: 'attendances_from_backend', title: 'Attendances from Backend', desc: 'Show the red/green Attendance icon in the top navbar for direct Check-In and Check-Out.' },
                { key: 'device_location_tracking', title: 'Device & Location Tracking', desc: 'Log IP address, browser details, and GPS coordinates on check-in and check-out.' },
                { key: 'take_pictures_on_checkin', title: 'Take Pictures on Check-In', desc: 'Capture a webcam photo on check-in (gracefully falls back if camera unavailable).' },
                { key: 'break_management', title: 'Break Management on Checkout', desc: 'Allow employees to record break duration when checking out.' },
                { key: 'self_attendance_edit', title: 'Self Attendance Edit', desc: 'Allow employees to edit their unvalidated Check-In / Check-Out times in the widget.' },
                { key: 'single_check_in', title: 'Single Check-In Attendance System', desc: 'Prevent manual check-out from the widget once checked in.' },
                { key: 'must_validate_attendances', title: 'Validate Attendances', desc: 'Lock validated attendances so employees can no longer modify them.' },
              ].map((opt) => (
                <label key={opt.key} className="p-4 flex items-start gap-4 cursor-pointer hover:bg-gray-50">
                  <input
                    type="checkbox"
                    checked={Boolean(cfg[opt.key])}
                    onChange={(e) => setCfg({ ...cfg, [opt.key]: e.target.checked })}
                    className="mt-1 w-4 h-4 accent-indigo-600"
                  />
                  <div>
                    <div className="font-bold text-sm text-gray-900">{opt.title}</div>
                    <div className="text-xs text-gray-500 mt-0.5">{opt.desc}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>
        )}

        {section === 'users' && (
          <div className="space-y-5 max-w-5xl">
            <div className="bg-white border border-[#E2E8F0] rounded p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="font-bold text-base text-gray-900">Invite New Users</h3>
                <p className="text-xs text-gray-500">{users.length} Active Users across multi-country companies</p>
              </div>
              <form onSubmit={handleInvite} className="flex gap-2">
                <input required type="email" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} placeholder="Enter e-mail address" className="border-b border-gray-300 px-3 py-1.5 text-sm w-64 focus:outline-none focus:border-indigo-600" />
                <button type="submit" className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-4 py-1.5 rounded text-xs font-semibold uppercase">Invite</button>
              </form>
            </div>

            {selectedUser ? (
              <div className="o_form_sheet p-6 space-y-5">
                <div className="flex justify-between items-center border-b pb-3">
                  <div>
                    <h3 className="font-bold text-lg text-gray-900">{selectedUser.name}</h3>
                    <p className="text-xs text-gray-500">{selectedUser.email}</p>
                  </div>
                  <button onClick={() => setSelectedUser(null)} className="o_btn_secondary px-3 py-1.5 text-xs">← Back to Users</button>
                </div>
                <div className="grid md:grid-cols-2 gap-6 text-sm">
                  <div className="space-y-3">
                    <h4 className="font-bold text-xs uppercase text-gray-500 border-b pb-1">Roles &amp; Companies</h4>
                    <div className="flex items-center gap-4">
                      <span className="font-semibold">Role:</span>
                      <label className="flex items-center gap-1.5">
                        <input type="radio" checked={selectedUser.role === 'User'} onChange={async () => { const u = await api.updateUser(selectedUser.id, { role: 'User' }); setSelectedUser(u); refresh(); }} /> User
                      </label>
                      <label className="flex items-center gap-1.5">
                        <input type="radio" checked={selectedUser.role === 'Administrator'} onChange={async () => { const u = await api.updateUser(selectedUser.id, { role: 'Administrator' }); setSelectedUser(u); refresh(); }} /> Administrator
                      </label>
                    </div>
                    <div className="flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-indigo-600" />
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-xs font-semibold">{selectedUser.company_name}</span>
                    </div>
                  </div>
                  <div className="space-y-3">
                    <h4 className="font-bold text-xs uppercase text-gray-500 border-b pb-1">HR &amp; Attendance Permissions</h4>
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={selectedUser.self_attendance_edit} onChange={async (e) => { const u = await api.updateUser(selectedUser.id, { self_attendance_edit: e.target.checked }); setSelectedUser(u); notify('Permission updated'); refresh(); }} />
                      <span>Self Attendance Edit Access Right</span>
                    </label>
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={selectedUser.portal_access} onChange={async (e) => { const u = await api.updateUser(selectedUser.id, { portal_access: e.target.checked }); setSelectedUser(u); notify('Portal access updated'); refresh(); }} />
                      <span>ESS / Portal Access Enabled</span>
                    </label>
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-white border border-[#E2E8F0] rounded overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-gray-50 border-b text-xs uppercase text-gray-600">
                    <tr><th className="p-3.5">Name</th><th className="p-3.5">Email</th><th className="p-3.5">Role</th><th className="p-3.5">Company</th><th className="p-3.5">Self Edit</th></tr>
                  </thead>
                  <tbody className="divide-y">
                    {users.map((u) => (
                      <tr key={u.id} onClick={() => setSelectedUser(u)} className="hover:bg-indigo-600/5 cursor-pointer">
                        <td className="p-3.5 font-bold">{u.name}</td>
                        <td className="p-3.5">{u.email}</td>
                        <td className="p-3.5 font-semibold text-indigo-600">{u.role}</td>
                        <td className="p-3.5">{u.company_name}</td>
                        <td className="p-3.5">{u.self_attendance_edit ? 'Yes' : 'No'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {section === 'portal' && (
          <div className="o_form_sheet p-6 max-w-4xl space-y-4">
            <h3 className="font-bold text-lg text-gray-900">Portal Access Management</h3>
            <p className="text-xs text-gray-500">Grant or revoke Employee Self-Service &amp; Portal access for users.</p>
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 border-b text-xs uppercase text-gray-600">
                <tr><th className="p-3">Contact</th><th className="p-3">Email</th><th className="p-3">Status</th><th className="p-3">Latest Authentication</th><th className="p-3">Action</th></tr>
              </thead>
              <tbody className="divide-y">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="p-3 font-bold">{u.name}</td>
                    <td className="p-3">{u.email}</td>
                    <td className="p-3">{u.portal_access ? <Check className="w-4 h-4 text-emerald-600" /> : '—'}</td>
                    <td className="p-3 text-xs font-mono text-gray-500">{u.last_auth}</td>
                    <td className="p-3">
                      <button
                        onClick={async () => {
                          await api.updateUser(u.id, { portal_access: !u.portal_access });
                          notify(`${u.portal_access ? 'Revoked' : 'Granted'} portal access for ${u.name}`);
                          refresh();
                        }}
                        className="px-3 py-1 border rounded text-xs font-semibold hover:bg-gray-100"
                      >
                        {u.portal_access ? 'Revoke Access' : 'Grant Access'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {section === 'access' && (
          <div className="o_form_sheet p-6 max-w-5xl space-y-4">
            <h3 className="font-bold text-lg text-gray-900">Access Rights Matrix</h3>
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 border-b text-xs uppercase text-gray-600">
                <tr><th className="p-3">Rule Name</th><th className="p-3">Model</th><th className="p-3">Read</th><th className="p-3">Write</th><th className="p-3">Create</th><th className="p-3">Delete</th></tr>
              </thead>
              <tbody className="divide-y text-xs">
                {[
                  { name: 'hr.employee.user', model: 'Employee Directory', r: true, w: false, c: false, d: false },
                  { name: 'hr.employee.manager', model: 'Employee Directory', r: true, w: true, c: true, d: true },
                  { name: 'hr.attendance.self_edit', model: 'Attendance Sessions', r: true, w: true, c: true, d: false },
                  { name: 'hr.leave.approver', model: 'Time Off Requests', r: true, w: true, c: true, d: false },
                  { name: 'hr.payroll.officer', model: 'Payslips & Statutory', r: true, w: true, c: true, d: false },
                ].map((r) => (
                  <tr key={r.name}>
                    <td className="p-3 font-mono font-semibold">{r.name}</td>
                    <td className="p-3">{r.model}</td>
                    <td className="p-3"><input type="checkbox" checked={r.r} readOnly className="accent-indigo-600" /></td>
                    <td className="p-3"><input type="checkbox" checked={r.w} readOnly className="accent-indigo-600" /></td>
                    <td className="p-3"><input type="checkbox" checked={r.c} readOnly className="accent-indigo-600" /></td>
                    <td className="p-3"><input type="checkbox" checked={r.d} readOnly className="accent-indigo-600" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
