"""
Odoo-inspired Read-Only Payroll Evaluation Context.
Supplies safe proxies for employee, contract/version, payslip, company,
worked_days, inputs, categories, rules, result_rules, and parameters.
"""
from decimal import Decimal
from typing import Any, Dict, List, Optional
from app.services.salary_category_service import DecimalVal, FormulaValidationError


def _dec(val: Any) -> Decimal:
    if val is None or val == "":
        return Decimal("0")
    if isinstance(val, Decimal):
        return val
    try:
        return Decimal(str(val))
    except Exception:
        return Decimal("0")


class AttrDict(dict):
    """
    Immutable-style dictionary supporting dot-notation access while blocking
    all private/dunder attributes for script sandbox safety.
    """

    def __init__(self, data: Optional[Dict[str, Any]] = None, default_zero: bool = False):
        super().__init__(data or {})
        object.__setattr__(self, "_default_zero", default_zero)

    def __getattr__(self, name: str) -> Any:
        if name.startswith("_"):
            raise FormulaValidationError(f"Access to private attribute '{name}' is prohibited")
        if name in self:
            return self[name]
        if object.__getattribute__(self, "_default_zero"):
            return DecimalVal("0")
        raise FormulaValidationError(f"Unknown field '{name}' in payroll context")

    def __getitem__(self, key: Any) -> Any:
        if isinstance(key, str) and key.startswith("_"):
            raise FormulaValidationError(f"Access to private key '{key}' is prohibited")
        if dict.__contains__(self, key):
            return dict.__getitem__(self, key)
        if object.__getattribute__(self, "_default_zero"):
            return DecimalVal("0")
        raise KeyError(key)

    def safe_get(self, key: Any, default: Any = None) -> Any:
        if dict.__contains__(self, key):
            return dict.__getitem__(self, key)
        return Decimal("0") if default is None else default

    def __setattr__(self, name: str, value: Any) -> None:
        raise FormulaValidationError("Payroll context objects are read-only")


class WorkedDaysDict(AttrDict):
    """Worked-days dictionary whose missing entries return a safe zero work-entry AttrDict."""

    def _zero_entry(self) -> AttrDict:
        return AttrDict({
            "code": "",
            "name": "",
            "number_of_days": DecimalVal("0"),
            "number_of_hours": DecimalVal("0"),
            "amount": DecimalVal("0"),
            "is_paid": True,
        }, default_zero=True)

    def __getattr__(self, name: str) -> Any:
        if name.startswith("_"):
            raise AttributeError(name)
        if name in self:
            return self[name]
        return self._zero_entry()

    def __getitem__(self, key: Any) -> Any:
        if isinstance(key, str) and key in self:
            return dict.__getitem__(self, key)
        if isinstance(key, str):
            return self._zero_entry()
        return super().__getitem__(key)


def build_worked_days(
    emp: Any,
    period: Any,
    att_summary: Dict[str, Decimal],
    work_entries: Optional[List[Any]] = None,
) -> Dict[str, Any]:
    """
    Build Odoo-compatible worked_days map (`WORK100`, `PAID_LEAVE`, `UNPAID_LEAVE`,
    `HOLIDAY`, `WEEKLY_OFF`, `OVERTIME`, plus custom validated work entry types)
    along with serializable rows for `PayslipWorkedDays`.
    """
    sched = _dec(att_summary.get("scheduled_days", 22))
    present = _dec(att_summary.get("present_days", sched))
    paid_leave = _dec(att_summary.get("paid_leave_days", 0))
    unpaid_leave = _dec(att_summary.get("unpaid_leave_days", 0))
    holidays = _dec(att_summary.get("holidays_days", 0))
    weekly_off = _dec(att_summary.get("weekly_off_days", 0))
    payable = _dec(att_summary.get("payable_days", sched))
    ot_hours = _dec(att_summary.get("overtime_hours", 0))

    raw_rows = [
        {
            "work_entry_type": "Attendance / Regular Work",
            "code": "WORK100",
            "number_of_days": present,
            "number_of_hours": (present * Decimal("8")).quantize(Decimal("0.01")),
            "is_paid": True,
            "amount": Decimal("0"),
            "description": "Actual worked & regular scheduled days",
        },
        {
            "work_entry_type": "Paid Leave",
            "code": "PAID_LEAVE",
            "number_of_days": paid_leave,
            "number_of_hours": (paid_leave * Decimal("8")).quantize(Decimal("0.01")),
            "is_paid": True,
            "amount": Decimal("0"),
            "description": "Approved paid leave days",
        },
        {
            "work_entry_type": "Unpaid Leave (LOP)",
            "code": "UNPAID_LEAVE",
            "number_of_days": unpaid_leave,
            "number_of_hours": (unpaid_leave * Decimal("8")).quantize(Decimal("0.01")),
            "is_paid": False,
            "amount": Decimal("0"),
            "description": "Approved unpaid leave / LOP days",
        },
        {
            "work_entry_type": "Public Holiday",
            "code": "HOLIDAY",
            "number_of_days": holidays,
            "number_of_hours": (holidays * Decimal("8")).quantize(Decimal("0.01")),
            "is_paid": True,
            "amount": Decimal("0"),
            "description": "Company calendar public holidays",
        },
        {
            "work_entry_type": "Weekly Off",
            "code": "WEEKLY_OFF",
            "number_of_days": weekly_off,
            "number_of_hours": (weekly_off * Decimal("8")).quantize(Decimal("0.01")),
            "is_paid": True,
            "amount": Decimal("0"),
            "description": "Weekly rest days in period",
        },
        {
            "work_entry_type": "Overtime",
            "code": "OVERTIME",
            "number_of_days": (ot_hours / Decimal("8")).quantize(Decimal("0.01")) if ot_hours else Decimal("0"),
            "number_of_hours": ot_hours,
            "is_paid": True,
            "amount": Decimal("0"),
            "description": "Approved overtime hours from attendance & work entries",
        },
    ]

    p_start = getattr(period, "date_start", "2026-12-01") if period else "2026-12-01"
    p_end = getattr(period, "date_end", "2026-12-31") if period else "2026-12-31"
    by_code: Dict[str, AttrDict] = {}
    for row in raw_rows:
        by_code[row["code"]] = AttrDict(row)
    # Alias PAYABLE shortcut
    by_code["PAYABLE"] = AttrDict({
        "work_entry_type": "Total Payable Days",
        "code": "PAYABLE",
        "number_of_days": payable,
        "number_of_hours": (payable * Decimal("8")).quantize(Decimal("0.01")),
        "is_paid": True,
        "amount": Decimal("0"),
        "description": "Payable scheduled days excluding unpaid leave",
    })

    for we in (work_entries or []):
        if getattr(we, "employee_id", None) != getattr(emp, "id", None):
            continue
        if getattr(we, "state", "") != "validated":
            continue
        d_str = str(getattr(we, "date_start", "") or "")[:10]
        if d_str and (d_str < p_start or d_str > p_end):
            continue
        wcode = str(getattr(we, "work_entry_type", "CUSTOM") or "CUSTOM").upper()
        if wcode in ("OVERTIME", "WORK100", "PAID_LEAVE", "UNPAID_LEAVE", "HOLIDAY"):
            continue
        hrs = _dec(getattr(we, "duration_hours", 0))
        days = (hrs / Decimal("8")).quantize(Decimal("0.01")) if hrs else Decimal("0")
        if wcode in by_code:
            existing = dict(by_code[wcode])
            existing["number_of_hours"] += hrs
            existing["number_of_days"] += days
            by_code[wcode] = AttrDict(existing)
        else:
            item = {
                "work_entry_type": getattr(we, "name", wcode),
                "code": wcode,
                "number_of_days": days,
                "number_of_hours": hrs,
                "is_paid": True,
                "amount": Decimal("0"),
                "description": getattr(we, "name", wcode),
            }
            raw_rows.append(item)
            by_code[wcode] = AttrDict(item, default_zero=True)

    return {"context": WorkedDaysDict(by_code), "rows": raw_rows}


def build_inputs_context(
    input_types: Optional[List[Any]] = None,
    rule_inputs: Optional[List[Any]] = None,
    adjustments: Optional[List[Any]] = None,
    extra_inputs: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Merge contract recurring SalaryRuleInputs, period PayrollAdjustments, and preview/payslip overrides
    into both `inputs` AttrDict (CODE -> DecimalVal) and serializable `input_rows`.
    Prevents duplicate identical input codes unless intentionally summed from distinct adjustments.
    """
    type_by_code = {str(it.code).upper(): it for it in (input_types or [])}
    totals: Dict[str, Decimal] = {code: Decimal("0") for code in type_by_code}
    rows: List[Dict[str, Any]] = []
    seen_contract_codes = set()

    # 1. Extra preview/manual inputs override contract defaults if specified
    extra_upper = {str(k).upper().strip(): _dec(v) for k, v in (extra_inputs or {}).items()}
    for code, val in extra_upper.items():
        if val != Decimal("0"):
            it = type_by_code.get(code)
            totals[code] = totals.get(code, Decimal("0")) + val
            seen_contract_codes.add(code)
            rows.append({
                "input_type_id": getattr(it, "id", None),
                "code": code,
                "name": getattr(it, "name", code.title()),
                "amount": val,
                "source": "manual",
                "description": getattr(it, "description", "Manual / Preview input"),
            })

    # 2. Employee recurring/period SalaryRuleInputs
    for ri in (rule_inputs or []):
        if not getattr(ri, "is_active", True):
            continue
        code = str(getattr(ri, "input_code", "") or "").upper().strip()
        if not code or code in seen_contract_codes:
            continue
        val = _dec(getattr(ri, "amount", 0))
        if val == Decimal("0"):
            continue
        seen_contract_codes.add(code)
        it = type_by_code.get(code)
        totals[code] = totals.get(code, Decimal("0")) + val
        rows.append({
            "input_type_id": getattr(ri, "input_type_id", None) or getattr(it, "id", None),
            "code": code,
            "name": getattr(it, "name", code.title()),
            "amount": val,
            "source": "contract",
            "description": getattr(ri, "description", "") or getattr(it, "description", ""),
        })

    # 3. Approved PayrollAdjustments
    adj_code_map = {
        "bonus": "BONUS",
        "incentive": "INCENTIVE",
        "arrears": "ARREARS",
        "overtime": "OVERTIME",
        "loan_recovery": "LOAN",
        "advance_recovery": "ADVANCE",
        "deduction": "DEDUCTION",
        "additional_deductions": "DEDUCTION",
        "reimbursement": "REIMBURSEMENT",
    }
    for adj in (adjustments or []):
        if getattr(adj, "status", "approved") != "approved":
            continue
        atype = getattr(adj, "adjustment_type", "bonus")
        raw_code = str(getattr(adj, "component_code", "") or "").upper().strip()
        code = adj_code_map.get(atype, raw_code or "BONUS")
        amt = _dec(getattr(adj, "amount", 0))
        if amt == Decimal("0"):
            continue
        totals[code] = totals.get(code, Decimal("0")) + amt
        it = type_by_code.get(code)
        rows.append({
            "input_type_id": getattr(it, "id", None),
            "code": code,
            "name": f"{atype.replace('_', ' ').title()}: {getattr(adj, 'reason', '') or ''}".strip(": "),
            "amount": amt,
            "source": "adjustment",
            "description": getattr(adj, "reason", "") or getattr(adj, "description", ""),
            "adjustment_type": atype,
            "component_code": raw_code or code,
        })

    ctx_map = {
        code: DecimalVal(val, amount=val, name=getattr(type_by_code.get(code), "name", code))
        for code, val in totals.items()
    }
    return {"context": AttrDict(ctx_map, default_zero=True), "rows": rows, "totals": totals}


def build_evaluation_context(
    emp: Any,
    contract: Any,
    period: Any,
    company: Any,
    att_summary: Dict[str, Decimal],
    proration_ratio: Decimal,
    parameters: Dict[str, Decimal],
    worked_days_ctx: AttrDict,
    inputs_ctx: AttrDict,
    categories_acc: Any,
    rule_results: Dict[str, DecimalVal],
    formula_ctx: Dict[str, Any],
) -> Dict[str, Any]:
    """Assemble full Odoo-compatible evaluation namespace."""
    gross_target = _dec(getattr(contract, "monthly_gross_target", 0))
    annual_ctc = _dec(getattr(contract, "annual_ctc", 0)) or (gross_target * Decimal("12"))
    sched_days = att_summary.get("scheduled_days", Decimal("22")) or Decimal("22")
    raw_daily = _dec(getattr(contract, "daily_rate", 0))
    eff_daily = raw_daily if raw_daily > Decimal("0") else (
        (gross_target / sched_days).quantize(Decimal("0.01")) if sched_days > Decimal("0") else Decimal("0")
    )
    raw_hourly = _dec(getattr(contract, "hourly_rate", 0))
    eff_hourly = raw_hourly if raw_hourly > Decimal("0") else (
        (eff_daily / Decimal("8")).quantize(Decimal("0.01")) if eff_daily > Decimal("0") else Decimal("0")
    )
    contract_proxy = AttrDict({
        "id": getattr(contract, "id", 0),
        "wage": gross_target,
        "monthly_gross_target": gross_target,
        "annual_ctc": annual_ctc,
        "monthly_ctc": (annual_ctc / Decimal("12")).quantize(Decimal("0.01")),
        "daily_rate": eff_daily,
        "hourly_rate": eff_hourly,
        "overtime_hourly_rate": _dec(getattr(contract, "overtime_hourly_rate", 0)),
        "pf_applicable": bool(getattr(contract, "pf_applicable", True)),
        "esi_applicable": bool(getattr(contract, "esi_applicable", True)),
        "pt_applicable": bool(getattr(contract, "pt_applicable", True)),
        "tds_applicable": bool(getattr(contract, "tds_applicable", True)),
        "lwf_applicable": bool(getattr(contract, "lwf_applicable", False)),
        "tax_regime": getattr(contract, "tax_regime", "new_regime"),
        "state_name": getattr(contract, "state_name", "Karnataka"),
        "proration_policy": getattr(contract, "proration_policy", "working_days"),
        "effective_from": getattr(contract, "effective_from", "2026-04-01"),
        "effective_to": getattr(contract, "effective_to", ""),
        "structure_id": getattr(contract, "structure_id", 1),
    })

    emp_proxy = AttrDict({
        "id": getattr(emp, "id", 0),
        "name": getattr(emp, "name", ""),
        "employee_code": getattr(emp, "employee_code", ""),
        "department": getattr(emp, "department_name", ""),
        "department_name": getattr(emp, "department_name", ""),
        "designation": getattr(emp, "job_title", ""),
        "job_title": getattr(emp, "job_title", ""),
        "joining_date": getattr(emp, "contract_start", ""),
        "employment_status": getattr(emp, "employee_type", "Permanent"),
        "country": getattr(emp, "country_code", "IN"),
        "country_code": getattr(emp, "country_code", "IN"),
        "state": getattr(contract, "state_name", "Karnataka"),
        "is_national": bool(getattr(emp, "is_national", True)),
        "new_scheme": str(getattr(emp, "contract_start", "") or "") >= {"SA": "2024-07-03", "AE": "2023-10-31"}.get(getattr(emp, "country_code", ""), "9999"),
        "pf_applicable": bool(getattr(contract, "pf_applicable", True)),
        "is_pf_applicable": bool(getattr(contract, "pf_applicable", True)),
        "esi_applicable": bool(getattr(contract, "esi_applicable", True)),
        "is_esi_applicable": bool(getattr(contract, "esi_applicable", True)),
        "pt_applicable": bool(getattr(contract, "pt_applicable", True)),
        "tds_applicable": bool(getattr(contract, "tds_applicable", True)),
        "lwf_applicable": bool(getattr(contract, "lwf_applicable", False)),
        "tax_regime": getattr(contract, "tax_regime", "new_regime"),
        "overtime_hours": att_summary.get("overtime_hours", Decimal("0")),
    })

    payslip_proxy = AttrDict({
        "date_from": getattr(period, "date_start", "2026-12-01") if period else "2026-12-01",
        "date_to": getattr(period, "date_end", "2026-12-31") if period else "2026-12-31",
        "period_code": getattr(period, "period_code", "2026-12") if period else "2026-12",
        "period_name": getattr(period, "name", "December 2026") if period else "December 2026",
        "month": getattr(period, "month", 12) if period else 12,
        "year": getattr(period, "year", 2026) if period else 2026,
        "currency": getattr(company, "currency", "INR") if company else "INR",
        "company_id": getattr(company, "id", 1) if company else 1,
        "calendar_days": att_summary.get("calendar_days", Decimal("30")),
        "scheduled_days": sched_days,
        "payable_days": att_summary.get("payable_days", sched_days),
        "proration_ratio": proration_ratio,
    })

    company_proxy = AttrDict({
        "id": getattr(company, "id", 1) if company else 1,
        "name": getattr(company, "name", "NexusHRMS") if company else "NexusHRMS",
        "country_code": getattr(company, "country_code", "IN") if company else "IN",
        "currency": getattr(company, "currency", "INR") if company else "INR",
    })

    cats_proxy = AttrDict(categories_acc.export_context(), default_zero=True)
    rules_proxy = AttrDict(rule_results, default_zero=True)
    params_proxy = AttrDict({k: _dec(v) for k, v in (parameters or {}).items()}, default_zero=True)

    ctx: Dict[str, Any] = {
        "employee": emp_proxy,
        "contract": contract_proxy,
        "version": contract_proxy,  # Odoo 19 alias
        "payslip": payslip_proxy,
        "company": company_proxy,
        "worked_days": worked_days_ctx,
        "inputs": inputs_ctx,
        "categories": cats_proxy,
        "rules": rules_proxy,
        "result_rules": rules_proxy,
        "parameters": params_proxy,
        "attendance": AttrDict({
            "calendar_days": att_summary.get("calendar_days", Decimal("30")),
            "scheduled_days": sched_days,
            "present_days": att_summary["present_days"],
            "paid_leave_days": att_summary["paid_leave_days"],
            "unpaid_leave_days": att_summary["unpaid_leave_days"],
            "holidays_days": att_summary.get("holidays_days", Decimal("0")),
            "weekly_off_days": att_summary.get("weekly_off_days", Decimal("0")),
            "payable_days": att_summary["payable_days"],
            "overtime_hours": att_summary["overtime_hours"],
        }),
        "PRORATION_RATIO": proration_ratio,
    }
    ctx.update(formula_ctx)
    return ctx
