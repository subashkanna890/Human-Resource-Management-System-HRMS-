"""Branches, schedules, leave policy, requests, loans, hiring, onboarding and training."""
from sqlalchemy import Boolean, Column, Float, ForeignKey, Integer, String, Text

from app.database import Base


def _company():
    return Column(Integer, ForeignKey("res_company.id"), nullable=False, index=True)


def _employee(nullable=False):
    return Column(Integer, ForeignKey("hr_employee.id"), nullable=nullable, index=True)


class Branch(Base):
    __tablename__ = "hr_branch"
    id = Column(Integer, primary_key=True)
    company_id = _company()
    name = Column(String(80), nullable=False)
    city = Column(String(80), default="")
    address = Column(String(250), default="")
    is_active = Column(Boolean, default=True)


class WorkSchedule(Base):
    __tablename__ = "hr_work_schedule"
    id = Column(Integer, primary_key=True)
    company_id = _company()
    name = Column(String(80), nullable=False)
    work_days = Column(String(20), default="1,2,3,4,5")  # ISO days, Monday = 1
    start_time = Column(String(5), default="09:00")
    end_time = Column(String(5), default="18:00")
    break_minutes = Column(Integer, default=60)
    grace_minutes = Column(Integer, default=10)
    is_default = Column(Boolean, default=False)


class LeavePolicy(Base):
    __tablename__ = "hr_leave_policy"
    id = Column(Integer, primary_key=True)
    company_id = _company()
    leave_type_name = Column(String(100), nullable=False)
    days = Column(Float, default=0)
    scope = Column(String(10), default="company")  # company | group | employee
    group_name = Column(String(100), default="")  # a department
    employee_id = _employee(nullable=True)
    enabled = Column(Boolean, default=True)


class ApprovalFlow(Base):
    __tablename__ = "hr_approval_flow"
    id = Column(Integer, primary_key=True)
    company_id = _company()
    kind = Column(String(20), nullable=False)
    steps = Column(String(60), default="manager,hr")


class EmployeeRequest(Base):
    __tablename__ = "hr_request"
    id = Column(Integer, primary_key=True)
    company_id = _company()
    employee_id = _employee()
    employee_name = Column(String(120), default="")
    kind = Column(String(20), nullable=False)  # general | advance | loan | compoff
    subject = Column(String(150), default="")
    details = Column(Text, default="")
    amount = Column(Float, default=0)  # money, or days for compoff
    months = Column(Integer, default=1)
    work_date = Column(String(10), default="")
    state = Column(String(12), default="pending")  # pending | approved | refused | cancelled
    steps = Column(String(60), default="hr")
    step = Column(Integer, default=0)
    history = Column(Text, default="")
    created = Column(String(20), default="")


class Loan(Base):
    __tablename__ = "hr_loan"
    id = Column(Integer, primary_key=True)
    company_id = _company()
    employee_id = _employee()
    employee_name = Column(String(120), default="")
    kind = Column(String(10), default="loan")  # loan | advance
    principal = Column(Float, default=0)
    monthly = Column(Float, default=0)
    start_period = Column(String(7), default="")  # YYYY-MM
    status = Column(String(10), default="active")  # active | paused | closed


class LoanInstalment(Base):
    __tablename__ = "hr_loan_instalment"
    id = Column(Integer, primary_key=True)
    company_id = _company()
    employee_id = _employee()
    loan_id = Column(Integer, ForeignKey("hr_loan.id"), nullable=False, index=True)
    period_id = Column(Integer, nullable=False)
    adjustment_id = Column(Integer, nullable=False)
    amount = Column(Float, default=0)


class Interview(Base):
    __tablename__ = "hr_interview"
    id = Column(Integer, primary_key=True)
    company_id = _company()
    applicant_id = Column(Integer, ForeignKey("hr_applicant.id"), nullable=False, index=True)
    applicant_name = Column(String(120), default="")
    starts_at = Column(String(16), nullable=False)  # YYYY-MM-DDTHH:MM
    interviewer = Column(String(120), default="")
    mode = Column(String(20), default="in_person")
    location = Column(String(200), default="")
    status = Column(String(12), default="scheduled")  # scheduled | done | cancelled | no_show
    rating = Column(Integer, default=0)
    feedback = Column(Text, default="")


class OnboardingTask(Base):
    __tablename__ = "hr_onboarding_task"
    id = Column(Integer, primary_key=True)
    company_id = _company()
    employee_id = _employee()
    title = Column(String(150), nullable=False)
    owner = Column(String(10), default="hr")  # hr | employee
    done = Column(Boolean, default=False)
    done_on = Column(String(10), default="")


class EmployeeDocument(Base):
    __tablename__ = "hr_document"
    id = Column(Integer, primary_key=True)
    company_id = _company()
    employee_id = _employee(nullable=True)
    applicant_id = Column(Integer, nullable=True)  # a resume
    title = Column(String(150), nullable=False)
    filename = Column(String(200), default="")
    expiry = Column(String(10), default="")
    content = Column(Text, default="")  # base64
    uploaded = Column(String(10), default="")


class Course(Base):
    __tablename__ = "hr_course"
    id = Column(Integer, primary_key=True)
    company_id = _company()
    title = Column(String(150), nullable=False)
    description = Column(Text, default="")
    pass_mark = Column(Integer, default=60)
    questions = Column(Text, default="[]")  # [{"q": .., "options": [..], "answer": 0}]


class TrainingSession(Base):
    __tablename__ = "hr_training_session"
    id = Column(Integer, primary_key=True)
    company_id = _company()
    course_id = Column(Integer, ForeignKey("hr_course.id"), nullable=False, index=True)
    starts_at = Column(String(16), nullable=False)
    trainer = Column(String(120), default="")
    location = Column(String(200), default="")


class Enrolment(Base):
    __tablename__ = "hr_enrolment"
    id = Column(Integer, primary_key=True)
    company_id = _company()
    employee_id = _employee()
    course_id = Column(Integer, ForeignKey("hr_course.id"), nullable=False, index=True)
    session_id = Column(Integer, nullable=True)
    status = Column(String(10), default="assigned")  # assigned | passed | failed
    score = Column(Integer, default=0)
    taken_on = Column(String(10), default="")
