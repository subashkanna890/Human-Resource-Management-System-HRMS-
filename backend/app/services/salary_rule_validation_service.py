"""
Salary Rule Dependency, Sequence, Formula & Security Validation Service.
Detects syntax errors, disallowed script constructs, unknown variables,
circular dependencies, and out-of-order sequence references.
"""
from decimal import Decimal
from typing import Any, Dict, List, Optional
from app.services.salary_category_service import DecimalVal, FormulaValidationError
from app.services.salary_rule_computation_service import SafeOdooScriptEvaluator
from app.services.salary_rule_evaluation_context import AttrDict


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


def validate_formula_or_script(
    formula_expr: str = "",
    rule_code: str = "CUSTOM",
    amount_select: str = "legacy",
    condition_select: str = "none",
    condition_python: str = "",
    amount_percentage_base: str = "",
    quantity_expr: str = "1.0",
    known_codes: Optional[set] = None,
) -> Dict[str, Any]:
    """Validate syntax, security sandbox compliance, variables, and sample execution."""
    known_vars = {
        "GROSS_TARGET", "CTC", "MONTHLY_CTC", "GROSS", "TOTAL_EARNINGS", "PF_WAGES",
        "CALENDAR_DAYS", "SCHEDULED_DAYS", "PRESENT_DAYS", "PAID_LEAVE_DAYS",
        "UNPAID_LEAVE_DAYS", "PAYABLE_DAYS", "OVERTIME_HOURS", "DAILY_RATE",
        "HOURLY_RATE", "OT_RATE", "PRORATION_RATIO", "BASIC", "HRA", "CONVEYANCE",
        "PF_CEILING", "ESI_CEILING", "DEFAULT_OT_RATE",
        "employee", "contract", "version", "payslip", "company", "worked_days",
        "inputs", "categories", "rules", "result_rules", "parameters", "attendance",
        "result", "result_qty", "result_rate", "result_name",
    }
    if known_codes:
        known_vars.update(known_codes)

    sample_ctx: Dict[str, Any] = {
        k: DecimalVal("1000") for k in known_vars
        if k not in ("employee", "contract", "version", "payslip", "company", "worked_days", "inputs", "categories", "rules", "result_rules", "parameters", "attendance")
    }
    sample_ctx["GROSS_TARGET"] = Decimal("50000")
    sample_ctx["CTC"] = Decimal("600000")
    sample_ctx["MONTHLY_CTC"] = Decimal("50000")
    sample_ctx["BASIC"] = Decimal("20000")
    sample_ctx["HRA"] = Decimal("10000")
    sample_ctx["CONVEYANCE"] = Decimal("2000")
    sample_ctx["TOTAL_EARNINGS"] = Decimal("32000")
    sample_ctx["contract"] = AttrDict({
        "wage": Decimal("50000"), "monthly_gross_target": Decimal("50000"),
        "annual_ctc": Decimal("600000"), "daily_rate": Decimal("2272.73"),
        "hourly_rate": Decimal("284.09"), "overtime_hourly_rate": Decimal("500"),
        "pf_applicable": True, "esi_applicable": False, "pt_applicable": True,
        "tds_applicable": True, "lwf_applicable": False, "state_name": "Karnataka", "tax_regime": "new_regime",
    })
    sample_ctx["version"] = sample_ctx["contract"]
    sample_ctx["employee"] = AttrDict({
        "id": 1, "name": "Sample Employee", "pf_applicable": True, "is_pf_applicable": True,
        "esi_applicable": False, "is_esi_applicable": False, "pt_applicable": True,
        "tds_applicable": True, "department": "Engineering", "country": "IN", "state": "Karnataka",
    })
    sample_ctx["payslip"] = AttrDict({"month": 12, "year": 2026, "currency": "INR"})
    sample_ctx["company"] = AttrDict({"id": 1, "name": "NexusHRMS", "currency": "INR"})
    sample_ctx["worked_days"] = AttrDict({
        "WORK100": AttrDict({"number_of_days": Decimal("22"), "number_of_hours": Decimal("176"), "is_paid": True}),
        "OVERTIME": AttrDict({"number_of_days": Decimal("0"), "number_of_hours": Decimal("4"), "is_paid": True}),
    }, default_zero=True)
    sample_ctx["inputs"] = AttrDict({"BONUS": DecimalVal("5000"), "INCENTIVE": DecimalVal("2000")}, default_zero=True)
    sample_ctx["categories"] = AttrDict({
        "BASIC": DecimalVal("20000"), "ALLOWANCE": DecimalVal("12000"), "GROSS": DecimalVal("50000"),
        "DEDUCTION": DecimalVal("2000"), "NET": DecimalVal("48000"),
    }, default_zero=True)
    sample_ctx["rules"] = AttrDict({"BASIC": DecimalVal("20000"), "HRA": DecimalVal("10000")}, default_zero=True)
    sample_ctx["result_rules"] = sample_ctx["rules"]
    sample_ctx["parameters"] = AttrDict({"PF_CEILING": Decimal("15000"), "ESI_CEILING": Decimal("21000")}, default_zero=True)
    sample_ctx["attendance"] = AttrDict({"present_days": Decimal("22"), "overtime_hours": Decimal("4"), "unpaid_leave_days": Decimal("0")})

    vars_used: List[str] = []
    try:
        if amount_select == "code" and formula_expr:
            vars_used = SafeOdooScriptEvaluator.validate_script(formula_expr)
            out = SafeOdooScriptEvaluator.execute_script(formula_expr, sample_ctx)
            sample_out = float(Decimal(str(out["result"])) * Decimal(str(out["result_qty"])) * (Decimal(str(out["result_rate"])) / Decimal("100")))
        else:
            if condition_select == "python" and condition_python:
                if "\n" not in condition_python and "result" not in condition_python:
                    vars_used.extend(SafeOdooScriptEvaluator.validate_expr(condition_python))
                else:
                    vars_used.extend(SafeOdooScriptEvaluator.validate_script(condition_python))
            if amount_percentage_base and amount_select == "percentage":
                vars_used.extend(SafeOdooScriptEvaluator.validate_expr(amount_percentage_base))
            if quantity_expr and amount_select in ("fix", "percentage"):
                vars_used.extend(SafeOdooScriptEvaluator.validate_expr(quantity_expr))

            target_expr = formula_expr or amount_percentage_base or "0"
            if target_expr.strip():
                vars_used.extend(SafeOdooScriptEvaluator.validate_expr(target_expr))
            vars_used = list(dict.fromkeys(vars_used))

            # Unknown top-level variable check for legacy formulas
            roots_only = [v.split(".")[0] for v in vars_used]
            unknown = [v for v in roots_only if v not in known_vars]
            if unknown:
                return {"valid": False, "error": f"Unknown component/variable(s): {', '.join(unknown)}", "variables": vars_used}
            if rule_code and rule_code.upper() in vars_used:
                return {"valid": False, "error": f"Circular dependency detected: {rule_code.upper()} references itself", "variables": vars_used}
            sample_out = float(Decimal(str(SafeOdooScriptEvaluator.evaluate_expr(target_expr, sample_ctx))))
    except FormulaValidationError as exc:
        return {"valid": False, "error": str(exc), "variables": vars_used}

    return {"valid": True, "variables": vars_used, "sample_output": round(sample_out, 2), "warnings": []}
