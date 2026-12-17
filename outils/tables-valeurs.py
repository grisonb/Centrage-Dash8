#!/usr/bin/env python3
"""Extrait les tables « avion -> valeur » des feuilles « Valeurs … » (sortie de lire-ods.py)
et contrôle chaque chaîne de recherche IF([$Feuille.U4]=[.Bn];[.Cn];[.En+1]).

Usage : python3 outils/tables-valeurs.py <dossier-cases> <sortie.json>
"""
import sys, re, json, os

FEUILLES = ['Valeurs_Pax', 'Valeurs_Pax_+Tank', 'Valeurs_Fret', 'Valeurs_Combi',
            'Valeurs_Combi_+Tank', 'Valeurs_ECA', 'Valeurs_ABE']


def ref(a):
    m = re.match(r'([A-Z]+)(\d+)$', a)
    return m.group(1), int(m.group(2))


def colnum(c):
    n = 0
    for ch in c:
        n = n * 26 + ord(ch) - 64
    return n


def colnom(n):
    s = ''
    while n:
        n, r = divmod(n - 1, 26)
        s = chr(65 + r) + s
    return s


def lire(f):
    cases = {}
    for ligne in open(f):
        p = ligne.rstrip('\n').split('\t')
        a, form, vt, v, t = p[0], p[1], p[2], p[3], p[4]
        if vt == 'float':
            val = float(v)
        elif vt == 'string':
            val = v if v else t
        else:
            val = t
        cases[a] = {'f': form, 'v': val}
    return cases


def main():
    dossier, sortie = sys.argv[1], sys.argv[2]
    res = {}
    anomalies = []
    for feuille in FEUILLES:
        cases = lire(os.path.join(dossier, feuille + '.txt'))
        tables = {}
        for a, c in cases.items():
            if c['v'] != 'MILAN 73':
                continue
            col, row = ref(a)
            cv = colnom(colnum(col) + 1)   # colonne valeur
            cl = colnom(colnum(col) + 3)   # colonne recherche
            # titre : première chaîne au-dessus dans la même colonne (ou décalée)
            titre = None
            for r in range(row - 1, max(row - 6, 0), -1):
                for cc in (col, cv):
                    x = cases.get(f'{cc}{r}')
                    if x and isinstance(x['v'], str) and x['v'] and not x['v'].startswith('MILAN') and not x['f']:
                        titre = x['v']
                        break
                if titre:
                    break
            # début de la table (MILAN 71 ou 73)
            debut = row
            while cases.get(f'{col}{debut - 1}', {}).get('v', '').__str__().startswith('MILAN'):
                debut -= 1
            fin = row
            while str(cases.get(f'{col}{fin + 1}', {}).get('v', '')).startswith('MILAN'):
                fin += 1
            valeurs = {}
            for r in range(debut, fin + 1):
                nom = cases[f'{col}{r}']['v']
                valeurs[nom] = cases.get(f'{cv}{r}', {}).get('v', None)
                # contrôle de la formule de recherche
                fl = cases.get(f'{cl}{r}', {}).get('f', '')
                m = re.match(r"of:=IF\(\[\$'?([^'\.]+)'?\.U4\]=\[\.([A-Z]+)(\d+)\];\[\.([A-Z]+)(\d+)\];\[\.([A-Z]+)(\d+)\]\)$", fl)
                if m:
                    _, c1, r1, c2, r2, c3, r3 = m.groups()
                    ok = (c1 == col and int(r1) == r and c2 == cv and int(r2) == r and c3 == cl and int(r3) == r + 1)
                    if not ok:
                        anomalies.append(f'{feuille} {cl}{r} ({titre}, {nom}) : {fl}')
                    if r == fin:
                        anomalies.append(f'{feuille} {cl}{r} ({titre}, {nom}) : dernière ligne cherche encore plus bas : {fl}')
                else:
                    attendu = f'of:=[.{cv}{r}]'
                    if not (r == fin and fl == attendu):
                        anomalies.append(f'{feuille} {cl}{r} ({titre}, {nom}) : formule inhabituelle : {fl}')
            cle = f'{cl}{debut}'
            tables[cle] = {'titre': titre, 'valeurs': valeurs, 'resultat': cases.get(cle, {}).get('v')}
        res[feuille] = tables
    json.dump(res, open(sortie, 'w'), ensure_ascii=False, indent=1)
    print('\n'.join(anomalies) or 'aucune anomalie')


if __name__ == '__main__':
    main()
