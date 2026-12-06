import React, { useState, useEffect } from 'react';
import {
  LayoutGrid, List, Network, Search, Building2, Clock, CalendarDays,
  Wallet, FileText, X, Camera, Plus, Trash2, Copy, CheckCircle2,
  Mail, Phone, MapPin, Edit3, Save, Award, Briefcase, ChevronRight
} from 'lucide-react';
import { api } from '../api';
import OdooChatter from '../components/OdooChatter';

export default function EmployeesModule({ data, refresh, notify, onNavigateApp, initialEmployeeId }) {
  const [subMenu, setSubMenu] = useState('employees'); // employees | departments | jobs | org
  const [viewMode, setViewMode] = useState('table'); // table | grid | profile
  const [companyFilter, setCompanyFilter] = useState('ALL');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [editMode, setEditMode] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [activeTab, setActiveTab] = useState('overview'); // overview | work | payroll | skills | activity

  // Modals
  const [skillModal, setSkillModal] = useState(false);
  const [resumeModal, setResumeModal] = useState(false);
  const [newEmpModal, setNewEmpModal] = useState(false);
  const [skillForm, setSkillForm] = useState({ skill_type: 'Technical', skill: '', level: 'Advanced', progress: 85 });
  const [resumeForm, setResumeForm] = useState({ type: 'Experience', title: '', org: '', period: '2024 - Present' });
  const [newDept, setNewDept] = useState({ name: '', company_id: 1, manager_name: '', parent_department: 'Corporate' });
  const [newJob, setNewJob] = useState({ name: '', company_id: 1, no_of_recruitment: 1, location: 'Bengaluru, India', description: '' });
  const [newEmpForm, setNewEmpForm] = useState({
    name: '', job_title: '', company_id: 1, department_name: 'Engineering & Platform',
    branch: 'Main Office', work_location_type: 'office', wage: 50000, allowances: 15000,
    identification_id: '', mobile_phone: '', work_email: '', is_national: true,
  });

  const allEmployees = data?.employees || [];
  const companies = data?.companies || [];
  const departments = data?.departments || [];

  useEffect(() => {
    if (initialEmployeeId && allEmployees.length > 0) {
      const found = allEmployees.find((e) => e.id === initialEmployeeId);
      if (found) openProfile(found);
    }
  }, [initialEmployeeId, allEmployees.length]);

  const filteredEmployees = allEmployees.filter((e) => {
    const matchSearch =
      e.name.toLowerCase().includes(search.toLowerCase()) ||
      e.employee_code.toLowerCase().includes(search.toLowerCase()) ||
      (e.job_title || '').toLowerCase().includes(search.toLowerCase());
    if (!matchSearch) return false;
    if (companyFilter !== 'ALL' && e.company_id !== Number(companyFilter)) return false;
    if (deptFilter !== 'ALL' && e.department_name !== deptFilter) return false;
    return true;
  });

  const openProfile = (emp) => {
    setSelected(emp);
    setEditForm({ ...emp });
    setEditMode(false);
    setSubMenu('employees');
    setViewMode('profile');
    setActiveTab('overview');
  };

  const handleSaveProfile = async () => {
    const updated = await api.updateEmployee(selected.id, editForm);
    setSelected(updated);
    setEditForm(updated);
    setEditMode(false);
    notify('Employee profile updated');
    refresh();
  };

  const handleCreateEmployee = async (e) => {
    e.preventDefault();
    const created = await api.createEmployee(newEmpForm);
    setNewEmpModal(false);
    setNewEmpForm({
      name: '', job_title: '', company_id: 1, department_name: 'Engineering & Platform',
      branch: 'Main Office', work_location_type: 'office', wage: 50000, allowances: 15000,
      identification_id: '', mobile_phone: '', work_email: '', is_national: true,
    });
    notify('Employee added');
    refresh();
    openProfile(created);
  };

  const handlePhotoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result;
      setEditForm((prev) => ({ ...prev, avatar_url: dataUrl }));
      if (selected?.id) {
        const updated = await api.updateEmployee(selected.id, { avatar_url: dataUrl });
        setSelected(updated);
        notify('Profile photo updated');
        refresh();
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRemovePhoto = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setEditForm((prev) => ({ ...prev, avatar_url: '' }));
    if (selected?.id) {
      const updated = await api.updateEmployee(selected.id, { avatar_url: '' });
      setSelected(updated);
      notify('Profile photo removed');
      refresh();
    }
  };

  const handleAddSkill = async (e) => {
    e.preventDefault();
    if (!skillForm.skill.trim() || !selected?.id) return;
    const list = [...JSON.parse(selected.skills_json || '[]'), skillForm];
    const updated = await api.updateEmployee(selected.id, { skills_json: JSON.stringify(list) });
    setSelected(updated);
    setSkillForm({ skill_type: 'Technical', skill: '', level: 'Advanced', progress: 85 });
    setSkillModal(false);
    notify('Skill added');
    refresh();
  };

  const handleDeleteSkill = async (idx) => {
    const list = JSON.parse(selected.skills_json || '[]').filter((_, i) => i !== idx);
    const updated = await api.updateEmployee(selected.id, { skills_json: JSON.stringify(list) });
    setSelected(updated);
    refresh();
  };

  const handleAddResume = async (e) => {
    e.preventDefault();
    if (!resumeForm.title.trim() || !selected?.id) return;
    const list = [...JSON.parse(selected.resume_json || '[]'), resumeForm];
    const updated = await api.updateEmployee(selected.id, { resume_json: JSON.stringify(list) });
    setSelected(updated);
    setResumeForm({ type: 'Experience', title: '', org: '', period: '2024 - Present' });
    setResumeModal(false);
    notify('Timeline entry added');
    refresh();
  };

  return (
    <div className="w-full px-6 lg:px-10 py-6 space-y-6">
      {/* Modern SaaS Sub-Navigation Pills */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'employees', label: 'Directory' },
            { id: 'departments', label: 'Departments' },
            { id: 'jobs', label: 'Job Positions' },
            { id: 'org', label: 'Team & Org Tree' },
          ].map((m) => (
            <button
              key={m.id}
              onClick={() => {
                setSubMenu(m.id);
                if (m.id === 'employees' && viewMode === 'profile') setViewMode('table');
              }}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
                subMenu === m.id
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {subMenu === 'employees' && viewMode !== 'profile' && (
          <button onClick={() => setNewEmpModal(true)} className="o_btn_primary">
            <Plus className="w-4 h-4" /> Add Employee
          </button>
        )}
      </div>

      {/* DIRECTORY (Clean Filter Bar + Modern Table or Grid Cards) */}
      {subMenu === 'employees' && viewMode !== 'profile' && (
        <div className="space-y-5">
          {/* Horizontal Filter Toolbar */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by name, code, or role..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-9 pr-3 py-2 text-sm focus:outline-none focus:border-indigo-500 focus:bg-white"
                />
              </div>

              <select
                value={companyFilter}
                onChange={(e) => setCompanyFilter(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-700 focus:outline-none focus:border-indigo-500"
              >
                <option value="ALL">All Companies ({allEmployees.length})</option>
                {companies.map((c) => (
                  <option key={c.id} value={String(c.id)}>{c.name}</option>
                ))}
              </select>

              <select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-700 focus:outline-none focus:border-indigo-500"
              >
                <option value="ALL">All Departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.name}>{d.name}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-500 mr-2">{filteredEmployees.length} members</span>
              <div className="flex bg-slate-100 p-1 rounded-lg">
                <button
                  onClick={() => setViewMode('table')}
                  className={`p-1.5 rounded-md transition ${viewMode === 'table' ? 'bg-white text-indigo-600 shadow-2xs' : 'text-slate-500'}`}
                  title="Table View"
                >
                  <List className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setViewMode('grid')}
                  className={`p-1.5 rounded-md transition ${viewMode === 'grid' ? 'bg-white text-indigo-600 shadow-2xs' : 'text-slate-500'}`}
                  title="Card Grid View"
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Modern SaaS Table View */}
          {viewMode === 'table' ? (
            <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto shadow-2xs">
              <table className="w-full text-left border-collapse text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <tr>
                    <th className="py-3.5 px-5">Employee</th>
                    <th className="py-3.5 px-4">Role &amp; Department</th>
                    <th className="py-3.5 px-4">Country / Branch</th>
                    <th className="py-3.5 px-4">Contact</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-5 text-right">Profile</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredEmployees.map((emp) => (
                    <tr key={emp.id} onClick={() => openProfile(emp)} className="hover:bg-indigo-50/40 cursor-pointer transition">
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-3">
                          {emp.avatar_url ? (
                            <img src={emp.avatar_url} alt={emp.name} className="w-10 h-10 rounded-full object-cover border border-slate-200" />
                          ) : (
                            <div className="w-10 h-10 rounded-full bg-indigo-100 text-indigo-700 font-bold flex items-center justify-center text-xs">
                              {emp.name.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                            </div>
                          )}
                          <div>
                            <div className="font-bold text-slate-900">{emp.name}</div>
                            <div className="text-xs font-mono text-slate-400">{emp.employee_code}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-slate-800">{emp.job_title}</div>
                        <div className="text-xs text-slate-500">{emp.department_name}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
                          {emp.country_code} • {emp.branch}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600">
                        <div>{emp.work_email}</div>
                        <div className="text-slate-400">{emp.mobile_phone || emp.work_phone}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
                          emp.attendance_state === 'present' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                        }`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${emp.attendance_state === 'present' ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                          {emp.attendance_state === 'present' ? 'Present' : 'Offline'}
                        </span>
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <span className="text-xs font-semibold text-indigo-600 inline-flex items-center gap-1">
                          Open <ChevronRight className="w-3.5 h-3.5" />
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            /* Modern SaaS Card Grid */
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {filteredEmployees.map((emp) => (
                <div
                  key={emp.id}
                  onClick={() => openProfile(emp)}
                  className="bg-white border border-slate-200 rounded-2xl p-5 hover:border-indigo-300 hover:shadow-md cursor-pointer transition flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3.5">
                        {emp.avatar_url ? (
                          <img src={emp.avatar_url} alt={emp.name} className="w-12 h-12 rounded-full object-cover border border-slate-200" />
                        ) : (
                          <div className="w-12 h-12 rounded-full bg-indigo-100 text-indigo-700 font-bold flex items-center justify-center text-sm">
                            {emp.name.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                          </div>
                        )}
                        <div>
                          <h3 className="font-bold text-slate-900 text-base leading-tight">{emp.name}</h3>
                          <p className="text-xs text-slate-500 mt-0.5">{emp.job_title}</p>
                        </div>
                      </div>
                      <span className={`w-2.5 h-2.5 rounded-full mt-1.5 ${emp.attendance_state === 'present' ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 space-y-1.5 text-xs text-slate-600">
                      <div className="flex items-center gap-2"><Building2 className="w-3.5 h-3.5 text-slate-400" /> {emp.department_name}</div>
                      <div className="flex items-center gap-2"><MapPin className="w-3.5 h-3.5 text-slate-400" /> {emp.branch} ({emp.country_code})</div>
                      <div className="flex items-center gap-2 truncate"><Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" /> <span className="truncate">{emp.work_email}</span></div>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-indigo-600">{emp.employee_code}</span>
                    <span className="font-semibold text-slate-700 hover:text-indigo-600">View Profile →</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODERN SAAS EMPLOYEE PROFILE PAGE */}
      {subMenu === 'employees' && viewMode === 'profile' && selected && (
        <div className="space-y-6">
          {/* Profile Hero Card */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-6">
            <div className="flex items-center gap-5">
              <label className="group relative w-20 h-20 rounded-full border-2 border-indigo-100 bg-indigo-50 flex items-center justify-center cursor-pointer overflow-hidden shrink-0" title="Upload profile photo">
                <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                {(editForm.avatar_url || selected.avatar_url) ? (
                  <>
                    <img src={editForm.avatar_url || selected.avatar_url} alt={selected.name} className="w-full h-full object-cover" />
                    <div className="absolute inset-0 bg-slate-900/50 opacity-0 group-hover:opacity-100 transition flex items-center justify-center gap-1.5 text-white">
                      <Camera className="w-4 h-4" />
                      <button type="button" onClick={handleRemovePhoto} className="p-1 bg-rose-600 rounded-full">
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="flex flex-col items-center text-indigo-600">
                    <Camera className="w-6 h-6" />
                    <span className="text-[10px] font-semibold mt-0.5">Photo</span>
                  </div>
                )}
              </label>

              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-2xl font-bold text-slate-900">{selected.name}</h1>
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-mono text-xs font-bold">{selected.employee_code}</span>
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                    selected.attendance_state === 'present' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                  }`}>
                    {selected.attendance_state === 'present' ? 'Checked In' : 'Offline'}
                  </span>
                </div>
                <p className="text-sm text-slate-600 mt-1">{selected.job_title} • {selected.department_name} • {selected.branch} ({selected.country_code})</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button onClick={() => setViewMode('table')} className="o_btn_secondary">← Directory</button>
              <button onClick={() => onNavigateApp?.('attendance')} className="o_btn_secondary"><Clock className="w-3.5 h-3.5" /> Attendance</button>
              <button onClick={() => onNavigateApp?.('timeoff')} className="o_btn_secondary"><CalendarDays className="w-3.5 h-3.5" /> Time Off</button>
              <button onClick={() => onNavigateApp?.('payroll')} className="o_btn_secondary"><Wallet className="w-3.5 h-3.5" /> Payslips</button>
              {!editMode ? (
                <button onClick={() => setEditMode(true)} className="o_btn_primary"><Edit3 className="w-3.5 h-3.5" /> Edit Profile</button>
              ) : (
                <button onClick={handleSaveProfile} className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg px-4 py-2 text-xs font-semibold flex items-center gap-1.5">
                  <Save className="w-3.5 h-3.5" /> Save Changes
                </button>
              )}
            </div>
          </div>

          {/* Pill Tab Navigation */}
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'overview', label: 'Overview & Contact' },
              { id: 'work', label: 'Work & Reporting' },
              { id: 'payroll', label: 'Payroll & Contracts' },
              { id: 'skills', label: 'Skills & Timeline' },
              { id: 'activity', label: 'Notes & Activity' },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`px-4 py-2 rounded-lg text-xs font-semibold transition ${
                  activeTab === t.id ? 'bg-indigo-600 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Tab Content */}
          {activeTab === 'overview' && (
            <div className="grid md:grid-cols-2 gap-6">
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <h3 className="font-bold text-base text-slate-900 border-b border-slate-100 pb-2">Contact Information</h3>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  {[
                    { key: 'work_email', label: 'Work Email' },
                    { key: 'mobile_phone', label: 'Mobile Phone' },
                    { key: 'work_phone', label: 'Work Phone' },
                    { key: 'personal_email', label: 'Personal Email' },
                    { key: 'private_address', label: 'Address' },
                    { key: 'emergency_contact', label: 'Emergency Contact' },
                  ].map((f) => (
                    <div key={f.key}>
                      <span className="text-xs text-slate-400 font-semibold block mb-1">{f.label}</span>
                      {editMode ? (
                        <input value={editForm[f.key] || ''} onChange={(e) => setEditForm({ ...editForm, [f.key]: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm" />
                      ) : (
                        <span className="font-medium text-slate-800">{selected[f.key] || '—'}</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <h3 className="font-bold text-base text-slate-900 border-b border-slate-100 pb-2">Identity &amp; Banking</h3>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  {[
                    { key: 'nationality', label: 'Nationality' },
                    { key: 'identification_id', label: 'National ID / Iqama / PAN' },
                    { key: 'passport_id', label: 'Passport No' },
                    { key: 'bank_iban', label: 'Bank IBAN / Account' },
                    { key: 'gender', label: 'Gender' },
                    { key: 'birthday', label: 'Date of Birth' },
                  ].map((f) => (
                    <div key={f.key}>
                      <span className="text-xs text-slate-400 font-semibold block mb-1">{f.label}</span>
                      {editMode ? (
                        <input value={editForm[f.key] || ''} onChange={(e) => setEditForm({ ...editForm, [f.key]: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm" />
                      ) : (
                        <span className="font-medium text-slate-800">{selected[f.key] || '—'}</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'work' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 grid sm:grid-cols-3 gap-6 text-sm">
              {[
                { key: 'department_name', label: 'Department' },
                { key: 'job_title', label: 'Job Title' },
                { key: 'manager_name', label: 'Reporting Manager' },
                { key: 'branch', label: 'Branch / Office' },
                { key: 'working_hours', label: 'Working Schedule' },
                { key: 'biometric_id', label: 'Biometric / Badge ID' },
              ].map((f) => (
                <div key={f.key}>
                  <span className="text-xs text-slate-400 font-semibold block mb-1">{f.label}</span>
                  {editMode ? (
                    <input value={editForm[f.key] || ''} onChange={(e) => setEditForm({ ...editForm, [f.key]: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm" />
                  ) : (
                    <span className="font-semibold text-slate-800">{selected[f.key] || '—'}</span>
                  )}
                </div>
              ))}
            </div>
          )}

          {activeTab === 'payroll' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 grid sm:grid-cols-3 gap-6 text-sm">
              {[
                { key: 'wage', label: 'Monthly Basic Wage', type: 'number' },
                { key: 'allowances', label: 'Fixed Allowances', type: 'number' },
                { key: 'employee_type', label: 'Employment Type' },
                { key: 'contract_start', label: 'Contract Start' },
                { key: 'contract_end', label: 'Contract End' },
                { key: 'visa_expire', label: 'Visa / Work Permit Expiry' },
              ].map((f) => (
                <div key={f.key}>
                  <span className="text-xs text-slate-400 font-semibold block mb-1">{f.label}</span>
                  {editMode ? (
                    <input type={f.type || 'text'} value={editForm[f.key] ?? ''} onChange={(e) => setEditForm({ ...editForm, [f.key]: f.type === 'number' ? Number(e.target.value) : e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm" />
                  ) : (
                    <span className="font-bold text-slate-900">{f.type === 'number' ? Number(selected[f.key] || 0).toLocaleString() : (selected[f.key] || '—')}</span>
                  )}
                </div>
              ))}
            </div>
          )}

          {activeTab === 'skills' && (
            <div className="grid md:grid-cols-2 gap-6">
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <div className="flex justify-between items-center">
                  <h3 className="font-bold text-base text-slate-900 flex items-center gap-2"><Award className="w-4 h-4 text-indigo-600" /> Skills</h3>
                  <button onClick={() => setSkillModal(true)} className="o_btn_primary text-xs px-3 py-1.5">+ Add Skill</button>
                </div>
                <div className="space-y-3">
                  {JSON.parse(selected.skills_json || '[]').map((sk, idx) => (
                    <div key={idx} className="space-y-1">
                      <div className="flex justify-between text-xs font-semibold">
                        <span>{sk.skill} <span className="text-slate-400">({sk.level})</span></span>
                        <button onClick={() => handleDeleteSkill(idx)} className="text-slate-400 hover:text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                      <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                        <div className="bg-indigo-600 h-2 rounded-full" style={{ width: `${sk.progress || 85}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <div className="flex justify-between items-center">
                  <h3 className="font-bold text-base text-slate-900">Career &amp; Education</h3>
                  <button onClick={() => setResumeModal(true)} className="o_btn_secondary text-xs px-3 py-1.5">+ Add Entry</button>
                </div>
                <div className="space-y-3">
                  {JSON.parse(selected.resume_json || '[]').length === 0 ? (
                    <p className="text-xs text-slate-400">No career timeline entries added yet.</p>
                  ) : (
                    JSON.parse(selected.resume_json || '[]').map((r, idx) => (
                      <div key={idx} className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                        <div className="font-bold text-slate-900">{r.title}</div>
                        <div className="text-slate-600">{r.org} • {r.period}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'activity' && <OdooChatter modelName="hr.employee" resId={selected.id} />}
        </div>
      )}

      {/* DEPARTMENTS */}
      {subMenu === 'departments' && (
        <div className="space-y-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.createDepartment(newDept);
              setNewDept({ ...newDept, name: '', manager_name: '' });
              notify('Department created');
              refresh();
            }}
            className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap gap-3 items-end text-sm"
          >
            <div className="flex-1 min-w-[200px]">
              <label className="text-xs font-semibold text-slate-600 block mb-1">Department Name</label>
              <input required value={newDept.name} onChange={(e) => setNewDept({ ...newDept, name: e.target.value })} placeholder="e.g. Cloud Engineering" className="w-full border border-slate-300 rounded-lg px-3 py-2" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">Department Head</label>
              <input value={newDept.manager_name} onChange={(e) => setNewDept({ ...newDept, manager_name: e.target.value })} placeholder="Manager Name" className="border border-slate-300 rounded-lg px-3 py-2" />
            </div>
            <button type="submit" className="o_btn_primary">Create Department</button>
          </form>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {departments.map((d) => (
              <div key={d.id} className="bg-white border border-slate-200 rounded-xl p-5">
                <h3 className="font-bold text-base text-slate-900">{d.name}</h3>
                <p className="text-sm text-slate-500 mt-1">Head: {d.manager_name || 'Unassigned'}</p>
                <div className="mt-3 text-xs font-semibold text-indigo-600">
                  {allEmployees.filter((e) => e.department_name === d.name).length} Employees
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* JOB POSITIONS */}
      {subMenu === 'jobs' && (
        <div className="space-y-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.createJob(newJob);
              setNewJob({ ...newJob, name: '', description: '' });
              notify('Job position created');
              refresh();
            }}
            className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap gap-3 items-end text-sm"
          >
            <div className="flex-1 min-w-[200px]">
              <label className="text-xs font-semibold text-slate-600 block mb-1">Job Title</label>
              <input required value={newJob.name} onChange={(e) => setNewJob({ ...newJob, name: e.target.value })} placeholder="e.g. Senior QA Engineer" className="w-full border border-slate-300 rounded-lg px-3 py-2" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">Location</label>
              <input value={newJob.location} onChange={(e) => setNewJob({ ...newJob, location: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2" />
            </div>
            <button type="submit" className="o_btn_primary">Create Position</button>
          </form>

          <div className="grid md:grid-cols-3 gap-5">
            {(data?.jobs || []).map((j) => (
              <div key={j.id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
                <div>
                  <div className="flex justify-between items-center text-xs mb-2">
                    <span className="font-bold text-indigo-600 flex items-center gap-1"><Briefcase className="w-3.5 h-3.5" /> {j.no_of_recruitment} Open</span>
                    <span className={`px-2 py-0.5 rounded-full font-semibold ${j.is_published ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                      {j.is_published ? 'Published' : 'Internal'}
                    </span>
                  </div>
                  <h3 className="font-bold text-base text-slate-900">{j.name}</h3>
                  <p className="text-xs text-slate-500 mt-1">{j.location}</p>
                </div>
                <button onClick={async () => { await api.toggleJobPublish(j.id); notify('Visibility updated'); refresh(); }} className="mt-4 o_btn_secondary w-full">
                  {j.is_published ? 'Unpublish' : 'Publish to Careers'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODERN SAAS TEAM & ORG TREE */}
      {subMenu === 'org' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-bold text-lg text-slate-900 flex items-center gap-2"><Network className="w-5 h-5 text-indigo-600" /> Team &amp; Reporting Hierarchy</h2>
              <p className="text-xs text-slate-500 mt-0.5">Click any team member to view or update their profile.</p>
            </div>
          </div>

          <div className="space-y-6">
            {allEmployees.filter((e) => !e.manager_id).map((lead) => {
              const reports = allEmployees.filter((c) => c.manager_id === lead.id || (lead.id === 1 && c.manager_name === lead.name && c.id !== lead.id));
              return (
                <div key={lead.id} className="space-y-4">
                  {/* Executive Card */}
                  <div
                    onClick={() => openProfile(lead)}
                    className="max-w-md bg-gradient-to-r from-indigo-600 to-violet-600 text-white rounded-2xl p-5 shadow-sm cursor-pointer flex items-center gap-4 hover:shadow-md transition"
                  >
                    {lead.avatar_url ? (
                      <img src={lead.avatar_url} alt={lead.name} className="w-14 h-14 rounded-full object-cover border-2 border-white/50" />
                    ) : (
                      <div className="w-14 h-14 rounded-full bg-white/20 text-white font-bold flex items-center justify-center text-lg">
                        {lead.name.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                      </div>
                    )}
                    <div>
                      <div className="font-bold text-base">{lead.name}</div>
                      <div className="text-xs text-indigo-100">{lead.job_title}</div>
                      <div className="mt-1.5 inline-block px-2.5 py-0.5 rounded-full bg-white/15 text-[11px] font-semibold">
                        {reports.length} Direct Reports
                      </div>
                    </div>
                  </div>

                  {/* Direct Reports Nested Grid */}
                  <div className="pl-6 border-l-2 border-indigo-100 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {reports.map((member) => (
                      <div
                        key={member.id}
                        onClick={() => openProfile(member)}
                        className="bg-slate-50 border border-slate-200 rounded-xl p-4 hover:bg-white hover:border-indigo-300 cursor-pointer transition flex items-center gap-3"
                      >
                        {member.avatar_url ? (
                          <img src={member.avatar_url} alt={member.name} className="w-10 h-10 rounded-full object-cover" />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-indigo-100 text-indigo-700 font-bold flex items-center justify-center text-xs shrink-0">
                            {member.name.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-slate-900 truncate">{member.name}</div>
                          <div className="text-xs text-slate-500 truncate">{member.job_title}</div>
                          <div className="text-[11px] text-indigo-600 font-semibold mt-0.5">{member.country_code} • {member.department_name}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Add Employee Modal */}
      {newEmpModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateEmployee} className="bg-white rounded-2xl shadow-2xl w-full max-w-lg border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <span className="font-bold text-base text-slate-900">Add New Employee</span>
              <button type="button" onClick={() => setNewEmpModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <div className="p-6 grid grid-cols-2 gap-4 text-sm">
              <div className="col-span-2">
                <label className="text-xs font-semibold text-slate-600 block mb-1">Full Name</label>
                <input required value={newEmpForm.name} onChange={(e) => setNewEmpForm({ ...newEmpForm, name: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Company / Region</label>
                <select value={newEmpForm.company_id} onChange={(e) => setNewEmpForm({ ...newEmpForm, company_id: Number(e.target.value) })} className="w-full border border-slate-300 rounded-lg px-3 py-2">
                  {companies.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.country_code})</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Job Title</label>
                <input required value={newEmpForm.job_title} onChange={(e) => setNewEmpForm({ ...newEmpForm, job_title: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Monthly Basic Wage</label>
                <input type="number" value={newEmpForm.wage} onChange={(e) => setNewEmpForm({ ...newEmpForm, wage: Number(e.target.value) })} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">National ID / Iqama / PAN</label>
                <input value={newEmpForm.identification_id} onChange={(e) => setNewEmpForm({ ...newEmpForm, identification_id: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
              </div>
              <div className="col-span-2 flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setNewEmpModal(false)} className="o_btn_secondary">Cancel</button>
                <button type="submit" className="o_btn_primary">Create Employee</button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Add Skill Modal */}
      {skillModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <form onSubmit={handleAddSkill} className="bg-white rounded-2xl shadow-2xl w-full max-w-md border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <span className="font-bold text-base text-slate-900">Add Skill</span>
              <button type="button" onClick={() => setSkillModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <div className="p-6 space-y-4 text-sm">
              <div>
                <label className="text-xs font-semibold block mb-1">Skill Name</label>
                <input required value={skillForm.skill} onChange={(e) => setSkillForm({ ...skillForm, skill: e.target.value })} placeholder="e.g. FastAPI, Payroll, Flutter" className="w-full border border-slate-300 rounded-lg px-3 py-2" />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Proficiency ({skillForm.progress}%)</label>
                <input type="range" min="10" max="100" step="5" value={skillForm.progress} onChange={(e) => setSkillForm({ ...skillForm, progress: Number(e.target.value) })} className="w-full accent-indigo-600" />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setSkillModal(false)} className="o_btn_secondary">Cancel</button>
                <button type="submit" className="o_btn_primary">Save Skill</button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Add Timeline Modal */}
      {resumeModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <form onSubmit={handleAddResume} className="bg-white rounded-2xl shadow-2xl w-full max-w-md border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <span className="font-bold text-base text-slate-900">Add Career / Education Entry</span>
              <button type="button" onClick={() => setResumeModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <div className="p-6 space-y-4 text-sm">
              <div>
                <label className="text-xs font-semibold block mb-1">Role / Degree</label>
                <input required value={resumeForm.title} onChange={(e) => setResumeForm({ ...resumeForm, title: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Organization / University</label>
                <input required value={resumeForm.org} onChange={(e) => setResumeForm({ ...resumeForm, org: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Period</label>
                <input value={resumeForm.period} onChange={(e) => setResumeForm({ ...resumeForm, period: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setResumeModal(false)} className="o_btn_secondary">Cancel</button>
                <button type="submit" className="o_btn_primary">Save Entry</button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
