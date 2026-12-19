// Faux NAS des tests (v1.8) : même protocole que centrage-sync.php (donnees-privees/nas-centrage-sync), en mémoire.
// Chaque envoi = nouvelle version ; la dernière envoyée gagne ; historique ; « revenir » ; suppression.
function fauxNas() {
  const missions = {};
  let horloge = Math.floor(Date.now() / 1000);
  const meta = v => ({ n: v.n, quand: v.quand, tri: v.tri, pax: v.pax ?? null, dl: v.dl ?? null, ...(v.supprime ? { supprime: true } : {}), ...(v.revenuDe ? { revenuDe: v.revenuDe } : {}) });
  function repondre(action, methode, corps) {
    if (action === 'etat') return { code: 200, pret: true, version: 1 };
    if (methode !== 'POST') return { code: 405, erreur: 'methode' };
    let q; try { q = JSON.parse(corps); } catch (_) { return { code: 400, erreur: 'JSON invalide' }; }
    if (!/^\d{3}\/\d{4}$/.test(q.fdm || '')) return { code: 400, erreur: 'n° de FDM invalide (format 023/2026)' };
    if (!/^[A-Z]{3}$/.test(q.tri || '')) return { code: 400, erreur: 'trigramme invalide (3 lettres)' };
    const m = missions[q.fdm] ??= { etapes: {} };
    horloge += 60; // une minute entre deux appels : heures différentes dans l'historique
    const maintenant = horloge, envoyes = {}, ecrases = {};
    const ajouter = (id, v) => { const et = m.etapes[id] ??= { versions: [], suivant: 1 }; v.n = et.suivant++; et.versions.push(v); return v.n; };
    for (const e of q.envois || []) {
      const et = m.etapes[e.id];
      if (et) { const d = et.versions.at(-1); if (d.n > (e.base || 0) && d.tri !== q.tri) ecrases[e.id] = { tri: d.tri, quand: d.quand }; }
      envoyes[e.id] = ajouter(e.id, { quand: maintenant, tri: q.tri, pax: e.pax, dl: e.dl, ...(e.supprime ? { supprime: true, dj: null } : { dj: JSON.stringify(e.donnees) }) });
    }
    if (q.revenir) {
      const v = (m.etapes[q.revenir.id]?.versions || []).find(x => x.n === q.revenir.n);
      if (!v || v.supprime) return { code: 400, erreur: 'version introuvable dans l historique' };
      ajouter(q.revenir.id, { ...v, quand: maintenant, tri: q.tri, revenuDe: v.n });
    }
    const etapes = {};
    for (const [id, et] of Object.entries(m.etapes)) {
      const d = et.versions.at(-1);
      const o = { dernier: meta(d), historique: [...et.versions].reverse().map(meta) };
      const connu = envoyes[id] ?? (q.connus || {})[id] ?? 0;
      if (d.n !== connu && !d.supprime) o.donnees = d.dj;
      if (ecrases[id]) o.ecrase = ecrases[id];
      etapes[id] = o;
    }
    return { code: 200, maintenant, etapes };
  }
  return { repondre, missions };
}
module.exports = { fauxNas };
