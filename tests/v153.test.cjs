// v1.53 (C191) : mise à jour des masses coupée : partie absente du menu ☰ (seul et dans la Fiche), aucune demande de rév.
// au NAS, données intégrées seulement, même sur un appareil qui avait gardé une autre rév. Témoin : le même essai avec le
// réglage unique remis à true doit tout retrouver. Faux NAS seulement. Lancer : outils/nodew.sh tests/v153.test.cjs [--captures]
const fs = require('node:fs'), path = require('node:path');
const { webkit, IPAD, RACINE, demarrerServeur, nouvelIpad } = require('./commun.cjs');
const { fauxNas } = require('./faux-nas.cjs');
const CAPT = process.argv.includes('--captures') ? path.join(RACINE, 'donnees-privees', 'captures-c191') : null; if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
const VERSION = fs.readFileSync(path.join(RACINE, 'js/version.js'), 'utf8').match(/VERSION = '([^']+)'/)[1];
let n = 0, ko = 0; const erreurs = [];
const verif = (nom, o, a) => { n++; const ok = JSON.stringify(o) === JSON.stringify(a); if (!ok) ko++; console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(o)}${ok ? '' : `  (attendu ${JSON.stringify(a)})`}`); };
const CLES = ['centrage-dash8.revision', 'centrage-dash8.revision-annonce'];
(async () => {
  const b = await webkit.launch();
  // une rév. 35 correcte, comme la 1.52 l'aurait gardée (une masse changée), écrite par le code de l'appli
  const s0 = await demarrerServeur(), p0 = await (await nouvelIpad(b, s0, 'prep')).newPage();
  await p0.goto(s0.url); await p0.waitForFunction(() => window.__app);
  const rev35 = await p0.evaluate(async () => { const R = await import(new URL('js/revision.js', location.href).href), v = structuredClone(R.valeursActives()); v['Valeurs Pax'].Q3[5] = 17800; return R.ecrire({ rev: 35, date: '', valeurs: v }); });

  const essai = async ({ nom, width, height, tel, integre, actif }) => {
    const s = await demarrerServeur(); s.etat.nas = fauxNas({ version: 3 }); s.etat.majMasses = !!actif;
    const c = await nouvelIpad(b, s, nom, { ...IPAD, viewport: { width, height }, isMobile: !!tel }), p = await c.newPage();
    p.setDefaultTimeout(15000); p.on('pageerror', e => erreurs.push(`${nom} : ${e.message}`));
    await p.addInitScript(([k, t]) => { if (!sessionStorage.getItem('pose')) { sessionStorage.setItem('pose', '1'); localStorage.setItem(k[0], t); localStorage.setItem(k[1], JSON.stringify({ rev: 35, sens: 'maj' })); } }, [CLES, rev35]);
    await p.clock.install();
    await p.goto(s.url + (integre ? '?integre=fiche' : '')); await p.waitForFunction(() => window.__app);
    await p.waitForTimeout(400); await p.clock.runFor(95000); // plus de 3 fois 30 s
    await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForTimeout(400);
    const lu = await p.evaluate(async k => [document.querySelector('#rev-titre').textContent, (await import(new URL('js/donnees.js', location.href).href)).VALEURS['Valeurs Pax'].Q3['MILAN 78'], k.filter(x => localStorage.getItem(x)).length, document.querySelector('#fenetre').hidden], CLES);
    const demandes = (s.etat.journalRev || []).length;
    if (actif) {
      verif(`${nom} : réglage à true : rév. 35 gardée, message, demandes au NAS`, [lu, demandes >= 3], [[`v${VERSION} · Rév. 35`, 17800, 2, false], true]);
      await p.click('#mv-ok'); await p.click('#btn-menu'); verif(`${nom} : réglage à true : la partie est là`, await p.isVisible('#mm-tete'), true);
    } else {
      verif(`${nom} : appareil resté en rév. 35 : revient à la rév. 34 intégrée, rév. gardée effacée, sans message`, lu, [`v${VERSION} · Rév. 34`, 17781, 0, true]);
      await p.click('#btn-menu'); await p.waitForTimeout(400); if (CAPT) await p.screenshot({ path: path.join(CAPT, nom.replace(/ /g, '-') + '.png') });
      const menu = () => p.evaluate(() => { const m = document.querySelector('#menu'), r = document.querySelector('#m-fermer').getBoundingClientRect(); return [/jour des masses/i.test(m.innerText), document.querySelector('#sec-masses').getBoundingClientRect().height, m.scrollHeight <= m.clientHeight && r.bottom <= innerHeight]; });
      const ferme = await menu(); verif(`${nom} : partie absente du menu`, ferme.slice(0, 2), [false, 0]);
      if (height === 786) {
        verif(`${nom} : menu entier sans défiler`, ferme[2], true);
        if (await p.isVisible('#m-mdp-tete')) { await p.click('#m-mdp-tete'); await p.waitForTimeout(200); verif(`${nom} : « Mot de passe » ouvert : menu entier sans défiler`, (await menu())[2], true); }
      }
      await p.click('#m-fermer'); await p.reload(); await p.waitForFunction(() => window.__app); await p.waitForTimeout(300);
      verif(`${nom} : 0 demande de rév. au NAS (ouverture, 95 s, retour au premier plan, rechargement) ; rév. 34`, [(s.etat.journalRev || []).length, await p.textContent('#rev-titre')], [0, `v${VERSION} · Rév. 34`]);
    }
    await c.close(); s.srv.close();
  };
  await Promise.all([
    { nom: 'iPad seul', width: 1080, height: 786 }, { nom: 'iPad intégré', width: 1080, height: 786, integre: true },
    { nom: 'PC seul', width: 1366, height: 768 }, { nom: 'téléphone', width: 390, height: 760, tel: true },
    { nom: 'témoin', width: 1080, height: 786, actif: true },
  ].map(essai));
  verif('aucune erreur de page', erreurs, []);
  await b.close(); s0.srv.close();
  console.log(`\n${n - ko}/${n} vérifications réussies.`); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
