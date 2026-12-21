/* SiteTeam — icônes 3D du rail de raccourcis (1.0.405)
 * Chaque raccourci reçoit un objet 3D dessiné en SVG pur : faces claires, flancs ombrés, reflet de verre, détails à la teinte du raccourci (--c).
 * Aucun bitmap, aucun flou : net à toute densité d'écran. Les identifiants de dégradés sont uniques par instance.
 * DockIcons3D.svg(clé, nomIconeHistorique) → balise <svg> (chaîne) ou '' si aucun dessin ne correspond (l'icône filaire historique reste alors affichée). */
(function (root) {
  'use strict';
  let seq = 0;
  // teintes dérivées de --c (couleur du raccourci) ; la valeur d'attribut sert de repli si color-mix est absent
  const ACC_HI = 'color-mix(in srgb, var(--c, #2563eb) 52%, #ffffff)', ACC = 'var(--c, #2563eb)', ACC_LO = 'color-mix(in srgb, var(--c, #2563eb) 62%, #000000)';
  const defs = id => `<defs>
    <linearGradient id="${id}f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#d3e0f2"/></linearGradient>
    <linearGradient id="${id}t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#eef4fc"/></linearGradient>
    <linearGradient id="${id}s" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a9bbd6"/><stop offset="1" stop-color="#7189ad"/></linearGradient>
    <linearGradient id="${id}d" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8ea3c4"/><stop offset="1" stop-color="#5f789f"/></linearGradient>
    <linearGradient id="${id}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7dd3fc" style="stop-color:${ACC_HI}"/><stop offset="1" stop-color="#2563eb" style="stop-color:${ACC}"/></linearGradient>
    <linearGradient id="${id}k" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2563eb" style="stop-color:${ACC}"/><stop offset="1" stop-color="#0b2a6b" style="stop-color:${ACC_LO}"/></linearGradient>
    <linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
  </defs>`;
  const wrap = (id, body) => `<svg class="d3i" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${defs(id)}${body}</svg>`;
  const SH = 'fill="#0b1a33" fill-opacity=".28"';   // ombre portée plate sous l'objet (pas de flou)
  const seal = (id, cx, cy, r, glyph) => `<circle cx="${cx}" cy="${cy + 1.2}" r="${r}" ${SH}/><circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id}a)" stroke="#ffffff" stroke-width="1.4"/><ellipse cx="${cx}" cy="${cy - r * .4}" rx="${r * .66}" ry="${r * .36}" fill="url(#${id}g)"/>${glyph}`;

  const ART = {
    // Plans : feuille de plan en perspective (inclinée, avec épaisseur et piles derrière) dont la face montre un vrai dessin d'architecte :
    // cadre, anneaux et rayons d'un stade, terrain teinté, axes, cartouche. Les traits utilisent la teinte du raccourci (--c).
    plans: id => {
      const LN = `style="stroke:${ACC_LO}"`, AC = `style="stroke:${ACC}"`, M = 'matrix(.92 -.15 .15 .96 8 7.5)';
      const rays = []; for (let a = 0; a < 360; a += 20) { const r = a * Math.PI / 180; rays.push(`M${(16 + 7.4 * Math.cos(r)).toFixed(1)} ${(16.6 + 7.4 * Math.sin(r)).toFixed(1)}L${(16 + 12.4 * Math.cos(r)).toFixed(1)} ${(16.6 + 12.4 * Math.sin(r)).toFixed(1)}`); }
      const sheet = 'M1.4 0H30.6a1.4 1.4 0 0 1 1.4 1.4V38.6a1.4 1.4 0 0 1-1.4 1.4H1.4A1.4 1.4 0 0 1 0 38.6V1.4A1.4 1.4 0 0 1 1.4 0z';
      return wrap(id, `
        <g transform="translate(-1.4 2.8) ${M}" opacity=".95"><path d="${sheet}" fill="url(#${id}s)"/></g>
        <g transform="translate(1.6 -.4) ${M}"><path d="${sheet}" fill="url(#${id}t)" stroke="#c4d2e8" stroke-width=".6"/></g>
        <g transform="translate(3.4 1.5) ${M}"><path d="${sheet}" ${SH} transform="translate(0 2.6)"/><path d="${sheet}" fill="url(#${id}d)" transform="translate(1.9 2.3)"/>
          <path d="${sheet}" fill="url(#${id}f)" stroke="#c4d2e8" stroke-width=".6"/>
          <rect x="1.6" y="1.6" width="28.8" height="36.8" rx=".8" fill="none" ${LN} stroke-width=".6"/>
          <path d="M16 3v27M2.5 16.6h27" fill="none" ${AC} stroke-width=".35" stroke-dasharray="1.2 .9"/>
          <circle cx="16" cy="16.6" r="12.4" fill="none" ${LN} stroke-width=".8"/><circle cx="16" cy="16.6" r="9.9" fill="none" ${LN} stroke-width=".5"/><circle cx="16" cy="16.6" r="7.4" fill="none" ${LN} stroke-width=".8"/>
          <path d="${rays.join('')}" fill="none" ${AC} stroke-width=".45"/>
          <rect x="11" y="14" width="10" height="5.2" rx=".5" fill="url(#${id}a)" ${LN} stroke-width=".5"/><path d="M16 14v5.2" ${LN} stroke-width=".4"/><circle cx="16" cy="16.6" r="1.2" fill="none" ${LN} stroke-width=".4"/>
          <rect x="1.6" y="31.4" width="28.8" height="7" fill="#eaf1fb" ${LN} stroke-width=".5"/><path d="M12 31.4v7M21 31.4v7M12 34.9h18.4" fill="none" ${LN} stroke-width=".4"/>
          <rect x="2.6" y="32.6" width="7.6" height="4.6" rx=".6" fill="url(#${id}k)"/><path d="M13.4 33.4h6M13.4 36.2h6M22.4 33.4h6.6M22.4 36.9h4" fill="none" ${LN} stroke-width=".5" stroke-linecap="round"/>
        </g>`);
    },
    // Suivi technique : trois dalles empilées + pastille « validé »
    stack: id => {
      const slab = (cy, top, side1, side2) => `<path d="M8 ${cy}l16 8 16-8v4l-16 8-16-8z" fill="url(#${id}d)"/><path d="M8 ${cy}l16 8v4l-16-8z" fill="${side1}"/><path d="M24 ${cy + 8}l16-8v4l-16 8z" fill="${side2}"/><path d="M24 ${cy - 8}l16 8-16 8-16-8z" fill="${top}"/><path d="M8 ${cy}l16-8 16 8" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width=".9"/>`;
      return wrap(id, `<path d="M24 46.6l-17-8.5 17-8.5 17 8.5z" ${SH}/>
        ${slab(33, `url(#${id}s)`, '#6d84a9', '#52698f')}
        ${slab(26.5, `url(#${id}f)`, '#98abc9', '#7d93b6')}
        ${slab(20, `url(#${id}t)`, '#bccbe2', '#9fb2cf')}
        <path d="M24 12.4l-6.2 3.1 6.2 3.1 6.2-3.1z" fill="url(#${id}a)" opacity=".92"/>
        ${seal(id, 36.2, 11.6, 7.2, `<path d="M32.6 11.8l2.5 2.5 4.6-4.9" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`)}`);
    },
    // Maquette 3D : cube plein, fenêtres du bâtiment à la teinte du raccourci
    cube: id => wrap(id, `
      <path d="M24 46.2l-17-9.2V17.4l17 9.2z" ${SH} transform="translate(2.2 1.2)"/>
      <path d="M8 15.2l16 9v18.4l-16-9z" fill="url(#${id}s)"/>
      <path d="M24 24.2l16-9v18.4l-16 9z" fill="url(#${id}d)"/>
      <path d="M24 5.4l16 9.2-16 9-16-9z" fill="url(#${id}t)"/>
      <path d="M24 9.4l9.4 5.4-9.4 5.3-9.4-5.3z" fill="url(#${id}a)"/>
      <path d="M11.4 20.6l9.6 5.4v3.6l-9.6-5.4z M11.4 27.8l9.6 5.4v3.6l-9.6-5.4z" fill="url(#${id}a)" opacity=".95"/>
      <path d="M8 15.2l16-9.2 16 9" fill="none" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/>
      <path d="M8 15.2v18.4l16 9" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width=".9"/>`),
    // Modèles 3D : petit cube + orbite (rotation / visionneuse)
    model: id => wrap(id, `
      <path d="M24 33.6c-9.2 0-16.4-2.6-16.4-5.8s7.2-5.8 16.4-5.8 16.4 2.6 16.4 5.8-7.2 5.8-16.4 5.8z" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.6" transform="rotate(-18 24 27.8)"/>
      <g transform="translate(7.6 4.4) scale(.68)">
        <path d="M8 15.2l16 9v18.4l-16-9z" fill="url(#${id}s)"/><path d="M24 24.2l16-9v18.4l-16 9z" fill="url(#${id}d)"/><path d="M24 5.4l16 9.2-16 9-16-9z" fill="url(#${id}t)"/>
        <path d="M24 9.4l9.4 5.4-9.4 5.3-9.4-5.3z" fill="url(#${id}a)"/><path d="M8 15.2l16-9.2 16 9" fill="none" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/>
      </g>
      <path d="M7.9 30.6c3.4 3.2 9.8 4.8 16.1 4.4 7.7-.5 13.4-3 15.6-6.6" fill="none" stroke="#0b1a33" stroke-opacity=".3" stroke-width="3.2" stroke-linecap="round" transform="translate(0 1.2)"/>
      <path d="M7.9 30.6c3.4 3.2 9.8 4.8 16.1 4.4 7.7-.5 13.4-3 15.6-6.6" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
      <path d="M36.4 22.6l4.6 5.4-6.8 1.2z" fill="#fff"/>`),
    // Avancement : barres extrudées + flèche de progression
    bars: id => {
      const bar = (x, h, top, front, side) => `<path d="M${x} ${42 - h}h8.6v${h}H${x}z" fill="${front}"/><path d="M${x + 8.6} ${42 - h}l4.2-2.6V${39.4}l-4.2 2.6z" fill="${side}"/><path d="M${x} ${42 - h}l4.2-2.6h8.6l-4.2 2.6z" fill="${top}"/>`;
      return wrap(id, `<path d="M6 45.4h38l-3 -2.6H9z" ${SH}/>
        ${bar(7, 13, `url(#${id}t)`, `url(#${id}f)`, `url(#${id}s)`)}
        ${bar(19, 22, `url(#${id}t)`, `url(#${id}f)`, `url(#${id}s)`)}
        ${bar(31, 31, `url(#${id}t)`, `url(#${id}a)`, `url(#${id}k)`)}
        <path d="M8.4 22.4l9.4-6.2 7.2 3.8 12.4-11.6" fill="none" stroke="#0b1a33" stroke-opacity=".32" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" transform="translate(0 1.4)"/>
        <path d="M8.4 22.4l9.4-6.2 7.2 3.8 12.4-11.6" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M30.6 7.6l8.2-1.2-1.4 8.2z" fill="#fff"/>
        <path d="M33.6 13.2v28.2" stroke="#fff" stroke-opacity=".5" stroke-width="1.2" stroke-linecap="round"/>`);
    },
    // Planning : calendrier + barres de Gantt en relief
    gantt: id => wrap(id, `
      <rect x="8.4" y="9.4" width="33" height="33" rx="4" ${SH} transform="translate(0 1.6)"/>
      <rect x="7" y="8" width="34" height="33.4" rx="4" fill="url(#${id}f)" stroke="#c4d2e8" stroke-width="1"/>
      <path d="M7 12a4 4 0 0 1 4-4h26a4 4 0 0 1 4 4v4.6H7z" fill="url(#${id}k)"/>
      <path d="M7 12a4 4 0 0 1 4-4h26a4 4 0 0 1 4 4v1.8H7z" fill="url(#${id}g)" opacity=".7"/>
      <rect x="14" y="4.4" width="3.4" height="8" rx="1.7" fill="url(#${id}s)" stroke="#fff" stroke-width=".8"/><rect x="30.6" y="4.4" width="3.4" height="8" rx="1.7" fill="url(#${id}s)" stroke="#fff" stroke-width=".8"/>
      <g transform="translate(0 1.4)" fill="#0b1a33" fill-opacity=".3"><rect x="11" y="20.4" width="15" height="4.4" rx="2.2"/><rect x="18" y="27" width="17" height="4.4" rx="2.2"/><rect x="13" y="33.6" width="11" height="4.4" rx="2.2"/></g>
      <rect x="11" y="20.4" width="15" height="4.4" rx="2.2" fill="url(#${id}a)"/><rect x="18" y="27" width="17" height="4.4" rx="2.2" fill="url(#${id}k)"/><rect x="13" y="33.6" width="11" height="4.4" rx="2.2" fill="url(#${id}a)"/>`),
    // Principale : maison en volume
    house: id => wrap(id, `
      <path d="M8 43.6h33.6l-4-2.2H11z" ${SH}/>
      <path d="M11 24.6h22v17.4H11z" fill="url(#${id}f)"/>
      <path d="M33 24.6l7.4-3.6v17.4L33 42z" fill="url(#${id}d)"/>
      <path d="M22 9.6L7.4 24h29.2z" fill="url(#${id}a)"/>
      <path d="M22 9.6l7.4-3.6 14.6 14.4-7.4 3.6z" fill="url(#${id}k)"/>
      <path d="M22 9.6L10.6 21.2h6z" fill="url(#${id}g)" opacity=".8"/>
      <rect x="18.4" y="30.4" width="7.2" height="11.6" rx="1.4" fill="url(#${id}k)"/><circle cx="24" cy="36.6" r=".9" fill="#fff"/>
      <rect x="13" y="27.6" width="4" height="4" rx=".8" fill="url(#${id}a)"/><path d="M34.6 29l3 -1.5v5.2l-3 1.5z" fill="#cfe3ff" fill-opacity=".85"/>`),
    // Avancement du jour : cadran de progression
    gauge: id => wrap(id, `
      <circle cx="24" cy="26.2" r="18" ${SH}/>
      <circle cx="24" cy="24" r="18" fill="url(#${id}f)" stroke="#c4d2e8" stroke-width="1"/>
      <path d="M10.6 33.2a15 15 0 1 1 26.8 0" fill="none" stroke="url(#${id}s)" stroke-width="5.6" stroke-linecap="round"/>
      <path d="M10.6 33.2a15 15 0 0 1 8.4-19.4 15 15 0 0 1 13.2 1.6" fill="none" stroke="url(#${id}a)" stroke-width="5.6" stroke-linecap="round"/>
      <path d="M24 27.6l8-10.4" stroke="#0b1a33" stroke-opacity=".35" stroke-width="3.2" stroke-linecap="round" transform="translate(0 1.2)"/>
      <path d="M24 27.6l8-10.4" stroke="url(#${id}k)" stroke-width="3" stroke-linecap="round"/>
      <circle cx="24" cy="27.6" r="3.6" fill="url(#${id}t)" stroke="url(#${id}k)" stroke-width="1.8"/>`),
    // Nouveau PV : feuille + lignes + sceau « + »
    doc: id => wrap(id, `
      <path d="M13 8.4H29L37 16.4V41.4a3 3 0 0 1-3 3H13a3 3 0 0 1-3-3V11.4a3 3 0 0 1 3-3z" ${SH}/>
      <path d="M13 6H29L37 14V39a3 3 0 0 1-3 3H13a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3z" fill="url(#${id}f)" stroke="#c4d2e8" stroke-width="1"/>
      <path d="M29 6L37 14H32a3 3 0 0 1-3-3z" fill="url(#${id}s)"/>
      <rect x="14" y="17" width="12" height="3" rx="1.5" fill="url(#${id}k)"/>
      <rect x="14" y="23.4" width="18" height="2.6" rx="1.3" fill="#9fb2cf"/><rect x="14" y="29" width="18" height="2.6" rx="1.3" fill="#9fb2cf"/><rect x="14" y="34.6" width="9" height="2.6" rx="1.3" fill="#9fb2cf"/>
      ${seal(id, 35.6, 36.4, 8, `<path d="M35.6 32.4v8M31.6 36.4h8" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>`)}`),
    // Photos : deux cadres, paysage, soleil
    photos: id => wrap(id, `
      <g transform="rotate(-9 24 24)"><rect x="6" y="9" width="28" height="22" rx="3.4" fill="url(#${id}s)" stroke="#fff" stroke-opacity=".7" stroke-width="1"/></g>
      <rect x="11" y="15.6" width="30" height="25" rx="3.6" ${SH} transform="translate(0 1.6)"/>
      <rect x="10" y="14" width="30" height="25" rx="3.6" fill="url(#${id}t)" stroke="#c4d2e8" stroke-width="1"/>
      <rect x="12.6" y="16.6" width="24.8" height="19.8" rx="2" fill="url(#${id}a)"/>
      <circle cx="31.4" cy="22.2" r="3.2" fill="#fff" fill-opacity=".95"/>
      <path d="M12.6 36.4l7.6-10.6 5 6.4 3.6-4.2 8.6 8.4z" fill="url(#${id}k)"/>
      <path d="M12.6 36.4l7.6-10.6" stroke="#fff" stroke-opacity=".5" stroke-width="1"/>`),
  };
  // clé de raccourci → dessin ; à défaut, nom de l'icône filaire historique → dessin
  const BY_KEY = { plansqa: 'plans', reception: 'stack', maquette: 'cube', models3d: 'model', avancement: 'bars', planning: 'gantt', qhome: 'house', avjour: 'gauge', newpv: 'doc', pbatch: 'photos' };
  const BY_ICON = { layers: 'stack', cube: 'cube', grid: 'bars', gantt: 'gantt', home: 'house', trend: 'gauge', form: 'doc', camera: 'photos' };
  // Pictogrammes transparents : une encre bleue commune, avec des teintes réservées aux états.
  const PICTURES = new Map(Object.entries({
    plansqa: 'plans', reception: 'tasks', maquette: 'st_building', models3d: 'cube',
    avancement: 'st_chart', reports: 'report', qhome: 'home', quality: 'st_quality',
    library: 'st_binders', recolement: 'inbox', direction: 'award', espaces: 'briefcase',
    spatial: 'pin', planning: 'calendar', more: 'layers', bell: 'bell',
    inspection: 'st_inspection', beton: 'st_mixer', filter: 'funnel', export: 'external',
    share: 'share', dashboard: 'grid', voice: 'microphone', search: 'search',
    add: 'plus', profile: 'user', history: 'history', table: 'rows',
    planstack: 'sheet', structural: 'st_beam', screed: 'fill', maintenance: 'wrench',
    pv: 'form', topo: 'st_station', labo: 'st_flask', listing: 'rows',
    valid: 'check', reserve: 'st_warn', waiting: 'st_wait', deferred: 'st_rep',
    menu: 'menu', back: 'back', forward: 'back', down: 'chevdown',
    up: 'chevup', options: 'more', warning: 'alert', check: 'check',
    grid: 'grid', document: 'file', upload: 'upload', calendar: 'calendar',
    collapse: 'collapse', close: 'close', next: 'chevright', message: 'mail',
  }));
  const ALIASES = new Map([
    ['technical', 'reception'], ['rapports', 'reports'], ['avjour', 'avancement'],
    ['newpv', 'pv'], ['laboratory', 'labo'], ['histo', 'history'],
    ['admin', 'espaces'], ['person', 'profile'], ['vacant', 'profile'],
  ]);
  const LOCAL = {
    bell: '<path d="M19 15.5H5l1.5-2V9a5.5 5.5 0 0 1 11 0v4.5z" fill="#F2D9A2"/><path d="M9.75 19a2.25 2.25 0 0 0 4.5 0"/>',
    funnel: '<path d="M3.5 5h17l-6.3 7.3v5.2l-4.4 2.4v-7.6z"/>',
    microphone: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M6 11a6 6 0 0 0 12 0m-6 6v4m-3 0h6"/>',
  };
  const STATE_INK = { bell: '#805D23', reserve: '#805D23', valid: '#3C6953',
    check: '#3C6953', warning: '#934649', deferred: '#665881' };

  function badge(key, fallback = '', cls = '') {
    const name = ALIASES.get(key) || key;
    const picture = PICTURES.get(name);
    const shape = LOCAL[picture] || (typeof ICONS !== 'undefined' ? ICONS[picture] : '');
    if (!shape) return fallback;
    const ink = Object.prototype.hasOwnProperty.call(STATE_INK, name) ? STATE_INK[name] : '#3C5675';
    const transform = name === 'forward' ? ' transform="translate(24 0) scale(-1 1)"' : '';
    return `<svg class="crystal-icon ${cls}" data-picture="${picture}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g class="crystal-glyph" style="color:${ink}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"${transform}>${shape}</g></svg>`;
  }
  // Les lots du projet qui ont un emoji personnalisé gardent leur propre symbole.
  function lotBadge(lot) {
    const labels = { '🏗️': 'structural', '🏗': 'structural', '🪣': 'screed', '🔧': 'maintenance' };
    return badge(Object.prototype.hasOwnProperty.call(labels, lot.e) ? labels[lot.e] : '', lot.e || '');
  }
  function svg(key, iconName) {
    const art = ART[BY_KEY[key]];
    const legacy = ART[BY_ICON[iconName]];
    if (art) return art('d3' + (++seq).toString(36));
    return badge(key) || (legacy ? legacy('d3' + (++seq).toString(36)) : '');
  }
  root.DockIcons3D = { svg, badge, lotBadge, keys: Object.keys(BY_KEY), art: Object.keys(ART) };
  if (typeof module === 'object' && module.exports) module.exports = root.DockIcons3D;
})(typeof self !== 'undefined' ? self : this);
