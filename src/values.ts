/** Everything about reading one result, unit or limit. */

const WORDS = /^(not detected|none detected|n\.?d\.?|absent|present|negative|positive|pass(?:es|ed)?|fail(?:s|ed)?|conforms?|complies|compliant|detected|bdl|bql|tntc|<\s*(?:lod|loq|mdl|rl))\b\.?/i;
const NUMBER = /^([<>≤≥]=?|~)?\s*(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:[.,]\d+)?|\.\d+)(\s*[x×]\s*10\s*\^?\s*\d+|e[+-]?\d+)?/i;
const UNIT = /(%(?:\s*\(?w\/w\)?)?|(?:ppm|ppb|ppt)\b|(?:[mcnkuµμ]?g|mcg|iu|[km]?cal|cfu|mpn|ml|l|billion cfu)\s*\/\s*(?:\d+\s*)?(?:g|kg|mg|ml|l|serving|capsule|tablet|softgel|gummy|scoop|unit)\b|(?:mcg|mg|kg|ug|µg|μg|ng|g|iu|cfu|ml|aw)\b)/i;

export interface Parsed { result: string; unit: string; number: number | null; ok: boolean; decimalComma: boolean }

/** Splits "< 0.01 ppm" into the result "<0.01" and the unit "ppm". */
export function parseResult(raw: string): Parsed {
  const text = raw.trim();
  const word = text.match(WORDS);
  if (word) {
    const rest = text.slice(word[0].length).trim();
    const unit = findUnit(rest);
    // "PASS TEST" and "Not detected in 25 g" are kept whole, exactly as printed.
    const result = (rest === unit ? word[0] : text).replace(/^<\s*/, "<").trim();
    return { result, unit: rest === unit ? unit : "", number: null, ok: true, decimalComma: false };
  }
  const m = text.match(NUMBER);
  if (m) {
    const rest = text.slice(m[0].length).trim();
    const unit = findUnit(rest);
    const digits = m[2]!;
    const decimalComma = /^\d+,\d+$/.test(digits) && !/^\d{1,3},\d{3}$/.test(digits);
    let number = Number(decimalComma ? digits.replace(",", ".") : digits.replace(/,/g, ""));
    const exp = m[3]?.match(/(\d+)$/);
    if (exp) number *= 10 ** Number(exp[1]);
    // Anything left over that is not the unit means the cell held more than one value.
    const leftover = unit ? rest.replace(unit, "").trim() : rest;
    return { result: (m[1] ?? "") + digits + (m[3] ?? ""), unit, number, ok: !leftover, decimalComma };
  }
  return { result: text, unit: "", number: null, ok: false, decimalComma: false };
}

export function findUnit(text: string): string {
  return text.match(UNIT)?.[1]?.trim() ?? "";
}

const MASS_PER_G: Record<string, number> = { ppm: 1, ppb: 1e-3, ppt: 1e-6, "ug/g": 1, "mcg/g": 1, "mg/kg": 1, "ng/g": 1e-3, "ug/kg": 1e-3, "mg/g": 1e3, "%": 1e4 };
const norm = (u: string) => u.toLowerCase().replace(/[µμ]/g, "u").replace(/\s/g, "");
export const sameUnit = (a: string, b: string) => norm(a) === norm(b) || (MASS_PER_G[norm(a)] !== undefined && MASS_PER_G[norm(a)] === MASS_PER_G[norm(b)]);

/**
 * Compares a result with its limit. null means the two cannot be compared safely,
 * for example when their units differ in a way we do not know how to convert.
 */
export function outsideLimit(p: Parsed, unit: string, limit: string, limitUnit = findUnit(limit)): boolean | null {
  if (p.number === null || !limit) return null;
  let value = p.number;
  if (unit && limitUnit && !sameUnit(unit, limitUnit)) {
    const from = MASS_PER_G[norm(unit)], to = MASS_PER_G[norm(limitUnit)];
    if (from === undefined || to === undefined) return null;
    value = (value * from) / to;
  }
  const nums = [...limit.matchAll(/\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g)].map((m) => Number(m[0].replace(/,/g, "")));
  if (!nums.length) return null;
  const range = limit.match(/([\d.,]+)\s*(?:-|–|to)\s*([\d.,]+)/);
  if (range) return value < nums[0]! || value > nums[1]!;
  if (/(\bNLT\b|not less than|min(?:imum)?\b|at least|≥|>=?)/i.test(limit)) return value < nums[0]!;
  return p.result.startsWith("<") ? false : value > nums[0]!;
}
