// Barre des services compacte de l'accueil (1.0.375) : rendu réel avec styles.css — menu visible, au-dessus du contenu, non rogné
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), www = path.resolve(here, '../www');
let chromium; try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || '/opt/npm-tools/node_modules/playwright')); }
const fails = []; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails.push(m); };
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 360, height: 740 } });
const errs = []; p.on('pageerror', e => errs.push(String(e)));
await p.setContent(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>${fs.readFileSync(path.join(www, 'styles.css'), 'utf8')}</style></head><body><div id="app"><div class="home2"><div class="h2-hero"><div class="h2-chiprow has-svc" id="row"></div><div class="h2-who"><div class="h2-hello">Bonjour</div></div></div><div class="h2-body"><div class="h2-sec"><span>Mes projets</span></div><button id="proj" style="min-height:120px;width:100%">Projet</button></div></div></div></body></html>`);
await p.addScriptTag({ content: fs.readFileSync(path.join(www, 'js/service-dock.js'), 'utf8') });
await p.evaluate(() => {
  const items = [{ key: 'qual', label: 'Qualité' }, { key: 'travaux', label: 'Travaux' }, { key: 'hse', label: 'HSE' }, { key: 'topo', label: 'Topographie' }, { key: 'labo', label: 'Laboratoire' }];
  const row = document.getElementById('row'); row.innerHTML = CompactGlassServiceDock.barHTML(items, 'qual');
  const cur = row.querySelector('[data-hcur]'), menu = row.querySelector('.h2-svc-menu');
  cur.onclick = () => { menu.hidden = !menu.hidden; cur.setAttribute('aria-expanded', String(!menu.hidden)); };
});
const cur = p.locator('[data-hcur]');
const cb = await cur.boundingBox();
ok(cb.height >= 44 && cb.width <= 200, `service actif seul, cible ≥ 44 px (${Math.round(cb.width)}×${Math.round(cb.height)})`);
ok(await p.locator('.h2-svc-menu').isHidden(), 'menu fermé au départ : seules les autres entrées sont cachées');
await cur.click();
ok(await p.locator('.h2-svc-menu').isVisible(), 'un toucher ouvre le menu des autres services');
const m = await p.evaluate(() => { const menu = document.querySelector('.h2-svc-menu'), r = menu.getBoundingClientRect(), it = [...menu.querySelectorAll('.h2-svc')].map(e => e.getBoundingClientRect());
  const e = document.elementFromPoint(r.left + r.width / 2, r.top + 20);
  return { onTop: !!e && menu.contains(e), inView: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, items: it.length, tall: it.every(x => x.height >= 44) }; });
ok(m.onTop, 'le menu est au-dessus du contenu (non recouvert, non rogné)');
ok(m.inView && m.items === 4 && m.tall, `menu dans l'écran, 4 autres services, cibles ≥ 44 px`);
ok(!errs.length, 'aucune erreur JS ' + errs.join('|'));
await b.close(); if (fails.length) { console.log('ECHEC', fails.length); process.exit(1); } console.log('Barre services accueil OK');
