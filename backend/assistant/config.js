// Settings for the AI assistant. The key itself is only read from GEMINI_API_KEY.
export const config = {
  models: {
    fast: { name: process.env.GEMINI_MODEL_FAST || "gemini-3.5-flash-lite", thinking: "minimal" },
    deep: { name: process.env.GEMINI_MODEL_DEEP || "gemini-3.8-flash", thinking: "low" }, // "why" / multi-step questions
  },
  timeoutMs: 25_000,         // per Gemini call
  maxOutputTokens: 3000,
  maxCalls: { fast: 4, deep: 5 }, // Gemini calls for one question, the last one writes the answer
  maxQuestionChars: 500,
  maxHistory: 12,            // messages sent back to Gemini
  maxRows: 20,               // rows in any function result
  perVisitorPerMinute: 10,
  reportsPerMinute: 120,     // filter changes inside a report, per office IP
  perIpPerMinute: 60,        // one office shares one IP
  aiQuestionsPerDay: Number(process.env.ASSISTANT_DAILY_LIMIT || 500), // all visitors together
  syncCheckMs: 60_000,       // how often to look for a newer sheet sync
  maxAgeMs: 60 * 60_000,     // reload at least hourly, in case rows were edited directly in MongoDB
  systemsCacheMs: 5 * 60_000, // how long the System Details sheet is reused before reading it again
  misCacheMs: 60_000,        // a checklist sheet: short, because its tasks are marked Done all day
  misRetryMs: 10 * 60_000,   // a checklist that is not shared yet: when to try again
  staleSyncHours: 6,         // older than this: say so in the answer (the server syncs every 3 hours)
};
