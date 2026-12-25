// Reine Rechenregeln: kein DOM, kein Speicher. Getestet in tests.html.
import { PLAN, EINHEITEN } from './plan.js';

export const LIMIT = 1.1;          // höchstens 10 % länger als der längste Lauf ...
export const FENSTER_TAGE = 30;    // ... der letzten 30 Tage
export const SCHMERZ_GRENZE = 3;   // über 3/10 gilt als auffällig
const LOCKER_PACE = 6.75;          // min/km, Schätzwert aus dem Plan (E-Läufe)
const EINSTIEG = 'E25';

// Einheiten mit Wiederholungen: Anzahl, Ein- und Auslaufen in Minuten
const INTERVALLE = {
  F1: [8, 20], F2: [6, 20], T1: [3, 20], T2: [3, 20], T3: [2, 20], T4: [3, 20],
  V1: [5, 25], V2: [5, 25], R1: [4, 25], R2: [3, 25], R3: [6, 25], P1: [3, 25],
};
const STEIGERUNGEN = { S35: 30, A20: 20 };             // lockerer Teil in Minuten
const RENNEN = { TEST5: 5, TEST10: 10, ZIEL10: 10 };   // Renndistanz in km

/* ---------- Datum (immer als 'JJJJ-MM-TT') ---------- */
const zuTag = (iso) => Math.round(Date.parse(iso + 'T00:00:00Z') / 864e5);
const zuIso = (tag) => new Date(tag * 864e5).toISOString().slice(0, 10);
export const plusTage = (iso, n) => zuIso(zuTag(iso) + n);
export const tageZwischen = (a, b) => zuTag(b) - zuTag(a);
export const montagVon = (iso) => plusTage(iso, -((zuTag(iso) + 3) % 7));
export function isoWoche(iso) {
  const donnerstag = plusTage(montagVon(iso), 3);
  return 1 + Math.floor(tageZwischen(donnerstag.slice(0, 4) + '-01-01', donnerstag) / 7);
}
export function heuteIso(d = new Date()) {
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

/* ---------- Plan ---------- */
export const PLANSTART = PLAN[0].montag;
export const woche = (kw) => PLAN[kw - 1];
export function aktuelleKw(heute) {
  const n = Math.floor(tageZwischen(PLANSTART, heute) / 7) + 1;
  return Math.min(PLAN.length, Math.max(1, n));
}
export const codeVon = (kw, slot) => woche(kw)[slot === 'A' ? 'a' : 'b'];
export const einheit = (kw, slot) => EINHEITEN[codeVon(kw, slot)];
export const istLocker = (code) => /^[EL]\d/.test(code);
export const planKm = (w) => runde1(EINHEITEN[w.a].km + EINHEITEN[w.b].km);
export const planLaengster = (w) => Math.max(EINHEITEN[w.a].km, EINHEITEN[w.b].km);

/* ---------- Läufe ---------- */
export const runde1 = (x) => Math.round(x * 10) / 10;
const ab1 = (x) => Math.floor(x * 10 + 1e-6) / 10;
export const slotId = (kw, slot) => `KW${kw}${slot}`;
export const laufFuer = (s, kw, slot) => s.laeufe.find((l) => l.id === slotId(kw, slot));
export const sortiert = (laeufe) =>
  [...laeufe].sort((a, b) => a.datum.localeCompare(b.datum) || a.id.localeCompare(b.id, 'de', { numeric: true }));
export const imZeitraum = (laeufe, von, bis) => laeufe.filter((l) => l.datum >= von && l.datum <= bis);
export const auffaellig = (l) => l.schmerz > SCHMERZ_GRENZE || l.morgen === 'schlechter';

export function status(s, kw, slot, heute) {
  const id = slotId(kw, slot);
  if (laufFuer(s, kw, slot)) return 'gelaufen';
  if (s.ausgelassen[id]?.an) return 'entfaellt';
  return heute > plusTage(woche(kw).montag, 6) ? 'verpasst' : 'offen';
}

/** Der nächste offene Lauf: diese Woche, sonst nächste Woche. Nur er wird geprüft. */
export function naechster(s, heute) {
  const kw0 = aktuelleKw(heute);
  for (let kw = kw0; kw <= Math.min(kw0 + 1, PLAN.length); kw++)
    for (const slot of ['A', 'B'])
      if (status(s, kw, slot, heute) === 'offen') return { kw, slot };
  return null;
}

export function laengster30(s, stichtag) {
  const l = imZeitraum(s.laeufe, plusTage(stichtag, -FENSTER_TAGE), stichtag);
  return l.length ? l.reduce((m, x) => (x.km > m.km ? x : m)) : null;
}

/** Tag, für den gerechnet wird: heute, bei künftigen Wochen deren Montag. */
export const stichtagFuer = (kw, heute) => (heute > woche(kw).montag ? heute : woche(kw).montag);

function eigenePace(s, stichtag, ersatz) {
  const l = imZeitraum(s.laeufe, plusTage(stichtag, -FENSTER_TAGE), stichtag)
    .filter((x) => x.rpe !== null && x.rpe <= 4);
  if (!l.length) return ersatz;
  const p = l.reduce((a, x) => a + x.sek, 0) / 60 / l.reduce((a, x) => a + x.km, 0);
  return Math.min(10, Math.max(4.5, p));
}

function lockererLauf(km, pace) {
  const min = Math.max(1, Math.floor(km * pace + 1e-6));
  return { aufbau: `${min} min locker`, ziel: 'RPE 3–4, Sprechtest', km, min, kurz: `${min} locker` };
}

/** Kürzt eine Einheit auf höchstens `max` km und erhält ihren Charakter, wenn es geht. */
export function kuerzeAuf(code, max, pace = LOCKER_PACE) {
  const e = EINHEITEN[code];
  const km = ab1(max);
  if (INTERVALLE[code]) {
    const [n, rand] = INTERVALLE[code];
    const randKm = rand / LOCKER_PACE;
    const jeKm = (e.km - randKm) / n;
    const m = Math.min(n - 1, Math.floor((max - randKm) / jeKm + 1e-6));
    if (m >= Math.ceil(n / 2)) {
      return {
        ...e, aufbau: e.aufbau.replace(/\d+×/, `${m}×`), kurz: e.kurz.replace(/\d+×/, `${m}×`),
        km: runde1(randKm + m * jeKm), min: Math.round(rand + ((e.min - rand) * m) / n),
      };
    }
  } else if (STEIGERUNGEN[code]) {
    const alt = STEIGERUNGEN[code];
    const rest = e.km - alt / LOCKER_PACE;
    const neu = Math.floor((max - rest) * LOCKER_PACE);
    if (neu >= 10) {
      return {
        ...e, aufbau: e.aufbau.replace(`${alt} min`, `${neu} min`), kurz: e.kurz.replace(String(alt), String(neu)),
        km, min: e.min - alt + neu,
      };
    }
  } else if (RENNEN[code] && max - RENNEN[code] >= 1) {
    const rest = ab1(max - RENNEN[code]);
    return {
      ...e, km, min: e.min - Math.round((e.km - km) * LOCKER_PACE),
      aufbau: `Ein- und Auslaufen zusammen höchstens ${komma(rest)} km, dazwischen ${e.aufbau.split(', ')[1]}`,
    };
  }
  return lockererLauf(km, pace);
}

const komma = (x) => String(x).replace('.', ',');
const tag = (iso) => `${iso.slice(8)}.${iso.slice(5, 7)}.`;

/**
 * Prüft den Lauf gegen die drei Regeln.
 * Ergebnis: null (Plan passt) oder { neu, arten, gruende, hinweise }.
 */
export function berechneVorschlag(s, kw, slot, heute) {
  const code = codeVon(kw, slot);
  const plan = EINHEITEN[code];
  const stichtag = stichtagFuer(kw, heute);
  const bisher = sortiert(s.laeufe.filter((l) => l.datum <= stichtag));
  const letzter = bisher.at(-1);
  const max30 = laengster30(s, stichtag);
  const arten = [], gruende = [], hinweise = [];
  let nurLocker = false, basis = plan.km;

  // Schmerz
  if (letzter && max30 && auffaellig(letzter)) {
    nurLocker = true;
    arten.push('schmerz');
    const was = [];
    if (letzter.schmerz > SCHMERZ_GRENZE) was.push(`Schmerz ${letzter.schmerz}/10`);
    if (letzter.morgen === 'schlechter') was.push('am nächsten Morgen schlechter');
    gruende.push(`Letzter Lauf am ${tag(letzter.datum)}: ${was.join(' und ')}. Deshalb ${s.einst.kuerzung} % kürzer und ohne Tempo.`);
    const vorletzter = bisher.at(-2);
    if (vorletzter && auffaellig(vorletzter) && tageZwischen(vorletzter.datum, letzter.datum) <= FENSTER_TAGE) {
      arten.push('schmerz2');
      if (kw > 1) basis = Math.min(basis, einheit(kw - 1, slot).km);
      gruende.push('Zwei auffällige Läufe in Folge: Als Grundlage dient die Vorwoche statt der nächsten Steigerung.');
      hinweise.push('Lass die Ursache abklären, bevor du weiter steigerst.');
    }
    basis *= 1 - s.einst.kuerzung / 100;
  }

  // Verpasste Woche: nicht aufholen, erst locker zurück
  if (kw > 1) {
    const montag = woche(kw).montag;
    if (!imZeitraum(s.laeufe, plusTage(montag, -7), plusTage(montag, -1)).length) {
      if (!istLocker(code)) {
        nurLocker = true;
        arten.push('pause');
        gruende.push('In der Vorwoche bist du nicht gelaufen. Die erste Woche zurück ist nur locker, Verpasstes entfällt.');
      }
    }
  }

  // 10-%-Regel bzw. Wiedereinstieg
  let grenze = Infinity;
  if (max30) {
    grenze = max30.km * LIMIT;
    // Plan-km sind auf 0,1 km gerundete Schätzwerte, daher 0,05 km Toleranz
    if (basis > grenze + 0.05) {
      arten.push('limit');
      gruende.push(`Dein längster Lauf der letzten 30 Tage war ${komma(runde2(max30.km))} km (${tag(max30.datum)}). Mit höchstens 10 % mehr sind ${komma(ab1(grenze))} km möglich.`);
    }
  } else if (kw > 1) {
    const e = EINHEITEN[EINSTIEG];
    if (plan.km <= e.km && istLocker(code)) return null;
    return fertig({ ...e }, ['einstieg'],
      ['In den letzten 30 Tagen ist kein Lauf eingetragen. Deshalb Wiedereinstieg mit 25 min locker.'],
      ['Bei Bedarf 4 min laufen, 1 min gehen.']);
  }

  if (!arten.length) return null;
  const ziel = Math.min(basis, arten.includes('limit') ? grenze : Infinity);
  const planPace = istLocker(code) ? plan.min / plan.km : LOCKER_PACE;
  const pace = eigenePace(s, stichtag, planPace);
  const neu = nurLocker ? lockererLauf(ab1(ziel), pace) : kuerzeAuf(code, ziel, pace);
  return fertig(neu, arten, gruende, hinweise);

  function fertig(neu, arten, gruende, hinweise) {
    if (RENNEN[code] && !/km (Test|Wettkampf)/.test(neu.aufbau)) {
      hinweise.push(code === 'ZIEL10' && kw === 50
        ? 'Der Wettkampf entfällt damit. KW 52 ist als Ersatztermin vorgesehen.'
        : 'Der Test entfällt damit.');
    }
    return { neu, arten, gruende, hinweise };
  }
}
const runde2 = (x) => Math.round(x * 100) / 100;

/** Was der Nutzer für diesen Lauf sieht: Plan, angenommene Anpassung, offener Vorschlag. */
export function sicht(s, kw, slot, heute) {
  const plan = einheit(kw, slot);
  const st = status(s, kw, slot, heute);
  const entschieden = s.anpassungen[slotId(kw, slot)];
  const angenommen = entschieden?.status === 'angenommen' ? entschieden : null;
  const n = naechster(s, heute);
  const istNaechster = !!n && n.kw === kw && n.slot === slot;
  let vorschlag = null;
  if (istNaechster) {
    vorschlag = berechneVorschlag(s, kw, slot, heute);
    // Schon entschieden? Nur bei neuem Grund oder strengerer Grenze erneut fragen.
    if (vorschlag && entschieden) {
      const neuerGrund = vorschlag.arten.some((a) => !entschieden.arten.includes(a));
      if (!neuerGrund && vorschlag.neu.km >= entschieden.geprueftKm - 0.05) vorschlag = null;
    }
  }
  return { plan, gilt: angenommen ? angenommen.neu : plan, angenommen, vorschlag, status: st, istNaechster };
}

/** Letzter Lauf, für den die Frage nach dem nächsten Morgen noch offen ist. */
export function offeneMorgenfrage(s, heute) {
  const l = sortiert(s.laeufe.filter((x) => x.datum <= heute)).at(-1);
  return l && !l.morgen && l.datum < heute && tageZwischen(l.datum, heute) <= 3 ? l : null;
}
