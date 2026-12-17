#!/usr/bin/env python3
"""Génère js/donnees.js à partir des feuilles « Valeurs … » du tableur (sorties de lire-ods.py).

Pour chaque case « Valeurs » utilisée par une feuille de version, on rejoue la chaîne de
recherche du tableur (IF([$Feuille.U4]=[.Bn];[.Cn];[.suivante])) pour chaque indicatif
MILAN 73 à 80 : on obtient exactement la valeur que le tableur utilise, reprise telle quelle.

Usage : python3 outils/generer-donnees.py donnees-privees/cases js/donnees.js donnees-privees/ods
(le 3e argument ajoute les cases « Valeurs » lues par les graphiques d'enveloppe : coins, lignes de masses max)
"""
import sys, os, re, json

FEUILLES_VALEURS = {
    'Valeurs Pax': 'Valeurs_Pax', 'Valeurs Pax +Tank': 'Valeurs_Pax_+Tank', 'Valeurs Fret': 'Valeurs_Fret',
    'Valeurs Combi': 'Valeurs_Combi', 'Valeurs Combi +Tank': 'Valeurs_Combi_+Tank',
    'Valeurs ECA': 'Valeurs_ECA', 'Valeurs ABE': 'Valeurs_ABE',
}
VERSIONS = {'Pax': 'Pax', 'Pax +Tank': 'Pax_+Tank', 'Fret': 'Fret', 'Combi': 'Combi',
            'Combi + Tank': 'Combi_+_Tank', 'ECA': 'ECA', 'ABE': 'ABE'}
AVIONS = [f'MILAN {n}' for n in range(73, 81)]


def lire(dossier, nom):
    d = {}
    for l in open(os.path.join(dossier, nom + '.txt'), encoding='utf-8'):
        p = l.rstrip('\n').split('\t')
        a, f, vt, v, t = p[:5]
        if vt == 'float':
            val = float(v)
            if val == int(val):
                val = int(val)
        elif vt == 'string':
            val = v if v else t
        else:
            val = t if t else None
        d[a] = (f, val)
    return d


def evaluer(cases, adr, u4, prof=0):
    if prof > 200:
        raise RuntimeError('boucle')
    if adr not in cases:
        return 0  # case vide
    f, val = cases[adr]
    if not f:
        return val if val is not None else 0
    m = re.match(r"of:=IF\(\[\$'?[^\]]+?'?\.U4\](=|<>)\[\.([A-Z]+\d+)\];\[\.([A-Z]+\d+)\];\[\.([A-Z]+\d+)\]\)$", f)
    if m:
        op, cle, oui, non = m.groups()
        nomcase = cases.get(cle, (None, None))[1]
        egal = str(nomcase).strip().lower() == u4.lower()
        cond = egal if op == '=' else not egal
        return evaluer(cases, oui if cond else non, u4, prof + 1)
    m = re.match(r"of:=\+?\[\.([A-Z]+\d+)\]$", f)
    if m:
        return evaluer(cases, m.group(1), u4, prof + 1)
    raise RuntimeError(f'formule non gérée {adr}: {f}')


def main():
    dossier, sortie = sys.argv[1], sys.argv[2]
    valeurs = {k: lire(dossier, v) for k, v in FEUILLES_VALEURS.items()}
    # cases « Valeurs » utilisées par chaque feuille de version
    utilisees = {}
    for vnom, fich in VERSIONS.items():
        txt = open(os.path.join(dossier, fich + '.txt'), encoding='utf-8').read()
        for m in re.finditer(r"\$'(Valeurs[^']+)'\.([A-Z]+\d+)", txt):
            utilisees.setdefault(m.group(1), set()).add(m.group(2))
    # cases lues par les graphiques (sauf le point sans carburant, calculé par le moteur)
    if len(sys.argv) > 3:
        ods = sys.argv[3]
        for d in sorted(os.listdir(ods)):
            fc = os.path.join(ods, d, 'content.xml')
            if not d.startswith('Object') or not os.path.exists(fc):
                continue
            txt = open(fc, encoding='utf-8').read().replace('&apos;', "'")
            for m in re.finditer(r"'(Valeurs[^']+)'\.\$?([A-Z]+)\$?(\d+)(?::'[^']+'\.\$?([A-Z]+)\$?(\d+))?", txt):
                fv = m.group(1)
                a1 = (m.group(2), int(m.group(3)))
                a2 = (m.group(4), int(m.group(5))) if m.group(4) else a1
                cols = [a1[0]] if a1[0] == a2[0] else [a1[0], a2[0]]
                for col in cols:
                    for r in range(a1[1], a2[1] + 1):
                        adr = f'{col}{r}'
                        try:
                            evaluer(valeurs[fv], adr, 'MILAN 80')
                        except RuntimeError:
                            continue  # point sans carburant : calculé par le moteur
                        utilisees.setdefault(fv, set()).add(adr)
    res = {}
    for fv, adrs in sorted(utilisees.items()):
        res[fv] = {}
        for adr in sorted(adrs, key=lambda a: (len(a), a)):
            res[fv][adr] = {av: evaluer(valeurs[fv], adr, av) for av in AVIONS}
    # titres des tables, pour la lisibilité
    titres = {}
    for fv, adrs in res.items():
        for adr in adrs:
            col, row = re.match(r'([A-Z]+)(\d+)', adr).groups()
            # le titre est 2 lignes au-dessus de la table (colonne 3 à gauche)
            n = 0
            for c in range(len(col)):
                n = n * 26 + ord(col[c]) - 64
            ct = ''
            k = n - 3
            while k:
                k, r = divmod(k - 1, 26)
                ct = chr(65 + r) + ct
            for dr in (2, 3, 1, 4):
                t = valeurs[fv].get(f'{ct}{int(row) - dr}', (None, None))[1]
                if isinstance(t, str) and t and not t.startswith('MILAN'):
                    titres[f'{fv}!{adr}'] = t
                    break
    with open(sortie, 'w', encoding='utf-8') as fh:
        fh.write('// Fichier généré par outils/generer-donnees.py à partir du tableur « LFKB-LFOE rev 34 » (Rév 34 – 02 juin 2026).\n')
        fh.write('// Ne pas modifier à la main. Valeurs utilisées par le tableur pour chaque indicatif, chaîne de recherche rejouée\n')
        fh.write('// (une valeur texte comme « X » ou « xxxx » signifie : pas de valeur pour cet avion dans cette version).\n')
        fh.write('export const VALEURS = ' + json.dumps(res, ensure_ascii=False, indent=1) + ';\n')
        fh.write('export const TITRES = ' + json.dumps(titres, ensure_ascii=False, indent=1) + ';\n')
    print('ok', {k: len(v) for k, v in res.items()})


if __name__ == '__main__':
    main()
