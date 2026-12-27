// Twee trainers, twee telefoons, één wedstrijd. William heeft de klok en de
// wissels, Dennis houdt de score bij - en soms tikken ze tegelijk, of heeft
// een van de twee even geen bereik.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { startServer, api, richtIn, EXE } from './server-hulp.mjs';

const POORT = 8139;
const MAP = '.tmptest-samen';

async function telefoon(browser, basis, gebruikersnaam, wachtwoord, fouten) {
  const ctx = await browser.newContext({ viewport: { width: 414, height: 900 } });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => fouten.push(`${gebruikersnaam}: ${e}`));
  // De browser meldt zelf elk mislukt verzoek. Zonder bereik of tijdens een
  // herstart van de server is dat de bedoeling, en een 409 is het gewone
  // "iemand was je net voor" waarna de app samenvoegt en opnieuw verstuurt.
  p.on('console', (m) => {
    if (m.type() === 'error' && !/ERR_INTERNET_DISCONNECTED|ERR_CONNECTION_REFUSED|status of 409/.test(m.text())) {
      fouten.push(`${gebruikersnaam}: ${m.text()}`);
    }
  });
  await p.goto(`${basis}/`);
  await p.getByLabel('Gebruikersnaam').fill(gebruikersnaam);
  await p.getByLabel('Wachtwoord').fill(wachtwoord);
  await p.getByRole('button', { name: 'Inloggen' }).click();
  await p.waitForSelector('.kop .teamknop');
  return { p, ctx };
}

const stand = (p) => p.locator('.stand').getAttribute('aria-label');
async function wachtOpStand(p, verwacht, ms = 6000) {
  await p.waitForFunction((v) => document.querySelector('.stand')?.getAttribute('aria-label') === v, verwacht, { timeout: ms });
}
const naarLive = (p) => p.locator('nav').getByRole('button', { name: 'Live' }).click();

test('twee trainers houden samen een wedstrijd bij, ook als er even geen bereik is', async (t) => {
  const s = await startServer({ poort: POORT, map: MAP });
  const browser = await chromium.launch({ executablePath: EXE });
  t.after(async () => { await browser.close(); await s.stop(); });
  const fouten = [];

  // De beheerder zet de club klaar (hier via de API; de schermen zelf zijn in sync.test).
  const w = await richtIn(s.basis);
  const { team } = await api(s.basis, '/api/teams', { methode: 'POST', token: w.token, data: { naam: 'JO9-1', leden: [w.gebruiker.id] } });
  await api(s.basis, '/api/gebruikers', { methode: 'POST', token: w.token,
    data: { naam: 'Dennis', gebruikersnaam: 'dennis', wachtwoord: 'bal-doel-1234', teams: [team.id] } });

  const william = await telefoon(browser, s.basis, 'william', 'geheim-123', fouten);
  const dennis = await telefoon(browser, s.basis, 'dennis', 'bal-doel-1234', fouten);
  const W = william.p, D = dennis.p;

  // --- William zet het team neer; Dennis ziet het binnen een paar tellen
  await W.getByRole('button', { name: 'Voorbeeldteam' }).click();
  await D.waitForFunction(() => document.querySelectorAll('.spelerrij').length === 7, null, { timeout: 6000 });

  // --- en ziet dat Dennis meekijkt
  await W.waitForSelector('.kop .aanwezig', { timeout: 35000 });
  assert.match(await W.locator('.kop .aanwezig').getAttribute('aria-label'), /Dennis/);

  // --- William maakt het schema en start de wedstrijd
  await W.locator('nav').getByRole('button', { name: 'Wedstrijd' }).click();
  await W.getByRole('button', { name: 'Nieuwe wedstrijd' }).click();
  await W.locator('.sheet').getByRole('button', { name: 'Opslaan' }).click();
  await W.getByRole('button', { name: 'Maak het wisselschema' }).click();
  await W.waitForSelector('table.schema');
  await W.getByRole('button', { name: 'Wedstrijd starten' }).click();
  await W.getByRole('button', { name: 'Aftrap' }).click();

  // --- Dennis ziet dezelfde klok lopen
  await naarLive(D);
  await D.waitForFunction(() => {
    const k = document.querySelector('.klok');
    return k && k.textContent !== '15:00' && !k.classList.contains('pauze');
  }, null, { timeout: 6000 });
  const seconden = async (p) => {
    const [m, s2] = (await p.locator('.klok').textContent()).split(':').map(Number);
    return m * 60 + s2;
  };
  const [kw, kd] = await Promise.all([seconden(W), seconden(D)]);
  assert.ok(Math.abs(kw - kd) <= 1, `de klokken lopen gelijk (${kw} en ${kd})`);

  // --- Dennis scoort; William ziet het
  await D.getByRole('button', { name: 'Goal', exact: true }).click();
  await wachtOpStand(W, 'Stand 1 tegen 0');

  // --- tegelijk tikken: niets gaat verloren
  await Promise.all([
    W.getByRole('button', { name: 'Tegengoal' }).click(),
    D.getByRole('button', { name: 'Goal', exact: true }).click(),
  ]);
  await wachtOpStand(W, 'Stand 2 tegen 1');
  await wachtOpStand(D, 'Stand 2 tegen 1');

  // --- Dennis heeft even geen bereik
  await dennis.ctx.setOffline(true);
  await D.getByRole('button', { name: 'Goal', exact: true }).click();
  await wachtOpStand(D, 'Stand 3 tegen 1');
  await D.waitForSelector('.accountknop .stip.uit', { timeout: 8000 });
  // intussen haalt William een speler eruit
  await W.getByRole('button', { name: /Speler kan niet verder/ }).click();
  await W.locator('.overlay .spelerrij').first().click();
  await W.waitForSelector('.overlay .wissel');
  await W.getByRole('button', { name: 'Duidelijk' }).click();
  assert.equal(await stand(W), 'Stand 2 tegen 1', 'William heeft de goal van Dennis nog niet');

  // --- weer bereik: beide wijzigingen staan op beide telefoons
  await dennis.ctx.setOffline(false);
  await wachtOpStand(W, 'Stand 3 tegen 1', 10000);
  await D.waitForFunction(() => document.body.textContent.includes('uit de wedstrijd gehaald')
    || [...document.querySelectorAll('.chip')].some((c) => c.textContent.includes('eruit')), null, { timeout: 10000 });
  await W.waitForSelector('.accountknop .stip.ok', { timeout: 8000 });
  await D.waitForSelector('.accountknop .stip.ok', { timeout: 8000 });
  const opVeld = async (p) => (await p.locator('svg.veld .naam').allTextContents()).sort().join();
  assert.equal(await opVeld(D), await opVeld(W), 'dezelfde opstelling op beide telefoons');

  // --- de klok stilzetten ziet de ander ook
  await W.getByRole('button', { name: 'Pauze' }).click();
  await D.waitForSelector('.klok.pauze', { timeout: 6000 });

  assert.deepEqual(fouten, [], 'geen fouten in de console');
});

test('ongedaan maken draait alleen je eigen stap terug', async (t) => {
  const s = await startServer({ poort: POORT, map: MAP });
  const browser = await chromium.launch({ executablePath: EXE });
  t.after(async () => { await browser.close(); await s.stop(); });
  const fouten = [];

  const w = await richtIn(s.basis);
  const { team } = await api(s.basis, '/api/teams', { methode: 'POST', token: w.token, data: { naam: 'JO9-1', leden: [w.gebruiker.id] } });
  await api(s.basis, '/api/gebruikers', { methode: 'POST', token: w.token,
    data: { naam: 'Dennis', gebruikersnaam: 'dennis', wachtwoord: 'bal-doel-1234', teams: [team.id] } });
  const { p: W } = await telefoon(browser, s.basis, 'william', 'geheim-123', fouten);
  const { p: D } = await telefoon(browser, s.basis, 'dennis', 'bal-doel-1234', fouten);

  await W.getByRole('button', { name: 'Voorbeeldteam' }).click();
  await W.locator('nav').getByRole('button', { name: 'Wedstrijd' }).click();
  await W.getByRole('button', { name: 'Nieuwe wedstrijd' }).click();
  await W.locator('.sheet').getByRole('button', { name: 'Opslaan' }).click();
  await W.getByRole('button', { name: 'Maak het wisselschema' }).click();
  await W.getByRole('button', { name: 'Wedstrijd starten' }).click();
  await W.getByRole('button', { name: 'Aftrap' }).click();
  await naarLive(D);
  await D.waitForSelector('.scorekaart', { timeout: 6000 });

  // William haalt iemand eruit, Dennis scoort daarna, William draait zijn uitval terug.
  const voor = (await W.locator('svg.veld .naam').allTextContents()).sort().join();
  await W.getByRole('button', { name: /Speler kan niet verder/ }).click();
  await W.locator('.overlay .spelerrij').first().click();
  await W.waitForSelector('.overlay .wissel');
  await W.getByRole('button', { name: 'Duidelijk' }).click();
  await D.getByRole('button', { name: 'Goal', exact: true }).click();
  await wachtOpStand(W, 'Stand 1 tegen 0');
  await W.getByRole('button', { name: 'Ongedaan' }).click();

  await wachtOpStand(D, 'Stand 1 tegen 0');
  assert.equal(await stand(W), 'Stand 1 tegen 0', 'de goal van Dennis blijft staan');
  await D.waitForFunction((v) => [...document.querySelectorAll('svg.veld .naam')].map((x) => x.textContent).sort().join() === v, voor, { timeout: 6000 });
  assert.equal((await W.locator('svg.veld .naam').allTextContents()).sort().join(), voor, 'de uitval is teruggedraaid');
  assert.deepEqual(fouten, []);
});

test('na een herstart met een teruggezette back-up nemen de telefoons die over, en gaan ze gewoon door', async (t) => {
  let s = await startServer({ poort: POORT, map: MAP });
  const browser = await chromium.launch({ executablePath: EXE });
  t.after(async () => { await browser.close(); await s.stop(); });
  const fouten = [];
  const { readFile, writeFile } = await import('node:fs/promises');

  const w = await richtIn(s.basis);
  const { team } = await api(s.basis, '/api/teams', { methode: 'POST', token: w.token, data: { naam: 'JO9-1', leden: [w.gebruiker.id] } });
  await api(s.basis, '/api/gebruikers', { methode: 'POST', token: w.token,
    data: { naam: 'Dennis', gebruikersnaam: 'dennis', wachtwoord: 'bal-doel-1234', teams: [team.id] } });
  const { p: W } = await telefoon(browser, s.basis, 'william', 'geheim-123', fouten);
  const { p: D } = await telefoon(browser, s.basis, 'dennis', 'bal-doel-1234', fouten);
  const bestand = `${MAP}/teams/${team.id}.json`;
  const spelersOpServer = async () => JSON.parse(await readFile(bestand, 'utf8')).delen.team.data.spelers.length;

  await W.getByRole('button', { name: 'Voorbeeldteam' }).click();
  await D.waitForFunction(() => document.querySelectorAll('.spelerrij').length === 7, null, { timeout: 6000 });
  await W.waitForSelector('.accountknop .stip.ok');
  const backup = await readFile(bestand, 'utf8');

  // Na de back-up komt er nog een speler bij.
  await W.locator('#app').getByRole('button', { name: 'Speler', exact: true }).click();
  await W.locator('.overlay').getByLabel('Naam').fill('Nieuwkomer');
  await W.locator('.overlay').getByRole('button', { name: 'Opslaan' }).click();
  await D.waitForSelector('text=Nieuwkomer', { timeout: 6000 });
  await W.waitForSelector('.accountknop .stip.ok');
  assert.equal(await spelersOpServer(), 8);

  // De beheerder zet de back-up terug en start de server opnieuw.
  await s.stop({ opruimen: false });
  await writeFile(bestand, backup);
  s = await startServer({ poort: POORT, map: MAP, schoon: false });

  // Beide telefoons nemen de teruggezette stand over, en zetten hem niet terug.
  const zeven = () => document.querySelectorAll('.spelerrij').length === 7;
  await W.waitForFunction(zeven, null, { timeout: 20000 });
  await D.waitForFunction(zeven, null, { timeout: 20000 });
  await W.waitForTimeout(1500);
  assert.equal(await spelersOpServer(), 7, 'de back-up blijft staan');

  // En daarna werkt het samenwerken gewoon weer.
  await D.locator('#app').getByRole('button', { name: 'Speler', exact: true }).click();
  await D.locator('.overlay').getByLabel('Naam').fill('Na de herstart');
  await D.locator('.overlay').getByRole('button', { name: 'Opslaan' }).click();
  await W.waitForSelector('text=Na de herstart', { timeout: 8000 });
  assert.deepEqual(fouten, []);
});

test('een proxy die even een fout geeft, kost geen wijzigingen en geen team', async (t) => {
  const s = await startServer({ poort: POORT, map: MAP });
  const browser = await chromium.launch({ executablePath: EXE });
  t.after(async () => { await browser.close(); await s.stop(); });
  const fouten = [];
  const { readFile } = await import('node:fs/promises');

  const w = await richtIn(s.basis);
  const { team } = await api(s.basis, '/api/teams', { methode: 'POST', token: w.token, data: { naam: 'JO9-1', leden: [w.gebruiker.id] } });
  const { p: W } = await telefoon(browser, s.basis, 'william', 'geheim-123', fouten);
  await W.waitForSelector('.accountknop .stip.ok');

  // De eerste twee keer dat er iets verstuurd wordt: eerst een 502 van een
  // herstartende add-on, dan een 403-pagina van een proxy of firewall.
  let onderschept = 0;
  await W.route('**/api/teams/**', (route) => {
    if (route.request().method() === 'PUT' && onderschept < 2) {
      onderschept += 1;
      return route.fulfill({ status: onderschept === 1 ? 502 : 403, contentType: 'text/html', body: '<h1>Even niet</h1>' });
    }
    return route.continue();
  });
  await W.getByRole('button', { name: 'Voorbeeldteam' }).click();

  const op = async () => JSON.parse(await readFile(`${MAP}/teams/${team.id}.json`, 'utf8')).delen.team.data.spelers.length;
  for (let i = 0; i < 40 && (await op()) !== 7; i++) await W.waitForTimeout(250);
  assert.equal(onderschept, 2, 'beide fouten zijn voorbijgekomen');
  assert.equal(await op(), 7, 'toch aangekomen, zonder nieuwe wijziging');
  assert.ok((await W.locator('.kop .teamknop').textContent()).includes('JO9-1'), 'het team staat nog open');
  await W.waitForSelector('.accountknop .stip.ok');
  assert.deepEqual(fouten.filter((f) => !/status of (403|502)/.test(f)), []);
});

test('een wedstrijd toevoegen en opslaan: de medetrainer ziet hem, en twee nieuwe wedstrijden staan er allebei', async (t) => {
  const s = await startServer({ poort: POORT, map: MAP });
  const browser = await chromium.launch({ executablePath: EXE });
  t.after(async () => { await browser.close(); await s.stop(); });
  const fouten = [];

  const w = await richtIn(s.basis);
  const { team } = await api(s.basis, '/api/teams', { methode: 'POST', token: w.token, data: { naam: 'JO9-1', leden: [w.gebruiker.id] } });
  await api(s.basis, '/api/gebruikers', { methode: 'POST', token: w.token,
    data: { naam: 'Dennis', gebruikersnaam: 'dennis', wachtwoord: 'bal-doel-1234', teams: [team.id] } });
  const { p: W } = await telefoon(browser, s.basis, 'william', 'geheim-123', fouten);
  const { p: D } = await telefoon(browser, s.basis, 'dennis', 'bal-doel-1234', fouten);
  await W.getByRole('button', { name: 'Voorbeeldteam' }).click();
  await D.waitForFunction(() => document.querySelectorAll('.spelerrij').length === 7, null, { timeout: 6000 });

  const naarWedstrijden = (p) => p.locator('nav').getByRole('button', { name: 'Wedstrijden' }).click();
  await naarWedstrijden(W);
  await naarWedstrijden(D);
  await D.waitForSelector('text=Nog geen wedstrijden gepland');

  // --- William voegt een wedstrijd toe en slaat hem op
  await W.getByRole('button', { name: 'Nieuwe wedstrijd' }).click();
  await W.locator('.sheet').getByLabel('Tegenstander').fill('VV Zaterdag');
  await W.locator('.sheet').getByLabel('Aanvang').fill('09:30');
  await W.locator('.sheet').getByRole('button', { name: 'Uit' }).click();
  await W.locator('.sheet').getByRole('button', { name: 'Opslaan' }).click();
  await W.waitForFunction(() => /Opgeslagen\. Je medetrainers zien hem nu ook/.test(document.getElementById('toast')?.textContent || ''),
    null, { timeout: 6000 });
  await W.waitForSelector('text=Wie speelt er vandaag?');
  await W.waitForSelector('.terugrij .opslag.ok');

  // --- Dennis ziet hem in de lijst, met wie hem toevoegde, en blijft in de lijst
  const rij = D.locator('.wedstrijdrij', { hasText: 'VV Zaterdag' });
  await rij.waitFor({ timeout: 6000 });
  assert.match(await rij.textContent(), /09:30 · uit · door William/);
  assert.match(await D.locator('#toast').textContent(), /William heeft een wedstrijd toegevoegd: VV Zaterdag/);
  assert.equal(await D.getByRole('button', { name: 'Nieuwe wedstrijd' }).count(), 1, 'Dennis staat nog in de lijst');

  // --- tegelijk voegen ze er elk nog een toe: allebei blijven ze staan
  for (const [p, naam] of [[W, 'FC Woensdag'], [D, 'SC Zondag']]) {
    if (p === W) await W.locator('.terugrij').getByRole('button', { name: 'Alle wedstrijden' }).click();
    await p.getByRole('button', { name: 'Nieuwe wedstrijd' }).click();
    await p.locator('.sheet').getByLabel('Tegenstander').fill(naam);
  }
  await Promise.all([W, D].map((p) => p.locator('.sheet').getByRole('button', { name: 'Opslaan' }).click()));
  for (const p of [W, D]) await p.locator('.sheet').waitFor({ state: 'detached', timeout: 8000 });
  for (const p of [W, D]) {
    await naarWedstrijden(p); // tweede tik op de tab: terug naar de lijst
    await p.waitForFunction(() => document.querySelectorAll('.wedstrijdrij').length === 3, null, { timeout: 8000 });
  }
  const opServer = await api(s.basis, `/api/teams/${team.id}?na=0`, { token: w.token });
  assert.deepEqual(opServer.delen.wedstrijden.map((x) => x.tegenstander).sort(), ['FC Woensdag', 'SC Zondag', 'VV Zaterdag']);

  // --- en wie een wedstrijd opent, werkt daarin; de ander merkt daar niets van
  await W.locator('.wedstrijdrij', { hasText: 'FC Woensdag' }).click();
  await D.locator('.wedstrijdrij', { hasText: 'VV Zaterdag' }).click();
  assert.equal(await W.getByLabel('Tegenstander').inputValue(), 'FC Woensdag');
  assert.equal(await D.getByLabel('Tegenstander').inputValue(), 'VV Zaterdag');
  await W.getByRole('button', { name: 'Maak het wisselschema' }).click();
  await W.waitForSelector('table.schema');
  await naarWedstrijden(D);
  await naarWedstrijden(D);
  await D.locator('.wedstrijdrij', { hasText: 'FC Woensdag' }).getByText('SCHEMA KLAAR').waitFor({ timeout: 6000 });
  assert.deepEqual(fouten, []);
});
