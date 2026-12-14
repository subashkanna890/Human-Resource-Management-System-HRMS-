import Logo from './Logo';
import ForgotPassword from './ForgotPassword';
import React, { useState } from 'react';
import {
  Users, Clock, CalendarDays, Wallet, Smartphone, ShieldCheck,
  Briefcase, MapPin, ArrowRight, ArrowLeft, CheckCircle2, X,
  Plus, Minus, Receipt, Timer, Building2, MessageSquare,
} from 'lucide-react';
import { api } from '../api';
import { Button, Field, Input, Modal } from './ui';

const ORG_MODULES = [
  {
    id: 'people',
    icon: Users,
    title: 'People & Org',
    sub: '360° profiles, skills & visas',
    detail: 'Maintain unified employee directories across India, Oman, Saudi Arabia, and the UAE with contracts, visa/iqama tracking, and reporting hierarchies.',
  },
  {
    id: 'attendance',
    icon: Clock,
    title: 'Attendance & Biometrics',
    sub: 'ZKTeco, Suprema, Hikvision',
    detail: 'Sync biometric terminals and mobile GPS check-ins in real time with automated shift schedules, break tracking, and overtime rules.',
  },
  {
    id: 'timeoff',
    icon: CalendarDays,
    title: 'Time Off & Holidays',
    sub: 'Multi-level approvals & accrual',
    detail: 'Country-specific leave policies, optional public holidays, half-day requests, and two-stage manager validation with full audit chatter.',
  },
  {
    id: 'payroll',
    icon: Wallet,
    title: 'Payroll & Statutory',
    sub: 'EPF, SPF, GOSI, GPSSA & WPS',
    detail: 'Run compliant monthly payroll across 4 currencies with automated statutory deductions, tax/TDS, EOSB gratuity, and bank-ready WPS SIF/CSV exports.',
  },
  {
    id: 'recruitment',
    icon: Briefcase,
    title: 'Recruitment Pipeline',
    sub: 'Kanban stages & career portal',
    detail: 'Publish open roles on your public careers portal and drag-and-drop candidates seamlessly from initial application to signed contract.',
  },
  {
    id: 'expenses',
    icon: Receipt,
    title: 'Expenses & Claims',
    sub: 'Multi-currency reimbursements',
    detail: 'Capture employee expense claims, attach receipts, enforce approval workflows, and sync approved reimbursements directly into payroll.',
  },
  {
    id: 'timesheets',
    icon: Timer,
    title: 'Timesheets & Fleet',
    sub: 'Project hours & company vehicles',
    detail: 'Track billable project hours, manage fleet assignments, and connect operational time entries to monthly payroll runs.',
  },
  {
    id: 'next',
    icon: Building2,
    title: 'Next entity',
    sub: 'Growth, without re-platforming',
    detail: 'Onboard new subsidiaries, legal entities, and country payroll rules onto the same unified aixohr backbone in minutes.',
    dashed: true,
  },
];

const WORKFLOWS = [
  {
    id: 'uae-wps',
    title: 'UAE GPSSA & WPS SIF',
    desc: 'Automated UAE payroll calculation with GPSSA pension for nationals, gratuity/DEWS for expats, and Central Bank WPS SIF export.',
    steps: [
      { title: 'Work entries synced', sub: 'Attendance & overtime locked' },
      { title: 'GPSSA / EOSB calculated', sub: 'National & expat rules applied' },
      { title: 'Payslips validated', sub: 'AED net pay approved & locked' },
      { title: 'WPS SIF exported', sub: 'Bank-ready file & audit trail' },
    ],
  },
  {
    id: 'ksa-gosi',
    title: 'Saudi GOSI & Qiwa',
    desc: 'End-to-end KSA statutory compliance covering GOSI 9% + SANED 0.75% + occupational hazard, Iqama expiry alerts, and Saudisation.',
    steps: [
      { title: 'Contract & Iqama verified', sub: 'Qiwa & residency status active' },
      { title: 'GOSI & SANED computed', sub: 'Saudi vs expat rates split' },
      { title: 'Mudad payroll checked', sub: 'SAR allowances & deductions' },
      { title: 'WPS file generated', sub: 'Every submission on record' },
    ],
  },
  {
    id: 'in-epf',
    title: 'India EPF, ESI & TDS',
    desc: 'Full Indian statutory engine handling EPF 12%, ESI 0.75%/3.25%, Professional Tax, LWF, and Income Tax TDS.',
    steps: [
      { title: 'Attendance & leave closed', sub: 'Half-days & LOP reconciled' },
      { title: 'EPF, ESI & TDS applied', sub: 'Statutory ceilings enforced' },
      { title: 'Payslip & Form 16 data', sub: 'INR breakdown generated' },
      { title: 'Bank payout locked', sub: 'Locked register & audit log' },
    ],
  },
  {
    id: 'om-spf',
    title: 'Oman SPF & Gratuity',
    desc: 'Built for Oman Social Protection Fund (SPF) contributions, Omani vs expat savings schemes, and end-of-service benefits.',
    steps: [
      { title: 'Employee class checked', sub: 'Omani national or expat' },
      { title: 'SPF contribution run', sub: 'Employee & employer shares' },
      { title: 'OMR register reviewed', sub: 'Net salary & EOSB accrued' },
      { title: 'WPS bank CSV exported', sub: 'Ready for local clearing' },
    ],
  },
  {
    id: 'leave-flow',
    title: 'Multi-Level Leave Flow',
    desc: 'Structured leave requests with automatic balance checks, 1st-level manager approval, HR validation, and full chatter history.',
    steps: [
      { title: 'Request submitted', sub: 'Web or Flutter Mobile ESS' },
      { title: '1st Manager approval', sub: 'Team coverage verified' },
      { title: 'HR final validation', sub: 'Deducted from allocation' },
      { title: 'Payroll entry synced', sub: 'Reflected in monthly run' },
    ],
  },
];

const HERO_BAR_COLORS = [
  'bg-[var(--brand-magenta)]',
  'bg-[var(--brand-orange)]',
  'bg-[var(--brand-gold)]',
  'bg-[var(--brand-magenta)]',
];

export default function OdooWebsitePortal({ jobs = [], onLoginSuccess }) {
  const [showLogin, setShowLogin] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [forgot, setForgot] = useState(false);
  const [applyJob, setApplyJob] = useState(null);
  const [applicantName, setApplicantName] = useState('');
  const [applicantEmail, setApplicantEmail] = useState('');
  const [appliedMsg, setAppliedMsg] = useState('');
  const [activeOrg, setActiveOrg] = useState(ORG_MODULES[0]);
  const [activeFlowIdx, setActiveFlowIdx] = useState(0);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    try {
      const res = await api.login(email, password);
      onLoginSuccess(res.user);
    } catch (err) {
      setLoginError(err.message);
    }
  };

  const handleApply = async (e) => {
    e.preventDefault();
    if (!applyJob || !applicantName.trim()) return;
    await api.createApplicant({
      partner_name: applicantName,
      email_from: applicantEmail,
      job_name: applyJob.name,
      company_id: applyJob.company_id || 1,
      source: 'Website Careers',
    });
    setAppliedMsg(`Application submitted for ${applyJob.name}!`);
    setApplicantName('');
    setApplicantEmail('');
    setTimeout(() => {
      setApplyJob(null);
      setAppliedMsg('');
    }, 1800);
  };

  const activeFlow = WORKFLOWS[activeFlowIdx];
  const progressPct = ((activeFlowIdx + 1) / WORKFLOWS.length) * 100;

  return (
    <div className="ax-landing-light min-h-screen bg-[var(--bg)] text-[var(--ink)] font-sans selection:bg-[var(--brand-magenta)] selection:text-white">
      {/* Sticky Minimalist Header */}
      <header className="sticky top-0 z-30 bg-[var(--bg)]/95 backdrop-blur border-b border-[var(--border)]">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 h-20 flex items-center justify-between gap-6">
          <div className="flex flex-col items-start leading-none">
            <Logo variant="full" height={36} surface="light" />
            <span className="text-[10px] font-bold tracking-[0.22em] text-[var(--text-muted)] uppercase mt-1 pl-0.5">
              PEOPLE · PAYROLL · COMPLIANCE
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-8 text-[15px] font-bold text-[var(--ink)]">
            {[
              { href: '#platform', label: 'Platform' },
              { href: '#workflows', label: 'Workflows' },
              { href: '#compliance', label: 'Compliance' },
              { href: '#careers', label: 'Careers' },
            ].map((nav) => (
              <a
                key={nav.href}
                href={nav.href}
                className="relative py-1 text-[var(--ink)] hover:text-[var(--brand-magenta)] transition-colors after:content-[''] after:absolute after:left-0 after:bottom-0 after:w-0 after:h-[2px] after:bg-[var(--brand-magenta)] hover:after:w-full after:transition-all"
              >
                {nav.label}
              </a>
            ))}
          </nav>

          <Button variant="secondary" onClick={() => setShowLogin(true)}>
            <ShieldCheck className="w-4 h-4 text-[var(--brand-magenta)]" strokeWidth={2} />
            Sign In
          </Button>
        </div>
      </header>

      {/* Section 1: Hero (matches aixohr Home.png) */}
      <section className="relative overflow-hidden bg-[var(--bg)] border-b border-[var(--border)]">
        <div className="relative max-w-[1320px] mx-auto px-5 sm:px-8 py-14 lg:py-24 grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center px-3.5 py-1.5 bg-[var(--brand-gold)] text-[#111111] text-[12px] font-extrabold uppercase tracking-[0.06em] rounded-[var(--radius-pill)]">
                4-Country Suite
              </span>
              <span className="text-[13px] font-bold text-[var(--text-muted)] tracking-wide">
                India · Oman · Saudi Arabia · UAE
              </span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-[60px] font-black text-[var(--ink)] tracking-[-0.03em] leading-[1.06]">
              Unified Multi-Country HR &amp; Payroll.{' '}
              <span className="text-[var(--brand-magenta)]">Built for control.</span>
            </h1>

            <p className="text-lg sm:text-[19px] font-semibold text-[var(--text-muted)] leading-[1.6] max-w-xl">
              Manage your entire workforce across borders—from employee onboarding, biometric attendance, and multi-level leave approvals to automated statutory payroll and Flutter Mobile ESS.
            </p>

            <div className="flex flex-wrap gap-3.5 pt-2">
              <Button
                variant="primary"
                size="lg"
                onClick={() => handleLogin('admin@nexushrms.com')}
              >
                Open HR Dashboard <ArrowRight className="w-4 h-4" strokeWidth={2} />
              </Button>
              <Button
                variant="secondary"
                size="lg"
                onClick={() => handleLogin('ess@nexushrms.com')}
              >
                Employee Self-Service
              </Button>
            </div>
          </div>

          {/* Right Hero Warm Proof Panel (#FFF6F0) */}
          <div className="lg:col-span-6">
            <div className="bg-[var(--bg-soft)] border border-[var(--border)] rounded-[24px] p-8 sm:p-10">
              <div className="grid grid-cols-2 gap-x-8 gap-y-10">
                {[
                  { val: '360°', title: 'Employee Profiles', sub: 'Skills, contracts & visa alerts' },
                  { val: '4', title: 'Biometric Protocols', sub: 'ZKTeco, Suprema, Hikvision' },
                  { val: '4+', title: 'Country Payrolls', sub: 'IN · OM · SA · AE statutory' },
                  { val: 'v1', title: 'Flutter Mobile ESS', sub: 'REST API connected live' },
                ].map((stat, idx) => (
                  <div key={stat.title} className="space-y-2.5">
                    <span aria-hidden="true" className={`block w-9 h-1 rounded-full ${HERO_BAR_COLORS[idx]}`} />
                    <div className="text-4xl sm:text-[52px] font-black text-[var(--ink)] tracking-[-0.03em] tabular-nums leading-none pt-1">
                      {stat.val}
                    </div>
                    <div className="text-[16px] font-extrabold text-[var(--ink)] pt-1">{stat.title}</div>
                    <div className="text-[13px] font-semibold text-[var(--text-muted)] leading-snug">{stat.sub}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Interactive Platform Org Chart */}
      <section id="platform" className="relative bg-[var(--bg-subtle)] text-[var(--ink)] py-20 lg:py-24 border-b border-[var(--border)]">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 space-y-10">
          <div className="grid lg:grid-cols-12 gap-6 items-end">
            <div className="lg:col-span-7">
              <h2 className="text-3xl sm:text-4xl lg:text-[44px] font-black text-[var(--ink)] tracking-[-0.025em] leading-[1.08]">
                One platform. Every HR function.
              </h2>
            </div>
            <div className="lg:col-span-5">
              <p className="text-base sm:text-[18px] font-semibold text-[var(--text-muted)] leading-relaxed">
                Select any module below to inspect how aixohr connects workforce operations from hiring to statutory payout.
              </p>
            </div>
          </div>

          {/* Centered Parent Node */}
          <div className="flex flex-col items-center">
            <div className="bg-[var(--bg)] border border-[var(--border)] rounded-[var(--radius-card)] px-8 py-5 min-w-[280px] sm:min-w-[360px] text-center">
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-[var(--brand-magenta)] mr-2 align-middle" />
              <span className="font-extrabold text-lg text-[var(--ink)] tracking-tight">Your workforce</span>
              <div className="text-[13px] font-semibold text-[var(--text-muted)] mt-1">Every department. Every country.</div>
            </div>
            <div className="w-[1px] h-6 bg-[var(--border-strong)]" />
            <div className="w-3/4 h-[1px] bg-[var(--border-strong)] hidden lg:block" />
          </div>

          {/* 4x2 Interactive Org Cards */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {ORG_MODULES.map((mod) => {
              const isActive = activeOrg.id === mod.id;
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => setActiveOrg(mod)}
                  className={`text-left p-6 rounded-[var(--radius-card)] transition-[border-color,background-color,box-shadow] duration-150 relative overflow-hidden cursor-pointer flex flex-col justify-between min-h-[152px] border ${
                    isActive
                      ? 'bg-[var(--bg-soft)] border-[var(--brand-magenta)] shadow-[var(--shadow-hover)]'
                      : mod.dashed
                        ? 'bg-[var(--bg)] border-dashed border-[var(--border-strong)] hover:border-[var(--brand-magenta)]'
                        : 'bg-[var(--bg)] border-[var(--border)] hover:border-[var(--brand-magenta)]'
                  }`}
                >
                  {isActive && <span aria-hidden="true" className="absolute top-0 left-0 right-0 h-1 bg-[var(--brand-magenta)]" />}
                  <div className="flex items-start justify-between gap-3">
                    <div className={`w-10 h-10 rounded-[var(--radius-control)] flex items-center justify-center shrink-0 ${
                      isActive ? 'bg-[#D4147A] text-white' : 'bg-[var(--bg-soft)] text-[var(--brand-magenta)]'
                    }`}>
                      <mod.icon className="w-5 h-5" strokeWidth={1.75} />
                    </div>
                    {isActive ? (
                      <Minus className="w-4 h-4 text-[var(--brand-magenta)] shrink-0 mt-1" strokeWidth={2} />
                    ) : (
                      <Plus className="w-4 h-4 text-[var(--text-muted)] shrink-0 mt-1" strokeWidth={2} />
                    )}
                  </div>
                  <div className="mt-4">
                    <div className="font-extrabold text-[17px] text-[var(--ink)] leading-snug">{mod.title}</div>
                    <div className="text-[13px] font-semibold text-[var(--text-muted)] mt-1">{mod.sub}</div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Detail Panel */}
          <div className="bg-[var(--bg)] border border-[var(--border)] border-l-4 border-l-[var(--brand-magenta)] rounded-[var(--radius-card)] p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-1.5 max-w-3xl">
              <div className="text-[12px] font-extrabold uppercase tracking-[1px] text-[var(--brand-magenta)]">{activeOrg.title}</div>
              <p className="text-[17px] font-semibold text-[var(--ink)] leading-relaxed">{activeOrg.detail}</p>
            </div>
            <button
              type="button"
              onClick={() => handleLogin('admin@nexushrms.com')}
              className="inline-flex items-center gap-2 text-[14px] font-extrabold text-[var(--brand-magenta)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open module in workspace <ArrowRight className="w-4 h-4" strokeWidth={2} />
            </button>
          </div>
        </div>
      </section>

      {/* Section 3: Connected Workflows Carousel */}
      <section id="workflows" className="bg-[var(--bg)] text-[var(--ink)] py-20 lg:py-24 border-b border-[var(--border)]">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 space-y-12">
          <div className="grid lg:grid-cols-12 gap-6 items-end">
            <div className="lg:col-span-7">
              <h2 className="text-3xl sm:text-4xl lg:text-[44px] font-black text-[var(--ink)] tracking-[-0.025em] leading-[1.08]">
                When HR processes connect, compliance scales.
              </h2>
            </div>
            <div className="lg:col-span-5">
              <p className="text-base sm:text-[18px] font-semibold text-[var(--text-muted)] leading-relaxed">
                Statutory rules, attendance sync, and approval controls running end-to-end inside aixohr.
              </p>
            </div>
          </div>

          <div className="grid lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-3 flex flex-col gap-1">
              {WORKFLOWS.map((wf, idx) => {
                const active = idx === activeFlowIdx;
                return (
                  <button
                    key={wf.id}
                    type="button"
                    onClick={() => setActiveFlowIdx(idx)}
                    className={`relative text-left px-4 min-h-[44px] rounded-[var(--radius-control)] text-[14px] transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--bg-soft)] text-[var(--brand-magenta)] font-extrabold'
                        : 'text-[var(--text-muted)] font-bold hover:bg-[var(--bg-soft)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {active && <span aria-hidden="true" className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-[var(--brand-magenta)]" />}
                    {wf.title}
                  </button>
                );
              })}
            </div>

            <div className="lg:col-span-9 bg-[var(--bg-soft)] border border-[var(--border)] rounded-[var(--radius-card)] p-7 sm:p-10 flex flex-col justify-between relative overflow-hidden">
              <div className="space-y-8">
                <div>
                  <h3 className="text-2xl sm:text-3xl font-black text-[var(--ink)] tracking-tight">{activeFlow.title}</h3>
                  <p className="text-[15px] font-semibold text-[var(--text-muted)] mt-2 max-w-2xl leading-relaxed">{activeFlow.desc}</p>
                </div>

                <div className="relative pt-2">
                  <div className="hidden md:block absolute top-7 left-6 right-6 border-t border-dashed border-[var(--border-strong)]" />
                  <div className="grid sm:grid-cols-2 md:grid-cols-4 gap-6 relative z-10">
                    {activeFlow.steps.map((st, i) => (
                      <div key={st.title} className="space-y-3">
                        <div className="w-11 h-11 rounded-full bg-[#D4147A] text-white font-extrabold text-sm flex items-center justify-center tabular-nums">
                          {i + 1}
                        </div>
                        <div>
                          <div className="font-extrabold text-[var(--ink)] text-[15px]">{st.title}</div>
                          <div className="text-[13px] font-semibold text-[var(--text-muted)] mt-1 leading-snug">{st.sub}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 mt-10">
                <button
                  type="button"
                  onClick={() => setActiveFlowIdx((i) => (i - 1 + WORKFLOWS.length) % WORKFLOWS.length)}
                  className="w-11 h-11 rounded-full bg-[var(--bg)] border border-[var(--border)] hover:border-[var(--brand-magenta)] flex items-center justify-center text-[var(--ink)] transition-colors cursor-pointer"
                  aria-label="Previous workflow"
                >
                  <ArrowLeft className="w-4 h-4" strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveFlowIdx((i) => (i + 1) % WORKFLOWS.length)}
                  className="w-11 h-11 rounded-full bg-[var(--bg)] border border-[var(--border)] hover:border-[var(--brand-magenta)] flex items-center justify-center text-[var(--ink)] transition-colors cursor-pointer"
                  aria-label="Next workflow"
                >
                  <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
                </button>
              </div>

              <div className="absolute bottom-0 left-0 right-0 h-1 bg-[var(--border)]">
                <div className="h-full bg-[var(--brand-magenta)] transition-all duration-300" style={{ width: `${progressPct}%` }} />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: 4-Country Statutory Compliance */}
      <section id="compliance" className="bg-[var(--bg-subtle)] text-[var(--ink)] py-20 lg:py-24 border-b border-[var(--border)]">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 space-y-10">
          <div className="grid lg:grid-cols-12 gap-6 items-end">
            <div className="lg:col-span-7">
              <h2 className="text-3xl sm:text-4xl lg:text-[44px] font-black text-[var(--ink)] tracking-[-0.025em] leading-[1.08]">
                Built-in 4-country statutory compliance.
              </h2>
            </div>
            <div className="lg:col-span-5">
              <p className="text-base sm:text-[18px] font-semibold text-[var(--text-muted)] leading-relaxed">
                Local labor laws, pension funds, and WPS formats pre-configured for India and GCC operations.
              </p>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              { code: 'IN', name: 'India (INR)', accent: 'bg-[var(--brand-magenta)]', items: ['EPF 12% + ESI 0.75%/3.25%', 'Income Tax (TDS) & PT / LWF', 'Gratuity & Optional Holidays'] },
              { code: 'OM', name: 'Oman (OMR)', accent: 'bg-[var(--brand-orange)]', items: ['Social Protection Fund (SPF)', 'Omani vs Expat Savings', 'WPS Bank File & EOSB'] },
              { code: 'SA', name: 'Saudi Arabia (SAR)', accent: 'bg-[var(--brand-gold)]', items: ['GOSI 9% + SANED 0.75% + 2%', 'Iqama Expiry & Saudisation', 'WPS, Qiwa & Mudad Ready'] },
              { code: 'AE', name: 'UAE (AED)', accent: 'bg-[var(--brand-magenta)]', items: ['GPSSA National Pension', 'Expat Gratuity / DEWS', 'WPS SIF & Emiratisation'] },
            ].map((c) => (
              <div key={c.code} className="relative overflow-hidden bg-[var(--bg)] border border-[var(--border)] rounded-[var(--radius-card)] p-6 flex flex-col justify-between">
                <span aria-hidden="true" className={`absolute top-0 left-0 right-0 h-1 ${c.accent}`} />
                <div className="pt-1">
                  <div className="flex items-center justify-between mb-5 gap-2">
                    <span className="font-extrabold text-[17px] text-[var(--ink)]">{c.name}</span>
                    <span className="text-[11px] font-extrabold px-2.5 py-1 rounded-[var(--radius-pill)] bg-[var(--bg-soft)] text-[var(--brand-magenta)] border border-[var(--border)] tracking-wider">
                      {c.code}
                    </span>
                  </div>
                  <ul className="space-y-2.5 text-[14px] font-semibold text-[var(--text-muted)]">
                    {c.items.map((it) => (
                      <li key={it} className="flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-[var(--success)] shrink-0 mt-0.5" strokeWidth={2} />
                        <span>{it}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 5: Careers / Open Positions */}
      <section id="careers" className="bg-[var(--bg)] text-[var(--ink)] py-20 lg:py-24 border-b border-[var(--border)]">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 space-y-10">
          <div className="grid lg:grid-cols-12 gap-6 items-end">
            <div className="lg:col-span-7">
              <h2 className="text-3xl sm:text-4xl lg:text-[44px] font-black text-[var(--ink)] tracking-[-0.025em] leading-[1.08]">
                Open positions.
              </h2>
            </div>
            <div className="lg:col-span-5">
              <p className="text-base sm:text-[18px] font-semibold text-[var(--text-muted)]">
                Apply directly online — candidates enter the aixohr Recruitment Pipeline immediately.
              </p>
            </div>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
            {jobs.map((job) => (
              <div
                key={job.id}
                className="bg-[var(--bg-soft)] border border-[var(--border)] rounded-[var(--radius-card)] p-6 flex flex-col justify-between hover:border-[var(--brand-magenta)] transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between text-[12px] text-[var(--brand-magenta)] font-extrabold uppercase tracking-wider mb-3">
                    <span className="flex items-center gap-1.5">
                      <Briefcase className="w-3.5 h-3.5" strokeWidth={2} /> {job.no_of_recruitment} Open
                    </span>
                    <span className="flex items-center gap-1.5 text-[var(--text-muted)]">
                      <MapPin className="w-3.5 h-3.5" strokeWidth={2} /> {job.location}
                    </span>
                  </div>
                  <h3 className="font-extrabold text-[var(--ink)] text-xl">{job.name}</h3>
                  <p className="text-[14px] font-semibold text-[var(--text-muted)] mt-2 leading-relaxed">{job.description}</p>
                </div>
                <Button variant="primary" className="mt-6 w-full" onClick={() => setApplyJob(job)}>
                  Apply Now <ArrowRight className="w-4 h-4" strokeWidth={2} />
                </Button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 6: Closing CTA */}
      <section className="bg-[var(--bg-subtle)] text-[var(--ink)] py-20 lg:py-24 border-b border-[var(--border)]">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="h-1.5 w-36 rounded-full" style={{ background: 'var(--brand-gradient)' }} />

            <h2 className="text-4xl sm:text-5xl lg:text-[56px] font-black text-[var(--ink)] tracking-[-0.03em] leading-[1.04]">
              Let&apos;s streamline your workforce.
            </h2>

            <p className="text-lg font-semibold text-[var(--text-muted)] max-w-xl leading-relaxed">
              Launch multi-country HR, attendance, and statutory payroll in one unified system.
            </p>

            <div className="flex flex-wrap gap-3.5 pt-1">
              <Button variant="primary" size="lg" onClick={() => handleLogin('admin@nexushrms.com')}>
                Open HR Dashboard <ArrowRight className="w-4 h-4" strokeWidth={2} />
              </Button>
              <Button variant="secondary" size="lg" onClick={() => setShowLogin(true)}>
                Sign In
              </Button>
            </div>

            <div className="grid sm:grid-cols-3 gap-6 pt-6 border-t border-[var(--border)] text-[14px]">
              <div>
                <div className="text-[12px] font-extrabold uppercase tracking-[1px] text-[var(--text-muted)]">Regions</div>
                <div className="font-extrabold text-[var(--ink)] mt-1">IN · OM · SA · AE</div>
              </div>
              <div>
                <div className="text-[12px] font-extrabold uppercase tracking-[1px] text-[var(--text-muted)]">Mobile API</div>
                <div className="font-extrabold text-[var(--ink)] mt-1">REST v1 Connected</div>
              </div>
              <div>
                <div className="text-[12px] font-extrabold uppercase tracking-[1px] text-[var(--text-muted)]">Platform</div>
                <div className="font-extrabold text-[var(--ink)] mt-1">aixohr Suite</div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="bg-[var(--bg-soft)] border border-[var(--border)] rounded-[24px] p-7 space-y-4">
              <div className="text-[12px] font-extrabold uppercase tracking-[1px] text-[var(--brand-magenta)]">Regional Operations</div>
              {[
                { city: 'India', detail: 'EPF 12% · ESI · TDS · Professional Tax' },
                { city: 'Oman', detail: 'Social Protection Fund (SPF) · WPS' },
                { city: 'Saudi Arabia', detail: 'GOSI · SANED · Qiwa & Mudad' },
                { city: 'UAE', detail: 'GPSSA · Gratuity / DEWS · WPS SIF' },
              ].map((row) => (
                <div key={row.city} className="flex items-center justify-between gap-4 border-b border-[var(--border)] pb-3 last:border-none last:pb-0">
                  <span className="font-extrabold text-[var(--ink)] text-[14px]">{row.city}</span>
                  <span className="text-[12px] font-semibold text-[var(--text-muted)] text-right">{row.detail}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer id="mobile" className="bg-[var(--bg)] text-[var(--text-muted)]">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-[13px] font-semibold">
          <div className="flex items-center gap-3">
            <Logo variant="full" height={24} surface="light" />
            <span className="text-[var(--border-strong)]">|</span>
            <span className="inline-flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 text-[var(--brand-magenta)]" strokeWidth={1.75} />
              Flutter Mobile App REST API v1 Ready
            </span>
          </div>
          <div className="text-[12px] font-semibold text-[var(--text-muted)]">
            aixohr · Multi-Country Enterprise HR &amp; Payroll
          </div>
        </div>
      </footer>

      {/* Floating Quick-Login Launcher (matches aixohr Home.png bottom-right button) */}
      <button
        type="button"
        onClick={() => setShowLogin(true)}
        aria-label="Sign in to aixohr"
        title="Sign in to aixohr"
        className="fixed bottom-5 right-5 z-40 w-12 h-12 rounded-full bg-[#111111] text-[var(--brand-gold)] shadow-[var(--shadow-overlay)] flex items-center justify-center hover:scale-105 transition-transform cursor-pointer"
      >
        <MessageSquare className="w-5 h-5" strokeWidth={1.75} />
      </button>

      {/* Sign In Modal */}
      <Modal
        open={showLogin}
        title="Sign in to aixohr"
        subtitle="Enter your work email or login ID to access your workspace."
        onClose={() => setShowLogin(false)}
        maxWidth="max-w-md"
      >
        {forgot ? (
          <ForgotPassword login={email} onBack={() => setForgot(false)} />
        ) : (
          <form onSubmit={handleLogin} className="p-6 space-y-4">
            <Field label="Work email or login ID">
              <Input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
              />
            </Field>
            <Field label="Password" error={loginError}>
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </Field>
            <Button type="submit" variant="primary" className="w-full">
              Sign In
            </Button>
            <button
              type="button"
              onClick={() => setForgot(true)}
              className="w-full text-[13px] font-bold text-[var(--brand-magenta)] hover:underline cursor-pointer"
            >
              Forgot password?
            </button>
          </form>
        )}
      </Modal>

      {/* Apply Job Modal */}
      <Modal
        open={Boolean(applyJob)}
        title={applyJob ? `Apply: ${applyJob.name}` : ''}
        onClose={() => setApplyJob(null)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleApply} className="p-6 space-y-4">
          {appliedMsg ? (
            <div className="p-4 bg-[var(--success-soft)] border border-[var(--success-border)] text-[var(--success-text)] text-[14px] rounded-[var(--radius-control)] font-bold">
              {appliedMsg}
            </div>
          ) : (
            <>
              <Field label="Full Name">
                <Input required value={applicantName} onChange={(e) => setApplicantName(e.target.value)} />
              </Field>
              <Field label="Email">
                <Input required type="email" value={applicantEmail} onChange={(e) => setApplicantEmail(e.target.value)} />
              </Field>
              <Button type="submit" variant="primary" className="w-full">
                Submit Application
              </Button>
            </>
          )}
        </form>
      </Modal>
    </div>
  );
}
