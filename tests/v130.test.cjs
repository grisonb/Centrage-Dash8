// v1.30 (C147) : plus d'état orange « presque au max » : vert si la masse est inférieure ou égale à sa limite,
// rouge clignotant au-delà. Aucun appel au vrai NAS (faux NAS de commun.cjs).
// Lancer : outils/nodew.sh tests/v130.test.cjs   (--captures : capture 1080 × 810 dans donnees-privees/captures-v130)
const path = require('node:path');
const fs = require('node:fs');
const { webkit, demarrerServeur, nouvelIpad } = require('./commun.cjs');
let ko = 0, n = 0;
const verif = (nom, obtenu, attendu) => {
  n++; const ok = JSON.stringify(obtenu) === JSON.stringify(attendu); if (!ok) ko++;
  console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(obtenu)}${ok ? '' : '  (attendu ' + JSON.stringify(attendu) + ')'}`);
};
const CAPT = process.argv.includes('--captures') ? path.join(__dirname, '..', 'donnees-privees', 'captures-v130') : null;
if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
const etape = (version, indicatif, ch, maxJour = {}, carbu = { dl: 3000, etape: 1500 }) => ({
  id: 'e-1', cree: 1, modifie: 2, version, indicatif, trajet: 'LFAA-LFBB', vol: '1', date: '21/12/26', equipage: '', carbu,
  maxJour: { [version]: maxJour }, charges: { [version]: ch }, bagages: {}, sieges: {}, cdm: [], conditions: [], si: [], notes: [], prepare: '', approuve: '', clignote: false,
  fdm: '', mission: 'm-v130', ordreSieges: 2,
});
const PAX = { O82: 4, O83: 4, O84: 4, O85: 4, O86: 4, O87: 4, O88: 1, Q94: 120, Q95: 120, Q96: 120, Q97: 120, O101: 1000 };
const VERT = 'rgb(22, 163, 74)', ROUGE = 'rgb(196, 22, 28)';
// anciennes couleurs de l'état orange (barre, texte, fond et bordure de pastille)
const ORANGES = ['rgb(224, 134, 0)', 'rgb(184, 106, 0)', 'rgb(255, 241, 220)', 'rgb(154, 82, 0)'];

(async () => {
  const debut = Date.now();
  const s = await demarrerServeur();
  const b = await webkit.launch();
  const erreurs = [];
  const p = await (await nouvelIpad(b, s, 'ipad-v130')).newPage();
  p.on('pageerror', e => erreurs.push(e.message));
  await p.setViewportSize({ width: 1080, height: 810 });
  await p.goto(s.url); await p.waitForFunction(() => window.__app);
  const charger = async e => {
    await p.evaluate(e => { localStorage.clear(); localStorage.setItem('centrage-dash8.missions', JSON.stringify([{ id: 'm-v130', nom: '', fdm: '', cree: 1 }])); localStorage.setItem('centrage-dash8.centrages', JSON.stringify([e])); localStorage.setItem('centrage-dash8.courant', e.id); }, e);
    await p.reload(); await p.waitForFunction(() => window.__app); await p.waitForTimeout(80);
  };
  const masses = () => p.evaluate(() => { const c = window.__app.calcul().c; return { tow: c.H39, ldw: c.H43, zfw: c.H35 }; });
  const barre = nom => p.$eval(`[data-jauge="${nom}"]`, g => ({
    pastille: g.querySelector('.pastille').className.replace('pastille ', ''), barre: g.querySelector('.fill').style.background,
    marge: getComputedStyle(g.querySelector('.gs b')).color, clignote: g.classList.contains('alerte'), texte: g.querySelector('.gs').textContent.split(' kg')[0].replace(/\s/g, ' ') }));
  const orangesALEcran = () => p.evaluate(O => {
    const vu = x => { const r = x.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(x).visibility !== 'hidden'; };
    const t = [];
    for (const x of document.querySelectorAll('body *')) {
      if (!vu(x) || x.closest('#pastille-sync, #menu')) continue; // pastille ☰ « à exporter » : pas une alerte de limite
      const c = getComputedStyle(x);
      for (const v of [c.color, c.backgroundColor, c.borderTopColor, x.getAttribute('fill'), x.getAttribute('stroke'), x.style.background]) if (v && O.some(o => v.includes(o))) t.push(x.className?.baseVal ?? x.className);
    }
    return t;
  }, ORANGES);
  const NOMS = [['Décollage', 'tow'], ['Atterrissage', 'ldw'], ['Sans Carburant', 'zfw']];

  console.log('— C147 : vert jusqu\'à la limite comprise, rouge clignotant au-delà, jamais d\'orange');
  await charger(etape('Pax', 'MILAN 80', PAX));
  const m = await masses();
  for (const [nom, cle] of NOMS) {
    for (const [cas, max, attendu] of [['marge de 43 kg', m[cle] + 43, ['ok', VERT, 'rgb(19, 122, 47)', false, 'marge 43']], ['masse = max', m[cle], ['ok', VERT, 'rgb(19, 122, 47)', false, 'marge 0']], ['max + 1 kg', m[cle] - 1, ['rouge', ROUGE, ROUGE, true, 'dépassement 1']]]) {
      await charger(etape('Pax', 'MILAN 80', PAX, { [cle]: max }));
      const r = await barre(nom);
      verif(`${nom}, ${cas} : pastille, barre, texte de marge, clignotement`, [r.pastille, r.barre, r.marge, r.clignote, r.texte], attendu);
      verif(`${nom}, ${cas} : aucun orange à l'écran`, await orangesALEcran(), []);
    }
  }

  console.log('— % MAC dans l\'enveloppe : vert');
  await charger(etape('Pax', 'MILAN 80', PAX));
  verif('% MAC décollage et atterrissage dans l\'enveloppe : fonds verts, pas « hors »', await p.$$eval('#mac-dl, #mac-att', t => t.map(x => [getComputedStyle(x).backgroundColor, x.classList.contains('hors')])), [[VERT, false], [VERT, false]]);

  console.log('— Petites barres des soutes : vert jusqu\'au max, rouge au-delà');
  const soute = await p.evaluate(() => { const g = document.querySelector('[data-k^="soute:"]'); return g ? g.dataset.k : null; });
  if (soute) {
    await p.click(`[data-k="${soute}"]`); await p.waitForTimeout(150);
    const bs = await p.$$eval('.bsoute[data-max]:not([data-max="aucun"])', t => t.map(x => [x.querySelector('.fill').style.background, Number(x.dataset.max)]));
    const pasOrange = bs.every(([c]) => !c.includes('224, 134, 0'));
    verif('fenêtre de soute : aucune petite barre orange', pasOrange, true);
    await p.keyboard.press('Escape'); await p.waitForTimeout(100);
  }

  console.log('— Cas de la capture : décollage 29 531 / 29 574, atterrissage 28 031 / 28 123');
  // on ajuste la charge en soute pour atteindre 29 531 kg au décollage
  // cabine pleine, carburant augmenté, le reste en soute CPT 3 (étape 1 500 kg : atterrissage = décollage − 1 500)
  let ch = { ...PAX, O88: 4, O89: 4, O90: 4, O91: 4, O92: 4, O93: 4, O94: 4, O95: 4, O96: 4, O97: 4, Q94: 0, Q95: 0, Q96: 0, Q97: 0, O98: 30, O99: 300, O101: 300 }, carbu = { dl: 3000, etape: 1500 };
  await charger(etape('Pax', 'MILAN 80', ch, {}, carbu));
  const zfw = (await masses()).zfw;
  carbu = { dl: Math.min(5000, Math.max(3000, Math.round(29531 - zfw - 200))), etape: 1500 };
  await charger(etape('Pax', 'MILAN 80', ch, {}, carbu));
  for (let i = 0; i < 4; i++) { const d = 29531 - (await masses()).tow; if (Math.abs(d) < 0.5) break; ch = { ...ch, O101: ch.O101 + d }; await charger(etape('Pax', 'MILAN 80', ch, {}, carbu)); }
  verif('cas de la capture : aucune alerte rouge (masses, soutes, centrage dans l\'enveloppe)', await p.$$eval('.alerte, .hors, .pastille.rouge', t => t.length), 0);
  const mc = await masses();
  const lignes = await p.$$eval('.gauge', t => t.map(g => [g.dataset.jauge, g.querySelector('.pastille').textContent.replace(/\s/g, ' '), g.querySelector('.mx').textContent.replace(/\s/g, ' '), g.querySelector('.pastille').className.replace('pastille ', ''), g.querySelector('.fill').style.background]));
  verif('masses du cas (décollage, atterrissage)', [Math.round(mc.tow), Math.round(mc.ldw)], [29531, 28031]);
  verif('décollage 29 531 / 29 574 et atterrissage 28 031 / 28 123 : verts', lignes.slice(0, 2), [['Décollage', '29 531 kg', '/ 29 574 kg max', 'ok', VERT], ['Atterrissage', '28 031 kg', '/ 28 123 kg max', 'ok', VERT]]);
  verif('cas de la capture : aucun orange à l\'écran', await orangesALEcran(), []);
  verif('page principale sans défilement', await p.evaluate(() => document.documentElement.scrollHeight <= innerHeight), true);
  if (CAPT) await p.screenshot({ path: path.join(CAPT, 'cas-29531-28031-vert.png') });

  verif('aucune erreur de page', erreurs, []);
  await b.close(); s.srv.close();
  console.log(`\n${n - ko}/${n} vérifications réussies.  (${Math.round((Date.now() - debut) / 1000)} s)`);
  process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
