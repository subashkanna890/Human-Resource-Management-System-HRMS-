import React from 'react';
import {
  Clock, CalendarDays, Wallet, CheckCircle2, Fingerprint, ShieldCheck,
  FileText, MapPin,
} from 'lucide-react';

export function DeviceFrame({ title, url = 'app.aixohr.com', dark = true, children, className = '' }) {
  return (
    <div
      className={`rounded-[6px] overflow-hidden border ${
        dark
          ? 'bg-[#141414] border-white/15'
          : 'bg-white border-[#E5E5E5]'
      } ${className}`}
    >
      <div
        className={`flex items-center justify-between gap-3 px-4 py-2.5 border-b ${
          dark ? 'border-white/10 bg-[#0A0A0A]' : 'border-[#E5E5E5] bg-[#F5F6F8]'
        }`}
      >
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="w-2.5 h-2.5 rounded-full bg-white/25" />
          <span className="w-2.5 h-2.5 rounded-full bg-white/25" />
          <span className="w-2.5 h-2.5 rounded-full bg-[#FFB800]" />
        </div>
        <div
          className={`flex-1 max-w-[240px] mx-auto px-3 py-0.5 rounded-[2px] text-[10px] font-semibold truncate text-center ax-mono ${
            dark ? 'bg-white/6 text-white/60' : 'bg-white text-[#525252] border border-[#E5E5E5]'
          }`}
        >
          {url}
        </div>
        <span
          className={`text-[10px] font-semibold uppercase tracking-wider shrink-0 hidden sm:inline ${
            dark ? 'text-[#FFB800]' : 'text-[#111111]'
          }`}
        >
          {title}
        </span>
      </div>
      <div className="p-5">{children}</div>
    </div>
  );
}

export function MockupScreen({ variant = 'dashboard', dark = true }) {
  const txtPrimary = dark ? 'text-white' : 'text-[#111111]';
  const txtMuted = dark ? 'text-white/60' : 'text-[#525252]';
  const cardCls = dark
    ? 'bg-white/[0.04] border border-white/12 rounded-[4px]'
    : 'bg-[#F5F6F8] border border-[#E5E5E5] rounded-[4px]';

  if (variant === 'employees') {
    const rows = [
      { initials: 'AN', name: 'Aarav Nair', role: 'Finance Analyst', entity: 'IN · INR', status: 'Active' },
      { initials: 'LM', name: 'Layla Mansoor', role: 'HR Coordinator', entity: 'AE · AED', status: 'Active' },
      { initials: 'KA', name: 'Khalid Al-Harbi', role: 'Site Engineer', entity: 'SA · SAR', status: 'Visa Alert' },
    ];
    return (
      <div className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className={`text-[13px] font-bold ${txtPrimary}`}>Employee Directory</div>
            <div className={`text-[11px] ${txtMuted}`}>Sample multi-country profiles</div>
          </div>
          <span className="px-2.5 py-1 rounded-[2px] text-[10px] font-bold bg-[#FFB800] text-black uppercase">
            360°
          </span>
        </div>
        <div className="space-y-2">
          {rows.map((r) => (
            <div key={r.name} className={`${cardCls} p-3 flex items-center justify-between gap-3`}>
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-[4px] shrink-0 flex items-center justify-center text-[11px] font-bold bg-[#FFB800] text-black">
                  {r.initials}
                </div>
                <div className="min-w-0">
                  <div className={`text-[12.5px] font-semibold truncate ${txtPrimary}`}>{r.name}</div>
                  <div className={`text-[10.5px] truncate ${txtMuted}`}>{r.role}</div>
                </div>
              </div>
              <span className={`px-2 py-0.5 rounded-[2px] text-[10px] font-semibold ${
                r.status === 'Active' ? 'bg-white/10 text-white' : 'bg-[#FFB800] text-black'
              }`}>
                {r.status}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (variant === 'attendance') {
    const protocols = [
      { name: 'ZKTeco Terminal', mode: 'ADMS / Push' },
      { name: 'Suprema BioStar', mode: 'API Bridge' },
      { name: 'Hikvision Access', mode: 'ISAPI Stream' },
      { name: 'Mobile GPS Check-In', mode: 'Flutter ESS' },
    ];
    return (
      <div className="space-y-3.5">
        <div className="flex items-center justify-between">
          <div>
            <div className={`text-[13px] font-bold ${txtPrimary}`}>Biometric Attendance</div>
            <div className={`text-[11px] ${txtMuted}`}>Shifts, breaks &amp; overtime</div>
          </div>
          <Fingerprint className="w-5 h-5 text-[#FFB800]" />
        </div>
        <div className="grid sm:grid-cols-2 gap-2">
          {protocols.map((p) => (
            <div key={p.name} className={`${cardCls} p-3`}>
              <div className={`text-[12px] font-semibold ${txtPrimary}`}>{p.name}</div>
              <div className={`text-[10px] ax-mono mt-1 ${txtMuted}`}>{p.mode}</div>
            </div>
          ))}
        </div>
        <div className={`${cardCls} p-3 flex items-center justify-between text-[11px]`}>
          <span className={`inline-flex items-center gap-2 font-medium ${txtPrimary}`}>
            <Clock className="w-4 h-4 text-[#FFB800]" /> Shift reconciled
          </span>
          <span className="ax-mono text-[#FFB800] font-semibold">09:00 → 18:00</span>
        </div>
      </div>
    );
  }

  if (variant === 'payroll') {
    const items = [
      { country: 'India', rule: 'EPF · ESI · TDS · PT', currency: 'INR', bar: '92%' },
      { country: 'Oman', rule: 'SPF · EOSB · WPS', currency: 'OMR', bar: '86%' },
      { country: 'Saudi Arabia', rule: 'GOSI · SANED · Mudad', currency: 'SAR', bar: '95%' },
      { country: 'UAE', rule: 'GPSSA · DEWS · SIF', currency: 'AED', bar: '90%' },
    ];
    return (
      <div className="space-y-3.5">
        <div className="flex items-center justify-between">
          <div>
            <div className={`text-[13px] font-bold ${txtPrimary}`}>Payroll Processing</div>
            <div className={`text-[11px] ${txtMuted}`}>4-country statutory engine</div>
          </div>
          <Wallet className="w-5 h-5 text-[#FFB800]" />
        </div>
        <div className="space-y-2.5">
          {items.map((it) => (
            <div key={it.country} className={`${cardCls} p-3 space-y-1.5`}>
              <div className="flex items-center justify-between text-[11.5px]">
                <span className={`font-semibold ${txtPrimary}`}>{it.country}</span>
                <span className={`ax-mono text-[10px] ${txtMuted}`}>{it.currency} · {it.rule}</span>
              </div>
              <div className={`h-1.5 rounded-full overflow-hidden ${dark ? 'bg-white/10' : 'bg-black/10'}`}>
                <div className="h-full bg-[#FFB800]" style={{ width: it.bar }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (variant === 'leave') {
    const requests = [
      { emp: 'Nadia Hassan', type: 'Annual Leave', days: '4d', step: 'HR Validation' },
      { emp: 'Vikram Menon', type: 'Optional Holiday', days: '1d', step: 'Approved' },
      { emp: 'Omar Al-Zahrani', type: 'Half-Day', days: '0.5d', step: '1st Manager' },
    ];
    return (
      <div className="space-y-3.5">
        <div className="flex items-center justify-between">
          <div>
            <div className={`text-[13px] font-bold ${txtPrimary}`}>Leave Approval</div>
            <div className={`text-[11px] ${txtMuted}`}>Multi-level review &amp; chatter</div>
          </div>
          <CalendarDays className="w-5 h-5 text-[#FFB800]" />
        </div>
        <div className="space-y-2">
          {requests.map((r) => (
            <div key={r.emp} className={`${cardCls} p-3 flex items-center justify-between gap-2`}>
              <div>
                <div className={`text-[12.5px] font-semibold ${txtPrimary}`}>{r.emp}</div>
                <div className={`text-[10.5px] ${txtMuted}`}>{r.type} · {r.days}</div>
              </div>
              <span className={`px-2 py-0.5 rounded-[2px] text-[10px] font-bold ${
                r.step === 'Approved' ? 'bg-[#FFB800] text-black' : 'bg-white/10 text-white/85'
              }`}>
                {r.step}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (variant === 'mobile') {
    return (
      <div className="flex items-center justify-center py-1">
        <div className="w-[210px] rounded-[24px] p-2 bg-[#000000] border border-white/20">
          <div className="w-12 h-1 rounded-full bg-white/20 mx-auto mb-2.5 mt-1" />
          <div className="rounded-[18px] bg-[#171717] border border-white/10 p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-white">aixohr ESS</span>
              <span className="text-[9px] font-bold text-[#FFB800] ax-mono">v1</span>
            </div>
            <div className="rounded-[6px] p-2.5 bg-[#FFB800] text-black">
              <div className="text-[9px] font-semibold uppercase opacity-80">Attendance</div>
              <div className="text-[14px] font-bold">Checked In · 09:02</div>
              <div className="text-[9px] flex items-center gap-1 mt-0.5">
                <MapPin className="w-2.5 h-2.5" /> GPS verified
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-white">
              <div className="rounded-[4px] bg-white/[0.06] p-2">
                <CalendarDays className="w-3.5 h-3.5 text-[#FFB800]" />
                <div className="text-[9px] text-white/60 mt-1">Leave</div>
                <div className="text-[11px] font-bold">12 Days</div>
              </div>
              <div className="rounded-[4px] bg-white/[0.06] p-2">
                <FileText className="w-3.5 h-3.5 text-[#FFB800]" />
                <div className="text-[9px] text-white/60 mt-1">Payslip</div>
                <div className="text-[11px] font-bold">Ready</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between">
        <div>
          <div className={`text-[13px] font-bold ${txtPrimary}`}>HR Operations Overview</div>
          <div className={`text-[11px] ${txtMuted}`}>Sample multi-entity dashboard</div>
        </div>
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] text-[10px] font-bold bg-[#FFB800] text-black">
          <ShieldCheck className="w-3 h-3" /> Active
        </span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {[
          { k: 'Entities', v: '4' },
          { k: 'Protocols', v: '4' },
          { k: 'ESS App', v: 'v1' },
        ].map((m) => (
          <div key={m.k} className={`${cardCls} p-2.5`}>
            <div className={`text-[10px] ${txtMuted}`}>{m.k}</div>
            <div className={`text-[19px] font-bold ax-mono mt-0.5 ${txtPrimary}`}>{m.v}</div>
          </div>
        ))}
      </div>
      <div className={`${cardCls} p-3`}>
        <div className="flex items-center justify-between text-[11px] mb-2">
          <span className={`font-semibold ${txtPrimary}`}>Monthly Cycle</span>
          <span className="text-[#FFB800] font-semibold ax-mono">IN·OM·SA·AE</span>
        </div>
        <div className="grid grid-cols-6 gap-1.5 items-end h-12">
          {[42, 68, 55, 84, 72, 96].map((h, i) => (
            <div
              key={i}
              style={{
                height: `${h}%`,
                background: i === 5 || i === 3 ? '#FFB800' : dark ? 'rgba(255,255,255,0.28)' : '#111111',
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export function SmartphoneEssMockup() {
  return (
    <div className="relative mx-auto w-[270px] sm:w-[290px]">
      <div
        aria-hidden="true"
        className="absolute -inset-8 rounded-full pointer-events-none blur-3xl opacity-25"
        style={{ background: 'radial-gradient(circle, #FFB800 0%, transparent 72%)' }}
      />
      <div className="relative rounded-[34px] p-2.5 bg-[#000000] border border-white/25">
        <div className="w-20 h-1 rounded-full bg-white/20 mx-auto mb-3 mt-1" />
        <div className="rounded-[26px] bg-[#141414] border border-white/10 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-bold text-white">aixohr Mobile</span>
            <span className="px-2 py-0.5 rounded-[2px] text-[10px] font-bold bg-[#FFB800] text-black ax-mono">
              v1
            </span>
          </div>
          <div className="rounded-[6px] p-4 bg-[#FFB800] text-black space-y-1">
            <div className="text-[10px] font-semibold uppercase tracking-wider opacity-75">Attendance</div>
            <div className="text-[20px] font-bold tracking-tight">Clocked In · 09:02</div>
            <div className="flex items-center gap-1 text-[11px] font-medium pt-0.5">
              <CheckCircle2 className="w-3.5 h-3.5" /> GPS &amp; shift verified
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {[
              { icon: Clock, label: 'Attendance' },
              { icon: CalendarDays, label: 'Leave' },
              { icon: FileText, label: 'Payslips' },
              { icon: ShieldCheck, label: 'Profile' },
            ].map((item) => (
              <div key={item.label} className="rounded-[4px] bg-white/[0.05] border border-white/10 p-3">
                <item.icon className="w-4 h-4 text-[#FFB800]" />
                <div className="text-[11px] font-semibold text-white mt-2">{item.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
