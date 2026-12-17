// Tests de la mise en forme des saisies (trajet, date, équipage, n° de vol). Exemples inventés.
import { formater, longueurMax } from '../js/saisie.js';
let ko = 0, n = 0;
const v = (nom, obtenu, attendu) => { n++; const ok = obtenu === attendu; if (!ok) ko++; console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(obtenu)}${ok ? '' : ' (attendu ' + JSON.stringify(attendu) + ')'}`); };
// frappe caractère par caractère, comme sur l'iPad
const taper = (nom, s) => { let t = ''; for (const ch of s) t = formater(nom, t + ch).texte; return t; };
const effacer = (nom, t, k) => { for (let i = 0; i < k; i++) t = formater(nom, t.slice(0, -1), t.length - 1, true).texte; return t; };

v('trajet tapé en minuscules', taper('trajet', 'lfthlfkb'), 'LFTH-LFKB');
v('tiret posé après la 4e lettre', taper('trajet', 'lfth'), 'LFTH-');
v('trajet : chiffres et signes ignorés', taper('trajet', 'lf1t-h lé2kb'), 'LFTH-LEKB');
v('trajet : 9 caractères maximum', taper('trajet', 'lfthlfkbxyz'), 'LFTH-LFKB');
v('effacer revient avant le tiret', effacer('trajet', 'LFTH-L', 1), 'LFTH');
v('puis efface la 4e lettre', effacer('trajet', 'LFTH-L', 2), 'LFT');
v('trajet collé d\'un coup', formater('trajet', 'lfth lfkb').texte, 'LFTH-LFKB');
v('date 171226', taper('date', '171226'), '17/12/26');
v('date : barres posées toutes seules', taper('date', '1712'), '17/12/');
v('date : lettres ignorées, 8 caractères maximum', taper('date', '17a12b261'), '17/12/26');
v('date : effacer', effacer('date', '17/12/2', 1), '17/12');
v('équipage', taper('equipage', 'abcdefghijkl'), 'ABC/DEF/GHI/JKL/');
v('équipage : 5 trigrammes maximum', taper('equipage', 'abcdefghijklmnopqrs'), 'ABC/DEF/GHI/JKL/MNO');
v('équipage : chiffres ignorés', taper('equipage', 'ab1c'), 'ABC/');
v('équipage : effacer', effacer('equipage', 'ABC/D', 1), 'ABC');
v('n° de vol : chiffres seulement, 4 au plus', taper('vol', '1a2b34567'), '1234');
v('longueurs maximales', [longueurMax('trajet'), longueurMax('date'), longueurMax('equipage')].join(','), '9,8,19');
v('curseur en milieu de trajet', JSON.stringify(formater('trajet', 'LFTXH-LFKB', 4)), JSON.stringify({ texte: 'LFTX-HLFK', curseur: 5 }));
console.log(`\n${n - ko}/${n} vérifications réussies${ko ? `, ${ko} ÉCHEC(S)` : ''}.`);
process.exit(ko ? 1 : 0);
