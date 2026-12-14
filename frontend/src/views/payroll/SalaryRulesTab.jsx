import React, { useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Edit2,
  Eye,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Upload,
} from 'lucide-react';
import { api } from '../../api';
import SalaryRuleFormModal from './SalaryRuleFormModal';
import SalaryRulesConfigModal from './SalaryRulesConfigModal';

const AMOUNT_TYPE_LABELS = {
  fix: 'Fixed Amount',
  percentage: 'Percentage (%)',
  input: 'Other Input',
  code: 'Python Code',
  legacy: 'Classic / Statutory',
};

const COND_LABELS = {
  none: 'Always True',
  range: 'Range',
  salary_input: 'Salary Input',
  input: 'Other Input',
  domain: 'Domain',
  python: 'Python Expression',
};

export default function SalaryRulesTab({
  rules = [],
  components = [],
  structures = [],
  ruleCategories = [],
  ruleParameters = [],
  inputTypes = [],
  employees = [],
  periods = [],
  loading = false,
  reloadAll,
  notify,
  canConfigure,
  isHrUser,
}) {
  const [search, setSearch] = useState('');
  const [structFilter, setStructFilter] = useState('ALL');
  const [catFilter, setCatFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('active');
  const [countryFilter, setCountryFilter] = useState('ALL');
  const [sortKey, setSortKey] = useState('seq');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [selectedIds, setSelectedIds] = useState([]);
  const [modalState, setModalState] = useState({ open: false, rule: null, readOnly: false });
  const [configModalOpen, setConfigModalOpen] = useState(false);
  const importInputRef = useRef(null);

  const filteredRules = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = rules.filter((r) => {
      if (structFilter !== 'ALL') {
        const sid = Number(structFilter);
        const ids = r.structure_ids || (r.structure_id ? [r.structure_id] : []);
        if (!ids.includes(sid)) return false;
      }
      if (catFilter !== 'ALL' && String(r.category_id || '') !== String(catFilter)) return false;
      if (typeFilter !== 'ALL' && (r.amount_select || 'legacy') !== typeFilter) return false;
      if (statusFilter === 'active' && !r.is_active) return false;
      if (statusFilter === 'archived' && r.is_active) return false;
      if (countryFilter !== 'ALL' && (r.country_code || 'IN') !== countryFilter) return false;
      if (q) {
        const hay = `${r.name} ${r.code} ${r.category_name || ''} ${(r.structure_names || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    if (sortKey === 'name') sorted.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    else if (sortKey === 'code') sorted.sort((a, b) => (a.code || '').localeCompare(b.code || ''));
    else sorted.sort((a, b) => Number(a.sequence || 10) - Number(b.sequence || 10) || Number(a.id) - Number(b.id));
    return sorted;
  }, [rules, structFilter, catFilter, typeFilter, statusFilter, countryFilter, search, sortKey]);

  const totalPages = Math.max(1, Math.ceil(filteredRules.length / pageSize));
  const pagedRules = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredRules.slice(start, start + pageSize);
  }, [filteredRules, page]);

  const handleExport = async () => {
    try {
      const exported = await api.exportSalaryRules();
      const blob = new Blob([JSON.stringify(exported, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'nexushrms_salary_rules.json';
      a.click();
      URL.revokeObjectURL(url);
      notify?.('Exported salary rules JSON');
    } catch (err) {
      notify?.(err.message || 'Export failed');
    }
  };

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed) ? parsed : parsed.rules || [];
      const res = await api.importSalaryRules({ company_id: 1, rules: list });
      notify?.(`Imported ${res.imported} salary rule(s)`);
      reloadAll?.();
    } catch (err) {
      notify?.(err.message || 'Invalid import JSON file');
    }
  };

  const handleBulkArchive = async () => {
    if (selectedIds.length === 0) {
      notify?.('Select one or more salary rules first');
      return;
    }
    try {
      await Promise.all(selectedIds.map((id) => api.archiveSalaryRule(id, false)));
      setSelectedIds([]);
      notify?.(`Archived ${selectedIds.length} rule(s)`);
      reloadAll?.();
    } catch (err) {
      notify?.(err.message || 'Archive failed');
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Header & Actions */}
      <div className="bg-white border border-[var(--border)] rounded-xl p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">Salary Rules</h2>
          <p className="text-xs text-slate-500">
            Configure calculation rules used to generate employee payslips ({filteredRules.length} of {rules.length} rules).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canConfigure && (
            <>
              <button
                onClick={() => setModalState({ open: true, rule: null, readOnly: false })}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#D4147A] hover:bg-[#B51067] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Create
              </button>
              <button
                onClick={() => importInputRef.current?.click()}
                className="o_btn_secondary px-3 py-2 text-xs cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" /> Import
              </button>
              <input
                ref={importInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleImportFile}
                className="hidden"
              />
            </>
          )}
          <button onClick={handleExport} className="o_btn_secondary px-3 py-2 text-xs cursor-pointer">
            <Download className="w-3.5 h-3.5" /> Export
          </button>
          {canConfigure && (
            <button
              onClick={handleBulkArchive}
              className="o_btn_secondary px-3 py-2 text-xs cursor-pointer"
              title="Archive selected rules"
            >
              <Archive className="w-3.5 h-3.5" /> Archive {selectedIds.length > 0 ? `(${selectedIds.length})` : ''}
            </button>
          )}
          {/* STRICTLY HR-ONLY CONFIGURATION SETTINGS */}
          {isHrUser && (
            <button
              onClick={() => setConfigModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg-soft)] hover:bg-[var(--bg-soft)] text-[var(--brand-magenta)] text-xs font-semibold cursor-pointer"
              title="HR-Only Salary Rules Configuration Settings"
            >
              <Settings className="w-3.5 h-3.5" /> Configuration Settings
            </button>
          )}
          <button
            onClick={() => reloadAll?.()}
            className="o_btn_secondary p-2 text-xs cursor-pointer"
            title="Refresh salary rules"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-[var(--brand-magenta)]' : ''}`} />
          </button>
        </div>
      </div>

      {/* Filters & Search Bar */}
      <div className="bg-white border border-[var(--border)] rounded-xl p-3.5 shadow-xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div className="lg:col-span-2 relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Search rule name, code, structure..."
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[var(--brand-magenta)]"
            />
          </div>
          <select
            value={structFilter}
            onChange={(e) => { setStructFilter(e.target.value); setPage(1); }}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
          >
            <option value="ALL">All Salary Structures</option>
            {structures.map((s) => <option key={s.id} value={String(s.id)}>{s.name}</option>)}
          </select>
          <select
            value={catFilter}
            onChange={(e) => { setCatFilter(e.target.value); setPage(1); }}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
          >
            <option value="ALL">All Rule Categories</option>
            {ruleCategories.map((c) => <option key={c.id} value={String(c.id)}>{c.name} ({c.code})</option>)}
          </select>
          <select
            value={typeFilter}
            onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
          >
            <option value="ALL">All Amount Types</option>
            {Object.entries(AMOUNT_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <div className="flex gap-2">
            <select
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
              className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
            >
              <option value="active">Active</option>
              <option value="archived">Archived</option>
              <option value="all">All</option>
            </select>
            <select
              value={countryFilter}
              onChange={(e) => { setCountryFilter(e.target.value); setPage(1); }}
              className="w-20 px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
            >
              <option value="ALL">Country</option>
              <option value="IN">IN</option>
              <option value="OM">OM</option>
              <option value="SA">SA</option>
              <option value="AE">AE</option>
            </select>
          </div>
        </div>
      </div>

      {/* 9-Column Salary Rules Table */}
      <div className="bg-white border border-[var(--border)] rounded-xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] tracking-wider">
              <tr>
                <th className="pl-4 pr-2 py-2.5 w-8">
                  <input
                    type="checkbox"
                    checked={pagedRules.length > 0 && pagedRules.every((r) => selectedIds.includes(r.id))}
                    onChange={(e) => setSelectedIds(e.target.checked ? pagedRules.map((r) => r.id) : [])}
                  />
                </th>
                <th className="px-2.5 py-2.5 cursor-pointer whitespace-nowrap" onClick={() => setSortKey(sortKey === 'name' ? 'seq' : 'name')}>
                  <span className="inline-flex items-center gap-1">Rule Name <ArrowUpDown className="w-3 h-3" /></span>
                </th>
                <th className="px-2.5 py-2.5 cursor-pointer whitespace-nowrap" onClick={() => setSortKey('code')}>
                  Rule Code
                </th>
                <th className="px-2.5 py-2.5 whitespace-nowrap">Category</th>
                <th className="px-2.5 py-2.5 whitespace-nowrap">Salary Structure</th>
                <th className="px-2.5 py-2.5 cursor-pointer text-center whitespace-nowrap" onClick={() => setSortKey('seq')}>
                  Sequence
                </th>
                <th className="px-2.5 py-2.5 whitespace-nowrap">Condition</th>
                <th className="px-2.5 py-2.5 whitespace-nowrap">Amount Type</th>
                <th className="px-2.5 py-2.5 whitespace-nowrap">Active</th>
                <th className="pl-2.5 pr-4 py-2.5 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pagedRules.map((r) => {
                const structLabel = (r.structure_names && r.structure_names.length > 0)
                  ? r.structure_names.join(', ')
                  : 'All Assigned';
                return (
                  <tr
                    key={r.id}
                    onClick={() => setModalState({ open: true, rule: r, readOnly: !canConfigure })}
                    className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                  >
                    <td className="pl-4 pr-2 py-2.5" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(r.id)}
                        onChange={(e) =>
                          setSelectedIds((prev) =>
                            e.target.checked ? [...prev, r.id] : prev.filter((x) => x !== r.id)
                          )
                        }
                      />
                    </td>
                    <td className="px-2.5 py-2.5 font-semibold text-slate-900">
                      <div>{r.name}</div>
                      {r.payslip_description && <div className="text-[10px] text-slate-400 font-normal">{r.payslip_description}</div>}
                    </td>
                    <td className="px-2.5 py-2.5 font-mono font-bold text-[var(--brand-magenta)] whitespace-nowrap">{r.code}</td>
                    <td className="px-2.5 py-2.5 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-semibold">
                        {r.category_name || r.category_code || r.category}
                      </span>
                    </td>
                    <td className="px-2.5 py-2.5 text-slate-600 max-w-[180px] truncate" title={structLabel}>
                      {structLabel}
                    </td>
                    <td className="px-2.5 py-2.5 text-center font-mono font-semibold text-slate-800">{r.sequence}</td>
                    <td className="px-2.5 py-2.5 whitespace-nowrap text-slate-600">
                      {COND_LABELS[r.condition_select || 'none'] || r.condition_select}
                    </td>
                    <td className="px-2.5 py-2.5 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded bg-[var(--bg-soft)] text-[var(--brand-magenta)] text-[10px] font-semibold">
                        {AMOUNT_TYPE_LABELS[r.amount_select || 'legacy'] || r.calc_method}
                      </span>
                    </td>
                    <td className="px-2.5 py-2.5 whitespace-nowrap">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${r.is_active ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200'}`}>
                        {r.is_active ? 'Active' : 'Archived'}
                      </span>
                    </td>
                    <td className="pl-2.5 pr-4 py-2.5 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => setModalState({ open: true, rule: r, readOnly: true })}
                          className="p-1 border border-slate-200 rounded hover:bg-slate-100 text-slate-600 cursor-pointer"
                          title="View Rule"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {canConfigure && (
                          <>
                            <button
                              onClick={() => setModalState({ open: true, rule: r, readOnly: false })}
                              className="p-1 border border-slate-200 rounded hover:bg-slate-100 text-[var(--brand-magenta)] cursor-pointer"
                              title="Edit Rule"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={async () => {
                                await api.duplicateSalaryRule(r.id);
                                notify?.(`Duplicated rule ${r.code}`);
                                reloadAll?.();
                              }}
                              className="p-1 border border-slate-200 rounded hover:bg-slate-100 text-slate-600 cursor-pointer"
                              title="Duplicate Rule"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={async () => {
                                await api.archiveSalaryRule(r.id, !r.is_active);
                                notify?.(r.is_active ? `Archived ${r.code}` : `Activated ${r.code}`);
                                reloadAll?.();
                              }}
                              className="p-1 border border-slate-200 rounded hover:bg-slate-100 text-slate-600 cursor-pointer"
                              title={r.is_active ? 'Archive Rule' : 'Restore Rule'}
                            >
                              <Archive className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {pagedRules.length === 0 && (
                <tr>
                  <td colSpan={10} className="p-8 text-center text-slate-500">
                    No salary rules match the selected filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="px-4 py-2.5 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <span>Page {page} of {totalPages}</span>
            <div className="flex gap-1.5">
              <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1} className="o_btn_secondary px-2.5 py-1 text-xs disabled:opacity-40 cursor-pointer">
                <ChevronLeft className="w-3.5 h-3.5" /> Prev
              </button>
              <button onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page >= totalPages} className="o_btn_secondary px-2.5 py-1 text-xs disabled:opacity-40 cursor-pointer">
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Odoo 4-Tab Salary Rule Create / Edit / Preview Modal */}
      <SalaryRuleFormModal
        open={modalState.open}
        onClose={() => setModalState({ open: false, rule: null, readOnly: false })}
        initialRule={modalState.rule}
        readOnly={modalState.readOnly}
        rules={rules}
        components={components}
        structures={structures}
        ruleCategories={ruleCategories}
        inputTypes={inputTypes}
        employees={employees}
        periods={periods}
        reloadAll={reloadAll}
        notify={notify}
      />

      {/* HR-Only Configuration Settings Modal */}
      {isHrUser && (
        <SalaryRulesConfigModal
          open={configModalOpen}
          onClose={() => setConfigModalOpen(false)}
          ruleCategories={ruleCategories}
          ruleParameters={ruleParameters}
          inputTypes={inputTypes}
          employees={employees}
          periods={periods}
          reloadAll={reloadAll}
          notify={notify}
        />
      )}
    </div>
  );
}
