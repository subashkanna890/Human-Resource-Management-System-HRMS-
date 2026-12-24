import base64
from datetime import date, timedelta

import pytest

from conftest import PASSWORD

ANNUAL_AE = "Annual Leave (UAE Labor Law)"


def day(offset):
    return (date.today() + timedelta(days=offset)).isoformat()


def leave(emp, start, days=1, kind=ANNUAL_AE):
    first = date.fromisoformat(day(start))
    return {"employee_id": emp["id"], "leave_type_name": kind, "date_from": first.isoformat(),
            "date_to": (first + timedelta(days=int(days) - 1 if days >= 1 else 0)).isoformat(), "number_of_days": days}


# ---- companies ----
@pytest.mark.parametrize("firm_name", ["gulf", "india", "saudi"])
def test_new_company_is_ready_to_use(firm_name, request):
    firm = request.getfixturevalue(firm_name)
    assert [b["name"] for b in firm.hr("GET", "/branches")] == ["Head Office"]
    assert firm.hr("GET", "/work-schedules")[0]["is_default"]
    assert firm.hr("GET", "/leave-policies")
    assert firm.hr("GET", f"/payroll/structures?company_id={firm.id}")
    tasks = [t for t in firm.hr("GET", "/onboarding") if t["employee_id"] == firm.worker["id"]]
    assert len(tasks) >= 6


def test_companies_cannot_see_or_touch_each_other(gulf, india):
    ids = {e["id"] for e in gulf.hr("GET", "/bootstrap")["employees"]}
    assert india.worker["id"] not in ids and gulf.worker["id"] in ids
    gulf.hr("PATCH", f"/employees/{india.worker['id']}", {"job_title": "x"}, expect=404)
    gulf.hr("POST", "/leaves", leave(india.worker, 30), expect=404)
    gulf.hr("POST", "/requests", {"employee_id": india.worker["id"], "kind": "general", "subject": "x"}, expect=404)
    gulf.hr("GET", f"/leave-balances/{india.worker['id']}", expect=404)
    gulf.hr("POST", "/auth/set-password", {"email": "worker@indo.test", "password": PASSWORD}, expect=404)
    gulf.hr("POST", "/auth/set-password", {"email": "admin01", "password": PASSWORD}, expect=403)
    gulf.hr("POST", "/auth/set-password", {"email": "hradmin01", "password": PASSWORD}, expect=403)
    other = india.hr("GET", "/branches")[0]
    gulf.hr("DELETE", f"/branches/{other['id']}", expect=404)
    assert all(r["company_id"] == gulf.id for r in gulf.hr("GET", f"/leave-policies?company_id={india.id}"))


# ---- set-up screens ----
def test_branches_and_schedules_reject_nonsense(gulf):
    b = gulf.hr("POST", "/branches", {"name": "Sharjah"})
    gulf.hr("POST", "/branches", {"name": "Sharjah"}, expect=400)
    gulf.hr("POST", "/branches", {"name": ""}, expect=422)
    gulf.hr("PUT", f"/branches/{b['id']}", {"name": "Sharjah", "city": "Sharjah"})
    gulf.hr("DELETE", f"/branches/{b['id']}")
    gulf.hr("POST", "/work-schedules", {"name": "bad", "work_days": "1,8"}, expect=400)
    gulf.hr("POST", "/work-schedules", {"name": "bad", "start_time": "25:00"}, expect=400)
    night = gulf.hr("POST", "/work-schedules", {"name": "Night", "start_time": "22:00", "end_time": "06:00", "is_default": True})
    assert [s["id"] for s in gulf.hr("GET", "/work-schedules") if s["is_default"]] == [night["id"]]
    gulf.as_worker("POST", "/branches", {"name": "mine"}, expect=403)
    gulf.as_boss("POST", "/work-schedules", {"name": "mine"}, expect=403)


def test_leave_policy_company_then_department_then_person(gulf):
    def entitled():
        return next(b for b in gulf.hr("GET", f"/leave-balances/{gulf.peer['id']}") if b["leave_type"] == ANNUAL_AE)["entitled"]

    assert entitled() == 30
    gulf.hr("POST", "/leave-policies", {"leave_type_name": ANNUAL_AE, "days": 25, "scope": "group", "group_name": "Sales"})
    assert entitled() == 25
    own = gulf.hr("POST", "/leave-policies", {"leave_type_name": ANNUAL_AE, "days": 40, "scope": "employee", "employee_id": gulf.peer["id"]})
    assert entitled() == 40
    gulf.hr("PUT", f"/leave-policies/{own['id']}", {"leave_type_name": ANNUAL_AE, "days": 40, "scope": "employee", "employee_id": gulf.peer["id"], "enabled": False})
    gulf.as_peer("POST", "/leaves", leave(gulf.peer, 200), expect=400)
    gulf.hr("DELETE", f"/leave-policies/{own['id']}")
    gulf.hr("POST", "/leave-policies", {"leave_type_name": ANNUAL_AE, "days": -1}, expect=422)
    gulf.hr("POST", "/leave-policies", {"leave_type_name": ANNUAL_AE, "days": 1, "scope": "group"}, expect=400)


# ---- leave ----
def test_leave_validation_and_two_step_approval(gulf):
    w, me = gulf.worker, gulf.as_worker
    me("POST", "/leaves", {**leave(w, 40, 2), "date_to": day(39)}, expect=400)
    me("POST", "/leaves", {**leave(w, 40), "number_of_days": -1}, expect=400)
    me("POST", "/leaves", {**leave(w, 40), "number_of_days": 9}, expect=400)
    me("POST", "/leaves", leave(w, 40, kind="Holiday on Mars"), expect=400)
    me("POST", "/leaves", leave(w, 40, 31), expect=400)
    me("POST", "/leaves", leave(gulf.peer, 40), expect=403)
    lv = me("POST", "/leaves", leave(w, 40, 3))
    me("POST", "/leaves", leave(w, 41), expect=400)
    me("PATCH", f"/leaves/{lv['id']}/action", {"action": "validate"}, expect=403)
    gulf.as_peer("PATCH", f"/leaves/{lv['id']}/action", {"action": "validate"}, expect=403)
    assert gulf.as_boss("PATCH", f"/leaves/{lv['id']}/action", {"action": "validate"})["state"] == "validate1"
    gulf.as_boss("PATCH", f"/leaves/{lv['id']}/action", {"action": "validate"}, expect=403)
    assert gulf.hr("PATCH", f"/leaves/{lv['id']}/action", {"action": "validate"})["state"] == "validate"
    gulf.hr("PATCH", f"/leaves/{lv['id']}/action", {"action": "validate"}, expect=400)
    used = next(b for b in me("GET", f"/leave-balances/{w['id']}?year={day(40)[:4]}") if b["leave_type"] == ANNUAL_AE)["used"]
    assert used == 3


def test_one_step_chain_set_by_hr(india):
    india.hr("PUT", "/approval-flows", {"kind": "leave", "steps": ["manager"]})
    kind = india.hr("GET", "/leave-policies")[0]["leave_type_name"]
    lv = india.as_worker("POST", "/leaves", leave(india.worker, 50, kind=kind))
    assert india.as_boss("PATCH", f"/leaves/{lv['id']}/action", {"action": "validate"})["state"] == "validate"
    india.hr("PUT", "/approval-flows", {"kind": "leave", "steps": []}, expect=400)
    india.hr("PUT", "/approval-flows", {"kind": "leave", "steps": ["hr", "hr"]}, expect=400)
    india.as_worker("PUT", "/approval-flows", {"kind": "leave", "steps": ["hr"]}, expect=403)


# ---- requests, comp-off ----
def test_general_request_goes_manager_then_hr(gulf):
    r = gulf.as_worker("POST", "/requests", {"kind": "general", "subject": "Salary certificate"})
    assert r["waiting_for"] == "manager" and r["can_cancel"]
    gulf.as_worker("POST", f"/requests/{r['id']}/action", {"action": "approve"}, expect=403)
    gulf.as_peer("POST", f"/requests/{r['id']}/action", {"action": "approve"}, expect=403)
    assert gulf.as_peer("GET", "/requests") == []
    assert gulf.as_boss("POST", f"/requests/{r['id']}/action", {"action": "approve"})["waiting_for"] == "hr"
    gulf.as_boss("POST", f"/requests/{r['id']}/action", {"action": "approve"}, expect=403)
    assert gulf.hr("POST", f"/requests/{r['id']}/action", {"action": "approve"})["state"] == "approved"
    gulf.hr("POST", f"/requests/{r['id']}/action", {"action": "refuse"}, expect=400)
    gulf.as_worker("POST", "/requests", {"kind": "general", "subject": "  "}, expect=400)
    gulf.as_worker("POST", "/requests", {"kind": "bribe", "subject": "x"}, expect=400)
    mine = gulf.as_worker("POST", "/requests", {"kind": "general", "subject": "Cancel me"})
    assert gulf.as_worker("POST", f"/requests/{mine['id']}/action", {"action": "cancel"})["state"] == "cancelled"


def test_comp_off_gives_a_day_of_leave(gulf):
    ask = {"kind": "compoff", "amount": 1, "work_date": day(-2)}
    gulf.as_peer("POST", "/requests", {**ask, "work_date": day(3)}, expect=400)
    gulf.as_peer("POST", "/requests", {**ask, "amount": 5}, expect=400)
    r = gulf.as_peer("POST", "/requests", ask)
    gulf.as_peer("POST", "/requests", ask, expect=400)
    gulf.hr("POST", f"/requests/{r['id']}/action", {"action": "approve"})
    gulf.as_peer("POST", "/leaves", leave(gulf.peer, 60, 2, "Compensatory Off"), expect=400)
    gulf.as_peer("POST", "/leaves", leave(gulf.peer, 60, 1, "Compensatory Off"))
    gulf.as_peer("POST", "/leaves", leave(gulf.peer, 70, 1, "Compensatory Off"), expect=400)


# ---- payroll and loans ----
def run_payroll(firm, admin, pay=True):
    period = firm.hr("GET", f"/payroll/periods?company_id={firm.id}")[0]
    run = firm.hr("POST", "/payroll/runs", {"period_id": period["id"], "company_id": firm.id})
    preview = firm.hr("POST", f"/payroll/runs/{run['id']}/calculate")
    slips = {s["employee_id"]: s for s in firm.hr("GET", f"/payroll/payslips?company_id={firm.id}&run_id={run['id']}")}
    return run, preview, slips


def payslip_detail(firm, slip):
    return firm.hr("GET", f"/payroll/payslips/{slip['id']}")


def test_loan_rules_and_recovery_through_payroll(gulf, admin):
    me = gulf.as_worker
    me("POST", "/requests", {"kind": "loan", "amount": 0}, expect=400)
    me("POST", "/requests", {"kind": "loan", "amount": 1000, "months": 61}, expect=400)
    me("POST", "/requests", {"kind": "advance", "amount": 9000, "months": 12}, expect=400)
    me("POST", "/requests", {"kind": "loan", "amount": 90000, "months": 10}, expect=400)
    r = me("POST", "/requests", {"kind": "loan", "amount": 1000, "months": 3})
    gulf.as_boss("POST", f"/requests/{r['id']}/action", {"action": "approve"})
    assert me("GET", "/loans") == []
    gulf.hr("POST", f"/requests/{r['id']}/action", {"action": "approve"})
    loan = me("GET", "/loans")[0]
    assert loan["monthly"] == 333.34 and loan["outstanding"] == 1000
    assert gulf.as_boss("GET", "/loans") == [] and gulf.as_peer("GET", "/loans") == []

    run, _, slips = run_payroll(gulf, admin)
    with_loan, without = slips[gulf.worker["id"]], slips[gulf.peer["id"]]
    assert 332 <= float(without["net_payable"]) - float(with_loan["net_payable"]) <= 334
    gulf.hr("POST", f"/payroll/runs/{run['id']}/calculate")  # recalculating must not take it twice
    again = {s["employee_id"]: s for s in gulf.hr("GET", f"/payroll/payslips?company_id={gulf.id}&run_id={run['id']}")}
    assert float(again[gulf.worker["id"]]["net_payable"]) == float(with_loan["net_payable"])
    assert me("GET", "/loans")[0]["recovered"] == 0  # nothing is taken until payroll is locked
    gulf.hr("POST", f"/payroll/runs/{run['id']}/submit", {})
    admin("POST", f"/payroll/runs/{run['id']}/approve", {})
    admin("POST", f"/payroll/runs/{run['id']}/lock", {})
    assert me("GET", "/loans")[0]["recovered"] in (333, 333.34)


@pytest.mark.parametrize("firm_name", ["india", "saudi"])
def test_payroll_calculates_for_each_country(firm_name, request, admin):
    firm = request.getfixturevalue(firm_name)
    if firm_name == "saudi":
        firm.add("National Old", "old@ksa.test", 10000, is_national=True)
        firm.add("Expat", "expat@ksa.test", 10000, is_national=False)
    run, _, slips = run_payroll(firm, admin)
    assert len(slips) >= 3
    for slip in slips.values():
        gross, net = float(slip["gross_earnings"]), float(slip["net_payable"])
        assert 0 < net <= gross, slip
    by_name = {s["employee_name"]: s for s in slips.values()}
    if firm_name == "saudi":
        saudi, expat = by_name["National Old"], by_name["Expat"]
        assert float(saudi["gross_earnings"]) == 10000
        assert float(expat["net_payable"]) == 10000 and float(expat["employer_contributions"]) == 200
        assert 970 <= float(saudi["total_deductions"]) <= 1180, saudi
    else:
        assert float(by_name["Worker"]["total_deductions"]) > 0
        assert float(by_name["Boss"]["total_deductions"]) > float(by_name["Worker"]["total_deductions"])


# ---- interviews, onboarding, documents ----
def test_interview_schedule(gulf, india, client):
    applicant = client.post("/api/v1/recruitment/applicants", json={"partner_name": "Candidate", "email_from": "c@x.test", "job_name": "Sales", "company_id": gulf.id}).json()
    when = day(5) + "T10:00"
    body = {"applicant_id": applicant["id"], "starts_at": when, "interviewer": "Boss"}
    first = gulf.hr("POST", "/interviews", body)
    gulf.hr("POST", "/interviews", body, expect=400)
    gulf.hr("POST", "/interviews", {**body, "starts_at": day(-5) + "T10:00"}, expect=400)
    gulf.hr("POST", "/interviews", {**body, "starts_at": "tomorrow"}, expect=400)
    gulf.hr("PUT", f"/interviews/{first['id']}", {**body, "status": "done", "rating": 4, "feedback": "Good"})
    gulf.hr("PUT", f"/interviews/{first['id']}", {**body, "rating": 9}, expect=422)
    gulf.as_worker("GET", "/interviews", expect=403)
    assert india.hr("GET", "/interviews") == []
    india.hr("POST", "/interviews", body, expect=404)


def test_onboarding_and_documents(gulf):
    mine = gulf.as_worker("GET", "/onboarding")
    assert {t["employee_id"] for t in mine} == {gulf.worker["id"]}
    own = next(t for t in mine if t["owner"] == "employee")
    hrs = next(t for t in mine if t["owner"] == "hr")
    assert gulf.as_worker("PATCH", f"/onboarding/{own['id']}/toggle")["done"]
    gulf.as_worker("PATCH", f"/onboarding/{hrs['id']}/toggle", expect=403)
    gulf.as_peer("PATCH", f"/onboarding/{own['id']}/toggle", expect=403)

    file = {"employee_id": gulf.worker["id"], "title": "Passport", "filename": "p.pdf", "content": base64.b64encode(b"%PDF-1").decode()}
    doc = gulf.as_worker("POST", "/documents", file)
    gulf.as_peer("GET", f"/documents/{doc['id']}", expect=403)
    gulf.as_boss("GET", f"/documents/{doc['id']}", expect=403)
    assert gulf.hr("GET", f"/documents/{doc['id']}")["content"] == file["content"]
    gulf.as_peer("POST", "/documents", file, expect=403)
    gulf.as_worker("POST", "/documents", {**file, "filename": "virus.exe"}, expect=400)
    gulf.as_worker("POST", "/documents", {**file, "content": "not base64!"}, expect=400)
    gulf.as_worker("POST", "/documents", {**file, "content": base64.b64encode(b"x" * (5 * 1024 * 1024 + 1)).decode()}, expect=400)
    gulf.as_worker("DELETE", f"/documents/{doc['id']}", expect=403)


# ---- training ----
def test_training_and_test_score(gulf, india):
    questions = [{"q": "1+1", "options": ["2", "3"], "answer": 0}, {"q": "2+2", "options": ["3", "4"], "answer": 1}]
    course = gulf.hr("POST", "/courses", {"title": "Safety", "pass_mark": 60, "questions": questions})
    gulf.hr("POST", "/courses", {"title": "Bad", "questions": [{"q": "?", "options": ["a", "b"], "answer": 5}]}, expect=400)
    gulf.hr("POST", "/training-sessions", {"course_id": course["id"], "starts_at": day(3) + "T09:00"})
    gulf.hr("POST", "/enrolments", {"course_id": course["id"], "employee_ids": [india.worker["id"]]}, expect=404)
    people = [gulf.worker["id"], gulf.peer["id"]]
    assert gulf.hr("POST", "/enrolments", {"course_id": course["id"], "employee_ids": people})["assigned"] == 2
    assert gulf.hr("POST", "/enrolments", {"course_id": course["id"], "employee_ids": people})["assigned"] == 0
    seen = gulf.as_worker("GET", "/courses")[0]["questions"][0]
    assert "answer" not in seen
    mine = gulf.as_worker("GET", "/enrolments")[0]
    gulf.as_peer("POST", f"/enrolments/{mine['id']}/submit", {"answers": [0, 1]}, expect=403)
    gulf.as_worker("POST", f"/enrolments/{mine['id']}/submit", {"answers": [0]}, expect=400)
    assert gulf.as_worker("POST", f"/enrolments/{mine['id']}/submit", {"answers": [0, 0]}) ["score"] == 50
    gulf.as_worker("POST", f"/enrolments/{mine['id']}/submit", {"answers": [0, 1]}, expect=400)
    gulf.hr("POST", f"/enrolments/{mine['id']}/reset")
    assert gulf.as_worker("POST", f"/enrolments/{mine['id']}/submit", {"answers": [0, 1]})["status"] == "passed"
    gulf.hr("DELETE", f"/courses/{course['id']}", expect=400)


def test_left_employee_cannot_sign_in(gulf, client):
    temp = gulf.add("Temp", "temp@gulf.test", 5000)
    gulf.hr("POST", "/auth/set-password", {"email": "temp@gulf.test", "password": PASSWORD})
    body = {"email": "temp@gulf.test", "password": PASSWORD}
    assert client.post("/api/v1/auth/login", json=body).status_code == 200
    gulf.hr("PATCH", f"/employees/{temp['id']}", {"active": False})
    assert client.post("/api/v1/auth/login", json=body).status_code == 401


def test_nothing_is_open_without_signing_in(client):
    for url in ("/branches", "/requests", "/loans", "/documents", "/courses", "/interviews", "/onboarding", "/bootstrap"):
        assert client.get("/api/v1" + url).status_code == 401, url


# ---- lists kept outside the database tables ----
def test_suite_records_stay_in_their_company(gulf, india):
    ticket = gulf.as_worker("POST", "/hr-suite/tickets", {"subject": "Gulf private ticket"})
    review = gulf.hr("POST", "/hr-suite/appraisals", {"employee_id": gulf.worker["id"], "goal_title": "Gulf goal"})
    note = gulf.hr("POST", "/hr-suite/announcements", {"title": "Gulf only notice"})

    def ids(who, kind):
        return {x["id"] for x in who("GET", f"/hr-suite/{kind}")}

    assert ticket["id"] in ids(gulf.hr, "tickets") and ticket["id"] in ids(gulf.as_boss, "tickets")
    assert ticket["id"] not in ids(gulf.as_peer, "tickets")
    assert ticket["id"] not in ids(india.hr, "tickets") and review["id"] not in ids(india.hr, "appraisals")
    assert note["id"] in ids(gulf.as_peer, "announcements") and note["id"] not in ids(india.hr, "announcements")
    india.hr("PATCH", f"/hr-suite/tickets/{ticket['id']}", {"status": "Closed"}, expect=404)
    gulf.as_peer("PATCH", f"/hr-suite/appraisals/{review['id']}", {"progress": 100}, expect=403)
    gulf.as_worker("PATCH", f"/hr-suite/appraisals/{review['id']}", {"manager_rating": 5}, expect=403)
    india.hr("DELETE", f"/hr-suite/announcements/{note['id']}")
    assert note["id"] in ids(gulf.hr, "announcements")
    india.hr("POST", "/hr-suite/appraisals", {"employee_id": gulf.worker["id"]}, expect=403)
    assert not any(n.get("employee_id") == gulf.worker["id"] for n in india.hr("GET", "/bootstrap")["notifications"])
    assert not any(str(x.get("user_email", "")).endswith("@gulf.test") for x in india.hr("GET", "/audit-logs"))


# ---- resume, reminders, settlement, bank file, secrets ----
def test_resume_is_stored_for_the_right_company(gulf, india, client):
    body = {"partner_name": "Resume Person", "email_from": "r@x.test", "job_name": "Sales", "company_id": gulf.id,
            "resume_name": "cv.pdf", "resume": base64.b64encode(b"%PDF-1 cv").decode()}
    applicant = client.post("/api/v1/recruitment/applicants", json=body)
    assert applicant.status_code == 200, applicant.text
    mine = [d for d in gulf.hr("GET", "/documents") if d["applicant_id"] == applicant.json()["id"]]
    assert len(mine) == 1 and gulf.hr("GET", f"/documents/{mine[0]['id']}")["content"] == body["resume"]
    assert not any(d["id"] == mine[0]["id"] for d in india.hr("GET", "/documents"))
    gulf.as_worker("GET", f"/documents/{mine[0]['id']}", expect=403)
    for bad in ({"resume_name": "x.exe"}, {"resume": "%%%"}, {"resume": base64.b64encode(b"x" * (5 * 1024 * 1024 + 1)).decode()}):
        assert client.post("/api/v1/recruitment/applicants", json={**body, **bad}).status_code == 400


def test_expiring_documents(gulf, india):
    content = base64.b64encode(b"visa").decode()
    for title, when in (("Visa", day(10)), ("Old permit", day(-3)), ("Passport", day(400))):
        gulf.hr("POST", "/documents", {"employee_id": gulf.worker["id"], "title": title, "filename": "a.pdf", "content": content, "expiry": when})
    titles = [d["title"] for d in gulf.hr("GET", "/expiring")]
    assert "Visa" in titles and "Old permit" in titles and "Passport" not in titles
    assert india.hr("GET", "/expiring") == [] and gulf.as_peer("GET", "/expiring") == []


def test_final_settlement_figures(gulf):
    gulf.hr("PATCH", f"/employees/{gulf.peer['id']}", {"contract_start": day(-1100), "wage": 9000})
    url = f"/separations/preview?employee_id={gulf.peer['id']}&last_working_day="
    p = gulf.hr("GET", url + day(0))
    assert 2.9 < p["years_of_service"] < 3.1 and p["gratuity"] > 0
    assert abs(p["final_settlement"] - (p["gratuity"] + p["leave_encashment"] - p["loan_deduction"])) < 0.02
    gulf.hr("GET", url + day(-2000), expect=400)
    gulf.as_worker("GET", url + day(0), expect=403)


def test_bank_file_needs_an_approved_run(gulf, india):
    run = gulf.hr("GET", f"/payroll/runs?company_id={gulf.id}")[0]
    gulf.hr("PATCH", f"/employees/{gulf.worker['id']}", {"bank_iban": "=AE070331234567890123456"})
    file = gulf.hr("GET", f"/payroll/runs/{run['id']}/bank-file")
    assert "'=AE07" in file["content"] and "Peer" in file["missing"] and file["total"] > 0
    gulf.as_worker("GET", f"/payroll/runs/{run['id']}/bank-file", expect=403)
    india.hr("GET", f"/payroll/runs/{run['id']}/bank-file", expect=404)
    other = india.hr("GET", f"/payroll/runs?company_id={india.id}")[0]
    india.hr("GET", f"/payroll/runs/{other['id']}/bank-file", expect=400)


def test_mail_password_is_not_stored_in_clear(admin):
    from sqlalchemy import text

    from app.database import SessionLocal
    from app.main import encrypt_old_mail_passwords
    from app.models.models import MailServer

    saved = admin("POST", "/mail/servers", {"name": "s", "direction": "outgoing", "protocol": "smtp", "host": "smtp.x.test",
                                            "port": 587, "username": "u", "password": "top-secret", "active": False})
    with SessionLocal() as db:
        def raw():
            return db.execute(text("select password from mail_server where id=:i"), {"i": saved["id"]}).scalar()

        assert raw().startswith("enc:") and "top-secret" not in raw()
        assert db.get(MailServer, saved["id"]).password == "top-secret"
        db.execute(text("update mail_server set password='legacy' where id=:i"), {"i": saved["id"]})
        db.commit()
        encrypt_old_mail_passwords()
        db.expire_all()
        assert raw().startswith("enc:") and db.get(MailServer, saved["id"]).password == "legacy"


def test_zz_demo_logins_can_be_switched_off_safely(admin, sign_in, client):
    admin("PUT", "/demo-logins", {"enabled": False}, expect=400)  # would lock everyone out
    admin("POST", "/users", {"name": "Owner", "email": "owner@real.test", "role": "System Administrator"})
    admin("POST", "/auth/set-password", {"email": "owner@real.test", "password": PASSWORD})
    owner = sign_in("owner@real.test")
    owner("PUT", "/demo-logins", {"enabled": False})
    assert client.post("/api/v1/auth/login", json={"email": "admin01", "password": PASSWORD}).status_code == 401
    admin("GET", "/bootstrap", expect=401)
    owner("PUT", "/demo-logins", {"enabled": True})
    assert client.post("/api/v1/auth/login", json={"email": "admin01", "password": PASSWORD}).status_code == 200
