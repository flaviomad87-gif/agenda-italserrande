# Targhetta CE logo check: render PNG, verify logo images, header text, no overlaps (iter70)
import sys, glob, os, pymupdf

OUT = "/app/test_reports/iter70_png"
os.makedirs(OUT, exist_ok=True)


def rects_overlap(a, b, tol=0.0):
    return a.x0 < b.x1 - tol and b.x0 < a.x1 - tol and a.y0 < b.y1 - tol and b.y0 < a.y1 - tol


def check_page(pdf, pg, tag):
    ok = True
    txt = pg.get_text()
    hdr = "Via Castino 29 - 00166 Roma (RM) - Tel. 06-6240259"
    n_hdr = txt.count(hdr)
    print(f"  header count={n_hdr}")
    if n_hdr != 2:
        ok = False
    imgs = []
    for info in pg.get_image_info(xrefs=True):
        r = pymupdf.Rect(info["bbox"])
        imgs.append((info["width"], info["height"], r))
    # page-header logo (Flow) is ~at top; targhetta logos are 36x55
    logos = [r for w, h, r in imgs if abs(r.width - 36) < 1 and abs(r.height - 55) < 1]
    qrs = [r for w, h, r in imgs if abs(r.width - 110) < 1 and abs(r.height - 110) < 1]
    print(f"  images: {[(w, h, tuple(round(v, 1) for v in r)) for w, h, r in imgs]}")
    print(f"  targhetta logos={len(logos)} qrs={len(qrs)}")
    if len(logos) != 2:
        ok = False
    words = pg.get_text("words")
    # drawings: CE mark lines (black, thick) and hlines
    draws = pg.get_drawings()
    for i, lr in enumerate(logos):
        # text overlap
        hits = [w[4] for w in words if rects_overlap(lr, pymupdf.Rect(w[:4]))]
        if hits:
            print(f"  LOGO{i} overlaps text: {hits}")
            ok = False
        for q in qrs:
            if rects_overlap(lr, q):
                print(f"  LOGO{i} overlaps QR {q}")
                ok = False
            else:
                print(f"  LOGO{i} gap to QR: {round(q.x0 - lr.x1, 1)}pt")
        # drawings overlapping (excluding the outer box rect)
        for d in draws:
            dr = d["rect"]
            if dr.width > 250 or dr.height > 150:
                continue
            if rects_overlap(lr, dr, 0.3):
                print(f"  LOGO{i} overlaps drawing {tuple(round(v,1) for v in dr)} w={d.get('width')}")
                ok = False
        # nearest value text right edge on same rows
        row = [w for w in words if w[1] < lr.y1 and w[3] > lr.y0 and w[2] <= lr.x0]
        if row:
            print(f"  LOGO{i} gap to text on left: {round(lr.x0 - max(w[2] for w in row), 1)}pt")
        # CE mark below
        ce = [d["rect"] for d in draws if d["rect"].y0 > lr.y1 - 1 and abs(d["rect"].x0 - lr.x0) < 30 and d["rect"].height < 45 and d.get("width") and d["width"] > 4]
        if ce:
            u = ce[0]
            for c in ce[1:]:
                u |= c
            print(f"  LOGO{i} CE mark bbox {tuple(round(v,1) for v in u)} gap below logo {round(u.y0 - lr.y1, 1)}pt")
    pix = pg.get_pixmap(dpi=150)
    pix.save(f"{OUT}/{tag}.png")
    return ok


allok = True
for f in sorted(glob.glob(sys.argv[1])):
    doc = pymupdf.open(f)
    name = os.path.basename(f)[:-4]
    print(f"== {name}: pages={doc.page_count}")
    for i, pg in enumerate(doc):
        if "TARGHETTA CE" in pg.get_text():
            print(f" page {i+1}")
            r = check_page(doc, pg, f"{name}_p{i+1}")
            print("  RESULT", "PASS" if r else "FAIL")
            allok &= r
print("ALL", "PASS" if allok else "FAIL")
