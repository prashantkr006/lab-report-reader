# Run by make_samples.py. These layouts were written AFTER the extractor, to see how it does on reports it was not built for.
HO = dict(split="holdout")
C = lambda w: dict(colWidths=w, hAlign="LEFT")

# 9 Two-line header, results before spec, A4, Times font, scientific notation
T = TableStyle([("FONT", (0, 0), (-1, -1), "Times-Roman", 10), ("LINEABOVE", (0, 0), (-1, 0), 1, colors.black), ("LINEBELOW", (0, 0), (-1, 0), 1, colors.black)])
save("09-two-line-header", [Paragraph("CERTIFICATE OF ANALYSIS", H), meta([["Product name", "Probiotic 50 Billion"], ["Batch number", "PB50-0126"]]), Spacer(1, 8),
     Table([["Quality\nCharacteristic", "Analytical\nResult", "Release\nSpecification", "Test\nMethod"], ["Total viable count", "5.6 x 10^10 CFU/capsule", "NLT 5.0 x 10^10 CFU/capsule", "In-house"],
            ["Water activity", "0.18 aw", "NMT 0.25 aw", "AOAC 978.18"], ["Lead", "0.05 mcg/serving", "NMT 0.5 mcg/serving", "ICP-MS"]], style=T, **C([120, 140, 160, 80]))],
     "Probiotic 50 Billion", "PB50-0126", [("Total viable count", "5.6 x 10^10", "CFU/capsule", "NLT 5.0 x 10^10 CFU/capsule", 1), ("Water activity", "0.18", "aw", "NMT 0.25 aw", 1), ("Lead", "0.05", "mcg/serving", "NMT 0.5 mcg/serving", 1)], size=A4, **HO)

# 10 Tight rows with right-aligned numbers
R = TableStyle([("FONT", (0, 0), (-1, -1), "Helvetica", 8), ("ALIGN", (1, 0), (-1, -1), "RIGHT"), ("TOPPADDING", (0, 0), (-1, -1), 0), ("BOTTOMPADDING", (0, 0), (-1, -1), 0)])
pest = [("Glyphosate", "<0.010", "0.10"), ("Chlorpyrifos", "<0.010", "0.20"), ("Permethrin", "0.024", "0.50"), ("Malathion", "<0.010", "0.20"), ("Bifenthrin", "0.310", "0.20"), ("Carbaryl", "ND", "0.50")]
save("10-tight-right-aligned", [Paragraph("Pesticide Residue Screen", H), meta([["Client:", "Example Teas LLC"], ["Sample Name:", "Green Tea Loose Leaf"], ["Lot:", "GT-90-2"]]), Spacer(1, 8),
     Table([["Pesticide", "Amount (ppm)", "Action Level (ppm)"]] + [list(x) for x in pest], style=R, **C([130, 90, 100]))],
     "Green Tea Loose Leaf", "GT-90-2", [(x[0], x[1], "ppm", x[2], 1) for x in pest], **HO)

# 11 Two results: per serving and per gram
save("11-two-result-columns", [Paragraph("Potency Results", H), meta([["Product Name:", "Pre-Workout Citrus"], ["Lot Number:", "PW-7781"]]), Spacer(1, 8),
     Table([["Analyte", "Result (mg/serving)", "Result (mg/g)", "Label Claim"], ["Caffeine", "204", "13.6", "200 mg"], ["Beta-Alanine", "3190", "212.7", "3200 mg"]], style=GRID, **C([110, 110, 90, 90]))],
     "Pre-Workout Citrus", "PW-7781", [("Caffeine", "204", "mg/serving", "200 mg", 1), ("Beta-Alanine", "3190", "mg/serving", "3200 mg", 1)], note="only the per-serving result is in the answer key", **HO)

# 12 Two tables side by side
L = Table([["Test", "Result"], ["Lead", "0.02 ppm"], ["Arsenic", "0.05 ppm"]], style=GRID, colWidths=[90, 80])
Q = Table([["Test", "Result"], ["Yeast", "<10 CFU/g"], ["Mold", "<10 CFU/g"]], style=GRID, colWidths=[90, 80])
save("12-side-by-side", [Paragraph("Certificate of Analysis", H), meta([["Product:", "Cocoa Powder Alkalized"], ["Lot No:", "CP-118"]]), Spacer(1, 8), Table([[L, "", Q]], colWidths=[180, 20, 180], hAlign="LEFT")],
     "Cocoa Powder Alkalized", "CP-118", [("Lead", "0.02", "ppm", "", 1), ("Arsenic", "0.05", "ppm", "", 1), ("Yeast", "<10", "CFU/g", "", 1), ("Mold", "<10", "CFU/g", "", 1)], **HO)

# 13 Metadata in two columns, lot after another label, header with units under names
save("13-crowded-top", [Paragraph("Laboratory Report", H), Table([["Customer:", "Example Naturals", "Lot Code:", "TC-0526-9"], ["Product Name:", "Turmeric Curcumin 95%", "Received:", "02 May 2026"]], colWidths=[80, 150, 70, 100], hAlign="LEFT", style=[("FONT", (0, 0), (-1, -1), "Helvetica", 9)]), Spacer(1, 8),
     Table([["Assay", "Spec.", "Found", "UOM", "P/F"], ["Curcuminoids", "≥ 95.0", "95.8", "%", "P"], ["Bulk density", "0.4 - 0.7", "0.52", "g/mL", "P"], ["Residual ethanol", "≤ 5000", "310", "ppm", "P"], ["Identity (HPTLC)", "Matches standard", "Matches standard", "", "P"]], style=GRID, **C([110, 100, 100, 50, 40]))],
     "Turmeric Curcumin 95%", "TC-0526-9", [("Curcuminoids", "95.8", "%", "≥ 95.0", 1), ("Bulk density", "0.52", "g/mL", "0.4 - 0.7", 1), ("Residual ethanol", "310", "ppm", "≤ 5000", 1), ("Identity (HPTLC)", "Matches standard", "", "Matches standard", 1)], **HO)

# 14 Row split over a page break, long table without a repeated header
micro = [(f"Vitamin B{i}", f"{i * 1.3:.1f} mg", f"NLT {i * 1.1:.1f} mg") for i in (1, 2, 3, 5, 6)] + [(n, f"{v} mg", f"NLT {l} mg") for n, v, l in (("Iron", 18.4, 18.0), ("Copper", 0.92, 0.9), ("Manganese", 2.4, 2.3))]
big = TableStyle(GRID.getCommands() + [("TOPPADDING", (0, 0), (-1, -1), 32), ("BOTTOMPADDING", (0, 0), (-1, -1), 32)])
save("14-runs-over-page", [Paragraph("Certificate of Analysis", H), meta([["Product Name:", "Daily Multivitamin"], ["Lot #:", "DM-3390"]]), Spacer(1, 8), Table([["Nutrient", "Result", "Specification"]] + [list(m) for m in micro], style=big, **C([130, 100, 120]))],
     "Daily Multivitamin", "DM-3390", [(m[0], m[1].split()[0], "mg", m[2], 0) for m in micro], **HO)
for i, r in enumerate(truth["14-runs-over-page"]["rows"]): r["page"] = 1 if i < 7 else 2
