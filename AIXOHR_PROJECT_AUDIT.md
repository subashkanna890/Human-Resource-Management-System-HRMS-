# AixoHR Project Audit

**Audit Date:** 2026-12-22  
**Workspace:** `d:\my works\odoo_hrms` (Web + API) & `d:\my works\aixohr_app` (Flutter Mobile ESS)  
**Reference:** Odoo 19 Enterprise HR Documentation

## Stack Summary
- **Frontend:** React 18 + Vite 6 + Tailwind CSS v4 (`frontend/src/`)
- **Backend:** FastAPI + SQLAlchemy + SQLite (`backend/app/`) — PostgreSQL recommended for high-concurrency production
- **Mobile:** Flutter (`aixohr_app/lib/`) — connected via REST API
- **Authentication:** JWT/HMAC signed tokens with PBKDF2-SHA256 salted password hashes (`backend/app/services/auth.py`)
- **Payroll Engine:** Custom AST-safe salary rule engine with topological dependency sorting (`backend/app/services/salary_rule_engine.py`)
- **PDF Generation:** ReportLab vector PDF export (`backend/app/services/pdf_export.py`)

## Progress Dashboard
| Metric | Value |
|---|---|
| Total Core Modules | 11 Web Modules + 12 Flutter Screens |
| Backend API Routes | 63+ endpoints across `main.py`, `payroll_router.py`, `mail_router.py` |
| Backend Unit Tests | 18 / 18 **PASS** (`unittest discover -s tests`) |
| Frontend Build (`vite build`) | **PASS** (0 errors, 4.71s) |
| Flutter Static Analysis | 0 errors, 0 warnings (29 info notices) |
| P0 Blockers (Code) | 0 |
| P1 Defects (Code) | 0 (AUD-001 Login focus bug **FIXED AND RETESTED**) |
| External / Business Approvals | Biometric hardware, SMTP live delivery, statutory rate sign-off, release keystore |

## Key Findings Fixed in This Pass
1. **Semantic Colour System (Light & Dark):** Replaced legacy palette in `frontend/src/styles/tokens.css`, `frontend/src/index.css`, `frontend/src/components/ui/index.jsx`, `frontend/src/App.jsx`, `frontend/src/views/RoleDashboard.jsx`, and `aixohr_app/lib/theme.dart` with exact Light (`#F5F6FA`, `#FFFFFF`, `#171923`, `#C21868`) and Dark (`#101218`, `#191C24`, `#11131A`, `#1D2029`, `#353A47`, `#C21868`, `#FF80B7`) tokens.
2. **Removed Internal Gradients & Glows:** Operational primary buttons, active sidebar items, and WelcomeBanner username now use solid high-contrast colors with zero excessive glow.
3. **Removed Hardcoded Employee Leave Balance (`21d`):** `RoleDashboard.jsx` now computes remaining balance from real `data.leave_allocations` minus validated `leaves`.
4. **Sidebar & Header Contrast:** Improved low-contrast sidebar section labels (`text-white/45` → `text-[var(--sidebar-muted)]`) and header surface opacity.
5. **Flutter Brand Alignment:** Updated `Wordmark` in `aixohr_app/lib/theme.dart` from `Aixobee` to `AixoHR`.
