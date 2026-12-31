// v1.54 : cases Carburant qui clignotent sur toute page neuve ou remise à vide (C192) ; clé de partage = n° de FDM s'il est
// rempli, sinon Nom Mission (C194). Faux NAS seulement, noms et trigrammes inventés. Lancer : outils/nodew.sh tests/v154.test.cjs
const { webkit, demarrerServeur, nouvelIpad } = require('./commun.cjs');
const { MDP_TEST } = require('./faux-nas.cjs');
let n = 0, ko = 0; const erreurs = [];
const verif = (nom, o, a) => { n++; const ok = JSON.stringify(o) === JSON.stringify(a); if (!ok) ko++; console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(o)}${ok ? '' : `  (attendu ${JSON.stringify(a)})`}`); };
const FDM = '031/2030';
const etape = (id, vol, carbu, extra = {}) => ({ id, cree: 1000 + vol, modifie: 2000 + vol, version: 'Pax', indicatif: 'MILAN 78', trajet: 'LFAA-LFBB', vol: String(vol), date: '17/12/30', equipage: '', carbu, maxJour: {},
  charges: { Pax: { O82: 2 } }, bagages: { Pax: {} }, sieges: { Pax: {} }, cdm: [], conditions: [], si: [], notes: [], prepare: '', approuve: '', clignote: false, fdm: '', mission: 'm1', ...extra });
const PLEIN = { dl: 3000, etape: 1500 }, VIDE = { dl: null, etape: null };

(async () => {
  const s = await demarrerServeur(), b = await webkit.launch();
  /** Un iPad neuf : missions et étapes données, ou page de démarrage. */
  const ipad = async (ip, missions, etapes, courant, tri = 'ABC') => {
    const c = await nouvelIpad(b, s, ip), p = await c.newPage(); p.setDefaultTimeout(8000);
    p.on('pageerror', e => erreurs.push(`${ip} : ${e.message}`));
    await p.goto(s.url); await p.waitForFunction(() => window.__app);
    await p.evaluate(([m, e, k, t, mdp]) => {
      localStorage.setItem('centrage-dash8.synchro', JSON.stringify({ tri: t, mdp }));
      if (m) { localStorage.setItem('centrage-dash8.missions', JSON.stringify(m)); localStorage.setItem('centrage-dash8.centrages', JSON.stringify(e)); localStorage.setItem('centrage-dash8.courant', k); localStorage.removeItem('centrage-dash8.sauvegardes'); }
    }, [missions, etapes, courant, tri, MDP_TEST]);
    await p.reload(); await p.waitForFunction(() => window.__app);
    return p;
  };
  const cl = p => p.evaluate(() => ['#v-dl', '#v-etape'].map(x => { const v = document.querySelector(x); return v.classList.contains('clignote') && getComputedStyle(v).animationName === 'clignote'; }));
  const remplir = async (p, q, v) => { await p.click(q); for (const c of v) await p.click(`#fenetre .kp button[data-t="${c}"]`); await p.click('#fenetre .act.ok'); await p.waitForTimeout(80); };
  const poubelle = async (p, id) => { await p.click('#btn-corbeille'); await p.click(id); await p.click('#cf-oui'); await p.waitForTimeout(150); };
  const M = (x = {}) => [{ id: 'm1', nom: 'Vol Essai', fdm: '', cree: 1, ...x }];

  const clignotement = async () => {
    const P = await ipad('c192-a', M(), [etape('e1', 1, PLEIN)], 'e1');
    verif('C192 mission remplie : pas de clignotement', await cl(P), [false, false]);
    await P.click('#btn-menu'); await P.click('#m-nouvelle'); await P.fill('#nm-nom', 'Vol Neuf'); await P.click('#nm-ok'); await P.waitForTimeout(150);
    verif('C192 Nouvelle Mission : les deux cases clignotent', await cl(P), [true, true]);
    await P.reload(); await P.waitForFunction(() => window.__app); verif('C192 après rechargement : toujours', await cl(P), [true, true]);
    await remplir(P, '#v-dl', '3000'); verif('C192 Décollage rempli : seule Étape clignote', await cl(P), [false, true]);
    await remplir(P, '#v-etape', '1500'); verif('C192 les deux remplies : arrêt', await cl(P), [false, false]);
    await poubelle(P, '#cb-charge'); verif('C192 Réinitialiser Chargement, carburant rempli : pas de clignotement', await cl(P), [false, false]);
    await poubelle(P, '#cb-etape'); verif('C192 Supprimer cette Étape (seule étape) : clignotent', await cl(P), [true, true]);
    const Q = await ipad('c192-b', M(), [etape('e1', 1, PLEIN), etape('e2', 2, PLEIN)], 'e2');
    await poubelle(Q, '#cb-etape'); verif('C192 Supprimer cette Étape, la précédente est remplie : pas de clignotement', await cl(Q), [false, false]);
    await Q.click('#btn-corbeille'); await Q.click('#cb-tout'); if (await Q.locator('#sv-oui').count()) await Q.click('#sv-oui'); else await Q.click('#cf-oui'); await Q.waitForTimeout(200);
    verif('C192 Effacer toutes les Étapes : clignotent', await cl(Q), [true, true]);
    const R = await ipad('c192-c', M(), [etape('e1', 1, VIDE, { trajet: '', vol: '', charges: {} }), etape('e2', 2, VIDE)], 'e2');
    await poubelle(R, '#cb-charge'); verif('C192 Réinitialiser Chargement, carburant vide : clignotent', await cl(R), [true, true]);
    await poubelle(R, '#cb-etape'); verif('C192 Supprimer une étape, il reste une étape vide : clignotent', await cl(R), [true, true]);
    const T = await ipad('c192-d', M(), [etape('e1', 1, { dl: 3000, etape: null })], 'e1');
    await poubelle(T, '#cb-charge'); verif('C192 Réinitialiser, seule Étape est vide : elle seule clignote', await cl(T), [false, true]);
  };

  // clés du faux NAS utilisées par CET essai : les missions sont suivies par leurs clés
  const cles = () => Object.keys(s.etat.nas.missions).filter(k => Object.keys(s.etat.nas.missions[k].etapes).length).sort();
  const menu = async p => { if (await p.isHidden('#menu')) { await p.click('#btn-menu'); await p.waitForTimeout(100); } };
  const taper = async (p, q, v) => { if (await p.isVisible('#menu')) await p.click('#m-fermer'); await p.fill(q, v); await p.press(q, 'Enter'); await p.waitForTimeout(100); };
  const echange = async (p, q) => { await menu(p); await p.evaluate(() => { document.querySelector('#toast').textContent = ''; }); await p.click(q); await p.waitForFunction(() => document.querySelector('#toast').textContent || !document.querySelector('#fenetre').hidden); return await p.isVisible('#fenetre') ? 'QUESTION ' + await p.textContent('#fenetre h2') : p.textContent('#toast'); };
  const reponse = async (p, q) => { await p.click(q); await p.waitForFunction(() => document.querySelector('#toast').textContent); return p.textContent('#toast'); };
  const mission = p => p.evaluate(() => { const m = JSON.parse(localStorage.getItem('centrage-dash8.missions')), i = window.__app.etat().mission, x = m.find(y => y.id === i); return [x.nom, x.fdm]; });
  const barre = p => p.evaluate(() => ['#h-mission', '#h-fdm'].map(x => document.querySelector(x).value));
  const cases = p => p.evaluate(() => window.__app.etat().charges.Pax);
  const OK1 = 'Mission exportée : 1 étape.', IMP = 'Mission importée : 1 étape.';

  const partage = async () => {
    const A = await ipad('c194-a', M({ nom: 'Mission du 17/12' }), [etape('e1', 1, PLEIN)], 'e1');
    verif('C194 nom donné par l\'appli, sans FDM : pas de partage', [await echange(A, '#m-exporter'), cles()], ['Saisis un n° de FDM ou un nom de mission avant d\'exporter : rien n\'est envoyé.', []]);
    await taper(A, '#h-mission', 'Feux Corse');
    verif('C194 nom seul (barre du haut) : export par le nom', await echange(A, '#m-exporter'), OK1);
    const parNom = cles(); verif('C194 clé du nom : « année » 5000 à 9999', parNom.map(k => /^\d{3}\/[5-9]\d{3}$/.test(k)), [true]);
    const B = await ipad('c194-b', M({ nom: 'Mission du 18/12' }), [etape('z', 1, VIDE, { charges: {}, trajet: '', vol: '' })], 'z', 'XYZ');
    await taper(B, '#h-mission', 'feux corsé');
    verif('C194 2e iPad, même nom écrit autrement : import', [await echange(B, '#m-importer'), await cases(B), await mission(B)], [IMP, { O82: 2 }, ['feux corsé', '']]);
    await taper(A, '#h-mission', 'FEUX Corse'); await menu(A);
    verif('C194 nom écrit en majuscules : dernier export toujours connu', await A.textContent('#m-dernier').then(t => /^Dernier export/.test(t)), true);

    await taper(A, '#h-fdm', FDM);
    verif('C194 les deux cases remplies : indépendantes', [await barre(A), await mission(A)], [['FEUX Corse', FDM], ['FEUX Corse', FDM]]);
    const avant = JSON.stringify(s.etat.nas.missions[parNom[0]]);
    verif('C194 FDM ajouté après un export par nom : le dire avant', await echange(A, '#m-exporter'), 'QUESTION Le partage change');
    console.log(`      « ${await A.textContent('#cf-texte')} ${await A.textContent('#fenetre .note-copie')} »`);
    verif('C194 Annuler : rien n\'est envoyé', [await reponse(A, '#cf-non'), cles()], ['Export annulé : rien n\'a été envoyé.', parNom]);
    await echange(A, '#m-exporter'); verif('C194 Exporter : le FDM gagne ; la version du nom reste intacte', [await reponse(A, '#cf-oui'), cles(), JSON.stringify(s.etat.nas.missions[parNom[0]]) === avant], [OK1, [FDM, ...parNom].sort(), true]);
    verif('C194 export suivant : plus de question', await echange(A, '#m-exporter'), OK1);
    await taper(A, '#h-mission', 'Autre Nom'); verif('C194 avec un FDM, changer le nom ne change pas la clé', [await echange(A, '#m-exporter'), cles()], [OK1, [FDM, ...parNom].sort()]);
    await taper(B, '#h-fdm', FDM); let t = await echange(B, '#m-importer'); if (/^QUESTION/.test(t)) t = await reponse(B, '#cf-oui');
    verif('C194 2e iPad, les deux remplis : import par le FDM', [t, await mission(B)], [IMP, ['Autre Nom', FDM]]);

    const C = await ipad('c194-c', M({ nom: 'Mission du 19/12' }), [etape('z', 1, VIDE, { charges: {}, trajet: '', vol: '' })], 'z', 'XYZ');
    await taper(C, '#h-fdm', '0312030'); verif('C194 FDM seul : import', [await echange(C, '#m-importer'), await cases(C)], [IMP, { O82: 2 }]);
    await C.click('#btn-menu').catch(() => {}); // déjà ouvert
    await taper(C, '#h-mission', 'Feux d\'août'); await taper(C, '#h-fdm', '');
    verif('C194 nom avec un signe interdit : message clair', /ne peut pas servir au partage/.test(await echange(C, '#m-exporter')), true);

    // mission de la 1.28 à la 1.53 : nom de partage rangé à la place du n° de FDM
    const D = await ipad('c194-d', M({ nom: 'Mission du 17/12', fdm: 'Feux Corse' }), [etape('z', 1, PLEIN, { fdm: 'Feux Corse' })], 'z', 'XYZ');
    verif('C194 mission d\'avant, partagée par nom : le nom passe dans sa case, même partage', [await barre(D), await menu(D).then(() => D.evaluate(() => { const x = document.querySelector('#m-fdm'); return [x.value, x.placeholder]; }))], [['Feux Corse', ''], ['', 'nom : Feux Corse']]);
    let u = await echange(D, '#m-importer'); if (/^QUESTION/.test(u)) u = await reponse(D, '#cf-oui');
    verif('C194 mission d\'avant : import par le même nom', [u, await cases(D), await barre(D)], [IMP, { O82: 2 }, ['Feux Corse', '']]);
    // deux missions du même appareil avec le même nom, sans FDM
    await menu(D); await D.click('#m-nouvelle'); await D.fill('#nm-nom', 'feux corse'); await D.click('#nm-ok');
    verif('C194 même nom que l\'autre mission, sans FDM : refusé', /déjà ce nom/.test(await D.textContent('#nm-msg')), true);
    await D.fill('#nm-fdm', '0402030'); await D.click('#nm-ok'); await D.waitForTimeout(150);
    verif('C194 même nom avec un FDM : accepté (étiquette)', await mission(D), ['feux corse', '040/2030']);
  };
  for (const f of [clignotement, partage]) f.nom = f.name;
  await Promise.all([clignotement, partage].map(f => f().catch(e => { ko++; console.log(`ERREUR ${f.nom} ${e.stack.slice(0, 500)}`); })));
  verif('aucune erreur de page', erreurs, []);
  console.log(`\n${n - ko}/${n} vérifications réussies.`);
  await b.close(); s.srv.close(); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
