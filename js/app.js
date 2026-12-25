import { PLAN, EINHEITEN, ANLEITUNG } from './plan.js';
import * as R from './regeln.js';
import * as Sp from './speicher.js';
import * as D from './diagramme.js';

const $ = (sel, el = document) => el.querySelector(sel);
const haupt = $('#inhalt'), dialog = $('#dialog');
const lokal = ['localhost', '127.0.0.1'].includes(location.hostname);
// Nur lokal zum Testen: ?heute=2027-03-01
const testTag = lokal && new URLSearchParams(location.search).get('heute');
const heute = () => (Sp.gueltigesDatum(testTag) ? testTag : R.heuteIso());

const geladen = Sp.lade();
let s = geladen.stand;
let tab = 'woche', kw = R.aktuelleKw(heute()), alleWochen = false, bereich = '12', gemerktHeute = heute();

/* ---------- Texte ---------- */
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const km = (x) => (Math.round(x * 100) / 100).toString().replace('.', ',');
const zz = (n) => String(n).padStart(2, '0');
const dauer = (sek) => { const h = Math.floor(sek / 3600), m = Math.floor(sek / 60) % 60; return h ? `${h}:${zz(m)}:${zz(sek % 60)}` : `${m}:${zz(sek % 60)}`; };
const pace = (sek, k) => { const p = Math.round(sek / k); return `${Math.floor(p / 60)}:${zz(p % 60)}`; };
const datum = (iso, opt = { weekday: 'short', day: 'numeric', month: 'numeric' }) => new Intl.DateTimeFormat('de-DE', { ...opt, timeZone: 'UTC' }).format(new Date(iso + 'T00:00:00Z'));
const spanne = (mo) => `${datum(mo, { day: 'numeric', month: 'long' })} bis ${datum(R.plusTage(mo, 6), { day: 'numeric', month: 'long' })}`;
const laufName = (l) => { const m = /^KW(\d+)([AB])$/.exec(l.id); return m ? `KW ${m[1]}, Lauf ${m[2]}` : 'Weiterer Lauf'; };

/* ---------- Speichern ---------- */
function sichere() {
  s.geaendert = Date.now();
  try { Sp.speichere(s); return true; } catch { melde('Speichern fehlgeschlagen. Exportiere deine Daten und prüfe den freien Speicher.'); return false; }
}
let meldeUhr;
function melde(t) { $('#meldung').textContent = t; clearTimeout(meldeUhr); meldeUhr = setTimeout(() => { $('#meldung').textContent = ''; }, 5000); }

/* ---------- Woche ---------- */
function morgenfrage() {
  const l = R.offeneMorgenfrage(s, heute());
  if (!l) return '';
  return `<div class="karte"><h2>Wie war es am Morgen nach dem Lauf?</h2>
    <p class="leise">${datum(l.datum)}, ${km(l.km)} km, Schmerz ${l.schmerz}/10</p>
    <div class="reihe"><button data-act="morgen" data-id="${l.id}" data-wert="gleich">Wie vorher</button>
    <button data-act="morgen" data-id="${l.id}" data-wert="schlechter">Schlechter</button></div></div>`;
}
const schritte = (t) => `<ul class="schritte">${t.split(', ').map((x) => `<li>${esc(x[0].toUpperCase() + x.slice(1))}</li>`).join('')}</ul>`;

function laufKarte(slot) {
  const v = R.sicht(s, kw, slot, heute());
  const id = R.slotId(kw, slot), l = R.laufFuer(s, kw, slot);
  const kopf = (kilometer, extra) => `<div class="laufkopf"><div><h2>Lauf ${slot}</h2><p class="leise">${extra}</p></div><p class="km">${km(kilometer)}<small> km</small></p></div>`;
  if (l) {
    return `<article class="karte">${kopf(l.km, `Gelaufen am ${datum(l.datum)}`)}
      ${werte(l)}${l.notiz ? `<p>${esc(l.notiz)}</p>` : ''}
      <p class="klein leise">Geplant: ${esc(v.gilt.aufbau)}, ${km(v.gilt.km)} km</p>
      <button data-act="bearbeiten" data-id="${id}">Bearbeiten</button></article>`;
  }
  const n = v.vorschlag;
  const stand = { entfaellt: 'Entfällt', verpasst: 'Nicht gelaufen. Nicht nachholen.', offen: '' }[v.status];
  const stich = R.stichtagFuer(kw, heute()), max = v.istNaechster && R.laengster30(s, stich);
  return `<article class="karte">${kopf(v.gilt.km, v.angenommen ? 'Angepasst' : v.gilt.aufbau.includes(', ') ? esc(v.gilt.kurz) : '')}
    ${stand ? `<p class="status">${stand}</p>` : ''}
    ${schritte(v.gilt.aufbau)}
    <p><span class="leise klein">Zielpace pro km und Anstrengung</span><br>${esc(v.gilt.ziel)}</p>
    ${v.angenommen ? `<p class="klein leise">Im Plan: ${esc(v.plan.aufbau)}, ${km(v.plan.km)} km <button class="text" data-act="zurueck" data-id="${id}">Plan wiederherstellen</button></p>` : ''}
    ${n ? `<div class="vorschlag"><h3>Vorschlag zur Anpassung</h3>${n.gruende.map((g) => `<p>${esc(g)}</p>`).join('')}
      <dl class="vergleich"><dt>${v.angenommen ? 'Bisher' : 'Plan'}</dt><dd>${esc(v.gilt.aufbau)}, ${km(v.gilt.km)} km</dd><dt>Neu</dt><dd class="neu">${esc(n.neu.aufbau)}, ${km(n.neu.km)} km</dd></dl>
      ${n.hinweise.map((g) => `<p>${esc(g)}</p>`).join('')}
      <div class="reihe"><button class="haupt" data-act="annehmen" data-slot="${slot}">Übernehmen</button><button data-act="ablehnen" data-slot="${slot}">${v.angenommen ? 'So lassen' : 'Plan behalten'}</button></div></div>` : ''}
    ${max ? `<p class="klein leise">Obergrenze: ${km(Math.floor(max.km * R.LIMIT * 10 + 1e-6) / 10)} km (längster Lauf ${km(max.km)} km am ${datum(max.datum)}, plus 10 %)</p>` : ''}
    ${v.status === 'offen' && !v.istNaechster && kw === R.aktuelleKw(heute()) ? '<p class="klein leise">Wird geprüft, sobald der Lauf davor eingetragen ist oder entfällt.</p>' : ''}
    <div class="reihe">${R.woche(kw).montag <= heute() ? `<button ${n ? '' : 'class="haupt"'} data-act="eintragen" data-id="${id}">Lauf eintragen</button>` : ''}
    ${v.status === 'entfaellt' ? `<button data-act="auslassen" data-id="${id}" data-an="">Doch laufen</button>` : v.status === 'offen' ? `<button data-act="auslassen" data-id="${id}" data-an="1">Entfällt</button>` : ''}</div></article>`;
}
const werte = (l) => `<dl class="werte"><div><dt>Dauer</dt><dd>${dauer(l.sek)}</dd></div><div><dt>Ø Pace</dt><dd>${pace(l.sek, l.km)} /km</dd></div><div><dt>Ø HF</dt><dd>${l.hf ?? '–'}</dd></div>
  <div><dt>RPE</dt><dd>${l.rpe ?? '–'}</dd></div><div><dt>Schmerz</dt><dd>${l.schmerz}/10</dd></div><div><dt>Am Morgen danach</dt><dd>${{ gleich: 'wie vorher', schlechter: 'schlechter' }[l.morgen] ?? '–'}</dd></div></dl>`;

function zeigeWoche() {
  const w = R.woche(kw), jetzt = R.aktuelleKw(heute()), bis = R.tageZwischen(heute(), R.PLANSTART);
  const freie = R.sortiert(R.imZeitraum(s.laeufe, w.montag, R.plusTage(w.montag, 6)).filter((l) => l.id.startsWith('frei-')));
  const liste = alleWochen ? PLAN : PLAN.slice(jetzt, jetzt + 4);
  const vorStart = bis > 0;
  return `<header class="wochenkopf"><button data-act="kw" data-n="${kw - 1}" aria-label="Vorherige Woche" ${kw === 1 ? 'disabled' : ''}>‹</button>
    <div><h1>KW ${kw}</h1><p class="leise">${spanne(w.montag)}</p></div>
    <button data-act="kw" data-n="${kw + 1}" aria-label="Nächste Woche" ${kw === PLAN.length ? 'disabled' : ''}>›</button></header>
    <p class="phase klein leise">${/^\d/.test(w.phase) ? `Phase ${esc(w.phase.replace(' ', ': '))}` : esc(w.phase)}${kw === jetzt && !vorStart ? ', aktuelle Woche' : ''}</p>
    ${kw !== jetzt ? `<div class="phase"><button class="text" data-act="kw" data-n="${jetzt}">Zur aktuellen Woche</button></div>` : ''}
    ${vorStart && kw === 1 ? `<p class="hinweis">Der Plan startet in ${bis} ${bis === 1 ? 'Tag' : 'Tagen'}. ${R.laengster30(s, R.PLANSTART) ? '' : `Trag bis dahin deine Läufe seit dem ${datum(R.plusTage(R.PLANSTART, -30), { day: 'numeric', month: 'long' })} ein, damit die 10-%-Regel deinen Stand kennt.`}</p>` : ''}
    ${w.hinweis ? `<p class="hinweis">${esc(w.hinweis)}</p>` : ''}
    ${kw === jetzt ? morgenfrage() : ''}
    ${laufKarte('A')}${laufKarte('B')}
    ${w.rad ? `<div class="karte"><h2>Rad</h2><p>${esc(EINHEITEN[w.rad].aufbau)}</p><p class="leise">${esc(EINHEITEN[w.rad].ziel)}</p></div>` : ''}
    ${freie.length ? `<section><h2>Weitere Läufe</h2>${laufListe(freie)}</section>` : ''}
    ${kw === jetzt ? `<section><button data-act="eintragen">Anderen Lauf eintragen</button></section>` : ''}
    <section><h2>${alleWochen ? 'Alle Wochen' : 'Danach'}</h2><ul class="liste">${liste.map((x) => `<li><button data-act="kw" data-n="${x.kw}"><span><strong>KW ${x.kw}</strong><span class="klein leise">${esc(EINHEITEN[x.a].kurz)} · ${esc(EINHEITEN[x.b].kurz)}</span></span><span class="zahl leise">${km(R.planKm(x))} km</span></button></li>`).join('')}</ul>
    <button class="text" data-act="alle">${alleWochen ? 'Weniger zeigen' : 'Alle 52 Wochen zeigen'}</button></section>`;
}

/* ---------- Läufe ---------- */
const laufListe = (l) => `<ul class="liste">${l.map((x) => `<li><button data-act="bearbeiten" data-id="${x.id}"><span><strong>${datum(x.datum, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</strong><span class="klein leise">${laufName(x)} · Schmerz ${x.schmerz}/10${x.morgen === 'schlechter' ? ', morgens schlechter' : ''}</span></span><span class="zahl"><strong>${km(x.km)} km</strong><span class="klein leise">${pace(x.sek, x.km)} /km</span></span></button></li>`).join('')}</ul>`;
function zeigeLaeufe() {
  return `<h1>Läufe</h1><section><button class="haupt" data-act="eintragen">Lauf eintragen</button></section>
    ${s.laeufe.length ? laufListe(R.sortiert(s.laeufe).reverse()) : '<p class="karte">Noch keine Läufe. Trag auch Läufe vor dem Planstart ein, sie zählen für die 10-%-Regel.</p>'}`;
}

/* ---------- Übersicht ---------- */
function wochenDaten() {
  const erster = R.sortiert(s.laeufe)[0]?.datum;
  const vor = [];
  for (let i = 5; i > 0; i--) { const mo = R.plusTage(R.PLANSTART, -7 * i); if (erster && R.plusTage(mo, 6) >= erster) vor.push({ montag: mo }); }
  return [...vor, ...PLAN].map((w) => {
    const l = R.sortiert(R.imZeitraum(s.laeufe, w.montag, R.plusTage(w.montag, 6)));
    return {
      montag: w.montag, nr: R.isoWoche(w.montag), geplant: w.kw ? R.planKm(w) : 0, planLaengster: w.kw ? R.planLaengster(w) : 0,
      km: l.reduce((a, x) => a + x.km, 0), laengster: l.length ? Math.max(...l.map((x) => x.km)) : null,
      laeufe: l.map((x) => ({ ...x, tag: R.tageZwischen(w.montag, x.datum) })),
    };
  });
}
let sichtbar = [];
function zeigeUebersicht() {
  const alle = wochenDaten(), mo = R.montagVon(heute());
  let i = alle.findIndex((w) => w.montag === mo);
  if (i < 0) i = heute() < R.PLANSTART ? 0 : alle.length - 1;
  const ab = Math.max(0, Math.min(i - 7, alle.length - 12));
  sichtbar = bereich === '12' ? alle.slice(ab, ab + 12) : alle;
  const platz = Math.min(haupt.clientWidth, 640) - 32 - 24 - 30;
  const breite = bereich === '12' ? Math.max(20, Math.floor(platz / 12)) : 24;
  const w = alle.find((x) => x.montag === mo), max = R.laengster30(s, heute()), letzter = R.sortiert(s.laeufe).at(-1);
  const kachel = (a, b) => `<div><b>${a}</b><span>${b}</span></div>`;
  const tabelle = (kopf, zeilen) => `<details><summary>Als Tabelle</summary><div class="tabelle"><table><thead><tr>${kopf.map((k) => `<th scope="col">${k}</th>`).join('')}</tr></thead><tbody>${zeilen.map((z) => `<tr>${z.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
  const leg = (f, t) => `<span><i style="background:var(--${f})"></i>${t}</span>`;
  const karte = (name, titel, legende, dia, tab) => `<article class="karte"><h2>${titel}</h2><div class="legende">${legende}</div><p class="ablesung leise" id="ab-${name}" aria-live="polite">Woche antippen für Werte</p>${dia}${tab}</article>`;
  const gp = leg('geplant', 'Geplant') + leg('gelaufen', 'Gelaufen');
  return `<h1>Übersicht</h1>
    <div class="kacheln">${kachel(`${km(w?.km || 0)}`, `von ${km(w?.geplant || 0)} km diese Woche`)}${kachel(max ? km(max.km) : '–', 'km längster Lauf in 30 Tagen')}${kachel(letzter ? `${letzter.schmerz}/10` : '–', 'Schmerz beim letzten Lauf')}</div>
    <div class="umschalter" role="group" aria-label="Zeitraum">${[['12', '12 Wochen'], ['alle', 'Ganzer Plan']].map(([k, t]) => `<button data-act="bereich" data-wert="${k}" aria-pressed="${bereich === k}">${t}</button>`).join('')}</div>
    ${karte('km', 'Kilometer pro Woche', gp, D.kmDiagramm(sichtbar, breite), tabelle(['KW', 'Geplant', 'Gelaufen'], sichtbar.map((x) => [x.nr, km(x.geplant), km(x.km)])))}
    ${karte('laengster', 'Längster Lauf (km)', gp, D.laengsterDiagramm(sichtbar, breite), tabelle(['KW', 'Geplant', 'Gelaufen'], sichtbar.map((x) => [x.nr, km(x.planLaengster), x.laengster ? km(x.laengster) : '–'])))}
    ${karte('schmerz', 'Schmerz je Lauf (0–10)', '<span><svg viewBox="0 0 12 12"><circle cx="6" cy="6" r="5" fill="var(--schmerz)"/></svg>Lauf</span><span><svg viewBox="0 0 12 12"><path d="M6 0l6 11H0z" fill="var(--schmerz)"/></svg>Morgens schlechter</span><span><svg viewBox="0 0 12 12"><path d="M0 6h5M8 6h4" stroke="var(--leise)" stroke-width="1.5"/></svg>Grenze 3</span>',
      D.schmerzDiagramm(sichtbar, breite, R.SCHMERZ_GRENZE), tabelle(['Datum', 'Schmerz', 'Morgen danach'], sichtbar.flatMap((x) => x.laeufe).map((l) => [datum(l.datum), `${l.schmerz}/10`, { gleich: 'wie vorher', schlechter: 'schlechter' }[l.morgen] ?? '–'])))}`;
}

/* ---------- Daten ---------- */
const installiert = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
function zeigeDaten() {
  return `<h1>Daten</h1>
    <article class="karte"><h2>Sichern und übertragen</h2>
      <p>Deine Daten liegen nur in dieser App auf diesem Gerät. Sichere sie regelmäßig als Datei.</p>
      <p class="leise klein">${s.gesichert ? `Letzter Export: ${new Date(s.gesichert).toLocaleDateString('de-DE')}` : 'Noch nie exportiert'}</p>
      <div class="reihe"><button class="haupt" data-act="export">Exportieren</button><button data-act="import">Importieren</button></div></article>
    ${installiert() ? '' : `<article class="karte"><h2>Zum Home-Bildschirm</h2>
      <p><strong>iPhone:</strong> In Safari auf Teilen tippen, dann „Zum Home-Bildschirm“.</p>
      <p><strong>Android:</strong> In Chrome das Menü öffnen, dann „App installieren“ oder „Zum Startbildschirm hinzufügen“.</p>
      <p>Trag deine Läufe danach nur in der installierten App ein. Auf dem iPhone sind ihre Daten von denen in Safari getrennt.</p></article>`}
    <article class="karte"><h2>Kürzung bei Schmerz</h2><label class="feld">Nächster Lauf kürzer um
      <select data-einst="kuerzung">${[10, 20, 30, 40, 50].map((n) => `<option value="${n}" ${n === s.einst.kuerzung ? 'selected' : ''}>${n} %</option>`).join('')}</select></label></article>
    <article class="karte"><h2>Anleitung zum Plan</h2>${ANLEITUNG.map((a) => `<div><h3>${esc(a.thema)}</h3><p>${esc(a.text)}</p></div>`).join('')}</article>`;
}

/* ---------- Eintragen ---------- */
function formular(id) {
  const l = s.laeufe.find((x) => x.id === id);
  const m = /^KW(\d+)([AB])$/.exec(id || '');
  const v = m && R.sicht(s, +m[1], m[2], heute());
  const mo = m && R.woche(+m[1]).montag;
  const tag = l?.datum ?? (mo && R.plusTage(mo, 6) < heute() ? R.plusTage(mo, 6) : heute());
  const skala = (name, wert) => `<div class="skala">${[...Array(11).keys()].map((n) => `<label><input type="radio" name="${name}" value="${n}" ${wert === n ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div>`;
  const zeit = l ? [Math.floor(l.sek / 3600), Math.floor(l.sek / 60) % 60, l.sek % 60] : ['', '', ''];
  dialog.innerHTML = `<form novalidate data-id="${id || ''}">
    <div><h2 id="dialog-titel">${m ? `KW ${m[1]}, Lauf ${m[2]}` : 'Weiterer Lauf'}</h2>${v ? `<p class="leise">${esc(v.gilt.aufbau)}, ${km(v.gilt.km)} km</p>` : ''}</div>
    <div class="zwei"><label class="feld">Datum<input type="date" name="datum" value="${tag}" max="${heute()}"></label>
    <label class="feld">Distanz (km)<input name="km" inputmode="decimal" autocomplete="off" value="${l ? km(l.km) : ''}"></label></div>
    <fieldset><legend>Dauer</legend><div class="dauer">${['Std.', 'Min.', 'Sek.'].map((t, i) => `<label>${t}<input name="z${i}" inputmode="numeric" autocomplete="off" maxlength="3" value="${zeit[i]}"></label>`).join('')}</div></fieldset>
    <div class="pace"><span>Ø Pace</span><output name="pace">–</output></div>
    <label class="feld">Ø HF (optional)<input name="hf" inputmode="numeric" autocomplete="off" maxlength="3" value="${l?.hf ?? ''}"></label>
    <fieldset><legend>Anstrengung, RPE 0–10 (optional)</legend>${skala('rpe', l?.rpe)}</fieldset>
    <fieldset><legend>Schmerz 0–10</legend>${skala('schmerz', l?.schmerz)}</fieldset>
    <fieldset><legend>Am nächsten Morgen</legend><div class="wahl">${[['', 'Noch offen'], ['gleich', 'Wie vorher'], ['schlechter', 'Schlechter']].map(([w, t]) => `<label><input type="radio" name="morgen" value="${w}" ${(l?.morgen ?? '') === w ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div></fieldset>
    <label class="feld">Notiz<textarea name="notiz" rows="3" maxlength="2000">${esc(l?.notiz)}</textarea></label>
    ${l ? `<button type="button" class="gefahr" data-act="loeschen" data-id="${id}">Lauf löschen</button>` : ''}
    <div class="fuss"><p class="fehler" role="alert"></p><div class="reihe"><button class="haupt" type="submit">Speichern</button><button type="button" data-act="schliessen">Abbrechen</button></div></div></form>`;
  zeigePace();
  dialog.showModal();
}
const lies = (f) => {
  const ganz = (n) => { const t = f.elements[n].value.trim(); return t === '' ? 0 : /^\d+$/.test(t) ? +t : NaN; };
  const k = f.elements.km.value.trim().replace(',', '.');
  return { km: /^\d*\.?\d+$/.test(k) ? Math.round(+k * 1000) / 1000 : NaN, sek: ganz('z0') * 3600 + ganz('z1') * 60 + ganz('z2') };
};
function zeigePace() {
  const f = $('form', dialog), { km: k, sek } = lies(f);
  f.elements.pace.value = k > 0 && sek > 0 ? `${pace(sek, k)} /km` : '–';
}
function speichereLauf(f) {
  const { km: k, sek } = lies(f), e = f.elements, id = f.dataset.id;
  const hf = e.hf.value.trim(), d = e.datum.value;
  const fehler = (t, feld) => { $('.fehler', f).textContent = t; feld?.focus(); };
  if (!Sp.gueltigesDatum(d) || d > heute()) return fehler('Bitte ein Datum bis heute wählen.', e.datum);
  if (!(k > 0 && k <= 200)) return fehler('Bitte die Distanz in km eintragen, z. B. 5,2.', e.km);
  if (!(sek > 0 && sek <= 172800)) return fehler('Bitte die Dauer eintragen.', e.z1);
  if (sek / k < 120 || sek / k > 1800) return fehler(`Eine Pace von ${pace(sek, k)} /km passt nicht. Bitte Distanz und Dauer prüfen.`, e.km);
  if (hf && !(/^\d+$/.test(hf) && +hf >= 30 && +hf <= 250)) return fehler('Die Herzfrequenz muss zwischen 30 und 250 liegen.', e.hf);
  if (e.schmerz.value === '') return fehler('Bitte den Schmerz von 0 bis 10 wählen.', e.schmerz[0]);
  const alt = s.laeufe.find((l) => l.id === id);
  const neu = {
    id: id || `frei-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, datum: d, km: k, sek,
    hf: hf ? +hf : null, rpe: e.rpe.value === '' ? null : +e.rpe.value, schmerz: +e.schmerz.value,
    morgen: e.morgen.value || null, notiz: e.notiz.value.trim(), quelle: alt?.quelle ?? 'manuell', geaendert: Date.now(),
  };
  const vorher = s.laeufe;
  s.laeufe = [...s.laeufe.filter((l) => l.id !== neu.id), neu];
  if (!sichere()) { s.laeufe = vorher; return fehler('Speichern fehlgeschlagen. Der Speicher des Geräts ist voll oder gesperrt.'); }
  dialog.close();
  navigator.storage?.persist?.();
  zeige();
  melde('Lauf gespeichert');
}

/* ---------- Export und Import ---------- */
async function exportiere() {
  const stand = { ...s, gesichert: Date.now() };
  const datei = new File([JSON.stringify(stand, null, 2)], `laufplan-${R.heuteIso()}.json`, { type: 'application/json' });
  const handy = matchMedia('(pointer: coarse)').matches;
  try {
    if (handy && navigator.canShare?.({ files: [datei] })) await navigator.share({ files: [datei] });
    else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(datei); a.download = datei.name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    }
    s.gesichert = stand.gesichert; sichere(); zeige(); melde('Export erstellt');
  } catch (e) { if (e.name !== 'AbortError') melde('Export fehlgeschlagen. Versuch es noch einmal.'); }
}
let wartend = null;
async function importiere(datei) {
  let p = null;
  try { p = Sp.pruefe(JSON.parse(await datei.text())); } catch { /* unten gemeldet */ }
  if (!p) return melde('Diese Datei ist kein Export aus dem Laufplan.');
  const { stand, bilanz: b } = Sp.fuehreZusammen(s, p.stand);
  wartend = stand;
  dialog.innerHTML = `<div class="blatt"><h2 id="dialog-titel">Daten übernehmen?</h2>
    <p>Die Datei enthält ${p.stand.laeufe.length} ${p.stand.laeufe.length === 1 ? 'Lauf' : 'Läufe'}.</p>
    <dl class="werte"><div><dt>Neu</dt><dd>${b.neu}</dd></div><div><dt>Aktualisiert</dt><dd>${b.geaendert}</dd></div><div><dt>Gelöscht</dt><dd>${b.entfernt}</dd></div></dl>
    <p class="leise">Vorhandene Läufe bleiben erhalten. Bei Unterschieden zählt die neuere Änderung, auch bei gelöschten Läufen.</p>
    ${p.verworfen ? `<p class="fehler">Ungültige Einträge, die übersprungen werden: ${p.verworfen}</p>` : ''}
    <div class="reihe"><button class="haupt" data-act="uebernehmen">Übernehmen</button><button data-act="schliessen">Abbrechen</button></div></div>`;
  dialog.showModal();
}

/* ---------- Aktionen ---------- */
function entscheide(slot, status) {
  const v = R.sicht(s, kw, slot, heute()), id = R.slotId(kw, slot);
  if (!v.vorschlag) return;
  // „So lassen“ behält eine bereits angenommene Anpassung und merkt nur die neuen Gründe.
  const behalten = status === 'abgelehnt' && v.angenommen;
  s.anpassungen[id] = {
    ...v.vorschlag, neu: behalten ? v.angenommen.neu : v.vorschlag.neu, status: behalten ? 'angenommen' : status, geprueftKm: v.vorschlag.neu.km, zeit: Date.now(),
  };
  sichere(); zeige(); melde(status === 'angenommen' ? 'Anpassung übernommen' : behalten ? 'Unverändert gelassen' : 'Plan bleibt unverändert');
}
const aktionen = {
  tab: (d) => { tab = d.tab; if (tab === 'woche') kw = R.aktuelleKw(heute()); zeige(true); },
  kw: (d) => { kw = Math.min(PLAN.length, Math.max(1, +d.n)); zeige(true); },
  alle: () => { alleWochen = !alleWochen; zeige(); },
  bereich: (d) => { bereich = d.wert; zeige(); },
  eintragen: (d) => formular(d.id), bearbeiten: (d) => formular(d.id),
  schliessen: () => dialog.close(),
  annehmen: (d) => entscheide(d.slot, 'angenommen'), ablehnen: (d) => entscheide(d.slot, 'abgelehnt'),
  zurueck: (d) => { s.anpassungen[d.id] = { ...s.anpassungen[d.id], status: 'abgelehnt', zeit: Date.now() }; sichere(); zeige(); },
  auslassen: (d) => { s.ausgelassen[d.id] = { an: !!d.an, zeit: Date.now() }; sichere(); zeige(); },
  morgen: (d) => { s.laeufe = s.laeufe.map((l) => (l.id === d.id ? { ...l, morgen: d.wert, geaendert: Date.now() } : l)); sichere(); zeige(); },
  loeschen: (d, el) => {
    if (!el.dataset.sicher) { el.dataset.sicher = 1; el.textContent = 'Wirklich löschen? Noch einmal tippen'; return; }
    s.laeufe = s.laeufe.filter((l) => l.id !== d.id); s.geloescht[d.id] = Date.now();
    sichere(); dialog.close(); zeige(); melde('Lauf gelöscht');
  },
  export: exportiere, import: () => $('#datei').click(),
  uebernehmen: () => { const alt = s; s = wartend; if (!sichere()) s = alt; dialog.close(); zeige(); melde('Daten übernommen'); },
  ablesen: (d, el) => {
    document.querySelectorAll('.treffer.an').forEach((x) => x.classList.remove('an'));
    document.querySelectorAll(`.treffer[data-i="${d.i}"]`).forEach((x) => x.classList.add('an'));
    for (const n of ['km', 'laengster', 'schmerz']) $(`#ab-${n}`).textContent = D.ablesung[n](sichtbar[+d.i]);
  },
};
document.addEventListener('click', (e) => { const el = e.target.closest('[data-act]'); if (el) aktionen[el.dataset.act](el.dataset, el); });
haupt.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse' && e.target.matches?.('.treffer')) aktionen.ablesen(e.target.dataset); });
dialog.addEventListener('input', (e) => { if (e.target.form) zeigePace(); });
dialog.addEventListener('submit', (e) => { e.preventDefault(); speichereLauf(e.target); });
haupt.addEventListener('change', (e) => { if (e.target.dataset.einst) { s.einst = { kuerzung: +e.target.value, zeit: Date.now() }; sichere(); melde('Einstellung gespeichert'); } });
$('#datei').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) importiere(f); e.target.value = ''; });

/* ---------- Anzeige ---------- */
function sicherungsHinweis() {
  const n = s.laeufe.filter((l) => l.geaendert > s.gesichert).length;
  return n >= 6 && Date.now() - s.gesichert > 14 * 864e5 && tab === 'woche'
    ? `<p class="hinweis">${n} Läufe sind noch nicht gesichert. <button class="text" data-act="export">Jetzt exportieren</button></p>` : '';
}
function zeige(nachOben) {
  haupt.innerHTML = { woche: zeigeWoche, laeufe: zeigeLaeufe, uebersicht: zeigeUebersicht, daten: zeigeDaten }[tab]() + sicherungsHinweis();
  document.querySelectorAll('#leiste button').forEach((b) => (b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  if (tab === 'uebersicht' && bereich === 'alle') {
    const i = Math.max(0, sichtbar.findIndex((w) => w.montag === R.montagVon(heute())));
    document.querySelectorAll('.lauf').forEach((el) => { el.scrollLeft = (i - 5) * +el.dataset.breite; });
  }
  if (nachOben) scrollTo(0, 0);
}
Sp.beiFremderAenderung(() => { s = Sp.lade().stand; zeige(); });
// Die App bleibt auf dem Handy oft tagelang offen: beim Zurückkehren den Tag prüfen.
document.addEventListener('visibilitychange', () => {
  if (document.hidden || gemerktHeute === heute()) return;
  gemerktHeute = heute(); kw = R.aktuelleKw(gemerktHeute); if (!dialog.open) zeige();
});
let uhr;
addEventListener('resize', () => { clearTimeout(uhr); uhr = setTimeout(() => { if (tab === 'uebersicht') zeige(); }, 150); });
zeige();
if (geladen.fehler) melde(geladen.fehler);
if ('serviceWorker' in navigator && (!lokal || new URLSearchParams(location.search).has('sw'))) navigator.serviceWorker.register('sw.js');
