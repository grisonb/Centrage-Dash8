// v1.45 (C179) : mode « intégré » : l'appli affichée dans un panneau de Fiche Suivi Vol (iframe de la même adresse,
// « ?integre=fiche »). Ici : seulement l'échange de messages, format version 1. L'appli ouverte seule n'écoute rien.
// - Un message n'est lu que s'il vient de la page qui contient l'iframe ET de l'adresse du site ; jamais envoyé ailleurs.
// - Reçus : ouvrir, etapes, demande-fermeture. Envoyés : pret, recu, erreur, etape (id), fermer (id), ferme-ok.
// - v1.48 (C183) : id = la fiche de l'étape ouverte ici, absent si elle n'en a pas ; une Fiche plus ancienne l'ignore.
const ORIGINE = 'https://grisonb.github.io', FORMAT = 1;
const TYPES = new Set(['ouvrir', 'etapes', 'demande-fermeture']);
export const INTEGRE = window.parent !== window && new URLSearchParams(location.search).get('integre') === 'fiche';

export function envoyer(type, plus = {}) {
  if (INTEGRE) window.parent.postMessage({ app: 'wb', v: FORMAT, type, ...plus }, ORIGINE);
}
/** recevoir : { ouvrir(msg), etapes(msg), 'demande-fermeture'(msg) } ; tropRecent() : message d'un format plus récent. */
export function ecouter(recevoir, tropRecent) {
  if (!INTEGRE) return;
  window.addEventListener('message', ev => {
    if (ev.origin !== ORIGINE || ev.source !== window.parent) return;
    const m = ev.data;
    if (!m || typeof m !== 'object' || m.app !== 'fiche' || !Number.isInteger(m.v) || typeof m.type !== 'string') return;
    if (m.v > FORMAT) { tropRecent(); return; }
    if (m.v === FORMAT && TYPES.has(m.type)) recevoir[m.type](m);
  });
}
