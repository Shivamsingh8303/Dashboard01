# Task for Claude in VS Code

Add the `bsm-assistant` folder to this existing project. Do not rewrite or restyle the project.

1. Read `bsm-assistant/README.md`. Then find in this project: the backend function or route that receives a chat message, the place where it calls the AI, and the code that already reads scoring data.
2. Tell me which files you will change before you edit them.
3. If this project uses ES modules, import with `import bsm from './bsm-assistant/src/index.js'` and keep `bsm-assistant/package.json`, so the folder stays CommonJS.
4. Write `getScoringRows` using the project's EXISTING data connection (database or Google Sheets). Map its columns to the field names in the README. Do not add a second connection.
5. Add `getTaskRows` and `getFeedbackRows` only if the project already has that data. Otherwise leave them out.
6. Call `createAssistant` once at server start.
7. In the chat handler, after the login check and before the AI call, use `const quick = await bot.reply(message, { name, email })`. If `quick` is not null, return it in the same response format the frontend already expects, and save it to chat history like other replies. If it is null, continue to the AI as today.
8. Keep all secrets on the server. Keep the current login and permission checks.
9. Run `npm test` inside `bsm-assistant`, then try: "hi", "QC score last month", "Kumkum last 7 days", "top 10 this month", "aaj ka summary", and one question it should not know, which must reach the AI.
10. Compare one person's score with the dashboard and tell me if it differs.
