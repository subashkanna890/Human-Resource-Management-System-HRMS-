"""What a new company gets so that it can be used at once: a branch, a work schedule,
leave policies and a salary structure. HR can change or switch off any of it."""
from datetime import date
from decimal import Decimal

from sqlalchemy.orm import Session

from app.models import payroll_models as pm
from app.models.models import HrEmployee, HrLeaveType, ResCompany
from app.models.people_models import Branch, LeavePolicy, OnboardingTask, WorkSchedule

# (from, to, employee %, employer %) for nationals. Check against official notices before go-live.
GULF_RATES = {
    "SA": {"ceiling": 45000, "expat_employer": 2,
           "old": [("2020-01-01", "", 9.75, 11.75)],
           "new": [("2020-01-01", "2025-06-30", 9.75, 11.75), ("2025-07-01", "2026-06-30", 10.25, 12.25),
                   ("2026-07-01", "2027-06-30", 10.75, 12.75), ("2027-07-01", "2028-06-30", 11.25, 13.25),
                   ("2028-07-01", "", 11.75, 13.75)]},
    "AE": {"ceiling": 70000, "expat_employer": 0,
           "old": [("2020-01-01", "", 5, 12.5)], "new": [("2020-01-01", "", 11, 12.5)]},
    "OM": {"ceiling": 3000, "expat_employer": 0,
           "old": [("2020-01-01", "", 8, 11.5)], "new": [("2020-01-01", "", 8, 11.5)]},
}
ONBOARDING = [
    ("Collect ID and passport copies", "hr"), ("Sign the employment contract", "hr"),
    ("Set salary structure and bank details", "hr"), ("Assign manager, department and work schedule", "hr"),
    ("Issue laptop, ID card and email", "hr"), ("Complete your profile and emergency contact", "employee"),
    ("Upload your certificates", "employee"), ("Read the company policies", "employee"),
]


def apply_company_defaults(db: Session, company: ResCompany) -> None:
    """Safe to run again: each part is only added if the company has none of it."""
    gulf = company.country_code != "IN"
    if not db.query(Branch).filter(Branch.company_id == company.id).first():
        db.add(Branch(company_id=company.id, name="Head Office"))
    if not db.query(WorkSchedule).filter(WorkSchedule.company_id == company.id).first():
        db.add(WorkSchedule(company_id=company.id, name="Standard week", is_default=True,
                            work_days="7,1,2,3,4" if company.country_code in ("SA", "OM") else "1,2,3,4,5"))
    if not db.query(LeavePolicy).filter(LeavePolicy.company_id == company.id).first():
        for kind in db.query(HrLeaveType).filter(HrLeaveType.country_code == company.country_code).all():
            db.add(LeavePolicy(company_id=company.id, leave_type_name=kind.name, days=kind.max_leaves))
    if not db.query(pm.SalaryStructure).filter(pm.SalaryStructure.company_id == company.id).first():
        structure = _gulf_structure(db, company) if gulf else _india_structure(db, company)
        if structure:
            # Contracts that point at another company's structure would never calculate.
            own = {s.id for s in db.query(pm.SalaryStructure).filter(pm.SalaryStructure.company_id == company.id)}
            for contract in db.query(pm.EmployeeSalaryContract).filter(pm.EmployeeSalaryContract.company_id == company.id):
                if contract.structure_id not in own:
                    contract.structure_id = structure.id
    _open_period(db, company)
    db.commit()


def _open_period(db: Session, company: ResCompany) -> None:
    today = date.today()
    code = f"{today.year}-{today.month:02d}"
    if db.query(pm.PayrollPeriod).filter(pm.PayrollPeriod.company_id == company.id, pm.PayrollPeriod.period_code == code).first():
        return
    days = (date(today.year + today.month // 12, today.month % 12 + 1, 1) - date(today.year, today.month, 1)).days
    db.add(pm.PayrollPeriod(company_id=company.id, name=today.strftime("%B %Y"), period_code=code, year=today.year,
                            month=today.month, date_start=f"{code}-01", date_end=f"{code}-{days}", calendar_days=days,
                            scheduled_working_days=Decimal("22"), proration_policy="working_days", status="open"))


def _copy(row, **changes):
    values = {c.name: getattr(row, c.name) for c in row.__table__.columns if c.name not in ("id", "created_at", "updated_at")}
    return type(row)(**{**values, **changes})


def _india_structure(db: Session, company: ResCompany):
    """Copies the rules of the first Indian company that has them."""
    source = db.query(pm.SalaryStructure).filter(pm.SalaryStructure.country_code == "IN",
                                                 pm.SalaryStructure.company_id != company.id).order_by(pm.SalaryStructure.id).first()
    if not source:
        return None
    old = source.company_id

    def clone(model, **extra):
        mapping = {}
        for row in db.query(model).filter(model.company_id == old).all():
            new = _copy(row, company_id=company.id, **extra)
            db.add(new)
            db.flush()
            mapping[row.id] = new
        return mapping

    comps = clone(pm.SalaryComponent)
    cats = clone(pm.SalaryRuleCategory)
    for new in cats.values():
        new.parent_id = cats[new.parent_id].id if new.parent_id in cats else None
    clone(pm.SalaryInputType)
    clone(pm.SalaryRuleParameter)
    structure = _copy(source, company_id=company.id)
    db.add(structure)
    db.flush()
    rules = {}
    for line in db.query(pm.SalaryStructureLine).filter(pm.SalaryStructureLine.structure_id == source.id).all():
        rule = db.get(pm.SalaryRule, line.rule_id) if line.rule_id else None
        if rule and rule.id not in rules:
            rules[rule.id] = _copy(rule, company_id=company.id,
                                   component_id=comps[rule.component_id].id if rule.component_id in comps else None,
                                   category_id=cats[rule.category_id].id if rule.category_id in cats else None,
                                   structure_id=structure.id if rule.structure_id else None, parent_rule_id=None)
            db.add(rules[rule.id])
            db.flush()
            for cond in db.query(pm.SalaryRuleCondition).filter(pm.SalaryRuleCondition.rule_id == rule.id).all():
                db.add(_copy(cond, rule_id=rules[rule.id].id))
        if line.component_id in comps:
            db.add(_copy(line, structure_id=structure.id, component_id=comps[line.component_id].id,
                         rule_id=rules[rule.id].id if rule else None))
    for cfg in db.query(pm.StatutoryConfiguration).filter(pm.StatutoryConfiguration.company_id == old).all():
        new = _copy(cfg, company_id=company.id)
        db.add(new)
        db.flush()
        for slab in db.query(pm.StatutorySlab).filter(pm.StatutorySlab.statutory_config_id == cfg.id).all():
            db.add(_copy(slab, statutory_config_id=new.id))
    return structure


def _gulf_structure(db: Session, company: ResCompany):
    code = company.country_code
    rates = GULF_RATES.get(code)
    if not rates:
        return None
    structure = pm.SalaryStructure(company_id=company.id, name=f"Monthly Salary ({company.country_name})",
                                   code=f"{code}_STD", country_code=code, state_name="ALL", effective_from="2020-01-01")
    db.add(structure)
    db.flush()
    components = {}

    def rule(rule_code, name, category, seq, method, component=None, conditions=(), **values):
        comp_code = component or rule_code
        if comp_code not in components:
            components[comp_code] = pm.SalaryComponent(
                company_id=company.id, name=name.split(" (")[0], code=comp_code, category=category,
                component_type="statutory" if method == "statutory" else "fixed", calculation_method=method, sequence=seq)
            db.add(components[comp_code])
            db.flush()
        row = pm.SalaryRule(company_id=company.id, name=name, code=rule_code, category=category, country_code=code,
                            component_id=components[comp_code].id, sequence=seq, calc_method=method,
                            effective_from="2020-01-01", rounding_mode="nearest_rupee" if code != "OM" else "none", **values)
        db.add(row)
        db.flush()
        db.add(pm.SalaryStructureLine(structure_id=structure.id, component_id=row.component_id, rule_id=row.id,
                                      sequence=seq, calculation_basis=method, effective_date="2020-01-01"))
        for operand, value in conditions:
            db.add(pm.SalaryRuleCondition(rule_id=row.id, logic_op="AND", left_operand=operand, operator="eq", right_value=value))

    rule("BASIC", "Basic Salary", "earning", 10, "formula", formula_expr="GROSS_TARGET * 0.70")
    rule("HOUSING", "Housing and Other Allowances", "earning", 20, "balance")

    def contribution(rule_code, name, category, seq, st_type, pct, start, end, conditions):
        rule(rule_code, name, category, seq, "statutory", component=rule_code.split("_X")[0], conditions=conditions,
             statutory_type=st_type, is_prorated=False,
             is_employer_contribution=category == "employer_contribution")
        db.add(pm.StatutoryConfiguration(company_id=company.id, country_code=code, statutory_type=st_type, state_name="ALL",
                                         wage_basis="GROSS", percentage=Decimal(str(pct)), wage_ceiling=Decimal(str(rates["ceiling"])),
                                         enforce_ceiling=True, effective_from=start, effective_to=end, financial_year="ALL"))

    seen = set()
    for scheme, flag in (("old", "false"), ("new", "true")):
        for start, end, employee, employer in rates[scheme]:
            tag = scheme.upper()
            for rule_code, name, category, seq, st_type, pct in (
                    (f"SI_EMP_X{tag}", "Social Insurance (employee)", "employee_deduction", 110, f"SI_EMP_{tag}", employee),
                    (f"SI_ER_X{tag}", "Social Insurance (employer)", "employer_contribution", 210, f"SI_ER_{tag}", employer)):
                conditions = [("employee.is_national", "true"), ("employee.new_scheme", flag)]
                if st_type not in seen:
                    seen.add(st_type)
                    contribution(rule_code, name, category, seq, st_type, pct, start, end, conditions)
                else:
                    db.add(pm.StatutoryConfiguration(company_id=company.id, country_code=code, statutory_type=st_type,
                                                     state_name="ALL", wage_basis="GROSS", percentage=Decimal(str(pct)),
                                                     wage_ceiling=Decimal(str(rates["ceiling"])), enforce_ceiling=True,
                                                     effective_from=start, effective_to=end, financial_year="ALL"))
    if rates["expat_employer"]:
        contribution("HAZARD", "Occupational Hazards (employer)", "employer_contribution", 220, "HAZARD",
                     rates["expat_employer"], "2020-01-01", "", [("employee.is_national", "false")])
    return structure


def set_up_employee(db: Session, emp: HrEmployee) -> None:
    """Salary contract from the wage entered at hiring, and the onboarding checklist."""
    gross = Decimal(str((emp.wage or 0) + (emp.allowances or 0)))
    structure = db.query(pm.SalaryStructure).filter(pm.SalaryStructure.company_id == emp.company_id,
                                                    pm.SalaryStructure.status == "active").order_by(pm.SalaryStructure.id).first()
    has = db.query(pm.EmployeeSalaryContract).filter(pm.EmployeeSalaryContract.employee_id == emp.id).first()
    if structure and gross > 0 and not has:
        indian = structure.country_code == "IN"
        db.add(pm.EmployeeSalaryContract(
            company_id=emp.company_id, employee_id=emp.id, structure_id=structure.id, monthly_gross_target=gross,
            annual_ctc=gross * 12, pf_applicable=indian, pt_applicable=indian, tds_applicable=indian,
            esi_applicable=indian and gross <= 21000, state_name=structure.state_name, effective_from=emp.contract_start or "2020-01-01"))
    if not db.query(OnboardingTask).filter(OnboardingTask.employee_id == emp.id).first():
        for title, owner in ONBOARDING:
            db.add(OnboardingTask(company_id=emp.company_id, employee_id=emp.id, title=title, owner=owner))
    db.commit()
