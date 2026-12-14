import React, { useState, useEffect, useCallback } from 'react';
import {
  BarChart3,
  Calculator,
  CheckCircle2,
  Clock,
  FileText,
  GitBranch,
  Landmark,
  Layers,
  LayoutDashboard,
  Settings,
  SlidersHorizontal,
  Table2,
  Users,
} from 'lucide-react';
import { api } from '../api';
import PayrollDashboardTab from './payroll/PayrollDashboardTab';
import SalaryComponentsTab from './payroll/SalaryComponentsTab';
import SalaryStructuresTab from './payroll/SalaryStructuresTab';
import SalaryRulesTab from './payroll/SalaryRulesTab';
import EmployeeSalaryTab from './payroll/EmployeeSalaryTab';
import PayrollProcessingTab from './payroll/PayrollProcessingTab';
import PayslipsAndRegisterTab from './payroll/PayslipsAndRegisterTab';
import CompanyBrandingSettingsPanel from './payroll/CompanyBrandingSettingsPanel';
import { StatutorySettingsTab, PayrollReportsTab } from './payroll/StatutoryAndReportsTab';

export default function PayrollWorkEntriesModule({ data, refresh, notify, currentUser }) {
  const roleKey = currentUser?.role_key || 'hr_admin';
  const perms = currentUser?.permissions?.payroll || {};
  const canEdit = Boolean(perms.create || perms.edit || perms.configure || roleKey === 'hr_admin' || roleKey === 'system_admin');
  const isHrUser = roleKey === 'hr_admin';
  const canConfigure = Boolean(isHrUser || perms.configure || roleKey === 'system_admin');
  const canApprove = Boolean(perms.approve || perms.lock || roleKey === 'system_admin');
  const isEmployee = roleKey === 'employee';
  const isManager = roleKey === 'manager';

  const allTabs = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, allow: !isEmployee },
    { id: 'components', label: 'Salary Components', icon: Layers, allow: !isEmployee && !isManager },
    { id: 'structures', label: 'Salary Structures', icon: GitBranch, allow: !isEmployee && !isManager },
    { id: 'rules', label: 'Salary Rules', icon: SlidersHorizontal, allow: !isEmployee && !isManager },
    { id: 'employee_salaries', label: isEmployee ? 'My Salary' : 'Employee Salary', icon: Users, allow: !isManager },
    { id: 'processing', label: 'Payroll Processing', icon: Calculator, allow: !isEmployee && !isManager },
    { id: 'payslips', label: 'Payslips', icon: FileText, allow: true },
    { id: 'register', label: 'Salary Register', icon: Table2, allow: !isEmployee },
    { id: 'statutory', label: 'Statutory Settings', icon: Landmark, allow: !isEmployee && !isManager },
    { id: 'reports', label: 'Payroll Reports', icon: BarChart3, allow: !isEmployee },
    { id: 'work_entries', label: 'Work Entries', icon: Clock, allow: !isEmployee && !isManager },
    { id: 'branding_settings', label: 'Slip & Branding Settings', icon: Settings, allow: !isEmployee && !isManager && canConfigure },
  ];
  const visibleTabs = allTabs.filter((t) => t.allow);

  const [subMenu, setSubMenu] = useState(isEmployee ? 'payslips' : 'dashboard');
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
  }, [roleKey]);

  const activeTab = visibleTabs.some((t) => t.id === subMenu) ? subMenu : visibleTabs[0]?.id || 'payslips';

  const handleOpenRunStatus = useCallback((bucket) => {
    if (!isEmployee && !isManager) {
      setProcessingStatusPreset({ status: bucket || 'ALL', nonce: Date.now() });
      setSubMenu('processing');
    } else {
      setSubMenu('register');
    }
  }, [isEmployee, isManager]);

  return (
    <div className="flex-1 h-full min-h-0 flex flex-col overflow-hidden">
      {/* Compact Pinned Single-Row Payroll Navigation (Independently Scrollable) */}
      <div className="shrink-0 z-20 bg-[var(--bg)] border-b border-[var(--border)] px-4 sm:px-6 py-2.5">
        <nav className="flex flex-nowrap items-center gap-1 overflow-x-auto nx-scroll pb-0.5">
          {visibleTabs.map((m) => {
            const Icon = m.icon;
            const isActive = activeTab === m.id;
            return (
              <button
                key={m.id}
                onClick={() => {
                  if (m.id === 'processing') {
                    setProcessingStatusPreset({ status: 'ALL', nonce: Date.now() });
                  }
                  setSubMenu(m.id);
                }}
                className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-[var(--radius-control)] border text-[13px] transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[var(--bg-soft)] text-[var(--brand-magenta)] border-[var(--border)] font-extrabold'
                    : 'text-[var(--text-muted)] font-bold border-transparent hover:bg-[var(--bg-soft)] hover:text-[var(--ink)]'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[var(--brand-magenta)]' : 'text-[var(--text-muted)]'}`} strokeWidth={1.75} />
                <span>{m.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto nx-scroll w-full px-4 sm:px-6 py-4">
        {activeTab === 'dashboard' && (
          <PayrollDashboardTab
            periods={periods}
            departments={data?.departments || []}
            onOpenRunStatus={handleOpenRunStatus}
          />
        )}

        {activeTab === 'components' && (
          <SalaryComponentsTab components={components} reloadAll={reloadAll} notify={notify} canEdit={canEdit} />
        )}

        {activeTab === 'structures' && (
          <SalaryStructuresTab
            structures={structures} components={components} rules={rules}
            ruleCategories={ruleCategories}
            reloadAll={reloadAll} notify={notify} canEdit={canEdit} canConfigure={canConfigure}
          />
        )}

        {activeTab === 'rules' && (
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

        {activeTab === 'employee_salaries' && (
          <EmployeeSalaryTab
            contracts={contracts} employees={data?.employees || []} structures={structures}
            components={components} reloadAll={reloadAll} notify={notify}
            canEdit={canEdit} isEmployeeView={isEmployee}
          />
        )}

        {activeTab === 'processing' && (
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
            onSwitchTab={setSubMenu}
            statusPreset={processingStatusPreset}
          />
        )}

        {(activeTab === 'payslips' || activeTab === 'register') && (
          <PayslipsAndRegisterTab
            payslips={payslips}
            mode={activeTab === 'register' ? 'register' : 'payslips'}
            notify={notify}
            canConfigure={canConfigure}
            onOpenBrandingSettings={() => setSubMenu('branding_settings')}
          />
        )}

        {activeTab === 'statutory' && (
          <StatutorySettingsTab
            statutory={statutory} reloadAll={reloadAll} notify={notify} canConfigure={canConfigure}
          />
        )}

        {activeTab === 'reports' && (
          <PayrollReportsTab periods={periods} departments={data?.departments || []} notify={notify} />
        )}

        {activeTab === 'work_entries' && (
          <div className="ax-table-wrap">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  <th className="p-4">Employee</th>
                  <th className="p-4">Work Entry</th>
                  <th className="p-4">Type</th>
                  <th className="p-4">Duration</th>
                  <th className="p-4">State</th>
                  <th className="p-4">Action</th>
                </tr>
              </thead>
              <tbody>
                {(data?.work_entries || []).map((w) => (
                  <tr key={w.id}>
                    <td className="p-4 font-bold text-[var(--ink)]">{w.employee_name}</td>
                    <td className="p-4">{w.name}</td>
                    <td className="p-4 font-mono text-xs text-[var(--brand-magenta)] font-bold">{w.work_entry_type}</td>
                    <td className="p-4">{w.duration_hours} hrs</td>
                    <td className="p-4 uppercase text-xs font-bold">{w.state}</td>
                    <td className="p-4">
                      {w.state !== 'validated' && (
                        <button
                          onClick={async () => { await api.updateWorkEntryState(w.id, 'validated'); notify('Work entry validated for payslip'); reloadAll(); }}
                          className="o_btn_primary px-3 py-1.5 text-xs flex items-center gap-1 cursor-pointer"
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
        )}

        {activeTab === 'branding_settings' && (
          <CompanyBrandingSettingsPanel
            notify={notify}
            reloadAll={reloadAll}
            refresh={refresh}
          />
        )}
      </div>
    </div>
  );
}
