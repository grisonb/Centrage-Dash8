// Faux NAS des tests : même protocole que centrage-sync.php (donnees-privees/nas-centrage-sync), en mémoire.
// Chaque envoi = nouvelle version ; la dernière envoyée gagne ; historique ; « revenir » ; suppression.
// v1.9 : version 2 = mot de passe de l'équipe (en-tête X-Centrage-Mdp) ; 5 essais faux en 15 min depuis une même
// adresse → blocage 15 min (code 423). version 1 = sans mot de passe (NAS pas encore mis à jour).
// Mot de passe INVENTÉ, propre aux tests.
const MDP_TEST = 'essai-equipe-2030';
// v1.52 : version 3 = données avions distribuées (lecture publique, publication avec le mot de passe de mise à jour).
const MAJ_TEST = 'essai-masses-2030';
function fauxNas({ mdp = MDP_TEST, version = 2 } = {}) {
  const missions = {}, essais = {}, essaisMaj = {};
  const reglage = { mdp, version, mdpMaj: MAJ_TEST }, revisions = { liste: [], pile: [], journal: [] };
  let horloge = Math.floor(Date.now() / 1000);
  const meta = v => ({ n: v.n, quand: v.quand, tri: v.tri, pax: v.pax ?? null, dl: v.dl ?? null, ...(v.supprime ? { supprime: true } : {}), ...(v.revenuDe ? { revenuDe: v.revenuDe } : {}) });
  function controleMdp(donne, ip, attendu = reglage.mdp, registre = essais) {
    const t = Date.now() / 1000, e = registre[ip] ??= { faux: [], jusqua: 0 };
    if (e.jusqua > t) return { code: 423, erreur: 'trop d essais', attente: Math.ceil(e.jusqua - t) };
    if (donne === null || donne === undefined || donne === '') return { code: 401, erreur: 'mot de passe manquant : mets l appli à jour (version 1.9)' };
    if (donne !== attendu) {
      e.faux = e.faux.filter(x => x > t - 900).concat([t]);
      if (e.faux.length >= 5) { e.jusqua = t + 900; e.faux = []; }
      return { code: 401, erreur: 'mot de passe incorrect' };
    }
    e.faux = [];
    return null;
  }
  const active = () => revisions.liste[revisions.pile.at(-1)] || null, avant = () => revisions.liste[revisions.pile.at(-2)] || null;
  const court = r => ({ code: 200, rev: r.rev, sha: r.sha, precedente: avant() ? avant().rev : null });
  function revision(action, methode, corps, entetes, ip) {
    const a = active();
    if (action === 'revision') return a ? court(a) : { code: 200, rev: null };
    if (action === 'revision-donnees') return a ? { code: 200, rev: a.rev, sha: a.sha, donnees: a.donnees } : { code: 404, erreur: 'aucune rév.' };
    if (methode !== 'POST') return { code: 405, erreur: 'methode' };
    const refus = controleMdp(entetes['x-centrage-mdp'], ip, reglage.mdpMaj, essaisMaj); if (refus) return refus;
    const q = JSON.parse(corps);
    if (!/^[A-Z]{3}$/.test(q.tri || '')) return { code: 400, erreur: 'trigramme invalide (3 lettres)' };
    if (a && q.active.sha !== a.sha) return { code: 409, erreur: 'la rév. active a changé' };
    if (action === 'revision-retour') {
      if (!avant()) return { code: 400, erreur: 'pas de rév. précédente' };
      revisions.pile.pop(); revisions.journal.push({ fait: 'retour', tri: q.tri, vers: active().rev });
      return court(active());
    }
    if (action !== 'revision-publier') return { code: 400, erreur: 'action inconnue' };
    const ajouter = r => { if (require('crypto').createHash('sha256').update(r.donnees).digest('hex') !== r.sha) return false; revisions.liste.push({ rev: r.rev, sha: r.sha, donnees: r.donnees, tri: q.tri }); revisions.pile.push(revisions.liste.length - 1); return true; };
    if (q.rev <= q.active.rev) return { code: 400, erreur: 'n° de rév. trop petit' };
    if (!a && !(q.depart && ajouter(q.depart))) return { code: 400, erreur: 'rév. de départ manquante' };
    if (!ajouter(q)) return { code: 400, erreur: 'empreinte différente' };
    revisions.journal.push({ fait: 'publication', tri: q.tri, vers: q.rev });
    return court(active());
  }
  function repondre(action, methode, corps, entetes = {}, ip = 'ici') {
    if (action === 'etat') return { code: 200, pret: true, version: reglage.version };
    if (reglage.version >= 3 && /^revision/.test(action || '')) return revision(action, methode, corps, entetes, ip);
    if (methode !== 'POST') return { code: 405, erreur: 'methode' };
    if (reglage.version >= 2) { const refus = controleMdp(entetes['x-centrage-mdp'], ip); if (refus) return refus; }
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
  return { repondre, missions, reglage, revisions };
}
module.exports = { fauxNas, MDP_TEST, MAJ_TEST };
