// Tests de bout en bout dans WebKit (moteur de Safari), profil iPad paysage, sans réseau extérieur.
// Lancer : outils/nodew.sh tests/app.test.cjs
const fs = require('node:fs');
const path = require('node:path');
const { webkit, demarrerServeur, IPAD, RACINE } = require('./commun.cjs');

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
  const p = await ctx.newPage();
  const erreurs = [];
  p.on('pageerror', e => erreurs.push(e.message));
  p.on('console', m => { if (m.type() === 'error') erreurs.push(m.text()); });
  const etat = () => p.evaluate(() => window.__app.etat());
  const calc = () => p.evaluate(() => { const r = window.__app.calcul(); return { ok: r.ok, c: r.c, rouges: r.ok ? [...r.rouges] : [] }; });
  const capture = nom => p.screenshot({ path: path.join(SORTIES, nom + '.png') });
  const pave = async chiffres => { for (const t of String(chiffres)) await p.click(`#fenetre .kp button[data-t="${t}"]`); };

  await p.goto(s.url);
  await p.waitForFunction(() => window.__app);

  // ---------------------------------------------------------------- écran principal
  console.log('— Écran principal');
  verif('7 versions', await p.locator('#versions .chip').count(), 7);
  verif('version Pax active', await p.textContent('#versions .chip.on'), 'Pax');
  verif('10 indicatifs MILAN 73 à 80', await p.$$eval('#indicatif option', o => o.map(x => x.value)), ['MILAN 73', 'MILAN 74', 'MILAN 75', 'MILAN 76', 'MILAN 77', 'MILAN 78', 'MILAN 79', 'MILAN 80']);
  const PHRASE = 'Outil personnel de vérification, basé sur le tableur Rév. 34. Ne remplace pas le document officiel sans accord de la compagnie.';
  verif('titre : version et révision du tableur', await p.textContent('#rev-titre'), 'v1.3 · Rév. 34');
  vrai('pied d\'écran : version 1.3 et avertissement', (await p.textContent('#apropos')).includes('version 1.3 · ' + PHRASE));
  await p.click('#btn-apropos');
  verif('À propos : phrase exacte', await p.textContent('#ap-texte'), PHRASE);
  vrai('À propos : Rév. 34 du 02 juin 2026', (await p.textContent('#fenetre')).includes('Rév. 34 (02 juin 2026)'));
  await capture('00-a-propos');
  await p.click('#ap-f');
  verif('icônes déclarées', await p.$$eval('link[rel="apple-touch-icon"], link[rel="icon"]', l => l.map(x => x.getAttribute('href')).sort()),
    ['icones/app-152.png', 'icones/app-16.png', 'icones/app-167.png', 'icones/app-180.png', 'icones/app-180.png', 'icones/app-32.png']);
  for (const ic of ['16', '32', '152', '167', '180', '192', '512']) {
    const t = await p.evaluate(async n => { const r = await fetch(`icones/app-${n}.png`); const im = await createImageBitmap(await r.blob()); return [r.status, im.width, im.height]; }, ic);
    verif(`icône ${ic} px`, t, [200, +ic, +ic]);
  }
  await p.selectOption('#indicatif', 'MILAN 73');
  const imm73 = await p.textContent('#immat');
  vrai('MILAN 73 : immatriculation et MR', /^F\w+ · MR$/.test(imm73), imm73);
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
  verif('C5 équipage : « / » tous les 3, 5 trigrammes max', await valeur('#equipage'), 'AAA/BBB/CCC/DDD/EEE');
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
  verif('résumé', await p.textContent('#resume'), '9 adultes · 3 enfants · 0 kg bagages');
  verif('sièges bleus A / orange E au rang 3', await p.$$eval('[data-k="rang:0"] rect[fill="#1d5fd1"]', t => t.length) / 2 + '/' + await p.$$eval('[data-k="rang:0"] rect[fill="#e07b00"]', t => t.length) / 2, '3/1');

  // CARGO
  await p.click('[data-k="rang:5"]');
  await p.click('#fenetre [data-mode="cargo"]');
  await pave('150');
  verif('pavé cargo avec « kg » (C8)', await p.textContent('#rg-b'), '150kg');
  await capture('03-fenetre-rang-cargo');
  await p.click('#rg-ok');
  e = await etat(); c = (await calc()).c;
  verif('cargo dans la colonne B du rang 8', [e.charges.Pax.Q87, c.S87], [150, 150]);
  vrai('sièges marron et kg sous le n° de rang', (await p.$$eval('[data-k="rang:5"] rect[fill="#8a5a2b"]', t => t.length)) === 8 && (await p.textContent('[data-k="rang:5"]')).includes('150 kg'));
  // ---- v1.3 : compteur total avion (C11) et Annuler (C12)
  console.log('— Compteur et Annuler (v1.3)');
  const totalEcran = () => p.textContent('#resume');
  const lireTotal = async () => (await p.textContent('#rg-total b')) + ' ' + (await p.textContent('#rg-total span'));
  const resume0 = await totalEcran(); const e0 = await etat();
  const [, a0, en0] = resume0.match(/(\d+) adultes? · (\d+) enfants?/).map(Number);
  await p.click('[data-k="rang:10"]');
  vrai('C11 plus de « N sièges » en haut', !(await p.textContent('#fenetre .entete-f')).includes('sièges'));
  verif('C11 total avion à l\'ouverture = résumé', await lireTotal(), `Total avion : ${a0 + en0} pax ${a0} adulte${a0 > 1 ? 's' : ''} · ${en0} enfant${en0 > 1 ? 's' : ''}`);
  await p.click('#fenetre [data-a="2"]');
  vrai('C11 +2 adultes immédiatement', (await lireTotal()).startsWith(`Total avion : ${a0 + en0 + 2} pax`));
  await p.click('#fenetre [data-e="1"]');
  vrai('C11 +1 enfant immédiatement', (await lireTotal()).includes(`${en0 + 1} enfant`));
  await p.click('#fenetre [data-j="11"]'); await p.click('#fenetre [data-j="12"]');
  vrai('C11 reproduction à 2 rangs comptée avant OK', (await lireTotal()).startsWith(`Total avion : ${a0 + en0 + 9} pax`));
  verif('C11 rien n\'est encore enregistré', JSON.stringify((await etat()).charges), JSON.stringify(e0.charges));
  await p.click('#fenetre [data-mode="cargo"]');
  vrai('C11 CARGO : le rang ne compte plus de passagers', (await lireTotal()).startsWith(`Total avion : ${a0 + en0} pax`));
  await p.click('#fenetre [data-mode="pax"]');
  await capture('03b-fenetre-rang-total');
  verif('C12 trois boutons : Vider, Annuler, OK', await p.$$eval('#fenetre .actions button', t => t.map(x => x.textContent)), ['Vider le rang', 'Annuler', 'OK']);
  vrai('C12 OK est le plus grand', await p.evaluate(() => { const [v, a, o] = [...document.querySelectorAll('#fenetre .actions button')].map(x => x.getBoundingClientRect().width); return o > a && o > v; }));
  await p.click('#rg-a');
  verif('C12 Annuler : rien ne change (rangs cochés compris)', JSON.stringify(await etat()), JSON.stringify(e0));
  verif('C12 Annuler : résumé inchangé', await totalEcran(), resume0);
  await p.click('[data-k="rang:10"]'); await p.click('#fenetre [data-a="2"]'); await p.click('#fenetre [data-j="11"]');
  const prevu = await lireTotal(); await p.click('#rg-ok');
  vrai('C11 après OK, le résumé montre le total annoncé', (await totalEcran()).startsWith(prevu.replace(/^Total avion : \d+ pax /, '')));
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
  vrai('hors enveloppe à l\'atterrissage et sans carburant (13,797 et 11,15 < 13,8)', v0.includes('Atterrissage : centrage 13,797 % trop avant (limite avant 13,8 %)') && v0.includes('Sans carburant : centrage 11,15 % trop avant'), v0);
  vrai('% MAC ATT en rouge, D/L en vert', await p.$eval('#mac-att', d => d.classList.contains('hors')) && !(await p.$eval('#mac-dl', d => d.classList.contains('hors'))));
  await capture('04-centrage-rempli');

  // CDM : noté seulement
  const avant = c.H35;
  await p.click('#btn-cdm');
  await p.fill('[data-cdm="0.masse"]', '50'); await p.fill('[data-cdm="1.masse"]', '-20');
  verif('total des CDM', await p.textContent('#c-t'), '30');
  await p.fill('[data-note="0"]', 'Note de test');
  await capture('05-cdm');
  await p.click('#c-f');
  c = (await calc()).c; verif('CDM sans effet sur le calcul', c.H35, avant);
  verif('total CDM pour l\'impression (U49)', c.U49, 30);

  // Détail du calcul
  await p.click('#btn-detail');
  vrai('détail : feuille de chargement', (await p.textContent('#d-p')).includes('Feuille de chargement'));
  await capture('06-detail-calcul');
  await p.click('#fenetre [data-o="2"]');
  vrai('détail : feuille de centrage', (await p.textContent('#d-p')).includes('% MAC'));
  await p.click('#d-f');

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
  const al = await p.textContent('#alertes-tableur');
  vrai('alerte « masse au décollage »', al.includes('Masse au décollage trop élevée'), al);
  await capture('07-alertes');
  // Max du jour supérieur au structural → case rouge comme le tableur
  await p.click('#v-tow'); await pave('30000'); await p.click('#pv-ok');
  vrai('max du jour > structural en rouge', await p.$eval('#v-tow', b => b.classList.contains('rouge')));
  await p.click('#v-tow'); await p.click('#pv-r');
  verif('remis au max structural', (await calc()).c.AC8, (await calc()).c.AE7);

  // ---------------------------------------------------------------- enveloppe
  console.log('— Enveloppe');
  await p.click('#btn-liste'); await p.click('#l-n');
  await p.click('[data-k="soute:cpt3"]'); await pave('1000'); await p.click('#pv-ok');
  await p.click('[data-k="soute:cpt4"]'); await pave('454'); await p.click('#pv-ok');
  await p.click('#v-dl'); await pave('500'); await p.click('#pv-ok');
  await p.click('#v-etape'); await pave('300'); await p.click('#pv-ok');
  const v = await p.textContent('#verdict');
  vrai('bandeau rouge « trop arrière »', v.includes('Hors enveloppe') && v.includes('trop arrière') && v.includes('limite arrière 36 %'), v);
  vrai('% MAC D/L en rouge', await p.$eval('#mac-dl', d => d.classList.contains('hors')));
  await capture('08-hors-enveloppe');

  // ---------------------------------------------------------------- étape suivante et liste
  console.log('— Étape suivante, liste');
  const id1 = (await etat()).id;
  await p.click('#btn-etape');
  e = await etat();
  vrai('nouvelle copie', e.id !== id1 && e.charges.Pax.O101 === 1000);
  verif('carburants vidés', e.carbu, { dl: null, etape: null });
  vrai('carburants clignotent', await p.$eval('#v-dl', b => b.classList.contains('clignote')) && await p.$eval('#v-etape', b => b.classList.contains('clignote')));
  await p.click('#v-dl'); await pave('600'); await p.click('#pv-ok');
  await p.click('#v-etape'); await pave('300'); await p.click('#pv-ok');
  vrai('ne clignotent plus après saisie', !(await p.$eval('#v-dl', b => b.classList.contains('clignote'))));
  await p.click('#btn-liste');
  const nb = await p.locator('#fenetre [data-ouvrir]').count();
  vrai('liste des centrages', nb >= 3, String(nb));
  await p.click(`#fenetre [data-ouvrir="${id1}"]`);
  verif('centrage rouvert', (await etat()).id, id1);
  await p.reload(); await p.waitForFunction(() => window.__app);
  verif('conservé après rechargement', (await etat()).id, id1);

  // ---------------------------------------------------------------- v1.2 : zoom, couleurs, kg, masses, corbeille
  console.log('— Version 1.2');
  vrai('C1 zoom bloqué (viewport)', /maximum-scale=1/.test(await p.getAttribute('meta[name=viewport]', 'content')) && /user-scalable=no/.test(await p.getAttribute('meta[name=viewport]', 'content')));
  verif('C1 double toucher sans zoom (touch-action)', await p.evaluate(() => [getComputedStyle(document.body).touchAction, getComputedStyle(document.querySelector('#cabine svg')).touchAction]), ['pan-x pan-y', 'pan-x pan-y']);
  vrai('C1 champs ≥ 16 px (pas de zoom à la saisie)', (await p.$$eval('.yv2, .sel select', t => t.map(e => parseFloat(getComputedStyle(e).fontSize)))).every(x => x >= 16));
  verif('C1 deux touchers rapides = deux touchers', await p.evaluate(() => { let k = 0; const b = document.querySelector('#resume'); const f = () => k++; b.addEventListener('click', f); b.click(); b.click(); b.removeEventListener('click', f); return k; }), 2);
  const fond = sel => p.$eval(sel, e => getComputedStyle(e).backgroundColor);
  verif('C9 cases hors avion en bleu pastel', [await fond('#trajet'), await fond('#indicatif'), await fond('[data-champ="zfw"]')], Array(3).fill('rgb(219, 234, 254)'));
  verif('C9 cases dans l\'avion restent jaunes', await p.$eval('[data-k="soute:pend"] rect', e => e.getAttribute('fill')), '#fff7b3');
  vrai('C8 « kg » dans la case max sans carburant', (await p.innerHTML('[data-champ="zfw"]')).includes('<span class="u">kg</span>'));
  await p.click('[data-champ="dl"]'); await pave('4900');
  verif('C8 « kg » dans le pavé', (await p.textContent('#pv')).replace(/\s/g, ''), '4900kg');
  await p.click('#pv-ok');
  verif('C8 carburant affiché « 4 900 kg »', (await p.textContent('[data-champ="dl"]')).replace(/\s/g, ''), '4900kg');
  await p.click('[data-k="soute:pend"]');
  await pave('20');
  verif('C8 « kg » dans le pavé de la penderie (jaune, dans l\'avion)', [(await p.textContent('#pv')).replace(/\s/g, ''), await fond('#pv')], ['20kg', 'rgb(255, 247, 179)']);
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
  vrai('corbeille à gauche de « Centrages »', await p.evaluate(() => document.querySelector('#btn-corbeille').nextElementSibling.id === 'btn-liste'));
  await p.click('#btn-corbeille');
  verif('3 choix', await p.$$eval('#fenetre .choix-corbeille button', t => t.map(x => x.querySelector('b')?.textContent || x.textContent)), ['Tout effacer', 'Effacer le chargement', 'Annuler']);
  await p.click('#cb-annuler');
  verif('Annuler : rien ne change', JSON.stringify(await etat()), JSON.stringify(av0));
  await p.click('#btn-corbeille'); await p.click('#cb-charge');
  let e2 = await etat(); let c2 = (await calc()).c;
  verif('Effacer le chargement : sièges, soutes vides, penderie 30', [Object.values(e2.charges).flatMap(Object.keys).length, c2.S98], [0, 30]);
  verif('Effacer le chargement : le reste ne bouge pas', [e2.trajet, e2.vol, e2.date, e2.equipage, e2.carbu, e2.maxJour, e2.cdm, e2.indicatif, e2.version], [av0.trajet, av0.vol, av0.date, av0.equipage, av0.carbu, av0.maxJour, av0.cdm, av0.indicatif, av0.version]);
  vrai('Effacer le chargement : nouveau centrage', e2.id !== av0.id);
  await p.click('#btn-corbeille'); await p.click('#cb-tout');
  e2 = await etat(); c2 = (await calc()).c;
  verif('Tout effacer : champs vides', [e2.trajet, e2.vol, e2.equipage, e2.carbu.dl, e2.carbu.etape, Object.keys(e2.maxJour).length, Object.values(e2.charges).flatMap(Object.keys).length], ['', '', '', null, null, 0, 0]);
  verif('Tout effacer : date du jour', e2.date, new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: '2-digit' }));
  verif('Tout effacer : max du jour = max structure (MILAN 78)', [c2.D36, c2.D40, c2.D44], [26308, 29574, 28123]);
  verif('Tout effacer : avion et version gardés', [e2.indicatif, e2.version], [av0.indicatif, av0.version]);
  await p.click('#btn-liste');
  vrai('centrage enregistré intact dans la liste', (await p.textContent('#fenetre')).includes('LFMQ-LFKB · vol 7'));
  await p.keyboard.press('Escape');
  await p.click('#btn-liste'); await p.locator('#fenetre li', { hasText: 'vol 7' }).last().locator('button').first().click();
  verif('centrage enregistré rouvert tel quel', [(await etat()).maxJour, (await etat()).charges], [av0.maxJour, av0.charges]);

  // ---------------------------------------------------------------- impression
  console.log('— Impression');
  await p.click('#btn-apercu');
  verif('aperçu : 4 pages', await p.locator('#a-p svg').count(), 4);
  const txtApercu = await p.textContent('#a-p');
  vrai('impression sans « À propos » ni avertissement de l\'appli', !/Outil personnel|Rév\. 34|À propos/.test(txtApercu));
  vrai('impression inchangée : pied de page du tableur', txtApercu.includes('Rév 34 – 02 JUIN 2026'));
  verif('C10 page 1 : photo de l\'avion', await p.$$eval('#a-p svg', t => t.map(s => s.querySelectorAll('image[href$="avion-page1.jpg"]').length)), [1, 0, 0, 0]);
  await capture('09-apercu');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#a-i')]);
  const fpdf = path.join(SORTIES, 'impression.pdf');
  await dl.saveAs(fpdf);
  const pdf = fs.readFileSync(fpdf);
  vrai('PDF valide', pdf.toString('latin1', 0, 5) === '%PDF-');
  const { PDFDocument } = require(path.join(RACINE, 'node_modules', 'pdf-lib'));
  const doc = await PDFDocument.load(pdf);
  verif('PDF : 4 pages A4 portrait', doc.getPages().map(pg => Object.values(pg.getSize()).map(Math.round).join('x')), ['595x842', '595x842', '595x842', '595x842']);
  await p.keyboard.press('Escape');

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
  const [dl2] = await Promise.all([p.waitForEvent('download'), p.click('#btn-imprimer')]);
  vrai('PDF créé sans réseau', fs.readFileSync(await dl2.path()).toString('latin1').startsWith('%PDF'));
  await ctx.setOffline(false);

  verif('aucune erreur JavaScript', erreurs, []);
  await b.close(); s.srv.close();
  console.log(`\n${n - ko}/${n} vérifications réussies${ko ? `, ${ko} ÉCHEC(S)` : ''}.`);
  process.exit(ko ? 1 : 0);
})().catch(err => { console.error(err); process.exit(2); });
