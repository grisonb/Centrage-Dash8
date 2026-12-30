// v1.41 (C173) : PSC placés à l'import depuis Suivi, selon la version et les passagers. Faux NAS seulement, données inventées.
// Lancer : outils/nodew.sh tests/v141.test.cjs [--captures]
const fs = require('node:fs'), path = require('node:path');
const { webkit, demarrerServeur, nouvelIpad, RACINE } = require('./commun.cjs');
const { fauxSuivi, fiche, MDP_SUIVI } = require('./faux-suivi.cjs');
const CAPT = process.argv.includes('--captures') ? path.join(RACINE, 'donnees-privees', 'captures-c173') : null;
let n = 0, ko = 0;
const verif = (nom, o, a) => { n++; const ok = JSON.stringify(o) === JSON.stringify(a); if (!ok) ko++; console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(o)}${ok ? '' : `  (attendu ${JSON.stringify(a)})`}`); };
(async () => {
  if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
  const b = await webkit.launch(), erreurs = [];
  const F = (psc, pax, plus = {}) => fiche('f1', 1, 'LFAA', 'LFBB', { paxBase: psc, pax, ...plus });
  const ouvrir = async (fiches, { version = 'Pax', avion = 'MILAN 79', options = {} } = {}) => {
    const s = await demarrerServeur(); s.etat.suivi = fauxSuivi(fiches);
    const c = await nouvelIpad(b, s, 'ipad', options), p = await c.newPage(); p.on('pageerror', e => erreurs.push(e.message)); p.on('dialog', d => d.accept());
    await p.goto(s.url); await p.waitForFunction(() => window.__app);
    await p.selectOption('#indicatif', avion);
    if (version !== 'Pax') await p.click(`[data-version="${version}"]`);
    const o = { s, p, premier: true, mettre: (...a) => s.etat.suivi.mettre(F(...a)) };
    // places occupées : js, av, arr, et sièges du 1er rang ; + somme de toutes les charges (nombre de cases remplies)
    o.places = () => p.evaluate(async () => {
      const { DEF } = await import('./js/etat.js'), e = window.__app.etat(), d = DEF[e.version], ch = e.charges[e.version] || {}, r = [];
      if (ch[d.co.A]) r.push('js'); if (ch[d.co.E]) r.push('jsE');
      for (const s of d.stewards) if (ch[s.cle]) r.push(s.pos);
      const rg = d.rangs[0], t = rg && (((e.sieges || {})[e.version] || {})[rg.B] || []);
      if (t) t.forEach((x, j) => { if (x) r.push(`r1.${j}${x}`); });
      return r.join(' ');
    });
    o.importer = async (faire = true, photo = null) => {
      await p.click('#btn-menu'); if (o.premier) { await p.fill('#m-fdm', '9122030'); await p.locator('#m-fdm').blur(); }
      await p.locator('#m-suivi').dispatchEvent('click'); if (o.premier) { await p.fill('#sv-mdp', MDP_SUIVI); await p.click('#sv-ok'); o.premier = false; }
      await p.waitForSelector('#sv-tete');
      if (photo && CAPT) await p.screenshot({ path: path.join(CAPT, photo + '.png') });
      const t = await p.evaluate(() => { const x = document.querySelector('.sv-psc'); return x ? x.textContent.replace(/\s/g, ' ') : ''; });
      const oui = await p.locator('#sv-oui').count();
      if (faire && oui) { await p.click('#sv-oui'); await p.waitForFunction(() => document.querySelector('#menu').hidden); } else { await p.click('#sv-non'); await p.click('#m-fermer'); }
      o.utile = !!oui; return t;
    };
    o.toucher = async k => { await p.click(`[data-k="${k}"]`); await p.waitForTimeout(120); };
    o.saisies = () => p.evaluate(() => window.__app.saisies());
    o.ligne = () => p.evaluate(() => { const z = document.querySelector('#suivi-info'); return z.hidden ? null : z.querySelector('.si-txt').textContent.replace(/\s/g, ' '); });
    o.fin = () => { s.srv.close(); return c.close(); };
    return o;
  };
  const taches = [];
  const T = f => taches.push(f);

  // ---- tableau, version Pax
  for (const [psc, pax, attendu, texte] of [
    ['1', '14', 'av', '1 PSC → siège steward avant'], ['1', '', 'js', '1 PSC → jump seat'], ['1', '0', 'js', '1 PSC → jump seat'],
    ['2', '14', 'av arr', '2 PSC → sièges steward avant et arrière'], ['2', '', 'r1.1A r1.2A', '2 PSC → 1er rang, de chaque côté de l\'allée'],
    ['0', '14', '', ''], ['0', '', '', ''], [undefined, '', 'r1.1A r1.2A', '2 PSC (« 2 + » de base dans Suivi) → 1er rang, de chaque côté de l\'allée']]) T(async () => {
    const o = await ouvrir([F(psc, pax)]), H11 = await o.p.evaluate(() => window.__app.calcul().c.H35);
    const t = await o.importer(true, `resume-${psc ?? 'base'}psc-${pax || 'sans'}pax`);
    verif(`Pax, ${psc ?? '« 2 + » de base'} PSC, pax « ${pax} »`, [t, await o.places()], [texte, attendu]);
    verif('… masse : 85 kg par PSC, rien d\'autre', await o.p.evaluate(h => window.__app.calcul().c.H35 - h, H11), attendu ? attendu.split(' ').length * 85 : 0);
    if (CAPT) { await o.p.waitForTimeout(5200); await o.p.screenshot({ path: path.join(CAPT, `ecran-${psc ?? 'base'}psc-${pax || 'sans'}pax.png`) }); }
    if (psc === '2') { // même saisie qu'au doigt : même calcul
      const auto = await o.saisies(), m = await ouvrir([F('0', pax)]); await m.importer();
      for (const k of pax ? ['steward:P78', 'steward:P79'] : ['siege:0:1', 'siege:0:2']) await m.toucher(k);
      verif('… mêmes cases qu\'au doigt', auto, await m.saisies()); await m.fin();
      verif('… ligne « Suivi » inchangée, PSC pas comptés comme passagers', await o.ligne(), pax ? 'Suivi : 14 pax · fret 290 kg' : 'Suivi : fret 290 kg');
    }
    await o.fin();
  });

  // ---- chaque version : 1 et 2 PSC, avec et sans pax
  const MAX1 = 'Suivi : 2 PSC, cette version n\'en prend qu\'un', un = (p, m) => `1 PSC → ${p}${m ? ` · ${MAX1}` : ''}`;
  const AV = 'siège steward avant', JS = 'jump seat', zero = k => `Suivi : ${k} PSC, cette version n'en prend aucun`;
  const combi = [['av', un(AV)], ['js', un(JS)], ['av', un(AV, 1)], ['js', un(JS, 1)]];
  const table = { 'Pax +Tank': [['av', un(AV)], ['js', un(JS)], ['av arr', '2 PSC → sièges steward avant et arrière'], ['r1.1A r1.2A', '2 PSC → 1er rang, de chaque côté de l\'allée']],
    ECA: combi, Combi: combi, 'Combi + Tank': combi, Fret: [['js', un(JS)], ['js', un(JS)], ['js', un(JS, 1)], ['js', un(JS, 1)]], ABE: [['', zero(1)], ['', zero(1)], ['', zero(2)], ['', zero(2)]] };
  for (const [version, att] of Object.entries(table)) T(async () => {
    for (const [i, [psc, pax]] of [['1', '14'], ['1', ''], ['2', '14'], ['2', '']].entries()) {
      const o = await ouvrir([F(psc, pax)], { version }); const t = await o.importer(true, i === 2 ? `resume-${version.replace(/\W/g, '')}` : null);
      verif(`${version}, ${psc} PSC, pax « ${pax} »`, [await o.places(), t], att[i]); await o.fin();
    }
  });
  T(async () => { for (const avion of ['MILAN 73', 'MILAN 75']) { const o = await ouvrir([F('2', '14')], { avion }); await o.importer(); verif(`${avion} (Pax)`, await o.places(), 'av arr'); await o.fin(); } });

  // ---- réimport : les PSC suivent Suivi
  T(async () => {
    const o = await ouvrir([F('2', '')]); await o.importer();
    verif('réimport sans changement', [await o.importer(), o.utile, await o.places()], ['2 PSC déjà en place : 1er rang, de chaque côté de l\'allée', false, 'r1.1A r1.2A']);
    o.mettre('2', '14'); verif('pax 0 → 14 : annoncé puis déplacés', [await o.importer(true, 'resume-deplacement'), await o.places()], ['2 PSC → sièges steward avant et arrière · libéré : 1er rang, de chaque côté de l\'allée', 'av arr']);
    o.mettre('1', '14'); verif('2 → 1 PSC', [await o.importer(), await o.places()], ['1 PSC déjà en place : siège steward avant · libéré : siège steward arrière', 'av']);
    o.mettre('1', ''); verif('Annuler : rien ne bouge', [await o.importer(false), await o.places()], ['1 PSC → jump seat · libéré : siège steward avant', 'av']);
    await o.importer(); verif('1 PSC, plus de pax', await o.places(), 'js');
    o.mettre('0', ''); verif('→ 0 PSC', [await o.importer(), await o.places()], ['0 PSC dans Suivi, libéré : jump seat', '']);
    o.mettre('2', '14'); await o.importer(); await o.p.click('[data-version="Pax +Tank"]'); o.mettre('1', '14');
    await o.importer(); verif('après Pax → Pax+Tank : suivent encore', await o.places(), 'av'); await o.fin();
  });
  // ---- réglé à la main
  T(async () => {
    const o = await ouvrir([F('2', '14')]); await o.importer(); await o.toucher('steward:P79');
    verif('PSC arrière enlevé à la main : gardé', [await o.importer(), o.utile, await o.places()], ['2 PSC · PSC réglés à la main ici : laissés tels quels', false, 'av']);
    o.mettre('2', ''); await o.importer(); verif('… même si Suivi change', await o.places(), 'av');
    await o.toucher('steward:P79'); await o.importer(); verif('… même remis en place', await o.places(), 'av arr');
    await o.p.click('#btn-corbeille'); await o.p.click('#cb-charge'); await o.p.waitForTimeout(200); const c = o.p.locator('#fenetre .act.ok, #fenetre #cf-oui'); if (await o.places()) await c.first().click();
    verif('Réinitialiser Chargement : vide', await o.places(), ''); await o.importer(); verif('… puis l\'import place de nouveau', await o.places(), 'r1.1A r1.2A'); await o.fin();
  });
  T(async () => {
    const o = await ouvrir([F('1', '14')]); await o.toucher('steward:P78'); await o.toucher('steward:P78');
    verif('siège réglé à la main (vide) avant l\'import', [await o.importer(true, 'resume-regle-main'), await o.places()], ['1 PSC · siège steward avant réglé à la main : rien n\'y est placé', '']); await o.fin();
  });
  // ---- siège occupé
  T(async () => {
    let o = await ouvrir([F('1', '')]); await o.toucher('co'); verif('jump seat occupé', [await o.importer(true, 'resume-occupe'), await o.places()], ['1 PSC · jump seat déjà occupé : rien n\'y est placé', 'js']); await o.fin();
    o = await ouvrir([F('2', '14')]); await o.toucher('steward:P78'); verif('avant occupé, arrière libre', [await o.importer(), await o.places()], ['2 PSC → siège steward arrière · siège steward avant déjà occupé : rien n\'y est placé', 'av arr']); await o.fin();
    o = await ouvrir([F('2', '')]); await o.toucher('steward:P78'); await o.toucher('steward:P79'); verif('PSC déjà mis à la main aux sièges steward : pas comptés deux fois', [await o.importer(), await o.places()], ['2 PSC · sièges steward avant et arrière déjà occupés : aucun autre PSC placé', 'av arr']); await o.fin();
    o = await ouvrir([F('2', '')]);
    await o.p.evaluate(async () => { const { DEF } = await import('./js/etat.js'), e = window.__app.etat(), rg = DEF.Pax.rangs[0], k = 'centrage-dash8.centrages'; e.charges.Pax = { [rg.B]: 100 }; e.sieges = { Pax: { [rg.B]: ['C', 'C', '', ''] } }; e.trajet = 'LFAA-LFBB'; e.vol = '1'; localStorage.setItem(k, JSON.stringify([e])); });
    await o.p.reload(); await o.p.waitForFunction(() => window.__app);
    const av = await o.saisies(); await o.importer(); const ap = await o.saisies(); for (const x of [av, ap]) { delete x.H13; delete x.AI9; }
    verif('1er rang chargé en cargo (2 sièges) : cargo intact, rien placé', ap, av); await o.fin();
  });
  // ---- écart, copie d'étape, changement de version
  T(async () => {
    const o = await ouvrir([F('2', '0'), fiche('f2', 2, 'LFBB', 'LFCC', { paxBase: '1', pax: '14' })]); await o.importer();
    await o.toucher('siege:3:0'); verif('PSC au 1er rang + 1 passager : 1 passager compté', await o.ligne(), 'Suivi : ≠ 0 pax · ≠ fret 290 kg');
    await o.toucher('siege:3:0'); await o.toucher('siege:3:0'); verif('… passager enlevé : pas d\'écart dû aux PSC', await o.ligne(), 'Suivi : 0 pax · fret 290 kg');
    await o.p.click('#et-suiv'); verif('étape 2 : la sienne', await o.places(), 'av');
    await o.p.click('[data-version="ECA"]'); await o.p.click('#et-prec'); await o.p.click('#et-suiv');
    verif('version changée après l\'import : gardée en revenant sur l\'étape', await o.p.evaluate(() => window.__app.etat().version), 'ECA');
    await o.importer(); verif('… et le réimport y place le PSC', await o.places(), 'av');
    await o.p.click('#et-prec'); await o.p.click('#btn-liste'); await o.p.click('#l-n'); await o.p.click('#et-oui'); verif('Étape suivante avec copie : PSC copiés', await o.places(), 'r1.1A r1.2A');
    o.s.etat.suivi.mettre(fiche('f3', 3, 'LFBB', 'LFDD', { paxBase: '2', pax: '14' })); await o.importer(); verif('… et déplacés (pas en double) par l\'import de cette étape', [await o.places(), await o.p.inputValue('#trajet')], ['av arr', 'LFBB-LFDD']); await o.fin();
  });
  // ---- C174 : changement de version après l'import : PSC replacés tout seuls, hors ligne
  const REGLE = (v, psc, pax) => { // écrite à part de l'appli
    const k = +psc, grand = v === 'Pax' || v === 'Pax +Tank';
    if (!k || v === 'ABE') return ''; if (v === 'Fret') return 'js';
    if (grand && k === 2) return pax ? 'av arr' : 'r1.1A r1.2A';
    return pax ? 'av' : 'js';
  };
  const V7 = ['Pax', 'Pax +Tank', 'Fret', 'Combi', 'Combi + Tank', 'ECA', 'ABE'];
  const chemin = []; { // parcours qui passe une fois par chacun des 42 passages d'une version à une autre
    const reste = Object.fromEntries(V7.map(v => [v, V7.filter(x => x !== v)])), pile = ['Pax'], sortie = [];
    while (pile.length) { const v = pile.at(-1); if (reste[v].length) pile.push(reste[v].pop()); else sortie.push(pile.pop()); }
    chemin.push(...sortie.reverse());
  }
  for (const psc of ['0', '1', '2']) for (const pax of ['14', '']) T(async () => {
    const o = await ouvrir([F(psc, pax)]); await o.importer(); await o.p.context().setOffline(true);
    const appels = o.s.etat.suivi.appels.length, faux = [], messages = [];
    for (let i = 1; i < chemin.length; i++) {
      const v = chemin[i];
      await o.p.evaluate(() => { document.querySelector('#toast').textContent = ''; }); await o.p.click(`[data-version="${v}"]`);
      const vu = await o.places(), msg = await o.p.textContent('#toast');
      if (vu !== REGLE(v, psc, pax)) faux.push([chemin[i - 1], v, vu]);
      const max = v === 'ABE' ? 0 : v.startsWith('Pax') ? 2 : 1, att = +psc > max ? `Suivi : ${psc} PSC, cette version n'en prend ${max ? 'qu\'un' : 'aucun'}` : null;
      if (att ? !msg.includes(att) : msg.includes('PSC')) messages.push([chemin[i - 1], v, msg]);
      if (CAPT && psc === '2' && pax && i === chemin.indexOf('ECA')) await o.p.screenshot({ path: path.join(CAPT, 'version-ECA-message.png') });
    }
    verif(`${psc} PSC, pax « ${pax} » : ${chemin.length - 1} passages de version, places et messages`, [chemin.length - 1, faux, messages, o.s.etat.suivi.appels.length - appels], [42, [], [], 0]);
    await o.fin();
  });
  T(async () => {
    const o = await ouvrir([F('2', '14')]), v = x => o.p.click(`[data-version="${x}"]`); await o.importer();
    await o.toucher('siege:3:0'); await o.toucher('co'); const pax = await o.saisies();
    await v('ECA'); verif('passager et jump seat occupés au doigt en Pax → ECA : PSC placé, rien d\'autre repris', await o.places(), 'av');
    await v('Pax'); verif('retour en Pax : même chargement', await o.saisies(), pax);
    await v('ECA'); o.mettre('1', ''); await o.importer(); verif('réimport en ECA (1 PSC, sans pax)', await o.places(), 'js');
    await v('Fret'); verif('… puis Fret', await o.places(), 'js'); await o.fin();
  });
  T(async () => {
    let o = await ouvrir([F('2', '14')]), v = x => o.p.click(`[data-version="${x}"]`); await o.importer(); await o.toucher('steward:P79');
    await v('ECA'); verif('PSC touché à la main en Pax → ECA : rien de placé (comme avant)', await o.places(), '');
    await v('Fret'); verif('… → Fret : rien non plus', await o.places(), ''); await v('Pax'); verif('… retour en Pax : gardé comme réglé', await o.places(), 'av');
    await v('Pax +Tank'); verif('… → Pax+Tank : repris tel quel', await o.places(), 'av'); await o.fin();
    o = await ouvrir([F('2', '14')]); await o.importer(); await v('ECA'); await o.toucher('steward:P81'); await v('Fret'); verif('touché en ECA → Fret : rien', await o.places(), '');
    await v('Pax'); verif('… Pax garde les siens', await o.places(), 'av arr'); await o.fin();
    o = await ouvrir([F('1', '')]); await o.toucher('co'); await o.toucher('co'); await o.toucher('co'); await o.importer(); await v('ECA'); await v('Fret'); verif('jump seat prévu réglé (vide) avant l\'import → ECA → Fret : rien', await o.places(), ''); await o.fin();
    o = await ouvrir([F('2', '14')]); await v('ECA'); verif('sans import : rien', await o.places(), ''); await o.fin();
    o = await ouvrir([F('2', '14')]); await o.importer(); await o.p.click('#btn-corbeille'); await o.p.click('#cb-charge'); await o.p.locator('#fenetre .act.ok, #fenetre #cf-oui').first().click();
    await v('ECA'); verif('Réinitialiser Chargement puis ECA : rien avant un nouvel import', await o.places(), ''); await o.importer(); verif('… import : placé', await o.places(), 'av'); await o.fin();
  });
  // ---- iPad 786 et téléphone : le résumé tient
  T(async () => { for (const [nom, options] of [['ipad-786', { viewport: { width: 1080, height: 786 } }], ['tel-390', { viewport: { width: 390, height: 844 }, isMobile: true }]]) {
    const o = await ouvrir([F('2', '14')], { version: 'ECA', options }); await o.importer(true, `resume-${nom}`); verif(`${nom} : placé, pas de défilement en largeur`, [await o.places(), await o.p.evaluate(() => document.documentElement.scrollWidth > innerWidth)], ['av', false]); await o.fin(); } });

  const file = taches.slice(); // 4 à la fois
  await Promise.all(Array.from({ length: 4 }, async () => { for (let f; (f = file.shift());) await f().catch(e => { ko++; n++; console.log('KO  arrêt : ' + String(e.message).slice(0, 300)); }); }));
  verif('aucune erreur de page', erreurs, []);
  await b.close(); console.log(`\n${n - ko}/${n} vérifications réussies.`); process.exit(ko ? 1 : 0);
})();
