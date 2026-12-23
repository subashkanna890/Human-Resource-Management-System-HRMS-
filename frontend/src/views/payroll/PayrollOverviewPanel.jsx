import React, { useMemo, useState } from 'react';
import {
  ArrowRight, ArrowUpRight, Calendar, CheckCircle2, ChevronLeft, ChevronRight,
  Download, FileText, Filter, Search, X,
} from 'lucide-react';
import { api } from '../../api';

const AVATAR_TONES = [
  { bg: '#FCE7F3', text: '#B31560' },
  { bg: '#EDE9FE', text: '#6D28D9' },
  { bg: '#DCFCE7', text: '#15803D' },
  { bg: '#E0F2FE', text: '#0369A1' },
  { bg: '#FEF3C7', text: '#B45309' },
  { bg: '#FFE4E6', text: '#BE123C' },
];

function formatMoney(amount, currency = 'INR') {
  const num = Number(amount || 0);
  const precision = currency === 'OMR' ? 3 : 0;
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: precision,
      maximumFractionDigits: precision,
    }).format(num);
  } catch {
    return `${currency} ${num.toLocaleString()}`;
  }
}

function getMonthLabel(ym) {
  const [y, m] = String(ym || '').split('-').map(Number);
  if (!y || !m) return ym;
  return new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
}

function getScheduledPayday(ym) {
  const [y, m] = String(ym || '').split('-').map(Number);
  if (!y || !m) return '—';
  const last = new Date(y, m, 0);
  return last.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function shiftMonth(ym, delta) {
  const [y, m] = String(ym || '').split('-').map(Number);
  if (!y || !m) return ym;
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function getInitials(name = '') {
  return String(name || 'U')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}

export default function PayrollOverviewPanel({
  data,
  payslips = [],
  periods = [],
  runs = [],
  contracts = [],
  onNavigateTab,
  notify,
}) {
  const defaultMonth = periods?.[0]?.code || new Date().toISOString().slice(0, 7);
  const [selectedMonth, setSelectedMonth] = useState(defaultMonth);
  const [statusFilter, setStatusFilter] = useState('ALL'); // ALL | draft | approved | paid | blocked
  const [search, setSearch] = useState('');
  const [selectedCurrency, setSelectedCurrency] = useState('');
  const [drawerRow, setDrawerRow] = useState(null);

  const employees = useMemo(
    () => (data?.employees || []).filter((e) => e.active !== false),
    [data?.employees],
  );
  const companies = data?.companies || [];
  const attendances = data?.attendances || [];
  const leaves = data?.leaves || [];
  const workEntries = data?.work_entries || [];

  // Determine available currencies (never combine different currencies!)
  const availableCurrencies = useMemo(() => {
    const set = new Set();
    companies.forEach((c) => c.currency && set.add(c.currency));
    payslips.forEach((p) => p.currency && set.add(p.currency));
    return Array.from(set);
  }, [companies, payslips]);

  const activeCurrency = selectedCurrency && availableCurrencies.includes(selectedCurrency)
    ? selectedCurrency
    : availableCurrencies[0] || 'INR';

  // Filter employees for the active currency entity when multiple currencies exist
  const companyCurrencyMap = useMemo(() => {
    const m = {};
    companies.forEach((c) => { m[c.id] = c.currency; });
    return m;
  }, [companies]);

  const scopedEmployees = useMemo(() => {
    if (availableCurrencies.length <= 1) return employees;
    return employees.filter((e) => (companyCurrencyMap[e.company_id] || 'INR') === activeCurrency);
  }, [employees, availableCurrencies.length, companyCurrencyMap, activeCurrency]);

  // Match payslips for selected month (fallback to latest payslip per employee if period label differs)
  const payslipsByEmp = useMemo(() => {
    const m = {};
    const monthMatches = payslips.filter((p) => {
      const code = String(p.period_code || p.period_label || '');
      return code.startsWith(selectedMonth) || code.includes(selectedMonth);
    });
    const list = monthMatches.length > 0 ? monthMatches : payslips;
    list.forEach((p) => {
      if (p.currency && p.currency !== activeCurrency && availableCurrencies.length > 1) return;
      if (!m[p.employee_id]) m[p.employee_id] = p;
    });
    return m;
  }, [payslips, selectedMonth, activeCurrency, availableCurrencies.length]);

  const contractByEmp = useMemo(() => {
    const m = {};
    contracts.forEach((c) => {
      if (c.employee_id && !m[c.employee_id]) m[c.employee_id] = c;
    });
    return m;
  }, [contracts]);

  // Build live employee payroll rows + actionable Needs Attention items
  const rows = useMemo(() => {
    return scopedEmployees.map((emp, idx) => {
      const slip = payslipsByEmp[emp.id] || null;
      const contract = contractByEmp[emp.id] || null;
      const empAtts = attendances.filter((a) => a.employee_id === emp.id);
      const staleOpen = empAtts.find((a) => {
        if (a.check_out) return false;
        const start = new Date(String(a.check_in).replace(' ', 'T')).getTime();
        return !Number.isNaN(start) && (Date.now() - start) > 16 * 3600 * 1000;
      });
      const conflictEntry = workEntries.find((w) => w.employee_id === emp.id && w.state === 'conflict');
      const pendingLeave = leaves.find((l) => l.employee_id === emp.id && l.state === 'confirm');

      let issue = '';
      let workStatus = 'Validated';
      let issueTargetTab = 'work_entries';

      if (conflictEntry) {
        issue = 'Work entry conflict';
        workStatus = issue;
        issueTargetTab = 'work_entries';
      } else if (staleOpen) {
        issue = 'Missing check-out';
        workStatus = issue;
        issueTargetTab = 'work_entries';
      } else if (pendingLeave) {
        issue = 'Unapproved leave';
        workStatus = issue;
        issueTargetTab = 'work_entries';
      } else if (!contract && !slip) {
        issue = 'Missing salary contract';
        workStatus = 'Pending setup';
        issueTargetTab = 'settings';
      } else if (!emp.bank_iban && !contract?.bank_iban) {
        issue = 'Missing bank details';
        workStatus = 'Validated';
        issueTargetTab = 'settings';
      }

      const gross = slip ? Number(slip.gross_earnings ?? slip.gross_salary ?? (Number(slip.basic_wage || 0) + Number(slip.allowances || 0) + Number(slip.overtime_pay || 0))) : 0;
      const deductions = slip ? Number(slip.total_deductions ?? (Number(slip.employee_statutory || 0) + Number(slip.tax_tds || 0) + Number(slip.unpaid_deduction || 0) + Number(slip.loan_recovery || 0))) : 0;
      const net = slip ? Number(slip.net_payable ?? slip.net_salary ?? Math.max(0, gross - deductions)) : 0;
      const employerContrib = slip ? Number(slip.employer_contributions ?? slip.employer_statutory ?? 0) : 0;

      const blocked = Boolean(conflictEntry || staleOpen || (!contract && !slip));
      const rawStatus = slip ? String(slip.status || slip.state || 'draft').toLowerCase() : blocked ? 'blocked' : 'pending';
      const displayStatus = blocked && !slip ? 'Blocked' : rawStatus === 'paid' ? 'Paid' : rawStatus === 'approved' || rawStatus === 'locked' || rawStatus === 'done' ? 'Approved' : 'Draft';

      return {
        emp,
        slip,
        contract,
        idx,
        workStatus,
        issue,
        issueTargetTab,
        gross,
        deductions,
        net,
        employerContrib,
        status: displayStatus,
        blocked,
        tone: AVATAR_TONES[idx % AVATAR_TONES.length],
      };
    });
  }, [scopedEmployees, payslipsByEmp, contractByEmp, attendances, workEntries, leaves]);

  const attentionItems = rows.filter((r) => r.issue);
  const calculatedCount = rows.filter((r) => r.slip).length;
  const totalCount = rows.length;
  const progressPct = totalCount > 0 ? Math.round((calculatedCount / totalCount) * 100) : 0;
  const totalGross = rows.reduce((s, r) => s + r.gross, 0);
  const totalDeductions = rows.reduce((s, r) => s + r.deductions, 0);
  const totalNet = rows.reduce((s, r) => s + r.net, 0);

  const visibleRows = rows.filter((r) => {
    if (statusFilter !== 'ALL' && r.status.toLowerCase() !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return String(r.emp.name || '').toLowerCase().includes(q) || String(r.emp.employee_code || '').toLowerCase().includes(q);
    }
    return true;
  });

  const handleExportCsv = () => {
    const header = ['Employee', 'Code', 'Work Entries', 'Currency', 'Gross Pay', 'Deductions', 'Net Pay', 'Status'];
    const lines = visibleRows.map((r) => [
      `"${r.emp.name}"`,
      r.emp.employee_code,
      `"${r.workStatus}"`,
      activeCurrency,
      r.gross.toFixed(2),
      r.deductions.toFixed(2),
      r.net.toFixed(2),
      r.status,
    ].join(','));
    const blob = new Blob([[header.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `payroll-overview-${selectedMonth}-${activeCurrency}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify?.('Payroll CSV exported');
  };

  const monthOptions = useMemo(() => {
    const set = new Set([selectedMonth, shiftMonth(selectedMonth, -1), shiftMonth(selectedMonth, 1)]);
    periods.forEach((p) => p.code && set.add(String(p.code).slice(0, 7)));
    return Array.from(set).sort().reverse();
  }, [selectedMonth, periods]);

  return (
    <div className="max-w-[1280px] mx-auto space-y-5">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="text-[24px] font-extrabold tracking-[-0.02em] text-[var(--text-primary)]">
            Payroll overview
          </h2>
          {availableCurrencies.length > 1 && (
            <select
              value={activeCurrency}
              onChange={(e) => setSelectedCurrency(e.target.value)}
              aria-label="Select currency"
              className="px-2.5 py-1 rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-card)] text-[12px] font-bold text-[var(--text-primary)] cursor-pointer"
            >
              {availableCurrencies.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-[12px] overflow-hidden h-[42px]">
            <button
              type="button"
              onClick={() => setSelectedMonth((m) => shiftMonth(m, -1))}
              aria-label="Previous month"
              className="px-2.5 h-full hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="flex items-center gap-1.5 px-2 text-[13px] font-semibold text-[var(--text-primary)]">
              <Calendar className="w-4 h-4 text-[var(--text-secondary)]" />
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="bg-transparent font-semibold text-[var(--text-primary)] outline-none cursor-pointer pr-1"
              >
                {monthOptions.map((m) => (
                  <option key={m} value={m} className="bg-[var(--bg-card)] text-[var(--text-primary)]">
                    {getMonthLabel(m)}
                  </option>
                ))}
              </select>
            </span>
            <button
              type="button"
              onClick={() => setSelectedMonth((m) => shiftMonth(m, 1))}
              aria-label="Next month"
              className="px-2.5 h-full hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab?.('pay_runs')}
            className="h-[42px] px-5 rounded-[12px] bg-[#DB1577] hover:bg-[#BE1266] text-white text-[13.5px] font-bold inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            Review pay run <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* First Row: 52% Left (Draft Net Pay) / 48% Right (Needs Attention) */}
      <div className="grid grid-cols-1 lg:grid-cols-[52%_1fr] gap-5 items-stretch">
        {/* LEFT SUMMARY CARD */}
        <div
          className="relative overflow-hidden rounded-[18px] border p-6 flex flex-col justify-between gap-5 shadow-[var(--shadow-card)]"
          style={{
            background: 'var(--banner-bg)',
            borderColor: 'var(--banner-border)',
          }}
        >
          {/* Minimal decorative curved lines */}
          <svg
            aria-hidden="true"
            viewBox="0 0 180 120"
            className="absolute top-0 right-0 w-44 h-28 pointer-events-none opacity-45"
            fill="none"
          >
            {[0, 12, 24, 36].map((offset) => (
              <path
                key={offset}
                d={`M ${20 + offset} -10 C ${60 + offset} 40, ${100 + offset} 75, 200 ${95 - offset * 0.4}`}
                stroke="#DB1577"
                strokeOpacity="0.22"
                strokeWidth="1.2"
              />
            ))}
          </svg>

          <div className="relative z-10 space-y-2">
            <div className="text-[13px] font-semibold text-[var(--text-secondary)]">
              Draft net pay
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-[36px] sm:text-[42px] font-extrabold tracking-[-0.03em] leading-none text-[var(--text-primary)] tabular-nums">
                {formatMoney(totalNet, activeCurrency)}
              </span>
              <span className="px-2.5 py-1 rounded-[8px] bg-[var(--bg-secondary)] border border-[var(--border-primary)] text-[11px] font-bold text-[var(--text-secondary)] uppercase">
                {activeCurrency}
              </span>
            </div>
          </div>

          <div className="relative z-10 space-y-2">
            <div className="text-[13px] font-medium text-[var(--text-secondary)]">
              {calculatedCount} of {totalCount} employees calculated
            </div>
            <div className="w-full h-2 rounded-full bg-[#DB1577]/15 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#DB1577] transition-all duration-300"
                style={{ width: `${Math.max(progressPct, calculatedCount > 0 ? 6 : 0)}%` }}
              />
            </div>
          </div>

          <div className="relative z-10 grid grid-cols-2 gap-4 pt-4 border-t border-[var(--border-primary)]">
            <div>
              <div className="text-[12px] font-medium text-[var(--text-secondary)]">Gross pay</div>
              <div className="text-[20px] font-extrabold text-[var(--text-primary)] tabular-nums mt-0.5">
                {formatMoney(totalGross, activeCurrency)}
              </div>
            </div>
            <div className="pl-4 border-l border-[var(--border-primary)]">
              <div className="text-[12px] font-medium text-[var(--text-secondary)]">Deductions</div>
              <div className="text-[20px] font-extrabold text-[var(--text-primary)] tabular-nums mt-0.5">
                {formatMoney(totalDeductions, activeCurrency)}
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT NEEDS ATTENTION CARD */}
        <div className="rounded-[18px] bg-[var(--bg-card)] border border-[var(--border-primary)] p-6 flex flex-col justify-between gap-4 shadow-[var(--shadow-card)]">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <h3 className="text-[18px] font-bold text-[var(--text-primary)]">Needs attention</h3>
              <span
                className="px-2 py-0.5 rounded-[8px] text-[12px] font-bold"
                style={{
                  backgroundColor: attentionItems.length > 0 ? 'var(--warning-soft)' : 'var(--success-soft)',
                  color: attentionItems.length > 0 ? 'var(--warning-text)' : 'var(--success-text)',
                }}
              >
                {attentionItems.length}
              </span>
            </div>

            {attentionItems.length === 0 ? (
              <div className="flex items-center gap-3 p-4 rounded-[12px] border" style={{ backgroundColor: 'var(--success-soft)', borderColor: 'var(--success-border)' }}>
                <CheckCircle2 className="w-5 h-5 shrink-0" style={{ color: 'var(--success-text)' }} />
                <div className="text-[13px] font-semibold" style={{ color: 'var(--success-text)' }}>
                  All employees are validated and ready for payroll processing.
                </div>
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-primary)] max-h-[168px] overflow-y-auto nx-scroll pr-1">
                {attentionItems.slice(0, 4).map((item) => (
                  <div key={item.emp.id} className="py-2.5 first:pt-0 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-9 h-9 rounded-full flex items-center justify-center text-[12px] font-bold shrink-0"
                        style={{ backgroundColor: item.tone.bg, color: item.tone.text }}
                      >
                        {getInitials(item.emp.name)}
                      </div>
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-bold text-[var(--text-primary)] truncate">{item.emp.name}</div>
                        <div className="text-[12px] text-[var(--text-secondary)] truncate">{item.issue}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigateTab?.(item.issueTargetTab)}
                      className="text-[13px] font-bold text-[#DB1577] hover:underline inline-flex items-center gap-0.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Review <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-[var(--border-primary)] flex items-center justify-between gap-2 text-[13px]">
            <span className="flex items-center gap-2 text-[var(--text-secondary)]">
              <Calendar className="w-4 h-4" /> Scheduled payday
            </span>
            <span className="font-bold text-[var(--text-primary)] tabular-nums">
              {getScheduledPayday(selectedMonth)}
            </span>
          </div>
        </div>
      </div>

      {/* Employee Payroll Table */}
      <div className="rounded-[18px] bg-[var(--bg-card)] border border-[var(--border-primary)] overflow-hidden shadow-[var(--shadow-card)]">
        <div className="px-5 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-primary)]">
          <div className="flex items-center gap-2.5">
            <h3 className="text-[18px] font-bold text-[var(--text-primary)]">Employee payroll</h3>
            <span className="px-2 py-0.5 rounded-[8px] bg-[var(--bg-secondary)] text-[12px] font-bold text-[var(--text-secondary)]">
              {visibleRows.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search employee…"
                className="pl-8 pr-3 h-[36px] w-44 sm:w-52 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[13px] text-[var(--text-primary)]"
              />
            </div>

            <div className="relative inline-flex items-center">
              <Filter className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-3 pointer-events-none" />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="pl-8 pr-3 h-[36px] rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-card)] text-[13px] font-semibold text-[var(--text-primary)] cursor-pointer"
              >
                <option value="ALL">All statuses</option>
                <option value="draft">Draft</option>
                <option value="approved">Approved</option>
                <option value="paid">Paid</option>
                <option value="blocked">Blocked</option>
              </select>
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              className="h-[36px] px-3.5 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] text-[13px] font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Download
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13.5px]">
            <thead className="bg-[var(--bg-table-header)] text-[12px] font-semibold text-[var(--text-secondary)]">
              <tr>
                <th className="px-6 py-3">Employee</th>
                <th className="px-4 py-3">Work entries</th>
                <th className="px-4 py-3">Gross pay</th>
                <th className="px-4 py-3">Deductions</th>
                <th className="px-4 py-3">Net pay</th>
                <th className="px-6 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-primary)]">
              {visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-[var(--text-secondary)]">
                    No employee payroll records match the current filter.
                  </td>
                </tr>
              ) : visibleRows.map((row) => (
                <tr
                  key={row.emp.id}
                  onClick={() => setDrawerRow(row)}
                  className="hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
                >
                  <td className="px-6 py-3.5">
                    <div className="flex items-center gap-3">
                      <div
                        className="w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0"
                        style={{ backgroundColor: row.tone.bg, color: row.tone.text }}
                      >
                        {getInitials(row.emp.name)}
                      </div>
                      <span className="font-bold text-[var(--text-primary)] whitespace-nowrap">{row.emp.name}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    {row.workStatus === 'Validated' ? (
                      <span className="inline-flex items-center gap-1.5 text-[13px] font-medium" style={{ color: 'var(--success-text)' }}>
                        <CheckCircle2 className="w-4 h-4" /> Validated
                      </span>
                    ) : (
                      <span className="text-[13px] text-[var(--text-secondary)]">{row.workStatus}</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 font-semibold text-[var(--text-primary)] tabular-nums">
                    {row.slip ? formatMoney(row.gross, activeCurrency) : '—'}
                  </td>
                  <td className="px-4 py-3.5 text-[var(--text-primary)] tabular-nums">
                    {row.slip ? formatMoney(row.deductions, activeCurrency) : '—'}
                  </td>
                  <td className="px-4 py-3.5 font-bold text-[var(--text-primary)] tabular-nums">
                    {row.slip ? formatMoney(row.net, activeCurrency) : '—'}
                  </td>
                  <td className="px-6 py-3.5">
                    <span
                      className="inline-block px-2.5 py-0.5 rounded-[8px] text-[12px] font-bold border"
                      style={
                        row.status === 'Blocked'
                          ? { backgroundColor: 'var(--warning-soft)', color: 'var(--warning-text)', borderColor: 'var(--warning-border)' }
                          : row.status === 'Paid' || row.status === 'Approved'
                            ? { backgroundColor: 'var(--success-soft)', color: 'var(--success-text)', borderColor: 'var(--success-border)' }
                            : { backgroundColor: 'var(--bg-secondary)', color: 'var(--text-secondary)', borderColor: 'var(--border-primary)' }
                      }
                    >
                      {row.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Right-Side Salary Breakdown Drawer */}
      {drawerRow && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-black/40" onClick={() => setDrawerRow(null)} />
          <div className="relative z-10 w-full max-w-md h-full bg-[var(--bg-modal)] border-l border-[var(--border-primary)] shadow-[var(--shadow-overlay)] p-6 flex flex-col justify-between overflow-y-auto nx-scroll">
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3 border-b border-[var(--border-primary)] pb-4">
                <div className="flex items-center gap-3">
                  <div
                    className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-[13px]"
                    style={{ backgroundColor: drawerRow.tone.bg, color: drawerRow.tone.text }}
                  >
                    {getInitials(drawerRow.emp.name)}
                  </div>
                  <div>
                    <h4 className="font-bold text-[16px] text-[var(--text-primary)]">{drawerRow.emp.name}</h4>
                    <div className="text-[12px] text-[var(--text-secondary)]">
                      {drawerRow.emp.employee_code} · {drawerRow.emp.job_title || 'Employee'}
                    </div>
                  </div>
                </div>
                <button type="button" onClick={() => setDrawerRow(null)} className="p-1.5 rounded-[8px] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {drawerRow.slip ? (
                <div className="space-y-4 text-[13.5px]">
                  <div className="p-4 rounded-[14px] border" style={{ backgroundColor: 'var(--banner-bg)', borderColor: 'var(--banner-border)' }}>
                    <div className="text-[12px] text-[var(--text-secondary)]">Net payable ({activeCurrency})</div>
                    <div className="text-[28px] font-extrabold text-[var(--text-primary)] tabular-nums mt-0.5">
                      {formatMoney(drawerRow.net, activeCurrency)}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex justify-between">
                      <span className="text-[var(--text-secondary)]">Gross earnings</span>
                      <span className="font-bold text-[var(--text-primary)] tabular-nums">{formatMoney(drawerRow.gross, activeCurrency)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[var(--text-secondary)]">Employee deductions</span>
                      <span className="font-bold text-[var(--danger-text)] tabular-nums">-{formatMoney(drawerRow.deductions, activeCurrency)}</span>
                    </div>
                    <div className="flex justify-between pt-2 border-t border-[var(--border-primary)]">
                      <span className="text-[var(--text-secondary)]">Employer contributions (separate)</span>
                      <span className="font-semibold text-[var(--text-primary)] tabular-nums">{formatMoney(drawerRow.employerContrib, activeCurrency)}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await api.downloadPayrollFile(`/payroll/payslips/${drawerRow.slip.id}/pdf`, `payslip-${drawerRow.emp.employee_code}.pdf`);
                        notify?.('Payslip PDF downloaded');
                      } catch (err) {
                        notify?.(err.message || 'PDF unavailable');
                      }
                    }}
                    className="w-full h-[42px] rounded-[10px] bg-[#DB1577] hover:bg-[#BE1266] text-white font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <FileText className="w-4 h-4" /> Download Payslip PDF
                  </button>
                </div>
              ) : (
                <div className="p-4 rounded-[12px] bg-[var(--bg-secondary)] border border-[var(--border-primary)] text-[13px] text-[var(--text-secondary)] space-y-2">
                  <div className="font-bold text-[var(--text-primary)]">No calculated payslip for this period</div>
                  <div>{drawerRow.issue || 'Run payroll to compute salary breakdown.'}</div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setDrawerRow(null);
                onNavigateTab?.('payslips');
              }}
              className="mt-6 w-full h-[40px] rounded-[10px] border border-[var(--border-primary)] text-[13px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              Open in Payslips →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
