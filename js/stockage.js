// Centrages enregistrés sur l'appareil (hors ligne), dans le stockage local du navigateur.
const CLE = 'centrage-dash8.centrages';
const CLE_COURANT = 'centrage-dash8.courant';

export function tous() {
  try { return JSON.parse(localStorage.getItem(CLE)) || []; } catch { return []; }
}
export function enregistrer(e) {
  e.modifie = Date.now();
  const t = tous().filter(x => x.id !== e.id);
  t.unshift(e);
  localStorage.setItem(CLE, JSON.stringify(t.slice(0, 200)));
  localStorage.setItem(CLE_COURANT, e.id);
}
export function lire(id) { return tous().find(x => x.id === id) || null; }
export function courant() { const id = localStorage.getItem(CLE_COURANT); return id ? lire(id) : null; }
export function supprimer(id) { localStorage.setItem(CLE, JSON.stringify(tous().filter(x => x.id !== id))); }
