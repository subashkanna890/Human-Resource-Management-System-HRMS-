import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, FileText, Layers, ShieldCheck } from 'lucide-react';

const COUNTRY_PAYLOADS = {
  IN: {
    code: 'IN',
    name: 'India',
    currency: 'INR',
    color: '#D41473',
    rules: ['EPF 12%', 'ESI 0.75% / 3.25%', 'TDS & PT / LWF', 'Gratuity & Optional Holidays'],
    sample: { name: 'Aarav Nair', role: 'Senior Analyst', gross: '₹82,000', ded: '-₹6,450', net: '₹75,550', file: 'Bank Transfer CSV' },
  },
  OM: {
    code: 'OM',
    name: 'Oman',
    currency: 'OMR',
    color: '#FF5C16',
    rules: ['Social Protection Fund (SPF)', 'Omani vs Expat Savings', 'End-of-Service (EOSB)', 'WPS Bank CSV'],
    sample: { name: 'Riya Sharma', role: 'Operations Lead', gross: 'OMR 1,450', ded: '-OMR 108', net: 'OMR 1,342', file: 'Oman WPS CSV' },
  },
  SA: {
    code: 'SA',
    name: 'Saudi Arabia',
    currency: 'SAR',
    color: '#FFB800',
    rules: ['GOSI 9% + SANED 0.75%', '2% Occupational Hazard', 'Iqama & Saudisation Alerts', 'Qiwa & Mudad Ready'],
    sample: { name: 'Khalid Al-Harbi', role: 'Site Engineer', gross: 'SAR 14,000', ded: '-SAR 1,365', net: 'SAR 12,635', file: 'KSA Mudad WPS' },
  },
  AE: {
    code: 'AE',
    name: 'UAE',
    currency: 'AED',
    color: '#D41473',
    rules: ['GPSSA National Pension', 'Expat Gratuity / DEWS', 'Emiratisation Tracking', 'Central Bank WPS SIF'],
    sample: { name: 'Layla Mansoor', role: 'HR Coordinator', gross: 'AED 16,500', ded: '-AED 825', net: 'AED 15,675', file: 'UAE WPS SIF' },
  },
};

export default function PayrollFlowVisualizer() {
  const [code, setCode] = useState('IN');
  const active = COUNTRY_PAYLOADS[code];

  return (
    <div className="space-y-8">
      {/* Country Switcher */}
      <div className="flex flex-wrap items-center gap-2.5" role="tablist" aria-label="Payroll country preview">
        {Object.values(COUNTRY_PAYLOADS).map((c) => {
          const isActive = c.code === code;
          return (
            <button
              key={c.code}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setCode(c.code)}
              className={`px-4 min-h-[42px] rounded-[10px] text-[13px] font-bold transition-all cursor-pointer flex items-center gap-2 border ${
                isActive
                  ? 'bg-[#101014] text-white border-[#101014] shadow-[0_8px_20px_-8px_rgba(16,16,20,0.45)]'
                  : 'bg-[#F7F8FA] text-[#5F626E] border-[#E5E7EB] hover:border-[#D41473] hover:text-[#101014]'
              }`}
            >
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: c.color }} />
              <span>{c.name}</span>
              <span className="ax-mono text-[11px] opacity-70">{c.currency}</span>
            </button>
          );
        })}
      </div>

      {/* Original 3-Stage Flow Diagram: Inputs -> Statutory Engine -> Sample Payslip */}
      <div className="grid lg:grid-cols-12 gap-5 items-stretch">
        {/* Stage 1: Inputs */}
        <div className="lg:col-span-3 rounded-[18px] bg-[#F7F8FA] border border-[#E5E7EB] p-6 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="w-10 h-10 rounded-[12px] bg-[#D41473]/10 text-[#D41473] flex items-center justify-center">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#5F626E]">01 · Inputs</div>
              <h3 className="text-[18px] font-extrabold text-[#101014] mt-1">Work Entries</h3>
            </div>
            <ul className="space-y-2.5 text-[13.5px] font-medium text-[#4A4D58]">
              {['Biometric & GPS punches', 'Approved leave & LOP', 'Overtime & shift rules', 'Expense reimbursements'].map((it) => (
                <li key={it} className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#D41473] shrink-0" />
                  {it}
                </li>
              ))}
            </ul>
          </div>
          <div className="hidden lg:flex items-center justify-end text-[#D41473] pt-4">
            <ArrowRight className="w-5 h-5" />
          </div>
        </div>

        {/* Stage 2: Statutory Engine */}
        <div
          key={`eng-${active.code}`}
          className="lg:col-span-4 rounded-[18px] bg-[#101014] text-white p-6 flex flex-col justify-between relative overflow-hidden ax-panel-in"
        >
          <div
            aria-hidden="true"
            className="absolute -top-14 -right-14 w-44 h-44 rounded-full blur-3xl opacity-30 pointer-events-none"
            style={{ background: `radial-gradient(circle, ${active.color}, transparent 70%)` }}
          />
          <div className="relative z-10 space-y-4">
            <div
              className="w-10 h-10 rounded-[12px] flex items-center justify-center text-white"
              style={{ backgroundColor: active.color === '#FFB800' ? '#FF5C16' : active.color }}
            >
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#FFB800]">
                02 · {active.name} Engine
              </div>
              <h3 className="text-[20px] font-extrabold text-white mt-1">Statutory Rules Applied</h3>
            </div>
            <ul className="space-y-2.5 text-[13.5px] font-medium text-white/85">
              {active.rules.map((r) => (
                <li key={r} className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#FFB800] shrink-0" />
                  {r}
                </li>
              ))}
            </ul>
          </div>
          <div className="relative z-10 mt-6 pt-3 border-t border-white/12 flex items-center justify-between text-[11px]">
            <span className="text-white/55">Output format</span>
            <span className="ax-mono font-semibold text-[#FFB800]">{active.sample.file}</span>
          </div>
        </div>

        {/* Stage 3: Sample Payslip */}
        <div
          key={`slip-${active.code}`}
          className="lg:col-span-5 rounded-[18px] bg-white border border-[#E5E7EB] shadow-[0_18px_40px_-24px_rgba(16,16,20,0.2)] p-6 flex flex-col justify-between ax-panel-in"
        >
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-dashed border-[#CFD4DC]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-[12px] bg-[#FFF3EC] text-[#FF5C16] flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#D41473]">
                    03 · Sample Payslip
                  </div>
                  <div className="text-[16px] font-extrabold text-[#101014]">{active.sample.name}</div>
                  <div className="text-[12px] text-[#5F626E]">{active.sample.role} · Fictional data</div>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#F0FDF4] text-[#166534] border border-[#BBF7D0]">
                Ready
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-[12px] bg-[#F7F8FA] p-3">
                <div className="text-[10.5px] font-semibold text-[#5F626E]">Gross</div>
                <div className="text-[14px] sm:text-[15px] font-bold text-[#101014] ax-mono mt-1">{active.sample.gross}</div>
              </div>
              <div className="rounded-[12px] bg-[#FDF0F6] p-3">
                <div className="text-[10.5px] font-semibold text-[#D41473]">Deductions</div>
                <div className="text-[14px] sm:text-[15px] font-bold text-[#D41473] ax-mono mt-1">{active.sample.ded}</div>
              </div>
              <div className="rounded-[12px] bg-[#101014] p-3">
                <div className="text-[10.5px] font-semibold text-white/65">Net Pay</div>
                <div className="text-[14px] sm:text-[15px] font-bold text-[#FFB800] ax-mono mt-1">{active.sample.net}</div>
              </div>
            </div>
          </div>

          <div className="mt-5 pt-3 border-t border-[#E5E7EB] flex items-center justify-between text-[11.5px] text-[#5F626E]">
            <span>Published directly to Flutter Mobile ESS</span>
            <span className="ax-mono font-semibold text-[#101014]">{active.currency}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
