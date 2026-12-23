import base64
import binascii
import json
from datetime import date, datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import people_models as pm
from app.models.models import HrApplicant, HrEmployee, HrLeaveAllocation, ResCompany
from app.models.payroll_models import EmployeeSalaryContract
from app.services import people
from app.services.rbac import get_current_user, log_audit

router = APIRouter(prefix="/api/v1", tags=["people"])
HR = ("hr_admin", "system_admin")


def _need_hr(user: dict):
    if user["role_key"] not in HR:
        raise HTTPException(403, "Only HR can do that")


def _row(obj, *hide) -> dict:
    return {c.name: getattr(obj, c.name) for c in obj.__table__.columns if c.name not in hide}


def _get(db: Session, model, key: int):
    obj = db.query(model).filter(model.id == key).first()
    if not obj:
        raise HTTPException(404, "Not found")
    return obj


def _company_id(db: Session, user: dict, asked=None) -> int:
    company_id = db.info.get("company_id") or asked
    if not company_id:
        emp = db.get(HrEmployee, user.get("employee_id") or 0)
        company_id = emp.company_id if emp else None
    if not company_id or not db.query(ResCompany).filter(ResCompany.id == company_id).first():
        raise HTTPException(400, "Choose a company")
    return company_id


def _employee(db: Session, employee_id: int) -> HrEmployee:
    emp = db.query(HrEmployee).filter(HrEmployee.id == employee_id).first()
    if not emp:
        raise HTTPException(404, "Employee not found")
    return emp


def _visible_ids(db: Session, user: dict):
    """None for HR (everyone in scope), otherwise yourself and the people you manage."""
    if user["role_key"] in HR:
        return None
    mine = user.get("employee_id") or 0
    return {e.id for e in db.query(HrEmployee).all() if e.id == mine or people.is_manager_of(user, e)}


def _may_see(db: Session, user: dict, employee_id: int):
    ids = _visible_ids(db, user)
    if ids is not None and employee_id not in ids:
        raise HTTPException(403, "You can only see your own records or your team's")


def _date(value: str, label: str, fmt: str = "%Y-%m-%d"):
    try:
        datetime.strptime(value, fmt)
    except (TypeError, ValueError):
        raise HTTPException(400, f"Enter a valid {label}")


# ---------------- company set-up: branches, schedules, leave policy, approval chain ----------------
class BranchIn(BaseModel):
    company_id: int = 0
    name: str = Field(min_length=1, max_length=80)
    city: str = ""
    address: str = ""
    is_active: bool = True


class ScheduleIn(BaseModel):
    company_id: int = 0
    name: str = Field(min_length=1, max_length=80)
    work_days: str = "1,2,3,4,5"
    start_time: str = "09:00"
    end_time: str = "18:00"
    break_minutes: int = Field(60, ge=0, le=480)
    grace_minutes: int = Field(10, ge=0, le=240)
    is_default: bool = False


class PolicyIn(BaseModel):
    company_id: int = 0
    leave_type_name: str = Field(min_length=1, max_length=100)
    days: float = Field(ge=0, le=365)
    scope: str = "company"
    group_name: str = ""
    employee_id: int | None = None
    enabled: bool = True


class FlowIn(BaseModel):
    company_id: int = 0
    kind: str
    steps: list[str]


def _check_schedule(req: ScheduleIn):
    days = req.work_days.split(",")
    if not days or any(d not in "1234567" or len(d) != 1 for d in days) or len(set(days)) != len(days):
        raise HTTPException(400, "Choose the working days")
    _date(req.start_time, "start time", "%H:%M")
    _date(req.end_time, "end time", "%H:%M")


def _check_policy(db: Session, req: PolicyIn, company_id: int):
    if req.scope not in ("company", "group", "employee"):
        raise HTTPException(400, "A policy is for the company, a department or one employee")
    if req.scope == "group" and not req.group_name.strip():
        raise HTTPException(400, "Choose the department")
    if req.scope == "employee" and (not req.employee_id or _employee(db, req.employee_id).company_id != company_id):
        raise HTTPException(400, "Choose an employee of this company")


SETUP = {"branches": (pm.Branch, BranchIn), "work-schedules": (pm.WorkSchedule, ScheduleIn), "leave-policies": (pm.LeavePolicy, PolicyIn)}


def _setup_routes(path, model, schema):
    def listing(company_id: int = 0, user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
        return [_row(r) for r in db.query(model).filter(model.company_id == _company_id(db, user, company_id)).order_by(model.id)]

    def save(req, db, user, row):
        company_id = row.company_id if row else _company_id(db, user, req.company_id)
        if model is pm.WorkSchedule:
            _check_schedule(req)
        if model is pm.LeavePolicy:
            _check_policy(db, req, company_id)
        values = {**req.model_dump(), "company_id": company_id}
        # Two policies, branches or schedules that mean the same thing would contradict each other.
        keys = ("leave_type_name", "scope", "group_name", "employee_id") if model is pm.LeavePolicy else ("name",)
        clash = db.query(model).filter(model.company_id == company_id, *[getattr(model, k) == values[k] for k in keys]).first()
        if clash and (not row or clash.id != row.id):
            raise HTTPException(400, "That already exists")
        row = row or model()
        for key, value in values.items():
            setattr(row, key, value)
        db.add(row)
        if values.get("is_default"):
            db.flush()
            for other in db.query(model).filter(model.company_id == company_id, model.id != row.id):
                other.is_default = False
        db.commit()
        log_audit(db, user, "SAVE", path, record_id=str(row.id))
        return _row(row)

    def create(req: schema, user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
        _need_hr(user)
        return save(req, db, user, None)

    def update(key: int, req: schema, user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
        _need_hr(user)
        return save(req, db, user, _get(db, model, key))

    def delete(key: int, user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
        _need_hr(user)
        db.delete(_get(db, model, key))
        db.commit()
        return {"ok": True}

    router.get(f"/{path}")(listing)
    router.post(f"/{path}")(create)
    router.put(f"/{path}/{{key}}")(update)
    router.delete(f"/{path}/{{key}}")(delete)


for _path, (_model, _schema) in SETUP.items():
    _setup_routes(_path, _model, _schema)


@router.get("/approval-flows")
def list_flows(company_id: int = 0, user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    company_id = _company_id(db, user, company_id)
    return [{"kind": k, "steps": people.flow(db, company_id, k)} for k in people.KINDS]


@router.put("/approval-flows")
def save_flow(req: FlowIn, user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    _need_hr(user)
    company_id = _company_id(db, user, req.company_id)
    if req.kind not in people.KINDS or not req.steps or any(s not in ("manager", "hr") for s in req.steps) or len(set(req.steps)) != len(req.steps):
        raise HTTPException(400, "Choose manager, HR or both, in order")
    row = db.query(pm.ApprovalFlow).filter(pm.ApprovalFlow.company_id == company_id, pm.ApprovalFlow.kind == req.kind).first()
    row = row or pm.ApprovalFlow(company_id=company_id, kind=req.kind)
    row.steps = ",".join(req.steps)
    db.add(row)
    db.commit()
    return {"kind": req.kind, "steps": req.steps}


@router.get("/leave-balances/{employee_id}")
def leave_balances(employee_id: int, year: int = 0, user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    _may_see(db, user, employee_id)
    emp = _employee(db, employee_id)
    names = [p.leave_type_name for p in db.query(pm.LeavePolicy).filter(pm.LeavePolicy.company_id == emp.company_id, pm.LeavePolicy.scope == "company")]
    if db.query(HrLeaveAllocation).filter(HrLeaveAllocation.employee_id == emp.id, HrLeaveAllocation.leave_type_name == people.COMP_OFF).first():
        names.append(people.COMP_OFF)
    out = []
    for name in dict.fromkeys(names):
        policy = people.policy_for(db, emp, name)
        if policy and not policy.enabled:
            continue
        found = people.balance(db, emp, name, str(year or date.today().year))
        if found:
            out.append({"leave_type": name, "entitled": found[0], "used": found[1], "left": max(found[0] - found[1], 0)})
    return out


# ---------------- requests: general, salary advance, loan, comp-off ----------------
class RequestIn(BaseModel):
    employee_id: int = 0
    kind: str
    subject: str = ""
    details: str = ""
    amount: float = 0
    months: int = 1
    work_date: str = ""


class Decision(BaseModel):
    action: str  # approve | refuse | cancel
    remark: str = ""


def _monthly_pay(db: Session, emp: HrEmployee) -> float:
    contract = db.query(EmployeeSalaryContract).filter(EmployeeSalaryContract.employee_id == emp.id, EmployeeSalaryContract.status == "active").first()
    return float(contract.monthly_gross_target) if contract else (emp.wage or 0) + (emp.allowances or 0)


def _check_request(db: Session, emp: HrEmployee, req: RequestIn):
    if req.kind not in ("general", "advance", "loan", "compoff"):
        raise HTTPException(400, "Unknown request type")
    if req.kind == "general" and not req.subject.strip():
        raise HTTPException(400, "Enter a subject")
    if req.kind in ("advance", "loan"):
        if not 0 < req.amount <= 100_000_000:
            raise HTTPException(400, "Enter the amount")
        limit = 6 if req.kind == "advance" else 60
        if not 1 <= req.months <= limit:
            raise HTTPException(400, f"Choose 1 to {limit} months")
        pay = _monthly_pay(db, emp)
        if pay <= 0:
            raise HTTPException(400, "This employee has no salary set yet")
        running = sum(l.monthly for l in db.query(pm.Loan).filter(pm.Loan.employee_id == emp.id, pm.Loan.status == "active")
                      if people.recovered(db, l) < l.principal)
        if running + req.amount / req.months > pay * 0.5:
            raise HTTPException(400, "The monthly instalments would be more than half of the salary. Ask for less or spread over more months.")
    if req.kind == "compoff":
        _date(req.work_date, "date worked")
        if req.work_date > date.today().isoformat():
            raise HTTPException(400, "Comp-off is for a day already worked")
        if req.amount not in (0.5, 1):
            raise HTTPException(400, "Comp-off is half a day or one day")
        if db.query(pm.EmployeeRequest).filter(pm.EmployeeRequest.employee_id == emp.id, pm.EmployeeRequest.kind == "compoff",
                                               pm.EmployeeRequest.work_date == req.work_date,
                                               pm.EmployeeRequest.state.in_(["pending", "approved"])).first():
            raise HTTPException(400, "You already asked for that date")


@router.post("/requests")
def create_request(req: RequestIn, user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    emp = _employee(db, req.employee_id or user.get("employee_id") or 0)
    if user["role_key"] not in HR and emp.id != user.get("employee_id"):
        raise HTTPException(403, "You can only ask for yourself")
    _check_request(db, emp, req)
    steps = people.flow(db, emp.company_id, req.kind)
    if "manager" in steps and not (emp.manager_id or emp.manager_name):
        steps = [s for s in steps if s != "manager"] or ["hr"]
    row = pm.EmployeeRequest(**{**req.model_dump(), "employee_id": emp.id}, company_id=emp.company_id, employee_name=emp.name,
                             steps=",".join(steps), created=datetime.utcnow().strftime("%Y-%m-%d %H:%M"))
    row.subject = req.subject.strip() or {"advance": "Salary advance", "loan": "Loan", "compoff": "Compensatory off"}.get(req.kind, "Request")
    db.add(row)
    db.commit()
    return _request(db, user, row)


def _can_decide(db: Session, user: dict, row) -> bool:
    if row.state != "pending" or row.employee_id == user.get("employee_id"):
        return False
    if user["role_key"] == "hr_admin":
        return True  # HR may act at any step
    return row.steps.split(",")[row.step] == "manager" and people.is_manager_of(user, _employee(db, row.employee_id))


def _request(db: Session, user: dict, row) -> dict:
    steps = row.steps.split(",")
    return {**_row(row), "waiting_for": steps[row.step] if row.state == "pending" else "", "can_decide": _can_decide(db, user, row),
            "can_cancel": row.state == "pending" and row.employee_id == user.get("employee_id")}


@router.get("/requests")
def list_requests(user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    ids = _visible_ids(db, user)
    rows = db.query(pm.EmployeeRequest).order_by(pm.EmployeeRequest.id.desc())
    return [_request(db, user, r) for r in rows if ids is None or r.employee_id in ids]


@router.post("/requests/{key}/action")
def decide_request(key: int, req: Decision, user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    row = _get(db, pm.EmployeeRequest, key)
    if row.state != "pending":
        raise HTTPException(400, f"This request is already {row.state}")
    if req.action == "cancel":
        if row.employee_id != user.get("employee_id") and user["role_key"] != "hr_admin":
            raise HTTPException(403, "Only the person who asked can cancel")
        row.state = "cancelled"
    elif req.action in ("approve", "refuse"):
        if not _can_decide(db, user, row):
            raise HTTPException(403, "This request is not waiting for you")
        if req.action == "refuse":
            row.state = "refused"
        else:
            steps = row.steps.split(",")
            # HR approving ahead of the manager finishes the chain.
            next_step = len(steps) if user["role_key"] == "hr_admin" else row.step + 1
            if next_step >= len(steps):
                row.state = "approved"
                _carry_out(db, row)
            else:
                row.step = next_step
    else:
        raise HTTPException(400, "Approve, refuse or cancel")
    row.history = f"{row.history}{user.get('name', '')}: {req.action} {req.remark}".strip() + "\n"
    db.commit()
    log_audit(db, user, f"REQUEST_{req.action.upper()}", "requests", record_id=str(row.id))
    return _request(db, user, row)


def _carry_out(db: Session, row):
    if row.kind in ("advance", "loan"):
        today = date.today()
        db.add(pm.Loan(company_id=row.company_id, employee_id=row.employee_id, employee_name=row.employee_name, kind=row.kind,
                       principal=round(row.amount, 2), monthly=round(row.amount / row.months + 0.004999, 2),
                       start_period=f"{today.year}-{today.month:02d}"))
    elif row.kind == "compoff":
        db.add(HrLeaveAllocation(employee_id=row.employee_id, employee_name=row.employee_name,
                                 leave_type_name=people.COMP_OFF, number_of_days=row.amount, state="validate"))


class LoanStatus(BaseModel):
    status: str


@router.get("/loans")
def list_loans(user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    mine = user.get("employee_id")
    out = []
    for loan in db.query(pm.Loan).order_by(pm.Loan.id.desc()):
        if user["role_key"] not in HR and loan.employee_id != mine:
            continue  # money is private, also from managers
        paid = people.recovered(db, loan)
        out.append({**_row(loan), "recovered": paid, "outstanding": round(loan.principal - paid, 2),
                    "status": "closed" if paid >= loan.principal else loan.status})
    return out


@router.patch("/loans/{key}")
def set_loan_status(key: int, req: LoanStatus, user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    _need_hr(user)
    if req.status not in ("active", "paused", "closed"):
        raise HTTPException(400, "Active, paused or closed")
    loan = _get(db, pm.Loan, key)
    loan.status = req.status
    db.commit()
    log_audit(db, user, f"LOAN_{req.status.upper()}", "requests", record_id=str(key))
    return _row(loan)


# ---------------- interviews ----------------
class InterviewIn(BaseModel):
    applicant_id: int
    starts_at: str
    interviewer: str = ""
    mode: str = "in_person"
    location: str = ""
    status: str = "scheduled"
    rating: int = Field(0, ge=0, le=5)
    feedback: str = ""


def _save_interview(db: Session, user: dict, req: InterviewIn, row):
    if user["role_key"] not in ("hr_admin", "system_admin", "manager"):
        raise HTTPException(403, "Only HR or a manager can manage interviews")
    applicant = _get(db, HrApplicant, req.applicant_id)
    _date(req.starts_at, "date and time", "%Y-%m-%dT%H:%M")
    if req.status not in ("scheduled", "done", "cancelled", "no_show") or req.mode not in ("in_person", "video", "phone"):
        raise HTTPException(400, "Unknown interview status or mode")
    moved = not row or row.starts_at != req.starts_at
    if req.status == "scheduled" and moved and req.starts_at < datetime.now().strftime("%Y-%m-%dT%H:%M"):
        raise HTTPException(400, "That time has already passed")
    if req.status == "scheduled" and req.interviewer:
        for other in db.query(pm.Interview).filter(pm.Interview.interviewer == req.interviewer, pm.Interview.starts_at == req.starts_at, pm.Interview.status == "scheduled"):
            if not row or other.id != row.id:
                raise HTTPException(400, f"{req.interviewer} already has an interview then")
    row = row or pm.Interview()
    for key, value in req.model_dump().items():
        setattr(row, key, value)
    row.company_id, row.applicant_name = applicant.company_id, applicant.partner_name
    db.add(row)
    db.commit()
    return _row(row)


@router.get("/interviews")
def list_interviews(user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if user["role_key"] not in ("hr_admin", "system_admin", "manager"):
        raise HTTPException(403, "Only HR or a manager can see interviews")
    return [_row(r) for r in db.query(pm.Interview).order_by(pm.Interview.starts_at.desc())]


@router.post("/interviews")
def create_interview(req: InterviewIn, user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    return _save_interview(db, user, req, None)


@router.put("/interviews/{key}")
def update_interview(key: int, req: InterviewIn, user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    return _save_interview(db, user, req, _get(db, pm.Interview, key))


# ---------------- onboarding and documents ----------------
class TaskIn(BaseModel):
    employee_id: int
    title: str = Field(min_length=1, max_length=150)
    owner: str = "hr"


class DocumentIn(BaseModel):
    employee_id: int | None = None
    applicant_id: int | None = None
    title: str = Field(min_length=1, max_length=150)
    filename: str = Field(min_length=1, max_length=200)
    content: str
    expiry: str = ""


@router.get("/onboarding")
def list_onboarding(user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    ids = _visible_ids(db, user)
    names = {e.id: e.name for e in db.query(HrEmployee)}
    return [{**_row(t), "employee_name": names.get(t.employee_id, "")} for t in db.query(pm.OnboardingTask).order_by(pm.OnboardingTask.id)
            if ids is None or t.employee_id in ids]


@router.post("/onboarding")
def add_task(req: TaskIn, user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    _need_hr(user)
    if req.owner not in ("hr", "employee"):
        raise HTTPException(400, "The task is for HR or the employee")
    row = pm.OnboardingTask(**req.model_dump(), company_id=_employee(db, req.employee_id).company_id)
    db.add(row)
    db.commit()
    return _row(row)


@router.patch("/onboarding/{key}/toggle")
def toggle_task(key: int, user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    task = _get(db, pm.OnboardingTask, key)
    if user["role_key"] not in HR and not (task.employee_id == user.get("employee_id") and task.owner == "employee"):
        raise HTTPException(403, "Only HR can tick that task")
    task.done = not task.done
    task.done_on = date.today().isoformat() if task.done else ""
    db.commit()
    return _row(task)


@router.get("/documents")
def list_documents(user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    mine = user.get("employee_id")
    return [_row(d, "content") for d in db.query(pm.EmployeeDocument).order_by(pm.EmployeeDocument.id.desc())
            if user["role_key"] in HR or (d.employee_id and d.employee_id == mine)]


@router.post("/documents")
def add_document(req: DocumentIn, user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if user["role_key"] not in HR and (req.applicant_id or req.employee_id != user.get("employee_id")):
        raise HTTPException(403, "You can only upload your own documents")
    if req.applicant_id:
        company_id = _get(db, HrApplicant, req.applicant_id).company_id
    else:
        company_id = _employee(db, req.employee_id or 0).company_id
    if req.expiry:
        _date(req.expiry, "expiry date")
    if not req.filename.lower().endswith((".pdf", ".png", ".jpg", ".jpeg", ".doc", ".docx")):
        raise HTTPException(400, "Upload a PDF, image or Word file")
    try:
        size = len(base64.b64decode(req.content, validate=True))
    except (binascii.Error, ValueError):
        raise HTTPException(400, "The file could not be read")
    if not 0 < size <= 5 * 1024 * 1024:
        raise HTTPException(400, "The file must be under 5 MB")
    row = pm.EmployeeDocument(**req.model_dump(), company_id=company_id, uploaded=date.today().isoformat())
    db.add(row)
    db.commit()
    return _row(row, "content")


@router.get("/documents/{key}")
def get_document(key: int, user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    doc = _get(db, pm.EmployeeDocument, key)
    if user["role_key"] not in HR and doc.employee_id != user.get("employee_id"):
        raise HTTPException(403, "That document is not yours")
    return _row(doc)


@router.delete("/documents/{key}")
def delete_document(key: int, user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    _need_hr(user)
    db.delete(_get(db, pm.EmployeeDocument, key))
    db.commit()
    return {"ok": True}


# ---------------- training ----------------
class Question(BaseModel):
    q: str = Field(min_length=1)
    options: list[str] = Field(min_length=2, max_length=6)
    answer: int


class CourseIn(BaseModel):
    company_id: int = 0
    title: str = Field(min_length=1, max_length=150)
    description: str = ""
    pass_mark: int = Field(60, ge=1, le=100)
    questions: list[Question] = []


class SessionIn(BaseModel):
    course_id: int
    starts_at: str
    trainer: str = ""
    location: str = ""


class AssignIn(BaseModel):
    course_id: int
    employee_ids: list[int] = Field(min_length=1)
    session_id: int | None = None


class Answers(BaseModel):
    answers: list[int]


def _course(course, with_answers: bool) -> dict:
    questions = json.loads(course.questions or "[]")
    if not with_answers:
        questions = [{"q": x["q"], "options": x["options"]} for x in questions]
    return {**_row(course), "questions": questions}


@router.get("/courses")
def list_courses(user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if user["role_key"] in HR:
        return [_course(c, True) for c in db.query(pm.Course).order_by(pm.Course.id.desc())]
    mine = {e.course_id for e in db.query(pm.Enrolment).filter(pm.Enrolment.employee_id == (user.get("employee_id") or 0))}
    return [_course(c, False) for c in db.query(pm.Course).order_by(pm.Course.id.desc()) if c.id in mine]


@router.post("/courses")
def create_course(req: CourseIn, user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    _need_hr(user)
    if any(not 0 <= x.answer < len(x.options) for x in req.questions):
        raise HTTPException(400, "Mark the right answer for every question")
    row = pm.Course(company_id=_company_id(db, user, req.company_id), title=req.title, description=req.description,
                    pass_mark=req.pass_mark, questions=json.dumps([x.model_dump() for x in req.questions]))
    db.add(row)
    db.commit()
    return _course(row, True)


@router.delete("/courses/{key}")
def delete_course(key: int, user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    _need_hr(user)
    course = _get(db, pm.Course, key)
    if db.query(pm.Enrolment).filter(pm.Enrolment.course_id == key, pm.Enrolment.status != "assigned").first():
        raise HTTPException(400, "Test results exist for this course, so it is kept")
    for model in (pm.Enrolment, pm.TrainingSession):
        for row in db.query(model).filter(model.course_id == key):
            db.delete(row)
    db.flush()
    db.delete(course)
    db.commit()
    return {"ok": True}


@router.get("/training-sessions")
def list_sessions(user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    titles = {c.id: c.title for c in db.query(pm.Course)}
    rows = db.query(pm.TrainingSession).order_by(pm.TrainingSession.starts_at.desc()).all()
    if user["role_key"] not in HR:
        mine = {e.course_id for e in db.query(pm.Enrolment).filter(pm.Enrolment.employee_id == (user.get("employee_id") or 0))}
        rows = [r for r in rows if r.course_id in mine]
    return [{**_row(r), "course_title": titles.get(r.course_id, "")} for r in rows]


@router.post("/training-sessions")
def create_session(req: SessionIn, user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    _need_hr(user)
    course = _get(db, pm.Course, req.course_id)
    _date(req.starts_at, "date and time", "%Y-%m-%dT%H:%M")
    row = pm.TrainingSession(**req.model_dump(), company_id=course.company_id)
    db.add(row)
    db.commit()
    return _row(row)


@router.post("/enrolments")
def assign_course(req: AssignIn, user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    _need_hr(user)
    course = _get(db, pm.Course, req.course_id)
    if req.session_id and _get(db, pm.TrainingSession, req.session_id).course_id != course.id:
        raise HTTPException(400, "That session belongs to another course")
    added = 0
    for employee_id in dict.fromkeys(req.employee_ids):
        if _employee(db, employee_id).company_id != course.company_id:
            raise HTTPException(400, "Choose employees of the course's company")
        if not db.query(pm.Enrolment).filter(pm.Enrolment.course_id == course.id, pm.Enrolment.employee_id == employee_id).first():
            db.add(pm.Enrolment(company_id=course.company_id, employee_id=employee_id, course_id=course.id, session_id=req.session_id))
            added += 1
    db.commit()
    return {"assigned": added}


@router.get("/enrolments")
def list_enrolments(user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    ids = _visible_ids(db, user)
    titles = {c.id: c.title for c in db.query(pm.Course)}
    names = {e.id: e.name for e in db.query(HrEmployee)}
    return [{**_row(r), "course_title": titles.get(r.course_id, ""), "employee_name": names.get(r.employee_id, ""),
             "can_take": r.status == "assigned" and r.employee_id == user.get("employee_id")}
            for r in db.query(pm.Enrolment).order_by(pm.Enrolment.id.desc()) if ids is None or r.employee_id in ids]


@router.post("/enrolments/{key}/submit")
def submit_test(key: int, req: Answers, user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    row = _get(db, pm.Enrolment, key)
    if row.employee_id != user.get("employee_id"):
        raise HTTPException(403, "Only the person assigned can take this test")
    if row.status != "assigned":
        raise HTTPException(400, "You have already taken this test")
    course = _get(db, pm.Course, row.course_id)
    questions = json.loads(course.questions or "[]")
    if not questions or len(req.answers) != len(questions):
        raise HTTPException(400, "Answer every question")
    row.score = round(100 * sum(a == x["answer"] for a, x in zip(req.answers, questions)) / len(questions))
    row.status = "passed" if row.score >= course.pass_mark else "failed"
    row.taken_on = date.today().isoformat()
    db.commit()
    return _row(row)


@router.post("/enrolments/{key}/reset")
def reset_test(key: int, user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    _need_hr(user)
    row = _get(db, pm.Enrolment, key)
    row.status, row.score, row.taken_on = "assigned", 0, ""
    db.commit()
    return _row(row)
