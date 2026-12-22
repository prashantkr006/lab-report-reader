import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import simple from "../samples/01-simple-grid.pdf?url";
import twoPages from "../samples/04-two-pages.pdf?url";
import doubtful from "../samples/07-doubtful-values.pdf?url";
import { toCsv } from "./csv";
import { extract } from "./extract";
import { readPages } from "./pdf";
import type { Report, Row } from "./types";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
const MAX_MB = 30;
const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const canvas = $<HTMLCanvasElement>("#page canvas");
const mark = $("#mark");

let doc: pdfjs.PDFDocumentProxy | null = null;
let report: Report | null = null;
let fileName = "";
let job = 0; // goes up with each file, so a slow old file cannot replace a newer one
let shown = 0;
let drawing: pdfjs.RenderTask | null = null;

async function open(name: string, data: () => Promise<ArrayBuffer>) {
  const mine = ++job;
  $("#report").hidden = true;
  say(`Reading ${name}…`);
  try {
    const next = await pdfjs.getDocument({ data: new Uint8Array(await data()) }).promise;
    const result = extract(await readPages(next));
    if (mine !== job) return void next.loadingTask.destroy();
    doc?.loadingTask.destroy();
    [doc, report, fileName, shown] = [next, result, name, 0];
    say("");
    await show(result);
  } catch (e) {
    if (mine !== job) return;
    const kind = (e as Error)?.name;
    say(kind === "PasswordException" ? "This PDF is locked with a password. Remove the password and try again."
      : kind === "InvalidPDFException" ? "This file is not a PDF, or it is damaged."
      : "This file could not be read. Try saving the PDF again and choosing the new copy.");
    console.error(e);
  }
}

const say = (text: string) => { $("#message").textContent = text; };

async function show(r: Report) {
  const doubtful = r.rows.filter((x) => x.flags.length).length;
  $("#product").textContent = r.product?.value ?? "Not found";
  $("#lot").textContent = r.lot?.value ?? "Not found";
  $("#count").textContent = `${r.rows.length} found, ${doubtful} to check`;
  $("#warnings").replaceChildren(...r.warnings.map((w) => el("li", w)));
  $("#tablebox").hidden = $("#csv").hidden = !r.rows.length;
  $("#rows").replaceChildren(...r.rows.map(line));
  $("#report").hidden = false;
  if (r.rows[0]) await select(r.rows[0]);
  else { $("#source").textContent = ""; mark.hidden = true; await draw(1); }
}

function el(tag: string, text = "", cls = "") {
  const e = document.createElement(tag);
  e.textContent = text;
  if (cls) e.className = cls;
  return e;
}

function line(row: Row) {
  const tr = document.createElement("tr");
  const first = el("td");
  const button = el("button", row.test);
  button.setAttribute("aria-label", `${row.test}: show it on the page`);
  first.append(button);
  for (const f of row.flags) {
    const flag = el("span", "", "flag");
    flag.append(el("b", "Check this"), f);
    first.append(flag);
  }
  tr.append(first, el("td", row.result || "None"), el("td", row.unit), el("td", row.limit), el("td", String(row.page)));
  tr.addEventListener("click", () => void select(row));
  return tr;
}

async function select(row: Row) {
  const i = report!.rows.indexOf(row);
  document.querySelectorAll("#rows tr").forEach((tr, n) => tr.classList.toggle("on", n === i));
  $("#source").replaceChildren(`Page ${row.page}, as printed: `, el("q", row.source));
  mark.hidden = true;
  const size = await draw(row.page);
  if (!size) return;
  const pct = (a: number, b: number) => `${(100 * a) / b}%`;
  Object.assign(mark.style, {
    left: pct(row.box.x0 - 4, size.width), width: pct(row.box.x1 - row.box.x0 + 8, size.width),
    top: pct(row.box.y0 - 3, size.height), height: pct(row.box.y1 - row.box.y0 + 6, size.height),
  });
  mark.hidden = false;
}

/** Draws one page and returns its size in PDF points, or null if a newer drawing took over. */
async function draw(n: number) {
  const current = doc!;
  const page = await current.getPage(n);
  const size = page.getViewport({ scale: 1 });
  if (shown === n) return size;
  drawing?.cancel();
  const view = page.getViewport({ scale: Math.min(2, 1400 / size.width) });
  canvas.width = view.width;
  canvas.height = view.height;
  const task = (drawing = page.render({ canvas, viewport: view }));
  shown = n;
  try { await task.promise; } catch (e) {
    if ((e as Error)?.name === "RenderingCancelledException") return null;
    throw e;
  }
  return current === doc ? size : null;
}

function take(file?: File) {
  if (!file) return;
  if (file.size > MAX_MB * 1024 * 1024) { ++job; $("#report").hidden = true; return say(`This file is larger than ${MAX_MB} MB.`); }
  void open(file.name, () => file.arrayBuffer());
}

const input = $<HTMLInputElement>("#file");
input.addEventListener("change", () => { take(input.files?.[0]); input.value = ""; });
const drop = $("#drop");
// Handled on the whole window, so a missed drop does not replace the page with the PDF.
addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
addEventListener("dragleave", (e) => { if (!e.relatedTarget) drop.classList.remove("over"); });
addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("over"); take(e.dataTransfer?.files[0]); });

const samples = [["Protein powder", simple, "01-simple-grid.pdf"], ["Two pages", twoPages, "04-two-pages.pdf"], ["Doubtful values", doubtful, "07-doubtful-values.pdf"]] as const;
// ?sample=3 opens the third sample straight away, so a link can show a finished example.
const asked = Number(new URLSearchParams(location.search).get("sample"));
samples.forEach(([label, url, name], i) => {
  const load = () => void open(name, async () => (await fetch(url)).arrayBuffer());
  const b = el("button", label);
  b.addEventListener("click", load);
  $("#samples").append(b);
  if (asked === i + 1) load();
});

$("#csv").addEventListener("click", () => {
  const url = URL.createObjectURL(new Blob(["\ufeff" + toCsv(report!, fileName)], { type: "text/csv" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: fileName.replace(/\.pdf$/i, "") + ".csv" });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
