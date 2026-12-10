from datetime import datetime
from sqlalchemy import (
    Column, Integer, String, Boolean, DateTime, Text, ForeignKey,
    Numeric, UniqueConstraint, Index
)
from app.database import Base


class SalaryComponent(Base):
    __tablename__ = "salary_components"
    id = Column(Integer, primary_key=True, index=True)
    company_id = Column(Integer, ForeignKey("res_company.id"), nullable=False, default=1)
    name = Column(String(120), nullable=False)
    code = Column(String(40), nullable=False)
    category = Column(String(30), nullable=False, default="earning")  # earning | employee_deduction | employer_contribution
    component_type = Column(String(30), nullable=False, default="fixed")  # fixed | variable | statutory | reimbursement | employer_contribution
    calculation_method = Column(String(40), default="fixed")
    taxability = Column(String(30), default="taxable")  # taxable | exempt | partially_exempt
    is_pf_wage = Column(Boolean, default=False)
    is_esi_wage = Column(Boolean, default=True)
    is_active = Column(Boolean, default=True)
    sequence = Column(Integer, default=10)
    description = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    created_by = Column(String(120), default="System")
    updated_by = Column(String(120), default="System")

    __table_args__ = (
        UniqueConstraint("company_id", "code", name="uq_salary_component_company_code"),
        Index("ix_salary_components_company_cat", "company_id", "category"),
    )


class SalaryStructure(Base):
    __tablename__ = "salary_structures"
    id = Column(Integer, primary_key=True, index=True)
    company_id = Column(Integer, ForeignKey("res_company.id"), nullable=False, default=1)
    name = Column(String(140), nullable=False)
    code = Column(String(40), nullable=False)
    country_code = Column(String(4), default="IN")
    state_name = Column(String(60), default="Karnataka")
    pay_frequency = Column(String(20), default="monthly")  # monthly | daily | hourly | annual
    structure_basis = Column(String(20), default="gross")  # gross | ctc
    effective_from = Column(String(20), default="2026-04-01")
    effective_to = Column(String(20), default="")
    description = Column(Text, default="")
    status = Column(String(20), default="active")  # active | draft | archived
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    created_by = Column(String(120), default="System")
    updated_by = Column(String(120), default="System")

    __table_args__ = (
        UniqueConstraint("company_id", "code", name="uq_salary_structure_company_code"),
    )


class SalaryRuleCategory(Base):
    __tablename__ = "salary_rule_categories"
    id = Column(Integer, primary_key=True, index=True)
    company_id = Column(Integer, ForeignKey("res_company.id"), nullable=False, default=1)
    name = Column(String(120), nullable=False)
    code = Column(String(40), nullable=False)
    parent_id = Column(Integer, ForeignKey("salary_rule_categories.id"), nullable=True)
    country_code = Column(String(4), default="IN")
    category_type = Column(String(30), default="earning")  # earning | employee_deduction | employer_contribution | net | subtotal
    sequence = Column(Integer, default=10)
    description = Column(Text, default="")
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    __table_args__ = (
        UniqueConstraint("company_id", "code", name="uq_salary_rule_cat_company_code"),
        Index("ix_salary_rule_categories_company", "company_id", "sequence"),
    )


class SalaryRule(Base):
    __tablename__ = "salary_rules"
    id = Column(Integer, primary_key=True, index=True)
    company_id = Column(Integer, ForeignKey("res_company.id"), nullable=False, default=1)
    name = Column(String(140), nullable=False)
    code = Column(String(40), nullable=False)
    description = Column(Text, default="")
    category = Column(String(30), default="earning")  # earning | employee_deduction | employer_contribution
    category_id = Column(Integer, ForeignKey("salary_rule_categories.id"), nullable=True)
    category_code = Column(String(40), default="ALLOWANCE")
    component_id = Column(Integer, ForeignKey("salary_components.id"), nullable=True)
    structure_id = Column(Integer, ForeignKey("salary_structures.id"), nullable=True)
    parent_rule_id = Column(Integer, ForeignKey("salary_rules.id"), nullable=True)
    country_code = Column(String(4), default="IN")
    sequence = Column(Integer, default=10)
    is_active = Column(Boolean, default=True)
    appears_on_payslip = Column(Boolean, default=True)
    display_policy = Column(String(20), default="always")  # always | non_zero | never
    contributes_to_employer_cost = Column(Boolean, default=False)
    view_on_employer_cost_dashboard = Column(Boolean, default=False)
    view_on_payroll_reporting = Column(Boolean, default=True)
    effective_from = Column(String(20), default="2026-04-01")
    effective_to = Column(String(20), default="")
    # Legacy calculation fields (retained for full backward compatibility)
    calc_method = Column(String(30), default="fixed")  # fixed | pct_ctc | pct_gross | pct_basic | pct_component | balance | formula | slab | attendance | daily | hourly | statutory | code | input
    base_component_code = Column(String(40), default="")
    percentage = Column(Numeric(8, 4), default=0)
    fixed_amount = Column(Numeric(14, 2), default=0)
    formula_expr = Column(Text, default="")
    statutory_type = Column(String(30), default="")  # PF_EMP | PF_EMPLR | ESI_EMP | ESI_EMPLR | PT | TDS | GRATUITY | LWF
    is_prorated = Column(Boolean, default=True)
    rounding_mode = Column(String(20), default="nearest_rupee")  # nearest_rupee | two_decimals
    # Odoo 18/19 Conditions Section
    condition_select = Column(String(30), default="none")  # none | range | input | salary_input | domain | python
    condition_range = Column(String(120), default="contract.wage")
    condition_range_min = Column(Numeric(14, 2), default=0)
    condition_range_max = Column(Numeric(14, 2), default=0)
    condition_other_input_code = Column(String(40), default="")
    condition_python = Column(Text, default="result = True")
    input_usage = Column(String(20), default="payslip")  # employee | payslip | both
    input_section = Column(String(40), default="Inputs")
    input_unit = Column(String(20), default="monetary")  # monetary | quantity | percentage | checkbox
    input_description = Column(String(200), default="")
    input_default_value = Column(Numeric(14, 4), default=0)
    input_suffix = Column(String(40), default="")
    depends_on_rule_id = Column(Integer, nullable=True)
    # Odoo 18/19 Computation Section (amount * quantity * (rate / 100))
    amount_select = Column(String(30), default="legacy")  # legacy | fix | percentage | input | code
    quantity_expr = Column(Text, default="1.0")
    amount_fix = Column(Numeric(14, 2), default=0)
    amount_percentage_base = Column(Text, default="contract.wage")
    amount_percentage = Column(Numeric(10, 4), default=100)
    amount_other_input_code = Column(String(40), default="")
    amount_python_compute = Column(Text, default="result = 0.0\nresult_qty = 1.0\nresult_rate = 100.0")
    # Odoo Company Contribution Section
    partner_name = Column(String(120), default="")
    is_employer_contribution = Column(Boolean, default=False)
    contribution_type = Column(String(40), default="")
    contribution_description = Column(Text, default="")
    # Odoo Description & Display Tab
    internal_description = Column(Text, default="")
    calculation_explanation = Column(Text, default="")
    payslip_description = Column(Text, default="")
    internal_notes = Column(Text, default="")
    display_color = Column(String(20), default="#0F172A")
    is_title_only = Column(Boolean, default=False)
    is_indented = Column(Boolean, default=False)
    space_above = Column(Boolean, default=False)
    is_bold = Column(Boolean, default=False)
    is_underline = Column(Boolean, default=False)
    is_italic = Column(Boolean, default=False)
    # Odoo Accounting Tab
    debit_account = Column(String(80), default="")
    credit_account = Column(String(80), default="")
    analytic_account = Column(String(80), default="")
    split_on_names = Column(Boolean, default=False)
    exclude_from_net = Column(Boolean, default=False)
    set_employee_on_account_line = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    created_by = Column(String(120), default="System")
    updated_by = Column(String(120), default="System")

    __table_args__ = (
        UniqueConstraint("company_id", "code", name="uq_salary_rule_company_code"),
        Index("ix_salary_rules_company_seq", "company_id", "sequence"),
    )


class SalaryRuleStructure(Base):
    __tablename__ = "salary_rule_structures"
    id = Column(Integer, primary_key=True, index=True)
    rule_id = Column(Integer, ForeignKey("salary_rules.id"), nullable=False, index=True)
    structure_id = Column(Integer, ForeignKey("salary_structures.id"), nullable=False, index=True)
    sequence = Column(Integer, default=10)

    __table_args__ = (
        UniqueConstraint("rule_id", "structure_id", name="uq_salary_rule_structure"),
    )


class SalaryInputType(Base):
    __tablename__ = "salary_input_types"
    id = Column(Integer, primary_key=True, index=True)
    company_id = Column(Integer, ForeignKey("res_company.id"), nullable=False, default=1)
    name = Column(String(120), nullable=False)
    code = Column(String(40), nullable=False)
    description = Column(Text, default="")
    input_type = Column(String(30), default="earning")  # earning | deduction | reimbursement | benefit
    unit = Column(String(20), default="monetary")  # monetary | quantity | percentage | checkbox
    input_usage = Column(String(20), default="payslip")  # employee | payslip | both
    default_amount = Column(Numeric(14, 2), default=0)
    suffix = Column(String(30), default="")
    is_recurring = Column(Boolean, default=False)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    __table_args__ = (
        UniqueConstraint("company_id", "code", name="uq_salary_input_type_company_code"),
    )


class SalaryRuleInput(Base):
    __tablename__ = "salary_rule_inputs"
    id = Column(Integer, primary_key=True, index=True)
    company_id = Column(Integer, ForeignKey("res_company.id"), nullable=False, default=1)
    employee_id = Column(Integer, ForeignKey("hr_employee.id"), nullable=False, index=True)
    contract_id = Column(Integer, ForeignKey("employee_salary_contracts.id"), nullable=True)
    input_type_id = Column(Integer, ForeignKey("salary_input_types.id"), nullable=True)
    input_code = Column(String(40), nullable=False)
    amount = Column(Numeric(14, 2), default=0)
    is_recurring = Column(Boolean, default=True)
    period_id = Column(Integer, ForeignKey("payroll_periods.id"), nullable=True)
    description = Column(Text, default="")
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class SalaryStructureLine(Base):
    __tablename__ = "salary_structure_lines"
    id = Column(Integer, primary_key=True, index=True)
    structure_id = Column(Integer, ForeignKey("salary_structures.id"), nullable=False, index=True)
    component_id = Column(Integer, ForeignKey("salary_components.id"), nullable=False)
    rule_id = Column(Integer, ForeignKey("salary_rules.id"), nullable=True)
    sequence = Column(Integer, default=10)
    calculation_basis = Column(String(30), default="rule")
    percentage = Column(Numeric(8, 4), default=0)
    fixed_amount = Column(Numeric(14, 2), default=0)
    condition_summary = Column(String(200), default="")
    effective_date = Column(String(20), default="2026-04-01")


class SalaryRuleCondition(Base):
    __tablename__ = "salary_rule_conditions"
    id = Column(Integer, primary_key=True, index=True)
    rule_id = Column(Integer, ForeignKey("salary_rules.id"), nullable=False, index=True)
    logic_op = Column(String(10), default="AND")  # AND | OR
    left_operand = Column(String(80), nullable=False)
    operator = Column(String(20), nullable=False)  # eq | neq | gt | lt | gte | lte | contains | is_empty
    right_value = Column(String(120), default="")


class SalaryRuleParameter(Base):
    __tablename__ = "salary_rule_parameters"
    id = Column(Integer, primary_key=True, index=True)
    company_id = Column(Integer, ForeignKey("res_company.id"), nullable=False, default=1)
    code = Column(String(40), nullable=False)
    name = Column(String(120), nullable=False)
    param_value = Column(Numeric(14, 4), default=0)
    effective_from = Column(String(20), default="2026-04-01")
    effective_to = Column(String(20), default="")

    __table_args__ = (
        UniqueConstraint("company_id", "code", name="uq_salary_param_company_code"),
    )


class StatutoryConfiguration(Base):
    __tablename__ = "statutory_configurations"
    id = Column(Integer, primary_key=True, index=True)
    company_id = Column(Integer, ForeignKey("res_company.id"), nullable=False, default=1)
    country_code = Column(String(4), default="IN")
    statutory_type = Column(String(30), nullable=False)  # PF_EMP | PF_EMPLR | ESI_EMP | ESI_EMPLR | PT | TDS | GRATUITY | LWF
    state_name = Column(String(60), default="ALL")
    employee_category = Column(String(40), default="ALL")
    wage_basis = Column(String(30), default="BASIC")  # BASIC | GROSS | PF_WAGES | TAXABLE
    percentage = Column(Numeric(8, 4), default=0)
    wage_ceiling = Column(Numeric(14, 2), default=0)
    enforce_ceiling = Column(Boolean, default=True)
    min_amount = Column(Numeric(14, 2), default=0)
    max_amount = Column(Numeric(14, 2), default=0)
    financial_year = Column(String(20), default="2026-27")
    tax_regime = Column(String(30), default="new_regime")
    effective_from = Column(String(20), default="2026-04-01")
    effective_to = Column(String(20), default="2027-03-31")
    applicability_json = Column(Text, default="{}")
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    created_by = Column(String(120), default="System")
    updated_by = Column(String(120), default="System")


class StatutorySlab(Base):
    __tablename__ = "statutory_slabs"
    id = Column(Integer, primary_key=True, index=True)
    statutory_config_id = Column(Integer, ForeignKey("statutory_configurations.id"), nullable=False, index=True)
    min_wage = Column(Numeric(14, 2), nullable=False, default=0)
    max_wage = Column(Numeric(14, 2), nullable=True)
    rate_pct = Column(Numeric(8, 4), default=0)
    fixed_amount = Column(Numeric(14, 2), default=0)
    notes = Column(String(160), default="")


class EmployeeSalaryContract(Base):
    __tablename__ = "employee_salary_contracts"
    id = Column(Integer, primary_key=True, index=True)
    company_id = Column(Integer, ForeignKey("res_company.id"), nullable=False, default=1)
    employee_id = Column(Integer, ForeignKey("hr_employee.id"), nullable=False, index=True)
    structure_id = Column(Integer, ForeignKey("salary_structures.id"), nullable=False)
    annual_ctc = Column(Numeric(14, 2), default=0)
    monthly_gross_target = Column(Numeric(14, 2), default=0)
    daily_rate = Column(Numeric(14, 2), default=0)
    hourly_rate = Column(Numeric(14, 2), default=0)
    overtime_hourly_rate = Column(Numeric(14, 2), default=0)
    pf_applicable = Column(Boolean, default=True)
    esi_applicable = Column(Boolean, default=True)
    pt_applicable = Column(Boolean, default=True)
    tds_applicable = Column(Boolean, default=True)
    lwf_applicable = Column(Boolean, default=False)
    tax_regime = Column(String(30), default="new_regime")
    state_name = Column(String(60), default="Karnataka")
    uan_number = Column(String(40), default="")
    pan_number = Column(String(30), default="")
    proration_policy = Column(String(30), default="working_days")  # working_days | calendar_days
    effective_from = Column(String(20), default="2026-04-01")
    effective_to = Column(String(20), default="")
    version = Column(Integer, default=1)
    status = Column(String(20), default="active")  # active | superseded
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    created_by = Column(String(120), default="System")
    updated_by = Column(String(120), default="System")


class EmployeeSalaryRevision(Base):
    __tablename__ = "employee_salary_revisions"
    id = Column(Integer, primary_key=True, index=True)
    company_id = Column(Integer, ForeignKey("res_company.id"), nullable=False, default=1)
    employee_id = Column(Integer, ForeignKey("hr_employee.id"), nullable=False, index=True)
    previous_contract_id = Column(Integer, ForeignKey("employee_salary_contracts.id"), nullable=True)
    new_contract_id = Column(Integer, ForeignKey("employee_salary_contracts.id"), nullable=False)
    old_gross = Column(Numeric(14, 2), default=0)
    new_gross = Column(Numeric(14, 2), default=0)
    old_ctc = Column(Numeric(14, 2), default=0)
    new_ctc = Column(Numeric(14, 2), default=0)
    effective_date = Column(String(20), nullable=False)
    reason = Column(Text, default="")
    revised_by = Column(String(120), default="HR")
    created_at = Column(DateTime, default=datetime.utcnow)


class EmployeeSalaryOverride(Base):
    __tablename__ = "employee_salary_overrides"
    id = Column(Integer, primary_key=True, index=True)
    contract_id = Column(Integer, ForeignKey("employee_salary_contracts.id"), nullable=False, index=True)
    component_id = Column(Integer, ForeignKey("salary_components.id"), nullable=False)
    override_amount = Column(Numeric(14, 2), default=0)
    is_active = Column(Boolean, default=True)


class PayrollPeriod(Base):
    __tablename__ = "payroll_periods"
    id = Column(Integer, primary_key=True, index=True)
    company_id = Column(Integer, ForeignKey("res_company.id"), nullable=False, default=1)
    name = Column(String(60), nullable=False)
    period_code = Column(String(20), nullable=False)  # e.g. 2026-12
    year = Column(Integer, nullable=False)
    month = Column(Integer, nullable=False)
    date_start = Column(String(20), nullable=False)
    date_end = Column(String(20), nullable=False)
    calendar_days = Column(Integer, default=30)
    scheduled_working_days = Column(Numeric(6, 2), default=22)
    proration_policy = Column(String(30), default="working_days")
    deadline_date = Column(String(20), default="")
    applicable_department = Column(String(100), default="ALL")
    description = Column(Text, default="")
    status = Column(String(20), default="open")  # open | locked | closed
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    __table_args__ = (
        UniqueConstraint("company_id", "period_code", name="uq_payroll_period_company_code"),
    )


class PayrollRun(Base):
    __tablename__ = "payroll_runs"
    id = Column(Integer, primary_key=True, index=True)
    company_id = Column(Integer, ForeignKey("res_company.id"), nullable=False, default=1)
    period_id = Column(Integer, ForeignKey("payroll_periods.id"), nullable=False, index=True)
    run_number = Column(String(50), unique=True, nullable=False)
    status = Column(String(20), default="draft")  # draft | calculated | under_review | submitted | approved | locked | paid | cancelled
    department_filter = Column(String(100), default="ALL")
    location_filter = Column(String(100), default="ALL")
    category_filter = Column(String(100), default="ALL")
    employee_count = Column(Integer, default=0)
    total_gross = Column(Numeric(14, 2), default=0)
    total_employee_deductions = Column(Numeric(14, 2), default=0)
    total_employer_contributions = Column(Numeric(14, 2), default=0)
    total_net_payable = Column(Numeric(14, 2), default=0)
    notes = Column(Text, default="")
    calculated_by = Column(String(120), default="")
    reviewed_by = Column(String(120), default="")
    submitted_by = Column(String(120), default="")
    approved_by = Column(String(120), default="")
    rejected_by = Column(String(120), default="")
    rejected_reason = Column(Text, default="")
    locked_by = Column(String(120), default="")
    paid_by = Column(String(120), default="")
    paid_at = Column(DateTime, nullable=True)
    payment_reference = Column(String(120), default="")
    error_message = Column(Text, default="")
    calculated_at = Column(DateTime, nullable=True)
    approved_at = Column(DateTime, nullable=True)
    locked_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class PayrollPayslip(Base):
    __tablename__ = "payslips"
    id = Column(Integer, primary_key=True, index=True)
    company_id = Column(Integer, ForeignKey("res_company.id"), nullable=False, default=1)
    payroll_run_id = Column(Integer, ForeignKey("payroll_runs.id"), nullable=False, index=True)
    period_id = Column(Integer, ForeignKey("payroll_periods.id"), nullable=False, index=True)
    employee_id = Column(Integer, ForeignKey("hr_employee.id"), nullable=False, index=True)
    contract_id = Column(Integer, ForeignKey("employee_salary_contracts.id"), nullable=True)
    payslip_number = Column(String(60), unique=True, nullable=False)
    employee_name = Column(String(120), nullable=False)
    employee_code = Column(String(40), nullable=False)
    department_name = Column(String(100), default="")
    designation = Column(String(100), default="")
    joining_date = Column(String(20), default="")
    masked_bank = Column(String(80), default="")
    uan_number = Column(String(40), default="")
    pan_number = Column(String(40), default="")
    currency = Column(String(8), default="INR")
    calendar_days = Column(Numeric(6, 2), default=30)
    scheduled_days = Column(Numeric(6, 2), default=22)
    present_days = Column(Numeric(6, 2), default=22)
    paid_leave_days = Column(Numeric(6, 2), default=0)
    unpaid_leave_days = Column(Numeric(6, 2), default=0)
    holidays_days = Column(Numeric(6, 2), default=0)
    weekly_off_days = Column(Numeric(6, 2), default=8)
    payable_days = Column(Numeric(6, 2), default=22)
    overtime_hours = Column(Numeric(8, 2), default=0)
    gross_earnings = Column(Numeric(14, 2), default=0)
    total_deductions = Column(Numeric(14, 2), default=0)
    employer_contributions = Column(Numeric(14, 2), default=0)
    net_payable = Column(Numeric(14, 2), default=0)
    amount_in_words = Column(String(300), default="")
    branding_snapshot_json = Column(Text, default="")
    status = Column(String(20), default="draft")  # draft | calculated | submitted | approved | locked | paid
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class PayrollPayslipLine(Base):
    __tablename__ = "payslip_lines"
    id = Column(Integer, primary_key=True, index=True)
    payslip_id = Column(Integer, ForeignKey("payslips.id"), nullable=False, index=True)
    salary_rule_id = Column(Integer, ForeignKey("salary_rules.id"), nullable=True)
    component_id = Column(Integer, ForeignKey("salary_components.id"), nullable=True)
    rule_code = Column(String(40), nullable=False)
    rule_name = Column(String(140), default="")
    component_code = Column(String(40), nullable=False)
    component_name = Column(String(120), nullable=False)
    category = Column(String(30), nullable=False)  # earning | employee_deduction | employer_contribution
    category_code = Column(String(40), default="ALLOWANCE")
    sequence = Column(Integer, default=10)
    amount = Column(Numeric(14, 2), default=0)
    quantity = Column(Numeric(10, 4), default=1)
    rate = Column(Numeric(8, 4), default=100)
    total = Column(Numeric(14, 2), default=0)
    full_amount = Column(Numeric(14, 2), default=0)
    prorated_amount = Column(Numeric(14, 2), default=0)
    formula_trace = Column(String(250), default="")
    description = Column(Text, default="")
    appears_on_payslip = Column(Boolean, default=True)
    display_policy = Column(String(20), default="always")
    is_employer_contribution = Column(Boolean, default=False)
    display_color = Column(String(20), default="#0F172A")
    is_title_only = Column(Boolean, default=False)
    is_indented = Column(Boolean, default=False)
    space_above = Column(Boolean, default=False)
    is_bold = Column(Boolean, default=False)
    is_underline = Column(Boolean, default=False)
    is_italic = Column(Boolean, default=False)
    exclude_from_net = Column(Boolean, default=False)


class PayslipInput(Base):
    __tablename__ = "payslip_inputs"
    id = Column(Integer, primary_key=True, index=True)
    payslip_id = Column(Integer, ForeignKey("payslips.id"), nullable=False, index=True)
    input_type_id = Column(Integer, ForeignKey("salary_input_types.id"), nullable=True)
    code = Column(String(40), nullable=False)
    name = Column(String(120), default="")
    amount = Column(Numeric(14, 2), default=0)
    source = Column(String(30), default="adjustment")  # adjustment | contract | manual
    description = Column(Text, default="")


class PayslipWorkedDays(Base):
    __tablename__ = "payslip_worked_days"
    id = Column(Integer, primary_key=True, index=True)
    payslip_id = Column(Integer, ForeignKey("payslips.id"), nullable=False, index=True)
    work_entry_type = Column(String(60), nullable=False)
    code = Column(String(40), nullable=False)
    number_of_days = Column(Numeric(8, 2), default=0)
    number_of_hours = Column(Numeric(8, 2), default=0)
    is_paid = Column(Boolean, default=True)
    amount = Column(Numeric(14, 2), default=0)
    description = Column(Text, default="")


class SalaryRuleExecutionLog(Base):
    __tablename__ = "salary_rule_execution_logs"
    id = Column(Integer, primary_key=True, index=True)
    company_id = Column(Integer, ForeignKey("res_company.id"), nullable=False, default=1)
    payslip_id = Column(Integer, ForeignKey("payslips.id"), nullable=True, index=True)
    rule_id = Column(Integer, ForeignKey("salary_rules.id"), nullable=True)
    rule_code = Column(String(40), nullable=False)
    employee_id = Column(Integer, nullable=True)
    condition_passed = Column(Boolean, default=True)
    amount = Column(Numeric(14, 2), default=0)
    quantity = Column(Numeric(10, 4), default=1)
    rate = Column(Numeric(8, 4), default=100)
    total = Column(Numeric(14, 2), default=0)
    expression_trace = Column(Text, default="")
    error_message = Column(Text, default="")
    execution_ms = Column(Numeric(10, 3), default=0)
    is_preview = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class PayrollAdjustment(Base):
    __tablename__ = "payroll_adjustments"
    id = Column(Integer, primary_key=True, index=True)
    company_id = Column(Integer, ForeignKey("res_company.id"), nullable=False, default=1)
    employee_id = Column(Integer, ForeignKey("hr_employee.id"), nullable=False)
    period_id = Column(Integer, ForeignKey("payroll_periods.id"), nullable=False)
    reference_payslip_id = Column(Integer, ForeignKey("payslips.id"), nullable=True)
    adjustment_type = Column(String(30), nullable=False)  # bonus | incentive | arrears | overtime | salary_correction | additional_earnings | additional_deductions | deduction | loan_recovery | advance_recovery | reversal
    component_code = Column(String(40), default="BONUS")
    amount = Column(Numeric(14, 2), default=0)
    reason = Column(Text, default="")
    description = Column(Text, default="")
    attachment_name = Column(String(255), default="")
    attachment_data = Column(Text, default="")
    status = Column(String(20), default="approved")  # approved | applied
    created_by = Column(String(120), default="HR")
    created_at = Column(DateTime, default=datetime.utcnow)


class PayrollApproval(Base):
    __tablename__ = "payroll_approvals"
    id = Column(Integer, primary_key=True, index=True)
    payroll_run_id = Column(Integer, ForeignKey("payroll_runs.id"), nullable=False, index=True)
    action = Column(String(30), nullable=False)
    actor_name = Column(String(120), nullable=False)
    actor_role = Column(String(40), nullable=False)
    comments = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.utcnow)


class PayrollAuditLog(Base):
    __tablename__ = "payroll_audit_logs"
    id = Column(Integer, primary_key=True, index=True)
    company_id = Column(Integer, ForeignKey("res_company.id"), nullable=False, default=1)
    actor_name = Column(String(120), nullable=False)
    actor_role = Column(String(40), nullable=False)
    entity_type = Column(String(60), nullable=False)
    entity_id = Column(String(40), default="")
    action = Column(String(40), nullable=False)
    before_json = Column(Text, default="{}")
    after_json = Column(Text, default="{}")
    created_at = Column(DateTime, default=datetime.utcnow)
