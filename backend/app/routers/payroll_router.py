import json
from datetime import datetime
from decimal import Decimal
from types import SimpleNamespace
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session

from app.database import get_db
from app.services import people
from app.models.models import (
    HrAttendance, HrDepartment, HrEmployee, HrLeave, HrLeaveType,
    HrPayslip, HrWorkEntry, PublicHoliday, ResCompany, SystemSetting,
)
from app.models.payroll_models import (
    EmployeeSalaryContract, EmployeeSalaryOverride, EmployeeSalaryRevision,
    PayrollAdjustment, PayrollApproval, PayrollAuditLog, PayrollPayslip,
    PayrollPayslipLine, PayrollPeriod, PayrollRun, PayslipInput, PayslipWorkedDays,
    SalaryComponent, SalaryInputType, SalaryRule, SalaryRuleCategory,
    SalaryRuleCondition, SalaryRuleExecutionLog, SalaryRuleInput,
    SalaryRuleParameter, SalaryRuleStructure, SalaryStructure, SalaryStructureLine,
    StatutoryConfiguration, StatutorySlab,
)
from app.schemas.payroll_schemas import (
    AdjustmentIn, BrandingSettingsIn, ComponentIn, EmployeeRuleInputIn,
    EmployeeSalaryIn, FormulaValidateIn, PeriodIn, RuleCategoryIn, RuleImportIn,
    RuleIn, RuleParameterIn, RulePreviewIn, RuleTestIn, RulesSettingsIn,
    RunActionIn, RunCreateIn, SalaryInputTypeIn, SalaryRevisionIn, StatutoryIn,
    StructureIn, StructureRuleAssignIn, StructureRuleSequenceIn,
)
from app.services.payroll_seed import DEFAULT_SALARY_RULES_SETTINGS
from app.services.pdf_export import (
    generate_payslip_pdf, generate_report_csv, generate_report_pdf, generate_report_xls,
)
from app.services.rbac import (
    can_access_record, get_current_user, get_json_setting, has_permission,
    push_notification, require_permission, set_json_setting,
)
from app.services.salary_rule_engine import (
    FormulaValidationError, SafeFormulaEvaluator, calculate_employee_payroll,
    compute_period_attendance_summary, mask_sensitive, resolve_rule_order, to_dec,
)
from app.services.salary_rule_service import (
    preview_or_test_rule, resolve_or_create_component_for_rule,
    resolve_rule_category_fields, serialize_rule_full, sync_rule_structures,
)
from app.services.salary_rule_validation_service import (
    validate_formula_or_script, validate_rule_dependencies_and_cycles,
)
from app.services.salary_rule_variables_service import (
    build_rule_editor_context_state, get_available_payroll_variables,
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
    db.query(SalaryRuleStructure).filter(SalaryRuleStructure.structure_id == copy.id).delete()
    for ln in db.query(SalaryStructureLine).filter(SalaryStructureLine.structure_id == src.id).all():
        db.add(SalaryStructureLine(
            structure_id=copy.id, component_id=ln.component_id, rule_id=ln.rule_id,
            sequence=ln.sequence, calculation_basis=ln.calculation_basis, percentage=ln.percentage,
            fixed_amount=ln.fixed_amount, condition_summary=ln.condition_summary, effective_date=ln.effective_date,
        ))
        if ln.rule_id:
            db.add(SalaryRuleStructure(rule_id=ln.rule_id, structure_id=copy.id, sequence=ln.sequence or 10))
    db.commit()
    return _serialize_structure(db, copy)


@router.get("/structures/{struct_id}/rules")
def list_structure_rules(struct_id: int, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "view")
    if current_user.get("role_key") == "manager":
        raise HTTPException(403, "Managers cannot inspect salary structure rules")
    st = db.query(SalaryStructure).filter(SalaryStructure.id == struct_id).first()
    if not st:
        raise HTTPException(404, "Structure not found")
    links = db.query(SalaryRuleStructure).filter(SalaryRuleStructure.structure_id == struct_id).order_by(SalaryRuleStructure.sequence.asc()).all()
    link_ids = [lk.rule_id for lk in links]
    line_ids = [ln.rule_id for ln in db.query(SalaryStructureLine).filter(SalaryStructureLine.structure_id == struct_id).all() if ln.rule_id]
    all_ids = list(dict.fromkeys(link_ids + line_ids))
    if not all_ids:
        return []
    rules = db.query(SalaryRule).filter(SalaryRule.id.in_(all_ids)).order_by(SalaryRule.sequence.asc(), SalaryRule.id.asc()).all()
    return [serialize_rule_full(db, r, _serialize) for r in rules]


@router.post("/structures/{struct_id}/rules")
def assign_rule_to_structure(
    struct_id: int,
    req: StructureRuleAssignIn,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_permission(db, current_user, "payroll", "configure")
    st = db.query(SalaryStructure).filter(SalaryStructure.id == struct_id).first()
    if not st:
        raise HTTPException(404, "Structure not found")
    if not req.rule_id:
        raise HTTPException(400, "rule_id is required")
    r = db.query(SalaryRule).filter(SalaryRule.id == req.rule_id).first()
    if not r:
        raise HTTPException(404, "Rule not found")
    seq = req.sequence if req.sequence is not None else (r.sequence or 10)
    existing = db.query(SalaryRuleStructure).filter(SalaryRuleStructure.rule_id == r.id, SalaryRuleStructure.structure_id == struct_id).first()
    if not existing:
        db.add(SalaryRuleStructure(rule_id=r.id, structure_id=struct_id, sequence=seq))
    else:
        existing.sequence = seq
    has_line = db.query(SalaryStructureLine).filter(SalaryStructureLine.structure_id == struct_id, SalaryStructureLine.rule_id == r.id).first()
    if not has_line:
        db.add(SalaryStructureLine(
            structure_id=struct_id, component_id=r.component_id or resolve_or_create_component_for_rule(db, st.company_id, r),
            rule_id=r.id, sequence=seq, calculation_basis=r.amount_select or r.calc_method,
            percentage=r.amount_percentage or r.percentage or 0, fixed_amount=r.amount_fix or r.fixed_amount or 0,
            condition_summary=r.condition_select or "Active", effective_date=r.effective_from or "2026-04-01",
        ))
    db.commit()
    return list_structure_rules(struct_id, current_user, db)


@router.delete("/structures/{struct_id}/rules/{rule_id}")
def remove_rule_from_structure(
    struct_id: int,
    rule_id: int,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_permission(db, current_user, "payroll", "configure")
    db.query(SalaryRuleStructure).filter(SalaryRuleStructure.structure_id == struct_id, SalaryRuleStructure.rule_id == rule_id).delete()
    db.query(SalaryStructureLine).filter(SalaryStructureLine.structure_id == struct_id, SalaryStructureLine.rule_id == rule_id).delete()
    db.commit()
    return {"removed": rule_id}


@router.put("/structures/{struct_id}/rules/sequence")
def reorder_structure_rules(
    struct_id: int,
    req: StructureRuleSequenceIn,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_permission(db, current_user, "payroll", "configure")
    for item in req.items:
        db.query(SalaryRule).filter(SalaryRule.id == item.rule_id).update({"sequence": item.sequence})
        db.query(SalaryRuleStructure).filter(SalaryRuleStructure.structure_id == struct_id, SalaryRuleStructure.rule_id == item.rule_id).update({"sequence": item.sequence})
        db.query(SalaryStructureLine).filter(SalaryStructureLine.structure_id == struct_id, SalaryStructureLine.rule_id == item.rule_id).update({"sequence": item.sequence})
    db.commit()
    return list_structure_rules(struct_id, current_user, db)


# =====================================================================
# 4. ODOO SALARY RULE ENGINE, CATEGORIES, PARAMETERS, INPUTS & SETTINGS
# =====================================================================
def _require_hr_rules_settings(current_user: dict):
    if current_user.get("role_key") != "hr_admin":
        raise HTTPException(
            403,
            "Salary Rules Configuration Settings are restricted exclusively to HR users.",
        )


def _get_rules_settings(db: Session) -> Dict[str, Any]:
    stored = get_json_setting(db, "salary_rules_settings", DEFAULT_SALARY_RULES_SETTINGS)
    return {**DEFAULT_SALARY_RULES_SETTINGS, **(stored if isinstance(stored, dict) else {})}


def _sync_company_branding_to_master(db: Session, company_id: int, data: Dict[str, Any], sync_name: bool = True) -> None:
    """Mirror payslip logo, signature, and optional company name into ResCompany statutory_config_json."""
    comp = db.query(ResCompany).filter(ResCompany.id == company_id).first()
    if not comp:
        return
    try:
        curr_stat = json.loads(comp.statutory_config_json or "{}")
    except Exception:
        curr_stat = {}
    det = dict(curr_stat.get("company_details") or {})
    det["logo_data_url"] = (data.get("company_logo_data_url") or "").strip()
    det["signature_data_url"] = (data.get("signature_data_url") or "").strip()
    if (data.get("hr_email") or "").strip():
        det["email"] = (data.get("hr_email") or "").strip()
    if (data.get("company_website") or "").strip():
        det["website"] = (data.get("company_website") or "").strip()
    curr_stat["company_details"] = det
    comp.statutory_config_json = json.dumps(curr_stat)
    display_name = (data.get("company_display_name") or "").strip()
    if sync_name and display_name:
        comp.name = display_name
    db.commit()


def _resolve_branding_payload(db: Session, company_id: int = 1) -> Dict[str, Any]:
    """Build consolidated branding + signature settings with fallback to ResCompany."""
    settings = _get_rules_settings(db)
    comp = db.query(ResCompany).filter(ResCompany.id == company_id).first()
    det: Dict[str, Any] = {}
    if comp:
        try:
            det = json.loads(getattr(comp, "statutory_config_json", "{}") or "{}").get("company_details", {})
        except Exception:
            det = {}
    addr_auto = ", ".join(
        [p for p in [det.get("street", ""), det.get("city", ""), det.get("state", ""), det.get("zip", "")] if p]
    ) or (getattr(comp, "country_name", "India") if comp else "India")
    return {
        "company_id": company_id,
        "company_display_name": (settings.get("company_display_name") or "").strip() or (comp.name if comp else "Nexus Tech India Pvt Ltd"),
        "company_logo_data_url": (settings.get("company_logo_data_url") or "").strip() or det.get("logo_data_url", ""),
        "company_address": (settings.get("company_address") or "").strip() or addr_auto,
        "hr_email": (settings.get("hr_email") or "").strip() or det.get("email", "") or "hr@nexushrms.com",
        "company_website": (settings.get("company_website") or "").strip() or det.get("website", "") or "www.nexushrms.com",
        "default_payment_mode": (settings.get("default_payment_mode") or "").strip() or "Bank Transfer",
        "signatory_title": (settings.get("signatory_title") or "").strip() or "Authorized Signatory",
        "signatory_subtitle": (settings.get("signatory_subtitle") or "").strip() or "HR Department",
        "signature_data_url": (settings.get("signature_data_url") or "").strip() or det.get("signature_data_url", ""),
        "slip_notes": settings.get("slip_notes") or DEFAULT_SALARY_RULES_SETTINGS["slip_notes"],
        "show_zero_lines_on_pdf": bool(settings.get("show_zero_lines_on_pdf", True)),
        "sync_company_master": bool(settings.get("sync_company_master", True)),
    }


@router.get("/rules-settings")
def get_salary_rules_settings(current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    _require_hr_rules_settings(current_user)
    return _get_rules_settings(db)


@router.put("/rules-settings")
def update_salary_rules_settings(req: RulesSettingsIn, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    _require_hr_rules_settings(current_user)
    before = _get_rules_settings(db)
    data = req.model_dump()
    set_json_setting(db, "salary_rules_settings", data)
    if req.sync_company_master:
        _sync_company_branding_to_master(db, 1, data, sync_name=bool((req.company_display_name or "").strip()))
    _payroll_audit(db, current_user, 1, "salary_rules_settings", "config", "UPDATE", before=before, after={**data, "company_logo_data_url": "<omitted>" if data.get("company_logo_data_url") else "", "signature_data_url": "<omitted>" if data.get("signature_data_url") else ""})
    return data


@router.get("/branding-settings")
def get_branding_settings(company_id: int = 1, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user.get("role_key") not in ("hr_admin", "system_admin"):
        raise HTTPException(403, "Company branding & signature settings require HR or System Admin authorization.")
    return _resolve_branding_payload(db, company_id)


@router.put("/branding-settings")
def update_branding_settings(req: BrandingSettingsIn, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user.get("role_key") not in ("hr_admin", "system_admin"):
        raise HTTPException(403, "Company branding & signature settings require HR or System Admin authorization.")
    before = _get_rules_settings(db)
    payload = req.model_dump()
    merged = {
        **before,
        "company_display_name": payload.get("company_display_name", ""),
        "company_logo_data_url": payload.get("company_logo_data_url", ""),
        "company_address": payload.get("company_address", ""),
        "hr_email": payload.get("hr_email", "hr@nexushrms.com"),
        "company_website": payload.get("company_website", "www.nexushrms.com"),
        "default_payment_mode": payload.get("default_payment_mode", "Bank Transfer"),
        "signatory_title": payload.get("signatory_title", "Authorized Signatory"),
        "signatory_subtitle": payload.get("signatory_subtitle", "HR Department"),
        "signature_data_url": payload.get("signature_data_url", ""),
        "slip_notes": payload.get("slip_notes") or DEFAULT_SALARY_RULES_SETTINGS["slip_notes"],
        "show_zero_lines_on_pdf": bool(payload.get("show_zero_lines_on_pdf", True)),
        "sync_company_master": bool(payload.get("sync_company_master", True)),
    }
    set_json_setting(db, "salary_rules_settings", merged)
    _sync_company_branding_to_master(
        db,
        req.company_id or 1,
        merged,
        sync_name=bool(req.sync_company_master and (req.company_display_name or "").strip()),
    )
    _payroll_audit(
        db,
        current_user,
        req.company_id or 1,
        "branding_settings",
        "company_branding",
        "UPDATE",
        before={"company_display_name": before.get("company_display_name", "")},
        after={"company_display_name": merged.get("company_display_name", ""), "has_logo": bool(merged.get("company_logo_data_url")), "has_signature": bool(merged.get("signature_data_url"))},
    )
    return _resolve_branding_payload(db, req.company_id or 1)


@router.get("/rule-categories")
def list_rule_categories(company_id: int = 1, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "view")
    if current_user.get("role_key") == "manager":
        raise HTTPException(403, "Managers cannot access salary rule categories")
    rows = db.query(SalaryRuleCategory).filter(SalaryRuleCategory.company_id == company_id).order_by(SalaryRuleCategory.sequence.asc(), SalaryRuleCategory.id.asc()).all()
    by_id = {r.id: r.name for r in rows}
    out = []
    for r in rows:
        d = _serialize(r)
        d["parent_name"] = by_id.get(r.parent_id, "")
        out.append(d)
    return out


@router.post("/rule-categories")
def create_rule_category(req: RuleCategoryIn, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "configure")
    code = req.code.upper().strip()
    if db.query(SalaryRuleCategory).filter(SalaryRuleCategory.company_id == req.company_id, SalaryRuleCategory.code == code).first():
        raise HTTPException(400, f"Category code '{code}' already exists")
    row = SalaryRuleCategory(
        company_id=req.company_id, name=req.name.strip(), code=code,
        parent_id=req.parent_id, country_code=req.country_code,
        category_type=req.category_type, sequence=req.sequence,
        description=req.description, is_active=req.is_active,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _serialize(row)


@router.put("/rule-categories/{cat_id}")
def update_rule_category(cat_id: int, req: RuleCategoryIn, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "configure")
    row = db.query(SalaryRuleCategory).filter(SalaryRuleCategory.id == cat_id).first()
    if not row:
        raise HTTPException(404, "Category not found")
    for f in ("name", "parent_id", "country_code", "category_type", "sequence", "description", "is_active"):
        setattr(row, f, getattr(req, f))
    row.code = req.code.upper().strip()
    db.commit()
    db.refresh(row)
    return _serialize(row)


@router.delete("/rule-categories/{cat_id}")
def delete_rule_category(cat_id: int, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "configure")
    row = db.query(SalaryRuleCategory).filter(SalaryRuleCategory.id == cat_id).first()
    if not row:
        raise HTTPException(404, "Category not found")
    if db.query(SalaryRule).filter(SalaryRule.category_id == cat_id).first():
        row.is_active = False
        db.commit()
        return {"archived": cat_id}
    db.delete(row)
    db.commit()
    return {"deleted": cat_id}


@router.get("/rule-parameters")
def list_rule_parameters(company_id: int = 1, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "view")
    rows = db.query(SalaryRuleParameter).filter(SalaryRuleParameter.company_id == company_id).order_by(SalaryRuleParameter.id.asc()).all()
    return [_serialize(r) for r in rows]


@router.post("/rule-parameters")
def create_rule_parameter(req: RuleParameterIn, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "configure")
    code = req.code.upper().strip()
    if db.query(SalaryRuleParameter).filter(SalaryRuleParameter.company_id == req.company_id, SalaryRuleParameter.code == code).first():
        raise HTTPException(400, f"Parameter '{code}' already exists")
    row = SalaryRuleParameter(
        company_id=req.company_id, code=code, name=req.name.strip(),
        param_value=to_dec(req.param_value), effective_from=req.effective_from, effective_to=req.effective_to,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _serialize(row)


@router.put("/rule-parameters/{param_id}")
def update_rule_parameter(param_id: int, req: RuleParameterIn, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "configure")
    row = db.query(SalaryRuleParameter).filter(SalaryRuleParameter.id == param_id).first()
    if not row:
        raise HTTPException(404, "Parameter not found")
    row.code = req.code.upper().strip()
    row.name = req.name.strip()
    row.param_value = to_dec(req.param_value)
    row.effective_from = req.effective_from
    row.effective_to = req.effective_to
    db.commit()
    db.refresh(row)
    return _serialize(row)


@router.delete("/rule-parameters/{param_id}")
def delete_rule_parameter(param_id: int, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "configure")
    row = db.query(SalaryRuleParameter).filter(SalaryRuleParameter.id == param_id).first()
    if not row:
        raise HTTPException(404, "Parameter not found")
    db.delete(row)
    db.commit()
    return {"deleted": param_id}


@router.get("/inputs")
def list_salary_inputs(company_id: int = 1, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "view")
    rows = db.query(SalaryInputType).filter(SalaryInputType.company_id == company_id).order_by(SalaryInputType.id.asc()).all()
    return [_serialize(r) for r in rows]


@router.post("/inputs")
def create_salary_input(req: SalaryInputTypeIn, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if not (has_permission(db, current_user, "payroll", "configure") or has_permission(db, current_user, "payroll", "create")):
        raise HTTPException(403, "Not authorized to configure salary input types")
    code = req.code.upper().strip()
    if db.query(SalaryInputType).filter(SalaryInputType.company_id == req.company_id, SalaryInputType.code == code).first():
        raise HTTPException(400, f"Input code '{code}' already exists")
    row = SalaryInputType(
        company_id=req.company_id, name=req.name.strip(), code=code,
        description=req.description, input_type=req.input_type, unit=req.unit,
        input_usage=req.input_usage, default_amount=to_dec(req.default_amount),
        suffix=req.suffix, is_recurring=req.is_recurring, is_active=req.is_active,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _serialize(row)


@router.put("/inputs/{input_id}")
def update_salary_input(input_id: int, req: SalaryInputTypeIn, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "configure")
    row = db.query(SalaryInputType).filter(SalaryInputType.id == input_id).first()
    if not row:
        raise HTTPException(404, "Input type not found")
    for f in ("name", "description", "input_type", "unit", "input_usage", "suffix", "is_recurring", "is_active"):
        setattr(row, f, getattr(req, f))
    row.code = req.code.upper().strip()
    row.default_amount = to_dec(req.default_amount)
    db.commit()
    db.refresh(row)
    return _serialize(row)


@router.delete("/inputs/{input_id}")
def delete_salary_input(input_id: int, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "configure")
    row = db.query(SalaryInputType).filter(SalaryInputType.id == input_id).first()
    if not row:
        raise HTTPException(404, "Input type not found")
    db.delete(row)
    db.commit()
    return {"deleted": input_id}


@router.get("/employee-inputs")
def list_employee_rule_inputs(
    employee_id: Optional[int] = None,
    company_id: int = 1,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_permission(db, current_user, "payroll", "view")
    q = db.query(SalaryRuleInput).filter(SalaryRuleInput.company_id == company_id)
    if employee_id is not None:
        q = q.filter(SalaryRuleInput.employee_id == employee_id)
    rows = q.order_by(SalaryRuleInput.id.desc()).all()
    emp_map = {e.id: e.name for e in db.query(HrEmployee).all()}
    out = []
    for r in rows:
        d = _serialize(r)
        d["employee_name"] = emp_map.get(r.employee_id, f"Employee #{r.employee_id}")
        out.append(d)
    return out


@router.post("/employee-inputs")
def create_employee_rule_input(req: EmployeeRuleInputIn, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if not (has_permission(db, current_user, "payroll", "create") or has_permission(db, current_user, "payroll", "configure")):
        raise HTTPException(403, "Not authorized to assign employee inputs")
    code = req.input_code.upper().strip()
    # Prevent duplicate active input for the same employee + code + period
    dup = db.query(SalaryRuleInput).filter(
        SalaryRuleInput.employee_id == req.employee_id,
        SalaryRuleInput.input_code == code,
        SalaryRuleInput.period_id == req.period_id,
        SalaryRuleInput.is_active == True,
    ).first()
    if dup:
        dup.amount = to_dec(req.amount)
        dup.description = req.description
        dup.is_recurring = req.is_recurring
        db.commit()
        db.refresh(dup)
        return _serialize(dup)
    it = db.query(SalaryInputType).filter(SalaryInputType.company_id == req.company_id, SalaryInputType.code == code).first()
    row = SalaryRuleInput(
        company_id=req.company_id, employee_id=req.employee_id, contract_id=req.contract_id,
        input_type_id=req.input_type_id or (it.id if it else None), input_code=code,
        amount=to_dec(req.amount), is_recurring=req.is_recurring, period_id=req.period_id,
        description=req.description, is_active=req.is_active,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _serialize(row)


@router.delete("/employee-inputs/{emp_input_id}")
def delete_employee_rule_input(emp_input_id: int, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if not (has_permission(db, current_user, "payroll", "create") or has_permission(db, current_user, "payroll", "configure")):
        raise HTTPException(403, "Not authorized")
    row = db.query(SalaryRuleInput).filter(SalaryRuleInput.id == emp_input_id).first()
    if not row:
        raise HTTPException(404, "Employee input not found")
    db.delete(row)
    db.commit()
    return {"deleted": emp_input_id}


def _apply_rule_payload(db: Session, r: SalaryRule, req: RuleIn, user_name: str) -> SalaryRule:
    cat_fields = resolve_rule_category_fields(db, req.company_id, req)
    comp_id = resolve_or_create_component_for_rule(db, req.company_id, req, resolved_category=cat_fields["category"])
    is_emplr = bool(req.is_employer_contribution or req.contributes_to_employer_cost or cat_fields["category"] == "employer_contribution")

    r.name = req.name.strip()
    r.code = req.code.upper().strip()
    r.description = req.description
    r.category = cat_fields["category"]
    r.category_id = cat_fields["category_id"]
    r.category_code = cat_fields["category_code"]
    r.component_id = comp_id
    r.parent_rule_id = req.parent_rule_id
    r.country_code = req.country_code
    r.sequence = req.sequence
    r.is_active = req.is_active
    r.appears_on_payslip = req.appears_on_payslip
    r.display_policy = req.display_policy
    r.contributes_to_employer_cost = is_emplr
    r.view_on_employer_cost_dashboard = req.view_on_employer_cost_dashboard or is_emplr
    r.view_on_payroll_reporting = req.view_on_payroll_reporting
    r.effective_from = req.effective_from
    r.effective_to = req.effective_to
    r.calc_method = req.calc_method
    r.base_component_code = req.base_component_code
    r.percentage = to_dec(req.percentage)
    r.fixed_amount = to_dec(req.fixed_amount)
    r.formula_expr = req.formula_expr
    r.statutory_type = req.statutory_type
    r.is_prorated = req.is_prorated
    r.rounding_mode = req.rounding_mode
    # Odoo Condition & Computation
    r.condition_select = req.condition_select
    r.condition_range = req.condition_range
    r.condition_range_min = to_dec(req.condition_range_min)
    r.condition_range_max = to_dec(req.condition_range_max)
    r.condition_other_input_code = req.condition_other_input_code.upper().strip() if req.condition_other_input_code else ""
    r.condition_python = req.condition_python
    r.input_usage = req.input_usage
    r.input_section = req.input_section
    r.input_unit = req.input_unit
    r.input_description = req.input_description
    r.input_default_value = to_dec(req.input_default_value)
    r.input_suffix = req.input_suffix
    r.depends_on_rule_id = req.depends_on_rule_id
    r.amount_select = req.amount_select
    r.quantity_expr = req.quantity_expr
    r.amount_fix = to_dec(req.amount_fix)
    r.amount_percentage_base = req.amount_percentage_base
    r.amount_percentage = to_dec(req.amount_percentage)
    r.amount_other_input_code = req.amount_other_input_code.upper().strip() if req.amount_other_input_code else ""
    r.amount_python_compute = req.amount_python_compute
    # Company Contribution & Display & Accounting
    r.partner_name = req.partner_name
    r.is_employer_contribution = is_emplr
    r.contribution_type = req.contribution_type
    r.contribution_description = req.contribution_description
    r.internal_description = req.internal_description
    r.calculation_explanation = req.calculation_explanation
    r.payslip_description = req.payslip_description
    r.internal_notes = req.internal_notes
    r.display_color = req.display_color
    r.is_title_only = req.is_title_only
    r.is_indented = req.is_indented
    r.space_above = req.space_above
    r.is_bold = req.is_bold
    r.is_underline = req.is_underline
    r.is_italic = req.is_italic
    r.debit_account = req.debit_account
    r.credit_account = req.credit_account
    r.analytic_account = req.analytic_account
    r.split_on_names = req.split_on_names
    r.exclude_from_net = req.exclude_from_net
    r.set_employee_on_account_line = req.set_employee_on_account_line
    r.updated_by = user_name
    if req.structure_id:
        r.structure_id = req.structure_id
    return r


@router.get("/rules")
def list_rules(
    company_id: int = 1,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
    structure_id: Optional[int] = None,
    category_id: Optional[int] = None,
    amount_select: Optional[str] = None,
    active_only: Optional[bool] = None,
    country_code: Optional[str] = None,
):
    require_permission(db, current_user, "payroll", "view")
    if current_user.get("role_key") == "manager":
        raise HTTPException(403, "Managers cannot access or edit salary rules")
    q = db.query(SalaryRule).filter(SalaryRule.company_id == company_id)
    if category_id is not None:
        q = q.filter(SalaryRule.category_id == category_id)
    if amount_select and amount_select != "ALL":
        q = q.filter(SalaryRule.amount_select == amount_select)
    if active_only is True:
        q = q.filter(SalaryRule.is_active == True)
    elif active_only is False:
        q = q.filter(SalaryRule.is_active == False)
    if country_code and country_code != "ALL":
        q = q.filter(SalaryRule.country_code == country_code)
    rows = q.order_by(SalaryRule.sequence.asc(), SalaryRule.id.asc()).all()
    if structure_id is not None:
        linked = {lk.rule_id for lk in db.query(SalaryRuleStructure).filter(SalaryRuleStructure.structure_id == structure_id).all()}
        rows = [r for r in rows if r.id in linked or getattr(r, "structure_id", None) == structure_id]
    return [serialize_rule_full(db, r, _serialize) for r in rows]


@router.post("/rules")
def create_rule(req: RuleIn, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "configure")
    code = req.code.upper().strip()
    if db.query(SalaryRule).filter(SalaryRule.company_id == req.company_id, SalaryRule.code == code).first():
        raise HTTPException(400, f"Rule code '{code}' already exists")

    user_name = current_user.get("name", "HR")
    r = SalaryRule(company_id=req.company_id, created_by=user_name)
    _apply_rule_payload(db, r, req, user_name)

    existing = db.query(SalaryRule).filter(SalaryRule.company_id == req.company_id, SalaryRule.is_active == True).all()
    try:
        seq_warnings = validate_rule_dependencies_and_cycles(existing + [r])
    except FormulaValidationError as exc:
        db.rollback()
        raise HTTPException(400, str(exc))

    db.add(r)
    db.flush()
    s_ids = list(req.structure_ids or ([] if not req.structure_id else [req.structure_id]))
    if s_ids:
        sync_rule_structures(db, r, s_ids)
    for c in (req.conditions or []):
        db.add(SalaryRuleCondition(rule_id=r.id, logic_op=c.logic_op, left_operand=c.left_operand, operator=c.operator, right_value=c.right_value))
    db.commit()
    db.refresh(r)
    res = serialize_rule_full(db, r, _serialize)
    res["validation_warnings"] = seq_warnings
    _payroll_audit(db, current_user, req.company_id, "salary_rule", r.id, "CREATE", after={"code": r.code, "amount_select": r.amount_select})
    return res


@router.get("/rules/variables")
def list_payroll_variables(
    company_id: int = 1,
    structure_id: Optional[int] = None,
    structure_ids: Optional[str] = None,
    sequence: Optional[int] = None,
    employee_id: Optional[int] = None,
    period_id: Optional[int] = None,
    exclude_rule_code: Optional[str] = None,
    search: Optional[str] = None,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_permission(db, current_user, "payroll", "view")
    if current_user.get("role_key") == "manager":
        raise HTTPException(403, "Managers cannot access or edit salary rules")
    parsed_ids: List[int] = []
    if structure_ids:
        for tok in str(structure_ids).split(","):
            tok = tok.strip()
            if tok.isdigit():
                parsed_ids.append(int(tok))
    return get_available_payroll_variables(
        db=db,
        company_id=company_id,
        structure_id=structure_id,
        structure_ids=parsed_ids or None,
        sequence=sequence,
        employee_id=employee_id,
        period_id=period_id,
        exclude_rule_code=exclude_rule_code,
        search=search,
    )


@router.post("/rules/validate")
def validate_formula(req: FormulaValidateIn, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "view")
    if current_user.get("role_key") == "manager":
        raise HTTPException(403, "Managers cannot validate or edit salary rules")
    known_codes = set()
    known_codes.update(c.code for c in db.query(SalaryComponent).filter(SalaryComponent.company_id == req.company_id).all())
    known_codes.update(r.code for r in db.query(SalaryRule).filter(SalaryRule.company_id == req.company_id).all())
    known_codes.update(p.code for p in db.query(SalaryRuleParameter).filter(SalaryRuleParameter.company_id == req.company_id).all())
    ctx_state = build_rule_editor_context_state(
        db=db,
        company_id=req.company_id,
        structure_id=req.structure_id,
        sequence=req.sequence,
        employee_id=req.employee_id,
        period_id=req.period_id,
        exclude_rule_code=req.rule_code,
    )
    bundle = ctx_state["bundle"]
    return validate_formula_or_script(
        formula_expr=req.formula_expr,
        rule_code=req.rule_code,
        amount_select=req.amount_select,
        condition_select=req.condition_select,
        condition_range=req.condition_range,
        condition_python=req.condition_python,
        amount_percentage_base=req.amount_percentage_base,
        quantity_expr=req.quantity_expr,
        known_codes=known_codes,
        live_ctx=ctx_state["eval_ctx"],
        prior_rule_codes=ctx_state["prior_rule_codes"],
        future_rule_sequences=ctx_state["future_rule_sequences"],
        current_sequence=req.sequence,
        evaluated_on={
            "employee_id": getattr(bundle["employee"], "id", None),
            "employee_name": getattr(bundle["employee"], "name", "Sample Employee"),
            "employee_code": getattr(bundle["employee"], "employee_code", ""),
            "period_code": getattr(bundle["period"], "period_code", "PREVIEW") if bundle.get("period") else "PREVIEW",
            "structure_name": getattr(bundle.get("primary_structure"), "name", "") if bundle.get("primary_structure") else "",
        },
    )


@router.post("/rules/preview")
def preview_rules(req: RulePreviewIn, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "view")
    components = {c.id: c for c in db.query(SalaryComponent).filter(SalaryComponent.company_id == req.company_id).all()}
    rules = db.query(SalaryRule).filter(SalaryRule.company_id == req.company_id, SalaryRule.is_active == True).all()
    if req.structure_id:
        struct_link_ids = {lk.rule_id for lk in db.query(SalaryRuleStructure).filter(SalaryRuleStructure.structure_id == req.structure_id).all()}
        struct_line_ids = {l.rule_id for l in db.query(SalaryStructureLine).filter(SalaryStructureLine.structure_id == req.structure_id).all() if l.rule_id}
        allowed = struct_link_ids | struct_line_ids
        if allowed:
            rules = [r for r in rules if r.id in allowed]

    conds: Dict[int, List[Any]] = {}
    for r in rules:
        conds[r.id] = db.query(SalaryRuleCondition).filter(SalaryRuleCondition.rule_id == r.id).all()

    stat_cfgs = db.query(StatutoryConfiguration).filter(StatutoryConfiguration.company_id == req.company_id, StatutoryConfiguration.is_active == True).all()
    slabs: Dict[int, List[Any]] = {sc.id: db.query(StatutorySlab).filter(StatutorySlab.statutory_config_id == sc.id).all() for sc in stat_cfgs}
    params = {p.code: to_dec(p.param_value) for p in db.query(SalaryRuleParameter).filter(SalaryRuleParameter.company_id == req.company_id).all()}
    rule_cats = db.query(SalaryRuleCategory).filter(SalaryRuleCategory.company_id == req.company_id, SalaryRuleCategory.is_active == True).all()

    sample_emp = SimpleNamespace(id=0, name="Sample Employee", department_name="Engineering", job_title="Engineer", employee_code="SAMPLE-01", country_code="IN", employee_type="Permanent", contract_start="2025-01-01")
    sample_contract = SimpleNamespace(
        monthly_gross_target=req.monthly_gross_target, annual_ctc=req.annual_ctc,
        daily_rate=req.monthly_gross_target / max(1.0, req.scheduled_days),
        hourly_rate=req.monthly_gross_target / max(1.0, req.scheduled_days * 8),
        overtime_hourly_rate=req.overtime_hourly_rate,
        pf_applicable=req.pf_applicable, esi_applicable=req.esi_applicable,
        pt_applicable=req.pt_applicable, tds_applicable=req.tds_applicable, lwf_applicable=False,
        state_name=req.state_name, tax_regime=req.tax_regime, proration_policy="working_days",
        structure_id=req.structure_id or 1,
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
            sample_emp, sample_contract, rules, conds, components, {}, stat_cfgs, slabs, params, att_sum, [], "2026-12-01",
            rule_categories=rule_cats,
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
        "categories": res.get("categories", {}),
        "lines": [
            {
                **l,
                "amount": float(l.get("amount", 0)),
                "quantity": float(l.get("quantity", 1)),
                "rate": float(l.get("rate", 100)),
                "total": float(l.get("total", l["prorated_amount"])),
                "full_amount": float(l["full_amount"]),
                "prorated_amount": float(l["prorated_amount"]),
            }
            for l in res["lines"]
        ],
    }


@router.post("/rules/test")
def test_single_rule_preview(req: RuleTestIn, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "view")
    if current_user.get("role_key") == "manager":
        raise HTTPException(403, "Managers cannot test salary rule internals")

    target_conds = []
    if req.rule is not None:
        comp_id = resolve_or_create_component_for_rule(db, req.company_id, req.rule)
        temp_rule = SalaryRule(id=req.rule_id or -999999, company_id=req.company_id)
        _apply_rule_payload(db, temp_rule, req.rule, current_user.get("name", "HR"))
        temp_rule.component_id = comp_id
        for c in (req.rule.conditions or []):
            target_conds.append(SalaryRuleCondition(rule_id=temp_rule.id, logic_op=c.logic_op, left_operand=c.left_operand, operator=c.operator, right_value=c.right_value))
        # Roll back any auto-created component on test-only dry run!
        target_snapshot = temp_rule
    elif req.rule_id:
        target_snapshot = db.query(SalaryRule).filter(SalaryRule.id == req.rule_id).first()
        if not target_snapshot:
            raise HTTPException(404, "Salary rule not found")
        target_conds = db.query(SalaryRuleCondition).filter(SalaryRuleCondition.rule_id == target_snapshot.id).all()
    else:
        raise HTTPException(400, "Provide either rule_id or rule definition to test")

    try:
        out = preview_or_test_rule(
            db=db,
            company_id=req.company_id,
            employee_id=req.employee_id,
            period_id=req.period_id,
            target_rule=target_snapshot,
            target_conditions=target_conds,
            extra_inputs=req.extra_inputs,
            structure_id=req.structure_id,
        )
    except FormulaValidationError as exc:
        db.rollback()
        raise HTTPException(400, str(exc))
    db.rollback()
    return out


@router.get("/rules/export")
def export_rules_json(company_id: int = 1, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "view")
    if current_user.get("role_key") == "manager":
        raise HTTPException(403, "Managers cannot export salary rules")
    rows = db.query(SalaryRule).filter(SalaryRule.company_id == company_id).order_by(SalaryRule.sequence.asc()).all()
    return [serialize_rule_full(db, r, _serialize) for r in rows]


@router.post("/rules/import")
def import_rules_json(req: RuleImportIn, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "configure")
    imported = 0
    user_name = current_user.get("name", "HR")
    for item in req.rules:
        code = item.code.upper().strip()
        existing = db.query(SalaryRule).filter(SalaryRule.company_id == req.company_id, SalaryRule.code == code).first()
        if existing:
            _apply_rule_payload(db, existing, item, user_name)
        else:
            existing = SalaryRule(company_id=req.company_id, created_by=user_name)
            _apply_rule_payload(db, existing, item, user_name)
            db.add(existing)
            db.flush()
        if item.structure_ids:
            sync_rule_structures(db, existing, item.structure_ids)
        imported += 1
    db.commit()
    return {"imported": imported}


@router.get("/rules/{rule_id}")
def get_rule(rule_id: int, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "view")
    if current_user.get("role_key") == "manager":
        raise HTTPException(403, "Managers cannot view salary rules")
    r = db.query(SalaryRule).filter(SalaryRule.id == rule_id).first()
    if not r:
        raise HTTPException(404, "Rule not found")
    return serialize_rule_full(db, r, _serialize)


@router.put("/rules/{rule_id}")
def update_rule(rule_id: int, req: RuleIn, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "configure")
    r = db.query(SalaryRule).filter(SalaryRule.id == rule_id).first()
    if not r:
        raise HTTPException(404, "Rule not found")
    before = serialize_rule_full(db, r, _serialize)
    _apply_rule_payload(db, r, req, current_user.get("name", "HR"))

    others = db.query(SalaryRule).filter(SalaryRule.company_id == r.company_id, SalaryRule.id != r.id, SalaryRule.is_active == True).all()
    seq_warnings: List[str] = []
    if r.is_active:
        try:
            seq_warnings = validate_rule_dependencies_and_cycles(others + [r])
        except FormulaValidationError as exc:
            db.rollback()
            raise HTTPException(400, str(exc))

    if req.structure_ids is not None:
        sync_rule_structures(db, r, req.structure_ids)
    if req.conditions is not None:
        db.query(SalaryRuleCondition).filter(SalaryRuleCondition.rule_id == r.id).delete()
        for c in req.conditions:
            db.add(SalaryRuleCondition(rule_id=r.id, logic_op=c.logic_op, left_operand=c.left_operand, operator=c.operator, right_value=c.right_value))
    db.commit()
    after = serialize_rule_full(db, r, _serialize)
    after["validation_warnings"] = seq_warnings
    _payroll_audit(db, current_user, r.company_id, "salary_rule", r.id, "UPDATE", before={"formula": before.get("formula_expr")}, after={"formula": after.get("formula_expr")})
    return after


@router.post("/rules/{rule_id}/duplicate")
def duplicate_rule(rule_id: int, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "configure")
    src = db.query(SalaryRule).filter(SalaryRule.id == rule_id).first()
    if not src:
        raise HTTPException(404, "Rule not found")
    cnt = db.query(SalaryRule).filter(SalaryRule.company_id == src.company_id).count() + 1
    copy = SalaryRule(company_id=src.company_id)
    for col in SalaryRule.__table__.columns:
        if col.name in ("id", "created_at", "updated_at"):
            continue
        setattr(copy, col.name, getattr(src, col.name))
    copy.name = f"{src.name} (Copy)"
    copy.code = f"{src.code}_COPY_{cnt}"
    copy.created_by = current_user.get("name", "HR")
    copy.updated_by = current_user.get("name", "HR")
    db.add(copy)
    db.flush()
    for lk in db.query(SalaryRuleStructure).filter(SalaryRuleStructure.rule_id == src.id).all():
        db.add(SalaryRuleStructure(rule_id=copy.id, structure_id=lk.structure_id, sequence=lk.sequence))
    for c in db.query(SalaryRuleCondition).filter(SalaryRuleCondition.rule_id == src.id).all():
        db.add(SalaryRuleCondition(rule_id=copy.id, logic_op=c.logic_op, left_operand=c.left_operand, operator=c.operator, right_value=c.right_value))
    db.commit()
    db.refresh(copy)
    return serialize_rule_full(db, copy, _serialize)


@router.post("/rules/{rule_id}/archive")
def archive_rule(rule_id: int, is_active: Optional[bool] = None, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "configure")
    r = db.query(SalaryRule).filter(SalaryRule.id == rule_id).first()
    if not r:
        raise HTTPException(404, "Rule not found")
    r.is_active = (not r.is_active) if is_active is None else is_active
    r.updated_by = current_user.get("name", "HR")
    db.commit()
    return serialize_rule_full(db, r, _serialize)


@router.delete("/rules/{rule_id}")
def delete_rule(rule_id: int, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "payroll", "configure")
    r = db.query(SalaryRule).filter(SalaryRule.id == rule_id).first()
    if not r:
        raise HTTPException(404, "Rule not found")
    db.query(SalaryRuleCondition).filter(SalaryRuleCondition.rule_id == rule_id).delete()
    db.query(SalaryRuleStructure).filter(SalaryRuleStructure.rule_id == rule_id).delete()
    db.query(SalaryStructureLine).filter(SalaryStructureLine.rule_id == rule_id).update({"rule_id": None})
    db.delete(r)
    db.commit()
    return {"deleted": rule_id}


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
    # Run numbers are unique across companies, so step past any another company has used.
    taken = db.query(PayrollRun.run_number).execution_options(all_companies=True)
    while taken.filter(PayrollRun.run_number == f"PAY/{per.period_code}/{count:03d}").first():
        count += 1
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
        db.query(PayslipWorkedDays).filter(PayslipWorkedDays.payslip_id == os.id).delete()
        db.query(PayslipInput).filter(PayslipInput.payslip_id == os.id).delete()
        db.query(SalaryRuleExecutionLog).filter(SalaryRuleExecutionLog.payslip_id == os.id).delete()
        db.delete(os)
    db.flush()

    people.schedule_loan_recovery(db, run.company_id, period)
    contracts = db.query(EmployeeSalaryContract).filter(
        EmployeeSalaryContract.company_id == run.company_id, EmployeeSalaryContract.status == "active"
    ).all()
    all_rules = db.query(SalaryRule).filter(SalaryRule.company_id == run.company_id, SalaryRule.is_active == True).all()
    components_by_id = {c.id: c for c in db.query(SalaryComponent).filter(SalaryComponent.company_id == run.company_id).all()}
    conds_by_rule = {r.id: db.query(SalaryRuleCondition).filter(SalaryRuleCondition.rule_id == r.id).all() for r in all_rules}
    stat_cfgs = db.query(StatutoryConfiguration).filter(StatutoryConfiguration.company_id == run.company_id, StatutoryConfiguration.is_active == True).all()
    slabs_by_cfg = {sc.id: db.query(StatutorySlab).filter(StatutorySlab.statutory_config_id == sc.id).all() for sc in stat_cfgs}
    params = {p.code: to_dec(p.param_value) for p in db.query(SalaryRuleParameter).filter(SalaryRuleParameter.company_id == run.company_id).all()}
    rule_cats = db.query(SalaryRuleCategory).filter(SalaryRuleCategory.company_id == run.company_id, SalaryRuleCategory.is_active == True).all()
    input_types = db.query(SalaryInputType).filter(SalaryInputType.company_id == run.company_id, SalaryInputType.is_active == True).all()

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

        # Filter rules strictly by assigned structure (`SalaryRuleStructure` | `SalaryStructureLine`)
        linked_ids = {lk.rule_id for lk in db.query(SalaryRuleStructure).filter(SalaryRuleStructure.structure_id == contract.structure_id).all()}
        line_rule_ids = {ln.rule_id for ln in db.query(SalaryStructureLine).filter(SalaryStructureLine.structure_id == contract.structure_id).all() if ln.rule_id}
        allowed_rule_ids = linked_ids | line_rule_ids
        rules = [r for r in all_rules if r.id in allowed_rule_ids] if allowed_rule_ids else all_rules
        overrides = {ov.component_id: to_dec(ov.override_amount) for ov in db.query(EmployeeSalaryOverride).filter(EmployeeSalaryOverride.contract_id == contract.id, EmployeeSalaryOverride.is_active == True).all()}
        adjs = db.query(PayrollAdjustment).filter(PayrollAdjustment.employee_id == emp.id, PayrollAdjustment.period_id == period.id, PayrollAdjustment.status == "approved").all()
        emp_inputs = db.query(SalaryRuleInput).filter(
            SalaryRuleInput.employee_id == emp.id,
            SalaryRuleInput.is_active == True,
        ).all()
        emp_inputs = [ei for ei in emp_inputs if ei.is_recurring or ei.period_id == period.id]

        att_sum = compute_period_attendance_summary(emp, period, attendances, leaves, holidays, unpaid_lt_names, work_entries)
        try:
            calc = calculate_employee_payroll(
                emp, contract, rules, conds_by_rule, components_by_id, overrides,
                stat_cfgs, slabs_by_cfg, params, att_sum, adjs, period.date_start,
                period=period, company=comp, rule_categories=rule_cats,
                input_types=input_types, rule_inputs=emp_inputs, work_entries=work_entries,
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
                payslip_id=ps.id,
                salary_rule_id=l.get("salary_rule_id"),
                component_id=l["component_id"],
                rule_code=l["rule_code"],
                rule_name=l.get("rule_name", l["component_name"]),
                component_code=l["component_code"],
                component_name=l["component_name"],
                category=l["category"],
                category_code=l.get("category_code", "ALLOWANCE"),
                sequence=l["sequence"],
                amount=l.get("amount", l["full_amount"]),
                quantity=l.get("quantity", Decimal("1")),
                rate=l.get("rate", Decimal("100")),
                total=l.get("total", l["prorated_amount"]),
                full_amount=l["full_amount"],
                prorated_amount=l["prorated_amount"],
                formula_trace=l["formula_trace"],
                description=l.get("description", ""),
                appears_on_payslip=l.get("appears_on_payslip", True),
                display_policy=l.get("display_policy", "always"),
                is_employer_contribution=l.get("is_employer_contribution", False),
                display_color=l.get("display_color", "#0F172A"),
                is_title_only=l.get("is_title_only", False),
                is_indented=l.get("is_indented", False),
                space_above=l.get("space_above", False),
                is_bold=l.get("is_bold", False),
                is_underline=l.get("is_underline", False),
                is_italic=l.get("is_italic", False),
                exclude_from_net=l.get("exclude_from_net", False),
            ))
        for wd in calc.get("worked_days", []):
            db.add(PayslipWorkedDays(payslip_id=ps.id, **wd))
        for ip in calc.get("inputs", []):
            db.add(PayslipInput(
                payslip_id=ps.id, input_type_id=ip.get("input_type_id"),
                code=ip["code"], name=ip.get("name", ip["code"]),
                amount=ip["amount"], source=ip.get("source", "adjustment"),
                description=ip.get("description", ""),
            ))
        for el in calc.get("execution_logs", []):
            db.add(SalaryRuleExecutionLog(
                company_id=run.company_id, payslip_id=ps.id, rule_id=el.get("rule_id"),
                rule_code=el["rule_code"], employee_id=emp.id,
                condition_passed=el["condition_passed"], amount=el["amount"],
                quantity=el["quantity"], rate=el["rate"], total=el["total"],
                expression_trace=el.get("expression_trace", ""), error_message=el.get("error_message", ""),
                execution_ms=el.get("execution_ms", 0), is_preview=False,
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
    snapshot_json = json.dumps(_build_live_branding_dict(db, run.company_id))
    for ps in db.query(PayrollPayslip).filter(PayrollPayslip.payroll_run_id == run.id).all():
        ps.status = "approved"
        if not (ps.branding_snapshot_json or "").strip():
            ps.branding_snapshot_json = snapshot_json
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
    snapshot_json = json.dumps(_build_live_branding_dict(db, run.company_id))
    for ps in db.query(PayrollPayslip).filter(PayrollPayslip.payroll_run_id == run.id).all():
        ps.status = "locked"
        if not (ps.branding_snapshot_json or "").strip():
            ps.branding_snapshot_json = snapshot_json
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
def _build_live_branding_dict(db: Session, company_id: int) -> Dict[str, Any]:
    comp = db.query(ResCompany).filter(ResCompany.id == company_id).first()
    settings = _get_rules_settings(db)
    det: Dict[str, Any] = {}
    if comp:
        try:
            det = json.loads(getattr(comp, "statutory_config_json", "{}") or "{}").get("company_details", {})
        except Exception:
            det = {}
    addr = (settings.get("company_address") or "").strip() or ", ".join(
        [p for p in [det.get("street", ""), det.get("city", ""), det.get("state", ""), det.get("zip", "")] if p]
    ) or (getattr(comp, "country_name", "India") if comp else "India")
    return {
        "company_name": (settings.get("company_display_name") or "").strip() or (comp.name if comp else "NexusHRMS"),
        "company_logo_data_url": (settings.get("company_logo_data_url") or "").strip() or det.get("logo_data_url", ""),
        "address": addr,
        "hr_email": (settings.get("hr_email") or "").strip() or det.get("email", "") or "hr@nexushrms.com",
        "website": (settings.get("company_website") or "").strip() or det.get("website", "") or "www.nexushrms.com",
        "payment_mode": (settings.get("default_payment_mode") or "").strip() or "Bank Transfer",
        "signatory_title": (settings.get("signatory_title") or "").strip() or "Authorized Signatory",
        "signatory_subtitle": (settings.get("signatory_subtitle") or "").strip() or "HR Department",
        "signature_data_url": (settings.get("signature_data_url") or "").strip() or det.get("signature_data_url", ""),
        "notes": settings.get("slip_notes") or [],
        "show_zero_lines_on_pdf": bool(settings.get("show_zero_lines_on_pdf", True)),
    }


def _resolve_payslip_branding(db: Session, ps: PayrollPayslip) -> Dict[str, Any]:
    """Use preserved historical branding snapshot on approved/locked/paid payslips when present."""
    if getattr(ps, "status", "draft") in ("approved", "locked", "paid") and getattr(ps, "branding_snapshot_json", ""):
        try:
            snap = json.loads(ps.branding_snapshot_json)
            if isinstance(snap, dict) and snap.get("company_name"):
                return snap
        except Exception:
            pass
    return _build_live_branding_dict(db, ps.company_id)


def _serialize_payslip(db: Session, ps: PayrollPayslip) -> Dict[str, Any]:
    d = _serialize(ps)
    per = db.query(PayrollPeriod).filter(PayrollPeriod.id == ps.period_id).first()
    d["period_code"] = per.period_code if per else ""
    d["period_name"] = per.name if per else ""
    d["period_start"] = per.date_start if per else ""
    d["period_end"] = per.date_end if per else ""
    d["pay_date"] = (per.deadline_date or per.date_end) if per else ""
    d["payslip_branding"] = _resolve_payslip_branding(db, ps)
    lines = db.query(PayrollPayslipLine).filter(PayrollPayslipLine.payslip_id == ps.id).order_by(PayrollPayslipLine.sequence.asc()).all()
    wds = db.query(PayslipWorkedDays).filter(PayslipWorkedDays.payslip_id == ps.id).all()
    ips = db.query(PayslipInput).filter(PayslipInput.payslip_id == ps.id).all()
    d["lines"] = [_serialize(l) for l in lines]
    d["worked_days"] = [_serialize(w) for w in wds]
    d["inputs"] = [_serialize(i) for i in ips]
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
def download_payslip_pdf(
    payslip_id: int,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
    inline: bool = False,
):
    require_permission(db, current_user, "payroll", "view")
    ps = db.query(PayrollPayslip).filter(PayrollPayslip.id == payslip_id).first()
    if not ps:
        raise HTTPException(404, "Payslip not found")
    if current_user.get("role_key") == "employee" and ps.employee_id != current_user.get("employee_id"):
        raise HTTPException(403, "Employees can only download their own payslips")
    lines = db.query(PayrollPayslipLine).filter(PayrollPayslipLine.payslip_id == ps.id).order_by(PayrollPayslipLine.sequence.asc()).all()
    comp = db.query(ResCompany).filter(ResCompany.id == ps.company_id).first()
    per = db.query(PayrollPeriod).filter(PayrollPeriod.id == ps.period_id).first()
    settings = _get_rules_settings(db)
    branding = _resolve_payslip_branding(db, ps)
    pdf_bytes = generate_payslip_pdf(ps, lines, comp, period=per, settings=settings, branding_override=branding)
    filename = ps.payslip_number.replace("/", "_") + ".pdf"
    disp = "inline" if inline else "attachment"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'{disp}; filename="{filename}"'},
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
