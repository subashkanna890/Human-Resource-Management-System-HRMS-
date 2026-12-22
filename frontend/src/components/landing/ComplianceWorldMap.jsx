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

// Stylized dotted regional landmass coordinates (normalized 0-100 viewBox)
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
      {/* Country selector pills */}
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
              className={`px-5 min-h-[44px] rounded-full text-[14px] font-bold transition-all cursor-pointer flex items-center gap-2 border ${
                isActive
                  ? 'text-white border-transparent shadow-[0_10px_24px_-8px_rgba(212,20,115,0.5)]'
                  : 'bg-white text-[#101114] border-[#101114]/15 hover:border-[#D41473] hover:text-[#D41473]'
              }`}
              style={isActive ? { background: 'linear-gradient(110deg, #D41473, #FF5C16)' } : undefined}
            >
              <span className="ax-mono text-[11px] opacity-80">{c.code}</span>
              <span>{c.name}</span>
            </button>
          );
        })}
      </div>

      {/* Map + Details Grid */}
      <div className="grid lg:grid-cols-12 gap-6 items-stretch">
        {/* Dotted Interactive Map */}
        <div className="lg:col-span-7 rounded-[24px] bg-[#0A0B10] border border-white/10 p-6 sm:p-8 relative overflow-hidden min-h-[340px] flex flex-col justify-between">
          <div className="flex items-center justify-between gap-3 relative z-10">
            <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-white/65">
              <Globe2 className="w-4 h-4 text-[#FF5C16]" /> India &amp; GCC Payroll Network
            </span>
            <span className="text-[11px] font-semibold text-white/50 ax-mono">
              IN · OM · SA · AE
            </span>
          </div>

          <svg viewBox="0 0 100 84" className="w-full h-auto max-h-[300px] mt-4" role="img" aria-label="Interactive dotted map of India, Oman, Saudi Arabia, and UAE">
            {/* Ambient highlight behind active marker */}
            <defs>
              <radialGradient id="axMapGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#D41473" stopOpacity="0.45" />
                <stop offset="60%" stopColor="#FF5C16" stopOpacity="0.16" />
                <stop offset="100%" stopColor="#0A0B10" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Dotted matrix */}
            {DOT_ROWS.map((row) =>
              row.xs.map((x) => (
                <circle
                  key={`${row.y}-${x}`}
                  cx={x}
                  cy={row.y}
                  r="0.72"
                  fill="rgba(255,255,255,0.22)"
                />
              ))
            )}

            {/* Animated connecting arcs between countries */}
            <path
              d={`M ${COUNTRIES[2].x} ${COUNTRIES[2].y} Q 34 26 ${COUNTRIES[3].x} ${COUNTRIES[3].y}`}
              fill="none"
              stroke="rgba(255,92,22,0.55)"
              strokeWidth="0.45"
              className="ax-map-arc"
            />
            <path
              d={`M ${COUNTRIES[3].x} ${COUNTRIES[3].y} Q 46 44 ${COUNTRIES[1].x} ${COUNTRIES[1].y}`}
              fill="none"
              stroke="rgba(212,20,115,0.55)"
              strokeWidth="0.45"
              className="ax-map-arc"
            />
            <path
              d={`M ${COUNTRIES[1].x} ${COUNTRIES[1].y} Q 56 36 ${COUNTRIES[0].x} ${COUNTRIES[0].y}`}
              fill="none"
              stroke="rgba(255,184,0,0.65)"
              strokeWidth="0.5"
              className="ax-map-arc"
            />

            {/* Glow on selected country */}
            <circle cx={active.x} cy={active.y} r="10" fill="url(#axMapGlow)" />

            {/* Interactive Country Markers */}
            {COUNTRIES.map((c) => {
              const isActive = c.code === selectedCode;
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
                    fill={isActive ? 'rgba(212,20,115,0.28)' : 'rgba(255,255,255,0.12)'}
                  />
                  <circle
                    r={isActive ? '1.8' : '1.25'}
                    fill={isActive ? '#FF5C16' : '#FFFFFF'}
                    stroke="#0A0B10"
                    strokeWidth="0.5"
                  />
                  <text
                    x="0"
                    y={c.code === 'AE' ? '-4.6' : '5.8'}
                    textAnchor="middle"
                    fill={isActive ? '#FFFFFF' : 'rgba(255,255,255,0.65)'}
                    fontSize={isActive ? '3.2' : '2.7'}
                    fontWeight="700"
                    fontFamily="Manrope, sans-serif"
                  >
                    {c.name}
                  </text>
                </g>
              );
            })}
          </svg>

          <div className="flex items-center justify-between text-[11px] text-white/50 relative z-10 mt-2">
            <span>Click any marker to inspect local compliance</span>
            <span className="ax-mono">{active.name} ({active.currency})</span>
          </div>
        </div>

        {/* Selected Country Verified Capabilities */}
        <div
          key={active.code}
          className="lg:col-span-5 rounded-[24px] bg-white border border-[#101114]/10 p-7 sm:p-8 flex flex-col justify-between ax-tab-panel-in shadow-[0_20px_50px_-28px_rgba(16,17,20,0.16)]"
        >
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#D41473]">
                  Statutory Configuration
                </div>
                <h3 className="text-[28px] font-extrabold text-[#101114] tracking-tight mt-1">
                  {active.name}
                </h3>
              </div>
              <span className="px-3.5 py-1.5 rounded-full text-[12px] font-extrabold ax-mono text-white" style={{ background: 'linear-gradient(110deg, #D41473, #FF5C16)' }}>
                {active.currency}
              </span>
            </div>

            <p className="text-[15px] text-[#626570] leading-relaxed">
              {active.summary}
            </p>

            <ul className="space-y-3 pt-2">
              {active.items.map((item) => (
                <li key={item} className="flex items-start gap-3 text-[14px] font-semibold text-[#101114]">
                  <CheckCircle2 className="w-5 h-5 text-[#FF5C16] shrink-0 mt-0.5" strokeWidth={2} />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-8 pt-4 border-t border-[#101114]/8 flex items-center justify-between text-[12px] font-semibold text-[#626570]">
            <span>Verified in AixoHR statutory engine</span>
            <span className="ax-mono text-[#D41473] font-bold">{active.code}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
