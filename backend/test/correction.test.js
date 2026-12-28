import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import zlib from "node:zlib";
import { createService } from "../correction/service.js";
import registerCorrectionRoutes from "../correction/route.js";
import { dayText, nowSerial, parseDay } from "../correction/util.js";
import { fakeSheet, fakeStore, PLAN } from "./correction.fake.js";

const NOW = Date.UTC(2026, 11, 28, 6, 0, 0), DAY = 46384; // 28/12/2026, 11:30 in India
const me = { username: "asha" }, TOKEN = "token-1234567890abcd";
const filled = (n, r, more) => ({ A: `R-${n}`, B: DAY - 10, C: "Meena", D: "QC", E: "New", F: "High", G: "Lab", H: `Request ${n}`, J: "Asha", M: { f: `=J${r}` }, N: { f: PLAN(r) }, P: "Pending", ...more });
const ready = (n, r) => ({ A: `R-${n}`, M: { f: `=J${r}` }, N: { f: PLAN(r) }, P: { f: `=IF(H${r}="","","Pending")` } });
const setup = (o) => { const sheet = fakeSheet(o), store = fakeStore(); return { sheet, store, s: createService({ getApi: () => sheet.api, store, now: () => NOW }) }; };
const values = (more) => ({ C: "Meena", D: "qc", E: "new", F: "Low", G: "Lab", H: "=1+1 fix", J: "Ravi", K: "2026-12-31", L: "", M: "Ravi", N: "", P: "Pending", ...more });
const form = (more, rest) => ({ token: TOKEN, values: values(more), file: null, ...rest });
const quiet = (t) => t.mock.method(console, "error", () => {});
const extra = ["Todays Work", "Deleted"]; // R and S

test("dates use Indian time", () => {
  assert.equal(dayText(nowSerial(NOW), true), "28/12/2026 11:30:00");
  assert.equal(parseDay("2026-12-28"), DAY);
  assert.equal(parseDay("2026-02-30"), null);
});

test("list shows filled rows, hides ready-made and deleted ones, marks late ones", async () => {
  const { s } = setup({ extra, rows: [filled(1, 3), filled(2, 4, { S: "Yes" }), filled(3, 5, { P: "Done" }), ready(4, 6)] });
  const { rows } = await s.getRequestList(me);
  assert.deepEqual(rows.map((r) => [r[0], r[1], r[11], r[13]]), [[3, "R-1", "20/12/2026", 1], [5, "R-3", "20/12/2026", 0]]);
  const f = await s.getFormSetup(me);
  assert.equal(f.problem, "");
  assert.deepEqual(f.options.M, ["Asha", "Ravi"]);
  assert.equal(f.canDelete, true);
  assert.equal(f.labels.C, "Assigned By");
  const d = await s.getRequestDetails(me, 3, "R-1");
  assert.equal(d.fields.find((x) => x.key === "M").text, "Asha");
  await assert.rejects(s.getRequestDetails(me, 4, "R-2"), /has changed/);
});

test("save fills the ready-made row, keeps its formulas and stores text as text", async () => {
  const { s, sheet, store } = setup({ rows: [filled(1, 3), ready(2, 4), ready(3, 5)] });
  const done = await s.saveRequest(me, form());
  assert.deepEqual(done, { id: "R-2", row: 4, plan: "30/12/2026", warning: "" });
  assert.equal(sheet.value("H4"), "=1+1 fix"); assert.equal(sheet.formula("H4"), "");
  assert.equal(sheet.value("D4"), "QC"); assert.equal(sheet.value("E4"), "New"); assert.equal(sheet.value("K4"), DAY + 3);
  assert.equal(sheet.formula("M4"), "=J4"); assert.ok(sheet.formula("N4")); assert.ok(sheet.formula("P4"));
  assert.equal(store.logs[0].action, "CREATE");
  const again = await s.saveRequest(me, form());
  assert.equal(again.repeat, true); assert.equal(again.changed, false); assert.equal(sheet.value("H5"), "");
});

test("a different doer or status replaces the formula", async () => {
  const { s, sheet } = setup({ rows: [ready(1, 3)] });
  await s.saveRequest(me, form({ M: "Asha", P: "Running", N: "2027-01-05" }));
  assert.equal(sheet.value("M3"), "Asha"); assert.equal(sheet.value("P3"), "Running"); assert.equal(sheet.value("N3"), DAY + 8);
});

test("with no ready-made row a new row is added with the plan formula", async () => {
  const { s, sheet } = setup({ rows: [filled(1, 3), filled(7, 4)] });
  const done = await s.saveRequest(me, form());
  assert.equal(done.id, "R-8"); assert.equal(done.row, 5); assert.equal(done.plan, "30/12/2026");
  assert.equal(sheet.formula("N5"), PLAN(5)); assert.equal(sheet.value("M5"), "Ravi"); assert.equal(sheet.value("A4"), "R-7");
});

test("two saves at once go to two rows", async () => {
  const { s, sheet } = setup({ rows: [ready(1, 3), ready(2, 4)] });
  const [a, b] = await Promise.all([s.saveRequest(me, form()), s.saveRequest(me, form({ H: "Second" }, { token: `${TOKEN}-2` }))]);
  assert.deepEqual([a.row, b.row], [3, 4]); assert.equal(sheet.value("H4"), "Second");
});

test("a save that is not stored correctly is undone, and its file is removed", async (t) => {
  quiet(t);
  for (const rows of [[filled(1, 3), ready(2, 4)], [filled(1, 3)]]) {
    const { s, sheet, store } = setup({ rows }), before = structuredClone(sheet.state.grid.map((r) => r.map((c) => c.f || c.v)));
    sheet.state.afterWrite = (grid, n) => { if (n === 1) grid[3][5] = { v: "Broken" }; };
    await assert.rejects(s.saveRequest(me, form({}, { file: { name: "a.pdf", data: Buffer.from("%PDF-1").toString("base64") } })), /nothing was saved/);
    sheet.state.grid.forEach((r, i) => r.forEach((c, k) => { if (!(i === 3 && k === 5)) assert.equal(c.f || c.v || "", before[i]?.[k] || ""); }));
    assert.equal(store.files.length, 0); assert.equal(store.tokens.size, 0);
  }
});

test("bad input is refused with the field names, before any write", async () => {
  const { s, sheet } = setup({ rows: [ready(1, 3)] });
  await assert.rejects(s.saveRequest(me, form({ C: "", J: "Nobody", K: "2026-02-30" })), (e) => Object.keys(e.fields).join() === "C,J,K");
  await assert.rejects(s.saveRequest(me, form({}, { file: { name: "a.exe", data: "AAAA" } })), (e) => /not allowed/.test(e.fields.I));
  await assert.rejects(s.saveRequest(me, form({}, { file: { name: "a.pdf", data: Buffer.from("MZ90").toString("base64") } })), (e) => /program/.test(e.fields.I));
  assert.equal(sheet.state.writes, 0);
});

test("update writes only the changed fields and keeps the doer the user saw", async () => {
  const { s, sheet, store } = setup({ extra, rows: [filled(1, 3)] });
  await s.updateRequest(me, 3, "R-1", { H: "Request 1", J: "Asha", W: "" }, { J: "Ravi", W: "Called" });
  assert.equal(sheet.value("J3"), "Ravi"); assert.equal(sheet.value("M3"), "Asha"); assert.equal(sheet.value("R3"), "Called");
  assert.match(store.logs[0].detail, /assign to: "Asha" -> "Ravi"/);
  await s.updateRequest(me, 3, "R-1", { H: "Request 1", P: "Pending" }, { P: "Done" });
  assert.equal(sheet.value("P3"), "Done"); assert.equal(store.logs[1].action, "STATUS");
});

test("plan date: a fixed date, then empty brings the formula back", async () => {
  const { s, sheet } = setup({ rows: [filled(1, 3), filled(2, 4)] });
  await s.updateRequest(me, 3, "R-1", { H: "Request 1", N: "20/12/2026" }, { N: "2026-12-30" });
  assert.equal(sheet.value("N3"), DAY + 2);
  await s.updateRequest(me, 3, "R-1", { H: "Request 1", N: "30/12/2026" }, { N: "" });
  assert.equal(sheet.formula("N3"), PLAN(3));
});

test("a change on old data is refused; a failed change is undone", async (t) => {
  quiet(t);
  const { s, sheet } = setup({ rows: [filled(1, 3)] });
  await assert.rejects(s.updateRequest(me, 3, "R-1", { H: "Request 1", P: "Running" }, { P: "Done" }), /Another person/);
  await assert.rejects(s.updateRequest(me, 3, "R-1", { H: "Other", P: "Pending" }, { P: "Done" }), /has changed/);
  assert.equal(sheet.state.writes, 0);
  sheet.state.afterWrite = (grid, n) => { if (n === 1) grid[2][5] = { v: "Broken" }; };
  await assert.rejects(s.updateRequest(me, 3, "R-1", { H: "Request 1", P: "Pending", F: "High" }, { P: "Done", F: "Low" }), /old values were kept/);
  assert.equal(sheet.value("P3"), "Pending");
});

test("delete hides, restore brings back, also right after a server start", async () => {
  const { s, sheet } = setup({ extra, rows: [filled(1, 3)] });
  await s.setRequestDeleted(me, 3, "R-1", { H: "Request 1" }, true);
  assert.equal(sheet.value("S3"), "Yes"); assert.equal((await s.getRequestList(me)).rows.length, 0);
  await s.setRequestDeleted(me, 3, "R-1", { H: "Request 1" }, false);
  assert.equal((await s.getRequestList(me)).rows.length, 1);
  await assert.rejects(setup({ rows: [filled(1, 3)] }).s.setRequestDeleted(me, 3, "R-1", { H: "Request 1" }, true), /Deleted/);
});

test("changed headings stop saving; a sheet that is not shared says so", async (t) => {
  quiet(t);
  const { s, sheet } = setup({ rows: [ready(1, 3)] });
  sheet.state.grid[1][7] = { v: "Something" };
  await assert.rejects(s.saveRequest(me, form()), /headings/);
  assert.match((await s.getFormSetup(me)).problem, /headings/);
  const b = setup({ rows: [ready(1, 3)] }); b.sheet.state.code = 403;
  await assert.rejects(b.s.getRequestList(me), /not shared/);
});

test("master report: lowest parties, repeated batches once, date filter", async () => {
  const head = ["Date", "MASTER", "PARTY", "Batch No", "TAKA", "MTR", "Machine No"];
  const { s } = setup({ production: [["Title"], head, ["1/12/2026", "Ram", "A", "11", "2", "1,000", "J1"], ["1/12/2026", "Ram", "A", "11", "2", "1,000", "J1"], ["2/12/2026", "Ram", "B", "12", "1", "300", "J2"], head, ["5/11/2026", "Ram", "C", "13", "1", "50", "J3"], ["2/12/2026", "Shyam", "A", "14", "1", "70", "J1"]] });
  assert.deepEqual((await s.getMasterPartyReport(me, { listOnly: true })).allMasters, ["Ram", "Shyam"]);
  const r = await s.getMasterPartyReport(me, { from: "2026-12-01", to: "2026-12-31", master: "Ram", top: 5 });
  assert.deepEqual(r.masters[0].groups.map((g) => [g.rank, g.party, g.mtr, g.taka, g.rows[0].machine]), [[1, "B", 300, 1, "J2"], [2, "A", 1000, 2, "J1"]]);
});

test("Excel file has the rows, Hindi text and no formulas", async () => {
  const f = await createService({ getApi: () => null, store: fakeStore() }).exportReport(me, { name: "Report 1", title: "T", subtitle: "S", head: ["A", "B"], widths: [100, 50], rows: [["=1+1 <b>", 5], ["हिंदी", ""]], bold: [1] });
  const z = Buffer.from(f.data, "base64"), n = z.lastIndexOf(Buffer.from([0x50, 0x4b, 3, 4])), size = z.readUInt32LE(n + 18), start = n + 30 + z.readUInt16LE(n + 26);
  const xml = zlib.inflateRawSync(z.subarray(start, start + size)).toString();
  assert.match(xml, /=1\+1 &lt;b&gt;/); assert.match(xml, /हिंदी/); assert.match(xml, /<v>5<\/v>/); assert.doesNotMatch(xml, /<f>/);
  assert.equal(f.name, "Report 1.xlsx");
});

test("the route needs a login and calls only the page's functions", async (t) => {
  const { sheet, store } = setup({ rows: [filled(1, 3)] }), app = express();
  app.use(express.json()); registerCorrectionRoutes(app, store, () => sheet.api);
  const server = app.listen(0); t.after(() => server.close());
  await new Promise((r) => server.once("listening", r));
  const call = async (fn, token) => { const r = await fetch(`http://127.0.0.1:${server.address().port}/correction/call`, { method: "POST", headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) }, body: JSON.stringify({ fn, args: [] }) }); return [r.status, await r.json()]; };
  assert.equal((await call("getRequestList"))[0], 401);
  assert.equal((await call("getRequestList", "b".repeat(64)))[0], 401);
  const [code, r] = await call("getRequestList", "a".repeat(64));
  assert.equal(code, 200); assert.equal(r.data.rows.length, 1);
  for (const fn of ["constructor", "toString", "nope"]) assert.equal((await call(fn, "a".repeat(64)))[0], 404);
});
