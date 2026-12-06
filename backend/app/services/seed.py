import json
from sqlalchemy.orm import Session
from app.models.models import (
    ResCompany, HrDepartment, HrJob, HrEmployee, BiometricDevice,
    HrAttendance, HrLeaveType, HrLeaveAllocation, HrLeave, PublicHoliday, HrWorkEntry,
    HrPayslip, HrApplicant, HrExpense, HrTimesheet, HrFleetVehicle,
    HrSeparation, ChatterMessage,
)
from app.services.statutory import COUNTRY_TEMPLATES, compute_country_payroll, compute_eosb


def seed_database(db: Session):
    if db.query(ResCompany).count() > 0:
        return

    # 1. Companies (Multi-Country)
    companies = [
        ResCompany(name="Nexus Tech India Pvt Ltd", country_code="IN", country_name="India", currency="INR", timezone="Asia/Kolkata", registration_no="CIN-U72900KA2021PTC", statutory_config_json=json.dumps(COUNTRY_TEMPLATES["IN"]["statutory_rules"]), config_status="active"),
        ResCompany(name="Al-Maha Horizons LLC", country_code="OM", country_name="Oman", currency="OMR", timezone="Asia/Muscat", registration_no="OM-CR-1149820", statutory_config_json=json.dumps(COUNTRY_TEMPLATES["OM"]["statutory_rules"]), config_status="active"),
        ResCompany(name="Riyadh Digital Systems Co.", country_code="SA", country_name="Saudi Arabia", currency="SAR", timezone="Asia/Riyadh", registration_no="SA-CR-1010654321", statutory_config_json=json.dumps(COUNTRY_TEMPLATES["SA"]["statutory_rules"]), config_status="active"),
        ResCompany(name="Emirates Cloud Ventures FZ", country_code="AE", country_name="United Arab Emirates", currency="AED", timezone="Asia/Dubai", registration_no="AE-DMCC-88910", statutory_config_json=json.dumps(COUNTRY_TEMPLATES["AE"]["statutory_rules"]), config_status="active"),
    ]
    db.add_all(companies)
    db.commit()

    # 2. Departments
    depts = [
        HrDepartment(name="Engineering & Platform", company_id=1, manager_name="Arjun Mehta", parent_department="Technology"),
        HrDepartment(name="People & Payroll", company_id=1, manager_name="Priya Nair", parent_department="Corporate"),
        HrDepartment(name="Operations & Logistics", company_id=2, manager_name="Amina Al-Balushi", parent_department="GCC Ops"),
        HrDepartment(name="Enterprise Delivery", company_id=3, manager_name="Tariq Al-Qahtani", parent_department="GCC Ops"),
        HrDepartment(name="Regional Finance & HR", company_id=4, manager_name="Fatima Al-Mansoori", parent_department="Corporate"),
    ]
    db.add_all(depts)
    db.commit()

    # 3. Jobs (hr.job + website_hr_recruitment)
    jobs = [
        HrJob(name="Senior Flutter Mobile Engineer", department_id=1, company_id=1, no_of_recruitment=3, is_published=True, location="Bengaluru, India (Hybrid)", description="Build the multi-country HRMS Flutter iOS/Android ESS application."),
        HrJob(name="FastAPI & Cloud Backend Architect", department_id=1, company_id=1, no_of_recruitment=2, is_published=True, location="Bengaluru, India", description="Design REST APIs and statutory payroll engines."),
        HrJob(name="GCC Payroll & WPS Specialist", department_id=3, company_id=2, no_of_recruitment=1, is_published=True, location="Muscat, Oman", description="Manage Oman SPF, Saudi GOSI/Mudad, and UAE WPS compliance."),
        HrJob(name="HR Operations Coordinator", department_id=4, company_id=3, no_of_recruitment=2, is_published=True, location="Riyadh, Saudi Arabia", description="Employee onboarding, Iqama tracking, and Qiwa compliance."),
        HrJob(name="People Partner - UAE", department_id=5, company_id=4, no_of_recruitment=1, is_published=True, location="Dubai, UAE", description="Oversee Emiratisation reporting and GPSSA administration."),
    ]
    db.add_all(jobs)
    db.commit()

    # 4. Employees (hr.employee + hr_org_chart + hr_homeworking + hr_skills)
    employees = [
        HrEmployee(employee_code="IND-001", name="Arjun Mehta", job_title="VP Engineering", work_email="arjun.mehta@nexushrms.in", work_phone="+91 80 4120 9901", mobile_phone="+91 98450 11223", company_id=1, country_code="IN", branch="Bengaluru HQ", department_id=1, department_name="Engineering & Platform", manager_name="", work_location_type="office", attendance_state="present", biometric_id="BIO-1001", nationality="Indian", is_national=True, identification_id="PAN:ABCDE1234F", passport_id="Z4410921", contract_start="2023-03-01", contract_end="2028-02-28", wage=95000, allowances=45000, bank_iban="HDFC0001234 / 5010029384", emergency_contact="Kavita Mehta", emergency_phone="+91 98450 99887", skills_json=json.dumps([{"skill": "Python / FastAPI", "level": "Expert"}, {"skill": "Enterprise ERP Architecture", "level": "Advanced"}])),
        HrEmployee(employee_code="IND-002", name="Priya Nair", job_title="HR & Payroll Lead", work_email="priya.nair@nexushrms.in", work_phone="+91 80 4120 9902", mobile_phone="+91 98451 22334", company_id=1, country_code="IN", branch="Bengaluru HQ", department_id=2, department_name="People & Payroll", manager_id=1, manager_name="Arjun Mehta", work_location_type="home", attendance_state="present", biometric_id="BIO-1002", nationality="Indian", is_national=True, identification_id="PAN:FGHIJ5678K", passport_id="P8821044", contract_start="2023-06-15", contract_end="2027-06-14", wage=65000, allowances=25000, bank_iban="ICIC0000441 / 0044015521", emergency_contact="Suresh Nair", emergency_phone="+91 98451 00998", skills_json=json.dumps([{"skill": "India EPF & TDS", "level": "Expert"}, {"skill": "Multi-Country HR", "level": "Expert"}])),
        HrEmployee(employee_code="OMN-001", name="Amina Al-Balushi", job_title="Oman Operations Manager", work_email="amina@almaha-om.com", work_phone="+968 2450 8810", mobile_phone="+968 9912 3456", company_id=2, country_code="OM", branch="Muscat Ruwi", department_id=3, department_name="Operations & Logistics", manager_id=1, manager_name="Arjun Mehta", work_location_type="office", attendance_state="present", biometric_id="BIO-2001", nationality="Omani", is_national=True, identification_id="OM-CIVIL-8819201", passport_id="OM-441092", visa_no="N/A (National)", contract_start="2022-09-01", contract_end="2027-08-31", wage=1450, allowances=450, bank_iban="OM270010000192837465", emergency_contact="Salim Al-Balushi", emergency_phone="+968 9912 7788", skills_json=json.dumps([{"skill": "Oman SPF & WPS", "level": "Expert"}, {"skill": "Operations", "level": "Advanced"}])),
        HrEmployee(employee_code="KSA-001", name="Tariq Al-Qahtani", job_title="KSA Delivery Director", work_email="tariq@riyadh-digital.sa", work_phone="+966 11 480 2200", mobile_phone="+966 50 441 9920", company_id=3, country_code="SA", branch="Riyadh Olaya", department_id=4, department_name="Enterprise Delivery", manager_id=1, manager_name="Arjun Mehta", work_location_type="office", attendance_state="present", biometric_id="BIO-3001", nationality="Saudi", is_national=True, identification_id="NID-1092837465", passport_id="SA-992011", contract_start="2023-01-10", contract_end="2027-01-09", wage=18000, allowances=6000, bank_iban="SA0380000000608010167519", emergency_contact="Noura Al-Qahtani", emergency_phone="+966 50 441 0011", skills_json=json.dumps([{"skill": "GOSI & Qiwa", "level": "Expert"}, {"skill": "Program Management", "level": "Expert"}])),
        HrEmployee(employee_code="KSA-002", name="Rohan Verma", job_title="Senior Biometric Engineer", work_email="rohan@riyadh-digital.sa", work_phone="+966 11 480 2205", mobile_phone="+966 55 882 1104", company_id=3, country_code="SA", branch="Riyadh Olaya", department_id=4, department_name="Enterprise Delivery", manager_id=4, manager_name="Tariq Al-Qahtani", work_location_type="other", attendance_state="out_of_working_hour", biometric_id="BIO-3002", nationality="Indian", is_national=False, identification_id="IQAMA-2410982210", passport_id="M7712093", visa_no="KSA-WORK-9921", visa_expire="2027-02-15", contract_start="2024-02-01", contract_end="2026-12-31", wage=11000, allowances=3500, bank_iban="SA4420000001234567890011", emergency_contact="Anita Verma", emergency_phone="+91 98110 22334", skills_json=json.dumps([{"skill": "ZKTeco & Suprema SDK", "level": "Expert"}, {"skill": "Flutter", "level": "Intermediate"}])),
        HrEmployee(employee_code="UAE-001", name="Fatima Al-Mansoori", job_title="Regional Finance & HR Head", work_email="fatima@emiratescloud.ae", work_phone="+971 4 390 1122", mobile_phone="+971 50 772 8831", company_id=4, country_code="AE", branch="Dubai DMCC", department_id=5, department_name="Regional Finance & HR", manager_id=1, manager_name="Arjun Mehta", work_location_type="office", attendance_state="present", biometric_id="BIO-4001", nationality="Emirati", is_national=True, identification_id="784-1992-4410921-1", passport_id="AE-551902", contract_start="2022-04-01", contract_end="2028-03-31", wage=22000, allowances=8000, bank_iban="AE070331234567890123456", emergency_contact="Rashid Al-Mansoori", emergency_phone="+971 50 772 0001", skills_json=json.dumps([{"skill": "UAE GPSSA & WPS", "level": "Expert"}, {"skill": "Emiratisation (Nafis)", "level": "Expert"}])),
    ]
    db.add_all(employees)
    db.commit()

    # 5. Biometric Devices
    devices = [
        BiometricDevice(name="BLR-HQ-ZKTeco-01", ip_address="192.168.10.41:4370", protocol="ZKTeco TCP/IP", branch="Bengaluru HQ", company_id=1, status="online", last_sync="2026-12-04 11:45:00", total_punches=1420),
        BiometricDevice(name="MCT-Suprema-Face-01", ip_address="10.20.4.18:8000", protocol="Suprema BioStar API", branch="Muscat Ruwi", company_id=2, status="online", last_sync="2026-12-04 11:42:00", total_punches=612),
        BiometricDevice(name="RUH-Hikvision-02", ip_address="172.16.8.90:80", protocol="Hikvision ISAPI Webhook", branch="Riyadh Olaya", company_id=3, status="online", last_sync="2026-12-04 11:40:00", total_punches=980),
        BiometricDevice(name="DXB-Matrix-RFID-01", ip_address="10.40.2.15:9090", protocol="Matrix COSEC SDK", branch="Dubai DMCC", company_id=4, status="syncing", last_sync="2026-12-04 11:30:00", total_punches=530),
    ]
    db.add_all(devices)

    # 6. Attendance Records
    attendances = [
        HrAttendance(employee_id=1, employee_name="Arjun Mehta", country_code="IN", check_in="2026-12-04 09:02:00", check_out="", worked_hours=3.0, overtime_hours=0.0, in_mode="biometric", location_name="Bengaluru HQ"),
        HrAttendance(employee_id=2, employee_name="Priya Nair", country_code="IN", check_in="2026-12-04 09:15:00", check_out="", worked_hours=2.8, overtime_hours=0.0, in_mode="mobile_app", location_name="Remote (Home)"),
        HrAttendance(employee_id=3, employee_name="Amina Al-Balushi", country_code="OM", check_in="2026-12-04 08:30:00", check_out="", worked_hours=3.5, overtime_hours=0.0, in_mode="biometric", location_name="Muscat Ruwi"),
        HrAttendance(employee_id=4, employee_name="Tariq Al-Qahtani", country_code="SA", check_in="2026-12-04 08:45:00", check_out="", worked_hours=3.2, overtime_hours=0.0, in_mode="mobile_app", location_name="Riyadh Olaya"),
        HrAttendance(employee_id=6, employee_name="Fatima Al-Mansoori", country_code="AE", check_in="2026-12-03 09:00:00", check_out="2026-12-03 18:30:00", worked_hours=9.5, overtime_hours=1.5, in_mode="biometric", location_name="Dubai DMCC"),
    ]
    db.add_all(attendances)

    # 7. Leave Types & Leaves & Public Holidays
    for code, tpl in COUNTRY_TEMPLATES.items():
        for lt in tpl["leave_types"]:
            db.add(HrLeaveType(
                name=lt["name"], country_code=code, max_leaves=lt["max_leaves"],
                carry_forward=lt["carry_forward"], encashable=lt["encashable"],
                is_optional_holiday=lt["is_optional_holiday"],
            ))
    db.add_all([
        HrLeaveAllocation(employee_id=1, employee_name="Arjun Mehta", leave_type_name="Privilege / Annual Leave", number_of_days=18.0, state="validate"),
        HrLeaveAllocation(employee_id=2, employee_name="Priya Nair", leave_type_name="Privilege / Annual Leave", number_of_days=18.0, state="validate"),
        HrLeaveAllocation(employee_id=3, employee_name="Amina Al-Balushi", leave_type_name="Annual Leave (30 Days)", number_of_days=30.0, state="validate"),
        HrLeaveAllocation(employee_id=4, employee_name="Tariq Al-Qahtani", leave_type_name="Annual Leave (Saudi Labor Law)", number_of_days=21.0, state="validate"),
        HrLeaveAllocation(employee_id=6, employee_name="Fatima Al-Mansoori", leave_type_name="Annual Leave (UAE Labor Law)", number_of_days=30.0, state="validate"),
    ])
    db.add_all([
        HrLeave(employee_id=2, employee_name="Priya Nair", country_code="IN", leave_type_name="Privilege / Annual Leave", date_from="2026-12-18", date_to="2026-12-19", number_of_days=2.0, state="confirm", reason="Family function in Kochi"),
        HrLeave(employee_id=5, employee_name="Rohan Verma", country_code="SA", leave_type_name="Annual Leave (Saudi Labor Law)", date_from="2026-12-22", date_to="2026-12-26", number_of_days=5.0, state="validate1", reason="Year-end travel to India"),
        HrLeave(employee_id=3, employee_name="Amina Al-Balushi", country_code="OM", leave_type_name="Sick Leave (SPF)", date_from="2026-11-28", date_to="2026-11-28", number_of_days=0.5, half_day=True, state="validate", reason="Dental appointment", manager_remark="Approved"),
    ])
    db.add_all([
        PublicHoliday(name="Republic Day", country_code="IN", date="2026-01-26"),
        PublicHoliday(name="Karnataka Rajyotsava (Optional)", country_code="IN", date="2026-11-01", is_optional=True),
        PublicHoliday(name="Oman National Day", country_code="OM", date="2026-11-18"),
        PublicHoliday(name="Saudi National Day", country_code="SA", date="2026-09-23"),
        PublicHoliday(name="UAE National Day", country_code="AE", date="2026-12-02"),
    ])

    # 8. Work Entries (hr_work_entry)
    db.add_all([
        HrWorkEntry(employee_id=1, employee_name="Arjun Mehta", name="Regular Attendance", work_entry_type="WORK100", date_start="2026-12-01 09:00", date_stop="2026-12-01 18:00", duration_hours=8.0, state="validated"),
        HrWorkEntry(employee_id=6, employee_name="Fatima Al-Mansoori", name="Overtime Hours", work_entry_type="OVERTIME", date_start="2026-12-03 17:00", date_stop="2026-12-03 18:30", duration_hours=1.5, state="draft"),
        HrWorkEntry(employee_id=3, employee_name="Amina Al-Balushi", name="Half-Day Sick Leave", work_entry_type="LEAVE100", date_start="2026-11-28 09:00", date_stop="2026-11-28 13:00", duration_hours=4.0, state="validated"),
    ])

    # 9. Initial Payslips (2026-11)
    db.commit()
    for emp in db.query(HrEmployee).all():
        comp = db.query(ResCompany).filter(ResCompany.id == emp.company_id).first()
        calc = compute_country_payroll(emp.country_code, emp.wage, emp.allowances, emp.is_national)
        db.add(HrPayslip(
            number=f"SLIP/2026/11/{emp.employee_code}",
            employee_id=emp.id,
            employee_name=emp.name,
            company_id=emp.company_id,
            country_code=emp.country_code,
            currency=comp.currency,
            period_label="2026-11",
            basic_wage=emp.wage,
            allowances=emp.allowances,
            employee_statutory=calc["employee_statutory"],
            employer_statutory=calc["employer_statutory"],
            tax_tds=calc["tax_tds"],
            net_salary=calc["net_salary"],
            statutory_breakdown_json=calc["breakdown_json"],
            state="done",
        ))

    # 10. Recruitment Applicants, Expenses, Timesheets, Fleet, Separation, Chatter
    db.add_all([
        HrApplicant(partner_name="Karthik Subramanian", email_from="karthik.s@mail.com", phone="+91 99001 44556", job_name="Senior Flutter Mobile Engineer", company_id=1, country_code="IN", stage="First Interview", kanban_state="done", salary_expected=115000, source="Website Careers"),
        HrApplicant(partner_name="Salim Al-Harthy", email_from="salim.h@omanmail.om", phone="+968 9221 0099", job_name="GCC Payroll & WPS Specialist", company_id=2, country_code="OM", stage="Contract Proposal", kanban_state="normal", salary_expected=1600, source="LinkedIn"),
        HrApplicant(partner_name="Layla Al-Zahrani", email_from="layla.z@ksa.sa", phone="+966 54 112 8890", job_name="HR Operations Coordinator", company_id=3, country_code="SA", stage="Initial Qualification", kanban_state="normal", salary_expected=12000, source="Website Careers"),
    ])
    db.add_all([
        HrExpense(employee_id=4, employee_name="Tariq Al-Qahtani", name="Riyadh-Jeddah Client Visit Flight", category="Travel & Accommodation", total_amount=1450.0, currency="SAR", date="2026-11-29", state="reported"),
        HrExpense(employee_id=1, employee_name="Arjun Mehta", name="AWS Cloud Architecture Summit", category="Training & Events", total_amount=12500.0, currency="INR", date="2026-11-25", state="approved"),
    ])
    db.add_all([
        HrTimesheet(employee_id=1, employee_name="Arjun Mehta", project_name="HRMS Flutter App", task_name="Biometric Sync API", date="2026-12-03", unit_amount=4.5, description="Designed REST endpoints for mobile check-in/out"),
        HrTimesheet(employee_id=5, employee_name="Rohan Verma", project_name="Riyadh Biometric Rollout", task_name="Hikvision ISAPI Config", date="2026-12-03", unit_amount=6.0, description="Configured webhook push from Olaya branch"),
    ])
    db.add_all([
        HrFleetVehicle(model_name="Toyota Land Cruiser Prado", license_plate="KSA-8841-R", driver_name="Tariq Al-Qahtani", company_id=3, country_code="SA", odometer=42150, state="active"),
        HrFleetVehicle(model_name="Nissan Patrol", license_plate="DXB-44910", driver_name="Fatima Al-Mansoori", company_id=4, country_code="AE", odometer=28900, state="active"),
    ])
    eosb_rohan = compute_eosb("SA", 11000, 2.8)
    db.add(HrSeparation(
        employee_id=5, employee_name="Rohan Verma", country_code="SA", currency="SAR",
        resignation_date="2026-12-01", last_working_day="2027-01-30", years_of_service=2.8,
        eosb_amount=eosb_rohan, leave_encashment=2400.0, loan_deduction=500.0,
        final_settlement=round(eosb_rohan + 2400.0 - 500.0, 2), state="submitted",
    ))
    db.add_all([
        ChatterMessage(model_name="hr.employee", res_id=1, author="System (HRMS)", body="Employee record created and mapped to India EPF/TDS statutory rules.", message_type="notification"),
        ChatterMessage(model_name="hr.leave", res_id=1, author="Priya Nair", body="Submitted leave request for 2 days. Pending manager approval.", message_type="comment"),
    ])
    db.commit()
