// v1.20 : écran principal (C107 à C113, maquette écran v2) ; lest du MILAN 80 en Fret (v1.26 : 100 kg, valeur du tableur).
// Hors ligne (aucun appel au NAS). Exemples INVENTÉS. Lancer : outils/nodew.sh tests/v120.test.cjs
const { webkit, demarrerServeur, nouvelIpad } = require('./commun.cjs');
let ko = 0, n = 0;
const verif = (nom, obtenu, attendu) => {
  n++; const ok = JSON.stringify(obtenu) === JSON.stringify(attendu); if (!ok) ko++;
  console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(obtenu)}${ok ? '' : '  (attendu ' + JSON.stringify(attendu) + ')'}`);
};
const vrai = (nom, cond, detail = '') => verif(nom + (detail ? ` [${detail}]` : ''), !!cond, true);
const MID = 'm-v120';
const etape = (version, indicatif, ch, maxJour = {}) => ({
  id: 'e-1', cree: 1, modifie: 2, version, indicatif, trajet: 'LFAA-LFBB', vol: '1', date: '20/12/26', equipage: '', carbu: { dl: 3000, etape: 1500 },
  maxJour: { [version]: maxJour }, charges: { [version]: ch }, bagages: {}, sieges: {}, cdm: [], conditions: [], si: [], notes: [], prepare: '', approuve: '', clignote: false,
  fdm: '', mission: MID, ordreSieges: 2,
});
const PAX = { O82: 4, O83: 4, O84: 4, O85: 4, O86: 4, O87: 4, O88: 1, Q94: 120, Q95: 120, Q96: 120, Q97: 120, O101: 1000 };
const ABE_HORS = { S85: 6000, P87: 1500, P88: 900 }; // points hors des axes (ABE : 16 à 26 % MAC)
const FRET_LOURD = Object.fromEntries([...Array(14)].map((_, i) => ['S' + (84 + i), 1250]));
const AVION119 = { pax: 250.5, abe: 250.5, fret: 250.5 }; // hauteur du dessin de l'avion en 1.19 (commit 0f3934b) ; v1.25 (C127) : sans le bandeau des cases rouges, ABE et Fret chargés gardent toute leur hauteur

(async () => {
  const debut = Date.now();
  const s = await demarrerServeur();
  const b = await webkit.launch();
  const erreurs = [];
  const p = await (await nouvelIpad(b, s, 'ipad-v120')).newPage();
  p.on('pageerror', e => erreurs.push(e.message));
  await p.setViewportSize({ width: 1080, height: 810 });
  await p.goto(s.url); await p.waitForFunction(() => window.__app);
  const charger = async e => {
    await p.evaluate(([e, mid]) => { localStorage.clear(); localStorage.setItem('centrage-dash8.missions', JSON.stringify([{ id: mid, nom: '', fdm: '', cree: 1 }])); localStorage.setItem('centrage-dash8.centrages', JSON.stringify([e])); localStorage.setItem('centrage-dash8.courant', e.id); }, [e, MID]);
    await p.reload(); await p.waitForFunction(() => window.__app);
  };
  const style = (sel, props) => p.$eval(sel, (x, pr) => { const c = getComputedStyle(x); return pr.map(k => c[k]); }, props);
  const entier = () => p.evaluate(() => {
    const els = [...document.querySelectorAll('.inp, .inp > span, .inp .v, .gauge .gl, #dispo, #masse-base, .ko div, #immat, .chip, .sel-txt, .main h3')];
    return { deb: els.filter(x => x.scrollWidth > x.clientWidth + 0.5 || x.scrollHeight > x.clientHeight + 1).map(x => (x.id || x.className) + ' « ' + x.textContent.slice(0, 16) + ' »'),
      page: document.documentElement.scrollHeight <= innerHeight, avion: Math.round(document.querySelector('#cabine svg').getBoundingClientRect().height * 10) / 10 };
  });

  console.log('— C107 : Masse de Base neutre');
  await charger(etape('Pax', 'MILAN 80', PAX));
  verif('fond, bordure, titre, valeur, détail', [await style('#masse-base', ['backgroundColor', 'borderTopColor']), await style('#masse-base .l1 b', ['color']), await style('#masse-base .l1 .v', ['color']), await style('#masse-base .l2', ['color'])],
    [['rgb(238, 241, 245)', 'rgb(159, 176, 198)'], ['rgb(11, 37, 69)'], ['rgb(11, 37, 69)'], ['rgb(61, 74, 92)']]);

  console.log('— C109 : saisies plus grandes, lignes réparties, rien de coupé');
  const sai = await p.evaluate(() => [...document.querySelectorAll('.col .inp .v')].map(v => { const r = v.getBoundingClientRect(), c = getComputedStyle(v); return [Math.round(r.height), parseFloat(c.fontSize), Math.round(r.width)]; }));
  vrai('5 cases : hauteur ≥ 42 (1.19 : 32), chiffres 20 px (1.19 : 16), largeur ≥ 104 (1.19 : 76)', sai.length === 5 && sai.every(([h, f, l]) => h >= 42 && f === 20 && l >= 104), JSON.stringify(sai));
  vrai('lignes réparties sur toute la hauteur (vide en bas des cartes ≤ 16 px)', await p.evaluate(() => [...document.querySelectorAll('.col .k')].every(k => { const d = k.lastElementChild.getBoundingClientRect().bottom, q = k.getBoundingClientRect().bottom; return q - d <= 16; })));
  await charger(etape('Pax', 'MILAN 80', PAX, { tow: 29574, ldw: 28123, zfw: 26308 }));
  const en5 = await entier();
  vrai('5 chiffres (« 29 574 ») : aucun libellé ni chiffre coupé ou à la ligne', !en5.deb.length && await p.evaluate(() => [...document.querySelectorAll('.inp .v, .inp > span')].every(x => { const l = parseFloat(getComputedStyle(x).lineHeight) || parseFloat(getComputedStyle(x).fontSize) * 1.3; return x.firstChild && x.getClientRects().length && Math.round(x.querySelector('.s') ? x.firstChild.parentNode.getBoundingClientRect().height : x.getBoundingClientRect().height) < l * 2.6; })), JSON.stringify(en5.deb));
  verif('« Max … kg » rouges toujours là', await p.$$eval('.inp .s', t => t.map(x => [x.textContent, getComputedStyle(x).color])), [['Max 29 574 kg', 'rgb(208, 0, 0)'], ['Max 28 123 kg', 'rgb(208, 0, 0)'], ['Max 26 308 kg', 'rgb(208, 0, 0)']].map(([t, c]) => [t.replace(/ /g, ' '), c]));

  console.log('— C110 : valeurs noires, pastille à la couleur d\'état');
  await charger(etape('Pax', 'MILAN 80', PAX));
  verif('pastilles vertes, chiffres noirs ; Charge Offerte restante noire', [await p.$$eval('.gauge .pastille', t => t.map(x => [x.className.split(' ')[1], getComputedStyle(x).color, getComputedStyle(x).borderTopColor])), await style('#dispo .gros', ['color'])],
    [[['ok', 'rgb(17, 17, 17)', 'rgb(26, 158, 74)'], ['ok', 'rgb(17, 17, 17)', 'rgb(26, 158, 74)'], ['ok', 'rgb(17, 17, 17)', 'rgb(26, 158, 74)']], ['rgb(17, 17, 17)']]);
  await charger(etape('Pax', 'MILAN 80', PAX, { zfw: 20000 }));
  // v1.25 (C126) : la pastille en dépassement clignote ; couleurs lues au « rouge pâle » du clignotement (fond de la 1.20)
  verif('dépassement : pastille rouge (fond, bordure), chiffres noirs', await p.$eval('[data-jauge="Sans Carburant"] .pastille', x => { x.getAnimations().forEach(a => { a.pause(); a.currentTime = 1000; }); return [x.className.split(' ')[1], getComputedStyle(x).color, getComputedStyle(x).backgroundColor, getComputedStyle(x).borderTopColor]; }), ['rouge', 'rgb(17, 17, 17)', 'rgb(253, 226, 226)', 'rgb(196, 22, 28)']);
  await charger(etape('Fret', 'MILAN 80', FRET_LOURD));
  verif('charge négative : bulle rouge, chiffres noirs', [await p.$eval('#dispo', x => x.classList.contains('neg')), await style('#dispo .gros', ['color'])], [true, ['rgb(17, 17, 17)']]);

  console.log('— C111 : titres en bandeau bleu marine');
  await charger(etape('Pax', 'MILAN 80', PAX));
  verif('3 bandeaux bleu marine, texte blanc gras 15 px ; carte Masses sans titre', await p.evaluate(() => [[...document.querySelectorAll('.main .k > h3')].map(h => { const c = getComputedStyle(h), k = h.parentElement.getBoundingClientRect(), r = h.getBoundingClientRect(); return [h.textContent, c.backgroundColor, c.color, c.fontWeight, c.fontSize, Math.abs(r.top - k.top) <= 1.5 && Math.abs(r.left - k.left) <= 1.5 && Math.abs(r.right - k.right) <= 1.5]; }), !document.querySelector('#masses h3')]),
    [[['Carburant', 'rgb(19, 41, 75)', 'rgb(255, 255, 255)', '800', '15px', true], ['Max conditions du jour', 'rgb(19, 41, 75)', 'rgb(255, 255, 255)', '800', '15px', true], ['Centrage', 'rgb(19, 41, 75)', 'rgb(255, 255, 255)', '800', '15px', true]], true]);

  console.log('— C108 : points hors des axes visibles au bord ; bandeau non tronqué');
  await charger(etape('ABE', 'MILAN 73', ABE_HORS));
  const ha = await p.evaluate(() => {
    const zone = document.querySelector('#graphe svg > rect').getBoundingClientRect();
    return [...document.querySelectorAll('#graphe .hors-axes')].map(g => { const r = g.getBoundingClientRect(); return [g.dataset.point, g.textContent, r.left >= zone.left - 0.5 && r.right <= zone.right + 0.5 && r.top >= zone.top - 0.5 && r.bottom <= zone.bottom + 0.5, getComputedStyle(g.querySelector('text')).fill]; });
  });
  verif('ABE M73 : D/L (gauche), ATT (droite), ZFW (gauche) au bord, en rouge, valeur en % MAC', ha, [['D/L', '◀ D/L 14,4 %', true, 'rgb(196, 22, 28)'], ['ATT', 'ATT 56,6 % ▶', true, 'rgb(196, 22, 28)'], ['ZFW', '◀ ZFW 12,3 %', true, 'rgb(196, 22, 28)']]);
  vrai('étiquettes hors axes sans chevauchement', await p.evaluate(() => { const r = [...document.querySelectorAll('#graphe .hors-axes rect')].map(x => x.getBoundingClientRect()); return r.every((a, i) => r.every((c, j) => i === j || a.right <= c.left || c.right <= a.left || a.bottom <= c.top || c.bottom <= a.top)); }));
  const ko3 = await p.evaluate(() => [...document.querySelectorAll('.ko div')].map(d => [d.textContent, d.scrollWidth <= d.clientWidth + 0.5, getComputedStyle(d).textOverflow]));
  verif('bandeau : limites lisibles, rien de tronqué', ko3, [['D/L 14,37 % trop avant (limite 20,76 %)', true, 'clip'], ['ATT 56,55 % trop arrière (limite 23,2 %)', true, 'clip'], ['ZFW 12,28 % trop avant (limite 19,98 %)', true, 'clip']]);
  await p.click('#verdict'); await p.locator('.liste-al').waitFor();
  vrai('toucher le bandeau : textes complets dans la fenêtre', (await p.textContent('.liste-al')).includes('limite arrière 23,2 %'));
  await p.keyboard.press('Escape').catch(() => {}); await charger(etape('Fret', 'MILAN 80', FRET_LOURD));
  verif('Fret très lourd : 3 points au-dessus des axes, valeur en kg', await p.$$eval('#graphe .hors-axes', t => t.map(g => g.textContent.replace(/[\u202f\u00a0]/g, ' '))), ['▲ D/L 37 730 kg', '▲ ATT 36 230 kg', '▲ ZFW 34 730 kg']); // v1.26 : lest MILAN 80 Fret 100 kg (−120)
  vrai('Fret très lourd : bandeau sur une ligne par point', await p.evaluate(() => [...document.querySelectorAll('.ko div')].every(d => d.getBoundingClientRect().height < 16 && /max \d/.test(d.textContent))));

  console.log('— C112 : immatriculation sous M80, sans MR / MRE');
  await charger(etape('Pax', 'MILAN 80', PAX));
  const bande = await p.evaluate(() => { const s = document.querySelector('.sel').getBoundingClientRect(), i = document.querySelector('#immat').getBoundingClientRect(); return { bouton: document.querySelector('#sel-txt').textContent, immat: document.querySelector('#immat').textContent, sous: i.top >= s.bottom - 0.5, centre: Math.abs((i.left + i.right) / 2 - (s.left + s.right) / 2) < 1, entier: i.left >= 0 && document.querySelector('#immat').scrollWidth <= document.querySelector('#immat').clientWidth + 0.5, mr: /\bMRE?\b/.test(document.querySelector('.ligne-vol').innerText) }; });
  verif('bouton « M80 », « F-ZBMM » dessous, centré, entier ; pas de MR / MRE dans la bande', bande, { bouton: 'M80', immat: 'F-ZBMM', sous: true, centre: true, entier: true, mr: false });
  verif('MR / MRE dans la liste du sélecteur', await p.$$eval('#indicatif option', t => t.filter(o => /7[3-9]|80/.test(o.value)).map(o => o.textContent)).then(l => [l[0], l[l.length - 1]]), ['M73 · F-ZBMC · MR', 'M80 · F-ZBMM · MRE']);
  await p.selectOption('#indicatif', 'MILAN 78');
  verif('changer d\'avion : bouton et immatriculation suivent', [await p.textContent('#sel-txt'), await p.textContent('#immat')], ['M78', 'F-ZBMK']);

  console.log('— C113 : bouton et onglets de 44 pt, zone de toucher = bouton visible');
  await charger(etape('Pax', 'MILAN 80', PAX));
  const ong = await p.evaluate(() => [...document.querySelectorAll('.ligne-vol .chip'), document.querySelector('.sel-txt')].map(c => [Math.round(c.getBoundingClientRect().height), parseFloat(getComputedStyle(c).fontSize)]));
  vrai('7 onglets et bouton : 44 px de haut (1.19 : 26 et 35), texte ≥ 15 px (1.19 : 12 et 15)', ong.length === 8 && ong.every(([h, f]) => h === 44 && f >= 15), JSON.stringify(ong));
  const toucher = async (v, dy) => { const bb = await p.locator(`.ligne-vol .chip[data-version="${v}"]`).boundingBox(); await p.mouse.click(bb.x + bb.width / 2, dy < 0 ? bb.y + dy : bb.y + bb.height + dy); await p.waitForTimeout(150); return p.getAttribute('.ligne-vol .chip.on', 'data-version'); };
  verif('toucher 3 px au-dessus ou au-dessous d\'un onglet : la version ne change PAS', [await toucher('Fret', -3), await toucher('Fret', 3), await toucher('Combi', -3), await toucher('Combi', 3)], ['Pax', 'Pax', 'Pax', 'Pax']);
  const dedans = async (v, haut) => { const bb = await p.locator(`.ligne-vol .chip[data-version="${v}"]`).boundingBox(); await p.mouse.click(bb.x + bb.width / 2, haut ? bb.y + 2 : bb.y + bb.height - 2); await p.waitForTimeout(150); return p.getAttribute('.ligne-vol .chip.on', 'data-version'); };
  verif('toucher l\'onglet lui-même, 2 px sous son bord haut / au-dessus de son bord bas : la version change', [await dedans('Fret', true), await dedans('Pax', false)], ['Fret', 'Pax']);
  vrai('zone de toucher = rectangle visible (aucun ::after, pas de marge invisible)', await p.evaluate(() => { const c = document.querySelector('.ligne-vol .chips'), s = getComputedStyle(c); return parseFloat(s.paddingTop) === 0 && parseFloat(s.paddingBottom) === 0 && getComputedStyle(document.querySelector('.ligne-vol .chip'), '::after').content === 'none'; }));

  console.log('— Lest du MILAN 80 en Fret : 100 kg (v1.26 : valeur du tableur ; les autres inchangés)');
  const lests = await p.evaluate(async () => { const { VALEURS } = await import('./js/donnees.js'); return Object.fromEntries(Object.entries(VALEURS).filter(([k]) => k.startsWith('Valeurs')).map(([k, v]) => [k, v.E17])); });
  verif('Fret : MILAN 80 = 100 (v1.26)', lests['Valeurs Fret'], { 'MILAN 73': 170, 'MILAN 74': 170, 'MILAN 75': 220, 'MILAN 76': 210, 'MILAN 77': 220, 'MILAN 78': 220, 'MILAN 79': 220, 'MILAN 80': 100 });
  verif('autres versions inchangées', ['Valeurs Pax', 'Valeurs Combi', 'Valeurs Combi +Tank', 'Valeurs ECA', 'Valeurs ABE'].map(f => lests[f]['MILAN 80'] + '/' + lests[f]['MILAN 73']), ['220/170', '220/170', '220/170', '220/0', '220/170']);
  await charger(etape('Fret', 'MILAN 80', { S84: 500 }));
  verif('écran Fret M80 : Masse de Base avec lest 100 (v1.26)', (await p.textContent('#masse-base .l2')).replace(/\s/g, ' '), 'Vide 16 920 kg + PNT 180 kg + Penderie 30 kg + Lest 100 kg');

  console.log('— Règle absolue : 7 versions + MR, pire cas, avion inchangé');
  for (const [nom, e] of [['pax', etape('Pax', 'MILAN 80', PAX)], ['abe', etape('ABE', 'MILAN 73', ABE_HORS)]]) {
    await charger(e); const en = await entier();
    verif(`${nom} : hauteur de l'avion identique à la 1.19, rien de coupé, page sans défilement`, [en.avion, en.deb, en.page], [AVION119[nom], [], true]);
  }
  const avions = await p.$$eval('#indicatif option', t => t.map(o => o.value));
  const pire = { Pax: { ...PAX, O98: 150, O99: 200, O100: 300, O102: 400, Q82: 90 }, Fret: { ...FRET_LOURD, P98: 150, P99: 1500, P100: 900 }, Combi: { O84: 1, O85: 1, O86: 4, Q87: 1200, Q88: 1200, P101: 300, P102: 300, P103: 1500, P104: 900, ...Object.fromEntries([...Array(9)].map((_, i) => ['O' + (91 + i), 1250])) }, ECA: { O84: 4, P85: 4, Q86: 1200, O89: 1250, O90: 1250, O91: 1250, P92: 150, P93: 1500, P94: 900 }, ABE: { S85: 6000, P86: 150, P87: 1500, P88: 900 } };
  for (const v of ['Pax', 'Pax +Tank', 'Fret', 'Combi', 'Combi + Tank', 'ECA', 'ABE']) {
    const ch = pire[v.startsWith('Pax') ? 'Pax' : v.startsWith('Combi') ? 'Combi' : v];
    for (const av of avions) {
      await charger(etape(v, av, ch, { tow: 99999, ldw: 99999, zfw: 99999 })); if (await p.isVisible('#indispo')) continue;
      const en = await entier(), chev = await p.evaluate(() => document.querySelector('#resume .pst').getBoundingClientRect().left >= document.querySelector('.ligne-vol .chips').getBoundingClientRect().right - 0.5 && document.querySelector('#resume').lastElementChild.getBoundingClientRect().right <= document.querySelector('.card.vol').getBoundingClientRect().right);
      const tailles = await p.evaluate(() => [...document.querySelectorAll('.ligne-vol .chip')].every(c => c.getBoundingClientRect().height === 44 && parseFloat(getComputedStyle(c).fontSize) >= 15));
      vrai(`${v} ${av.replace('MILAN ', 'M')} : onglets 44 pt / 15 px, pastilles entières sans chevaucher, rien de coupé, page sans défilement`, chev && tailles && !en.deb.length && en.page, JSON.stringify(en.deb));
      break;
    }
  }
  // chargement extrême (tous les rangs, toutes les soutes à 1 234 kg, palettes 900) : rien ne recouvre un onglet,
  // le détail le plus long est raccourci (« … ») en dernier recours ; chaque onglet reste touchable
  await charger(etape('Pax', 'MILAN 79', {}));
  for (const v of ['Pax', 'Pax +Tank', 'Fret', 'Combi', 'Combi + Tank', 'ECA', 'ABE']) {
    await p.click(`#versions [data-version="${v}"]`);
    await p.evaluate(async v => { const { DEF } = await import('./js/etat.js'); const d = DEF[v]; const e = window.__app.etat(); const ch = e.charges[v] = {}; const bg = (e.bagages ??= {})[v] = {};
      d.rangs.forEach(r => { ch[r.A] = r.sieges - 1; ch[r.E] = 1; ch[r.B] = 100; bg[r.B] = { n: 4, p: 25 }; });
      d.soutes.forEach(x => { ch[x.cle] = 1234; }); (d.palettes || []).forEach(x => { ch[x.cle] = 900; }); d.stewards.forEach(x => { ch[x.cle] = 1; }); ch[d.co.A] = 1; if (d.retardant) ch[d.retardant.cle] = 3000; }, v);
    await p.click(`#versions [data-version="${v === 'Pax' ? 'ABE' : 'Pax'}"]`, { timeout: 3000 }); await p.click(`#versions [data-version="${v}"]`, { timeout: 3000 });
    const r = await p.evaluate(() => { const chips = document.querySelector('.ligne-vol .chips').getBoundingClientRect(), ps = [...document.querySelectorAll('#resume .pst')];
      const libres = [...document.querySelectorAll('.ligne-vol .chip')].every(c => { const q = c.getBoundingClientRect(); return c.contains(document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2)); });
      return { libres, chev: ps[0].getBoundingClientRect().left < chips.right - 0.5, coupe: document.querySelectorAll('#resume span.coupe').length, page: document.documentElement.scrollHeight <= innerHeight }; });
    vrai(`${v} M79 extrême : aucun onglet recouvert, page sans défilement${r.coupe ? ' (détail raccourci « … »)' : ''}`, r.libres && !r.chev && r.page, JSON.stringify(r));
  }
  await charger(etape('Pax', avions.find(a => /73/.test(a)), { ...pire.Pax, O89: 4 }));
  const mr = await entier();
  vrai('Pax MR (M73) pire cas : rien de coupé, page sans défilement', !mr.deb.length && mr.page, JSON.stringify(mr.deb));

  verif('badge de version (v1.2x ou plus récente)', (await p.textContent('#rev-titre')).replace(/v1\.([2-9][0-9])/, (x, n) => (Number(n) >= 20 ? 'v1.2x' : x)), 'v1.2x · Rév. 34');
  verif('aucune erreur JavaScript', erreurs, []);
  console.log(`\n${n - ko}/${n} vérifications réussies${ko ? `, ${ko} ÉCHEC(S).` : '.'}  (${Math.round((Date.now() - debut) / 1000)} s)`);
  await b.close(); s.srv.close();
  process.exit(ko ? 1 : 0);
})();
