import React, { useState } from 'react';
import { LogIn, LogOut, MapPin, Clock, ChevronDown, ChevronUp, AlertTriangle, Camera } from 'lucide-react';
import { api } from '../api';

export default function AttendanceSystray({ user, data, refresh, notify }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState('attendance'); // attendance | timesheets
  const [gpsPrompt, setGpsPrompt] = useState(false);
  const [expandedId, setExpandedId] = useState(null);
  const [editSession, setEditSession] = useState({});
  const [breakMin, setBreakMin] = useState(0);
  const [tsForm, setTsForm] = useState({ project_name: 'HRMS Flutter App', task_name: '', unit_amount: 1.0 });

  const settings = data?.settings || {};
  if (settings.attendances_from_backend === false) return null;

  const empId = user?.employee_id || 1;
  const emp = (data?.employees || []).find((e) => e.id === empId);
  const isCheckedIn = emp?.attendance_state === 'present';
  const mySessions = (data?.attendances || []).filter((a) => a.employee_id === empId).slice(0, 6);
  const totalWorked = mySessions.reduce((acc, s) => acc + Number(s.worked_hours || 0), 0);
  const totalBreak = mySessions.reduce((acc, s) => acc + Number(s.break_minutes || 0), 0);

  const executePunch = async (gpsCoords = '') => {
    setGpsPrompt(false);
    if (settings.take_pictures_on_checkin && !isCheckedIn) {
      if (!navigator.mediaDevices?.getUserMedia) {
        notify('Camera not available — check-in recorded without picture.');
      }
    }
    try {
      const res = await api.punchAttendance({
        employee_id: empId,
        mode: 'systray',
        location_name: gpsCoords ? `GPS (${gpsCoords})` : 'Web Systray',
        gps_coords: gpsCoords,
        browser_info: navigator.userAgent.slice(0, 60),
        break_minutes: isCheckedIn && settings.break_management ? Number(breakMin || 0) : 0,
      });
      notify(`${res.action === 'check_in' ? 'Checked In' : 'Checked Out'} at ${res.time}`);
      refresh();
    } catch (err) {
      notify(err.message);
    }
  };

  const handlePunchClick = () => {
    if (isCheckedIn && settings.single_check_in) {
      notify("You've already checked in.");
      return;
    }
    if (settings.device_location_tracking && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => executePunch(`${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}`),
        () => setGpsPrompt(true),
        { timeout: 2500 }
      );
    } else {
      executePunch('');
    }
  };

  const handleSaveSession = async (id) => {
    await api.updateAttendance(id, editSession);
    setExpandedId(null);
    notify('Attendance session updated');
    refresh();
  };

  return (
    <div className="relative">
      {/* Red / Green Attendance Circle in Top Navbar */}
      <button
        onClick={() => setOpen(!open)}
        className="p-2 rounded hover:bg-slate-100 flex items-center gap-1.5"
        title={isCheckedIn ? 'Checked In (Click to Check Out)' : 'Not Checked In (Click to Check In)'}
      >
        <span className={`w-3.5 h-3.5 rounded-full border-2 border-white ring-1 ring-slate-300 shadow-xs ${isCheckedIn ? 'bg-emerald-500' : 'bg-rose-500'}`} />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 mt-2 w-96 bg-white text-gray-800 rounded-md shadow-2xl border border-gray-200 z-50 overflow-hidden">
            {/* Header */}
            <div className="p-4 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
              <div>
                <div className="font-bold text-sm text-gray-900">Welcome, {emp?.name || user.name}!</div>
                <div className="text-xs text-gray-500">{new Date().toDateString()}</div>
              </div>
              <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${isCheckedIn ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                {isCheckedIn ? 'Checked In' : 'Checked Out'}
              </span>
            </div>

            {/* Tabs when Checked In */}
            {isCheckedIn && (
              <div className="flex border-b border-gray-200 text-xs font-semibold">
                <button onClick={() => setTab('attendance')} className={`flex-1 py-2 border-b-2 ${tab === 'attendance' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-500'}`}>
                  Attendance
                </button>
                <button onClick={() => setTab('timesheets')} className={`flex-1 py-2 border-b-2 ${tab === 'timesheets' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-500'}`}>
                  Timesheets
                </button>
              </div>
            )}

            {tab === 'attendance' ? (
              <div className="p-4 space-y-4">
                {isCheckedIn && settings.break_management && !settings.single_check_in && (
                  <div className="flex items-center justify-between text-xs bg-gray-50 p-2 rounded border">
                    <span className="font-semibold text-gray-700">Break Duration (mins)</span>
                    <input type="number" min="0" value={breakMin} onChange={(e) => setBreakMin(e.target.value)} className="w-20 border rounded px-2 py-1 text-right" />
                  </div>
                )}

                {gpsPrompt ? (
                  <div className="bg-amber-50 border border-amber-200 rounded p-3 text-xs space-y-2">
                    <div className="flex items-center gap-1.5 font-bold text-amber-800">
                      <AlertTriangle className="w-4 h-4" /> Location permission unavailable
                    </div>
                    <p className="text-amber-700">No valid GPS coordinates could be retrieved. Proceed anyway?</p>
                    <div className="flex gap-2">
                      <button onClick={() => executePunch('')} className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-3 py-1 rounded font-semibold">Proceed Anyway</button>
                      <button onClick={() => setGpsPrompt(false)} className="o_btn_secondary px-3 py-1">Cancel</button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3">
                    <button
                      onClick={handlePunchClick}
                      className={`flex-1 py-2.5 rounded font-semibold text-sm text-white flex items-center justify-center gap-2 ${
                        isCheckedIn ? 'bg-amber-600 hover:bg-amber-700' : 'bg-indigo-600 hover:bg-[#016469]'
                      }`}
                    >
                      {isCheckedIn ? <><LogOut className="w-4 h-4" /> Check out</> : <><LogIn className="w-4 h-4" /> Check in</>}
                    </button>
                    {mySessions.length > 1 && (
                      <div className="text-right text-xs">
                        <div className="font-bold text-gray-800">Worked: {totalWorked.toFixed(1)}h</div>
                        {settings.break_management && <div className="text-gray-500">Break: {totalBreak}m</div>}
                      </div>
                    )}
                  </div>
                )}

                {settings.take_pictures_on_checkin && !isCheckedIn && (
                  <div className="text-[11px] text-gray-500 flex items-center gap-1">
                    <Camera className="w-3.5 h-3.5 text-indigo-600" /> Picture capture enabled on check-in
                  </div>
                )}

                {/* Today's Sessions */}
                <div className="space-y-2 max-h-56 overflow-y-auto border-t pt-3">
                  <div className="text-[11px] font-bold uppercase text-gray-500">Recent Sessions</div>
                  {mySessions.map((s) => (
                    <div key={s.id} className="border border-gray-200 rounded p-2.5 text-xs">
                      <div
                        onClick={() => {
                          setExpandedId(expandedId === s.id ? null : s.id);
                          setEditSession({ check_in: s.check_in, check_out: s.check_out, break_minutes: s.break_minutes || 0 });
                        }}
                        className="flex items-center justify-between cursor-pointer"
                      >
                        <div>
                          <span className="font-mono font-semibold">{s.check_in.slice(11, 16)}</span> →{' '}
                          <span className="font-mono font-semibold">{s.check_out ? s.check_out.slice(11, 16) : 'Now'}</span>
                          <span className="ml-2 px-1.5 py-0.5 rounded bg-gray-100 text-[10px] font-bold text-indigo-600">WORK100</span>
                        </div>
                        <div className="flex items-center gap-1 font-semibold text-indigo-600">
                          {s.worked_hours}h {expandedId === s.id ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </div>
                      </div>

                      {expandedId === s.id && (
                        <div className="mt-2 pt-2 border-t space-y-2 text-[11px]">
                          <div className="text-gray-500 flex items-center gap-1">
                            <MapPin className="w-3 h-3" /> {s.location_name} {s.gps_coords ? `(${s.gps_coords})` : ''}
                          </div>
                          {settings.self_attendance_edit && !s.validated && (
                            <div className="space-y-1.5">
                              <input value={editSession.check_in || ''} onChange={(e) => setEditSession({ ...editSession, check_in: e.target.value })} className="w-full border rounded px-2 py-1 font-mono" placeholder="Check In" />
                              <input value={editSession.check_out || ''} onChange={(e) => setEditSession({ ...editSession, check_out: e.target.value })} className="w-full border rounded px-2 py-1 font-mono" placeholder="Check Out" />
                              <div className="flex gap-1.5">
                                <button onClick={() => handleSaveSession(s.id)} className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-2.5 py-1 rounded font-semibold">Save</button>
                                <button onClick={() => setExpandedId(null)} className="o_btn_secondary px-2.5 py-1">Discard</button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              /* Timesheets Tab inside Systray */
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await api.createTimesheet({ employee_id: empId, ...tsForm, date: new Date().toISOString().slice(0, 10) });
                  setTsForm({ ...tsForm, task_name: '' });
                  notify('Timesheet logged from systray');
                  refresh();
                }}
                className="p-4 space-y-3 text-xs"
              >
                <div>
                  <label className="font-semibold block mb-1">Project</label>
                  <input value={tsForm.project_name} onChange={(e) => setTsForm({ ...tsForm, project_name: e.target.value })} className="w-full border rounded px-2.5 py-1.5" />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Task Description</label>
                  <input required value={tsForm.task_name} onChange={(e) => setTsForm({ ...tsForm, task_name: e.target.value })} placeholder="What are you working on?" className="w-full border rounded px-2.5 py-1.5" />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Hours</label>
                  <input type="number" step="0.5" value={tsForm.unit_amount} onChange={(e) => setTsForm({ ...tsForm, unit_amount: Number(e.target.value) })} className="w-full border rounded px-2.5 py-1.5" />
                </div>
                <button type="submit" className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2 rounded font-semibold">Record Time</button>
              </form>
            )}
          </div>
        </>
      )}
    </div>
  );
}
