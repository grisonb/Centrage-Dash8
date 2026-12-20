// v1.19 : cartes du bas. C103 (plus de titre « MASSES », Masse de Base en haut), C104 (« Charge Offerte restante », sans
// petite ligne), C106 (ordre Décollage, Atterrissage, Sans carburant, barres et cases max), C102 (libellés plus gros,
// gras, bleu marine), C105 (carte aérée, rien de coupé). Hors ligne (aucun appel au NAS). Exemples INVENTÉS.
// Lancer : outils/nodew.sh tests/v119.test.cjs
const { webkit, demarrerServeur, nouvelIpad } = require('./commun.cjs');
let ko = 0, n = 0;
const verif = (nom, obtenu, attendu) => {
  n++; const ok = JSON.stringify(obtenu) === JSON.stringify(attendu); if (!ok) ko++;
  console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(obtenu)}${ok ? '' : '  (attendu ' + JSON.stringify(attendu) + ')'}`);
};
const vrai = (nom, cond, detail = '') => verif(nom + (detail ? ` [${detail}]` : ''), !!cond, true);
const MID = 'm-v119';
const etape = (version, indicatif, ch, maxJour = {}) => ({
  id: 'e-1', cree: 1, modifie: 2, version, indicatif, trajet: 'LFAA-LFBB', vol: '1', date: '20/12/26', equipage: '', carbu: { dl: 3000, etape: 1500 },
  maxJour: { [version]: maxJour }, charges: { [version]: ch }, bagages: {}, sieges: {}, cdm: [], conditions: [], si: [], notes: [], prepare: '', approuve: '', clignote: false,
  fdm: '', mission: MID, ordreSieges: 2,
});
const PAX = { O82: 4, O83: 4, O84: 4, O85: 4, O86: 4, O87: 4, O88: 1, O101: 1000 };
const FRET = Object.fromEntries([...Array(14)].map((_, i) => ['S' + (84 + i), 1250]));
const H118 = { pax: 412, fret: 418 }; // hauteur des cartes du bas en 1.18 (mêmes chargements, commit 04b1c5a)
const ORDRE = ['Décollage', 'Atterrissage', 'Sans Carburant']; // v1.25 (C129) : C majuscule

(async () => {
  const debut = Date.now();
  const s = await demarrerServeur();
  const b = await webkit.launch();
  const erreurs = [];
  const p = await (await nouvelIpad(b, s, 'ipad-v119')).newPage();
  p.on('pageerror', e => erreurs.push(e.message));
  await p.setViewportSize({ width: 1080, height: 810 });
  await p.goto(s.url); await p.waitForFunction(() => window.__app);
  const charger = async e => {
    await p.evaluate(([e, mid]) => { localStorage.clear(); localStorage.setItem('centrage-dash8.missions', JSON.stringify([{ id: mid, nom: '', fdm: '', cree: 1 }])); localStorage.setItem('centrage-dash8.centrages', JSON.stringify([e])); localStorage.setItem('centrage-dash8.courant', e.id); }, [e, MID]);
    await p.reload(); await p.waitForFunction(() => window.__app);
  };
  // rien de coupé ni de débordant dans les cartes du bas, page sans défilement
  const entier = () => p.evaluate(() => {
    const els = [...document.querySelectorAll('.inp, .inp > span, .gauge .gl, .gauge .gs, #dispo, #masse-base, #masse-base .l1, #masse-base .l2')];
    const deb = els.filter(x => x.scrollWidth > x.clientWidth + 0.5 || x.scrollHeight > x.clientHeight + 0.5).map(x => x.className || x.tagName);
    const sort = ['#masses', '.col .k', '#centrage'].flatMap(sel => [...document.querySelectorAll(sel)]).filter(k => [...k.querySelectorAll('*')].filter(x => !x.closest('svg')).some(x => { const r = x.getBoundingClientRect(), q = k.getBoundingClientRect(); return r.width && (r.bottom > q.bottom + 0.5 || r.right > q.right + 0.5); })).map(k => k.id || k.className);
    return { deb, sort, page: document.documentElement.scrollHeight <= innerHeight, bas: Math.max(...[...document.querySelectorAll('.main .k')].map(k => k.getBoundingClientRect().bottom)) <= innerHeight };
  });

  console.log('— C103 / C104 : carte Masses');
  await charger(etape('Pax', 'MILAN 80', PAX));
  verif('plus de titre « MASSES » (les autres titres restent)', await p.evaluate(() => [!document.querySelector('#masses h3'), [...document.querySelectorAll('.main h3')].map(h => h.textContent)]), [true, ['Carburant', 'Max conditions du jour', 'Centrage']]);
  vrai('Masse de Base tout en haut de la carte', await p.evaluate(() => { const k = document.querySelector('#masses').getBoundingClientRect(), m = document.querySelector('#masse-base').getBoundingClientRect(); return m.top - k.top <= 14 && document.querySelector('#jauges').firstElementChild.id === 'masse-base'; }));
  const R = await p.evaluate(() => { const c = window.__app.calcul().c; return { T33: c.T33, H39: c.H39, H43: c.H43, H35: c.H35, D40: c.D40, D44: c.D44, D36: c.D36 }; });
  const kg = v => Math.round(v).toLocaleString('fr-FR').replace(/\s/g, ' ');
  // v1.22 (C124) : à l'écran, valeur = la plus petite des 3 marges (et plus T33)
  verif('« Charge Offerte restante » = plus petite des 3 marges (v1.22), plus de petite ligne', await p.evaluate(() => [document.querySelector('#dispo .titre-dispo').textContent, document.querySelector('#dispo .gros').textContent.replace(/\s/g, ' '), !document.querySelector('#dispo .note'), !/charge offerte \d|charge marchande/i.test(document.querySelector('#dispo').textContent)]), ['Charge Offerte restante', `${kg(Math.min(R.D40 - R.H39, R.D44 - R.H43, R.D36 - R.H35))} kg`, true, true]);

  console.log('— C106 : ordre des barres et des cases max, chaque barre avec son max');
  verif('ordre des barres', await p.$$eval('[data-jauge]', t => t.map(x => x.dataset.jauge)), ORDRE);
  verif('ordre des cases « Max conditions du jour »', await p.$$eval('.col .k.grand .inp', t => t.map(x => [x.firstElementChild.firstChild.textContent, x.querySelector('.v').dataset.champ])), [['Décollage', 'tow'], ['Atterrissage', 'ldw'], ['Sans Carburant', 'zfw']]);
  const lire = () => p.$$eval('[data-jauge]', t => t.map(x => [x.dataset.jauge, x.querySelector('.pastille').textContent.replace(/\s/g, ' '), x.querySelector('.mx').textContent.replace(/\s/g, ' '), x.querySelector('.pastille').className.split(' ')[1]]));
  verif('chaque barre : sa masse et son max (H39/D40, H43/D44, H35/D36)', await lire(), [['Décollage', `${kg(R.H39)} kg`, `/ ${kg(R.D40)} kg max`, 'ok'], ['Atterrissage', `${kg(R.H43)} kg`, `/ ${kg(R.D44)} kg max`, 'ok'], ['Sans Carburant', `${kg(R.H35)} kg`, `/ ${kg(R.D36)} kg max`, 'ok']]);
  vrai('chaque case max en face de sa barre (même ordre, de haut en bas)', await p.evaluate(() => { const y = s => [...document.querySelectorAll(s)].map(x => x.getBoundingClientRect().top); const a = y('.col .k.grand .inp'), j = y('[data-jauge]'); return a[0] < a[1] && a[1] < a[2] && j[0] < j[1] && j[1] < j[2]; }));
  // un seul max (du jour) abaissé à la fois : la bonne barre passe au rouge, les autres non
  for (const [champ, nom, maxBas] of [['tow', 'Décollage', 20000], ['ldw', 'Atterrissage', 20000], ['zfw', 'Sans Carburant', 20000]]) {
    await charger(etape('Pax', 'MILAN 80', PAX, { [champ]: maxBas }));
    const l = await lire(), rouges = l.filter(x => x[3] === 'rouge').map(x => x[0]);
    const fill = await p.$eval(`[data-jauge="${nom}"] .fill`, f => getComputedStyle(f).backgroundColor);
    verif(`max ${champ} = 20 000 : seule « ${nom} » est rouge, avec « / 20 000 kg max »`, [rouges, l.find(x => x[0] === nom)[2], fill, (await p.textContent(`#v-${champ}`)).replace(/\s/g, ' ')], [[nom], '/ 20 000 kg max', 'rgb(196, 22, 28)', '20 000kg']);
  }

  console.log('— C102 : libellés plus gros, gras, bleu marine ; « Max … kg » rouges inchangés');
  await charger(etape('Pax', 'MILAN 80', PAX));
  const st = await p.evaluate(() => { const f = s => [...document.querySelectorAll(s)].map(x => { const c = getComputedStyle(x); return [parseFloat(c.fontSize), c.fontWeight, c.color]; }); return { barres: f('.gl .nom'), libelles: f('.inp > span'), max: f('.inp .s'), marge: f('.gs')[0], barre: document.querySelector('.gb').getBoundingClientRect().height }; });
  vrai('titres des barres 18 px (1.18 : 14), gras, bleu marine', st.barres.every(([t, w, c]) => t === 18 && +w >= 700 && c === 'rgb(11, 37, 69)'), JSON.stringify(st.barres[0]));
  vrai('libellés Carburant et Max du jour 17 px (1.18 : 14), gras, bleu marine', st.libelles.length === 5 && st.libelles.every(([t, w, c]) => t === 17 && +w >= 700 && c === 'rgb(11, 37, 69)'), JSON.stringify(st.libelles[0]));
  verif('« Max … kg » rouges comme avant (11 px, gras, rouge)', st.max.map(x => x.join(' ')), Array(3).fill('11 700 rgb(208, 0, 0)'));
  vrai('C105 : barres 20 px (1.18 : 16), « marge » 15 px (1.18 : 13)', st.barre === 20 && st.marge[0] === 15, `${st.barre} ; ${st.marge[0]}`);

  console.log('— C105 : carte aérée, rien de coupé, même hauteur qu\'en 1.18');
  for (const [nom, e] of [['pax', etape('Pax', 'MILAN 80', PAX)], ['fret', etape('Fret', 'MILAN 80', FRET)]]) {
    await charger(e);
    const esp = await p.evaluate(() => { const r = [...document.querySelectorAll('#masse-base, .gauge, #dispo')].map(x => x.getBoundingClientRect()); return r.slice(1).map((x, i) => Math.round(x.top - r[i].bottom)); });
    const h = await p.$eval('#masses', x => Math.round(x.getBoundingClientRect().height)), en = await entier();
    vrai(`${nom} : espaces réguliers entre les blocs (≥ 12 px, écart ≤ 2)`, Math.min(...esp) >= 12 && Math.max(...esp) - Math.min(...esp) <= 2, esp.join(', '));
    vrai(`${nom} : carte de même hauteur qu'en 1.18 (l'avion ne change pas)`, Math.abs(h - H118[nom]) <= 1, `${h} px`);
    vrai(`${nom} : rien de coupé ni de débordant, page sans défilement`, !en.deb.length && !en.sort.length && en.page && en.bas, JSON.stringify(en));
  }

  console.log('— 7 versions + MR, pire cas');
  const avions = await p.$$eval('#indicatif option', t => t.map(o => o.value));
  const pire = { Pax: { ...PAX, O99: 200, O100: 300, O102: 400 }, Fret: FRET, Combi: { O84: 1, O85: 1, O86: 4, P101: 300, P102: 300, P103: 1500, P104: 900, ...Object.fromEntries([...Array(9)].map((_, i) => ['O' + (91 + i), 1250])) }, ECA: { O84: 4, P85: 4, O89: 1250, O90: 1250, O91: 1250, P93: 1500 }, ABE: { S85: 6000, P87: 1500, P88: 900 } };
  for (const v of ['Pax', 'Pax +Tank', 'Fret', 'Combi', 'Combi + Tank', 'ECA', 'ABE']) {
    const ch = pire[v.startsWith('Pax') ? 'Pax' : v.startsWith('Combi') ? 'Combi' : v];
    for (const av of avions) {
      await charger(etape(v, av, ch, { tow: 99999, ldw: 99999, zfw: 99999 })); if (await p.isVisible('#indispo')) continue;
      const en = await entier(), ordre = await p.$$eval('[data-jauge]', t => t.map(x => x.dataset.jauge));
      vrai(`${v} ${av.replace('MILAN ', 'M')} (max du jour à 5 chiffres) : ordre, rien de coupé, page sans défilement`, JSON.stringify(ordre) === JSON.stringify(ORDRE) && !en.deb.length && !en.sort.length && en.page && en.bas, JSON.stringify(en));
      break;
    }
  }
  await charger(etape('Pax', avions.find(a => /73/.test(a)), { ...pire.Pax, O89: 4 }));
  const enMR = await entier();
  vrai('Pax MR (M73) : rien de coupé, page sans défilement', !enMR.deb.length && !enMR.sort.length && enMR.page && enMR.bas, JSON.stringify(enMR));
  // grand écran (styles sans « petit iPad ») : rien ne déborde non plus
  await p.setViewportSize({ width: 1366, height: 1024 }); await charger(etape('Pax', 'MILAN 80', pire.Pax));
  const enG = await entier();
  vrai('grand iPad 1366 × 1024 : rien de coupé', !enG.deb.length && !enG.sort.length, JSON.stringify(enG));
  await p.setViewportSize({ width: 1080, height: 810 });

  verif('badge de version', (await p.textContent('#rev-titre')).replace(/v1\.(19|2[0-9])/, 'v1.1x'), 'v1.1x · Rév. 34'); // 1.19 ou plus récent
  verif('aucune erreur JavaScript', erreurs, []);
  console.log(`\n${n - ko}/${n} vérifications réussies${ko ? `, ${ko} ÉCHEC(S).` : '.'}  (${Math.round((Date.now() - debut) / 1000)} s)`);
  await b.close(); s.srv.close();
  process.exit(ko ? 1 : 0);
})();
