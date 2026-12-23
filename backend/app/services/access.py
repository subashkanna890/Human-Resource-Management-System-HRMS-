"""Who may change what.

Sign-in is enforced by middleware in main.py. This adds the permission check for the
routes that had none, using the same Access Rights matrix the settings screen edits.
"""
from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.models import HrAttendance, HrEmployee
from app.services.auth import user_from_header
from app.services.rbac import can_access_record, has_permission

# What people may change on their own profile.
OWN_PROFILE = {
    "work_phone", "mobile_phone", "personal_email", "private_address", "emergency_contact",
    "emergency_phone", "marital_status", "gender", "avatar_url", "skills_json", "resume_json", "documents_json",
}
ADMINS = ("hr_admin", "system_admin")

# (method, route) -> the module and actions, any one of which is enough
NEEDS = {
    ("POST", "/api/v1/companies"): ("companies", "create"),
    ("PATCH", "/api/v1/companies/{company_id}"): ("companies", "edit"),
    ("PATCH", "/api/v1/companies/{company_id}/activate"): ("companies", "edit"),
    ("POST", "/api/v1/employees"): ("employees", "create"),
    ("POST", "/api/v1/employees/{emp_id}/duplicate"): ("employees", "create"),
    ("POST", "/api/v1/departments"): ("employees", "create"),
    ("POST", "/api/v1/jobs"): ("recruitment", "create"),
    ("PATCH", "/api/v1/jobs/{job_id}/toggle"): ("recruitment", "create"),
    ("PATCH", "/api/v1/recruitment/applicants/{app_id}/meta"): ("recruitment", "edit"),
    ("PATCH", "/api/v1/recruitment/applicants/{app_id}/stage"): ("recruitment", "edit"),
    ("POST", "/api/v1/recruitment/applicants/{app_id}/refuse"): ("recruitment", "edit"),
    ("POST", "/api/v1/recruitment/applicants/{app_id}/restore"): ("recruitment", "edit"),
    ("POST", "/api/v1/recruitment/applicants/{app_id}/hire"): ("recruitment", "create"),
    ("POST", "/api/v1/leave-allocations"): ("timeoff", "configure"),
    ("POST", "/api/v1/holidays"): ("timeoff", "configure"),
    ("PATCH", "/api/v1/work-entries/{entry_id}/state"): ("attendance", "approve"),
    ("POST", "/api/v1/separations"): ("separation", "create"),
    ("PATCH", "/api/v1/separations/{sep_id}/state"): ("separation", "approve"),
    ("POST", "/api/v1/payroll/run"): ("payroll", "create", "edit"),
    ("PATCH", "/api/v1/payroll/{slip_id}/state"): ("payroll", "edit", "approve"),
    ("POST", "/api/v1/payroll/simulate"): ("payroll", "create", "edit"),
}
ADMIN_ONLY = {
    ("POST", "/api/v1/devices"),
    ("POST", "/api/v1/devices/{device_id}/sync"),
    ("POST", "/api/v1/devices/{dev_id}/test-connection"),
    ("PATCH", "/api/v1/hr-suite/tickets/{item_id}"),
}
# New records for one employee: your own, or your team's if your role allows it.
FOR_EMPLOYEE = {
    "/api/v1/attendance/punch": ("attendance", "create"),
    "/api/v1/attendance-corrections": ("attendance", "create"),
    "/api/v1/leaves": ("timeoff", "create"),
    "/api/v1/expenses": ("expenses", "create"),
    "/api/v1/timesheets": ("timesheets_fleet", "create"),
    "/api/v1/hr-suite/appraisals": ("employees", "view"),
    "/api/v1/hr-suite/tickets": ("employees", "view"),
}


def _deny(message: str = "You do not have permission to do that"):
    raise HTTPException(403, message)


def _within_scope(db: Session, user: dict, module: str, employee_id) -> bool:
    if employee_id == user.get("employee_id"):
        return True
    staff = [
        {"id": e.id, "name": e.name, "department_name": e.department_name, "manager_name": e.manager_name}
        for e in db.query(HrEmployee).all()
    ]
    return can_access_record(db, user, module, employee_id, staff)


async def enforce_access(request: Request, db: Session = Depends(get_db)):
    method = request.method
    if method in ("GET", "HEAD", "OPTIONS"):
        return
    user = user_from_header(db, request.headers.get("authorization"))
    if not user:
        return  # the public routes; everything else was already turned away
    route = getattr(request.scope.get("route"), "path", "")
    key, role = (method, route), user.get("role_key")

    if key in ADMIN_ONLY and role not in ADMINS:
        _deny()
    if key in NEEDS:
        module, *actions = NEEDS[key]
        if not any(has_permission(db, user, module, a) for a in actions):
            _deny()

    try:
        body = await request.json()
    except Exception:
        body = {}
    if not isinstance(body, dict):
        body = {}

    if method == "POST" and route in FOR_EMPLOYEE:
        module, action = FOR_EMPLOYEE[route]
        if not has_permission(db, user, module, action) and role not in ADMINS:
            _deny()
        try:
            target = int(body.get("employee_id") or 0)
        except (TypeError, ValueError):
            return  # the route's own validation reports the bad value
        if target and role not in ADMINS and not _within_scope(db, user, module, target):
            _deny("You can only do that for yourself or your team")

    if key == ("PATCH", "/api/v1/employees/{emp_id}"):
        emp = db.get(HrEmployee, int(request.path_params["emp_id"]))
        if role == "hr_admin" or role == "system_admin":
            return
        if not emp or emp.id != user.get("employee_id"):
            _deny("You can only edit your own profile")
        changed = {k for k, v in body.items() if hasattr(emp, k) and k != "id" and v != getattr(emp, k)}
        if changed - OWN_PROFILE:
            _deny("Ask HR to change: " + ", ".join(sorted(changed - OWN_PROFILE)).replace("_", " "))

    if key == ("PUT", "/api/v1/attendance/{att_id}"):
        row = db.get(HrAttendance, int(request.path_params["att_id"]))
        if role not in ADMINS and not (
            has_permission(db, user, "attendance", "edit") and row and _within_scope(db, user, "attendance", row.employee_id)
        ):
            _deny()

    if key == ("PATCH", "/api/v1/hr-suite/appraisals/{item_id}") and role not in ADMINS:
        from app.services.rbac import get_json_setting

        item = next((i for i in get_json_setting(db, "hr_suite_appraisals", [])
                     if str(i.get("id")) == request.path_params["item_id"]), None)
        own = item and item.get("employee_id") == user.get("employee_id")
        if role != "manager" and not own:
            _deny("You can only update your own appraisal")
        if role != "manager" and any(k.startswith("manager_") and body[k] != item.get(k) for k in body):
            _deny("Only your manager can rate or comment as manager")

    if key == ("POST", "/api/v1/hr-suite/appraisals") and role == "employee":
        if body.get("manager_rating") or body.get("manager_comment"):
            _deny("Only your manager can rate or comment as manager")
