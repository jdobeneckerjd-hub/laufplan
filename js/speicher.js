// Daten liegen nur im Browser dieses Geräts (localStorage).
const SCHLUESSEL = 'laufplan-2027';
const ID = /^(KW([1-9]|[1-4]\d|5[0-2])[AB]|frei-[a-z0-9-]{4,60})$/;
const PLAN_ID = /^KW([1-9]|[1-4]\d|5[0-2])[AB]$/;

export const leer = () => ({
  version: 1, laeufe: [], geloescht: {}, anpassungen: {}, ausgelassen: {},
  einst: { kuerzung: 30, zeit: 0 }, gesichert: 0, geaendert: 0,
});

const zahl = (x, min, max) => typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max;
const oderNull = (x, min, max) => (zahl(x, min, max) ? x : null);
const zeit = (x) => (zahl(x, 0, 1e14) ? x : 0);
const text = (x, n) => (typeof x === 'string' ? x.slice(0, n) : '');
export const gueltigesDatum = (d) =>
  typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;

function pruefeLauf(l) {
  if (!l || !ID.test(l.id) || !gueltigesDatum(l.datum) || !zahl(l.km, 0.01, 200) || !zahl(l.sek, 1, 172800) || !zahl(l.schmerz, 0, 10)) return null;
  return {
    id: l.id, datum: l.datum, km: l.km, sek: Math.round(l.sek),
    hf: oderNull(l.hf, 30, 250), rpe: oderNull(l.rpe, 0, 10), schmerz: l.schmerz,
    morgen: ['gleich', 'schlechter'].includes(l.morgen) ? l.morgen : null,
    notiz: text(l.notiz, 2000), quelle: text(l.quelle, 20) || 'manuell', geaendert: zeit(l.geaendert),
  };
}
const eintraege = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? Object.entries(o) : []);
const texte = (a) => (Array.isArray(a) ? a.filter((x) => typeof x === 'string').map((x) => x.slice(0, 500)) : []);

/** Liest beliebige Eingaben und behält nur gültige Daten. */
export function pruefe(roh) {
  if (!roh || typeof roh !== 'object' || roh.version !== 1 || !Array.isArray(roh.laeufe)) return null;
  const s = leer();
  const jeId = new Map();
  let verworfen = 0;
  for (const l of roh.laeufe) {
    const g = pruefeLauf(l);
    if (!g) verworfen++;
    else if (!jeId.has(g.id) || jeId.get(g.id).geaendert < g.geaendert) jeId.set(g.id, g);
  }
  s.laeufe = [...jeId.values()];
  for (const [k, v] of eintraege(roh.geloescht)) if (ID.test(k)) s.geloescht[k] = zeit(v);
  for (const [k, v] of eintraege(roh.ausgelassen)) if (PLAN_ID.test(k)) s.ausgelassen[k] = { an: !!v?.an, zeit: zeit(v?.zeit) };
  for (const [k, v] of eintraege(roh.anpassungen)) {
    const n = v?.neu;
    if (!PLAN_ID.test(k) || !['angenommen', 'abgelehnt'].includes(v?.status) || !n || !zahl(n.km, 0, 200) || !zahl(n.min, 0, 1000)) continue;
    s.anpassungen[k] = {
      status: v.status, zeit: zeit(v.zeit), geprueftKm: oderNull(v.geprueftKm, 0, 200) ?? n.km, arten: texte(v.arten), gruende: texte(v.gruende),
      neu: { aufbau: text(n.aufbau, 300), ziel: text(n.ziel, 300), kurz: text(n.kurz, 100), km: n.km, min: n.min },
    };
  }
  s.einst = { kuerzung: oderNull(roh.einst?.kuerzung, 10, 60) ?? 30, zeit: zeit(roh.einst?.zeit) };
  s.gesichert = zeit(roh.gesichert);
  s.geaendert = zeit(roh.geaendert);
  return { stand: s, verworfen };
}

/** Führt zwei Stände zusammen; je Eintrag gewinnt die neuere Änderung. */
export function fuehreZusammen(hier, neu) {
  const s = structuredClone(hier);
  const bilanz = { neu: 0, geaendert: 0, entfernt: 0 };
  for (const [k, t] of Object.entries(neu.geloescht)) s.geloescht[k] = Math.max(t, s.geloescht[k] || 0);
  const vorher = new Map(hier.laeufe.map((l) => [l.id, l]));
  const alle = new Map(vorher);
  for (const l of neu.laeufe) if (!alle.has(l.id) || alle.get(l.id).geaendert < l.geaendert) alle.set(l.id, l);
  s.laeufe = [...alle.values()].filter((l) => !(s.geloescht[l.id] >= l.geaendert));
  const nachher = new Set(s.laeufe.map((l) => l.id));
  for (const l of s.laeufe) {
    if (!vorher.has(l.id)) bilanz.neu++;
    else if (vorher.get(l.id) !== l) bilanz.geaendert++;
  }
  for (const id of vorher.keys()) if (!nachher.has(id)) bilanz.entfernt++;
  for (const feld of ['anpassungen', 'ausgelassen'])
    for (const [k, v] of Object.entries(neu[feld])) if (!s[feld][k] || s[feld][k].zeit < v.zeit) s[feld][k] = v;
  if (neu.einst.zeit > s.einst.zeit) s.einst = neu.einst;
  return { stand: s, bilanz };
}

export function lade() {
  let roh = null;
  try {
    roh = localStorage.getItem(SCHLUESSEL);
    if (roh === null) return { stand: leer(), fehler: null };
    const p = pruefe(JSON.parse(roh));
    if (p && !p.verworfen) return { stand: p.stand, fehler: null };
    localStorage.setItem(`${SCHLUESSEL}-defekt-${Date.now()}`, roh);
    return { stand: p ? p.stand : leer(), fehler: 'Ein Teil der gespeicherten Daten war nicht lesbar. Eine Kopie bleibt auf dem Gerät erhalten.' };
  } catch (e) {
    try { if (roh) localStorage.setItem(`${SCHLUESSEL}-defekt-${Date.now()}`, roh); } catch { /* nichts mehr möglich */ }
    return { stand: leer(), fehler: 'Die gespeicherten Daten konnten nicht gelesen werden.' };
  }
}
export const speichere = (s) => localStorage.setItem(SCHLUESSEL, JSON.stringify(s));
export const beiFremderAenderung = (fn) => addEventListener('storage', (e) => { if (e.key === SCHLUESSEL) fn(); });
