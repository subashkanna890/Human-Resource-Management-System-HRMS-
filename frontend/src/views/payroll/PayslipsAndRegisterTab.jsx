import React, { useState } from 'react';
import { Download, Edit3, FileText } from 'lucide-react';
import { api } from '../../api';
import SalarySlipPreviewCard from './SalarySlipPreviewCard';

export default function PayslipsAndRegisterTab({
  payslips = [],
  mode = 'payslips',
  notify,
  canConfigure = false,
  onOpenBrandingSettings,
}) {
  const [selected, setSelected] = useState(payslips[0] || null);
  const current = payslips.find((p) => p.id === selected?.id) || payslips[0] || null;

  const handleDownloadPdf = async (ps) => {
    try {
      await api.downloadPayrollFile(`/payroll/payslips/${ps.id}/pdf`, `${ps.payslip_number.replace(/\//g, '_')}.pdf`);
      notify(`Downloaded payslip ${ps.payslip_number}`);
    } catch (err) {
      notify(err.message);
    }
  };

  if (mode === 'register') {
    return (
      <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b text-slate-600 uppercase">
            <tr>
              <th className="p-3">Payslip No</th>
              <th className="p-3">Employee</th>
              <th className="p-3">Period</th>
              <th className="p-3">Payable Days</th>
              <th className="p-3 text-right">Gross</th>
              <th className="p-3 text-right">Deductions</th>
              <th className="p-3 text-right">Employer</th>
              <th className="p-3 text-right">Net Payable</th>
              <th className="p-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {payslips.map((p) => (
              <tr key={p.id} className="hover:bg-slate-50/70">
                <td className="p-3 font-mono font-bold text-[var(--brand-magenta)]">{p.payslip_number}</td>
                <td className="p-3 font-bold">{p.employee_name} <span className="font-normal text-slate-500">({p.employee_code})</span></td>
                <td className="p-3">{p.period_code}</td>
                <td className="p-3 font-mono">{p.payable_days} / {p.scheduled_days}</td>
                <td className="p-3 text-right font-mono">₹{Number(p.gross_earnings).toLocaleString()}</td>
                <td className="p-3 text-right font-mono text-rose-700">-₹{Number(p.total_deductions).toLocaleString()}</td>
                <td className="p-3 text-right font-mono text-slate-500">₹{Number(p.employer_contributions).toLocaleString()}</td>
                <td className="p-3 text-right font-mono font-bold text-emerald-700">₹{Number(p.net_payable).toLocaleString()}</td>
                <td className="p-3 uppercase font-bold text-[11px]">{p.status}</td>
              </tr>
            ))}
            {payslips.length === 0 && (
              <tr><td colSpan={9} className="p-6 text-center text-slate-500">No payslips generated yet for this scope.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="grid xl:grid-cols-12 gap-5 items-start">
      <div className="xl:col-span-5 bg-white border border-slate-200 rounded-lg overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b text-slate-600 uppercase">
            <tr>
              <th className="p-3">Payslip</th>
              <th className="p-3">Employee</th>
              <th className="p-3 text-right">Net Payable</th>
              <th className="p-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {payslips.map((p) => (
              <tr
                key={p.id}
                onClick={() => setSelected(p)}
                className={`cursor-pointer hover:bg-[var(--bg-soft)] transition-colors ${current?.id === p.id ? 'bg-[var(--bg-soft)]' : ''}`}
              >
                <td className="p-3 font-mono font-bold text-[var(--brand-magenta)]">{p.payslip_number}</td>
                <td className="p-3 font-bold text-slate-900">{p.employee_name}<div className="text-[11px] text-slate-500 font-normal">{p.department_name}</div></td>
                <td className="p-3 text-right font-mono font-bold text-emerald-700">{p.currency} {Number(p.net_payable).toLocaleString()}</td>
                <td className="p-3 uppercase text-[11px] font-bold">{p.status}</td>
              </tr>
            ))}
            {payslips.length === 0 && (
              <tr><td colSpan={4} className="p-6 text-center text-slate-500">No payslips available yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="xl:col-span-7 space-y-3">
        {canConfigure && onOpenBrandingSettings && (
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-4 py-2 text-xs">
            <span className="text-slate-600">
              Need to change the Company Logo, Name, or Authorized Signature on Salary Slips?
            </span>
            <button
              type="button"
              onClick={onOpenBrandingSettings}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--bg-soft)] hover:bg-[var(--bg-soft)] text-[var(--brand-magenta)] font-semibold cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" /> Edit Logo, Name &amp; Signature
            </button>
          </div>
        )}
        {current ? (
          <SalarySlipPreviewCard payslip={current} onDownloadPdf={handleDownloadPdf} />
        ) : (
          <div className="o_form_sheet p-6 flex items-center gap-2 text-sm text-slate-500">
            <FileText className="w-4 h-4" /> Select a payslip to inspect breakdown and download PDF.
          </div>
        )}
      </div>
    </div>
  );
}
