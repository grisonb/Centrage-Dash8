// Alertes « case rouge » du tableur, en clair pour l'écran.
// Les cases rouges viennent des mises en forme conditionnelles du tableur (js/feuille.js → casesRouges).
import { decoupe } from './feuille.js';

const NOMS = {
  W8: 'Max conditions du jour sans carburant supérieure au maximum structural',
  AC8: 'Max conditions du jour au décollage supérieure au maximum structural',
  AI8: 'Max conditions du jour à l\'atterrissage supérieure au maximum structural',
  D36: 'Max sans carburant du jour au-dessus de la valeur autorisée',
  D44: 'Max atterrissage du jour au-dessus de la valeur autorisée',
  H35: 'Masse sans carburant trop élevée',
  H39: 'Masse au décollage trop élevée',
  H43: 'Masse à l\'atterrissage trop élevée',
  H31: 'Charge cargo totale trop élevée', T26: 'Charge cargo totale trop élevée',
};
const kg = n => (typeof n === 'number' ? Math.round(n).toLocaleString('fr-FR').replace(/ | /g, ' ') : n);
const propre = s => String(s ?? '').replace(/\s+/g, ' ').trim();

/** Phrases d'alerte (sans doublon) pour les cases rouges des pages 1 et 2 du tableur. */
export function alertesTableur(rouges, lire) {
  const vues = new Map();
  for (const a of rouges) {
    const { r, c } = decoupe(a);
    const ligne = r + 1;
    if (ligne >= 112) continue; // pages 3 et 4 : mêmes alertes, déjà signalées
    let texte = null;
    if (NOMS[a]) texte = `${NOMS[a]} (${kg(lire(a))} kg)`;
    else if (ligne >= 70) {
      const lib = propre(lire('C' + ligne));
      const v = lire(a);
      if (!lib) continue;
      const rang = lire('I' + ligne);
      if (c === 14 && /PASSAGERS/.test(lib)) texte = `Rang ${rang} : ${v} adultes (4 au plus)`;
      else if (c === 14 && /RANG/.test(lib)) texte = `Rang ${rang} : ${v} passagers, trop pour ce rang`;
      else texte = `${lib.charAt(0) + lib.slice(1).toLowerCase()} : ${kg(v)} kg au-dessus du maximum`;
    } else if (ligne >= 19 && ligne <= 27) continue; // tableau de répartition : doublon de la feuille de centrage
    else if (ligne === 50 || ligne < 9) continue;
    else texte = `Case ${a} en rouge dans le tableur (${kg(lire(a))})`;
    if (!vues.has(texte)) vues.set(texte, a);
  }
  return [...vues.keys()];
}
