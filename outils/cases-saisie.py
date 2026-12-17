#!/usr/bin/env python3
"""Liste les cases NON protégées (cases de saisie) de chaque feuille protégée, vides comprises.
Usage : python3 outils/cases-saisie.py <content.xml>"""
import sys, re
import xml.etree.ElementTree as ET
src = sys.argv[1]
tete = open(src, encoding='utf-8').read(3_000_000)
libres = set()
for m in re.finditer(r'<style:style style:name="([^"]+)"[^>]*style:family="table-cell"[^>]*>(.*?)</style:style>', tete, re.S):
    if 'style:cell-protect="none"' in m.group(2):
        libres.add(m.group(1))
T = '{urn:oasis:names:tc:opendocument:xmlns:table:1.0}'
def coln(i):
    s=''; i+=1
    while i:
        i,r=divmod(i-1,26); s=chr(65+r)+s
    return s
feuille=None; colstyles=[]; row=0; out=[]
for ev, el in ET.iterparse(src, events=('start','end')):
    if ev=='start' and el.tag==T+'table':
        feuille=el.get(T+'name'); colstyles=[]; row=0; out=[]
    elif ev=='end' and el.tag==T+'table-column':
        n=int(el.get(T+'number-columns-repeated','1'))
        colstyles += [el.get(T+'default-cell-style-name')]*min(n,200)
    elif ev=='end' and el.tag==T+'table-row':
        rep=int(el.get(T+'number-rows-repeated','1')); col=0
        rs = el.get(T+'default-cell-style-name')
        for c in el:
            if c.tag not in (T+'table-cell',T+'covered-table-cell'): continue
            n=int(c.get(T+'number-columns-repeated','1'))
            st=c.get(T+'style-name') or rs
            for k in range(min(n,60)):
                s = st or (colstyles[col+k] if col+k < len(colstyles) else None)
                if s in libres and row < 400 and rep < 5:
                    for rr in range(rep):
                        out.append(f'{coln(col+k)}{row+1+rr}')
            col+=n
        row+=rep; el.clear()
    elif ev=='end' and el.tag==T+'table':
        if out: print('==', feuille, len(out)); print(' '.join(out))
        el.clear()
