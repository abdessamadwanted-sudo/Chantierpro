/* SiteTeam — import de lignes (V7 One Release) : Excel (.xlsx), CSV / texte tabulé.
 * Brique pure (navigateur + Node) : lecture de la première feuille, détection de l'en-tête, correspondance des colonnes
 * (Zone, Niveau, Partie, Ouvrage, Classe, Responsable, Observation), rapport d'erreurs ligne par ligne.
 * Aucune valeur inventée : une cellule vide reste vide ; une ligne sans ouvrage est signalée et ignorée. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.QImport = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const FIELDS = [['zone', 'Zone'], ['niv', 'Niveau'], ['partie', 'Partie'], ['element', 'Ouvrage'], ['classe', 'Classe béton'], ['resp', 'Responsable'], ['obs', 'Observation']];
  const ALIASES = {
    zone: ['zone', 'z', 'secteur'], niv: ['niv', 'niveau', 'etage', 'level'], partie: ['partie', 'part', 'axe', 'bloc'],
    element: ['ouvrage', 'element', 'designation', 'ouvrages', 'description', 'libelle', 'ferraillage receptionne', 'element receptionne'],
    classe: ['classe', 'classe beton', 'beton', 'b'], resp: ['responsable', 'resp', 'responsable ouvrage', 'technicien'], obs: ['observation', 'observations', 'obs', 'remarque', 'commentaire']
  };
  const fold = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9+ ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const unx = s => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n)).replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCharCode(parseInt(n, 16))).replace(/&amp;/g, '&');
  const colIdx = ref => { const m = /^([A-Z]+)/.exec(ref || ''); if (!m) return -1; let n = 0; for (const c of m[1]) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };
  const MAX_ROWS = 2000;

  /** Première feuille d'un classeur .xlsx → tableau de lignes (chaînes). */
  function readXlsx(u8, fflate) {
    if (!fflate || !fflate.unzipSync) throw new Error('fflate indisponible');
    let z; try { z = fflate.unzipSync(u8 instanceof Uint8Array ? u8 : new Uint8Array(u8)); } catch (e) { throw new Error('Fichier Excel illisible (.xlsx attendu)'); }
    const dec = k => z[k] ? fflate.strFromU8(z[k]) : '';
    const wb = dec('xl/workbook.xml'); if (!wb) throw new Error('Fichier Excel illisible (.xlsx attendu)');
    const rid = (/<sheet\b[^>]*r:id="([^"]+)"/.exec(wb) || [])[1], rels = dec('xl/_rels/workbook.xml.rels');
    let target = rid && (new RegExp(`<Relationship\\b[^>]*Id="${rid}"[^>]*Target="([^"]+)"`).exec(rels) || new RegExp(`<Relationship\\b[^>]*Target="([^"]+)"[^>]*Id="${rid}"`).exec(rels) || [])[1];
    target = target ? ('xl/' + target.replace(/^\/?xl\//, '').replace(/^\//, '')) : Object.keys(z).filter(k => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort()[0];
    const sx = dec(target); if (!sx) throw new Error('Aucune feuille dans le classeur');
    const ss = []; (dec('xl/sharedStrings.xml').match(/<si>[\s\S]*?<\/si>/g) || []).forEach(si => ss.push(unx((si.match(/<t[^>]*>[\s\S]*?<\/t>/g) || []).map(t => t.replace(/<[^>]+>/g, '')).join(''))));
    const rows = [];
    (sx.match(/<row\b[\s\S]*?<\/row>|<row\b[^>]*\/>/g) || []).slice(0, MAX_ROWS + 50).forEach(rx => {
      const rn = +((/\br="(\d+)"/.exec(rx) || [])[1] || rows.length + 1), line = [];
      (rx.match(/<c\b[^>]*\/>|<c\b[\s\S]*?<\/c>/g) || []).forEach(cx => {
        const i = colIdx((/\br="([A-Z]+\d+)"/.exec(cx) || [])[1]), t = (/\bt="([^"]+)"/.exec(cx) || [])[1] || '';
        let v = ''; const vm = /<v>([\s\S]*?)<\/v>/.exec(cx);
        if (t === 's') v = ss[+(vm || [])[1]] || ''; else if (t === 'inlineStr') v = unx((cx.match(/<t[^>]*>[\s\S]*?<\/t>/g) || []).map(x => x.replace(/<[^>]+>/g, '')).join('')); else if (vm) v = unx(vm[1]);
        if (i >= 0 && i < 60) line[i] = String(v).trim();
      });
      rows[rn - 1] = Array.from(line, x => x == null ? '' : x);
    });
    return Array.from(rows, r => r || []).filter((r, i, a) => i < a.length);
  }
  /** CSV / texte collé : séparateur détecté (tabulation, « ; », « | » ou « , »), guillemets CSV gérés. */
  function readText(txt) {
    const lines = String(txt || '').replace(/^﻿/, '').split(/\r?\n/).slice(0, MAX_ROWS + 50);
    const sample = lines.slice(0, 20).join('\n'), seps = ['\t', ';', '|', ','], sep = seps.find(s => sample.includes(s)) || '\t';
    return lines.map(l => { const out = []; let cur = '', q = false; for (let i = 0; i < l.length; i++) { const c = l[i]; if (q) { if (c === '"' && l[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; } else if (c === '"' && !cur) q = true; else if (c === sep) { out.push(cur.trim()); cur = ''; } else cur += c; } out.push(cur.trim()); return out; });
  }
  /** Détecte la ligne d'en-tête (parmi les 10 premières) et propose la correspondance des colonnes. */
  function guess(rows) {
    let best = { row: -1, score: 0, map: {} };
    rows.slice(0, 10).forEach((r, ri) => {
      const map = {}; let score = 0;
      (r || []).forEach((h, ci) => { const f = fold(h); if (!f) return; for (const [k, al] of Object.entries(ALIASES)) { if (map[k] != null) continue; if (al.includes(f) || (f.length > 3 && al.some(a => a.length > 3 && f.startsWith(a)))) { map[k] = ci; score++; break; } } });
      if (map.element != null && score > best.score) best = { row: ri, score, map };
    });
    if (best.row < 0) { const w = Math.max(0, ...rows.slice(0, 20).map(r => (r || []).length)); best = { row: -1, score: 0, map: w >= 3 ? { zone: 0, niv: 1, element: 2 } : { element: 0 } }; }
    return { headerRow: best.row, map: best.map };
  }
  /** Lignes → ouvrages, selon la correspondance choisie ; erreurs détaillées (n° de ligne d'origine). */
  function toRows(rows, map, headerRow = -1) {
    const out = [], errors = []; if (map.element == null) return { rows: out, errors: [{ line: 0, why: 'Colonne « Ouvrage » non choisie' }] };
    rows.forEach((r, i) => {
      if (i <= headerRow || !r || !r.some(x => String(x || '').trim())) return;
      if (out.length >= MAX_ROWS) { if (!errors.some(e => e.why.startsWith('Limite'))) errors.push({ line: i + 1, why: `Limite de ${MAX_ROWS} lignes atteinte` }); return; }
      const v = k => map[k] == null ? '' : String(r[map[k]] == null ? '' : r[map[k]]).trim().slice(0, 160);
      const o = {}; FIELDS.forEach(([k]) => { o[k] = v(k); });
      if (!o.element) { errors.push({ line: i + 1, why: 'Ouvrage vide : ligne ignorée' }); return; }
      out.push(o);
    });
    return { rows: out, errors };
  }
  return { FIELDS, ALIASES, readXlsx, readText, guess, toRows, fold };
});
