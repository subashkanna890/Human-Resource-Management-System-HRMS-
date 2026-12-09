"""
Salary Rule CRUD, Structure Assignment, Import/Export & Non-Mutating Preview/Test Service.
"""
from decimal import Decimal
from typing import Any, Dict, List, Optional
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.models import (
    HrAttendance, HrEmployee, HrLeave, HrLeaveType, HrWorkEntry, PublicHoliday, ResCompany,
)
from app.models.payroll_models import (
    EmployeeSalaryContract, EmployeeSalaryOverride, PayrollAdjustment, PayrollPeriod,
    SalaryComponent, SalaryInputType, SalaryRule, SalaryRuleCategory,
    SalaryRuleCondition, SalaryRuleExecutionLog, SalaryRuleInput,
    SalaryRuleParameter, SalaryRuleStructure, SalaryStructure, SalaryStructureLine,
    StatutoryConfiguration, StatutorySlab,
)
from app.services.salary_category_service import FormulaValidationError
from app.services.salary_payslip_line_service import execute_salary_rules_engine
from app.services.salary_rule_engine import (
    _evaluate_statutory_config, amount_to_inr_words, compute_period_attendance_summary, to_dec,
)
from app.services.salary_rule_validation_service import validate_rule_dependencies_and_cycles


def resolve_or_create_component_for_rule(
    db: Session,
    company_id: int,
    req: Any,
    resolved_category: Optional[str] = None,
) -> int:
    if getattr(req, "component_id", None):
        existing = db.query(SalaryComponent).filter(SalaryComponent.id == req.component_id).first()
        if existing:
            return existing.id

    code = str(req.code).upper().strip()
    comp = db.query(SalaryComponent).filter(
        SalaryComponent.company_id == company_id,
        SalaryComponent.code == code,
    ).first()
    if comp:
        return comp.id

    rule_cat = resolved_category or getattr(req, "category", "earning")
    if getattr(req, "is_employer_contribution", False) or getattr(req, "contributes_to_employer_cost", False):
        comp_cat = "employer_contribution"
    elif rule_cat in ("earning", "employee_deduction", "employer_contribution", "subtotal", "net"):
        comp_cat = rule_cat
    else:
        comp_cat = "earning"

    comp = SalaryComponent(
        company_id=company_id,
        name=str(req.name).strip(),
        code=code,
        category=comp_cat,
        component_type="employer_contribution" if comp_cat == "employer_contribution" else "variable",
        calculation_method=getattr(req, "amount_select", None) or getattr(req, "calc_method", "fixed"),
        taxability="taxable",
        is_pf_wage=(code == "BASIC"),
        is_esi_wage=(comp_cat == "earning"),
        is_active=True,
        sequence=int(getattr(req, "sequence", 10) or 10),
        description=getattr(req, "description", "") or str(req.name).strip(),
        created_by="Salary Rule",
        updated_by="Salary Rule",
    )
    db.add(comp)
    db.flush()
    return comp.id


def sync_rule_structures(db: Session, rule: SalaryRule, structure_ids: Optional[List[int]]) -> None:
    if structure_ids is None:
        return
    clean_ids = []
    for sid in structure_ids:
        if sid and sid not in clean_ids:
            clean_ids.append(int(sid))
    if clean_ids:
        rule.structure_id = clean_ids[0]
    db.query(SalaryRuleStructure).filter(SalaryRuleStructure.rule_id == rule.id).delete()
    for sid in clean_ids:
        db.add(SalaryRuleStructure(rule_id=rule.id, structure_id=sid, sequence=rule.sequence or 10))
        has_line = db.query(SalaryStructureLine).filter(
            SalaryStructureLine.structure_id == sid,
            SalaryStructureLine.rule_id == rule.id,
        ).first()
        if not has_line:
            db.add(SalaryStructureLine(
                structure_id=sid, component_id=rule.component_id, rule_id=rule.id,
                sequence=rule.sequence or 10, calculation_basis=rule.amount_select or rule.calc_method,
                percentage=rule.amount_percentage or rule.percentage or 0,
                fixed_amount=rule.amount_fix or rule.fixed_amount or 0,
                condition_summary=rule.condition_select or "Always True",
                effective_date=rule.effective_from or "2026-04-01",
            ))


def resolve_rule_category_fields(db: Session, company_id: int, req: Any) -> Dict[str, Any]:
    cat_obj = None
    if getattr(req, "category_id", None):
        cat_obj = db.query(SalaryRuleCategory).filter(SalaryRuleCategory.id == req.category_id).first()
    if not cat_obj and getattr(req, "category_code", ""):
        cat_obj = db.query(SalaryRuleCategory).filter(
            SalaryRuleCategory.company_id == company_id,
            SalaryRuleCategory.code == str(req.category_code).upper().strip(),
        ).first()
    if not cat_obj:
        fallback_code = {
            "employee_deduction": "EMPLOYEE_DEDUCTION",
            "employer_contribution": "EMPLOYER_CONTRIBUTION",
            "earning": "ALLOWANCE",
        }.get(getattr(req, "category", "earning"), "ALLOWANCE")
        cat_obj = db.query(SalaryRuleCategory).filter(
            SalaryRuleCategory.company_id == company_id,
            SalaryRuleCategory.code == fallback_code,
        ).first()
    cat_code = cat_obj.code if cat_obj else (getattr(req, "category_code", "ALLOWANCE") or "ALLOWANCE").upper()
    engine_cat = getattr(req, "category", "earning")
    if cat_obj:
        if cat_obj.category_type == "employee_deduction":
            engine_cat = "employee_deduction"
        elif cat_obj.category_type == "employer_contribution":
            engine_cat = "employer_contribution"
        elif cat_obj.category_type in ("earning", "reimbursement"):
            engine_cat = "earning"
        elif cat_obj.category_type in ("subtotal", "net"):
            engine_cat = cat_obj.category_type
    return {
        "category_id": cat_obj.id if cat_obj else None,
        "category_code": cat_code,
        "category": engine_cat,
    }


def serialize_rule_full(db: Session, r: SalaryRule, serialize_fn: Any) -> Dict[str, Any]:
    d = serialize_fn(r)
    comp = db.query(SalaryComponent).filter(SalaryComponent.id == r.component_id).first() if r.component_id else None
    cat = db.query(SalaryRuleCategory).filter(SalaryRuleCategory.id == r.category_id).first() if getattr(r, "category_id", None) else None
    links = db.query(SalaryRuleStructure).filter(SalaryRuleStructure.rule_id == r.id).all()
    struct_ids = [lk.structure_id for lk in links]
    if not struct_ids and getattr(r, "structure_id", None):
        struct_ids = [r.structure_id]
    structs = db.query(SalaryStructure).filter(SalaryStructure.id.in_(struct_ids)).all() if struct_ids else []
    d["component_name"] = comp.name if comp else r.name
    d["component_code"] = comp.code if comp else r.code
    d["category_name"] = cat.name if cat else (r.category_code or r.category or "Allowance")
    d["structure_ids"] = struct_ids
    d["structure_names"] = [s.name for s in structs]
    d["conditions"] = [serialize_fn(c) for c in db.query(SalaryRuleCondition).filter(SalaryRuleCondition.rule_id == r.id).all()]
    return d


def preview_or_test_rule(
    db: Session,
    company_id: int,
    employee_id: Optional[int],
    period_id: Optional[int],
    target_rule: SalaryRule,
    target_conditions: Optional[List[Any]] = None,
    extra_inputs: Optional[Dict[str, Any]] = None,
    structure_id: Optional[int] = None,
) -> Dict[str, Any]:
    """
    Non-mutating Odoo Rule Preview & Test Execution.
    Loads actual employee contract, attendance/worked_days, inputs, and executes
    the structure's ordered rules up to `target_rule` without altering any payslips.
    """
    comp_rec = db.query(ResCompany).filter(ResCompany.id == company_id).first()
    if employee_id:
        emp = db.query(HrEmployee).filter(HrEmployee.id == employee_id).first()
        if not emp:
            raise HTTPException(404, "Employee not found")
        contract = db.query(EmployeeSalaryContract).filter(
            EmployeeSalaryContract.employee_id == employee_id,
            EmployeeSalaryContract.status == "active",
        ).order_by(EmployeeSalaryContract.version.desc()).first()
        if not contract:
            raise HTTPException(400, f"No active salary contract found for {emp.name}")
    else:
        contract = db.query(EmployeeSalaryContract).filter(
            EmployeeSalaryContract.company_id == company_id,
            EmployeeSalaryContract.status == "active",
        ).first()
        emp = db.query(HrEmployee).filter(HrEmployee.id == contract.employee_id).first() if contract else None
        if not emp or not contract:
            raise HTTPException(400, "No active employee salary contract found for test preview")

    if period_id:
        period = db.query(PayrollPeriod).filter(PayrollPeriod.id == period_id).first()
    else:
        period = db.query(PayrollPeriod).filter(PayrollPeriod.company_id == company_id).order_by(PayrollPeriod.period_code.desc()).first()

    sched = to_dec(getattr(period, "scheduled_working_days", 22) if period else 22)
    attendances = db.query(HrAttendance).filter(HrAttendance.employee_id == emp.id).all() if period else []
    leaves = db.query(HrLeave).filter(HrLeave.employee_id == emp.id).all() if period else []
    holidays = db.query(PublicHoliday).all() if period else []
    work_entries = db.query(HrWorkEntry).filter(HrWorkEntry.employee_id == emp.id).all() if period else []
    unpaid_lt = {lt.name for lt in db.query(HrLeaveType).filter(HrLeaveType.is_unpaid == True).all()}

    if period:
        att_sum = compute_period_attendance_summary(emp, period, attendances, leaves, holidays, unpaid_lt, work_entries)
    else:
        att_sum = {
            "calendar_days": Decimal("30"), "scheduled_days": sched, "present_days": sched,
            "paid_leave_days": Decimal("0"), "unpaid_leave_days": Decimal("0"),
            "holidays_days": Decimal("0"), "weekly_off_days": Decimal("8"),
            "payable_days": sched, "overtime_hours": Decimal("0"),
        }

    eff_struct_id = structure_id or getattr(contract, "structure_id", None)
    all_rules = db.query(SalaryRule).filter(SalaryRule.company_id == company_id, SalaryRule.is_active == True).all()
    if eff_struct_id:
        linked_ids = {lk.rule_id for lk in db.query(SalaryRuleStructure).filter(SalaryRuleStructure.structure_id == eff_struct_id).all()}
        line_ids = {ln.rule_id for ln in db.query(SalaryStructureLine).filter(SalaryStructureLine.structure_id == eff_struct_id).all() if ln.rule_id}
        allowed_ids = linked_ids | line_ids
        rules = [r for r in all_rules if r.id in allowed_ids] if allowed_ids else list(all_rules)
    else:
        rules = list(all_rules)

    # Swap in target_rule cleanly if editing unsaved rule fields or adding new unsaved rule
    tid = getattr(target_rule, "id", None) or -999999
    if not getattr(target_rule, "id", None):
        target_rule.id = tid
    rules = [r for r in rules if r.id != tid and str(r.code).upper() != str(target_rule.code).upper()] + [target_rule]

    conds_map = {r.id: db.query(SalaryRuleCondition).filter(SalaryRuleCondition.rule_id == r.id).all() for r in rules if r.id != tid}
    conds_map[tid] = target_conditions or (db.query(SalaryRuleCondition).filter(SalaryRuleCondition.rule_id == tid).all() if tid > 0 else [])

    components = {c.id: c for c in db.query(SalaryComponent).filter(SalaryComponent.company_id == company_id).all()}
    overrides = {
        ov.component_id: to_dec(ov.override_amount)
        for ov in db.query(EmployeeSalaryOverride).filter(EmployeeSalaryOverride.contract_id == contract.id, EmployeeSalaryOverride.is_active == True).all()
    }
    stat_cfgs = db.query(StatutoryConfiguration).filter(StatutoryConfiguration.company_id == company_id, StatutoryConfiguration.is_active == True).all()
    slabs = {sc.id: db.query(StatutorySlab).filter(StatutorySlab.statutory_config_id == sc.id).all() for sc in stat_cfgs}
    params = {p.code: to_dec(p.param_value) for p in db.query(SalaryRuleParameter).filter(SalaryRuleParameter.company_id == company_id).all()}
    rule_cats = db.query(SalaryRuleCategory).filter(SalaryRuleCategory.company_id == company_id, SalaryRuleCategory.is_active == True).all()
    input_types = db.query(SalaryInputType).filter(SalaryInputType.company_id == company_id, SalaryInputType.is_active == True).all()
    emp_inputs = db.query(SalaryRuleInput).filter(SalaryRuleInput.employee_id == emp.id, SalaryRuleInput.is_active == True).all()
    adjs = db.query(PayrollAdjustment).filter(
        PayrollAdjustment.employee_id == emp.id,
        PayrollAdjustment.period_id == period.id,
        PayrollAdjustment.status == "approved",
    ).all() if period else []

    out = execute_salary_rules_engine(
        emp=emp, contract=contract, rules=rules, conditions_by_rule=conds_map,
        components_by_id=components, overrides_by_comp_id=overrides,
        statutory_configs=stat_cfgs, slabs_by_cfg_id=slabs, parameters=params,
        att_summary=att_sum, adjustments=adjs,
        effective_date=getattr(period, "date_start", "2026-12-01") if period else "2026-12-01",
        period=period, company=comp_rec, rule_categories=rule_cats,
        input_types=input_types, rule_inputs=emp_inputs, work_entries=work_entries,
        extra_inputs=extra_inputs, eval_statutory_fn=_evaluate_statutory_config,
        amount_words_fn=amount_to_inr_words, stop_after_rule_id=tid,
    )

    target_log = next((lg for lg in reversed(out["execution_logs"]) if lg["rule_id"] == tid or lg["rule_code"] == target_rule.code), None)
    target_line = next((ln for ln in out["lines"] if ln["salary_rule_id"] == tid or ln["rule_code"] == target_rule.code), None)

    return {
        "rule_code": target_rule.code,
        "rule_name": target_rule.name,
        "employee_id": emp.id,
        "employee_name": emp.name,
        "employee_code": emp.employee_code,
        "period_code": period.period_code if period else "PREVIEW",
        "condition_passed": target_log["condition_passed"] if target_log else False,
        "amount": float(target_log["amount"]) if target_log else 0.0,
        "quantity": float(target_log["quantity"]) if target_log else 1.0,
        "rate": float(target_log["rate"]) if target_log else 100.0,
        "total": float(target_log["total"]) if target_log else 0.0,
        "explanation": target_log["expression_trace"] if target_log else "Rule skipped or inactive",
        "execution_ms": target_log["execution_ms"] if target_log else 0.0,
        "categories": out["categories"],
        "worked_days": [
            {k: (float(v) if isinstance(v, Decimal) else v) for k, v in wd.items()}
            for wd in out["worked_days"]
        ],
        "inputs": [
            {k: (float(v) if isinstance(v, Decimal) else v) for k, v in ip.items()}
            for ip in out["inputs"]
        ],
        "lines": [
            {k: (float(v) if isinstance(v, Decimal) else v) for k, v in ln.items()}
            for ln in out["lines"]
        ],
        "target_line": {k: (float(v) if isinstance(v, Decimal) else v) for k, v in target_line.items()} if target_line else None,
        "gross_earnings": float(out["gross_earnings"]),
        "total_deductions": float(out["total_deductions"]),
        "employer_contributions": float(out["employer_contributions"]),
        "net_payable": float(out["net_payable"]),
    }
