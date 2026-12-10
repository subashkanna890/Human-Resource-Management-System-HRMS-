import base64
import os
import struct
import sys
import unittest
import zlib
from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.database import Base
from app.models import models, payroll_models  # noqa: F401
from app.models.models import ResCompany
from app.models.payroll_models import (
    PayrollAdjustment,
    PayrollPayslipLine,
    PayrollPeriod,
    SalaryRule,
    SalaryRuleCategory,
    SalaryStructure,
)
from app.routers.payroll_router import (
    approve_run,
    assign_employee_salary,
    calculate_run,
    create_adjustment,
    create_period,
    create_rule,
    create_run,
    download_payslip_pdf,
    get_branding_settings,
    get_salary_rules_settings,
    lock_run,
    update_branding_settings,
    update_rule,
    update_salary_rules_settings,
    validate_formula,
)
from app.schemas.payroll_schemas import (
    AdjustmentIn,
    BrandingSettingsIn,
    EmployeeSalaryIn,
    FormulaValidateIn,
    PeriodIn,
    RuleIn,
    RulesSettingsIn,
    RunActionIn,
    RunCreateIn,
    StructureIn,
)
from app.routers.payroll_router import create_structure
from app.services.payroll_seed import seed_odoo_payroll_metadata, seed_payroll_engine
from app.services.pdf_export import _parse_png_to_pdf_image
from app.services.rbac import PERSONA_DIRECTORY, upgrade_rbac_for_payroll
from app.services.salary_category_service import FormulaValidationError
from app.services.salary_rule_computation_service import SafeOdooScriptEvaluator
from app.services.salary_rule_service import preview_or_test_rule
from app.services.seed import seed_database


class TestOdooSalaryRulesEngine(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
        Base.metadata.create_all(bind=self.engine)
        TestSession = sessionmaker(autocommit=False, autoflush=False, bind=self.engine)
        self.db = TestSession()
        seed_database(self.db)
        seed_payroll_engine(self.db)
        seed_odoo_payroll_metadata(self.db)
        upgrade_rbac_for_payroll(self.db)

        self.admin_user = {**PERSONA_DIRECTORY["admin01"], "email": "admin01@nexushrms.com"}
        self.hr_user = {**PERSONA_DIRECTORY["hradmin01"], "email": "hradmin01@nexushrms.com"}
        self.mgr_user = {**PERSONA_DIRECTORY["manager01"], "email": "manager01@nexushrms.com"}
        self.emp_user = {**PERSONA_DIRECTORY["employee01"], "email": "employee01@nexushrms.com"}

        # Create clean blank structure for isolated Odoo equation tests
        st = create_structure(
            StructureIn(
                company_id=1,
                name="Odoo Clean Test Structure",
                code="ODOO_CLEAN_TEST",
                country_code="IN",
                state_name="Karnataka",
            ),
            self.hr_user,
            self.db,
        )
        self.struct_id = st["id"]
        # Assign employee 2 (Priya Nair) to this isolated structure for deterministic test preview
        assign_employee_salary(
            EmployeeSalaryIn(
                company_id=1,
                employee_id=2,
                structure_id=self.struct_id,
                monthly_gross_target=50000,
                annual_ctc=600000,
                pf_applicable=True,
                esi_applicable=False,
                pt_applicable=True,
                tds_applicable=True,
            ),
            self.hr_user,
            self.db,
        )
        self.per = create_period(
            PeriodIn(
                company_id=1, name="May 2027", period_code="2027-05",
                year=2027, month=5, date_start="2027-05-01", date_end="2027-05-31",
                calendar_days=31, scheduled_working_days=20,
            ),
            self.hr_user,
            self.db,
        )

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_01_to_09_odoo_equations_categories_conditions_inputs_worked_days_and_sequence(self):
        # TEST 1 - Fixed Amount (2000 * 1 * 100% = 2000)
        r_conv = create_rule(
            RuleIn(
                company_id=1, name="Test Conveyance", code="T_CONV",
                category_code="ALLOWANCE", structure_ids=[self.struct_id], sequence=30,
                amount_select="fix", amount_fix=2000, quantity_expr="1.0",
            ),
            self.hr_user,
            self.db,
        )

        # TEST 2 & 5 Setup - Basic Fixed 20,000 (seq 10) & HRA 50% of rules.T_BASIC (seq 20) -> ₹10,000
        r_basic = create_rule(
            RuleIn(
                company_id=1, name="Test Basic", code="T_BASIC",
                category_code="BASIC", structure_ids=[self.struct_id], sequence=10,
                amount_select="fix", amount_fix=20000, quantity_expr="1.0",
            ),
            self.hr_user,
            self.db,
        )
        r_hra = create_rule(
            RuleIn(
                company_id=1, name="Test HRA", code="T_HRA",
                category_code="ALLOWANCE", structure_ids=[self.struct_id], sequence=20,
                amount_select="percentage", amount_percentage_base="rules.T_BASIC",
                quantity_expr="1.0", amount_percentage=50.0,
            ),
            self.hr_user,
            self.db,
        )

        # TEST 3 - Quantity (500 * 20 days * 100% = 10,000)
        r_qty = create_rule(
            RuleIn(
                company_id=1, name="Test Daily Qty", code="T_QTY",
                category_code="ALLOWANCE", structure_ids=[self.struct_id], sequence=35,
                amount_select="fix", amount_fix=500, quantity_expr="20",
            ),
            self.hr_user,
            self.db,
        )

        # TEST 4 - Rate (20,000 * 1 * 50% = 10,000)
        r_rate = create_rule(
            RuleIn(
                company_id=1, name="Test Rate 50pct", code="T_RATE",
                category_code="ALLOWANCE", structure_ids=[self.struct_id], sequence=40,
                amount_select="percentage", amount_percentage_base="20000",
                quantity_expr="1.0", amount_percentage=50.0,
            ),
            self.hr_user,
            self.db,
        )

        # TEST 6 - Condition (Executes only when employee.pf_applicable is True AND range check passes)
        r_cond_pass = create_rule(
            RuleIn(
                company_id=1, name="PF Condition True", code="T_COND_OK",
                category_code="EMPLOYEE_DEDUCTION", structure_ids=[self.struct_id], sequence=60,
                condition_select="python", condition_python="result = employee.pf_applicable",
                amount_select="fix", amount_fix=1800,
            ),
            self.hr_user,
            self.db,
        )
        r_cond_skip = create_rule(
            RuleIn(
                company_id=1, name="Skipped High Wage", code="T_COND_NO",
                category_code="BONUS", structure_ids=[self.struct_id], sequence=65,
                condition_select="range", condition_range="contract.wage",
                condition_range_min=0, condition_range_max=25000,
                amount_select="fix", amount_fix=9999,
            ),
            self.hr_user,
            self.db,
        )

        # TEST 7 - Salary Input (BONUS = ₹5,000 via period adjustment without double counting)
        create_adjustment(
            AdjustmentIn(
                company_id=1, employee_id=2, period_id=self.per["id"],
                adjustment_type="bonus", component_code="BONUS", amount=5000, reason="Q2 Bonus",
            ),
            self.hr_user,
            self.db,
        )
        r_input = create_rule(
            RuleIn(
                company_id=1, name="Bonus Input Rule", code="T_BONUS_IN",
                category_code="BONUS", structure_ids=[self.struct_id], sequence=70,
                condition_select="input", condition_other_input_code="BONUS",
                amount_select="input", amount_other_input_code="BONUS",
            ),
            self.hr_user,
            self.db,
        )

        # TEST 8 - Worked Days (1000 * 20 worked days = ₹20,000)
        r_wd = create_rule(
            RuleIn(
                company_id=1, name="Worked Days Pay", code="T_WD",
                category_code="ALLOWANCE", structure_ids=[self.struct_id], sequence=75,
                amount_select="code",
                amount_python_compute="result = 1000\nresult_qty = worked_days.WORK100.number_of_days\nresult_rate = 100.0",
            ),
            self.hr_user,
            self.db,
        )

        # TEST 9 - Sequence Order (RULE_B depends on T_BASIC + T_HRA -> must run at seq 80 > 20)
        r_seq_dep = create_rule(
            RuleIn(
                company_id=1, name="Dependent Sequential Rule", code="T_SEQ_B",
                category_code="ALLOWANCE", structure_ids=[self.struct_id], sequence=80,
                amount_select="code",
                amount_python_compute="result = (result_rules.T_BASIC.total + result_rules.T_HRA.total) * 0.10\nresult_qty = 1\nresult_rate = 100",
            ),
            self.hr_user,
            self.db,
        )

        # Execute full structure via non-mutating test runner on T_SEQ_B (last in sequence = 80)
        target_obj = self.db.query(SalaryRule).filter(SalaryRule.id == r_seq_dep["id"]).first()
        res = preview_or_test_rule(
            db=self.db, company_id=1, employee_id=2, period_id=self.per["id"],
            target_rule=target_obj, structure_id=self.struct_id,
        )
        by_code = {l["rule_code"]: l for l in res["lines"]}

        self.assertEqual(by_code["T_CONV"]["total"], 2000.0)      # TEST 1
        self.assertEqual(by_code["T_BASIC"]["total"], 20000.0)    # TEST 2 base
        self.assertEqual(by_code["T_HRA"]["total"], 10000.0)      # TEST 2
        self.assertEqual(by_code["T_QTY"]["total"], 10000.0)      # TEST 3
        self.assertEqual(by_code["T_RATE"]["total"], 10000.0)     # TEST 4
        self.assertEqual(by_code["T_COND_OK"]["total"], 1800.0)   # TEST 6 True
        self.assertNotIn("T_COND_NO", by_code)                    # TEST 6 False skipped
        self.assertEqual(by_code["T_BONUS_IN"]["total"], 5000.0)  # TEST 7 Single input, zero double count
        self.assertEqual(by_code["T_WD"]["total"], 20000.0)       # TEST 8 Worked days 20 * 1000
        self.assertEqual(by_code["T_SEQ_B"]["total"], 3000.0)     # TEST 9 (20k + 10k) * 10% = 3,000

        # TEST 5 - Verify Category Rollups without double counting:
        # BASIC = 20,000
        # ALLOWANCE = T_HRA(10k) + T_CONV(2k) + T_QTY(10k) + T_RATE(10k) + T_WD(20k) + T_SEQ_B(3k) = 55,000
        # BONUS = 5,000 -> GROSS = 80,000; DEDUCTION = 1,800; NET = 78,200
        self.assertEqual(res["categories"]["BASIC"], 20000.0)
        self.assertEqual(res["categories"]["ALLOWANCE"], 55000.0)
        self.assertEqual(res["categories"]["BONUS"], 5000.0)
        self.assertEqual(res["categories"]["GROSS"], 80000.0)
        self.assertEqual(res["categories"]["DEDUCTION"], 1800.0)
        self.assertEqual(res["categories"]["NET"], 78200.0)

        # Verify sequence dependency warning when a rule has lower sequence than dependency
        out_of_order = create_rule(
            RuleIn(
                company_id=1, name="Early Warning Rule", code="T_EARLY",
                category_code="ALLOWANCE", structure_ids=[self.struct_id], sequence=5,
                amount_select="percentage", amount_percentage_base="rules.T_BASIC",
                amount_percentage=10,
            ),
            self.hr_user,
            self.db,
        )
        self.assertTrue(len(out_of_order.get("validation_warnings", [])) >= 1)

    def test_10_ast_script_security_blocks_unsafe_execution(self):
        with self.assertRaises(FormulaValidationError):
            SafeOdooScriptEvaluator.execute_script("import os\nresult = 1", {})
        with self.assertRaises(FormulaValidationError):
            SafeOdooScriptEvaluator.execute_script("while True:\n    result = 1", {})
        with self.assertRaises(FormulaValidationError):
            SafeOdooScriptEvaluator.evaluate_expr("contract.__class__", {"contract": {}})
        v = validate_formula(
            FormulaValidateIn(
                company_id=1,
                formula_expr="__import__('subprocess').getoutput('whoami')",
                amount_select="code",
            ),
            self.hr_user,
            self.db,
        )
        self.assertFalse(v["valid"])

    def test_11_hr_only_settings_historical_immutability_and_vector_pdf(self):
        # HR-Only Configuration Settings RBAC: hr_admin = 200; employee, manager, system_admin = 403!
        cfg = get_salary_rules_settings(self.hr_user, self.db)
        self.assertIn("hr_email", cfg)

        updated = update_salary_rules_settings(
            RulesSettingsIn(
                company_display_name="Aixo Groups",
                company_address="Kaniyapuram, Kerala - 695301, India",
                hr_email="hr@aixogroups.com",
                company_website="www.aixogroups.com",
            ),
            self.hr_user,
            self.db,
        )
        self.assertEqual(updated["company_display_name"], "Aixo Groups")

        for non_hr in (self.emp_user, self.mgr_user, self.admin_user):
            with self.assertRaises(HTTPException) as ctx:
                get_salary_rules_settings(non_hr, self.db)
            self.assertEqual(ctx.exception.status_code, 403)
            with self.assertRaises(HTTPException) as ctx2:
                update_salary_rules_settings(RulesSettingsIn(company_display_name="Hijack"), non_hr, self.db)
            self.assertEqual(ctx2.exception.status_code, 403)

        # Calculate, Approve, Lock payslip on standard rules in self.struct_id
        r_b = create_rule(
            RuleIn(
                company_id=1, name="Basic Salary", code="P_BASIC",
                category_code="BASIC", structure_ids=[self.struct_id], sequence=10,
                amount_select="fix", amount_fix=35000,
            ),
            self.hr_user,
            self.db,
        )
        r_p = create_rule(
            RuleIn(
                company_id=1, name="Provident Fund (PF)", code="P_PF",
                category_code="EMPLOYEE_DEDUCTION", structure_ids=[self.struct_id], sequence=110,
                amount_select="fix", amount_fix=4200,
            ),
            self.hr_user,
            self.db,
        )
        run = create_run(RunCreateIn(company_id=1, period_id=self.per["id"]), self.hr_user, self.db)
        prev = calculate_run(run["id"], self.hr_user, self.db)
        approve_run(run["id"], RunActionIn(), self.admin_user, self.db)
        lock_run(run["id"], RunActionIn(), self.admin_user, self.db)
        slip = next(p for p in prev["payslips"] if p["employee_id"] == 2)

        # Edit rule afterwards -> historical locked payslip line snapshot MUST remain unchanged (35,000)!
        update_rule(
            r_b["id"],
            RuleIn(
                company_id=1, name="Basic Salary", code="P_BASIC",
                category_code="BASIC", structure_ids=[self.struct_id], sequence=10,
                amount_select="fix", amount_fix=99999,
            ),
            self.hr_user,
            self.db,
        )
        hist_line = self.db.query(PayrollPayslipLine).filter(
            PayrollPayslipLine.payslip_id == slip["id"],
            PayrollPayslipLine.rule_code == "P_BASIC",
        ).first()
        self.assertEqual(float(hist_line.total), 35000.0)

        # Vector PDF contains exact formatted sections & HR branding
        pdf_resp = download_payslip_pdf(slip["id"], self.hr_user, self.db)
        raw_pdf = pdf_resp.body.decode("latin-1", errors="ignore")
        self.assertTrue(pdf_resp.body.startswith(b"%PDF-1.4"))
        self.assertIn("Aixo Groups", raw_pdf)
        self.assertIn("SALARY SLIP", raw_pdf)
        self.assertIn("Total Earnings \\(A\\)", raw_pdf.replace("Total Earnings (A)", "Total Earnings \\(A\\)"))
        self.assertIn("Total Deductions", raw_pdf)
        self.assertIn("Net Payable", raw_pdf)
        self.assertIn("Amount in Words", raw_pdf)
        self.assertIn("Authorized Signatory", raw_pdf)

    def test_12_company_branding_signature_settings_and_pdf_image_embedding(self):
        # Build a valid 2x2 RGBA PNG data URL (filter byte 0 per row)
        def _chunk(ctype: bytes, data: bytes) -> bytes:
            return struct.pack(">I", len(data)) + ctype + data + struct.pack(">I", zlib.crc32(ctype + data) & 0xFFFFFFFF)

        ihdr = struct.pack(">IIBBBBB", 2, 2, 8, 6, 0, 0, 0)
        # 2 scanlines: filter=0 + 2 RGBA pixels per row
        raw_scanlines = b"\x00\x12\x3c\x73\xff\x1e\x66\xb3\xff\x00\x17\x5e\xa8\xff\x20\x40\x80\x80"
        png_bytes = b"\x89PNG\r\n\x1a\n" + _chunk(b"IHDR", ihdr) + _chunk(b"IDAT", zlib.compress(raw_scanlines)) + _chunk(b"IEND", b"")
        png_data_url = "data:image/png;base64," + base64.b64encode(png_bytes).decode("ascii")

        # Build a minimal JPEG header with SOF0 (Baseline DCT 4x2 RGB) data URL
        jpeg_bytes = b"\xff\xd8\xff\xc0\x00\x0b\x08\x00\x02\x00\x04\x03\x01\x11\x00\xff\xd9"
        jpeg_data_url = "data:image/jpeg;base64," + base64.b64encode(jpeg_bytes).decode("ascii")

        # Employee & Manager cannot access /branding-settings
        for blocked in (self.emp_user, self.mgr_user):
            with self.assertRaises(HTTPException) as ctx:
                get_branding_settings(1, blocked, self.db)
            self.assertEqual(ctx.exception.status_code, 403)

        # HR & System Admin can read and edit company name, logo, and signature
        saved = update_branding_settings(
            BrandingSettingsIn(
                company_id=1,
                company_display_name="Orion Global Systems Pvt Ltd",
                company_logo_data_url=png_data_url,
                signature_data_url=jpeg_data_url,
                signatory_title="Director HR",
                signatory_subtitle="Corporate Payroll",
                sync_company_master=True,
            ),
            self.admin_user,
            self.db,
        )
        self.assertEqual(saved["company_display_name"], "Orion Global Systems Pvt Ltd")
        self.assertEqual(saved["company_logo_data_url"], png_data_url)
        self.assertEqual(saved["signature_data_url"], jpeg_data_url)

        # Verify Company Master was synchronized
        comp = self.db.query(ResCompany).filter(ResCompany.id == 1).first()
        self.assertEqual(comp.name, "Orion Global Systems Pvt Ltd")

        # Create simple rule & calculate payslip, then check generated PDF embeds both XObject images
        create_rule(
            RuleIn(
                company_id=1, name="Basic Salary", code="BR_BASIC",
                category_code="BASIC", structure_ids=[self.struct_id], sequence=10,
                amount_select="fix", amount_fix=40000,
            ),
            self.hr_user,
            self.db,
        )
        run = create_run(RunCreateIn(company_id=1, period_id=self.per["id"]), self.hr_user, self.db)
        prev = calculate_run(run["id"], self.hr_user, self.db)
        slip = next(p for p in prev["payslips"] if p["employee_id"] == 2)

        self.assertEqual(slip["payslip_branding"]["company_name"], "Orion Global Systems Pvt Ltd")
        self.assertEqual(slip["payslip_branding"]["company_logo_data_url"], png_data_url)
        self.assertEqual(slip["payslip_branding"]["signature_data_url"], jpeg_data_url)

        pdf_resp = download_payslip_pdf(slip["id"], self.hr_user, self.db)
        raw_pdf = pdf_resp.body.decode("latin-1", errors="ignore")
        self.assertTrue(pdf_resp.body.startswith(b"%PDF-1.4"))
        self.assertIn("Orion Global Systems Pvt Ltd", raw_pdf)
        self.assertIn("Director HR", raw_pdf)
        self.assertIn("/Subtype /Image", raw_pdf)
        self.assertIn("/FlateDecode", raw_pdf)
        self.assertIn("/DCTDecode", raw_pdf)
        self.assertIn("/ImLogo Do", raw_pdf)
        self.assertIn("/ImSig Do", raw_pdf)

    def test_13_logo_whitespace_trim_3section_header_and_approved_snapshot_immutability(self):
        import re

        def _make_padded_rgba_png(w: int, h: int, box: tuple, rgba_fg: tuple) -> str:
            x0, y0, x1, y1 = box
            raw_rows = bytearray()
            for y in range(h):
                raw_rows.append(0)
                for x in range(w):
                    if x0 <= x <= x1 and y0 <= y <= y1:
                        raw_rows.extend(rgba_fg)
                    else:
                        raw_rows.extend((255, 255, 255, 0))

            def _chunk(ctype: bytes, data: bytes) -> bytes:
                return struct.pack(">I", len(data)) + ctype + data + struct.pack(">I", zlib.crc32(ctype + data) & 0xFFFFFFFF)

            ihdr = struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)
            png_bytes = b"\x89PNG\r\n\x1a\n" + _chunk(b"IHDR", ihdr) + _chunk(b"IDAT", zlib.compress(bytes(raw_rows))) + _chunk(b"IEND", b"")
            return "data:image/png;base64," + base64.b64encode(png_bytes).decode("ascii")

        # Padded 200x200 logo with wide wordmark content inside (20,75)->(179,114) = 160x40
        padded_logo = _make_padded_rgba_png(200, 200, (20, 75, 179, 114), (11, 20, 66, 255))
        raw_png = base64.b64decode(padded_logo.split(",", 1)[1])
        parsed = _parse_png_to_pdf_image(raw_png, trim_whitespace=True)
        self.assertIsNotNone(parsed)
        self.assertLess(parsed["width"], 200)
        self.assertLess(parsed["height"], 80)
        self.assertEqual(parsed["width"], 168)   # 160 + 4*2 pad
        self.assertEqual(parsed["height"], 48)   # 40 + 4*2 pad

        logo_b = _make_padded_rgba_png(120, 60, (10, 15, 109, 44), (23, 94, 168, 255))

        # 1. Set Alpha Branding, create rule, calculate + approve + lock Run 1
        update_branding_settings(
            BrandingSettingsIn(
                company_id=1,
                company_display_name="Alpha Corp India Pvt Ltd",
                company_address="MG Road, Bengaluru 560001",
                company_logo_data_url=padded_logo,
                hr_email="hr@alpha.in",
                company_website="www.alpha.in",
                sync_company_master=True,
            ),
            self.hr_user,
            self.db,
        )
        create_rule(
            RuleIn(
                company_id=1, name="Basic Salary", code="SNAP_BASIC",
                category_code="BASIC", structure_ids=[self.struct_id], sequence=10,
                amount_select="fix", amount_fix=50000,
            ),
            self.hr_user,
            self.db,
        )
        run1 = create_run(RunCreateIn(company_id=1, period_id=self.per["id"]), self.hr_user, self.db)
        prev1 = calculate_run(run1["id"], self.hr_user, self.db)
        slip1 = next(p for p in prev1["payslips"] if p["employee_id"] == 2)
        approve_run(run1["id"], RunActionIn(), self.admin_user, self.db)
        lock_run(run1["id"], RunActionIn(), self.admin_user, self.db)

        # Verify large logo rendering (draw_w >= 100pt) & 3-section header text
        pdf1 = download_payslip_pdf(slip1["id"], self.hr_user, self.db).body.decode("latin-1", errors="ignore")
        m = re.search(r"q ([0-9.]+) 0 0 ([0-9.]+) 38\.00 ([0-9.]+) cm /ImLogo Do Q", pdf1)
        self.assertIsNotNone(m)
        self.assertGreaterEqual(float(m.group(1)), 100.0)
        self.assertIn("Alpha Corp India Pvt Ltd", pdf1)
        self.assertIn("MG Road, Bengaluru 560001", pdf1)
        self.assertIn("SALARY SLIP", pdf1)

        # 2. Change branding to Beta Holdings -> approved/locked slip1 must preserve Alpha Corp snapshot!
        update_branding_settings(
            BrandingSettingsIn(
                company_id=1,
                company_display_name="Beta Holdings Ltd",
                company_address="Kochi 682001",
                company_logo_data_url=logo_b,
                hr_email="payroll@beta.in",
                company_website="www.beta.in",
                sync_company_master=True,
            ),
            self.hr_user,
            self.db,
        )
        pdf1_after = download_payslip_pdf(slip1["id"], self.hr_user, self.db).body.decode("latin-1", errors="ignore")
        self.assertIn("Alpha Corp India Pvt Ltd", pdf1_after)
        self.assertNotIn("Beta Holdings Ltd", pdf1_after)

        # 3. Newly created/calculated payslip in new period picks up Beta Holdings Ltd!
        per2 = create_period(
            PeriodIn(
                company_id=1, name="June 2027", period_code="2027-06",
                year=2027, month=6, date_start="2027-06-01", date_end="2027-06-30",
                calendar_days=30, scheduled_working_days=22,
            ),
            self.hr_user,
            self.db,
        )
        run2 = create_run(RunCreateIn(company_id=1, period_id=per2["id"]), self.hr_user, self.db)
        prev2 = calculate_run(run2["id"], self.hr_user, self.db)
        slip2 = next(p for p in prev2["payslips"] if p["employee_id"] == 2)
        pdf2 = download_payslip_pdf(slip2["id"], self.hr_user, self.db).body.decode("latin-1", errors="ignore")
        self.assertIn("Beta Holdings Ltd", pdf2)
        self.assertIn("Kochi 682001", pdf2)


if __name__ == "__main__":
    unittest.main()
