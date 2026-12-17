// Test comparatif des cases à formule des 4 pages (recopies, IF, MIN…) contre LibreOffice.
// Toutes les cases à formule du modèle d'impression sont recalculées par js/feuille.js et comparées
// aux valeurs lues dans le tableur recalculé (donnees-privees/attendus.json).
import fs from 'node:fs';
import path from 'node:path';
import { CALCULS } from '../js/moteur.js';
import { FEUILLES } from '../js/modele-impression.js';
import { lecteurFeuille } from '../js/feuille.js';

const RACINE = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const fichier = path.join(RACINE, 'donnees-privees', 'attendus.json');
if (!fs.existsSync(fichier)) { console.log('Pas de valeurs attendues (fichier privé absent).'); process.exit(0); }
const { cas, resultats } = JSON.parse(fs.readFileSync(fichier, 'utf8'));

// Cases d'en-tête recopiées des saisies que les cas de test ne remplissent pas (trajet, équipage, date…) :
// le tableur garde ses anciennes valeurs, on ne les compare pas.
const ENTETE = /^=\[\.(B|M|AB|AC|AH)4\]$/;

const bilan = {};
let ecarts = 0;
for (const k of cas) {
  const att = resultats[k.id].feuille;
  const c = CALCULS[k.version]({ ...k.entrees });
  const lire = lecteurFeuille(k.version, k.entrees, c, k.entrees.U4);
  const b = (bilan[k.version] ??= { cas: 0, cases: 0, ecarts: 0 });
  b.cas++;
  for (const kc of FEUILLES[k.version].cases) {
    if (!kc.f || !(kc.a in att)) continue;
    const y = att[kc.a];
    let x = lire(kc.a);
    if (ENTETE.test(kc.f)) continue;
    b.cases++;
    const ok = typeof y === 'number'
      ? typeof x === 'number' && Math.abs(x - y) <= 1e-9 * Math.max(1, Math.abs(y))
      : String(y) === String(x ?? '') || (y === '' && x === 0);
    if (!ok) {
      b.ecarts++; ecarts++;
      if (ecarts <= 40) console.log(`ÉCART ${k.id} ${kc.a} ${kc.f} : appli ${JSON.stringify(x)} / tableur ${JSON.stringify(y)}`);
    }
  }
}
console.log('\nVersion        | cas | cases à formule comparées | écarts');
for (const [v, b] of Object.entries(bilan)) console.log(`${v.padEnd(14)} | ${String(b.cas).padStart(3)} | ${String(b.cases).padStart(25)} | ${b.ecarts}`);
if (ecarts) { console.log(`\nÉCHEC : ${ecarts} écart(s).`); process.exit(1); }
console.log('\nOK : aucune différence.');
