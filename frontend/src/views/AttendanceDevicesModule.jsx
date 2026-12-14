import React, { useState } from 'react';
import { Clock, Fingerprint, RefreshCw, Smartphone, LogIn, LogOut, Plus } from 'lucide-react';
import { api } from '../api';
import EmployeeBreakSettingsPanel from './EmployeeBreakSettingsPanel';

export default function AttendanceDevicesModule({ data, refresh, notify, currentUser }) {
  const [subMenu, setSubMenu] = useState('kiosk'); // kiosk | devices | overtime | break_settings
  const [selectedEmpId, setSelectedEmpId] = useState(currentUser?.employee_id || 1);
  const [mode, setMode] = useState('mobile_app');
  const [syncingId, setSyncingId] = useState(null);
  const [newDev, setNewDev] = useState({ name: '', ip_address: '', protocol: 'ZKTeco TCP/IP', branch: 'Head Office', company_id: 1 });

  const selectedEmp = (data?.employees || []).find((e) => e.id === Number(selectedEmpId));

  const handlePunch = async () => {
    const res = await api.punchAttendance({
      employee_id: Number(selectedEmpId),
      mode,
      location_name: mode === 'mobile_app' ? 'Flutter Mobile GPS' : 'Head Office Kiosk',
    });
    notify(`${res.employee}: ${res.action.replace('_', ' ').toUpperCase()} at ${res.time}`);
    refresh();
  };

  const handleSync = async (id) => {
    setSyncingId(id);
    await api.syncDevice(id);
    setSyncingId(null);
    notify('Biometric terminal synchronized (+14 punches)');
    refresh();
  };

  return (
    <div className="flex-1 h-full min-h-0 flex flex-col overflow-hidden">
      {/* Sub-Menu Bar (Pinned & Independently Horizontally Scrollable) */}
      <div className="bg-[var(--bg)] border-b border-[var(--border)] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-2 overflow-x-auto nx-scroll max-w-full pb-0.5">
          {[
            { id: 'kiosk', label: 'Check-In Kiosk & Logs' },
            { id: 'devices', label: 'Biometric Devices' },
            { id: 'overtime', label: 'Overtime & Extra Hours' },
            { id: 'break_settings', label: 'Break Checkout Settings' },
          ].map((m) => (
            <button
              key={m.id}
              onClick={() => setSubMenu(m.id)}
              className={`min-h-[40px] px-4 py-1.5 rounded-[var(--radius-control)] text-[13px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                subMenu === m.id ? 'bg-[var(--bg-soft)] text-[var(--brand-magenta)] border border-[var(--border)]' : 'text-[var(--text-muted)] hover:bg-[var(--bg-soft)] hover:text-[var(--ink)] border border-transparent'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
        <div className="text-[13px] font-bold text-[var(--text-muted)] flex items-center gap-2">
          <Clock className="w-4 h-4 text-[var(--brand-magenta)]" strokeWidth={1.75} /> Attendances &amp; Biometric Terminals
        </div>
      </div>

      {/* Main Scrollable Content */}
      <div className="flex-1 min-h-0 overflow-y-auto nx-scroll py-5 space-y-5">

      {subMenu === 'kiosk' && (
        <div className="w-full px-4 sm:px-6 space-y-6">
          <div className="grid lg:grid-cols-3 gap-6">
            <div className="o_form_sheet p-6 flex flex-col justify-between">
              <div>
                <h3 className="font-bold text-gray-900 text-base mb-1 flex items-center gap-2">
                  <Smartphone className="w-5 h-5 text-[var(--brand-magenta)]" /> Check In / Check Out Kiosk
                </h3>
                <p className="text-xs text-gray-500 mb-4">Simulates Mobile App &amp; Web Kiosk attendance punch.</p>

                <label className="block text-xs font-semibold text-gray-700 mb-1">Employee</label>
                <select
                  value={selectedEmpId}
                  onChange={(e) => setSelectedEmpId(Number(e.target.value))}
                  className="w-full border border-gray-300 rounded px-3 py-2 text-sm mb-3"
                >
                  {(data?.employees || []).map((e) => (
                    <option key={e.id} value={e.id}>{e.name} ({e.employee_code})</option>
                  ))}
                </select>

                <label className="block text-xs font-semibold text-gray-700 mb-1">Punch Source</label>
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value)}
                  className="w-full border border-gray-300 rounded px-3 py-2 text-sm mb-5"
                >
                  <option value="mobile_app">Mobile App</option>
                  <option value="web_kiosk">Web Kiosk</option>
                  <option value="biometric">Biometric Terminal</option>
                </select>
              </div>

              <button
                onClick={handlePunch}
                className={`w-full min-h-[44px] py-3 rounded-[var(--radius-control)] font-bold text-sm text-white flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                  selectedEmp?.attendance_state === 'present'
                    ? 'bg-[var(--brand-orange)] hover:bg-[#E64A19]'
                    : selectedEmp?.attendance_state === 'on_break'
                      ? 'bg-[var(--success)] hover:bg-[#168043]'
                      : 'bg-[#D4147A] hover:bg-[#B51067]'
                }`}
              >
                {selectedEmp?.attendance_state === 'present' ? (
                  <><LogOut className="w-4 h-4" /> Check Out Now</>
                ) : selectedEmp?.attendance_state === 'on_break' ? (
                  <><LogIn className="w-4 h-4" /> Check In (End {selectedEmp?.active_break_name || 'Break'})</>
                ) : (
                  <><LogIn className="w-4 h-4" /> Check In Now</>
                )}
              </button>
            </div>

            <div className="lg:col-span-2 ax-table-wrap">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr>
                    <th className="p-4">Employee</th>
                    <th className="p-4">Country</th>
                    <th className="p-4">Check In</th>
                    <th className="p-4">Check Out</th>
                    <th className="p-4">Break</th>
                    <th className="p-4">Worked</th>
                    <th className="p-4">Mode</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.attendances || []).map((a) => (
                    <tr key={a.id}>
                      <td className="p-4 font-bold text-[var(--ink)]">{a.employee_name}</td>
                      <td className="p-4">{a.country_code}</td>
                      <td className="p-4 font-mono text-xs">{a.check_in}</td>
                      <td className="p-4 font-mono text-xs">
                        {a.check_out ? (
                          <span>
                            {a.check_out}
                            {a.check_out_type === 'break' && (
                              <span className="ml-1.5 px-2 py-0.5 rounded-[var(--radius-pill)] bg-[var(--warning-soft)] border border-[var(--warning-border)] text-[var(--warning-text)] text-[10px] font-sans font-bold">
                                {a.break_type_name || 'Break'}
                              </span>
                            )}
                          </span>
                        ) : (
                          <span className="text-[var(--success-text)] font-bold">Active</span>
                        )}
                      </td>
                      <td className="p-4 text-xs text-[var(--text-muted)]">{a.break_minutes ? `${a.break_minutes}m` : '—'}</td>
                      <td className="p-4 font-bold">{a.worked_hours} hrs</td>
                      <td className="p-4 capitalize">{a.in_mode.replace('_', ' ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {subMenu === 'devices' && (
        <div className="w-full px-4 sm:px-6 space-y-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.createDevice(newDev);
              setNewDev({ ...newDev, name: '', ip_address: '' });
              notify('Biometric device registered');
              refresh();
            }}
            className="o_form_sheet p-5 flex flex-wrap gap-3 items-end text-sm"
          >
            <div className="flex-1 min-w-[180px]">
              <label className="text-xs font-semibold block mb-1">Device Name</label>
              <input required value={newDev.name} onChange={(e) => setNewDev({ ...newDev, name: e.target.value })} placeholder="e.g. DXB-ZKTeco-02" className="w-full border border-gray-300 rounded px-3 py-2" />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">IP : Port</label>
              <input required value={newDev.ip_address} onChange={(e) => setNewDev({ ...newDev, ip_address: e.target.value })} placeholder="10.40.2.20:4370" className="border border-gray-300 rounded px-3 py-2" />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Protocol</label>
              <select value={newDev.protocol} onChange={(e) => setNewDev({ ...newDev, protocol: e.target.value })} className="border border-gray-300 rounded px-3 py-2">
                <option>ZKTeco TCP/IP</option><option>Suprema BioStar API</option><option>Hikvision ISAPI Webhook</option><option>Matrix COSEC SDK</option>
              </select>
            </div>
            <button type="submit" className="o_btn_primary px-4 py-2 flex items-center gap-1"><Plus className="w-4 h-4" /> Add Device</button>
          </form>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {(data?.devices || []).map((dev) => (
              <div key={dev.id} className="o_form_sheet p-5 flex items-center justify-between">
                <div>
                  <div className="font-bold text-base text-gray-900 flex items-center gap-2"><Fingerprint className="w-4 h-4 text-[var(--brand-magenta)]" /> {dev.name}</div>
                  <div className="text-xs text-gray-500 mt-1">{dev.protocol} • {dev.ip_address}</div>
                  <div className="text-xs text-[var(--brand-magenta)] mt-1.5 font-semibold">
                    Punches: {dev.total_punches} • Sync: {dev.last_sync}
                  </div>
                </div>
                <button onClick={() => handleSync(dev.id)} className="o_btn_secondary px-3 py-2 text-xs flex items-center gap-1.5">
                  <RefreshCw className={`w-4 h-4 ${syncingId === dev.id ? 'animate-spin' : ''}`} /> Sync
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {subMenu === 'overtime' && (
        <div className="w-full px-4 sm:px-6">
          <div className="o_form_sheet p-6">
            <h3 className="font-bold text-base text-gray-900 mb-4">Overtime &amp; Extra Hours Summary</h3>
            <table className="w-full text-left border-collapse text-sm">
              <thead className="bg-gray-50 border-b text-xs uppercase text-gray-600">
                <tr><th className="p-3.5">Employee</th><th className="p-3.5">Country</th><th className="p-3.5">Check In</th><th className="p-3.5">Worked</th><th className="p-3.5">Overtime</th></tr>
              </thead>
              <tbody className="divide-y">
                {(data?.attendances || []).filter((a) => a.overtime_hours > 0).map((a) => (
                  <tr key={a.id}>
                    <td className="p-3.5 font-bold">{a.employee_name}</td>
                    <td className="p-3.5">{a.country_code}</td>
                    <td className="p-3.5 font-mono text-xs">{a.check_in}</td>
                    <td className="p-3.5">{a.worked_hours} hrs</td>
                    <td className="p-3.5 font-bold text-[var(--brand-magenta)]">+{a.overtime_hours} hrs</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subMenu === 'break_settings' && (
        <EmployeeBreakSettingsPanel user={currentUser} data={data} refresh={refresh} notify={notify} />
      )}
      </div>
    </div>
  );
}
