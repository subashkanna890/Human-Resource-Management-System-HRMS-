import os
from fastapi import Request
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./odoo_hrms.db")

connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(DATABASE_URL, connect_args=connect_args)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db(request: Request = None):
    db = SessionLocal()
    try:
        if request is not None:
            _scope_to_company(db, request.headers.get("authorization"))
        yield db
    finally:
        db.close()


def _scope_to_company(db, authorization):
    """Limits this session to the signed-in person's company (see services/tenancy.py)."""
    from app.services.auth import user_from_header
    from app.services.tenancy import company_of

    user = user_from_header(db, authorization) if authorization else None
    if user:
        db.info["company_id"] = company_of(db, user)
