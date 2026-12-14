# aixohr Design System & Style Guide

Single source of truth for the **aixohr** web application visual layer.
All CSS custom properties live in [tokens.css](src/styles/tokens.css) and reusable components live in [ui/index.jsx](src/components/ui/index.jsx).

---

## 1. Brand Assets (Supplied Verbatim)

| Asset | Path | Usage |
|---|---|---|
| Full Logo (light theme) | `/assets/brand/aixohr-logo-light-mode.png` | Transparent RGBA, icon + near-black wordmark for light surfaces |
| Full Logo (dark theme) | `/assets/brand/aixohr-logo-dark-mode.png` | Transparent RGBA, icon + white wordmark for dark surfaces |
| Icon Mark (transparent) | `/assets/brand/aixohr-icon-transparent.png` | Collapsed sidebar, favicon, apple-touch-icon, small spaces |

Use the reusable `<Logo variant="full" | "icon" height={36} surface="auto" | "light" | "dark" />` component (`src/components/Logo.jsx`). Do **not** redraw, recolor, stretch, crop, wrap in a background pill, or apply CSS filters/shadows/borders to the logo.

---

## 2. Color Tokens

| Token | Hex | Usage |
|---|---|---|
| `--brand-magenta` | `#D4147A` | Primary actions, active nav bar/text, links, focus rings (**only** brand color used for text on white) |
| `--brand-orange` | `#FF5722` | Secondary accent, unread dot, KPI top bars, chart series (**never** text on white) |
| `--brand-gold` | `#FFB800` | Small highlights, `4-COUNTRY SUITE` pill (`#111111` ink text), KPI top bars, chart series (**never** text on white) |
| `--brand-gradient` | `linear-gradient(90deg, #D4147A, #FF5722, #FFB800)` | Logo & rare small accent bars only |
| `--ink` | `#111111` | Headings, primary body text, secondary button border |
| `--text-muted` | `#5B5560` | Secondary labels & metadata (passes WCAG AA 4.5:1 on `#FFFFFF`, `#FFF6F0`, `#F7F4F5`) |
| `--bg` | `#FFFFFF` | Cards, sidebar, top bar, landing surface |
| `--bg-soft` | `#FFF6F0` | Warm panels, active nav tint, table headers, row hover, icon tiles |
| `--bg-subtle` | `#F7F4F5` | Workspace background behind cards |
| `--border` | `#ECE7EA` | Default `1px` borders & table dividers |

### Status Colors (Status Only — Never Brand)

| Status | Dot / Solid Token | Soft Badge Surface | Accessible Text |
|---|---|---|---|
| Success | `--success` (`#1F9D55`) | `--success-soft` (`#EAF8F0`) | `--success-text` (`#166534`) |
| Warning | `--warning` (`#B45309`) | `--warning-soft` (`#FEF5E7`) | `--warning-text` (`#92400E`) |
| Danger | `--danger` (`#D92D20`) | `--danger-soft` (`#FEF0EE`) | `--danger-text` (`#B42318`) |
| Info | `--info` (`#2563EB`) | `--info-soft` (`#EEF4FF`) | `--info-text` (`#1D4ED8`) |

Chart series order: `magenta → orange → gold → ink → muted gray` (`--chart-1` to `--chart-5`), gridlines in `--border`.

---

## 3. Typography

- **Primary Sans**: `Nunito` (`400`, `600`, `700`, `800`, `900`) via Google Fonts.
- **Monospace**: `JetBrains Mono` (`400`, `500`, `600`, `700`) for timestamps, IDs, rule codes, and audit action keywords.

| Role | Size / Weight | Tracking |
|---|---|---|
| Page title | `28px / 800` | tight |
| Section title | `20px / 800` | normal |
| Card label | `12px / 800` uppercase | `1px` |
| KPI number | `40px / 900` (`tabular-nums`) | `-0.02em` |
| Body | `14px / 600` | normal |
| Caption | `12px / 600` | normal |

---

## 4. Shape, Spacing & Elevation

- **Spacing grid**: `8px` base (`--space-1` through `--space-16`).
- **Radii**: cards `16px`, buttons/inputs/controls `12px`, pills `999px`.
- **Borders**: `1px solid var(--border)`.
- **Elevation**: flat by default (`none`), subtle `0 1px 2px rgba(17,17,17,0.04)` on hover only.
- **Touch targets**: `min-height: 44px` on primary/secondary buttons, nav items, and form inputs.
- **Icons**: Lucide outline (`20px`, `1.75` stroke). No emoji in UI chrome.
- **Motion**: `150ms ease` for hover/focus only, honoring `prefers-reduced-motion`.

---

## 5. Shared Components (`src/components/ui/index.jsx`)

- `Button` — variants: `primary` (magenta fill, white text), `secondary` (white, `2px` ink border), `ghost`, `destructive`.
- `Card` — flat white `16px` container with `1px` `--border`.
- `KpiCard` — `4px` top accent bar (`magenta`, `orange`, `gold`, `magenta`), uppercase label, `40/900` KPI figure, `40px` `--bg-soft` magenta icon tile.
- `Badge` — soft tinted background + leading dot + accessible text (never color alone).
- `Field`, `Input`, `Select`, `Textarea` — label above control, `12px` radius, `2px` magenta focus ring, inline error in `--danger-text`.
- `TableWrap` — `--bg-soft` sticky uppercase header, `1px` row dividers, hover `--bg-soft`.
- `Modal` / `Drawer` — `16px` radius, `1px` border, `rgba(17,17,17,0.40)` dimmed overlay.
- `Tabs`, `Pagination`, `EmptyState`, `Skeleton`, `SectionHeader`, `Toast`.

---

## 6. Screen Inventory & Redesign Checklist

### Shell & Shared Components
- [x] `index.html` — favicon (`/aixohr-icon.svg`), apple-touch-icon, Nunito & JetBrains Mono, `<title>aixohr</title>`
- [x] `src/styles/tokens.css` — global design token file + dark mode overrides
- [x] `src/index.css` — `@theme`, shared utility classes, legacy class remapping, magenta scrollbar thumb
- [x] `src/components/ui/index.jsx` — shared UI component library
- [x] `src/components/Brand.jsx` — supplied `aixohr` logo & collapsed icon
- [x] `src/App.jsx` — `264px` collapsible white sidebar, `<1024px` overlay drawer, `72px` white top bar
- [x] `src/components/AttendanceSystray.jsx` — attendance dot, break countdown, systray tabs
- [x] `src/components/OdooChatter.jsx` — chatter notes & messages
- [x] `src/components/ForgotPassword.jsx` — password reset form
- [x] `src/components/PasswordDialog.jsx` — password change/set modal

### Top-Level Screens
- [x] `src/components/OdooWebsitePortal.jsx` — Landing Page (`aixohr Home.png`), Careers, Sign In & Apply Job modals
- [x] `src/views/RoleDashboard.jsx` — System Admin, HR Admin, Manager & Employee Dashboards
- [x] `src/views/EmployeesModule.jsx` — Kanban, List, Org Chart, Employee Profile, Archive, Print layout
- [x] `src/views/OrgChart.jsx` — Reporting hierarchy chart
- [x] `src/views/EmployeeBreakSettingsPanel.jsx` — Break checkout rules panel
- [x] `src/views/AttendanceDevicesModule.jsx` — Kiosk, Biometric devices, Overtime, Break settings
- [x] `src/views/TimeOffModule.jsx` — Leave requests, Allocations, Types, Public Holidays
- [x] `src/views/HrOperationsModules.jsx` — Recruitment Kanban, Expenses, Timesheets & Fleet, Separation & EOSB, Companies / Multi-Country Setup
- [x] `src/views/SettingsModule.jsx` — Attendance & General, Branding, Users, Portal Access, Access Matrix, RBAC, Workflows, Audit Logs
- [x] `src/views/MailServersPanel.jsx` — Outgoing/Incoming email server configuration
- [x] `src/views/PayrollWorkEntriesModule.jsx` — Payroll sub-navigation shell & Work Entries table

### Payroll Sub-Views (`src/views/payroll/`)
- [x] `PayrollDashboardTab.jsx`
- [x] `SalaryComponentsTab.jsx`
- [x] `SalaryStructuresTab.jsx`
- [x] `SalaryRulesTab.jsx`
- [x] `SalaryRuleFormModal.jsx`
- [x] `SalaryRuleVariablesPanel.jsx`
- [x] `SalaryRulesConfigModal.jsx`
- [x] `EmployeeSalaryTab.jsx`
- [x] `PayrollProcessingTab.jsx`
- [x] `PayrollRunDrawer.jsx`
- [x] `PayslipsAndRegisterTab.jsx`
- [x] `SalarySlipPreviewCard.jsx` *(outer chrome updated; PDF preview sheet kept faithful to the backend PDF output)*
- [x] `StatutoryAndReportsTab.jsx`
- [x] `CompanyBrandingSettingsPanel.jsx` *(UI chrome updated; inline fallback PDF logo SVG preserved)*

---

## 7. Verification Notes

- Zero changes made to `backend/`, `src/api.js`, routes, database models, or RBAC permissions.
- Existing copy preserved verbatim except rebranding `"Aixobee"` → `"aixohr"`.
