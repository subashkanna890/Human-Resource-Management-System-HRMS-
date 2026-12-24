"""Expiring documents, final settlement figures, the salary bank file and the demo logins."""
import csv
import io
from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import people_models as pm
from app.models.models import HrEmployee, SysUser, UserCredential
from app.models.payroll_models import EmployeeSalaryContract, PayrollPayslip, PayrollRun
from app.services import people

from app.services.rbac import PERSONA_DIRECTORY, get_current_user, get_json_setting, log_audit, set_json_setting
from app.services.statutory import compute_eosb

router = APIRouter(prefix="/api/v1")
HR = ("hr_admin", "system_admin")
DEMO_OFF = "demo_logins_off"


def _need_hr(user):
    if user["role_key"] not in HR:
        raise HTTPException(403, "Only HR can do this")


@router.get("/expiring")
def expiring(days: int = 60, user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    """Documents that have expired or will within `days`."""
    until = (date.today() + timedelta(days=max(0, min(days, 730)))).isoformat()
    names = {e.id: e.name for e in db.query(HrEmployee)}
    out = []
    for d in db.query(pm.EmployeeDocument).filter(pm.EmployeeDocument.expiry != "").order_by(pm.EmployeeDocument.expiry):
        if d.expiry <= until and (user["role_key"] in HR or d.employee_id == user.get("employee_id")):
            out.append({"id": d.id, "title": d.title, "employee_id": d.employee_id, "employee_name": names.get(d.employee_id, ""),
                        "expiry": d.expiry, "days_left": (date.fromisoformat(d.expiry) - date.today()).days})
    return out


@router.get("/separations/preview")
def settlement_preview(employee_id: int, last_working_day: str, user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    _need_hr(user)
    emp = db.query(HrEmployee).filter(HrEmployee.id == employee_id).first()
    if not emp:
        raise HTTPException(404, "Employee not found")
    try:
        last = date.fromisoformat(last_working_day)
        joined = date.fromisoformat((emp.contract_start or "")[:10])
    except ValueError:
        raise HTTPException(400, "Check the joining date of the employee and the last working day")
    if last < joined:
        raise HTTPException(400, "The last working day is before the joining date")
    years = round((last - joined).days / 365.25, 2)
    contract = db.query(EmployeeSalaryContract).filter(EmployeeSalaryContract.employee_id == emp.id).order_by(EmployeeSalaryContract.id.desc()).first()
    monthly = float(contract.monthly_gross_target) if contract else float((emp.wage or 0) + (emp.allowances or 0))
    basic = float(emp.wage or 0) or monthly
    # India pays gratuity only after five years.
    gratuity = 0.0 if emp.country_code == "IN" and years < 5 else compute_eosb(emp.country_code, basic, years)
    annual = next((p.leave_type_name for p in db.query(pm.LeavePolicy).filter(pm.LeavePolicy.company_id == emp.company_id, pm.LeavePolicy.enabled == True)
                   if "annual" in p.leave_type_name.lower()), "")
    unused = 0.0
    if annual:
        entitled, used = people.balance(db, emp, annual, str(last.year))[:2]
        earned = float(entitled or 0) * last.timetuple().tm_yday / 365
        unused = round(max(0.0, earned - float(used or 0)), 2)
    encash = round(unused * basic / 30, 2)
    loans = 0.0
    for loan in db.query(pm.Loan).filter(pm.Loan.employee_id == emp.id, pm.Loan.status != "closed"):
        loans += float(loan.principal) - float(people.recovered(db, loan))
    return {"employee_id": emp.id, "years_of_service": years, "basic_wage": basic, "gratuity": gratuity,
            "unused_leave_days": unused, "leave_encashment": encash, "loan_deduction": round(loans, 2),
            "final_settlement": round(gratuity + encash - loans, 2)}


@router.get("/payroll/runs/{run_id}/bank-file")
def bank_file(run_id: int, user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    """A CSV of net salaries for the bank's bulk upload."""
    _need_hr(user)
    run = db.query(PayrollRun).filter(PayrollRun.id == run_id).first()
    if not run:
        raise HTTPException(404, "Payroll run not found")
    if run.status not in ("approved", "locked", "paid"):
        raise HTTPException(400, "Approve the payroll run before making the bank file")
    text, missing = io.StringIO(), []
    out = csv.writer(text, lineterminator="\n")
    out.writerow(["Employee code", "Name", "IBAN / Account", "Currency", "Net amount", "Reference"])
    total = 0.0
    for slip in db.query(PayrollPayslip).filter(PayrollPayslip.payroll_run_id == run.id).order_by(PayrollPayslip.employee_code):
        emp = db.get(HrEmployee, slip.employee_id)
        iban = (emp.bank_iban or "").strip() if emp else ""
        if not iban:
            missing.append(slip.employee_name)
            continue
        # A leading = + - @ would be run as a formula by a spreadsheet.
        safe = [("'" + v) if v[:1] in "=+-@" else v for v in (slip.employee_code, slip.employee_name, iban)]
        out.writerow([*safe, slip.currency, f"{float(slip.net_payable):.2f}", run.run_number])
        total += float(slip.net_payable)
    return {"filename": f"salary-{run.run_number.replace('/', '-')}.csv", "content": text.getvalue(),
            "total": round(total, 2), "missing": missing}


class DemoIn(BaseModel):
    enabled: bool


@router.get("/demo-logins")
def demo_logins(user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    _need_hr(user)
    return {"enabled": not get_json_setting(db, DEMO_OFF, False)}


@router.put("/demo-logins")
def set_demo_logins(req: DemoIn, user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if user["role_key"] != "system_admin":
        raise HTTPException(403, "Only a system administrator can change this")
    if not req.enabled:
        email = (user.get("email") or "").lower()
        own = db.query(SysUser).filter(SysUser.email.ilike(email)).first()
        if email in PERSONA_DIRECTORY or not own or not db.get(UserCredential, email):
            raise HTTPException(400, "First create your own System Administrator user, sign in with it, then switch these off")
    set_json_setting(db, DEMO_OFF, not req.enabled)
    log_audit(db, user, "DEMO_LOGINS", "settings", new_val="on" if req.enabled else "off")
    return {"enabled": req.enabled}
