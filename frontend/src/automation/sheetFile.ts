/** Excel and CSV files. The libraries load only when someone uses them. */

/** The first sheet of a file as rows of text. */
export const readTable = async (file: File): Promise<string[][]> => (await readSheets(file))[0] ?? [];

/** Every sheet of a file as rows of text. A CSV file has one. */
export async function readSheets(file: File): Promise<string[][][]> {
  if (/\.xls$/i.test(file.name)) throw new Error("This is an old Excel file. Open it in Excel, save it as .xlsx or CSV, and choose that one.");
  if (/\.(csv|txt)$/i.test(file.name)) {
    const { default: Papa } = await import("papaparse");
    return new Promise((done, failed) => Papa.parse<string[]>(file, { skipEmptyLines: "greedy", complete: (r) => done([r.data]), error: failed }));
  }
  const { default: readExcel } = await import("read-excel-file/browser");
  const sheets = await readExcel(file).catch(() => { throw new Error("This file cannot be read. Choose an Excel file (.xlsx) or a CSV file."); });
  return sheets.map(({ data }) => data.map((row) => row.map(cellText)).filter((row) => row.some(Boolean)));
}

function cellText(value: unknown): string {
  if (value === null || value === undefined) return "";
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value).trim();
}

/** Saves rows as an Excel file on this computer. */
export async function saveExcel(name: string, headings: string[], rows: (string | number)[][]) {
  const { default: write } = await import("write-excel-file/browser");
  const top = headings.map((value) => ({ value, fontWeight: "bold" as const }));
  const widths = headings.map((h, i) => ({ width: Math.min(45, Math.max(h.length, ...rows.slice(0, 500).map((r) => String(r[i] ?? "").length)) + 2) }));
  await write([top, ...rows], { columns: widths, stickyRowsCount: 1 }).toFile(`${name.replace(/[\\/:*?"<>|]/g, " ").trim()}.xlsx`);
}
