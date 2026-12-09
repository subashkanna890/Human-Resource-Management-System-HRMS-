"""
Safe AST Formula Evaluator, Condition Evaluator & Dynamic Salary Rules Engine.
Zero eval()/exec() execution. Uses Decimal arithmetic throughout.
"""
import ast
from datetime import datetime, timedelta
from decimal import Decimal, ROUND_HALF_UP, InvalidOperation
from typing import Any, Dict, List, Optional, Tuple


class FormulaValidationError(ValueError):
    """Raised when a formula or rule dependency is invalid."""


ALLOWED_FUNCTIONS = {"min", "max", "round", "abs", "pct"}


def to_dec(val: Any) -> Decimal:
    if val is None or val == "":
        return Decimal("0")
    if isinstance(val, Decimal):
        return val
    try:
        return Decimal(str(val))
    except (InvalidOperation, ValueError):
        return Decimal("0")


def apply_rounding(val: Decimal, mode: str = "nearest_rupee") -> Decimal:
    if mode == "two_decimals":
        return val.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    return val.quantize(Decimal("1"), rounding=ROUND_HALF_UP)


def mask_sensitive(value: str, visible_end: int = 4) -> str:
    if not value:
        return "—"
    s = str(value).strip()
    if len(s) <= visible_end:
        return "*" * len(s)
    return ("X" * max(4, len(s) - visible_end)) + s[-visible_end:]


def amount_to_inr_words(amount: Decimal) -> str:
    rupees = int(apply_rounding(to_dec(amount), "nearest_rupee"))
    if rupees == 0:
        return "Zero Rupees Only"
    ones = [
        "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
        "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
        "Seventeen", "Eighteen", "Nineteen",
    ]
    tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"]

    def two_digits(n: int) -> str:
        if n < 20:
            return ones[n]
        return (tens[n // 10] + (" " + ones[n % 10] if n % 10 else "")).strip()

    def three_digits(n: int) -> str:
        if n < 100:
            return two_digits(n)
        rem = n % 100
        return (ones[n // 100] + " Hundred" + (" " + two_digits(rem) if rem else "")).strip()

    parts = []
    crores = rupees // 10000000
    rupees %= 10000000
    lakhs = rupees // 100000
    rupees %= 100000
    thousands = rupees // 1000
    hundreds = rupees % 1000
    if crores:
        parts.append(f"{three_digits(crores)} Crore")
    if lakhs:
        parts.append(f"{two_digits(lakhs)} Lakh")
    if thousands:
        parts.append(f"{two_digits(thousands)} Thousand")
    if hundreds:
        parts.append(three_digits(hundreds))
    return " ".join(parts) + " Rupees Only"


class SafeFormulaEvaluator:
    """Strict AST-based arithmetic formula validator & evaluator."""

    @staticmethod
    def extract_variables(expr: str) -> List[str]:
        if not expr or not expr.strip():
            return []
        try:
            tree = ast.parse(expr.strip(), mode="eval")
        except SyntaxError as exc:
            raise FormulaValidationError(f"Invalid formula syntax: {exc.msg}") from exc
        vars_found: List[str] = []
        SafeFormulaEvaluator._validate_node(tree.body, vars_found)
        return list(dict.fromkeys(vars_found))

    @staticmethod
    def _validate_node(node: ast.AST, vars_found: List[str]) -> None:
        if isinstance(node, ast.Constant):
            if not isinstance(node.value, (int, float)):
                raise FormulaValidationError(f"Unsupported constant type in formula: {type(node.value).__name__}")
            return
        if isinstance(node, ast.Name):
            if node.id.startswith("__"):
                raise FormulaValidationError("Restricted identifier in formula")
            if node.id not in ALLOWED_FUNCTIONS:
                vars_found.append(node.id)
            return
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.UAdd, ast.USub)):
            SafeFormulaEvaluator._validate_node(node.operand, vars_found)
            return
        if isinstance(node, ast.BinOp) and isinstance(node.op, (ast.Add, ast.Sub, ast.Mult, ast.Div, ast.Mod)):
            SafeFormulaEvaluator._validate_node(node.left, vars_found)
            SafeFormulaEvaluator._validate_node(node.right, vars_found)
            return
        if isinstance(node, ast.Call):
            if not isinstance(node.func, ast.Name) or node.func.id not in ALLOWED_FUNCTIONS:
                fname = getattr(node.func, "id", type(node.func).__name__)
                raise FormulaValidationError(f"Function '{fname}' is not permitted in salary formulas")
            if node.keywords:
                raise FormulaValidationError("Keyword arguments are not permitted in salary formulas")
            for arg in node.args:
                SafeFormulaEvaluator._validate_node(arg, vars_found)
            return
        raise FormulaValidationError(f"Disallowed formula construct: {type(node).__name__}")

    @classmethod
    def evaluate(cls, expr: str, context: Dict[str, Any]) -> Decimal:
        if not expr or not expr.strip():
            return Decimal("0")
        try:
            tree = ast.parse(expr.strip(), mode="eval")
        except SyntaxError as exc:
            raise FormulaValidationError(f"Invalid formula syntax: {exc.msg}") from exc
        cls._validate_node(tree.body, [])
        return cls._eval_node(tree.body, context)

    @classmethod
    def _eval_node(cls, node: ast.AST, context: Dict[str, Any]) -> Decimal:
        if isinstance(node, ast.Constant):
            return to_dec(node.value)
        if isinstance(node, ast.Name):
            if node.id not in context:
                raise FormulaValidationError(f"Missing variable or component '{node.id}' at this calculation step")
            return to_dec(context[node.id])
        if isinstance(node, ast.UnaryOp):
            val = cls._eval_node(node.operand, context)
            return val if isinstance(node.op, ast.UAdd) else -val
        if isinstance(node, ast.BinOp):
            left = cls._eval_node(node.left, context)
            right = cls._eval_node(node.right, context)
            if isinstance(node.op, ast.Add):
                return left + right
            if isinstance(node.op, ast.Sub):
                return left - right
            if isinstance(node.op, ast.Mult):
                return left * right
            if isinstance(node.op, ast.Div):
                if right == Decimal("0"):
                    raise FormulaValidationError("Division by zero in formula")
                return left / right
            if isinstance(node.op, ast.Mod):
                if right == Decimal("0"):
                    raise FormulaValidationError("Modulo by zero in formula")
                return left % right
        if isinstance(node, ast.Call):
            fname = node.func.id
            args = [cls._eval_node(a, context) for a in node.args]
            if fname == "min":
                if not args:
                    raise FormulaValidationError("min() requires at least 1 argument")
                return min(args)
            if fname == "max":
                if not args:
                    raise FormulaValidationError("max() requires at least 1 argument")
                return max(args)
            if fname == "abs":
                if len(args) != 1:
                    raise FormulaValidationError("abs() requires exactly 1 argument")
                return abs(args[0])
            if fname == "round":
                if not (1 <= len(args) <= 2):
                    raise FormulaValidationError("round() requires 1 or 2 arguments")
                places = int(args[1]) if len(args) == 2 else 0
                quant = Decimal("1") if places <= 0 else Decimal("1." + ("0" * places)).normalize()
                if places > 0:
                    quant = Decimal("0." + ("0" * (places - 1)) + "1")
                return args[0].quantize(quant, rounding=ROUND_HALF_UP)
            if fname == "pct":
                if len(args) != 2:
                    raise FormulaValidationError("pct(amount, percent) requires 2 arguments")
                return (args[0] * args[1]) / Decimal("100")
        raise FormulaValidationError("Unsupported expression node")


def resolve_rule_order(rules: List[Any]) -> List[Any]:
    """
    Validate rule references & circular dependencies and return rules ordered
    in valid dependency + sequence execution order.
    """
    by_code = {r.code: r for r in rules}
    deps: Dict[str, List[str]] = {}
    for r in rules:
        r_deps: List[str] = []
        if getattr(r, "calc_method", "") == "pct_component" and getattr(r, "base_component_code", ""):
            if r.base_component_code in by_code and r.base_component_code != r.code:
                r_deps.append(r.base_component_code)
            elif r.base_component_code == r.code:
                raise FormulaValidationError(f"Circular dependency detected: {r.code} references itself")
        if getattr(r, "calc_method", "") in ("formula", "balance") and getattr(r, "formula_expr", ""):
            vars_used = SafeFormulaEvaluator.extract_variables(r.formula_expr)
            for v in vars_used:
                if v == r.code:
                    raise FormulaValidationError(f"Circular dependency detected: {r.code} references itself")
                if v in by_code:
                    r_deps.append(v)
        deps[r.code] = list(dict.fromkeys(r_deps))

    # DFS cycle detection + topological sort preserving sequence priority
    state: Dict[str, int] = {}  # 0=unvisited, 1=visiting, 2=visited
    ordered: List[Any] = []
    sorted_rules = sorted(rules, key=lambda x: (getattr(x, "sequence", 10), getattr(x, "id", 0) or 0))

    def dfs(code: str, trail: List[str]):
        st = state.get(code, 0)
        if st == 1:
            cycle = " -> ".join(trail[trail.index(code):] + [code])
            raise FormulaValidationError(f"Circular dependency detected: {cycle}")
        if st == 2:
            return
        state[code] = 1
        for d in deps.get(code, []):
            dfs(d, trail + [code])
        state[code] = 2
        ordered.append(by_code[code])

    for r in sorted_rules:
        if state.get(r.code, 0) == 0:
            dfs(r.code, [])
    return ordered


def _lookup_operand(path: str, data_ctx: Dict[str, Any]) -> Any:
    if path in data_ctx:
        return data_ctx[path]
    parts = path.split(".")
    cur: Any = data_ctx
    for p in parts:
        if isinstance(cur, dict) and p in cur:
            cur = cur[p]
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
    # Try numeric comparison first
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


def evaluate_conditions(conditions: List[Any], data_ctx: Dict[str, Any]) -> bool:
    if not conditions:
        return True
    result: Optional[bool] = None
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


def compute_period_attendance_summary(
    emp: Any,
    period: Any,
    attendances: List[Any],
    leaves: List[Any],
    holidays: List[Any],
    unpaid_leave_type_names: set,
    work_entries: List[Any] = None,
) -> Dict[str, Decimal]:
    """
    Compute non-overlapping attendance, paid/unpaid leave, holiday, overtime & payable days.
    Only validated/approved leaves and finalized attendance punches are counted.
    """
    cal_days = Decimal(str(getattr(period, "calendar_days", 30) or 30))
    sched_days = to_dec(getattr(period, "scheduled_working_days", 22) or 22)
    weekly_off_days = max(Decimal("0"), cal_days - sched_days)

    p_start = getattr(period, "date_start", "2026-12-01")
    p_end = getattr(period, "date_end", "2026-12-31")

    # Track calendar dates covered by approved leaves to prevent double-deduction
    unpaid_dates = set()
    paid_leave_dates = set()
    for lv in leaves:
        if lv.employee_id != emp.id or lv.state != "validate":
            continue
        if lv.date_to < p_start or lv.date_from > p_end:
            continue
        try:
            d0 = max(datetime.strptime(lv.date_from, "%Y-%m-%d"), datetime.strptime(p_start, "%Y-%m-%d"))
            d1 = min(datetime.strptime(lv.date_to, "%Y-%m-%d"), datetime.strptime(p_end, "%Y-%m-%d"))
            cur = d0
            while cur <= d1:
                ds = cur.strftime("%Y-%m-%d")
                step_val = Decimal("0.5") if getattr(lv, "half_day", False) else Decimal("1")
                if lv.leave_type_name in unpaid_leave_type_names or "unpaid" in (lv.leave_type_name or "").lower() or "lop" in (lv.leave_type_name or "").lower():
                    unpaid_dates.add((ds, step_val))
                else:
                    paid_leave_dates.add((ds, step_val))
                cur += timedelta(days=1)
        except Exception:
            pass

    paid_leave_days = sum((x[1] for x in paid_leave_dates), Decimal("0"))
    unpaid_leave_days = sum((x[1] for x in unpaid_dates), Decimal("0"))

    period_holidays = [
        h for h in holidays
        if h.country_code == emp.country_code and not h.is_optional and p_start <= h.date <= p_end
    ]
    holiday_days = Decimal(str(len(period_holidays)))

    # Overtime from attendance records and validated work entries in the period
    ot_hours = Decimal("0")
    present_dates = set()
    for a in attendances:
        if a.employee_id != emp.id:
            continue
        d_str = (a.check_in or "")[:10]
        if p_start <= d_str <= p_end:
            present_dates.add(d_str)
            ot_hours += to_dec(getattr(a, "overtime_hours", 0))
    for we in (work_entries or []):
        if we.employee_id == emp.id and we.work_entry_type == "OVERTIME" and we.state == "validated":
            d_str = (we.date_start or "")[:10]
            if p_start <= d_str <= p_end:
                ot_hours += to_dec(we.duration_hours)

    # Avoid double deducting: payable days = max(0, sched_days - unpaid_leave_days)
    # Present days reflects actual attendance + implicit full schedule when no biometric gap data exists
    recorded_present = Decimal(str(len(present_dates)))
    present_days = max(recorded_present, max(Decimal("0"), sched_days - unpaid_leave_days - paid_leave_days - holiday_days))
    payable_days = max(Decimal("0"), min(sched_days, sched_days - unpaid_leave_days))

    return {
        "calendar_days": cal_days,
        "scheduled_days": sched_days,
        "present_days": present_days,
        "paid_leave_days": paid_leave_days,
        "unpaid_leave_days": unpaid_leave_days,
        "holidays_days": holiday_days,
        "weekly_off_days": weekly_off_days,
        "payable_days": payable_days,
        "overtime_hours": ot_hours,
    }


def _evaluate_statutory_config(
    st_cfg: Any,
    slabs: List[Any],
    contract: Any,
    comp_map: Dict[str, Decimal],
    gross_so_far: Decimal,
) -> Decimal:
    if not st_cfg or not st_cfg.is_active:
        return Decimal("0")
    st_type = st_cfg.statutory_type
    basis_code = (st_cfg.wage_basis or "BASIC").upper()
    if basis_code == "GROSS":
        base_wage = gross_so_far
    elif basis_code == "PF_WAGES":
        base_wage = comp_map.get("PF_WAGES", comp_map.get("BASIC", gross_so_far))
    else:
        base_wage = comp_map.get(basis_code, comp_map.get("BASIC", gross_so_far))

    ceiling = to_dec(st_cfg.wage_ceiling)

    if st_type in ("PF_EMP", "PF_EMPLR"):
        if not getattr(contract, "pf_applicable", True):
            return Decimal("0")
        capped = min(base_wage, ceiling) if (st_cfg.enforce_ceiling and ceiling > 0) else base_wage
        amt = (capped * to_dec(st_cfg.percentage)) / Decimal("100")
        return apply_rounding(amt, "nearest_rupee")

    if st_type in ("ESI_EMP", "ESI_EMPLR"):
        if not getattr(contract, "esi_applicable", True):
            return Decimal("0")
        # In India ESI applies only if gross wage <= configured ceiling (e.g., 21,000)
        if ceiling > 0 and gross_so_far > ceiling:
            return Decimal("0")
        amt = (gross_so_far * to_dec(st_cfg.percentage)) / Decimal("100")
        return apply_rounding(amt, "nearest_rupee")

    if st_type == "PT":
        if not getattr(contract, "pt_applicable", True):
            return Decimal("0")
        for sb in slabs:
            mn = to_dec(sb.min_wage)
            mx = to_dec(sb.max_wage) if sb.max_wage is not None else None
            if gross_so_far >= mn and (mx is None or gross_so_far <= mx):
                if to_dec(sb.fixed_amount) > 0:
                    return apply_rounding(to_dec(sb.fixed_amount), "nearest_rupee")
                return apply_rounding((gross_so_far * to_dec(sb.rate_pct)) / Decimal("100"), "nearest_rupee")
        return Decimal("0")

    if st_type == "TDS":
        if not getattr(contract, "tds_applicable", True):
            return Decimal("0")
        annual_gross = gross_so_far * Decimal("12")
        std_ded = Decimal("75000") if (getattr(contract, "tax_regime", "new_regime") == "new_regime") else Decimal("50000")
        taxable = max(Decimal("0"), annual_gross - std_ded)
        if getattr(contract, "tax_regime", "new_regime") == "new_regime" and taxable <= Decimal("1200000"):
            return Decimal("0")
        annual_tax = Decimal("0")
        for sb in sorted(slabs, key=lambda s: to_dec(s.min_wage)):
            mn = to_dec(sb.min_wage)
            mx = to_dec(sb.max_wage) if sb.max_wage is not None else None
            if taxable <= mn:
                continue
            upper = min(taxable, mx) if mx is not None else taxable
            band = max(Decimal("0"), upper - mn)
            annual_tax += (band * to_dec(sb.rate_pct)) / Decimal("100")
        monthly_tds = annual_tax / Decimal("12")
        return apply_rounding(monthly_tds, "nearest_rupee")

    if st_type == "GRATUITY":
        amt = (comp_map.get("BASIC", Decimal("0")) * to_dec(st_cfg.percentage)) / Decimal("100")
        return apply_rounding(amt, "nearest_rupee")

    if st_type == "LWF":
        if not getattr(contract, "lwf_applicable", False):
            return Decimal("0")
        return apply_rounding(to_dec(st_cfg.min_amount or st_cfg.percentage), "nearest_rupee")

    pct_val = to_dec(st_cfg.percentage)
    return apply_rounding((base_wage * pct_val) / Decimal("100"), "nearest_rupee")


def calculate_employee_payroll(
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
    adjustments: List[Any] = None,
    effective_date: str = "2026-12-01",
) -> Dict[str, Any]:
    """
    Execute configured Salary Rules in dependency order using Decimal precision,
    prorate according to attendance/leave, compute statutory rules, and return
    structured Payslip + Line items.
    """
    ordered_rules = resolve_rule_order([r for r in rules if r.is_active])

    gross_target = to_dec(getattr(contract, "monthly_gross_target", 0))
    annual_ctc = to_dec(getattr(contract, "annual_ctc", 0)) or (gross_target * Decimal("12"))
    proration_policy = getattr(contract, "proration_policy", "working_days") or "working_days"
    denom = att_summary["calendar_days"] if proration_policy == "calendar_days" else att_summary["scheduled_days"]
    if denom <= 0:
        denom = Decimal("1")
    proration_ratio = min(Decimal("1"), att_summary["payable_days"] / denom)

    # Context for Formula & Condition Engines
    formula_ctx: Dict[str, Decimal] = {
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
        "DAILY_RATE": to_dec(getattr(contract, "daily_rate", 0)),
        "HOURLY_RATE": to_dec(getattr(contract, "hourly_rate", 0)),
        "OT_RATE": to_dec(getattr(contract, "overtime_hourly_rate", 0)),
        "PRORATION_RATIO": proration_ratio,
        **parameters,
    }

    cond_ctx: Dict[str, Any] = {
        "employee": {
            "pf_applicable": bool(getattr(contract, "pf_applicable", True)),
            "esi_applicable": bool(getattr(contract, "esi_applicable", True)),
            "pt_applicable": bool(getattr(contract, "pt_applicable", True)),
            "tds_applicable": bool(getattr(contract, "tds_applicable", True)),
            "lwf_applicable": bool(getattr(contract, "lwf_applicable", False)),
            "department": getattr(emp, "department_name", ""),
            "designation": getattr(emp, "job_title", ""),
            "state": getattr(contract, "state_name", "Karnataka"),
            "tax_regime": getattr(contract, "tax_regime", "new_regime"),
            "overtime_hours": att_summary["overtime_hours"],
        },
        "attendance": {
            "present_days": att_summary["present_days"],
            "paid_leave_days": att_summary["paid_leave_days"],
            "unpaid_leave_days": att_summary["unpaid_leave_days"],
            "payable_days": att_summary["payable_days"],
            "overtime_hours": att_summary["overtime_hours"],
        },
        "GROSS_TARGET": gross_target,
        "CTC": annual_ctc,
    }

    lines: List[Dict[str, Any]] = []
    full_comp_values: Dict[str, Decimal] = {}
    prorated_comp_values: Dict[str, Decimal] = {}

    # 1. Execute Earnings & Attendance-based rules first, then Deductions & Employer Contributions
    earnings_rules = [r for r in ordered_rules if r.category == "earning"]
    non_earnings_rules = [r for r in ordered_rules if r.category != "earning"]

    prior_earnings_full = Decimal("0")
    prior_earnings_prorated = Decimal("0")

    def run_rule_group(group: List[Any], is_earning: bool):
        nonlocal prior_earnings_full, prior_earnings_prorated
        for r in group:
            # Effective date check
            if r.effective_from and effective_date < r.effective_from:
                continue
            if r.effective_to and effective_date > r.effective_to:
                continue

            comp = components_by_id.get(r.component_id)
            if not comp or not comp.is_active:
                continue

            # Update dynamic context
            cond_ctx["BASIC"] = prorated_comp_values.get("BASIC", Decimal("0"))
            cond_ctx["GROSS"] = prior_earnings_prorated
            formula_ctx["TOTAL_EARNINGS"] = prior_earnings_prorated
            formula_ctx["GROSS"] = prior_earnings_prorated
            formula_ctx["PF_WAGES"] = sum(
                (val for code, val in prorated_comp_values.items() if any(c.code == code and c.is_pf_wage for c in components_by_id.values())),
                Decimal("0"),
            ) or prorated_comp_values.get("BASIC", Decimal("0"))

            if not evaluate_conditions(conditions_by_rule.get(r.id, []), cond_ctx):
                continue

            trace = ""
            full_amt = Decimal("0")
            prorated_amt = Decimal("0")

            # Employee-specific override takes precedence
            if comp.id in overrides_by_comp_id:
                full_amt = overrides_by_comp_id[comp.id]
                prorated_amt = full_amt * proration_ratio if r.is_prorated else full_amt
                trace = f"Employee override ({full_amt})"
            else:
                cm = r.calc_method
                if cm == "fixed":
                    full_amt = to_dec(r.fixed_amount)
                    trace = f"Fixed {full_amt}"
                elif cm == "pct_gross":
                    pct = to_dec(r.percentage)
                    full_amt = (gross_target * pct) / Decimal("100")
                    trace = f"{pct}% of Gross Target ({gross_target})"
                elif cm == "pct_ctc":
                    pct = to_dec(r.percentage)
                    full_amt = ((annual_ctc / Decimal("12")) * pct) / Decimal("100")
                    trace = f"{pct}% of Monthly CTC"
                elif cm == "pct_basic":
                    pct = to_dec(r.percentage)
                    base_b = full_comp_values.get("BASIC", Decimal("0"))
                    full_amt = (base_b * pct) / Decimal("100")
                    trace = f"{pct}% of BASIC ({base_b})"
                elif cm == "pct_component":
                    pct = to_dec(r.percentage)
                    base_c = full_comp_values.get(r.base_component_code, Decimal("0"))
                    full_amt = (base_c * pct) / Decimal("100")
                    trace = f"{pct}% of {r.base_component_code} ({base_c})"
                elif cm == "balance":
                    full_amt = max(Decimal("0"), gross_target - prior_earnings_full)
                    trace = f"Balance: Gross Target ({gross_target}) - Prior Earnings ({prior_earnings_full})"
                elif cm == "formula":
                    formula_ctx["TOTAL_EARNINGS"] = prior_earnings_full
                    formula_ctx["GROSS"] = prior_earnings_full if is_earning else prior_earnings_prorated
                    full_amt = SafeFormulaEvaluator.evaluate(r.formula_expr, formula_ctx)
                    trace = f"Formula: {r.formula_expr}"
                elif cm == "hourly":
                    rate = to_dec(getattr(contract, "overtime_hourly_rate", 0)) or to_dec(r.fixed_amount)
                    full_amt = att_summary["overtime_hours"] * rate
                    prorated_amt = full_amt
                    trace = f"{att_summary['overtime_hours']} hrs × {rate}"
                elif cm == "daily":
                    rate = to_dec(getattr(contract, "daily_rate", 0)) or to_dec(r.fixed_amount)
                    full_amt = att_summary["payable_days"] * rate
                    prorated_amt = full_amt
                    trace = f"{att_summary['payable_days']} days × {rate}"
                elif cm == "attendance":
                    full_amt = to_dec(r.fixed_amount)
                    prorated_amt = full_amt * proration_ratio
                    trace = f"Attendance prorated ({att_summary['payable_days']}/{denom})"
                elif cm in ("statutory", "slab"):
                    st_state = getattr(contract, "state_name", "Karnataka") or "Karnataka"
                    emp_regime = getattr(contract, "tax_regime", "new_regime") or "new_regime"
                    matching = [
                        sc for sc in statutory_configs
                        if sc.is_active
                        and sc.statutory_type == r.statutory_type
                        and (sc.effective_from <= effective_date if sc.effective_from else True)
                        and (not sc.effective_to or effective_date <= sc.effective_to)
                        and (sc.state_name in ("ALL", st_state))
                        and (r.statutory_type != "TDS" or sc.tax_regime == emp_regime)
                    ]
                    chosen = sorted(matching, key=lambda s: 0 if s.state_name == st_state else 1)[0] if matching else None
                    amt = _evaluate_statutory_config(
                        chosen,
                        slabs_by_cfg_id.get(chosen.id, []) if chosen else [],
                        contract,
                        prorated_comp_values,
                        prior_earnings_prorated,
                    )
                    full_amt = amt
                    prorated_amt = amt
                    trace = f"Statutory {r.statutory_type}" + (f" ({chosen.state_name})" if chosen else " (No active config)")

                if cm not in ("hourly", "daily", "attendance", "statutory", "slab"):
                    prorated_amt = full_amt * proration_ratio if (is_earning and r.is_prorated) else full_amt

            full_amt = apply_rounding(max(Decimal("0"), full_amt), r.rounding_mode)
            prorated_amt = apply_rounding(max(Decimal("0"), prorated_amt), r.rounding_mode)

            # Avoid adding zero-amount statutory/conditional noise lines except primary earnings
            if prorated_amt == Decimal("0") and not is_earning:
                continue

            full_comp_values[comp.code] = full_amt
            prorated_comp_values[comp.code] = prorated_amt
            formula_ctx[comp.code] = full_amt if is_earning else prorated_amt
            if comp.code == "BASIC":
                formula_ctx["BASIC"] = prorated_amt

            if is_earning:
                prior_earnings_full += full_amt
                prior_earnings_prorated += prorated_amt

            lines.append({
                "component_id": comp.id,
                "rule_code": r.code,
                "component_code": comp.code,
                "component_name": comp.name,
                "category": comp.category,
                "sequence": r.sequence,
                "full_amount": full_amt,
                "prorated_amount": prorated_amt,
                "formula_trace": trace,
            })

    run_rule_group(earnings_rules, is_earning=True)

    # Apply approved period Adjustments (bonuses, arrears, loan/advance recoveries) before statutory deductions
    for adj in (adjustments or []):
        if adj.status != "approved":
            continue
        amt = apply_rounding(to_dec(adj.amount), "nearest_rupee")
        is_add = adj.adjustment_type in (
            "bonus",
            "incentive",
            "arrears",
            "overtime",
            "salary_correction",
            "additional_earnings",
        )
        cat = "earning" if is_add else "employee_deduction"
        if is_add:
            prior_earnings_prorated += amt
        lines.append({
            "component_id": None,
            "rule_code": f"ADJ_{adj.adjustment_type.upper()}",
            "component_code": adj.component_code or adj.adjustment_type.upper(),
            "component_name": f"{adj.adjustment_type.replace('_', ' ').title()}: {adj.reason or ''}".strip(": "),
            "category": cat,
            "sequence": 45 if is_add else 95,
            "full_amount": amt,
            "prorated_amount": amt,
            "formula_trace": f"Payroll Adjustment ({adj.adjustment_type})",
        })

    run_rule_group(non_earnings_rules, is_earning=False)

    gross_earnings = sum((l["prorated_amount"] for l in lines if l["category"] == "earning"), Decimal("0"))
    total_deductions = sum((l["prorated_amount"] for l in lines if l["category"] == "employee_deduction"), Decimal("0"))
    employer_contributions = sum((l["prorated_amount"] for l in lines if l["category"] == "employer_contribution"), Decimal("0"))
    net_payable = apply_rounding(max(Decimal("0"), gross_earnings - total_deductions), "nearest_rupee")

    return {
        "gross_earnings": gross_earnings,
        "total_deductions": total_deductions,
        "employer_contributions": employer_contributions,
        "net_payable": net_payable,
        "amount_in_words": amount_to_inr_words(net_payable),
        "lines": sorted(lines, key=lambda x: x["sequence"]),
        "attendance_summary": att_summary,
        "proration_ratio": proration_ratio,
    }
