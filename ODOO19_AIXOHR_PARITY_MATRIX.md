# Odoo 19 Enterprise — AixoHR Parity Matrix

**Updated:** 2026-12-22

| Module | Odoo 19 Reference | AixoHR Status | Implemented Functionality | Key Gaps / Notes |
|---|---|---|---|---|
| Employees | `hr.employee` | **PASS** | Directory, create/edit, archive/unarchive, org chart, skills, documents, contract info, resume PDF | Equipment & certification sub-tabs partial |
| Recruitment | `hr.applicant` | **PASS** | Job positions, public careers page, Kanban pipeline, stage selector | Automated offer-letter email requires SMTP sandbox |
| Attendances | `hr.attendance` | **PASS** | Check-in/out, kiosk, header systray, break checkout RBAC, corrections | Physical ZKTeco/Suprema/Hikvision hardware untested |
| Time Off | `hr.leave` | **PASS** | Leave requests, allocations, holidays, leave types, real balance calc | Accrual cron scheduler optional |
| Payroll & Work Entries | `hr.payslip` | **PASS** | Salary structures, AST salary rule engine, variables panel, work entries, batch runs, lock/approve/pay, PDF snapshots | Multi-country statutory rates require legal sign-off |
| Multi-Country (IN/OM/SA/AE) | Localization | **PARTIALLY IMPLEMENTED** | Configurable companies, currencies (`INR`, `OMR`, `SAR`, `AED`), statutory service formulas | **REQUIRES BUSINESS APPROVAL** for live statutory rates |
| Timesheets & Fleet | `account.analytic.line` / `fleet.vehicle` | **PASS** | Timesheet logging & fleet register | Combined under one sidebar item; split menu optional |
| Expenses | `hr.expense` | **PASS** | Expense claims, approval workflow, multi-currency | Receipt OCR not implemented |
| Separation & EOSB | Departure Wizard | **PASS** | EOSB calculation & departure selector | Full automated offboarding checklist partial |
| Appraisals | `hr.appraisal` | **PARTIALLY IMPLEMENTED** | Not yet a standalone top-level module | Planned post-staging |
| Planning | `planning.slot` | **PARTIALLY IMPLEMENTED** | Working schedules & shift settings | Full drag-and-drop Gantt shift board planned |
| RBAC & Multi-Company | `ir.model.access` / `res.company` | **PASS** | Role matrix, company switcher, scoped data (`scopeToCompany`), audit logs | Field-level ACL rules can be expanded |
| Chatter & Mail | `mail.thread` | **PASS** | `OdooChatter` notes/messages, Mail Servers panel | Live SMTP delivery untested |
| Flutter Mobile ESS | Mobile App | **PASS (Dev)** | 12 screens, REST API wired, Light/Dark theme updated, `flutter analyze` 0 errors | Release APK/AAB requires signing keystore |
