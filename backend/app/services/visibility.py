"""Who may see the records kept as lists in settings (helpdesk, appraisals, shifts, assets,
announcements, notifications, audit log). Database tables are separated in tenancy.py; these
are not tables, so they are filtered here."""
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.models import HrEmployee, SysUser


def _staff(db: Session) -> set:
    """Employee ids of the signed-in person's company (the session already filters them)."""
    return {row.id for row in db.query(HrEmployee.id)}


def can_see(db: Session, user: dict, item: dict, personal: bool = True, staff: set = None) -> bool:
    company_id = db.info.get("company_id")
    emp_id = item.get("employee_id") or 0
    if company_id is not None:
        if emp_id:
            if emp_id not in (staff if staff is not None else _staff(db)):
                return False
        elif item.get("company_id") not in (None, company_id):
            return False
    role = user.get("role_key")
    if not personal or role in ("system_admin", "hr_admin"):
        return True
    me = user.get("employee_id") or 0
    if emp_id and emp_id == me:
        return True
    if role == "manager" and emp_id:
        return bool(db.query(HrEmployee.id).filter(HrEmployee.id == emp_id, HrEmployee.manager_id == me).first())
    return False


def visible(db: Session, user: dict, items: list, personal: bool = True) -> list:
    staff = _staff(db) if db.info.get("company_id") is not None else None
    return [it for it in items if can_see(db, user, it, personal, staff)]


def company_log(db: Session, logs: list) -> list:
    """The audit entries written by people of this company."""
    company_id = db.info.get("company_id")
    if company_id is None:
        return logs
    emails = {e.lower() for (e,) in db.query(func.lower(HrEmployee.work_email)) if e}
    emails |= {e.lower() for (e,) in db.query(func.lower(SysUser.email)) if e}
    staff = _staff(db)
    return [x for x in logs if x.get("employee_id") in staff or str(x.get("user_email", "")).lower() in emails]
