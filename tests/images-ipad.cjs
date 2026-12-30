// v1.31 (C148) : preuve que l'affichage iPad et PC ne change pas. Captures des mêmes scènes (7 versions + MR, chargées,
// page vide, menu ☰, fenêtre du rang) en iPad (WebKit 1080 × 810 et 1080 × 786) et PC (Chromium 1366 × 768 et
// 1920 × 1080), dans un dossier PRIVÉ, puis comparaison pixel par pixel de deux dossiers.
// Usage : outils/nodew.sh tests/images-ipad.cjs capturer <dossier>
//         outils/nodew.sh tests/images-ipad.cjs comparer <dossier-avant> <dossier-après> [--sauf-vol]
// v1.34 (C157) : --sauf-vol : seule la ligne du vol peut changer (ordre de ses champs) ; son cadre (#vol-haut) doit garder
// la même place et la même taille, et TOUT le reste (géométrie et pixels hors de ce cadre) doit être identique.
// v1.35 (C158 à C163) : --sauf-nez : seuls les traits du fuselage (premier groupe du dessin, marqués [fuselage]) peuvent
// changer, et les pixels de la zone du nez (de la gauche du dessin à la cloison du cockpit) ; tout le reste (cabine, JS,
// sièges, soutes, textes, cases) doit être identique.
// Aucun appel au vrai NAS (protegerNas). Horloge figée (aucune heure variable dans les captures).
const fs = require('node:fs');
const path = require('node:path');
const { webkit, demarrerServeur, IPAD, protegerNas } = require('./commun.cjs');
const PW = process.env.PW_CHEMIN || path.join(process.env.LOCALAPPDATA || '', 'Temp', 'npf-webkit', 'node_modules', 'playwright');
const { chromium } = require(fs.existsSync(PW) ? PW : 'playwright');
const [mode, d1, d2] = process.argv.slice(2).filter(a => !a.startsWith('--'));
const SAUF_VOL = process.argv.includes('--sauf-vol'), SAUF_NEZ = process.argv.includes('--sauf-nez');
// v1.37 (C169) : --sauf-couleurs : seule la couleur des 5 cases carburant / max du jour peut changer (même place, même
// taille, même texte) ; les pixels sont comparés partout ailleurs.
// v1.51 (C185 à C187) : --sauf-barre : seuls le contenu de la barre du haut (elle garde sa place et sa taille), la bande
// invisible et le bouton « Étape suivante » de la fenêtre des étapes peuvent changer.
const SAUF_BARRE = process.argv.includes('--sauf-barre');
const SAUF_COUL = process.argv.includes('--sauf-couleurs');
const PRIVE = path.join(__dirname, '..', 'donnees-privees');
const dossier = d => { const p = path.resolve(PRIVE, d); if (!p.startsWith(PRIVE)) throw new Error('dossier hors de donnees-privees'); return p; };
const VERSIONS = ['Pax', 'Pax +Tank', 'Fret', 'Combi', 'Combi + Tank', 'ECA', 'ABE'];
const ECRANS = [
  { nom: 'ipad-810', moteur: webkit, ctx: { ...IPAD, viewport: { width: 1080, height: 810 }, deviceScaleFactor: 1 } },
  { nom: 'ipad-786', moteur: webkit, ctx: { ...IPAD, viewport: { width: 1080, height: 786 }, deviceScaleFactor: 1 } },
  { nom: 'pc-1366', moteur: chromium, ctx: { viewport: { width: 1366, height: 768 }, locale: 'fr-FR' } },
  { nom: 'pc-1920', moteur: chromium, ctx: { viewport: { width: 1920, height: 1080 }, locale: 'fr-FR' } },
];

async function capturer(sortie) {
  fs.mkdirSync(sortie, { recursive: true });
  const s = await demarrerServeur();
  let n = 0;
  for (const ec of ECRANS) {
    const b = await ec.moteur.launch();
    const ctx = await b.newContext(ec.ctx);
    await protegerNas(ctx);
    const p = await ctx.newPage();
    await p.clock.setFixedTime(new Date('2026-12-21T10:00:00Z'));
    await p.goto(s.url); await p.waitForFunction(() => window.__app);
    // géométrie exacte de chaque élément visible (au dixième de point) et de son texte : preuve indépendante du lissage
    const geometrie = () => p.evaluate(() => [...document.querySelectorAll('body *')].map(x => {
      const r = x.getBoundingClientRect(); if (!r.width && !r.height) return null;
      const cs = getComputedStyle(x); if (cs.visibility === 'hidden' || cs.display === 'none') return null;
      const t = x.children.length ? '' : (x.textContent || '').trim().slice(0, 40);
      const fus = x.closest('svg.cabine > g:first-child') ? ' [fuselage]' : '';
      return `${x.tagName}${fus}#${x.id}.${(x.className && x.className.baseVal !== undefined ? x.className.baseVal : x.className) || ''} ${[r.left, r.top, r.width, r.height].map(v => Math.round(v * 10) / 10).join(',')} ${cs.color} ${cs.backgroundColor} ${cs.fontSize} ${t}`;
    }).filter(Boolean).concat((() => { // zone du nez (pixels exclus avec --sauf-nez) : de la gauche du dessin à la cloison (x 290)
      const svg = document.querySelector('#cabine svg.cabine'); if (!svg) return [];
      const r = svg.getBoundingClientRect(), b = svg.viewBox.baseVal, e = Math.min(r.width / b.width, r.height / b.height);
      const xc = r.left + (r.width - b.width * e) / 2 + (290 - b.x) * e;
      return [`ZONE-NEZ ${[r.left, r.top, xc - r.left, r.height].map(v => Math.round(v * 10) / 10).join(',')}`];
    })()).join('\n'));
    // le n° de version du badge est remplacé par « v1.xx » (seule différence voulue entre deux versions) ; les messages
    // passagers (toast), affichés ou non selon le moment, sont masqués
    const photo = async nom => { await p.evaluate(() => { const t = document.querySelector('#rev-titre'); t.textContent = t.textContent.replace(/^v\d+\.\d+/, 'v1.xx'); document.querySelector('#toast').hidden = true; }); await p.waitForTimeout(150); await p.mouse.move(0, 0); await p.screenshot({ path: path.join(sortie, `${ec.nom}-${nom}.png`), animations: 'disabled', caret: 'hide' }); fs.writeFileSync(path.join(sortie, `${ec.nom}-${nom}.txt`), await geometrie()); n++; };
    const charger = v => p.evaluate(async v => {
      const { DEF } = await import('./js/etat.js'); const d = DEF[v]; const e = window.__app.etat();
      const ch = e.charges[v] = {}; const bg = (e.bagages ??= {})[v] = {};
      d.rangs.forEach((r, i) => { ch[r.A] = Math.max(0, r.sieges - 1 - (i % 2)); ch[r.E] = i % 3 === 0 ? 1 : 0; if (i % 4 === 3) { ch[r.B] = 100; bg[r.B] = { n: 4, p: 25 }; } });
      d.soutes.forEach((x, i) => { ch[x.cle] = 150 + 40 * i; }); (d.palettes || []).forEach((x, i) => { ch[x.cle] = 400 + 50 * i; });
      d.stewards.forEach(x => { ch[x.cle] = 1; }); ch[d.co.A] = 1; if (d.retardant) ch[d.retardant.cle] = 3000;
      e.carbu = { dl: 4600, etape: 1500 };
    }, v);
    const redessiner = async v => { const autre = v === 'Pax' ? 'ABE' : 'Pax'; await p.click(`#versions [data-version="${autre}"]`); await p.click(`#versions [data-version="${v}"]`); };
    await photo('vide');
    for (const [ind, versions] of [['MILAN 79', VERSIONS], ['MILAN 73', ['Pax', 'ABE']]]) {
      await p.selectOption('#indicatif', ind);
      for (const v of versions) {
        await p.click(`#versions [data-version="${v}"]`);
        await charger(v); await redessiner(v);
        await photo(`${ind.replace(' ', '')}-${v.replace(/[ +]+/g, '_')}`);
      }
    }
    await p.selectOption('#indicatif', 'MILAN 79'); await p.click('#versions [data-version="Pax"]');
    await p.click('[data-k="rang:5"].plus'); await p.locator('#rg').waitFor(); await photo('fenetre-rang');
    await p.click('#rg [data-g="2"]'); await photo('fenetre-rang-clavier');
    await p.click('#rg-a');
    await p.click('#btn-menu'); await p.waitForTimeout(400); await photo('menu');
    await p.click('#m-fermer');
    await p.click('#btn-liste'); await photo('fenetre-etapes'); await p.click('#l-f');
    await b.close();
  }
  s.srv.close();
  console.log(`${n} captures dans ${sortie}`);
}

async function comparer(a, b) {
  const fa = fs.readdirSync(a).filter(f => f.endsWith('.png')).sort(), fb = fs.readdirSync(b).filter(f => f.endsWith('.png')).sort();
  let ko = 0;
  if (JSON.stringify(fa) !== JSON.stringify(fb)) { ko++; console.log('KO  listes de captures différentes'); }
  const br = await chromium.launch(); const p = await br.newPage();
  for (const f of fa.filter(x => fb.includes(x))) {
    const x = fs.readFileSync(path.join(a, f)), y = fs.readFileSync(path.join(b, f));
    // géométrie et textes : doivent être EXACTEMENT les mêmes
    let ga = fs.readFileSync(path.join(a, f.replace('.png', '.txt')), 'utf8'), gb = fs.readFileSync(path.join(b, f.replace('.png', '.txt')), 'utf8');
    let cadre = null; // zone de la ligne du vol, exclue de la comparaison des pixels (--sauf-vol)
    if (SAUF_VOL) {
      const dedans = l => /^(INPUT#(date|trajet|vol|equipage)\.|SPAN#\.sep )/.test(l);
      const va = ga.split('\n').find(l => l.startsWith('SPAN#vol-haut.')), vb = gb.split('\n').find(l => l.startsWith('SPAN#vol-haut.'));
      if (va !== vb) { ko++; console.log(`KO  ${f} : le cadre de la ligne du vol a changé de place ou de taille :\n      ${va}\n      ${vb}`); continue; }
      if (vb) cadre = vb.split(' ')[1].split(',').map(Number);
      ga = ga.split('\n').filter(l => !dedans(l)).join('\n'); gb = gb.split('\n').filter(l => !dedans(l)).join('\n');
    }
    let zones = [];
    if (SAUF_BARRE) {
      const lignes = [ga, gb].map(t => t.split('\n'));
      const boite = l => { const m = l.match(/ (-?[\d.]+),(-?[\d.]+),([\d.]+),([\d.]+) /); return m ? m.slice(1).map(Number) : null; };
      const barre = lignes.map(t => t.find(l => /^HEADER#\.bar /.test(l)));
      if (!barre[0] || barre[0] !== barre[1]) { ko++; console.log(`KO  ${f} : la barre a changé de place ou de taille :\n      ${barre[0]}\n      ${barre[1]}`); continue; }
      const hb = boite(barre[0]), dedans = l => { if (/^(DIV#bande-haut|BUTTON#l-n)\./.test(l)) return true; if (/fenetre|#menu/.test(l)) return false; const r = boite(l); return !!r && l !== barre[0] && r[1] + r[3] <= hb[1] + hb[3]; };
      for (const l of lignes[1]) if (/^BUTTON#l-n\./.test(l)) zones.push(boite(l));
      zones.push(hb);
      ga = lignes[0].filter(l => !dedans(l)).join('\n'); gb = lignes[1].filter(l => !dedans(l)).join('\n');
    }
    if (SAUF_COUL) {
      const boite = /^BUTTON#v-(dl|etape|tow|ldw|zfw)\./;
      zones = gb.split('\n').filter(l => boite.test(l)).map(l => l.match(/ (-?[\d.]+,-?[\d.]+,[\d.]+,[\d.]+) /)[1].split(',').map(Number));
      const sansFond = t => t.split('\n').map(l => (boite.test(l) ? l.replace(/(rgba?\([^)]*\)) rgba?\([^)]*\)/, '$1 FOND') : l)).join('\n');
      ga = sansFond(ga); gb = sansFond(gb);
    }
    if (!SAUF_NEZ && ga !== gb) { ko++; const la = ga.split('\n'), lb = gb.split('\n'); const i = la.findIndex((l, k) => l !== lb[k]); console.log(`KO  ${f} : géométrie différente (${la.length} / ${lb.length} éléments) ; 1re différence :\n      ${la[i]}\n      ${lb[i]}`); continue; }
    if (x.equals(y)) { console.log(`OK  ${f} : identique (octet pour octet, géométrie identique)`); continue; }
    if (SAUF_NEZ) {
      zones = [ga, gb].map(t => t.split('\n').find(l => l.startsWith('ZONE-NEZ '))).filter(Boolean).map(l => l.split(' ')[1].split(',').map(Number));
      const garde = t => t.split('\n').filter(l => !l.includes(' [fuselage]') && !l.startsWith('ZONE-NEZ ')).map(l => l.replace(/^(\w+)#/, '$1#')).join('\n');
      const ha = garde(ga), hb = garde(gb);
      if (ha !== hb) { ko++; const la = ha.split('\n'), lb = hb.split('\n'); const i = la.findIndex((l, k) => l !== lb[k]); console.log(`KO  ${f} : hors du nez, géométrie différente ; 1re différence :\n      ${la[i]}\n      ${lb[i]}`); continue; }
    }
    const diff = await p.evaluate(async ([u, v, cadre, zones]) => {
      const img = async s => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height); };
      const A = await img(u), B = await img(v);
      if (A.width !== B.width || A.height !== B.height) return `tailles ${A.width}×${A.height} / ${B.width}×${B.height}`;
      let n = 0, mx = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
      const dansZone = (x, y) => zones.some(z => x >= Math.floor(z[0]) - 2 && x <= Math.ceil(z[0] + z[2]) + 2 && y >= Math.floor(z[1]) - 2 && y <= Math.ceil(z[1] + z[3]) + 2);
      const hors = (x, y) => !dansZone(x, y) && (!cadre || x < Math.floor(cadre[0]) || x > Math.ceil(cadre[0] + cadre[2]) || y < Math.floor(cadre[1]) || y > Math.ceil(cadre[1] + cadre[3]));
      for (let k = 0; k < A.data.length; k++) if (A.data[k] !== B.data[k] && hors((k >> 2) % A.width, ((k >> 2) / A.width) | 0)) { n++; mx = Math.max(mx, Math.abs(A.data[k] - B.data[k])); const q = k >> 2, x = q % A.width, y = (q / A.width) | 0; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
      return n ? { n, mx, zone: `zone x ${x0}-${x1}, y ${y0}-${y1}` } : 0;
    }, [x.toString('base64'), y.toString('base64'), cadre, zones]);
    // bruit de lissage du navigateur (mesuré entre deux séries « avant » identiques : ≤ 84 valeurs, écart ≤ 32) toléré
    if (diff === 0) console.log(`OK  ${f} : identique (pixels, géométrie identique${cadre ? ', hors ligne du vol' : ''})`);
    else if (diff.n <= 200 && diff.mx <= 40) console.log(`OK  ${f} : géométrie identique ; bruit de lissage ${diff.n} valeurs, écart max ${diff.mx}`);
    else { ko++; console.log(`KO  ${f} : ${diff.n} valeurs, écart max ${diff.mx} (${diff.zone})`); }
  }
  await br.close();
  console.log(`\n${fa.length - ko}/${fa.length} vérifications réussies${ko ? `, ${ko} ÉCHEC(S)` : ''}.`);
  process.exitCode = ko ? 1 : 0;
}

(mode === 'capturer' ? capturer(dossier(d1)) : comparer(dossier(d1), dossier(d2))).catch(e => { console.error(e); process.exit(1); });
