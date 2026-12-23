"""A login for each employee, and leave requests that make sense."""
from datetime import date

from fastapi import HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.models import HrEmployee, HrLeave, HrLeaveAllocation, HrLeaveType, ResCompany, SysUser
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
    kind = db.query(HrLeaveType).filter(HrLeaveType.name == leave_type, HrLeaveType.country_code == emp.country_code).first()
    given = sum(a.number_of_days for a in db.query(HrLeaveAllocation).filter(
        HrLeaveAllocation.employee_id == emp.id, HrLeaveAllocation.leave_type_name == leave_type,
        HrLeaveAllocation.state == "validate"))
    if not kind and not given:
        # Allow the plain names older screens send ("Annual Leave" for "Annual Leave (UAE Labor Law)").
        kind = db.query(HrLeaveType).filter(HrLeaveType.country_code == emp.country_code,
                                            HrLeaveType.name.ilike(f"%{leave_type.split()[0] if leave_type.split() else '-'}%")).first()
        if not kind:
            raise HTTPException(400, "Choose a leave type from the list")
    open_leaves = db.query(HrLeave).filter(HrLeave.employee_id == emp.id, HrLeave.state.notin_(["refuse", "cancel"])).all()
    if any(l.date_from <= end and l.date_to >= start for l in open_leaves):
        raise HTTPException(400, "There is already leave on some of these dates")
    if kind and kind.is_unpaid:
        return
    entitled = given or kind.max_leaves
    used = sum(l.number_of_days for l in open_leaves if l.leave_type_name == leave_type and l.date_from[:4] == start[:4])
    if days > entitled - used:
        raise HTTPException(400, f"Only {max(entitled - used, 0):g} day(s) of {leave_type} are left")
