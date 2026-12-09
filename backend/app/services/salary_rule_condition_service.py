"""
Odoo Salary Rule Condition Evaluation Service.
Supports: Always True (none), Range, Other Input, Salary Input, Domain, and Safe Python Expression.
"""
from decimal import Decimal
from typing import Any, Dict, List, Tuple
from app.services.salary_rule_computation_service import SafeOdooScriptEvaluator, _to_dec


def _lookup_operand(path: str, data_ctx: Dict[str, Any]) -> Any:
    if path in data_ctx:
        return data_ctx[path]
    parts = path.split(".")
    cur: Any = data_ctx
    for p in parts:
        if isinstance(cur, dict) and p in cur:
            cur = cur[p]
        elif hasattr(cur, p) and not p.startswith("_"):
            cur = getattr(cur, p)
        else:
            return None
    return cur


def _eval_single_condition(left_val: Any, op: str, right_raw: str) -> bool:
    if op == "is_empty":
        return left_val is None or str(left_val).strip() == ""
    if op == "contains":
        return str(right_raw or "").lower() in str(left_val or "").lower()
    if isinstance(left_val, bool):
        r_bool = str(right_raw).strip().lower() in ("true", "1", "yes")
        return (left_val == r_bool) if op == "eq" else (left_val != r_bool)
    try:
        l_num = Decimal(str(left_val))
        r_num = Decimal(str(right_raw))
        if op == "eq":
            return l_num == r_num
        if op == "neq":
            return l_num != r_num
        if op == "gt":
            return l_num > r_num
        if op == "lt":
            return l_num < r_num
        if op == "gte":
            return l_num >= r_num
        if op == "lte":
            return l_num <= r_num
    except Exception:
        pass
    l_str = str(left_val or "").strip().lower()
    r_str = str(right_raw or "").strip().lower()
    if op == "eq":
        return l_str == r_str
    if op == "neq":
        return l_str != r_str
    return False


def evaluate_domain_conditions(conditions: List[Any], data_ctx: Dict[str, Any]) -> bool:
    if not conditions:
        return True
    result = None
    for cond in conditions:
        left_val = _lookup_operand(cond.left_operand, data_ctx)
        matched = _eval_single_condition(left_val, cond.operator, cond.right_value)
        if result is None:
            result = matched
        elif (cond.logic_op or "AND").upper() == "OR":
            result = result or matched
        else:
            result = result and matched
    return True if result is None else result


def evaluate_rule_condition(
    rule: Any,
    domain_conditions: List[Any],
    eval_ctx: Dict[str, Any],
) -> Tuple[bool, str]:
    """Evaluate a SalaryRule's configured condition mode."""
    csel = (getattr(rule, "condition_select", "none") or "none").lower()

    # Check depends_on_rule_id if configured
    dep_id = getattr(rule, "depends_on_rule_id", None)
    if dep_id:
        res_rules = eval_ctx.get("result_rules", {})
        dep_found = any(getattr(v, "total", Decimal("0")) != Decimal("0") for v in res_rules.values())
        if not dep_found:
            return False, "Depends on rule value not active"

    if csel == "range":
        expr = str(getattr(rule, "condition_range", "contract.wage") or "contract.wage")
        val = _to_dec(SafeOdooScriptEvaluator.evaluate_expr(expr, eval_ctx))
        mn = _to_dec(getattr(rule, "condition_range_min", 0))
        mx = _to_dec(getattr(rule, "condition_range_max", 0))
        if mx > 0 or mn < 0:
            ok = mn <= val <= mx
            return ok, f"Range check: {mn} <= {expr} ({val}) <= {mx} -> {ok}"
        ok = val >= mn
        return ok, f"Range check: {expr} ({val}) >= {mn} -> {ok}"

    if csel == "input":
        icode = str(getattr(rule, "condition_other_input_code", "") or "").upper().strip()
        inputs_map = eval_ctx.get("inputs", {})
        val = _to_dec(inputs_map[icode]) if icode and icode in inputs_map else Decimal("0")
        ok = val != Decimal("0")
        return ok, f"Other Input '{icode}' = {val} -> {ok}"

    if csel == "salary_input":
        icode = str(getattr(rule, "condition_other_input_code", "") or getattr(rule, "code", "")).upper().strip()
        inputs_map = eval_ctx.get("inputs", {})
        val = _to_dec(inputs_map[icode]) if icode in inputs_map else _to_dec(getattr(rule, "input_default_value", 0))
        ok = val != Decimal("0")
        return ok, f"Salary Input '{icode}' = {val} -> {ok}"

    if csel == "python":
        py_code = str(getattr(rule, "condition_python", "result = True") or "result = True")
        # Support either single expression or `result = ...` script
        if "\n" not in py_code and "result" not in py_code:
            ok = bool(SafeOdooScriptEvaluator.evaluate_expr(py_code, eval_ctx))
        else:
            out = SafeOdooScriptEvaluator.execute_script(py_code, eval_ctx)
            ok = bool(out.get("result", False))
        return ok, f"Python Condition -> {ok}"

    # "none" or "domain" fallback (preserves legacy SalaryRuleCondition rows cleanly)
    if domain_conditions:
        ok = evaluate_domain_conditions(domain_conditions, eval_ctx)
        return ok, f"Domain Conditions ({len(domain_conditions)}) -> {ok}"

    return True, "Always True"
