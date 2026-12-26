import test from "node:test";
import assert from "node:assert/strict";
import { normalizeRow } from "../kpi.js";
import { cleanFilters, createFunctions } from "../assistant/functions.js";
import { parseQuick, quickAnswer } from "../assistant/quick.js";
import { chartFromResult, chartFromTable, withoutChartWords } from "../assistant/chart.js";

const now = new Date(2026, 11, 26);
const row = (date, name, dept, planned, onTime, late) =>
  normalizeRow({ date, name, dept, planned, actual: onTime + late, onTime, late, pending: planned - onTime - late, score: 0, active: "Active", monthYear: date.slice(3), year: date.slice(6) });
const rows = [
  row("10/09/2026", "Amit", "MIS", 10, 10, 0), row("10/10/2026", "Asha", "QC", 10, 5, 0), row("10/11/2026", "Ravi", "HR", 10, 8, 1),
  row("20/12/2026", "Amit", "MIS", 10, 7, 0), row("30/12/2026", "Asha", "QC", 10, 0, 0), row("10/01/2027", "Amit", "MIS", 10, 0, 0), row("10/08/2026", "Amit", "MIS", 0, 0, 0),
];
const run = (f = {}) => createFunctions({ rows }, cleanFilters(f), now);

test("monthly trend: calculated points, no future or empty months", () => {
  const a = quickAnswer("monthly trend", run());
  assert.deepEqual(a.chart.points.map((p) => [p.x, p.v]), [["Sep '26", 0], ["Oct '26", -50], ["Nov '26", -15], ["Dec '26", -65]]);
  assert.equal(a.chart.type, "line"); assert.equal(a.table.rows.length, 4);
  assert.match(a.text, /-65/); assert.match(a.meta.note, /until the month ends/);
});

test("trend questions in each language, and for one name", () => {
  for (const q of ["monthly score chart", "month wise score", "महीने के हिसाब से स्कोर", "મહિના પ્રમાણે સ્કોર", "mahine wise score batao"]) assert.equal(parseQuick(q)?.fn, "getTrend", q);
  assert.equal(parseQuick("yearly trend").args.by, "year");
  assert.match(quickAnswer("MIS trend", run()).meta.filters, /Department: MIS/);
  assert.match(quickAnswer("Asha ka trend", run()).meta.filters, /Employee: Asha/);
  assert.equal(quickAnswer("zzzz trend", run()), null);
  for (const q of ["monthly score", "department wise score", "score by production"]) assert.equal(parseQuick(q), null, q);
});

test("a chart request draws more rows than the text lists", () => {
  const a = quickAnswer("pending chart", run());
  assert.equal(a.chart.type, "bar"); assert.equal(a.chart.metric, "Pending");
  assert.equal(parseQuick("pending chart").args.limit, 10); assert.equal(parseQuick("pending").args.limit, 3);
  assert.equal(parseQuick("विभाग स्कोर चार्ट").late, true);
});

test("charts from ready-made tables", () => {
  const cols = ["#", "Employee", "Department", "Score", "Pending"];
  const t = { columns: cols, rows: [[1, "A", "X", "-5.5", "1,200"], [2, "B", "X", "-9", "3"], [3, "C", "X", "", "2"], [4, "D", "X", "0", "1"]] };
  assert.deepEqual(chartFromTable(t, "top").points.map((p) => p.v), [-5.5, -9, 0]);
  assert.deepEqual(chartFromTable(t, "pending_list").points[0], { x: "A", v: 1200, s: "1,200" });
  const m = chartFromTable({ columns: ["Month", "Score"], rows: [["Jan 2027", "-3"], ["Dec 2026", "-2"], ["Nov 2026", "-1"]] });
  assert.deepEqual(m.points.map((p) => p.x), ["Nov 2026", "Dec 2026", "Jan 2027"]);
  assert.equal(chartFromTable({ columns: cols, rows: t.rows.slice(0, 2) }), null);
  assert.equal(chartFromTable({ columns: ["Status", "Calls"], rows: [["a", 1], ["b", 2], ["c", 3]] }), null);
  assert.equal(chartFromTable(null), null);
});

test("charts from data functions; none without data", () => {
  assert.equal(chartFromResult("getTopBottom", run()("getTopBottom", { by: "employee", order: "highest", metric: "completion" })).metric, "Completion %");
  assert.equal(chartFromResult("getDepartmentScore", run()("getDepartmentScore", {})).points.length, 3);
  assert.equal(chartFromResult("getTrend", run()("getTrend", { by: "month", period: "yesterday" })), null);
  assert.equal(chartFromResult("getKpiSummary", run()("getKpiSummary", {})), null);
});

test("chart words are removed before the ready-made answers look", () => {
  assert.equal(withoutChartWords("show chart of department wise score"), "department wise score");
  assert.equal(withoutChartWords("top 5 employees last month in chart"), "top 5 employees last month");
});
