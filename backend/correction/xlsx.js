// A small Excel writer: one sheet, a title, a coloured heading row, bold lines and column widths.
import zlib from "node:zlib";
import { UserError } from "./util.js";
import { letterOf } from "./sheet.js";

const esc = (s) => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main", REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships", PKG = "http://schemas.openxmlformats.org/package/2006";

export function zip(files) {
  const parts = [], central = [];
  let at = 0;
  for (const [name, text] of files) {
    const raw = Buffer.from(text), body = zlib.deflateRawSync(raw), n = Buffer.from(name), h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(8, 8); h.writeUInt16LE(0x21, 12);
    h.writeUInt32LE(zlib.crc32(raw), 14); h.writeUInt32LE(body.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); h.copy(c, 6, 4, 30); c.writeUInt32LE(at, 42);
    parts.push(h, n, body); central.push(c, n); at += 30 + n.length + body.length;
  }
  const dir = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, dir, end]);
}

export function reportXlsx(report) {
  const width = Array.isArray(report?.head) ? report.head.length : 0;
  if (!width || width > 20 || !Array.isArray(report.rows) || !report.rows.length) throw new UserError("There is no data to export. Make the report first.");
  if (report.rows.length > 5000) throw new UserError("This report is too long to export. Choose a shorter period.");
  const bold = new Set(Array.isArray(report.bold) ? report.bold : []);
  const line = (list, n, style) => `<row r="${n}">${Array.from({ length: width }, (_, i) => {
    const v = list[i], ref = `${letterOf(i)}${n}`;
    if (typeof v === "number" && Number.isFinite(v)) return `<c r="${ref}" s="${style}"><v>${v}</v></c>`;
    const t = esc(String(v ?? "").slice(0, 5000)); // stored as text, so nothing can run as a formula
    return `<c r="${ref}" s="${style}"${t ? ` t="inlineStr"><is><t xml:space="preserve">${t}</t></is></c>` : "/>"}`;
  }).join("")}</row>`;
  const rows = [line([report.title], 1, 1), line([report.subtitle], 2, 0), line(report.head, 4, 2), ...report.rows.map((r, i) => line(Array.isArray(r) ? r : [], i + 5, bold.has(i) ? 4 : 3))];
  const cols = Array.from({ length: width }, (_, i) => { const w = Number(report.widths?.[i]); return `<col min="${i + 1}" max="${i + 1}" width="${w > 0 ? Math.min(w, 600) / 7 : 14}" customWidth="1"/>`; }).join("");
  const fill = (c) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${c}"/></patternFill></fill>`, xf = (font, f, wrap) => `<xf numFmtId="0" fontId="${font}" fillId="${f}" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="top"${wrap ? ' wrapText="1"' : ""}/></xf>`;
  const data = zip([
    ["[Content_Types].xml", `${HEAD}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
    ["_rels/.rels", `${HEAD}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets><sheet name="Report" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", `${HEAD}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${REL}/styles" Target="styles.xml"/></Relationships>`],
    ["xl/styles.xml", `${HEAD}<styleSheet xmlns="${MAIN}"><fonts count="4"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="13"/><name val="Arial"/></font><font><b/><sz val="10"/><color rgb="FFFAF6EC"/><name val="Arial"/></font><font><b/><sz val="10"/><name val="Arial"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fill("0C343D")}${fill("F2ECDD")}</fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5">${xf(0, 0)}${xf(1, 0)}${xf(2, 2, 1)}${xf(0, 0, 1)}${xf(3, 3, 1)}</cellXfs></styleSheet>`],
    ["xl/worksheets/sheet1.xml", `${HEAD}<worksheet xmlns="${MAIN}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${rows.join("")}</sheetData></worksheet>`],
  ]);
  return { name: `${String(report.name || "report").replace(/[^\w -]/g, "").slice(0, 80)}.xlsx`, type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", data: data.toString("base64") };
}
