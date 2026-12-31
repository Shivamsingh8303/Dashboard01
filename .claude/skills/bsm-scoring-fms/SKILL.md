---
name: bsm-scoring-fms
description: Use when working on BSM scoring, the Scoring Master sheet, FMS or checklist sheets, System Creation FMS, the sheet sync, or the dashboard's AI assistant, or when a score looks wrong or differs between the sheet and the dashboard.
---

# BSM scoring and FMS

Verified against the live sheets on 28 Dec 2026. Explanations shown to users live in `backend/assistant/knowledge.js`; keep both in step.

## Data flow

```
FMS / checklist (Planned, Actual per step)
  -> employee's own sheet: DataJobs -> Feeder Sheet -> Performance-Daily (A:H = daily total)
  -> "Auto Data Importer-MIS Scoring N" (Index tab lists each copy and its last run)
  -> Scoring Master sheet, tab DATA (E:L; other columns are formulas)
  -> backend/sheetSync.js -> MongoDB autoscore.scoring -> dashboard and assistant
```

FMS scores take a separate path: each FMS's "Data Feeder" tab -> IMPORTRANGE -> "System Details" tab in System Creation FMS.

## Score

`((onTime + late / 2) / planned - 1) * 100`. 0 is best, -100 is lowest.

- On time: Actual date <= Planned date. Late: Actual date after it. Pending: no Actual.
- For a period or department, add up the activities first, then apply the formula once. Never average the scores.
- The "Average Score" card uses this formula too. A simple average of the daily scores is wrong: every day without work would count as 0, the best score.
- Work dated after today is not counted (`filterRows` in `kpi.js`): it is not due yet.
- Nothing planned = no score, not 0.

## Sheets

| Sheet | ID | Notes |
|---|---|---|
| Scoring Master sheet | `1OUGIjQle3Gx1cQcRJZ4a6UpsxfRK0xUGJoT889LSpOM` | `DATA`: B name, C dept, E from, G planned, H done, I late, J on time, K pending, L score, P active. `EMPLOYEE LIST`: B active, C name. `MIS score`: totals for the period in L2:M2 |
| System Creation FMS | `1vb3cFYqx3GYUDhJK7AZZF8Ty5HFlgcHH0XLZuFKmDuY` | `System Details`: headers row 6, data from row 7, period in AU4:AV4, C score, AY:BC counts |

The service account can open these two and, on 28 Dec 2026, the MIS, HR and House Keeping checklists. Any other sheet must be shared with it (Viewer) by its owner first.
Never open or quote the `pass` / `password` tabs.

## FMS layout

Top rows are What, Who, How, When, then the headers. Each step has Planned, Actual, Status, Time Delay and usually Remarks. Selecting a Status fills Actual with that day's date. "Not Required" is not counted.

## A score differs from the sheet

1. Compare the last sync time (`sync_logs`, or "Data as of" in the chat) with the sheet. An old sync is the usual cause.
2. Check the person is Active in `EMPLOYEE LIST`. Inactive people are left out of the dashboard.
3. Compare the same dates. `MIS score` uses L2:M2.
4. If the master sheet itself is wrong, check the importer's Index tab, then DataJobs in the employee's sheet, for the last run and errors.

On 28 Dec 2026, scores calculated from the live `DATA` tab matched `MIS score` for all 50 active people with planned work.

## Assistant rules

- Numbers come from code (`functions.js`, `systems.js`), never from the model.
- FMS steps (who, time, purpose) are in `backend/assistant/fmsProcess.js`, copied from the What / Who / When rows. Common questions are in `faq.js`; a question matches only on exactly the same main words. If a sheet's steps change, update the file.
- Left out on purpose, because guests can open the chat: party names, phone numbers, claim limits, voucher amounts, and the approval chain of vendor payment and Rokad.
- The Google service account allows 60 reads a minute, shared with the live app. Do not loop over many sheets with it.
- Order in `route.js`: systems and guides, common questions, ready-made answers, Gemini.
- `understand.js` corrects spelling, joins follow-ups and asks when a name fits several people. The question as typed is always tried before the corrected one. Never add small common words to `FIXES`, or names get "corrected".
- With the AI on, a ready-made answer is used only when every word is understood.
- A system's score and a person's score are different things.
- If a header in `System Details` moves, `parseSystems` throws on purpose. Update `COLS`.
- The chat is open to guests, so do not add private data to it.
- Run `npm test` in `backend` after any change.
- Performance questions ("X ka score kyu kam hai", "month wise score", "X vs Y score") are answered by `backend/assistant/report.js`, in this order: total score, table, reasons, actions, dashboard. Reasons come only from daily counts. Task names, delay days and Remarks are not in the scoring data, so say that instead of guessing.
- Pending and score inside a department checklist come from `backend/assistant/misChecklist.js` (live sheet, 1 minute cache), before every other answer. The question must name the checklist ("HR checklist"). All 17 are listed in `CHECKLISTS` there; one that is not shared with the service account, or has another layout, falls back to System Details and is tried again every 10 minutes.
