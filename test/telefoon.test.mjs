// Wat er op een telefoon anders is dan op een computer: vegen, de terugknop,
// een app die in de achtergrond wordt weggegooid, en een klok die ook moet
// doorlopen als je even op een ander scherm kijkt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { EXE, startServer, richtIn } from './server-hulp.mjs';

const ADRES = pathToFileURL(resolve('index.html')).href;

async function open(t, { breed = 390, hoog = 844, adres = ADRES } = {}) {
  const browser = await chromium.launch({ executablePath: EXE });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: breed, height: hoog }, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  const fouten = [];
  p.on('pageerror', (e) => fouten.push(String(e)));
  await p.clock.install({ time: new Date('2026-10-03T10:00:00') });
  await p.goto(adres);
  return { p, ctx, fouten };
}
const tab = (p, naam) => p.locator('nav').getByRole('button', { name: naam }).tap();

/** Tot en met de aftrap. */
async function speel(p, { halverwege = false } = {}) {
  // Het schema is deels toeval, en soms verandert er halverwege niets (dan is
  // er terecht geen signaal). Met dit vaste toeval is er wel een wissel.
  await p.evaluate(() => { let n = 1; Math.random = () => (n = (n * 16807) % 2147483647) / 2147483647; });
  await p.getByRole('button', { name: 'Voorbeeldteam' }).tap();
  await tab(p, 'Wedstrijden');
  await p.getByRole('button', { name: 'Nieuwe wedstrijd' }).tap();
  await p.locator('.sheet').getByLabel('Tegenstander').fill('SV Voorbeeld');
  await p.locator('.sheet').getByRole('button', { name: 'Opslaan' }).tap();
  if (halverwege) await p.getByRole('button', { name: 'Twee: ook halverwege' }).tap();
  await p.getByRole('button', { name: 'Maak het wisselschema' }).tap();
  await p.getByRole('button', { name: 'Wedstrijd starten' }).tap();
  await p.getByRole('button', { name: 'Aftrap' }).tap();
}

test('de klok waarschuwt ook als je op een ander scherm bent', async (t) => {
  const { p, fouten } = await open(t);
  await speel(p, { halverwege: true });
  await tab(p, 'Schema');
  assert.match(await p.locator('#klokpil').textContent(), /^1[45]:\d\d$/, 'de klok staat in de kopbalk');

  await p.clock.runFor(7.5 * 60 * 1000 + 1000);
  assert.match(await p.locator('#toast').textContent(), /Tijd om te wisselen/);
  assert.equal(await p.locator('#klokpil').textContent(), 'Wissel!');
  await p.locator('#toast').getByRole('button', { name: 'Bekijk' }).tap();
  await p.getByRole('button', { name: 'Wissel uitgevoerd' }).tap();
  await p.getByText('Nu wisselen').waitFor({ state: 'detached' });

  // en aan het eind van de periode stopt hij vanzelf, waar je ook kijkt
  await tab(p, 'Team');
  await p.clock.runFor(8 * 60 * 1000);
  await tab(p, 'Live');
  await p.locator('.klok.pauze').waitFor();
  assert.match(await p.locator('.kwartlabel').textContent(), /rust/);
  assert.deepEqual(fouten, []);
});

test('klok, stand en hele opstelling: wat je doet kun je meteen herstellen', async (t) => {
  const { p, fouten } = await open(t);
  await speel(p);
  await p.getByRole('button', { name: 'Goal', exact: true }).tap();
  await p.locator('.stand[aria-label="Stand 1 tegen 0"]').waitFor();
  await p.locator('#toast').getByRole('button', { name: 'Herstel' }).tap();
  await p.locator('.stand[aria-label="Stand 0 tegen 0"]').waitFor();

  // Wisselen zonder slepen: tik op de bank, kies wie eruit gaat.
  const bank = p.locator('.veldkaart .chip').first();
  const naam = (await bank.textContent()).trim();
  await bank.tap();
  await p.locator('.sheet .spelerrij').first().tap();
  await p.waitForFunction((n) => document.querySelector('.veldkaart svg.veld').textContent.includes(n), naam);
  assert.match(await p.locator('#toast').textContent(), new RegExp(`${naam} erin`));
  assert.deepEqual(fouten, []);
});

test('de terugknop sluit een sheet en niet de app', async (t) => {
  const { p, fouten } = await open(t);
  await p.getByRole('button', { name: 'Voorbeeldteam' }).tap();
  for (let i = 0; i < 2; i++) {
    await p.locator('.spelerrij').first().tap();
    await p.locator('.sheet').waitFor();
    await p.evaluate(() => history.back());
    await p.locator('.sheet').waitFor({ state: 'detached' });
  }
  assert.equal(await p.locator('.spelerrij').count(), 7, 'de app staat er nog');

  // Gesloten met de knop en meteen een nieuwe sheet erachteraan: die blijft staan.
  await p.locator('.spelerrij').first().tap();
  await p.locator('.sheet').getByRole('button', { name: 'Verwijderen' }).tap();
  await p.clock.runFor(300);
  await p.getByText('Speler verwijderen?').waitFor();
  await p.locator('.sheet').getByRole('button', { name: 'Annuleren' }).tap();
  await p.clock.runFor(300);
  await p.waitForFunction(() => !history.state?.sheet);
  assert.deepEqual(fouten, []);
});

test('na wegvallen uit het geheugen sta je weer bij de lopende wedstrijd', async (t) => {
  const { p } = await open(t);
  await speel(p);
  await p.clock.runFor(60 * 1000);
  p.on('dialog', (d) => d.accept());
  await p.reload();
  await p.locator('.klok').waitFor();
  assert.match(await p.locator('.klok').textContent(), /^1[34]:\d\d$/, 'de klok liep door');
});

test('niets steekt buiten het scherm, ook niet op een kleine telefoon', async (t) => {
  const { p, fouten } = await open(t, { breed: 320, hoog: 568 });
  await speel(p, { halverwege: true });
  for (const naam of ['Live', 'Schema', 'Wedstrijden', 'Team', 'Archief']) {
    await tab(p, naam);
    await p.clock.runFor(300);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(over <= 0, `${naam}: ${over}px te breed`);
    const klein = await p.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.offsetParent)
      .map((b) => [b.textContent.trim(), b.getBoundingClientRect().height]).filter(([, h]) => h < 36));
    assert.deepEqual(klein, [], `${naam}: knoppen die te klein zijn voor een vinger`);
  }
  assert.deepEqual(fouten, []);
});

test('van de server start de app ook zonder bereik', async (t) => {
  const server = await startServer({ poort: 8191, map: '.tmptest-offline' });
  t.after(() => server.stop());
  await richtIn(server.basis);
  const browser = await chromium.launch({ executablePath: EXE });
  t.after(() => browser.close());
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  await p.goto(`${server.basis}/`);
  await p.getByRole('button', { name: 'Inloggen' }).waitFor();
  await p.evaluate(async () => { await navigator.serviceWorker.ready; });
  await p.waitForFunction(() => caches.match('./').then(Boolean));
  const manifest = await (await fetch(`${server.basis}/manifest.json`)).json();
  for (const i of manifest.icons) assert.equal((await fetch(`${server.basis}/${i.src}`)).status, 200, i.src);

  await server.stop();
  await p.reload();
  await p.waitForSelector('#app > *');
  assert.match(await p.title(), /Wisselschema/);
});
