// Scherm: gespeelde wedstrijden en instellingen.

import { h, icoon, bevestig, melding, datumTekst, minutenTekst, voornaam, downloadBestand, vouwkaart, piep, tril, kanTrillen } from './ui.js';
import { meldMetHerstel } from './herstel.js';
import { S, wijzig, vandaag, exporteer, neemOver } from './store.js';
import { account, verbindMet } from './samenwerken.js';
import { verbindingsStaat } from './kop.js';
import { getFormation } from '../lib/formations.js';
import { stand, plusMin, verloop, goalMinuut } from '../lib/score.js';
import { plusMinLabel } from './scherm-live.js';

export function schermArchief() {
  const wrap = h('div', {});

  if (!S.archief.length) {
    wrap.appendChild(h('div', { class: 'kaart' }, h('div', { class: 'leeg' },
      h('div', { class: 'leeg-ico' }, icoon('archief', 30)),
      h('h2', {}, 'Nog geen gespeelde wedstrijden'),
      h('p', {}, 'Rond je een wedstrijd af, dan staan hier de uitslag en de speeltijd van iedereen.'))));
    return wrap;
  }
  const goals = S.archief.filter((a) => (a.doelpunten || []).length).map((a) => stand(a.doelpunten));
  const tel = (fn) => goals.filter(fn).length;
  wrap.appendChild(h('div', { class: 'cijfers' },
    ...[[S.archief.length, 'gespeeld'], [tel((g) => g.wij > g.zij), 'gewonnen'], [tel((g) => g.wij === g.zij), 'gelijk'], [tel((g) => g.wij < g.zij), 'verloren']]
      .map(([n, l]) => h('div', {}, h('b', {}, String(n)), h('small', {}, l)))));
  // De laatste staat open; de rest is een tik verder.
  S.archief.forEach((a, i) => wrap.appendChild(archiefKaart(a, i === 0)));
  return wrap;
}

/** Instellingen: achter het tandwiel (of je account) in de kopbalk. */
export function schermInstellingen() {
  return h('div', {},
    h('div', { class: 'tussenkop eerste' }, 'Instellingen'),
    instellingenKaart(),
    h('div', { class: 'tussenkop' }, 'Samenwerken'),
    samenwerkKaart(),
    overKaart());
}

function archiefKaart(a, open) {
  const goals = a.doelpunten || [];
  const { wij, zij } = stand(goals);
  const uitslag = !goals.length ? '' : wij > zij ? 'winst' : wij < zij ? 'verlies' : 'gelijk';
  const doos = vouwkaart(`archief:${a.id}`, h('span', { class: 'vouw-kop' },
    h('b', {}, a.tegenstander || 'Onbekende tegenstander', goals.length ? h('span', { class: `uitslag ${uitslag}` }, `${wij}-${zij}`) : null),
    h('small', {}, `${datumTekst(a.datum)} · ${a.thuis ? 'thuis' : 'uit'} · ${getFormation(a.formationId).naam} · ${a.periodes}×${a.periodeMin} min${a.duurSec < a.periodes * a.periodeMin * 60 ? `, gestopt na ${minutenTekst(a.duurSec)}` : ''}`)), { open });
  const kaart = doos.lastChild;
  if (goals.length) {
    const naam = (id) => voornaam((a.statistieken.find((x) => x.spelerId === id) || {}).naam);
    kaart.appendChild(h('div', { class: 'tussenkop', style: { marginTop: '10px' } }, 'Doelpunten'));
    for (const d of verloop(goals)) {
      kaart.appendChild(h('div', { class: `beweging ${d.wie === 'wij' ? 'erin' : 'uit'}` },
        h('span', { class: 'pijl', style: { width: '34px' } }, `${goalMinuut(d.sec)}'`),
        h('b', {}, `${d.wij}-${d.zij}`),
        h('span', {}, d.opVeld.map(naam).join(', '))));
    }
  }
  const pm = goals.length ? plusMin(goals) : null;

  const totaalSec = a.statistieken.reduce((n, s) => n + s.speelSec, 0);
  const gasten = a.statistieken.filter((st) => st.gast).length;
  kaart.appendChild(h('div', { class: 'tussenkop', style: { marginTop: '10px' } },
    `Speeltijd · ${a.statistieken.length - gasten} spelers${gasten ? ` + ${gasten} gast${gasten === 1 ? '' : 'en'}` : ''} · ${minutenTekst(totaalSec / (a.statistieken.length || 1))} gemiddeld`));

  const max = Math.max(1, ...a.statistieken.map((s) => s.speelSec));
  for (const st of a.statistieken) {
    kaart.appendChild(h('div', { class: 'tijdrij speelt' },
      h('span', { class: 'wie', title: st.gast ? `${st.naam} (gastspeler)` : null, style: { fontStyle: st.gast ? 'italic' : null } }, voornaam(st.naam)),
      h('div', { class: 'staaf' }, h('i', { class: 'vol', style: { width: `${(st.speelSec / max) * 100}%` } })),
      st.keeperSec ? h('span', { class: 'vlag K' }, 'K') : null,
      h('span', { class: 'saldo' }, minutenTekst(st.speelSec)),
      pm ? plusMinLabel(pm[st.spelerId]) : null));
  }

  kaart.appendChild(h('button', { class: 'knop stil klein', style: { marginTop: '8px' },
    onclick: () => bevestig('Uit het archief halen?',
      'De wedstrijd verdwijnt uit de lijst. Het seizoenssaldo verandert hier niet van.',
      () => { wijzig((s) => { s.archief = s.archief.filter((x) => x.id !== a.id); }, { terugdraaibaar: true }); meldMetHerstel('Uit het archief gehaald'); },
      { knop: 'Verwijderen', gevaar: true }) }, 'Verwijderen'));
  return doos;
}

function instellingenKaart() {
  const kaart = h('div', { class: 'kaart' });
  const schakelaar = (sleutel, titel, uitleg, proef = null) => {
    const knop = h('button', { class: 'schakel', 'aria-pressed': String(!!S.instellingen[sleutel]), 'aria-label': titel,
      onclick: () => {
        wijzig((s) => { s.instellingen[sleutel] = !s.instellingen[sleutel]; });
        if (S.instellingen[sleutel] && proef) proef(); // meteen horen of voelen wat je aanzet
      } }, h('i', {}));
    return h('div', { class: 'strook' }, h('div', { class: 'kop2' }, titel, h('small', {}, uitleg)), knop);
  };

  kaart.appendChild(schakelaar('geluid', 'Geluidssignaal', 'Piept als je moet wisselen, en bij het eind van een periode', () => piep({ aantal: 3 })));
  // Een iPhone laat trillen vanuit de browser niet toe; dan ook geen schakelaar die niets doet.
  if (kanTrillen) kaart.appendChild(schakelaar('trillen', 'Trillen', 'Handig als je telefoon in je jaszak zit', () => tril()));
  kaart.appendChild(schakelaar('schermAan', 'Scherm aan houden', 'Tijdens de wedstrijd gaat je scherm niet uit'));

  kaart.appendChild(h('div', { class: 'strook' },
    h('div', { class: 'kop2' }, 'Weergave', h('small', {}, 'Licht leest het best in de zon')),
    h('select', { style: { width: 'auto', minWidth: '118px' },
      onchange: (e) => wijzig((s) => { s.instellingen.thema = e.target.value; }) },
      ...[['auto', 'Automatisch'], ['licht', 'Licht'], ['donker', 'Donker']].map(([v, l]) =>
        h('option', { value: v, selected: S.instellingen.thema === v }, l)))));

  const gedeeld = account.modus === 'team';
  kaart.appendChild(h('div', { class: 'tussenkop' }, 'Gegevens'));
  kaart.appendChild(h('div', { class: 'knoprij' },
    h('button', { class: 'knop klein', onclick: () => {
      downloadBestand(`wisselschema-backup-${vandaag()}.json`, JSON.stringify(exporteer(), null, 2));
      melding('Back-up gedownload');
    } }, 'Back-up downloaden'),
    h('button', { class: 'knop klein stil gevaar', onclick: () => bevestig(gedeeld ? 'Teamgegevens wissen?' : 'Alles wissen?',
      gedeeld
        ? `Spelers, wedstrijden en archief van ${S.team.naam} worden gewist, voor alle trainers van dit team. Dit kun je niet ongedaan maken.`
        : 'Team, wedstrijden en archief worden verwijderd. Dit kun je niet ongedaan maken.',
      () => {
        wijzig(() => { neemOver({ team: { naam: gedeeld ? S.team.naam : 'Mijn team', spelers: [] }, wedstrijden: [], archief: [] }); });
        melding(gedeeld ? 'Teamgegevens gewist' : 'Alles gewist');
      },
      { knop: gedeeld ? 'Wissen' : 'Alles wissen', gevaar: true }) }, gedeeld ? 'Teamgegevens wissen' : 'Alles wissen')));
  return kaart;
}

function samenwerkKaart() {
  const kaart = h('div', { class: 'kaart' });
  if (account.modus === 'team') {
    const team = account.teams.find((t) => t.id === account.teamId);
    const anderen = (team?.leden || []).filter((l) => l.id !== account.gebruiker?.id).map((l) => l.naam);
    let host = account.server;
    try { host = new URL(account.server).host; } catch (e) { /* laat het adres staan */ }
    kaart.appendChild(h('p', { class: 'uitleg', style: { marginTop: '0' } },
      `Ingelogd als ${account.gebruiker?.naam} op ${host}. `,
      team ? (anderen.length ? `${team.naam} deel je met ${anderen.join(', ')}.` : `Je bent de enige trainer van ${team.naam}.`) : ''));
    kaart.appendChild(h('div', { class: 'strook' },
      h('div', { class: 'kop2' }, 'Verbinding', h('small', {}, verbindingsStaat().tekst)),
      h('i', { class: `stip los ${verbindingsStaat().klasse}` })));
    return kaart;
  }
  kaart.appendChild(h('p', { class: 'uitleg', style: { marginTop: '0' } },
    'Samen met andere trainers aan hetzelfde team werken, ook tijdens de wedstrijd? Dat kan met een server, zoals de app voor Home Assistant. Vul het adres in; daarna log je in.'));
  const adresVeld = h('input', { type: 'text', value: S.instellingen.syncUrl || '', placeholder: 'https://wisselschema.jouwclub.nl',
    autocapitalize: 'none', spellcheck: 'false' });
  kaart.appendChild(adresVeld);
  kaart.appendChild(h('button', { class: 'knop klein', style: { marginTop: '8px' }, onclick: async () => {
    if (!(await verbindMet(adresVeld.value))) melding('Geen wisselschema-server gevonden op dat adres');
  } }, 'Verbinden'));
  return kaart;
}

function overKaart() {
  return h('div', { class: 'kaart' },
    h('h3', {}, 'Over deze app'),
    h('p', { class: 'uitleg', style: { marginBottom: '4px' } }, account.modus === 'team'
      ? 'Het wisselschema draait in je browser en werkt ook zonder bereik. Je team staat op de server van je club; wat je zonder verbinding doet, gaat mee zodra er weer bereik is.'
      : 'Het wisselschema draait volledig in je browser. Je gegevens blijven op je eigen apparaat staan; er wordt niets verstuurd tenzij je zelf met een server verbindt.'),
    h('p', { class: 'mini' }, 'Werkt zonder internet. Sla de pagina op of zet hem op je beginscherm.'));
}
