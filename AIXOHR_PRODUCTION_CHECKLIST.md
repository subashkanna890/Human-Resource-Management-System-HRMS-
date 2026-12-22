# AixoHR Production Readiness Checklist & Known Limitations

## Final Release Decision
**`READY FOR STAGING`** *(Not yet cleared for full public production launch until the external blockers below are signed off.)*

## Completed & Verified
- [x] Git checkpoint commit saved (`4545df3`).
- [x] 63 FastAPI routes inventoried and core endpoints smoke-tested (`12/12 PASS`).
- [x] 18/18 backend unit tests pass (payroll engine, statutory rules, RBAC, AST security, PDF export, archive, breaks).
- [x] Frontend `vite build` passes cleanly (0 errors).
- [x] Login Wizard focus-theft bug fixed and retested live.
- [x] All 11 authenticated web modules verified in browser with zero `4xx`/`5xx` API errors.
- [x] Light and Dark modes verified cleanly.
- [x] Flutter SDK detected (`D:\flutter\bin\flutter.bat`); `employees_test.dart` hardcoded path fixed.

## Remaining Release Blockers (Before Production Approval)
- [ ] **REQUIRES BUSINESS APPROVAL:** Legal & payroll compliance review of India (`EPF`/`ESI`/`TDS`/`PT`), Oman (`SPF`/`EOSB`), Saudi Arabia (`GOSI`/`SANED`), and UAE (`GPSSA`/`DEWS`/`WPS SIF`) statutory formulas and effective dates.
- [ ] **NOT TESTED:** Physical biometric hardware testing (ZKTeco, Suprema, Hikvision terminals).
- [ ] **NOT TESTED:** Live SMTP email delivery & password-reset email flow using a staging sandbox.
- [ ] **NOT TESTED:** Android/iOS signed release builds (`flutter build apk --release` / `appbundle`) with production signing keystore.
- [ ] **OPS:** Replace SQLite (`odoo_hrms.db`) with PostgreSQL + automated backups and verify backup restoration for high-concurrency production workloads.
- [ ] **SECURITY:** Rotate any dev passwords before launch; confirm HTTPS, HSTS, CORS origins, and production `.auth_secret` management.
- [ ] **OPTIONAL:** Drop in bespoke MP4 background video / city skyline images if desired (upstream `image-generator` returned `HTTP 503` during this session).

## Rollback Procedure
1. **Frontend (EC2 `~/nexus-hrms`):** Keep previous `frontend/dist` as `frontend/dist-prev`; roll back via `git checkout <prev-commit>` + `npm run build` or atomic directory swap.
2. **Backend:** Back up `odoo_hrms.db` before any schema change (`cp odoo_hrms.db odoo_hrms.db.bak-<timestamp>`), revert commit, and restart the uvicorn process.
3. **Database:** Never drop/reset production tables; restore from timestamped backup if required.
