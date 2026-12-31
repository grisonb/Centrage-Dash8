// v1.28 : confirmations de la Poubelle (C141), nom de la mission en zone de saisie (C142), « Sauvegarde Mission » en
// bleu vif (C143), pastille du rang zone hélice en pointillés rouges (C144), partage par n° de FDM OU par nom (C145).
// Deux iPads simulés sur le faux NAS (jamais le vrai). Exemples INVENTÉS (trigrammes ABC / XYZ, mot de passe inventé).
// Avec VRAI_SYNC=http://… (script local avec-vrai-php.sh) : le partage passe par une copie LOCALE du vrai script PHP.
// Lancer : outils/nodew.sh tests/v128.test.cjs   (--captures : captures 1080 × 810 dans donnees-privees/captures-v128)
const path = require('node:path');
const fs = require('node:fs');
const { webkit, demarrerServeur, nouvelIpad } = require('./commun.cjs');
const { MDP_TEST } = require('./faux-nas.cjs');
let ko = 0, n = 0;
const verif = (nom, obtenu, attendu) => {
  n++; const ok = JSON.stringify(obtenu) === JSON.stringify(attendu); if (!ok) ko++;
  console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(obtenu)}${ok ? '' : '  (attendu ' + JSON.stringify(attendu) + ')'}`);
};
const vrai = (nom, cond, detail = '') => verif(nom + (detail ? ` [${detail}]` : ''), !!cond, true);
const CAPT = process.env.CAPTURES || process.argv.includes('--captures') ? path.join(__dirname, '..', 'donnees-privees', 'captures-v128') : null;
if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
const RELAIS = !!process.env.VRAI_SYNC;
const ROUGE = 'rgb(211, 47, 47)';
const lum = rgb => { const c = rgb.match(/\d+/g).slice(0, 3).map(x => x / 255).map(x => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

(async () => {
  const debut = Date.now();
  const s = await demarrerServeur();
  const b = await webkit.launch();
  const erreurs = [];
  const ipad = async (ip, tri) => {
    const ctx = await nouvelIpad(b, s, ip);
    const p = await ctx.newPage();
    p.on('pageerror', e => erreurs.push(`${ip} : ${e.message}`));
    await p.setViewportSize({ width: 1080, height: 810 });
    await p.goto(s.url); await p.waitForFunction(() => window.__app);
    await p.evaluate(([t, m]) => localStorage.setItem('centrage-dash8.synchro', JSON.stringify({ tri: t, mdp: m })), [tri, MDP_TEST]);
    await p.reload(); await p.waitForFunction(() => window.__app);
    return p;
  };
  const P = await ipad('ipad-v128', 'ABC');
  const menu = async p => { if (await p.locator('#menu').isHidden()) { await p.click('#btn-menu'); await p.waitForTimeout(200); } };
  const fermerMenu = async p => { if (await p.locator('#menu').isVisible()) await p.click('#m-fermer'); };
  const etat = p => p.evaluate(() => window.__app.etat());
  const sauvegardes = p => p.evaluate(() => JSON.parse(localStorage.getItem('centrage-dash8.sauvegardes') || '{}'));
  const missions = p => p.evaluate(() => JSON.parse(localStorage.getItem('centrage-dash8.missions') || '[]'));
  const siege = async (p, k) => { await fermerMenu(p); await p.click(`[data-k="${k}"]`); await p.waitForTimeout(60); };
  const nouvelle = async (p, nom = '') => {
    await menu(p); await p.click('#m-nouvelle');
    if (await p.locator('#sv-oui').count()) await p.click('#sv-oui');
    if (nom) await p.fill('#nm-nom', nom);
    await p.click('#nm-ok'); await p.waitForTimeout(150);
  };
  const sauver = async p => { await menu(p); await p.click('#m-sauver'); await p.waitForTimeout(120); await fermerMenu(p); };
  const charges = async p => JSON.stringify(Object.values((await etat(p)).charges));
  const fenetres = p => p.locator('#fenetre:visible').count();
  const confirmation = async p => [await p.textContent('#fenetre h2'), await p.$$eval('#fenetre .actions button', t => t.map(x => [x.textContent, getComputedStyle(x).backgroundColor]))];

  console.log('— C141 : Poubelle, une confirmation pour chaque action');
  await nouvelle(P, 'Mission Poubelle');
  await siege(P, 'siege:1:0'); await siege(P, 'siege:1:1');
  await sauver(P);
  const avant = await charges(P);
  await P.click('#btn-corbeille'); await P.click('#cb-charge');
  const c1 = await confirmation(P);
  verif('« Réinitialiser Chargement » : question, bouton rouge, Annuler', [c1[0], c1[1].map(x => x[0]), c1[1].find(x => x[0] === 'Réinitialiser')[1]], ['Réinitialiser le chargement de l\'étape 1 ?', ['Annuler', 'Réinitialiser'], ROUGE]);
  if (CAPT) await P.screenshot({ path: path.join(CAPT, '2-poubelle-confirmation.png') });
  await P.click('#cf-non'); await P.waitForTimeout(100);
  verif('Annuler : le chargement ne change pas', await charges(P), avant);
  await P.click('#btn-corbeille'); await P.click('#cb-charge'); await P.click('#cf-oui'); await P.waitForTimeout(150);
  vrai('Réinitialiser confirmé : chargement remis à zéro', (await charges(P)) !== avant);
  // 2 étapes : « Supprimer l'étape 2 ? »
  await siege(P, 'siege:2:0');
  await P.click('#btn-liste'); await P.locator('#l-liste').waitFor(); await P.click('#l-n'); await P.click('#et-non'); await P.waitForTimeout(150); if (await P.locator('#l-f').count()) await P.click('#l-f');
  await siege(P, 'siege:3:0');
  await sauver(P);
  const nEt = async () => (await P.textContent('#btn-liste')).trim();
  const avantEt = await nEt();
  await P.click('#btn-corbeille'); await P.click('#cb-etape');
  const c2 = await confirmation(P);
  verif('« Supprimer cette Étape » : question, bouton rouge, Annuler', [avantEt, c2[0], c2[1].map(x => x[0]), c2[1].find(x => x[0] === 'Supprimer')[1]], ['Étape 2 / 2', 'Supprimer l\'étape 2 ?', ['Annuler', 'Supprimer'], ROUGE]);
  await P.click('#cf-non'); await P.waitForTimeout(100);
  verif('Annuler : l\'étape reste', await nEt(), 'Étape 2 / 2');
  await P.click('#btn-corbeille'); await P.click('#cb-etape'); await P.click('#cf-oui'); await P.waitForTimeout(150);
  verif('Supprimer confirmé : 1 étape', await nEt(), 'Étape 1 / 1');
  await sauver(P);
  const mPoub = (await etat(P)).mission, avantTout = await charges(P);
  await P.click('#btn-corbeille'); await P.click('#cb-tout');
  const c3 = await confirmation(P);
  verif('« Effacer toutes les Étapes » sans modification : question, bouton rouge, Annuler', [c3[0], c3[1].map(x => x[0]), c3[1].find(x => x[0] === 'Effacer')[1]], ['Effacer toutes les étapes ?', ['Annuler', 'Effacer'], ROUGE]);
  await P.click('#cf-non'); await P.waitForTimeout(100);
  verif('Annuler : rien ne change', [(await etat(P)).mission, await charges(P)], [mPoub, avantTout]);
  await P.click('#btn-corbeille'); await P.click('#cb-tout'); await P.click('#cf-oui'); await P.waitForTimeout(150);
  vrai('Effacer confirmé : page blanche, la mission reste sauvegardée', (await etat(P)).mission !== mPoub && !!(await sauvegardes(P))[mPoub]);
  // avec modifications non sauvegardées : la fenêtre Sauvegarder / Ne pas sauvegarder / Annuler seule
  await menu(P); await P.click('#m-charger'); await P.click(`[data-mi-ouvrir="${mPoub}"]`); await P.waitForTimeout(150);
  await siege(P, 'siege:6:0');
  const modif = await charges(P);
  await P.click('#btn-corbeille'); await P.click('#cb-tout'); await P.waitForTimeout(100);
  verif('avec modifications : seulement « Sauvegarder la mission en cours sur l\'iPad ? » (pas de 2e fenêtre)', [await P.textContent('#fenetre h2'), await P.locator('#cf-oui').count(), await fenetres(P)], ['Sauvegarder la mission en cours sur l\'iPad ?', 0, 1]);
  await P.click('#sv-annuler'); await P.waitForTimeout(100);
  verif('Annuler : rien ne change', [(await etat(P)).mission, await charges(P)], [mPoub, modif]);
  await P.click('#btn-corbeille'); await P.click('#cb-tout'); await P.click('#sv-non'); await P.waitForTimeout(150);
  vrai('Ne pas sauvegarder : page blanche tout de suite, sans autre question', (await etat(P)).mission !== mPoub && !(await P.locator('#cf-oui').count()) && (await P.locator('#fenetre').isHidden()));

  console.log('— C142 : nom de la mission tapé directement dans le menu');
  await menu(P);
  const z = await P.$eval('#m-mission', x => { const c = getComputedStyle(x), t = getComputedStyle(document.querySelector('#m-tri')); return [x.tagName, x.value, x.placeholder, c.borderTopStyle === t.borderTopStyle && c.borderTopColor === t.borderTopColor && c.backgroundColor === t.backgroundColor, parseFloat(c.fontSize) >= 20]; });
  verif('zone de saisie, même cadre que les autres champs, vide → « Mission sans nom », texte gros', z, ['INPUT', '', 'Mission sans nom', true, true]);
  const gris = await P.$eval('#m-mission', x => getComputedStyle(x, '::placeholder').color);
  vrai('indication « Mission sans nom » en gris clair', /rgb\((1[5-9]\d|2\d\d), (1[5-9]\d|2\d\d), (1[5-9]\d|2\d\d)\)/.test(gris), gris);
  await P.fill('#m-mission', 'Vol  Ajaccio '); await P.press('#m-mission', 'Enter'); await P.waitForTimeout(150);
  const mNom = (await etat(P)).mission;
  verif('Entrée : nom enregistré (espaces en trop retirés)', [(await missions(P)).find(m => m.id === mNom).nom, await P.inputValue('#m-mission')], ['Vol Ajaccio', 'Vol Ajaccio']);
  await sauver(P);
  await menu(P); await P.fill('#m-mission', 'Vol Bastia'); await P.click('#m-tri'); await P.waitForTimeout(150);
  verif('en quittant la case : mission et sauvegarde renommées (comme « Renommer »)', [(await missions(P)).find(m => m.id === mNom).nom, (await sauvegardes(P))[mNom].mission.nom], ['Vol Bastia', 'Vol Bastia']);
  await P.click('#m-charger'); await P.waitForTimeout(150);
  vrai('Charger Mission : nouveau nom', (await P.$$eval('#mi-liste .mi-nom', t => t.map(x => x.textContent))).includes('Vol Bastia'));
  await P.click('#mi-f');
  await menu(P);
  vrai('menu sans défilement', await P.$eval('#menu', m => m.scrollHeight <= m.clientHeight));

  console.log('— C143 : « Sauvegarde Mission » en bleu vif');
  const bt = await P.$$eval('#sec-mission .m-doc button', t => t.map(x => [x.textContent, getComputedStyle(x).backgroundColor, getComputedStyle(x).color, Number(getComputedStyle(x).fontWeight) >= 700]));
  verif('couleurs : vert, bleu vif, orange ; texte blanc gras', bt, [['Nouvelle Mission', 'rgb(21, 128, 61)', 'rgb(255, 255, 255)', true], ['Sauvegarde Mission', 'rgb(30, 111, 217)', 'rgb(255, 255, 255)', true], ['Charger Mission', 'rgb(180, 83, 9)', 'rgb(255, 255, 255)', true]]);
  const bandeau = await P.$eval('#sec-mission h4', x => getComputedStyle(x).backgroundColor);
  vrai('pas la couleur des bandeaux de titre', bt[1][1] !== bandeau, bandeau);
  const ct = contraste(bt[1][1], bt[1][2]);
  vrai('contraste texte blanc ≥ 4,5', ct >= 4.5, ct.toFixed(2));

  console.log('— C145 : champ « N° de FDM ou Nom Mission »');
  const ch = await P.evaluate(() => { const l = document.querySelector('#m-fdm').closest('label'); return [l.querySelector('span').textContent, document.querySelector('#m-fdm').placeholder]; });
  verif('titre et indication (v1.54 : sans n° de FDM, le nom qui sert au partage)', ch, ['N° de FDM ou Nom Mission', `nom : ${await P.inputValue('#m-mission')}`]);
  { const nomP = await P.inputValue('#m-mission'); await P.fill('#m-mission', 'Mission du 21/12'); await P.press('#m-mission', 'Enter'); await P.waitForTimeout(150);
    verif('ni FDM ni nom de partage : message orange, indication', [await P.textContent('#m-etat .att'), await P.getAttribute('#m-fdm', 'placeholder')], ['Saisis un n° de FDM ou un nom de mission pour exporter ou importer', '000/2026 ou nom']);
    await P.fill('#m-mission', nomP); await P.press('#m-mission', 'Enter'); await P.waitForTimeout(150); }
  await P.fill('#m-fdm', 'Mission Feux Corse 2030'); // 23 caractères
  vrai('un nom d\'une vingtaine de caractères tient en entier dans la case', await P.$eval('#m-fdm', x => x.scrollWidth <= x.clientWidth + 1), await P.$eval('#m-fdm', x => `${x.scrollWidth}/${x.clientWidth}`));
  await P.fill('#m-fdm', ''); await P.click('#m-tri');
  vrai('trigramme : sa case inchangée (136 px)', (await P.$eval('#m-tri', x => Math.round(x.getBoundingClientRect().width))) === 136);
  vrai('menu sans défilement', await P.$eval('#menu', m => m.scrollHeight <= m.clientHeight));
  if (CAPT) { await P.fill('#m-fdm', 'Feux Corse'); await P.press('#m-fdm', 'Enter'); await P.waitForTimeout(150); await P.screenshot({ path: path.join(CAPT, '1-menu-nom-boutons-fdm-ou-nom.png') }); await P.fill('#m-fdm', ''); await P.press('#m-fdm', 'Enter'); await P.waitForTimeout(150); }
  await fermerMenu(P);

  console.log('— C145 : export / import par NOM, puis par n° de FDM (2e iPad simulé)');
  const X = await ipad('ipad-x', 'XYZ'), Y = await ipad('ipad-y', 'KLM');
  const partage = async (p, texte) => { await menu(p); await p.fill('#m-fdm', ''); await p.locator('#m-fdm').pressSequentially(texte); await p.press('#m-fdm', 'Enter'); await p.waitForTimeout(150); };
  const exporter = async p => { await menu(p); await p.evaluate(() => { document.querySelector('#toast').textContent = ''; }); await p.click('#m-exporter'); await p.waitForFunction(() => /exportée|NAS|nom|Saisis/.test(document.querySelector('#toast').textContent), null, { timeout: 10000 }); return p.textContent('#toast'); };
  const importer = async p => { await menu(p); await p.evaluate(() => { document.querySelector('#toast').textContent = ''; }); await p.click('#m-importer'); await p.waitForFunction(() => /importée|NAS|nom|Saisis|Rien/.test(document.querySelector('#toast').textContent), null, { timeout: 10000 }); return p.textContent('#toast'); };
  await nouvelle(X, 'Préparation');
  await partage(X, 'Feux Corse');
  { const idX = (await etat(X)).mission; verif('X : nom accepté dans la case', [await X.inputValue('#m-mission'), (await missions(X)).find(m => m.id === idX).nom], ['Feux Corse', 'Feux Corse']); }
  await siege(X, 'siege:1:0'); await siege(X, 'siege:1:1'); await siege(X, 'siege:2:0');
  const appels0 = s.etat.appelsNas;
  verif('X : export par nom', await exporter(X), 'Mission exportée : 1 étape.');
  vrai('X : appels au NAS (faux)', s.etat.appelsNas > appels0);
  if (!RELAIS) {
    const cles = Object.keys(s.etat.nas.missions);
    vrai('le NAS reçoit une clé au format d\'un n° de FDM, d\'« année » 5000 à 9999 (jamais une vraie FDM)', cles.length === 1 && /^\d{3}\/[5-9]\d{3}$/.test(cles[0]), JSON.stringify(cles));
  }
  const chX = JSON.stringify((await etat(X)).charges);
  await nouvelle(Y, 'Réception 1');
  await partage(Y, '  feux   CORSÉ ');
  verif('Y : nom écrit autrement (majuscules, accent, espaces) gardé proprement', await Y.inputValue('#m-mission'), 'feux CORSÉ');
  verif('Y : import par le même nom écrit autrement → la mission de X est retrouvée', [await importer(Y), JSON.stringify((await etat(Y)).charges)], ['Mission importée : 1 étape.', chX]);
  await partage(Y, 'Feux Nord');
  { const t = await importer(Y); verif('Y : autre nom → rien sur le NAS', t, 'Rien n\'a encore été exporté pour « Feux Nord » : rien ne change.'); }
  // par n° de FDM, comme avant
  await nouvelle(X, 'Avec FDM');
  await partage(X, '0322030');
  verif('X : n° de FDM mis en forme comme avant', await X.inputValue('#m-fdm'), '032/2030');
  await siege(X, 'siege:4:0');
  verif('X : export par n° de FDM', await exporter(X), 'Mission exportée : 1 étape.');
  if (!RELAIS) vrai('le NAS reçoit le n° de FDM tel quel (missions déjà exportées retrouvées à l\'identique)', Object.keys(s.etat.nas.missions).includes('032/2030'), JSON.stringify(Object.keys(s.etat.nas.missions)));
  const chX2 = JSON.stringify((await etat(X)).charges);
  await nouvelle(Y, 'Réception 2');
  await partage(Y, '0322030');
  verif('Y : import par n° de FDM', [await importer(Y), JSON.stringify((await etat(Y)).charges)], ['Mission importée : 1 étape.', chX2]);
  if (!RELAIS) {
    // deux noms différents qui tomberaient sur la même clé du NAS : l'appli refuse au lieu de mélanger
    const cle = Object.keys(s.etat.nas.missions).find(k => k !== '032/2030');
    for (const et of Object.values(s.etat.nas.missions[cle].etapes)) for (const v of et.versions) if (v.dj) { const d = JSON.parse(v.dj); d.partage = 'un autre nom'; v.dj = JSON.stringify(d); }
    for (const et of Object.values(s.etat.nas.missions[cle].etapes)) et.versions.push({ ...et.versions.at(-1), n: et.suivant++, quand: et.versions.at(-1).quand + 60 });
    await nouvelle(Y, 'Réception 3');
    await partage(Y, 'Feux Corse');
    const avantY = JSON.stringify((await etat(Y)).charges);
    verif('nom différent sur la même clé : refus clair, rien ne change', [await importer(Y), JSON.stringify((await etat(Y)).charges)], ['Ce nom de mission est déjà utilisé sur le NAS par une autre mission : choisis un autre nom (ou un n° de FDM).', avantY]);
  }
  verif('champ : signes interdits retirés en tapant', await (async () => { await partage(Y, 'Vol#Été!2'); return Y.inputValue('#m-mission'); })(), 'VolÉté2');
  await fermerMenu(Y);

  console.log('— C144 : pastille du rang zone hélice dans la fenêtre du rang');
  const pastilles = async p => p.$$eval('#rg .ch', t => t.map(x => { const c = getComputedStyle(x); return [x.textContent.replace('✓ ', ''), x.classList.contains('helice'), c.borderTopStyle, c.borderTopColor, x.classList.contains('cur') ? c.color : '', c.backgroundColor]; }));
  const rouge = 'rgb(221, 17, 17)';
  for (const [av, attendu] of [['MILAN 78', '7'], ['MILAN 73', '5']]) {
    await fermerMenu(P); await P.selectOption('#indicatif', av); await P.click('#versions [data-version="Pax"]'); await P.waitForTimeout(120);
    await P.click('[data-k="rang:0"]'); await P.waitForTimeout(120);
    let t = await pastilles(P);
    const h = t.find(x => x[1]);
    verif(`${av} : pastille zone hélice = rang ${attendu}, pointillés rouges`, h && h.slice(0, 4), [attendu, true, 'dashed', rouge]);
    vrai(`${av} : une seule pastille en pointillés rouges`, t.filter(x => x[3] === rouge).length === 1);
    await P.click(`#rg .ch.helice`); await P.waitForTimeout(80);
    t = await pastilles(P);
    const hs = t.find(x => x[1]);
    verif(`${av} : sélectionnée → fond bleu foncé ✓, pointillés rouges conservés`, [hs[5], hs[2], hs[3], await P.textContent('#rg .ch.helice')], ['rgb(11, 79, 138)', 'dashed', rouge, `✓ ${attendu}`]);
    vrai(`${av} : la fenêtre tient à 786 sans défiler`, await P.evaluate(() => { const f = document.querySelector('#fenetre'); return f.scrollHeight <= f.clientHeight + 1 && f.getBoundingClientRect().bottom <= 786; }));
    if (CAPT && av === 'MILAN 78') await P.screenshot({ path: path.join(CAPT, '3-fenetre-rang-zone-helice.png') });
    await P.click('#rg-a'); await P.waitForTimeout(80);
    await P.click('[data-k="rang:4"]'); await P.waitForTimeout(120);
    t = await pastilles(P);
    const hc = t.find(x => x[1]);
    verif(`${av} : rang hélice en cours → pointillés rouges + chiffre grisé`, [hc[0], hc[2], hc[3], hc[4]], [attendu, 'dashed', rouge, 'rgb(154, 165, 178)']);
    await P.click('#rg-a'); await P.waitForTimeout(80);
  }

  verif('aucune erreur dans les pages', erreurs, []);
  await b.close(); s.srv.close();
  console.log(`\n${n - ko}/${n} vérifications réussies.  (${Math.round((Date.now() - debut) / 1000)} s)`);
  process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
