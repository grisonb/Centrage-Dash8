// Numéro de version de l'appli (à changer aussi dans sw.js).
export const VERSION = '1.54';

// Révision du tableur intégrée à l'appli (une rév. du NAS ne la remplace que si MAJ_MASSES vaut true : voir revision.js).
export const REVISION_TABLEUR = '34';
export const DATE_REVISION_TABLEUR = '02 juin 2026';

// v1.53 (C191) : SEUL réglage de la mise à jour des masses par l'appli (partie du menu ☰, envoi, retour, réception du NAS).
// false : rien de tout cela, aucune demande au NAS, données intégrées seulement. true : tout revient.
export const MAJ_MASSES = false;
