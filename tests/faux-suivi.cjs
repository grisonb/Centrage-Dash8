// Faux NAS de Suivi pour les tests (v1.39) : réponses de fiche-sync.php « synchro », en mémoire. Tout est INVENTÉ.
const MDP_SUIVI = 'essai-carnet-2030';
function fauxSuivi(fiches = [], { page = 300 } = {}) {
  const o = { elements: [], appels: [], attente: 0, page };
  o.mettre = (f, supprime = false) => { o.elements = o.elements.filter(x => x.id !== f.id); o.rev = (o.rev || 0) + 1; o.elements.push({ id: f.id, rev: o.rev, maj: o.rev, supprime, ...(supprime ? {} : { donnees: f }) }); };
  fiches.forEach(f => o.mettre(f));
  o.repondre = (q, methode, corps, h) => {
    const b = JSON.parse(corps || 'null');
    o.appels.push({ action: q.get('action'), v: q.get('v'), methode, corps: b, cle: h['x-carnet-cle'] === MDP_SUIVI, adresseSansMdp: ![...q.values()].includes(h['x-carnet-cle']) });
    if (o.attente) return { erreur: 'trop-d-essais', attente: o.attente, code: 429 };
    if (h['x-carnet-cle'] !== MDP_SUIVI) return { erreur: 'mot-de-passe', code: 401 };
    const l = o.elements.filter(x => x.rev > b.depuis).sort((x, y) => x.rev - y.rev), suite = l.length > o.page, p = l.slice(0, o.page);
    return { ok: true, curseur: suite ? p.at(-1).rev : o.rev || 0, suite, complet: false, videLe: 0, acceptees: [], elements: p, remplacees: [] };
  };
  return o;
}
/** Fiche de Suivi inventée (0 PSC : leur placement est vérifié dans v141). */
const fiche = (id, n, dep, arr, plus = {}) => ({ id, cree: 1000 + n, fdm: '912/2030', date: '05/03/2030', dep, arr, etape: String(n), etd: `0${n}00`, fuelTO: String(5000 + n), conso: String(1000 + n), pax: '12', paxBase: '0', fret: '40+250', carnet: { copi: 'DEF' }, notes: [], ...plus });
module.exports = { fauxSuivi, fiche, MDP_SUIVI };
