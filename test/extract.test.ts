import { describe, expect, it } from "vitest";
import { toCsv } from "../src/csv";
import { extract } from "../src/extract";
import type { PageText } from "../src/types";
import { outsideLimit, parseResult } from "../src/values";

/** Builds a page from rows of [x, text]; each row is one line. */
const page = (n: number, rows: [number, string][][]): PageText => ({
  page: n, width: 612, height: 792,
  items: rows.flatMap((r, i) => r.map(([x, text]) => ({ text, x0: x, x1: x + text.length * 4.5, y0: 50 + i * 20, y1: 59 + i * 20 }))),
});

describe("parseResult", () => {
  it.each([
    ["< 0.01 ppm", "<0.01", "ppm"], ["1,250 CFU/g", "1,250", "CFU/g"], ["ND", "ND", ""], ["<LOQ", "<LOQ", ""],
    ["Not Detected", "Not Detected", ""], ["98.2%", "98.2", "%"],
  ])("%s", (raw, result, unit) => expect(parseResult(raw)).toMatchObject({ unit, ok: true, result: expect.stringMatching(result.replace("<", "<\\s*")) }));
  it("does not accept two values in one cell", () => expect(parseResult("204 13.6").ok).toBe(false));
  it("spots a decimal comma but not a thousands comma", () => {
    expect(parseResult("0,08").decimalComma).toBe(true);
    expect(parseResult("10,000").decimalComma).toBe(false);
  });
});

describe("outsideLimit", () => {
  const check = (r: string, limit: string) => { const p = parseResult(r); return outsideLimit(p, p.unit, limit); };
  it("handles minimum, maximum and range", () => {
    expect(check("23 %", "NLT 24 %")).toBe(true);
    expect(check("25 %", "NLT 24 %")).toBe(false);
    expect(check("0.6 ppm", "NMT 0.5 ppm")).toBe(true);
    expect(check("560 mg", "450 - 550 mg")).toBe(true);
  });
  it("converts units it knows and refuses the rest", () => {
    expect(check("120 ppb", "0.5 ppm")).toBe(false);
    expect(check("600 ppb", "0.5 ppm")).toBe(true);
    expect(check("5 mcg/serving", "0.5 ppm")).toBeNull();
  });
});

describe("extract", () => {
  const top: [number, string][][] = [[[40, "Product Name: Test Powder"]], [[40, "Lot Number: T-1"]], [[40, "Test"], [200, "Result"], [300, "Limit"]]];
  it("keeps the exact line and page of each value", () => {
    const r = extract([page(1, [...top, [[40, "Lead"], [200, "0.02 ppm"], [300, "0.5 ppm"]]])]);
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0]).toMatchObject({ test: "Lead", result: "0.02", unit: "ppm", page: 1, source: "Lead  0.02 ppm  0.5 ppm", flags: [] });
    expect([r.product?.value, r.lot?.value]).toEqual(["Test Powder", "T-1"]);
  });
  it("marks a row whose result is missing", () => {
    expect(extract([page(1, [...top, [[40, "Lead"], [300, "0.5 ppm"]]])]).rows[0]?.flags).toContain("No result found in this row");
  });
  it("warns about two lots", () => {
    expect(extract([page(1, [...top, [[40, "Lead"], [200, "0.02 ppm"]]]), page(2, [[[40, "Lot Number: T-2"]]])]).warnings.join()).toMatch(/More than one lot/);
  });
  it("says so when there is no text", () => expect(extract([page(1, [])]).warnings[0]).toMatch(/no text/));
});

it("CSV quotes commas and disarms formulas", () => {
  const csv = toCsv({ product: { value: '=HYPERLINK("x")', page: 1, source: "", box: { x0: 0, x1: 0, y0: 0, y1: 0 } }, lot: null, warnings: [],
    rows: [{ test: "Plate Count", result: "1,250", unit: "CFU/g", limit: "", status: "", page: 1, source: "s", box: { x0: 0, x1: 0, y0: 0, y1: 0 }, flags: [] }] }, "a.pdf");
  expect(csv).toContain('"1,250"');
  expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
});

describe("lessons from real reports", () => {
  const row = (r: PageText) => extract([r]).rows;
  it("reads Amount as the result when Result only says Pass", () => {
    expect(row(page(1, [[[40, "Element"], [150, "Amount (mg/kg)"], [260, "Limit (mg/kg)"], [370, "Result"]], [[40, "Arsenic"], [150, "< 2"], [260, "2"], [370, "Pass"]]]))[0])
      .toMatchObject({ result: "<2", unit: "mg/kg", limit: "2", status: "Pass" });
  });
  it("picks the result column in the same unit as the limit", () => {
    expect(row(page(1, [[[40, "Element"], [130, "Amount (ug/g)"], [230, "Amount (ug/serving)"], [350, "Limit (ug/serving)"]], [[40, "Lead"], [130, "0.073"], [230, "0.196"], [350, "0.5"]]]))[0])
      .toMatchObject({ result: "0.196", unit: "ug/serving", flags: [] });
  });
  it("carries a table on to the next page but leaves out the footer", () => {
    const r = extract([
      page(1, [[[40, "Analyte"], [200, "Findings (ug/g)"], [320, "Tolerance"]], [[40, "Diuron"], [200, "ND"], [320, "Varies"]], [[40, "Tolerance list: https://example.com/list"]]]),
      page(2, [[[40, "Fenuron"], [200, "ND"], [320, "Varies"]]]),
    ]);
    expect(r.rows.map((x) => [x.test, x.page])).toEqual([["Diuron", 1], ["Fenuron", 2]]);
  });
  it("marks a row when a column with numbers was not understood", () => {
    expect(row(page(1, [[[40, "Test"], [150, "Result"], [260, "Zorp"]], [[40, "Lead"], [150, "0.1 ppm"], [260, "0.5"]]]))[0]?.flags.join()).toMatch(/Zorp/);
  });
  it("does not treat a label claim as a maximum", () => {
    expect(row(page(1, [[[40, "Analyte"], [150, "Claim"], [260, "Findings"]], [[40, "Vitamin D3"], [150, "400 IU/serving"], [260, "424 IU/serving"]]]))[0]?.flags).toEqual([]);
  });
});
