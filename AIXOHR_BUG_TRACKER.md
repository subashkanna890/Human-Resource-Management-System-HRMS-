# AixoHR Bug Tracker

**Updated:** 2026-12-22

| ID | Module | File | Issue | Priority | Status |
|---|---|---|---|---|---|
| BUG-001 | Authentication | `frontend/src/components/LoginModal.jsx` | Focus jumped back to email input on every keystroke | P1 | **FIXED AND RETESTED** |
| BUG-002 | EC2 Auth DB | `~/nexus-hrms/backend/odoo_hrms.db` | `admin@nexushrms.com` password was only set on local DB, not EC2 | P0 | **FIXED AND RETESTED** |
| BUG-003 | Theme Tokens | `frontend/src/styles/tokens.css`, `index.css` | Internal UI used gradients/glows and old palette instead of exact Light/Dark semantic tokens | P2 | **FIXED AND RETESTED** |
| BUG-004 | Dashboard | `frontend/src/views/RoleDashboard.jsx` | Hardcoded `"21d"` leave balance instead of computed `leave_allocations` minus approved leaves | P2 | **FIXED** |
| BUG-005 | Dashboard | `frontend/src/views/RoleDashboard.jsx` | Gradient username in `WelcomeBanner` reduced contrast | P3 | **FIXED** |
| BUG-006 | Sidebar | `frontend/src/App.jsx` | Low-contrast section headers (`text-white/45`) | P3 | **FIXED** |
| BUG-007 | Mobile Brand | `aixohr_app/lib/theme.dart` | `Wordmark` still displayed `Aixobee` instead of `AixoHR` | P2 | **FIXED** |
| BUG-008 | Flutter Tests | `aixohr_app/test/employees_test.dart` | Hardcoded `C:/src/flutter/...` font path | P2 | **FIXED** |
| BUG-009 | Public Portal | `frontend/src/components/OdooWebsitePortal.jsx` | Raw `Failed to fetch` when backend offline | P2 | **FIXED AND RETESTED** |
| BUG-010 | Backend | `rbac.py`, `payroll_router.py`, `payroll_models.py` | `datetime.utcnow()` deprecation warnings (Python 3.12+) | P3 | **OPEN (non-blocking)** |
| BUG-011 | Biometrics | Physical terminals | ZKTeco/Suprema/Hikvision live hardware sync untested | P1 | **NOT TESTED** |
| BUG-012 | Compliance | `backend/app/services/statutory.py` | Statutory percentages need qualified legal/payroll sign-off | P1 | **REQUIRES BUSINESS APPROVAL** |
| BUG-013 | Flutter Tests | `aixohr_app/test/employees_test.dart:94` | Live integration test expects `admin01` / `test`, which fails against real salted local DB password | P3 | **OPEN (test fixture)** |
| BUG-014 | Header Layout | `frontend/src/App.jsx:431` | Long title `"Payroll & Work Entries"` clipped at `1440px` due to `xl:min-w-[360px]` on search bar | P3 | **FIXED** |
