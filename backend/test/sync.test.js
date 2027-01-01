import test from "node:test";
import assert from "node:assert/strict";
import { syncSheetToMongo } from "../sheetSync.js";

function setup() {
  const cols = { scoring: [], sync_logs: [], scoring_tmp: [{ left: 1 }] }, s = { cols, values: [["Date", "PERSON NAME", "ACTIVE", "LINK"], ["1", "Asha", "Active", ""], ["1", "Ravi", "Not Active", ""], ["2", "Asha", "Active", ""]], names: new Set() };
  s.sheets = { spreadsheets: { get: async () => ({ data: {} }), values: { get: async () => ({ data: { values: s.values } }) } } };
  const db = {
    listCollections: ({ name }) => ({ toArray: async () => Object.keys(cols).filter((n) => name.test(n)).map((n) => ({ name: n })) }),
    collection: (n) => ({
      drop: async () => { delete cols[n]; }, createIndex: async () => {}, countDocuments: async () => (cols[n] || []).length,
      insertMany: async (d) => { s.names.add(n); if (s.fail) throw new Error("no space"); await new Promise((r) => setTimeout(r, 5)); (cols[n] ||= []).push(...d); },
      replaceOne: async (q, d) => { s.list = d.people; },
      insertOne: async (d) => { cols[n].push(d); }, rename: async (to) => { cols[to] = cols[n]; delete cols[n]; },
      find: () => ({ sort: () => ({ limit: () => ({ next: async () => cols[n].at(-1) || null }) }) }),
    }),
  };
  s.sync = () => syncSheetToMongo({ db: () => db }, { sheets: s.sheets, log: () => {} });
  return s;
}

test("writes every row once, and again only when the sheet changed", async () => {
  const s = setup(), first = await s.sync();
  assert.deepEqual([s.cols.scoring.length, first.rows, first.unchanged, Object.keys(s.cols).sort()], [3, 2, undefined, ["scoring", "sync_logs"]]);
  const again = await s.sync();
  assert.deepEqual([again.unchanged, again.changedAt, s.names.size, s.cols.sync_logs.length], [true, first.changedAt, 1, 2]);
  s.values[3][0] = "3";
  assert.equal((await s.sync()).unchanged, undefined); assert.equal(s.cols.scoring[2].Date, "3");
  s.cols.scoring.pop(); // somebody deleted rows in the database
  assert.equal((await s.sync()).unchanged, undefined); assert.equal(s.cols.scoring.length, 3);
});

test("the list of doers has everybody of both tabs, with the status of the sheet", async () => {
  const s = setup(), cell = (v) => ({ formattedValue: v });
  s.sheets.spreadsheets.get = async () => ({ data: { sheets: [{ data: [{ rowData: [["MIS", "Active", "Asha"], ["Not Found", "Inactive", "Zed"], ["MIS", "Active", "ASHA"]].map((r) => ({ values: r.map(cell) })) }] }] } });
  await s.sync();
  assert.deepEqual(s.list.map((p) => [p.name, p.sheet, p.days]), [["Asha", "Active", 2], ["Ravi", "Inactive", 1], ["Zed", "Inactive", 0]]); assert.equal(s.list[2].dept, "");
});

test("two syncs at the same time do not mix; a failed one leaves the old data", async () => {
  const s = setup();
  await Promise.all([s.sync(), s.sync()]);
  assert.equal(s.names.size, 2); assert.equal(s.cols.scoring.length, 3);
  s.values.push(["4", "Asha", "Active", ""]); s.fail = true;
  await assert.rejects(s.sync(), /no space/);
  assert.equal(s.cols.scoring.length, 3); assert.deepEqual(Object.keys(s.cols).sort(), ["scoring", "sync_logs"]);
});
