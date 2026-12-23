"""Keeps each company's records to its own people.

The signed-in person's company is put on the database session, and every query and new
record on that session is checked against it, so no route has to remember to filter.
System administrators and the built-in group accounts see all companies.
"""
from fastapi import HTTPException
from sqlalchemy import event, func, or_, select
from sqlalchemy.orm import Session, with_loader_criteria

from app.models import models, payroll_models, people_models
from app.models.models import HrEmployee, ResCompany, SysUser

_MODELS = [
    m for module in (models, payroll_models, people_models) for m in vars(module).values()
    if isinstance(m, type) and hasattr(m, "__table__")
]
# Mail records use an empty company for "shared by everyone" and are admin-only.
BY_COMPANY = [m for m in _MODELS if "company_id" in m.__table__.columns
              and m.__name__ not in ("MailServer", "InboundMail", "EmailLog")]
BY_EMPLOYEE = [m for m in _MODELS if "employee_id" in m.__table__.columns and m not in BY_COMPANY]


def company_of(db: Session, user: dict):
    """The one company this person belongs to, or None if they look after all of them."""
    from app.services.rbac import PERSONA_DIRECTORY

    email = (user.get("email") or "").lower()
    if user.get("role_key") == "system_admin" or email in PERSONA_DIRECTORY:
        return None
    emp = db.query(HrEmployee).filter(func.lower(HrEmployee.work_email) == email).first()
    if emp:
        return emp.company_id
    account = db.query(SysUser).filter(func.lower(SysUser.email) == email).first()
    company = db.query(ResCompany).filter(ResCompany.name == account.company_name).first() if account else None
    return company.id if company else -1


@event.listens_for(Session, "do_orm_execute")
def _only_own_company(state):
    company_id = state.session.info.get("company_id")
    if company_id is None or not (state.is_select or state.is_update or state.is_delete):
        return
    if state.execution_options.get("all_companies"):
        return
    staff = select(HrEmployee.__table__.c.id).where(HrEmployee.__table__.c.company_id == company_id)
    rules = [with_loader_criteria(m, or_(m.company_id == company_id, m.company_id.is_(None))) for m in BY_COMPANY]
    rules += [with_loader_criteria(m, m.employee_id.in_(staff)) for m in BY_EMPLOYEE]
    rules.append(with_loader_criteria(ResCompany, ResCompany.id == company_id))
    name = select(ResCompany.__table__.c.name).where(ResCompany.__table__.c.id == company_id).scalar_subquery()
    rules.append(with_loader_criteria(SysUser, SysUser.company_name == name))
    state.statement = state.statement.options(*rules)


@event.listens_for(Session, "before_flush")
def _no_writing_elsewhere(db, _context, _instances):
    company_id = db.info.get("company_id")
    if company_id is None:
        return
    for obj in list(db.new) + list(db.dirty):
        target = getattr(obj, "company_id", None)
        if type(obj) in BY_COMPANY and target not in (None, company_id):
            raise HTTPException(403, "That record belongs to another company")
        if type(obj) in BY_EMPLOYEE and obj.employee_id:
            with db.no_autoflush:
                if not db.query(HrEmployee.id).filter(HrEmployee.id == obj.employee_id).first():
                    raise HTTPException(403, "That employee belongs to another company")
