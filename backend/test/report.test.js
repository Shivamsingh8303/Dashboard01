import test from "node:test";
import assert from "node:assert/strict";
import { normalizeRow } from "../kpi.js";
import { answerReport, buildReport, cleanSelection, dataUpTo, parseReport, ratingOf, runReportFunction } from "../assistant/report.js";

const now = new Date(2026, 11, 26);
const row = (date, name, dept, planned, onTime, late, pending) => normalizeRow({ date, name, dept, planned, actual: onTime + late, onTime, late, pending, score: 0, active: "Active", monthYear: date.slice(3), year: date.slice(6) });
const rows = [
  row("10/10/2026", "Amit Shah", "MIS", 10, 10, 0, 0), row("10/11/2026", "Amit Shah", "MIS", 10, 5, 4, 1), row("26/12/2026", "Amit Shah", "MIS", 10, 8, 0, 2),
  row("10/11/2026", "Ravi", "QC", 20, 4, 6, 10), row("05/01/2027", "Amit Shah", "MIS", 50, 0, 0, 50),
];

test("rating limits", () => assert.deepEqual([0, -10, -10.01, -25, -25.01, -40, -40.01, null].map(ratingOf), ["Excellent", "Excellent", "Good", "Good", "Average", "Average", "Poor", "No score"]));
test("total uses the sheet's formula and leaves out future work", () => {
  const r = buildReport(rows, { doer: "Amit Shah" }, now);
  assert.deepEqual([r.total.planned, r.total.onTime, r.total.late, r.total.pending], [30, 23, 4, 3]);
  assert.equal(r.total.score.toFixed(2), "-16.67"); assert.equal(r.total.rating, "Good"); assert.equal(r.table.rows.length, 3);
  assert.equal((r.total.lostPending + r.total.lostLate).toFixed(2), "16.67"); // the reasons add up to the points lost
  assert.match(r.unknown, /not available in the data/); assert.ok(r.actions.length >= 2 && r.actions.length <= 3);
});
test("nothing after the last sync is counted", () => {
  assert.equal(+dataUpTo("2026-11-15T20:00:00.000Z", now), +new Date(2026, 10, 16));
  assert.equal(+dataUpTo("2026-12-30T00:00:00.000Z", now), +now);
  const r = buildReport(rows, { year: 2026, month: 12 }, new Date(2026, 10, 16));
  assert.equal(r.empty, true); assert.match(r.text, /only up to 16\/11\/2026/);
});
test("questions it understands", () => {
  const q = (s) => parseReport(s, rows, now)?.map((x) => [x.doer || x.dept || "", x.month || 0, x.year || 0, x.by || ""].join("|"));
  assert.deepEqual(q("Ravi ka score kyu kharab hai"), ["Ravi|0|0|"]);
  assert.deepEqual(q("QC department score november 2026"), ["QC|11|2026|"]);
  assert.deepEqual(q("amit shah score last month"), ["Amit Shah|11|2026|"]);
  assert.deepEqual(q("doer wise score 2026"), ["|0|2026|doer"]);
  assert.deepEqual(q("department wise performance"), ["|0|0|department"]);
  assert.deepEqual(q("Ravi vs Amit Shah score"), ["Ravi|0|0|", "Amit Shah|0|0|"]);
  assert.deepEqual(q("Amit Shah is month vs pichla month"), ["Amit Shah|12|2026|", "Amit Shah|11|2026|"]);
  assert.deepEqual(q("Performance report"), ["|0|0|"]);
  const more = [...rows, row("10/11/2026", "Vikash_QC", "QC", 5, 5, 0, 0)];
  assert.deepEqual(parseReport("MIS aur QC ka score", more, now).map((x) => x.dept), ["MIS", "QC"]); // not the person Vikash_QC
  for (const s of ["total pending", "top 5 employees", "sabse kam score department", "Today's summary", "Monthly trend", "Score formula", "scoring kaise hoti hai", "Zubin ka score", "payment fms score", "amit score yesterday"]) assert.equal(q(s), undefined, s);
});
test("comparison names the better one and why", () => {
  const r = answerReport("Ravi vs Amit Shah score november 2026", rows, now);
  assert.equal(r.type, "compare"); assert.match(r.text, /^Amit Shah is better by 35\.00 points/); assert.match(r.bad.at(-1), /incomplete tasks/);
});
test("a doer with no work gets no score, and data problems are reported", () => {
  const r = buildReport(rows, { doer: "Ravi", year: 2026, month: 12 }, now, "hing");
  assert.equal(r.empty, true); assert.equal(r.total.score, null);
  const bad = [...rows, rows[3], row("11/11/2026", "Ravi", "QC", 5, 1, 0, 1), row("45747", "Ravi", "QC", 5, 5, 0, 0)];
  assert.equal(buildReport(bad, { doer: "Ravi" }, now).issues.length, 3);
});
test("filters from the screen are checked", () => {
  const s = cleanSelection({ doer: "Ravi", dept: "MIS", year: "2026", month: "13", by: "constructor" }, rows);
  assert.deepEqual([s.doer, s.dept, s.year, s.month, s.by], [undefined, "MIS", 2026, null, ""]);
  assert.equal(cleanSelection(null, rows).doer, undefined);
  assert.ok(runReportFunction(rows, { employee: "Nobody" }, now).result.notFound);
  assert.equal(runReportFunction(rows, { employee: "Ravi" }, now).report.total.score, -65);
});
