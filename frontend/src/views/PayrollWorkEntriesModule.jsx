import React, { useState, useEffect, useCallback } from 'react';
import {
  CheckCircle2,
  GitBranch,
  Landmark,
  Layers,
  Settings,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import { api } from '../api';
import PayrollOverviewPanel from './payroll/PayrollOverviewPanel';
import SalaryComponentsTab from './payroll/SalaryComponentsTab';
import SalaryStructuresTab from './payroll/SalaryStructuresTab';
import SalaryRulesTab from './payroll/SalaryRulesTab';
import EmployeeSalaryTab from './payroll/EmployeeSalaryTab';
import PayrollProcessingTab from './payroll/PayrollProcessingTab';
import PayslipsAndRegisterTab from './payroll/PayslipsAndRegisterTab';
import CompanyBrandingSettingsPanel from './payroll/CompanyBrandingSettingsPanel';
import { StatutorySettingsTab, PayrollReportsTab } from './payroll/StatutoryAndReportsTab';

export default function PayrollWorkEntriesModule({
  data,
  refresh,
  notify,
  currentUser,
  activeSection = 'overview',
  onSectionChange,
}) {
  const roleKey = currentUser?.role_key || 'hr_admin';
  const perms = currentUser?.permissions?.payroll || {};
  const canEdit = Boolean(perms.create || perms.edit || perms.configure || roleKey === 'hr_admin' || roleKey === 'system_admin');
  const isHrUser = roleKey === 'hr_admin';
  const canConfigure = Boolean(isHrUser || perms.configure || roleKey === 'system_admin');
  const canApprove = Boolean(perms.approve || perms.lock || roleKey === 'system_admin');
  const isEmployee = roleKey === 'employee';
  const isManager = roleKey === 'manager';

  const [localSection, setLocalSection] = useState(isEmployee ? 'payslips' : activeSection);
  const currentSection = onSectionChange ? activeSection : localSection;
  const setSection = useCallback((next) => {
    const mapped = next === 'processing' ? 'pay_runs' : next === 'dashboard' ? 'overview' : next === 'register' ? 'payslips' : next;
    if (onSectionChange) onSectionChange(mapped);
    else setLocalSection(mapped);
  }, [onSectionChange]);

  const [payslipMode, setPayslipMode] = useState('payslips'); // payslips | register
  const [settingsSub, setSettingsSub] = useState('employee_salaries');
  const [workEntryFilter, setWorkEntryFilter] = useState('ALL'); // ALL | conflict | draft | validated
  const [processingStatusPreset, setProcessingStatusPreset] = useState({ status: 'ALL', nonce: 0 });

  const [components, setComponents] = useState([]);
  const [structures, setStructures] = useState([]);
  const [rules, setRules] = useState([]);
  const [ruleCategories, setRuleCategories] = useState([]);
  const [ruleParameters, setRuleParameters] = useState([]);
  const [inputTypes, setInputTypes] = useState([]);
  const [contracts, setContracts] = useState([]);
  const [statutory, setStatutory] = useState([]);
  const [periods, setPeriods] = useState([]);
  const [runs, setRuns] = useState([]);
  const [adjustments, setAdjustments] = useState([]);
  const [payslips, setPayslips] = useState([]);
  const [loading, setLoading] = useState(false);

  const reloadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [per, ps] = await Promise.all([
        api.listPayrollPeriods().catch(() => []),
        api.listPayrollPayslips().catch(() => []),
      ]);
      setPeriods(per);
      setPayslips(ps);

      if (!isManager) {
        const conts = await api.listEmployeeSalaries().catch(() => []);
        setContracts(conts);
      }
      if (!isEmployee && !isManager) {
        const [cmp, st, rl, rc, rp, it, stat, rn, adj] = await Promise.all([
          api.listSalaryComponents().catch(() => []),
          api.listSalaryStructures().catch(() => []),
          api.listSalaryRules().catch(() => []),
          api.listRuleCategories().catch(() => []),
          api.listRuleParameters().catch(() => []),
          api.listSalaryInputTypes().catch(() => []),
          api.listStatutoryConfigs().catch(() => []),
          api.listPayrollRuns().catch(() => []),
          api.listPayrollAdjustments().catch(() => []),
        ]);
        setComponents(cmp);
        setStructures(st);
        setRules(rl);
        setRuleCategories(rc);
        setRuleParameters(rp);
        setInputTypes(it);
        setStatutory(stat);
        setRuns(rn);
        setAdjustments(adj);
      }
    } finally {
      setLoading(false);
    }
    refresh?.();
  }, [isEmployee, isManager, refresh]);

  useEffect(() => {
    reloadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roleKey]);

  const effectiveSection = isEmployee && !['payslips', 'settings'].includes(currentSection)
    ? 'payslips'
    : currentSection;

  const workEntries = (data?.work_entries || []).filter((w) => {
    if (workEntryFilter === 'ALL') return true;
    return String(w.state || '').toLowerCase() === workEntryFilter;
  });

  const settingsTabs = [
    { id: 'employee_salaries', label: isEmployee ? 'My Salary' : 'Employee Contracts', icon: Users, allow: !isManager },
    { id: 'components', label: 'Salary Components', icon: Layers, allow: !isEmployee && !isManager },
    { id: 'structures', label: 'Salary Structures', icon: GitBranch, allow: !isEmployee && !isManager },
    { id: 'rules', label: 'Salary Rules', icon: SlidersHorizontal, allow: !isEmployee && !isManager },
    { id: 'statutory', label: 'Country Compliance', icon: Landmark, allow: !isEmployee && !isManager },
    { id: 'branding_settings', label: 'Payslip Branding', icon: Settings, allow: !isEmployee && !isManager && canConfigure },
  ].filter((t) => t.allow);

  const activeSettingsTab = settingsTabs.some((t) => t.id === settingsSub)
    ? settingsSub
    : settingsTabs[0]?.id || 'employee_salaries';

  return (
    <div className="flex-1 h-full min-h-0 flex flex-col overflow-hidden bg-[var(--bg-primary)]">
      <div className="flex-1 min-h-0 overflow-y-auto nx-scroll w-full px-4 sm:px-6 py-5 sm:py-6">
        {effectiveSection === 'overview' && (
          <PayrollOverviewPanel
            data={data}
            payslips={payslips}
            periods={periods}
            runs={runs}
            contracts={contracts}
            onNavigateTab={setSection}
            notify={notify}
          />
        )}

        {effectiveSection === 'work_entries' && (
          <div className="max-w-[1280px] mx-auto space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[24px] font-extrabold text-[var(--text-primary)]">Work entries</h2>
                <p className="text-[13px] text-[var(--text-secondary)]">
                  Validate attendance and leave work entries before running payroll.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {['ALL', 'conflict', 'draft', 'validated'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setWorkEntryFilter(st)}
                    className={`px-3.5 py-1.5 rounded-[10px] text-[12.5px] font-bold border capitalize cursor-pointer transition-colors ${
                      workEntryFilter === st
                        ? 'bg-[#DB1577] border-[#DB1577] text-white'
                        : 'bg-[var(--bg-card)] border-[var(--border-primary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {st === 'ALL' ? 'All' : st}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-[18px] bg-[var(--bg-card)] border border-[var(--border-primary)] overflow-hidden shadow-[var(--shadow-card)]">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[13.5px]">
                  <thead className="bg-[var(--bg-table-header)] text-[12px] font-semibold text-[var(--text-secondary)]">
                    <tr>
                      <th className="px-6 py-3">Employee</th>
                      <th className="px-4 py-3">Work Entry</th>
                      <th className="px-4 py-3">Type</th>
                      <th className="px-4 py-3">Duration</th>
                      <th className="px-4 py-3">State</th>
                      <th className="px-6 py-3">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-primary)]">
                    {workEntries.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-6 py-8 text-center text-[var(--text-secondary)]">
                          No work entries match the selected filter.
                        </td>
                      </tr>
                    ) : workEntries.map((w) => (
                      <tr key={w.id} className="hover:bg-[var(--bg-hover)]">
                        <td className="px-6 py-3.5 font-bold text-[var(--text-primary)]">{w.employee_name}</td>
                        <td className="px-4 py-3.5 text-[var(--text-primary)]">{w.name}</td>
                        <td className="px-4 py-3.5 font-mono text-[12px] font-bold text-[#DB1577]">{w.work_entry_type}</td>
                        <td className="px-4 py-3.5 tabular-nums text-[var(--text-primary)]">{w.duration_hours} hrs</td>
                        <td className="px-4 py-3.5">
                          <span
                            className="px-2.5 py-0.5 rounded-[8px] text-[11.5px] font-bold uppercase border"
                            style={
                              w.state === 'validated'
                                ? { backgroundColor: 'var(--success-soft)', color: 'var(--success-text)', borderColor: 'var(--success-border)' }
                                : w.state === 'conflict'
                                  ? { backgroundColor: 'var(--warning-soft)', color: 'var(--warning-text)', borderColor: 'var(--warning-border)' }
                                  : { backgroundColor: 'var(--bg-secondary)', color: 'var(--text-secondary)', borderColor: 'var(--border-primary)' }
                            }
                          >
                            {w.state}
                          </span>
                        </td>
                        <td className="px-6 py-3.5">
                          {w.state !== 'validated' && (
                            <button
                              type="button"
                              onClick={async () => {
                                await api.updateWorkEntryState(w.id, 'validated');
                                notify('Work entry validated for payslip');
                                reloadAll();
                              }}
                              className="px-3 py-1.5 rounded-[8px] bg-[#DB1577] hover:bg-[#BE1266] text-white text-[12px] font-bold inline-flex items-center gap-1 cursor-pointer"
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
          </div>
        )}

        {effectiveSection === 'pay_runs' && !isEmployee && !isManager && (
          <PayrollProcessingTab
            periods={periods}
            runs={runs}
            adjustments={adjustments}
            departments={data?.departments || []}
            employees={data?.employees || []}
            loading={loading}
            reloadAll={reloadAll}
            notify={notify}
            canCreate={canEdit}
            canApprove={canApprove}
            onSwitchTab={(tab) => {
              if (tab === 'register') { setPayslipMode('register'); setSection('payslips'); }
              else setSection(tab);
            }}
            statusPreset={processingStatusPreset}
          />
        )}

        {effectiveSection === 'payslips' && (
          <div className="space-y-4">
            {!isEmployee && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPayslipMode('payslips')}
                  className={`px-4 py-2 rounded-[10px] text-[13px] font-bold border cursor-pointer ${
                    payslipMode === 'payslips'
                      ? 'bg-[#DB1577] border-[#DB1577] text-white'
                      : 'bg-[var(--bg-card)] border-[var(--border-primary)] text-[var(--text-secondary)]'
                  }`}
                >
                  Payslips
                </button>
                <button
                  type="button"
                  onClick={() => setPayslipMode('register')}
                  className={`px-4 py-2 rounded-[10px] text-[13px] font-bold border cursor-pointer ${
                    payslipMode === 'register'
                      ? 'bg-[#DB1577] border-[#DB1577] text-white'
                      : 'bg-[var(--bg-card)] border-[var(--border-primary)] text-[var(--text-secondary)]'
                  }`}
                >
                  Salary Register
                </button>
              </div>
            )}
            <PayslipsAndRegisterTab
              payslips={payslips}
              mode={isEmployee ? 'payslips' : payslipMode}
              notify={notify}
              canConfigure={canConfigure}
              onOpenBrandingSettings={() => {
                setSettingsSub('branding_settings');
                setSection('settings');
              }}
            />
          </div>
        )}

        {effectiveSection === 'reports' && !isEmployee && (
          <PayrollReportsTab periods={periods} departments={data?.departments || []} notify={notify} />
        )}

        {effectiveSection === 'settings' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {settingsTabs.map((st) => {
                const Icon = st.icon;
                const active = activeSettingsTab === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setSettingsSub(st.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] text-[13px] font-bold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#DB1577] border-[#DB1577] text-white'
                        : 'bg-[var(--bg-card)] border-[var(--border-primary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {st.label}
                  </button>
                );
              })}
            </div>

            {activeSettingsTab === 'employee_salaries' && (
              <EmployeeSalaryTab
                contracts={contracts}
                employees={data?.employees || []}
                structures={structures}
                components={components}
                reloadAll={reloadAll}
                notify={notify}
                canEdit={canEdit}
                isEmployeeView={isEmployee}
              />
            )}
            {activeSettingsTab === 'components' && (
              <SalaryComponentsTab components={components} reloadAll={reloadAll} notify={notify} canEdit={canEdit} />
            )}
            {activeSettingsTab === 'structures' && (
              <SalaryStructuresTab
                structures={structures}
                components={components}
                rules={rules}
                ruleCategories={ruleCategories}
                reloadAll={reloadAll}
                notify={notify}
                canEdit={canEdit}
                canConfigure={canConfigure}
              />
            )}
            {activeSettingsTab === 'rules' && (
              <SalaryRulesTab
                rules={rules}
                components={components}
                structures={structures}
                ruleCategories={ruleCategories}
                ruleParameters={ruleParameters}
                inputTypes={inputTypes}
                employees={data?.employees || []}
                periods={periods}
                loading={loading}
                reloadAll={reloadAll}
                notify={notify}
                canConfigure={canConfigure}
                isHrUser={isHrUser}
              />
            )}
            {activeSettingsTab === 'statutory' && (
              <StatutorySettingsTab
                statutory={statutory}
                reloadAll={reloadAll}
                notify={notify}
                canConfigure={canConfigure}
              />
            )}
            {activeSettingsTab === 'branding_settings' && (
              <CompanyBrandingSettingsPanel
                notify={notify}
                reloadAll={reloadAll}
                refresh={refresh}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
