import test from "node:test";
import assert from "node:assert/strict";
import { buildNotices } from "../../frontend/src/noticeRules.js";
import { normalizeRow } from "../../frontend/src/kpi.js";

const now = new Date(2026, 11, 31, 10), link = "https://docs.google.com/spreadsheets/d/x";
const row = (name, date, planned, onTime, late, more = {}) => normalizeRow({ name, date, dept: "MIS", planned, actual: onTime + late, onTime, late, pending: planned - onTime - late, score: planned ? ((onTime + late / 2) / planned - 1) * 100 : 0, active: "Active", link, monthYear: date.slice(3), ...more }, 0);
const run = (rows, o) => Object.fromEntries(buildNotices(rows, { now, ...o }).map((x) => [x.id, x]));
const good = [row("Asha", "30/11/2026", 10, 10, 0), row("Asha", "30/12/2026", 10, 10, 0)];

test("clean data gives no mistakes", () => {
  const list = buildNotices(good, { now, syncedAt: new Date(2026, 11, 31, 9) });
  assert.deepEqual(list.filter((x) => x.level === "error" || x.level === "warn"), []);
  assert.ok(list.some((x) => x.id === "all-on-time") && list.some((x) => x.id === "sync" && x.level === "info"));
  assert.deepEqual(buildNotices([], { now }), []);
});

test("mistakes in the data", () => {
  const bad = (rows) => run([...good, ...rows]);
  const d = "29/12/2026", y = "30/12/2026";
  assert.equal(bad([row("B", "", 4, 4, 0, { monthYear: "" })])["no-date"].people[0].note, "1 row, 4 planned");
  assert.equal(bad([row("B", y, 4, 4, 0), row("B", y, 4, 4, 0)])["same-day-twice"].people[0].note, "1 day, last 30/12/2026");
  assert.ok(bad([row("B", y, 4, 4, 0), row("B", y, 5, 4, 0)])["day-repeated"]);
  const idle = bad([row("B", y, 0, 0, 0), row("B", y, 4, 4, 0), row("B", y, 0, 0, 0)]); assert.ok(!idle["same-day-twice"] && !idle["day-repeated"]);
  assert.equal(bad([row("B", y, 4, 5, 0)])["minus-pending"].people[0].note, "-1 on 1 day, last 30/12/2026");
  assert.ok(bad([row("B", y, 4, 2, 0, { pending: 0 })])["planned-sum"]);
  assert.ok(bad([row("B", y, 4, 2, 0, { actual: 4, pending: 0 })])["done-sum"]);
  assert.ok(bad([row("B", y, 4, 2, 0, { score: -10 })])["wrong-score"]);
  assert.ok(bad([row("B", y, 4, 4, 0, { monthYear: "11/2026" })])["wrong-month"]);
  assert.ok(bad([row("B", "01/01/45747", 4, 4, 0)])["wrong-year"]);
  assert.ok(bad([row("B", y, 4, 4, 0, { link: "" })])["no-link"]);
  assert.ok(bad([row("B", y, 4, 4, 0, { dept: "" })])["no-department"]);
  assert.equal(bad([row("B", d, 4, 4, 0), row("B", y, 4, 4, 0, { dept: "QC" })])["two-departments"].people[0].note, "MIS, QC");
  assert.equal(bad([row("B", y, 4, 4, 0, { active: "" })])["no-status"].people[0].note, "status: empty");
  assert.equal(bad([row("ASHA ", y, 4, 4, 0), row("A sha", y, 4, 4, 0)])["same-name"].people.length, 3);
  assert.equal(bad([row("B", "28/12/2026", 4, 4, 0)])["no-rows"].people[0].note, "last date 28/12/2026");
  assert.ok(bad([row("B", y, 0, 0, 0)]).never);
  assert.ok(bad([row("B", "30/11/2026", 4, 4, 0), row("B", y, 0, 0, 0)])["no-work-month"]);
});

test("pending and late work; today's work is not pending yet", () => {
  const r = run([row("B", "30/11/2026", 10, 9, 0), row("B", "30/12/2026", 10, 0, 6), row("B", "31/12/2026", 3, 1, 0), row("C", "30/12/2026", 6, 0, 0), row("D", "02/01/2027", 2, 2, 0)]);
  assert.equal(r["pending-month"].title, "10 activities pending in Dec"); assert.deepEqual(r["pending-month"].people.map((p) => p.name), ["C", "B"]);
  assert.equal(r["pending-old"].people[0].note, "1 pending"); assert.equal(r["pending-yesterday"].title, "10 activities of yesterday are not done");
  assert.equal(r["due-today"].people[0].note, "2 of 3 left"); assert.equal(r["nothing-done"].people[0].name, "C"); assert.equal(r["mostly-late"].people[0].note, "100% late");
  assert.equal(r["score-down"].people[0].note, "-10 to -70"); assert.equal(r["low-score"].people[0].name, "C"); assert.equal(r.early.people[0].note, "2 done early");
});

test("an old sync is a mistake to look at", () => {
  assert.equal(run(good, { syncedAt: new Date(2026, 11, 28, 10) }).sync.title, "The sheet was not synced for 3 days");
  assert.equal(run(good).sync, undefined);
});
