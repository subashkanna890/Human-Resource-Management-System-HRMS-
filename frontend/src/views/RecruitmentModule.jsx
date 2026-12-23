import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Briefcase, CheckCircle2, Clock, Kanban, List, MoreHorizontal,
  Plus, RotateCcw, Search, Settings, Star, UserCheck, X,
} from 'lucide-react';
import { api } from '../api';

const DEFAULT_STAGES = [
  { id: 'new', name: 'New', sequence: 1, color: '#DB1577', description: 'New applications awaiting screening', folded: false, is_hired_stage: false },
  { id: 'initial_qualification', name: 'Initial Qualification', sequence: 2, color: '#F59E0B', description: 'Candidates to qualify', folded: false, is_hired_stage: false },
  { id: 'first_interview', name: 'First Interview', sequence: 3, color: '#A855F7', description: 'Scheduled for first interview', folded: false, is_hired_stage: false },
  { id: 'second_interview', name: 'Second Interview', sequence: 4, color: '#3B82F6', description: 'In second interview', folded: false, is_hired_stage: false },
  { id: 'contract_proposal', name: 'Contract Proposal', sequence: 5, color: '#10B981', description: 'Contract proposal to send', folded: false, is_hired_stage: false },
  { id: 'contract_signed', name: 'Contract Signed', sequence: 6, color: '#16A34A', description: 'Hired candidates', folded: false, is_hired_stage: true },
];

const TAG_TONES = [
  { bg: '#FCE7F3', text: '#B31560' },
  { bg: '#EDE9FE', text: '#6D28D9' },
  { bg: '#DCFCE7', text: '#15803D' },
  { bg: '#E0F2FE', text: '#0369A1' },
  { bg: '#FEF3C7', text: '#B45309' },
];

const REFUSAL_REASONS = [
  'Insufficient experience',
  'Skills mismatch',
  'Salary expectations',
  'Failed interview',
  'Position closed',
  'Candidate withdrew',
  'Other',
];

function getInitials(name = '') {
  return String(name || 'A')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}

export default function RecruitmentModule({ data, refresh, notify }) {
  const [subTab, setSubTab] = useState('applications'); // applications | jobs | reporting | config
  const [viewMode, setViewMode] = useState('kanban'); // kanban | list
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState('active'); // active | all | hired | refused

  const [stages, setStages] = useState(DEFAULT_STAGES);
  const [applicants, setApplicants] = useState(() => data?.applicants || []);
  const [metaMap, setMetaMap] = useState({});

  // Optimistic drag & rapid-move tracking
  const [draggingId, setDraggingId] = useState(null);
  const [dragOverStage, setDragOverStage] = useState(null);
  const moveSeqRef = useRef({});
  const inFlightRef = useRef(0);

  // Menus & Modals
  const [stageMenuId, setStageMenuId] = useState(null);
  const [cardMenuId, setCardMenuId] = useState(null);
  const [selectedApp, setSelectedApp] = useState(null);
  const [formTab, setFormTab] = useState('details'); // details | history
  const [editForm, setEditForm] = useState({});

  const [newModalOpen, setNewModalOpen] = useState(false);
  const [newApp, setNewApp] = useState({
    partner_name: '', email_from: '', phone: '', job_name: '',
    company_id: data?.companies?.[0]?.id || 1, salary_expected: 0, source: 'Website Careers', stage: 'New',
  });

  const [refuseTarget, setRefuseTarget] = useState(null);
  const [refuseReason, setRefuseReason] = useState(REFUSAL_REASONS[0]);
  const [refuseNotes, setRefuseNotes] = useState('');

  const [stageModal, setStageModal] = useState(null); // null | { mode: 'edit'|'add', stage }

  // Sync applicants from parent only when no optimistic move is in flight
  useEffect(() => {
    if (inFlightRef.current === 0 && Array.isArray(data?.applicants)) {
      setApplicants(data.applicants);
    }
  }, [data?.applicants]);

  // Load persisted stages & metadata once on mount
  useEffect(() => {
    Promise.all([
      api.listRecruitmentStages().catch(() => null),
      api.getRecruitmentMeta().catch(() => null),
    ]).then(([st, mt]) => {
      if (Array.isArray(st) && st.length > 0) setStages(st);
      if (mt && typeof mt === 'object') setMetaMap(mt);
    });
  }, []);

  // Close menus on outside click
  useEffect(() => {
    const close = () => {
      setStageMenuId(null);
      setCardMenuId(null);
    };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, []);

  // Instant optimistic stage move (< 100ms, zero full-pipeline reload!)
  const moveApplicantStage = useCallback(async (applicantId, targetStageName) => {
    const current = applicants.find((a) => a.id === applicantId);
    if (!current || !targetStageName || current.stage === targetStageName) return;

    const prevStage = current.stage;
    const seq = (moveSeqRef.current[applicantId] || 0) + 1;
    moveSeqRef.current[applicantId] = seq;
    inFlightRef.current += 1;

    // 1. Instant local state update (0ms visual feedback!)
    setApplicants((prev) =>
      prev.map((a) => (a.id === applicantId ? { ...a, stage: targetStageName } : a)),
    );
    if (selectedApp?.id === applicantId) {
      setSelectedApp((prev) => (prev ? { ...prev, stage: targetStageName } : prev));
    }

    const optimisticAt = new Date().toISOString();
    setMetaMap((prev) => {
      const entry = { ...(prev[String(applicantId)] || {}) };
      const hist = [{ from_stage: prevStage, to_stage: targetStageName, at: optimisticAt }, ...(entry.history || [])].slice(0, 30);
      return { ...prev, [String(applicantId)]: { ...entry, history: hist } };
    });

    // 2. Persist asynchronously with lightweight response
    try {
      await api.moveApplicantStage(applicantId, targetStageName);
      if (moveSeqRef.current[applicantId] === seq) {
        notify?.(`Moved ${current.partner_name} to ${targetStageName}`);
      }
    } catch (err) {
      // Roll back ONLY if this is still the latest move for this card
      if (moveSeqRef.current[applicantId] === seq) {
        setApplicants((prev) =>
          prev.map((a) => (a.id === applicantId ? { ...a, stage: prevStage } : a)),
        );
        if (selectedApp?.id === applicantId) {
          setSelectedApp((prev) => (prev ? { ...prev, stage: prevStage } : prev));
        }
        notify?.(err?.message || 'Failed to save stage change — restored');
      }
    } finally {
      inFlightRef.current = Math.max(0, inFlightRef.current - 1);
    }
  }, [applicants, selectedApp?.id, notify]);

  const setCardRating = async (appId, rating) => {
    setMetaMap((prev) => ({ ...prev, [String(appId)]: { ...(prev[String(appId)] || {}), rating } }));
    try {
      await api.updateApplicantMeta(appId, { rating });
    } catch (err) {
      notify?.(err?.message || 'Failed to save rating');
    }
  };

  const openApplicant = (a) => {
    const m = metaMap[String(a.id)] || {};
    setSelectedApp(a);
    setFormTab('details');
    setEditForm({
      partner_name: a.partner_name || '',
      email_from: a.email_from || '',
      phone: a.phone || '',
      job_name: a.job_name || '',
      source: a.source || '',
      salary_expected: a.salary_expected || 0,
      proposed_salary: m.proposed_salary ?? a.salary_expected ?? 0,
      interview_date: m.interview_date || '',
      interviewer: m.interviewer || '',
      tags: Array.isArray(m.tags) ? m.tags.join(', ') : '',
      notes: m.notes || '',
      rating: m.rating || 0,
    });
  };

  const saveApplicantDetails = async () => {
    if (!selectedApp) return;
    const payload = {
      ...editForm,
      tags: String(editForm.tags || '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    };
    try {
      const res = await api.updateApplicantMeta(selectedApp.id, payload);
      setApplicants((prev) => prev.map((a) => (a.id === selectedApp.id ? { ...a, ...res.applicant } : a)));
      setMetaMap((prev) => ({ ...prev, [String(selectedApp.id)]: res.meta }));
      setSelectedApp(res.applicant);
      notify?.('Applicant updated');
    } catch (err) {
      notify?.(err?.message || 'Failed to save applicant');
    }
  };

  const confirmRefuse = async () => {
    if (!refuseTarget) return;
    try {
      const res = await api.refuseApplicant(refuseTarget.id, { reason: refuseReason, notes: refuseNotes });
      setMetaMap((prev) => ({ ...prev, [String(refuseTarget.id)]: res.meta }));
      setRefuseTarget(null);
      setRefuseNotes('');
      if (selectedApp?.id === refuseTarget.id) setSelectedApp(null);
      notify?.(`Refused ${refuseTarget.partner_name}`);
    } catch (err) {
      notify?.(err?.message || 'Failed to refuse applicant');
    }
  };

  const handleRestore = async (app) => {
    try {
      const res = await api.restoreApplicant(app.id);
      setMetaMap((prev) => ({ ...prev, [String(app.id)]: res.meta }));
      notify?.(`Restored ${app.partner_name}`);
    } catch (err) {
      notify?.(err?.message || 'Failed to restore');
    }
  };

  const handleHire = async (app) => {
    try {
      const res = await api.hireApplicant(app.id);
      setMetaMap((prev) => ({ ...prev, [String(app.id)]: res.meta }));
      setApplicants((prev) => prev.map((a) => (a.id === app.id ? { ...a, stage: 'Contract Signed' } : a)));
      if (selectedApp?.id === app.id) setSelectedApp((p) => (p ? { ...p, stage: 'Contract Signed' } : p));
      notify?.(res.already_hired ? 'Employee record already linked' : `Created employee record for ${app.partner_name}`);
      refresh?.();
    } catch (err) {
      notify?.(err?.message || 'Failed to create employee');
    }
  };

  const handleCreateApplicant = async (e) => {
    e.preventDefault();
    try {
      const created = await api.createApplicant(newApp);
      if (newApp.stage && newApp.stage !== created.stage) {
        await api.moveApplicantStage(created.id, newApp.stage);
        created.stage = newApp.stage;
      }
      setApplicants((prev) => [created, ...prev]);
      setNewModalOpen(false);
      setNewApp({
        partner_name: '', email_from: '', phone: '', job_name: '',
        company_id: data?.companies?.[0]?.id || 1, salary_expected: 0, source: 'Website Careers', stage: 'New',
      });
      notify?.(`Added ${created.partner_name}`);
    } catch (err) {
      notify?.(err?.message || 'Failed to create applicant');
    }
  };

  const persistStages = async (nextStages) => {
    setStages(nextStages);
    try {
      const saved = await api.saveRecruitmentStages(nextStages);
      setStages(saved);
      notify?.('Stages updated');
    } catch (err) {
      notify?.(err?.message || 'Failed to save stage settings');
    }
  };

  const filteredApplicants = useMemo(() => {
    const q = search.trim().toLowerCase();
    return applicants.filter((a) => {
      const m = metaMap[String(a.id)] || {};
      if (filterMode === 'active' && (m.refused || m.archived)) return false;
      if (filterMode === 'refused' && !m.refused) return false;
      if (filterMode === 'hired' && !m.hired && a.stage !== 'Contract Signed') return false;
      if (!q) return true;
      const tagsStr = Array.isArray(m.tags) ? m.tags.join(' ') : '';
      return [a.partner_name, a.job_name, a.email_from, a.phone, a.source, tagsStr]
        .some((v) => String(v || '').toLowerCase().includes(q));
    });
  }, [applicants, metaMap, search, filterMode]);

  const stageByName = (name) => stages.find((s) => s.name === name);

  return (
    <div className="flex flex-col h-full min-h-0 space-y-4">
      {/* Sub-navigation matching Odoo 19 Reference */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-primary)] pb-0">
        <div className="flex items-center gap-6 overflow-x-auto no-scrollbar">
          {[
            { id: 'applications', label: 'Applications' },
            { id: 'jobs', label: 'Job positions' },
            { id: 'reporting', label: 'Reporting' },
            { id: 'config', label: 'Configuration' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`pb-3 text-[14px] font-bold border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
                subTab === tab.id
                  ? 'border-[#DB1577] text-[#DB1577]'
                  : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* APPLICATIONS (Kanban & List) */}
      {subTab === 'applications' && (
        <div className="flex flex-col flex-1 min-h-0 space-y-4">
          {/* Control Panel */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setNewModalOpen(true)}
                className="h-[38px] px-4 rounded-[10px] bg-[#DB1577] hover:bg-[#BE1266] text-white text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> New
              </button>
              <h2 className="text-[19px] font-extrabold text-[var(--text-primary)]">Applications</h2>
            </div>

            <div className="relative flex-1 min-w-[200px] max-w-md">
              <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search applicants…"
                className="w-full h-[38px] pl-9 pr-3 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[13px] text-[var(--text-primary)]"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={filterMode}
                onChange={(e) => setFilterMode(e.target.value)}
                className="h-[38px] px-3 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-card)] text-[13px] font-semibold text-[var(--text-primary)] cursor-pointer"
              >
                <option value="active">Active pipeline</option>
                <option value="hired">Hired</option>
                <option value="refused">Refused</option>
                <option value="all">All applicants</option>
              </select>

              <div className="inline-flex rounded-[10px] border border-[var(--border-primary)] overflow-hidden bg-[var(--bg-card)]">
                <button
                  type="button"
                  onClick={() => setViewMode('kanban')}
                  aria-label="Kanban view"
                  className={`h-[36px] w-[38px] flex items-center justify-center cursor-pointer ${viewMode === 'kanban' ? 'bg-[#FCE7F3] text-[#DB1577]' : 'text-[var(--text-secondary)]'}`}
                >
                  <Kanban className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-label="List view"
                  className={`h-[36px] w-[38px] flex items-center justify-center cursor-pointer ${viewMode === 'list' ? 'bg-[#FCE7F3] text-[#DB1577]' : 'text-[var(--text-secondary)]'}`}
                >
                  <List className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {viewMode === 'kanban' ? (
            <div className="flex gap-3.5 overflow-x-auto pb-4 items-start nx-scroll min-h-[460px]">
              {stages.map((stage) => {
                const cards = filteredApplicants.filter((a) => a.stage === stage.name);
                const isOver = dragOverStage === stage.name;
                if (stage.folded) {
                  return (
                    <button
                      key={stage.id}
                      type="button"
                      onClick={() => persistStages(stages.map((s) => (s.id === stage.id ? { ...s, folded: false } : s)))}
                      className="shrink-0 w-12 min-h-[360px] rounded-[12px] border border-[var(--border-primary)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] flex flex-col items-center py-4 gap-3 cursor-pointer"
                      title={`Unfold ${stage.name}`}
                    >
                      <span className="px-1.5 py-0.5 rounded bg-[var(--bg-secondary)] text-[11px] font-bold text-[var(--text-primary)]">{cards.length}</span>
                      <span className="[writing-mode:vertical-rl] rotate-180 text-[12px] font-bold text-[var(--text-secondary)] tracking-wide">
                        {stage.name}
                      </span>
                    </button>
                  );
                }

                return (
                  <div
                    key={stage.id}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverStage !== stage.name) setDragOverStage(stage.name);
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget)) {
                        setDragOverStage((prev) => (prev === stage.name ? null : prev));
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const droppedId = Number(e.dataTransfer.getData('text/plain') || draggingId);
                      setDragOverStage(null);
                      setDraggingId(null);
                      if (droppedId) moveApplicantStage(droppedId, stage.name);
                    }}
                    className={`shrink-0 w-[258px] rounded-[12px] p-2.5 transition-colors duration-100 min-h-[420px] ${
                      isOver
                        ? 'bg-[#FCE7F3]/50 ring-2 ring-[#DB1577]/45'
                        : 'bg-[var(--bg-secondary)]/55'
                    }`}
                  >
                    {/* Column Header */}
                    <div className="mb-2.5 px-1 space-y-1.5 relative">
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-bold text-[13.5px] text-[var(--text-primary)] truncate">{stage.name}</span>
                          <span className="px-1.5 py-0.5 rounded-[6px] bg-[var(--bg-card)] border border-[var(--border-primary)] text-[11px] font-bold text-[var(--text-primary)] shrink-0">
                            {cards.length}
                          </span>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setNewApp((p) => ({ ...p, stage: stage.name }));
                              setNewModalOpen(true);
                            }}
                            title={`Add applicant to ${stage.name}`}
                            className="p-1 rounded hover:bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[#DB1577] cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setStageMenuId(stageMenuId === stage.id ? null : stage.id);
                            }}
                            title="Stage settings"
                            className="p-1 rounded hover:bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            <Settings className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Thin Colored Stage Progress Bar */}
                      <div className="h-[3px] w-full rounded-full overflow-hidden bg-[var(--border-primary)]">
                        <div className="h-full rounded-full w-full" style={{ backgroundColor: stage.color || '#DB1577' }} />
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)] truncate">{stage.description || `${cards.length} candidate(s)`}</div>

                      {stageMenuId === stage.id && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="absolute right-0 top-7 w-40 bg-[var(--bg-modal)] border border-[var(--border-primary)] rounded-[10px] shadow-[var(--shadow-overlay)] py-1 z-30 text-[12.5px]"
                        >
                          <button type="button" onClick={() => { persistStages(stages.map((s) => (s.id === stage.id ? { ...s, folded: true } : s))); setStageMenuId(null); }} className="w-full text-left px-3 py-1.5 hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer">Fold</button>
                          <button type="button" onClick={() => { setStageModal({ mode: 'edit', stage: { ...stage } }); setStageMenuId(null); }} className="w-full text-left px-3 py-1.5 hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer">Edit Stage</button>
                          <button type="button" onClick={() => { setStageModal({ mode: 'add', stage: { id: `stage_${Date.now()}`, name: '', sequence: stages.length + 1, color: '#DB1577', description: '', folded: false, is_hired_stage: false } }); setStageMenuId(null); }} className="w-full text-left px-3 py-1.5 hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer">Add Stage</button>
                        </div>
                      )}
                    </div>

                    {/* Cards */}
                    <div className="space-y-2.5">
                      {cards.map((a, i) => {
                        const m = metaMap[String(a.id)] || {};
                        const isHired = Boolean(m.hired || stage.is_hired_stage);
                        const isRefused = Boolean(m.refused);
                        const rating = Number(m.rating || 0);
                        const tagText = (Array.isArray(m.tags) && m.tags[0]) || a.country_code || 'General';
                        const tone = TAG_TONES[(a.id + i) % TAG_TONES.length];

                        return (
                          <div
                            key={a.id}
                            draggable
                            onDragStart={(e) => {
                              setDraggingId(a.id);
                              e.dataTransfer.setData('text/plain', String(a.id));
                              e.dataTransfer.effectAllowed = 'move';
                            }}
                            onDragEnd={() => {
                              setDraggingId(null);
                              setDragOverStage(null);
                            }}
                            onClick={() => openApplicant(a)}
                            className={`relative bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-[10px] p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] cursor-grab active:cursor-grabbing transition-transform duration-120 hover:border-[#DB1577]/60 ${
                              draggingId === a.id ? 'opacity-45 scale-[0.98]' : ''
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="font-bold text-[13.5px] text-[var(--text-primary)] leading-snug flex flex-wrap items-center gap-1.5">
                                <span>{a.partner_name}</span>
                                {isHired && !isRefused && (
                                  <span className="px-1.5 py-0.5 rounded bg-[#DCFCE7] text-[#15803D] text-[10px] font-bold">Hired</span>
                                )}
                                {isRefused && (
                                  <span className="px-1.5 py-0.5 rounded bg-[#FEE2E2] text-[#DC2626] text-[10px] font-bold">Refused</span>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setCardMenuId(cardMenuId === a.id ? null : a.id);
                                }}
                                aria-label="Card actions"
                                className="p-0.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] shrink-0 cursor-pointer"
                              >
                                <MoreHorizontal className="w-4 h-4" />
                              </button>
                            </div>

                            <div className="text-[12px] text-[var(--text-secondary)] mt-0.5 truncate">{a.job_name}</div>

                            <div className="mt-2 flex flex-wrap gap-1.5">
                              <span
                                className="px-2 py-0.5 rounded-[6px] text-[11px] font-semibold"
                                style={{ backgroundColor: tone.bg, color: tone.text }}
                              >
                                {tagText}
                              </span>
                            </div>

                            {/* Bottom Row: 3-star rating + activity indicator + avatar */}
                            <div className="mt-3 flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <div className="flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
                                  {[1, 2, 3].map((st) => (
                                    <button
                                      key={st}
                                      type="button"
                                      onClick={() => setCardRating(a.id, rating === st ? 0 : st)}
                                      className="cursor-pointer p-0"
                                      title={`Rate ${st} star(s)`}
                                    >
                                      <Star
                                        className="w-3.5 h-3.5"
                                        fill={st <= rating ? '#F59E0B' : 'none'}
                                        stroke={st <= rating ? '#F59E0B' : '#94A3B8'}
                                      />
                                    </button>
                                  ))}
                                </div>
                                <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                                  <Clock className="w-3 h-3" /> {a.source || 'Direct'}
                                </span>
                              </div>
                              <div
                                className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 border border-white"
                                style={{ backgroundColor: tone.bg, color: tone.text }}
                              >
                                {getInitials(a.partner_name)}
                              </div>
                            </div>

                            {/* Three-Dot Action Menu */}
                            {cardMenuId === a.id && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="absolute right-2 top-8 w-44 bg-[var(--bg-modal)] border border-[var(--border-primary)] rounded-[10px] shadow-[var(--shadow-overlay)] py-1 z-30 text-[12px]"
                              >
                                <button type="button" onClick={() => { openApplicant(a); setCardMenuId(null); }} className="w-full text-left px-3 py-1.5 hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer">Open applicant</button>
                                <div className="px-3 py-1 text-[10px] font-bold uppercase text-[var(--text-secondary)]">Move to</div>
                                {stages.filter((s) => s.name !== a.stage).map((s) => (
                                  <button
                                    key={s.id}
                                    type="button"
                                    onClick={() => {
                                      moveApplicantStage(a.id, s.name);
                                      setCardMenuId(null);
                                    }}
                                    className="w-full text-left px-3 py-1 hover:bg-[var(--bg-hover)] text-[var(--text-primary)] truncate cursor-pointer"
                                  >
                                    → {s.name}
                                  </button>
                                ))}
                                <div className="border-t border-[var(--border-primary)] my-1" />
                                {!isRefused ? (
                                  <button type="button" onClick={() => { setRefuseTarget(a); setCardMenuId(null); }} className="w-full text-left px-3 py-1.5 hover:bg-[var(--danger-soft)] text-[#DC2626] cursor-pointer">Refuse</button>
                                ) : (
                                  <button type="button" onClick={() => { handleRestore(a); setCardMenuId(null); }} className="w-full text-left px-3 py-1.5 hover:bg-[var(--bg-hover)] text-[#16A34A] cursor-pointer">Restore</button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* List View */
            <div className="rounded-[14px] bg-[var(--bg-card)] border border-[var(--border-primary)] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[13.5px]">
                  <thead className="bg-[var(--bg-table-header)] text-[12px] font-semibold text-[var(--text-secondary)]">
                    <tr>
                      <th className="px-5 py-3">Applicant</th>
                      <th className="px-4 py-3">Job Position</th>
                      <th className="px-4 py-3">Stage</th>
                      <th className="px-4 py-3">Source</th>
                      <th className="px-4 py-3">Rating</th>
                      <th className="px-5 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-primary)]">
                    {filteredApplicants.map((a) => {
                      const m = metaMap[String(a.id)] || {};
                      return (
                        <tr key={a.id} onClick={() => openApplicant(a)} className="hover:bg-[var(--bg-hover)] cursor-pointer">
                          <td className="px-5 py-3 font-bold text-[var(--text-primary)]">{a.partner_name}</td>
                          <td className="px-4 py-3 text-[var(--text-secondary)]">{a.job_name}</td>
                          <td className="px-4 py-3">
                            <span className="px-2 py-0.5 rounded-[6px] text-[11.5px] font-semibold bg-[var(--bg-secondary)] text-[var(--text-primary)]">{a.stage}</span>
                          </td>
                          <td className="px-4 py-3 text-[var(--text-secondary)]">{a.source}</td>
                          <td className="px-4 py-3 text-[#F59E0B]">{'★'.repeat(m.rating || 0)}{'☆'.repeat(Math.max(0, 3 - (m.rating || 0)))}</td>
                          <td className="px-5 py-3">
                            {m.refused ? <span className="text-[#DC2626] font-semibold text-[12px]">Refused</span> : m.hired ? <span className="text-[#16A34A] font-semibold text-[12px]">Hired</span> : <span className="text-[var(--text-secondary)] text-[12px]">Active</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* JOB POSITIONS */}
      {subTab === 'jobs' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {(data?.jobs || []).map((j) => (
            <div key={j.id} className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-[14px] p-5 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-bold text-[15px] text-[var(--text-primary)] flex items-center gap-2">
                  <Briefcase className="w-4 h-4 text-[#DB1577]" /> {j.name}
                </h3>
                <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-[var(--bg-secondary)] text-[var(--text-secondary)]">
                  {j.no_of_recruitment || 1} open
                </span>
              </div>
              <div className="text-[12.5px] text-[var(--text-secondary)]">{j.location || 'Multi-region'}</div>
              <div className="text-[12px] font-semibold text-[#DB1577]">
                {applicants.filter((a) => a.job_name === j.name).length} applicant(s)
              </div>
            </div>
          ))}
        </div>
      )}

      {/* REPORTING */}
      {subTab === 'reporting' && (
        <div className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-[14px] p-6 space-y-4">
          <h3 className="font-bold text-[16px] text-[var(--text-primary)]">Pipeline Breakdown by Stage</h3>
          <div className="space-y-3">
            {stages.map((s) => {
              const cnt = applicants.filter((a) => a.stage === s.name).length;
              const pct = applicants.length > 0 ? Math.round((cnt / applicants.length) * 100) : 0;
              return (
                <div key={s.id} className="space-y-1">
                  <div className="flex justify-between text-[13px]">
                    <span className="font-semibold text-[var(--text-primary)]">{s.name}</span>
                    <span className="text-[var(--text-secondary)] tabular-nums">{cnt} ({pct}%)</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[var(--bg-secondary)] overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${Math.max(pct, cnt > 0 ? 4 : 0)}%`, backgroundColor: s.color || '#DB1577' }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* CONFIGURATION */}
      {subTab === 'config' && (
        <div className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-[14px] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-[16px] text-[var(--text-primary)]">Configurable Pipeline Stages</h3>
            <button
              type="button"
              onClick={() => setStageModal({ mode: 'add', stage: { id: `stage_${Date.now()}`, name: '', sequence: stages.length + 1, color: '#DB1577', description: '', folded: false, is_hired_stage: false } })}
              className="px-3.5 py-2 rounded-[10px] bg-[#DB1577] text-white text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add Stage
            </button>
          </div>
          <div className="divide-y divide-[var(--border-primary)] border border-[var(--border-primary)] rounded-[12px] overflow-hidden">
            {stages.map((s) => (
              <div key={s.id} className="px-4 py-3 flex items-center justify-between gap-3 bg-[var(--bg-card)]">
                <div className="flex items-center gap-3">
                  <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: s.color || '#DB1577' }} />
                  <div>
                    <div className="font-bold text-[13.5px] text-[var(--text-primary)]">{s.name}</div>
                    <div className="text-[12px] text-[var(--text-secondary)]">{s.description || '—'}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {s.is_hired_stage && <span className="px-2 py-0.5 rounded bg-[#DCFCE7] text-[#15803D] text-[11px] font-bold">Hired</span>}
                  <button
                    type="button"
                    onClick={() => setStageModal({ mode: 'edit', stage: { ...s } })}
                    className="px-3 py-1 rounded-[8px] border border-[var(--border-primary)] text-[12px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    Edit
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Applicant Form Drawer */}
      {selectedApp && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-black/40" onClick={() => setSelectedApp(null)} />
          <div className="relative z-10 w-full max-w-xl h-full bg-[var(--bg-modal)] border-l border-[var(--border-primary)] shadow-[var(--shadow-overlay)] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-[var(--border-primary)] flex items-start justify-between gap-3">
              <div>
                <h3 className="text-[18px] font-bold text-[var(--text-primary)]">{selectedApp.partner_name}</h3>
                <div className="text-[12.5px] text-[var(--text-secondary)]">{selectedApp.job_name}</div>
              </div>
              <button type="button" onClick={() => setSelectedApp(null)} className="p-1.5 rounded-[8px] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Clickable Stage Status Bar */}
            <div className="px-6 py-2.5 border-b border-[var(--border-primary)] flex gap-1.5 overflow-x-auto no-scrollbar bg-[var(--bg-secondary)]/50">
              {stages.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => moveApplicantStage(selectedApp.id, st.name)}
                  className={`px-2.5 py-1 rounded-[8px] text-[11.5px] font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedApp.stage === st.name ? 'bg-[#DB1577] text-white' : 'bg-[var(--bg-card)] border border-[var(--border-primary)] text-[var(--text-secondary)]'
                  }`}
                >
                  {st.name}
                </button>
              ))}
            </div>

            {/* Top Action Bar */}
            <div className="px-6 py-3 border-b border-[var(--border-primary)] flex flex-wrap gap-2">
              {stageByName(selectedApp.stage)?.is_hired_stage || metaMap[String(selectedApp.id)]?.hired ? (
                <button type="button" onClick={() => handleHire(selectedApp)} className="px-3.5 py-1.5 rounded-[8px] bg-[#16A34A] text-white text-[12.5px] font-bold inline-flex items-center gap-1.5 cursor-pointer">
                  <UserCheck className="w-4 h-4" /> Create Employee
                </button>
              ) : null}
              {!metaMap[String(selectedApp.id)]?.refused ? (
                <button type="button" onClick={() => setRefuseTarget(selectedApp)} className="px-3.5 py-1.5 rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] text-[#DC2626] text-[12.5px] font-bold cursor-pointer">
                  Refuse
                </button>
              ) : (
                <button type="button" onClick={() => handleRestore(selectedApp)} className="px-3.5 py-1.5 rounded-[8px] bg-[#16A34A] text-white text-[12.5px] font-bold inline-flex items-center gap-1 cursor-pointer">
                  <RotateCcw className="w-3.5 h-3.5" /> Restore
                </button>
              )}
              <div className="ml-auto flex gap-2 text-[12.5px] font-bold">
                <button type="button" onClick={() => setFormTab('details')} className={`px-3 py-1 rounded ${formTab === 'details' ? 'bg-[var(--bg-selected)] text-[var(--text-link)]' : 'text-[var(--text-secondary)]'} cursor-pointer`}>Details</button>
                <button type="button" onClick={() => setFormTab('history')} className={`px-3 py-1 rounded ${formTab === 'history' ? 'bg-[var(--bg-selected)] text-[var(--text-link)]' : 'text-[var(--text-secondary)]'} cursor-pointer`}>Stage History</button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto nx-scroll p-6 space-y-4">
              {formTab === 'details' ? (
                <div className="grid sm:grid-cols-2 gap-3.5 text-[13px]">
                  <label className="space-y-1">
                    <span className="font-semibold text-[var(--text-secondary)]">Applicant Name</span>
                    <input value={editForm.partner_name || ''} onChange={(e) => setEditForm({ ...editForm, partner_name: e.target.value })} className="w-full px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-[var(--text-secondary)]">Job Position</span>
                    <input value={editForm.job_name || ''} onChange={(e) => setEditForm({ ...editForm, job_name: e.target.value })} className="w-full px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-[var(--text-secondary)]">Email</span>
                    <input value={editForm.email_from || ''} onChange={(e) => setEditForm({ ...editForm, email_from: e.target.value })} className="w-full px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-[var(--text-secondary)]">Mobile</span>
                    <input value={editForm.phone || ''} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} className="w-full px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-[var(--text-secondary)]">Expected Salary</span>
                    <input type="number" value={editForm.salary_expected || 0} onChange={(e) => setEditForm({ ...editForm, salary_expected: Number(e.target.value) })} className="w-full px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-[var(--text-secondary)]">Proposed Salary</span>
                    <input type="number" value={editForm.proposed_salary || 0} onChange={(e) => setEditForm({ ...editForm, proposed_salary: Number(e.target.value) })} className="w-full px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-[var(--text-secondary)]">Interview Date</span>
                    <input type="date" value={editForm.interview_date || ''} onChange={(e) => setEditForm({ ...editForm, interview_date: e.target.value })} className="w-full px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-[var(--text-secondary)]">Tags (comma separated)</span>
                    <input value={editForm.tags || ''} onChange={(e) => setEditForm({ ...editForm, tags: e.target.value })} placeholder="Python, Senior" className="w-full px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]" />
                  </label>
                  <label className="space-y-1 sm:col-span-2">
                    <span className="font-semibold text-[var(--text-secondary)]">Interview Feedback &amp; Notes</span>
                    <textarea rows={4} value={editForm.notes || ''} onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })} className="w-full px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]" />
                  </label>
                </div>
              ) : (
                <div className="space-y-2.5 text-[13px]">
                  {(metaMap[String(selectedApp.id)]?.history || []).length === 0 ? (
                    <div className="text-[var(--text-secondary)]">No stage transitions recorded yet.</div>
                  ) : (metaMap[String(selectedApp.id)]?.history || []).map((h, i) => (
                    <div key={i} className="p-3 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-secondary)]/50 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-[var(--text-secondary)]">{h.from_stage}</span>
                        <span className="mx-1.5">→</span>
                        <span className="font-bold text-[var(--text-primary)]">{h.to_stage}</span>
                      </div>
                      <span className="text-[11px] font-mono text-[var(--text-secondary)]">{String(h.at || '').slice(0, 16).replace('T', ' ')}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {formTab === 'details' && (
              <div className="px-6 py-3.5 border-t border-[var(--border-primary)] flex justify-end gap-2">
                <button type="button" onClick={() => setSelectedApp(null)} className="px-4 py-2 rounded-[10px] border border-[var(--border-primary)] text-[13px] font-semibold text-[var(--text-primary)] cursor-pointer">Close</button>
                <button type="button" onClick={saveApplicantDetails} className="px-4 py-2 rounded-[10px] bg-[#DB1577] hover:bg-[#BE1266] text-white text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer">
                  <CheckCircle2 className="w-4 h-4" /> Save Changes
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* New Applicant Modal */}
      {newModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <form onSubmit={handleCreateApplicant} className="w-full max-w-md bg-[var(--bg-modal)] border border-[var(--border-primary)] rounded-[16px] p-6 space-y-3.5 text-[13px]">
            <div className="flex justify-between items-center">
              <h3 className="text-[16px] font-bold text-[var(--text-primary)]">New Applicant</h3>
              <button type="button" onClick={() => setNewModalOpen(false)} className="text-[var(--text-secondary)] cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <input required placeholder="Full Name" value={newApp.partner_name} onChange={(e) => setNewApp({ ...newApp, partner_name: e.target.value })} className="w-full px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]" />
            <input required placeholder="Job Position" value={newApp.job_name} onChange={(e) => setNewApp({ ...newApp, job_name: e.target.value })} className="w-full px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]" />
            <input placeholder="Email" value={newApp.email_from} onChange={(e) => setNewApp({ ...newApp, email_from: e.target.value })} className="w-full px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]" />
            <input placeholder="Phone" value={newApp.phone} onChange={(e) => setNewApp({ ...newApp, phone: e.target.value })} className="w-full px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]" />
            <select value={newApp.stage} onChange={(e) => setNewApp({ ...newApp, stage: e.target.value })} className="w-full px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]">
              {stages.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
            </select>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setNewModalOpen(false)} className="px-4 py-2 rounded-[10px] border border-[var(--border-primary)] font-semibold text-[var(--text-primary)] cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-[10px] bg-[#DB1577] text-white font-bold cursor-pointer">Create</button>
            </div>
          </form>
        </div>
      )}

      {/* Refusal Wizard Modal */}
      {refuseTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-md bg-[var(--bg-modal)] border border-[var(--border-primary)] rounded-[16px] p-6 space-y-4 text-[13px]">
            <h3 className="text-[16px] font-bold text-[var(--text-primary)]">Refuse {refuseTarget.partner_name}</h3>
            <select value={refuseReason} onChange={(e) => setRefuseReason(e.target.value)} className="w-full px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]">
              {REFUSAL_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
            <textarea rows={3} value={refuseNotes} onChange={(e) => setRefuseNotes(e.target.value)} placeholder="Additional notes…" className="w-full px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRefuseTarget(null)} className="px-4 py-2 rounded-[10px] border border-[var(--border-primary)] font-semibold text-[var(--text-primary)] cursor-pointer">Cancel</button>
              <button type="button" onClick={confirmRefuse} className="px-4 py-2 rounded-[10px] bg-[#DC2626] text-white font-bold cursor-pointer">Confirm Refusal</button>
            </div>
          </div>
        </div>
      )}

      {/* Stage Edit / Add Modal */}
      {stageModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-md bg-[var(--bg-modal)] border border-[var(--border-primary)] rounded-[16px] p-6 space-y-3.5 text-[13px]">
            <h3 className="text-[16px] font-bold text-[var(--text-primary)]">{stageModal.mode === 'add' ? 'Add Stage' : 'Edit Stage'}</h3>
            <input placeholder="Stage Name" value={stageModal.stage.name} onChange={(e) => setStageModal({ ...stageModal, stage: { ...stageModal.stage, name: e.target.value } })} className="w-full px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]" />
            <input placeholder="Description" value={stageModal.stage.description} onChange={(e) => setStageModal({ ...stageModal, stage: { ...stageModal.stage, description: e.target.value } })} className="w-full px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]" />
            <div className="flex items-center gap-3">
              <label className="text-[var(--text-secondary)] font-semibold">Color</label>
              <input type="color" value={stageModal.stage.color || '#DB1577'} onChange={(e) => setStageModal({ ...stageModal, stage: { ...stageModal.stage, color: e.target.value } })} className="w-10 h-8 rounded cursor-pointer" />
              <label className="flex items-center gap-1.5 ml-auto text-[var(--text-primary)] cursor-pointer">
                <input type="checkbox" checked={Boolean(stageModal.stage.is_hired_stage)} onChange={(e) => setStageModal({ ...stageModal, stage: { ...stageModal.stage, is_hired_stage: e.target.checked } })} className="accent-[#DB1577]" />
                Hired Stage
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setStageModal(null)} className="px-4 py-2 rounded-[10px] border border-[var(--border-primary)] font-semibold text-[var(--text-primary)] cursor-pointer">Cancel</button>
              <button
                type="button"
                onClick={() => {
                  const s = stageModal.stage;
                  if (!s.name.trim()) return;
                  const next = stageModal.mode === 'add'
                    ? [...stages, s]
                    : stages.map((x) => (x.id === s.id ? s : x));
                  persistStages(next);
                  setStageModal(null);
                }}
                className="px-4 py-2 rounded-[10px] bg-[#DB1577] text-white font-bold cursor-pointer"
              >
                Save Stage
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
