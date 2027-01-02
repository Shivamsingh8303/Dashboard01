import test from "node:test";
import assert from "node:assert/strict";
import { keepCounted } from "../fms/parse.js";
import { compare, departments, jobs, lateWork, monday, period, score, today, toDay, toIso, weeks } from "../fms/stats.js";
import { createFmsStore, unpack } from "../fms/store.js";
import registerFmsRoutes, { keyOf } from "../fms/route.js";
import { fmsAnswer, readQuestion } from "../fms/ask.js";
import * as page from "../../frontend/src/fms/numbers.js";

const d = toDay, NOW = d("2026-12-31"); // a Thursday
// planned, actual, stage, doer, row
const WORK = [
  [d("2026-12-01"), d("2026-12-01"), 0, 1, 7], [d("2026-12-02"), d("2026-12-05"), 0, 1, 8], [d("2026-12-03"), 0, 1, 2, 9], [d("2026-11-20"), 0, 1, 2, 10],
  [d("2026-12-30"), d("2026-12-31"), 0, 2, 11], [d("2026-12-31"), 0, 1, 1, 12], [d("2027-01-05"), 0, 1, 1, 13],
];
const stage = (name) => ({ tab: "FMS", no: 1, name, who: "", how: "", when: "", planned: "D", actual: "E", status: "F", gid: 5, counted: true });
const system = (x = {}) => ({ id: "one", name: "Colour FMS", dept: "QC", depts: ["QC"], hod: "Mahesh", jobs: Int32Array.from(WORK.flatMap((w) => w.slice(0, 2))), work: Int32Array.from(WORK.flat()), stages: [stage("Dye"), stage("Check")], doers: ["", "Asha", "RAVI"], own: null, readAt: 1, ...x });

test("days, weeks and today in India", () => {
  assert.equal(toIso(d("2026-12-31")), "2026-12-31");
  assert.equal(toIso(monday(NOW)), "2026-12-28");
  assert.equal(toIso(today(Date.parse("2026-12-30T19:00:00Z"))), "2026-12-31");
  assert.equal(page.monday("2027-01-03"), "2026-12-28");
  assert.deepEqual(page.datesOf("month", "2027-01-01"), ["2026-12-01", "2026-12-31"]);
  assert.deepEqual(page.datesOf("week", "2026-12-31"), ["2026-12-21", "2026-12-27"]);
  assert.equal(toDay("31/12/2026"), null);
});

test("a job counts by its Plan date, and is done only when it was done by the end of the period", () => {
  const p = period([system()], d("2026-12-01"), d("2026-12-30"), NOW), l = p.systems[0].line;
  assert.deepEqual([...l.slice(0, 5)], [4, 1, 1, 2, 2]); // the one done on 31 December is still pending on the 30th
  assert.equal(score(l), -62.5);
  assert.deepEqual(p.now, { dueToday: 1, dueOpen: 1, doneToday: 1, week: 2, weekDone: 1, ages: [0, 1, 1] });
  assert.equal(p.systems[0].prev[0], 1);
  const whole = p.systems[0].cells.reduce((a, [, , c]) => a.map((v, i) => v + c[i]), Array(7).fill(0));
  assert.deepEqual(whole, [...l.slice(0, 7)]);
});

test("the page adds the lines up by department, system, doer and stage", () => {
  const list = [system(), system({ id: "two", name: "Dispatch", dept: "Sales", depts: ["Sales"], doers: ["", "asha", "Om"] })], p = period(list, d("2026-12-01"), d("2026-12-30"), NOW);
  const data = { ...p, ...departments(list, []), info: list.map((s) => ({ ...s, has: true })) };
  assert.equal(page.rowsOf(data, "dept").length, 2);
  const asha = page.rowsOf(data, "doer").find((r) => r.key === "asha");
  assert.deepEqual([asha.line[0], [...asha.systems].join()], [4, "Colour FMS,Dispatch"]);
  const ravi = page.rowsOf(data, "doer", { dept: "QC" }).find((r) => r.name === "RAVI");
  assert.deepEqual([ravi.line[4], ravi.worst.days, ravi.worst.row], [2, 41, 10]);
  assert.equal(page.rowsOf(data, "stage", { system: "one" }).length, 2);
  assert.equal(page.total(page.rowsOf(data, "system")).line[0], 8);
  assert.equal(page.rowsOf(data, "system", { doer: "Om" }).length, 1);
});

test("weeks are cut at their own end", () => {
  const w = weeks([system()], 5, NOW);
  assert.deepEqual(w.weeks.at(-1), { start: "2026-12-28", end: "2026-12-30" });
  assert.deepEqual(w.systems[0].lines[0], [3, 1, 1, 1]);
  const rows = page.weekRows(w, { info: [{ ...system(), has: true }], people: {} }, "doer", "");
  assert.equal(rows.find((r) => r.key === "asha").scores[0], -25);
});

test("the jobs behind a number, with a link to the row", () => {
  const get = (f) => jobs([system()], { start: "2026-12-01", end: "2026-12-30", ...f }, NOW);
  for (const [what, n] of [["planned", 4], ["done", 2], ["onTime", 1], ["late", 1], ["pending", 2], ["overdue", 2]]) assert.equal(get({ what }).total, n, what);
  assert.equal(get({ what: "overdue", doer: "ravi" }).rows[0].days, 41);
  assert.match(get({ what: "overdue" }).rows[0].url, /one\/edit#gid=5&range=D10$/);
  assert.equal(get({ what: "planned", dept: "Sales" }).total, 0);
});

test("a department without a system shows the work of its people, once in the total", () => {
  const list = [system(), system({ id: "two", name: "Boiler", dept: "SALES + COSTING", depts: ["SALES", "COSTING"] })];
  const more = departments(list, [{ name: "Ravi ", dept: "C Store" }, { name: "Nobody", dept: "Excise" }, { name: "X", dept: "qc" }, { name: "Z", dept: "ASHA" }]);
  assert.deepEqual(more, { depts: ["ASHA", "C STORE", "COSTING", "EXCISE", "QC", "SALES"], people: { "C STORE": ["ravi"], EXCISE: [], ASHA: ["asha"] } });
  const p = period(list, d("2026-12-01"), d("2026-12-30"), NOW), data = { ...p, ...more, info: list.map((s) => ({ ...s, has: true })) }, rows = page.rowsOf(data, "dept"), of = (n) => rows.find((r) => r.name === n);
  assert.equal(rows.length, 6);
  assert.deepEqual([of("QC").line[0], of("SALES").line[0], of("COSTING").line[0], of("C STORE").line[0], of("EXCISE").score], [4, 4, 4, 4, null]);
  assert.equal(page.total(page.rowsOf(data, "system")).line[0], 8);
  for (const [what, i] of [["planned", 0], ["onTime", 1], ["late", 2], ["pending", 3], ["overdue", 4]]) assert.equal(jobs(list, { dept: "C STORE", what, start: "2026-12-01", end: "2026-12-30" }, NOW, more.people).total, of("C STORE").line[i], what);
  const w = weeks(list, 5, NOW), wr = page.weekRows(w, data, "dept", "");
  assert.deepEqual([wr.length, wr.find((r) => r.name === "C STORE").lines[0][0], page.weekRows(w, data, "system", "C STORE").length], [5, 2, 2]);
  assert.ok(lateWork(list, NOW, 1, more.people).doers[0].depts.includes("C STORE"));
});

test("the sheet's own score against ours", () => {
  const own = { start: d("2026-12-01"), end: d("2026-12-30"), planned: 4, done: 2, onTime: 1 };
  assert.equal(compare(system({ own }), NOW).same, true);
  assert.equal(compare(system({ own: { ...own, onTime: 2 } }), NOW).same, false);
  assert.equal(compare(system(), NOW), null);
});

test("reminders: late work of every doer, and for the HOD what waits longer", () => {
  const w = lateWork([system()], NOW, 30), two = lateWork([system(), system({ id: "two", hod: "Om" })], NOW, 1);
  assert.deepEqual(two.heads.map((h) => [h.name, h.count]), [["Mahesh", 2], ["Om", 2]]); // each HOD hears only about their own systems
  assert.deepEqual([w.doers.length, w.doers[0].name, w.doers[0].count, w.doers[0].jobs[0].days], [1, "RAVI", 2, 41]);
  assert.deepEqual([w.heads[0].name, w.heads[0].count], ["Mahesh", 1]);
  assert.equal(page.fill("Hi {doer}, {count} {other}", { doer: "Asha", count: 2 }), "Hi Asha, 2 {other}");
  assert.equal(page.keyOf(" A.  Kumar$ "), keyOf(" A.  Kumar$ "));
});

test("work that the Data Feeder does not take is left out, also when it takes only one doer", () => {
  const w = { stages: [stage("a"), stage("b")], doers: ["", "x", "y"], jobs: [1, 1, 0, 1, 7, 2, 2, 0, 1, 8, 3, 3, 1, 1, 7, 4, 4, 1, 2, 8].map((v) => v) };
  assert.equal(keepCounted(structuredClone(w), [1, 1, 2, 2]).jobs.length, 10);
  const many = { stages: [stage("a")], doers: ["", "x", "y"], jobs: [1, 1, 0, 1, 7, 2, 2, 0, 2, 8, 3, 3, 0, 2, 9, 5, 5, 0, 2, 9] };
  assert.deepEqual(keepCounted(many, [1, 1]).jobs, [1, 1, 0, 1, 7]);
});

function fakeDb() {
  const docs = new Map(), log = [];
  const put = (o, path, v) => { const k = path.split("."), last = k.pop(); let x = o; for (const p of k) x = x[p] ||= {}; x[last] = v; };
  return { docs, log, async findOne({ _id }) { return docs.get(_id) || null; }, find: () => ({ async *[Symbol.asyncIterator]() { for (const [k, v] of docs) if (k !== "settings" && v.jobs) yield structuredClone(v); } }),
    async updateOne({ _id }, { $set }) { log.push([_id, Object.keys($set)]); const doc = docs.get(_id) || { _id }; for (const [k, v] of Object.entries($set)) put(doc, k, v); docs.set(_id, doc); } };
}
const quiet = { error() {} };

test("a sheet that cannot be read keeps its last good numbers and says why", async () => {
  const db = fakeDb();
  db.docs.set("sheetA", { _id: "sheetA", jobs: Buffer.from(Int32Array.from([1, 2]).buffer), work: Buffer.alloc(0), stages: [], doers: [], own: null, readAt: 5, triedAt: 5 });
  const refuse = async () => { throw Object.assign(new Error("no"), { code: 403 }); };
  const store = createFmsStore({ getSystems: async () => [{ id: "sheetA", name: "A", department: "QC" }, { id: "sheetA", name: "A again", department: "MIS" }, { id: null, name: "Link only" }], getSheets: () => ({ spreadsheets: { get: refuse, values: { get: refuse, batchGet: refuse } } }), collection: () => db, gap: 0, log: quiet });
  assert.equal(store.wake(), true); assert.ok(store.status().reading);
  await store.refresh();
  const [a, twice, link] = await store.list();
  assert.deepEqual([[...a.jobs], a.readAt], [[1, 2], 5]);
  assert.match(a.error, /Not shared/);
  assert.equal(twice.jobs.length, 0); assert.match(twice.problem, /twice/);
  assert.equal(link.sheet, false);
  assert.equal(store.wake(true), false); // read a moment ago
  assert.deepEqual([...unpack({ buffer: Buffer.from(Int32Array.from([7]).buffer), position: 4 })], [7]);
});

test("numbers need a login and the system, phone numbers the Admin", async () => {
  let see = { all: false, not: new Set(), may: new Map() };
  const db = fakeDb(), handlers = {}, app = { post: (p, h) => { handlers[p] = h; } }, T = "a".repeat(64);
  registerFmsRoutes(app, { numbers: async (u) => (u.role === "Admin" ? { all: true, not: new Set(), may: new Map() } : see), user: async (t) => (t === T ? { username: "boss", role: "Admin" } : { username: "asha", role: "Employee" }), collection: () => db, now: () => Date.parse("2026-12-31T06:00:00Z"), store: { list: async () => [{ ...system(), sheet: true, format: "FMS" }], status: () => ({ reading: null, readAt: null }), wake: () => true } });
  const call = async (fn, args = [], token) => { let code = 200, body; await handlers["/fms/call"]({ body: { fn, args }, headers: token ? { authorization: `Bearer ${token}` } : {}, ip: "1" }, { set() {}, status(c) { code = c; return this; }, json(b) { body = b; } }); return { code, ...body }; };
  const days = ["2026-12-01", "2026-12-30"], E = "b".repeat(64), seen = async () => (await call("period", days, E)).data.info.length;
  assert.equal((await call("period", days)).code, 401); assert.equal((await call("period", days, T)).data.info[0].name, "Colour FMS");
  assert.equal(await seen(), 0); see = { all: false, not: new Set(), may: new Map([[system().id, ["view"]]]) }; assert.equal(await seen(), 1); see = { all: true, not: new Set([system().id]), may: new Map() }; assert.equal(await seen(), 0);
  for (const [args, text] of [[["2026-12-05", "2026-12-01"], /after the To/], [["2026-12-01", "2027-01-02"], /after today/], [["x", "2026-12-01"], /both dates/], [["2024-01-01", "2026-12-01"], /366/]]) assert.match((await call("period", args, T)).error, text);
  for (const fn of ["people", "late", "savePerson", "saveWording", "opened"]) { assert.equal((await call(fn)).code, 401, fn); assert.equal((await call(fn, [], "b".repeat(64))).code, 403, fn); }
  assert.equal((await call("constructor", [], T)).code, 404);
  assert.equal((await call("savePerson", ["A. Kumar", { phone: "098765 43210", empId: "E1" }], T)).data.person.phone, "919876543210");
  assert.match((await call("savePerson", ["Asha", { phone: "123" }], T)).error, /10 digits/);
  assert.equal((await call("people", [], T)).data.people["a kumar"].empId, "E1");
  assert.equal((await call("opened", ["A. Kumar"], T)).data.mark.by, "boss");
  assert.match((await call("saveWording", [{ doer: "Hello" }], T)).error, /\{jobs\}/);
  assert.equal((await call("saveWording", [{ doer: "Hello {jobs}" }], T)).data.doer, "Hello {jobs}");
});

test("chat: late work in the FMS sheets, and nothing else", () => {
  const list = [system()];
  for (const [q, kind] of [["Which FMS has the most late work?", "systems"], ["Which doers have the most late FMS work?", "doers"], ["Where is FMS work stuck?", "stage"], ["Late work in Colour FMS", "system"], ["FMS late work of Asha", "doer"], ["FMS work due today", "due"], ["fms me sabse zyada late kaam kiska hai", "doers"]]) assert.equal(readQuestion(q, list)?.kind, kind, q);
  for (const q of ["Asha late work", "Colour FMS score", "FMS late work this month", "which department has most late tasks", "how many stages are in Colour FMS"]) assert.equal(readQuestion(q, list), null, q);
  const a = fmsAnswer("Late work in Colour FMS", list, NOW, false);
  assert.match(a.text, /2 jobs are late now, the oldest for 41 days/);
  assert.deepEqual(a.table.rows, [["RAVI", 2, 41]]);
  assert.match(fmsAnswer("FMS work due today", list, NOW, false).text, /1 FMS jobs are due today/);
});
