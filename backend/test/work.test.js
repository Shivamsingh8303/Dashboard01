import { createAccess } from "../access/store.js";
import { fakeDb } from "./access.fake.js";
import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createWork } from "../work/service.js";
import { findLayout, mainColumns } from "../work/layout.js";
import registerWorkRoutes from "../work/route.js";
import { nowSerial } from "../correction/util.js";

const ID = "s".repeat(44), NOW = Date.UTC(2026, 11, 29, 6), TODAY = Math.floor(nowSerial(NOW)), me = { username: "asha" };
const f = (formula, v) => ({ f: formula, v }), d = (v) => ({ v, date: true }), pick = (list, v = "") => ({ v, list });

// A Google spreadsheet in memory: just the calls of work/service.js.
function fakeBook(tabs) {
  const s = { tabs, writes: 0, fail: 0, asked: [] };
  const colNo = (l) => [...l].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
  const cut = (a1) => { const m = /^'?(.+?)'?!\$?([A-Z]+)\$?(\d+):\$?([A-Z]+)\$?(\d*)$/.exec(a1), g = tabs[m[1]]; s.asked.push(m[1]); return { g, r1: +m[3], c1: colNo(m[2]), c2: colNo(m[4]), r2: +m[5] || g.length }; };
  const text = (x) => { const v = x?.v ?? x ?? ""; if (x?.date && typeof v === "number") { const t = new Date((Math.floor(v) - 25569) * 864e5).toISOString(); return `${t.slice(8, 10)}/${t.slice(5, 7)}/${t.slice(0, 4)}`; } return typeof v === "boolean" ? String(v).toUpperCase() : String(v); };
  const raw = (x) => x?.v ?? (typeof x === "object" ? "" : x) ?? "";
  const grid = (a1, fn) => { const { g, r1, r2, c1, c2 } = cut(a1), out = []; for (let r = r1; r <= Math.min(r2, g.length); r++) out.push(g[r - 1].slice(c1, c2 + 1).map(fn)); return out; };
  const full = (x) => { const v = raw(x), kind = typeof v === "number" ? "numberValue" : typeof v === "boolean" ? "boolValue" : "stringValue"; return { ...(v !== "" && { formattedValue: text(x), effectiveValue: { [kind]: v } }), ...(x?.f ? { userEnteredValue: { formulaValue: x.f } } : v !== "" && { userEnteredValue: { [kind]: v } }), ...(x?.date && { effectiveFormat: { numberFormat: { type: "DATE" } } }), ...(x?.list && { dataValidation: { strict: true, condition: { type: "ONE_OF_LIST", values: x.list.map((o) => ({ userEnteredValue: o })) } } }) }; };
  const guard = () => { if (s.fail) throw Object.assign(new Error("refused"), { code: s.fail }); };
  s.api = { spreadsheets: {
    async get({ ranges }) {
      guard();
      if (!ranges) return { data: { sheets: Object.entries(tabs).map(([title, g], i) => ({ properties: { title, sheetId: i, hidden: title === "Hidden", gridProperties: { rowCount: g.length, columnCount: Math.max(...g.map((r) => r.length)) } } })) } };
      return { data: { sheets: [{ data: ranges.map((a) => ({ startRow: cut(a).r1 - 1, rowData: [{ values: (grid(a, full)[0]) }] })) }] } };
    },
    values: { async get({ range }) { guard(); return { data: { values: grid(range, raw) } }; }, async batchGet({ ranges }) { guard(); return { data: { valueRanges: ranges.map((a) => ({ values: grid(a, text) })) } }; } },
    async batchUpdate({ requestBody }) {
      guard(); s.writes++;
      for (const { updateCells: u } of requestBody.requests) {
        const g = Object.values(tabs)[u.range.sheetId], old = g[u.range.startRowIndex][u.range.startColumnIndex], e = u.rows[0].values[0].userEnteredValue, v = Object.values(e)[0] ?? "";
        g[u.range.startRowIndex][u.range.startColumnIndex] = { ...(typeof old === "object" ? old : {}), v, ...(u.fields.includes("numberFormat") && { date: true }) };
      }
      s.after?.(tabs); return { data: {} };
    },
  } };
  return s;
}
const checklist = () => [
  ["", "Email", "Dept", "Task ID", "Freq", "Task", "Plan", "Actual", "Status", "Remark"],
  ["Asha", "", "MIS", 1, "D", "Report", d(TODAY), "", pick(["Done"]), ""],
  ["Ravi", "", "MIS", 2, "D", "Backup", d(TODAY - 3), "", pick(["Done"]), ""],
  ["Asha", "", "MIS", 3, "W", "Audit", d(TODAY + 4), "", pick(["Done"]), ""],
  ["Asha", "", "MIS", 4, "D", "Old", d(TODAY - 9), d(TODAY - 9), pick(["Done"], "Done"), ""],
  ["Ravi", "", "MIS", 5, "D", "Formula row", d(TODAY), f("=VLOOKUP(1)", ""), f("=X", ""), f("=Y", "")],
];
const fms = () => [
  [d(TODAY), "", "", "STEP 1", "", "", "", "STEP 2"],
  ["", "Order", "", "Check stock", "", "", "", "Send", "", "", ""],
  ["Who", "", "", "Ravi", "", "", "", "Asha", "", "", ""],
  ["How", "", "", "", "", "", "", "", "", "", ""],
  ["When", "Need", "", 2, "", "", "", "after check", "", "", ""],
  ["Timestamp", "Order No", "Party", "Planned", "Actual", "Status", "Remarks", "Planned", "Actual", "Status", "Remarks"],
  [d(TODAY - 2), "O-1", "Alpha", { ...f("=A7+2", TODAY - 1), date: true }, f('=IF(E7,E7,IF(F7<>"",$A$1,""))', ""), pick(["Done", "Hold"]), "", f("=IF(E7,E7+1,\"\")", ""), f("=x", ""), pick(["Done"]), ""],
  [d(TODAY - 2), "O-2", "Beta", f("=A8+2", "Rejected"), f("=y", ""), pick(["Done", "Hold"]), "", f("=z", ""), f("=x", ""), pick(["Done"]), ""],
];
function setup(tabs = { Master: checklist(), "Data Feeder": checklist(), password: checklist(), Hidden: checklist(), Notes: [["hello"]] }) {
  const book = fakeBook(tabs), logs = [];
  return { book, logs, w: createWork({ getApi: () => book.api, getSystems: async () => [{ name: "X", id: ID }], log: async (e) => { logs.push(e); }, account: "robot@x.test", now: () => NOW }) };
}
const says = (re, more = {}) => (e) => { assert.match(e.message, re); for (const k in more) assert.equal(e.fields?.[k], more[k]); return true; };

test("only tabs where work is done are shown; password tabs are never read", async () => {
  const { book, w } = setup(), tabs = await w.openSystem(me, ID);
  assert.deepEqual(tabs.map((t) => [t.title, t.kind, t.main.group]), [["Master", "checklist", 0]]);
  assert.ok(!book.asked.includes("password") && !book.asked.includes("Hidden"));
  await assert.rejects(w.listRows(me, ID, "password"), says(/not found/));
  await assert.rejects(w.openSystem(me, "z".repeat(44)), says(/not in the System Details/));
  assert.equal(findLayout([["Date", "Name", "Amount"]]), null);
});

test("lists what is due, open or everything, by person and by text", async () => {
  const { w } = setup(), ids = async (x) => (await w.listRows(me, ID, "Master", x)).rows.map((r) => r.cells[3].v);
  assert.deepEqual(await ids({ view: "due" }), ["1", "5", "2"]); assert.deepEqual(await ids({ view: "open" }), ["1", "5", "2", "3"]); // today, older, to come
  assert.deepEqual(await ids({ view: "all", name: "Asha" }), ["1", "4", "3"]); assert.deepEqual(await ids({ view: "all", q: "backup" }), ["2"]);
  const r = await w.listRows(me, ID, "Master", { view: "due" });
  assert.deepEqual(r.counts, { due: 3, open: 4, all: 5 }); assert.deepEqual(r.names, ["Asha", "Ravi"]); assert.deepEqual(r.rows[2].late, [0]); assert.deepEqual(r.rows[1].late, []);
});

test("the short list: main columns, totals and days", async () => {
  const { w } = setup(), [tab] = await w.openSystem(me, ID), r = await w.listRows(me, ID, "Master", { view: "all", step: 0 });
  assert.deepEqual(tab.main, { group: 0, qty: -1, item: 5, under: 2, date: -1, id: 3, more: [4] });
  assert.deepEqual(r.stats, { total: 5, done: 1, late: 1, pending: 3, onTime: 1, lateDone: 0, counted: 4, qty: 0 }); assert.deepEqual(r.stepDue, { 0: 3 }); assert.deepEqual(r.rows.at(-1).days[0], ["2027-01-02", null]);
  const month = await w.listRows(me, ID, "Master", { view: "all", step: 0, start: "2026-12-25", end: "2026-12-31" }); // Asha today, Ravi today and 26 Dec
  assert.deepEqual([month.rows.map((x) => x.cells[3].v), month.stats.total, month.counts.all, month.before, month.latest], [["1", "5", "2"], 3, 3, 0, "2026-12-20"]);
  const day = await w.listRows(me, ID, "Master", { view: "all", step: 0, start: "2026-12-29", end: "2026-12-29" });
  assert.deepEqual([day.total, day.before, day.latest], [2, 1, "2026-12-26"]);
  const gp = mainColumns(["Timestamp", "GP No.", "Item Name", "Machine", "Qty", "Vendor", "Delivery Days", "Vendor Phone"], 8);
  assert.deepEqual(gp, { group: 5, qty: 4, item: 2, under: 3, date: 0, id: 1, more: [6] });
  const f2 = setup({ Work: fms() }).w, step2 = await f2.listRows(me, ID, "Work", { view: "all", step: 1 });
  assert.equal(step2.total, 0); // no order has reached this step
});

test("Done in a checklist writes the status and stamps Actual; clearing it takes both away", async () => {
  const { book, logs, w } = setup(), row = (await w.listRows(me, ID, "Master", { q: "report" })).rows[0];
  const after = await w.saveRow(me, ID, "Master", row.row, row.key, { 8: { was: "", to: "Done" }, 9: { was: "", to: "=1+1" } });
  assert.equal(book.tabs.Master[1][8].v, "Done"); assert.equal(book.tabs.Master[1][7].v, nowSerial(NOW)); assert.equal(after.cells[7].v, "29/12/2026"); assert.deepEqual(after.open, []);
  assert.equal(after.cells[9].v, "=1+1"); // stays a text
  assert.equal(logs[0].by, "asha"); assert.deepEqual(logs[0].changes.map((c) => c.cell), ["I2", "H2", "J2"]);
  await w.saveRow(me, ID, "Master", row.row, after.key, { 8: { was: "Done", to: "" } });
  assert.equal(book.tabs.Master[1][8].v, ""); assert.equal(book.tabs.Master[1][7].v, "");
});

test("the plan date and the name can be changed, with checks", async () => {
  const { book, w } = setup(), row = (await w.listRows(me, ID, "Master", { q: "report" })).rows[0];
  assert.equal(row.cells[6].day, "2026-12-29");
  const after = await w.saveRow(me, ID, "Master", 2, row.key, { 6: { was: row.cells[6].v, to: "2027-01-02" }, 0: { was: "Asha", to: "Ravi" } });
  assert.equal(book.tabs.Master[1][6].v, TODAY + 4); assert.equal(after.cells[0].v, "Ravi");
  await assert.rejects(w.saveRow(me, ID, "Master", 2, after.key, { 6: { was: after.cells[6].v, to: "2027-02-31" } }), says(/not correct/));
  await assert.rejects(w.saveRow(me, ID, "Master", 2, after.key, { 8: { was: "", to: "Maybe" } }), says(/not an option/));
  assert.equal(book.writes, 1);
});

test("never overwrites a formula, an automatic column, a moved row or somebody else's change", async () => {
  const { book, w } = setup(), rows = (await w.listRows(me, ID, "Master", { view: "due" })).rows, [report, formula] = rows;
  assert.equal(formula.cells[8].edit, undefined);
  await assert.rejects(w.saveRow(me, ID, "Master", formula.row, formula.key, { 8: { was: "", to: "Done" } }), says(/formula/));
  for (const c of [3, 7]) await assert.rejects(w.saveRow(me, ID, "Master", report.row, report.key, { [c]: { was: report.cells[c].v, to: "9" } }), says(/automatically/));
  book.tabs.Master[1][9] = "changed in the sheet";
  await assert.rejects(w.saveRow(me, ID, "Master", report.row, report.key, { 9: { was: "", to: "mine" } }), says(/Somebody changed "Remark"/, { stale: true }));
  book.tabs.Master.splice(1, 0, ["New", "", "MIS", 99, "D", "Inserted", d(TODAY), "", "", ""]);
  await assert.rejects(w.saveRow(me, ID, "Master", report.row, report.key, { 8: { was: "", to: "Done" } }), says(/moved this row/, { stale: true }));
  assert.equal(book.writes, 0);
});

test("two people press Done at the same time: the second one is told", async () => {
  const { book, w } = setup(), r = (await w.listRows(me, ID, "Master", { q: "report" })).rows[0], go = () => w.saveRow(me, ID, "Master", r.row, r.key, { 8: { was: "", to: "Done" } });
  const all = await Promise.allSettled([go(), go()]);
  assert.deepEqual(all.map((x) => x.status), ["fulfilled", "rejected"]); assert.equal(book.writes, 1);
});

test("an FMS: steps with who and when, status goes in, its formulas stay", async () => {
  const { book, w } = setup({ Work: fms() }), [tab] = await w.openSystem(me, ID);
  assert.equal(tab.kind, "fms"); assert.deepEqual(tab.steps.map((s) => [s.what, s.who, s.when]), [["Check stock", "Ravi", "2"], ["Send", "Asha", "after check"]]);
  const list = await w.listRows(me, ID, "Work", { view: "due" });
  assert.deepEqual(list.rows.map((r) => [r.cells[1].v, r.open, r.late]), [["O-1", [0], [0]]]); assert.deepEqual(list.rows[0].cells[5].options, ["Done", "Hold"]);
  assert.equal((await w.listRows(me, ID, "Work", { view: "due", step: 1 })).total, 0);
  book.after = (t) => { t.Work[6][4].v = TODAY; }; // the sheet's own formula
  const after = await w.saveRow(me, ID, "Work", 7, list.rows[0].key, { 5: { was: "", to: "Done" } });
  assert.equal(book.tabs.Work[6][5].v, "Done"); assert.match(book.tabs.Work[6][4].f, /^=IF/); assert.deepEqual(after.open, []);
  await assert.rejects(w.saveRow(me, ID, "Work", 7, after.key, { 3: { was: after.cells[3].v, to: "2027-01-02" } }), says(/formula/));
});

test("the name and the time of a step can be changed", async () => {
  const { book, w } = setup({ Work: fms() });
  await w.openSystem(me, ID);
  assert.deepEqual(await w.saveStep(me, ID, "Work", 0, "who", "Ravi", "Meena"), { text: "Meena" }); assert.equal(book.tabs.Work[2][3].v, "Meena");
  await w.saveStep(me, ID, "Work", 0, "when", "2", "3"); assert.equal(book.tabs.Work[4][3].v, 3);
  await assert.rejects(w.saveStep(me, ID, "Work", 0, "when", "3", "soon"), says(/number/)); await assert.rejects(w.saveStep(me, ID, "Work", 0, "who", "Ravi", "X"), says(/meantime/));
  await assert.rejects(w.saveStep(me, ID, "Work", 0, "what", "a", "b"), says(/no such field/));
});

test("a sheet that is not shared says whom to share it with", async () => {
  const { book, w } = setup(); book.fail = 403;
  assert.equal(await w.shareAddress(me), "robot@x.test");
  await assert.rejects(w.openSystem(me, ID), says(/Editor with robot@x\.test/, { notShared: true }));
});

test("the route lets in only an Admin or somebody the Admin allowed", async (t) => {
  const { book } = setup(), app = express(), people = { a: { username: "a", role: "Employee" }, b: { username: "b", role: "Employee", canWork: true }, c: { username: "c", role: "Admin" } };
  app.use(express.json()); registerWorkRoutes(app, { access: createAccess(() => fakeDb()), store: { user: async (k) => people[k[0]] || null }, getSystems: async () => [{ id: ID }], log: async () => {}, account: "", getApi: () => book.api });
  const server = app.listen(0); t.after(() => server.close()); await new Promise((r) => server.once("listening", r));
  const call = async (who, fn = "openSystem") => { const r = await fetch(`http://127.0.0.1:${server.address().port}/work/call`, { method: "POST", headers: { "Content-Type": "application/json", ...(who && { Authorization: `Bearer ${who.repeat(64)}` }) }, body: JSON.stringify({ fn, args: [ID] }) }); return [r.status, (await r.json()).ok]; };
  assert.deepEqual([await call(""), await call("d"), await call("a"), await call("b"), await call("c"), await call("b", "constructor")], [[401, false], [401, false], [403, false], [200, true], [200, true], [404, false]]);
});
