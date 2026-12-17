// Masses maximales des soutes, recopiées du petit tableau « MAX » de la feuille de centrage (page 4) du tableur.
// « - » dans le tableur (ou rien d'écrit) → null : pas de barre, mention « pas de max ».
// Pax et Pax +Tank : max lus par avion dans les feuilles Valeurs (CPT 3 = Q45, CPT 4 = E59, CPT 3+4 = K59).
import { valeur } from './moteur.js';

const FIXES = {
  // id de la soute (js/etat.js) → max (kg) ; 'cpt34' = CPT 3 + CPT 4, lest compris ; 'palette' = chaque palette
  'Fret': { pend: 72, cpt3: 998, cpt4: 454, cpt34: 998, palette: 635 },
  'Combi': { pend: 72, cpt1: 227, cpt2: 227, cpt3: 998, cpt4: 454, cpt34: 998, palette: 635 },
  'Combi + Tank': { pend: 72, cpt1: 227, cpt2: 227, cpt3: 998, cpt4: 454, cpt34: 998, palette: 635 },
  'ECA': { pend: 72, cpt3: 998, cpt4: 454, cpt34: 998, palette: 635 },
  'ABE': { pend: 72, cpt3: 1179, cpt4: 454, retardant: null },
};

const nombre = x => (typeof x === 'number' && Number.isFinite(x) ? x : null);

/** Max d'une soute pour la version et l'avion : nombre en kg, ou null (« - » dans le tableur). */
export function maxSoute(version, indicatif, id) {
  if (version === 'Pax' || version === 'Pax +Tank') {
    const f = version === 'Pax' ? 'Valeurs Pax' : 'Valeurs Pax +Tank';
    if (id === 'pend') return 72;
    if (id === 'cpt3') return nombre(valeur(f, 'Q45', indicatif));
    if (id === 'cpt4') return nombre(valeur(f, 'E59', indicatif));
    if (id === 'cpt34') return nombre(valeur(f, 'K59', indicatif));
    return null; // Galley ou CPT1, CPT 2 : « - »
  }
  const t = FIXES[version] || {};
  return t[id] ?? null;
}
