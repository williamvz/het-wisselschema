// Het speelveld als SVG. Staand formaat, eigen doel onderaan - zoals je er
// als coach zelf naar kijkt vanaf de zijlijn.

import { svgEl, initialen, voornaam } from './ui.js';
import { getFormation, slotsForCount } from '../lib/formations.js';

const B = 100; // breedte in tekeneenheden; de hoogte hangt af van het aantal spelers

/**
 * Een kleiner elftal past op een lager veld. Dat scheelt op een telefoon
 * precies genoeg om opstelling en bank in één blik te zien.
 */
const hoogte = (formatie) => (formatie.speelvorm > 8 ? 140 : 108);

/** De keeper gaat iets naar achteren en de rest iets naar voren: dan past zijn verdediger er los voor. */
const vy = (y, H) => H - ((y < 12 ? y * 0.5 : y + 3 * (1 - y / 100)) / 100) * H;

function belijning(H) {
  const l = (props) => svgEl('rect', { class: 'lijn', ...props });
  return [
    // Gras loopt door tot buiten de lijnen, zodat namen die net achter het doel
    // vallen (de keeper) op groen staan in plaats van op de kaartachtergrond.
    svgEl('rect', { class: 'gras-b', x: -8, y: -5, width: B + 16, height: H + 20 }),
    ...[0, 2, 4].map((i) => svgEl('rect', { class: 'gras-a', x: -8, y: (i * H) / 6, width: B + 16, height: H / 6 })),
    l({ x: 0.5, y: 0.5, width: B - 1, height: H - 1, rx: 1 }),
    svgEl('line', { class: 'lijn', x1: 0, y1: H / 2, x2: B, y2: H / 2 }),
    svgEl('circle', { class: 'lijn', cx: B / 2, cy: H / 2, r: 12 }),
    l({ x: 24, y: H - 18, width: 52, height: 18 }),
    l({ x: 24, y: 0, width: 52, height: 18 }),
    svgEl('rect', { class: 'doel', x: 42, y: H, width: 16, height: 2.4 }),
    svgEl('rect', { class: 'doel', x: 42, y: -2.4, width: 16, height: 2.4 }),
  ];
}

const ROLKLEUR = { K: 'var(--rol-K)', V: 'var(--rol-V)', M: 'var(--rol-M)', A: 'var(--rol-A)' };

/**
 * @param {object} blok        blok met `opstelling`
 * @param {Array}  spelers     alle spelers (voor naam en rugnummer)
 * @param {string} formationId
 * @param {object} opties      { markeer:Set<id>, opTik(spelerId, slotId), toonNamen, sleep: te slepen (zie slepen.js) }
 */
export function tekenVeld(blok, spelers, formationId, opties = {}) {
  const formatie = getFormation(formationId);
  const H = hoogte(formatie);
  const opstelling = blok?.opstelling || {};
  const bezet = Object.keys(opstelling);
  const slots = slotsForCount(formatie, bezet.length).filter((s) => opstelling[s.id]);
  const zoek = (id) => spelers.find((p) => p.id === id);
  const markeer = opties.markeer || new Set();

  const pionnen = slots.map((slot) => {
    const speler = zoek(opstelling[slot.id]);
    if (!speler) return null;
    const cx = slot.x, cy = vy(slot.y, H);
    const uitgelicht = markeer.has(speler.id);
    // De positie staat rechtsboven, tenzij daar een buurman staat: dan erboven.
    const krap = slots.some((s) => s.x > cx && s.x - cx < 27 && Math.abs(vy(s.y, H) - cy) < 14);
    const groep = svgEl('g', {
      style: opties.opTik ? 'cursor:pointer' : '',
      onclick: opties.opTik ? () => opties.opTik(speler.id, slot.id) : null,
      role: opties.opTik ? 'button' : null,
      'aria-label': `${speler.naam}, ${slot.label}`,
      'data-speler': opties.sleep ? speler.id : null,
    },
      // Onzichtbaar, maar wel raak: een vinger is groter dan een pion.
      svgEl('circle', { class: 'raak', cx, cy: cy + 3, r: 13 }),
      uitgelicht ? svgEl('circle', { cx, cy, r: 11, fill: 'none', stroke: '#fff', 'stroke-width': 1.6, opacity: .9 }) : null,
      svgEl('circle', { class: 'pion', cx, cy, r: 8.2, fill: ROLKLEUR[slot.role] || '#555' }),
      svgEl('text', { class: 'nr', x: cx, y: cy }, speler.nummer || initialen(speler.naam)),
      opties.toonNamen === false ? null : svgEl('text', { class: 'naam', x: cx, y: cy + 13.6 }, voornaam(speler.naam)),
      svgEl('text', krap ? { class: 'pos', x: cx, y: cy - 10.2, 'text-anchor': 'middle' }
        : { class: 'pos', x: cx + 9.4, y: cy - 5.4 }, slot.label));
    return groep;
  }).filter(Boolean);

  return svgEl('svg', {
    class: 'veld', viewBox: `-8 -5 ${B + 16} ${H + 20}`, role: 'img',
    'aria-label': `Opstelling ${formatie.naam}`,
  }, ...belijning(H), ...pionnen);
}

/** Klein veldje om een opstelling te kiezen: alleen stippen, geen namen. */
export function tekenMiniVeld(formationId, grootte = 62) {
  const f = getFormation(formationId);
  const H = 130;
  return svgEl('svg', { viewBox: `-4 -4 ${B + 8} ${H + 8}`, width: grootte, height: Math.round(grootte * 1.28),
    class: 'veld mini-veld', 'aria-hidden': 'true' },
    svgEl('rect', { class: 'gras-a', x: -4, y: -4, width: B + 8, height: H + 8 }),
    svgEl('line', { class: 'lijn', x1: 0, y1: H / 2, x2: B, y2: H / 2 }),
    ...f.slots.map((s) => svgEl('circle', { class: 'stipje', cx: s.x, cy: H - (s.y / 100) * H, r: 7.5, fill: ROLKLEUR[s.role] })));
}
