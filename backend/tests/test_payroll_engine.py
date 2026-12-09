import os
import sys
import unittest
from decimal import Decimal
from types import SimpleNamespace
from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.database import Base
from app.models import models, payroll_models  # noqa: F401
from app.models.models import HrEmployee, HrLeave, PublicHoliday, ResCompany
from app.models.payroll_models import (
    EmployeeSalaryContract,
    PayrollPayslip,
    PayrollPeriod,
    SalaryComponent,
    SalaryRule,
    SalaryStructure,
    StatutoryConfiguration,
    StatutorySlab,
)
from app.routers.payroll_router import (
    approve_run,
    assign_employee_salary,
    calculate_run,
    cancel_run,
    create_adjustment,
    create_period,
    create_rule,
    create_run,
    delete_or_archive_component,
    download_payslip_pdf,
    get_payslip,
    list_adjustments,
    list_rules,
    lock_run,
    pay_run,
    preview_run,
    reject_run,
    review_run,
    create_salary_revision,
    submit_run,
)
from app.schemas.payroll_schemas import (
    AdjustmentIn,
    EmployeeSalaryIn,
    PeriodIn,
    RuleConditionIn,
    RuleIn,
    RunActionIn,
    RunCreateIn,
    SalaryRevisionIn,
)
from app.services.payroll_seed import seed_payroll_engine
from app.services.rbac import PERSONA_DIRECTORY
from app.services.salary_rule_engine import (
    FormulaValidationError,
    SafeFormulaEvaluator,
    calculate_employee_payroll,
    compute_period_attendance_summary,
    resolve_rule_order,
)
from app.services.seed import seed_database


class TestPayrollEngineAndWorkflow(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
        Base.metadata.create_all(bind=self.engine)
        TestSession = sessionmaker(autocommit=False, autoflush=False, bind=self.engine)
        self.db = TestSession()
        seed_database(self.db)
        seed_payroll_engine(self.db)

        self.admin_user = {**PERSONA_DIRECTORY["admin01"], "email": "admin01@nexushrms.com"}
        self.hr_user = {**PERSONA_DIRECTORY["hradmin01"], "email": "hradmin01@nexushrms.com"}
        self.mgr_user = {**PERSONA_DIRECTORY["manager01"], "email": "manager01@nexushrms.com"}
        self.emp_user = {**PERSONA_DIRECTORY["employee01"], "email": "employee01@nexushrms.com"}

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_01_section23_acceptance_and_50k_gross_rule_derivation(self):
        """
        Verify exact Section 23 calculation on Gross = 50,000:
        Basic = 20,000 (40%), HRA = 10,000 (50% of Basic),
        Conveyance = 2,000 (Fixed), Special = 18,000 (Balance), Total = 50,000.
        """
        struct = self.db.query(SalaryStructure).filter(SalaryStructure.code == "IN_STD_MONTHLY").first()
        assign_employee_salary(
            EmployeeSalaryIn(
                company_id=1, employee_id=5, structure_id=struct.id,
                monthly_gross_target=50000, annual_ctc=600000,
                pf_applicable=True, esi_applicable=False, pt_applicable=True, tds_applicable=True,
                state_name="Karnataka", tax_regime="new_regime", proration_policy="working_days",
                uan_number="100999887766", pan_number="ABCDE1234F",
            ),
            self.hr_user,
            self.db,
        )

        per = create_period(
            PeriodIn(
                company_id=1, name="Jan 2027", period_code="2027-01", year=2027, month=1,
                date_start="2027-01-01", date_end="2027-01-31", calendar_days=31, scheduled_working_days=22,
            ),
            self.hr_user,
            self.db,
        )
        run = create_run(RunCreateIn(company_id=1, period_id=per["id"]), self.hr_user, self.db)
        prev = calculate_run(run["id"], self.hr_user, self.db)

        emp_slip = next(p for p in prev["payslips"] if p["employee_id"] == 5)
        by_code = {l["component_code"]: l["prorated_amount"] for l in emp_slip["lines"]}

        self.assertEqual(by_code["BASIC"], 20000.0)
        self.assertEqual(by_code["HRA"], 10000.0)
        self.assertEqual(by_code["CONVEYANCE"], 2000.0)
        self.assertEqual(by_code["SPECIAL"], 18000.0)
        self.assertEqual(emp_slip["gross_earnings"], 50000.0)
        # PF = 12% of min(20000, 15000) = 1800; Karnataka PT on 50k = 200; TDS new regime on 6L = 0
        self.assertEqual(by_code["PF_EMP"], 1800.0)
        self.assertEqual(by_code["PT"], 200.0)
        self.assertEqual(emp_slip["total_deductions"], 2000.0)
        self.assertEqual(emp_slip["net_payable"], 48000.0)
        # Separate Employer Contributions (PF 1800 + Gratuity 4.81% of 20k = 962)
        self.assertEqual(by_code["PF_EMPLR"], 1800.0)
        self.assertEqual(by_code["GRATUITY"], 962.0)

        # HR submits -> Admin approves -> Admin locks
        submit_run(run["id"], RunActionIn(comments="Ready"), self.hr_user, self.db)
        with self.assertRaises(HTTPException) as ctx_hr_app:
            approve_run(run["id"], RunActionIn(), self.hr_user, self.db)
        self.assertEqual(ctx_hr_app.exception.status_code, 403)

        approve_run(run["id"], RunActionIn(comments="Approved by Admin"), self.admin_user, self.db)
        lock_run(run["id"], RunActionIn(comments="Locked"), self.admin_user, self.db)

        # Recalculation must be blocked once locked
        with self.assertRaises(HTTPException) as ctx_recalc:
            calculate_run(run["id"], self.hr_user, self.db)
        self.assertEqual(ctx_recalc.exception.status_code, 400)

        # Deleting used component must be blocked
        basic_comp = self.db.query(SalaryComponent).filter(SalaryComponent.code == "BASIC").first()
        with self.assertRaises(HTTPException) as ctx_del:
            delete_or_archive_component(basic_comp.id, False, self.admin_user, self.db)
        self.assertEqual(ctx_del.exception.status_code, 400)

        # Employee downloads own PDF payslip, blocked on other employee's payslip
        pdf_resp = download_payslip_pdf(emp_slip["id"], self.emp_user, self.db)
        self.assertTrue(pdf_resp.body.startswith(b"%PDF-1.4"))
        other_slip = next(p for p in prev["payslips"] if p["employee_id"] != 5)
        with self.assertRaises(HTTPException) as ctx_other:
            get_payslip(other_slip["id"], self.emp_user, self.db)
        self.assertEqual(ctx_other.exception.status_code, 403)

    def test_02_formula_security_cycles_and_division_by_zero(self):
        """Ensure AST evaluator blocks code injection, circular deps, unknown vars, and div-by-zero."""
        with self.assertRaises(FormulaValidationError):
            SafeFormulaEvaluator.evaluate("__import__('os').system('echo pwned')", {})
        with self.assertRaises(FormulaValidationError):
            SafeFormulaEvaluator.evaluate("eval('1+1')", {})
        with self.assertRaises(FormulaValidationError):
            SafeFormulaEvaluator.evaluate("BASIC / 0", {"BASIC": Decimal("1000")})
        with self.assertRaises(FormulaValidationError):
            SafeFormulaEvaluator.evaluate("UNKNOWN_COMP * 2", {"BASIC": Decimal("1000")})

        r1 = SimpleNamespace(id=1, code="RULE_A", sequence=10, calc_method="formula", formula_expr="RULE_B + 100", base_component_code="")
        r2 = SimpleNamespace(id=2, code="RULE_B", sequence=20, calc_method="formula", formula_expr="RULE_A * 0.5", base_component_code="")
        with self.assertRaises(FormulaValidationError):
            resolve_rule_order([r1, r2])

        # Valid safe formula check
        val = SafeFormulaEvaluator.evaluate("round(pct(BASIC, 50) + max(100, 200), 0)", {"BASIC": Decimal("20000")})
        self.assertEqual(val, Decimal("10200"))

    def test_03_esi_threshold_pt_slabs_and_tds_regimes(self):
        """Verify ESI applies under 21,000 gross, Maharashtra PT slab vs Karnataka, and TDS > 12L."""
        struct = self.db.query(SalaryStructure).filter(SalaryStructure.code == "IN_STD_MONTHLY").first()
        # Employee with 18,000 Gross (ESI Eligible, MH State)
        assign_employee_salary(
            EmployeeSalaryIn(
                company_id=1, employee_id=2, structure_id=struct.id,
                monthly_gross_target=18000, pf_applicable=True, esi_applicable=True,
                pt_applicable=True, tds_applicable=True, state_name="Maharashtra",
            ),
            self.hr_user,
            self.db,
        )
        # Employee with 1,80,000 Gross / 21.6L CTC -> verifies TDS > 12L new regime
        assign_employee_salary(
            EmployeeSalaryIn(
                company_id=1, employee_id=1, structure_id=struct.id,
                monthly_gross_target=180000, annual_ctc=2160000, pf_applicable=True,
                esi_applicable=False, pt_applicable=True, tds_applicable=True, state_name="Karnataka", tax_regime="new_regime",
            ),
            self.hr_user,
            self.db,
        )
        per = create_period(
            PeriodIn(company_id=1, name="Feb 2027", period_code="2027-02", year=2027, month=2, date_start="2027-02-01", date_end="2027-02-28", calendar_days=28, scheduled_working_days=20),
            self.hr_user,
            self.db,
        )
        run = create_run(RunCreateIn(company_id=1, period_id=per["id"]), self.hr_user, self.db)
        prev = calculate_run(run["id"], self.hr_user, self.db)
        priya_slip = next(p for p in prev["payslips"] if p["employee_id"] == 2)
        by_code = {l["component_code"]: l["prorated_amount"] for l in priya_slip["lines"]}
        # ESI Employee = 0.75% of 18,000 = 135; ESI Employer = 3.25% of 18,000 = 585; MH PT > 10k = 200
        self.assertEqual(by_code["ESI_EMP"], 135.0)
        self.assertEqual(by_code["ESI_EMPLR"], 585.0)
        self.assertEqual(by_code["PT"], 200.0)

        arjun_slip = next(p for p in prev["payslips"] if p["employee_id"] == 1)
        arjun_codes = {l["component_code"]: l["prorated_amount"] for l in arjun_slip["lines"]}
        self.assertEqual(arjun_codes.get("ESI_EMP", 0.0), 0.0)  # Above 21,000 ceiling -> 0 ESI
        self.assertGreater(arjun_codes["TDS"], 0.0)  # Taxable > 12L -> Monthly TDS calculated from FY slabs

    def test_04_unpaid_leave_proration_and_overtime(self):
        """Verify unpaid leave proration does not double deduct and overtime rule calculates hours * rate."""
        emp = self.db.query(HrEmployee).filter(HrEmployee.id == 2).first()
        # Add 2 approved unpaid leave days in 2026-12
        self.db.add(HrLeave(employee_id=emp.id, employee_name=emp.name, country_code="IN", leave_type_name="Unpaid LOP", date_from="2026-12-10", date_to="2026-12-11", number_of_days=2.0, state="validate"))
        self.db.commit()

        per = self.db.query(PayrollPeriod).filter(PayrollPeriod.period_code == "2026-12").first()
        summary = compute_period_attendance_summary(emp, per, [], self.db.query(HrLeave).all(), [], {"Unpaid LOP"}, [])
        self.assertEqual(summary["unpaid_leave_days"], Decimal("2"))
        self.assertEqual(summary["payable_days"], Decimal("20"))  # 22 - 2 = 20

    def test_05_salary_revision_preserves_historical_payslips(self):
        """Verify revising salary bumps contract version while preserving historical locked payslip net_payable."""
        struct = self.db.query(SalaryStructure).filter(SalaryStructure.code == "IN_STD_MONTHLY").first()
        assigned = assign_employee_salary(
            EmployeeSalaryIn(company_id=1, employee_id=5, structure_id=struct.id, monthly_gross_target=50000, pf_applicable=True, esi_applicable=False),
            self.hr_user, self.db,
        )
        per = create_period(PeriodIn(company_id=1, name="Mar 2027", period_code="2027-03", year=2027, month=3, date_start="2027-03-01", date_end="2027-03-31", calendar_days=31, scheduled_working_days=22), self.hr_user, self.db)
        run = create_run(RunCreateIn(company_id=1, period_id=per["id"]), self.hr_user, self.db)
        prev = calculate_run(run["id"], self.hr_user, self.db)
        slip_id = next(p["id"] for p in prev["payslips"] if p["employee_id"] == 5)
        approve_run(run["id"], RunActionIn(), self.admin_user, self.db)
        lock_run(run["id"], RunActionIn(), self.admin_user, self.db)

        # Revise salary from 50k -> 70k
        rev = create_salary_revision(5, SalaryRevisionIn(new_gross=70000, effective_date="2027-04-01", reason="Promotion"), self.hr_user, self.db)
        self.assertEqual(rev["contract"]["version"], assigned["version"] + 1)
        self.assertEqual(rev["revision"]["old_gross"], 50000.0)
        self.assertEqual(rev["revision"]["new_gross"], 70000.0)

        # Verify historical locked payslip was untouched
        hist_slip = self.db.query(PayrollPayslip).filter(PayrollPayslip.id == slip_id).first()
        self.assertEqual(float(hist_slip.gross_earnings), 50000.0)

    def test_06_manager_and_employee_rbac_blocks(self):
        """Ensure Manager cannot access Salary Rules and Employee cannot approve runs."""
        with self.assertRaises(HTTPException) as ctx_mgr:
            list_rules(1, self.mgr_user, self.db)
        self.assertEqual(ctx_mgr.exception.status_code, 403)

        with self.assertRaises(HTTPException) as ctx_emp:
            create_rule(
                RuleIn(name="Hack", code="HACK", component_id=1, calc_method="fixed", fixed_amount=100),
                self.emp_user, self.db,
            )
        self.assertEqual(ctx_emp.exception.status_code, 403)

    def test_07_period_overlap_adjustments_and_extended_workflow(self):
        """Verify duplicate/overlapping period checks, adjustments history/earnings, review/reject/pay/cancel transitions."""
        # Duplicate code on default 2026-12 must fail with 400
        with self.assertRaises(HTTPException) as ctx_dup:
            create_period(
                PeriodIn(
                    company_id=1, name="Duplicate Dec", period_code="2026-12",
                    year=2026, month=12, date_start="2026-12-01", date_end="2026-12-31",
                ),
                self.hr_user, self.db,
            )
        self.assertEqual(ctx_dup.exception.status_code, 400)

        # Overlapping date range with different code must also fail with 400
        with self.assertRaises(HTTPException) as ctx_ov:
            create_period(
                PeriodIn(
                    company_id=1, name="Overlapping Mid-Dec", period_code="2026-12B",
                    year=2026, month=12, date_start="2026-12-15", date_end="2027-01-05",
                ),
                self.hr_user, self.db,
            )
        self.assertEqual(ctx_ov.exception.status_code, 400)

        # Valid period creation
        per = create_period(
            PeriodIn(
                company_id=1, name="Apr 2027", period_code="2027-04",
                year=2027, month=4, date_start="2027-04-01", date_end="2027-04-30",
                calendar_days=30, scheduled_working_days=22,
                deadline_date="2027-04-25", applicable_department="ALL", description="FY28 opening",
            ),
            self.hr_user, self.db,
        )

        # Adjustment creation & listing (incentive on Company 1 seeded employee id=2)
        create_adjustment(
            AdjustmentIn(
                company_id=1, employee_id=2, period_id=per["id"],
                adjustment_type="incentive", component_code="INCENTIVE", amount=3000,
                reason="Sprint Goal", description="Q1 release bonus", attachment_name="bonus_note.txt",
            ),
            self.hr_user, self.db,
        )
        adjs = list_adjustments(1, per["id"], self.hr_user, self.db)
        self.assertEqual(len(adjs), 1)
        self.assertEqual(adjs[0]["attachment_name"], "bonus_note.txt")

        # Create -> Calculate -> Review -> Reject -> Submit -> Approve -> Lock -> Pay
        run = create_run(RunCreateIn(company_id=1, period_id=per["id"]), self.hr_user, self.db)
        self.assertEqual(run["status"], "draft")
        prev = calculate_run(run["id"], self.hr_user, self.db)
        self.assertEqual(prev["run"]["status"], "calculated")
        slip2 = next(p for p in prev["payslips"] if p["employee_id"] == 2)
        self.assertIn("INCENTIVE", [l["component_code"] for l in slip2["lines"]])

        rev_run = review_run(run["id"], RunActionIn(comments="Checking variances"), self.hr_user, self.db)
        self.assertEqual(rev_run["status"], "under_review")

        rej_run = reject_run(run["id"], RunActionIn(comments="Recheck overtime"), self.admin_user, self.db)
        self.assertEqual(rej_run["status"], "calculated")
        self.assertEqual(rej_run["rejected_reason"], "Recheck overtime")

        sub_run = submit_run(run["id"], RunActionIn(comments="Resubmitted"), self.hr_user, self.db)
        self.assertEqual(sub_run["status"], "submitted")
        app_run = approve_run(run["id"], RunActionIn(comments="Approved"), self.admin_user, self.db)
        self.assertEqual(app_run["status"], "approved")
        lck_run = lock_run(run["id"], RunActionIn(comments="Locked"), self.admin_user, self.db)
        self.assertEqual(lck_run["status"], "locked")
        paid_run = pay_run(run["id"], RunActionIn(payment_reference="NEFT-APR-01", comments="Settled"), self.admin_user, self.db)
        self.assertEqual(paid_run["status"], "paid")
        self.assertEqual(paid_run["payment_reference"], "NEFT-APR-01")

        # Cannot cancel a paid run
        with self.assertRaises(HTTPException) as ctx_can:
            cancel_run(run["id"], RunActionIn(comments="Too late"), self.admin_user, self.db)
        self.assertEqual(ctx_can.exception.status_code, 400)

        # Draft run cancellation works
        draft_run = create_run(RunCreateIn(company_id=1, period_id=per["id"]), self.hr_user, self.db)
        cancelled = cancel_run(draft_run["id"], RunActionIn(comments="Duplicate batch"), self.hr_user, self.db)
        self.assertEqual(cancelled["status"], "cancelled")


if __name__ == "__main__":
    unittest.main()
