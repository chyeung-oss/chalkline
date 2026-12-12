export type MarkPart = "A1" | "A2" | "A3";

export interface PrintStudent {
  name: string;
  className: string;
  classNumber: number;
  a1: number | null;
  a2: number | null;
  a3: number | null;
  papers: (string | number | null)[];
}

export interface PrintClass {
  name: string;
  term: string;
  paperTitles: string[];
  students: PrintStudent[];
}

const MARK_HEADERS: { part: MarkPart; key: "a1" | "a2" | "a3"; header: string }[] = [
  { part: "A1", key: "a1", header: "A1 Score out of 200" },
  { part: "A2", key: "a2", header: "A2 score out of 200" },
  { part: "A3", key: "a3", header: "A3 score out of 200" },
];

type Cell = { text: string } | { number: number; decimal?: boolean } | { blank: true };

function xml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function columnName(index: number): string {
  let n = index + 1;
  let name = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    name = String.fromCharCode(65 + rem) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

function crc32(bytes: Uint8Array): number {
  let crc = ~0;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i] ?? 0;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return ~crc >>> 0;
}

function zipStored(files: { name: string; data: Uint8Array }[]): Uint8Array {
  const local: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const file of files) {
    const name = new TextEncoder().encode(file.name);
    const crc = crc32(file.data);
    const header = new Uint8Array(30 + name.length);
    const view = new DataView(header.buffer);
    view.setUint32(0, 0x04034b50, true);
    view.setUint16(4, 20, true);
    view.setUint16(8, 0, true);
    view.setUint32(14, crc, true);
    view.setUint32(18, file.data.length, true);
    view.setUint32(22, file.data.length, true);
    view.setUint16(26, name.length, true);
    header.set(name, 30);
    local.push(header, file.data);
    const dir = new Uint8Array(46 + name.length);
    const dirView = new DataView(dir.buffer);
    dirView.setUint32(0, 0x02014b50, true);
    dirView.setUint16(4, 20, true);
    dirView.setUint16(6, 20, true);
    dirView.setUint32(16, crc, true);
    dirView.setUint32(20, file.data.length, true);
    dirView.setUint32(24, file.data.length, true);
    dirView.setUint16(28, name.length, true);
    dirView.setUint32(42, offset, true);
    dir.set(name, 46);
    central.push(dir);
    offset += header.length + file.data.length;
  }
  const centralSize = central.reduce((sum, part) => sum + part.length, 0);
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  endView.setUint32(0, 0x06054b50, true);
  endView.setUint16(8, files.length, true);
  endView.setUint16(10, files.length, true);
  endView.setUint32(12, centralSize, true);
  endView.setUint32(16, offset, true);
  const parts = [...local, ...central, end];
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

function cleanSheet(value: string): string {
  return value.replace(/[:\\/?*[\]]/g, "").replace(/\s+/g, " ").trim();
}

/** Marks sheet is the class and term, such as S4A T1. The paper sheet adds " scores". */
export function printSheetNames(className: string, term: string): { marks: string; scores: string } {
  const base = cleanSheet(`${className} ${term}`) || "Class";
  return { marks: base.slice(0, 31), scores: `${base} scores`.slice(0, 31) };
}

function takeName(wanted: string, used: Set<string>): string {
  const base = wanted.slice(0, 31) || "Sheet";
  if (!used.has(base)) {
    used.add(base);
    return base;
  }
  for (let n = 2; n < 100; n++) {
    const suffix = ` ${n}`;
    const next = `${base.slice(0, 31 - suffix.length).trim()}${suffix}`;
    if (!used.has(next)) {
      used.add(next);
      return next;
    }
  }
  used.add(base);
  return base;
}

function uniqueTitles(titles: readonly string[]): string[] {
  const seen = new Map<string, number>();
  return titles.map((title) => {
    const count = seen.get(title) ?? 0;
    seen.set(title, count + 1);
    return count === 0 ? title : `${title} (${count + 1})`;
  });
}

function markCell(value: number | null): Cell {
  if (value == null || !Number.isFinite(value)) return { blank: true };
  return { number: Number(value.toFixed(1)), decimal: true };
}

function paperCell(value: string | number | null): Cell {
  if (value == null || value === "") return { blank: true };
  if (typeof value === "number" && Number.isFinite(value)) return { number: value, decimal: !Number.isInteger(value) };
  return { text: String(value) };
}

function marksRows(klass: PrintClass, parts: readonly MarkPart[]): Cell[][] {
  const chosen = MARK_HEADERS.filter((item) => parts.includes(item.part));
  const header: Cell[] = [
    { text: "Name" },
    { text: "Class" },
    { text: "Class number" },
    ...chosen.map((item) => ({ text: item.header })),
  ];
  const body = klass.students.map((student) => [
    { text: student.name },
    { text: student.className },
    { number: student.classNumber },
    ...chosen.map((item) => markCell(student[item.key])),
  ] as Cell[]);
  return [header, ...body];
}

function scoreRows(klass: PrintClass): Cell[][] {
  const titles = uniqueTitles(klass.paperTitles);
  const header: Cell[] = [{ text: "Name" }, { text: "Class" }, { text: "Class number" }, ...titles.map((title) => ({ text: title }))];
  const body = klass.students.map((student) => [
    { text: student.name },
    { text: student.className },
    { number: student.classNumber },
    ...titles.map((_, index) => paperCell(student.papers[index] ?? null)),
  ] as Cell[]);
  return [header, ...body];
}

function worksheet(rows: Cell[][]): string {
  const width = rows.reduce((max, row) => Math.max(max, row.length), 1);
  const body = rows.map((cells, rowIndex) => {
    const rendered = cells.map((cell, index) => {
      const ref = `${columnName(index)}${rowIndex + 1}`;
      if ("text" in cell) return `<c r="${ref}" t="inlineStr"><is><t>${xml(cell.text)}</t></is></c>`;
      if ("number" in cell) return `<c r="${ref}"${cell.decimal ? ' s="1"' : ""}><v>${cell.number}</v></c>`;
      return "";
    }).join("");
    return `<row r="${rowIndex + 1}">${rendered}</row>`;
  }).join("");
  const last = `${columnName(width - 1)}${Math.max(rows.length, 1)}`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:${last}"/><sheetData>${body}</sheetData></worksheet>`;
}

/** One workbook. Each class has a marks sheet and a paper-score sheet. Unchecked parts are left out. */
export function marksWorkbook(classes: readonly PrintClass[], parts: readonly MarkPart[]): Uint8Array {
  const used = new Set<string>();
  const sheets = classes.flatMap((klass) => {
    const names = printSheetNames(klass.name, klass.term);
    return [
      { name: takeName(names.marks, used), rows: marksRows(klass, parts) },
      { name: takeName(names.scores, used), rows: scoreRows(klass) },
    ];
  });
  const written = sheets.length > 0 ? sheets : [{ name: "Marks", rows: [[{ text: "Name" }, { text: "Class" }, { text: "Class number" }]] }];
  const text = (value: string) => new TextEncoder().encode(value);
  const styleId = written.length + 1;
  const overrides = written.map((_, index) => `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("");
  const sheetTags = written.map((sheet, index) => `<sheet name="${xml(sheet.name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`).join("");
  const rels = [
    ...written.map((_, index) => `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`),
    `<Relationship Id="rId${styleId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`,
  ].join("");
  return zipStored([
    { name: "[Content_Types].xml", data: text(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${overrides}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`) },
    { name: "_rels/.rels", data: text(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`) },
    { name: "xl/workbook.xml", data: text(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheetTags}</sheets></workbook>`) },
    { name: "xl/_rels/workbook.xml.rels", data: text(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}</Relationships>`) },
    { name: "xl/styles.xml", data: text(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="0.0"/></numFmts><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>`) },
    ...written.map((sheet, index) => ({ name: `xl/worksheets/sheet${index + 1}.xml`, data: text(worksheet(sheet.rows)) })),
  ]);
}
