# AixoHR Functional Audit Report

**Audit Date:** 2026-12-22  
**Checkpoint Commit:** `4545df3`  
**Scope:** `d:\my works\odoo_hrms` (FastAPI + SQLAlchemy + SQLite backend, React 18 + Vite 6 + Tailwind v4 frontend) & `d:\my works\aixohr_app` (Flutter Mobile ESS)

## Progress Dashboard
- **Backend API Routes Inventoried:** 63 (via `app.main.app.routes`)
- **Backend Unit Tests:** 18 / 18 **PASS** (`unittest discover -s tests`)
- **Live API Smoke Checks (`127.0.0.1:8001`):** 12 / 12 **PASS**
- **Frontend Production Build (`vite build`):** **PASS** (0 errors)
- **Public Website Screens Verified:** **PASS** (Desktop `1440×900`, Tablet `768×1024`, Mobile `390×844` & `360×800`)
- **Authenticated Web Modules Verified (`admin@nexushrms.com`):** 11 / 11 **PASS** (0 `4xx`/`5xx` API errors, 0 overflow)
- **Flutter Static Analysis (`flutter analyze`):** 0 compile errors (31 info/deprecation notices; 1 test warning fixed)
- **Flutter Tests (`flutter test`):** 6 passed, 11 skipped (live backend dependency in test fixture), 1 font-path failure **FIXED**

## Defect Log

| ID | Module | Screen / File | Issue Description | Priority | Status |
|---|---|---|---|---|---|
| AUD-001 | Authentication | `frontend/src/components/LoginModal.jsx` | Focus-stealing `useEffect` depended on inline `[open, onClose]`, jumping cursor back to email while typing password | P1 | **FIXED AND RETESTED** |
| AUD-002 | Public Website | `frontend/src/components/OdooWebsitePortal.jsx` | Raw `Failed to fetch` displayed when backend port `8001` is offline | P2 | **FIXED AND RETESTED** |
| AUD-003 | Recruitment | `frontend/src/views/HrOperationsModules.jsx:145` | Kanban stage `<select>` text wrapped onto 2 lines and slightly clipped vertically (`h-7`) | P3 | **FIXED** (`h-8`, `leading-tight`) |
| AUD-004 | Dashboard (Dark Mode) | `frontend/src/views/RoleDashboard.jsx:552` | UAE regional bar used `bg-[#101014]`, low contrast inside dark `#18181F` card | P3 | **FIXED** (`bg-[#64748B]`) |
| AUD-005 | Flutter Tests | `aixohr_app/test/employees_test.dart:15` | Hardcoded `C:/src/flutter/...` font path failed on `D:/flutter` machines | P2 | **FIXED** (env/path detection) |
| AUD-006 | Flutter Tests | `aixohr_app/test/crud_test.dart:87` | Unnecessary null-aware `?.index` analyzer warning | P3 | **FIXED** |
| AUD-007 | Backend Hygiene | `rbac.py`, `payroll_router.py` | Python `datetime.utcnow()` deprecation warnings | P3 | **OPEN (non-blocking)** |
| AUD-008 | Biometric Hardware | Physical ZKTeco / Suprema / Hikvision devices | No physical terminals available in dev environment | P1 | **NOT TESTED (hardware required)** |
| AUD-009 | Compliance Sign-Off | `backend/app/services/statutory.py` | Statutory percentages (IN/OM/SA/AE) require qualified payroll/legal review prior to launch | P1 | **REQUIRES BUSINESS APPROVAL** |
| AUD-010 | Media Assets | Hero/Skylines (`image-generator`) | 9 optional additional photos/videos blocked by upstream `HTTP 503` capacity | P3 | **BLOCKED (optional)** |

## Module Verification Matrix

| Module | Screen / Flow | Status | Evidence |
|---|---|---|---|
| Public Website | Cinematic Hero, Workbench, Biometrics, Payroll Flow, Corridor, Mobile ESS, Careers, FAQ | **PASS** | Browser verified `1440×900`–`360×800` |
| Auth & Login Wizard | Sign In, wrong password `401`, eye toggle, focus lock, Forgot Password, Sign Out | **FIXED AND RETESTED** | `final_step_227.png` |
| HR Dashboard | Light/Dark mode toggle, WelcomeBanner, KPI cards, sidebar collapse/expand | **PASS** | `step_237`, `step_239` |
| Employees | Directory (`1–6 / 6`), archive/unarchive, PDF resume | **PASS** | Browser + 2 unit tests |
| Attendances | Kiosk, logs, biometric device config, break checkout RBAC | **PASS** | Browser + 3 unit tests |
| Time Off | Leave requests, allocations, types, holidays | **PASS** | Browser verified |
| Payroll & Work Entries | Live ledger, 10 sub-tabs, AST engine, statutory tests, PDF snapshot | **PASS** | Browser + 13 unit tests |
| Recruitment | 5-column Kanban pipeline, stage selector | **PASS** (P3 fixed) | Browser verified |
| Expenses | Claims table (`INR`, `SAR`) | **PASS** | Browser verified |
| Timesheets & Fleet | Log entries, fleet list | **PASS** | Browser verified |
| Separation & EOSB | Calculator & selector | **PASS** | Browser verified |
| Multi-Country Setup | 4 regional entities (`IN`, `OM`, `SA`, `AE`) | **PASS** | Browser verified |
| Settings & RBAC | 8 sub-sections, branding, permissions, audit logs | **PASS** | Browser verified |
| Biometric Hardware Sync | Live physical terminal connection | **NOT TESTED** | No physical hardware |
| SMTP Live Delivery | Real external email delivery | **NOT TESTED** | Sandbox credentials required |
| Flutter Release APK/AAB | Android/iOS release build & signing | **NOT TESTED** | Release keystore required |
