import React, { useState } from 'react';
import { Wallet, Play, Lock, Download, Printer, Calculator, CheckCircle2 } from 'lucide-react';
import { api } from '../api';

export default function PayrollWorkEntriesModule({ data, refresh, notify }) {
  const [subMenu, setSubMenu] = useState('payslips'); // payslips | work_entries | calculator
  const [period, setPeriod] = useState('2026-12');
  const [selectedSlip, setSelectedSlip] = useState(null);
  const [simForm, setSimForm] = useState({ country_code: 'IN', basic_wage: 60000, allowances: 20000, is_national: true, overtime_pay: 0, loan_recovery: 0 });
  const [simResult, setSimResult] = useState(null);

  const handleRunPayroll = async () => {
    const res = await api.runPayroll('ALL', period);
    notify(`Generated ${res.generated} multi-country payslips for ${res.period}`);
    refresh();
  };

  const handleState = async (id, state) => {
    const updated = await api.updatePayslipState(id, state);
    setSelectedSlip(updated);
    notify(`Payslip ${updated.number} moved to ${state.toUpperCase()}`);
    refresh();
  };

  const handleSimulate = async (e) => {
    e.preventDefault();
    const res = await api.simulatePayroll(simForm);
    setSimResult(res);
  };

  const exportWPS = () => {
    const rows = [
      ['Payslip', 'Employee', 'Country', 'Currency', 'Basic', 'Allowances', 'Employee Statutory', 'Employer Statutory', 'Tax/TDS', 'Net Salary', 'State'],
      ...(data?.payslips || []).map((p) => [
        p.number, p.employee_name, p.country_code, p.currency, p.basic_wage, p.allowances,
        p.employee_statutory, p.employer_statutory, p.tax_tds, p.net_salary, p.state,
      ]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `WPS_Payroll_Register_${period}.csv`;
    a.click();
  };

  return (
    <div className="space-y-4">
      {/* Sub-Menu Bar */}
      <div className="bg-white border-b border-[#E2E8F0] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'payslips', label: 'Payslips & Register' },
            { id: 'work_entries', label: 'Work Entries' },
            { id: 'calculator', label: 'Statutory Salary Calculator' },
          ].map((m) => (
            <button
              key={m.id}
              onClick={() => setSubMenu(m.id)}
              className={`px-3.5 py-1.5 rounded text-sm font-semibold transition ${
                subMenu === m.id ? 'bg-indigo-600/12 text-indigo-600' : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="border border-gray-300 rounded px-3 py-1.5 text-sm"
          />
          <button onClick={handleRunPayroll} className="o_btn_primary px-3.5 py-2 text-sm flex items-center gap-1.5 whitespace-nowrap">
            <Play className="w-4 h-4" /> Compute Monthly Payroll
          </button>
          <button onClick={exportWPS} className="o_btn_secondary px-3.5 py-2 text-sm flex items-center gap-1.5 whitespace-nowrap">
            <Download className="w-4 h-4" /> Export WPS / Bank CSV
          </button>
        </div>
      </div>

      {subMenu === 'payslips' && (
        <div className="w-full px-4 sm:px-6 grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <div className="xl:col-span-8 min-w-0 bg-white border border-[#E2E8F0] rounded-lg overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead className="bg-gray-50 border-b border-gray-200 text-gray-600 uppercase text-xs">
                <tr>
                  <th className="px-3.5 py-3 whitespace-nowrap">Payslip</th>
                  <th className="px-3.5 py-3 whitespace-nowrap">Employee</th>
                  <th className="px-3.5 py-3 whitespace-nowrap">Period</th>
                  <th className="px-3.5 py-3 whitespace-nowrap">Gross</th>
                  <th className="px-3.5 py-3 whitespace-nowrap">Statutory / TDS</th>
                  <th className="px-3.5 py-3 whitespace-nowrap">Net Pay</th>
                  <th className="px-3.5 py-3 text-right whitespace-nowrap">State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(data?.payslips || []).map((p) => (
                  <tr
                    key={p.id}
                    onClick={() => setSelectedSlip(p)}
                    className={`hover:bg-indigo-600/5 cursor-pointer ${selectedSlip?.id === p.id ? 'bg-indigo-600/8' : ''}`}
                  >
                    <td className="px-3.5 py-3 font-mono text-xs text-indigo-600 font-bold whitespace-nowrap">{p.number}</td>
                    <td className="px-3.5 py-3 font-bold text-gray-900 whitespace-nowrap">{p.employee_name} ({p.country_code})</td>
                    <td className="px-3.5 py-3 whitespace-nowrap">{p.period_label}</td>
                    <td className="px-3.5 py-3 whitespace-nowrap">{p.currency} {(p.basic_wage + p.allowances).toLocaleString()}</td>
                    <td className="px-3.5 py-3 text-rose-700 whitespace-nowrap">-{p.currency} {(p.employee_statutory + p.tax_tds).toLocaleString()}</td>
                    <td className="px-3.5 py-3 font-bold text-emerald-700 whitespace-nowrap">{p.currency} {p.net_salary.toLocaleString()}</td>
                    <td className="px-3.5 py-3 text-right whitespace-nowrap">
                      <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold uppercase ${
                        p.state === 'locked' ? 'bg-gray-800 text-white' :
                        p.state === 'done' ? 'bg-emerald-100 text-emerald-800' :
                        'bg-amber-100 text-amber-800'
                      }`}>
                        {p.state}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="xl:col-span-4 o_form_sheet p-5 h-fit min-w-0">
            {selectedSlip ? (
              <div className="space-y-4 text-sm">
                <div className="flex items-center justify-between border-b pb-3">
                  <div>
                    <div className="font-mono text-xs text-indigo-600 font-bold">{selectedSlip.number}</div>
                    <h3 className="font-bold text-lg text-gray-900">{selectedSlip.employee_name}</h3>
                  </div>
                  <button onClick={() => window.print()} className="o_btn_secondary p-2" title="Print Payslip">
                    <Printer className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between"><span>Basic Wage</span><span className="font-semibold">{selectedSlip.currency} {selectedSlip.basic_wage.toLocaleString()}</span></div>
                  <div className="flex justify-between"><span>Allowances</span><span className="font-semibold">{selectedSlip.currency} {selectedSlip.allowances.toLocaleString()}</span></div>
                  <div className="flex justify-between text-rose-700"><span>Employee Statutory</span><span>-{selectedSlip.currency} {selectedSlip.employee_statutory.toLocaleString()}</span></div>
                  <div className="flex justify-between text-rose-700"><span>Income Tax / TDS</span><span>-{selectedSlip.currency} {selectedSlip.tax_tds.toLocaleString()}</span></div>
                  <div className="flex justify-between text-lg font-bold text-emerald-700 border-t pt-3">
                    <span>Net Payable</span><span>{selectedSlip.currency} {selectedSlip.net_salary.toLocaleString()}</span>
                  </div>
                </div>

                <div className="bg-gray-50 border border-gray-200 rounded p-4">
                  <div className="font-bold text-gray-700 mb-2 text-xs uppercase">Country Statutory Breakdown ({selectedSlip.country_code})</div>
                  {Object.entries(JSON.parse(selectedSlip.statutory_breakdown_json || '{}')).map(([k, v]) => (
                    <div key={k} className="flex justify-between py-1 text-xs">
                      <span className="text-gray-600">{k}</span>
                      <span className="font-mono font-semibold">{selectedSlip.currency} {Number(v).toLocaleString()}</span>
                    </div>
                  ))}
                </div>

                <div className="flex gap-2">
                  {selectedSlip.state !== 'done' && selectedSlip.state !== 'locked' && (
                    <button onClick={() => handleState(selectedSlip.id, 'done')} className="o_btn_primary flex-1 py-2 text-sm">
                      Validate Payslip
                    </button>
                  )}
                  {selectedSlip.state !== 'locked' && (
                    <button onClick={() => handleState(selectedSlip.id, 'locked')} className="o_btn_secondary flex-1 py-2 text-sm flex items-center justify-center gap-1.5">
                      <Lock className="w-4 h-4" /> Lock Period
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-sm text-gray-500">Select a payslip from the register to inspect its country-specific statutory calculation, print, or lock it.</p>
            )}
          </div>
        </div>
      )}

      {subMenu === 'work_entries' && (
        <div className="w-full px-4 sm:px-6">
          <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 border-b text-xs uppercase text-gray-600">
                <tr><th className="p-4">Employee</th><th className="p-4">Work Entry</th><th className="p-4">Type</th><th className="p-4">Duration</th><th className="p-4">State</th><th className="p-4">Action</th></tr>
              </thead>
              <tbody className="divide-y">
                {(data?.work_entries || []).map((w) => (
                  <tr key={w.id}>
                    <td className="p-4 font-bold">{w.employee_name}</td>
                    <td className="p-4">{w.name}</td>
                    <td className="p-4 font-mono text-xs text-indigo-600 font-bold">{w.work_entry_type}</td>
                    <td className="p-4">{w.duration_hours} hrs</td>
                    <td className="p-4 uppercase text-xs font-bold">{w.state}</td>
                    <td className="p-4">
                      {w.state !== 'validated' && (
                        <button
                          onClick={async () => { await api.updateWorkEntryState(w.id, 'validated'); notify('Work entry validated for payslip'); refresh(); }}
                          className="o_btn_primary px-3 py-1 text-xs flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Validate
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subMenu === 'calculator' && (
        <div className="w-full px-4 sm:px-6 grid lg:grid-cols-2 gap-6">
          <form onSubmit={handleSimulate} className="o_form_sheet p-6 space-y-4 text-sm">
            <h3 className="font-bold text-base text-gray-900 flex items-center gap-2"><Calculator className="w-5 h-5 text-indigo-600" /> Multi-Country Statutory Simulator</h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold block mb-1">Country</label>
                <select value={simForm.country_code} onChange={(e) => setSimForm({ ...simForm, country_code: e.target.value })} className="w-full border border-gray-300 rounded px-3 py-2">
                  <option value="IN">India (INR)</option><option value="OM">Oman (OMR)</option><option value="SA">Saudi Arabia (SAR)</option><option value="AE">UAE (AED)</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Classification</label>
                <select value={simForm.is_national ? 'yes' : 'no'} onChange={(e) => setSimForm({ ...simForm, is_national: e.target.value === 'yes' })} className="w-full border border-gray-300 rounded px-3 py-2">
                  <option value="yes">Local National</option><option value="no">Expatriate</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Basic Wage</label>
                <input type="number" value={simForm.basic_wage} onChange={(e) => setSimForm({ ...simForm, basic_wage: Number(e.target.value) })} className="w-full border border-gray-300 rounded px-3 py-2" />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Allowances</label>
                <input type="number" value={simForm.allowances} onChange={(e) => setSimForm({ ...simForm, allowances: Number(e.target.value) })} className="w-full border border-gray-300 rounded px-3 py-2" />
              </div>
            </div>
            <button type="submit" className="o_btn_primary px-5 py-2.5">Calculate Statutory Breakdown</button>
          </form>

          <div className="o_form_sheet p-6 text-sm">
            <h3 className="font-bold text-base text-gray-900 mb-4">Simulation Output</h3>
            {simResult ? (
              <div className="space-y-2.5">
                <div className="flex justify-between"><span>Gross Salary</span><span className="font-bold">{simResult.gross.toLocaleString()}</span></div>
                <div className="flex justify-between text-rose-700"><span>Employee Statutory</span><span>-{simResult.employee_statutory.toLocaleString()}</span></div>
                <div className="flex justify-between text-amber-700"><span>Employer Contribution</span><span>{simResult.employer_statutory.toLocaleString()}</span></div>
                <div className="flex justify-between text-rose-700"><span>Tax / TDS</span><span>-{simResult.tax_tds.toLocaleString()}</span></div>
                <div className="flex justify-between text-lg font-bold text-emerald-700 border-t pt-3"><span>Net Take-Home</span><span>{simResult.net_salary.toLocaleString()}</span></div>
                <div className="bg-gray-50 p-3 rounded border mt-3 text-xs space-y-1">
                  {Object.entries(JSON.parse(simResult.breakdown_json || '{}')).map(([k, v]) => (
                    <div key={k} className="flex justify-between"><span>{k}</span><span className="font-mono font-semibold">{Number(v).toLocaleString()}</span></div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-gray-500">Enter salary details and click Calculate to preview country-specific statutory deductions and employer contributions.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
