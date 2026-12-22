"""Makes the synthetic lab reports and their answer key (truth.json).

Every company, product, lot and number here is invented. Run:
    pip install reportlab pillow && python make_samples.py
"""
import io, json, os
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter, A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer, PageBreak
from reportlab.pdfgen import canvas
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
truth = {}
B = ParagraphStyle("b", fontName="Helvetica", fontSize=9, leading=10.5)
H = ParagraphStyle("h", fontName="Helvetica-Bold", fontSize=15, leading=19)
S = ParagraphStyle("s", fontName="Helvetica-Bold", fontSize=10.5, leading=14, spaceBefore=8)
N = ParagraphStyle("n", fontName="Helvetica-Oblique", fontSize=7.5, leading=9)
NOTE = "SYNTHETIC SAMPLE made for software testing. Not a real product or a real laboratory result."
GRID = TableStyle([("FONT", (0, 0), (-1, -1), "Helvetica", 9), ("FONT", (0, 0), (-1, 0), "Helvetica-Bold", 9),
                   ("GRID", (0, 0), (-1, -1), .4, colors.grey), ("BACKGROUND", (0, 0), (-1, 0), colors.whitesmoke),
                   ("VALIGN", (0, 0), (-1, -1), "MIDDLE")])
PLAIN = TableStyle([("FONT", (0, 0), (-1, -1), "Helvetica", 9), ("FONT", (0, 0), (-1, 0), "Helvetica-Bold", 9),
                    ("LINEBELOW", (0, 0), (-1, 0), .8, colors.black)])


def save(name, flow, product, lot, rows, size=letter, split="dev", note=""):
    SimpleDocTemplate(os.path.join(HERE, name + ".pdf"), pagesize=size, leftMargin=45, rightMargin=45,
                      topMargin=45, bottomMargin=45, title=name).build([Paragraph(NOTE, N), Spacer(1, 6)] + flow)
    record(name, product, lot, rows, split, note)


def record(name, product, lot, rows, split, note):
    # rows: (test, result, unit, limit, page)
    truth[name] = {"split": split, "note": note, "product": product, "lot": lot,
                   "rows": [dict(zip(("test", "result", "unit", "limit", "page"), r)) for r in rows]}


def meta(pairs, widths=(100, 200)):
    return Table(pairs, colWidths=widths, hAlign="LEFT", style=[("FONT", (0, 0), (-1, -1), "Helvetica", 9)])


# 1 Simple grid, unit inside the result cell
save("01-simple-grid", [
    Paragraph("Certificate of Analysis", H), meta([["Product Name:", "Vanilla Whey Protein"], ["Lot Number:", "VW-24117"], ["Date Tested:", "2026-03-14"]]), Spacer(1, 8),
    Table([["Test", "Method", "Specification", "Result"], ["Protein", "AOAC 992.15", "NLT 24 g/serving", "25.3 g/serving"],
           ["Moisture", "AOAC 925.09", "NMT 6.0 %", "4.1 %"], ["Lead", "ICP-MS", "NMT 0.5 ppm", "0.012 ppm"],
           ["Total Plate Count", "USP <2021>", "NMT 10,000 CFU/g", "<10 CFU/g"], ["Salmonella", "USP <2022>", "Negative/25 g", "Negative"]], style=GRID, hAlign="LEFT")],
    "Vanilla Whey Protein", "VW-24117",
    [("Protein", "25.3", "g/serving", "NLT 24 g/serving", 1), ("Moisture", "4.1", "%", "NMT 6.0 %", 1), ("Lead", "0.012", "ppm", "NMT 0.5 ppm", 1),
     ("Total Plate Count", "<10", "CFU/g", "NMT 10,000 CFU/g", 1), ("Salmonella", "Negative", "", "Negative/25 g", 1)])

# 2 Separate unit column, status column
save("02-unit-column", [
    Paragraph("HEAVY METALS REPORT", H), meta([["Sample", "Ashwagandha Capsules 60ct"], ["Batch #", "ASH0926B"], ["Report No.", "R-88213"]]), Spacer(1, 8),
    Table([["Analyte", "Result", "Units", "Limit", "Status"], ["Arsenic (As)", "0.041", "ug/g", "1.5", "PASS"], ["Cadmium (Cd)", "0.018", "ug/g", "0.5", "PASS"],
           ["Lead (Pb)", "0.62", "ug/g", "0.5", "FAIL"], ["Mercury (Hg)", "ND", "ug/g", "0.3", "PASS"]], colWidths=[130, 70, 60, 60, 60], style=PLAIN, hAlign="LEFT")],
    "Ashwagandha Capsules 60ct", "ASH0926B",
    [("Arsenic (As)", "0.041", "ug/g", "1.5", 1), ("Cadmium (Cd)", "0.018", "ug/g", "0.5", 1), ("Lead (Pb)", "0.62", "ug/g", "0.5", 1), ("Mercury (Hg)", "ND", "ug/g", "0.3", 1)])

# 3 LOD / LOQ columns, unit in the header
t = [["Compound", "LOD (mg/g)", "LOQ (mg/g)", "Result (mg/g)"], ["CBD", "0.01", "0.03", "31.74"], ["CBG", "0.01", "0.03", "0.88"], ["CBN", "0.01", "0.03", "<LOQ"], ["Delta-9 THC", "0.01", "0.03", "ND"]]
save("03-lod-loq", [Paragraph("Cannabinoid Profile", H), meta([["Product:", "Hemp Oil Tincture 1000"], ["Batch ID:", "HT-5521"]]), Spacer(1, 8),
     Table(t, colWidths=[120, 80, 80, 90], style=GRID, hAlign="LEFT"), Spacer(1, 5), Paragraph("ND = Not Detected. LOQ = Limit of Quantitation. LOD = Limit of Detection.", B)],
     "Hemp Oil Tincture 1000", "HT-5521", [("CBD", "31.74", "mg/g", "", 1), ("CBG", "0.88", "mg/g", "", 1), ("CBN", "<LOQ", "mg/g", "", 1), ("Delta-9 THC", "ND", "mg/g", "", 1)])

# 4 Two pages, sections, repeated header
hd = ["Parameter", "Specification", "Results", "Method"]
a = [("Vitamin C", "450 - 550 mg", "512 mg", "HPLC"), ("Zinc", "9 - 13 mg", "11.2 mg", "ICP-OES"), ("Vitamin D3", "20 - 30 mcg", "24.6 mcg", "HPLC")]
b = [("Arsenic", "≤ 1.0 ppm", "< 0.01 ppm", "ICP-MS"), ("Lead", "≤ 0.5 ppm", "0.03 ppm", "ICP-MS")]
c = [("Yeast & Mold", "≤ 1,000 CFU/g", "20 CFU/g", "USP 2021"), ("E. coli", "Absent in 10 g", "Absent", "USP 2022"), ("Staph. aureus", "Absent in 10 g", "Absent", "USP 2022")]
def tb(rows): return Table([hd] + [list(r) for r in rows], colWidths=[130, 120, 100, 90], style=GRID, hAlign="LEFT")
save("04-two-pages", [Paragraph("Certificate of Analysis", H), meta([["Product Description", "Daily Immune Gummies"], ["Lot No.", "DIG 260418"], ["Expiry", "04/2028"]]),
     Paragraph("Potency", S), tb(a), Paragraph("Heavy Metals", S), tb(b), PageBreak(), Paragraph("Microbiology", S), tb(c), Spacer(1, 12), Paragraph("Approved by: QA Manager", B)],
     "Daily Immune Gummies", "DIG 260418",
     [(r[0], r[2].rsplit(" ", 1)[0].replace("< ", "<") if " " in r[2] else r[2], r[2].rsplit(" ", 1)[1] if " " in r[2] else "", r[1], p) for g, p in ((a, 1), (b, 1), (c, 2)) for r in g])

# 5 Wrapped cells
p = lambda s: Paragraph(s, B)
save("05-wrapped-rows", [Paragraph("Analytical Report", H), meta([["Item:", "Marine Collagen Peptides Powder"], ["Lot:", "MC-0077-A"]]), Spacer(1, 8),
     Table([["Test Description", "Acceptance Criteria", "Result", "Unit"],
            [p("Collagen content (as hydroxyproline, dry basis)"), p("Not less than 90.0"), p("93.4"), p("%")],
            [p("Loss on drying"), p("Not more than 8.0"), p("5.2"), p("%")],
            [p("Total aerobic microbial count at 30-35 C"), p("Not more than 1,000 per gram of product"), p("40"), p("CFU/g")],
            [p("Pseudomonas aeruginosa"), p("Absent"), p("Absent"), p("")]], colWidths=[140, 120, 70, 60], style=GRID, hAlign="LEFT")],
     "Marine Collagen Peptides Powder", "MC-0077-A",
     [("Collagen content (as hydroxyproline, dry basis)", "93.4", "%", "Not less than 90.0", 1), ("Loss on drying", "5.2", "%", "Not more than 8.0", 1),
      ("Total aerobic microbial count at 30-35 C", "40", "CFU/g", "Not more than 1,000 per gram of product", 1), ("Pseudomonas aeruginosa", "Absent", "", "Absent", 1)])

# 6 No table, just sentences
save("06-plain-lines", [Paragraph("Laboratory Test Summary", H), p("Product: Organic Matcha Powder"), p("Lot Number: OM-331"), Spacer(1, 8),
     p("Lead (Pb): 0.12 ppm (limit 0.5 ppm)"), Spacer(1, 4), p("Cadmium (Cd): 0.03 ppm (limit 0.3 ppm)"), Spacer(1, 4), p("Caffeine: 31.0 mg/g"), Spacer(1, 4), p("Salmonella: Not Detected (limit: Not Detected in 25 g)")],
     "Organic Matcha Powder", "OM-331", [("Lead (Pb)", "0.12", "ppm", "0.5 ppm", 1), ("Cadmium (Cd)", "0.03", "ppm", "0.3 ppm", 1), ("Caffeine", "31.0", "mg/g", "", 1), ("Salmonella", "Not Detected", "", "Not Detected in 25 g", 1)])

# 7 Values a person should look at
save("07-doubtful-values", [Paragraph("Certificate of Analysis", H), meta([["Product Name:", "Greens Superfood Blend"], ["Lot Number:", "GS-1902"]]), Spacer(1, 8),
     Table([["Test", "Result", "Unit", "Limit"], ["Lead", "120", "ppb", "0.5 ppm"], ["Arsenic", "0,08", "ppm", "1.0 ppm"], ["Mercury", "0.02", "", "0.3"], ["Cadmium", "0.9", "ppm", "0.5 ppm"], ["Nickel", "Pending", "", "5 ppm"]],
           colWidths=[110, 80, 60, 90], style=GRID, hAlign="LEFT")], "Greens Superfood Blend", "GS-1902",
     [("Lead", "120", "ppb", "0.5 ppm", 1), ("Arsenic", "0,08", "ppm", "1.0 ppm", 1), ("Mercury", "0.02", "", "0.3", 1), ("Cadmium", "0.9", "ppm", "0.5 ppm", 1), ("Nickel", "Pending", "", "5 ppm", 1)],
     note="all five rows should be marked for checking")

# 8 A scan: a picture, no text inside
im = Image.new("RGB", (1275, 1650), "white"); d = ImageDraw.Draw(im)
for i, s in enumerate([NOTE, "Certificate of Analysis", "Product Name: Magnesium Glycinate", "Lot Number: MG-410", "Test   Result   Limit", "Lead   0.02 ppm   0.5 ppm"]): d.text((90, 90 + i * 50), s, fill="black", font_size=26)
buf = io.BytesIO(); im.save(buf, "PNG"); buf.seek(0)
from reportlab.lib.utils import ImageReader
cv = canvas.Canvas(os.path.join(HERE, "08-scanned-image.pdf"), pagesize=letter); cv.drawImage(ImageReader(buf), 0, 0, 612, 792); cv.save()
record("08-scanned-image", "Magnesium Glycinate", "MG-410", [("Lead", "0.02", "ppm", "0.5 ppm", 1)], "dev", "image only; the tool should say it cannot read it")

exec(open(os.path.join(HERE, "holdout.py")).read()) if os.path.exists(os.path.join(HERE, "holdout.py")) else None
json.dump(truth, open(os.path.join(HERE, "truth.json"), "w"), indent=1, ensure_ascii=False)
print(len(truth), "reports,", sum(len(v["rows"]) for v in truth.values()), "rows")
