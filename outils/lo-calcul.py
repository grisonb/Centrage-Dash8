# Script pour le Python de LibreOffice (Windows) : fait recalculer une COPIE du tableur.
# Il remplit uniquement les cases de saisie non protégées (aucune protection n'est levée),
# recalcule, puis relit toutes les cases à formule de la feuille de version et de sa feuille « Valeurs ».
# Usage : python.exe lo-calcul.py <dossier> ; le dossier contient rev34.ods et cas.json, il reçoit attendus.json.
# Option : exporter.json ({ "cas": id, "pdf": nom }) pour exporter une version en PDF après remplissage.
import sys, os, json, time, subprocess
import uno
from com.sun.star.beans import PropertyValue

dossier = sys.argv[1]
SOFFICE = r'C:\Program Files\LibreOffice\program\soffice.exe'
TUBE = 'centrage8_%d' % os.getpid()
profil = 'file:///' + os.path.join(dossier, 'profil').replace('\\', '/')
proc = subprocess.Popen([SOFFICE, '--headless', '--invisible', '--norestore', '--nologo', '--nodefault',
                         '-env:UserInstallation=' + profil, '--accept=pipe,name=%s;urp;' % TUBE])

local = uno.getComponentContext()
resolver = local.ServiceManager.createInstanceWithContext('com.sun.star.bridge.UnoUrlResolver', local)
ctx = None
for _ in range(120):
    try:
        ctx = resolver.resolve('uno:pipe,name=%s;urp;StarOffice.ComponentContext' % TUBE)
        break
    except Exception:
        time.sleep(0.5)
if ctx is None:
    print('ERREUR : LibreOffice ne répond pas'); proc.kill(); sys.exit(2)
smgr = ctx.ServiceManager
desktop = smgr.createInstanceWithContext('com.sun.star.frame.Desktop', ctx)


def prop(n, v):
    p = PropertyValue(); p.Name = n; p.Value = v; return p


def url(chemin):
    return 'file:///' + chemin.replace('\\', '/')


VALEURS = {'Pax': 'Valeurs Pax', 'Pax +Tank': 'Valeurs Pax +Tank', 'Fret': 'Valeurs Fret', 'Combi': 'Valeurs Combi',
           'Combi + Tank': 'Valeurs Combi +Tank', 'ECA': 'Valeurs ECA', 'ABE': 'Valeurs ABE'}


def colnom(i):
    s = ''; i += 1
    while i:
        i, r = divmod(i - 1, 26); s = chr(65 + r) + s
    return s


def lire_formules(feuille, nl=260, nc=45):
    plage = feuille.getCellRangeByPosition(0, 0, nc - 1, nl - 1)
    f = plage.getFormulaArray()
    out = []
    for r in range(nl):
        for c in range(nc):
            if f[r][c].startswith('='):
                out.append((r, c))
    return out, plage


doc = desktop.loadComponentFromURL(url(os.path.join(dossier, 'rev34.ods')), '_blank', 0, (prop('Hidden', True),))
try:
    donnees = json.load(open(os.path.join(dossier, 'cas.json'), encoding='utf-8'))
    cas, saisie = donnees['cas'], donnees['saisie']
    feuilles = doc.Sheets
    formules = {}
    for v in set(c['version'] for c in cas):
        formules[v] = lire_formules(feuilles.getByName(v))
        formules[VALEURS[v]] = lire_formules(feuilles.getByName(VALEURS[v]), 90, 40)
    res = {}
    refus = []
    for k in cas:
        v = k['version']
        f = feuilles.getByName(v)
        for a in saisie[v]:
            try:
                f.getCellRangeByName(a).setFormula('')
            except Exception as e:
                refus.append('%s!%s vider : %s' % (v, a, e))
        for a, val in k['entrees'].items():
            cell = f.getCellRangeByName(a)
            try:
                if isinstance(val, str):
                    cell.setString(val)
                else:
                    cell.setValue(val)
            except Exception as e:
                refus.append('%s!%s : %s' % (v, a, e))
        if v == 'Pax +Tank':
            # Les bras de Pax +Tank viennent de « Valeurs Pax », cherchés avec l'indicatif de la feuille Pax.
            feuilles.getByName('Pax').getCellRangeByName('U4').setString(k['entrees']['U4'])
        doc.calculateAll()
        sortie = {}
        for nom in (v, VALEURS[v]):
            pos, plage = formules[nom]
            data = plage.getDataArray()
            d = {}
            for (r, c) in pos:
                val = data[r][c]
                cel = plage.getCellByPosition(c, r)
                err = cel.getError()
                d['%s%d' % (colnom(c), r + 1)] = ('#ERR%d' % err) if err else val
            sortie['feuille' if nom == v else 'valeurs'] = d
        res[k['id']] = sortie
        exp = donnees.get('exporter', {}).get(k['id'])
        if exp:
            # export PDF de la seule feuille de version (impression du tableur)
            ctrl = doc.getCurrentController()
            ctrl.setActiveSheet(f)
            filtre = (prop('FilterName', 'calc_pdf_Export'),
                      prop('FilterData', uno.Any('[]com.sun.star.beans.PropertyValue',
                                                 (prop('Selection', f),))))
            doc.storeToURL(url(os.path.join(dossier, exp)), filtre)
    json.dump({'resultats': res, 'refus': refus}, open(os.path.join(dossier, 'attendus.json'), 'w', encoding='utf-8'))
    print('ok', len(res), 'cas', len(refus), 'refus')
finally:
    doc.close(True)
    try:
        desktop.terminate()
    except Exception:
        pass
    time.sleep(1)
    proc.kill()
