/** Prints what the reader finds in any PDFs: npx tsx scripts/read.ts file.pdf ... */
import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { extract } from "../src/extract";
import { readPages } from "../src/pdf";

for (const f of process.argv.slice(2)) {
  const r = extract(await readPages(await getDocument({ data: new Uint8Array(await readFile(f)), verbosity: 0 }).promise));
  console.log(`\n## ${basename(f)}\nproduct: ${r.product?.value ?? "-"} | lot: ${r.lot?.value ?? "-"}`);
  for (const w of r.warnings) console.log(`warning: ${w}`);
  for (const x of r.rows) console.log(`p${x.page} | ${x.test} | ${x.result} | ${x.unit} | ${x.limit} | ${x.flags.join("; ")}`);
}
