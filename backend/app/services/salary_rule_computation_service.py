"""
Odoo Salary Rule Computation Service & Restricted AST Script Sandbox.
Guarantees ZERO use of Python eval() or exec(), enforcing step and timeout limits.
Computes amount, quantity, rate, and total = amount * quantity * (rate / 100).
"""
import ast
import time
from decimal import Decimal, ROUND_HALF_UP, InvalidOperation
from typing import Any, Dict, List, Optional, Tuple
from app.services.salary_category_service import DecimalVal, FormulaValidationError
from app.services.salary_rule_evaluation_context import AttrDict

ALLOWED_FUNCS = {"min", "max", "round", "abs", "pct", "int", "float", "bool", "str", "len"}
SAFE_ATTR_WHITELIST = {"get"}
MAX_AST_STEPS = 500
MAX_EXEC_MS = 50.0


def _to_dec(val: Any) -> Decimal:
    if isinstance(val, bool):
        return Decimal("1") if val else Decimal("0")
    if isinstance(val, Decimal):
        return val
    if val is None or val == "":
        return Decimal("0")
    try:
        return Decimal(str(val))
    except (InvalidOperation, ValueError):
        return Decimal("0")


def _apply_rounding(val: Decimal, mode: str = "nearest_rupee") -> Decimal:
    if mode == "two_decimals":
        return val.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    return val.quantize(Decimal("1"), rounding=ROUND_HALF_UP)


class SafeOdooScriptEvaluator:
    """
    Pure-AST sandbox for evaluating Odoo-style Python expressions (`mode="eval"`)
    and multi-line rules (`result = ...; result_qty = ...; result_rate = ...`).
    """

    @staticmethod
    def validate_script(code: str) -> List[str]:
        """Validate AST structure and extract top-level referenced names."""
        if not code or not code.strip():
            return []
        try:
            tree = ast.parse(code.strip(), mode="exec")
        except SyntaxError as exc:
            raise FormulaValidationError(f"Syntax error on line {exc.lineno}: {exc.msg}") from exc
        refs: List[str] = []
        SafeOdooScriptEvaluator._check_block(tree.body, set(), refs)
        return list(dict.fromkeys(refs))

    @staticmethod
    def validate_expr(expr: str) -> List[str]:
        if not expr or not expr.strip():
            return []
        try:
            tree = ast.parse(expr.strip(), mode="eval")
        except SyntaxError as exc:
            raise FormulaValidationError(f"Syntax error in expression: {exc.msg}") from exc
        refs: List[str] = []
        SafeOdooScriptEvaluator._check_expr(tree.body, set(), refs)
        return list(dict.fromkeys(refs))

    @staticmethod
    def _check_block(stmts: List[ast.stmt], locals_set: set, refs: List[str]) -> None:
        for st in stmts:
            if isinstance(st, ast.Pass):
                continue
            if isinstance(st, ast.Expr):
                SafeOdooScriptEvaluator._check_expr(st.value, locals_set, refs)
                continue
            if isinstance(st, ast.Assign):
                SafeOdooScriptEvaluator._check_expr(st.value, locals_set, refs)
                for tgt in st.targets:
                    if not isinstance(tgt, ast.Name):
                        raise FormulaValidationError("Only simple variable assignments are allowed")
                    if tgt.id.startswith("_"):
                        raise FormulaValidationError(f"Restricted identifier '{tgt.id}'")
                    locals_set.add(tgt.id)
                continue
            if isinstance(st, ast.AugAssign):
                if not isinstance(st.target, ast.Name) or st.target.id.startswith("_"):
                    raise FormulaValidationError("Invalid augmented assignment target")
                if not isinstance(st.op, (ast.Add, ast.Sub, ast.Mult, ast.Div)):
                    raise FormulaValidationError("Unsupported augmented operator")
                SafeOdooScriptEvaluator._check_expr(st.value, locals_set, refs)
                locals_set.add(st.target.id)
                continue
            if isinstance(st, ast.If):
                SafeOdooScriptEvaluator._check_expr(st.test, locals_set, refs)
                SafeOdooScriptEvaluator._check_block(st.body, set(locals_set), refs)
                SafeOdooScriptEvaluator._check_block(st.orelse, set(locals_set), refs)
                continue
            raise FormulaValidationError(f"Statement '{type(st).__name__}' is not allowed in salary rule sandbox")

    @staticmethod
    def _check_expr(node: ast.AST, locals_set: set, refs: List[str]) -> None:
        if isinstance(node, ast.Constant):
            if not isinstance(node.value, (int, float, str, bool)) and node.value is not None:
                raise FormulaValidationError(f"Unsupported constant type: {type(node.value).__name__}")
            return
        if isinstance(node, ast.Name):
            if node.id.startswith("_") or node.id in ("eval", "exec", "open", "__import__", "compile", "globals", "locals"):
                raise FormulaValidationError(f"Restricted identifier '{node.id}'")
            if node.id not in ALLOWED_FUNCS and node.id not in ("True", "False", "None") and node.id not in locals_set:
                refs.append(node.id)
            return
        if isinstance(node, ast.Attribute):
            if node.attr.startswith("_"):
                raise FormulaValidationError(f"Restricted attribute '{node.attr}'")
            SafeOdooScriptEvaluator._check_expr(node.value, locals_set, refs)
            # Capture root.CODE hints like categories.BASIC, rules.BASIC, worked_days.WORK100, employee.department, etc.
            if (
                isinstance(node.value, ast.Attribute)
                and isinstance(node.value.value, ast.Name)
                and node.value.value.id == "worked_days"
            ):
                refs.append(f"worked_days.{node.value.attr}.{node.attr}")
            elif isinstance(node.value, ast.Name) and node.value.id in (
                "employee", "contract", "version", "payslip", "company",
                "categories", "rules", "result_rules", "inputs", "worked_days",
                "parameters", "attendance",
            ):
                refs.append(f"{node.value.id}.{node.attr}")
            return
        if isinstance(node, ast.Subscript):
            SafeOdooScriptEvaluator._check_expr(node.value, locals_set, refs)
            SafeOdooScriptEvaluator._check_expr(node.slice, locals_set, refs)
            if (
                isinstance(node.value, ast.Name)
                and node.value.id in (
                    "employee", "contract", "version", "payslip", "company",
                    "categories", "rules", "result_rules", "inputs", "worked_days",
                    "parameters", "attendance",
                )
                and isinstance(node.slice, ast.Constant)
                and isinstance(node.slice.value, str)
            ):
                refs.append(f"{node.value.id}.{node.slice.value}")
            return
        if isinstance(node, (ast.Tuple, ast.List)):
            for el in node.elts:
                SafeOdooScriptEvaluator._check_expr(el, locals_set, refs)
            return
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.UAdd, ast.USub, ast.Not)):
            SafeOdooScriptEvaluator._check_expr(node.operand, locals_set, refs)
            return
        if isinstance(node, ast.BinOp) and isinstance(node.op, (ast.Add, ast.Sub, ast.Mult, ast.Div, ast.FloorDiv, ast.Mod)):
            SafeOdooScriptEvaluator._check_expr(node.left, locals_set, refs)
            SafeOdooScriptEvaluator._check_expr(node.right, locals_set, refs)
            return
        if isinstance(node, ast.BoolOp) and isinstance(node.op, (ast.And, ast.Or)):
            for val in node.values:
                SafeOdooScriptEvaluator._check_expr(val, locals_set, refs)
            return
        if isinstance(node, ast.Compare):
            SafeOdooScriptEvaluator._check_expr(node.left, locals_set, refs)
            for op in node.ops:
                if not isinstance(op, (ast.Eq, ast.NotEq, ast.Lt, ast.LtE, ast.Gt, ast.GtE, ast.In, ast.NotIn, ast.Is, ast.IsNot)):
                    raise FormulaValidationError("Unsupported comparison operator")
            for cmp in node.comparators:
                SafeOdooScriptEvaluator._check_expr(cmp, locals_set, refs)
            return
        if isinstance(node, ast.IfExp):
            SafeOdooScriptEvaluator._check_expr(node.test, locals_set, refs)
            SafeOdooScriptEvaluator._check_expr(node.body, locals_set, refs)
            SafeOdooScriptEvaluator._check_expr(node.orelse, locals_set, refs)
            return
        if isinstance(node, ast.Call):
            if node.keywords:
                raise FormulaValidationError("Keyword arguments are not permitted in salary scripts")
            if isinstance(node.func, ast.Name):
                if node.func.id not in ALLOWED_FUNCS:
                    raise FormulaValidationError(f"Function '{node.func.id}' is not permitted in salary scripts")
            elif isinstance(node.func, ast.Attribute):
                if node.func.attr not in SAFE_ATTR_WHITELIST:
                    raise FormulaValidationError(f"Method '{node.func.attr}()' is not permitted in salary scripts")
                SafeOdooScriptEvaluator._check_expr(node.func.value, locals_set, refs)
            else:
                raise FormulaValidationError("Disallowed function call construct")
            for a in node.args:
                SafeOdooScriptEvaluator._check_expr(a, locals_set, refs)
            return
        raise FormulaValidationError(f"Disallowed script construct: {type(node).__name__}")

    @classmethod
    def evaluate_expr(cls, expr: str, context: Dict[str, Any]) -> Any:
        if not expr or not str(expr).strip():
            return Decimal("0")
        try:
            tree = ast.parse(str(expr).strip(), mode="eval")
        except SyntaxError as exc:
            raise FormulaValidationError(f"Invalid expression syntax: {exc.msg}") from exc
        cls._check_expr(tree.body, set(), [])
        state = {"steps": 0, "deadline": time.monotonic() + (MAX_EXEC_MS / 1000.0)}
        return cls._eval_expr(tree.body, dict(context), state)

    @classmethod
    def execute_script(cls, script: str, context: Dict[str, Any], default_name: str = "") -> Dict[str, Any]:
        if not script or not script.strip():
            return {"result": Decimal("0"), "result_qty": Decimal("1"), "result_rate": Decimal("100"), "result_name": default_name}
        try:
            tree = ast.parse(script.strip(), mode="exec")
        except SyntaxError as exc:
            raise FormulaValidationError(f"Invalid script syntax on line {exc.lineno}: {exc.msg}") from exc
        cls._check_block(tree.body, set(), [])
        env = dict(context)
        env.setdefault("result", Decimal("0"))
        env.setdefault("result_qty", Decimal("1"))
        env.setdefault("result_rate", Decimal("100"))
        env.setdefault("result_name", default_name)
        state = {"steps": 0, "deadline": time.monotonic() + (MAX_EXEC_MS / 1000.0)}
        cls._exec_stmts(tree.body, env, state)
        return {
            "result": env.get("result", Decimal("0")),
            "result_qty": env.get("result_qty", Decimal("1")),
            "result_rate": env.get("result_rate", Decimal("100")),
            "result_name": str(env.get("result_name") or default_name),
        }

    @classmethod
    def _tick(cls, state: Dict[str, Any]) -> None:
        state["steps"] += 1
        if state["steps"] > MAX_AST_STEPS:
            raise FormulaValidationError("Rule execution exceeded maximum AST step budget")
        if time.monotonic() > state["deadline"]:
            raise FormulaValidationError("Rule execution timed out")

    @classmethod
    def _exec_stmts(cls, stmts: List[ast.stmt], env: Dict[str, Any], state: Dict[str, Any]) -> None:
        for st in stmts:
            cls._tick(state)
            if isinstance(st, ast.Pass):
                continue
            if isinstance(st, ast.Expr):
                cls._eval_expr(st.value, env, state)
            elif isinstance(st, ast.Assign):
                val = cls._eval_expr(st.value, env, state)
                for tgt in st.targets:
                    env[tgt.id] = val
            elif isinstance(st, ast.AugAssign):
                cur = _to_dec(env.get(st.target.id, Decimal("0")))
                rhs = _to_dec(cls._eval_expr(st.value, env, state))
                if isinstance(st.op, ast.Add):
                    env[st.target.id] = cur + rhs
                elif isinstance(st.op, ast.Sub):
                    env[st.target.id] = cur - rhs
                elif isinstance(st.op, ast.Mult):
                    env[st.target.id] = cur * rhs
                elif isinstance(st.op, ast.Div):
                    if rhs == Decimal("0"):
                        raise FormulaValidationError("Division by zero in rule script")
                    env[st.target.id] = cur / rhs
            elif isinstance(st, ast.If):
                if bool(cls._eval_expr(st.test, env, state)):
                    cls._exec_stmts(st.body, env, state)
                else:
                    cls._exec_stmts(st.orelse, env, state)

    @classmethod
    def _eval_expr(cls, node: ast.AST, env: Dict[str, Any], state: Dict[str, Any]) -> Any:
        cls._tick(state)
        if isinstance(node, ast.Constant):
            if isinstance(node.value, (int, float)) and not isinstance(node.value, bool):
                return _to_dec(node.value)
            return node.value
        if isinstance(node, ast.Name):
            if node.id == "True":
                return True
            if node.id == "False":
                return False
            if node.id == "None":
                return None
            if node.id not in env:
                raise FormulaValidationError(f"Missing variable or component '{node.id}' at this calculation step")
            return env[node.id]
        if isinstance(node, ast.Attribute):
            obj = cls._eval_expr(node.value, env, state)
            attr = node.attr
            if attr.startswith("_"):
                raise FormulaValidationError(f"Restricted attribute '{attr}'")
            if isinstance(obj, DecimalVal) and attr in ("total", "amount", "quantity", "rate", "ytd", "name"):
                return getattr(obj, attr)
            if isinstance(obj, AttrDict):
                return getattr(obj, attr)
            if isinstance(obj, dict) and attr in obj:
                return obj[attr]
            raise FormulaValidationError(f"Attribute '{attr}' is not available on {type(obj).__name__}")
        if isinstance(node, ast.Subscript):
            obj = cls._eval_expr(node.value, env, state)
            key = cls._eval_expr(node.slice, env, state)
            try:
                return obj[key]
            except Exception as exc:
                raise FormulaValidationError(f"Key '{key}' not found in context lookup") from exc
        if isinstance(node, ast.Tuple):
            return tuple(cls._eval_expr(e, env, state) for e in node.elts)
        if isinstance(node, ast.List):
            return [cls._eval_expr(e, env, state) for e in node.elts]
        if isinstance(node, ast.UnaryOp):
            v = cls._eval_expr(node.operand, env, state)
            if isinstance(node.op, ast.Not):
                return not bool(v)
            dv = _to_dec(v)
            return dv if isinstance(node.op, ast.UAdd) else -dv
        if isinstance(node, ast.BinOp):
            l_raw = cls._eval_expr(node.left, env, state)
            r_raw = cls._eval_expr(node.right, env, state)
            if isinstance(l_raw, str) and isinstance(r_raw, str) and isinstance(node.op, ast.Add):
                return l_raw + r_raw
            left = _to_dec(l_raw)
            right = _to_dec(r_raw)
            if isinstance(node.op, ast.Add):
                return left + right
            if isinstance(node.op, ast.Sub):
                return left - right
            if isinstance(node.op, ast.Mult):
                return left * right
            if isinstance(node.op, ast.Div):
                if right == Decimal("0"):
                    raise FormulaValidationError("Division by zero in rule expression")
                return left / right
            if isinstance(node.op, ast.FloorDiv):
                if right == Decimal("0"):
                    raise FormulaValidationError("Division by zero in rule expression")
                return left // right
            if isinstance(node.op, ast.Mod):
                if right == Decimal("0"):
                    raise FormulaValidationError("Modulo by zero in rule expression")
                return left % right
        if isinstance(node, ast.BoolOp):
            if isinstance(node.op, ast.And):
                res: Any = True
                for val_node in node.values:
                    res = cls._eval_expr(val_node, env, state)
                    if not res:
                        return res
                return res
            res = False
            for val_node in node.values:
                res = cls._eval_expr(val_node, env, state)
                if res:
                    return res
            return res
        if isinstance(node, ast.Compare):
            left = cls._eval_expr(node.left, env, state)
            for op, cmp_node in zip(node.ops, node.comparators):
                right = cls._eval_expr(cmp_node, env, state)
                ok = cls._compare(left, op, right)
                if not ok:
                    return False
                left = right
            return True
        if isinstance(node, ast.IfExp):
            return cls._eval_expr(node.body, env, state) if bool(cls._eval_expr(node.test, env, state)) else cls._eval_expr(node.orelse, env, state)
        if isinstance(node, ast.Call):
            args = [cls._eval_expr(a, env, state) for a in node.args]
            if isinstance(node.func, ast.Attribute):
                target = cls._eval_expr(node.func.value, env, state)
                if node.func.attr == "get" and isinstance(target, AttrDict):
                    return target.safe_get(args[0], args[1] if len(args) > 1 else Decimal("0"))
                raise FormulaValidationError(f"Unsupported method '{node.func.attr}'")
            fname = node.func.id
            if fname == "min":
                return min(_to_dec(a) for a in args)
            if fname == "max":
                return max(_to_dec(a) for a in args)
            if fname == "abs":
                return abs(_to_dec(args[0]))
            if fname == "round":
                places = int(_to_dec(args[1])) if len(args) > 1 else 0
                quant = Decimal("1") if places <= 0 else Decimal("0." + ("0" * (places - 1)) + "1")
                return _to_dec(args[0]).quantize(quant, rounding=ROUND_HALF_UP)
            if fname == "pct":
                if len(args) != 2:
                    raise FormulaValidationError("pct(amount, percent) requires 2 arguments")
                return (_to_dec(args[0]) * _to_dec(args[1])) / Decimal("100")
            if fname == "int":
                return Decimal(int(_to_dec(args[0])))
            if fname == "float":
                return _to_dec(args[0])
            if fname == "bool":
                return bool(args[0])
            if fname == "str":
                return str(args[0])
            if fname == "len":
                return Decimal(len(args[0]))
        raise FormulaValidationError(f"Unsupported expression node: {type(node).__name__}")

    @staticmethod
    def _compare(left: Any, op: ast.cmpop, right: Any) -> bool:
        if isinstance(op, ast.In):
            return left in right
        if isinstance(op, ast.NotIn):
            return left not in right
        if isinstance(op, ast.Is):
            return left is right
        if isinstance(op, ast.IsNot):
            return left is not right
        if isinstance(left, (Decimal, int, float)) and not isinstance(left, bool) and isinstance(right, (Decimal, int, float)) and not isinstance(right, bool):
            l_val, r_val = _to_dec(left), _to_dec(right)
        else:
            l_val, r_val = left, right
        if isinstance(op, ast.Eq):
            return l_val == r_val
        if isinstance(op, ast.NotEq):
            return l_val != r_val
        if isinstance(op, ast.Lt):
            return l_val < r_val
        if isinstance(op, ast.LtE):
            return l_val <= r_val
        if isinstance(op, ast.Gt):
            return l_val > r_val
        if isinstance(op, ast.GtE):
            return l_val >= r_val
        return False


def compute_rule_amounts(
    rule: Any,
    eval_ctx: Dict[str, Any],
    contract: Any,
    comp_obj: Any,
    full_comp_values: Dict[str, Decimal],
    prorated_comp_values: Dict[str, Decimal],
    prior_earnings_full: Decimal,
    prior_earnings_prorated: Decimal,
    overrides_by_comp_id: Dict[int, Decimal],
    statutory_configs: List[Any],
    slabs_by_cfg_id: Dict[int, List[Any]],
    att_summary: Dict[str, Decimal],
    effective_date: str,
    proration_ratio: Decimal,
    denom: Decimal,
    eval_statutory_fn: Any,
) -> Dict[str, Any]:
    """
    Compute Odoo-standard (amount, quantity, rate, total = amount * quantity * rate / 100)
    supporting both Odoo Amount Types (`fix`, `percentage`, `input`, `code`) and
    existing NexusHRMS `legacy` calc_methods.
    """
    rounding = getattr(rule, "rounding_mode", "nearest_rupee") or "nearest_rupee"
    line_name = getattr(rule, "name", "") or getattr(comp_obj, "name", "")
    is_earning = getattr(rule, "category", "earning") == "earning"
    amount_select = getattr(rule, "amount_select", "legacy") or "legacy"
    cond_select = getattr(rule, "condition_select", "none") or "none"

    gross_target = _to_dec(getattr(contract, "monthly_gross_target", 0))
    annual_ctc = _to_dec(getattr(contract, "annual_ctc", 0)) or (gross_target * Decimal("12"))

    # 1. Employee salary component override takes precedence
    if comp_obj and getattr(comp_obj, "id", None) in overrides_by_comp_id:
        amount = overrides_by_comp_id[comp_obj.id]
        qty = proration_ratio if (is_earning and getattr(rule, "is_prorated", False)) else Decimal("1")
        rate = Decimal("100")
        raw_total = amount * qty * (rate / Decimal("100"))
        total = _apply_rounding(max(Decimal("0"), raw_total), rounding)
        return {
            "amount": _apply_rounding(amount, rounding),
            "quantity": qty,
            "rate": rate,
            "total": total,
            "full_amount": _apply_rounding(amount, rounding),
            "prorated_amount": total,
            "line_name": line_name,
            "trace": f"Employee override ({amount}) × qty {qty}",
        }

    # 2. Condition Based On = Salary Input (Odoo 18/19 direct input benefit)
    if cond_select == "salary_input":
        icode = str(getattr(rule, "condition_other_input_code", "") or getattr(rule, "code", "")).upper()
        inputs_map = eval_ctx.get("inputs", {})
        val = _to_dec(inputs_map.get(icode, None) if icode in inputs_map else getattr(rule, "input_default_value", 0))
        amount = val
        qty = Decimal("1")
        rate = Decimal("100")
        total = _apply_rounding(max(Decimal("0"), amount * qty * (rate / Decimal("100"))), rounding)
        return {
            "amount": _apply_rounding(amount, rounding),
            "quantity": qty,
            "rate": rate,
            "total": total,
            "full_amount": total,
            "prorated_amount": total,
            "line_name": line_name,
            "trace": f"Salary Input [{icode}] = {amount}",
        }

    # 3. Odoo Native Computation Modes (`fix`, `percentage`, `input`, `code`)
    if amount_select == "fix":
        amount = _to_dec(getattr(rule, "amount_fix", 0) or getattr(rule, "fixed_amount", 0))
        qty_expr = str(getattr(rule, "quantity_expr", "1.0") or "1.0")
        qty = _to_dec(SafeOdooScriptEvaluator.evaluate_expr(qty_expr, eval_ctx))
        rate = Decimal("100")
        raw_total = amount * qty * (rate / Decimal("100"))
        total = _apply_rounding(max(Decimal("0"), raw_total), rounding)
        return {
            "amount": _apply_rounding(amount, rounding),
            "quantity": qty,
            "rate": rate,
            "total": total,
            "full_amount": _apply_rounding(amount, rounding),
            "prorated_amount": total,
            "line_name": line_name,
            "trace": f"{amount} × qty ({qty_expr} = {qty}) × 100%",
        }

    if amount_select == "percentage":
        base_expr = str(getattr(rule, "amount_percentage_base", "contract.wage") or "contract.wage")
        amount = _to_dec(SafeOdooScriptEvaluator.evaluate_expr(base_expr, eval_ctx))
        qty_expr = str(getattr(rule, "quantity_expr", "1.0") or "1.0")
        qty = _to_dec(SafeOdooScriptEvaluator.evaluate_expr(qty_expr, eval_ctx))
        rate = _to_dec(getattr(rule, "amount_percentage", None) if getattr(rule, "amount_percentage", None) is not None else getattr(rule, "percentage", 100))
        raw_total = amount * qty * (rate / Decimal("100"))
        total = _apply_rounding(max(Decimal("0"), raw_total), rounding)
        return {
            "amount": _apply_rounding(amount, rounding),
            "quantity": qty,
            "rate": rate,
            "total": total,
            "full_amount": _apply_rounding(amount * (rate / Decimal("100")), rounding),
            "prorated_amount": total,
            "line_name": line_name,
            "trace": f"{base_expr} ({amount}) × {qty} × {rate}%",
        }

    if amount_select == "input":
        icode = str(getattr(rule, "amount_other_input_code", "") or getattr(rule, "condition_other_input_code", "") or getattr(rule, "code", "")).upper()
        inputs_map = eval_ctx.get("inputs", {})
        amount = _to_dec(inputs_map[icode]) if icode in inputs_map else Decimal("0")
        qty = Decimal("1")
        rate = Decimal("100")
        total = _apply_rounding(max(Decimal("0"), amount * qty * (rate / Decimal("100"))), rounding)
        return {
            "amount": _apply_rounding(amount, rounding),
            "quantity": qty,
            "rate": rate,
            "total": total,
            "full_amount": total,
            "prorated_amount": total,
            "line_name": line_name,
            "trace": f"Other Input [{icode}] = {amount}",
        }

    if amount_select == "code":
        script = str(getattr(rule, "amount_python_compute", "") or "")
        out = SafeOdooScriptEvaluator.execute_script(script, eval_ctx, default_name=line_name)
        amount = _to_dec(out["result"])
        qty = _to_dec(out["result_qty"])
        rate = _to_dec(out["result_rate"])
        raw_total = amount * qty * (rate / Decimal("100"))
        total = _apply_rounding(max(Decimal("0"), raw_total), rounding)
        return {
            "amount": _apply_rounding(amount, rounding),
            "quantity": qty,
            "rate": rate,
            "total": total,
            "full_amount": _apply_rounding(amount * (rate / Decimal("100")), rounding),
            "prorated_amount": total,
            "line_name": out["result_name"] or line_name,
            "trace": f"Python Code -> {amount} × {qty} × {rate}%",
        }

    # 4. Legacy NexusHRMS calc_method compatibility mapped cleanly into Odoo (amount, quantity, rate, total)
    cm = getattr(rule, "calc_method", "fixed") or "fixed"
    trace = ""
    full_amt = Decimal("0")
    prorated_amt = Decimal("0")
    qty = Decimal("1")
    rate = Decimal("100")

    if cm == "fixed":
        full_amt = _to_dec(getattr(rule, "fixed_amount", 0))
        trace = f"Fixed {full_amt}"
    elif cm == "pct_gross":
        pct = _to_dec(getattr(rule, "percentage", 0))
        full_amt = gross_target
        rate = pct
        trace = f"{pct}% of Gross Target ({gross_target})"
    elif cm == "pct_ctc":
        pct = _to_dec(getattr(rule, "percentage", 0))
        full_amt = (annual_ctc / Decimal("12"))
        rate = pct
        trace = f"{pct}% of Monthly CTC"
    elif cm == "pct_basic":
        pct = _to_dec(getattr(rule, "percentage", 0))
        full_amt = full_comp_values.get("BASIC", Decimal("0"))
        rate = pct
        trace = f"{pct}% of BASIC ({full_amt})"
    elif cm == "pct_component":
        pct = _to_dec(getattr(rule, "percentage", 0))
        base_code = getattr(rule, "base_component_code", "")
        full_amt = full_comp_values.get(base_code, Decimal("0"))
        rate = pct
        trace = f"{pct}% of {base_code} ({full_amt})"
    elif cm == "balance":
        full_amt = max(Decimal("0"), gross_target - prior_earnings_full)
        trace = f"Balance: Gross Target ({gross_target}) - Prior Earnings ({prior_earnings_full})"
    elif cm == "formula":
        eval_ctx["TOTAL_EARNINGS"] = prior_earnings_full
        eval_ctx["GROSS"] = prior_earnings_full if is_earning else prior_earnings_prorated
        full_amt = _to_dec(SafeOdooScriptEvaluator.evaluate_expr(getattr(rule, "formula_expr", ""), eval_ctx))
        trace = f"Formula: {getattr(rule, 'formula_expr', '')}"
    elif cm == "hourly":
        unit_rate = _to_dec(getattr(contract, "overtime_hourly_rate", 0)) or _to_dec(getattr(rule, "fixed_amount", 0))
        hrs = att_summary.get("overtime_hours", Decimal("0"))
        full_amt = unit_rate
        qty = hrs
        prorated_amt = hrs * unit_rate
        trace = f"{hrs} hrs × {unit_rate}"
    elif cm == "daily":
        unit_rate = _to_dec(getattr(contract, "daily_rate", 0)) or _to_dec(getattr(rule, "fixed_amount", 0))
        days = att_summary.get("payable_days", Decimal("0"))
        full_amt = unit_rate
        qty = days
        prorated_amt = days * unit_rate
        trace = f"{days} days × {unit_rate}"
    elif cm == "attendance":
        full_amt = _to_dec(getattr(rule, "fixed_amount", 0))
        qty = proration_ratio
        prorated_amt = full_amt * proration_ratio
        trace = f"Attendance prorated ({att_summary.get('payable_days', 0)}/{denom})"
    elif cm in ("statutory", "slab"):
        st_state = getattr(contract, "state_name", "Karnataka") or "Karnataka"
        emp_regime = getattr(contract, "tax_regime", "new_regime") or "new_regime"
        st_type = getattr(rule, "statutory_type", "")
        matching = [
            sc for sc in statutory_configs
            if sc.is_active
            and sc.statutory_type == st_type
            and (sc.effective_from <= effective_date if sc.effective_from else True)
            and (not sc.effective_to or effective_date <= sc.effective_to)
            and (sc.state_name in ("ALL", st_state))
            and (st_type != "TDS" or sc.tax_regime == emp_regime)
        ]
        chosen = sorted(matching, key=lambda s: 0 if s.state_name == st_state else 1)[0] if matching else None
        amt = eval_statutory_fn(
            chosen,
            slabs_by_cfg_id.get(chosen.id, []) if chosen else [],
            contract,
            prorated_comp_values,
            prior_earnings_prorated,
        )
        full_amt = amt
        prorated_amt = amt
        trace = f"Statutory {st_type}" + (f" ({chosen.state_name})" if chosen else " (No active config)")

    if cm not in ("hourly", "daily", "attendance", "statutory", "slab"):
        target_val = full_amt * (rate / Decimal("100"))
        if is_earning and getattr(rule, "is_prorated", False):
            qty = proration_ratio
            prorated_amt = target_val * proration_ratio
        else:
            prorated_amt = target_val
        target_full = _apply_rounding(max(Decimal("0"), target_val), rounding)
    else:
        target_full = _apply_rounding(max(Decimal("0"), prorated_amt), rounding)

    final_total = _apply_rounding(max(Decimal("0"), prorated_amt), rounding)
    return {
        "amount": _apply_rounding(max(Decimal("0"), full_amt), rounding),
        "quantity": qty,
        "rate": rate,
        "total": final_total,
        "full_amount": target_full,
        "prorated_amount": final_total,
        "line_name": line_name,
        "trace": trace,
    }
