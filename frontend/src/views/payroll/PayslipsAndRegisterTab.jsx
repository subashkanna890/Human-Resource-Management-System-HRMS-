import React, { useState } from 'react';
import { Download, FileText } from 'lucide-react';
import { api } from '../../api';

export default function PayslipsAndRegisterTab({ payslips = [], mode = 'payslips', notify }) {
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
                <td className="p-3 font-mono font-bold text-[#2C5A82]">{p.payslip_number}</td>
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
      <div className="xl:col-span-6 bg-white border border-slate-200 rounded-lg overflow-x-auto">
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
                className={`cursor-pointer hover:bg-slate-50 ${current?.id === p.id ? 'bg-[#E3ECF5]/60' : ''}`}
              >
                <td className="p-3 font-mono font-bold text-[#2C5A82]">{p.payslip_number}</td>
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

      <div className="xl:col-span-6 o_form_sheet p-6">
        {current ? (
          <div className="space-y-4 text-xs sm:text-sm">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-3">
              <div>
                <div className="font-mono text-xs font-bold text-[#2C5A82]">{current.payslip_number} • {current.period_name || current.period_code}</div>
                <h3 className="font-bold text-lg text-slate-900">{current.employee_name} ({current.employee_code})</h3>
                <div className="text-xs text-slate-500">{current.department_name} • {current.designation}</div>
              </div>
              <button onClick={() => handleDownloadPdf(current)} className="o_btn_primary px-3.5 py-2 text-xs flex items-center gap-1.5 cursor-pointer">
                <Download className="w-3.5 h-3.5" /> Download PDF
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 bg-slate-50 p-3 rounded border text-xs">
              <div><span className="text-slate-500 block">Bank (Masked)</span><strong className="font-mono">{current.masked_bank}</strong></div>
              <div><span className="text-slate-500 block">PAN (Masked)</span><strong className="font-mono">{current.pan_number || '—'}</strong></div>
              <div><span className="text-slate-500 block">UAN</span><strong className="font-mono">{current.uan_number || '—'}</strong></div>
              <div><span className="text-slate-500 block">Payable Days</span><strong>{current.payable_days} / {current.scheduled_days}</strong></div>
              <div><span className="text-slate-500 block">Unpaid Leave</span><strong>{current.unpaid_leave_days}d</strong></div>
              <div><span className="text-slate-500 block">Overtime</span><strong>{current.overtime_hours} hrs</strong></div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="border rounded p-3 space-y-1.5">
                <div className="font-bold text-xs uppercase text-[#1B3A57] border-b pb-1">Earnings</div>
                {(current.lines || []).filter((l) => l.category === 'earning').map((l) => (
                  <div key={l.id} className="flex justify-between text-xs">
                    <span>{l.component_name}</span>
                    <span className="font-mono font-semibold">₹{Number(l.prorated_amount).toLocaleString()}</span>
                  </div>
                ))}
                <div className="border-t pt-1 flex justify-between font-bold text-xs">
                  <span>Total Earnings</span>
                  <span className="font-mono">₹{Number(current.gross_earnings).toLocaleString()}</span>
                </div>
              </div>

              <div className="border rounded p-3 space-y-1.5">
                <div className="font-bold text-xs uppercase text-rose-800 border-b pb-1">Deductions</div>
                {(current.lines || []).filter((l) => l.category === 'employee_deduction').map((l) => (
                  <div key={l.id} className="flex justify-between text-xs text-rose-700">
                    <span>{l.component_name}</span>
                    <span className="font-mono">-₹{Number(l.prorated_amount).toLocaleString()}</span>
                  </div>
                ))}
                <div className="border-t pt-1 flex justify-between font-bold text-xs text-rose-800">
                  <span>Total Deductions</span>
                  <span className="font-mono">-₹{Number(current.total_deductions).toLocaleString()}</span>
                </div>
              </div>
            </div>

            <div className="p-3 bg-[#E3ECF5]/50 border rounded flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs text-slate-600">Net Payable</div>
                <div className="text-xs font-medium text-slate-700">{current.amount_in_words}</div>
              </div>
              <div className="text-xl font-extrabold text-emerald-700 font-mono">
                {current.currency} {Number(current.net_payable).toLocaleString()}
              </div>
            </div>

            {/* Separate Employer Contributions */}
            <div className="border rounded p-3 bg-slate-50 space-y-1 text-xs">
              <div className="font-bold uppercase text-slate-600">Employer Contributions (Separate from Employee Deductions)</div>
              {(current.lines || []).filter((l) => l.category === 'employer_contribution').map((l) => (
                <div key={l.id} className="flex justify-between text-slate-600">
                  <span>{l.component_name}</span>
                  <span className="font-mono">₹{Number(l.prorated_amount).toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <FileText className="w-4 h-4" /> Select a payslip to inspect breakdown and download PDF.
          </div>
        )}
      </div>
    </div>
  );
}
