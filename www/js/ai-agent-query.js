/* Moteur de requêtes de l'assistant : datasets découverts dynamiquement auprès de l'hôte (données réelles, déjà filtrées par les droits),
 * puis filtrer / compter / lister / regrouper / comparer / avancement. Aucun accès direct aux données ici : tout passe par host.datasets.
 *
 * Dataset (fourni par l'hôte) : { id, label:{fr,ar}, words:[mots déclencheurs], fields:[{key,label,type}], group?:'zone', metric?:'pct' }
 * Spécification de requête (validée) : { dataset, op:'count'|'list'|'group'|'compare'|'progress'|'who', filters:{champ:valeur}, groupBy?, limit? }
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SiteTeamAgentQuery = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';
  const OPS = ['count', 'list', 'group', 'compare', 'progress', 'who'];
  const fold = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[ً-ٰٟ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').trim();
  const L = (fr, ar) => ({ fr, ar });
  const pick = (m, lang) => (m && (m[lang] || m.fr)) || '';

  /** Intention d'une phrase vis-à-vis des opérations (mots indépendants des jeux de données). */
  function detectOp(text) {
    const t = ' ' + fold(text) + ' ';
    if (/(قارن|مقارنه|compar|versus| vs |difference|الفرق)/.test(t)) return 'compare';
    if (/(شكون|qui est|qui gere|qui s'occupe|responsable|مسؤول|المسؤول|chef de)/.test(t)) return 'who';
    if (/(avancement|progression|progress|pourcentage|نسبه|تقدم|%)/.test(t)) return 'progress';
    if (/(شحال|combien|nombre|how many|count|كم عدد|عدد)/.test(t)) return 'count';
    if (/(par zone|par niveau|par statut|par categorie|par lot|حسب|repartition|ventilation|statistique|stats)/.test(t)) return 'group';
    return 'list';
  }
  const FIELD_WORDS = { zone: ['zone', 'زون'], niv: ['niveau', 'etage', 'مستوي', 'طابق'], lot: ['lot'], status: ['statut', 'etat', 'حاله'], category: ['categorie', 'فءه', 'catégorie'] };
  function groupFieldOf(text, ds) {
    const t = fold(text);
    for (const [k, ws] of Object.entries(FIELD_WORDS)) if ((ds.fields || []).some(f => f.key === k) && ws.some(w => new RegExp('(par|حسب|les|ديال|des)\\s*' + fold(w) + 's?\\b').test(t))) return k;
    return ds.group || null;
  }
  /** Jeu de données le plus pertinent d'après les mots déclencheurs annoncés par l'hôte. */
  function pickDataset(text, datasets, op) {
    const t = ' ' + fold(text) + ' ';
    let best = null, score = 0;
    for (const ds of datasets) {
      let s = 0; for (const w of ds.words || []) { const f = fold(w); if (f && t.includes(f.length > 3 ? f : ' ' + f + ' ')) s += f.length > 3 ? 2 : 1; }
      if (op && (ds.ops || []).includes(op)) s += 1;
      if (s > score) { score = s; best = ds; }
    }
    return score >= 2 ? best : null;
  }

  const norm = v => fold(String(v == null ? '' : v));
  function matches(row, filters) {
    for (const [k, want] of Object.entries(filters || {})) {
      const have = row[k]; const list = Array.isArray(want) ? want : [want];
      if (typeof have === 'boolean') { if (!list.some(w => w === have)) return false; continue; }
      if (!list.some(w => norm(have) === norm(w) || (typeof w === 'string' && w.length >= 3 && norm(have).includes(norm(w))))) return false;
    }
    return true;
  }
  const avg = (rows, f) => { const v = rows.map(r => +r[f]).filter(x => isFinite(x)); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : 0; };

  /** Exécute la requête sur des lignes réelles. Retourne { total, rows, groups:[{key,count,avg}], avg } — jamais de valeur inventée. */
  function execute(rows, spec, ds) {
    const f = rows.filter(r => matches(r, spec.filters));
    const out = { total: f.length, rows: f.slice(0, spec.limit || 100), groups: [], avg: null };
    const metric = (ds && ds.metric) || null; if (metric && f.length) out.avg = avg(f, metric);
    const gk = spec.groupBy || (ds && ds.group);
    if ((spec.op === 'group' || spec.op === 'compare' || spec.op === 'progress') && gk) {
      const m = new Map(); for (const r of f) { const k = r[gk] == null || r[gk] === '' ? '—' : String(r[gk]); if (!m.has(k)) m.set(k, []); m.get(k).push(r); }
      out.groups = [...m.entries()].map(([key, rs]) => ({ key, count: rs.length, avg: metric ? avg(rs, metric) : null })).sort((a, b) => String(a.key).localeCompare(String(b.key), 'fr', { numeric: true }));
    }
    return out;
  }

  /** Composants Generative UI (spécification JSON, validée ensuite par ai-genui). */
  function compose(ds, spec, res, lang, ctx) {
    lang = lang === 'ar' ? 'ar' : 'fr';
    const t = (fr, ar) => (lang === 'ar' ? ar : fr), blocks = [], label = pick(ds.label, lang);
    const title = label + (spec.filtersLabel ? ' · ' + spec.filtersLabel : '');
    const cols = (ds.fields || []).slice(0, 6).map(fl => ({ key: fl.key, label: fl.label && fl.label[lang] || fl.label && fl.label.fr || fl.key, type: fl.type === 'number' ? 'number' : fl.type === 'status' ? 'status' : fl.type === 'date' ? 'date' : 'text' }));
    if (!res.total) { blocks.push({ type: 'alert', level: 'info', title: t('Aucun résultat', 'ما كاين حتى نتيجة'), text: t('Aucune donnée ne correspond (' + label + (spec.filtersLabel ? ', ' + spec.filtersLabel : '') + ').', 'ما كاين حتى معطى مطابق (' + label + ').') }); return { v: 1, title, blocks }; }
    const tiles = [{ label: t('Total', 'المجموع'), value: res.total }];
    if (res.avg != null) tiles.push({ label: t('Avancement moyen', 'متوسط التقدم'), value: res.avg + ' %', tone: res.avg >= 80 ? 'ok' : res.avg >= 40 ? 'warn' : 'danger' });
    blocks.push({ type: 'kpis', title, tiles });
    if (res.groups.length) {
      const g = res.groups.slice(0, 30), isPct = res.avg != null;
      blocks.push({ type: 'chart', title: (spec.op === 'compare' ? t('Comparaison', 'مقارنة') : t('Répartition', 'التوزيع')) + ' · ' + (spec.groupBy || ds.group), kind: 'bar', labels: g.map(x => String(x.key).slice(0, 30)), series: [isPct && spec.op !== 'group' ? { name: t('Avancement %', 'التقدم %'), values: g.map(x => x.avg) } : { name: t('Nombre', 'العدد'), values: g.map(x => x.count) }], unit: isPct && spec.op !== 'group' ? '%' : '' });
      blocks.push({ type: 'table', title: t('Détail', 'التفاصيل'), columns: [{ key: 'k', label: spec.groupBy || ds.group || '—' }, { key: 'n', label: t('Nombre', 'العدد'), type: 'number' }, ...(res.avg != null ? [{ key: 'p', label: t('Avancement %', 'التقدم %'), type: 'number' }] : [])], rows: g.map(x => ({ k: x.key, n: x.count, ...(res.avg != null ? { p: x.avg } : {}) })) });
    } else if (spec.op !== 'count') {
      blocks.push({ type: 'table', title, columns: cols, rows: res.rows.slice(0, 100).map(r => { const o = {}; cols.forEach(c => { o[c.key] = r[c.key] == null ? '' : (typeof r[c.key] === 'boolean' ? (r[c.key] ? '✓' : '') : r[c.key]); }); if (r._open) o._open = r._open; return o; }) });
    }
    if (ds.note && spec.op === 'who') blocks.push({ type: 'alert', level: 'info', title: t('À savoir', 'مهم'), text: pick(ds.note, lang) });
    return { v: 1, title, blocks };
  }
  const filtersLabel = (filters, lang) => Object.entries(filters || {}).map(([k, v]) => (Array.isArray(v) ? v.join('/') : (v === true ? k : String(v)))).join(' · ');

  return { OPS, fold, detectOp, groupFieldOf, pickDataset, matches, execute, compose, filtersLabel };
});
