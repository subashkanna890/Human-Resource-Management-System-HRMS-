"""End-to-end scenarios against a throwaway database with a stand-in mail server.

Run from backend/:  python -m pytest tests_scenarios
"""
import os
import smtplib
import sys
import tempfile

_dir = tempfile.mkdtemp(prefix="hrms-scenarios-")
os.environ["DATABASE_URL"] = "sqlite:///" + os.path.join(_dir, "t.db").replace("\\", "/")
os.environ["HRMS_SECRET_FILE"] = os.path.join(_dir, "secret")
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


class _NoMail:
    def __init__(self, *a, **k): pass
    def __enter__(self): return self
    def __exit__(self, *a): pass
    def __getattr__(self, name): return lambda *a, **k: (250, b"")


smtplib.SMTP = smtplib.SMTP_SSL = _NoMail

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.database import SessionLocal  # noqa: E402
from app.main import app  # noqa: E402
from app.services.auth import save_password  # noqa: E402

PASSWORD = "Scenario-pass-1"


class Api:
    def __init__(self, client, headers):
        self.client, self.headers = client, headers

    def __call__(self, method, url, body=None, expect=200):
        r = self.client.request(method, "/api/v1" + url, headers=self.headers, **({"json": body} if body is not None else {}))
        assert r.status_code == expect, f"{method} {url} -> {r.status_code} {r.text[:300]}"
        return r.json()


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as c:
        with SessionLocal() as db:
            for name in ("admin01", "hradmin01", "employee01", "manager01"):
                save_password(db, name, PASSWORD)
        yield c


@pytest.fixture(scope="session")
def sign_in(client):
    def go(login):
        r = client.post("/api/v1/auth/login", json={"email": login, "password": PASSWORD})
        assert r.status_code == 200, f"{login}: {r.text}"
        return Api(client, {"Authorization": "Bearer " + r.json()["access_token"]})
    return go


@pytest.fixture(scope="session")
def admin(sign_in):
    return sign_in("admin01")


class Firm:
    """A company with its own HR, a manager and two people in the manager's team."""

    def __init__(self, admin, sign_in, country, tag):
        self.company = admin("POST", "/companies", {"name": f"{tag} Trading", "country_code": country})
        self.id = self.company["id"]
        admin("POST", "/users", {"name": f"{tag} HR", "email": f"hr@{tag}.test", "role": "Administrator", "company_name": f"{tag} Trading"})
        admin("POST", "/auth/set-password", {"email": f"hr@{tag}.test", "password": PASSWORD})
        self.hr = sign_in(f"hr@{tag}.test")
        self.boss = self.add("Boss", f"boss@{tag}.test", 40000)
        self.worker = self.add("Worker", f"worker@{tag}.test", 9000, manager_id=self.boss["id"])
        self.peer = self.add("Peer", f"peer@{tag}.test", 9000, manager_id=self.boss["id"])
        for login in (f"boss@{tag}.test", f"worker@{tag}.test", f"peer@{tag}.test"):
            self.hr("POST", "/auth/set-password", {"email": login, "password": PASSWORD})
        self.as_boss, self.as_worker, self.as_peer = (sign_in(f"{n}@{tag}.test") for n in ("boss", "worker", "peer"))

    def add(self, name, email, wage, manager_id=None, **extra):
        emp = self.hr("POST", "/employees", {"name": name, "work_email": email, "company_id": self.id, "wage": wage, "department_name": "Sales", **extra})
        if manager_id:
            emp = self.hr("PATCH", f"/employees/{emp['id']}", {"manager_id": manager_id})
        return emp


@pytest.fixture(scope="session")
def gulf(admin, sign_in):
    return Firm(admin, sign_in, "AE", "gulf")


@pytest.fixture(scope="session")
def india(admin, sign_in):
    return Firm(admin, sign_in, "IN", "indo")


@pytest.fixture(scope="session")
def saudi(admin, sign_in):
    return Firm(admin, sign_in, "SA", "ksa")
