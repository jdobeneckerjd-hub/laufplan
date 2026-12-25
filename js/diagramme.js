// Diagramme als SVG, ohne Bibliothek. Antippen einer Woche zeigt die Werte über dem Diagramm.
const H = 170, OBEN = 12, UNTEN = 22, ACHSE = 30;
const y0 = H - UNTEN;
const komma = (x) => (Math.round(x * 100) / 100).toString().replace('.', ',');

function skala(max) {
  const schritt = [1, 2, 5, 10, 20, 50].find((s) => max / s <= 5) || 100;
  const oben = Math.max(schritt, Math.ceil(max / schritt) * schritt);
  const werte = [];
  for (let v = 0; v <= oben; v += schritt) werte.push(v);
  return { oben, werte, y: (v) => y0 - (v / oben) * (y0 - OBEN) };
}
function rahmen(name, sk, n, breite, wochen, inhalt, beschreibung) {
  const b = n * breite;
  const jede = breite < 24 ? 4 : 2;
  const gitter = sk.werte.map((v) => `<line x1="0" x2="${b}" y1="${sk.y(v)}" y2="${sk.y(v)}" stroke="var(--linie)"/>`).join('');
  const x = wochen.map((w, i) => (i % jede === 0 ? `<text x="${(i + .5) * breite}" y="${H - 6}" text-anchor="middle">${w.nr}</text>` : '')).join('');
  const treffer = wochen.map((w, i) => `<rect class="treffer" data-act="ablesen" data-dia="${name}" data-i="${i}" x="${i * breite}" y="0" width="${breite}" height="${H}"/>`).join('');
  return `<div class="diagramm"><svg class="achse" width="${ACHSE}" height="${H}" aria-hidden="true">${sk.werte.map((v) => `<text x="${ACHSE - 6}" y="${sk.y(v) + 4}" text-anchor="end">${v}</text>`).join('')}</svg>
  <div class="lauf" data-breite="${breite}"><svg width="${b}" height="${H}" role="img" aria-label="${beschreibung}">${gitter}${inhalt}${x}${treffer}</svg></div></div>`;
}
const saeule = (x, b, y, farbe) => {
  const h = y0 - y;
  if (h <= 0) return '';
  const r = Math.min(4, h, b / 2);
  return `<path fill="${farbe}" d="M${x} ${y0}V${y + r}q0 ${-r} ${r} ${-r}h${b - 2 * r}q${r} 0 ${r} ${r}V${y0}z"/>`;
};

export function kmDiagramm(wochen, breite) {
  const sk = skala(Math.max(1, ...wochen.map((w) => Math.max(w.geplant, w.km))));
  const b = Math.min(12, (breite - 6) / 2);
  const inhalt = wochen.map((w, i) => {
    const m = (i + .5) * breite;
    return saeule(m - b - 1, b, sk.y(w.geplant), 'var(--geplant)') + saeule(m + 1, b, sk.y(w.km), 'var(--gelaufen)');
  }).join('');
  return rahmen('km', sk, wochen.length, breite, wochen, inhalt, 'Säulen: geplante und gelaufene Kilometer je Kalenderwoche. Werte in der Tabelle darunter.');
}

export function laengsterDiagramm(wochen, breite) {
  const sk = skala(Math.max(1, ...wochen.map((w) => Math.max(w.planLaengster, w.laengster || 0))));
  const m = (i) => (i + .5) * breite;
  const pfad = (wert) => {
    let d = '', stift = false;
    wochen.forEach((w, i) => { const v = wert(w); if (!v) { stift = false; return; } d += `${stift ? 'L' : 'M'}${m(i)} ${sk.y(v)}`; stift = true; });
    return d;
  };
  const linie = (d, f) => `<path d="${d}" fill="none" stroke="${f}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
  const punkte = wochen.map((w, i) => (w.laengster ? `<circle cx="${m(i)}" cy="${sk.y(w.laengster)}" r="4.5" fill="var(--gelaufen)" stroke="var(--flaeche)" stroke-width="2"/>` : '')).join('');
  return rahmen('laengster', sk, wochen.length, breite, wochen, linie(pfad((w) => w.planLaengster), 'var(--geplant)') + linie(pfad((w) => w.laengster), 'var(--gelaufen)') + punkte,
    'Linien: längster Lauf je Kalenderwoche, geplant und gelaufen. Werte in der Tabelle darunter.');
}

export function schmerzDiagramm(wochen, breite, grenze) {
  const sk = { ...skala(10), oben: 10 };
  const pkt = [];
  wochen.forEach((w, i) => w.laeufe.forEach((l) => pkt.push({ l, x: i * breite + ((l.tag + .5) / 7) * breite, y: sk.y(l.schmerz) })));
  const linie = pkt.length > 1 ? `<path d="M${pkt.map((p) => `${p.x} ${p.y}`).join('L')}" fill="none" stroke="var(--schmerz)" stroke-width="2" stroke-linejoin="round"/>` : '';
  const marken = pkt.map(({ l, x, y }) => (l.morgen === 'schlechter'
    ? `<path d="M${x} ${y - 7}l6.5 11.5h-13z" fill="var(--schmerz)" stroke="var(--flaeche)" stroke-width="2"/>`
    : `<circle cx="${x}" cy="${y}" r="5" fill="var(--schmerz)" stroke="var(--flaeche)" stroke-width="2"/>`)).join('');
  const b = wochen.length * breite;
  const g = `<line x1="0" x2="${b}" y1="${sk.y(grenze)}" y2="${sk.y(grenze)}" stroke="var(--leise)" stroke-width="1.5" stroke-dasharray="6 4"/>`;
  return rahmen('schmerz', sk, wochen.length, breite, wochen, g + linie + marken, 'Punkte: Schmerz je Lauf von 0 bis 10 mit Grenze bei 3. Werte in der Tabelle darunter.');
}
export const ablesung = {
  km: (w) => `KW ${w.nr}: geplant ${komma(w.geplant)} km, gelaufen ${komma(w.km)} km`,
  laengster: (w) => `KW ${w.nr}: geplant ${komma(w.planLaengster)} km, gelaufen ${w.laengster ? komma(w.laengster) + ' km' : 'nichts'}`,
  schmerz: (w) => `KW ${w.nr}: ${w.laeufe.length ? w.laeufe.map((l) => `${l.datum.slice(8)}.${l.datum.slice(5, 7)}. ${l.schmerz}/10${l.morgen === 'schlechter' ? ', morgens schlechter' : ''}`).join(' · ') : 'kein Lauf'}`,
};
