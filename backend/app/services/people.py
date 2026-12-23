"""Approval chains, leave entitlement and loan recovery."""
from sqlalchemy.orm import Session

from app.models.models import HrEmployee, HrLeave, HrLeaveAllocation, HrLeaveType
from app.models.payroll_models import PayrollAdjustment, PayrollPeriod, PayrollRun
from app.models.people_models import ApprovalFlow, LeavePolicy, Loan, LoanInstalment

KINDS = ("leave", "general", "advance", "loan", "compoff")
COMP_OFF = "Compensatory Off"


def flow(db: Session, company_id: int, kind: str) -> list:
    row = db.query(ApprovalFlow).filter(ApprovalFlow.company_id == company_id, ApprovalFlow.kind == kind).first()
    return (row.steps if row else "manager,hr").split(",")


def is_manager_of(user: dict, emp: HrEmployee) -> bool:
    mine = user.get("employee_id")
    if not mine or emp.id == mine:
        return False
    return emp.manager_id == mine or bool(emp.manager_name) and emp.manager_name == str(user.get("name", "")).split(" (")[0]


def policy_for(db: Session, emp: HrEmployee, leave_type: str):
    """The most specific policy wins: this employee, then their department, then the company."""
    rows = db.query(LeavePolicy).filter(LeavePolicy.company_id == emp.company_id, LeavePolicy.leave_type_name == leave_type).all()
    for match in (lambda p: p.scope == "employee" and p.employee_id == emp.id,
                  lambda p: p.scope == "group" and p.group_name == emp.department_name,
                  lambda p: p.scope == "company"):
        found = next((p for p in rows if match(p)), None)
        if found:
            return found
    return None


def balance(db: Session, emp: HrEmployee, leave_type: str, year: str):
    """(entitled, used) days, or None when the type is not limited."""
    kind = db.query(HrLeaveType).filter(HrLeaveType.name == leave_type, HrLeaveType.country_code == emp.country_code).first()
    if kind and kind.is_unpaid:
        return None
    policy = policy_for(db, emp, leave_type)
    given = sum(a.number_of_days for a in db.query(HrLeaveAllocation).filter(
        HrLeaveAllocation.employee_id == emp.id, HrLeaveAllocation.leave_type_name == leave_type,
        HrLeaveAllocation.state == "validate"))
    if policy and not policy.enabled:
        entitled = 0
    elif given:
        entitled = given
    elif policy:
        entitled = policy.days
    else:
        entitled = kind.max_leaves if kind else 0
    used = sum(l.number_of_days for l in db.query(HrLeave).filter(
        HrLeave.employee_id == emp.id, HrLeave.leave_type_name == leave_type, HrLeave.state.notin_(["refuse", "cancel"]))
        if l.date_from[:4] == year or leave_type == COMP_OFF)
    return entitled, used


def recovered(db: Session, loan: Loan) -> float:
    """Money actually taken: instalments in months whose payroll is locked or paid."""
    done = {r.period_id for r in db.query(PayrollRun).filter(
        PayrollRun.company_id == loan.company_id, PayrollRun.status.in_(["locked", "paid"]))}
    return round(sum(i.amount for i in db.query(LoanInstalment).filter(LoanInstalment.loan_id == loan.id) if i.period_id in done), 2)


def schedule_loan_recovery(db: Session, company_id: int, period: PayrollPeriod) -> None:
    """Called before a run is calculated: this month's instalment of every running loan."""
    code = period.period_code[:7]
    live = {r.period_id for r in db.query(PayrollRun).filter(PayrollRun.company_id == company_id, PayrollRun.status != "cancelled")}
    for loan in db.query(Loan).filter(Loan.company_id == company_id).all():
        for old in db.query(LoanInstalment).filter(LoanInstalment.loan_id == loan.id, LoanInstalment.period_id == period.id).all():
            row = db.get(PayrollAdjustment, old.adjustment_id)
            if row:
                db.delete(row)
            db.delete(old)
        db.flush()
        if loan.status != "active" or code < loan.start_period:
            continue
        planned = sum(i.amount for i in db.query(LoanInstalment).filter(LoanInstalment.loan_id == loan.id) if i.period_id in live)
        due = round(min(loan.monthly, loan.principal - planned), 2)
        if due <= 0:
            continue
        adj = PayrollAdjustment(company_id=company_id, employee_id=loan.employee_id, period_id=period.id,
                                adjustment_type=f"{loan.kind}_recovery", component_code=loan.kind.upper(), amount=due,
                                reason=f"instalment #{loan.id}", status="approved")
        db.add(adj)
        db.flush()
        db.add(LoanInstalment(company_id=company_id, employee_id=loan.employee_id, loan_id=loan.id, period_id=period.id,
                              adjustment_id=adj.id, amount=due))
    db.flush()
