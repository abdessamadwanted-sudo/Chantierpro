/* Quantum Glass 360° : navigation par arborescence réelle (radial, liste, icônes 3D).
   Composant autonome : il ne lit aucune donnée métier. L'appelant fournit un registre de nœuds
   (identifiants stables = routes existantes, déjà filtrés par les droits) et la fonction d'ouverture.
   Une catégorie ne contient que ses enfants ; une destination finale ouvre immédiatement le vrai module. */
const QuantumNav = (() => {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const THEMES = ['Quantum', 'Amethyst', 'Sapphire', 'Matrix'];
  const VIEWS = [['list', 'Liste'], ['radial', 'Radial']];   // 1.0.365 : « Icônes 3D » retiré de l'interface
  const PALETTE = ['#bd8cff', '#42e4ff', '#64f2b0', '#ffb45e', '#709aff', '#f58bc7'];
  const RING = 8;                       // au-delà, le radial se pagine par groupes (la liste complète reste disponible)
  const CX = 190, CY = 203;
  let uid = 0;
  const instances = new Set();   // graphiques montés (pour appliquer le réglage d'affichage en direct)
  const store = {
    get(key, fallback) { try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; } },
    set(key, value) { try { localStorage.setItem(key, value); } catch { /* stockage indisponible : le choix reste en mémoire */ } },
  };

  const svgInner = markup => String(markup || '').replace(/^[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  function words(label) {
    const text = String(label);
    if (text.length <= 11) return [text];
    const parts = text.split(/\s+/);
    if (parts.length < 2) return [text];
    let best = 1, gap = Infinity;
    for (let i = 1; i < parts.length; i++) {
      const delta = Math.abs(parts.slice(0, i).join(' ').length - parts.slice(i).join(' ').length);
      if (delta < gap) { gap = delta; best = i; }
    }
    return [parts.slice(0, best).join(' '), parts.slice(best).join(' ')];
  }

  /** nodes : [{ id, label, short?, picture, children?: nodes }] ; options.open(id) pour une destination finale. */
  function mount(host, options) {
    let { title = 'SiteTeam', nodes, open } = options;
    const { icon, signal, accent, customKey } = options;
    // 1.0.395 : rendu « Perle » (Service Qualité) — couleurs propres à chaque catégorie (node.color), pas de textes techniques
    // au centre, disques un peu plus petits sur la même orbite, Plans · Éco · micro dans le bas du cadre (footActions).
    const pearl = options.pearl === true, footActions = Array.isArray(options.footActions) ? options.footActions : [];
    // 1.0.376 : racine temporaire (ex. « Tableaux ») affichée DANS le même radial ; la flèche retour ramène à la racine d'origine
    const baseRoot = { title, nodes, open }; let isOverlay = false;
    // Un nœud peut fournir son pictogramme tel quel (node.svg) : utilisé par les services dont les outils portent déjà leur icône.
    const crystal = (key, fallback, cls) => pearl ? globalThis.DockIcons3D?.badge(key, fallback, cls) || fallback : fallback;
    const pic = node => node.svg || icon(node.picture);
    // 1.0.402 — pictogrammes 3D vectoriels (Perle) : tuile arrondie en dégradé de la couleur de la catégorie, extrusion,
    // reflet, glyphe blanc avec ombre portée nette. Tout en SVG : net à toute densité d'écran, aucun flou.
    const hexOf = c => { const m = /^#([0-9a-f]{6})$/i.exec(String(c || '').trim()); return m ? m[1] : '7E22A8'; };
    const mixC = (c, t, to) => { const h = hexOf(c), v = [0, 2, 4].map(k => parseInt(h.slice(k, k + 2), 16)), w = to === 'w' ? 255 : 0;
      return '#' + v.map(x => Math.round(x + (w - x) * t).toString(16).padStart(2, '0')).join(''); };
    const GLYPH = [[/alert|anomal(?!ie)/, 'alert'], [/anomalie/, 'close'], [/ech[eé]ance|d[eé]lai|retard/, 'clock'], [/int[eé]r[eê]t|poi\b|point/, 'pin'], [/photo|image|galerie/, 'camera'],
      [/suivi|technique|technical|reception|r[eé]ception/, 'report'], [/biblio|library|document/, 'book'], [/r[eé]colement/, 'inbox'], [/direction/, 'award'], [/espace/, 'briefcase'],
      [/p[eé]rim[eè]tre|spatial|zone/, 'pin'], [/planning|calend/, 'calendar'], [/plus|more|module/, 'layers'], [/admin/, 'briefcase'], [/chantier|terrain/, 'helmet'], [/resp|qualit/, 'shield'],
      [/[eé]quipe|team|person|vacant|membre/, 'user'], [/ajout|add/, 'plus'], [/plan/, 'plans'], [/labo/, 'flask'], [/topo/, 'ruler'], [/rapport|report/, 'report'], [/tableau/, 'grid']];
    const glyphOf = node => { const k = (String(node.id || '') + ' ' + String(node.label || '')).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      for (const [re, name] of GLYPH) if (re.test(k)) return name; return node.picture || 'grid'; };
    const id = ++uid;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const state = {
      path: [], page: 0, query: '',
      view: getView(),
      theme: 'Quantum', // thème unique (1.0.364) : plus de sélecteur « Design Protocol », on gagne la place
      eco: store.get('st.qg.eco') === '1',
    };
    const el = (parent, tag, cls, text) => {
      const node = document.createElement(tag);
      if (cls) node.className = cls;
      if (text != null) node.textContent = text;
      parent.append(node);
      return node;
    };
    const sv = (parent, tag, attributes = {}, text) => {
      const node = document.createElementNS(NS, tag);
      for (const key in attributes) node.setAttribute(key, attributes[key]);
      if (text != null) node.textContent = text;
      parent.append(node);
      return node;
    };
    const find = (list, target, trail = []) => {
      for (const node of list) {
        if (node.id === target) return [...trail, node];
        const found = node.children && find(node.children, target, [...trail, node]);
        if (found) return found;
      }
      return null;
    };
    const leaves = (list, trail = []) => list.flatMap(node => node.children
      ? leaves(node.children, [...trail, node.label]) : [{ node, trail }]);
    const current = () => state.path.length ? find(nodes, state.path.at(-1))?.at(-1) : null;
    const siblings = () => current()?.children || nodes;
    const motionOff = () => reduce.matches || state.eco;
    const shade = (index, node) => (node && node.color) || PALETTE[index % PALETTE.length];

    const root = el(host, 'section', 'qg');
    root.setAttribute('aria-label', 'Navigation du service');
    root.dataset.theme = state.theme;
    if (pearl) root.classList.add('qg-pearl');
    if (accent) { root.style.setProperty('--accent', accent); root.style.setProperty('--core', accent); }
    // En-tête (maquette « Design Protocol ») : accueil à gauche, titre du module coloré par le thème, retour à droite.
    const head = el(root, 'div', 'qg-head');
    // 1.0.371 : accueil, recherche, retour et avant vivent DANS le cadre (rangée .qg-navrow) ; l'en-tête garde « + », le service et 🔔
    const navrow = document.createElement('div'); navrow.className = 'qg-navrow';
    const home = el(navrow, 'button', 'qg-pill qg-home'); home.type = 'button'; home.setAttribute('aria-label', 'Accueil du service');
    home.innerHTML = crystal('qhome', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11l8-7 8 7M6 10v10h12V10M10 20v-6h4v6"/></svg>');
    // 1.0.374 : « + » et 🔔 vivent DANS le cadre (rangée .qg-actrow) ; le sélecteur de service n'est plus dans le cadre (barre des services de l'accueil)
    // 1.0.375 : une seule rangée dans le cadre : « + » · accueil · recherche · 🔔 · retour · avant (gain de place)
    const tools = document.createElement('div'); tools.className = 'qg-tools';   // « + » (ajouter une catégorie)
    navrow.prepend(tools);
    const titleBox = el(head, 'div', 'qg-title');
    const heading = el(titleBox, 'strong');
    const crumb = el(titleBox, 'nav', 'qg-crumb'); crumb.setAttribute('aria-label', 'Fil d’Ariane');
    const findToggle = el(navrow, 'button', 'qg-pill qg-find-toggle');
    el(navrow, 'span', 'qg-navgap').setAttribute('aria-hidden', 'true');
    const back = el(navrow, 'button', 'qg-pill qg-back'); back.type = 'button'; back.setAttribute('aria-label', 'Retour');
    back.innerHTML = crystal('back', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 6l-6 6 6 6M4 12h16"/></svg>');
    const fwdBtn = el(navrow, 'button', 'qg-pill qg-fwd'); fwdBtn.type = 'button'; fwdBtn.setAttribute('aria-label', 'Avancer');
    fwdBtn.innerHTML = crystal('forward', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 6l6 6-6 6M20 12H4"/></svg>');
    const fwd = [];   // pile « avancer » : alimentée par Retour, vidée dès qu'on navigue ailleurs
 findToggle.type = 'button';
    findToggle.setAttribute('aria-label', 'Rechercher ou aller à un module'); findToggle.setAttribute('aria-expanded', 'false');
    findToggle.innerHTML = crystal('search', '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/></svg>');
    // 1.0.365 : « + » = ajouter une catégorie n'importe où (au niveau affiché), vide ou liée à une page/outil/catégorie existants.
    const custom = { key: customKey ? 'st.qg.cat.' + customKey : null };
    const loadCustom = () => { if (!custom.key) return []; try { const v = JSON.parse(store.get(custom.key, '[]')); return Array.isArray(v) ? v.filter(c => c && c.id && c.label) : []; } catch { return []; } };
    const saveCustom = list => store.set(custom.key, JSON.stringify(list));
    const stripCustom = list => { for (let i = list.length - 1; i >= 0; i--) { const n = list[i]; if (n.custom) list.splice(i, 1); else if (n.children) stripCustom(n.children); } };
    function applyCustom() {
      if (!custom.key) return;
      stripCustom(nodes);
      for (const c of loadCustom()) {
        const parent = c.parent ? find(nodes, c.parent)?.at(-1) : null;
        const list = parent && parent.children ? parent.children : nodes;
        const target = c.link ? find(nodes, c.link)?.at(-1) : null;
        if (c.link && !target) continue;
        const node = { id: c.id, label: c.label, custom: true, picture: target ? target.picture : 'folder', svg: target ? target.svg : undefined, link: target ? c.link : undefined };
        if (!c.link) node.children = [];
        list.push(node);
      }
    }
    applyCustom();
    if (custom.key) {
      const add = el(tools, 'button', 'qg-pill qg-add'); add.type = 'button';
      add.setAttribute('aria-label', 'Ajouter une catégorie'); add.title = 'Ajouter une catégorie';
      add.innerHTML = crystal('add', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>');
      add.addEventListener('click', () => manager());
    }
    function manager() {
      const where = current();
      const sheet = el(root, 'div', 'qg-sheet'); sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-label', 'Catégories personnalisées');
      const box = el(sheet, 'div', 'qg-sheet-box');
      const close = () => sheet.remove();
      sheet.addEventListener('click', e => { if (e.target === sheet) close(); });
      sheet.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
      el(box, 'strong', '', 'Ajouter une catégorie');
      el(box, 'p', 'qg-sheet-in', 'Dans : ' + (where && where.children ? where.label : title));
      const name = el(box, 'input', 'qg-sheet-input'); name.type = 'text'; name.maxLength = 40; name.placeholder = 'Nom de la catégorie'; name.setAttribute('aria-label', 'Nom de la catégorie');
      const link = el(box, 'select', 'qg-sheet-input'); link.setAttribute('aria-label', 'Lier à');
      link.add(new Option('Aucun lien (catégorie à remplir)', ''));
      (function walk(list, trail) { for (const n of list) { if (n.custom) continue; link.add(new Option([...trail, n.label].join(' › '), n.id)); if (n.children) walk(n.children, [...trail, n.label]); } })(nodes, []);
      const actions = el(box, 'div', 'qg-sheet-actions');
      const ok = el(actions, 'button', 'qg-sheet-ok', 'Ajouter'); ok.type = 'button';
      const cancel = el(actions, 'button', 'qg-sheet-cancel', 'Fermer'); cancel.type = 'button';
      cancel.addEventListener('click', close);
      ok.addEventListener('click', () => {
        const label = name.value.trim().replace(/\s+/g, ' ');
        if (!label) { name.focus(); return; }
        const list = loadCustom();
        const parent = where && where.children && !where.link ? where.id : null;
        list.push({ id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), label, parent, link: link.value || null });
        saveCustom(list); applyCustom(); sync(); draw(); live.textContent = 'Catégorie ajoutée : ' + label; close();
      });
      const mine = loadCustom();
      if (mine.length) {
        el(box, 'p', 'qg-sheet-in', 'Mes catégories');
        const ul = el(box, 'ul', 'qg-sheet-list');
        for (const c of mine) {
          const li = el(ul, 'li'); el(li, 'span', '', c.label + (c.link ? ' (lié)' : ''));
          const del = el(li, 'button', '', 'Supprimer'); del.type = 'button';
          del.addEventListener('click', () => {
            const drop = new Set([c.id]); let grew = true;
            const all = loadCustom();
            while (grew) { grew = false; for (const x of all) if (x.parent && drop.has(x.parent) && !drop.has(x.id)) { drop.add(x.id); grew = true; } }
            saveCustom(all.filter(x => !drop.has(x.id)));
            if (state.path.some(id => drop.has(id))) state.path = state.path.filter(id => !drop.has(id));
            applyCustom(); sync(); draw(); close();
          });
        }
      }
      name.focus();
    }
    const eco = document.createElement('button'); eco.className = 'qg-eco'; eco.textContent = 'Éco'; eco.type = 'button';
    eco.title = 'Réduit les animations pour économiser la batterie';
    eco.addEventListener('click', () => { state.eco = !state.eco; store.set('st.qg.eco', state.eco ? '1' : '0'); sync(); draw(); });
    const views = document.createElement('div'); views.className = 'qg-seg qg-views'; views.setAttribute('role', 'group'); views.setAttribute('aria-label', 'Affichage');
    const finder = document.createElement('div'); finder.className = 'qg-find'; finder.hidden = true;
    const search = el(finder, 'input', 'qg-search'); search.type = 'search';
    search.placeholder = 'Rechercher un module'; search.setAttribute('aria-label', 'Rechercher un module');
    const jump = el(finder, 'select', 'qg-jump'); jump.setAttribute('aria-label', 'Aller à un module');
    findToggle.addEventListener('click', () => {
      finder.hidden = !finder.hidden; findToggle.setAttribute('aria-expanded', String(!finder.hidden));
      if (!finder.hidden) search.focus();
    });
    // 1.0.375 : plus de sélecteur « Liste / Radial » dans le graphique (radial par défaut) ; le choix se règle dans Paramètres › Apparence (QuantumNav.setView)
    const live0 = { root, get isOverlay() { return isOverlay; },
      setRoot(o) { root.dispatchEvent(new Event('st-open-tools')); isOverlay = true; title = o.title || title; nodes = o.nodes; open = o.open; state.path = []; fwd.length = 0; state.page = 0; state.query = ''; search.value = ''; flow = 'in'; sync(); draw(); live.textContent = title; },
      resetRoot() { if (!isOverlay) return; isOverlay = false; ({ title, nodes, open } = baseRoot); state.path = []; fwd.length = 0; state.page = 0; state.query = ''; search.value = ''; flow = 'out'; sync(); draw(); },
      setView(key) { state.view = key; state.query = ''; search.value = ''; sync(); draw(); } };
    instances.add(live0);
    const viewButtons = VIEWS.map(([key, label]) => {
      const button = el(views, 'button', '', label); button.type = 'button'; button.dataset.view = key;
      button.addEventListener('click', () => { state.view = key; store.set('st.qg.view', key); state.query = ''; search.value = ''; sync(); draw(); });
      return button;
    });
    // Cadre unique : sélecteur d'affichage (Liste · Icônes 3D · Radial) en haut, puis le graphique (demande du propriétaire)
    const stage = el(root, 'div', 'qg-stage');
    // 1.0.409 : le cadre descend jusqu'en bas de l'écran (au lieu de s'arrêter à mi-hauteur)
    const fitStage = () => { try { if (!stage.isConnected) return;
      if (stage.querySelector('.st-quality-books')) {
        // Le meuble défile dans le cadre au-dessus de la barre fixe du projet.
        const nav = document.querySelector('.st-pnav');
        const limit = window.visualViewport?.height || window.innerHeight;
        const navTop = nav?.getBoundingClientRect().top;
        const bottom = navTop > 0 ? Math.min(navTop,limit) : limit;
        const top = stage.getBoundingClientRect().top;
        const space = Math.floor(Math.min(bottom, window.innerHeight) - Math.max(0, top) - 8);
        stage.style.setProperty('min-height', '0', 'important');
        const height = Math.max(160, space) + 'px';
        stage.style.setProperty('max-height', height, 'important');
        // Hauteur explicite pour les WebView sans unités dvh et après rotation.
        if(stage.classList.contains('sl-cabinet'))stage.style.setProperty('height',height,'important');
        else stage.style.removeProperty('height');
        stage.style.setProperty('box-sizing', 'border-box', 'important');
        stage.style.setProperty('overflow-y', 'auto', 'important');
        return;
      }
      stage.style.minHeight = ''; const top = stage.getBoundingClientRect().top; const pn = document.querySelector('.st-pnav'), h = Math.round(window.innerHeight - top - (pn ? pn.getBoundingClientRect().height + 6 : 14)); if (h > 320) { stage.style.minHeight = h + 'px'; const sc = stage.closest('.content') || document.scrollingElement || document.documentElement, over = Math.max(sc.scrollHeight - sc.clientHeight, (document.scrollingElement || document.documentElement).scrollHeight - window.innerHeight); if (over > 0) stage.style.minHeight = Math.max(320, h - over) + 'px'; } } catch (e) { /* mise en page indisponible */ } };
    setTimeout(fitStage, 0); setTimeout(fitStage, 400); window.addEventListener('resize', fitStage); window.addEventListener('orientationchange', fitStage);
    const refreshSize = () => {
      if(stage.isConnected)requestAnimationFrame(fitStage);
      else detachSize();
    };
    function detachSize(){
      window.removeEventListener('pageshow',refreshSize);
      window.visualViewport?.removeEventListener('resize',refreshSize);
      window.removeEventListener('resize',fitStage);
      window.removeEventListener('orientationchange',fitStage);
    }
    window.addEventListener('pageshow',refreshSize);
    window.visualViewport?.addEventListener('resize',refreshSize);
    signal?.addEventListener('abort',detachSize,{once:true});
    stage.append(navrow, finder);
    const content = el(stage, 'div', 'qg-content');
    const foot = el(stage, 'div', 'qg-foot-row');   // 1.0.371 : le compteur vit dans le cadre (qui descend jusqu'en bas)
    const countLabel = el(foot, 'span', 'qg-count');
    if (pearl) {
      const bar = el(foot, 'div', 'qg-footbar');
      const slot = place => { const box = el(bar, 'div', 'qg-fslot qg-fslot-' + place); return box; };
      const left = slot('left'), mid = slot('mid'), right = slot('right');
      mid.append(eco);
      // les boutons flottants Plans / micro sont rangés dans le cadre tant que ce graphique est affiché
      const flag = () => { const any = [...document.querySelectorAll('.qg-pearl')].some(x => x.isConnected && x.offsetParent !== null); document.body.classList.toggle('qg-pearl-on', any); };
      document.body.classList.add('qg-pearl-on');
      const ft = setInterval(() => { flag(); if (!root.isConnected) clearInterval(ft); }, 700);
      for (const a of footActions) {
        if (!a || typeof a.onClick !== 'function') continue;
        const b = el(a.place === 'right' ? right : left, 'button', 'qg-fbtn ' + (a.cls || '')); b.type = 'button';
        b.setAttribute('aria-label', a.label || ''); b.title = a.label || ''; b.innerHTML = a.html || '';
        b.addEventListener('click', () => a.onClick(b));
        if (typeof a.visible === 'function') { const upd = () => { b.hidden = !a.visible(); }; upd(); const t = setInterval(() => { if (!root.isConnected) clearInterval(t); else upd(); }, 1000); }
      }
    }
    const live = el(root, 'p', 'qg-live'); live.setAttribute('aria-live', 'polite');

    function openNode(node) {
      if (signal?.aborted) return;
      if (node.link) {   // catégorie personnalisée liée à une page/outil/catégorie existants
        const trail = find(nodes, node.link);
        const target = trail && trail.at(-1);
        if (!target || target.custom) return;
        if (target.children) { fwd.length = 0; flow = 'in'; state.path = trail.map(n => n.id); state.page = 0; state.query = ''; search.value = ''; sync(); draw(); live.textContent = target.label; return; }
        open(target.id); return;
      }
      if (node.children) { fwd.length = 0; flow = 'in'; state.path.push(node.id); state.page = 0; state.query = ''; search.value = ''; sync(); draw(); live.textContent = node.label; return; }
      open(node.id);
    }
    back.addEventListener('click', () => { if (!state.path.length) { if (isOverlay) live0.resetRoot(); return; } flow = 'out'; fwd.push(state.path.pop()); state.page = 0; sync(); draw(); });
    fwdBtn.addEventListener('click', () => { if (!fwd.length) return; flow = 'in'; state.path.push(fwd.pop()); state.page = 0; sync(); draw(); });
    home.addEventListener('click', () => { fwd.length = 0; flow = 'out'; state.path = []; state.page = 0; state.query = ''; search.value = ''; sync(); draw(); });
    search.addEventListener('input', () => { state.query = search.value.trim().toLowerCase(); draw(); });
    search.addEventListener('keydown', event => {
      if (event.key !== 'Enter') return;
      const found = searchHits();
      if (found.length === 1) openNode(found[0].node);
    });
    jump.addEventListener('change', () => {
      const target = find(nodes, jump.value)?.at(-1); jump.value = '';
      if (target) openNode(target);
    });
    function searchHits() {
      if (!state.query) return [];
      return leaves(nodes).filter(({ node, trail }) => (node.label + ' ' + trail.join(' ')).toLowerCase().includes(state.query));
    }
    function sync() {
      root.dataset.theme = state.theme;
      root.classList.toggle('qg-eco', state.eco);
      root.classList.toggle('qg-deep', state.path.length > 0);
      eco.setAttribute('aria-pressed', String(state.eco));
      viewButtons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === state.view)));
      back.disabled = !state.path.length && !isOverlay;
      fwdBtn.disabled = !fwd.length;
      heading.textContent = current()?.label || title;
      crumb.replaceChildren();
      const trail = [['SiteTeam', null], [title, -1], ...state.path.map((target, i) => [find(nodes, target).at(-1).label, i])];
      trail.forEach(([label, depth], i) => {
        if (i) el(crumb, 'span', 'qg-sep', '/').setAttribute('aria-hidden', 'true');
        if (i === trail.length - 1) { const here = el(crumb, 'b', '', label); here.setAttribute('aria-current', 'page'); return; }
        if (depth === null) { el(crumb, 'span', '', label); return; }
        const link = el(crumb, 'button', '', label); link.type = 'button';
        link.addEventListener('click', () => { fwd.length = 0; flow = 'out'; state.path = state.path.slice(0, depth + 1); state.page = 0; sync(); draw(); });
      });
      jump.replaceChildren(new Option('Aller à…', ''));
      for (const { node, trail: where } of leaves(nodes)) {
        const option = new Option(node.label, node.id); option.title = where.join(' › '); jump.add(option);
      }
      jump.hidden = leaves(nodes).length < 2;
    }

    function pictogram(parent, node, size) {
      const holder = el(parent, 'span', 'qg-pic');
      holder.innerHTML = pic(node);
      holder.style.setProperty('--s', size + 'px');
      return holder;
    }

    // ---- Liste premium : cartes pleine largeur, carré teinté, chevron de même teinte (miroir en RTL) ----
    function list(parent, entries, where) {
      const box = el(parent, 'div', 'qg-list');
      entries.forEach((entry, i) => {
        const node = entry.node || entry;
        const card = el(box, 'button', 'qg-card'); card.type = 'button';
        card.dataset.n = node.id; card.dataset.qhome = node.id; card.style.setProperty('--nc', shade(i, node));
        const glyph = el(card, 'span', 'qg-glyph'); glyph.innerHTML = pic(node);
        const name = el(card, 'span', 'qg-name');
        el(name, 'strong', '', node.label);
        const detail = node.hint || (node.children ? node.children.length + ' modules' : (where && entry.trail?.length ? entry.trail.join(' › ') : ''));
        if (detail) el(name, 'small', '', detail);
        if (node.late && node.late.n) el(name, 'small', 'qg-late', 'Retard ' + node.late.n + (node.late.days ? ' · jusqu\'à ' + node.late.days + ' j' : ''));
        if (node.stat != null && node.stat !== '') el(card, 'b', 'qg-stat', String(node.stat));   // 1.0.374 : chiffre clé de la catégorie
        const chev = el(card, 'i', 'qg-chev'); chev.setAttribute('aria-hidden', 'true');
        chev.innerHTML = '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>';
        card.addEventListener('click', () => openNode(node));
      });
      return box;
    }

    // ---- Icônes 3D : dossier en relief (dégradés propres à chaque tuile) avec le pictogramme du métier ----
    function grid(parent, entries) {
      const box = el(parent, 'div', 'qg-grid');
      entries.forEach((node, i) => {
        const card = el(box, 'button', 'qg-tile'); card.type = 'button';
        card.dataset.n = node.id; card.dataset.qhome = node.id; card.style.setProperty('--nc', shade(i, node));
        const gid = 'qgf' + id + '-' + i;
        const art = el(card, 'span', 'qg-folder');
        art.innerHTML = '<svg viewBox="0 0 72 66" aria-hidden="true"><defs>'
          + '<linearGradient id="' + gid + 'b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="s1"/><stop offset="1" class="s2"/></linearGradient>'
          + '<linearGradient id="' + gid + 'f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="s3"/><stop offset=".55" class="s4"/><stop offset="1" class="s2"/></linearGradient></defs>'
          + '<path class="f-back" fill="url(#' + gid + 'b)" d="M4 14Q4 7 11 7H27L33 14H61Q68 14 68 21V54Q68 60 62 60H10Q4 60 4 54Z"/>'
          + '<path class="f-paper" d="M11 16H58V40H11Z"/>'
          + '<path class="f-paper2" d="M15 12H54V24H15Z"/>'
          + '<path class="f-front" fill="url(#' + gid + 'f)" d="M2 28Q2 23 8 23H64Q70 23 70 28L67 56Q66 62 60 62H10Q4 62 3 56Z"/>'
          + '<path class="f-gloss" d="M5 28Q5 25 9 25H63Q67 25 67 28V32Q36 36 5 32Z"/>'
          + '<path class="f-edge" d="M4 60H68" /></svg>';
        pictogram(art, node, 28).classList.add('qg-on-folder');
        el(card, 'span', 'qg-tname', node.label);
        card.addEventListener('click', () => openNode(node));
      });
      return box;
    }

    // ---- Radial : grille, anneaux, balayage radar, anneau segmenté, rayons et particules, nœuds stables ----
    function radial(parent, entries, label, total) {
      const panel = el(parent, 'div', 'qg-panel');
      const gid = 'qg' + id;
      const svg = sv(panel, 'svg', { viewBox: '0 0 380 410', role: 'group', 'aria-label': 'Navigation radiale : ' + label, class: 'qg-radial' });
      const defs = sv(svg, 'defs');
      // 1.0.376 : plus de grille ni de cercles pointillés (demande du propriétaire) — halo doux derrière les catégories
      const glow = sv(defs, 'radialGradient', { id: gid + 'h', cx: '50%', cy: '50%', r: '50%' });
      sv(glow, 'stop', { offset: '0%', class: 'qg-halo-a' }); sv(glow, 'stop', { offset: '100%', class: 'qg-halo-b' });
      sv(svg, 'ellipse', { cx: CX, cy: CY, rx: 188, ry: 200, fill: 'url(#' + gid + 'h)', class: 'qg-halo', 'pointer-events': 'none' });
      if (pearl) {   // 1.0.399 « Perle brillant » : relief 100 % vectoriel (dégradés SVG, aucun flou) — net sur tout écran
        const sh = sv(defs, 'radialGradient', { id: gid + 's', cx: '36%', cy: '28%', r: '78%' });
        [['0%', '#fff', .62], ['38%', '#fff', .14], ['62%', '#000', 0], ['100%', '#000', .34]].forEach(([o, c, a]) => sv(sh, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a }));
        const gl = sv(defs, 'linearGradient', { id: gid + 'g', x1: '0', y1: '0', x2: '0', y2: '1' });
        [['0%', .85], ['100%', 0]].forEach(([o, a]) => sv(gl, 'stop', { offset: o, 'stop-color': '#fff', 'stop-opacity': a }));
        const cg = sv(defs, 'radialGradient', { id: gid + 'c', cx: '40%', cy: '32%', r: '80%' });
        [['0%', '#ffffff'], ['70%', '#eef0f4'], ['100%', '#d9dde4']].forEach(([o, c]) => sv(cg, 'stop', { offset: o, 'stop-color': c }));
      }
      // Plus de balayage radar rotatif (demande du propriétaire, 1.0.363) : anneau segmenté et particules uniquement.
      const count = entries.length, NR = +((count <= 6 ? 44 : count <= 8 ? 42 : 39) * (pearl ? 0.9 : 1)).toFixed(1);
      const layer = sv(svg, 'g', { class: 'qg-rays', 'pointer-events': 'none' });
      entries.forEach((node, i) => {
        const angle = -Math.PI / 2 + i * 2 * Math.PI / count;
        const x = +(CX + 141 * Math.cos(angle)).toFixed(1), y = +(CY + 151 * Math.sin(angle)).toFixed(1);
        const lit = sv(layer, 'g'); lit.style.setProperty('--nc', shade(i, node)); lit.dataset.n = node.id;
        sv(lit, 'line', { x1: CX, y1: CY, x2: x, y2: y, class: 'qg-ray' });
        if (pearl) {   // points d'attache aux deux extrémités du rayon (bord du cœur et bord du nœud)
          const d = Math.hypot(x - CX, y - CY), ux = (x - CX) / d, uy = (y - CY) / d, nr = +((count <= 6 ? 44 : count <= 8 ? 42 : 39) * 0.9);
          sv(lit, 'circle', { cx: +(CX + ux * 66).toFixed(1), cy: +(CY + uy * 66).toFixed(1), r: 3.4, class: 'qg-dot' });
          sv(lit, 'circle', { cx: +(x - ux * (nr + 2)).toFixed(1), cy: +(y - uy * (nr + 2)).toFixed(1), r: 3.4, class: 'qg-dot' });
        }
        const particle = sv(lit, 'circle', { r: 2.6, cx: CX, cy: CY, class: 'qg-particle' });
        if (motionOff()) { particle.setAttribute('cx', ((CX + x) / 2).toFixed(1)); particle.setAttribute('cy', ((CY + y) / 2).toFixed(1)); }
        else sv(particle, 'animateMotion', { path: `M0 0L${(x - CX).toFixed(1)} ${(y - CY).toFixed(1)}`, dur: (2 + (i % 3) * 0.8).toFixed(1) + 's', begin: (i * 0.3).toFixed(1) + 's', repeatCount: 'indefinite' });
      });
      entries.forEach((node, i) => {
        const angle = -Math.PI / 2 + i * 2 * Math.PI / count;
        const x = +(CX + 141 * Math.cos(angle)).toFixed(1), y = +(CY + 151 * Math.sin(angle)).toFixed(1);
        const group = sv(svg, 'g', { class: 'qg-node', style: '--i:' + i, 'data-n': node.id, 'data-qhome': node.id, tabindex: 0, role: 'button', 'aria-label': node.label + (node.stat != null && node.stat !== '' ? ', ' + node.stat : '') + (node.children ? ', catégorie' : '') });
        group.style.setProperty('--nc', shade(i, node));
        const K = NR / 41;   // 1.0.374 : nœuds plus grands (taille selon le nombre de catégories, sans chevauchement)
        sv(group, 'circle', { cx: x, cy: y, r: NR + 3, class: 'qg-hit' });
        if (pearl) sv(group, 'circle', { cx: x, cy: y, r: +(NR + 1.6).toFixed(1), class: 'qg-rim' });
        sv(group, 'circle', { cx: x, cy: y, r: NR, class: 'qg-disc' });
        sv(group, 'circle', { cx: x, cy: y, r: +(NR + 4.5).toFixed(1), class: 'qg-bord', fill: 'none', stroke: 'none', 'pointer-events': 'none' });   // 1.0.409 : bordure colorée (visible en design Sobre)
        sv(group, 'circle', { cx: x, cy: y, r: +(NR + 5).toFixed(1), class: 'qg-bord', 'pointer-events': 'none' });   // 1.0.409 : bordure fine de la couleur de la catégorie (design Sobre)
        sv(group, 'circle', { cx: x, cy: y, r: +(NR - 5).toFixed(1), class: 'qg-disc2' });
        const badge = crystal(node.link || node.id, '', 'crystal-radial');
        if (badge) {
          const size = +(39 * K).toFixed(1);
          const tile = sv(group, 'g', { class: 'qg-t3d', 'pointer-events': 'none' });
          const art = sv(tile, 'svg', { x: x - size / 2, y: y - 35 * K, width: size, height: size,
            viewBox: '0 0 24 24', 'pointer-events': 'none', 'aria-hidden': 'true' });
          art.innerHTML = badge;
        } else if (pearl) {   // tuile 3D (aucun reflet blanc sur la catégorie, aucun trait parasite)
          const c = shade(i, node), T = +(30 * K).toFixed(1), tx = +(x - T / 2).toFixed(1), ty = +(y - 30 * K).toFixed(1), rr = +(T * 0.3).toFixed(1);
          const tg = sv(defs, 'linearGradient', { id: gid + 't' + i, x1: '0', y1: '0', x2: '0', y2: '1' });
          [['0%', '#FFFFFF'], ['60%', mixC(c, .9, 'w')], ['100%', mixC(c, .78, 'w')]].forEach(([o, col]) => sv(tg, 'stop', { offset: o, 'stop-color': col }));   // tuile claire sur disque plein
          const t3 = sv(group, 'g', { class: 'qg-t3d', 'pointer-events': 'none' });
          sv(t3, 'ellipse', { cx: x, cy: +(ty + T + 3.2 * K).toFixed(1), rx: +(T * 0.42).toFixed(1), ry: +(2.4 * K).toFixed(1), fill: mixC(c, .3, 'k'), 'fill-opacity': .22 });
          sv(t3, 'rect', { x: tx, y: +(ty + 2.6 * K).toFixed(1), width: T, height: T, rx: rr, fill: mixC(c, .45, 'k') });
          sv(t3, 'rect', { x: tx, y: ty, width: T, height: T, rx: rr, fill: 'url(#' + gid + 't' + i + ')', stroke: mixC(c, .6, 'w'), 'stroke-width': .9 });
          const gz = +(T * 0.6).toFixed(1), gx = +(x - gz / 2).toFixed(1), gy = +(ty + (T - gz) / 2).toFixed(1), inner = svgInner(icon(glyphOf(node)));
          const sh = sv(t3, 'svg', { x: +(gx + 0.5).toFixed(1), y: +(gy + 1.1).toFixed(1), width: gz, height: gz, viewBox: '0 0 24 24', class: 'qg-g3d qg-g3d-s' }); sh.innerHTML = inner;
          const gl = sv(t3, 'svg', { x: gx, y: gy, width: gz, height: gz, viewBox: '0 0 24 24', class: 'i qg-pict qg-g3d' }); gl.innerHTML = inner; gl.style.color = c; gl.style.stroke = c;
        } else {
          sv(group, 'path', { d: `M${+(x - 23 * K).toFixed(1)} ${+(y - 25 * K).toFixed(1)}Q${x} ${+(y - 40 * K).toFixed(1)} ${+(x + 23 * K).toFixed(1)} ${+(y - 25 * K).toFixed(1)}`, class: 'qg-gloss' });
          const pz = +(24 * K).toFixed(1), picture = sv(group, 'svg', { x: +(x - pz / 2).toFixed(1), y: +(y - 28 * K).toFixed(1), width: pz, height: pz, viewBox: '0 0 24 24', class: 'i qg-pict' });
          picture.innerHTML = svgInner(pic(node));
        }
        const lines = words(node.short || node.label);
        const longest = Math.max(...lines.map(l => l.length)), size = +((longest <= 9 ? 11.5 : longest <= 12 ? 10.2 : 9) * Math.min(1.12, 0.94 + K * 0.07)).toFixed(1);
        lines.forEach((line, k) => sv(group, 'text', { x, y: +(y + (lines.length > 1 ? (pearl ? 14 : 8) * K + k * 11 : (pearl ? 19 : 15) * K)).toFixed(1), class: 'qg-label', 'font-size': pearl ? Math.min(size, 10.6) : size }, line));
        if (node.late && node.late.n) {   // retard : petit texte sous le nœud
          const lt = 'Retard ' + node.late.n + (node.late.days ? ' · ' + node.late.days + ' j' : '');
          sv(group, 'text', { x, y: +(y + NR + 11).toFixed(1), class: 'qg-late-t' }, lt);
        }
        if (node.stat != null && node.stat !== '') {   // 1.0.374 : pastille chiffrée en haut à droite du nœud
          const bx = +(x + NR * 0.72).toFixed(1), by = +(y - NR * 0.72).toFixed(1), txt = String(node.stat);
          const bw = Math.max(13, 7 + txt.length * 6.2);
          sv(group, 'rect', { x: +(bx - bw).toFixed(1), y: +(by - 11).toFixed(1), width: +(bw * 2).toFixed(1), height: 22, rx: 11, class: 'qg-stat-bg' });
          sv(group, 'text', { x: bx, y: +(by + 5).toFixed(1), class: 'qg-stat-t' }, txt);
        }
        const go = () => openNode(node);
        group.addEventListener('click', go);
        group.addEventListener('keydown', event => {
          if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); go(); return; }
          const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
          if (!step) return;
          event.preventDefault();
          const all = [...svg.querySelectorAll('.qg-node')];
          all[(all.indexOf(group) + step + all.length) % all.length].focus();
        });
      });
      sv(svg, 'circle', { cx: CX, cy: CY, r: 57, class: 'qg-core', ...(pearl ? { fill: 'url(#' + gid + 'c)' } : {}) });
      if (!pearl || document.documentElement.classList.contains('st-sobre')) sv(svg, 'circle', { cx: CX, cy: CY, r: 65, class: 'qg-orbit qg-seg-ring', 'pointer-events': 'none' });   // 1.0.402 : anneau pointillé retiré en Perle
      // 1.0.398 : retour au premier rendu du radial (sans halo « Arctic » ni anneaux d'accent) — anneau segmenté et points mobiles conservés
      // 1.0.399 : le centre affiche de nouveau // ACTIVE_MODULE, le titre et le nombre de nœuds (demande du propriétaire, maquette Perle brillant)
      // 1.0.402 (demande du propriétaire) : plus de // ACTIVE_MODULE, NODES ni [ SELECT CATEGORY ] en Perle
      if (!pearl) sv(svg, 'text', { x: CX, y: 182, class: 'qg-core-a' }, '// ACTIVE_MODULE');
      const head = words(label);
      const coreSize = pearl ? Math.max(11, Math.min(16, Math.floor(140 / Math.max(...head.map(l => l.length)) ))) : 0;
      head.forEach((line, k) => { const t = sv(svg, 'text', { x: CX, y: (pearl ? (head.length > 1 ? 202 : 211) : (head.length > 1 ? 201 : 206)) + k * (pearl ? 18 : 15), class: 'qg-core-t' }, line); if (coreSize) t.style.fontSize = coreSize + 'px'; });
      if (!pearl) sv(svg, 'text', { x: CX, y: 226, class: 'qg-core-a' }, total + (total > 1 ? ' NODES' : ' NODE'));
      if (!pearl) sv(svg, 'text', { x: CX, y: 407, class: 'qg-foot' }, '[ SELECT CATEGORY ]');
      if (!pearl) { const status = el(panel, 'div', 'qg-status'); status.append(eco); }   // l'option Éco ne concerne que les animations du radar (Perle : dans le bas du cadre)
      return svg;
    }

    function pager(parent, pages) {
      const row = el(parent, 'div', 'qg-pager');
      const prev = el(row, 'button', '', '‹ Groupe précédent'); prev.type = 'button'; prev.disabled = state.page === 0;
      el(row, 'span', 'qg-hud', (state.page + 1) + ' / ' + pages);
      const next = el(row, 'button', '', 'Groupe suivant ›'); next.type = 'button'; next.disabled = state.page >= pages - 1;
      prev.addEventListener('click', () => { state.page--; draw(); });
      next.addEventListener('click', () => { state.page++; draw(); });
    }

    let observer = null;
    function animate(running) {
      root.classList.toggle('qg-paused', !running);
      for (const svg of root.querySelectorAll('svg.qg-radial')) {
        try { running && !motionOff() ? svg.unpauseAnimations() : svg.pauseAnimations(); } catch { /* SMIL indisponible */ }
      }
    }
    let flow = '';
    function draw() {
      drawNow();
      if (!siblings().length && !state.query) { const m = document.createElement('p'); m.className = 'qg-empty'; m.textContent = custom.key ? 'Catégorie vide : touchez « + » pour y ajouter une catégorie, liée à une page ou à un outil.' : 'Aucun élément.'; content.append(m); }
      const svg = flow && content.querySelector('.qg-radial');
      if (svg) { svg.classList.add('qg-flow-' + flow); svg.addEventListener('animationend', () => svg.classList.remove('qg-flow-in', 'qg-flow-out'), { once: true }); }
      flow = '';
    }
    function drawNow() {
      content.replaceChildren();
      observer?.disconnect();
      const hits = searchHits();
      const entries = siblings();
      countLabel.textContent = entries.length + (entries.length > 1 ? ' catégories' : ' catégorie');
      const label = current()?.label || title;
      if (state.query) {
        el(content, 'p', 'qg-hud', hits.length + (hits.length > 1 ? ' RÉSULTATS' : ' RÉSULTAT'));
        if (hits.length) list(content, hits, true);
        else el(content, 'p', 'qg-empty', 'Aucun module ne correspond à cette recherche.');
        return;
      }
      if (options.listOnly) { list(content, entries); }
      else if (state.view === 'radial') {
        const pages = Math.ceil(entries.length / RING);
        state.page = Math.min(state.page, pages - 1);
        const shown = entries.slice(state.page * RING, state.page * RING + RING);
        radial(content, shown, label, entries.length);
        if (pages > 1) pager(content, pages);
        if (pages > 1) { el(content, 'p', 'qg-hud qg-all', 'LISTE COMPLÈTE'); list(content, entries); }
      } else if (state.view === 'grid') grid(content, entries);
      else list(content, entries);
      animate(!document.hidden);
      if ('IntersectionObserver' in window) {
        observer = new IntersectionObserver(items => animate(items.some(item => item.isIntersecting) && !document.hidden));
        observer.observe(root);
      }
    }
    document.addEventListener('visibilitychange', () => animate(!document.hidden), { signal });
    reduce.addEventListener?.('change', () => draw(), { signal });
    signal?.addEventListener('abort', () => observer?.disconnect());
    sync();
    draw();
    return { root, state, destroy() { observer?.disconnect(); root.remove(); } };
  }

  /** Registre de la navigation Qualité à partir des routes réelles (déjà filtrées par les droits). */
  const SHORT = {
    technical: 'Suivi technique', administrative: 'Suivi administratif', laboratory: 'Laboratoire', library: 'Bibliothèque',
    recolement: 'Récolement', team: 'Équipes', direction: 'Direction Qualité', spatial: 'Périmètres', admin: 'Espaces admin.',
    planning: 'Planning', tasks: 'Mes tâches', histo: 'Historique', memberships: 'Memberships', settings: 'Paramètres',
  };
  const PICTURE = {
    technical: 'rows', administrative: 'sheet', laboratory: 'flask', library: 'folder', recolement: 'inbox', team: 'team',
    direction: 'award', spatial: 'layers', admin: 'briefcase', planning: 'calendar', tasks: 'tasks', histo: 'history',
    memberships: 'team', settings: 'settings',
  };
  const PRIORITY = ['technical', 'administrative', 'laboratory', 'library', 'recolement', 'team', 'direction'];
  // options (1.0.395, rendu Perle) : order = ordre des catégories, extra = catégories construites ailleurs (ex. « Espaces »),
  // nest = routes rangées dans une catégorie (ex. anciens « Espaces admin. » dans « Espaces »), decorate(node) = couleur / pictogramme.
  function qualityRegistry(entries, { order = PRIORITY, extra = [], nest = {}, decorate = null } = {}) {
    const rank = key => { const i = order.indexOf(key); return i < 0 ? order.length : i; };
    const nested = new Set(Object.values(nest).flat());
    const base = entries.filter(([key]) => key !== 'home')
      .map(([key, label, picture], index) => ({ id: key, label, short: SHORT[key], picture: PICTURE[key] || picture, index }));
    for (const x of extra) { const kids = (nest[x.id] || []).map(k => base.find(n => n.id === k)).filter(Boolean).map(n => decorate ? decorate(n) || n : n); if (kids.length) x.children = [...(x.children || []), ...kids]; }
    const all = [...base.filter(n => !nested.has(n.id) || !extra.some(x => (nest[x.id] || []).includes(n.id))), ...extra.map((x, i) => ({ index: base.length + i, ...x }))]
      .map(n => decorate ? decorate(n) || n : n)
      .sort((a, b) => rank(a.id) - rank(b.id) || a.index - b.index);
    if (all.length <= RING) return all;
    const more = { id: 'more', label: 'Plus de modules', short: 'Plus de modules', picture: 'layers', children: all.slice(RING - 1) };
    return [...all.slice(0, RING - 1), decorate ? decorate(more) || more : more];
  }

  let memView = '';   // si le stockage est indisponible, le choix reste en mémoire
  const getView = () => (VIEWS.some(v => v[0] === memView) ? memView : VIEWS.some(v => v[0] === store.get('st.qg.view')) ? store.get('st.qg.view') : 'radial');
  function setView(key) {
    if (!VIEWS.some(v => v[0] === key)) return false;
    memView = key; store.set('st.qg.view', key);
    for (const inst of [...instances]) { if (!inst.root.isConnected) instances.delete(inst); else inst.setView(key); }
    return true;
  }
  // Affiche une racine temporaire dans le graphique de la page courante (hors pages plein écran) ; false s'il n'y en a pas.
  function overlay(opts) {
    for (const inst of [...instances].reverse()) {
      if (!inst.root.isConnected) { instances.delete(inst); continue; }
      if (inst.root.closest('.fullpage') || !inst.setRoot) continue;
      inst.setRoot(opts); try { inst.root.scrollIntoView({ block: 'nearest' }); } catch (e) {} return true;
    }
    return false;
  }
  return { mount, qualityRegistry, THEMES, VIEWS, getView, setView, overlay };
})();
