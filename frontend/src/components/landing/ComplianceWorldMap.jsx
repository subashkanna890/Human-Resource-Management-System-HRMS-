import React, { useState } from 'react';
import { CheckCircle2, Globe2 } from 'lucide-react';

const COUNTRIES = [
  {
    code: 'IN',
    name: 'India',
    currency: 'INR',
    color: '#D41473',
    x: 68,
    y: 52,
    summary: 'Full Indian statutory payroll engine built in with ceilings and tax readiness.',
    items: [
      'EPF 12% + ESI 0.75% / 3.25%',
      'Income Tax (TDS) & Professional Tax / LWF',
      'Gratuity & Optional Holidays',
      'Payslip & Form 16 data breakdown',
    ],
  },
  {
    code: 'OM',
    name: 'Oman',
    currency: 'OMR',
    color: '#FF5C16',
    x: 46,
    y: 52,
    summary: 'Compliant Oman payroll supporting national and expatriate social protection rules.',
    items: [
      'Social Protection Fund (SPF)',
      'Omani national vs expat savings schemes',
      'End-of-Service Benefits (EOSB)',
      'WPS Bank CSV export ready',
    ],
  },
  {
    code: 'SA',
    name: 'Saudi Arabia',
    currency: 'SAR',
    color: '#FFB800',
    x: 28,
    y: 44,
    summary: 'End-to-end KSA payroll with GOSI splits, residency alerts, and Mudad readiness.',
    items: [
      'GOSI 9% + SANED 0.75% + 2% occupational hazard',
      'Iqama expiry alerts & Saudisation tracking',
      'WPS, Qiwa & Mudad ready workflows',
      'Saudi vs expat rate splits',
    ],
  },
  {
    code: 'AE',
    name: 'UAE',
    currency: 'AED',
    color: '#D41473',
    x: 41,
    y: 37,
    summary: 'Automated UAE statutory compliance with pension, gratuity, and Central Bank SIF.',
    items: [
      'GPSSA National Pension calculation',
      'Expat Gratuity / DEWS support',
      'Central Bank WPS SIF file export',
      'Emiratisation tracking support',
    ],
  },
];

const DOT_ROWS = [
  { y: 18, xs: [14, 18, 22, 26, 30, 34, 48, 52, 56, 60, 64, 68, 72, 76, 80, 84] },
  { y: 24, xs: [12, 16, 20, 24, 28, 32, 36, 46, 50, 54, 58, 62, 66, 70, 74, 78, 82, 86] },
  { y: 30, xs: [14, 18, 22, 26, 30, 34, 38, 42, 48, 52, 56, 60, 64, 68, 72, 76, 80, 84] },
  { y: 36, xs: [16, 20, 24, 28, 32, 36, 40, 44, 54, 58, 62, 66, 70, 74, 78, 82] },
  { y: 42, xs: [18, 22, 26, 30, 34, 38, 42, 58, 62, 66, 70, 74, 78] },
  { y: 48, xs: [20, 24, 28, 32, 36, 40, 44, 60, 64, 68, 72, 76] },
  { y: 54, xs: [22, 26, 30, 34, 38, 42, 62, 66, 70, 74] },
  { y: 60, xs: [24, 28, 32, 36, 64, 68, 72] },
  { y: 66, xs: [26, 30, 34, 66, 70] },
];

export default function ComplianceWorldMap() {
  const [selectedCode, setSelectedCode] = useState('IN');
  const active = COUNTRIES.find((c) => c.code === selectedCode) || COUNTRIES[0];

  return (
    <div className="grid lg:grid-cols-12 gap-6 items-stretch">
      {/* Dot-matrix regional corridor map */}
      <div className="lg:col-span-7 rounded-[22px] bg-[#101014] border border-white/10 p-6 sm:p-8 flex flex-col justify-between relative overflow-hidden min-h-[340px]">
        <div className="flex flex-wrap items-center justify-between gap-3 relative z-10">
          <span className="inline-flex items-center gap-2 text-[11.5px] font-bold uppercase tracking-[0.14em] text-white/75">
            <Globe2 className="w-4 h-4 text-[#FF5C16]" /> India &amp; GCC Corridor
          </span>
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Select country">
            {COUNTRIES.map((c) => {
              const isAct = c.code === selectedCode;
              return (
                <button
                  key={c.code}
                  type="button"
                  role="tab"
                  aria-selected={isAct}
                  onClick={() => setSelectedCode(c.code)}
                  className={`px-3 py-1.5 rounded-full text-[11.5px] font-bold transition-all cursor-pointer border ${
                    isAct
                      ? 'text-white border-transparent'
                      : 'bg-white/[0.05] text-white/65 border-white/12 hover:text-white'
                  }`}
                  style={isAct ? { backgroundColor: c.color === '#FFB800' ? '#FF5C16' : c.color } : undefined}
                >
                  {c.code}
                </button>
              );
            })}
          </div>
        </div>

        <svg viewBox="0 0 100 76" className="w-full h-auto max-h-[280px] mt-4" role="img" aria-label="Interactive regional map of India, Oman, Saudi Arabia, and UAE">
          {DOT_ROWS.map((row) =>
            row.xs.map((x) => (
              <circle key={`${row.y}-${x}`} cx={x} cy={row.y} r="0.72" fill="rgba(255,255,255,0.2)" />
            ))
          )}
          <path d="M 28 44 Q 34 26 41 37" fill="none" stroke="#FFB800" strokeOpacity="0.65" strokeWidth="0.48" className="ax-corridor-arc" />
          <path d="M 41 37 Q 46 44 46 52" fill="none" stroke="#FF5C16" strokeOpacity="0.7" strokeWidth="0.48" className="ax-corridor-arc" />
          <path d="M 46 52 Q 57 38 68 52" fill="none" stroke="#D41473" strokeOpacity="0.8" strokeWidth="0.52" className="ax-corridor-arc" />

          {COUNTRIES.map((c) => {
            const isAct = c.code === selectedCode;
            const labelY = c.code === 'AE' || c.code === 'SA' ? -4.8 : 6.6;
            return (
              <g
                key={c.code}
                transform={`translate(${c.x}, ${c.y})`}
                onClick={() => setSelectedCode(c.code)}
                className="cursor-pointer"
                role="button"
                tabIndex={0}
                aria-label={`Inspect ${c.name}`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedCode(c.code);
                  }
                }}
              >
                <circle r={isAct ? '3.8' : '2.2'} fill={isAct ? c.color : 'rgba(255,255,255,0.14)'} fillOpacity={isAct ? 0.3 : 1} />
                <circle r={isAct ? '1.85' : '1.2'} fill={isAct ? c.color : '#FFFFFF'} stroke="#101014" strokeWidth="0.5" />
                <text
                  x="0"
                  y={labelY}
                  textAnchor="middle"
                  fill={isAct ? '#FFFFFF' : 'rgba(255,255,255,0.68)'}
                  fontSize={isAct ? '3.1' : '2.7'}
                  fontWeight="700"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                  pointerEvents="none"
                >
                  {c.name}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* White details card */}
      <div
        key={active.code}
        className="lg:col-span-5 rounded-[22px] bg-white border border-[#E5E7EB] p-7 sm:p-8 flex flex-col justify-between shadow-[0_18px_44px_-26px_rgba(16,16,20,0.2)] ax-panel-in"
      >
        <div className="space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-[0.14em]" style={{ color: active.color === '#FFB800' ? '#D97706' : active.color }}>
                Supported Statutory Rules
              </span>
              <h3 className="text-[28px] font-extrabold text-[#101014] mt-1">{active.name}</h3>
            </div>
            <span className="px-3 py-1 rounded-[8px] text-[12px] font-bold ax-mono bg-[#101014] text-white">
              {active.currency}
            </span>
          </div>
          <p className="text-[15px] text-[#5F626E] leading-relaxed">{active.summary}</p>
          <ul className="space-y-3 pt-1">
            {active.items.map((item) => (
              <li key={item} className="flex items-start gap-3 text-[14px] font-semibold text-[#101014]">
                <CheckCircle2 className="w-4.5 h-4.5 shrink-0 mt-0.5" style={{ color: active.color === '#FFB800' ? '#D97706' : active.color }} />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="mt-7 pt-4 border-t border-[#E5E7EB] flex items-center justify-between text-[12px] text-[#5F626E]">
          <span>Pre-configured in AixoHR</span>
          <span className="ax-mono font-bold text-[#101014]">{active.code} · {active.currency}</span>
        </div>
      </div>
    </div>
  );
}
