/* SiteTeam AI : adaptateur applicatif (hôte du moteur ai-core.js) + panneau Crystal Cyan + voix.
 *
 * - createAppHost(env) : relie le moteur aux services EXISTANTS (Team pour les droits, App/openProject/renderSection pour la
 *   navigation officielle, DB pour la lecture locale). Aucun second système de navigation, aucune nouvelle collection.
 * - mount() : bouton flottant + panneau (plein écran sur téléphone, tiroir sur grand écran). Le header historique n'est pas touché.
 * - Voix : plugin natif Capacitor si présent (APK dédié), sinon Web Speech si le navigateur l'offre, sinon micro du clavier.
 *   SiteTeam n'enregistre ni ne stocke aucun audio.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SiteTeamAIUI = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  const L = (fr, ar, en) => ({ fr, ar, en });
  const LABELS = {
    plans: L('Plans', 'Plans', 'Plans'), tracking: L('Suivi technique', 'Suivi technique', 'Technical follow-up'), pouring: L('Bétonnage', 'Bétonnage', 'Concrete pouring'),
    bim: L('Maquette 3D', 'Maquette 3D', '3D model'), models3d: L('Modèles 3D', 'Modèles 3D', '3D models'), quality: L('Service Qualité', 'Service Qualité', 'Quality service'),
    planning: L('Planning', 'Planning', 'Schedule'), tasks: L('Réserves / Tâches', 'Réserves / Tâches', 'Tasks'), photos: L('Photos', 'Photos', 'Photos'),
    reports: L('Rapports journaliers', 'Rapports journaliers', 'Daily reports'), forms: L('PV & contrôles', 'PV & contrôles', 'Forms'), labo: L('Laboratoire', 'Laboratoire', 'Laboratory'),
    hse: L('HSE', 'HSE', 'HSE'), rfi: L('RFI', 'RFI', 'RFI'), visa: L('Visas', 'Visas', 'Visas'), finance: L('Financier', 'Financier', 'Finance'),
    calc: L('Calculs & Topo', 'Calculs & Topo', 'Calculations'), meetings: L('Réunions', 'Réunions', 'Meetings'), attendance: L('Pointage', 'Pointage', 'Attendance'),
    tce: L('TCE', 'TCE', 'TCE'), progress: L('Avancement', 'Avancement', 'Progress'), dashboard: L('Tableau de bord', 'Tableau de bord', 'Dashboard'),
    clauses: L('Clauses techniques', 'Clauses techniques', 'Technical clauses'), library: L('Bibliothèque / Fichiers', 'Bibliothèque / Fichiers', 'Library / Files'),
    docs: L('Documentation & archives', 'Documentation & archives', 'Documentation'), alerts: L('Alertes', 'Alertes', 'Alerts'), due: L('Échéances', 'Échéances', 'Deadlines'),
    anomalies: L('Anomalies', 'Anomalies', 'Anomalies'), tools: L('Outils du projet', 'Outils du projet', 'Project tools'), home: L('Accueil (mes projets)', 'Accueil (mes projets)', 'Home (my projects)'),
  };
  const OTHER_LABELS = {
    open_project: L('Ouvrir un projet', 'فتح مشروع', 'Open a project'), summary: L('Résumé du projet', 'ملخص المشروع', 'Project summary'),
    count_tasks: L('Réserves', 'Réserves', 'Tasks'), count_plans: L('Plans', 'Plans', 'Plans'), search_docs: L('Recherche', 'بحث', 'Search'),
    isolate_bim: L('Isolation 3D', 'عزل فـ 3D', '3D isolation'), get_responsible: L('Responsable', 'المسؤول', 'Responsible'), prepare_change: L('Modification', 'تعديل', 'Change'),
    open_result: L('Résultat', 'نتيجة', 'Result'),
  };
  const labelOf = (def, lang) => { const t = def && (LABELS[def.target] || OTHER_LABELS[def.id]); return t ? (t[lang] || t.fr) : (def ? def.id : ''); };
  const RESULT_SECTION = { plan: 'plans', folder: 'plans', task: 'tasks', form: 'forms', report: 'reports' };
  const RESULT_LABEL = { plan: L('Plan', 'Plan', 'Plan'), folder: L('Dossier', 'Dossier', 'Folder'), task: L('Réserve', 'Réserve', 'Task'), form: L('PV / contrôle', 'PV / contrôle', 'Form'), report: L('Rapport', 'Rapport', 'Report') };
  const QUALITY_FALLBACK = { quality360: ['quality360', 'ptools'] };

  // ---------------------------------------------------------------------------------------------------------------
  // Hôte applicatif
  // ---------------------------------------------------------------------------------------------------------------
  function createAppHost(env) {
    const E = env || {};
    // Les `const` de script de l'application (Team, App, DB, SECTIONS…) ne sont PAS des propriétés de window : on les lit par un
    // <script> inline (même mécanisme que le chargeur de l'application), puis on garde la référence trouvée.
    const lex = {};
    const lexical = name => {
      if (lex[name] !== undefined) return lex[name];
      const d = root.document; if (!d || !d.createElement) return undefined;
      try {
        const sc = d.createElement('script'); root.__stAiLex = undefined;
        sc.text = 'try{window.__stAiLex=(typeof ' + name + "!=='undefined')?" + name + ':undefined}catch(e){}';
        (d.head || d.documentElement).appendChild(sc); sc.remove();
        const v = root.__stAiLex; root.__stAiLex = undefined;
        if (v !== undefined) lex[name] = v; return v;
      } catch (e) { return undefined; }
    };
    const g = name => (E[name] !== undefined ? E[name] : (root[name] !== undefined ? root[name] : lexical(name)));
    const fold = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

    const team = () => g('Team'), app = () => g('App'), db = () => g('DB');
    const sections = () => g('SECTIONS') || {};
    const sectionAllowed = (section) => {
      const S = sections()[section], on = g('sectionOn');
      if (!S) return false;
      try { if (typeof on === 'function' && !on(section)) return false; } catch (e) { return false; }
      try { if (!team().canSection(section)) return false; } catch (e) { return false; }
      try { if (S.available && S.available() === false) return false; } catch (e) { return false; }
      return true;
    };
    const firstAllowed = (section) => (QUALITY_FALLBACK[section] || [section]).find(sectionAllowed) || null;

    async function projectOf(id) {
      if (!id) return null;
      const p = await db().get('projects', id);
      if (!p || p.deleted) return null;
      try { if (!team().canProject(p.id)) return null; } catch (e) { return null; }
      return p;
    }
    async function topFolderId(pid, folderId) {
      const all = await db().byProject('folders', pid), by = new Map(all.map(f => [f.id, f]));
      let cur = by.get(folderId), guard = 0;
      while (cur && cur.parentId && by.has(cur.parentId) && guard++ < 20) cur = by.get(cur.parentId);
      return cur ? cur.id : null;
    }
    const visible = () => { try { const d = root.document; return !d || !d.querySelector('.tm-login, .st-onb, .st-gate, .lock-page'); } catch (e) { return true; } };

    const host = {
      label: labelOf,

      context() {
        const T = team(), A = app();
        let ready = false, cid = null, uid = null, role = null;
        try { ready = !!T.ready(); cid = T.cid(); uid = T.uid(); role = (T.me() || {}).role || null; } catch (e) { ready = false; }
        return { ready: ready && !!uid && visible(), cid, uid, role, projectId: A && A.project ? A.project.id : null, projectName: A && A.project ? A.project.name : null, section: A ? A.section : null };
      },

      async listProjects() {
        const T = team(), all = (await db().all('projects')) || [];
        return all.filter(p => p && !p.deleted && (() => { try { return T.canProject(p.id); } catch (e) { return false; } })())
          .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).map(p => ({ id: p.id, name: p.name || '—' }));
      },

      async listLevels(pid) {
        if (!pid || !(await projectOf(pid))) return [];
        return ((await db().byProject('folders', pid)) || []).filter(f => !f.deleted).map(f => ({ id: f.id, name: f.name || '', parentId: f.parentId || null }));
      },

      suggest(def, ctx) { return host.authorizeSync(def, ctx); },
      authorizeSync(def, ctx) {
        if (!ctx || !ctx.ready) return false;
        if (def.section === undefined || def.section === null) return true;
        return !!firstAllowed(def.section);
      },

      async authorize(def, args, ctx) {
        if (!ctx || !ctx.ready || !ctx.uid) return { ok: false, reason: 'session' };
        const T = team();
        if (def.id === 'open_project') return (await projectOf(args.projectId)) ? { ok: true } : { ok: false, reason: 'project' };
        if (def.id === 'open_result') {
          const pid = args.projectId || ctx.projectId;
          if (!(await projectOf(pid))) return { ok: false, reason: 'project' };
          const sec = RESULT_SECTION[args.resultType];
          return sec && sectionAllowed(sec) ? { ok: true } : { ok: false, reason: 'section' };
        }
        if (def.needsProject || def.kind === 'read' || def.kind === 'search') {
          const pid = args.projectId || ctx.projectId;
          if (!pid) return { ok: false, reason: 'project' };
          if (!(await projectOf(pid))) return { ok: false, reason: 'project' };
        }
        if (def.section) {
          if (!firstAllowed(def.section)) return { ok: false, reason: 'section' };
        } else if (def.target === 'home') { try { if (!T.ready()) return { ok: false, reason: 'session' }; } catch (e) { return { ok: false, reason: 'session' }; } }
        if (def.id === 'search_docs' || def.id === 'summary') { /* filtré par section dans run */ }
        return { ok: true };
      },

      async run(def, args, ctx, lang) {
        const A = app();
        const pid = args.projectId || ctx.projectId;
        const homeShown = () => { try { return !!root.document.querySelector('.home2'); } catch (e) { return true; } };

        async function go(section, setup) {
          const target = firstAllowed(section);
          if (!target) return { status: 'denied' };
          const P = await projectOf(pid);
          if (!P) return { status: 'denied', reason: 'project' };
          if (setup) await setup(target);
          A.search = '';
          if (!A.project || A.project.id !== P.id) await g('openProject')(P, target);
          else { A.section = target; await g('renderSection')(); }
          // succès annoncé seulement si l'application est vraiment sur la page demandée
          if (A.project && A.project.id === P.id && A.section === target) return { status: 'success', destination: target, entityIds: [P.id], source: 'app' };
          return { status: 'unsupported', reason: 'navigation_failed' };
        }
        const done = (r, text) => ({ ...r, text: r.status === 'success' ? text : '' });
        const projLabel = async () => { const P = await projectOf(pid); return P ? P.name : ''; };

        // ----- navigation vers une page existante
        if (def.kind === 'navigation' && def.target === 'home') {
          await g('renderHome')();
          return homeShown() ? { status: 'success', destination: 'home', text: T_(lang, 'opened', labelOf(def, lang)), source: 'app' } : { status: 'unsupported', reason: 'navigation_failed' };
        }
        if (def.id === 'open_project') {
          const P = await projectOf(args.projectId);
          if (!P) return { status: 'not_found' };
          await g('openProject')(P, 'ptools');
          return A.project && A.project.id === P.id ? { status: 'success', destination: 'ptools', entityIds: [P.id], text: T_(lang, 'opened', P.name), source: 'app' } : { status: 'unsupported', reason: 'navigation_failed' };
        }
        if (def.id === 'open_result') {
          const section = RESULT_SECTION[args.resultType];
          const res = await go(section, async () => {
            if (args.resultType === 'plan') { const pl = await db().get('plans', args.resultId); if (pl && pl.projectId === pid && pl.folderId) { const top = await topFolderId(pid, pl.folderId); if (top) A.planLevel = top; } }
            if (args.resultType === 'folder') { const top = await topFolderId(pid, args.resultId); if (top) A.planLevel = top; }
            if (args.resultType === 'task') { const t = await db().get('tasks', args.resultId); if (t && t.projectId === pid) A.search = ''; A.taskFilter = 'all'; }
          });
          return done(res, T_(lang, 'opened', (RESULT_LABEL[args.resultType] || LABELS.plans)[lang] || ''));
        }
        if (def.kind === 'navigation' && def.section) {
          const filterable = def.section === 'tasks' && (args.status === 'late' || args.status === 'open' || args.status === 'all');
          let top = null;
          if (def.target === 'plans' && args.folderId) {           // le dossier doit appartenir au projet visé (jamais d'identifiant pris tel quel)
            top = await topFolderId(pid, args.folderId);
            if (!top) return { status: 'not_found', text: T_(lang, 'notFound', 'niveau') };
          }
          const res = await go(def.section, async () => {
            if (def.section === 'tasks') A.taskFilter = filterable ? args.status : 'all';
            if (top) A.planLevel = top;
          });
          const filtersApplied = !args.status || filterable;
          const label = labelOf(def, lang);
          if (res.status !== 'success') return res;
          return { ...res, filtersApplied, text: !filtersApplied ? T_(lang, 'openedFiltered', label) : T_(lang, 'opened', label, await projLabel()) };
        }

        // ----- lecture : chiffres réels du cache local, filtrés par les droits du poste
        if (def.id === 'count_tasks') {
          const tasks = ((await db().byProject('tasks', pid)) || []).filter(t => !t.deleted);
          const late = g('isLate'), st = args.status;
          const n = st === 'late' ? tasks.filter(t => late(t)).length : st === 'open' ? tasks.filter(t => t.status === 'open' || t.status === 'progress').length : tasks.length;
          const l = st === 'late' ? { fr: 'réserve(s) en retard', ar: 'reserves متأخرة', en: 'late task(s)' } : st === 'open' ? { fr: 'réserve(s) ouverte(s)', ar: 'reserves مفتوحة', en: 'open task(s)' } : { fr: 'réserve(s) au total', ar: 'reserves فالمجموع', en: 'task(s) in total' };
          return { status: 'success', source: 'local-cache', destination: 'tasks', entityIds: [pid], text: `${n} ${l[lang] || l.fr}\n${T_(lang, 'dataNote')}`, data: { count: n, status: st || 'all' },
            actions: [{ label: LABELS.tasks[lang] || LABELS.tasks.fr, command: { action: 'open_tasks', args: st ? { status: st } : {} } }] };
        }
        if (def.id === 'count_plans') {
          const n = ((await db().byProject('plans', pid)) || []).filter(p => !p.deleted).length;
          return { status: 'success', source: 'local-cache', destination: 'plans', entityIds: [pid], text: `${n} plan(s)\n${T_(lang, 'dataNote')}`, data: { count: n }, actions: [{ label: LABELS.plans[lang] || 'Plans', command: { action: 'open_plans', args: {} } }] };
        }
        if (def.id === 'summary') {
          const P = await projectOf(pid), parts = [], data = {};
          const can = s => sectionAllowed(s);
          if (can('tasks')) { const t = ((await db().byProject('tasks', pid)) || []).filter(x => !x.deleted), late = g('isLate'); data.tasksOpen = t.filter(x => x.status === 'open' || x.status === 'progress').length; data.tasksLate = t.filter(x => late(x)).length; parts.push(`${data.tasksOpen} réserves ouvertes (${data.tasksLate} en retard)`); }
          if (can('plans')) { data.plans = ((await db().byProject('plans', pid)) || []).filter(x => !x.deleted).length; parts.push(`${data.plans} plans`); }
          if (can('reports')) { data.reports = ((await db().byProject('reports', pid)) || []).filter(x => !x.deleted).length; parts.push(`${data.reports} rapports`); }
          if (can('forms')) { data.forms = ((await db().byProject('forms', pid)) || []).filter(x => !x.deleted).length; parts.push(`${data.forms} PV/contrôles`); }
          if (!parts.length) return { status: 'denied', reason: 'section' };
          return { status: 'success', source: 'local-cache', entityIds: [pid], text: `${T_(lang, 'summary', P ? P.name : '', parts.join(' · '))}\n${T_(lang, 'dataNote')}`, data };
        }

        // ----- recherche : plans, dossiers, réserves, PV, rapports (métadonnées seulement, jamais les blobs ni les fichiers)
        if (def.id === 'search_docs') {
          const q = fold(args.query || ''), words = q.split(/\s+/).filter(w => w.length >= 2);
          if (!words.length) return { status: 'not_found', text: T_(lang, 'noResults', args.query || '') };
          const specs = [['plans', 'plan', ['name', 'title']], ['folders', 'folder', ['name']], ['tasks', 'task', ['title', 'category', 'assignee']], ['forms', 'form', ['title', 'name', 'type']], ['reports', 'report', ['title', 'name', 'date']]];
          const out = [];
          for (const [store, type, fields] of specs) {
            if (!sectionAllowed(RESULT_SECTION[type])) continue;
            const rows = ((await db().byProject(store, pid)) || []).filter(r => !r.deleted);
            for (const r of rows) {
              const hay = fold(fields.map(f => r[f]).concat([r.num]).join(' '));
              if (words.every(w => hay.includes(w))) out.push({ type, id: r.id, title: String(r.name || r.title || r.type || r.date || '—').slice(0, 90), date: r.date || r.createdAt || r.updatedAt || null, num: r.num || null });
              if (out.length >= 40) break;
            }
          }
          const shown = out.slice(0, 6), P = await projectOf(pid);
          const results = shown.map(r => ({ type: r.type, id: r.id, title: r.title, source: `${(RESULT_LABEL[r.type] || {})[lang] || r.type}${r.num ? ' #' + r.num : ''} · ${P ? P.name : ''}`, date: typeof r.date === 'number' ? new Date(r.date).toISOString().slice(0, 10) : (r.date ? String(r.date).slice(0, 10) : null) }));
          if (!results.length) return { status: 'not_found', source: 'local-cache', text: T_(lang, 'noResults', args.query) };
          return { status: 'success', source: 'local-cache', entityIds: [pid], results, text: `${T_(lang, 'results', out.length, args.query)}\n${T_(lang, 'dataNote')}`,
            actions: results.map(r => ({ label: r.title, command: { action: 'open_result', args: { projectId: pid, resultType: r.type, resultId: r.id } } })) };
        }
        return { status: 'unsupported' };
      },
    };
    // accès en lecture aux services existants, réutilisés par la couche agent (ai-agent-host.js) : aucune seconde navigation
    host.g = g; host.sectionAllowed = sectionAllowed; host.firstAllowed = firstAllowed; host.projectOf = projectOf; host.topFolderId = topFolderId;
    return host;
  }
  let nodeAgentUI = null;
  try { if (typeof module === 'object' && typeof require === 'function') nodeAgentUI = require('./ai-agent-ui.js'); } catch (e) { nodeAgentUI = null; }
  let nodeCore = null;
  try { if (typeof module === 'object' && typeof require === 'function') nodeCore = require('./ai-core.js'); } catch (e) { nodeCore = null; }
  const TXTAPI = () => (nodeCore && nodeCore.T) || (root.SiteTeamAI && root.SiteTeamAI.T) || null;
  function T_(lang, k, ...a) { const t = TXTAPI(); return t ? t(lang, k, ...a) : k; }

  // ---------------------------------------------------------------------------------------------------------------
  // Réglages et historique (cloisonnés par utilisateur et organisation, effaçables)
  // ---------------------------------------------------------------------------------------------------------------
  const store = {
    get(k, d) { try { const v = root.localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { root.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* stockage indisponible : l'assistant reste utilisable sans historique */ } },
    del(k) { try { root.localStorage.removeItem(k); } catch (e) { } },
  };
  const SETTINGS_KEY = 'st.ai.settings';
  const DEFAULTS = { speak: false, voiceLang: 'ar-MA', autoSend: true, retentionDays: 7, conversation: false, voiceModel: 'base', voiceEngine: 'auto', voiceMode: 'tap' };
  const settings = () => ({ ...DEFAULTS, ...(store.get(SETTINGS_KEY, {}) || {}) });
  const histKey = ctx => `st.ai.h.${ctx.cid || '-'}.${ctx.uid || '-'}`;
  function loadHistory(ctx) {
    const days = settings().retentionDays, lim = days > 0 ? Date.now() - days * 864e5 : Infinity;
    const arr = (store.get(histKey(ctx), []) || []).filter(m => m && typeof m.x === 'string' && (days === 0 ? false : (m.ts || 0) >= lim));
    return arr.slice(-40);
  }
  function saveHistory(ctx, arr) { if (settings().retentionDays === 0) return store.del(histKey(ctx)); store.set(histKey(ctx), arr.slice(-40)); }

  // ---------------------------------------------------------------------------------------------------------------
  // Voix : natif (APK) → Web Speech → micro du clavier ; aucune capture ni conservation audio par SiteTeam
  // ---------------------------------------------------------------------------------------------------------------
  const voiceJS = () => { try { return root.SiteTeamVoiceJS ? root.SiteTeamVoiceJS.create() : null; } catch (e) { return null; } };
  /** Moteurs disponibles, dans l'ordre voulu : « auto » = Whisper local puis Android natif ; « whisper » ou « native » = le choix d'abord, l'autre en secours. */
  function voiceEngines(opts) {
    const o = opts || {}; let pref = o.pref; if (!pref) { try { pref = settings().voiceEngine; } catch (e) { } } pref = pref || 'auto';
    let local = null, system = null;
    try { const VJ = !o.skipLocal && voiceJS(); if (VJ && VJ.available()) local = { kind: 'local', voice: VJ }; } catch (e) { }       // micro + VAD + whisper.cpp du téléphone : sans Google, sans réseau
    try {
      // Capacitor 6 renvoie un proxy pour N'IMPORTE quel nom de plugin : il faut demander s'il est réellement installé (APK).
      const C = root.Capacitor, P = C && C.Plugins && C.Plugins.SpeechRecognition;
      const installed = C && typeof C.isPluginAvailable === 'function' ? C.isPluginAvailable('SpeechRecognition') === true : false;
      if (installed && P && typeof P.start === 'function') system = { kind: 'native', plugin: P };
    } catch (e) { }
    if (!system) { const R = root.SpeechRecognition || root.webkitSpeechRecognition; if (R) system = { kind: 'web', Recognition: R }; }
    return (pref === 'native' ? [system, local] : [local, system]).filter(Boolean);
  }
  function voiceEngine(opts) { return voiceEngines(opts)[0] || null; }
  const ENGINE_LABEL = { local: 'Whisper local', native: 'Android natif', web: 'reconnaissance du navigateur' };
  const TECH_MSG = {
    mic_silent: { fr: 'Le micro ne renvoie aucun signal (silence numérique).', ar: 'الميكرو ما كيعطي حتى إشارة (silence).', en: 'The microphone returns no signal (digital silence).' },
    mic_error: { fr: 'Impossible d\'ouvrir le micro.', ar: 'ما قدرتش نحل الميكرو.', en: 'Cannot open the microphone.' },
    mic_permission: { fr: 'Micro refusé : autorisez-le dans les réglages du téléphone.', ar: 'الميكرو مرفوض: فعّلو من إعدادات التيليفون.', en: 'Microphone denied: allow it in phone settings.' },
    engine_error: { fr: 'Le moteur Whisper a échoué.', ar: 'محرك Whisper فشل.', en: 'The Whisper engine failed.' },
    no_speech: { fr: 'Aucune parole détectée : parlez plus près du micro.', ar: 'ما تسمعات حتى كلمة: قرب من الميكرو.', en: 'No speech detected: speak closer to the microphone.' },
    empty_text: { fr: 'Le micro capte du son mais Whisper n\'a reconnu aucun texte.', ar: 'الميكرو كيسمع ولكن Whisper ما فهم حتى نص.', en: 'The microphone picks up sound but Whisper recognised no text.' },
  };
  const VOICE_ERRORS = {
    'not-allowed': { fr: 'Micro refusé. Autorisez le micro dans les réglages du téléphone, ou utilisez le micro du clavier.', ar: 'الميكرو مرفوض. فعّلو من إعدادات التيليفون، ولا استعمل ميكرو الكلافيي.', en: 'Microphone denied. Allow it in phone settings, or use the keyboard microphone.' },
    'service-not-allowed': { fr: 'Reconnaissance vocale non autorisée sur ce téléphone. Utilisez le micro du clavier.', ar: 'التعرف على الصوت ما مسموحش فهاد التيليفون. استعمل ميكرو الكلافيي.', en: 'Speech recognition is not allowed on this phone. Use the keyboard microphone.' },
    'network': { fr: 'La reconnaissance vocale du système a besoin du réseau. Réessayez en ligne ou écrivez.', ar: 'التعرف على الصوت كيحتاج الانترنيت. عاود فـ أونلاين ولا كتب.', en: 'System speech recognition needs the network. Retry online or type.' },
    'no-speech': { fr: 'Je n\'ai rien entendu. Réessayez plus près du micro.', ar: 'ما سمعت والو. قرب من الميكرو وعاود.', en: 'I heard nothing. Try again closer to the microphone.' },
    'language-not-supported': { fr: 'Cette langue n\'est pas prise en charge par la reconnaissance vocale du téléphone.', ar: 'هاد اللغة ما مدعومةش فالتعرف الصوتي ديال التيليفون.', en: 'This language is not supported by the phone\'s speech recognition.' },
    'aborted': { fr: '', ar: '', en: '' },
    'unavailable': { fr: 'Reconnaissance vocale indisponible dans cette version. Utilisez le micro du clavier (🎤 sur le clavier Android).', ar: 'التعرف على الصوت ما متوفرش فهاد النسخة. استعمل ميكرو الكلافيي (🎤 فـ كلافيي Android).', en: 'Voice recognition is unavailable in this build. Use the keyboard microphone.' },
  };

  // ---------------------------------------------------------------------------------------------------------------
  // Interface
  // ---------------------------------------------------------------------------------------------------------------
  function mount(opts = {}) {
    const doc = root.document;
    if (!doc || !doc.body || doc.getElementById('st-ai-fab')) return null;
    const AI = root.SiteTeamAI;
    if (!AI || !AI.createAssistant) return null;
    const host = opts.host || createAppHost(), assistant = AI.createAssistant(host);
    const el = (tag, cls, txt) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
    const svg = '<svg viewBox="0 0 128 128" aria-hidden="true" focusable="false"><defs><linearGradient id="aig" x2="1" y2="1"><stop stop-color="#163d53"/><stop offset="1" stop-color="#071d2b"/></linearGradient><linearGradient id="aic" x2="1" y2="1"><stop stop-color="#b5f7ff"/><stop offset="1" stop-color="#16a9df"/></linearGradient></defs><rect x="4" y="4" width="120" height="120" rx="30" fill="url(#aig)" stroke="#55d9f5" stroke-width="2"/><circle cx="64" cy="60" r="40" fill="none" stroke="#48d6ed" opacity=".4"/><rect x="53" y="32" width="22" height="46" rx="11" fill="url(#aic)"/><path d="M43 59v8a21 21 0 0 0 42 0v-8M64 88v12m-14 0h28" fill="none" stroke="#a5f3fc" stroke-width="5" stroke-linecap="round"/><path d="M23 49v20m9-28v36m64-28v20m9-12v5" stroke="#38bdf8" stroke-width="3" stroke-linecap="round"/></svg>';

    const fab = el('button', 'ai-fab'); fab.id = 'st-ai-fab'; fab.type = 'button'; fab.hidden = true; fab.setAttribute('aria-label', 'Assistant SiteTeam'); fab.innerHTML = svg;
    const panel = el('section', 'ai-panel'); panel.id = 'st-ai-panel'; panel.hidden = true; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true'); panel.setAttribute('aria-label', 'Assistant SiteTeam');
    const head = el('header', 'ai-head'), mark = el('span', 'ai-mark'); mark.innerHTML = svg;
    const titleBox = el('div', 'ai-title'); titleBox.append(el('strong', '', 'Assistant SiteTeam'), el('small', '', ''));
    const gear = el('button', 'ai-ib', '⚙'); gear.type = 'button'; gear.setAttribute('aria-label', 'Réglages');
    const closeB = el('button', 'ai-ib', '✕'); closeB.type = 'button'; closeB.setAttribute('aria-label', 'Fermer');
    head.append(mark, titleBox, gear, closeB);
    const status = el('div', 'ai-status'); status.setAttribute('role', 'status');
    const list = el('div', 'ai-list'); list.setAttribute('aria-live', 'polite');
    const chips = el('div', 'ai-chips');
    const vstate = el('div', 'ai-vstate'); vstate.hidden = true; vstate.setAttribute('role', 'status');
    const form = el('form', 'ai-form'); form.setAttribute('autocomplete', 'off');
    const input = el('input', 'ai-in'); input.type = 'text'; input.dir = 'auto'; input.enterKeyHint = 'send'; input.maxLength = 300; input.placeholder = 'Écrivez ou parlez… / كتب ولا هضر'; input.setAttribute('aria-label', 'Message');
    const mic = el('button', 'ai-ib ai-mic', '🎤'); mic.type = 'button'; mic.setAttribute('aria-label', 'Parler');
    const send = el('button', 'ai-ib ai-send', '➤'); send.type = 'submit'; send.setAttribute('aria-label', 'Envoyer');
    form.append(mic, input, send);
    const sheet = el('div', 'ai-sheet'); sheet.hidden = true;
    panel.append(head, status, list, chips, vstate, form, sheet);
    doc.body.append(fab, panel);

    let history = [], histCtx = null, unBack = null, listening = null, busy = false, voiceTurn = false, localVoice = null;
    const VSTATE = { listening: ['🎙', 'Je vous écoute…'], loading_model: ['⏳', 'Chargement du moteur vocal…'], transcribing: ['✍', 'Transcription…'], understanding: ['🧠', 'Je comprends…'], executing: ['⚙', 'J\'exécute…'], speaking: ['🔊', 'Je réponds…'] };
    function setVoice(st) {
      if (!st || st === 'idle' || !VSTATE[st]) { delete panel.dataset.voice; vstate.hidden = true; vstate.textContent = ''; mic.style.removeProperty('--lvl'); return; }
      panel.dataset.voice = st; vstate.hidden = false; vstate.textContent = ''; vstate.append(el('span', 'ai-vic', VSTATE[st][0]), el('span', '', VSTATE[st][1]));
    }

    const ctxNow = () => host.context();
    function setStatus() {
      const v = voiceEngine(), s = settings();
      const eng = v ? (v.kind === 'local' ? 'Voix : moteur local whisper (hors ligne, sans Google)' : v.kind === 'native' ? 'Voix : reconnaissance du système (natif)' : 'Voix : navigateur (le réseau peut être utilisé)') : 'Voix : micro du clavier uniquement';
      status.textContent = `Moteur : règles locales, sans cloud · ${eng}${s.speak ? ' · réponses vocales' : ''}${root.navigator && root.navigator.onLine === false ? ' · hors ligne' : ''}`;
      titleBox.lastChild.textContent = (host.context().projectName || 'Tous les projets');
    }
    function persist() { if (histCtx) saveHistory(histCtx, history); }
    function addMsg(role, text, extra = {}) {
      const m = { r: role, x: String(text || '').slice(0, 1500), ts: Date.now(), st: extra.status || null, src: extra.source || null };
      history.push(m); if (history.length > 40) history.shift();
      draw(m, extra); persist(); list.scrollTop = list.scrollHeight; return m;
    }
    function draw(m, extra = {}) {
      const b = el('div', 'ai-msg ' + (m.r === 'u' ? 'me' : 'bot') + (m.st && m.st !== 'success' ? ' st-' + m.st : ''));
      b.dir = 'auto';
      (m.x || '').split('\n').forEach((line, i) => { if (i) b.append(doc.createElement('br')); b.append(doc.createTextNode(line)); });   // texte seul : jamais de HTML interprété
      if (extra.results && extra.results.length) {
        const ul = el('ul', 'ai-res');
        for (const r of extra.results) {
          const li = el('li'), btn = el('button', 'ai-r'); btn.type = 'button';
          btn.append(el('b', '', r.title), el('small', '', `${r.source}${r.date ? ' · ' + r.date : ''}`));
          btn.onclick = () => runCommand({ action: 'open_result', args: { resultType: r.type, resultId: r.id } });
          li.append(btn); ul.append(li);
        }
        b.append(ul);
      }
      if (m.src && m.r === 'a') b.append(el('small', 'ai-src', m.src === 'local-cache' ? 'Source : données locales du téléphone' : ''));
      list.append(b);
    }
    function showChips(actions, lang) {
      chips.textContent = '';
      for (const a of (actions || []).slice(0, 8)) {
        const c = el('button', 'ai-chip', a.label); c.type = 'button';
        c.onclick = () => { if (a.command) runCommand(a.command, lang); };
        chips.append(c);
      }
      chips.hidden = !chips.childElementCount;
    }
    async function handle(promise, lang) {
      busy = true; panel.classList.add('busy'); const fromVoice = voiceTurn; voiceTurn = false;
      if (fromVoice) setVoice('understanding');
      let again = false;
      try {
        const r = await promise;
        if (!r || r.status === 'cancelled') return;
        if (fromVoice) setVoice('executing');
        if (!r.agent) { addMsg('a', r.text, { status: r.status, source: r.source, results: r.results }); showChips(r.results && r.results.length ? [] : r.actions, r.lang || lang); }
        else showChips([], r.lang || lang);
        const s0 = settings();
        if ((s0.speak || (fromVoice && s0.conversation)) && r.text) { if (fromVoice) setVoice('speaking'); await speakAndWait(r.text, r.lang || lang); }
        again = fromVoice && s0.conversation && !(r.status === 'success' && r.destination && r.source === 'app');
        if ((r.status === 'success' && r.destination && r.source === 'app') || r.closeAfter) setTimeout(() => close(), 450);   // la page demandée apparaît ; le fil reste disponible au prochain clic
      } catch (e) { addMsg('a', 'Erreur inattendue. Réessayez.', { status: 'unsupported' }); }
      finally {
        busy = false; panel.classList.remove('busy'); if (!listening) setVoice(null);
        if (again && !panel.hidden && !root.document.hidden) setTimeout(() => { if (!panel.hidden && !busy && !listening && settings().conversation) startListening(true); }, 250);   // conversation continue : seulement application active, panneau ouvert
      }
    }
    function runCommand(command, lang) { return handle(assistant.run(command, { lang: lang || 'fr' }), lang); }
    // agent v2 (compréhension libre, aperçu/confirmation, affichage riche) : branché seulement si l'hôte applicatif est complet ; sinon comportement historique
    let agentUI = null;
    try { const AGU = root.SiteTeamAgentUI || (nodeAgentUI && nodeAgentUI); if (AGU && opts.agent !== false) agentUI = AGU.create({ host, doc, el, list, addMsg, close: () => close(), storage: opts.storage, env: opts.agentEnv }); } catch (e) { agentUI = null; }
    const answer = (t) => agentUI ? agentUI.route(t, assistant).then(r => (r && r.assistant ? r.assistant : r)) : assistant.ask(t);
    form.onsubmit = (e) => {
      e.preventDefault();
      const t = input.value.trim(); if (!t || busy) return;
      input.value = ''; addMsg('u', t); chips.textContent = ''; chips.hidden = true;
      handle(answer(t), null);
    };

    // ---------- voix
    function speakAndWait(text, lang) {
      return new Promise(resolve => {
        let done = false; const end = () => { if (!done) { done = true; resolve(); } };
        const t = setTimeout(end, Math.min(9000, 1500 + String(text).length * 70));
        const VJ = voiceJS();
        if (VJ && VJ.available()) {
          VJ.onTts(st => { if (st === 'done') { clearTimeout(t); end(); } }).then(() => VJ.speak(text, lang)).then(r => { if (!r || !r.spoken) { clearTimeout(t); speak(text, lang); setTimeout(end, 600); } }).catch(() => { clearTimeout(t); speak(text, lang); setTimeout(end, 600); });
        } else { speak(text, lang); setTimeout(() => { clearTimeout(t); end(); }, Math.min(6000, 800 + String(text).length * 60)); }
      });
    }
    function speak(text, lang) {
      try {
        if (!root.speechSynthesis || !root.SpeechSynthesisUtterance) return;
        const u = new root.SpeechSynthesisUtterance(String(text).split('\n')[0].slice(0, 220)); u.lang = { ar: 'ar-SA', fr: 'fr-FR', en: 'en-US' }[lang] || 'fr-FR';
        root.speechSynthesis.cancel(); root.speechSynthesis.speak(u);
      } catch (e) { }
    }
    function voiceMsg(code) { const m = VOICE_ERRORS[code] || VOICE_ERRORS.unavailable, l = settings().voiceLang.startsWith('ar') ? 'ar' : settings().voiceLang.startsWith('en') ? 'en' : 'fr'; return m[l]; }
    function stopListening() { try { if (listening && listening.stop) listening.stop(); } catch (e) { } listening = null; mic.classList.remove('on'); mic.textContent = '🎤'; if (!busy) setVoice(null); }
    function fill(text, fromVoice) {
      if (fromVoice) voiceTurn = true;
      input.value = String(text || '').slice(0, 300); input.focus();
      if (settings().autoSend && input.value.trim()) form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new root.Event('submit', { cancelable: true }));
    }
    const WHISPER_LANG = { 'ar-MA': 'auto', 'fr-FR': 'fr', 'ar-SA': 'ar', 'en-US': 'en' };
    const voiceLangKey = () => settings().voiceLang.startsWith('ar') ? 'ar' : settings().voiceLang.startsWith('en') ? 'en' : 'fr';
    const techMsg = (ex) => (TECH_MSG[ex.kind] || TECH_MSG.empty_text)[voiceLangKey()] + (ex.lines.length ? '\n' + ex.lines.join('\n') : '');
    let pttHeld = false;
    /** Secours : passe au moteur suivant s'il en reste un ; false sinon (l'appelant affiche alors le détail de la panne). */
    async function fallbackTo(auto, tried, ptt, why) {
      if (!voiceEngines().some(e => !tried.includes(e.kind))) return false;
      const next = voiceEngines().find(e => !tried.includes(e.kind));
      addMsg('a', `${why}\n↪ Repli automatique : ${ENGINE_LABEL[next.kind]}.`, { status: 'clarify' });
      await startListening(auto, tried, ptt); return true;
    }
    /** Message vocal façon WhatsApp : dès la fin de l'enregistrement, une bulle « 🎤 0:07 » avec un compteur reste dans le fil pendant la
     *  transcription (qui continue même si le panneau est fermé), puis le texte compris la remplace et la commande est exécutée. */
    const mmss = ms => { const s = Math.max(0, Math.round((ms || 0) / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
    function startNote(audioMs) {
      const b = el('div', 'ai-msg me ai-note'); b.dir = 'auto';
      const head = el('span', 'ai-note-h', '🎤 ' + mmss(audioMs)), st = el('small', 'ai-note-st', '…'); b.append(head, doc.createTextNode(' '), st);
      list.append(b); list.scrollTop = list.scrollHeight;
      const t0 = Date.now(), tick = () => { st.textContent = (voiceLangKey() === 'ar' ? 'كنحول… ' : 'transcription… ') + Math.round((Date.now() - t0) / 1000) + ' s'; };
      tick(); const iv = setInterval(tick, 500);
      return {
        el: b,
        fail() { clearInterval(iv); if (b.parentNode) b.parentNode.removeChild(b); },
        /** true = la bulle porte le message et la commande part directement ; false = l'appelant remplit le champ de saisie. */
        done(text, decodeMs) {
          clearInterval(iv);
          if (!settings().autoSend || !text || busy) return false;
          b.textContent = ''; b.append(el('span', 'ai-note-h', '🎤 '), doc.createTextNode(text));
          if (decodeMs) b.append(doc.createElement('br'), el('small', 'ai-note-st', (voiceLangKey() === 'ar' ? 'تحول فـ ' : 'transcrit en ') + (decodeMs / 1000).toFixed(1).replace('.', ',') + ' s'));
          history.push({ r: 'u', x: String(text).slice(0, 300), ts: Date.now(), st: null, src: null }); if (history.length > 40) history.shift(); persist();
          chips.textContent = ''; chips.hidden = true; voiceTurn = true;
          handle(answer(String(text).slice(0, 300)), null);
          return true;
        },
      };
    }
    async function listenLocal(V, auto, tried, ptt) {
      tried = [...tried, 'local'];
      mic.classList.add('on'); mic.textContent = '■';
      let r, note = null;
      try {
        if (!(await V.ensureMic())) { stopListening(); addMsg('a', voiceMsg('not-allowed'), { status: 'unsupported' }); return; }
        const ms = await V.modelState();
        if (!ms.ready) {
          stopListening();
          if (ms.reason === 'no_native_lib') { if (await fallbackTo(auto, tried, ptt, 'Moteur Whisper indisponible sur ce téléphone' + (ms.error ? ' (' + String(ms.error).slice(0, 80) + ')' : '') + '.')) return; addMsg('a', 'Moteur Whisper indisponible' + (ms.error ? ' : ' + String(ms.error).slice(0, 100) : '') + '.', { status: 'unsupported' }); return; }
          if (await fallbackTo(auto, tried, ptt, 'Modèle vocal Whisper non téléchargé (Réglages ▸ Voix).')) return;
          addMsg('a', 'Pour parler sans Google, téléchargez d\'abord le modèle vocal (Réglages ▸ Voix).', { status: 'clarify' }); openSheet(true); return;
        }
        setVoice('listening');
        listening = { stop: () => { V.stop().catch(() => { }); } };
        if (ptt && !pttHeld) V.stop().catch(() => { });          // bouton relâché pendant l'initialisation
        r = await V.listen({ language: WHISPER_LANG[settings().voiceLang] || 'auto', model: ms.model, pushToTalk: !!ptt, onState: (st, e) => { setVoice(st); if (st === 'transcribing') note = startNote(e && e.audioMs); }, onLevel: lv => mic.style.setProperty('--lvl', String(lv)) });
      } catch (e) {
        if (note) note.fail(); stopListening(); const code = String(e && (e.message || e.code || e));
        if (/PERMISSION/.test(code)) { addMsg('a', voiceMsg('not-allowed'), { status: 'unsupported' }); return; }
        if (/NO_NATIVE_LIB/.test(code)) { if (await fallbackTo(auto, tried, ptt, 'Moteur Whisper indisponible : ' + code.slice(0, 120))) return; }
        const why = /MODEL_CORRUPT/.test(code) ? 'Modèle Whisper corrompu : ' + code.replace(/^.*MODEL_CORRUPT:?\s*/, '').slice(0, 160) : /MODEL_LOAD/.test(code) ? 'Chargement du modèle Whisper impossible : ' + code.replace(/^.*MODEL_LOAD_FAILED:?\s*/, '').slice(0, 160) : /MODEL/.test(code) ? 'Modèle Whisper absent. Réglages ▸ Voix.' : 'Erreur native de la dictée : ' + code.slice(0, 160);
        if (await fallbackTo(auto, tried, ptt, why)) return;
        addMsg('a', why, { status: 'unsupported' }); return;
      }
      stopListening();
      if (r.text) { if (note && note.done(r.text, r.decodeMs)) return; if (note) note.fail(); fill(r.text, true); return; }
      if (note) note.fail();
      const ex = V.explain(r);
      if (ex.kind === 'no_speech') { if (!auto) addMsg('a', techMsg(ex), { status: 'clarify' }); else setVoice(null); return; }   // l'utilisateur n'a pas parlé : pas de repli
      if (ex.kind === 'mic_permission') { addMsg('a', voiceMsg('not-allowed'), { status: 'unsupported' }); return; }
      if (await fallbackTo(auto, tried, ptt, techMsg(ex))) return;
      addMsg('a', techMsg(ex), { status: 'clarify' });
    }
    async function startListening(auto, tried = [], ptt = false) {
      if (listening) return stopListening();
      const list = voiceEngines().filter(e => !tried.includes(e.kind)), v = list[0], lang = settings().voiceLang;
      if (v && v.kind === 'local') return listenLocal(v.voice, auto, tried, ptt);
      if (!v) { const m = voiceMsg('unavailable'); if (m && !tried.length) addMsg('a', m, { status: 'unsupported' }); else if (tried.length) addMsg('a', 'Aucun moteur de secours disponible : écrivez, ou utilisez le micro du clavier (🎤 sur le clavier Android).', { status: 'unsupported' }); input.focus(); return; }
      tried = [...tried, v.kind];
      if (root.navigator && root.navigator.onLine === false && v.kind === 'web') { if (await fallbackTo(auto, tried, ptt, voiceMsg('network'))) return; addMsg('a', voiceMsg('network'), { status: 'offline' }); return; }
      mic.classList.add('on'); mic.textContent = '■';
      const failed = async (code) => { stopListening(); const m = voiceMsg(code); if (code === 'no-speech' || code === 'aborted') { if (m && code === 'no-speech') addMsg('a', m, { status: 'clarify' }); return; } if (await fallbackTo(auto, tried, ptt, m || ('Erreur de reconnaissance (' + code + ').'))) return; if (m) addMsg('a', m, { status: 'unsupported' }); };
      try {
        if (v.kind === 'native') {
          const P = v.plugin;
          try { const av = await P.available(); if (av && av.available === false) throw { error: 'service-not-allowed' }; } catch (e) { if (e && e.error) throw e; }
          const perm = await P.requestPermissions().catch(() => null);
          if (perm && perm.speechRecognition && perm.speechRecognition !== 'granted') throw { error: 'not-allowed' };
          listening = { stop: () => P.stop && P.stop() };
          if (ptt && !pttHeld) { try { P.stop && P.stop(); } catch (e) { } }
          const res = await P.start({ language: lang, maxResults: 3, prompt: 'SiteTeam', partialResults: false, popup: false });
          stopListening();
          const t = res && res.matches && res.matches[0]; if (t) fill(t); else await failed('no-speech');
        } else {
          const r = new v.Recognition(); r.lang = lang; r.continuous = !!ptt; r.interimResults = false; r.maxAlternatives = 1;
          listening = r; let got = '';
          r.onresult = e => { for (let i = e.resultIndex || 0; i < e.results.length; i++) { const t = e.results[i] && e.results[i][0] && e.results[i][0].transcript; if (t && e.results[i].isFinal !== false) got += (got ? ' ' : '') + t; } };
          r.onerror = e => { got = ''; failed(e.error); r.onend = null; };
          r.onend = () => { stopListening(); if (got) fill(got); };
          r.start();
          if (ptt && !pttHeld) { try { r.stop(); } catch (e) { } }
        }
      } catch (e) { await failed(e && (e.error || e.message) || 'unavailable'); }
    }
    // Deux modes d'écoute : « Appui » (un appui démarre, la dictée s'arrête seule au silence) et « Push-to-Talk » (on parle en maintenant le bouton).
    mic.onclick = () => { if (settings().voiceMode === 'ptt') return; startListening(false); };
    mic.onpointerdown = e => {
      if (settings().voiceMode !== 'ptt') return;
      e.preventDefault(); if (busy || listening) return;
      pttHeld = true; try { mic.setPointerCapture(e.pointerId); } catch (x) { }
      startListening(false, [], true);
    };
    const pttRelease = () => { if (!pttHeld) return; pttHeld = false; try { if (listening && listening.stop) listening.stop(); } catch (e) { } };
    mic.onpointerup = pttRelease; mic.onpointercancel = pttRelease;
    mic.oncontextmenu = e => { if (settings().voiceMode === 'ptt') e.preventDefault(); };

    // ---------- réglages
    function openSheet(focusVoice) {
      const s = settings(); sheet.textContent = '';
      const row = (label, control) => { const r = el('label', 'ai-row'); r.append(el('span', '', label), control); return r; };
      const sel = (opts, val, on) => { const x = el('select'); opts.forEach(([v, t]) => { const o = el('option', '', t); o.value = v; if (String(v) === String(val)) o.selected = true; x.append(o); }); x.onchange = () => on(x.value); return x; };
      const chk = (val, on) => { const x = el('input'); x.type = 'checkbox'; x.checked = !!val; x.onchange = () => on(x.checked); return x; };
      const save = patch => { store.set(SETTINGS_KEY, { ...settings(), ...patch }); setStatus(); };
      sheet.append(el('h3', '', 'Réglages de l\'assistant'),
        row('Langue de la voix', sel([['ar-MA', 'Darija (ar-MA)'], ['fr-FR', 'Français'], ['ar-SA', 'Arabe'], ['en-US', 'English']], s.voiceLang, v => save({ voiceLang: v }))),
        row('Moteur de reconnaissance', sel([['auto', 'Automatique (Whisper local puis Android)'], ['whisper', 'Whisper local d\'abord'], ['native', 'Android natif d\'abord']], s.voiceEngine, v => save({ voiceEngine: v }))),
        row('Mode du micro', sel([['tap', 'Appui (arrêt automatique)'], ['ptt', 'Push-to-Talk (maintenir pour parler)']], s.voiceMode, v => save({ voiceMode: v }))),
        row('Réponses vocales', chk(s.speak, v => save({ speak: v }))),
        row('Conversation vocale continue (application ouverte)', chk(s.conversation, v => { save({ conversation: v }); if (!v) { stopListening(); } })),
        row('Envoyer dès la fin de la dictée', chk(s.autoSend, v => save({ autoSend: v }))),
        row('Conserver l\'historique', sel([[0, 'Ne pas conserver'], [1, '1 jour'], [7, '7 jours'], [30, '30 jours']], s.retentionDays, v => { save({ retentionDays: +v }); if (+v === 0) { history = []; list.textContent = ''; const c = ctxNow(); if (c) store.del(histKey(c)); } else persist(); })));
      const clear = el('button', 'ai-btn', 'Effacer mon historique'); clear.type = 'button'; clear.onclick = () => { history = []; list.textContent = ''; const c = ctxNow(); if (c) store.del(histKey(c)); assistant.reset(); showChips([]); sheet.hidden = true; };
      const done = el('button', 'ai-btn pri', 'Fermer'); done.type = 'button'; done.onclick = () => { sheet.hidden = true; };
      sheet.append(clear, done, el('p', 'ai-note', 'SiteTeam n\'enregistre aucun audio. La reconnaissance vocale du téléphone (Google) peut envoyer le son à son service ; sans réseau, écrivez ou utilisez le micro du clavier. Les droits de votre compte s\'appliquent à chaque commande ; l\'assistant lit et ouvre, il ne modifie jamais vos données.'));
      voiceSection(sheet, row, el, focusVoice === true);
      agentSection(sheet, row);
      sheet.hidden = false;
    }
    gear.onclick = () => openSheet();

    // ---------- réglages ▸ Agent v2 : état réel, mémoire consentie, modèle local, journal d'audit
    function agentSection(box, row) {
      if (!agentUI) return;
      const h = el('h3', '', 'Agent intelligent (v2)'), out = el('div', 'ai-note', 'Chargement…');
      const refresh = async () => {
        try { const st = await agentUI.status(); const l = st.llm || {};
          out.textContent = `Index : ${st.indexed} ressource(s) autorisées · ${st.executed} action(s) exécutée(s) · journal : ${st.audit} entrée(s)\nModèle local (LLM) : ${l.state === 'ready' ? 'prêt (' + (l.model || '?') + ')' : 'non disponible — ' + (l.reason || 'aucun pont natif llama.cpp dans cet APK') + ' ; les règles et la recherche sémantique restent actives.'}`; }
        catch (e) { out.textContent = 'État indisponible.'; }
      };
      const chk = (val, on) => { const x = el('input'); x.type = 'checkbox'; x.checked = !!val; x.onchange = () => on(x.checked); return x; };
      const mem = row('Mémoire personnalisée (alias appris, sur ce téléphone)', chk(agentUI.memory.enabled, v => { agentUI.memory.setEnabled(v); refresh(); }));
      const llmc = row('Autoriser le modèle local à proposer des plans (jamais à agir seul)', chk(agentUI.llmConsent(), v => agentUI.setLlmConsent(v)));
      const bx = el('button', 'ai-btn', 'Exporter ma mémoire'); bx.type = 'button'; bx.onclick = () => { out.textContent = agentUI.memory.export().slice(0, 1500); };
      const bc = el('button', 'ai-btn', 'Effacer ma mémoire'); bc.type = 'button'; bc.onclick = () => { agentUI.memory.clear(); out.textContent = 'Mémoire effacée.'; };
      const ba = el('button', 'ai-btn', 'Journal des actions'); ba.type = 'button'; ba.onclick = () => { out.textContent = agentUI.exportAudit().slice(0, 1800); };
      const r2 = el('div', 'ai-btnrow'); r2.append(bx, bc, ba);
      box.append(h, mem, llmc, r2, out); refresh();
    }

    // ---------- réglages ▸ Voix : modèles locaux, test du micro, diagnostic
    function voiceSection(box, row, el0, focus) {
      const save = patch => { store.set(SETTINGS_KEY, { ...settings(), ...patch }); setStatus(); };
      const VJ = voiceJS(); const sec = el0('div', 'ai-vsec'); sec.append(el0('h3', '', 'Voix (moteur local whisper.cpp)'));
      if (!VJ || !VJ.available()) {
        sec.append(el0('p', 'ai-note', 'Le moteur vocal local n\'est pas présent dans cette version de l\'application (installez le dernier APK). La dictée utilise alors le micro du système, le navigateur ou le micro du clavier.'));
        box.append(sec); return;
      }
      const out = el0('pre', 'ai-diag'); out.textContent = 'Lecture de l\'état…';
      const refresh = async () => { try { out.textContent = (await VJ.diagnostics()).join('\n'); } catch (e) { out.textContent = 'Diagnostic impossible : ' + (e && e.message || e); } };
      const models = el0('div', 'ai-models');
      const drawModels = async () => {
        models.textContent = '';
        let st; try { st = await VJ.status(); } catch (e) { return; }
        for (const m of st.models || []) {
          const line = el0('div', 'ai-model'), bar = el0('i'), prog = el0('div', 'ai-prog'); prog.append(bar); prog.hidden = true;
          const b = el0('button', 'ai-btn' + (m.installed ? '' : ' pri'), m.installed ? 'Supprimer' : 'Télécharger'); b.type = 'button';
          line.append(el0('span', '', `${m.id} · ${m.sizeMB} Mo · ${m.label}`), b, prog);
          b.onclick = async () => {
            if (m.installed) { await VJ.deleteModel(m.id); await drawModels(); await refresh(); return; }
            b.disabled = true; b.textContent = 'Téléchargement…'; prog.hidden = false;
            try { await VJ.download(m.id, (d, t) => { bar.style.width = Math.min(100, Math.round(100 * d / Math.max(1, t))) + '%'; }); save({ voiceModel: m.id }); }
            catch (e) { out.textContent = 'Téléchargement échoué : ' + String(e && e.message || e).slice(0, 120) + '\nVérifiez le réseau (Wi-Fi conseillé) et réessayez.'; }
            await drawModels(); await refresh();
          };
          models.append(line);
        }
      };
      const meter = el0('div', 'ai-meter'), mbar = el0('i'); meter.append(mbar);
      const test = el0('button', 'ai-btn', 'Tester le micro (4 s)'); test.type = 'button';
      test.onclick = async () => {
        test.disabled = true;
        try { if (!(await VJ.ensureMic())) { out.textContent = voiceMsg('not-allowed'); return; } const r = await VJ.micTest((v) => { mbar.style.width = Math.round(v * 100) + '%'; }); out.textContent = `Test micro : ${r.reason === 'no_speech' ? 'aucune parole détectée (niveau de bruit ' + Math.round(r.noiseFloorDb) + ' dB)' : 'parole détectée, ' + r.audioMs + ' ms'}`; }
        catch (e) { out.textContent = 'Test micro impossible : ' + String(e && e.message || e).slice(0, 100); }
        finally { test.disabled = false; mbar.style.width = '0'; }
      };
      const trans = el0('button', 'ai-btn', 'Tester la transcription'); trans.type = 'button';
      trans.onclick = async () => {
        trans.disabled = true; out.textContent = 'Parlez maintenant…';
        try { if (!(await VJ.ensureMic())) { out.textContent = voiceMsg('not-allowed'); return; } const ms = await VJ.modelState(); if (!ms.ready) { out.textContent = 'Téléchargez d\'abord un modèle.'; return; }
          const r = await VJ.listen({ language: WHISPER_LANG[settings().voiceLang] || 'auto', model: ms.model, onLevel: v => { mbar.style.width = Math.round(v * 100) + '%'; } });
          const ex = VJ.explain(r); out.textContent = r.text ? `« ${r.text} »\n` + ex.lines.join('\n') : techMsg(ex); }
        catch (e) { out.textContent = 'Transcription impossible : ' + String(e && e.message || e).slice(0, 100); }
        finally { trans.disabled = false; mbar.style.width = '0'; }
      };
      const engT = el0('button', 'ai-btn', 'Vérifier le moteur (sans parler)'); engT.type = 'button';
      engT.onclick = async () => {
        engT.disabled = true; out.textContent = 'Vérification du modèle et du moteur…';
        try { const r = await VJ.whisperTest(); out.textContent = r.ok ? `Moteur OK : modèle ${r.model} (${r.sizeMB} Mo), chargé en ${r.loadMs} ms, test de décodage ${r.decodeMs} ms (code ${r.rc}).\n${r.system || ''}` : 'Moteur en échec : ' + (r.error || 'inconnu') + (r.model ? ` (modèle ${r.model})` : '') + (r.system ? '\n' + r.system : ''); }
        catch (e) { out.textContent = 'Vérification impossible : ' + String(e && e.message || e).slice(0, 160); }
        finally { engT.disabled = false; await refresh(); }
      };
      const ttsT = el0('button', 'ai-btn', 'Tester la voix (réponses vocales)'); ttsT.type = 'button';
      ttsT.onclick = async () => {
        ttsT.disabled = true;
        try { const lk = voiceLangKey(); const r = await VJ.speak(lk === 'ar' ? 'مرحبا، أنا مساعد سيت تيم' : lk === 'en' ? 'Hello, SiteTeam assistant is ready.' : 'Bonjour, l\'assistant SiteTeam est prêt.', lk);
          out.textContent = r && r.spoken ? `Voix OK (langue ${r.lang || lk}${r.fallback ? ', repli : la langue demandée n\'est pas installée sur le téléphone' : ''}).` : 'Synthèse vocale en échec : ' + ((r && (r.reason || r.error)) || 'inconnue') + '. Installez un moteur de synthèse vocale (Réglages Android ▸ Langue ▸ Synthèse vocale).'; }
        catch (e) { out.textContent = 'Voix impossible : ' + String(e && e.message || e).slice(0, 120); }
        finally { ttsT.disabled = false; await refresh(); }
      };
      const row2 = el0('div', 'ai-btnrow'); row2.append(test, trans, engT, ttsT);
      sec.append(models, meter, row2, out, el0('p', 'ai-note', 'Le modèle est téléchargé une fois (HTTPS, empreinte SHA-1 vérifiée) puis fonctionne sans réseau. Plus le modèle est grand, plus la darija est bien comprise, mais plus la transcription est lente.'));
      box.append(sec); drawModels(); refresh();
      if (focus) setTimeout(() => { try { sec.scrollIntoView(); } catch (e) { } }, 50);
    }

    // ---------- ouverture / fermeture / contexte
    function syncContext() {
      const c = ctxNow();
      // 1.0.374 : en production le micro n'existe que dans l'interface graphique (.qg-stage) ; hors de celle-ci il disparaît (demande du propriétaire)
      const gfx = !opts.graphicOnly || !!doc.querySelector('.qg-stage');
      if (!c.ready || !gfx) { if (!panel.hidden) close(); fab.hidden = true; return; }
      fab.hidden = false;
      const key = histKey(c);
      if (!histCtx || histKey(histCtx) !== key) {    // changement de compte / d'espace : on repart d'une conversation vide du bon utilisateur
        histCtx = { cid: c.cid, uid: c.uid }; assistant.reset(); if (agentUI) { agentUI.reset(); agentUI.destroyLive(); } history = loadHistory(histCtx); list.textContent = ''; history.forEach(m => draw(m, {})); chips.textContent = ''; chips.hidden = true;
        if (!panel.hidden) close();
      }
      setStatus();
    }
    function open() {
      syncContext(); if (fab.hidden) return;
      panel.hidden = false; panel.classList.add('open'); fab.classList.add('on'); sheet.hidden = true; setStatus();
      if (!history.length) { addMsg('a', 'السلام! كتب ولا هضر: «فتح plans» · «شحال reserves متأخرة» · «قلب على rapport labo».', { status: 'success' }); showChips([{ label: 'Plans', command: { action: 'open_plans', args: {} } }, { label: 'Suivi technique', command: { action: 'open_tracking', args: {} } }, { label: 'Réserves', command: { action: 'open_tasks', args: {} } }, { label: 'Résumé', command: { action: 'summary', args: {} } }], 'ar'); }
      list.scrollTop = list.scrollHeight;
      try { if (typeof root.pushBack === 'function') unBack = root.pushBack(() => close(true)); } catch (e) { }
      setTimeout(() => { try { input.focus({ preventScroll: true }); } catch (e) { } }, 60);
    }
    function close(fromBack) {
      stopListening(); try { root.speechSynthesis && root.speechSynthesis.cancel(); } catch (e) { }
      panel.hidden = true; panel.classList.remove('open'); fab.classList.remove('on');
      if (unBack && !fromBack) { try { unBack(); } catch (e) { } } unBack = null;
    }
    fab.onclick = () => (panel.hidden ? open() : close());
    closeB.onclick = () => close();
    doc.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) close(); });
    root.addEventListener && root.addEventListener('online', setStatus), root.addEventListener && root.addEventListener('offline', setStatus);
    // 1.0.371 : le bouton se range tout seul en bas, à l'endroit libre le plus bas (jamais sur un bouton, la barre du bas, le « + » de l'app ou le cadre du graphique)
    const BLOCK = 'button, a, input, select, textarea, summary, [role="button"], [role="menuitem"], .fab, .st-bnav, .qg-stage, .qg-radial, .plv';
    let placed = null;
    function place() {
      try {
        if (fab.hidden || !panel.hidden) return;
        const W = root.innerWidth || 360, H = root.innerHeight || 640, size = fab.offsetWidth || 48, side = 14;
        const safe = parseFloat(root.getComputedStyle(doc.documentElement).getPropertyValue('--safe-bottom')) || 0;
        const free = b => {
          const x0 = W - side - size, y0 = H - safe - b - size;
          for (const [dx, dy] of [[4, 4], [size - 4, 4], [4, size - 4], [size - 4, size - 4], [size / 2, size / 2]]) {
            for (const e of doc.elementsFromPoint(x0 + dx, y0 + dy)) { if (e === fab || fab.contains(e) || e === panel || panel.contains(e)) continue; if (e.closest && e.closest(BLOCK)) return false; }
          }
          return true;
        };
        let b = 14; while (b < 360 && !free(b)) b += 10;
        if (b >= 360) b = 14;
        if (placed !== b) { placed = b; fab.style.setProperty('--ai-b', b + 'px'); }
      } catch (e) { /* le bouton garde sa place par défaut */ }
    }
    root.addEventListener && root.addEventListener('resize', () => { placed = null; place(); });
    const timer = root.setInterval(() => { syncContext(); place(); }, 1000); syncContext(); place();
    return { open, close, assistant, host, destroy() { root.clearInterval(timer); fab.remove(); panel.remove(); } };
  }

  const api = { createAppHost, mount, labelOf, LABELS, VOICE_ERRORS, TECH_MSG, voiceEngine, voiceEngines, loadHistory, saveHistory, settings };
  if (root.document && !root.__AI_NO_AUTOMOUNT) {
    const start = () => { try { mount({ graphicOnly: true }); } catch (e) { try { console.error('[ai]', e); } catch (e2) { } } };
    if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', start); else setTimeout(start, 0);
  }
  return api;
});
