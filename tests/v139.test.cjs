// v1.39 (C172) : « Importer depuis Suivi » : création, cases vides, valeurs tapées gardées, sens unique, mot de passe,
// NAS éteint, étapes supprimées / réordonnées, plusieurs FDM. Faux NAS seulement, données inventées.
// Lancer : outils/nodew.sh tests/v139.test.cjs [--captures]
const fs = require('node:fs'), path = require('node:path');
const { webkit, demarrerServeur, nouvelIpad, RACINE } = require('./commun.cjs');
const { fauxSuivi, fiche, MDP_SUIVI } = require('./faux-suivi.cjs');
const CAPT = process.argv.includes('--captures') ? path.join(RACINE, 'donnees-privees', 'captures-v139') : null;
let n = 0, ko = 0;
const verif = (nom, o, a) => { n++; const ok = JSON.stringify(o) === JSON.stringify(a); if (!ok) ko++; console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(o)}${ok ? '' : `  (attendu ${JSON.stringify(a)})`}`); };
(async () => {
  if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
  const s = await demarrerServeur(), b = await webkit.launch(), erreurs = [];
  const base = () => [fiche('f1', 1, 'LFAA', 'LFBB'), fiche('f2', 2, 'LFBB', 'LFCC', { equipage: 'ABC/DEF/GHI' }), fiche('x1', 1, 'LFXX', 'LFYY', { fdm: '913/2030' }), { id: 'fdm-20300305', type: 'fdm', fdm: '912/2030', date: '05/03/2030' }];
  const ouvrir = async (options = {}) => {
    const c = await nouvelIpad(b, s, 'ipad', options), p = await c.newPage(); p.on('pageerror', e => erreurs.push(e.message)); p.on('dialog', d => d.accept());
    await p.goto(s.url); await p.waitForFunction(() => window.__app);
    const o = { c, p };
    o.menu = async () => { if (await p.locator('#menu').isHidden()) await p.click('#btn-menu'); };
    o.fdm = async t => { await o.menu(); await p.fill('#m-fdm', t); await p.locator('#m-fdm').blur(); };
    o.photo = nom => CAPT && p.screenshot({ path: path.join(CAPT, `${nom}.png`) });
    o.lancer = async (mdp = null) => { await o.menu(); await p.click('#m-suivi'); if (mdp !== null) { await p.waitForSelector('#sv-mdp'); await p.fill('#sv-mdp', mdp); await p.click('#sv-ok'); } };
    o.lignes = async () => { await p.waitForSelector('#sv-tete'); return p.evaluate(() => [document.querySelector('#sv-tete').textContent, ...[...document.querySelectorAll('.sv-l')].map(x => x.innerText.replace(/\s+/g, ' '))]); };
    o.importer = async () => { await p.click('#sv-oui'); await p.waitForFunction(() => document.querySelector('#fenetre').hidden && document.querySelector('#menu').hidden); };
    o.etapes = () => p.evaluate(() => JSON.parse(localStorage.getItem('centrage-dash8.centrages') || '[]').sort((a, z) => Number(a.vol) - Number(z.vol) || a.cree - z.cree).map(e => [e.vol, e.trajet, e.date, e.equipage, e.carbu.dl, e.carbu.etape]));
    o.taper = async (id, v) => { await p.fill('#' + id, v); await p.locator('#' + id).blur(); };
    o.toast = async () => { await p.waitForFunction(() => !document.querySelector('#toast').hidden); return p.textContent('#toast'); };
    return o;
  };

  console.log('\n— mission vide : étapes créées');
  s.etat.suivi = fauxSuivi(base());
  let i = await ouvrir();
  verif('iPad 1080 × 786, sans n° de FDM, mot de passe ouvert : le menu ne défile pas', await (await i.menu(), i.p.evaluate(() => { const m = document.querySelector('#menu'); return m.scrollHeight - m.clientHeight; })) <= 0, true);
  await i.lancer(); verif('sans n° de FDM : message, aucun appel', [/n° de FDM/.test(await i.toast()), s.etat.suivi.appels.length], [true, 0]);
  await i.fdm('9122030');
  const h = await i.p.evaluate(() => { const m = document.querySelector('#menu'); return m.scrollHeight - m.clientHeight; });
  verif('iPad 1080 × 786, mot de passe ouvert : le menu ne défile pas', h <= 0, true);
  await i.photo('menu-ipad-786');
  await i.lancer('faux-mot-de-passe'); await i.p.waitForFunction(() => /refusé/.test((document.querySelector('#sv-msg') || {}).textContent || ''));
  verif('mot de passe faux : redemandé, pas gardé, un seul appel', [await i.p.evaluate(() => localStorage.getItem('centrage-dash8.suivi')), s.etat.suivi.appels.length], [null, 1]);
  await i.photo('mot-de-passe');
  await i.p.fill('#sv-mdp', MDP_SUIVI); await i.p.click('#sv-ok');
  const l = await i.lignes(); await i.photo('resume');
  verif('résumé : 1 créée, page vierge remplie, autre FDM et documents ignorés', [l.length, /1 étape à créer/.test(l[0]), /Étape 1 · LFAA-LFBB/.test(l[1]), /À créer/.test(l[2])], [3, true, true, true]);
  await i.p.click('#sv-non'); verif('Annuler : rien ne change', (await i.etapes()).map(e => e[1]), ['']);
  await i.lancer(); await i.lignes(); await i.importer();
  const attendu = [['1', 'LFAA-LFBB', '05/03/30', 'DEF', 5001, 1001], ['2', 'LFBB-LFCC', '05/03/30', 'ABC/DEF/GHI', 5002, 1002]];
  verif('étapes : date, terrains, n°, équipage, carburants', await i.etapes(), attendu);
  verif('écran : 1re étape affichée avec ses valeurs', await i.p.evaluate(() => [document.querySelector('#trajet').value, document.querySelector('#vol').value, document.querySelector('#date').value, document.querySelector('#btn-liste').textContent]), ['LFAA-LFBB', '1', '05/03/30', 'Étape 1 / 2']);
  await i.photo('apres-import');
  await i.lancer(); verif('deuxième import : rien à remplir, pas de bouton Importer', [(await i.lignes())[0], await i.p.locator('#sv-oui').count()], ['Rien à remplir : tout est déjà là.', 0]);
  await i.p.click('#sv-non'); await i.p.click('#m-fermer');

  console.log('\n— valeurs tapées, changements dans Suivi');
  await i.taper('equipage', 'XYZ'); await i.taper('date', '060330');
  s.etat.suivi.mettre(fiche('f1', 1, 'LFAA', 'LFBB', { fuelTO: '5500', equipage: 'ABC/DEF', date: '05/03/2030' }));
  await i.lancer(); const l2 = await i.lignes();
  verif('résumé : ancien → nouveau, seulement la case jamais tapée', [/carburant décollage 5\s?001 kg → 5\s?500 kg/.test(l2[1]), /équipage/.test(l2[1]), /date/.test(l2[1])], [true, false, false]);
  await i.importer();
  verif('équipage et date tapés gardés, carburant importé mis à jour', (await i.etapes()).find(e => e[1] === 'LFAA-LFBB'), ['1', 'LFAA-LFBB', '06/03/30', 'XYZ', 5500, 1001]);

  console.log('\n— supprimée, réordonnée, terrains changés ici');
  s.etat.suivi.mettre({ id: 'f1' }, true); s.etat.suivi.mettre(fiche('f2', 1, 'LFBB', 'LFCC', { equipage: 'ABC/DEF/GHI' }));
  await i.lancer(); const l3 = await i.lignes();
  verif('étape supprimée dans Suivi : signalée', l3.some(x => /LFAA-LFBB Plus dans Suivi : gardée ici/.test(x)), true);
  await i.importer(); verif('… et gardée ; l\'autre reconnue malgré son nouveau n° (pas de doublon)', (await i.etapes()).map(e => e[1]).sort(), ['LFAA-LFBB', 'LFBB-LFCC']);
  s.etat.suivi.mettre(fiche('f2', 1, 'LFBB', 'LFDD', { fuelTO: '7000' }));
  await i.p.evaluate(() => { const k = 'centrage-dash8.centrages', t = JSON.parse(localStorage.getItem(k)); t.find(e => e.trajet === 'LFBB-LFCC').trajet = 'LFBB-LFEE'; localStorage.setItem(k, JSON.stringify(t)); });
  await i.p.reload(); await i.p.waitForFunction(() => window.__app);
  await i.lancer(); const l4 = await i.lignes();
  verif('terrains différents tapés ici : aucun carburant posé, signalé', [l4.some(x => /Terrains différents ici \(LFBB-LFEE\)/.test(x)), await i.p.locator('#sv-oui').count()], [true, 0]);
  await i.photo('signales');
  await i.p.click('#sv-oubli'); verif('« Oublier le mot de passe »', await i.p.evaluate(() => localStorage.getItem('centrage-dash8.suivi')), null);

  console.log('\n— pannes : rien ne change');
  const avant = JSON.stringify(await i.etapes());
  s.etat.nasEteint = true; await i.lancer(MDP_SUIVI); await i.p.waitForFunction(() => /NAS ne répond pas/.test(document.querySelector('#toast').textContent));
  verif('NAS éteint : message, bouton de nouveau prêt', [await i.p.textContent('#m-suivi'), await i.p.locator('#m-suivi').isEnabled()], ['Importer depuis Suivi', true]); s.etat.nasEteint = false;
  s.etat.suivi.attente = 600; await i.lancer(MDP_SUIVI); await i.p.waitForFunction(() => /10 min/.test(document.querySelector('#toast').textContent)); s.etat.suivi.attente = 0;
  await i.fdm('0012031'); await i.lancer(MDP_SUIVI); verif('FDM absente de Suivi : dit clairement', /Aucune étape avec ce n° de FDM/.test((await i.lignes())[0]), true);
  await i.p.click('#sv-non'); verif('mission inchangée après les pannes', JSON.stringify(await i.etapes()), avant);
  await i.c.close();

  console.log('\n— mission déjà commencée');
  s.etat.suivi = fauxSuivi([...base(), fiche('f3', 3, 'LFCC', 'LFAA', { fuelTO: '', conso: '' })], { page: 2 });
  i = await ouvrir(); await i.taper('trajet', 'LFBBLFCC'); await i.taper('vol', '2');
  await i.p.evaluate(() => { const k = 'centrage-dash8.centrages', t = JSON.parse(localStorage.getItem(k)); t[0].carbu.dl = 6100; localStorage.setItem(k, JSON.stringify(t)); }); await i.p.reload(); await i.p.waitForFunction(() => window.__app);
  await i.fdm('9122030'); await i.lancer(MDP_SUIVI); await i.lignes(); await i.photo('resume-commencee'); await i.importer();
  verif('étape tapée complétée, carburant tapé gardé, manquantes créées dans l\'ordre (réponse en 3 pages)', await i.etapes(), [attendu[0], ['2', 'LFBB-LFCC', '05/03/30', 'ABC/DEF/GHI', 6100, 1002], ['3', 'LFCC-LFAA', '05/03/30', 'DEF', null, null]]);
  await i.p.click('#et-suiv'); await i.p.waitForTimeout(200);
  verif('carburant absent de Suivi : case vide qui clignote', await i.p.evaluate(() => document.querySelector('#v-dl').classList.contains('clignote')), true);
  await i.c.close();

  console.log('\n— étape suivante faite à la main, puis import');
  s.etat.suivi = fauxSuivi([fiche('f1', 1, 'LFAA', 'LFBB')]);
  i = await ouvrir(); await i.fdm('9122030'); await i.lancer(MDP_SUIVI); await i.lignes(); await i.importer();
  await i.p.evaluate(() => document.querySelector('#btn-liste').click()); await i.p.click('#l-n');
  s.etat.suivi.mettre(fiche('f2', 2, 'LFBB', 'LFCC', { date: '06/03/2030' }));
  await i.lancer(); await i.lignes(); await i.importer();
  verif('nouvelle étape complétée (départ déjà posé, date recopiée corrigée), sans doublon', (await i.etapes()).map(e => e.slice(0, 3)), [['1', 'LFAA-LFBB', '05/03/30'], ['2', 'LFBB-LFCC', '06/03/30']]);
  await i.c.close();

  console.log('\n— téléphone');
  s.etat.suivi = fauxSuivi(base()); i = await ouvrir({ viewport: { width: 390, height: 844 }, isMobile: true });
  await i.fdm('9122030'); await i.p.locator('#m-suivi').scrollIntoViewIfNeeded(); await i.photo('menu-tel'); await i.lancer(MDP_SUIVI); await i.lignes(); await i.photo('resume-tel');
  verif('téléphone : fenêtre dans la largeur', await i.p.evaluate(() => { const f = document.querySelector('#fenetre'); return f.scrollWidth <= f.clientWidth && f.getBoundingClientRect().right <= innerWidth + 0.5; }), true);
  await i.importer(); verif('téléphone : 2 étapes', (await i.etapes()).length, 2); await i.c.close();

  const ap = s.etat.suivi.appels;
  verif('sens unique : seulement « synchro », sans fiche, suppression ni « journée » ; mot de passe jamais dans l\'adresse', ap.length > 0 && ap.every(a => a.action === 'synchro' && a.v === '2' && a.methode === 'POST' && a.adresseSansMdp && JSON.stringify(Object.keys(a.corps)) === '["depuis","modifs"]' && a.corps.modifs.length === 0), true);
  verif('aucune erreur de page', erreurs, []);
  await b.close(); s.srv.close(); console.log(`\n${n - ko}/${n} vérifications réussies.`); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); console.log(`${n - ko}/${n} avant l'arrêt`); process.exit(1); });
