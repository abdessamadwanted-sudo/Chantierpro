/*
 * SiteTeam AI — adaptateur applicatif de l'agent v2.
 * Relie l'agent aux services EXISTANTS (Team pour les droits, DB pour les données locales, App/openProject/renderSection/openReceptionDay
 * pour la navigation officielle). Aucune nouvelle collection, aucun accès direct à Firebase : les écritures passent par DB.put/DB.del
 * comme le reste de l'application (donc synchronisation, tombstones et règles Firestore inchangées).
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SiteTeamAgentHost = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  const fold = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const RESULT_TYPE = { plan: 'plan', folder: 'folder', task: 'task', form: 'form', report: 'report' };
  const KIND_SECTION = { project: 'ptools', plan: 'plans', folder: 'plans', task: 'tasks', form: 'forms', report: 'reports', reception: 'reception' };
  const MODS = { reception: 'reception', plans: 'plans', tasks: 'reserves', forms: 'forms', reports: 'rapports', photos: 'photos' };
  // Libellés des classements de « Documentation & archives » (miroir de DOC_CATS dans siteteam.js) : une catégorie vide reste retrouvable.
  const DOC_CAT_LABELS = { paq: 'PAQ — Plan d\'assurance qualité', proc: 'Procédures', pc: 'Plans de contrôle', ft: 'Fiches techniques et agréments', pv: 'PV de réception', labo: 'Rapports d\'essais labo', nc: 'NC et actions correctives', visa: 'Visas', audit: 'Audits', autre: 'Divers', archive: 'Archives' };
  const GENERIC_SKIP = new Set(['projects', 'tomb', 'links', 'files', 'folders', 'plans', 'tasks', 'forms', 'reports', 'receptions', 'items']);
  const TITLE_KEYS = ['name', 'title', 'label', 'nom', 'titre', 'libelle', 'designation'];
  /** Registre de fournisseurs de ressources : un module (présent ou futur) enregistre { kind, section, collect(ctx)→[docs], open(rid, ctx, host)→{ok} } sans toucher au moteur de compréhension. */
  const PROVIDERS = [];
  function registerProvider(p) { if (!p || !/^[a-z][a-z0-9_]{1,30}$/.test(p.kind || '') || typeof p.collect !== 'function') return false; const i = PROVIDERS.findIndex(x => x.kind === p.kind); if (i >= 0) PROVIDERS[i] = p; else PROVIDERS.push(p); return true; }
  const TASK_TEXT = ['description', 'desc', 'note', 'notes', 'comment', 'observation'];
  const REPORT_TEXT = ['text', 'content', 'notes', 'summary', 'observations', 'obs'];

  /**
   * @param base  hôte historique (createAppHost) : fournit g(), sectionAllowed(), projectOf(), run(def…) pour open_result/open_project
   * @param env   injections de test (Team, App, DB, storage, AI)
   */
  function createAgentHost(base, env) {
    const E = env || {};
    const g = base && base.g ? base.g : (n => E[n]);
    const team = () => g('Team'), team_ = team, app = () => g('App'), db = () => g('DB');
    const storage = () => { try { return E.storage || root.localStorage; } catch (e) { return null; } };
    let version = 0;
    const AI = () => E.AI || root.SiteTeamAI;

    // reindexation : toute écriture/suppression/synchronisation locale passe par DB.onChange → on chaîne sans écraser l'existant
    const hooks = new Set();
    function hookDB() {
      try {
        const D = db(); if (!D || D.__stAgentHook) return;
        const prev = D.onChange; D.onChange = function (store) { version++; hooks.forEach(h => { try { h(store); } catch (e) { /* ignore */ } }); if (typeof prev === 'function') return prev.apply(this, arguments); };
        D.__stAgentHook = true;
      } catch (e) { /* DB absente en test */ }
    }
    hookDB();

    const modOf = section => (g('SECTION_MOD') || {})[section] || MODS[section] || 'projet';
    function level(section, pid) { try { const T = team(); return T && T.lvl ? +T.lvl(modOf(section)) || 0 : 0; } catch (e) { return 0; } }

    const sectionOk = s => (base && base.sectionAllowed ? base.sectionAllowed(s) : false);
    async function projectOk(pid) { if (!pid) return false; return base && base.projectOf ? !!(await base.projectOf(pid)) : false; }
    const kindOfDay = d => { try { const f = g('kindOf'); if (typeof f === 'function') return f(d); } catch (e) { /* repli */ } return d.type || 'Ferraillage'; };
    const sameRow = (a, b) => fold(`${a.niv || ''}|${a.element || ''}|${a.zone || ''}`) === fold(`${b.niv || ''}|${b.element || ''}|${b.zone || ''}`);

    const host = {
      version: () => version,
      onChange(fn) { hooks.add(fn); return () => hooks.delete(fn); },
      tz: () => 'Africa/Casablanca',

      context() {
        const T = team(), A = app();
        let ready = false, tenantId = null, userId = null, role = null;
        try { ready = !!T.ready(); tenantId = T.cid(); userId = T.uid(); role = (T.me() || {}).role || null; } catch (e) { ready = false; }
        const visible = (() => { try { const d = root.document; return !d || !d.querySelector('.tm-login, .st-onb, .st-gate, .lock-page'); } catch (e) { return true; } })();
        return { ready: ready && !!userId && visible, tenantId, userId, role, projectId: A && A.project ? A.project.id : null, projectName: A && A.project ? A.project.name : null, section: A ? A.section : null };
      },

      async listProjects() {
        const T = team(), all = (await db().all('projects')) || [];
        return all.filter(p => p && !p.deleted && (() => { try { return T.canProject(p.id); } catch (e) { return false; } })()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).map(p => ({ id: p.id, name: p.name || '—' }));
      },

      // ---- droits : mêmes sources que l'interface (section visible + niveau de module ≥ 2 pour écrire + projet autorisé)
      async can(ctx, req = {}) {
        if (!ctx || !ctx.ready || !ctx.userId) return { ok: false, reason: 'session' };
        if (req.projectId && !(await projectOk(req.projectId))) return { ok: false, reason: 'project' };
        if (req.section) {
          if (req.section === 'home') return { ok: true };
          if (!sectionOk(req.section)) return { ok: false, reason: 'section' };
          if (req.write && level(req.section, req.projectId) < 2) return { ok: false, reason: 'read_only' };
        }
        return { ok: true };
      },
      async canSee(doc, ctx) {
        if (doc.projectId && !(await projectOk(doc.projectId))) return false;
        if (doc.section && doc.kind !== 'project' && !sectionOk(doc.section)) return false;
        return true;
      },
      signature(ctx) { return Promise.resolve(`${ctx.projectId || ''}|${version}`); },

      // ---- collecte des ressources (métadonnées seulement : jamais de blobs, jamais de fichiers)
      async collect(ctx) {
        const D = db(), out = [], t = ctx.tenantId;
        const projects = ((await D.all('projects')) || []).filter(p => p && !p.deleted);
        for (const p of projects) out.push({ kind: 'project', rid: p.id, title: p.name || '—', subtitle: p.client || p.city || '', projectId: p.id, section: 'ptools', tenantId: t, updatedAt: p.updatedAt || 0 });
        const pid = ctx.projectId; if (!pid) return out;
        const folders = ((await D.byProject('folders', pid)) || []).filter(f => !f.deleted), byId = new Map(folders.map(f => [f.id, f]));
        const path = f => { const par = f.parentId && byId.get(f.parentId); return par ? `${par.name} › ${f.name}` : f.name; };
        for (const f of folders) out.push({ kind: 'folder', rid: f.id, title: path(f), projectId: pid, section: 'plans', tenantId: t, updatedAt: f.updatedAt || 0 });
        for (const x of ((await D.byProject('plans', pid)) || []).filter(r => !r.deleted)) { const f = byId.get(x.folderId); out.push({ kind: 'plan', rid: x.id, title: x.name || x.title || '—', subtitle: f ? path(f) : '', projectId: pid, section: 'plans', tenantId: t, updatedAt: x.updatedAt || 0, fields: f ? { niv: undefined } : {}, aliases: f ? [path(f)] : [] }); }
        for (const x of ((await D.byProject('tasks', pid)) || []).filter(r => !r.deleted)) out.push({ kind: 'task', rid: x.id, title: x.title || (x.num ? 'Réserve #' + x.num : '—'), subtitle: [x.category, x.assignee].filter(Boolean).join(' · '), projectId: pid, section: 'tasks', tenantId: t, updatedAt: x.updatedAt || 0, fields: { status: x.status, due: x.due } });
        for (const x of ((await D.byProject('forms', pid)) || []).filter(r => !r.deleted)) out.push({ kind: 'form', rid: x.id, title: x.title || x.name || x.type || '—', subtitle: x.date || '', projectId: pid, section: 'forms', tenantId: t, updatedAt: x.updatedAt || 0, fields: { date: x.date } });
        for (const x of ((await D.byProject('reports', pid)) || []).filter(r => !r.deleted)) out.push({ kind: 'report', rid: x.id, title: x.title || x.date || '—', subtitle: x.date || '', projectId: pid, section: 'reports', tenantId: t, updatedAt: x.updatedAt || 0, fields: { date: x.date } });
        for (const d of ((await D.byProject('receptions', pid)) || []).filter(r => !r.deleted)) {
          const kind = kindOfDay(d); const rows = d.rows || [];
          out.push({ kind: 'reception', rid: d.id, title: `${kind === 'Bétonnage' ? 'Bétonnage' : 'Réception'} du ${(d.date || '').split('-').reverse().join('/')}`, subtitle: `${rows.length} ligne(s)`, projectId: pid, section: 'reception', tenantId: t, updatedAt: d.updatedAt || 0, fields: { date: d.date }, aliases: rows.slice(0, 60).map(r => `${r.niv || ''} ${r.element || ''}${r.zone ? ' zone ' + r.zone : ''}`.trim()).filter(Boolean) });
        }
        // ---- découverte universelle : tout ce qui est créé ensuite (dossiers de documents, catégories, membres, zones, magasins futurs…) est indexé sans règle linguistique
        try {
          const secDocs = sectionOk('docs') ? 'docs' : sectionOk('library') ? 'library' : null;
          const files = secDocs ? ((await D.byProject('files', pid)) || []).filter(f => !f.deleted && f.role === 'doc') : [];
          const cats = new Map(Object.entries(DOC_CAT_LABELS)); for (const f of files) if (f.docCat && !cats.has(f.docCat)) cats.set(f.docCat, String(f.docCat));
          if (secDocs) {
            for (const [k, label] of cats) out.push({ kind: 'doccat', rid: k, title: label, subtitle: files.filter(f => f.docCat === k && !f.archived).length + ' document(s)', path: 'Documents › ' + label, projectId: pid, section: secDocs, tenantId: t });
            for (const f of files) out.push({ kind: 'file', rid: f.id, title: f.name || 'Document', subtitle: cats.get(f.archived ? 'archive' : f.docCat) || '', path: 'Documents › ' + (cats.get(f.archived ? 'archive' : f.docCat) || '—'), projectId: pid, section: secDocs, tenantId: t, updatedAt: f.updatedAt || 0, fields: { mime: f.mime || '' } });
          }
          const proj = base && base.projectOf ? await base.projectOf(pid) : null;
          if (proj && sectionOk('team')) for (const m of proj.team || []) if (m && m.name) out.push({ kind: 'member', rid: String(m.id || m.name), title: m.name, subtitle: [m.poste, m.service].filter(Boolean).join(' · '), path: 'Organigramme', projectId: pid, section: 'team', tenantId: t });
          if (proj && sectionOk('progress')) {
            for (const z of proj.avZones || []) out.push({ kind: 'zone', rid: String(z), title: String(z), path: 'Avancement › Zones', projectId: pid, section: 'progress', tenantId: t });
            for (const n of proj.avNiveaux || []) out.push({ kind: 'level', rid: String(n.id), title: n.name || '—', subtitle: n.zone || '', path: 'Avancement › Niveaux', projectId: pid, section: 'progress', tenantId: t });
            for (const l of proj.lots || []) out.push({ kind: 'lot', rid: String(l.id), title: l.name || '—', path: 'Avancement › Lots', projectId: pid, section: 'progress', tenantId: t });
            for (const x of proj.avTeams || []) out.push({ kind: 'avteam', rid: String(x.id), title: x.name || '—', subtitle: x.resp || '', path: 'Avancement › Équipes', projectId: pid, section: 'progress', tenantId: t });
          }
          // magasins ajoutés plus tard : indexés avec le droit « outils du projet » (jamais sans permission)
          const stores = (D.stores ? D.stores() : []).filter(x => !GENERIC_SKIP.has(x));
          if (sectionOk('ptools')) for (const st of stores) { for (const r of ((await D.byProject(st, pid)) || []).filter(x => x && !x.deleted)) { const title = TITLE_KEYS.map(k => r[k]).find(v => typeof v === 'string' && v.trim()); if (title) out.push({ kind: String(st).toLowerCase().replace(/[^a-z0-9_]/g, '_').slice(0, 30), rid: String(r.id), title, path: st, projectId: pid, section: 'ptools', tenantId: t, updatedAt: r.updatedAt || 0 }); } }
        } catch (e) { /* une source indisponible ne bloque pas les autres */ }
        for (const p of PROVIDERS) { try { for (const d of (await p.collect(ctx)) || []) if (d && d.kind === p.kind && d.rid != null && d.title) out.push(Object.assign({ projectId: pid, section: p.section || 'ptools', tenantId: t }, d)); } catch (e) { /* fournisseur défaillant ignoré */ } }
        return out;
      },

      async collectPassages(ctx) {
        const D = db(), pid = ctx.projectId, out = []; if (!pid) return out;
        if (sectionOk('tasks')) for (const x of ((await D.byProject('tasks', pid)) || []).filter(r => !r.deleted)) { const tx = TASK_TEXT.map(k => x[k]).filter(v => typeof v === 'string').join(' '); if (tx) out.push({ kind: 'task', rid: x.id, projectId: pid, title: x.title || '', text: tx }); }
        if (sectionOk('reports')) for (const x of ((await D.byProject('reports', pid)) || []).filter(r => !r.deleted)) { const tx = REPORT_TEXT.map(k => x[k]).filter(v => typeof v === 'string').join(' '); if (tx) out.push({ kind: 'report', rid: x.id, projectId: pid, title: x.title || x.date || '', text: tx }); }
        return out;
      },

      // ---- navigation : mécanismes officiels (jamais de manipulation du DOM)
      nav: {
        async openSection(section, args, ctx) {
          const A = app();
          try {
            if (section === 'home') { await g('renderHome')(); return { ok: !!(root.document && root.document.querySelector('.home2')) || true, data: { destination: 'home' } }; }
            const ai = AI(), def = ai && ai.actionDef ? ai.actionDef('open_' + section) : null;
            if (def && base && base.run) { const r = await base.run(def, Object.assign({}, args && args.status ? { status: args.status } : {}, args && args.projectId ? { projectId: args.projectId } : {}), ctx, 'fr'); return { ok: r.status === 'success', data: { destination: r.destination || section } }; }
            // section hors registre historique (ex. « reception ») : même séquence que la navigation officielle
            const target = base && base.firstAllowed ? base.firstAllowed(section) : (sectionOk(section) ? section : null); if (!target) return { ok: false };
            const pid = (args && args.projectId) || ctx.projectId; const P = await base.projectOf(pid); if (!P) return { ok: false };
            A.search = '';
            if (!A.project || A.project.id !== P.id) await g('openProject')(P, target); else { A.section = target; await g('renderSection')(); }
            return { ok: !!(A.project && A.project.id === P.id && A.section === target), data: { destination: target } };
          } catch (e) { return { ok: false }; }
        },
        async openResource(kind, rid, pid, ctx) {
          try {
            const ai = AI(), project = pid || ctx.projectId;
            if (kind === 'project') { const def = ai.actionDef('open_project'); const r = await base.run(def, { projectId: rid }, ctx, 'fr'); return { ok: r.status === 'success' }; }
            if (kind === 'reception') return host.nav.openReceptionDay(project, rid, ctx);
            const prov = PROVIDERS.find(x => x.kind === kind); if (prov && typeof prov.open === 'function') { const r = await prov.open(rid, ctx, host); return { ok: !!(r && r.ok), exact: true }; }
            if (kind === 'file') { const f = await db().get('files', rid); if (!f || f.deleted || f.projectId !== project) return { ok: false, notFound: true }; const op = g('openFileRecord'); if (typeof op !== 'function') return { ok: false }; await op(f, f.name); return { ok: true, exact: true }; }
            if (kind === 'doccat') { const A = app(); const sec = sectionOk('docs') ? 'docs' : 'library'; if (A) { A.docCat = rid === 'archive' || DOC_CAT_LABELS[rid] || rid ? rid : null; A.docView = 'type'; } const r = await host.nav.openSection(sec, { projectId: project }, ctx); return { ok: !!r.ok, exact: !!r.ok }; }
            const SEC = { member: 'team', zone: 'progress', level: 'progress', lot: 'progress', avteam: 'progress' };
            if (SEC[kind]) { const r = await host.nav.openSection(SEC[kind], { projectId: project }, ctx); return { ok: !!r.ok, exact: false }; }
            const rt = RESULT_TYPE[kind]; if (!rt) { const d = (await host.collect(ctx)).find(x => x.kind === kind && String(x.rid) === String(rid)); if (!d || !d.section) return { ok: false }; const r = await host.nav.openSection(d.section, { projectId: project }, ctx); return { ok: !!r.ok, exact: false }; }
            const def = ai.actionDef('open_result'); const r = await base.run(def, { projectId: project, resultType: rt, resultId: rid }, ctx, 'fr'); return { ok: r.status === 'success' };
          } catch (e) { return { ok: false }; }
        },
        async openReceptionDay(pid, dayId, ctx) {
          try {
            const day = await db().get('receptions', dayId); if (!day || day.projectId !== pid) return { ok: false, notFound: true };
            const r = await host.nav.openSection('reception', { projectId: pid }, ctx); if (!r.ok) return { ok: false };
            const open = g('openReceptionDay'); if (typeof open === 'function') await open(day);
            return { ok: true };
          } catch (e) { return { ok: false }; }
        },
      },

      data: {
        async count(kind, pid, status, ctx) {
          if (!pid || !(await projectOk(pid))) return null;
          const rows = ((await db().byProject(kind, pid)) || []).filter(x => !x.deleted);
          if (kind !== 'tasks') return rows.length;
          const late = g('isLate');
          return status === 'late' ? rows.filter(t => typeof late === 'function' ? late(t) : false).length : status === 'open' ? rows.filter(t => t.status === 'open' || t.status === 'progress').length : rows.length;
        },
      },

      reception: {
        async _days(pid) { return ((await db().byProject('receptions', pid)) || []).filter(d => !d.deleted && kindOfDay(d) === 'Ferraillage'); },
        async getDay(pid, date) { const d = (await host.reception._days(pid)).find(x => x.date === date); return d ? { id: d.id, date: d.date, rows: (d.rows || []).map(r => ({ id: r.id, niv: r.niv, element: r.element, zone: r.zone, status: r.status })) } : null; },
        async addRow(pid, date, row, ctx, op) {
          if (!(await projectOk(pid))) return { ok: false, reason: 'project' };
          const D = db(); let day = (await host.reception._days(pid)).find(x => x.date === date), createdDay = false;
          if (!day) { day = await D.put('receptions', { projectId: pid, date, type: 'Ferraillage', rows: [] }); createdDay = true; }
          day.rows = day.rows || [];
          const again = op && op.opId && day.rows.find(r => r.aiOp === op.opId); if (again) return { ok: true, dayId: day.id, rowId: again.id, createdDay: false, skipped: true };     // rejeu de la même opération
          if (day.rows.some(r => sameRow(r, row))) return { ok: true, dayId: day.id, rowId: null, createdDay, skipped: true };                                                              // déjà présent : idempotent
          const id = D.uid();
          day.rows.push({ id, zone: row.zone || '', niv: row.niv || '', element: row.element, classe: '', avec: '', pvRecu: false, status: 'pending', obs: '', photoIds: [], retourIds: [], aiOp: op && op.opId });
          await D.put('receptions', day);
          return { ok: true, dayId: day.id, rowId: id, createdDay };
        },
        /** Lignes retirables : « en attente », sans photo, sans retour, sans PV. Jamais une ligne validée ou documentée. */
        async findRows(pid, date, rows) {
          const day = (await host.reception._days(pid)).find(x => x.date === date), out = { total: day ? (day.rows || []).length : 0, found: [], blocked: [], missing: [] };
          if (!day) { out.missing = rows.slice(); return out; }
          const full = await db().get('receptions', day.id);
          for (const q of rows) {
            const row = (full.rows || []).find(r => sameRow(r, q));
            if (!row) out.missing.push(q);
            else if (row.status !== 'pending' || (row.photoIds || []).length || (row.retourIds || []).length || row.pvRecu) out.blocked.push({ niv: row.niv, element: row.element, zone: row.zone, why: 'validée ou documentée' });
            else out.found.push({ dayId: day.id, rowId: row.id, niv: row.niv, element: row.element, zone: row.zone, status: row.status, snapshot: JSON.parse(JSON.stringify(row)) });
          }
          return out;
        },
        async deleteRows(pid, list) {
          if (!(await projectOk(pid))) return { ok: false };
          const D = db(); for (const a of list) { const d = await D.get('receptions', a.dayId); if (!d) continue; d.rows = (d.rows || []).filter(r => r.id !== a.rowId); await D.put('receptions', d); }
          return { ok: true };
        },
        async restoreRows(pid, snaps) {
          if (!(await projectOk(pid))) return { ok: false };
          const D = db(); for (const x of snaps) { const d = await D.get('receptions', x.dayId); if (!d) return { ok: false }; d.rows = d.rows || []; if (!d.rows.some(r => r.id === x.row.id)) d.rows.push(x.row); await D.put('receptions', d); }
          return { ok: true };
        },
        async hasRowById(pid, date, rowId) { const day = (await host.reception._days(pid)).find(x => x.date === date); return !!(day && (day.rows || []).some(r => r.id === rowId)); },
        async hasRow(dayId, rowId) { const d = await db().get('receptions', dayId); return !!(d && (d.rows || []).some(r => r.id === rowId)); },
        async rowStatus(dayId, rowId) { const d = await db().get('receptions', dayId); const r = d && (d.rows || []).find(x => x.id === rowId); return r ? r.status : null; },
        async removeRows(pid, added, o, ctx) {
          const D = db(); let day = null;
          for (const a of added || []) { day = await D.get('receptions', a.dayId); if (!day) continue; day.rows = (day.rows || []).filter(r => r.id !== a.rowId); await D.put('receptions', day); }
          const id = (o && o.dayId) || (added && added[0] && added[0].dayId);
          if (o && o.removeDayIfCreatedAndEmpty && id) { const d = await D.get('receptions', id); if (d && !(d.rows || []).length) await D.del('receptions', id); }
          return { ok: true };
        },
      },

      // ---- datasets pour le moteur de requêtes : lignes RÉELLES du projet actif, jamais plus que ce que l'utilisateur a le droit de voir
      datasets: {
        async list(ctx) {
          const out = [], F = (key, fr, ar, type) => ({ key, label: { fr, ar }, type: type || 'text' });
          if (sectionOk('progress')) {
            out.push({ id: 'locaux', section: 'progress', label: { fr: 'Avancement (locaux)', ar: 'التقدم (locaux)' }, words: ['avancement', 'progression', 'تقدم', 'locaux', 'local', 'zone', 'niveau', 'lot'], ops: ['progress', 'compare', 'group', 'count', 'list'], group: 'zone', metric: 'pct', dash: true,
              fields: [F('zone', 'Zone', 'الزون'), F('niv', 'Niveau', 'المستوى'), F('name', 'Local', 'Local'), F('lot', 'Lot', 'Lot'), F('status', 'Statut', 'الحالة', 'status'), F('pct', 'Avancement %', 'التقدم %', 'number')] });
            out.push({ id: 'zone_owners', section: 'progress', label: { fr: 'Responsables par zone', ar: 'المسؤولين على الزونات' }, words: ['responsable', 'مسؤول', 'المسؤول', 'شكون', 'qui', 'equipe', 'zone'], ops: ['who'], group: 'zone',
              note: { fr: 'SiteTeam ne stocke pas de « responsable de zone » : les équipes affichées sont celles dont le lot est actif dans la zone (Avancement ▸ Équipes & responsables).', ar: 'SiteTeam ما كيخزنش « مسؤول زون » : الفرق المعروضة هي اللي الـ lot ديالها خدام فالزون (Avancement ▸ Équipes & responsables).' },
              fields: [F('zone', 'Zone', 'الزون'), F('team', 'Équipe', 'الفريق'), F('resp', 'Responsable', 'المسؤول'), F('lot', 'Lot', 'Lot')] });
          }
          if (sectionOk('tasks')) {
            out.push({ id: 'tasks', section: 'tasks', label: { fr: 'Réserves', ar: 'Réserves' }, words: ['reserve', 'reserves', 'ريزيرف', 'tache', 'taches', 'مهمه'], ops: ['list', 'count', 'group'], group: 'status', dash: true,
              fields: [F('num', 'N°', 'رقم', 'number'), F('title', 'Titre', 'العنوان'), F('status', 'Statut', 'الحالة', 'status'), F('zone', 'Zone', 'الزون'), F('niv', 'Niveau', 'المستوى'), F('category', 'Catégorie', 'الفئة'), F('assignee', 'Assigné', 'المكلف'), F('due', 'Échéance', 'الأجل', 'date')] });
            out.push({ id: 'alerts', section: 'tasks', label: { fr: 'Alertes', ar: 'التنبيهات' }, words: ['alerte', 'alertes', 'alert', 'تنبيه', 'تنبيهات', 'انذار', 'retard', 'تاخير'], ops: ['list', 'count', 'group'], group: 'source', dash: true,
              fields: [F('source', 'Source', 'المصدر'), F('title', 'Objet', 'الموضوع'), F('zone', 'Zone', 'الزون'), F('niv', 'Niveau', 'المستوى'), F('due', 'Échéance', 'الأجل', 'date')] });
          }
          if (sectionOk('reception')) {
            out.push({ id: 'receptions', section: 'reception', label: { fr: 'Réceptions', ar: 'الاستلامات' }, words: ['reception', 'receptions', 'استلام', 'ريسبسيون', 'controle', 'qualite', 'جوده', 'قاليتي'], ops: ['list', 'count', 'group'], group: 'status', dash: true,
              fields: [F('date', 'Date', 'التاريخ', 'date'), F('zone', 'Zone', 'الزون'), F('niv', 'Niveau', 'المستوى'), F('element', 'Élément', 'العنصر'), F('status', 'Statut', 'الحالة', 'status')] });
          }
          return out;
        },
        async rows(id, ctx, o) {
          const pid = (o && o.projectId) || ctx.projectId; if (!pid || !(await projectOk(pid))) return [];
          const D = db(), live = async s => ((await D.byProject(s, pid)) || []).filter(x => !x.deleted), isLate = g('isLate');
          const proj = base && base.projectOf ? await base.projectOf(pid) : null;
          if (id === 'tasks' || id === 'alerts') {
            if (!sectionOk('tasks')) return [];
            const tasks = await live('tasks'); const rows = tasks.map(t => ({ id: t.id, num: t.num || '', title: t.title || (t.num ? 'Réserve #' + t.num : '—'), status: t.status || '', zone: t.zone || '', niv: t.niv || '', category: t.category || '', assignee: t.assignee || '', due: t.due || '', late: typeof isLate === 'function' ? !!isLate(t) : false, _open: { kind: 'task', rid: String(t.id), projectId: pid } }));
            if (id === 'tasks') return rows;
            const alerts = rows.filter(r => r.late).map(r => ({ source: 'Réserve en retard', title: r.title, zone: r.zone, niv: r.niv, due: r.due, _open: r._open }));
            if (sectionOk('progress') && typeof g('avData') === 'function') { try { const { locaux } = await g('avData')(proj); for (const l of locaux) for (const [lotId, r] of Object.entries(l.lots || {})) if (g('avStatus')(r) === 'late') alerts.push({ source: 'Avancement en retard', title: l.name || l.id, zone: '', niv: '', due: r.due || '' }); } catch (e) { /* données d'avancement indisponibles */ } }
            return alerts;
          }
          if (id === 'receptions') {
            if (!sectionOk('reception')) return [];
            const out = []; for (const d of await live('receptions')) for (const r of d.rows || []) out.push({ date: d.date, zone: r.zone || '', niv: r.niv || '', element: r.element || '', status: r.status || '', _open: { kind: 'reception', rid: String(d.id), projectId: pid } });
            return out;
          }
          if ((id === 'locaux' || id === 'zone_owners') && sectionOk('progress') && proj && typeof g('avData') === 'function') {
            const { locaux, nivs } = await g('avData')(proj), zoneOf = n => (typeof g('avZoneOf') === 'function' ? g('avZoneOf')(proj, n) : (n && n.zone) || ''), nivById = new Map(nivs.map(n => [n.id, n]));
            const lots = typeof g('avLots') === 'function' ? g('avLots')(proj) : [], pct = g('avPct'), st = g('avStatus');
            const rows = [];
            for (const l of locaux) { const n = nivById.get(l.nivId) || {}; const zone = zoneOf(n); const perLot = Object.entries(l.lots || {}); const vals = perLot.map(([k, r]) => +pct(r)); rows.push({ id: l.id, name: l.name || '', zone, niv: n.name || '', lot: perLot.map(([k]) => (lots.find(x => x.id === k) || {}).name || k).join(', '), status: perLot.length ? st(perLot[0][1]) : '', pct: vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 0, lotIds: perLot.map(([k]) => k) }); }
            if (id === 'locaux') return rows.map(({ lotIds, ...r }) => r);
            const teams = typeof g('avTeams') === 'function' ? g('avTeams')(proj) : [], out = [];
            const zones = [...new Set(rows.map(r => r.zone))];
            for (const z of zones) for (const t of teams) if (t.lot && rows.some(r => r.zone === z && r.lotIds.includes(t.lot))) out.push({ zone: z, team: t.name || '', resp: t.resp || '', lot: (lots.find(x => x.id === t.lot) || {}).name || '' });
            return out;
          }
          return [];
        },
      },

      tasks: {
        async get(pid, id) { if (!sectionOk('tasks') || !(await projectOk(pid))) return null; const t = await db().get('tasks', id); return t && !t.deleted && t.projectId === pid ? { id: t.id, title: t.title || (t.num ? 'Réserve #' + t.num : '—'), status: t.status } : null; },
        async setStatus(pid, id, status) {
          if (!sectionOk('tasks') || !(await projectOk(pid))) return { ok: false };
          const D = db(), t = await D.get('tasks', id); if (!t || t.deleted || t.projectId !== pid) return { ok: false, notFound: true };
          if (t.status === status) return { ok: true, unchanged: true };
          const previous = { status: t.status, liftedAt: t.liftedAt == null ? null : t.liftedAt };
          t.status = status; t.liftedAt = status === 'done' ? new Date().toISOString().slice(0, 10) : null;   // même effet que « Levée » / « Rouvrir » dans Anomalies
          await D.put('tasks', t); return { ok: true, previous };
        },
        async restore(pid, id, previous) {
          if (!(await projectOk(pid))) return { ok: false };
          const D = db(), t = await D.get('tasks', id); if (!t || t.deleted) return { ok: false };
          t.status = previous.status; t.liftedAt = previous.liftedAt; await D.put('tasks', t); return { ok: true };
        },
      },

      plans: {
        async findFolder(pid, name) { const n = fold(name); const f = ((await db().byProject('folders', pid)) || []).find(x => !x.deleted && !x.parentId && fold(x.name) === n); return f ? { id: f.id, name: f.name } : null; },
        async createFolder(pid, name) { if (!(await projectOk(pid))) return { ok: false }; const f = await db().put('folders', { projectId: pid, name: String(name).trim(), parentId: null }); return { ok: true, id: f.id }; },
        async getFolder(id) { const f = await db().get('folders', id); return f && !f.deleted ? f : null; },
        async deleteFolderIfEmpty(id) {
          const D = db(), f = await D.get('folders', id); if (!f) return { ok: true, nothing: true };
          const plans = ((await D.byProject('plans', f.projectId)) || []).filter(p => !p.deleted && p.folderId === id), kids = ((await D.byProject('folders', f.projectId)) || []).filter(x => !x.deleted && x.parentId === id);
          if (plans.length || kids.length) return { ok: false, reason: 'not_empty' };
          await D.del('folders', id); return { ok: true };
        },
      },

      // ---- données pour l'affichage riche (Generative UI) : métadonnées réelles, filtrées par les droits de l'utilisateur
      present: {
        async build(topic, o, ctx) {
          const D = db(), pid = (o && o.projectId) || ctx.projectId; if (!pid || !(await projectOk(pid))) return { ok: false };
          const live = async s => ((await D.byProject(s, pid)) || []).filter(x => !x.deleted);
          const isLate = g('isLate'), iso = ms => { try { return new Date(ms).toISOString().slice(0, 10); } catch (e) { return null; } };
          if (topic === 'tasks' || topic === 'timeline') {
            if (!sectionOk('tasks')) return { ok: false, reason: 'section' };
            const tasks = await live('tasks'); const today = (o && o.today) || iso(Date.now());
            if (topic === 'tasks') return { ok: true, data: { tasks: tasks.map(t => ({ id: t.id, title: t.title || (t.num ? 'Réserve #' + t.num : '—'), status: t.status, due: t.due || '', assignee: t.assignee || '', late: typeof isLate === 'function' ? !!isLate(t) : false })) } };
            const items = tasks.filter(t => t.due).map(t => { const end = t.due, start = (iso(t.createdAt) && iso(t.createdAt) <= end) ? iso(t.createdAt) : end; const late = typeof isLate === 'function' && isLate(t); return { id: t.id, label: t.title || ('Réserve #' + (t.num || '')), start, end, status: t.status === 'done' ? 'done' : late ? 'late' : t.status === 'progress' ? 'doing' : 'todo', group: t.assignee || '', open: { kind: 'task', rid: String(t.id), projectId: pid } }; });
            return { ok: items.length > 0, data: { items, today } };
          }
          if (topic === 'plans') {
            if (!sectionOk('plans')) return { ok: false, reason: 'section' };
            const folders = await live('folders'), plans = await live('plans'), byId = new Map(folders.map(f => [f.id, f]));
            return { ok: true, data: { folders: folders.map(f => ({ id: f.id, name: f.name, parentId: f.parentId || null, plans: plans.filter(p => p.folderId === f.id).length })), plans: plans.map(p => ({ id: p.id, name: p.name || p.title || '—', folder: (byId.get(p.folderId) || {}).name || '' })) } };
          }
          if (topic === 'receptions') {
            if (!sectionOk('reception')) return { ok: false, reason: 'section' };
            const days = (await live('receptions')).filter(d => kindOfDay(d) === 'Ferraillage'); const rows = [];
            days.forEach(d => (d.rows || []).forEach(r => { if (r.element) rows.push({ dayId: d.id, date: d.date, niv: r.niv, element: r.element, zone: r.zone, status: r.status }); }));
            return { ok: rows.length > 0, data: { rows } };
          }
          if (topic === 'team') {
            if (!sectionOk('org') && !sectionOk('team')) return { ok: false, reason: 'section' };
            const P = await D.get('projects', pid), team = (P && P.team) || [];
            if (team.length) {
              const ids = new Set(team.map(m => m.id)), parent = g('memParent');
              const nodes = team.map(m => { let par = null; try { par = typeof parent === 'function' ? (parent(team, m) || {}).id : (m.parent && m.parent !== '__none' ? m.parent : null); } catch (e) { par = m.parent || null; } return { id: String(m.id), parentId: par && ids.has(par) && par !== m.id ? String(par) : null, label: m.name || '—', sub: m.role || '', badge: m.service ? String(m.service).slice(0, 14) : undefined }; });
              return { ok: true, data: { nodes, title: P.name || '' } };
            }
            const T = team_(); const members = ((T && T.members && T.members()) || []).map(m => ({ name: m.name || m.email || '—', role: m.role || '—' }));
            return { ok: members.length > 0, data: { members, company: ((T && T.company && T.company()) || {}).name || '' } };
          }
          if (topic === 'overview') {
            const k = {}, P = await D.get('projects', pid);
            if (sectionOk('tasks')) { const t = await live('tasks'); k.tasksOpen = t.filter(x => x.status === 'open' || x.status === 'progress').length; k.tasksLate = typeof isLate === 'function' ? t.filter(x => isLate(x)).length : 0; }
            if (sectionOk('plans')) k.plans = (await live('plans')).length;
            if (sectionOk('reports')) k.reports = (await live('reports')).length;
            if (sectionOk('forms')) k.forms = (await live('forms')).length;
            if (sectionOk('reception')) k.receptionsPending = (await live('receptions')).filter(d => kindOfDay(d) === 'Ferraillage').reduce((n, d) => n + (d.rows || []).filter(r => r.element && r.status !== 'ok' && r.status !== 'reserve').length, 0);
            return { ok: Object.keys(k).length > 0, data: { counts: k, projectName: P ? P.name : '' } };
          }
          if (topic === 'document') {
            const store = { plan: 'plans', form: 'forms', report: 'reports' }[o.kind]; if (!store || !sectionOk(store === 'plans' ? 'plans' : store)) return { ok: false };
            const rec = await D.get(store, o.rid); if (!rec || rec.projectId !== pid) return { ok: false };
            const f = rec.fileId ? await D.get('files', rec.fileId) : null;
            return { ok: true, data: { title: rec.name || rec.title || '', mime: (f && f.mime) || '', resource: { kind: o.kind, rid: String(o.rid), projectId: pid } } };
          }
          return { ok: false };
        },
        /** fichier local (blob) d'un plan/PV : URL d'objet temporaire, libérée à la fermeture ; jamais de réseau */
        async fileUrl(res, ctx) {
          try {
            const store = { plan: 'plans', form: 'forms', report: 'reports' }[res.kind]; if (!store) return null;
            const pid = res.projectId || ctx.projectId; if (!(await projectOk(pid)) || !sectionOk(store)) return null;
            const rec = await db().get(store, res.rid); if (!rec || rec.projectId !== pid || !rec.fileId) return null;
            const f = await db().get('files', rec.fileId); if (!f || !f.blob || f.projectId !== pid) return null;
            const url = root.URL.createObjectURL(f.blob); return { url, mime: f.mime || (f.blob && f.blob.type) || '', name: f.name || '', release: () => { try { root.URL.revokeObjectURL(url); } catch (e) { /* ignore */ } } };
          } catch (e) { return null; }
        },
      },

      // ---- audit local par utilisateur (anneau de 200 entrées, sans contenu métier détaillé)
      audit(rec) {
        const st = storage(); if (!st) return;
        const key = 'siteteam.ai.audit.' + (rec.userId || 'anon');
        let a = []; try { a = JSON.parse(st.getItem(key) || '[]'); } catch (e) { a = []; }
        a.push({ t: rec.t, action: rec.action, status: rec.status, planId: rec.planId, projectId: rec.projectId, source: rec.source, detail: rec.detail });
        try { st.setItem(key, JSON.stringify(a.slice(-200))); } catch (e) { /* quota */ }
      },
      readAudit(userId) { const st = storage(); try { return JSON.parse((st && st.getItem('siteteam.ai.audit.' + (userId || 'anon'))) || '[]'); } catch (e) { return []; } },
    };
    return host;
  }
  return { registerProvider, DOC_CAT_LABELS, createAgentHost };
});
