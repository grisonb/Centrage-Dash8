// v1.40 (C172) : « Suivi : 12 pax · fret 300 kg » sous les pastilles : information seule, écart sans rouge, « × » par étape,
// revient si les valeurs de Suivi changent. Faux NAS seulement, données inventées.
// Lancer : outils/nodew.sh tests/v140.test.cjs [--captures]
const fs = require('node:fs'), path = require('node:path');
const { webkit, demarrerServeur, nouvelIpad, RACINE } = require('./commun.cjs');
const { fauxSuivi, fiche, MDP_SUIVI } = require('./faux-suivi.cjs');
const PW = process.env.PW_CHEMIN || path.join(process.env.LOCALAPPDATA || '', 'Temp', 'npf-webkit', 'node_modules', 'playwright');
const { chromium } = require(fs.existsSync(PW) ? PW : 'playwright');
const CAPT = process.argv.includes('--captures') ? path.join(RACINE, 'donnees-privees', 'captures-v140') : null;
let n = 0, ko = 0;
const verif = (nom, o, a) => { n++; const ok = JSON.stringify(o) === JSON.stringify(a); if (!ok) ko++; console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(o)}${ok ? '' : `  (attendu ${JSON.stringify(a)})`}`); };
(async () => {
  if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
  const s = await demarrerServeur(), b = await webkit.launch(), bc = await chromium.launch(), erreurs = [];
  const vide = { pax: '', fret: '' };
  const ouvrir = async (options = {}, nav = b) => {
    const c = await nouvelIpad(nav, s, 'ipad', options), p = await c.newPage(); p.on('pageerror', e => erreurs.push(e.message));
    await p.goto(s.url); await p.waitForFunction(() => window.__app);
    const o = { c, p };
    o.ligne = () => p.evaluate(() => { const z = document.querySelector('#suivi-info'); return z.hidden ? null : z.querySelector('.si-txt').textContent.replace(/\s/g, ' '); });
    o.importer = async (mdp = null) => {
      await p.click('#btn-menu'); if (mdp) { await p.fill('#m-fdm', '9122030'); await p.locator('#m-fdm').blur(); }
      await p.locator('#m-suivi').dispatchEvent('click'); if (mdp) { await p.fill('#sv-mdp', mdp); await p.click('#sv-ok'); }
      await p.waitForSelector('#sv-tete'); const t = await p.textContent('#sv-tete');
      if (await p.locator('#sv-oui').count()) { await p.click('#sv-oui'); await p.waitForFunction(() => document.querySelector('#menu').hidden); } else { await p.click('#sv-non'); await p.click('#m-fermer'); }
      return t;
    };
    o.charger = x => p.evaluate(x => { const k = 'centrage-dash8.centrages', t = JSON.parse(localStorage.getItem(k)), e = t.find(y => y.id === localStorage.getItem('centrage-dash8.courant')); Object.assign(e, x); localStorage.setItem(k, JSON.stringify(t)); }, x).then(() => p.reload()).then(() => p.waitForFunction(() => window.__app));
    return o;
  };

  s.etat.suivi = fauxSuivi([fiche('f1', 1, 'LFAA', 'LFBB', { fret: '100+200' }), fiche('f2', 2, 'LFBB', 'LFCC', vide), fiche('f3', 3, 'LFCC', 'LFDD', { pax: '8', fret: '' })]);
  const i = await ouvrir(), p = i.p;
  verif('sans import : aucune ligne', await i.ligne(), null);
  const avant = await p.evaluate(() => [window.__app.calcul().c.H39, document.querySelector('#cabine').getBoundingClientRect().top]);
  await i.importer(MDP_SUIVI);
  verif('étape 1 : pax tapé et somme du fret ; rien à bord : pas d\'écart', [await i.ligne(), await p.locator('#suivi-info .ecart').count()], ['Suivi : 12 pax · fret 300 kg', 0]);
  verif('rien placé sur l\'avion (charges vides) et l\'avion ne bouge pas', await p.evaluate(() => [Object.values(window.__app.etat().charges).some(c => Object.entries(c).some(([, v]) => Number(v) > 30)), document.querySelector('#cabine').getBoundingClientRect().top]), [false, avant[1]]);
  await p.click('#et-suiv'); verif('étape 2 : rien de renseigné dans Suivi : aucune ligne', await i.ligne(), null);
  await p.click('#et-suiv'); verif('étape 3 : pax seul', await i.ligne(), 'Suivi : 8 pax');
  await p.click('#et-prec'); await p.click('#et-prec');
  await p.click('[data-k="siege:3:0"]'); await p.waitForTimeout(150);
  const ec = await p.evaluate(() => [...document.querySelectorAll('#suivi-info b')].map(x => [x.textContent.replace(/\s/g, ' '), x.className, getComputedStyle(x).color]));
  verif('un passager à bord : écart « ≠ » en ocre, pas en rouge', ec, [['≠ 12 pax', 'ecart', 'rgb(138, 90, 0)'], ['≠ fret 300 kg', 'ecart', 'rgb(138, 90, 0)']]);

  await p.click('#si-x'); verif('× : ligne masquée', await i.ligne(), null);
  await p.reload(); await p.waitForFunction(() => window.__app); verif('… toujours masquée après réouverture', await i.ligne(), null);
  await p.click('#et-suiv'); await p.click('#et-suiv'); verif('… sur cette étape seulement', await i.ligne(), 'Suivi : 8 pax'); await p.click('#et-prec'); await p.click('#et-prec');
  verif('réimport sans changement : rien à faire, reste masquée', [await i.importer(), await i.ligne()], ['Rien à remplir : tout est déjà là.', null]);
  s.etat.suivi.mettre(fiche('f1', 1, 'LFAA', 'LFBB', { fret: '300', etd: '0130' }));
  await i.importer(); verif('même total écrit autrement : reste masquée', await i.ligne(), null);
  s.etat.suivi.mettre(fiche('f1', 1, 'LFAA', 'LFBB', { pax: '1', fret: '300' }));
  verif('pax changé dans Suivi : signalé, la ligne revient ; 1 pax = 1 pax : écart sur le fret seulement', [await i.importer(), await i.ligne()], ['information pax / fret à mettre à jour', 'Suivi : 1 pax · ≠ fret 300 kg']);
  s.etat.suivi.mettre(fiche('f1', 1, 'LFAA', 'LFBB', vide)); await i.importer(); verif('effacés dans Suivi : plus de ligne', await i.ligne(), null);
  await i.c.close();

  // place : pas de recouvrement avec les pastilles, les textes de l'avion ni les bords ; la page ne défile pas (iPad)
  await Promise.all([['ipad-786', b, { viewport: { width: 1080, height: 786 } }], ['ipad-810', b, { viewport: { width: 1080, height: 810 } }], ['ipad-1180', b, { viewport: { width: 1180, height: 820 } }],
    ['pc-1366', bc, { viewport: { width: 1366, height: 768 }, hasTouch: false, deviceScaleFactor: 1 }], ['pc-1917', bc, { viewport: { width: 1917, height: 889 }, hasTouch: false, deviceScaleFactor: 1 }], ['tel-390', b, { viewport: { width: 390, height: 844 }, isMobile: true }], ['tel-360', b, { viewport: { width: 360, height: 740 }, isMobile: true }]].map(async ([nom, nav, opt]) => {
    const o = await ouvrir(opt, nav), q = o.p;
    for (const v of ['Pax', 'Combi', 'Fret', 'Pax +Tank']) {
      const existe = await q.evaluate(async v => {
        const { DEF } = await import('./js/etat.js'); if (!DEF[v]) return false;
        const e = JSON.parse(JSON.stringify(window.__app.etat())), ch = {};
        for (const r of DEF[v].rangs) ch[r.B] = 100;
        for (const x of DEF[v].soutes) ch[x.cle] = 100;
        Object.assign(e, { indicatif: 'MILAN 79', version: v, vol: '1', charges: { [v]: ch }, suivi: { id: 'x', v: {}, info: { pax: 47, fret: 11150 } } });
        localStorage.setItem('centrage-dash8.centrages', JSON.stringify([e])); localStorage.setItem('centrage-dash8.courant', e.id); return true;
      }, v);
      if (!existe) { verif(`${nom} : version ${v} connue`, false, true); continue; }
      await q.reload(); await q.waitForFunction(() => window.__app); await q.waitForTimeout(350);
      const r = await q.evaluate(() => {
        const z = document.querySelector('#suivi-info').getBoundingClientRect(), touche = x => { const a = x.getBoundingClientRect(); return a.width > 0 && a.left < z.right - 0.5 && a.right > z.left + 0.5 && a.top < z.bottom - 0.5 && a.bottom > z.top + 0.5; };
        const tel = document.documentElement.classList.contains('tel');
        return { la: z.width > 0, bords: z.left >= 0 && z.right <= innerWidth, pst: [...document.querySelectorAll('.pst')].some(touche), textes: [...document.querySelectorAll('#cabine text, #cabine [data-k]')].filter(touche).map(x => x.textContent || x.dataset.k), defile: !tel && document.documentElement.scrollHeight > document.documentElement.clientHeight };
      });
      verif(`${nom} ${v} : ligne visible, rien de recouvert`, [r.la, r.bords, r.pst, r.textes, /ipad/.test(nom) && r.defile], [true, true, false, [], false]);
      if (CAPT) await q.screenshot({ path: path.join(CAPT, `${nom}-${v.replace(/\W/g, '')}.png`) });
    }
    if (/ipad|tel/.test(nom)) { await q.tap('#si-x'); verif(`${nom} : × au doigt`, await o.ligne(), null); }
    await o.c.close();
  }));
  verif('aucune erreur de page', erreurs, []);
  await b.close(); await bc.close(); s.srv.close(); console.log(`\n${n - ko}/${n} vérifications réussies.`); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); console.log(`${n - ko}/${n} avant l'arrêt`); process.exit(1); });
