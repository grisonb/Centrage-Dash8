// v1.16 (C91) : le dessin de l'avion doit réagir aux VRAIS clics de souris sur PC (Chromium, sans écran tactile, avec les
// VRAIES barres de défilement de Chrome Windows) et aux vrais touchers sur iPad (WebKit tactile) : siège, n° de rang (+),
// soute, palette (Fret), JS, PSC ; puis une fenêtre et le glissement entre étapes. Clics par page.mouse à la position à
// l'écran, avec 0,1 s entre l'appui et le relâchement comme une main (jamais element.click ni dispatchEvent).
// Cause du bug (1.14 et 1.15) : boucle de redessin de l'avion quand la barre de défilement apparaît / disparaît (voir
// ajusterAvion dans app.js) ; d'où aussi « l'avion ne se redessine pas tout seul au repos ».
// Faux NAS seulement (jamais le vrai). Exemples INVENTÉS.
// Lancer : outils/nodew.sh tests/souris.test.cjs
const fs = require('node:fs');
const path = require('node:path');
const { webkit, demarrerServeur, nouvelIpad } = require('./commun.cjs');
const PW = process.env.PW_CHEMIN || path.join(process.env.LOCALAPPDATA || '', 'Temp', 'npf-webkit', 'node_modules', 'playwright');
const { chromium } = require(fs.existsSync(PW) ? PW : 'playwright');
let ko = 0, n = 0;
const verif = (nom, obtenu, attendu) => {
  n++; const ok = JSON.stringify(obtenu) === JSON.stringify(attendu); if (!ok) ko++;
  console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(obtenu)}${ok ? '' : '  (attendu ' + JSON.stringify(attendu) + ')'}`);
};
const MID = 'm-souris';
function etape(id, vol, version, indicatif, charges = {}) {
  return {
    id, cree: 1000 + vol, modifie: 2000 + vol, version, indicatif, trajet: 'LFAA-LFBB', vol: String(vol), date: '19/12/26', equipage: '',
    carbu: { dl: 3000, etape: 1500 }, maxJour: {}, charges: { [version]: charges }, bagages: { [version]: {} }, sieges: { [version]: {} },
    cdm: [], conditions: [], si: [], notes: [], prepare: '', approuve: '', clignote: false, fdm: '', mission: MID, ordreSieges: 2,
  };
}

(async () => {
  const debut = Date.now();
  const s = await demarrerServeur();
  const pc = (l, h, nom) => ({ nom: `PC souris ${nom || `${l} × ${h}`}`, moteur: chromium, barres: true, ctx: { viewport: { width: l, height: h }, hasTouch: false, isMobile: false } });
  const configs = [
    pc(1080, 786, '1080 × 810'), pc(1920, 1080), pc(1920, 960, '1920 × 960 (Chrome plein écran sur 1920 × 1080)'), pc(1600, 900),
    { nom: 'iPad doigt 1080 × 810', moteur: webkit, ctx: {}, doigt: true },
  ];
  for (const cf of configs) {
    console.log(`— ${cf.nom}`);
    // vraies barres de défilement (Playwright les cache par défaut ; Chrome Windows les affiche)
    const b = await cf.moteur.launch(cf.barres ? { ignoreDefaultArgs: ['--hide-scrollbars'] } : {});
    const erreurs = [];
    const ctx = cf.moteur === webkit ? await nouvelIpad(b, s, 'ipad-souris') : await b.newContext({ ...cf.ctx, serviceWorkers: 'block' });
    const p = await ctx.newPage();
    p.on('pageerror', e => erreurs.push(e.message));
    p.on('dialog', d => d.accept());
    await p.goto(s.url); await p.waitForFunction(() => window.__app);
    // vrai clic souris (ou vrai toucher) au centre de l'élément, à l'écran
    const toucher = async sel => {
      const bb = await p.locator(sel).first().boundingBox();
      if (!bb) return false;
      const x = bb.x + bb.width / 2, y = bb.y + bb.height / 2;
      if (cf.doigt) await p.touchscreen.tap(x, y); else await p.mouse.click(x, y, { delay: 100 });
      await p.waitForTimeout(250);
      return true;
    };
    const charger = async (t, c) => {
      await p.evaluate(([t, c, mid]) => { localStorage.clear(); localStorage.setItem('centrage-dash8.missions', JSON.stringify([{ id: mid, nom: '', fdm: '', cree: 1 }])); localStorage.setItem('centrage-dash8.centrages', JSON.stringify(t)); localStorage.setItem('centrage-dash8.courant', c); }, [t, c, MID]);
      await p.reload(); await p.waitForFunction(() => window.__app);
    };
    const avionPour = v => p.evaluate(v => { const sel = document.querySelector('#indicatif'); for (const o of sel.options) { sel.value = o.value; sel.dispatchEvent(new Event('change')); if (!document.querySelector(`[data-version="${v}"]`).classList.contains('off')) return o.value; } return null; }, v);
    const empreinte = () => p.evaluate(() => JSON.stringify([window.__app.etat().charges, window.__app.etat().sieges]));
    const ouverte = () => p.evaluate(() => !document.querySelector('#fenetre').hidden);
    const fermer = async () => { if (await ouverte()) { const a = await p.$('#fenetre .annuler, #fenetre [id$="-a"]'); if (a) await a.click(); else await p.keyboard.press('Escape'); await p.waitForTimeout(200); } };
    const aPax = await avionPour('Pax'), aFret = await avionPour('Fret');
    await charger([etape('e-1', 1, 'Pax', aPax), etape('e-2', 2, 'Pax', aPax)], 'e-1');
    await p.waitForTimeout(500);
    const redessins = await p.evaluate(() => new Promise(ok => { let k = 0; const mo = new MutationObserver(m => { k += m.length; }); mo.observe(document.querySelector('#cabine'), { childList: true }); setTimeout(() => { mo.disconnect(); ok(k); }, 1500); }));
    verif(`${cf.nom} : au repos, l'avion n'est jamais redessiné (1,5 s)`, redessins, 0);
    verif(`${cf.nom} : page principale sans défilement`, await p.evaluate(() => document.documentElement.scrollHeight <= document.documentElement.clientHeight), true);
    // ce qui doit réagir : change le chargement OU ouvre une fenêtre
    const cibles = [['siège', '[data-k="siege:3:0"]'], ['n° de rang (+)', '[data-k="rang:5"].plus'], ['soute CPT 3', '[data-k="soute:cpt3"]'], ['JS', '[data-k="co"]'],
      ['PSC', '[data-k^="steward:"]']];
    const res = [];
    for (const [nom, sel] of cibles) {
      const avant = await empreinte();
      const trouve = await toucher(sel);
      res.push([nom, trouve && (await ouverte() || (await empreinte()) !== avant)]);
      await fermer();
    }
    await charger([etape('e-3', 3, 'Fret', aFret)], 'e-3');
    { const trouve = await toucher('[data-k^="palette:"]'); res.push(['palette (Fret)', trouve && await ouverte()]); await fermer(); }
    verif(`${cf.nom} : chaque partie de l'avion réagit`, res.filter(x => !x[1]).map(x => x[0]), []);
    // une fenêtre s'utilise à la souris / au doigt : clavier, OK
    await charger([etape('e-1', 1, 'Pax', aPax), etape('e-2', 2, 'Pax', aPax)], 'e-1');
    await toucher('[data-k="soute:cpt3"]');
    await toucher('#fenetre .kp [data-t="4"]'); await toucher('#fenetre .kp [data-t="0"]'); await toucher('#pv-ok');
    verif(`${cf.nom} : fenêtre de la soute (clavier, OK)`, [await ouverte(), (await p.evaluate(() => window.__app.etat().charges.Pax)).O101], [false, 40]);
    // glissement entre étapes (vers la gauche = suivante)
    const bb = await p.locator('#cabine').boundingBox();
    const y = bb.y + bb.height - 20, x0 = bb.x + bb.width * 0.7, x1 = bb.x + bb.width * 0.2;
    if (cf.doigt) {
      // WebKit : glissé tactile simulé par des événements pointer de type touch
      await p.evaluate(([x0, x1, y]) => new Promise(ok => {
        const el = document.elementFromPoint(x0, y), base = { pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true };
        el.dispatchEvent(new PointerEvent('pointerdown', { ...base, clientX: x0, clientY: y }));
        let k = 0; const t = setInterval(() => { k++; const x = x0 + (x1 - x0) * k / 8; document.dispatchEvent(new PointerEvent('pointermove', { ...base, clientX: x, clientY: y }));
          if (k === 8) { clearInterval(t); document.dispatchEvent(new PointerEvent('pointerup', { ...base, clientX: x1, clientY: y })); ok(); } }, 16);
      }), [x0, x1, y]);
    } else {
      await p.mouse.move(x0, y); await p.mouse.down(); await p.mouse.move(x1, y, { steps: 8 }); await p.mouse.up();
      // et un clic juste après un glissé reste possible (siège de l'étape 2)
    }
    await p.waitForTimeout(600);
    verif(`${cf.nom} : glisser vers la gauche = étape suivante`, await p.evaluate(() => window.__app.etat().id), 'e-2');
    verif(`${cf.nom} : aucune erreur JavaScript`, erreurs, []);
    await b.close();
  }
  s.srv.close();
  console.log(`\n${n - ko}/${n} vérifications réussies${ko ? `, ${ko} ÉCHEC(S).` : '.'}  (${Math.round((Date.now() - debut) / 1000)} s)`);
  process.exit(ko ? 1 : 0);
})();
