import type { Box, Item, PageText } from "./types";

export interface Cell extends Box { text: string }
export interface Line extends Box { page: number; cells: Cell[]; text: string }

export const union = (a: Box, b: Box): Box => ({
  x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1),
  y0: Math.min(a.y0, b.y0), y1: Math.max(a.y1, b.y1),
});

/** Groups loose text into lines, and each line into cells wherever there is a wide gap. */
export function toLines(page: PageText): Line[] {
  const items = page.items.filter((i) => i.text.trim());
  items.sort((a, b) => a.y1 - b.y1 || a.x0 - b.x0);
  const groups: Item[][] = [];
  for (const it of items) {
    const g = groups.at(-1);
    const h = it.y1 - it.y0;
    if (g && Math.abs(g[0]!.y1 - it.y1) < h * 0.35) g.push(it);
    else groups.push([it]);
  }
  return groups.map((g) => {
    g.sort((a, b) => a.x0 - b.x0);
    const cells: Cell[] = [];
    for (const it of g) {
      const last = cells.at(-1);
      const h = it.y1 - it.y0;
      const gap = last ? it.x0 - last.x1 : Infinity;
      if (last && gap < h * 0.75) {
        const space = gap > h * 0.12 && !/\s$/.test(last.text) && !/^\s/.test(it.text) ? " " : "";
        Object.assign(last, union(last, it), { text: last.text + space + it.text });
      } else cells.push({ ...it });
    }
    for (const c of cells) c.text = c.text.replace(/\s+/g, " ").trim();
    return { page: page.page, cells, text: cells.map((c) => c.text).join("  "), ...cells.reduce<Box>(union, cells[0]!) };
  });
}
