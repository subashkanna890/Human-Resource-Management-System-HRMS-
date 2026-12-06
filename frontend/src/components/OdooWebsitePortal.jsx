import React, { useState } from 'react';
import {
  Users, Clock, CalendarDays, Wallet, Smartphone, ShieldCheck,
  Briefcase, MapPin, ArrowRight, CheckCircle2, Globe, X
} from 'lucide-react';
import { api } from '../api';

const PERSONAS = [
  { label: 'Group HR Director (All Countries)', email: 'admin@nexushrms.com' },
  { label: 'India HR Manager (IN)', email: 'india@nexushrms.com' },
  { label: 'Oman HR Manager (OM)', email: 'oman@nexushrms.com' },
  { label: 'Saudi HR Manager (SA)', email: 'saudi@nexushrms.com' },
  { label: 'UAE HR Manager (AE)', email: 'uae@nexushrms.com' },
  { label: 'Employee Self-Service (ESS)', email: 'ess@nexushrms.com' },
];

export default function OdooWebsitePortal({ jobs = [], onLoginSuccess }) {
  const [showLogin, setShowLogin] = useState(false);
  const [email, setEmail] = useState('admin@nexushrms.com');
  const [password, setPassword] = useState('hrms2026');
  const [applyJob, setApplyJob] = useState(null);
  const [applicantName, setApplicantName] = useState('');
  const [applicantEmail, setApplicantEmail] = useState('');
  const [appliedMsg, setAppliedMsg] = useState('');

  const handleLogin = async (targetEmail) => {
    const res = await api.login(targetEmail || email, password);
    onLoginSuccess(res.user);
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

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* Modern SaaS Header */}
      <header className="border-b border-slate-200 bg-white/95 backdrop-blur sticky top-0 z-30">
        <div className="w-full px-6 lg:px-14 h-18 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white font-extrabold flex items-center justify-center text-base shadow-sm">
              N
            </div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-xl tracking-tight text-slate-900">NexusHRMS</span>
              <span className="text-[11px] bg-indigo-50 text-indigo-700 px-2.5 py-0.5 rounded-full font-semibold">
                4-Country Suite
              </span>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#modules" className="hover:text-indigo-600 transition">Platform</a>
            <a href="#countries" className="hover:text-indigo-600 transition">Compliance</a>
            <a href="#careers" className="hover:text-indigo-600 transition">Careers</a>
            <a href="#mobile" className="hover:text-indigo-600 transition">Mobile API</a>
          </nav>

          <button
            onClick={() => setShowLogin(true)}
            className="o_btn_primary"
          >
            Sign In <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Hero Section */}
      <section className="bg-white border-b border-slate-200">
        <div className="w-full px-6 lg:px-14 py-16 lg:py-20 grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 bg-indigo-50 text-indigo-700 px-4 py-1.5 rounded-full text-sm font-semibold">
              <Globe className="w-4 h-4" /> India • Oman • Saudi Arabia • UAE
            </div>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold text-slate-900 tracking-tight leading-[1.1]">
              Unified Multi-Country <span className="text-indigo-600">HR &amp; Payroll</span> Platform
            </h1>
            <p className="text-lg text-slate-600 leading-relaxed">
              Manage your entire workforce across borders—from employee onboarding, biometric attendance, and multi-level leave approvals to automated statutory payroll (EPF, ESI, TDS, SPF, GOSI, GPSSA, WPS) and Flutter Mobile ESS.
            </p>
            <div className="flex flex-wrap gap-3.5 pt-2">
              <button onClick={() => handleLogin('admin@nexushrms.com')} className="o_btn_primary px-7 py-3.5 text-base">
                Open HR Dashboard
              </button>
              <button onClick={() => handleLogin('ess@nexushrms.com')} className="o_btn_secondary px-7 py-3.5 text-base">
                Employee Self-Service
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="nx-snapshot-card bg-gradient-to-br from-indigo-50/80 via-white to-slate-50 text-slate-900 rounded-2xl p-7 shadow-md border border-indigo-100 space-y-5">
              <div className="flex items-center justify-between border-b border-indigo-100 pb-4">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-indigo-600">Live Platform Snapshot</div>
                  <div className="font-bold text-lg text-slate-900 mt-0.5">Multi-Country Operations</div>
                </div>
                <span className="px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
                  500+ Capacity
                </span>
              </div>
              <div className="grid grid-cols-2 gap-4">
                {[
                  { title: 'Employees & Org', val: '360° Profiles', sub: 'Skills, Contracts & Visas' },
                  { title: 'Biometric Sync', val: '4 Protocols', sub: 'ZKTeco, Suprema, Hikvision' },
                  { title: 'Payroll Engine', val: '4 Countries', sub: 'IN • OM • SA • AE' },
                  { title: 'Mobile ESS', val: 'Flutter Ready', sub: 'REST API v1 Connected' },
                ].map((card) => (
                  <div key={card.title} className="bg-white border border-slate-200 rounded-xl p-5 shadow-2xs hover:border-indigo-300 transition">
                    <div className="text-xs font-medium text-slate-500">{card.title}</div>
                    <div className="text-xl font-bold text-slate-900 mt-1">{card.val}</div>
                    <div className="text-xs text-indigo-600 font-medium mt-1">{card.sub}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities */}
      <section id="modules" className="w-full px-6 lg:px-14 py-16">
        <div className="mb-10">
          <h2 className="text-2xl font-bold text-slate-900">Everything Your HR Team Needs</h2>
          <p className="text-sm text-slate-600 mt-1">Purpose-built modules for enterprise workforce management.</p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            { icon: Users, title: 'People & Org Chart', desc: 'Complete employee profiles, departments, job positions, documents & reporting trees.' },
            { icon: Clock, title: 'Attendance & Biometrics', desc: 'Instant web/mobile check-in with GPS, overtime rules & biometric terminal sync.' },
            { icon: CalendarDays, title: 'Time Off & Holidays', desc: 'Country leave allocations, optional holidays, half-day & multi-level approvals.' },
            { icon: Wallet, title: 'Payroll & Statutory', desc: 'Automated monthly payroll runs, EOSB gratuity calculator & WPS bank exports.' },
          ].map((item) => (
            <div key={item.title} className="bg-white border border-slate-200 rounded-xl p-6 hover:border-indigo-300 hover:shadow-sm transition">
              <div className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center mb-4">
                <item.icon className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-base text-slate-900 mb-1.5">{item.title}</h3>
              <p className="text-sm text-slate-600 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Country Compliance */}
      <section id="countries" className="bg-white border-y border-slate-200 py-16">
        <div className="w-full px-6 lg:px-14">
          <h2 className="text-2xl font-bold text-slate-900 mb-8">Built-In 4-Country Statutory Compliance</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              { code: 'IN', name: 'India (INR)', items: ['EPF 12% + ESI 0.75%/3.25%', 'Income Tax (TDS) & PT / LWF', 'Gratuity & Optional Holidays'] },
              { code: 'OM', name: 'Oman (OMR)', items: ['Social Protection Fund (SPF)', 'Omani vs Expat Savings', 'WPS Bank File & EOSB'] },
              { code: 'SA', name: 'Saudi Arabia (SAR)', items: ['GOSI 9% + SANED 0.75% + 2%', 'Iqama Expiry & Saudisation', 'WPS, Qiwa & Mudad Ready'] },
              { code: 'AE', name: 'UAE (AED)', items: ['GPSSA National Pension', 'Expat Gratuity / DEWS', 'WPS SIF & Emiratisation'] },
            ].map((c) => (
              <div key={c.code} className="bg-slate-50 border border-slate-200 rounded-xl p-6">
                <div className="flex items-center justify-between mb-4">
                  <span className="font-bold text-base text-slate-900">{c.name}</span>
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-700">{c.code}</span>
                </div>
                <ul className="space-y-2 text-sm text-slate-600">
                  {c.items.map((it) => (
                    <li key={it} className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> {it}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Careers */}
      <section id="careers" className="w-full px-6 lg:px-14 py-16">
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-slate-900">Open Positions</h2>
          <p className="text-sm text-slate-600 mt-1">Apply directly online — candidates enter our Recruitment Pipeline immediately.</p>
        </div>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {jobs.map((job) => (
            <div key={job.id} className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between hover:border-indigo-300 transition">
              <div>
                <div className="flex items-center justify-between text-xs text-indigo-600 font-semibold mb-2">
                  <span className="flex items-center gap-1.5"><Briefcase className="w-3.5 h-3.5" /> {job.no_of_recruitment} Open</span>
                  <span className="flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5" /> {job.location}</span>
                </div>
                <h3 className="font-bold text-slate-900 text-base">{job.name}</h3>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">{job.description}</p>
              </div>
              <button onClick={() => setApplyJob(job)} className="mt-5 o_btn_secondary w-full">
                Apply Now
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer id="mobile" className="bg-white border-t border-slate-200 text-slate-600 py-8">
        <div className="w-full px-6 lg:px-14 flex flex-col md:flex-row items-center justify-between gap-4 text-sm">
          <div className="flex items-center gap-2.5">
            <Smartphone className="w-4 h-4 text-indigo-600" />
            <span>Flutter Mobile App REST API: http://127.0.0.1:8001/api/v1</span>
          </div>
          <div className="text-slate-500">NexusHRMS • Multi-Country Enterprise HR &amp; Payroll</div>
        </div>
      </footer>

      {/* Sign In Modal */}
      {showLogin && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-indigo-600" />
                <span className="font-bold text-base text-slate-900">Sign in to NexusHRMS</span>
              </div>
              <button onClick={() => setShowLogin(false)} className="text-slate-400 hover:text-slate-700"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Work Email</label>
                <input value={email} onChange={(e) => setEmail(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3.5 py-2 text-sm focus:outline-none focus:border-indigo-600" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3.5 py-2 text-sm focus:outline-none focus:border-indigo-600" />
              </div>
              <button onClick={() => handleLogin()} className="o_btn_primary w-full py-2.5">
                Sign In
              </button>
              <div className="border-t border-slate-200 pt-4">
                <p className="text-xs text-slate-500 font-semibold mb-2">Quick Demo Accounts:</p>
                <div className="grid grid-cols-2 gap-2">
                  {PERSONAS.map((p) => (
                    <button
                      key={p.email}
                      onClick={() => handleLogin(p.email)}
                      className="text-left text-xs px-3 py-2 border border-slate-200 rounded-lg hover:border-indigo-400 hover:bg-indigo-50/60 truncate"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Apply Job Modal */}
      {applyJob && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <form onSubmit={handleApply} className="bg-white rounded-2xl shadow-2xl w-full max-w-md border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <span className="font-bold text-base text-slate-900">Apply: {applyJob.name}</span>
              <button type="button" onClick={() => setApplyJob(null)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <div className="p-6 space-y-4">
              {appliedMsg ? (
                <div className="p-3.5 bg-emerald-50 text-emerald-800 text-sm rounded-lg font-medium">{appliedMsg}</div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                    <input required value={applicantName} onChange={(e) => setApplicantName(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3.5 py-2 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                    <input required type="email" value={applicantEmail} onChange={(e) => setApplicantEmail(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3.5 py-2 text-sm" />
                  </div>
                  <button type="submit" className="o_btn_primary w-full py-2.5">Submit Application</button>
                </>
              )}
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
