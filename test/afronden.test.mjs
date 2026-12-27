// Wat er na afloop in het archief en het seizoenssaldo komt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { S, wijzig, nu, nieuweSpeler, nieuweWedstrijd, genereer, plan, klokZet, gespeeldTot, zetCorrectie, bevestigWissel, rondAf, draaiTerug } from '../src/app/store.js';

/** Zeven spelers, zes in het veld, 4 x 15 minuten. */
function zetKlaar() {
  wijzig((s) => {
    s.team = { naam: 'JO9-1', spelers: ['Daan', 'Sem', 'Luuk', 'Noud', 'Tijn', 'Bram', 'Finn'].map((n) => nieuweSpeler(n)) };
    s.archief = [];
    s.wedstrijd = nieuweWedstrijd();
    s.wedstrijd.selectie = s.team.spelers.map((p) => p.id);
    s.wedstrijd.opties.seed = 1;
  });
  genereer();
}
const som = (rij) => rij.reduce((a, x) => a + x, 0);
const minuten = () => Object.fromEntries(S.archief[0].statistieken.map((st) => [st.spelerId, st.speelSec]));

test('eerder gestopt: alleen de gespeelde minuten tellen, zoals Live ze toonde', () => {
  zetKlaar();
  bevestigWissel(0, 900);
  klokZet(20 * 60);
  const live = Object.fromEntries(S.team.spelers.map((p) => [p.id, gespeeldTot(plan(), p.id, 20 * 60)]));
  rondAf();
  assert.deepEqual(minuten(), live);
  assert.equal(som(Object.values(minuten())), 6 * 20 * 60, 'zes man, twintig minuten');
  assert.equal(S.archief[0].duurSec, 20 * 60);
  assert.equal(S.archief[0].blokken.at(-1).totSec, 20 * 60);
  const gemiddeld = 6 * 20 * 60 / 7;
  for (const p of S.team.spelers) assert.equal(p.saldoSec, Math.round(live[p.id] - gemiddeld), p.naam);

  draaiTerug();
  assert.equal(S.wedstrijd.blokken.at(-1).totSec, 3600, 'herstel geeft het hele schema terug');
  assert.ok(S.team.spelers.every((p) => !p.saldoSec));
});

test('ook met een lopende klok en een eigen correctie', () => {
  zetKlaar();
  const wie = Object.values(S.wedstrijd.blokken[0].opstelling)[0];
  zetCorrectie(wie, -120);
  wijzig((s) => { s.wedstrijd.klok = { ...s.wedstrijd.klok, loopt: true, verstreken: 0, sindsMs: nu() - 600 * 1000 }; });
  rondAf();
  assert.equal(minuten()[wie], 480);
});

test('de hele wedstrijd uitgespeeld, of de klok nooit gestart: het hele schema telt', () => {
  for (const stand of [3600, 0]) {
    zetKlaar();
    klokZet(stand);
    rondAf();
    assert.equal(som(Object.values(minuten())), 6 * 3600);
    assert.equal(S.archief[0].duurSec, 3600);
  }
});
