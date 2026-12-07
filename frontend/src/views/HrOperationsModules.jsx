import React, { useState } from 'react';
import { Briefcase, Receipt, Timer, Car, UserMinus, Building2, Plus, CheckCircle2, GripVertical, ChevronLeft, ChevronRight } from 'lucide-react';
import { api } from '../api';

const STAGES = ['New', 'Initial Qualification', 'First Interview', 'Contract Proposal', 'Contract Signed'];

export default function HrOperationsModules({ activeApp, data, refresh, notify }) {
  const [compName, setCompName] = useState('');
  const [compCountry, setCompCountry] = useState('IN');
  const [sepEmpId, setSepEmpId] = useState(5);
  const [sepYears, setSepYears] = useState(3);
  const [expName, setExpName] = useState('');
  const [expAmt, setExpAmt] = useState(1200);
  const [tsForm, setTsForm] = useState({ employee_id: 1, project_name: 'HRMS Flutter App', task_name: '', date: '2026-12-04', unit_amount: 2.0 });
  const [draggingId, setDraggingId] = useState(null);
  const [dragOverStage, setDragOverStage] = useState(null);

  const moveStage = async (applicant, targetStage) => {
    if (!applicant || !targetStage || applicant.stage === targetStage) return;
    await api.moveApplicantStage(applicant.id, targetStage);
    notify(`Moved ${applicant.partner_name} to ${targetStage}`);
    refresh();
  };

  if (activeApp === 'recruitment') {
    return (
      <div className="w-full px-4 sm:px-6 py-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
            <Briefcase className="w-5 h-5 text-indigo-600" /> Recruitment Pipeline
          </h2>
          <span className="text-xs text-slate-500">Drag cards between stages or use quick move controls</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 items-start">
          {STAGES.map((stage) => {
            const stageApplicants = (data?.applicants || []).filter((a) => a.stage === stage);
            const isOver = dragOverStage === stage;
            return (
              <div
                key={stage}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverStage !== stage) setDragOverStage(stage);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget)) {
                    setDragOverStage((prev) => (prev === stage ? null : prev));
                  }
                }}
                onDrop={async (e) => {
                  e.preventDefault();
                  const droppedId = Number(e.dataTransfer.getData('text/plain') || draggingId);
                  setDragOverStage(null);
                  setDraggingId(null);
                  const applicant = (data?.applicants || []).find((a) => a.id === droppedId);
                  await moveStage(applicant, stage);
                }}
                className={`bg-slate-100 border rounded-xl p-3 min-h-[360px] transition ${
                  isOver ? 'border-indigo-500 ring-2 ring-indigo-500/30 bg-indigo-50/40' : 'border-slate-200'
                }`}
              >
                <div className="font-bold text-sm text-gray-700 mb-3 flex items-center justify-between gap-2">
                  <span className="truncate">{stage}</span>
                  <span className="bg-white px-2 py-0.5 rounded text-xs shrink-0">
                    {stageApplicants.length}
                  </span>
                </div>
                <div className="space-y-2.5">
                  {stageApplicants.map((a) => {
                    const idx = STAGES.indexOf(a.stage);
                    return (
                      <div
                        key={a.id}
                        draggable
                        onDragStart={(e) => {
                          setDraggingId(a.id);
                          e.dataTransfer.setData('text/plain', String(a.id));
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragEnd={() => {
                          setDraggingId(null);
                          setDragOverStage(null);
                        }}
                        className={`bg-white border border-[#E2E8F0] rounded-lg p-3 text-sm shadow-xs cursor-grab active:cursor-grabbing transition ${
                          draggingId === a.id ? 'opacity-50 ring-2 ring-indigo-500' : 'hover:border-indigo-400'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-bold text-gray-900 leading-snug">{a.partner_name}</div>
                          <GripVertical className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                        </div>
                        <div className="text-gray-600 text-xs mt-0.5">{a.job_name}</div>
                        <div className="text-xs text-indigo-600 mt-1 font-medium">{a.country_code} • {a.source}</div>
                        <div className="mt-2.5 flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={idx <= 0}
                            onClick={() => moveStage(a, STAGES[idx - 1])}
                            title="Move to previous stage"
                            className="h-7 w-7 shrink-0 inline-flex items-center justify-center rounded border border-gray-200 text-gray-600 hover:bg-gray-100 disabled:opacity-35 disabled:pointer-events-none"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                          </button>
                          <select
                            value={a.stage}
                            onChange={(e) => moveStage(a, e.target.value)}
                            className="h-7 flex-1 min-w-0 border border-gray-200 rounded px-2 text-xs"
                          >
                            {STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
                          </select>
                          <button
                            type="button"
                            disabled={idx >= STAGES.length - 1}
                            onClick={() => moveStage(a, STAGES[idx + 1])}
                            title="Move to next stage"
                            className="h-7 w-7 shrink-0 inline-flex items-center justify-center rounded border border-gray-200 text-gray-600 hover:bg-gray-100 disabled:opacity-35 disabled:pointer-events-none"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (activeApp === 'expenses') {
    return (
      <div className="w-full px-4 sm:px-6 py-5 space-y-5">
        <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
          <Receipt className="w-5 h-5 text-indigo-600" /> Employee Expenses
        </h2>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await api.createExpense({ employee_id: 1, name: expName, total_amount: Number(expAmt), date: '2026-12-04' });
            setExpName('');
            notify('Expense submitted');
            refresh();
          }}
          className="o_form_sheet p-5 flex flex-wrap gap-3 items-end text-sm"
        >
          <div className="flex-1 min-w-[240px]">
            <label className="text-xs font-semibold block mb-1">Expense Description</label>
            <input required value={expName} onChange={(e) => setExpName(e.target.value)} placeholder="e.g. Client Travel Flight" className="w-full border border-gray-300 rounded px-3 py-2" />
          </div>
          <div>
            <label className="text-xs font-semibold block mb-1">Amount</label>
            <input type="number" value={expAmt} onChange={(e) => setExpAmt(e.target.value)} className="w-36 border border-gray-300 rounded px-3 py-2" />
          </div>
          <button type="submit" className="o_btn_primary px-5 py-2 flex items-center gap-1.5"><Plus className="w-4 h-4" /> Submit Expense</button>
        </form>
        <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 border-b text-gray-600 uppercase text-xs">
              <tr><th className="p-4">Employee</th><th className="p-4">Description</th><th className="p-4">Amount</th><th className="p-4">State</th><th className="p-4">Actions</th></tr>
            </thead>
            <tbody className="divide-y">
              {(data?.expenses || []).map((x) => (
                <tr key={x.id}>
                  <td className="p-4 font-bold">{x.employee_name}</td>
                  <td className="p-4">{x.name}</td>
                  <td className="p-4 font-bold">{x.currency} {x.total_amount.toLocaleString()}</td>
                  <td className="p-4 uppercase font-bold text-xs text-indigo-600">{x.state}</td>
                  <td className="p-4 flex gap-2">
                    {x.state === 'reported' && (
                      <>
                        <button onClick={async () => { await api.updateExpenseState(x.id, 'approved'); notify('Expense approved'); refresh(); }} className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded text-xs font-semibold">Approve</button>
                        <button onClick={async () => { await api.updateExpenseState(x.id, 'refused'); notify('Expense refused'); refresh(); }} className="px-3 py-1 bg-rose-600 text-white rounded text-xs font-semibold">Refuse</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (activeApp === 'timesheets_fleet') {
    return (
      <div className="w-full px-4 sm:px-6 py-5 grid lg:grid-cols-2 gap-6">
        <div className="o_form_sheet p-6 space-y-4">
          <h3 className="font-bold text-base text-gray-800 flex items-center gap-2"><Timer className="w-5 h-5 text-indigo-600" /> Timesheets</h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.createTimesheet(tsForm);
              setTsForm({ ...tsForm, task_name: '' });
              notify('Timesheet logged');
              refresh();
            }}
            className="grid sm:grid-cols-3 gap-2 text-xs pb-3 border-b"
          >
            <input required value={tsForm.task_name} onChange={(e) => setTsForm({ ...tsForm, task_name: e.target.value })} placeholder="Task worked on..." className="border border-gray-300 rounded px-2.5 py-2" />
            <input type="number" step="0.5" value={tsForm.unit_amount} onChange={(e) => setTsForm({ ...tsForm, unit_amount: Number(e.target.value) })} className="border border-gray-300 rounded px-2.5 py-2" />
            <button type="submit" className="o_btn_primary px-3 py-2">Log Hours</button>
          </form>
          <div className="space-y-2.5 text-sm">
            {(data?.timesheets || []).map((t) => (
              <div key={t.id} className="border border-gray-200 rounded-lg p-3.5 flex justify-between">
                <div>
                  <div className="font-bold">{t.project_name} — {t.task_name}</div>
                  <div className="text-xs text-gray-500">{t.employee_name} • {t.date}</div>
                </div>
                <span className="font-bold text-indigo-600">{t.unit_amount} hrs</span>
              </div>
            ))}
          </div>
        </div>
        <div className="o_form_sheet p-6">
          <h3 className="font-bold text-base text-gray-800 mb-4 flex items-center gap-2"><Car className="w-5 h-5 text-indigo-600" /> Fleet Vehicles</h3>
          <div className="space-y-3 text-sm">
            {(data?.fleet || []).map((f) => (
              <div key={f.id} className="border border-gray-200 rounded-lg p-4 flex justify-between items-center">
                <div>
                  <div className="font-bold">{f.model_name} ({f.license_plate})</div>
                  <div className="text-xs text-gray-500">Driver: {f.driver_name} • {f.country_code}</div>
                </div>
                <span className="font-mono font-semibold text-gray-700">{f.odometer.toLocaleString()} km</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (activeApp === 'separation') {
    return (
      <div className="w-full px-4 sm:px-6 py-5 space-y-5">
        <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
          <UserMinus className="w-5 h-5 text-indigo-600" /> Employee Separation &amp; EOSB Final Settlement
        </h2>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await api.createSeparation({ employee_id: Number(sepEmpId), resignation_date: '2026-12-04', last_working_day: '2027-01-03', years_of_service: Number(sepYears), leave_encashment: 1500, loan_deduction: 0 });
            notify('Separation & statutory EOSB calculated');
            refresh();
          }}
          className="o_form_sheet p-5 flex flex-wrap gap-3 items-end text-sm"
        >
          <div>
            <label className="text-xs font-semibold block mb-1">Employee</label>
            <select value={sepEmpId} onChange={(e) => setSepEmpId(e.target.value)} className="border border-gray-300 rounded px-3 py-2">
              {(data?.employees || []).map((e) => <option key={e.id} value={e.id}>{e.name} ({e.country_code})</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold block mb-1">Years of Service</label>
            <input type="number" step="0.5" value={sepYears} onChange={(e) => setSepYears(e.target.value)} className="w-32 border border-gray-300 rounded px-3 py-2" />
          </div>
          <button type="submit" className="o_btn_primary px-5 py-2">Calculate EOSB &amp; Submit</button>
        </form>
        <div className="grid md:grid-cols-2 gap-5">
          {(data?.separations || []).map((s) => (
            <div key={s.id} className="o_form_sheet p-5 text-sm space-y-2">
              <div className="flex justify-between font-bold text-base">
                <span>{s.employee_name} ({s.country_code})</span>
                <span className="text-indigo-600 uppercase text-xs">{s.state}</span>
              </div>
              <div className="text-xs text-gray-500">Service: {s.years_of_service} yrs • LWD: {s.last_working_day}</div>
              <div className="flex justify-between pt-2 border-t"><span>Statutory EOSB / Gratuity:</span><span className="font-semibold">{s.currency} {s.eosb_amount.toLocaleString()}</span></div>
              <div className="flex justify-between font-bold text-emerald-700 text-base"><span>Final Settlement:</span><span>{s.currency} {s.final_settlement.toLocaleString()}</span></div>
              {s.state !== 'settled' && (
                <div className="pt-2 flex gap-2">
                  <button
                    onClick={async () => { await api.updateSeparationState(s.id, 'settled'); notify('Final settlement marked as Settled'); refresh(); }}
                    className="o_btn_primary px-3 py-1.5 text-xs"
                  >
                    Mark as Settled
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full px-4 sm:px-6 py-5 space-y-5">
      <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
        <Building2 className="w-5 h-5 text-indigo-600" /> Multi-Company &amp; Automatic Country Configuration
      </h2>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await api.createCompany({ name: compName, country_code: compCountry });
          setCompName('');
          notify('Draft Country Configuration generated! Review and Activate below.');
          refresh();
        }}
        className="o_form_sheet p-5 flex flex-wrap gap-3 items-end text-sm"
      >
        <div className="flex-1 min-w-[240px]">
          <label className="text-xs font-semibold block mb-1">New Legal Company Name</label>
          <input required value={compName} onChange={(e) => setCompName(e.target.value)} placeholder="e.g. Muscat Energy Services LLC" className="w-full border border-gray-300 rounded px-3 py-2" />
        </div>
        <div>
          <label className="text-xs font-semibold block mb-1">Country Jurisdiction</label>
          <select value={compCountry} onChange={(e) => setCompCountry(e.target.value)} className="border border-gray-300 rounded px-3 py-2">
            <option value="IN">India (INR)</option>
            <option value="OM">Oman (OMR)</option>
            <option value="SA">Saudi Arabia (SAR)</option>
            <option value="AE">UAE (AED)</option>
          </select>
        </div>
        <button type="submit" className="o_btn_primary px-5 py-2">Auto-Generate Country Config</button>
      </form>

      <div className="grid md:grid-cols-2 gap-5">
        {(data?.companies || []).map((c) => (
          <div key={c.id} className="o_form_sheet p-5 text-sm space-y-2.5">
            <div className="flex justify-between items-center">
              <span className="font-bold text-base text-gray-900">{c.name}</span>
              <span className={`px-2.5 py-0.5 rounded-full font-semibold uppercase text-xs ${
                c.config_status === 'active' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
              }`}>{c.config_status}</span>
            </div>
            <div className="text-gray-600">{c.country_name} ({c.country_code}) • {c.currency} • {c.timezone}</div>
            {c.config_status === 'draft' && (
              <button
                onClick={async () => { await api.activateCompany(c.id); notify(`${c.name} activated!`); refresh(); }}
                className="o_btn_primary px-3.5 py-1.5 text-xs flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" /> Approve &amp; Activate
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
