import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import express from "express";
import compression from "compression";
import { GoogleGenAI } from "@google/genai";
import { normalizeRow } from "../kpi.js";
import { cleanFilters, createFunctions, matchName, periodRange } from "../assistant/functions.js";
import { parseQuick, quickAnswer } from "../assistant/quick.js";
import registerAssistantRoutes, { createLimiter } from "../assistant/route.js";
import { pickModel } from "../assistant/gemini.js";
import { config } from "../assistant/config.js";

console.log = () => {};
const now = new Date(2026, 11, 26);
const row = (date, name, dept, planned, onTime, late, pending) =>
  ({ date, name, dept, planned, actual: onTime + late, onTime, late, pending, score: -10, active: "Active", monthYear: date.slice(3), year: date.slice(6) });
const rows = [
  row("26/12/2026", "Amit Shah", "MIS", 10, 8, 0, 2), row("26/12/2026", "Amit Patel", "QC", 10, 2, 2, 6),
  row("26/12/2026", "Idle Person", "HR", 0, 0, 0, 0), row("10/11/2026", "Amit Shah", "MIS", 10, 10, 0, 0),
  row("05/01/2027", "Amit Shah", "MIS", 5, 0, 0, 5),
].map(normalizeRow);
const store = { rows, version: "v1", asOf: "2026-12-26T09:00:00.000Z" };
const run = (f = {}) => createFunctions(store, cleanFilters(f), now);

test("periods", () => {
  const d = (r) => r.map((x) => x.toDateString());
  assert.deepEqual(d(periodRange("this_week", "", "", now)), ["Mon Dec 21 2026", "Sun Dec 27 2026"]);
  assert.deepEqual(d(periodRange("last_month", "", "", now)), ["Sun Nov 01 2026", "Mon Nov 30 2026"]);
  assert.throws(() => periodRange("custom", "31/02/2026", ""));
});
test("names: exact, several, typo", () => {
  const n = ["Amit Shah", "Amit Patel"];
  assert.equal(matchName("amit shah", n).hit, "Amit Shah");
  assert.equal(matchName("amit", n).choices.length, 2);
  assert.deepEqual(matchName("amit patl", n).suggestions, ["Amit Patel"]);
});
test("functions calculate and use the screen filter", () => {
  assert.equal(run()("getEmployeeScore", { employee: "Amit Patel", period: "today" }).score, -70);
  const r = run({ start: "26/12/2026", end: "26/12/2026" })("getKpiSummary", {});
  assert.equal(r.planned, "20"); assert.equal(r.meta.period, "26/12/2026");
  assert.equal(run()("getKpiSummary", {}).planned, "30"); // not the 5 planned for 05/01/2027
  assert.equal(run()("comparePeriods", { periodA: "last_month", periodB: "today", department: "MIS" }).changeFromAToB.score.points, -20);
});
test("ranking, no data, bad input", () => {
  const r = run()("getTopBottom", { by: "employee", order: "lowest", period: "today" });
  assert.equal(r.rows[0].name, "Amit Patel"); assert.match(r.leftOut, /^1 /);
  assert.equal(run()("getKpiSummary", { period: "yesterday" }).noData, true);
  assert.ok(run()("getKpiSummary", { period: "nonsense" }).error);
  assert.ok(run()("getEmployeeScore", { employee: "Zzzzzz" }).notFound);
  assert.ok(run()("constructor", {}).error);
});
test("a mistyped date is not counted", () => {
  const bad = { ...store, rows: [...rows, normalizeRow({ ...rows[0], date: "45747" })] };
  assert.equal(createFunctions(bad, cleanFilters({}), now)("getKpiSummary", {}).planned, "30");
});
test("quick questions are strict", () => {
  assert.equal(parseQuick("Today's summary").args.period, "today");
  assert.equal(parseQuick("sabse kam score wala department").fn, "getTopBottom");
  assert.equal(parseQuick("sabse kam score department").fn, "getTopBottom");
  assert.equal(parseQuick("આજે કેટલા કામ બાકી છે?").fn, "getPendingItems");
  assert.equal(parseQuick("आज कितना काम बाकी है?").fn, "getPendingItems");
  for (const q of ["pending of MIS", "why is pending high", "best fabric dye", "pending last month"]) assert.equal(parseQuick(q), null, q);
  assert.match(quickAnswer("Total pending", run()).text, /: 8\./);
});
test("model choice and limiter", () => {
  assert.equal(pickModel("QC ka score kyun kam hai"), config.models.deep);
  assert.equal(pickModel("MIS score"), config.models.fast);
  const ok = createLimiter(2, 1000);
  assert.deepEqual([ok("a", 0), ok("a", 1), ok("a", 2), ok("b", 2), ok("a", 1500)], [true, true, false, true, true]);
});

/* ---------- route, using the real SDK against a pretend Gemini server ---------- */
const sse = (events) => events.map((e) => `event: ${e.event_type}\ndata: ${JSON.stringify(e)}\n\n`).join("");
const answer = (t) => [
  { event_type: "step.start", index: 0, step: { type: "model_output", content: [] } },
  ...t.map((x) => ({ event_type: "step.delta", index: 0, delta: { type: "text", text: x } })),
  { event_type: "step.stop", index: 0 }, { event_type: "interaction.completed", interaction: { id: "i", status: "completed" } },
];
const callFn = [
  { event_type: "step.start", index: 0, step: { type: "thought" } },
  { event_type: "step.delta", index: 0, delta: { type: "thought_signature", signature: "SIG" } },
  { event_type: "step.start", index: 1, step: { type: "function_call", id: "c1", name: "getEmployeeScore", arguments: {} } },
  { event_type: "step.delta", index: 1, delta: { type: "arguments_delta", arguments: '{"employee":"Amit ' } },
  { event_type: "step.delta", index: 1, delta: { type: "arguments_delta", arguments: 'Patel","period":"all"}' } },
  { event_type: "step.stop", index: 1 }, { event_type: "interaction.completed", interaction: { id: "i", status: "requires_action" } },
];
async function chat(t, replies, body, st = store) {
  const seen = [];
  const listen = (h) => new Promise((r) => { const s = http.createServer(h).listen(0, "127.0.0.1", () => r(s)); });
  const gem = await listen((req, res) => {
    let d = ""; req.on("data", (c) => (d += c)).on("end", () => {
      seen.push(JSON.parse(d)); const r = replies[Math.min(seen.length, replies.length) - 1];
      if (typeof r === "number") { res.writeHead(r, { "content-type": "application/json" }); return res.end(JSON.stringify({ error: { code: r, message: "x" } })); }
      res.writeHead(200, { "content-type": "text/event-stream" }); res.end(sse(r));
    });
  });
  const ai = new GoogleGenAI({ apiKey: "test-key", httpOptions: { baseUrl: `http://127.0.0.1:${gem.address().port}` } });
  const app = express(); app.use(compression()); app.use(express.json());
  registerAssistantRoutes(app, { get: () => st }, { ai });
  const srv = await listen(app);
  t.after(() => { gem.closeAllConnections(); gem.close(); srv.closeAllConnections(); srv.close(); });
  const r = await fetch(`http://127.0.0.1:${srv.address().port}/assistant/chat`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const events = (await r.text()).trim().split("\n").map((x) => JSON.parse(x));
  return { events, seen, last: events.at(-1), said: events.filter((e) => e.t === "text").map((e) => e.v).join("") };
}
test("ready-made answers come before the AI, with a table", async (t) => {
  const r = await chat(t, [500], { question: "Amit Shah score november 2026" });
  assert.equal(r.seen.length, 0); assert.equal(r.last.kind, "data");
  assert.equal(r.last.report.total.score, 0); assert.match(r.said, /^Amit Shah \(MIS\): total score 0\.00/);
  assert.equal((await chat(t, [500], { question: "hi", name: "Asha <b>" })).last.kind, "script");
});
test("no period or an active filter: the answer follows the screen", async (t) => {
  assert.equal((await chat(t, [500], { question: "total pending" })).last.sources[0].period, "All dates");
  const f = await chat(t, [500], { question: "top 5 employees", filters: { dept: ["MIS"] } });
  assert.match(f.last.sources[0].filters, /MIS/);
});
test("why questions and unknown names go to the AI", async (t) => {
  for (const question of ["what is block printing on silk", "how does digital printing work"]) assert.equal((await chat(t, [answer(["ok"])], { question })).said, "ok", question);
});
test("data freshness shows the sheet sync time", async (t) => assert.match((await chat(t, [500], { question: "last updated" })).said, /26 Dec 2026, 02:30 PM/));
test("function call round trip", async (t) => {
  const r = await chat(t, [callFn, answer(["Score ", "-70"])], { question: "please think deeply about Amit Patel and his future", history: [{ role: "user", text: "hi" }, { role: "assistant", text: "hello" }] });
  assert.equal(r.said, "Score -70"); assert.equal(r.last.kind, "data"); assert.equal(r.events[0].t, "status");
  assert.equal(r.seen.length, 2); assert.equal(r.seen[0].store, false);
  const [thought, call, result] = r.seen[1].input.slice(-3);
  assert.equal(thought.signature, "SIG"); assert.deepEqual(call.arguments, { employee: "Amit Patel", period: "all" });
  assert.equal(result.call_id, "c1"); assert.equal(JSON.parse(result.result).score, -70);
});
test("general answer is marked", async (t) => assert.equal((await chat(t, [answer(["Hi"])], { question: "what is the capital of France" })).last.kind, "general"));
test("quick answer makes no AI call", async (t) => { const r = await chat(t, [500], { question: "total pending" }); assert.equal(r.seen.length, 0); assert.equal(r.last.kind, "data"); });
test("one retry on a temporary error", async (t) => { const r = await chat(t, [503, answer(["ok"])], { question: "what is the capital of France" }); assert.equal(r.said, "ok"); assert.equal(r.seen.length, 2); });
test("rate limit is not retried", async (t) => { const r = await chat(t, [429], { question: "what is the capital of France" }); assert.equal(r.last.code, "rate_limit"); assert.equal(r.seen.length, 1); });
test("bad input and data still loading", async (t) => {
  assert.equal((await chat(t, [500], { question: "x".repeat(501) })).last.code, "bad_input");
  assert.equal((await chat(t, [500], { question: "total pending" }, null)).last.code, "loading");
});
