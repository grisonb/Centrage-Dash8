#!/usr/bin/env python3
"""Extrait la mise en page d'impression des 7 feuilles de version du tableur, pour les redessiner à l'identique.

Garde : largeurs de colonnes, hauteurs de lignes, sauts de page, cases fusionnées, styles (bordures, fonds,
polices, alignements, formats de nombre), libellés fixes, formules (pour savoir quoi afficher), mises en
forme conditionnelles, dessins (zones de texte, lignes, flèches), emplacement des images et des graphiques.
Ne garde JAMAIS une valeur saisie ni une valeur calculée : les cases de saisie et les résultats sont vides
dans le modèle, l'appli les remplit avec le centrage en cours.

Usage : python3 outils/extraire-impression.py donnees-privees/ods js/modele-impression.js
"""
import sys, os, re, json
import xml.etree.ElementTree as ET

NS = {
    'table': 'urn:oasis:names:tc:opendocument:xmlns:table:1.0',
    'office': 'urn:oasis:names:tc:opendocument:xmlns:office:1.0',
    'text': 'urn:oasis:names:tc:opendocument:xmlns:text:1.0',
    'style': 'urn:oasis:names:tc:opendocument:xmlns:style:1.0',
    'fo': 'urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0',
    'draw': 'urn:oasis:names:tc:opendocument:xmlns:drawing:1.0',
    'svg': 'urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0',
    'number': 'urn:oasis:names:tc:opendocument:xmlns:datastyle:1.0',
    'xlink': 'http://www.w3.org/1999/xlink',
    'calcext': 'urn:org:documentfoundation:names:experimental:calc:xmlns:calcext:1.0',
    'loext': 'urn:org:documentfoundation:names:experimental:office:xmlns:loext:1.0',
    'chart': 'urn:oasis:names:tc:opendocument:xmlns:chart:1.0',
}
def q(p):
    a, b = p.split(':')
    return '{%s}%s' % (NS[a], b)

VERSIONS = ['Pax', 'Pax +Tank', 'Fret', 'Combi', 'Combi + Tank', 'ECA', 'ABE']
NB_COLS = 40  # A à AN


def cm(v):
    if v is None:
        return None
    m = re.match(r'(-?[\d.]+)(cm|mm|in|pt)$', v)
    if not m:
        return None
    x = float(m.group(1)); u = m.group(2)
    return round({'cm': x, 'mm': x / 10, 'in': x * 2.54, 'pt': x * 2.54 / 72}[u], 4)


def pt(v):
    m = re.match(r'([\d.]+)pt$', v or '')
    return float(m.group(1)) if m else None


def col_index(lettres):
    n = 0
    for ch in lettres:
        n = n * 26 + ord(ch) - 64
    return n - 1


def coln(i):
    s = ''; i += 1
    while i:
        i, r = divmod(i - 1, 26); s = chr(65 + r) + s
    return s


def lire_styles(racine_styles, racine_auto):
    """Styles de cellule, de texte, de paragraphe, graphiques, colonnes, lignes, formats de nombre."""
    st = {'cell': {}, 'text': {}, 'para': {}, 'graphic': {}, 'col': {}, 'row': {}, 'num': {}, 'table': {}}
    for racine in (racine_styles, racine_auto):
        for el in racine.iter():
            if el.tag in (q('number:number-style'), q('number:percentage-style'), q('number:date-style'), q('number:text-style'), q('number:currency-style')):
                nom = el.get(q('style:name'))
                n = el.find(q('number:number'))
                info = {'type': el.tag.split('}')[1]}
                if n is not None and n.get(q('number:decimal-places')) is None and el.tag == q('number:number-style'):
                    info = {'type': 'standard'}  # format « Standard » : décimales selon la largeur de la case
                elif n is not None:
                    info['dec'] = int(n.get(q('number:decimal-places'), '0'))
                    info['groupe'] = n.get(q('number:grouping')) == 'true'
                txt = ''.join((t.text or '') for t in el.findall(q('number:text')))
                if txt:
                    info['suffixe'] = txt
                st['num'][nom] = info
            if el.tag != q('style:style'):
                continue
            nom = el.get(q('style:name')); fam = el.get(q('style:family'))
            d = {'parent': el.get(q('style:parent-style-name')), 'num': el.get(q('style:data-style-name')),
                 'master-page-name': el.get(q('style:master-page-name'))}
            for p in el:
                for k, v in p.attrib.items():
                    d[k.split('}')[1] if '}' in k else k] = v
            if fam == 'table-cell':
                st['cell'][nom] = d
            elif fam == 'text':
                st['text'][nom] = d
            elif fam == 'paragraph':
                st['para'][nom] = d
            elif fam == 'graphic':
                st['graphic'][nom] = d
            elif fam == 'table-column':
                st['col'][nom] = d
            elif fam == 'table-row':
                st['row'][nom] = d
            elif fam == 'table':
                st['table'][nom] = d
    return st


def style_cellule(st, nom):
    """Style de cellule résolu (avec le parent « Default »)."""
    d = {}
    chaine = []
    n = nom
    while n and n in st['cell'] and n not in chaine:
        chaine.append(n); n = st['cell'][n].get('parent')
    for n in reversed(chaine):
        niv = {k: v for k, v in st['cell'][n].items() if v is not None}
        # une couleur explicite à ce niveau annule « couleur automatique » héritée du parent
        if 'color' in niv and 'use-window-font-color' not in niv:
            d.pop('use-window-font-color', None)
        d.update(niv)
    out = {}
    def bord(v):
        if not v or v == 'none':
            return None
        m = re.match(r'([\d.]+)(pt|cm|mm) (\w+) (#[0-9a-fA-F]{6})', v)
        if not m:
            return None
        w = float(m.group(1)) * ({'pt': 1, 'cm': 72 / 2.54, 'mm': 72 / 25.4}[m.group(2)])
        return [round(w, 3), m.group(3), m.group(4)]
    b = {}
    for cote, cle in (('h', 'border-top'), ('b', 'border-bottom'), ('g', 'border-left'), ('d', 'border-right')):
        v = d.get(cle, d.get('border'))
        if bord(v):
            b[cote] = bord(v)
    if b: out['bord'] = b
    if d.get('background-color') and d['background-color'] != 'transparent':
        out['fond'] = d['background-color']
    taille = pt(d.get('font-size')) or 10
    out['taille'] = taille
    if d.get('font-weight') == 'bold': out['gras'] = 1
    if d.get('font-style') == 'italic': out['ital'] = 1
    if d.get('text-underline-style') not in (None, 'none'): out['soul'] = 1
    if d.get('color') and d.get('use-window-font-color') != 'true': out['coul'] = d['color']
    al = d.get('text-align')
    if d.get('text-align-source') == 'value-type' or not al:
        al = None
    out['al'] = {'start': 'g', 'left': 'g', 'center': 'c', 'end': 'd', 'right': 'd', 'justify': 'g'}.get(al, None)
    out['va'] = {'top': 'h', 'middle': 'm', 'bottom': 'b', 'automatic': 'b'}.get(d.get('vertical-align'), 'b')
    if d.get('wrap-option') == 'wrap': out['retour'] = 1
    if d.get('shrink-to-fit') == 'true': out['reduire'] = 1
    if d.get('rotation-angle') not in (None, '0'): out['rot'] = int(d['rotation-angle'])
    out['pad'] = cm(d.get('padding')) or 0.071
    if d.get('margin-left') and cm(d.get('margin-left')): out['retrait'] = cm(d['margin-left'])
    if d.get('cell-protect') == 'none': out['libre'] = 1
    if d.get('num') and d['num'] in st['num']:
        out['nf'] = st['num'][d['num']]
    fam = d.get('font-name') or 'Arial'
    out['police'] = fam
    return out


def texte_riche(el, st, base_taille=None):
    """Paragraphes et morceaux de texte (avec la taille/gras/couleur des morceaux)."""
    paras = []
    for p in el.findall(q('text:p')):
        morceaux = []
        def ajoute(txt, sty):
            if not txt:
                return
            m = {'t': txt}
            if sty and sty in st['text']:
                s = st['text'][sty]
                if s.get('font-size'): m['taille'] = pt(s['font-size'])
                if s.get('font-weight'): m['gras'] = 1 if s['font-weight'] == 'bold' else 0
                if s.get('color') and s.get('use-window-font-color') != 'true': m['coul'] = s['color']
                if s.get('font-style') == 'italic': m['ital'] = 1
                if s.get('text-underline-style') not in (None, 'none'): m['soul'] = 1
            morceaux.append(m)
        def parcours(node, sty):
            ajoute(node.text, sty)
            for ch in node:
                if ch.tag == q('text:span'):
                    parcours(ch, ch.get(q('text:style-name')) or sty)
                elif ch.tag == q('text:s'):
                    ajoute(' ' * int(ch.get(q('text:c'), '1')), sty)
                elif ch.tag == q('text:tab'):
                    ajoute('    ', sty)
                elif ch.tag == q('text:line-break'):
                    ajoute('\n', sty)
                else:
                    parcours(ch, sty)
                ajoute(ch.tail, sty)
        parcours(p, None)
        paras.append(morceaux)
    return paras


def style_graphique(st, nom, nomp=None):
    d = dict(st['graphic'].get(nom, {}))
    out = {}
    if d.get('stroke') not in (None, 'none'):
        out['trait'] = d.get('stroke-color', '#000000'); out['ep'] = cm(d.get('stroke-width')) or 0.0
        if d.get('stroke') == 'dash': out['tirets'] = 1
    if d.get('fill') == 'solid':
        out['fond'] = d.get('fill-color', '#ffffff')
    out['va'] = {'top': 'h', 'middle': 'm', 'bottom': 'b'}.get(d.get('textarea-vertical-align'), 'h')
    out['pad'] = [cm(d.get('padding-top')) or 0, cm(d.get('padding-right')) or 0, cm(d.get('padding-bottom')) or 0, cm(d.get('padding-left')) or 0]
    al = d.get('text-align')
    if nomp and nomp in st['para']:
        al = st['para'][nomp].get('text-align', al)
    out['al'] = {'start': 'g', 'left': 'g', 'center': 'c', 'end': 'd', 'right': 'd'}.get(al, 'g')
    if d.get('marker-end'): out['fleche_fin'] = d['marker-end']
    if d.get('marker-start'): out['fleche_debut'] = d['marker-start']
    if d.get('writing-mode') == 'tb-rl': out['vertical'] = 1
    return out


def dessin(el, st, r, c):
    tag = el.tag.split('}')[1]
    g = lambda a: el.get(q(a))
    d = {'r': r, 'c': c, 'z': int(g('draw:z-index') or 0), 'nom': g('draw:name')}
    tr = g('draw:transform')
    if tr: d['transform'] = tr
    if tag == 'line':
        d.update(type='ligne', x1=cm(g('svg:x1')), y1=cm(g('svg:y1')), x2=cm(g('svg:x2')), y2=cm(g('svg:y2')))
        d['style'] = style_graphique(st, g('draw:style-name'))
        return d
    d.update(x=cm(g('svg:x')), y=cm(g('svg:y')), l=cm(g('svg:width')), h=cm(g('svg:height')))
    if tag == 'frame':
        im = el.find(q('draw:image'))
        ob = el.find(q('draw:object'))
        # un graphique a aussi une image de remplacement : l'objet passe en premier
        if ob is not None:
            d.update(type='graphique', objet=ob.get(q('xlink:href')).lstrip('./'))
        elif im is not None:
            d.update(type='image', image=os.path.basename(im.get(q('xlink:href'))))
        else:
            d['type'] = 'cadre'
        return d
    if tag == 'custom-shape':
        geo = el.find(q('draw:enhanced-geometry'))
        d['type'] = 'forme'
        d['forme'] = geo.get(q('draw:type')) if geo is not None else 'rect'
        if geo is not None and geo.get(q('draw:mirror-horizontal')) == 'true': d['miroir'] = 1
        d['style'] = style_graphique(st, g('draw:style-name'), g('draw:text-style-name'))
        d['texte'] = texte_riche(el, st)
        # alignement de paragraphe des textes
        p = el.find(q('text:p'))
        if p is not None and p.get(q('text:style-name')) in st['para']:
            al = st['para'][p.get(q('text:style-name'))].get('text-align')
            if al: d['style']['al'] = {'start': 'g', 'left': 'g', 'center': 'c', 'end': 'd', 'right': 'd'}.get(al, 'g')
        return d
    return None


def lire_graphique(src, objet):
    """Décrit un graphique (nuage de points) : zone de tracé, axes, titres et séries, avec leurs styles."""
    base = os.path.join(src, objet)
    ct = ET.parse(os.path.join(base, 'content.xml')).getroot()
    sty = ET.parse(os.path.join(base, 'styles.xml')).getroot()
    tirets = {}
    for d in sty.iter(q('draw:stroke-dash')):
        tirets[d.get(q('draw:name'))] = {'n1': int(d.get(q('draw:dots1')) or 0), 'l1': cm(d.get(q('draw:dots1-length'))),
                                         'n2': int(d.get(q('draw:dots2')) or 0), 'l2': cm(d.get(q('draw:dots2-length'))),
                                         'esp': cm(d.get(q('draw:distance')))}
    styles = {}
    for s_ in ct.iter(q('style:style')):
        d = {}
        for sous in s_:
            for k, v in sous.attrib.items():
                d[k.split('}')[1]] = v
        styles[s_.get(q('style:name'))] = d
    def txt(st_):
        r = {}
        if 'font-size' in st_: r['taille'] = float(st_['font-size'].replace('pt', ''))
        if st_.get('font-weight') == 'bold': r['gras'] = 1
        if 'color' in st_: r['coul'] = st_['color']
        return r
    def refs(adr):
        out = []
        motif = r"(?:'([^']+)'|([^.' ]+))\.\$?([A-Z]+)\$?(\d+)(?::(?:'[^']+'|[^.' ]+)\.\$?([A-Z]+)\$?(\d+))?"
        for m in re.finditer(motif, adr.replace('&apos;', "'")):
            f = m.group(1) or m.group(2)
            c1, r1 = col_index(m.group(3)), int(m.group(4))
            c2, r2 = (col_index(m.group(5)), int(m.group(6))) if m.group(5) else (c1, r1)
            for rr in range(r1, r2 + 1):
                for cc in range(c1, c2 + 1):
                    out.append(f + '!' + coln(cc) + str(rr))
        return out
    ch = ct.find('.//' + q('chart:chart'))
    g = {'l': cm(ch.get(q('svg:width'))), 'h': cm(ch.get(q('svg:height')))}
    st1 = styles.get(ch.get(q('chart:style-name')), {})
    g['cadre'] = st1.get('stroke', 'none') != 'none'
    pa = ch.find(q('chart:plot-area'))
    cr = pa.find(q('chart:coordinate-region'))
    g['zone'] = [cm(cr.get(q('svg:x'))), cm(cr.get(q('svg:y'))), cm(cr.get(q('svg:width'))), cm(cr.get(q('svg:height')))]
    g['axes'] = {}
    g['titres'] = []
    for ax in pa.findall(q('chart:axis')):
        a = styles[ax.get(q('chart:style-name'))]
        g['axes'][ax.get(q('chart:dimension'))] = {
            'min': float(a['minimum']), 'max': float(a['maximum']),
            'pas': float(a['interval-major']) if 'interval-major' in a else None,
            'grille': ax.find(q('chart:grid')) is not None, **txt(a)}
        t = ax.find(q('chart:title'))
        if t is not None:
            ts = styles.get(t.get(q('chart:style-name')), {})
            sp = t.find('.//' + q('text:span'))
            tt = {'x': cm(t.get(q('svg:x'))), 'y': cm(t.get(q('svg:y'))), 'rot': float(ts.get('rotation-angle', 0)),
                  'texte': ''.join(t.itertext())}
            if sp is not None: tt.update(txt(styles.get(sp.get(q('text:style-name')), {})))
            g['titres'].append(tt)
    def serie_style(a):
        d = {'symbole': a.get('symbol-name') if a.get('symbol-type') == 'named-symbol' else None,
             'tailleSymb': cm(a.get('symbol-width')) if a.get('symbol-width') else None,
             'trait': a.get('stroke', 'solid'), 'coulTrait': a.get('stroke-color'), 'epTrait': cm(a.get('stroke-width')) if a.get('stroke-width') else None,
             'remplissage': a.get('fill-color')}
        if a.get('stroke') == 'dash': d['tirets'] = tirets.get(a.get('stroke-dash'))
        d['etiq'] = {'nombre': a.get('data-label-number', 'none') != 'none', 'texte': a.get('data-label-text') == 'true',
                     'pos': a.get('label-position'), **txt(a)}
        return {k: v for k, v in d.items() if v is not None}
    g['series'] = []
    for se in pa.findall(q('chart:series')):
        a = styles[se.get(q('chart:style-name'))]
        dom = se.find(q('chart:domain'))
        sd = {'y': refs(se.get(q('chart:values-cell-range-address'))), 'x': refs(dom.get(q('table:cell-range-address'))), **serie_style(a)}
        pts = []
        for dp in se.findall(q('chart:data-point')):
            n = int(dp.get(q('chart:repeated'), '1'))
            sn = dp.get(q('chart:style-name'))
            for _ in range(n):
                pts.append(styles.get(sn, {}) if sn else None)
        # surcharges de point (couleur de texte, symbole)
        surch = []
        for i, p_ in enumerate(pts):
            if p_:
                o = {}
                if 'color' in p_: o['coulEtiq'] = p_['color']
                if p_.get('symbol-name'): o['symbole'] = p_['symbol-name']
                surch.append([i, o])
        if surch: sd['points'] = surch
        g['series'].append(sd)
    w = pa.find(q('chart:wall'))
    if w is not None:
        a = styles.get(w.get(q('chart:style-name')), {})
        g['mur'] = {'fond': a.get('fill-color'), 'trait': a.get('stroke-color'), 'ep': cm(a.get('stroke-width')) if a.get('stroke-width') else None}
    return g


def main():
    src, sortie = sys.argv[1], sys.argv[2]
    rs = ET.parse(os.path.join(src, 'styles.xml')).getroot()
    # styles automatiques de content.xml : lus en flux
    auto = None
    for ev, el in ET.iterparse(os.path.join(src, 'content.xml'), events=('end',)):
        if el.tag == q('office:automatic-styles'):
            auto = el
            break
    st = lire_styles(rs, auto)
    # mise en page des pages
    pages = {}
    for pl in rs.iter(q('style:page-layout')):
        p = pl.find(q('style:page-layout-properties'))
        a = {k.split('}')[1]: v for k, v in p.attrib.items()}
        hs = pl.find(q('style:header-style')); fs = pl.find(q('style:footer-style'))
        def hf(x):
            if x is None: return 0
            pp = x.find(q('style:header-footer-properties'))
            if pp is None: return 0
            return (cm(pp.get(q('fo:min-height'))) or 0) + (cm(pp.get(q('fo:margin-top'))) or 0) + (cm(pp.get(q('fo:margin-bottom'))) or 0)
        pages[pl.get(q('style:name'))] = {
            'largeur': cm(a.get('page-width')) or 21.0, 'hauteur': cm(a.get('page-height')) or 29.7,
            'marges': [cm(a.get('margin-top')) or 0, cm(a.get('margin-right')) or 0, cm(a.get('margin-bottom')) or 0, cm(a.get('margin-left')) or 0],
            'echelle': a.get('scale-to'), 'ajusterX': a.get('scale-to-X'), 'ajusterY': a.get('scale-to-Y'),
            'centrage': a.get('table-centering'), 'entete': hf(hs), 'pied': hf(fs),
        }
    maitres = {m.get(q('style:name')): m.get(q('style:page-layout-name')) for m in rs.iter(q('style:master-page'))}
    # en-têtes / pieds affichés ?
    for m in rs.iter(q('style:master-page')):
        h = m.find(q('style:header')); f = m.find(q('style:footer'))
        lay = pages[maitres[m.get(q('style:name'))]]
        lay.setdefault('maitres', {})[m.get(q('style:name'))] = {
            'entete': h is not None and h.get(q('style:display')) != 'false',
            'pied': f is not None and f.get(q('style:display')) != 'false'}

    modele = {}
    feuille = None
    for ev, el in ET.iterparse(os.path.join(src, 'content.xml'), events=('start', 'end')):
        if ev == 'start' and el.tag == q('table:table'):
            nom = el.get(q('table:name'))
            feuille = nom if nom in VERSIONS else None
            if feuille:
                ts = st['table'][el.get(q('table:style-name'))]
                mp = ts.get('master-page-name')
                pr = el.get(q('table:print-ranges'))
                m = re.search(r'\.\$?([A-Z]+)\$?(\d+)$', pr)
                dern = int(m.group(2))
                cur = {'cols': [], 'lignes': [], 'cases': [], 'dessins': [], 'mfc': [], 'derniereLigne': dern,
                       'page': {k: v for k, v in pages[maitres[mp]].items() if k != 'maitres'},
                       'enteteActif': pages[maitres[mp]]['maitres'][mp]}
                row = 0
            continue
        if not feuille:
            if ev == 'end' and el.tag == q('table:table'):
                el.clear()
            continue
        if ev == 'end' and el.tag == q('table:table-column'):
            n = int(el.get(q('table:number-columns-repeated'), '1'))
            cs = st['col'].get(el.get(q('table:style-name')), {})
            for _ in range(min(n, NB_COLS - len(cur['cols']))):
                cur['cols'].append({'l': cm(cs.get('column-width')), 'cache': el.get(q('table:visibility')) == 'collapse',
                                    'saut': cs.get('break-before') == 'page', 'defaut': el.get(q('table:default-cell-style-name'))})
        elif ev == 'end' and el.tag == q('table:table-row'):
            rep = int(el.get(q('table:number-rows-repeated'), '1'))
            rst = st['row'].get(el.get(q('table:style-name')), {})
            for k in range(rep):
                if row + k >= dern:
                    break
                cur['lignes'].append({'h': cm(rst.get('row-height')), 'cache': el.get(q('table:visibility')) in ('collapse', 'filter'),
                                      'saut': rst.get('break-before') == 'page' and k == 0})
            if row < dern:
                col = 0
                defrow = el.get(q('table:default-cell-style-name'))
                for c in el:
                    if c.tag not in (q('table:table-cell'), q('table:covered-table-cell')):
                        continue
                    n = int(c.get(q('table:number-columns-repeated'), '1'))
                    if col < NB_COLS:
                        sty = c.get(q('table:style-name')) or defrow or (cur['cols'][col]['defaut'] if col < len(cur['cols']) else None)
                        for dch in c:
                            if dch.tag in (q('draw:frame'), q('draw:custom-shape'), q('draw:line')):
                                dd = dessin(dch, st, row, col)
                                if dd: cur['dessins'].append(dd)
                            elif dch.tag == q('draw:g'):
                                for sub in dch:
                                    dd = dessin(sub, st, row, col)
                                    if dd: dd['groupe'] = 1; cur['dessins'].append(dd)
                        if c.tag == q('table:table-cell'):
                            f = c.get(q('table:formula'))
                            paras = texte_riche(c, st)
                            vt = c.get(q('office:value-type'))
                            sc = style_cellule(st, sty) if sty else {}
                            for k in range(min(n, NB_COLS - col)):
                                case = {'r': row, 'c': col + k, 'a': f'{coln(col + k)}{row + 1}'}
                                rsp = int(c.get(q('table:number-rows-spanned'), '1')); csp = int(c.get(q('table:number-columns-spanned'), '1'))
                                if rsp > 1: case['rs'] = min(rsp, dern - row)
                                if csp > 1: case['cs'] = csp
                                if sty: case['s'] = sty
                                if f:
                                    case['f'] = f[3:] if f.startswith('of:') else f
                                elif sc.get('libre'):
                                    case['saisie'] = 1
                                    # Valeurs fixes du tableur qui s'impriment (reprises telles quelles)
                                    txt = ''.join(m['t'] for p in paras for m in p)
                                    if re.fullmatch(r'MILAN \d\d', txt) and row >= 60:
                                        case['fixe'] = txt
                                    elif txt in ('Pend', 'Pend ') and row < 60:
                                        case['fixe'] = txt
                                elif paras and any(m['t'].strip() for p in paras for m in p):
                                    if vt in ('float', 'percentage') and not paras[0][0].get('taille'):
                                        case['nombre'] = float(c.get(q('office:value')))
                                    case['texte'] = paras
                                if len(case) > 3 or sty:
                                    cur['cases'].append(case)
                    col += n
            row += rep
            el.clear()
        elif ev == 'end' and el.tag == q('calcext:conditional-format'):
            cible = el.get(q('calcext:target-range-address'))
            conds = []
            for cd in el.findall(q('calcext:condition')):
                conds.append({'v': cd.get(q('calcext:value')), 'base': cd.get(q('calcext:base-cell-address')).split('.')[-1].replace('$', '')})
            plages = []
            for pz in re.findall(r"(?:'[^']+'|[\w]+)\.\$?([A-Z]+)\$?(\d+)(?::(?:'[^']+'|[\w]+)?\.?\$?([A-Z]+)\$?(\d+))?", cible.replace('&apos;', "'")):
                plages.append([pz[0] + pz[1], (pz[2] + pz[3]) if pz[2] else pz[0] + pz[1]])
            cur['mfc'].append({'plages': plages, 'conds': conds})
        elif ev == 'end' and el.tag == q('table:table'):
            # styles utilisés
            modele[feuille] = cur
            feuille = None
            el.clear()
    # ne garder que les cases qui impriment quelque chose
    cache_st = {}
    def visible(case):
        if any(k in case for k in ('f', 'saisie', 'texte', 'fixe')):
            return True
        n = case.get('s')
        if n not in cache_st:
            sc = style_cellule(st, n) if n else {}
            cache_st[n] = bool(sc.get('bord') or sc.get('fond'))
        return cache_st[n]
    for v in modele.values():
        v['cases'] = [c for c in v['cases'] if visible(c) and c['c'] > 0 or (c['c'] == 0 and visible(c) and not c.get('rs', 0) > 1000)]
        for c in v['cases']:
            for k in ('r', 'c'):
                pass
    graphiques = {}
    for v in modele.values():
        for d in v['dessins']:
            if d.get('type') == 'graphique' and d['objet'] not in graphiques:
                graphiques[d['objet']] = lire_graphique(src, d['objet'])
    # table des styles de cellule utilisés
    utilises = set()
    for v in modele.values():
        for case in v['cases']:
            if case.get('s'): utilises.add(case['s'])
    styles = {n: style_cellule(st, n) for n in sorted(utilises)}
    # contrôle : aucun trigramme ou chargement réel dans le modèle
    brut = json.dumps(modele, ensure_ascii=False)
    # trigrammes à rechercher : fichier privé (un par ligne), jamais dans le dépôt
    f_tri = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'donnees-privees', 'trigrammes.txt')
    interdits = [l.strip() for l in open(f_tri, encoding='utf-8') if l.strip()] if os.path.exists(f_tri) else []
    if not interdits:
        print('ATTENTION : donnees-privees/trigrammes.txt absent, contrôle des trigrammes non fait')
    for interdit in interdits:
        if re.search(r'\b%s\b' % interdit, brut):
            raise SystemExit('ARRÊT : trigramme trouvé dans le modèle : ' + interdit)
    with open(sortie, 'w', encoding='utf-8') as fh:
        fh.write('// Fichier généré par outils/extraire-impression.py : mise en page d\'impression du tableur Rév 34.\n')
        fh.write('// Aucune valeur saisie ni calculée : seulement la géométrie, les styles et les libellés fixes.\n')
        fh.write('export const STYLES = ' + json.dumps(styles, ensure_ascii=False, separators=(',', ':')) + ';\n')
        fh.write('export const GRAPHIQUES = ' + json.dumps(graphiques, ensure_ascii=False, separators=(',', ':')) + ';\n')
        fh.write('export const FEUILLES = ' + json.dumps(modele, ensure_ascii=False, separators=(',', ':')) + ';\n')
    for k, v in modele.items():
        print(k, 'cases', len(v['cases']), 'dessins', len(v['dessins']), 'mfc', len(v['mfc']), 'lignes', len(v['lignes']),
              'sauts', [i + 1 for i, l in enumerate(v['lignes']) if l['saut']], 'page', v['page'], v['enteteActif'])


if __name__ == '__main__':
    main()
