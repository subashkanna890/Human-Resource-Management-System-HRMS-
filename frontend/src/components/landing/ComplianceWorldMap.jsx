import React, { useState } from 'react';
import { CheckCircle2, Globe2 } from 'lucide-react';

const COUNTRIES = [
  {
    code: 'IN',
    name: 'India',
    currency: 'INR',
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
    x: 44,
    y: 50,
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
    x: 40,
    y: 38,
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
  { y: 72, xs: [28, 32, 68] },
];

export default function ComplianceWorldMap() {
  const [selectedCode, setSelectedCode] = useState('IN');
  const active = COUNTRIES.find((c) => c.code === selectedCode) || COUNTRIES[0];

  return (
    <div className="space-y-8">
      {/* Interactive rectangular country selectors */}
      <div className="flex flex-wrap items-center gap-2.5" role="tablist" aria-label="Supported countries">
        {COUNTRIES.map((c) => {
          const isActive = c.code === selectedCode;
          return (
            <button
              key={c.code}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setSelectedCode(c.code)}
              className={`px-5 min-h-[44px] rounded-[2px] text-[13px] font-semibold uppercase tracking-[0.06em] transition-all cursor-pointer flex items-center gap-2 border ${
                isActive
                  ? 'bg-[#FFB800] text-[#000000] border-[#FFB800]'
                  : 'bg-transparent text-white/80 border-white/25 hover:border-[#FFB800] hover:text-[#FFB800]'
              }`}
            >
              <span className="ax-mono text-[11px] opacity-80">{c.code}</span>
              <span>{c.name}</span>
            </button>
          );
        })}
      </div>

      {/* Dark Dotted Map + Dark Details Card */}
      <div className="grid lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 rounded-[4px] bg-[#111111] border border-white/15 p-6 sm:p-8 relative overflow-hidden min-h-[340px] flex flex-col justify-between">
          <div className="flex items-center justify-between gap-3 relative z-10">
            <span className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#FFB800]">
              <Globe2 className="w-4 h-4" /> Multi-Country Network
            </span>
            <span className="text-[11px] font-semibold text-white/55 ax-mono">
              IN · OM · SA · AE
            </span>
          </div>

          <svg viewBox="0 0 100 84" className="w-full h-auto max-h-[300px] mt-4" role="img" aria-label="Interactive dotted map of India, Oman, Saudi Arabia, and UAE">
            <defs>
              <radialGradient id="axGoldMapGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#FFB800" stopOpacity="0.48" />
                <stop offset="60%" stopColor="#FFB800" stopOpacity="0.14" />
                <stop offset="100%" stopColor="#111111" stopOpacity="0" />
              </radialGradient>
            </defs>

            {DOT_ROWS.map((row) =>
              row.xs.map((x) => (
                <circle key={`${row.y}-${x}`} cx={x} cy={row.y} r="0.72" fill="rgba(255,255,255,0.2)" />
              ))
            )}

            <path
              d={`M ${COUNTRIES[2].x} ${COUNTRIES[2].y} Q 34 26 ${COUNTRIES[3].x} ${COUNTRIES[3].y}`}
              fill="none"
              stroke="rgba(255,184,0,0.65)"
              strokeWidth="0.48"
              className="ax-map-arc"
            />
            <path
              d={`M ${COUNTRIES[3].x} ${COUNTRIES[3].y} Q 46 44 ${COUNTRIES[1].x} ${COUNTRIES[1].y}`}
              fill="none"
              stroke="rgba(255,184,0,0.65)"
              strokeWidth="0.48"
              className="ax-map-arc"
            />
            <path
              d={`M ${COUNTRIES[1].x} ${COUNTRIES[1].y} Q 56 36 ${COUNTRIES[0].x} ${COUNTRIES[0].y}`}
              fill="none"
              stroke="rgba(255,184,0,0.8)"
              strokeWidth="0.52"
              className="ax-map-arc"
            />

            {/* Glow on selected country */}
            <circle cx={active.x} cy={active.y} r="9" fill="url(#axGoldMapGlow)" pointerEvents="none" />

            {COUNTRIES.map((c) => {
              const isActive = c.code === selectedCode;
              const labelY = c.code === 'AE' ? -4.8 : c.code === 'SA' ? -4.8 : c.code === 'OM' ? 6.8 : 6.4;
              return (
                <g
                  key={c.code}
                  transform={`translate(${c.x}, ${c.y})`}
                  onClick={() => setSelectedCode(c.code)}
                  className="cursor-pointer"
                  role="button"
                  tabIndex={0}
                  aria-label={`Select ${c.name}`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedCode(c.code);
                    }
                  }}
                >
                  <circle
                    r={isActive ? '3.4' : '2.2'}
                    fill={isActive ? 'rgba(255,184,0,0.28)' : 'rgba(255,255,255,0.12)'}
                  />
                  <circle
                    r={isActive ? '1.8' : '1.2'}
                    fill={isActive ? '#FFB800' : '#FFFFFF'}
                    stroke="#000000"
                    strokeWidth="0.5"
                  />
                  <text
                    x="0"
                    y={labelY}
                    textAnchor="middle"
                    fill={isActive ? '#FFB800' : 'rgba(255,255,255,0.78)'}
                    fontSize={isActive ? '3.1' : '2.7'}
                    fontWeight="600"
                    fontFamily="Poppins, sans-serif"
                    pointerEvents="none"
                  >
                    {c.name}
                  </text>
                </g>
              );
            })}
          </svg>

          <div className="flex items-center justify-between text-[11px] text-white/55 relative z-10 mt-2">
            <span>Select any marker to inspect local compliance</span>
            <span className="ax-mono text-[#FFB800]">{active.name} ({active.currency})</span>
          </div>
        </div>

        <div
          key={active.code}
          className="lg:col-span-5 rounded-[4px] bg-[#171717] border border-white/15 p-7 sm:p-8 flex flex-col justify-between"
        >
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#FFB800]">
                  Statutory Rules
                </div>
                <h3 className="text-[28px] font-semibold text-white tracking-tight mt-1">
                  {active.name}
                </h3>
              </div>
              <span className="px-3.5 py-1.5 rounded-[2px] text-[12px] font-bold ax-mono bg-[#FFB800] text-[#000000]">
                {active.currency}
              </span>
            </div>

            <p className="text-[14px] text-white/75 leading-relaxed">
              {active.summary}
            </p>

            <ul className="space-y-3 pt-2">
              {active.items.map((item) => (
                <li key={item} className="flex items-start gap-3 text-[14px] font-medium text-white/90">
                  <CheckCircle2 className="w-4 h-4 text-[#FFB800] shrink-0 mt-1" strokeWidth={2} />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-8 pt-4 border-t border-white/12 flex items-center justify-between text-[12px] text-white/55">
            <span>Verified in AixoHR statutory engine</span>
            <span className="ax-mono text-[#FFB800] font-bold">{active.code}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
