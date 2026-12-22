import React from 'react';
import {
  Users, Clock, CalendarDays, Wallet, Smartphone, CheckCircle2,
  Fingerprint, ShieldCheck, FileText, MapPin,
} from 'lucide-react';

/**
 * Reusable realistic laptop/browser device frame with anonymized fictional AixoHR data.
 * Never exposes real employee information.
 */
export function DeviceFrame({ title, url = 'app.aixohr.com', dark = true, children, className = '' }) {
  return (
    <div
      className={`rounded-[22px] overflow-hidden border ${
        dark
          ? 'bg-[#191A20] border-white/12 shadow-[0_32px_70px_-24px_rgba(0,0,0,0.65)]'
          : 'bg-white border-[#101114]/10 shadow-[0_28px_60px_-24px_rgba(16,17,20,0.18)]'
      } ${className}`}
    >
      {/* Chrome bar */}
      <div
        className={`flex items-center justify-between gap-3 px-4 py-3 border-b ${
          dark ? 'border-white/10 bg-[#121318]' : 'border-[#101114]/8 bg-[#F5F6F8]'
        }`}
      >
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="w-2.5 h-2.5 rounded-full bg-[#FF5F56]" />
          <span className="w-2.5 h-2.5 rounded-full bg-[#FFBD2E]" />
          <span className="w-2.5 h-2.5 rounded-full bg-[#27C93F]" />
        </div>
        <div
          className={`flex-1 max-w-[260px] mx-auto px-3 py-1 rounded-full text-[11px] font-semibold truncate text-center ax-mono ${
            dark ? 'bg-white/6 text-white/60' : 'bg-white text-[#626570] border border-[#101114]/8'
          }`}
        >
          {url}
        </div>
        <span
          className={`text-[10px] font-bold uppercase tracking-wider shrink-0 hidden sm:inline ${
            dark ? 'text-white/45' : 'text-[#626570]'
          }`}
        >
          {title}
        </span>
      </div>

      {/* Screen body */}
      <div className="p-5 sm:p-6">{children}</div>
    </div>
  );
}

/**
 * Screens for the 5 Platform tabs + 6 Showcase items + Process Timeline stage.
 */
export function MockupScreen({ variant = 'dashboard', dark = true }) {
  const txtPrimary = dark ? 'text-white' : 'text-[#101114]';
  const txtMuted = dark ? 'text-white/55' : 'text-[#626570]';
  const cardCls = dark
    ? 'bg-white/[0.04] border border-white/10 rounded-[14px]'
    : 'bg-[#F5F6F8] border border-[#101114]/8 rounded-[14px]';

  if (variant === 'employees') {
    const rows = [
      { initials: 'AN', name: 'Aarav Nair', role: 'Finance Analyst', entity: 'IN · INR', status: 'Active' },
      { initials: 'LM', name: 'Layla Mansoor', role: 'HR Coordinator', entity: 'AE · AED', status: 'Active' },
      { initials: 'KA', name: 'Khalid Al-Harbi', role: 'Site Engineer', entity: 'SA · SAR', status: 'Visa Alert' },
      { initials: 'RS', name: 'Riya Sharma', role: 'Operations Lead', entity: 'OM · OMR', status: 'Active' },
    ];
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className={`text-[14px] font-extrabold ${txtPrimary}`}>Employee Directory</div>
            <div className={`text-[11px] font-medium ${txtMuted}`}>Sample multi-country profiles</div>
          </div>
          <span className="px-3 py-1 rounded-full text-[11px] font-bold text-white" style={{ background: 'linear-gradient(110deg,#D41473,#FF5C16)' }}>
            360° Profiles
          </span>
        </div>
        <div className="space-y-2.5">
          {rows.map((r) => (
            <div key={r.name} className={`${cardCls} p-3 flex items-center justify-between gap-3`}>
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-[11px] font-extrabold text-white" style={{ background: 'linear-gradient(110deg,#D41473,#FF5C16)' }}>
                  {r.initials}
                </div>
                <div className="min-w-0">
                  <div className={`text-[13px] font-bold truncate ${txtPrimary}`}>{r.name}</div>
                  <div className={`text-[11px] truncate ${txtMuted}`}>{r.role}</div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className={`text-[10px] font-bold ax-mono hidden sm:inline ${txtMuted}`}>{r.entity}</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  r.status === 'Active'
                    ? 'bg-[#1F9D55]/18 text-[#4ADE80]'
                    : 'bg-[#FFB800]/18 text-[#FFB800]'
                }`}>
                  {r.status}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (variant === 'attendance') {
    const protocols = [
      { name: 'ZKTeco Terminal', mode: 'ADMS / Push', state: 'Synced' },
      { name: 'Suprema BioStar', mode: 'API Bridge', state: 'Synced' },
      { name: 'Hikvision Access', mode: 'ISAPI Stream', state: 'Synced' },
      { name: 'Mobile GPS Check-In', mode: 'Flutter ESS', state: 'Live' },
    ];
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className={`text-[14px] font-extrabold ${txtPrimary}`}>Biometric Attendance</div>
            <div className={`text-[11px] font-medium ${txtMuted}`}>Shifts, breaks &amp; overtime rules</div>
          </div>
          <Fingerprint className="w-5 h-5 text-[#FF5C16]" />
        </div>
        <div className="grid sm:grid-cols-2 gap-2.5">
          {protocols.map((p) => (
            <div key={p.name} className={`${cardCls} p-3.5 space-y-1.5`}>
              <div className="flex items-center justify-between">
                <span className={`text-[12px] font-bold ${txtPrimary}`}>{p.name}</span>
                <span className="w-2 h-2 rounded-full bg-[#4ADE80]" />
              </div>
              <div className="flex items-center justify-between text-[10px]">
                <span className={`ax-mono ${txtMuted}`}>{p.mode}</span>
                <span className="font-bold text-[#4ADE80]">{p.state}</span>
              </div>
            </div>
          ))}
        </div>
        <div className={`${cardCls} p-3.5 flex items-center justify-between gap-3`}>
          <div className="flex items-center gap-2.5">
            <Clock className="w-4 h-4 text-[#D41473]" />
            <span className={`text-[12px] font-semibold ${txtPrimary}`}>Sample shift log reconciled</span>
          </div>
          <span className="ax-mono text-[11px] font-bold text-[#FFB800]">09:00 → 18:00</span>
        </div>
      </div>
    );
  }

  if (variant === 'payroll') {
    const items = [
      { country: 'India', rule: 'EPF · ESI · TDS · PT', currency: 'INR', bar: '92%' },
      { country: 'Oman', rule: 'SPF · EOSB · WPS', currency: 'OMR', bar: '86%' },
      { country: 'Saudi Arabia', rule: 'GOSI · SANED · Mudad', currency: 'SAR', bar: '95%' },
      { country: 'UAE', rule: 'GPSSA · DEWS · WPS SIF', currency: 'AED', bar: '90%' },
    ];
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <div className={`text-[14px] font-extrabold ${txtPrimary}`}>Payroll Processing</div>
            <div className={`text-[11px] font-medium ${txtMuted}`}>Statutory engine &amp; bank WPS exports</div>
          </div>
          <Wallet className="w-5 h-5 text-[#D41473]" />
        </div>
        <div className="space-y-3">
          {items.map((it) => (
            <div key={it.country} className={`${cardCls} p-3.5 space-y-2`}>
              <div className="flex items-center justify-between text-[12px]">
                <span className={`font-bold ${txtPrimary}`}>{it.country}</span>
                <span className={`ax-mono text-[10px] font-bold ${txtMuted}`}>{it.currency} · {it.rule}</span>
              </div>
              <div className={`h-2 rounded-full overflow-hidden ${dark ? 'bg-white/10' : 'bg-[#101114]/10'}`}>
                <div className="h-full rounded-full" style={{ width: it.bar, background: 'linear-gradient(90deg, #D41473, #FF5C16, #FFB800)' }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (variant === 'leave') {
    const requests = [
      { emp: 'Nadia Hassan', type: 'Annual Leave', days: '4 Days', step: 'HR Validation' },
      { emp: 'Vikram Menon', type: 'Optional Holiday', days: '1 Day', step: 'Approved' },
      { emp: 'Omar Al-Zahrani', type: 'Half-Day Request', days: '0.5 Day', step: '1st Manager' },
    ];
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <div className={`text-[14px] font-extrabold ${txtPrimary}`}>Multi-Level Leave Approval</div>
            <div className={`text-[11px] font-medium ${txtMuted}`}>Accruals, half-days &amp; audit chatter</div>
          </div>
          <CalendarDays className="w-5 h-5 text-[#FFB800]" />
        </div>
        <div className="space-y-2.5">
          {requests.map((r) => (
            <div key={r.emp} className={`${cardCls} p-3.5 flex items-center justify-between gap-3`}>
              <div>
                <div className={`text-[13px] font-bold ${txtPrimary}`}>{r.emp}</div>
                <div className={`text-[11px] ${txtMuted}`}>{r.type} · {r.days}</div>
              </div>
              <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                r.step === 'Approved'
                  ? 'bg-[#1F9D55]/18 text-[#4ADE80]'
                  : 'bg-[#FF5C16]/18 text-[#FFB800]'
              }`}>
                {r.step}
              </span>
            </div>
          ))}
        </div>
        <div className={`text-[11px] font-semibold flex items-center gap-2 ${txtMuted}`}>
          <CheckCircle2 className="w-4 h-4 text-[#4ADE80]" />
          Approved leaves sync directly into monthly payroll work entries.
        </div>
      </div>
    );
  }

  if (variant === 'mobile') {
    return (
      <div className="flex items-center justify-center py-2">
        <div className="w-[240px] rounded-[34px] p-2.5 bg-[#0A0B10] border border-white/18 shadow-[0_24px_60px_-16px_rgba(212,20,115,0.35)]">
          <div className="w-16 h-1.5 rounded-full bg-white/18 mx-auto mb-3 mt-1" />
          <div className="rounded-[24px] bg-[#191A20] border border-white/10 p-4 space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <img src="/assets/brand/aixohr-icon-transparent.png" alt="aixohr" className="w-5 h-5 object-contain" />
                <span className="text-[12px] font-extrabold text-white">aixohr ESS</span>
              </div>
              <span className="text-[10px] font-bold text-[#FFB800] ax-mono">v1</span>
            </div>
            <div className="rounded-[14px] p-3 text-white" style={{ background: 'linear-gradient(110deg, #D41473, #FF5C16)' }}>
              <div className="text-[10px] font-semibold opacity-85">Sample Attendance</div>
              <div className="text-[15px] font-extrabold mt-0.5">Checked In · 09:02</div>
              <div className="text-[10px] opacity-85 flex items-center gap-1 mt-1">
                <MapPin className="w-3 h-3" /> Office geofence verified
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: 'Leave', val: '12 Days', icon: CalendarDays },
                { label: 'Payslip', val: 'Ready', icon: FileText },
              ].map((tile) => (
                <div key={tile.label} className="rounded-[12px] bg-white/[0.05] border border-white/10 p-2.5">
                  <tile.icon className="w-4 h-4 text-[#FF5C16]" />
                  <div className="text-[10px] text-white/55 mt-1.5">{tile.label}</div>
                  <div className="text-[12px] font-bold text-white">{tile.val}</div>
                </div>
              ))}
            </div>
            <div className="rounded-[12px] bg-white/[0.04] border border-white/8 p-2.5 flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center text-[10px] font-bold text-white">AN</div>
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-white truncate">Employee Profile</div>
                <div className="text-[9px] text-white/50 truncate">REST API v1 connected</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Default: 'dashboard'
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className={`text-[14px] font-extrabold ${txtPrimary}`}>HR Operations Overview</div>
          <div className={`text-[11px] font-medium ${txtMuted}`}>Sample multi-entity workspace preview</div>
        </div>
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#1F9D55]/18 text-[#4ADE80]">
          <ShieldCheck className="w-3 h-3" /> Compliant
        </span>
      </div>
      <div className="grid grid-cols-3 gap-2.5">
        {[
          { k: 'Entities', v: '4', sub: 'IN·OM·SA·AE' },
          { k: 'Protocols', v: '4', sub: 'Biometric' },
          { k: 'ESS App', v: 'v1', sub: 'Flutter Live' },
        ].map((m) => (
          <div key={m.k} className={`${cardCls} p-3`}>
            <div className={`text-[10px] font-semibold ${txtMuted}`}>{m.k}</div>
            <div className={`text-[20px] font-extrabold ax-mono leading-tight mt-1 ${txtPrimary}`}>{m.v}</div>
            <div className={`text-[9px] font-semibold mt-0.5 ${txtMuted}`}>{m.sub}</div>
          </div>
        ))}
      </div>
      <div className={`${cardCls} p-3.5 space-y-2`}>
        <div className="flex items-center justify-between text-[11px]">
          <span className={`font-bold ${txtPrimary}`}>Payroll &amp; Approval Pipeline</span>
          <span className="text-[#FF5C16] font-bold">End-to-End</span>
        </div>
        <div className="grid grid-cols-6 gap-1.5 items-end h-14 pt-2">
          {[42, 68, 55, 84, 72, 96].map((h, i) => (
            <div
              key={i}
              className="rounded-t-[6px]"
              style={{
                height: `${h}%`,
                background: i % 2 === 0
                  ? 'linear-gradient(180deg, #D41473, #FF5C16)'
                  : 'linear-gradient(180deg, #FFB800, #FF5C16)',
                opacity: 0.9,
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Large smartphone showcase for the dedicated Flutter Mobile ESS section.
 */
export function SmartphoneEssMockup() {
  return (
    <div className="relative mx-auto w-[280px] sm:w-[300px] ax-float">
      {/* Soft pink-orange ambient glow */}
      <div
        aria-hidden="true"
        className="absolute -inset-10 rounded-full pointer-events-none blur-3xl opacity-45"
        style={{
          background: 'radial-gradient(circle, #D41473 0%, #FF5C16 48%, transparent 72%)',
        }}
      />

      <div className="relative rounded-[44px] p-3 bg-[#191A20] border border-white/18 shadow-[0_40px_90px_-20px_rgba(0,0,0,0.8)]">
        {/* Speaker notch */}
        <div className="w-24 h-1.5 rounded-full bg-white/16 mx-auto mb-3 mt-1" />

        <div className="rounded-[34px] bg-[#0A0B10] border border-white/10 p-5 space-y-4">
          {/* App header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <img src="/assets/brand/aixohr-icon-transparent.png" alt="aixohr" className="w-6 h-6 object-contain" />
              <span className="text-[14px] font-extrabold text-white tracking-tight">aixohr Mobile</span>
            </div>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/10 text-[#FFB800] ax-mono">
              ESS v1
            </span>
          </div>

          {/* Primary action card */}
          <div
            className="rounded-[20px] p-4 text-white space-y-1.5"
            style={{ background: 'linear-gradient(110deg, #D41473, #FF5C16)' }}
          >
            <div className="text-[11px] font-semibold text-white/85">Attendance Status</div>
            <div className="text-[20px] font-extrabold tracking-tight">Clocked In · 09:02</div>
            <div className="flex items-center gap-1.5 text-[11px] text-white/90 pt-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> GPS &amp; shift verified
            </div>
          </div>

          {/* Feature quick tiles */}
          <div className="grid grid-cols-2 gap-3">
            {[
              { icon: Clock, title: 'Attendance', sub: 'Daily punch log' },
              { icon: CalendarDays, title: 'Leave Requests', sub: 'Multi-level flow' },
              { icon: FileText, title: 'Payslips', sub: 'Monthly PDF' },
              { icon: Users, title: 'Profile', sub: 'Contracts & visa' },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-[16px] bg-white/[0.04] border border-white/10 p-3 space-y-1.5"
              >
                <div className="w-8 h-8 rounded-[10px] bg-white/[0.06] flex items-center justify-center text-[#FF5C16]">
                  <item.icon className="w-4 h-4" />
                </div>
                <div className="text-[12px] font-bold text-white leading-tight">{item.title}</div>
                <div className="text-[10px] text-white/55">{item.sub}</div>
              </div>
            ))}
          </div>

          <div className="rounded-[14px] bg-white/[0.04] border border-white/10 px-3.5 py-2.5 flex items-center justify-between text-[11px]">
            <span className="inline-flex items-center gap-2 text-white/75 font-semibold">
              <Smartphone className="w-3.5 h-3.5 text-[#D41473]" />
              REST API v1 connected
            </span>
            <span className="w-2 h-2 rounded-full bg-[#4ADE80]" />
          </div>
        </div>
      </div>
    </div>
  );
}
