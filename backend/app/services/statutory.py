"""
Multi-Country Statutory & Automatic Country Configuration Engine
Covers India (IN), Oman (OM), Saudi Arabia (SA), and United Arab Emirates (AE)
per Project Quotation v1.3 & Odoo 19 HR Work Entry / Localization patterns.
"""
import json


COUNTRY_TEMPLATES = {
    "IN": {
        "country_name": "India",
        "currency": "INR",
        "timezone": "Asia/Kolkata",
        "id_label": "Aadhaar / PAN",
        "leave_types": [
            {"name": "Privilege / Annual Leave", "max_leaves": 18, "carry_forward": True, "encashable": True, "is_optional_holiday": False},
            {"name": "Sick / Casual Leave", "max_leaves": 12, "carry_forward": False, "encashable": False, "is_optional_holiday": False},
            {"name": "Optional Festival Holiday (l10n_in)", "max_leaves": 3, "carry_forward": False, "encashable": False, "is_optional_holiday": True},
            {"name": "Maternity Leave (26 Weeks)", "max_leaves": 182, "carry_forward": False, "encashable": False, "is_optional_holiday": False},
        ],
        "statutory_rules": {
            "epf_employee_rate": 0.12,
            "epf_employer_rate": 0.12,
            "epf_wage_ceiling": 15000,
            "esi_employee_rate": 0.0075,
            "esi_employer_rate": 0.0325,
            "esi_gross_ceiling": 21000,
            "professional_tax": 200,
            "lwf_employee": 20,
            "gratuity_formula": "15/26 * last_basic * years_of_service",
        },
    },
    "OM": {
        "country_name": "Oman",
        "currency": "OMR",
        "timezone": "Asia/Muscat",
        "id_label": "Oman Civil ID / Resident Card",
        "leave_types": [
            {"name": "Annual Leave (30 Days)", "max_leaves": 30, "carry_forward": True, "encashable": True, "is_optional_holiday": False},
            {"name": "Sick Leave (SPF)", "max_leaves": 15, "carry_forward": False, "encashable": False, "is_optional_holiday": False},
            {"name": "Emergency / Special Leave", "max_leaves": 6, "carry_forward": False, "encashable": False, "is_optional_holiday": False},
        ],
        "statutory_rules": {
            "spf_omani_employee_rate": 0.08,
            "spf_omani_employer_rate": 0.115,
            "spf_expat_savings_employer": 0.01,
            "wps_required": True,
            "eosb_formula": "15 days/yr (first 3 yrs) + 30 days/yr thereafter",
        },
    },
    "SA": {
        "country_name": "Saudi Arabia",
        "currency": "SAR",
        "timezone": "Asia/Riyadh",
        "id_label": "National ID / Iqama",
        "leave_types": [
            {"name": "Annual Leave (Saudi Labor Law)", "max_leaves": 21, "carry_forward": True, "encashable": True, "is_optional_holiday": False},
            {"name": "Sick Leave (120 Days Tiered)", "max_leaves": 30, "carry_forward": False, "encashable": False, "is_optional_holiday": False},
            {"name": "Hajj Leave", "max_leaves": 15, "carry_forward": False, "encashable": False, "is_optional_holiday": False},
        ],
        "statutory_rules": {
            "gosi_saudi_employee_rate": 0.0975,  # 9% annuity + 0.75% SANED
            "gosi_saudi_employer_rate": 0.1175,  # 9% annuity + 0.75% SANED + 2% hazard
            "gosi_expat_employer_hazard": 0.02,
            "wps_mudad_qiwa": True,
            "eosb_formula": "0.5 month/yr (first 5 yrs) + 1 month/yr thereafter",
        },
    },
    "AE": {
        "country_name": "United Arab Emirates",
        "currency": "AED",
        "timezone": "Asia/Dubai",
        "id_label": "Emirates ID",
        "leave_types": [
            {"name": "Annual Leave (UAE Labor Law)", "max_leaves": 30, "carry_forward": True, "encashable": True, "is_optional_holiday": False},
            {"name": "Sick Leave (45 Days)", "max_leaves": 15, "carry_forward": False, "encashable": False, "is_optional_holiday": False},
            {"name": "Parental Leave", "max_leaves": 5, "carry_forward": False, "encashable": False, "is_optional_holiday": False},
        ],
        "statutory_rules": {
            "gpssa_uae_employee_rate": 0.05,
            "gpssa_uae_employer_rate": 0.15,
            "wps_sif_required": True,
            "eosb_formula": "21 days/yr (first 5 yrs) + 30 days/yr thereafter",
        },
    },
}


def compute_country_payroll(
    country_code: str,
    basic_wage: float,
    allowances: float,
    is_national: bool = True,
    overtime_pay: float = 0.0,
    bonus_arrears: float = 0.0,
    unpaid_deduction: float = 0.0,
    loan_recovery: float = 0.0,
):
    gross = max(0.0, basic_wage + allowances + overtime_pay + bonus_arrears - unpaid_deduction)
    emp_stat = 0.0
    emplr_stat = 0.0
    tax_tds = 0.0
    breakdown = {}

    if country_code == "IN":
        epf_base = min(basic_wage, 15000.0)
        epf_emp = round(epf_base * 0.12, 2)
        epf_emplr = round(epf_base * 0.12, 2)
        esi_emp = round(gross * 0.0075, 2) if gross <= 21000 else 0.0
        esi_emplr = round(gross * 0.0325, 2) if gross <= 21000 else 0.0
        pt = 200.0 if gross > 15000 else 0.0
        lwf = 20.0
        annual_est = gross * 12
        if annual_est > 1200000:
            tax_tds = round((annual_est - 1200000) * 0.15 / 12, 2)
        elif annual_est > 700000:
            tax_tds = round((annual_est - 700000) * 0.05 / 12, 2)
        emp_stat = round(epf_emp + esi_emp + pt + lwf, 2)
        emplr_stat = round(epf_emplr + esi_emplr, 2)
        breakdown = {
            "EPF Employee (12%)": epf_emp,
            "EPF Employer (12%)": epf_emplr,
            "ESI Employee (0.75%)": esi_emp,
            "ESI Employer (3.25%)": esi_emplr,
            "Professional Tax": pt,
            "Labour Welfare Fund": lwf,
            "Income Tax (TDS)": tax_tds,
        }
    elif country_code == "OM":
        if is_national:
            spf_emp = round(gross * 0.08, 2)
            spf_emplr = round(gross * 0.115, 2)
            emp_stat = spf_emp
            emplr_stat = spf_emplr
            breakdown = {"Oman SPF Employee (8%)": spf_emp, "Oman SPF Employer (11.5%)": spf_emplr}
        else:
            savings = round(basic_wage * 0.01, 2)
            emplr_stat = savings
            breakdown = {"Expat Savings Scheme (Employer 1%)": savings}
    elif country_code == "SA":
        if is_national:
            gosi_emp = round(gross * 0.09, 2)
            saned_emp = round(gross * 0.0075, 2)
            gosi_emplr = round(gross * 0.09, 2)
            saned_emplr = round(gross * 0.0075, 2)
            hazard = round(gross * 0.02, 2)
            emp_stat = round(gosi_emp + saned_emp, 2)
            emplr_stat = round(gosi_emplr + saned_emplr + hazard, 2)
            breakdown = {
                "GOSI Annuity Employee (9%)": gosi_emp,
                "SANED Employee (0.75%)": saned_emp,
                "GOSI Annuity Employer (9%)": gosi_emplr,
                "SANED Employer (0.75%)": saned_emplr,
                "Occupational Hazard (2%)": hazard,
            }
        else:
            hazard = round(gross * 0.02, 2)
            emplr_stat = hazard
            breakdown = {"GOSI Occupational Hazard (Employer 2%)": hazard}
    elif country_code == "AE":
        if is_national:
            gpssa_emp = round(gross * 0.05, 2)
            gpssa_emplr = round(gross * 0.15, 2)
            emp_stat = gpssa_emp
            emplr_stat = gpssa_emplr
            breakdown = {"GPSSA UAE National Employee (5%)": gpssa_emp, "GPSSA Employer (15%)": gpssa_emplr}
        else:
            dews = round(basic_wage * 0.0583, 2)
            emplr_stat = dews
            breakdown = {"Expat Gratuity / DEWS Accrual": dews}

    net_salary = round(max(0.0, gross - emp_stat - tax_tds - loan_recovery), 2)
    return {
        "gross": round(gross, 2),
        "employee_statutory": emp_stat,
        "employer_statutory": emplr_stat,
        "tax_tds": tax_tds,
        "net_salary": net_salary,
        "breakdown_json": json.dumps(breakdown),
    }


def compute_eosb(country_code: str, basic_wage: float, years_of_service: float) -> float:
    if country_code == "IN":
        return round((15.0 / 26.0) * basic_wage * years_of_service, 2)
    elif country_code == "OM":
        first = min(years_of_service, 3.0) * (basic_wage / 30.0) * 15.0
        rest = max(0.0, years_of_service - 3.0) * basic_wage
        return round(first + rest, 2)
    elif country_code == "SA":
        first = min(years_of_service, 5.0) * basic_wage * 0.5
        rest = max(0.0, years_of_service - 5.0) * basic_wage
        return round(first + rest, 2)
    elif country_code == "AE":
        first = min(years_of_service, 5.0) * (basic_wage / 30.0) * 21.0
        rest = max(0.0, years_of_service - 5.0) * basic_wage
        return round(first + rest, 2)
    return 0.0
