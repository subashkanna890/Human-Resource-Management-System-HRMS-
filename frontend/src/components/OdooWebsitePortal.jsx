import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowRight, Briefcase, CalendarDays, CheckCircle2, Clock,
  FileSpreadsheet, Globe2, Menu, MessageSquare, Minus, MapPin,
  Plus, ShieldCheck, Smartphone, Unplug, Users, Wallet, X,
} from 'lucide-react';
import Logo from './Logo';
import ForgotPassword from './ForgotPassword';
import { api } from '../api';
import { Button, Field, Input, Modal } from './ui';
import PayrollMachineHero from './landing/PayrollMachineHero';
import { DeviceFrame, MockupScreen, SmartphoneEssMockup } from './landing/ProductMockups';
import ComplianceWorldMap from './landing/ComplianceWorldMap';
import '../styles/landing.css';

gsap.registerPlugin(ScrollTrigger);

const NAV_LINKS = [
  { href: '#platform', label: 'Platform' },
  { href: '#workflows', label: 'Workflows' },
  { href: '#compliance', label: 'Compliance' },
  { href: '#careers', label: 'Careers' },
];

const CHALLENGE_CARDS = [
  {
    icon: FileSpreadsheet,
    title: 'Manual payroll calculations',
    sub: 'Eliminate spreadsheet errors across multi-currency pay runs.',
    offsetClass: 'lg:ml-0',
  },
  {
    icon: Unplug,
    title: 'Disconnected attendance records',
    sub: 'Unify biometric terminals, shifts, and GPS check-ins live.',
    offsetClass: 'lg:ml-8',
  },
  {
    icon: Globe2,
    title: 'Complex multi-country compliance',
    sub: 'Pre-configured EPF, SPF, GOSI, GPSSA, and WPS rules.',
    offsetClass: 'lg:ml-16',
  },
];

const PLATFORM_TABS = [
  {
    id: 'employee-management',
    label: 'Employee Management',
    title: 'Unified 360° Employee Records',
    desc: 'Maintain complete employee profiles, contracts, skills, and residency tracking across India, Oman, Saudi Arabia, and the UAE.',
    benefits: [
      'Centralized directory for multi-entity subsidiaries',
      'Skills, contracts, and reporting hierarchy management',
      'Visa and Iqama expiry alerts built right in',
      'Role-based access across HR and managers',
    ],
    cta: 'Open HR Dashboard',
    mockup: 'employees',
    url: 'app.aixohr.com/employees',
  },
  {
    id: 'attendance',
    label: 'Attendance',
    title: 'Biometric & GPS Attendance Sync',
    desc: 'Connect hardware biometric terminals and mobile check-ins directly to shift schedules, break tracking, and overtime rules.',
    benefits: [
      'Supports ZKTeco, Suprema, and Hikvision protocols',
      'Real-time mobile GPS check-in via Flutter ESS',
      'Automated shift schedules and break tracking',
      'Reconciled work entries ready for payroll',
    ],
    cta: 'Open HR Dashboard',
    mockup: 'attendance',
    url: 'app.aixohr.com/attendance',
  },
  {
    id: 'payroll',
    label: 'Payroll',
    title: 'Automated Multi-Country Payroll',
    desc: 'Run compliant monthly payroll across 4 currencies with pre-built statutory engines, gratuity calculations, and WPS bank exports.',
    benefits: [
      'India: EPF 12%, ESI, TDS, PT, and LWF',
      'Oman: Social Protection Fund (SPF) & EOSB',
      'Saudi Arabia: GOSI, SANED, Qiwa & Mudad readiness',
      'UAE: GPSSA national pension, DEWS & WPS SIF',
    ],
    cta: 'Open HR Dashboard',
    mockup: 'payroll',
    url: 'app.aixohr.com/payroll',
  },
  {
    id: 'leave-management',
    label: 'Leave Management',
    title: 'Structured Multi-Level Approvals',
    desc: 'Configure country-specific leave policies, optional public holidays, and two-stage approval workflows with full audit history.',
    benefits: [
      'Accrual tracking and half-day leave requests',
      '1st-level manager review and HR final validation',
      'Complete audit chatter on every request',
      'Approved leaves sync directly into payroll',
    ],
    cta: 'Open HR Dashboard',
    mockup: 'leave',
    url: 'app.aixohr.com/time-off',
  },
  {
    id: 'mobile-ess',
    label: 'Mobile ESS',
    title: 'Flutter Employee Self-Service',
    desc: 'Give every employee direct mobile access to attendance, leave requests, payslips, and profile details over REST API v1.',
    benefits: [
      'Live clock-in and clock-out from mobile devices',
      'Instant leave applications and balance visibility',
      'Monthly payslip access on the go',
      'REST API v1 connected to the core HR platform',
    ],
    cta: 'Employee Self-Service',
    mockup: 'mobile',
    url: 'ess.aixohr.com/mobile',
  },
];

const STATS = [
  { key: 'profiles', target: 360, suffix: '°', title: 'Employee Profiles', sub: 'Skills, contracts & visa alerts', animate: true },
  { key: 'protocols', target: 4, suffix: '', title: 'Biometric Protocols', sub: 'ZKTeco, Suprema, Hikvision', animate: true },
  { key: 'payrolls', target: 4, suffix: '+', title: 'Country Payrolls', sub: 'IN · OM · SA · AE statutory', animate: true },
  { key: 'ess', display: 'v1', title: 'Flutter Mobile ESS', sub: 'REST API connected live', animate: false },
];

const SHOWCASE_ITEMS = [
  {
    num: '01',
    title: 'HR Dashboard',
    desc: 'Monitor workforce operations, biometric sync status, leave queues, and payroll readiness across every subsidiary from one command view.',
    variant: 'dashboard',
    url: 'app.aixohr.com/dashboard',
    tags: ['Multi-Entity', 'Overview', 'Role Scoped'],
  },
  {
    num: '02',
    title: 'Employee Profiles',
    desc: 'Store complete 360° records including contracts, skills, reporting charts, and proactive visa or Iqama expiry alerts.',
    variant: 'employees',
    url: 'app.aixohr.com/employees',
    tags: ['360° Records', 'Visa Alerts', 'Org Chart'],
  },
  {
    num: '03',
    title: 'Biometric Attendance',
    desc: 'Bridge ZKTeco, Suprema, and Hikvision devices alongside Flutter mobile GPS check-ins with shift and break automation.',
    variant: 'attendance',
    url: 'app.aixohr.com/attendance',
    tags: ['4 Protocols', 'Shifts & Breaks', 'Live Sync'],
  },
  {
    num: '04',
    title: 'Leave Approval',
    desc: 'Guide every time-off request through balance validation, manager approval, and HR sign-off with complete audit chatter.',
    variant: 'leave',
    url: 'app.aixohr.com/time-off',
    tags: ['Multi-Level', 'Half-Day', 'Audit Chatter'],
  },
  {
    num: '05',
    title: 'Payroll Processing',
    desc: 'Calculate statutory deductions, taxes, EOSB gratuity, and bank-ready WPS SIF/CSV exports across INR, OMR, SAR, and AED.',
    variant: 'payroll',
    url: 'app.aixohr.com/payroll',
    tags: ['4+ Countries', 'Statutory Engine', 'WPS Exports'],
  },
  {
    num: '06',
    title: 'Mobile Employee Self-Service',
    desc: 'Empower employees through the connected Flutter Mobile ESS app for attendance logs, leave applications, payslips, and profiles.',
    variant: 'mobile',
    url: 'ess.aixohr.com/v1',
    tags: ['Flutter App', 'REST API v1', 'Self-Service'],
  },
];

const WORKFLOW_STEPS = [
  {
    num: '01',
    title: 'Employee Onboarding',
    desc: 'Create unified 360° profiles with contracts, entity assignments, skills, and residency tracking across supported countries.',
    tags: ['Contracts', 'Entity Setup', 'Visa / Iqama'],
    variant: 'employees',
  },
  {
    num: '02',
    title: 'Attendance Tracking',
    desc: 'Sync punches automatically from ZKTeco, Suprema, Hikvision terminals, or mobile GPS check-ins into structured shift logs.',
    tags: ['Biometric Sync', 'Shifts & Breaks', 'Overtime'],
    variant: 'attendance',
  },
  {
    num: '03',
    title: 'Leave Approval',
    desc: 'Validate balances, apply country holidays, and route requests through 1st-level manager approval and HR validation.',
    tags: ['Accruals', '2-Stage Flow', 'Audit Trail'],
    variant: 'leave',
  },
  {
    num: '04',
    title: 'Payroll Calculation',
    desc: 'Run country-specific statutory rules automatically covering EPF, ESI, TDS, SPF, GOSI, SANED, GPSSA, and gratuity.',
    tags: ['Multi-Currency', 'Statutory Rules', 'EOSB'],
    variant: 'payroll',
  },
  {
    num: '05',
    title: 'Payroll Approval',
    desc: 'Review locked registers, check approved expenses and leave entries, and confirm net pay across departments before release.',
    tags: ['Register Review', 'Role Controls', 'Locked Run'],
    variant: 'dashboard',
  },
  {
    num: '06',
    title: 'Payslip Generation',
    desc: 'Publish payslips directly to Employee Self-Service and export bank-ready WPS SIF or CSV files for local clearing.',
    tags: ['WPS SIF / CSV', 'Mobile ESS', 'Archives'],
    variant: 'mobile',
  },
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
  {
    q: 'Can multiple subsidiaries and currencies be managed together?',
    a: 'Yes. AixoHR supports multi-entity organizations across INR, OMR, SAR, and AED with role-based permissions and country-specific payroll engines on one unified platform.',
  },
];

export default function OdooWebsitePortal({ jobs = [], onLoginSuccess }) {
  const rootRef = useRef(null);
  const statsRef = useRef(null);
  const stepRefs = useRef([]);

  // Existing interactive auth / careers state (preserved 100%)
  const [showLogin, setShowLogin] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [forgot, setForgot] = useState(false);
  const [applyJob, setApplyJob] = useState(null);
  const [applicantName, setApplicantName] = useState('');
  const [applicantEmail, setApplicantEmail] = useState('');
  const [appliedMsg, setAppliedMsg] = useState('');

  // Redesign UI state
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [headerTheme, setHeaderTheme] = useState('light'); // 'light' | 'dark'
  const [activeTabIdx, setActiveTabIdx] = useState(0);
  const [activeStepIdx, setActiveStepIdx] = useState(0);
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

  // Sticky header frosted blur & automatic light/dark section detection
  useEffect(() => {
    const onScroll = () => {
      setIsScrolled(window.scrollY > 12);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') return;
    const sections = Array.from(root.querySelectorAll('[data-header-theme]'));
    if (!sections.length) return;

    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((en) => en.isIntersecting)
          .sort((a, b) => Math.abs(a.boundingClientRect.top) - Math.abs(b.boundingClientRect.top));
        if (visible[0]) {
          setHeaderTheme(visible[0].target.getAttribute('data-header-theme') || 'light');
        }
      },
      { rootMargin: '-8% 0px -80% 0px', threshold: 0 }
    );

    sections.forEach((sec) => io.observe(sec));
    return () => io.disconnect();
  }, []);

  // Lock body scroll when mobile menu is open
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

  // Animate numeric statistics counters once on viewport entry
  useEffect(() => {
    const el = statsRef.current;
    if (!el) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setCounters({ profiles: 360, protocols: 4, payrolls: 4 });
      return;
    }

    const runCounters = () => {
      if (countersStartedRef.current) return;
      countersStartedRef.current = true;
      const obj = { profiles: 0, protocols: 0, payrolls: 0 };
      gsap.to(obj, {
        profiles: 360,
        protocols: 4,
        payrolls: 4,
        duration: 1.4,
        ease: 'power3.out',
        onUpdate: () => {
          setCounters({
            profiles: Math.round(obj.profiles),
            protocols: Math.round(obj.protocols),
            payrolls: Math.round(obj.payrolls),
          });
        },
      });
    };

    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          runCounters();
          io.disconnect();
        }
      },
      { threshold: 0.25 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Track active workflow step during natural vertical scroll
  useEffect(() => {
    const els = stepRefs.current.filter(Boolean);
    if (!els.length || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((en) => {
          if (en.isIntersecting) {
            const idx = Number(en.target.getAttribute('data-step-idx'));
            if (!Number.isNaN(idx)) setActiveStepIdx(idx);
          }
        });
      },
      { rootMargin: '-32% 0px -48% 0px', threshold: 0 }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  // GSAP ScrollTrigger reveals (respects prefers-reduced-motion, content always falls back visible)
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const ctx = gsap.context(() => {
      // Hero entrance (crisp, fast first-screen settle)
      gsap.from('.ax-hero-stagger', {
        y: 24,
        opacity: 0,
        duration: 0.6,
        stagger: 0.06,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });

      // Generic section reveals (750ms, translateY 40 -> 0)
      gsap.utils.toArray('.ax-reveal').forEach((el) => {
        gsap.from(el, {
          y: 40,
          opacity: 0,
          duration: 0.75,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: el,
            start: 'top 86%',
            once: true,
          },
        });
      });

      // Staggered cards (120ms delay)
      gsap.utils.toArray('.ax-stagger-group').forEach((group) => {
        const items = group.querySelectorAll('.ax-stagger-item');
        if (!items.length) return;
        gsap.from(items, {
          y: 30,
          opacity: 0,
          duration: 0.7,
          stagger: 0.12,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: group,
            start: 'top 84%',
            once: true,
          },
        });
      });

      // Showcase image scale reveal (1.06 -> 1, 1000ms)
      gsap.utils.toArray('.ax-img-reveal').forEach((img) => {
        gsap.from(img, {
          scale: 1.06,
          opacity: 0,
          duration: 1.0,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: img,
            start: 'top 86%',
            once: true,
          },
        });
      });
    }, root);

    return () => ctx.revert();
  }, []);

  const activeTab = PLATFORM_TABS[activeTabIdx] || PLATFORM_TABS[0];
  const activeStep = WORKFLOW_STEPS[activeStepIdx] || WORKFLOW_STEPS[0];
  const workflowProgressPct = ((activeStepIdx + 1) / WORKFLOW_STEPS.length) * 100;

  return (
    <div ref={rootRef} className="ax-site ax-landing-light min-h-screen">
      {/* 1. STICKY ADAPTIVE HEADER (76px height) */}
      <header
        className={`ax-header ${headerTheme === 'dark' ? 'is-dark' : 'is-light'} ${
          isScrolled ? 'is-scrolled' : ''
        }`}
      >
        <div className="ax-container flex items-center justify-between gap-6">
          <a href="#top" aria-label="aixohr home" className="inline-flex items-center shrink-0">
            <Logo variant="full" height={34} surface="light" className="ax-header-logo-light" />
            <Logo variant="full" height={34} surface="dark" className="ax-header-logo-dark" />
          </a>

          <nav className="hidden md:flex items-center gap-9" aria-label="Primary navigation">
            {NAV_LINKS.map((nav) => (
              <a
                key={nav.href}
                href={nav.href}
                className="ax-nav-link"
              >
                {nav.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={openSignIn}
              className={`hidden sm:inline-flex items-center gap-2 min-h-[42px] px-5 rounded-full text-[14px] font-bold transition-all cursor-pointer border ${
                headerTheme === 'dark'
                  ? 'border-white/25 text-white bg-white/[0.06] hover:border-[#FF5C16] hover:bg-white/12'
                  : 'border-[#101114]/18 text-[#101114] bg-white/80 hover:border-[#D41473] hover:text-[#D41473]'
              }`}
            >
              <ShieldCheck className="w-4 h-4 text-[#D41473]" strokeWidth={2} />
              Sign In
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className={`md:hidden inline-flex items-center justify-center w-11 h-11 rounded-full border cursor-pointer transition-colors ${
                headerTheme === 'dark'
                  ? 'border-white/22 text-white hover:bg-white/10'
                  : 'border-[#101114]/18 text-[#101114] hover:bg-black/5'
              }`}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="ax-mobile-drawer fixed inset-0 z-70 md:hidden bg-[#0A0B10] text-white flex flex-col justify-between p-6 pt-24 ax-tab-panel-in"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
            className="absolute top-5 right-5 w-11 h-11 rounded-full border border-white/20 flex items-center justify-center text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <nav className="flex flex-col gap-5">
            {NAV_LINKS.map((nav) => (
              <a
                key={nav.href}
                href={nav.href}
                onClick={() => setMobileMenuOpen(false)}
                className="text-[28px] font-extrabold tracking-tight text-white/90 hover:text-[#FF5C16] transition-colors"
              >
                {nav.label}
              </a>
            ))}
          </nav>

          <div className="space-y-4 pt-6 border-t border-white/12">
            <button type="button" onClick={openSignIn} className="ax-cta-primary w-full">
              <ShieldCheck className="w-4 h-4" />
              Sign In to aixohr
            </button>
            <p className="text-[12px] text-white/55 text-center">
              India · Oman · Saudi Arabia · UAE
            </p>
          </div>
        </div>
      )}

      {/* 2. HERO SECTION — FIRST SCREEN (#F5F6F8, 48% / 52% split) */}
      <section
        id="top"
        data-header-theme="light"
        className="relative bg-[#F5F6F8] min-h-[min(100svh,940px)] pt-[calc(var(--ax-header-h)+28px)] pb-16 lg:pb-20 flex items-center overflow-x-clip"
      >
        <div className="ax-container">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* LEFT — 48% (~6 cols) */}
            <div className="lg:col-span-6 space-y-6">
              <div className="ax-hero-stagger">
                <span className="ax-eyebrow text-[#D41473] bg-white border border-[#101114]/8 px-3.5 py-1.5 rounded-full shadow-[0_6px_16px_-10px_rgba(16,17,20,0.2)]">
                  <span className="w-2 h-2 rounded-full" style={{ background: 'linear-gradient(110deg,#D41473,#FF5C16)' }} />
                  Multi-Country HR &amp; Payroll Platform
                </span>
              </div>

              <h1 className="ax-hero-stagger ax-hero-title">
                Unified Multi-Country
                <br />
                HR &amp; Payroll.{' '}
                <span className="ax-grad-text block sm:inline">Built for Control.</span>
              </h1>

              <p className="ax-hero-stagger text-[16px] sm:text-[18px] text-[#626570] leading-[1.65] max-w-[540px] font-medium">
                Manage your entire workforce across borders, from employee onboarding and biometric attendance to multi-level leave approvals and automated payroll.
              </p>

              <div className="ax-hero-stagger flex flex-wrap items-center gap-3.5 pt-2">
                <button type="button" onClick={openSignIn} className="ax-cta-primary">
                  Open HR Dashboard
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button type="button" onClick={openSignIn} className="ax-cta-secondary">
                  Employee Self-Service
                </button>
              </div>

              <div className="ax-hero-stagger pt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] font-bold text-[#626570]">
                <span className="uppercase tracking-[0.12em] text-[11px] text-[#101114]">Supported:</span>
                <span>India</span>
                <span className="text-[#D41473]">•</span>
                <span>Oman</span>
                <span className="text-[#FF5C16]">•</span>
                <span>Saudi Arabia</span>
                <span className="text-[#FFB800]">•</span>
                <span>UAE</span>
              </div>
            </div>

            {/* RIGHT — 52% (~6 cols) Animated Payroll Processing Machine */}
            <div className="lg:col-span-6 ax-hero-stagger">
              <PayrollMachineHero />
            </div>
          </div>
        </div>
      </section>

      {/* 3. SECOND SECTION — HR CHALLENGES (Rounded #121310 panel inside #F5F6F8) */}
      <section data-header-theme="light" className="bg-[#F5F6F8] py-12 sm:py-16 lg:py-20">
        <div className="ax-container">
          <div className="ax-reveal rounded-[22px] bg-[#121310] text-white px-6 py-12 sm:px-10 sm:py-16 lg:px-16 lg:py-20 grid lg:grid-cols-12 gap-12 lg:gap-10 items-center relative overflow-hidden">
            {/* Subtle corner ambient glow */}
            <div
              aria-hidden="true"
              className="absolute -top-24 -left-24 w-72 h-72 rounded-full pointer-events-none blur-3xl opacity-20"
              style={{ background: 'radial-gradient(circle, #D41473, #FF5C16, transparent 70%)' }}
            />

            {/* LEFT: 3 progressively offset dark cards */}
            <div className="lg:col-span-6 space-y-4 ax-stagger-group relative z-10">
              {CHALLENGE_CARDS.map((card) => (
                <div
                  key={card.title}
                  className={`ax-stagger-item ax-hover-lift ${card.offsetClass} bg-[#191A20] border border-white/10 rounded-[18px] p-4 sm:p-5 flex items-center gap-4 shadow-[0_18px_36px_-18px_rgba(0,0,0,0.65)]`}
                >
                  <div
                    className="w-12 h-12 rounded-[14px] shrink-0 flex items-center justify-center text-white shadow-[0_10px_24px_-6px_rgba(255,92,22,0.55)]"
                    style={{ background: 'linear-gradient(110deg, #D41473, #FF5C16)' }}
                  >
                    <card.icon className="w-6 h-6" strokeWidth={1.85} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[16px] sm:text-[17px] font-bold text-white leading-snug">
                      {card.title}
                    </div>
                    <div className="text-[13px] text-white/60 mt-0.5 leading-snug">
                      {card.sub}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* RIGHT: Copy & CTA */}
            <div className="lg:col-span-6 space-y-6 relative z-10 lg:pl-6">
              <span className="ax-eyebrow text-[#FFB800]">Connected HR Operations</span>
              <h2 className="ax-section-title text-white">
                Is Your HR Process Slowing You Down?
              </h2>
              <p className="text-[16px] sm:text-[18px] text-white/70 leading-relaxed max-w-[480px]">
                Bring employee management, attendance, approvals, and payroll together in one connected platform.
              </p>
              <div className="pt-2">
                <a href="#platform" className="ax-cta-primary">
                  Explore AixoHR
                  <ArrowRight className="w-4 h-4" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. PLATFORM FEATURES — FULL-WIDTH DARK SECTION (#0A0B10) */}
      <section
        id="platform"
        data-header-theme="dark"
        className="bg-[#0A0B10] text-white ax-section-pad"
      >
        <div className="ax-container space-y-12">
          <div className="grid lg:grid-cols-12 gap-6 items-end ax-reveal">
            <div className="lg:col-span-7 space-y-3">
              <span className="ax-eyebrow text-[#FF5C16]">Our Platform</span>
              <h2 className="ax-section-title text-white">
                Everything Your HR{' '}
                <span className="ax-grad-text">Team Needs.</span>
              </h2>
            </div>
            <div className="lg:col-span-5">
              <p className="text-[16px] sm:text-[17px] text-white/65 leading-relaxed">
                Switch between core modules to see how AixoHR connects workforce records, biometrics, approvals, and statutory payroll end to end.
              </p>
            </div>
          </div>

          {/* Keyboard-accessible Pill Tabs */}
          <div
            role="tablist"
            aria-label="AixoHR platform modules"
            className="flex flex-wrap gap-2.5"
          >
            {PLATFORM_TABS.map((tab, idx) => {
              const isActive = idx === activeTabIdx;
              return (
                <button
                  key={tab.id}
                  id={`tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-controls={`panel-${tab.id}`}
                  onClick={() => setActiveTabIdx(idx)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowRight') {
                      setActiveTabIdx((idx + 1) % PLATFORM_TABS.length);
                    } else if (e.key === 'ArrowLeft') {
                      setActiveTabIdx((idx - 1 + PLATFORM_TABS.length) % PLATFORM_TABS.length);
                    }
                  }}
                  className={`px-5 min-h-[44px] rounded-full text-[13px] sm:text-[14px] font-bold transition-all cursor-pointer border ${
                    isActive
                      ? 'text-white border-transparent shadow-[0_10px_26px_-8px_rgba(212,20,115,0.6)]'
                      : 'bg-transparent text-white/80 border-white/22 hover:border-white/55 hover:text-white'
                  }`}
                  style={isActive ? { background: 'linear-gradient(110deg, #D41473, #FF5C16)' } : undefined}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Two-Column Active Tab Content */}
          <div
            id={`panel-${activeTab.id}`}
            role="tabpanel"
            aria-labelledby={`tab-${activeTab.id}`}
            className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-center pt-2"
          >
            <div key={`copy-${activeTab.id}`} className="lg:col-span-5 space-y-6 ax-tab-panel-in">
              <h3 className="text-[28px] sm:text-[34px] font-extrabold text-white tracking-tight leading-[1.14]">
                {activeTab.title}
              </h3>
              <p className="text-[16px] text-white/70 leading-relaxed">
                {activeTab.desc}
              </p>
              <ul className="space-y-3 pt-1">
                {activeTab.benefits.map((b) => (
                  <li key={b} className="flex items-start gap-3 text-[15px] text-white/88 font-medium">
                    <span
                      className="w-5 h-5 rounded-full shrink-0 mt-0.5 flex items-center justify-center text-white"
                      style={{ background: 'linear-gradient(110deg, #D41473, #FF5C16)' }}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={2.5} />
                    </span>
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
              <div className="pt-2">
                <button type="button" onClick={openSignIn} className="ax-cta-primary">
                  {activeTab.cta}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div key={`shot-${activeTab.id}`} className="lg:col-span-7 ax-shot-panel-in">
              <DeviceFrame title={activeTab.label} url={activeTab.url} dark>
                <MockupScreen variant={activeTab.mockup} dark />
              </DeviceFrame>
            </div>
          </div>
        </div>
      </section>

      {/* 5. STATISTICS SECTION (Verified Original Values) */}
      <section
        ref={statsRef}
        data-header-theme="light"
        className="bg-white border-b border-[#101114]/8 py-16 sm:py-20"
      >
        <div className="ax-container">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-6">
            {STATS.map((s, idx) => (
              <div
                key={s.key}
                className={`space-y-2.5 ${
                  idx > 0 ? 'lg:border-l lg:border-[#101114]/10 lg:pl-8' : ''
                }`}
              >
                <span
                  aria-hidden="true"
                  className="block w-10 h-1 rounded-full"
                  style={{
                    background:
                      idx % 2 === 0
                        ? 'linear-gradient(90deg, #D41473, #FF5C16)'
                        : 'linear-gradient(90deg, #FFB800, #FF5C16)',
                  }}
                />
                <div className="text-[40px] sm:text-[52px] font-extrabold text-[#101114] tracking-[-0.04em] leading-none ax-mono pt-1">
                  {s.animate ? `${counters[s.key]}${s.suffix}` : s.display}
                </div>
                <div className="text-[16px] font-extrabold text-[#101114] pt-1">
                  {s.title}
                </div>
                <div className="text-[13px] font-medium text-[#626570] leading-snug">
                  {s.sub}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. PRODUCT SHOWCASE (01-06 Alternating Screens) */}
      <section data-header-theme="light" className="bg-[#F5F6F8] ax-section-pad">
        <div className="ax-container space-y-16 lg:space-y-24">
          <div className="grid lg:grid-cols-12 gap-6 items-end ax-reveal">
            <div className="lg:col-span-7 space-y-3">
              <span className="ax-eyebrow text-[#D41473]">Product Showcase</span>
              <h2 className="ax-section-title text-[#101114]">
                Built for Clarity Across Every{' '}
                <span className="ax-grad-text">HR Screen.</span>
              </h2>
            </div>
            <div className="lg:col-span-5">
              <p className="text-[16px] sm:text-[17px] text-[#626570] leading-relaxed">
                Representative interface previews using fictional sample data—no real employee records exposed.
              </p>
            </div>
          </div>

          <div className="space-y-16 lg:space-y-24">
            {SHOWCASE_ITEMS.map((item, idx) => {
              const reverse = idx % 2 === 1;
              return (
                <div
                  key={item.num}
                  className="grid lg:grid-cols-12 gap-8 lg:gap-14 items-center"
                >
                  <div
                    className={`lg:col-span-5 space-y-5 ax-reveal ${
                      reverse ? 'lg:order-2' : 'lg:order-1'
                    }`}
                  >
                    <span className="ax-mono text-[13px] font-bold tracking-[0.14em] ax-grad-text">
                      {item.num} / 06
                    </span>
                    <h3 className="text-[28px] sm:text-[34px] font-extrabold text-[#101114] tracking-tight leading-[1.12]">
                      {item.title}
                    </h3>
                    <p className="text-[16px] text-[#626570] leading-relaxed">
                      {item.desc}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {item.tags.map((t) => (
                        <span
                          key={t}
                          className="px-3 py-1 rounded-full text-[12px] font-bold bg-white border border-[#101114]/10 text-[#101114]"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div
                    className={`lg:col-span-7 ax-showcase-frame ax-img-reveal ${
                      reverse ? 'lg:order-1' : 'lg:order-2'
                    }`}
                  >
                    <div className="ax-showcase-inner">
                      <DeviceFrame title={item.title} url={item.url} dark={idx % 2 === 0}>
                        <MockupScreen variant={item.variant} dark={idx % 2 === 0} />
                      </DeviceFrame>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 7. MULTI-COUNTRY COMPLIANCE (Interactive Dotted Map) */}
      <section
        id="compliance"
        data-header-theme="light"
        className="bg-white ax-section-pad border-y border-[#101114]/8"
      >
        <div className="ax-container space-y-10">
          <div className="grid lg:grid-cols-12 gap-6 items-end ax-reveal">
            <div className="lg:col-span-7 space-y-3">
              <span className="ax-eyebrow text-[#FF5C16]">Multi-Country Compliance</span>
              <h2 className="ax-section-title text-[#101114]">
                Local Statutory Rules.{' '}
                <span className="ax-grad-text">One Platform.</span>
              </h2>
            </div>
            <div className="lg:col-span-5">
              <p className="text-[16px] sm:text-[17px] text-[#626570] leading-relaxed">
                Select India, Oman, Saudi Arabia, or the UAE to review verified payroll, pension, and WPS export capabilities.
              </p>
            </div>
          </div>

          <div className="ax-reveal">
            <ComplianceWorldMap />
          </div>
        </div>
      </section>

      {/* 8. WORKFLOW SECTION (Sticky Heading + Preview Stage + Scrolling Steps) */}
      <section
        id="workflows"
        data-header-theme="dark"
        className="bg-[#0A0B10] text-white ax-section-pad"
      >
        <div className="ax-container">
          <div className="grid lg:grid-cols-12 gap-12 lg:gap-14 items-start">
            {/* Sticky Left Column (Heading + Live Stage Preview on desktop) */}
            <div className="lg:col-span-5 lg:sticky lg:top-[108px] space-y-7">
              <div className="space-y-3">
                <span className="ax-eyebrow text-[#FFB800]">Workflow Timeline</span>
                <h2 className="ax-section-title text-white">
                  From Onboarding to{' '}
                  <span className="ax-grad-text">Payroll.</span>
                </h2>
                <p className="text-[16px] text-white/65 leading-relaxed">
                  Every step connects seamlessly so attendance, approvals, and statutory calculations stay audit-ready.
                </p>
              </div>

              <div className="hidden lg:block">
                <DeviceFrame
                  title={`${activeStep.num} · ${activeStep.title}`}
                  url="app.aixohr.com/workflow"
                  dark
                >
                  <div key={activeStep.num} className="ax-tab-panel-in">
                    <MockupScreen variant={activeStep.variant} dark />
                  </div>
                </DeviceFrame>
              </div>
            </div>

            {/* Right Scrolling Process Steps */}
            <div className="lg:col-span-7 relative pl-8 sm:pl-12">
              {/* Background vertical rail */}
              <div aria-hidden="true" className="absolute left-3 sm:left-4 top-2 bottom-2 w-[2px] bg-white/12 rounded-full" />
              {/* Animated gradient progress fill */}
              <div
                aria-hidden="true"
                className="absolute left-3 sm:left-4 top-2 w-[2px] rounded-full transition-all duration-500"
                style={{
                  height: `${workflowProgressPct}%`,
                  background: 'linear-gradient(180deg, #D41473, #FF5C16, #FFB800)',
                }}
              />

              <div className="space-y-8 sm:space-y-12">
                {WORKFLOW_STEPS.map((step, idx) => {
                  const isActive = idx === activeStepIdx;
                  return (
                    <div
                      key={step.num}
                      data-step-idx={idx}
                      ref={(el) => {
                        stepRefs.current[idx] = el;
                      }}
                      onClick={() => setActiveStepIdx(idx)}
                      className={`relative rounded-[20px] p-6 sm:p-7 border transition-all duration-300 cursor-pointer ${
                        isActive
                          ? 'bg-[#191A20] border-[#D41473]/60 shadow-[0_24px_50px_-24px_rgba(212,20,115,0.45)]'
                          : 'bg-white/[0.03] border-white/10 hover:border-white/25'
                      }`}
                    >
                      {/* Step marker node on progress rail */}
                      <span
                        aria-hidden="true"
                        className={`absolute -left-[29px] sm:-left-[41px] top-8 w-5 h-5 rounded-full flex items-center justify-center border-2 transition-all ${
                          isActive
                            ? 'border-[#FF5C16] bg-[#D41473] scale-110'
                            : 'border-white/25 bg-[#0A0B10]'
                        }`}
                      />

                      <div className="flex items-center gap-3 mb-2">
                        <span
                          className={`ax-mono text-[12px] font-bold px-2.5 py-1 rounded-full ${
                            isActive ? 'text-white' : 'text-white/65 bg-white/8'
                          }`}
                          style={isActive ? { background: 'linear-gradient(110deg, #D41473, #FF5C16)' } : undefined}
                        >
                          {step.num}
                        </span>
                        <h3 className="text-[22px] font-extrabold text-white tracking-tight">
                          {step.title}
                        </h3>
                      </div>

                      <p className="text-[15px] text-white/70 leading-relaxed">
                        {step.desc}
                      </p>

                      <div className="flex flex-wrap gap-2 mt-4">
                        {step.tags.map((t) => (
                          <span
                            key={t}
                            className="px-3 py-1 rounded-full text-[11px] font-bold bg-white/[0.06] text-white/80 border border-white/10"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 9. MOBILE APPLICATION SECTION (Flutter Mobile ESS) */}
      <section
        id="mobile"
        data-header-theme="dark"
        className="bg-[#0A0B10] text-white border-t border-white/8 ax-section-pad overflow-x-clip"
      >
        <div className="ax-container">
          <div className="grid lg:grid-cols-12 gap-12 lg:gap-10 items-center">
            <div className="lg:col-span-6 space-y-6 ax-reveal">
              <span className="ax-eyebrow text-[#FFB800]">
                <Smartphone className="w-4 h-4" /> Flutter Mobile ESS v1
              </span>
              <h2 className="ax-section-title text-white">
                Self-Service in Every{' '}
                <span className="ax-grad-accent-text">Employee&apos;s Pocket.</span>
              </h2>
              <p className="text-[16px] sm:text-[18px] text-white/70 leading-relaxed max-w-[520px]">
                Connected live over REST API v1 so your workforce stays updated on attendance, leaves, payslips, and profiles from anywhere.
              </p>

              <div className="grid sm:grid-cols-2 gap-3.5 pt-2">
                {[
                  { icon: Clock, title: 'Attendance', sub: 'GPS check-in & daily logs' },
                  { icon: CalendarDays, title: 'Leave Requests', sub: 'Apply & track approvals' },
                  { icon: Wallet, title: 'Payslips', sub: 'View monthly breakdowns' },
                  { icon: Users, title: 'Employee Profile', sub: 'Contracts & visa alerts' },
                ].map((f) => (
                  <div key={f.title} className="rounded-[18px] bg-[#191A20] border border-white/10 p-4 flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-[12px] shrink-0 flex items-center justify-center text-white" style={{ background: 'linear-gradient(110deg, #D41473, #FF5C16)' }}>
                      <f.icon className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-[15px] font-bold text-white">{f.title}</div>
                      <div className="text-[12px] text-white/60 mt-0.5">{f.sub}</div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-2">
                <button type="button" onClick={openSignIn} className="ax-cta-secondary-dark">
                  Employee Self-Service
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 flex justify-center ax-reveal">
              <SmartphoneEssMockup />
            </div>
          </div>
        </div>
      </section>

      {/* 10. CAREERS / OPEN POSITIONS */}
      <section
        id="careers"
        data-header-theme="light"
        className="bg-[#F5F6F8] text-[#101114] ax-section-pad"
      >
        <div className="ax-container space-y-10">
          <div className="grid lg:grid-cols-12 gap-6 items-end ax-reveal">
            <div className="lg:col-span-7 space-y-3">
              <span className="ax-eyebrow text-[#D41473]">Careers</span>
              <h2 className="ax-section-title text-[#101114]">
                Open positions.
              </h2>
            </div>
            <div className="lg:col-span-5">
              <p className="text-[16px] sm:text-[17px] text-[#626570] leading-relaxed">
                Apply directly online—candidates enter the AixoHR Recruitment Pipeline immediately.
              </p>
            </div>
          </div>

          {jobs.length > 0 ? (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 ax-stagger-group">
              {jobs.map((job) => (
                <div
                  key={job.id}
                  className="ax-stagger-item ax-hover-lift bg-white border border-[#101114]/10 rounded-[22px] p-7 flex flex-col justify-between shadow-[0_14px_34px_-22px_rgba(16,17,20,0.18)]"
                >
                  <div>
                    <div className="flex items-center justify-between text-[12px] font-bold uppercase tracking-wider mb-4 gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[#D41473]">
                        <Briefcase className="w-3.5 h-3.5" /> {job.no_of_recruitment} Open
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-[#626570]">
                        <MapPin className="w-3.5 h-3.5" /> {job.location}
                      </span>
                    </div>
                    <h3 className="text-[20px] font-extrabold text-[#101114] tracking-tight">
                      {job.name}
                    </h3>
                    <p className="text-[14px] text-[#626570] mt-2 leading-relaxed">
                      {job.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setApplyJob(job)}
                    className="ax-cta-primary w-full mt-7"
                  >
                    Apply Now
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-white border border-[#101114]/10 rounded-[22px] p-8 sm:p-10 text-center space-y-3">
              <div className="text-[18px] font-extrabold text-[#101114]">
                No open roles listed right now
              </div>
              <p className="text-[15px] text-[#626570] max-w-md mx-auto">
                Published roles from your AixoHR Recruitment Pipeline automatically appear here.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* 11. FAQ SECTION */}
      <section
        id="faq"
        data-header-theme="light"
        className="bg-white ax-section-pad border-t border-[#101114]/8"
      >
        <div className="ax-container">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-14 items-start">
            <div className="lg:col-span-5 space-y-5 lg:sticky lg:top-[110px] ax-reveal">
              <span className="ax-eyebrow text-[#FF5C16]">FAQ</span>
              <h2 className="ax-section-title text-[#101114]">
                Questions Before You{' '}
                <span className="ax-grad-text">Get Started.</span>
              </h2>
              <p className="text-[16px] text-[#626570] leading-relaxed">
                Straight answers based on verified AixoHR platform capabilities across India and GCC operations.
              </p>
              <div className="pt-2">
                <button type="button" onClick={openSignIn} className="ax-cta-primary">
                  Open HR Dashboard
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-7 space-y-3.5 ax-reveal">
              {FAQS.map((item, idx) => {
                const isOpen = idx === openFaqIdx;
                return (
                  <div
                    key={item.q}
                    className={`rounded-[20px] border transition-colors ${
                      isOpen
                        ? 'bg-[#F5F6F8] border-[#D41473]/35'
                        : 'bg-white border-[#101114]/10 hover:border-[#101114]/25'
                    }`}
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={`faq-panel-${idx}`}
                      onClick={() => setOpenFaqIdx(isOpen ? -1 : idx)}
                      className="w-full text-left px-6 py-5 flex items-center justify-between gap-4 cursor-pointer"
                    >
                      <span className="text-[16px] sm:text-[17px] font-bold text-[#101114] leading-snug">
                        {item.q}
                      </span>
                      <span
                        className={`w-9 h-9 rounded-full shrink-0 flex items-center justify-center transition-colors ${
                          isOpen ? 'text-white' : 'bg-[#F5F6F8] text-[#101114]'
                        }`}
                        style={isOpen ? { background: 'linear-gradient(110deg,#D41473,#FF5C16)' } : undefined}
                      >
                        {isOpen ? <Minus className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                      </span>
                    </button>
                    <div
                      id={`faq-panel-${idx}`}
                      className={`ax-accordion-body ${isOpen ? 'is-open' : ''}`}
                    >
                      <div className="ax-accordion-inner px-6 pb-5 text-[15px] text-[#626570] leading-relaxed">
                        {item.a}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 12. PREMIUM DARK FOOTER (#0A0B10) */}
      <footer
        data-header-theme="dark"
        className="ax-footer bg-[#0A0B10] text-white/75 border-t border-white/10 pt-16 pb-10"
      >
        <div className="ax-container space-y-12">
          <div className="grid md:grid-cols-12 gap-10">
            <div className="md:col-span-5 space-y-4">
              <Logo variant="full" height={34} surface="dark" />
              <p className="text-[14px] text-white/60 leading-relaxed max-w-sm">
                Unified multi-country HR, biometric attendance, multi-level leave approvals, and automated statutory payroll for India, Oman, Saudi Arabia, and the UAE.
              </p>
              <div className="inline-flex items-center gap-2 text-[12px] font-semibold text-white/70 pt-1">
                <Smartphone className="w-4 h-4 text-[#FF5C16]" />
                Flutter Mobile App REST API v1 Ready
              </div>
            </div>

            <div className="md:col-span-3 space-y-3">
              <div className="text-[12px] font-bold uppercase tracking-[0.14em] text-white">
                Platform
              </div>
              <ul className="space-y-2.5 text-[14px]">
                {NAV_LINKS.map((nav) => (
                  <li key={nav.href}>
                    <a href={nav.href} className="hover:text-white transition-colors">
                      {nav.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            <div className="md:col-span-4 space-y-3">
              <div className="text-[12px] font-bold uppercase tracking-[0.14em] text-white">
                Access &amp; Policies
              </div>
              <ul className="space-y-2.5 text-[14px]">
                <li>
                  <button type="button" onClick={openSignIn} className="hover:text-white transition-colors cursor-pointer">
                    Sign In to Workspace
                  </button>
                </li>
                <li>
                  <a href="#mobile" className="hover:text-white transition-colors">
                    Mobile Employee Self-Service
                  </a>
                </li>
                <li>
                  <a href="#faq" className="hover:text-white transition-colors">
                    Frequently Asked Questions
                  </a>
                </li>
                <li className="flex items-center gap-4 pt-1 text-[13px] text-white/55">
                  <a href="#compliance" className="hover:text-white transition-colors">
                    Privacy Policy
                  </a>
                  <span>·</span>
                  <a href="#compliance" className="hover:text-white transition-colors">
                    Terms and Conditions
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-8 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-[12px] text-white/50 sm:pr-16">
            <span>© {new Date().getFullYear()} aixohr. Multi-Country Enterprise HR &amp; Payroll.</span>
            <span className="ax-mono">India · Oman · Saudi Arabia · UAE</span>
          </div>
        </div>
      </footer>

      {/* Preserved Floating Quick-Login Launcher */}
      <button
        type="button"
        onClick={openSignIn}
        aria-label="Sign in to aixohr"
        title="Sign in to aixohr"
        className="fixed bottom-5 right-5 z-50 w-12 h-12 rounded-full text-white shadow-[0_14px_32px_-8px_rgba(212,20,115,0.65)] flex items-center justify-center hover:scale-105 transition-transform cursor-pointer"
        style={{ background: 'linear-gradient(110deg, #D41473, #FF5C16)' }}
      >
        <MessageSquare className="w-5 h-5" strokeWidth={1.85} />
      </button>

      {/* Preserved Sign In Modal */}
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

      {/* Preserved Apply Job Modal */}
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
