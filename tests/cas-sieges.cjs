// v1.7 : 3 cas saisis SIÈGE PAR SIÈGE dans l'appli (toucher et appui long, bagages posés sur les sièges),
// pour comparer au tableur dans LibreOffice. Exemples inventés.
// 1. outils/nodew.sh tests/cas-sieges.cjs        → donnees-privees/cas-sieges.json
// 2. CAS_JSON=donnees-privees/cas-sieges.json SORTIE_JSON=donnees-privees/attendus-sieges.json node outils/attendus-libreoffice.mjs
// 3. ATTENDUS=donnees-privees/attendus-sieges.json node tests/moteur.test.mjs
const fs = require('node:fs');
const path = require('node:path');
const { webkit, demarrerServeur, IPAD, RACINE, protegerNas } = require('./commun.cjs');

(async () => {
  const s = await demarrerServeur(); const b = await webkit.launch();
  const p = await b.newPage({ ...IPAD, viewport: { width: 1080, height: 786 } });
  await protegerNas(p);
  await p.goto(s.url); await p.waitForFunction(() => window.__app);
  const pave = async t => { for (const c of String(t)) await p.click(`#fenetre .kp button[data-t="${c}"]`); };
  const toucher = (i, j, fois = 1) => (async () => { for (let k = 0; k < fois; k++) await p.click(`[data-k="siege:${i}:${j}"]`); })();
  const appuiLong = async (i, j) => {
    const bb = await p.locator(`[data-k="siege:${i}:${j}"]`).boundingBox();
    await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await p.waitForTimeout(700); await p.mouse.up();
  };
  const sac = async (i, j, kg) => { await appuiLong(i, j); await p.click('#sg [data-c="B"]'); await pave(kg); await p.click('#sg-ok'); };
  const enfant = async (i, j) => { await appuiLong(i, j); await p.click('#sg [data-c="E"]'); await p.click('#sg-ok'); };
  const carbu = async (dl, et) => {
    await p.click('button.v[data-champ="dl"]'); await pave(dl); await p.click('#pv-ok');
    await p.click('button.v[data-champ="etape"]'); await pave(et); await p.click('#pv-ok');
  };
  const nouveau = async (avion, version) => {
    await p.click('#btn-corbeille'); await p.click('#cb-tout'); if (await p.locator('#cf-oui').count()) await p.click('#cf-oui') /* v1.28 (C141) : confirmation */; if (await p.locator('#sv-non').count()) await p.click('#sv-non'); /* v1.27 (C138) : page blanche */
    await p.selectOption('#indicatif', avion); await p.click(`#versions [data-version="${version}"]`);
  };
  const cas = [];
  const garder = async (id, note) => {
    const [version, entrees, sieges, c] = await p.evaluate(() => { const e = window.__app.etat(), r = window.__app.calcul();
      return [e.version, window.__app.saisies(), e.sieges[e.version], { H35: r.c.H35, H39: r.c.H39, H43: r.c.H43, AK45: r.c.AK45, AK46: r.c.AK46 }]; });
    cas.push({ id, version, note, entrees, sieges, ecran: c });
    console.log(id, JSON.stringify(entrees));
  };

  // 1. Pax : sièges dispersés, adultes et enfants, bagages sur des sièges libres, CO, steward
  await nouveau('MILAN 78', 'Pax');
  await carbu(4800, 1900);
  await p.click('[data-k="co"]'); await p.click('[data-k="steward:P78"]');
  await toucher(0, 3); await toucher(0, 1); await toucher(1, 0, 2); await toucher(1, 2);
  await toucher(5, 2); await toucher(5, 3, 2); await sac(5, 0, 23);
  await toucher(9, 0); await toucher(9, 1); await toucher(9, 3); await sac(9, 2, 17);
  await sac(12, 1, 31); await sac(12, 3, 12); await enfant(12, 0);
  await toucher(15, 0); await toucher(15, 1); await toucher(15, 2); await toucher(15, 3, 2);
  await p.click('[data-k="soute:cpt3"]'); await pave(650); await p.click('#pv-ok');
  await garder('Pax-siege1', 'saisi siège par siège, bagages sur sièges');

  // 2. Pax + Tank : avion bien rempli, bagages sur sièges et bagages des passagers (fenêtre du rang)
  await nouveau('MILAN 76', 'Pax +Tank');
  await carbu(5300, 2600);
  for (let i = 0; i < 16; i += 2) { await toucher(i, 0); await toucher(i, 1); await toucher(i, 2, 2); }
  for (const i of [1, 3, 7]) await sac(i, 3, 20 + i);
  await toucher(3, 0); await toucher(7, 1, 2);
  await p.click('.plus[data-k="rang:4"]'); await p.click('#rg [data-g="2"]'); await pave(14); await p.click('#rg-ok');
  await p.click('[data-k="soute:cpt4"]'); await pave(180); await p.click('#pv-ok');
  await garder('PaxTank-siege2', 'siège par siège + bagages des passagers (fenêtre du rang)');

  // 3. Combi : rangs de 1, 2 et 4 sièges, bagages sur sièges, une palette
  await nouveau('MILAN 79', 'Combi');
  await carbu(4100, 1500);
  await p.click('[data-k="co"]');
  await toucher(0, 0); await toucher(1, 1, 2); await sac(1, 0, 26);
  await toucher(2, 3); await toucher(2, 0, 2); await sac(2, 1, 19);
  await toucher(4, 1); await toucher(4, 2); await sac(5, 3, 40); await sac(5, 2, 11);
  await p.click('[data-k="palette:O92"]'); await pave(820); await p.click('#pv-ok');
  await garder('Combi-siege3', 'rangs de 1, 2 et 4 sièges, bagages sur sièges, palette');

  fs.writeFileSync(path.join(RACINE, 'donnees-privees', 'cas-sieges.json'), JSON.stringify(cas, null, 1));
  console.log(`${cas.length} cas écrits dans donnees-privees/cas-sieges.json`);
  await b.close(); s.srv.close();
})();
