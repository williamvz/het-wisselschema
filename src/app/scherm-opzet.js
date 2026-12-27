// Scherm: de wedstrijden. Een lijst van wat er gepland staat, en per
// wedstrijd het klaarzetten: wie is er, hoe spelen we, hoe lang.

import { h, icoon, melding, datumTekst, bevestig, toonSheet, vouwkaart, minutenTekst } from './ui.js';
import { S, wijzig, nieuweWedstrijd, nieuweGast, genereer, wanneer, zonderWissels, vandaag } from './store.js';
import { SPEELVORMEN, formationsForSize, getFormation } from '../lib/formations.js';
import { stand } from '../lib/score.js';
import { tekenMiniVeld } from './veld.js';
import { account, wachtOpOpslaan } from './samenwerken.js';
import { verbindingsStaat } from './kop.js';
import { meldMetHerstel } from './herstel.js';

const PRESET_MIN = [10, 12.5, 15, 20, 25];

export function schermOpzet(ganaar) {
  const w = S.wedstrijd;
  if (!w || S.ui.lijst) return schermWedstrijden(ganaar);

  const wrap = h('div', {});
  wrap.appendChild(terugRij());
  if (!S.team.spelers.length) {
    wrap.appendChild(h('div', { class: 'kaart' }, h('div', { class: 'leeg' },
      h('p', {}, 'Voeg eerst spelers toe aan je team.'),
      h('button', { class: 'knop primair', onclick: () => ganaar('team') }, 'Naar het team'))));
    return wrap;
  }

  const bezig = w.status === 'bezig';

  // Elke wijziging hier gooit het schema weg en laat het opnieuw berekenen.
  // Tijdens een lopende wedstrijd zou dat ook de al gespeelde tijd wissen,
  // dus daar vragen we eerst.
  const doeZet = (fn) => wijzig((s) => { fn(s.wedstrijd); s.wedstrijd.blokken = null; s.wedstrijd.pins = {}; s.wedstrijd.bewust = {}; s.wedstrijd.correctie = {}; },
    { terugdraaibaar: true });
  const zet = (fn) => {
    if (!bezig) { doeZet(fn); return; }
    bevestig('De wedstrijd is bezig',
      'Als je de opzet nu aanpast, vervalt het huidige schema en de gespeelde tijd. Wil je in plaats daarvan iemand wisselen, gebruik dan het live-scherm.',
      () => doeZet(fn), { knop: 'Toch aanpassen', gevaar: true });
  };

  if (bezig) {
    wrap.appendChild(h('div', { class: 'melding midden' },
      h('span', { class: 'ico' }, '!'),
      h('span', {}, 'Deze wedstrijd loopt. Wijzigingen hier gooien het schema en de gespeelde tijd weg.')));
    wrap.appendChild(h('button', { class: 'knop primair breed', style: { marginBottom: '14px' },
      onclick: () => ganaar('live') }, 'Terug naar de wedstrijd'));
  }

  // ---- tegenstander en datum: net ingevuld bij het toevoegen, dus dichtgeklapt
  wrap.appendChild(vouwkaart(`${w.id}:info`,
    vouwKop(w.tegenstander || 'Tegenstander en datum', [datumTekst(w.datum), w.aanvang, w.thuis ? 'thuis' : 'uit'].filter(Boolean).join(' · ')),
    { open: !w.tegenstander },
    h('label', { class: 'veld' }, h('span', {}, 'Tegenstander'),
      h('input', { type: 'text', value: w.tegenstander, placeholder: 'SV Voorbeeld', autocomplete: 'off', enterkeyhint: 'done',
        onchange: (e) => wijzig((s) => { s.wedstrijd.tegenstander = e.target.value.trim(); }) })),
    h('div', { class: 'rij2' },
      h('label', { class: 'veld' }, h('span', {}, 'Datum'),
        h('input', { type: 'date', value: w.datum,
          onchange: (e) => wijzig((s) => { s.wedstrijd.datum = e.target.value; }) })),
      h('label', { class: 'veld' }, h('span', {}, 'Aanvang'),
        h('input', { type: 'time', value: w.aanvang || '',
          onchange: (e) => wijzig((s) => { s.wedstrijd.aanvang = e.target.value; }) }))),
    segment('Thuis of uit', [[true, 'Thuis'], [false, 'Uit']], w.thuis, (v) => wijzig((s) => { s.wedstrijd.thuis = v; }))));

  // ---- aanwezigheid
  const aanwezig = new Set(w.selectie);
  const gasten = w.gasten || [];
  const kaartAanwezig = h('div', { class: 'kaart' });
  kaartAanwezig.appendChild(h('div', { class: 'kaart-kop' },
    h('h2', {}, 'Wie speelt er vandaag?'),
    h('span', { class: 'mini' }, `${aanwezig.size} van ${S.team.spelers.length + gasten.length}`)));
  const rij = h('div', { class: 'chiprij' });
  for (const p of S.team.spelers) {
    rij.appendChild(h('button', { class: 'chip', 'aria-pressed': String(aanwezig.has(p.id)),
      onclick: () => zet((m) => {
        m.selectie = aanwezig.has(p.id) ? m.selectie.filter((x) => x !== p.id) : [...m.selectie, p.id];
        delete m.beschikbaar[p.id];
      }) },
      h('i', { class: 'vinkje' }), p.naam, p.keeper ? h('span', { class: 'vlag K' }, 'K') : null));
  }
  // Een gast doet alleen vandaag mee: wegtikken is weghalen.
  for (const g of gasten) {
    rij.appendChild(h('button', { class: 'chip gast', 'aria-pressed': 'true', 'aria-label': `${g.naam}, gastspeler. Tik om weg te halen.`,
      onclick: () => zet((m) => {
        m.gasten = (m.gasten || []).filter((x) => x.id !== g.id);
        m.selectie = m.selectie.filter((x) => x !== g.id);
        delete m.beschikbaar[g.id];
      }) },
      h('i', { class: 'vinkje' }), g.naam, g.keeper ? h('span', { class: 'vlag K' }, 'K') : null, h('span', { class: 'mini' }, 'gast')));
  }
  kaartAanwezig.appendChild(rij);
  kaartAanwezig.appendChild(h('p', { class: 'vooruitblik', role: 'status' }, vooruitblik(w)));
  kaartAanwezig.appendChild(h('div', { class: 'knoprij', style: { marginTop: '10px' } },
    h('button', { class: 'knop klein stil', onclick: () => zet((m) => { m.selectie = [...S.team.spelers, ...(m.gasten || [])].map((p) => p.id); }) }, 'Iedereen'),
    h('button', { class: 'knop klein stil', onclick: () => zet((m) => { m.selectie = []; m.gasten = []; }) }, 'Niemand'),
    h('button', { class: 'knop klein', onclick: () => gastSheet((g) => zet((m) => {
      m.gasten = [...(m.gasten || []), g];
      m.selectie = [...m.selectie, g.id];
    })) }, icoon('plus', 16), 'Gastspeler')));
  wrap.appendChild(kaartAanwezig);

  // ---- hoe we spelen: meestal hetzelfde als vorige keer, dus dan dichtgeklapt
  const formatie = getFormation(w.formationId);
  const accent = w.opties.vormAccent ?? 0;
  const kaartVorm = vouwkaart(`${w.id}:vorm`,
    vouwKop('Zo spelen we', `${w.speelvorm}-tal · ${formatie.naam} · ${w.periodes} × ${getal(w.periodeMin)} min`),
    { open: !S.archief.length && S.wedstrijden.length < 2 });
  const vorm = kaartVorm.lastChild;
  wrap.appendChild(kaartVorm);

  vorm.appendChild(h('div', { class: 'tussenkop eerste' }, 'Spelers op het veld'));
  vorm.appendChild(segment('Spelers op het veld', SPEELVORMEN.map((n) => [n, `${n}-tal`]), w.speelvorm,
    (n) => zet((m) => { m.speelvorm = n; m.formationId = formationsForSize(n)[0].id; })));

  vorm.appendChild(h('div', { class: 'tussenkop' }, 'Opstelling'));
  vorm.appendChild(h('div', { class: 'opstellingen', 'data-scroll': 'opstellingen' }, ...formationsForSize(w.speelvorm).map((f) =>
    h('button', { class: 'opstelling', 'aria-pressed': String(f.id === w.formationId), onclick: () => zet((m) => { m.formationId = f.id; }) },
      tekenMiniVeld(f.id, 62), h('span', {}, f.naam)))));

  vorm.appendChild(h('div', { class: 'rij2', style: { marginTop: '16px' } },
    h('div', { class: 'veld' }, h('span', {}, 'Aantal perioden'),
      segment('Aantal perioden', [2, 3, 4].map((n) => [n, String(n)]), w.periodes, (n) => zet((m) => { m.periodes = n; }))),
    h('label', { class: 'veld' }, h('span', {}, 'Minuten per periode'),
      h('select', { onchange: (e) => zet((m) => { m.periodeMin = Number(e.target.value); }) },
        ...[...new Set([...PRESET_MIN, w.periodeMin])].sort((x, y) => x - y).map((m2) =>
          h('option', { value: String(m2), selected: w.periodeMin === m2 }, `${getal(m2)} min`))))));

  // Niemand op de bank: dan valt er niets te wisselen, en ook niets in te stellen.
  if (zonderWissels(w)) {
    vorm.appendChild(h('p', { class: 'uitleg' },
      `Totaal ${getal(w.periodes * w.periodeMin)} minuten. Er zijn niet meer spelers dan plekken, dus geen wissels: iedereen speelt de hele wedstrijd. Bij de rust kan wel iemand anders op doel gaan.`));
  } else {
    vorm.appendChild(h('div', { class: 'veld' }, h('span', {}, 'Wisselmomenten per periode'),
      segment('Wisselmomenten per periode', [[1, 'Eén: bij de rust'], [2, 'Twee: ook halverwege']], w.blokkenPerPeriode,
        (n) => zet((m) => { m.blokkenPerPeriode = n; }))));
    vorm.appendChild(h('p', { class: 'uitleg' },
      `Totaal ${getal(w.periodes * w.periodeMin)} minuten, in ${w.periodes * w.blokkenPerPeriode} blokken van ${getal(Math.round(w.periodeMin / w.blokkenPerPeriode * 10) / 10)} minuten.`));
  }

  const accentUit = h('span', { class: 'mini' }, accentTekst(accent));
  vorm.appendChild(h('div', { class: 'kaart-kop', style: { margin: '16px 0 4px' } }, h('h3', {}, 'Verdeling van de speeltijd'), accentUit));
  vorm.appendChild(h('input', { type: 'range', class: 'schuif', min: '0', max: '100', step: '10', 'aria-label': 'Verdeling van de speeltijd',
    value: String(Math.round(accent * 100)),
    oninput: (e) => { accentUit.textContent = accentTekst(Number(e.target.value) / 100); },
    onchange: (e) => wijzig((s) => { s.wedstrijd.opties.vormAccent = Number(e.target.value) / 100; }) }));
  vorm.appendChild(h('div', { style: { display: 'flex', justifyContent: 'space-between' } },
    h('span', { class: 'mini' }, 'Iedereen evenveel'), h('span', { class: 'mini' }, 'Accent op basisspelers')));
  if (accent > 0.05) {
    vorm.appendChild(h('div', { class: 'melding midden', style: { marginTop: '10px' } },
      h('span', { class: 'ico' }, '!'),
      h('span', {}, 'In de jeugd tot en met JO12 is gelijke speeltijd het uitgangspunt van de KNVB. Gebruik dit met mate.')));
  }

  // ---- actie
  wrap.appendChild(h('button', { class: 'knop stil breed',
    onclick: () => bevestig('Wedstrijd weggooien?',
      account.modus === 'team'
        ? 'De wedstrijd verdwijnt uit de lijst, ook bij je medetrainers. De opzet en het schema zijn dan weg.'
        : 'De opzet en het schema van deze wedstrijd verdwijnen.',
      () => { wijzig((s) => { s.wedstrijd = null; s.ui.lijst = true; }, { terugdraaibaar: true }); meldMetHerstel('Wedstrijd weggegooid'); },
      { knop: 'Weggooien', gevaar: true }) },
    'Deze wedstrijd weggooien'));

  const genoeg = aanwezig.size >= 2;
  const maakSchema = () => { genereer({ nieuweSeed: true }); ganaar('schema'); melding('Wisselschema gemaakt'); };
  const maak = () => {
    if (!bezig) { maakSchema(); return; }
    bevestig('De wedstrijd is bezig', 'Een nieuw schema wist de gespeelde tijd van deze wedstrijd.',
      maakSchema, { knop: 'Nieuw schema', gevaar: true });
  };
  // Altijd onder je duim: hier kom je voor.
  wrap.appendChild(h('div', { class: 'actiebalk' }, w.blokken
    ? [h('button', { class: 'knop groot', disabled: !genoeg, onclick: maak }, icoon('vernieuw', 18), 'Opnieuw maken'),
      h('button', { class: 'knop primair groot', style: { flex: '2' }, onclick: () => ganaar('schema') }, 'Naar het schema')]
    : h('button', { class: 'knop primair breed groot', disabled: !genoeg, onclick: maak },
      genoeg ? icoon('schema', 20) : null, genoeg ? 'Maak het wisselschema' : 'Kies minstens twee spelers')));
  return wrap;
}

const getal = (n) => String(n).replace('.', ',');

const vouwKop = (titel, samenvatting) => h('span', { class: 'vouw-kop' }, h('b', {}, titel), h('small', {}, samenvatting));

/** Een rij knoppen waarvan er één aan staat. */
function segment(naam, keuzes, gekozen, kies) {
  return h('div', { class: 'segment', role: 'group', 'aria-label': naam }, ...keuzes.map(([v, l]) =>
    h('button', { 'aria-pressed': String(v === gekozen), onclick: () => { if (v !== gekozen) kies(v); } }, l)));
}

/** In één zin wat deze selectie betekent: hoeveel er op de bank zitten, en hoe lang ieder ongeveer speelt. */
function vooruitblik(w) {
  const formatie = getFormation(w.formationId);
  const n = w.selectie.length;
  const plekken = formatie.speelvorm;
  if (n < 2) return 'Tik aan wie er is.';
  const spelers = [...S.team.spelers, ...(w.gasten || [])].filter((p) => w.selectie.includes(p.id));
  const delen = [n > plekken
    ? `${n - plekken} op de bank · ieder speelt ongeveer ${minutenTekst((w.periodes * w.periodeMin * 60 * plekken) / n)}`
    : n === plekken ? 'Precies genoeg: geen wissels, iedereen speelt alles' : `${plekken - n} te weinig voor een ${plekken}-tal`];
  if (formatie.slots.some((x) => x.role === 'K') && !spelers.some((p) => p.keeper)) delen.push('let op: niemand kan keepen');
  return delen.join(' · ');
}

/** Bovenaan een wedstrijd: terug naar de lijst, en of alles is opgeslagen. */
function terugRij() {
  const rij = h('div', { class: 'terugrij' },
    h('button', { class: 'knop klein stil', onclick: () => naarLijst() }, '‹ Alle wedstrijden'));
  const staat = opslagStaat();
  if (staat) rij.appendChild(h('span', { class: `opslag ${staat.klasse}`, role: 'status', title: staat.uitleg }, staat.tekst));
  return rij;
}

function naarLijst() {
  wijzig((s) => { s.ui.lijst = true; });
  window.scrollTo(0, 0);
}

/**
 * Wat je in een wedstrijd verandert, wordt meteen opgeslagen. Hier zie je
 * dat het ook bij de server is - en dus bij je medetrainers.
 */
function opslagStaat() {
  if (account.modus !== 'team') return null;
  const v = verbindingsStaat();
  if (v.klasse === 'ok') return { klasse: 'ok', tekst: '✓ Opgeslagen', uitleg: 'Je medetrainers zien dit ook.' };
  if (v.klasse === 'bezig') return { klasse: 'bezig', tekst: 'Opslaan…', uitleg: v.tekst };
  return { klasse: 'uit', tekst: account.onverstuurd ? 'Nog niet opgeslagen' : 'Geen verbinding', uitleg: v.tekst };
}

/**
 * Een speler van een ander team die vandaag meedoet: naam, en of hij kan
 * keepen. Hij komt niet in het team en krijgt geen seizoenssaldo.
 */
export function gastSheet(opToevoegen, { uitleg = 'Doet er vandaag iemand van een ander team mee? Die zet je hier alleen in deze wedstrijd; in je team komt hij niet.' } = {}) {
  toonSheet('Gastspeler', (c, sluit) => {
    let keeper = false;
    const naam = h('input', { type: 'text', placeholder: 'Voornaam', autocomplete: 'off', required: true });
    const keeperKnop = h('button', { class: 'schakel', type: 'button', 'aria-pressed': 'false', 'aria-label': 'Kan keepen',
      onclick: () => { keeper = !keeper; keeperKnop.setAttribute('aria-pressed', String(keeper)); } }, h('i', {}));
    c.appendChild(h('p', { class: 'uitleg' }, uitleg));
    c.appendChild(h('form', { onsubmit: (e) => {
      e.preventDefault();
      if (!naam.value.trim()) { melding('Vul een naam in'); return; }
      const g = nieuweGast(naam.value.trim(), keeper);
      sluit();
      opToevoegen(g);
    } },
      h('label', { class: 'veld' }, h('span', {}, 'Naam'), naam),
      h('div', { class: 'strook' },
        h('div', { class: 'kop2' }, 'Kan keepen', h('small', {}, 'Alleen dan kan hij op doel komen')),
        keeperKnop),
      h('div', { class: 'knoprij', style: { marginTop: '16px' } },
        h('button', { class: 'knop', type: 'button', onclick: sluit }, 'Annuleren'),
        h('button', { class: 'knop primair', type: 'submit', style: { flex: '2' } }, 'Toevoegen'))));
  });
}

const accentTekst = (v) => (v < 0.05 ? 'volledig gelijk' : v < 0.35 ? 'licht accent' : v < 0.7 ? 'duidelijk accent' : 'sterk accent');

// ------------------------------------------------------------- de lijst
/** Alle wedstrijden van het team die nog gespeeld worden, en de laatst gespeelde. */
export function schermWedstrijden(ganaar) {
  const wrap = h('div', {});
  const open = S.wedstrijd;
  const lijst = [...S.wedstrijden].sort((a, b) => wanneer(a).localeCompare(wanneer(b)));
  if (!lijst.length) {
    wrap.appendChild(h('div', { class: 'kaart' }, h('div', { class: 'leeg' },
      h('div', { class: 'leeg-ico' }, icoon('opzet', 30)),
      h('h2', {}, 'Nog geen wedstrijden gepland'),
      h('p', {}, account.modus === 'team'
        ? 'Voeg een wedstrijd toe. Je medetrainers zien hem dan ook, en kunnen meehelpen met klaarzetten.'
        : 'Voeg een wedstrijd toe en laat de app het wisselschema maken.'))));
  } else {
    wrap.appendChild(h('div', { class: 'tussenkop eerste' }, `Gepland · ${lijst.length}`));
    for (const w of lijst) wrap.appendChild(wedstrijdRij(w, w === open, ganaar));
  }

  if (S.archief.length) {
    wrap.appendChild(h('div', { class: 'tussenkop' }, 'Laatst gespeeld'));
    for (const a of S.archief.slice(0, 3)) {
      const { wij, zij } = stand(a.doelpunten);
      wrap.appendChild(h('button', { class: 'kaart wedstrijdrij gespeeld', onclick: () => ganaar('archief') },
        datumBlok(a.datum),
        h('div', { class: 'naam' }, a.tegenstander || 'Onbekende tegenstander',
          h('small', {}, `${a.thuis ? 'thuis' : 'uit'} · ${getFormation(a.formationId).naam}`)),
        (a.doelpunten || []).length ? h('b', { class: 'uitslag' }, `${wij}-${zij}`) : null,
        h('span', { class: 'pijl', 'aria-hidden': 'true' }, '›')));
    }
  }
  wrap.appendChild(h('div', { class: 'actiebalk' },
    h('button', { class: 'knop primair breed groot', onclick: () => nieuweWedstrijdSheet(ganaar) }, icoon('plus', 20), 'Nieuwe wedstrijd')));
  return wrap;
}

function datumBlok(iso) {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return h('div', { class: 'datumblok' }, h('b', {}, '?'));
  const deel = (o) => d.toLocaleDateString('nl-NL', o).replace('.', '');
  return h('div', { class: `datumblok${iso === vandaag() ? ' nu' : ''}` },
    h('small', {}, iso === vandaag() ? 'vandaag' : deel({ weekday: 'short' })), h('b', {}, String(d.getDate())), h('small', {}, deel({ month: 'short' })));
}

function wedstrijdRij(w, open, ganaar) {
  const status = w.status === 'bezig' ? h('span', { class: 'vlag live' }, 'LIVE')
    : w.blokken ? h('span', { class: 'vlag' }, 'SCHEMA KLAAR') : null;
  const details = [w.aanvang, w.thuis ? 'thuis' : 'uit', w.door ? `door ${w.door}` : null].filter(Boolean);
  return h('button', { class: 'kaart wedstrijdrij', 'aria-current': open ? 'true' : null,
    onclick: () => {
      wijzig((s) => { s.ui.wedstrijdId = w.id; s.ui.lijst = false; });
      ganaar(w.status === 'bezig' ? 'live' : 'opzet');
    } },
    datumBlok(w.datum),
    h('div', { class: 'naam' }, w.tegenstander || 'Tegenstander nog onbekend', h('small', {}, details.join(' · ')), status), h('span', { class: 'pijl', 'aria-hidden': 'true' }, '›'));
}

/**
 * Een wedstrijd toevoegen: tegenstander, datum, aanvang, thuis of uit. Pas
 * bij Opslaan bestaat hij, en dan staat hij ook bij je medetrainers. De rest
 * (wie er is, de opstelling) zet je daarna klaar.
 */
export function nieuweWedstrijdSheet(ganaar) {
  toonSheet('Nieuwe wedstrijd', (c, sluit) => {
    let thuis = true;
    const tegen = h('input', { type: 'text', placeholder: 'SV Voorbeeld', autocomplete: 'off' });
    const datum = h('input', { type: 'date', value: vandaag(), required: true });
    const aanvang = h('input', { type: 'time' });
    const segment = h('div', { class: 'segment' });
    const tekenSegment = () => segment.replaceChildren(...[[true, 'Thuis'], [false, 'Uit']].map(([v, l]) =>
      h('button', { type: 'button', 'aria-pressed': String(thuis === v), onclick: () => { thuis = v; tekenSegment(); } }, l)));
    tekenSegment();
    const fout = h('p', { class: 'fout', role: 'alert' });
    const knop = h('button', { class: 'knop primair', type: 'submit', style: { flex: '2' } }, 'Opslaan');

    c.appendChild(h('form', { onsubmit: async (e) => {
      e.preventDefault();
      if (!datum.value) { fout.textContent = 'Kies een datum.'; datum.focus(); return; }
      knop.disabled = true;
      knop.textContent = 'Opslaan…';
      // Instellingen als speelvorm en speeltijd van de vorige wedstrijd.
      const vorige = S.archief[0] || S.wedstrijden[S.wedstrijden.length - 1] || null;
      wijzig((s) => {
        const w = nieuweWedstrijd(vorige ? { ...vorige } : null);
        Object.assign(w, { tegenstander: tegen.value.trim(), datum: datum.value, aanvang: aanvang.value, thuis });
        if (account.modus === 'team' && account.gebruiker?.naam) w.door = account.gebruiker.naam.split(/\s+/)[0];
        w.selectie = s.team.spelers.map((p) => p.id);
        s.wedstrijd = w;
        s.ui.lijst = false;
        s.ui.scherm = 'opzet';
      });
      const waar = await wachtOpOpslaan();
      sluit();
      ganaar('opzet');
      melding(waar === 'server' ? '✓ Opgeslagen. Je medetrainers zien hem nu ook.'
        : waar === 'later' ? 'Opgeslagen op je telefoon. Hij gaat naar de server zodra er bereik is.'
        : '✓ Wedstrijd opgeslagen');
    } },
      h('label', { class: 'veld' }, h('span', {}, 'Tegenstander'), tegen),
      h('div', { class: 'rij2' },
        h('label', { class: 'veld' }, h('span', {}, 'Datum'), datum),
        h('label', { class: 'veld' }, h('span', {}, 'Aanvang'), aanvang)),
      segment,
      fout,
      h('div', { class: 'knoprij', style: { marginTop: '16px' } },
        h('button', { class: 'knop', type: 'button', onclick: sluit }, 'Annuleren'),
        knop)));
  });
}
