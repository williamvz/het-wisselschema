// Een vergissing is langs de lijn zo gemaakt. Elke stap die je kunt
// terugdraaien, krijgt daarom een knop in de melding zelf.

import { melding } from './ui.js';
import { herstelStap } from './store.js';

/** Een melding met een knop die deze ene stap meteen weer terugdraait. */
export function meldMetHerstel(tekst) {
  const herstel = herstelStap();
  melding(tekst, { actie: { tekst: 'Herstel',
    fn: () => melding(herstel() ? 'Teruggedraaid' : 'Dat kan niet meer: er is daarna iets anders veranderd') } });
}
