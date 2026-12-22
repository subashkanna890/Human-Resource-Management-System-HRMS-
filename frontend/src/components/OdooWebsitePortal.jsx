import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowDown, ArrowRight, Briefcase, CalendarDays, ChevronRight,
  Clock, FileText, Fingerprint, MapPin, Menu, Minus, Pause, Play,
  Plus, ShieldCheck, Smartphone, Users, Wallet, X,
} from 'lucide-react';
import Logo from './Logo';
import LoginModal from './LoginModal';
import { api } from '../api';
import { Button, Field, Input, Modal } from './ui';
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

const HERO_CARDS = [
  {
    key: 'people',
    icon: Users,
    title: 'People Management',
    desc: 'Manage employee information, contracts and documents from one connected workspace.',
    theme: 'black',
  },
  {
    key: 'payroll',
    icon: Wallet,
    title: 'Smart Payroll',
    desc: 'Simplify multi-country payroll processing and salary management.',
    theme: 'gold',
  },
  {
    key: 'compliance',
    icon: ShieldCheck,
    title: 'Compliance',
    desc: 'Manage supported country-specific workforce and statutory requirements.',
    theme: 'black',
  },
];

const CIRCLE_PILLARS = [
  {
    label: 'People',
    sub: '360° profiles & hierarchies',
    image: '/assets/hero/aixohr-workforce-bw.jpg',
    position: 'center 25%',
  },
  {
    label: 'Payroll',
    sub: 'Multi-country statutory engine',
    image: '/assets/hero/aixohr-hero-bg.jpg',
    position: 'left center',
  },
  {
    label: 'Compliance',
    sub: 'IN · OM · SA · AE rules',
    image: '/assets/hero/aixohr-hero-bg.jpg',
    position: 'right center',
  },
];

const MODULE_CARDS = [
  { icon: Users, title: 'Employee Management', desc: 'Maintain 360° profiles, skills, contracts, and proactive visa or Iqama expiry alerts across subsidiaries.', target: '#showcase' },
  { icon: Fingerprint, title: 'Biometric Attendance', desc: 'Connect ZKTeco, Suprema, and Hikvision terminals with mobile GPS check-ins, shifts, and overtime rules.', target: '#showcase' },
  { icon: Wallet, title: 'Payroll Automation', desc: 'Calculate EPF, ESI, TDS, SPF, GOSI, GPSSA, gratuity, and bank-ready WPS SIF/CSV exports automatically.', target: '#compliance' },
  { icon: CalendarDays, title: 'Leave Management', desc: 'Country-specific leave policies, optional holidays, half-day requests, and two-stage approval workflows.', target: '#workflows' },
  { icon: FileText, title: 'Document Management', desc: 'Centralize employee contracts, identification records, and renewal tracking in one secure workspace.', target: '#showcase' },
  { icon: Smartphone, title: 'Mobile Employee Self-Service', desc: 'Flutter Mobile ESS v1 connected via REST API for attendance logs, leaves, payslips, and profiles.', target: '#mobile' },
];

const MASONRY_ITEMS = [
  { num: '01', title: 'HR Dashboard', tag: 'Overview', variant: 'dashboard', url: 'app.aixohr.com/dashboard', dark: true, tall: true },
  { num: '02', title: 'Employee Profile', tag: 'Directory', variant: 'employees', url: 'app.aixohr.com/employees', dark: false, tall: false },
  { num: '03', title: 'Attendance', tag: 'Biometrics', variant: 'attendance', url: 'app.aixohr.com/attendance', dark: true, tall: true },
  { num: '04', title: 'Payroll', tag: 'Statutory', variant: 'payroll', url: 'app.aixohr.com/payroll', dark: false, tall: false },
  { num: '05', title: 'Leave Management', tag: 'Approvals', variant: 'leave', url: 'app.aixohr.com/time-off', dark: true, tall: false },
  { num: '06', title: 'Mobile ESS', tag: 'Flutter v1', variant: 'mobile', url: 'ess.aixohr.com/v1', dark: false, tall: true },
];

const STATS = [
  { key: 'profiles', target: 360, suffix: '°', label: 'Employee Profiles', sub: 'Skills, contracts & visa alerts', animate: true },
  { key: 'protocols', target: 4, suffix: '', label: 'Biometric Protocols', sub: 'ZKTeco, Suprema, Hikvision', animate: true },
  { key: 'payrolls', target: 4, suffix: '+', label: 'Country Payrolls', sub: 'IN · OM · SA · AE statutory', animate: true },
  { key: 'ess', display: 'v1', label: 'Flutter Mobile ESS', sub: 'REST API connected live', animate: false },
];

const WORKFLOW_STEPS = [
  { num: '01', title: 'Employee Onboarding', desc: 'Create unified 360° profiles with contracts, entity assignments, skills, and residency tracking.' },
  { num: '02', title: 'Attendance Tracking', desc: 'Sync punches automatically from biometric terminals or mobile GPS check-ins into shift logs.' },
  { num: '03', title: 'Leave Approval', desc: 'Validate balances and route requests through 1st-level manager review and HR sign-off.' },
  { num: '04', title: 'Payroll Calculation', desc: 'Apply pre-built statutory rules across India, Oman, Saudi Arabia, and the UAE.' },
  { num: '05', title: 'Payroll Approval', desc: 'Review locked registers, confirm net pay, and maintain a complete audit trail.' },
  { num: '06', title: 'Payslip Generation', desc: 'Publish payslips to Mobile ESS and export bank-ready WPS SIF or CSV files.' },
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

  // Homepage UI state
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [heroPaused, setHeroPaused] = useState(false);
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

  // Animate numeric counters on viewport entry
  useEffect(() => {
    const el = statsRef.current;
    if (!el) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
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
      { threshold: 0.2 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // GSAP ScrollTrigger choreography (safe with prefers-reduced-motion)
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const ctx = gsap.context(() => {
      // Hero staged reveal
      gsap.from('.ax-h-line', {
        y: 36,
        opacity: 0,
        duration: 0.7,
        stagger: 0.14,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });

      // Scroll-triggered reveals
      gsap.utils.toArray('.ax-reveal').forEach((el) => {
        gsap.from(el, {
          y: 36,
          opacity: 0,
          duration: 0.7,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
          scrollTrigger: { trigger: el, start: 'top 86%', once: true },
        });
      });

      // Staggered cards
      gsap.utils.toArray('.ax-stagger-group').forEach((grp) => {
        const items = grp.querySelectorAll('.ax-stagger-item');
        if (!items.length) return;
        gsap.from(items, {
          y: 40,
          opacity: 0,
          duration: 0.65,
          stagger: 0.12,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
          scrollTrigger: { trigger: grp, start: 'top 85%', once: true },
        });
      });
    }, root);

    return () => ctx.revert();
  }, []);

  return (
    <div ref={rootRef} className="ax-site ax-landing-light min-h-screen">
      {/* PHASE 4 — TRANSPARENT -> STICKY LIGHT HEADER */}
      <header className={`ax-header ${isScrolled ? 'is-scrolled' : ''}`}>
        <div className="ax-container flex items-center justify-between gap-6">
          <a href="#top" aria-label="aixohr home" className="inline-flex items-center shrink-0">
            <Logo variant="full" height={34} surface="dark" className="ax-logo-for-dark" />
            <Logo variant="full" height={32} surface="light" className="ax-logo-for-light" />
          </a>

          <nav className="hidden md:flex items-center gap-8" aria-label="Primary navigation">
            {NAV_LINKS.map((nav) => (
              <a key={nav.href} href={nav.href} className="ax-nav-link">
                {nav.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={openSignIn}
              className={`hidden sm:inline-flex items-center gap-2 min-h-[40px] px-5 rounded-[2px] text-[12.5px] font-semibold uppercase tracking-[0.08em] transition-all cursor-pointer border ${
                isScrolled
                  ? 'border-[#111111] bg-[#000000] text-white hover:bg-[#FFB800] hover:border-[#FFB800] hover:text-black'
                  : 'border-white/75 text-white bg-transparent hover:bg-[#FFB800] hover:border-[#FFB800] hover:text-black'
              }`}
            >
              Sign In
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className={`md:hidden inline-flex items-center justify-center w-10 h-10 rounded-[2px] border cursor-pointer transition-colors ${
                isScrolled ? 'border-[#111111]/25 text-[#111111]' : 'border-white/40 text-white'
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
          className="ax-mobile-drawer fixed inset-0 z-70 md:hidden bg-[#000000] text-white flex flex-col justify-between p-6 pt-24 ax-fade-in"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
            className="absolute top-5 right-5 w-10 h-10 rounded-[2px] border border-white/25 flex items-center justify-center text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <nav className="flex flex-col gap-6">
            {NAV_LINKS.map((nav) => (
              <a
                key={nav.href}
                href={nav.href}
                onClick={() => setMobileMenuOpen(false)}
                className="text-[28px] font-semibold tracking-tight text-white hover:text-[#FFB800] transition-colors"
              >
                {nav.label}
              </a>
            ))}
          </nav>

          <div className="space-y-4 pt-6 border-t border-white/15">
            <button type="button" onClick={openSignIn} className="ax-btn-gold w-full">
              Sign In
              <ArrowRight className="w-4 h-4" />
            </button>
            <p className="text-[12px] text-white/55 text-center uppercase tracking-widest">
              India · Oman · Saudi Arabia · UAE
            </p>
          </div>
        </div>
      )}

      {/* PHASE 3 — FULL-SCREEN CINEMATIC HERO (Centered, B&W Photo + Gold Highlights) */}
      <section
        id="top"
        className={`relative min-h-[100svh] flex flex-col items-center justify-center overflow-hidden bg-[#000000] text-white pt-[96px] pb-[140px] ${
          heroPaused ? 'ax-hero-paused' : ''
        }`}
      >
        {/* Cinematic B&W Architectural Background Photo */}
        <img
          src="/assets/hero/aixohr-hero-bg.jpg"
          alt=""
          aria-hidden="true"
          className="ax-hero-photo absolute inset-0 w-full h-full object-cover object-center opacity-70"
        />
        {/* Halftone texture + dark readability overlay */}
        <div aria-hidden="true" className="ax-halftone absolute inset-0 opacity-35 pointer-events-none" />
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(180deg, rgba(0,0,0,0.72) 0%, rgba(0,0,0,0.58) 45%, rgba(0,0,0,0.88) 100%)',
          }}
        />

        {/* Pause background motion button (subtle bottom-left) */}
        <button
          type="button"
          onClick={() => setHeroPaused((p) => !p)}
          aria-label={heroPaused ? 'Resume hero motion' : 'Pause hero motion'}
          className="hidden sm:inline-flex items-center gap-1.5 absolute bottom-28 right-6 z-20 px-3 py-1.5 rounded-[2px] border border-white/25 bg-black/45 text-white/75 hover:border-[#FFB800] hover:text-[#FFB800] text-[11px] font-medium uppercase tracking-wider cursor-pointer transition-colors"
        >
          {heroPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
          {heroPaused ? 'Play' : 'Pause'}
        </button>

        {/* Centered Hero Content */}
        <div className="ax-container relative z-10 text-center max-w-[1040px] mx-auto space-y-7">
          <h1 className="ax-hero-title">
            <span className="ax-h-line block">
              Empowering <span className="text-[#FFB800]">People.</span>
            </span>
            <span className="ax-h-line block">
              Simplifying <span className="text-[#FFB800]">Payroll.</span>
            </span>
            <span className="ax-h-line block">
              Transforming <span className="text-[#FFB800]">HR.</span>
            </span>
          </h1>

          <p className="ax-h-line text-[15px] sm:text-[17px] text-white/85 max-w-[680px] mx-auto leading-[1.7] font-normal">
            Manage your workforce, attendance, payroll and compliance across India, Oman, Saudi Arabia and the UAE through one connected HR platform.
          </p>

          <div className="ax-h-line flex flex-wrap items-center justify-center gap-4 pt-2">
            <button type="button" onClick={openSignIn} className="ax-btn-gold">
              Open HR Dashboard
              <ArrowRight className="w-4 h-4" />
            </button>
            <button type="button" onClick={openSignIn} className="ax-btn-outline-light">
              Employee Self-Service
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scroll Down Indicator */}
        <a
          href="#highlights"
          aria-label="Scroll down"
          className="ax-scroll-indicator absolute bottom-28 left-1/2 -translate-x-1/2 z-10 hidden md:flex flex-col items-center gap-2 text-white/65 hover:text-[#FFB800] transition-colors"
        >
          <span className="text-[10px] uppercase tracking-[0.22em]">Scroll</span>
          <ArrowDown className="w-4 h-4" />
        </a>
      </section>

      {/* PHASE 5 — THREE OVERLAPPING FEATURE CARDS (Black / Gold / Black) */}
      <section id="highlights" className="relative z-20 bg-white pb-10">
        <div className="ax-container -mt-[84px] sm:-mt-[96px]">
          <div className="grid md:grid-cols-3 gap-5 ax-stagger-group">
            {HERO_CARDS.map((card) => {
              const isGold = card.theme === 'gold';
              return (
                <div
                  key={card.key}
                  className={`ax-stagger-item ax-feature-card p-10 sm:p-12 min-h-[300px] sm:min-h-[325px] flex flex-col items-center justify-center text-center border ${
                    isGold
                      ? 'bg-[#FFB800] text-[#000000] border-[#FFB800]'
                      : 'bg-[#000000] text-white border-[#000000] hover:border-[#FFB800]'
                  }`}
                >
                  <div className={`ax-feature-icon mb-6 ${isGold ? 'text-[#000000]' : 'text-[#FFB800]'}`}>
                    <card.icon className="w-12 h-12" strokeWidth={1.5} />
                  </div>
                  <h3 className="text-[22px] sm:text-[24px] font-semibold tracking-tight mb-4">
                    {card.title}
                  </h3>
                  <p className={`text-[14px] leading-relaxed max-w-[290px] ${isGold ? 'text-black/80' : 'text-white/75'}`}>
                    {card.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* PHASE 6 — ABOUT THE PLATFORM (2-Column White + B&W Editorial Collage) */}
      <section className="bg-white ax-section-pad">
        <div className="ax-container">
          <div className="grid lg:grid-cols-12 gap-12 lg:gap-16 items-center">
            <div className="lg:col-span-6 space-y-6 ax-reveal">
              <h2 className="ax-section-title text-[#111111]">
                One Workforce.
                <br />
                Four Countries.
                <br />
                <span className="text-[#FFB800]">Complete Control.</span>
              </h2>
              <p className="text-[16px] text-[#525252] leading-[1.75] max-w-[520px]">
                AixoHR unifies employee profiles, biometric attendance terminals, multi-level leave approvals, and country-specific statutory payroll engines for India, Oman, Saudi Arabia, and the UAE.
              </p>
              <div className="pt-2">
                <a href="#platform" className="ax-btn-black">
                  Explore Platform
                  <ArrowRight className="w-4 h-4" />
                </a>
              </div>
            </div>

            <div className="lg:col-span-6 relative ax-reveal">
              <div className="relative mx-auto max-w-[460px]">
                {/* Yellow offset architectural backdrop */}
                <div aria-hidden="true" className="absolute -bottom-5 -right-5 w-2/3 h-2/3 bg-[#FFB800]" />
                {/* Grayscale editorial photograph */}
                <div className="relative aspect-[4/5] overflow-hidden bg-[#111111] border border-black/10">
                  <img
                    src="/assets/hero/aixohr-workforce-bw.jpg"
                    alt="Modern workforce collaborating in office"
                    loading="lazy"
                    className="w-full h-full object-cover grayscale"
                  />
                  <div className="ax-halftone absolute inset-0 opacity-20 pointer-events-none" />
                </div>
                {/* Minimal layered biometric accent tag */}
                <div className="absolute bottom-6 -left-4 sm:-left-8 bg-[#000000] text-white px-5 py-4 border border-[#FFB800]/60 flex items-center gap-3 shadow-[0_20px_40px_-16px_rgba(0,0,0,0.4)]">
                  <Fingerprint className="w-7 h-7 text-[#FFB800]" strokeWidth={1.6} />
                  <div>
                    <div className="text-[12px] font-bold uppercase tracking-wider text-white">Biometric Ready</div>
                    <div className="text-[11px] text-white/65 ax-mono">ZKTeco · Suprema · Hikvision</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* VERIFIED HORIZONTAL STATS BAR */}
      <section ref={statsRef} className="bg-[#F5F6F8] border-y border-[#E5E5E5] py-14 sm:py-16">
        <div className="ax-container">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-8">
            {STATS.map((s, idx) => (
              <div key={s.key} className={`text-center lg:text-left ${idx > 0 ? 'lg:border-l lg:border-[#D4D4D4] lg:pl-8' : ''}`}>
                <div className="text-[38px] sm:text-[48px] font-bold text-[#111111] leading-none ax-mono tracking-tight">
                  {s.animate ? `${counters[s.key]}${s.suffix}` : s.display}
                </div>
                <div className="w-8 h-[3px] bg-[#FFB800] mx-auto lg:mx-0 my-3" />
                <div className="text-[13px] font-semibold uppercase tracking-[0.06em] text-[#111111]">
                  {s.label}
                </div>
                <div className="text-[12.5px] text-[#525252] mt-1">{s.sub}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* PHASE 7 — PURE BLACK MODULES SECTION + 3 CIRCULAR GRAYSCALE VISUALS */}
      <section id="platform" className="bg-[#000000] text-white ax-section-pad">
        <div className="ax-container space-y-16">
          <div className="text-center max-w-[700px] mx-auto space-y-4 ax-reveal">
            <h2 className="ax-section-title text-white">
              Everything Your <span className="text-[#FFB800]">Workforce Needs.</span>
            </h2>
            <p className="text-[15px] text-white/70 leading-relaxed">
              One connected architecture uniting employee data, payroll automation, and regional statutory compliance.
            </p>
          </div>

          {/* 3 Circular Grayscale Visuals with Golden Handwritten Script */}
          <div className="grid sm:grid-cols-3 gap-8 max-w-[900px] mx-auto ax-stagger-group">
            {CIRCLE_PILLARS.map((c) => (
              <div key={c.label} className="ax-stagger-item flex flex-col items-center text-center group">
                <div className="relative w-48 h-48 sm:w-52 sm:h-52 rounded-full overflow-hidden border border-white/25 group-hover:border-[#FFB800] transition-colors">
                  <img
                    src={c.image}
                    alt={c.label}
                    loading="lazy"
                    style={{ objectPosition: c.position }}
                    className="w-full h-full object-cover grayscale contrast-115 group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-black/45 flex items-center justify-center">
                    <span className="ax-script text-[42px] sm:text-[46px] font-bold text-[#FFB800] leading-none -rotate-6 drop-shadow-[0_4px_12px_rgba(0,0,0,0.85)]">
                      {c.label}
                    </span>
                  </div>
                </div>
                <p className="text-[13px] text-white/70 mt-4 font-medium">{c.sub}</p>
              </div>
            ))}
          </div>

          {/* 3x2 Outlined Dark Module Grid */}
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 ax-stagger-group">
            {MODULE_CARDS.map((mod) => (
              <a
                key={mod.title}
                href={mod.target}
                className="ax-stagger-item ax-module-card p-8 flex flex-col justify-between min-h-[250px]"
              >
                <div>
                  <div className="ax-module-icon text-[#FFB800] mb-6">
                    <mod.icon className="w-10 h-10" strokeWidth={1.5} />
                  </div>
                  <h3 className="text-[20px] font-semibold text-white mb-3">
                    {mod.title}
                  </h3>
                  <p className="text-[14px] text-white/68 leading-relaxed">
                    {mod.desc}
                  </p>
                </div>
                <div className="mt-7 inline-flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.1em] text-[#FFB800] border-b border-white/30 pb-1.5 w-fit">
                  Explore
                  <ArrowRight className="ax-module-arrow w-4 h-4" />
                </div>
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* PHASE 8 — MASONRY PRODUCT SCREEN SHOWCASE (Grayscale -> Color on hover) */}
      <section id="showcase" className="bg-white ax-section-pad">
        <div className="ax-container space-y-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 ax-reveal">
            <div className="space-y-3 max-w-[600px]">
              <h2 className="ax-section-title text-[#111111]">
                Product <span className="text-[#FFB800]">Showcase.</span>
              </h2>
              <p className="text-[15px] text-[#525252]">
                Anonymized preview screens across the AixoHR platform. Hover or focus any module to inspect in full color.
              </p>
            </div>
            <button type="button" onClick={openSignIn} className="ax-btn-outline-dark shrink-0">
              Open Workspace
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {MASONRY_ITEMS.map((item) => (
              <div
                key={item.num}
                tabIndex={0}
                className="ax-masonry-card group border border-[#E5E5E5] hover:border-[#FFB800] bg-[#F5F6F8] overflow-hidden transition-colors focus:outline-none focus:ring-2 focus:ring-[#FFB800]"
              >
                <div className="ax-masonry-media p-4">
                  <DeviceFrame title={item.tag} url={item.url} dark={item.dark}>
                    <MockupScreen variant={item.variant} dark={item.dark} />
                  </DeviceFrame>
                </div>
                <div className="px-5 py-4 bg-white border-t border-[#E5E5E5] flex items-center justify-between gap-3">
                  <div>
                    <div className="ax-mono text-[11px] font-semibold text-[#737373]">
                      {item.num} · {item.tag}
                    </div>
                    <div className="text-[16px] font-semibold text-[#111111]">
                      {item.title}
                    </div>
                  </div>
                  <ArrowRight className="ax-masonry-arrow w-4 h-4 text-[#111111] group-hover:text-[#FFB800]" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* PHASE 9 — MULTI-COUNTRY COMPLIANCE (Dark Map + Glowing Gold Arcs) */}
      <section id="compliance" className="bg-[#000000] text-white ax-section-pad">
        <div className="ax-container space-y-12">
          <div className="grid lg:grid-cols-12 gap-6 items-end ax-reveal">
            <div className="lg:col-span-7 space-y-3">
              <h2 className="ax-section-title text-white">
                Multi-Country <span className="text-[#FFB800]">Compliance.</span>
              </h2>
            </div>
            <div className="lg:col-span-5">
              <p className="text-[15px] text-white/70 leading-relaxed">
                Select India, Oman, Saudi Arabia, or the UAE to inspect verified statutory rules and payroll exports.
              </p>
            </div>
          </div>

          <div className="ax-reveal">
            <ComplianceWorldMap />
          </div>
        </div>
      </section>

      {/* WORKFLOW TIMELINE (Light monochrome editorial grid) */}
      <section id="workflows" className="bg-white ax-section-pad border-b border-[#E5E5E5]">
        <div className="ax-container space-y-12">
          <div className="text-center max-w-[680px] mx-auto space-y-3 ax-reveal">
            <h2 className="ax-section-title text-[#111111]">
              From Onboarding to <span className="text-[#FFB800]">Payroll.</span>
            </h2>
            <p className="text-[15px] text-[#525252]">
              Six connected stages running inside one auditable HR backbone.
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 ax-stagger-group">
            {WORKFLOW_STEPS.map((st) => (
              <div
                key={st.num}
                className="ax-stagger-item border border-[#E5E5E5] hover:border-[#FFB800] bg-white p-7 transition-colors"
              >
                <div className="flex items-center justify-between mb-5">
                  <span className="inline-flex items-center justify-center w-10 h-10 bg-[#000000] text-[#FFB800] ax-mono text-[13px] font-bold">
                    {st.num}
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#737373]" />
                </div>
                <h3 className="text-[19px] font-semibold text-[#111111] mb-2">{st.title}</h3>
                <p className="text-[14px] text-[#525252] leading-relaxed">{st.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* MOBILE ESS SECTION */}
      <section id="mobile" className="bg-[#0A0A0A] text-white ax-section-pad">
        <div className="ax-container grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-6 ax-reveal">
            <h2 className="ax-section-title text-white">
              Flutter Mobile <span className="text-[#FFB800]">ESS v1.</span>
            </h2>
            <p className="text-[15px] sm:text-[16px] text-white/75 leading-relaxed max-w-[500px]">
              Give every employee direct mobile access to GPS attendance check-ins, leave requests, payslips, and profile records connected over REST API v1.
            </p>
            <div className="grid grid-cols-2 gap-3 max-w-[420px] pt-1">
              {[
                { icon: Clock, text: 'Attendance Logs' },
                { icon: CalendarDays, text: 'Leave Requests' },
                { icon: Wallet, text: 'Monthly Payslips' },
                { icon: Users, text: 'Employee Profile' },
              ].map((f) => (
                <div key={f.text} className="border border-white/15 bg-white/[0.03] px-4 py-3 flex items-center gap-2.5 text-[13px] font-medium text-white/90">
                  <f.icon className="w-4 h-4 text-[#FFB800] shrink-0" />
                  <span>{f.text}</span>
                </div>
              ))}
            </div>
            <div className="pt-2">
              <button type="button" onClick={openSignIn} className="ax-btn-gold">
                Employee Self-Service
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="lg:col-span-6 flex justify-center ax-reveal">
            <SmartphoneEssMockup />
          </div>
        </div>
      </section>

      {/* CAREERS */}
      <section id="careers" className="bg-[#F5F6F8] ax-section-pad border-b border-[#E5E5E5]">
        <div className="ax-container space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 ax-reveal">
            <h2 className="ax-section-title text-[#111111]">
              Open <span className="text-[#FFB800]">Positions.</span>
            </h2>
            <p className="text-[15px] text-[#525252]">
              Candidates apply directly into the AixoHR Recruitment Pipeline.
            </p>
          </div>

          {jobs.length > 0 ? (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {jobs.map((job) => (
                <div key={job.id} className="bg-white border border-[#E5E5E5] hover:border-[#FFB800] p-7 flex flex-col justify-between transition-colors">
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider mb-4">
                      <span className="inline-flex items-center gap-1.5 text-[#111111]">
                        <Briefcase className="w-3.5 h-3.5 text-[#FFB800]" /> {job.no_of_recruitment} Open
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-[#525252]">
                        <MapPin className="w-3.5 h-3.5" /> {job.location}
                      </span>
                    </div>
                    <h3 className="text-[19px] font-semibold text-[#111111]">{job.name}</h3>
                    <p className="text-[14px] text-[#525252] mt-2 leading-relaxed">{job.description}</p>
                  </div>
                  <button type="button" onClick={() => setApplyJob(job)} className="ax-btn-gold w-full mt-6">
                    Apply Now <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-white border border-[#E5E5E5] p-10 text-center space-y-2">
              <div className="text-[17px] font-semibold text-[#111111]">No open roles listed right now</div>
              <p className="text-[14px] text-[#525252]">Published positions from the AixoHR Recruitment Pipeline appear here automatically.</p>
            </div>
          )}
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="bg-white ax-section-pad">
        <div className="ax-container grid lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-5 space-y-4 ax-reveal">
            <h2 className="ax-section-title text-[#111111]">
              Frequently Asked <span className="text-[#FFB800]">Questions.</span>
            </h2>
            <p className="text-[15px] text-[#525252] leading-relaxed">
              Verified answers about AixoHR payroll rules, biometric integrations, and multi-entity workflows.
            </p>
            <div className="pt-2">
              <button type="button" onClick={openSignIn} className="ax-btn-black">
                Open HR Dashboard
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 divide-y divide-[#E5E5E5] border-y border-[#E5E5E5] ax-reveal">
            {FAQS.map((item, idx) => {
              const isOpen = idx === openFaqIdx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIdx(isOpen ? -1 : idx)}
                    className="w-full py-5 flex items-center justify-between gap-4 text-left cursor-pointer"
                  >
                    <span className="text-[16px] font-semibold text-[#111111]">{item.q}</span>
                    <span className={`w-8 h-8 flex items-center justify-center shrink-0 transition-colors ${isOpen ? 'bg-[#FFB800] text-black' : 'bg-[#F5F6F8] text-[#111111]'}`}>
                      {isOpen ? <Minus className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                    </span>
                  </button>
                  <div className={`ax-accordion-body ${isOpen ? 'is-open' : ''}`}>
                    <div className="ax-accordion-inner pb-5 text-[14.5px] text-[#525252] leading-relaxed">
                      {item.a}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* DARK FOOTER */}
      <footer className="ax-footer bg-[#000000] text-white/75 pt-16 pb-10 border-t border-white/10">
        <div className="ax-container space-y-12">
          <div className="grid md:grid-cols-12 gap-10">
            <div className="md:col-span-5 space-y-4">
              <Logo variant="full" height={34} surface="dark" />
              <p className="text-[14px] text-white/60 leading-relaxed max-w-sm">
                Unified multi-country HR, biometric attendance, multi-level leave approvals, and automated statutory payroll for India, Oman, Saudi Arabia, and the UAE.
              </p>
            </div>
            <div className="md:col-span-3 space-y-3">
              <div className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#FFB800]">Platform</div>
              <ul className="space-y-2.5 text-[14px]">
                {NAV_LINKS.map((nav) => (
                  <li key={nav.href}>
                    <a href={nav.href} className="hover:text-[#FFB800] transition-colors">{nav.label}</a>
                  </li>
                ))}
              </ul>
            </div>
            <div className="md:col-span-4 space-y-3">
              <div className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#FFB800]">Workspace</div>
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

          <div className="pt-8 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-[12px] text-white/55">
            <span>© {new Date().getFullYear()} aixohr. Multi-Country Enterprise HR &amp; Payroll.</span>
            <span className="ax-mono text-[#FFB800]">India · Oman · Saudi Arabia · UAE</span>
          </div>
        </div>
      </footer>

      {/* Two-Column Black, White & Gold Login Wizard */}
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
            <div className="p-4 bg-[var(--success-soft)] border border-[var(--success-border)] text-[var(--success-text)] text-[14px] rounded-[8px] font-bold">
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
