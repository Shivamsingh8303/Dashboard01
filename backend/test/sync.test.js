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
      insertOne: async (d) => { cols[n].push(d); }, rename: async (to) => { cols[to] = cols[n]; delete cols[n]; },
      find: () => ({ sort: () => ({ limit: () => ({ next: async () => cols[n].at(-1) || null }) }) }),
    }),
  };
  s.sync = () => syncSheetToMongo({ db: () => db }, { sheets: s.sheets, log: () => {} });
  return s;
}

test("writes the active rows once, and again only when the sheet changed", async () => {
  const s = setup(), first = await s.sync();
  assert.deepEqual([s.cols.scoring.length, first.unchanged, Object.keys(s.cols).sort()], [2, undefined, ["scoring", "sync_logs"]]);
  const again = await s.sync();
  assert.deepEqual([again.unchanged, again.changedAt, s.names.size, s.cols.sync_logs.length], [true, first.changedAt, 1, 2]);
  s.values[3][0] = "3";
  assert.equal((await s.sync()).unchanged, undefined); assert.equal(s.cols.scoring[1].Date, "3");
  s.cols.scoring.pop(); // somebody deleted rows in the database
  assert.equal((await s.sync()).unchanged, undefined); assert.equal(s.cols.scoring.length, 2);
});

test("two syncs at the same time do not mix; a failed one leaves the old data", async () => {
  const s = setup();
  await Promise.all([s.sync(), s.sync()]);
  assert.equal(s.names.size, 2); assert.equal(s.cols.scoring.length, 2);
  s.values.push(["4", "Asha", "Active", ""]); s.fail = true;
  await assert.rejects(s.sync(), /no space/);
  assert.equal(s.cols.scoring.length, 2); assert.deepEqual(Object.keys(s.cols).sort(), ["scoring", "sync_logs"]);
});
