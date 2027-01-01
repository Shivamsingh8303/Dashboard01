// Reads the dashboard rows from MongoDB. Used by /getData and by the AI assistant,
// so both always start from the same data.

import { COUNTED } from "./employeeStatus.js";

// Turn a raw "From" value into a clean DD/MM/YYYY string. Never use the
// "Date" column (it was just a day-count 1,2,3...). Returns "" if unusable.
// Takes the VALUE (not the doc) — the $project stage already extracted it.
function cleanDate(v) {
  if (v == null || v === "") return "";
  // Already a JS Date (Mongo ISODate)
  if (v instanceof Date) {
    if (isNaN(v)) return "";
    const dd = String(v.getDate()).padStart(2, "0");
    const mm = String(v.getMonth() + 1).padStart(2, "0");
    return `${dd}/${mm}/${v.getFullYear()}`;
  }
  const s = String(v).trim();
  // DD/MM/YYYY or DD-MM-YYYY already good
  if (/^\d{1,2}[/-]\d{1,2}[/-]\d{4}$/.test(s)) return s.replace(/-/g, "/");
  // ISO "2024-04-01..." -> DD/MM/YYYY
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return `${iso[3].padStart(2, "0")}/${iso[2].padStart(2, "0")}/${iso[1]}`;
  return s; // leave as-is; frontend parseDate will validate
}

const num = (field) => ({ $convert: { input: field, to: "double", onError: 0, onNull: 0 } });

// One-letter names keep the transfer from MongoDB small; the real names are restored below.
const FIELDS = {
  a: ["date", "$From"], b: ["name", "$Person Name"], c: ["dept", "$Department"],
  d: ["planned", num("$Total TODAY Activities (Planned)")], e: ["actual", num("$TOTAL Activities done (Actual)")],
  f: ["late", num("$Activities Late Done")], g: ["onTime", num("$Activities done -On time")],
  h: ["pending", num("$PENDING ACTIVITES")], i: ["score", num("$SCORING")],
  j: ["week", "$Week"], k: ["monthYear", "$Month & Year"], l: ["quarter", "$Quarter"],
  m: ["active", "$ACTIVE / NOT ACTIVE"], n: ["year", "$Year"],
};

// match: which rows count, see employeeStatus.js. Without it INACTIVE / NOT ACTIVE people are skipped.
// Yields the rows one by one, so the whole table is never held twice in memory.
export async function* readScoreRows(collection, match = COUNTED) {
  const MATCH = { $match: match };
  // The sheet link is the same on every row of a person, so fetch it once per person.
  const links = await collection.aggregate([MATCH, { $match: { Link: { $nin: [null, ""] } } }, { $group: { _id: "$Person Name", link: { $first: "$Link" } } }]).toArray();
  const linkOf = new Map(links.map((x) => [x._id, x.link]));
  const cursor = collection.aggregate([MATCH, { $project: { _id: 0, ...Object.fromEntries(Object.entries(FIELDS).map(([k, [, v]]) => [k, v])) } }],
    { allowDiskUse: true, batchSize: 5000 });
  for await (const r of cursor) {
    const o = {};
    for (const k in FIELDS) if (k in r) o[FIELDS[k][0]] = r[k];
    o.date = cleanDate(o.date);
    o.link = linkOf.get(o.name) ?? null;
    yield o;
  }
}
