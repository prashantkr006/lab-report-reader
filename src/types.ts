/** A piece of text and where it sits on the page. PDF points, y measured from the top. */
export interface Box { x0: number; x1: number; y0: number; y1: number }
export interface Item extends Box { text: string }
export interface PageText { page: number; width: number; height: number; items: Item[] }

export interface Field { value: string; page: number; source: string; box: Box }

export interface Row {
  test: string;
  result: string;
  unit: string;
  limit: string;
  status: string;
  page: number;
  /** The line of the PDF this row came from, word for word. */
  source: string;
  box: Box;
  /** Reasons a person should check this row. Empty means no doubt was found. */
  flags: string[];
}

export interface Report {
  product: Field | null;
  lot: Field | null;
  rows: Row[];
  /** Problems with the whole file, not one row. */
  warnings: string[];
}
