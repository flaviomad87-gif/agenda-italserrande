import { useState } from "react";
import { Printer, Loader2, FileDown } from "lucide-react";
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

export default function ZebraStampa({ save }) {
  const [cfg, setCfg] = useState(load);
  const [busy, setBusy] = useState("");
  const set = (k, v) => {
    const n = { ...cfg, [k]: v };
    setCfg(n);
    localStorage.setItem(KEY, JSON.stringify(n));
  };

  const run = async (tipo) => {
    setBusy(tipo);
    try {
      const saved = await save();
      if (!saved) return;
      const z = await import("../lib/zebraLabel");
      const fn = tipo === "zpl" ? z.scaricaZpl : z.scaricaEtichettaPdf;
      if ((await fn(saved, cfg.formato, cfg.dpi)) === "downloaded") toast.message("File scaricato");
    } catch (err) {
      if (err?.name !== "AbortError") toast.error("Impossibile creare l'etichetta");
    } finally {
      setBusy("");
    }
  };

  const sel = "h-10 w-full rounded-xl border border-stone-300 bg-white px-2 text-sm";
  return (
    <section className="space-y-2 rounded-xl border border-stone-200 bg-stone-50 p-3" data-testid="zebra-stampa">
      <div className="flex items-center gap-2 text-sm font-semibold text-stone-800">
        <Printer className="h-4 w-4" /> Targhetta su stampante Zebra (ZD421)
      </div>
      <div className="grid grid-cols-2 gap-2">
        <select value={cfg.formato} onChange={(e) => set("formato", e.target.value)} className={sel} data-testid="zebra-formato">
          {FORMATI.map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
        <select value={cfg.dpi} onChange={(e) => set("dpi", e.target.value)} className={sel} data-testid="zebra-dpi">
          {DPI.map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
      </div>
      <button type="button" onClick={() => run("pdf")} disabled={!!busy} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-stone-900 text-sm font-semibold text-white disabled:opacity-60" data-testid="zebra-pdf">
        {busy === "pdf" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />} Salva PDF targhetta
      </button>
      <button type="button" onClick={() => run("zpl")} disabled={!!busy} className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white text-sm font-semibold text-stone-800 disabled:opacity-60" data-testid="zebra-zpl">
        {busy === "zpl" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />} File Zebra (.zpl)
      </button>
      <p className="text-[11px] leading-snug text-stone-500">
        Il PDF ha già la misura esatta dell'etichetta: su iPhone tocca "Salva su File" e poi aprilo con l'app Zebra; dal computer stampalo al 100% con il driver Zebra.
        Se l'app Zebra non accetta il PDF, usa "File Zebra (.zpl)": app Zebra Printer Setup Utility → File → Invia alla stampante.
      </p>
    </section>
  );
}
