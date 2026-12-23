import React, { useEffect, useState } from 'react';
import {
  Award, CalendarClock, Gift, Headphones, Laptop, Megaphone,
  Pin, Plus, Star, Trash2, CheckCircle2, Clock,
} from 'lucide-react';
import { api } from '../api';

export default function HrEnterpriseSuiteModule({ section = 'appraisals', data, user, notify }) {
  const roleKey = user?.role_key || user?.dashboard_type || 'employee';
  const canManage = roleKey === 'system_admin' || roleKey === 'hr_admin' || roleKey === 'manager';
  const employees = data?.employees || [];

  const [tab, setTab] = useState(section);
  const [subAssetTab, setSubAssetTab] = useState('tickets'); // tickets | assets

  const [appraisals, setAppraisals] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [assets, setAssets] = useState([]);
  const [announcements, setAnnouncements] = useState([]);

  const [appForm, setAppForm] = useState({ employee_id: employees[0]?.id || '', cycle: '2026 Annual Review', goal_title: '', progress: 50, self_rating: 4 });
  const [shiftForm, setShiftForm] = useState({ employee_id: employees[0]?.id || '', date: new Date().toISOString().slice(0, 10), shift_name: 'General Shift', start_time: '09:00', end_time: '18:00', location: 'Office' });
  const [ticketForm, setTicketForm] = useState({ category: 'HR Letter', priority: 'Normal', subject: '', description: '' });
  const [assetForm, setAssetForm] = useState({ name: '', category: 'Laptop', serial_no: '', employee_id: '' });
  const [noticeForm, setNoticeForm] = useState({ title: '', message: '', category: 'General', pinned: false });

  useEffect(() => { setTab(section); }, [section]);

  const loadAll = async () => {
    const [a, s, t, as, an] = await Promise.all([
      api.listAppraisals().catch(() => []),
      api.listShifts().catch(() => []),
      api.listTickets().catch(() => []),
      api.listAssets().catch(() => []),
      api.listAnnouncements().catch(() => []),
    ]);
    setAppraisals(a);
    setShifts(s);
    setTickets(t);
    setAssets(as);
    setAnnouncements(an);
  };

  useEffect(() => { loadAll(); }, []);

  // Birthdays & Work Anniversaries calculated live from real employee records
  const thisMonth = String(new Date().getMonth() + 1).padStart(2, '0');
  const birthdays = employees.filter((e) => e.birthday && String(e.birthday).slice(5, 7) === thisMonth);
  const anniversaries = employees.filter((e) => e.contract_start && String(e.contract_start).slice(5, 7) === thisMonth);

  return (
    <div className="flex-1 h-full min-h-0 flex flex-col overflow-hidden bg-[var(--bg-primary)]">
      {/* Sub-navigation */}
      <div className="bg-[var(--bg-card)] border-b border-[var(--border-primary)] px-4 sm:px-6 shrink-0">
        <div className="flex items-center gap-6 overflow-x-auto no-scrollbar">
          {[
            { id: 'appraisals', label: 'Performance & Appraisals', icon: Award },
            { id: 'shift_planning', label: 'Shift Planning', icon: CalendarClock },
            { id: 'helpdesk_assets', label: 'Helpdesk & Assets', icon: Headphones },
            { id: 'announcements', label: 'Announcements & Events', icon: Megaphone },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setTab(m.id)}
              className={`py-3.5 inline-flex items-center gap-2 text-[13.5px] font-bold border-b-2 whitespace-nowrap cursor-pointer transition-colors ${
                tab === m.id
                  ? 'border-[#DB1577] text-[#DB1577]'
                  : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <m.icon className="w-4 h-4" />
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto nx-scroll p-4 sm:p-6">
        <div className="max-w-[1280px] mx-auto space-y-5">
          {/* 1. PERFORMANCE & APPRAISALS */}
          {tab === 'appraisals' && (
            <>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const emp = employees.find((x) => String(x.id) === String(appForm.employee_id));
                  await api.createAppraisal({
                    ...appForm,
                    employee_id: emp?.id || user?.employee_id || 0,
                    employee_name: emp?.name || user?.name || 'Employee',
                  });
                  setAppForm({ ...appForm, goal_title: '' });
                  notify('Goal / Appraisal created');
                  loadAll();
                }}
                className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-[16px] p-5 grid sm:grid-cols-5 gap-3 items-end text-[13px]"
              >
                <div className="sm:col-span-2">
                  <label className="text-[12px] font-semibold text-[var(--text-secondary)] block mb-1">Goal / Review Objective</label>
                  <input required value={appForm.goal_title} onChange={(e) => setAppForm({ ...appForm, goal_title: e.target.value })} placeholder="e.g. Deliver Q1 Payroll Automation" className="w-full px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]" />
                </div>
                {canManage && (
                  <div>
                    <label className="text-[12px] font-semibold text-[var(--text-secondary)] block mb-1">Employee</label>
                    <select value={appForm.employee_id} onChange={(e) => setAppForm({ ...appForm, employee_id: e.target.value })} className="w-full px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]">
                      {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                    </select>
                  </div>
                )}
                <div>
                  <label className="text-[12px] font-semibold text-[var(--text-secondary)] block mb-1">Progress ({appForm.progress}%)</label>
                  <input type="range" min="0" max="100" value={appForm.progress} onChange={(e) => setAppForm({ ...appForm, progress: Number(e.target.value) })} className="w-full accent-[#DB1577]" />
                </div>
                <button type="submit" className="h-[38px] px-4 rounded-[10px] bg-[#DB1577] hover:bg-[#BE1266] text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer">
                  <Plus className="w-4 h-4" /> Add Goal
                </button>
              </form>

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {appraisals.length === 0 ? (
                  <div className="sm:col-span-2 lg:col-span-3 bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-[16px] p-8 text-center text-[13.5px] text-[var(--text-secondary)]">
                    No goals or appraisals yet. Add an objective above to start a review cycle.
                  </div>
                ) : appraisals.map((ap) => (
                  <div key={ap.id} className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-[16px] p-5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-[14.5px] text-[var(--text-primary)]">{ap.goal_title}</div>
                        <div className="text-[12px] text-[var(--text-secondary)]">{ap.employee_name} · {ap.cycle}</div>
                      </div>
                      <span className="px-2 py-0.5 rounded-[8px] text-[11px] font-bold" style={ap.status === 'Completed' ? { backgroundColor: 'var(--success-soft)', color: 'var(--success-text)' } : { backgroundColor: 'var(--bg-secondary)', color: 'var(--text-secondary)' }}>
                        {ap.status}
                      </span>
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-[12px] text-[var(--text-secondary)]">
                        <span>Progress</span><span className="font-bold text-[var(--text-primary)]">{ap.progress}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-[var(--bg-secondary)] overflow-hidden">
                        <div className="h-full rounded-full bg-[#DB1577]" style={{ width: `${ap.progress}%` }} />
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-[var(--border-primary)]">
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((st) => (
                          <Star key={st} className="w-3.5 h-3.5" fill={st <= (ap.manager_rating || ap.self_rating) ? '#F59E0B' : 'none'} stroke={st <= (ap.manager_rating || ap.self_rating) ? '#F59E0B' : '#94A3B8'} />
                        ))}
                      </div>
                      {ap.status !== 'Completed' && canManage && (
                        <button type="button" onClick={async () => { await api.updateAppraisal(ap.id, { status: 'Completed', progress: 100 }); notify('Appraisal marked Completed'); loadAll(); }} className="text-[12px] font-bold text-[#16A34A] hover:underline cursor-pointer inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Complete
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* 2. SHIFT PLANNING */}
          {tab === 'shift_planning' && (
            <>
              {canManage && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const emp = employees.find((x) => String(x.id) === String(shiftForm.employee_id));
                    await api.createShift({ ...shiftForm, employee_id: emp?.id || 0, employee_name: emp?.name || 'Employee' });
                    notify('Shift assigned and published');
                    loadAll();
                  }}
                  className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-[16px] p-5 grid sm:grid-cols-6 gap-3 items-end text-[13px]"
                >
                  <div>
                    <label className="text-[12px] font-semibold text-[var(--text-secondary)] block mb-1">Employee</label>
                    <select value={shiftForm.employee_id} onChange={(e) => setShiftForm({ ...shiftForm, employee_id: e.target.value })} className="w-full px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]">
                      {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-[12px] font-semibold text-[var(--text-secondary)] block mb-1">Date</label>
                    <input type="date" value={shiftForm.date} onChange={(e) => setShiftForm({ ...shiftForm, date: e.target.value })} className="w-full px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]" />
                  </div>
                  <div>
                    <label className="text-[12px] font-semibold text-[var(--text-secondary)] block mb-1">Shift</label>
                    <select value={shiftForm.shift_name} onChange={(e) => setShiftForm({ ...shiftForm, shift_name: e.target.value })} className="w-full px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]">
                      <option>Morning Shift</option><option>General Shift</option><option>Evening Shift</option><option>Night Shift</option><option>Work From Home</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[12px] font-semibold text-[var(--text-secondary)] block mb-1">Start</label>
                    <input type="time" value={shiftForm.start_time} onChange={(e) => setShiftForm({ ...shiftForm, start_time: e.target.value })} className="w-full px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]" />
                  </div>
                  <div>
                    <label className="text-[12px] font-semibold text-[var(--text-secondary)] block mb-1">End</label>
                    <input type="time" value={shiftForm.end_time} onChange={(e) => setShiftForm({ ...shiftForm, end_time: e.target.value })} className="w-full px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]" />
                  </div>
                  <button type="submit" className="h-[38px] px-4 rounded-[10px] bg-[#DB1577] hover:bg-[#BE1266] text-white font-bold cursor-pointer">
                    Assign
                  </button>
                </form>
              )}

              <div className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-[16px] overflow-hidden">
                <table className="w-full text-left border-collapse text-[13.5px]">
                  <thead className="bg-[var(--bg-table-header)] text-[12px] font-semibold text-[var(--text-secondary)]">
                    <tr><th className="px-5 py-3">Employee</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Shift</th><th className="px-4 py-3">Timing</th><th className="px-4 py-3">Status</th>{canManage && <th className="px-5 py-3">Action</th>}</tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-primary)]">
                    {shifts.length === 0 ? (
                      <tr><td colSpan={6} className="p-8 text-center text-[var(--text-secondary)]">No shifts scheduled yet.</td></tr>
                    ) : shifts.map((s) => (
                      <tr key={s.id} className="hover:bg-[var(--bg-hover)]">
                        <td className="px-5 py-3 font-bold text-[var(--text-primary)]">{s.employee_name}</td>
                        <td className="px-4 py-3 font-mono text-[12.5px] text-[var(--text-secondary)]">{s.date}</td>
                        <td className="px-4 py-3 font-semibold text-[var(--text-primary)]">{s.shift_name}</td>
                        <td className="px-4 py-3 font-mono text-[12.5px] text-[var(--text-primary)] inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5 text-[#DB1577]" /> {s.start_time}–{s.end_time}</td>
                        <td className="px-4 py-3"><span className="px-2 py-0.5 rounded-[8px] text-[11px] font-bold" style={{ backgroundColor: 'var(--success-soft)', color: 'var(--success-text)' }}>{s.status}</span></td>
                        {canManage && (
                          <td className="px-5 py-3">
                            <button type="button" onClick={async () => { await api.deleteShift(s.id); notify('Shift removed'); loadAll(); }} className="text-[#DC2626] hover:opacity-80 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* 3. HELPDESK & ASSETS */}
          {tab === 'helpdesk_assets' && (
            <div className="space-y-4">
              <div className="flex gap-2">
                <button type="button" onClick={() => setSubAssetTab('tickets')} className={`px-4 py-2 rounded-[10px] text-[13px] font-bold border cursor-pointer inline-flex items-center gap-2 ${subAssetTab === 'tickets' ? 'bg-[#DB1577] border-[#DB1577] text-white' : 'bg-[var(--bg-card)] border-[var(--border-primary)] text-[var(--text-secondary)]'}`}>
                  <Headphones className="w-4 h-4" /> HR Helpdesk ({tickets.length})
                </button>
                <button type="button" onClick={() => setSubAssetTab('assets')} className={`px-4 py-2 rounded-[10px] text-[13px] font-bold border cursor-pointer inline-flex items-center gap-2 ${subAssetTab === 'assets' ? 'bg-[#DB1577] border-[#DB1577] text-white' : 'bg-[var(--bg-card)] border-[var(--border-primary)] text-[var(--text-secondary)]'}`}>
                  <Laptop className="w-4 h-4" /> Assets &amp; Equipment ({assets.length})
                </button>
              </div>

              {subAssetTab === 'tickets' ? (
                <>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await api.createTicket(ticketForm);
                      setTicketForm({ ...ticketForm, subject: '', description: '' });
                      notify('Support ticket submitted to HR');
                      loadAll();
                    }}
                    className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-[16px] p-5 grid sm:grid-cols-4 gap-3 items-end text-[13px]"
                  >
                    <input required value={ticketForm.subject} onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })} placeholder="Subject (e.g. Salary Certificate)" className="sm:col-span-2 px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]" />
                    <select value={ticketForm.category} onChange={(e) => setTicketForm({ ...ticketForm, category: e.target.value })} className="px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]">
                      <option>HR Letter</option><option>Payroll Query</option><option>IT Support</option><option>Leave Query</option><option>General</option>
                    </select>
                    <button type="submit" className="h-[38px] px-4 rounded-[10px] bg-[#DB1577] text-white font-bold cursor-pointer">Raise Ticket</button>
                  </form>

                  <div className="space-y-2.5">
                    {tickets.length === 0 ? (
                      <div className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-[16px] p-8 text-center text-[13.5px] text-[var(--text-secondary)]">No support tickets raised yet.</div>
                    ) : tickets.map((tk) => (
                      <div key={tk.id} className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-[14px] p-4 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="font-bold text-[14px] text-[var(--text-primary)]">{tk.ticket_no} · {tk.subject}</div>
                          <div className="text-[12px] text-[var(--text-secondary)]">{tk.employee_name} · {tk.category} · {tk.created_at}</div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-[8px] text-[11px] font-bold" style={tk.status === 'Resolved' ? { backgroundColor: 'var(--success-soft)', color: 'var(--success-text)' } : { backgroundColor: 'var(--warning-soft)', color: 'var(--warning-text)' }}>{tk.status}</span>
                          {canManage && tk.status !== 'Resolved' && (
                            <button type="button" onClick={async () => { await api.updateTicket(tk.id, { status: 'Resolved' }); notify('Ticket resolved'); loadAll(); }} className="px-3 py-1 rounded-[8px] bg-[#16A34A] text-white text-[12px] font-bold cursor-pointer">Resolve</button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <>
                  {canManage && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const emp = employees.find((x) => String(x.id) === String(assetForm.employee_id));
                        await api.createAsset({ ...assetForm, employee_id: emp?.id || 0, employee_name: emp?.name || 'Unassigned' });
                        setAssetForm({ name: '', category: 'Laptop', serial_no: '', employee_id: '' });
                        notify('Asset registered');
                        loadAll();
                      }}
                      className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-[16px] p-5 grid sm:grid-cols-5 gap-3 items-end text-[13px]"
                    >
                      <input required value={assetForm.name} onChange={(e) => setAssetForm({ ...assetForm, name: e.target.value })} placeholder="Asset (e.g. MacBook Pro 14)" className="sm:col-span-2 px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]" />
                      <input value={assetForm.serial_no} onChange={(e) => setAssetForm({ ...assetForm, serial_no: e.target.value })} placeholder="Serial No" className="px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]" />
                      <select value={assetForm.employee_id} onChange={(e) => setAssetForm({ ...assetForm, employee_id: e.target.value })} className="px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]">
                        <option value="">Unassigned</option>
                        {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                      </select>
                      <button type="submit" className="h-[38px] px-4 rounded-[10px] bg-[#DB1577] text-white font-bold cursor-pointer">Add Asset</button>
                    </form>
                  )}
                  <div className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-[16px] overflow-hidden">
                    <table className="w-full text-left border-collapse text-[13.5px]">
                      <thead className="bg-[var(--bg-table-header)] text-[12px] font-semibold text-[var(--text-secondary)]">
                        <tr><th className="px-5 py-3">Tag</th><th className="px-4 py-3">Asset</th><th className="px-4 py-3">Serial</th><th className="px-4 py-3">Assigned To</th><th className="px-5 py-3">Status</th></tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-primary)]">
                        {assets.length === 0 ? (
                          <tr><td colSpan={5} className="p-8 text-center text-[var(--text-secondary)]">No company assets registered yet.</td></tr>
                        ) : assets.map((as) => (
                          <tr key={as.id}>
                            <td className="px-5 py-3 font-mono text-[12px] text-[#DB1577] font-bold">{as.asset_tag}</td>
                            <td className="px-4 py-3 font-bold text-[var(--text-primary)]">{as.name}</td>
                            <td className="px-4 py-3 font-mono text-[12px] text-[var(--text-secondary)]">{as.serial_no || '—'}</td>
                            <td className="px-4 py-3 text-[var(--text-primary)]">{as.employee_name}</td>
                            <td className="px-5 py-3"><span className="px-2 py-0.5 rounded-[8px] text-[11px] font-bold bg-[var(--bg-secondary)] text-[var(--text-primary)]">{as.status}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}

          {/* 4. ANNOUNCEMENTS & EVENTS */}
          {tab === 'announcements' && (
            <div className="grid lg:grid-cols-3 gap-5">
              <div className="lg:col-span-2 space-y-4">
                {canManage && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await api.createAnnouncement(noticeForm);
                      setNoticeForm({ title: '', message: '', category: 'General', pinned: false });
                      notify('Announcement published');
                      loadAll();
                    }}
                    className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-[16px] p-5 space-y-3 text-[13px]"
                  >
                    <input required value={noticeForm.title} onChange={(e) => setNoticeForm({ ...noticeForm, title: e.target.value })} placeholder="Announcement title…" className="w-full px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)] font-semibold" />
                    <textarea required rows={2} value={noticeForm.message} onChange={(e) => setNoticeForm({ ...noticeForm, message: e.target.value })} placeholder="Write company update or HR policy notice…" className="w-full px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]" />
                    <div className="flex items-center justify-between">
                      <label className="inline-flex items-center gap-2 text-[var(--text-secondary)] cursor-pointer">
                        <input type="checkbox" checked={noticeForm.pinned} onChange={(e) => setNoticeForm({ ...noticeForm, pinned: e.target.checked })} className="accent-[#DB1577]" /> Pin notice
                      </label>
                      <button type="submit" className="px-4 py-2 rounded-[10px] bg-[#DB1577] text-white font-bold cursor-pointer">Post Announcement</button>
                    </div>
                  </form>
                )}

                {announcements.length === 0 ? (
                  <div className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-[16px] p-8 text-center text-[13.5px] text-[var(--text-secondary)]">
                    No company announcements posted yet.
                  </div>
                ) : announcements.map((an) => (
                  <div key={an.id} className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-[16px] p-5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="font-bold text-[15px] text-[var(--text-primary)] flex items-center gap-2">
                        {an.pinned && <Pin className="w-4 h-4 text-[#DB1577]" />} {an.title}
                      </h4>
                      {canManage && (
                        <button type="button" onClick={async () => { await api.deleteAnnouncement(an.id); loadAll(); }} className="text-[var(--text-secondary)] hover:text-[#DC2626] cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                      )}
                    </div>
                    <p className="text-[13.5px] text-[var(--text-secondary)] leading-relaxed">{an.message}</p>
                    <div className="text-[11.5px] text-[var(--text-muted)]">{an.author} · {an.created_at}</div>
                  </div>
                ))}
              </div>

              <div className="space-y-4">
                <div className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-[16px] p-5 space-y-3">
                  <h4 className="font-bold text-[15px] text-[var(--text-primary)] flex items-center gap-2"><Gift className="w-4 h-4 text-[#DB1577]" /> This Month&apos;s Birthdays</h4>
                  {birthdays.length === 0 ? (
                    <div className="text-[12.5px] text-[var(--text-secondary)]">No birthdays this month.</div>
                  ) : birthdays.map((b) => (
                    <div key={b.id} className="flex justify-between text-[13px]">
                      <span className="font-semibold text-[var(--text-primary)]">{b.name}</span>
                      <span className="font-mono text-[var(--text-secondary)]">{String(b.birthday).slice(5)}</span>
                    </div>
                  ))}
                </div>
                <div className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-[16px] p-5 space-y-3">
                  <h4 className="font-bold text-[15px] text-[var(--text-primary)] flex items-center gap-2"><Award className="w-4 h-4 text-[#FF601B]" /> Work Anniversaries</h4>
                  {anniversaries.length === 0 ? (
                    <div className="text-[12.5px] text-[var(--text-secondary)]">No work anniversaries this month.</div>
                  ) : anniversaries.map((a) => (
                    <div key={a.id} className="flex justify-between text-[13px]">
                      <span className="font-semibold text-[var(--text-primary)]">{a.name}</span>
                      <span className="font-mono text-[var(--text-secondary)]">Since {String(a.contract_start).slice(0, 4)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
