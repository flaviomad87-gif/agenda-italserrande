const Ctor = typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
let shared = null;
let busy = false;

export const speechSupported = !!Ctor;

// Un'unica istanza riutilizzata: su iPhone evita che il permesso microfono venga richiesto a ogni pressione
export function getRecognition({ interimResults = false } = {}) {
  if (!Ctor) return null;
  if (!shared || busy) {
    if (shared) {
      try {
        shared.abort();
      } catch {
        /* ignore */
      }
    }
    const r = new Ctor();
    r.addEventListener("start", () => r === shared && (busy = true));
    r.addEventListener("end", () => r === shared && (busy = false));
    shared = r;
    busy = false;
  }
  shared.lang = "it-IT";
  shared.continuous = false;
  shared.maxAlternatives = 1;
  shared.interimResults = interimResults;
  shared.onresult = shared.onerror = shared.onend = null;
  return shared;
}
