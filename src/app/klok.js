// De klok bewaken, los van het scherm waar je staat: ook wie halverwege het
// schema bekijkt, moet horen dat er gewisseld wordt.

import { piep, tril, flits, melding, mmss } from './ui.js';
import { S, plan, klokStand, klokAutoPauze, periodeGrens, bevestigWissel, echteWissel } from './store.js';
import { totaleSpeeltijd } from '../lib/schedule.js';

const gemeld = new Set();

/** Het blok dat nu gespeeld wordt: het eerste dat nog niet is afgetekend. */
export function actiefBlokIndex(blokken) {
  const i = blokken.findIndex((b) => !b.vast);
  return i < 0 ? blokken.length - 1 : i;
}

function sein() {
  if (S.instellingen.geluid) piep({ aantal: 3 });
  if (S.instellingen.trillen) tril([180, 90, 180, 90, 260]);
  flits();
}

/**
 * Bewaakt de wedstrijd, op welk tabblad je ook staat: stopt de klok aan het
 * eind van een periode, en geeft een signaal als er gewisseld moet worden.
 */
export function bewaakKlok(ganaar) {
  const w = S.wedstrijd;
  if (!w || !w.blokken) return;
  const totaal = totaleSpeeltijd(w);
  let seinen = false;

  // Automatisch stoppen aan het eind van een periode; de klok loopt in het
  // echt ook niet door tijdens het limonadekwartier.
  const grens = periodeGrens(w, klokStand(w));
  if (grens !== null) {
    klokAutoPauze(grens, grens >= totaal ? 'einde' : 'rust');
    seinen = true;
  }

  const p = plan();
  const idx = actiefBlokIndex(p.blokken);
  const blok = p.blokken[idx];
  const wissel = p.wissels[idx];
  if (wissel && !blok.vast && klokStand() >= blok.totSec) {
    if (!echteWissel(wissel)) {
      // Een wisselmoment waarop niets verandert: stil afvinken, geen alarm.
      bevestigWissel(idx, blok.totSec, { vanzelf: true });
    } else if (!gemeld.has(`${w.id}:${blok.id}`)) {
      gemeld.add(`${w.id}:${blok.id}`);
      seinen = true;
      if (S.ui.scherm !== 'live') melding('Tijd om te wisselen', { actie: { tekst: 'Bekijk', fn: () => ganaar('live') } });
    }
  }
  if (seinen) sein();
}

/** Voor het klokje in de kopbalk: de tijd die nog over is in deze periode, en of er gewisseld moet worden. */
export function klokKort() {
  const w = S.wedstrijd;
  if (!w || !w.blokken || w.status !== 'bezig') return null;
  const t = klokStand();
  const p = plan();
  const idx = actiefBlokIndex(p.blokken);
  return { tijd: mmss(resterend(w, t)), loopt: !!w.klok.loopt, wissel: t >= p.blokken[idx].totSec && echteWissel(p.wissels[idx]) };
}

export const periodeVan = (w, t) => Math.min(w.periodes - 1, Math.floor(t / (w.periodeMin * 60)));
// Naar boven afgerond, zodat de klok bij de aftrap op 15:00 staat en niet op 14:59.
export const resterend = (w, t) => (t >= totaleSpeeltijd(w) ? 0 : Math.ceil((periodeVan(w, t) + 1) * w.periodeMin * 60 - t));
