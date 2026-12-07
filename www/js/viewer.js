// Visionneuse de plan : zoom, déplacement, pins de tâches, liens (éléments) et annotations
const STATUS = {
  open: { label: 'Ouvert', color: '#ef4444' },
  progress: { label: 'En cours', color: '#f59e0b' },
  done: { label: 'Terminé', color: '#3b82f6' },
  verified: { label: 'Vérifié', color: '#22c55e' },
};
const PALETTE = ['#ff0000', '#008000', '#0000ff', '#ff00ff', '#ff8000', '#ffff00', '#00ff00', '#00ffff', '#ffffff', '#000000'];
const HUES = ['#e53935', '#fb8c00', '#fdd835', '#43a047', '#00acc1', '#1e88e5', '#8e24aa', '#d81b60', '#212121'];
// nuance : -1 = très foncé … 0 = normal … +1 = très clair
function shadeHex(hex, k) {
  const n = parseInt(hex.slice(1), 16); let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const t = k < 0 ? 0 : 255, f = Math.abs(k) * 0.75;
  r = Math.round(r + (t - r) * f); g = Math.round(g + (t - g) * f); b = Math.round(b + (t - b) * f);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}
const TEXT_SIZES = [8, 12, 16, 22, 30];

function cloudPath(x1, y1, x2, y2, bump) {
  const L = Math.min(x1, x2), R = Math.max(x1, x2), T = Math.min(y1, y2), B = Math.max(y1, y2);
  const pts = [];
  const edge = (ax, ay, bx, by) => {
    const len = Math.hypot(bx - ax, by - ay);
    const n = Math.max(1, Math.round(len / bump));
    for (let i = 0; i < n; i++) pts.push([ax + (bx - ax) * i / n, ay + (by - ay) * i / n]);
  };
  edge(L, T, R, T); edge(R, T, R, B); edge(R, B, L, B); edge(L, B, L, T);
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
    const r = Math.hypot(bx - ax, by - ay) / 2 || 1;
    d += ` A${r},${r} 0 0 1 ${bx},${by}`;
  }
  return d + 'Z';
}

// hachure d'un polygone : segments parallèles à l'angle donné, coupés par le contour (pair-impair)
function hatchSegs(pts, angle, gap) {
  const th = (angle || 0) * Math.PI / 180, c = Math.cos(th), s = Math.sin(th);
  const R = pts.map(([x, y]) => [x * c + y * s, -x * s + y * c]);   // repère tourné : hachures horizontales
  const ys = R.map(q => q[1]), y0 = Math.min(...ys), y1 = Math.max(...ys), out = [];
  for (let y = y0 + gap / 2; y < y1; y += gap) {
    const xs = [];
    for (let i = 0; i < R.length; i++) {
      const [ax, ay] = R[i], [bx, by] = R[(i + 1) % R.length];
      if ((ay > y) !== (by > y)) xs.push(ax + (y - ay) * (bx - ax) / (by - ay));
    }
    xs.sort((u, v) => u - v);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const xa = xs[k], xb = xs[k + 1];
      out.push([[xa * c - y * s, xa * s + y * c], [xb * c - y * s, xb * s + y * c]]);
    }
  }
  return out;
}
function angleDialHTML(deg) {
  const rad = deg * Math.PI / 180, L = 26, ticks = [0, 30, 60, 90, 120, 150].map(t => {
    const a = t * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    return `<line x1="${-30 * c}" y1="${-30 * s}" x2="${-27 * c}" y2="${-27 * s}" stroke="rgba(120,130,150,.55)" stroke-width="1.6" stroke-linecap="round"/><line x1="${30 * c}" y1="${30 * s}" x2="${27 * c}" y2="${27 * s}" stroke="rgba(120,130,150,.55)" stroke-width="1.6" stroke-linecap="round"/>`;
  }).join('');
  return `<div class="dial-wrap" style="display:flex;align-items:center;gap:12px;padding:4px 2px">
    <div data-dial style="width:72px;height:72px;touch-action:none;cursor:grab;flex:none">
      <svg viewBox="-36 -36 72 72" width="72" height="72" style="display:block">
        <circle r="34" fill="rgba(255,255,255,.06)" stroke="rgba(120,130,150,.45)" stroke-width="1.5"/>
        ${ticks}
        <line class="dial-hand" x1="${-L * Math.cos(rad)}" y1="${-L * Math.sin(rad)}" x2="${L * Math.cos(rad)}" y2="${L * Math.sin(rad)}" stroke="#60a5fa" stroke-width="3" stroke-linecap="round"/>
        <circle r="3.6" fill="#60a5fa"/>
      </svg>
    </div>
    <div style="line-height:1.3"><div style="font-size:12px;opacity:.7">Angle des hachures</div><b class="dial-val" style="font-size:18px;font-variant-numeric:tabular-nums">${deg}°</b><div style="font-size:11px;opacity:.55">Glisser l'aiguille</div></div>
  </div>`;
}
function hatchGap(a) { return a.gap ? a.gap : Math.max(4, (a.sw || 3) * 5); }

function fillHexOf(a) { return a.fh ? shadeHex(a.fh, a.shade || 0) : (a.color || a.hue); }
function solidTint(c) { const { rgb } = PDFLib; return rgb(c.red * .55 + .9 * .45, c.green * .55 + .9 * .45, c.blue * .55 + .9 * .45); }
function hexRgbPdf(h) { const x = String(h || '#e11d48').replace('#', ''), n = parseInt(x.length === 3 ? x.split('').map(c => c + c).join('') : x.slice(0, 6), 16) || 0; return PDFLib.rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); }
// Formes fermées (remplissage / hachures possibles) : polygone, rectangle, ellipse, disque, boîte
const CLOSED = ['polygon', 'rect', 'ellipse', 'disc', 'box'];
const isClosed = (a) => !!a && CLOSED.includes(a.type);
// mode de remplissage : 'none' | 'solid' | 'hatch' (défauts hérités : polygone/disque/boîte pleins, le reste vide)
function fillMode(a) { return a.fill === 'hatch' ? 'hatch' : a.fill === 'none' ? 'none' : a.fill === 'solid' ? 'solid' : (a.type === 'polygon' || a.type === 'disc' || a.type === 'box' ? 'solid' : 'none'); }
function fillOp(a) { return a.fo != null ? a.fo : (a.type === 'disc' || a.type === 'box' ? .8 : .55); }
// épaisseur des hachures : propre (a.hsw) ou, par défaut, 60 % du contour
function hatchSW(a) { return a.hsw ? a.hsw : Math.max(0.5, (a.sw || 3) * 0.6); }
// contour d'une forme fermée en polygone (ellipse/disque approchés, pour les hachures)
function closedPoly(a) {
  const [p, q] = a.pts || [];
  if (a.type === 'polygon') return a.pts;
  if (a.type === 'rect' || a.type === 'box') { const x1 = Math.min(p[0], q[0]), x2 = Math.max(p[0], q[0]), y1 = Math.min(p[1], q[1]), y2 = Math.max(p[1], q[1]); return [[x1, y1], [x2, y1], [x2, y2], [x1, y2]]; }
  const disc = a.type === 'disc', cx = disc ? p[0] : (p[0] + q[0]) / 2, cy = disc ? p[1] : (p[1] + q[1]) / 2, rx = disc ? Math.hypot(q[0] - p[0], q[1] - p[1]) : Math.abs(q[0] - p[0]) / 2, ry = disc ? rx : Math.abs(q[1] - p[1]) / 2, out = [];
  for (let i = 0; i < 72; i++) { const t = i / 72 * 2 * Math.PI; out.push([cx + rx * Math.cos(t), cy + ry * Math.sin(t)]); }
  return out;
}
// polyligne fermée à l'ancienne (dernier point = premier) → vrai polygone « sans couleur », donc toujours relié à l'édition
function normAnnot(a) {
  if (a.type === 'poly' && a.pts.length >= 4) { const f = a.pts[0], l = a.pts[a.pts.length - 1]; if (f[0] === l[0] && f[1] === l[1]) { a.type = 'polygon'; a.fill = 'none'; a.pts = a.pts.slice(0, -1); } }
  return a;
}
// forme fermée : contour + (rien | plein à l'opacité choisie | hachures à l'épaisseur choisie)
function closedSVG(a, ln) {
  const sw = (a.type === 'disc' || a.type === 'box') ? a.sw / 2 : a.sw, [p, q] = a.pts, mode = fillMode(a), fc = fillHexOf(a);
  const geo = (extra) => {
    if (a.type === 'polygon') return `<polygon points="${a.pts.map(pt => pt.join(',')).join(' ')}" ${extra}/>`;
    if (a.type === 'rect' || a.type === 'box') return `<rect x="${Math.min(p[0], q[0])}" y="${Math.min(p[1], q[1])}" width="${Math.abs(q[0] - p[0])}" height="${Math.abs(q[1] - p[1])}" ${extra}/>`;
    if (a.type === 'disc') return `<circle cx="${p[0]}" cy="${p[1]}" r="${Math.hypot(q[0] - p[0], q[1] - p[1])}" ${extra}/>`;
    return `<ellipse cx="${(p[0] + q[0]) / 2}" cy="${(p[1] + q[1]) / 2}" rx="${Math.abs(q[0] - p[0]) / 2}" ry="${Math.abs(q[1] - p[1]) / 2}" ${extra}/>`;
  };
  const edge = `stroke="${ln}" stroke-width="${sw}" stroke-linejoin="round"`;
  if (mode === 'solid') return geo(`fill="${fc}" fill-opacity="${fillOp(a)}" ${edge}`);
  if (mode === 'hatch') {
    const d = hatchSegs(closedPoly(a), a.angle || 45, hatchGap(a)).map(g => `M${g[0][0]},${g[0][1]}L${g[1][0]},${g[1][1]}`).join('');
    return `<path d="${d}" fill="none" stroke="${a.fh ? fc : ln}" stroke-width="${hatchSW(a)}" stroke-linecap="butt"/>` + geo(`fill="none" ${edge}`);
  }
  return geo(`fill="none" ${edge}`);
}
function annotSVG(a) {
  const sw = a.sw;
  // v1.0.108 : le contour garde la couleur de la palette ; l'intensité ne change que le remplissage
  const ln = a.hue || a.color;
  const common = `stroke="${ln}" stroke-width="${sw}" fill="none" stroke-linecap="round" stroke-linejoin="round"`;
  const [p, q] = a.pts;
  switch (a.type) {
    case 'pen': case 'poly': return `<polyline points="${a.pts.map(pt => pt.join(',')).join(' ')}" ${common}/>`;
    case 'polygon': case 'disc': case 'box': case 'ellipse': case 'rect': return closedSVG(a, ln);
    case 'cloud': return `<path d="${cloudPath(p[0], p[1], q[0], q[1], sw * 6)}" ${common}/>`;
    case 'line': return `<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" ${common}/>`;
    case 'arrow': {
      const ang = Math.atan2(q[1] - p[1], q[0] - p[0]), h = sw * 5;
      const a1 = [q[0] - h * Math.cos(ang - 0.45), q[1] - h * Math.sin(ang - 0.45)];
      const a2 = [q[0] - h * Math.cos(ang + 0.45), q[1] - h * Math.sin(ang + 0.45)];
      return `<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" ${common}/><polygon points="${q.join(',')} ${a1.join(',')} ${a2.join(',')}" fill="${a.color}" stroke="${ln}" stroke-width="${sw}" stroke-linejoin="round"/>`;
    }
    case 'text': return `<text x="${p[0]}" y="${p[1]}" fill="${a.color}" font-size="${a.fs}" font-family="Arial, sans-serif" font-weight="${a.bold ? 700 : 400}">${textLines(a).map((t, i) => `<tspan x="${p[0]}" dy="${i ? a.fs * 1.2 : 0}">${esc(t)}</tspan>`).join('')}</text>`;
  }
  return '';
}

// lignes d'un texte : « Entrée » = nouvelle ligne ; a.tw (largeur en px du plan) = retour automatique
function textLines(a) {
  const fs = a.fs || 24, out = [], maxC = a.tw ? Math.max(1, Math.floor(a.tw / (fs * 0.6))) : Infinity;
  for (const para of String(a.text || '').split('\n')) {
    if (para.length <= maxC) { out.push(para); continue; }
    let cur = '';
    for (const w of para.split(' ')) {
      const cand = cur ? cur + ' ' + w : w;
      if (cand.length > maxC && cur) { out.push(cur); cur = w; } else cur = cand;
      while (cur.length > maxC) { out.push(cur.slice(0, maxC)); cur = cur.slice(maxC); }
    }
    out.push(cur);
  }
  return out;
}
function annotBBox(a) {
  if (a.type === 'disc') { const [c, e] = a.pts, r = Math.hypot(e[0] - c[0], e[1] - c[1]); return [c[0] - r, c[1] - r, c[0] + r, c[1] + r]; }
  if (a.type === 'text') {
    const L = textLines(a), w = a.tw || Math.max(1, ...L.map(t => t.length)) * a.fs * 0.6;
    return [a.pts[0][0], a.pts[0][1] - a.fs, a.pts[0][0] + w, a.pts[0][1] + (L.length - 1) * a.fs * 1.2 + a.fs * 0.2];
  }
  const xs = a.pts.map(p => p[0]), ys = a.pts.map(p => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

function distToSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0; t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

function hitAnnot(a, x, y, tol) {
  const [x1, y1, x2, y2] = annotBBox(a);
  if (x < x1 - tol || x > x2 + tol || y < y1 - tol || y > y2 + tol) return false;
  if (a.type === 'pen' || a.type === 'poly') {
    for (let i = 1; i < a.pts.length; i++) if (distToSeg(x, y, ...a.pts[i - 1], ...a.pts[i]) < tol) return true;
    return a.pts.length === 1;
  }
  if (a.type === 'line' || a.type === 'arrow') return distToSeg(x, y, ...a.pts[0], ...a.pts[1]) < tol;
  if (a.type === 'text' || a.type === 'box') return true;
  if (a.type === 'polygon') {
    let inside = false;
    for (let i = 0, j = a.pts.length - 1; i < a.pts.length; j = i++) {
      const [xi, yi] = a.pts[i], [xj, yj] = a.pts[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
    if (inside) return true;
    for (let i = 0; i < a.pts.length; i++) if (distToSeg(x, y, ...a.pts[i], ...a.pts[(i + 1) % a.pts.length]) < tol) return true;
    return false;
  }
  if (a.type === 'disc') { const [c, e] = a.pts; return Math.hypot(x - c[0], y - c[1]) <= Math.hypot(e[0] - c[0], e[1] - c[1]) + tol; }
  if (isClosed(a) && fillMode(a) !== 'none') {
    if (a.type === 'rect') return true;
    if (a.type === 'ellipse') { const rx = (x2 - x1) / 2 || 1, ry = (y2 - y1) / 2 || 1, dx = (x - (x1 + x2) / 2) / (rx + tol), dy = (y - (y1 + y2) / 2) / (ry + tol); if (dx * dx + dy * dy <= 1) return true; }
  }
  // formes : proche du contour
  const nearEdge = Math.min(Math.abs(x - x1), Math.abs(x - x2), Math.abs(y - y1), Math.abs(y - y2)) < tol * 1.5;
  return nearEdge || (x2 - x1 < tol * 4) || (y2 - y1 < tol * 4);
}

// titre de l'écran du plan : le NIVEAU (R+2, RDC, SSL…) plutôt que le long nom du fichier ; repli sur le nom du plan
async function planTitle(plan) {
  try { const fo = plan.folderId ? await DB.get('folders', plan.folderId) : null;
    const n = (typeof nivOfFolder === 'function' && ((fo && nivOfFolder(fo.name)) || nivOfFolder(plan.name))) || (fo && fo.name) || '';
    return n || plan.name || 'Plan'; } catch (e) { return plan.name || 'Plan'; }
}

// le LOT du plan (Gros œuvre, Maçonnerie…) ; un sous-lot s'affiche « Lot › Sous-lot » — vide si le plan n'a pas de lot
function planLotText(plan) {
  try { const p = App.project; if (!p || !plan || !plan.lotId || typeof planLots !== 'function') return '';
    const L = planLots(p), lot = L.find(x => x.id === plan.lotId); if (!lot) return '';
    const par = lot.up ? L.find(x => x.id === lot.up) : null; return par ? `${par.name} › ${lot.name}` : (lot.name || ''); } catch (e) { return ''; }
}
// type du plan en abréviation (STR, ARCH, CFO…) : discipline propre au plan, sinon type du lot, sinon discipline du dossier
function planTypeText(plan, fo) {
  try { const p = App.project; if (!p || typeof planLots !== 'function') return '';
    const lot = plan.lotId ? planLots(p).find(x => x.id === plan.lotId) : null, k = plan.disc || (lot && lot.cat) || '';
    if (k) return typeAbOf(k, p);
    if (fo && fo.disc && fo.disc !== '_free') return fo.disc; if (fo && fo.discName) return abbrOf(fo.discName); return ''; } catch (e) { return ''; }
}
// carte compacte unique : NIVEAU (puce colorée, gras) · type (abréviation) · lot — texte complet, retour à la ligne si besoin
const planHeadHtml = async (plan) => { const t = await planTitle(plan), l = planLotText(plan); let fo = null; try { fo = plan.folderId ? await DB.get('folders', plan.folderId) : null; } catch (e) {}
  const ty = planTypeText(plan, fo);
  return `<span class="pv-card"><b class="pv-niv">${esc(t)}</b>${ty ? `<span class="pv-ty">${esc(ty)}</span>` : ''}${l ? `<span class="pv-lo">${esc(l)}</span>` : ''}</span>`; };

// ---------- v1.0.237 : changer de plan en glissant sur l'en-tête ----------
// ← → : plans du même niveau (rangés par type puis nom) ; ↑ ↓ : même type (même lot si possible) dans le niveau du dessus / du dessous
function planTypeKey(plan, p) { try { const lot = plan.lotId && p && typeof planLots === 'function' ? planLots(p).find(x => x.id === plan.lotId) : null; return plan.disc || (lot && lot.cat) || ''; } catch (e) { return plan.disc || ''; } }
// rang physique d'un niveau : SSL/sous-sols < fondations < RDC < mezzanine < R+n < terrasse ; inconnu après, par nom
function navLevelRank(name) {
  const n = String((typeof nivOfFolder === 'function' && nivOfFolder(name)) || name || '').toUpperCase().replace(/\s+/g, '');
  if (/^FOND/.test(n)) return -3; let m = n.match(/^SS(\d)?L?$/); if (m) return -2 + (m[1] ? -(+m[1] - 1) * 0.1 : 0) - (n === 'SSL' ? 0.5 : 0);
  if (n === 'RDC') return 0; if (/^MEZZ/.test(n)) return -0.5; m = n.match(/^R\+(\d+)$/); if (m) return +m[1]; if (/^TERRASSE/.test(n)) return 1000; return 500;
}
function planNavInfo(plan, folders, plans, p) {
  const byId = new Map(folders.map(f => [f.id, f]));
  const topOf = (fid) => { let f = byId.get(fid); while (f && f.parentId && byId.get(f.parentId)) f = byId.get(f.parentId); return f ? f.id : null; };
  const cur = plans.filter(x => !x.supersededBy), key = (x) => planTypeKey(x, p), mine = topOf(plan.folderId);
  const row = cur.filter(x => topOf(x.folderId) === mine).sort((a, b) => key(a).localeCompare(key(b), 'fr') || String(a.name || '').localeCompare(String(b.name || ''), 'fr', { numeric: true }));
  const levels = folders.filter(f => !f.parentId || !byId.get(f.parentId)).sort((a, b) => navLevelRank(a.name) - navLevelRank(b.name) || String(a.name).localeCompare(String(b.name), 'fr', { numeric: true }));
  const li = levels.findIndex(f => f.id === mine);
  const near = (dir) => { if (li < 0) return null; for (let i = li + dir; i >= 0 && i < levels.length; i += dir) { const c = cur.filter(x => topOf(x.folderId) === levels[i].id), t = key(plan);
    const hit = (plan.lotId && c.find(x => x.lotId === plan.lotId)) || (t && c.find(x => key(x) === t)); if (hit) return hit; } return null; };
  const inLv = (i) => cur.filter(x => topOf(x.folderId) === levels[i].id);
  const at = (i) => { const c = inLv(i), t = key(plan); return (plan.lotId && c.find(x => x.lotId === plan.lotId)) || (t && c.find(x => key(x) === t)) || c[0] || null; };   // niveau choisi dans la liste : même lot / type si possible
  return { row, idx: row.findIndex(x => x.id === plan.id), levels, li, up: near(1), down: near(-1), at, count: (i) => inLv(i).length };
}
async function openPlanViewer(plan, ctx) {
  const file = await DB.get('files', plan.fileId);
  const titleHtml = await planHeadHtml(plan);
  const src = file ? BlobURL.get(file.id, file.blob) : '';
  const W = Number.isFinite(+plan.w) && +plan.w > 0 ? +plan.w : 1;
  const H = Number.isFinite(+plan.h) && +plan.h > 0 ? +plan.h : 1;
  // v1.0.63 : plan A0 très grand (ex. 4756 × 3364) — à l'écran une image allégée (3200 px) ; la netteté au zoom vient du rendu PDF / DWG.
  // Avant, l'image complète (≈ 64 Mo décodée, deux fois avec la loupe) saturait la mémoire graphique : plan qui clignote, écran noir.
  const lite = !!file && Math.max(W, H) > 3600 && !!(plan.pdfFileId || plan.dwgFileId || plan.dxfFileId) && typeof avLiteURL === 'function';
  const base = Math.max(W, H);
  if (!plan.annotations) plan.annotations = [];
  plan.lastOpened = Date.now(); DB.put('plans', plan);
  // v1.0.128 : tant qu'un plan est ouvert, la synchro ne démarre pas (évite la fermeture de l'application sur les gros PDF)
  window.__planOpen = (window.__planOpen || 0) + 1;
  try { typeof bootTrail === 'function' && bootTrail('plan ouvert : ' + (plan.name || '') + ' (' + W + '×' + H + (plan.pdfFileId ? ', PDF' : '') + ', mémoire JS ' + (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) + ' Mo' : '?') + ')'); } catch (e) {}
  // v1.0.47 : plan A0 coupé (ancien import) → image refaite par tuiles en arrière-plan, puis remplacée à l'écran
  if (typeof planNeedsHeal === 'function' && planNeedsHeal(plan)) planHeal(plan).then(async ok => { if (!ok) return; const f2 = await DB.get('files', plan.fileId); const u = f2 ? BlobURL.get(f2.id, f2.blob) : ''; document.querySelectorAll('.fullpage .stage > img, .fullpage .loupe img').forEach(im => { if (im.getAttribute('src') === src) im.src = u; }); toast('Plan A0 : image complète ✓'); });

  const st = {
    scale: 1, tx: 0, ty: 0,
    tool: ctx && ctx.startTool ? ctx.startTool : 'pan', color: '#ff0000', textSize: 16,   // v1.0.53 : ouvert directement en mode « pin photos » depuis la barre des lots
    filters: { tasks: true, links: true, annots: true, pills: true },
    annHide: [], pillHide: [],   // annotations cachées par couleur ; points d'intérêt cachés par état
    tasks: [], links: [], undo: [], flyout: null, fitScale: 1,
    toolsOpen: true, shape: 'free', pend: null, sel: -1, hue: '#e53935', shade: -0.5, thick: 8,
    pinSize: (() => { try { return +localStorage.getItem('pinSize') || 1; } catch (e) { return 1; } })(),
  };
  // Taille des pins : proportionnelle au zoom (petits quand on dézoome, limités quand on zoome)
  const strokeW = () => base * st.thick / 3200;
  // v1.0.264 : le symbole de coupe suit le plan (rétrécit au dézoom, grandit au zoom) ; plancher pour rester visible
  const pinL = () => Math.max(0.16, (st.scale / st.fitScale) * 0.03);   // taille fixe dans le plan : petit au plan entier, grandit seulement en zoomant
  const pinM = () => Math.max(0.1, Math.min(0.8, Math.pow(st.scale / st.fitScale, 1.15) * 0.18 * st.pinSize));

  const el = document.createElement('div');
  el.className = 'fullpage';
  el.innerHTML = `
    <div class="topbar">
      <button class="iconbtn" data-a="back">${icon('back')}</button>
      <h1 class="pv-h1" title="${esc(plan.name)}">${titleHtml}${plan.supersededBy ? ' <span class="ind-tag old">ancien</span>' : ''}</h1>
      <button class="pt-sq" data-a="alerts" style="display:none" title="Alertes de ce plan">🔔 <b>0</b></button>
      <button class="iconbtn" data-a="filters">${icon('eye')}</button>
      <button class="iconbtn" data-a="more">${icon('more')}</button>
    </div>
    <div class="viewer">
      <div class="stage"><img src="${lite ? '' : src}" width="${W}" height="${H}"><canvas class="hd"></canvas><canvas class="hd"></canvas><svg class="ov" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
        <g class="g-annots"></g><g class="g-preview"></g><g class="g-links"></g><g class="g-tasks"></g><g class="g-meas"></g></svg></div>
      <div class="tools"></div>
      <div class="loupe"><div class="lst"><img data-lsrc="1" width="${W}" height="${H}"><svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><g class="l-ann"></g><g class="l-prev"></g></svg></div><div class="cross"></div></div>
    </div>
    <div class="viewer-bottom"><span class="vb-info"></span></div>`;
  document.body.appendChild(el);
  // v1.0.74 : barre de chargement avec pourcentage RÉEL (lecture du fichier du plan), disparaît dès que le plan s'affiche
  const pl = document.createElement('div'); pl.className = 'plan-load'; pl.innerHTML = '<div class="pl-t">Chargement du plan…</div><div class="pl-bar"><i></i></div><div class="pl-p">0%</div>'; el.appendChild(pl);
  const setPL = (p, t) => { if (!pl.isConnected) return; pl.querySelector('i').style.width = Math.max(2, Math.min(100, p)) + '%'; pl.querySelector('.pl-p').textContent = Math.round(p) + '%'; if (t) pl.querySelector('.pl-t').textContent = t; };
  const hidePL = () => { pl.remove(); };
  const plTimer = setTimeout(hidePL, 30000);   // sécurité : jamais de voile bloquant plus de 30 s
  const readWithPL = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onprogress = (e) => { if (e.lengthComputable) setPL(e.loaded / e.total * 100, 'Lecture du plan…'); }; r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsArrayBuffer(blob); });
  const viewer = $('.viewer', el), stage = $('.stage', el);
  let baseURL = src;
  { const im0 = $('.stage > img', el); if (im0) { im0.addEventListener('load', () => { clearTimeout(plTimer); hidePL(); }, { once: true }); im0.addEventListener('error', () => { clearTimeout(plTimer); hidePL(); }, { once: true }); } }
  if (lite) { const im0 = $('.stage > img', el);
    // v1.0.121 : aperçu immédiat (miniature) pendant que l'image allégée se prépare ; le plan ne attend plus la file des miniatures
    avLiteURL(file.id, 400).then(u => { if (u && el.isConnected && !im0.getAttribute('src')) im0.src = u; }).catch(() => {});
    avLiteURL(file.id, 3200, { viewer: true }).then(u => { if (!el.isConnected) return; baseURL = u || src; im0.src = baseURL; }).catch(() => { im0.src = src; }); }
  const gAnn = $('.g-annots', el), gPrev = $('.g-preview', el), gLinks = $('.g-links', el), gTasks = $('.g-tasks', el);

  // v1.0.59 : à la fermeture du plan on libère la mémoire (PDF ouvert dans pdf.js, calques HD, image décodée).
  // Avant, chaque plan ouvert restait en mémoire → après quelques plans A0, Android fermait l'application.
  const cleanups = []; let closed = false, onResize = () => {};
  const teardown = () => { if (!closed) window.__planOpen = Math.max(0, (window.__planOpen || 1) - 1); closed = true; try { typeof bootTrail === 'function' && bootTrail('plan fermé'); } catch (e) {} window.removeEventListener('resize', onResize); cleanups.forEach(f => { try { f(); } catch (e) {} }); el.querySelectorAll('img').forEach(im => { try { im.removeAttribute('src'); } catch (e) {} }); el.remove(); ctx.onClose && ctx.onClose(); };
  const close = () => { unBack(); teardown(); };
  const unBack = pushBack(teardown);
  // petit carré : nombre d'alertes de CE plan ; touche → tableau des alertes (avec pin vers le point)
  const alertItems = () => st.links.filter(l => l.kind === 'local' && l.planId === plan.id && l.x != null).map(l => ({ l, al: pointAlert(l) })).filter(x => x.al);
  function updAlertBadge() { const b = $('[data-a=alerts]', el); if (!b) return; const n = alertItems().length; b.style.display = n ? '' : 'none'; const bb = b.querySelector('b'); if (bb) bb.textContent = n; }
  // v1.0.237 : glisser sur l'en-tête (niveau · type · lot) = changer de plan ; le reste du plan garde le déplacement / zoom libres
  (() => {
    const h1 = $('.topbar', el), dots = document.createElement('div'); dots.className = 'pv-dots'; el.appendChild(dots);
    let info = null, hideT = null, t0 = null;
    const load = async () => { try { const pid = plan.projectId; const [fo, pl] = await Promise.all([DB.byProject('folders', pid), DB.byProject('plans', pid)]); info = planNavInfo(plan, fo, pl, App.project); } catch (e) { info = null; } return info; };
    let pick = false;
    const closePick = () => { if (!pick) return; pick = false; dots.classList.remove('show', 'pick'); };
    // v1.0.259 : toucher la carte (niveau · type · lot) ouvre la liste COMPLÈTE des niveaux, utilisable même plan zoomé ; toucher un niveau y va
    const openPick = async () => {
      const I = info || await load(); if (!I || !I.levels.length) return toast('Niveaux introuvables');
      pick = true; const { levels, li } = I, nm = (f) => esc((typeof nivOfFolder === 'function' && nivOfFolder(f.name)) || f.name);
      dots.innerHTML = `<div class="pd-v">${levels.map((f, i) => `<b data-i="${i}" class="${i === li ? 'on' : ''}${I.count(i) ? '' : ' empty'}">${nm(f)}</b>`).reverse().join('')}</div>`;
      clearTimeout(hideT); dots.classList.add('show', 'pick'); const on = dots.querySelector('b.on'); if (on) on.scrollIntoView({ block: 'center' });
    };
    dots.addEventListener('click', (e) => { const b = e.target.closest('.pd-v b'); if (!pick || !b) return; e.stopPropagation(); const i = +b.dataset.i, I = info; if (!I) return;
      if (i === I.li) return closePick(); const tg = I.at(i); if (!tg) return toast('Aucun plan dans ce niveau');
      go(tg, i > I.li ? 'd' : 'u'); });
    viewer.addEventListener('pointerdown', () => { if (pick) closePick(); }, true);
    h1.addEventListener('click', (e) => { if (e.target.closest('button')) return; if (pick) closePick(); else openPick(); });
    const showDots = () => {
      if (!info || pick) return; const { row, idx, levels, li } = info, win = (n, i, k) => { const a = Math.max(0, Math.min(n - k, i - Math.floor(k / 2))); return [a, Math.min(n, a + k)]; };
      const [a, b] = win(row.length, idx, 9), [c, d] = win(levels.length, li, 7);
      dots.innerHTML = (row.length > 1 ? `<div class="pd-h">${row.slice(a, b).map((x, i) => `<i class="${a + i === idx ? 'on' : ''}"></i>`).join('')}</div>` : '') +
        (levels.length > 1 && li >= 0 ? `<div class="pd-v">${levels.slice(c, d).reverse().map((f, i) => `<b class="${f.id === levels[li].id ? 'on' : ''}">${esc((typeof nivOfFolder === 'function' && nivOfFolder(f.name)) || f.name)}</b>`).join('')}</div>` : '');
      dots.classList.add('show'); clearTimeout(hideT); hideT = setTimeout(() => dots.classList.remove('show'), 2000);
    };
    const go = (target, dir) => { if (!target) return false; if (st.pend) { toast('Terminez ou annulez le tracé en cours'); return true; }
      if (window.__pvSwitch) return true; window.__pvSwitch = true; setTimeout(() => { window.__pvSwitch = false; }, 4500);
      // v1.0.259 : on ne ferme PLUS le plan avant d'ouvrir le suivant (écran vide = clignotement) : l'ancien reste affiché, le nouveau se prépare caché,
      // puis les deux glissent ensemble comme des pages ; l'ancien est fermé (mémoire libérée) à la fin du glissement
      el.style.pointerEvents = 'none'; el.querySelectorAll('canvas.hd').forEach(freeCanvas); try { closePick(); } catch (e) {}
      openPlanViewer(target, { ...ctx, slide: dir, navHint: true, below: { el, dir, close: () => { window.__pvSwitch = false; close(); } } }); return true; };
    h1.style.touchAction = 'none';   // le navigateur ne prend pas le geste pour un défilement (pas de :has, absent des vieux WebView)
    load();   // préchargé dès l'ouverture : le glissement ne dépend plus d'un chargement tardif
    const act = async (dx, dy) => {
      const I = info || await load(); if (!I) return toast('Plans du niveau introuvables');
      if (Math.abs(dx) > Math.abs(dy)) { const tg = I.row[I.idx + (dx < 0 ? 1 : -1)]; if (!go(tg, dx < 0 ? 'l' : 'r')) { toast(dx < 0 ? 'Dernier plan de ce niveau' : 'Premier plan de ce niveau'); showDots(); return false; } }
      // comme on fait glisser une page : doigt vers le BAS = on voit le niveau du dessus ; doigt vers le HAUT = niveau du dessous
      else { const tg = dy > 0 ? I.up : I.down; if (!go(tg, dy < 0 ? 'u' : 'd')) { toast(dy > 0 ? 'Pas de plan du même type au niveau au-dessus' : 'Pas de plan du même type au niveau en dessous'); showDots(); return false; } }
      return true;
    };
    el._planNav = act;   // aussi appelé par un balayage sur le plan lui-même (plan entier, outil Main)
    h1.addEventListener('touchstart', (e) => { if (e.touches.length !== 1 || e.target.closest('button')) { t0 = null; return; } t0 = { x: e.touches[0].clientX, y: e.touches[0].clientY, done: false }; showDots(); }, { passive: true });
    // déclenché dès que le doigt a parcouru ~34 px (sans attendre le relâchement : touchend peut être annulé par le système)
    h1.addEventListener('touchmove', (e) => {
      if (!t0 || t0.done) return; const t = e.touches[0], dx = t.clientX - t0.x, dy = t.clientY - t0.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 34) return; t0.done = true; if (e.cancelable) e.preventDefault(); act(dx, dy);
    }, { passive: false });
    h1.addEventListener('touchend', () => { t0 = null; }, { passive: true }); h1.addEventListener('touchcancel', () => { t0 = null; }, { passive: true });
    if (ctx && ctx.navHint) load().then(showDots);
    if (ctx && ctx.below) {   // changement de plan sans écran vide : on reste caché jusqu'à la 1re image, l'ancien plan est encore visible dessous
      const B = ctx.below, im0 = $('.stage > img', el); let done = false; el.style.visibility = 'hidden'; pl.style.display = 'none';
      const reveal = () => { if (done) return; done = true; if (!el.isConnected) { B.close(); return; }
        el.style.visibility = ''; el.classList.add('pv-slide-' + B.dir); B.el.classList.add('pv-out-' + B.dir);
        setTimeout(() => { el.classList.remove('pv-slide-' + B.dir); B.close(); }, 340); };
      if (im0 && im0.complete && im0.naturalWidth) reveal(); else if (im0) { im0.addEventListener('load', reveal, { once: true }); im0.addEventListener('error', reveal, { once: true }); }
      const rt = setTimeout(reveal, 3500); cleanups.push(() => { clearTimeout(rt); if (!done) { done = true; B.close(); } });
    } else if (ctx && ctx.slide) { el.classList.add('pv-slide-' + ctx.slide); setTimeout(() => el.classList.remove('pv-slide-' + ctx.slide), 400); }
    cleanups.push(() => clearTimeout(hideT));
  })();
  ($('[data-a=alerts]', el)||{}).onclick = () => { if (typeof openAlertsTable === 'function') openAlertsTable(alertItems(), { planName: plan.name }); };
  // activation automatique : toutes les minutes on vérifie si un point devient actif / en alerte
  { let sig = ''; const tk = setInterval(() => { if (closed || !el.isConnected) return clearInterval(tk); const s2 = st.links.filter(l => l.kind === 'local' && l.planId === plan.id).map(l => (ptActive(l) ? 1 : 0) + (pointAlert(l) || '-')).join(','); if (sig && s2 !== sig) renderMarkers(); sig = s2; }, 60000); cleanups.push(() => clearInterval(tk)); }
  ($('[data-a=back]', el)||{}).onclick = close;
  if (!ctx.place && typeof planIndiceBar === 'function') planIndiceBar(el, plan, ctx, close).catch(() => {});
  // mode « placer un ouvrage » : un appui sur le plan donne l'emplacement
  if (ctx.place) { const pb = document.createElement('div'); pb.className = 'place-ban'; pb.innerHTML = `<span>📍 Touchez l\u2019emplacement de <b>${esc(ctx.place.label)}</b></span><button>Annuler</button>`; el.appendChild(pb); pb.querySelector('button').onclick = close; }

  // ---------- Transform ----------
  function fit() {
    const vw = viewer.clientWidth, vh = viewer.clientHeight;
    if (!vw || !vh) return false;
    st.scale = Math.min(vw / W, vh / H) * 0.98;
    st.fitScale = st.scale;
    st.tx = (vw - W * st.scale) / 2; st.ty = (vh - H * st.scale) / 2;
    applyT();
    return true;
  }
  // Empêche le plan de "partir" : centré quand il est plus petit que l'écran, bords tenus sinon
  function clampT() {
    const vw = viewer.clientWidth, vh = viewer.clientHeight, M = 40;
    const pw = W * st.scale, ph = H * st.scale;
    st.tx = pw <= vw ? (vw - pw) / 2 : Math.min(M, Math.max(vw - pw - M, st.tx));
    st.ty = ph <= vh ? (vh - ph) / 2 : Math.min(M, Math.max(vh - ph - M, st.ty));
  }
  let rafPending = false, mkScale = null;
  // rend le plan à sa place après un glissement de « page » non validé (retour doux)
  function pageReset() {
    stage.style.transition = 'transform .22s cubic-bezier(.2,.8,.2,1), opacity .22s'; stage.style.opacity = '';
    stage.style.transform = `translate(${st.tx}px,${st.ty}px) scale(${st.scale})`;
    setTimeout(() => { stage.style.transition = ''; }, 260);
  }
  function applyT() {
    clampT();
    scheduleHD();
    stage.style.transform = `translate(${st.tx}px,${st.ty}px) scale(${st.scale})`;
    // v1.0.177 : les pastilles/dômes ne dépendent que du zoom → pas redessinés à chaque déplacement du doigt (le glissement était lourd)
    if (!rafPending) { rafPending = true; requestAnimationFrame(() => { rafPending = false; if (mkScale !== st.scale) { mkScale = st.scale; renderMarkers(); if (typeof renderMeas === 'function') renderMeas(); } }); }
  }
  function toImg(cx, cy) {
    const r = viewer.getBoundingClientRect();
    return [(cx - r.left - st.tx) / st.scale, (cy - r.top - st.ty) / st.scale];
  }
  function zoomAt(cx, cy, factor) {
    if (!Number.isFinite(factor) || factor <= 0) return;
    const r = viewer.getBoundingClientRect();
    const ns = Math.max(st.fitScale, Math.min(st.fitScale * 48, st.scale * factor));
    const k = ns / st.scale;
    st.tx = (cx - r.left) - k * ((cx - r.left) - st.tx);
    st.ty = (cy - r.top) - k * ((cy - r.top) - st.ty);
    st.scale = ns; applyT();
  }

  // ---------- Rendu HD (plans PDF : redessin net de la zone visible) ----------
  // v1.0.46 : zoom sans tremblement — deux calques HD (double tampon), le nouveau apparaît en fondu par-dessus l'ancien,
  // et la zone rendue déborde de l'écran (marge) pour qu'un petit déplacement ne montre pas l'image floue
  const hdc = $$('.hd', el); let hdi = 0;
  const hd = { style: { set display(v) { if (v === 'none') hdc.forEach(c => { c.style.display = 'none'; c.style.opacity = 0; }); } } };
  function hdShow(src, left, top, w, h) {
    const cur = hdc[hdi], nx = hdc[hdi ^ 1];
    nx.width = src.width; nx.height = src.height; nx.getContext('2d').drawImage(src, 0, 0);
    Object.assign(nx.style, { display: 'block', left: left + 'px', top: top + 'px', width: w + 'px', height: h + 'px', zIndex: 2, transition: 'none', opacity: 0 });
    cur.style.zIndex = 1;
    requestAnimationFrame(() => { nx.style.transition = 'opacity .16s ease-out'; nx.style.opacity = 1; setTimeout(() => { if (hdc[hdi] !== cur) { cur.style.opacity = 0; cur.style.display = 'none'; cur.width = cur.height = 0; } }, 220); });   // v1.0.63 : l'ancien calque est vidé (mémoire)
    hdi ^= 1;
  }
  const HD_M = 0.25;   // marge rendue autour de l'écran (25 % de chaque côté)
  let pdfPage = null, pdfLoad = null, pdfLoadingTask = null, hdTimer = null, hdTask = null;
  let hdFail = 0, hdCap = 1;   // v1.0.269 : reprise automatique après un échec de rendu (résolution réduite)
  // retour au premier plan : Android peut avoir libéré les bitmaps des canvas → on masque le calque HD (l'image de base reste) et on le redessine
  { const onVis = () => { if (document.visibilityState === 'visible' && el.isConnected) { hdFail = 0; hdCap = 1; hd.style.display = 'none'; scheduleHD(); } }; document.addEventListener('visibilitychange', onVis); cleanups.push(() => document.removeEventListener('visibilitychange', onVis)); }
  let focusG = null;   // v1.0.86 : pin d'arrivée (depuis le tableau), suit le zoom, disparaît à la fermeture
  const freeCanvas = c => { try { c.width = 0; c.height = 0; } catch (e) {} };
  const releasePdf = () => {
    const task = pdfLoadingTask;
    pdfLoadingTask = pdfPage = null;
    if (task) task.destroy().catch(error => console.warn('Libération du plan PDF', error));
  };
  cleanups.push(() => { clearTimeout(hdTimer); if (hdTask) { try { hdTask.cancel(); } catch (e) {} } hdc.forEach(freeCanvas); releasePdf(); });
  function loadPdfPage() {
    if (pdfPage) return pdfPage;
    if (pdfLoad) return pdfLoad;
    pdfLoad = (async () => {
      if (closed || !plan.pdfFileId || !(await pdfReadyA())) return null;
      const f = await DB.get('files', plan.pdfFileId);
      if (closed || !f?.blob) return null;
      const data = new Uint8Array(await readWithPL(f.blob));
      if (closed) return null;
      pdfLoadingTask = pdfjsLib.getDocument({ data });
      const doc = await pdfLoadingTask.promise;
      if (closed) return null;
      const page = await doc.getPage(plan.pdfPage || 1);
      if (closed) return null;
      return (pdfPage = page);
    })().catch(error => {
      if (!closed) { releasePdf(); console.error('Chargement du plan PDF', error); }
      return null;
    }).finally(() => { pdfLoad = null; });
    return pdfLoad;
  }
  const isCad = !!(plan.dwgFileId || plan.dxfFileId);
  let cad = null, cadP = null;
  async function loadCad() {
    if (!isCad) return null; if (cad) return cad;
    if (!cadP) cadP = (async () => { try { const D = await cadOfPlan(plan); const [x0, y0, x1, y1] = D.box; cad = { D, x0, y0, x1, y1, s: W / (x1 - x0), hidden: plan.hiddenLayers || [] }; } catch (e) { console.warn('cad', e); } return cad; })();
    return cadP;
  }
  // DWG / DXF : la zone visible est redessinée en vectoriel → traits et textes nets à tous les zooms
  async function renderCadHD() {
    const C = await loadCad(); if (!C || g || !el.isConnected) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2), vw = viewer.clientWidth, vh = viewer.clientHeight, sc = st.scale, tx = st.tx, ty = st.ty;
    if (sc * dpr <= 1.05 && !C.hidden.length) { hd.style.display = 'none'; return; }
    const mx = Math.round(vw * HD_M), my = Math.round(vh * HD_M), RW = vw + 2 * mx, RH = vh + 2 * my;
    const c = document.createElement('canvas'); c.width = Math.round(RW * dpr); c.height = Math.round(RH * dpr);
    const gg = c.getContext('2d'); gg.fillStyle = '#fff'; gg.fillRect(0, 0, c.width, c.height); gg.lineJoin = gg.lineCap = 'round';
    const ix0 = (-tx - mx) / sc, iy0 = (-ty - my) / sc, ix1 = (vw + mx - tx) / sc, iy1 = (vh + my - ty) / sc;
    const clip = [C.x0 + ix0 / C.s, C.y1 - iy1 / C.s, C.x0 + ix1 / C.s, C.y1 - iy0 / C.s];
    cadPaint(canvasDev(gg, sc * dpr), C.D, { color: 'screen', lwMode: 'col', plotAll: true, hidden: C.hidden }, { x0: C.x0, y1: C.y1, k: C.s, ox: (tx + mx) / sc, oy: (ty + my) / sc, clip });
    if (closed || st.scale !== sc || st.tx !== tx || st.ty !== ty) return freeCanvas(c);
    hdShow(c, ix0, iy0, RW / sc, RH / sc); freeCanvas(c);
  }
  function scheduleHD() {
    if (isCad) { clearTimeout(hdTimer); hdTimer = setTimeout(renderCadHD, 180); return; }
    if (!plan.pdfFileId) return;
    clearTimeout(hdTimer);
    hdTimer = setTimeout(renderHD, 140);
  }
  async function renderHD() {
    if (closed) return;
    if (g || !el.isConnected) return scheduleHD();
    let dpr = Math.min(window.devicePixelRatio || 1, 2) * hdCap;   // v1.0.63 : 2 au lieu de 3 (P30 Pro) — net, et 2 fois moins de mémoire
    if (st.scale * dpr <= (lite ? 0.75 : 1.05)) { hd.style.display = 'none'; return; } // l'image de base suffit
    const page = await loadPdfPage();
    if (!page || closed) return;
    const vw = viewer.clientWidth, vh = viewer.clientHeight;
    dpr = Math.max(0.5, Math.min(dpr, 2048 / Math.max(vw, vh, 1)));   // v1.0.116 : limite de 2048 px de côté (mémoire du téléphone)
    const r0 = W / page.getViewport({ scale: 1 }).width;
    const sc = st.scale, tx = st.tx, ty = st.ty;
    let mx = Math.round(vw * HD_M), my = Math.round(vh * HD_M);
    if ((vw + 2 * mx) * (vh + 2 * my) * dpr * dpr > (navigator.deviceMemory && navigator.deviceMemory <= 2 ? 3e6 : 6e6)) { mx = my = 0; }   // limite mémoire des téléphones (3 Mpx si ≤ 2 Go)
    const vp = page.getViewport({ scale: r0 * sc * dpr, offsetX: (tx + mx) * dpr, offsetY: (ty + my) * dpr });
    const c = document.createElement('canvas');
    c.width = Math.round((vw + 2 * mx) * dpr); c.height = Math.round((vh + 2 * my) * dpr);
    if (hdTask) { try { hdTask.cancel(); } catch (e) {} }
    let job;
    try {
      job = hdTask = page.render({ canvasContext: c.getContext('2d'), viewport: vp, background: 'white' });
      await job.promise;
    }
    catch (e) {   // annulé (nouveau geste) : rien ; échec réel (mémoire…) : le dernier rendu reste affiché, on retente moins fin (2 fois) puis on garde l'image de base
      freeCanvas(c); if (closed || e?.name === 'RenderingCancelledException') return;
      if (++hdFail <= 2) { hdCap *= 0.6; return scheduleHD(); }
      console.warn('Rendu HD du plan PDF', e);
      return;
    } finally { if (hdTask === job) hdTask = null; }
    hdFail = 0; hdCap = Math.min(1, hdCap * 1.25);
    if (closed) return freeCanvas(c);
    if (st.scale !== sc || st.tx !== tx || st.ty !== ty) { freeCanvas(c); return scheduleHD(); }   // l'écran a bougé pendant le rendu : on recommence
    hdShow(c, (-tx - mx) / sc, (-ty - my) / sc, (vw + 2 * mx) / sc, (vh + 2 * my) / sc); freeCanvas(c);
  }

  // ---------- Mesures : distance, surface, périmètre, coordonnées (aimantation sur les extrémités des DWG/DXF) ----------
  const gMeas = $('.g-meas', el);
  const M = { on: false, mode: 'dist', pts: [], calib: null, snapPts: null };
  const unitM = async () => {   // mètres par pixel de l'image
    if (isCad) { const C = await loadCad(); if (C) { const span = Math.max(C.x1 - C.x0, C.y1 - C.y0), u = DXF_UNITS[C.D.ins] || (span > 2000 ? 0.001 : 1); return u / C.s; } }
    return plan.calib || null;
  };
  async function buildSnap() {
    if (M.snapPts || !isCad) return; const C = await loadCad(); if (!C) return;
    const hid = new Set(C.hidden), arr = [];
    for (const p of C.D.prims) { if (p.t !== 'pl' || hid.has(p.layer)) continue; const P = p.pts; for (let i = 0; i < P.length; i++) { arr.push((P[i][0] - C.x0) * C.s, (C.y1 - P[i][1]) * C.s); if (i && P.length < 6) arr.push(((P[i][0] + P[i - 1][0]) / 2 - C.x0) * C.s, (C.y1 - (P[i][1] + P[i - 1][1]) / 2) * C.s); } }
    M.snapPts = new Float32Array(arr);
  }
  function snap(x, y) {
    const A = M.snapPts; if (!A) return [x, y, false]; const tol = 16 / st.scale; let bd = tol * tol, bx = x, by = y, hit = false;
    for (let i = 0; i < A.length; i += 2) { const dx = A[i] - x, dy = A[i + 1] - y, d = dx * dx + dy * dy; if (d < bd) { bd = d; bx = A[i]; by = A[i + 1]; hit = true; } }
    return [bx, by, hit];
  }
  const fmtL = (m) => m >= 1000 ? (m / 1000).toFixed(3) + ' km' : m >= 1 ? m.toFixed(2) + ' m' : (m * 100).toFixed(1) + ' cm';
  const fmtA = (a) => a >= 1e4 ? (a / 1e4).toFixed(2) + ' ha' : a.toFixed(2) + ' m²';
  let measK = null;
  function renderMeas() {
    if (!M.on) { gMeas.innerHTML = ''; return; }
    const k = 1 / st.scale, P = M.pts, fs = 13 * k, sw = 2.2 * k, r = 5 * k, mk = measK || 0;
    let h = '';
    if (P.length > 1) { const pts = (M.mode === 'area' && P.length > 2 ? [...P, P[0]] : P).map(q => q.join(',')).join(' ');
      if (M.mode === 'area' && P.length > 2) h += `<polygon points="${P.map(q => q.join(',')).join(' ')}" fill="rgba(37,99,235,.18)" stroke="none"/>`;
      h += `<polyline points="${pts}" fill="none" stroke="#fff" stroke-width="${sw * 2.2}" stroke-linejoin="round"/><polyline points="${pts}" fill="none" stroke="${M.calib ? '#f59e0b' : '#2563eb'}" stroke-width="${sw}" stroke-linejoin="round" ${M.mode === 'area' ? '' : ''}/>`;
      if (mk) for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]) * mk, mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
        h += `<g transform="translate(${mx},${my})"><rect x="${-fs * 2.4}" y="${-fs * 0.85}" width="${fs * 4.8}" height="${fs * 1.5}" rx="${fs * .4}" fill="#111827" opacity=".85"/><text y="${fs * .35}" text-anchor="middle" font-size="${fs}" font-weight="700" fill="#fff" font-family="Arial">${fmtL(L)}</text></g>`; } }
    h += P.map((q, i) => `<circle cx="${q[0]}" cy="${q[1]}" r="${r}" fill="${i === P.length - 1 ? '#f59e0b' : '#2563eb'}" stroke="#fff" stroke-width="${1.6 * k}"/>`).join('');
    gMeas.innerHTML = h;
  }
  function measResult() {
    const P = M.pts, mk = measK; if (!mk) return { txt: M.calib ? 'Touchez les 2 extrémités d’une cote connue' : 'Échelle inconnue : étalonnez d’abord', v: '' };
    let len = 0; for (let i = 1; i < P.length; i++) len += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
    if (M.mode === 'dist') return { txt: P.length < 2 ? 'Touchez les points à mesurer' : `📏 ${fmtL(len * mk)}${P.length > 2 ? ` (${P.length - 1} segments)` : ''}`, v: fmtL(len * mk) };
    if (P.length < 3) return { txt: 'Touchez les sommets de la surface', v: '' };
    let a = 0; for (let i = 0; i < P.length; i++) { const p1 = P[i], p2 = P[(i + 1) % P.length]; a += p1[0] * p2[1] - p2[0] * p1[1]; }
    const per = len + Math.hypot(P[0][0] - P[P.length - 1][0], P[0][1] - P[P.length - 1][1]);
    return { txt: `⬛ ${fmtA(Math.abs(a) / 2 * mk * mk)} · périmètre ${fmtL(per * mk)}`, v: `${fmtA(Math.abs(a) / 2 * mk * mk)} (périmètre ${fmtL(per * mk)})` };
  }
  async function measBar() {
    let b = $('.meas-bar', el);
    if (!M.on) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('div'); b.className = 'meas-bar'; el.appendChild(b); }
    measK = M.calib ? null : await unitM();
    const R = measResult(), C = isCad && cad, last = M.pts[M.pts.length - 1];
    const xy = C && last ? `X ${(C.x0 + last[0] / C.s).toFixed(2)} · Y ${(C.y1 - last[1] / C.s).toFixed(2)}` : '';
    b.innerHTML = `<div class="mb-seg"><button data-m="dist" class="${M.mode === 'dist' ? 'on' : ''}">📏 Distance</button><button data-m="area" class="${M.mode === 'area' ? 'on' : ''}">⬛ Surface</button>${isCad ? '' : `<button data-m="cal" class="${M.calib ? 'on' : ''}">📐 Étalonner</button>`}</div>
      <div class="mb-v">${R.txt}${xy ? `<small>${xy}</small>` : ''}</div>
      <div class="mb-act"><button data-x="undo" ${M.pts.length ? '' : 'disabled'}>↶</button><button data-x="clr" ${M.pts.length ? '' : 'disabled'}>Effacer</button><button data-x="cp" ${R.v ? '' : 'disabled'}>Copier</button><button data-x="end">Fermer</button></div>`;
    $$('[data-m]', b).forEach(x => x.onclick = () => { const m = x.dataset.m; if (m === 'cal') { M.calib = M.calib ? null : 'pick'; M.pts = []; if (M.calib) toast('Touchez les 2 extrémités d’une cote dont vous connaissez la longueur'); } else { if (M.mode !== m) M.pts = []; M.mode = m; M.calib = null; } measBar(); renderMeas(); });
    $$('[data-x]', b).forEach(x => x.onclick = async () => { const a = x.dataset.x; if (a === 'undo') M.pts.pop(); if (a === 'clr') M.pts = []; if (a === 'cp') { try { await navigator.clipboard.writeText(R.v); toast('Copié ✓'); } catch (e) { toast(R.v); } } if (a === 'end') return measToggle(false); measBar(); renderMeas(); });
  }
  async function measToggle(on) {
    M.on = on; M.pts = []; M.calib = null; st.tool = on ? 'measure' : 'pan'; renderTools();
    if (on) { buildSnap(); if (!isCad && !plan.calib) { M.calib = 'pick'; toast('Étalonnage : touchez les 2 extrémités d’une cote connue'); } }
    $('[data-a=meas]', el)?.classList.toggle('on', on); await measBar(); renderMeas();
  }
  async function measTap(x, y) {
    const [sx, sy, hit] = snap(x, y); if (hit) { try { navigator.vibrate && navigator.vibrate(8); } catch (e) {} }
    M.pts.push([sx, sy]);
    if (M.calib && M.pts.length === 2) {
      const px = Math.hypot(M.pts[1][0] - M.pts[0][0], M.pts[1][1] - M.pts[0][1]);
      const r = await formSheet('Étalonnage', [{ name: 'l', label: 'Longueur réelle de ce segment (en mètres)', type: 'number', placeholder: 'Ex : 5.40' }], { okLabel: 'Valider' });
      const L = r && parseFloat(String(r.l).replace(',', '.'));
      if (L > 0 && px > 0) { plan.calib = L / px; await DB.put('plans', plan); toast('Échelle enregistrée pour ce plan ✓'); }
      M.calib = null; M.pts = [];
    }
    await measBar(); renderMeas();
  }
  // calques (DWG / DXF)
  async function cadLayers() {
    const C = await loadCad(); if (!C) return toast('Plan AutoCAD illisible');
    const names = Object.keys(C.D.layers).sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
    for (;;) {
      const v = await menu('Calques (toucher pour afficher / masquer)', [{ label: 'Tout afficher', icon: 'eye', value: '__all' }, ...names.map(n => ({ label: `${C.hidden.includes(n) ? '◻' : '☑'} ${n}`, value: n, swatch: C.D.layers[n].color || undefined }))]);
      if (!v) break;
      if (v === '__all') C.hidden = []; else C.hidden = C.hidden.includes(v) ? C.hidden.filter(x => x !== v) : [...C.hidden, v];
    }
    plan.hiddenLayers = C.hidden; await DB.put('plans', plan); M.snapPts = null; if (M.on) buildSnap();
    const ld = loading('Mise à jour du plan…');
    try { const { canvas } = cadRaster(C.D, Math.max(W, H), { hidden: C.hidden }); const url = URL.createObjectURL(await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.9))); $$('img', stage).concat($$('.lst img', el)).forEach(im => im.src = url); } finally { ld.close(); }
    renderCadHD();
  }
  async function cadFind() {
    const C = await loadCad(); if (!C) return;
    const r = await formSheet('Rechercher dans le plan', [{ name: 'q', label: 'Texte (repère, cote, nom de local…)', placeholder: 'Ex : P12, R+3, V14' }], { okLabel: 'Chercher' }); if (!r || !r.q) return;
    const q = normQ(r.q), hits = C.D.prims.filter(p => p.t === 'tx' && normQ(p.s).includes(q)).slice(0, 40);
    if (!hits.length) return toast('Aucun texte trouvé');
    const i = hits.length === 1 ? 0 : await menu(`${hits.length} résultat(s)`, hits.map((p, k) => ({ label: p.s, icon: 'search', value: String(k) })));
    if (i == null) return; const p = hits[+i], ix = (p.p[0] - C.x0) * C.s, iy = (C.y1 - p.p[1]) * C.s;
    const vw = viewer.clientWidth, vh = viewer.clientHeight; st.scale = Math.max(st.fitScale * 6, st.scale); st.tx = vw / 2 - ix * st.scale; st.ty = vh / 2 - iy * st.scale; applyT();
    gPrev.innerHTML = `<circle cx="${ix}" cy="${iy}" r="${40 / st.scale}" fill="none" stroke="#f59e0b" stroke-width="${4 / st.scale}"><animate attributeName="r" values="${20 / st.scale};${60 / st.scale};${20 / st.scale}" dur="1.2s" repeatCount="3"/></circle>`; setTimeout(() => { gPrev.innerHTML = ''; }, 3800);
  }

  // ---------- Loupe (voir sous le doigt pendant le dessin) ----------
  const loupe = $('.loupe', el), lst = $('.lst', el), lAnn = $('.l-ann', el), lPrev = $('.l-prev', el);
  function showLoupe(cx, cy) {
    const r = viewer.getBoundingClientRect();
    const [x, y] = toImg(cx, cy);
    const Z = st.scale * 2.5, R = 65;
    const li = $('img[data-lsrc]', lst); if (li && !li.getAttribute('src')) li.src = src;   // loupe : image pleine résolution (nette au zoom), chargée seulement au premier dessin   // v1.0.63 : image de la loupe chargée seulement si on s'en sert
    lst.style.transform = `translate(${R - x * Z}px,${R - y * Z}px) scale(${Z})`;
    lPrev.innerHTML = gPend.innerHTML + gPrev.innerHTML;   // la polyligne en cours et le trait sous le doigt
    if (loupe.style.display !== 'block' || lAnnV !== annV) { lAnn.innerHTML = gAnn.innerHTML; lAnnV = annV; loupe.style.display = 'block'; }
    const nearTopLeft = (cx - r.left) < 170 && (cy - r.top) < 190;
    loupe.style.left = nearTopLeft ? 'auto' : '10px';
    loupe.style.right = nearTopLeft ? '74px' : 'auto';
  }
  function hideLoupe() { loupe.style.display = 'none'; }
  let annV = 0, lAnnV = -1, editRaf = 0;

  try { const sv = JSON.parse(localStorage.getItem('viewFilters') || 'null'); if (sv) { st.filters = { ...st.filters, ...(sv.filters || {}) }; st.annHide = sv.annHide || []; st.pillHide = sv.pillHide || []; } } catch (e) {}
  // ---------- Rendering ----------
  function renderAnnots() {
    annV++;
    gAnn.style.display = st.filters.annots ? '' : 'none';
    plan.annotations.forEach(normAnnot);
    gAnn.innerHTML = plan.annotations.filter(a => !st.annHide.includes(a.hue || a.color)).map(annotSVG).join('');
  }
  // v1.0.75 : pin photo = pointe rouge avec une icône appareil photo (sans cercle autour) ; un chiffre si plusieurs photos
  function photoPinSVG(n) {
    return `<path d="M0,0 C-4,-10 -13,-14 -13,-27 A13,13 0 1 1 13,-27 C13,-14 4,-10 0,0Z" fill="#dc2626" stroke="#fff" stroke-width="2"/>
      <rect x="-8" y="-33" width="16" height="11" rx="2" fill="#fff"/><rect x="-3" y="-35" width="6" height="3" rx="1" fill="#fff"/><circle cx="0" cy="-27.5" r="3.4" fill="#dc2626"/>
      ${n ? `<circle cx="13" cy="-36" r="7" fill="#111" stroke="#fff" stroke-width="1.2"/><text x="13" y="-32.5" text-anchor="middle" font-size="9" font-weight="700" fill="#fff" font-family="Arial">${n}</text>` : ''}`;
  }
  function redPinSVG(n) {
    return `<path d="M0,0 C-4,-10 -13,-14 -13,-27 A13,13 0 1 1 13,-27 C13,-14 4,-10 0,0Z" fill="#dc2626" stroke="#fff" stroke-width="2"/>
      <circle cx="0" cy="-27" r="4.5" fill="#fff"/>
      ${n ? `<circle cx="13" cy="-36" r="7" fill="#111" stroke="#fff" stroke-width="1.2"/><text x="13" y="-32.5" text-anchor="middle" font-size="9" font-weight="700" fill="#fff" font-family="Arial">${n}</text>` : ''}`;
  }
  function renderMarkers() {
    const m = pinM();
    updAlertBadge();
    if (focusG && ctx.focus) focusG.setAttribute('transform', `translate(${ctx.focus.x} ${ctx.focus.y}) scale(${m / st.scale})`);   // v1.0.86 : ne reste pas grand en zoomant
    const s = m / st.scale;
    const showLabel = m >= 0.45, showCount = m >= 0.3;
    gTasks.style.display = st.filters.tasks ? '' : 'none';
    gLinks.style.display = st.filters.links ? '' : 'none';
    gTasks.innerHTML = st.tasks.filter(t => t.planId === plan.id && t.x != null).map(t => {
      const c = (STATUS[t.status] || STATUS.open).color;
      return `<g transform="translate(${t.x},${t.y}) scale(${s})">
        <path d="M0,0 C-4,-10 -14,-14 -14,-26 A14,14 0 1 1 14,-26 C14,-14 4,-10 0,0Z" fill="${c}" stroke="#fff" stroke-width="2"/>
        ${m >= 0.25 ? `<text x="0" y="-21" text-anchor="middle" font-size="12" font-weight="700" fill="#fff" font-family="Arial">${t.num}</text>` : ''}</g>`;
    }).join('');
    gTasks.innerHTML += st.tool === 'loc' && typeof Localisation !== 'undefined' ? Localisation.locs(App.project).filter(l => l.planId === plan.id && l.x != null).map(l => `<g transform="translate(${l.x},${l.y}) scale(${s * 0.5})"><path d="M0,0 C-3,-7 -9,-10 -9,-18 A9,9 0 1 1 9,-18 C9,-10 3,-7 0,0Z" fill="#0f766e" stroke="#fff" stroke-width="1.5"/><circle cx="0" cy="-18" r="3" fill="#fff"/>${m >= 0.45 ? `<text x="0" y="6" text-anchor="middle" font-size="9" font-weight="700" fill="#111" paint-order="stroke" stroke="#fff" stroke-width="2.5">${esc(l.name)}</text>` : ''}</g>`).join('') : '';
    gLinks.innerHTML = PILL_DEFS + st.links.filter(l => l.planId === plan.id && (l.kind !== 'local' || (st.filters.pills !== false && !st.pillHide.includes(pillKey(l)) && (st.showAllPts || !ptHideFuture() || ptActive(l))))).map(l => {
      const n = showCount ? (l.kind === 'plansbox' ? plansboxCount(l) : l.kind === 'photonote' ? (typeof pnCount === 'function' ? pnCount(l) : (l.photos || []).length) + (l.notes || []).length : (l.items || []).length) : 0;
      const ls = 1 / st.scale;
      const [px, py] = linkXY(l);
      if (focusG && ctx.focus && Math.hypot(px - ctx.focus.x, py - ctx.focus.y) < 2) return '';   // v1.0.86 : un seul pin pendant l'arrivée
      if (l.kind === 'planlink') { const mL = pinL(); return `<g transform="translate(${px},${py}) scale(${mL / st.scale})">
        <circle r="17" fill="#1e88e5" stroke="#fff" stroke-width="2.4"/>
        <g transform="scale(1.05) translate(-12,-12)" fill="none" stroke="#fff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z"/><circle cx="12" cy="12" r="3" fill="#fff"/></g>
        <g transform="rotate(${+l.rot || 0})"><path d="M20,-6.5L29,0L20,6.5Z" fill="#1e88e5" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></g>
        ${mL >= 0.35 ? `<text x="0" y="31" text-anchor="middle" font-size="12" fill="#1e88e5" font-weight="700" font-family="Arial" paint-order="stroke" stroke="#fff" stroke-width="3">${esc(l.name)}</text>` : ''}</g>`; }
      if (l.kind === 'plansbox') { const P = pinLook(l); return `<g transform="translate(${px},${py}) scale(${s})">
        <rect x="-17" y="-17" width="34" height="34" rx="9" fill="${P.c}" stroke="#fff" stroke-width="2.4"/><text x="0" y="6.5" text-anchor="middle" font-size="18">${P.e}</text>
        ${n ? `<circle cx="16" cy="-16" r="9" fill="#111" stroke="#fff" stroke-width="1.5"/><text x="16" y="-12" text-anchor="middle" font-size="11" font-weight="700" fill="#fff" font-family="Arial">${n}</text>` : ''}
        ${showLabel ? `<text x="0" y="32" text-anchor="middle" font-size="12" fill="${P.c}" font-weight="700" font-family="Arial" paint-order="stroke" stroke="#fff" stroke-width="3">${esc(l.name)}</text>` : ''}</g>`; }
      if (l.kind === 'recpin') return `<g transform="translate(${px},${py}) scale(${Math.max(0.3, m) / st.scale})">${redPinSVG(0)}
        ${showLabel ? `<text x="0" y="16" text-anchor="middle" font-size="12" fill="#b91c1c" font-weight="700" font-family="Arial" paint-order="stroke" stroke="#fff" stroke-width="3">${esc(l.name)}</text>` : ''}</g>`;
      if (l.kind === 'photonote') return `<g transform="translate(${px},${py}) scale(${Math.max(0.3, m) / st.scale})">${photoPinSVG(n)}
        ${showLabel ? `<text x="0" y="16" text-anchor="middle" font-size="12" fill="#b91c1c" font-weight="700" font-family="Arial" paint-order="stroke" stroke="#fff" stroke-width="3">${esc(l.name)}</text>` : ''}</g>`;
      const P = pinLook(l);
      // local technique : pastille (pill) au nom du local, couleur selon l'état (vert = loin, rouge = proche / en retard, ✓ = terminé)
      // pastille unifiée : signal + « local » ou « ouvrage » + nom ; couleur d'état ; halo lumineux
      if (l.kind === 'local' || l.kind === 'recpin') {
        // panneau de signalisation : planche avec cadre doré victorien, verre ; la couleur = état ; dates écrites dedans
        const lk = l.kind === 'local' ? localPillLook(l) : { c: P.c, pulse: false, alert: null };
        // dézoom : le panneau rétrécit (le zoom avant le ramène à sa taille)
        const bk = Math.min(2.5, Math.max(0.3, st.scale / ((st.fitScale || 1) * 1.6)));   // zoom avant : grandit ; dézoom : rétrécit
        const name = esc(String(l.name || 'local').slice(0, 22));
        const fdt = (iso) => iso ? String(iso).split('-').reverse().join('/') : '';
        const dl = [];
        if (l.kind === 'local') {
          if (l.start) dl.push(`Déb. ${fdt(l.start)}`);
          if (l.due) dl.push(`Fin ${fdt(l.due)}`);
          if (l.started) dl.push(`Dém. ${fdt(l.started)}`);
          if (l.due && !l.finished) { const dd = ptDueDays(l); dl.push(dd < 0 ? `Ret. ${-dd} j` : `Reste ${dd} j`); }
          if (l.dueCo && !l.finished) dl.push(`Soc. ${fdt(l.dueCo)}`);
        }
        if (l.kind === 'local' && l.look === 'disc') {
          const rc = lk.c;
          return `<g transform="translate(${px},${py}) scale(${s * bk})"><g transform="scale(.5)">
          <ellipse cx="0" cy="0" rx="8" ry="3" fill="#000" fill-opacity=".25"/>
          <rect x="-2.5" y="-34" width="5" height="34" rx="2" fill="#475569"/>
          <g filter="url(#pillGlow)"><circle cx="0" cy="-52" r="22" fill="${rc}" stroke="#b45309" stroke-width="6"/><circle cx="0" cy="-52" r="22" fill="url(#ptGlass)"/></g>
          <circle cx="0" cy="-52" r="6" fill="#fff"/></g>
          ${showLabel ? `<text x="0" y="12" text-anchor="middle" font-size="12" font-weight="700" fill="#111" font-family="Arial" paint-order="stroke" stroke="#fff" stroke-width="3">${name}</text>` : ''}</g>`;
        }
        if (l.kind === 'local' && l.look !== 'board') {
          // gyrophare : base noire, dôme de la couleur de l'état, lampe qui tourne et halo qui pulse (selon l'alerte) — couleur réglable (« Couleurs des états »)
          const rc = lk.c, al = lk.alert;
          const dur = al === 'red' ? '.7s' : al === 'co' ? '1.1s' : al === 'client' ? '1.6s' : al === 'green' ? '1.3s' : al === 'purple' ? '2.2s' : '';
          const dd = l.due && !l.finished ? ptDueDays(l) : null;
          const ddc = l.dueCo && !l.finished && typeof avDaysTo === 'function' ? avDaysTo(l.dueCo) : null;
          const lt0 = (al === 'red' || al === 'co') ? ptLate(l) : null;
          const sub = lt0 ? (lt0.al === 'red' ? `Retard ${lt0.days} j` : `Retard ${lt0.kind} ${lt0.days} j`) : al === 'client' ? 'Attente client' : '';
          const dome = 'M-12.5,-10 L-12.5,-21 A12.5,15 0 0 1 12.5,-21 L12.5,-10 A12.5,4.2 0 0 1 -12.5,-10Z';
          return `<g transform="translate(${px},${py}) scale(${s * bk * 0.45})">
          <ellipse cx="0" cy="0" rx="17" ry="5.5" fill="#000" fill-opacity=".28"/>
          <path d="M-16,-3 L-16,-10 L16,-10 L16,-3 A16,5.5 0 0 1 -16,-3Z" fill="#111827"/>
          <ellipse cx="0" cy="-10" rx="16" ry="5.5" fill="#374151" stroke="#9ca3af" stroke-opacity=".5"/>
          ${dur ? `<circle cx="0" cy="-23" r="22" fill="${rc}" fill-opacity=".2" filter="url(#pillGlow)"><animate attributeName="r" values="15;26;15" dur="${dur}" repeatCount="indefinite"/><animate attributeName="fill-opacity" values=".06;.3;.06" dur="${dur}" repeatCount="indefinite"/></circle>` : ''}
          <g filter="url(#pillGlow)">
            <path d="${dome}" fill="${rc}" fill-opacity=".94" stroke="#fff" stroke-opacity=".55" stroke-width="1">${dur ? `<animate attributeName="fill-opacity" values=".7;1;.7" dur="${dur}" repeatCount="indefinite"/>` : ''}</path>
            <path d="${dome}" fill="url(#ptGlass)"/>
          </g>
          <g transform="translate(0,-21)"><g>${dur ? `<animateTransform attributeName="transform" type="scale" values="1 1;.12 1;1 1;.12 1;1 1" dur="${dur === '.7s' ? '.7s' : '1.6s'}" repeatCount="indefinite"/>` : ''}<rect x="-8" y="-2.6" width="16" height="5.2" rx="2.6" fill="#fff" fill-opacity=".95"/></g></g>
          <ellipse cx="-5.5" cy="-29" rx="2.6" ry="6.5" fill="#fff" fill-opacity=".4" transform="rotate(-18 -5.5 -29)"/>
          ${(() => { const bg = (y, c, n) => `<g transform="translate(23,${y})"><circle r="9" fill="${c}" stroke="#fff" stroke-width="1.6"/><text y="3.6" text-anchor="middle" font-size="${n > 9 ? 8.5 : 10.5}" font-weight="800" fill="#fff" font-family="Arial">${n > 99 ? '99+' : n}</text></g>`;
            return (ddc != null && ddc < 0 ? bg(-34, '#dc2626', -ddc) : '') + (dd != null && dd < 0 ? bg(ddc != null && ddc < 0 ? -14 : -34, '#f97316', -dd) : ''); })()}
          ${showLabel ? `<text x="0" y="17" text-anchor="middle" font-size="10" font-weight="700" fill="#111" font-family="Arial" paint-order="stroke" stroke="#fff" stroke-width="3">${name}</text>` : ''}
          ${showLabel && sub ? `<text x="0" y="30" text-anchor="middle" font-size="8" font-weight="700" fill="${rc}" font-family="Arial" paint-order="stroke" stroke="#fff" stroke-width="3">${esc(sub)}</text>` : ''}</g>`;
        }
        const W = 180, H = 46 + dl.length * 17, top = -40 - H;
        const txt = dl.map((t, i) => `<text x="0" y="${top + 48 + i * 17}" text-anchor="middle" font-size="14" font-weight="700" fill="#fff" font-family="Arial" paint-order="stroke" stroke="#111" stroke-width="3">${esc(t)}</text>`).join('');
        return `<g transform="translate(${px},${py}) scale(${s * bk})">
          <g transform="scale(.36)">
          <ellipse cx="0" cy="0" rx="10" ry="3.5" fill="#000" fill-opacity=".25"/>
          <rect x="-3.5" y="-40" width="7" height="40" rx="2" fill="#475569"/>
          ${lk.alert === 'red' ? `<rect x="${-W / 2}" y="${top}" width="${W}" height="${H}" rx="14" fill="none" stroke="#ef4444" stroke-width="5" filter="url(#pillGlow)"><animate attributeName="stroke-opacity" values=".25;1;.25" dur="1.2s" repeatCount="indefinite"/></rect>` : ''}
          <g filter="url(#pillGlow)">
            <rect x="${-W / 2}" y="${top}" width="${W}" height="${H}" rx="14" fill="${lk.c}" fill-opacity=".92" stroke="#fbbf24" stroke-width="3"/>
            <rect x="${-W / 2}" y="${top}" width="${W}" height="${H}" rx="14" fill="url(#ptGlass)"/>
            <rect x="${-W / 2 + 6}" y="${top + 6}" width="${W - 12}" height="${H - 12}" rx="10" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="1.2"/>
          </g>
          ${lk.alert === 'red' ? `<g filter="url(#pillGlow)">
            <rect x="${-W / 2 + 22}" y="${top - 10}" width="${W / 2 - 28}" height="11" rx="5.5" fill="#ef4444"><animate attributeName="opacity" values="1;.12;1" dur=".6s" repeatCount="indefinite"/></rect>
            <rect x="6" y="${top - 10}" width="${W / 2 - 28}" height="11" rx="5.5" fill="#3b82f6"><animate attributeName="opacity" values=".12;1;.12" dur=".6s" repeatCount="indefinite"/></rect></g>` : ''}
          ${lk.alert === 'green' ? `<g filter="url(#pillGlow)">
            <rect x="${-W / 2 + 22}" y="${top - 10}" width="${W / 2 - 28}" height="11" rx="5.5" fill="#22c55e"><animate attributeName="opacity" values="1;.15;1" dur="1.4s" repeatCount="indefinite"/></rect>
            <rect x="6" y="${top - 10}" width="${W / 2 - 28}" height="11" rx="5.5" fill="#f59e0b"><animate attributeName="opacity" values=".15;1;.15" dur="1.4s" repeatCount="indefinite"/></rect></g>` : ''}
          <text x="0" y="${top + 30}" text-anchor="middle" font-size="18" font-weight="700" fill="#fff" font-family="Arial" paint-order="stroke" stroke="#111" stroke-width="3">${name}</text>
          ${txt}
          </g></g>`;
      }
      return `<g transform="translate(${px},${py}) scale(${s})">${linkPin(P.c, n, P.e)}
        ${showLabel ? `<text x="0" y="16" text-anchor="middle" font-size="12" fill="${P.c}" font-weight="700" font-family="Arial" paint-order="stroke" stroke="#fff" stroke-width="3">${esc(l.name)}</text>` : ''}</g>`;
    }).join('');
    if (typeof drawPending === 'function' && st.pend) drawPending();
    if (typeof renderSel === 'function' && (st.sel >= 0 || st.selPin)) renderSel();
    const info = $('.vb-info', el);
    const nt = st.tasks.filter(t => t.planId === plan.id).length, nl = st.links.filter(l => l.planId === plan.id).length;
    info.textContent = `${nt} tâche(s) · ${nl} lien(s) · ${plan.annotations.length} annotation(s)`;
  }
  const linkXY = (l) => l.shape === 'zone' ? [l.x + l.w / 2, l.y + l.h / 2] : [l.x, l.y];
  function linkPin(color, n, emoji) {
    return `<path d="M0,0 C-5,-12 -17,-17 -17,-31 A17,17 0 1 1 17,-31 C17,-17 5,-12 0,0Z" fill="${color}" stroke="#fff" stroke-width="2"/>
      ${emoji ? `<text x="0" y="-25" text-anchor="middle" font-size="17">${emoji}</text>` : `<g transform="translate(-8,-39) scale(.67)" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round">${ICONS.link}</g>`}
      ${n ? `<circle cx="15" cy="-44" r="9" fill="#111" stroke="#fff" stroke-width="1.5"/><text x="15" y="-40" text-anchor="middle" font-size="11" font-weight="700" fill="#fff" font-family="Arial">${n}</text>` : ''}`;
  }
  function linkBadge(color, n) {
    return `<rect x="-15" y="-15" width="30" height="30" rx="8" fill="${color}" stroke="#fff" stroke-width="2"/>
      <g transform="translate(-9,-9) scale(.75)" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round">${ICONS.link}</g>
      ${n ? `<circle cx="14" cy="-14" r="9" fill="#111" stroke="#fff" stroke-width="1.5"/><text x="14" y="-10" text-anchor="middle" font-size="11" font-weight="700" fill="#fff" font-family="Arial">${n}</text>` : ''}`;
  }

  async function reloadData() {
    st.tasks = await DB.byProject('tasks', plan.projectId);
    st.links = (await DB.byProject('links', plan.projectId)).filter(l => l.kind !== 'local' || (l.planId === plan.id && l.x != null));   // locaux posés sur ce plan (point d'intérêt) : affichés en panneau
    renderMarkers();
  }

  let saveT = null;
  function saveAnnots() {
    clearTimeout(saveT);
    saveT = setTimeout(() => DB.put('plans', plan), 300);
  }
  function pushUndo() {
    st.undo.push(JSON.stringify(plan.annotations));
    if (st.undo.length > 50) st.undo.shift();
  }

  // ---------- Outils (barre compacte façon Fieldwire) ----------
  const SHAPES = [
    ['free', 'pen', 'Main levée'], ['line', 'line', 'Ligne'], ['poly', 'poly', 'Polyligne'], ['rect', 'rect', 'Rectangle'],
    ['ellipse', 'circle', 'Cercle'], ['disc', 'disc', 'Cercle plein'], ['box', 'box', 'Rect. plein'], ['cloud', 'cloud', 'Nuage'],
    ['arrow', 'arrow', 'Flèche'], ['text', 'text', 'Texte'],
  ];
  const TOOLS = [
    ['pan', 'hand', 'Déplacer'], ['pin', 'pin', 'Tâche'], ['link', 'link', 'Élément'], ['pill', 'dome', 'Point d\'intérêt'], ['loc', 'pin', 'Localiser'], ['planlink', 'coupe', 'Coupe / lien plan'], ['plansbox', 'plans', 'Plans de l\'ouvrage'], ['photonote', 'camera', 'Pin photos (dossiers)'],
    ['draw', 'pen', 'Dessin'], ['select', 'cursor', 'Modifier'], ['erase', 'eraser', 'Gomme'],
  ];
  // v1.0.262 : « Élément », « Coupe » et « Photos » sont regroupés sous un seul bouton (menu moins long) ; le bouton montre l'outil du groupe en cours
  const GRP_LINK = ['link', 'planlink', 'photonote'];
  const shapeInfo = () => SHAPES.find(x => x[0] === st.shape) || SHAPES[0];
  const TWO_PT = ['line', 'rect', 'ellipse', 'cloud', 'arrow', 'disc', 'box'];
  Object.defineProperty(st, 'color', { get: () => shadeHex(st.hue, st.shade), set: (v) => { st.hue = v; st.shade = -0.5; }, configurable: true });
  function hintText() {
    if (st.tool === 'pin') return 'Touchez pour placer une tâche';
    if (st.tool === 'link') return 'Touchez pour placer un élément';
    if (st.tool === 'pill') return 'Touchez le plan pour placer un point d\'intérêt';
    if (st.tool === 'loc') return '📍 Touchez le plan pour placer un local (tout petit pin, visible seulement à la recherche)';
    if (st.tool === 'photonote') return '📷 Touchez le plan pour placer un pin photos (dossiers : Porte provisoire, Brique, Nettoyage…)';
    if (st.tool === 'plansbox') return 'Touchez pour placer un pin « Plans » (zones → parties d\'ouvrage → PDF)';
    if (st.tool === 'planlink') return 'Touchez pour placer un lien (PDF de coupe, plan…)';
    if (st.tool === 'erase') return 'Touchez un dessin pour l\'effacer';
    if (st.tool === 'select') return st.selPin ? '' : st.sel >= 0 ? 'Glissez les points · glissez le dessin pour le déplacer' : 'Touchez un pin ou un dessin pour le modifier / déplacer / supprimer';
    if (st.tool === 'draw') {
      if (st.shape === 'free') return 'Dessinez · 2 doigts pour zoomer / bouger';
      if (st.shape === 'text') return 'Touchez pour placer le texte';
      if (st.shape === 'disc') return st.pend ? 'Centre posé · zoomez puis touchez le bord (diamètre)' : 'Posez le doigt au centre et glissez jusqu\'au bord · ou touchez centre puis bord';
      if (st.shape === 'poly') return st.pend ? 'Continuez depuis le dernier point · « Colorer » ferme et remplit la zone · ✓ termine' : 'Glissez du 1er au 2e point · levez le doigt, zoomez, puis continuez';
      return st.pend ? 'Touchez le point d\'arrivée' : 'Glissez pour dessiner · ou touchez départ puis arrivée';
    }
    return '';
  }
  function renderTools() {
    const t = $('.tools', el);
    // outil « Formes » : icône formes (carré, rond, triangle) tant qu'aucune forme n'est active, sinon la forme choisie
    const SHP = '<svg class="i" viewBox="0 0 24 24"><rect x="3" y="3.5" width="8" height="8" rx="1.6"/><circle cx="17.2" cy="7.5" r="4.1"/><path d="M7 13.5l4.6 7.5H2.4z"/><path d="M14 15.5h7M14 19.5h5"/></svg>';
    const ic = (k, i) => k === 'draw' ? (st.tool === 'draw' ? icon(shapeInfo()[1]) : SHP) : k === 'link' && GRP_LINK.includes(st.tool) ? icon((TOOLS.find(x => x[0] === st.tool) || [])[1] || i) : icon(i);
    const CHV = `<i class="shp-ch ${st.flyout ? 'open' : ''}"><svg viewBox="0 0 10 10"><path d="M6.5 2 3.5 5l3 3"/></svg></i>`;
    const cur = TOOLS.find(x => x[0] === st.tool) || TOOLS[0];
    t.className = 'tools fw';
    t.innerHTML = st.toolsOpen ? `
      <div class="grp">${TOOLS.filter(([k]) => k === 'link' || !GRP_LINK.includes(k)).map(([k, i, l]) => `<button class="tool ${st.tool === k || (k === 'link' && GRP_LINK.includes(st.tool)) ? 'on' : ''}" data-t="${k === 'pan' ? 'hand' : k}" title="${k === 'link' ? 'Élément · Coupe · Photos' : l}">${ic(k, i)}${k === 'link' ? CHV : ''}${k === 'draw' ? `<i class="shp-ch ${st.flyout ? 'open' : ''}"><svg viewBox="0 0 10 10"><path d="M6.5 2 3.5 5l3 3"/></svg></i>` : ''}</button>`).join('')}</div>
      <div class="grp"><button class="tool" data-t="undo" title="Annuler">${icon('undo')}</button></div>`
      : `<div class="grp"><button class="tool ${st.tool === 'pan' ? 'on' : ''}" data-t="hand">${icon('hand')}</button>
           ${st.tool !== 'pan' ? `<button class="tool on" data-t="${st.tool === 'draw' ? 'draw' : st.tool}">${ic(cur[0], cur[1])}</button>` : ''}</div>
         ${['draw', 'select', 'erase'].includes(st.tool) ? `<div class="grp"><button class="tool" data-t="undo">${icon('undo')}</button></div>` : ''}`;
    $$('.tool', t).forEach(b => b.onclick = (e) => { e.stopPropagation(); if (M.on) { M.on = false; M.pts = []; measBar(); renderMeas(); $('[data-a=meas]', el)?.classList.remove('on'); } onTool(b.dataset.t, b); });
    let hint = $('.hint', viewer);
    const msg = hintText();
    if (msg) { if (!hint) { hint = document.createElement('div'); hint.className = 'hint'; viewer.appendChild(hint); } hint.textContent = msg; }
    else if (hint) hint.remove();
    renderPBar();
  }
  // Barre de propriétés : couleur, intensité (foncé ↔ clair), épaisseur
  function renderPBar() {
    let bar = $('.pbar', el);
    if (st.tool === 'select' && st.selPin) {
      if (!bar) { bar = document.createElement('div'); bar.className = 'pbar'; viewer.appendChild(bar); }
      const { kind, obj } = st.selPin;
      const label = kind === 'task' ? `Tâche #${obj.num} ${obj.title || ''}` : kind === 'planlink' ? `Lien : ${obj.name}` : kind === 'plansbox' ? `Plans : ${obj.name}` : kind === 'photonote' ? `Photos : ${obj.name}` : `Élément : ${obj.name}`;
      bar.innerHTML = `<div class="pb-row"><span class="pb-t" style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${icon(kind === 'task' ? 'pin' : kind === 'planlink' ? 'coupe' : 'link')} ${esc(label)}</span>
        <button class="pb" data-p="open">${icon('edit')}<span>Modifier</span></button><button class="pb danger" data-p="delpin">${icon('trash')}</button><button class="pb ok" data-p="unsel">${icon('check')}</button></div>
        <div class="muted" style="font-size:12px">Glissez le pin pour le déplacer</div>`;
      ($('[data-p=unsel]', bar)||{}).onclick = () => { st.selPin = null; renderSel(); renderTools(); };
      ($('[data-p=open]', bar)||{}).onclick = async () => {
        if (kind === 'task') await ctx.openTask(obj); else if (kind === 'planlink') await editPlanLink(obj); else if (kind === 'plansbox') await openPlansBox(obj, ctx); else if (kind === 'photonote') await openPhotoNote(obj, ctx); else await ctx.openLink(obj);
        st.selPin = null; await reloadData(); renderSel(); renderTools();
      };
      ($('[data-p=delpin]', bar)||{}).onclick = async () => {
        if (!await confirmBox(kind === 'task' ? 'Retirer cette tâche du plan ? (la tâche reste dans la liste)' : 'Supprimer ce pin et ses documents ?')) return;
        if (kind === 'task') { obj.planId = null; obj.x = obj.y = null; await DB.put('tasks', obj); }
        else { for (const it of obj.items || []) if (it.fileId) await DB.del('files', it.fileId); for (const z of obj.zones || []) for (const pt of z.parts || []) for (const dd of pt.docs || []) if (dd.fileId) await DB.del('files', dd.fileId); for (const id of [...(obj.photos || []), ...(obj.notes || []).flatMap(n => [...(n.photos || []), n.audio].filter(Boolean))]) await DB.del('files', id); if (obj.fileId) await DB.del('files', obj.fileId); await DB.del('links', obj.id); }
        st.selPin = null; await reloadData(); renderSel(); renderTools(); toast('Supprimé ✓');
      };
      return;
    }
    const selA = st.tool === 'select' && st.sel >= 0 ? plan.annotations[st.sel] : null;
    if (!(st.tool === 'draw' || selA)) { if (bar) bar.remove(); return; }
    if (!bar) { bar = document.createElement('div'); bar.className = 'pbar'; viewer.appendChild(bar); }
    const hue = selA ? (selA.hue || selA.color) : st.hue, shade = selA ? (selA.shade || 0) : st.shade;
    const isText = selA ? selA.type === 'text' : st.shape === 'text';
    const thick = selA ? (selA.type === 'text' ? 0 : Math.round(selA.sw * 3200 / base)) : st.thick;
    const hth = selA && isClosed(selA) ? Math.round(hatchSW(selA) * 3200 / base) : 0, fmode = selA && isClosed(selA) ? fillMode(selA) : '';
    const half = (v) => (v / 2).toFixed(1).replace(/\.0$/, '');
    const tsize = selA && selA.type === 'text' ? Math.round(selA.fs * 1000 / base) : st.textSize;
    const col = shadeHex(hue, shade);
    bar.innerHTML = `
      <div class="pb-row">
        ${st.tool === 'draw' ? `<button class="pb shape" data-p="shape">${icon(shapeInfo()[1])}<span>${shapeInfo()[2]}</span>${icon('chevdown')}</button>` : `<span class="pb-t">${icon('cursor')} Modifier</span>`}
        <span class="pb-prev"><span style="background:${col};height:${isText ? 14 : Math.max(1, Math.min(14, thick / 2))}px"></span></span>
        <span style="flex:1"></span>
        ${st.pend ? `<button class="pb" data-p="cancel">${icon('close')}</button>${st.shape === 'poly' && st.pend.pts.length >= 3 ? `<button class="pb" data-p="closefinish" title="Fermer la polyligne">⬡<span>Fermer</span></button>` : ''}${st.shape === 'poly' && st.pend.pts.length >= 3 ? `<button class="pb" data-p="fillfinish" title="Fermer et colorer la zone">${icon('fill')}<span>Colorer</span></button>` : ''}<button class="pb ok" data-p="finish">${icon('check')}</button>` : ''}
        ${selA && selA.type === 'poly' && selA.pts.length >= 3 ? `<button class="pb" data-p="closepoly" title="Fermer la polyligne (reste reliée)">⬡<span>Fermer</span></button>` : ''}
        ${selA && isClosed(selA) ? `<span class="pb-seg">${[['none', 'Vide'], ['solid', 'Plein'], ['hatch', 'Hachure']].map(([m, l]) => `<button class="pb ${fmode === m ? 'on' : ''}" data-p="fmode" data-m="${m}">${l}</button>`).join('')}</span>` : ''}
        ${selA && selA.type === 'text' ? `<button class="pb" data-p="edittext">${icon('edit')}<span>Texte</span></button><button class="pb" data-p="bold"><b>G</b><span>${selA.bold ? 'Normal' : 'Gras'}</span></button>` : ''}
        ${selA ? `<button class="pb danger" data-p="delsel">${icon('trash')}</button><button class="pb ok" data-p="unsel">${icon('check')}</button>` : ''}
      </div>
      <div class="pb-colors">${HUES.map(c => `<button class="sw2 ${c === hue ? 'on' : ''}" data-c="${c}" style="background:${c}"></button>`).join('')}</div>
      ${(selA && (isClosed(selA) && fmode !== 'none' || selA.type === 'poly')) || (!selA && st.tool === 'draw' && st.shape === 'poly') ? `<div class="pb-colors pb-fill"><span class="pb-lbl">Remplissage</span><button class="sw2 ${(selA ? selA.fh : st.fh) ? '' : 'on'}" data-f="same" title="Même couleur que le contour" style="background:#fff;color:#333;font-size:12px;font-weight:700">=</button>${HUES.map(c => `<button class="sw2 ${c === (selA ? selA.fh : st.fh) ? 'on' : ''}" data-f="${c}" style="background:${c}"></button>`).join('')}</div>` : ''}
      <div class="pb-sliders">
        <label><span>Intensité</span><input type="range" min="0" max="100" step="1" value="${Math.round((Math.max(-0.5, Math.min(0.8, shade)) + 0.5) / 1.3 * 100)}" data-r="shade"
          style="background:linear-gradient(90deg, ${shadeHex(hue, -0.5)}, ${shadeHex(hue, 0.8)})"></label>
        ${fmode === 'hatch' ? angleDialHTML(selA.angle || 45) + `<label style="min-width:110px"><span>Espacement <b class="gap-val">${selA.gap || Math.round(hatchGap(selA))}</b></span><input type="range" min="2" max="60" value="${selA.gap || Math.round(hatchGap(selA))}" data-r="gap"></label><label><span>Épaisseur hachure <b class="hth-val">${half(hth)}</b></span><input type="range" min="1" max="40" value="${hth}" data-r="hth"></label>` : ''}
        ${fmode === 'solid' ? `<label><span>Opacité <b class="fo-val">${Math.round(fillOp(selA) * 100)}%</b></span><input type="range" min="0" max="100" value="${Math.round(fillOp(selA) * 100)}" data-r="fo"></label>` : ''}
        ${isText ? `<label><span>Taille <b class="ts-val">${tsize}</b></span><input type="range" min="1" max="16" value="${tsize}" data-r="ts"></label>`
          : `<label><span>${fmode ? 'Épaisseur contour' : 'Épaisseur'} <b class="th-val">${half(thick)}</b></span><input type="range" min="1" max="40" value="${thick}" data-r="thick"></label>`}
      </div>`;
    const apply = (fn) => { if (selA) { if (!bar._undo) { pushUndo(); bar._undo = true; } fn(selA); selA.color = shadeHex(selA.hue || selA.color, selA.shade || 0); renderAnnots(); saveAnnots(); renderSel(); } };
    $$('[data-c]', bar).forEach(b => b.onclick = () => {
      if (selA) apply(a => { a.hue = b.dataset.c; a.shade = a.shade || 0; }); else st.hue = b.dataset.c;
      bar._undo = false; renderPBar(); drawPending();
    });
    $$('[data-f]', bar).forEach(b => b.onclick = () => {
      const v = b.dataset.f === 'same' ? null : b.dataset.f;
      if (selA) { pushUndo(); selA.fh = v; renderAnnots(); saveAnnots(); renderSel(); } else st.fh = v;
      renderPBar(); drawPending();
    });
    $$('[data-r]', bar).forEach(r => r.oninput = () => {
      const v = +r.value, k = r.dataset.r;
      if (k === 'shade') { const sh = -0.5 + v / 100 * 1.3; if (selA) apply(a => { a.hue = a.hue || a.color; a.shade = sh; }); else st.shade = sh; }   // v1.0.78 : une seule direction, couleur → pâle
      if (k === 'thick') { if (selA) apply(a => { a.sw = base * v / 3200; }); else st.thick = v; const thv = $('.th-val', bar); if (thv) thv.textContent = half(v); }
      if (k === 'hth') { if (selA) apply(a => { a.hsw = base * v / 3200; }); const hv = $('.hth-val', bar); if (hv) hv.textContent = half(v); }
      if (k === 'gap') { if (selA) apply(a => { a.gap = v; }); const gv = $('.gap-val', bar); if (gv) gv.textContent = v; }
      if (k === 'fo') { if (selA) apply(a => { a.fo = v / 100; }); const fv = $('.fo-val', bar); if (fv) fv.textContent = v + '%'; }
      if (k === 'ts') { if (selA) apply(a => { a.fs = v * base / 1000; }); else st.textSize = v; const tv = $('.ts-val', bar); if (tv) tv.textContent = v; }
      const pv = $('.pb-prev span', bar); pv.style.background = selA ? selA.color : st.color;
      if (k === 'thick') pv.style.height = Math.max(1, Math.min(14, v / 2)) + 'px';
      if (k === 'shade') $$('[data-c]', bar).forEach(() => {});
      drawPending();
    });
    $$('[data-r]', bar).forEach(r => r.onchange = () => { bar._undo = false; });
    // cadran : glisser l'aiguille (ou toucher) pour régler l'angle des hachures ; 0° = 3 h, sens des aiguilles
    const dial = $('[data-dial]', bar);
    if (dial && selA) {
      const setAng = (ev) => {
        const r = dial.getBoundingClientRect(), dx = ev.clientX - (r.left + r.width / 2), dy = ev.clientY - (r.top + r.height / 2);
        const deg = Math.round(((Math.atan2(dy, dx) * 180 / Math.PI) % 180 + 180) % 180) % 180;
        selA.angle = deg; const hand = $('.dial-hand', dial), num = $('.dial-val', dial), rad = deg * Math.PI / 180;
        if (hand) { hand.setAttribute('x2', 26 * Math.cos(rad)); hand.setAttribute('y2', 26 * Math.sin(rad)); hand.setAttribute('x1', -26 * Math.cos(rad)); hand.setAttribute('y1', -26 * Math.sin(rad)); }
        if (num) num.textContent = deg + '°';
        renderAnnots(); drawPending();
      };
      let dragging = false;
      dial.onpointerdown = (ev) => { dragging = true; if (!bar._undo) { pushUndo(); bar._undo = true; } try { dial.setPointerCapture(ev.pointerId); } catch (e) {} setAng(ev); };
      dial.onpointermove = (ev) => { if (dragging) setAng(ev); };
      const end = () => { if (!dragging) return; dragging = false; saveAnnots(); renderSel(); };
      dial.onpointerup = end; dial.onpointercancel = end;
    }
    const pb = (k) => $(`[data-p=${k}]`, bar);
    if (pb('shape')) pb('shape').onclick = () => openShapePicker($('.tool[data-t=draw]', el) || $('.tool[data-t=toggle]', el));
    if (pb('finish')) pb('finish').onclick = finishPending;
    if (pb('fillfinish')) pb('fillfinish').onclick = () => finishPending(true);
    if (pb('closefinish')) pb('closefinish').onclick = () => { if (st.pend && st.pend.pts.length >= 3) { finishPending('close'); toast('Polyligne fermée ✓'); } };
    if (pb('closepoly')) pb('closepoly').onclick = () => { pushUndo(); selA.type = 'polygon'; selA.fill = 'none'; renderAnnots(); saveAnnots(); renderSel(); renderPBar(); toast('Polyligne fermée ✓'); };
    $$('[data-p=fmode]', bar).forEach(b => b.onclick = () => { pushUndo(); selA.fill = b.dataset.m; if (b.dataset.m === 'hatch' && selA.angle == null) selA.angle = 45; renderAnnots(); saveAnnots(); renderSel(); renderPBar(); });
    if (pb('cancel')) pb('cancel').onclick = () => { st.pend = null; drawPending(); renderTools(); };
    if (pb('bold')) pb('bold').onclick = () => { pushUndo(); selA.bold = !selA.bold; renderAnnots(); saveAnnots(); renderSel(); renderPBar(); };
    if (pb('edittext')) pb('edittext').onclick = async () => { const r = await formSheet('Texte', [{ name: 'text', label: 'Texte (Entrée = ligne suivante)', type: 'textarea', value: selA.text }], { okLabel: 'Enregistrer' }); if (r && r.text) { pushUndo(); selA.text = r.text; renderAnnots(); saveAnnots(); renderSel(); renderPBar(); } };
    if (pb('delsel')) pb('delsel').onclick = () => { pushUndo(); plan.annotations.splice(st.sel, 1); st.sel = -1; renderAnnots(); saveAnnots(); renderSel(); renderTools(); };
    if (pb('unsel')) pb('unsel').onclick = () => { st.sel = -1; renderSel(); renderTools(); };
  }
  // Petit menu horizontal des formes (s'ouvre à gauche du bouton Dessin)
  function openShapePicker(btn) {
    closeFly(); const ch = btn && btn.querySelector('.shp-ch'); if (ch) ch.classList.add('open');
    const f = document.createElement('div');
    f.className = 'flyout shapes';
    f.innerHTML = SHAPES.map(([k, ic, l]) => `<button class="${st.tool === 'draw' && st.shape === k ? 'on' : ''}" data-s="${k}">${icon(ic)}<small>${l}</small></button>`).join('');
    viewer.appendChild(f);
    const vr = viewer.getBoundingClientRect(), tb = (btn || viewer).getBoundingClientRect();
    f.style.top = Math.max(6, Math.min(vr.height - f.offsetHeight - 6, tb.top - vr.top)) + 'px';
    $$('[data-s]', f).forEach(b => b.onclick = (e) => {
      e.stopPropagation();
      st.tool = 'draw'; st.shape = b.dataset.s; st.pend = null; st.sel = -1; st.selPin = null; st.toolsOpen = false;
      closeFly(); drawPending(); renderSel(); renderTools();
    });
    st.flyout = f;
  }
  // menu du groupe Élément / Coupe / Photos (s'ouvre à gauche du bouton, comme celui des formes)
  function openToolGroup(btn) {
    closeFly(); const ch = btn && btn.querySelector('.shp-ch'); if (ch) ch.classList.add('open');
    const f = document.createElement('div'); f.className = 'flyout shapes grp3';
    f.innerHTML = GRP_LINK.map(k => { const T = TOOLS.find(x => x[0] === k); return `<button class="${st.tool === k ? 'on' : ''}" data-g="${k}">${icon(T[1])}<small>${k === 'link' ? 'Élément' : k === 'planlink' ? 'Coupe' : 'Photos'}</small></button>`; }).join('');
    viewer.appendChild(f);
    const vr = viewer.getBoundingClientRect(), tb = (btn || viewer).getBoundingClientRect();
    f.style.top = Math.max(6, Math.min(vr.height - f.offsetHeight - 6, tb.top - vr.top)) + 'px';
    $$('[data-g]', f).forEach(b => b.onclick = (e) => { e.stopPropagation(); closeFly(); st.tool = b.dataset.g; st.pend = null; st.sel = -1; st.selPin = null; st.toolsOpen = false; drawPending(); renderSel(); renderTools(); });
    st.flyout = f;
  }
  function closeFly() { if (st.flyout) { st.flyout.remove(); st.flyout = null; } $$('.shp-ch', el).forEach(x => x.classList.remove('open')); }
  function onTool(t, btn) {
    if (t === 'toggle') { closeFly(); st.toolsOpen = !st.toolsOpen; return renderTools(); }
    // la main : ouvre / referme la barre (et revient en mode déplacement)
    if (t === 'hand') { closeFly(); st.toolsOpen = !st.toolsOpen; st.tool = 'pan'; st.pend = null; st.sel = -1; st.selPin = null; drawPending(); renderSel(); return renderTools(); }
    if (t === 'draw') { if (st.flyout) return closeFly(); return openShapePicker(btn); }
    if (t === 'link' && st.toolsOpen) { if (st.flyout) return closeFly(); return openToolGroup(btn); }
    closeFly();
    if (t === 'undo') {
      // tracé en cours (polyligne / ligne pas encore validée) : annule d'abord son dernier point
      if (st.pend) { if (st.pend.pts.length > 1) st.pend.pts.pop(); else st.pend = null; drawPending(); return renderTools(); }
      if (!st.undo.length) return toast('Rien à annuler');
      plan.annotations = JSON.parse(st.undo.pop()); st.sel = -1; renderAnnots(); saveAnnots(); renderSel(); renderMarkers(); return renderTools();
    }
    st.tool = st.tool === t && t !== 'pan' ? 'pan' : t; st.pend = null; st.sel = -1; st.selPin = null;
    if (st.tool !== 'pan') st.toolsOpen = false;
    drawPending(); renderSel(); renderTools();
  }

  // ---------- Liens vers un autre plan / une coupe ----------
  async function pickPlan(title) {
    const [plans, folders] = await Promise.all([DB.byProject('plans', plan.projectId), DB.byProject('folders', plan.projectId)]);
    const others = plans.filter(p => p.id !== plan.id);
    if (!others.length) { toast('Importez d\'abord la coupe / le plan dans « Plans »'); return null; }
    const fname = (id) => folderPath(folders.find(f => f.id === id), folders);
    others.sort((a, b) => `${fname(a.folderId) || ''} ${a.name}`.localeCompare(`${fname(b.folderId) || ''} ${b.name}`, 'fr', { numeric: true }));
    const id = await menu(title, others.map(p => ({ label: (fname(p.folderId) ? fname(p.folderId) + ' / ' : '') + p.name, icon: 'plans', value: p.id })));
    return id ? others.find(p => p.id === id) : null;
  }
  // Choisit la cible du lien : plan du projet, PDF/image du téléphone, ou lien Drive
  async function pickLinkTarget() {
    const how = await menu('Lien vers quoi ?', [
      { label: 'PDF / image du téléphone (coupe…)', icon: 'phone', value: 'file' },
      { label: 'Plan / coupe déjà dans le projet', icon: 'plans', value: 'plan' },
      { label: 'Lien Google Drive', icon: 'drive', value: 'url' },
    ]);
    if (how === 'plan') { const t = await pickPlan('Choisir le plan / la coupe'); return t ? { targetPlanId: t.id, fileId: null, url: null, defName: t.name } : null; }
    if (how === 'file') {
      const [file] = await pickFiles({ accept: '*/*', multiple: false });
      if (!file) return null;
      const ld = loading('Enregistrement…');
      try {
        const rec = isRasterImage(file) ? await saveImageFile(plan.projectId, file, 'doc', { name: file.name })
          : await DB.put('files', { projectId: plan.projectId, blob: file, mime: mimeFromName(file.name, file.type), name: file.name, role: 'doc' });
        return { fileId: rec.id, targetPlanId: null, url: null, defName: file.name.replace(/\.[^.]+$/, '') };
      } finally { ld.close(); }
    }
    if (how === 'url') {
      const r = await formSheet('Lien Google Drive', [{ name: 'url', label: 'Coller le lien du fichier', type: 'url', placeholder: 'https://drive.google.com/…' }], { okLabel: 'OK' });
      if (!r || !r.url) return null;
      if (driveFileId(r.url) && isNative()) {
        const ld = loading('Téléchargement depuis Drive…');
        try {
          const file = await downloadFromDrive(r.url);
          const rec = await DB.put('files', { projectId: plan.projectId, blob: file, mime: file.type, name: file.name, role: 'doc' });
          return { fileId: rec.id, url: r.url, targetPlanId: null, defName: file.name.replace(/\.[^.]+$/, '') };
        } catch (e) { toast(e.message); } finally { ld.close(); }
      }
      return { url: r.url, fileId: null, targetPlanId: null, defName: 'Coupe' };
    }
    return null;
  }
  async function createPlanLink(x, y) {
    const t = await pickLinkTarget();
    if (!t) return;
    const r = await formSheet('Nom du lien', [{ name: 'name', label: 'Nom affiché sur le plan (ex : Coupe A-A)', value: t.defName }, { name: 'rot', label: 'Sens de la coupe (modifiable ensuite)', type: 'select', value: '0', options: ROTS.map(([a, tx]) => ({ value: String(a), label: tx })) }], { okLabel: 'Créer' });
    if (!r) return;
    const { defName, ...target } = t;
    await DB.put('links', { projectId: plan.projectId, planId: plan.id, kind: 'planlink', shape: 'point', x, y, rot: +r.rot || 0, ...target, name: r.name || defName, color: '#1e88e5', items: [] });
    await reloadData();
    toast('Lien créé ✓ — touchez-le pour l\'ouvrir');
  }
  // Ouverture directe (pas de menu)
  async function openPlanLink(l) {
    if (l.fileId) {
      const f = await DB.get('files', l.fileId);
      if (f) return openFileRecord(f, l.name);
    }
    if (l.targetPlanId) {
      const target = await DB.get('plans', l.targetPlanId);
      if (target) return openPlanViewer(target, { ...ctx, onClose: () => {} });
    }
    if (l.url) return openUrl(l.url);
    toast('Fichier introuvable — modifiez le lien (outil Modifier)');
  }
  // v1.0.261 : symbole de coupe (trait de coupe + flèche = sens de la vue) orientable ; angle en degrés, sens horaire à l'écran (0 = vue vers la droite)
  const ROTS = [[0, 'Droite →'], [45, 'Bas-droite ↘'], [90, 'Bas ↓'], [135, 'Bas-gauche ↙'], [180, 'Gauche ←'], [225, 'Haut-gauche ↖'], [270, 'Haut ↑'], [315, 'Haut-droite ↗']];
  async function orientPlanLink(l) {
    const cur = ((+l.rot || 0) % 360 + 360) % 360, v = await menu('Sens de la coupe', [...ROTS.map(([a, t]) => ({ label: t + (a === cur ? '  ✓' : ''), value: 'r' + a })), { label: 'Autre angle…', icon: 'edit', value: 'custom' }]);
    if (!v) return;
    let a = null; if (v === 'custom') { const r = await formSheet('Angle de la coupe', [{ name: 'a', label: 'Angle en degrés (0 = droite, 90 = bas, 180 = gauche, 270 = haut)', value: String(cur) }]); const n = r ? parseFloat(String(r.a).replace(',', '.')) : NaN; if (Number.isFinite(n)) a = ((Math.round(n) % 360) + 360) % 360; else if (r) toast('Angle invalide'); }
    else a = +v.slice(1);
    if (a == null) return; l.rot = a; await DB.put('links', l); toast('Coupe orientée ✓');
  }
  // le fichier d'une coupe peut être partagé par des copies : on ne le supprime que si plus aucun lien ne l'utilise
  async function dropLinkFile(l) {
    if (!l.fileId) return;
    const autres = (await DB.all('links')).filter(k => k.id !== l.id && k.fileId === l.fileId);
    if (!autres.length) await DB.del('files', l.fileId);
  }
  // v1.0.264 : appui long sur une coupe → copier vers un autre endroit du plan (même fichier, même sens)
  function planLinkMenu(l) {
    return menu(l.name, [{ label: 'Copier vers un autre endroit', icon: 'plus', value: 'copy' }, { label: 'Ouvrir', icon: 'section', value: 'open' }, { label: 'Modifier…', icon: 'edit', value: 'edit' }]).then(async (v) => {
      if (v === 'open') return openPlanLink(l);
      if (v === 'edit') { await editPlanLink(l); return reloadData(); }
      if (v === 'copy') startCopy(l);
    });
  }
  function startCopy(l) {
    st.copying = l; const bar = document.createElement('div'); bar.className = 'pv-copy';
    bar.innerHTML = `<span>Touchez l'endroit où coller « ${esc(l.name)} »</span><button data-a="cx">Annuler</button>`;
    el.appendChild(bar); const end = () => { st.copying = null; bar.remove(); };
    bar.querySelector('button').onclick = (e) => { e.stopPropagation(); end(); };
    st.copyEnd = end; cleanups.push(end);
  }
  async function pasteCopy(x, y) {
    const src = st.copying; if (st.copyEnd) st.copyEnd(); if (!src) return;
    const { id, createdAt, updatedAt, ...rest } = src;
    await DB.put('links', { ...rest, items: [...(src.items || [])], x, y });
    await reloadData(); renderMarkers(); toast('Coupe copiée ✓');
  }
  async function editPlanLink(l) {
    const v = await menu(l.name, [
      { label: 'Ouvrir', icon: 'section', value: 'open' }, { label: 'Orienter la coupe (sens de la vue)', icon: 'section', value: 'orient' }, { label: 'Changer le fichier / plan lié', icon: 'plans', value: 'change' },
      { label: 'Renommer', icon: 'edit', value: 'rename' }, { label: 'Supprimer le lien', icon: 'trash', danger: true, value: 'del' },
    ]);
    if (v === 'open') return openPlanLink(l);
    if (v === 'orient') await orientPlanLink(l);
    if (v === 'change') { const t = await pickLinkTarget(); if (t) { const { defName, ...tg } = t; if (l.fileId && l.fileId !== tg.fileId) await dropLinkFile(l); Object.assign(l, tg); await DB.put('links', l); toast('Lien modifié ✓'); } }
    if (v === 'rename') { const r = await formSheet('Renommer', [{ name: 'name', label: 'Nom', value: l.name }]); if (r && r.name) { l.name = r.name; await DB.put('links', l); } }
    if (v === 'del' && await confirmBox('Supprimer ce lien ?')) { await dropLinkFile(l); await DB.del('links', l.id); }
  }

  // ---------- Dessin en plusieurs touchers (ligne / polyligne) ----------
  const gPend = (() => { const g2 = document.createElementNS('http://www.w3.org/2000/svg', 'g'); $('svg.ov', el).insertBefore(g2, gLinks); return g2; })();
  const gSel = (() => { const g2 = document.createElementNS('http://www.w3.org/2000/svg', 'g'); $('svg.ov', el).appendChild(g2); return g2; })();
  function drawPending() {
    if (!st.pend) { gPend.innerHTML = ''; return; }
    const pts = st.pend.pts, r = 5 / st.scale;
    const type = st.shape === 'poly' ? 'poly' : 'line';
    gPend.innerHTML = (pts.length > 1 ? annotSVG({ type, pts, color: st.color, sw: strokeW() }) : '') +
      pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="${r}" fill="#fff" stroke="${st.color}" stroke-width="${2 / st.scale}"/>`).join('');
  }
  function addAnnot(a) { pushUndo(); plan.annotations.push({ id: DB.uid(), color: st.color, hue: st.hue, shade: st.shade, sw: strokeW(), ...(st.fh ? { fh: st.fh } : {}), ...a }); renderAnnots(); saveAnnots(); renderMarkers(); }
  // toucher près du 1er point (3 points au moins) : la polyligne se ferme toute seule
  function polySnapClose(p) {
    const pd = st.pend; if (!pd || pd.pts.length < 3) return false;
    const f = pd.pts[0]; if (Math.hypot(p[0] - f[0], p[1] - f[1]) * st.scale > 22) return false;
    try { navigator.vibrate && navigator.vibrate(15); } catch (e) {} toast('Polyligne fermée ✓'); finishPending('close'); return true;
  }
  function finishPending(fill) {
    const pd = st.pend; st.pend = null;
    if (pd && pd.pts.length >= 2) {
      const poly = st.shape === 'poly', closed = poly && pd.pts.length >= 3 && (fill === true || fill === 'close');
      addAnnot({ type: poly ? (closed ? 'polygon' : 'poly') : st.shape, pts: pd.pts.map(p => [...p]), ...(fill === 'close' && closed ? { fill: 'none' } : {}) });
    }
    drawPending(); renderTools();
  }

  // ---------- Sélection / modification ----------
  function handlesOf(a) {
    if (a.type === 'pen' || a.type === 'text') return [];
    return a.pts;
  }
  function renderSel() {
    if (st.tool === 'select' && st.selPin) {
      const o = st.selPin.obj, [ox, oy] = st.selPin.kind === 'task' ? [o.x, o.y] : linkXY(o);
      const r = 26 / st.scale;
      gSel.innerHTML = `<circle cx="${ox}" cy="${oy}" r="${r}" fill="rgba(91,141,239,.18)" stroke="#5b8def" stroke-width="${2.5 / st.scale}" stroke-dasharray="${5 / st.scale} ${4 / st.scale}"/>
        <path d="M${ox - r * 1.5},${oy}h${r * 0.6}M${ox + r * 0.9},${oy}h${r * 0.6}M${ox},${oy - r * 1.5}v${r * 0.6}M${ox},${oy + r * 0.9}v${r * 0.6}" stroke="#5b8def" stroke-width="${2.5 / st.scale}" stroke-linecap="round"/>`;
      return;
    }
    const a = st.tool === 'select' && st.sel >= 0 ? plan.annotations[st.sel] : null;
    if (!a) { gSel.innerHTML = ''; return; }
    const [x1, y1, x2, y2] = annotBBox(a), pad = 6 / st.scale;
    gSel.innerHTML = `<rect x="${x1 - pad}" y="${y1 - pad}" width="${x2 - x1 + 2 * pad}" height="${y2 - y1 + 2 * pad}" fill="rgba(91,141,239,.08)" stroke="#5b8def" stroke-width="${1.5 / st.scale}" stroke-dasharray="${5 / st.scale} ${4 / st.scale}"/>` +
      handlesOf(a).map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="${9 / st.scale}" fill="#fff" stroke="#5b8def" stroke-width="${3 / st.scale}"/>`).join('') +
      (a.type === 'text' ? `<rect x="${x2 + pad - 5 / st.scale}" y="${(y1 + y2) / 2 - 16 / st.scale}" width="${10 / st.scale}" height="${32 / st.scale}" rx="${5 / st.scale}" fill="#fff" stroke="#5b8def" stroke-width="${2.5 / st.scale}"/>` : '');
  }
  function annotAt(x, y) {
    const tol = 16 / st.scale;
    // le texte passe avant les formes : un texte posé sur une zone colorée se sélectionne lui-même
    for (let i = plan.annotations.length - 1; i >= 0; i--) if (plan.annotations[i].type === 'text' && hitAnnot(plan.annotations[i], x, y, tol)) return i;
    for (let i = plan.annotations.length - 1; i >= 0; i--) if (hitAnnot(plan.annotations[i], x, y, tol)) return i;
    return -1;
  }

  // ---------- Gestes ----------
  const ptrs = new Map();
  let g = null; // geste en cours
  let wcT = null;
  viewer.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.tools') || e.target.closest('.flyout') || e.target.closest('.dpanel') || e.target.closest('.pbar')) return;
    closeFly();
    if (e.isTrusted) {
      try { viewer.setPointerCapture(e.pointerId); }
      catch (error) { if (error.name !== 'NotFoundError') throw error; }
    }
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    clearTimeout(wcT); stage.style.willChange = 'transform';   // v1.0.177 : calque promu dès le 1er doigt (glissement fluide)
    if (ptrs.size === 2) {
      // v1.0.65 : pendant le pincement le plan reste une seule image (plus de carrés noirs) ; redessiné net à la fin du geste
      clearTimeout(wcT); stage.style.willChange = 'transform';
      if (g && g.page != null) { g.page = null; pageReset(); }
      if (g && g.edit && g.moved) { /* on garde la modification déjà faite */ }
      const [a, b] = [...ptrs.values()];
      if (g) clearTimeout(g.lpTimer);
      g = { type: 'pinch', d: Math.hypot(a[0] - b[0], a[1] - b[1]), cx: (a[0] + b[0]) / 2, cy: (a[1] + b[1]) / 2 };
      gPrev.innerHTML = ''; hideLoupe();
      return;
    }
    if (ptrs.size > 2) return;
    const p = toImg(e.clientX, e.clientY);
    g = { type: 'one', sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, t0: Date.now(), moved: false, start: p, pts: [p] };
    // mode du geste
    if (st.tool === 'select' && st.selPin) {
      const o = st.selPin.obj, [ox, oy] = st.selPin.kind === 'task' ? [o.x, o.y] : linkXY(o);
      if (Math.hypot(p[0] - ox, p[1] - oy) < 40 / st.scale || hitMarker(p[0], p[1])?.obj === o) g.edit = { kind: 'pin' };
    }
    if (st.tool === 'draw' && st.pend && st.pend.pts.length) { const hi = st.pend.pts.findIndex(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 20 / st.scale); if (hi >= 0 && !(hi === 0 && st.pend.pts.length >= 3)) g.edit = { kind: 'pend', i: hi }; }
    if (st.tool === 'select' && st.sel >= 0) {
      const a = plan.annotations[st.sel];
      const [bx1, by1, bx2, by2] = annotBBox(a), hi = handlesOf(a).findIndex(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 22 / st.scale);
      if (a.type === 'text' && Math.abs(p[0] - (bx2 + 6 / st.scale)) < 22 / st.scale && Math.abs(p[1] - (by1 + by2) / 2) < 30 / st.scale) g.edit = { kind: 'twidth' };
      else if (hi >= 0) g.edit = { kind: 'handle', i: hi };
      else if (hitAnnot(a, p[0], p[1], 18 / st.scale)) g.edit = { kind: 'move' };
    }
    // un appui (court ou long) sur un pin l'ouvre ; on ne déplace un pin qu'avec l'outil « Sélection »
    if (['pan', 'pin', 'link', 'planlink', 'plansbox', 'photonote'].includes(st.tool) && !g.edit && hitMarker(p[0], p[1])) g.onPin = true;
    if (g.onPin && !st.copying && !ctx.place) { const h = hitMarker(p[0], p[1]); if (h && h.kind === 'planlink') { const G = g, pid = e.pointerId;
      G.lpTimer = setTimeout(() => { if (g !== G || G.moved) return; ptrs.delete(pid); g = null; gPrev.innerHTML = ''; try { navigator.vibrate && navigator.vibrate(30); } catch (er) {} planLinkMenu(h.obj); }, 550); } }
    const dragDraw = st.tool === 'draw' && !st.pend && (st.shape === 'free' || TWO_PT.includes(st.shape));
    g.mode = g.edit ? 'edit' : (dragDraw || (st.tool === 'draw' && st.shape === 'poly') || ['pin', 'link', 'planlink', 'plansbox', 'photonote'].includes(st.tool)) ? 'draw' : 'pan';
  });
  viewer.addEventListener('pointermove', (e) => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (!g) return;
    if (g.type === 'pinch' && ptrs.size >= 2) {
      // v1.0.95 : on ne garde que la dernière position et on applique le zoom une fois par image (évite le tremblement)
      const [a, b] = [...ptrs.values()];
      g.next = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), cx: (a[0] + b[0]) / 2, cy: (a[1] + b[1]) / 2 };
      // v1.0.101 : la mise à jour différée garde son propre objet (le doigt peut être levé avant l'image suivante)
      if (!g.raf) { const G = g; G.raf = requestAnimationFrame(() => {
        G.raf = null;
        if (g !== G) return;
        const n = G.next; if (!n || !n.d) return;
        if (G.d) {
          st.tx += n.cx - G.cx; st.ty += n.cy - G.cy;
          zoomAt(n.cx, n.cy, n.d / G.d);
        }
        G.d = n.d; G.cx = n.cx; G.cy = n.cy; G.next = null;
      }); }
      return;
    }
    if (g.type !== 'one') return;
    const slop = g.mode === 'draw' && st.tool === 'draw' ? 6 : (g.mode === 'edit' ? 4 : g.onPin ? 28 : 14);
    if (Math.hypot(e.clientX - g.sx, e.clientY - g.sy) > slop) g.moved = true;
    if (!g.moved) { g.lx = e.clientX; g.ly = e.clientY; return; }
    const p = toImg(e.clientX, e.clientY);
    if (g.mode === 'pan') {
      // plan entier + outil Main : le plan suit le doigt (axe verrouillé, résistance, léger fondu) comme une page qu'on tourne
      if (st.tool === 'pan' && !g.onPin && !st.pend && st.scale <= st.fitScale * 1.05 && el._planNav) {
        const dx = e.clientX - g.sx, dy = e.clientY - g.sy, adx = Math.abs(dx), ady = Math.abs(dy);
        if (!g.axis && Math.max(adx, ady) > 10) g.axis = adx > ady * 1.2 ? 'x' : ady > adx * 1.2 ? 'y' : null;
        if (g.axis) {
          const d = g.axis === 'x' ? dx : dy, size = g.axis === 'x' ? viewer.clientWidth : viewer.clientHeight, o = Math.sign(d) * Math.min(Math.abs(d) * 0.6, size * 0.4);
          g.page = o; stage.style.transition = 'none';
          stage.style.transform = `translate(${st.tx + (g.axis === 'x' ? o : 0)}px,${st.ty + (g.axis === 'y' ? o : 0)}px) scale(${st.scale})`;
          stage.style.opacity = String(1 - Math.min(Math.abs(o) / size * 1.4, 0.4)); g.lx = e.clientX; g.ly = e.clientY; return;
        }
      }
      st.tx += e.clientX - g.lx; st.ty += e.clientY - g.ly; applyT();
    } else if (g.mode === 'edit' && g.edit.kind === 'pin') {
      const o = st.selPin.obj;
      if (o.shape === 'zone') { o.x = p[0] - o.w / 2; o.y = p[1] - o.h / 2; } else { o.x = p[0]; o.y = p[1]; }
      renderMarkers(); renderSel(); showLoupe(e.clientX, e.clientY);
    } else if (g.mode === 'edit' && g.edit.kind === 'pend') {
      st.pend.pts[g.edit.i] = [p[0], p[1]]; drawPending(); showLoupe(e.clientX, e.clientY);
    } else if (g.mode === 'edit') {
      const a = plan.annotations[st.sel];
      if (!g.undone) { pushUndo(); g.undone = true; }
      if (g.edit.kind === 'twidth') a.tw = Math.max(a.fs * 2, p[0] - a.pts[0][0] + 6 / st.scale);
      else if (g.edit.kind === 'handle') a.pts[g.edit.i] = [p[0], p[1]];
      else { const lp = toImg(g.lx, g.ly), dx = p[0] - lp[0], dy = p[1] - lp[1]; a.pts = a.pts.map(q => [q[0] + dx, q[1] + dy]); }
      // le trait suit le doigt (rendu une fois par image) et la loupe montre où on le pose
      if (!editRaf) editRaf = requestAnimationFrame(() => { editRaf = 0; renderAnnots(); renderSel(); });
      showLoupe(e.clientX, e.clientY);
    } else {
      g.end = p;
      if (st.tool === 'draw' && st.shape === 'poly') { const anc = st.pend ? st.pend.pts[st.pend.pts.length - 1] : g.start; gPrev.innerHTML = annotSVG({ type: 'line', pts: [anc, p], color: st.color, sw: strokeW() }); }
      else if (st.tool === 'draw' && st.shape === 'free') { g.pts.push(p); gPrev.innerHTML = annotSVG({ type: 'pen', pts: g.pts, color: st.color, sw: strokeW() }); }
      else if (st.tool === 'draw') gPrev.innerHTML = annotSVG({ type: st.shape, pts: [g.start, p], color: st.color, sw: strokeW() });
      else gPrev.innerHTML = `<circle cx="${p[0]}" cy="${p[1]}" r="${4 / st.scale}" fill="${st.tool === 'pin' ? STATUS.open.color : st.color}" stroke="#fff" stroke-width="${1.5 / st.scale}"/>`;
      showLoupe(e.clientX, e.clientY);
    }
    g.lx = e.clientX; g.ly = e.clientY;
  });
  const endPtr = async (e) => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    if (!ptrs.size) { clearTimeout(wcT); wcT = setTimeout(() => { stage.style.willChange = 'auto'; }, 180); }   // v1.0.65 : fin du geste → plan redessiné net
    if (!g) return;
    hideLoupe();
    if (g.type === 'pinch') { if (ptrs.size === 0) { g = null; scheduleHD(); drawPending(); renderSel(); } else g = { type: 'idle' }; return; }
    if (g.type !== 'one') { if (ptrs.size === 0) g = null; return; }
    const cur = g; g = null; gPrev.innerHTML = '';
    scheduleHD();
    clearTimeout(cur.lpTimer);
    if (cur.lp && !cur.moved) return;
    if (cur.mode === 'edit' && cur.edit.kind === 'pin') {
      if (cur.moved) { const o = st.selPin.obj; await DB.put(st.selPin.kind === 'task' ? 'tasks' : 'links', o); toast('Pin déplacé ✓'); }
      else onTap(cur.start);
      return;
    }
    if (cur.mode === 'edit' && cur.edit.kind === 'pend') { drawPending(); if (!cur.moved) return onTap(cur.start); return; }
    if (cur.mode === 'edit' && cur.moved) { renderAnnots(); saveAnnots(); renderSel(); return; }
    if (!cur.moved) return onTap(cur.start);
    // plan entier + outil Main : relâché assez loin (ou vite) → changement de plan ; sinon le plan revient doucement
    if (cur.page != null) {
      const dx = e.clientX - cur.sx, dy = e.clientY - cur.sy, d = Math.abs(cur.axis === 'x' ? dx : dy), fast = Date.now() - cur.t0 < 260 && d >= 45;
      if ((d >= 90 || fast) && el._planNav && await el._planNav(cur.axis === 'x' ? dx : 0, cur.axis === 'y' ? dy : 0)) return;
      pageReset(); return;
    }
    if (cur.onPin && Date.now() - cur.t0 < 700 && Math.hypot(e.clientX - cur.sx, e.clientY - cur.sy) < 44) return onTap(cur.start);
    if (cur.mode !== 'draw' || !cur.end) return;
    if (['pin', 'link', 'planlink', 'plansbox', 'photonote'].includes(st.tool)) return onTap(cur.end, true);
    if (st.tool === 'draw' && st.shape === 'poly') {
      if (!st.pend) st.pend = { pts: [cur.start, cur.end] }; else if (!polySnapClose(cur.end)) st.pend.pts.push(cur.end); else return;
      drawPending(); renderTools(); return;
    }
    if (st.shape === 'free' && cur.pts.length > 1) addAnnot({ type: 'pen', pts: simplify(cur.pts, 1 / st.scale) });
    else if (TWO_PT.includes(st.shape)) addAnnot({ type: st.shape, pts: [cur.start, cur.end] });
  };
  viewer.addEventListener('pointerup', endPtr);
  viewer.addEventListener('pointercancel', endPtr);
  viewer.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false });
  let lastTap = 0;

  function simplify(pts, tol) {
    const out = [pts[0]];
    for (const p of pts) { const l = out[out.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) > tol * 2) out.push(p); }
    if (out[out.length - 1] !== pts[pts.length - 1]) out.push(pts[pts.length - 1]);
    return out.map(p => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]);
  }

  function hitMarker(x, y) {
    const m = pinM();
    const tol = Math.max(24, 28 * m) / st.scale;      // zone de toucher (px écran → plan)
    const head = (h) => h * m / st.scale;              // décalage de la tête du pin
    let best = null, bestD = Infinity;
    const consider = (d, hit) => { if (d < tol && d < bestD) { bestD = d; best = hit; } };
    if (st.filters.tasks) {
      for (const t of st.tasks) {
        if (t.planId !== plan.id || t.x == null) continue;
        consider(Math.min(Math.hypot(x - t.x, y - (t.y - head(26))), Math.hypot(x - t.x, y - t.y)), { kind: 'task', obj: t });
      }
    }
    if (st.filters.links) {
      for (const l of st.links) {
        if (l.planId !== plan.id) continue;
        const [lx, ly] = linkXY(l);
        // le pin ET son nom sont touchables (un simple appui ouvre)
        if (l.kind === 'planlink') consider(Math.min(Math.hypot(x - lx, y - ly) * 0.8, Math.hypot((x - lx) * 0.5, y - (ly + 31 * pinL() / st.scale))), { kind: l.kind, obj: l });
        else if (l.kind === 'plansbox') consider(Math.min(Math.hypot(x - lx, y - ly) * 0.8, Math.hypot((x - lx) * 0.5, y - (ly + head(32)))), { kind: l.kind, obj: l });
        else consider(Math.min(Math.hypot(x - lx, y - (ly - head(31))) * 0.8, Math.hypot(x - lx, y - ly), Math.hypot((x - lx) * 0.5, y - (ly + head(16)))), { kind: l.kind === 'photonote' ? 'photonote' : l.kind === 'recpin' ? 'recpin' : 'link', obj: l });
      }
    }
    return best;
  }

  async function onTap([x, y], aimed = false) {
    if (st.copying) return pasteCopy(x, y);
    if (ctx.place) { const ok = await ctx.place.onPlace(x, y, plan); if (ok !== false) close(); return; }
    // double-tap = zoom
    const now = Date.now();
    if (!aimed && st.tool === 'pan' && now - lastTap < 300 && !hitMarker(x, y)) {
      const r = viewer.getBoundingClientRect();
      zoomAt(r.left + x * st.scale + st.tx, r.top + y * st.scale + st.ty, 2); lastTap = 0; return;
    }
    lastTap = now;
    if (st.tool === 'measure') return measTap(x, y);
    if (st.tool === 'select') {
      const hp = hitMarker(x, y);
      if (hp) { st.selPin = hp; st.sel = -1; renderSel(); renderTools(); return; }
      st.selPin = null;
      st.sel = annotAt(x, y); renderSel(); renderTools();
      if (st.sel < 0) toast('Rien à modifier ici');
      return;
    }
    if (st.tool === 'draw' && st.shape !== 'text') {
      if (st.shape === 'free') return;
      if (!st.pend) st.pend = { pts: [[x, y]] };
      else {
        if (st.shape === 'poly' && polySnapClose([x, y])) return;
        st.pend.pts.push([x, y]);
        if (st.shape !== 'poly') return finishPending();
      }
      drawPending(); renderTools(); return;
    }
    if (st.tool === 'erase') {
      const tol = 14 / st.scale;
      for (let i = plan.annotations.length - 1; i >= 0; i--) {
        if (hitAnnot(plan.annotations[i], x, y, tol)) {
          pushUndo(); plan.annotations.splice(i, 1); renderAnnots(); saveAnnots(); renderMarkers(); return;
        }
      }
      return toast('Aucune annotation ici');
    }
    const hit = aimed ? null : hitMarker(x, y);
    if (hit && hit.kind === 'recpin' && st.tool !== 'select') {
      if (hit.obj.ncRef) { if (typeof openAnomalies === 'function') openAnomalies(App.project, {}); return; }
      if (hit.obj.svModele) { if (window.SuivisPin) await SuivisPin.ouvrirJour(App.project, hit.obj.svModele, hit.obj.svJour); await reloadData(); return; }   // repère d'un suivi personnalisé
      const d = await DB.get('receptions', hit.obj.recDay);
      if (!d) return toast('Ce tableau a été supprimé');
      await openReceptionDay(d, { focus: hit.obj.recRow }); await reloadData(); return;
    }
    if (hit && hit.kind === 'photonote' && ['pan', 'pin', 'link', 'planlink', 'plansbox', 'photonote'].includes(st.tool)) {
      await openPhotoNote(hit.obj, ctx);
      await reloadData(); return;
    }
    if (hit && hit.kind === 'plansbox' && ['pan', 'pin', 'link', 'planlink', 'plansbox', 'photonote'].includes(st.tool)) {
      await openPlansBox(hit.obj, ctx);
      await reloadData(); return;
    }
    if (hit && hit.kind === 'planlink' && ['pan', 'pin', 'link', 'planlink', 'plansbox', 'photonote'].includes(st.tool)) {
      await openPlanLink(hit.obj);
      await reloadData(); return;
    }
    if (!hit && st.tool === 'pan' && !aimed) {
      const ai = annotAt(x, y);
      if (ai >= 0) { st.tool = 'select'; st.sel = ai; st.selPin = null; st.toolsOpen = false; renderSel(); renderTools(); return; }
    }
    if (hit && ['pan', 'pin', 'link'].includes(st.tool)) {
      if (hit.kind === 'task') await ctx.openTask(hit.obj);
      else await ctx.openLink(hit.obj);
      await reloadData();
      return;
    }
    if (x < 0 || y < 0 || x > W || y > H) return;
    if (st.tool === 'pin') {
      await ctx.createTask({ planId: plan.id, x, y });
      await reloadData();
    } else if (st.tool === 'loc') {
      const P0 = App.project, lp = ctx.locPlace && Localisation.locs(P0).find(z => z.id === ctx.locPlace);
      if (lp) { await Localisation.place(P0, lp, plan.id, x, y); ctx.locPlace = null; toast('📍 ' + lp.name + ' placé ✓'); }
      else { const r = await formSheet('Nouveau local', [{ name: 'name', label: 'Nom du local', placeholder: 'Ex : Local technique 03' }], { okLabel: 'Placer' }); if (r && r.name) { const l = await Localisation.add(P0, { name: r.name }); await Localisation.place(P0, l, plan.id, x, y); toast('📍 Local placé ✓'); } }
      renderMarkers();
    } else if (st.tool === 'pill') {
      // pastille « local » : nom demandé, puis placée à l'endroit touché (dates et lots se règlent ensuite via le menu ⋯)
      const r = await formSheet('Nouveau point d\'intérêt', [{ name: 'name', label: 'Nom du point d\'intérêt (ex : R+6 Poteau P12)' }], { okLabel: 'Placer' });
      if (r && r.name) {
        const l = await DB.put('links', { projectId: plan.projectId, planId: plan.id, kind: 'local', shape: 'point', x, y, name: r.name.slice(0, 60), lots: {}, items: [], color: '#16a34a' });
        await reloadData(); renderMarkers(); toast('Point d\'intérêt placé ✓ — touchez-le pour les dates et documents');
      }
    } else if (st.tool === 'link') {
      createLink({ shape: 'point', x, y });
    } else if (st.tool === 'planlink') {
      createPlanLink(x, y);
    } else if (st.tool === 'photonote') {
      const r = await formSheet('Pin photos / note', [{ name: 'name', label: 'Titre', placeholder: 'Ex : Fissure voile V12, réservation manquante…' }], { okLabel: 'Créer' });
      if (!r) return;
      const l = await DB.put('links', { projectId: plan.projectId, planId: plan.id, kind: 'photonote', shape: 'point', x, y, name: r.name || 'Photos', photos: [], notes: [], items: [], ...(ctx.tag || {}) });   // v1.0.65 : niveau + lot d'où l'on vient (Plans › niveau › lot)
      await reloadData(); await openPhotoNote(l, ctx); await reloadData();
    } else if (st.tool === 'plansbox') {
      const r = await formSheet('Pin « Plans »', [{ name: 'name', label: 'Nom affiché sur le plan', placeholder: 'Ex : Plans R+5 · Zone 1' }], { okLabel: 'Créer' });
      if (!r) return;
      const src = await menu('Contenu du pin', [{ label: 'Vide — j\u2019ajoute zones et parties moi-même', icon: 'plus', value: 'empty' }, { label: 'Depuis le programme de réception…', icon: 'calendar', value: 'rec' }]);
      if (!src) return;
      const l = await DB.put('links', { projectId: plan.projectId, planId: plan.id, kind: 'plansbox', shape: 'point', x, y, name: r.name || 'Plans', zones: [], items: [] });
      if (src === 'rec' && await pbChooseRec(l)) await DB.put('links', l);
      await reloadData(); await openPlansBox(l, ctx); await reloadData();
    } else if (st.tool === 'draw' && st.shape === 'text') {
      const r = await formSheet('Texte', [{ name: 'text', label: 'Texte à afficher sur le plan (Entrée = ligne suivante)', type: 'textarea' }], { okLabel: 'Ajouter' });
      if (r && r.text) {
        pushUndo();
        plan.annotations.push({ id: DB.uid(), type: 'text', pts: [[x, y]], text: r.text, color: st.color, hue: st.hue, shade: st.shade, fs: st.textSize * base / 1000 });
        renderAnnots(); saveAnnots(); renderMarkers();
      }
    }
  }

  async function createLink(geom) {
    const r = await formSheet('Nouvel élément', [
      { name: 'name', label: 'Nom de l\'élément (ex : Poteau P12, Voile V3, Dalle zone A)', placeholder: 'Poteau P12' },
    ], { okLabel: 'Créer' });
    if (!r) return;
    const link = await DB.put('links', { projectId: plan.projectId, planId: plan.id, ...geom, name: r.name || 'Élément', color: st.color === '#ffffff' ? '#5b8def' : st.color, items: [] });
    await reloadData();
    await ctx.openLink(link);
    await reloadData();
  }

  // ---------- Menus ----------
  ($('[data-a=filters]', el)||{}).onclick = async () => {
    const v = await menu('Filtres', [
      { label: 'Tâches', icon: 'pin', checked: st.filters.tasks, value: 'tasks' },
      { label: 'Liens / éléments', icon: 'link', checked: st.filters.links, value: 'links' },
      { label: 'Annotations', icon: 'pen', checked: st.filters.annots, value: 'annots' },
      { label: 'Annotations par couleur', icon: 'pen', value: 'anncol' },
      { label: 'Points d\'intérêt', icon: 'pin', checked: st.filters.pills !== false, value: 'pills' },
      { label: 'Points d\'intérêt par état', icon: 'pin', value: 'pillst' },
      { label: st.showAllPts ? 'Afficher tout : OUI' : 'Afficher tout (points futurs)', icon: 'eye', checked: !!st.showAllPts, value: 'ptall' },
      { label: ptHideFuture() ? 'Masquer points pas actifs : OUI' : 'Masquer points pas actifs : NON', icon: 'eye', value: 'pthide' },
      { label: `Alerte avant échéance : ${ptAlertDays()} j`, icon: 'calendar', value: 'ptdays' },
      { label: 'Couleurs des états (dôme)', icon: 'pin', value: 'pillcol' },
      { label: `Taille des pins : ${{ 0.6: 'Petit', 1: 'Normal', 1.6: 'Grand' }[st.pinSize] || 'Normal'}`, icon: 'pin', value: 'size' },
    ], { compact: true });
    if (v === 'size') {
      const sz = await menu('Taille des pins', [
        { label: 'Petit', value: 0.6, checked: st.pinSize === 0.6 },
        { label: 'Normal', value: 1, checked: st.pinSize === 1 },
        { label: 'Grand', value: 1.6, checked: st.pinSize === 1.6 },
      ]);
      if (sz) { st.pinSize = sz; try { localStorage.setItem('pinSize', sz); } catch (e) {} renderMarkers(); }
    } else if (v === 'anncol') {
      // une couleur à la fois : on coche/décoche puis le menu se rouvre
      const cols = [...new Set(plan.annotations.map(a => a.hue || a.color).filter(Boolean))];
      if (!cols.length) return toast('Aucune annotation sur ce plan');
      for (;;) {
        const c = await menu('Annotations par couleur', cols.map(c => ({ label: (st.annHide.includes(c) ? 'Masqué · ' : 'Affiché · ') + c, swatch: c, value: c })));
        if (!c) break;
        st.annHide = st.annHide.includes(c) ? st.annHide.filter(x => x !== c) : [...st.annHide, c];
        saveViewFilters(); renderAnnots();
      }
    } else if (v === 'ptall') { st.showAllPts = !st.showAllPts; renderMarkers();
    } else if (v === 'pthide') { try { localStorage.setItem('ptHideFuture', ptHideFuture() ? '0' : '1'); } catch (e) {} renderMarkers();
    } else if (v === 'ptdays') {
      const r = await formSheet('Délai d\'alerte', [{ name: 'd', label: 'Jours avant l\'échéance (le point apparaît et passe en alerte)', type: 'number', value: ptAlertDays() }], { okLabel: 'Enregistrer' });
      if (r) { const n = parseInt(r.d, 10); if (n >= 1 && n <= 60) { try { localStorage.setItem('ptAlertDays', String(n)); } catch (e) {} renderMarkers(); } else toast('Entre 1 et 60 jours'); }
    } else if (v === 'pillcol') {
      await choosePillColors(() => renderMarkers());
    } else if (v === 'pillst') {
      for (;;) {
        const k = await menu('Points d\'intérêt par état', PILL_KEYS.map(([k, lab, c]) => ({ label: (st.pillHide.includes(k) ? 'Masqué · ' : 'Affiché · ') + lab, swatch: c, value: k })));
        if (!k) break;
        st.pillHide = st.pillHide.includes(k) ? st.pillHide.filter(x => x !== k) : [...st.pillHide, k];
        saveViewFilters(); renderMarkers();
      }
    } else if (v) { st.filters[v] = !st.filters[v]; saveViewFilters(); renderAnnots(); renderMarkers(); }
  };
  const openIndMenu = () => planIndicesMenu(plan, { onNew: (np) => { close(); openPlanViewer(np, ctx); }, onOpen: (p2) => { if (p2.id !== plan.id) { close(); openPlanViewer(p2, ctx); } } });

  ($('[data-a=more]', el)||{}).onclick = async () => {
    const v = await menu(plan.name, [
      { label: 'Mettre à jour le plan (nouvel indice)', icon: 'upload', value: 'indice' },
      { label: 'Indices : historique · comparer', icon: 'history', value: 'indmenu' },
      { label: 'Comparer : deux niveaux · deux indices', icon: 'layers', value: 'lvl' },
      { label: 'Partager…', icon: 'share', value: 'share' },
      ...(isCad ? [{ label: 'Calques (afficher / masquer)', icon: 'layers', value: 'layers' }, { label: 'Rechercher un texte dans le plan', icon: 'search', value: 'find' }] : []),
      ...(plan.dwgFileId || plan.dxfFileId ? [{ label: 'Tracer en PDF vectoriel (A0 → A4, épaisseurs)', icon: 'pdf', value: 'plot' }] : []),
      ...(plan.dwgFileId ? [{ label: 'Exporter en DXF', icon: 'share', value: 'dxf' }] : []),
      ...(plan.pdfFileId ? [{ label: 'Diviser ce PDF (pages / plages)', icon: 'plans', value: 'split' }] : []),
      { label: '📷 Pin photos (dossiers) : placer sur le plan', icon: 'camera', value: 'pn' },
      ...(plan.pdfFileId ? [{ label: 'Refaire l\'image du plan (coupée / incomplète)', icon: 'undo', value: 'rebuild' }] : []),
      { label: 'Renommer', icon: 'edit', value: 'rename' },
      { label: 'Ajuster à l\'écran', icon: 'plans', value: 'fit' },
      { label: 'Supprimer le plan', icon: 'trash', danger: true, value: 'del' },
    ]);
    if (v === 'fit') fit();
    if (v === 'pn') { st.tool = 'photonote'; st.toolsOpen = false; renderTools(); toast('📷 Touchez le plan à l\'endroit du pin photos'); }
    if (v === 'rebuild' && await planRebuild(plan)) { const u = await fileURL(plan.fileId); el.querySelectorAll('.stage > img, .loupe img').forEach(im => { im.src = u; }); }
    if (v === 'lvl') compareMenu(plan);
    if (v === 'layers') cadLayers();
    if (v === 'find') cadFind();
    if (v === 'share') sharePlanMenu(plan, { tasks: st.tasks, links: st.links });
    if (v === 'plot') plotPlan(plan);
    if (v === 'dxf') exportDxfOfPlan(plan);
    if (v === 'split') splitPdfFlow(null, plan);
    if (v === 'pdfsh' || v === 'dwgsh') { const f = await DB.get('files', v === 'pdfsh' ? plan.pdfFileId : plan.dwgFileId); if (f && f.blob) shareBlob(f.blob, safeName(plan.name.replace(/ - p\d+$/, '')) + (v === 'pdfsh' ? '.pdf' : '.dwg')); else toast('Fichier introuvable (synchronisez)'); }
    if (v === 'indice') { const np = await newPlanIndice(plan); if (np) { close(); openPlanViewer(np, ctx); } }
    if (v === 'indmenu') openIndMenu();
    if (v === 'rename') {
      const r = await formSheet('Renommer', [{ name: 'name', label: 'Nom du plan', value: plan.name }]);
      if (r && r.name) { plan.name = r.name; await DB.put('plans', plan); $('h1', el).innerHTML = await planHeadHtml(plan); $('h1', el).title = plan.name; }
    }
    if (v === 'del' && await confirmBox('Supprimer ce plan et ses annotations ?')) {
      await DB.del('plans', plan.id); await DB.del('files', plan.fileId);
      if (plan.prevId) { const prev = await DB.get('plans', plan.prevId); if (prev && prev.supersededBy === plan.id) { delete prev.supersededBy; await DB.put('plans', prev); } }   // l'indice précédent redevient le plan actuel
      if (plan.pdfFileId && !(await DB.byProject('plans', plan.projectId)).some(p => p.pdfFileId === plan.pdfFileId)) await DB.del('files', plan.pdfFileId);
      for (const l of st.links.filter(l => l.planId === plan.id)) await DB.del('links', l.id);
      for (const t of st.tasks.filter(t => t.planId === plan.id)) { t.planId = null; t.x = t.y = null; await DB.put('tasks', t); }
      close();
    }
  };

  renderTools();
  renderAnnots();
  await reloadData();
  requestAnimationFrame(() => {
    if (closed || !el.isConnected || !fit()) return;
    // v1.0.66 : ouvert « sur le plan » depuis une photo / un pin : zoom sur l'endroit exact, avec un cercle qui clignote
    if (ctx.focus && ctx.focus.x != null) { const vw = viewer.clientWidth, vh = viewer.clientHeight; st.scale = Math.min(st.fitScale * 48, Math.max(st.fitScale * 5, Math.min(vw, vh) / (Math.max(W, H) / 12)));
      st.tx = vw / 2 - ctx.focus.x * st.scale; st.ty = vh / 2 - ctx.focus.y * st.scale; applyT();
      { const NS = 'http://www.w3.org/2000/svg', gp = document.createElementNS(NS, 'g'); gp.setAttribute('class', 'focus-pin'); gp.setAttribute('transform', `translate(${ctx.focus.x} ${ctx.focus.y}) scale(${pinM() / st.scale})`);   // v1.0.81 : même taille que les pins (suit le zoom)   // v1.0.72 : pin 3D rouge à l'endroit exact (bille + tige)
        gp.innerHTML = '<defs><radialGradient id="fpg" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#ff8a8a"/><stop offset=".45" stop-color="#e11d2e"/><stop offset="1" stop-color="#7f0f1a"/></radialGradient><linearGradient id="fps" x1="0" x2="1"><stop offset="0" stop-color="#e5e7eb"/><stop offset=".5" stop-color="#9ca3af"/><stop offset="1" stop-color="#4b5563"/></linearGradient></defs><ellipse cx="2" cy="1" rx="9" ry="3.5" fill="rgba(0,0,0,.35)"/><rect x="-2.6" y="-40" width="5.2" height="40" rx="2.4" fill="url(#fps)"/><circle cx="0" cy="-52" r="17" fill="url(#fpg)" stroke="rgba(0,0,0,.35)" stroke-width="1"/><ellipse cx="-6" cy="-58" rx="5.5" ry="4" fill="rgba(255,255,255,.65)"/>';
        $('.ov', el).appendChild(gp); focusG = gp; }   // v1.0.86 : garde la référence ; v1.0.81 : le pin reste tant qu'on est dans le plan, il part à la fermeture
      const ring = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); ring.setAttribute('cx', ctx.focus.x); ring.setAttribute('cy', ctx.focus.y); ring.setAttribute('r', 60 / st.scale); ring.setAttribute('fill', 'none'); ring.setAttribute('stroke', '#facc15'); ring.setAttribute('stroke-width', 6 / st.scale); ring.setAttribute('class', 'focus-ring');
      $('.ov', el).appendChild(ring);
      // v1.0.260 : après ~5 s le pin d'arrivée ET le cercle jaune disparaissent ; le vrai marqueur du point (ex. gyrophare d'alerte) reste affiché à sa place
      const fz = setTimeout(() => { if (closed) return; try { ring.remove(); if (focusG) { focusG.remove(); focusG = null; } renderMarkers(); } catch (e) {} }, 5000); cleanups.push(() => clearTimeout(fz)); }
  });
  // v1.0.63 : le clavier (titre d'un pin…) change seulement la hauteur → on garde le zoom ; on recadre seulement si la largeur change (rotation)
  let lastW = window.innerWidth; onResize = () => { if (Math.abs(window.innerWidth - lastW) < 2) { applyT(); return; } lastW = window.innerWidth; fit(); };
  window.addEventListener('resize', onResize);
}

// ---------- Apparence des pins d'éléments : emoji + couleur selon le contenu (ou choix manuel) ----------
const PIN_LOOKS = {
  coffrage: ['📐', '#2563eb', 'Plan coffrage'], ferraillage: ['🔩', '#dc2626', 'Plan ferraillage'], coupe: ['✂️', '#7c3aed', 'Coupe'],
  photo: ['📷', '#16a34a', 'Photos'], pv: ['📝', '#475569', 'PV'], note: ['🗒️', '#475569', 'Notes'], doc: ['📄', '#475569', 'Document'],
  cad: ['🧊', '#0891b2', 'AutoCAD / 3D'], url: ['🔗', '#ea580c', 'Lien web / Drive'], custom: ['📁', '#d97706', 'Rubrique'], mix: ['📎', '#ca8a04', 'Plusieurs types'],
};
const PIN_EMOJIS = ['📐', '🔩', '✂️', '📷', '📄', '📝', '🧊', '🔗', '📁', '📎', '🏗️', '🧱', '🪜', '🚪', '🪟', '⚡', '💧', '🔥', '⚠️', '✅', '⭐', '📌', '🎯', '🧰', '🛗', '🌀', '🏛️', '🔷'];
const PIN_COLORS = ['#2563eb', '#dc2626', '#16a34a', '#7c3aed', '#ea580c', '#0891b2', '#ca8a04', '#db2777', '#475569', '#0f766e', '#1e3a8a', '#111827'];
const PILL_DEFS = '<defs><filter id="pillGlow" x="-60%" y="-80%" width="220%" height="260%"><feGaussianBlur stdDeviation="3.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter><linearGradient id="ptGlass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".42"/><stop offset=".45" stop-color="#fff" stop-opacity=".06"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></linearGradient></defs>';
// état d'une pastille : début / échéance (l.start, l.due) puis avancement des lots
// gris = pas commencé · bleu = en cours · vert = loin de l'échéance · rouge = proche ou dépassée (clignote) · ✓ = terminé
const PILL_ALERT_DAYS = 3;   // vert = à 3 jours ou moins de l'échéance (pas encore démarré) · rouge = échéance atteinte, clignote jusqu'au « Démarré »
// attente client : l.hold (date du début de l'arrêt en cours) + l.holdDays (jours d'arrêt déjà cumulés) repoussent l'échéance effective
function holdTotal(l) {
  let n = +l.holdDays || 0;
  if (l.hold && typeof avDaysTo === 'function') n += Math.max(0, -avDaysTo(l.hold));
  return n;
}
function dueEff(l) {
  if (!l.due) return null;
  const n = +l.holdDays || 0;
  if (!n) return l.due;
  const d = new Date(l.due + 'T00:00:00'); d.setDate(d.getDate() + n);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
const ptDueDays = (l) => (l.due && typeof avDaysTo === 'function') ? avDaysTo(dueEff(l)) : null;
// v1.0.x : réglages d'alerte (appareil) — délai « bientôt » réglable (défaut 3 j) ; masquer les points dont le moment n'est pas venu
function ptAlertDays() { try { const n = parseInt(localStorage.getItem('ptAlertDays'), 10); return n >= 1 && n <= 60 ? n : PILL_ALERT_DAYS; } catch (e) { return PILL_ALERT_DAYS; } }
function ptHideFuture() { try { return localStorage.getItem('ptHideFuture') !== '0'; } catch (e) { return true; } }
// moment (ms) de l'échéance effective (date + heure) ; sans heure : fin de journée
function ptDueMs(l) { const d = dueEff(l); if (!d) return null; return new Date(d + 'T' + (l.dueTime || '23:59') + ':00').getTime(); }
function ptStartMs(l) { return l.start ? new Date(l.start + 'T' + (l.startTime || '00:00') + ':00').getTime() : null; }
// échéance de la société (objectif interne) : l.dueCo + l.dueCoTime ; retard société = jaune
function ptCoMs(l) { return l.dueCo ? new Date(l.dueCo + 'T' + (l.dueCoTime || '23:59') + ':00').getTime() : null; }
function ptCoLeft(l) { const m = ptCoMs(l); return m == null ? null : (m - Date.now()) / 864e5; }
const ptLateTxt = (ms) => ms >= 864e5 ? Math.floor(ms / 864e5) + ' j' : Math.max(1, Math.floor(ms / 36e5)) + ' h';
// jours (décimaux) avant l'échéance effective ; <= 0 : atteinte
function ptDueLeft(l) { const m = ptDueMs(l); return m == null ? null : (m - Date.now()) / 864e5; }
// un point est « actif » (affiché) quand son moment est venu : démarré, en alerte, début atteint ou échéance proche ; sans dates il reste affiché
function ptActive(l) {
  if (l.kind !== 'local') return true;
  if (l.finished || l.started || l.endReq || l.hold) return true;
  const s = ptStartMs(l), d = ptDueLeft(l), c = ptCoLeft(l);
  if (s == null && d == null && c == null) return true;
  if (ptLate(l)) return true;
  if (s != null && Date.now() >= s) return true;
  if (d != null && d <= ptAlertDays()) return true;
  if (c != null && c <= ptAlertDays()) return true;
  return false;
}
// retard d'un point : échéance du maître d'ouvrage (rouge) · fin / objectif de la société (jaune) · début non démarré (jaune)
// « Démarré » ne coupe PAS l'alerte : le signal continue, avec le nombre de jours de retard, jusqu'à « Terminé » (alors vert ✓)
function ptLate(l) {
  if (l.kind !== 'local' || l.finished) return null;
  if (l.due) { const d = ptDueDays(l); if (d != null && d <= 0) return { al: 'red', kind: 'échéance', days: Math.max(0, -d) }; }
  if (l.dueCo && typeof avDaysTo === 'function') { const d = avDaysTo(l.dueCo); if (d <= 0) return { al: 'co', kind: 'fin', days: Math.max(0, -d) }; }
  if (l.start && !l.started && typeof avDaysTo === 'function') { const d = avDaysTo(l.start); if (d < 0) return { al: 'co', kind: 'début', days: -d }; }
  return null;
}
function pointAlert(l) {
  if (l.kind !== 'local' || l.finished) return null;
  if (l.endReq) return 'purple';                       // demande de fin du propriétaire (reste jusqu'à « Terminé »)
  if (l.hold) return 'client';                         // arrêt / attente du client : ce n'est pas notre retard
  const lt = ptLate(l); if (lt) return lt.al;
  if (l.started || !l.due) return null;
  const d = ptDueLeft(l);
  if (d != null && d <= ptAlertDays()) return 'green';
  return null;
}
// couleur d'un état : réglage de l'utilisateur (« Couleurs des états ») sinon couleur par défaut
let _pillCols = null;
function pillColors() { if (!_pillCols) { try { _pillCols = JSON.parse(localStorage.getItem('pillColors') || '{}') || {}; } catch (e) { _pillCols = {}; } } return _pillCols; }
function pillColor(k) { return pillColors()[k] || (PILL_KEYS.find(x => x[0] === k) || [])[2] || '#64748b'; }
function localPillLook(l) {
  const today = todayISO(), sts = typeof avStatus === 'function' ? Object.values(l.lots || {}).map(r => avStatus(r)) : [];
  if (l.finished || (sts.length && sts.every(x => x === 'done' || x === 'donelate'))) return { c: pillColor('done'), e: '✓', pulse: false, alert: null };
  const al = pointAlert(l);
  if (al === 'red') return { c: pillColor('red'), e: '', pulse: true, alert: al };
  if (al === 'co') return { c: pillColor('co'), e: '', pulse: true, alert: al };
  if (al === 'client') return { c: pillColor('client'), e: '', pulse: false, alert: al };
  if (al === 'green') return { c: pillColor('green'), e: '', pulse: false, alert: al };
  if (al === 'purple') return { c: pillColor('purple'), e: '', pulse: false, alert: al };
  if (l.started) return { c: pillColor('blue'), e: '', pulse: false, alert: null };
  return { c: pillColor('grey'), e: '', pulse: false, alert: null };   // neutre : pas d'alerte
}
// clé d'état d'un point d'intérêt (pour le filtre et les couleurs) : red · client · green · purple · blue · done · grey
function pillKey(l) {
  const lk = localPillLook(l);
  if (lk.e === '✓') return 'done';
  if (lk.alert) return lk.alert;
  if (l.started) return 'blue';
  return 'grey';
}
const PILL_KEYS = [['red', 'Retard · maître d\'ouvrage', '#dc2626'], ['co', 'Retard · société', '#eab308'], ['client', 'Attente client', '#f59e0b'], ['green', 'Bientôt · avant l\'échéance', '#16a34a'], ['purple', 'Demande de fin', '#7c3aed'], ['blue', 'Démarré', '#2563eb'], ['grey', 'Neutre', '#64748b'], ['done', 'Terminé ✓', '#15803d']];
// choix de la couleur du dôme pour chaque état (retard, attente client…) ; mémorisé sur l'appareil
async function choosePillColors(after) {
  const PAL = ['#dc2626', '#ef4444', '#f97316', '#f59e0b', '#eab308', '#16a34a', '#22c55e', '#0891b2', '#2563eb', '#3b82f6', '#7c3aed', '#db2777', '#64748b', '#111827'];
  for (;;) {
    const k = await menu('Couleurs des états (dôme)', [...PILL_KEYS.map(([k, lab]) => ({ label: lab, swatch: pillColor(k), value: k })), { label: 'Réinitialiser les couleurs', icon: 'undo', value: '__reset' }]);
    if (!k) break;
    if (k === '__reset') { _pillCols = {}; try { localStorage.removeItem('pillColors'); } catch (e) {} if (after) after(); continue; }
    const lab = (PILL_KEYS.find(x => x[0] === k) || [])[1] || '';
    const c = await menu('Couleur · ' + lab, PAL.map(c => ({ label: c, swatch: c, value: c, checked: c === pillColor(k) })));
    if (!c) continue;
    _pillCols = { ...pillColors(), [k]: c };
    try { localStorage.setItem('pillColors', JSON.stringify(_pillCols)); } catch (e) {}
    if (after) after();
  }
}
function saveViewFilters() { try { localStorage.setItem('viewFilters', JSON.stringify({ filters: st.filters, annHide: st.annHide, pillHide: st.pillHide })); } catch (e) {} }
function pinLook(l) {
  if (l.kind === 'plansbox') return { e: l.emoji || '📚', c: l.pinColor || '#1e3a8a' };
  if (l.kind === 'recpin') { if (l.recKind === 'Non-conformité') return l.recLifted ? { e: '✅', c: '#16a34a' } : { e: '⚠️', c: '#dc2626' };
    if (l.recStatus === 'reserve') return l.recLifted ? { e: '✅', c: '#16a34a' } : { e: '⚠️', c: '#dc2626' };   // v1.0.71 : rouge = anomalie ouverte, vert = traitée
    return { e: l.recKind === 'Bétonnage' ? '🧱' : '🔩', c: ({ ok: '#16a34a', pending: '#64748b', progress: '#2563eb' })[l.recStatus] || '#64748b' }; }
  if (l.kind === 'photonote') return l.state === 'done' ? { e: '✅', c: '#16a34a' } : { e: l.emoji || '📷', c: l.pinColor || '#0d9488' };
  if (l.emoji) return { e: l.emoji, c: l.pinColor || l.color || '#2563eb' };
  const cats = [...new Set((l.items || []).map(i => i.kind === 'url' && !LINK_CATS.some(c => c.key === i.cat) ? 'url' : i.cat))];
  if (!cats.length) return { e: '', c: l.pinColor || l.color || '#5b8def' };
  if (cats.length > 1) return { e: PIN_LOOKS.mix[0], c: l.pinColor || PIN_LOOKS.mix[1] };
  const k = PIN_LOOKS[cats[0]] ? cats[0] : String(cats[0]).startsWith('x_') ? 'custom' : 'doc';
  return { e: PIN_LOOKS[k][0], c: l.pinColor || PIN_LOOKS[k][1] };
}
async function choosePinLook(l) {
  const v = await menu('Icône du pin', [{ label: 'Automatique (selon les documents)', icon: 'check', value: '__auto', checked: !l.emoji }, ...PIN_EMOJIS.map(e => ({ label: `${e}`, value: e, checked: l.emoji === e }))]);
  if (!v) return false;
  l.emoji = v === '__auto' ? null : v;
  const c = await menu('Couleur du pin', [{ label: 'Automatique', icon: 'check', value: '__auto', checked: !l.pinColor }, ...PIN_COLORS.map(x => ({ label: x, swatch: x, value: x, checked: l.pinColor === x }))]);
  if (c) l.pinColor = c === '__auto' ? null : c;
  await DB.put('links', l); return true;
}
const plansboxCount = (l) => (l.zones || []).reduce((a, z) => a + (z.parts || []).reduce((b, p) => b + (p.docs || []).length, 0), 0);

// ---------- Partager un plan : fichier d'origine (PDF / DWG / DXF / image) ou PDF annoté (dessins, couleurs, pins) ----------
async function planOverlayCanvas(plan, tasks, links, outW, noAnn) {
  const W = plan.w, H = plan.h, k = outW / W, base = Math.max(W, H), pr = base / 42;   // pins d'export : bien lisibles sur le PDF
  const pins = [
    ...tasks.filter(t => t.planId === plan.id && t.x != null).map(t => { const c = (STATUS[t.status] || STATUS.open).color; return `<g transform="translate(${t.x},${t.y})"><path d="M0,0 C${-pr * .3},${-pr * .7} ${-pr},${-pr} ${-pr},${-pr * 1.85} A${pr},${pr} 0 1 1 ${pr},${-pr * 1.85} C${pr},${-pr} ${pr * .3},${-pr * .7} 0,0Z" fill="${c}" stroke="#fff" stroke-width="${pr * .14}"/><text x="0" y="${-pr * 1.5}" text-anchor="middle" font-size="${pr * .95}" font-weight="700" fill="#fff" font-family="Arial">${t.num || ''}</text></g>`; }),
    ...links.filter(l => l.planId === plan.id).map(l => { const x = l.shape === 'zone' ? l.x + l.w / 2 : l.x, y = l.shape === 'zone' ? l.y + l.h / 2 : l.y, P = pinLook(l);
      return `<g transform="translate(${x},${y})"><circle r="${pr * .8}" fill="${P.c}" stroke="#fff" stroke-width="${pr * .12}"/>${l.name ? `<text y="${pr * 1.9}" text-anchor="middle" font-size="${pr * .8}" font-weight="700" fill="${P.c}" stroke="#fff" stroke-width="${pr * .18}" paint-order="stroke" font-family="Arial">${esc(String(l.name).slice(0, 30))}</text>` : ''}</g>`; }),
  ].join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(W * k)}" height="${Math.round(H * k)}" viewBox="0 0 ${W} ${H}">${noAnn ? '' : (plan.annotations || []).map(annotSVG).join('')}${pins}</svg>`;
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try { const im = await loadImage(url); const c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return c; }
  finally { URL.revokeObjectURL(url); }
}
// dessins du plan écrits en vectoriel dans le PDF (nets à tout zoom, comme le plan)
function annotPdfDraw(pg, a, ox, oy, s, font) {
  const { rgb } = PDFLib, hx = String(a.color || '#e11d48').replace('#', ''), n = parseInt(hx.length === 3 ? hx.split('').map(c => c + c).join('') : hx.slice(0, 6), 16) || 0;
  const col = rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
  // v1.0.108 : le contour garde la couleur de la palette (comme à l'écran), le remplissage prend l'intensité
  const hl = String(a.hue || a.color || '#e11d48').replace('#', ''), nl = parseInt(hl.length === 3 ? hl.split('').map(c => c + c).join('') : hl.slice(0, 6), 16) || 0;
  const lc = rgb(((nl >> 16) & 255) / 255, ((nl >> 8) & 255) / 255, (nl & 255) / 255), sw = (a.sw || 3) * s, P = a.pts || [], [p, q] = P;
  const path = (d, o) => pg.drawSvgPath(d, { x: ox, y: oy, scale: s, borderLineCap: PDFLib.LineCapStyle.Round, borderLineJoin: PDFLib.LineJoinStyle.Round, ...o });
  const fcol = a.fh ? hexRgbPdf(fillHexOf(a)) : null;
  // PDF sans transparence : les viewers mobiles rendent mal les calques transparents (bords flous)
  const tint = (c) => solidTint(c);
  const line = (pts, closed) => 'M' + pts.map(t => t[0] + ' ' + t[1]).join(' L') + (closed ? ' Z' : '');
  const stroke = { borderColor: lc, borderWidth: Math.max(0.5, a.sw * s) };   // épaisseur à l'échelle de la page, comme à l'écran
  switch (a.type) {
    case 'pen': case 'poly': return P.length > 1 && path(line(P), stroke);
    case 'line': return path(line([p, q]), stroke);
    case 'polygon': case 'rect': case 'box': case 'ellipse': case 'disc': {
      if (P.length < 2 || (a.type === 'polygon' && P.length <= 2)) return;
      const mode = fillMode(a), half = a.type === 'disc' || a.type === 'box', edge = half ? { ...stroke, borderWidth: Math.max(0.5, a.sw * s / 2) } : stroke;
      let d;
      if (a.type === 'polygon') d = line(P, true);
      else if (a.type === 'rect' || a.type === 'box') { const x = Math.min(p[0], q[0]), y = Math.min(p[1], q[1]), w = Math.abs(q[0] - p[0]), h = Math.abs(q[1] - p[1]); d = `M${x} ${y} H${x + w} V${y + h} H${x} Z`; }
      else { const dc = a.type === 'disc', cx = dc ? p[0] : (p[0] + q[0]) / 2, cy = dc ? p[1] : (p[1] + q[1]) / 2, rx = dc ? Math.hypot(q[0] - p[0], q[1] - p[1]) : Math.abs(q[0] - p[0]) / 2, ry = dc ? rx : Math.abs(q[1] - p[1]) / 2; d = `M${cx - rx} ${cy} A${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`; }
      if (mode === 'solid') return path(d, { ...edge, color: fcol || col, opacity: fillOp(a) });
      if (mode === 'hatch') hatchSegs(closedPoly(a), a.angle || 45, hatchGap(a)).forEach(g => path(`M${g[0][0]} ${g[0][1]} L${g[1][0]} ${g[1][1]}`, { borderColor: fcol || lc, borderWidth: Math.max(0.3, hatchSW(a) * s), borderLineCap: PDFLib.LineCapStyle.Butt }));
      return path(d, edge);   // contour par-dessus (vide si pas de remplissage)
    }
    case 'cloud': return path(cloudPath(p[0], p[1], q[0], q[1], (a.sw || 3) * 6), stroke);
    case 'arrow': { const ang = Math.atan2(q[1] - p[1], q[0] - p[0]), h = (a.sw || 3) * 5, a1 = [q[0] - h * Math.cos(ang - 0.45), q[1] - h * Math.sin(ang - 0.45)], a2 = [q[0] - h * Math.cos(ang + 0.45), q[1] - h * Math.sin(ang + 0.45)];
      path(line([p, q]), stroke); return path(line([q, a1, a2], true), { color: lc, borderColor: lc, borderWidth: sw / s }); }
    case 'text': { const fs = a.fs || 24; textLines(a).forEach((ln, i) => { const t = ln.replace(/[^\x20-\xFF]/g, ''); if (t && font) pg.drawText(t, { x: ox + p[0] * s, y: oy - (p[1] + i * fs * 1.2) * s, size: fs * s, font, color: col }); }); return; }
  }
}
// v1.0.176 : pins écrits en vectoriel dans le PDF (nets à tout zoom, comme les dessins) au lieu d'une image
function pinsPdfDraw(pg, plan, tasks, links, ox, oy, s, font, fontB) {
  const base = Math.max(plan.w, plan.h), pr = base / 42, white = PDFLib.rgb(1, 1, 1);
  const col = (h) => hexRgbPdf(String(h || '#e11d48'));
  const txt = (t, x, y, size, f, c) => { const u = String(t == null ? '' : t).replace(/[^\x20-\xFF]/g, ''); if (!u) return; const w = f.widthOfTextAtSize(u, size * s); pg.drawText(u, { x: ox + x * s - w / 2, y: oy - y * s, size: size * s, font: f, color: c }); };
  for (const t of tasks.filter(t => t.planId === plan.id && t.x != null)) {
    const c = col((STATUS[t.status] || STATUS.open).color);
    pg.drawSvgPath(`M0,0 C${-pr * .3},${-pr * .7} ${-pr},${-pr} ${-pr},${-pr * 1.85} A${pr},${pr} 0 1 1 ${pr},${-pr * 1.85} C${pr},${-pr} ${pr * .3},${-pr * .7} 0,0Z`, { x: ox + t.x * s, y: oy - t.y * s, scale: s, color: c, borderColor: white, borderWidth: pr * .14 * s });
    txt(t.num || '', t.x, t.y - pr * 1.5 + pr * .33, pr * .95, fontB, white);
  }
  for (const l of links.filter(l => l.planId === plan.id)) {
    const x = l.shape === 'zone' ? l.x + l.w / 2 : l.x, y = l.shape === 'zone' ? l.y + l.h / 2 : l.y, P = pinLook(l), c = col(P.c), r = pr * .8;
    pg.drawCircle({ x: ox + x * s, y: oy - y * s, size: r * s, color: c, borderColor: white, borderWidth: pr * .12 * s });
    if (l.name) txt(l.name, x, y + pr * 1.9, pr * .8, fontB, c);
  }
}
async function annotatedPlanPdf(plan, tasks, links, fmt, withPins = true, hq = false) {
  // 1) plan PDF d'origine : la page reste vectorielle, les dessins sont écrits en vectoriel par-dessus (nets au zoom, sur WhatsApp aussi)
  if (plan.pdfFileId) {
    const f = await DB.get('files', plan.pdfFileId);
    if (f && f.blob) { try {
      await needPdfLib();
      const src = await PDFLib.PDFDocument.load(await f.blob.arrayBuffer(), { ignoreEncryption: true }), out = await PDFLib.PDFDocument.create();
      const [pg] = await out.copyPages(src, [(plan.pdfPage || 1) - 1]); out.addPage(pg);
      const rot = ((pg.getRotation().angle % 360) + 360) % 360, mb = pg.getMediaBox(), W = mb.width, H = mb.height;
      const hasPins = withPins && (tasks.some(t => t.planId === plan.id && t.x != null) || links.some(l => l.planId === plan.id));
      // Toutes rotations : dessins (et pins en haute précision) écrits en vectoriel, dans le repère de la page non tournée,
      // via une matrice qui ramène le repère affiché du plan (y vers le bas) sur la page (/Rotate 0, 90, 180, 270)
      const dispW = rot === 90 || rot === 270 ? H : W, s = dispW / plan.w;
      const M = rot === 90 ? [0, 1, -1, 0, mb.x, mb.y] : rot === 270 ? [0, -1, 1, 0, mb.x + W, mb.y + H] : rot === 180 ? [-1, 0, 0, -1, mb.x + W, mb.y] : [1, 0, 0, 1, mb.x, mb.y + H];
      const font = await out.embedFont(PDFLib.StandardFonts.Helvetica), fontB = await out.embedFont(PDFLib.StandardFonts.HelveticaBold);
      pg.pushOperators(PDFLib.pushGraphicsState(), PDFLib.concatTransformationMatrix(...M));
      for (const a of plan.annotations || []) { try { annotPdfDraw(pg, a, 0, 0, s, a.bold ? fontB : font); } catch (e) { console.warn('annot', a.type, e); } }
      let pinsVec = true;
      if (hasPins && hq) { try { pinsPdfDraw(pg, plan, tasks, links, 0, 0, s, font, fontB); } catch (e) { console.warn('pins vectoriels', e); pinsVec = false; } }
      pg.pushOperators(PDFLib.popGraphicsState());
      if (hasPins && (!hq || !pinsVec)) {
        // pins en calque PNG (qualité normale) : seulement les pins, posés dans le bon sens
        const ov = await planOverlayCanvas(plan, tasks, links, Math.min(5000, Math.max(plan.w, 3000)), true), png = await out.embedPng(await new Promise(r => ov.toBlob(b => b.arrayBuffer().then(r), 'image/png')));
        const o = rot === 90 ? { x: mb.x + W, y: mb.y, width: H, height: W } : rot === 180 ? { x: mb.x + W, y: mb.y + H, width: W, height: H } : rot === 270 ? { x: mb.x, y: mb.y + H, width: H, height: W } : { x: mb.x, y: mb.y, width: W, height: H };
        pg.drawImage(png, rot ? { ...o, rotate: PDFLib.degrees(rot) } : o);
      }
      return new Blob([await out.save()], { type: 'application/pdf' });
    } catch (e) { console.warn('pdf annot', e); } }
  }
  // 2) DWG / DXF / image : rendu haute définition + annotations, mis en page sur le format choisi
  let base;
  if (plan.dwgFileId || plan.dxfFileId) { const D = await cadOfPlan(plan); base = cadRaster(D, 7000, { hidden: plan.hiddenLayers || [] }).canvas; }
  else { const f = await DB.get('files', plan.fileId); base = document.createElement('canvas'); const im = await loadImage(BlobURL.get(f.id, f.blob)); base.width = im.naturalWidth; base.height = im.naturalHeight; base.getContext('2d').drawImage(im, 0, 0); }
  // dessins et pins posés en calque PNG transparent (sans compression JPEG) : les traits restent nets
  const ov = await planOverlayCanvas(plan, withPins ? tasks : [], withPins ? links : [], base.width);
  const { jsPDF } = window.jspdf; let [PW, PH] = PAPER[fmt] || PAPER.A3; const land = base.width >= base.height; if (!land) [PW, PH] = [PH, PW];
  const doc = new jsPDF({ orientation: land ? 'l' : 'p', unit: 'mm', format: [PW, PH], compress: true });
  const M = 6, k = Math.min((PW - 2 * M) / base.width, (PH - 2 * M) / base.height), w = base.width * k, h = base.height * k;
  doc.addImage(base.toDataURL('image/jpeg', hq ? 0.98 : 0.92), 'JPEG', (PW - w) / 2, (PH - h) / 2, w, h, undefined, 'FAST');
  doc.addImage(ov.toDataURL('image/png'), 'PNG', (PW - w) / 2, (PH - h) / 2, w, h, undefined, 'FAST');
  doc.setFontSize(8); doc.setTextColor(90); doc.text(pt(`${plan.name}${plan.indice ? ' · Ind. ' + planIndice(plan) : ''} · annoté le ${fmtDate(todayISO())}`), M, PH - 2.5);
  return doc.output('blob');
}
async function sharePlanMenu(plan, { tasks = [], links = [] } = {}) {
  const orig = plan.pdfFileId ? ['pdf', 'PDF'] : plan.dwgFileId ? ['dwg', 'DWG'] : plan.dxfFileId ? ['dxf', 'DXF'] : ['img', 'image'];
  const nA = (plan.annotations || []).length + tasks.filter(t => t.planId === plan.id && t.x != null).length + links.filter(l => l.planId === plan.id).length;
  const v = await menu('Partager le plan', [
    { label: `📄 Original (${orig[1]} tel que reçu)`, icon: 'share', value: 'orig' },
    { label: `✏️ PDF annoté · qualité normale (sans pins)`, icon: 'pdf', value: 'annotnp' },
    { label: `📍 PDF annoté · qualité normale (avec pins${nA ? ' · ' + nA : ''})`, icon: 'pdf', value: 'annot' },
    { label: `💎 PDF annoté · haute précision (vectoriel, sans pins)`, icon: 'pdf', value: 'annothq' },
    ...(plan.dwgFileId ? [{ label: '📐 DXF (pour AutoCAD)', icon: 'share', value: 'dxf' }] : []),
    ...(plan.dwgFileId || plan.dxfFileId ? [{ label: '🖨️ PDF vectoriel à l\'échelle (A0 → A4)', icon: 'pdf', value: 'plot' }] : []),
  ]);
  if (!v) return;
  const nm = safeName(plan.name.replace(/ - p\d+$/, ''));
  if (v === 'orig') {
    const id = plan.pdfFileId || plan.dwgFileId || plan.dxfFileId || plan.fileId, f = await DB.get('files', id);
    if (!f || !f.blob) return toast('Fichier introuvable (synchronisez)');
    return shareBlob(f.blob, nm + '.' + (orig[0] === 'img' ? ((f.mime || '').includes('png') ? 'png' : 'jpg') : orig[0]));
  }
  if (v === 'dxf') return exportDxfOfPlan(plan);
  if (v === 'plot') return plotPlan(plan);
  const withPins = v === 'annot', hq = v === 'annothq';
  if (typeof Team !== 'undefined' && Team.featGate && !(await Team.featGate('plansend'))) return;
  if (hq && typeof Team !== 'undefined' && Team.featGate && !(await Team.featGate('plansendhq'))) return;   // v1.0.176 : haute précision = fonction premium réglable par pack   // v1.0.57 : fonction premium
  const fmt = plan.pdfFileId ? 'A3' : await menu('Format du PDF annoté', ['A0', 'A1', 'A2', 'A3', 'A4'].map(x => ({ label: x, value: x, checked: x === 'A3' })));
  if (!fmt) return;
  const ld = loading('Création du PDF annoté…');
  try { const b = await annotatedPlanPdf(plan, tasks, links, fmt, withPins, hq); ld.close(); await shareBlob(b, nm + (hq ? '_annote_HD.pdf' : withPins ? '_annote.pdf' : '_annote_sans_pins.pdf')); }
  catch (e) { ld.close(); console.error(e); alertBox('Erreur : ' + (e.message || e)); }
}
