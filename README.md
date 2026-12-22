# Lab Report Reader

Drop in a lab report PDF (a certificate of analysis, or COA) and get a table: product, lot, test, result, unit, limit. Click a row to see the exact place on the page it came from. Rows that look doubtful are marked "Check this". Download everything as CSV.

**Try it:** https://prashantkr006.github.io/lab-report-reader/ ([open a finished example](https://prashantkr006.github.io/lab-report-reader/?sample=1))

The PDF is read inside your browser. It is not uploaded anywhere.

## Run it

```bash
npm install
npm run dev        # then open http://localhost:5178
npm test           # unit tests
npm run accuracy   # made-up samples against their answer key
npm run accuracy -- --real   # the same for the real reports, see below
npm run build      # static files in dist/, for any web host
```

Needs Node 20.19 or newer.

## How well does it work?

A row counts as right only if the test, result, unit and limit all match the answer key. "Wrong and not marked" is counted separately, because a wrong value that looks right is the worst outcome.

**Real reports.** Ten public lab reports, 322 results. The answer key was written by reading the pages, not from this tool's output. The exception is the long pesticide and solvent lists in the first report: a separate script pulled those from the PDF text, and three of their seven pages were checked by eye.

| | Rows fully right | Wrong and not marked | Rows missing | Rows that are not results |
|---|---|---|---|---|
| First try, code unchanged | 41 of 322 (12.7%) | 230 | 50 | 47 |
| After fixing what these ten showed | 303 of 322 (94.1%) | 0 | 19 | 0 |

**Do not expect 94% on a new report.** The code was changed using these same ten files, so the second line shows what was fixed, not how it does on reports it has never seen. A new set is needed to measure that. One report also holds 224 of the 322 results. Without it the numbers are 41 of 98 (41.8%) before and 79 of 98 (80.6%) after.

| Report | Results | Right, first try | Right, now |
|---|---|---|---|
| [Clean Label Project, vitamin D](https://cleanlabelproject.org/wp-content/uploads/securepdfs/D3-Vitamin-D-400-Batch-Number-1535760100.pdf) | 224 | 0 | 224 |
| [Alkemist Labs, example report](https://www.alkemist.com/wp-content/uploads/2022/03/Example-Report-Heavy-Metals.pdf) | 4 | 0 | 4 |
| [Thorne, prenatal vitamins](https://fs-marketing-files.s3.amazonaws.com/handouts/thorne-basic-prenatal-heavy-metals.pdf) | 4 | 0 | 4 |
| [Creatine tablets](https://m.media-amazon.com/images/I/81vilLcAWLL.pdf) | 8 | 7 | 7 |
| [Melatonin (scan)](https://m.media-amazon.com/images/I/81bPAtlNfyL.pdf) | 14 | 0 | 0 |
| [G.S. Dunn, mustard seed](https://gsdunn.com/wp-content/uploads/2025/03/Heavy-Metals-Analysis-2024.pdf) | 12 | 12 | 12 |
| [BPL Source, cleaning product](https://bplsource.com/wp-content/uploads/2026/05/COA-Lot-2508021-A-S-04-20-2028.pdf) | 17 | 15 | 17 |
| [Organixx, magnesium](https://organixx.com/wp-content/themes/ox2022/content/pages/certification/files/OX-MAG7/2023-05-02-magneisum-7-lot-23032-heavy-metals-gluten-soy-glyphosate-combined.pdf) | 8 | 7 | 8 |
| [Fisher Scientific, ammonium hydroxide](https://assets.fishersci.com/TFS-Assets/certificate/bFJqTzNGaGhOQlFNZnljZ0JobUxvdz09/COA/COA_A669500_243799_1.pdf) | 27 | 0 | 27 |
| [Biolog, inoculating fluid](https://biolog.com/wp-content/uploads/2023/06/1680725104_CA72106-523708-MAR24.pdf) | 4 | 0 | 0 |

**Made-up reports.** Fourteen files, 62 results: 57 rows right, 2 wrong and marked, 3 missing. They are useful for catching mistakes in the code, but they were far easier than real ones. The first try on six new made-up layouts was 67% (18 of 27), against 13% on real reports.

## Where it goes wrong

1. **Scans** (`r05-81bPA`, 14 results). There is no text in the file, so nothing is read. The tool says so.
2. **Results written as plain text** (`r10-biolog`, 4 results), such as "Appearance: Clear". The tool says no table was found.
3. **Headings printed very close together** (`r04-81vil`, 1 result). Two headings are read as one, so that small table is missed. The page shows a warning.
4. **Two tables side by side** (made-up sample `12-side-by-side.pdf`). The second table is missed. The rows are marked and the page shows a warning.

The worst mistake on the first try is fixed: a report had both an "Amount" and a "Result" column, and the tool took "Pass" as the result instead of "< 2 mg/kg", without marking it.

## How it works

1. [pdf.js](https://mozilla.github.io/pdf.js/) gives each piece of text and its position.
2. `src/layout.ts` groups the pieces into lines and cells.
3. `src/extract.ts` finds the table heading, decides what each column means, and puts each cell under its column. Wrapped lines are joined back into one row.
4. `src/values.ts` splits "< 0.01 ppm" into a result and a unit, and compares results with limits.

A row is marked "Check this" when, for example, the unit is missing, the result and limit use different units, a comma is used as a decimal point, the result is outside its limit, or the report's own pass/fail does not agree with the numbers.

This version uses rules, not a language model. That gives a free baseline that returns the same answer every time, and shows which reports actually need a model.

## Samples

Everything in `samples/` is invented: companies, products, lots and numbers. `make_samples.py` creates the PDFs and the answer key, `truth.json`.

The real reports belong to their publishers, so they are not included. To repeat that test, download them from the links in the table and save them in `real/` under the names used in `real/truth.json`. To see what the tool reads in any PDF, run `npx tsx scripts/read.ts file.pdf`.
