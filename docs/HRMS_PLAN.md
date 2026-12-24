# Aixobee HRMS: நிலை (2026-12-24)

Code: `subash-kan-works` branch. Live server-இல் backend + website deploy செய்யப்பட்டது. App: `Aixobee.apk`.

## 1. முடிந்தவை

- Employee login; company வாரியாக தரவுப் பிரிப்பு (helpdesk, appraisal, shift, asset, announcement, audit log உட்பட)
- புதிய company-க்கு: branch, work week, leave policy, salary structure, payroll period
- Leave policy (company / department / employee); approval chain (Manager → HR)
- General request, salary advance, loan (EMI payroll-இல்), comp-off
- Interview schedule, onboarding checklist, documents, training + test
- Careers page-இல் resume upload
- Document expiry பட்டியல்; 30 நாள் முன் email (outgoing mail server இருந்தால்)
- Final settlement கணக்கு; salary bank file (CSV)
- Mail server password encryption
- Demo logins-ஐ off செய்யும் switch (Company Set-up, System Administrator மட்டும்)
- Server reboot ஆனால் backend தானாக start ஆகும் (`/home/ubuntu/nexus-hrms-start.sh`, crontab `@reboot`)

## 2. சோதனை

- Scenario tests 25/25 pass (`backend/tests_scenarios`); permission checks 32/32; பழைய tests 18 pass, 1 முன்பே இருந்த error (`test_single_rule_preview`)
- App: screens 4 roles-க்கும் திறக்கின்றன. Website: local demo copy-இல் முக்கிய screens பார்க்கப்பட்டன
- App-இல் file தேர்வு (document / resume) உண்மையான phone-இல் சோதிக்கவில்லை
- Server reboot செய்து பார்க்கவில்லை (அதே server-இல் பிற sites ஓடுகின்றன)
- Live account-களில் login செய்து சோதிக்கவில்லை

## 3. நீங்கள் செய்ய வேண்டியவை (launch-க்கு முன்)

1. உங்கள் சொந்த System Administrator user உருவாக்கி, அதில் login செய்து, demo logins-ஐ off செய்யவும்
2. Test email அனுப்பி வருகிறதா பார்க்கவும்
3. Gulf company-களின் அடுத்த payroll தொகைகளைச் சரிபார்க்கவும் (contracts அந்தந்த நாட்டு structure-க்கு மாறின)
4. சட்ட விகிதங்களை auditor/CA மூலம் உறுதி செய்யவும்
5. Chat-இல் paste செய்த SSH key-ஐ மாற்றவும்

## 4. வரம்புகள்

- Bank file பொதுவான CSV; வங்கி கேட்கும் WPS SIF / Mudad format அல்ல
- Final settlement-இல் கடைசி மாத சம்பளம் சேராது (payroll மூலம்)
- India TDS, PT, LWF; Saudi GOSI, UAE GPSSA (secondary sources); Oman SPF 8% / 11.5% ceiling 3000 (உறுதி செய்யப்படவில்லை)
- https://www.pwc.com/m1/en/tax/documents/2026/gcc-social-security-employment-updates.pdf
- Per-user billing / subscription (₹50/100/150 plans) இன்னும் கட்டப்படவில்லை
