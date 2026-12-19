// Tests de la mise en forme des saisies (trajet, date, équipage, n° de vol). Exemples inventés.
import { formater, longueurMax, completerFdm } from '../js/saisie.js';
import { trigrammeValide, fdmValide, ADRESSE_NAS, MDP_MIN, EN_TETE_MDP } from '../js/synchro.js';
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
v('équipage', taper('equipage', 'abcdefghi'), 'ABC/DEF/GHI/');
v('équipage : 4 trigrammes maximum', taper('equipage', 'abcdefghijklmnopqrs'), 'ABC/DEF/GHI/JKL');
v('équipage : chiffres ignorés', taper('equipage', 'ab1c'), 'ABC/');
v('équipage : effacer', effacer('equipage', 'ABC/D', 1), 'ABC');
v('n° de vol : chiffres seulement, 3 au plus', taper('vol', '1a2b34567'), '123');
v('longueurs maximales', [longueurMax('trajet'), longueurMax('date'), longueurMax('equipage')].join(','), '9,8,15');
v('curseur en milieu de trajet', JSON.stringify(formater('trajet', 'LFTXH-LFKB', 4)), JSON.stringify({ texte: 'LFTX-HLFK', curseur: 5 }));
// v1.8 (C37) : n° de FDM « 023/2026 » et trigramme
v('FDM : barre posée après 3 chiffres', taper('fdm', '023'), '023/');
v('FDM tapé en entier', taper('fdm', '0232026'), '023/2026');
v('FDM : lettres ignorées, 7 chiffres au plus', taper('fdm', '0a23202699'), '023/2026');
v('FDM « 23 » complété', completerFdm('23', 2026), '023/2026');
v('FDM « 023 » complété', completerFdm('023', 2026), '023/2026');
v('FDM « 023/ » complété', completerFdm('023/', 2026), '023/2026');
v('FDM « 0232026 » accepté', completerFdm('0232026', 2030), '023/2026');
v('FDM année modifiable', completerFdm('023/2027', 2026), '023/2027');
v('FDM vide reste vide', completerFdm('', 2026), '');
v('FDM valide / invalide', [fdmValide('023/2026'), fdmValide('23/2026'), fdmValide('023-2026'), fdmValide('../2026')].join(), 'true,false,false,false');
v('trigramme : 3 lettres en majuscules', taper('tri', 'ab1cd'), 'ABC');
v('trigramme valide / invalide', [trigrammeValide('ABC'), trigrammeValide('AB'), trigrammeValide('AB1')].join(), 'true,false,false');
v('C43 adresse du NAS écrite dans l\'appli', ADRESSE_NAS, 'https://grisonb.synology.me/carnet-api');
v('C41 mot de passe : 10 caractères au moins, envoyé dans un en-tête', `${MDP_MIN} ${EN_TETE_MDP}`, '10 X-Centrage-Mdp');
console.log(`\n${n - ko}/${n} vérifications réussies${ko ? `, ${ko} ÉCHEC(S)` : ''}.`);
process.exit(ko ? 1 : 0);
