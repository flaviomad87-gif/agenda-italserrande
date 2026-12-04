import { useEffect, useMemo, useRef, useState } from "react";
import { MapPin, Loader2, Navigation } from "lucide-react";
import { api } from "../lib/api";

const KEY = process.env.REACT_APP_GOOGLE_MAPS_API_KEY;
const ROMA = { lat: 41.9028, lng: 12.4964 };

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
const loadGoogle = () =>
  (loader ||= new Promise((ok, ko) => {
    if (window.google?.maps) return ok(window.google.maps);
    window.__gmReady = () => ok(window.google.maps);
    const s = document.createElement("script");
    s.src = `https://maps.googleapis.com/maps/api/js?key=${KEY}&language=it&region=IT&callback=__gmReady`;
    s.async = true;
    s.onerror = ko;
    document.head.appendChild(s);
  }));

function geocode(gm, address) {
  return new Promise((ok) =>
    new gm.Geocoder().geocode({ address, region: "it" }, (res, st) => ok(st === "OK" ? res[0].geometry.location.toJSON() : null)),
  );
}

export default function Mappa() {
  const box = useRef(null);
  const map = useRef(null);
  const marks = useRef([]);
  const info = useRef(null);
  const [items, setItems] = useState([]);
  const [on, setOn] = useState(CAT.map(([k]) => k));
  const [stato, setStato] = useState("Caricamento…");
  const [nonTrovati, setNonTrovati] = useState([]);

  useEffect(() => {
    if (!KEY) return setStato("");
    let vivo = true;
    (async () => {
      try {
        const [gm, { data }] = await Promise.all([loadGoogle(), api.get("/clients/mappa")]);
        if (!vivo) return;
        map.current = new gm.Map(box.current, { center: ROMA, zoom: 11, gestureHandling: "greedy", mapTypeControl: false, streetViewControl: false, fullscreenControl: false });
        info.current = new gm.InfoWindow();
        const out = [];
        const persi = [];
        for (const [i, c] of data.entries()) {
          const q = query(c);
          let geo = c.geo?.q === q ? c.geo : null;
          if (!geo) {
            setStato(`Cerco gli indirizzi… ${i + 1}/${data.length}`);
            const p = await geocode(gm, q);
            if (p) {
              geo = { ...p, q };
              api.put(`/clients/${c.id}/geo`, geo).catch(() => {});
            }
          }
          if (geo) out.push({ ...c, geo });
          else persi.push(c);
          if (!vivo) return;
        }
        setItems(out);
        setNonTrovati(persi);
        setStato("");
      } catch {
        if (vivo) setStato("Impossibile caricare la mappa. Controlla la connessione.");
      }
    })();
    return () => {
      vivo = false;
    };
  }, []);

  const visibili = useMemo(() => items.filter((c) => on.includes(catOf(c))), [items, on]);

  useEffect(() => {
    const gm = window.google?.maps;
    if (!gm || !map.current) return;
    marks.current.forEach((m) => m.setMap(null));
    const bounds = new gm.LatLngBounds();
    marks.current = visibili.map((c) => {
      const color = CAT.find(([k]) => k === catOf(c))[2];
      const m = new gm.Marker({
        position: c.geo,
        map: map.current,
        title: c.name,
        icon: { path: gm.SymbolPath.CIRCLE, scale: 9, fillColor: color, fillOpacity: 1, strokeColor: "#fff", strokeWeight: 2 },
      });
      m.addListener("click", () => {
        const nav = `https://www.google.com/maps/dir/?api=1&destination=${c.geo.lat},${c.geo.lng}`;
        info.current.setContent(
          `<div style="font-family:sans-serif;max-width:220px"><b>${esc(c.name)}</b><br>${esc(c.address)}${c.phone ? `<br>Tel. ${esc(c.phone)}` : ""}<br><a href="${nav}" target="_blank" rel="noopener">Portami qui</a></div>`,
        );
        info.current.open({ map: map.current, anchor: m });
      });
      bounds.extend(c.geo);
      return m;
    });
    if (visibili.length > 1) map.current.fitBounds(bounds, 40);
    else if (visibili.length === 1) map.current.setCenter(visibili[0].geo);
  }, [visibili]);

  const toggle = (k) => setOn((o) => (o.includes(k) ? o.filter((x) => x !== k) : [...o, k]));

  return (
    <div className="space-y-3 fade-in" data-testid="mappa-page">
      <header>
        <h1 className="font-display text-3xl font-bold text-stone-900">Mappa lavori</h1>
        <p className="mt-1 text-sm text-stone-500">I lavori ancora da fare, sulla mappa di Roma.</p>
      </header>
      {!KEY ? (
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900" data-testid="mappa-no-key">
          Manca la chiave di Google Maps: la mappa sarà attiva appena viene inserita.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2" data-testid="mappa-filtri">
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
          </div>
          <div className="relative overflow-hidden rounded-2xl border border-stone-200">
            <div ref={box} className="h-[65vh] w-full bg-stone-100" data-testid="mappa-google" />
            {stato && (
              <div className="absolute inset-x-0 top-0 flex items-center justify-center gap-2 bg-white/90 py-2 text-sm text-stone-600" data-testid="mappa-stato">
                <Loader2 className="h-4 w-4 animate-spin" /> {stato}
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
      )}
    </div>
  );
}
