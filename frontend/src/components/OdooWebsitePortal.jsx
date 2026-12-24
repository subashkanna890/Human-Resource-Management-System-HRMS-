import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowDown, ArrowRight, Briefcase, CalendarDays, CheckCircle2, Clock,
  FileText, Fingerprint, MapPin, Menu, Minus, Pause, Play, Plus,
  ShieldCheck, Smartphone, Users, Wallet, X,
} from 'lucide-react';
import Logo from './Logo';
import LoginModal from './LoginModal';
import { api } from '../api';
import { Button, Field, Input, Modal } from './ui';
import PayrollFlowVisualizer from './landing/PayrollFlowVisualizer';
import ComplianceWorldMap from './landing/ComplianceWorldMap';
import { FadeReveal, ImageRevealFrame, PerspectiveStage } from './landing/MotionPrimitives';
import '../styles/landing.css';

gsap.registerPlugin(ScrollTrigger);

const NAV_LINKS = [
  { href: '#dashboard-preview', label: 'Preview' },
  { href: '#people', label: 'People' },
  { href: '#attendance', label: 'Biometrics' },
  { href: '#payroll', label: 'Payroll' },
  { href: '#compliance', label: 'Compliance' },
  { href: '#careers', label: 'Careers' },
];

const HERO_CHIPS = [
  { label: 'Attendance synced', color: '#D41473' },
  { label: 'Leave approved', color: '#FF5C16' },
  { label: 'Payslip ready', color: '#FFB800' },
];

const DASHBOARD_TABS = [
  {
    id: 'overview',
    label: 'Overview',
    headline: 'Workforce Command Center',
    metrics: [
      { k: 'Countries', v: '4', sub: 'IN · OM · SA · AE' },
      { k: 'Protocols', v: '4', sub: 'Biometric & GPS' },
      { k: 'Mobile App', v: 'v1', sub: 'Flutter ESS' },
    ],
    bars: [42, 64, 52, 82, 70, 94],
  },
  {
    id: 'leave',
    label: 'Approvals',
    headline: 'Multi-Level Leave Queue',
    metrics: [
      { k: 'Stages', v: '2', sub: 'Manager + HR' },
      { k: 'Policies', v: '4', sub: 'Country-specific' },
      { k: 'Audit', v: '100%', sub: 'Full chatter' },
    ],
    bars: [30, 56, 72, 48, 88, 66],
  },
  {
    id: 'payroll',
    label: 'Payroll',
    headline: 'Automated Statutory Engine',
    metrics: [
      { k: 'Currencies', v: '4', sub: 'INR · OMR · SAR · AED' },
      { k: 'Exports', v: 'WPS', sub: 'SIF / CSV ready' },
      { k: 'Tax', v: 'Auto', sub: 'EPF · SPF · GOSI' },
    ],
    bars: [58, 70, 66, 90, 84, 96],
  },
];

const STORY_STEPS = [
  {
    num: '01',
    title: 'Employee onboarding',
    desc: 'Create structured 360° profiles with contracts, legal entity assignment, skills, and visa/Iqama expiry tracking.',
    badge: 'Profile created',
    color: '#D41473',
    previewTitle: 'New Hire Profile · Sample',
    rows: ['Aarav Nair · Senior Analyst', 'Entity: India (INR)', 'Status: Contract Active'],
  },
  {
    num: '02',
    title: 'Attendance synchronization',
    desc: 'Connect ZKTeco, Suprema, and Hikvision biometric terminals plus mobile GPS check-ins into shift schedules.',
    badge: 'Biometric synced',
    color: '#FF5C16',
    previewTitle: 'Live Punch Sync · Sample',
    rows: ['Terminal: ZKTeco Main Lobby', 'Check-in: 09:02 AM', 'Shift: General (9h)'],
  },
  {
    num: '03',
    title: 'Leave approval',
    desc: 'Route requests automatically from employee submission through 1st-level manager review and HR final validation.',
    badge: 'Leave approved',
    color: '#FFB800',
    previewTitle: 'Approval Flow · Sample',
    rows: ['Annual Leave · 4 Days', 'Manager Review: Approved', 'HR Validation: Complete'],
  },
  {
    num: '04',
    title: 'Payroll calculation',
    desc: 'Compute country-specific statutory deductions, taxes, allowances, and EOSB gratuity from reconciled entries.',
    badge: 'Run calculated',
    color: '#D41473',
    previewTitle: 'Statutory Calculation · Sample',
    rows: ['Gross: AED 16,500', 'GPSSA / Ded: -AED 825', 'Net: AED 15,675'],
  },
  {
    num: '05',
    title: 'Payslip delivery',
    desc: 'Publish locked payslips directly to the Flutter Mobile ESS v1 app and export bank-ready WPS SIF/CSV files.',
    badge: 'Payslip delivered',
    color: '#FF5C16',
    previewTitle: 'WPS & ESS Dispatch · Sample',
    rows: ['Export: Bank WPS SIF', 'Mobile ESS: Published', 'Archive: Locked & Logged'],
  },
];

const MOBILE_SCREENS = [
  { id: 'dashboard', label: 'Dashboard', title: 'Good Morning, Aarav', sub: 'IN Entity · EMP-1042', cardTitle: 'Shift Status', cardVal: 'Clocked In · 09:02', cardNote: 'GPS geofence verified' },
  { id: 'attendance', label: 'Attendance', title: 'Daily Punch Log', sub: 'Biometric + Mobile', cardTitle: 'Today Hours', cardVal: '04h 18m Elapsed', cardNote: 'ZKTeco + GPS synced' },
  { id: 'leave', label: 'Leave', title: 'Time Off Balance', sub: 'Multi-level flow', cardTitle: 'Annual Leave', cardVal: '12 Days Left', cardNote: '2-stage approval active' },
  { id: 'payslip', label: 'Payslip', title: 'Latest Salary Slip', sub: 'Sample data · INR', cardTitle: 'Net Disbursed', cardVal: '₹75,550', cardNote: 'PDF ready to view' },
  { id: 'profile', label: 'Profile', title: 'Employee Record', sub: '360° profile view', cardTitle: 'Contract Status', cardVal: 'Active · Verified', cardNote: 'REST API v1 connected' },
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

export default function OdooWebsitePortal({ jobs = [], onLoginSuccess }) {
  const rootRef = useRef(null);
  const statsRef = useRef(null);
  const storyRefs = useRef([]);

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

  // Interactive visual states
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [heroPaused, setHeroPaused] = useState(false);
  const [dashTabIdx, setDashTabIdx] = useState(0);
  const [bioState, setBioState] = useState('verified'); // 'scanning' | 'verified'
  const [activeStoryIdx, setActiveStoryIdx] = useState(0);
  const [mobileScreenIdx, setMobileScreenIdx] = useState(0);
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
      const msg = String(err?.message || '');
      if (msg.toLowerCase().includes('failed to fetch')) {
        setLoginError('Cannot reach the server (port 8001). Please make sure the backend is running.');
      } else {
        setLoginError(msg || 'Unable to sign in. Please check your credentials.');
      }
    } finally {
      setLoginLoading(false);
    }
  };

  const handleApply = async (e) => {
    e.preventDefault();
    if (!applyJob || !applicantName.trim()) return;
    const file = e.currentTarget.elements.resume?.files?.[0];
    let resume = {};
    if (file) {
      if (file.size > 5 * 1024 * 1024) return setAppliedMsg('The resume must be under 5 MB.');
      const data = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1]);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      resume = { resume_name: file.name, resume: data };
    }
    await api.createApplicant({
      ...resume,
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

  const triggerBiometricScan = () => {
    setBioState('scanning');
    setTimeout(() => setBioState('verified'), 1400);
  };

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 30);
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

  // Sticky workflow step tracking on scroll
  useEffect(() => {
    const els = storyRefs.current.filter(Boolean);
    if (!els.length || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((en) => {
          if (en.isIntersecting) {
            const idx = Number(en.target.getAttribute('data-story-idx'));
            if (!Number.isNaN(idx)) setActiveStoryIdx(idx);
          }
        });
      },
      { rootMargin: '-34% 0px -46% 0px', threshold: 0 }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  // Animate numeric counters once on viewport entry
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

  // Hero entrance animation
  useEffect(() => {
    const root = rootRef.current;
    if (!root || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.from('.ax-hero-line', {
        y: 30,
        opacity: 0,
        duration: 0.8,
        stagger: 0.1,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });
    }, root);
    return () => ctx.revert();
  }, []);

  const dashTab = DASHBOARD_TABS[dashTabIdx];
  const activeStory = STORY_STEPS[activeStoryIdx];
  const mobileScreen = MOBILE_SCREENS[mobileScreenIdx];

  return (
    <div ref={rootRef} className="ax-site ax-landing-light min-h-screen">
      {/* 1. TRANSPARENT-TO-FROSTED HEADER */}
      <header className={`ax-header ax-header-hero ${isScrolled ? 'is-scrolled' : ''}`}>
        <div className="ax-container flex items-center justify-between gap-4">
          <a href="#top" aria-label="aixohr home" className="inline-flex items-center shrink-0">
            <Logo variant="full" height={34} surface="dark" className="ax-logo-hero-dark" />
            <Logo variant="full" height={32} surface="light" className="ax-logo-hero-light" />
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
              className={`hidden sm:inline-flex items-center gap-2 min-h-[40px] px-4 rounded-[10px] text-[13px] font-bold transition-all cursor-pointer border ${
                isScrolled
                  ? 'bg-[#101014] text-white border-[#101014] hover:bg-[#D41473] hover:border-[#D41473]'
                  : 'bg-white/12 text-white border-white/30 hover:bg-[#D41473] hover:border-[#D41473]'
              }`}
            >
              <ShieldCheck className="w-4 h-4 text-[#FFB800]" />
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className={`lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-[10px] border cursor-pointer transition-colors ${
                isScrolled ? 'border-[#CFD4DC] bg-white text-[#101014]' : 'border-white/35 bg-black/25 text-white'
              }`}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Drawer */}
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

      {/* 2. CINEMATIC FULL-SCREEN PHOTOGRAPHY HERO */}
      <section
        id="top"
        className={`relative min-h-[100svh] flex items-center overflow-hidden bg-[#101014] text-white pt-[96px] pb-[72px] ${
          heroPaused ? 'ax-hero-paused' : ''
        }`}
      >
        {/* Full-width cinematic corporate workforce photo with slow Ken Burns loop */}
        <img
          src="/assets/hero/aixohr-hero-bg.jpg"
          alt=""
          aria-hidden="true"
          className="ax-cinematic-zoom absolute inset-0 w-full h-full object-cover object-center opacity-68"
        />
        {/* Brand-graded dark scrim for crisp readability */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(115deg, rgba(16,16,20,0.92) 0%, rgba(16,16,20,0.68) 52%, rgba(212,20,115,0.22) 100%)',
          }}
        />
        <div
          aria-hidden="true"
          className="absolute -bottom-32 -right-32 w-[520px] h-[520px] rounded-full blur-3xl opacity-22 pointer-events-none"
          style={{ background: 'radial-gradient(circle, #FF5C16, #D41473 50%, transparent 72%)' }}
        />

        <div className="ax-container relative z-10">
          <div className="grid lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-8 space-y-6">
              <div className="ax-hero-line inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/18 backdrop-blur-sm">
                <span className="w-2 h-2 rounded-full bg-[#FFB800]" />
                <span className="text-[11.5px] font-bold uppercase tracking-[0.14em] text-white/90">
                  India · Oman · Saudi Arabia · UAE
                </span>
              </div>

              <h1 className="ax-hero-line text-[clamp(40px,5.8vw,78px)] font-extrabold leading-[1.04] tracking-[-0.04em] text-white">
                People First.
                <br />
                Payroll{' '}
                <span className="bg-gradient-to-r from-[#D41473] via-[#FF5C16] to-[#FFB800] bg-clip-text text-transparent">
                  Simplified.
                </span>
                <br />
                HR Reimagined.
              </h1>

              <p className="ax-hero-line text-[16px] sm:text-[18px] text-white/78 max-w-[580px] leading-[1.65]">
                Unify employee onboarding, biometric attendance, multi-level leave approvals, and automated statutory payroll in one modern enterprise workspace.
              </p>

              <div className="ax-hero-line flex flex-wrap items-center gap-3.5 pt-2">
                <button type="button" onClick={openSignIn} className="ax-btn-brand">
                  Open HR Dashboard <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={openSignIn}
                  className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-[12px] text-[14.5px] font-bold text-white border border-white/30 bg-white/[0.06] hover:bg-white hover:text-[#101014] transition-all cursor-pointer"
                >
                  Employee Self-Service
                </button>
              </div>
            </div>

            {/* Minimal Floating HR Live Chips */}
            <div className="hidden lg:flex lg:col-span-4 flex-col items-end gap-3.5 ax-hero-line">
              {HERO_CHIPS.map((c, i) => (
                <div
                  key={c.label}
                  className={`rounded-[14px] px-4 py-3 bg-[#101014]/78 border border-white/15 backdrop-blur-md flex items-center gap-3 shadow-[0_18px_40px_-18px_rgba(0,0,0,0.7)] ${
                    i === 1 ? 'mr-8 ax-float-delay' : 'ax-float-slow'
                  }`}
                >
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                  <span className="text-[13px] font-semibold text-white whitespace-nowrap">{c.label}</span>
                  <CheckCircle2 className="w-4 h-4 text-[#4ADE80] shrink-0" />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Bottom Controls: Scroll Indicator + Motion Pause */}
        <a
          href="#dashboard-preview"
          aria-label="Scroll to dashboard preview"
          className="hidden sm:inline-flex items-center gap-2 absolute bottom-7 left-1/2 -translate-x-1/2 z-20 text-[11px] font-semibold uppercase tracking-[0.18em] text-white/65 hover:text-[#FFB800] transition-colors"
        >
          <span>Scroll</span>
          <ArrowDown className="w-3.5 h-3.5" />
        </a>
        <button
          type="button"
          onClick={() => setHeroPaused((p) => !p)}
          aria-label={heroPaused ? 'Resume hero motion' : 'Pause hero motion'}
          className="hidden sm:inline-flex items-center gap-1.5 absolute bottom-6 right-6 z-20 px-3 py-1.5 rounded-[8px] border border-white/25 bg-black/40 text-white/80 hover:border-[#D41473] text-[11px] font-semibold cursor-pointer transition-colors"
        >
          {heroPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
          {heroPaused ? 'Resume' : 'Pause'}
        </button>
      </section>

      {/* 3. INTERACTIVE PERSPECTIVE DASHBOARD PREVIEW (#F7F8FA) */}
      <section id="dashboard-preview" className="bg-[#F7F8FA] ax-section-pad overflow-x-clip">
        <div className="ax-container space-y-12">
          <FadeReveal className="text-center max-w-[700px] mx-auto space-y-3">
            <span className="text-[11.5px] font-bold uppercase tracking-[0.14em] text-[#D41473]">
              Interactive Product Preview
            </span>
            <h2 className="ax-section-title text-[#101014]">
              One Workspace for <span className="ax-brand-text">Every HR Signal.</span>
            </h2>
            <p className="text-[15.5px] text-[#5F626E]">
              Move your pointer across the browser stage on desktop or switch views below to explore fictional preview data.
            </p>
          </FadeReveal>

          <PerspectiveStage className="max-w-[1040px] mx-auto relative">
            {/* Browser Mockup */}
            <div className="rounded-[22px] overflow-hidden bg-[#101014] border border-white/10 shadow-[0_38px_80px_-28px_rgba(16,16,20,0.42)]">
              <div className="px-5 py-3.5 bg-[#18181F] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#D41473]" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#FF5C16]" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#FFB800]" />
                </div>
                <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Dashboard preview tabs">
                  {DASHBOARD_TABS.map((t, idx) => {
                    const active = idx === dashTabIdx;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setDashTabIdx(idx)}
                        className={`px-3.5 py-1.5 rounded-[8px] text-[12px] font-bold transition-all cursor-pointer ${
                          active ? 'bg-[#D41473] text-white' : 'text-white/65 hover:text-white hover:bg-white/8'
                        }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>
                <span className="ax-mono text-[11px] text-white/45 hidden sm:inline">app.aixohr.com</span>
              </div>

              <div key={dashTab.id} className="p-6 sm:p-8 space-y-6 ax-panel-in">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#FFB800]">
                      Sample Dashboard
                    </div>
                    <h3 className="text-[22px] sm:text-[26px] font-extrabold text-white mt-0.5">
                      {dashTab.headline}
                    </h3>
                  </div>
                  <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-[#16A34A]/20 text-[#4ADE80] border border-[#4ADE80]/30">
                    REST API v1 Ready
                  </span>
                </div>

                <div className="grid sm:grid-cols-3 gap-4">
                  {dashTab.metrics.map((m, i) => (
                    <div key={m.k} className="rounded-[14px] bg-[#18181F] border border-white/10 p-5">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-white/55">{m.k}</div>
                      <div
                        className="text-[32px] font-extrabold ax-mono mt-1.5 leading-none"
                        style={{ color: i === 0 ? '#FFFFFF' : i === 1 ? '#FF5C16' : '#FFB800' }}
                      >
                        {m.v}
                      </div>
                      <div className="text-[12px] text-white/55 mt-2">{m.sub}</div>
                    </div>
                  ))}
                </div>

                <div className="rounded-[16px] bg-[#18181F] border border-white/10 p-5">
                  <div className="flex items-center justify-between text-[12px] text-white/65 mb-4">
                    <span className="font-semibold text-white">Illustrative Cycle Trend</span>
                    <span className="ax-mono">Fictional preview</span>
                  </div>
                  <div className="grid grid-cols-6 gap-3 items-end h-28">
                    {dashTab.bars.map((h, i) => (
                      <div
                        key={i}
                        className="rounded-t-[8px] transition-all duration-500"
                        style={{
                          height: `${h}%`,
                          background:
                            i % 3 === 0
                              ? '#D41473'
                              : i % 3 === 1
                                ? '#FF5C16'
                                : '#FFB800',
                        }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </PerspectiveStage>
        </div>
      </section>

      {/* 4. EMPLOYEE MANAGEMENT — EDITORIAL PHOTO COLLAGE (#FFFFFF) */}
      <section id="people" className="bg-white ax-section-pad border-y border-[#E5E7EB]">
        <div className="ax-container grid lg:grid-cols-12 gap-12 lg:gap-16 items-center">
          <FadeReveal direction="left" className="lg:col-span-6 space-y-6">
            <span className="text-[11.5px] font-bold uppercase tracking-[0.14em] text-[#D41473]">
              People Management
            </span>
            <h2 className="ax-section-title text-[#101014]">
              Your People. <span className="ax-brand-text">One Connected Workspace.</span>
            </h2>
            <p className="text-[16px] text-[#5F626E] leading-[1.7] max-w-[500px]">
              Keep contracts, skills, organizational hierarchies, and residency alerts organized across India, Oman, Saudi Arabia, and the UAE.
            </p>
            <ul className="space-y-3 pt-1">
              {[
                '360° employee profiles across multiple legal entities',
                'Proactive visa, passport, and Iqama expiry reminders',
                'Role-scoped directories for HR, managers, and staff',
              ].map((b) => (
                <li key={b} className="flex items-start gap-3 text-[14.5px] font-semibold text-[#101014]">
                  <CheckCircle2 className="w-5 h-5 text-[#D41473] shrink-0 mt-0.5" />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
            <div className="pt-2">
              <button type="button" onClick={openSignIn} className="ax-btn-brand">
                Open HR Dashboard <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </FadeReveal>

          <div className="lg:col-span-6 relative">
            <div className="relative mx-auto max-w-[440px]">
              <ImageRevealFrame
                src="/assets/hero/aixohr-workforce-bw.jpg"
                alt="HR professionals collaborating around a desk"
                className="rounded-[24px] border border-[#E5E7EB] shadow-[0_30px_60px_-24px_rgba(16,16,20,0.28)]"
                aspect="aspect-[3/4]"
              />
              {/* Floating Employee Profile Card */}
              <div className="absolute -bottom-6 -left-3 sm:-left-10 right-8 sm:right-auto sm:w-[290px] rounded-[18px] bg-white border border-[#E5E7EB] p-4 shadow-[0_24px_50px_-18px_rgba(16,16,20,0.25)] ax-float-slow">
                <div className="flex items-center gap-3">
                  <div
                    className="w-11 h-11 rounded-full text-white font-extrabold text-[13px] flex items-center justify-center shrink-0"
                    style={{ background: 'linear-gradient(115deg, #D41473, #FF5C16)' }}
                  >
                    AN
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[14px] font-extrabold text-[#101014] truncate">Aarav Nair</div>
                    <div className="text-[11.5px] text-[#5F626E] ax-mono">EMP-1042 · Finance</div>
                  </div>
                  <CheckCircle2 className="w-5 h-5 text-[#16A34A] shrink-0" />
                </div>
                <div className="mt-3 pt-2.5 border-t border-[#E5E7EB] flex items-center justify-between text-[11px] font-semibold text-[#5F626E]">
                  <span>Document verified</span>
                  <span className="text-[#D41473]">Sample data</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. BIOMETRIC ATTENDANCE — INTERACTIVE SCAN SEQUENCE (#101014) */}
      <section id="attendance" className="bg-[#101014] text-white ax-section-pad">
        <div className="ax-container grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-5 flex flex-col items-center gap-6">
            <div className="relative w-64 h-64 sm:w-72 sm:h-72 flex items-center justify-center">
              <div aria-hidden="true" className="ax-bio-ring absolute inset-0 rounded-full border border-[#D41473]/45" />
              <div aria-hidden="true" className="ax-bio-ring-2 absolute inset-4 rounded-full border border-[#FF5C16]/40" />
              <div className="relative w-48 h-48 rounded-[38px] bg-[#18181F] border border-white/15 flex flex-col items-center justify-center overflow-hidden shadow-[0_28px_64px_-20px_rgba(212,20,115,0.5)]">
                <Fingerprint
                  className={`w-20 h-20 transition-colors duration-300 ${
                    bioState === 'verified' ? 'text-[#4ADE80]' : 'text-[#D41473]'
                  }`}
                  strokeWidth={1.5}
                />
                {bioState === 'scanning' && (
                  <div
                    aria-hidden="true"
                    className="ax-bio-scan-line absolute left-5 right-5 h-[3px] rounded-full"
                    style={{
                      background: 'linear-gradient(90deg, transparent, #FF5C16, #FFB800, #FF5C16, transparent)',
                      boxShadow: '0 0 16px rgba(255,92,22,0.9)',
                    }}
                  />
                )}
                <span className="mt-3 text-[11px] font-bold uppercase tracking-wider text-white/80">
                  {bioState === 'verified' ? 'Verified · 09:02 AM' : 'Scanning...'}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={triggerBiometricScan}
              className="px-5 py-2.5 rounded-full border border-white/25 text-[12.5px] font-bold text-white hover:border-[#FFB800] hover:text-[#FFB800] transition-colors cursor-pointer"
            >
              Simulate Biometric Scan
            </button>
          </div>

          <FadeReveal direction="right" className="lg:col-span-7 space-y-6">
            <span className="text-[11.5px] font-bold uppercase tracking-[0.14em] text-[#FF5C16]">
              Biometric Attendance
            </span>
            <h2 className="ax-section-title text-white">
              From Scanner Touch to Shift Entry.
            </h2>
            <p className="text-[15.5px] text-white/70 leading-relaxed max-w-[540px]">
              Connect ZKTeco, Suprema, and Hikvision terminals directly with mobile GPS check-ins, shifts, break rules, and overtime calculation.
            </p>
            <div className="grid sm:grid-cols-2 gap-3.5 pt-2">
              {[
                { name: 'Employee identified', detail: 'Sample ID: EMP-1042' },
                { name: 'Check-in time', detail: '09:02 AM · General Shift' },
                { name: 'Attendance recorded', detail: 'Synced to work entries' },
                { name: 'Device synchronized', detail: 'ZKTeco · Suprema · Hikvision' },
              ].map((s, idx) => (
                <div key={s.name} className="rounded-[14px] bg-[#18181F] border border-white/10 p-4 flex items-start gap-3">
                  <span
                    className="w-2.5 h-2.5 rounded-full mt-1.5 shrink-0"
                    style={{ backgroundColor: idx % 2 === 0 ? '#D41473' : '#FFB800' }}
                  />
                  <div>
                    <div className="text-[14px] font-bold text-white">{s.name}</div>
                    <div className="text-[12px] text-white/60 ax-mono mt-0.5">{s.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          </FadeReveal>
        </div>
      </section>

      {/* 6. PAYROLL — ANIMATED FINANCIAL VISUALIZATION (#F7F8FA) */}
      <section id="payroll" className="bg-[#F7F8FA] ax-section-pad border-b border-[#E5E7EB]">
        <div className="ax-container space-y-10">
          <FadeReveal className="grid lg:grid-cols-12 gap-6 items-end">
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
          </FadeReveal>
          <PayrollFlowVisualizer />
        </div>
      </section>

      {/* 7. WORKFLOW — STICKY SCROLL STORYTELLING (#FFFFFF) */}
      <section id="workflows" className="bg-white ax-section-pad border-b border-[#E5E7EB]">
        <div className="ax-container grid lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-5 lg:sticky lg:top-[104px] space-y-6">
            <div className="space-y-2.5">
              <span className="text-[11.5px] font-bold uppercase tracking-[0.14em] text-[#FF5C16]">
                End-to-End Workflow
              </span>
              <h2 className="ax-section-title text-[#101014]">
                Scroll the Full HR Cycle.
              </h2>
            </div>
            <div key={activeStory.num} className="rounded-[20px] bg-[#101014] text-white p-6 space-y-4 shadow-[0_24px_56px_-22px_rgba(16,16,20,0.45)] ax-panel-in">
              <div className="flex items-center justify-between gap-2">
                <span className="ax-mono text-[12px] font-bold text-[#FFB800]">STEP {activeStory.num}</span>
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-white/10 text-white">
                  {activeStory.badge}
                </span>
              </div>
              <div className="text-[19px] font-extrabold">{activeStory.previewTitle}</div>
              <div className="space-y-2">
                {activeStory.rows.map((r) => (
                  <div key={r} className="rounded-[10px] bg-[#18181F] border border-white/10 px-4 py-2.5 text-[13px] font-medium text-white/85">
                    {r}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-6">
            {STORY_STEPS.map((st, idx) => {
              const active = idx === activeStoryIdx;
              return (
                <div
                  key={st.num}
                  data-story-idx={idx}
                  ref={(el) => {
                    storyRefs.current[idx] = el;
                  }}
                  onClick={() => setActiveStoryIdx(idx)}
                  className={`rounded-[20px] p-6 sm:p-7 border transition-all duration-300 cursor-pointer ${
                    active
                      ? 'bg-[#F7F8FA] border-[#D41473] shadow-[0_14px_34px_-20px_rgba(212,20,115,0.4)]'
                      : 'bg-white border-[#E5E7EB] hover:border-[#CFD4DC]'
                  }`}
                >
                  <div className="flex items-center gap-3 mb-2">
                    <span
                      className="w-9 h-9 rounded-[10px] text-white ax-mono text-[12px] font-bold flex items-center justify-center shrink-0"
                      style={{ backgroundColor: active ? st.color : '#101014' }}
                    >
                      {st.num}
                    </span>
                    <h3 className="text-[20px] font-extrabold text-[#101014]">{st.title}</h3>
                  </div>
                  <p className="text-[14.5px] text-[#5F626E] leading-relaxed pl-12">{st.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 8. MULTI-COUNTRY COMPLIANCE CORRIDOR (#F7F8FA) */}
      <section id="compliance" className="bg-[#F7F8FA] ax-section-pad">
        <div className="ax-container space-y-10">
          <FadeReveal className="grid lg:grid-cols-12 gap-6 items-end">
            <div className="lg:col-span-7 space-y-2.5">
              <span className="text-[11.5px] font-bold uppercase tracking-[0.14em] text-[#D41473]">
                Global Experience
              </span>
              <h2 className="ax-section-title text-[#101014]">
                Built for India &amp; <span className="ax-brand-text">GCC Entities.</span>
              </h2>
            </div>
            <div className="lg:col-span-5">
              <p className="text-[15.5px] text-[#5F626E] leading-relaxed">
                Select any country marker to explore verified payroll, pension, and WPS export rules.
              </p>
            </div>
          </FadeReveal>
          <ComplianceWorldMap />
        </div>
      </section>

      {/* 9. VERIFIED STATS BAR (#FFFFFF) */}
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

      {/* 10. INTERACTIVE MOBILE APP SHOWCASE (#101014) */}
      <section id="mobile" className="bg-[#101014] text-white ax-section-pad overflow-x-clip">
        <div className="ax-container grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <span className="inline-flex items-center gap-2 text-[11.5px] font-bold uppercase tracking-[0.14em] text-[#FFB800]">
              <Smartphone className="w-4 h-4" /> Flutter Mobile ESS v1
            </span>
            <h2 className="ax-section-title text-white">
              Switch Screens. Feel the Speed.
            </h2>
            <p className="text-[15.5px] text-white/70 leading-relaxed max-w-[500px]">
              Connected live to REST API v1 for daily attendance, leave approvals, payslips, and employee profile viewing.
            </p>
            <div className="flex flex-wrap gap-2 pt-1" role="tablist" aria-label="Mobile app screens">
              {MOBILE_SCREENS.map((ms, idx) => {
                const active = idx === mobileScreenIdx;
                return (
                  <button
                    key={ms.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setMobileScreenIdx(idx)}
                    className={`px-4 py-2 rounded-[10px] text-[13px] font-bold transition-all cursor-pointer border ${
                      active
                        ? 'bg-[#D41473] text-white border-[#D41473]'
                        : 'bg-white/[0.04] text-white/70 border-white/12 hover:text-white'
                    }`}
                  >
                    {ms.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-6 flex justify-center">
            <div className="relative w-[280px] sm:w-[304px] ax-soft-bob">
              <div
                aria-hidden="true"
                className="absolute -inset-8 rounded-full blur-3xl opacity-35 pointer-events-none"
                style={{ background: 'radial-gradient(circle, #D41473, #FF5C16 55%, transparent 74%)' }}
              />
              <div className="relative rounded-[40px] p-3 bg-[#18181F] border border-white/18 shadow-[0_32px_70px_-20px_rgba(0,0,0,0.75)]">
                <div className="w-20 h-1 rounded-full bg-white/18 mx-auto mb-3 mt-1" />
                <div key={mobileScreen.id} className="rounded-[28px] bg-[#101014] border border-white/10 p-5 space-y-4 ax-panel-in">
                  <div className="flex items-center justify-between">
                    <span className="text-[12.5px] font-bold text-white">aixohr ESS</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#D41473]/25 text-[#FFB800] ax-mono">v1</span>
                  </div>
                  <div>
                    <div className="text-[17px] font-extrabold text-white">{mobileScreen.title}</div>
                    <div className="text-[11px] text-white/55">{mobileScreen.sub}</div>
                  </div>
                  <div className="rounded-[16px] p-4 text-white" style={{ background: 'linear-gradient(120deg, #D41473, #FF5C16)' }}>
                    <div className="text-[10.5px] font-semibold opacity-85">{mobileScreen.cardTitle}</div>
                    <div className="text-[20px] font-extrabold mt-0.5">{mobileScreen.cardVal}</div>
                    <div className="text-[11px] opacity-90 flex items-center gap-1 mt-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> {mobileScreen.cardNote}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-white/75 text-[11px] font-semibold">
                    <div className="rounded-[10px] bg-white/[0.05] p-2.5 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#FFB800]" /> Attendance
                    </div>
                    <div className="rounded-[10px] bg-white/[0.05] p-2.5 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-[#FF5C16]" /> Payslips
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 11. CAREERS */}
      <section id="careers" className="bg-[#F7F8FA] ax-section-pad border-b border-[#E5E7EB]">
        <div className="ax-container space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <span className="text-[11.5px] font-bold uppercase tracking-[0.14em] text-[#D41473]">Careers</span>
              <h2 className="ax-section-title text-[#101014] mt-1">Open Positions.</h2>
            </div>
            <p className="text-[15px] text-[#5F626E]">Candidates apply directly into the AixoHR Recruitment Pipeline.</p>
          </div>
          {jobs.length > 0 ? (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {jobs.map((job) => (
                <div key={job.id} className="rounded-[18px] bg-white border border-[#E5E7EB] hover:border-[#D41473] p-6 flex flex-col justify-between transition-colors">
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

      {/* 12. FAQ */}
      <section id="faq" className="bg-white ax-section-pad">
        <div className="ax-container grid lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-5 space-y-4">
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

          <div className="lg:col-span-7 space-y-3">
            {FAQS.map((item, idx) => {
              const isOpen = idx === openFaqIdx;
              return (
                <div key={item.q} className={`rounded-[16px] border transition-colors ${isOpen ? 'bg-[#F7F8FA] border-[#D41473]/35' : 'bg-white border-[#E5E7EB]'}`}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIdx(isOpen ? -1 : idx)}
                    className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left cursor-pointer"
                  >
                    <span className="text-[15.5px] font-bold text-[#101014]">{item.q}</span>
                    <span className={`w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0 transition-colors ${isOpen ? 'bg-[#D41473] text-white' : 'bg-[#F2F4F7] text-[#101014]'}`}>
                      {isOpen ? <Minus className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                    </span>
                  </button>
                  <div className={`ax-accordion-body ${isOpen ? 'is-open' : ''}`}>
                    <div className="ax-accordion-inner px-6 pb-5 text-[14.5px] text-[#5F626E] leading-relaxed">{item.a}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 13. FOOTER */}
      <footer className="ax-footer bg-[#101014] text-white/75 pt-16 pb-10 border-t border-white/10">
        <div className="ax-container space-y-12">
          <div className="grid md:grid-cols-12 gap-10">
            <div className="md:col-span-5 space-y-4">
              <Logo variant="full" height={34} surface="dark" />
              <p className="text-[14px] text-white/60 leading-relaxed max-w-sm">
                Multi-country HR, biometric attendance, multi-level leave approvals, and automated statutory payroll built for modern teams.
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
                  <li key={nav.href}><a href={nav.href} className="hover:text-[#FFB800] transition-colors">{nav.label}</a></li>
                ))}
              </ul>
            </div>
            <div className="md:col-span-4 space-y-3">
              <div className="text-[12px] font-bold uppercase tracking-[0.14em] text-white">Access</div>
              <ul className="space-y-2.5 text-[14px]">
                <li><button type="button" onClick={openSignIn} className="hover:text-[#FFB800] transition-colors cursor-pointer">Sign In to Workspace</button></li>
                <li><a href="#mobile" className="hover:text-[#FFB800] transition-colors">Flutter Mobile ESS v1</a></li>
                <li><a href="#faq" className="hover:text-[#FFB800] transition-colors">FAQ</a></li>
              </ul>
            </div>
          </div>
          <div className="pt-8 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-[12px] text-white/50">
            <span>© {new Date().getFullYear()} aixohr. Multi-Country Enterprise HR &amp; Payroll.</span>
            <span className="ax-mono">REST API v1 · Multi-Entity</span>
          </div>
        </div>
      </footer>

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
              <Field label="Resume (PDF or Word, up to 5 MB)">
                <input name="resume" type="file" accept=".pdf,.doc,.docx" className="block w-full text-[13px]" />
              </Field>
              <Button type="submit" variant="primary" className="w-full">Submit Application</Button>
            </>
          )}
        </form>
      </Modal>
    </div>
  );
}
