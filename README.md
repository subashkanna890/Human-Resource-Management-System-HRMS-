# NexusHRMS — Multi-Country Enterprise HRMS (India • Oman • Saudi Arabia • UAE)

Centralized Multi-Country Human Resource Management System with a FastAPI REST backend and React + TailwindCSS web portal, ready for Flutter Mobile ESS integration.

## Modules Included
- **Dashboard**: Executive KPIs, Regional Workforce Distribution (`IN`, `OM`, `SA`, `AE`), and Quick Actions.
- **Employees**: Directory (Table & Card Grid), Departments, Job Positions, Team & Org Tree, 360° Employee Profile with photo upload, skills, and career timeline.
- **Attendances & Biometric Sync**: Global navbar Check-In/Check-Out systray (GPS tracking, session editing, break management, timesheet tab) + ZKTeco, Suprema, Hikvision, and Matrix device monitor.
- **Time Off & Holidays**: Multi-level leave approvals, leave allocations, country leave types, and public holidays.
- **Payroll & Work Entries**: Automated monthly payroll calculation (`EPF`, `ESI`, `TDS`, `PT`, `LWF`, `Oman SPF`, `Saudi GOSI/SANED`, `UAE GPSSA/DEWS`), live statutory simulator, printable payslips, and WPS CSV export.
- **Recruitment, Expenses, Timesheets & Fleet, Separation & EOSB**: Complete HR operations suite.
- **Settings & Access Rights**: Light/Dark/System visual modes, 10-language UI switcher, user management, and portal access control.

## Run Locally

### 1. Backend (`http://127.0.0.1:8001`)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
.\.venv\Scripts\uvicorn app.main:app --host 127.0.0.1 --port 8001
```

### 2. Frontend (`http://127.0.0.1:5174`)
```powershell
cd frontend
npm install
npm run dev
```
