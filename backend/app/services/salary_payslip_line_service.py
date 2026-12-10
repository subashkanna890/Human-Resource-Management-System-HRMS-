"""
Sequential Odoo Payslip Line Service.
Evaluates salary rules in ascending sequence, computes amount * quantity * rate / 100,
accumulates category totals without double-counting, logs execution traces, and
builds snapshot lines for payslip persistence or rule preview.
"""
import time
from decimal import Decimal
from typing import Any, Dict, List, Optional
from app.services.salary_category_service import CategoryAccumulator, DecimalVal
from app.services.salary_rule_computation_service import (
    _apply_rounding,
    _to_dec,
    compute_rule_amounts,
)
from app.services.salary_rule_condition_service import evaluate_rule_condition
from app.services.salary_rule_evaluation_context import (
    AttrDict,
    build_evaluation_context,
    build_inputs_context,
    build_worked_days,
)
from app.services.salary_rule_validation_service import validate_rule_dependencies_and_cycles


def execute_salary_rules_engine(
    emp: Any,
    contract: Any,
    rules: List[Any],
    conditions_by_rule: Dict[int, List[Any]],
    components_by_id: Dict[int, Any],
    overrides_by_comp_id: Dict[int, Decimal],
    statutory_configs: List[Any],
    slabs_by_cfg_id: Dict[int, List[Any]],
    parameters: Dict[str, Decimal],
    att_summary: Dict[str, Decimal],
    adjustments: Optional[List[Any]] = None,
    effective_date: str = "2026-12-01",
    period: Any = None,
    company: Any = None,
    rule_categories: Optional[List[Any]] = None,
    input_types: Optional[List[Any]] = None,
    rule_inputs: Optional[List[Any]] = None,
    work_entries: Optional[List[Any]] = None,
    extra_inputs: Optional[Dict[str, Any]] = None,
    eval_statutory_fn: Any = None,
    amount_words_fn: Any = None,
    stop_after_rule_id: Optional[int] = None,
    stop_before_sequence: Optional[int] = None,
    exclude_rule_code: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Core Odoo sequential calculation engine returning lines, worked_days, inputs,
    categories, execution_logs, and payslip totals.
    """
    active_rules = [r for r in rules if getattr(r, "is_active", True)]
    # Validate circular dependencies without reordering explicit sequence order
    validate_rule_dependencies_and_cycles(active_rules)
    ordered_rules = sorted(
        active_rules,
        key=lambda x: (int(getattr(x, "sequence", 10) or 10), int(getattr(x, "id", 0) or 0)),
    )
    if exclude_rule_code:
        ex_up = exclude_rule_code.upper().strip()
        ordered_rules = [r for r in ordered_rules if str(getattr(r, "code", "")).upper().strip() != ex_up]
    if stop_before_sequence is not None:
        ordered_rules = [r for r in ordered_rules if int(getattr(r, "sequence", 10) or 10) < int(stop_before_sequence)]

    gross_target = _to_dec(getattr(contract, "monthly_gross_target", 0))
    annual_ctc = _to_dec(getattr(contract, "annual_ctc", 0)) or (gross_target * Decimal("12"))
    proration_policy = getattr(contract, "proration_policy", "working_days") or "working_days"
    denom = att_summary["calendar_days"] if proration_policy == "calendar_days" else att_summary["scheduled_days"]
    if denom <= 0:
        denom = Decimal("1")
    proration_ratio = min(Decimal("1"), att_summary["payable_days"] / denom)

    wd_bundle = build_worked_days(emp, period, att_summary, work_entries)
    inp_bundle = build_inputs_context(input_types, rule_inputs, adjustments, extra_inputs)
    cat_acc = CategoryAccumulator(rule_categories)

    formula_ctx: Dict[str, Any] = {
        "GROSS_TARGET": gross_target,
        "CTC": annual_ctc,
        "MONTHLY_CTC": annual_ctc / Decimal("12"),
        "CALENDAR_DAYS": att_summary["calendar_days"],
        "SCHEDULED_DAYS": att_summary["scheduled_days"],
        "PRESENT_DAYS": att_summary["present_days"],
        "PAID_LEAVE_DAYS": att_summary["paid_leave_days"],
        "UNPAID_LEAVE_DAYS": att_summary["unpaid_leave_days"],
        "PAYABLE_DAYS": att_summary["payable_days"],
        "OVERTIME_HOURS": att_summary["overtime_hours"],
        "DAILY_RATE": _to_dec(getattr(contract, "daily_rate", 0)),
        "HOURLY_RATE": _to_dec(getattr(contract, "hourly_rate", 0)),
        "OT_RATE": _to_dec(getattr(contract, "overtime_hourly_rate", 0)),
        "PRORATION_RATIO": proration_ratio,
        **parameters,
    }

    lines: List[Dict[str, Any]] = []
    exec_logs: List[Dict[str, Any]] = []
    full_comp_values: Dict[str, Decimal] = {}
    prorated_comp_values: Dict[str, Decimal] = {}
    rule_results: Dict[str, DecimalVal] = {}
    consumed_input_codes = set()
    prior_earnings_full = Decimal("0")
    prior_earnings_prorated = Decimal("0")
    adj_earnings_injected = False

    def _inject_unconsumed_adjustments(before_deductions: bool = True):
        """
        Keep approved period adjustments flowing into earnings before statutory deductions
        when a structure doesn't already have an explicit input rule for that code.
        """
        nonlocal prior_earnings_prorated
        for adj in (adjustments or []):
            if getattr(adj, "status", "approved") != "approved":
                continue
            atype = getattr(adj, "adjustment_type", "bonus")
            is_add = atype in ("bonus", "incentive", "arrears", "overtime", "salary_correction", "additional_earnings", "reimbursement")
            if before_deductions and not is_add:
                continue
            if (not before_deductions) and is_add:
                continue
            code = str(getattr(adj, "component_code", "") or atype.upper()).upper()
            mapped_inp = {
                "bonus": "BONUS", "incentive": "INCENTIVE", "arrears": "ARREARS",
                "overtime": "OVERTIME", "loan_recovery": "LOAN", "advance_recovery": "ADVANCE",
                "deduction": "DEDUCTION", "additional_deductions": "DEDUCTION", "reimbursement": "REIMBURSEMENT",
            }.get(atype, code)
            if code in consumed_input_codes or mapped_inp in consumed_input_codes:
                continue
            amt = _apply_rounding(_to_dec(adj.amount), "nearest_rupee")
            cat = "earning" if is_add else "employee_deduction"
            cat_code = "BONUS" if is_add else "EMPLOYEE_DEDUCTION"
            if is_add:
                prior_earnings_prorated += amt
            cat_acc.record(cat_code, cat, amt, amt)
            lines.append({
                "salary_rule_id": None,
                "component_id": None,
                "rule_code": f"ADJ_{atype.upper()}",
                "rule_name": f"{atype.replace('_', ' ').title()}: {adj.reason or ''}".strip(": "),
                "component_code": code,
                "component_name": f"{atype.replace('_', ' ').title()}: {adj.reason or ''}".strip(": "),
                "category": cat,
                "category_code": cat_code,
                "sequence": 45 if is_add else 155,
                "amount": amt,
                "quantity": Decimal("1"),
                "rate": Decimal("100"),
                "total": amt,
                "full_amount": amt,
                "prorated_amount": amt,
                "formula_trace": f"Payroll Adjustment ({atype})",
                "description": adj.reason or "",
                "appears_on_payslip": True,
                "display_policy": "always",
                "is_employer_contribution": False,
                "display_color": "#0F172A",
                "is_title_only": False,
                "is_indented": False,
                "space_above": False,
                "is_bold": False,
                "is_underline": False,
                "is_italic": False,
                "exclude_from_net": False,
            })

    for r in ordered_rules:
        if r.effective_from and effective_date < r.effective_from:
            continue
        if r.effective_to and effective_date > r.effective_to:
            continue

        # Inject unconsumed earning adjustments once before entering deduction/employer rules
        if not adj_earnings_injected and getattr(r, "category", "earning") != "earning" and int(getattr(r, "sequence", 10) or 10) >= 100:
            _inject_unconsumed_adjustments(before_deductions=True)
            adj_earnings_injected = True

        comp = components_by_id.get(getattr(r, "component_id", None))
        if comp is not None and not getattr(comp, "is_active", True):
            continue

        # Refresh dynamic variables before every rule in sequence
        basic_val = prorated_comp_values.get("BASIC", Decimal("0"))
        formula_ctx["TOTAL_EARNINGS"] = prior_earnings_prorated
        formula_ctx["GROSS"] = cat_acc.get_total("GROSS") or prior_earnings_prorated
        formula_ctx["BASIC"] = basic_val
        formula_ctx["PF_WAGES"] = sum(
            (val for code, val in prorated_comp_values.items()
             if any(c.code == code and c.is_pf_wage for c in components_by_id.values())),
            Decimal("0"),
        ) or basic_val

        eval_ctx = build_evaluation_context(
            emp=emp, contract=contract, period=period, company=company,
            att_summary=att_summary, proration_ratio=proration_ratio,
            parameters=parameters, worked_days_ctx=wd_bundle["context"],
            inputs_ctx=inp_bundle["context"], categories_acc=cat_acc,
            rule_results=rule_results, formula_ctx=formula_ctx,
        )

        t0 = time.monotonic()
        passed, cond_trace = evaluate_rule_condition(r, conditions_by_rule.get(r.id, []), eval_ctx)
        if not passed:
            exec_logs.append({
                "rule_id": getattr(r, "id", None),
                "rule_code": r.code,
                "condition_passed": False,
                "amount": Decimal("0"),
                "quantity": Decimal("1"),
                "rate": Decimal("100"),
                "total": Decimal("0"),
                "expression_trace": cond_trace,
                "error_message": "",
                "execution_ms": round((time.monotonic() - t0) * 1000.0, 3),
            })
            if stop_after_rule_id and getattr(r, "id", None) == stop_after_rule_id:
                break
            continue

        res = compute_rule_amounts(
            rule=r, eval_ctx=eval_ctx, contract=contract, comp_obj=comp,
            full_comp_values=full_comp_values, prorated_comp_values=prorated_comp_values,
            prior_earnings_full=prior_earnings_full, prior_earnings_prorated=prior_earnings_prorated,
            overrides_by_comp_id=overrides_by_comp_id, statutory_configs=statutory_configs,
            slabs_by_cfg_id=slabs_by_cfg_id, att_summary=att_summary,
            effective_date=effective_date, proration_ratio=proration_ratio, denom=denom,
            eval_statutory_fn=eval_statutory_fn,
        )
        elapsed_ms = round((time.monotonic() - t0) * 1000.0, 3)

        # Record any consumed input code so adjustment fallback won't duplicate it
        if getattr(r, "amount_select", "") == "input":
            consumed_input_codes.add(str(getattr(r, "amount_other_input_code", "") or r.code).upper())
        elif getattr(r, "condition_select", "") == "salary_input":
            consumed_input_codes.add(str(getattr(r, "condition_other_input_code", "") or r.code).upper())

        amount_val = res["amount"]
        qty_val = res["quantity"]
        rate_val = res["rate"]
        total_val = res["total"]
        full_val = res["full_amount"]

        # Skip zero-amount statutory/conditional noise only when neither display_policy=="always" nor earning
        display_policy = getattr(r, "display_policy", "always") or "always"
        rule_cat = getattr(r, "category", "earning")
        is_emplr_flag = bool(getattr(r, "is_employer_contribution", False) or getattr(r, "contributes_to_employer_cost", False) or rule_cat == "employer_contribution")
        cat_code = str(getattr(r, "category_code", "") or "").upper().strip()
        if not cat_code:
            cat_code = "EMPLOYER_CONTRIBUTION" if is_emplr_flag else ("EMPLOYEE_DEDUCTION" if rule_cat == "employee_deduction" else "ALLOWANCE")

        if total_val == Decimal("0") and rule_cat != "earning" and getattr(r, "amount_select", "legacy") == "legacy":
            exec_logs.append({
                "rule_id": getattr(r, "id", None), "rule_code": r.code, "condition_passed": True,
                "amount": amount_val, "quantity": qty_val, "rate": rate_val, "total": total_val,
                "expression_trace": f"{cond_trace} | {res['trace']} (Zero amount omitted)",
                "error_message": "", "execution_ms": elapsed_ms,
            })
            if stop_after_rule_id and getattr(r, "id", None) == stop_after_rule_id:
                break
            continue

        comp_code = getattr(comp, "code", r.code)
        comp_name = res["line_name"] or getattr(comp, "name", r.name)
        line_cat = rule_cat if rule_cat in ("earning", "employee_deduction", "employer_contribution", "subtotal", "net") else getattr(comp, "category", "earning")

        full_comp_values[comp_code] = full_val
        prorated_comp_values[comp_code] = total_val
        full_comp_values[r.code] = full_val
        prorated_comp_values[r.code] = total_val

        formula_ctx[comp_code] = full_val if line_cat == "earning" else total_val
        formula_ctx[r.code] = full_val if line_cat == "earning" else total_val
        if comp_code == "BASIC" or cat_code == "BASIC":
            formula_ctx["BASIC"] = total_val

        # Store result snapshot for subsequent rules
        rule_results[r.code] = DecimalVal(
            total_val, amount=amount_val, quantity=qty_val, rate=rate_val, ytd=total_val, name=comp_name
        )

        # Accumulate category totals without double counting
        cat_acc.record(
            cat_code=cat_code,
            rule_category=line_cat,
            amount=amount_val,
            total=total_val,
            exclude_from_net=bool(getattr(r, "exclude_from_net", False)),
        )

        if line_cat == "earning":
            prior_earnings_full += full_val
            prior_earnings_prorated += total_val

        exec_logs.append({
            "rule_id": getattr(r, "id", None),
            "rule_code": r.code,
            "condition_passed": True,
            "amount": amount_val,
            "quantity": qty_val,
            "rate": rate_val,
            "total": total_val,
            "expression_trace": f"{cond_trace} | {res['trace']}",
            "error_message": "",
            "execution_ms": elapsed_ms,
        })

        lines.append({
            "salary_rule_id": getattr(r, "id", None),
            "component_id": getattr(comp, "id", None),
            "rule_code": r.code,
            "rule_name": comp_name,
            "component_code": comp_code,
            "component_name": comp_name,
            "category": line_cat,
            "category_code": cat_code,
            "sequence": int(getattr(r, "sequence", 10) or 10),
            "amount": amount_val,
            "quantity": qty_val,
            "rate": rate_val,
            "total": total_val,
            "full_amount": full_val,
            "prorated_amount": total_val,
            "formula_trace": res["trace"],
            "description": getattr(r, "payslip_description", "") or getattr(r, "description", "") or "",
            "appears_on_payslip": bool(getattr(r, "appears_on_payslip", True)) and display_policy != "never",
            "display_policy": display_policy,
            "is_employer_contribution": is_emplr_flag,
            "display_color": getattr(r, "display_color", "#0F172A") or "#0F172A",
            "is_title_only": bool(getattr(r, "is_title_only", False)),
            "is_indented": bool(getattr(r, "is_indented", False)),
            "space_above": bool(getattr(r, "space_above", False)),
            "is_bold": bool(getattr(r, "is_bold", False)),
            "is_underline": bool(getattr(r, "is_underline", False)),
            "is_italic": bool(getattr(r, "is_italic", False)),
            "exclude_from_net": bool(getattr(r, "exclude_from_net", False)),
        })

        if stop_after_rule_id and getattr(r, "id", None) == stop_after_rule_id:
            break

    if stop_before_sequence is None:
        if not adj_earnings_injected:
            _inject_unconsumed_adjustments(before_deductions=True)
        _inject_unconsumed_adjustments(before_deductions=False)
    else:
        if not adj_earnings_injected and int(stop_before_sequence) > 45:
            _inject_unconsumed_adjustments(before_deductions=True)
        if int(stop_before_sequence) > 155:
            _inject_unconsumed_adjustments(before_deductions=False)

    basic_val = prorated_comp_values.get("BASIC", Decimal("0"))
    formula_ctx["TOTAL_EARNINGS"] = prior_earnings_prorated
    formula_ctx["GROSS"] = cat_acc.get_total("GROSS") or prior_earnings_prorated
    formula_ctx["BASIC"] = basic_val
    formula_ctx["PF_WAGES"] = sum(
        (val for code, val in prorated_comp_values.items()
         if any(c.code == code and c.is_pf_wage for c in components_by_id.values())),
        Decimal("0"),
    ) or basic_val

    final_eval_ctx = build_evaluation_context(
        emp=emp, contract=contract, period=period, company=company,
        att_summary=att_summary, proration_ratio=proration_ratio,
        parameters=parameters, worked_days_ctx=wd_bundle["context"],
        inputs_ctx=inp_bundle["context"], categories_acc=cat_acc,
        rule_results=rule_results, formula_ctx=formula_ctx,
    )

    gross_earnings = sum(
        (l["prorated_amount"] for l in lines if l["category"] == "earning" and not l.get("exclude_from_net", False)),
        Decimal("0"),
    )
    total_deductions = sum(
        (l["prorated_amount"] for l in lines if l["category"] == "employee_deduction" and not l.get("exclude_from_net", False)),
        Decimal("0"),
    )
    employer_contributions = sum(
        (l["prorated_amount"] for l in lines if l["category"] == "employer_contribution" or l.get("is_employer_contribution", False)),
        Decimal("0"),
    )
    net_payable = _apply_rounding(max(Decimal("0"), gross_earnings - total_deductions), "nearest_rupee")

    return {
        "gross_earnings": gross_earnings,
        "total_deductions": total_deductions,
        "employer_contributions": employer_contributions,
        "net_payable": net_payable,
        "amount_in_words": amount_words_fn(net_payable) if amount_words_fn else str(net_payable),
        "lines": sorted(lines, key=lambda x: x["sequence"]),
        "worked_days": wd_bundle["rows"],
        "inputs": inp_bundle["rows"],
        "categories": {k: float(v) for k, v in cat_acc.totals.items()},
        "execution_logs": exec_logs,
        "attendance_summary": att_summary,
        "proration_ratio": proration_ratio,
        "final_eval_ctx": final_eval_ctx,
        "rule_results": {k: float(v) for k, v in rule_results.items()},
    }
