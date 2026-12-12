// 1.0.376 : Réception — statut en icône, pièces Fiche Topo / Labo / Listing (terminé / pas encore), pin lié (vert) ou non (rouge)
import { createRequire } from 'node:module'; import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const www = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../www');
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const src = fs.readFileSync(path.join(www, 'js/reception.js'), 'utf8');
const QDmod = createRequire(import.meta.url)('../www/js/qdossier.js');
const ctx = vm.createContext({ console, window: { QD: QDmod }, document: { documentElement: {} }, localStorage: { getItem() { return null; }, setItem() {} },
  icon: n => `<svg data-i="${n}"></svg>`, esc: s => String(s ?? ''), resLabel: () => 'Réserve', liftLabel: () => 'Levée', setTimeout, clearTimeout });
// seules les définitions utiles : on isole le bloc 1.0.376 et les constantes dont il dépend
const start = src.indexOf('const RDOC_KEYS'), end = src.indexOf('async function recDocFlow');
ok(start > 0 && end > start, 'bloc statut / pièces présent dans reception.js');
vm.runInContext(src.slice(src.indexOf('const REC_STATUS'), src.indexOf('const NIVEAUX')) + '\nconst isBeton = k => k === "Bétonnage"; const stLabel = (k, s) => (REC_STATUS[s]||REC_STATUS.pending).label;\n' + src.slice(start, end) + '\nglobalThis.__t = { statusIcon, docCell, RDOC_KEYS };', ctx);
const { statusIcon, docCell, RDOC_KEYS } = ctx.__t;
ok(RDOC_KEYS.join() === 'pv,topo,impl,labo,listing', 'cinq colonnes de pièces : PV (fichiers), topo, implantation, labo, listing (1.0.381)');
ok(/data-rdoc="pv"/.test(docCell({ element: 'P1', pvFiles: ['f1'] }, 'pv', false)) && /PV : à contrôler/.test(docCell({ element: 'P1', pvFiles: ['f1'] }, 'pv', false)), 'colonne PV (fichiers) : cellule cliquable, pièce importée = à contrôler');
ok(!/data-rdoc/.test(docCell({ element: 'P1', pvFiles: [] }, 'pv', true)), 'colonne PV (fichiers) : vue partagée non modifiable');
const ic = r => (statusIcon('Ferraillage', r).match(/data-i="(\w+)"/) || [])[1];
ok(ic({ status: 'pending' }) === 'st_wait', 'statut attente → icône sablier (V7)');
ok(/--c:#7952D6/i.test(statusIcon('Ferraillage', { status: 'pending', report: true })), 'statut reporté → violet (V9 : rouge réservé aux anomalies)');
ok(/--c:#0875D1/i.test(statusIcon('Ferraillage', { status: 'pending' })) && /--c:#00865D/i.test(statusIcon('Ferraillage', { status: 'ok' })) && /--c:#B46C00/i.test(statusIcon('Ferraillage', { status: 'reserve' })), 'statuts V9 : bleu attente, vert validé, ambre réserve');
ok(ic({ status: 'ok' }) === 'check', 'statut validé → icône coche');
ok(ic({ status: 'reserve' }) === 'st_warn', 'statut réserve → triangle ⚠ (V7)');
ok(ic({ status: 'pending', repFrom: 'x' }) === 'st_rep' && ic({ status: 'pending', report: { date: '2026-12-12' } }) === 'st_rep', 'statut reporté → icône ↪ (V7)');
ok(/aria-label="Attente"/.test(statusIcon('Ferraillage', { status: 'pending' })), 'icône accessible (libellé)');
const todo = docCell({ element: 'Voile', topoFiles: [] }, 'topo', false), chk = docCell({ element: 'Voile', laboFiles: ['a', 'b'] }, 'labo', false);
const ctrl = QDmod.setControl({ element: 'Voile', laboFiles: ['a', 'b'] }, 'labo', 'ok', { by: 'Chef' });
const done = docCell(ctrl, 'labo', false);
ok(/rd-todo/.test(todo) && /data-rdoc="topo"/.test(todo), 'pièce absente → marque « pas encore » et cellule cliquable');
ok(/rd-chk/.test(chk) && !/rd-ok/.test(chk) && /<b>2<\/b>/.test(chk) && /à contrôler/.test(chk), 'pièces importées mais non contrôlées → PAS de coche verte (à contrôler, nombre de fichiers)');
ok(/rd-ok/.test(done) && /<b>2<\/b>/.test(done) && /contrôlé conforme/.test(done), 'pièces contrôlées par une personne autorisée → coche verte avec le nombre');
ctrl.laboFiles.push('c');
ok(/rd-chk/.test(docCell(ctrl, 'labo', false)) && !/rd-ok/.test(docCell(ctrl, 'labo', false)), 'pièce ajoutée / remplacée après contrôle → validation invalidée');
ok(/rd-na/.test(docCell(QDmod.setControl({ element: 'V' }, 'topo', 'na', {}), 'topo', false)), 'sans objet → N/A');
ok(/rd-nc/.test(docCell(QDmod.setControl({ element: 'V', topoFiles: ['x'] }, 'topo', 'nc', {}), 'topo', false)), 'non conforme → marque rouge');
ok(!/data-rdoc/.test(docCell({ element: 'Voile' }, 'listing', true)), 'vue partagée (scoped) : non modifiable');
ok(!/rd-/.test(docCell({ element: '' }, 'topo', false)), 'ligne sans ouvrage : pas de marque');
const css = fs.readFileSync(path.join(www, 'css/quantum-glass.css'), 'utf8');
ok(/\.rc-pin svg\.i \{[^}]*#ef4444/.test(css) && /\.rc-pin\.on svg\.i \{ color: #16a34a/.test(css), 'pin : rouge si non lié au plan, vert si lié');
process.exit(fails ? 1 : 0);
