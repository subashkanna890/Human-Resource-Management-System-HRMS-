import os
import sys
import unittest
from datetime import datetime, timedelta, timezone
from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.database import Base
from app.main import (
    BreakOptionPayload,
    EmployeeBreakOverridePayload,
    PunchRequest,
    bootstrap,
    create_employee_break_option,
    delete_employee_break_option,
    get_employee_break_settings,
    punch_attendance,
    update_employee_break_option,
    update_employee_break_overrides,
)
from app.models.models import HrAttendance, HrEmployee
from app.services.payroll_seed import seed_odoo_payroll_metadata, seed_payroll_engine
from app.services.rbac import PERSONA_DIRECTORY, set_json_setting, upgrade_rbac_for_payroll
from app.services.seed import seed_database


class TestEmployeeBreakCheckoutAndSettings(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
        Base.metadata.create_all(bind=self.engine)
        TestSession = sessionmaker(autocommit=False, autoflush=False, bind=self.engine)
        self.db = TestSession()
        seed_database(self.db)
        seed_payroll_engine(self.db)
        seed_odoo_payroll_metadata(self.db)
        upgrade_rbac_for_payroll(self.db)

        self.mgr_user = {**PERSONA_DIRECTORY["manager01"], "email": "manager01@nexushrms.com"}
        self.hr_user = {**PERSONA_DIRECTORY["hradmin01"], "email": "hradmin01@nexushrms.com"}
        self.emp_user = {**PERSONA_DIRECTORY["employee01"], "email": "employee01@nexushrms.com"}
        self.admin_user = {**PERSONA_DIRECTORY["admin01"], "email": "admin01@nexushrms.com"}

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_01_manager_only_create_edit_delete_and_overrides_rbac(self):
        # All roles can view break settings cleanly, only manager gets can_manage=True
        res_hr_view = get_employee_break_settings(current_user=self.hr_user, db=self.db)
        self.assertFalse(res_hr_view["can_manage"])
        codes = [b["code"] for b in res_hr_view["break_types"]]
        self.assertIn("LUNCH_BREAK", codes)
        self.assertIn("OTHER_BREAK", codes)

        res_mgr_view = get_employee_break_settings(current_user=self.mgr_user, db=self.db)
        self.assertTrue(res_mgr_view["can_manage"])

        # HR Admin, Employee, and System Admin MUST get 403 on create / edit / delete / overrides
        for denied_user in (self.hr_user, self.emp_user, self.admin_user):
            with self.assertRaises(HTTPException) as ctx1:
                create_employee_break_option(
                    BreakOptionPayload(name="Denied Break", duration_minutes=15),
                    current_user=denied_user,
                    db=self.db,
                )
            self.assertEqual(ctx1.exception.status_code, 403)

            with self.assertRaises(HTTPException) as ctx2:
                update_employee_break_option(
                    1,
                    BreakOptionPayload(name="Lunch Break", duration_minutes=90),
                    current_user=denied_user,
                    db=self.db,
                )
            self.assertEqual(ctx2.exception.status_code, 403)

            with self.assertRaises(HTTPException) as ctx3:
                delete_employee_break_option(3, current_user=denied_user, db=self.db)
            self.assertEqual(ctx3.exception.status_code, 403)

            with self.assertRaises(HTTPException) as ctx4:
                update_employee_break_overrides(
                    2,
                    EmployeeBreakOverridePayload(overrides={"LUNCH_BREAK": 55}),
                    current_user=denied_user,
                    db=self.db,
                )
            self.assertEqual(ctx4.exception.status_code, 403)

        # Manager creates custom break, updates Lunch Break to 60m, sets employee override, and deletes custom break
        created = create_employee_break_option(
            BreakOptionPayload(name="Prayer Break", duration_minutes=15, description="Mid-day break"),
            current_user=self.mgr_user,
            db=self.db,
        )
        self.assertEqual(created["item"]["name"], "Prayer Break")
        self.assertEqual(created["item"]["duration_minutes"], 15)

        updated = update_employee_break_option(
            1,
            BreakOptionPayload(name="Lunch Break", code="LUNCH_BREAK", duration_minutes=60, description="1hr lunch"),
            current_user=self.mgr_user,
            db=self.db,
        )
        self.assertEqual(updated["item"]["duration_minutes"], 60)

        ov_res = update_employee_break_overrides(
            2,
            EmployeeBreakOverridePayload(overrides={"LUNCH_BREAK": 35}),
            current_user=self.mgr_user,
            db=self.db,
        )
        self.assertEqual(ov_res["employee_overrides"]["2"]["LUNCH_BREAK"], 35)

        del_res = delete_employee_break_option(created["item"]["id"], current_user=self.mgr_user, db=self.db)
        self.assertFalse(any(b["id"] == created["item"]["id"] for b in del_res["break_types"]))

    def test_02_lunch_other_break_checkout_countdown_and_check_in_flow(self):
        # Manager updates Lunch Break to 50 min and sets Employee 2 override to 35 min
        update_employee_break_option(
            1,
            BreakOptionPayload(name="Lunch Break", code="LUNCH_BREAK", duration_minutes=50, description="Lunch"),
            current_user=self.mgr_user,
            db=self.db,
        )
        update_employee_break_overrides(
            2,
            EmployeeBreakOverridePayload(overrides={"LUNCH_BREAK": 35}),
            current_user=self.mgr_user,
            db=self.db,
        )

        # Employee 1 (present) checks out for Lunch Break -> expects 50 min timer
        brk_out = punch_attendance(
            PunchRequest(employee_id=1, mode="systray", punch_type="break", break_code="LUNCH_BREAK"),
            db=self.db,
        )
        self.assertEqual(brk_out["action"], "break_check_out")
        self.assertEqual(brk_out["break_name"], "Lunch Break")
        self.assertEqual(brk_out["allowed_minutes"], 50)

        dt_start = datetime.strptime(brk_out["break_started_at"], "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
        dt_end = datetime.strptime(brk_out["break_expected_end_at"], "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
        self.assertEqual(int((dt_end - dt_start).total_seconds()), 50 * 60)

        emp1 = self.db.query(HrEmployee).filter(HrEmployee.id == 1).first()
        self.assertEqual(emp1.attendance_state, "on_break")
        self.assertEqual(emp1.active_break_name, "Lunch Break")
        self.assertEqual(emp1.active_break_minutes, 50)

        # Bootstrap returns break_settings + on_break employee state + server_now_utc
        boot = bootstrap(country="ALL", current_user=self.hr_user, db=self.db)
        self.assertIn("break_settings", boot)
        self.assertIn("server_now_utc", boot)
        boot_emp1 = next(e for e in boot["employees"] if e["id"] == 1)
        self.assertEqual(boot_emp1["attendance_state"], "on_break")
        self.assertEqual(boot_emp1["active_break_minutes"], 50)

        # Employee 2 (with override 35m) checks out for Lunch Break -> expects 35 min timer
        brk_out_emp2 = punch_attendance(
            PunchRequest(employee_id=2, mode="systray", punch_type="break", break_code="LUNCH_BREAK"),
            db=self.db,
        )
        self.assertEqual(brk_out_emp2["allowed_minutes"], 35)

        # Simulate 18 minutes elapsed for Employee 1, then punch Check In (end break)
        emp1.break_started_at = (datetime.now(timezone.utc) - timedelta(minutes=18)).strftime("%Y-%m-%dT%H:%M:%SZ")
        self.db.commit()

        chk_in = punch_attendance(PunchRequest(employee_id=1, mode="systray"), db=self.db)
        self.assertEqual(chk_in["action"], "check_in")
        self.assertTrue(chk_in["resumed_from_break"])
        self.assertEqual(chk_in["actual_break_minutes"], 18)

        self.db.refresh(emp1)
        self.assertEqual(emp1.attendance_state, "present")
        self.assertEqual(emp1.active_break_code, "")
        self.assertEqual(emp1.break_expected_end_at, "")

        # Preceding closed break session recorded 18 break_minutes
        prev_break_att = self.db.query(HrAttendance).filter(
            HrAttendance.employee_id == 1,
            HrAttendance.check_out_type == "break",
        ).order_by(HrAttendance.id.desc()).first()
        self.assertIsNotNone(prev_break_att)
        self.assertEqual(prev_break_att.break_minutes, 18)

        # Test Other Break check out with custom reason note
        other_out = punch_attendance(
            PunchRequest(
                employee_id=1,
                mode="systray",
                punch_type="break",
                break_code="OTHER_BREAK",
                break_reason="Pharmacy visit",
            ),
            db=self.db,
        )
        self.assertEqual(other_out["action"], "break_check_out")
        self.assertEqual(other_out["break_name"], "Other Break")
        self.assertEqual(other_out["allowed_minutes"], 20)
        self.db.refresh(emp1)
        self.assertEqual(emp1.break_reason, "Pharmacy visit")

        # Resume work, then enable single_check_in=True and verify systray Check Out & Break Check Out still succeed
        punch_attendance(PunchRequest(employee_id=1, mode="systray"), db=self.db)
        set_json_setting(self.db, "attendance_config", {
            "attendances_from_backend": True,
            "device_location_tracking": True,
            "break_management": True,
            "single_check_in": True,
        })
        lunch_with_single = punch_attendance(
            PunchRequest(employee_id=1, mode="systray", punch_type="break", break_code="LUNCH_BREAK"),
            db=self.db,
        )
        self.assertEqual(lunch_with_single["action"], "break_check_out")
        punch_attendance(PunchRequest(employee_id=1, mode="systray"), db=self.db)
        shift_out = punch_attendance(
            PunchRequest(employee_id=1, mode="systray", punch_type="shift"),
            db=self.db,
        )
        self.assertEqual(shift_out["action"], "check_out")
        self.db.refresh(emp1)
        self.assertEqual(emp1.attendance_state, "out_of_working_hour")

    def test_03_all_roles_and_virtual_admin_break_checkout_across_country_filters(self):
        # 1. admin01 (employee_id=0) gets independent current_employee & Break Check Out without affecting emp #1
        boot_admin = bootstrap(country="IN", current_user=self.admin_user, db=self.db)
        self.assertIsNotNone(boot_admin.get("current_employee"))
        self.assertEqual(boot_admin["current_employee"]["id"], 0)
        self.assertEqual(boot_admin["current_employee"]["attendance_state"], "present")

        admin_brk = punch_attendance(
            PunchRequest(
                employee_id=0,
                user_email=self.admin_user["email"],
                user_name=self.admin_user["name"],
                mode="systray",
                punch_type="break",
                break_code="LUNCH_BREAK",
            ),
            db=self.db,
        )
        self.assertEqual(admin_brk["action"], "break_check_out")
        self.assertEqual(admin_brk["allowed_minutes"], 45)
        boot_admin_after = bootstrap(country="IN", current_user=self.admin_user, db=self.db)
        self.assertEqual(boot_admin_after["current_employee"]["attendance_state"], "on_break")
        self.assertEqual(boot_admin_after["current_employee"]["active_break_name"], "Lunch Break")
        # Emp #1 (Arjun Mehta) remains untouched by admin01's virtual break
        emp1 = self.db.query(HrEmployee).filter(HrEmployee.id == 1).first()
        self.assertEqual(emp1.attendance_state, "present")

        # admin01 checks back in
        admin_in = punch_attendance(
            PunchRequest(employee_id=0, user_email=self.admin_user["email"], user_name=self.admin_user["name"], mode="systray"),
            db=self.db,
        )
        self.assertEqual(admin_in["action"], "check_in")
        self.assertTrue(admin_in["resumed_from_break"])

        # 2. employee01 (Rohan Verma, country SA, employee_id=5) still receives current_employee even if country="IN"
        boot_emp = bootstrap(country="IN", current_user=self.emp_user, db=self.db)
        self.assertIsNotNone(boot_emp.get("current_employee"))
        self.assertEqual(boot_emp["current_employee"]["id"], 5)
        self.assertEqual(boot_emp["current_employee"]["name"], "Rohan Verma")
        # Rohan checks in and starts Other Break
        punch_attendance(PunchRequest(employee_id=5, mode="systray"), db=self.db)
        emp_brk = punch_attendance(
            PunchRequest(employee_id=5, mode="systray", punch_type="break", break_code="OTHER_BREAK"),
            db=self.db,
        )
        self.assertEqual(emp_brk["action"], "break_check_out")
        self.assertEqual(emp_brk["allowed_minutes"], 20)

        # 3. HR Admin (hradmin01, employee_id=2) can also use Lunch Break check out
        hr_brk = punch_attendance(
            PunchRequest(employee_id=2, mode="systray", punch_type="break", break_code="LUNCH_BREAK"),
            db=self.db,
        )
        self.assertEqual(hr_brk["action"], "break_check_out")
        self.assertEqual(hr_brk["allowed_minutes"], 45)


if __name__ == "__main__":
    unittest.main()
