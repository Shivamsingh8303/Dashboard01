# AI Assistant for the Scoring Dashboard: design

Date: 26 Dec 2026. Status: waiting for approval.

## Goal

A user types (later: speaks) a question and gets a correct answer from dashboard data within seconds. General questions are answered too, and marked as not from dashboard data. Existing pages keep their look and behaviour.

**Not in scope:** changing any data, new login system, answers about user accounts, emails, employee assessments or water data, real-time Gemini Live voice (needs separate approval).

**This would be a failure if:** a number in chat differs from the screen for the same filters, Gemini invents a number, or the API key reaches the browser.

## Build order

Work stops after each stage for testing.

1. Text chat
2. Speed tuning
3. Voice
4. Charts

## Approaches considered

| Approach | Trade-off |
|---|---|
| **A. Keep data in server memory (chosen)** | Totals took about 10 ms on 62,415 rows in a test. Uses some server memory; must reload after a sync. |
| B. Query MongoDB for each question | Nothing to keep in memory, but about 320 ms per grouped query, and the KPI rules would have to be rewritten as database queries. |
| C. Move to PostgreSQL | Large migration with no benefit at this data size. |

## Parts

### Backend: `backend/assistant/`

| File | Job |
|---|---|
| `config.js` | Model names, thinking levels, limits, timeouts |
| `data.js` | Loads rows from MongoDB into memory; reloads after a sync |
| `functions.js` | The read-only data functions and their input checks |
| `quick.js` | Answers very common questions with no AI call |
| `gemini.js` | Talks to Gemini |
| `route.js` | `POST /assistant/chat`, streaming, limits, logging |

### KPI formulas: `kpi.js`

Row cleaning, date parsing, filters and KPI formulas move out of `App.jsx` with no change in behaviour.

Vercel builds from `frontend/` and Render probably runs from `backend/`, so one file outside both folders may be missing on one of them. The design therefore uses two identical copies, `frontend/src/kpi.js` and `backend/kpi.js`, and a test that fails if they differ.

### Frontend: `frontend/src/assistant/`

`ChatPanel.jsx` and `chatApi.js` in Stage 1. `voice.js` and `ChatChart.jsx` come in Stages 3 and 4. `App.jsx` only gains the import and one `<ChatPanel>` line that passes the page, filters and theme.

## How a question is answered

1. The browser sends the question, the last 6 messages, the current page and the active filters.
2. The server immediately streams "Checking data...".
3. A common question is answered by `quick.js`, with no AI call.
4. Otherwise Gemini call 1 picks functions. The server runs them in parallel.
5. Gemini call 2 writes the answer from those results, streamed as it is written. General questions finish in call 1.
6. The final message carries source, period, filters and "data as of" time, produced by code and not by Gemini.

## Data functions

All functions are read-only, accept period, department, employee and status, and return at most 20 rows.

| Function | Returns |
|---|---|
| `getKpiSummary` | The KPI card values |
| `getDepartmentScore` | Score, completion, on-time %, late %, pending, best and lowest person |
| `getEmployeeScore` | One person's totals and score |
| `comparePeriods` | Two periods and the difference, calculated in code |
| `getTopBottom` | Best or lowest employees or departments |
| `getPendingItems` | Highest pending by employee or department |
| `getTrend` | Monthly or yearly values |
| `searchRecords` | Matching daily records |

If a name matches several people, the function returns the choices and the assistant asks which one.

## Accuracy rules

- **Two kinds of score.** "Average Score" on the card is the simple average of row scores. Department and employee scores use ((on-time + late × 0.5) ÷ planned − 1) × 100. Every result is labelled with which one it is.
- **Period.** With no period in the question, the active filter is used and stated. With no filter either, all dates are used, as on the screen. That includes work scheduled up to March 2028, and the answer says so.
- **"Today"** means the date in India (Asia/Kolkata).
- **KPI card growth percentages and small trend lines** are fixed sample values in the current code, not real data. The assistant never uses them. For growth questions it uses `comparePeriods`.
- Number format is Indian, for example 12,50,000.

## Gemini

- SDK: `@google/genai` 3.x, pinned. It needs Node.js 22 or later, so the Render version must be checked.
- API: Interactions API with streaming, which Google recommends for new code.
- `store: false`, so the conversation is not stored through the API's history feature.
- Default: `gemini-3.5-flash-lite`, thinking `minimal`. For "why" and multi-step questions: `gemini-3.8-flash`, thinking `low`. Simple code rules choose between them.
- 10-second timeout, one retry on temporary errors, clear message on rate limits.
- Use a paid key. On the free tier Google uses content to improve its products, and this data has employee names.
- The system prompt is the one supplied in the request.

## Access and safety

- The dashboard is open to guests, so chat gives everyone exactly what a guest can already see. The functions have no access to users, emails or assessments.
- The server cannot verify a user's role today, so chat does not trust or use a role sent by the browser. The prompt's role is always "Viewer".
- Limits: 10 questions a minute per visitor, 500 AI questions a day in total. Both can be changed in config.
- Questions are limited to 500 characters. Function inputs are checked against known names and valid dates.
- Text inside records is treated as data, not instructions.
- Logged per question, in the server log: question, functions, model, errors, and time for each stage.

## Chat panel

A round chat button at the bottom right, above the existing Login and back-to-top buttons. On a phone the panel fills the screen.

```
+--------------------------------------+
| BSM Assistant             Clear   X  |
|--------------------------------------|
|              Lowest department today?|
|                                      |
| <Direct answer in 1-2 sentences>     |
| - up to 3 short points               |
| Source: Department Score             |
| Period: 26/12/2026 | Filters: none   |
| Data as of 26/12, 2:30 pm            |
| Copy   Retry                         |
|--------------------------------------|
| [Today's summary] [Pending] [Top 5]  |
| Type a question...            [Send] |
+--------------------------------------+
```

Send becomes Stop while an answer is streaming. Colours come from the existing light and dark theme.

## Errors

| Problem | What the user sees |
|---|---|
| Key missing | "AI is not set up yet." Common questions still work. |
| Rate limit | "Too many questions right now. Try again in a minute." |
| Timeout or Gemini error | "Could not get an answer. Retry?" |
| No matching data | "No data for this period", with the period |
| Data still loading | "Data is loading, please wait" |

## Speed

Targets: status under 0.3 s, first words under 2 s, full answer under 4 s, data function under 0.5 s.

The live `/getData` takes about 25 s even when awake, and the first request took 23.5 s, probably because the server was asleep. The same query takes 2.7 s from the office PC. Stage 2 measures each part of the live time, then caches the prepared response. No target can be met while the server is asleep, so an always-on Render plan is needed.

## Later stages

- **Voice:** browser speech in English, Hindi and Gujarati, behind a small interface. Works in Chrome. The Android app stays text-only because it has no microphone permission and its web view does not support browser speech recognition.
- **Charts:** drawn from function results with the existing chart library.

## Testing

- Automated tests for `kpi.js`, each data function, quick answers, limits, and Gemini handling with a fake Gemini.
- Before moving formulas, record current KPI results from real data; after moving, results must be identical.
- 20 real questions in English, Hindi and Gujarati, including a follow-up, a no-data question and a restricted-data request. Every number is compared with the dashboard. This needs the API key.
- Report average and slowest time for first words and full answer.
- Check the built frontend and browser traffic for the API key.

## Needed from the owner

1. A paid `GEMINI_API_KEY` in `backend/.env` and in Render.
2. For Stage 2, a Render plan that does not sleep.
