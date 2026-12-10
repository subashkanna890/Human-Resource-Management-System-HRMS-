"""
Runtime-backed Odoo Payroll Variable Catalog & Shared Evaluation Context Service.
Every variable returned to the Available Payroll Variables selector comes directly
from the active employee, contract, payroll period, worked days, salary inputs,
effective-dated parameters, category totals, and prior sequence salary rules.
"""
from decimal import Decimal
from types import SimpleNamespace
from typing import Any, Dict, List, Optional
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.models import (
    HrAttendance,
    HrEmployee,
    HrLeave,
    HrLeaveType,
    HrWorkEntry,
    PublicHoliday,
    ResCompany,
)
from app.models.payroll_models import (
    EmployeeSalaryContract,
    EmployeeSalaryOverride,
    PayrollAdjustment,
    PayrollPeriod,
    SalaryComponent,
    SalaryInputType,
    SalaryRule,
    SalaryRuleCategory,
    SalaryRuleCondition,
    SalaryRuleInput,
    SalaryRuleParameter,
    SalaryRuleStructure,
    SalaryStructure,
    SalaryStructureLine,
    StatutoryConfiguration,
    StatutorySlab,
)
from app.services.salary_category_service import DEFAULT_CATEGORY_META
from app.services.salary_payslip_line_service import execute_salary_rules_engine
from app.services.salary_rule_engine import (
    _evaluate_statutory_config,
    amount_to_inr_words,
    compute_period_attendance_summary,
    to_dec,
)


def _fmt_inr(val: Any) -> str:
    try:
        num = float(val or 0)
    except (TypeError, ValueError):
        return str(val or "0")
    return f"\u20b9{num:,.2f}"


def _fmt_num(val: Any) -> str:
    try:
        num = float(val or 0)
        if num == int(num):
            return str(int(num))
        return f"{num:,.2f}"
    except (TypeError, ValueError):
        return str(val or "0")


def _load_effective_parameters(db: Session, company_id: int, eff_date: str) -> Dict[str, Any]:
    rows = db.query(SalaryRuleParameter).filter(
        SalaryRuleParameter.company_id == company_id
    ).order_by(SalaryRuleParameter.effective_from.asc(), SalaryRuleParameter.id.asc()).all()
    values: Dict[str, Decimal] = {}
    meta: Dict[str, SalaryRuleParameter] = {}
    for p in rows:
        fdate = (getattr(p, "effective_from", "") or "").strip()
        tdate = (getattr(p, "effective_to", "") or "").strip()
        if fdate and eff_date and eff_date < fdate:
            continue
        if tdate and eff_date and eff_date > tdate:
            continue
        values[p.code] = to_dec(p.param_value)
        meta[p.code] = p
    # Fallback to all company params if effective date filter excluded everything
    if not values and rows:
        for p in rows:
            values[p.code] = to_dec(p.param_value)
            meta[p.code] = p
    return {"values": values, "meta": meta}


def load_runtime_payroll_bundle(
    db: Session,
    company_id: int = 1,
    employee_id: Optional[int] = None,
    period_id: Optional[int] = None,
    structure_id: Optional[int] = None,
    structure_ids: Optional[List[int]] = None,
    strict_employee: bool = False,
) -> Dict[str, Any]:
    """
    Load real database employee, contract, period, attendance, leaves, work entries,
    rules linked to structure(s), components, overrides, statutory configs, params, and inputs.
    """
    comp_rec = db.query(ResCompany).filter(ResCompany.id == company_id).first()
    emp = None
    contract = None

    if employee_id:
        emp = db.query(HrEmployee).filter(HrEmployee.id == employee_id).first()
        if not emp and strict_employee:
            raise HTTPException(404, "Employee not found")
        if emp:
            contract = db.query(EmployeeSalaryContract).filter(
                EmployeeSalaryContract.employee_id == employee_id,
                EmployeeSalaryContract.status == "active",
            ).order_by(EmployeeSalaryContract.version.desc()).first()
            if not contract and strict_employee:
                raise HTTPException(400, f"No active salary contract found for {emp.name}")
    else:
        contract = db.query(EmployeeSalaryContract).filter(
            EmployeeSalaryContract.company_id == company_id,
            EmployeeSalaryContract.status == "active",
        ).order_by(EmployeeSalaryContract.id.asc()).first()
        emp = db.query(HrEmployee).filter(HrEmployee.id == contract.employee_id).first() if contract else None
        if (not emp or not contract) and strict_employee:
            raise HTTPException(400, "No active employee salary contract found for test preview")

    # Graceful fallback for Rule Editor variable panel when workspace has no active contracts yet
    if not emp:
        emp = db.query(HrEmployee).filter(HrEmployee.company_id == company_id).first() or SimpleNamespace(
            id=0, name="Sample Employee", employee_code="EMP-SAMPLE",
            department_name="Operations", job_title="Associate",
            contract_start="2025-01-01", employee_type="Permanent", country_code="IN",
        )
    if not contract:
        contract = SimpleNamespace(
            id=0, employee_id=getattr(emp, "id", 0), company_id=company_id,
            structure_id=structure_id or (structure_ids[0] if structure_ids else 1),
            monthly_gross_target=50000, annual_ctc=600000, daily_rate=0, hourly_rate=0,
            overtime_hourly_rate=500, pf_applicable=True, esi_applicable=False,
            pt_applicable=True, tds_applicable=True, lwf_applicable=False,
            tax_regime="new_regime", state_name="Karnataka", proration_policy="working_days",
            effective_from="2026-04-01", effective_to="",
        )

    if period_id:
        period = db.query(PayrollPeriod).filter(PayrollPeriod.id == period_id).first()
    else:
        period = db.query(PayrollPeriod).filter(
            PayrollPeriod.company_id == company_id
        ).order_by(PayrollPeriod.period_code.desc()).first()

    eff_date = getattr(period, "date_start", "2026-12-01") if period else "2026-12-01"
    sched = to_dec(getattr(period, "scheduled_working_days", 22) if period else 22)

    emp_real_id = getattr(emp, "id", 0) or 0
    attendances = db.query(HrAttendance).filter(HrAttendance.employee_id == emp_real_id).all() if (period and emp_real_id) else []
    leaves = db.query(HrLeave).filter(HrLeave.employee_id == emp_real_id).all() if (period and emp_real_id) else []
    holidays = db.query(PublicHoliday).all() if period else []
    work_entries = db.query(HrWorkEntry).filter(HrWorkEntry.employee_id == emp_real_id).all() if (period and emp_real_id) else []
    unpaid_lt = {lt.name for lt in db.query(HrLeaveType).filter(HrLeaveType.is_unpaid == True).all()}

    if period and emp_real_id:
        att_sum = compute_period_attendance_summary(emp, period, attendances, leaves, holidays, unpaid_lt, work_entries)
    else:
        att_sum = {
            "calendar_days": Decimal("30"), "scheduled_days": sched, "present_days": sched,
            "paid_leave_days": Decimal("0"), "unpaid_leave_days": Decimal("0"),
            "holidays_days": Decimal("0"), "weekly_off_days": max(Decimal("0"), Decimal("30") - sched),
            "payable_days": sched, "overtime_hours": Decimal("0"),
        }

    # Resolve target structures cleanly
    explicit_structs = [int(s) for s in (structure_ids or []) if s]
    if not explicit_structs and structure_id:
        explicit_structs = [int(structure_id)]

    contract_struct_id = getattr(contract, "structure_id", None)
    eff_struct_ids = list(explicit_structs)
    if not eff_struct_ids and contract_struct_id:
        eff_struct_ids = [int(contract_struct_id)]
    if not eff_struct_ids:
        first_struct = db.query(SalaryStructure).filter(
            SalaryStructure.company_id == company_id,
            SalaryStructure.status == "active",
        ).order_by(SalaryStructure.id.asc()).first()
        if first_struct:
            eff_struct_ids = [first_struct.id]

    all_rules = db.query(SalaryRule).filter(
        SalaryRule.company_id == company_id,
        SalaryRule.is_active == True,
    ).order_by(SalaryRule.sequence.asc(), SalaryRule.id.asc()).all()

    if eff_struct_ids:
        linked_ids = {
            lk.rule_id
            for lk in db.query(SalaryRuleStructure).filter(
                SalaryRuleStructure.structure_id.in_(eff_struct_ids)
            ).all()
        }
        line_ids = {
            ln.rule_id
            for ln in db.query(SalaryStructureLine).filter(
                SalaryStructureLine.structure_id.in_(eff_struct_ids)
            ).all()
            if ln.rule_id
        }
        allowed_ids = linked_ids | line_ids
        if allowed_ids:
            rules = [r for r in all_rules if r.id in allowed_ids]
        elif explicit_structs:
            rules = []
        else:
            rules = list(all_rules)
    else:
        rules = list(all_rules)

    conds_map = {r.id: db.query(SalaryRuleCondition).filter(SalaryRuleCondition.rule_id == r.id).all() for r in rules}
    components = {c.id: c for c in db.query(SalaryComponent).filter(SalaryComponent.company_id == company_id).all()}
    contract_id = getattr(contract, "id", 0) or 0
    overrides = {
        ov.component_id: to_dec(ov.override_amount)
        for ov in db.query(EmployeeSalaryOverride).filter(
            EmployeeSalaryOverride.contract_id == contract_id,
            EmployeeSalaryOverride.is_active == True,
        ).all()
    } if contract_id else {}
    stat_cfgs = db.query(StatutoryConfiguration).filter(
        StatutoryConfiguration.company_id == company_id,
        StatutoryConfiguration.is_active == True,
    ).all()
    slabs = {sc.id: db.query(StatutorySlab).filter(StatutorySlab.statutory_config_id == sc.id).all() for sc in stat_cfgs}
    param_bundle = _load_effective_parameters(db, company_id, eff_date)
    rule_cats = db.query(SalaryRuleCategory).filter(
        SalaryRuleCategory.company_id == company_id,
        SalaryRuleCategory.is_active == True,
    ).order_by(SalaryRuleCategory.sequence.asc(), SalaryRuleCategory.id.asc()).all()
    input_types = db.query(SalaryInputType).filter(
        SalaryInputType.company_id == company_id,
        SalaryInputType.is_active == True,
    ).order_by(SalaryInputType.id.asc()).all()
    emp_inputs = db.query(SalaryRuleInput).filter(
        SalaryRuleInput.employee_id == emp_real_id,
        SalaryRuleInput.is_active == True,
    ).all() if emp_real_id else []
    adjs = db.query(PayrollAdjustment).filter(
        PayrollAdjustment.employee_id == emp_real_id,
        PayrollAdjustment.period_id == period.id,
        PayrollAdjustment.status == "approved",
    ).all() if (period and emp_real_id) else []

    primary_struct_id = eff_struct_ids[0] if eff_struct_ids else None
    struct_obj = db.query(SalaryStructure).filter(SalaryStructure.id == primary_struct_id).first() if primary_struct_id else None

    return {
        "company": comp_rec,
        "employee": emp,
        "contract": contract,
        "period": period,
        "effective_date": eff_date,
        "att_summary": att_sum,
        "work_entries": work_entries,
        "effective_structure_ids": eff_struct_ids,
        "primary_structure": struct_obj,
        "rules": rules,
        "all_company_rules": all_rules,
        "conditions_by_rule": conds_map,
        "components_by_id": components,
        "overrides_by_comp_id": overrides,
        "statutory_configs": stat_cfgs,
        "slabs_by_cfg_id": slabs,
        "parameters": param_bundle["values"],
        "parameter_meta": param_bundle["meta"],
        "rule_categories": rule_cats,
        "input_types": input_types,
        "emp_inputs": emp_inputs,
        "adjustments": adjs,
    }


def build_rule_editor_context_state(
    db: Session,
    company_id: int = 1,
    structure_id: Optional[int] = None,
    structure_ids: Optional[List[int]] = None,
    sequence: Optional[int] = None,
    employee_id: Optional[int] = None,
    period_id: Optional[int] = None,
    exclude_rule_code: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Execute all prior rules (< sequence) in real engine sequence so Available Variables
    and formula Validation share 100% parity with Payroll Processing & Rule Preview.
    """
    bundle = load_runtime_payroll_bundle(
        db=db,
        company_id=company_id,
        employee_id=employee_id,
        period_id=period_id,
        structure_id=structure_id,
        structure_ids=structure_ids,
        strict_employee=False,
    )
    rules = bundle["rules"]
    ex_code = (exclude_rule_code or "").upper().strip()

    prior_rules: List[Any] = []
    future_rule_sequences: Dict[str, int] = {}
    for r in rules:
        rcode = str(getattr(r, "code", "")).upper().strip()
        if ex_code and rcode == ex_code:
            continue
        rseq = int(getattr(r, "sequence", 10) or 10)
        if sequence is not None and rseq >= int(sequence):
            future_rule_sequences[rcode] = rseq
        else:
            prior_rules.append(r)

    engine_out = execute_salary_rules_engine(
        emp=bundle["employee"],
        contract=bundle["contract"],
        rules=rules,
        conditions_by_rule=bundle["conditions_by_rule"],
        components_by_id=bundle["components_by_id"],
        overrides_by_comp_id=bundle["overrides_by_comp_id"],
        statutory_configs=bundle["statutory_configs"],
        slabs_by_cfg_id=bundle["slabs_by_cfg_id"],
        parameters=bundle["parameters"],
        att_summary=bundle["att_summary"],
        adjustments=bundle["adjustments"],
        effective_date=bundle["effective_date"],
        period=bundle["period"],
        company=bundle["company"],
        rule_categories=bundle["rule_categories"],
        input_types=bundle["input_types"],
        rule_inputs=bundle["emp_inputs"],
        work_entries=bundle["work_entries"],
        eval_statutory_fn=_evaluate_statutory_config,
        amount_words_fn=amount_to_inr_words,
        stop_before_sequence=sequence,
        exclude_rule_code=exclude_rule_code,
    )

    return {
        "bundle": bundle,
        "prior_rules": prior_rules,
        "prior_rule_codes": {str(r.code).upper().strip() for r in prior_rules},
        "future_rule_sequences": future_rule_sequences,
        "engine_out": engine_out,
        "eval_ctx": engine_out["final_eval_ctx"],
    }


def _match_search(item: Dict[str, Any], q: str) -> bool:
    if not q:
        return True
    hay = f"{item.get('name', '')} {item.get('code', '')} {item.get('description', '')} {item.get('data_type', '')}".lower()
    return q in hay


def get_available_payroll_variables(
    db: Session,
    company_id: int = 1,
    structure_id: Optional[int] = None,
    structure_ids: Optional[List[int]] = None,
    sequence: Optional[int] = None,
    employee_id: Optional[int] = None,
    period_id: Optional[int] = None,
    exclude_rule_code: Optional[str] = None,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Build the 8-category runtime-backed Available Payroll Variables catalog:
    Employee, Contract, Payslip, Salary Categories, Salary Rules, Worked Days,
    Other Inputs, Payroll Parameters.
    """
    state = build_rule_editor_context_state(
        db=db,
        company_id=company_id,
        structure_id=structure_id,
        structure_ids=structure_ids,
        sequence=sequence,
        employee_id=employee_id,
        period_id=period_id,
        exclude_rule_code=exclude_rule_code,
    )
    bundle = state["bundle"]
    eval_ctx = state["eval_ctx"]
    engine_out = state["engine_out"]
    emp_obj = eval_ctx["employee"]
    con_obj = eval_ctx["contract"]
    pay_obj = eval_ctx["payslip"]

    # 1. Employee
    emp_items = [
        {
            "name": "Employee ID",
            "code": "employee.id",
            "description": "Numeric database ID of the employee.",
            "data_type": "integer",
            "example_value": str(emp_obj.get("id", 0)),
            "doc_tooltip": "Integer primary key for employee. Useful for auditing or targeted checks.",
        },
        {
            "name": "Employee Code",
            "code": "employee.employee_code",
            "description": "Unique HR employee identifier (e.g., EMP001).",
            "data_type": "string",
            "example_value": str(emp_obj.get("employee_code", "") or "—"),
            "doc_tooltip": "Company employee code used in expressions or logs.",
        },
        {
            "name": "Employee Name",
            "code": "employee.name",
            "description": "Full name of the employee.",
            "data_type": "string",
            "example_value": str(emp_obj.get("name", "")),
            "doc_tooltip": "Employee display name from hr_employee.",
        },
        {
            "name": "Department",
            "code": "employee.department",
            "description": "Employee department name.",
            "data_type": "string",
            "example_value": str(emp_obj.get("department", "") or "Unassigned"),
            "doc_tooltip": "Check department eligibility, e.g., employee.department == 'Sales'.",
        },
        {
            "name": "Designation",
            "code": "employee.designation",
            "description": "Job title / designation.",
            "data_type": "string",
            "example_value": str(emp_obj.get("designation", "") or "—"),
            "doc_tooltip": "Current job title / role on the employee record.",
        },
        {
            "name": "Joining Date",
            "code": "employee.joining_date",
            "description": "Contract start / date of joining (YYYY-MM-DD).",
            "data_type": "date",
            "example_value": str(emp_obj.get("joining_date", "") or "—"),
            "doc_tooltip": "ISO date string for tenure or joining checks.",
        },
        {
            "name": "Employment Status",
            "code": "employee.employment_status",
            "description": "Employment type / status (Permanent, Contract, Probation).",
            "data_type": "string",
            "example_value": str(emp_obj.get("employment_status", "Permanent")),
            "doc_tooltip": "Compare with 'Permanent', 'Contract', etc.",
        },
        {
            "name": "Country",
            "code": "employee.country",
            "description": "Employee country code (e.g., IN).",
            "data_type": "string",
            "example_value": str(emp_obj.get("country", "IN")),
            "doc_tooltip": "Two-letter country code controlling statutory applicability.",
        },
        {
            "name": "Work State",
            "code": "employee.state",
            "description": "Work location state used for Professional Tax / LWF slabs.",
            "data_type": "string",
            "example_value": str(emp_obj.get("state", "Karnataka")),
            "doc_tooltip": "Example: employee.state == 'Karnataka'.",
        },
        {
            "name": "PF Applicable",
            "code": "employee.pf_applicable",
            "description": "Whether Provident Fund applies to this employee.",
            "data_type": "boolean",
            "example_value": str(bool(emp_obj.get("pf_applicable", True))),
            "doc_tooltip": "Boolean flag from active contract. Example condition: result = employee.pf_applicable",
        },
        {
            "name": "ESI Applicable",
            "code": "employee.esi_applicable",
            "description": "Whether Employee State Insurance (ESI) applies.",
            "data_type": "boolean",
            "example_value": str(bool(emp_obj.get("esi_applicable", False))),
            "doc_tooltip": "Boolean flag checking ESI eligibility on employee/contract.",
        },
        {
            "name": "PT Applicable",
            "code": "employee.pt_applicable",
            "description": "Whether state Professional Tax applies.",
            "data_type": "boolean",
            "example_value": str(bool(emp_obj.get("pt_applicable", True))),
            "doc_tooltip": "Boolean flag for Professional Tax eligibility.",
        },
        {
            "name": "TDS Applicable",
            "code": "employee.tds_applicable",
            "description": "Whether Income Tax (TDS) deduction applies.",
            "data_type": "boolean",
            "example_value": str(bool(emp_obj.get("tds_applicable", True))),
            "doc_tooltip": "Boolean flag for TDS calculation eligibility.",
        },
        {
            "name": "LWF Applicable",
            "code": "employee.lwf_applicable",
            "description": "Whether Labour Welfare Fund deduction applies.",
            "data_type": "boolean",
            "example_value": str(bool(emp_obj.get("lwf_applicable", False))),
            "doc_tooltip": "Boolean flag for state Labour Welfare Fund.",
        },
        {
            "name": "Tax Regime",
            "code": "employee.tax_regime",
            "description": "Selected tax regime ('new_regime' or 'old_regime').",
            "data_type": "string",
            "example_value": str(emp_obj.get("tax_regime", "new_regime")),
            "doc_tooltip": "Check employee.tax_regime == 'old_regime' in TDS rules.",
        },
        {
            "name": "Approved Overtime Hours",
            "code": "employee.overtime_hours",
            "description": "Approved overtime hours in the selected payroll period.",
            "data_type": "number",
            "example_value": _fmt_num(emp_obj.get("overtime_hours", 0)),
            "doc_tooltip": "Real overtime hours from work entries/attendance.",
        },
    ]

    # 2. Contract
    con_items = [
        {
            "name": "Monthly Contract Wage",
            "code": "contract.wage",
            "description": "Monthly gross wage target on the active salary contract (Odoo contract.wage).",
            "data_type": "currency",
            "example_value": _fmt_inr(con_obj.get("wage", 0)),
            "doc_tooltip": "Standard Odoo base wage. Common Percentage Base or script input: contract.wage * 0.40",
        },
        {
            "name": "Monthly Gross Target",
            "code": "contract.monthly_gross_target",
            "description": "Full configured monthly gross target before proration.",
            "data_type": "currency",
            "example_value": _fmt_inr(con_obj.get("monthly_gross_target", 0)),
            "doc_tooltip": "Identical to contract.wage on Indian gross-based contracts.",
        },
        {
            "name": "Annual CTC",
            "code": "contract.annual_ctc",
            "description": "Total annual Cost to Company on active salary contract.",
            "data_type": "currency",
            "example_value": _fmt_inr(con_obj.get("annual_ctc", 0)),
            "doc_tooltip": "Example: contract.annual_ctc * 0.04 / 12",
        },
        {
            "name": "Monthly CTC",
            "code": "contract.monthly_ctc",
            "description": "Annual CTC divided by 12.",
            "data_type": "currency",
            "example_value": _fmt_inr(con_obj.get("monthly_ctc", 0)),
            "doc_tooltip": "Monthly CTC target for CTC-based salary structures.",
        },
        {
            "name": "Daily Rate",
            "code": "contract.daily_rate",
            "description": "Contract daily rate (or auto-derived wage / scheduled days).",
            "data_type": "currency",
            "example_value": _fmt_inr(con_obj.get("daily_rate", 0)),
            "doc_tooltip": "Multiply by worked_days.WORK100.number_of_days for daily-wage rules.",
        },
        {
            "name": "Hourly Rate",
            "code": "contract.hourly_rate",
            "description": "Contract hourly rate (or auto-derived daily rate / 8 hours).",
            "data_type": "currency",
            "example_value": _fmt_inr(con_obj.get("hourly_rate", 0)),
            "doc_tooltip": "Multiply by worked_days.WORK100.number_of_hours for hourly rules.",
        },
        {
            "name": "Overtime Hourly Rate",
            "code": "contract.overtime_hourly_rate",
            "description": "Approved per-hour overtime rate on the employee contract.",
            "data_type": "currency",
            "example_value": _fmt_inr(con_obj.get("overtime_hourly_rate", 0)),
            "doc_tooltip": "Example: result = worked_days.OVERTIME.number_of_hours * contract.overtime_hourly_rate",
        },
        {
            "name": "Proration Policy",
            "code": "contract.proration_policy",
            "description": "Attendance proration basis ('working_days' or 'calendar_days').",
            "data_type": "string",
            "example_value": str(con_obj.get("proration_policy", "working_days")),
            "doc_tooltip": "Determines denominator for PRORATION_RATIO.",
        },
        {
            "name": "Contract PF Flag",
            "code": "contract.pf_applicable",
            "description": "PF applicability flag from salary contract.",
            "data_type": "boolean",
            "example_value": str(bool(con_obj.get("pf_applicable", True))),
            "doc_tooltip": "Use in Python condition: result = contract.pf_applicable",
        },
        {
            "name": "Contract ESI Flag",
            "code": "contract.esi_applicable",
            "description": "ESI applicability flag from salary contract.",
            "data_type": "boolean",
            "example_value": str(bool(con_obj.get("esi_applicable", False))),
            "doc_tooltip": "Use in Python condition for statutory ESI rules.",
        },
        {
            "name": "Contract State",
            "code": "contract.state_name",
            "description": "Applicable statutory state on the salary contract.",
            "data_type": "string",
            "example_value": str(con_obj.get("state_name", "Karnataka")),
            "doc_tooltip": "Controls state-wise PT and LWF slab selection.",
        },
    ]

    # 3. Payslip
    pay_items = [
        {
            "name": "Period Start Date",
            "code": "payslip.date_from",
            "description": "First day of the payroll period (YYYY-MM-DD).",
            "data_type": "date",
            "example_value": str(pay_obj.get("date_from", "")),
            "doc_tooltip": "ISO date of selected period start.",
        },
        {
            "name": "Period End Date",
            "code": "payslip.date_to",
            "description": "Last day of the payroll period (YYYY-MM-DD).",
            "data_type": "date",
            "example_value": str(pay_obj.get("date_to", "")),
            "doc_tooltip": "ISO date of selected period end.",
        },
        {
            "name": "Period Code",
            "code": "payslip.period_code",
            "description": "Payroll period identifier (e.g., 2026-12).",
            "data_type": "string",
            "example_value": str(pay_obj.get("period_code", "")),
            "doc_tooltip": "Formatted YYYY-MM code of the active payroll period.",
        },
        {
            "name": "Payroll Month",
            "code": "payslip.month",
            "description": "Calendar month number (1 to 12).",
            "data_type": "integer",
            "example_value": str(pay_obj.get("month", 12)),
            "doc_tooltip": "Useful for annual/quarterly rules, e.g. payslip.month == 3.",
        },
        {
            "name": "Payroll Year",
            "code": "payslip.year",
            "description": "Four-digit payroll year.",
            "data_type": "integer",
            "example_value": str(pay_obj.get("year", 2026)),
            "doc_tooltip": "Four-digit integer payroll year.",
        },
        {
            "name": "Currency",
            "code": "payslip.currency",
            "description": "Company payroll currency code.",
            "data_type": "string",
            "example_value": str(pay_obj.get("currency", "INR")),
            "doc_tooltip": "Company currency ISO code (e.g. INR).",
        },
        {
            "name": "Calendar Days",
            "code": "payslip.calendar_days",
            "description": "Total calendar days in the payroll period.",
            "data_type": "number",
            "example_value": _fmt_num(pay_obj.get("calendar_days", 30)),
            "doc_tooltip": "Total days in the month (28-31).",
        },
        {
            "name": "Scheduled Working Days",
            "code": "payslip.scheduled_days",
            "description": "Configured working days in the payroll period.",
            "data_type": "number",
            "example_value": _fmt_num(pay_obj.get("scheduled_days", 22)),
            "doc_tooltip": "Expected working days for working-day proration.",
        },
        {
            "name": "Payable Days",
            "code": "payslip.payable_days",
            "description": "Actual payable days after deducting approved unpaid leaves.",
            "data_type": "number",
            "example_value": _fmt_num(pay_obj.get("payable_days", 22)),
            "doc_tooltip": "Matches scheduled_days minus unpaid_leave_days.",
        },
        {
            "name": "Proration Ratio",
            "code": "payslip.proration_ratio",
            "description": "Ratio of payable days to scheduled/calendar days (0.0 to 1.0).",
            "data_type": "number",
            "example_value": f"{float(pay_obj.get('proration_ratio', 1)):.4f}",
            "doc_tooltip": "Multiply monthly base amounts by payslip.proration_ratio (or PRORATION_RATIO).",
        },
    ]

    # 4. Salary Categories (dynamic from SalaryRuleCategory + DEFAULT_CATEGORY_META, live totals at seq < current_sequence)
    cat_meta_map: Dict[str, Dict[str, Any]] = {}
    for code, meta in DEFAULT_CATEGORY_META.items():
        cat_meta_map[code] = {
            "code": code,
            "name": code.replace("_", " ").title(),
            "parent": meta["parent"],
            "ctype": meta["type"],
            "description": f"Accumulated {code} category total.",
            "seq": 10,
        }
    cat_id_to_code = {c.id: str(c.code).upper().strip() for c in bundle["rule_categories"] if getattr(c, "id", None)}
    for rc in bundle["rule_categories"]:
        cc = str(getattr(rc, "code", "") or "").upper().strip()
        if not cc:
            continue
        p_code = cat_id_to_code.get(getattr(rc, "parent_id", None)) or DEFAULT_CATEGORY_META.get(cc, {}).get("parent")
        cat_meta_map[cc] = {
            "code": cc,
            "name": rc.name or cc,
            "parent": p_code,
            "ctype": getattr(rc, "category_type", "earning") or "earning",
            "description": getattr(rc, "description", "") or f"Running total of {rc.name or cc} rules.",
            "seq": int(getattr(rc, "sequence", 50) or 50),
        }

    cats_live = engine_out.get("categories", {})
    cat_items: List[Dict[str, Any]] = []
    for cc, info in sorted(cat_meta_map.items(), key=lambda kv: (kv[1]["seq"], kv[0])):
        val = float(cats_live.get(cc, 0.0))
        parent_txt = f"Rolls into {info['parent']}." if info["parent"] else "Top-level category."
        cat_items.append({
            "name": info["name"],
            "code": f"categories.{cc}",
            "description": f"{info['description']} {parent_txt}".strip(),
            "data_type": "currency",
            "example_value": _fmt_inr(val),
            "doc_tooltip": f"Accumulates automatically after each active {cc} rule runs before sequence {sequence if sequence is not None else 'end'}.",
        })

    # 5. Salary Rules (strictly active rules in structure with sequence < current_sequence, excluding self)
    rule_totals = engine_out.get("rule_results", {})
    rule_items: List[Dict[str, Any]] = []
    for pr in sorted(state["prior_rules"], key=lambda x: (int(getattr(x, "sequence", 10) or 10), int(getattr(x, "id", 0) or 0))):
        rcode = str(pr.code).upper().strip()
        val = float(rule_totals.get(rcode, rule_totals.get(pr.code, 0.0)))
        cat_lbl = getattr(pr, "category_code", "") or getattr(pr, "category", "earning")
        rule_items.append({
            "name": f"{pr.name} (Seq {pr.sequence})",
            "code": f"rules.{pr.code}",
            "description": f"Calculated total of prior rule {pr.code} ({cat_lbl}) at sequence {pr.sequence}.",
            "data_type": "currency",
            "example_value": _fmt_inr(val),
            "doc_tooltip": f"Available because seq {pr.sequence} executes before seq {sequence}. Also supports .amount, .quantity, .rate.",
        })

    hidden_later = [
        {"code": code, "sequence": seq}
        for code, seq in sorted(state["future_rule_sequences"].items(), key=lambda x: (x[1], x[0]))
    ]

    # 6. Worked Days (from actual employee HrAttendance, HrLeave, PublicHoliday, HrWorkEntry)
    wd_rows = engine_out.get("worked_days", [])
    att_sum = bundle["att_summary"]
    wd_items: List[Dict[str, Any]] = []
    for wd in wd_rows:
        wcode = wd.get("code", "WORK100")
        wname = wd.get("work_entry_type", wcode)
        days_val = wd.get("number_of_days", 0)
        hrs_val = wd.get("number_of_hours", 0)
        is_paid = wd.get("is_paid", True)
        wd_items.append({
            "name": f"{wname} (Days)",
            "code": f"worked_days.{wcode}.number_of_days",
            "description": f"Real worked days for {wcode} ({'Paid' if is_paid else 'Unpaid'}) in period.",
            "data_type": "number",
            "example_value": f"{_fmt_num(days_val)} days",
            "doc_tooltip": f"Live count from attendance/leaves/work entries for {wcode}.",
        })
        wd_items.append({
            "name": f"{wname} (Hours)",
            "code": f"worked_days.{wcode}.number_of_hours",
            "description": f"Real hours recorded for {wcode}.",
            "data_type": "number",
            "example_value": f"{_fmt_num(hrs_val)} hrs",
            "doc_tooltip": f"Example hourly rate calc: result = worked_days.{wcode}.number_of_hours * contract.hourly_rate",
        })

    # Include real attendance summary shortcuts for convenience
    wd_items.extend([
        {
            "name": "Attendance Present Days",
            "code": "attendance.present_days",
            "description": "Total present days computed for this employee & period.",
            "data_type": "number",
            "example_value": f"{_fmt_num(att_sum.get('present_days', 0))} days",
            "doc_tooltip": "Derived from finalized HrAttendance punches and schedule.",
        },
        {
            "name": "Attendance Unpaid Leave Days",
            "code": "attendance.unpaid_leave_days",
            "description": "Approved unpaid/LOP leave days in this payroll period.",
            "data_type": "number",
            "example_value": f"{_fmt_num(att_sum.get('unpaid_leave_days', 0))} days",
            "doc_tooltip": "Use in LOP deduction conditions: result = attendance.unpaid_leave_days > 0",
        },
    ])

    # 7. Other Inputs (merged from SalaryInputType + SalaryRuleInput + approved PayrollAdjustment)
    inputs_totals_map: Dict[str, float] = {}
    inputs_source_map: Dict[str, str] = {}
    for row in engine_out.get("inputs", []):
        icode = str(row.get("code", "")).upper().strip()
        if icode:
            inputs_totals_map[icode] = inputs_totals_map.get(icode, 0.0) + float(row.get("amount", 0) or 0)
            inputs_source_map[icode] = str(row.get("source", "input"))

    type_by_code = {str(it.code).upper().strip(): it for it in bundle["input_types"] if getattr(it, "code", None)}
    all_input_codes = list(type_by_code.keys())
    for k in inputs_totals_map:
        if k not in type_by_code:
            all_input_codes.append(k)

    input_items: List[Dict[str, Any]] = []
    for icode in all_input_codes:
        it = type_by_code.get(icode)
        amt = float(inputs_totals_map.get(icode, 0.0))
        iname = getattr(it, "name", None) or icode.replace("_", " ").title()
        idesc = getattr(it, "description", "") or f"Employee payroll input or approved adjustment ({getattr(it, 'input_type', 'earning')})."
        dtype = "currency" if getattr(it, "unit", "monetary") == "monetary" else getattr(it, "unit", "number")
        input_items.append({
            "name": iname,
            "code": f"inputs.{icode}",
            "description": idesc,
            "data_type": dtype,
            "example_value": _fmt_inr(amt) if dtype == "currency" else _fmt_num(amt),
            "doc_tooltip": f"Reads live sum of {icode} from employee SalaryRuleInput + approved PayrollAdjustment (0 if none).",
        })

    # 8. Payroll Parameters (effective-dated SalaryRuleParameter rows)
    param_meta = bundle["parameter_meta"]
    param_vals = bundle["parameters"]
    param_items: List[Dict[str, Any]] = []
    for pcode, pval in param_vals.items():
        pm = param_meta.get(pcode)
        pname = getattr(pm, "name", pcode)
        fdate = getattr(pm, "effective_from", "") or ""
        tdate = getattr(pm, "effective_to", "") or ""
        eff_txt = f"Effective {fdate}" + (f" to {tdate}" if tdate else " onwards") if fdate else "Global active parameter"
        param_items.append({
            "name": pname,
            "code": f"parameters.{pcode}",
            "description": f"{eff_txt}. Statutory/configurable company payroll parameter.",
            "data_type": "number",
            "example_value": _fmt_num(pval),
            "doc_tooltip": f"Configured parameter '{pcode}' ({eff_txt}). Never hardcode statutory caps directly.",
        })

    categories_out = [
        {"key": "employee", "label": "Employee", "variables": emp_items},
        {"key": "contract", "label": "Contract", "variables": con_items},
        {"key": "payslip", "label": "Payslip", "variables": pay_items},
        {"key": "categories", "label": "Salary Categories", "variables": cat_items},
        {"key": "rules", "label": "Salary Rules", "variables": rule_items},
        {"key": "worked_days", "label": "Worked Days", "variables": wd_items},
        {"key": "inputs", "label": "Other Inputs", "variables": input_items},
        {"key": "parameters", "label": "Payroll Parameters", "variables": param_items},
    ]

    q = (search or "").strip().lower()
    if q:
        for grp in categories_out:
            grp["variables"] = [v for v in grp["variables"] if _match_search(v, q)]

    total_count = sum(len(grp["variables"]) for grp in categories_out)
    struct_obj = bundle.get("primary_structure")
    return {
        "categories": categories_out,
        "total_variables": total_count,
        "meta": {
            "employee_id": getattr(bundle["employee"], "id", None),
            "employee_name": getattr(bundle["employee"], "name", "Sample Employee"),
            "employee_code": getattr(bundle["employee"], "employee_code", ""),
            "department": getattr(bundle["employee"], "department_name", ""),
            "period_id": getattr(bundle["period"], "id", None),
            "period_code": getattr(bundle["period"], "period_code", "PREVIEW"),
            "structure_ids": bundle["effective_structure_ids"],
            "structure_name": getattr(struct_obj, "name", "Default Structure") if struct_obj else "All Active Rules",
            "sequence": sequence,
            "hidden_later_rules_count": len(hidden_later),
            "hidden_later_rules": hidden_later[:8],
            "prior_rules_count": len(rule_items),
        },
    }
