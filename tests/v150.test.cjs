// v1.50 (C184) : mission supprimée puis recréée dans la Fiche : étapes recollées, sans doublon ; version du NAS reprise.
// Fausse Fiche et faux NAS, tout est INVENTÉ, rien ne part sur Internet. Lancer : outils/nodew.sh tests/v150.test.cjs [--captures]
const fs = require('node:fs'), path = require('node:path');
const { webkit, IPAD, RACINE, brancherNas } = require('./commun.cjs');
const { fauxNas, MDP_TEST } = require('./faux-nas.cjs');
const { fiche } = require('./faux-suivi.cjs');
const CAPT = process.argv.includes('--captures') ? path.join(RACINE, 'donnees-privees', 'captures-c184') : null; if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
const SITE = 'https://grisonb.github.io', W = SITE + '/Centrage-Dash8/', FAUSSE = SITE + '/essai/fiche.html', FDM = '023/2026';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const PAGE = `<!DOCTYPE html><meta charset=utf-8><meta name=viewport content="width=device-width"><style>body{margin:0}iframe{border:0;width:100vw;height:100vh;display:block}</style><iframe id=wb></iframe><script>window.recus=[];addEventListener('message',e=>recus.push(e.data));
window.dire=m=>document.getElementById('wb').contentWindow.postMessage(m,'${SITE}');document.getElementById('wb').src='${W}?integre=fiche';</script>`;
let n = 0, ko = 0; const erreurs = [];
const verif = (nom, o, a) => { n++; const ok = JSON.stringify(o) === JSON.stringify(a); if (!ok) ko++; console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(o)}${ok ? '' : `  (attendu ${JSON.stringify(a)})`}`); };
// g : génération des fiches (a : premières, b : recréées, nouveaux id)
const F = (g, i, x = {}) => fiche(g + i, i, 'LFA' + 'ABCD'[i - 1], 'LFA' + 'BCDE'[i - 1], { fdm: FDM, avion: 'M75', config: 'Pax', psc: '', refuelling: false, fuelTOAffiche: 5000 - i * 100, etapeFuelAffiche: 1000, fuelLdgAffiche: 3900 - i * 100, equipage: 'ABC/DEF', ...x });
const G = (g, x = {}) => [1, 2, 3, 4].map(i => F(g, i, x));
const LIBRE = { tri: 'ABC', mdp: MDP_TEST };
async function ouvrir(b, { stock = null, reglages = null, nas = fauxNas(), tel = false, muet = false } = {}) {
  const c = await b.newContext({ ...IPAD, viewport: tel ? { width: 390, height: 760 } : { width: 1080, height: 786 }, isMobile: tel, serviceWorkers: 'block' }); c.__swBloque = true;
  await c.route('**/*', r => {
    const u = new URL(r.request().url()); if (u.href === FAUSSE) return r.fulfill({ contentType: TYPES['.html'], body: PAGE });
    const f = path.join(RACINE, u.pathname.replace(/^\/Centrage-Dash8\//, '') || 'index.html');
    return u.href.startsWith(W) && fs.existsSync(f) ? r.fulfill({ contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) }) : r.abort();
  });
  const s = { etat: { nas, appelsNas: 0, journal: [] } }; await brancherNas(c, s, 'ici');
  if (muet) await c.route(/synology\.me/, () => { s.etat.appelsNas++; }); // jamais de réponse
  await c.addInitScript(([st, r]) => {
    if (location.pathname !== '/Centrage-Dash8/' || localStorage.length) return;
    for (const [k, v] of Object.entries(st || {})) localStorage.setItem(k, v);
    if (r) localStorage.setItem('centrage-dash8.synchro', JSON.stringify({ ...JSON.parse(localStorage.getItem('centrage-dash8.synchro') || '{}'), ...r }));
  }, [stock, reglages]);
  const p = await c.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => erreurs.push(e.message));
  await p.goto(FAUSSE); const w = await (await p.waitForSelector('#wb')).contentFrame(); await w.waitForFunction(() => window.__app);
  const o = { c, p, w, s };
  o.envoyer = (fiches, ouvrirId = null) => p.evaluate(m => window.dire(m), { app: 'fiche', v: 1, type: 'etapes', fdm: FDM, ouvrirId, fiches });
  o.texte = async () => { await w.waitForSelector('#sv-tete'); return (await w.textContent('#fenetre')).replace(/\s+/g, ' '); };
  o.oui = async () => { const t = await o.texte(); await w.click('#sv-oui'); await w.waitForFunction(() => document.querySelector('#fenetre').hidden); await w.waitForTimeout(120); return t; };
  // [n°, terrains, fiche, passagers rang 5, masse décollage, équipage]
  o.etapes = () => w.evaluate(f => { const m = JSON.parse(localStorage['centrage-dash8.missions']).find(x => x.fdm === f); return !m ? null : JSON.parse(localStorage['centrage-dash8.centrages']).filter(e => e.mission === m.id).map(e => [e.vol, e.trajet, e.suivi ? e.suivi.id : null, (e.charges.Pax || {}).O84 || 0, e.carbu.dl, e.equipage]).sort((x, y) => (x[0] + x[2] < y[0] + y[2] ? -1 : 1)); }, FDM);
  o.stock = () => w.evaluate(() => ({ ...localStorage }));
  o.charger = async () => { for (let i = 0; i < 3; i++) await w.click('#et-prec:not([disabled])', { timeout: 300 }).catch(() => {}); for (let i = 1; i <= 4; i++) { await w.evaluate(k => { const e = window.__app.etat(); (e.charges.Pax ??= {}).O84 = k % 4 + 1; }, i); await w.fill('#equipage', i === 2 ? 'XYZ/ABC' : 'ABC/DEF'); await w.locator('#equipage').blur(); if (i < 4) await w.click('#et-suiv'); } };
  o.photo = nom => CAPT && p.screenshot({ path: path.join(CAPT, nom + '.png') });
  o.fin = async () => { envois += s.etat.journal.reduce((a, x) => a + x.envois + (x.revenir ? 1 : 0), 0); await c.close(); };
  return o;
}
let envois = 0;
const attendu = (g, dl = i => 5000 - i * 100) => [1, 2, 3, 4].map(i => [String(i), `LFA${'ABCD'[i - 1]}-LFA${'BCDE'[i - 1]}`, g + i, i % 4 + 1, dl(i), i === 2 ? 'XYZ/ABC' : 'ABC/DEF']);
const nasAvec = (stock, tri = 'XYZ', change = () => {}) => { // un autre iPad (inventé) a exporté ces étapes
  const nas = fauxNas(), m = JSON.parse(stock['centrage-dash8.missions']).find(x => x.fdm === FDM);
  const l = JSON.parse(stock['centrage-dash8.centrages']).filter(e => e.mission === m.id); l.forEach(change);
  nas.exporter = () => nas.repondre('maj', 'POST', JSON.stringify({ fdm: FDM, tri, envois: l.map(({ mission, sync, modifie, ...e }) => ({ id: e.id, base: 0, donnees: { ...e, fdm: FDM, nomMission: '' }, pax: 1, dl: 1 })), connus: {}, revenir: null }), { 'x-centrage-mdp': MDP_TEST }, 'autre');
  nas.exporter(); return nas;
};
(async () => {
  const b = await webkit.launch(), o = await ouvrir(b);
  await o.envoyer(G('a')); await o.oui(); await o.charger(); const base = await o.stock();
  verif('départ : 4 étapes chargées', await o.etapes(), attendu('a'));
  const taches = [
    async () => { // recréée : nouveaux id, carburant de Suivi changé
      await o.envoyer(G('b', { fuelTOAffiche: 4000 }), 'b2'); const t = await o.texte(); await o.photo('recoller'); const avant = await o.etapes(); await o.w.click('#sv-non'); await o.w.waitForTimeout(150);
      verif('résumé avant : « 4 étapes à recoller », aucune à créer ni « plus dans Suivi » ; Annuler ne change rien', [/4 étapes à recoller/.test(t), /à créer|Plus dans Suivi|PSC pas/.test(t), /NAS pas lue : mot de passe/.test(t), JSON.stringify(await o.etapes()) === JSON.stringify(avant)], [true, false, true, true]);
      await o.p.evaluate(() => { window.recus = []; }); await o.w.click('#et-suiv'); await o.w.waitForTimeout(100); verif('Annuler : la Fiche reçoit quand même le nouvel id', await o.p.evaluate(() => window.recus.map(m => m.id)), ['b3']);
      await o.envoyer(G('b', { fuelTOAffiche: 4000 }), 'b2'); await o.oui();
      verif('4 étapes et non 8 : chargement et équipage tapé gardés, carburant non retouché suit', await o.etapes(), attendu('b', () => 4000));
      await o.envoyer(G('b', { fuelTOAffiche: 4000 }), 'b2'); await o.w.waitForTimeout(500); verif('réception suivante : plus rien à faire', await o.w.locator('#sv-tete').count(), 0);
      await o.envoyer([F('b', 1, { fuelTOAffiche: 4000 }), ...[2, 3, 4].map(i => F('b', i, { fuelTOAffiche: 4000, equipage: 'KLM/DEF' }))]); await o.oui(); verif('après recollage : équipage tapé toujours gardé, les autres suivent Suivi', (await o.etapes()).map(e => e[5]), ['ABC/DEF', 'XYZ/ABC', 'KLM/DEF', 'KLM/DEF']);
      verif('sans mot de passe : aucun appel au NAS', o.s.etat.appelsNas, 0); await o.fin(); },
    async () => { // déjà doublée : 4 anciennes chargées + 4 nouvelles sans rien ; puis une nouvelle remplie ici
      const st = { ...base }, l = JSON.parse(st['centrage-dash8.centrages']), neuves = l.filter(e => e.suivi).map(e => ({ ...JSON.parse(JSON.stringify(e)), id: 'n' + e.vol, cree: e.cree + 1e6, charges: {}, sieges: {}, psc: undefined, equipage: 'ABC/DEF', suivi: { ...e.suivi, id: 'b' + e.vol } }));
      neuves.find(e => e.vol === '3').charges = { Pax: { O85: 2 } }; st['centrage-dash8.centrages'] = JSON.stringify([...l, ...neuves]);
      const d = await ouvrir(b, { stock: st }); verif('(mission doublée : 8 étapes)', (await d.etapes()).length, 8);
      await d.envoyer(G('b'), 'b1'); const t = await d.oui(), e = await d.etapes();
      verif('doublée : 3 doublons retirés, chargement gardé ; étape 3 remplie des deux côtés : gardée en double et dite', [/3 doublons à retirer/.test(t), /En double, et les deux étapes ont été remplies/.test(t), e.map(x => [x[0], x[2], x[3]])], [true, true, [['1', 'b1', 2], ['2', 'b2', 3], ['3', 'a3', 4], ['3', 'b3', 0], ['4', 'b4', 1]]]);
      verif('étape ouverte toujours valable', await d.w.evaluate(() => { const x = window.__app.etat(); return [x.vol, x.suivi.id, x.charges.Pax.O84]; }), ['1', 'b1', 2]); await d.fin(); },
    async () => { // ambigu : deux étapes du même vol
      const st = { ...base }, l = JSON.parse(st['centrage-dash8.centrages']), x = l.find(e => e.vol === '2'); st['centrage-dash8.centrages'] = JSON.stringify([...l, { ...x, id: 'z2', suivi: { ...x.suivi, id: 'a9' } }]);
      const d = await ouvrir(b, { stock: st }); await d.envoyer(G('b')); await d.w.waitForSelector('#sv-tete'); await d.photo('ambigu'); const t = await d.oui(), e = await d.etapes();
      verif('ambigu : étape 2 pas recollée, message dès le haut du résumé ; les autres le sont', [/2 étapes en double ou qui se ressemblent : laissées telles quelles/.test(t), /Plusieurs étapes correspondent : rien n'est recollé/.test(t), /3 étapes à recoller/.test(t), e.map(q => q[2])], [true, true, true, ['b1', 'a2', 'a9', 'b2', 'b3', 'b4']]); await d.fin(); },
    async () => { // autre date : pas la même étape
      const d = await ouvrir(b, { stock: base }); await d.envoyer(G('b', { date: '06/03/2030' })); const t = await d.texte();
      verif('autre date : rien n\'est recollé, « plus dans Suivi, gardée ici »', [/recoller/.test(t), (t.match(/Plus dans Suivi : gardée ici/g) || []).length], [false, 4]); await d.fin(); },
    async () => { // pas de mission ici, une version sur le NAS (anciens id)
      const d = await ouvrir(b, { reglages: LIBRE, nas: nasAvec(base) }); await d.envoyer(G('b'), 'b3'); const t = await d.texte(); await d.photo('nas-repris'); await d.oui();
      verif('NAS : téléchargée toute seule puis recollée', [/Version du NAS reprise \(par XYZ, à \d\d:\d\d\)/.test(t), /4 étapes à recoller/.test(t), await d.etapes(), await d.w.evaluate(() => window.__app.etat().suivi.id)], [true, true, attendu('b'), 'b3']);
      verif('NAS : une seule demande, sans envoi', d.s.etat.journal.map(x => [x.action, x.envois]), [['maj', 0]]); await d.fin(); },
    async () => { // mission ici + NAS plus récent (chargement différent)
      const nas = nasAvec(base, 'XYZ', e => { e.charges.Pax.O84 = 4; }), d = await ouvrir(b, { stock: base, reglages: LIBRE, nas }), avant = await d.etapes();
      await d.envoyer(G('a')); await d.w.waitForSelector('#nas-non'); await d.photo('nas-question');
      verif('question du NAS', await d.w.$$eval('.choix-partage button', t => t.map(x => x.textContent.replace(/\d\d:\d\d/, 'hh:mm'))), ['Récupérer celle du NAS (par XYZ, à hh:mm)', 'Garder la mienne']);
      await d.w.click('#nas-non'); await d.w.waitForTimeout(400); verif('« Garder la mienne » : rien ne change', JSON.stringify(await d.etapes()) === JSON.stringify(avant), true);
      await d.envoyer(G('a')); await d.w.waitForTimeout(600); verif('même version : pas redemandé', await d.w.locator('#nas-non').count(), 0);
      nas.exporter(); await d.envoyer(G('a')); await d.w.waitForSelector('#nas-oui');
      await d.p.evaluate(() => window.dire({ app: 'fiche', v: 1, type: 'demande-fermeture' })); await d.p.waitForFunction(() => window.recus.some(m => m.type === 'ferme-ok')); await d.w.waitForTimeout(200);
      verif('question ouverte, fermé par la Fiche : rien ne change, plus de fenêtre', [JSON.stringify(await d.etapes()) === JSON.stringify(avant), await d.w.locator('#fenetre').isHidden()], [true, true]);
      await d.envoyer(G('b')); await d.w.waitForSelector('#nas-oui'); await d.w.click('#nas-oui'); await d.oui(); verif('« Récupérer » : version du NAS, puis recollée', (await d.etapes()).map(x => [x[2], x[3]]), [['b1', 4], ['b2', 4], ['b3', 4], ['b4', 4]]); await d.fin(); },
    async () => { // NAS muet
      const d = await ouvrir(b, { reglages: LIBRE, muet: true }), t0 = Date.now(); await d.envoyer(G('b')); await d.w.waitForSelector('#nas-attente'); await d.photo('nas-attente'); const t = await d.texte(), ms = Date.now() - t0; await d.oui();
      verif('NAS muet : on continue en moins de 5 s, une ligne le dit', [ms < 5000, /Version du NAS pas lue : il ne répond pas/.test(t), (await d.etapes()).length], [true, true, 4]); console.log(`(attente ${ms} ms)`); await d.fin(); },
    async () => { // NAS éteint, mauvais mot de passe, rien d'exporté
      for (const [nom, r, f, motif] of [['éteint', LIBRE, s => { s.etat.nasEteint = true; }, /il ne répond pas/], ['mauvais mot de passe', { ...LIBRE, mdp: 'essai-mauvais-mot' }, () => {}, /mot de passe de l'équipe refusé/], ['sans trigramme', { mdp: MDP_TEST }, () => {}, /trigramme à taper/], ['rien d\'exporté', LIBRE, () => {}, null]]) {
        const d = await ouvrir(b, { reglages: r, tel: nom === 'éteint' }); f(d.s); await d.envoyer(G('b')); const t = await d.texte(); if (nom === 'éteint') await d.photo('tel-nas-eteint'); await d.oui();
        verif(`NAS ${nom} : on continue`, [motif ? motif.test(t) : /NAS/.test(t), (await d.etapes()).length], [!!motif, 4]); await d.fin(); } },
  ];
  for (const x of await Promise.allSettled(taches.map(f => f()))) if (x.status === 'rejected') { ko++; console.log('KO  arrêt : ' + String(x.reason.stack).slice(0, 700)); }
  verif('aucun envoi au NAS', envois, 0); verif('aucune erreur', erreurs, []);
  console.log(`\n${n - ko}/${n} vérifications réussies.`); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
