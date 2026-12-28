// Settings of the Correction page (task requests). Converted from the Apps Script "Task Requests" app.
export const config = {
  spreadsheetId: process.env.CORRECTION_SHEET_ID || "1QzAaYWwKsvK6G5e6M2FroLELTW6mKFqA-29hsWtMQMY",
  tab: "Tasks",
  transferSpreadsheetId: process.env.CORRECTION_TRANSFER_SHEET_ID || "1uP0UYGxZpzeffwvHKcFEfZZiIeWVdUHkliWbUCpdRC8",
  transferTab: "Transfer-Batch Size",
  // Usernames that may delete, with commas between them. Empty = everyone who can log in, as in the old app.
  admins: (process.env.CORRECTION_ADMINS || "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean),
  pageSize: 25, maxFileMb: 10, defaultStatus: "Pending",
  snapshotMs: 5000,          // the list and the form ask for the same rows at the same time
  mastersMs: 10 * 60_000,
  callsPerMinute: 90,        // for one person
  fileTypes: {
    pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", xls: "application/vnd.ms-excel",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", csv: "text/csv", doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", txt: "text/plain",
  },
  maxLength: { C: 100, D: 60, G: 500, H: 5000, L: 1000, W: 1000 },
  hiddenOptions: { J: ["doer"], M: ["doer"], P: ["status"] }, // heading words inside the dropdown lists
};
export const HEADER_ROW = 2, FIRST_ROW = 3, LAST_COL = 17;
export const LETTERS = "ABCDEFGHIJKLMNOPQ".split("");
export const COL = Object.fromEntries(LETTERS.map((l, i) => [l, i])); // from 0
export const DROPDOWNS = ["E", "F", "J", "M", "P"], DATES = ["B", "K", "N", "O"];
export const FORM = ["C", "D", "E", "F", "G", "H", "J", "K", "L", "M", "N", "P"], REQUIRED = ["C", "E", "F", "H", "J", "M", "P"];
export const EXTRA = { W: "Todays Work", X: "Deleted" }; // optional columns after Q, found by their heading
export const EXPECTED = ["request id", "timestamp", "assigned by", "dept", "request type", "priority", "system name", "description for your request", "attachment", "assign to",
  "expected completion date", "remark", "doer", "plan date to start", "completion date", "status", "notes"];
