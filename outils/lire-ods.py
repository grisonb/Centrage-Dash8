#!/usr/bin/env python3
"""Liste les cases non vides de chaque feuille d'un tableur .ods décompressé.

Usage : python3 outils/lire-ods.py <content.xml> <dossier-sortie>
Écrit un fichier texte par feuille : adresse | formule | valeur | style.
Ne lit que le fichier : aucune protection n'est touchée.
"""
import sys, os, re
import xml.etree.ElementTree as ET

NS = {
    'table': 'urn:oasis:names:tc:opendocument:xmlns:table:1.0',
    'office': 'urn:oasis:names:tc:opendocument:xmlns:office:1.0',
    'text': 'urn:oasis:names:tc:opendocument:xmlns:text:1.0',
}
T = '{%s}' % NS['table']
O = '{%s}' % NS['office']
X = '{%s}' % NS['text']


def col_nom(i):
    s = ''
    i += 1
    while i:
        i, r = divmod(i - 1, 26)
        s = chr(65 + r) + s
    return s


def texte(cell):
    parts = []
    for p in cell.iter(X + 'p'):
        parts.append(''.join(p.itertext()))
    return '\\n'.join(parts)


def main():
    src, out = sys.argv[1], sys.argv[2]
    os.makedirs(out, exist_ok=True)
    feuille = None
    fh = None
    row = 0
    idx = open(os.path.join(out, '_feuilles.txt'), 'w')
    for ev, el in ET.iterparse(src, events=('start', 'end')):
        tag = el.tag
        if ev == 'start' and tag == T + 'table':
            feuille = el.get(T + 'name')
            nomf = re.sub(r'[^A-Za-z0-9+_-]+', '_', feuille)
            fh = open(os.path.join(out, nomf + '.txt'), 'w')
            idx.write(f"{feuille}\tprotegee={el.get(T + 'protected')}\n")
            row = 0
        elif ev == 'end' and tag == T + 'table-row':
            rep = int(el.get(T + 'number-rows-repeated', '1'))
            col = 0
            for c in el:
                if c.tag not in (T + 'table-cell', T + 'covered-table-cell'):
                    continue
                crep = int(c.get(T + 'number-columns-repeated', '1'))
                f = c.get(T + 'formula')
                vt = c.get(O + 'value-type')
                v = c.get(O + 'value')
                if v is None:
                    v = c.get(O + 'boolean-value') or c.get(O + 'date-value') or c.get(O + 'string-value')
                t = texte(c)
                st = c.get(T + 'style-name')
                if f or v is not None or t:
                    for k in range(min(crep, 50)):
                        fh.write(f"{col_nom(col + k)}{row + 1}\t{f or ''}\t{vt or ''}\t{v if v is not None else ''}\t{t}\t{st or ''}\n")
                col += crep
            row += rep
            el.clear()
        elif ev == 'end' and tag == T + 'table':
            fh.close()
            el.clear()
    idx.close()


if __name__ == '__main__':
    main()
