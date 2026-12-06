// Cycle de vie du pack UI Quality 360°.
const Quality360Route = (() => {
  const destinations = Quality360Adapters.destinations;
  let component = null, active = null, inlineEnabled = false;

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

  function unmount() {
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
    if (!active) return;
    const allowed = current(active);
    if (allowed && active.access === accessKey()) return;
    const { inline, host } = active;
    const leave = App.section === 'quality360';
    unmount();
    if (inline) { if (allowed) render(host, true); return; }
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
    if (active?.host === host && current(active)) return;
    unmount();
    const root = document.createElement('div');
    root.className = 'q360 qv3';
    host.appendChild(root);
    const session = { root, host, inline, section: App.section, controller: new AbortController(), uid: Team.uid(), cid: Team.cid(), pid: App.project.id, access: accessKey() };
    active = session;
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
    } catch (error) {
      if (active === session) unmount();
      throw error;
    }
  }

  function syncInline(host) {
    if (!host?.isConnected || App.section !== 'ptools') return;
    if (host.closest('details')?.open) render(host, true);
    else if (active?.host === host) unmount();
  }

  window.addEventListener('pagehide', unmount);
  // Le bandeau du projet est commun; chaque raccourci reste filtré par les droits métier.
  const projectBarAvailable = project => available(project);
  const commonBar = project => available(project) && Quality360Adapters.v6Enabled();
  function menu() {
    if (!active || !current(active) || active.access !== accessKey()) return [];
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
      ['memberships', 'Memberships', 'team', !Team.isPerso() && organization],
      ['settings', 'Paramètres', 'settings', sectionOn('settings') && Team.canSection('settings')],
    ].filter(entry => entry[3]).map(([key, label, picture]) => [key, label, picture]);
  }

  function navigate(page) {
    if (!active || !current(active) || active.access !== accessKey() || !available()) return false;
    if (!menu().some(([key]) => key === page)) return false;
    if (page === 'memberships') { Team.openCompany('mem'); return true; }
    if (page === 'histo' || page === 'settings') { App.section = page; App.search = ''; renderSection(); return true; }
    return active.navigate?.(page) === true;
  }
  return { register, available, render, syncInline, unmount, revalidate, projectBarAvailable, commonBar, menu, navigate };
})();
