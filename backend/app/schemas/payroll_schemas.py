from typing import Dict, List, Optional
from pydantic import BaseModel


class ComponentIn(BaseModel):
    company_id: int = 1
    name: str
    code: str
    category: str = "earning"  # earning | employee_deduction | employer_contribution
    component_type: str = "fixed"  # fixed | variable | statutory | reimbursement | employer_contribution
    calculation_method: str = "fixed"
    taxability: str = "taxable"
    is_pf_wage: bool = False
    is_esi_wage: bool = True
    is_active: bool = True
    sequence: int = 10
    description: str = ""


class StructureLineIn(BaseModel):
    component_id: int
    rule_id: Optional[int] = None
    sequence: int = 10
    calculation_basis: str = "rule"
    percentage: float = 0.0
    fixed_amount: float = 0.0
    condition_summary: str = ""
    effective_date: str = "2026-04-01"


class StructureIn(BaseModel):
    company_id: int = 1
    name: str
    code: str
    country_code: str = "IN"
    state_name: str = "Karnataka"
    pay_frequency: str = "monthly"
    structure_basis: str = "gross"
    effective_from: str = "2026-04-01"
    effective_to: str = ""
    description: str = ""
    status: str = "active"
    lines: Optional[List[StructureLineIn]] = None


class RuleConditionIn(BaseModel):
    logic_op: str = "AND"
    left_operand: str
    operator: str
    right_value: str = ""


class RuleIn(BaseModel):
    company_id: int = 1
    name: str
    code: str
    description: str = ""
    category: str = "earning"
    category_id: Optional[int] = None
    category_code: str = ""
    component_id: Optional[int] = None
    structure_id: Optional[int] = None
    structure_ids: Optional[List[int]] = None
    parent_rule_id: Optional[int] = None
    country_code: str = "IN"
    sequence: int = 10
    is_active: bool = True
    appears_on_payslip: bool = True
    display_policy: str = "always"
    contributes_to_employer_cost: bool = False
    view_on_employer_cost_dashboard: bool = False
    view_on_payroll_reporting: bool = True
    effective_from: str = "2026-04-01"
    effective_to: str = ""
    calc_method: str = "fixed"
    base_component_code: str = ""
    percentage: float = 0.0
    fixed_amount: float = 0.0
    formula_expr: str = ""
    statutory_type: str = ""
    is_prorated: bool = True
    rounding_mode: str = "nearest_rupee"
    # Odoo Conditions
    condition_select: str = "none"
    condition_range: str = "contract.wage"
    condition_range_min: float = 0.0
    condition_range_max: float = 0.0
    condition_other_input_code: str = ""
    condition_python: str = "result = True"
    input_usage: str = "payslip"
    input_section: str = "Inputs"
    input_unit: str = "monetary"
    input_description: str = ""
    input_default_value: float = 0.0
    input_suffix: str = ""
    depends_on_rule_id: Optional[int] = None
    # Odoo Computation
    amount_select: str = "legacy"
    quantity_expr: str = "1.0"
    amount_fix: float = 0.0
    amount_percentage_base: str = "contract.wage"
    amount_percentage: float = 100.0
    amount_other_input_code: str = ""
    amount_python_compute: str = "result = 0.0\nresult_qty = 1.0\nresult_rate = 100.0"
    # Company Contribution
    partner_name: str = ""
    is_employer_contribution: bool = False
    contribution_type: str = ""
    contribution_description: str = ""
    # Description & Display
    internal_description: str = ""
    calculation_explanation: str = ""
    payslip_description: str = ""
    internal_notes: str = ""
    display_color: str = "#0F172A"
    is_title_only: bool = False
    is_indented: bool = False
    space_above: bool = False
    is_bold: bool = False
    is_underline: bool = False
    is_italic: bool = False
    # Accounting
    debit_account: str = ""
    credit_account: str = ""
    analytic_account: str = ""
    split_on_names: bool = False
    exclude_from_net: bool = False
    set_employee_on_account_line: bool = False
    conditions: Optional[List[RuleConditionIn]] = None


class FormulaValidateIn(BaseModel):
    company_id: int = 1
    formula_expr: str = ""
    rule_code: str = "CUSTOM"
    amount_select: str = "legacy"
    condition_select: str = "none"
    condition_range: str = ""
    condition_python: str = ""
    amount_percentage_base: str = ""
    quantity_expr: str = "1.0"
    structure_id: Optional[int] = None
    sequence: Optional[int] = None
    employee_id: Optional[int] = None
    period_id: Optional[int] = None


class RuleCategoryIn(BaseModel):
    company_id: int = 1
    name: str
    code: str
    parent_id: Optional[int] = None
    country_code: str = "IN"
    category_type: str = "earning"
    sequence: int = 10
    description: str = ""
    is_active: bool = True


class RuleParameterIn(BaseModel):
    company_id: int = 1
    code: str
    name: str
    param_value: float = 0.0
    effective_from: str = "2026-04-01"
    effective_to: str = ""


class SalaryInputTypeIn(BaseModel):
    company_id: int = 1
    name: str
    code: str
    description: str = ""
    input_type: str = "earning"
    unit: str = "monetary"
    input_usage: str = "payslip"
    default_amount: float = 0.0
    suffix: str = ""
    is_recurring: bool = False
    is_active: bool = True


class EmployeeRuleInputIn(BaseModel):
    company_id: int = 1
    employee_id: int
    contract_id: Optional[int] = None
    input_type_id: Optional[int] = None
    input_code: str
    amount: float = 0.0
    is_recurring: bool = True
    period_id: Optional[int] = None
    description: str = ""
    is_active: bool = True


class StructureRuleAssignIn(BaseModel):
    rule_id: Optional[int] = None
    sequence: Optional[int] = None


class StructureRuleSequenceItem(BaseModel):
    rule_id: int
    sequence: int


class StructureRuleSequenceIn(BaseModel):
    items: List[StructureRuleSequenceItem]


class RuleTestIn(BaseModel):
    company_id: int = 1
    employee_id: Optional[int] = None
    period_id: Optional[int] = None
    structure_id: Optional[int] = None
    rule_id: Optional[int] = None
    rule: Optional[RuleIn] = None
    extra_inputs: Optional[Dict[str, float]] = None


class RuleImportIn(BaseModel):
    company_id: int = 1
    rules: List[RuleIn]


class RulesSettingsIn(BaseModel):
    default_rounding_mode: str = "nearest_rupee"
    enable_python_sandbox: bool = True
    auto_accumulate_categories: bool = True
    strict_sequence_dependency: bool = True
    show_zero_lines_on_pdf: bool = True
    company_display_name: str = ""
    company_logo_data_url: str = ""
    company_address: str = ""
    hr_email: str = "hr@nexushrms.com"
    company_website: str = "www.nexushrms.com"
    default_payment_mode: str = "Bank Transfer"
    signatory_title: str = "Authorized Signatory"
    signatory_subtitle: str = "HR Department"
    signature_data_url: str = ""
    slip_notes: List[str] = [
        "This is a computer-generated salary slip and does not require a signature.",
        "All amounts are in Indian Rupees (INR).",
        "For any queries, please contact the HR department.",
    ]
    sync_company_master: bool = True


class BrandingSettingsIn(BaseModel):
    company_id: int = 1
    company_display_name: str = ""
    company_logo_data_url: str = ""
    company_address: str = ""
    hr_email: str = "hr@nexushrms.com"
    company_website: str = "www.nexushrms.com"
    default_payment_mode: str = "Bank Transfer"
    signatory_title: str = "Authorized Signatory"
    signatory_subtitle: str = "HR Department"
    signature_data_url: str = ""
    slip_notes: List[str] = [
        "This is a computer-generated salary slip and does not require a signature.",
        "All amounts are in Indian Rupees (INR).",
        "For any queries, please contact the HR department.",
    ]
    show_zero_lines_on_pdf: bool = True
    sync_company_master: bool = True


class RulePreviewIn(BaseModel):
    company_id: int = 1
    structure_id: Optional[int] = None
    monthly_gross_target: float = 50000.0
    annual_ctc: float = 600000.0
    present_days: float = 22.0
    scheduled_days: float = 22.0
    unpaid_leave_days: float = 0.0
    overtime_hours: float = 0.0
    overtime_hourly_rate: float = 500.0
    pf_applicable: bool = True
    esi_applicable: bool = True
    pt_applicable: bool = True
    tds_applicable: bool = True
    state_name: str = "Karnataka"
    tax_regime: str = "new_regime"
    formula_expr: Optional[str] = None


class OverrideIn(BaseModel):
    component_id: int
    override_amount: float


class EmployeeSalaryIn(BaseModel):
    company_id: int = 1
    employee_id: int
    structure_id: int
    annual_ctc: float = 0.0
    monthly_gross_target: float = 50000.0
    daily_rate: float = 0.0
    hourly_rate: float = 0.0
    overtime_hourly_rate: float = 500.0
    pf_applicable: bool = True
    esi_applicable: bool = False
    pt_applicable: bool = True
    tds_applicable: bool = True
    lwf_applicable: bool = False
    tax_regime: str = "new_regime"
    state_name: str = "Karnataka"
    uan_number: str = ""
    pan_number: str = ""
    proration_policy: str = "working_days"
    effective_from: str = "2026-04-01"
    effective_to: str = ""
    overrides: Optional[List[OverrideIn]] = None


class SalaryRevisionIn(BaseModel):
    structure_id: Optional[int] = None
    new_gross: float
    new_ctc: Optional[float] = None
    effective_date: str
    reason: str = "Annual Revision"
    pf_applicable: Optional[bool] = None
    esi_applicable: Optional[bool] = None
    pt_applicable: Optional[bool] = None
    tds_applicable: Optional[bool] = None
    overrides: Optional[List[OverrideIn]] = None


class StatutorySlabIn(BaseModel):
    min_wage: float = 0.0
    max_wage: Optional[float] = None
    rate_pct: float = 0.0
    fixed_amount: float = 0.0
    notes: str = ""


class StatutoryIn(BaseModel):
    company_id: int = 1
    country_code: str = "IN"
    statutory_type: str
    state_name: str = "ALL"
    employee_category: str = "ALL"
    wage_basis: str = "BASIC"
    percentage: float = 0.0
    wage_ceiling: float = 0.0
    enforce_ceiling: bool = True
    min_amount: float = 0.0
    max_amount: float = 0.0
    financial_year: str = "2026-27"
    tax_regime: str = "new_regime"
    effective_from: str = "2026-04-01"
    effective_to: str = "2027-03-31"
    is_active: bool = True
    slabs: Optional[List[StatutorySlabIn]] = None


class PeriodIn(BaseModel):
    company_id: int = 1
    name: str
    period_code: str
    year: int
    month: int
    date_start: str
    date_end: str
    calendar_days: int = 30
    scheduled_working_days: float = 22.0
    proration_policy: str = "working_days"
    deadline_date: str = ""
    applicable_department: str = "ALL"
    description: str = ""


class RunCreateIn(BaseModel):
    company_id: int = 1
    period_id: int
    department_filter: str = "ALL"
    location_filter: str = "ALL"
    category_filter: str = "ALL"
    notes: str = ""


class RunActionIn(BaseModel):
    comments: str = ""
    payment_reference: str = ""


class AdjustmentIn(BaseModel):
    company_id: int = 1
    employee_id: int
    period_id: int
    reference_payslip_id: Optional[int] = None
    adjustment_type: str = "bonus"
    component_code: str = "BONUS"
    amount: float
    reason: str = ""
    description: str = ""
    attachment_name: str = ""
    attachment_data: str = ""
