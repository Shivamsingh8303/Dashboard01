import test from "node:test";
import assert from "node:assert/strict";
import { createPendingTasks, forGuest, readCopies, readCountifs, readFilter, readGroups, readJobs } from "../pendingTasks.js";

const day = (d) => Date.parse(d) / 864e5 + 25569;
const F = (c) => `'Feeder Sheet'!$${c}:$${c}`;
const planned = (p) => `=COUNTIFS(${F(p)},">="&$A3,${F(p)},"<="&$B3)`, did = (p, a, op) => `=COUNTIFS(${F(p)},">="&$A3,${F(p)},"<="&$B3,${F(a)},"${op}"&$A3)`;
const PERF = [["", "", "", "", "", "", "", "", "", "Ultimate Checklist", "", "", "", "", "", "", "Odd one"],
  ["From", "To", "Planned", "", "", "", "", "", "", "Planned", "Actual", "Late", "On time", "Pending", "", "", "Planned"],
  [1, "=A3", "=J3", "", "", "", "", "", "", planned("D"), "=L3+M3", did("D", "E", ">"), did("D", "E", "<="), "=J3-K3", "", "", "=SUM(1)"]];
const D = (c) => `=IF(OR(${c}3="", ${c}3="Not Required"), "", DATE(YEAR(${c}3), MONTH(${c}3), DAY(${c}3)))`;
const SRC = "abcdefghijklmnopqrstuvwxyz0123", OWN = "ownownownownownownownown00";
const JOBS = [[], ["Donor Sheet Range", "Donor Sheet Name", "Donor All Range", "Col Transfer Data", "Donor Filter", "Receiver Sheet Name", "Receiver Range"],
  [`https://docs.google.com/spreadsheets/d/${SRC}/edit?gid=7#gid=7`, "Master", "A2:H", "A,G,H", "A='Asha'", "Feeder Sheet", "A3"], [`https://docs.google.com/spreadsheets/d/${SRC}/edit`, "pass", "A2:H", "A", "", "", "Z3"]];
const d1 = day("2026-12-01"), d2 = day("2026-12-30"), late = day("2027-01-05");
const plan = [d1, d1, d2, d2, late], actual = ["", d2, "", d2, ""]; // open: 1 Dec, 30 Dec; the last one is planned for later
const MASTER = { A: ["Asha ", "Ravi", "Asha", "Asha", "Asha", "Asha"], F: ["Count lots", "Not mine", "x", "Send report", "x", "Later"], G: [d1 + 0.4, d1, d1, d2, d2, late], H: ["", "", d2, "Not Required", d2, ""] };
function make(o = {}) {
  const s = { reads: 0, t: Date.parse("2027-01-01T10:00:00Z") };
  const values = async (id, ranges) => { s.reads++; return ranges.map((r) => {
    if (r.startsWith("Performance-Daily")) return PERF; if (r.startsWith("Feeder Sheet!A3")) return [["", "", "", D("B"), D("C")]]; if (r.startsWith("DataJobs")) { if (o.noJobs) throw new Error("no tab"); return JOBS; }
    const c = /!([A-Z]+)/.exec(r)[1];
    if (id === OWN) return [["head"], ["head"], ...(c === "D" ? plan : actual).map((v) => [v])];
    if (o.closed) throw Object.assign(new Error("no"), { code: 403 });
    return /A1:Z/.test(r) ? [["Name", "Email", "Dept", "Task ID", o.free ? "" : "Freq", "Task", "Planned", "Actual"], []] : MASTER[c].map((v) => [v]);
  }); };
  return { s, get: createPendingTasks({ isDoer: (n) => n === "ASHA_1", findLink: async () => `https://docs.google.com/spreadsheets/d/${OWN}/edit`, values, now: () => s.t, log: { error() {} } }) };
}

test("reads the formulas of the doer's sheet", () => {
  assert.deepEqual(readCountifs(did("D", "E", ">")), [[3, ">=", "day"], [3, "<=", "day"], [4, ">", "day"]]);
  assert.deepEqual(readCountifs(`=COUNTIFS(${F("G")},">="&$A3,${F("F")},"Completed",${F("E")},">"&0,${F("E")},0)`).slice(1), [[5, "=", "Completed"], [4, ">", 0], [4, "=", 0]]);
  assert.equal(readCountifs("=SUMPRODUCT(1)"), null); assert.equal(readCountifs("=COUNTIFS(A:A,1)"), null);
  assert.deepEqual(readGroups(PERF).map((g) => [g.name, g.plan]), [["Ultimate Checklist", 3], ["Odd one", null]]);
  assert.deepEqual([...readCopies([["", "", "", D("B"), "=A3+B3"]])], [[3, 1]]);
});

test("reads the sources and their filters, never a password tab", () => {
  const [j, ...more] = readJobs(JOBS);
  assert.equal(more.length, 0); assert.deepEqual([j.id, j.tab, j.gid, j.first, j.cols, j.to], [SRC, "Master", "7", 2, [0, 6, 7], 0]);
  assert.deepEqual(readFilter(`D = "Asha" AND K != 'NOT REQUIRED' OR D='Ravi'`), [[[3, "=", "asha"], [10, "!=", "not required"]], [[3, "=", "ravi"]]]);
  assert.deepEqual(readFilter(""), [[]]); assert.equal(readFilter("A LIKE 'x'"), null);
});

test("the pending tasks with name and row, oldest first; nothing planned after today", async () => {
  const { s, get } = make(), r = await get({ name: "ASHA_1" });
  assert.deepEqual(r.tasks.map((x) => [x.system, x.task, x.planned, x.days, x.row]), [["Ultimate Checklist", "Count lots", "2026-12-01", 31, 2], ["Ultimate Checklist", "Send report", "2026-12-30", 2, 5]]);
  assert.match(r.tasks[0].url, /gid=7&range=G2$/); assert.deepEqual([r.total, r.unread], [2, ["Odd one"]]);
  const n = s.reads; await get({ name: "ASHA_1" }); assert.equal(s.reads, n);
  assert.equal((await get({ name: "ASHA_1", from: "2026-12-30", to: "2026-12-31" })).total, 1);
});

test("without the source the list stays, only without names", async () => {
  for (const o of [{ closed: true }, { noJobs: true }]) assert.deepEqual((await make(o).get({ name: "ASHA_1" })).tasks.map((x) => [x.task, x.row]), [["", null], ["", null]]);
});

test("a guest reads the tasks of a checklist, not the words of other sheets", async () => {
  assert.equal(forGuest(await make().get({ name: "ASHA_1" })).tasks[0].task, "Count lots");
  const x = forGuest(await make({ free: true }).get({ name: "ASHA_1" })).tasks[0];
  assert.deepEqual([x.task, x.hidden, x.row], ["", true, 2]);
});

test("says what is wrong", async () => {
  assert.match((await make().get({ name: "Nobody" })).error, /not on the dashboard/);
  const get = (e) => createPendingTasks({ isDoer: () => true, findLink: async () => `https://docs.google.com/spreadsheets/d/${OWN}/edit`, values: async () => { throw e; }, log: { error() {} } })({ name: "A" });
  assert.match((await get({ code: 400 })).error, /no Feeder Sheet/); assert.match((await get({ code: 429 })).error, /busy/); assert.match((await get({ code: 403 })).error, /not shared/);
});
