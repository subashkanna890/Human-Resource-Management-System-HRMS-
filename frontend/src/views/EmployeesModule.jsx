import React, { useState, useEffect, useRef } from 'react';
import {
  LayoutGrid, List, Clock, Search, Building2, Network, CalendarDays,
  Wallet, FileText, ChevronLeft, ChevronRight, Printer, Settings,
  Filter, Layers, Star, MessageSquare, Camera, Plus, Trash2, X,
  ClipboardList, Briefcase
} from 'lucide-react';
import { api } from '../api';
import OdooChatter from '../components/OdooChatter';
import EmployeeBreakSettingsPanel from './EmployeeBreakSettingsPanel';

export default function EmployeesModule({
  user, data, refresh, notify, onNavigateApp, initialEmployeeId, initialFilter, subMenuOverride, onSubMenuChange
}) {
  const [subMenu, setSubMenu] = useState(subMenuOverride || 'employees'); // employees | departments | jobs | org
  const [viewMode, setViewMode] = useState('kanban'); // kanban | list | form
  const [companyFilter, setCompanyFilter] = useState('ALL');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState('all');
  const [groupBy, setGroupBy] = useState('none'); // none | manager | department | job
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [groupOpen, setGroupOpen] = useState(false);
  const [customGroupField, setCustomGroupField] = useState('Active');
  const [selected, setSelected] = useState(null);
  const [editMode, setEditMode] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [activeTab, setActiveTab] = useState('resume'); // resume | work | private | hr
  const [moreOpen, setMoreOpen] = useState(false);
  const [actionOpen, setActionOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // Modals
  const [skillModal, setSkillModal] = useState(false);
  const [resumeModal, setResumeModal] = useState(false);
  const [planModal, setPlanModal] = useState(false);
  const [planType, setPlanType] = useState('Onboarding Plan');
  const [loanModal, setLoanModal] = useState(false);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [favoriteIds, setFavoriteIds] = useState(() => {
    try { return JSON.parse(localStorage.getItem('nx_fav_emps') || '[]'); } catch { return []; }
  });
  const [skillForm, setSkillForm] = useState({ skill_type: 'Skills', skill: '', level: 'Advanced', progress: 85 });
  const [resumeForm, setResumeForm] = useState({ type: 'Experience', title: '', org: '', period: '2024 - Current' });
  const [newDept, setNewDept] = useState({ name: '', company_id: 1, manager_name: '' });
  const [newJob, setNewJob] = useState({ name: '', company_id: 1, no_of_recruitment: 1, location: 'Bengaluru, India' });

  const filterRef = useRef(null);
  const groupRef = useRef(null);

  useEffect(() => {
    if (initialFilter) {
      setActiveFilter(initialFilter);
      setViewMode('kanban');
    }
  }, [initialFilter]);

  useEffect(() => {
    if (subMenuOverride) {
      setSubMenu(subMenuOverride);
      if (subMenuOverride === 'employees' && viewMode === 'form' && !initialEmployeeId) {
        setViewMode('kanban');
      }
    }
  }, [subMenuOverride]);

  useEffect(() => {
    const onOut = (e) => {
      if (filterRef.current && !filterRef.current.contains(e.target)) setFiltersOpen(false);
      if (groupRef.current && !groupRef.current.contains(e.target)) setGroupOpen(false);
    };
    document.addEventListener('mousedown', onOut);
    return () => document.removeEventListener('mousedown', onOut);
  }, []);

  const allEmployees = data?.employees || [];
  const companies = data?.companies || [];
  const departments = data?.departments || [];

  useEffect(() => {
    if (initialEmployeeId && allEmployees.length > 0) {
      const found = allEmployees.find((e) => e.id === initialEmployeeId);
      if (found) openForm(found);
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
    if (activeFilter === 'absent') return e.attendance_state !== 'present';
    if (activeFilter === 'archived') return !e.active;
    if (activeFilter === 'contract_warning') return Boolean(e.contract_end) && e.contract_end <= '2027-06-30';
    if (favoritesOnly) return favoriteIds.includes(e.id);
    return true;
  });

  const toggleFavorite = (empId) => {
    const next = favoriteIds.includes(empId)
      ? favoriteIds.filter((id) => id !== empId)
      : [...favoriteIds, empId];
    setFavoriteIds(next);
    localStorage.setItem('nx_fav_emps', JSON.stringify(next));
    notify(favoriteIds.includes(empId) ? 'Removed from Favorites' : 'Saved to Favorites');
  };

  const openForm = (emp) => {
    setSelected(emp);
    setEditForm({ ...emp });
    setEditMode(false);
    setSubMenu('employees');
    onSubMenuChange?.('employees');
    setViewMode('form');
    setActiveTab('resume');
  };

  const openNewForm = () => {
    const blank = {
      id: null,
      name: '',
      job_title: '',
      mobile_phone: '',
      work_phone: '',
      work_email: '',
      company_id: companies[0]?.id || 1,
      department_name: departments[0]?.name || 'Engineering & Platform',
      manager_name: '',
      branch: 'Main Office',
      work_location_type: 'office',
      working_hours: 'Standard 40 hours/week',
      employee_type: 'Employee',
      wage: 50000,
      allowances: 15000,
      identification_id: '',
      pin_code: '1234',
      skills_json: '[]',
      resume_json: '[]',
      documents_json: '[]',
    };
    setSelected(blank);
    setEditForm(blank);
    setEditMode(true);
    setSubMenu('employees');
    setViewMode('form');
    setActiveTab('resume');
  };

  const handleSave = async () => {
    if (!editForm.name?.trim()) {
      notify('Please enter Employee Name');
      return;
    }
    setSaving(true);
    try {
      const payload = { ...editForm };
      delete payload.id;
      delete payload.created_at;
      if (selected?.id && payload.avatar_url === selected.avatar_url) {
        delete payload.avatar_url;
      }
      if (!selected?.id) {
        const created = await api.createEmployee(payload);
        setSelected(created);
        setEditForm(created);
        setEditMode(false);
        notify('Employee record created');
        refresh();
      } else {
        const updated = await api.updateEmployee(selected.id, payload);
        setSelected(updated);
        setEditForm(updated);
        setEditMode(false);
        notify('Employee profile saved');
        refresh();
      }
    } catch (err) {
      notify(`Save failed: ${err?.message || 'Unable to save changes'}`);
    } finally {
      setSaving(false);
    }
  };

  const handlePhotoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = async () => {
        const maxSide = 400;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        setEditForm((prev) => ({ ...prev, avatar_url: dataUrl }));
        if (selected?.id) {
          try {
            const updated = await api.updateEmployee(selected.id, { avatar_url: dataUrl });
            setSelected(updated);
            notify('Profile photo updated');
            refresh();
          } catch (err) {
            notify(`Photo upload failed: ${err?.message || 'Error'}`);
          }
        }
      };
      img.src = reader.result;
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
    setSkillForm({ skill_type: 'Skills', skill: '', level: 'Advanced', progress: 85 });
    setSkillModal(false);
    notify('Skill added');
    refresh();
  };

  const handleAddResume = async (e) => {
    e.preventDefault();
    if (!resumeForm.title.trim() || !selected?.id) return;
    const list = [...JSON.parse(selected.resume_json || '[]'), resumeForm];
    const updated = await api.updateEmployee(selected.id, { resume_json: JSON.stringify(list) });
    setSelected(updated);
    setResumeForm({ type: 'Experience', title: '', org: '', period: '2024 - Current' });
    setResumeModal(false);
    notify('Résumé entry added');
    refresh();
  };

  const currentIdx = selected?.id ? filteredEmployees.findIndex((e) => e.id === selected.id) : -1;

  return (
    <div className="flex-1 h-full min-h-0 flex flex-col bg-white overflow-hidden">
      {/* Compact Sub-Navigation Strip for Employees & Employee Settings (Pinned & Scrollable) */}
      <div className="bg-white border-b border-slate-200 px-5 py-2 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-1.5 overflow-x-auto nx-scroll max-w-full pb-0.5">
          {[
            { id: 'employees', label: 'Employees' },
            { id: 'departments', label: 'Departments' },
            { id: 'org', label: 'Org Chart' },
            { id: 'break_settings', label: 'Employee Settings' },
          ].map((nav) => (
            <button
              key={nav.id}
              type="button"
              onClick={() => {
                setSubMenu(nav.id);
                onSubMenuChange?.(nav.id);
                if (nav.id === 'employees') setViewMode('kanban');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer ${
                subMenu === nav.id
                  ? 'bg-blue-50 text-blue-700 border border-blue-200'
                  : 'text-slate-600 hover:bg-slate-100 border border-transparent'
              }`}
            >
              {nav.label}
            </button>
          ))}
        </div>
        <div className="text-[11px] text-slate-500 hidden sm:flex items-center gap-1.5 shrink-0">
          <Settings className="w-3.5 h-3.5 text-slate-400" />
          <span>Break Settings Access:</span>
          <span className={`font-semibold ${user?.role_key === 'manager' ? 'text-emerald-700' : 'text-slate-700'}`}>
            {user?.role_key === 'manager' ? 'Manager (Create & Edit)' : 'View Only (Manager Only)'}
          </span>
        </div>
      </div>

      {/* Independent Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto nx-scroll flex flex-col">

      {/* Control Panel (Screenshots 2, 3, 4, 5, 6) */}
      {subMenu === 'employees' && (
        <div className="bg-white border-b border-slate-200 px-5 py-2.5">
          {viewMode !== 'form' ? (
            <div className="flex flex-wrap items-start justify-between gap-4">
              {/* Left: Title + Create */}
              <div className="flex flex-col gap-2">
                <span className="text-lg font-normal text-slate-800 leading-tight">Employees</span>
                <button
                  onClick={openNewForm}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium px-4 py-1.5 rounded-xs text-xs w-fit"
                >
                  Create
                </button>
              </div>

              {/* Right: Search + Filters / Group By / Favorites + Pager + View Icons */}
              <div className="flex flex-col items-end gap-2 flex-1 max-w-2xl">
                <div className="relative w-full">
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search..."
                    className="w-full border-b border-slate-300 pr-8 pl-1 py-1 text-sm focus:outline-none focus:border-indigo-600"
                  />
                  <Search className="w-4 h-4 text-slate-500 absolute right-1 top-1.5" />
                </div>

                <div className="w-full flex flex-wrap items-center justify-between gap-3 text-xs text-slate-700">
                  <div className="flex items-center gap-4">
                    {/* Filters Dropdown (Screenshot 3) */}
                    <div className="relative" ref={filterRef}>
                      <button onClick={() => { setFiltersOpen(!filtersOpen); setGroupOpen(false); }} className="flex items-center gap-1 font-medium hover:text-indigo-600">
                        <Filter className="w-3.5 h-3.5" /> Filters
                      </button>
                      {filtersOpen && (
                        <div className="absolute left-0 mt-1.5 w-52 bg-white border border-slate-200 rounded shadow-lg py-1 z-50 text-xs">
                          {[
                            { id: 'all', label: 'All Employees' },
                            { id: 'resigned', label: 'Resigned Employees' },
                            { id: 'fired', label: 'Fired Employees' },
                            { id: 'newly_hired', label: 'Newly Hired' },
                            { id: 'absent', label: 'Absent Today' },
                            { id: 'contract_warning', label: 'Contract Warning' },
                            { id: 'archived', label: 'Archived' },
                          ].map((f) => (
                            <button
                              key={f.id}
                              onClick={() => { setActiveFilter(f.id); setFiltersOpen(false); }}
                              className={`w-full text-left px-4 py-2 hover:bg-slate-100 ${activeFilter === f.id ? 'bg-slate-100 font-semibold' : ''}`}
                            >
                              {f.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Group By Dropdown (Screenshot 4) */}
                    <div className="relative" ref={groupRef}>
                      <button onClick={() => { setGroupOpen(!groupOpen); setFiltersOpen(false); }} className="flex items-center gap-1 font-medium hover:text-indigo-600">
                        <Layers className="w-3.5 h-3.5" /> Group By
                      </button>
                      {groupOpen && (
                        <div className="absolute left-0 mt-1.5 w-52 bg-white border border-slate-200 rounded shadow-lg py-1 z-50 text-xs">
                          {[
                            { id: 'none', label: 'None' },
                            { id: 'manager', label: 'Manager' },
                            { id: 'department', label: 'Department' },
                            { id: 'job', label: 'Job' },
                          ].map((g) => (
                            <button
                              key={g.id}
                              onClick={() => { setGroupBy(g.id); setGroupOpen(false); }}
                              className={`w-full text-left px-4 py-2 hover:bg-slate-100 ${groupBy === g.id ? 'bg-slate-100 font-semibold' : ''}`}
                            >
                              {g.label}
                            </button>
                          ))}
                          <div className="border-t border-slate-200 p-2 space-y-2">
                            <select value={customGroupField} onChange={(e) => setCustomGroupField(e.target.value)} className="w-full border border-slate-300 rounded px-2 py-1 text-xs">
                              <option>Active</option><option>Country</option><option>Work Location</option>
                            </select>
                            <button onClick={() => { setGroupBy('department'); setGroupOpen(false); }} className="w-full bg-indigo-600 text-white py-1 rounded text-xs font-semibold">
                              Apply
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    <button onClick={() => notify('Saved to Favorites')} className="flex items-center gap-1 font-medium hover:text-indigo-600">
                      <Star className="w-3.5 h-3.5" /> Favorites
                    </button>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-slate-600">1-{filteredEmployees.length} / {filteredEmployees.length}</span>
                    <div className="flex items-center gap-1">
                      <button className="p-1 border border-slate-300 rounded-xs bg-white text-slate-500"><ChevronLeft className="w-3.5 h-3.5" /></button>
                      <button className="p-1 border border-slate-300 rounded-xs bg-white text-slate-500"><ChevronRight className="w-3.5 h-3.5" /></button>
                    </div>
                    <div className="flex border border-slate-300 rounded-xs overflow-hidden">
                      <button onClick={() => setViewMode('kanban')} className={`p-1.5 ${viewMode === 'kanban' ? 'bg-slate-200 text-slate-900' : 'bg-white text-slate-600'}`} title="Kanban View">
                        <LayoutGrid className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => setViewMode('list')} className={`p-1.5 ${viewMode === 'list' ? 'bg-slate-200 text-slate-900' : 'bg-white text-slate-600'}`} title="List View">
                        <List className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => { setSubMenu('org'); onSubMenuChange?.('org'); }} className="p-1.5 bg-white text-slate-600 hover:bg-slate-100" title="Org Chart">
                        <Clock className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Form View Header (Screenshot 5 & 8) */
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-1.5 text-base">
                  <button onClick={() => setViewMode('kanban')} className="text-indigo-600 hover:underline font-normal">Employees</button>
                  <span className="text-slate-400">/</span>
                  <span className="text-slate-700 font-normal">{selected?.id ? selected.name : 'New'}</span>
                </div>
                <div className="flex items-center gap-2">
                  {editMode ? (
                    <>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleSave}
                        className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white px-4 py-1.5 rounded-xs text-xs font-medium cursor-pointer"
                      >
                        {saving ? 'Saving...' : 'Save'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!selected?.id) setViewMode('kanban');
                          else { setEditForm({ ...selected }); setEditMode(false); }
                        }}
                        className="border border-slate-300 bg-white hover:bg-slate-50 px-4 py-1.5 rounded-xs text-xs font-medium cursor-pointer"
                      >
                        Discard
                      </button>
                    </>
                  ) : (
                    <>
                      <button onClick={() => setEditMode(true)} className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-1.5 rounded-xs text-xs font-medium">Edit</button>
                      <button onClick={openNewForm} className="border border-slate-300 bg-white hover:bg-slate-50 px-4 py-1.5 rounded-xs text-xs font-medium">Create</button>
                    </>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-700">
                <button onClick={() => window.print()} className="border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 rounded-xs flex items-center gap-1.5">
                  <Printer className="w-3.5 h-3.5" /> Print
                </button>
                <div className="relative">
                  <button onClick={() => setActionOpen(!actionOpen)} className="border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 rounded-xs flex items-center gap-1.5">
                    <Settings className="w-3.5 h-3.5" /> Action
                  </button>
                  {actionOpen && selected?.id && (
                    <div className="absolute right-0 mt-1 w-44 bg-white border border-slate-200 rounded shadow-lg py-1 z-50 text-xs">
                      <button onClick={async () => { setActionOpen(false); const c = await api.duplicateEmployee(selected.id); notify(`Duplicated ${c.name}`); refresh(); openForm(c); }} className="w-full text-left px-4 py-2 hover:bg-slate-100">Duplicate</button>
                      <button onClick={async () => { setActionOpen(false); await api.updateEmployee(selected.id, { active: false }); notify('Archived'); refresh(); setViewMode('kanban'); }} className="w-full text-left px-4 py-2 hover:bg-slate-100">Archive</button>
                      <button onClick={async () => { setActionOpen(false); await api.deleteEmployee(selected.id); notify('Deleted'); refresh(); setViewMode('kanban'); }} className="w-full text-left px-4 py-2 text-rose-600 hover:bg-rose-50">Delete</button>
                    </div>
                  )}
                </div>
                {currentIdx >= 0 && (
                  <div className="flex items-center gap-2 ml-3">
                    <span>{currentIdx + 1} / {filteredEmployees.length}</span>
                    <button disabled={currentIdx <= 0} onClick={() => openForm(filteredEmployees[currentIdx - 1])} className="p-1.5 border border-slate-300 rounded-xs bg-white disabled:opacity-40">
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button disabled={currentIdx >= filteredEmployees.length - 1} onClick={() => openForm(filteredEmployees[currentIdx + 1])} className="p-1.5 border border-slate-300 rounded-xs bg-white disabled:opacity-40">
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* DIRECTORY: Full-Width Kanban/List */}
      {subMenu === 'employees' && viewMode !== 'form' && (
        <div className="flex-1 flex bg-white">
          <div className="flex-1 p-5 bg-[#F8FAFC]">
            {viewMode === 'kanban' ? (
              <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredEmployees.map((emp) => (
                  <div
                    key={emp.id}
                    onClick={() => openForm(emp)}
                    className="bg-white border border-slate-200 hover:border-indigo-400 cursor-pointer transition flex items-stretch min-h-[104px] overflow-hidden"
                  >
                    <div className="w-24 bg-indigo-50 text-indigo-700 font-bold flex items-center justify-center text-lg shrink-0 overflow-hidden">
                      {emp.avatar_url ? (
                        <img src={emp.avatar_url} alt={emp.name} className="w-full h-full object-cover" />
                      ) : (
                        emp.name.split(' ').map((n) => n[0]).join('').slice(0, 2)
                      )}
                    </div>
                    <div className="min-w-0 flex-1 p-3 text-xs flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-bold text-slate-900 text-sm truncate">{emp.name}</h3>
                          <span
                            title={emp.attendance_state === 'on_break' ? `On ${emp.active_break_name || 'Break'}` : emp.attendance_state === 'present' ? 'Checked In' : 'Checked Out'}
                            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                              emp.attendance_state === 'present'
                                ? 'bg-emerald-500'
                                : emp.attendance_state === 'on_break'
                                  ? 'bg-amber-500 animate-pulse'
                                  : 'bg-slate-300'
                            }`}
                          />
                        </div>
                        <p className="text-slate-600 truncate">{emp.job_title}</p>
                        <p className="text-slate-500 truncate mt-0.5">{emp.work_email}</p>
                        <p className="text-slate-500 truncate">{emp.mobile_phone || emp.work_phone}</p>
                      </div>
                      <div className="flex items-center justify-end gap-1.5 pt-1 text-slate-400">
                        <MessageSquare className="w-3.5 h-3.5 text-indigo-500" />
                        <Clock className="w-3.5 h-3.5" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              /* List View (Screenshot 6) */
              <div className="bg-white border border-slate-200 overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                    <tr>
                      <th className="p-3 w-8"><input type="checkbox" /></th>
                      <th className="p-3">Employee Name</th>
                      <th className="p-3">Work Phone</th>
                      <th className="p-3">Work Email</th>
                      <th className="p-3">Department</th>
                      <th className="p-3">Job Position</th>
                      <th className="p-3">Manager</th>
                      <th className="p-3">Next Activity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredEmployees.map((emp) => (
                      <tr key={emp.id} onClick={() => openForm(emp)} className="hover:bg-slate-50 cursor-pointer">
                        <td className="p-3" onClick={(e) => e.stopPropagation()}><input type="checkbox" /></td>
                        <td className="p-3 font-medium text-slate-900">{emp.name}</td>
                        <td className="p-3 text-slate-600">{emp.mobile_phone || emp.work_phone}</td>
                        <td className="p-3 text-slate-600">{emp.work_email}</td>
                        <td className="p-3 text-slate-600">{emp.department_name}</td>
                        <td className="p-3 text-slate-600">{emp.job_title}</td>
                        <td className="p-3 text-slate-600">{emp.manager_name || '—'}</td>
                        <td className="p-3 text-slate-400"><Clock className="w-3.5 h-3.5" /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* EMPLOYEE PROFILE FORM VIEW (Screenshots 5, 7, 8) */}
      {subMenu === 'employees' && viewMode === 'form' && selected && (
        <div className="flex-1 bg-[#F8FAFC] p-4 lg:p-6 space-y-3">
          {/* Launch Plan Ribbon */}
          <div>
            <button onClick={() => setPlanModal(true)} className="border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 rounded-xs text-xs font-medium text-slate-700 cursor-pointer">
              Launch Plan
            </button>
          </div>

          <div className="bg-white border border-slate-200 shadow-2xs">
            {/* Smart Buttons Strip (Screenshot 5) */}
            <div className="border-b border-slate-200 flex flex-wrap items-stretch divide-x divide-slate-200 bg-white relative">
              <div className="px-4 py-2.5 flex items-center gap-2 text-xs text-slate-700">
                <span className={`w-3.5 h-3.5 rounded-full ${
                  selected.attendance_state === 'present'
                    ? 'bg-emerald-500'
                    : selected.attendance_state === 'on_break'
                      ? 'bg-amber-500 animate-pulse'
                      : 'bg-rose-400'
                }`} />
                <span>
                  {selected.attendance_state === 'present'
                    ? 'Connected'
                    : selected.attendance_state === 'on_break'
                      ? `On ${selected.active_break_name || 'Break'}`
                      : 'Not Connected'}
                </span>
              </div>
              {[
                { icon: ClipboardList, val: '1', label: 'Contracts', fn: () => setActiveTab('hr') },
                { icon: CalendarDays, val: '21/21 Days', label: 'Time Off', fn: () => onNavigateApp?.('timeoff') },
                { icon: FileText, val: JSON.parse(selected.documents_json || '[]').length, label: 'Documents', fn: () => setActiveTab('private') },
                { icon: Wallet, val: '1', label: 'Payslips', fn: () => onNavigateApp?.('payroll') },
                { icon: Clock, val: '', label: 'Timesheets', fn: () => onNavigateApp?.('timesheets_fleet') },
                { icon: Briefcase, val: '0', label: 'Loans', fn: () => setLoanModal(true) },
              ].map((sb) => (
                <button key={sb.label} onClick={sb.fn} className="px-4 py-2.5 flex items-center gap-2 hover:bg-slate-50 text-left">
                  <sb.icon className="w-4 h-4 text-slate-500 shrink-0" />
                  <div>
                    {sb.val !== '' && <div className="text-xs font-bold text-indigo-600 leading-none">{sb.val}</div>}
                    <div className="text-xs text-slate-600">{sb.label}</div>
                  </div>
                </button>
              ))}
              <div className="relative">
                <button onClick={() => setMoreOpen(!moreOpen)} className="px-4 py-2.5 h-full text-xs font-medium text-slate-600 hover:bg-slate-50">
                  More ▾
                </button>
                {moreOpen && (
                  <div className="absolute left-0 top-full mt-0.5 w-44 bg-white border border-slate-200 rounded shadow-lg py-1 z-50 text-xs">
                    <button onClick={() => { setMoreOpen(false); onNavigateApp?.('attendance'); }} className="w-full text-left px-4 py-2 hover:bg-slate-100">Attendance Logs</button>
                    <button onClick={() => { setMoreOpen(false); onNavigateApp?.('expenses'); }} className="w-full text-left px-4 py-2 hover:bg-slate-100">Expenses</button>
                    <button onClick={() => { setMoreOpen(false); onNavigateApp?.('separation'); }} className="w-full text-left px-4 py-2 hover:bg-slate-100">Separation / EOSB</button>
                  </div>
                )}
              </div>
            </div>

            <div className="p-6 lg:p-8 space-y-6">
              {/* Photo Upload + Employee Name */}
              <div className="flex justify-between items-start gap-6">
                <div className="flex-1 space-y-2 pt-4">
                  {editMode ? (
                    <>
                      <input value={editForm.name || ''} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} placeholder="Employee's Name" className="w-full text-2xl font-bold text-slate-900 border-b border-slate-300 focus:outline-none pb-1" />
                      <input value={editForm.job_title || ''} onChange={(e) => setEditForm({ ...editForm, job_title: e.target.value })} placeholder="Job Position" className="w-full text-base text-slate-700 border-b border-slate-300 focus:outline-none pb-1" />
                    </>
                  ) : (
                    <div className="flex items-center gap-2.5">
                      <h1 className="text-2xl font-bold text-slate-900">{selected.name}</h1>
                      <MessageSquare className="w-5 h-5 text-indigo-600" />
                    </div>
                  )}
                </div>

                <label className="group relative w-24 h-24 border border-slate-300 bg-slate-50 flex flex-col items-center justify-center text-slate-400 shrink-0 cursor-pointer overflow-hidden" title="Upload photo">
                  <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                  {(editForm.avatar_url || selected.avatar_url) ? (
                    <>
                      <img src={editForm.avatar_url || selected.avatar_url} alt={selected.name} className="w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition flex items-center justify-center gap-2 text-white">
                        <Camera className="w-4 h-4" />
                        <button type="button" onClick={handleRemovePhoto} className="p-1 bg-rose-600 rounded"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                    </>
                  ) : (
                    <Camera className="w-7 h-7" />
                  )}
                </label>
              </div>

              {/* 2-Column Header Grid (Screenshots 5 & 8) */}
              <div className="grid md:grid-cols-2 gap-x-12 gap-y-2.5 text-sm">
                <div className="space-y-2.5">
                  {[
                    { key: 'mobile_phone', label: 'Work Mobile' },
                    { key: 'work_phone', label: 'Work Phone' },
                    { key: 'work_email', label: 'Work Email' },
                  ].map((f) => (
                    <div key={f.key} className="grid grid-cols-3 items-center gap-2">
                      <span className="font-bold text-slate-800">{f.label}</span>
                      <div className="col-span-2 border-l border-slate-200 pl-3">
                        {editMode ? (
                          <input value={editForm[f.key] || ''} onChange={(e) => setEditForm({ ...editForm, [f.key]: e.target.value })} className="w-full border border-slate-300 rounded-xs px-2 py-1 text-sm" />
                        ) : (
                          <span className="text-slate-700">{selected[f.key] || ''}</span>
                        )}
                      </div>
                    </div>
                  ))}
                  <div className="grid grid-cols-3 items-center gap-2">
                    <span className="font-bold text-slate-800">Company</span>
                    <div className="col-span-2 border-l border-slate-200 pl-3">
                      {editMode ? (
                        <select
                          value={editForm.company_id || 1}
                          onChange={(e) => {
                            const cid = Number(e.target.value);
                            const comp = companies.find((c) => c.id === cid);
                            setEditForm({ ...editForm, company_id: cid, country_code: comp?.country_code || editForm.country_code });
                          }}
                          className="w-full border border-slate-300 rounded-xs px-2 py-1 text-sm"
                        >
                          {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                      ) : (
                        <span className="text-slate-700">{companies.find((c) => c.id === selected.company_id)?.name || 'Nexus Tech'}</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="grid grid-cols-3 items-center gap-2">
                    <span className="font-bold text-slate-800">Department</span>
                    <div className="col-span-2 border-l border-slate-200 pl-3">
                      {editMode ? (
                        <select value={editForm.department_name || ''} onChange={(e) => setEditForm({ ...editForm, department_name: e.target.value })} className="w-full border border-slate-300 rounded-xs px-2 py-1 text-sm">
                          {departments.map((d) => <option key={d.id} value={d.name}>{d.name}</option>)}
                        </select>
                      ) : (
                        <span className="text-slate-700">{selected.department_name || ''}</span>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 items-center gap-2">
                    <span className="font-bold text-slate-800">Manager</span>
                    <div className="col-span-2 border-l border-slate-200 pl-3">
                      {editMode ? (
                        <select value={editForm.manager_name || ''} onChange={(e) => setEditForm({ ...editForm, manager_name: e.target.value })} className="w-full border border-slate-300 rounded-xs px-2 py-1 text-sm">
                          <option value="">None</option>
                          {allEmployees.map((e) => <option key={e.id} value={e.name}>{e.name}</option>)}
                        </select>
                      ) : (
                        <span className="text-slate-700">{selected.manager_name || ''}</span>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 items-center gap-2">
                    <span className="font-bold text-slate-800">Coach</span>
                    <div className="col-span-2 border-l border-slate-200 pl-3 text-slate-700">{selected.manager_name || ''}</div>
                  </div>
                </div>
              </div>

              {/* 4 Standard Tabs (Screenshot 7) */}
              <div className="border-b border-slate-200 flex gap-6 text-sm pt-2">
                {[
                  { id: 'resume', label: 'Résumé' },
                  { id: 'work', label: 'Work Information' },
                  { id: 'private', label: 'Private Information' },
                  { id: 'hr', label: 'HR Settings' },
                ].map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setActiveTab(t.id)}
                    className={`pb-2 border-b-2 transition ${
                      activeTab === t.id ? 'border-indigo-600 text-slate-900 font-semibold' : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* TAB 1: RÉSUMÉ & SKILLS (Screenshot 7) */}
              {activeTab === 'resume' && (
                <div className="grid md:grid-cols-2 gap-10 pt-2">
                  <div className="space-y-3">
                    {JSON.parse(selected.resume_json || '[]').length === 0 ? (
                      <div className="text-xs italic text-slate-500 border-b border-slate-200 pb-2">Résumé empty</div>
                    ) : (
                      <div className="space-y-2 border-l-2 border-indigo-200 pl-3 text-xs">
                        {JSON.parse(selected.resume_json || '[]').map((r, idx) => (
                          <div key={idx}>
                            <div className="font-bold text-slate-900">{r.title}</div>
                            <div className="text-slate-500">{r.org} • {r.period}</div>
                          </div>
                        ))}
                      </div>
                    )}
                    {selected.id && (
                      <button onClick={() => setResumeModal(true)} className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-xs text-xs font-medium uppercase">
                        Create a New Entry
                      </button>
                    )}
                  </div>

                  <div className="space-y-3">
                    <div className="text-xs font-bold italic text-slate-800 border-b border-slate-200 pb-1">Skills</div>
                    <div className="space-y-2">
                      {JSON.parse(selected.skills_json || '[]').map((sk, idx) => (
                        <div key={idx} className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-800">{sk.skill} ({sk.level})</span>
                          <span className="text-indigo-600 font-bold">{sk.progress || 85}%</span>
                        </div>
                      ))}
                    </div>
                    {selected.id && (
                      <button onClick={() => setSkillModal(true)} className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-xs text-xs font-medium uppercase">
                        Create a New Entry
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: WORK INFORMATION + INLINE ORGANIZATION CHART (Screenshot 8) */}
              {activeTab === 'work' && (
                <div className="grid md:grid-cols-2 gap-10 pt-2 text-sm">
                  <div className="space-y-4">
                    <div className="text-xs font-semibold text-indigo-600 border-b border-slate-200 pb-1">Location</div>
                    <div className="grid grid-cols-3 gap-2 items-start">
                      <span className="font-bold text-slate-800">Work Address</span>
                      <div className="col-span-2 border-l border-slate-200 pl-3 text-slate-700 space-y-1.5">
                        <div className="font-medium">{companies.find((c) => c.id === (editMode ? editForm.company_id : selected.company_id))?.name || 'Nexus Tech'}</div>
                        {editMode ? (
                          <input
                            value={editForm.branch || ''}
                            onChange={(e) => setEditForm({ ...editForm, branch: e.target.value })}
                            placeholder="Branch / City"
                            className="w-full border border-slate-300 rounded-xs px-2 py-1 text-xs"
                          />
                        ) : (
                          <div className="text-xs text-slate-500 mt-0.5">{selected.branch}, {selected.country_code}</div>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2 items-center">
                      <span className="font-bold text-slate-800">Work Location</span>
                      <div className="col-span-2 border-l border-slate-200 pl-3 capitalize text-slate-700">
                        {editMode ? (
                          <select
                            value={editForm.work_location_type || 'office'}
                            onChange={(e) => setEditForm({ ...editForm, work_location_type: e.target.value })}
                            className="w-full border border-slate-300 rounded-xs px-2 py-1 text-sm"
                          >
                            <option value="office">Office</option>
                            <option value="hybrid">Hybrid</option>
                            <option value="remote">Remote</option>
                          </select>
                        ) : (
                          selected.work_location_type
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2 items-center">
                      <span className="font-bold text-slate-800">Working Hours</span>
                      <div className="col-span-2 border-l border-slate-200 pl-3 text-slate-700">
                        {editMode ? (
                          <input
                            value={editForm.working_hours || ''}
                            onChange={(e) => setEditForm({ ...editForm, working_hours: e.target.value })}
                            placeholder="Standard 40 hours/week"
                            className="w-full border border-slate-300 rounded-xs px-2 py-1 text-sm"
                          />
                        ) : (
                          selected.working_hours || 'Standard 40 hours/week'
                        )}
                      </div>
                    </div>
                  </div>

                  <div>
                    <h4 className="font-bold text-slate-800 text-base mb-4">Organization Chart</h4>
                    <div className="space-y-3 text-xs">
                      {selected.manager_name && (
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-indigo-100 text-indigo-700 font-bold flex items-center justify-center">
                            {selected.manager_name.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                          </div>
                          <div>
                            <div className="font-bold text-slate-900">{selected.manager_name}</div>
                            <div className="text-slate-500">Manager</div>
                          </div>
                        </div>
                      )}
                      <div className={`flex items-center gap-3 ${selected.manager_name ? 'pl-6 border-l-2 border-slate-200 ml-5' : ''}`}>
                        <div className="w-10 h-10 rounded-full bg-slate-200 text-slate-700 font-bold flex items-center justify-center overflow-hidden">
                          {selected.avatar_url ? <img src={selected.avatar_url} alt={selected.name} className="w-full h-full object-cover" /> : selected.name.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                        </div>
                        <div>
                          <div className="font-bold text-slate-900">{selected.name}</div>
                          <div className="text-slate-500">{selected.job_title}</div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: PRIVATE INFORMATION */}
              {activeTab === 'private' && (
                <div className="grid md:grid-cols-2 gap-8 pt-2 text-sm">
                  {[
                    { key: 'nationality', label: 'Nationality' },
                    { key: 'identification_id', label: 'Identification No' },
                    { key: 'passport_id', label: 'Passport No' },
                    { key: 'bank_iban', label: 'Bank Account / IBAN' },
                    { key: 'private_address', label: 'Private Address' },
                    { key: 'emergency_contact', label: 'Emergency Contact' },
                  ].map((f) => (
                    <div key={f.key} className="grid grid-cols-3 items-center gap-2">
                      <span className="font-bold text-slate-800">{f.label}</span>
                      <div className="col-span-2 border-l border-slate-200 pl-3">
                        {editMode ? (
                          <input value={editForm[f.key] || ''} onChange={(e) => setEditForm({ ...editForm, [f.key]: e.target.value })} className="w-full border border-slate-300 rounded-xs px-2 py-1 text-sm" />
                        ) : (
                          <span>{selected[f.key] || '—'}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* TAB 4: HR SETTINGS */}
              {activeTab === 'hr' && (
                <div className="space-y-6 pt-2 text-sm">
                  <div className="grid md:grid-cols-2 gap-8">
                    {[
                      { key: 'employee_type', label: 'Employee Type' },
                      { key: 'wage', label: 'Basic Wage', type: 'number' },
                      { key: 'allowances', label: 'Allowances', type: 'number' },
                      { key: 'contract_end', label: 'Contract End' },
                      { key: 'pin_code', label: 'PIN Code' },
                      { key: 'biometric_id', label: 'Badge / Biometric ID' },
                    ].map((f) => (
                      <div key={f.key} className="grid grid-cols-3 items-center gap-2">
                        <span className="font-bold text-slate-800">{f.label}</span>
                        <div className="col-span-2 border-l border-slate-200 pl-3">
                          {editMode ? (
                            <input type={f.type || 'text'} value={editForm[f.key] ?? ''} onChange={(e) => setEditForm({ ...editForm, [f.key]: f.type === 'number' ? Number(e.target.value) : e.target.value })} className="w-full border border-slate-300 rounded-xs px-2 py-1 text-sm" />
                          ) : (
                            <span>{selected[f.key] || '—'}</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Break Time Allowance Summary (Manager Editable via Employee Settings) */}
                  <div className="border border-slate-200 rounded-lg p-4 bg-slate-50/60 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-xs uppercase tracking-wider text-slate-700">
                          Break Check-Out Time Allowance
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Configured in Employee Settings (Create &amp; Edit restricted to Manager role).
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => { setSubMenu('break_settings'); onSubMenuChange?.('break_settings'); }}
                        className="px-3 py-1.5 rounded-lg border border-blue-200 bg-white hover:bg-blue-50 text-blue-700 text-xs font-semibold cursor-pointer"
                      >
                        {user?.role_key === 'manager' ? 'Configure Break Settings' : 'View Break Settings'}
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                      {((data?.break_settings?.break_types) || []).filter((b) => b.is_active !== false).map((b) => {
                        const empOv = ((data?.break_settings?.employee_overrides || {})[String(selected.id)] || {})[b.code];
                        return (
                          <div key={b.code} className="bg-white border border-slate-200 rounded-lg px-3 py-2 flex items-center justify-between">
                            <span className="font-medium text-slate-700">{b.name}</span>
                            <span className="font-mono font-bold text-blue-700">
                              {empOv ? `${empOv}m *` : `${b.duration_minutes}m`}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {selected.id && <OdooChatter modelName="hr.employee" resId={selected.id} />}
        </div>
      )}

      {/* DEPARTMENTS */}
      {subMenu === 'departments' && (
        <div className="p-6 max-w-6xl mx-auto w-full space-y-5">
          <form onSubmit={async (e) => { e.preventDefault(); await api.createDepartment(newDept); setNewDept({ ...newDept, name: '', manager_name: '' }); notify('Department created'); refresh(); }} className="bg-white border border-slate-200 rounded p-4 flex flex-wrap gap-3 items-end text-sm">
            <input required value={newDept.name} onChange={(e) => setNewDept({ ...newDept, name: e.target.value })} placeholder="Department Name" className="flex-1 border border-slate-300 rounded px-3 py-1.5" />
            <input value={newDept.manager_name} onChange={(e) => setNewDept({ ...newDept, manager_name: e.target.value })} placeholder="Manager" className="border border-slate-300 rounded px-3 py-1.5" />
            <button type="submit" className="bg-indigo-600 text-white px-4 py-1.5 rounded text-xs font-semibold">Create</button>
          </form>
          <div className="grid sm:grid-cols-3 gap-4">
            {departments.map((d) => (
              <div key={d.id} className="bg-white border border-slate-200 rounded p-4">
                <div className="font-bold text-slate-900">{d.name}</div>
                <div className="text-xs text-slate-500 mt-1">Manager: {d.manager_name || 'Unassigned'}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* DOCUMENT TEMPLATES / JOB POSITIONS */}
      {subMenu === 'jobs' && (
        <div className="p-6 max-w-6xl mx-auto w-full space-y-5">
          <form onSubmit={async (e) => { e.preventDefault(); await api.createJob(newJob); setNewJob({ ...newJob, name: '' }); notify('Created'); refresh(); }} className="bg-white border border-slate-200 rounded p-4 flex flex-wrap gap-3 items-end text-sm">
            <input required value={newJob.name} onChange={(e) => setNewJob({ ...newJob, name: e.target.value })} placeholder="Job / Template Title" className="flex-1 border border-slate-300 rounded px-3 py-1.5" />
            <button type="submit" className="bg-indigo-600 text-white px-4 py-1.5 rounded text-xs font-semibold">Create</button>
          </form>
          <div className="grid sm:grid-cols-3 gap-4">
            {(data?.jobs || []).map((j) => (
              <div key={j.id} className="bg-white border border-slate-200 rounded p-4">
                <div className="font-bold text-slate-900">{j.name}</div>
                <div className="text-xs text-slate-500 mt-1">{j.location}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* EMPLOYEE BREAK SETTINGS */}
      {subMenu === 'break_settings' && (
        <EmployeeBreakSettingsPanel user={user} data={data} refresh={refresh} notify={notify} />
      )}

      {/* ORG CHART */}
      {subMenu === 'org' && (
        <div className="p-6 max-w-6xl mx-auto w-full">
          <div className="bg-white border border-slate-200 rounded p-6 space-y-4">
            <h3 className="font-bold text-slate-900">Organization Chart</h3>
            {allEmployees.filter((e) => !e.manager_id).map((lead) => (
              <div key={lead.id} className="space-y-3">
                <div onClick={() => openForm(lead)} className="p-3 border border-indigo-200 bg-indigo-50 rounded cursor-pointer font-bold text-sm">
                  {lead.name} — {lead.job_title}
                </div>
                <div className="pl-6 border-l-2 border-slate-200 grid sm:grid-cols-3 gap-3">
                  {allEmployees.filter((c) => c.manager_id === lead.id || (lead.id === 1 && c.manager_name === lead.name && c.id !== lead.id)).map((m) => (
                    <div key={m.id} onClick={() => openForm(m)} className="p-3 border border-slate-200 rounded cursor-pointer hover:border-indigo-400 text-xs">
                      <div className="font-bold">{m.name}</div>
                      <div className="text-slate-500">{m.job_title}</div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      </div>

      {/* Skill Modal */}
      {skillModal && (
        <div className="fixed inset-0 bg-black/45 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleAddSkill} className="bg-white rounded shadow-xl w-full max-w-md border border-slate-200 overflow-hidden">
            <div className="px-5 py-3 border-b flex justify-between items-center font-bold text-sm">
              <span>Create Skills</span>
              <button type="button" onClick={() => setSkillModal(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 space-y-3 text-sm">
              <input required value={skillForm.skill} onChange={(e) => setSkillForm({ ...skillForm, skill: e.target.value })} placeholder="Skill name" className="w-full border border-slate-300 rounded px-3 py-2" />
              <input type="range" min="10" max="100" step="5" value={skillForm.progress} onChange={(e) => setSkillForm({ ...skillForm, progress: Number(e.target.value) })} className="w-full accent-indigo-600" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setSkillModal(false)} className="o_btn_secondary">Discard</button>
                <button type="submit" className="o_btn_primary">Save &amp; Close</button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Résumé Modal */}
      {resumeModal && (
        <div className="fixed inset-0 bg-black/45 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleAddResume} className="bg-white rounded shadow-xl w-full max-w-md border border-slate-200 overflow-hidden">
            <div className="px-5 py-3 border-b flex justify-between items-center font-bold text-sm">
              <span>Create Résumé Entry</span>
              <button type="button" onClick={() => setResumeModal(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 space-y-3 text-sm">
              <input required value={resumeForm.title} onChange={(e) => setResumeForm({ ...resumeForm, title: e.target.value })} placeholder="Title / Role" className="w-full border border-slate-300 rounded px-3 py-2" />
              <input required value={resumeForm.org} onChange={(e) => setResumeForm({ ...resumeForm, org: e.target.value })} placeholder="Organization" className="w-full border border-slate-300 rounded px-3 py-2" />
              <input value={resumeForm.period} onChange={(e) => setResumeForm({ ...resumeForm, period: e.target.value })} placeholder="Period" className="w-full border border-slate-300 rounded px-3 py-2" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setResumeModal(false)} className="o_btn_secondary">Discard</button>
                <button type="submit" className="o_btn_primary">Save &amp; Close</button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Launch Plan Modal */}
      {planModal && selected && (
        <div className="fixed inset-0 bg-black/45 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (selected.id) {
                await api.postChatter({
                  model_name: 'hr.employee',
                  res_id: selected.id,
                  author: 'HR Administrator',
                  body: `Launched ${planType} for ${selected.name}.`,
                });
              }
              setPlanModal(false);
              notify(`${planType} launched for ${selected.name}`);
              refresh();
            }}
            className="bg-white rounded shadow-xl w-full max-w-md border border-slate-200 overflow-hidden"
          >
            <div className="px-5 py-3 border-b flex justify-between items-center font-bold text-sm">
              <span>Launch Activity Plan — {selected.name}</span>
              <button type="button" onClick={() => setPlanModal(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 space-y-4 text-sm">
              <div>
                <label className="block text-xs font-semibold mb-1">Select Plan</label>
                <select value={planType} onChange={(e) => setPlanType(e.target.value)} className="w-full border border-slate-300 rounded px-3 py-2">
                  <option value="Onboarding Plan">Onboarding Plan</option>
                  <option value="Annual Appraisal">Annual Appraisal</option>
                  <option value="Probation Review">Probation Review</option>
                  <option value="Offboarding Checklist">Offboarding Checklist</option>
                </select>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setPlanModal(false)} className="o_btn_secondary">Cancel</button>
                <button type="submit" className="o_btn_primary">Launch Plan</button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Loans & Salary Advance Modal */}
      {loanModal && selected && (
        <div className="fixed inset-0 bg-black/45 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded shadow-xl w-full max-w-md border border-slate-200 overflow-hidden">
            <div className="px-5 py-3 border-b flex justify-between items-center font-bold text-sm">
              <span>Loans &amp; Salary Advances — {selected.name}</span>
              <button type="button" onClick={() => setLoanModal(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 space-y-4 text-sm">
              <p className="text-xs text-slate-600">No active salary loans on record. You can inspect payroll deductions or request a salary advance in Payroll.</p>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setLoanModal(false)} className="o_btn_secondary">Close</button>
                <button
                  type="button"
                  onClick={() => {
                    setLoanModal(false);
                    onNavigateApp?.('payroll');
                  }}
                  className="o_btn_primary"
                >
                  Open Payroll
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
