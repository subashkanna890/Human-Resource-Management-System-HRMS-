"""A login for each employee, and leave requests that make sense."""
from datetime import date

from fastapi import HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.models import HrEmployee, HrLeave, HrLeaveType, ResCompany, SysUser
from app.services import people
from app.services.notify import _real


def ensure_login(db: Session, emp: HrEmployee):
    """Creates the employee's app login from their work email, if it is a real address."""
    email = (emp.work_email or "").strip().lower()
    if not _real(email):
        return None
    account = (db.query(SysUser).execution_options(all_companies=True)
               .filter(func.lower(SysUser.email) == email).first())
    if not account:
        company = db.get(ResCompany, emp.company_id)
        account = SysUser(name=emp.name, email=email, role="User", company_name=company.name if company else "")
        db.add(account)
        db.commit()
    return account


def check_leave(db: Session, emp: HrEmployee, leave_type: str, start: str, end: str, days: float) -> None:
    try:
        first, last = date.fromisoformat(start), date.fromisoformat(end)
    except ValueError:
        raise HTTPException(400, "Enter valid dates")
    if last < first:
        raise HTTPException(400, "The end date is before the start date")
    if days <= 0 or days > (last - first).days + 1:
        raise HTTPException(400, "The number of days does not match the dates")
    known = (db.query(HrLeaveType).filter(HrLeaveType.name == leave_type, HrLeaveType.country_code == emp.country_code).first()
             or people.policy_for(db, emp, leave_type) or leave_type == people.COMP_OFF)
    if not known:
        # Older screens send the plain name ("Annual Leave" for "Annual Leave (UAE Labor Law)").
        word = leave_type.split()[0] if leave_type.split() else "-"
        if not db.query(HrLeaveType).filter(HrLeaveType.country_code == emp.country_code, HrLeaveType.name.ilike(f"%{word}%")).first():
            raise HTTPException(400, "Choose a leave type from the list")
    policy = people.policy_for(db, emp, leave_type)
    if policy and not policy.enabled:
        raise HTTPException(400, f"{leave_type} is switched off for you")
    open_leaves = db.query(HrLeave).filter(HrLeave.employee_id == emp.id, HrLeave.state.notin_(["refuse", "cancel"])).all()
    if any(l.date_from <= end and l.date_to >= start for l in open_leaves):
        raise HTTPException(400, "There is already leave on some of these dates")
    if not known:
        return
    found = people.balance(db, emp, leave_type, start[:4])
    if found and days > found[0] - found[1]:
        raise HTTPException(400, f"Only {max(found[0] - found[1], 0):g} day(s) of {leave_type} are left")
