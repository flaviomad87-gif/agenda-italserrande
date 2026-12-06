// Documento preventivo: stessa impaginazione dell'app Preventivi originale (blocchi, auto-fit, multipagina, PDF A4).
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";

export const DEFAULT_LAYOUT = {
  logoHeightMm: 30, titleSizePt: 30, addressSizePt: 8, titlePosition: "above", logoAlign: "left", titleAlign: "left",
  showBorder: true, headerGapMm: 4, paymentSizePt: 10, paymentPosition: "below-totals", paymentAlign: "left",
  paymentGapMm: 6, paymentBold: false, autoFit: true, balancePages: true, minCompactScale: 0.7,
};
export const VAT_RATES = [0, 4, 5, 10, 22];
export const QUOTE_STATUS = [
  { value: "draft", label: "Bozza", cls: "bg-gray-100 text-gray-800 border-gray-300" },
  { value: "sent", label: "Inviato", cls: "bg-blue-50 text-blue-800 border-blue-300" },
  { value: "accepted", label: "Accettato", cls: "bg-green-50 text-green-800 border-green-300" },
  { value: "rejected", label: "Rifiutato", cls: "bg-red-50 text-red-800 border-red-300" },
];

const toNum = (v) => {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};
export const quoteTotal = (q) => (q?.lineItems || []).reduce((s, li) => s + toNum(li?.amount), 0);
export function money(v) {
  const t = toNum(v);
  const [i, d] = Math.abs(t).toFixed(2).split(".");
  return `${t < 0 ? "-" : ""}${i.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${d}`;
}
export function qDate(v) {
  if (!v) return "";
  const s = String(v);
  const d = s.length === 10 ? new Date(`${s}T00:00:00`) : new Date(s);
  if (Number.isNaN(d.getTime())) return s;
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}
export function quoteFileName(q) {
  const n = String(q.number || "").replace(/\D/g, "");
  const y = q.date ? String(q.date).slice(0, 4) : new Date().getFullYear();
  return `Preventivo-${n.replace(/^0+/, "") || n || "0"}-${y}.pdf`;
}

const G3 = "grid grid-cols-[1fr_110px_70px]";
const al = (a) => (a === "center" ? "text-center" : a === "right" ? "text-right" : "text-left");

function buildBlocks(q, c, L) {
  const logo = c.logoDataUrl || "/italserrande-logo.png";
  const info = (
    <div className={`leading-snug text-black ${L.logoAlign === "right" ? "text-left" : "text-right"}`} style={{ fontSize: `${L.addressSizePt}pt` }}>
      {c.address && <div>{c.address}</div>}
      {(c.vat || c.fiscalCode) && <div>{c.vat && `P.iva ${c.vat}`}{c.vat && c.fiscalCode && " - "}{c.fiscalCode && `C.F. ${c.fiscalCode}`}</div>}
      {c.reaNumber && <div>Reg. imprese C.C.I.A.A. {c.reaNumber}</div>}
      {c.shareCapital && <div>Cap. Soc. {c.shareCapital}</div>}
      {(c.phone || c.office) && <div>{c.phone && `tel: ${c.phone}`}{c.phone && c.office && " / "}{c.office && `ufficio: ${c.office}`}</div>}
      {c.email && <div>e-mail: {c.email}</div>}
    </div>
  );
  const title = (
    <h1 className={`font-heading font-bold tracking-tight text-black whitespace-nowrap ${al(L.titleAlign)}`} style={{ fontSize: `${L.titleSizePt}pt`, lineHeight: 1.1, paddingTop: "4mm", paddingBottom: "2mm" }}>
      {c.name}
    </h1>
  );
  const img = <img src={logo} alt={c.name} className="w-auto flex-shrink-0 self-start object-contain" style={{ height: `${L.logoHeightMm}mm` }} />;
  const border = L.showBorder ? "border-b-2 border-black pb-2" : "";
  const rev = L.logoAlign === "right" ? "flex-row-reverse" : "";
  const header =
    L.titlePosition === "above" ? (
      <div>
        <div className={border} style={{ marginBottom: `${L.headerGapMm / 2}mm` }}>{title}</div>
        <div className={`flex items-start gap-4 ${rev}`} style={{ marginTop: `${L.headerGapMm}mm` }}>{img}<div className="min-w-0 flex-1">{info}</div></div>
      </div>
    ) : (
      <div className={`flex items-end gap-4 ${rev}`}>
        {img}
        <div className={`min-w-0 flex-1 ${border}`}><div className="mb-1" style={{ paddingBottom: "2mm" }}>{info}</div>{title}</div>
      </div>
    );
  const client = (
    <div className="grid grid-cols-[1fr_auto] gap-0 border-b border-gray-400" style={{ marginTop: `${L.headerGapMm}mm` }}>
      <div className="py-5 pr-6">
        <div className="flex gap-4">
          <div className="min-w-[70px] font-bold text-black">Cliente:</div>
          <div className="whitespace-pre-line text-black">
            {q.clientName || <span className="text-gray-400">—</span>}
            {q.clientAddress && `\n${q.clientAddress}`}
          </div>
        </div>
      </div>
      <div className="min-w-[220px] border-l border-gray-400 py-5 pl-6">
        <div className="mb-1 flex gap-3"><span className="font-bold">Preventivo:</span><span className="ml-auto font-mono">{q.number || "—"}</span></div>
        <div className="flex gap-3"><span className="font-bold">Data:</span><span className="ml-auto font-mono">{qDate(q.date)}</span></div>
      </div>
    </div>
  );
  const th = (
    <div className={`${G3} border-b border-gray-400`}>
      <div className="py-3 pr-6 font-bold text-black">Descrizione</div>
      <div className="border-l border-gray-400 px-3 py-3 text-right font-bold text-black">Importo €</div>
      <div className="border-l border-gray-400 px-3 py-3 text-right font-bold text-black">C. Iva</div>
    </div>
  );
  const cols = <><div className="border-l border-gray-400" /><div className="border-l border-gray-400" /></>;
  const subject = q.subject ? <div className={G3}><div className="pr-6 pt-4 font-semibold text-black">OGGETTO: {q.subject}.</div>{cols}</div> : null;
  const items = (q.lineItems || []).flatMap((li, idx) => {
    const lines = String(li.description || "").split("\n");
    const n = lines.length;
    const chunks = n <= 3 ? [lines] : [lines.slice(0, 2), ...lines.slice(2, n - 2).map((l) => [l]), lines.slice(n - 2)];
    return chunks.map((ch, ci) => {
      const first = ci === 0;
      const pad = `${first ? "pt-3" : ""} ${ci === chunks.length - 1 ? "pb-3" : ""}`;
      return {
        key: `item-${li.id || idx}-${ci}`,
        node: (
          <div className={G3}>
            <div className={`${pad} min-w-0 break-words pr-6 text-black [overflow-wrap:anywhere]`}>
              {n === 1 && !ch.join("").trim() ? <span className="text-gray-400">—</span> : ch.map((l, k) => <div key={k}>{l.trim() ? l : "\u00a0"}</div>)}
            </div>
            <div className={`${pad} border-l border-gray-400 px-3 text-right text-black`}>{first ? money(li.amount) : ""}</div>
            <div className={`${pad} border-l border-gray-400 px-3 text-right text-black`}>{first ? `${li.vatRate}%` : ""}</div>
          </div>
        ),
      };
    });
  });
  const footerNote = q.footerNote ? <div className={G3}><div className="pb-4 pr-6 pt-8 text-black">{q.footerNote}</div>{cols}</div> : null;
  const pay = q.paymentTerms ? (
    <div style={{ marginTop: `${L.paymentGapMm}mm` }} className={`pt-2 ${al(L.paymentAlign)}`}>
      <div className="mb-1 font-bold text-black">Modalità di pagamento:</div>
      <div className={`whitespace-pre-line leading-relaxed text-black ${L.paymentBold ? "font-semibold" : ""}`} style={{ fontSize: `${L.paymentSizePt}pt` }}>{q.paymentTerms}</div>
    </div>
  ) : null;
  const totals = (
    <div className="border-t-2 border-black">
      <div className="grid grid-cols-[1fr_auto] gap-6 py-3 font-bold">
        <div className="text-right">Tot. Imponibile (IVA ESCLUSA)</div>
        <div className="min-w-[120px] text-right font-mono">€ {money(quoteTotal(q))}</div>
      </div>
    </div>
  );
  const notes = q.notes ? (
    <div className="mt-4 border-t border-gray-300 pt-3">
      <div className="mb-1 font-bold text-black">Note:</div>
      <div className="whitespace-pre-line text-[10pt] text-black">{q.notes}</div>
    </div>
  ) : null;
  const repeat = [{ key: "header", node: header }, { key: "client", node: client }, { key: "table-header", node: th }];
  const content = [...(subject ? [{ key: "subject", node: subject }] : []), ...items, ...(footerNote ? [{ key: "footer-note", node: footerNote }] : [])];
  return {
    repeat, content, top: [...repeat, ...content],
    footer: [
      ...(L.paymentPosition === "above-totals" && pay ? [{ key: "pay-above", node: pay }] : []),
      { key: "totals", node: totals },
      ...(L.paymentPosition === "below-totals" && pay ? [{ key: "pay-below", node: pay }] : []),
      ...(notes ? [{ key: "notes", node: notes }] : []),
    ],
  };
}


// Stile "Moderno e pulito": blu Italserrande, totale in riquadro, garanzia/tempi, dati chiusura, QR conferma e firme
const BLU = "#0047AB";
const lab = "text-[7.5pt] font-bold uppercase tracking-[0.14em]";
export const quoteStyle = (q) => (q?.extra?.stile === "classico" ? "classico" : "moderno");

function addDays(v, n) {
  const d = new Date(`${String(v || "").slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime()) || !n) return "";
  d.setDate(d.getDate() + Number(n));
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

function QrConferma({ q, c }) {
  const [src, setSrc] = useState("");
  const tel = `39${String(c.phone || "337743730").replace(/\D/g, "").replace(/^39/, "")}`;
  const msg = `Buongiorno, confermo il preventivo n. ${q.number || ""} del ${qDate(q.date)}${q.clientName ? ` (${q.clientName})` : ""}.`;
  useEffect(() => {
    let vivo = true;
    import("qrcode").then(({ default: QR }) =>
      QR.toDataURL(`https://wa.me/${tel}?text=${encodeURIComponent(msg)}`, { margin: 0, width: 260 }).then((u) => vivo && setSrc(u)),
    );
    return () => {
      vivo = false;
    };
  }, [tel, msg]);
  return src ? <img src={src} alt="QR conferma" style={{ width: "22mm", height: "22mm" }} /> : <div style={{ width: "22mm", height: "22mm" }} />;
}

function vatGroups(q) {
  const g = {};
  (q.lineItems || []).forEach((li) => {
    const r = toNum(li.vatRate);
    g[r] = (g[r] || 0) + (toNum(li.amount) * r) / 100;
  });
  return Object.entries(g).filter(([r]) => Number(r) > 0);
}

function buildModern(q, c, L) {
  const x = q.extra || {};
  const agenda = x.logo !== "preventivi";
  const logo = agenda ? "/logo-hd.jpg" : c.logoDataUrl || "/italserrande-logo.png";
  const valido = addDays(q.date, x.validita);
  const header = (
    <div>
      <div className="flex items-start justify-between gap-6">
        <img src={logo} alt={c.name} className="w-auto object-contain" style={agenda ? { height: "30mm", maxWidth: "88mm" } : { height: `${Math.max(L.logoHeightMm, 38)}mm`, maxWidth: "95mm" }} />
        <div className="text-right text-[8pt] leading-relaxed text-stone-600">
          <div className="mb-[1.5mm] font-heading font-extrabold leading-none tracking-tight text-black" style={{ fontSize: agenda ? "15pt" : "22pt" }}>{c.name}</div>
          {c.address && <div>{c.address}</div>}
          {(c.vat || c.fiscalCode) && <div>{c.vat && `P.IVA ${c.vat}`}{c.vat && c.fiscalCode && c.fiscalCode !== c.vat && ` · C.F. ${c.fiscalCode}`}</div>}
          {c.reaNumber && <div>C.C.I.A.A. {c.reaNumber}{c.shareCapital && ` · Cap. Soc. ${c.shareCapital}`}</div>}
          {(c.phone || c.office) && <div>{c.office && `Tel. ${c.office}`}{c.phone && c.office && " · "}{c.phone && `Cell. ${c.phone}`}</div>}
          {c.email && <div>{c.email}</div>}
        </div>
      </div>
      <div className="mt-[7mm] flex items-end justify-between pb-[3mm]" style={{ borderBottom: `2.5px solid ${BLU}` }}>
        <h1 className="font-heading font-extrabold tracking-tight" style={{ color: BLU, fontSize: "30pt", lineHeight: 1.15, paddingBottom: "1mm" }}>Preventivo</h1>
        <div className="text-right text-[9pt] leading-snug text-stone-600">
          <div>N. <b className="text-black">{q.number || "—"}</b></div>
          <div>Data <b className="text-black">{qDate(q.date)}</b></div>
          {valido && <div>Valido fino al <b className="text-black">{valido}</b></div>}
        </div>
      </div>
    </div>
  );
  const client = (
    <div className="grid grid-cols-2 gap-8 pb-[4mm] pt-[5mm]">
      <div>
        <div className={lab} style={{ color: BLU }}>Cliente</div>
        <div className="font-bold text-black">{q.clientName || "—"}</div>
        {q.clientAddress && <div className="whitespace-pre-line text-black">{q.clientAddress}</div>}
      </div>
      {q.subject && (
        <div>
          <div className={lab} style={{ color: BLU }}>Oggetto</div>
          <div className="text-black">{q.subject}</div>
        </div>
      )}
    </div>
  );
  const ch = x.chiusura || {};
  const chItems = [["Tipo di chiusura", ch.tipo], ["Misure", ch.misure], ["Azionamento", ch.azionamento], ["Norme di riferimento", ch.norme]].filter(([, v]) => v);
  const chiusura = chItems.length ? (
    <div className="mb-[4mm] grid overflow-hidden rounded-[3mm]" style={{ gridTemplateColumns: `repeat(${chItems.length}, 1fr)`, background: "#F2F6FC" }}>
      {chItems.map(([k, v], i) => (
        <div key={k} className="px-[3mm] py-[2.5mm]" style={i ? { borderLeft: "1px solid #dbe5f4" } : undefined}>
          <div className={`${lab} text-stone-500`}>{k}</div>
          <div className="text-[9.5pt] text-black">{v}</div>
        </div>
      ))}
    </div>
  ) : null;
  const MG = "grid grid-cols-[1fr_100px_50px] gap-x-3";
  const th = (
    <div className={`${MG} border-b border-stone-200 py-[2mm] ${lab} text-stone-500`}>
      <div>Descrizione</div>
      <div className="text-right">Importo</div>
      <div className="text-right">IVA</div>
    </div>
  );
  const items = (q.lineItems || []).flatMap((li, idx) => {
    const lines = String(li.description || "").split("\n");
    const n = lines.length;
    const chunks = n <= 3 ? [lines] : [lines.slice(0, 2), ...lines.slice(2, n - 2).map((l) => [l]), lines.slice(n - 2)];
    return chunks.map((cl, ci) => {
      const first = ci === 0;
      const last = ci === chunks.length - 1;
      return {
        key: `m-item-${li.id || idx}-${ci}`,
        node: (
          <div className={`${MG} ${first ? "pt-[3mm]" : ""} ${last ? "border-b border-stone-100 pb-[3mm]" : ""}`}>
            <div className="min-w-0 break-words [overflow-wrap:anywhere]">
              {cl.map((l, k) => (
                <div key={k} className={first && k === 0 ? "font-semibold text-black" : "text-[9.5pt] text-stone-600"}>{l.trim() ? l : "\u00a0"}</div>
              ))}
            </div>
            <div className="text-right font-mono text-black">{first ? `€ ${money(li.amount)}` : ""}</div>
            <div className="text-right text-black">{first ? `${toNum(li.vatRate)}%` : ""}</div>
          </div>
        ),
      };
    });
  });
  const imp = quoteTotal(q);
  const ivas = vatGroups(q);
  const totale = imp + ivas.reduce((s, [, v]) => s + v, 0);
  const totals = (
    <div className="ml-auto w-[88mm] rounded-[4mm] px-[6mm] py-[4mm] text-white" style={{ background: BLU }}>
      <div className="flex justify-between text-[9pt] opacity-90"><span>Imponibile</span><span className="font-mono">€ {money(imp)}</span></div>
      {ivas.map(([r, v]) => (
        <div key={r} className="mt-[1mm] flex justify-between text-[9pt] opacity-90"><span>IVA {r}%</span><span className="font-mono">€ {money(v)}</span></div>
      ))}
      <div className="mt-[2.5mm] flex items-baseline justify-between border-t border-white/30 pt-[2.5mm]">
        <span className="text-[10pt]">Totale</span>
        <b className="font-mono" style={{ fontSize: "19pt" }}>€ {money(totale)}</b>
      </div>
    </div>
  );
  const chips = [["Garanzia parti elettroniche", x.garanzia], ["Consegna", x.consegna], ["Installazione", x.installazione], ["Incluso", x.incluso]].filter(([, v]) => v);
  const chipBox = chips.length ? (
    <div className="mt-[5mm] grid gap-[2.5mm]" style={{ gridTemplateColumns: `repeat(${chips.length}, 1fr)` }}>
      {chips.map(([k, v]) => (
        <div key={k} className="rounded-[3mm] px-[3mm] py-[2.5mm]" style={{ background: "#F2F6FC" }}>
          <div className={`${lab} text-stone-500`}>{k}</div>
          <div className="text-[10pt] font-bold" style={{ color: BLU }}>{v}</div>
        </div>
      ))}
      {x.garanzia && (
        <div className="text-[7.5pt] leading-snug text-stone-500" style={{ gridColumn: "1 / -1" }} data-testid="quote-garanzia-nota">
          La garanzia copre solo motore, centralina e componenti elettrici/elettronici. Sono escluse le parti meccaniche (doghe, molle, guide, cuscinetti, catene, cerniere) e i danni da usura, urti o uso improprio.
        </div>
      )}
    </div>
  ) : null;
  const pay = q.paymentTerms ? (
    <div className="mt-[5mm]">
      <div className={lab} style={{ color: BLU }}>Modalità di pagamento</div>
      <div className="whitespace-pre-line text-[9pt] leading-relaxed text-black">{q.paymentTerms}</div>
    </div>
  ) : null;
  const qr = x.qr !== false ? (
    <div className="mt-[5mm] flex items-center gap-[4mm] rounded-[3mm] px-[4mm] py-[3mm]" style={{ border: "1px dashed #b6c8e6" }}>
      <QrConferma q={q} c={c} />
      <div className="text-[9pt] text-black">
        <div className="text-[11pt] font-bold" style={{ color: BLU }}>Ti va bene? Confermalo in pochi secondi</div>
        Inquadra il QR con la fotocamera: si apre WhatsApp con il messaggio di conferma già scritto. Oppure chiama il {c.phone || "337 743730"}.
      </div>
    </div>
  ) : null;
  const firme = x.firme !== false ? (
    <div className="mt-[9mm] grid grid-cols-2 gap-[12mm] text-[8.5pt] text-stone-600">
      <div className="border-t border-stone-400 pt-[1.5mm]">Per {c.name}</div>
      <div className="border-t border-stone-400 pt-[1.5mm]">{q.footerNote || "Firma e timbro per accettazione."}</div>
    </div>
  ) : q.footerNote ? (
    <div className="mt-[5mm] text-[9pt] text-black">{q.footerNote}</div>
  ) : null;
  const notes = q.notes ? (
    <div className="mt-[4mm] border-t border-stone-200 pt-[2mm]">
      <div className={`${lab} text-stone-500`}>Note</div>
      <div className="whitespace-pre-line text-[9pt] text-black">{q.notes}</div>
    </div>
  ) : null;
  const repeat = [{ key: "header", node: header }, { key: "client", node: client }, ...(chiusura ? [{ key: "chiusura", node: chiusura }] : []), { key: "table-header", node: th }];
  const footer = [totals, chipBox, pay, qr, firme, notes].filter(Boolean).map((node, i) => ({ key: `m-foot-${i}`, node }));
  return { repeat, content: items, top: [...repeat, ...items], footer };
}

// Stesso algoritmo dell'app originale: 1 pagina, 1 pagina ridotta (auto-fit) o piu' pagine bilanciate
function planPages(heights, footerH, L, repeatCount, contentCount, MAX = 985) {
  const sum = heights.reduce((a, b) => a + b, 0);
  const need = sum + footerH + 32;
  const all = heights.map((_, i) => i);
  if (need <= MAX) return { mode: "single", scale: 1, pages: [{ idx: all }] };
  if (L.autoFit) {
    const sc = 0.94 * (MAX / need);
    if (sc >= (L.minCompactScale ?? 0.7)) return { mode: "scaled", scale: sc, pages: [{ idx: all }] };
  }
  const rep = heights.slice(0, repeatCount).reduce((a, b) => a + b, 0);
  const ch = heights.slice(repeatCount, repeatCount + contentCount);
  const foot = footerH + 32;
  const cap = MAX - rep;
  const pages = [];
  let cur = { idx: [], h: 0 };
  ch.forEach((h, i) => {
    const lim = cap - (i === ch.length - 1 ? foot : 0);
    if (cur.idx.length && cur.h + h > lim) { pages.push(cur); cur = { idx: [], h: 0 }; }
    cur.idx.push(i);
    cur.h += h;
  });
  if (cur.idx.length) pages.push(cur);
  const last = pages[pages.length - 1];
  if (!last || last.h + foot > cap) pages.push({ idx: [], h: 0 });
  if (L.balancePages !== false && pages.length >= 2) {
    const e = pages.length - 1, lp = pages[e];
    const target = Math.max(0.55 * cap, foot + 0.15 * cap);
    let guard = 0;
    while (lp.h + foot < target && pages[e - 1]?.idx.length > 1 && guard++ < 50) {
      const prev = pages[e - 1], k = prev.idx[prev.idx.length - 1], h = ch[k] || 0;
      if (lp.h + h + foot > cap || prev.h - h < 0.55 * cap) break;
      prev.idx.pop(); prev.h -= h; lp.idx.unshift(k); lp.h += h;
    }
  }
  return { mode: "multi", scale: 1, pages };
}

const BASE_FONT = { fontFamily: '"IBM Plex Sans", sans-serif', fontSize: "10.5pt", lineHeight: 1.45 };

// Misura i blocchi fuori schermo e disegna le pagine A4. pageClass: "a4-page" (schermo) o "a4-page-doc" (PDF)
export function QuotePages({ quote, company, pageClass = "a4-page", onReady }) {
  const L = { ...DEFAULT_LAYOUT, ...(company?.templateLayout || {}) };
  const B = (quoteStyle(quote) === "classico" ? buildBlocks : buildModern)(quote, company, L);
  const topRef = useRef(null);
  const footRef = useRef(null);
  const [plan, setPlan] = useState(null);
  const sig = JSON.stringify([quote, company]);

  useLayoutEffect(() => {
    const measure = () => {
      if (!topRef.current || !footRef.current) return;
      const hs = Array.from(topRef.current.children).map((e) => e.offsetHeight);
      setPlan(planPages(hs, footRef.current.offsetHeight, L, B.repeat.length, B.content.length));
    };
    const imgs = Array.from(topRef.current?.querySelectorAll("img") || []);
    Promise.all(imgs.map((i) => (i.complete ? null : new Promise((r) => { i.onload = r; i.onerror = r; setTimeout(r, 2500); })))).then(measure);
    measure();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  useLayoutEffect(() => {
    if (plan && onReady) onReady(plan);
  }, [plan, onReady]);

  const n = plan ? plan.pages.length : 1;
  const render = (blocks) => blocks.map((b) => <div key={b.key}>{b.node}</div>);
  return (
    <div style={BASE_FONT}>
      <div aria-hidden="true" style={{ position: "absolute", visibility: "hidden", pointerEvents: "none", width: "178mm", left: -99999, top: 0, ...BASE_FONT }}>
        <div ref={topRef}>{render(B.top)}</div>
        <div ref={footRef}>{render(B.footer)}</div>
      </div>
      {(plan?.pages || [{ idx: B.top.map((_, i) => i) }]).map((p, i) => {
        const isLast = i === n - 1;
        const multi = plan?.mode === "multi";
        const blocks = (multi ? p.idx.map((k) => B.content[k]) : p.idx.map((k) => B.top[k])).filter(Boolean);
        const scaled = plan?.mode === "scaled";
        return (
          <div className={pageClass} key={i} data-testid={`quote-a4-page-${i + 1}`}>
            {quoteStyle(quote) === "moderno" && quote.extra?.filigrana !== false && (
              <img src="/logo-hd.jpg" alt="" aria-hidden="true" data-testid={`quote-watermark-${i + 1}`} style={{ position: "absolute", left: "50%", top: "50%", width: "165mm", transform: "translate(-50%, -50%) rotate(-18deg)", opacity: 0.06, pointerEvents: "none", zIndex: 0 }} />
            )}
            <div className="a4-page-content" style={{ zIndex: 1 }}>
              {scaled ? (
                <div style={{ transform: `scale(${plan.scale})`, transformOrigin: "top left", width: `${100 / plan.scale}%`, height: `${100 / plan.scale}%`, flexShrink: 0, display: "flex", flexDirection: "column" }}>
                  <div className="a4-page-top">{render(blocks)}</div>
                  <div className="a4-page-footer">{render(B.footer)}</div>
                </div>
              ) : (
                <>
                  <div className="a4-page-top">{multi && render(B.repeat)}{render(blocks)}</div>
                  {isLast && <div className="a4-page-footer">{render(B.footer)}</div>}
                </>
              )}
            </div>
            {n > 1 && pageClass === "a4-page" && <div className="a4-page-number">Pagina {i + 1} di {n}</div>}
          </div>
        );
      })}
    </div>
  );
}

// PDF identico all'app originale: ogni pagina A4 renderizzata e catturata come immagine
export async function buildQuotePdf(quote, company) {
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:0;top:0;width:210mm;background:#fff;color:#000;opacity:0;pointer-events:none;z-index:-1;";
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    await new Promise((resolve) => root.render(<QuotePages quote={quote} company={company} pageClass="a4-page-doc" onReady={resolve} />));
    await new Promise((r) => setTimeout(r, 400));
    if (document.fonts?.ready) await document.fonts.ready.catch(() => {});
    const [{ default: jsPDF }, { default: html2canvas }] = await Promise.all([import("jspdf"), import("html2canvas")]);
    const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
    const pages = Array.from(host.querySelectorAll(".a4-page-doc"));
    for (let i = 0; i < pages.length; i++) {
      const canvas = await html2canvas(pages[i], { scale: mobile ? 1.5 : 2, useCORS: true, backgroundColor: "#ffffff", windowWidth: 794, logging: false, imageTimeout: 4000 });
      if (i > 0) pdf.addPage();
      pdf.addImage(canvas.toDataURL("image/jpeg", 0.95), "JPEG", 0, 0, 210, 297, undefined, "FAST");
    }
    return pdf.output("blob");
  } finally {
    root.unmount();
    host.remove();
  }
}
