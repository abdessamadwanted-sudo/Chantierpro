// SiteTeam 1.0.411 — Design « Bento » (demande du propriétaire, 24/12/2026 : planches de référence UI/UX)
// 1. Accueil : un chiffre clé, deux compteurs et les priorités du jour (chiffres RÉELS des projets, rien d'inventé)
// 2. Projet : barre du bas flottante de 3 à 5 onglets avec libellés (48 px minimum au toucher)
// Actif seulement avec le design « Sobre » (défaut) et le thème clair SiteTeam ; « Riche » et les thèmes sombres gardent leur présentation.
const DesignBento = (() => {
  const on = () => { const c = document.documentElement.classList; return c.contains('st-sobre') && c.contains('th-st') && !c.contains('th-std'); };
  const s = n => n > 1 ? 's' : '';

  // rows : [{ p, st }] — st vient de stats() dans renderHome ; f : ce que la personne a le droit et le choix de voir
  function priorities(rows, f) {
    const L = [];
    for (const { p, st } of rows) {
      if (f.pv && st.pv) L.push({ k: st.pvOld ? 0 : 4, n: st.pvOld || st.pv, p, go: 'pv', t: `${st.pv} PV à récupérer`, tag: st.pvOld ? `${st.pvOld} en retard` : 'Récent', c: st.pvOld ? 'r' : 'o' });
      if (f.tasks && st.open) L.push({ k: st.late ? 1 : 5, n: st.late || st.open, p, go: 'tasks', t: `${st.open} réserve${s(st.open)} à lever`, tag: st.late ? `${st.late} en retard` : `Ouverte${s(st.open)}`, c: st.late ? 'r' : 'o' });
      if (st.pvc) L.push({ k: 2, n: st.pvc, p, go: 'forms', t: `${st.pvc} PV à corriger`, tag: 'À corriger', c: 'o' });
      if (st.pva) L.push({ k: 3, n: st.pva, p, go: 'forms', t: `${st.pva} PV à valider`, tag: 'À valider', c: 'b' });
    }
    return L.sort((a, b) => a.k - b.k || b.n - a.n).slice(0, 3);
  }
  // un seul projet concerné : on y va directement (data-go, déjà géré par l'accueil) ; plusieurs : on demande lequel
  const target = (rows, key, where) => { const L = rows.filter(r => r.st[key]); return L.length === 1 ? `data-go="${L[0].p.id}|${where}"` : L.length ? `data-btgo="${key}|${where}"` : 'disabled'; };

  function homeHTML(rows, f) {
    if (!on() || !rows.length || !(f.pv || f.tasks || f.rec)) return '';
    const sum = k => rows.reduce((a, r) => a + (r.st[k] || 0), 0);
    const pv = f.pv ? sum('pv') : 0, open = f.tasks ? sum('open') : 0, late = f.tasks ? sum('late') : 0, today = f.rec ? sum('today') : 0, tot = pv + open;
    const parts = [f.pv ? `${pv} PV` : '', f.tasks ? `${open} réserve${s(open)}` : ''].filter(Boolean).join(' · ');
    const main = pv ? target(rows, 'pv', 'pv') : target(rows, 'open', 'tasks'), P = priorities(rows, f);
    return `<div class="bto" aria-label="Vue d'ensemble">
      ${f.pv || f.tasks ? `<button type="button" class="bt-t bt-main ${tot ? '' : 'ok'}" ${main}><span>À traiter</span><b>${tot}</b><small>${tot ? parts : 'Tout est à jour'}</small></button>` : ''}
      ${f.rec ? `<button type="button" class="bt-t" style="--c:#0E8F6E" ${target(rows, 'today', 'reception')}><i>${icon('layers')}</i><b>${today}</b><span>Réception${s(today)} aujourd'hui</span></button>` : ''}
      ${f.tasks ? `<button type="button" class="bt-t" style="--c:#D9480F" ${target(rows, 'open', 'tasks')}><i>${icon('tasks')}</i><b>${open}</b><span>Réserve${s(open)} ouverte${s(open)}${late ? ` · ${late} en retard` : ''}</span></button>` : ''}
    </div>
    ${P.length ? `<div class="bt-h">Priorités</div><div class="bt-list">${P.map(x => `<button type="button" class="bt-p" data-go="${x.p.id}|${x.go}"><i class="${x.c}"></i><span class="grow"><b>${esc(x.t)}</b><small>${esc(x.p.name || 'Projet sans nom')}</small></span><em class="${x.c}">${x.tag}</em>${icon('chevright')}</button>`).join('')}</div>` : ''}`;
  }
  function bindHome(root, rows) {
    root.querySelectorAll('[data-btgo]').forEach(b => b.onclick = async () => {
      const [key, where] = b.dataset.btgo.split('|');
      const L = rows.filter(r => r.st[key]).sort((a, c) => c.st[key] - a.st[key]);
      const id = await menu('Quel projet ?', L.map(r => ({ label: `${r.p.name} · ${r.st[key]}`, value: r.p.id }))); if (!id) return;
      await openProject(await DB.get('projects', id));
      if (where === 'pv') return goMissingPv();
      App.section = where; App.search = ''; if (where === 'tasks') App.taskFilter = 'open'; renderSection();
    });
  }

  // ---------- barre du bas d'un projet ----------
  const canGo = k => !!SECTIONS[k] && SECTIONS[k].available?.() !== false && sectionOn(k) && Team.canSection(k);
  function tabs() {
    const suivi = canGo('reception') ? 'reception' : canGo('beton') ? 'beton' : '';
    const L = [Team.ready() && ['home', 'home', 'Projet', 'ptools'], canGo('plans') && ['plans', 'plans', 'Plans', 'plans'], suivi && ['suivi', 'layers', 'Suivi', suivi],
      canGo('tasks') && ['tasks', 'tasks', 'Réserves', 'tasks'], canGo('photos') && ['photos', 'camera', 'Photos', 'photos']].filter(Boolean).slice(0, 4);
    return [...L, ['menu', 'menu', 'Menu', '']];
  }
  const tabOf = sec => ['ptools', 'quality360'].includes(sec) ? 'home' : ['reception', 'beton'].includes(sec) ? 'suivi' : sec;
  function mountNav(app) {
    if (!app || !on() || !App.project) return;
    app.querySelector('.st-pnav')?.remove();
    const L = tabs(); if (L.length < 3) return;
    const cur = tabOf(App.section), nav = document.createElement('nav');
    nav.className = 'st-pnav'; nav.setAttribute('aria-label', 'Navigation du projet'); nav.style.setProperty('--n', L.length);
    nav.innerHTML = L.map(([k, ic, l]) => `<button type="button" data-pn="${k}" ${k === cur ? 'class="on" aria-current="page"' : ''}>${icon(ic)}<span>${l}</span></button>`).join('');
    nav.querySelectorAll('[data-pn]').forEach(b => {
      const k = b.dataset.pn, to = (L.find(x => x[0] === k) || [])[3];
      let t = null, held = false;
      b.onclick = () => {
        if (held) { held = false; return; }
        if (k === 'menu') return openDrawer();
        if (k === 'suivi') App.recTab = null;
        if (k === 'home' && typeof Quality360Route !== 'undefined' && Quality360Route.navigate('home')) return;
        if (App.section === to) { const c = document.getElementById('content'); if (c) c.scrollTo({ top: 0, behavior: 'smooth' }); return; }
        App.section = to; App.search = ''; renderSection();
      };
      // appui long sur « Plans » : aperçu rapide de tous les plans (ancien bouton flottant de gauche)
      if (k === 'plans' && typeof openPlansQuick === 'function') {
        b.addEventListener('pointerdown', () => { held = false; clearTimeout(t); t = setTimeout(() => { held = true; openPlansQuick(); }, 550); });
        ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => b.addEventListener(ev, () => clearTimeout(t)));
        b.addEventListener('contextmenu', e => e.preventDefault());
      }
    });
    app.classList.add('with-pnav'); app.appendChild(nav);
  }
  return { on, homeHTML, bindHome, mountNav, priorities };
})();
globalThis.DesignBento = DesignBento;
