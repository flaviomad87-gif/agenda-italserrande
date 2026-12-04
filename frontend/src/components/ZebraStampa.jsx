import { useState } from "react";
import { Printer, Loader2, FileDown, Share2 } from "lucide-react";
import { toast } from "sonner";
import { FORMATI, DPI } from "../lib/zebraLabel";

const KEY = "zebra-etichetta";
const load = () => {
  try {
    return { formato: "100x50", dpi: "203", ...JSON.parse(localStorage.getItem(KEY) || "{}") };
  } catch {
    return { formato: "100x50", dpi: "203" };
  }
};

const PROVA = () => ({
  public_token: "prova",
  data: new Date().toISOString().slice(0, 10),
  fields: {
    tipo_chiusura: "avvolgibile",
    modello: "ETICHETTA DI PROVA",
    matricola: "PROVA",
    larghezza: "3000",
    altezza: "2800",
    alimentazione: "230 V ~ 50 Hz",
  },
});

export default function ZebraStampa({ save, prova = false }) {
  const [cfg, setCfg] = useState(load);
  const [busy, setBusy] = useState("");
  const set = (k, v) => {
    const n = { ...cfg, [k]: v };
    setCfg(n);
    localStorage.setItem(KEY, JSON.stringify(n));
  };

  const custom = cfg.formato.endsWith(" ") || !FORMATI.some(([v]) => v === cfg.formato);
  const dim = cfg.formato.trim().split("x");
  const formato = `${Math.min(220, Math.max(30, Number(dim[0]) || 80))}x${Math.min(220, Math.max(30, Number(dim[1]) || 60))}`;

  const run = async (tipo) => {
    setBusy(tipo);
    try {
      const saved = prova ? PROVA() : await save();
      if (!saved) return;
      const z = await import("../lib/zebraLabel");
      const fn = tipo === "zpl" ? z.scaricaZpl : z.scaricaEtichettaPdf;
      const esito = await fn(saved, formato, cfg.dpi, tipo === "share");
      if (esito === "downloaded") toast.success("File scaricato: lo trovi in File → Download");
    } catch (err) {
      if (err?.name !== "AbortError") toast.error("Impossibile creare l'etichetta");
    } finally {
      setBusy("");
    }
  };

  const sel = "h-10 w-full rounded-xl border border-stone-300 bg-white px-2 text-sm";
  return (
    <section className="space-y-2 rounded-xl border border-stone-200 bg-stone-50 p-3" data-testid={prova ? "zebra-prova" : "zebra-stampa"}>
      <div className="flex items-center gap-2 text-sm font-semibold text-stone-800">
        <Printer className="h-4 w-4" /> {prova ? "Etichetta di prova per la Zebra (dati di esempio)" : "Targhetta su stampante Zebra (ZD421)"}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <select
          value={custom ? "altra" : cfg.formato}
          onChange={(e) => set("formato", e.target.value === "altra" ? "80x60 " : e.target.value)}
          className={sel}
          data-testid={prova ? "zebra-prova-formato" : "zebra-formato"}
        >
          {FORMATI.map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
          <option value="altra">Altra misura…</option>
        </select>
        <select value={cfg.dpi} onChange={(e) => set("dpi", e.target.value)} className={sel} data-testid={prova ? "zebra-prova-dpi" : "zebra-dpi"}>
          {DPI.map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
      </div>
      {custom && (
        <div className="grid grid-cols-2 gap-2">
          {[["Larghezza mm", 0], ["Altezza mm", 1]].map(([l, i]) => (
            <label key={l} className="text-[11px] font-semibold text-stone-500">
              {l}
              <input
                type="number"
                inputMode="numeric"
                min={30}
                max={220}
                value={dim[i]}
                onChange={(e) => {
                  const n = [...dim];
                  n[i] = e.target.value;
                  set("formato", `${n[0]}x${n[1]} `);
                }}
                className="mt-1 h-10 w-full rounded-xl border border-stone-300 bg-white px-2 text-sm font-normal text-stone-800"
                data-testid={`${prova ? "zebra-prova" : "zebra"}-${i ? "altezza" : "larghezza"}`}
              />
            </label>
          ))}
        </div>
      )}
      <button type="button" onClick={() => run("pdf")} disabled={!!busy} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-stone-900 text-sm font-semibold text-white disabled:opacity-60" data-testid={prova ? "zebra-prova-pdf" : "zebra-pdf"}>
        {busy === "pdf" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />} {prova ? "Scarica PDF etichetta di prova" : "Scarica PDF targhetta"}
      </button>
      <button type="button" onClick={() => run("zpl")} disabled={!!busy} className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white text-sm font-semibold text-stone-800 disabled:opacity-60" data-testid={prova ? "zebra-prova-zpl" : "zebra-zpl"}>
        {busy === "zpl" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />} Scarica file Zebra (.zpl)
      </button>
      <button type="button" onClick={() => run("share")} disabled={!!busy} className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl text-xs font-semibold text-stone-600 hover:bg-stone-100 disabled:opacity-60" data-testid={prova ? "zebra-prova-share" : "zebra-share"}>
        {busy === "share" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Share2 className="h-3.5 w-3.5" />} Invia il PDF a un'altra app
      </button>
      <p className="text-[11px] leading-snug text-stone-500">
        La Zebra non compare tra le stampanti dell'iPhone: scarica il file e stampalo dall'app Zebra. Il PDF ha già la misura esatta dell'etichetta.
        Dal computer stampalo al 100% (senza adattare alla pagina) con il driver Zebra. Se l'app Zebra non accetta il PDF, usa il file .zpl.
      </p>
    </section>
  );
}
