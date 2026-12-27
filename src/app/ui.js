// Minimale UI-gereedschapskist. Geen framework: de app is klein genoeg om
// de DOM gewoon opnieuw op te bouwen, en dat scheelt een halve megabyte.

export function h(tag, props = {}, ...kinderen) {
  const el = document.createElement(tag);
  vulIn(el, props, kinderen);
  return el;
}

export function svgEl(tag, props = {}, ...kinderen) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else el.setAttribute(k, v);
  }
  hangAan(el, kinderen);
  return el;
}

function vulIn(el, props, kinderen) {
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'type' || k === 'placeholder') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  hangAan(el, kinderen);
}

function hangAan(el, kinderen) {
  for (const k of kinderen.flat(4)) {
    if (k == null || k === false) continue;
    el.appendChild(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}

export const leegmaken = (el) => { while (el.firstChild) el.removeChild(el.firstChild); return el; };

// ------------------------------------------------------------------ opmaak
export const mmss = (sec) => {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
export const minuten = (sec) => `${Math.round(sec / 60)}`;
export const minutenTekst = (sec) => `${Math.round(sec / 60)} min`;
export const saldoTekst = (sec) => {
  const m = Math.round(sec / 60);
  return m === 0 ? '0' : (m > 0 ? `+${m}` : `${m}`);
};

export function initialen(naam) {
  const d = String(naam || '').trim().split(/\s+/);
  if (!d[0]) return '?';
  return (d.length > 1 ? d[0][0] + d[d.length - 1][0] : d[0].slice(0, 2)).toUpperCase();
}
export const voornaam = (naam) => String(naam || '').trim().split(/\s+/)[0] || '?';
/** Voor teams is het getal het herkenbare deel: JO9-1 wordt "9-1", JO11-2 "11-2". */
export function teamInitialen(naam) {
  const m = /\d[\w-]*/.exec(String(naam || ''));
  return m ? m[0].slice(0, 4) : initialen(naam);
}

export const datumTekst = (iso) => {
  try {
    return new Date(iso + 'T12:00:00').toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short' });
  } catch (e) { return iso; }
};

// ------------------------------------------------------------------ iconen
const PADEN = {
  team: 'M16 19v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 17.5V19M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm10 8v-1.5a3.5 3.5 0 0 0-2.6-3.4M15.5 4.3a3.5 3.5 0 0 1 0 6.5',
  opzet: 'M4 7h16M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2M4 7v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7M9 3v3m6-3v3M8 12h8m-8 4h5',
  schema: 'M4 5h16M4 5v14M4 5a0 0 0 0 0 0 0m16 0v14M4 19h16M9.5 5v14M14.5 5v14M4 12h16',
  live: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v5l3.5 2',
  archief: 'M4 8h16M5 8V6a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v2M6 8v10a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V8M10 12h4',
  club: 'M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6l-7-3Zm-3 9 2 2 4-4',
  tandwiel: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm8.4-3a8.4 8.4 0 0 0-.16-1.6l2.1-1.6-2-3.5-2.5 1a8.4 8.4 0 0 0-2.8-1.6L14.6 2h-4l-.44 2.7a8.4 8.4 0 0 0-2.8 1.6l-2.5-1-2 3.5 2.1 1.6a8.4 8.4 0 0 0 0 3.2l-2.1 1.6 2 3.5 2.5-1a8.4 8.4 0 0 0 2.8 1.6l.44 2.7h4l.44-2.7a8.4 8.4 0 0 0 2.8-1.6l2.5 1 2-3.5-2.1-1.6c.1-.52.16-1.06.16-1.6Z',
  terug: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  plus: 'M12 5v14M5 12h14',
  deel: 'M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M12 15V3m0 0L8 7m4-4 4 4',
  vernieuw: 'M20 11a8 8 0 1 0-.6 3M20 5v6h-6',
  start: 'M8 5.5v13a.6.6 0 0 0 .92.5l10-6.5a.6.6 0 0 0 0-1l-10-6.5A.6.6 0 0 0 8 5.5Z',
  pauze: 'M8.5 5.5v13M15.5 5.5v13',
  bal: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 5.2-3.6 2.6 1.4 4.2h4.4l1.4-4.2L12 8.2ZM12 3v5.2M20.6 9.3l-5 1.5M17.3 19.3 14.2 15M6.7 19.3 9.8 15M3.4 9.3l5 1.5',
  medisch: 'M9.5 4h5v5.5H20v5h-5.5V20h-5v-5.5H4v-5h5.5V4Z',
  erbij: 'M15 19v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 3 17.5V19M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm9-3v6m-3-3h6',
  print: 'M7 8V4h10v4M7 17H5a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1h-2M7 14h10v6H7v-6Z',
  klok: 'M12 5a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm0 4v4l2.5 1.5M9.5 2.5h5',
  vink: 'M5 12.5l4.5 4.5L19 7.5',
  sluit: 'M6 6l12 12M18 6 6 18',
  ruil: 'M7 4 3.5 7.5 7 11M4 7.5h12M17 13l3.5 3.5L17 20M20 16.5H8',
  fluit: 'M12 3v4m0 0a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm-2.5 7h5',
};
export function icoon(naam, grootte = 21) {
  return svgEl('svg', { viewBox: '0 0 24 24', width: grootte, height: grootte, fill: 'none', stroke: 'currentColor',
    'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' },
    svgEl('path', { d: PADEN[naam] || PADEN.schema }));
}

// ------------------------------------------------------------------ sheets
let openSheet = null;

// De terugknop (Android) en de terugveeg (iOS) sluiten een open sheet, in
// plaats van de app te verlaten. Daarvoor krijgt een open sheet een eigen stap
// in de geschiedenis. Vaak volgt op het sluiten meteen een nieuwe sheet; dan
// blijft die stap staan, vandaar het korte wachten.
let terugOnderweg = false;
const inSheetStap = () => !!(history.state && history.state.sheet);
function stapErbij() {
  try { if (!inSheetStap() && !terugOnderweg) history.pushState({ sheet: true }, ''); } catch (e) { /* dan zonder */ }
}
function stapEraf() {
  setTimeout(() => {
    if (openSheet || terugOnderweg || !inSheetStap()) return;
    terugOnderweg = true;
    history.back();
  }, 60);
}
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    if (terugOnderweg) {
      terugOnderweg = false;
      if (openSheet) stapErbij(); // intussen ging er alweer een open
      return;
    }
    if (openSheet && !inSheetStap()) sluitSheet();
  });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') sluitSheet(); });
}

export function sluitSheet() {
  if (openSheet) {
    // Laat geen invoerveld gefocust achter: iOS Safari biedt dan na het
    // schudden van de telefoon "typen ongedaan maken" aan.
    const actief = document.activeElement;
    if (actief && openSheet.contains(actief) && typeof actief.blur === 'function') actief.blur();
    openSheet.remove(); openSheet = null; document.body.style.overflow = '';
    stapEraf();
  }
}
export function toonSheet(titel, bouwInhoud) {
  sluitSheet();
  const paneel = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': titel });
  const overlay = h('div', { class: 'overlay', onclick: (e) => { if (e.target === overlay) sluitSheet(); } }, paneel);
  const kop = h('div', { class: 'sheet-kop' },
    h('div', { class: 'greep' }),
    titel ? h('h2', {}, titel) : null,
    h('button', { class: 'sheet-sluit', type: 'button', 'aria-label': 'Venster dicht', onclick: () => sluitSheet() }, icoon('sluit', 18)));
  paneel.appendChild(kop);
  const inhoud = h('div', { class: 'sheet-inhoud' });
  paneel.appendChild(inhoud);
  bouwInhoud(inhoud, sluitSheet);
  veegDicht(kop, paneel);
  document.body.appendChild(overlay);
  document.body.style.overflow = 'hidden';
  openSheet = overlay;
  stapErbij();
  const eerste = inhoud.querySelector('input, button, select, textarea');
  if (eerste && !('ontouchstart' in window)) setTimeout(() => eerste.focus(), 30);
  return sluitSheet;
}

/** Aan de greep of de titel naar beneden vegen sluit de sheet. */
function veegDicht(kop, paneel) {
  kop.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('button')) return;
    const begin = { y: e.clientY, t: performance.now() };
    let dy = 0;
    try { kop.setPointerCapture(e.pointerId); } catch (err) { /* dan zonder */ }
    paneel.style.transition = 'none';
    const beweeg = (ev) => {
      dy = Math.max(0, ev.clientY - begin.y);
      paneel.style.transform = `translateY(${dy}px)`;
    };
    const klaar = (ev) => {
      kop.removeEventListener('pointermove', beweeg);
      kop.removeEventListener('pointerup', klaar);
      kop.removeEventListener('pointercancel', klaar);
      const snel = dy / Math.max(1, performance.now() - begin.t) > 0.6;
      if (ev.type === 'pointerup' && (dy > 110 || (snel && dy > 30))) { sluitSheet(); return; }
      paneel.style.transition = '';
      paneel.style.transform = '';
    };
    kop.addEventListener('pointermove', beweeg);
    kop.addEventListener('pointerup', klaar);
    kop.addEventListener('pointercancel', klaar);
  });
}

/**
 * Het toetsenbord schuift op een telefoon over de pagina heen. Een sheet staat
 * onderaan en zou eronder verdwijnen; `--toetsenbord` tilt hem erboven.
 */
export function volgToetsenbord() {
  const vv = window.visualViewport;
  if (!vv) return;
  const meet = () => {
    // Ingezoomd zegt de hoogte niets over het toetsenbord.
    const hoog = vv.scale > 1.05 ? 0 : Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    document.documentElement.style.setProperty('--toetsenbord', `${hoog > 80 ? Math.round(hoog) : 0}px`);
  };
  vv.addEventListener('resize', meet);
  vv.addEventListener('scroll', meet);
}

export function bevestig(titel, tekst, opBevestigd, { knop = 'Ja, doen', gevaar = false } = {}) {
  toonSheet(titel, (c, sluit) => {
    c.appendChild(h('p', { class: 'uitleg', style: { fontSize: '.95rem', marginBottom: '16px' } }, tekst));
    c.appendChild(h('div', { class: 'knoprij' },
      h('button', { class: 'knop', onclick: sluit }, 'Annuleren'),
      h('button', { class: `knop ${gevaar ? 'gevaar' : 'primair'}`, onclick: () => { sluit(); opBevestigd(); } }, knop)));
  });
}

// ------------------------------------------------------------------ melding
let toastTimer = null;
/** Kort bericht onderin. `actie`: { tekst, fn }, een knop erbij (bv. Herstel). */
export function melding(tekst, { actie = null } = {}) {
  let el = document.getElementById('toast');
  if (!el) {
    el = h('div', { id: 'toast', class: 'niet-printen', role: 'status', 'aria-live': 'polite' });
    document.body.appendChild(el);
  }
  const weg = () => { clearTimeout(toastTimer); el.classList.remove('zichtbaar'); };
  el.replaceChildren(h('span', {}, tekst),
    ...(actie ? [h('button', { type: 'button', onclick: () => { weg(); actie.fn(); } }, actie.tekst)] : []));
  el.classList.add('zichtbaar');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(weg, actie ? 5000 : 2600);
}

// ------------------------------------------------------------------ signalen
let audioCtx = null;
/**
 * iOS (en Chrome) laten pas geluid toe na een aanraking, en een wisselsignaal
 * komt van een klok, niet van een vinger. Daarom bij een tik alvast
 * klaarzetten; na een telefoontje of vergrendelen zet een volgende tik het weer aan.
 */
export function wekGeluid() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state !== 'running') audioCtx.resume()?.catch?.(() => {});
  } catch (e) { /* geluid is een extraatje, geen voorwaarde */ }
}
export function piep({ aantal = 2, hoog = 880 } = {}) {
  try {
    wekGeluid();
    for (let i = 0; i < aantal; i++) {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      const t = audioCtx.currentTime + i * 0.26;
      o.frequency.value = hoog; o.type = 'triangle';
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.5, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(t); o.stop(t + 0.22);
    }
  } catch (e) { /* geluid is een extraatje, geen voorwaarde */ }
}
export const kanTrillen = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
export function tril(patroon = [120, 60, 120]) {
  try { if (kanTrillen) navigator.vibrate(patroon); } catch (e) { /* niet overal beschikbaar */ }
}
/** Een iPhone kan niet trillen vanuit de browser: het scherm licht daarom ook even op. */
export function flits() {
  document.getElementById('flits')?.remove();
  const el = h('div', { id: 'flits', 'aria-hidden': 'true', onanimationend: () => el.remove() });
  document.body.appendChild(el);
}

/**
 * Een kaart die open en dicht kan. Het scherm wordt bij elke wijziging opnieuw
 * opgebouwd; `sleutel` onthoudt of hij open stond.
 */
const vouwStand = new Map();
export function vouwkaart(sleutel, kop, { open = false, klasse = '' } = {}, ...inhoud) {
  if (!vouwStand.has(sleutel)) vouwStand.set(sleutel, open);
  const el = h('details', { class: `kaart vouw ${klasse}`, open: vouwStand.get(sleutel) },
    h('summary', {}, kop), h('div', { class: 'vouw-inhoud' }, ...inhoud));
  el.addEventListener('toggle', () => vouwStand.set(sleutel, el.open));
  return el;
}

// -------------------------------------------------------- scherm aan houden
let wakeLock = null;
export async function houdSchermAan(aan) {
  try {
    if (aan && 'wakeLock' in navigator) {
      if (!wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); }
    } else if (wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch (e) { /* browser wil niet, ook prima */ }
}

export function downloadBestand(naam, inhoud, type = 'application/json') {
  const blob = new Blob([inhoud], { type });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: naam });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function kopieer(tekst) {
  try { await navigator.clipboard.writeText(tekst); return true; }
  catch (e) {
    const ta = h('textarea', { style: { position: 'fixed', opacity: '0' } });
    ta.value = tekst; ta.readOnly = true; document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
    ta.blur(); ta.remove();
    return ok;
  }
}
