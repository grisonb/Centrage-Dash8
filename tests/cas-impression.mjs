// Cas fictifs pour comparer l'impression de l'appli à celle du tableur (un ou deux par version).
// En-tête, CDM, SI, notes et noms sont fictifs (aucun trigramme réel).
import { FEUILLES } from '../js/modele-impression.js';

export const DATE_TEST = 46373; // 17/12/2026 (n° de série du tableur)

function entete(version) {
  const f = FEUILLES[version];
  const equip = f.cases.find(k => k.saisie && k.r === 3 && (k.a === 'AB4' || k.a === 'AC4')).a;
  return {
    B4: 'LFMQ-LFKB', M4: '12', [equip]: 'AAA/BBB/CCC', AH4: DATE_TEST,
    N38: 'LFKB', P38: 'Sac postal', T38: '4', U38: 25,
    N39: 'LFKB', P39: 'Matériel', T39: '3', U39: -10,
    X38: '3', Z38: 'Aucun passager', Y29: 'SI fictive', Y30: 'Ligne 2',
    D45: 'Note de test', B46: 'Deuxième ligne', AB47: 'Préparateur', AB49: 'Commandant',
  };
}

/** Saisies complètes (cases du tableur) des cas d'impression. */
export function casImpression() {
  const cas = [];
  const ajout = (id, version, e) => cas.push({ id, version, entrees: { ...entete(version), ...e } });
  const pax = { U4: 'MILAN 78', W8: 26308, AC8: 29257, AI8: 28123, H13: 4900, AI9: 2000, P78: 1, P79: 1,
    O83: 4, O84: 4, O85: 4, O87: 4, O88: 4, O89: 3, Q94: 120, Q95: 120, Q96: 120, Q97: 120, O101: 1000 };
  ajout('I-Pax', 'Pax', pax);
  ajout('I-Pax-rouge', 'Pax', { ...pax, U4: 'MILAN 73', H13: 5200, AC8: 29574, P77: 1, O82: 5, P82: 1, O90: 4, O91: 4, O92: 4, Q93: 200, O98: 80, O101: 1800, O102: 300 });
  ajout('I-PaxTank', 'Pax +Tank', { ...pax, U4: 'MILAN 79', R77: 1 });
  ajout('I-Fret', 'Fret', { U4: 'MILAN 75', W8: 26308, AC8: 29257, AI8: 28123, H13: 3800, AI9: 1500, P81: 1,
    S84: 600, S85: 650, S86: 500, S87: 400, S88: 300, S90: 250, S93: 200, S97: 150, P98: 20, P99: 700, P100: 100 });
  const combi = { W8: 25854, AC8: 29256, AI8: 28009, H13: 4200, AI9: 1800, P80: 1, P81: 1, O84: 1, O85: 2, O86: 4, O87: 3, P87: 1, Q88: 60,
    O91: 500, O92: 450, O93: 400, O95: 300, O99: 200, P100: 15, P101: 100, P102: 80, P103: 600, P104: 150 };
  ajout('I-Combi', 'Combi', { ...combi, U4: 'MILAN 80' });
  ajout('I-CombiTank', 'Combi + Tank', { ...combi, U4: 'MILAN 79' });
  ajout('I-ECA', 'ECA', { U4: 'MILAN 77', W8: 25854, AC8: 29256, AI8: 28009, H13: 3500, AI9: 1200, P81: 1,
    O84: 4, O85: 4, O86: 2, P86: 1, Q87: 80, O89: 600, O90: 500, O91: 400, P92: 10, P93: 500, P94: 100 });
  ajout('I-ABE', 'ABE', { U4: 'MILAN 76', W8: 25854, AC8: 29256, AI8: 28009, H13: 5000, AI9: 1500, P80: 1, P81: 1,
    S85: 9000, P86: 20, P87: 300, P88: 100 });
  // toutes les autres cases de saisie imprimées : vidées
  for (const k of cas) {
    for (const kc of FEUILLES[k.version].cases) if (kc.saisie && !kc.fixe && !(kc.a in k.entrees)) k.entrees[kc.a] = '';
  }
  return cas;
}
