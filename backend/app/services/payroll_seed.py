"""
Idempotent initial seed for Indian Salary Components, Structures, Rules,
Statutory Configurations & Slabs, Employee Salary Contracts, and Payroll Periods.
"""
import json
from decimal import Decimal
from sqlalchemy import inspect, text
from sqlalchemy.orm import Session
from app.models.models import HrEmployee, ResCompany, SystemSetting
from app.models.payroll_models import (
    SalaryComponent, SalaryStructure, SalaryStructureLine, SalaryRule,
    SalaryRuleCategory, SalaryRuleStructure, SalaryInputType,
    SalaryRuleCondition, SalaryRuleParameter, StatutoryConfiguration, StatutorySlab,
    EmployeeSalaryContract, PayrollPeriod,
)


def seed_payroll_engine(db: Session):
    if db.query(SalaryComponent).count() > 0:
        return

    comp_defs = [
        # Earnings
        ("Basic Salary", "BASIC", "earning", "fixed", "pct_gross", "taxable", True, True, 10, "Core basic pay (eligible PF wage)"),
        ("House Rent Allowance", "HRA", "earning", "fixed", "pct_component", "partially_exempt", False, True, 20, "HRA calculated as % of Basic"),
        ("Dearness Allowance", "DA", "earning", "fixed", "pct_basic", "taxable", True, True, 25, "Cost of living allowance"),
        ("Conveyance Allowance", "CONVEYANCE", "earning", "fixed", "fixed", "taxable", False, True, 30, "Fixed monthly commute allowance"),
        ("Medical Allowance", "MEDICAL", "earning", "reimbursement", "fixed", "taxable", False, True, 35, "Monthly medical allowance"),
        ("Special Allowance", "SPECIAL", "earning", "fixed", "balance", "taxable", False, True, 40, "Balancing remainder of monthly gross target"),
        ("Overtime", "OT", "earning", "variable", "hourly", "taxable", False, True, 50, "Approved overtime hours × configured OT rate"),
        ("Bonus", "BONUS", "earning", "variable", "fixed", "taxable", False, False, 55, "Performance / festival bonus"),
        ("Incentive", "INCENTIVE", "earning", "variable", "fixed", "taxable", False, True, 60, "Sales or performance incentive"),
        ("Commission", "COMMISSION", "earning", "variable", "fixed", "taxable", False, True, 65, "Commission earnings"),
        ("Arrears", "ARREARS", "earning", "variable", "fixed", "taxable", True, True, 70, "Backdated salary revision arrears"),
        # Employee Deductions
        ("Employee PF", "PF_EMP", "employee_deduction", "statutory", "statutory", "exempt", False, False, 110, "Employee Provident Fund (12% capped at ceiling)"),
        ("Employee ESI", "ESI_EMP", "employee_deduction", "statutory", "statutory", "exempt", False, False, 120, "Employee State Insurance (0.75% if gross <= ceiling)"),
        ("Professional Tax", "PT", "employee_deduction", "statutory", "statutory", "exempt", False, False, 130, "State-specific Professional Tax slab deduction"),
        ("TDS (Income Tax)", "TDS", "employee_deduction", "statutory", "statutory", "taxable", False, False, 140, "Monthly Income Tax deduction based on FY regime"),
        ("Labour Welfare Fund (Emp)", "LWF_EMP", "employee_deduction", "statutory", "statutory", "exempt", False, False, 145, "Employee LWF contribution"),
        ("Loan Recovery", "LOAN_REC", "employee_deduction", "variable", "fixed", "taxable", False, False, 150, "Monthly loan EMI recovery"),
        ("Salary Advance Recovery", "ADV_REC", "employee_deduction", "variable", "fixed", "taxable", False, False, 160, "Salary advance recovery"),
        # Employer Contributions
        ("Employer PF", "PF_EMPLR", "employer_contribution", "employer_contribution", "statutory", "exempt", False, False, 210, "Employer Provident Fund contribution"),
        ("Employer ESI", "ESI_EMPLR", "employer_contribution", "employer_contribution", "statutory", "exempt", False, False, 220, "Employer ESI contribution (3.25%)"),
        ("Gratuity Provision", "GRATUITY", "employer_contribution", "employer_contribution", "statutory", "exempt", False, False, 230, "Monthly gratuity accrual (4.81% of Basic)"),
    ]

    comp_map = {}
    for name, code, cat, ctype, cm, tax, pf_w, esi_w, seq, desc in comp_defs:
        c = SalaryComponent(
            company_id=1, name=name, code=code, category=cat, component_type=ctype,
            calculation_method=cm, taxability=tax, is_pf_wage=pf_w, is_esi_wage=esi_w,
            is_active=True, sequence=seq, description=desc, created_by="System", updated_by="System",
        )
        db.add(c)
        db.flush()
        comp_map[code] = c

    # Parameters
    db.add_all([
        SalaryRuleParameter(company_id=1, code="PF_CEILING", name="EPF Statutory Wage Ceiling", param_value=Decimal("15000")),
        SalaryRuleParameter(company_id=1, code="ESI_CEILING", name="ESI Gross Eligibility Ceiling", param_value=Decimal("21000")),
        SalaryRuleParameter(company_id=1, code="DEFAULT_OT_RATE", name="Default Overtime Hourly Rate", param_value=Decimal("500")),
    ])

    # Default Indian Standard Monthly Structure
    std_struct = SalaryStructure(
        company_id=1,
        name="Monthly Standard Salary Structure (India)",
        code="IN_STD_MONTHLY",
        country_code="IN",
        state_name="Karnataka",
        pay_frequency="monthly",
        structure_basis="gross",
        effective_from="2026-04-01",
        description="Standard Indian payroll: 40% Basic, 50% of Basic HRA, ₹2,000 Conveyance, Balance Special Allowance + Statutory PF/ESI/PT/TDS.",
        status="active",
        created_by="System",
        updated_by="System",
    )
    db.add(std_struct)
    db.flush()

    # Dynamic Salary Rules
    rule_defs = [
        ("Basic Salary Rule", "BASIC", "earning", "BASIC", 10, "pct_gross", "", Decimal("40"), Decimal("0"), "", "", True),
        ("HRA Rule", "HRA", "earning", "HRA", 20, "pct_component", "BASIC", Decimal("50"), Decimal("0"), "", "", True),
        ("Conveyance Allowance Rule", "CONVEYANCE", "earning", "CONVEYANCE", 30, "fixed", "", Decimal("0"), Decimal("2000"), "", "", True),
        ("Special Allowance (Balance)", "SPECIAL", "earning", "SPECIAL", 40, "balance", "", Decimal("0"), Decimal("0"), "GROSS_TARGET - (BASIC + HRA + CONVEYANCE)", "", True),
        ("Overtime Earnings", "OT", "earning", "OT", 50, "hourly", "", Decimal("0"), Decimal("500"), "", "", False),
        ("Employee PF Deduction", "PF_EMP", "employee_deduction", "PF_EMP", 110, "statutory", "BASIC", Decimal("12"), Decimal("0"), "", "PF_EMP", False),
        ("Employee ESI Deduction", "ESI_EMP", "employee_deduction", "ESI_EMP", 120, "statutory", "GROSS", Decimal("0.75"), Decimal("0"), "", "ESI_EMP", False),
        ("Professional Tax (Slab)", "PT", "employee_deduction", "PT", 130, "statutory", "GROSS", Decimal("0"), Decimal("0"), "", "PT", False),
        ("Income Tax (TDS)", "TDS", "employee_deduction", "TDS", 140, "statutory", "GROSS", Decimal("0"), Decimal("0"), "", "TDS", False),
        ("Employer PF Contribution", "PF_EMPLR", "employer_contribution", "PF_EMPLR", 210, "statutory", "BASIC", Decimal("12"), Decimal("0"), "", "PF_EMPLR", False),
        ("Employer ESI Contribution", "ESI_EMPLR", "employer_contribution", "ESI_EMPLR", 220, "statutory", "GROSS", Decimal("3.25"), Decimal("0"), "", "ESI_EMPLR", False),
        ("Gratuity Provision", "GRATUITY", "employer_contribution", "GRATUITY", 230, "statutory", "BASIC", Decimal("4.81"), Decimal("0"), "", "GRATUITY", False),
    ]

    rule_map = {}
    for rname, rcode, cat, comp_code, seq, cm, base_code, pct, fix, fexpr, stype, prorated in rule_defs:
        r = SalaryRule(
            company_id=1, name=rname, code=rcode, description=rname, category=cat,
            component_id=comp_map[comp_code].id, sequence=seq, is_active=True,
            effective_from="2026-04-01", calc_method=cm, base_component_code=base_code,
            percentage=pct, fixed_amount=fix, formula_expr=fexpr, statutory_type=stype,
            is_prorated=prorated, rounding_mode="nearest_rupee", created_by="System", updated_by="System",
        )
        db.add(r)
        db.flush()
        rule_map[rcode] = r

        db.add(SalaryStructureLine(
            structure_id=std_struct.id, component_id=comp_map[comp_code].id, rule_id=r.id,
            sequence=seq, calculation_basis=cm, percentage=pct, fixed_amount=fix,
            condition_summary="Active" if stype == "" else f"If {stype} applicable",
            effective_date="2026-04-01",
        ))

    # Structured Conditions on OT, PF, ESI, PT, TDS
    db.add(SalaryRuleCondition(rule_id=rule_map["OT"].id, logic_op="AND", left_operand="attendance.overtime_hours", operator="gt", right_value="0"))
    db.add(SalaryRuleCondition(rule_id=rule_map["PF_EMP"].id, logic_op="AND", left_operand="employee.pf_applicable", operator="eq", right_value="true"))
    db.add(SalaryRuleCondition(rule_id=rule_map["ESI_EMP"].id, logic_op="AND", left_operand="employee.esi_applicable", operator="eq", right_value="true"))
    db.add(SalaryRuleCondition(rule_id=rule_map["PT"].id, logic_op="AND", left_operand="employee.pt_applicable", operator="eq", right_value="true"))
    db.add(SalaryRuleCondition(rule_id=rule_map["TDS"].id, logic_op="AND", left_operand="employee.tds_applicable", operator="eq", right_value="true"))

    # Effective-Dated Indian Statutory Configurations & Slabs
    pf_emp_cfg = StatutoryConfiguration(
        company_id=1, country_code="IN", statutory_type="PF_EMP", state_name="ALL",
        wage_basis="BASIC", percentage=Decimal("12"), wage_ceiling=Decimal("15000"),
        enforce_ceiling=True, financial_year="2026-27", effective_from="2026-04-01", effective_to="2027-03-31", is_active=True,
    )
    pf_emplr_cfg = StatutoryConfiguration(
        company_id=1, country_code="IN", statutory_type="PF_EMPLR", state_name="ALL",
        wage_basis="BASIC", percentage=Decimal("12"), wage_ceiling=Decimal("15000"),
        enforce_ceiling=True, financial_year="2026-27", effective_from="2026-04-01", effective_to="2027-03-31", is_active=True,
    )
    esi_emp_cfg = StatutoryConfiguration(
        company_id=1, country_code="IN", statutory_type="ESI_EMP", state_name="ALL",
        wage_basis="GROSS", percentage=Decimal("0.75"), wage_ceiling=Decimal("21000"),
        enforce_ceiling=True, financial_year="2026-27", effective_from="2026-04-01", effective_to="2027-03-31", is_active=True,
    )
    esi_emplr_cfg = StatutoryConfiguration(
        company_id=1, country_code="IN", statutory_type="ESI_EMPLR", state_name="ALL",
        wage_basis="GROSS", percentage=Decimal("3.25"), wage_ceiling=Decimal("21000"),
        enforce_ceiling=True, financial_year="2026-27", effective_from="2026-04-01", effective_to="2027-03-31", is_active=True,
    )
    pt_ka_cfg = StatutoryConfiguration(
        company_id=1, country_code="IN", statutory_type="PT", state_name="Karnataka",
        wage_basis="GROSS", percentage=Decimal("0"), wage_ceiling=Decimal("0"),
        enforce_ceiling=False, financial_year="2026-27", effective_from="2026-04-01", effective_to="2027-03-31", is_active=True,
    )
    pt_mh_cfg = StatutoryConfiguration(
        company_id=1, country_code="IN", statutory_type="PT", state_name="Maharashtra",
        wage_basis="GROSS", percentage=Decimal("0"), wage_ceiling=Decimal("0"),
        enforce_ceiling=False, financial_year="2026-27", effective_from="2026-04-01", effective_to="2027-03-31", is_active=True,
    )
    tds_new_cfg = StatutoryConfiguration(
        company_id=1, country_code="IN", statutory_type="TDS", state_name="ALL",
        wage_basis="GROSS", percentage=Decimal("0"), financial_year="2026-27", tax_regime="new_regime",
        effective_from="2026-04-01", effective_to="2027-03-31", is_active=True,
    )
    tds_old_cfg = StatutoryConfiguration(
        company_id=1, country_code="IN", statutory_type="TDS", state_name="ALL",
        wage_basis="GROSS", percentage=Decimal("0"), financial_year="2026-27", tax_regime="old_regime",
        effective_from="2026-04-01", effective_to="2027-03-31", is_active=True,
    )
    gratuity_cfg = StatutoryConfiguration(
        company_id=1, country_code="IN", statutory_type="GRATUITY", state_name="ALL",
        wage_basis="BASIC", percentage=Decimal("4.81"), financial_year="2026-27",
        effective_from="2026-04-01", effective_to="2027-03-31", is_active=True,
    )
    lwf_cfg = StatutoryConfiguration(
        company_id=1, country_code="IN", statutory_type="LWF", state_name="Karnataka",
        wage_basis="GROSS", percentage=Decimal("0"), min_amount=Decimal("20"),
        financial_year="2026-27", effective_from="2026-04-01", effective_to="2027-03-31", is_active=True,
    )
    db.add_all([pf_emp_cfg, pf_emplr_cfg, esi_emp_cfg, esi_emplr_cfg, pt_ka_cfg, pt_mh_cfg, tds_new_cfg, tds_old_cfg, gratuity_cfg, lwf_cfg])
    db.flush()

    db.add_all([
        # Karnataka PT Slabs
        StatutorySlab(statutory_config_id=pt_ka_cfg.id, min_wage=Decimal("0"), max_wage=Decimal("24999.99"), fixed_amount=Decimal("0"), notes="Exempt below ₹25,000"),
        StatutorySlab(statutory_config_id=pt_ka_cfg.id, min_wage=Decimal("25000"), max_wage=None, fixed_amount=Decimal("200"), notes="Karnataka PT ₹200/month"),
        # Maharashtra PT Slabs
        StatutorySlab(statutory_config_id=pt_mh_cfg.id, min_wage=Decimal("0"), max_wage=Decimal("7500"), fixed_amount=Decimal("0"), notes="Exempt"),
        StatutorySlab(statutory_config_id=pt_mh_cfg.id, min_wage=Decimal("7500.01"), max_wage=Decimal("10000"), fixed_amount=Decimal("175"), notes="MH Tier 1"),
        StatutorySlab(statutory_config_id=pt_mh_cfg.id, min_wage=Decimal("10000.01"), max_wage=None, fixed_amount=Decimal("200"), notes="MH Tier 2"),
        # New Tax Regime Annual Slabs (FY 2026-27)
        StatutorySlab(statutory_config_id=tds_new_cfg.id, min_wage=Decimal("0"), max_wage=Decimal("400000"), rate_pct=Decimal("0"), notes="0–4L Nil"),
        StatutorySlab(statutory_config_id=tds_new_cfg.id, min_wage=Decimal("400000"), max_wage=Decimal("800000"), rate_pct=Decimal("5"), notes="4L–8L @ 5%"),
        StatutorySlab(statutory_config_id=tds_new_cfg.id, min_wage=Decimal("800000"), max_wage=Decimal("1200000"), rate_pct=Decimal("10"), notes="8L–12L @ 10%"),
        StatutorySlab(statutory_config_id=tds_new_cfg.id, min_wage=Decimal("1200000"), max_wage=Decimal("1600000"), rate_pct=Decimal("15"), notes="12L–16L @ 15%"),
        StatutorySlab(statutory_config_id=tds_new_cfg.id, min_wage=Decimal("1600000"), max_wage=Decimal("2000000"), rate_pct=Decimal("20"), notes="16L–20L @ 20%"),
        StatutorySlab(statutory_config_id=tds_new_cfg.id, min_wage=Decimal("2000000"), max_wage=Decimal("2400000"), rate_pct=Decimal("25"), notes="20L–24L @ 25%"),
        StatutorySlab(statutory_config_id=tds_new_cfg.id, min_wage=Decimal("2400000"), max_wage=None, rate_pct=Decimal("30"), notes="24L+ @ 30%"),
        # Old Tax Regime Annual Slabs
        StatutorySlab(statutory_config_id=tds_old_cfg.id, min_wage=Decimal("0"), max_wage=Decimal("250000"), rate_pct=Decimal("0"), notes="0–2.5L Nil"),
        StatutorySlab(statutory_config_id=tds_old_cfg.id, min_wage=Decimal("250000"), max_wage=Decimal("500000"), rate_pct=Decimal("5"), notes="2.5L–5L @ 5%"),
        StatutorySlab(statutory_config_id=tds_old_cfg.id, min_wage=Decimal("500000"), max_wage=Decimal("1000000"), rate_pct=Decimal("20"), notes="5L–10L @ 20%"),
        StatutorySlab(statutory_config_id=tds_old_cfg.id, min_wage=Decimal("1000000"), max_wage=None, rate_pct=Decimal("30"), notes="10L+ @ 30%"),
    ])

    # Default open payroll period (2026-12)
    db.add(PayrollPeriod(
        company_id=1, name="December 2026", period_code="2026-12", year=2026, month=12,
        date_start="2026-12-01", date_end="2026-12-31", calendar_days=31,
        scheduled_working_days=Decimal("22"), proration_policy="working_days", status="open",
    ))

    # Assign initial salary contracts to seeded employees
    for emp in db.query(HrEmployee).all():
        gross = Decimal(str(emp.wage or 50000)) + Decimal(str(emp.allowances or 0))
        if gross <= 0:
            gross = Decimal("50000")
        db.add(EmployeeSalaryContract(
            company_id=emp.company_id,
            employee_id=emp.id,
            structure_id=std_struct.id,
            annual_ctc=gross * Decimal("12"),
            monthly_gross_target=gross,
            daily_rate=(gross / Decimal("22")).quantize(Decimal("0.01")),
            hourly_rate=(gross / Decimal("176")).quantize(Decimal("0.01")),
            overtime_hourly_rate=Decimal("500"),
            pf_applicable=True,
            esi_applicable=gross <= Decimal("21000"),
            pt_applicable=True,
            tds_applicable=True,
            lwf_applicable=False,
            tax_regime="new_regime",
            state_name="Karnataka",
            uan_number=f"1009{emp.id:08d}",
            pan_number=(emp.identification_id or "").replace("PAN:", "") or "ABCDE1234F",
            proration_policy="working_days",
            effective_from="2026-04-01",
            version=1,
            status="active",
            created_by="System",
            updated_by="System",
        ))

    db.commit()
    seed_odoo_payroll_metadata(db)


DEFAULT_SALARY_RULES_SETTINGS = {
    "default_rounding_mode": "nearest_rupee",
    "enable_python_sandbox": True,
    "auto_accumulate_categories": True,
    "strict_sequence_dependency": True,
    "show_zero_lines_on_pdf": True,
    "company_display_name": "",
    "company_logo_data_url": "",
    "company_address": "",
    "hr_email": "hr@nexushrms.com",
    "company_website": "www.nexushrms.com",
    "default_payment_mode": "Bank Transfer",
    "signatory_title": "Authorized Signatory",
    "signatory_subtitle": "HR Department",
    "signature_data_url": "",
    "slip_notes": [
        "This is a computer-generated salary slip and does not require a signature.",
        "All amounts are in Indian Rupees (INR).",
        "For any queries, please contact the HR department.",
    ],
}


def seed_odoo_payroll_metadata(db: Session):
    """Idempotently seed Odoo-style rule categories, salary input types, M2M links, and HR settings."""
    # 1. Seed Salary Rule Categories
    root_cats = [
        ("Gross", "GROSS", "subtotal", 50, "Total gross earnings subtotal"),
        ("Deductions", "DEDUCTION", "subtotal", 100, "Total employee deductions subtotal"),
        ("Employer Contribution", "EMPLOYER_CONTRIBUTION", "employer_contribution", 200, "Employer statutory and benefit contributions"),
        ("Net Payable", "NET", "net", 300, "Final take-home net payable salary"),
    ]
    cat_by_code = {
        c.code: c for c in db.query(SalaryRuleCategory).filter(SalaryRuleCategory.company_id == 1).all()
    }
    for cname, ccode, ctype, cseq, cdesc in root_cats:
        if ccode not in cat_by_code:
            row = SalaryRuleCategory(
                company_id=1, name=cname, code=ccode, parent_id=None,
                country_code="IN", category_type=ctype, sequence=cseq, description=cdesc, is_active=True,
            )
            db.add(row)
            db.flush()
            cat_by_code[ccode] = row

    child_cats = [
        ("Basic", "BASIC", "GROSS", "earning", 10, "Core fixed basic salary"),
        ("Allowance", "ALLOWANCE", "GROSS", "earning", 20, "Monthly allowances (HRA, Conveyance, Special, OT)"),
        ("Bonus & Incentives", "BONUS", "GROSS", "earning", 30, "Performance bonuses and incentives"),
        ("Reimbursement", "REIMBURSEMENT", "GROSS", "earning", 40, "Expense and medical reimbursements"),
        ("Employee Deduction", "EMPLOYEE_DEDUCTION", "DEDUCTION", "employee_deduction", 110, "PF, ESI, Loans and Advances deducted from employee"),
        ("Taxes & Statutory", "TAX", "DEDUCTION", "employee_deduction", 120, "Professional Tax and Income Tax (TDS)"),
    ]
    for cname, ccode, pcode, ctype, cseq, cdesc in child_cats:
        if ccode not in cat_by_code:
            parent = cat_by_code.get(pcode)
            row = SalaryRuleCategory(
                company_id=1, name=cname, code=ccode, parent_id=parent.id if parent else None,
                country_code="IN", category_type=ctype, sequence=cseq, description=cdesc, is_active=True,
            )
            db.add(row)
            db.flush()
            cat_by_code[ccode] = row

    # 2. Seed Salary Input Types
    input_defs = [
        ("Bonus", "BONUS", "earning", "monetary", "payslip", Decimal("0"), "Festival or performance bonus"),
        ("Incentive", "INCENTIVE", "earning", "monetary", "payslip", Decimal("0"), "Sales / performance incentive"),
        ("Overtime", "OVERTIME", "earning", "monetary", "payslip", Decimal("0"), "Manual overtime input"),
        ("Loan Recovery", "LOAN", "deduction", "monetary", "both", Decimal("0"), "Monthly loan installment deduction"),
        ("Salary Advance Recovery", "ADVANCE", "deduction", "monetary", "both", Decimal("0"), "Salary advance EMI recovery"),
        ("Reimbursement", "REIMBURSEMENT", "reimbursement", "monetary", "payslip", Decimal("0"), "Approved reimbursement payout"),
        ("Arrears", "ARREARS", "earning", "monetary", "payslip", Decimal("0"), "Backdated salary revision arrears"),
        ("Other Deduction", "DEDUCTION", "deduction", "monetary", "payslip", Decimal("0"), "Miscellaneous employee deduction"),
    ]
    existing_inputs = {
        it.code for it in db.query(SalaryInputType).filter(SalaryInputType.company_id == 1).all()
    }
    for iname, icode, itype, iunit, iusage, idef, idesc in input_defs:
        if icode not in existing_inputs:
            db.add(SalaryInputType(
                company_id=1, name=iname, code=icode, input_type=itype,
                unit=iunit, input_usage=iusage, default_amount=idef, description=idesc, is_active=True,
            ))

    # 3. Backfill Odoo Category & Structure M2M links on existing SalaryRule rows
    code_to_cat = {
        "BASIC": "BASIC",
        "HRA": "ALLOWANCE",
        "CONVEYANCE": "ALLOWANCE",
        "SPECIAL": "ALLOWANCE",
        "OT": "ALLOWANCE",
        "PF_EMP": "EMPLOYEE_DEDUCTION",
        "ESI_EMP": "EMPLOYEE_DEDUCTION",
        "PT": "TAX",
        "TDS": "TAX",
        "PF_EMPLR": "EMPLOYER_CONTRIBUTION",
        "ESI_EMPLR": "EMPLOYER_CONTRIBUTION",
        "GRATUITY": "EMPLOYER_CONTRIBUTION",
    }
    std_struct = db.query(SalaryStructure).filter(SalaryStructure.company_id == 1).order_by(SalaryStructure.id.asc()).first()
    existing_links = {(l.rule_id, l.structure_id) for l in db.query(SalaryRuleStructure).all()}
    for sl in db.query(SalaryStructureLine).all():
        if sl.rule_id and (sl.rule_id, sl.structure_id) not in existing_links:
            db.add(SalaryRuleStructure(rule_id=sl.rule_id, structure_id=sl.structure_id, sequence=sl.sequence or 10))
            existing_links.add((sl.rule_id, sl.structure_id))

    for r in db.query(SalaryRule).filter(SalaryRule.company_id == 1).all():
        target_cat_code = code_to_cat.get(r.code)
        if not target_cat_code:
            if r.category == "employee_deduction":
                target_cat_code = "EMPLOYEE_DEDUCTION"
            elif r.category == "employer_contribution":
                target_cat_code = "EMPLOYER_CONTRIBUTION"
            else:
                target_cat_code = "ALLOWANCE"
        cat_obj = cat_by_code.get(target_cat_code)
        if not r.category_id and cat_obj:
            r.category_id = cat_obj.id
            r.category_code = cat_obj.code
        if not r.structure_id and std_struct:
            r.structure_id = std_struct.id
        if std_struct and (r.id, std_struct.id) not in existing_links and r.company_id == std_struct.company_id:
            db.add(SalaryRuleStructure(rule_id=r.id, structure_id=std_struct.id, sequence=r.sequence or 10))
            existing_links.add((r.id, std_struct.id))
        if r.category == "employer_contribution":
            r.contributes_to_employer_cost = True
            r.is_employer_contribution = True
            r.view_on_employer_cost_dashboard = True
        if not r.condition_select:
            cond_cnt = db.query(SalaryRuleCondition).filter(SalaryRuleCondition.rule_id == r.id).count()
            r.condition_select = "domain" if cond_cnt > 0 else "none"
        if not r.amount_select:
            r.amount_select = "legacy"

    # 4. Seed Salary Rules Settings (HR-only configurable)
    if db.query(SystemSetting).filter(SystemSetting.key == "salary_rules_settings").count() == 0:
        db.add(SystemSetting(key="salary_rules_settings", value_json=json.dumps(DEFAULT_SALARY_RULES_SETTINGS)))

    db.commit()


def migrate_payroll_columns(engine):
    """Idempotently add newly introduced payroll columns to existing tables."""
    migrations = {
        "payroll_periods": [
            ("deadline_date", "VARCHAR(20) DEFAULT ''"),
            ("applicable_department", "VARCHAR(100) DEFAULT 'ALL'"),
            ("description", "TEXT DEFAULT ''"),
        ],
        "payroll_runs": [
            ("location_filter", "VARCHAR(100) DEFAULT 'ALL'"),
            ("category_filter", "VARCHAR(100) DEFAULT 'ALL'"),
            ("reviewed_by", "VARCHAR(120) DEFAULT ''"),
            ("rejected_by", "VARCHAR(120) DEFAULT ''"),
            ("rejected_reason", "TEXT DEFAULT ''"),
            ("paid_by", "VARCHAR(120) DEFAULT ''"),
            ("paid_at", "TIMESTAMP NULL"),
            ("payment_reference", "VARCHAR(120) DEFAULT ''"),
            ("error_message", "TEXT DEFAULT ''"),
        ],
        "payroll_adjustments": [
            ("description", "TEXT DEFAULT ''"),
            ("attachment_name", "VARCHAR(255) DEFAULT ''"),
            ("attachment_data", "TEXT DEFAULT ''"),
            ("created_by", "VARCHAR(120) DEFAULT ''"),
        ],
        "salary_rules": [
            ("category_id", "INTEGER NULL"),
            ("category_code", "VARCHAR(40) DEFAULT 'ALLOWANCE'"),
            ("structure_id", "INTEGER NULL"),
            ("parent_rule_id", "INTEGER NULL"),
            ("country_code", "VARCHAR(4) DEFAULT 'IN'"),
            ("appears_on_payslip", "BOOLEAN DEFAULT 1"),
            ("display_policy", "VARCHAR(20) DEFAULT 'always'"),
            ("contributes_to_employer_cost", "BOOLEAN DEFAULT 0"),
            ("view_on_employer_cost_dashboard", "BOOLEAN DEFAULT 0"),
            ("view_on_payroll_reporting", "BOOLEAN DEFAULT 1"),
            ("condition_select", "VARCHAR(30) DEFAULT 'none'"),
            ("condition_range", "VARCHAR(120) DEFAULT 'contract.wage'"),
            ("condition_range_min", "NUMERIC(14,2) DEFAULT 0"),
            ("condition_range_max", "NUMERIC(14,2) DEFAULT 0"),
            ("condition_other_input_code", "VARCHAR(40) DEFAULT ''"),
            ("condition_python", "TEXT DEFAULT 'result = True'"),
            ("input_usage", "VARCHAR(20) DEFAULT 'payslip'"),
            ("input_section", "VARCHAR(40) DEFAULT 'Inputs'"),
            ("input_unit", "VARCHAR(20) DEFAULT 'monetary'"),
            ("input_description", "VARCHAR(200) DEFAULT ''"),
            ("input_default_value", "NUMERIC(14,4) DEFAULT 0"),
            ("input_suffix", "VARCHAR(40) DEFAULT ''"),
            ("depends_on_rule_id", "INTEGER NULL"),
            ("amount_select", "VARCHAR(30) DEFAULT 'legacy'"),
            ("quantity_expr", "TEXT DEFAULT '1.0'"),
            ("amount_fix", "NUMERIC(14,2) DEFAULT 0"),
            ("amount_percentage_base", "TEXT DEFAULT 'contract.wage'"),
            ("amount_percentage", "NUMERIC(10,4) DEFAULT 100"),
            ("amount_other_input_code", "VARCHAR(40) DEFAULT ''"),
            ("amount_python_compute", "TEXT DEFAULT ''"),
            ("partner_name", "VARCHAR(120) DEFAULT ''"),
            ("is_employer_contribution", "BOOLEAN DEFAULT 0"),
            ("contribution_type", "VARCHAR(40) DEFAULT ''"),
            ("contribution_description", "TEXT DEFAULT ''"),
            ("internal_description", "TEXT DEFAULT ''"),
            ("calculation_explanation", "TEXT DEFAULT ''"),
            ("payslip_description", "TEXT DEFAULT ''"),
            ("internal_notes", "TEXT DEFAULT ''"),
            ("display_color", "VARCHAR(20) DEFAULT '#0F172A'"),
            ("is_title_only", "BOOLEAN DEFAULT 0"),
            ("is_indented", "BOOLEAN DEFAULT 0"),
            ("space_above", "BOOLEAN DEFAULT 0"),
            ("is_bold", "BOOLEAN DEFAULT 0"),
            ("is_underline", "BOOLEAN DEFAULT 0"),
            ("is_italic", "BOOLEAN DEFAULT 0"),
            ("debit_account", "VARCHAR(80) DEFAULT ''"),
            ("credit_account", "VARCHAR(80) DEFAULT ''"),
            ("analytic_account", "VARCHAR(80) DEFAULT ''"),
            ("split_on_names", "BOOLEAN DEFAULT 0"),
            ("exclude_from_net", "BOOLEAN DEFAULT 0"),
            ("set_employee_on_account_line", "BOOLEAN DEFAULT 0"),
        ],
        "payslip_lines": [
            ("salary_rule_id", "INTEGER NULL"),
            ("rule_name", "VARCHAR(140) DEFAULT ''"),
            ("category_code", "VARCHAR(40) DEFAULT 'ALLOWANCE'"),
            ("amount", "NUMERIC(14,2) DEFAULT 0"),
            ("quantity", "NUMERIC(10,4) DEFAULT 1"),
            ("rate", "NUMERIC(8,4) DEFAULT 100"),
            ("total", "NUMERIC(14,2) DEFAULT 0"),
            ("description", "TEXT DEFAULT ''"),
            ("appears_on_payslip", "BOOLEAN DEFAULT 1"),
            ("display_policy", "VARCHAR(20) DEFAULT 'always'"),
            ("is_employer_contribution", "BOOLEAN DEFAULT 0"),
            ("display_color", "VARCHAR(20) DEFAULT '#0F172A'"),
            ("is_title_only", "BOOLEAN DEFAULT 0"),
            ("is_indented", "BOOLEAN DEFAULT 0"),
            ("space_above", "BOOLEAN DEFAULT 0"),
            ("is_bold", "BOOLEAN DEFAULT 0"),
            ("is_underline", "BOOLEAN DEFAULT 0"),
            ("is_italic", "BOOLEAN DEFAULT 0"),
            ("exclude_from_net", "BOOLEAN DEFAULT 0"),
        ],
        "payslips": [
            ("branding_snapshot_json", "TEXT DEFAULT ''"),
        ],
    }
    inspector = inspect(engine)
    existing_tables = set(inspector.get_table_names())
    with engine.begin() as conn:
        for table_name, cols in migrations.items():
            if table_name not in existing_tables:
                continue
            existing_cols = {c["name"] for c in inspector.get_columns(table_name)}
            for col_name, col_def in cols:
                if col_name not in existing_cols:
                    conn.execute(text(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_def}"))
