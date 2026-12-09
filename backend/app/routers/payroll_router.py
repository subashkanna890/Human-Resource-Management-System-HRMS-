import json
from datetime import datetime
from decimal import Decimal
from types import SimpleNamespace
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.models import (
    HrAttendance, HrDepartment, HrEmployee, HrLeave, HrLeaveType,
    HrPayslip, HrWorkEntry, PublicHoliday, ResCompany,
)
from app.models.payroll_models import (
    EmployeeSalaryContract, EmployeeSalaryOverride, EmployeeSalaryRevision,
    PayrollAdjustment, PayrollApproval, PayrollAuditLog, PayrollPayslip,
    PayrollPayslipLine, PayrollPeriod, PayrollRun, SalaryComponent, SalaryRule,
    SalaryRuleCondition, SalaryRuleParameter, SalaryStructure, SalaryStructureLine,
    StatutoryConfiguration, StatutorySlab,
)
from app.schemas.payroll_schemas import (
    AdjustmentIn, ComponentIn, EmployeeSalaryIn, FormulaValidateIn, PeriodIn,
    RuleIn, RulePreviewIn, RunActionIn, RunCreateIn, SalaryRevisionIn,
    StatutoryIn, StructureIn,
)
from app.services.pdf_export import (
    generate_payslip_pdf, generate_report_csv, generate_report_pdf, generate_report_xls,
)
from app.services.rbac import (
    can_access_record, get_current_user, has_permission, push_notification, require_permission,
)
from app.services.salary_rule_engine import (
    FormulaValidationError, SafeFormulaEvaluator, calculate_employee_payroll,
    compute_period_attendance_summary, mask_sensitive, resolve_rule_order, to_dec,
)

router = APIRouter(tags=["Payroll Engine"])


def _serialize(obj: Any) -> Dict[str, Any]:
    out: Dict[str, Any] = {}
    for c in obj.__table__.columns:
        v = getattr(obj, c.name)
        if isinstance(v, Decimal):
            out[c.name] = float(v)
        elif isinstance(v, datetime):
            out[c.name] = v.strftime("%Y-%m-%d %H:%M:%S")
        else:
            out[c.name] = v
    return out


def _payroll_audit(db: Session, user: dict, company_id: int, entity_type: str, entity_id: Any, action: str, before: Any = None, after: Any = None):
    db.add(PayrollAuditLog(
        company_id=company_id,
        actor_name=user.get("name", "System"),
        actor_role=user.get("role", "System"),
        entity_type=entity_type,
        entity_id=str(entity_id),
        action=action,
        before_json=json.dumps(before or {}, default=str),
        after_json=json.dumps(after or {}, default=str),
    ))
    db.commit()


# =====================================================================
# 1. PAYROLL DASHBOARD (Real Database Aggregations)
# =====================================================================
@router.get("/dashboard")
def payroll_dashboard(
    period_code: Optional[str] = None,
    department: Optional[str] = None,
    status: Optional[str] = None,
    company_id: int = 1,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_permission(db, current_user, "payroll", "view")
    role_key = current_user.get("role_key", "employee")
    all_emps = [{c.name: getattr(e, c.name) for c in e.__table__.columns} for e in db.query(HrEmployee).all()]

    slips_q = db.query(PayrollPayslip).filter(PayrollPayslip.company_id == company_id)
    if period_code and period_code != "ALL":
        p = db.query(PayrollPeriod).filter(PayrollPeriod.company_id == company_id, PayrollPeriod.period_code == period_code).first()
        if p:
            slips_q = slips_q.filter(PayrollPayslip.period_id == p.id)
    if department and department != "ALL":
        slips_q = slips_q.filter(PayrollPayslip.department_name == department)
    if status and status != "ALL":
        slips_q = slips_q.filter(PayrollPayslip.status == status)

    slips = slips_q.all()
    if role_key == "employee":
        slips = [s for s in slips if s.employee_id == current_user.get("employee_id")]
    elif role_key == "manager":
        slips = [s for s in slips if can_access_record(db, current_user, "payroll", s.employee_id, all_emps)]

    total_employees = db.query(HrEmployee).filter(HrEmployee.company_id == company_id, HrEmployee.active == True).count()
    eligible_employees = db.query(EmployeeSalaryContract).filter(EmployeeSalaryContract.company_id == company_id, EmployeeSalaryContract.status == "active").count()

    total_gross = sum((to_dec(s.gross_earnings) for s in slips), Decimal("0"))
    total_deductions = sum((to_dec(s.total_deductions) for s in slips), Decimal("0"))
    total_employer = sum((to_dec(s.employer_contributions) for s in slips), Decimal("0"))
    total_net = sum((to_dec(s.net_payable) for s in slips), Decimal("0"))

    runs = db.query(PayrollRun).filter(PayrollRun.company_id == company_id).all()
    pending_runs = sum(1 for r in runs if r.status in ("draft", "calculated", "under_review", "submitted"))
    approved_runs = sum(1 for r in runs if r.status in ("approved", "locked"))
    paid_runs = sum(1 for r in runs if r.status == "paid")

    # Department breakdown
    dept_map: Dict[str, Dict[str, Any]] = {}
    for s in slips:
        d = s.department_name or "Unassigned"
        if d not in dept_map:
            dept_map[d] = {"department": d, "headcount": 0, "gross": 0.0, "deductions": 0.0, "net": 0.0, "employer": 0.0}
        dept_map[d]["headcount"] += 1
        dept_map[d]["gross"] += float(s.gross_earnings or 0)
        dept_map[d]["deductions"] += float(s.total_deductions or 0)
        dept_map[d]["employer"] += float(s.employer_contributions or 0)
        dept_map[d]["net"] += float(s.net_payable or 0)

    # Monthly trend across periods
    periods = db.query(PayrollPeriod).filter(PayrollPeriod.company_id == company_id).order_by(PayrollPeriod.period_code.asc()).all()
    trend = []
    for per in periods:
        ps = [s for s in db.query(PayrollPayslip).filter(PayrollPayslip.period_id == per.id).all() if (role_key not in ("employee", "manager") or can_access_record(db, current_user, "payroll", s.employee_id, all_emps))]
        trend.append({
            "period_code": per.period_code,
            "name": per.name,
            "gross": float(sum((to_dec(x.gross_earnings) for x in ps), Decimal("0"))),
            "deductions": float(sum((to_dec(x.total_deductions) for x in ps), Decimal("0"))),
            "net": float(sum((to_dec(x.net_payable) for x in ps), Decimal("0"))),
        })

    # Statutory validation warnings
    active_stat_types = {
        sc.statutory_type for sc in db.query(StatutoryConfiguration).filter(
            StatutoryConfiguration.company_id == company_id, StatutoryConfiguration.is_active == True
        ).all()
    }
    missing_stat = [st for st in ("PF_EMP", "ESI_EMP", "PT", "TDS") if st not in active_stat_types]

    return {
        "kpis": {
            "total_employees": total_employees if role_key in ("hr_admin", "system_admin") else len({s.employee_id for s in slips}) or 1,
            "eligible_employees": eligible_employees if role_key in ("hr_admin", "system_admin") else len({s.employee_id for s in slips}),
            "total_gross": float(total_gross),
            "total_deductions": float(total_deductions),
            "total_employer_contributions": float(total_employer),
            "total_net": float(total_net),
            "pending_payroll_runs": pending_runs,
            "approved_payroll_runs": approved_runs,
            "paid_payroll_runs": paid_runs,
            "payslips_count": len(slips),
        },
        "department_breakdown": list(dept_map.values()),
        "monthly_trend": trend,
        "statutory_warnings": [f"Mandatory statutory config '{m}' is missing or inactive." for m in missing_stat],
    }


# =====================================================================
# 2. SALARY COMPONENTS MASTER
# =====================================================================
@router.get("/components")
def list_components(
    company_id: int = 1,
    search: str = "",
    category: str = "ALL",
    include_inactive: bool = True,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_permission(db, current_user, "payroll", "view")
    q = db.query(SalaryComponent).filter(SalaryComponent.company_id == company_id)
    if category != "ALL":
        q = q.filter(SalaryComponent.category == category)
    if not include_inactive:
        q = q.filter(SalaryComponent.is_active == True)
    rows = q.order_by(SalaryComponent.sequence.asc(), SalaryComponent.id.asc()).all()
    if search.strip():
        s = search.lower().strip()
        rows = [r for r in rows if s in r.name.lower() or s in r.code.lower()]
    return [_serialize(r) for r in rows]


@router.post("/components")
def create_component(req: ComponentIn, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if not (has_permission(db, current_user, "payroll", "create") or has_permission(db, current_user, "payroll", "configure")):
        raise HTTPException(403, "Not authorized to create salary components")
    code = req.code.upper().strip()
    if db.query(SalaryComponent).filter(SalaryComponent.company_id == req.company_id, SalaryComponent.code == code).first():
        raise HTTPException(400, f"Component code '{code}' already exists")
    comp = SalaryComponent(
        company_id=req.company_id, name=req.name.strip(), code=code, category=req.category,
        component_type=req.component_type, calculation_method=req.calculation_method,
        taxability=req.taxability, is_pf_wage=req.is_pf_wage, is_esi_wage=req.is_esi_wage,
        is_active=req.is_active, sequence=req.sequence, description=req.description,
        created_by=current_user.get("name", "Admin"), updated_by=current_user.get("name", "Admin"),
    )
    db.add(comp)
    db.commit()
    db.refresh(comp)
    data = _serialize(comp)
    _payroll_audit(db, current_user, req.company_id, "salary_component", comp.id, "CREATE", after=data)
    return data


@router.get("/components/{comp_id}")
def get_component(comp_id: int, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "view")
    c = db.query(SalaryComponent).filter(SalaryComponent.id == comp_id).first()
    if not c:
        raise HTTPException(404, "Component not found")
    return _serialize(c)


@router.put("/components/{comp_id}")
def update_component(comp_id: int, req: ComponentIn, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if not (has_permission(db, current_user, "payroll", "edit") or has_permission(db, current_user, "payroll", "configure")):
        raise HTTPException(403, "Not authorized to edit salary components")
    c = db.query(SalaryComponent).filter(SalaryComponent.id == comp_id).first()
    if not c:
        raise HTTPException(404, "Component not found")
    before = _serialize(c)
    for field in ("name", "category", "component_type", "calculation_method", "taxability", "is_pf_wage", "is_esi_wage", "is_active", "sequence", "description"):
        setattr(c, field, getattr(req, field))
    c.code = req.code.upper().strip()
    c.updated_by = current_user.get("name", "Admin")
    db.commit()
    db.refresh(c)
    after = _serialize(c)
    _payroll_audit(db, current_user, c.company_id, "salary_component", c.id, "UPDATE", before=before, after=after)
    return after


@router.delete("/components/{comp_id}")
def delete_or_archive_component(comp_id: int, archive_only: bool = False, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if not (has_permission(db, current_user, "payroll", "edit") or has_permission(db, current_user, "payroll", "configure")):
        raise HTTPException(403, "Not authorized to delete salary components")
    c = db.query(SalaryComponent).filter(SalaryComponent.id == comp_id).first()
    if not c:
        raise HTTPException(404, "Component not found")
    if archive_only:
        c.is_active = False
        db.commit()
        return _serialize(c)
    used_in_approved = (
        db.query(PayrollPayslipLine)
        .join(PayrollPayslip, PayrollPayslipLine.payslip_id == PayrollPayslip.id)
        .filter(
            PayrollPayslipLine.component_id == comp_id,
            PayrollPayslip.status.in_(("approved", "locked", "paid")),
        )
        .first()
    )
    if used_in_approved:
        raise HTTPException(400, "Cannot delete component already used in approved/locked payroll records. Archive it instead.")
    db.delete(c)
    db.commit()
    _payroll_audit(db, current_user, c.company_id, "salary_component", comp_id, "DELETE", before={"code": c.code})
    return {"deleted": comp_id}


# =====================================================================
# 3. SALARY STRUCTURES
# =====================================================================
def _serialize_structure(db: Session, st: SalaryStructure) -> Dict[str, Any]:
    d = _serialize(st)
    lines = db.query(SalaryStructureLine).filter(SalaryStructureLine.structure_id == st.id).order_by(SalaryStructureLine.sequence.asc()).all()
    enriched = []
    for ln in lines:
        ld = _serialize(ln)
        comp = db.query(SalaryComponent).filter(SalaryComponent.id == ln.component_id).first()
        rule = db.query(SalaryRule).filter(SalaryRule.id == ln.rule_id).first() if ln.rule_id else None
        ld["component_name"] = comp.name if comp else ""
        ld["component_code"] = comp.code if comp else ""
        ld["category"] = comp.category if comp else ""
        ld["rule_name"] = rule.name if rule else ""
        enriched.append(ld)
    d["lines"] = enriched
    return d


@router.get("/structures")
def list_structures(company_id: int = 1, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "view")
    rows = db.query(SalaryStructure).filter(SalaryStructure.company_id == company_id).order_by(SalaryStructure.id.asc()).all()
    return [_serialize_structure(db, r) for r in rows]


@router.post("/structures")
def create_structure(req: StructureIn, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if not (has_permission(db, current_user, "payroll", "create") or has_permission(db, current_user, "payroll", "configure")):
        raise HTTPException(403, "Not authorized to create salary structures")
    code = req.code.upper().strip()
    if db.query(SalaryStructure).filter(SalaryStructure.company_id == req.company_id, SalaryStructure.code == code).first():
        raise HTTPException(400, f"Structure code '{code}' already exists")
    st = SalaryStructure(
        company_id=req.company_id, name=req.name.strip(), code=code, country_code=req.country_code,
        state_name=req.state_name, pay_frequency=req.pay_frequency, structure_basis=req.structure_basis,
        effective_from=req.effective_from, effective_to=req.effective_to, description=req.description,
        status=req.status, created_by=current_user.get("name", "HR"), updated_by=current_user.get("name", "HR"),
    )
    db.add(st)
    db.flush()
    for ln in (req.lines or []):
        db.add(SalaryStructureLine(
            structure_id=st.id, component_id=ln.component_id, rule_id=ln.rule_id,
            sequence=ln.sequence, calculation_basis=ln.calculation_basis, percentage=to_dec(ln.percentage),
            fixed_amount=to_dec(ln.fixed_amount), condition_summary=ln.condition_summary, effective_date=ln.effective_date,
        ))
    db.commit()
    db.refresh(st)
    res = _serialize_structure(db, st)
    _payroll_audit(db, current_user, req.company_id, "salary_structure", st.id, "CREATE", after={"code": code, "name": st.name})
    return res


@router.get("/structures/{struct_id}")
def get_structure(struct_id: int, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "view")
    st = db.query(SalaryStructure).filter(SalaryStructure.id == struct_id).first()
    if not st:
        raise HTTPException(404, "Structure not found")
    return _serialize_structure(db, st)


@router.put("/structures/{struct_id}")
def update_structure(struct_id: int, req: StructureIn, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if not (has_permission(db, current_user, "payroll", "edit") or has_permission(db, current_user, "payroll", "configure")):
        raise HTTPException(403, "Not authorized to update salary structures")
    st = db.query(SalaryStructure).filter(SalaryStructure.id == struct_id).first()
    if not st:
        raise HTTPException(404, "Structure not found")
    for f in ("name", "country_code", "state_name", "pay_frequency", "structure_basis", "effective_from", "effective_to", "description", "status"):
        setattr(st, f, getattr(req, f))
    st.code = req.code.upper().strip()
    st.updated_by = current_user.get("name", "HR")
    if req.lines is not None:
        db.query(SalaryStructureLine).filter(SalaryStructureLine.structure_id == struct_id).delete()
        for ln in req.lines:
            db.add(SalaryStructureLine(
                structure_id=st.id, component_id=ln.component_id, rule_id=ln.rule_id,
                sequence=ln.sequence, calculation_basis=ln.calculation_basis, percentage=to_dec(ln.percentage),
                fixed_amount=to_dec(ln.fixed_amount), condition_summary=ln.condition_summary, effective_date=ln.effective_date,
            ))
    db.commit()
    res = _serialize_structure(db, st)
    _payroll_audit(db, current_user, st.company_id, "salary_structure", st.id, "UPDATE", after={"code": st.code})
    return res


@router.post("/structures/{struct_id}/duplicate")
def duplicate_structure(struct_id: int, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if not (has_permission(db, current_user, "payroll", "create") or has_permission(db, current_user, "payroll", "configure")):
        raise HTTPException(403, "Not authorized to duplicate salary structures")
    src = db.query(SalaryStructure).filter(SalaryStructure.id == struct_id).first()
    if not src:
        raise HTTPException(404, "Structure not found")
    count = db.query(SalaryStructure).filter(SalaryStructure.company_id == src.company_id).count() + 1
    copy = SalaryStructure(
        company_id=src.company_id, name=f"{src.name} (Copy)", code=f"{src.code}_COPY_{count}",
        country_code=src.country_code, state_name=src.state_name, pay_frequency=src.pay_frequency,
        structure_basis=src.structure_basis, effective_from=src.effective_from, effective_to=src.effective_to,
        description=src.description, status="draft", created_by=current_user.get("name", "HR"), updated_by=current_user.get("name", "HR"),
    )
    db.add(copy)
    db.flush()
    for ln in db.query(SalaryStructureLine).filter(SalaryStructureLine.structure_id == src.id).all():
        db.add(SalaryStructureLine(
            structure_id=copy.id, component_id=ln.component_id, rule_id=ln.rule_id,
            sequence=ln.sequence, calculation_basis=ln.calculation_basis, percentage=ln.percentage,
            fixed_amount=ln.fixed_amount, condition_summary=ln.condition_summary, effective_date=ln.effective_date,
        ))
    db.commit()
    return _serialize_structure(db, copy)


# =====================================================================
# 4. DYNAMIC SALARY RULES ENGINE & FORMULA BUILDER
# =====================================================================
def _serialize_rule(db: Session, r: SalaryRule) -> Dict[str, Any]:
    d = _serialize(r)
    comp = db.query(SalaryComponent).filter(SalaryComponent.id == r.component_id).first()
    d["component_name"] = comp.name if comp else ""
    d["component_code"] = comp.code if comp else ""
    d["conditions"] = [_serialize(c) for c in db.query(SalaryRuleCondition).filter(SalaryRuleCondition.rule_id == r.id).all()]
    return d


@router.get("/rules")
def list_rules(company_id: int = 1, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "view")
    if current_user.get("role_key") == "manager":
        raise HTTPException(403, "Managers cannot access or edit salary rules")
    rows = db.query(SalaryRule).filter(SalaryRule.company_id == company_id).order_by(SalaryRule.sequence.asc(), SalaryRule.id.asc()).all()
    return [_serialize_rule(db, r) for r in rows]


@router.post("/rules")
def create_rule(req: RuleIn, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "configure")
    code = req.code.upper().strip()
    if db.query(SalaryRule).filter(SalaryRule.company_id == req.company_id, SalaryRule.code == code).first():
        raise HTTPException(400, f"Rule code '{code}' already exists")
    if req.calc_method in ("formula", "balance") and req.formula_expr:
        try:
            SafeFormulaEvaluator.extract_variables(req.formula_expr)
        except FormulaValidationError as exc:
            raise HTTPException(400, str(exc))
    r = SalaryRule(
        company_id=req.company_id, name=req.name.strip(), code=code, description=req.description,
        category=req.category, component_id=req.component_id, sequence=req.sequence, is_active=req.is_active,
        effective_from=req.effective_from, effective_to=req.effective_to, calc_method=req.calc_method,
        base_component_code=req.base_component_code, percentage=to_dec(req.percentage),
        fixed_amount=to_dec(req.fixed_amount), formula_expr=req.formula_expr, statutory_type=req.statutory_type,
        is_prorated=req.is_prorated, rounding_mode=req.rounding_mode,
        created_by=current_user.get("name", "Admin"), updated_by=current_user.get("name", "Admin"),
    )
    # Test circular dependency before committing
    existing = db.query(SalaryRule).filter(SalaryRule.company_id == req.company_id, SalaryRule.is_active == True).all()
    try:
        resolve_rule_order(existing + [r])
    except FormulaValidationError as exc:
        raise HTTPException(400, str(exc))

    db.add(r)
    db.flush()
    for c in (req.conditions or []):
        db.add(SalaryRuleCondition(rule_id=r.id, logic_op=c.logic_op, left_operand=c.left_operand, operator=c.operator, right_value=c.right_value))
    db.commit()
    db.refresh(r)
    res = _serialize_rule(db, r)
    _payroll_audit(db, current_user, req.company_id, "salary_rule", r.id, "CREATE", after={"code": r.code, "formula": r.formula_expr})
    return res


@router.get("/rules/{rule_id}")
def get_rule(rule_id: int, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "view")
    r = db.query(SalaryRule).filter(SalaryRule.id == rule_id).first()
    if not r:
        raise HTTPException(404, "Rule not found")
    return _serialize_rule(db, r)


@router.put("/rules/{rule_id}")
def update_rule(rule_id: int, req: RuleIn, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "configure")
    r = db.query(SalaryRule).filter(SalaryRule.id == rule_id).first()
    if not r:
        raise HTTPException(404, "Rule not found")
    before = _serialize_rule(db, r)
    if req.calc_method in ("formula", "balance") and req.formula_expr:
        try:
            SafeFormulaEvaluator.extract_variables(req.formula_expr)
        except FormulaValidationError as exc:
            raise HTTPException(400, str(exc))
    for f in ("name", "description", "category", "component_id", "sequence", "is_active", "effective_from", "effective_to", "calc_method", "base_component_code", "formula_expr", "statutory_type", "is_prorated", "rounding_mode"):
        setattr(r, f, getattr(req, f))
    r.code = req.code.upper().strip()
    r.percentage = to_dec(req.percentage)
    r.fixed_amount = to_dec(req.fixed_amount)
    r.updated_by = current_user.get("name", "Admin")

    others = db.query(SalaryRule).filter(SalaryRule.company_id == r.company_id, SalaryRule.id != r.id, SalaryRule.is_active == True).all()
    if r.is_active:
        try:
            resolve_rule_order(others + [r])
        except FormulaValidationError as exc:
            db.rollback()
            raise HTTPException(400, str(exc))

    if req.conditions is not None:
        db.query(SalaryRuleCondition).filter(SalaryRuleCondition.rule_id == r.id).delete()
        for c in req.conditions:
            db.add(SalaryRuleCondition(rule_id=r.id, logic_op=c.logic_op, left_operand=c.left_operand, operator=c.operator, right_value=c.right_value))
    db.commit()
    after = _serialize_rule(db, r)
    _payroll_audit(db, current_user, r.company_id, "salary_rule", r.id, "UPDATE", before={"formula": before.get("formula_expr")}, after={"formula": after.get("formula_expr")})
    return after


@router.delete("/rules/{rule_id}")
def delete_rule(rule_id: int, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "configure")
    r = db.query(SalaryRule).filter(SalaryRule.id == rule_id).first()
    if not r:
        raise HTTPException(404, "Rule not found")
    db.query(SalaryRuleCondition).filter(SalaryRuleCondition.rule_id == rule_id).delete()
    db.query(SalaryStructureLine).filter(SalaryStructureLine.rule_id == rule_id).update({"rule_id": None})
    db.delete(r)
    db.commit()
    return {"deleted": rule_id}


@router.post("/rules/validate")
def validate_formula(req: FormulaValidateIn, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "view")
    try:
        vars_used = SafeFormulaEvaluator.extract_variables(req.formula_expr)
    except FormulaValidationError as exc:
        return {"valid": False, "error": str(exc), "variables": []}

    known_vars = {
        "GROSS_TARGET", "CTC", "MONTHLY_CTC", "GROSS", "TOTAL_EARNINGS", "PF_WAGES",
        "CALENDAR_DAYS", "SCHEDULED_DAYS", "PRESENT_DAYS", "PAID_LEAVE_DAYS",
        "UNPAID_LEAVE_DAYS", "PAYABLE_DAYS", "OVERTIME_HOURS", "DAILY_RATE",
        "HOURLY_RATE", "OT_RATE", "PRORATION_RATIO",
    }
    known_vars.update(c.code for c in db.query(SalaryComponent).filter(SalaryComponent.company_id == req.company_id).all())
    known_vars.update(r.code for r in db.query(SalaryRule).filter(SalaryRule.company_id == req.company_id).all())
    known_vars.update(p.code for p in db.query(SalaryRuleParameter).filter(SalaryRuleParameter.company_id == req.company_id).all())

    unknown = [v for v in vars_used if v not in known_vars]
    if unknown:
        return {"valid": False, "error": f"Unknown component/variable(s): {', '.join(unknown)}", "variables": vars_used}
    if req.rule_code.upper() in vars_used:
        return {"valid": False, "error": f"Circular dependency detected: {req.rule_code.upper()} references itself", "variables": vars_used}

    # Test evaluation with sample values (catching division by zero)
    sample_ctx = {k: Decimal("1000") for k in known_vars}
    sample_ctx["GROSS_TARGET"] = Decimal("50000")
    sample_ctx["BASIC"] = Decimal("20000")
    sample_ctx["HRA"] = Decimal("10000")
    sample_ctx["CONVEYANCE"] = Decimal("2000")
    try:
        sample_val = SafeFormulaEvaluator.evaluate(req.formula_expr, sample_ctx)
    except FormulaValidationError as exc:
        return {"valid": False, "error": str(exc), "variables": vars_used}
    return {"valid": True, "variables": vars_used, "sample_output": float(sample_val)}


@router.post("/rules/preview")
def preview_rules(req: RulePreviewIn, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "view")
    components = {c.id: c for c in db.query(SalaryComponent).filter(SalaryComponent.company_id == req.company_id).all()}
    rules = db.query(SalaryRule).filter(SalaryRule.company_id == req.company_id, SalaryRule.is_active == True).all()
    if req.structure_id:
        struct_line_rule_ids = {l.rule_id for l in db.query(SalaryStructureLine).filter(SalaryStructureLine.structure_id == req.structure_id).all() if l.rule_id}
        if struct_line_rule_ids:
            rules = [r for r in rules if r.id in struct_line_rule_ids]

    conds: Dict[int, List[Any]] = {}
    for r in rules:
        conds[r.id] = db.query(SalaryRuleCondition).filter(SalaryRuleCondition.rule_id == r.id).all()

    stat_cfgs = db.query(StatutoryConfiguration).filter(StatutoryConfiguration.company_id == req.company_id, StatutoryConfiguration.is_active == True).all()
    slabs: Dict[int, List[Any]] = {sc.id: db.query(StatutorySlab).filter(StatutorySlab.statutory_config_id == sc.id).all() for sc in stat_cfgs}
    params = {p.code: to_dec(p.param_value) for p in db.query(SalaryRuleParameter).filter(SalaryRuleParameter.company_id == req.company_id).all()}

    sample_emp = SimpleNamespace(id=0, name="Sample Employee", department_name="Engineering", job_title="Engineer")
    sample_contract = SimpleNamespace(
        monthly_gross_target=req.monthly_gross_target, annual_ctc=req.annual_ctc,
        daily_rate=req.monthly_gross_target / max(1.0, req.scheduled_days),
        hourly_rate=req.monthly_gross_target / max(1.0, req.scheduled_days * 8),
        overtime_hourly_rate=req.overtime_hourly_rate,
        pf_applicable=req.pf_applicable, esi_applicable=req.esi_applicable,
        pt_applicable=req.pt_applicable, tds_applicable=req.tds_applicable, lwf_applicable=False,
        state_name=req.state_name, tax_regime=req.tax_regime, proration_policy="working_days",
    )
    sched = to_dec(req.scheduled_days)
    unpaid = to_dec(req.unpaid_leave_days)
    att_sum = {
        "calendar_days": Decimal("30"),
        "scheduled_days": sched,
        "present_days": to_dec(req.present_days),
        "paid_leave_days": Decimal("0"),
        "unpaid_leave_days": unpaid,
        "holidays_days": Decimal("0"),
        "weekly_off_days": Decimal("8"),
        "payable_days": max(Decimal("0"), min(sched, sched - unpaid)),
        "overtime_hours": to_dec(req.overtime_hours),
    }

    try:
        res = calculate_employee_payroll(
            sample_emp, sample_contract, rules, conds, components, {}, stat_cfgs, slabs, params, att_sum, [], "2026-12-01"
        )
    except FormulaValidationError as exc:
        raise HTTPException(400, str(exc))

    formula_preview = None
    if req.formula_expr and req.formula_expr.strip():
        ctx = {
            "GROSS_TARGET": to_dec(req.monthly_gross_target),
            "CTC": to_dec(req.annual_ctc),
            "MONTHLY_CTC": to_dec(req.annual_ctc) / Decimal("12"),
            "GROSS": res["gross_earnings"],
            "TOTAL_EARNINGS": res["gross_earnings"],
            "OVERTIME_HOURS": to_dec(req.overtime_hours),
            "OT_RATE": to_dec(req.overtime_hourly_rate),
            "PAYABLE_DAYS": att_sum["payable_days"],
            "SCHEDULED_DAYS": sched,
            "UNPAID_LEAVE_DAYS": unpaid,
            **params,
        }
        for l in res["lines"]:
            ctx[l["component_code"]] = l["prorated_amount"]
        try:
            formula_preview = float(SafeFormulaEvaluator.evaluate(req.formula_expr, ctx))
        except FormulaValidationError as exc:
            raise HTTPException(400, str(exc))

    return {
        "gross_earnings": float(res["gross_earnings"]),
        "total_deductions": float(res["total_deductions"]),
        "employer_contributions": float(res["employer_contributions"]),
        "net_payable": float(res["net_payable"]),
        "amount_in_words": res["amount_in_words"],
        "formula_preview": formula_preview,
        "lines": [
            {**l, "full_amount": float(l["full_amount"]), "prorated_amount": float(l["prorated_amount"])}
            for l in res["lines"]
        ],
    }


# =====================================================================
# 5. EMPLOYEE SALARY ASSIGNMENT & VERSIONED REVISIONS
# =====================================================================
def _serialize_contract(db: Session, c: EmployeeSalaryContract) -> Dict[str, Any]:
    d = _serialize(c)
    emp = db.query(HrEmployee).filter(HrEmployee.id == c.employee_id).first()
    st = db.query(SalaryStructure).filter(SalaryStructure.id == c.structure_id).first()
    overrides = db.query(EmployeeSalaryOverride).filter(EmployeeSalaryOverride.contract_id == c.id, EmployeeSalaryOverride.is_active == True).all()
    d["employee_name"] = emp.name if emp else ""
    d["employee_code"] = emp.employee_code if emp else ""
    d["department_name"] = emp.department_name if emp else ""
    d["designation"] = emp.job_title if emp else ""
    d["structure_name"] = st.name if st else ""
    d["overrides"] = [_serialize(o) for o in overrides]
    return d


@router.get("/employee-salaries")
def list_employee_salaries(company_id: int = 1, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "view")
    role_key = current_user.get("role_key", "employee")
    q = db.query(EmployeeSalaryContract).filter(EmployeeSalaryContract.company_id == company_id, EmployeeSalaryContract.status == "active")
    if role_key == "employee":
        q = q.filter(EmployeeSalaryContract.employee_id == current_user.get("employee_id"))
    elif role_key == "manager":
        raise HTTPException(403, "Managers cannot view individual employee salary structures")
    rows = q.all()
    return [_serialize_contract(db, r) for r in rows]


@router.post("/employee-salaries")
def assign_employee_salary(req: EmployeeSalaryIn, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if not (has_permission(db, current_user, "payroll", "create") or has_permission(db, current_user, "payroll", "edit")):
        raise HTTPException(403, "Not authorized to assign employee salaries")
    emp = db.query(HrEmployee).filter(HrEmployee.id == req.employee_id).first()
    if not emp:
        raise HTTPException(404, "Employee not found")
    # Supersede prior active contract
    prior = db.query(EmployeeSalaryContract).filter(EmployeeSalaryContract.employee_id == req.employee_id, EmployeeSalaryContract.status == "active").all()
    next_ver = max((p.version for p in prior), default=0) + 1
    for p in prior:
        p.status = "superseded"

    gross = to_dec(req.monthly_gross_target)
    ctc = to_dec(req.annual_ctc) if req.annual_ctc > 0 else gross * Decimal("12")
    contract = EmployeeSalaryContract(
        company_id=req.company_id or emp.company_id, employee_id=req.employee_id, structure_id=req.structure_id,
        annual_ctc=ctc, monthly_gross_target=gross,
        daily_rate=to_dec(req.daily_rate) if req.daily_rate > 0 else (gross / Decimal("22")).quantize(Decimal("0.01")),
        hourly_rate=to_dec(req.hourly_rate) if req.hourly_rate > 0 else (gross / Decimal("176")).quantize(Decimal("0.01")),
        overtime_hourly_rate=to_dec(req.overtime_hourly_rate),
        pf_applicable=req.pf_applicable, esi_applicable=req.esi_applicable,
        pt_applicable=req.pt_applicable, tds_applicable=req.tds_applicable, lwf_applicable=req.lwf_applicable,
        tax_regime=req.tax_regime, state_name=req.state_name, uan_number=req.uan_number, pan_number=req.pan_number,
        proration_policy=req.proration_policy, effective_from=req.effective_from, effective_to=req.effective_to,
        version=next_ver, status="active",
        created_by=current_user.get("name", "HR"), updated_by=current_user.get("name", "HR"),
    )
    db.add(contract)
    db.flush()
    for ov in (req.overrides or []):
        db.add(EmployeeSalaryOverride(contract_id=contract.id, component_id=ov.component_id, override_amount=to_dec(ov.override_amount), is_active=True))
    db.commit()
    db.refresh(contract)
    _payroll_audit(db, current_user, contract.company_id, "employee_salary", contract.employee_id, "ASSIGN", after={"gross": float(gross), "version": next_ver})
    return _serialize_contract(db, contract)


@router.get("/employee-salaries/{employee_id}")
def get_employee_salary(employee_id: int, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "view")
    role_key = current_user.get("role_key", "employee")
    if role_key == "employee" and employee_id != current_user.get("employee_id"):
        raise HTTPException(403, "Employees can only view their own salary record")
    if role_key == "manager" and employee_id != current_user.get("employee_id"):
        raise HTTPException(403, "Managers cannot access unauthorized employee salary details")
    contracts = db.query(EmployeeSalaryContract).filter(EmployeeSalaryContract.employee_id == employee_id).order_by(EmployeeSalaryContract.version.desc()).all()
    revisions = db.query(EmployeeSalaryRevision).filter(EmployeeSalaryRevision.employee_id == employee_id).order_by(EmployeeSalaryRevision.id.desc()).all()
    return {
        "active_contract": _serialize_contract(db, contracts[0]) if contracts else None,
        "history": [_serialize_contract(db, c) for c in contracts],
        "revisions": [_serialize(r) for r in revisions],
    }


@router.post("/employee-salaries/{employee_id}/revision")
def create_salary_revision(employee_id: int, req: SalaryRevisionIn, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if not (has_permission(db, current_user, "payroll", "create") or has_permission(db, current_user, "payroll", "edit")):
        raise HTTPException(403, "Not authorized to process salary revisions")
    curr = db.query(EmployeeSalaryContract).filter(EmployeeSalaryContract.employee_id == employee_id, EmployeeSalaryContract.status == "active").first()
    if not curr:
        raise HTTPException(404, "No active salary contract found for employee")

    old_gross = to_dec(curr.monthly_gross_target)
    old_ctc = to_dec(curr.annual_ctc)
    new_gross = to_dec(req.new_gross)
    new_ctc = to_dec(req.new_ctc) if req.new_ctc else new_gross * Decimal("12")

    curr.status = "superseded"
    curr.effective_to = req.effective_date
    new_contract = EmployeeSalaryContract(
        company_id=curr.company_id, employee_id=employee_id,
        structure_id=req.structure_id or curr.structure_id,
        annual_ctc=new_ctc, monthly_gross_target=new_gross,
        daily_rate=(new_gross / Decimal("22")).quantize(Decimal("0.01")),
        hourly_rate=(new_gross / Decimal("176")).quantize(Decimal("0.01")),
        overtime_hourly_rate=curr.overtime_hourly_rate,
        pf_applicable=curr.pf_applicable if req.pf_applicable is None else req.pf_applicable,
        esi_applicable=curr.esi_applicable if req.esi_applicable is None else req.esi_applicable,
        pt_applicable=curr.pt_applicable if req.pt_applicable is None else req.pt_applicable,
        tds_applicable=curr.tds_applicable if req.tds_applicable is None else req.tds_applicable,
        lwf_applicable=curr.lwf_applicable,
        tax_regime=curr.tax_regime, state_name=curr.state_name,
        uan_number=curr.uan_number, pan_number=curr.pan_number,
        proration_policy=curr.proration_policy, effective_from=req.effective_date,
        version=curr.version + 1, status="active",
        created_by=current_user.get("name", "HR"), updated_by=current_user.get("name", "HR"),
    )
    db.add(new_contract)
    db.flush()

    for ov in (req.overrides or []):
        db.add(EmployeeSalaryOverride(contract_id=new_contract.id, component_id=ov.component_id, override_amount=to_dec(ov.override_amount), is_active=True))

    rev = EmployeeSalaryRevision(
        company_id=curr.company_id, employee_id=employee_id, previous_contract_id=curr.id,
        new_contract_id=new_contract.id, old_gross=old_gross, new_gross=new_gross,
        old_ctc=old_ctc, new_ctc=new_ctc, effective_date=req.effective_date,
        reason=req.reason, revised_by=current_user.get("name", "HR"),
    )
    db.add(rev)
    db.commit()
    _payroll_audit(db, current_user, curr.company_id, "salary_revision", employee_id, "REVISION", before={"gross": float(old_gross)}, after={"gross": float(new_gross), "effective": req.effective_date})
    return {"contract": _serialize_contract(db, new_contract), "revision": _serialize(rev)}


@router.get("/adjustments")
def list_adjustments(
    company_id: int = 1,
    period_id: Optional[int] = None,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_permission(db, current_user, "payroll", "view")
    if current_user.get("role_key") == "employee":
        raise HTTPException(403, "Employees cannot view company payroll adjustments")
    q = db.query(PayrollAdjustment).filter(PayrollAdjustment.company_id == company_id)
    if period_id is not None:
        q = q.filter(PayrollAdjustment.period_id == period_id)
    rows = q.order_by(PayrollAdjustment.id.desc()).all()
    emp_map = {e.id: e for e in db.query(HrEmployee).filter(HrEmployee.company_id == company_id).all()}
    per_map = {p.id: p for p in db.query(PayrollPeriod).filter(PayrollPeriod.company_id == company_id).all()}
    out = []
    for a in rows:
        d = _serialize(a)
        emp = emp_map.get(a.employee_id)
        per = per_map.get(a.period_id)
        d["employee_name"] = emp.name if emp else f"Employee #{a.employee_id}"
        d["employee_code"] = emp.employee_code if emp else f"EMP-{a.employee_id:04d}"
        d["department_name"] = emp.department_name if emp else ""
        d["period_name"] = per.name if per else ""
        d["period_code"] = per.period_code if per else ""
        out.append(d)
    return out


@router.post("/adjustments")
def create_adjustment(req: AdjustmentIn, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if not (has_permission(db, current_user, "payroll", "create") or has_permission(db, current_user, "payroll", "edit")):
        raise HTTPException(403, "Not authorized to create payroll adjustments")
    if req.amount <= 0:
        raise HTTPException(400, "Adjustment amount must be greater than zero")
    emp = db.query(HrEmployee).filter(HrEmployee.id == req.employee_id).first()
    if not emp:
        raise HTTPException(404, "Employee not found")
    per = db.query(PayrollPeriod).filter(PayrollPeriod.id == req.period_id).first()
    if not per:
        raise HTTPException(404, "Payroll period not found")
    adj = PayrollAdjustment(
        company_id=req.company_id,
        employee_id=req.employee_id,
        period_id=req.period_id,
        reference_payslip_id=req.reference_payslip_id,
        adjustment_type=req.adjustment_type,
        component_code=(req.component_code or "BONUS").upper(),
        amount=to_dec(req.amount),
        reason=req.reason,
        description=req.description,
        attachment_name=req.attachment_name,
        attachment_data=req.attachment_data,
        status="approved",
        created_by=current_user.get("name", "HR"),
    )
    db.add(adj)
    db.commit()
    db.refresh(adj)
    _payroll_audit(db, current_user, req.company_id, "payroll_adjustment", adj.id, "CREATE", after={"type": adj.adjustment_type, "amount": float(adj.amount), "employee_id": adj.employee_id})
    res = _serialize(adj)
    res["employee_name"] = emp.name
    res["employee_code"] = emp.employee_code
    res["department_name"] = emp.department_name
    res["period_name"] = per.name
    res["period_code"] = per.period_code
    return res


# =====================================================================
# 6. STATUTORY SETTINGS (EFFECTIVE-DATED & SLABS)
# =====================================================================
def _serialize_statutory(db: Session, sc: StatutoryConfiguration) -> Dict[str, Any]:
    d = _serialize(sc)
    d["slabs"] = [_serialize(sb) for sb in db.query(StatutorySlab).filter(StatutorySlab.statutory_config_id == sc.id).order_by(StatutorySlab.min_wage.asc()).all()]
    return d


@router.get("/statutory")
def list_statutory(company_id: int = 1, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "view")
    rows = db.query(StatutoryConfiguration).filter(StatutoryConfiguration.company_id == company_id).order_by(StatutoryConfiguration.id.asc()).all()
    return [_serialize_statutory(db, r) for r in rows]


@router.post("/statutory")
def create_statutory(req: StatutoryIn, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "configure")
    sc = StatutoryConfiguration(
        company_id=req.company_id, country_code=req.country_code, statutory_type=req.statutory_type,
        state_name=req.state_name, employee_category=req.employee_category, wage_basis=req.wage_basis,
        percentage=to_dec(req.percentage), wage_ceiling=to_dec(req.wage_ceiling), enforce_ceiling=req.enforce_ceiling,
        min_amount=to_dec(req.min_amount), max_amount=to_dec(req.max_amount), financial_year=req.financial_year,
        tax_regime=req.tax_regime, effective_from=req.effective_from, effective_to=req.effective_to,
        is_active=req.is_active, created_by=current_user.get("name", "Admin"), updated_by=current_user.get("name", "Admin"),
    )
    db.add(sc)
    db.flush()
    for sb in (req.slabs or []):
        db.add(StatutorySlab(statutory_config_id=sc.id, min_wage=to_dec(sb.min_wage), max_wage=to_dec(sb.max_wage) if sb.max_wage is not None else None, rate_pct=to_dec(sb.rate_pct), fixed_amount=to_dec(sb.fixed_amount), notes=sb.notes))
    db.commit()
    res = _serialize_statutory(db, sc)
    _payroll_audit(db, current_user, req.company_id, "statutory_config", sc.id, "CREATE", after={"type": sc.statutory_type, "state": sc.state_name})
    return res


@router.put("/statutory/{stat_id}")
def update_statutory(stat_id: int, req: StatutoryIn, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "configure")
    sc = db.query(StatutoryConfiguration).filter(StatutoryConfiguration.id == stat_id).first()
    if not sc:
        raise HTTPException(404, "Statutory configuration not found")
    before = _serialize_statutory(db, sc)
    for f in ("country_code", "statutory_type", "state_name", "employee_category", "wage_basis", "enforce_ceiling", "financial_year", "tax_regime", "effective_from", "effective_to", "is_active"):
        setattr(sc, f, getattr(req, f))
    sc.percentage = to_dec(req.percentage)
    sc.wage_ceiling = to_dec(req.wage_ceiling)
    sc.min_amount = to_dec(req.min_amount)
    sc.max_amount = to_dec(req.max_amount)
    sc.updated_by = current_user.get("name", "Admin")
    if req.slabs is not None:
        db.query(StatutorySlab).filter(StatutorySlab.statutory_config_id == sc.id).delete()
        for sb in req.slabs:
            db.add(StatutorySlab(statutory_config_id=sc.id, min_wage=to_dec(sb.min_wage), max_wage=to_dec(sb.max_wage) if sb.max_wage is not None else None, rate_pct=to_dec(sb.rate_pct), fixed_amount=to_dec(sb.fixed_amount), notes=sb.notes))
    db.commit()
    after = _serialize_statutory(db, sc)
    _payroll_audit(db, current_user, sc.company_id, "statutory_config", sc.id, "UPDATE", before={"percentage": before["percentage"]}, after={"percentage": after["percentage"]})
    return after


# =====================================================================
# 7. PAYROLL PERIODS, PROCESSING, APPROVALS & LOCKING
# =====================================================================
@router.get("/periods")
def list_periods(company_id: int = 1, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "view")
    return [_serialize(p) for p in db.query(PayrollPeriod).filter(PayrollPeriod.company_id == company_id).order_by(PayrollPeriod.period_code.desc()).all()]


@router.post("/periods")
def create_period(req: PeriodIn, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if not (has_permission(db, current_user, "payroll", "create") or has_permission(db, current_user, "payroll", "configure")):
        raise HTTPException(403, "Not authorized to create payroll periods")
    if req.date_start > req.date_end:
        raise HTTPException(400, "Period start date cannot be after end date")
    existing = db.query(PayrollPeriod).filter(
        PayrollPeriod.company_id == req.company_id,
        PayrollPeriod.period_code == req.period_code,
    ).first()
    if existing:
        raise HTTPException(400, f"Payroll period '{req.period_code}' already exists")
    overlap = db.query(PayrollPeriod).filter(
        PayrollPeriod.company_id == req.company_id,
        PayrollPeriod.date_start <= req.date_end,
        PayrollPeriod.date_end >= req.date_start,
    ).first()
    if overlap:
        raise HTTPException(
            400,
            f"Date range overlaps with existing period '{overlap.name}' ({overlap.date_start} to {overlap.date_end})",
        )
    p = PayrollPeriod(
        company_id=req.company_id, name=req.name, period_code=req.period_code, year=req.year, month=req.month,
        date_start=req.date_start, date_end=req.date_end, calendar_days=req.calendar_days,
        scheduled_working_days=to_dec(req.scheduled_working_days), proration_policy=req.proration_policy,
        deadline_date=req.deadline_date, applicable_department=req.applicable_department or "ALL",
        description=req.description, status="open",
    )
    db.add(p)
    db.commit()
    db.refresh(p)
    return _serialize(p)


def _serialize_run(db: Session, r: PayrollRun) -> Dict[str, Any]:
    d = _serialize(r)
    per = db.query(PayrollPeriod).filter(PayrollPeriod.id == r.period_id).first()
    d["period_name"] = per.name if per else ""
    d["period_code"] = per.period_code if per else ""
    d["approvals"] = [_serialize(a) for a in db.query(PayrollApproval).filter(PayrollApproval.payroll_run_id == r.id).order_by(PayrollApproval.id.asc()).all()]
    return d


@router.get("/runs")
def list_runs(company_id: int = 1, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "view")
    if current_user.get("role_key") == "employee":
        raise HTTPException(403, "Employees cannot view company payroll runs")
    return [_serialize_run(db, r) for r in db.query(PayrollRun).filter(PayrollRun.company_id == company_id).order_by(PayrollRun.id.desc()).all()]


@router.post("/runs")
def create_run(req: RunCreateIn, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if not (has_permission(db, current_user, "payroll", "create") or has_permission(db, current_user, "payroll", "edit")):
        raise HTTPException(403, "Not authorized to create payroll runs")
    per = db.query(PayrollPeriod).filter(PayrollPeriod.id == req.period_id).first()
    if not per:
        raise HTTPException(404, "Payroll period not found")
    count = db.query(PayrollRun).filter(PayrollRun.company_id == req.company_id).count() + 1
    run = PayrollRun(
        company_id=req.company_id, period_id=req.period_id,
        run_number=f"PAY/{per.period_code}/{count:03d}", status="draft",
        department_filter=req.department_filter or "ALL",
        location_filter=req.location_filter or "ALL",
        category_filter=req.category_filter or "ALL",
        notes=req.notes,
        error_message="",
    )
    db.add(run)
    db.commit()
    db.refresh(run)
    _payroll_audit(db, current_user, req.company_id, "payroll_run", run.id, "CREATE", after={"run_number": run.run_number})
    return _serialize_run(db, run)


@router.post("/runs/{run_id}/calculate")
def calculate_run(run_id: int, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if not (has_permission(db, current_user, "payroll", "create") or has_permission(db, current_user, "payroll", "edit")):
        raise HTTPException(403, "Not authorized to calculate payroll")
    run = db.query(PayrollRun).filter(PayrollRun.id == run_id).first()
    if not run:
        raise HTTPException(404, "Payroll run not found")
    if run.status in ("approved", "locked", "paid"):
        raise HTTPException(400, f"Cannot recalculate payroll run in '{run.status}' state")

    period = db.query(PayrollPeriod).filter(PayrollPeriod.id == run.period_id).first()
    comp = db.query(ResCompany).filter(ResCompany.id == run.company_id).first()
    curr_code = comp.currency if comp else "INR"

    # Remove previous draft/calculated payslips of this run cleanly before recalculating
    old_slips = db.query(PayrollPayslip).filter(PayrollPayslip.payroll_run_id == run.id).all()
    for os in old_slips:
        db.query(PayrollPayslipLine).filter(PayrollPayslipLine.payslip_id == os.id).delete()
        db.delete(os)
    db.flush()

    contracts = db.query(EmployeeSalaryContract).filter(
        EmployeeSalaryContract.company_id == run.company_id, EmployeeSalaryContract.status == "active"
    ).all()
    all_rules = db.query(SalaryRule).filter(SalaryRule.company_id == run.company_id, SalaryRule.is_active == True).all()
    components_by_id = {c.id: c for c in db.query(SalaryComponent).filter(SalaryComponent.company_id == run.company_id).all()}
    conds_by_rule = {r.id: db.query(SalaryRuleCondition).filter(SalaryRuleCondition.rule_id == r.id).all() for r in all_rules}
    stat_cfgs = db.query(StatutoryConfiguration).filter(StatutoryConfiguration.company_id == run.company_id, StatutoryConfiguration.is_active == True).all()
    slabs_by_cfg = {sc.id: db.query(StatutorySlab).filter(StatutorySlab.statutory_config_id == sc.id).all() for sc in stat_cfgs}
    params = {p.code: to_dec(p.param_value) for p in db.query(SalaryRuleParameter).filter(SalaryRuleParameter.company_id == run.company_id).all()}

    attendances = db.query(HrAttendance).all()
    leaves = db.query(HrLeave).all()
    holidays = db.query(PublicHoliday).all()
    work_entries = db.query(HrWorkEntry).all()
    unpaid_lt_names = {lt.name for lt in db.query(HrLeaveType).filter(HrLeaveType.is_unpaid == True).all()}

    tot_gross = Decimal("0")
    tot_ded = Decimal("0")
    tot_emplr = Decimal("0")
    tot_net = Decimal("0")
    emp_count = 0

    for contract in contracts:
        emp = db.query(HrEmployee).filter(HrEmployee.id == contract.employee_id, HrEmployee.active == True).first()
        if not emp:
            continue
        if run.department_filter != "ALL" and emp.department_name != run.department_filter:
            continue
        if getattr(run, "location_filter", "ALL") != "ALL" and (emp.branch or "") != run.location_filter:
            continue
        if getattr(run, "category_filter", "ALL") != "ALL" and (emp.employee_type or "") != run.category_filter:
            continue

        # Filter rules by selected structure lines if configured
        line_rule_ids = {ln.rule_id for ln in db.query(SalaryStructureLine).filter(SalaryStructureLine.structure_id == contract.structure_id).all() if ln.rule_id}
        rules = [r for r in all_rules if r.id in line_rule_ids] if line_rule_ids else all_rules
        overrides = {ov.component_id: to_dec(ov.override_amount) for ov in db.query(EmployeeSalaryOverride).filter(EmployeeSalaryOverride.contract_id == contract.id, EmployeeSalaryOverride.is_active == True).all()}
        adjs = db.query(PayrollAdjustment).filter(PayrollAdjustment.employee_id == emp.id, PayrollAdjustment.period_id == period.id, PayrollAdjustment.status == "approved").all()

        att_sum = compute_period_attendance_summary(emp, period, attendances, leaves, holidays, unpaid_lt_names, work_entries)
        try:
            calc = calculate_employee_payroll(
                emp, contract, rules, conds_by_rule, components_by_id, overrides, stat_cfgs, slabs_by_cfg, params, att_sum, adjs, period.date_start
            )
        except FormulaValidationError as exc:
            db.rollback()
            err_msg = f"Calculation failed for {emp.name}: {exc}"
            failed_run = db.query(PayrollRun).filter(PayrollRun.id == run_id).first()
            if failed_run:
                failed_run.error_message = err_msg
                db.commit()
            raise HTTPException(400, err_msg)

        slip_num = f"{run.run_number}/{emp.employee_code}"
        ps = PayrollPayslip(
            company_id=run.company_id, payroll_run_id=run.id, period_id=period.id,
            employee_id=emp.id, contract_id=contract.id, payslip_number=slip_num,
            employee_name=emp.name, employee_code=emp.employee_code,
            department_name=emp.department_name, designation=emp.job_title,
            joining_date=emp.contract_start, masked_bank=mask_sensitive(emp.bank_iban),
            uan_number=contract.uan_number, pan_number=mask_sensitive(contract.pan_number, 3),
            currency=curr_code, calendar_days=att_sum["calendar_days"],
            scheduled_days=att_sum["scheduled_days"], present_days=att_sum["present_days"],
            paid_leave_days=att_sum["paid_leave_days"], unpaid_leave_days=att_sum["unpaid_leave_days"],
            holidays_days=att_sum["holidays_days"], weekly_off_days=att_sum["weekly_off_days"],
            payable_days=att_sum["payable_days"], overtime_hours=att_sum["overtime_hours"],
            gross_earnings=calc["gross_earnings"], total_deductions=calc["total_deductions"],
            employer_contributions=calc["employer_contributions"], net_payable=calc["net_payable"],
            amount_in_words=calc["amount_in_words"], status="calculated",
        )
        db.add(ps)
        db.flush()
        for l in calc["lines"]:
            db.add(PayrollPayslipLine(
                payslip_id=ps.id, component_id=l["component_id"], rule_code=l["rule_code"],
                component_code=l["component_code"], component_name=l["component_name"],
                category=l["category"], sequence=l["sequence"],
                full_amount=l["full_amount"], prorated_amount=l["prorated_amount"], formula_trace=l["formula_trace"],
            ))
        tot_gross += calc["gross_earnings"]
        tot_ded += calc["total_deductions"]
        tot_emplr += calc["employer_contributions"]
        tot_net += calc["net_payable"]
        emp_count += 1

    run.employee_count = emp_count
    run.total_gross = tot_gross
    run.total_employee_deductions = tot_ded
    run.total_employer_contributions = tot_emplr
    run.total_net_payable = tot_net
    run.rejected_by = ""
    run.rejected_reason = ""
    if emp_count == 0:
        run.status = "draft"
        run.error_message = "No eligible employees with active salary contracts matched the selected scope filters."
        db.add(PayrollApproval(payroll_run_id=run.id, action="CALCULATE", actor_name=current_user.get("name", "HR"), actor_role=current_user.get("role", "HR"), comments=run.error_message))
    else:
        run.status = "calculated"
        run.error_message = ""
        run.calculated_by = current_user.get("name", "HR")
        run.calculated_at = datetime.utcnow()
        db.add(PayrollApproval(payroll_run_id=run.id, action="CALCULATE", actor_name=current_user.get("name", "HR"), actor_role=current_user.get("role", "HR"), comments=f"Calculated {emp_count} payslips"))
    db.commit()
    _payroll_audit(db, current_user, run.company_id, "payroll_run", run.id, "CALCULATE", after={"employee_count": emp_count, "net": float(tot_net)})
    return preview_run(run.id, current_user, db)


@router.get("/runs/{run_id}/preview")
@router.post("/runs/{run_id}/preview")
def preview_run(run_id: int, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "view")
    run = db.query(PayrollRun).filter(PayrollRun.id == run_id).first()
    if not run:
        raise HTTPException(404, "Payroll run not found")
    slips = db.query(PayrollPayslip).filter(PayrollPayslip.payroll_run_id == run.id).order_by(PayrollPayslip.employee_id.asc()).all()
    return {
        "run": _serialize_run(db, run),
        "payslips": [_serialize_payslip(db, s) for s in slips],
    }


@router.post("/runs/{run_id}/review")
def review_run(run_id: int, req: RunActionIn = RunActionIn(), current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if not (has_permission(db, current_user, "payroll", "edit") or has_permission(db, current_user, "payroll", "submit") or has_permission(db, current_user, "payroll", "approve")):
        raise HTTPException(403, "Not authorized to move payroll run to under review")
    run = db.query(PayrollRun).filter(PayrollRun.id == run_id).first()
    if not run:
        raise HTTPException(404, "Payroll run not found")
    if run.status != "calculated":
        raise HTTPException(400, f"Run must be calculated before review (current: {run.status})")
    if (run.employee_count or 0) <= 0:
        raise HTTPException(400, "Cannot review a payroll run with 0 eligible employees")
    run.status = "under_review"
    run.reviewed_by = current_user.get("name", "HR")
    db.query(PayrollPayslip).filter(PayrollPayslip.payroll_run_id == run.id).update({"status": "under_review"})
    db.add(PayrollApproval(payroll_run_id=run.id, action="REVIEW", actor_name=current_user.get("name", "HR"), actor_role=current_user.get("role", "HR"), comments=req.comments or "Moved to Under Review"))
    db.commit()
    _payroll_audit(db, current_user, run.company_id, "payroll_run", run.id, "REVIEW")
    return _serialize_run(db, run)


@router.post("/runs/{run_id}/submit")
def submit_run(run_id: int, req: RunActionIn = RunActionIn(), current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if not (has_permission(db, current_user, "payroll", "submit") or has_permission(db, current_user, "payroll", "create")):
        raise HTTPException(403, "Not authorized to submit payroll")
    run = db.query(PayrollRun).filter(PayrollRun.id == run_id).first()
    if not run:
        raise HTTPException(404, "Payroll run not found")
    if run.status not in ("calculated", "under_review"):
        raise HTTPException(400, f"Run must be calculated or under review before submission (current: {run.status})")
    if (run.employee_count or 0) <= 0:
        raise HTTPException(400, "Cannot submit a payroll run with 0 eligible employees")
    run.status = "submitted"
    run.submitted_by = current_user.get("name", "HR")
    run.rejected_by = ""
    run.rejected_reason = ""
    db.query(PayrollPayslip).filter(PayrollPayslip.payroll_run_id == run.id).update({"status": "submitted"})
    db.add(PayrollApproval(payroll_run_id=run.id, action="SUBMIT", actor_name=current_user.get("name", "HR"), actor_role=current_user.get("role", "HR"), comments=req.comments or "Submitted for approval"))
    db.commit()
    push_notification(db, ["system_admin"], "Payroll Submitted", f"Payroll Run {run.run_number} submitted for Admin approval.", "payroll")
    _payroll_audit(db, current_user, run.company_id, "payroll_run", run.id, "SUBMIT")
    return _serialize_run(db, run)


@router.post("/runs/{run_id}/approve")
def approve_run(run_id: int, req: RunActionIn = RunActionIn(), current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "approve")
    run = db.query(PayrollRun).filter(PayrollRun.id == run_id).first()
    if not run:
        raise HTTPException(404, "Payroll run not found")
    if run.status not in ("calculated", "under_review", "submitted"):
        raise HTTPException(400, f"Cannot approve run in '{run.status}' state")
    if (run.employee_count or 0) <= 0:
        raise HTTPException(400, "Cannot approve an empty payroll run")
    run.status = "approved"
    run.approved_by = current_user.get("name", "Admin")
    run.approved_at = datetime.utcnow()
    run.rejected_by = ""
    run.rejected_reason = ""
    db.query(PayrollPayslip).filter(PayrollPayslip.payroll_run_id == run.id).update({"status": "approved"})
    db.add(PayrollApproval(payroll_run_id=run.id, action="APPROVE", actor_name=current_user.get("name", "Admin"), actor_role=current_user.get("role", "Admin"), comments=req.comments or "Approved"))
    db.commit()
    _payroll_audit(db, current_user, run.company_id, "payroll_run", run.id, "APPROVE", after={"net": float(run.total_net_payable)})
    return _serialize_run(db, run)


@router.post("/runs/{run_id}/reject")
def reject_run(run_id: int, req: RunActionIn = RunActionIn(), current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "approve")
    run = db.query(PayrollRun).filter(PayrollRun.id == run_id).first()
    if not run:
        raise HTTPException(404, "Payroll run not found")
    if run.status not in ("under_review", "submitted"):
        raise HTTPException(400, f"Only under-review or submitted runs can be rejected (current: {run.status})")
    reason = req.comments.strip() or "Returned to HR for recalculation and verification"
    run.status = "calculated"
    run.rejected_by = current_user.get("name", "Admin")
    run.rejected_reason = reason
    db.query(PayrollPayslip).filter(PayrollPayslip.payroll_run_id == run.id).update({"status": "calculated"})
    db.add(PayrollApproval(payroll_run_id=run.id, action="REJECT", actor_name=current_user.get("name", "Admin"), actor_role=current_user.get("role", "Admin"), comments=reason))
    db.commit()
    push_notification(db, ["hr_admin"], "Payroll Returned for Revision", f"Payroll Run {run.run_number} was returned: {reason}", "payroll")
    _payroll_audit(db, current_user, run.company_id, "payroll_run", run.id, "REJECT", after={"reason": reason})
    return _serialize_run(db, run)


@router.post("/runs/{run_id}/lock")
def lock_run(run_id: int, req: RunActionIn = RunActionIn(), current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if not (has_permission(db, current_user, "payroll", "lock") or has_permission(db, current_user, "payroll", "approve")):
        raise HTTPException(403, "Not authorized to lock payroll")
    run = db.query(PayrollRun).filter(PayrollRun.id == run_id).first()
    if not run:
        raise HTTPException(404, "Payroll run not found")
    if run.status != "approved":
        raise HTTPException(400, "Payroll run must be approved before locking")

    period = db.query(PayrollPeriod).filter(PayrollPeriod.id == run.period_id).first()
    run.status = "locked"
    run.locked_by = current_user.get("name", "Admin")
    run.locked_at = datetime.utcnow()
    if period:
        period.status = "locked"
    db.query(PayrollPayslip).filter(PayrollPayslip.payroll_run_id == run.id).update({"status": "locked"})

    # Sync finalized payslips to legacy HrPayslip table for dashboard KPI consistency
    for ps in db.query(PayrollPayslip).filter(PayrollPayslip.payroll_run_id == run.id).all():
        lines = db.query(PayrollPayslipLine).filter(PayrollPayslipLine.payslip_id == ps.id).all()
        basic = sum((to_dec(l.prorated_amount) for l in lines if l.component_code == "BASIC"), Decimal("0"))
        allow = max(Decimal("0"), to_dec(ps.gross_earnings) - basic)
        if not db.query(HrPayslip).filter(HrPayslip.number == ps.payslip_number).first():
            db.add(HrPayslip(
                number=ps.payslip_number, employee_id=ps.employee_id, employee_name=ps.employee_name,
                company_id=ps.company_id, country_code="IN", currency=ps.currency,
                period_label=period.period_code if period else "2026-12",
                basic_wage=float(basic), allowances=float(allow),
                employee_statutory=float(ps.total_deductions), employer_statutory=float(ps.employer_contributions),
                net_salary=float(ps.net_payable), state="locked",
            ))

    db.add(PayrollApproval(payroll_run_id=run.id, action="LOCK", actor_name=current_user.get("name", "Admin"), actor_role=current_user.get("role", "Admin"), comments=req.comments or "Payroll locked & payslips published"))
    db.commit()
    push_notification(db, ["employee", "hr_admin"], "Payslips Published", f"Payslips for {period.name if period else run.run_number} are locked and available.", "payroll")
    _payroll_audit(db, current_user, run.company_id, "payroll_run", run.id, "LOCK")
    return _serialize_run(db, run)


@router.post("/runs/{run_id}/pay")
def pay_run(run_id: int, req: RunActionIn = RunActionIn(), current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if not (has_permission(db, current_user, "payroll", "lock") or has_permission(db, current_user, "payroll", "approve")):
        raise HTTPException(403, "Not authorized to disburse payroll")
    run = db.query(PayrollRun).filter(PayrollRun.id == run_id).first()
    if not run:
        raise HTTPException(404, "Payroll run not found")
    if run.status != "locked":
        raise HTTPException(400, "Payroll run must be locked before recording disbursement")
    ref = (req.payment_reference or "").strip() or f"NEFT-{run.run_number.replace('/', '-')}"
    run.status = "paid"
    run.paid_by = current_user.get("name", "Admin")
    run.paid_at = datetime.utcnow()
    run.payment_reference = ref
    db.query(PayrollPayslip).filter(PayrollPayslip.payroll_run_id == run.id).update({"status": "paid"})
    for ps in db.query(PayrollPayslip).filter(PayrollPayslip.payroll_run_id == run.id).all():
        db.query(HrPayslip).filter(HrPayslip.number == ps.payslip_number).update({"state": "paid"})
    db.add(PayrollApproval(payroll_run_id=run.id, action="PAY", actor_name=current_user.get("name", "Admin"), actor_role=current_user.get("role", "Admin"), comments=req.comments or f"Salary disbursed (Ref: {ref})"))
    db.commit()
    push_notification(db, ["employee", "hr_admin"], "Salaries Disbursed", f"Payroll Run {run.run_number} marked as Paid ({ref}).", "payroll")
    _payroll_audit(db, current_user, run.company_id, "payroll_run", run.id, "PAY", after={"payment_reference": ref, "net": float(run.total_net_payable)})
    return _serialize_run(db, run)


@router.post("/runs/{run_id}/cancel")
def cancel_run(run_id: int, req: RunActionIn = RunActionIn(), current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if not (has_permission(db, current_user, "payroll", "create") or has_permission(db, current_user, "payroll", "approve")):
        raise HTTPException(403, "Not authorized to cancel payroll runs")
    run = db.query(PayrollRun).filter(PayrollRun.id == run_id).first()
    if not run:
        raise HTTPException(404, "Payroll run not found")
    if run.status in ("approved", "locked", "paid", "cancelled"):
        raise HTTPException(400, f"Cannot cancel payroll run in '{run.status}' state")
    reason = (req.comments or "").strip() or "Cancelled by administrator"
    run.status = "cancelled"
    run.error_message = reason
    db.query(PayrollPayslip).filter(PayrollPayslip.payroll_run_id == run.id).update({"status": "cancelled"})
    db.add(PayrollApproval(payroll_run_id=run.id, action="CANCEL", actor_name=current_user.get("name", "HR"), actor_role=current_user.get("role", "HR"), comments=reason))
    db.commit()
    _payroll_audit(db, current_user, run.company_id, "payroll_run", run.id, "CANCEL", after={"reason": reason})
    return _serialize_run(db, run)


# =====================================================================
# 8. PAYSLIPS & PDF DOWNLOAD
# =====================================================================
def _serialize_payslip(db: Session, ps: PayrollPayslip) -> Dict[str, Any]:
    d = _serialize(ps)
    per = db.query(PayrollPeriod).filter(PayrollPeriod.id == ps.period_id).first()
    d["period_code"] = per.period_code if per else ""
    d["period_name"] = per.name if per else ""
    lines = db.query(PayrollPayslipLine).filter(PayrollPayslipLine.payslip_id == ps.id).order_by(PayrollPayslipLine.sequence.asc()).all()
    d["lines"] = [_serialize(l) for l in lines]
    return d


@router.get("/payslips")
def list_payslips(
    company_id: int = 1,
    period_code: str = "ALL",
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_permission(db, current_user, "payroll", "view")
    role_key = current_user.get("role_key", "employee")
    q = db.query(PayrollPayslip).filter(PayrollPayslip.company_id == company_id)
    if period_code != "ALL":
        p = db.query(PayrollPeriod).filter(PayrollPeriod.company_id == company_id, PayrollPeriod.period_code == period_code).first()
        if p:
            q = q.filter(PayrollPayslip.period_id == p.id)
    if role_key == "employee":
        q = q.filter(PayrollPayslip.employee_id == current_user.get("employee_id"))
    elif role_key == "manager":
        all_emps = [{c.name: getattr(e, c.name) for c in e.__table__.columns} for e in db.query(HrEmployee).all()]
        slips = [s for s in q.order_by(PayrollPayslip.id.desc()).all() if can_access_record(db, current_user, "payroll", s.employee_id, all_emps)]
        return [_serialize_payslip(db, s) for s in slips]
    return [_serialize_payslip(db, s) for s in q.order_by(PayrollPayslip.id.desc()).all()]


@router.get("/payslips/{payslip_id}")
def get_payslip(payslip_id: int, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "view")
    ps = db.query(PayrollPayslip).filter(PayrollPayslip.id == payslip_id).first()
    if not ps:
        raise HTTPException(404, "Payslip not found")
    if current_user.get("role_key") == "employee" and ps.employee_id != current_user.get("employee_id"):
        raise HTTPException(403, "Employees can only access their own payslips")
    return _serialize_payslip(db, ps)


@router.get("/payslips/{payslip_id}/pdf")
def download_payslip_pdf(payslip_id: int, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "view")
    ps = db.query(PayrollPayslip).filter(PayrollPayslip.id == payslip_id).first()
    if not ps:
        raise HTTPException(404, "Payslip not found")
    if current_user.get("role_key") == "employee" and ps.employee_id != current_user.get("employee_id"):
        raise HTTPException(403, "Employees can only download their own payslips")
    lines = db.query(PayrollPayslipLine).filter(PayrollPayslipLine.payslip_id == ps.id).order_by(PayrollPayslipLine.sequence.asc()).all()
    comp = db.query(ResCompany).filter(ResCompany.id == ps.company_id).first()
    pdf_bytes = generate_payslip_pdf(ps, lines, comp)
    filename = ps.payslip_number.replace("/", "_") + ".pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


# =====================================================================
# 9. PAYROLL REPORTS (13 REPORTS + CSV / EXCEL / PDF EXPORTS)
# =====================================================================
@router.get("/reports/{report_key}")
def get_payroll_report(
    report_key: str,
    period_code: str = "ALL",
    department: str = "ALL",
    export: str = "json",  # json | csv | xls | pdf
    company_id: int = 1,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_permission(db, current_user, "payroll", "view")
    if current_user.get("role_key") == "employee":
        raise HTTPException(403, "Payroll reports require Manager, HR, or Admin authorization")

    slips_q = db.query(PayrollPayslip).filter(PayrollPayslip.company_id == company_id)
    if period_code != "ALL":
        p = db.query(PayrollPeriod).filter(PayrollPeriod.company_id == company_id, PayrollPeriod.period_code == period_code).first()
        if p:
            slips_q = slips_q.filter(PayrollPayslip.period_id == p.id)
    if department != "ALL":
        slips_q = slips_q.filter(PayrollPayslip.department_name == department)
    slips = slips_q.order_by(PayrollPayslip.id.desc()).all()

    if current_user.get("role_key") == "manager":
        all_emps = [{c.name: getattr(e, c.name) for c in e.__table__.columns} for e in db.query(HrEmployee).all()]
        slips = [s for s in slips if can_access_record(db, current_user, "payroll", s.employee_id, all_emps)]

    title = report_key.replace("_", " ").title()
    headers: List[str] = []
    rows: List[List[Any]] = []

    if report_key in ("salary_register", "employee_salary", "payslip_history"):
        headers = ["Payslip No", "Employee Code", "Employee Name", "Department", "Payable Days", "Gross", "Deductions", "Net Payable", "Status"]
        for s in slips:
            rows.append([s.payslip_number, s.employee_code, s.employee_name, s.department_name, float(s.payable_days), float(s.gross_earnings), float(s.total_deductions), float(s.net_payable), s.status])
    elif report_key in ("department_salary", "payroll_cost"):
        headers = ["Department", "Employees", "Gross Earnings", "Deductions", "Employer Contributions", "Total CTC Cost", "Net Payable"]
        agg: Dict[str, List[float]] = {}
        for s in slips:
            d = s.department_name or "Unassigned"
            if d not in agg:
                agg[d] = [0, 0.0, 0.0, 0.0, 0.0]
            agg[d][0] += 1
            agg[d][1] += float(s.gross_earnings)
            agg[d][2] += float(s.total_deductions)
            agg[d][3] += float(s.employer_contributions)
            agg[d][4] += float(s.net_payable)
        for d, v in agg.items():
            rows.append([d, v[0], round(v[1], 2), round(v[2], 2), round(v[3], 2), round(v[1] + v[3], 2), round(v[4], 2)])
    elif report_key in ("earnings", "deductions", "pf", "esi", "pt", "tds", "employer_contribution"):
        code_filter = {
            "pf": {"PF_EMP", "PF_EMPLR"},
            "esi": {"ESI_EMP", "ESI_EMPLR"},
            "pt": {"PT"},
            "tds": {"TDS"},
        }.get(report_key)
        cat_filter = {
            "earnings": "earning",
            "deductions": "employee_deduction",
            "employer_contribution": "employer_contribution",
        }.get(report_key)
        headers = ["Payslip No", "Employee", "Component Code", "Component Name", "Category", "Amount"]
        for s in slips:
            for l in db.query(PayrollPayslipLine).filter(PayrollPayslipLine.payslip_id == s.id).all():
                if code_filter and l.component_code not in code_filter:
                    continue
                if cat_filter and l.category != cat_filter:
                    continue
                rows.append([s.payslip_number, s.employee_name, l.component_code, l.component_name, l.category, float(l.prorated_amount)])
    elif report_key == "salary_revision":
        headers = ["Employee ID", "Old Gross", "New Gross", "Old CTC", "New CTC", "Effective Date", "Reason", "Revised By"]
        for rv in db.query(EmployeeSalaryRevision).filter(EmployeeSalaryRevision.company_id == company_id).order_by(EmployeeSalaryRevision.id.desc()).all():
            rows.append([rv.employee_id, float(rv.old_gross), float(rv.new_gross), float(rv.old_ctc), float(rv.new_ctc), rv.effective_date, rv.reason, rv.revised_by])
    else:
        raise HTTPException(400, f"Unknown report type '{report_key}'")

    if export == "csv":
        return Response(
            content=generate_report_csv(headers, rows),
            media_type="text/csv",
            headers={"Content-Disposition": f'attachment; filename="{report_key}.csv"'},
        )
    if export == "xls":
        return Response(
            content=generate_report_xls(title, headers, rows),
            media_type="application/vnd.ms-excel",
            headers={"Content-Disposition": f'attachment; filename="{report_key}.xls"'},
        )
    if export == "pdf":
        return Response(
            content=generate_report_pdf(title, headers, rows),
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{report_key}.pdf"'},
        )
    return {"report": report_key, "title": title, "headers": headers, "rows": rows}


@router.get("/audit-logs")
def payroll_audit_logs(company_id: int = 1, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user.get("role_key") not in ("system_admin", "hr_admin"):
        raise HTTPException(403, "Audit logs restricted to HR/Admin")
    return [_serialize(l) for l in db.query(PayrollAuditLog).filter(PayrollAuditLog.company_id == company_id).order_by(PayrollAuditLog.id.desc()).limit(100).all()]
