import json
from contextlib import asynccontextmanager
from datetime import datetime
from typing import Optional
from fastapi import FastAPI, Depends, HTTPException, Header
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database import engine, Base, SessionLocal, get_db
from app.models.models import (
    ResCompany, HrDepartment, HrJob, HrEmployee, BiometricDevice,
    HrAttendance, HrLeaveType, HrLeaveAllocation, HrLeave, PublicHoliday, HrWorkEntry,
    HrPayslip, HrApplicant, HrExpense, HrTimesheet, HrFleetVehicle,
    HrSeparation, ChatterMessage, SystemSetting, SysUser,
)
from app.services.seed import seed_database
from app.services.statutory import COUNTRY_TEMPLATES, compute_country_payroll, compute_eosb
from app.services.rbac import (
    ROLE_LABELS,
    DEFAULT_ROLE_PERMISSIONS,
    DEFAULT_APPROVAL_WORKFLOWS,
    get_json_setting,
    set_json_setting,
    get_rbac_config,
    get_approval_workflows,
    log_audit,
    push_notification,
    has_permission,
    can_access_record,
    require_permission,
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    with engine.connect() as conn:
        cols = [r[1] for r in conn.execute(text("PRAGMA table_info(hr_employee)")).fetchall()]
        if "avatar_url" not in cols:
            conn.execute(text("ALTER TABLE hr_employee ADD COLUMN avatar_url TEXT DEFAULT ''"))
        att_cols = [r[1] for r in conn.execute(text("PRAGMA table_info(hr_attendance)")).fetchall()]
        for cname, ctype in [("break_minutes", "INTEGER DEFAULT 0"), ("gps_coords", "VARCHAR(80) DEFAULT ''"), ("browser_info", "VARCHAR(120) DEFAULT ''"), ("ip_address", "VARCHAR(45) DEFAULT '127.0.0.1'"), ("validated", "BOOLEAN DEFAULT 0")]:
            if cname not in att_cols:
                conn.execute(text(f"ALTER TABLE hr_attendance ADD COLUMN {cname} {ctype}"))
        conn.commit()
    db = SessionLocal()
    try:
        seed_database(db)
        if db.query(SystemSetting).filter(SystemSetting.key == "attendance_config").count() == 0:
            db.add(SystemSetting(key="attendance_config", value_json=json.dumps({
                "attendances_from_backend": True,
                "device_location_tracking": True,
                "take_pictures_on_checkin": False,
                "break_management": True,
                "self_attendance_edit": True,
                "single_check_in": False,
                "must_validate_attendances": False,
            })))
        if db.query(SysUser).count() == 0:
            db.add_all([
                SysUser(name="Group HR Director", email="admin@nexushrms.com", role="Administrator", company_name="Nexus Tech India Pvt Ltd", self_attendance_edit=True, portal_access=True),
                SysUser(name="Priya Nair", email="priya.nair@nexushrms.in", role="User", company_name="Nexus Tech India Pvt Ltd", self_attendance_edit=True, portal_access=True),
                SysUser(name="Amina Al-Balushi", email="amina@almaha-om.com", role="User", company_name="Al-Maha Horizons LLC", self_attendance_edit=True, portal_access=True),
                SysUser(name="Rohan Verma", email="rohan@riyadh-digital.sa", role="User", company_name="Riyadh Digital Systems Co.", self_attendance_edit=False, portal_access=False),
            ])
        db.commit()
    finally:
        db.close()
    yield


app = FastAPI(
    title="Enterprise Multi-Country HRMS API",
    version="1.0.0",
    description="Centralized Multi-Country HRMS REST API for Web Portal & Flutter Mobile App (India, Oman, Saudi Arabia, UAE)",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def to_dict(obj):
    return {c.name: getattr(obj, c.name) for c in obj.__table__.columns}


def add_chatter(db: Session, model_name: str, res_id: int, author: str, body: str, msg_type: str = "notification"):
    db.add(ChatterMessage(model_name=model_name, res_id=res_id, author=author, body=body, message_type=msg_type))
    db.commit()


# --- Schemas ---
class LoginRequest(BaseModel):
    email: str
    password: Optional[str] = "hrms2026"


class CompanyCreate(BaseModel):
    name: str
    country_code: str
    registration_no: Optional[str] = ""
    currency: Optional[str] = None
    timezone: Optional[str] = None
    details: Optional[dict] = None


class EmployeeCreate(BaseModel):
    name: str
    employee_code: Optional[str] = None
    job_title: str = "Software Engineer"
    work_email: str = ""
    mobile_phone: str = ""
    company_id: int = 1
    department_name: str = "Engineering & Platform"
    branch: str = "Main Office"
    work_location_type: str = "office"
    nationality: str = ""
    is_national: bool = True
    identification_id: str = ""
    wage: float = 50000.0
    allowances: float = 15000.0
    bank_iban: str = ""


class PunchRequest(BaseModel):
    employee_id: int
    mode: str = "systray"  # mobile_app, biometric, web_kiosk, systray
    location_name: str = "Main Office"
    gps_coords: str = ""
    browser_info: str = ""
    break_minutes: int = 0


class LeaveCreate(BaseModel):
    employee_id: int
    leave_type_name: str
    date_from: str
    date_to: str
    number_of_days: float = 1.0
    half_day: bool = False
    reason: str = ""


class LeaveAction(BaseModel):
    action: str  # validate1, validate, refuse, cancel
    remark: str = ""


class PayrollRunRequest(BaseModel):
    country_code: str = "ALL"
    period_label: str = "2026-12"


class ApplicantCreate(BaseModel):
    partner_name: str
    email_from: str = ""
    phone: str = ""
    job_name: str
    company_id: int = 1
    salary_expected: float = 0.0
    source: str = "Website Careers"


class ExpenseCreate(BaseModel):
    employee_id: int
    name: str
    category: str = "Travel & Accommodation"
    total_amount: float
    date: str


class TimesheetCreate(BaseModel):
    employee_id: int
    project_name: str
    task_name: str
    date: str
    unit_amount: float
    description: str = ""


class SeparationCreate(BaseModel):
    employee_id: int
    resignation_date: str
    last_working_day: str
    years_of_service: float = 2.0
    leave_encashment: float = 0.0
    loan_deduction: float = 0.0


class ChatterCreate(BaseModel):
    model_name: str
    res_id: int
    author: str = "HR Administrator"
    body: str
    message_type: str = "comment"


# --- Endpoints ---
@app.get("/api/v1/health")
def health():
    return {"status": "ok", "service": "enterprise-hrms-api", "version": "1.0.0"}


PERSONA_DIRECTORY = {
    "employee01": {"name": "Rohan Verma (employee01)", "role": "Employee", "role_key": "employee", "country_scope": "SA", "employee_id": 5},
    "employee01@nexushrms.com": {"name": "Rohan Verma (employee01)", "role": "Employee", "role_key": "employee", "country_scope": "SA", "employee_id": 5},
    "employee@nexushrms.com": {"name": "Rohan Verma", "role": "Employee", "role_key": "employee", "country_scope": "SA", "employee_id": 5},
    "ess@nexushrms.com": {"name": "Rohan Verma (Employee)", "role": "Employee", "role_key": "employee", "country_scope": "SA", "employee_id": 5},
    "manager01": {"name": "Arjun Mehta (manager01)", "role": "Manager", "role_key": "manager", "country_scope": "IN", "employee_id": 1},
    "manager01@nexushrms.com": {"name": "Arjun Mehta (manager01)", "role": "Manager", "role_key": "manager", "country_scope": "IN", "employee_id": 1},
    "manager@nexushrms.com": {"name": "Arjun Mehta (Manager)", "role": "Manager", "role_key": "manager", "country_scope": "IN", "employee_id": 1},
    "hradmin01": {"name": "Priya Nair (hradmin01)", "role": "HR Administrator", "role_key": "hr_admin", "country_scope": "ALL", "employee_id": 2},
    "hradmin01@nexushrms.com": {"name": "Priya Nair (hradmin01)", "role": "HR Administrator", "role_key": "hr_admin", "country_scope": "ALL", "employee_id": 2},
    "hr@nexushrms.com": {"name": "Priya Nair (HR Admin)", "role": "HR Administrator", "role_key": "hr_admin", "country_scope": "ALL", "employee_id": 2},
    "admin@nexushrms.com": {"name": "Group HR Director", "role": "HR Administrator", "role_key": "hr_admin", "country_scope": "ALL", "employee_id": 1},
    "india@nexushrms.com": {"name": "Priya Nair (India HR)", "role": "HR Administrator", "role_key": "hr_admin", "country_scope": "IN", "employee_id": 2},
    "oman@nexushrms.com": {"name": "Amina Al-Balushi (Oman HR)", "role": "HR Administrator", "role_key": "hr_admin", "country_scope": "OM", "employee_id": 3},
    "saudi@nexushrms.com": {"name": "Tariq Al-Qahtani (KSA HR)", "role": "HR Administrator", "role_key": "hr_admin", "country_scope": "SA", "employee_id": 4},
    "uae@nexushrms.com": {"name": "Fatima Al-Mansoori (UAE HR)", "role": "HR Administrator", "role_key": "hr_admin", "country_scope": "AE", "employee_id": 6},
    "admin01": {"name": "System Administrator (admin01)", "role": "System Administrator", "role_key": "system_admin", "country_scope": "ALL", "employee_id": 0},
    "admin01@nexushrms.com": {"name": "System Administrator (admin01)", "role": "System Administrator", "role_key": "system_admin", "country_scope": "ALL", "employee_id": 0},
    "sysadmin@nexushrms.com": {"name": "System Administrator", "role": "System Administrator", "role_key": "system_admin", "country_scope": "ALL", "employee_id": 0},
}


def get_current_user(authorization: Optional[str] = Header(None), db: Session = Depends(get_db)) -> dict:
    if authorization and authorization.startswith("Bearer hrms-token:"):
        parts = authorization.split("Bearer hrms-token:", 1)[1].split(":", 2)
        if len(parts) >= 3:
            role_key, emp_id_str, email = parts[0], parts[1], parts[2]
            base = PERSONA_DIRECTORY.get(email.lower(), {
                "name": email.split("@")[0].title(),
                "role": ROLE_LABELS.get(role_key, "Employee"),
                "role_key": role_key if role_key in DEFAULT_ROLE_PERMISSIONS else "employee",
                "country_scope": "ALL",
                "employee_id": int(emp_id_str) if emp_id_str.lstrip("-").isdigit() else 0,
            })
            return {**base, "email": email}
    # Default fallback for direct unauthenticated API calls
    return {**PERSONA_DIRECTORY["admin@nexushrms.com"], "email": "admin@nexushrms.com"}


@app.post("/api/v1/auth/login")
def login(req: LoginRequest, db: Session = Depends(get_db)):
    email = req.email.lower().strip()
    base = PERSONA_DIRECTORY.get(email)
    if not base:
        sys_u = db.query(SysUser).filter(SysUser.email.ilike(email)).first()
        if sys_u:
            rk = "system_admin" if "sys" in sys_u.role.lower() else "hr_admin" if "admin" in sys_u.role.lower() else "manager" if "manager" in sys_u.role.lower() else "employee"
            emp = db.query(HrEmployee).filter(HrEmployee.work_email.ilike(email)).first()
            base = {"name": sys_u.name, "role": ROLE_LABELS[rk], "role_key": rk, "country_scope": "ALL", "employee_id": emp.id if emp else 1}
        else:
            base = {"name": email.split("@")[0].title(), "role": "Employee", "role_key": "employee", "country_scope": "ALL", "employee_id": 5}
    rbac = get_rbac_config(db)
    role_cfg = rbac.get(base["role_key"], DEFAULT_ROLE_PERMISSIONS["employee"])
    user = {
        **base,
        "email": email,
        "dashboard_type": role_cfg.get("dashboard_type", base["role_key"]),
        "allowed_modules": role_cfg.get("allowed_modules", ["home"]),
        "permissions": role_cfg.get("modules", {}),
        "scope": role_cfg.get("scope", "own"),
    }
    log_audit(db, user, "LOGIN", "auth", record_id=str(user["employee_id"]), new_val=user["role"])
    token = f"hrms-token:{user['role_key']}:{user['employee_id']}:{email}"
    return {"access_token": token, "token_type": "bearer", "user": user}


@app.get("/api/v1/bootstrap")
def bootstrap(country: str = "ALL", current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    companies = [to_dict(c) for c in db.query(ResCompany).all()]
    all_emps = [to_dict(e) for e in db.query(HrEmployee).all()]
    role_key = current_user.get("role_key", "hr_admin")
    emp_id = current_user.get("employee_id", 0)

    emp_q = db.query(HrEmployee)
    att_q = db.query(HrAttendance)
    leave_q = db.query(HrLeave)
    slip_q = db.query(HrPayslip)
    app_q = db.query(HrApplicant)
    exp_q = db.query(HrExpense)
    ts_q = db.query(HrTimesheet)

    if country != "ALL":
        emp_q = emp_q.filter(HrEmployee.country_code == country)
        att_q = att_q.filter(HrAttendance.country_code == country)
        leave_q = leave_q.filter(HrLeave.country_code == country)
        slip_q = slip_q.filter(HrPayslip.country_code == country)
        app_q = app_q.filter(HrApplicant.country_code == country)

    employees = [to_dict(e) for e in emp_q.all()]
    attendances = [to_dict(a) for a in att_q.order_by(HrAttendance.id.desc()).all()]
    leaves = [to_dict(l) for l in leave_q.order_by(HrLeave.id.desc()).all()]
    payslips = [to_dict(p) for p in slip_q.order_by(HrPayslip.id.desc()).all()]
    applicants = [to_dict(a) for a in app_q.all()]
    expenses = [to_dict(x) for x in exp_q.order_by(HrExpense.id.desc()).all()]
    timesheets = [to_dict(t) for t in ts_q.order_by(HrTimesheet.id.desc()).all()]

    # Enforce data-level scoping for Employee and Manager roles
    if role_key == "employee":
        employees = [e for e in employees if e["id"] == emp_id]
        attendances = [a for a in attendances if a["employee_id"] == emp_id]
        leaves = [l for l in leaves if l["employee_id"] == emp_id]
        payslips = [p for p in payslips if p["employee_id"] == emp_id]
        expenses = [x for x in expenses if x["employee_id"] == emp_id]
        timesheets = [t for t in timesheets if t["employee_id"] == emp_id]
        applicants = []
    elif role_key == "manager":
        me = next((e for e in all_emps if e["id"] == emp_id), None)
        my_name = me["name"] if me else ""
        my_dept = me["department_name"] if me else ""
        team_ids = {e["id"] for e in all_emps if e["id"] == emp_id or e.get("manager_name") == my_name or e.get("department_name") == my_dept}
        employees = [e for e in employees if e["id"] in team_ids]
        attendances = [a for a in attendances if a["employee_id"] in team_ids]
        leaves = [l for l in leaves if l["employee_id"] in team_ids]
        expenses = [x for x in expenses if x["employee_id"] in team_ids]
        timesheets = [t for t in timesheets if t["employee_id"] in team_ids]
        payslips = []
    elif role_key == "system_admin":
        payslips = []

    setting_row = db.query(SystemSetting).filter(SystemSetting.key == "attendance_config").first()
    att_settings = json.loads(setting_row.value_json) if setting_row else {}
    all_notifs = get_json_setting(db, "notifications", [])
    scoped_notifs = [
        n for n in all_notifs
        if role_key in n.get("target_roles", []) or (n.get("employee_id") and n.get("employee_id") == emp_id)
    ]
    corrections = get_json_setting(db, "attendance_corrections", [])
    if role_key == "employee":
        corrections = [c for c in corrections if c.get("employee_id") == emp_id]

    return {
        "companies": companies,
        "departments": [to_dict(d) for d in db.query(HrDepartment).all()],
        "jobs": [to_dict(j) for j in db.query(HrJob).all()],
        "employees": employees,
        "devices": [to_dict(d) for d in db.query(BiometricDevice).all()],
        "attendances": attendances,
        "attendance_corrections": corrections,
        "leave_types": [to_dict(lt) for lt in db.query(HrLeaveType).all()],
        "leave_allocations": [to_dict(la) for la in db.query(HrLeaveAllocation).all()],
        "leaves": leaves,
        "holidays": [to_dict(h) for h in db.query(PublicHoliday).all()],
        "work_entries": [to_dict(w) for w in db.query(HrWorkEntry).all()],
        "payslips": payslips,
        "applicants": applicants,
        "expenses": expenses,
        "timesheets": timesheets,
        "fleet": [to_dict(f) for f in db.query(HrFleetVehicle).all()],
        "separations": [to_dict(s) for s in db.query(HrSeparation).all()],
        "users": [to_dict(u) for u in db.query(SysUser).all()],
        "settings": att_settings,
        "rbac_config": get_rbac_config(db),
        "approval_workflows": get_approval_workflows(db),
        "notifications": scoped_notifs[:25],
        "audit_logs": get_json_setting(db, "audit_logs", [])[:50] if role_key in ("system_admin", "hr_admin") else [],
        "country_templates": COUNTRY_TEMPLATES,
        "kpis": {
            "total_employees": len(employees),
            "present_today": sum(1 for e in employees if e["attendance_state"] == "present"),
            "pending_leaves": sum(1 for l in leaves if l["state"] in ("confirm", "validate1")),
            "total_payslips": len(payslips),
            "open_applicants": len(applicants),
        },
    }


@app.post("/api/v1/companies")
def create_company(req: CompanyCreate, db: Session = Depends(get_db)):
    tpl = COUNTRY_TEMPLATES.get(req.country_code)
    if not tpl:
        raise HTTPException(400, "Unsupported country code")
    statutory = dict(tpl["statutory_rules"])
    if req.details:
        statutory["company_details"] = req.details
    comp = ResCompany(
        name=req.name,
        country_code=req.country_code,
        country_name=tpl["country_name"],
        currency=req.currency or tpl["currency"],
        timezone=req.timezone or tpl["timezone"],
        registration_no=req.registration_no or f"{req.country_code}-REG-NEW",
        statutory_config_json=json.dumps(statutory),
        config_status="draft",  # Per Section 13: subject to administrator review before activation
    )
    db.add(comp)
    db.commit()
    db.refresh(comp)
    add_chatter(db, "res.company", comp.id, "Auto-Country Engine", f"Draft configuration generated for {tpl['country_name']} ({comp.currency}, {comp.timezone}). Awaiting admin activation.")
    return to_dict(comp)


@app.patch("/api/v1/companies/{company_id}")
def update_company(company_id: int, payload: dict, db: Session = Depends(get_db)):
    comp = db.query(ResCompany).filter(ResCompany.id == company_id).first()
    if not comp:
        raise HTTPException(404, "Company not found")
    if "name" in payload and payload["name"]:
        comp.name = payload["name"]
    if "country_code" in payload and payload["country_code"] in COUNTRY_TEMPLATES:
        comp.country_code = payload["country_code"]
        comp.country_name = COUNTRY_TEMPLATES[payload["country_code"]]["country_name"]
    if "currency" in payload and payload["currency"]:
        comp.currency = payload["currency"]
    if "timezone" in payload and payload["timezone"]:
        comp.timezone = payload["timezone"]
    if "registration_no" in payload:
        comp.registration_no = payload["registration_no"]
    if "details" in payload and isinstance(payload["details"], dict):
        curr_stat = json.loads(comp.statutory_config_json or "{}")
        curr_stat["company_details"] = payload["details"]
        comp.statutory_config_json = json.dumps(curr_stat)
    db.commit()
    db.refresh(comp)
    return to_dict(comp)


@app.patch("/api/v1/companies/{company_id}/activate")
def activate_company(company_id: int, db: Session = Depends(get_db)):
    comp = db.query(ResCompany).filter(ResCompany.id == company_id).first()
    if not comp:
        raise HTTPException(404, "Company not found")
    comp.config_status = "active"
    db.commit()
    return to_dict(comp)


@app.post("/api/v1/employees")
def create_employee(req: EmployeeCreate, db: Session = Depends(get_db)):
    comp = db.query(ResCompany).filter(ResCompany.id == req.company_id).first()
    if not comp:
        raise HTTPException(404, "Company not found")
    count = db.query(HrEmployee).count() + 1
    code = req.employee_code or f"{comp.country_code}-{count:03d}"
    emp = HrEmployee(
        employee_code=code,
        name=req.name,
        job_title=req.job_title,
        work_email=req.work_email or f"{req.name.lower().replace(' ', '.')}@nexushrms.com",
        mobile_phone=req.mobile_phone,
        company_id=comp.id,
        country_code=comp.country_code,
        branch=req.branch,
        department_name=req.department_name,
        work_location_type=req.work_location_type,
        nationality=req.nationality or comp.country_name,
        is_national=req.is_national,
        identification_id=req.identification_id,
        wage=req.wage,
        allowances=req.allowances,
        bank_iban=req.bank_iban,
        biometric_id=f"BIO-{1000 + count}",
    )
    db.add(emp)
    db.commit()
    db.refresh(emp)
    add_chatter(db, "hr.employee", emp.id, "HR Administrator", f"Onboarded {emp.name} ({emp.employee_code}) in {comp.name}.")
    return to_dict(emp)


@app.post("/api/v1/attendance/punch")
def punch_attendance(req: PunchRequest, db: Session = Depends(get_db)):
    emp = db.query(HrEmployee).filter(HrEmployee.id == req.employee_id).first()
    if not emp:
        raise HTTPException(404, "Employee not found")
    setting_row = db.query(SystemSetting).filter(SystemSetting.key == "attendance_config").first()
    cfg = json.loads(setting_row.value_json) if setting_row else {}
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    open_att = db.query(HrAttendance).filter(HrAttendance.employee_id == emp.id, HrAttendance.check_out == "").order_by(HrAttendance.id.desc()).first()
    if open_att and emp.attendance_state == "present":
        if cfg.get("single_check_in") and req.mode == "systray":
            raise HTTPException(400, "You've already checked in. Single Check-In mode is enabled.")
        open_att.check_out = now_str
        open_att.break_minutes = req.break_minutes
        try:
            dt_in = datetime.strptime(open_att.check_in, "%Y-%m-%d %H:%M:%S")
            dt_out = datetime.strptime(now_str, "%Y-%m-%d %H:%M:%S")
            hrs = max(0.05, round((dt_out - dt_in).total_seconds() / 3600.0 - (req.break_minutes / 60.0), 2))
        except Exception:
            hrs = 8.0
        open_att.worked_hours = hrs
        open_att.overtime_hours = max(0.0, round(hrs - 8.0, 2))
        emp.attendance_state = "out_of_working_hour"
        db.add(HrWorkEntry(employee_id=emp.id, employee_name=emp.name, name="Attendance Work Entry", work_entry_type="WORK100", date_start=open_att.check_in, date_stop=now_str, duration_hours=hrs, state="draft"))
        db.commit()
        return {"action": "check_out", "employee": emp.name, "time": now_str, "worked_hours": hrs}
    else:
        att = HrAttendance(
            employee_id=emp.id, employee_name=emp.name, country_code=emp.country_code,
            check_in=now_str, in_mode=req.mode, location_name=req.location_name,
            gps_coords=req.gps_coords, browser_info=req.browser_info,
        )
        emp.attendance_state = "present"
        db.add(att)
        db.commit()
        return {"action": "check_in", "employee": emp.name, "time": now_str}


@app.put("/api/v1/attendance/{att_id}")
def update_attendance(att_id: int, payload: dict, db: Session = Depends(get_db)):
    att = db.query(HrAttendance).filter(HrAttendance.id == att_id).first()
    if not att:
        raise HTTPException(404, "Attendance record not found")
    if att.validated:
        raise HTTPException(400, "Validated attendances can no longer be modified.")
    for k in ("check_in", "check_out", "break_minutes", "location_name"):
        if k in payload:
            setattr(att, k, payload[k])
    if att.check_in and att.check_out:
        try:
            dt_in = datetime.strptime(att.check_in, "%Y-%m-%d %H:%M:%S")
            dt_out = datetime.strptime(att.check_out, "%Y-%m-%d %H:%M:%S")
            att.worked_hours = max(0.0, round((dt_out - dt_in).total_seconds() / 3600.0 - (int(att.break_minutes or 0) / 60.0), 2))
        except Exception:
            pass
    db.commit()
    return to_dict(att)


@app.post("/api/v1/devices/{device_id}/sync")
def sync_device(device_id: int, db: Session = Depends(get_db)):
    dev = db.query(BiometricDevice).filter(BiometricDevice.id == device_id).first()
    if not dev:
        raise HTTPException(404, "Device not found")
    dev.status = "online"
    dev.last_sync = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    dev.total_punches += 14
    db.commit()
    return to_dict(dev)


@app.post("/api/v1/leaves")
def create_leave(req: LeaveCreate, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "timeoff", "create")
    emp = db.query(HrEmployee).filter(HrEmployee.id == req.employee_id).first()
    if not emp:
        raise HTTPException(404, "Employee not found")
    lv = HrLeave(
        employee_id=emp.id, employee_name=emp.name, country_code=emp.country_code,
        leave_type_name=req.leave_type_name, date_from=req.date_from, date_to=req.date_to,
        number_of_days=0.5 if req.half_day else req.number_of_days, half_day=req.half_day,
        state="confirm", reason=req.reason,
    )
    db.add(lv)
    db.commit()
    db.refresh(lv)
    add_chatter(db, "hr.leave", lv.id, emp.name, f"Requested {lv.number_of_days} day(s) of {lv.leave_type_name}: {lv.reason}")
    push_notification(db, ["manager", "hr_admin"], "Leave Submitted", f"{emp.name} requested {lv.number_of_days}d {lv.leave_type_name}.", "timeoff", emp.id)
    log_audit(db, current_user, "CREATE_LEAVE", "timeoff", record_id=str(lv.id), new_val=f"{lv.leave_type_name} ({lv.number_of_days}d)")
    return to_dict(lv)


@app.patch("/api/v1/leaves/{leave_id}/action")
def action_leave(leave_id: int, req: LeaveAction, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    lv = db.query(HrLeave).filter(HrLeave.id == leave_id).first()
    if not lv:
        raise HTTPException(404, "Leave not found")
    if req.action not in ("validate1", "validate", "refuse", "cancel"):
        raise HTTPException(400, "Invalid state transition")
    if req.action == "cancel":
        if current_user.get("role_key") == "employee" and lv.employee_id != current_user.get("employee_id"):
            raise HTTPException(403, "Cannot cancel another employee's leave")
    else:
        require_permission(db, current_user, "timeoff", "approve" if req.action in ("validate1", "validate") else "reject")
        if lv.employee_id == current_user.get("employee_id") and current_user.get("role_key") in ("employee", "manager"):
            raise HTTPException(403, "You cannot approve or reject your own leave request")
    prev_state = lv.state
    lv.state = req.action
    if req.remark:
        lv.manager_remark = req.remark
    if req.action == "validate":
        db.add(HrWorkEntry(employee_id=lv.employee_id, employee_name=lv.employee_name, name=lv.leave_type_name, work_entry_type="LEAVE100", date_start=lv.date_from, date_stop=lv.date_to, duration_hours=lv.number_of_days * 8, state="validated"))
    db.commit()
    add_chatter(db, "hr.leave", lv.id, current_user.get("name", "Approver"), f"Leave state changed to {lv.state}. {req.remark}")
    push_notification(db, ["employee", "manager", "hr_admin"], f"Leave {lv.state.upper()}", f"{lv.employee_name}'s {lv.leave_type_name} moved to {lv.state}.", "timeoff", lv.employee_id)
    log_audit(db, current_user, f"LEAVE_{lv.state.upper()}", "timeoff", record_id=str(lv.id), prev_val=prev_state, new_val=lv.state, reason=req.remark)
    return to_dict(lv)


@app.post("/api/v1/payroll/run")
def run_payroll(req: PayrollRunRequest, db: Session = Depends(get_db)):
    q = db.query(HrEmployee).filter(HrEmployee.active == True)
    if req.country_code != "ALL":
        q = q.filter(HrEmployee.country_code == req.country_code)
    created = []
    for emp in q.all():
        exists = db.query(HrPayslip).filter(HrPayslip.employee_id == emp.id, HrPayslip.period_label == req.period_label).first()
        if exists:
            continue
        comp = db.query(ResCompany).filter(ResCompany.id == emp.company_id).first()
        calc = compute_country_payroll(emp.country_code, emp.wage, emp.allowances, emp.is_national)
        slip = HrPayslip(
            number=f"SLIP/{req.period_label.replace('-', '/')}/{emp.employee_code}",
            employee_id=emp.id, employee_name=emp.name, company_id=emp.company_id,
            country_code=emp.country_code, currency=comp.currency, period_label=req.period_label,
            basic_wage=emp.wage, allowances=emp.allowances,
            employee_statutory=calc["employee_statutory"], employer_statutory=calc["employer_statutory"],
            tax_tds=calc["tax_tds"], net_salary=calc["net_salary"],
            statutory_breakdown_json=calc["breakdown_json"], state="verify",
        )
        db.add(slip)
        created.append(slip)
    db.commit()
    return {"generated": len(created), "period": req.period_label}


@app.patch("/api/v1/payroll/{slip_id}/state")
def update_payslip_state(slip_id: int, state: str, db: Session = Depends(get_db)):
    slip = db.query(HrPayslip).filter(HrPayslip.id == slip_id).first()
    if not slip:
        raise HTTPException(404, "Payslip not found")
    slip.state = state
    db.commit()
    return to_dict(slip)


@app.post("/api/v1/recruitment/applicants")
def create_applicant(req: ApplicantCreate, db: Session = Depends(get_db)):
    comp = db.query(ResCompany).filter(ResCompany.id == req.company_id).first()
    app_rec = HrApplicant(
        partner_name=req.partner_name, email_from=req.email_from, phone=req.phone,
        job_name=req.job_name, company_id=req.company_id,
        country_code=comp.country_code if comp else "IN",
        salary_expected=req.salary_expected, source=req.source,
    )
    db.add(app_rec)
    db.commit()
    db.refresh(app_rec)
    return to_dict(app_rec)


@app.patch("/api/v1/recruitment/applicants/{app_id}/stage")
def move_applicant_stage(app_id: int, stage: str, db: Session = Depends(get_db)):
    app_rec = db.query(HrApplicant).filter(HrApplicant.id == app_id).first()
    if not app_rec:
        raise HTTPException(404, "Applicant not found")
    app_rec.stage = stage
    db.commit()
    return to_dict(app_rec)


@app.post("/api/v1/expenses")
def create_expense(req: ExpenseCreate, db: Session = Depends(get_db)):
    emp = db.query(HrEmployee).filter(HrEmployee.id == req.employee_id).first()
    if not emp:
        raise HTTPException(404, "Employee not found")
    comp = db.query(ResCompany).filter(ResCompany.id == emp.company_id).first()
    exp = HrExpense(employee_id=emp.id, employee_name=emp.name, name=req.name, category=req.category, total_amount=req.total_amount, currency=comp.currency if comp else "INR", date=req.date, state="reported")
    db.add(exp)
    db.commit()
    db.refresh(exp)
    return to_dict(exp)


@app.patch("/api/v1/expenses/{exp_id}/state")
def update_expense_state(exp_id: int, state: str, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "expenses", "approve" if state != "refused" else "reject")
    exp = db.query(HrExpense).filter(HrExpense.id == exp_id).first()
    if not exp:
        raise HTTPException(404, "Expense not found")
    if exp.employee_id == current_user.get("employee_id") and current_user.get("role_key") in ("employee", "manager"):
        raise HTTPException(403, "You cannot approve your own expense claim")
    prev = exp.state
    exp.state = state
    db.commit()
    push_notification(db, ["employee", "hr_admin"], "Expense Updated", f"{exp.employee_name}'s expense ({exp.name}) is now {state}.", "expenses", exp.employee_id)
    log_audit(db, current_user, "EXPENSE_STATE", "expenses", record_id=str(exp.id), prev_val=prev, new_val=state)
    return to_dict(exp)


@app.post("/api/v1/timesheets")
def create_timesheet(req: TimesheetCreate, db: Session = Depends(get_db)):
    emp = db.query(HrEmployee).filter(HrEmployee.id == req.employee_id).first()
    if not emp:
        raise HTTPException(404, "Employee not found")
    ts = HrTimesheet(employee_id=emp.id, employee_name=emp.name, project_name=req.project_name, task_name=req.task_name, date=req.date, unit_amount=req.unit_amount, description=req.description)
    db.add(ts)
    db.commit()
    db.refresh(ts)
    return to_dict(ts)


@app.post("/api/v1/separations")
def create_separation(req: SeparationCreate, db: Session = Depends(get_db)):
    emp = db.query(HrEmployee).filter(HrEmployee.id == req.employee_id).first()
    if not emp:
        raise HTTPException(404, "Employee not found")
    comp = db.query(ResCompany).filter(ResCompany.id == emp.company_id).first()
    eosb = compute_eosb(emp.country_code, emp.wage, req.years_of_service)
    final_amt = round(eosb + req.leave_encashment - req.loan_deduction, 2)
    sep = HrSeparation(
        employee_id=emp.id, employee_name=emp.name, country_code=emp.country_code,
        currency=comp.currency if comp else "INR", resignation_date=req.resignation_date,
        last_working_day=req.last_working_day, years_of_service=req.years_of_service,
        eosb_amount=eosb, leave_encashment=req.leave_encashment,
        loan_deduction=req.loan_deduction, final_settlement=final_amt, state="submitted",
    )
    db.add(sep)
    db.commit()
    db.refresh(sep)
    return to_dict(sep)


@app.get("/api/v1/chatter/{model_name}/{res_id}")
def get_chatter(model_name: str, res_id: int, db: Session = Depends(get_db)):
    msgs = db.query(ChatterMessage).filter(ChatterMessage.model_name == model_name, ChatterMessage.res_id == res_id).order_by(ChatterMessage.id.desc()).all()
    return [to_dict(m) for m in msgs]


@app.post("/api/v1/chatter")
def post_chatter(req: ChatterCreate, db: Session = Depends(get_db)):
    m = ChatterMessage(model_name=req.model_name, res_id=req.res_id, author=req.author, body=req.body, message_type=req.message_type)
    db.add(m)
    db.commit()
    db.refresh(m)
    return to_dict(m)


@app.patch("/api/v1/employees/{emp_id}")
def update_employee(emp_id: int, payload: dict, db: Session = Depends(get_db)):
    emp = db.query(HrEmployee).filter(HrEmployee.id == emp_id).first()
    if not emp:
        raise HTTPException(404, "Employee not found")
    for k, v in payload.items():
        if hasattr(emp, k) and k != "id":
            setattr(emp, k, v)
    db.commit()
    db.refresh(emp)
    add_chatter(db, "hr.employee", emp.id, "HR Administrator", "Updated employee profile details.", "notification")
    return to_dict(emp)


@app.post("/api/v1/departments")
def create_department(payload: dict, db: Session = Depends(get_db)):
    dept = HrDepartment(
        name=payload["name"],
        company_id=int(payload.get("company_id", 1)),
        manager_name=payload.get("manager_name", ""),
        parent_department=payload.get("parent_department", "Corporate"),
    )
    db.add(dept)
    db.commit()
    db.refresh(dept)
    return to_dict(dept)


@app.post("/api/v1/jobs")
def create_job(payload: dict, db: Session = Depends(get_db)):
    job = HrJob(
        name=payload["name"],
        company_id=int(payload.get("company_id", 1)),
        no_of_recruitment=int(payload.get("no_of_recruitment", 1)),
        is_published=bool(payload.get("is_published", True)),
        location=payload.get("location", "Head Office"),
        description=payload.get("description", ""),
    )
    db.add(job)
    db.commit()
    db.refresh(job)
    return to_dict(job)


@app.patch("/api/v1/jobs/{job_id}/toggle")
def toggle_job_publish(job_id: int, db: Session = Depends(get_db)):
    job = db.query(HrJob).filter(HrJob.id == job_id).first()
    if not job:
        raise HTTPException(404, "Job not found")
    job.is_published = not job.is_published
    db.commit()
    return to_dict(job)


@app.post("/api/v1/devices")
def create_device(payload: dict, db: Session = Depends(get_db)):
    dev = BiometricDevice(
        name=payload["name"],
        ip_address=payload["ip_address"],
        protocol=payload.get("protocol", "ZKTeco TCP/IP"),
        branch=payload.get("branch", "Head Office"),
        company_id=int(payload.get("company_id", 1)),
        status="online",
        last_sync=datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        total_punches=0,
    )
    db.add(dev)
    db.commit()
    db.refresh(dev)
    return to_dict(dev)


@app.post("/api/v1/leave-allocations")
def create_leave_allocation(payload: dict, db: Session = Depends(get_db)):
    emp = db.query(HrEmployee).filter(HrEmployee.id == int(payload["employee_id"])).first()
    if not emp:
        raise HTTPException(404, "Employee not found")
    alloc = HrLeaveAllocation(
        employee_id=emp.id,
        employee_name=emp.name,
        leave_type_name=payload["leave_type_name"],
        number_of_days=float(payload.get("number_of_days", 10)),
        state="validate",
    )
    db.add(alloc)
    db.commit()
    db.refresh(alloc)
    return to_dict(alloc)


@app.post("/api/v1/holidays")
def create_holiday(payload: dict, db: Session = Depends(get_db)):
    hol = PublicHoliday(
        name=payload["name"],
        country_code=payload.get("country_code", "IN"),
        date=payload["date"],
        is_optional=bool(payload.get("is_optional", False)),
    )
    db.add(hol)
    db.commit()
    db.refresh(hol)
    return to_dict(hol)


@app.patch("/api/v1/work-entries/{entry_id}/state")
def update_work_entry_state(entry_id: int, state: str, db: Session = Depends(get_db)):
    we = db.query(HrWorkEntry).filter(HrWorkEntry.id == entry_id).first()
    if not we:
        raise HTTPException(404, "Work entry not found")
    we.state = state
    db.commit()
    return to_dict(we)


@app.post("/api/v1/payroll/simulate")
def simulate_payroll(payload: dict):
    return compute_country_payroll(
        country_code=payload.get("country_code", "IN"),
        basic_wage=float(payload.get("basic_wage", 50000)),
        allowances=float(payload.get("allowances", 15000)),
        is_national=bool(payload.get("is_national", True)),
        overtime_pay=float(payload.get("overtime_pay", 0)),
        bonus_arrears=float(payload.get("bonus_arrears", 0)),
        unpaid_deduction=float(payload.get("unpaid_deduction", 0)),
        loan_recovery=float(payload.get("loan_recovery", 0)),
    )


@app.patch("/api/v1/separations/{sep_id}/state")
def update_separation_state(sep_id: int, state: str, db: Session = Depends(get_db)):
    sep = db.query(HrSeparation).filter(HrSeparation.id == sep_id).first()
    if not sep:
        raise HTTPException(404, "Separation case not found")
    sep.state = state
    db.commit()
    return to_dict(sep)


@app.put("/api/v1/settings")
def update_settings(payload: dict, db: Session = Depends(get_db)):
    row = db.query(SystemSetting).filter(SystemSetting.key == "attendance_config").first()
    if not row:
        row = SystemSetting(key="attendance_config", value_json=json.dumps(payload))
        db.add(row)
    else:
        curr = json.loads(row.value_json)
        curr.update(payload)
        row.value_json = json.dumps(curr)
    db.commit()
    return json.loads(row.value_json)


@app.post("/api/v1/users")
def create_user(payload: dict, db: Session = Depends(get_db)):
    u = SysUser(
        name=payload["name"],
        email=payload["email"],
        role=payload.get("role", "User"),
        company_name=payload.get("company_name", "Nexus Tech India Pvt Ltd"),
        self_attendance_edit=bool(payload.get("self_attendance_edit", True)),
        portal_access=bool(payload.get("portal_access", True)),
    )
    db.add(u)
    db.commit()
    db.refresh(u)
    return to_dict(u)


@app.patch("/api/v1/users/{user_id}")
def update_user(user_id: int, payload: dict, db: Session = Depends(get_db)):
    u = db.query(SysUser).filter(SysUser.id == user_id).first()
    if not u:
        raise HTTPException(404, "User not found")
    for k in ("role", "self_attendance_edit", "portal_access", "active", "company_name"):
        if k in payload:
            setattr(u, k, payload[k])
    db.commit()
    return to_dict(u)


@app.post("/api/v1/employees/{emp_id}/duplicate")
def duplicate_employee(emp_id: int, db: Session = Depends(get_db)):
    src = db.query(HrEmployee).filter(HrEmployee.id == emp_id).first()
    if not src:
        raise HTTPException(404, "Employee not found")
    count = db.query(HrEmployee).count() + 1
    copy = HrEmployee(
        employee_code=f"{src.country_code}-{count:03d}",
        name=f"{src.name} (Copy)",
        job_title=src.job_title,
        work_email=src.work_email,
        work_phone=src.work_phone,
        mobile_phone=src.mobile_phone,
        company_id=src.company_id,
        country_code=src.country_code,
        branch=src.branch,
        department_name=src.department_name,
        manager_name=src.manager_name,
        wage=src.wage,
        allowances=src.allowances,
    )
    db.add(copy)
    db.commit()
    db.refresh(copy)
    return to_dict(copy)


@app.delete("/api/v1/employees/{emp_id}")
def delete_employee(emp_id: int, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "employees", "delete")
    emp = db.query(HrEmployee).filter(HrEmployee.id == emp_id).first()
    if not emp:
        raise HTTPException(404, "Employee not found")
    name = emp.name
    db.delete(emp)
    db.commit()
    log_audit(db, current_user, "DELETE_EMPLOYEE", "employees", record_id=str(emp_id), prev_val=name)
    return {"deleted": emp_id}


# --- RBAC, Configurable Workflows, Attendance Corrections, Audit Logs & Notifications ---
@app.get("/api/v1/rbac/config")
def get_rbac(current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    return get_rbac_config(db)


@app.put("/api/v1/rbac/config")
def update_rbac(payload: dict, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "settings", "configure")
    saved = set_json_setting(db, "rbac_config", payload)
    log_audit(db, current_user, "UPDATE_RBAC_MATRIX", "settings", record_id="rbac_config", new_val="Updated role permissions")
    return saved


@app.get("/api/v1/workflows/config")
def get_workflows(current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    return get_approval_workflows(db)


@app.put("/api/v1/workflows/config")
def update_workflows(payload: dict, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "settings", "configure")
    saved = set_json_setting(db, "approval_workflows", payload)
    log_audit(db, current_user, "UPDATE_APPROVAL_WORKFLOWS", "settings", record_id="approval_workflows", new_val="Updated workflow stages")
    return saved


@app.get("/api/v1/attendance-corrections")
def list_attendance_corrections(current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    items = get_json_setting(db, "attendance_corrections", [])
    if current_user.get("role_key") == "employee":
        return [c for c in items if c.get("employee_id") == current_user.get("employee_id")]
    return items


@app.post("/api/v1/attendance-corrections")
def create_attendance_correction(payload: dict, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "attendance", "create")
    emp_id = int(payload.get("employee_id") or current_user.get("employee_id") or 1)
    emp = db.query(HrEmployee).filter(HrEmployee.id == emp_id).first()
    items = get_json_setting(db, "attendance_corrections", [])
    rec = {
        "id": (max([c.get("id", 0) for c in items], default=0) + 1),
        "employee_id": emp_id,
        "employee_name": emp.name if emp else current_user.get("name", "Employee"),
        "date": payload.get("date", datetime.utcnow().strftime("%Y-%m-%d")),
        "requested_check_in": payload.get("requested_check_in", "09:00"),
        "requested_check_out": payload.get("requested_check_out", "18:00"),
        "reason": payload.get("reason", ""),
        "state": "manager_pending",
        "created_at": datetime.utcnow().strftime("%Y-%m-%d %H:%M"),
    }
    items.insert(0, rec)
    set_json_setting(db, "attendance_corrections", items)
    push_notification(db, ["manager", "hr_admin"], "Attendance Correction", f"{rec['employee_name']} requested attendance correction for {rec['date']}.", "attendance", emp_id)
    log_audit(db, current_user, "CREATE_ATT_CORRECTION", "attendance", record_id=str(rec["id"]), new_val=rec["date"], reason=rec["reason"])
    return rec


@app.patch("/api/v1/attendance-corrections/{corr_id}/action")
def action_attendance_correction(corr_id: int, payload: dict, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    require_permission(db, current_user, "attendance", "approve")
    action = payload.get("action", "approve")
    items = get_json_setting(db, "attendance_corrections", [])
    target = next((c for c in items if c.get("id") == corr_id), None)
    if not target:
        raise HTTPException(404, "Correction request not found")
    if target.get("employee_id") == current_user.get("employee_id") and current_user.get("role_key") in ("employee", "manager"):
        raise HTTPException(403, "Cannot approve your own attendance correction")
    prev = target["state"]
    if action == "reject":
        target["state"] = "rejected"
    elif current_user.get("role_key") == "manager" and prev == "manager_pending":
        target["state"] = "hr_pending"
    else:
        target["state"] = "approved"
    set_json_setting(db, "attendance_corrections", items)
    push_notification(db, ["employee", "manager", "hr_admin"], "Attendance Correction Updated", f"{target['employee_name']}'s correction ({target['date']}) is {target['state']}.", "attendance", target["employee_id"])
    log_audit(db, current_user, f"ATT_CORRECTION_{target['state'].upper()}", "attendance", record_id=str(corr_id), prev_val=prev, new_val=target["state"])
    return target


@app.get("/api/v1/audit-logs")
def get_audit_logs(current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user.get("role_key") not in ("system_admin", "hr_admin"):
        raise HTTPException(403, "Audit logs are restricted to Administrators")
    return get_json_setting(db, "audit_logs", [])


@app.post("/api/v1/notifications/read-all")
def mark_notifications_read(current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    items = get_json_setting(db, "notifications", [])
    for n in items:
        n["read"] = True
    set_json_setting(db, "notifications", items)
    return {"ok": True}


@app.get("/api/v1/auth/me")
def auth_me(current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    rbac = get_rbac_config(db)
    role_cfg = rbac.get(current_user.get("role_key", "employee"), DEFAULT_ROLE_PERMISSIONS["employee"])
    return {
        **current_user,
        "dashboard_type": role_cfg.get("dashboard_type"),
        "allowed_modules": role_cfg.get("allowed_modules", []),
        "permissions": role_cfg.get("modules", {}),
    }


@app.get("/api/v1/auth/my-permissions")
def auth_my_permissions(current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    rbac = get_rbac_config(db)
    role_cfg = rbac.get(current_user.get("role_key", "employee"), DEFAULT_ROLE_PERMISSIONS["employee"])
    return {"role_key": current_user.get("role_key"), "scope": role_cfg.get("scope"), "modules": role_cfg.get("modules", {})}


@app.get("/api/v1/approvals/my-inbox")
def get_approval_inbox(current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    all_emps = [to_dict(e) for e in db.query(HrEmployee).all()]
    inbox = []

    if has_permission(db, current_user, "timeoff.view"):
        for lv in db.query(HrLeave).order_by(HrLeave.id.desc()).all():
            if can_access_record(db, current_user, "timeoff", lv.employee_id, all_emps):
                status = "pending" if lv.state in ("confirm", "validate1") else "approved" if lv.state == "validate" else "rejected"
                inbox.append({
                    "uid": f"leave-{lv.id}",
                    "module": "leave",
                    "record_id": lv.id,
                    "employee_id": lv.employee_id,
                    "employee_name": lv.employee_name,
                    "request_type": f"Leave: {lv.leave_type_name}",
                    "submission_date": lv.date_from,
                    "details": f"{lv.date_from} → {lv.date_to} ({lv.number_of_days}d)",
                    "previous_stage": "Manager Approved" if lv.state == "validate1" else "Submitted",
                    "raw_state": lv.state,
                    "status": status,
                })

    if has_permission(db, current_user, "attendance.view"):
        for c in get_json_setting(db, "attendance_corrections", []):
            if can_access_record(db, current_user, "attendance", c.get("employee_id", 0), all_emps):
                st = c.get("state", "manager_pending")
                status = "pending" if st in ("manager_pending", "hr_pending") else "approved" if st == "approved" else "rejected"
                inbox.append({
                    "uid": f"att-{c['id']}",
                    "module": "attendance",
                    "record_id": c["id"],
                    "employee_id": c.get("employee_id"),
                    "employee_name": c.get("employee_name"),
                    "request_type": "Attendance Correction",
                    "submission_date": c.get("date"),
                    "details": f"{c.get('requested_check_in')}–{c.get('requested_check_out')} • {c.get('reason', '')}",
                    "previous_stage": "Manager Approved" if st == "hr_pending" else "Submitted",
                    "raw_state": st,
                    "status": status,
                })

    if has_permission(db, current_user, "expenses.view"):
        for ex in db.query(HrExpense).order_by(HrExpense.id.desc()).all():
            if can_access_record(db, current_user, "expenses", ex.employee_id, all_emps):
                status = "pending" if ex.state == "reported" else "approved" if ex.state in ("approved", "done") else "rejected"
                inbox.append({
                    "uid": f"exp-{ex.id}",
                    "module": "expenses",
                    "record_id": ex.id,
                    "employee_id": ex.employee_id,
                    "employee_name": ex.employee_name,
                    "request_type": f"Expense: {ex.name}",
                    "submission_date": ex.date,
                    "details": f"{ex.currency} {ex.total_amount}",
                    "previous_stage": "Submitted",
                    "raw_state": ex.state,
                    "status": status,
                })

    return inbox


@app.post("/api/v1/approvals/{module}/{record_id}/action")
def unified_approval_action(module: str, record_id: int, payload: dict, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    action = payload.get("action", "approve")  # approve | reject | request_changes
    comment = payload.get("comments", "")
    role_key = current_user.get("role_key", "employee")

    if module == "leave":
        mapped = "validate1" if (action == "approve" and role_key == "manager") else "validate" if action == "approve" else "refuse"
        return action_leave(record_id, LeaveAction(action=mapped, remark=comment or f"{action} via Approval Inbox"), current_user, db)
    if module == "attendance":
        return action_attendance_correction(record_id, {"action": "approve" if action == "approve" else "reject"}, current_user, db)
    if module == "expenses":
        mapped = "approved" if action == "approve" else "refused"
        return update_expense_state(record_id, mapped, current_user, db)
    raise HTTPException(400, f"Unsupported approval module: {module}")
