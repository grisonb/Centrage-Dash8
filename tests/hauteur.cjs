// Mesure de la hauteur de l'écran principal sur iPad 9 (1080 × 810, barre d'état iOS de 24 points ôtée) :
// avion vide puis avion très chargé. Usage : outils/nodew.sh tests/hauteur.cjs
// v1.7 : bas du bouton « Feuille de centrage » 738,8 (vide) et 772,8 (très chargé) sur 786.
// v1.8 : plus de bouton en bas (il est dans le menu ☰) : bas des 3 cases du bas, hauteur de page, contenu des cases.
// v1.11 (C59) : les cases du bas sont à la hauteur de leur contenu, la place libre va au cadre de l'avion. Contrôle dans
// les 7 versions (MILAN 79) et la disposition MR (MILAN 73), à vide et très chargé : pas de défilement, aucun élément
// sous le bord bas, aucun texte du dessin sur un autre. v1.14 (C72) : sièges plus hauts, avion jamais réduit.
const path = require('path');
const { webkit, demarrerServeur, IPAD, protegerNas } = require('./commun.cjs');
let ok = 0, ko = 0;
const vrai = (nom, c, detail = '') => { if (c) ok++; else { ko++; console.log(`KO  ${nom} ${detail}`); } };
(async () => {
  const s = await demarrerServeur(); const b = await webkit.launch();
  const p = await b.newPage({ ...IPAD, viewport: { width: 1080, height: 786 } });
  await protegerNas(p);
  await p.goto(s.url); await p.waitForFunction(() => window.__app);
  const mesures = () => p.evaluate(() => {
    const r = s => document.querySelector(s).getBoundingClientRect();
    // place libre restante dans chaque case du bas (contenu réel / hauteur de la case)
    const libre = [...document.querySelectorAll('#principal .k')].map(k => Math.round(k.getBoundingClientRect().bottom - Math.max(...[...k.children].map(c => c.getBoundingClientRect().bottom))));
    const vol = r('.card.vol'), cases = r('#principal');
    const s1 = document.querySelector('[data-k="siege:5:1"] rect:not([fill="transparent"])'), s2 = document.querySelector('[data-k="siege:5:2"] rect:not([fill="transparent"])');
    const sg = s1 ? s1.getBoundingClientRect() : null;
    return { bas: cases.bottom, vue: innerHeight, doc: document.documentElement.scrollHeight, avion: r('#cabine svg').height, larg: r('#cabine svg').width, libre,
      cadre: vol.height, hCases: cases.height - 17, siege: sg ? [sg.width, sg.height] : null, allee: sg ? s2.getBoundingClientRect().top - sg.bottom : null };
  });
  const montrer = (nom, m) => console.log(`${nom} : bas des cases ${Math.round(m.bas * 10) / 10} / ${m.vue} · page ${m.doc} ${m.doc <= m.vue ? '(sans défilement)' : '(DÉFILEMENT)'}`
    + ` · cadre avion ${m.cadre.toFixed(1)} · avion ${m.larg.toFixed(0)} × ${m.avion.toFixed(1)} · cases du bas ${m.hCases.toFixed(1)} · place libre dans les cases ${m.libre.join(' / ')}`
    + (m.siege ? ` · siège ${m.siege.map(v => v.toFixed(1)).join(' × ')} · allée ${m.allee.toFixed(1)}` : ''));
  // contrôles : pas de défilement, rien sous le bord bas, textes du dessin sans chevauchement
  const controler = async nom => {
    const c = await p.evaluate(() => {
      const vue = innerHeight, bas = [];
      for (const el of document.querySelectorAll('.bar *, .card.vol *, #principal *')) {
        const r = el.getBoundingClientRect();
        if (r.width && r.height && r.bottom > vue + 0.5) bas.push(`${el.tagName}${el.id ? '#' + el.id : ''} ${r.bottom.toFixed(1)}`);
      }
      // boîte des lettres : la boîte du navigateur couvre toute la hauteur de ligne (≈ 0,95 taille au-dessus de la ligne de
      // base, 0,25 en dessous) ; les capitales et chiffres font ≈ 0,72 taille : on retire 0,23 en haut et 0,25 en bas
      const svg = document.querySelector('#cabine svg'), k = svg.getBoundingClientRect().width / 2102;
      const t = [...svg.querySelectorAll('text')].filter(x => x.textContent.trim()).map(x => {
        const r = x.getBoundingClientRect(), f = parseFloat(x.getAttribute('font-size')) * k;
        return { t: x.textContent, r: { left: r.left, right: r.right, top: r.top + 0.23 * f, bottom: r.bottom - 0.25 * f } };
      });
      const sur = [];
      for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) {
        const a = t[i].r, b = t[j].r, w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (w > 0.5 && h > 0.5) sur.push(`« ${t[i].t} » / « ${t[j].t} »`);
      }
      return { doc: document.documentElement.scrollHeight, vue, bas: bas.slice(0, 5), sur: sur.slice(0, 5) };
    });
    vrai(`${nom} : pas de défilement`, c.doc <= c.vue, `${c.doc} / ${c.vue}`);
    vrai(`${nom} : aucun élément sous le bord bas`, !c.bas.length, c.bas.join(', '));
    vrai(`${nom} : aucun texte du dessin sur un autre`, !c.sur.length, c.sur.join(', '));
  };
  const charger = v => p.evaluate(async v => {
    const { DEF } = await import('./js/etat.js'); const d = DEF[v]; const e = window.__app.etat();
    const ch = e.charges[v] = {}; const bg = (e.bagages ??= {})[v] = {};
    d.rangs.forEach(r => { ch[r.A] = r.sieges - 1; ch[r.E] = 1; ch[r.B] = 100; bg[r.B] = { n: 4, p: 25 }; });
    d.soutes.forEach(x => { ch[x.cle] = 1234; }); (d.palettes || []).forEach(x => { ch[x.cle] = 900; });
    d.stewards.forEach(x => { ch[x.cle] = 1; }); ch[d.co.A] = 1; if (d.retardant) ch[d.retardant.cle] = 3000;
    e.carbu = { dl: 5600, etape: 4100 };
  }, v);
  const redessiner = async v => { const autre = v === 'Pax' ? 'ABE' : 'Pax'; await p.click(`#versions [data-version="${autre}"]`); await p.click(`#versions [data-version="${v}"]`); };

  // mesures de référence (MILAN 78, Pax) comme les versions précédentes
  montrer('avion vide', await mesures());
  await p.evaluate(() => {
    const e = window.__app.etat(); const ch = e.charges.Pax = {}; const bg = (e.bagages ??= {}).Pax = {};
    for (let r = 82; r <= 96; r++) { ch['O' + r] = 3; ch['P' + r] = 1; ch['Q' + r] = 100; bg['Q' + r] = { n: 4, p: 25 }; }
    ch.Q97 = 1234; ch.R77 = 1; ch.P78 = 1; ch.P79 = 1; ch.O101 = 1708; ch.O102 = 234; ch.O99 = 227; ch.O98 = 42;
    e.carbu = { dl: 5600, etape: 4100 };
  });
  await p.click('#versions [data-version="Pax +Tank"]'); await p.click('#versions [data-version="Pax"]');
  montrer('avion très chargé', await mesures());
  await p.screenshot({ path: path.join(__dirname, 'sorties', 'hauteur-charge.png') });

  // v1.11 : toutes les versions, à vide et très chargé (masses au-delà des max : cases rouges et alertes affichées)
  for (const [ind, versions] of [['MILAN 79', ['Pax', 'Pax +Tank', 'Fret', 'Combi', 'Combi + Tank', 'ECA', 'ABE']], ['MILAN 73', ['Pax', 'ABE']]]) {
    await p.selectOption('#indicatif', ind);
    for (const v of versions) {
      await p.click(`#versions [data-version="${v}"]`);
      await p.click('#btn-corbeille'); await p.click('#cb-tout'); if (await p.locator('#cf-oui').count()) await p.click('#cf-oui') /* v1.28 (C141) : confirmation */; if (await p.locator('#sv-non').count()) await p.click('#sv-non'); /* v1.27 (C138) : page blanche */
      await controler(`${ind} ${v} vide`);
      const mv = await mesures();
      if (mv.siege) {
        const ec = await p.evaluate(() => { const r = j => document.querySelector(`[data-k="siege:5:${j}"] rect:not([fill="transparent"])`).getBoundingClientRect(); return r(1).top - r(0).bottom; });
        vrai(`${ind} ${v} vide : siège ≈ 34 × 29 points (C89, +10 %), allée ≈ 42, 9 points entre les sièges d'une paire (rien de resserré)`, Math.abs(mv.siege[0] - 34) < 1 && mv.siege[1] >= 28.5 && mv.siege[1] <= 29.5 && Math.abs(mv.allee - 41.7) < 1 && ec >= 8.5 && ec <= 9.8, JSON.stringify([mv.siege, mv.allee, ec]));
      }
      vrai(`${ind} ${v} vide : avion jamais réduit`, await p.$eval('#cabine svg', x => !x.style.maxHeight));
      await charger(v); await redessiner(v);
      await controler(`${ind} ${v} très chargé`);
      const m = await mesures();
      const red = await p.$eval('#cabine svg', x => x.style.maxHeight || 'non');
      const libreAvion = await p.evaluate(() => { const v = document.querySelector('.card.vol'), r = v.getBoundingClientRect(); return Math.round(r.height - 2 - [...v.children].reduce((t, x) => t + x.getBoundingClientRect().height, 0)); });
      console.log(`    place libre dans le cadre de l'avion : ${libreAvion} (v1.25 : plus de bandeau des cases rouges)`);
      console.log(`  ${ind} ${v.padEnd(13)} très chargé : page ${m.doc} / ${m.vue} · bas des cases ${m.bas.toFixed(1)} · cadre avion ${m.cadre.toFixed(1)} · avion ${m.avion.toFixed(1)} (réduit : ${red})${m.siege ? ` · siège ${m.siege.map(x => x.toFixed(1)).join(' × ')} · allée ${m.allee.toFixed(1)}` : ''}`);
      // v1.14 (C72) : sièges plus hauts, jamais réduits, même dans le pire cas (alertes, hors enveloppe)
      // v1.15 (C89) : ≈ 34 × 29 points ; l'allée ne descend pas sous son minimum de la 1.14 (30 points)
      vrai(`${ind} ${v} très chargé : avion jamais réduit`, red === 'non', red);
      // pire cas (alertes rouges affichées) : l'allée se resserre (jusqu'à ≈ 28 points), jamais les sièges
      if (m.siege) vrai(`${ind} ${v} très chargé : siège ≈ 34 × 29 points, allée resserrée ≥ 30`, Math.abs(m.siege[0] - 34) < 1 && m.siege[1] >= 28.5 && m.siege[1] <= 29.5 && m.allee >= 29.95, JSON.stringify([m.siege, m.allee]));
    }
  }
  console.log(`${ok}/${ok + ko} vérifications réussies${ko ? `, ${ko} ÉCHEC(S)` : ''}.`);
  await b.close(); s.srv.close();
  process.exitCode = ko ? 1 : 0;
})();
