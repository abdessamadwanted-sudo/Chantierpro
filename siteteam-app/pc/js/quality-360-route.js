// Cycle de vie du pack UI Quality 360°.
const Quality360Route = (() => {
  const destinations = Quality360Adapters.destinations;
  let component = null, active = null, inlineEnabled = false;
  // Application Shell Qualité : le contexte du service survit au changement de page (Historique, Paramètres, Plans, Planning…).
  // Il est lié au compte, à l'espace et au projet ; il tombe dès que l'un change, au retour à l'accueil des projets ou si l'accès est retiré.
  // Aucune donnée n'est conservée ici : uniquement « ce projet est ouvert dans le Service Qualité ».
  let shell = null, pendingPage = null;
  const shellScope = () => App.project ? { uid: Team.uid(), cid: Team.cid(), pid: App.project.id } : null;
  function shellActive() {
    const now = shellScope();
    return !!shell && !!now && shell.uid === now.uid && shell.cid === now.cid && shell.pid === now.pid && available();   // profil standard et V3 : le retour au service passe par Outils du projet en mode intégré (navigate)
  }
  function leave() { shell = null; pendingPage = null; }

  function available(project = App.project) {
    return Boolean(component && project && App.project?.id === project.id && Team.ready() && !ST.preview() && !Team.sharedOf(project.id) &&
      Team.company()?.plan === 'enterprise' && Team.flag('svcqual') &&
      (Team.me()?.service === 'qualite' || Team.isAdmin() && ST.configuredServices().includes('qualite')) &&
      Team.canProject(project.id) && Team.canSection('quality360'));
  }

  function register(mount, { inline = false } = {}) {
    if (typeof mount !== 'function' || component) throw new TypeError('Pack Quality 360° invalide ou déjà enregistré');
    component = mount;
    inlineEnabled = inline === true;
    return () => {
      if (component !== mount) return;
      component = null;
      inlineEnabled = false;
      revalidate();
    };
  }

  // Un retour depuis le cache du navigateur ne repasse pas par renderSection.
  // Garder uniquement la destination, jamais les données ni les droits de la session.
  let resumeTarget = null;
  function unmount() {
    resumeTarget = null;
    const session = active;
    if (!session) return;
    active = null;
    session.controller.abort();
    session.root.remove();
    try { session.cleanup?.(); } catch (error) { console.error("Démontage Quality 360°", error); }
  }

  function current(session) {
    return active === session && session.root.isConnected && App.section === session.section && available() &&
      (!session.inline || session.host.closest('details')?.open) &&
      session.uid === Team.uid() && session.cid === Team.cid() && session.pid === App.project.id;
  }

  function revalidate() {
    if (!active) return resumeQuality();
    const allowed = current(active);
    if (allowed && active.access === accessKey()) return;
    const { inline, host } = active;
    const leave = App.section === 'quality360';
    unmount();
    if (inline) {
      if (allowed) render(host, true);
      else if (host.isConnected && App.section==='ptools' && host.closest('.st-service-focus')) {
        showRetry(host);
      }
      return;
    }
    if (leave) {
      if (!allowed) App.section = 'ptools';
      return renderSection();
    }
  }

  const permitted = section => destinations.includes(section) &&
    (!Quality360Adapters.v6Destinations.includes(section) || Quality360Adapters.v6Enabled()) &&
    sectionOn(section) && Team.canSection(section);
  const accessKey = () => [Team.qualityV3(), Quality360Adapters.v6Enabled(), Quality360Adapters.isDirector(), ...destinations.map(section =>
    permitted(section) ? Team.lvl(SECTION_MOD[section] || 'projet') : 0)].join(',');

  function render(host, inline = false) {
    if (!available() || inline && (!inlineEnabled || App.section !== 'ptools' || !host.closest('details')?.open)) return;
    if (active?.host === host && current(active) && active.access === accessKey()) return;
    unmount();
    host.querySelector(':scope > .q-resume')?.remove();
    const root = document.createElement('div');
    root.className = 'q360 qv3';
    host.appendChild(root);
    const session = { root, host, inline, section: App.section, controller: new AbortController(), uid: Team.uid(), cid: Team.cid(), pid: App.project.id, access: accessKey() };
    active = session;
    shell = shellScope();
    const isCurrent = () => current(session) && session.access === accessKey();
    const openSection = section => {
      if (!isCurrent() || !permitted(section) || ST.preview()) return false;
      App.section = section;
      App.search = '';
      renderSection();
      return true;
    };
    try {
      const cleanup = component({
        root,
        signal: session.controller.signal,
        project: Object.freeze({ id: session.pid, name: App.project.name }),
        sections: Object.freeze(destinations.filter(permitted)),
        openSection,
        adapters: Quality360Adapters.create({ project: App.project, current: isCurrent, permitted, openSection }),
        registerNavigation: handler => { session.navigate = handler; },
      });
      if (cleanup != null && typeof cleanup !== 'function') throw new TypeError('Le montage doit retourner une fonction de nettoyage');
      if (active === session) session.cleanup = cleanup;
      else cleanup?.();
      // Navigation demandée depuis une page hors service (menu persistant) : on ouvre la page cible une fois le service monté.
      if (pendingPage && active === session) { const target = pendingPage; pendingPage = null; session.navigate?.(target); }
    } catch (error) {
      if (active === session) unmount();
      if(inline && host.isConnected) showRetry(host);
      throw error;
    }
  }

  const checked = new WeakSet();
  function syncInline(host) {
    if (!host?.isConnected || App.section !== 'ptools') return;
    const group = host.closest('details');
    // En vue dédiée, le résumé de l'accordéon est masqué et ne peut plus être touché.
    if (group && !group.open && group.parentElement?.classList.contains('st-service-focus') && available()) group.open=true;
    if (group?.open) {
      if(!available()){if(!active)showRetry(host);return;}
      render(host,true);
      if(!group.parentElement?.classList.contains('st-service-focus') || checked.has(host))return;
      checked.add(host);
      // L'ouverture du projet et l'arrivée des droits peuvent se chevaucher.
      // Une seule vérification différée par conteneur, sans réinitialiser une vue saine.
      const scope=shellScope();
      setTimeout(()=>{
        if(!host.isConnected || !group.open || document.hidden || App.section!=='ptools' ||
           !scope || scope.pid!==App.project?.id || scope.uid!==Team.uid() || scope.cid!==Team.cid())return;
        if(!available()){if(!active)showRetry(host);return;}
        if(!active || (active.host===host && (!current(active)||active.access!==accessKey())))render(host,true);
      },700);
    }
    else if (active?.host === host) unmount();
  }

  function showRetry(host) {
    if (host.querySelector('.q-resume') || host.querySelector('.q360')) return;
    const retry = document.createElement('button');
    retry.type='button';
    retry.className='q-resume';
    retry.textContent='Service Qualité indisponible · Réessayer';
    retry.onclick=()=>{if(host.isConnected && App.section==='ptools')renderSection();};
    host.append(retry);
  }

  function resumeQuality() {
    if (active || !resumeTarget || document.hidden) return;
    const {host,inline,uid,cid,pid,section}=resumeTarget;
    if(!host.isConnected || App.section!==section || App.project?.id!==pid ||
       Team.uid()!==uid || Team.cid()!==cid) {resumeTarget=null;return;}
    if(!available()){if(inline)showRetry(host);return;}
    if(inline)syncInline(host);
    else render(host);
  }

  window.addEventListener('pagehide', () => {
    if(!active)return;
    const {host,inline,uid,cid,pid,section}=active;
    unmount();
    resumeTarget={host,inline,uid,cid,pid,section};
  });
  window.addEventListener('pageshow',resumeQuality);
  window.addEventListener('online',resumeQuality);
  document.addEventListener('visibilitychange',resumeQuality);
  // Le bandeau du projet est commun; chaque raccourci reste filtré par les droits métier.
  const projectBarAvailable = project => available(project);
  const commonBar = project => available(project) && Quality360Adapters.v6Enabled();
  function menu() {
    if (!shellActive()) return [];
    const director = Quality360Adapters.isDirector();
    const pilot = Quality360Adapters.v6Enabled();
    const organization = permitted('org');
    const office = permitted('monespace') && Team.qualityV3();
    const docs = permitted('docq');
    const reception = permitted('reception');
    return [
      ['home', 'Accueil Qualité', 'home', true],
      ['team', 'Espaces professionnels', 'team', organization && office],
      ['admin', 'Espaces administratifs', 'folder', docs || organization && office],
      ['spatial', 'Périmètres terrain', 'layers', permitted('localisation')],
      ['direction', 'Organigramme & affectations', 'team', director && organization],
      ['technical', director ? 'Suivi général' : 'Suivi technique', 'layers', reception || permitted('beton')],
      ['administrative', 'Suivi administratif', 'table', pilot && docs && reception],
      ['laboratory', 'Laboratoire', 'form', pilot && permitted('labo')],
      ['library', 'Bibliothèque générale', 'folder', docs],
      ['recolement', 'Récolement et archives', 'folder', docs],
      ['planning', 'Planning', 'calendar', permitted('planning')],
      ['tasks', 'Mes tâches', 'tasks', permitted('tasks')],
      ['histo', 'Historique', 'history', sectionOn('histo') && Team.canSection('histo')],
      ['memberships', 'Memberships', 'team', Team.canInvite()],
      ['settings', 'Paramètres', 'settings', sectionOn('settings') && Team.canSection('settings')],
    ].filter(entry => entry[3]).map(([key, label, picture]) => [key, label, picture]);
  }

  function navigate(page) {
    if (!shellActive()) return false;
    if (!menu().some(([key]) => key === page)) return false;
    if (page === 'memberships') { Team.openCompany('membership'); return true; }
    if (page === 'histo' || page === 'settings') { App.section = page; App.search = ''; renderSection(); return true; }
    // Suivi technique : directement les tableaux historiques (sauf registre de supervision du directeur, pilote V6)
    if (page === 'technical' && !(Quality360Adapters.v6Enabled() && Quality360Adapters.isDirector())) {
      const section = permitted('reception') ? 'reception' : 'beton';
      App.recTab = null; App.recScope = 'all'; App.section = section; App.search = ''; renderSection(); return true;   // barre supérieure : Matrice générale (selon autorisations)
    }
    if (active && current(active) && active.access === accessKey() && active.navigate?.(page) === true) return true;
    // Aucun service monté (page historique affichée) : on revient dans le service, puis on ouvre la page demandée.
    pendingPage = page; App.section = inlineEnabled ? 'ptools' : 'quality360'; App.search = '';   // le service est monté dans « Outils du projet » (mode intégré) ou dans sa page dédiée
    Promise.resolve(renderSection()).finally(() => { pendingPage = null; });
    return true;
  }
  // Habille l'en-tête commun du service (logo SITE TEAM + icône du service, fil d'Ariane) sur n'importe quelle page du service.
  function decorate(appEl) {
    if (!appEl || !shellActive()) return false;
    appEl.classList.add('q-premium-shell', 'q-service-brand', 'q-pearl');   // 1.0.395 : rendu Perle du Service Qualité (fond gris perle, cadre étendu)
    const title = appEl.querySelector('.tb-title b');
    if (title && !title.classList.contains('q-brand-title')) {
      title.classList.add('q-brand-title');
      title.innerHTML = 'SITE<em>TEAM</em>';
      const mark = document.createElement('span');
      mark.className = 'q-service-mark'; mark.setAttribute('aria-label', 'Service Qualité'); mark.innerHTML = globalThis.DockIcons3D?.badge('quality', '', 'q-pearl-mark') || (typeof QEspaces !== 'undefined' ? QEspaces.BRAND : icon('shield'));
      title.append(mark);
    }
    const crumb = appEl.querySelector('.tb-crumb');
    if (crumb) {
      const organization = crumb.querySelector('a');
      const page = App.section === 'quality360' || App.section === 'ptools' ? '' : (SECTIONS[App.section]?.title || SECTIONS[App.section]?.label || '');
      crumb.replaceChildren(...(organization ? [organization, ' › '] : []), App.project.name + ' › Service Qualité' + (page ? ' › ' + page : ''));
    }
    return true;
  }
  return { register, available, render, syncInline, unmount, revalidate, projectBarAvailable, commonBar, menu, navigate, shellActive, leave, decorate };
})();
