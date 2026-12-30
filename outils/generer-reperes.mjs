// Écrit js/reperes-tableur.js : titres, noms d'avions et formules attendus dans les feuilles « Valeurs … ».
// Les valeurs des avions et les recherches ligne par ligne (relues à chaque import) n'y sont pas.
// Usage : node outils/generer-reperes.mjs <fichier .ods de référence>
import fs from 'node:fs';
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const SORTIE = new URL('../js/reperes-tableur.js', import.meta.url);
if (!fs.existsSync(SORTIE)) fs.writeFileSync(SORTIE, 'export const REPERES = {};\n');
const { lireCases, CHAINE, RENVOI } = await import('../js/lire-tableur.js');
const { VALEURS } = await import('../js/donnees.js');
const feuilles = await lireCases(await fs.openAsBlob(process.argv[2]));
const REPERES = {};
for (const f of Object.keys(VALEURS)) {
  const r = REPERES[f] = { textes: {}, formules: {} }, valeurs = new Set(Object.keys(VALEURS[f]));
  for (const x of feuilles[f].values()) { const m = x.f && CHAINE.exec(x.f), n = x.f && RENVOI.exec(x.f); if (m) { valeurs.add(m[3]); } if (n) valeurs.add(n[1]); }
  for (const [a, x] of feuilles[f]) {
    if (valeurs.has(a) || (x.f && (CHAINE.test(x.f) || RENVOI.test(x.f)))) continue;
    if (x.f) r.formules[a] = x.f; else if (typeof x.v === 'string' && x.v.trim()) r.textes[a] = x.v.trim();
  }
}
fs.writeFileSync(SORTIE, `// Fichier généré par outils/generer-reperes.mjs : repères des feuilles « Valeurs … » du tableur (aucune valeur d'avion).\nexport const REPERES = ${JSON.stringify(REPERES)};\n`);
console.log(Object.entries(REPERES).map(([f, r]) => `${f} : ${Object.keys(r.textes).length} textes, ${Object.keys(r.formules).length} formules`).join('\n'));
