// SiteTeam — CompactGlassServiceDock + ServiceRegistry (Quantum Glass 360°, 1.0.362)
// Barre compacte et permanente pour passer d'un service à l'autre. Le registre est extensible :
// un nouveau service s'ajoute avec ServiceRegistry.register(...) sans toucher à la navigation.
// Le dock ne lit aucune donnée métier : il reçoit les services réellement accessibles (droits déjà filtrés)
// et rappelle onSelect(item) ; le projet actif, la barre supérieure et les droits ne sont jamais modifiés ici.
(function (root) {
  'use strict';
  const P = d => '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>';
  const ICONS = {
    helmet: P('<path d="M4 16v-2a8 8 0 0 1 16 0v2"/><path d="M2.5 16h19v2.5h-19z"/><path d="M12 6v5"/>'),
    shieldCheck: P('<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/><path d="M8.8 12l2.2 2.2 4.2-4.4"/>'),
    shield: P('<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/><path d="M12 8v4.5"/><path d="M12 15.6v.4"/>'),
    compass: P('<circle cx="12" cy="4.5" r="1.6"/><path d="M11 6L5.5 20M13 6l5.5 14M8 14.5h8"/>'),
    ruler: P('<path d="M3.5 15.5L15.5 3.5l5 5-12 12z"/><path d="M7.5 11.5l2 2M10.5 8.5l2 2M13.5 5.5l1.5 1.5"/>'),
    pin: P('<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.2"/>'),
    flask: P('<path d="M9 3h6M10 3v6L4.8 18.6A1.6 1.6 0 0 0 6.2 21h11.6a1.6 1.6 0 0 0 1.4-2.4L14 9V3"/><path d="M7.6 15h8.8"/>'),
    machine: P('<path d="M3 17h11M5 17v-4.5h5.5L13 8h4.5L20 12.5V17"/><circle cx="7" cy="19" r="1.6"/><circle cx="16" cy="19" r="1.6"/>'),
    cart: P('<path d="M3 4h2.2l2.2 11h10.2L20 7H6.3"/><circle cx="9.5" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/>'),
    team: P('<circle cx="9" cy="8" r="3"/><path d="M3.5 20c0-3.3 2.4-5.5 5.5-5.5s5.5 2.2 5.5 5.5"/><circle cx="17" cy="9" r="2.4"/><path d="M16.5 14.6c2.6.1 4.5 1.9 4.5 4.9"/>'),
    wallet: P('<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H18v3"/><path d="M3 7.5V18a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9a1 1 0 0 0-1-1H5.5A2.5 2.5 0 0 1 3 7.5z"/><circle cx="16.5" cy="14" r="1.1"/>'),
    building: P('<path d="M5 21V4h9v17M14 9h5v12M3 21h18"/><path d="M8 8h3M8 12h3M8 16h3"/>'),
    folders: P('<path d="M3 6.5h6l2 2h10V19H3z"/><path d="M3 10.5h18"/>'),
    cube: P('<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>'),
    grid: P('<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>'),
    chevron: P('<path d="M6 9l6 6 6-6"/>'),
  };

  // Identité graphique de chaque service (contrat Compact Glass Service Dock). Une entrée = un service ; `aliases` rattache les clés internes existantes.
  const REGISTRY = [];
  function register(def) {
    if (!def || !def.key) return;
    const at = REGISTRY.findIndex(d => d.key === def.key);
    if (at >= 0) REGISTRY[at] = { ...REGISTRY[at], ...def }; else REGISTRY.push(def);
  }
  [
    { key: 'travaux', name: 'Travaux', color: '#FFB45E', tone: 'Titanium Amber', icon: 'helmet' },
    { key: 'qual', name: 'Qualité', color: '#BD8CFF', tone: 'Amethyst Violet', icon: 'shieldCheck', aliases: ['sq', 'qualite'] },
    { key: 'hse', name: 'HSE', color: '#62EFA6', tone: 'Emerald Neon', icon: 'shield' },
    { key: 'bet', name: 'BET', color: '#739BFF', tone: 'Sapphire Blue', icon: 'compass', aliases: ['etu', 'etudes'] },
    { key: 'methodes', name: 'Méthodes', color: '#E8D18C', tone: 'Champagne Gold', icon: 'ruler' },
    { key: 'topo', name: 'Topographie', short: 'Topo', color: '#42E4FF', tone: 'Crystal Cyan', icon: 'pin' },
    { key: 'labo', name: 'Laboratoire', short: 'Labo', color: '#30E8BB', tone: 'Neon Turquoise', icon: 'flask' },
    { key: 'materiel', name: 'Matériel', color: '#FF895F', tone: 'Copper Orange', icon: 'machine' },
    { key: 'achats', name: 'Achats', color: '#F6D95C', tone: 'Solar Yellow', icon: 'cart' },
    { key: 'rh', name: 'RH', color: '#F58BC7', tone: 'Platinum Rose', icon: 'team' },
    { key: 'fin', name: 'Finance', color: '#8CEBA1', tone: 'Jade Green', icon: 'wallet', aliases: ['finance', 'admin-fin'] },
    { key: 'admin', name: 'Administration', short: 'Admin', color: '#A4B0D7', tone: 'Titanium Silver', icon: 'building', aliases: ['administration'] },
    { key: 'biblio', name: 'Bibliothèque', short: 'Biblio', color: '#8D9BFF', tone: 'Digital Indigo', icon: 'folders', aliases: ['bibliotheque'] },
    { key: 'bim', name: 'BIM', color: '#47DBFF', tone: 'Holographic Cyan', icon: 'cube' },
  ].forEach(register);

  function resolve(key) {
    const k = String(key || '').toLowerCase().replace(/^sv-/, '');
    return REGISTRY.find(d => d.key === k || (d.aliases || []).includes(k)) || null;
  }
  const FALLBACK = { key: '', name: '', color: '#A4B0D7', tone: 'Titanium Silver', icon: 'building' };
  const meta = key => resolve(key) || FALLBACK;
  const iconOf = def => ICONS[def.icon] || ICONS.building;

  function mount(host, opts) {
    const items = (opts.items || []).map(item => ({ ...item, def: meta(item.key) }));
    const reduced = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const nav = document.createElement('nav');
    nav.className = 'sgd'; nav.setAttribute('aria-label', 'Services du projet');
    const track = document.createElement('div');
    track.className = 'sgd-track'; track.setAttribute('role', 'tablist');
    const menuBtn = document.createElement('button');
    menuBtn.type = 'button'; menuBtn.className = 'sgd-more'; menuBtn.setAttribute('aria-label', 'Afficher tous les services');
    menuBtn.setAttribute('aria-haspopup', 'true'); menuBtn.setAttribute('aria-expanded', 'false');
    menuBtn.innerHTML = ICONS.chevron;
    const menu = document.createElement('div');
    menu.className = 'sgd-menu'; menu.hidden = true; menu.setAttribute('role', 'menu');

    const label = item => item.def.short && item.label.length > 11 ? item.def.short : (item.def.name || item.label);
    for (const item of items) {
      const color = item.def.color, active = item.id === opts.active;
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'sgd-b' + (active ? ' on' : ''); b.dataset.svc = item.key; b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(active)); b.setAttribute('aria-label', item.label || item.def.name);
      b.style.setProperty('--sg', color);
      b.innerHTML = '<i>' + iconOf(item.def) + '</i><span></span><u class="sgd-ind" aria-hidden="true"></u>';
      b.querySelector('span').textContent = label(item);
      if (item.available === false) { b.classList.add('off'); b.title = 'Service à activer'; }
      b.addEventListener('click', () => { if (item.available === false) { if (opts.onInactive) opts.onInactive(item); } else if (!active) opts.onSelect(item); });
      track.append(b);
      const m = document.createElement('button');
      m.type = 'button'; m.className = 'sgd-mi' + (active ? ' on' : ''); m.setAttribute('role', 'menuitem'); m.style.setProperty('--sg', color);
      m.innerHTML = '<i>' + iconOf(item.def) + '</i><span></span>';
      m.querySelector('span').textContent = item.label || item.def.name;
      if (item.available === false) m.classList.add('off');
      m.addEventListener('click', () => { close(); if (item.available === false) { if (opts.onInactive) opts.onInactive(item); } else if (!active) opts.onSelect(item); });
      menu.append(m);
    }
    function close() { menu.hidden = true; menuBtn.setAttribute('aria-expanded', 'false'); doc.removeEventListener('pointerdown', outside, true); }
    const doc = document;
    function outside(e) { if (!nav.contains(e.target)) close(); }
    menuBtn.addEventListener('click', () => {
      const show = menu.hidden;
      menu.hidden = !show; menuBtn.setAttribute('aria-expanded', String(show));
      if (show) doc.addEventListener('pointerdown', outside, true); else doc.removeEventListener('pointerdown', outside, true);
    });
    nav.addEventListener('keydown', e => {
      if (e.key === 'Escape') { close(); menuBtn.focus(); return; }
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const tabs = [...track.querySelectorAll('.sgd-b')], at = tabs.indexOf(doc.activeElement);
      if (at < 0) return;
      const rtl = getComputedStyle(nav).direction === 'rtl', step = (e.key === 'ArrowRight') !== rtl ? 1 : -1;
      tabs[(at + step + tabs.length) % tabs.length].focus(); e.preventDefault();
    });
    nav.append(track, menuBtn, menu);
    host.prepend(nav);
    // Le service actif est ramené au centre de la barre (sans faire défiler la page).
    const on = track.querySelector('.sgd-b.on');
    if (on) requestAnimationFrame(() => {
      const target = on.offsetLeft - (track.clientWidth - on.offsetWidth) / 2;
      try { track.scrollTo({ left: target, behavior: reduced ? 'auto' : 'smooth' }); } catch (e) { track.scrollLeft = target; }
    });
    return nav;
  }


  // Design Quantum Glass généralisé à tous les services (1.0.363) : le hub (Radial · Liste · Icônes 3D) est construit sur les volets et outils RÉELS
  // du service (mêmes boutons, mêmes droits) ; un clic sur une destination déclenche le bouton d'origine, qui reste dans le DOM mais masqué.
  function mountHub(wrap, selected, icon) {
    if (typeof QuantumNav === 'undefined' || selected.querySelector('[data-quality360-inline]')) return false;
    const host = selected.querySelector(':scope > .st-volets'); if (!host) return false;
    const volets = [...host.querySelectorAll(':scope > details.st-qs')];
    const make = (b, id) => ({ id, label: (b.querySelector('span') || {}).textContent ? b.querySelector('span').textContent.trim() : id, svg: (b.querySelector('i') || {}).innerHTML || '', picture: 'grid', el: b });
    const groups = volets.map((d, i) => ({ d, i, tools: [...d.querySelectorAll('.st-tgrid > button')].filter(b => !b.hidden) })).filter(g => g.tools.length);
    if (!groups.length) return false;
    const nodes = groups.length === 1 ? groups[0].tools.map((b, j) => make(b, 't' + j))
      : groups.map(g => ({ id: 'v' + g.i, label: ((g.d.querySelector('summary b') || {}).textContent || 'Outils').trim(), svg: (g.d.querySelector('.st-qs-ic') || {}).innerHTML || '', picture: 'folder', children: g.tools.map((b, j) => make(b, 'v' + g.i + 't' + j)) }));
    const byId = new Map(); (function walk(list) { for (const n of list) { byId.set(n.id, n); if (n.children) walk(n.children); } })(nodes);
    const key = selected.dataset.sg || (selected.dataset.g || '').replace(/^sv-/, '').replace(/^sq$/, 'qual');
    const def = resolve(key);
    const name = (selected.querySelector('.st-node-copy b') || {}).textContent || 'Service';
    const box = document.createElement('div'); box.className = 'st-qg-hub';
    host.prepend(box);
    QuantumNav.mount(box, { title: name, nodes, icon, accent: def ? def.color : undefined, open: id => { const n = byId.get(id); if (n && n.el) n.el.click(); } });
    wrap.classList.add('st-hub-on'); selected.classList.add('st-qg-on');
    return true;
  }

  root.ServiceHub = { mount: mountHub };
  root.ServiceRegistry = { register, resolve, meta, all: () => REGISTRY.slice() };
  root.CompactGlassServiceDock = { mount };
})(typeof window !== 'undefined' ? window : globalThis);
