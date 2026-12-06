# Analyse PDF headers (HD logo, company lines, separator line, title) for overlaps/clipping
import sys, glob, pymupdf

def inter(a, b, tol=0.3):
    return a.x0 < b.x1 - tol and b.x0 < a.x1 - tol and a.y0 < b.y1 - tol and b.y0 < a.y1 - tol

def analyse(path, verbose=False):
    doc = pymupdf.open(path)
    issues, summary = [], []
    for pno, page in enumerate(doc):
        W, H = page.rect.width, page.rect.height
        imgs = []
        for info in page.get_image_info(xrefs=True):
            imgs.append((info["width"], info["height"], pymupdf.Rect(info["bbox"])))
        hd = [r for w, h, r in imgs if (w, h) == (1304, 484)]
        bw = [r for w, h, r in imgs if (w, h) == (390, 599)]
        spans = []
        for b in page.get_text("dict")["blocks"]:
            for l in b.get("lines", []):
                for s in l["spans"]:
                    if s["text"].strip():
                        bb = pymupdf.Rect(s["bbox"]); oy = s["origin"][1]
                        spans.append((s["text"], pymupdf.Rect(bb.x0, oy - 0.72 * s["size"], bb.x1, oy + 0.21 * s["size"]), s["size"], s["color"]))
        if bw:
            summary.append(f"p{pno+1}: B/W logo x{len(bw)}")
        if not hd:
            continue
        logo = hd[0]
        # separator line: filled thin rect spanning width under logo
        lines = []
        for d in page.get_drawings():
            r = d["rect"]
            if r.width > 400 and r.height < 3 and r.y0 > logo.y0:
                lines.append((r, d.get("fill") or d.get("color")))
        lines.sort(key=lambda x: x[0].y0)
        sep = lines[0] if lines else None
        head = [s for s in spans if s[1].y1 <= (sep[0].y0 + 1 if sep else logo.y1 + 20)]
        below = [s for s in spans if sep and s[1].y0 >= sep[0].y1 - 1]
        title = min(below, key=lambda s: s[1].y0) if below else None
        col = tuple(round(c, 2) for c in sep[1]) if sep else None
        summary.append(f"p{pno+1}: logo {tuple(round(v,1) for v in logo)} ratio={logo.width/logo.height:.3f} sep_y={round(sep[0].y0,1) if sep else None} sep_x=({round(sep[0].x0,1) if sep else ''}-{round(sep[0].x1,1) if sep else ''}) col={col} heads={len(head)} title='{title[0][:40] if title else None}'@{round(title[1].y0,1) if title else None}")
        if abs(logo.width / logo.height - 1304 / 484) > 0.02:
            issues.append(f"p{pno+1}: logo distorted")
        if logo.x0 < 0 or logo.y0 < 0 or logo.x1 > W:
            issues.append(f"p{pno+1}: logo clipped")
        if not sep:
            issues.append(f"p{pno+1}: no separator line")
        else:
            if sep[0].y0 < logo.y1:
                issues.append(f"p{pno+1}: separator overlaps logo")
        for t, r, sz, c in head:
            if inter(r, logo):
                issues.append(f"p{pno+1}: header text '{t}' overlaps logo")
            if r.x1 > W - 20 or r.x0 < 20:
                issues.append(f"p{pno+1}: header text '{t}' near/over edge {r}")
            if "Italserrande S.r.l." in t:
                issues.append(f"p{pno+1}: separate 'Italserrande S.r.l.' text in header")
        for i in range(len(head)):
            for j in range(i + 1, len(head)):
                if inter(head[i][1], head[j][1], 0.1):
                    issues.append(f"p{pno+1}: header texts overlap '{head[i][0]}' / '{head[j][0]}'")
        if title and sep and title[1].y0 < sep[0].y1:
            issues.append(f"p{pno+1}: title overlaps sep")
        for t, r, sz, c in spans:
            if r.x1 > W + 0.5 or r.y1 > H + 0.5 or r.x0 < -0.5:
                issues.append(f"p{pno+1}: text clipped '{t[:30]}'")
        if verbose:
            for t, r, sz, c in head:
                print("   H", round(r.x0,1), round(r.y0,1), round(r.x1,1), round(r.y1,1), sz, t)
    return doc.page_count, summary, issues

if __name__ == "__main__":
    verbose = "-v" in sys.argv
    files = [a for a in sys.argv[1:] if a != "-v"]
    for f in sorted(sum([glob.glob(a) for a in files], [])):
        n, summ, iss = analyse(f, verbose)
        print(f"== {f} pages={n} hd_headers={sum(1 for s in summ if 'logo (' in s)} issues={len(iss)}")
        if verbose:
            for s in summ: print("  ", s)
        for i in iss: print("   !!", i)
