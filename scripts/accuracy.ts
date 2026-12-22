/** Reads every sample PDF and compares the answers with truth.json. --real uses the real reports in real/. */
import { readFile } from "node:fs/promises";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { extract } from "../src/extract";
import { readPages } from "../src/pdf";

const dir = new URL(process.argv.includes("--real") ? "../real/" : "../samples/", import.meta.url);
const verbose = process.argv.includes("-v");
type T = { split: string; product: string; lot: string; rows: { test: string; result: string; unit: string; limit: string; page: number }[] };
const truth: Record<string, T> = JSON.parse(await readFile(new URL("truth.json", dir), "utf8"));
const plain = (s: string) => s.normalize("NFKC").replace(/\s+/g, "").replace(/^\*/, "").toLowerCase();
const same = (a: string, b: string) => plain(a) === plain(b);
const FIELDS = ["test", "result", "unit", "limit"] as const;

const total: Record<string, { files: number; rows: number; perfect: number; fields: number; right: number; silent: number; extra: number; missing: number; extraUnmarked: number; flagged: number }> = {};
for (const [name, t] of Object.entries(truth)) {
  const s = (total[t.split] ??= { files: 0, rows: 0, perfect: 0, fields: 0, right: 0, silent: 0, extra: 0, missing: 0, extraUnmarked: 0, flagged: 0 });
  const data = new Uint8Array(await readFile(new URL(`${name}.pdf`, dir)));
  const report = extract(await readPages(await getDocument({ data, verbosity: 0 }).promise));
  s.files++;
  const before = { ...s };
  const problems: string[] = [];
  for (const k of ["product", "lot"] as const) {
    s.fields++;
    const got = report[k]?.value ?? "";
    if (same(got, t[k])) s.right++;
    else problems.push(`${k}: got "${got}", should be "${t[k]}"`);
  }
  const left = [...report.rows];
  for (const want of t.rows) {
    s.rows++; s.fields += FIELDS.length;
    let i = left.findIndex((r) => same(r.test, want.test) && r.page === want.page);
    if (i < 0) i = left.findIndex((r) => r.page === want.page && same(r.result, want.result) && same(r.limit, want.limit));
    if (i < 0) { s.missing++; problems.push(`row missing: ${want.test}`); continue; }
    const got = left.splice(i, 1)[0]!;
    const wrong = FIELDS.filter((f) => !same(got[f], want[f]));
    s.right += FIELDS.length - wrong.length;
    if (got.flags.length) s.flagged++;
    if (!wrong.length) s.perfect++;
    else {
      if (!got.flags.length) s.silent++;
      for (const f of wrong) problems.push(`${want.test} ${f}: got "${got[f]}", should be "${want[f]}"${got.flags.length ? " (marked)" : " (NOT marked)"}`);
    }
    if (verbose && got.flags.length) console.log(`   mark  ${want.test}: ${got.flags.join("; ")}`);
  }
  s.extra += left.length;
  s.extraUnmarked += left.filter((r) => !r.flags.length).length;
  for (const r of left) problems.push(`extra row: ${r.source}`);
  console.log(`${problems.length ? "✗" : "✓"} ${name}: ${s.perfect - before.perfect} of ${t.rows.length} rows right, ${s.silent - before.silent} wrong and not marked, ${s.extra - before.extra} extra`);
  for (const p of problems.slice(0, verbose ? undefined : 12)) console.log(`     ${p}`);
  if (!verbose && problems.length > 12) console.log(`     and ${problems.length - 12} more`);
  if (verbose) for (const w of report.warnings) console.log(`   warn  ${w}`);
}
for (const [k, s] of Object.entries(total)) {
  const pct = (a: number, b: number) => `${a}/${b} (${((100 * a) / b).toFixed(1)}%)`;
  console.log(`\n${k}: ${s.files} files\n  rows fully right      ${pct(s.perfect, s.rows)}\n  fields right          ${pct(s.right, s.fields)}\n  wrong and not marked  ${s.silent}\n  rows missing          ${s.missing}\n  extra rows            ${s.extra} (${s.extraUnmarked} not marked)\n  marked "check this"   ${s.flagged}`);
}
