# Aixobee HRMS: சோதனை முடிவுகள் மற்றும் திட்டம்

சோதித்தது: `subash-kan-works` branch, demo data உள்ள local copy. Website/app screens-ஐ இந்தச் சுற்றில் click செய்து பார்க்கவில்லை.

## 1. இப்போது சரிசெய்தவை (live-இல் இன்னும் இல்லை)

| பிரச்சனை | இப்போது |
|---|---|
| புதிய employee-க்கு login உருவாகவில்லை | உண்மையான email இருந்தால் login தானாக உருவாகும். HR password set செய்யலாம், அல்லது "Forgot password" |
| ஒரு company HR எல்லா company தரவையும் பார்த்து மாற்ற முடிந்தது | தன் company மட்டும் |
| ஒரு company HR payroll ஓட்டினால் எல்லா company-க்கும் payslip | தன் company மட்டும் |
| Leave: balance-ஐ மீறலாம், negative நாட்கள், தவறான தேதி | தடுக்கப்படும் |
| வேலையை விட்டவர் login செய்ய முடியும் | archive செய்தால் login நிற்கும் |

குறிப்பு: helpdesk, appraisal, announcement, shift, asset, audit log ஆகியவை இன்னும் company வாரியாகப் பிரிக்கப்படவில்லை.
பழைய built-in demo login-கள் (hradmin01 போன்றவை) எல்லா company-யையும் பார்க்கும்; launch-க்கு முன் நீக்க வேண்டும்.

## 2. உங்கள் தேவை vs இப்போது உள்ளது

| தேவை | நிலை |
|---|---|
| Company உருவாக்கம், 4 நாடுகள் (IN, OM, SA, AE) | உள்ளது |
| Branches | **இல்லை** (employee-இல் ஒரு text field மட்டும்) |
| Company-க்கு default salary structure / rules | **India company 1-க்கு மட்டும்**. புதிய company-க்கு எதுவும் இல்லை |
| Company / group / employee வாரியாக leave structure | **இல்லை** (leave type நாடு வாரியாக மட்டும்) |
| Work schedule | **இல்லை** (ஒரு text field) |
| Interview schedule | **இல்லை** |
| Recruitment pipeline, careers page | உள்ளது; resume upload **இல்லை** |
| Onboarding checklist, documents | **இல்லை** |
| Check-in/out, breaks, geofence | உள்ளது |
| Loan, salary advance, EMI பிடித்தம் | **இல்லை** (salary component பெயர் மட்டும்) |
| General request | **இல்லை** (helpdesk ticket மட்டும்) |
| Overtime → compensatory leave | **இல்லை** |
| Training, session, test, score | **இல்லை** |
| Manager → HR, dynamic approval levels | **பகுதி**: settings உள்ளது; leave approval அதைப் பின்பற்றுகிறதா என்று உறுதி செய்யவில்லை |
| Employee profile update | பகுதி: contact விவரங்கள் |

## 3. நாட்டு சட்ட விதிகள் (launch-க்கு முன் கட்டாயம் சரிபார்க்க)

இவை code-ஐப் பார்த்தும் எனக்குத் தெரிந்த விதிகளிலிருந்தும் எழுதியவை. அரசு இணையதளம் அல்லது auditor/CA மூலம் உறுதி செய்ய வேண்டும்.

- **India:** TDS தோராயக் கணக்கு மட்டும் (உண்மையான slab, rebate இல்லை). Professional Tax, LWF மாநிலத்துக்கு மாநிலம் மாறும்; code ஒரே தொகை எடுக்கிறது. Gratuity-க்கு 5 வருடத் தகுதி சரிபார்க்கப்படவில்லை.
- **Oman:** 2023 Social Protection Law-க்குப் பிறகான contribution விகிதங்கள்.
- **Saudi:** புதிய பணியாளர்களுக்கு மாறிய GOSI விகிதங்கள்; 5 வருடத்துக்குப் பின் 30 நாள் leave, sick leave tier இல்லை.
- **UAE:** புதிய GPSSA விகிதங்கள். Expat கணக்கு "DEWS" எனக் குறிக்கப்பட்டுள்ளது; DEWS என்பது DIFC-க்கு மட்டும்.

## 4. கட்டும் வரிசை

1. **Company அமைப்பு:** branches; company-க்கு default salary structure + rules + leave types (on/off, சொந்தமாகச் சேர்க்கலாம்); work schedule; leave policy (company / group / employee).
2. **Requests & approvals:** dynamic approval levels, loan, advance, EMI பிடித்தம், general request, comp-off.
3. **Recruitment & onboarding:** resume upload, interview schedule, offer, onboarding checklist, documents.
4. **Training:** course, session, assignment, test, score.
5. **சட்ட விதிகள் திருத்தம்** (சரிபார்த்த மதிப்புகளுடன்).
6. **Website + app screens**, பிறகு முழு end-to-end சோதனை.
7. **கூடுதல் பரிந்துரைகள்:** bank/WPS file export, payslip password, visa/Iqama expiry நினைவூட்டல், final settlement, backup, server auto-start.

இது ஒரே நாளில் முடியும் என்று உறுதி சொல்ல முடியாது; ஒவ்வொரு கட்டமும் சோதித்த பிறகே அடுத்ததற்குப் போவேன்.
