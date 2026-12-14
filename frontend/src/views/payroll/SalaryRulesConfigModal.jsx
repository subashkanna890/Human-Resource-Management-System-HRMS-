import React, { useEffect, useState } from 'react';
import {
  Building2,
  FileText,
  FolderTree,
  Layers,
  Plus,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../../api';
import CompanyBrandingSettingsPanel from './CompanyBrandingSettingsPanel';

export default function SalaryRulesConfigModal({
  open,
  onClose,
  initialTab = 'categories',
  ruleCategories = [],
  ruleParameters = [],
  inputTypes = [],
  employees = [],
  periods = [],
  reloadAll,
  notify,
}) {
  const [tab, setTab] = useState(initialTab);
  const [settings, setSettings] = useState({
    default_rounding_mode: 'nearest_rupee',
    enable_python_sandbox: true,
    auto_accumulate_categories: true,
    strict_sequence_dependency: true,
    show_zero_lines_on_pdf: true,
    company_display_name: '',
    company_logo_data_url: '',
    company_address: '',
    hr_email: 'hr@nexushrms.com',
    company_website: 'www.nexushrms.com',
    default_payment_mode: 'Bank Transfer',
    signatory_title: 'Authorized Signatory',
    signatory_subtitle: 'HR Department',
    signature_data_url: '',
    slip_notes: [
      'This is a computer-generated salary slip and does not require a signature.',
      'All amounts are in Indian Rupees (INR).',
      'For any queries, please contact the HR department.',
    ],
    sync_company_master: true,
  });
  const [empInputs, setEmpInputs] = useState([]);
  const [errMsg, setErrMsg] = useState('');

  const [catForm, setCatForm] = useState({
    name: '', code: '', parent_id: '', category_type: 'earning', sequence: 35, description: '',
  });
  const [paramForm, setParamForm] = useState({
    code: '', name: '', param_value: 0, effective_from: '2026-04-01', effective_to: '',
  });
  const [inpForm, setInpForm] = useState({
    name: '', code: '', input_type: 'earning', unit: 'monetary', input_usage: 'payslip',
    default_amount: 0, description: '', is_recurring: false,
  });
  const [empInpForm, setEmpInpForm] = useState({
    employee_id: employees[0]?.id ? String(employees[0].id) : '',
    input_code: 'BONUS',
    amount: '',
    is_recurring: true,
    period_id: '',
    description: '',
  });

  useEffect(() => {
    if (!open) return;
    setTab(initialTab || 'categories');
    setErrMsg('');
    api.getSalaryRulesSettings()
      .then((res) => {
        if (res) setSettings(res);
      })
      .catch((err) => setErrMsg(err.message || 'Access denied: HR-only Salary Rules settings'));
    api.listEmployeeRuleInputs()
      .then((list) => setEmpInputs(list || []))
      .catch(() => {});
  }, [open, initialTab]);

  if (!open) return null;

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setErrMsg('');
    try {
      const updated = await api.updateSalaryRulesSettings(settings);
      setSettings(updated);
      notify?.('Saved Salary Rules Configuration & PDF Branding Settings (HR)');
      reloadAll?.();
    } catch (err) {
      setErrMsg(err.message || 'Failed to save configuration settings');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-white">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[var(--bg-soft)] border border-[var(--border)] text-[var(--brand-magenta)] flex items-center justify-center">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-900">Salary Rules Configuration Settings</h3>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <ShieldCheck className="w-3 h-3" /> HR-Only Access
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Manage Odoo rule categories, parameters, salary inputs master, engine policies, and Salary Slip PDF branding.
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub-Tabs */}
        <div className="px-5 py-2 border-b border-slate-200 bg-slate-50 flex flex-wrap gap-1.5 text-xs">
          {[
            { id: 'branding', label: 'Company Logo, Name & Signature', icon: Building2 },
            { id: 'categories', label: 'Rule Categories', icon: FolderTree },
            { id: 'parameters', label: 'Rule Parameters', icon: Layers },
            { id: 'inputs', label: 'Salary Inputs & Contract Inputs', icon: Plus },
            { id: 'engine', label: 'Engine & Salary Slip Policies', icon: FileText },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                  active ? 'bg-[var(--bg-soft)] text-[var(--brand-magenta)] border border-[var(--border)]' : 'text-slate-600 hover:bg-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {errMsg && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-3.5 py-2.5 rounded-lg font-medium">
              {errMsg}
            </div>
          )}

          {/* TAB 0: COMPANY LOGO, NAME & SIGNATURE */}
          {tab === 'branding' && (
            <CompanyBrandingSettingsPanel
              notify={notify}
              reloadAll={reloadAll}
            />
          )}

          {/* TAB 1: RULE CATEGORIES */}
          {tab === 'categories' && (
            <div className="space-y-4">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await api.createRuleCategory({
                      company_id: 1,
                      name: catForm.name,
                      code: catForm.code.toUpperCase(),
                      parent_id: catForm.parent_id ? Number(catForm.parent_id) : null,
                      category_type: catForm.category_type,
                      sequence: Number(catForm.sequence || 10),
                      description: catForm.description,
                      is_active: true,
                    });
                    setCatForm({ name: '', code: '', parent_id: '', category_type: 'earning', sequence: 35, description: '' });
                    notify?.('Created salary rule category');
                    reloadAll?.();
                  } catch (err) {
                    setErrMsg(err.message);
                  }
                }}
                className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 grid grid-cols-1 sm:grid-cols-6 gap-2.5 items-end"
              >
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Category Name</label>
                  <input required value={catForm.name} onChange={(e) => setCatForm({ ...catForm, name: e.target.value })} placeholder="Special Allowance" className="w-full px-2.5 py-1.5 bg-white border rounded" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Code</label>
                  <input required value={catForm.code} onChange={(e) => setCatForm({ ...catForm, code: e.target.value.toUpperCase() })} placeholder="SPECIAL_ALW" className="w-full px-2.5 py-1.5 bg-white border rounded font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Parent Category</label>
                  <select value={catForm.parent_id} onChange={(e) => setCatForm({ ...catForm, parent_id: e.target.value })} className="w-full px-2.5 py-1.5 bg-white border rounded">
                    <option value="">None (Root)</option>
                    {ruleCategories.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.code})</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Engine Rollup Type</label>
                  <select value={catForm.category_type} onChange={(e) => setCatForm({ ...catForm, category_type: e.target.value })} className="w-full px-2.5 py-1.5 bg-white border rounded">
                    <option value="earning">Earning</option>
                    <option value="reimbursement">Reimbursement</option>
                    <option value="employee_deduction">Employee Deduction</option>
                    <option value="employer_contribution">Employer Contribution</option>
                    <option value="subtotal">Subtotal</option>
                    <option value="net">Net Payable</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Sequence</label>
                  <input type="number" value={catForm.sequence} onChange={(e) => setCatForm({ ...catForm, sequence: Number(e.target.value) })} className="w-full px-2.5 py-1.5 bg-white border rounded" />
                </div>
                <button type="submit" className="px-3 py-1.5 rounded bg-[#D4147A] hover:bg-[#B51067] text-white font-semibold cursor-pointer">
                  + Add Category
                </button>
              </form>

              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 border-b text-slate-600 uppercase text-[11px]">
                    <tr>
                      <th className="p-2.5">Seq</th>
                      <th className="p-2.5">Code</th>
                      <th className="p-2.5">Name</th>
                      <th className="p-2.5">Parent</th>
                      <th className="p-2.5">Rollup Type</th>
                      <th className="p-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {ruleCategories.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/70">
                        <td className="p-2.5 font-mono">{c.sequence}</td>
                        <td className="p-2.5 font-mono font-bold text-[var(--brand-magenta)]">{c.code}</td>
                        <td className="p-2.5 font-semibold text-slate-900">{c.name}</td>
                        <td className="p-2.5 text-slate-500">{c.parent_name || '—'}</td>
                        <td className="p-2.5 capitalize">{c.category_type.replace('_', ' ')}</td>
                        <td className="p-2.5 text-right">
                          <button
                            onClick={async () => { await api.deleteRuleCategory(c.id); notify?.(`Updated category ${c.code}`); reloadAll?.(); }}
                            className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                            title="Delete or archive unused category"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 2: RULE PARAMETERS */}
          {tab === 'parameters' && (
            <div className="space-y-4">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await api.createRuleParameter({
                      company_id: 1,
                      code: paramForm.code.toUpperCase(),
                      name: paramForm.name,
                      param_value: Number(paramForm.param_value || 0),
                      effective_from: paramForm.effective_from,
                      effective_to: paramForm.effective_to,
                    });
                    setParamForm({ code: '', name: '', param_value: 0, effective_from: '2026-04-01', effective_to: '' });
                    notify?.('Created rule parameter');
                    reloadAll?.();
                  } catch (err) {
                    setErrMsg(err.message);
                  }
                }}
                className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end"
              >
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Parameter Code</label>
                  <input required value={paramForm.code} onChange={(e) => setParamForm({ ...paramForm, code: e.target.value.toUpperCase() })} placeholder="MEDICAL_CAP" className="w-full px-2.5 py-1.5 bg-white border rounded font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Parameter Name</label>
                  <input required value={paramForm.name} onChange={(e) => setParamForm({ ...paramForm, name: e.target.value })} placeholder="Medical Cap" className="w-full px-2.5 py-1.5 bg-white border rounded" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Numeric Value</label>
                  <input required type="number" step="0.01" value={paramForm.param_value} onChange={(e) => setParamForm({ ...paramForm, param_value: e.target.value })} className="w-full px-2.5 py-1.5 bg-white border rounded" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Effective From</label>
                  <input type="date" value={paramForm.effective_from} onChange={(e) => setParamForm({ ...paramForm, effective_from: e.target.value })} className="w-full px-2.5 py-1.5 bg-white border rounded" />
                </div>
                <button type="submit" className="px-3 py-1.5 rounded bg-[#D4147A] hover:bg-[#B51067] text-white font-semibold cursor-pointer">
                  + Add Parameter
                </button>
              </form>

              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 border-b text-slate-600 uppercase text-[11px]">
                    <tr>
                      <th className="p-2.5">Code (Used as parameters.CODE)</th>
                      <th className="p-2.5">Name</th>
                      <th className="p-2.5 text-right">Value</th>
                      <th className="p-2.5">Effective From</th>
                      <th className="p-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {ruleParameters.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/70">
                        <td className="p-2.5 font-mono font-bold text-[var(--brand-magenta)]">{p.code}</td>
                        <td className="p-2.5 font-semibold text-slate-800">{p.name}</td>
                        <td className="p-2.5 text-right font-mono font-bold">{Number(p.param_value).toLocaleString('en-IN')}</td>
                        <td className="p-2.5 font-mono text-slate-500">{p.effective_from}</td>
                        <td className="p-2.5 text-right">
                          <button
                            onClick={async () => { await api.deleteRuleParameter(p.id); notify?.(`Deleted parameter ${p.code}`); reloadAll?.(); }}
                            className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: SALARY INPUTS MASTER & EMPLOYEE CONTRACT INPUTS */}
          {tab === 'inputs' && (
            <div className="space-y-5">
              <div className="space-y-3">
                <h4 className="font-bold text-slate-800">Salary Input Types Master</h4>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await api.createSalaryInputType({ ...inpForm, company_id: 1, default_amount: Number(inpForm.default_amount || 0) });
                      setInpForm({ name: '', code: '', input_type: 'earning', unit: 'monetary', input_usage: 'payslip', default_amount: 0, description: '', is_recurring: false });
                      notify?.('Created salary input type');
                      reloadAll?.();
                    } catch (err) {
                      setErrMsg(err.message);
                    }
                  }}
                  className="bg-slate-50 border border-slate-200 rounded-lg p-3 grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end"
                >
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Input Name</label>
                    <input required value={inpForm.name} onChange={(e) => setInpForm({ ...inpForm, name: e.target.value })} placeholder="Travel Allowance" className="w-full px-2.5 py-1.5 bg-white border rounded" />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Input Code</label>
                    <input required value={inpForm.code} onChange={(e) => setInpForm({ ...inpForm, code: e.target.value.toUpperCase() })} placeholder="TRAVEL_ALW" className="w-full px-2.5 py-1.5 bg-white border rounded font-mono" />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Type</label>
                    <select value={inpForm.input_type} onChange={(e) => setInpForm({ ...inpForm, input_type: e.target.value })} className="w-full px-2.5 py-1.5 bg-white border rounded">
                      <option value="earning">Earning</option>
                      <option value="deduction">Deduction</option>
                      <option value="reimbursement">Reimbursement</option>
                      <option value="benefit">Benefit</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Default Amount</label>
                    <input type="number" step="0.01" value={inpForm.default_amount} onChange={(e) => setInpForm({ ...inpForm, default_amount: e.target.value })} className="w-full px-2.5 py-1.5 bg-white border rounded" />
                  </div>
                  <button type="submit" className="px-3 py-1.5 rounded bg-[#D4147A] hover:bg-[#B51067] text-white font-semibold cursor-pointer">
                    + Add Input Type
                  </button>
                </form>

                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 border-b text-slate-600 uppercase text-[11px]">
                      <tr>
                        <th className="p-2.5">Code (inputs.CODE)</th>
                        <th className="p-2.5">Name</th>
                        <th className="p-2.5">Type</th>
                        <th className="p-2.5 text-right">Default</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {inputTypes.map((it) => (
                        <tr key={it.id}>
                          <td className="p-2.5 font-mono font-bold text-[var(--brand-magenta)]">{it.code}</td>
                          <td className="p-2.5 font-semibold">{it.name}</td>
                          <td className="p-2.5 capitalize">{it.input_type}</td>
                          <td className="p-2.5 text-right font-mono">₹{Number(it.default_amount).toLocaleString('en-IN')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="space-y-3 border-t pt-4">
                <h4 className="font-bold text-slate-800">Assign Recurring / One-Time Employee Salary Inputs</h4>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await api.createEmployeeRuleInput({
                        company_id: 1,
                        employee_id: Number(empInpForm.employee_id),
                        input_code: empInpForm.input_code,
                        amount: Number(empInpForm.amount || 0),
                        is_recurring: empInpForm.is_recurring,
                        period_id: empInpForm.is_recurring || !empInpForm.period_id ? null : Number(empInpForm.period_id),
                        description: empInpForm.description,
                      });
                      setEmpInpForm((prev) => ({ ...prev, amount: '', description: '' }));
                      const updated = await api.listEmployeeRuleInputs();
                      setEmpInputs(updated || []);
                      notify?.('Assigned employee salary input');
                    } catch (err) {
                      setErrMsg(err.message);
                    }
                  }}
                  className="bg-slate-50 border border-slate-200 rounded-lg p-3 grid grid-cols-1 sm:grid-cols-6 gap-2.5 items-end"
                >
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Employee</label>
                    <select required value={empInpForm.employee_id} onChange={(e) => setEmpInpForm({ ...empInpForm, employee_id: e.target.value })} className="w-full px-2 py-1.5 bg-white border rounded">
                      {employees.map((em) => <option key={em.id} value={em.id}>{em.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Input Code</label>
                    <select value={empInpForm.input_code} onChange={(e) => setEmpInpForm({ ...empInpForm, input_code: e.target.value })} className="w-full px-2 py-1.5 bg-white border rounded font-mono">
                      {inputTypes.map((it) => <option key={it.code} value={it.code}>{it.code} — {it.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Amount (₹)</label>
                    <input required type="number" step="0.01" value={empInpForm.amount} onChange={(e) => setEmpInpForm({ ...empInpForm, amount: e.target.value })} className="w-full px-2 py-1.5 bg-white border rounded" />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Frequency</label>
                    <select value={empInpForm.is_recurring ? 'recurring' : 'period'} onChange={(e) => setEmpInpForm({ ...empInpForm, is_recurring: e.target.value === 'recurring' })} className="w-full px-2 py-1.5 bg-white border rounded">
                      <option value="recurring">Recurring Monthly</option>
                      <option value="period">One-Time Period</option>
                    </select>
                  </div>
                  {!empInpForm.is_recurring ? (
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Period</label>
                      <select value={empInpForm.period_id} onChange={(e) => setEmpInpForm({ ...empInpForm, period_id: e.target.value })} className="w-full px-2 py-1.5 bg-white border rounded">
                        <option value="">Select Period</option>
                        {periods.map((p) => <option key={p.id} value={p.id}>{p.period_code}</option>)}
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Notes</label>
                      <input value={empInpForm.description} onChange={(e) => setEmpInpForm({ ...empInpForm, description: e.target.value })} placeholder="Monthly benefit" className="w-full px-2 py-1.5 bg-white border rounded" />
                    </div>
                  )}
                  <button type="submit" className="px-3 py-1.5 rounded bg-[#D4147A] hover:bg-[#B51067] text-white font-semibold cursor-pointer">
                    Assign Input
                  </button>
                </form>

                {empInputs.length > 0 && (
                  <div className="border border-slate-200 rounded-lg overflow-hidden">
                    <table className="w-full text-left">
                      <thead className="bg-slate-50 border-b text-slate-600 uppercase text-[11px]">
                        <tr>
                          <th className="p-2.5">Employee</th>
                          <th className="p-2.5">Input Code</th>
                          <th className="p-2.5 text-right">Amount</th>
                          <th className="p-2.5">Recurring</th>
                          <th className="p-2.5 text-right">Remove</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {empInputs.map((ei) => (
                          <tr key={ei.id}>
                            <td className="p-2.5 font-semibold">{ei.employee_name}</td>
                            <td className="p-2.5 font-mono text-[var(--brand-magenta)] font-bold">{ei.input_code}</td>
                            <td className="p-2.5 text-right font-mono">₹{Number(ei.amount).toLocaleString('en-IN')}</td>
                            <td className="p-2.5">{ei.is_recurring ? 'Monthly' : 'One-Time'}</td>
                            <td className="p-2.5 text-right">
                              <button
                                onClick={async () => {
                                  await api.deleteEmployeeRuleInput(ei.id);
                                  setEmpInputs((prev) => prev.filter((x) => x.id !== ei.id));
                                }}
                                className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: ENGINE & SALARY SLIP PDF BRANDING SETTINGS */}
          {tab === 'engine' && (
            <form onSubmit={handleSaveSettings} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 border border-slate-200 rounded-lg p-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Company Display Name (Blank = Auto from Company Master)</label>
                  <input
                    value={settings.company_display_name}
                    onChange={(e) => setSettings({ ...settings, company_display_name: e.target.value })}
                    placeholder="e.g. Aixo Groups / Nexus Tech India Pvt Ltd"
                    className="w-full px-3 py-1.5 bg-white border rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Company Address on Salary Slip</label>
                  <input
                    value={settings.company_address}
                    onChange={(e) => setSettings({ ...settings, company_address: e.target.value })}
                    placeholder="e.g. Kaniyapuram, Kerala - 695301, India"
                    className="w-full px-3 py-1.5 bg-white border rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">HR Department Email</label>
                  <input
                    value={settings.hr_email}
                    onChange={(e) => setSettings({ ...settings, hr_email: e.target.value })}
                    className="w-full px-3 py-1.5 bg-white border rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Company Website</label>
                  <input
                    value={settings.company_website}
                    onChange={(e) => setSettings({ ...settings, company_website: e.target.value })}
                    className="w-full px-3 py-1.5 bg-white border rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Default Payment Mode</label>
                  <input
                    value={settings.default_payment_mode}
                    onChange={(e) => setSettings({ ...settings, default_payment_mode: e.target.value })}
                    className="w-full px-3 py-1.5 bg-white border rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Default Rounding Mode</label>
                  <select
                    value={settings.default_rounding_mode}
                    onChange={(e) => setSettings({ ...settings, default_rounding_mode: e.target.value })}
                    className="w-full px-3 py-1.5 bg-white border rounded"
                  >
                    <option value="nearest_rupee">Nearest Rupee (Standard INR)</option>
                    <option value="two_decimals">Two Decimals (0.01)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Signatory Title</label>
                  <input
                    value={settings.signatory_title}
                    onChange={(e) => setSettings({ ...settings, signatory_title: e.target.value })}
                    className="w-full px-3 py-1.5 bg-white border rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Signatory Department Subtitle</label>
                  <input
                    value={settings.signatory_subtitle}
                    onChange={(e) => setSettings({ ...settings, signatory_subtitle: e.target.value })}
                    className="w-full px-3 py-1.5 bg-white border rounded"
                  />
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2.5">
                <div className="font-semibold text-slate-800">Salary Slip PDF Footer Notes (Up to 3 bullets)</div>
                {[0, 1, 2].map((idx) => (
                  <input
                    key={idx}
                    value={(settings.slip_notes || [])[idx] || ''}
                    onChange={(e) => {
                      const next = [...(settings.slip_notes || ['', '', ''])];
                      next[idx] = e.target.value;
                      setSettings({ ...settings, slip_notes: next });
                    }}
                    placeholder={`Note line ${idx + 1}`}
                    className="w-full px-3 py-1.5 bg-white border rounded"
                  />
                ))}
              </div>

              <div className="flex flex-wrap gap-5 bg-white border border-slate-200 rounded-lg p-4">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.enable_python_sandbox}
                    onChange={(e) => setSettings({ ...settings, enable_python_sandbox: e.target.checked })}
                  />
                  <span>Enable Safe AST Python Expression / Script Sandbox</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.auto_accumulate_categories}
                    onChange={(e) => setSettings({ ...settings, auto_accumulate_categories: e.target.checked })}
                  />
                  <span>Auto-Accumulate Category Hierarchy (Zero Double Counting)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.show_zero_lines_on_pdf}
                    onChange={(e) => setSettings({ ...settings, show_zero_lines_on_pdf: e.target.checked })}
                  />
                  <span>Show Zero-Value Deductions (e.g., 0.00 TDS) on Salary Slip PDF</span>
                </label>
              </div>

              <div className="flex justify-end">
                <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#D4147A] hover:bg-[#B51067] text-white font-semibold cursor-pointer">
                  <Save className="w-3.5 h-3.5" /> Save HR Configuration Settings
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
