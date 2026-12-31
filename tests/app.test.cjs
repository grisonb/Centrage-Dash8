// Tests de bout en bout dans WebKit (moteur de Safari), profil iPad paysage, sans réseau extérieur.
// Lancer : outils/nodew.sh tests/app.test.cjs
const fs = require('node:fs');
const path = require('node:path');
const { webkit, demarrerServeur, IPAD, RACINE, protegerNas } = require('./commun.cjs');

const SORTIES = path.join(RACINE, 'tests', 'sorties');
fs.mkdirSync(SORTIES, { recursive: true });
let ko = 0, n = 0;
const verif = (nom, obtenu, attendu) => {
  n++;
  const ok = JSON.stringify(obtenu) === JSON.stringify(attendu);
  if (!ok) ko++;
  console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(obtenu)}${ok ? '' : '  (attendu ' + JSON.stringify(attendu) + ')'}`);
};
const vrai = (nom, cond, detail = '') => verif(nom + (detail ? ` [${detail}]` : ''), !!cond, true);

(async () => {
  const s = await demarrerServeur();
  const b = await webkit.launch();
  const ctx = await b.newContext(IPAD);
  await protegerNas(ctx); // v1.9 : jamais d'appel au NAS
  const p = await ctx.newPage();
  const erreurs = [];
  p.on('pageerror', e => erreurs.push(e.message));
  p.on('console', m => { if (m.type() === 'error') erreurs.push(m.text()); });
  const etat = () => p.evaluate(() => window.__app.etat());
  const calc = () => p.evaluate(() => { const r = window.__app.calcul(); return { ok: r.ok, c: r.c, rouges: r.ok ? [...r.rouges] : [] }; });
  const capture = nom => p.screenshot({ path: path.join(SORTIES, nom + '.png') });
  const feuille = async () => { await p.click('#btn-menu'); await p.waitForTimeout(250); await p.click('#btn-feuille'); }; // v1.8 : dans le menu ☰
  const pave = async chiffres => { for (const t of String(chiffres)) await p.click(`#fenetre .kp button[data-t="${t}"]`); };

  await p.goto(s.url);
  await p.waitForFunction(() => window.__app);
  // v1.21 (C117 à C119) : plus de pastille du total ; détail en colonnes, lu ici [première ligne, « nom masse · nom masse »]
  const pastillesTxt = () => p.$$eval('#resume .pst', t => t.map(x => [x.querySelector(':scope > b').textContent, [...x.querySelectorAll('.col-d')].map(c => c.querySelector('i').textContent + ' ' + c.querySelector('b').textContent).join(' · ')].map(v => v.replace(/[\u202f\u00a0]/g, ' '))));

  // ---------------------------------------------------------------- écran principal
  console.log('— Écran principal');
  verif('7 versions', await p.locator('#versions .chip').count(), 7);
  verif('version Pax active', await p.textContent('#versions .chip.on'), 'Pax');
  verif('10 indicatifs MILAN 73 à 80', await p.$$eval('#indicatif option', o => o.map(x => x.value)), ['MILAN 73', 'MILAN 74', 'MILAN 75', 'MILAN 76', 'MILAN 77', 'MILAN 78', 'MILAN 79', 'MILAN 80']);
  verif('C39 liste des avions affichée « M73 » à « M80 » (v1.20 : + immatriculation et MR / MRE)', await p.$$eval('#indicatif option', o => o.map(x => x.textContent.split(' · ')[0])), ['M73', 'M74', 'M75', 'M76', 'M77', 'M78', 'M79', 'M80']);
  const PHRASE = 'Outil personnel de vérification, basé sur le tableur Rév. 34. Ne remplace pas le document officiel sans accord de la compagnie.';
  verif('titre : version et révision du tableur', await p.textContent('#rev-titre'), 'v1.54 · Rév. 34');
  vrai('C31 phrase d\'avertissement supprimée en bas', (await p.locator('#apropos, footer').count()) === 0 && !(await p.textContent('body')).includes('Outil personnel'));
  verif('C24 plus de bouton ⓘ « À propos »', await p.locator('#btn-apropos').count(), 0);
  verif('icônes déclarées', await p.$$eval('link[rel="apple-touch-icon"], link[rel="icon"]', l => l.map(x => x.getAttribute('href')).sort()),
    ['icones/app-152.png', 'icones/app-16.png', 'icones/app-167.png', 'icones/app-180.png', 'icones/app-180.png', 'icones/app-32.png']);
  for (const ic of ['16', '32', '152', '167', '180', '192', '512']) {
    const t = await p.evaluate(async n => { const r = await fetch(`icones/app-${n}.png`); const im = await createImageBitmap(await r.blob()); return [r.status, im.width, im.height]; }, ic);
    verif(`icône ${ic} px`, t, [200, +ic, +ic]);
  }
  await p.selectOption('#indicatif', 'MILAN 73');
  const imm73 = await p.textContent('#immat');
  vrai('MILAN 73 : immatriculation (v1.20 : sans MR, sous le bouton)', imm73 === 'F-ZBMC', imm73);
  verif('MR : rangs 1 à 16', await p.$$eval('[data-k^="rang:"] text', t => t.filter(x => /^\d+$/.test(x.textContent)).map(x => +x.textContent)), Array.from({ length: 16 }, (_, i) => i + 1));
  await p.selectOption('#indicatif', 'MILAN 78');
  verif('MRE : rangs 3 à 19 sans 13', await p.$$eval('[data-k^="rang:"] text', t => t.filter(x => /^\d+$/.test(x.textContent)).map(x => +x.textContent)), [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15, 16, 17, 18, 19]);
  vrai('zone hélice affichée', (await p.textContent('#cabine')).includes('zone hélice'));
  verif('penderie 30 kg de base', (await p.textContent('[data-k="soute:pend"]')).trim(), 'P30kg');

  // ---------------------------------------------------------------- v1.2 : saisies de la ligne vol (C2 à C5)
  console.log('— Saisies de la ligne vol');
  const valeur = sel => p.$eval(sel, e => e.value);
  await p.type('#trajet', 'lfmq');
  verif('C2 trajet : tiret posé après la 4e lettre', await valeur('#trajet'), 'LFMQ-');
  await p.keyboard.press('Backspace');
  verif('C2 trajet : effacer revient avant le tiret', await valeur('#trajet'), 'LFMQ');
  await p.type('#trajet', 'lfkb9xyz');
  verif('C2 trajet : majuscules, lettres seules, 9 caractères', await valeur('#trajet'), 'LFMQ-LFKB');
  verif('C2 trajet : clavier lettres en majuscules', await p.$eval('#trajet', e => [e.getAttribute('autocapitalize'), e.maxLength]), ['characters', 9]);
  await p.type('#vol', '1a2');
  verif('C3 n° de vol : chiffres seulement', await valeur('#vol'), '12');
  verif('C3 n° de vol : clavier numérique, centré, petite case', await p.$eval('#vol', e => [e.inputMode, getComputedStyle(e).textAlign, e.getBoundingClientRect().width < 70]), ['numeric', 'center', true]);
  verif('C4 date du jour pré-remplie', await valeur('#date'), new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: '2-digit' }));
  await p.fill('#date', ''); await p.type('#date', '321326');
  verif('C4 date impossible affichée', await valeur('#date'), '32/13/26');
  vrai('C4 date impossible : case rouge', await p.$eval('#date', e => e.classList.contains('faux')));
  await p.fill('#date', ''); await p.type('#date', '171226');
  verif('C4 date 171226', await valeur('#date'), '17/12/26');
  vrai('C4 date valable : plus rouge', !(await p.$eval('#date', e => e.classList.contains('faux'))));
  verif('C4 clavier numérique', await p.$eval('#date', e => e.inputMode), 'numeric');
  await p.type('#equipage', 'aaabbbcccdddeeefff');
  verif('C5/C13 équipage : « / » tous les 3, 4 trigrammes max', await valeur('#equipage'), 'AAA/BBB/CCC/DDD');
  vrai('C5 équipage : tout est visible dans la case', await p.$eval('#equipage', e => e.scrollWidth <= e.clientWidth + 1));
  await p.fill('#equipage', ''); await p.type('#equipage', 'aaa1bbb');
  verif('en-tête enregistré', (({ trajet, vol, date, equipage }) => ({ trajet, vol, date, equipage }))(await etat()), { trajet: 'LFMQ-LFKB', vol: '12', date: '17/12/26', equipage: 'AAA/BBB' });
  await capture('01-ecran-principal');

  // ---------------------------------------------------------------- fenêtre de rang : PAX + reproduire
  console.log('— Fenêtre de rang');
  await p.click('[data-k="rang:0"]');
  verif('titre', await p.textContent('#fenetre h2'), 'Rang 3');
  await p.click('#fenetre [data-a="3"]');
  verif('enfants grisés au-delà de 4 personnes', await p.$$eval('#fenetre [data-e]', t => t.map(x => x.disabled)), [false, false, true, true, true]);
  await p.click('#fenetre [data-e="1"]');
  vrai('total du rang 290 kg', (await p.textContent('#fenetre')).includes('3 × 85 + 1 × 35 = 290 kg'));
  await p.click('#fenetre [data-j="1"]'); await p.click('#fenetre [data-j="2"]');
  verif('rangs choisis en bleu foncé', await p.$$eval('#fenetre .ch.sel', t => t.map(x => x.textContent)), ['✓ 4', '✓ 5']);
  verif('rang courant en pointillés', await p.textContent('#fenetre .ch.cur'), '3');
  await capture('02-fenetre-rang-pax');
  await p.click('#rg-ok');
  let e = await etat(), c = (await calc()).c;
  verif('rangs 3, 4, 5 = 3 A + 1 E', [82, 83, 84].map(r => [e.charges.Pax['O' + r], e.charges.Pax['P' + r]]), [[3, 1], [3, 1], [3, 1]]);
  verif('masse des rangs (moteur)', [c.S82, c.S83, c.S84], [290, 290, 290]);
  verif('résumé (v1.18 : kg dans le détail ; v1.17 C98 : 3 pastilles, charge totale passagers compris)', await pastillesTxt(), [['12 pax 870 kg', '9 Ad 765 kg · 3 Enf 105 kg · Bag 0 kg'], ['Cargo 0 kg', 'Cab 0 kg · CPT3 0 kg · CPT4 0 kg']]);
  verif('sièges bleus A / orange E au rang 3', await p.$$eval('[data-k^="siege:0:"] rect[fill="#1d5fd1"]', t => t.length) / 2 + '/' + await p.$$eval('[data-k^="siege:0:"] rect[fill="#e07b00"]', t => t.length) / 2, '3/1');

  // CARGO
  await p.click('[data-k="rang:5"]');
  await p.click('#fenetre [data-mode="cargo"]');
  await pave('150');
  verif('pavé cargo avec « kg » (C8)', await p.textContent('#rg-b'), '150kg');
  await capture('03-fenetre-rang-cargo');
  await p.click('#rg-ok');
  e = await etat(); c = (await calc()).c;
  verif('cargo dans la colonne B du rang 8', [e.charges.Pax.Q87, c.S87], [150, 150]);
  vrai('sièges marron et kg au-dessus du fuselage (v1.12)', (await p.$$eval('[data-k^="siege:5:"] rect[fill="#8a5a2b"]', t => t.length)) === 8 && (await p.textContent('[data-k="rang:5"].masse')).includes('150 kg'));
  // ---- v1.3 : compteur total avion (C11) et Annuler (C12)
  console.log('— Compteur et Annuler (v1.3)');
  const totalEcran = () => p.textContent('#resume').then(t => t.replace(/\u202f/g, ' '));
  // v1.21 (C121) : case pax de la fenêtre en colonnes : « N pax X kg | A Ad · E Enf · Bag »
  const lireTotal = async () => (await p.textContent('#rg-total > b')).replace(/[\u202f\u00a0]/g, ' ') + ' | ' + (await p.$$eval('#rg-total .col-d i', t => t.map(x => x.textContent).join(' · ')));
  const AD_ENF = /(\d+) Ad[\d ]+kg(\d+) Enf/; // résumé de l'écran (colonnes « 9 Ad / 765 kg », « 3 Enf / 105 kg »)
  const resume0 = await totalEcran(); const e0 = await etat();
  const [, a0, en0] = resume0.match(AD_ENF).map(Number);
  await p.click('[data-k="rang:10"]');
  vrai('C11 plus de « N sièges » en haut', !(await p.textContent('#fenetre .entete-f')).includes('sièges'));
  verif('C11 total avion à l\'ouverture = résumé', await lireTotal(), `${a0 + en0} pax ${(a0 * 85 + en0 * 35).toLocaleString('fr-FR').replace(/\s/g, ' ')} kg | ${a0} Ad · ${en0} Enf · Bag`);
  await p.click('#fenetre [data-a="2"]');
  vrai('C11 +2 adultes immédiatement', (await lireTotal()).startsWith(`${a0 + en0 + 2} pax`));
  await p.click('#fenetre [data-e="1"]');
  vrai('C11 +1 enfant immédiatement', (await lireTotal()).includes(`${en0 + 1} Enf`));
  await p.click('#fenetre [data-j="11"]'); await p.click('#fenetre [data-j="12"]');
  vrai('C11 reproduction à 2 rangs comptée avant OK', (await lireTotal()).startsWith(`${a0 + en0 + 9} pax`));
  verif('C11 rien n\'est encore enregistré', JSON.stringify((await etat()).charges), JSON.stringify(e0.charges));
  await p.click('#fenetre [data-mode="cargo"]');
  vrai('C11 CARGO : le rang ne compte plus de passagers', (await lireTotal()).startsWith(`${a0 + en0} pax`));
  await p.click('#fenetre [data-mode="pax"]');
  await capture('03b-fenetre-rang-total');
  verif('C12 trois boutons : Vider, Annuler, OK', await p.$$eval('#fenetre .actions button', t => t.map(x => x.textContent)), ['Vider le rang', 'Annuler', 'OK']);
  vrai('C12 OK est le plus grand', await p.evaluate(() => { const [v, a, o] = [...document.querySelectorAll('#fenetre .actions button')].map(x => x.getBoundingClientRect().width); return o > a && o > v; }));
  await p.click('#rg-a');
  verif('C12 Annuler : rien ne change (rangs cochés compris)', JSON.stringify(await etat()), JSON.stringify(e0));
  verif('C12 Annuler : résumé inchangé', await totalEcran(), resume0);
  await p.click('[data-k="rang:10"]'); await p.click('#fenetre [data-a="2"]'); await p.click('#fenetre [data-j="11"]');
  const prevu = await lireTotal(); await p.click('#rg-ok');
  { const [, pa, pe] = prevu.match(/(\d+) Ad · (\d+) Enf/); const [, ra, re] = (await totalEcran()).match(AD_ENF);
    verif('C11 après OK, le résumé montre le total annoncé', [ra, re], [pa, pe]); }
  await p.click('[data-k="rang:10"]'); await p.click('#rg-v'); await p.click('[data-k="rang:11"]'); await p.click('#rg-v');
  await p.click('[data-k="soute:pend"]');
  vrai('C12 Annuler dans le pavé des soutes', (await p.locator('#pv-a').textContent()) === 'Annuler');
  await p.click('#pv-a');

  // Vider
  await p.click('[data-k="rang:1"]'); await p.click('#rg-v');
  e = await etat();
  verif('rang 4 vidé', [e.charges.Pax.O83, e.charges.Pax.P83], [undefined, undefined]);
  // Reproduire refusé faute de sièges : sans objet en Pax (4 sièges partout), testé en Combi plus bas.

  // CO, stewards, soutes
  await p.click('[data-k="co"]'); e = await etat(); verif('CO adulte', [e.charges.Pax.P77, e.charges.Pax.R77], [1, undefined]);
  await p.click('[data-k="co"]'); e = await etat(); verif('CO enfant', [e.charges.Pax.P77, e.charges.Pax.R77], [undefined, 1]);
  await p.click('[data-k="steward:P78"]'); await p.click('[data-k="steward:P79"]');
  c = (await calc()).c; verif('stewards 85 kg chacun', [c.S78, c.S79], [85, 85]);
  await p.click('[data-k="soute:pend"]'); await pave('20'); await p.click('#pv-ok');
  c = (await calc()).c; verif('penderie 30 + 20', c.S98, 50);
  await p.click('[data-k="soute:cpt4"]'); await pave('100'); await p.click('#pv-ok');
  c = (await calc()).c; verif('CPT 4 = saisie + lest', c.S102, 100 + c.H9);
  vrai('« dont lest » affiché', (await p.textContent('[data-k="soute:cpt4"]')).includes(`dont lest ${c.H9}`));

  // Carburant
  await p.click('#v-dl'); await pave('4500'); await p.click('#pv-ok');
  await p.click('#v-etape'); await pave('1800'); await p.click('#pv-ok');
  c = (await calc()).c; verif('carburants', [c.H13, c.AI9], [4500, 1800]);
  verif('% MAC D/L affiché (2 décimales)', await p.textContent('#mac-dl span'), c.AK45.toFixed(2).replace('.', ','));
  verif('% MAC ATT affiché', await p.textContent('#mac-att span'), c.AK46.toFixed(2).replace('.', ','));
  verif('masse décollage affichée au kg', (await p.textContent('[data-jauge="Décollage"] b')).replace(/\s/g, ''), Math.round(c.H39) + 'kg');
  verif('enveloppe : 3 points', await p.$$eval('#graphe text', t => t.filter(x => /^(D\/L|ATT|ZFW) /.test(x.textContent)).length), 3);
  const v0 = await p.textContent('#verdict');
  vrai('hors enveloppe à l\'atterrissage et sans carburant (13,797 et 11,15 < 13,8)', v0.includes('ATT 13,797 % trop avant (limite 13,8 %)') && v0.includes('ZFW 11,15 % trop avant'), v0);
  vrai('% MAC ATT en rouge, D/L en vert', await p.$eval('#mac-att', d => d.classList.contains('hors')) && !(await p.$eval('#mac-dl', d => d.classList.contains('hors'))));
  await capture('04-centrage-rempli');

  // C25 : plus de « CDM et remarques » ni de « Détail du calcul » ; anciennes données CDM ignorées
  verif('C25/C29 boutons supprimés', await p.locator('#btn-cdm, #btn-detail, #btn-apercu, #btn-imprimer').count(), 0);
  const avant = c.H35;
  await p.evaluate(() => { const e = window.__app.etat(); e.cdm[0].masse = '50'; e.cdm[1].masse = '-20'; e.notes[0] = 'Note ancienne'; e.prepare = 'ZZZ'; });
  await p.click('#versions [data-version="Pax"]');
  c = (await calc()).c; verif('C25 CDM enregistrés ignorés (calcul inchangé, total vide)', [c.H35, c.U49 || 0], [avant, 0]);

  // ---------------------------------------------------------------- alertes
  console.log('— Alertes');
  await p.click('[data-k="rang:0"]');
  await p.click('#fenetre [data-e="0"]');
  await p.click('#fenetre [data-a="4"]');
  for (let j = 1; j < 16; j++) await p.click(`#fenetre [data-j="${j}"]`);
  await p.click('#rg-ok');
  await p.click('#v-dl'); await pave('8000'); await p.click('#pv-ok');
  verif('le pavé remplace l\'ancienne valeur', (await calc()).c.H13, 8000);
  await p.click('#v-dl'); await p.click('#fenetre [data-t="⌫"]'); await pave('5'); await p.click('#pv-ok');
  verif('effacer puis compléter', (await calc()).c.H13, 8005);
  const r = await calc();
  vrai('case rouge H39 (décollage)', r.rouges.includes('H39'));
  vrai('jauge décollage rouge', (await p.getAttribute('[data-jauge="Décollage"] .fill', 'style')).includes('rgb(196, 22, 28)') || (await p.getAttribute('[data-jauge="Décollage"] .fill', 'style')).includes('#c4161c'));
  vrai('charge disponible négative en rouge', await p.$eval('#dispo', d => d.classList.contains('neg')));
  // v1.25 (C127) : plus de bandeau des cases rouges : l'alerte se voit sur la barre et la pastille Décollage (clignotantes)
  vrai('alerte « masse au décollage » : barre Décollage en alerte (clignote)', await p.$eval('[data-jauge="Décollage"]', g => g.classList.contains('alerte')));
  await capture('07-alertes');
  // Max du jour supérieur au structural → case rouge comme le tableur
  await p.click('#v-tow'); await pave('30000'); await p.click('#pv-ok');
  vrai('max du jour > structural en rouge', await p.$eval('#v-tow', b => b.classList.contains('rouge')));
  await p.click('#v-tow'); await p.click('#pv-r');
  verif('remis au max structural', (await calc()).c.AC8, (await calc()).c.AE7);

  // ---------------------------------------------------------------- enveloppe
  console.log('— Enveloppe');
  await p.click('#btn-liste'); await p.click('#l-n'); await p.click('#et-non');
  await p.click('[data-k="soute:cpt3"]'); await pave('1000'); await p.click('#pv-ok');
  await p.click('[data-k="soute:cpt4"]'); await pave('454'); await p.click('#pv-ok');
  await p.click('#v-dl'); await pave('500'); await p.click('#pv-ok');
  await p.click('#v-etape'); await pave('300'); await p.click('#pv-ok');
  const v = await p.textContent('#verdict');
  vrai('bandeau rouge « trop arrière »', v.includes('Hors enveloppe') && v.includes('trop arrière') && v.includes('(limite 36 %)'), v);
  vrai('% MAC D/L en rouge', await p.$eval('#mac-dl', d => d.classList.contains('hors')));
  await capture('08-hors-enveloppe');

  // ---------------------------------------------------------------- étape suivante et liste
  console.log('— Étape suivante, liste');
  await p.fill('#trajet', ''); await p.type('#trajet', 'lfthlfkb'); await p.fill('#vol', ''); await p.type('#vol', '12');
  const id1 = (await etat()).id;
  const avE = await etat();
  // C21 : la fenêtre « Étape suivante » et ses 3 boutons
  await p.click('#btn-liste'); await p.click('#l-n');
  verif('C21 question', (await p.textContent('#fenetre')).includes('Copier le chargement de l\'étape précédente ?'), true);
  verif('C21 trois boutons', await p.$$eval('#fenetre .choix-corbeille button', t => t.map(x => x.querySelector('b')?.textContent || x.textContent)), ['Oui, copier', 'Non, cabine vide', 'Annuler']);
  verif('C21 Annuler sur fond rouge', await p.$eval('#et-annuler', b => [getComputedStyle(b).backgroundColor, getComputedStyle(b).color]), ['rgb(211, 47, 47)', 'rgb(255, 255, 255)']);
  await p.click('#et-annuler');
  verif('C21 Annuler : rien ne change', JSON.stringify(await etat()), JSON.stringify(avE));
  await p.click('#btn-liste'); await p.click('#l-n'); await p.click('#et-non');
  e = await etat();
  verif('C21 Non : cabine vide', Object.values(e.charges).flatMap(Object.keys).length, 0);
  verif('C21 Non : trajet, vol + 1, gardés', [e.trajet, e.vol, e.date, e.equipage, JSON.stringify(e.maxJour), e.indicatif, e.version, e.carbu.dl],
    ['LFKB-', '13', avE.date, avE.equipage, JSON.stringify(avE.maxJour), avE.indicatif, avE.version, null]);
  verif('C21 trajet affiché « LFKB- », il reste l\'arrivée', await p.$eval('#trajet', x => x.value), 'LFKB-');
  vrai('C21 nouveau centrage', e.id !== id1);
  await p.click('#btn-liste'); await p.click(`#l-liste [data-ouvrir="${id1}"]`);
  const sansDate = x => JSON.stringify({ ...x, modifie: 0 });
  verif('C21 étape précédente intacte', sansDate(await etat()), sansDate(avE));
  await p.click('#btn-liste'); await p.click('#l-n'); await p.click('#et-oui');
  e = await etat();
  vrai('nouvelle copie (Oui, copier)', e.id !== id1 && e.charges.Pax.O101 === 1000 && JSON.stringify(e.charges) === JSON.stringify(avE.charges));
  // v1.14 (C74) : « Étape suivante » ajoute à la fin : le n° 13 existe déjà (étape créée par « Non ») → 14
  verif('C21 Oui : trajet et vol (n° qui suit la dernière étape)', [e.trajet, e.vol], ['LFKB-', '14']);
  verif('carburants vidés', e.carbu, { dl: null, etape: null });
  vrai('carburants clignotent', await p.$eval('#v-dl', b => b.classList.contains('clignote')) && await p.$eval('#v-etape', b => b.classList.contains('clignote')));
  await p.click('#v-dl'); await pave('600'); await p.click('#pv-ok');
  await p.click('#v-etape'); await pave('300'); await p.click('#pv-ok');
  vrai('ne clignotent plus après saisie', !(await p.$eval('#v-dl', b => b.classList.contains('clignote'))));
  await p.click('#btn-liste');
  const nb = await p.locator('#l-liste [data-ouvrir]').count();
  vrai('liste des centrages', nb >= 3, String(nb));
  await p.click(`#l-liste [data-ouvrir="${id1}"]`);
  verif('centrage rouvert', (await etat()).id, id1);
  await p.reload(); await p.waitForFunction(() => window.__app);
  verif('conservé après rechargement', (await etat()).id, id1);

  // ---------------------------------------------------------------- v1.2 : zoom, couleurs, kg, masses, corbeille
  console.log('— Version 1.2');
  vrai('C1 zoom bloqué (viewport)', /maximum-scale=1/.test(await p.getAttribute('meta[name=viewport]', 'content')) && /user-scalable=no/.test(await p.getAttribute('meta[name=viewport]', 'content')));
  verif('C1 double toucher sans zoom (touch-action)', await p.evaluate(() => [getComputedStyle(document.body).touchAction, getComputedStyle(document.querySelector('#cabine svg')).touchAction]), ['pan-x pan-y', 'pan-x pan-y']);
  vrai('C1 champs ≥ 15 px (zoom à la saisie bloqué par maximum-scale=1)', (await p.$$eval('.yv2, .sel select', t => t.map(e => parseFloat(getComputedStyle(e).fontSize)))).every(x => x >= 15));
  verif('C1 deux touchers rapides = deux touchers', await p.evaluate(() => { let k = 0; const b = document.querySelector('#resume'); const f = () => k++; b.addEventListener('click', f); b.click(); b.click(); b.removeEventListener('click', f); return k; }), 2);
  const fond = sel => p.$eval(sel, e => getComputedStyle(e).backgroundColor);
  verif('C9 vol et avion en bleu pastel', [await fond('#trajet'), await fond('#indicatif')], Array(2).fill('rgb(219, 234, 254)'));
  verif('C169 (v1.37) max du jour : trois couleurs différentes, Sans Carburant violet', [new Set([await fond('#v-tow'), await fond('#v-ldw'), await fond('#v-zfw')]).size, await fond('#v-zfw')], [3, 'rgb(230, 224, 251)']);
  verif('C9 cases dans l\'avion restent jaunes', await p.$eval('[data-k="soute:pend"] rect', e => e.getAttribute('fill')), '#fff7b3');
  vrai('C8 « kg » dans la case max sans carburant', (await p.innerHTML('[data-champ="zfw"]')).includes('<span class="u">kg</span>'));
  await p.click('[data-champ="dl"]'); await pave('4900');
  verif('C8 « kg » dans le pavé', (await p.textContent('#pv')).replace(/\s/g, ''), '4900kg');
  await p.click('#pv-ok');
  verif('C8 carburant affiché « 4 900 kg »', (await p.textContent('[data-champ="dl"]')).replace(/\s/g, ''), '4900kg');
  await p.click('[data-k="soute:pend"]');
  await pave('20');
  // v1.15 (C87) : la case kg est blanche, dans le cadre jaune pâle du clavier
  verif('C8/C87 « kg » dans le pavé de la penderie (case blanche dans le cadre jaune du clavier)', [(await p.textContent('#pv')).replace(/\s/g, ''), await fond('#pv'), await fond('#fenetre .cadre-kp')], ['20kg', 'rgb(255, 255, 255)', 'rgb(255, 247, 179)']);
  await p.keyboard.press('Escape');
  const jD = '[data-jauge="Décollage"]';
  vrai('C7 masse / max en rouge', /\/ \d[\d ]* kg max/.test(await p.textContent(jD + ' .mx')) && (await p.$eval(jD + ' .mx', e => getComputedStyle(e).color)) === 'rgb(196, 22, 28)');
  vrai('C7 trait rouge au bout de la barre', (await p.locator(jD + ' .trait-max').count()) === 1);
  vrai('C7 marge sous la barre, plus de « max » gris', /^marge|^dépassement/.test((await p.textContent(jD + ' .gs')).trim()));

  console.log('— Corbeille');
  await p.fill('#trajet', ''); await p.type('#trajet', 'lfmqlfkb'); await p.fill('#vol', '7');
  await p.click('[data-k="rang:0"]'); await p.click('#fenetre [data-a="2"]'); await p.click('#rg-ok');
  await p.click('[data-champ="zfw"]'); await pave('25000'); await p.click('#pv-ok');
  const av0 = await etat();
  vrai('corbeille juste avant ☰, tout à droite (C33, C37)', await p.evaluate(() => document.querySelector('#btn-corbeille').previousElementSibling.id === 'etapes' && document.querySelector('#btn-corbeille').nextElementSibling.id === 'btn-menu' && !document.querySelector('#btn-menu').nextElementSibling));
  await p.click('#btn-corbeille');
  // v1.15 (C83) : « Réinitialiser Chargement », « Supprimer cette Étape », « Supprimer toutes les Étapes », Annuler
  verif('C83 3 choix + Annuler', await p.$$eval('#fenetre .choix-corbeille button', t => t.map(x => x.querySelector('b')?.textContent || x.textContent)), ['Réinitialiser Chargement', 'Supprimer cette Étape', 'Effacer toutes les Étapes', 'Annuler']); // v1.27 (C138) : « Effacer »
  vrai('C83 plus de « Tout effacer » ni de « liste Centrages »', !/Tout effacer|liste « Centrages »|Centrages/.test(await p.textContent('#fenetre')));
  await p.click('#cb-annuler');
  verif('Annuler : rien ne change', JSON.stringify(await etat()), JSON.stringify(av0));
  await p.click('#btn-corbeille'); await p.click('#cb-charge'); if (await p.locator('#cf-oui').count()) await p.click('#cf-oui') /* v1.28 (C141) : confirmation */;
  let e2 = await etat(); let c2 = (await calc()).c;
  verif('Réinitialiser Chargement : sièges, soutes vides, penderie 30', [Object.values(e2.charges).flatMap(Object.keys).length, c2.S98], [0, 30]);
  verif('Réinitialiser Chargement : le reste ne bouge pas', [e2.trajet, e2.vol, e2.date, e2.equipage, e2.carbu, e2.maxJour, e2.cdm, e2.indicatif, e2.version], [av0.trajet, av0.vol, av0.date, av0.equipage, av0.carbu, av0.maxJour, av0.cdm, av0.indicatif, av0.version]);
  verif('Réinitialiser Chargement : même étape (pas de nouvelle étape)', e2.id, av0.id);
  await p.click('#btn-corbeille'); await p.click('#cb-tout'); if (await p.locator('#cf-oui').count()) await p.click('#cf-oui') /* v1.28 (C141) : confirmation */;
  // v1.27 (C138) : modifications non sauvegardées : « Sauvegarder la mission en cours sur l'iPad ? » d'abord
  verif('C138 modifications non sauvegardées : la question d\'abord', await p.textContent('#fenetre h2'), 'Sauvegarder la mission en cours sur l\'iPad ?');
  await p.click('#sv-non');
  e2 = await etat(); c2 = (await calc()).c;
  verif('Effacer toutes les Étapes (page blanche) : nouvelle mission vide', [e2.trajet, e2.vol, e2.equipage, e2.carbu.dl, e2.carbu.etape, Object.keys(e2.maxJour).length, Object.values(e2.charges).flatMap(Object.keys).length], ['', '', '', null, null, 0, 0]);
  verif('Effacer toutes les Étapes (page blanche) : date du jour', e2.date, new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: '2-digit' }));
  verif('Effacer toutes les Étapes (page blanche) : max du jour = max structure (MILAN 78)', [c2.D36, c2.D40, c2.D44], [26308, 29574, 28123]);
  verif('Effacer toutes les Étapes (page blanche) : avion et version gardés', [e2.indicatif, e2.version], [av0.indicatif, av0.version]);
  verif('Effacer toutes les Étapes (page blanche) : étape 1 / 1', await p.textContent('#btn-liste'), 'Étape 1 / 1');

  // ---------------------------------------------------------------- v1.4 : C13 à C20
  console.log('— Version 1.4');
  await p.selectOption('#indicatif', 'MILAN 78'); await p.click('#versions [data-version="Pax"]');
  await p.click('#btn-corbeille'); await p.click('#cb-charge'); if (await p.locator('#cf-oui').count()) await p.click('#cf-oui') /* v1.28 (C141) : confirmation */;
  // C13 : cases ajustées au contenu
  for (const [id, t] of [['trajet', 'lfthlfkb'], ['vol', '12'], ['date', '171226'], ['equipage', 'aaabbbcccddd']]) {
    await p.fill('#' + id, ''); await p.type('#' + id, t);
    const [sw, cw, tw] = await p.$eval('#' + id, el => { const cs = getComputedStyle(el); const g = document.createElement('canvas').getContext('2d'); g.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; return [el.scrollWidth, el.clientWidth, g.measureText(el.value).width + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight)]; });
    vrai(`C13 ${id} : tout visible, juste la largeur du contenu`, sw <= cw + 1 && cw - tw < 14, `${cw} / ${Math.round(tw)}`);
  }
  verif('C13 équipage : 4 trigrammes maximum', await p.$eval('#equipage', x => x.value), 'AAA/BBB/CCC/DDD');
  // C16
  verif('C16 « Max … kg » en rouge', [await p.textContent('#s-zfw'), await p.textContent('#s-tow'), await p.textContent('#s-ldw'), await p.$eval('#s-zfw', x => getComputedStyle(x).color)],
    ['Max 26 308 kg', 'Max 29 574 kg', 'Max 28 123 kg', 'rgb(208, 0, 0)']);
  // C14
  c = (await calc()).c;
  verif('C14 masse de base', await p.textContent('#masse-base .l1 .v'), `${c.H11.toLocaleString('fr-FR').replace(/\s/g, ' ')} kg`);
  { const t = await p.textContent('#masse-base .l2'); const m = t.match(/^Vide ([\d ]+) kg \+ PNT ([\d ]+) kg \+ Penderie 30 kg \+ Lest ([\d ]+) kg$/);
    const nb = x => Number(x.replace(/\s/g, ''));
    vrai('C14 détail juste (Vide + PNT + Penderie + Lest = masse de base)', !!m && nb(m[1]) + nb(m[2]) + 30 + nb(m[3]) === c.H11, t); }
  // C17
  verif('C17 pastille verte', await p.$eval('[data-jauge="Décollage"] .pastille', x => [x.className, getComputedStyle(x).backgroundColor, getComputedStyle(x).color, getComputedStyle(x).borderTopColor]),
    ['pastille ok', 'rgb(227, 244, 230)', 'rgb(17, 17, 17)', 'rgb(26, 158, 74)']); // v1.20 (C110) : chiffres noirs
  vrai('C17 libellé et pastille sur une ligne', await p.$$eval('[data-jauge]', t => t.every(j => { const a = j.querySelector('.nom').getBoundingClientRect(), b = j.querySelector('.pastille').getBoundingClientRect(); return Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2) < 8; })));
  // C18 : vide
  verif('C18 résumé vide (v1.18 : kg dans le détail ; v1.17 : pastilles)', await pastillesTxt(), [['0 pax 0 kg', '0 Ad 0 kg · 0 Enf 0 kg · Bag 0 kg'], ['Cargo 0 kg', 'Cab 0 kg · CPT3 0 kg · CPT4 0 kg']]);

  // C19 / C20 : fenêtre du rang avec bagages
  await p.click('[data-k="rang:2"]');
  verif('C19 Annuler fond rouge, texte blanc', await p.$eval('#rg-a', b => [getComputedStyle(b).backgroundColor, getComputedStyle(b).color]), ['rgb(211, 47, 47)', 'rgb(255, 255, 255)']);
  verif('C19 Vider contour rouge, OK vert', await p.$eval('#rg-v', b => getComputedStyle(b).borderTopColor) + ' / ' + await p.$eval('#rg-ok', b => getComputedStyle(b).backgroundColor), 'rgb(196, 22, 28) / rgb(22, 163, 74)');
  verif('C20 bagages : tout grisé sans passager', await p.$$eval('#fenetre [data-g]', t => t.map(x => x.disabled)), [false, true, true, true, true]);
  await p.click('#fenetre [data-a="3"]'); await p.click('#fenetre [data-e="1"]');
  verif('C20 bagages : grisés au-delà des passagers', await p.$$eval('#fenetre [data-g]', t => t.map(x => x.disabled)), [false, false, false, false, false]);
  await p.click('#fenetre [data-a="2"]');
  verif('C20 bagages : 3 passagers → 4 grisé', await p.$$eval('#fenetre [data-g]', t => t.map(x => x.disabled)), [false, false, false, false, true]);
  const totAvant = await p.textContent('#rg-total b');
  await p.click('#fenetre [data-g="2"]');
  // v1.15 (C86) : plus de case rose / rouge : case normale, clavier ouvert
  vrai('C20/C86 poids non tapé : case normale (blanche, pas rouge), pavé ouvert', await p.$eval('#rg-p', b => !b.classList.contains('manque') && getComputedStyle(b).backgroundColor === 'rgb(255, 255, 255)' && b.getBoundingClientRect().height >= 40) && (await p.locator('#rg .kp').count()) === 1);
  await p.click('#rg-ok');
  vrai('C20 OK refusé sans poids, message clair', (await p.locator('#rg').count()) === 1 && (await p.textContent('#toast')).includes('poids par bagage'));
  await pave('12');
  verif('C20 « = 24 kg pour le rang »', await p.textContent('#rg-bt'), '= 24 kg pour le rang');
  verif('C20 total du rang', (await p.textContent('#rg-tot')).replace(/\s+/g, ' '), 'Total du rang : 2 × 85 + 1 × 35 + 2 × 12 bagages = 229 kg');
  vrai('C20 case plus rouge', !(await p.$eval('#rg-p', b => b.classList.contains('manque'))));
  verif('C20 Total avion inchangé par les bagages', await p.textContent('#rg-total b'), totAvant);
  await capture('03c-fenetre-rang-bagages');
  await p.click('#fenetre [data-j="3"]');
  await p.click('#rg-ok');
  e = await etat(); c = (await calc()).c;
  const R5 = e.charges.Pax;
  verif('C20 colonne B = nombre × poids, passagers gardés (rang + rang reproduit)', [R5.O84, R5.P84, R5.Q84, R5.O85, R5.P85, R5.Q85], [2, 1, 24, 2, 1, 24]);
  verif('C20 détail des bagages gardé', [e.bagages.Pax.Q84, e.bagages.Pax.Q85], [{ n: 2, p: 12 }, { n: 2, p: 12 }]);
  verif('C20 masse du rang dans le calcul', c.S84, 2 * 85 + 35 + 24);
  verif('C20 cabine : valise + « 24 kg » sous le rang', await p.$$eval('[data-bagages]', t => t.map(x => x.textContent)), ['24 kg', '24 kg']);
  vrai('C20 sièges toujours bleu/orange (pas cargo)', (await p.$$eval('[data-k="rang:2"] rect[fill="#8a5a2b"]', t => t.length)) <= 1);
  // rouvrir : le détail revient
  await p.click('[data-k="rang:2"]');
  verif('C20 réouverture : 2 bagages de 12 kg', [await p.$eval('#fenetre [data-g="2"]', b => b.classList.contains('g')), (await p.textContent('#rg-p')).replace(/\s/g, '')], [true, '12kg']);
  await p.click('#rg-a');
  // C18 avec bagages, cargo et soutes
  await p.click('[data-k="rang:10"]'); await p.click('#fenetre [data-mode="cargo"]'); await pave('100'); await p.click('#rg-ok');
  await p.click('[data-k="soute:cpt3"]'); await pave('200'); await p.click('#pv-ok');
  await p.click('[data-k="soute:cpt4"]'); await pave('50'); await p.click('#pv-ok');
  await p.click('[data-k="soute:galley"]'); await pave('40'); await p.click('#pv-ok');
  verif('C18 résumé : bagages, cargo (v1.17 C96 : galley compté, CPT 4 sans lest), charge totale passagers compris', await pastillesTxt(),
    [['6 pax 410 kg', '4 Ad 340 kg · 2 Enf 70 kg · Bag 48 kg'], ['Cargo 390 kg', 'Cab 100 kg · Galley 40 kg · CPT3 200 kg · CPT4 50 kg']]);

  // C20 : la fenêtre tient sur un iPad 9e génération (1080 × 810) sans défilement
  await p.setViewportSize({ width: 1080, height: 810 });
  await p.click('[data-k="rang:2"]'); await p.click('#rg-p');
  vrai('C20 pavé du poids visible', (await p.locator('#rg .kp').count()) === 1);
  for (const j of [5, 6, 7]) await p.click(`#fenetre [data-j="${j}"]`);
  const dim = await p.$eval('#fenetre', f => [f.scrollHeight, f.clientHeight, Math.round(f.getBoundingClientRect().bottom)]);
  vrai('C20 fenêtre du rang sans défilement à 1080 × 810', dim[0] <= dim[1] + 1 && dim[2] <= 810, dim.join(' / '));
  await capture('03d-fenetre-rang-1080x810');
  await p.click('#rg-a');
  await p.setViewportSize({ width: 1180, height: 820 });

  // C15 : max dans la fenêtre d'une soute
  const barres = () => p.$$eval('#pv-barres .bsoute', t => t.map(b => [b.querySelector('.nom').textContent, b.dataset.max, b.querySelector('.m b').textContent.replace(/\s/g, ''), (b.querySelector('.gs')?.textContent || '').replace(/\s+/g, ' ').trim()]));
  await p.click('[data-k="soute:cpt3"]'); await pave('1000');
  c = (await calc()).c;
  verif('C15 CPT 3 : deux barres, pendant la frappe', await barres(), [['CPT 3', '1708', '1000kg', 'reste 708 kg'],
    [`CPT 3 + CPT 4 (dont lest ${c.H9})`, '1708', `${1000 + c.S102}kg`.replace(/\B(?=(\d{3})+(?!\d))/g, ''), `reste ${(1708 - 1000 - c.S102)} kg`]]);
  await capture('03e-fenetre-soute-cpt3');
  await p.click('#pv-a');
  await p.click('[data-k="soute:galley"]');
  verif('C15 Galley : pas de max', await barres(), [['GALLEY', 'aucun', '40kg', '']]);
  vrai('C15 mention « pas de max »', (await p.textContent('#pv-barres')).includes('pas de max'));
  await p.click('#pv-a');
  await p.click('[data-k="soute:pend"]'); await pave('20');
  verif('C15 penderie : 30 + ajout / 72', (await barres())[0].slice(1), ['72', '50kg', 'reste 22 kg']);
  await p.click('#pv-a');
  await p.click('[data-k="soute:cpt4"]'); await pave('300');
  verif('C15 CPT 4 dépassé (lest compris) / 454', (await barres())[0].slice(1, 4), ['454', `${300 + c.H9}kg`, `dépassement ${300 + c.H9 - 454} kg`]);
  await p.click('#pv-a');
  await p.selectOption('#indicatif', 'MILAN 73');
  await p.click('[data-k="soute:cpt3"]');
  verif('C15 MILAN 73 : CPT 3 et CPT 3+4 à 1724', (await barres()).map(b => b[1]), ['1724', '1724']);
  await p.click('#pv-a');
  await p.selectOption('#indicatif', 'MILAN 78');

  // ---------------------------------------------------------------- v1.5 : C22, C23, C26, C27, C28
  console.log('— Version 1.5');
  const rouge = sel => p.$eval(sel, b => [getComputedStyle(b).backgroundColor, getComputedStyle(b).color]);
  const ROUGE = ['rgb(211, 47, 47)', 'rgb(255, 255, 255)'];
  // C27
  verif('C27 masse de base : v1.20 (C107) neutre gris-bleu, titre bleu marine', await p.$eval('#masse-base', x => [getComputedStyle(x).backgroundColor, getComputedStyle(x).borderTopColor, getComputedStyle(x.querySelector('.l1 b')).color]),
    ['rgb(238, 241, 245)', 'rgb(159, 176, 198)', 'rgb(11, 37, 69)']);
  vrai('C27 titre ≥ 20 px et ≥ « Charge disponible »', await p.evaluate(() => { const t = parseFloat(getComputedStyle(document.querySelector('#masse-base .l1 b')).fontSize), d = parseFloat(getComputedStyle(document.querySelector('#dispo b')).fontSize); return t >= 20 && t >= d; }));
  // C28 : barres depuis la masse de base
  await p.click('#btn-corbeille'); await p.click('#cb-charge'); if (await p.locator('#cf-oui').count()) await p.click('#cf-oui') /* v1.28 (C141) : confirmation */;
  c = (await calc()).c;
  const largeur = nom => p.$eval(`[data-jauge="${nom}"] .fill`, f => parseFloat(f.style.width));
  const attendu = (m, max) => Math.max(0, Math.min(100, (m - c.H11) / (max - c.H11) * 100));
  // v1.23 (C125) : les barres partent de 0 kg (échelle commune) : remplissage = masse / max structurale de la barre
  const structu = nom => p.$eval(`[data-jauge="${nom}"] .gs`, g => Number(g.textContent.match(/max structurale ([\d\s ]+) kg/)[1].replace(/\D/g, '')));
  const depuis0 = async (nom, m) => Math.abs(await largeur(nom) - Math.min(100, m / (await structu(nom)) * 100)) < 0.01;
  verif('C28/C125 avion vide : barre « Sans Carburant » = masse de base depuis 0 kg', [c.H35 === c.H11, await depuis0('Sans Carburant', c.H35)], [true, true]);
  vrai('C28/C125 décollage, atterrissage : masse / max structurale (depuis 0 kg)', (await depuis0('Décollage', c.H39)) && (await depuis0('Atterrissage', c.H43)));

  // C22 : ordre fixe de la liste (exemples inventés)
  await p.evaluate(() => {
    const base = JSON.parse(JSON.stringify(window.__app.etat()));
    const mk = (id, date, vol, cree) => ({ ...base, id, date, vol, trajet: 'AAAA-BBBB', cree, modifie: 9e12 - cree });
    localStorage.setItem('centrage-dash8.centrages', JSON.stringify([mk('t-a', '16/12/26', '2', 1), mk('t-b', '17/12/26', '3', 2), mk('t-c', '17/12/26', '1', 3), mk('t-d', '15/12/26', '1', 4), mk('t-e', '17/12/26', '2', 5)]));
    localStorage.setItem('centrage-dash8.courant', 't-e');
  });
  await p.reload(); await p.waitForFunction(() => window.__app);
  const ordre = async () => { await p.click('#btn-liste'); const o = await p.$$eval('#l-liste [data-id]', t => t.map(x => x.dataset.id + (x.querySelector('.marque.ouvert') ? '*' : ''))); return o; };
  // v1.14 (C74) : les étapes sont dans l'ordre de la mission (1re en haut), comme « Étape n / N »
  verif('C22 ordre : ordre de la mission (v1.36 : n° de vol en double → ordre de création, jamais la date), « ouverte » marquée', await ordre(), ['t-a', 't-b', 't-c', 't-d', 't-e*']);
  verif('C23 Fermer de la liste en rouge', await rouge('#l-f'), ROUGE);
  await p.click('#l-liste [data-ouvrir="t-a"]');
  await p.click('#v-dl'); await pave('2100'); await p.click('#pv-ok');
  verif('C22 ouvrir et modifier ne change pas l\'ordre', await ordre(), ['t-a*', 't-b', 't-c', 't-d', 't-e']);
  await p.click('#l-liste [data-ouvrir="t-e"]');
  // C26 : sélecteur d'étape
  // v1.13 (C69) : « Étape n / N » = étapes de la MISSION ouverte (ici les 5, devenues une seule mission), par date puis vol
  verif('C26 « Étape 5 / 5 », droite grisée', [await p.textContent('#btn-liste'), await p.$eval('#et-prec', b => b.disabled), await p.$eval('#et-suiv', b => b.disabled)], ['Étape 5 / 5', false, true]);
  await p.click('#et-prec');
  verif('C26 étape précédente', [(await etat()).id, await p.textContent('#btn-liste')], ['t-d', 'Étape 4 / 5']);
  await p.click('#v-dl'); await pave('3333'); await p.click('#pv-ok');
  await p.click('#et-prec');
  verif('C26 encore la précédente', [(await etat()).id, await p.textContent('#btn-liste')], ['t-c', 'Étape 3 / 5']);
  await p.click('#et-prec'); await p.click('#et-prec');
  verif('C26 étape 1 / 5, gauche grisée', [(await etat()).id, await p.textContent('#btn-liste'), await p.$eval('#et-prec', b => b.disabled)], ['t-a', 'Étape 1 / 5', true]);
  await p.click('#et-suiv'); await p.click('#et-suiv');
  verif('C26 l\'étape quittée est enregistrée', await p.evaluate(() => JSON.parse(localStorage.getItem('centrage-dash8.centrages')).find(x => x.id === 't-d').carbu.dl), 3333);
  await p.click('#et-suiv'); await p.click('#et-suiv');
  verif('C26 flèche droite jusqu\'à la dernière', (await etat()).id, 't-e');
  await p.click('#btn-liste');
  verif('C26/C46 toucher « Étape » ouvre la liste des étapes de la mission (fenêtre à part, pas le menu)', [await p.locator('#fenetre').isVisible(), await p.locator('#menu').isVisible(), await p.locator('#l-liste [data-id]').count()], [true, false, 5]);
  await p.click('#l-f');
  await capture('12-etapes');
  // C23 : tous les Fermer / Annuler en rouge
  await p.click('[data-k="soute:cpt3"]'); verif('C23 Annuler du pavé en rouge', await rouge('#pv-a'), ROUGE); await p.click('#pv-a');
  await p.click('#btn-corbeille'); verif('C23 Annuler de la corbeille en rouge', await rouge('#cb-annuler'), ROUGE); await p.click('#cb-annuler');
  await p.click('#btn-liste'); await p.click('#l-n'); verif('C23 Annuler de l\'étape suivante en rouge', await rouge('#et-annuler'), ROUGE); await p.click('#et-annuler');
  await p.click('[data-k="rang:0"]'); verif('C23 Annuler du rang en rouge', await rouge('#rg-a'), ROUGE); await p.click('#rg-a');
  vrai('C23 aucun bouton Fermer/Annuler gris dans le code de l\'écran', await p.evaluate(() => [...document.querySelectorAll('button')].filter(b => /^(Fermer|Annuler)$/.test(b.textContent.trim())).every(b => b.classList.contains('annuler'))));

  // ---------------------------------------------------------------- C29 : écran « Feuille de centrage »
  // ---------------------------------------------------------------- v1.6 : C30 à C33 (iPad 9 : 1080 × 810, barre d'état iOS 24 points)
  console.log('— Version 1.6');
  await p.setViewportSize({ width: 1080, height: 810 - 24 });
  const ecranEntier = async nom => {
    const [bas, vue, doc] = await p.evaluate(() => [document.querySelector('#principal').getBoundingClientRect().bottom, innerHeight, document.documentElement.scrollHeight]);
    vrai(`C30 ${nom} : écran entier, sans défilement`, bas <= vue && doc <= vue, `bas ${Math.round(bas)} / ${vue}, page ${doc}`);
  };
  await p.click('#btn-corbeille'); await p.click('#cb-tout'); if (await p.locator('#cf-oui').count()) await p.click('#cf-oui') /* v1.28 (C141) : confirmation */; if (await p.locator('#sv-non').count()) await p.click('#sv-non'); /* v1.27 (C138) : page blanche */
  await ecranEntier('avion vide');
  const uneLigne = async (nom, mini = 9.5) => {
    const [h, sw, cw, fs] = await p.$eval('#resume', r => [r.getBoundingClientRect().height, r.scrollWidth, r.clientWidth, parseFloat(r.style.fontSize || getComputedStyle(r).fontSize)]);
    vrai(`C32 ${nom} : résumé sur une ligne, tout visible (${fs} px)`, h <= 44.5 /* v1.21 (C116) : bande de 44 px */ && sw <= cw + 1 && fs >= mini, `${Math.round(h)} px, ${sw}/${cw}, ${fs} px`);
  };
  await uneLigne('vide', 12.5);
  // cas de la maquette : 25 adultes, 50 kg de bagages, 1 000 kg de fret
  await p.evaluate(() => { const e = window.__app.etat(); const ch = e.charges.Pax = {}; for (let r = 82; r <= 87; r++) ch['O' + r] = 4; ch.O88 = 1; ch.Q88 = 50; (e.bagages ??= {}).Pax = { Q88: { n: 1, p: 50 } }; ch.O101 = 1000; });
  await p.click('#versions [data-version="Pax"]');
  verif('C32 résumé de la maquette (v1.18 : kg dans le détail ; v1.17 : pastilles)', await pastillesTxt(), [['25 pax 2 125 kg', '25 Ad 2 125 kg · 0 Enf 0 kg · Bag 50 kg'], ['Cargo 1 000 kg', 'Cab 0 kg · CPT3 1 000 kg · CPT4 0 kg']]);
  await uneLigne('chargement courant', 10);
  await ecranEntier('chargement courant');
  // avion très chargé : 4 passagers et 4 bagages de 25 kg à tous les rangs, enfants au CO, soutes pleines, cargo
  await p.evaluate(() => {
    const e = window.__app.etat(); const ch = e.charges.Pax = {}; const bg = (e.bagages ??= {}).Pax = {};
    for (let r = 82; r <= 96; r++) { ch['O' + r] = 3; ch['P' + r] = 1; ch['Q' + r] = 100; bg['Q' + r] = { n: 4, p: 25 }; }
    ch.Q97 = 1234; ch.R77 = 1; ch.P78 = 1; ch.P79 = 1; ch.O101 = 1708; ch.O102 = 234; ch.O99 = 227; ch.O98 = 42;
    e.carbu = { dl: 5600, etape: 4100 };
  });
  await p.click('#versions [data-version="Pax"]');
  verif('C32 résumé chargé (v1.18 : kg dans le détail ; v1.17 : pastilles)', await pastillesTxt(), [['61 pax 4 385 kg', '45 Ad 3 825 kg · 16 Enf 560 kg · Bag 1 500 kg'], ['Cargo 3 445 kg', 'Cab 1 234 kg · Galley 227 kg · Pend 42 kg · CPT3 1 708 kg · CPT4 234 kg']]);
  await uneLigne('avion très chargé');
  await ecranEntier('avion très chargé (alertes du tableur affichées)');
  await capture('13-ipad9-charge');
  await p.click('#versions [data-version="ABE"]');
  await uneLigne('ABE (retardant)');
  await p.click('#versions [data-version="Pax"]');
  // C33 : ordre de la barre du haut
  verif('C33/C37 ordre de la barre : badge, vol, mission et FDM (1.51), étapes, poubelle, ☰', await p.$$eval('.bar > *', t => t.map(x => x.id || x.className)), ['t', 'vol-haut', 'mission-haut', 'etapes', 'btn-corbeille', 'btn-menu']);
  const g = await p.evaluate(() => { const R = s => document.querySelector(s).getBoundingClientRect(); return { abe: R('#mission-haut').right, et: R('#etapes'), corb: R('#btn-corbeille'), menu: R('#btn-menu'), vue: innerWidth }; });
  vrai('C187 « Étape n / N » après le n° de FDM, juste avant la poubelle', g.et.left >= g.abe && g.corb.left - g.et.right <= 24, `${Math.round(g.et.left - g.abe)} / ${Math.round(g.corb.left - g.et.right)}`);
  vrai('C37 ☰ tout à droite, poubelle juste avant', g.menu.right >= g.vue - 14 && g.corb.left - g.et.right >= 12 && g.menu.left >= g.corb.right, `${Math.round(g.corb.left - g.et.right)} px`);
  await p.setViewportSize({ width: 1180, height: 820 });

  // ---------------------------------------------------------------- v1.7 : C34 à C36
  console.log('— Version 1.7');
  const ch17 = v => p.evaluate(v => window.__app.etat().charges[v] || {}, v);
  const etats = i => p.$$eval(`[data-k^="siege:${i}:"]`, t => t.map(x => x.dataset.etat).join(''));
  const appuiLong = async sel => {
    const bb = await p.locator(sel).boundingBox();
    await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await p.waitForTimeout(700); await p.mouse.up();
  };
  const trie = o => Object.fromEntries(Object.entries(o || {}).sort(([x], [y]) => (x < y ? -1 : 1)));
  const ouverte = () => p.evaluate(() => !document.querySelector('#fenetre').hidden);
  // Hauteur de page (règle absolue) : à 1080 × 810 (barre d'état ôtée), l'écran tient sans défiler (v1.8 : plus de gros bouton en bas)
  await p.setViewportSize({ width: 1080, height: 810 - 24 });
  await p.click('#btn-corbeille'); await p.click('#cb-tout'); if (await p.locator('#cf-oui').count()) await p.click('#cf-oui') /* v1.28 (C141) : confirmation */; if (await p.locator('#sv-non').count()) await p.click('#sv-non'); /* v1.27 (C138) : page blanche */
  const basBouton = () => p.evaluate(() => [document.querySelector('#principal').getBoundingClientRect().bottom, document.documentElement.scrollHeight, innerHeight]);
  let [bas17, doc17, vue17] = await basBouton();
  vrai('hauteur : avion vide, écran entier sans défilement', bas17 <= vue17 && doc17 <= vue17, `${bas17.toFixed(1)} / ${vue17}`);
  await p.evaluate(() => {
    const e = window.__app.etat(); const ch = e.charges.Pax = {}; const bg = (e.bagages ??= {}).Pax = {};
    for (let r = 82; r <= 96; r++) { ch['O' + r] = 3; ch['P' + r] = 1; ch['Q' + r] = 100; bg['Q' + r] = { n: 4, p: 25 }; }
    ch.Q97 = 1234; ch.R77 = 1; ch.P78 = 1; ch.P79 = 1; ch.O101 = 1708; ch.O102 = 234; ch.O99 = 227; ch.O98 = 42;
    e.carbu = { dl: 5600, etape: 4100 };
  });
  await p.click('#versions [data-version="Pax"]');
  [bas17, doc17, vue17] = await basBouton();
  vrai('hauteur : avion très chargé, écran entier sans défilement', bas17 <= vue17 && doc17 <= vue17, `${bas17.toFixed(1)} / ${vue17}`);
  await capture('14-v17-charge');
  // ---------------------------------------------------------------- v1.8 : C38, avion bord à bord, menu
  console.log('— Version 1.8');
  verif('C38 ligne avion : avion (v1.20 : immatriculation sous le bouton), versions, résumé', await p.$$eval('.ligne-vol > *', t => t.map(x => x.id || [...x.children].map(c => c.id).join('+'))), ['sel-txt+indicatif+immat', 'versions', 'resume', 'suivi-info']);
  verif('C38 date, trajet, vol, équipage dans la barre du haut', await p.$$eval('#vol-haut input', t => t.map(x => x.id)), ['date', 'trajet', 'vol', 'equipage']);
  vrai('C38 versions plus rectangulaires (arrondi 6, v1.20 : 8), indisponibles en pointillés', await p.evaluate(() => { const c = [...document.querySelectorAll('#versions .chip')]; return c.every(x => getComputedStyle(x).borderTopLeftRadius === '8px') && c.filter(x => x.disabled).every(x => getComputedStyle(x).borderTopStyle === 'dashed'); }));
  vrai('C38 résumé sur une ligne à droite de la ligne avion', await p.evaluate(() => { const r = document.querySelector('#resume').getBoundingClientRect(), v = document.querySelector('#versions').getBoundingClientRect(); return r.left >= v.right && r.height <= 44.5; })); // v1.21 (C116) : bande de 44 px
  vrai('Avion bord à bord : cadre blanc presque d\'un bord à l\'autre', await p.evaluate(() => { const r = document.querySelector('#cabine svg').getBoundingClientRect(); return r.left <= 12 && r.right >= innerWidth - 12; }), await p.evaluate(() => JSON.stringify(document.querySelector('#cabine svg').getBoundingClientRect())));
  const zone = sel => p.$eval(sel, z => { const r = (z.querySelector('rect.hit') || z.querySelector('rect') || z).getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; });
  const zs = await zone('[data-k="siege:5:0"]'), zi = await zone('[data-k="siege:5:1"]');
  vrai('zone de toucher d\'un siège = sa case entière (≈ 34 pt de large)', zs[0] >= 32 && zi[0] >= 32 && zs[1] >= 30 && zi[1] >= 20, `bord ${zs.join('×')}, intérieur ${zi.join('×')}`);
  const zp = await zone('[data-k="rang:5"].plus');
  vrai('zone de toucher du « + » = largeur du rang', zp[0] >= 32 && zp[1] >= 18, zp.join('×'));
  const zco = await zone('[data-k="co"]');
  vrai('zone de toucher du CO assez grande', zco[0] >= 44 && zco[1] >= 60, zco.join('×'));
  verif('plus de gros bouton en bas de l\'écran', await p.locator('.bb').count(), 0);
  vrai('« Feuille de centrage » : première section du menu ☰', await p.$eval('#menu', m => m.firstElementChild.id === 'sec-feuille' && m.firstElementChild.querySelector('button').id === 'btn-feuille'));
  const h0 = await p.evaluate(() => document.documentElement.scrollHeight);
  await p.click('#btn-menu'); await p.waitForTimeout(300);
  vrai('menu par-dessus l\'écran, glissé depuis la droite, page pas plus haute', await p.evaluate(h0 => { const m = document.querySelector('#menu'), r = m.getBoundingClientRect(); return getComputedStyle(m).position === 'fixed' && Math.abs(r.right - innerWidth) < 1 && r.top === 0 && document.documentElement.scrollHeight === h0; }, h0));
  await capture('15-v18-menu');
  await p.click('#voile-menu');
  vrai('toucher à côté ferme le menu', await p.locator('#menu').isHidden());
  // ---------------------------------------------------------------- v1.9 : C42, C43, garde-fou
  console.log('— Version 1.9');
  const cab = await p.$eval('#cabine svg', s => { const r = s.getBoundingClientRect(); return { l: r.left, r: r.right, h: r.height, vue: innerWidth }; });
  // v1.25 (C127) : plus de bandeau des cases rouges au-dessus : l'avion a sa hauteur normale (mesurée : 1.24 sans bandeau = 244,9)
  vrai('C42/C59 avion plus haut (v1.9 : 170 points ; v1.11 : ≈ 210 ; v1.12 : ≈ 216 avec la ligne des masses ; v1.25 sans bandeau : ≈ 245), toujours bord à bord', cab.h >= 243 && cab.h <= 247 && cab.l <= 12 && cab.r >= cab.vue - 12, `${cab.h.toFixed(1)} pt, ${cab.l.toFixed(0)} → ${cab.r.toFixed(0)}`);
  const fus = await p.$eval('#cabine svg path[fill="#fff"]', x => x.getBoundingClientRect().height);
  vrai('C60 fuselage plus haut (v1.9 : 126 points ; v1.11 : ≈ 155 points ; v1.15 : 160 à 190 selon la place)', fus >= 160 && fus <= 191, fus.toFixed(1));
  const ecart = await p.evaluate(() => [[0, 1], [2, 3]].map(([a, b]) => { const r = j => document.querySelector(`[data-k="siege:5:${j}"] rect:not([fill="transparent"])`).getBoundingClientRect(); return r(b).top - r(a).bottom; }));
  // v1.14 (C72) : ≈ 9 points quand la place le permet ; quand elle manque (ici : alertes affichées), les écarts se
  // resserrent d'abord (au moins 5 points), les sièges gardent leur taille
  const serre = await p.$eval('#cabine svg', x => 473 - x.viewBox.baseVal.height);
  // v1.25 (C127) : sans le bandeau, écarts identiques à la 1.24 sans bandeau (6,4 points, rien de resserré)
  vrai('C60/C72 espace hublot / couloir (v1.9 : 6 points entre coussins ; au moins 5, au plus ≈ 9)', ecart.every(x => x >= 5 && x <= 9.8), ecart.map(x => x.toFixed(1)).join(' / ') + ` pt entre coussins (repris : ${serre})`);
  const taille = await p.$eval('[data-k="siege:5:0"] rect:not([fill="transparent"])', x => { const r = x.getBoundingClientRect(), k = x.ownerSVGElement.getBoundingClientRect().width / 2102; return [r.width / k, r.height / k].map(v => Math.round(v)).join('×'); });
  verif('C57/C60/C63/C72/C89 sièges plus larges et plus hauts (v1.10 : 44 × 32 unités ; v1.11 : 55 × 40 ; v1.12 : 61 × 40 ; v1.14 : 61 × 52 ; v1.15 : 67 × 57)', taille, '67×57');
  const z9 = [];
  for (const j of [0, 1, 2, 3]) z9.push(await zone(`[data-k="siege:5:${j}"]`));
  vrai('C42 zones de toucher agrandies : hublot ≥ 38 pt, couloir ≥ 26 pt de haut', z9.every(z => z[0] >= 33) && z9[0][1] >= 38 && z9[1][1] >= 26 && z9[2][1] >= 29 && z9[3][1] >= 29, z9.map(z => z.join('×')).join(', '));
  await p.click('#btn-menu'); await p.waitForTimeout(300);
  verif('C43 plus de case « Adresse du NAS » ; case « Mot de passe » masquée + œil + « Oublier sur cet iPad »', [await p.locator('#m-nas').count(), await p.getAttribute('#m-mdp', 'type'), await p.locator('#m-oeil').count(), await p.textContent('#m-oublier')], [0, 'password', 1, 'Oublier sur cet iPad']);
  await capture('16-v19-menu');
  await p.click('#m-fermer');
  vrai('garde-fou des tests : aucun appel au NAS ne peut partir', await p.evaluate(async () => { try { await fetch('https://grisonb.synology.me/carnet-api/centrage-sync.php?action=etat'); return false; } catch (e) { return e.message === 'NAS bloqué dans les tests'; } }));
  verif('C43 adresse du NAS écrite dans l\'appli', await p.evaluate(async () => (await import('./js/synchro.js')).ADRESSE_NAS), 'https://grisonb.synology.me/carnet-api');
  // ---------------------------------------------------------------- v1.10 : C44 à C55
  console.log('— Version 1.10');
  const styleDe = (sel, props) => p.$eval(sel, (x, props) => { const c = getComputedStyle(x); return props.map(k => c[k]); }, props);
  verif('C46 « Étape n/N » : vrai bouton (cadre bleu arrondi comme les boutons de la barre, sans pointillés)', await styleDe('#btn-liste', ['borderTopStyle', 'borderTopColor', 'borderTopLeftRadius', 'textDecorationLine']), [...(await styleDe('#btn-menu', ['borderTopStyle', 'borderTopColor', 'borderTopLeftRadius'])), 'none']);
  vrai('C46 bouton entre les deux flèches', await p.$$eval('#etapes > *', t => t.map(x => x.id).join()) === 'et-prec,btn-liste,et-suiv');
  await p.click('#btn-liste');
  verif('C46 le toucher ouvre UNIQUEMENT la liste (pas le menu ☰)', [await p.locator('#fenetre').isVisible(), await p.locator('#menu').isVisible(), await p.textContent('#fenetre h2')], [true, false, 'Étapes de la mission']);
  vrai('C46 liste : Ouvrir / Supprimer / Étape suivante, Fermer rouge', await p.locator('#l-n').count() === 1 && await p.locator('#l-liste [data-suppr]').count() >= 1 && JSON.stringify(await rouge('#l-f')) === JSON.stringify(ROUGE));
  await capture('17-v110-liste');
  await p.click('#l-f');
  vrai('C46 Fermer ferme la liste', await p.locator('#fenetre').isHidden());
  const fondChip = await p.$$eval('#versions .chip', t => t.map(x => ({ on: x.classList.contains('on'), off: x.classList.contains('off'), fond: getComputedStyle(x).backgroundColor, bord: getComputedStyle(x).borderTopStyle, texte: getComputedStyle(x).color })));
  vrai('C55 versions disponibles non choisies : fond gris clair (#e4e8ee), bord plein', fondChip.filter(x => !x.on && !x.off).every(x => x.fond === 'rgb(228, 232, 238)' && x.bord === 'solid'), JSON.stringify(fondChip));
  vrai('C55 version choisie : bleu plein ; indisponibles : blanc en pointillés, texte grisé', fondChip.filter(x => x.on).every(x => x.fond === 'rgb(11, 79, 138)') && fondChip.filter(x => x.off).every(x => x.fond === 'rgb(255, 255, 255)' && x.bord === 'dashed' && x.texte === 'rgb(168, 177, 188)'));
  await p.click('#btn-menu'); await p.waitForTimeout(300);
  verif('C45 plus de liste des centrages dans le menu', [await p.locator('#menu #m-liste, #menu #l-liste').count(), (await p.textContent('#menu')).includes('Centrages enregistrés')], [0, false]);
  verif('C52/C88 ordre de « Connexion mission » : Trigramme, FDM, Exporter, Importer, Mot de Passe, Oublier', await p.evaluate(() => {
    const a = ['m-tri', 'm-fdm', 'm-exporter', 'm-importer', 'm-mdp', 'm-oublier'].map(id => document.getElementById(id));
    return a.every((x, i) => i === 0 || (a[i - 1].compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING)) && document.querySelector('#m-exporter').parentElement.contains(document.querySelector('#m-etat'));
  }), true);
  verif('C54 libellés « Mon Trigramme » et « Mot de Passe »', await p.evaluate(() => [document.querySelector('#m-tri').closest('.m-ligne').firstElementChild.textContent, document.querySelector('label[for="m-mdp"]').textContent]), ['Mon Trigramme', 'Mot de Passe']);
  // v1.15 (C88) : plus de bouton MAJ : Exporter (vert, flèche vers le haut) et Importer (bleu, flèche vers le bas)
  const ech = await p.evaluate(() => ['#m-exporter', '#m-importer'].map(id => { const b = document.querySelector(id); return { fond: getComputedStyle(b).backgroundColor, texte: b.textContent.trim(), svg: !!b.querySelector('svg path') }; }));
  verif('C88 Exporter vert et Importer bleu, avec leur flèche', ech, [{ fond: 'rgb(26, 158, 74)', texte: 'Exporter', svg: true }, { fond: 'rgb(29, 95, 209)', texte: 'Importer', svg: true }]);
  verif('C88 plus de bouton MAJ', await p.locator('#m-maj').count(), 0);
  verif('C44/C51 plus de petits textes gris, case du mot de passe sans texte dedans', await p.evaluate(() => [document.querySelector('#menu').textContent.includes('gardé sur cet iPad') || document.querySelector('#menu').textContent.includes('Gardé sur cet iPad'), document.querySelector('#m-mdp').placeholder, !!document.querySelector('#m-mdp-note')]), [false, '', false]);
  await capture('18-v110-menu');
  await p.click('#m-fermer');
  verif('C50 « Masse de Base » (B majuscule)', await p.textContent('#masse-base .l1 b:first-child'), 'Masse de Base');
  const tMB = await p.evaluate(() => { const q = s => document.querySelector(s); return [parseFloat(getComputedStyle(q('#masse-base .l1 b:first-child')).fontSize), parseFloat(getComputedStyle(q('#masse-base .l1 .v')).fontSize), q('#masse-base').getBoundingClientRect().height]; });
  vrai('C50 titre ≈ taille de la valeur en kg, bandeau pas plus haut', tMB[0] === tMB[1] && tMB[2] <= 80, tMB.join(' / '));
  verif('C48 à l\'écran : « PSC Avt. » et « PSC Arr. », plus de « steward »', await p.evaluate(() => [[...document.querySelectorAll('[data-k^="steward:"] text')].map(t => t.textContent).filter(t => t.length > 1), /steward/i.test(document.body.innerText)]), [['PSC Avt.', 'PSC Arr.'], false]);
  const casesAv = await p.evaluate(() => ['galley', 'cpt2', 'pend'].map(k => { const r = document.querySelector(`[data-k="soute:${k}"] rect`).getBoundingClientRect(); return [r.width, r.height]; }));
  // v1.15 (C89) : les rangs plus larges prennent un peu de largeur aux cases avant (≈ 56 points)
  vrai('C47 cases avant agrandies (Galley et CPT2 ≥ 54 × 44 pt, P ≥ 37 × 46 pt)', casesAv[0][0] >= 54 && casesAv[1][0] >= 54 && casesAv[0][1] >= 44 && casesAv[1][1] >= 44 && casesAv[2][0] >= 37 && casesAv[2][1] >= 46, casesAv.map(a => a.map(v => v.toFixed(1)).join('×')).join(', '));
  vrai('C47 cases avant : pas sur le siège PSC Avt. ni sur le rang 3', await p.evaluate(() => {
    const R = s => document.querySelector(s).getBoundingClientRect(), sep = (a, b) => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
    const cases = ['galley', 'cpt2', 'pend'].map(k => R(`[data-k="soute:${k}"] rect`)), autres = [R('[data-k="steward:P78"] rect'), R('[data-k="siege:0:0"] rect'), R('[data-k="siege:0:3"] rect'), R('[data-k="rang:0"] text')];
    return cases.every(c => autres.every(o => sep(c, o)));
  }));
  vrai('C47 textes plus gros (nom ≈ n° de rang)', await p.evaluate(() => { const n = parseFloat(document.querySelector('[data-k="soute:galley"] text').getAttribute('font-size')); return n >= 22 && n <= 28 && document.querySelector('[data-k="rang:0"] text').getAttribute('font-size') === '24'; }));
  await p.click('[data-k="soute:galley"]', { position: { x: 4, y: 4 } }); vrai('C47 toute la case Galley se touche (coin)', await p.locator('#fenetre').isVisible()); await p.click('#pv-a');
  await p.click('[data-k="soute:pend"]', { position: { x: 4, y: 4 } }); vrai('C47 toute la case P se touche (coin)', await p.locator('#fenetre').isVisible()); await p.click('#pv-a');
  await p.click('#btn-corbeille'); await p.click('#cb-tout'); if (await p.locator('#cf-oui').count()) await p.click('#cf-oui') /* v1.28 (C141) : confirmation */; if (await p.locator('#sv-non').count()) await p.click('#sv-non'); /* v1.27 (C138) : page blanche */ // rangs vides
  const allee = await p.evaluate(() => {
    const R = e => e.getBoundingClientRect(), mi = r => (r.top + r.bottom) / 2;
    const h = R(document.querySelector('[data-k="siege:5:1"] rect:not([fill="transparent"])')).bottom, b = R(document.querySelector('[data-k="siege:5:2"] rect:not([fill="transparent"])')).top;
    const n = document.querySelector('[data-k="rang:5"] text'), rang = [...document.querySelectorAll('#cabine text')].find(t => t.textContent === 'RANG');
    const col = R(document.querySelector('[data-k="siege:5:1"] rect:not([fill="transparent"])'));
    return { milieu: (h + b) / 2, num: mi(R(n)), rang: mi(R(rang)), dx: (R(n).left + R(n).right) / 2 - (col.left + col.right) / 2 };
  });
  vrai('C49 « RANG » et n° centrés dans l\'allée (± 1,2 pt), n° centré sur sa colonne', Math.abs(allee.num - allee.milieu) <= 1.2 && Math.abs(allee.rang - allee.milieu) <= 1.2 && Math.abs(allee.dx) <= 1, JSON.stringify(allee));
  await p.click('[data-k="rang:5"]'); await p.click('#fenetre [data-mode="cargo"]'); await pave('150'); await p.click('#rg-ok');
  const bloc = await p.evaluate(() => {
    const R = e => e.getBoundingClientRect();
    const h = R(document.querySelector('[data-k="siege:5:1"] rect:not([fill="transparent"])')).bottom, b = R(document.querySelector('[data-k="siege:5:2"] rect:not([fill="transparent"])')).top;
    const t = document.querySelectorAll('[data-k="rang:5"]:not(.plus):not(.masse) text'), n = R(t[0]);
    return { textes: t.length, milieu: (h + b) / 2, num: (n.top + n.bottom) / 2 };
  });
  vrai('C49/C62 avec des kg : dans l\'allée seulement le n°, toujours centré (± 1,2 pt)', bloc.textes === 1 && Math.abs(bloc.num - bloc.milieu) <= 1.2, JSON.stringify(bloc));
  await capture('19-v110-cabine');
  await p.click('[data-k="rang:5"]'); await p.click('#fenetre [data-mode="cargo"]'); await p.click('#fenetre .kp button[data-t="C"]'); await p.click('#rg-ok');
  vrai('version 1.54 vue plus récente que 1.53, 1.52, 1.51, 1.50, 1.49, 1.48, 1.47, 1.46, 1.45, 1.44, 1.43, 1.42, 1.41, 1.40, 1.39, 1.38, 1.37, 1.36, 1.35, 1.34, 1.33, 1.32, 1.31, 1.30, 1.29, 1.28, 1.27, 1.26, 1.25, 1.24, 1.23, 1.22, 1.21, 1.20, 1.19, 1.18, 1.17, 1.16, 1.15, 1.14, 1.13, 1.12, 1.11, 1.10 et 1.9 (comparaison des numéros, pas du texte)', await p.evaluate(async () => { const { VERSION } = await import('./js/version.js'); const n = v => v.split('.').map(Number); const plus = (x, y) => { const [a, b] = [n(x), n(y)]; return a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]); }; return VERSION === '1.54' && plus(VERSION, '1.53') && plus(VERSION, '1.52') && plus(VERSION, '1.51') && plus(VERSION, '1.50') && plus(VERSION, '1.49') && plus(VERSION, '1.48') && plus(VERSION, '1.47') && plus(VERSION, '1.46') && plus(VERSION, '1.45') && plus(VERSION, '1.44') && plus(VERSION, '1.43') && plus(VERSION, '1.42') && plus(VERSION, '1.41') && plus(VERSION, '1.40') && plus(VERSION, '1.39') && plus(VERSION, '1.38') && plus(VERSION, '1.37') && plus(VERSION, '1.36') && plus(VERSION, '1.35') && plus(VERSION, '1.34') && plus(VERSION, '1.33') && plus(VERSION, '1.32') && plus(VERSION, '1.31') && plus(VERSION, '1.30') && plus(VERSION, '1.29') && plus(VERSION, '1.28') && plus(VERSION, '1.27') && plus(VERSION, '1.26') && plus(VERSION, '1.25') && plus(VERSION, '1.24') && plus(VERSION, '1.23') && plus(VERSION, '1.22') && plus(VERSION, '1.21') && plus(VERSION, '1.20') && plus(VERSION, '1.19') && plus(VERSION, '1.18') && plus(VERSION, '1.17') && plus(VERSION, '1.16') && plus(VERSION, '1.15') && plus(VERSION, '1.14') && plus(VERSION, '1.13') && plus(VERSION, '1.12') && plus(VERSION, '1.11') && plus(VERSION, '1.10') && plus(VERSION, '1.9') && !plus('1.9', '1.13') && !plus('1.12', '1.13'); }));
  // ---------------------------------------------------------------- v1.11 : C56 à C60
  console.log('— Version 1.11');
  const R = sel => p.$eval(sel, x => { const r = x.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height, cx: (r.left + r.right) / 2, cy: (r.top + r.bottom) / 2 }; });
  const coussin = (i, j) => R(`[data-k="siege:${i}:${j}"] rect:not([fill="transparent"])`);
  // C57 : sièges plus larges, moins d'espace entre deux rangs
  const c50 = await coussin(5, 0), c60 = await coussin(6, 0);
  vrai('C57/C63/C89 sièges plus larges dans le sens de l\'avion (v1.10 : 22,4 pt ; v1.11 : 28 ; v1.12 : ≈ 31 ; v1.15 : ≈ 34)', c50.w >= 33.5 && c50.w <= 34.5, c50.w.toFixed(1));
  vrai('C57/C63 petit espace visible entre deux rangs (v1.10 : 11,7 pt ; v1.11 : 6 ; v1.12 : ≈ 4 ; v1.15 : ≈ 3)', c60.l - c50.r >= 2.8 && c60.l - c50.r <= 6, (c60.l - c50.r).toFixed(1));
  vrai('C60/C72/C89 sièges plus hauts (v1.10 : 16,3 pt ; v1.12 : ≈ 20 pt ; v1.14 : ≈ 26,4 pt ; v1.15 : ≈ 29 pt)', c50.h >= 28.5 && c50.h <= 29.5, c50.h.toFixed(1));
  const aligne = await p.evaluate(() => {
    const ecarts = [];
    document.querySelectorAll('[data-k^="rang:"]:not(.plus)').forEach(g => {
      const i = g.dataset.k.split(':')[1], cx = e => { const r = e.getBoundingClientRect(); return (r.left + r.right) / 2; };
      const n = cx(g.querySelector('text')), plus = cx(document.querySelector(`[data-k="rang:${i}"].plus circle`));
      const s = [...document.querySelectorAll(`[data-k^="siege:${i}:"]`)].map(x => cx(x.querySelector('rect:not([fill="transparent"])')));
      ecarts.push(Math.max(...[plus, ...s].map(x => Math.abs(x - n))));
    });
    return { n: ecarts.length, max: Math.max(...ecarts) };
  });
  vrai('C57 colonnes alignées : sièges, n° de rang et « + » (± 0,6 pt, chaque rang)', aligne.n === 16 && aligne.max <= 0.6, JSON.stringify(aligne));
  const zh = await p.evaluate(() => { const r = [...document.querySelectorAll('#cabine rect[stroke-dasharray]')].map(x => x.getBoundingClientRect()), s = [...document.querySelectorAll('[data-k^="siege:4:"] rect:not([fill="transparent"])')].map(x => x.getBoundingClientRect());
    return r.length === 2 && s.every(c => r.some(z => z.left <= c.left - 2 && z.right >= c.right + 2 && z.top <= c.top - 2 && z.bottom >= c.bottom + 2)); });
  vrai('C57/C60 cadre « zone hélice » autour des sièges du rang 7, sans les toucher', zh);
  // C58 : décalage vers l'arrière
  const dernier = await coussin(15, 0), psc = await R('[data-k="steward:P79"] rect:not([fill="transparent"])');
  vrai('C58 dernier rang juste avant le siège PSC Arr. (petit espace 4 à 12 pt)', psc.l - dernier.r >= 4 && psc.l - dernier.r <= 12, (psc.l - dernier.r).toFixed(1));
  const premier = await coussin(0, 0), cpt2 = await R('[data-k="soute:cpt2"] rect'), pend = await R('[data-k="soute:pend"] rect'), galley = await R('[data-k="soute:galley"] rect');
  vrai('C58/C63 petit espace net entre CPT 2 / P et le premier rang (v1.11 : 36 pt ; v1.12 : place reprise par les sièges, ≥ 6 pt)', premier.l - cpt2.r >= 6 && premier.l - pend.r >= 6, `${(premier.l - cpt2.r).toFixed(1)} / ${(premier.l - pend.r).toFixed(1)}`);
  vrai('C58/C60 cases avant (v1.15 : Galley ≥ 54 de large, plus haute qu\'en 1.10 ; P 39,6 × 49,8)', galley.w >= 54 && galley.h >= 46.7 && pend.w >= 39.5 && pend.h >= 49.8, `Galley ${galley.w.toFixed(1)} × ${galley.h.toFixed(1)}, P ${pend.w.toFixed(1)} × ${pend.h.toFixed(1)}`);
  const pscArr = await R('[data-k="steward:P79"] rect[fill="transparent"]'), zDernier = await R('[data-k="siege:15:0"] rect[fill="transparent"]');
  vrai('C58 zone de toucher PSC Arr. après celle du dernier rang', pscArr.l >= zDernier.r - 0.5, `${pscArr.l.toFixed(1)} / ${zDernier.r.toFixed(1)}`);
  // C60 : allée plus large, RANG toujours centré (contrôle C49 plus haut), « + » décollés, zones de toucher
  const s51 = await coussin(5, 1), s52 = await coussin(5, 2), fus11 = await R('#cabine svg path[fill="#fff"]'), plus5 = await R('[data-k="rang:5"].plus circle');
  vrai('C60 allée plus large (v1.10 : 30,5 pt ; ≈ 42 pt)', s52.t - s51.b >= 40 && s52.t - s51.b <= 44, (s52.t - s51.b).toFixed(1));
  vrai('C60 rangée des « + » décollée du fuselage (≈ 10 pt)', plus5.t - fus11.b >= 8, (plus5.t - fus11.b).toFixed(1));
  const z11 = [];
  for (const j of [0, 1, 2, 3]) z11.push(await zone(`[data-k="siege:5:${j}"]`));
  vrai('C60 zone de toucher = toute la case du siège, plus haute qu\'en 1.10 (v1.10 : 39 / 27 / 30 / 30 pt de haut)', z11.every(z => z[0] >= 33) && z11[0][1] >= 42 && z11[1][1] >= 35 && z11[2][1] >= 35 && z11[3][1] >= 32, z11.map(z => z.join('×')).join(', '));
  // C56 : glisser pour changer d'étape
  await p.click('#btn-liste'); await p.click('#l-n'); await p.click('#et-oui'); await p.click('#btn-liste'); await p.click('#l-n'); await p.click('#et-oui');
  const pos = async () => { const m = (await p.textContent('#btn-liste')).match(/(\d+) \/ (\d+)/); return [+m[1], +m[2]]; };
  const glisser = async (x0, y0, dx, dy = 0, attente = 450) => {
    await p.mouse.move(x0, y0); await p.mouse.down();
    for (let k = 1; k <= 10; k++) await p.mouse.move(x0 + dx * k / 10, y0 + dy * k / 10);
    await p.mouse.up(); await p.waitForTimeout(attente);
  };
  const nbCentrages = () => p.evaluate(() => JSON.parse(localStorage.getItem('centrage-dash8.centrages') || '[]').length);
  const [n0, N] = await pos();
  vrai('C56 départ : dernière étape du jour', n0 === N && N >= 3, `${n0} / ${N}`);
  const idDernier = (await etat()).id, nb0 = await nbCentrages();
  await p.click('#v-dl'); await pave('4321'); await p.click('#pv-ok');
  const vide = await R('#masses');
  await glisser(vide.cx, vide.cy, 220);
  verif('C56 glisser vers la DROITE = étape précédente', await pos(), [N - 1, N]);
  verif('C56 l\'étape quittée est enregistrée (comme les flèches)', await p.evaluate(id => JSON.parse(localStorage.getItem('centrage-dash8.centrages')).find(x => x.id === id).carbu.dl, idDernier), 4321);
  const avantSieges = await p.$$eval('[data-k^="siege:"]', t => t.map(x => x.dataset.etat).join(''));
  const s00 = await coussin(5, 0);
  await glisser(s00.cx, s00.cy, -220);
  verif('C56 glisser vers la GAUCHE (en partant d\'un siège) = étape suivante', [await pos(), (await etat()).id], [[N, N], idDernier]);
  await glisser(s00.cx, s00.cy, 220);
  verif('C56 un glissé parti d\'un siège ne change aucun siège, n\'ouvre rien (aller-retour)', [(await pos())[0], await p.$$eval('[data-k^="siege:"]', t => t.map(x => x.dataset.etat).join('')), await p.locator('#fenetre').isVisible()], [N - 1, avantSieges, false]);
  await glisser(s00.cx, s00.cy, -220);
  // fin de liste : rebond, rien d'autre
  const trans = [];
  await p.mouse.move(vide.cx, vide.cy); await p.mouse.down();
  for (let k = 1; k <= 10; k++) await p.mouse.move(vide.cx - 22 * k, vide.cy);
  trans.push(await p.$eval('#principal', x => x.style.transform));
  await p.mouse.up(); await p.waitForTimeout(120); trans.push(await p.$eval('#principal', x => x.style.transform)); await p.waitForTimeout(400);
  trans.push(await p.$eval('#principal', x => x.style.transform));
  verif('C56 dernière étape + glisser à gauche : rebond, pas d\'étape créée', [await pos(), await nbCentrages(), (await etat()).id], [[N, N], nb0, idDernier]);
  vrai('C56 petite animation : l\'écran suit le doigt puis revient en place', /translateX\(-/.test(trans[0]) && trans[2] === '', JSON.stringify(trans));
  for (let k = 1; k < N; k++) await p.click('#et-prec');
  verif('C56 première étape', (await pos())[0], 1);
  await glisser(vide.cx, vide.cy, 220);
  verif('C56 première étape + glisser à droite : rebond, rien d\'autre', [(await pos())[0], await nbCentrages()], [1, nb0]);
  // gestes refusés
  await glisser(vide.cx, vide.cy, -60);
  verif('C56 glissé trop court (60 pt) : rien', (await pos())[0], 1);
  await glisser(vide.cx, vide.cy - 60, -120, 90);
  verif('C56 glissé pas assez horizontal : rien', (await pos())[0], 1);
  const e00 = await p.getAttribute('[data-k="siege:5:0"]', 'data-etat');
  await glisser(s00.cx, s00.cy, -50);
  verif('C56 glissé court parti d\'un siège : siège inchangé, rien d\'ouvert', [await p.getAttribute('[data-k="siege:5:0"]', 'data-etat'), await p.locator('#fenetre').isVisible(), (await pos())[0]], [e00, false, 1]);
  const pl = await R('[data-k="rang:3"].plus circle');
  await glisser(pl.cx, pl.cy, -200);
  verif('C56 glissé parti d\'un « + » : étape suivante, aucune fenêtre', [(await pos())[0], await p.locator('#fenetre').isVisible()], [2, false]);
  await p.click('#v-etape'); await p.locator('#fenetre').waitFor();
  const fen = await R('#fenetre');
  await glisser(fen.cx + 60, fen.t + 18, -200);
  verif('C56 fenêtre ouverte : glisser ne fait rien', [(await pos())[0], await p.locator('#fenetre').isVisible()], [2, true]);
  await p.click('#pv-a');
  await p.click('#btn-menu'); await p.waitForTimeout(300);
  const mn = await R('#menu');
  await glisser(mn.cx + 100, mn.t + 30, -200); // sur le titre de la première section (pas sur un bouton : la souris ferait un clic)
  verif('C56 menu ☰ ouvert : glisser ne fait rien', [(await pos())[0], await p.locator('#menu').isVisible()], [2, true]);
  await p.click('#m-fermer');
  await p.click('#trajet');
  await glisser(vide.cx, vide.cy, -220);
  verif('C56 pendant une saisie au clavier : rien', (await pos())[0], 2);
  await p.$eval('#trajet', x => x.blur());
  // toucher simple et appui long toujours bons
  const etT0 = await p.getAttribute('[data-k="siege:5:0"]', 'data-etat');
  await p.click('[data-k="siege:5:0"]');
  verif('C56 toucher simple d\'un siège toujours OK (vide → A → E → vide)', [etT0, await p.getAttribute('[data-k="siege:5:0"]', 'data-etat')], [etT0, { v: 'A', A: 'E', E: 'v' }[etT0]]);
  await p.click('[data-k="siege:5:0"]'); await p.click('[data-k="siege:5:0"]');
  verif('C56 trois touchers : siège revenu à son état', await p.getAttribute('[data-k="siege:5:0"]', 'data-etat'), etT0);
  const s01 = await coussin(5, 1);
  await p.mouse.move(s01.cx, s01.cy); await p.mouse.down(); await p.waitForTimeout(700); await p.mouse.up();
  vrai('C56 appui long toujours OK (fenêtre du siège)', await p.locator('#fenetre').isVisible() && (await p.textContent('#fenetre')).includes('Bagage'));
  await p.keyboard.press('Escape');
  verif('C56 aucun défilement de côté ni zoom', await p.evaluate(() => [scrollX, document.documentElement.scrollWidth <= innerWidth, getComputedStyle(document.querySelector('.main')).touchAction]), [0, true, 'pan-y']);
  await capture('20-v111-ecran');
  await p.click('#btn-corbeille'); await p.click('#cb-tout'); if (await p.locator('#cf-oui').count()) await p.click('#cf-oui') /* v1.28 (C141) : confirmation */; if (await p.locator('#sv-non').count()) await p.click('#sv-non'); /* v1.27 (C138) : page blanche */
  // ---------------------------------------------------------------- v1.12 : C62 à C64 (écran seulement)
  console.log('— Version 1.12 (dessin)');
  const cargoRang = async (i, kgs) => { await p.click(`[data-k="rang:${i}"]`); await p.click('#fenetre [data-mode="cargo"]'); await pave(kgs); await p.click('#rg-ok'); };
  await cargoRang(9, '60'); // loin du rang hélice (index 4)
  const m5 = await p.evaluate(() => {
    const R = e => e.getBoundingClientRect(), t = document.querySelector('[data-k="rang:9"].masse text'), fus = R(document.querySelector('#cabine svg path[fill="#fff"]'));
    const col = R(document.querySelector('[data-k="siege:9:0"] rect:not([fill="transparent"])')), r = R(t), h = [...document.querySelectorAll('#cabine text.helice')].map(R)[0];
    return { txt: t.textContent, fill: t.getAttribute('fill'), fs: +t.getAttribute('font-size'), dessus: fus.top - r.bottom, dx: (r.left + r.right) / 2 - (col.left + col.right) / 2, ligne: h ? Math.abs((r.top + r.bottom) / 2 - (h.top + h.bottom) / 2) : -1 };
  });
  // v1.25 (C128) : taille fixe = la plus grande où « 9 999 kg » tient dans la largeur d'un rang (14)
  vrai('C62/C128 masse du rang au-dessus du fuselage, centrée sur sa colonne, même marron, taille fixe (14)', m5.txt === '60 kg' && m5.fill === '#8a5a2b' && m5.fs === 14 && m5.dessus >= 0 && m5.dessus <= 6 && Math.abs(m5.dx) <= 0.6, JSON.stringify(m5));
  vrai('C62 sur la même ligne que « zone hélice » (rang hélice et voisins sans masse)', m5.ligne >= 0 && m5.ligne <= 1.5, m5.ligne.toFixed(1));
  verif('C62 dans l\'allée : « RANG » + n° seulement', await p.$$eval('#cabine text', t => t.filter(x => { const r = x.getBoundingClientRect(), a = document.querySelector('[data-k="siege:5:1"] rect:not([fill="transparent"])').getBoundingClientRect().bottom, b = document.querySelector('[data-k="siege:5:2"] rect:not([fill="transparent"])').getBoundingClientRect().top; const x0 = document.querySelector('[data-k="siege:0:0"]').getBoundingClientRect().left - 60, x1 = document.querySelector('[data-k="siege:15:0"]').getBoundingClientRect().right; return r.top > a && r.bottom < b && r.left > x0 && r.right < x1; }).every(x => /^(RANG|\d+)$/.test(x.textContent))), true);
  await p.click('[data-k="rang:9"].masse', { position: { x: 20, y: 6 } });
  vrai('C62 toucher la masse ouvre la fenêtre du rang', await p.locator('#fenetre').isVisible() && await p.locator('#fenetre [data-mode="cargo"]').count() === 1 && (await p.textContent('#rg-b')).replace(/\s/g, '') === '60kg', (await p.textContent('#fenetre')).slice(0, 60));
  await p.click('#rg-ok');
  // rang hélice (index 4) et ses voisins chargés, grosse masse : rien ne se chevauche
  await cargoRang(4, '1234'); await cargoRang(3, '120');
  const chev = await p.evaluate(() => {
    const L = [...document.querySelectorAll('#cabine text.helice, [data-k^="rang:"].masse text')].map(t => { const r = t.getBoundingClientRect(), f = r.height; return { t: t.textContent, l: r.left, r: r.right, h: r.top + 0.23 * f, b: r.bottom - 0.25 * f }; });
    const svg = document.querySelector('#cabine svg').getBoundingClientRect(), fus = document.querySelector('#cabine svg path[fill="#fff"]').getBoundingClientRect();
    const pb = [];
    for (let i = 0; i < L.length; i++) { if (L[i].h < svg.top - 0.5 || L[i].b > fus.top) pb.push('hors place ' + L[i].t); for (let j = i + 1; j < L.length; j++) { const w = Math.min(L[i].r, L[j].r) - Math.max(L[i].l, L[j].l), h = Math.min(L[i].b, L[j].b) - Math.max(L[i].h, L[j].h); if (w > 0.5 && h > 0.5) pb.push(L[i].t + ' / ' + L[j].t); } }
    return { n: L.length, pb };
  });
  vrai('C62 masses du rang hélice et des voisins + « zone hélice » : aucun chevauchement, tout au-dessus du fuselage', chev.n === 4 && !chev.pb.length, JSON.stringify(chev));
  await capture('21-v112-masses');
  await p.click('#btn-corbeille'); await p.click('#cb-tout'); if (await p.locator('#cf-oui').count()) await p.click('#cf-oui') /* v1.28 (C141) : confirmation */; if (await p.locator('#sv-non').count()) await p.click('#sv-non'); /* v1.27 (C138) : page blanche */
  // C63 : PSC Avt., PSC Arr. et JS exactement de la taille des sièges passagers
  const siegeTaille = sel => p.$eval(sel, g => { const r = g.querySelector('rect:not([fill="transparent"])').getBoundingClientRect(); return [r.width, r.height]; });
  const tp = await siegeTaille('[data-k="siege:5:0"]'), tav = await siegeTaille('[data-k="steward:P78"]'), tar = await siegeTaille('[data-k="steward:P79"]'), tjs = await siegeTaille('[data-k="co"]');
  vrai('C63 PSC Avt., PSC Arr. et JS de la même taille que les sièges passagers', [tav, tar, tjs].every(t => Math.abs(t[0] - tp[0]) < 0.3 && Math.abs(t[1] - tp[1]) < 0.3), JSON.stringify({ tp, tav, tar, tjs }));
  const lib = await p.evaluate(() => [['steward:P78'], ['steward:P79'], ['co']].map(([k]) => { const g = document.querySelector(`[data-k="${k}"]`), s = g.querySelector('rect:not([fill="transparent"])').getBoundingClientRect(); return [...g.querySelectorAll('text')].filter(t => t.textContent.length > 1).every(t => { const r = t.getBoundingClientRect(); return (r.bottom <= s.top + 0.5 || r.top >= s.bottom - 0.5) && +t.getAttribute('font-size') >= 15; }); }));
  verif('C63 libellés PSC Avt. / PSC Arr. / JS lisibles, hors des sièges', lib, [true, true, true]);
  const or = await p.evaluate(() => ['steward:P78', 'steward:P79', 'co'].map(k => { const g = document.querySelector(`[data-k="${k}"]`), r = [...g.querySelectorAll('rect:not([fill="transparent"])')].map(x => x.getBoundingClientRect()); return r[1].left < r[0].left + r[0].width / 2 ? 'avant' : 'arrière'; }));
  verif('C63 orientations gardées (dossier : PSC Avt. côté avant = face à l\'arrière ; PSC Arr. et JS côté arrière)', or, ['avant', 'arrière', 'arrière']);
  // C64 : « JS » à l'écran
  verif('C64 « JS » à l\'écran, plus de « CO » dans le dessin', await p.$$eval('#cabine text', t => [t.some(x => x.textContent === 'JS'), t.some(x => /\bCO\b/.test(x.textContent))]), [true, false]);
  await p.click('#btn-corbeille');
  vrai('C64 fenêtre d\'effacement : « JS »', (await p.textContent('#cb-charge')).includes('JS') && !/\bCO\b/.test(await p.textContent('#fenetre')));
  await p.keyboard.press('Escape');

  // C35 : siège du CO
  vrai('C35/C64 CO : siège dessiné, libellé « JS » dessous (v1.12)', await p.evaluate(() => {
    const g = document.querySelector('[data-k="co"]'), r = g.querySelector('rect[width="67"]'), t = [...g.querySelectorAll('text')].find(x => x.textContent === 'JS');
    return r && t && t.getBoundingClientRect().top >= r.getBoundingClientRect().bottom - 1 && g.dataset.etat === 'v' && r.getAttribute('fill') === '#fff';
  }));
  await p.click('[data-k="co"]');
  verif('C35 CO occupé : bleu « A », compté', [await p.getAttribute('[data-k="co"]', 'data-etat'), await p.$eval('[data-k="co"] rect[width="67"]', r => r.getAttribute('fill')), (await ch17('Pax')).P77], ['A', '#1d5fd1', 1]);
  await p.click('[data-k="co"]'); await p.click('[data-k="co"]');
  verif('C35 CO : toucher inchangé (vide → adulte → enfant → vide)', await p.getAttribute('[data-k="co"]', 'data-etat'), 'v');

  // C36 : rotation d'un siège, place exacte gardée
  await p.click('[data-k="siege:2:3"]');
  verif('C36 toucher : siège 4 du rang 5 → adulte, à sa place', [await etats(2), (await ch17('Pax')).O84], ['vvvA', 1]);
  await p.click('[data-k="siege:2:3"]');
  verif('C36 deuxième toucher → enfant', [await etats(2), (await ch17('Pax')).O84, (await ch17('Pax')).P84], ['vvvE', undefined, 1]);
  await p.click('[data-k="siege:2:3"]');
  verif('C36 troisième toucher → vide', [await etats(2), await ch17('Pax')], ['vvvv', {}]);
  await p.click('[data-k="siege:2:1"]'); await p.click('[data-k="siege:2:3"]'); await p.click('[data-k="siege:2:3"]');
  verif('C36 calcul par rang (1 adulte, 1 enfant), sièges à leur place', [await etats(2), (await ch17('Pax')).O84, (await ch17('Pax')).P84], ['vAvE', 1, 1]);
  await p.reload(); await p.waitForFunction(() => window.__app);
  verif('C36 place des sièges gardée après réouverture', await etats(2), 'vAvE');

  // appui long : fenêtre du siège, bagage
  await p.evaluate(() => localStorage.removeItem('centrage-dash8.poidsBagage')); // aucun poids déjà tapé
  await appuiLong('[data-k="siege:3:0"]');
  vrai('C36 appui long : fenêtre du siège ouverte et restée ouverte', await ouverte() && await p.locator('#sg').count() === 1);
  verif('C36 titre et 4 choix', [await p.textContent('#sg h2'), await p.$$eval('#sg [data-c] span', t => t.map(x => x.textContent))], ['Rang 6 · siège 1 (hublot)', ['Vide', 'Adulte 85 kg', 'Enfant 35 kg', 'Bagage']]);
  verif('C36 appui long : le siège n\'a pas tourné', await etats(3), 'vvvv');
  vrai('C36 pas de loupe ni de sélection iOS', await p.evaluate(() => { const c = getComputedStyle(document.querySelector('#cabine')); return (c.webkitUserSelect || c.userSelect) === 'none'; }) && /\.cabine, #cabine \{[^}]*-webkit-touch-callout: none/.test(await p.evaluate(() => fetch('css/app.css').then(r => r.text()))));
  await p.click('#sg [data-c="B"]'); // tout de suite après l'appui long : le toucher compte
  vrai('C36/C87 Bagage : case du poids et clavier dessous, dans le cadre du clavier', await p.locator('#sg .cadre-kp #sg-p').count() === 1 && await p.locator('#sg .cadre-kp .kp').count() === 1);
  await p.click('#sg-ok');
  vrai('C36 bagage sans poids refusé', await ouverte());
  await pave('20'); await p.click('#sg-ok');
  verif('C36 bagage de 20 kg sur le siège 1 : compté dans les bagages du rang', [await etats(3), (await ch17('Pax')).Q85, (await calc()).c.Q85], ['Bvvv', 20, 20]);
  await appuiLong('[data-k="siege:3:2"]'); await p.click('#sg [data-c="B"]');
  verif('C36 dernier poids tapé proposé', (await p.textContent('#sg-p')).replace(/\s/g, ''), '20kg');
  await pave('15'); await p.click('#sg-ok');
  await appuiLong('[data-k="siege:3:3"]'); await p.click('#sg [data-c="A"]'); await p.click('#sg-ok');
  verif('C36 siège 3 bagage 15 kg, siège 4 adulte', [await etats(3), (await ch17('Pax')).Q85, (await ch17('Pax')).O85], ['BvBA', 35, 1]);
  await appuiLong('[data-k="siege:3:1"]'); await p.click('#sg [data-c="E"]'); await p.click('#sg-a');
  verif('C36 Annuler : rien ne change', await etats(3), 'BvBA');
  await p.click('[data-k="siege:3:0"]');
  vrai('C36 toucher un siège bagage : fenêtre du siège (le bagage n\'est pas perdu)', await p.locator('#sg').count() === 1 && (await etats(3)) === 'BvBA');
  await p.click('#sg-a');
  verif('C36 résumé : bagages des sièges (v1.18 : kg dans le détail ; v1.17 : pastilles)', await pastillesTxt(), [['3 pax 205 kg', '2 Ad 170 kg · 1 Enf 35 kg · Bag 35 kg'], ['Cargo 0 kg', 'Cab 0 kg · CPT3 0 kg · CPT4 0 kg']]);

  // « + » sous chaque rang
  const plus = await p.evaluate(() => [...document.querySelectorAll('.plus')].map(g => { const c = g.querySelector('circle').getBoundingClientRect(), r = g.querySelector('rect').getBoundingClientRect();
    const s = document.querySelector(`[data-k="siege:${g.dataset.k.split(':')[1]}:3"] rect`).getBoundingClientRect(), f = document.querySelector('.cabine path').getBoundingClientRect();
    return { dx: Math.abs((c.left + c.right) / 2 - (s.left + s.right) / 2), d: c.width, l: r.width, h: r.height, hors: c.top >= f.bottom - 1 }; }));
  verif('C36 un « + » par rang (16)', plus.length, 16);
  vrai('C36 « + » alignés sur les rangs, sous le fuselage', plus.every(x => x.dx < 1 && x.hors));
  vrai('C36 « + » : cercle ≈ 25 à 29 points (v1.15 : un peu plus petit si la place manque), zone de toucher ≥ 30 points', plus.every(x => x.d >= 24 && x.l >= 30 && x.h >= 30), `cercle ${plus[0].d.toFixed(1)}, zone ${plus[0].l.toFixed(1)} × ${plus[0].h.toFixed(1)}`);
  vrai('C36 « zone hélice » au-dessus du rang 7', await p.evaluate(() => { const t = [...document.querySelectorAll('.cabine text')].find(x => x.textContent === 'zone hélice'); return t.getBoundingClientRect().bottom <= document.querySelector('[data-k="siege:4:0"] rect:not([fill="transparent"])').getBoundingClientRect().top; }));
  await p.click('.plus[data-k="rang:3"]');
  vrai('C36 « + » ouvre la fenêtre « Rang 6 », bagages des sièges indiqués', (await p.textContent('#rg h2')) === 'Rang 6' && (await p.textContent('#rg-sacs')).includes('2 (35 kg)'));
  vrai('C36 fenêtre du rang : places prises par les bagages', await p.locator('#rg [data-a="3"]').isDisabled() && !(await p.locator('#rg [data-a="2"]').isDisabled()));
  await p.click('#rg [data-a="2"]'); await p.click('#rg-ok');
  verif('C36/C82 après la fenêtre du rang : adultes aux hublots, puis bagages au couloir (ordre de remplissage)', [await etats(3), (await ch17('Pax')).O85, (await ch17('Pax')).Q85], ['ABBA', 2, 35]);
  { const [x, y] = await p.$eval('[data-k="rang:4"] text', t => { const r = t.getBoundingClientRect(); return [(r.left + r.right) / 2, (r.top + r.bottom) / 2]; }); await p.mouse.click(x, y); } // toucher du doigt sur le n° 7
  vrai('C36 toucher le n° du rang ouvre aussi la fenêtre', (await p.textContent('#rg h2')) === 'Rang 7'); await p.click('#rg-a');
  // rang CARGO
  await p.click('.plus[data-k="rang:6"]'); await p.click('#rg [data-mode="cargo"]'); await pave('150'); await p.click('#rg-ok');
  verif('C36 rang CARGO : sièges marron', [await etats(6), (await ch17('Pax')).Q88], ['BBBB', 150]);
  await p.click('[data-k="siege:6:1"]');
  vrai('C36 rang CARGO : toucher un siège ouvre « Rang 9 », cargo gardé', (await p.textContent('#rg h2')) === 'Rang 9' && (await ch17('Pax')).Q88 === 150);
  await p.click('#rg-a');
  await appuiLong('[data-k="siege:6:2"]');
  vrai('C36 rang CARGO : appui long ouvre aussi « Rang 9 »', (await p.locator('#rg').count()) === 1 && (await etats(6)) === 'BBBB');
  await p.click('#rg-a');

  // C34 : Pax ↔ Pax + Tank
  await p.fill('#trajet', 'LFTH-LFKB'); await p.fill('#vol', '41');
  await p.click('[data-k="co"]'); await p.click('[data-k="steward:P78"]');
  await p.click('[data-k="soute:cpt3"]'); await pave('400'); await p.click('#pv-ok');
  await p.click('button.v[data-champ="dl"]'); await pave('5000'); await p.click('#pv-ok');
  await p.click('button.v[data-champ="zfw"]'); await pave('25000'); await p.click('#pv-ok');
  const avantT = await etat();
  const dessinT = async () => p.$$eval('[data-k^="siege:"], [data-k="co"]', t => t.map(x => x.dataset.etat).join(''));
  const dessinPax = await dessinT();
  await p.click('#versions [data-version="Pax +Tank"]');
  const apresT = await etat();
  verif('C34 Pax → Pax + Tank : cases de chargement reprises', trie(apresT.charges['Pax +Tank']), trie(avantT.charges.Pax));
  verif('C34 bagages, sièges, max du jour repris', [apresT.sieges['Pax +Tank'], apresT.bagages['Pax +Tank'], apresT.maxJour['Pax +Tank']], [avantT.sieges.Pax, avantT.bagages.Pax, avantT.maxJour.Pax]);
  verif('C34 même dessin (siège par siège)', await dessinT(), dessinPax);
  verif('C34 ligne vol et carburant gardés', [await p.inputValue('#trajet'), await p.inputValue('#vol'), apresT.carbu.dl], ['LFTH-LFKB', '41', 5000]);
  vrai('C34 message « Chargement repris »', (await p.textContent('#toast')).startsWith('Chargement repris de Pax'));
  await p.click('[data-k="siege:0:0"]');
  await p.click('#versions [data-version="Pax"]');
  const retour = await etat();
  verif('C34 retour en Pax : modification faite en Pax + Tank reprise, rien de perdu', [trie(retour.charges.Pax), trie(retour.sieges.Pax)], [trie(retour.charges['Pax +Tank']), trie(retour.sieges['Pax +Tank'])]);
  verif('C34 rang 3 : adulte touché en Pax + Tank', (await etats(0)).charAt(0), 'A');
  await p.click('#versions [data-version="ECA"]');
  verif('C34 vers ECA : comme avant (rien repris)', await ch17('ECA'), {});
  await p.click('#versions [data-version="Pax"]');
  // Combi ↔ Combi + Tank
  const avionCombi = await p.evaluate(async () => {
    for (const o of document.querySelectorAll('#indicatif option')) {
      const s = document.querySelector('#indicatif'); s.value = o.value; s.dispatchEvent(new Event('change'));
      if (!document.querySelector('[data-version="Combi"]').classList.contains('off') && !document.querySelector('[data-version="Combi + Tank"]').classList.contains('off')) return o.value;
    }
    return null;
  });
  vrai('C34 un avion a Combi et Combi + Tank', avionCombi, String(avionCombi));
  await p.click('#versions [data-version="Combi"]');
  await p.click('[data-k="siege:0:0"]'); await p.click('[data-k="siege:1:1"]'); await p.click('[data-k="siege:1:1"]');
  await appuiLong('[data-k="siege:3:2"]'); await p.click('#sg [data-c="B"]'); await pave('18'); await p.click('#sg-ok');
  await p.click('[data-k="palette:O91"]'); await pave('700'); await p.click('#pv-ok');
  const combi = await etat(), dessinC = await dessinT();
  await p.click('#versions [data-version="Combi + Tank"]');
  const combiT = await etat();
  verif('C34 Combi → Combi + Tank : chargement et sièges repris', [trie(combiT.charges['Combi + Tank']), trie(combiT.sieges['Combi + Tank']), await dessinT()], [trie(combi.charges.Combi), trie(combi.sieges.Combi), dessinC]);
  await p.click('#versions [data-version="Combi"]');
  verif('C34 Combi + Tank → Combi : aller-retour sans perte', [trie((await etat()).charges.Combi), await dessinT()], [trie(combi.charges.Combi), dessinC]);
  await p.selectOption('#indicatif', 'MILAN 78'); await p.click('#versions [data-version="Pax"]');
  await p.click('#btn-corbeille'); await p.click('#cb-tout'); if (await p.locator('#cf-oui').count()) await p.click('#cf-oui') /* v1.28 (C141) : confirmation */; if (await p.locator('#sv-non').count()) await p.click('#sv-non'); /* v1.27 (C138) : page blanche */
  await p.setViewportSize({ width: 1180, height: 820 });

  console.log('— Feuille de centrage');
  await p.fill('#trajet', ''); await p.type('#trajet', 'lftwlfth');
  await feuille();
  verif('C29 plein écran, 4 pages', [await p.$eval('#feuille', f => { const r = f.getBoundingClientRect(); return [r.left, r.top, r.width === innerWidth, r.height === innerHeight].join(); }), await p.locator('#f-pages .page-a4 svg').count()], ['0,0,true,true', 4]);
  vrai('C29 pages en pleine largeur', await p.$$eval('#f-pages svg', t => t.every(s => s.getBoundingClientRect().width > innerWidth - 40)));
  const txtApercu = await p.textContent('#f-pages');
  verif('C64 impression inchangée : toujours « CO » (pas « JS »)', await p.$$eval('#f-pages text', t => [t.some(x => x.textContent.trim() === 'CO'), t.some(x => x.textContent.trim() === 'JS')]), [true, false]);
  vrai('impression sans avertissement de l\'appli', !/Outil personnel|Rév\. 34|À propos/.test(txtApercu));
  vrai('impression inchangée : pied de page du tableur', txtApercu.includes('Rév 34 – 02 JUIN 2026'));
  vrai('C25 anciens CDM et notes absents de l\'impression', !/Note ancienne|ZZZ/.test(txtApercu));
  verif('C10 page 1 : photo de l\'avion', await p.$$eval('#f-pages svg', t => t.map(s => s.querySelectorAll('image[href$="avion-page1.jpg"]').length)), [1, 0, 0, 0]);
  await capture('09-feuille-centrage');
  await p.$eval('#f-pages', z => { z.scrollTop = 2500; });
  vrai('C29 défilement, barre du haut fixe', (await p.$eval('#f-pages', z => z.scrollTop)) > 1000 && (await p.$eval('.feuille-barre', b => b.getBoundingClientRect().top)) === 0);
  await capture('09b-feuille-defilee');
  verif('C29 Fermer en rouge', await rouge('#f-fermer'), ROUGE);
  verif('C29 nom du fichier', await p.textContent('#f-nom'), 'W&B LFTW-LFTH rév. 34.pdf');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#f-partager')]);
  verif('C29 PDF partagé : nom exact', dl.suggestedFilename(), 'W&B LFTW-LFTH rév. 34.pdf');
  const fpdf = path.join(SORTIES, 'impression.pdf');
  await dl.saveAs(fpdf);
  const pdf = fs.readFileSync(fpdf);
  vrai('PDF valide', pdf.toString('latin1', 0, 5) === '%PDF-');
  const { PDFDocument } = require(path.join(RACINE, 'node_modules', 'pdf-lib'));
  const doc = await PDFDocument.load(pdf);
  verif('PDF : 4 pages A4 portrait', doc.getPages().map(pg => Object.values(pg.getSize()).map(Math.round).join('x')), ['595x842', '595x842', '595x842', '595x842']);
  verif('PDF : titre', doc.getTitle(), 'W&B LFTW-LFTH rév. 34');
  await p.click('#f-fermer');
  vrai('C29 Fermer revient à l\'écran principal', await p.$eval('#feuille', f => f.hidden));
  await p.fill('#trajet', '');
  await feuille();
  verif('C29 trajet vide : « W&B Centrage rév. 34.pdf »', await p.textContent('#f-nom'), 'W&B Centrage rév. 34.pdf');
  await p.click('#f-fermer');

  // ---------------------------------------------------------------- autres versions
  console.log('— Autres versions');
  for (const ind of ['MILAN 79', 'MILAN 75', 'MILAN 73']) {
    await p.selectOption('#indicatif', ind);
    for (const ver of ['Pax +Tank', 'Fret', 'Combi', 'Combi + Tank', 'ECA', 'ABE']) {
      const chip = p.locator(`#versions [data-version="${ver}"]`);
      if (await chip.evaluate(x => x.classList.contains('off'))) { console.log(`    (${ver} n'existe pas pour ${ind})`); continue; }
      await chip.click();
      const rr = await calc();
      vrai(`${ind} ${ver} : calcul`, rr.ok && Number.isFinite(rr.c.AK45));
      await capture(`10-${ind.replace(' ', '')}-${ver.replace(/\W+/g, '')}`);
    }
  }
  // Combi : palette au pavé et reproduction refusée faute de sièges
  await p.selectOption('#indicatif', 'MILAN 79');
  if (!(await p.locator('#versions [data-version="Combi"]').evaluate(x => x.classList.contains('off')))) {
    await p.click('#versions [data-version="Combi"]');
    await p.click('[data-k="palette:O91"]'); await pave('500'); await p.click('#pv-ok');
    verif('Combi : palette 1', (await calc()).c.S91, 500);
    await p.click('[data-k="rang:2"]'); await p.click('#fenetre [data-a="3"]'); await p.click('#fenetre [data-j="0"]'); await p.click('#rg-ok');
    e = await etat();
    verif('Combi : rang à 1 siège laissé tel quel', [e.charges.Combi.O84, e.charges.Combi.O86], [undefined, 3]);
    vrai('message de refus', (await p.textContent('#toast')).includes('Pas assez de sièges'));
  }
  // ABE : soute à retardant
  await p.selectOption('#indicatif', 'MILAN 78');
  if (!(await p.locator('#versions [data-version="ABE"]').evaluate(x => x.classList.contains('off')))) {
    await p.click('#versions [data-version="ABE"]');
    await p.click('[data-k="retardant"]'); await pave('6000'); await p.click('#pv-ok');
    verif('ABE : soute à retardant', (await calc()).c.S85, 6000);
    await capture('11-ABE-retardant');
  }

  // ---------------------------------------------------------------- hors ligne
  console.log('— Hors ligne');
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload(); await p.waitForFunction(() => window.__app);
  await p.waitForFunction(() => navigator.serviceWorker.controller);
  s.etat.hors = true; await ctx.setOffline(true);
  const avantHL = s.etat.requetes.length;
  await p.reload(); await p.waitForFunction(() => window.__app, null, { timeout: 15000 });
  vrai('appli ouverte sans réseau', (await calc()).ok);
  verif('aucune requête au serveur', s.etat.requetes.length, avantHL);
  await feuille();
  const [dl2] = await Promise.all([p.waitForEvent('download'), p.click('#f-partager')]);
  vrai('PDF créé sans réseau', fs.readFileSync(await dl2.path()).toString('latin1').startsWith('%PDF'));
  await ctx.setOffline(false);

  verif('aucune erreur JavaScript', erreurs, []);
  await b.close(); s.srv.close();
  console.log(`\n${n - ko}/${n} vérifications réussies${ko ? `, ${ko} ÉCHEC(S)` : ''}.`);
  process.exit(ko ? 1 : 0);
})().catch(err => { console.error(err); process.exit(2); });
