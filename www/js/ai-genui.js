/*
 * SiteTeam AI — Generative UI Engine
 *
 * Le modèle (ou le planificateur) ne produit JAMAIS de HTML ni de JavaScript : il produit une SPÉCIFICATION JSON { v:1, blocks:[…] }.
 * Cette spécification est validée par un schéma strict par type de composant (registre fermé), puis rendue par du DOM construit
 * uniquement avec createElement / textContent. Aucun innerHTML, aucun attribut venant de la spécification (href, style, on*),
 * aucune URL arbitraire : les fichiers viennent de l'hôte (blob locaux) et les actions passent par l'agent (droits, aperçu, confirmation).
 *
 * Composants : text, alert, kpis, table, chart, tree (organigramme / hiérarchie), form, fiche, document (PDF / image), plan2d, bim3d,
 * gantt (timeline), actions, dashboard. Export : PDF (jsPDF), Excel (.xlsx via fflate), CSV.
 */
(function (root, factory) {
  let N = root && root.SiteTeamAgentNLU;
  if (!N && typeof module === 'object' && module.exports) { try { N = require('./ai-agent-nlu.js'); } catch (e) { N = null; } }
  const api = factory(root, N);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SiteTeamGenUI = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root, N) {
  'use strict';
  const fold = N ? N.fold : (s => String(s == null ? '' : s).toLowerCase());
  const VERSION = '1.0.0';
  const MAX_BLOCKS = 12, MAX_ROWS = 500, MAX_NODES = 300, MAX_ITEMS = 200;
  const TONES = ['neutral', 'info', 'ok', 'warn', 'danger'];
  const KINDS = ['project', 'plan', 'folder', 'task', 'form', 'report', 'reception'];
  const PALETTE = ['#35d3f0', '#6ee7a8', '#ffc857', '#ff7a8a', '#b69cff', '#5fa8ff'];
  const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

  // ---------------------------------------------------------------------------------------------------------------
  // Validation (registre fermé)
  // ---------------------------------------------------------------------------------------------------------------
  const fail = m => { throw new Error(m); };
  const str = (v, max = 200, req = false) => { if (v == null || v === '') { if (req) fail('texte requis'); return undefined; } if (typeof v !== 'string' && typeof v !== 'number') fail('texte invalide'); const s = String(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ').slice(0, max); return s; };
  const num = (v, min = -1e12, max = 1e12) => { if (typeof v !== 'number' || !isFinite(v) || v < min || v > max) fail('nombre invalide'); return v; };
  const oneOf = (v, list, def) => { if (v == null) return def; if (!list.includes(v)) fail('valeur non autorisée'); return v; };
  const arr = (v, max, fn, min = 0) => { if (!Array.isArray(v) || v.length < min || v.length > max) fail('liste invalide'); return v.map(fn); };
  const obj = (v) => { if (!v || typeof v !== 'object' || Array.isArray(v)) fail('objet invalide'); for (const k of Object.keys(v)) if (BAD_KEYS.has(k)) fail('clé interdite'); return v; };
  const known = (v, keys) => { obj(v); for (const k of Object.keys(v)) if (!keys.includes(k)) fail('propriété non autorisée : ' + String(k).slice(0, 24)); return v; };
  const date = v => { const s = str(v, 10, true); if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) fail('date invalide'); return s; };
  const ref = v => { known(v, ['kind', 'rid', 'projectId']); const o = { kind: (typeof v.kind === 'string' && /^[a-z][a-z0-9_]{1,30}$/.test(v.kind)) ? v.kind : fail('type de ressource invalide') }; const id = str(v.rid, 120, true); if (!/^[A-Za-z0-9_\-.:]{1,120}$/.test(id)) fail('identifiant invalide'); o.rid = id; if (v.projectId != null) { const p = str(v.projectId, 120); if (!/^[A-Za-z0-9_\-.:]{1,120}$/.test(p)) fail('identifiant invalide'); o.projectId = p; } return o; };
  function action(v, ctx) {
    known(v, ['id', 'args']); const id = str(v.id, 60, true);
    if (!ctx.actions || !ctx.actions.has(id)) fail('action non autorisée : ' + id);
    const args = {}; const a = v.args == null ? {} : obj(v.args);
    const ks = Object.keys(a); if (ks.length > 12) fail('trop de paramètres');
    for (const k of ks) { const x = a[k]; if (typeof x === 'string') args[k] = x.slice(0, 200); else if (typeof x === 'number' && isFinite(x)) args[k] = x; else if (typeof x === 'boolean') args[k] = x; else if (Array.isArray(x) || (x && typeof x === 'object')) args[k] = JSON.parse(JSON.stringify(x), (kk, vv) => { if (BAD_KEYS.has(kk)) fail('clé interdite'); return vv; }); else fail('paramètre invalide'); }
    return { id, args };
  }
  const cell = v => (v == null ? '' : (typeof v === 'number' && isFinite(v) ? v : String(v).slice(0, 300)));

  const SCHEMAS = {
    text: (b) => { known(b, ['type', 'id', 'text', 'tone']); return { type: 'text', text: str(b.text, 2000, true), tone: oneOf(b.tone, TONES, 'neutral') }; },
    alert: (b, c) => { known(b, ['type', 'id', 'level', 'title', 'text', 'actions']); return { type: 'alert', level: oneOf(b.level, TONES, 'info'), title: str(b.title, 120, true), text: str(b.text, 600), actions: b.actions ? arr(b.actions, 4, a => { known(a, ['label', 'action']); return { label: str(a.label, 40, true), action: action(a.action, c) }; }) : [] }; },
    cards: (b, c) => { known(b, ['type', 'id', 'title', 'items']); return { type: 'cards', title: str(b.title, 100), items: arr(b.items, 24, it => { known(it, ['title', 'kind', 'path', 'subtitle', 'badge', 'open', 'exact']); const o = { title: str(it.title, 100, true), kind: str(it.kind, 30), path: str(it.path, 160), subtitle: str(it.subtitle, 100), badge: str(it.badge, 30), exact: it.exact !== false }; if (it.open) o.open = ref(it.open); return o; }, 1) }; },
    kpis: (b, c) => { known(b, ['type', 'id', 'title', 'tiles']); return { type: 'kpis', title: str(b.title, 100), tiles: arr(b.tiles, 8, t => { known(t, ['label', 'value', 'tone', 'hint', 'action']); return { label: str(t.label, 40, true), value: cell(t.value), tone: oneOf(t.tone, TONES, 'neutral'), hint: str(t.hint, 60), action: t.action ? action(t.action, c) : undefined }; }, 1) }; },
    table: (b, c) => {
      known(b, ['type', 'id', 'title', 'columns', 'rows', 'filter', 'sort', 'select', 'rowActions', 'export']);
      const cols = arr(b.columns, 12, k => { known(k, ['key', 'label', 'type']); const key = str(k.key, 40, true); if (!/^[A-Za-z0-9_]+$/.test(key)) fail('clé de colonne invalide'); return { key, label: str(k.label, 40, true), type: oneOf(k.type, ['text', 'number', 'date', 'status'], 'text') }; }, 1);
      const keys = cols.map(x => x.key);
      const rows = arr(b.rows, MAX_ROWS, r => { obj(r); const o = {}; for (const k of Object.keys(r)) { if (k === '_open') o._open = ref(r._open); else if (keys.includes(k)) o[k] = cell(r[k]); else fail('cellule hors colonne'); } return o; });
      return { type: 'table', title: str(b.title, 100), columns: cols, rows, filter: b.filter !== false, sort: b.sort !== false, select: !!b.select, export: b.export !== false, rowActions: b.rowActions ? arr(b.rowActions, 3, a => { known(a, ['label', 'action', 'bind']); const o = { label: str(a.label, 30, true), action: action(a.action, c) }; if (a.bind) { obj(a.bind); o.bind = {}; for (const k of Object.keys(a.bind)) { if (!keys.includes(k)) fail('liaison inconnue'); o.bind[k] = str(a.bind[k], 40, true); } } return o; }) : [] };
    },
    chart: (b) => {
      known(b, ['type', 'id', 'title', 'kind', 'labels', 'series', 'unit', 'export']);
      const kind = oneOf(b.kind, ['bar', 'stacked', 'line', 'pie', 'donut']); const labels = arr(b.labels, 60, l => str(l, 30, true), 1);
      const series = arr(b.series, 6, s => { known(s, ['name', 'values']); const v = arr(s.values, 60, x => num(x, -1e12, 1e12)); if (v.length !== labels.length) fail('séries et libellés différents'); return { name: str(s.name, 40, true), values: v }; }, 1);
      if ((kind === 'pie' || kind === 'donut') && series.length !== 1) fail('un camembert exige une seule série');
      return { type: 'chart', title: str(b.title, 100), kind, labels, series, unit: str(b.unit, 12), export: b.export !== false };
    },
    tree: (b) => {
      known(b, ['type', 'id', 'title', 'nodes', 'export']);
      const nodes = arr(b.nodes, MAX_NODES, n => { known(n, ['id', 'parentId', 'label', 'sub', 'badge', 'open']); const id = str(n.id, 80, true); if (!/^[A-Za-z0-9_\-.:]{1,80}$/.test(id)) fail('identifiant de nœud invalide'); return { id, parentId: n.parentId == null ? null : str(n.parentId, 80), label: str(n.label, 80, true), sub: str(n.sub, 80), badge: str(n.badge, 20), open: n.open ? ref(n.open) : undefined }; }, 1);
      const ids = new Set(nodes.map(n => n.id)); if (ids.size !== nodes.length) fail('identifiants de nœuds dupliqués');
      for (const n of nodes) if (n.parentId != null && !ids.has(n.parentId)) fail('parent inconnu');
      return { type: 'tree', title: str(b.title, 100), nodes, export: b.export !== false };
    },
    form: (b, c) => {
      known(b, ['type', 'id', 'title', 'fields', 'submit', 'note']);
      const fields = arr(b.fields, 12, f => { known(f, ['key', 'label', 'type', 'value', 'options', 'required']); const key = str(f.key, 40, true); if (!/^[A-Za-z0-9_]+$/.test(key)) fail('clé de champ invalide'); const o = { key, label: str(f.label, 60, true), type: oneOf(f.type, ['text', 'number', 'date', 'select', 'textarea', 'readonly'], 'text'), required: !!f.required }; if (f.value != null) o.value = cell(f.value); if (f.options) o.options = arr(f.options, 30, x => str(x, 60, true)); if (o.type === 'select' && !o.options) fail('options requises'); return o; }, 1);
      known(b.submit, ['label', 'action', 'bind']); const keys = fields.map(f => f.key); const bind = {}; obj(b.submit.bind || {});
      for (const k of Object.keys(b.submit.bind || {})) { if (!keys.includes(k)) fail('liaison inconnue'); bind[k] = str(b.submit.bind[k], 40, true); }
      return { type: 'form', title: str(b.title, 100), fields, note: str(b.note, 200), submit: { label: str(b.submit.label, 40, true), action: action(b.submit.action, c), bind } };
    },
    fiche: (b, c) => { known(b, ['type', 'id', 'title', 'rows', 'actions', 'open']); return { type: 'fiche', title: str(b.title, 100, true), rows: arr(b.rows, 24, r => { known(r, ['label', 'value']); return { label: str(r.label, 40, true), value: cell(r.value) }; }, 1), actions: b.actions ? arr(b.actions, 4, a => { known(a, ['label', 'action']); return { label: str(a.label, 40, true), action: action(a.action, c) }; }) : [], open: b.open ? ref(b.open) : undefined }; },
    document: (b) => { known(b, ['type', 'id', 'title', 'resource', 'hint']); return { type: 'document', title: str(b.title, 100), resource: ref(b.resource), hint: str(b.hint, 120) }; },
    plan2d: (b) => { known(b, ['type', 'id', 'title', 'resource', 'hint']); return { type: 'plan2d', title: str(b.title, 100), resource: ref(b.resource), hint: str(b.hint, 120) }; },
    bim3d: (b) => { known(b, ['type', 'id', 'title', 'resource', 'hint']); return { type: 'bim3d', title: str(b.title, 100), resource: ref(b.resource), hint: str(b.hint, 120) }; },
    gantt: (b) => {
      known(b, ['type', 'id', 'title', 'items', 'today', 'export']);
      const items = arr(b.items, MAX_ITEMS, i => { known(i, ['id', 'label', 'start', 'end', 'progress', 'group', 'status', 'open']); const o = { id: str(i.id, 80, true), label: str(i.label, 80, true), start: date(i.start), end: date(i.end), group: str(i.group, 40), status: oneOf(i.status, ['todo', 'doing', 'done', 'late'], 'todo') }; if (o.end < o.start) fail('fin avant début'); if (i.progress != null) o.progress = num(i.progress, 0, 100); if (i.open) o.open = ref(i.open); return o; }, 1);
      return { type: 'gantt', title: str(b.title, 100), items, today: b.today ? date(b.today) : undefined, export: b.export !== false };
    },
    actions: (b, c) => { known(b, ['type', 'id', 'title', 'items']); return { type: 'actions', title: str(b.title, 100), items: arr(b.items, 8, i => { known(i, ['label', 'hint', 'action']); return { label: str(i.label, 40, true), hint: str(i.hint, 80), action: action(i.action, c) }; }, 1) }; },
    dashboard: (b, c) => { known(b, ['type', 'id', 'title', 'blocks']); return { type: 'dashboard', title: str(b.title, 100), blocks: arr(b.blocks, 8, x => { if (obj(x).type === 'dashboard') fail('dashboard imbriqué'); return validateBlock(x, c); }, 1) }; },
  };
  function validateBlock(b, ctx) { obj(b); const f = Object.prototype.hasOwnProperty.call(SCHEMAS, b.type) ? SCHEMAS[b.type] : null; if (!f) fail('composant inconnu : ' + String(b.type).slice(0, 24)); const out = f(b, ctx); if (b.id != null) out.id = str(b.id, 40); return out; }

  /** Valide une spécification complète. Retourne { spec, errors } : un bloc invalide est écarté et signalé, jamais rendu tel quel. */
  function validateSpec(raw, ctx = {}) {
    const errors = [];
    let s = raw; if (typeof s === 'string') { try { s = JSON.parse(s); } catch (e) { return { spec: null, errors: ['JSON invalide'] }; } }
    try { obj(s); known(s, ['v', 'title', 'blocks', 'exports']); } catch (e) { return { spec: null, errors: [e.message] }; }
    if (s.v !== 1) return { spec: null, errors: ['version de spécification non supportée'] };
    let blocks; try { blocks = arr(s.blocks, MAX_BLOCKS, x => x, 1); } catch (e) { return { spec: null, errors: ['blocs invalides'] }; }
    const ok = [];
    blocks.forEach((b, i) => { try { ok.push(validateBlock(b, ctx)); } catch (e) { errors.push(`bloc ${i + 1} : ${e.message}`); } });
    if (!ok.length) return { spec: null, errors };
    const exports = Array.isArray(s.exports) ? s.exports.filter(x => ['pdf', 'xlsx', 'csv'].includes(x)) : ['pdf', 'xlsx', 'csv'];
    return { spec: { v: 1, title: str(s.title, 120) || '', blocks: ok, exports }, errors };
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Export : lignes → CSV / XLSX (fflate) / PDF (jsPDF)
  // ---------------------------------------------------------------------------------------------------------------
  function sheetsOf(spec) {
    const out = [];
    const walk = (b) => {
      const name = (b.title || b.type).replace(/[\\/?*\[\]:]/g, ' ').slice(0, 28) || 'Feuille';
      if (b.type === 'table') out.push({ name, columns: b.columns.map(c => c.label), rows: b.rows.map(r => b.columns.map(c => (r[c.key] == null ? '' : r[c.key]))) });
      else if (b.type === 'chart') out.push({ name, columns: [''].concat(b.series.map(s => s.name)), rows: b.labels.map((l, i) => [l].concat(b.series.map(s => s.values[i]))) });
      else if (b.type === 'tree') out.push({ name, columns: ['Élément', 'Détail', 'Parent', 'Info'], rows: b.nodes.map(n => [n.label, n.sub || '', (b.nodes.find(p => p.id === n.parentId) || {}).label || '', n.badge || '']) });
      else if (b.type === 'gantt') out.push({ name, columns: ['Tâche', 'Groupe', 'Début', 'Fin', 'Avancement %', 'Statut'], rows: b.items.map(i => [i.label, i.group || '', i.start, i.end, i.progress == null ? '' : i.progress, i.status]) });
      else if (b.type === 'cards') out.push({ name, columns: ['Titre', 'Type', 'Chemin', 'Détail'], rows: b.items.map(i => [i.title, i.kind || '', i.path || '', i.subtitle || '']) });
      else if (b.type === 'kpis') out.push({ name, columns: ['Indicateur', 'Valeur'], rows: b.tiles.map(t => [t.label, t.value]) });
      else if (b.type === 'fiche') out.push({ name, columns: ['Champ', 'Valeur'], rows: b.rows.map(r => [r.label, r.value]) });
      else if (b.type === 'dashboard') b.blocks.forEach(walk);
    };
    spec.blocks.forEach(walk);
    // noms de feuilles uniques
    const seen = new Set(); out.forEach(s => { let n = s.name, i = 2; while (seen.has(n.toLowerCase())) n = s.name.slice(0, 25) + ' ' + (i++); s.name = n; seen.add(n.toLowerCase()); });
    return out;
  }
  const csvCell = v => { let s = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s)) s = "'" + s; return /[",;\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };   // neutralise les formules (=, +, -, @)
  function toCSV(sheet) { return '﻿' + [sheet.columns].concat(sheet.rows).map(r => r.map(csvCell).join(';')).join('\r\n'); }
  const xmlEsc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  const colName = i => { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; };
  function toXlsx(sheets, fflate) {
    const F = fflate || (root && root.fflate) || (() => { try { return require('../vendor/fflate.min.js'); } catch (e) { return null; } })();
    if (!F || !F.zipSync) throw new Error('fflate indisponible');
    const enc = s => F.strToU8(s);
    const files = {};
    files['[Content_Types].xml'] = enc('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') + '</Types>');
    files['_rels/.rels'] = enc('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
    files['xl/workbook.xml'] = enc('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + sheets.map((s, i) => `<sheet name="${xmlEsc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets></workbook>');
    files['xl/_rels/workbook.xml.rels'] = enc('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') + `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
    files['xl/styles.xml'] = enc('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><name val="Arial"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>');
    sheets.forEach((s, i) => {
      const rows = [s.columns].concat(s.rows);
      const xml = rows.map((r, ri) => `<row r="${ri + 1}">` + r.map((v, ci) => { const ref = colName(ci) + (ri + 1); return typeof v === 'number' && isFinite(v) ? `<c r="${ref}"><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"${ri === 0 ? ' s="1"' : ''}><is><t xml:space="preserve">${xmlEsc(v)}</t></is></c>`; }).join('') + '</row>').join('');
      files[`xl/worksheets/sheet${i + 1}.xml`] = enc(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${xml}</sheetData></worksheet>`);
    });
    return F.zipSync(files);
  }
  function toPdf(spec, jsPDFCtor, meta = {}) {
    if (!jsPDFCtor) throw new Error('jsPDF indisponible');
    const doc = new jsPDFCtor({ unit: 'mm', format: 'a4', orientation: 'portrait' });
    const W = 210, M = 12; let y = M;
    const newPage = () => { doc.addPage(); y = M; };
    const line = (txt, size = 9, bold = false, gap = 5) => { if (y > 285) newPage(); doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.text(String(txt).slice(0, 110), M, y); y += gap; };
    line(spec.title || 'SiteTeam', 15, true, 8); line([meta.project, meta.date].filter(Boolean).join(' · '), 9, false, 7);
    for (const s of sheetsOf(spec)) {
      line(s.name, 11, true, 6);
      const n = Math.min(s.columns.length, 8), w = (W - 2 * M) / n;
      const row = (r, bold) => { if (y > 285) newPage(); doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(8); r.slice(0, n).forEach((v, i) => { const t = String(v == null ? '' : v); doc.text(doc.splitTextToSize(t, w - 2)[0] || '', M + i * w, y); }); y += 4.6; };
      row(s.columns, true); s.rows.slice(0, 400).forEach(r => row(r, false)); y += 4;
    }
    return doc.output('arraybuffer');
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Sélection automatique du type de représentation
  // ---------------------------------------------------------------------------------------------------------------
  const VIEW_WORDS = {
    table: 'tableau table liste tableaux جدول لائحه lister',
    chart: 'graphique graphiques chart courbe camembert histogramme statistique statistiques stats رسم بياني منحنى احصائيات',
    tree: 'organigramme hierarchie hiérarchie arborescence arbre هيكل هيكلة organigram',
    gantt: 'gantt timeline chronologie echeancier échéancier planning جدولة',
    dashboard: 'dashboard synthese synthèse bilan overview لوحه ملخص',
    fiche: 'fiche detail détail details',
  };
  const VIEW_OF = new Map(); for (const [v, ws] of Object.entries(VIEW_WORDS)) for (const w of ws.split(/\s+/)) VIEW_OF.set(fold(w), v);
  const TOPIC_WORDS = {
    tasks: 'reserve reserves réserve réserves tache taches tâche tâches task tasks ملاحظات مهام', plans: 'plan plans niveau niveaux dossier dossiers بلان', receptions: 'reception receptions réception réceptions استلام استلامات ferraillage',
    team: 'equipe équipe equipes membres organisation organigramme team فريق', timeline: 'planning echeance echéance echeances échéances gantt timeline chronologie', overview: 'projet projets chantier synthese synthèse bilan dashboard',
  };
  function detectView(text) { const t = fold(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean); for (const w of t) { const v = VIEW_OF.get(w) || VIEW_OF.get(w.replace(/^(ال|و|ف|ب|ل)/, '')); if (v) return v; } return null; }
  function detectTopic(text) { const t = fold(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean); const hit = {}; for (const [k, ws] of Object.entries(TOPIC_WORDS)) { const set = new Set(ws.split(/\s+/).map(fold)); if (t.some(w => set.has(w) || set.has(w.replace(/^(ال|و|ف|ب|ل)/, '')) || set.has(w.replace(/s$/, '')))) hit[k] = 1; } return hit; }
  const DEFAULT_VIEW = { tasks: 'dashboard', plans: 'tree', receptions: 'dashboard', team: 'tree', timeline: 'gantt', overview: 'dashboard', document: 'document' };
  function chooseView(topic, requested) { if (requested && requested !== 'auto') return requested; return DEFAULT_VIEW[topic] || 'table'; }

  // ---------------------------------------------------------------------------------------------------------------
  // Composition : données RÉELLES (fournies par l'hôte, déjà filtrées par les droits) → spécification
  // ---------------------------------------------------------------------------------------------------------------
  const TX = {
    total: ['Total', 'المجموع'], open: ['Ouvertes', 'مفتوحة'], late: ['En retard', 'متأخرة'], done: ['Terminées', 'منتهية'], status: ['Statut', 'الحالة'], title: ['Titre', 'العنوان'], due: ['Échéance', 'الأجل'], who: ['Responsable', 'المسؤول'],
    tasks: ['Réserves / tâches', 'Réserves / tâches'], plans: ['Plans', 'Plans'], folders: ['Niveaux', 'Niveaux'], level: ['Niveau', 'Niveau'], element: ['Élément', 'العنصر'], zone: ['Zone', 'Zone'], date: ['Date', 'التاريخ'],
    pending: ['En attente', 'en attente'], ok: ['Réceptionné', 'مستلم'], reserve: ['Avec réserve', 'مع تحفظ'], progress: ['En cours', 'جاري'], rows: ['Lignes de réception', 'سطور الاستلام'], team: ['Équipe', 'الفريق'], role: ['Rôle', 'الدور'], none: ['Aucune donnée', 'ما كاين حتى معطيات'],
    reports: ['Rapports', 'Rapports'], forms: ['PV & contrôles', 'PV & contrôles'], receptions: ['Réceptions en attente', 'استلامات في الانتظار'], overview: ['Synthèse du projet', 'ملخص المشروع'],
    deadlines: ['Échéances des réserves', 'آجال الـ reserves'], open_orig: ['Ouvrir', 'فتح'], plansIn: ['plan(s)', 'plan'],
  };
  const t = (k, lang) => (TX[k] || [k, k])[lang === 'ar' ? 1 : 0];
  const STATUS_TONE = { late: 'danger', open: 'warn', progress: 'info', done: 'ok', pending: 'warn', ok: 'ok', reserve: 'danger' };
  const statusOfTask = (x) => x.late ? 'late' : (x.status === 'done' ? 'done' : (x.status === 'progress' ? 'progress' : 'open'));

  const COMPOSERS = {
    tasks(d, view, lang, o) {
      const tasks = d.tasks || []; if (!tasks.length) return emptySpec(t('tasks', lang), lang);
      const c = { open: 0, progress: 0, late: 0, done: 0 }; tasks.forEach(x => { c[statusOfTask(x)]++; });
      const kp = { type: 'kpis', title: t('tasks', lang), tiles: [{ label: t('total', lang), value: tasks.length }, { label: t('open', lang), value: c.open + c.progress, tone: 'warn', ...(o.act('nav.section', { target: 'tasks', status: 'open' })) }, { label: t('late', lang), value: c.late, tone: c.late ? 'danger' : 'ok', ...(o.act('nav.section', { target: 'tasks', status: 'late' })) }, { label: t('done', lang), value: c.done, tone: 'ok' }] };
      const ch = { type: 'chart', title: t('status', lang), kind: 'donut', labels: [t('open', lang), t('late', lang), t('done', lang)], series: [{ name: t('tasks', lang), values: [c.open + c.progress, c.late, c.done] }] };
      const tb = { type: 'table', title: t('tasks', lang), columns: [{ key: 'title', label: t('title', lang) }, { key: 'status', label: t('status', lang), type: 'status' }, { key: 'due', label: t('due', lang), type: 'date' }, { key: 'who', label: t('who', lang) }], rows: tasks.slice(0, MAX_ROWS).map(x => ({ title: x.title, status: statusOfTask(x), due: x.due || '', who: x.assignee || '', _open: { kind: 'task', rid: String(x.id), projectId: d.projectId } })), select: true };
      return { v: 1, title: t('tasks', lang), blocks: view === 'table' ? [tb] : view === 'chart' ? [ch] : [{ type: 'dashboard', title: t('tasks', lang), blocks: [kp, ch, tb] }] };
    },
    plans(d, view, lang) {
      const f = d.folders || []; if (!f.length) return emptySpec(t('plans', lang), lang);
      const nodes = f.map(x => ({ id: String(x.id), parentId: x.parentId && f.some(y => String(y.id) === String(x.parentId)) ? String(x.parentId) : null, label: x.name, badge: x.plans != null ? `${x.plans} ${t('plansIn', lang)}` : undefined, open: { kind: 'folder', rid: String(x.id), projectId: d.projectId } }));
      const tree = { type: 'tree', title: t('folders', lang), nodes };
      const tb = { type: 'table', title: t('plans', lang), columns: [{ key: 'name', label: t('title', lang) }, { key: 'folder', label: t('level', lang) }], rows: (d.plans || []).slice(0, MAX_ROWS).map(p => ({ name: p.name, folder: p.folder || '', _open: { kind: 'plan', rid: String(p.id), projectId: d.projectId } })), select: true };
      return { v: 1, title: t('plans', lang), blocks: view === 'table' ? [tb] : view === 'tree' ? [tree] : [{ type: 'dashboard', title: t('plans', lang), blocks: [tree, tb] }] };
    },
    receptions(d, view, lang) {
      const rows = d.rows || []; if (!rows.length) return emptySpec(t('rows', lang), lang);
      const levels = [...new Set(rows.map(r => r.niv || '—'))]; const st = ['pending', 'ok', 'reserve'];
      const series = st.map(s => ({ name: t(s, lang), values: levels.map(l => rows.filter(r => (r.niv || '—') === l && (r.status === 'ok' ? 'ok' : r.status === 'reserve' ? 'reserve' : 'pending') === s).length) }));
      const ch = { type: 'chart', title: t('rows', lang), kind: 'stacked', labels: levels.slice(0, 40), series: series.map(s => ({ name: s.name, values: s.values.slice(0, 40) })) };
      const tb = { type: 'table', title: t('rows', lang), columns: [{ key: 'date', label: t('date', lang), type: 'date' }, { key: 'niv', label: t('level', lang) }, { key: 'element', label: t('element', lang) }, { key: 'zone', label: t('zone', lang) }, { key: 'status', label: t('status', lang), type: 'status' }], rows: rows.slice(0, MAX_ROWS).map(r => ({ date: r.date, niv: r.niv || '', element: r.element || '', zone: r.zone || '', status: r.status === 'ok' ? 'ok' : r.status === 'reserve' ? 'reserve' : 'pending', _open: { kind: 'reception', rid: String(r.dayId), projectId: d.projectId } })), select: true };
      const pend = rows.filter(r => r.status !== 'ok' && r.status !== 'reserve').length;
      const kp = { type: 'kpis', tiles: [{ label: t('rows', lang), value: rows.length }, { label: t('pending', lang), value: pend, tone: pend ? 'warn' : 'ok' }, { label: t('reserve', lang), value: rows.filter(r => r.status === 'reserve').length, tone: 'danger' }, { label: t('ok', lang), value: rows.filter(r => r.status === 'ok').length, tone: 'ok' }] };
      return { v: 1, title: t('rows', lang), blocks: view === 'table' ? [tb] : view === 'chart' ? [ch] : [{ type: 'dashboard', title: t('rows', lang), blocks: [kp, ch, tb] }] };
    },
    team(d, view, lang) {
      if (Array.isArray(d.nodes) && d.nodes.length) return { v: 1, title: d.title || t('team', lang), blocks: [{ type: 'tree', title: d.title || t('team', lang), nodes: d.nodes.slice(0, MAX_NODES) }] };   // organigramme réel du projet (hiérarchie N+1)
      const m = d.members || []; if (!m.length) return emptySpec(t('team', lang), lang);
      const nodes = [{ id: 'root', parentId: null, label: d.company || t('team', lang), badge: String(m.length) }];
      const roles = [...new Set(m.map(x => x.role || '—'))];
      roles.forEach((r, i) => nodes.push({ id: 'role' + i, parentId: 'root', label: r, badge: String(m.filter(x => (x.role || '—') === r).length) }));
      m.forEach((x, i) => nodes.push({ id: 'm' + i, parentId: 'role' + roles.indexOf(x.role || '—'), label: x.name || '—', sub: x.email ? undefined : undefined }));
      return { v: 1, title: t('team', lang), blocks: [{ type: 'tree', title: t('team', lang), nodes }] };
    },
    timeline(d, view, lang) {
      const items = d.items || []; if (!items.length) return emptySpec(t('deadlines', lang), lang);
      return { v: 1, title: t('deadlines', lang), blocks: [{ type: 'gantt', title: t('deadlines', lang), today: d.today, items: items.slice(0, MAX_ITEMS).map(i => ({ id: String(i.id), label: i.label, start: i.start, end: i.end, status: i.status, group: i.group, open: i.open })) }] };
    },
    overview(d, view, lang, o) {
      const k = d.counts || {}; const tiles = [];
      const add = (label, v, tone, a) => { if (v != null) tiles.push({ label, value: v, tone: tone || 'neutral', ...(a || {}) }); };
      add(t('open', lang), k.tasksOpen, 'warn', o.act('nav.section', { target: 'tasks', status: 'open' })); add(t('late', lang), k.tasksLate, k.tasksLate ? 'danger' : 'ok', o.act('nav.section', { target: 'tasks', status: 'late' }));
      add(t('plans', lang), k.plans, 'info', o.act('nav.section', { target: 'plans' })); add(t('reports', lang), k.reports, 'neutral', o.act('nav.section', { target: 'reports' })); add(t('forms', lang), k.forms, 'neutral', o.act('nav.section', { target: 'forms' })); add(t('receptions', lang), k.receptionsPending, k.receptionsPending ? 'warn' : 'ok', o.act('nav.section', { target: 'reception' }));
      if (!tiles.length) return emptySpec(t('overview', lang), lang);
      const blocks = [{ type: 'kpis', title: d.projectName || t('overview', lang), tiles: tiles.slice(0, 8) }];
      const labels = [], values = []; [['tasksOpen', 'open'], ['tasksLate', 'late'], ['plans', 'plans'], ['reports', 'reports'], ['forms', 'forms'], ['receptionsPending', 'receptions']].forEach(([key, tk]) => { if (k[key] != null) { labels.push(t(tk, lang)); values.push(k[key]); } });
      if (labels.length > 1) blocks.push({ type: 'chart', title: t('overview', lang), kind: 'bar', labels, series: [{ name: d.projectName || t('overview', lang), values }] });
      return { v: 1, title: d.projectName || t('overview', lang), blocks: [{ type: 'dashboard', title: d.projectName || t('overview', lang), blocks }] };
    },
    document(d, view, lang) { return { v: 1, title: d.title || '', blocks: [{ type: d.mime && /dxf|dwg/.test(d.mime) ? 'plan2d' : 'document', title: d.title, resource: d.resource }] }; },
  };
  function emptySpec(title, lang) { return { v: 1, title, blocks: [{ type: 'alert', level: 'info', title, text: t('none', lang) }] }; }
  /** compose(topic, view, data, lang) → spec VALIDÉE (jamais une spec brute) */
  function compose(topic, requestedView, data, lang, ctx) {
    const f = COMPOSERS[topic]; if (!f) return { spec: null, errors: ['sujet inconnu'] };
    const view = chooseView(topic, requestedView);
    const o = { act: (id, args) => ((ctx && ctx.actions && ctx.actions.has(id)) ? { action: { id, args } } : {}) };
    const spec = f(data || {}, view, lang || 'fr', o);
    return validateSpec(spec, ctx || { actions: new Set() });
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Rendu DOM sûr
  // ---------------------------------------------------------------------------------------------------------------
  const SVGNS = 'http://www.w3.org/2000/svg';
  function createRenderer(env) {
    const doc = env.doc || root.document; const lang = env.lang || 'fr';
    const cleanup = [];
    const h = (tag, cls, txt) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = String(txt); return e; };
    const sv = (tag, attrs, txt) => { const e = doc.createElementNS(SVGNS, tag); for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, String(v)); if (txt != null) e.textContent = String(txt); return e; };
    const btn = (label, cls, fn, aria) => { const b = h('button', 'gu-btn' + (cls ? ' ' + cls : ''), label); b.type = 'button'; if (aria) b.setAttribute('aria-label', aria); if (fn) b.addEventListener('click', fn); return b; };
    const I = { reset: lang === 'ar' ? 'إعادة' : 'Réinit.', filter: lang === 'ar' ? 'بحث…' : 'Filtrer…', open: lang === 'ar' ? 'فتح' : 'Ouvrir', more: lang === 'ar' ? 'زيد' : 'Voir plus', sel: lang === 'ar' ? 'محدد' : 'sélectionné(s)', exp: lang === 'ar' ? 'تصدير' : 'Exporter', fail: lang === 'ar' ? 'ما قدرتش نعرض هاد العنصر' : 'Composant non affiché', cancel: lang === 'ar' ? 'إلغاء' : 'Annuler' };
    const act = (a, extra) => { if (env.onAction) env.onAction(Object.assign({ id: a.id, args: Object.assign({}, a.args) }, extra || {})); };
    const openRes = r => { if (env.onOpen) env.onOpen(r); };
    const wrap = (b, cls, bodyFn) => { const s = h('section', 'gu-block gu-' + b.type + (cls ? ' ' + cls : '')); if (b.title) { const hd = h('div', 'gu-head'); hd.append(h('h4', 'gu-title', b.title)); s.append(hd); s._head = hd; } bodyFn(s); return s; };

    const R = {
      text: b => h('p', 'gu-text tone-' + b.tone, b.text),
      alert: b => { const s = h('div', 'gu-alert lv-' + b.level); s.setAttribute('role', b.level === 'danger' ? 'alert' : 'status'); s.append(h('span', 'gu-ico', { info: 'ℹ', ok: '✓', warn: '!', danger: '⚠', neutral: '•' }[b.level])); const bd = h('div', 'gu-abody'); bd.append(h('strong', null, b.title)); if (b.text) bd.append(h('div', 'gu-sub', b.text)); if (b.actions.length) { const r = h('div', 'gu-row'); b.actions.forEach(a => r.append(btn(a.label, 'gu-sm', () => act(a.action)))); bd.append(r); } s.append(bd); return s; },
      cards: b => wrap(b, '', s => { const g = h('div', 'gu-cards'); b.items.forEach(it => { const c = h(it.open ? 'button' : 'div', 'gu-card'); if (it.open) { c.type = 'button'; c.addEventListener('click', () => openRes(it.open)); } const top = h('span', 'gu-ctop'); if (it.badge || it.kind) top.append(h('span', 'gu-cbadge', it.badge || it.kind)); c.append(top, h('strong', 'gu-ctitle', it.title)); if (it.path) c.append(h('span', 'gu-cpath', it.path)); if (it.subtitle) c.append(h('span', 'gu-csub', it.subtitle)); if (it.open) c.append(h('span', 'gu-copen', it.exact === false ? '↗ Ouvrir la page' : '↗ Ouvrir')); g.append(c); }); s.append(g); }),
      kpis: b => wrap(b, '', s => { const g = h('div', 'gu-kgrid'); b.tiles.forEach(k => { const t = h(k.action ? 'button' : 'div', 'gu-kpi tone-' + k.tone); if (k.action) { t.type = 'button'; t.addEventListener('click', () => act(k.action)); } t.append(h('span', 'gu-kv', k.value), h('span', 'gu-kl', k.label)); if (k.hint) t.append(h('span', 'gu-kh', k.hint)); g.append(t); }); s.append(g); }),
      actions: b => wrap(b, '', s => { const g = h('div', 'gu-cards'); b.items.forEach(i => { const c = h('button', 'gu-card'); c.type = 'button'; c.append(h('strong', null, i.label)); if (i.hint) c.append(h('span', 'gu-sub', i.hint)); c.addEventListener('click', () => act(i.action)); g.append(c); }); s.append(g); }),
      dashboard: b => wrap(b, '', s => { const g = h('div', 'gu-dash'); b.blocks.forEach(x => g.append(renderBlock(x))); s.append(g); }),
      fiche: b => wrap(b, '', s => { const dl = h('dl', 'gu-dl'); b.rows.forEach(r => { dl.append(h('dt', null, r.label), h('dd', null, r.value)); }); s.append(dl); if (b.actions.length || b.open) { const r = h('div', 'gu-row'); if (b.open) r.append(btn(I.open, 'gu-sm', () => openRes(b.open))); b.actions.forEach(a => r.append(btn(a.label, 'gu-sm', () => act(a.action)))); s.append(r); } }),
      table: b => wrap(b, '', s => renderTable(b, s)),
      chart: b => wrap(b, '', s => renderChart(b, s)),
      tree: b => wrap(b, '', s => renderTree(b, s)),
      gantt: b => wrap(b, '', s => renderGantt(b, s)),
      form: b => wrap(b, '', s => renderForm(b, s)),
      document: b => wrap(b, '', s => renderDocument(b, s)),
      plan2d: b => wrap(b, '', s => renderDocument(b, s, true)),
      bim3d: b => wrap(b, '', s => { const c = h('div', 'gu-launch'); c.append(h('div', 'gu-ico3d', '⬡'), h('div', 'gu-sub', b.hint || (lang === 'ar' ? 'المجسم 3D كيتحل فـ viewer ديال SiteTeam' : 'La maquette 3D s’ouvre dans le viewer SiteTeam')), btn(I.open + ' 3D', 'gu-primary', () => openRes(b.resource))); s.append(c); }),
    };

    function renderBlock(b) { try { return R[b.type](b); } catch (e) { return h('div', 'gu-alert lv-warn', I.fail); } }

    // ---- tableau : filtre, tri, sélection, pagination, ouverture de l'original
    function renderTable(b, s) {
      const st = { q: '', sort: null, dir: 1, page: 25, sel: new Set() };
      const bar = h('div', 'gu-bar'); let inp = null;
      if (b.filter) { inp = h('input', 'gu-input'); inp.type = 'search'; inp.placeholder = I.filter; inp.setAttribute('aria-label', I.filter); inp.addEventListener('input', () => { st.q = fold(inp.value); st.page = 25; draw(); }); bar.append(inp); }
      const info = h('span', 'gu-info'); bar.append(info); s.append(bar);
      const sc = h('div', 'gu-scroll'); const tbl = h('table', 'gu-tbl'); sc.append(tbl); s.append(sc);
      const more = btn(I.more, 'gu-sm'); s.append(more);
      const exp = h('div', 'gu-row'); s.append(exp);
      const visible = () => { let r = b.rows.map((x, i) => ({ x, i })); if (st.q) r = r.filter(o => b.columns.some(c => fold(o.x[c.key]).includes(st.q))); if (st.sort) { const c = b.columns.find(k => k.key === st.sort); r.sort((p, q) => { const a = p.x[st.sort], z = q.x[st.sort]; return (c.type === 'number' || (typeof a === 'number' && typeof z === 'number') ? (+a - +z) : String(a == null ? '' : a).localeCompare(String(z == null ? '' : z), 'fr', { numeric: true })) * st.dir; }); } return r; };
      function draw() {
        const rows = visible(); tbl.textContent = '';
        const thead = h('thead'), trh = h('tr'); if (b.select) trh.append(h('th', 'gu-selc'));
        b.columns.forEach(c => { const th = h('th', st.sort === c.key ? 'sorted' : ''); th.setAttribute('scope', 'col'); if (b.sort) { const bt = h('button', 'gu-th', c.label + (st.sort === c.key ? (st.dir > 0 ? ' ▲' : ' ▼') : '')); bt.type = 'button'; bt.addEventListener('click', () => { if (st.sort === c.key) st.dir = -st.dir; else { st.sort = c.key; st.dir = 1; } draw(); }); th.append(bt); } else th.textContent = c.label; trh.append(th); });
        if (b.rowActions.length) trh.append(h('th', 'gu-actc'));
        thead.append(trh); tbl.append(thead);
        const tb = h('tbody');
        rows.slice(0, st.page).forEach(o => {
          const tr = h('tr', o.x._open ? 'gu-clickable' : ''); if (b.select) { const td = h('td', 'gu-selc'); const cb = h('input'); cb.type = 'checkbox'; cb.checked = st.sel.has(o.i); cb.setAttribute('aria-label', 'sel'); cb.addEventListener('click', e => e.stopPropagation()); cb.addEventListener('change', () => { cb.checked ? st.sel.add(o.i) : st.sel.delete(o.i); info.textContent = infoTxt(rows.length); }); td.append(cb); tr.append(td); }
          b.columns.forEach(c => { const td = h('td', c.type === 'number' ? 'num' : ''); const v = o.x[c.key]; if (c.type === 'status') td.append(h('span', 'gu-pill st-' + String(v).replace(/[^a-z]/gi, ''), statusLabel(v))); else td.textContent = v == null ? '' : String(v); tr.append(td); });
          if (b.rowActions.length) { const td = h('td', 'gu-actc'); b.rowActions.forEach(a => td.append(btn(a.label, 'gu-sm', e => { e.stopPropagation(); const args = Object.assign({}, a.action.args); for (const [k, an] of Object.entries(a.bind || {})) args[an] = o.x[k]; act({ id: a.action.id, args }); }))); tr.append(td); }
          if (o.x._open) { tr.tabIndex = 0; tr.addEventListener('click', () => openRes(o.x._open)); tr.addEventListener('keydown', e => { if (e.key === 'Enter') openRes(o.x._open); }); }
          tb.append(tr);
        });
        tbl.append(tb); info.textContent = infoTxt(rows.length); more.hidden = rows.length <= st.page; more.onclick = () => { st.page += 25; draw(); };
      }
      const infoTxt = n => `${n}/${b.rows.length}` + (st.sel.size ? ` · ${st.sel.size} ${I.sel}` : '');
      draw();
      if (b.export) exportBar(exp, () => { const rows = st.sel.size ? b.rows.filter((_, i) => st.sel.has(i)) : visible().map(o => o.x); return { v: 1, title: b.title || '', blocks: [Object.assign({}, b, { rows })], exports: ['pdf', 'xlsx', 'csv'] }; });
    }
    const STATUS_FR = { late: ['En retard', 'متأخر'], open: ['Ouvert', 'مفتوح'], progress: ['En cours', 'جاري'], done: ['Terminé', 'منتهي'], pending: ['En attente', 'en attente'], ok: ['Réceptionné', 'مستلم'], reserve: ['Réserve', 'تحفظ'], todo: ['À faire', 'للدير'], doing: ['En cours', 'جاري'] };
    const statusLabel = v => (STATUS_FR[v] ? STATUS_FR[v][lang === 'ar' ? 1 : 0] : String(v));

    function exportBar(parent, getSpec) {
      const sp = env.exports || ['pdf', 'xlsx', 'csv']; if (!env.onExport) return;
      sp.forEach(fmt => parent.append(btn(`${I.exp} ${fmt.toUpperCase()}`, 'gu-sm gu-ghost', () => env.onExport(fmt, getSpec()))));
    }

    // ---- graphique SVG : barres / empilé / courbe / camembert, légende interactive, zoom, lecture par tap
    function renderChart(b, s) {
      const st = { off: new Set(), zoom: 1, start: 0 };
      const legend = h('div', 'gu-legend'); const read = h('div', 'gu-read', ''); read.setAttribute('aria-live', 'polite');
      const box = h('div', 'gu-plot'); const ctl = h('div', 'gu-row');
      s.append(legend, box, read, ctl);
      const pie = b.kind === 'pie' || b.kind === 'donut';
      const colorOf = i => PALETTE[i % PALETTE.length];
      const fmt = v => (Math.round(v * 100) / 100).toLocaleString(lang === 'ar' ? 'fr-FR' : 'fr-FR') + (b.unit ? ' ' + b.unit : '');
      (pie ? b.labels : b.series.map(x => x.name)).forEach((nm, i) => { const l = h('button', 'gu-leg'); l.type = 'button'; l.setAttribute('aria-pressed', 'true'); l.append(h('i', 'gu-sw'), h('span', null, nm)); l.firstChild.style.background = colorOf(i); l.addEventListener('click', () => { st.off.has(i) ? st.off.delete(i) : st.off.add(i); l.setAttribute('aria-pressed', String(!st.off.has(i))); draw(); }); legend.append(l); });
      function draw() {
        box.textContent = '';
        const W = 360, H = 220, P = { l: 34, r: 8, t: 10, b: 34 };
        const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'gu-svg', role: 'img', 'aria-label': b.title || 'graphique', preserveAspectRatio: 'xMidYMid meet' }); box.append(svg);
        if (pie) {
          const vals = b.series[0].values.map((v, i) => (st.off.has(i) ? 0 : Math.max(0, v))), tot = vals.reduce((a, c) => a + c, 0) || 1; let a0 = -Math.PI / 2; const cx = 110, cy = 110, r = 90, r0 = b.kind === 'donut' ? 52 : 0;
          vals.forEach((v, i) => { if (!v) return; const a1 = a0 + (v / tot) * Math.PI * 2, big = a1 - a0 > Math.PI ? 1 : 0; const p = (R_, a) => [cx + R_ * Math.cos(a), cy + R_ * Math.sin(a)]; const [x0, y0] = p(r, a0), [x1, y1] = p(r, a1), [x2, y2] = p(r0, a1), [x3, y3] = p(r0, a0);
            const full = v / tot > 0.9999; const d = full ? `M ${cx - r} ${cy} A ${r} ${r} 0 1 1 ${cx + r} ${cy} A ${r} ${r} 0 1 1 ${cx - r} ${cy} Z` : (r0 ? `M ${x0} ${y0} A ${r} ${r} 0 ${big} 1 ${x1} ${y1} L ${x2} ${y2} A ${r0} ${r0} 0 ${big} 0 ${x3} ${y3} Z` : `M ${cx} ${cy} L ${x0} ${y0} A ${r} ${r} 0 ${big} 1 ${x1} ${y1} Z`);
            const path = sv('path', { d, fill: colorOf(i), stroke: '#06202c', 'stroke-width': 1.5, tabindex: 0, class: 'gu-seg' }); path.append(sv('title', {}, `${b.labels[i]} : ${fmt(v)} (${Math.round(v / tot * 100)} %)`));
            const show = () => { read.textContent = `${b.labels[i]} : ${fmt(v)} (${Math.round(v / tot * 100)} %)`; }; path.addEventListener('click', show); path.addEventListener('focus', show); svg.append(path); a0 = a1; });
          svg.append(sv('text', { x: cx, y: cy + 5, 'text-anchor': 'middle', class: 'gu-ctr' }, b.kind === 'donut' ? fmt(tot) : ''));
          b.labels.forEach((l, i) => { if (i > 8) return; svg.append(sv('rect', { x: 226, y: 20 + i * 20, width: 10, height: 10, rx: 2, fill: colorOf(i), opacity: st.off.has(i) ? 0.25 : 1 }), sv('text', { x: 242, y: 29 + i * 20, class: 'gu-lbl' }, `${l} · ${fmt(b.series[0].values[i])}`.slice(0, 22))); });
          return;
        }
        const n = b.labels.length, vis = Math.max(4, Math.min(n, Math.ceil(n / st.zoom))), from = Math.min(st.start, Math.max(0, n - vis)), idx = Array.from({ length: vis }, (_, k) => from + k).filter(k => k < n);
        const active = b.series.map((s_, i) => i).filter(i => !st.off.has(i));
        const stacked = b.kind === 'stacked';
        let max = 0, min = 0; idx.forEach(k => { if (stacked) { let pos = 0, neg = 0; active.forEach(i => { const v = b.series[i].values[k]; v >= 0 ? pos += v : neg += v; }); max = Math.max(max, pos); min = Math.min(min, neg); } else active.forEach(i => { max = Math.max(max, b.series[i].values[k]); min = Math.min(min, b.series[i].values[k]); }); });
        if (max === min) max = min + 1; const span = max - min; const iw = W - P.l - P.r, ih = H - P.t - P.b; const y = v => P.t + ih - ((v - min) / span) * ih; const bw = iw / idx.length;
        for (let g = 0; g <= 4; g++) { const v = min + span * g / 4, yy = y(v); svg.append(sv('line', { x1: P.l, x2: W - P.r, y1: yy, y2: yy, class: 'gu-grid' }), sv('text', { x: P.l - 4, y: yy + 3, 'text-anchor': 'end', class: 'gu-ax' }, Math.abs(v) >= 1000 ? Math.round(v / 100) / 10 + 'k' : Math.round(v * 10) / 10)); }
        idx.forEach((k, pos) => { const x0 = P.l + pos * bw; if (idx.length <= 14 || pos % Math.ceil(idx.length / 12) === 0) { const lab = sv('text', { x: x0 + bw / 2, y: H - P.b + 12, 'text-anchor': 'middle', class: 'gu-ax' }, b.labels[k].slice(0, 9)); svg.append(lab); } });
        if (b.kind === 'line') {
          active.forEach(i => { const pts = idx.map((k, pos) => [P.l + pos * bw + bw / 2, y(b.series[i].values[k]), k]); svg.append(sv('polyline', { points: pts.map(p => p[0] + ',' + p[1]).join(' '), fill: 'none', stroke: colorOf(i), 'stroke-width': 2.5, 'stroke-linejoin': 'round' })); pts.forEach(p => { const c = sv('circle', { cx: p[0], cy: p[1], r: 5, fill: colorOf(i), stroke: '#06202c', 'stroke-width': 1.5, tabindex: 0, class: 'gu-pt' }); c.append(sv('title', {}, `${b.series[i].name} · ${b.labels[p[2]]} : ${fmt(b.series[i].values[p[2]])}`)); const show = () => { read.textContent = `${b.series[i].name} · ${b.labels[p[2]]} : ${fmt(b.series[i].values[p[2]])}`; }; c.addEventListener('click', show); c.addEventListener('focus', show); svg.append(c); }); });
        } else idx.forEach((k, pos) => {
          const x0 = P.l + pos * bw; let acc = 0; const gw = stacked ? bw * 0.7 : (bw * 0.8) / Math.max(1, active.length);
          active.forEach((i, ai) => { const v = b.series[i].values[k]; let ytop, hh, xx;
            if (stacked) { const base = acc; acc += v; ytop = y(Math.max(base, acc)); hh = Math.abs(y(base) - y(acc)); xx = x0 + bw * 0.15; } else { ytop = y(Math.max(v, 0)); hh = Math.abs(y(v) - y(0)); xx = x0 + bw * 0.1 + ai * gw; }
            const rect = sv('rect', { x: xx, y: ytop, width: Math.max(2, stacked ? gw : gw - 1), height: Math.max(1, hh), rx: 2, fill: colorOf(i), tabindex: 0, class: 'gu-bar-r' }); rect.append(sv('title', {}, `${b.series[i].name} · ${b.labels[k]} : ${fmt(v)}`)); const show = () => { read.textContent = `${b.series[i].name} · ${b.labels[k]} : ${fmt(v)}`; }; rect.addEventListener('click', show); rect.addEventListener('focus', show); svg.append(rect); });
        });
      }
      draw();
      if (b.labels.length > 8 && !pie) { ctl.append(btn('−', 'gu-sm', () => { st.zoom = Math.max(1, st.zoom / 1.5); draw(); }, 'zoom -'), btn('+', 'gu-sm', () => { st.zoom = Math.min(8, st.zoom * 1.5); draw(); }, 'zoom +'), btn('◀', 'gu-sm', () => { st.start = Math.max(0, st.start - 3); draw(); }), btn('▶', 'gu-sm', () => { st.start = Math.min(b.labels.length - 1, st.start + 3); draw(); })); }
      if (b.export) exportBar(ctl, () => ({ v: 1, title: b.title || '', blocks: [b], exports: ['pdf', 'xlsx', 'csv'] }));
    }

    // ---- hiérarchie / organigramme : repli, recherche, zoom
    function renderTree(b, s) {
      const kids = new Map(); b.nodes.forEach(n => { const k = n.parentId == null ? '' : n.parentId; if (!kids.has(k)) kids.set(k, []); kids.get(k).push(n); });
      const st = { z: 1, q: '', open: new Set(b.nodes.filter(n => n.parentId == null).map(n => n.id)) };
      const bar = h('div', 'gu-bar'); const inp = h('input', 'gu-input'); inp.type = 'search'; inp.placeholder = I.filter; inp.addEventListener('input', () => { st.q = fold(inp.value); draw(); });
      bar.append(inp, btn('−', 'gu-sm', () => { st.z = Math.max(0.8, st.z - 0.15); draw(); }, 'zoom -'), btn('+', 'gu-sm', () => { st.z = Math.min(1.8, st.z + 0.15); draw(); }, 'zoom +'), btn('⊞', 'gu-sm', () => { b.nodes.forEach(n => st.open.add(n.id)); draw(); }, 'expand'), btn('⊟', 'gu-sm', () => { st.open = new Set(b.nodes.filter(n => n.parentId == null).map(n => n.id)); draw(); }, 'collapse'));
      const sc = h('div', 'gu-scroll gu-treewrap'); const exp = h('div', 'gu-row'); s.append(bar, sc, exp);
      const match = n => !st.q || fold(n.label + ' ' + (n.sub || '')).includes(st.q);
      const hasMatch = n => match(n) || (kids.get(n.id) || []).some(hasMatch);
      function node(n, depth) {
        const ch = (kids.get(n.id) || []).filter(hasMatch); const li = h('li', 'gu-node'); const row = h('div', 'gu-nrow' + (st.q && match(n) ? ' hit' : ''));
        const isOpen = st.q ? true : st.open.has(n.id);
        if (ch.length) { const t = h('button', 'gu-tog', isOpen ? '▾' : '▸'); t.type = 'button'; t.setAttribute('aria-expanded', String(isOpen)); t.setAttribute('aria-label', n.label); t.addEventListener('click', () => { st.open.has(n.id) ? st.open.delete(n.id) : st.open.add(n.id); draw(); }); row.append(t); } else row.append(h('span', 'gu-leaf', '•'));
        const lab = h('span', 'gu-nlab', n.label); row.append(lab); if (n.badge) row.append(h('span', 'gu-badge', n.badge)); if (n.sub) row.append(h('span', 'gu-nsub', n.sub));
        if (n.open) row.append(btn(I.open, 'gu-sm gu-ghost', () => openRes(n.open)));
        li.append(row); if (ch.length && isOpen) { const ul = h('ul', 'gu-ul'); ch.forEach(c => ul.append(node(c, depth + 1))); li.append(ul); } return li;
      }
      function draw() { sc.textContent = ''; const ul = h('ul', 'gu-ul gu-root'); ul.style.setProperty('--gz', String(st.z)); (kids.get('') || []).filter(hasMatch).forEach(n => ul.append(node(n, 0))); sc.append(ul); }
      draw(); if (b.export) exportBar(exp, () => ({ v: 1, title: b.title || '', blocks: [b], exports: ['pdf', 'xlsx', 'csv'] }));
    }

    // ---- Gantt / timeline SVG : zoom horizontal, ligne « aujourd'hui », lecture par tap, ouverture de l'élément
    function renderGantt(b, s) {
      const DAY = 864e5, toT = d => Date.parse(d + 'T00:00:00Z');
      const min = Math.min(...b.items.map(i => toT(i.start))) - 3 * DAY, max = Math.max(...b.items.map(i => toT(i.end)), b.today ? toT(b.today) : 0) + 4 * DAY;
      const days = Math.max(7, Math.round((max - min) / DAY)); const st = { w: days > 120 ? 6 : days > 60 ? 10 : 16 };
      const ctl = h('div', 'gu-row'); const read = h('div', 'gu-read', ''); read.setAttribute('aria-live', 'polite'); const sc = h('div', 'gu-scroll gu-gscroll'); s.append(ctl, sc, read);
      const groups = [...new Set(b.items.map(i => i.group || ''))]; const items = []; groups.forEach(g => b.items.filter(i => (i.group || '') === g).sort((a, c) => a.start.localeCompare(c.start)).forEach(i => items.push(i)));
      const COL = { todo: '#5fa8ff', doing: '#35d3f0', done: '#6ee7a8', late: '#ff7a8a' };
      function draw() {
        sc.textContent = ''; const L = 110, RH = 26, TH = 24, W = L + days * st.w, H = TH + items.length * RH + 6;
        const svg = sv('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, class: 'gu-svg gu-gsvg', role: 'img', 'aria-label': b.title || 'planning' }); sc.append(svg);
        // graduations : mois (ou semaines si zoom fort)
        for (let d = 0; d <= days; d++) { const dt = new Date(min + d * DAY); const first = dt.getUTCDate() === 1, mon = dt.getUTCDay() === 1; if (first || (st.w >= 14 && mon)) { const x = L + d * st.w; svg.append(sv('line', { x1: x, x2: x, y1: TH - 6, y2: H, class: first ? 'gu-gridm' : 'gu-grid' }), sv('text', { x: x + 3, y: 14, class: 'gu-ax' }, first ? dt.toLocaleDateString('fr-FR', { month: 'short', year: '2-digit', timeZone: 'UTC' }) : dt.getUTCDate())); } }
        items.forEach((i, r) => { const y = TH + r * RH, x1 = L + Math.round((toT(i.start) - min) / DAY) * st.w, x2 = L + Math.round((toT(i.end) - min) / DAY + 1) * st.w;
          svg.append(sv('text', { x: 4, y: y + 16, class: 'gu-lbl' }, i.label.slice(0, 16)));
          const bar = sv('rect', { x: x1, y: y + 4, width: Math.max(4, x2 - x1), height: RH - 10, rx: 5, fill: COL[i.status], opacity: 0.9, tabindex: 0, class: 'gu-gbar' }); bar.append(sv('title', {}, `${i.label} · ${i.start} → ${i.end}`));
          const show = () => { read.textContent = `${i.label} · ${i.start} → ${i.end} · ${statusLabel(i.status)}${i.progress != null ? ' · ' + i.progress + ' %' : ''}`; if (i.open && env.onOpen) { read.append(' '); read.append(btn(I.open, 'gu-sm', () => openRes(i.open))); } };
          bar.addEventListener('click', show); bar.addEventListener('focus', show); svg.append(bar);
          if (i.progress != null) svg.append(sv('rect', { x: x1, y: y + RH - 9, width: Math.max(2, (x2 - x1) * i.progress / 100), height: 3, rx: 1.5, fill: '#e9fbff', opacity: 0.85 })); });
        if (b.today) { const x = L + Math.round((toT(b.today) - min) / DAY) * st.w; svg.append(sv('line', { x1: x, x2: x, y1: 0, y2: H, class: 'gu-today' }), sv('text', { x: x + 3, y: H - 2, class: 'gu-today-t' }, lang === 'ar' ? 'اليوم' : 'Auj.')); }
      }
      draw(); ctl.append(btn('−', 'gu-sm', () => { st.w = Math.max(3, Math.round(st.w / 1.5)); draw(); }, 'zoom -'), btn('+', 'gu-sm', () => { st.w = Math.min(48, Math.round(st.w * 1.5)); draw(); }, 'zoom +'));
      if (b.export) exportBar(ctl, () => ({ v: 1, title: b.title || '', blocks: [b], exports: ['pdf', 'xlsx', 'csv'] }));
    }

    // ---- formulaire : la soumission devient une ACTION structurée (droits + aperçu + confirmation côté agent)
    function renderForm(b, s) {
      const f = h('form', 'gu-frm'); f.noValidate = true; const els = {};
      b.fields.forEach(fd => { const lab = h('label', 'gu-field'); lab.append(h('span', 'gu-fl', fd.label + (fd.required ? ' *' : '')));
        let el; if (fd.type === 'select') { el = h('select', 'gu-input'); (fd.options || []).forEach(o => { const op = h('option', null, o); op.value = o; el.append(op); }); if (fd.value != null) el.value = String(fd.value); }
        else if (fd.type === 'textarea') { el = h('textarea', 'gu-input'); el.rows = 3; el.value = fd.value == null ? '' : String(fd.value); }
        else { el = h('input', 'gu-input'); el.type = fd.type === 'number' ? 'number' : fd.type === 'date' ? 'date' : 'text'; el.value = fd.value == null ? '' : String(fd.value); if (fd.type === 'readonly') { el.readOnly = true; el.classList.add('ro'); } }
        el.name = fd.key; els[fd.key] = el; lab.append(el); f.append(lab); });
      const err = h('div', 'gu-err'); err.setAttribute('role', 'alert'); const ok = btn(b.submit.label, 'gu-primary'); ok.type = 'submit'; f.append(err, ok); if (b.note) f.append(h('div', 'gu-sub', b.note));
      const allowed = env.canAct ? env.canAct(b.submit.action) : true; if (!allowed) { ok.disabled = true; f.append(h('div', 'gu-sub', lang === 'ar' ? 'ما عندكش صلاحية التعديل' : 'Modification non autorisée')); }
      f.addEventListener('submit', e => { e.preventDefault(); err.textContent = ''; const args = Object.assign({}, b.submit.action.args);
        for (const fd of b.fields) { const v = els[fd.key].value.trim(); if (fd.required && !v) { err.textContent = (lang === 'ar' ? 'خاص تعمر: ' : 'Champ requis : ') + fd.label; els[fd.key].focus(); return; } const an = b.submit.bind[fd.key]; if (an && v) args[an] = fd.type === 'number' ? Number(v) : v; }
        act({ id: b.submit.action.id, args }, { from: 'form' }); });
      s.append(f);
    }

    // ---- visionneuse PDF / image (fichier local fourni par l'hôte ; pdf.js si présent, sinon ouverture de l'original)
    function renderDocument(b, s, plan) {
      const holder = h('div', 'gu-doc'); const ctl = h('div', 'gu-row'); s.append(holder, ctl);
      const openBtn = btn(I.open, 'gu-sm', () => openRes(b.resource)); ctl.append(openBtn);
      const note = t_ => { holder.textContent = ''; holder.append(h('div', 'gu-sub', t_)); };
      if (!env.getFileUrl) { note(b.hint || (lang === 'ar' ? 'المعاينة داخل المحادثة ماشي متوفرة. حل الأصل.' : 'Aperçu intégré indisponible : ouvre l’original.')); return; }
      note(lang === 'ar' ? 'جاري التحميل…' : 'Chargement…');
      Promise.resolve(env.getFileUrl(b.resource)).then(f => {
        if (!f || !f.url) return note(lang === 'ar' ? 'الملف ما لقيتوش' : 'Fichier introuvable');
        cleanup.push(() => { try { f.release && f.release(); } catch (e) { /* ignore */ } });
        if (/^image\//.test(f.mime || '')) { holder.textContent = ''; const sc = h('div', 'gu-scroll gu-imgwrap'); const img = h('img', 'gu-img'); img.alt = b.title || ''; img.src = f.url; sc.append(img); holder.append(sc); let z = 1; ctl.prepend(btn('−', 'gu-sm', () => { z = Math.max(0.5, z / 1.25); img.style.width = (z * 100) + '%'; }, 'zoom -'), btn('+', 'gu-sm', () => { z = Math.min(6, z * 1.25); img.style.width = (z * 100) + '%'; }, 'zoom +')); return; }
        const lib = env.pdfjs || root.pdfjsLib;
        if (/pdf/.test(f.mime || '') && lib && lib.getDocument) {
          holder.textContent = ''; const cv = h('canvas', 'gu-canvas'); const sc = h('div', 'gu-scroll gu-imgwrap'); sc.append(cv); holder.append(sc);
          let pdf = null, pg = 1, scale = 1.2; const lab = h('span', 'gu-info', '');
          const show = async () => { try { const page = await pdf.getPage(pg); const vp = page.getViewport({ scale }); cv.width = vp.width; cv.height = vp.height; await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise; lab.textContent = `${pg}/${pdf.numPages}`; } catch (e) { note(I.fail); } };
          lib.getDocument({ url: f.url }).promise.then(p => { pdf = p; ctl.prepend(btn('◀', 'gu-sm', () => { if (pg > 1) { pg--; show(); } }), lab, btn('▶', 'gu-sm', () => { if (pg < pdf.numPages) { pg++; show(); } }), btn('−', 'gu-sm', () => { scale = Math.max(0.5, scale / 1.25); show(); }, 'zoom -'), btn('+', 'gu-sm', () => { scale = Math.min(4, scale * 1.25); show(); }, 'zoom +')); show(); }).catch(() => note(I.fail));
          return;
        }
        note(b.hint || (lang === 'ar' ? 'هاد النوع كيتحل فالـviewer ديال SiteTeam.' : 'Ce format s’ouvre dans le viewer SiteTeam.'));
      }).catch(() => note(I.fail));
    }

    function render(spec, mount) {
      mount.textContent = ''; const wrapEl = h('div', 'gu-root-block'); if (spec.title) wrapEl.append(h('h3', 'gu-spec-title', spec.title));
      spec.blocks.forEach(b => wrapEl.append(renderBlock(b)));
      const ex = h('div', 'gu-row gu-globalexp'); if (env.onExport && spec.blocks.length > 1) { (spec.exports || []).forEach(fmt => ex.append(btn(`${I.exp} ${fmt.toUpperCase()}`, 'gu-sm gu-ghost', () => env.onExport(fmt, spec)))); wrapEl.append(ex); }
      mount.append(wrapEl); return { destroy() { cleanup.splice(0).forEach(fn => fn()); mount.textContent = ''; } };
    }
    return { render, renderBlock };
  }

  return { VERSION, SCHEMAS, validateSpec, validateBlock, compose, chooseView, detectView, detectTopic, createRenderer, sheetsOf, toCSV, toXlsx, toPdf, TOPICS: Object.keys(COMPOSERS), PALETTE };
});
