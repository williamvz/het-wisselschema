// Scherm: het wisselschema. Raster om in één oogopslag te zien wie wanneer
// speelt, plus per blok de opstelling en de wisselinstructie.

import { h, icoon, toonSheet, melding, minutenTekst, mmss, kopieer, bevestig, voornaam } from './ui.js';
import { S, wijzig, wedstrijdSpelers, spelerMetId, plan, genereer, deelLink, klokStart, zonderWissels, ruilBlok, herverdeel, bewusteAfwijkingen, zetCorrectie } from './store.js';
import { getFormation, slotsForCount } from '../lib/formations.js';
import { maakSleepbaar } from './slepen.js';
import { tekenVeld } from './veld.js';
import { meldMetHerstel } from './herstel.js';

let gekozenBlok = 0;

export function blokLabel(blok, w) {
  const p = `P${blok.periode + 1}`; // geen K van kwart: K is de keeper
  return w.blokkenPerPeriode > 1 && !zonderWissels(w) ? `${p}${'abcd'[blok.deel] || blok.deel + 1}` : p;
}

export function schermSchema(ganaar) {
  const w = S.wedstrijd;
  if (!w || !w.blokken) {
    return h('div', { class: 'kaart' }, h('div', { class: 'leeg' },
      h('div', { class: 'leeg-ico' }, icoon('schema', 30)),
      h('h2', {}, !w ? 'Er is nog geen wedstrijd gepland' : 'Er is nog geen schema'),
      h('p', {}, 'Zet een wedstrijd klaar, dan verdeelt de app de speeltijd eerlijk over iedereen.'),
      h('button', { class: 'knop primair', onclick: () => {
        wijzig((s) => { s.ui.lijst = !w; });
        ganaar('opzet');
      } }, w ? 'Wedstrijd klaarzetten' : 'Naar de wedstrijden')));
  }

  const p = plan();
  const formatie = getFormation(w.formationId);
  const spelers = w.selectie.map((id) => spelerMetId(id)).filter(Boolean);
  const wrap = h('div', {});

  // ---- waarschuwingen
  if (p.waarschuwingen.length) {
    const doos = h('div', { style: { marginBottom: '12px' } });
    for (const m of p.waarschuwingen) {
      doos.appendChild(h('div', { class: `melding ${m.ernst}` },
        h('span', { class: 'ico' }, m.ernst === 'hoog' ? '!' : m.ernst === 'midden' ? '!' : 'i'),
        h('span', {}, m.tekst)));
    }
    wrap.appendChild(doos);
  }

  // ---- raster
  const kaart = h('div', { class: 'kaart' });
  kaart.appendChild(h('div', { class: 'kaart-kop' },
    h('h2', {}, 'Wisselschema'),
    h('span', { class: 'mini' }, `${w.periodes * w.periodeMin} min`)));
  const rasterWrap = h('div', { class: 'schema-wrap', 'data-scroll': 'raster' }, rasterTabel(w, p, spelers, formatie, (i) => kiesBlok(i, true)));
  const [vanBlok, vanId] = [(x) => +x.split(':')[0], (x) => x.slice(x.indexOf(':') + 1)];
  maakSleepbaar(rasterWrap, {
    // Alleen binnen één blok; twee bankzitters ruilen verandert niets.
    mag: (a, b) => {
      const i = vanBlok(a);
      if (i !== vanBlok(b)) return false;
      const op = Object.values(p.blokken[i].opstelling);
      return op.includes(vanId(a)) || op.includes(vanId(b));
    },
    opRuil: (a, b) => {
      ruil(w, p.blokken[vanBlok(a)], vanId(a), vanId(b));
    },
    label: (id) => voornaam(spelerMetId(vanId(id))?.naam),
  });
  kaart.appendChild(rasterWrap);
  kaart.appendChild(h('p', { class: 'uitleg', style: { marginTop: '10px', marginBottom: '0' } },
    'Tik op een vakje om te ruilen, of houd vast en sleep binnen de kolom. Een dikke rand: dat blok heb je zelf vastgezet.'));
  wrap.appendChild(kaart);
  const afwijking = afwijkingKaart();
  if (afwijking) wrap.appendChild(afwijking);

  // ---- blok voor blok
  gekozenBlok = Math.min(gekozenBlok, p.blokken.length - 1);
  const kiezer = h('div', { class: 'segment blokkiezer', 'data-scroll': 'blokken' });
  p.blokken.forEach((b, i) => {
    kiezer.appendChild(h('button', { 'aria-pressed': String(i === gekozenBlok),
      onclick: () => kiesBlok(i) },
      blokLabel(b, w), h('small', {},
        `${Math.round(b.vanSec / 60)}-${Math.round(b.totSec / 60)}`)));
  });
  wrap.appendChild(kiezer);

  const detail = h('div', {});
  wrap.appendChild(detail);
  const hertekenDetail = () => {
    detail.replaceChildren(blokDetail(w, p, spelers, formatie, gekozenBlok));
    [...kiezer.children].forEach((k, i) => k.setAttribute('aria-pressed', String(i === gekozenBlok)));
  };
  hertekenDetail();
  function kiesBlok(i, erheen = false) {
    gekozenBlok = i;
    hertekenDetail();
    rasterWrap.querySelectorAll('.kolomkop').forEach((k, j) => k.setAttribute('aria-pressed', String(j === i)));
    if (erheen) kiezer.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  // ---- acties
  wrap.appendChild(h('div', { class: 'gereedschap niet-printen' },
    h('button', { onclick: deelSheet }, icoon('deel'), 'Delen'),
    h('button', { onclick: () => {
      const maak = () => { genereer({ nieuweSeed: true }); melding('Nieuw schema gemaakt'); };
      if (w.status !== 'bezig') { maak(); return; }
      bevestig('De wedstrijd is bezig', 'Een nieuw schema wist de gespeelde tijd van deze wedstrijd.', maak, { knop: 'Nieuw schema', gevaar: true });
    } }, icoon('vernieuw'), 'Andere variant'),
    h('button', { onclick: correctieSheet }, icoon('klok'), 'Minuten corrigeren'),
    h('button', { onclick: () => window.print() }, icoon('print'), 'Printen')));

  wrap.appendChild(h('div', { class: 'actiebalk niet-printen' }, h('button', { class: 'knop primair breed groot',
    onclick: () => {
      if (w.status === 'opzet') wijzig((s) => { s.wedstrijd.status = 'bezig'; });
      ganaar('live');
    } }, icoon('live', 20), w.status === 'bezig' ? 'Terug naar de wedstrijd' : 'Wedstrijd starten')));
  return wrap;
}

// ------------------------------------------------------------------- raster
function rasterTabel(w, p, spelers, formatie, kiesBlok) {
  const nu = w.status === 'bezig' ? p.blokken.findIndex((b) => !b.vast) : -1;
  const kopRij = h('tr', {}, h('th', { class: 'sp' }, 'Speler'),
    ...p.blokken.map((b, i) => h('th', {}, h('button', { class: `kolomkop${i === nu ? ' nu' : ''}`, 'aria-pressed': String(i === gekozenBlok),
      'aria-label': `Opstelling ${blokLabel(b, w)}, vanaf minuut ${Math.round(b.vanSec / 60)}`, onclick: () => kiesBlok(i) },
      blokLabel(b, w), h('small', {}, `${Math.round(b.vanSec / 60)}'`)))),
    h('th', {}, 'Tot.'));

  const lijf = h('tbody', {});
  for (const st of p.statistieken) {
    const speler = spelers.find((q) => q.id === st.spelerId);
    const cellen = p.blokken.map((b, i) => {
      const slotId = Object.keys(b.opstelling).find((sid) => b.opstelling[sid] === st.spelerId);
      const slot = slotId ? formatie.slots.find((s) => s.id === slotId) : null;
      const gepind = !!(w.pins || {})[b.id];
      const speeltNiet = !kanSpelen(w, st.spelerId, b);
      const knop = h('button', {
        class: `cel ${slot ? slot.role : speeltNiet ? 'weg' : 'bank'}${gepind ? ' vast' : ''}${b.vast ? ' gespeeld' : ''}`,
        disabled: b.vast,
        title: `${st.naam} · ${blokLabel(b, w)}`,
        // blokIndex:spelerId, zodat slepen weet in welke kolom het speelt
        'data-speler': b.vast || speeltNiet ? null : `${i}:${st.spelerId}`,
        onclick: () => ruilSheet(w, p, i, st.spelerId),
      }, slot ? slot.label : speeltNiet ? '–' : 'bank');
      return h('td', {}, knop);
    });
    lijf.appendChild(h('tr', {},
      h('td', { class: 'sp' }, voornaam(st.naam)),
      ...cellen,
      h('td', { class: 'tot' }, minutenTekst(st.speelSec))));
  }
  return h('table', { class: 'schema' }, h('thead', {}, kopRij), lijf);
}

const kanSpelen = (w, spelerId, blok) => {
  const v = (w.beschikbaar || {})[spelerId] || {};
  const midden = (blok.vanSec + blok.totSec) / 2;
  return (v.vanaf ?? 0) <= midden && (v.tot ?? Infinity) >= midden;
};

// -------------------------------------------------------------- blokdetail
function blokDetail(w, p, spelers, formatie, i) {
  const blok = p.blokken[i];
  const wissel = p.wissels.find((x) => x.blokIndex === i);
  const kaart = h('div', { class: 'kaart' });

  kaart.appendChild(h('div', { class: 'kaart-kop' },
    h('h3', {}, `${blokLabel(blok, w)} · ${Math.round(blok.vanSec / 60)}-${Math.round(blok.totSec / 60)} min`),
    (w.pins || {})[blok.id]
      ? h('button', { class: 'knop klein stil', onclick: () => wijzig((s) => { delete s.wedstrijd.pins[blok.id]; }) }, 'Losmaken')
      : null,
    blok.vast ? h('span', { class: 'vlag' }, 'GESPEELD') : null));

  if (wissel && (wissel.eruit.length || wissel.erin.length || wissel.verplaatst.length)) {
    kaart.appendChild(wisselKaart(wissel));
  } else if (i === 0) {
    kaart.appendChild(h('p', { class: 'uitleg' }, 'Beginopstelling.'));
  }

  kaart.appendChild(tekenVeld(blok, wedstrijdSpelers(), w.formationId, {
    opTik: blok.vast ? null : (spelerId) => ruilSheet(w, p, i, spelerId),
    sleep: !blok.vast,
  }));

  const opVeld = new Set(Object.values(blok.opstelling));
  const bank = spelers.filter((q) => !opVeld.has(q.id));
  if (bank.length) {
    kaart.appendChild(h('div', { class: 'tussenkop' }, 'Op de bank'));
    kaart.appendChild(h('div', { class: 'chiprij' },
      ...bank.map((q) => {
        const uit = !kanSpelen(w, q.id, blok);
        return h('button', { class: 'chip', disabled: blok.vast || uit,
          'data-speler': blok.vast || uit ? null : q.id,
          style: uit ? { opacity: '.45' } : {},
          onclick: () => ruilSheet(w, p, i, q.id) },
          q.naam, uit ? h('span', { class: 'mini' }, '· niet inzetbaar') : null);
      })));
  }
  if (!blok.vast) {
    kaart.appendChild(h('p', { class: 'uitleg', style: { marginTop: '10px', marginBottom: 0 } },
      'Tik op een speler om te ruilen. Of houd vast en sleep hem naar een ander.'));
    maakSleepbaar(kaart, {
      // Twee bankzitters ruilen verandert niets; wie er niet is, kan niet in het veld.
      mag: (a, b) => kanSpelen(w, a, blok) && kanSpelen(w, b, blok)
        && (Object.values(blok.opstelling).includes(a) || Object.values(blok.opstelling).includes(b)),
      opRuil: (a, b) => {
        ruil(w, blok, a, b);
      },
      label: (id) => voornaam(spelerMetId(id)?.naam),
    });
  }
  return kaart;
}

function wisselKaart(wissel) {
  const doos = h('div', { class: 'wissel' });
  doos.appendChild(h('div', { class: 'wanneer' }, `Wissel op ${mmss(wissel.opSec)}`));
  for (const x of wissel.eruit) {
    doos.appendChild(h('div', { class: 'beweging uit' }, h('span', { class: 'pijl' }, '↓'),
      h('b', {}, x.naam), h('span', {}, `van ${x.van}`)));
  }
  for (const x of wissel.erin) {
    doos.appendChild(h('div', { class: 'beweging erin' }, h('span', { class: 'pijl' }, '↑'),
      h('b', {}, x.naam), h('span', {}, `naar ${x.naar}`)));
  }
  for (const x of wissel.verplaatst) {
    doos.appendChild(h('div', { class: 'beweging schuif' }, h('span', { class: 'pijl' }, '↔'),
      h('b', {}, x.naam), h('span', {}, `${x.van} → ${x.naar}`)));
  }
  return doos;
}

// ---------------------------------------------------------------- handmatig
/** Ruil twee spelers binnen één blok en zet dat blok daarmee vast. */
export function ruilSheet(w, p, blokIndex, spelerId) {
  const blok = p.blokken[blokIndex];
  if (blok.vast) { melding('Dit blok is al gespeeld'); return; }

  const ik = spelerMetId(spelerId);
  const mijnSlot = Object.keys(blok.opstelling).find((sid) => blok.opstelling[sid] === spelerId);
  const anderen = w.selectie
    .map((id) => spelerMetId(id))
    .filter((q) => q && q.id !== spelerId && kanSpelen(w, q.id, blok));

  toonSheet(`${ik.naam} ruilen`, (c, sluit) => {
    c.appendChild(h('p', { class: 'uitleg' }, mijnSlot
      ? `Staat nu opgesteld in ${blokLabel(blok, w)}. Kies met wie je ruilt.`
      : `Zit in ${blokLabel(blok, w)} op de bank. Kies wie eruit gaat.`));
    const lijst = h('div', {});
    for (const q of anderen) {
      const zijnSlot = Object.keys(blok.opstelling).find((sid) => blok.opstelling[sid] === q.id);
      const formatie = getFormation(w.formationId);
      const label = zijnSlot ? (formatie.slots.find((s) => s.id === zijnSlot) || {}).label : 'bank';
      if (!mijnSlot && !zijnSlot) continue; // twee bankzitters ruilen heeft geen effect
      lijst.appendChild(h('button', { class: 'spelerrij',
        onclick: () => { ruil(w, blok, spelerId, q.id); sluit(); } },
        h('div', { class: `bal ${zijnSlot ? (formatie.slots.find((s) => s.id === zijnSlot) || {}).role : ''}` }, label),
        h('div', { class: 'naam' }, q.naam)));
    }
    c.appendChild(lijst);
    if (!lijst.children.length) c.appendChild(h('div', { class: 'leeg' }, 'Niemand om mee te ruilen.'));
  });
}

/** Ruil twee spelers in één blok. Alleen dat blok verandert; de rest van het schema blijft staan. */
function ruil(w, blok, a, b) {
  const voor = speeltijden();
  ruilBlok(blok.id, a, b);
  meldMetHerstel(ruilTekst(voor, speeltijden(), [a, b]));
}

/** Speeltijd per speler (seconden) volgens het schema zoals het nu staat. */
export function speeltijden() {
  const p = plan();
  return new Map((p ? p.statistieken : []).map((x) => [x.spelerId, x.speelSec]));
}

/** "Daan en Sem geruild" of, als er speeltijd verschuift: "Bram en Sem geruild · Bram +10 min, Sem −10 min". */
export function ruilTekst(voor, na, ids) {
  const naam = (id) => voornaam(spelerMetId(id)?.naam);
  const delen = ids.map((id) => ({ id, d: Math.round(((na.get(id) || 0) - (voor.get(id) || 0)) / 60) })).filter((x) => x.d !== 0);
  const geruild = `${naam(ids[0])} en ${naam(ids[1])} geruild`;
  if (!delen.length) return geruild;
  return `${geruild} · ${delen.map((x) => `${naam(x.id)} ${x.d > 0 ? '+' : '−'}${Math.abs(x.d)} min`).join(', ')}`;
}

/**
 * Gespeelde minuten corrigeren: de klok of de wissels liepen niet precies
 * zoals gepland, dus zet hier per speler recht wat er echt gespeeld is.
 */
export function correctieSheet() {
  const w = S.wedstrijd;
  if (!w) return;
  toonSheet('Gespeelde minuten corrigeren', (c) => {
    c.appendChild(h('p', { class: 'uitleg' },
      'Stond iemand langer of korter in het veld dan de app dacht? Zet het hier recht. Het schema blijft staan, tenzij de speeltijd daardoor echt scheef komt te liggen.'));
    const rijen = w.selectie.map((id) => spelerMetId(id)).filter(Boolean).map((q) => {
      const totaal = h('span', { class: 'saldo', style: { width: '56px', textAlign: 'right' } });
      const extra = h('span', { class: 'mini', style: { width: '60px', textAlign: 'right' } });
      const ververs = () => {
        const sec = speeltijden().get(q.id) || 0;
        const corr = ((S.wedstrijd.correctie || {})[q.id]) || 0;
        totaal.textContent = minutenTekst(sec);
        extra.textContent = corr ? `${corr > 0 ? '+' : '−'}${Math.round(Math.abs(corr) / 60)} min` : '';
      };
      const stap = (d) => () => {
        zetCorrectie(q.id, (((S.wedstrijd.correctie || {})[q.id]) || 0) + d);
        ververs();
      };
      ververs();
      return h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 0', borderBottom: '1px solid var(--rand)' } },
        h('span', { style: { flex: '1', fontWeight: '600' } }, voornaam(q.naam)),
        extra, totaal,
        h('button', { class: 'knop klein', 'aria-label': `${q.naam} een minuut minder`, onclick: stap(-60) }, '−1'),
        h('button', { class: 'knop klein', 'aria-label': `${q.naam} een minuut meer`, onclick: stap(60) }, '+1'));
    });
    c.appendChild(h('div', {}, ...rijen));
  });
}

/**
 * Wie bewust meer of minder speelt dan eerlijk, met de knop om dat later
 * weer recht te trekken. Niets als er niets afwijkt.
 */
export function afwijkingKaart() {
  const lijst = bewusteAfwijkingen();
  if (!lijst.length) return null;
  const min = (sec) => `${sec > 0 ? '+' : '−'}${Math.round(Math.abs(sec) / 60)} min`;
  return h('div', { class: 'kaart', style: { marginTop: '12px' } },
    h('h3', {}, 'Bewust anders verdeeld'),
    h('p', { class: 'uitleg', style: { marginBottom: '8px' } },
      lijst.map((x) => `${voornaam(spelerMetId(x.spelerId)?.naam)} ${min(x.sec)}`).join(' · ')
      + '. Het schema laat dit zo en past niets anders aan.'),
    h('button', { class: 'knop', onclick: () => {
      herverdeel();
      meldMetHerstel('Rest van het schema weer eerlijk verdeeld');
    } }, 'Eerlijk herverdelen'));
}

// -------------------------------------------------------------------- delen
function deelSheet() {
  toonSheet('Schema delen', async (c, sluit) => {
    c.appendChild(h('p', { class: 'uitleg' },
      'Het hele schema zit in de link verpakt. Wie hem opent ziet precies dit schema - er komt geen server aan te pas.'));
    const link = await deelLink();
    const veld = h('input', { type: 'text', value: link, readonly: true, onclick: (e) => e.target.select() });
    c.appendChild(veld);
    c.appendChild(h('p', { class: 'mini', style: { marginTop: '6px' } }, `${link.length} tekens`));
    c.appendChild(h('div', { class: 'knoprij', style: { marginTop: '12px' } },
      navigator.share ? h('button', { class: 'knop primair', onclick: async () => {
        try { await navigator.share({ title: 'Wisselschema', text: `Wisselschema ${S.team.naam}`, url: link }); sluit(); }
        catch (e) { /* gebruiker brak af */ }
      } }, 'Versturen') : null,
      h('button', { class: 'knop', onclick: async () => {
        melding(await kopieer(link) ? 'Link gekopieerd' : 'Kopiëren lukte niet - selecteer de tekst zelf');
      } }, 'Kopiëren'),
      h('button', { class: 'knop', onclick: () => { sluit(); tekstSheet(); } }, 'Als tekst')));
  });
}

/** Platte tekst voor in de groepsapp - vaak handiger dan een link. */
function tekstSheet() {
  const w = S.wedstrijd;
  const p = plan();
  const formatie = getFormation(w.formationId);
  const regels = [`${S.team.naam}${w.tegenstander ? ` - ${w.tegenstander}` : ''} (${w.datum})`, ''];
  p.blokken.forEach((b) => {
    const slots = slotsForCount(formatie, Object.keys(b.opstelling).length);
    const opstelling = slots.filter((s) => b.opstelling[s.id])
      .map((s) => `${s.label} ${voornaam((spelerMetId(b.opstelling[s.id]) || {}).naam)}`);
    const opVeld = new Set(Object.values(b.opstelling));
    const bank = w.selectie.filter((id) => !opVeld.has(id))
      .map((id) => voornaam((spelerMetId(id) || {}).naam));
    regels.push(`${blokLabel(b, w)} (${Math.round(b.vanSec / 60)}-${Math.round(b.totSec / 60)} min)`);
    regels.push(`  ${opstelling.join(', ')}`);
    if (bank.length) regels.push(`  bank: ${bank.join(', ')}`);
  });
  regels.push('', 'Speeltijd:');
  for (const st of p.statistieken) regels.push(`  ${voornaam(st.naam)}: ${minutenTekst(st.speelSec)}`);
  const tekst = regels.join('\n');

  toonSheet('Als tekst', (c) => {
    c.appendChild(h('textarea', { readonly: true, style: { minHeight: '260px', fontFamily: 'ui-monospace, monospace', fontSize: '.8rem' }, value: tekst }));
    c.appendChild(h('button', { class: 'knop primair breed', style: { marginTop: '10px' },
      onclick: async () => melding(await kopieer(tekst) ? 'Gekopieerd' : 'Kopiëren lukte niet') }, 'Kopiëren'));
  });
}
