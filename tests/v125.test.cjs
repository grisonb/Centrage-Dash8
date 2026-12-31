// v1.25 : alertes qui clignotent (C126), bandeau des cases rouges supprimé (C127), même taille des masses sur le dessin
// (C128), ligne « marge » au bout de sa barre (C133), « Sans Carburant » (C129), titres du menu (C130), mission « comme
// un document » (C131), fenêtre Étapes (C132). Hors ligne : le NAS est simulé (faux NAS), jamais le vrai.
// Exemples INVENTÉS (trigrammes ABC / XYZ, mot de passe inventé).
// Lancer : outils/nodew.sh tests/v125.test.cjs
const { webkit, demarrerServeur, nouvelIpad } = require('./commun.cjs');
let ko = 0, n = 0;
const verif = (nom, obtenu, attendu) => {
  n++; const ok = JSON.stringify(obtenu) === JSON.stringify(attendu); if (!ok) ko++;
  console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(obtenu)}${ok ? '' : '  (attendu ' + JSON.stringify(attendu) + ')'}`);
};
const vrai = (nom, cond, detail = '') => verif(nom + (detail ? ` [${detail}]` : ''), !!cond, true);
const etape = (id, version, indicatif, ch, maxJour = {}, o = {}) => ({
  id, cree: o.cree || 1, modifie: 2, version, indicatif, trajet: o.trajet || 'LFAA-LFBB', vol: o.vol || '1', date: '20/12/26', equipage: '', carbu: o.carbu || { dl: 5000, etape: 1000 },
  maxJour: { [version]: maxJour }, charges: { [version]: ch }, bagages: {}, sieges: {}, cdm: [], conditions: [], si: [], notes: [], prepare: '', approuve: '', clignote: false,
  fdm: o.fdm || '', mission: o.mission || 'm-a', ordreSieges: 2,
});
const PAX_EX = Object.fromEntries([...Array(15)].map((_, i) => ['O' + (82 + i), 4])); PAX_EX.O101 = 762; // D/L 29 000, ATT 28 000, ZFW 24 000
const TROP = { ...PAX_EX, O97: 4, O102: 300 };                                                            // D/L 29 640 : au-dessus de la max du jour
const NOMS = ['Décollage', 'Atterrissage', 'Sans Carburant'];

(async () => {
  const debut = Date.now();
  const s = await demarrerServeur();
  const b = await webkit.launch();
  const erreurs = [];
  const ctx = await nouvelIpad(b, s, 'ipad-v125');
  const p = await ctx.newPage();
  p.on('pageerror', e => erreurs.push(e.message));
  await p.setViewportSize({ width: 1080, height: 810 });
  await p.goto(s.url); await p.waitForFunction(() => window.__app);
  const ecrire = async (missions, etapes, courant, autres = {}) => {
    await p.evaluate(([m, t, c, a]) => {
      localStorage.clear();
      localStorage.setItem('centrage-dash8.missions', JSON.stringify(m)); localStorage.setItem('centrage-dash8.centrages', JSON.stringify(t)); localStorage.setItem('centrage-dash8.courant', c);
      for (const [k, v] of Object.entries(a)) localStorage.setItem(k, JSON.stringify(v));
    }, [missions, etapes, courant, autres]);
    await p.reload(); await p.waitForFunction(() => window.__app); await p.waitForTimeout(120);
  };
  const charger = (e, autres) => ecrire([{ id: 'm-a', nom: 'Essai', fdm: '', cree: 1 }], [e], e.id, autres);
  // animations « alerte » en cours (CSS) : élément → nom de l'animation
  const anims = () => p.evaluate(() => document.getAnimations().filter(a => /^alerte/.test(a.animationName || '')).map(a => {
    const el = a.effect.target, g = el.closest('[data-jauge]');
    return `${g ? g.dataset.jauge + ' ' : ''}${el.id || (el.classList.contains('alerte-dessin') ? 'dessin' : el.className.baseVal ?? el.className).split(' ')[0]}:${a.animationName}`;
  }).sort());
  const proprietes = sel => p.$eval(sel, x => { const c = getComputedStyle(x); return [c.animationName, c.animationDuration, c.animationIterationCount, c.animationDirection, c.animationTimingFunction]; });

  console.log('— C126 : alerte qui clignote lentement');
  await charger(etape('e-1', 'Pax', 'MILAN 80', TROP, { tow: 29000 }));
  const a1 = await anims();
  verif('masse au-dessus de la max du jour : barres et pastilles D/L et ATT, % MAC D/L, Charge Offerte restante', a1,
    ['Atterrissage fill:alerte-pouls', 'Atterrissage pastille:alerte-pastille', 'Décollage fill:alerte-pouls', 'Décollage pastille:alerte-pastille', 'dispo:alerte-dispo', 'mac-dl:alerte-mac'].sort());
  verif('pulsation douce : 1 s dans chaque sens, sans fin, aller-retour', await proprietes('[data-jauge="Décollage"] .fill'), ['alerte-pouls', '1s', 'infinite', 'alternate', 'ease-in-out']);
  verif('Sans Carburant (sous sa max) et % MAC ATT (dans l\'enveloppe) : pas de clignotement', [await proprietes('[data-jauge="Sans Carburant"] .fill').then(x => x[0]), await proprietes('#mac-att').then(x => x[0])], ['none', 'none']);
  const couleurs = await p.evaluate(async () => { const f = document.querySelector('[data-jauge="Décollage"] .fill'), a = f.getAnimations()[0], r = [];
    for (const t of [0, 1000]) { a.pause(); a.currentTime = t; r.push(getComputedStyle(f).opacity); } a.play(); return r; });
  verif('barre : rouge plein (opacité 1) puis rouge pâle (0,32) au bout d\'1 s', couleurs, ['1', '0.32']);
  // pas de redessin de l'avion pendant le clignotement (C91) : aucun changement dans le dessin pendant 2,5 s
  const mutations = await p.evaluate(() => new Promise(ok => { const svg = document.querySelector('#cabine svg'); let k = 0; const o = new MutationObserver(m => { k += m.length; }); o.observe(document.querySelector('#cabine'), { childList: true, subtree: true, attributes: true }); setTimeout(() => { o.disconnect(); ok([k, svg === document.querySelector('#cabine svg')]); }, 2500); }));
  verif('avion jamais redessiné pendant le clignotement (2,5 s)', mutations, [0, true]);
  await p.emulateMedia({ reducedMotion: 'reduce' });
  verif('« Réduire les animations » simulé : le clignotement continue', [await p.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), await anims()], [true, a1]);
  // l'alerte disparaît (carburant au décollage 4 000) : le clignotement s'arrête aussitôt
  await p.click('#v-dl'); for (const t of ['C', '4', '0', '0', '0']) await p.click(`#fenetre .kp button[data-t="${t}"]`); await p.click('#pv-ok'); await p.waitForTimeout(150);
  verif('alerte disparue (carburant 4 000) : plus aucun clignotement', [await p.evaluate(() => window.__app.calcul().c.H39), await anims()], [28640, []]);
  await charger(etape('e-1', 'Pax', 'MILAN 80', PAX_EX, { tow: 29000 }));
  verif('exemple sans alerte (marge 0 kg, vert), « réduire les animations » simulé : aucun clignotement', await anims(), []);
  await p.emulateMedia({ reducedMotion: 'no-preference' });

  console.log('— C127 : bandeau « Cases rouges du tableur » supprimé ; chaque alerte reste visible ailleurs');
  verif('bandeau absent de la page', await p.$('#alertes-tableur'), null);
  // les alertes que le bandeau pouvait afficher (même tri que l'ancien bandeau : pages 1 et 2, sans le tableau de répartition)
  const NOMMEES = ['W8', 'AC8', 'AI8', 'D36', 'D44', 'H35', 'H39', 'H43', 'H31', 'T26'];
  const couverture = async () => p.evaluate(async noms => {
    const { DEF } = await import('./js/etat.js');
    const R = window.__app.calcul(), E = window.__app.etat(), d = DEF[E.version];
    const montrees = [...R.rouges].filter(a => { const r = Number(a.match(/\d+$/)[0]); return noms.includes(a) || (r >= 70 && r < 112) || (r >= 9 && r < 112 && !(r >= 19 && r <= 27) && r !== 50); });
    const svg = document.querySelector('#cabine svg');
    const centre = el => { const x = el.getBBox(); return [x.x + x.width / 2, x.y + x.height / 2]; };
    const cadres = [...svg.querySelectorAll('[stroke="#c4161c"][stroke-width="5"]')];
    const cadreSur = (el, clignote) => { const [cx, cy] = centre(el); return cadres.some(f => { const x = f.getBBox(); return (!clignote || f.classList.contains('alerte-dessin')) && cx >= x.x && cx <= x.x + x.width && cy >= x.y && cy <= x.y + x.height; }); };
    const q = s => document.querySelector(s);
    const ancre = { W8: '#v-zfw.rouge', AC8: '#v-tow.rouge', AI8: '#v-ldw.rouge', D36: '[data-jauge="Sans Carburant"] .mx.alerte', D44: '[data-jauge="Atterrissage"] .mx.alerte',
      H35: '[data-jauge="Sans Carburant"].alerte', H39: '[data-jauge="Décollage"].alerte', H43: '[data-jauge="Atterrissage"].alerte', H31: '#pst-cargo.alerte', T26: '#pst-cargo.alerte' };
    const CPT34 = { 'Pax': 103, 'Pax +Tank': 103, 'Fret': 101 }[E.version];
    return montrees.map(a => {
      const col = a.match(/^[A-Z]+/)[0], r = Number(a.match(/\d+$/)[0]);
      let ou = null, ok = false;
      if (ancre[a]) { ou = ancre[a]; ok = !!q(ou); } else if (r === CPT34) { ou = 'CPT 3 + CPT 4 (dessin, clignote)'; ok = ['cpt3', 'cpt4'].every(id => cadreSur(svg.querySelector(`[data-k="soute:${id}"]`), true)); }
      else if (r >= 70) { /* rang, soute, palette ou soute à retardant du dessin */
        const i = d.rangs.findIndex(x => x.r === r), so = d.soutes.find(x => x.r === r), pa = d.palettes.find(x => x.r === r);
        const el = i >= 0 ? svg.querySelector(`[data-k="rang:${i}"]`) : so ? svg.querySelector(`[data-k="soute:${so.id}"]`) : pa ? svg.querySelector(`[data-k="palette:${pa.cle}"]`) : d.retardant && d.retardant.r === r ? svg.querySelector('[data-k="retardant"]') : null;
        ou = el ? `dessin ${el.dataset.k}` : 'aucune case';
        ok = !!el && ['O', 'P', 'Q', 'S'].includes(col) && cadreSur(el, false);
      } else ou = 'aucun affichage';
      return `${a} → ${ou} : ${ok ? 'visible' : 'NON VISIBLE'}`;
    });
  }, NOMMEES);
  const KEYS = async () => p.evaluate(async () => { const { DEF } = await import('./js/etat.js'); const t = {}; for (const [v, d] of Object.entries(DEF)) t[v] = { so: Object.fromEntries(d.soutes.map(s => [s.id, s.cle])), pal: d.palettes.map(x => x.cle), rangs: d.rangs.map(x => x.A), ret: d.retardant && d.retardant.cle }; return t; });
  const K = await KEYS();
  const so = (v, t) => Object.fromEntries(Object.entries(t).map(([id, x]) => [K[v].so[id], x]));
  const pal = (v, kg, nb = K[v].pal.length) => Object.fromEntries(K[v].pal.slice(0, nb).map(k => [k, kg]));
  const CAS = [
    ['Pax M80', etape('e-1', 'Pax', 'MILAN 80', { ...PAX_EX, O82: 5, ...so('Pax', { pend: 100, galley: 120, cpt2: 300, cpt3: 1800, cpt4: 500 }) }, { zfw: 27000, tow: 30000, ldw: 29000 })],
    ['Pax+Tank M80', etape('e-1', 'Pax +Tank', 'MILAN 80', { O82: 5, O90: 5, ...so('Pax +Tank', { pend: 100, cpt3: 1800, cpt4: 500 }) })],
    ['Fret M80', etape('e-1', 'Fret', 'MILAN 80', { ...pal('Fret', 700), ...so('Fret', { pend: 100, cpt3: 1000, cpt4: 500 }) }, { zfw: 27000 })],
    ['Combi M80', etape('e-1', 'Combi', 'MILAN 80', { O84: 2, O85: 3, ...pal('Combi', 700), ...so('Combi', { pend: 100, cpt1: 300, cpt2: 300, cpt3: 1000, cpt4: 500 }) })],
    ['Combi+Tank M80', etape('e-1', 'Combi + Tank', 'MILAN 80', { O84: 2, ...pal('Combi + Tank', 700), ...so('Combi + Tank', { pend: 100, cpt1: 300, cpt2: 300, cpt3: 1000, cpt4: 500 }) })],
    ['ECA M78', etape('e-1', 'ECA', 'MILAN 78', { O84: 5, ...pal('ECA', 700), ...so('ECA', { pend: 100, cpt3: 1000, cpt4: 500 }) })],
    ['ABE M73', etape('e-1', 'ABE', 'MILAN 73', { [K.ABE.ret]: 10500, ...so('ABE', { pend: 100, cpt3: 1100, cpt4: 500 }) }, { ldw: 28500 })],
  ];
  const vues = new Set();
  for (const [nom, e] of CAS) {
    await charger(e);
    const l = await couverture();
    l.forEach(x => { const [c, , ou] = x.split(' '); vues.add(NOMMEES.includes(c) ? c : `${nom.split(' ')[0]} ${c} → ${x.split('→ ')[1].split(' :')[0]}`); });
    vrai(`${nom} : ${l.length} alertes, toutes visibles ailleurs`, l.length && l.every(x => x.endsWith(': visible')), l.join(' ; '));
  }
  console.log('    alertes rencontrées :\n      ' + [...vues].sort().join('\n      '));
  for (const a of ['W8', 'AC8', 'AI8', 'D44', 'H35', 'H39', 'H43', 'H31', 'T26']) vrai(`alerte ${a} rencontrée dans les cas d'essai`, vues.has(a));
  // total CPT 3 + CPT 4 (pas de case à lui) : cadres CLIGNOTANTS sur CPT 3 et CPT 4, même si l'une des deux est déjà rouge
  await charger(CAS[0][1]);
  verif('Pax : total CPT 3 + CPT 4 au-dessus du max : CPT 3 et CPT 4 encadrées en rouge clignotant', await p.$$eval('#cabine .alerte-dessin', t => t.map(x => [x.closest('[data-k]').dataset.k, getComputedStyle(x).animationName])), [['soute:cpt3', 'alerte-pouls'], ['soute:cpt4', 'alerte-pouls']]);

  console.log('— C128 : même taille de police pour toutes les masses des rangs (et des soutes avant)');
  await charger(etape('e-1', 'Pax', 'MILAN 80', { O90: 0, Q90: 857, Q91: 1000, Q92: 85, Q93: 2300, O99: 7, O98: 1234 }));
  const tailles = await p.evaluate(() => {
    const svg = document.querySelector('#cabine svg'), t = [...svg.querySelectorAll('g.masse text')];
    const essai = document.createElementNS('http://www.w3.org/2000/svg', 'text'); essai.setAttribute('font-weight', '800'); essai.setAttribute('font-size', t[0].getAttribute('font-size')); essai.textContent = '9 999 kg'; svg.appendChild(essai);
    const l = essai.getComputedTextLength(); essai.remove();
    const val = [...svg.querySelectorAll('[data-k="soute:galley"] text, [data-k="soute:cpt2"] text')].filter((x, i) => i % 2 === 1).map(x => x.getAttribute('font-size'));
    return { textes: t.map(x => x.textContent), tailles: [...new Set(t.map(x => x.getAttribute('font-size')))], largeur9999: Math.round(l * 10) / 10, soutesAvant: val };
  });
  verif('masses des rangs (857, 1 000, 85, 2 300 kg) : une seule taille', [tailles.textes.length, tailles.tailles.length], [4, 1]);
  vrai('« 9 999 kg » tient dans la largeur d\'un rang (73 unités, 6 de marge)', tailles.largeur9999 <= 67, `${tailles.largeur9999} unités à la taille ${tailles.tailles[0]}`);
  verif('Galley 1 234 kg et CPT 2 7 kg : même taille de masse', new Set(tailles.soutesAvant).size, 1);

  console.log('— C133 : « marge … · max structurale … » finit au bout de SA barre');
  for (const [w, e] of [[1080, etape('e-1', 'Pax', 'MILAN 80', PAX_EX, { tow: 29000 })], [1080, etape('e-1', 'Pax', 'MILAN 80', TROP, { tow: 27000, ldw: 26000 })], [1366, etape('e-1', 'Pax', 'MILAN 80', PAX_EX, { tow: 29000 })], [1080, etape('e-1', 'ABE', 'MILAN 73', {})]]) {
    await p.setViewportSize({ width: w, height: w === 1080 ? 810 : 1024 }); await charger(e);
    const r = await p.$$eval('#jauges .gauge', t => t.map(g => {
      const gb = g.querySelector('.gb').getBoundingClientRect(), gs = g.querySelector('.gs'), rg = document.createRange(); rg.selectNodeContents(gs);
      const fin = rg.getBoundingClientRect(), lignes = rg.getClientRects();
      return { finTexte: Math.round(fin.right - gb.right), uneLigne: new Set([...lignes].map(x => Math.round(x.top))).size === 1, entier: gs.scrollWidth <= gs.clientWidth + 0.5 && fin.left >= g.getBoundingClientRect().left };
    }));
    vrai(`${w} px ${e.version} ${e.charges[e.version] === TROP ? '(dépassement)' : ''} : fin du texte au bout de chaque barre (±1 px), une ligne, rien de coupé`, r.every(x => Math.abs(x.finTexte) <= 1 && x.uneLigne && x.entier), JSON.stringify(r.map(x => x.finTexte)));
  }
  await p.setViewportSize({ width: 1080, height: 810 });

  console.log('— C129 : « Sans Carburant »');
  await charger(etape('e-1', 'Pax', 'MILAN 80', PAX_EX, { tow: 29000 }));
  const txt = await p.evaluate(() => document.body.innerText);
  verif('écran : « Sans Carburant » (barre, Max conditions du jour), plus jamais « Sans carburant »', [(txt.match(/Sans Carburant/g) || []).length >= 2, /Sans carburant/.test(txt)], [true, false]);
  await p.click('#v-zfw');
  verif('fenêtre de la max du jour : titre', await p.textContent('#fenetre h2'), 'Max Sans Carburant du jour');
  await p.click('#pv-a');
  verif('message hors enveloppe (graphique)', await p.evaluate(async () => { const { controleEnveloppe } = await import('./js/enveloppe.js'); return controleEnveloppe({ poly: [{ x: 10, y: 14000 }, { x: 40, y: 14000 }, { x: 40, y: 30000 }, { x: 10, y: 30000 }], dl: null, att: null, zfw: { x: 25, y: 31000 } })[0].split(' :')[0]; }), 'Sans Carburant');

  console.log('— C130 : titres du menu');
  await p.click('#btn-menu'); await p.waitForTimeout(300);
  const titres = await p.$$eval('#menu .m-sec:not([hidden]) h4, #menu .m-sec:not([hidden]) .m-deroule', t => t.map(x => { const c = getComputedStyle(x); return [x.innerText.replace(/\s+/g, ' ').trim().split(' (')[0], c.backgroundColor, c.color, c.fontWeight, x.matches('h4') ? c.fontSize : getComputedStyle(x.querySelector('.titre')).fontSize]; }));
  verif('titres : nouveaux noms', titres.map(x => x[0].replace(/ à saisir.*| enregistré.*| Rév\. .*/, '')), ['FEUILLE DE CENTRAGE', 'MASSE ET CENTRAGE MISSIONS', 'PARTAGE MASSE ET CENTRAGE MISSION', 'HISTORIQUE DE LA MISSION', 'MOT DE PASSE ▸'.replace(' ▸', '')].map(x => x));
  vrai('tous en bandeau bleu marine plein, texte blanc gras 15 px', titres.every(x => x[1] === 'rgb(19, 41, 75)' && x[2] === 'rgb(255, 255, 255)' && Number(x[3]) >= 700 && x[4] === '15px'), JSON.stringify(titres.map(x => x.slice(1))));
  for (const h of [810, 786]) {
    await p.setViewportSize({ width: 1080, height: h }); await p.waitForTimeout(150);
    verif(`menu à 1080 × ${h} (mot de passe à saisir, section ouverte) : ne défile pas`, await p.$eval('#menu', m => m.scrollHeight - m.clientHeight), 0);
  }
  await p.setViewportSize({ width: 1080, height: 810 });
  await p.click('#m-fermer');

  console.log('— C131 : mission « comme un document »');
  // base 1.24 remplie : 2 missions (3 et 2 étapes), pas de sauvegarde
  const M24 = [{ id: 'm-a', nom: 'Mission A', fdm: '', cree: 1 }, { id: 'm-b', nom: 'Mission B', fdm: '', cree: 2 }];
  const E24 = [
    etape('a1', 'Pax', 'MILAN 80', PAX_EX, { tow: 29000 }, { vol: '1', mission: 'm-a' }), etape('a2', 'Pax', 'MILAN 80', { O82: 2 }, {}, { vol: '2', mission: 'm-a', cree: 2 }),
    etape('a3', 'Fret', 'MILAN 79', { S84: 300 }, {}, { vol: '3', mission: 'm-a', cree: 3 }), etape('b1', 'Combi', 'MILAN 80', { O84: 1 }, {}, { vol: '7', mission: 'm-b' }),
    etape('b2', 'ABE', 'MILAN 73', {}, {}, { vol: '8', mission: 'm-b', cree: 2 }),
  ];
  const sansDates = t => JSON.stringify(t.map(e => { const x = { ...e }; delete x.modifie; return x; }).sort((x, y) => (x.id < y.id ? -1 : 1)));
  await ecrire(M24, E24, 'a1');
  const apres = await p.evaluate(() => ({ e: JSON.parse(localStorage.getItem('centrage-dash8.centrages')), m: JSON.parse(localStorage.getItem('centrage-dash8.missions')), s: JSON.parse(localStorage.getItem('centrage-dash8.sauvegardes') || '{}'), toast: document.querySelector('#toast').hidden ? '' : document.querySelector('#toast').textContent }));
  verif('mise à jour 1.24 → 1.25 : étapes et missions conservées telles quelles', [sansDates(apres.e) === sansDates(E24), JSON.stringify(apres.m) === JSON.stringify(M24)], [true, true]);
  verif('mise à jour : chaque mission considérée comme sauvegardée (sauvegarde créée, 3 et 2 étapes), pas de message de reprise', [Object.keys(apres.s).sort(), apres.s['m-a'].etapes.length, apres.s['m-b'].etapes.length, apres.toast], [['m-a', 'm-b'], 3, 2, '']);
  await p.click('#btn-menu'); await p.waitForTimeout(250);
  verif('menu : 3 boutons, pas de « ● non sauvegardé »', [await p.$$eval('#sec-mission .m-doc button', t => t.map(x => x.textContent)), await p.isVisible('#m-nonsauve'), await p.$('#m-changer-mission')], [['Nouvelle Mission', 'Sauvegarde Mission' /* v1.27 (C139) */, 'Charger Mission'], false, null]);
  await p.click('#m-fermer');
  // une modification : siège du rang 3 touché
  const siege = '[data-k="siege:0:0"]';
  const etatSiege = () => p.$eval(siege, g => g.dataset.etat);
  const avant = await etatSiege();
  await p.click(siege); await p.waitForTimeout(100);
  const modifie = await etatSiege();
  await p.click('#btn-menu'); await p.waitForTimeout(200);
  verif('modification : « ● non sauvegardé » à côté du nom', [avant !== modifie, await p.isVisible('#m-nonsauve'), await p.textContent('#m-nonsauve')], [true, true, 'non sauvegardé']);
  vrai('indicateur sur la même ligne que le nom', await p.evaluate(() => { const a = document.querySelector('#m-mission').getBoundingClientRect(), b = document.querySelector('#m-nonsauve').getBoundingClientRect(); return b.left > a.right && b.top < a.bottom && b.bottom > a.top; }));
  await p.click('#m-fermer');
  // brouillon repris après fermeture de l'appli
  await p.reload(); await p.waitForFunction(() => window.__app); await p.waitForTimeout(100);
  verif('rechargement : brouillon repris + message', [await etatSiege(), await p.textContent('#toast'), await p.isVisible('#toast')], [modifie, 'Modifications non sauvegardées reprises.', true]);
  // Nouvelle Mission : la question ; Annuler
  await p.click('#btn-menu'); await p.waitForTimeout(200); await p.click('#m-nouvelle'); await p.waitForTimeout(150);
  verif('Nouvelle Mission avec modifications : fenêtre « Sauvegarder la mission en cours sur l\'iPad ? »', [await p.textContent('#fenetre h2'), await p.$$eval('#fenetre .actions button', t => t.map(x => x.textContent))], ['Sauvegarder la mission en cours sur l\'iPad ?', ['Sauvegarder', 'Ne pas sauvegarder', 'Annuler']]);
  await p.click('#sv-annuler'); await p.waitForTimeout(100);
  verif('Annuler : rien ne change (même mission, modification gardée)', [await p.isVisible('#fenetre'), await etatSiege(), await p.evaluate(() => window.__app.etat().mission)], [false, modifie, 'm-a']);
  // Ne pas sauvegarder : retour à la dernière sauvegarde, puis fenêtre Nouvelle mission
  await p.click('#btn-menu'); await p.waitForTimeout(200); await p.click('#m-nouvelle'); await p.click('#sv-non'); await p.waitForTimeout(150);
  verif('Ne pas sauvegarder : la mission revient à la dernière sauvegarde, puis « Nouvelle mission »', [await etatSiege(), await p.isVisible('#nm-fdm')], [avant, true]);
  await p.click('#nm-non'); await p.waitForTimeout(100); await p.click('#mi-f');
  // Charger Mission sans modification : pas de question
  await p.click('#btn-menu'); await p.waitForTimeout(200);
  verif('après Ne pas sauvegarder : plus de « non sauvegardé »', await p.isVisible('#m-nonsauve'), false);
  await p.click('#m-charger'); await p.waitForTimeout(150);
  verif('Charger Mission sans modification : liste des missions tout de suite', [await p.textContent('#fenetre h2'), await p.$$eval('#mi-liste [data-mission]', t => t.length)], ['Charger Mission', 2]);
  await p.click('#mi-f');
  await p.click('#btn-menu'); await p.waitForTimeout(200); await p.click('#m-nouvelle'); await p.waitForTimeout(150);
  verif('Nouvelle Mission sans modification : fenêtre Nouvelle mission tout de suite', await p.isVisible('#nm-fdm'), true);
  await p.click('#nm-non'); await p.click('#mi-f');
  // Charger Mission avec modification (étape ajoutée) : Sauvegarder
  await p.click('#btn-liste'); await p.click('#l-n'); await p.click('#et-non'); await p.waitForTimeout(150);
  const nb = () => p.evaluate(() => JSON.parse(localStorage.getItem('centrage-dash8.centrages')).filter(e => e.mission === 'm-a').length);
  verif('étape ajoutée (Étape suivante) : 4 étapes', await nb(), 4);
  await p.click('#btn-menu'); await p.waitForTimeout(200); await p.click('#m-charger'); await p.waitForTimeout(150);
  verif('Charger Mission avec modification : la question', await p.textContent('#fenetre h2'), 'Sauvegarder la mission en cours sur l\'iPad ?');
  await p.click('#sv-oui'); await p.waitForTimeout(150);
  verif('Sauvegarder : sauvegarde à 4 étapes, puis la liste des missions', [await p.evaluate(() => JSON.parse(localStorage.getItem('centrage-dash8.sauvegardes'))['m-a'].etapes.length), await p.textContent('#fenetre h2')], [4, 'Charger Mission']);
  await p.click('#mi-f');
  // Ne pas sauvegarder efface l'étape ajoutée depuis la sauvegarde
  await p.click('#btn-liste'); await p.click('#l-n'); await p.click('#et-non'); await p.waitForTimeout(150);
  await p.click('#btn-menu'); await p.waitForTimeout(200); await p.click('#m-charger'); await p.click('#sv-non'); await p.waitForTimeout(150);
  verif('Ne pas sauvegarder : l\'étape ajoutée depuis disparaît (4 étapes)', [await nb(), await p.evaluate(() => window.__app.etat().mission)], [4, 'm-a']);
  await p.click('#mi-f');
  // Sauvegarde Locale Mission
  await p.click(siege); await p.click('#btn-menu'); await p.waitForTimeout(200);
  const avantSauve = await p.isVisible('#m-nonsauve');
  await p.click('#m-sauver'); await p.waitForTimeout(150);
  verif('Sauvegarde Locale Mission : l\'indicateur disparaît, message', [avantSauve, await p.isVisible('#m-nonsauve'), (await p.textContent('#toast')).startsWith('Mission sauvegardée sur l\'iPad')], [true, false, true]);
  await p.click('#m-fermer');
  // Exporter sauvegarde d'abord (sans n° de FDM : rien n'est envoyé, mais la mission est sauvegardée)
  await p.click(siege); await p.click('#btn-menu'); await p.waitForTimeout(200);
  const appels = s.etat.requetes.length;
  await p.click('#m-exporter'); await p.waitForTimeout(200);
  verif('Exporter (sans n° de FDM) : mission sauvegardée d\'abord, rien envoyé', [await p.isVisible('#m-nonsauve'), s.etat.requetes.slice(appels).some(x => /sync/i.test(x)), s.etat.nas.appels || 0], [false, false, 0]);
  // Exporter (faux NAS, trigramme et mot de passe inventés) : sauvegarde puis envoi
  await p.evaluate(m => localStorage.setItem('centrage-dash8.synchro', JSON.stringify({ tri: 'ABC', mdp: m })), require('./faux-nas.cjs').MDP_TEST);
  await p.fill('#m-fdm', '023/2026'); await p.press('#m-fdm', 'Tab'); await p.waitForTimeout(100);
  await p.click('#m-fermer'); await p.click(siege); await p.click('#btn-menu'); await p.waitForTimeout(200);
  const appelsNas = s.etat.appelsNas;
  await p.click('#m-exporter'); await p.waitForFunction(() => /exportée/.test(document.querySelector('#toast').textContent), null, { timeout: 8000 });
  verif('Exporter : sauvegardé sur l\'iPad puis envoyé (faux NAS)', [await p.isVisible('#m-nonsauve'), s.etat.appelsNas > appelsNas], [false, true]);
  // Importer avec modifications non sauvegardées (donc non exportées) : la question avant import ; Annuler ne change rien
  await p.click('#m-fermer'); await p.click(siege); const avantImport = await etatSiege();
  await p.click('#btn-menu'); await p.waitForTimeout(200); await p.click('#m-importer'); await p.waitForSelector('#cf-texte', { timeout: 8000 });
  verif('Importer avec modifications non sauvegardées : confirmation', [await p.textContent('#fenetre h2'), await p.textContent('#cf-texte')], ['Importer ?', 'Tes modifications depuis ton dernier export seront perdues. Importer quand même ?']);
  await p.click('#cf-non'); await p.waitForTimeout(150);
  verif('Annuler : rien ne change, toujours « non sauvegardé »', [await etatSiege(), await p.isVisible('#m-nonsauve')], [avantImport, true]);
  await p.click('#m-fermer');

  console.log('— C132 : fenêtre « Étapes de la mission »');
  await p.click('#btn-liste'); await p.waitForTimeout(200);
  const l = await p.$$eval('#l-liste > *', t => t.map(x => (x.classList.contains('inserer') ? 'insérer' : 'étape')));
  verif('« Insérer une étape ici » avant la 1re et entre les étapes, plus après la dernière', [l[0], l[l.length - 1], l.filter(x => x === 'insérer').length, l.filter(x => x === 'étape').length], ['insérer', 'étape', 4, 4]);
  verif('« Nouvelle Étape » : contour noir fin (1,5 à 2 px)', await p.$eval('#l-n', x => { const c = getComputedStyle(x), w = parseFloat(c.borderTopWidth); return [x.textContent, w >= 1.5 && w <= 2, c.borderTopStyle, c.borderTopColor]; }), ['Étape suivante', true, 'solid', 'rgb(17, 17, 17)']);
  await p.click('#l-f');

  const VERSION_APPLI = await p.evaluate(async () => (await import('./js/version.js')).VERSION);
  verif('badge de version (= version de l\'appli)', await p.textContent('#rev-titre'), `v${VERSION_APPLI} · Rév. 34`);
  vrai('version de l\'appli plus récente que 1.24', await p.evaluate(async () => { const { VERSION } = await import('./js/version.js'); const n = v => v.split('.').map(Number); const [a, c] = [n(VERSION), n('1.24')]; return (a[0] > c[0] || (a[0] === c[0] && a[1] > c[1])); }));
  verif('service worker à la version de l\'appli', await p.evaluate(async () => (await (await fetch('sw.js')).text()).match(/VERSION = '([\d.]+)'/)[1]), VERSION_APPLI);
  verif('aucun appel au vrai NAS', s.etat.requetes.filter(x => /synology/i.test(x)), []);
  verif('aucune erreur JavaScript', erreurs, []);
  console.log(`\n${n - ko}/${n} vérifications réussies${ko ? `, ${ko} ÉCHEC(S).` : '.'}  (${Math.round((Date.now() - debut) / 1000)} s)`);
  await b.close(); s.srv.close();
  process.exit(ko ? 1 : 0);
})();
