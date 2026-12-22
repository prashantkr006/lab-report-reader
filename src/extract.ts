import { toLines, union, type Cell, type Line } from "./layout";
import type { Box, Field, PageText, Report, Row } from "./types";
import { findUnit, outsideLimit, parseResult, sameUnit } from "./values";

type Role = "test" | "result" | "unit" | "limit" | "status" | "other" | "unknown";

/** What each column heading means. First match wins, so the order matters. */
const HEADINGS: [Role, RegExp][] = [
  ["test", /^(result name|test (description|item|name|parameter))$/i],
  ["other", /^(lod|loq|mdl|rl|.*\bmethod|method .*|references?|.*\bdate|analyzed|technique|instrument|uncertainty|cas|loc\.?|lab id|notes?|qualifier)\b/i],
  ["unit", /^(units?( of measure)?|uom)$/i],
  ["status", /^(status|p\s*\/\s*f|pass\s*\/\s*fail|conclusion|evaluation|disposition|compliance)$/i],
  ["limit", /^(.*\blimits?|(label )?claim|tolerances?|(.*\bspecifications?)|specs?\.?|acceptance criteria|action level|(max|maximum|acceptable|allowable)\b.*|requirements?|criteria)$/i],
  ["result", /^(test |lab |analytical |mean )?(results?|findings?|found|amount|value|concentration|measured)\b/i],
  ["test", /^(tests?|analytes?|parameters?|compounds?|analys[ie]s|assays?|elements?|(quality )?characteristics?|organisms?|attributes?|contaminants?|items?|metals?|ingredients?|nutrients?|analytical details)$/i],
];

const LOT = /^(batch\s*\/\s*lot|lot\s*\/\s*batch|lot|batch)\s*(number|no\.?|id|code|#)?\s*[:#]?\s*(.*)$/i;
/** Best label first: a plain "Description" is only used when nothing better exists. */
const PRODUCTS = [
  /^(product|sample|item)\s+name\s*:?\s*(.*)$/i,
  /^(product|sample|item)(\s+description)?\s*(?::\s*(?=\S)|:?$)(.*)$/i,
  /^(description|desc\.?\s*1?)\s*(?::\s*(?=\S)|:?$)(.*)$/i,
];
const NOTES = /^(nd|loq|lod|note|notes|comments?|approved|reviewed|tested|page \d|end of|authorized|signature|this report)\b/i;

const role = (text: string): Role =>
  HEADINGS.find(([, re]) => re.test(text.replace(/\(.*?\)/g, "").replace(/[\s\d*†‡]+$/, "").trim()))?.[0] ?? "unknown";

interface Column extends Box { role: Role; unit: string; name: string }
interface Table { cols: Column[]; lines: Line[] }

const box = (b: Box): Box => ({ x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1 });
const overlaps = (a: Box, b: Box) => Math.min(a.x1, b.x1) > Math.max(a.x0, b.x0);
const isValue = (text: string) => { const p = parseResult(text); return p.ok && !!p.result; };

/** Reads one line as a table heading: it must name a result and a test, limit or unit. */
function readHeader(cells: Cell[], partial = false): Column[] | null {
  if (cells.length < 2) return null;
  const cols: Column[] = cells.map((c) => ({ ...box(c), name: c.text, role: role(c.text), unit: findUnit([...c.text.matchAll(/\((.*?)\)/g)].map((m) => m[1]).join(" ")) }));
  const has = (r: Role) => cols.some((c) => c.role === r);
  if (!has("result") || !(has("test") || has("limit") || has("unit"))) return null;
  // Some labs leave the first heading blank or use a name we do not know.
  if (!has("test")) {
    if (cols[0]!.role === "unknown") cols[0]!.role = "test";
    else if (!partial) return null;
  }
  // "Amount" next to "Result" means the second one only says pass or fail.
  const amounts = cols.filter((c) => c.role === "result" && !/^results?$/i.test(c.name));
  if (amounts.length && amounts.every((c) => /^(amount|found|findings|concentration|measured|value)/i.test(c.name))) {
    for (const c of cols) if (c.role === "result" && !amounts.includes(c)) c.role = "status";
  }
  return cols;
}

/** Headings often run over two or three lines, so nearby lines are folded into the first one. */
function headerAt(lines: Line[], i: number): { cols: Column[]; from: number; to: number } | null {
  const seed = lines[i]!;
  if (!readHeader(seed.cells, true)) return null; // the test heading may be on a line close by
  let cells: Cell[] = seed.cells.map((c) => ({ ...c }));
  let from = i, to = i;
  const height = seed.y1 - seed.y0;
  const fold = (line: Line | undefined, near: Box): boolean => {
    if (!line || line.page !== seed.page || Math.max(line.y0 - near.y1, near.y0 - line.y1) > height * 0.35) return false;
    if (line.cells.some((c) => isValue(c.text) || c.text.length > 40)) return false;
    // A single centred line above a table is its title, unless it sits over one column only.
    const hits = line.cells.map((c) => cells.filter((h) => overlaps(c, h)));
    if (hits.some((h) => h.length > 1)) return false;
    if (line.cells.length === 1 && !hits[0]!.length && line.y1 <= near.y0 + height * 0.3) return false;
    line.cells.forEach((c, n) => {
      const h = hits[n]![0];
      if (h) Object.assign(h, { text: c.y0 < h.y0 ? `${c.text} ${h.text}` : `${h.text} ${c.text}` }, union(h, c));
      else cells.push({ ...c });
    });
    cells.sort((a, b) => a.x0 - b.x0);
    return true;
  };
  while (from > 0 && i - from < 3 && fold(lines[from - 1], lines[from]!)) from--;
  while (to - i < 3 && fold(lines[to + 1], lines[to]!)) to++;
  const cols = readHeader(cells);
  if (cols) return { cols, from, to };
  const alone = readHeader(seed.cells);
  return alone && { cols: alone, from: i, to: i };
}

function columnFor(cell: Cell, cols: Column[]): number {
  let best = 0, bestScore = -Infinity;
  cols.forEach((c, i) => {
    const overlap = Math.min(cell.x1, c.x1) - Math.max(cell.x0, c.x0);
    const score = overlap > 0 ? overlap - Math.abs(cell.x0 - c.x0) * 0.1 : overlap - 1;
    if (score > bestScore) { bestScore = score; best = i; }
  });
  return best;
}

function toCells(line: Line, cols: Column[]): string[] {
  const cells = cols.map(() => "");
  for (const c of line.cells) { const i = columnFor(c, cols); cells[i] = cells[i] ? `${cells[i]} ${c.text}` : c.text; }
  return cells;
}

export function extract(pages: PageText[]): Report {
  const lines = pages.flatMap(toLines);
  const warnings: string[] = [];
  if (!lines.length) {
    return { product: null, lot: null, rows: [], warnings: ["This PDF has no text in it. It is probably a scan or a photo, and this version cannot read those."] };
  }
  const blank = pages.filter((p) => !p.items.some((i) => i.text.trim())).map((p) => p.page);
  if (blank.length) warnings.push(`No text on page ${blank.join(", ")}. If that page is a scan, its results are missing here.`);

  const rows = findTables(lines, warnings).flatMap(readRows);
  if (!rows.length) rows.push(...readSentences(lines));
  if (!rows.length) warnings.push("No results table was found in this PDF.");

  const lots = findFields(lines, LOT);
  const product = PRODUCTS.map((re) => findFields(lines, re)[0]).find(Boolean) ?? null;
  const distinct = [...new Set(lots.map((l) => l.value))];
  if (!lots.length) warnings.push("No lot number was found.");
  if (distinct.length > 1) warnings.push(`More than one lot number was found (${distinct.join(", ")}). Check which results belong to which lot.`);
  if (!product) warnings.push("No product name was found.");
  return { product, lot: lots[0] ?? null, rows, warnings };
}

/** Finds each heading and the lines below it that belong to its table. */
function findTables(lines: Line[], warnings: string[]): Table[] {
  const headers = new Map<number, { cols: Column[]; to: number }>();
  const inHeader = new Set<number>();
  for (let i = 0; i < lines.length; i++) {
    const h = headerAt(lines, i);
    if (!h || inHeader.has(h.from)) continue;
    headers.set(h.from, h);
    for (let n = h.from; n <= h.to; n++) inHeader.add(n);
    i = h.to;
  }

  // Better to say a table may be missing than to leave it out quietly.
  lines.forEach((l, i) => {
    if (!inHeader.has(i) && l.cells.length > 1 && l.text.length < 120 && /\bresults?\b/i.test(l.text) && /\b(specifications?|limits?|units?)\b/i.test(l.text)) {
      warnings.push(`Page ${l.page} may have a table that was not read: "${l.text}".`);
    }
  });

  const tables: Table[] = [];
  let open: Table | null = null;
  let closed: Table | null = null; // may carry on at the top of the next page
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const h = headers.get(i);
    if (h) {
      open = { cols: h.cols, lines: [] };
      tables.push(open);
      if (h.cols.filter((c) => c.role === "test").length > 1) warnings.push(`Page ${line.page} has two tables side by side. Results from the second one are missing here.`);
      const odd = h.cols.filter((c) => c.role === "unknown" && /[a-z]/i.test(c.name)).map((c) => `"${c.name}"`);
      if (odd.length) warnings.push(`Page ${line.page} has a column this tool does not know: ${odd.join(", ")}.`);
      i = h.to;
      continue;
    }
    if (open && open.lines.length && line.page !== open.lines.at(-1)!.page) { closed = open; open = null; }
    if (!open) {
      if (closed && line.page === closed.lines.at(-1)!.page + 1 && continues(line, closed)) open = closed;
      else continue;
    }
    if (endsTable(line, open)) { closed = open.lines.length ? open : closed; open = null; continue; }
    open.lines.push(line);
  }
  return tables;
}

/** True if this line looks like one more row: a readable result, with cells lined up as before. */
function continues(line: Line, t: Table): boolean {
  if (line.cells.length < 2) return false;
  const cells = toCells(line, t.cols);
  const ri = t.cols.findIndex((c) => c.role === "result"), ti = t.cols.findIndex((c) => c.role === "test");
  if (!cells[ti] || !cells[ri]) return false;
  const lined = (a: Box, b: Box) => Math.abs(a.x0 - b.x0) < 5 || Math.abs(a.x1 - b.x1) < 5 || Math.abs(a.x0 + a.x1 - b.x0 - b.x1) < 10;
  return line.cells.every((c) => t.lines.some((l) => l.cells.some((o) => lined(c, o))));
}

function endsTable(line: Line, t: Table): boolean {
  if (NOTES.test(line.text) || LOT.test(line.text) || /https?:\/\//.test(line.text)) return true;
  // Running text goes straight across several columns.
  if (line.cells.some((c) => c.text.length > 40 && t.cols.filter((h) => overlaps(c, h)).length > 2)) return true;
  const cells = toCells(line, t.cols);
  const first = cells[t.cols.findIndex((c) => c.role === "test")] ?? "";
  if (/:\W*$/.test(first)) return true; // "Report prepared by:" and the like
  if (isValue(cells[t.cols.findIndex((c) => c.role === "result")] ?? "")) return false;
  // A gap much larger than the ones between the rows so far.
  const last = t.lines.at(-1);
  const gaps = t.lines.slice(1).map((l, i) => l.y1 - t.lines[i]!.y1).filter((g) => g > 0);
  return !!last && gaps.length > 0 && line.y1 - last.y1 > Math.max(...gaps, (line.y1 - line.y0) * 1.5) * 2.2;
}

interface Draft { page: number; cells: string[]; lines: Line[]; box: Box }

function readRows({ cols, lines }: Table): Row[] {
  const ri = cols.findIndex((c) => c.role === "result");
  const split = lines.map((line) => ({ line, cells: toCells(line, cols) }));
  // The usual distance between two rows. Lines of one wrapped row are closer together than this.
  const steps: number[] = [];
  let before: Line | null = null;
  for (const { line, cells } of split) {
    if (!cells[ri]) continue;
    if (before?.page === line.page) steps.push(line.y1 - before.y1);
    before = line;
  }
  const step = steps.length ? Math.min(...steps) : Infinity;

  const drafts: Draft[] = [];
  for (const { line, cells } of split) {
    const prev = drafts.at(-1);
    const last = prev?.lines.at(-1);
    const tight = !!last && last.page === line.page && line.y0 - last.y1 < (line.y1 - line.y0) * 0.45 && line.y1 - last.y1 < step * 0.85;
    if (prev && tight && !(prev.cells[ri] && cells[ri])) {
      prev.cells = prev.cells.map((c, i) => [c, cells[i]].filter(Boolean).join(" "));
      prev.lines.push(line);
      prev.box = union(prev.box, line);
    } else drafts.push({ page: line.page, cells, lines: [line], box: box(line) });
  }
  return drafts.map((d) => finish(d, cols)).filter((r) => r !== null);
}

function finish(d: Draft, cols: Column[]): Row | null {
  const get = (r: Role) => cols.map((c, i) => (c.role === r ? d.cells[i] : "")).filter(Boolean).join(" ");
  const test = get("test"), limit = get("limit");
  const limitUnit = cols.find((c) => c.role === "limit")?.unit ?? "";
  // With several result columns, read the one in the same unit as the limit, or else the first.
  const results = cols.map((c, i) => ({ ...c, i })).filter((c) => c.role === "result");
  const match = results.length > 1 && limitUnit ? results.find((c) => c.unit && sameUnit(c.unit, limitUnit)) : undefined;
  const col = match ?? results[0]!;
  const raw = d.cells[col.i] ?? "";
  if (!test || (!raw && !limit)) return null; // a section title or a stray line
  if (/^n\/?a$/i.test(raw) && /^(n\/?a)?$/i.test(limit)) return null; // nothing was tested
  const row = buildRow(test, raw, get("unit"), col.unit, limit, get("status"), limitUnit, cols.some((c) => c.role === "limit" && /claim/i.test(c.name)));
  if (results.length > 1 && !match) row.flags.push("This table has more than one result column");
  const odd = cols.filter((c, i) => c.role === "unknown" && /\d/.test(d.cells[i]!));
  if (odd.length) row.flags.push(`Column "${odd[0]!.name}" was not read`);
  return { ...row, page: d.page, source: d.lines.map((l) => l.text).join(" / "), box: d.box };
}

/** For reports without a table: "Lead (Pb): 0.12 ppm (limit 0.5 ppm)". */
function readSentences(lines: Line[]): Row[] {
  const out: Row[] = [];
  for (const line of lines) {
    const m = line.text.match(/^(.{2,60}?):\s+(.+?)(?:\s*\((?:limit|spec(?:ification)?|max)\s*:?\s*(.+)\))?$/i);
    if (!m || LOT.test(line.text) || PRODUCTS.some((re) => re.test(line.text)) || NOTES.test(line.text)) continue;
    const parsed = parseResult(m[2]!);
    if (!parsed.ok || (parsed.number !== null && !parsed.unit)) continue; // dates, phone numbers and so on
    out.push({ ...buildRow(m[1]!, m[2]!, "", "", m[3] ?? "", ""), page: line.page, source: line.text, box: box(line) });
  }
  return out;
}

function buildRow(test: string, raw: string, unitCell: string, headerUnit: string, limit: string, status: string, limitHeaderUnit = "", isClaim = false): Omit<Row, "page" | "source" | "box"> {
  const flags: string[] = [];
  const p = parseResult(raw);
  const unit = unitCell || p.unit || headerUnit;
  if (!raw) flags.push("No result found in this row");
  else if (!p.ok) flags.push("The result is not a plain value");
  if (p.decimalComma) flags.push("Comma used as a decimal point");
  if (p.number !== null && !unit) flags.push("No unit found");
  if (unitCell && p.unit && !sameUnit(unitCell, p.unit)) flags.push("Two different units in this row");
  const limitUnit = findUnit(limit) || (/\d/.test(limit) ? limitHeaderUnit : "");
  if (unit && limitUnit && p.number !== null && !sameUnit(unit, limitUnit)) flags.push(`Result is in ${unit} but the limit is in ${limitUnit}`);
  // A label claim is a target, not a maximum, so it is not used for this check.
  const outside = isClaim ? null : outsideLimit(p, unit, limit, limitUnit);
  if (outside) flags.push(/^p$|pass|conform|compl/i.test(status) ? "Outside the limit, but the report says it passed" : "Outside the limit");
  else if (outside === false && /^f$|fail/i.test(status)) flags.push("Within the limit, but the report says it failed");
  return { test, result: p.result, unit, limit, status, flags };
}

/** Finds "Lot Number: X", or a label in one cell and its value in the cell to the right. */
function findFields(lines: Line[], re: RegExp): Field[] {
  const out: Field[] = [];
  lines.forEach((line, n) => {
    if (readHeader(line.cells)) return;
    for (const c of line.cells) {
      let label = c.text, area: Box = c;
      // "Sample" on one line and "Name:" on the next.
      const above = /^(name|number|no\.?)\s*:$/i.test(label) ? lines.slice(Math.max(0, n - 2), n).flatMap((l) => (l.page === line.page && line.y0 - l.y1 < line.y1 - line.y0 ? l.cells : [])).filter((a) => overlaps(a, c)).at(-1) : undefined;
      if (above) { label = `${above.text} ${label}`; area = union(above, c); }
      const m = label.match(re);
      if (!m) continue;
      const inline = m.at(-1)!.trim();
      if (inline) {
        // Without a colon or # this is more likely an ordinary sentence.
        if (/[:#]/.test(label)) out.push({ value: inline, page: line.page, source: line.text, box: box(line) });
        continue;
      }
      const middle = (area.y0 + area.y1) / 2;
      const right = lines.filter((l) => l.page === line.page && (above ? l.y0 < middle && l.y1 > middle : l === line))
        .flatMap((l) => l.cells.filter((v) => v.x0 >= area.x1 - 1).map((v) => ({ v, l })))
        .sort((a, b) => a.v.x0 - b.v.x0)[0];
      if (right && !/:$/.test(right.v.text)) out.push({ value: right.v.text, page: line.page, source: above ? `${label}  ${right.v.text}` : line.text, box: box(union(area, right.v)) });
    }
  });
  return out;
}
