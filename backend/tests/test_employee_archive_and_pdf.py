import json
import os
import sys
import unittest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.database import Base
from app.main import (
    EmployeeCreate,
    bootstrap,
    create_employee,
    delete_employee,
    download_employee_resume_pdf,
    update_employee,
)
from app.services.payroll_seed import seed_odoo_payroll_metadata, seed_payroll_engine
from app.services.rbac import PERSONA_DIRECTORY, upgrade_rbac_for_payroll
from app.services.seed import seed_database


class TestEmployeeArchiveAndResumePdf(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
        Base.metadata.create_all(bind=self.engine)
        TestSession = sessionmaker(autocommit=False, autoflush=False, bind=self.engine)
        self.db = TestSession()
        seed_database(self.db)
        seed_payroll_engine(self.db)
        seed_odoo_payroll_metadata(self.db)
        upgrade_rbac_for_payroll(self.db)
        self.hr_user = {**PERSONA_DIRECTORY["hradmin01"], "email": "hradmin01@nexushrms.com"}

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_01_archive_unarchive_persists_and_updates_active_kpis(self):
        created = create_employee(
            EmployeeCreate(
                name="Archive Test Employee",
                job_title="QA Architect",
                work_email="archive.qa@nexushrms.in",
                company_id=1,
                department_name="Engineering & Platform",
            ),
            self.db,
        )
        emp_id = created["id"]
        self.assertTrue(created["active"])

        before_boot = bootstrap("ALL", self.hr_user, self.db)
        total_before = before_boot["kpis"]["total_employees"]

        # Archive employee (standard Odoo active=False)
        arch = update_employee(emp_id, {"active": False}, self.hr_user, self.db)
        self.assertFalse(arch["active"])

        mid_boot = bootstrap("ALL", self.hr_user, self.db)
        self.assertEqual(mid_boot["kpis"]["total_employees"], total_before - 1)
        stored_emp = next(e for e in mid_boot["employees"] if e["id"] == emp_id)
        self.assertFalse(stored_emp["active"])

        # Audit log recorded ARCHIVE_EMPLOYEE
        logs = mid_boot.get("audit_logs", [])
        self.assertTrue(any(l.get("action") == "ARCHIVE_EMPLOYEE" and l.get("record_id") == str(emp_id) for l in logs))

        # Unarchive employee back to active
        unarch = update_employee(emp_id, {"active": True}, self.hr_user, self.db)
        self.assertTrue(unarch["active"])

        after_boot = bootstrap("ALL", self.hr_user, self.db)
        self.assertEqual(after_boot["kpis"]["total_employees"], total_before)

        deleted = delete_employee(emp_id, self.hr_user, self.db)
        self.assertEqual(deleted["deleted"], emp_id)

    def test_02_employee_resume_pdf_generation_with_skills_and_timeline(self):
        # Add skills & resume items on Arjun Mehta (#1) and generate PDF
        update_employee(
            1,
            {
                "skills_json": json.dumps([
                    {"skill": "FastAPI Architecture", "level": "Expert", "progress": 95},
                    {"skill": "React & Tailwind CSS", "level": "Advanced", "progress": 88},
                ]),
                "resume_json": json.dumps([
                    {"type": "Experience", "title": "VP Engineering", "org": "Nexus Tech India Pvt Ltd", "period": "2023 - Present"},
                    {"type": "Education", "title": "B.Tech Computer Science", "org": "IIT Bengaluru", "period": "2011 - 2015"},
                ]),
            },
            self.hr_user,
            self.db,
        )
        res = download_employee_resume_pdf(1, False, self.hr_user, self.db)
        self.assertEqual(res.media_type, "application/pdf")
        data = res.body
        self.assertTrue(data.startswith(b"%PDF-1.4"))
        self.assertIn(b"EMPLOYEE RESUME", data)
        self.assertIn(b"Arjun Mehta", data)
        self.assertIn(b"FastAPI Architecture", data)
        self.assertIn(b"B.Tech Computer Science", data)
        self.assertIn(b"WORK & REPORTING", data)
        self.assertIn(b"SKILLS & COMPETENCIES", data)
        self.assertIn(b"PROFESSIONAL SUMMARY", data)
        self.assertIn(b"EXPERIENCE & EDUCATION", data)
        self.assertIn(b"%%EOF", data)
        self.assertGreater(len(data), 1800)


if __name__ == "__main__":
    unittest.main()
