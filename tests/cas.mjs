// Cas de test comparatifs : chargements fictifs pour chaque version.
// Chaque cas = { id, version, entrees : { case du tableur : valeur } }.
// Les valeurs attendues sont calculées par LibreOffice sur une copie du tableur (outils/lo-calcul.py).
import { AVIONS, versionDisponible } from '../js/moteur.js';

function alea(graine) {
  let a = graine >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const MAX_JOUR = {
  'Pax': [26308, 29257, 28123], 'Pax +Tank': [26308, 29574, 28123], 'Fret': [26308, 29574, 28123],
  'Combi': [25855, 29257, 28009], 'Combi + Tank': [25855, 29574, 28009], 'ECA': [26308, 29574, 28123], 'ABE': [27669, 30935, 28123],
};

function base(version, u4, carbu, etape, maxi = MAX_JOUR[version]) {
  return { U4: u4, H13: carbu, AI9: etape, W8: maxi[0], AC8: maxi[1], AI8: maxi[2] };
}

const avionsDe = v => AVIONS.filter(a => versionDisponible(v, a));

function rangsPax(rnd, mode) {
  const e = {};
  for (let r = 82; r <= 97; r++) {
    if (mode === 'plein') { e['O' + r] = 4; continue; }
    if (mode === 'enfants') { const a = Math.floor(rnd() * 3); e['O' + r] = a; e['P' + r] = Math.floor(rnd() * (5 - a)); continue; }
    if (mode === 'cargo') { if (r >= 92) e['Q' + r] = 50 + Math.floor(rnd() * 200); else e['O' + r] = Math.floor(rnd() * 5); continue; }
    if (mode === 'avant') { if (r <= 85) e['O' + r] = 4; continue; }
    if (mode === 'arriere') { if (r >= 92) e['O' + r] = 4; continue; }
    // aléatoire
    const t = rnd();
    if (t < 0.25) continue;
    if (t < 0.8) { const a = Math.floor(rnd() * 5); e['O' + r] = a; e['P' + r] = Math.floor(rnd() * (5 - a)); }
    else e['Q' + r] = Math.floor(rnd() * 300);
  }
  return e;
}

export function genererCas() {
  const cas = [];
  const ajout = (version, entrees, note) => cas.push({ id: `${version.replace(/[^A-Za-z]/g, '')}-${String(cas.filter(c => c.version === version).length + 1).padStart(2, '0')}`, version, note, entrees });

  // ---------------- Pax et Pax +Tank
  for (const version of ['Pax', 'Pax +Tank']) {
    const rnd = alea(version === 'Pax' ? 11 : 12);
    const av = avionsDe(version);
    const pick = i => av[i % av.length];
    ajout(version, { ...base(version, pick(0), 0, 0) }, 'vide, sans carburant');
    ajout(version, { ...base(version, pick(1), 4900, 2000), P78: 1, P79: 1, ...rangsPax(rnd, 'plein'), O98: 42, O101: 1000 }, 'cabine pleine');
    ajout(version, { ...base(version, pick(2), 3200, 1500), P78: 1, P79: 0, P77: 0, R77: 1, ...rangsPax(rnd, 'enfants') }, 'enfants');
    ajout(version, { ...base(version, pick(3), 5000, 2600), P78: 1, P79: 1, ...rangsPax(rnd, 'cargo'), O101: 1708 }, 'cargo aux rangs arrière, CPT 3 au max');
    ajout(version, { ...base(version, pick(4), 2500, 900), P78: 1, P79: 1, O99: 227, O100: 227, O101: 1300, O102: 234, O98: 42, ...rangsPax(rnd, 'alea') }, 'soutes au max');
    ajout(version, { ...base(version, pick(5), 5700, 4200), P78: 1, P79: 1, P77: 1, ...rangsPax(rnd, 'alea') }, 'carburant fort');
    ajout(version, { ...base(version, pick(6), 1800, 600), P78: 1, P79: 0, P77: 1, ...rangsPax(rnd, 'avant') }, 'chargement avant extrême');
    ajout(version, { ...base(version, pick(7), 3000, 1200), P78: 0, P79: 1, ...rangsPax(rnd, 'arriere'), O101: 1500, O102: 200 }, 'chargement arrière extrême');
    ajout(version, { ...base(version, pick(0), 6500, 1000, [24000, 28000, 26000]), P78: 1, P79: 1, ...rangsPax(rnd, 'plein'), O101: 1708, O102: 300, O98: 60 }, 'surcharge (cases rouges)');
    for (let k = 0; k < 4; k++) {
      const carbu = Math.round(1000 + rnd() * 4800);
      ajout(version, { ...base(version, pick(k + 1), carbu, Math.round(rnd() * carbu * 0.8)), P78: rnd() < 0.8 ? 1 : 0, P79: rnd() < 0.6 ? 1 : 0, P77: rnd() < 0.3 ? 1 : 0, ...rangsPax(rnd, 'alea'), O98: Math.floor(rnd() * 42), O101: Math.floor(rnd() * 1708), O102: Math.floor(rnd() * 230) }, 'aléatoire');
    }
  }

  // ---------------- Fret
  {
    const v = 'Fret'; const rnd = alea(21); const av = avionsDe(v); const pick = i => av[i % av.length];
    const pal = f => Object.fromEntries(Array.from({ length: 14 }, (_, i) => ['S' + (84 + i), f(i)]));
    ajout(v, { ...base(v, pick(0), 0, 0) }, 'vide');
    ajout(v, { ...base(v, pick(1), 4500, 2000), ...pal(() => 635), P99: 998 - 220, P81: 1 }, 'palettes au max');
    ajout(v, { ...base(v, pick(2), 3000, 1000), ...pal(i => (i < 4 ? 500 : 0)), P80: 1, R80: 0 }, 'avant');
    ajout(v, { ...base(v, pick(0), 3000, 1000), ...pal(i => (i > 9 ? 600 : 0)), P100: 234, P98: 42 }, 'arrière, COMP 2 au max');
    ajout(v, { ...base(v, pick(1), 5500, 3800), ...pal(i => 100 + i * 20), P99: 500, P100: 100 }, 'carburant fort');
    ajout(v, { ...base(v, pick(2), 2000, 500), P80: 0, R80: 1, P81: 1, ...pal(() => 0), P98: 10 }, 'enfant au cockpit');
    ajout(v, { ...base(v, pick(0), 6000, 1000, [24000, 27000, 26000]), ...pal(() => 700), P99: 1000, P100: 500, P98: 80 }, 'surcharge');
    for (let k = 0; k < 6; k++) {
      const carbu = Math.round(800 + rnd() * 5000);
      ajout(v, { ...base(v, pick(k), carbu, Math.round(rnd() * carbu * 0.8)), ...pal(() => (rnd() < 0.5 ? 0 : Math.floor(rnd() * 635))), P80: rnd() < 0.3 ? 1 : 0, P81: rnd() < 0.5 ? 1 : 0, P98: Math.floor(rnd() * 42), P99: Math.floor(rnd() * 700), P100: Math.floor(rnd() * 200) }, 'aléatoire');
    }
  }

  // ---------------- Combi et Combi + Tank
  for (const v of ['Combi', 'Combi + Tank']) {
    const rnd = alea(v === 'Combi' ? 31 : 32); const av = avionsDe(v); const pick = i => av[i % av.length];
    const rangs = mode => {
      const e = {}; const cap = [1, 2, 4, 4, 4, 4];
      for (let i = 0; i < 6; i++) {
        const r = 84 + i;
        if (mode === 'plein') e['O' + r] = cap[i];
        else if (mode === 'alea') { const a = Math.floor(rnd() * (cap[i] + 1)); e['O' + r] = a; e['P' + r] = Math.floor(rnd() * (cap[i] - a + 1)); if (rnd() < 0.3) e['Q' + r] = Math.floor(rnd() * 60); }
      }
      return e;
    };
    const pal = f => Object.fromEntries(Array.from({ length: 9 }, (_, i) => ['O' + (91 + i), f(i)]));
    ajout(v, { ...base(v, pick(0), 0, 0) }, 'vide');
    ajout(v, { ...base(v, pick(1), 4200, 1800), ...rangs('plein'), ...pal(() => 400), P81: 1 }, 'plein');
    ajout(v, { ...base(v, pick(0), 3000, 1000), ...rangs('alea'), P101: 227, P102: 227, P100: 42 }, 'galleys au max');
    ajout(v, { ...base(v, pick(1), 3500, 1500), ...pal(i => (i > 5 ? 635 : 0)), P103: 778, P104: 0 }, 'arrière, ballmat');
    ajout(v, { ...base(v, pick(0), 5600, 4000), ...rangs('alea'), ...pal(i => 50 * i), P104: 234 }, 'carburant fort');
    ajout(v, { ...base(v, pick(1), 2000, 800), P80: 1, R80: 0, P81: 1, ...rangs('alea') }, 'cockpit + steward');
    ajout(v, { ...base(v, pick(0), 6000, 1500, [24000, 27000, 26000]), ...rangs('plein'), ...pal(() => 700), P103: 1000, P104: 500 }, 'surcharge');
    for (let k = 0; k < 6; k++) {
      const carbu = Math.round(800 + rnd() * 5000);
      ajout(v, { ...base(v, pick(k), carbu, Math.round(rnd() * carbu * 0.8)), ...rangs('alea'), ...pal(() => (rnd() < 0.5 ? 0 : Math.floor(rnd() * 635))), P80: rnd() < 0.3 ? 1 : 0, P81: rnd() < 0.5 ? 1 : 0, P100: Math.floor(rnd() * 42), P101: Math.floor(rnd() * 227), P102: Math.floor(rnd() * 227), P103: Math.floor(rnd() * 700), P104: Math.floor(rnd() * 200) }, 'aléatoire');
    }
  }

  // ---------------- ECA
  {
    const v = 'ECA'; const rnd = alea(41); const av = avionsDe(v); const pick = i => av[i % av.length];
    const rangs = mode => {
      const e = {};
      for (let i = 0; i < 4; i++) {
        const r = 84 + i;
        if (mode === 'plein') e['O' + r] = 4;
        else { const a = Math.floor(rnd() * 5); e['O' + r] = a; e['P' + r] = Math.floor(rnd() * (5 - a)); if (rnd() < 0.3) e['Q' + r] = Math.floor(rnd() * 60); }
      }
      return e;
    };
    const pal = f => Object.fromEntries(Array.from({ length: 3 }, (_, i) => ['O' + (89 + i), f(i)]));
    ajout(v, { ...base(v, pick(0), 0, 0) }, 'vide');
    ajout(v, { ...base(v, pick(1), 4800, 2000), ...rangs('plein'), ...pal(() => 600), P81: 1, P93: 778 }, 'plein');
    ajout(v, { ...base(v, pick(2), 3000, 1000), ...rangs('alea'), P92: 42 }, 'enfants');
    ajout(v, { ...base(v, pick(3), 3500, 1500), ...pal(() => 635), P94: 234 }, 'palettes et COMP 2 au max');
    ajout(v, { ...base(v, pick(4), 5700, 4100), ...rangs('alea'), ...pal(i => 100 * i) }, 'carburant fort');
    ajout(v, { ...base(v, pick(5), 2000, 700), P80: 1, R80: 0, P81: 1, ...rangs('plein') }, 'avant');
    ajout(v, { ...base(v, pick(0), 6000, 1500, [24000, 27000, 26000]), ...rangs('plein'), ...pal(() => 700), P93: 1000, P94: 500 }, 'surcharge');
    for (let k = 0; k < 6; k++) {
      const carbu = Math.round(800 + rnd() * 5000);
      ajout(v, { ...base(v, pick(k), carbu, Math.round(rnd() * carbu * 0.8)), ...rangs('alea'), ...pal(() => (rnd() < 0.5 ? 0 : Math.floor(rnd() * 635))), P80: rnd() < 0.3 ? 1 : 0, P81: rnd() < 0.5 ? 1 : 0, P92: Math.floor(rnd() * 42), P93: Math.floor(rnd() * 700), P94: Math.floor(rnd() * 200) }, 'aléatoire');
    }
  }

  // ---------------- ABE
  {
    const v = 'ABE'; const rnd = alea(51); const av = avionsDe(v); const pick = i => av[i % av.length];
    ajout(v, { ...base(v, pick(0), 0, 0) }, 'vide (MR)');
    ajout(v, { ...base(v, pick(1), 4000, 1500), S85: 6000, P81: 1, P80: 1 }, 'soute pleine, PSC avant');
    ajout(v, { ...base(v, pick(2), 5000, 2000), S85: 4000, P87: 1179, P88: 234 }, 'CPT 3 et CPT 4 au max');
    ajout(v, { ...base(v, pick(3), 3000, 3000), S85: 2000, P86: 42 }, 'soute vidée en vol (étape = carburant)');
    ajout(v, { ...base(v, pick(4), 5800, 4500), S85: 6500, P81: 1, P87: 500 }, 'carburant fort');
    ajout(v, { ...base(v, pick(5), 1500, 500), P80: 0, R80: 1, P81: 1 }, 'enfant au cockpit');
    ajout(v, { ...base(v, pick(6), 6000, 1500, [25000, 29000, 27000]), S85: 11000, P87: 1300, P88: 500, P86: 80 }, 'surcharge');
    for (let k = 0; k < 6; k++) {
      const carbu = Math.round(800 + rnd() * 5000);
      ajout(v, { ...base(v, pick(k + 7), carbu, Math.round(rnd() * carbu * 0.8)), S85: Math.floor(rnd() * 7000), P80: rnd() < 0.3 ? 1 : 0, P81: rnd() < 0.5 ? 1 : 0, P86: Math.floor(rnd() * 42), P87: Math.floor(rnd() * 900), P88: Math.floor(rnd() * 200) }, 'aléatoire');
    }
  }
  return cas;
}

// v1.4 : cas « passagers ET bagages dans le même rang » (colonne B = nombre de bagages × poids),
// 3 par version qui a des rangs passagers. Exemples inventés.
export function genererCasBagages() {
  const cas = [];
  const RANGS = {
    'Pax': { r: Array.from({ length: 16 }, (_, i) => 82 + i), cap: () => 4, co: { P77: 1 }, st: { P78: 1, P79: 1 } },
    'Pax +Tank': { r: Array.from({ length: 16 }, (_, i) => 82 + i), cap: () => 4, co: { R77: 1 }, st: { P78: 1, P79: 0 } },
    'Combi': { r: [84, 85, 86, 87, 88, 89], cap: i => [1, 2, 4, 4, 4, 4][i], co: { P80: 1 }, st: { P81: 1 } },
    'Combi + Tank': { r: [84, 85, 86, 87, 88, 89], cap: i => [1, 2, 4, 4, 4, 4][i], co: { R80: 1 }, st: { P81: 1 } },
    'ECA': { r: [84, 85, 86, 87], cap: () => 4, co: { P80: 1 }, st: { P81: 1 } },
  };
  for (const [v, def] of Object.entries(RANGS)) {
    const rnd = alea(61 + Object.keys(RANGS).indexOf(v)); const av = avionsDe(v); const pick = i => av[(i * 3 + 1) % av.length];
    const rangs = mode => {
      const e = {};
      def.r.forEach((r, i) => {
        const cap = def.cap(i);
        const a = mode === 'plein' ? cap : Math.floor(rnd() * (cap + 1));
        const en = mode === 'plein' ? 0 : Math.floor(rnd() * (cap - a + 1));
        if (a) e['O' + r] = a; if (en) e['P' + r] = en;
        const n = mode === 'plein' ? cap : Math.floor(rnd() * (a + en + 1)); // passagers qui ont un bagage
        const poids = mode === 'lourd' ? 15 + Math.floor(rnd() * 16) : 5 + Math.floor(rnd() * 20);
        if (n && (a + en)) e['Q' + r] = n * poids;
      });
      return e;
    };
    const id = k => `${v.replace(/[^A-Za-z]/g, '')}-bag${k}`;
    cas.push({ id: id(1), version: v, note: 'rangs pleins, 1 bagage par passager', entrees: { ...base(v, pick(0), 4500, 1800), ...def.co, ...def.st, ...rangs('plein') } });
    cas.push({ id: id(2), version: v, note: 'passagers et bagages au hasard', entrees: { ...base(v, pick(1), 3200, 1200), ...def.st, ...rangs('alea') } });
    cas.push({ id: id(3), version: v, note: 'bagages lourds, carburant fort', entrees: { ...base(v, pick(2), 5600, 3900), ...def.co, ...rangs('lourd') } });
  }
  return cas;
}

// Cases de saisie à vider avant chaque cas, par version (cases non protégées du tableur).
export const CASES_SAISIE = (() => {
  const commun = ['W8', 'AC8', 'AI8', 'AI9', 'H13', ...Array.from({ length: 11 }, (_, i) => 'U' + (38 + i))];
  const plage = (cols, r1, r2) => { const o = []; for (let r = r1; r <= r2; r++) for (const c of cols) o.push(c + r); return o; };
  const pax = [...commun, 'P77', 'R77', 'P78', 'P79', ...plage(['O', 'P', 'Q'], 82, 97), 'O98', 'O99', 'O100', 'O101', 'O102'];
  const combi = [...commun, 'P80', 'R80', 'P81', ...plage(['O', 'P', 'Q'], 84, 89), ...plage(['O'], 91, 99), 'P100', 'P101', 'P102', 'P103', 'P104'];
  return {
    'Pax': pax, 'Pax +Tank': pax,
    'Fret': [...commun, 'P80', 'R80', 'P81', ...plage(['S'], 84, 97), 'P98', 'P99', 'P100'],
    'Combi': combi, 'Combi + Tank': combi,
    'ECA': [...commun, 'P80', 'R80', 'P81', ...plage(['O', 'P', 'Q'], 84, 87), 'O89', 'O90', 'O91', 'P92', 'P93', 'P94'],
    'ABE': [...commun, 'P80', 'R80', 'P81', 'S85', 'P86', 'P87', 'P88'],
  };
})();
