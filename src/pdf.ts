import type { PageText } from "./types";

/** The small part of pdf.js used here, so the browser and Node builds both fit. */
interface PdfDoc { numPages: number; getPage(n: number): Promise<any> }

export async function readPages(doc: PdfDoc): Promise<PageText[]> {
  const pages: PageText[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const view = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const items = content.items
      .filter((i: any) => typeof i.str === "string" && i.str.trim())
      .map((i: any) => {
        const [x, y] = view.convertToViewportPoint(i.transform[4], i.transform[5]);
        const h = Math.hypot(i.transform[2], i.transform[3]) || i.height;
        return { text: i.str, x0: x, x1: x + i.width, y0: y - h * 0.8, y1: y + h * 0.2 };
      });
    pages.push({ page: n, width: view.width, height: view.height, items });
  }
  return pages;
}
