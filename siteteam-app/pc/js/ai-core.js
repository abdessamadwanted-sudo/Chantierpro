/* SiteTeam AI Core : moteur de commandes texte/voix, 100 % local (règles + lexique), sans API payante ni LLM.
 *
 * Ce fichier est PUR : aucun accès DOM, Firebase ni IndexedDB. Tout ce qui touche l'application passe par un « hôte »
 * (voir ai-ui.js) : contexte authentifié, autorisation réelle, navigation officielle, lecture des données.
 * Il se charge dans l'application (global SiteTeamAI) comme dans Node (tests : require).
 *
 * Ce n'est PAS un modèle entraîné. C'est un routeur à règles : normalisation → lexique darija / français / arabe / anglais
 * → intentions + entités → registre d'actions typé → autorisation par l'hôte → exécution vérifiée → réponse.
 * Les mutations (créer, modifier, valider, supprimer, signer…) sont BLOQUÉES dans cette version : l'assistant lit et ouvre,
 * il n'écrit jamais. Le routeur n'est pas une frontière de sécurité : les droits sont contrôlés par l'hôte et par les
 * règles Firestore.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SiteTeamAI = Object.assign(root.SiteTeamAI || {}, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const VERSION = '1.0.0';
  const ENGINE = 'local-rules@' + VERSION;

  // ---------------------------------------------------------------------------------------------------------------
  // 1. Normalisation (français, arabe, darija écrite en lettres latines « arabizi », anglais)
  // ---------------------------------------------------------------------------------------------------------------
  function normalize(input) {
    let s = String(input == null ? '' : input).normalize('NFKC');
    s = s.replace(/[ً-ٰٟـ]/g, '');                                   // voyelles brèves + tatweel
    s = s.replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x06F0));
    s = s.replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
    s = s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    s = s.replace(/[’`´]/g, "'").replace(/\b([ldnjmtsc])'/g, '$1 ').replace(/'/g, ' ');   // l'ouvrage → l ouvrage ; n'ouvre → n ouvre
    s = s.replace(/[،؛؟,;:!?¿¡"«»()[\]{}<>|/\\_*~^=@#$%&]/g, ' ').replace(/\.(?=\s|$)/g, ' ');
    return s.replace(/\s+/g, ' ').trim();
  }
  const N = list => list.map(normalize);
  const has = (set, k) => set.has(k);

  // « 7ell », « 9lb », « wrini » : chiffres arabizi collés à des lettres (jamais « p24 », « zone4 » ni « r+1 »)
  function arabizi(token) {
    if (!/^[a-z0-9']+$/.test(token) || token.length < 3) return token;
    if (!/(?:[2357-9][a-z])|(?:[a-z][2357-9][a-z])/.test(token)) return token;
    return token.replace(/7/g, 'h').replace(/9/g, 'q').replace(/3/g, 'a').replace(/5/g, 'kh').replace(/8/g, 'gh').replace(/2/g, 'a');
  }
  const isArabic = t => /[؀-ۿ]/.test(t);

  // formes arabes possibles d'un mot conjugué (darija : ما+تفتح+ش, فتحلي, وريني…)
  function arabicForms(t) {
    const out = new Set([t]);
    const strip = x => {
      const r = new Set([x]);
      if (x.endsWith('ش') && x.length > 3) r.add(x.slice(0, -1));
      for (const e of [...r]) for (const p of ['ما', 'م', 'و', 'ف', 'ب', 'ل', 'ت', 'ن', 'ي', 'ا']) if (e.startsWith(p) && e.length - p.length >= 2) r.add(e.slice(p.length));
      for (const e of [...r]) for (const p of ['ما', 'م', 'و', 'ف', 'ب', 'ل', 'ت', 'ن', 'ي', 'ا']) if (e.startsWith(p) && e.length - p.length >= 2) r.add(e.slice(p.length));
      for (const e of [...r]) for (const sfx of ['ليا', 'لي', 'ني', 'نا', 'ها', 'هم', 'ه']) if (e.endsWith(sfx) && e.length - sfx.length >= 2) r.add(e.slice(0, -sfx.length));
      return r;
    };
    strip(t).forEach(v => out.add(v));
    return out;
  }

  // distance de Damerau (substitution, insertion, suppression, transposition de deux lettres adjacentes)
  function levenshtein(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
  }
  function levenshteinOld(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      let prev = dp[0]; dp[0] = i; let rowMin = dp[0];
      for (let j = 1; j <= b.length; j++) { const tmp = dp[j]; dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = tmp; if (dp[j] < rowMin) rowMin = dp[j]; }
      if (rowMin > max) return max + 1;
    }
    return dp[b.length];
  }

  // ---------------------------------------------------------------------------------------------------------------
  // 2. Lexique
  // ---------------------------------------------------------------------------------------------------------------
  const VERBS = {
    open: N(['فتح', 'حل', 'دخل', 'ورني', 'وريني', 'ورينا', 'عرض', 'شوف', 'خدني', 'وصلني', 'سير', 'ديني', 'ouvre', 'ouvrir', 'ouvres', 'ouvrez', 'open', 'va', 'vas', 'aller', 'affiche', 'afficher', 'montre', 'montrer', 'montre moi', 'show', 'display', 'go', 'goto', 'launch', 'lance', 'hell', 'wrini', 'warini', 'chouf', 'chof', 'dkhel', 'sir', 'ftah', 'iftah', 'hl', 'bghit nchouf', 'donne', 'donne moi', 'emmene', 'emmene moi', 'take me']),
    search: N(['قلب', 'لقا', 'لقي', 'لوج', 'ابحث', 'بحث', 'cherche', 'chercher', 'recherche', 'rechercher', 'trouve', 'trouver', 'search', 'find', 'lookup', 'qlb', 'qleb', 'lqa', 'laqa']),
    count: N(['شحال', 'كم', 'عدد', 'عطيني', 'combien', 'count', 'nombre', 'how many', 'chhal', 'ch7al', 'chal', 'quel est', 'quelle est', 'what is']),
    summary: N(['ملخص', 'خلاصه', 'وضعيه', 'resume', 'résumé', 'summary', 'situation', 'bilan', 'etat', 'status', 'point sur', 'briefing']),
    isolate: N(['عزل', 'اعزل', 'isole', 'isoler', 'isolate', 'a3zel', 'azel']),
    reset: N(['reinitialise', 'reinitialiser', 'reset', 'اعاده']),
    whois: N(['شكون', 'qui', 'who', 'chkoun', 'chkon']),
    mutation: {
      delete: N(['حذف', 'احذف', 'مسح', 'امسح', 'حيد', 'احيد', 'hayed', 'hyd', 'supprime', 'supprimer', 'efface', 'effacer', 'delete', 'remove', '7ed', '7ezf', 'hdef']),
      create: N(['زيد', 'اضف', 'زيدلي', 'انشئ', 'cree', 'creer', 'ajoute', 'ajouter', 'create', 'add', 'nouveau', 'nouvelle', 'zid']),
      modify: N(['بدل', 'عدل', 'غير', 'modifie', 'modifier', 'edit', 'change', 'changer', 'corrige', 'corriger', 'update', 'met a jour']),
      validate: N(['صادق', 'اعتمد', 'صدق', 'valide', 'valider', 'approuve', 'approuver', 'approve', 'confirm', 'confirme', 'confirmer', 'accepte', 'accepter']),
      record: N(['سجل', 'سجلي', 'enregistre', 'enregistrer', 'save', 'record', 'sajjal', 'saggel', 'saisis', 'saisir']),
      send: N(['ارسل', 'صيفط', 'envoie', 'envoyer', 'send', 'sayft', 'partage', 'partager', 'share']),
      sign: N(['وقع', 'signe', 'signer', 'sign']),
    },
  };
  const NEG_WORDS = new Set(N(['ما', 'ne', 'n', 'non', 'pas', 'jamais', 'no', 'not', 'dont', 'don', 'never', 'بلا', 'ماشي', 'لا', 'sans', 'ma', 'mat', 'machi', 'bla']));
  const NEG_PHRASES = N(['pas la peine', 'pas besoin', 'inutile de', 'no need', 'pas question', 'surtout pas', 'ma bghitch', 'ما بغيتش', 'ما تبغيش', 'بلا ما']);
  const CANCEL_WORDS = new Set(N(['annule', 'annuler', 'cancel', 'stop', 'الغي', 'بطل', 'خلاص', 'laisse tomber', 'oublie', 'tkhlass', 'khlass']));
  const GREETINGS = N(['bonjour', 'bonsoir', 'salut', 'salam', 'salam alikoum', 'hello', 'hi', 'hey', 'السلام', 'السلام عليكم', 'سلام', 'صباح الخير', 'مساء الخير', 'مرحبا', 'اهلا', 'اهلين', 'ahlan', 'merhba', 'marhba', 'sbah lkhir', 'sba7 lkhir', 'good morning']);
  const THANKS = N(['merci', 'chokran', 'shukran', 'thanks', 'thank you', 'شكرا', 'بارك الله فيك', 'barakllahou fik']);
  const HELP = N(['aide', 'aidez moi', 'help', 'مساعده', 'عاوني', 'ساعدني', 'شنو تقدر', 'واش تقدر', 'que peux tu faire', 'que sais tu faire', 'what can you do', 'sa3dni', 'chno tqder', 'chno katqder', 'chnou katqder', 'ach katqder', 'chno tqdar', 'commandes', 'exemples']);
  const CONNECTORS = new Set(N(['و', 'wa', 'et', 'and', 'ثم', 'puis', 'apres', 'ولا', 'ou', 'or', 'then', 'after', 'baad', 'من بعد']));
  const STOP = new Set(N(['le', 'la', 'les', 'un', 'une', 'de', 'des', 'du', 'd', 'l', 'ma', 'mes', 'moi', 'mon', 'ton', 'ce', 'cette', 'ces', 'dans', 'sur', 'pour', 'avec', 'a', 'au', 'aux', 'en', 'the', 'my', 'me', 'to', 'of', 'in', 'on', 'for', 'please', 'svp', 'stp', 'ديال', 'ديالي', 'ديالنا', 'ليا', 'لي', 'علي', 'على', 'في', 'ف', 'من', 'الي', 'لي', 'هاد', 'هادي', 'هادا', 'داك', 'شي', 'واحد', 'li', 'dyal', 'dial', 'f', 'fi', 'ali', 'lia', 'liya', 'khoya', 'اخويا', 'عفاك', 'afak', 'bghit', 'بغيت', 'نبغي', 'ghadi', 'غادي', 'كاين', 'كاينين', 'كاينه', 'kayn', 'kaynin', 'واش', 'شنو', 'ايش', 'فين', 'wach', 'chno', 'fin', 'ach', 'est', 'sont', 'quel', 'quels', 'quelle', 'quelles', 'tous', 'toutes', 'tout', 'ouvert', 'ouverts', 'ouverte', 'ouvertes', 'مفتوح', 'مفتوحه']));
  const FIELD_MARK = new Set(N(['projet', 'projets', 'مشروع', 'project', 'chantier', 'ورش', 'ورشه', 'shantier', 'chantiers', 'mchrou3', 'machrou3']));

  // cibles (une cible = une page / un outil existant) ; `phrases` passent avant `words`
  const TARGETS = [
    { key: 'quantitative', section: 'suiviq', words: ['bpu', 'dqe', 'quantitatif', 'quantites', 'boq', 'الكميات'], phrases: ['suivi quantitatif', 'suivi des quantites', 'متابعه الكميات', 'suivi bpu', 'suivi dqe'] },
    { key: 'plans', section: 'plans', words: ['plan', 'plans', 'بلان', 'بلانات', 'مخطط', 'مخططات', 'planche', 'planches', 'blan'], phrases: [] },
    { key: 'tracking', section: 'reception', words: ['reception', 'receptions', 'receptionne', 'receptionnes', 'receptionnee', 'receptionnees', 'ferraillage', 'decoffrage', 'استلام', 'ريسبسيون', 'حديد', 'تتبع', 'suivi', 'poutre', 'poutres', 'dalle', 'dalles', 'poteau', 'poteaux', 'voile', 'voiles', 'ferraille', 'tstalmo', 'recep'], phrases: ['technical follow-up', 'technical follow up', 'suivi technique', 'تتبع تقني', 'reception ferraillage', 'bon de reception'] },
    { key: 'pouring', section: 'beton', words: ['betonnage', 'coulage', 'betonner', 'باطون', 'بيتون', 'بيطون', 'beton', 'سقف', 'بيتونا'], phrases: ['concrete pouring', 'pouring', 'bon de coulage', 'programme de betonnage', 'programme betonnage', 'planning betonnage'] },
    { key: 'bim', section: 'maquette', words: ['maquette', 'maquettes', 'bim', 'ماكيت', 'ماكيط', 'ifc', '3d', 'maket'], phrases: ['maquette 3d', 'maquette numerique', 'plan 3d'] },
    { key: 'models3d', section: 'models3d', words: [], phrases: ['modele 3d', 'modeles 3d', 'model 3d', 'models 3d', 'نموذج 3d', 'نماذج 3d'] },
    { key: 'quality', section: 'quality360', words: ['qualite', 'quality', 'جوده', 'qualit', 'qc', 'jawda'], phrases: ['service qualite', 'quality 360', 'qualite 360', 'خدمه الجوده', 'service quality'] },
    { key: 'planning', section: 'planning', words: ['planning', 'plannings', 'gantt', 'agenda', 'بلانينغ', 'تخطيط', 'موعد', 'مواعيد', 'calendrier', 'planing', 'echeancier', 'برنامج', 'schedule'], phrases: ['programme des travaux'] },
    { key: 'tasks', section: 'tasks', words: ['reserve', 'reserves', 'tache', 'taches', 'task', 'tasks', 'مهام', 'مهمه', 'تحفظات', 'ريزيرف', 'rizerv', 'snag', 'snags', 'punch'], phrases: ['liste des reserves', 'to do'] },
    { key: 'photos', section: 'photos', words: ['photo', 'photos', 'صور', 'صوره', 'تصوير', 'picture', 'pictures', 'image', 'images', 'sowar', 'tsawer'], phrases: [] },
    { key: 'reports', section: 'reports', words: ['rapport', 'rapports', 'تقرير', 'تقارير', 'report', 'reports', 'journalier', 'journaliers', 'compte rendu', 'rapor'], phrases: ['rapport journalier', 'rapports journaliers', 'daily report', 'تقرير يومي', 'تقارير يوميه'] },
    { key: 'forms', section: 'forms', words: ['pv', 'محضر', 'محاضر', 'controle', 'controles', 'forms', 'form', 'checklist'], phrases: ['pv de controle', 'pv et controles', 'محضر استلام', 'fiche de controle', 'fiches de controle'] },
    { key: 'labo', section: 'labo', words: ['labo', 'laboratoire', 'مختبر', 'لابو', 'essai', 'essais', 'eprouvette', 'eprouvettes', 'slump', 'laboratory', 'lab'], phrases: ['rapport labo', 'resultats labo', 'resultat labo', 'rapport de laboratoire', 'نتائج المختبر', 'تقرير المختبر', 'rapport essai'] },
    { key: 'hse', section: 'hse', words: ['hse', 'securite', 'سلامه', 'امن', 'epi', 'safety', 'accident', 'accidents', 'causerie', 'causeries'], phrases: [] },
    { key: 'rfi', section: 'rfi', words: ['rfi'], phrases: ['demande d information', 'demandes d information', 'demande information'] },
    { key: 'visa', section: 'visa', words: ['visa', 'visas', 'bordereau', 'bordereaux', 'تاشيره'], phrases: [] },
    { key: 'finance', section: 'finance', words: ['finance', 'financier', 'financiere', 'budget', 'مالي', 'ماليه', 'ميزانيه', 'depenses', 'factures', 'marge', 'situations', 'money'], phrases: [] },
    { key: 'calc', section: 'calc', words: ['calcul', 'calculs', 'topo', 'topographie', 'حساب', 'حسابات', 'metre', 'metres', 'calc', 'calculer'], phrases: ['calculs et topo'] },
    { key: 'meetings', section: 'reunions', words: ['reunion', 'reunions', 'meeting', 'meetings', 'اجتماع', 'اجتماعات', 'ريونيون'], phrases: ['reunion de chantier'] },
    { key: 'attendance', section: 'pointage', words: ['pointage', 'pointages', 'حضور', 'presence', 'presences', 'attendance'], phrases: [] },
    { key: 'tce', section: 'tce', words: ['tce'], phrases: ['tous corps d etat'] },
    { key: 'progress', section: 'avancement', words: ['avancement', 'progression', 'progress', 'تقدم', 'تقدمه', 'avancements', 'nsba'], phrases: ['نسبه التقدم', 'نسبه تقدم', 'taux d avancement', 'pourcentage d avancement', 'etat d avancement', 'progression des travaux', 'تقدم الاشغال'] },
    { key: 'dashboard', section: 'dashboard', words: ['dashboard', 'ذاشبورد', 'داشبورد'], phrases: ['tableau de bord', 'لوحه القياده', 'لوحه التحكم', 'لوحه البيانات'] },
    { key: 'clauses', section: 'clauses', words: ['clause', 'clauses', 'cps', 'بنود'], phrases: ['clauses techniques'] },
    { key: 'library', section: 'fichiers', words: ['bibliotheque', 'library', 'documents', 'document', 'fichiers', 'fichier', 'files', 'file', 'ملفات', 'وثائق', 'وثيقه', 'ملف', 'مكتبه', 'docs', 'doc'], phrases: [] },
    { key: 'docs', section: 'docq', words: ['archives', 'archive', 'documentation', 'paq', 'اراشيف'], phrases: [] },
    { key: 'alerts', section: 'tb_alertes', words: ['alerte', 'alertes', 'alert', 'alerts', 'تنبيه', 'تنبيهات', 'انذار', 'انذارات'], phrases: [] },
    { key: 'due', section: 'tb_due', words: ['echeance', 'echeances', 'due', 'اجال', 'اجل', 'deadline', 'deadlines'], phrases: [] },
    { key: 'anomalies', section: 'tb_anom', words: ['anomalie', 'anomalies', 'nc', 'constat', 'constats', 'non conformite', 'non conformites', 'اختلالات'], phrases: [] },
    { key: 'tools', section: 'ptools', words: ['outils', 'outil', 'tools', 'ادوات'], phrases: ['outils du projet', 'ادوات المشروع'] },
    { key: 'home', section: null, words: ['accueil', 'home', 'الرئيسيه', 'الاستقبال', 'الصفحه الرئيسيه'], phrases: ['mes projets', 'liste des projets', 'مشاريعي', 'قايمه المشاريع'] },
  ].map(t => ({ ...t, words: N(t.words), phrases: N(t.phrases) }));
  const TARGET_BY_KEY = Object.fromEntries(TARGETS.map(t => [t.key, t]));

  // mots-clés de statut (filtres)
  const PENDING = N(['non receptionne', 'non receptionnes', 'non receptionnee', 'non receptionnees', 'pas receptionne', 'en attente', 'pending', 'غير مستلم', 'غير مستلمه', 'ما تستلمو', 'ماتستلمو', 'machi mastalmin', 'ma tstalmoch']);

  // ---------------------------------------------------------------------------------------------------------------
  // 3. Registre d'actions (extensible) : schéma, mode, risque
  // ---------------------------------------------------------------------------------------------------------------
  const REGISTRY = new Map();
  const PARAM_TYPES = new Set(['string', 'id', 'status', 'number']);
  function registerAction(def) {
    if (!def || typeof def.id !== 'string' || !/^[a-z][a-z0-9_]{2,40}$/.test(def.id)) throw new Error('Identifiant d\'action invalide');
    if (!['navigation', 'read', 'search', 'system', 'planned', 'mutation'].includes(def.kind)) throw new Error('Type d\'action invalide : ' + def.kind);
    const params = def.params || {};
    for (const [k, t] of Object.entries(params)) if (!PARAM_TYPES.has(t)) throw new Error('Type de paramètre invalide : ' + k);
    REGISTRY.set(def.id, Object.freeze({ risk: def.kind === 'mutation' ? 'high' : 'none', needsProject: false, ...def, params }));
    return REGISTRY.get(def.id);
  }
  const actionDef = id => REGISTRY.get(id) || null;
  const listActions = () => [...REGISTRY.values()];

  const NAV_PARAMS = { projectId: 'id', folderId: 'id', status: 'status', ouvrage: 'string', zone: 'string', level: 'string' };
  for (const t of TARGETS) {
    registerAction({ id: 'open_' + t.key, kind: 'navigation', target: t.key, section: t.section, needsProject: t.section !== null, params: NAV_PARAMS });
  }
  registerAction({ id: 'open_project', kind: 'navigation', params: { projectId: 'id' } });
  registerAction({ id: 'summary', kind: 'read', needsProject: true, params: { projectId: 'id' } });
  registerAction({ id: 'count_tasks', kind: 'read', needsProject: true, section: 'tasks', params: { projectId: 'id', status: 'status' } });
  registerAction({ id: 'count_plans', kind: 'read', needsProject: true, section: 'plans', params: { projectId: 'id' } });
  registerAction({ id: 'search_docs', kind: 'search', needsProject: true, params: { query: 'string', projectId: 'id' } });
  registerAction({ id: 'open_result', kind: 'navigation', needsProject: true, params: { projectId: 'id', resultType: 'string', resultId: 'id' } });
  registerAction({ id: 'isolate_bim', kind: 'planned', roadmap: 'V3', params: { ouvrage: 'string' } });
  registerAction({ id: 'get_responsible', kind: 'planned', roadmap: 'V2', params: { zone: 'string', ouvrage: 'string' } });
  registerAction({ id: 'prepare_change', kind: 'mutation', params: { verb: 'string', target: 'string' } });
  registerAction({ id: 'help', kind: 'system', params: {} });

  const MAX_STR = 120;
  // valide une commande structurée (venant du routeur, d'un bouton ou d'un fournisseur optionnel) : jamais de confiance aveugle
  function validateCommand(cmd) {
    if (!cmd || typeof cmd !== 'object' || typeof cmd.action !== 'string') return { ok: false, error: 'commande invalide' };
    const def = actionDef(cmd.action);
    if (!def) return { ok: false, error: 'action inconnue' };
    const src = cmd.args && typeof cmd.args === 'object' ? cmd.args : {}, args = {};
    for (const [k, v] of Object.entries(src)) {
      const type = def.params[k];
      if (!type) return { ok: false, error: 'paramètre non autorisé : ' + String(k).slice(0, 30) };
      if (v == null) continue;
      if (type === 'number') { if (typeof v !== 'number' || !isFinite(v)) return { ok: false, error: 'paramètre numérique invalide' }; args[k] = v; continue; }
      if (typeof v !== 'string' || v.length > MAX_STR) return { ok: false, error: 'paramètre invalide : ' + k };
      if (type === 'id' && !/^[A-Za-z0-9_\-.:]{1,80}$/.test(v)) return { ok: false, error: 'identifiant invalide : ' + k };
      if (type === 'status' && !/^(pending|open|late|done|progress|toLift|lifted|all)$/.test(v)) return { ok: false, error: 'statut invalide' };
      args[k] = v;
    }
    return { ok: true, command: { action: cmd.action, args } };
  }

  // ---------------------------------------------------------------------------------------------------------------
  // 4. Analyse : tokens → verbes, cibles, entités, négation
  // ---------------------------------------------------------------------------------------------------------------
  function tokenize(norm) { return norm ? norm.split(' ').map(arabizi) : []; }

  const VERB_INDEX = (() => {
    const m = new Map();
    const add = (list, key) => list.forEach(w => { if (!m.has(w)) m.set(w, key); });
    for (const [k, v] of Object.entries(VERBS)) { if (k === 'mutation') continue; add(v, k); }
    for (const [k, v] of Object.entries(VERBS.mutation)) add(v, 'mut:' + k);
    return m;
  })();

  // darija écrite en lettres latines : t+ftah+ch → « ftah » nié ; ftah+li → « ftah »
  function latinVerbOf(tok) {
    if (!/^[a-z]{4,}$/.test(tok)) return null;
    const neg = /(?:ch|sh)$/.test(tok) && tok.length >= 5, base = neg ? tok.slice(0, -2) : tok, cands = new Set([base]);
    for (const x of [...cands]) for (const p of ['ma', 'm', 't', 'n', 'y', 'b', 'ka', 'kat']) if (x.startsWith(p) && x.length - p.length >= 3) cands.add(x.slice(p.length));
    for (const x of [...cands]) for (const sfx of ['liya', 'lia', 'li', 'ni', 'ha', 'hom']) if (x.endsWith(sfx) && x.length - sfx.length >= 3) cands.add(x.slice(0, -sfx.length));
    for (const c of cands) if (VERB_INDEX.has(c) && /^[a-z]+$/.test(c) && c.length >= 4) return { verb: VERB_INDEX.get(c), neg };
    return null;
  }
  function verbOf(tok) {
    if (VERB_INDEX.has(tok)) return { verb: VERB_INDEX.get(tok), neg: false };
    if (!isArabic(tok)) return latinVerbOf(tok);
    if (isArabic(tok)) {
      const ends = tok.endsWith('ش') && tok.length > 3;
      for (const f of arabicForms(tok)) if (f !== tok && VERB_INDEX.has(f)) return { verb: VERB_INDEX.get(f), neg: ends && (tok.startsWith('ما') || tok.startsWith('م') || true) };
    }
    return null;
  }

  function findVerbs(tokens) {
    const hits = [], negPhrase = NEG_PHRASES.some(p => (' ' + tokens.join(' ') + ' ').includes(' ' + p + ' '));
    for (let i = 0; i < tokens.length; i++) {
      let t = tokens[i];
      // verbes à deux mots : « montre moi », « donne moi », « quel est », « how many »
      const two = i + 1 < tokens.length ? t + ' ' + tokens[i + 1] : null;
      let v = two && VERB_INDEX.has(two) ? { verb: VERB_INDEX.get(two), neg: false, len: 2 } : null;
      if (!v) { const r = verbOf(t); if (r) v = { ...r, len: 1 }; }
      if (!v) continue;
      let neg = v.neg || negPhrase;
      if (!neg) for (let k = Math.max(0, i - 3); k < i; k++) if (NEG_WORDS.has(tokens[k])) neg = true;
      if (!neg) for (let k = i + v.len; k < Math.min(tokens.length, i + v.len + 2); k++) if (tokens[k] === 'pas' || tokens[k] === 'jamais' || tokens[k] === 'not') neg = true;
      hits.push({ verb: v.verb, index: i, neg });
      i += v.len - 1;
    }
    return hits;
  }

  // cibles : on retire les phrases d'abord (les plus longues d'abord), puis les mots
  function findTargets(norm) {
    let rest = ' ' + norm + ' ';
    const found = [];
    const phr = TARGETS.flatMap(t => t.phrases.map(p => [p, t.key])).sort((a, b) => b[0].length - a[0].length);
    for (const [p, key] of phr) {
      const needle = ' ' + p + ' ';
      let at = rest.indexOf(needle);
      while (at >= 0) { found.push({ key, at, how: 'phrase' }); rest = rest.slice(0, at) + ' '.repeat(needle.length) + rest.slice(at + needle.length); at = rest.indexOf(needle); }
    }
    const words = rest.trim().split(' ').filter(Boolean);
    let offset = 0;
    for (const raw of words) {
      const w = arabizi(raw), key = targetOfWord(w);
      if (key) found.push({ key, at: rest.indexOf(raw, offset), how: 'word' });
      offset = rest.indexOf(raw, offset) + raw.length;
    }
    // sans doublons de clé
    const seen = new Set(), out = [];
    for (const f of found.sort((a, b) => a.at - b.at)) if (!seen.has(f.key)) { seen.add(f.key); out.push(f); }
    return out;
  }
  const WORD_INDEX = (() => { const m = new Map(); for (const t of TARGETS) for (const w of t.words) if (!m.has(w)) m.set(w, t.key); return m; })();
  function targetOfWord(w) {
    if (WORD_INDEX.has(w)) return WORD_INDEX.get(w);
    if (isArabic(w)) { for (const f of arabicForms(w)) if (f !== w && f.length > 2 && WORD_INDEX.has(f)) return WORD_INDEX.get(f); return null; }
    if (/^[a-z]+$/.test(w) && w.length >= 5) {
      for (const [k, key] of WORD_INDEX) if (/^[a-z]+$/.test(k) && k.length >= 6 && w.startsWith(k.slice(0, Math.max(6, k.length - 2)))) return key;   // réceptionnées → reception
      let best = null;
      for (const [k, key] of WORD_INDEX) if (/^[a-z]+$/.test(k) && k.length >= 5 && levenshtein(w, k, 1) <= 1) best = best || key;                       // faute de frappe d'une lettre
      return best;
    }
    return null;
  }

  function extractEntities(norm) {
    const ent = { zone: [], level: [], ouvrage: [], status: null };
    const push = (k, v) => { v = String(v).toLowerCase().replace(/\s+/g, ''); if (v && !ent[k].includes(v)) ent[k].push(v); };
    let s = ' ' + norm + ' ';
    for (const m of s.matchAll(/\b(?:zones?|secteurs?|blocs?|blocks?|منطقه|مناطق|زون|زونات|لزون|بلوك|sector)\s*(?:n°?\s*)?([a-z]?\d{1,3}[a-z]?)\b/g)) push('zone', m[1]);
    for (const m of s.matchAll(/(?:^|\s)(?:zones?|منطقه|زون)(\d{1,3})\b/g)) push('zone', m[1]);
    for (const m of s.matchAll(/(?:^|\s)(?:niveaux?|niv|level|etage|طابق|مستوي|نيفو)\s*(\d{1,2}|rdc)\b/g)) push('level', m[1]);
    for (const m of s.matchAll(/(?:^|\s)(r\s?\+\s?\d{1,2}|r-\d{1,2}|r\d{1,2}|rdc|ssl|sous[- ]?sol|ss\d?|مزانين|mezzanine)(?=\s|$)/g)) push('level', m[1].replace(/^r(\d)/, 'r+$1').replace(/sous-?sol/, 'sous-sol'));
    for (const m of s.matchAll(/(?:^|\s)(?:ouvrage|poutre|poteau|dalle|voile|element|عنصر)?\s*([a-z]{1,3})-?(\d{1,4})(?=\s|$)/g)) {
      const code = m[1] + m[2];
      if (/^(zone|zones|niv|r|ss|mp|ios|ps)$/.test(m[1])) continue;
      if (/^(r|ss)\d/.test(code)) continue;
      push('ouvrage', code);
    }
    const compact = s.replace(/\s+/g, ' ');
    if (PENDING.some(p => compact.includes(' ' + p + ' ') || compact.includes(p))) ent.status = 'pending';
    return ent;
  }

  function detectLang(raw, norm) {
    const ar = (String(raw).match(/[؀-ۿ]/g) || []).length, la = (String(raw).match(/[A-Za-z]/g) || []).length;
    if (ar >= 2) return 'ar';                                                              // darija : lettres arabes + termes français collés
    const toks = norm.split(' ');
    const arabiziHits = toks.filter(t => /^[a-z0-9]+$/.test(t) && arabizi(t) !== t).length + toks.filter(t => ['bghit', 'khoya', 'chhal', 'wrini', 'dyal', 'dial', 'lia', 'liya', 'ghadi', 'kayn', 'afak', 'chouf', 'salam', 'chokran', 'bzaf', 'mzyan', 'wach', 'ach', 'chno', 'fin'].includes(t)).length;
    if (arabiziHits > 0) return 'ar';
    if (toks.some(t => ['open', 'show', 'the', 'please', 'how', 'many', 'what', 'my', 'find', 'search', 'go', 'take', 'hello', 'thanks', 'late'].includes(t)) && !toks.some(t => ['le', 'la', 'les', 'ouvre', 'montre', 'mes', 'des', 'combien', 'cherche', 'bonjour'].includes(t))) return 'en';
    return 'fr';
  }

  // ---------------------------------------------------------------------------------------------------------------
  // 5. parse() : texte → interprétation structurée, sans accès à l'application
  // ---------------------------------------------------------------------------------------------------------------
  function parse(input) {
    const raw = String(input == null ? '' : input).slice(0, 400);
    const norm = normalize(raw), lang = detectLang(raw, norm);
    const out = { lang, text: raw, norm, kind: 'unknown', intents: [], entities: extractEntities(norm), confidence: 0, projectWords: [] };
    if (!norm) return out;
    const tokens = tokenize(norm);
    const whole = ' ' + norm + ' ';
    if (CANCEL_WORDS.has(norm) || (tokens.length <= 2 && tokens.some(t => CANCEL_WORDS.has(t)))) { out.kind = 'cancel'; out.confidence = 1; return out; }
    if (GREETINGS.some(g => norm === g || norm.startsWith(g + ' ')) && !findTargets(norm).length) { out.kind = 'greeting'; out.confidence = 1; return out; }
    if (THANKS.some(g => whole.includes(' ' + g + ' ')) && !findTargets(norm).length) { out.kind = 'thanks'; out.confidence = 1; return out; }
    if (HELP.some(g => whole.includes(' ' + g + ' ') || (' ' + tokens.join(' ') + ' ').includes(' ' + g + ' ') || (' ' + tokens.join(' ') + ' ').includes(' ' + g))) { out.kind = 'help'; out.confidence = 1; return out; }

    const verbs = findVerbs(tokens), targets = findTargets(norm), ent = out.entities;
    const mut = verbs.find(v => v.verb.startsWith('mut:'));
    const act = verbs.filter(v => !v.verb.startsWith('mut:'));
    out.verbs = verbs.map(v => v.verb + (v.neg ? '!' : ''));

    // 5.1 mutation : jamais exécutée ; si elle est niée (« ma tsajjalch ») il ne se passe rien
    if (mut) {
      if (mut.neg) { out.kind = 'negated'; out.confidence = 0.9; return out; }
      out.kind = 'mutation'; out.mutation = mut.verb.slice(4); out.confidence = 0.9;
      out.targets = targets.map(t => t.key);
      return out;
    }
    // 5.2 négation d'une commande de lecture/ouverture : on ne fait rien
    if (act.length && act.every(v => v.neg)) { out.kind = 'negated'; out.confidence = 0.9; return out; }
    const live = act.filter(v => !v.neg);
    const verb = live[0] ? live[0].verb : null;
    const filterTargets = targets.map(t => t.key);
    out.targets = filterTargets;
    out.verb = verb;

    // 5.3 actions « planned » (non disponibles) reconnues pour répondre honnêtement
    if (verb === 'isolate' || verb === 'reset') { out.kind = 'command'; out.intents = [{ action: 'isolate_bim', args: { ouvrage: ent.ouvrage[0] } }]; out.confidence = 0.8; return out; }
    if (verb === 'whois' || /(?:^|\s)(?:مسؤول|responsable|مكلف)(?:\s|$)/.test(whole)) { out.kind = 'command'; out.intents = [{ action: 'get_responsible', args: { zone: ent.zone[0], ouvrage: ent.ouvrage[0] } }]; out.confidence = 0.8; return out; }

    // 5.4 recherche
    if (verb === 'search') {
      const q = tokens.filter(t => !STOP.has(t) && !VERB_INDEX.has(t) && !isArabicVerb(t) && !CONNECTORS.has(t) && !NEG_WORDS.has(t)).join(' ');
      out.kind = 'command'; out.intents = [{ action: 'search_docs', args: { query: q } }]; out.confidence = q ? 0.85 : 0.5; return out;
    }
    // 5.5 lecture : comptages / résumé
    if (verb === 'summary' && !filterTargets.length) { out.kind = 'command'; out.intents = [{ action: 'summary', args: {} }]; out.confidence = 0.85; return out; }
    if (verb === 'count' && filterTargets.length) {
      const k = filterTargets[0], map = { tasks: 'count_tasks', plans: 'count_plans', alerts: 'count_tasks' };
      if (map[k]) {
        const args = {}; if (/late|retard|تاخر|متاخر/.test(norm) || k === 'alerts') args.status = 'late'; else if (/open|ouvert|مفتوح|ouverte/.test(norm)) args.status = 'open';
        out.kind = 'command'; out.intents = [{ action: map[k], args }]; out.confidence = 0.85; return out;
      }
    }
    if (verb === 'count' && !filterTargets.length && /(?:resume|summary|situation|bilan|etat|ملخص|وضعيه)/.test(norm)) { out.kind = 'command'; out.intents = [{ action: 'summary', args: {} }]; out.confidence = 0.8; return out; }

    // 5.6 ouverture : une intention par cible distincte ; entités communes
    const baseArgs = {};
    if (ent.status) baseArgs.status = ent.status;
    if (filterTargets.includes('tasks') && /(?:^|\s)(?:late|retard\w*|متاخر\w*|تاخر\w*|تاخير)(?:\s|$)/.test(whole)) baseArgs.status = 'late';
    // entités multiples d'un même type = ambiguïté (zone 1 et zone 11)
    const multi = ['zone', 'level', 'ouvrage'].find(k => ent[k].length > 1);
    if (multi) { out.kind = 'ambiguous'; out.ambiguity = { type: multi, values: ent[multi].slice(0, 4) }; out.intents = filterTargets.slice(0, 1).map(k => ({ action: 'open_' + k, args: {} })); out.confidence = 0.4; return out; }
    if (ent.zone[0]) baseArgs.zone = ent.zone[0];
    if (ent.level[0]) baseArgs.level = ent.level[0];
    if (ent.ouvrage[0]) baseArgs.ouvrage = ent.ouvrage[0];

    // mots restants (nom éventuel de projet)
    const used = new Set();
    for (const t of TARGETS) { t.words.forEach(w => used.add(w)); }
    out.projectWords = tokens.filter(t => !STOP.has(t) && !VERB_INDEX.has(t) && !isArabicVerb(t) && !CONNECTORS.has(t) && !NEG_WORDS.has(t) && !used.has(t) && !FIELD_MARK.has(t) && !/^\d+$/.test(t) && !/^(zones?|niveaux?|niv|level|etage|منطقه|زون|ouvrage)$/.test(t) && t.length >= 3 && !/^[a-z]{1,3}\d+$/.test(t) && !/^r\+?\d+$/.test(t));
    out.projectMarker = tokens.some(t => FIELD_MARK.has(t));

    if (filterTargets.length) {
      out.kind = 'command';
      out.intents = filterTargets.map(k => ({ action: 'open_' + k, args: { ...baseArgs } }));
      out.confidence = (verb ? 0.95 : 0.8) - (filterTargets.length > 1 ? 0.3 : 0);
      if (filterTargets.length > 1) out.kind = 'ambiguous', out.ambiguity = { type: 'target', values: filterTargets.slice(0, 4) };
      return out;
    }
    // aucune cible : entité seule (« zone 5 ») → même cible que la dernière commande (le contexte est géré par la session)
    if (ent.zone.length || ent.level.length || ent.ouvrage.length) { out.kind = 'entity_only'; out.args = baseArgs; out.confidence = 0.5; return out; }
    if (out.projectWords.length && (out.projectMarker || verb === 'open')) { out.kind = 'project_ref'; out.confidence = 0.7; return out; }
    if (out.projectWords.length && tokens.length <= 5) { out.kind = 'project_candidate'; out.confidence = 0.4; return out; }
    return out;
  }
  function isArabicVerb(tok) { return isArabic(tok) && !!verbOf(tok); }

  // ---------------------------------------------------------------------------------------------------------------
  // 6. Réponses (darija en écriture arabe avec termes techniques français / français / anglais)
  // ---------------------------------------------------------------------------------------------------------------
  const TXT = {
    ar: {
      opened: (l, p) => `تفتح ✓ ${l}${p ? ' — ' + p : ''}`,
      openedFiltered: l => `تفتح ✓ ${l}. ما قدرتش نطبق الفلتر تلقائيا، تقدر تفلتر من الشاشة.`,
      greeting: 'السلام! أنا مساعد SiteTeam. نقدر نفتح ليك الصفحات، نقلب فالمشروع، ونعطيك أرقام حقيقية. شنو بغيتي؟',
      thanks: 'بالسلامة، أنا هنا إلى احتجتي شي حاجة.',
      help: list => `هادشي لي نقدر ندير دابا (للقراءة والفتح فقط):\n${list}\nأمثلة: «فتح plans R+1» · «شحال reserves متأخرة» · «قلب ليا على rapport labo».`,
      unknown: 'ما فهمتش مزيان. جرب مثلا: «فتح plans» ولا «شحال reserves متأخرة» ولا «قلب على PV».',
      clarifyTarget: 'فين بغيتي نفتحو؟',
      clarifyMulti: v => `كاين أكثر من اختيار (${v}). شنو بغيتي بالضبط؟`,
      clarifyProject: 'فأي مشروع؟',
      clarifyEntity: 'نفتح هادشي فأي صفحة؟',
      negated: 'واخا، ما غنديرش والو.',
      cancelled: 'تلغى. ما تبدل والو.',
      denied: l => `ما عندكش الصلاحية باش تفتح ${l} فهاد المشروع.`,
      deniedGeneric: 'ما عندكش الصلاحية لهاد العملية.',
      notFound: (what) => `ما لقيتش ${what} فهاد المشروع.`,
      noProject: 'ما عندكش مشروع مفتوح ولا ما كاين حتى مشروع مسموح ليك.',
      offline: 'ما كاينش الانترنيت، وهاد العملية كتحتاج الشبكة.',
      mutation: l => `هاد العملية (إنشاء/تعديل/تسجيل/حذف) مقفولة فهاد النسخة: المساعد كيقرا ويفتح فقط. نفتح ليك ${l ? l : 'الشاشة المناسبة'} باش دير الخدمة بيدك؟`,
      planned: (rm) => `هاد الخاصية ما كايناش بعد (مبرمجة فـ ${rm}).`,
      unsupported: 'هاد العملية ما كايناش فالتطبيق.',
      failed: 'ما قدرتش نكمل العملية. جرب مرة أخرى.',
      cancelledCtx: 'تبدل الحساب ولا المشروع، تلغى الطلب.',
      count: (n, l, extra) => `${n} ${l}${extra ? ' ' + extra : ''}`,
      dataNote: 'حسب البيانات الموجودة فهاد التيليفون (آخر مزامنة).',
      summary: (p, a) => `ملخص ${p}: ${a}`,
      results: (n, q) => `لقيت ${n} نتيجة لـ «${q}»:`,
      noResults: q => `ما لقيت والو لـ «${q}».`,
      chooseProject: 'اختار المشروع',
      zoneNotFound: z => `ما لقيتش ${z} فـ Plans ديال هاد المشروع.`,
    },
    fr: {
      opened: (l, p) => `Ouvert ✓ ${l}${p ? ' — ' + p : ''}`,
      openedFiltered: l => `Ouvert ✓ ${l}. Le filtre n'a pas pu être appliqué automatiquement ; vous pouvez filtrer depuis l'écran.`,
      greeting: 'Bonjour ! Je suis l\'assistant SiteTeam. Je peux ouvrir des pages, chercher dans le projet et lire des chiffres réels. Que souhaitez-vous ?',
      thanks: 'Avec plaisir.',
      help: list => `Voici ce que je peux faire maintenant (lecture et ouverture uniquement) :\n${list}\nExemples : « ouvre les plans R+1 » · « combien de réserves en retard » · « cherche rapport labo ».`,
      unknown: 'Je n\'ai pas compris. Essayez : « ouvre les plans », « combien de réserves en retard » ou « cherche PV ».',
      clarifyTarget: 'Où voulez-vous l\'ouvrir ?',
      clarifyMulti: v => `Plusieurs choix possibles (${v}). Lequel exactement ?`,
      clarifyProject: 'Dans quel projet ?',
      clarifyEntity: 'Dans quelle page voulez-vous l\'ouvrir ?',
      negated: 'D\'accord, je ne fais rien.',
      cancelled: 'Annulé. Rien n\'a été modifié.',
      denied: l => `Vous n'avez pas le droit d'ouvrir ${l} dans ce projet.`,
      deniedGeneric: 'Vous n\'avez pas le droit de faire cette action.',
      notFound: what => `Je n'ai pas trouvé ${what} dans ce projet.`,
      noProject: 'Aucun projet n\'est ouvert, ou aucun projet ne vous est accessible.',
      offline: 'Pas de connexion : cette action nécessite le réseau.',
      mutation: l => `Cette action (création, modification, enregistrement, suppression) est bloquée dans cette version : l'assistant lit et ouvre uniquement. Voulez-vous que j'ouvre ${l ? l : 'l\'écran concerné'} pour la faire vous-même ?`,
      planned: rm => `Cette fonction n'est pas encore disponible (prévue en ${rm}).`,
      unsupported: 'Cette action n\'existe pas dans l\'application.',
      failed: 'Je n\'ai pas pu terminer l\'action. Réessayez.',
      cancelledCtx: 'Le compte ou le projet a changé ; la demande a été annulée.',
      count: (n, l, extra) => `${n} ${l}${extra ? ' ' + extra : ''}`,
      dataNote: 'D\'après les données présentes sur ce téléphone (dernière synchronisation).',
      summary: (p, a) => `Résumé ${p} : ${a}`,
      results: (n, q) => `${n} résultat(s) pour « ${q} » :`,
      noResults: q => `Aucun résultat pour « ${q} ».`,
      chooseProject: 'Choisissez le projet',
      zoneNotFound: z => `Je n'ai pas trouvé ${z} dans les Plans de ce projet.`,
    },
    en: {
      opened: (l, p) => `Opened ✓ ${l}${p ? ' — ' + p : ''}`,
      openedFiltered: l => `Opened ✓ ${l}. The filter could not be applied automatically; you can filter from the screen.`,
      greeting: 'Hello! I\'m the SiteTeam assistant. I can open pages, search the project and read real figures. What do you need?',
      thanks: 'You\'re welcome.',
      help: list => `Here is what I can do now (read and open only):\n${list}\nExamples: "open plans R+1" · "how many late tasks" · "search lab report".`,
      unknown: 'I didn\'t understand. Try: "open plans", "how many late tasks" or "search PV".',
      clarifyTarget: 'Where do you want to open it?',
      clarifyMulti: v => `Several choices (${v}). Which one exactly?`,
      clarifyProject: 'Which project?',
      clarifyEntity: 'Which page should I open it in?',
      negated: 'OK, I won\'t do anything.',
      cancelled: 'Cancelled. Nothing was changed.',
      denied: l => `You are not allowed to open ${l} in this project.`,
      deniedGeneric: 'You are not allowed to do this.',
      notFound: what => `I couldn't find ${what} in this project.`,
      noProject: 'No project is open, or none is available to you.',
      offline: 'No connection: this action needs the network.',
      mutation: l => `This action (create, edit, record, delete) is blocked in this version: the assistant reads and opens only. Shall I open ${l ? l : 'the relevant screen'} so you can do it yourself?`,
      planned: rm => `This feature is not available yet (planned for ${rm}).`,
      unsupported: 'That action does not exist in the app.',
      failed: 'I could not complete the action. Please try again.',
      cancelledCtx: 'The account or project changed; the request was cancelled.',
      count: (n, l, extra) => `${n} ${l}${extra ? ' ' + extra : ''}`,
      dataNote: 'Based on the data stored on this phone (last sync).',
      summary: (p, a) => `Summary ${p}: ${a}`,
      results: (n, q) => `${n} result(s) for "${q}":`,
      noResults: q => `No results for "${q}".`,
      chooseProject: 'Choose the project',
      zoneNotFound: z => `I couldn't find ${z} in this project's Plans.`,
    },
  };
  const T = (lang, k, ...a) => { const d = TXT[lang] || TXT.fr, v = d[k] !== undefined ? d[k] : TXT.fr[k]; return typeof v === 'function' ? v(...a) : v; };

  // ---------------------------------------------------------------------------------------------------------------
  // 7. Assistant : contexte, autorisation, exécution, annulation, audit
  //    host = { context(), authorize(def,args,ctx), listProjects(ctx), listLevels(projectId, ctx), run(def,args,ctx), label(def,lang) }
  // ---------------------------------------------------------------------------------------------------------------
  function createAssistant(host, opts = {}) {
    if (!host || typeof host.context !== 'function' || typeof host.run !== 'function' || typeof host.authorize !== 'function') throw new Error('Hôte incomplet');
    const maxAudit = opts.maxAudit || 50;
    const state = { key: null, epoch: 0, last: null, audit: [] };
    const provider = { fn: null, name: '', consent: false };

    const ctxKey = c => [c && c.cid, c && c.uid].join('|');
    const reply = (status, text, extra = {}) => ({ status, text, engine: ENGINE, ...extra });
    const audit = (cmd, status) => { state.audit.push({ ts: Date.now(), action: cmd && cmd.action, status }); if (state.audit.length > maxAudit) state.audit.shift(); };
    const chip = (label, command) => ({ label, command });

    function reset() { state.epoch++; state.last = null; state.audit = []; }
    function setProvider(p) {
      if (!p) { provider.fn = null; provider.name = ''; provider.consent = false; return; }
      if (typeof p.resolve !== 'function') throw new Error('Fournisseur invalide');
      provider.fn = p.resolve; provider.name = String(p.name || 'externe'); provider.consent = p.consent === true;   // opt-in explicite
    }

    async function sessionContext() {
      const ctx = await host.context();
      if (!ctx || !ctx.ready || !ctx.uid) return null;
      const key = ctxKey(ctx);
      if (state.key !== null && state.key !== key) reset();
      state.key = key;
      return ctx;
    }
    const sameContext = async (ctx) => { const now = await host.context(); return !!now && ctxKey(now) === ctxKey(ctx); };

    // résolution d'un projet à partir de mots (uniquement parmi les projets autorisés par l'hôte)
    async function resolveProject(words, ctx) {
      const list = (await host.listProjects(ctx)) || [];
      const ws = words.map(normalize).filter(w => w.length >= 3);
      if (!ws.length) return { list, match: [] };
      const scored = list.map(p => { const n = normalize(p.name || ''); return { p, score: ws.reduce((a, w) => a + (n.includes(w) ? 1 : 0), 0) }; }).filter(x => x.score > 0);
      const top = Math.max(0, ...scored.map(x => x.score));
      return { list, match: scored.filter(x => x.score === top).map(x => x.p) };
    }

    // dossiers de Plans (niveaux/zones) : correspondance exacte sur les noms réels du projet, jamais codée en dur
    function matchFolders(folders, kind, value) {
      const v = String(value).toLowerCase(), comp = s => normalize(s).replace(/[\s\-_.]/g, '');
      const out = [];
      for (const f of folders) {
        const n = comp(f.name);
        if (kind === 'zone') { if (new RegExp('(?:zone|secteur|bloc|block|منطقه|زون)' + v + '(?!\\d)').test(n)) out.push(f); }
        else if (kind === 'level') {
          if (n === comp(v) || n === 'r+' + v.replace(/^r\+?/, '') && /^r/.test(v)) out.push(f);
          else if (/^\d+$/.test(v) && new RegExp('(?:niveau|niv|etage|level)' + v + '(?!\\d)|^r\\+' + v + '(?!\\d)').test(n)) out.push(f);
          else if (new RegExp('(?:^|[^a-z0-9])' + comp(v).replace(/[+\-.]/g, '\\$&') + '(?!\\d)').test(n) && comp(v).length >= 3) out.push(f);
        }
      }
      return out;
    }

    async function execute(command, ctx, lang) {
      const v = validateCommand(command);
      if (!v.ok) return reply('unsupported', T(lang, 'unsupported'), { error: v.error });
      const cmd = v.command, def = actionDef(cmd.action);
      if (def.kind === 'mutation') { audit(cmd, 'unsupported'); return reply('unsupported', T(lang, 'mutation', null), { reason: 'mutation_blocked_mvp', actions: [] }); }
      if (def.kind === 'planned') { audit(cmd, 'unsupported'); return reply('unsupported', T(lang, 'planned', def.roadmap), { reason: 'planned' }); }
      if (def.kind === 'system') return reply('success', '', {});
      // droits réels à chaque action, puis revalidation du contexte juste avant l'exécution
      const auth = await host.authorize(def, cmd.args, ctx);
      if (!auth || auth.ok !== true) { audit(cmd, 'denied'); return reply('denied', auth && auth.reason === 'project' ? T(lang, 'noProject') : T(lang, 'denied', host.label ? host.label(def, lang) : def.id), { reason: auth && auth.reason }); }
      if (!(await sameContext(ctx))) { audit(cmd, 'cancelled'); return reply('cancelled', T(lang, 'cancelledCtx')); }
      let res;
      try { res = await host.run(def, cmd.args, ctx, lang); } catch (e) { audit(cmd, 'failed'); return reply('unsupported', T(lang, 'failed'), { error: 'exception' }); }
      if (!res || typeof res.status !== 'string') { audit(cmd, 'failed'); return reply('unsupported', T(lang, 'failed'), { error: 'no_result' }); }
      audit(cmd, res.status);
      state.last = { action: cmd.action, args: { ...cmd.args } };
      return reply(res.status, res.text || '', { destination: res.destination, entityIds: res.entityIds || [], source: res.source || 'app', results: res.results, actions: res.actions || [], filtersApplied: res.filtersApplied, data: res.data });
    }

    // construit les puces d'ambiguïté : chaque puce est une commande STRUCTURÉE (jamais du texte réinterprété)
    async function projectChips(command, ctx, lang) {
      const list = ((await host.listProjects(ctx)) || []).slice(0, 6);
      return list.map(p => chip(p.name, { action: command.action, args: { ...command.args, projectId: p.id } }));
    }

    async function ask(text, askOpts = {}) {
      const myEpoch = ++state.epoch;
      const p = parse(text), lang = askOpts.lang || p.lang;
      const ctx = await sessionContext();
      if (!ctx) return reply('denied', T(lang, 'deniedGeneric'), { reason: 'no_session', lang });
      const done = r => (state.epoch === myEpoch ? { lang, intent: p.kind, ...r } : reply('cancelled', T(lang, 'cancelledCtx'), { lang }));

      switch (p.kind) {
        case 'greeting': return done(reply('success', T(lang, 'greeting'), { actions: suggestions(ctx, lang) }));
        case 'thanks': return done(reply('success', T(lang, 'thanks')));
        case 'cancel': return done(reply('clarify', T(lang, 'cancelled')));
        case 'negated': return done(reply('clarify', T(lang, 'negated')));
        case 'help': return done(reply('success', await helpText(ctx, lang), { actions: suggestions(ctx, lang) }));
        case 'mutation': {
          const tk = (p.targets || [])[0], tdef = tk ? actionDef('open_' + tk) : null;
          const label = tdef && host.label ? host.label(tdef, lang) : null;
          audit({ action: 'prepare_change' }, 'unsupported');
          const chips = [];
          if (tdef) chips.push(chip(label, { action: tdef.id, args: {} }));
          return done(reply('unsupported', T(lang, 'mutation', label), { reason: 'mutation_blocked_mvp', actions: chips }));
        }
        case 'ambiguous': {
          const a = p.ambiguity;
          if (a.type === 'target') {
            const chips = a.values.map(k => chip(host.label ? host.label(actionDef('open_' + k), lang) : k, { action: 'open_' + k, args: {} }));
            return done(reply('clarify', T(lang, 'clarifyMulti', a.values.map(k => host.label ? host.label(actionDef('open_' + k), lang) : k).join(' / ')), { actions: chips }));
          }
          const act = p.intents[0] ? p.intents[0].action : 'open_plans';
          const chips = a.values.map(val => chip(`${a.type} ${val}`, { action: act, args: { [a.type]: val } }));
          return done(reply('clarify', T(lang, 'clarifyMulti', a.values.map(val => `${a.type} ${val}`).join(' / ')), { actions: chips }));
        }
        case 'entity_only': {
          const last = state.last && /^open_/.test(state.last.action) ? state.last.action : null;
          if (last) return done(await execute({ action: last, args: { ...p.args } }, ctx, lang));
          const keys = ['plans', 'tracking', 'bim'];
          const chips = keys.map(k => chip(host.label(actionDef('open_' + k), lang), { action: 'open_' + k, args: { ...p.args } }));
          return done(reply('clarify', T(lang, 'clarifyEntity'), { actions: chips }));
        }
        case 'project_candidate':
        case 'project_ref': {
          const { list, match } = await resolveProject(p.projectWords, ctx);
          if (state.epoch !== myEpoch) return done(reply('cancelled', ''));
          if (match.length === 1) return done(await execute({ action: 'open_project', args: { projectId: match[0].id } }, ctx, lang));
          if (match.length > 1) return done(reply('clarify', T(lang, 'clarifyProject'), { actions: match.slice(0, 6).map(m => chip(m.name, { action: 'open_project', args: { projectId: m.id } })) }));
          if (p.kind === 'project_ref') return done(reply('not_found', T(lang, 'notFound', p.projectWords.join(' ') || 'projet'), { actions: list.slice(0, 6).map(m => chip(m.name, { action: 'open_project', args: { projectId: m.id } })) }));
          break;
        }
        case 'command': {
          if (p.intents.length === 1) {
            let cmd = { action: p.intents[0].action, args: { ...p.intents[0].args } };
            const def = actionDef(cmd.action);
            // contexte : projet courant, sinon un seul projet possible, sinon on demande
            if (def.needsProject && !ctx.projectId && !cmd.args.projectId) {
              const list = (await host.listProjects(ctx)) || [];
              if (!list.length) return done(reply('denied', T(lang, 'noProject'), { reason: 'project' }));
              if (list.length === 1) cmd.args.projectId = list[0].id;
              else return done(reply('clarify', T(lang, 'clarifyProject'), { actions: list.slice(0, 6).map(m => chip(m.name, { ...cmd, args: { ...cmd.args, projectId: m.id } })) }));
            }
            // niveaux / zones : on résout parmi les dossiers réels du projet courant
            if (cmd.action === 'open_plans' && (cmd.args.zone || cmd.args.level)) {
              const pid = cmd.args.projectId || ctx.projectId, folders = (await host.listLevels(pid, ctx)) || [];
              const kind = cmd.args.zone ? 'zone' : 'level', val = cmd.args[kind], hits = matchFolders(folders, kind, val);
              if (hits.length === 0) return done(reply('not_found', T(lang, 'zoneNotFound', `${kind === 'zone' ? 'zone' : 'niveau'} ${val}`), { actions: [chip(host.label(actionDef('open_plans'), lang), { action: 'open_plans', args: pid && pid !== ctx.projectId ? { projectId: pid } : {} })] }));
              if (hits.length > 1) return done(reply('clarify', T(lang, 'clarifyMulti', hits.slice(0, 4).map(h => h.name).join(' / ')), { actions: hits.slice(0, 6).map(h => chip(h.name, { action: 'open_plans', args: { folderId: h.id, ...(cmd.args.projectId ? { projectId: cmd.args.projectId } : {}) } })) }));
              cmd = { action: 'open_plans', args: { folderId: hits[0].id, ...(cmd.args.projectId ? { projectId: cmd.args.projectId } : {}) } };
            }
            if (cmd.action === 'search_docs' && !cmd.args.query) return done(reply('clarify', T(lang, 'unknown')));
            return done(await execute(cmd, ctx, lang));
          }
          break;
        }
        default: break;
      }
      // inconnu : fournisseur optionnel (jamais par défaut), sinon clarification
      if (provider.fn && provider.consent && askOpts.allowProvider !== false) {
        try {
          const proposed = await provider.fn(String(text).slice(0, 400), { lang, projectId: ctx.projectId, section: ctx.section });
          const v = validateCommand(proposed);
          if (v.ok && state.epoch === myEpoch) { const r = await execute(v.command, ctx, lang); return done({ ...r, via: provider.name }); }
        } catch (e) { /* fournisseur indisponible : on retombe sur la clarification locale */ }
      }
      return done(reply('clarify', T(lang, 'unknown'), { actions: suggestions(ctx, lang) }));
    }

    // exécution d'une puce (commande structurée) : mêmes contrôles que pour du texte
    async function run(command, runOpts = {}) {
      const myEpoch = ++state.epoch;
      const ctx = await sessionContext(), lang = runOpts.lang || 'fr';
      if (!ctx) return reply('denied', T(lang, 'deniedGeneric'), { reason: 'no_session' });
      const r = await execute(command, ctx, lang);
      return state.epoch === myEpoch ? { lang, ...r } : reply('cancelled', T(lang, 'cancelledCtx'), { lang });
    }

    function suggestions(ctx, lang) {
      const keys = ['plans', 'tracking', 'tasks', 'photos'];
      const out = [];
      for (const k of keys) { const def = actionDef('open_' + k); if (def && host.suggest && host.suggest(def, ctx) === false) continue; out.push(chip(host.label(def, lang), { action: def.id, args: {} })); }
      if (host.suggest ? host.suggest(actionDef('summary'), ctx) !== false : true) out.push(chip({ ar: 'ملخص المشروع', fr: 'Résumé du projet', en: 'Project summary' }[lang] || 'Résumé', { action: 'summary', args: {} }));
      return out;
    }
    async function helpText(ctx, lang) {
      const rows = [];
      for (const def of listActions()) {
        if (def.kind !== 'navigation' || !def.target) continue;
        const auth = await host.authorize(def, {}, ctx).catch(() => ({ ok: false }));
        if (auth && auth.ok) rows.push('• ' + host.label(def, lang));
      }
      rows.push('• ' + ({ ar: 'ملخص وأرقام (reserves، photos، plans)', fr: 'Résumé et chiffres (réserves, photos, plans)', en: 'Summary and figures (tasks, photos, plans)' }[lang]));
      rows.push('• ' + ({ ar: 'البحث فـ plans، reserves، PV، rapports', fr: 'Recherche dans plans, réserves, PV, rapports', en: 'Search plans, tasks, forms, reports' }[lang]));
      return T(lang, 'help', rows.join('\n'));
    }

    return { ask, run, reset, setProvider, parse, auditLog: () => state.audit.slice(), context: () => state.key, engine: ENGINE };
  }

  return { VERSION, ENGINE, normalize, parse, createAssistant, registerAction, listActions, actionDef, validateCommand, TARGETS, T, matchFoldersForTest: null };
});
