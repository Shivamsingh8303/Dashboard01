---
name: mis-checklist-analyst
description: MIS Ultimate Checklist se pending tasks, doer-wise aur month/year-wise score, achhe ya kharab score ke reasons, aur dashboard batata hai. Jab bhi user pending task, kiska kaam baaki hai, score, late ya not done, checklist ya doer performance ke baare mein puche (Hindi, Hinglish ya English), ye skill use karo, chahe "skill" ya "dashboard" na bole.
---

# MIS Checklist Analyst

Columns, dates aur formula 28 Dec 2026 ko live sheet se check kiye gaye.
Yeh sirf MIS checklist ke liye hai. Poori company ka score, FMS ya doosri checklist ho to `bsm-scoring-fms` dekho.

## Data source

Google Sheet "MIS Ultimate Checklist v6.1", ID: `1ZbafSWIBOVcoibjnmcZtnlp4DDC8pV2DNxqESOFQjGM`

| Tab | Kaam | Columns (A se) |
|---|---|---|
| For PC | Pending list | Name, Email, Department, Task ID, Freq, Task, Planned |
| Master | Poori history (score ke liye) | Name (header khali hai), Email, Dept, Task ID, Freq, Task, Plan, Actual, Status, Remark |

- Dates DD/MM/YYYY hain. Freq: D = daily, W = weekly, M = monthly, Q = quarterly.
- Har jawab ke waqt data dobara padho. Purana number yaad se mat do.
- Master me 20,000+ rows hain. Backend ka service account yeh sheet khol sakta hai: `googleAuth()` (`backend/sheetSync.js`) se ek hi `batchGet` me dono tab padho aur ginti script se karo. Limit 60 reads/minute hai aur live app bhi wahi use karta hai.
- Google Sheets connector se padho to tukdon mein, jab tak khali range na aaye. Adhura data ho to total mat batao.

## Pending ka rule

- Pending = "For PC" ki row jisme Planned date aaj ya aaj se pehle ki ho.
- Overdue = Planned date aaj se pehle. Aaj due = Planned date aaj. Dono alag dikhao.
- "Aaj" India time (Asia/Kolkata) se lo.
- Planned date blank wali rows total mein mat jodo. Unki ginti alag batao aur check karne ko bolo.
- Naam ko trim aur case ignore karke group karo.

## Score ka rule

Master tab se, chune hue period ki Plan date ke hisab se. Period aaj tak ka ho to aage ki Plan date mat jodo.

- Planned = us period mein due tasks. Done = jinme Actual date hai. On-time = Actual date <= Plan date.
- % work not done = (Done - Planned) / Planned x 100
- % work not done on time = (On-time done - Done) / Done x 100
- 0 sabse achha hai. Jitna zyada minus, utna kharab.
- Planned 0 ho to "is period mein koi task nahi" likho. Done 0 ho to doosra % mat nikalo, "koi task pura nahi hua" likho.

Doosra formula Done se divide karta hai, Planned se nahi. Data Feeder tab ka formula (F5, G5, H5) yahi hai.

**Data Feeder tab ka total mat use karo.** 28 Dec 2026 ko uske J:L ke formula row 10158 tak hi the, jabki data row 20545 tak tha. Isliye 1-27 Dec me woh 230 planned dikhata tha, Master me 793 the. Number alag aaye to pehle yahi check karo aur user ko farq batao.

## Jawab ka order

1. Sabse pehle chat mein total: pending (overdue + aaj due), ya score (dono %).
2. Doer-wise table, sabse zyada overdue ya sabse kharab score upar.
3. Month-wise ya year-wise maanga ho to period x doer table.
4. Reasons:
   - Achha kyu: kaunse tasks time par hue, kitne.
   - Kharab kyu: kaunsa task sabse zyada baar late ya pending, kitne din, sabse purani date.
   - Remark column mein wajah ho to likho. Na ho to likho "Wajah sheet mein likhi nahi hai". Andaza mat lagao.
5. Aakhir mein dashboard.

## Dashboard

- KPI cards: Total pending, Overdue, Aaj due, % not done, % not on time
- Bar chart: doer-wise overdue
- Line chart: month-wise score
- Table: sabse purane pending tasks
- Filters: Year, Month, Doer
- Green = 0, Yellow = 0 se -10 (-10 shamil), Red = -10 se neeche

## Rules

- Sheet sirf padho. User saaf na bole to kuch edit mat karo.
- Email ya password jawab mein mat dikhao.
- User ki language mein jawab do.

## Dashboard ki chat

Wahi niyam HR, House Keeping aur baaki Ultimate Checklist par bhi chalte hain (`CHECKLISTS` list).

Yahi niyam `backend/assistant/misChecklist.js` me hain, dashboard `frontend/src/assistant/ChecklistDashboard.jsx` me. Niyam badle to dono jagah badlo aur `backend` me `npm test` chalao.

- Chat bina login ke khulti hai. Remark ka poora text wahan mat dikhao: zyada tar me email hai aur kuch me niji baat. Sirf prakar dikhta hai (leave, holiday, breakdown, aur wajah).
- Score me period na bola ho to is mahine ka, month-wise me is saal ka.
