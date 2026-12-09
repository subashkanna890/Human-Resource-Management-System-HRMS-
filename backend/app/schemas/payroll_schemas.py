from typing import List, Optional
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
    component_id: int
    sequence: int = 10
    is_active: bool = True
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
    conditions: Optional[List[RuleConditionIn]] = None


class FormulaValidateIn(BaseModel):
    company_id: int = 1
    formula_expr: str
    rule_code: str = "CUSTOM"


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
