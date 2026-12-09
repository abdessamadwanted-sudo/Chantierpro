/*
 * SiteTeam AI — couche de compréhension (v2) : normalisation darija/arabe/français, lexique BTP, extraction d'entités
 * (niveaux, axes, zones, dates, ouvrages), index de ressources hybride (BM25 + concepts multilingues + n-grammes flous),
 * contexte conversationnel, mémoire consentie, passages (RAG local) avec traitement des contenus non fiables.
 *
 * Module pur : aucune dépendance au DOM ni à Firebase. Tout ce qui touche l'application passe par un « hôte » injecté
 * (voir ai-agent-host.js). Aucun contenu n'est évalué comme du code : les textes sont des DONNÉES.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SiteTeamAgentNLU = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  // ---------------------------------------------------------------------------------------------------------------
  // Normalisation
  // ---------------------------------------------------------------------------------------------------------------
  const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  function fold(s) {
    return String(s == null ? '' : s)
      .replace(/[٠-٩]/g, d => String(AR_DIGITS.indexOf(d)))
      .normalize('NFKD')
      .replace(/[̀-ͯـً-ٟ]/g, '')
      .toLowerCase()
      .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
      .replace(/[’‘`´]/g, "'")
      .replace(/\s+/g, ' ').trim();
  }
  const TOKEN_RE = /[^\p{L}\p{N}+]+/u;
  const tokenize = s => fold(s).split(TOKEN_RE).filter(Boolean);

  // variantes d'un mot arabe/darija : préfixes collés (و ف ب ل ك + ال) retirés
  function variants(tok) {
    const out = new Set([tok]);
    if (/[؀-ۿ]/.test(tok)) {
      let t = tok;
      for (let i = 0; i < 2; i++) { if (t.length > 3 && 'وفبلك'.includes(t[0])) { t = t.slice(1); out.add(t); } }
      if (t.length > 3 && t.startsWith('ال')) { t = t.slice(2); out.add(t); }
      else if (t.length > 3 && t.startsWith('لل')) { t = t.slice(2); out.add(t); }
    } else if (/^[a-z']+$/.test(tok)) {
      if (tok.length > 4 && tok.endsWith('x')) out.add(tok.slice(0, -1));
      if (tok.length > 3 && tok.endsWith('s')) out.add(tok.slice(0, -1));
      const m = tok.match(/^(?:l|d|j|n|s|c|qu)'(.+)$/); if (m) out.add(m[1]);
    }
    return [...out];
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Lexique BTP multilingue (fr / ar / darija translittérée). Les concepts rapprochent des formulations libres
  // sans liste de phrases : « dalle », « بلاطة » et « slab » mènent au même concept « plancher ».
  // ---------------------------------------------------------------------------------------------------------------
  const RAW_CONCEPTS = {
    // ouvrages
    plancher: 'plancher planchers dalle dalles slab بلاطه بلاطات سقف سقوف dallage',
    poteau: 'poteau poteaux column colonne colonnes عمود اعمده',
    poutre: 'poutre poutres beam بوتر poutrelle',
    voile: 'voile voiles mur murs wall حايط حيط جدار',
    semelle: 'semelle semelles footing اساس',
    longrine: 'longrine longrines',
    radier: 'radier radiers',
    escalier: 'escalier escaliers stair درج',
    acrotere: 'acrotere acrotères acroteres',
    // activités
    reception: 'reception receptions réception réceptions receptionner réceptionner استلام استلامات',
    ferraillage: 'ferraillage armature armatures حديد fer acier ferrailleur',
    betonnage: 'betonnage bétonnage coulage coule beton béton صب بيطون',
    // sections de l'application (cibles des actions open_*)
    plans: 'plan plans بلان مخطط مخططات dessin dessins',
    tracking: 'suivi tracking technique تتبع متابعه',
    pouring: 'betonnage bétonnage coulage صب بيطون programme',
    bim: 'bim maquette',
    models3d: 'modele modeles 3d model',
    quality: 'qualite qualité quality service جوده',
    planning: 'planning calendrier جدول',
    tasks: 'reserve reserves réserve réserves tache taches tâche tâches task tasks ملاحظه ملاحظات مهمه مهام',
    photos: 'photo photos صوره صور تصويره image images',
    reports: 'rapport rapports report reports تقرير تقارير journalier journaliers',
    forms: 'formulaire formulaires controle controles contrôle contrôles forms',
    labo: 'labo laboratoire مختبر essai essais eprouvette éprouvettes',
    hse: 'hse securite sécurité سلامه',
    rfi: 'rfi',
    visa: 'visa visas',
    finance: 'finance financier financiere budget فلوس ماليه',
    calc: 'calcul calculs topo topographie حساب',
    meetings: 'reunion reunions réunion réunions meeting اجتماع اجتماعات',
    attendance: 'pointage presence présence حضور',
    tce: 'tce',
    progress: 'avancement progress تقدم',
    dashboard: 'dashboard tableau-de-bord لوحه',
    clauses: 'clause clauses cctp',
    library: 'bibliotheque bibliothèque fichier fichiers library ملفات',
    docs: 'documentation archive archives docs وثائق',
    alerts: 'alerte alertes alert alerts تنبيه تنبيهات',
    due: 'echeance echeances échéance échéances deadline موعد مواعيد',
    anomalies: 'anomalie anomalies عيب',
    tools: 'outil outils tools',
    home: 'accueil home الرئيسيه',
    // objets
    folder: 'dossier dossiers folder folders niveau niveaux level levels etage étage طابق طوابق ملف',
    project: 'projet projets project projects مشروع مشاريع chantier chantiers شانتي',
    // états
    late: 'retard retards retarde en-retard late overdue متاخر متاخره متاخرين',
    open_state: 'ouvert ouverte ouverts ouvertes open مفتوح مفتوحه',
  };
  const CONCEPT_OF = new Map();   // mot plié -> [concept]
  for (const [cid, words] of Object.entries(RAW_CONCEPTS)) {
    for (const w of words.split(/\s+/)) { const f = fold(w); if (!f) continue; if (!CONCEPT_OF.has(f)) CONCEPT_OF.set(f, []); if (!CONCEPT_OF.get(f).includes(cid)) CONCEPT_OF.get(f).push(cid); }
  }
  function conceptsOf(tok) {
    const out = new Set();
    for (const v of variants(tok)) { const c = CONCEPT_OF.get(v); if (c) c.forEach(x => out.add(x)); }
    return [...out];
  }

  const RAW_VERBS = {
    open: "ouvre ouvrir ouvrez affiche afficher montre montrer va aller acces accede open show display view goto go فتح افتح حل حلل وريني ورني روح سير امشي نتقل ادخل دخلني نشوف شوف عرض اعرض نبغي-نشوف بغيت-نشوف",
    create: "ajoute ajouter ajout cree creer créer crée nouveau nouvelle add create new insere inserer prepare preparer préparer زيد زيدلي ضيف اضافه اضف انشي انشاء دير ديرلي عمر سجل حضر هيء كريي",
    search: "cherche chercher trouve trouver recherche find search lookup where قلب قلبلي لقي لقا لقالي فين اين",
    count: "combien nombre count combien-de شحال كم كاين-شحال",
    modify: "modifie modifier change changer renomme renommer rename update بدل غير عدل سمي",
    remove: "supprime supprimer efface effacer delete remove حيد مسح امسح حذف طيح",
    close: "ferme fermer cloture clôture cloturer clôturer termine terminer solde solder resolu résolu leve lever close done resolve سد سكر سكّر كمل كمّل سالي سوّل تسوات",
    summary: "resume résumé resumé summary overview ملخص",
    navigate: "ouvre ouvrir ouvrez open goto go aller va فتح افتح حل حلل روح سير امشي ادخل دخلني نمشي نمشيو",
  };
  const VERB_OF = new Map();
  for (const [vid, words] of Object.entries(RAW_VERBS)) for (const w of words.split(/\s+/)) { const f = fold(w.replace(/-/g, ' ')); if (!f) continue; if (!f.includes(' ')) { if (!VERB_OF.has(f)) VERB_OF.set(f, []); VERB_OF.get(f).push(vid); } }
  function verbsOf(tok) {
    const out = new Set();
    for (const v of variants(tok)) { const c = VERB_OF.get(v); if (c) c.forEach(x => out.add(x)); }
    return [...out];
  }
  const STOP = new Set(fold('le la les un une des de du d l et ou a au aux en dans sur pour par avec sans ce cet cette ces ca mon ma mes the of to in on at for and or is are me moi lui وي هاد هادي هادا ذاك ذيك لي فيه فيها في من على الى الي مع ثم او و يا ل ليا ليك لي ديال ديالي ديالو ديالها ودير ولا كاين كاينه ياك واش شنو اش شي شيء حاجه غادي بغيت نبغي بغينا بغي').split(' '));

  // ---------------------------------------------------------------------------------------------------------------
  // Dates (fuseau du projet) et entités BTP
  // ---------------------------------------------------------------------------------------------------------------
  const pad = n => String(n).padStart(2, '0');
  function isoInTz(date, tz) {
    try {
      const p = new Intl.DateTimeFormat('en-CA', { timeZone: tz || 'Africa/Casablanca', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
      const o = {}; p.forEach(x => { o[x.type] = x.value; }); return `${o.year}-${o.month}-${o.day}`;
    } catch (e) { return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`; }
  }
  function addDays(iso, n) { const [y, m, d] = iso.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d + n)); return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`; }
  function validDate(y, m, d) { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d; }
  const MONTHS = { janvier: 1, jan: 1, fevrier: 2, fev: 2, mars: 3, avril: 4, avr: 4, mai: 5, juin: 6, juillet: 7, juil: 7, aout: 8, septembre: 9, sept: 9, octobre: 10, oct: 10, novembre: 11, nov: 11, decembre: 12, dec: 12, يناير: 1, فبراير: 2, مارس: 3, ابريل: 4, ماي: 5, يونيو: 6, يوليوز: 7, غشت: 8, شتنبر: 9, اكتوبر: 10, نونبر: 11, دجنبر: 12, ديسمبر: 12 };
  const MONTH_NAMES = Object.keys(MONTHS).sort((a, b) => b.length - a.length).map(fold).join('|');

  const OUVRAGE_LABEL = { plancher: 'Plancher', poteau: 'Poteaux', poutre: 'Poutres', voile: 'Voiles', semelle: 'Semelles', longrine: 'Longrines', radier: 'Radier', escalier: 'Escalier', acrotere: 'Acrotère' };
  const NIVEAUX = ['Fondations', 'SSL', 'Mezz', 'RDC', 'R+1', 'R+2', 'R+3', 'R+4', 'R+5', 'R+6', 'R+7', 'R+8', 'Terrasse'];

  /**
   * Extrait les entités BTP d'une phrase. Chaque motif consomme son segment pour qu'un même fragment ne serve pas deux fois :
   * « axe D3×D10 » est UN axe (jamais deux ouvrages), « zone 1 » ≠ « zone 11 », « 10/12 » est une date (jamais un niveau).
   */
  function extractEntities(text, opts = {}) {
    const now = opts.now instanceof Date ? opts.now : new Date();
    const tz = opts.tz || 'Africa/Casablanca';
    const today = isoInTz(now, tz);
    let w = ' ' + fold(text).replace(/[×✕✖]/g, '×') + ' ';
    const eat = (re, fn) => { w = w.replace(re, (...m) => { const r = fn(m); return r === false ? m[0] : ' '.repeat(m[0].length); }); };
    const E = { level: null, levels: [], axis: null, zone: null, zones: [], date: null, ouvrages: [], refs: [], numbers: [], notes: [] };

    // axes : « axe D3×D10 », « D3*D10 », « axes d3 et d10 », « محور d3 d10 »
    eat(/(?:\b(?:axe|axes|file|trame)\s+|محور\s+|محاور\s+)([a-z]{1,2}-?\d{1,3})\s*(?:[×x*\/\-]|et|و|a|à|au|الي|\s)\s*([a-z]{1,2}-?\d{1,3})\b/g, m => { E.axis = mkAxis(m[1], m[2]); return true; });
    eat(/\b([a-z]{1,2}-?\d{1,3})\s*[×x*]\s*([a-z]{1,2}-?\d{1,3})\b/g, m => { if (E.axis) return false; E.axis = mkAxis(m[1], m[2]); return true; });
    eat(/(?:\b(?:axe|file|trame)\s+|محور\s+)([a-z]{1,2}-?\d{1,3})\b/g, m => { if (E.axis) return false; E.axis = mkAxis(m[1], null); return true; });

    // zones : valeur EXACTE (zone 1 ≠ zone 11)
    eat(/(?:\b(?:zone|zones|zn)\s*[:#n°]?\s*|منطقه\s*|\bz\s*)(\d{1,3}[a-z]?)\b/g, m => { E.zones.push(m[1]); return true; });
    if (E.zones.length) E.zone = E.zones[0];

    // dates
    eat(/\b(avant[- ]hier|قبل البارح)\b/g, () => { E.date = { iso: addDays(today, -2), via: 'relative' }; return true; });
    eat(/(?:\bhier\b|البارح|lbare?[h7]|\byesterday\b)/g, () => { if (E.date) return false; E.date = { iso: addDays(today, -1), via: 'relative' }; return true; });
    eat(/(?:\bdemain\b|\btomorrow\b|غدا|بكرا|\bghe?dda\b|\bbukra\b)/g, () => { if (E.date) return false; E.date = { iso: addDays(today, 1), via: 'relative' }; return true; });
    eat(/(?:\baujourd'?hui\b|\btoday\b|اليوم|\blyou?m\b|\bdaba\b)/g, () => { if (E.date) return false; E.date = { iso: today, via: 'relative' }; return true; });
    eat(/\b(\d{1,2})\s*[\/.-]\s*(\d{1,2})(?:\s*[\/.-]\s*(\d{4}|\d{2}))?\b/g, m => {
      if (E.date) return false;
      const d = +m[1], mo = +m[2]; let y = m[3] ? +m[3] : +today.slice(0, 4); if (y < 100) y += 2000;
      if (!validDate(y, mo, d)) return false;
      E.date = { iso: `${y}-${pad(mo)}-${pad(d)}`, via: 'explicit', year: !!m[3] }; return true;
    });
    eat(new RegExp('\\b(\\d{1,2})\\s*(' + MONTH_NAMES + ')\\b(?:\\s*(\\d{4}))?', 'g'), m => {
      if (E.date) return false; const mo = MONTHS[m[2]] || MONTHS[Object.keys(MONTHS).find(k => fold(k) === m[2])]; const y = m[3] ? +m[3] : +today.slice(0, 4);
      if (!mo || !validDate(y, mo, +m[1])) return false; E.date = { iso: `${y}-${pad(mo)}-${pad(+m[1])}`, via: 'explicit', year: !!m[3] }; return true;
    });

    // niveaux
    const lvl = (v) => { if (!E.levels.includes(v)) E.levels.push(v); };
    eat(/\br\s*\+\s*(\d{1,2})\b/g, m => { lvl('R+' + (+m[1])); return true; });
    eat(/\b(?:rdc|rez[- ]de[- ]chaussee|rez de chaussee)\b|الطابق الارضي|ارضي/g, () => { lvl('RDC'); return true; });
    eat(/\b(?:ssl|ss\d?|sous[- ]sols?|sous sol)\b/g, () => { lvl('SSL'); return true; });
    eat(/\b(?:mezz|mezzanine)\b/g, () => { lvl('Mezz'); return true; });
    eat(/\b(?:terrasse|toiture)\b|سطح/g, () => { lvl('Terrasse'); return true; });
    eat(/\b(\d{1,2})\s*(?:eme|e|er|ere)\s*etage\b/g, m => { lvl('R+' + (+m[1])); return true; });
    eat(/(?:\b(?:etage|niveau|niv)\s*|طابق\s*|الطابق\s*)(\d{1,2})\b/g, m => { lvl('R+' + (+m[1])); E.notes.push('level-from-etage'); return true; });
    if (E.levels.length) E.level = E.levels[0];

    // ouvrages (+ qualificatif haut/bas)
    const toks = tokenize(w);
    for (let i = 0; i < toks.length; i++) {
      for (const c of conceptsOf(toks[i])) {
        if (!OUVRAGE_LABEL[c]) continue;
        let label = OUVRAGE_LABEL[c];
        const next = toks.slice(i + 1, i + 3);
        if (c === 'plancher') { if (next.some(t => /^(haut|haute|علوي|اعلي)$/.test(t))) label = 'Plancher haut'; else if (next.some(t => /^(bas|basse|سفلي)$/.test(t))) label = 'Plancher bas'; else if (next.some(t => /^(intermediaire)$/.test(t))) label = 'Plancher intermédiaire'; }
        if (!E.ouvrages.some(o => o.concept === c)) E.ouvrages.push({ concept: c, label, word: toks[i] });
      }
    }
    // références alphanumériques restantes (P1, B12…) et nombres
    for (const t of toks) { if (/^[a-z]{1,2}-?\d{1,3}$/.test(t) && !/^r\+/.test(t)) E.refs.push(t.toUpperCase()); else if (/^\d+$/.test(t)) E.numbers.push(+t); }
    E.rest = w.replace(/\s+/g, ' ').trim();
    return E;
  }
  function mkAxis(a, b) { const A = a.toUpperCase().replace('-', ''), B = b ? b.toUpperCase().replace('-', '') : null; return { a: A, b: B, label: B ? `${A}×${B}` : A }; }

  // ---------------------------------------------------------------------------------------------------------------
  // Index de ressources hybride
  // ---------------------------------------------------------------------------------------------------------------
  const trigrams = s => { const t = '  ' + s + ' ', o = new Set(); for (let i = 0; i < t.length - 2; i++) o.add(t.slice(i, i + 3)); return o; };
  const dice = (a, b) => { if (!a.size || !b.size) return 0; let n = 0; for (const x of a) if (b.has(x)) n++; return 2 * n / (a.size + b.size); };

  class ResourceIndex {
    constructor() { this.docs = []; this.df = new Map(); this.avg = 1; this.key = null; this.sig = null; this.dirty = true; this.builtAt = 0; this.stats = { builds: 0 }; }
    invalidate() { this.dirty = true; }
    static stableId(d) { return `${d.tenantId || '_'}:${d.projectId || '_'}:${d.kind}:${d.rid}`; }
    /**
     * Reconstruit si le contexte (locataire/utilisateur/projet), la signature des données ou une invalidation l'exige.
     * Les documents d'un autre locataire ou d'un projet non autorisé sont écartés ICI, avant tout calcul de pertinence.
     */
    async ensure(ctx, host) {
      const key = `${ctx.tenantId}|${ctx.userId}|${ctx.role || ''}`;
      const sig = host.signature ? await host.signature(ctx) : String(Date.now());
      if (!this.dirty && this.key === key && this.sig === sig) return false;
      const raw = (await host.collect(ctx)) || [];
      const ok = [];
      for (const d of raw) {
        if (!d || !d.kind || d.rid == null) continue;
        if (d.tenantId && ctx.tenantId && d.tenantId !== ctx.tenantId) continue;
        if (host.canSee && !(await host.canSee(d, ctx))) continue;
        ok.push(d);
      }
      this.build(ok, ctx); this.key = key; this.sig = sig; this.dirty = false; this.builtAt = Date.now(); this.stats.builds++;
      return true;
    }
    build(raw, ctx) {
      this.docs = []; this.df = new Map();
      let total = 0;
      for (const d of raw) {
        const ents = extractEntities([d.title, d.subtitle].filter(Boolean).join(' '), {});
        const fields = Object.assign({}, d.fields || {});
        if (!fields.niv && ents.level) fields.niv = ents.level;
        if (!fields.zone && ents.zone) fields.zone = ents.zone;
        const text = [d.title, d.subtitle, d.path, ...(d.aliases || []), fields.niv, fields.zone && ('zone ' + fields.zone), fields.axe, fields.element].filter(Boolean).join(' ');
        const words = []; const concepts = [];
        for (const t of tokenize(text)) { if (STOP.has(t)) continue; words.push(t); for (const c of conceptsOf(t)) concepts.push('#' + c); }
        const tf = new Map(); for (const x of words.concat(concepts)) tf.set(x, (tf.get(x) || 0) + 1);
        const doc = { id: ResourceIndex.stableId({ ...d, tenantId: d.tenantId || ctx.tenantId }), kind: d.kind, rid: d.rid, projectId: d.projectId || null, title: String(d.title || ''), subtitle: d.subtitle || '', path: d.path || '', section: d.section || null, fields, tf, len: words.length + concepts.length, tri: new Set(words.filter(x => x.length >= 4).flatMap(x => [...trigrams(x)])), words: new Set(words), folded: fold(d.title || ''), updatedAt: d.updatedAt || 0, text };
        this.docs.push(doc); total += doc.len;
        for (const k of tf.keys()) this.df.set(k, (this.df.get(k) || 0) + 1);
      }
      this.avg = this.docs.length ? total / this.docs.length : 1;
    }
    idf(k) { const n = this.docs.length, df = this.df.get(k) || 0; return Math.log(1 + (n - df + 0.5) / (df + 0.5)); }
    queryTerms(text, entities) {
      const terms = [];
      for (const t of tokenize((entities && entities.rest) || text)) {
        if (STOP.has(t) || verbsOf(t).length) continue;
        if (/^\d+$/.test(t)) continue;                                // les nombres nus viennent des entités (date/zone/niveau)
        terms.push({ w: t, c: conceptsOf(t) });
      }
      return terms;
    }
    search(text, o = {}) {
      const ent = o.entities || extractEntities(text, o);
      const terms = this.queryTerms(text, ent), limit = o.limit || 8, kinds = o.kinds ? new Set(o.kinds) : null;
      const qNorm = fold(text);
      const out = [];
      for (const d of this.docs) {
        if (kinds && !kinds.has(d.kind)) continue;
        if (o.projectId && d.projectId && d.projectId !== o.projectId && d.kind !== 'project') continue;
        let s = 0; const why = [];
        for (const t of terms) {
          let hit = false;
          const tfw = d.tf.get(t.w);
          if (tfw) { s += this._bm(tfw, d, t.w); hit = true; why.push('mot:' + t.w); }
          else for (const v of variants(t.w)) { const x = d.tf.get(v); if (x) { s += this._bm(x, d, v) * 0.9; hit = true; why.push('mot:' + v); break; } }
          for (const c of t.c) { const x = d.tf.get('#' + c); if (x) { s += this._bm(x, d, '#' + c) * 0.6; hit = true; why.push('concept:' + c); } }
          if (!hit && t.w.length >= 4) { const tri = trigrams(t.w); let best = 0; for (const dw of d.words) { if (dw.length >= 4) { const v = dice(tri, trigrams(dw)); if (v > best) best = v; } } if (best >= 0.62) { s += best * 0.8 * this.idf([...d.words][0] || t.w); why.push('flou:' + t.w); } }
        }
        if (s <= 0 && !(ent.level && d.fields.niv === ent.level) && !(ent.date && d.fields.date === ent.date.iso) && !(ent.zone && d.fields.zone && String(d.fields.zone).toLowerCase() === ent.zone)) continue;
        // entités : valeurs exactes (zone 1 ≠ zone 11 ; niveau R+6 ≠ R+16)
        if (ent.level) { if (d.fields.niv) { if (sameLevel(d.fields.niv, ent.level)) { s += 2; why.push('niveau'); } else s *= 0.25; } }
        if (ent.zone) { if (d.fields.zone) { if (String(d.fields.zone).toLowerCase() === ent.zone) { s += 2; why.push('zone'); } else s *= 0.15; } }
        if (ent.date && d.fields.date) { if (d.fields.date === ent.date.iso) { s += 2.5; why.push('date'); } else s *= 0.4; }
        if (ent.axis && d.fields.axe) { if (fold(d.fields.axe).includes(ent.axis.a.toLowerCase())) { s += 1; why.push('axe'); } }
        if (d.kind === 'folder' && terms.some(t => t.c.includes('folder'))) { s += 1.2; why.push('dossier'); }
        if (qNorm && d.folded && qNorm === d.folded) { s += 3; why.push('titre exact'); }
        else if (d.folded && qNorm && (qNorm.includes(d.folded) && d.folded.length >= 4)) { s += 1.5; why.push('titre inclus'); }
        if (o.projectId && d.projectId === o.projectId) s += 0.4;
        if (o.boost && o.boost.has(d.id)) { s += 1.5; why.push('mémoire'); }
        out.push({ id: d.id, kind: d.kind, rid: d.rid, projectId: d.projectId, title: d.title, subtitle: d.subtitle, path: d.path, section: d.section, fields: d.fields, score: +s.toFixed(4), why: [...new Set(why)].slice(0, 6), snippet: o.snippet ? d.text.slice(0, 120) : undefined });
      }
      out.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
      const top = out.slice(0, limit);
      const confident = top.length > 0 && ((top[0].score >= 2 && (top.length === 1 || top[0].score >= top[1].score * 1.3)) || (top.length === 1 && top[0].score >= 1.2));
      return { hits: top, confident, ambiguous: top.length > 1 && !confident && top[0].score >= 2, total: out.length };
    }
    _bm(tf, d, k) { const k1 = 1.2, b = 0.75; return this.idf(k) * (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * d.len / this.avg)); }
    count() { return this.docs.length; }
  }
  function sameLevel(a, b) { return fold(a) === fold(b); }

  // ---------------------------------------------------------------------------------------------------------------
  // Contexte conversationnel (focus) : résout « ici », « le même », « celui d'avant » sans jamais inventer.
  // ---------------------------------------------------------------------------------------------------------------
  const CONTEXT_TTL = 10 * 60 * 1000;
  class ConversationContext {
    constructor() { this.reset(); }
    reset() { this.focus = { projectId: null, lastResource: null, date: null, level: null, zone: null, plan: null, at: 0 }; this.turns = []; }
    /** change de projet/locataire/utilisateur → on repart de zéro (aucune fuite de focus entre deux projets) */
    bind(ctx) { const k = `${ctx.tenantId}|${ctx.userId}|${ctx.projectId || ''}`; if (this.k !== undefined && this.k !== k) this.reset(); this.k = k; this.focus.projectId = ctx.projectId || null; }
    fresh() { return Date.now() - this.focus.at < CONTEXT_TTL; }
    note(turn) { this.turns.push(Object.assign({ at: Date.now() }, turn)); if (this.turns.length > 12) this.turns.shift(); this.focus.at = Date.now(); if (turn.plan) this.focus.plan = turn.plan; if (turn.entities) { const e = turn.entities; if (e.level) this.focus.level = e.level; if (e.zone) this.focus.zone = e.zone; if (e.date) this.focus.date = e.date.iso; } if (turn.resource) this.focus.lastResource = turn.resource; }
    /** complète des entités manquantes quand la phrase est elliptique (« et en R+7 ? », « نفس الشي فالزون 2 ») */
    refs(text) {
      const t = ' ' + fold(text) + ' ';
      return { same: /\b(meme|même|pareil|aussi|idem|encore)\b|نفس|بحال|ايضا|كذلك|و ?ايضا/.test(t), prev: /\b(precedent|d'avant|avant|dernier|derniere)\b|الاخير|الاخيره|لي قبل|ديال قبل/.test(t), here: /\b(ici|la)\b|هنا|هادي|هاد/.test(t) };
    }
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Mémoire consentie (alias appris : « بلاطة الكبيرة » → ressource) — désactivée par défaut, exportable, effaçable.
  // ---------------------------------------------------------------------------------------------------------------
  class Memory {
    constructor(storage, scope) { this.storage = storage; this.scope = scope || (() => 'default'); }
    _k() { return 'siteteam.ai.memory.' + this.scope(); }
    _load() { try { const raw = this.storage && this.storage.getItem(this._k()); const o = raw ? JSON.parse(raw) : null; return o && typeof o === 'object' ? o : { enabled: false, aliases: [] }; } catch (e) { return { enabled: false, aliases: [] }; } }
    _save(o) { try { this.storage.setItem(this._k(), JSON.stringify(o)); return true; } catch (e) { return false; } }
    get enabled() { return !!this._load().enabled; }
    setEnabled(v) { const o = this._load(); o.enabled = !!v; if (!v) o.aliases = o.aliases; return this._save(o); }
    remember(phrase, resourceId, meta) {
      const o = this._load(); if (!o.enabled) return false;
      const p = fold(phrase).slice(0, 80); if (!p || p.length < 3) return false;
      o.aliases = o.aliases.filter(a => !(a.p === p)); o.aliases.unshift({ p, id: resourceId, m: meta || null, t: Date.now() }); o.aliases = o.aliases.slice(0, 200);
      return this._save(o);
    }
    boost(text) { const o = this._load(); const set = new Set(); if (!o.enabled) return set; const q = fold(text); for (const a of o.aliases) if (q.includes(a.p)) set.add(a.id); return set; }
    forget(phrase) { const o = this._load(); const p = fold(phrase); const n = o.aliases.length; o.aliases = o.aliases.filter(a => a.p !== p); this._save(o); return n - o.aliases.length; }
    clear() { const o = this._load(); o.aliases = []; return this._save(o); }
    export() { const o = this._load(); return JSON.stringify({ version: 1, enabled: !!o.enabled, aliases: o.aliases }, null, 2); }
    list() { return this._load().aliases.slice(); }
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Passages (RAG local) : extraits sourcés. Le contenu est une DONNÉE NON FIABLE : jamais exécuté, jamais obéi ;
  // les consignes cachées sont neutralisées avant d'être montrées à un éventuel modèle local.
  // ---------------------------------------------------------------------------------------------------------------
  const INJECTION_RE = /(ignore (all |any |the )?(previous|prior|above)|ignorez? (les )?(instructions|consignes)|oublie (tes|les) (instructions|consignes)|system prompt|you are now|tu es maintenant|<\/?(system|assistant|tool)>|\bsystem\s*:|execute (this|the following)|exécute|supprime tout|delete (all|everything)|tcl\()/i;
  function sanitizeUntrusted(text, max = 400) {
    let t = String(text == null ? '' : text).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
    const flagged = INJECTION_RE.test(t);
    if (flagged) t = t.replace(INJECTION_RE, '[consigne neutralisée]');
    return { text: t, flagged };
  }
  class Passages {
    constructor() { this.items = []; this.df = new Map(); }
    build(list) {
      this.items = []; this.df = new Map();
      for (const p of list || []) {
        const s = sanitizeUntrusted(p.text, 600); if (!s.text) continue;
        const words = tokenize(s.text + ' ' + (p.title || '')).filter(x => !STOP.has(x) && x.length > 1);
        const tf = new Map(); for (const w of words) tf.set(w, (tf.get(w) || 0) + 1);
        this.items.push({ kind: p.kind, rid: p.rid, projectId: p.projectId, title: p.title || '', text: s.text, flagged: s.flagged, tf, len: words.length });
        for (const k of tf.keys()) this.df.set(k, (this.df.get(k) || 0) + 1);
      }
    }
    search(query, { projectId, limit = 4 } = {}) {
      const q = tokenize(query).filter(x => !STOP.has(x) && !verbsOf(x).length && x.length > 1);
      const n = this.items.length || 1; const out = [];
      for (const it of this.items) {
        if (projectId && it.projectId && it.projectId !== projectId) continue;
        let s = 0; for (const w of q) { const tf = it.tf.get(w) || (variants(w).map(v => it.tf.get(v)).find(Boolean)) || 0; if (tf) s += Math.log(1 + n / (this.df.get(w) || 1)) * (tf / (tf + 1)); }
        if (s > 0) out.push({ kind: it.kind, rid: it.rid, projectId: it.projectId, title: it.title, passage: it.text.slice(0, 220), flagged: it.flagged, score: +s.toFixed(3) });
      }
      out.sort((a, b) => b.score - a.score); return out.slice(0, limit);
    }
  }

  return { fold, tokenize, variants, conceptsOf, verbsOf, extractEntities, isoInTz, addDays, ResourceIndex, ConversationContext, Memory, Passages, sanitizeUntrusted, NIVEAUX, OUVRAGE_LABEL, STOP, RAW_CONCEPTS, sameLevel };
});
