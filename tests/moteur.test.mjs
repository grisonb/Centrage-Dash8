// Tests comparatifs : moteur de l'appli contre le tableur recalculé par LibreOffice.
// Valeurs attendues : donnees-privees/attendus.json (outils/attendus-libreoffice.mjs).
// Critères : masses identiques au kg (après arrondi d'affichage), % MAC à 0,000001 près.
// Contrôle strict en plus : toutes les cases communes (moments, bras…) à 1e-9 près en relatif.
import fs from 'node:fs';
import path from 'node:path';
import { CALCULS } from '../js/moteur.js';

const RACINE = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
// ATTENDUS=fichier : autre jeu de cas (ex. donnees-privees/attendus-bagages.json)
const fichier = process.env.ATTENDUS ? path.resolve(process.env.ATTENDUS) : path.join(RACINE, 'donnees-privees', 'attendus.json');
if (!fs.existsSync(fichier)) {
  console.log('Pas de valeurs attendues : lancer d\'abord « node outils/attendus-libreoffice.mjs » (fichier privé).');
  process.exit(0);
}
const { cas, resultats } = JSON.parse(fs.readFileSync(fichier, 'utf8'));

// Cases « % MAC » et cases « masse » (kg) par version : les critères du pilote.
const MAC = { 'Pax': ['AK45', 'AK46', 'AG113', 'AG116'], 'Pax +Tank': ['AK45', 'AK46', 'AG113', 'AG116'], 'Fret': ['AK45', 'AK46', 'AG111', 'AG114'],
  'Combi': ['AK45', 'AK46', 'AG114', 'AG117'], 'Combi + Tank': ['AK45', 'AK46', 'AG114', 'AG117'], 'ECA': ['AK45', 'AK46', 'AG104', 'AG107'], 'ABE': ['AK45', 'AK46', 'AG98', 'AG101'] };
const MASSES = ['H6', 'H8', 'H9', 'H11', 'H15', 'W11', 'AC11', 'AI11', 'W15', 'AC15', 'AI15', 'T29', 'T31', 'T33', 'H31', 'H33', 'H35', 'H39', 'H43', 'I31', 'I29', 'AC45'];
// Point « sans carburant » du graphique, dans la feuille Valeurs
const ZFW = { 'Pax': ['X23', 'T25'], 'Pax +Tank': ['X24', 'T26'], 'Fret': ['X24', 'T26'], 'Combi': ['AC52', 'Y54'],
  'Combi + Tank': ['X66', 'T68'], 'ECA': ['X66', 'T68'], 'ABE': ['X24', 'T26'] };

const bilan = {};
let echecs = 0;
const strict = [];
const nonCouvertes = {};
for (const k of cas) {
  const att = resultats[k.id];
  const b = (bilan[k.version] ??= { cas: 0, ecartsMasse: 0, ecartsMac: 0, ecartMaxMac: 0, cases: 0 });
  b.cas++;
  const c = CALCULS[k.version]({ ...k.entrees });
  const f = att.feuille;
  for (const a of MASSES) {
    if (typeof f[a] !== 'number') continue;
    if (Math.round(c[a]) !== Math.round(f[a])) { b.ecartsMasse++; echecs++; console.log(`ÉCART MASSE ${k.id} ${a} : appli ${c[a]} / tableur ${f[a]}`); }
  }
  const macs = [...MAC[k.version].map(a => [a, c[a], f[a]]), ['zfw% ' + ZFW[k.version][1], c.zfw.mac, att.valeurs[ZFW[k.version][1]]]];
  for (const [a, x, y] of macs) {
    const d = Math.abs(x - y);
    if (!(d <= 1e-6)) { b.ecartsMac++; echecs++; console.log(`ÉCART % MAC ${k.id} ${a} : appli ${x} / tableur ${y}`); }
    b.ecartMaxMac = Math.max(b.ecartMaxMac, d);
  }
  if (Math.round(c.zfw.masse) !== Math.round(att.valeurs[ZFW[k.version][0]])) { b.ecartsMasse++; echecs++; console.log(`ÉCART MASSE ZFW ${k.id}`); }
  // contrôle strict de toutes les cases communes
  for (const [a, y] of Object.entries(f)) {
    if (typeof y !== 'number') continue;
    if (!(a in c)) { if (parseInt(a.replace(/[A-Z]/g, ''), 10) < 125) (nonCouvertes[k.version] ??= new Set()).add(a); continue; }
    if (typeof c[a] !== 'number') continue;
    b.cases++;
    if (Math.abs(c[a] - y) > 1e-9 * Math.max(1, Math.abs(y))) strict.push(`${k.id} ${a} appli ${c[a]} tableur ${y}`);
  }
}

console.log('\nVersion        | cas | écarts masses | écarts % MAC | écart % MAC max | cases comparées');
for (const [v, b] of Object.entries(bilan)) {
  console.log(`${v.padEnd(14)} | ${String(b.cas).padStart(3)} | ${String(b.ecartsMasse).padStart(13)} | ${String(b.ecartsMac).padStart(12)} | ${b.ecartMaxMac.toExponential(1).padStart(15)} | ${b.cases}`);
}
if (strict.length) { console.log(`\nContrôle strict (1e-9) : ${strict.length} différence(s)`); console.log(strict.slice(0, 30).join('\n')); }
else console.log('\nContrôle strict (1e-9) : aucune différence sur toutes les cases communes.');
for (const [v, s] of Object.entries(nonCouvertes)) console.log(`Cases numériques du tableur non calculées par l'appli (${v}) : ${[...s].join(' ')}`);
if (echecs) { console.log(`\nÉCHEC : ${echecs} écart(s)`); process.exit(1); }
console.log('\nOK : aucun écart.');
