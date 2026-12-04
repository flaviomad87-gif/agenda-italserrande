// Targhetta CE come etichetta per stampanti Zebra (ZPL) e PDF a misura etichetta
import { jsPDF } from "jspdf";
import { targhettaRows } from "./praticaPdf";

export const FORMATI = ["60x40", "70x40", "70x50", "76x51", "80x40", "80x50", "80x60", "90x60", "100x50", "100x60", "100x70", "100x75", "100x100", "100x150", "102x51", "102x76", "102x102", "104x74"].map((f) => [f, f.replace("x", " x ") + " mm"]);
export const DPI = [
  ["203", "203 dpi"],
  ["300", "300 dpi"],
];

const loadImg = (src) =>
  new Promise((ok, ko) => {
    const im = new Image();
    im.onload = () => ok(im);
    im.onerror = ko;
    im.src = src;
  });

function ceMark(ctx, x, y, h) {
  const r = h / 2;
  ctx.lineWidth = h * 0.13;
  ctx.lineCap = "butt";
  const arc = (cx) => {
    ctx.beginPath();
    ctx.arc(cx, y + r, r * 0.93, (-300 * Math.PI) / 180, (-60 * Math.PI) / 180);
    ctx.stroke();
  };
  arc(x + r);
  arc(x + r * 2.5);
  ctx.beginPath();
  ctx.moveTo(x + r * 1.6, y + r);
  ctx.lineTo(x + r * 2.9, y + r);
  ctx.stroke();
}

function fit(ctx, t, max) {
  let s = String(t || "");
  if (ctx.measureText(s).width <= max) return s;
  while (s.length > 1 && ctx.measureText(`${s}...`).width > max) s = s.slice(0, -1);
  return `${s.trim()}...`;
}

async function renderLabel(d, formato, dpi) {
  const [rw, rh] = formato.split("x").map(Number);
  const k = Number(dpi) / 25.4;
  const W = Math.ceil((rw * k) / 8) * 8;
  const H = Math.round(rh * k);
  const sc = Math.min(rw / 100, rh / 50);
  const wmm = rw / sc;
  const hmm = rh / sc;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, W, H);
  ctx.scale(k * sc, k * sc);
  ctx.fillStyle = "#000";
  ctx.strokeStyle = "#000";
  ctx.imageSmoothingEnabled = false;

  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.roundRect(1, 1, wmm - 2, hmm - 2, 2);
  ctx.stroke();

  const qrSize = Math.min(wmm * 0.3, hmm - 22);
  const hasQr = !!d.public_token;
  const right = hasQr ? wmm - qrSize - 7 : wmm - 22;
  const font = (mm, bold = true) => (ctx.font = `${bold ? "bold " : ""}${mm}px Arial, Helvetica, sans-serif`);

  const logo = await loadImg("/doc-logo.jpg");
  const lh = 10.5;
  const lw = (logo.width / logo.height) * lh;
  ctx.drawImage(logo, 4, 2.6, lw, lh);
  const tx = 4 + lw + 2;
  font(4.4);
  ctx.fillText("Italserrande S.r.l.", tx, 7.6);
  font(2, false);
  ctx.fillText(fit(ctx, "Roma (RM)", right - tx), tx, 10.4);
  ctx.fillText(fit(ctx, "Tel. 06-6240259 - italserrande@libero.it", right - tx), tx, 12.6);
  ctx.lineWidth = 0.3;
  ctx.beginPath();
  ctx.moveTo(4, 14.4);
  ctx.lineTo(right, 14.4);
  ctx.stroke();

  const rows = targhettaRows(d);
  const step = (hmm - 22) / rows.length;
  const fs = Math.min(2.8, step * 0.55);
  font(fs);
  const vx = 4 + Math.max(...rows.map(([l]) => ctx.measureText(`${l}:`).width)) + 1.5;
  rows.forEach(([l, v], i) => {
    const y = 18.6 + i * step;
    font(fs);
    ctx.fillText(`${l}:`, 4, y);
    const qx = wmm - qrSize - 4;
    const lim = !hasQr || y - fs < qrSize + 9.5 ? right : y > hmm - 11.5 ? qx + (qrSize - 12.25) / 2 - 2 : wmm - 5;
    const t = l === "Tipo" ? String(v || "").replace(/ motorizzat[ao]$/, "") : v;
    ctx.fillText(fit(ctx, t, lim - vx), vx, y);
  });

  const ceH = 7;
  const ceW = ceH * 1.75;
  if (hasQr) {
    const qx = wmm - qrSize - 4;
    const QRCode = (await import("qrcode")).default;
    const qc = document.createElement("canvas");
    await QRCode.toCanvas(qc, `${window.location.origin}/impianto/${d.public_token}`, { margin: 0, width: Math.round(qrSize * k * sc) });
    ctx.drawImage(qc, qx, 3.5, qrSize, qrSize);
    font(1.9, false);
    ctx.textAlign = "center";
    ctx.fillText("Inquadra per assistenza", qx + qrSize / 2, qrSize + 6.2);
    ctx.fillText("e manutenzione", qx + qrSize / 2, qrSize + 8.4);
    ctx.textAlign = "left";
    ceMark(ctx, qx + (qrSize - ceW) / 2, hmm - ceH - 3, ceH);
  } else {
    ceMark(ctx, wmm - ceW - 5, hmm - ceH - 3.5, ceH);
  }
  return { cv, W, H, wmm: rw, hmm: rh };
}

function toZpl({ cv, W, H }) {
  const px = cv.getContext("2d").getImageData(0, 0, W, H).data;
  const row = W / 8;
  let hex = "";
  for (let y = 0; y < H; y++) {
    for (let b = 0; b < row; b++) {
      let v = 0;
      for (let i = 0; i < 8; i++) {
        const o = (y * W + b * 8 + i) * 4;
        if (0.299 * px[o] + 0.587 * px[o + 1] + 0.114 * px[o + 2] < 150) v |= 128 >> i;
      }
      hex += v.toString(16).padStart(2, "0").toUpperCase();
    }
  }
  return `^XA^PW${W}^LL${H}^LH0,0^FO0,0^GFA,${row * H},${row * H},${row},${hex}^FS^PQ1^XZ\n`;
}

async function shareOrDownload(blob, name, type, share) {
  const file = new File([blob], name, { type });
  if (share && navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
    await navigator.share({ files: [file], title: name });
    return "shared";
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return "downloaded";
}

const nome = (d) => `Targhetta-${(d.fields?.matricola || `${d.numero || ""}-${d.anno || ""}`).replace(/[^\w-]+/g, "-")}`;

export async function scaricaZpl(d, formato, dpi, share = false) {
  const zpl = toZpl(await renderLabel(d, formato, dpi));
  return shareOrDownload(new Blob([zpl], { type: "application/octet-stream" }), `${nome(d)}.zpl`, "application/octet-stream", share);
}

export async function scaricaEtichettaPdf(d, formato, dpi, share = false) {
  const { cv, wmm, hmm } = await renderLabel(d, formato, dpi);
  const doc = new jsPDF({ unit: "mm", format: [wmm, hmm], orientation: wmm > hmm ? "landscape" : "portrait", compress: true });
  doc.addImage(cv.toDataURL("image/png"), "PNG", 0, 0, wmm, hmm, undefined, "FAST");
  return shareOrDownload(doc.output("blob"), `${nome(d)}-etichetta.pdf`, "application/pdf", share);
}
