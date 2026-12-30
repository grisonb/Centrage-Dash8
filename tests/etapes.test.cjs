// v1.14 : fenêtre « Étapes de la mission » (C73 copie du chargement, C74 insertion et numérotation), fenêtres des
// missions (C75, C76, C77), menu (C70, C71, ligne de détail de la mission), synchro des étapes renumérotées entre deux
// iPads sur le FAUX NAS (jamais le vrai). Exemples et trigrammes inventés.
// Lancer : outils/nodew.sh tests/etapes.test.cjs
const { webkit, demarrerServeur, nouvelIpad } = require('./commun.cjs');
const { MDP_TEST } = require('./faux-nas.cjs');
let ko = 0, n = 0;
const verif = (nom, obtenu, attendu) => {
  n++; const ok = JSON.stringify(obtenu) === JSON.stringify(attendu); if (!ok) ko++;
  console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(obtenu)}${ok ? '' : '  (attendu ' + JSON.stringify(attendu) + ')'}`);
};
const vrai = (nom, cond, detail = '') => verif(nom + (detail ? ` [${detail}]` : ''), !!cond, true);
const MID = 'm-essai', FDM = '031/2030';

// trois étapes Pax (MILAN 78) avec des chargements différents, même carburant ; une étape Combi (MILAN 79)
function jeu() {
  const base = (id, vol, trajet, charges, extra = {}) => ({
    id, cree: 1000 + Number(vol), modifie: 2000 + Number(vol), version: 'Pax', indicatif: 'MILAN 78', trajet, vol: String(vol), date: '17/12/26', equipage: '',
    carbu: { dl: 3000, etape: 1500 }, maxJour: {}, charges: { Pax: charges }, bagages: { Pax: {} }, sieges: { Pax: {} },
    cdm: [], conditions: [], si: [], notes: [], prepare: '', approuve: '', clignote: false, fdm: FDM, mission: MID, ...extra,
  });
  return [
    base('e-1', 2, 'LFAA-LFBB', { O82: 2, P82: 1, Q82: 40, O90: 4, Q97: 300, R77: 1 }),
    base('e-2', 3, 'LFBB-LFCC', { O84: 3, O85: 2, Q85: 60, O101: 500, P78: 1 }, { maxJour: { Pax: { zfw: 25000 } }, carbu: { dl: 3000, etape: 1500 } }),
    base('e-3', 4, 'LFCC-LFDD', { O86: 1, P86: 2, Q93: 250, O102: 120, O99: 80, P79: 1 }),
  ];
}

(async () => {
  const s = await demarrerServeur();
  const b = await webkit.launch();
  const erreurs = [];
  const ouvrirIpad = async (ip) => {
    const ctx = await nouvelIpad(b, s, ip);
    const p = await ctx.newPage();
    p.on('pageerror', e => erreurs.push(e.message));
    p.on('dialog', d => d.accept());
    await p.goto(s.url); await p.waitForFunction(() => window.__app);
    return p;
  };
  const p = await ouvrirIpad('ipad-E');
  const charger = async (etapes, courant = 'e-2', reglages = null) => {
    await p.evaluate(([t, c, mid, fdm, r]) => {
      localStorage.setItem('centrage-dash8.missions', JSON.stringify([{ id: mid, nom: '', fdm, cree: 1 }]));
      localStorage.setItem('centrage-dash8.centrages', JSON.stringify(t));
      localStorage.setItem('centrage-dash8.courant', c);
      if (r) localStorage.setItem('centrage-dash8.synchro', JSON.stringify(r));
    }, [etapes, courant, MID, FDM, reglages]);
    await p.reload(); await p.waitForFunction(() => window.__app);
  };
  const etat = () => p.evaluate(() => window.__app.etat());
  const etapes = () => p.evaluate(() => JSON.parse(localStorage.getItem('centrage-dash8.centrages') || '[]'));
  const lire = async id => (await etapes()).find(x => x.id === id);
  const position = () => p.textContent('#btn-liste');
  const fenetre = async () => { await p.click('#btn-liste'); await p.locator('#l-liste').waitFor(); };
  const ouvrirEtape = async id => { await fenetre(); await p.click(`#l-liste [data-ouvrir="${id}"]`); };
  const toast = () => p.textContent('#toast');
  const ordre = async () => (await etapes()).filter(x => x.mission === MID).sort((x, y) => Number(x.vol) - Number(y.vol)).map(x => `${x.vol}:${x.id.startsWith('e-') ? x.id : 'neuve'}`);
  const calc = () => p.evaluate(() => window.__app.calcul().c);
  const SANS_CHARGE = ['charges', 'bagages', 'sieges', 'psc', 'modifie', 'sync', 'ordreSieges', 'modifVersion']; // modifVersion (v1.17, C95) : date de modification, pas du contenu
  const trie = o => Object.fromEntries(Object.entries(o || {}).sort());
  const reste = x => { const c = { ...x }; for (const k of SANS_CHARGE) delete c[k]; return c; };

  console.log('— C74 : n° d\'étape = n° de vol');
  await charger(jeu());
  verif('« Étape 3 / 4 » : n° de l\'étape ouverte / n° de la dernière (1re étape = n° 2)', await position(), 'Étape 3 / 4');
  await p.click('#et-prec'); verif('flèche gauche : étape 2', await position(), 'Étape 2 / 4');
  await p.click('#et-suiv'); await p.click('#et-suiv'); verif('flèche droite : étape 4', await position(), 'Étape 4 / 4');
  const feuilleVol = await p.evaluate(async () => { const { saisiesFeuille } = await import('./js/etat.js'); return saisiesFeuille(window.__app.etat()).M4; });
  verif('la Feuille imprime le n° de vol de l\'étape (case M4)', feuilleVol, '4');
  await p.click('#et-prec');

  console.log('— Fenêtre « Étapes de la mission »');
  await fenetre();
  verif('titre et sous-titre', [await p.textContent('#fenetre h2'), await p.textContent('#l-sous')], ['Étapes de la mission', 'FDM 031/2030 · étape ouverte : 3 · 1re étape = n° 2 (vol 2)']);
  verif('étapes dans l\'ordre, n° + trajet + vol', await p.$$eval('#l-liste .etape-l', t => t.map(x => x.querySelector('.n-l').textContent + ' ' + x.querySelector('.t-l').textContent)), ['2 LFAA-LFBB · vol 2', '3 LFBB-LFCC · vol 3', '4 LFCC-LFDD · vol 4']);
  verif('étape ouverte en vert, sans Ouvrir, Supprimer grisé', await p.$eval('#l-liste .etape-l.actuelle', x => [x.dataset.id, !!x.querySelector('[data-ouvrir]'), x.querySelector('[data-suppr]').disabled, getComputedStyle(x).backgroundColor]), ['e-2', false, true, 'rgb(227, 246, 232)']);
  // v1.25 (C132) : plus de ligne « Insérer une étape ici » après la dernière étape (doublon de « Nouvelle Étape »)
  verif('« ⊕ Insérer une étape ici » avant la 1re et entre les étapes (plus à la fin)', await p.locator('#l-liste [data-inserer]').count(), 3);
  verif('copie : une case par autre étape (n° + trajet), l\'étape ouverte en pointillés « ici » (pas choisissable)', await p.$$eval('#l-copie .copie-bt', t => t.map(x => [x.textContent, x.disabled, getComputedStyle(x).borderTopStyle])), [['2LFAA-LFBB', false, 'solid'], ['3ici', true, 'dashed'], ['4LFCC-LFDD', false, 'solid']]);
  verif('titre de la copie', await p.textContent('#l-copie .copie-titre'), 'Copier dans l\'étape 3 le chargement de l\'étape :');
  verif('« Copier » grisé tant qu\'aucune étape n\'est choisie', await p.$eval('#l-copier', x => x.disabled), true);
  await p.screenshot({ path: 'tests/sorties/etapes-fenetre.png' });

  console.log('— C73 : copie du chargement');
  const av = await lire('e-2');
  await p.click('#l-copie [data-copie="e-1"]');
  verif('étape choisie mise en avant, Copier actif', [await p.$eval('#l-copie [data-copie="e-1"]', x => x.classList.contains('choisi')), await p.$eval('#l-copier', x => x.disabled)], [true, false]);
  await p.click('#l-copier');
  verif('confirmation', await p.textContent('#fenetre .msg-mission'), 'Remplacer le chargement de l\'étape 3 par celui de l\'étape 2 ?');
  vrai('résumé du chargement copié', (await p.textContent('#fenetre .resume-copie')).startsWith('6 adultes'), await p.textContent('#fenetre .resume-copie'));
  verif('boutons : « Oui, copier » et « Annuler » rouge', await p.$$eval('#fenetre .actions button', t => t.map(x => [x.textContent, getComputedStyle(x).backgroundColor])), [['Oui, copier', await p.$eval('#cp-oui', x => getComputedStyle(x).backgroundColor)], ['Annuler', 'rgb(211, 47, 47)']]);
  await p.click('#cp-non');
  verif('Annuler : retour à la liste, rien ne change', [await p.textContent('#fenetre h2'), JSON.stringify(reste(await lire('e-2'))) === JSON.stringify(reste(av)), JSON.stringify((await lire('e-2')).charges) === JSON.stringify(av.charges)], ['Étapes de la mission', true, true]);
  await p.click('#l-f');

  // toutes les paires d'étapes : la charge est copiée telle quelle, rien d'autre ne change
  for (const [de, vers] of [['e-1', 'e-2'], ['e-1', 'e-3'], ['e-2', 'e-1'], ['e-2', 'e-3'], ['e-3', 'e-1'], ['e-3', 'e-2']]) {
    await charger(jeu(), vers);
    const src = await lire(de), avant = await lire(vers);
    await fenetre(); await p.click(`#l-copie [data-copie="${de}"]`); await p.click('#l-copier'); await p.click('#cp-oui');
    const apres = await lire(vers);
    verif(`copie ${de} → ${vers} : charge identique, carburant / max du jour / trajet / vol / date / avion / version inchangés`,
      [JSON.stringify(trie(apres.charges.Pax)) === JSON.stringify(trie(src.charges.Pax)), JSON.stringify(reste(apres)) === JSON.stringify(reste(avant)), JSON.stringify((await lire(de)).charges) === JSON.stringify(src.charges)], [true, true, true]);
  }
  // mêmes calculs que l'étape source pour le chargement (même carburant, mêmes max)
  await charger(jeu(), 'e-1'); const c1 = await calc();
  await ouvrirEtape('e-3'); await fenetre(); await p.click('#l-copie [data-copie="e-1"]'); await p.click('#l-copier'); await p.click('#cp-oui');
  const c3 = await calc(), diff = Object.keys(c1).filter(k => JSON.stringify(c1[k]) !== JSON.stringify(c3[k]) && !/^(B4|M4)$/.test(k));
  verif('mêmes calculs que l\'étape source (même carburant) : aucune case calculée différente', diff, []);
  verif('message de copie', await toast(), 'Chargement de l\'étape 2 copié.');
  verif('enregistrée comme une modification normale (à envoyer : pastille orange)', await p.$eval('#pastille-sync', x => x.className), 'pastille-sync orange');

  console.log('— C73 : avion ou version différents');
  const t4 = jeu();
  t4.push({ ...t4[0], id: 'e-4', vol: '5', trajet: 'LFDD-LFEE', indicatif: 'MILAN 79', version: 'Combi', charges: { Combi: { O85: 1 } }, bagages: { Combi: {} }, sieges: { Combi: {} }, cree: 1005, modifie: 2005 });
  t4[0].charges.Pax = { O82: 2, O83: 4, O92: 3, Q97: 300, R77: 1, O101: 200 };
  await charger(t4, 'e-4');
  const avC = await lire('e-4');
  await fenetre(); await p.click('#l-copie [data-copie="e-1"]'); await p.click('#l-copier');
  vrai('la confirmation signale avion et version différents', (await p.textContent('#fenetre .note-copie')).includes('Pax') && (await p.textContent('#fenetre .note-copie')).includes('Combi'), await p.textContent('#fenetre .note-copie'));
  await p.click('#cp-oui');
  const e4 = await lire('e-4'), msg = await toast();
  // les cases sont copiées dans la case du MÊME rang (Rang 3 de Pax = O82, Rang 3 de Combi = O86)
  verif('Pax → Combi : chaque rang dans le même rang de Combi, le reste listé dans le message', [msg, e4.charges.Combi.O86, e4.charges.Combi.O87], ['Chargement de l\'étape 2 copié, sauf (n\'existe pas en Combi) : Rang 14, Rang 19.', 2, 4]);
  verif('Pax → Combi : ancienne charge remplacée (O85 vidé), avion / version / carburant inchangés', [e4.charges.Combi.O85, e4.indicatif, e4.version, JSON.stringify(e4.carbu)], [undefined, avC.indicatif, avC.version, JSON.stringify(avC.carbu)]);

  console.log('— C74 : insertion');
  await charger(jeu(), 'e-2');
  await fenetre(); await p.click('#l-liste [data-inserer="0"]');
  let e = await etat();
  verif('insérée avant la 1re : elle prend le n° 2, les suivantes +1', await ordre(), ['2:neuve', '3:e-1', '4:e-2', '5:e-3']);
  verif('insérée en tête : charge vide, avion et version de la suivante, pas de trajet, date de la suivante', [Object.keys(e.charges.Pax || {}).length, e.indicatif, e.version, e.trajet, e.date, await position()], [0, 'MILAN 78', 'Pax', '', '17/12/26', 'Étape 2 / 5']);
  await fenetre(); await p.click('#l-liste [data-inserer="2"]'); // entre e-1 (n° 3) et e-2 (n° 4)
  e = await etat();
  verif('insérée au milieu : n° 4, les suivantes +1', await ordre(), ['2:neuve', '3:e-1', '4:neuve', '5:e-2', '6:e-3']);
  verif('insérée au milieu : charge vide, trajet « ARR- » de la précédente', [Object.keys(e.charges.Pax || {}).length, e.trajet, e.vol], [0, 'LFBB-', '4']);
  await fenetre(); await p.click('#l-n'); await p.click('#et-non'); // v1.51 (C186) : « Étape suivante » (avec question) ; v1.25 (C132) : plus de ligne « Insérer » à la fin : ce bouton insère à la fin
  verif('insérée à la fin : n° 7', [await ordre(), (await etat()).trajet, await position()], [['2:neuve', '3:e-1', '4:neuve', '5:e-2', '6:e-3', '7:neuve'], '', 'Étape 7 / 7']);
  const envoyer = (await etapes()).filter(x => x.mission === MID && x.id.startsWith('e-')).every(x => x.modifie > 3000);
  vrai('les étapes renumérotées sont enregistrées comme modifiées (elles partiront à la MAJ)', envoyer);
  // suppression : les suivantes −1
  await fenetre(); await p.click('#l-liste [data-suppr="e-1"]');
  verif('suppression de l\'étape 3 : les suivantes −1', await ordre(), ['2:neuve', '3:neuve', '4:e-2', '5:e-3', '6:neuve']);
  verif('« Étape 6 / 6 »', await position(), 'Étape 6 / 6');
  await p.click('#l-f');
  // changer le vol de la 1re étape renumérote les suivantes
  await charger(jeu(), 'e-1');
  await p.click('#vol'); await p.fill('#vol', ''); await p.type('#vol', '10'); await p.$eval('#vol', x => x.blur());
  verif('vol de la 1re étape → 10 : les suivantes 11, 12', await ordre(), ['10:e-1', '11:e-2', '12:e-3']);
  verif('« Étape 10 / 12 »', await position(), 'Étape 10 / 12');
  // « Étape suivante » : à la fin, n° suivant
  await charger(jeu(), 'e-2');
  await p.click('#btn-liste'); await p.click('#l-n'); await p.click('#et-non');
  verif('« Étape suivante » : ajoutée à la fin avec le n° qui suit la dernière', [await ordre(), (await etat()).trajet], [['2:e-1', '3:e-2', '4:e-3', '5:neuve'], 'LFCC-']);

  console.log('— C75, C76, C77 : fenêtres des missions');
  await charger(jeu(), 'e-2', { tri: 'ABC', mdp: MDP_TEST });
  await p.evaluate(([mid, fdm]) => { const l = [{ id: mid, nom: '', fdm, cree: 1 }]; for (let i = 0; i < 12; i++) l.push({ id: 'm-' + i, nom: 'Mission essai ' + i, fdm: '', cree: 10 + i }); localStorage.setItem('centrage-dash8.missions', JSON.stringify(l)); }, [MID, FDM]);
  await p.reload(); await p.waitForFunction(() => window.__app);
  await p.click('#btn-menu'); await p.waitForTimeout(250);
  verif('menu : ligne de détail de la mission « 3 étapes · trajet · date »', await p.textContent('#m-mission-info'), '3 étapes · LFAA-LFBB → LFCC-LFDD · 17/12/26');
  verif('C71 mot de passe enregistré : section fermée, « enregistré ✓ »', [await p.isVisible('#m-mdp-corps'), await p.textContent('#m-mdp-etat')], [false, 'enregistré ✓']);
  const mm = await p.evaluate(() => { const r = s => document.querySelector(s).getBoundingClientRect(); return { mdp: r('#sec-mdp'), fermer: r('#m-fermer'), hist: r('#sec-hist') }; });
  vrai('C71 MOT DE PASSE en bas, juste au-dessus de Fermer', mm.mdp.top > mm.hist.bottom && mm.fermer.top - mm.mdp.bottom >= 0 && mm.fermer.top - mm.mdp.bottom <= 16, JSON.stringify([mm.mdp.bottom, mm.fermer.top]));
  await p.screenshot({ path: 'tests/sorties/menu-ferme.png' });
  await p.click('#m-mdp-tete');
  await p.screenshot({ path: 'tests/sorties/menu-mdp-ouvert.png' });
  await p.click('#m-charger'); if (await p.locator('#sv-oui').count()) await p.click('#sv-oui'); /* v1.25 (C131) : Charger Mission ; modifications sauvegardées */
  const fm = await p.evaluate(() => { const f = document.querySelector('#fenetre'), r = f.getBoundingClientRect(), c = getComputedStyle(f), l = document.querySelector('#mi-liste'); return { l: r.left, r: innerWidth - r.right, w: r.width, top: r.top, bas: r.bottom, rayon: parseFloat(c.borderTopLeftRadius), ombre: c.boxShadow !== 'none', voile: !document.querySelector('#voile').hidden, defile: l.scrollHeight > l.clientHeight, page: document.documentElement.scrollHeight <= innerHeight, vh: innerHeight }; });
  vrai('C77 fenêtre centrée, ≈ 600 à 640 points, coins arrondis, ombre, fond assombri, vers le haut', Math.abs(fm.l - fm.r) <= 1 && fm.w >= 600 && fm.w <= 640 && fm.rayon >= 12 && fm.ombre && fm.voile && fm.top <= 60, JSON.stringify(fm));
  vrai('C77 la liste défile DANS la fenêtre, la page ne défile pas', fm.defile && fm.page && fm.bas <= fm.vh, JSON.stringify(fm));
  const bt = await p.evaluate(() => [...document.querySelectorAll('#mi-liste .bt-mi')].slice(0, 3).map(x => { const c = getComputedStyle(x); return [x.textContent, Math.round(x.getBoundingClientRect().height), parseFloat(c.fontSize), Number(c.fontWeight), c.borderTopStyle, c.color]; }));
  vrai('C75 vrais boutons encadrés (≈ 36 points, 15-16 px gras)', bt.every(x => x[1] >= 34 && x[1] <= 38 && x[2] >= 15 && x[2] <= 16 && x[3] >= 700 && x[4] === 'solid'), JSON.stringify(bt));
  const ici = await p.evaluate(mid => { const r = document.querySelector(`#mi-liste [data-mission="${mid}"]`); return { suppr: !!r.querySelector('[data-mi-suppr]'), pastille: getComputedStyle(r.querySelector('.pastille-ouverte')).backgroundColor, h: Math.round(r.querySelector('.pastille-ouverte').getBoundingClientRect().height), nom: parseFloat(getComputedStyle(r.querySelector('.mi-nom')).fontSize), info: parseFloat(getComputedStyle(r.querySelector('.mi-info')).fontSize) }; }, MID);
  verif('C75 mission ouverte : pas de Supprimer, « ouverte » en grosse pastille verte, nom 20 px, détail 14 px', ici, { suppr: false, pastille: 'rgb(26, 158, 74)', h: 32, nom: 20, info: 14 });
  verif('C75 Supprimer en rouge sur les autres', await p.$eval('#mi-liste [data-mi-suppr]', x => getComputedStyle(x).color), 'rgb(196, 22, 28)');
  await p.screenshot({ path: 'tests/sorties/missions-centree.png' });
  await p.click(`#mi-liste [data-mi-renommer="m-0"]`);
  const ren = await p.evaluate(() => { const f = document.querySelector('#fenetre').getBoundingClientRect(), i = document.querySelector('#mr-nom'), r = i.getBoundingClientRect(), lab = i.previousElementSibling.getBoundingClientRect(); return { val: i.value, part: r.width / (f.width - 40), dessus: lab.bottom <= r.top, taille: parseFloat(getComputedStyle(i).fontSize) }; });
  vrai('C76 Renommer : case sur toute la largeur, libellé au-dessus, texte 18 px, nom actuel déjà écrit', ren.val === 'Mission essai 0' && ren.part > 0.97 && ren.dessus && ren.taille === 18, JSON.stringify(ren));
  await p.click('#mr-non'); // retour à « Changer de mission »
  await p.click('#mi-n');
  const nv = await p.evaluate(() => ['#nm-fdm', '#nm-nom'].map(s => { const f = document.querySelector('#fenetre').getBoundingClientRect(), i = document.querySelector(s); return [Math.round(i.getBoundingClientRect().width / (f.width - 40) * 100) / 100, parseFloat(getComputedStyle(i).fontSize)]; }));
  vrai('C76 Nouvelle mission : cases sur toute la largeur, 18 px', nv.every(([pt, t]) => pt > 0.97 && t === 18), JSON.stringify(nv));
  await p.click('#nm-non'); await p.click('#mi-f');

  console.log('— C71 : ouverture d\'office sans mot de passe');
  await p.evaluate(() => localStorage.setItem('centrage-dash8.synchro', JSON.stringify({ tri: 'ABC' })));
  await p.reload(); await p.waitForFunction(() => window.__app);
  await p.click('#btn-menu'); await p.waitForTimeout(250);
  verif('sans mot de passe : section ouverte d\'office, « à saisir » orange, flèche ▾', [await p.isVisible('#m-mdp-corps'), await p.textContent('#m-mdp-etat'), await p.$eval('#m-mdp-etat', x => getComputedStyle(x).color), await p.textContent('#m-mdp-tete .fleche')], [true, 'à saisir', 'rgb(255, 197, 110)', '▾'] /* v1.25 (C130) : orange clair sur le bandeau bleu marine */);
  await p.click('#m-fermer');

  console.log('— Synchro des étapes renumérotées entre deux iPads (faux NAS)');
  const A = p, B = await ouvrirIpad('ipad-F');
  await charger(jeu(), 'e-2', { tri: 'ABC', mdp: MDP_TEST });
  // v1.15 (C88) : Exporter / Importer ; une confirmation éventuelle reçoit « reponse » ; renvoie son texte
  const echP = async (q, bouton, reponse = '#cf-non') => {
    if (await q.locator('#menu').isHidden()) { await q.click('#btn-menu'); await q.waitForTimeout(250); }
    await q.click(bouton);
    await q.waitForFunction(() => !document.querySelector('#m-exporter').disabled || !!document.querySelector('#cf-oui'));
    let t = null;
    if (await q.locator('#cf-oui').count()) { t = await q.textContent('#cf-texte'); await q.click(reponse); await q.waitForFunction(() => !document.querySelector('#m-exporter').disabled); }
    await q.click('#m-fermer');
    return t;
  };
  const exporterP = (q, r) => echP(q, '#m-exporter', r), importerP = (q, r) => echP(q, '#m-importer', r);
  await exporterP(A);
  await B.evaluate(([mid, fdm]) => { localStorage.setItem('centrage-dash8.missions', JSON.stringify([{ id: 'm-b', nom: '', fdm, cree: 1 }])); localStorage.setItem('centrage-dash8.synchro', JSON.stringify({ tri: 'XYZ', mdp: 'essai-equipe-2030' })); }, [MID, FDM]);
  await B.reload(); await B.waitForFunction(() => window.__app);
  await importerP(B);
  const volsB = () => B.evaluate(() => JSON.parse(localStorage.getItem('centrage-dash8.centrages')).filter(x => x.id.startsWith('e-')).sort((x, y) => (x.id < y.id ? -1 : 1)).map(x => x.id + ':' + x.vol));
  verif('B importe les 3 étapes', await volsB(), ['e-1:2', 'e-2:3', 'e-3:4']);
  await fenetre(); await A.click('#l-liste [data-inserer="0"]');
  await exporterP(A);
  verif('A exporte toute la mission : la nouvelle étape et les 3 étapes renumérotées', await toast(), 'Mission exportée : 4 étapes.');
  await importerP(B);
  verif('B importe la nouvelle numérotation', await volsB(), ['e-1:3', 'e-2:4', 'e-3:5']);
  await B.click('#btn-liste'); await B.locator('#l-liste').waitFor();
  verif('B : 4 étapes, n° 2 à 5 dans l\'ordre', await B.$$eval('#l-liste .n-l', t => t.map(x => x.textContent)), ['2', '3', '4', '5']);
  await B.click('#l-f');
  // risque : B modifie une étape (ancienne numérotation) sans exporter, pendant que A renumérote et exporte
  await B.click('[data-k="siege:0:0"]');
  await fenetre(); await A.click('#l-liste [data-inserer="1"]'); await exporterP(A); // A insère encore : e-3 passe au n° 6
  const qB = await exporterP(B, '#cf-non');
  vrai('B exporte : confirmation « ABC a exporté … Remplacer sa version par la tienne ? » (Annuler)', /^ABC a exporté à \d\d:\d\d après ton dernier import\./.test(qB || ''), qB);
  verif('Annuler : la mission du NAS garde la numérotation de A', await volsB(), ['e-1:3', 'e-2:4', 'e-3:5']);
  const qB2 = await importerP(B, '#cf-oui');
  verif('B importe : confirmation de perte, puis la bonne numérotation', [qB2, await volsB()], ['Tes modifications depuis ton dernier export seront perdues. Importer quand même ?', ['e-1:4', 'e-2:5', 'e-3:6']]);

  verif('aucune erreur JavaScript', erreurs, []);
  console.log(`\n${n - ko}/${n} vérifications réussies${ko ? `, ${ko} ÉCHEC(S).` : '.'}`);
  await b.close(); s.srv.close();
  process.exit(ko ? 1 : 0);
})();
