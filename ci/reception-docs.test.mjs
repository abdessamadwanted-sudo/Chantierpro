// 1.0.376 : Réception — statut en icône, pièces Fiche Topo / Labo / Listing (terminé / pas encore), pin lié (vert) ou non (rouge)
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const www = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../www');
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const src = fs.readFileSync(path.join(www, 'js/reception.js'), 'utf8');
const ctx = vm.createContext({ console, window: {}, document: { documentElement: {} }, localStorage: { getItem() { return null; }, setItem() {} },
  icon: n => `<svg data-i="${n}"></svg>`, esc: s => String(s ?? ''), resLabel: () => 'Réserve', liftLabel: () => 'Levée', setTimeout, clearTimeout });
// seules les définitions utiles : on isole le bloc 1.0.376 et les constantes dont il dépend
const start = src.indexOf('const RDOC_KEYS'), end = src.indexOf('async function recDocFlow');
ok(start > 0 && end > start, 'bloc statut / pièces présent dans reception.js');
vm.runInContext(src.slice(src.indexOf('const REC_STATUS'), src.indexOf('const NIVEAUX')) + '\nconst isBeton = k => k === "Bétonnage"; const stLabel = (k, s) => (REC_STATUS[s]||REC_STATUS.pending).label;\n' + src.slice(start, end) + '\nglobalThis.__t = { statusIcon, docCell, RDOC_KEYS };', ctx);
const { statusIcon, docCell, RDOC_KEYS } = ctx.__t;
ok(RDOC_KEYS.join() === 'topo,labo,listing', 'trois colonnes de pièces : topo, labo, listing');
const ic = r => (statusIcon('Ferraillage', r).match(/data-i="(\w+)"/) || [])[1];
ok(ic({ status: 'pending' }) === 'clock', 'statut attente → icône horloge');
ok(ic({ status: 'ok' }) === 'check', 'statut validé → icône coche');
ok(ic({ status: 'reserve' }) === 'alert', 'statut réserve → icône alerte');
ok(ic({ status: 'pending', repFrom: 'x' }) === 'undo', 'statut reporté → icône retour');
ok(/aria-label="Attente"/.test(statusIcon('Ferraillage', { status: 'pending' })), 'icône accessible (libellé)');
const todo = docCell({ element: 'Voile', topoFiles: [] }, 'topo', false), done = docCell({ element: 'Voile', laboFiles: ['a', 'b'] }, 'labo', false);
ok(/rd-todo/.test(todo) && /data-rdoc="topo"/.test(todo), 'pièce absente → marque « pas encore » et cellule cliquable');
ok(/rd-ok/.test(done) && /<b>2<\/b>/.test(done) && /terminé/.test(done), 'pièces présentes → marque « terminé » avec le nombre');
ok(!/data-rdoc/.test(docCell({ element: 'Voile' }, 'listing', true)), 'vue partagée (scoped) : non modifiable');
ok(!/rd-/.test(docCell({ element: '' }, 'topo', false)), 'ligne sans ouvrage : pas de marque');
const css = fs.readFileSync(path.join(www, 'css/quantum-glass.css'), 'utf8');
ok(/\.rc-pin svg\.i \{[^}]*#ef4444/.test(css) && /\.rc-pin\.on svg\.i \{ color: #16a34a/.test(css), 'pin : rouge si non lié au plan, vert si lié');
process.exit(fails ? 1 : 0);
