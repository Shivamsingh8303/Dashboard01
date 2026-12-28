import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import express from "express";
import { GoogleGenAI } from "@google/genai";
import { GUIDE, guideTopic } from "../assistant/knowledge.js";
import { createSystemsStore, findSystem, parseSystems, querySystems, runSystemFunction } from "../assistant/systems.js";
import { systemsAnswer } from "../assistant/systemsQuick.js";
import registerAssistantRoutes, { withSyncAge } from "../assistant/route.js";
import { calcScore, normalizeRow } from "../kpi.js";

console.log = () => {}; console.error = () => {};
const col = (l) => [...l].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
const line = (o) => { const r = []; for (const [k, v] of Object.entries(o)) r[col(k)] = v; return Array.from(r, (v) => v ?? ""); };
const header = line({ B: " Current Status", C: "Ranking", D: "System Name", E: "Department", F: "System File Name", I: "Format\nFMS / Checklist", J: "Data Entry / Data source", L: "PC", M: "Doer", N: "PS = HOD", O: "Owner = MDO",
  AV: "System Scoring Status", AY: "Total Activities", AZ: "Activities done", BA: "Activities Not Done", BB: "Activities done -On time", BC: "Work done - Not on time" });
const sys = (B, D, E, F, I, L, C, AY, AZ, BA, BB, BC, x = {}) => line({ B, C, D, E, F, I, L, AY, AZ, BA, BB, BC, AV: "Done", ...x });
const sheet = [[], [], [], line({ AU: "01/12/2026", AV: "27/12/2026" }), [], header,
  sys("Roll out", "Part Payment", "Marketing + Sales", "04 FMS-Part Payment", "FMS", "Roshani", "-43.70", "127.00", "84.00", "43.00", "59.00", "25.00", { M: "19 = MANISH_79,KALPESH MASTER_193" }),
  sys("Roll out", "Collect IQ- payment Collection System", "Marketing + Sales", "BSM-Payment Collection Scoring", "FMS", "Jyoti", "-37.80", "1508", "1,183", "325", "687", "496"),
  sys("Closed", "Payment Collection", "Marketing + Sales", "03 FMS-Payment Collection V1.0", "FMS", "", "0.00", "0", "0", "0", "0", "0"),
  sys("Roll out", "QC ", "QC", "QC - Ultimate Checklist v6.1", "Checklist", "Khushi", "-9.87", "1114", "1097", "17", "911", "186"),
  sys("Roll out", "RF", "QC", "FMS RF", "FMS", "Roshani", "-29.29", "99", "99", "0", "41", "58"),
  sys("HOLD", "FMS Diesel", "Maintenance + Costing", "FMS Diesel https://x.test/a", "FMS", "Shital", "#N/A", "#N/A", "#N/A", "#N/A", "0", "#N/A"),
  sys("Roll out", "System Creation", "MDO", "System Creation FMS", "Other", "Jyoti", "", "", "", "", "", "", { AV: "No need" }),
];
const data = { ...parseSystems(sheet), readAt: "2026-12-28T06:00:00.000Z" };
const get = async () => data;
const ask = (q) => systemsAnswer(q, get);

test("the sheet is read as it is: commas, #N/A and nothing planned", () => {
  assert.equal(data.period, "01/12/2026 to 27/12/2026");
  assert.equal(data.systems[1].planned, 1508); assert.equal(data.systems[1].done, 1183);
  assert.equal(data.systems[2].score, null); assert.equal(data.systems[5].score, null); assert.equal(data.systems[5].file, "FMS Diesel");
});
test("a moved column gives an error, never a wrong number", () => {
  const moved = structuredClone(sheet); moved[5].splice(3, 0, "New column");
  assert.throws(() => parseSystems(moved), /no longer/);
});
test("Google failing keeps the last good copy", async () => {
  let n = 0;
  assert.equal((await createSystemsStore(async () => { n++; return sheet; })()).systems.length, 7); assert.equal(n, 1);
  await assert.rejects(createSystemsStore(async () => { throw new Error("403"); })());
});
test("system names: exact, short, several, closed", () => {
  const find = (q) => findSystem(q, data.systems);
  assert.equal(find("part payment fms").hit.name, "Part Payment");
  assert.equal(find("rf").hit.name, "RF");
  assert.equal(find("payment collection").choices.length, 2);
  assert.deepEqual(find("zebra"), {});
});
test("answers about systems", async () => {
  assert.match((await ask("Part Payment FMS ka score")).text, /-43\.70.*\n- Planned 127, done 84, pending 43\n- On time 59, late 25/);
  assert.match((await ask("sabse kharab system")).text, /1\. Part Payment: -43\.70/);
  assert.match((await ask("FMS pending")).text, /1\. Collect IQ- payment Collection System: 325/);
  assert.match((await ask("Most pending FMS")).text, /1\. Collect IQ/);
  assert.match((await ask("sabse zyada pending FMS")).text, /1\. Collect IQ/);
  assert.match((await ask("kitne system roll out hain")).text, /^5 /);
  assert.match((await ask("system status")).text, /7 systems.*\n- Roll out: 5\n- HOLD: 1\n- Closed: 1/);
  assert.equal((await ask("QC department ke systems")).table.rows.length, 2);
  assert.equal((await ask("Roshani ke systems")).table.rows.length, 2);
  assert.equal((await ask("kalpesh master ke fms")).table.rows.length, 1);
  assert.match((await ask("QC checklist score")).text, /-9\.87/);
  assert.match((await ask("diesel fms status")).text, /HOLD\. No score/);
  assert.match((await ask("Part Payment FMS last month score")).text, /only for 01\/12\/2026 to 27\/12\/2026/);
});
test("questions about people and unclear questions are left to the other answers", async () => {
  for (const q of ["Roshani ka score last month", "QC score", "today's summary", "total pending", "top 5 employees", "hi", "zebra fms ka score", "why is part payment fms low", "payment kab milega"]) assert.equal(await ask(q), null, q);
});
test("how things work", () => {
  const topics = { "scoring kaise hoti hai": "scoring_formula", "how is score calculated": "scoring_formula", "Score formula": "scoring_formula", "master scoring sheet me data kaise aata hai": "master_sheet",
    "FMS kaise kaam karta hai": "fms_structure", "FMS structure": "fms_structure", "How does data reach the master sheet": "master_sheet", "how is a system scored": "system_scoring", "fms ki scoring kaise hoti hai": "system_scoring", "naya system kaise banta hai": "system_steps", "feeder sheet kya hai": "employee_sheet" };
  for (const [q, t] of Object.entries(topics)) assert.equal(guideTopic(q), t, q);
  for (const q of ["Roshani ka score kaise hai", "kaun se FMS chal rahe hain", "QC score kaise improve kare", "score", "fms pending"]) assert.ok(guideTopic(q) === null || q === "score", q);
  for (const g of Object.values(GUIDE)) assert.ok(g.en && g.hing && g.about);
});
test("the example in the score guide is right", () => assert.equal(calcScore(100, 70, 20), -20));
test("functions for the AI", async () => {
  const run = (n, a) => runSystemFunction(get, n, a);
  const r = await run("getSystems", { sort: "most_pending", limit: 1 });
  assert.equal(r.rows[0].pending, 325); assert.equal(r.matching, 5); assert.equal(r.meta.period, data.period);
  assert.equal((await run("getSystemDetail", { name: "payment collection" })).needChoice, "system");
  assert.ok((await run("getSystemDetail", { name: "zebra" })).notFound); assert.ok((await run("getSystems", { status: "x" })).error);
  assert.match((await run("getGuide", { topic: "master_sheet" })).guide, /DATA/); assert.ok((await run("getGuide", { topic: "constructor" })).error);
  assert.ok((await runSystemFunction(async () => { throw new Error("403"); }, "getSystems", {})).error);
  assert.equal(querySystems(data, { person: "manish", status: "all" }).list[0].role, "Doer");
});
test("an old sync is mentioned, live sheet data is not marked", () => {
  const now = Date.parse("2026-12-28T06:00:00Z"), src = [{ source: "KPI cards" }, { source: "S", readAt: "x" }];
  const r = withSyncAge(src, "2026-12-26T11:00:00Z", now);
  assert.match(r[0].note, /43 hours ago/); assert.equal(r[1].note, undefined);
  assert.equal(withSyncAge(src, "2026-12-28T04:00:00Z", now), src);
});

/* ---------- through the real route ---------- */
const rows = [normalizeRow({ date: "26/12/2026", name: "Roshani", dept: "MDO", planned: 10, actual: 8, onTime: 8, late: 0, pending: 2, score: -20, active: "Active", monthYear: "12/2026", year: "2026" }, 0)];
const listen = (h) => new Promise((r) => { const s = http.createServer(h).listen(0, "127.0.0.1", () => r(s)); });
async function chat(t, question, { getSystems = get, ai, off } = {}) {
  const app = express(); app.use(express.json());
  registerAssistantRoutes(app, { get: () => ({ rows, version: "v", asOf: new Date().toISOString() }) }, { getSystems, ai });
  const srv = await listen(app); t.after(() => { srv.closeAllConnections(); srv.close(); });
  const r = await fetch(`http://127.0.0.1:${srv.address().port}/assistant/chat`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question, off }) });
  const ev = (await r.text()).trim().split("\n").map((x) => JSON.parse(x));
  return { last: ev.at(-1), said: ev.filter((e) => e.t === "text").map((e) => e.v).join("") };
}
test("route: live systems, sheet failure, and people still work when the sheet fails", async (t) => {
  const r = await chat(t, "Part Payment FMS ka score");
  assert.match(r.said, /-43\.70/); assert.equal(r.last.asOf, data.readAt); assert.equal(r.last.kind, "data");
  const down = async () => { throw new Error("403"); };
  assert.equal((await chat(t, "sabse kharab system", { getSystems: down })).last.code, "systems");
  assert.match((await chat(t, "total pending", { getSystems: down })).said, /2/);
  assert.match((await chat(t, "scoring kaise hoti hai", { getSystems: down })).said, /planned/);
});
test("route: the default button works without an AI key", async (t) => assert.doesNotMatch((await chat(t, "Today's summary")).said, /no match/i));
test("route: the AI can call a system function", async (t) => {
  const seen = [], sse = (l) => l.map((e) => `event: ${e.event_type}\ndata: ${JSON.stringify(e)}\n\n`).join("");
  const end = { event_type: "interaction.completed", interaction: { id: "i", status: "completed" } };
  const gem = await listen((req, res) => { let d = ""; req.on("data", (c) => (d += c)).on("end", () => {
    seen.push(JSON.parse(d)); res.writeHead(200, { "content-type": "text/event-stream" });
    res.end(sse(seen.length === 1
      ? [{ event_type: "step.start", index: 0, step: { type: "function_call", id: "c", name: "getSystemDetail", arguments: {} } }, { event_type: "step.delta", index: 0, delta: { type: "arguments_delta", arguments: '{"name":"Part Payment"}' } }, end]
      : [{ event_type: "step.start", index: 0, step: { type: "model_output", content: [] } }, { event_type: "step.delta", index: 0, delta: { type: "text", text: "-43.7" } }, end]));
  }); });
  t.after(() => { gem.closeAllConnections(); gem.close(); });
  const ai = new GoogleGenAI({ apiKey: "test-key", httpOptions: { baseUrl: `http://127.0.0.1:${gem.address().port}` } });
  const r = await chat(t, "why is part payment fms score so low", { ai });
  assert.equal(r.said, "-43.7"); assert.equal(r.last.kind, "data"); assert.equal(r.last.asOf, data.readAt);
  assert.equal(JSON.parse(seen[1].input.at(-1).result).pending, 43);
  assert.ok(seen[0].tools.some((x) => x.name === "getGuide"));
});
test("route: a connector that is off is not used, everything else still works", async (t) => {
  const code = async (q, off) => (await chat(t, q, { off })).last.code;
  for (const q of ["total pending", "Performance report", "Roshani ka score", "Top 5 employees", "MDO ka score kitna hai"]) assert.equal(await code(q, ["scoring"]), "connector_off", q);
  assert.equal(await code("Part Payment FMS ka score", ["systems"]), "connector_off");
  assert.equal(await code("flurb zork blat quux", ["ai"]), "connector_off");
  assert.match((await chat(t, "who made you", { off: ["scoring", "systems", "ai"] })).said, /Shivam Sengar/);
  assert.match((await chat(t, "scoring kaise hoti hai", { off: ["scoring", "systems", "ai"] })).said, /planned/);
  assert.match((await chat(t, "total pending", { off: ["systems", "ai", "constructor", 5] })).said, /2/);
});
test("route: connector status is real", async (t) => {
  const app = express(); registerAssistantRoutes(app, { get: () => ({ rows, version: "v", asOf: "x" }) }, { getSystems: async () => { throw new Error("403"); }, ai: {} });
  const srv = await listen(app); t.after(() => { srv.closeAllConnections(); srv.close(); });
  const { connectors: c } = await (await fetch(`http://127.0.0.1:${srv.address().port}/assistant/connectors`)).json();
  assert.deepEqual([c.scoring.connected, c.scoring.count, c.systems.connected, c.ai.connected], [true, 1, false, true]);
});
