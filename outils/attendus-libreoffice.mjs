// Prépare les cas de test, fait recalculer une copie du tableur par LibreOffice (Windows, sans écran)
// et range les valeurs attendues dans donnees-privees/attendus.json.
// Usage : node outils/attendus-libreoffice.mjs [--pdf | --pdf-tous]
//   --pdf : exporte aussi un PDF par version ; --pdf-tous : un PDF par cas.
//   CAS_JSON=fichier : autres cas ; SORTIE_JSON=fichier : autre fichier de résultats.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { genererCas, CASES_SAISIE } from '../tests/cas.mjs';

const RACINE = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const PRIVE = path.join(RACINE, 'donnees-privees');
// Dossier temporaire Windows (LibreOffice Windows ne lit pas les chemins WSL)
const tempWin = execFileSync('cmd.exe', ['/c', 'echo %TEMP%'], { encoding: 'utf8', cwd: '/mnt/c' }).trim();
const TEMP_WIN = `${tempWin}\\centrage-dash8-tests`;
const TEMP = execFileSync('wslpath', ['-u', TEMP_WIN], { encoding: 'utf8' }).trim();
const PY = '/mnt/c/Program Files/LibreOffice/program/python.exe';

const cas = process.env.CAS_JSON ? JSON.parse(fs.readFileSync(process.env.CAS_JSON, 'utf8')) : genererCas();
const exporter = {};
if (process.argv.includes('--pdf-tous')) {
  for (const c of cas) exporter[c.id] = `${c.id}.pdf`;
} else if (process.argv.includes('--pdf')) {
  for (const c of cas) if (!Object.values(exporter).some(n => n.startsWith(c.version.replace(/[^A-Za-z]/g, '')))) exporter[c.id] = `${c.id}.pdf`;
}
fs.rmSync(TEMP, { recursive: true, force: true });
fs.mkdirSync(TEMP, { recursive: true });
fs.copyFileSync(path.join(PRIVE, 'rev34.ods'), path.join(TEMP, 'rev34.ods'));
fs.copyFileSync(path.join(RACINE, 'outils', 'lo-calcul.py'), path.join(TEMP, 'lo-calcul.py'));
fs.writeFileSync(path.join(TEMP, 'cas.json'), JSON.stringify({ cas, saisie: CASES_SAISIE, exporter }));
const t0 = Date.now();
const sortie = execFileSync(PY, [`${TEMP_WIN}\\lo-calcul.py`, TEMP_WIN], { encoding: 'utf8', timeout: 900000 });
console.log(sortie.trim(), `(${Math.round((Date.now() - t0) / 1000)} s)`);
const res = JSON.parse(fs.readFileSync(path.join(TEMP, 'attendus.json'), 'utf8'));
if (res.refus.length) { console.log('Cases refusées par la protection :'); console.log(res.refus.join('\n')); process.exitCode = 1; }
const sortieJson = process.env.SORTIE_JSON || path.join(PRIVE, 'attendus.json');
fs.writeFileSync(sortieJson, JSON.stringify({ date: new Date().toISOString(), cas, ...res }, null, 1));
fs.mkdirSync(path.join(PRIVE, 'pdf-tableur'), { recursive: true });
for (const nom of Object.values(exporter)) fs.copyFileSync(path.join(TEMP, nom), path.join(PRIVE, 'pdf-tableur', nom));
console.log(`${cas.length} cas -> ${path.relative(RACINE, sortieJson)}`);
