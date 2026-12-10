"""
Salary Rule Dependency, Sequence, Formula & Security Validation Service.
Detects syntax errors, disallowed script constructs, unknown variables,
circular dependencies, and out-of-order sequence references.
"""
from decimal import Decimal
from typing import Any, Dict, List, Optional
from app.services.salary_category_service import DecimalVal, FormulaValidationError
from app.services.salary_rule_computation_service import SafeOdooScriptEvaluator
from app.services.salary_rule_evaluation_context import AttrDict, WorkedDaysDict


def _extract_rule_refs(refs: List[str], known_rule_codes: set, self_code: str) -> List[str]:
    found: List[str] = []
    for ref in refs:
        if "." in ref:
            prefix, member = ref.split(".", 1)
            if prefix in ("rules", "result_rules") and member in known_rule_codes:
                found.append(member)
        elif ref in known_rule_codes:
            found.append(ref)
    if self_code in found:
        raise FormulaValidationError(f"Circular dependency detected: {self_code} references itself")
    return list(dict.fromkeys(found))


def validate_rule_dependencies_and_cycles(rules: List[Any]) -> List[str]:
    """
    Detect direct/indirect circular dependencies across rules and return
    sequence ordering warnings without altering explicit sequence execution order.
    """
    by_code = {str(r.code).upper().strip(): r for r in rules if getattr(r, "code", None)}
    known_codes = set(by_code.keys())
    deps: Dict[str, List[str]] = {}
    warnings: List[str] = []

    for code, r in by_code.items():
        refs: List[str] = []
        cm = getattr(r, "calc_method", "") or ""
        am_sel = getattr(r, "amount_select", "legacy") or "legacy"

        if cm == "pct_component" and getattr(r, "base_component_code", ""):
            b = str(r.base_component_code).upper().strip()
            if b == code:
                raise FormulaValidationError(f"Circular dependency detected: {code} references itself")
            if b in known_codes:
                refs.append(b)
        if cm in ("formula", "balance") and getattr(r, "formula_expr", ""):
            refs.extend(SafeOdooScriptEvaluator.validate_expr(r.formula_expr))
        if am_sel == "percentage" and getattr(r, "amount_percentage_base", ""):
            refs.extend(SafeOdooScriptEvaluator.validate_expr(r.amount_percentage_base))
        if am_sel in ("fix", "percentage") and getattr(r, "quantity_expr", ""):
            refs.extend(SafeOdooScriptEvaluator.validate_expr(r.quantity_expr))
        if am_sel == "code" and getattr(r, "amount_python_compute", ""):
            refs.extend(SafeOdooScriptEvaluator.validate_script(r.amount_python_compute))
        if getattr(r, "condition_select", "") == "range" and getattr(r, "condition_range", ""):
            refs.extend(SafeOdooScriptEvaluator.validate_expr(r.condition_range))
        if getattr(r, "condition_select", "") == "python" and getattr(r, "condition_python", ""):
            cp = str(r.condition_python)
            if "\n" not in cp and "result" not in cp:
                refs.extend(SafeOdooScriptEvaluator.validate_expr(cp))
            else:
                refs.extend(SafeOdooScriptEvaluator.validate_script(cp))

        r_deps = _extract_rule_refs(refs, known_codes, code)
        deps[code] = r_deps

        # Check sequence warnings
        seq_r = int(getattr(r, "sequence", 10) or 10)
        for dcode in r_deps:
            seq_d = int(getattr(by_code[dcode], "sequence", 10) or 10)
            if seq_d > seq_r or (seq_d == seq_r and dcode != code):
                warnings.append(
                    f"Rule '{code}' (seq {seq_r}) references '{dcode}' (seq {seq_d}) which may not yet be calculated."
                )

    state: Dict[str, int] = {}

    def dfs(c: str, trail: List[str]):
        st = state.get(c, 0)
        if st == 1:
            cycle = " -> ".join(trail[trail.index(c):] + [c])
            raise FormulaValidationError(f"Circular dependency detected: {cycle}")
        if st == 2:
            return
        state[c] = 1
        for d in deps.get(c, []):
            dfs(d, trail + [c])
        state[c] = 2

    for code in by_code:
        if state.get(code, 0) == 0:
            dfs(code, [])

    return warnings


def _build_default_sample_context(known_codes: Optional[set] = None) -> Dict[str, Any]:
    """Fallback sample context when validating outside a live employee/structure context."""
    known_vars = {
        "GROSS_TARGET", "CTC", "MONTHLY_CTC", "GROSS", "TOTAL_EARNINGS", "PF_WAGES",
        "CALENDAR_DAYS", "SCHEDULED_DAYS", "PRESENT_DAYS", "PAID_LEAVE_DAYS",
        "UNPAID_LEAVE_DAYS", "PAYABLE_DAYS", "OVERTIME_HOURS", "DAILY_RATE",
        "HOURLY_RATE", "OT_RATE", "PRORATION_RATIO", "BASIC", "HRA", "CONVEYANCE",
        "PF_CEILING", "ESI_CEILING", "DEFAULT_OT_RATE",
    }
    if known_codes:
        known_vars.update(known_codes)
    ctx: Dict[str, Any] = {k: DecimalVal("1000") for k in known_vars}
    ctx["GROSS_TARGET"] = Decimal("50000")
    ctx["CTC"] = Decimal("600000")
    ctx["MONTHLY_CTC"] = Decimal("50000")
    ctx["BASIC"] = Decimal("20000")
    ctx["HRA"] = Decimal("10000")
    ctx["CONVEYANCE"] = Decimal("2000")
    ctx["TOTAL_EARNINGS"] = Decimal("32000")
    ctx["PRORATION_RATIO"] = Decimal("1")
    ctx["contract"] = AttrDict({
        "id": 1, "wage": Decimal("50000"), "monthly_gross_target": Decimal("50000"),
        "annual_ctc": Decimal("600000"), "monthly_ctc": Decimal("50000"),
        "daily_rate": Decimal("2272.73"), "hourly_rate": Decimal("284.09"),
        "overtime_hourly_rate": Decimal("500"), "pf_applicable": True,
        "esi_applicable": False, "pt_applicable": True, "tds_applicable": True,
        "lwf_applicable": False, "tax_regime": "new_regime", "state_name": "Karnataka",
        "proration_policy": "working_days", "effective_from": "2026-04-01",
        "effective_to": "", "structure_id": 1,
    })
    ctx["version"] = ctx["contract"]
    ctx["employee"] = AttrDict({
        "id": 1, "name": "Sample Employee", "employee_code": "EMP-001",
        "department": "Engineering", "department_name": "Engineering",
        "designation": "Software Engineer", "job_title": "Software Engineer",
        "joining_date": "2024-01-01", "employment_status": "Permanent",
        "country": "IN", "country_code": "IN", "state": "Karnataka",
        "pf_applicable": True, "is_pf_applicable": True,
        "esi_applicable": False, "is_esi_applicable": False,
        "pt_applicable": True, "tds_applicable": True, "lwf_applicable": False,
        "tax_regime": "new_regime", "overtime_hours": Decimal("4"),
    })
    ctx["payslip"] = AttrDict({
        "date_from": "2026-12-01", "date_to": "2026-12-31", "period_code": "2026-12",
        "period_name": "December 2026", "month": 12, "year": 2026,
        "currency": "INR", "company_id": 1, "calendar_days": Decimal("31"),
        "scheduled_days": Decimal("22"), "payable_days": Decimal("22"),
        "proration_ratio": Decimal("1"),
    })
    ctx["company"] = AttrDict({"id": 1, "name": "NexusHRMS", "country_code": "IN", "currency": "INR"})
    ctx["worked_days"] = WorkedDaysDict({
        "WORK100": AttrDict({"code": "WORK100", "name": "Normal Working Days", "number_of_days": Decimal("22"), "number_of_hours": Decimal("176"), "amount": Decimal("50000"), "is_paid": True}, default_zero=True),
        "OVERTIME": AttrDict({"code": "OVERTIME", "name": "Approved Overtime", "number_of_days": Decimal("0"), "number_of_hours": Decimal("4"), "amount": Decimal("0"), "is_paid": True}, default_zero=True),
    })
    ctx["inputs"] = AttrDict({"BONUS": DecimalVal("5000"), "INCENTIVE": DecimalVal("2000")}, default_zero=True)
    ctx["categories"] = AttrDict({
        "BASIC": DecimalVal("20000"), "ALLOWANCE": DecimalVal("12000"), "GROSS": DecimalVal("50000"),
        "DEDUCTION": DecimalVal("2000"), "NET": DecimalVal("48000"),
    }, default_zero=True)
    ctx["rules"] = AttrDict({"BASIC": DecimalVal("20000"), "HRA": DecimalVal("10000")}, default_zero=True)
    ctx["result_rules"] = ctx["rules"]
    ctx["parameters"] = AttrDict({"PF_CEILING": Decimal("15000"), "ESI_CEILING": Decimal("21000"), "DEFAULT_OT_RATE": Decimal("500")}, default_zero=True)
    ctx["attendance"] = AttrDict({
        "calendar_days": Decimal("31"), "scheduled_days": Decimal("22"),
        "present_days": Decimal("22"), "paid_leave_days": Decimal("0"),
        "unpaid_leave_days": Decimal("0"), "holidays_days": Decimal("0"),
        "weekly_off_days": Decimal("9"), "payable_days": Decimal("22"),
        "overtime_hours": Decimal("4"),
    })
    return ctx


def validate_formula_or_script(
    formula_expr: str = "",
    rule_code: str = "CUSTOM",
    amount_select: str = "legacy",
    condition_select: str = "none",
    condition_range: str = "",
    condition_python: str = "",
    amount_percentage_base: str = "",
    quantity_expr: str = "1.0",
    known_codes: Optional[set] = None,
    live_ctx: Optional[Dict[str, Any]] = None,
    prior_rule_codes: Optional[set] = None,
    future_rule_sequences: Optional[Dict[str, int]] = None,
    current_sequence: Optional[int] = None,
    evaluated_on: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Validate syntax, security sandbox compliance, variables, sequence order, and live execution."""
    context_roots = {
        "employee", "contract", "version", "payslip", "company", "worked_days",
        "inputs", "categories", "rules", "result_rules", "parameters", "attendance",
    }
    eval_ctx = dict(live_ctx) if live_ctx is not None else _build_default_sample_context(known_codes)
    known_vars = set(eval_ctx.keys()) | context_roots | {
        "result", "result_qty", "result_rate", "result_name",
        "GROSS_TARGET", "CTC", "MONTHLY_CTC", "GROSS", "TOTAL_EARNINGS", "PF_WAGES",
        "CALENDAR_DAYS", "SCHEDULED_DAYS", "PRESENT_DAYS", "PAID_LEAVE_DAYS",
        "UNPAID_LEAVE_DAYS", "PAYABLE_DAYS", "OVERTIME_HOURS", "DAILY_RATE",
        "HOURLY_RATE", "OT_RATE", "PRORATION_RATIO", "BASIC", "HRA", "CONVEYANCE",
        "PF_CEILING", "ESI_CEILING", "DEFAULT_OT_RATE",
    }
    if known_codes:
        known_vars.update(known_codes)
        for kc in known_codes:
            if kc not in eval_ctx and (not future_rule_sequences or kc not in future_rule_sequences):
                eval_ctx[kc] = DecimalVal("0")

    vars_used: List[str] = []
    warnings: List[str] = []
    condition_result: Optional[Any] = None
    rc = (rule_code or "").upper().strip()

    try:
        # 1. Validate Condition expressions (regardless of Computation amount_select)
        if condition_select == "range" and condition_range and condition_range.strip():
            vars_used.extend(SafeOdooScriptEvaluator.validate_expr(condition_range))
        if condition_select == "python" and condition_python and condition_python.strip():
            cp = condition_python.strip()
            if "\n" not in cp and "result" not in cp:
                vars_used.extend(SafeOdooScriptEvaluator.validate_expr(cp))
            else:
                vars_used.extend(SafeOdooScriptEvaluator.validate_script(cp))

        # 2. Validate Computation expressions
        if amount_select == "code" and formula_expr and formula_expr.strip():
            vars_used.extend(SafeOdooScriptEvaluator.validate_script(formula_expr))
        else:
            if amount_percentage_base and amount_select == "percentage":
                vars_used.extend(SafeOdooScriptEvaluator.validate_expr(amount_percentage_base))
            if quantity_expr and amount_select in ("fix", "percentage"):
                vars_used.extend(SafeOdooScriptEvaluator.validate_expr(quantity_expr))
            if amount_select == "legacy" and formula_expr and formula_expr.strip():
                vars_used.extend(SafeOdooScriptEvaluator.validate_expr(formula_expr))

        vars_used = list(dict.fromkeys(vars_used))

        # 3. Validate roots, object fields, circular dependencies & sequence order
        strict_objects = {"employee", "contract", "version", "payslip", "company", "attendance"}
        allowed_wd_fields = {"number_of_days", "number_of_hours", "amount", "is_paid", "code", "name"}
        for v in vars_used:
            parts = v.split(".")
            root = parts[0]
            if root not in known_vars:
                return {"valid": False, "error": f"Unknown component/variable(s): {root}", "variables": vars_used, "warnings": warnings}
            if len(parts) == 1:
                if rc and v.upper() == rc:
                    return {"valid": False, "error": f"Circular dependency detected: {rc} references itself", "variables": vars_used, "warnings": warnings}
                if future_rule_sequences and v.upper() in future_rule_sequences:
                    seq_t = future_rule_sequences[v.upper()]
                    return {
                        "valid": False,
                        "error": f"Sequence order error: '{v.upper()}' (sequence {seq_t}) executes at or after sequence {current_sequence}.",
                        "variables": vars_used,
                        "warnings": warnings,
                    }
            elif root in strict_objects:
                member = parts[1]
                obj = eval_ctx.get(root)
                if isinstance(obj, dict) and member not in obj:
                    return {
                        "valid": False,
                        "error": f"Unknown field '{v}'. Pick a valid {root} variable from the Available Payroll Variables panel.",
                        "variables": vars_used,
                        "warnings": warnings,
                    }
            elif root in ("rules", "result_rules") and len(parts) >= 2:
                member = parts[1].upper()
                if rc and member == rc:
                    return {"valid": False, "error": f"Circular dependency detected: {rc} references itself via '{v}'", "variables": vars_used, "warnings": warnings}
                if future_rule_sequences and member in future_rule_sequences:
                    seq_t = future_rule_sequences[member]
                    return {
                        "valid": False,
                        "error": f"Sequence order error: '{v}' executes at sequence {seq_t} (>= current sequence {current_sequence}). Lower its sequence or raise this rule's sequence.",
                        "variables": vars_used,
                        "warnings": warnings,
                    }
                if prior_rule_codes is not None and member not in prior_rule_codes:
                    if known_codes and member in known_codes:
                        return {
                            "valid": False,
                            "error": f"Unavailable rule '{v}': not scheduled before sequence {current_sequence} in the selected structure(s).",
                            "variables": vars_used,
                            "warnings": warnings,
                        }
                    warnings.append(f"Rule reference '{v}' is not defined in earlier rules; it defaults to 0.")
            elif root == "worked_days" and len(parts) == 3 and parts[2] not in allowed_wd_fields:
                return {
                    "valid": False,
                    "error": f"Unknown worked_days property '.{parts[2]}' in '{v}'. Supported: number_of_days, number_of_hours, amount, is_paid.",
                    "variables": vars_used,
                    "warnings": warnings,
                }
            elif root == "parameters" and len(parts) >= 2:
                p_obj = eval_ctx.get("parameters") or {}
                if parts[1] not in p_obj:
                    warnings.append(f"Parameter '{parts[1]}' is not configured yet; it defaults to 0.")

        # 4. Live execution of Condition & Computation against context
        if condition_select == "range" and condition_range and condition_range.strip():
            condition_result = float(Decimal(str(SafeOdooScriptEvaluator.evaluate_expr(condition_range, eval_ctx))))
        elif condition_select == "python" and condition_python and condition_python.strip():
            cp = condition_python.strip()
            if "\n" not in cp and "result" not in cp:
                condition_result = bool(SafeOdooScriptEvaluator.evaluate_expr(cp, eval_ctx))
            else:
                c_out = SafeOdooScriptEvaluator.execute_script(cp, eval_ctx)
                condition_result = bool(c_out.get("result"))

        if amount_select == "code" and formula_expr and formula_expr.strip():
            out = SafeOdooScriptEvaluator.execute_script(formula_expr, eval_ctx)
            sample_out = float(Decimal(str(out["result"])) * Decimal(str(out["result_qty"])) * (Decimal(str(out["result_rate"])) / Decimal("100")))
        elif amount_select == "percentage":
            base_expr = amount_percentage_base.strip() if amount_percentage_base else "0"
            qty_val_expr = quantity_expr.strip() if quantity_expr else "1.0"
            base_val = Decimal(str(SafeOdooScriptEvaluator.evaluate_expr(base_expr, eval_ctx)))
            qty_val = Decimal(str(SafeOdooScriptEvaluator.evaluate_expr(qty_val_expr, eval_ctx)))
            sample_out = float(base_val * qty_val)
        else:
            if quantity_expr and amount_select == "fix" and quantity_expr.strip():
                SafeOdooScriptEvaluator.evaluate_expr(quantity_expr, eval_ctx)
            target_expr = formula_expr or amount_percentage_base or "0"
            sample_out = float(Decimal(str(SafeOdooScriptEvaluator.evaluate_expr(target_expr, eval_ctx))))
    except FormulaValidationError as exc:
        return {"valid": False, "error": str(exc), "variables": vars_used, "warnings": warnings}

    return {
        "valid": True,
        "variables": vars_used,
        "sample_output": round(sample_out, 2),
        "condition_result": condition_result,
        "warnings": warnings,
        "evaluated_on": evaluated_on,
    }
