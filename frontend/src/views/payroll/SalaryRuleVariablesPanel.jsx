import React, { useMemo, useState } from 'react';
import {
  Calendar, ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown,
  Clock, EyeOff, FileText, GitCommitHorizontal, Info, Layers,
  PlusCircle, Search, SlidersHorizontal, Sparkles, User, X,
} from 'lucide-react';

const CATEGORY_ICONS = {
  employee: User,
  contract: FileText,
  payslip: Calendar,
  categories: Layers,
  rules: GitCommitHorizontal,
  worked_days: Clock,
  inputs: PlusCircle,
  parameters: SlidersHorizontal,
};

const TYPE_BADGE_STYLES = {
  currency: 'bg-[var(--bg-soft)] text-[var(--brand-magenta)] border-[var(--border)]',
  number: 'bg-[var(--bg-soft)] text-[var(--brand-magenta)] border-[var(--border)]',
  integer: 'bg-[var(--bg-soft)] text-[var(--brand-magenta)] border-[var(--border)]',
  boolean: 'bg-amber-50 text-amber-700 border-amber-200',
  string: 'bg-slate-100 text-slate-700 border-slate-200',
  date: 'bg-teal-50 text-teal-700 border-teal-200',
};

const TARGET_FIELD_LABELS = {
  condition_range: 'Range Expression',
  condition_python: 'Condition Python',
  amount_percentage_base: 'Percentage Base',
  quantity_expr: 'Quantity Expression',
  amount_python_compute: 'Python Code Editor',
  formula_expr: 'Formula Expression',
};

export default function SalaryRuleVariablesPanel({
  categories = [],
  meta = {},
  loading = false,
  error = '',
  search = '',
  onSearchChange,
  employees = [],
  selectedEmployeeId = '',
  onEmployeeChange,
  activeField = '',
  readOnly = false,
  onInsertVariable,
}) {
  const [expanded, setExpanded] = useState({
    employee: false,
    contract: true,
    payslip: false,
    categories: true,
    rules: true,
    worked_days: false,
    inputs: false,
    parameters: false,
  });
  const [openTooltipCode, setOpenTooltipCode] = useState(null);

  const hasSearch = Boolean((search || '').trim());

  const totalCount = useMemo(
    () => categories.reduce((sum, cat) => sum + (cat.variables?.length || 0), 0),
    [categories],
  );

  const allExpanded = useMemo(
    () => categories.length > 0 && categories.every((cat) => expanded[cat.key]),
    [categories, expanded],
  );

  const toggleAll = () => {
    const nextState = !allExpanded;
    const mapped = {};
    categories.forEach((cat) => {
      mapped[cat.key] = nextState;
    });
    setExpanded((prev) => ({ ...prev, ...mapped }));
  };

  const toggleCategory = (key) => {
    setExpanded((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const targetLabel = TARGET_FIELD_LABELS[activeField] || 'Click an expression field or pick a variable';

  return (
    <div className="bg-slate-50/70 border border-slate-200 rounded-xl p-4 flex flex-col max-h-[620px]">
      {/* Header */}
      <div className="flex items-start justify-between gap-2 mb-2">
        <div>
          <div className="flex items-center gap-1.5">
            <Sparkles size={15} className="text-[var(--brand-magenta)] shrink-0" />
            <h4 className="text-sm font-semibold text-slate-900">Available Payroll Variables</h4>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--bg-soft)] text-[var(--brand-magenta)] border border-[var(--border)]">
              {totalCount}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Runtime Odoo variables from active employee, contract &amp; earlier sequence rules.
          </p>
        </div>
        <button
          type="button"
          onClick={toggleAll}
          title={allExpanded ? 'Collapse all categories' : 'Expand all categories'}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-medium text-slate-600 hover:bg-slate-100 shrink-0"
        >
          {allExpanded ? <ChevronsDownUp size={12} /> : <ChevronsUpDown size={12} />}
          {allExpanded ? 'Collapse' : 'Expand'}
        </button>
      </div>

      {/* Live Context Employee Selector + Active Editor Target */}
      <div className="bg-white border border-slate-200 rounded-lg p-2.5 mb-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 shrink-0">
            Context Employee
          </label>
          {employees.length > 0 ? (
            <select
              aria-label="Variable Context Employee"
              className="flex-1 min-w-0 px-2 py-1 border border-slate-200 rounded-md text-xs text-slate-800 bg-slate-50 focus:bg-white focus:border-[var(--brand-magenta)] outline-none"
              value={selectedEmployeeId || meta.employee_id || ''}
              onChange={(e) => onEmployeeChange?.(e.target.value)}
            >
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name} ({emp.employee_code})
                </option>
              ))}
            </select>
          ) : (
            <span className="text-xs font-medium text-slate-700 truncate">
              {meta.employee_name || 'Active Sample'}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] pt-1 border-t border-slate-100">
          <div className="flex items-center gap-1.5 text-slate-600 truncate">
            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-medium text-[10px]">
              Seq &lt; {meta.sequence ?? '—'}
            </span>
            <span className="truncate text-[10px] text-slate-500" title={meta.structure_name}>
              {meta.structure_name || 'Active Structure'}
            </span>
          </div>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${
              readOnly
                ? 'bg-slate-100 text-slate-600 border-slate-200'
                : TARGET_FIELD_LABELS[activeField]
                  ? 'bg-[var(--bg-soft)] text-[var(--brand-magenta)] border-[var(--border)]'
                  : 'bg-slate-50 text-slate-500 border-slate-200'
            }`}
          >
            {readOnly ? 'Read-only inspect mode' : `Insert into: ${targetLabel}`}
          </span>
        </div>
      </div>

      {/* Search */}
      <div className="relative mb-2.5">
        <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          aria-label="Search payroll variables"
          value={search}
          onChange={(e) => onSearchChange?.(e.target.value)}
          placeholder="Search variables (e.g. BASIC, wage, WORK100, PF)..."
          className="w-full pl-8 pr-7 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 placeholder:text-slate-400 focus:border-[var(--brand-magenta)] outline-none"
        />
        {search && (
          <button
            type="button"
            onClick={() => onSearchChange?.('')}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            title="Clear search"
          >
            <X size={13} />
          </button>
        )}
      </div>

      {/* Variable Categories List */}
      <div className="flex-1 overflow-y-auto space-y-2 pr-1">
        {loading && categories.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">
            Loading live employee &amp; structure context...
          </div>
        ) : error ? (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        ) : totalCount === 0 && !hasSearch ? (
          <div className="py-8 text-center text-xs text-slate-500">
            No payroll variables available for this configuration.
          </div>
        ) : (
          categories.map((cat) => {
            const vars = cat.variables || [];
            if (hasSearch && vars.length === 0) return null;

            const Icon = CATEGORY_ICONS[cat.key] || Sparkles;
            const isOpen = hasSearch || Boolean(expanded[cat.key]);

            return (
              <div key={cat.key} className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleCategory(cat.key)}
                  className="w-full px-3 py-2 flex items-center justify-between text-left hover:bg-slate-50 transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {isOpen ? (
                      <ChevronDown size={14} className="text-slate-400 shrink-0" />
                    ) : (
                      <ChevronRight size={14} className="text-slate-400 shrink-0" />
                    )}
                    <Icon size={14} className="text-[var(--brand-magenta)] shrink-0" />
                    <span className="text-xs font-semibold text-slate-800 truncate">{cat.label}</span>
                  </div>
                  <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-semibold shrink-0">
                    {vars.length}
                  </span>
                </button>

                {isOpen && (
                  <div className="border-t border-slate-100 p-2 space-y-1.5 bg-slate-50/40">
                    {cat.key === 'rules' && (meta.hidden_later_rules_count || 0) > 0 && (
                      <div
                        className="flex items-start gap-1.5 px-2.5 py-1.5 rounded-md bg-amber-50/80 border border-amber-200 text-[10px] text-amber-800"
                        title={(meta.hidden_later_rules || []).map((r) => `${r.code} (seq ${r.sequence})`).join(', ')}
                      >
                        <EyeOff size={12} className="text-amber-600 shrink-0 mt-0.5" />
                        <span>
                          <strong>{meta.hidden_later_rules_count}</strong> later/same-sequence rule(s) hidden
                          {' '}(seq &ge; {meta.sequence ?? 0}). Only previously computed rules are selectable.
                        </span>
                      </div>
                    )}

                    {vars.length === 0 ? (
                      <div className="px-2.5 py-2 text-[11px] text-slate-500">
                        {cat.key === 'rules'
                          ? `No active rules execute before sequence ${meta.sequence ?? 0} in this structure.`
                          : 'No entries configured in this category yet.'}
                      </div>
                    ) : (
                      vars.map((v) => {
                        const dtypeStyle = TYPE_BADGE_STYLES[v.data_type] || TYPE_BADGE_STYLES.string;
                        const tooltipOpen = openTooltipCode === v.code;

                        return (
                          <div
                            key={v.code}
                            className={`group bg-white border border-slate-200 rounded-lg transition-colors ${
                              readOnly ? '' : 'hover:border-[var(--brand-magenta)]'
                            }`}
                          >
                            <div className="flex items-start gap-1.5 p-2">
                              <button
                                type="button"
                                disabled={readOnly}
                                onClick={() => !readOnly && onInsertVariable?.(v.code)}
                                className={`flex-1 text-left min-w-0 ${readOnly ? 'cursor-default' : 'cursor-pointer'}`}
                              >
                                <div className="flex items-center justify-between gap-1.5 flex-wrap">
                                  <span className="text-xs font-medium text-slate-900 truncate">
                                    {v.name}
                                  </span>
                                  <span
                                    className={`px-1.5 py-0.5 rounded border text-[10px] font-medium uppercase tracking-tight ${dtypeStyle}`}
                                  >
                                    {v.data_type}
                                  </span>
                                </div>

                                <div className="mt-1 flex items-center justify-between gap-1.5 flex-wrap">
                                  <code className="text-[11px] font-mono font-semibold text-[var(--brand-magenta)] bg-[var(--bg-soft)] px-1.5 py-0.5 rounded">
                                    {v.code}
                                  </code>
                                  {v.example_value !== undefined && v.example_value !== '' && (
                                    <span className="text-[10px] font-mono font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded truncate max-w-[140px]">
                                      {v.example_value}
                                    </span>
                                  )}
                                </div>

                                <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                                  {v.description}
                                </p>
                              </button>

                              {v.doc_tooltip && (
                                <button
                                  type="button"
                                  aria-label={`Documentation for ${v.code}`}
                                  title={v.doc_tooltip}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setOpenTooltipCode(tooltipOpen ? null : v.code);
                                  }}
                                  className={`p-1 rounded hover:bg-[var(--bg-soft)] shrink-0 ${
                                    tooltipOpen ? 'text-[var(--brand-magenta)] bg-[var(--bg-soft)]' : 'text-slate-400 hover:text-[var(--brand-magenta)]'
                                  }`}
                                >
                                  <Info size={13} />
                                </button>
                              )}
                            </div>

                            {tooltipOpen && v.doc_tooltip && (
                              <div className="mx-2 mb-2 px-2.5 py-1.5 rounded bg-slate-900 text-slate-100 text-[11px] leading-relaxed">
                                <span className="font-semibold text-[#F9A8D4]">Docs: </span>
                                {v.doc_tooltip}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}

        {hasSearch && totalCount === 0 && !loading && (
          <div className="py-8 text-center text-xs text-slate-500 bg-white border border-slate-200 rounded-lg">
            No variables matching &ldquo;{search}&rdquo;.
          </div>
        )}
      </div>
    </div>
  );
}
