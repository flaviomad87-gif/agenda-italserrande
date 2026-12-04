import { useEffect, useMemo, useRef, useState } from "react";
import { MapPin, Loader2, Navigation } from "lucide-react";
import { api } from "../lib/api";
import { toast } from "sonner";

const ROMA = [41.9028, 12.4964];
const CDN = "https://unpkg.com/leaflet@1.9.4/dist/leaflet";

const CAT = [
  ["prossimi", "Prossimi", "#4A5D23"],
  ["attesa", "In attesa", "#D97706"],
  ["preventivare", "Da preventivare", "#0047AB"],
  ["agenda", "In agenda", "#B91C1C"],
];
const catOf = (c) => (c.to_quote ? "preventivare" : c.awaiting_materials ? "attesa" : c.pending ? "prossimi" : "agenda");
const esc = (t) => String(t || "").replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
const query = (c) => (/roma/i.test(c.address) ? c.address : `${c.address}, Roma`);

let loader;
const loadLeaflet = () =>
  (loader ||= new Promise((ok, ko) => {
    if (window.L) return ok(window.L);
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = `${CDN}.css`;
    document.head.appendChild(css);
    const s = document.createElement("script");
    s.src = `${CDN}.js`;
    s.onload = () => ok(window.L);
    s.onerror = () => {
      loader = null;
      ko(new Error("leaflet"));
    };
    document.head.appendChild(s);
  }));

export default function Mappa({ embedded = false, refresh = "" }) {
  const box = useRef(null);
  const map = useRef(null);
  const layer = useRef(null);
  const [items, setItems] = useState([]);
  const [on, setOn] = useState(() => {
    try {
      const v = JSON.parse(localStorage.getItem("mappa-filtri"));
      if (Array.isArray(v)) return v;
    } catch {
      /* ignore */
    }
    return CAT.map(([k]) => k);
  });
  useEffect(() => localStorage.setItem("mappa-filtri", JSON.stringify(on)), [on]);
  const [stato, setStato] = useState("Caricamento…");
  const [nonTrovati, setNonTrovati] = useState([]);

  const [pronta, setPronta] = useState(false);
  const primo = useRef(true);

  useEffect(() => {
    let vivo = true;
    loadLeaflet()
      .then((L) => {
        if (!vivo) return;
        map.current = L.map(box.current, { zoomControl: true }).setView(ROMA, 11);
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution: "&copy; OpenStreetMap",
        }).addTo(map.current);
        layer.current = L.layerGroup().addTo(map.current);
        setPronta(true);
      })
      .catch(() => vivo && setStato("Impossibile caricare la mappa. Controlla la connessione."));
    return () => {
      vivo = false;
      map.current?.stop();
      map.current?.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    if (!pronta) return;
    let vivo = true;
    const carica = async () => {
      try {
        const { data } = await api.get("/clients/mappa");
        if (!vivo) return;
        const noto = (c) => c.geo?.q === query(c);
        setItems(data.filter((c) => noto(c) && !c.geo.miss));
        const persi = data.filter((c) => noto(c) && c.geo.miss);
        const daCercare = data.filter((c) => !noto(c));
        let errori = 0;
        for (const [i, c] of daCercare.entries()) {
          setStato(`Cerco i nuovi indirizzi… ${i + 1}/${daCercare.length}`);
          const r = (await api.post(`/clients/${c.id}/geocode`).catch(() => ({ data: { error: true } }))).data;
          if (!vivo) return;
          if (r.geo) setItems((o) => [...o, { ...c, geo: r.geo }]);
          else if (r.error) errori += 1;
          else persi.push(c);
        }
        setNonTrovati(persi);
        setStato("");
        if (errori)
          toast.message(
            errori === 1
              ? "1 indirizzo non cercato per un problema di rete: riprovo alla prossima apertura"
              : `${errori} indirizzi non cercati per un problema di rete: riprovo alla prossima apertura`,
          );
      } catch {
        if (vivo) setStato("Impossibile caricare la mappa. Controlla la connessione.");
      }
    };
    // dopo una modifica aspetta che il salvataggio sia arrivato al server
    const t = setTimeout(carica, primo.current ? 0 : 1500);
    primo.current = false;
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [pronta, refresh]);

  const visibili = useMemo(() => items.filter((c) => on.includes(catOf(c))), [items, on]);

  useEffect(() => {
    const L = window.L;
    if (!L || !map.current) return;
    layer.current.clearLayers();
    const gruppi = new Map();
    visibili.forEach((c) => {
      const k = `${c.geo.lat.toFixed(5)},${c.geo.lng.toFixed(5)}`;
      gruppi.set(k, [...(gruppi.get(k) || []), c]);
    });
    const pts = [...gruppi.values()].map((g) => {
      const { lat, lng } = g[0].geo;
      const color = g.every((c) => catOf(c) === catOf(g[0])) ? CAT.find(([k]) => k === catOf(g[0]))[2] : "#57534E";
      const nav = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
      const righe = g
        .map((c) => `<b>${esc(c.name)}</b>${c.phone ? ` · <a href="tel:${esc(c.phone)}">${esc(c.phone)}</a>` : ""}`)
        .join("<br>");
      L.circleMarker([lat, lng], { radius: g.length > 1 ? 11 : 9, color: "#fff", weight: 2, fillColor: color, fillOpacity: 1 })
        .bindPopup(
          `<div style="font-family:sans-serif;max-width:240px">${g.length > 1 ? `<div style="font-size:11px;color:#78716c">${g.length} lavori qui</div>` : ""}${righe}<br>${esc(g[0].address)}<br><a href="${nav}" target="_blank" rel="noopener" style="font-weight:600">Portami qui</a></div>`,
        )
        .addTo(layer.current);
      return [lat, lng];
    });
    if (stato) return;
    if (pts.length > 1) map.current.fitBounds(pts, { padding: [40, 40], animate: false });
    else if (pts.length === 1) map.current.setView(pts[0], 13, { animate: false });
  }, [visibili, stato]);

  const toggle = (k) => setOn((o) => (o.includes(k) ? o.filter((x) => x !== k) : [...o, k]));

  return (
    <div className="space-y-3 fade-in" data-testid={embedded ? "mappa-embedded" : "mappa-page"}>
      {!embedded && (
        <header>
          <h1 className="font-display text-3xl font-bold text-stone-900">Mappa lavori</h1>
          <p className="mt-1 text-sm text-stone-500">I lavori ancora da fare, sulla mappa di Roma.</p>
        </header>
      )}
      <>
          <div className="flex flex-wrap items-center gap-2" data-testid="mappa-filtri">
            <span className="text-xs font-semibold text-stone-500">Mostra:</span>
            {CAT.map(([k, l, col]) => (
              <button
                key={k}
                type="button"
                onClick={() => toggle(k)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-opacity ${on.includes(k) ? "opacity-100" : "opacity-40"}`}
                style={{ borderColor: col, color: col }}
                data-testid={`mappa-filtro-${k}`}
              >
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: col }} />
                {l} ({items.filter((c) => catOf(c) === k).length})
              </button>
            ))}
            <button
              type="button"
              onClick={() => setOn(on.length === CAT.length ? ["prossimi"] : CAT.map(([k]) => k))}
              className="rounded-full bg-stone-100 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-200"
              data-testid="mappa-filtro-tutti"
            >
              {on.length === CAT.length ? "Solo prossimi" : "Tutti"}
            </button>
          </div>
          <p className="text-[11px] text-stone-400">Tocca un colore per accenderlo o spegnerlo: la scelta resta salvata.</p>
          <div className="relative overflow-hidden rounded-2xl border border-stone-200">
            <div ref={box} className={`relative z-0 w-full bg-stone-100 ${embedded ? "h-[34vh] sm:h-[420px]" : "h-[65vh]"}`} data-testid="mappa-osm" />
            {stato && (
              <div className="absolute inset-x-0 top-0 flex items-center justify-center gap-2 bg-white/90 py-2 text-sm text-stone-600" data-testid="mappa-stato">
                {!stato.startsWith("Impossibile") && <Loader2 className="h-4 w-4 animate-spin" />} {stato}
              </div>
            )}
          </div>
          {nonTrovati.length > 0 && (
            <div className="rounded-xl border border-stone-200 bg-white p-3 text-sm" data-testid="mappa-non-trovati">
              <div className="mb-1 flex items-center gap-1.5 font-semibold text-stone-700">
                <MapPin className="h-4 w-4" /> Indirizzi non trovati ({nonTrovati.length})
              </div>
              <ul className="space-y-1 text-stone-600">
                {nonTrovati.map((c) => (
                  <li key={c.id}>
                    {c.name} — {c.address}
                  </li>
                ))}
              </ul>
              <p className="mt-1 text-xs text-stone-500">Correggi l'indirizzo nella scheda del lavoro (via, numero civico) e riapri la mappa.</p>
            </div>
          )}
          <p className="flex items-center gap-3 text-xs text-stone-500">
            <span className="inline-flex items-center gap-1"><Navigation className="h-3.5 w-3.5" /> Tocca un punto per vedere cliente, indirizzo e "Portami qui"</span>
          </p>
      </>
    </div>
  );
}
