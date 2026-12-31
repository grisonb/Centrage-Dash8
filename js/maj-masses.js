// v1.52 (C190) : « Mise à jour des masses » : partie du menu ☰ (lire le fichier du tableur, vérifier, envoyer à tous,
// revenir à la rév. précédente) et réception automatique de la rév. active par toutes les applis.
import * as Rev from './revision.js';
import { trigrammeValide, reglages } from './synchro.js';
import { MAJ_MASSES } from './version.js';

const $ = s => document.querySelector(s);
const echap = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const VERIF_MS = 30000, REESSAI_MS = 600000;
const ecrit = (v, u) => (Rev.estAbsente(v) ? '—' : typeof v === 'number' ? `${v.toLocaleString('fr-FR', { maximumFractionDigits: 6 }).replace(/[\u202f\u00a0]/g, ' ')}${u ? ` ${u}` : ''}` : String(v));

/**
 * outils : { ouvrir, fermer, confirmer, toast, fermerMenu, libre, changee, autreSection }
 * libre() : aucune saisie ni fenêtre ouverte ; changee() : la rév. active vient de changer (tout réafficher).
 */
export function demarrerMasses(outils) {
  // v1.53 (C191) : coupée : la partie du menu reste masquée (« hidden » dans la page), rien n'écoute, rien n'est demandé
  if (!MAJ_MASSES) { const rien = () => {}; return { demarrer: rien, ouvrirMenu: rien, fermerMenu: rien, replier: rien }; }
  $('#sec-masses').hidden = false;
  const { ouvrir, fermer, confirmer, toast, fermerMenu, libre, changee, autreSection } = outils;
  let ouverte = false, occupe = false, precedente = null; // precedente : n° donné par le NAS (null : inconnue)

  // ------------------------------------------------------------ partie du menu
  const lu = () => ({ tri: $('#mm-tri').value.trim().toUpperCase(), rev: /^\d{1,4}$/.test($('#mm-rev').value.trim()) ? Number($('#mm-rev').value.trim()) : null, mdp: $('#mm-mdp').value });
  const message = (t, genre = '') => { const m = $('#mm-msg'); m.textContent = t; m.className = 'm-mdp-msg' + (genre ? ` ${genre}` : ''); };
  function manque(pourRetour) {
    const { tri, rev, mdp } = lu();
    if (!trigrammeValide(tri)) return 'Tape ton trigramme (3 lettres).';
    if (!pourRetour && !(Rev.revValide(rev) && rev > Rev.rev())) return `Tape le n° de la nouvelle rév. (plus grand que ${Rev.rev()}).`;
    if (!mdp) return 'Tape le mot de passe de mise à jour.';
    return '';
  }
  function rendreSection() {
    $('#mm-etat').textContent = `Rév. ${Rev.rev()}`;
    const m = manque(false);
    $('#mm-fichier').disabled = occupe || !!m;
    $('#mm-retour').disabled = occupe || !!manque(true) || precedente === null;
    $('#mm-retour').textContent = precedente === null ? 'Revenir à la rév. précédente' : `Revenir à la rév. ${precedente}`;
    $('#mm-aide').textContent = occupe ? '' : m;
    for (const c of ['#mm-tri', '#mm-rev', '#mm-mdp']) $(c).disabled = occupe;
  }
  function oublierMdp() {
    const c = $('#mm-mdp'); c.value = ''; c.type = 'password';
    $('#mm-oeil').classList.remove('vu'); $('#mm-oeil').setAttribute('aria-label', 'Afficher le mot de passe');
  }
  async function lirePrecedente() {
    try { const n = await Rev.lireRev(); precedente = n ? n.precedente : null; } catch (_) { precedente = null; }
    rendreSection();
  }
  function derouler(ouvert) {
    ouverte = ouvert;
    $('#mm-corps').hidden = !ouvert; $('#sec-masses').classList.toggle('ouvert', ouvert);
    $('#mm-tete').setAttribute('aria-expanded', String(ouvert));
    $('#mm-tete .fleche').textContent = ouvert ? '▾' : '▸';
    if (ouvert) {
      autreSection();
      if (!$('#mm-tri').value) $('#mm-tri').value = reglages().tri || '';
      lirePrecedente();
    } else oublierMdp();
    rendreSection();
    if (ouvert) $('#menu').scrollTop = $('#menu').scrollHeight; // petite hauteur : la partie ouverte se voit en entier
  }
  const travail = async f => {
    if (occupe) return;
    occupe = true; rendreSection();
    try { await f(); } catch (e) { message(e instanceof Rev.ErreurRevision ? e.message : 'Impossible : rien n\'a changé.', 'ko'); } finally { occupe = false; rendreSection(); }
  };
  /** La rév. est acceptée par le NAS : installée ici, puis menu fermé et message. */
  async function installerIci(texte) {
    Rev.installer(texte);
    shaActive = await Rev.empreinte(texte); attente = null;
    changee();
    if (!$('#fenetre').hidden) fermer();
    oublierMdp(); $('#mm-rev').value = ''; message('');
    if (!$('#menu').hidden) fermerMenu();
    poser();
  }

  $('#mm-tete').addEventListener('click', () => derouler(!ouverte));
  $('#mm-tri').addEventListener('input', () => { const c = $('#mm-tri'); c.value = c.value.toUpperCase().replace(/[^A-Z]/g, ''); message(''); rendreSection(); });
  $('#mm-rev').addEventListener('input', () => { const c = $('#mm-rev'); c.value = c.value.replace(/\D/g, ''); message(''); rendreSection(); });
  $('#mm-mdp').addEventListener('input', () => { message(''); rendreSection(); });
  for (const c of ['#mm-tri', '#mm-rev', '#mm-mdp']) $(c).addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); ev.target.blur(); } });
  $('#mm-oeil').addEventListener('click', () => {
    const c = $('#mm-mdp'), vu = c.type === 'password';
    c.type = vu ? 'text' : 'password';
    $('#mm-oeil').classList.toggle('vu', vu);
    $('#mm-oeil').setAttribute('aria-label', vu ? 'Masquer le mot de passe' : 'Afficher le mot de passe');
  });
  $('#mm-fichier').addEventListener('click', () => { $('#mm-choix').value = ''; $('#mm-choix').click(); });
  $('#mm-choix').addEventListener('change', () => {
    const fichier = $('#mm-choix').files[0];
    if (!fichier || manque(false)) return;
    travail(async () => {
      message('Lecture du fichier…', 'att');
      await new Promise(ok => setTimeout(ok, 30)); // le message s'affiche avant la lecture
      const { lireTableur } = await import('./lire-tableur.js');
      const r = await lireTableur(fichier, Rev.valeursActives());
      $('#mm-choix').value = '';
      message('');
      if (!$('#menu').hidden) fenetreVerifier(r);
    });
  });
  $('#mm-retour').addEventListener('click', async () => {
    if (occupe || manque(true) || precedente === null) return;
    const { tri, mdp } = lu();
    if (!await confirmer({ titre: `Revenir à la rév. ${precedente} ?`, texte: `Toutes les applis repasseront de la rév. ${Rev.rev()} à la rév. ${precedente}.`, oui: `Revenir à la rév. ${precedente}` })) return;
    travail(async () => {
      message('Envoi au NAS…', 'att');
      try { const r = await Rev.revenir({ tri, mdp }); await installerIci(r.texte); } finally { oublierMdp(); }
    });
  });

  // ------------------------------------------------------------ vérification avant l'envoi
  function fenetreVerifier({ valeurs, revs }) {
    const { tri, rev, mdp } = lu();
    const accord = revs.every(x => x.rev === rev), dates = [...new Set(revs.map(x => x.date))];
    const texte = Rev.ecrire({ rev, date: accord && dates.length === 1 ? dates[0] : '', valeurs });
    Rev.analyser(texte);
    const diff = Rev.differences(valeurs), n = diff.reduce((a, x) => a + x.versions.reduce((b, v) => b + v.lignes.length, 0), 0);
    const ecrites = [...new Set(revs.map(x => x.rev))].join(', ');
    const tableau = diff.map(x => `<section class="mv-avion"><h3>${echap(x.avion)}</h3>${x.versions.map(v => `<table><caption>${echap(v.version)}</caption><tbody>${v.lignes.map(l => `<tr><th scope="row">${echap(l.nom)}</th><td class="de">${echap(ecrit(l.de, l.u))}</td><td class="fl">→</td><td class="a">${echap(ecrit(l.a, l.u))}</td></tr>`).join('')}</tbody></table>`).join('')}</section>`).join('');
    const f = ouvrir(`<div class="entete-f"><h2>Rév. ${Rev.rev()} → Rév. ${rev}</h2><span class="note">par ${echap(tri)}</span></div>
<p class="mv-total" id="mv-total"><b>${n === 0 ? 'Aucune valeur ne change' : `${n} valeur${n > 1 ? 's' : ''} change${n > 1 ? 'nt' : ''}`}</b>${n === 0 ? ' : seul le n° de rév. change.' : ' (ancien → nouveau)'}</p>
${accord ? '' : `<p class="mv-alerte" id="mv-alerte">Attention : le fichier indique « Rév. ${echap(ecrites)} », tu as tapé ${rev}.</p>`}
<div class="mv-liste defile" id="mv-liste">${tableau}</div>
<p class="m-mdp-msg" id="mv-msg" role="status"></p>
<div class="actions"><button class="act annuler" id="mv-non">Annuler</button><button class="act ok" id="mv-oui">Installer et envoyer à tous</button></div>`, 'centree');
    f.classList.add('devant'); $('#voile').classList.add('devant');
    const dire = (t, genre) => { const m = f.querySelector('#mv-msg'); if (m) { m.textContent = t; m.className = `m-mdp-msg ${genre}`; } };
    f.querySelector('#mv-non').onclick = () => { fermer(); message('Annulé : rien n\'a changé.'); };
    f.querySelector('#mv-oui').onclick = () => {
      if (occupe) return;
      for (const b of f.querySelectorAll('.actions button')) b.disabled = true;
      dire('Envoi au NAS…', 'att');
      travail(async () => {
        try { await Rev.publier({ tri, mdp, texte }); } catch (e) {
          const t = `${e instanceof Rev.ErreurRevision ? e.message : 'Envoi impossible.'} Rien n'a changé ici.`;
          if (e.message !== `${Rev.MESSAGE_MUET}.` && !f.hidden) { fermer(); oublierMdp(); } // sans réponse du NAS : la fenêtre reste, pour réessayer
          for (const b of f.querySelectorAll('.actions button')) b.disabled = false;
          dire(t, 'ko'); message(t, 'ko');
          return;
        }
        await installerIci(texte);
      });
    };
  }

  // ------------------------------------------------------------ réception (toutes les applis, sans mot de passe)
  // Toutes les 30 s au premier plan : une petite demande (n° et empreinte) ; les données seulement si elles ont changé.
  let shaActive = null, attente = null, rejet = null, enCours = false, horloge = null, guet = null;
  async function verifier() {
    if (enCours || occupe || document.visibilityState === 'hidden') return;
    enCours = true;
    try {
      shaActive ??= await Rev.empreinte(Rev.texteActif());
      const n = await Rev.lireRev();
      if (!n || n.rev === null || occupe) return; // NAS sans cette fonction, ou rien d'envoyé : la rév. d'ici reste
      if (n.sha === shaActive) { attente = null; return; }
      if ((attente && attente.sha === n.sha) || (rejet && rejet.sha === n.sha && Date.now() < rejet.fin)) return;
      try {
        const r = await Rev.telecharger();
        if (!occupe && r.sha !== shaActive) { attente = r; poser(); }
      } catch (e) { if (e.message !== Rev.MESSAGE_MUET) refuser(n, e); }
    } catch (_) { /* pas de réseau ou NAS muet : silence, la dernière rév. installée reste */ } finally { enCours = false; }
  }
  function refuser(n, e) {
    rejet = { sha: n.sha, fin: Date.now() + REESSAI_MS };
    toast(`Rév. ${n.rev} reçue mais pas installée : ${e instanceof Rev.ErreurRevision ? e.message : 'données illisibles.'} La rév. ${Rev.rev()} reste.`, 8000);
  }
  /** Installe puis prévient, dès que rien n'est en cours de saisie ; sinon réessaie toutes les demi-secondes. */
  function poser() {
    if (!guet && (attente || Rev.annonce())) guet = setInterval(poser, 500);
    if (occupe || !libre()) return;
    if (attente) {
      const r = attente; attente = null;
      try { Rev.installer(r.texte); shaActive = r.sha; changee(); } catch (e) { refuser(r, e); }
    }
    const a = Rev.annonce();
    if (a) {
      const f = ouvrir(`<p class="mv-installee" id="mv-installee">${a.sens === 'retour' ? `Retour à la rév. ${a.rev} installé` : `La mise à jour rév. ${a.rev} a été installée`}</p>
<div class="actions"><button class="act ok" id="mv-ok">OK</button></div>`);
      f.querySelector('#mv-ok').onclick = () => { Rev.annonceVue(); fermer(); };
    } else { clearInterval(guet); guet = null; }
  }
  const veiller = () => { clearInterval(horloge); horloge = document.visibilityState === 'hidden' ? null : setInterval(verifier, VERIF_MS); if (horloge) verifier(); };
  document.addEventListener('visibilitychange', veiller);

  return {
    demarrer: () => { poser(); veiller(); },
    ouvrirMenu: () => { message(''); derouler(false); },
    fermerMenu: () => { oublierMdp(); message(''); },
    replier: () => { if (ouverte) derouler(false); },
  };
}
