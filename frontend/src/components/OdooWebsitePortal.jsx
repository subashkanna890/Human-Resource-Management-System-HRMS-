import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowRight, Briefcase, CalendarDays, CheckCircle2, Clock,
  FileText, Fingerprint, MapPin, Menu, Minus, Plus, ShieldCheck,
  Smartphone, Users, Wallet, X,
} from 'lucide-react';
import Logo from './Logo';
import LoginModal from './LoginModal';
import { api } from '../api';
import { Button, Field, Input, Modal } from './ui';
import PayrollFlowVisualizer from './landing/PayrollFlowVisualizer';
import ComplianceWorldMap from './landing/ComplianceWorldMap';
import '../styles/landing.css';

gsap.registerPlugin(ScrollTrigger);

const NAV_LINKS = [
  { href: '#platform', label: 'Platform' },
  { href: '#payroll', label: 'Payroll Engine' },
  { href: '#attendance', label: 'Biometrics' },
  { href: '#compliance', label: 'Compliance' },
  { href: '#careers', label: 'Careers' },
];

const HERO_VIEWS = [
  {
    id: 'payroll',
    label: 'Payroll',
    badge: 'IN · OM · SA · AE',
    headline: 'Multi-Country Statutory Run',
    rows: [
      { title: 'India Entity (INR)', meta: 'EPF · ESI · TDS · PT', tag: 'Ready', tone: 'pink' },
      { title: 'UAE Entity (AED)', meta: 'GPSSA · DEWS · WPS SIF', tag: 'Synced', tone: 'orange' },
      { title: 'Saudi Entity (SAR)', meta: 'GOSI · SANED · Mudad', tag: 'Verified', tone: 'gold' },
    ],
  },
  {
    id: 'biometrics',
    label: 'Biometrics',
    badge: '4 Protocols',
    headline: 'Live Attendance & Shifts',
    rows: [
      { title: 'ZKTeco Terminal', meta: 'ADMS / Push sync active', tag: 'Online', tone: 'pink' },
      { title: 'Suprema BioStar', meta: 'API bridge connected', tag: 'Online', tone: 'orange' },
      { title: 'Hikvision + Mobile GPS', meta: 'Shift & overtime mapped', tag: 'Live', tone: 'gold' },
    ],
  },
  {
    id: 'leave',
    label: 'Leave Flow',
    badge: '2-Stage Review',
    headline: 'Multi-Level Approvals',
    rows: [
      { title: 'Nadia Hassan · Annual Leave', meta: '4 days · Balance verified', tag: 'HR Review', tone: 'orange' },
      { title: 'Vikram Menon · Optional Holiday', meta: '1 day · Policy matched', tag: 'Approved', tone: 'pink' },
      { title: 'Omar Al-Zahrani · Half-Day', meta: '0.5 day · Manager step', tag: 'Pending', tone: 'gold' },
    ],
  },
  {
    id: 'directory',
    label: 'Directory',
    badge: '360° Records',
    headline: 'Workforce Profiles (Sample)',
    rows: [
      { title: 'Aarav Nair · Senior Analyst', meta: 'EMP-1042 · IN Entity', tag: 'Active', tone: 'pink' },
      { title: 'Layla Mansoor · HR Coordinator', meta: 'EMP-2018 · AE Entity', tag: 'Active', tone: 'orange' },
      { title: 'Khalid Al-Harbi · Site Engineer', meta: 'EMP-3081 · SA Entity', tag: 'Visa Alert', tone: 'gold' },
    ],
  },
];

const LIFECYCLE_STEPS = [
  { num: '01', title: 'Profile', detail: '360° employee records with contracts, skills, and entity assignment.' },
  { num: '02', title: 'Punch', detail: 'ZKTeco, Suprema, Hikvision biometric terminals and Flutter GPS check-ins.' },
  { num: '03', title: 'Shift', detail: 'Automated shift schedules, break tracking, and overtime reconciliation.' },
  { num: '04', title: 'Leave', detail: 'Country holidays, accruals, and two-stage manager/HR approval flows.' },
  { num: '05', title: 'Payroll', detail: 'Statutory deductions for EPF, SPF, GOSI, GPSSA, TDS, and EOSB.' },
  { num: '06', title: 'WPS & ESS', detail: 'Bank-ready WPS SIF/CSV exports and instant payslips on Mobile ESS v1.' },
];

const STATS = [
  { key: 'profiles', target: 360, suffix: '°', label: 'Employee Profiles', sub: 'Skills, contracts & visa alerts', animate: true, accent: '#D41473' },
  { key: 'protocols', target: 4, suffix: '', label: 'Biometric Protocols', sub: 'ZKTeco, Suprema, Hikvision', animate: true, accent: '#FF5C16' },
  { key: 'payrolls', target: 4, suffix: '+', label: 'Country Payrolls', sub: 'IN · OM · SA · AE statutory', animate: true, accent: '#FFB800' },
  { key: 'ess', display: 'v1', label: 'Flutter Mobile ESS', sub: 'REST API connected live', animate: false, accent: '#D41473' },
];

const FAQS = [
  {
    q: 'Which countries and statutory frameworks does AixoHR support?',
    a: 'AixoHR ships pre-configured for India (EPF, ESI, TDS, PT, LWF), Oman (SPF, EOSB, WPS), Saudi Arabia (GOSI, SANED, Qiwa, Mudad, Iqama tracking), and UAE (GPSSA, DEWS/gratuity, Emiratisation, WPS SIF).',
  },
  {
    q: 'Which biometric attendance devices connect to AixoHR?',
    a: 'AixoHR supports ZKTeco, Suprema, and Hikvision biometric terminals along with live GPS check-ins through the Flutter Mobile ESS application.',
  },
  {
    q: 'How do multi-level leave approvals work?',
    a: 'Employees submit requests from web or mobile. Balances and optional holidays are checked automatically, then routed to the 1st-level manager for review and HR for final validation with full audit chatter.',
  },
  {
    q: 'Does AixoHR include a mobile app for employees?',
    a: 'Yes. The Flutter Mobile ESS application connects via REST API v1 for attendance check-ins, leave requests, payslip access, and employee profile viewing.',
  },
];

const TONE_CLASSES = {
  pink: 'bg-[#FDF0F6] text-[#D41473] border-[#D41473]/20',
  orange: 'bg-[#FFF3EC] text-[#FF5C16] border-[#FF5C16]/20',
  gold: 'bg-[#FFF9E6] text-[#B45309] border-[#FFB800]/45',
};

export default function OdooWebsitePortal({ jobs = [], onLoginSuccess }) {
  const rootRef = useRef(null);
  const statsRef = useRef(null);

  // Preserved auth & careers state
  const [showLogin, setShowLogin] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [applyJob, setApplyJob] = useState(null);
  const [applicantName, setApplicantName] = useState('');
  const [applicantEmail, setApplicantEmail] = useState('');
  const [appliedMsg, setAppliedMsg] = useState('');

  // Original interactive homepage state
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [heroViewIdx, setHeroViewIdx] = useState(0);
  const [activeLifeIdx, setActiveLifeIdx] = useState(0);
  const [openFaqIdx, setOpenFaqIdx] = useState(0);
  const [counters, setCounters] = useState({ profiles: 0, protocols: 0, payrolls: 0 });
  const countersStartedRef = useRef(false);

  const openSignIn = () => {
    setForgot(false);
    setLoginError('');
    setMobileMenuOpen(false);
    setShowLogin(true);
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    if (loginLoading) return;
    setLoginError('');
    setLoginLoading(true);
    try {
      const res = await api.login(email, password);
      onLoginSuccess(res.user);
    } catch (err) {
      setLoginError(err.message);
    } finally {
      setLoginLoading(false);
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

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [mobileMenuOpen]);

  // Animate numeric counters on viewport entry
  useEffect(() => {
    const el = statsRef.current;
    if (!el) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setCounters({ profiles: 360, protocols: 4, payrolls: 4 });
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !countersStartedRef.current) {
          countersStartedRef.current = true;
          const obj = { profiles: 0, protocols: 0, payrolls: 0 };
          gsap.to(obj, {
            profiles: 360,
            protocols: 4,
            payrolls: 4,
            duration: 1.2,
            ease: 'power3.out',
            onUpdate: () =>
              setCounters({
                profiles: Math.round(obj.profiles),
                protocols: Math.round(obj.protocols),
                payrolls: Math.round(obj.payrolls),
              }),
          });
          io.disconnect();
        }
      },
      { threshold: 0.25 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Original GSAP entrance & ScrollTrigger reveals
  useEffect(() => {
    const root = rootRef.current;
    if (!root || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.from('.ax-hero-in', {
        y: 26,
        opacity: 0,
        duration: 0.65,
        stagger: 0.08,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });
      gsap.utils.toArray('.ax-reveal').forEach((el) => {
        gsap.from(el, {
          y: 28,
          opacity: 0,
          duration: 0.68,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
          scrollTrigger: { trigger: el, start: 'top 87%', once: true },
        });
      });
    }, root);
    return () => ctx.revert();
  }, []);

  const heroView = HERO_VIEWS[heroViewIdx];
  const activeLife = LIFECYCLE_STEPS[activeLifeIdx];

  return (
    <div ref={rootRef} className="ax-site ax-landing-light min-h-screen">
      {/* 1. SIGNATURE FLOATING GLASS HEADER */}
      <header className={`ax-header ${isScrolled ? 'is-scrolled' : ''}`}>
        <div className="ax-container flex items-center justify-between gap-4">
          <a href="#top" aria-label="aixohr home" className="inline-flex items-center shrink-0">
            <Logo variant="full" height={33} surface="light" />
          </a>

          <nav className="hidden lg:flex items-center gap-1" aria-label="Primary navigation">
            {NAV_LINKS.map((nav) => (
              <a key={nav.href} href={nav.href} className="ax-nav-pill">
                {nav.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={openSignIn}
              className="hidden sm:inline-flex items-center gap-2 min-h-[40px] px-4 rounded-[10px] text-[13px] font-bold bg-[#101014] text-white hover:bg-[#D41473] transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-[#FFB800]" />
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-[10px] border border-[#CFD4DC] bg-white text-[#101014] cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="ax-mobile-drawer fixed inset-0 z-70 lg:hidden bg-[#101014] text-white flex flex-col justify-between p-6 pt-24 ax-fade-in"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
            className="absolute top-5 right-5 w-10 h-10 rounded-[10px] border border-white/20 flex items-center justify-center text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <nav className="flex flex-col gap-5">
            {NAV_LINKS.map((nav) => (
              <a
                key={nav.href}
                href={nav.href}
                onClick={() => setMobileMenuOpen(false)}
                className="text-[26px] font-extrabold tracking-tight text-white hover:text-[#FFB800] transition-colors"
              >
                {nav.label}
              </a>
            ))}
          </nav>

          <div className="space-y-3 pt-6 border-t border-white/12">
            <button type="button" onClick={openSignIn} className="ax-btn-brand w-full">
              Sign In to Workspace <ArrowRight className="w-4 h-4" />
            </button>
            <p className="text-[12px] text-white/55 text-center">India · Oman · Saudi Arabia · UAE</p>
          </div>
        </div>
      )}

      {/* 2. ORIGINAL HERO — SPLIT EDITORIAL + INTERACTIVE HR COMMAND WORKBENCH */}
      <section
        id="top"
        className="ax-aurora-bg pt-[112px] pb-16 lg:pb-24 min-h-[min(100svh,880px)] flex items-center overflow-x-clip"
      >
        <div className="ax-container">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Copy */}
            <div className="lg:col-span-6 space-y-6">
              <div className="ax-hero-in inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-white border border-[#E5E7EB] shadow-[0_4px_14px_-6px_rgba(16,16,20,0.12)]">
                <span className="flex items-center -space-x-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#D41473]" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#FF5C16]" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#FFB800]" />
                </span>
                <span className="text-[11.5px] font-bold uppercase tracking-[0.12em] text-[#101014]">
                  Multi-Country HR &amp; Payroll
                </span>
              </div>

              <h1 className="ax-hero-in ax-hero-title">
                Where Every Team{' '}
                <span className="ax-brand-text">Moves in Sync.</span>
              </h1>

              <p className="ax-hero-in text-[16px] sm:text-[18px] text-[#5F626E] leading-[1.65] max-w-[530px]">
                Run employee onboarding, biometric attendance, multi-level leave approvals, and automated statutory payroll across India, Oman, Saudi Arabia, and the UAE.
              </p>

              <div className="ax-hero-in flex flex-wrap items-center gap-3.5 pt-1">
                <button type="button" onClick={openSignIn} className="ax-btn-brand">
                  Open HR Dashboard
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button type="button" onClick={openSignIn} className="ax-btn-ghost-light">
                  Employee Self-Service
                </button>
              </div>

              <div className="ax-hero-in pt-2 flex flex-wrap items-center gap-3 text-[12.5px] font-semibold text-[#5F626E]">
                <span className="text-[#101014] font-bold">Regions:</span>
                {['India (INR)', 'Oman (OMR)', 'Saudi Arabia (SAR)', 'UAE (AED)'].map((r) => (
                  <span key={r} className="px-2.5 py-1 rounded-[8px] bg-white border border-[#E5E7EB] text-[12px] text-[#101014]">
                    {r}
                  </span>
                ))}
              </div>
            </div>

            {/* Right — Interactive AixoHR Command Workbench */}
            <div className="lg:col-span-6 ax-hero-in">
              <div className="rounded-[24px] bg-white border border-[#E5E7EB] shadow-[0_32px_70px_-28px_rgba(16,16,20,0.22)] p-4 sm:p-6 space-y-5">
                {/* Workbench Tabs */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E5E7EB]">
                  <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Interactive workspace preview">
                    {HERO_VIEWS.map((v, idx) => {
                      const active = idx === heroViewIdx;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setHeroViewIdx(idx)}
                          className={`px-3.5 py-1.5 rounded-[8px] text-[12.5px] font-bold transition-all cursor-pointer ${
                            active
                              ? 'bg-[#101014] text-white'
                              : 'bg-[#F7F8FA] text-[#5F626E] hover:text-[#D41473]'
                          }`}
                        >
                          {v.label}
                        </button>
                      );
                    })}
                  </div>
                  <span className="ax-mono text-[10.5px] font-semibold text-[#D41473] hidden sm:inline">
                    {heroView.badge}
                  </span>
                </div>

                {/* Live Interactive Panel */}
                <div key={heroView.id} className="space-y-3.5 ax-panel-in">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-[18px] font-extrabold text-[#101014]">{heroView.headline}</h2>
                    <span className="text-[11px] font-semibold text-[#5F626E]">Preview data</span>
                  </div>
                  <div className="space-y-2.5">
                    {heroView.rows.map((row) => (
                      <div
                        key={row.title}
                        className="rounded-[14px] bg-[#F7F8FA] border border-[#E5E7EB] px-4 py-3.5 flex items-center justify-between gap-3 hover:border-[#D41473]/40 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-[14px] font-bold text-[#101014] truncate">{row.title}</div>
                          <div className="text-[12px] text-[#5F626E] mt-0.5 truncate">{row.meta}</div>
                        </div>
                        <span className={`px-2.5 py-1 rounded-full border text-[11px] font-bold shrink-0 ${TONE_CLASSES[row.tone]}`}>
                          {row.tag}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Brand Progress Bar Footer */}
                <div className="pt-2 flex items-center justify-between gap-3">
                  <div className="flex-1 h-1.5 rounded-full bg-[#F2F4F7] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${((heroViewIdx + 1) / HERO_VIEWS.length) * 100}%`,
                        background: 'linear-gradient(90deg, #D41473, #FF5C16, #FFB800)',
                      }}
                    />
                  </div>
                  <span className="text-[11px] font-semibold text-[#5F626E] ax-mono">
                    0{heroViewIdx + 1} / 0{HERO_VIEWS.length}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. INTERACTIVE WORKFORCE LIFECYCLE RIBBON (#101014) */}
      <section id="platform" className="bg-[#101014] text-white py-16 sm:py-20">
        <div className="ax-container space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 ax-reveal">
            <div className="space-y-2">
              <span className="text-[11.5px] font-bold uppercase tracking-[0.14em] text-[#FFB800]">
                Connected Lifecycle
              </span>
              <h2 className="ax-section-title text-white">
                One Continuous HR Flow.
              </h2>
            </div>
            <p className="text-[15px] text-white/65 max-w-[440px]">
              Select any stage below to see how one employee record travels seamlessly from onboarding to payslip.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {LIFECYCLE_STEPS.map((st, idx) => {
              const active = idx === activeLifeIdx;
              return (
                <button
                  key={st.num}
                  type="button"
                  onClick={() => setActiveLifeIdx(idx)}
                  className={`text-left rounded-[14px] p-4 border transition-all cursor-pointer ${
                    active
                      ? 'bg-[#1E1E28] border-[#D41473] shadow-[0_12px_28px_-14px_rgba(212,20,115,0.65)]'
                      : 'bg-white/[0.03] border-white/10 hover:border-white/30'
                  }`}
                >
                  <div className={`ax-mono text-[11px] font-bold ${active ? 'text-[#FFB800]' : 'text-white/45'}`}>
                    {st.num}
                  </div>
                  <div className="text-[15px] font-bold text-white mt-2">{st.title}</div>
                  <div
                    className={`h-1 rounded-full mt-3 transition-all ${active ? 'w-full' : 'w-6 bg-white/15'}`}
                    style={active ? { background: 'linear-gradient(90deg, #D41473, #FF5C16, #FFB800)' } : undefined}
                  />
                </button>
              );
            })}
          </div>

          <div
            key={activeLife.num}
            className="rounded-[18px] bg-[#18181F] border border-white/10 px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ax-panel-in"
          >
            <div className="flex items-start gap-4">
              <span
                className="w-10 h-10 rounded-[12px] shrink-0 flex items-center justify-center text-[13px] font-extrabold text-white ax-mono"
                style={{ background: 'linear-gradient(115deg, #D41473, #FF5C16)' }}
              >
                {activeLife.num}
              </span>
              <div>
                <div className="text-[16px] font-bold text-white">{activeLife.title} Stage</div>
                <p className="text-[14px] text-white/70 mt-0.5">{activeLife.detail}</p>
              </div>
            </div>
            <button type="button" onClick={openSignIn} className="ax-btn-brand shrink-0">
              Open Workspace <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* 4. ORIGINAL PAYROLL PROCESSING VISUALIZER (#FFFFFF) */}
      <section id="payroll" className="bg-white ax-section-pad border-b border-[#E5E7EB]">
        <div className="ax-container space-y-10">
          <div className="grid lg:grid-cols-12 gap-6 items-end ax-reveal">
            <div className="lg:col-span-7 space-y-2.5">
              <span className="text-[11.5px] font-bold uppercase tracking-[0.14em] text-[#D41473]">
                Automated Payroll Engine
              </span>
              <h2 className="ax-section-title text-[#101014]">
                Inputs In. <span className="ax-brand-text">Compliant Payslips Out.</span>
              </h2>
            </div>
            <div className="lg:col-span-5">
              <p className="text-[15.5px] text-[#5F626E] leading-relaxed">
                Switch countries to inspect pre-built statutory rules, bank WPS output formats, and sample anonymized payslip breakdowns.
              </p>
            </div>
          </div>

          <div className="ax-reveal">
            <PayrollFlowVisualizer />
          </div>
        </div>
      </section>

      {/* 5. BIOMETRIC & ATTENDANCE SYNC STUDIO (#101014) */}
      <section id="attendance" className="bg-[#101014] text-white ax-section-pad">
        <div className="ax-container grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-5 flex items-center justify-center ax-reveal">
            <div className="relative w-64 h-64 sm:w-72 sm:h-72 flex items-center justify-center">
              <div aria-hidden="true" className="ax-bio-ring absolute inset-0 rounded-full border border-[#D41473]/45" />
              <div aria-hidden="true" className="ax-bio-ring-2 absolute inset-4 rounded-full border border-[#FF5C16]/40" />
              <div className="relative w-44 h-44 rounded-[36px] bg-[#18181F] border border-white/15 flex items-center justify-center overflow-hidden shadow-[0_24px_60px_-20px_rgba(212,20,115,0.5)]">
                <Fingerprint className="w-20 h-20 text-[#D41473]" strokeWidth={1.5} />
                <div
                  aria-hidden="true"
                  className="ax-bio-scan-line absolute left-5 right-5 h-[2.5px] rounded-full"
                  style={{
                    background: 'linear-gradient(90deg, transparent, #FF5C16, #FFB800, #FF5C16, transparent)',
                    boxShadow: '0 0 14px rgba(255,92,22,0.85)',
                  }}
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-6 ax-reveal">
            <span className="text-[11.5px] font-bold uppercase tracking-[0.14em] text-[#FF5C16]">
              Biometric Attendance
            </span>
            <h2 className="ax-section-title text-white">
              Every Punch Synced. Zero Manual Reconciliation.
            </h2>
            <p className="text-[15.5px] text-white/70 leading-relaxed max-w-[540px]">
              Bridge hardware biometric terminals directly with mobile GPS check-ins, automated shifts, break policies, and overtime entries.
            </p>
            <div className="grid sm:grid-cols-2 gap-3.5 pt-2">
              {[
                { name: 'ZKTeco Terminals', desc: 'ADMS / push sync directly into shift logs.', dot: '#D41473' },
                { name: 'Suprema BioStar', desc: 'Connected device bridge for enterprise sites.', dot: '#FF5C16' },
                { name: 'Hikvision Access', desc: 'Access control punches mapped to attendance.', dot: '#FFB800' },
                { name: 'Flutter GPS Check-In', desc: 'Remote & field staff clock-in via Mobile ESS v1.', dot: '#D41473' },
              ].map((d) => (
                <div key={d.name} className="rounded-[14px] bg-[#18181F] border border-white/10 p-4 space-y-1.5">
                  <div className="flex items-center gap-2 text-[14.5px] font-bold text-white">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: d.dot }} />
                    {d.name}
                  </div>
                  <p className="text-[12.5px] text-white/60 leading-snug">{d.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 6. MULTI-COUNTRY WORKFORCE CORRIDOR (#F7F8FA) */}
      <section id="compliance" className="bg-[#F7F8FA] ax-section-pad">
        <div className="ax-container space-y-10">
          <div className="grid lg:grid-cols-12 gap-6 items-end ax-reveal">
            <div className="lg:col-span-7 space-y-2.5">
              <span className="text-[11.5px] font-bold uppercase tracking-[0.14em] text-[#D41473]">
                Regional Compliance
              </span>
              <h2 className="ax-section-title text-[#101014]">
                Built for India &amp; <span className="ax-brand-text">GCC Entities.</span>
              </h2>
            </div>
            <div className="lg:col-span-5">
              <p className="text-[15.5px] text-[#5F626E] leading-relaxed">
                Click any marker or country badge to inspect verified statutory rules and payroll exports.
              </p>
            </div>
          </div>

          <div className="ax-reveal">
            <ComplianceWorldMap />
          </div>
        </div>
      </section>

      {/* 7. VERIFIED CAPABILITIES BAR (#FFFFFF) */}
      <section ref={statsRef} className="bg-white border-y border-[#E5E7EB] py-14 sm:py-16">
        <div className="ax-container grid grid-cols-2 lg:grid-cols-4 gap-8">
          {STATS.map((s, idx) => (
            <div key={s.key} className={idx > 0 ? 'lg:border-l lg:border-[#E5E7EB] lg:pl-8' : ''}>
              <div className="text-[38px] sm:text-[46px] font-extrabold text-[#101014] ax-mono leading-none tracking-tight">
                {s.animate ? `${counters[s.key]}${s.suffix}` : s.display}
              </div>
              <div className="w-8 h-1 rounded-full my-3" style={{ backgroundColor: s.accent }} />
              <div className="text-[14.5px] font-bold text-[#101014]">{s.label}</div>
              <div className="text-[12.5px] text-[#5F626E] mt-0.5">{s.sub}</div>
            </div>
          ))}
        </div>
      </section>

      {/* 8. FLUTTER MOBILE ESS v1 SHOWCASE (#101014) */}
      <section id="mobile" className="bg-[#101014] text-white ax-section-pad overflow-x-clip">
        <div className="ax-container grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-6 ax-reveal">
            <span className="inline-flex items-center gap-2 text-[11.5px] font-bold uppercase tracking-[0.14em] text-[#FFB800]">
              <Smartphone className="w-4 h-4" /> Mobile Employee Self-Service
            </span>
            <h2 className="ax-section-title text-white">
              Connected HR in Every Pocket.
            </h2>
            <p className="text-[15.5px] text-white/70 leading-relaxed max-w-[500px]">
              The Flutter Mobile ESS v1 app links directly to your live REST API v1 backend for attendance punches, leave requests, payslips, and employee profile viewing.
            </p>
            <div className="grid grid-cols-2 gap-3 max-w-[440px]">
              {[
                { icon: Clock, label: 'Attendance Logs' },
                { icon: CalendarDays, label: 'Leave Requests' },
                { icon: FileText, label: 'Monthly Payslips' },
                { icon: Users, label: 'Employee Profile' },
              ].map((it) => (
                <div key={it.label} className="rounded-[12px] bg-[#18181F] border border-white/10 px-4 py-3 flex items-center gap-2.5 text-[13.5px] font-semibold">
                  <it.icon className="w-4 h-4 text-[#FF5C16] shrink-0" />
                  <span>{it.label}</span>
                </div>
              ))}
            </div>
            <div className="pt-1">
              <button type="button" onClick={openSignIn} className="ax-btn-brand">
                Employee Self-Service <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 flex justify-center ax-reveal">
            <div className="relative w-[278px] sm:w-[300px] ax-soft-bob">
              <div
                aria-hidden="true"
                className="absolute -inset-8 rounded-full blur-3xl opacity-35 pointer-events-none"
                style={{ background: 'radial-gradient(circle, #D41473, #FF5C16 55%, transparent 74%)' }}
              />
              <div className="relative rounded-[38px] p-3 bg-[#18181F] border border-white/18 shadow-[0_32px_70px_-20px_rgba(0,0,0,0.75)]">
                <div className="w-20 h-1 rounded-full bg-white/18 mx-auto mb-3 mt-1" />
                <div className="rounded-[28px] bg-[#101014] border border-white/10 p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-bold text-white">aixohr Mobile</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#D41473]/25 text-[#FFB800] ax-mono">v1</span>
                  </div>
                  <div className="rounded-[16px] p-4 text-white" style={{ background: 'linear-gradient(120deg, #D41473, #FF5C16)' }}>
                    <div className="text-[10.5px] font-semibold opacity-85">Live Status</div>
                    <div className="text-[19px] font-extrabold mt-0.5">Clocked In · 09:02</div>
                    <div className="text-[11px] opacity-90 flex items-center gap-1 mt-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> GPS verified
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {[
                      { icon: CalendarDays, label: 'Leave', val: '2-Stage' },
                      { icon: Wallet, label: 'Payslip', val: 'PDF Ready' },
                    ].map((tile) => (
                      <div key={tile.label} className="rounded-[12px] bg-white/[0.05] border border-white/10 p-3">
                        <tile.icon className="w-4 h-4 text-[#FFB800]" />
                        <div className="text-[10px] text-white/55 mt-2">{tile.label}</div>
                        <div className="text-[12px] font-bold text-white">{tile.val}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 9. CAREERS */}
      <section id="careers" className="bg-[#F7F8FA] ax-section-pad border-b border-[#E5E7EB]">
        <div className="ax-container space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 ax-reveal">
            <div>
              <span className="text-[11.5px] font-bold uppercase tracking-[0.14em] text-[#D41473]">Careers</span>
              <h2 className="ax-section-title text-[#101014] mt-1">Open Positions.</h2>
            </div>
            <p className="text-[15px] text-[#5F626E]">
              Candidates apply directly into the AixoHR Recruitment Pipeline.
            </p>
          </div>

          {jobs.length > 0 ? (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {jobs.map((job) => (
                <div key={job.id} className="rounded-[18px] bg-white border border-[#E5E7EB] hover:border-[#D41473] p-6 flex flex-col justify-between transition-colors shadow-[0_6px_22px_-16px_rgba(16,16,20,0.2)]">
                  <div>
                    <div className="flex items-center justify-between text-[11.5px] font-bold uppercase tracking-wider mb-3">
                      <span className="inline-flex items-center gap-1.5 text-[#D41473]">
                        <Briefcase className="w-3.5 h-3.5" /> {job.no_of_recruitment} Open
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-[#5F626E]">
                        <MapPin className="w-3.5 h-3.5" /> {job.location}
                      </span>
                    </div>
                    <h3 className="text-[19px] font-extrabold text-[#101014]">{job.name}</h3>
                    <p className="text-[14px] text-[#5F626E] mt-2 leading-relaxed">{job.description}</p>
                  </div>
                  <button type="button" onClick={() => setApplyJob(job)} className="ax-btn-brand w-full mt-6">
                    Apply Now <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-[18px] bg-white border border-[#E5E7EB] p-10 text-center space-y-2">
              <div className="text-[17px] font-bold text-[#101014]">No open roles listed right now</div>
              <p className="text-[14px] text-[#5F626E]">Published positions from the AixoHR Recruitment Pipeline appear here automatically.</p>
            </div>
          )}
        </div>
      </section>

      {/* 10. FAQ */}
      <section id="faq" className="bg-white ax-section-pad">
        <div className="ax-container grid lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-5 space-y-4 ax-reveal">
            <span className="text-[11.5px] font-bold uppercase tracking-[0.14em] text-[#FF5C16]">FAQ</span>
            <h2 className="ax-section-title text-[#101014]">
              Questions Before You <span className="ax-brand-text">Get Started.</span>
            </h2>
            <p className="text-[15px] text-[#5F626E] leading-relaxed">
              Verified answers about AixoHR payroll rules, biometric integrations, and multi-entity workflows.
            </p>
            <div className="pt-2">
              <button type="button" onClick={openSignIn} className="ax-btn-brand">
                Open HR Dashboard <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-3 ax-reveal">
            {FAQS.map((item, idx) => {
              const isOpen = idx === openFaqIdx;
              return (
                <div
                  key={item.q}
                  className={`rounded-[16px] border transition-colors ${
                    isOpen ? 'bg-[#F7F8FA] border-[#D41473]/35' : 'bg-white border-[#E5E7EB] hover:border-[#CFD4DC]'
                  }`}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIdx(isOpen ? -1 : idx)}
                    className="w-full px-6 py-4.5 flex items-center justify-between gap-4 text-left cursor-pointer"
                  >
                    <span className="text-[15.5px] font-bold text-[#101014]">{item.q}</span>
                    <span
                      className={`w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0 transition-colors ${
                        isOpen ? 'bg-[#D41473] text-white' : 'bg-[#F2F4F7] text-[#101014]'
                      }`}
                    >
                      {isOpen ? <Minus className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                    </span>
                  </button>
                  <div className={`ax-accordion-body ${isOpen ? 'is-open' : ''}`}>
                    <div className="ax-accordion-inner px-6 pb-5 text-[14.5px] text-[#5F626E] leading-relaxed">
                      {item.a}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 11. ORIGINAL AIXOHR FOOTER (#101014) */}
      <footer className="ax-footer bg-[#101014] text-white/75 pt-16 pb-10 border-t border-white/10">
        <div className="ax-container space-y-12">
          <div className="grid md:grid-cols-12 gap-10">
            <div className="md:col-span-5 space-y-4">
              <Logo variant="full" height={34} surface="dark" />
              <p className="text-[14px] text-white/60 leading-relaxed max-w-sm">
                Original multi-country HR, biometric attendance, multi-level leave approvals, and automated statutory payroll built for modern teams.
              </p>
              <div className="flex items-center gap-2 pt-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#D41473]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#FF5C16]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#FFB800]" />
                <span className="text-[12px] text-white/55 ml-1">IN · OM · SA · AE</span>
              </div>
            </div>

            <div className="md:col-span-3 space-y-3">
              <div className="text-[12px] font-bold uppercase tracking-[0.14em] text-white">Platform</div>
              <ul className="space-y-2.5 text-[14px]">
                {NAV_LINKS.map((nav) => (
                  <li key={nav.href}>
                    <a href={nav.href} className="hover:text-[#FFB800] transition-colors">{nav.label}</a>
                  </li>
                ))}
              </ul>
            </div>

            <div className="md:col-span-4 space-y-3">
              <div className="text-[12px] font-bold uppercase tracking-[0.14em] text-white">Access</div>
              <ul className="space-y-2.5 text-[14px]">
                <li>
                  <button type="button" onClick={openSignIn} className="hover:text-[#FFB800] transition-colors cursor-pointer">
                    Sign In to Workspace
                  </button>
                </li>
                <li>
                  <a href="#mobile" className="hover:text-[#FFB800] transition-colors">Flutter Mobile ESS v1</a>
                </li>
                <li>
                  <a href="#faq" className="hover:text-[#FFB800] transition-colors">FAQ</a>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-8 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-[12px] text-white/50">
            <span>© {new Date().getFullYear()} aixohr. Multi-Country Enterprise HR &amp; Payroll.</span>
            <span className="ax-mono">REST API v1 · Multi-Entity</span>
          </div>
        </div>
      </footer>

      {/* Original AixoHR Login Wizard */}
      <LoginModal
        open={showLogin}
        onClose={() => setShowLogin(false)}
        onSubmit={handleLogin}
        email={email}
        setEmail={setEmail}
        password={password}
        setPassword={setPassword}
        loginError={loginError}
        loading={loginLoading}
        forgot={forgot}
        setForgot={setForgot}
      />

      {/* Preserved Job Application Modal */}
      <Modal
        open={Boolean(applyJob)}
        title={applyJob ? `Apply: ${applyJob.name}` : ''}
        onClose={() => setApplyJob(null)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleApply} className="p-6 space-y-4">
          {appliedMsg ? (
            <div className="p-4 bg-[var(--success-soft)] border border-[var(--success-border)] text-[var(--success-text)] text-[14px] rounded-[10px] font-bold">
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
