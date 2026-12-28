import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import express from "express";
import registerAssistantRoutes from "../assistant/route.js";
import { CHECKLISTS, buildMisReport, cleanMisSelection, createMisStore, misAnswer, parseMis, parseMisQuestion, reasonKind, runMisFunction, tone } from "../assistant/misChecklist.js";
import { toHinglish } from "../assistant/hindi.js";
import { todayIST } from "../assistant/functions.js";
import { normalizeRow } from "../kpi.js";

console.log = () => {}; console.error = () => {};
const PC = ["Name", "Emaile ", "Department", "Task ID", "Freq", "Task", "Planned"];
const MASTER = ["", "Email", "Dept", "Task ID", "Freq", "Task", "Plan", "Actual", "Status", "Remark"];
const mail = "someone@example.com", now = new Date(2026, 11, 28);
const m = (name, id, task, plan, actual = "", remark = mail) => [name, mail, "MIS", id, "D", task, plan, actual, actual && "Done", remark];
const p = (name, id, task, plan) => [name, mail, "MIS", id, "D", task, plan];
const sheet = [
  [PC, p("ANKIT", "1", "Entry", "26/12/2026"), p("Ankit ", "2", "Entry", "27/12/2026"), p("Sahil", "3", "Report", "28/12/2026"), p("Sahil", "4", "Report", "29/12/2026"), p("Sahil", "5", "Report", "")],
  [MASTER,
    m("ANKIT", "1", "Entry", "26/12/2026", "", "private family matter, call 9876543210"), m("Ankit ", "2", "Entry", "27/12/2026", "", "On Leave"), m("ANKIT", "6", "Entry", "24/12/2026", "26/12/2026"), m("ANKIT", "7", "Mail", "24/12/2026", "24/12/2026"),
    m("Sahil", "3", "Report", "28/12/2026"), m("Sahil", "4", "Report", "29/12/2026"), m("Sahil", "8", "Report", "20/11/2026", "19/11/2026"),
    m("Vikas1", "9", "Audit", "10/03/2025", "10/03/2025"), m("Vikas2", "10", "Audit", "11/03/2025", ""), m("Doer", "Task ID", "Task", "Plan", "Actual")],
];
const data = { ...parseMis(sheet), readAt: "2026-12-28T06:00:00.000Z" }, get = async () => data;

test("pending: overdue and due today apart, later and blank dates left out", () => {
  const r = buildMisReport(data, { view: "pending" }, now);
  assert.deepEqual([r.total.pending, r.total.overdue, r.total.dueToday], [3, 2, 1]);
  assert.deepEqual(r.table.rows, [["ANKIT", "2", "2", "0", "26/12/2026"], ["Sahil", "1", "0", "1", "28/12/2026"]]);
  assert.match(r.issues.join(), /1 rows in the For PC tab/);
  assert.deepEqual(r.dashboard.oldest.rows[0], ["26/12/2026", "2", "ANKIT", "Entry"]);
  assert.ok(!data.doers.includes("Doer"));
});
test("score uses planned and done as the sheet does, and never divides by zero", () => {
  const r = buildMisReport(data, { view: "score", year: 2026, month: 12 }, now);
  assert.deepEqual([r.total.planned, r.total.done, r.total.onTime, r.total.late], [5, 2, 1, 1]);
  assert.equal(r.total.notDonePct.toFixed(2), "-60.00"); assert.equal(r.total.notOnTimePct.toFixed(2), "-50.00");
  assert.match(r.issues.join(), /1 tasks are due today/);
  const none = buildMisReport(data, { view: "score", doer: "Sahil", year: 2026, month: 12 }, now, "hing");
  assert.match(none.text, /koi task pura nahi hua/);
  assert.match(buildMisReport(data, { view: "score", year: 2024 }, now, "hing").text, /is period mein koi task nahi/);
  assert.deepEqual([0, -10, -10.01, null].map(tone), ["green", "yellow", "red", "none"]);
});
test("month wise and year wise tables", () => {
  const r = buildMisReport(data, { view: "score", by: "month", year: 2026 }, now);
  assert.deepEqual(r.table.rows.map((x) => `${x[0]} ${x[1]}`), ["Dec 2026 Sahil", "Dec 2026 ANKIT", "Nov 2026 Sahil"]);
  assert.deepEqual(buildMisReport(data, { view: "score", by: "year" }, now).table.rows.map((x) => x[0]), ["2026", "2026", "2025", "2025"]);
  assert.equal(r.dashboard.trends[0].points.length, 2);
});
test("no email, phone number or private remark leaves the server", () => {
  for (const view of ["pending", "score"]) for (const lang of ["en", "hing"]) for (const by of ["doer", "month", "task"]) assert.doesNotMatch(JSON.stringify(buildMisReport(data, { view, by }, now, lang)), /@|family|9876/);
  assert.deepEqual([mail, "On Leave", "mill leave", "Diwali Holiday", "BREAKDOWN STOP HAI", "private family matter", ""].map(reasonKind), ["", "leave", "holiday", "holiday", "breakdown", "other", ""]);
  assert.match(buildMisReport(data, { view: "pending" }, now).bad[0], /leave \(1\), another reason, see Remark in the sheet \(1\)/);
});
test("questions about the MIS checklist, and only those", () => {
  const view = (q) => { const x = parseMisQuestion(q, now); return x && [x.view, x.by, x.year, x.month, x.name].join("|"); };
  for (const [q, want] of [
    ["MIS checklist pending", "pending||||"], ["MIS checklist me kiska kaam baaki hai", "pending||||"], ["MIS checklist me Ankit ka pending", "pending||||ankit"],
    ["MIS checklist score", "score||2026|12|"], ["MIS checklist ka month wise score", "score|month|2026||"], ["MIS checklist year wise score", "score|year|||"],
    ["MIS checklist me November 2025 ka score", "score||2025|11|"], ["last month MIS checklist score", "score||2026|11|"], ["MIS checklist me kaunse task pending hain", "pending|task|||"],
    ["MIS ultimate checklist me Sahil ka score kyu kharab hai", "score||2026|12|sahil"], ["MIS checklist me kitne task not done hain", "score||2026|12|"],
  ]) assert.equal(view(q), want, q);
  for (const q of ["total pending", "MIS score", "MIS department ka pending", "MIS checklist kya hai"]) assert.equal(view(q), null, q);
});
test("names: any spelling, a choice when two fit, unknown goes to the next layer", async () => {
  assert.equal((await misAnswer("mis checklist me ankit ka pending", get, now)).sel.doer, "ANKIT");
  const c = await misAnswer("mis checklist me vikas ka score", get, now); assert.match(c.text, /Vikas1 ya Vikas2/);
  assert.equal(await misAnswer("mis checklist ka pc kaun hai", get, now), null);
  assert.equal((await misAnswer(toHinglish("एमआईएस चेकलिस्ट में पेंडिंग कितना है", []), get, now)).total.pending, 3);
});
test("every checklist by its own name; one that is not shared goes to the next layer", async () => {
  const key = (q) => { const x = parseMisQuestion(q, now); return x && `${x.key}|${x.name}`; };
  for (const [q, want] of [["HR checklist pending", "hr|"], ["HR checklist me Ayush ka pending", "hr|ayush"], ["house keeping check list ka score", "housekeeping|"], ["Accounts checklist score", "account|"], ["QC department ki checklist me pending", "qc|"], ["5s audit checklist score", "5s|"], ["checklist me MDO ka pending", "mdo|"], ["checklist pending", null], ["HR score", null], ["HR checklist ka pc kaun hai", "hr|pc"]]) assert.equal(key(q), want === "hr|pc" ? null : want, q);
  const store = createMisStore(async (id) => { if (id !== CHECKLISTS.hr.id) throw Object.assign(new Error("no permission"), { code: 403 }); return sheet; });
  const r = await misAnswer("HR checklist pending", store, now); assert.match(r.text, /^HR checklist: 3 tasks/); assert.equal(r.sel.checklist, "hr");
  assert.equal(await misAnswer("QC checklist pending", store, now), null);
  assert.match((await runMisFunction(store, { checklist: "QC", view: "pending" }, now)).result.error, /not shared/);
  assert.equal(new Set(Object.values(CHECKLISTS).map((c) => c.id)).size, Object.keys(CHECKLISTS).length);
});
test("a moved column stops the answer; the last good copy survives a failed read", async () => {
  assert.throws(() => parseMis([sheet[0], [["", "Email", "Dept", "Task ID", "Freq", "Task", "Actual", "Plan"]]]), /column 7 is not/);
  await assert.rejects(createMisStore(async () => { throw new Error("403"); })());
  let n = 0; const store = createMisStore(async () => { n++; return sheet; });
  await Promise.all([store(), store()]); await store(); assert.equal(n, 1);
});
test("filters accept only what exists; the AI function reports unknown names", async () => {
  assert.deepEqual(cleanMisSelection({ view: "x", doer: "Nobody", month: 13, year: "2026", by: "toString" }, data), { view: "pending", by: "", doer: undefined, year: 2026, month: null });
  assert.equal((await runMisFunction(get, { view: "pending", doer: "Nobody" }, now)).result.notFound, "doer");
  assert.match((await runMisFunction(get, { view: "pending" }, now)).result.summary, /3 tasks pending/);
});

test("route: answer, dashboard filters, connector off, sheet down", async (t) => {
  const rows = [normalizeRow({ date: "26/12/2026", name: "Roshani", dept: "MDO", planned: 10, actual: 8, onTime: 8, late: 0, pending: 2, score: -20, active: "Active", monthYear: "12/2026", year: "2026" }, 0)];
  const serve = async (getMis) => {
    const app = express(); app.use(express.json());
    registerAssistantRoutes(app, { get: () => ({ rows, version: "v", asOf: new Date().toISOString() }) }, { getSystems: async () => { throw new Error("403"); }, getMis });
    const srv = await new Promise((r) => { const s = http.createServer(app).listen(0, "127.0.0.1", () => r(s)); });
    t.after(() => { srv.closeAllConnections(); srv.close(); });
    return async (path, body) => (await (await fetch(`http://127.0.0.1:${srv.address().port}/assistant/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })).text()).trim().split("\n").map((x) => JSON.parse(x));
  };
  const ask = await serve(get), done = (await ask("chat", { question: "MIS checklist pending" })).at(-1);
  assert.equal(done.report.type, "checklist"); assert.equal(done.asOf, data.readAt); assert.equal(done.sources[0].source, "MIS Ultimate Checklist");
  const [r] = await ask("report", { ...done.report.sel, doer: "ANKIT", lang: "en" });
  assert.equal(r.report.sel.doer, "ANKIT"); assert.equal(r.report.total.pending, buildMisReport(data, { doer: "ANKIT" }, todayIST()).total.pending);
  assert.equal((await ask("chat", { question: "MIS checklist pending", off: ["systems"] })).at(-1).code, "connector_off");
  const down = await serve(async () => { throw new Error("403"); });
  assert.equal((await down("chat", { question: "MIS checklist pending" })).at(-1).code, "systems");
  assert.equal((await down("report", { type: "checklist" }))[0].ok, false);
});
