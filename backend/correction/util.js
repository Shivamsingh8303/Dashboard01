// Text, dates and form checks. Nothing here talks to Google.
import crypto from "node:crypto";
import { COL, config, DROPDOWNS, FIRST_ROW, FORM, LETTERS, REQUIRED } from "./config.js";

export class UserError extends Error { // its message may be shown on the page
  constructor(message, fields, detail) { super(message); this.fields = fields || null; this.detail = detail || ""; }
}
export const clean = (v) => (v == null ? "" : String(v).replace(/\s+/g, " ").trim());
export const norm = (v) => clean(v).toLowerCase();
export const key = (v) => String(v ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
export const number = (v) => { const n = parseFloat(String(v ?? "").replace(/,/g, "")); return Number.isNaN(n) ? 0 : n; };

/* Dates in the sheet are day numbers: 25569 is 01/01/1970. The sheet uses Indian time. */
const two = (n) => String(n).padStart(2, "0");
export const isDay = (v) => typeof v === "number" && v >= 36526 && v < 73051; // years 2000 to 2099
export function dayText(v, withTime = false) {
  if (!isDay(v)) return clean(v);
  const d = new Date(Math.round((v - 25569) * 86400) * 1000), day = `${two(d.getUTCDate())}/${two(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
  return withTime ? `${day} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())}` : day;
}
export const nowSerial = (now = Date.now()) => Math.floor((now + 19800_000) / 1000) / 86400 + 25569;
export function parseDay(text) { // yyyy-mm-dd -> day number, or null
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!m) return null;
  const t = Date.UTC(+m[1], m[2] - 1, +m[3]), d = new Date(t);
  return +m[1] < 2020 || +m[1] > 2099 || d.getUTCMonth() !== m[2] - 1 || d.getUTCDate() !== +m[3] ? null : t / 86400_000 + 25569;
}
export const isoDay = (text) => { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?!\d)/.exec(text); return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : ""; };

// B to M and O to Q are empty. N is not looked at: it holds the plan date formula.
export const isFree = (v) => LETTERS.every((l, i) => l === "A" || l === "N" || String(v[i] ?? "").trim() === "");
export const isDeleted = (v, extra) => extra.X >= 0 && norm(v[extra.X]) === "yes";
export function nextId(rows) {
  let top = 0;
  for (const v of rows) { const m = /^R-(\d+)$/i.exec(clean(v[0])); if (m) top = Math.max(top, +m[1]); }
  return `R-${top + 1}`;
}
export function freeRow(rows) {
  const i = rows.findIndex((v) => clean(v[0]) && isFree(v));
  return i < 0 ? null : { row: FIRST_ROW + i, id: clean(rows[i][0]) };
}

export function suggestions(rows, col, capitals) { // most used first, in the most used spelling
  const groups = new Map();
  for (const v of rows) {
    let text = clean(v[col]);
    if (!text) continue;
    if (capitals) text = text.toUpperCase();
    const k = text.toLowerCase(), g = groups.get(k) || { total: 0, names: new Map() };
    g.total++; g.names.set(text, (g.names.get(text) || 0) + 1); groups.set(k, g);
  }
  return [...groups.values()].sort((a, b) => b.total - a.total).map((g) => [...g.names].reduce((a, b) => (b[1] > a[1] ? b : a))[0]);
}

export function checkValues(input, options, letters) {
  const values = {}, problems = {};
  for (const l of letters) {
    const given = input[l] == null ? "" : String(input[l]);
    values[l] = "";
    if (DROPDOWNS.includes(l)) {
      const hit = options[l].find((o) => norm(o) === norm(given));
      if (hit) values[l] = hit; else if (norm(given)) problems[l] = "This option is no longer in the sheet. Choose another one.";
    } else if (l === "K" || l === "N") {
      const day = given.trim() ? parseDay(given.trim()) : "";
      if (day) values[l] = day; else if (given.trim()) problems[l] = "This date is not correct. Choose a date between 2020 and 2099.";
    } else {
      let text = given.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim();
      if (!"HLW".includes(l)) text = text.replace(/\s+/g, " ");
      if (l === "D") text = text.toUpperCase();
      if (text.length > config.maxLength[l]) problems[l] = `This text is too long. Use ${config.maxLength[l]} characters or less.`;
      values[l] = text;
    }
    if (REQUIRED.includes(l) && !values[l] && !problems[l]) problems[l] = DROPDOWNS.includes(l) ? "Choose an option." : "Fill in this field.";
  }
  return { values, problems };
}

export function checkFile(input) {
  const name = String(input.name || "").replace(/[\\/:*?"<>|\u0000-\u001F]/g, " ").replace(/\s+/g, " ").trim().slice(-150);
  const ending = (/\.([a-z0-9]+)$/i.exec(name)?.[1] || "").toLowerCase(), max = config.maxFileMb * 1024 * 1024;
  if (!Object.hasOwn(config.fileTypes, ending)) throw new UserError("This file type is not allowed. Use PDF, JPG, PNG, WEBP, XLS, XLSX, CSV, DOC, DOCX or TXT.");
  const data = String(input.data || ""), big = `This file is larger than ${config.maxFileMb} MB. Choose a smaller file.`;
  if (data.length > Math.ceil(max / 3) * 4) throw new UserError(big);
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(data)) throw new UserError("The file could not be read. Choose it again.");
  const bytes = Buffer.from(data, "base64");
  if (!bytes.length) throw new UserError("This file is empty. Choose another file.");
  if (bytes.length > max) throw new UserError(big);
  if (bytes[0] === 77 && bytes[1] === 90) throw new UserError("This file is a program, not a document. Choose another file."); // "MZ"
  return { name, type: config.fileTypes[ending], bytes };
}

export function checkForm(form, options) {
  if (!form || typeof form !== "object" || !form.values || typeof form.values !== "object" || !/^[A-Za-z0-9-]{16,64}$/.test(String(form.token || ""))) throw new UserError("The form did not arrive correctly. Refresh the page and try again.");
  const { values, problems } = checkValues(form.values, options, FORM);
  let file = null;
  if (form.file) try { file = checkFile(form.file); } catch (e) { if (!(e instanceof UserError)) throw e; problems.I = e.message; }
  if (Object.keys(problems).length) throw new UserError("Some fields need your attention. Correct them and save again.", problems);
  const print = crypto.createHash("sha256").update(JSON.stringify([LETTERS.map((l) => String(form.values[l] ?? "")), file && [file.name, file.bytes.length]])).digest("hex");
  return { token: String(form.token), values, file, print };
}
export { COL };
