// Reprise du chargement entre versions sœurs (v1.7, C34) : node tests/reprise.test.mjs
import { reprendreChargement, sontSoeurs } from '../js/reprise.js';
let ok = 0, ko = 0;
const verif = (nom, a, b) => { const v = JSON.stringify(a) === JSON.stringify(b); v ? ok++ : ko++; console.log(`${v ? 'OK ' : 'KO '} ${nom}${v ? '' : ` : ${JSON.stringify(a)} (attendu ${JSON.stringify(b)})`}`); };
const rang = r => ({ r, A: 'O' + r, E: 'P' + r, B: 'Q' + r, sieges: 4 });
const D = n => ({ co: { A: 'P77', E: 'R77' }, stewards: [{ cle: 'P78', nom: 'Steward av.' }], rangs: Array.from({ length: n }, (_, i) => rang(82 + i)),
  soutes: [{ id: 'cpt3', cle: 'O101', nom: 'CPT 3' }], palettes: [] });
verif('versions sœurs', [sontSoeurs('Pax', 'Pax +Tank'), sontSoeurs('Combi + Tank', 'Combi'), sontSoeurs('Pax', 'ECA'), sontSoeurs('Pax', 'Combi')], [true, true, false, false]);
const e = { charges: { A: { P77: 1, O82: 2, P82: 1, Q82: 40, O83: 3, O101: 500, P78: 1 }, B: { O82: 4, ZZ1: 7 } },
  bagages: { A: { Q82: { n: 2, p: 20 } } }, sieges: { A: { Q82: ['A', 'E', '', 'A'], Q83: ['A', 'A', 'A', ''] } }, maxJour: { A: { zfw: 25000 } } };
const non = reprendreChargement(e, 'A', 'B', D(2), D(2));
verif('cases reprises, contenu propre gardé', e.charges.B, { O82: 2, ZZ1: 7, P77: 1, P78: 1, P82: 1, Q82: 40, O83: 3, O101: 500 });
verif('bagages et sièges repris', [e.bagages.B, e.sieges.B.Q82], [{ Q82: { n: 2, p: 20 } }, ['A', 'E', '', 'A']]);
verif('max du jour repris', e.maxJour.B, { zfw: 25000 });
verif('rien de perdu', non, []);
const non2 = reprendreChargement(e, 'A', 'C', D(2), D(1));
verif('rang absent : listé, pas repris', [non2, e.charges.C.O83, e.sieges.C.Q83], [['Rang 2'], undefined, undefined]);
verif('source intacte', e.charges.A.O83, 3);
reprendreChargement(e, 'B', 'A', D(2), D(2));
verif('retour : max structuraux si rien tapé', e.maxJour.A, { zfw: 25000 });
console.log(`\n${ok}/${ok + ko} vérifications réussies${ko ? `, ${ko} ÉCHEC(S)` : ''}.`);
process.exit(ko ? 1 : 0);
