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

const LOGO_R = 1304 / 484;

// Logo a colori convertito per stampa termica alla risoluzione esatta: scritte nere piene, cancello retinato leggero
async function logoTermico(wmm, k) {
  const im = await loadImg("/logo-hd.jpg");
  const w = Math.max(8, Math.round(wmm * k));
  const h = Math.round(w / LOGO_R);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d");
  x.imageSmoothingQuality = "high";
  x.drawImage(im, 0, 0, w, h);
  const id = x.getImageData(0, 0, w, h);
  const p = id.data;
  for (let i = 0; i < p.length; i += 4) {
    const g = 0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2];
    const px = (i / 4) % w;
    const py = Math.floor(i / 4 / w);
    const v = g < 85 ? 0 : g < 185 && (px + py) % 3 === 0 ? 0 : 255;
    p[i] = p[i + 1] = p[i + 2] = v;
    p[i + 3] = 255;
  }
  x.putImageData(id, 0, 0);
  return c;
}

// Testo più marcato per la stampa termica: riempimento + contorno
function marcato(ctx) {
  const fill = ctx.fillText.bind(ctx);
  ctx.fillText = (t, x, y, ...r) => {
    fill(t, x, y, ...r);
    if (ctx.globalAlpha === 0) return;
    const size = parseFloat(/([\d.]+)px/.exec(ctx.font)?.[1] || "3");
    const lw = ctx.lineWidth;
    const lj = ctx.lineJoin;
    ctx.lineWidth = size * 0.07;
    ctx.lineJoin = "round";
    ctx.strokeText(t, x, y, ...r);
    ctx.lineWidth = lw;
    ctx.lineJoin = lj;
  };
}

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
  marcato(ctx);

  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.roundRect(1, 1, wmm - 2, hmm - 2, 2);
  ctx.stroke();

  const qrSize = Math.min(wmm * 0.3, hmm - 22);
  const hasQr = !!d.public_token;
  const right = hasQr ? wmm - qrSize - 7 : wmm - 22;
  const font = (mm, bold = true) => (ctx.font = `${bold ? "bold " : ""}${mm}px Arial, Helvetica, sans-serif`);

  const lw = Math.min(31, (right - 4) * 0.58);
  const lh = lw / LOGO_R;
  ctx.drawImage(await logoTermico(lw * sc, k), 4, 2.4 + (11 - lh) / 2, lw, lh);
  const tx = 4 + lw + 2;
  const tel = `Tel. ${d.telefono || "337 743730"}`;
  const fsT = grande(ctx, tel, right - tx, 3.6);
  ctx.fillText(tel, tx, 7.9 + fsT * 0.35);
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
    font(1.9);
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

export const NUMERI = [
  ["337743730", "Cellulare 337 743730", "337 743730"],
  ["066240259", "Ufficio 06 6240259", "06 6240259"],
];

function grande(ctx, t, max, size, bold = true) {
  let fs = size;
  do ctx.font = `${bold ? "bold " : ""}${fs}px Arial, Helvetica, sans-serif`;
  while (ctx.measureText(t).width > max && (fs -= 0.2) > 1.2);
  return fs;
}

function telefono(ctx, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s / 24, s / 24);
  ctx.fill(new Path2D("M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z"));
  ctx.restore();
}

async function renderChiamata(d, formato, dpi) {
  const [w, h] = formato.split("x").map(Number);
  const k = Number(dpi) / 25.4;
  const W = Math.ceil((w * k) / 8) * 8;
  const H = Math.round(h * k);
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, W, H);
  ctx.scale(k, k);
  ctx.fillStyle = "#000";
  ctx.strokeStyle = "#000";
  ctx.imageSmoothingEnabled = false;
  marcato(ctx);
  const m = Math.max(2.5, Math.min(w, h) * 0.05);
  ctx.lineWidth = Math.max(0.4, Math.min(w, h) * 0.008);
  ctx.beginPath();
  ctx.roundRect(1, 1, w - 2, h - 2, 2.5);
  ctx.stroke();

  const [tel, , vis] = NUMERI.find(([n]) => n === d.numero) || NUMERI[0];
  const QRCode = (await import("qrcode")).default;
  const qrImg = async (size) => {
    const qc = document.createElement("canvas");
    await QRCode.toCanvas(qc, `tel:+39${tel}`, { margin: 0, width: Math.round(size * k), errorCorrectionLevel: "M" });
    return qc;
  };
  const testo = (cx, top, maxW, size) => {
    ctx.textAlign = "center";
    let y = top;
    const lh = Math.min(maxW * 0.16, size);
    const fs2 = grande(ctx, "ASSISTENZA E GUASTI", maxW, lh * 0.48);
    ctx.fillText("ASSISTENZA E GUASTI", cx, (y += fs2 * 1.2));
    y += lh * 0.25;
    const ic = lh * 0.9;
    const fs3 = grande(ctx, vis, maxW - ic - 1.5, lh * 1.05);
    const tw = ctx.measureText(vis).width;
    telefono(ctx, cx - (tw + ic + 1.5) / 2, y + fs3 * 0.12, fs3 * 0.95);
    ctx.textAlign = "left";
    ctx.fillText(vis, cx - (tw + ic + 1.5) / 2 + ic + 1.5, (y += fs3));
    ctx.textAlign = "center";
    const fs4 = grande(ctx, "Inquadra il QR per chiamare", maxW, lh * 0.4);
    ctx.fillText("Inquadra il QR per chiamare", cx, (y += fs4 * 1.9));
    ctx.textAlign = "left";
    return y;
  };

  if (w >= h * 1.15) {
    const q = Math.min(h - 2 * m, w * 0.46);
    ctx.drawImage(await qrImg(q), m, (h - q) / 2, q, q);
    const x0 = m * 2 + q;
    const maxW = w - x0 - m;
    const lw = maxW;
    const lh = lw / LOGO_R;
    const logo = await logoTermico(lw, k);
    const size = (h - lh - 2 * m) / 3.2;
    ctx.save();
    ctx.globalAlpha = 0;
    const alto = lh + 0.5 + testo(0, 0, maxW, size);
    ctx.restore();
    const top = Math.max(m, (h - alto) / 2);
    ctx.drawImage(logo, x0 + (maxW - lw) / 2, top, lw, lh);
    testo(x0 + maxW / 2, top + lh + 0.5, maxW, size);
  } else {
    const maxW = w - 2 * m;
    const lw = Math.min(maxW, (h * 0.16) * LOGO_R);
    const lh = lw / LOGO_R;
    ctx.drawImage(await logoTermico(lw, k), (w - lw) / 2, m, lw, lh);
    const fondo = h * 0.36;
    const q = Math.min(maxW * 0.85, h - lh - fondo - 2 * m);
    ctx.drawImage(await qrImg(q), (w - q) / 2, m + lh + 1.5, q, q);
    testo(w / 2, m + lh + q + 2, maxW * 0.92, (fondo - m) / 3.6);
  }
  return { cv, W, H, wmm: w, hmm: h };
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

const render = (d, f, dpi) => (d.tipo === "chiamata" ? renderChiamata(d, f, dpi) : renderLabel(d, f, dpi));
const nome = (d) => d.tipo === "chiamata" ? "Etichetta-chiamata-Italserrande" : `Targhetta-${(d.fields?.matricola || `${d.numero || ""}-${d.anno || ""}`).replace(/[^\w-]+/g, "-")}`;

export async function scaricaZpl(d, formato, dpi, share = false) {
  const zpl = toZpl(await render(d, formato, dpi));
  return shareOrDownload(new Blob([zpl], { type: "application/octet-stream" }), `${nome(d)}.zpl`, "application/octet-stream", share);
}

export async function scaricaEtichettaPdf(d, formato, dpi, share = false) {
  const { cv, wmm, hmm } = await render(d, formato, dpi);
  const doc = new jsPDF({ unit: "mm", format: [wmm, hmm], orientation: wmm > hmm ? "landscape" : "portrait", compress: true });
  doc.addImage(cv.toDataURL("image/png"), "PNG", 0, 0, wmm, hmm, undefined, "FAST");
  return shareOrDownload(doc.output("blob"), `${nome(d)}${d.tipo === "chiamata" ? "" : "-etichetta"}.pdf`, "application/pdf", share);
}
