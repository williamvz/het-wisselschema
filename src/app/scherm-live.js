// Scherm: de wedstrijd zelf. Klok, huidige opstelling, en de twee knoppen
// waar het langs de lijn om draait: "wissel gedaan" en "speler eruit".

import { h, icoon, toonSheet, bevestig, melding, mmss, minutenTekst, tril, voornaam } from './ui.js';
import { S, wijzig, wedstrijdSpelers, spelerMetId, plan, klokStand, klokStart, klokPauze, klokZet, herplanNu, bevestigWissel, rondAf, kanTerug, draaiTerug, noteerGoal, schrapGoal, echteWissel, ruilLive, zonderWissels, gespeeldTot, speelduur } from './store.js';
import { getFormation } from '../lib/formations.js';
import { totaleSpeeltijd } from '../lib/schedule.js';
import { maakSleepbaar } from './slepen.js';
import { actiefBlokIndex, periodeVan, resterend } from './klok.js';
import { tekenVeld } from './veld.js';
import { meldMetHerstel } from './herstel.js';
import { blokLabel, afwijkingKaart, speeltijden, ruilTekst, correctieSheet } from './scherm-schema.js';
import { gastSheet } from './scherm-opzet.js';
import { stand, plusMin, verloop, goalMinuut } from '../lib/score.js';

let tikkers = [];

export function tikLive() { for (const f of tikkers) f(); }

export function schermLive(ganaar) {
  tikkers = [];
  const w = S.wedstrijd;
  if (!w || !w.blokken) {
    return h('div', { class: 'kaart' }, h('div', { class: 'leeg' },
      h('div', { class: 'leeg-ico' }, icoon('klok', 30)),
      h('h2', {}, !w ? 'Er is nog geen wedstrijd gepland' : 'Nog geen schema om te spelen'),
      h('p', {}, 'Zodra het schema klaar is, loopt hier de klok en zie je wie er wanneer wisselt.'),
      h('button', { class: 'knop primair', onclick: () => {
        wijzig((s) => { s.ui.lijst = !w; });
        ganaar('opzet');
      } }, w ? 'Wedstrijd klaarzetten' : 'Naar de wedstrijden')));
  }

  const p = plan();
  const totaal = totaleSpeeltijd(w);
  const idx = actiefBlokIndex(p.blokken);
  const blok = p.blokken[idx];
  const komendeWissel = p.wissels[idx] || null;
  // Het eerstvolgende moment waarop er echt iets verandert. Wisselmomenten
  // zonder wissel (niemand op de bank) slaan we over: daar hoef je niets.
  const volgendeIdx = p.wissels.findIndex((x, j) => j >= idx && echteWissel(x));
  const volgendeSec = volgendeIdx >= 0 ? p.blokken[volgendeIdx].totSec : null;
  // Wie er bij die wissel in en uit gaat, om alvast te kunnen roepen.
  const volgende = volgendeIdx >= 0 ? p.wissels[volgendeIdx] : null;
  const wie = !volgende ? [] : [
    ...volgende.erin.map((x) => ({ soort: 'erin', tekst: `↑ ${voornaam(x.naam)}` })),
    ...volgende.eruit.map((x) => ({ soort: 'uit', tekst: `↓ ${voornaam(x.naam)}` })),
  ];
  const plekken = !volgende ? '' : volgende.verplaatst.map((x) => `${voornaam(x.naam)} → ${x.naar}`).join(' · ');
  const wrap = h('div', {});

  // ------------------------------------------------- scorebord: stand en klok
  const { wij, zij } = stand(w.doelpunten);
  const klokEl = h('div', { class: 'klok', onclick: klokSheet }, '0:00');
  const kwartEl = h('div', { class: 'kwartlabel' }, '');
  const startKnop = h('button', { class: 'knop startknop' });
  const doelpunt = (wie) => () => {
    noteerGoal(wie);
    tril(60);
    const s = stand(S.wedstrijd.doelpunten);
    meldMetHerstel(`${wie === 'wij' ? 'Goal!' : 'Tegengoal'} ${s.wij}–${s.zij}`);
  };
  const kant = (wie, naam, aantal, knop) => h('div', { class: `kant ${wie}` },
    h('small', {}, naam), h('b', {}, String(aantal)), knop);

  // De hele wedstrijd als balk: één vakje per periode, met een streepje bij elke wissel onderweg.
  const periodeSec = w.periodeMin * 60;
  const vakjes = Array.from({ length: w.periodes }, (_, i) => h('i', {}, h('b', {}),
    ...p.wissels.filter((x) => echteWissel(x) && x.opSec > i * periodeSec && x.opSec < (i + 1) * periodeSec)
      .map((x) => h('u', { style: { left: `${((x.opSec - i * periodeSec) / periodeSec) * 100}%` } }))));

  const lijst = verloop(w.doelpunten);
  const bord = h('section', { class: 'scorebord scorekaart', 'aria-label': 'Klok en stand' },
    h('div', { class: 'bord-kop' }, kwartEl,
      h('button', { class: 'bordknop', onclick: klokSheet }, icoon('klok', 15), 'Bijstellen')),
    h('div', { class: 'stand', role: 'group', 'aria-label': `Stand ${wij} tegen ${zij}` },
      kant('wij', 'Wij', wij, h('button', { class: 'knop scoreknop wij', onclick: doelpunt('wij') }, 'Goal')),
      h('div', { class: 'midden' }, klokEl, startKnop),
      kant('zij', w.tegenstander || 'Zij', zij, h('button', { class: 'knop scoreknop zij', onclick: doelpunt('zij') }, 'Tegengoal'))),
    h('div', { class: 'verloop', 'aria-hidden': 'true' }, ...vakjes),
    lijst.length ? h('div', { class: 'goals', 'data-scroll': 'goals' }, ...lijst.map((d) =>
      h('button', { class: `goalchip ${d.wie}`, onclick: () => goalSheet(d) },
        `${goalMinuut(d.sec)}' · ${d.wij}-${d.zij}`))) : null);
  wrap.appendChild(bord);
  volgScorebord(bord);

  // ------------------------------------------------- de volgende wissel, of het alarm
  // Zonder wissels (niet meer spelers dan plekken) valt er niets af te tellen.
  const geenWissels = zonderWissels(w);
  const restEl = h('div', { class: 'tot-wissel' });
  const alarmVak = h('div', {});
  wrap.appendChild(restEl);
  wrap.appendChild(alarmVak);

  // ------------------------------------------------------ huidige opstelling
  const veldKaart = h('div', { class: 'kaart veldkaart' });
  veldKaart.appendChild(h('div', { class: 'kaart-kop' },
    h('h2', {}, 'Nu op het veld'),
    h('span', { class: 'mini' }, `${blokLabel(blok, w)} · tot ${Math.round(blok.totSec / 60)} min`)));
  veldKaart.appendChild(tekenVeld(blok, wedstrijdSpelers(), w.formationId, { sleep: true, opTik: (id) => spelerSheet(id) }));

  const opVeld = new Set(Object.values(blok.opstelling));
  // `tot` is null na een rondje door JSON (Infinity bestaat daar niet): dan speelt hij gewoon mee.
  const isEruit = (id) => ((((w.beschikbaar || {})[id] || {}).tot) ?? Infinity) < totaal;
  const bank = w.selectie.map((id) => spelerMetId(id))
    .filter((q) => q && !opVeld.has(q.id));
  if (bank.length) {
    veldKaart.appendChild(h('div', { class: 'bankrij' }, h('span', { class: 'tussenkop' }, 'Bank'), ...bank.map((q) => {
      const uit = isEruit(q.id);
      return h('button', { class: `chip${uit ? ' eruit' : ''}`, 'data-speler': uit ? null : q.id, onclick: () => spelerSheet(q.id) },
        q.naam, uit ? h('span', { class: 'mini' }, 'eruit') : null);
    })));
  }
  veldKaart.appendChild(h('p', { class: 'mini tip' }, 'Tik op een speler om te wisselen. Of houd vast en sleep hem naar een ander.'));
  maakSleepbaar(veldKaart, {
    // Wie eruit is, komt niet terug via slepen; twee bankzitters ruilen doet niets.
    mag: (a, b) => !isEruit(a) && !isEruit(b) && (opVeld.has(a) || opVeld.has(b)),
    opRuil: ruilNuEnMeld,
    label: (id) => voornaam(spelerMetId(id)?.naam),
  });
  wrap.appendChild(veldKaart);

  function ruilNuEnMeld(a, b) {
    const naam = (id) => voornaam(spelerMetId(id)?.naam);
    const [erin, eruit] = opVeld.has(a) ? [b, a] : [a, b];
    const voor = speeltijden();
    ruilLive(a, b);
    tril(60);
    const verschil = ruilTekst(voor, speeltijden(), [a, b]);
    meldMetHerstel(opVeld.has(a) && opVeld.has(b) ? `${naam(a)} en ${naam(b)} ruilen van plek` : `${naam(erin)} erin, ${naam(eruit)} eruit · ${verschil}`);
  }

  /** Alles wat je nu met één speler kunt: wisselen, eruit halen, of weer mee laten doen. */
  function spelerSheet(id) {
    const q = spelerMetId(id);
    if (!q) return;
    const formatie = getFormation(w.formationId);
    const plek = (x) => {
      const sid = Object.keys(blok.opstelling).find((k) => blok.opstelling[k] === x);
      return sid ? formatie.slots.find((y) => y.id === sid) : null;
    };
    const mijn = plek(id);
    const t = klokStand();
    toonSheet(q.naam, (c, sluit) => {
      c.appendChild(h('p', { class: 'uitleg' },
        `${mijn ? `Staat nu op ${mijn.label}` : isEruit(id) ? 'Doet niet meer mee' : 'Zit nu op de bank'} · ${minutenTekst(gespeeldTot(p, id, t))} gespeeld`));
      if (isEruit(id)) {
        c.appendChild(h('button', { class: 'knop primair breed groot', onclick: () => {
          sluit();
          herplanNu(t, [{ type: 'terug', spelerId: id }]);
          meldMetHerstel(`${q.naam} doet weer mee`);
        } }, 'Doet weer mee'));
        return;
      }
      const rij = (x) => {
        const s = plek(x.id);
        return h('button', { class: 'spelerrij', onclick: () => { sluit(); ruilNuEnMeld(id, x.id); } },
          h('div', { class: `bal ${s ? s.role : ''}` }, s ? s.label : 'bank'),
          h('div', { class: 'naam' }, x.naam, h('small', {}, `${minutenTekst(gespeeldTot(p, x.id, t))} gespeeld`)),
          icoon('ruil', 18));
      };
      const anderen = w.selectie.map((x) => spelerMetId(x)).filter((x) => x && x.id !== id && !isEruit(x.id));
      const opBank = anderen.filter((x) => !opVeld.has(x.id));
      const inVeld = anderen.filter((x) => opVeld.has(x.id));
      if (mijn && opBank.length) c.append(h('div', { class: 'tussenkop' }, 'Eruit, en erin komt'), ...opBank.map(rij));
      c.append(h('div', { class: 'tussenkop' }, mijn ? 'Van plek ruilen met' : 'Erin, in plaats van'), ...inVeld.map(rij));
      if (mijn) {
        c.appendChild(h('button', { class: 'knop gevaar breed', style: { marginTop: '16px' },
          onclick: () => { sluit(); doeUitval(q, t); } }, icoon('medisch', 18), 'Kan niet verder'));
      }
    });
  }

  // ------------------------------------------------------------- knoppen
  wrap.appendChild(h('div', { class: 'knoprij' },
    h('button', { class: 'knop gevaar groot', style: { flex: '1 1 100%' }, onclick: () => uitvalSheet(p, idx) },
      icoon('medisch', 20), 'Speler kan niet verder'),
    h('button', { class: 'knop', onclick: () => erbijSheet(p) }, icoon('erbij', 18), 'Speler erbij'),
    h('button', { class: 'knop', onclick: () => ganaar('schema') }, icoon('schema', 18), 'Heel schema'),
    kanTerug() ? h('button', { class: 'knop', onclick: () => {
      melding(draaiTerug() ? 'Laatste stap teruggedraaid' : 'Er is niets meer terug te draaien');
    } }, icoon('terug', 17), 'Ongedaan') : null));

  // ------------------------------------------------------------- speeltijd
  const tijdKaart = h('div', { class: 'kaart', style: { marginTop: '12px' } });
  tijdKaart.appendChild(h('div', { class: 'kaart-kop' }, h('h3', {}, 'Speeltijd vandaag'), h('span', { class: 'mini' }, 'gespeeld / gepland')));
  const maxSec = Math.max(1, ...p.statistieken.map((s) => s.speelSec));
  const pm = (w.doelpunten || []).length ? plusMin(w.doelpunten) : null;
  const tijdRijen = p.statistieken.map((st) => {
    const vol = h('i', { class: 'vol' });
    const tekst = h('span', { class: 'saldo' });
    tijdKaart.appendChild(h('div', { class: `tijdrij${opVeld.has(st.spelerId) ? ' speelt' : ''}` },
      h('span', { class: 'wie' }, voornaam(st.naam)),
      h('div', { class: 'staaf' }, h('i', { style: { width: `${(st.speelSec / maxSec) * 100}%` } }), vol),
      tekst,
      pm ? plusMinLabel(pm[st.spelerId]) : null));
    return { st, vol, tekst };
  });
  let tijdStap = -1;
  function verversSpeeltijd(t) {
    const stap = Math.floor(t / 10);
    if (stap === tijdStap) return; // elke tien seconden is vaak genoeg
    tijdStap = stap;
    for (const { st, vol, tekst } of tijdRijen) {
      const sec = Math.min(st.speelSec, gespeeldTot(p, st.spelerId, t));
      vol.style.width = `${(sec / maxSec) * 100}%`;
      tekst.replaceChildren(h('b', {}, String(Math.round(sec / 60))), ` / ${Math.round(st.speelSec / 60)}`);
    }
  }
  if (pm) tijdKaart.appendChild(h('p', { class: 'mini', style: { margin: '8px 0 0' } },
    'Rechts: doelpunten voor en tegen terwijl de speler in het veld stond.'));
  tijdKaart.appendChild(h('button', { class: 'knop klein', style: { marginTop: '8px' }, onclick: correctieSheet }, 'Minuten corrigeren'));
  wrap.appendChild(tijdKaart);
  const afwijking = afwijkingKaart();
  if (afwijking) wrap.appendChild(afwijking);

  const afrondenOnderaan = h('button', { class: 'knop breed', style: { marginTop: '10px' }, onclick: afronden },
    'Wedstrijd afronden');
  wrap.appendChild(afrondenOnderaan);

  function afronden() {
    const duur = speelduur(w);
    bevestig('Wedstrijd afronden?',
      (duur < totaal ? `De klok staat op ${minutenTekst(duur)} van de ${minutenTekst(totaal)}. Alleen die tijd telt mee. Klopt dat niet, stel de klok dan eerst bij. ` : '')
      + 'De gespeelde minuten worden bijgeschreven in het seizoenssaldo en de wedstrijd gaat naar het archief.',
      () => { rondAf(); ganaar('archief'); meldMetHerstel('Wedstrijd opgeslagen'); }, { knop: 'Afronden' });
  }

  // ------------------------------------------------------------- de klok
  // Loopt vier keer per seconde. Alleen aanraken wat veranderd is: anders
  // verdwijnt een knop onder je vinger, en kost het batterij.
  let vorigBeeld = '';
  function ververs() {
    const t = klokStand();
    const loopt = w.klok.loopt;
    const periode = periodeVan(w, t);
    const afgelopen = !loopt && t >= totaal;
    const over = resterend(w, t);
    const periodeEind = Math.min(totaal, (periode + 1) * periodeSec);
    const rest = volgendeSec === null ? null : Math.ceil(volgendeSec - t);
    const wisselNu = t >= blok.totSec && echteWissel(komendeWissel);

    vakjes.forEach((v, i) => {
      v.firstChild.style.width = `${Math.max(0, Math.min(1, (t - i * periodeSec) / periodeSec)) * 100}%`;
    });
    verversSpeeltijd(t);

    const beeld = [over, loopt, w.klok.pauzeReden, rest, wisselNu, afgelopen, t === 0].join();
    if (beeld === vorigBeeld) return;
    vorigBeeld = beeld;

    klokEl.textContent = mmss(over);
    klokEl.setAttribute('aria-label', `Nog ${mmss(over)} in periode ${periode + 1}`);
    klokEl.classList.toggle('pauze', !loopt);
    kwartEl.textContent = w.klok.pauzeReden === 'rust'
      ? `rust na periode ${periode + (t >= (periode + 1) * periodeSec ? 1 : 0)}`
      : w.klok.pauzeReden === 'einde' ? 'einde wedstrijd'
      : `periode ${periode + 1} van ${w.periodes}${loopt || t === 0 ? '' : ' · gepauzeerd'}`;

    startKnop.hidden = afgelopen;
    startKnop.classList.toggle('loopt', loopt);
    const stand = loopt ? 'Pauze' : t === 0 ? 'Aftrap' : 'Verder';
    if (startKnop.textContent !== stand) startKnop.replaceChildren(icoon(loopt ? 'pauze' : 'start', 18), stand);
    startKnop.onclick = () => (loopt ? klokPauze('hand') : klokStart());
    // Is de tijd om, dan staat de knop om af te ronden al bovenaan.
    afrondenOnderaan.hidden = afgelopen;

    toonVolgende(rest, wisselNu || afgelopen, periodeEind);
    toonAlarm(wisselNu, afgelopen);
  }

  // Over hoeveel tijd de volgende wissel is, en wie erin en eruit gaat.
  // Valt de wissel op de rust, dan zegt de klok erboven het al.
  function toonVolgende(rest, verberg, periodeEind) {
    restEl.hidden = geenWissels || verberg;
    if (restEl.hidden) return;
    if (rest === null) {
      restEl.className = 'tot-wissel';
      restEl.replaceChildren('Er zijn geen wissels meer in deze wedstrijd.');
      return;
    }
    const bijRust = volgendeSec === periodeEind;
    restEl.className = `tot-wissel groot${rest <= 120 && !bijRust ? ' bijna' : ''}`;
    restEl.replaceChildren(
      h('div', {},
        h('div', { class: 'label' }, bijRust ? (volgendeSec >= totaal ? 'Wissel aan het eind' : 'Wissel bij de rust') : 'Volgende wissel over'),
        bijRust ? '' : h('div', { class: 'tijd' }, mmss(rest))),
      h('div', { class: 'wie' }, ...wie.map((x) => h('span', { class: x.soort }, x.tekst)),
        plekken ? h('span', { class: 'plekken' }, plekken) : ''));
  }

  function toonAlarm(actief, afgelopen) {
    const stand = `${actief}:${afgelopen}`;
    if (alarmVak.dataset.stand === stand) return;
    alarmVak.dataset.stand = stand;
    alarmVak.replaceChildren();
    if (actief) {
      alarmVak.appendChild(h('div', { class: 'kaart alarmkaart' },
        h('h2', {}, 'Nu wisselen'),
        ...komendeWissel.eruit.map((x) => beweging('uit', '↓', x.naam, `eruit (${x.van})`)),
        ...komendeWissel.erin.map((x) => beweging('erin', '↑', x.naam, `erin als ${x.naar}`)),
        ...komendeWissel.verplaatst.map((x) => beweging('schuif', '↔', x.naam, `${x.van} → ${x.naar}`)),
        h('button', { class: 'knop primair breed groot', onclick: () => {
          bevestigWissel(idx, klokStand());
          tril(60);
          meldMetHerstel('Wissel genoteerd');
        } }, icoon('vink', 20), 'Wissel uitgevoerd')));
    }
    if (afgelopen) {
      alarmVak.appendChild(h('div', { class: 'kaart eindkaart' },
        h('h2', {}, 'Einde wedstrijd'),
        h('p', { class: 'uitleg' }, 'Rond de wedstrijd af om de speeltijd bij te schrijven.'),
        h('button', { class: 'knop primair breed groot', onclick: afronden }, 'Wedstrijd afronden')));
    }
  }

  function klokSheet() {
    toonSheet('Klok bijstellen', (c, sluit) => {
      c.appendChild(h('p', { class: 'uitleg' }, 'De scheidsrechter houdt de echte tijd bij. Loopt jouw klok uit de pas, zet hem dan gelijk. De klok telt af: +1 min is een minuut meer op de klok.'));
      // Wat erbij komt op de klok die aftelt, gaat af van de gespeelde tijd.
      c.appendChild(h('div', { class: 'rij2' },
        ...[[-60, '−1 min'], [-10, '−10 sec'], [10, '+10 sec'], [60, '+1 min']].map(([d, l]) =>
          h('button', { class: 'knop', onclick: () => { klokZet(Math.min(totaal, klokStand() - d)); sluit(); } }, l))));
      c.appendChild(h('div', { class: 'tussenkop' }, 'Naar het begin van'));
      c.appendChild(h('div', { class: 'knoprij' },
        ...Array.from({ length: w.periodes }, (_, i) => h('button', { class: 'knop klein',
          onclick: () => { klokZet(i * w.periodeMin * 60); sluit(); } }, `periode ${i + 1}`))));
    });
  }

  tikkers.push(ververs);
  ververs();
  return wrap;
}

const beweging = (soort, pijl, naam, wat) => h('div', { class: `beweging ${soort}` },
  h('span', { class: 'pijl' }, pijl), h('b', {}, naam), h('span', {}, wat));

// Is het scorebord uit beeld gescrold, dan neemt het klokje in de kopbalk het over.
let kijker = null;
function volgScorebord(bord) {
  kijker?.disconnect();
  if (typeof IntersectionObserver !== 'function') return;
  kijker = new IntersectionObserver(([e]) => {
    document.documentElement.classList.toggle('bord-uit-beeld', !e.isIntersecting && bord.isConnected);
  }, { rootMargin: '-70px 0px 0px 0px' });
  kijker.observe(bord);
}

// ---------------------------------------------------------------- score
function goalSheet(d) {
  const naam = (id) => voornaam((spelerMetId(id) || {}).naam);
  toonSheet(`${d.wie === 'wij' ? 'Goal' : 'Tegengoal'} · ${mmss(d.sec)}`, (c, sluit) => {
    c.appendChild(h('div', { class: 'tussenkop', style: { marginTop: 0 } }, 'Op het veld'));
    c.appendChild(h('p', {}, d.opVeld.map(naam).join(', ') || 'onbekend'));
    c.appendChild(h('div', { class: 'knoprij', style: { marginTop: '12px' } },
      h('button', { class: 'knop gevaar', onclick: () => { schrapGoal(d.id); sluit(); meldMetHerstel('Doelpunt weggehaald'); } }, 'Weghalen'),
      h('button', { class: 'knop primair', style: { flex: '2' }, onclick: sluit }, 'Klopt')));
  });
}

export function plusMinLabel(r) {
  const saldo = r ? r.saldo : 0;
  return h('span', { class: `saldo ${saldo > 0 ? 'plus' : saldo < 0 ? 'min' : ''}`, style: { width: '30px', textAlign: 'right' },
    title: r ? `${r.voor} voor, ${r.tegen} tegen` : 'geen doelpunten' }, saldo > 0 ? `+${saldo}` : String(saldo));
}

// --------------------------------------------------------------- uitval
function uitvalSheet(p, idx) {
  const w = S.wedstrijd;
  const t = klokStand();
  const totaal = totaleSpeeltijd(w);
  const inzetbaar = w.selectie
    .map((id) => spelerMetId(id))
    .filter(Boolean)
    .filter((q) => (((w.beschikbaar || {})[q.id] || {}).tot ?? totaal) >= totaal);

  toonSheet('Wie kan niet verder?', (c, sluit) => {
    c.appendChild(h('p', { class: 'uitleg' },
      `Het schema wordt vanaf ${mmss(t)} opnieuw berekend. Alles wat al gespeeld is blijft staan.`));
    const lijst = h('div', {});
    const blok = p.blokken[idx];
    for (const q of inzetbaar) {
      const slotId = Object.keys(blok.opstelling).find((sid) => blok.opstelling[sid] === q.id);
      const slot = slotId ? getFormation(w.formationId).slots.find((s) => s.id === slotId) : null;
      lijst.appendChild(h('button', {
        class: 'spelerrij',
        onclick: () => { sluit(); doeUitval(q, t); } },
        h('div', { class: `bal ${slot ? slot.role : ''}` }, slot ? slot.label : 'bank'),
        h('div', { class: 'naam' }, q.naam,
          h('small', {}, `${minutenTekst(gespeeldTot(p, q.id, t))} gespeeld`))));
    }
    c.appendChild(lijst);
  });
}

function doeUitval(speler, t) {
  const voor = plan();
  const voorVeld = new Set(Object.values(voor.blokken[actiefBlokIndex(voor.blokken)].opstelling));

  herplanNu(t, [{ type: 'uit', spelerId: speler.id }]);

  const na = plan();
  const naIdx = actiefBlokIndex(na.blokken);
  const naBlok = na.blokken[naIdx];
  const formatie = getFormation(S.wedstrijd.formationId);
  const erin = Object.values(naBlok.opstelling).filter((id) => !voorVeld.has(id));
  const verschoven = Object.entries(naBlok.opstelling)
    .filter(([sid, id]) => voorVeld.has(id) && voor.blokken[actiefBlokIndex(voor.blokken)].opstelling[sid] !== id)
    .map(([sid, id]) => ({ id, slot: formatie.slots.find((s) => s.id === sid) }));

  const naam = (id) => (spelerMetId(id) || {}).naam;
  toonSheet(`${speler.naam} gaat eruit`, (c, sluit) => {
    c.appendChild(h('div', { class: 'wissel' },
      h('div', { class: 'wanneer' }, `Doe dit nu · ${mmss(t)}`),
      h('div', { class: 'beweging uit' }, h('span', { class: 'pijl' }, '↓'), h('b', {}, speler.naam), h('span', {}, 'eraf')),
      ...erin.map((id) => {
        const sid = Object.keys(naBlok.opstelling).find((s) => naBlok.opstelling[s] === id);
        const slot = formatie.slots.find((s) => s.id === sid);
        return h('div', { class: 'beweging erin' }, h('span', { class: 'pijl' }, '↑'), h('b', {}, naam(id)),
          h('span', {}, `erin als ${slot ? slot.label : '?'}`));
      }),
      ...verschoven.map((x) => h('div', { class: 'beweging schuif' }, h('span', { class: 'pijl' }, '↔'),
        h('b', {}, naam(x.id)), h('span', {}, `nu ${x.slot ? x.slot.label : '?'}`))),
      !erin.length && !verschoven.length
        ? h('p', { class: 'uitleg', style: { marginTop: '8px', marginBottom: 0 } }, 'Er is niemand meer op de bank - jullie spelen verder met één man minder.')
        : null));
    c.appendChild(h('div', { class: 'tussenkop' }, 'Rest van de wedstrijd'));
    c.appendChild(h('p', { class: 'uitleg' }, 'Het hele schema is opnieuw verdeeld over de spelers die er nog zijn.'));
    c.appendChild(h('div', { class: 'knoprij' },
      h('button', { class: 'knop', onclick: () => { draaiTerug(); sluit(); melding('Teruggedraaid'); } }, 'Toch niet'),
      h('button', { class: 'knop primair', style: { flex: '2' }, onclick: sluit }, 'Duidelijk')));
  });
}

function erbijSheet(p) {
  const w = S.wedstrijd;
  const t = klokStand();
  const totaal = totaleSpeeltijd(w);
  const uitgevallen = w.selectie.filter((id) => (((w.beschikbaar || {})[id] || {}).tot ?? totaal) < totaal);
  const nogNiet = S.team.spelers.filter((q) => !w.selectie.includes(q.id));

  toonSheet('Speler erbij', (c, sluit) => {
    c.appendChild(h('p', { class: 'uitleg' }, `Deze speler doet vanaf ${mmss(t)} mee en wordt in het resterende schema ingepast.`));
    const lijst = h('div', {});
    for (const id of uitgevallen) {
      const q = spelerMetId(id);
      if (!q) continue;
      lijst.appendChild(h('button', { class: 'spelerrij',
        onclick: () => { herplanNu(t, [{ type: 'terug', spelerId: id }]); sluit(); meldMetHerstel(`${q.naam} doet weer mee`); } },
        h('div', { class: 'bal' }, '↩'), h('div', { class: 'naam' }, q.naam, h('small', {}, 'was eruit gehaald'))));
    }
    for (const q of nogNiet) {
      lijst.appendChild(h('button', { class: 'spelerrij',
        onclick: () => { herplanNu(t, [{ type: 'erin', spelerId: q.id }]); sluit(); meldMetHerstel(`${q.naam} sluit aan`); } },
        h('div', { class: 'bal' }, '+'), h('div', { class: 'naam' }, q.naam, h('small', {}, 'stond niet in de selectie'))));
    }
    lijst.appendChild(h('button', { class: 'spelerrij',
      onclick: () => gastSheet((g) => {
        herplanNu(t, [{ type: 'erin', spelerId: g.id }], { gast: g });
        meldMetHerstel(`${g.naam} doet mee als gast`);
      }, { uitleg: `Iemand van een ander team valt in. Hij doet vanaf ${mmss(t)} mee, alleen in deze wedstrijd.` }) },
      h('div', { class: 'bal' }, '+'), h('div', { class: 'naam' }, 'Gastspeler', h('small', {}, 'iemand van een ander team, alleen vandaag'))));
    c.appendChild(lijst);
  });
}
