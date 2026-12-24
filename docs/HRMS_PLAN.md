# Aixobee HRMS: நிலை (2026-12-24)

Code: `subash-kan-works` branch. Live server-இல் backend + website deploy செய்யப்பட்டது. App: `Aixobee.apk` (phone-இல் இன்னும் install செய்யவில்லை).

## 1. முடிந்தவை

- Employee login உருவாக்கம்; company வாரியாக தரவுப் பிரிப்பு (helpdesk, appraisal, shift, asset, announcement, audit log உட்பட)
- புதிய company-க்கு: Head Office branch, work week, leave policy, salary structure, payroll period
- Leave policy: company / department / employee; approval chain (Manager → HR) மாற்றலாம்
- General request, salary advance, loan (EMI payroll-இல் பிடித்தம்), comp-off
- Interview schedule, onboarding checklist, documents, training + test
- Website "HR Desk" screens; app-இலும் அதே screens

## 2. சோதனை

- Scenario tests 19/19 pass (`backend/tests_scenarios`), பழைய tests 18 pass, 1 பழைய error (`test_single_rule_preview`)
- App: எல்லா screens-உம் 4 roles-க்கும் திறக்கின்றன; HR desk tabs + ஒரு request அனுப்பும் சோதனை pass
- Website: local demo copy-இல் loan approve, test எழுதுதல், document upload click செய்து பார்க்கப்பட்டது. மற்ற forms API சோதனையில் மட்டும்
- Live: health, website 200; login இல்லாமல் 401. Live account-களில் login செய்து சோதிக்கவில்லை

## 3. இன்னும் செய்ய வேண்டியவை

- Careers page-இல் resume upload
- Final settlement, bank/WPS file
- Passport/visa/Iqama expiry நினைவூட்டல்
- Server reboot ஆனால் தானாக start ஆகாது
- Mail password encryption இல்லை
- Built-in demo logins (admin01, hradmin01 ...) launch-க்கு முன் நீக்க / கட்டுப்படுத்த வேண்டும்
- App-இல் course உருவாக்க முடியாது (website-இல் மட்டும்); app-இல் document = photo மட்டும்

## 4. சட்ட விகிதங்கள் (auditor/CA உறுதி செய்ய வேண்டும்)

- India TDS, PT, LWF, gratuity விதிகள்
- Saudi GOSI, UAE GPSSA புதிய விகிதங்கள்: secondary sources அடிப்படையில்
- Oman SPF 8% / 11.5%, ceiling 3000: உறுதி செய்யப்படவில்லை
- https://www.pwc.com/m1/en/tax/documents/2026/gcc-social-security-employment-updates.pdf
