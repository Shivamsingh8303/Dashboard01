# BSM Assistant: script answers

1,069 ready answers (English and Hinglish) with live scoring numbers. Plain JavaScript (CommonJS), Node 18+, no packages to install.

```
src/index.js            understands the question and fills in the numbers
src/answers/*.js        the answers, one per line (edit these freely)
test/test.js            npm test
CLAUDE_INSTRUCTIONS.md  give this to Claude in VS Code
```

## Use

```js
const { createAssistant } = require('./bsm-assistant');
const bot = createAssistant({ getScoringRows, getTaskRows, getFeedbackRows, config: { USERS: {} } });

const quick = await bot.reply(message, { name, email });
if (quick) return res.json(quick);   // { text, table, suggestions, intent, lang, source }
// quick is null: continue to the existing AI call
```

Call `createAssistant` once when the server starts, not on every message.

## Data the functions must return

| Function | Fields in each row |
|---|---|
| `getScoringRows` (required) | `name, dept, date, planned, done, late, ontime, active` |
| `getTaskRows` (optional) | `id` (R-125), `raised, dept, priority, system, description, doer, plan, completed, status, deleted` |
| `getFeedbackRows` (optional) | `date, master, status` |

`date` can be a Date, `yyyy-mm-dd` or `dd/mm/yyyy`. `active` is `"Active"` or `true`. If an optional function is missing, those questions return null and go to the AI.

Scoring sheet columns ("Scoring Master sheet", tab `DATA`): B name, C dept, E date, G planned, H done, I late, J on time, P active.
Requests ("System Correction & Devlopment System", tab `Tasks`, data from row 3): A id, B raised, D dept, F priority, G system, H description, M doer, N plan, O completed, P status, R deleted.
Feedback ("CRM Feedback FMS", tab `FeedbackCall FMS`, data from row 7): A date, B master, J status.

Score = -(not done % + half of late %). Colour limits and other settings are in `BSM_CFG` in `src/index.js`.
