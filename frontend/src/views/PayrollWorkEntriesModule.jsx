import React, { useState, useEffect, useCallback } from 'react';
import { CheckCircle2, RefreshCw } from 'lucide-react';
import { api } from '../api';
import PayrollDashboardTab from './payroll/PayrollDashboardTab';
import SalaryComponentsTab from './payroll/SalaryComponentsTab';
import SalaryStructuresTab from './payroll/SalaryStructuresTab';
import SalaryRulesTab from './payroll/SalaryRulesTab';
import EmployeeSalaryTab from './payroll/EmployeeSalaryTab';
import PayrollProcessingTab from './payroll/PayrollProcessingTab';
import PayslipsAndRegisterTab from './payroll/PayslipsAndRegisterTab';
import { StatutorySettingsTab, PayrollReportsTab } from './payroll/StatutoryAndReportsTab';

export default function PayrollWorkEntriesModule({ data, refresh, notify, currentUser }) {
  const roleKey = currentUser?.role_key || 'hr_admin';
  const perms = currentUser?.permissions?.payroll || {};
  const canEdit = Boolean(perms.create || perms.edit || perms.configure || roleKey === 'hr_admin' || roleKey === 'system_admin');
  const canConfigure = Boolean(perms.configure || roleKey === 'system_admin');
  const canApprove = Boolean(perms.approve || perms.lock || roleKey === 'system_admin');
  const isEmployee = roleKey === 'employee';
  const isManager = roleKey === 'manager';

  const allTabs = [
    { id: 'dashboard', label: 'Payroll Dashboard', allow: !isEmployee },
    { id: 'components', label: 'Salary Components', allow: !isEmployee && !isManager },
    { id: 'structures', label: 'Salary Structures', allow: !isEmployee && !isManager },
    { id: 'rules', label: 'Salary Rules', allow: !isEmployee && !isManager },
    { id: 'employee_salaries', label: isEmployee ? 'My Salary' : 'Employee Salary', allow: !isManager },
    { id: 'processing', label: 'Payroll Processing', allow: !isEmployee && !isManager },
    { id: 'payslips', label: 'Payslips', allow: true },
    { id: 'register', label: 'Salary Register', allow: !isEmployee },
    { id: 'statutory', label: 'Statutory Settings', allow: !isEmployee && !isManager },
    { id: 'reports', label: 'Payroll Reports', allow: !isEmployee },
    { id: 'work_entries', label: 'Work Entries', allow: !isEmployee && !isManager },
  ];
  const visibleTabs = allTabs.filter((t) => t.allow);

  const [subMenu, setSubMenu] = useState(isEmployee ? 'payslips' : 'dashboard');
  const [components, setComponents] = useState([]);
  const [structures, setStructures] = useState([]);
  const [rules, setRules] = useState([]);
  const [contracts, setContracts] = useState([]);
  const [statutory, setStatutory] = useState([]);
  const [periods, setPeriods] = useState([]);
  const [runs, setRuns] = useState([]);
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
        const [cmp, st, rl, stat, rn] = await Promise.all([
          api.listSalaryComponents().catch(() => []),
          api.listSalaryStructures().catch(() => []),
          api.listSalaryRules().catch(() => []),
          api.listStatutoryConfigs().catch(() => []),
          api.listPayrollRuns().catch(() => []),
        ]);
        setComponents(cmp);
        setStructures(st);
        setRules(rl);
        setStatutory(stat);
        setRuns(rn);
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

  return (
    <div className="space-y-4">
      {/* Sub-Menu Navigation */}
      <div className="bg-white border-b border-[#D3DDE8] px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {visibleTabs.map((m) => (
            <button
              key={m.id}
              onClick={() => setSubMenu(m.id)}
              className={`px-3 py-1.5 rounded text-xs sm:text-sm font-semibold transition cursor-pointer ${
                activeTab === m.id ? 'bg-[#E3ECF5] text-[#1B3A57]' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
        <button onClick={reloadAll} className="o_btn_secondary px-3 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      <div className="w-full px-4 sm:px-6">
        {activeTab === 'dashboard' && (
          <PayrollDashboardTab periods={periods} departments={data?.departments || []} />
        )}

        {activeTab === 'components' && (
          <SalaryComponentsTab components={components} reloadAll={reloadAll} notify={notify} canEdit={canEdit} />
        )}

        {activeTab === 'structures' && (
          <SalaryStructuresTab
            structures={structures} components={components} rules={rules}
            reloadAll={reloadAll} notify={notify} canEdit={canEdit}
          />
        )}

        {activeTab === 'rules' && (
          <SalaryRulesTab
            rules={rules} components={components} structures={structures}
            reloadAll={reloadAll} notify={notify} canConfigure={canConfigure}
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
            periods={periods} runs={runs} departments={data?.departments || []}
            employees={data?.employees || []} reloadAll={reloadAll} notify={notify}
            canCreate={canEdit} canApprove={canApprove}
          />
        )}

        {(activeTab === 'payslips' || activeTab === 'register') && (
          <PayslipsAndRegisterTab
            payslips={payslips}
            mode={activeTab === 'register' ? 'register' : 'payslips'}
            notify={notify}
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
          <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 border-b text-xs uppercase text-gray-600">
                <tr>
                  <th className="p-4">Employee</th>
                  <th className="p-4">Work Entry</th>
                  <th className="p-4">Type</th>
                  <th className="p-4">Duration</th>
                  <th className="p-4">State</th>
                  <th className="p-4">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(data?.work_entries || []).map((w) => (
                  <tr key={w.id}>
                    <td className="p-4 font-bold">{w.employee_name}</td>
                    <td className="p-4">{w.name}</td>
                    <td className="p-4 font-mono text-xs text-[#2C5A82] font-bold">{w.work_entry_type}</td>
                    <td className="p-4">{w.duration_hours} hrs</td>
                    <td className="p-4 uppercase text-xs font-bold">{w.state}</td>
                    <td className="p-4">
                      {w.state !== 'validated' && (
                        <button
                          onClick={async () => { await api.updateWorkEntryState(w.id, 'validated'); notify('Work entry validated for payslip'); reloadAll(); }}
                          className="o_btn_primary px-3 py-1 text-xs flex items-center gap-1 cursor-pointer"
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
      </div>
    </div>
  );
}
