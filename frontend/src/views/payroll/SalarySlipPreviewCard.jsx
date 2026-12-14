import React from 'react';
import {
  Briefcase,
  Building2,
  Calendar,
  Download,
  Globe,
  Mail,
  MapPin,
  User,
  Wallet,
} from 'lucide-react';

function fmt2(val) {
  return Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function fmtDate(val) {
  if (!val) return '—';
  const d = new Date(`${String(val).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function normalizeWords(rawWords) {
  const w = String(rawWords || '').trim();
  if (!w) return 'Rupees Zero Only';
  if (w.endsWith('Rupees Only')) {
    return `Rupees ${w.slice(0, -'Rupees Only'.length).trim()} Only`;
  }
  return w;
}

export default function SalarySlipPreviewCard({ payslip, onDownloadPdf }) {
  if (!payslip) return null;

  const branding = payslip.payslip_branding || {
    company_name: 'Nexus Tech India Pvt Ltd',
    address: 'India',
    hr_email: 'hr@nexushrms.com',
    website: 'www.nexushrms.com',
    payment_mode: 'Bank Transfer',
    signatory_title: 'Authorized Signatory',
    signatory_subtitle: 'HR Department',
    notes: [
      'This is a computer-generated salary slip and does not require a signature.',
      'All amounts are in Indian Rupees (INR).',
      'For any queries, please contact the HR department.',
    ],
    show_zero_lines_on_pdf: true,
  };

  const isVisibleLine = (ln) => {
    if (ln.appears_on_payslip === false) return false;
    if (ln.display_policy === 'never') return false;
    if (ln.display_policy === 'non_zero' && Number(ln.prorated_amount || 0) === 0 && !branding.show_zero_lines_on_pdf) {
      return false;
    }
    return true;
  };

  const lines = payslip.lines || [];
  const earnings = lines.filter((l) => l.category === 'earning' && isVisibleLine(l));
  const deductions = lines.filter((l) => l.category === 'employee_deduction' && isVisibleLine(l));
  const employerContribs = lines.filter((l) => (l.category === 'employer_contribution' || l.is_employer_contribution) && isVisibleLine(l));

  const renderRows = (list) => {
    if (list.length === 0) {
      return (
        <tr>
          <td colSpan={2} className="px-4 py-4 text-xs text-slate-400 text-center">
            No items recorded for this period
          </td>
        </tr>
      );
    }
    return list.map((l) => (
      <tr key={`${l.rule_code}-${l.id || l.sequence}`} className="border-b border-slate-100 last:border-b-0">
        <td
          className={`px-4 py-2 text-xs ${l.is_indented ? 'pl-7' : ''} ${l.is_bold ? 'font-bold' : 'font-medium'} ${
            l.is_italic ? 'italic' : ''
          } ${l.is_underline ? 'underline' : ''}`}
          style={{
            color: l.display_color || '#0F172A',
            paddingTop: l.space_above ? '14px' : undefined,
          }}
        >
          <div>{l.component_name || l.rule_name}</div>
          {l.description && <div className="text-[10px] text-slate-400 font-normal">{l.description}</div>}
        </td>
        <td
          className={`px-4 py-2 text-xs text-right tabular-nums ${l.is_bold ? 'font-bold' : 'font-medium'}`}
          style={{ color: l.display_color || '#0F172A' }}
        >
          {l.is_title_only ? '' : fmt2(l.prorated_amount)}
        </td>
      </tr>
    ));
  };

  return (
    <div className="bg-[var(--bg)] border border-[var(--border)] rounded-[var(--radius-card)] overflow-hidden">
      {/* Top Action Strip */}
      <div className="px-5 py-3 bg-[var(--bg-soft)] border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-mono font-bold text-[var(--brand-magenta)]">{payslip.payslip_number}</span>
          <span className="px-2.5 py-0.5 rounded-[var(--radius-pill)] bg-[var(--bg)] text-[var(--brand-magenta)] border border-[var(--border)] font-bold uppercase text-[10px]">
            {payslip.status}
          </span>
          <span className="text-[var(--text-muted)] font-semibold">
            Payable: {payslip.payable_days}/{payslip.scheduled_days} days
          </span>
        </div>
        {onDownloadPdf && (
          <button
            onClick={() => onDownloadPdf(payslip)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[var(--radius-control)] bg-[#D4147A] hover:bg-[#B51067] text-white text-xs font-bold cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5" /> Download Salary Slip PDF
          </button>
        )}
      </div>

      {/* Corporate Salary Slip Canvas */}
      <div className="p-5 sm:p-7 bg-white space-y-5">
        {/* 3-Section Header: LEFT = Logo | CENTER = Company Name & Address | RIGHT = SALARY SLIP, Month & Contact */}
        <div className="grid grid-cols-1 md:grid-cols-12 items-center gap-4">
          <div className="md:col-span-3 flex items-center justify-start min-w-0">
            {branding.company_logo_data_url ? (
              <img
                src={branding.company_logo_data_url}
                alt={branding.company_name || 'Company Logo'}
                className="max-w-[132px] max-h-[50px] w-auto h-auto object-contain shrink-0"
              />
            ) : (
              <svg viewBox="0 0 40 36" className="w-11 h-11 shrink-0" aria-hidden="true">
                <path d="M4 33 L18 3 L23 12 L13 33 Z" fill="#123C73" />
                <path d="M18 3 L36 33 L26 33 L18 17 Z" fill="#1E66B3" />
                <path d="M13 24 L27 24 L24 18 L15 18 Z" fill="#175EA8" />
              </svg>
            )}
          </div>

          <div className="md:col-span-5 text-center space-y-1 min-w-0">
            <div className="text-lg font-extrabold tracking-tight text-[#123C73] leading-snug break-words">
              {branding.company_name}
            </div>
            <div className="inline-flex items-center justify-center gap-1 text-xs text-slate-600 leading-snug">
              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>{branding.address || 'India'}</span>
            </div>
          </div>

          <div className="md:col-span-4 md:border-l border-slate-300 md:pl-4 space-y-1 text-[11px] text-slate-700">
            <h2 className="text-base font-extrabold text-slate-900 tracking-wide uppercase leading-none">
              SALARY SLIP
            </h2>
            <div className="inline-block px-3.5 py-0.5 rounded-full bg-[#DAEAF9] text-[#123C73] text-xs font-bold">
              {payslip.period_name || payslip.period_code}
            </div>
            <div className="flex items-center gap-2 pt-0.5">
              <Mail className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span className="truncate">{branding.hr_email}</span>
            </div>
            <div className="flex items-center gap-2">
              <Globe className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span className="truncate">{branding.website}</span>
            </div>
          </div>
        </div>

        {/* Employee & Pay Information Box */}
        <div className="bg-white/90 border border-slate-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-full border-2 border-[#175EA8] flex items-center justify-center text-[#175EA8] shrink-0 mt-0.5">
              <User className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0 space-y-1 text-xs">
              <div className="text-sm font-bold text-slate-900">{payslip.employee_name}</div>
              <div className="grid grid-cols-12 gap-1">
                <span className="col-span-5 text-slate-500">Employee ID</span>
                <span className="col-span-7 text-slate-900 font-medium">: {payslip.employee_code}</span>
                <span className="col-span-5 text-slate-500">Designation</span>
                <span className="col-span-7 text-slate-900 font-medium">: {payslip.designation || '—'}</span>
                <span className="col-span-5 text-slate-500">Department</span>
                <span className="col-span-7 text-slate-900 font-medium">: {payslip.department_name || '—'}</span>
                <span className="col-span-5 text-slate-500">Joining Date</span>
                <span className="col-span-7 text-slate-900 font-medium">: {fmtDate(payslip.joining_date)}</span>
              </div>
            </div>
          </div>

          <div className="md:border-l border-slate-200 md:pl-5 flex flex-col justify-center space-y-1.5 text-xs">
            <div className="grid grid-cols-12 items-center gap-1">
              <span className="col-span-5 text-slate-500 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-400" /> Pay Period
              </span>
              <span className="col-span-7 text-slate-900 font-medium">
                : {fmtDate(payslip.period_start)} – {fmtDate(payslip.period_end)}
              </span>
            </div>
            <div className="grid grid-cols-12 items-center gap-1">
              <span className="col-span-5 text-slate-500 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-400" /> Pay Date
              </span>
              <span className="col-span-7 text-slate-900 font-medium">
                : {fmtDate(payslip.pay_date || payslip.period_end)}
              </span>
            </div>
            <div className="grid grid-cols-12 items-center gap-1">
              <span className="col-span-5 text-slate-500 flex items-center gap-1.5">
                <Briefcase className="w-3.5 h-3.5 text-slate-400" /> Payment Mode
              </span>
              <span className="col-span-7 text-slate-900 font-medium">: {branding.payment_mode}</span>
            </div>
            <div className="grid grid-cols-12 items-center gap-1">
              <span className="col-span-5 text-slate-500 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-slate-400" /> Bank Account
              </span>
              <span className="col-span-7 text-slate-900 font-mono font-medium">: {payslip.masked_bank || '—'}</span>
            </div>
          </div>
        </div>

        {/* Side-by-Side Earnings & Deductions Tables */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between">
            <div>
              <div className="bg-[#175EA8] text-white px-4 py-2.5 flex justify-between items-center text-xs font-bold">
                <span>Earnings</span>
                <span>Amount (₹)</span>
              </div>
              <table className="w-full text-left">
                <tbody>{renderRows(earnings)}</tbody>
              </table>
            </div>
            <div className="bg-[#D7E8FA] px-4 py-2.5 flex justify-between items-center text-xs font-bold text-slate-900 border-t border-blue-200/70">
              <span>Total Earnings (A)</span>
              <span className="tabular-nums">{fmt2(payslip.gross_earnings)}</span>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between">
            <div>
              <div className="bg-[#175EA8] text-white px-4 py-2.5 flex justify-between items-center text-xs font-bold">
                <span>Deductions</span>
                <span>Amount (₹)</span>
              </div>
              <table className="w-full text-left">
                <tbody>{renderRows(deductions)}</tbody>
              </table>
            </div>
            <div className="bg-[#D7E8FA] px-4 py-2.5 flex justify-between items-center text-xs font-bold text-slate-900 border-t border-blue-200/70">
              <span>Total Deductions (B)</span>
              <span className="tabular-nums">{fmt2(payslip.total_deductions)}</span>
            </div>
          </div>
        </div>

        {/* Net Payable Banner */}
        <div className="bg-[#E1EEFB] border border-[#BDD6F2] rounded-xl px-5 py-3.5 grid grid-cols-1 md:grid-cols-12 items-center gap-3">
          <div className="md:col-span-4 flex items-center gap-2.5 text-sm font-bold text-slate-900">
            <Wallet className="w-5 h-5 text-slate-700 shrink-0" />
            <span>Net Payable (A – B)</span>
          </div>
          <div className="md:col-span-4 md:border-l md:border-r border-[#A9C7E8] md:px-5 text-xl font-extrabold text-[#175EA8] tabular-nums">
            ₹ {fmt2(payslip.net_payable)}
          </div>
          <div className="md:col-span-4 text-xs">
            <div className="font-bold text-slate-800">Amount in Words</div>
            <div className="italic text-slate-700 mt-0.5">{normalizeWords(payslip.amount_in_words)}</div>
          </div>
        </div>

        {/* Notes & Authorized Signatory */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-1">
          <div className="text-[11px] text-slate-700 space-y-1">
            <div className="font-bold text-slate-900">Notes:</div>
            <ul className="list-disc pl-4 space-y-0.5">
              {(branding.notes || []).slice(0, 3).map((n, idx) => (
                <li key={idx}>{n}</li>
              ))}
            </ul>
          </div>
          <div className="text-center sm:min-w-[180px] shrink-0">
            {branding.signature_data_url ? (
              <img
                src={branding.signature_data_url}
                alt={branding.signatory_title || 'Authorized Signature'}
                className="h-9 max-w-[140px] object-contain mx-auto mb-1"
              />
            ) : (
              <svg viewBox="0 0 120 32" className="w-28 h-8 mx-auto text-slate-800" fill="none" aria-hidden="true">
                <path
                  d="M14 24 C22 4, 28 28, 38 14 C46 2, 52 24, 64 16 C74 8, 86 22, 106 14"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
            )}
            <div className="border-t border-slate-500 pt-1 text-xs font-bold text-slate-900">
              {branding.signatory_title}
            </div>
            <div className="text-[11px] text-slate-500">{branding.signatory_subtitle}</div>
          </div>
        </div>

        {/* Informational Employer Contributions & Worked Days Strip (Separate from Net Pay) */}
        {employerContribs.length > 0 && (
          <div className="border-t border-slate-200 pt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <span className="font-semibold text-slate-600">Employer Contributions (Not deducted from Net Pay):</span>
            <div className="flex flex-wrap gap-3 tabular-nums">
              {employerContribs.map((em) => (
                <span key={em.id || em.rule_code}>
                  {em.component_name}: <strong className="text-slate-700">₹{fmt2(em.prorated_amount)}</strong>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
