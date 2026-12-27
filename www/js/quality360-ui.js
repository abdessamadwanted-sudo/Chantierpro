/* Structure et pictogrammes de docs/quality360-visual-v3/index.html. */
(() => {
  'use strict';
  const symbols = `
<symbol id="q360-v3-layers" viewBox="0 0 24 24"><path d="m12 2 10 6-10 6L2 8zM2 12l10 6 10-6M2 16l10 6 10-6"/></symbol>
<symbol id="q360-v3-cube" viewBox="0 0 24 24"><path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10"/></symbol>
<symbol id="q360-v3-plans" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 10h18M10 10v11M16 15h5"/></symbol>
<symbol id="q360-v3-book" viewBox="0 0 24 24"><path d="M12 6c-3-3-7-3-10-2v15c4-1 7 0 10 2 3-2 6-3 10-2V4c-3-1-7-1-10 2zm0 0v15"/></symbol>
<symbol id="q360-v3-user" viewBox="0 0 24 24"><circle cx="12" cy="7" r="4"/><path d="M3 22v-2a9 9 0 0 1 18 0v2"/></symbol>
<symbol id="q360-v3-hardhat" viewBox="0 0 24 24"><path d="M3 16v-2a9 9 0 0 1 5-8V4h8v2a9 9 0 0 1 5 8v2M8 6v7m8-7v7M2 16h20v4H2z"/></symbol>
<symbol id="q360-v3-case" viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4h8v3M3 12h18M10 12v3h4v-3"/></symbol>
<symbol id="q360-v3-folder-outline" viewBox="0 0 24 24"><path d="M3 19V6a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v2M3 19l2.5-7.3A2.4 2.4 0 0 1 8 10h12a1.8 1.8 0 0 1 1.7 2.4l-1.9 5.7a2.8 2.8 0 0 1-2.6 1.9H4.5A1.5 1.5 0 0 1 3 19Z"/></symbol>
<linearGradient id="q-fold-back" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2fb9b8"/><stop offset="1" stop-color="#0f6a70"/></linearGradient>
<linearGradient id="q-fold-front" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8ffcf1"/><stop offset=".45" stop-color="#38d8d3"/><stop offset="1" stop-color="#14868c"/></linearGradient>
<symbol id="q360-v3-folder" viewBox="0 0 24 24"><path d="M2.4 6.3c0-1 .8-1.8 1.8-1.8h4.5c.5 0 .9.2 1.2.6l1.1 1.3h8.8c1 0 1.8.8 1.8 1.8V18c0 1-.8 1.8-1.8 1.8H4.2c-1 0-1.8-.8-1.8-1.8z" fill="url(#q-fold-back)" stroke="#0e5b61" stroke-width=".7"/><path d="M2.6 10.4c0-.9.8-1.7 1.7-1.6h15.4c1 0 1.8.8 1.7 1.7l-.7 7.7c-.1 1-.9 1.7-1.9 1.7H4.9c-1 0-1.8-.7-1.9-1.7z" fill="url(#q-fold-front)" stroke="#c8fff9" stroke-opacity=".6" stroke-width=".6"/><path d="M4 10.3h16" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width=".7"/></symbol>
<symbol id="q360-v3-list" viewBox="0 0 24 24"><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/></symbol>
<symbol id="q360-v3-grid" viewBox="0 0 24 24"><rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5"/></symbol>
<symbol id="q360-v3-back" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7M8.5 12H21"/></symbol>
<symbol id="q360-v3-table" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 10h18M10 3v18"/></symbol>
<symbol id="q360-v3-archive" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="5" rx="1"/><path d="M5 8v13h14V8M9 12h6"/></symbol>
<symbol id="q360-v3-calendar" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v6M17 2v6M3 10h18M8 14h1m5 0h1m-7 4h1m5 0h1"/></symbol>
<symbol id="q360-v3-tasks" viewBox="0 0 24 24"><path d="m2 6 2 2 4-4m-6 9 2 2 4-4m-6 9 2 2 4-4M12 6h10M12 13h10M12 20h10"/></symbol>
<symbol id="q360-v3-plus" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v10M7 12h10"/></symbol>
<symbol id="q360-v3-shield" viewBox="0 0 24 24"><path d="M12 2 3 6v5c0 5 3.5 9 9 11 5.5-2 9-6 9-11V6zM8 12l3 3 5-6"/></symbol>
<symbol id="q360-v3-lab" viewBox="0 0 24 24"><path d="M9 3h6m-5 0v7l-6 8a2 2 0 0 0 2 3h12a2 2 0 0 0 2-3l-6-8V3m-7 12h10"/></symbol>
  `;
  const modules = [
    ['technical', 'Suivi technique', 'table'],
    ['documents', 'Documents', 'folder'],
    ['recolement', 'Récolement', 'archive'],
    ['planning', 'Planning', 'calendar'],
    ['tasks', 'Mes tâches', 'tasks'],
    ['customize', 'Personnaliser', 'plus'],
  ];
  const additional = [
    ['tables', 'Mes tableaux', 'table'], ['ouvrage', 'Dossiers ouvrages', 'folder'],
    ['spatial', 'Organisation spatiale', 'plans'], ['zones', 'Plans de ma zone', 'plans'],
    ['photos', 'Photos', 'folder'],
  ];
  const moduleOf = id => [...modules, ...additional].find(item => item[0] === id);
  const titles = { admin: 'Pôle administratif', terrain: 'Pôle terrain', direction: 'Direction Qualité',
    team: 'Espace Équipe', delegation: 'Supervision déléguée', library: 'Bibliothèque générale', sharedLibrary: 'Arborescence commune',
    laboratory: 'PV Laboratoire', administrative: 'Suivi administratif', mandate: 'Affectation et ouvrages' };
  const messages = {
    denied: 'Accès non autorisé', offline: 'Hors connexion — données masquées', stale: 'Accès à actualiser',
    unavailable: 'Fonction indisponible', empty: 'Aucune donnée disponible', loading: 'Chargement…',
  };
  const evidenceLabels = {
    reception: 'Fiche de réception', 'lab-frais': 'Béton frais', 'lab-7': 'Laboratoire 7 j', 'lab-28': 'Laboratoire 28 j',
    'lab-sol': 'Essais de sol', 'lab-proctor': 'Proctor', 'lab-compactage': 'Compactage', 'lab-autre': 'Autres essais',
    topo: 'PV Topographie', 'listing-beton': 'Listing béton', autre: 'Autre justificatif',
  };
  const evidenceStatuses = { recu: 'Reçu', 'a-verifier': 'À vérifier', accepte: 'Accepté', rejete: 'Rejeté' };
  const ico = id => '<svg class="ico" aria-hidden="true" viewBox="0 0 24 24"><use href="#q360-v3-' + id + '"/></svg>';

  function mount({ root, signal, project, adapters: a, registerNavigation }) {
    let generation = 0, page = 'home', officeReturn = 'home', moduleReturn = 'home', directionPage = 0;
    let caps, frame, officeMember = null, folderId = null;
    let structureAxis = 'location', structurePath = [], structurePages = [null];
    let workPages = [null], evidenceSelection = null;
    const booksState = { path: ['Bibliothèque'], active: 0, power: 87, query: '' };
    function bookAction(title) {
      const routes = { 'Suivi technique':'technical', Réceptions:'technical', Ouvrages:'technical', Statistiques:'technical',
        Administration:'administrative', Manquants:'administrative', Laboratoire:'laboratory', Planning:'planning',
        Équipe:'team', Direction:'direction', Affectations:'direction', Encadrement:'team', Collaboration:'team',
        Zones:'spatial', Niveaux:'spatial', Récolement:'recolement', Historique:'histo', Tâches:'tasks' };
      const item = Quality360Route.menu().find(([k]) => k === routes[title]);
      if (item) return ['Ouvrir · ' + item[1], () => Quality360Route.navigate(item[0])];
      const section = ({ Plans:'plans', 'Maquette 3D':links('drawings').includes('models3d')?'models3d':'maquette',
        Photos:'photos', Avancement:'avancement', CPS:'clauses', 'Cahier des clauses':'clauses' })[title];
      if (section && [...links('drawings'), ...links('reference')].includes(section)) return ['Ouvrir · ' + title, () => open(section)];
      return null;
    }
    let libraryPath = [];
    const live = () => !signal.aborted && !document.hidden && navigator.onLine;
    const add = (parent, tag, cls, text) => {
      const element = document.createElement(tag);
      if (cls) element.className = cls;
      if (text != null) element.textContent = text;
      parent.append(element);
      return element;
    };
    const symbol = (parent, id) => parent.insertAdjacentHTML('beforeend', ico(id));
    const button = (parent, label, click, cls, disabled = false) => {
      const element = add(parent, 'button', cls, label);
      element.type = 'button';
      element.disabled = disabled;
      element.addEventListener('click', click);
      return element;
    };
    const status = (parent, value) => add(parent, 'p', 'q-status', messages[value] || value);
    const go = target => {
      if (!live()) return;
      // Suivi technique : ouvre directement les tableaux (plus de page intermédiaire), sauf le registre de supervision de la direction (pilote V6)
      if (target === 'technical' && caps && !(caps.v6 && (caps.director || moduleReturn === 'office'))) {
        if (typeof App !== 'undefined') App.recScope = 'mine';   // Quality Collaboration : le radial ouvre « Mon suivi technique » (zones de la mission)
        if (open(caps.historical?.ferraillage === 'available' ? 'reception' : 'beton')) return;
      }
      page = target;
      render();
    };
    registerNavigation?.(target => {
      if (!live() || !caps) return false;
      officeMember = null; officeReturn = 'home'; moduleReturn = 'home';
      if (target === 'direction') directionPage = 0;
      if (target === 'spatial') { structureAxis = 'location'; structurePath = []; structurePages = [null]; }
      go(target); return true;
    });
    const open = section => live() && a.open(section);
    const links = key => caps?.links?.[key] || [];
    const link = (parent, label, group, route) => button(parent, label, () => open(route), 'q-row', !links(group).includes(route));

    let unavailableHint = '';   // message explicite pour une page dont la source personnelle est absente (au lieu de « Fonction indisponible »)
    async function read(parent, operation, accept, ...args) {
      const view = generation, hint = unavailableHint; unavailableHint = '';
      const waiting = status(parent, 'loading');
      try {
        const result = await a[operation](...args);
        if (view !== generation || !live()) return;
        waiting.remove();
        if (result.status === 'ready') accept(result.data);
        else status(parent, result.status === 'unavailable' && hint ? hint : result.status);
      } catch {
        if (view === generation && live()) { waiting.remove(); status(parent, hint || 'unavailable'); }
      }
    }
    function tile(parent, id, target = id) {
      const [, title, picture] = moduleOf(id);
      const element = button(parent, null, () => {
        if (page === 'home') { officeMember = null; if (target === 'customize') officeReturn = 'home'; }
        moduleReturn = page;
        go(target);
      }, 'q-tile');
      symbol(element, picture);
      add(element, 'span', '', title);
      return element;
    }
    function row(parent, title, detail, icon = 'user', click) {
      const element = click ? button(parent, null, click, 'q-row') : add(parent, 'div', 'q-row');
      symbol(element, icon);
      if (icon === 'folder') element.dataset.hue = String([...String(title)].reduce((n, c) => n + c.charCodeAt(0), 0) % 8);   // dossiers : teinte stable par nom (palette V2)
      const text = add(element, 'span');
      add(text, 'strong', '', title);
      if (detail) add(text, 'small', '', detail);
      if (click) add(element, 'i', '', '›').setAttribute('aria-hidden', 'true');
      return element;
    }
    // Le bandeau historique st-qa appartient à Outils du projet, jamais au bureau.
    function categories() {
      const block = add(frame, 'div', 'q-categories');
      add(block, 'h3', '', 'Outils du service et référentiel commun');
      const group = (name, initial = false) => {
        const section = add(block, 'details');
        section.open = initial;
        add(section, 'summary', '', name);
        return add(section, 'div', 'q-category-grid');
      };
      const nav = (parent, title, picture, area, section) => {
        const allowed = links(area).includes(section);
        const control = button(parent, null, () => open(section), 'q-tile', !allowed);
        control.setAttribute('aria-label', title);
        if (!allowed) control.setAttribute('aria-description', 'Accès non autorisé');
        symbol(control, picture);
        add(control, 'span', '', title);
        if (!allowed) add(control, 'small', '', 'Accès non autorisé');
        return control;
      };
      const management = group('Management');
      for (const [title, target, picture] of [['Direction Qualité', 'direction', 'user'], ['Espaces individuels', 'office', 'case']]) {
        const control = button(management, null, () => { officeReturn = 'home'; officeMember = null; go(target); }, 'q-tile');
        symbol(control, picture); add(control, 'span', '', title);
      }
      nav(management, 'Organigramme', 'user', 'teams', 'org');
      tile(management, 'planning'); tile(management, 'tasks');
      const technique = group('Technique');
      for (const id of ['technical', 'tables', 'spatial']) tile(technique, id);
      nav(technique, 'Plans & études', 'plans', 'reference', 'plans');
      nav(technique, 'Maquette 3D', 'cube', 'reference', 'maquette');
      const documentation = group('Documentation technique', true);
      nav(documentation, 'CPS & Normes', 'book', 'reference', 'clauses');
      for (const [label, category] of [
        ['PAQ & Procédures', 'paq'], ['Agréments & Visas', 'visa'], ['Rapports laboratoire', 'labo'], ['Fiches de réception', 'pv'],
      ]) {
        const control = button(documentation, null, () => a.openDocCategory(category), 'q-tile',
          !links('documents').includes('docq'));
        symbol(control, 'folder'); add(control, 'span', '', label);
      }
      tile(documentation, 'ouvrage'); tile(documentation, 'recolement');
      const archive = button(documentation, null, () => a.openDocCategory('archive'), 'q-tile', !links('documents').includes('docq'));
      symbol(archive, 'archive'); add(archive, 'span', '', 'Archives & DOE');
    }
    function home() {
      add(frame, 'h2', 'q-title', 'Service Qualité 360°');
      const director = button(frame, null, () => { directionPage = 0; go('direction'); }, 'q-director');
      symbol(director, 'shield');
      director.append(document.createTextNode('Directeur Qualité'));
      frame.insertAdjacentHTML('beforeend', '<svg class="q-connect" aria-hidden="true" viewBox="0 0 300 34" preserveAspectRatio="none"><path d="M150 0V16H75V34M150 16H225V34"/></svg>');
      const poles = add(frame, 'div', 'q-poles');
      const captions = {};
      for (const [id, label, picture] of [['admin', 'Administratif', 'case'], ['terrain', 'Terrain', 'hardhat']]) {
        const pole = button(poles, null, () => go(id), 'q-pole ' + (id === 'admin' ? 'q-pole-admin' : 'q-pole-terrain'));
        pole.setAttribute('aria-label', label);
        symbol(pole, picture);
        add(pole, 'strong', '', label);
        captions[id] = add(pole, 'small');
        add(pole, 'span', '', id === 'admin' ? 'Espaces métier' : 'Périmètres et travaux');
      }
      if (caps.teams === 'available') {
        const view = generation;
        a.readTeams().then(result => {
          if (view !== generation || !live() || result.status !== 'ready') return;
          for (const [key, pole] of [['admin', 'admin'], ['terrain', 'chantier']]) {
            const people = result.data.filter(member => member.pole === pole && !member.vacant);
            if (people.length) captions[key].textContent = people.length === 1 ? people[0].name : people.length + ' collaborateurs';
          }
        }).catch(() => {});
      }
      add(frame, 'hr', 'q-divider');
      if (!caps.privateAccess) status(frame, 'Les outils du projet restent accessibles. Les bureaux individuels et les données nominatives nécessitent l’activation par l’organisation.');

      if (links('spatial').includes('localisation')) row(frame, 'Périmètres du projet', 'Organisation spatiale · zones et ouvrages', 'plans', () => go('spatial'));
      const grid = add(frame, 'div', 'q-modules');
      for (const [id] of modules) tile(grid, id);
      categories();
    }
    function openOwnOffice() {
      officeReturn = page;
      officeMember = null;
      go('office');
    }
    function v6Menu() {
      const nav = add(frame, 'nav', 'q-list');
      nav.setAttribute('aria-label', 'Navigation Qualité');
      if (caps.director) {
        row(nav, 'Espace Directeur', 'Organigramme et supervision', 'shield', () => go('home'));
        if (caps.manageAssignments && links('teams').includes('org'))
          row(nav, 'Accès et affectations', 'Gestion depuis l’organigramme', 'user', () => open('org'));
      }
      row(nav, 'Espace Équipe', 'Administratif et Terrain', 'user', () => go('team'));
      if (caps.workspaces === 'available') row(nav, 'Mon bureau', '', 'case', openOwnOffice);
      if (caps.director && links('historical').length)
        row(nav, 'Suivi technique', 'Tableaux historiques', 'table', () => go('technical'));
      if (links('documents').includes('docq') && links('historical').includes('reception'))
        row(nav, 'Suivi administratif', 'Projection des lignes Terrain partagées', 'table', () => go('administrative'));
      if (links('documents').length || links('reference').includes('clauses')) {
        row(nav, 'Bibliothèque générale', 'Documents du projet', 'book', () => go('library'));
      }
      if (links('documents').includes('docq')) row(nav, 'Récolement', 'Préparer les pièces et le bordereau', 'archive', () => go('recolement'));
      if (links('services').includes('labo') || links('documents').includes('docq')) {
        row(nav, 'PV Laboratoire', 'Rapports et essais existants', 'lab', () => go('laboratory'));
      }
      if (links('services').includes('histo')) row(nav, 'Historique du projet', '', 'tasks', () => open('histo'));
      if (links('services').includes('settings')) row(nav, 'Paramètres', '', 'case', () => open('settings'));
      if (links('spatial').includes('localisation')) row(nav, 'Structure du projet', 'Périmètres et lots', 'plans', () => go('spatial'));
    }
    function v6Home() {
      add(frame, 'h2', 'q-title', caps.director ? 'Espace Directeur' : 'Espace Équipe');
      if (caps.director) {
        const director = button(frame, null, () => { directionPage = 0; go('direction'); }, 'q-director');
        symbol(director, 'shield');
        add(director, 'strong', '', 'Directeur Qualité');
        frame.insertAdjacentHTML('beforeend', '<svg class="q-connect" aria-hidden="true" viewBox="0 0 300 34" preserveAspectRatio="none"><path d="M150 0V16H75V34M150 16H225V34"/></svg>');
      } else if (caps.workspaces === 'available') {
        row(frame, 'Mon bureau', a.actorName(), 'case', openOwnOffice);
        const view = generation;
        a.readDelegation().then(result => {
          if (result.data === true && live() && view === generation)
            row(frame, 'Supervision déléguée', 'Bureaux explicitement autorisés', 'shield', () => go('delegation'));
        }).catch(() => {});
      }
      const poles = add(frame, 'div', 'q-poles');
      if (caps.teams === 'available') {
        const labels = [['admin', 'Administratif', 'case'], ['chantier', 'Terrain', 'hardhat']];
        const cards = labels.map(([id, label, picture]) => {
          const control = button(poles, null, () => go(id === 'admin' ? 'admin' : 'terrain'), 'q-pole ' + (id === 'admin' ? 'q-pole-admin' : 'q-pole-terrain'));
          control.setAttribute('aria-label', label);
          symbol(control, picture);
          add(control, 'strong', '', id === 'admin' ? 'Équipe administrative' : 'Équipe terrain');
          return [id, control];
        });
        const view = generation;
        a.readTeams().then(result => {
          if (result.status !== 'ready' || !live() || view !== generation) return;
          for (const [id, card] of cards) {
            const people = result.data.filter(person => person.pole === id && !person.vacant);
            if (caps.director) add(card, 'small', '', people.length + (people.length === 1 ? ' collaborateur' : ' collaborateurs'));
          }
        }).catch(() => {});
      }
      if (links('spatial').includes('localisation')) row(frame, 'Périmètres permanents', 'Affectations et ouvrages · données conservées', 'plans', () => { structureAxis = 'location'; structurePath = []; structurePages = [null]; go('spatial'); });
      v6Menu();
    }
    function teamList(people, workspaces) {
      const visible = caps.v6 && !caps.director ? people.filter(person => workspaces.some(space => space.nodeId === person.id)) : people;
      const selected = ['direction', 'team', 'delegation'].includes(page) ? visible :
        visible.filter(person => person.pole === (page === 'admin' ? 'admin' : 'chantier'));
      if (!selected.length) { status(frame, 'empty'); return; }
      const list = add(frame, 'div', caps.v6 ? 'q-list q-members-grid' : 'q-list');
      for (const person of selected) {
        const parent = people.find(item => item.id === person.parentId);
        const position = memPoste({ poste: person.position })?.n || person.position;
        const grants = workspaces.find(item => item.nodeId === person.id);
        const kind = person.pole === 'admin' && grants &&
          (grants.office.documents || grants.office.tasks || grants.office.tables) ? 'office' :
          grants?.zones.length ? 'terrain' : null;
        const detail = [position, person.vacant ? 'Poste vacant' : '', parent ? 'N+1 : ' + parent.name : ''].filter(Boolean).join(' · ');
        const openOffice = async () => {
          officeReturn = page;
          officeMember = grants?.self ? null : person;
          if (grants?.self || kind) { go('office'); return; }
          const view = generation;
          if (view === generation && live() && !await a.openTeamMember(person.id) && view === generation) status(list, 'unavailable');
        };
        if (!caps.v6) { row(list, person.name, detail, 'user', openOffice); continue; }
        const card = add(list, 'article', 'q-member-card');
        card.dataset.pole = person.pole;
        const heading = add(card, 'div', 'q-member-heading');
        symbol(heading, person.pole === 'chantier' ? 'hardhat' : 'user');
        const identity = add(heading, 'div');
        add(identity, 'strong', '', person.name);
        add(identity, 'small', '', detail);
        add(identity, 'small', '', person.pole === 'admin' ? 'Équipe administrative' : person.pole === 'chantier' ? 'Équipe terrain' : 'Direction');
        const actions = add(card, 'div', 'q-member-actions');
        const profileControl = button(actions, 'Profil', () => {
          details.hidden = !details.hidden;
          profileControl.setAttribute('aria-expanded', String(!details.hidden));
        }, 'q-back');
        profileControl.setAttribute('aria-expanded', 'false');
        button(actions, 'Bureau · ' + person.name, openOffice, 'q-back q-open-office', !grants || person.vacant);
        const details = add(card, 'div', 'q-member-details');
        details.hidden = true;
        add(details, 'small', '', 'Fonction : ' + (position || 'Non renseignée'));
        if (parent) add(details, 'small', '', 'N+1 : ' + parent.name);
        if (person.vacant) add(details, 'small', '', 'Poste vacant');
        if (grants?.zones?.length) add(details, 'small', '', 'Périmètres autorisés : ' + grants.zones.join(' · '));
        if (!grants) add(details, 'small', '', 'Bureau : accès à vérifier');
      }
    }
    function team() {
      read(frame, 'readTeams', async people => {
        const view = generation;
        const result = await a.readWorkspaces();
        if (live() && view === generation) teamList(people, result.data || []);
      });
      if (caps.manageAssignments && links('teams').includes('org')) link(frame, 'Gérer les postes et affectations', 'teams', 'org');
      if (caps.privateAccess && caps.workspaces === 'available') {
        row(frame, 'Mon bureau', a.actorName(), 'case', openOwnOffice);
        const view = generation;
        a.readDelegation().then(result => {
          if (result.data === true && live() && view === generation)
            row(frame, 'Supervision déléguée', '', 'shield', () => go('delegation'));
        }).catch(() => {});
      }
      if (page === 'team' || page === 'direction') {
        for (const [id, name] of [['admin', 'Administratif'], ['terrain', 'Terrain']]) {
          button(frame, name, () => go(id), 'q-back');
        }
      }
    }
    function profile(name, description) {
      const card = add(frame, 'div', 'q-profile');
      symbol(card, 'user');
      const identity = add(card, 'div');
      add(identity, 'h3', '', name || 'Mon espace');
      add(identity, 'p', '', description);
      add(identity, 'small', '', 'Espace nominatif · Accès contrôlé');
      return identity;
    }

    function office() {
      const model = a.workspaceLayout();
      if (model.status !== 'ready') { status(frame, model.status); return; }
      const identity = profile(officeMember?.name || a.actorName(), 'Bureau nominatif');
      const subtitle = identity.querySelector('p');
      add(frame, 'h3', '', 'Mes modules');
      const grid = add(frame, 'div', 'q-modules');
      grid.setAttribute('aria-label', 'Mes raccourcis');
      if (!officeMember) {
        for (const id of model.data.order) tile(grid, id);
        tile(grid, 'customize');
        link(frame, 'Ouvrir le bureau complet', 'workspaces', 'monespace');
      }
      read(frame, 'readWorkspaces', spaces => {
        const space = spaces.find(item => officeMember ? item.nodeId === officeMember.id : item.self);
        if (!space) { if (officeMember) status(frame, 'denied'); return; }
        const delegated = !!officeMember;
        if (space.zones.length) {
          subtitle.textContent = 'Pôle terrain · Zones ' + space.zones.join(' · ');
          if (delegated || !model.data.order.includes('zones')) tile(grid, 'zones');
          if (delegated) {
            row(frame, 'Suivi technique individuel', '', 'table', () => a.openMemberWorkspace(officeMember.id, 'terrain'));
          } else if (caps.v6) {
            row(frame, 'Suivi technique individuel', '', 'table', async () => {
              if (!await a.openOwnTechnical() && live()) status(frame, 'denied');
            });
          }
        } else subtitle.textContent = 'Pôle administratif · Bureau nominatif';
        if (space.office?.documents && caps.myDocuments === 'available') {
          add(frame, 'h3', '', 'Classement personnel');
          if (delegated) {
            tile(grid, 'documents');
            row(frame, 'Consulter le bureau administratif', '', 'folder', () => a.openMemberWorkspace(officeMember.id, 'office'));
          } else folderTree(null, true);
        }
      });
    }
    function folderTree(parentId = null, compact = false) {
      const host = frame;
      read(host, 'readFolderTree', model => {
        const container = add(host, 'div', 'q-folder-tree');
        const items = model.folders;
        const selected = parentId && items.find(item => item.id === parentId);
        if (parentId && !selected) { status(host, 'unavailable'); return; }
        const openFolder = id => {
          folderId = id;
          moduleReturn = 'office';
          go('folder');
        };
        const refresh = async (input) => {
          if (!await a.saveFolder(input)) { if (container.isConnected) status(container, 'Action refusée ou nom déjà utilisé.'); return; }
          if (container.isConnected && live()) render();
        };
        const create = async parent => {
          const answer = await formSheet('Nouveau sous-dossier', [{ name: 'name', label: 'Nom du dossier' }], { quality: true });
          if (answer?.name && container.isConnected) await refresh({ parent, name: answer.name });
        };
        function tree(parent, node, depth) {
          if (depth > 12) return;
          for (const child of items.filter(item => item.parent === node)) {
            const directory = add(parent, 'details');
            directory.open = depth === 0;
            const summary = add(directory, 'summary');
            symbol(summary, 'folder'); add(summary, 'span', '', child.name);
            const content = add(directory, 'div', 'q-subfolders');
            tree(content, child.id, depth + 1);
            row(content, 'Ouvrir le dossier', '', 'folder', () => openFolder(child.id));
            button(content, '+ Sous-dossier', () => create(child.id), 'q-back');
          }
        }
        tree(container, parentId, 0);
        if (selected) {
          host.querySelector('h2').textContent = selected.name;
          profile(a.actorName(), 'Classement personnel');
          const rename = async () => {
            const answer = await formSheet('Renommer le dossier', [{ name: 'name', label: 'Nouveau nom', value: selected.name }], { quality: true });
            if (answer?.name && container.isConnected) await refresh({ id: selected.id, name: answer.name });
          };
          button(host, '+ Sous-dossier', () => create(selected.id), 'q-back');
          button(host, 'Renommer le dossier', rename, 'q-back');
          button(host, 'Rattacher un document', async () => {
            if (await a.addFolderDocument(selected.id) && live() && container.isConnected) render();
          }, 'q-back');
      read(host, 'readOfficeDocuments', data => {
            for (const entry of data.entries.filter(item => selected.entries.includes(item.id))) {
              row(host, entry.title, '', 'folder', async () => {
                if (!await a.openOfficeDocument(entry.id) && host.isConnected) status(host, 'Document indisponible ou à synchroniser.');
              });
              const targets = items.filter(item => item.id !== selected.id);
              if (!targets.length) continue;
              const actions = add(host, 'div', 'q-actions');
              for (const copy of [true, false]) {
                const label = copy ? 'Copier le classement' : 'Déplacer le classement';
                button(actions, label, async () => {
                  const to = await menu(label, targets.map(item => ({ value: item.id, label: item.name, icon: 'folder' })), { quality: true });
                  if (!to || !host.isConnected) return;
                  if (await a.classifyFolderDocument({ from: selected.id, to, id: entry.id, copy })) {
                    if (host.isConnected) render();
                  } else if (host.isConnected) status(host, 'Action refusée ou accès révoqué.');
                }, 'q-back');
              }
            }
          });
        } else {
          const form = add(host, 'form', 'q-form');
          const label = add(form, 'label', '', 'Nouveau dossier');
          const input = add(label, 'input');
          input.placeholder = 'Nom du dossier'; input.maxLength = 100; input.required = true;
          const submit = add(form, 'button', 'q-back', '+ Créer'); submit.type = 'submit';
          form.addEventListener('submit', async event => {
            event.preventDefault();
            submit.disabled = true;
            await refresh({ name: input.value });
            if (submit.isConnected) submit.disabled = false;
          });
        }
        link(host, 'Importer ou scanner dans la GED', 'documents', 'docq');
        if (!compact && !selected) documents(false, true);
      });
    }
    function customize() {
      const model = a.workspaceLayout();
      if (model.status !== 'ready') { status(frame, model.status); return; }
      profile(a.actorName(), 'Bureau nominatif');
      add(frame, 'small', '', 'Masquer ne supprime aucune donnée. Les outils généraux restent hors du catalogue personnel.');
      const { allowed, order } = model.data;
      const save = next => a.saveWorkspaceLayout(next) ? render() : status(frame, 'unavailable');
      for (const [index, id] of order.entries()) {
        const [, title, picture] = moduleOf(id);
        const config = add(frame, 'div', 'q-config-row');
        row(config, title, 'Module affiché', picture);
        const actions = add(config, 'div', 'q-actions');
        const move = delta => {
          const next = order.slice();
          [next[index], next[index + delta]] = [next[index + delta], next[index]];
          save(next);
        };
        button(actions, 'Monter ' + title, () => move(-1), 'q-back', index === 0);
        button(actions, 'Descendre ' + title, () => move(1), 'q-back', index === order.length - 1);
        button(actions, 'Masquer ' + title, () => save(order.filter(item => item !== id)), 'q-back');
      }
      add(frame, 'h3', '', 'Bibliothèque de modules');
      for (const id of allowed.filter(item => !order.includes(item))) {
        const [, title, picture] = moduleOf(id);
        row(frame, 'Ajouter ' + title, '', picture, () => save([...order, id]));
      }
      button(frame, 'Restaurer les raccourcis', () => a.resetWorkspaceLayout() ? render() : status(frame, 'unavailable'), 'q-back');
    }
    function projectScopeGuide(parent) {
      const model = a.projectScopeModel?.();
      if (!model) return;
      const section = add(parent, 'details', 'q-disclosure');
      add(section, 'summary', '', 'Modèle métier du projet · ' + model.label);
      add(section, 'p', 'q-label', 'Organisation proposée : ' + model.path.join(' → '));
      add(section, 'p', 'q-label', 'Familles indicatives : ' + (model.lots.join(' · ') || 'À définir'));
      add(section, 'p', 'q-label', 'Références indicatives : ' + model.documents.join(' · '));
      status(section, 'Aide à la configuration uniquement. Les données et accès actuels ne sont pas modifiés.');
    }
    function technical() {
      if (caps.v6 && moduleReturn === 'office') {
        const host = frame;
        button(host, 'Ouvrir mon suivi technique', async () => {
          if (!await a.openOwnTechnical() && host.isConnected && live()) status(host, 'denied');
        }, 'q-back');
        return;
      }
      projectScopeGuide(frame);
      const tabs = add(frame, 'div', 'q-tabs');
      for (const [title, key, section] of [
        ['Réception ferraillage', 'ferraillage', 'reception'], ['Programme de bétonnage', 'beton', 'beton'],
        ['Suivi décoffrage', 'decoffrage', 'beton'],
      ]) {
        button(tabs, title, () => {
          if (caps.v6 && key === 'decoffrage') a.openDecoffrage();
          else open(section);
        }, 'q-back', caps.historical?.[key] !== 'available');
      }
      if (links('workspaces').includes('monespace')) row(frame, 'Tableaux personnalisés', '', 'table', () => go('tables'));
      if (caps.v6 && caps.director && links('historical').includes('reception')) {
        add(frame, 'h3', '', 'Registre des contrôles autorisés');
        administrative(true);
      }
    }
    function documents(selectOnly, compact = false) {
      if (!selectOnly && !compact) {
        if (!officeMember) { folderTree(); return; }
        link(frame, 'Ouvrir la GED du projet', 'documents', 'docq');
      }
      const host = frame, nodeId = officeMember?.id || null;
      if (selectOnly && !nodeId && a.canOpenDecompte())
        button(host, 'Ouvrir les décomptes du projet', () => a.openDecompte(), 'q-back');
      if (!nodeId) unavailableHint = 'Aucun espace personnel avec documents pour votre profil. Ouvrez « Espaces administratifs » pour consulter ceux d’un collaborateur.';
      read(host, 'readOfficeDocuments', data => {
        if (!selectOnly) {
          const tree = add(host, 'div', 'q-folder-tree'), branches = new Map();
          for (const item of data.entries) {
            let parent = tree;
            const path = [];
            for (const name of item.folders) {
              path.push(name);
              const key = JSON.stringify(path);
              if (!branches.has(key)) {
                const directory = add(parent, 'details');
                directory.open = true;
                const summary = add(directory, 'summary');
                symbol(summary, 'folder'); add(summary, 'span', '', name);
                branches.set(key, add(directory, 'div', 'q-subfolders'));
              }
              parent = branches.get(key);
            }
            row(parent, item.title, '', 'folder', async () => {
              if (!await a.openOfficeDocument(item.id, nodeId) && parent.isConnected) status(parent, 'Document indisponible ou à synchroniser.');
            });
          }
        } else {
          add(host, 'p', 'q-label', 'Composer le dossier à partir des pièces autorisées.');
          const form = add(host, 'form', 'q-form'), field = add(form, 'label', '', 'Regrouper par');
          const select = add(field, 'select');
          const groups = [['ouvrage', 'Ouvrage'], ['zone', 'Zone'], ['niveau', 'Niveau'], ['lot', 'Lot'], ['periode', 'Période'], ['nature', 'Nature de réception']];
          for (const [id, name] of groups) add(select, 'option', '', name).value = id;
          const selected = new Set();
          for (const item of data.entries) {
            const label = add(form, 'label', 'q-check'), box = add(label, 'input');
            box.type = 'checkbox'; add(label, 'span', '', item.title || 'Document');
            box.onchange = () => { if (box.checked) selected.add(item.id); else selected.delete(item.id); };
          }
          const prepare = add(form, 'button', 'q-back', 'Préparer le dossier');
          prepare.type = 'submit';
          const summary = add(host, 'div', 'q-list');
          form.onsubmit = async event => {
            event.preventDefault();
            const view = generation, group = select.value, ids = new Set(selected);
            summary.replaceChildren();
            if (!ids.size) { status(summary, 'Sélectionnez au moins une pièce.'); return; }
            const refreshSelection = async () => {
              const fresh = await a.readOfficeDocuments(nodeId);
              const entries = fresh.data?.entries.filter(item => ids.has(item.id)) || [];
              return entries.length === ids.size ? entries : null;
            };
            const valid = () => live() && view === generation;
            const entries = await refreshSelection();
            if (!valid()) return;
            if (!entries) { status(summary, 'Accès aux pièces modifié.'); return; }
            const title = groups.find(item => item[0] === group)[1];
            const grouped = new Map();
            for (const item of entries) {
              const key = item[group] || 'Non renseigné';
              if (!grouped.has(key)) grouped.set(key, []);
              grouped.get(key).push(item.title);
            }
            add(summary, 'h3', '', 'Sommaire par ' + title.toLocaleLowerCase('fr'));
            for (const [key, names] of grouped) row(summary, key, names.join(' · '), 'archive');
            if (grouped.has('Non renseigné')) status(summary, 'Certaines pièces ne renseignent pas le critère sélectionné.');
            button(summary, 'Exporter le bordereau Excel', async () => {
              try {
                const fresh = await refreshSelection();
                if (!valid()) return;
                if (!fresh) { status(summary, 'Accès aux pièces modifié.'); return; }
                const rows = [['Document', title, 'Dossier'], ...fresh.map(item =>
                  [item.title, item[group] || 'Non renseigné', item.folders.join(' / ')])];
                rows.splice(1, rows.length - 1, ...rows.slice(1).sort((a, b) => a[1].localeCompare(b[1], 'fr')));
                const blob = await xlsxBlob([{ name: 'Bordereau', rows, head: 1, widths: [45, 30, 65] }]);
                if (valid()) await shareBlob(blob, 'Bordereau_Qualite.xlsx');
              } catch { if (valid()) status(summary, 'unavailable'); }
            }, 'q-back');
            if (!nodeId) {
              const archive = button(summary, 'Exporter les pièces en ZIP', async () => {
                archive.disabled = true;
                try {
                  const blob = await a.exportOfficeRecolement([...ids], group);
                  if (!valid() || !archive.isConnected) return;
                  if (!blob) { status(summary, 'ZIP indisponible. Vérifiez les droits et synchronisez les pièces à exporter (40 Mo max.).'); return; }
                  await shareBlob(blob, 'Preparation_recolement_non_validee.zip');
                } catch { if (valid() && archive.isConnected) status(summary, 'unavailable'); }
                finally { archive.disabled = false; }
              }, 'q-back');
              status(summary, 'ZIP de préparation avec empreintes SHA-256 des pièces.');
            }
          };
        }
        if (data.hasMore) status(host, 'Liste limitée aux références affichées.');
      }, nodeId);
    }

    function zones() {
      profile(officeMember?.name || a.actorName(), 'Pôle terrain');
      add(frame, 'h3', '', 'Plans de ma zone');
      add(frame, 'p', 'q-label', 'Références aux plans communs filtrées selon les affectations.');
      const host = frame, nodeId = officeMember?.id || null;
      read(host, 'readZonePlans', data => {
        if (!data.zones.length) { status(host, 'Aucune zone autorisée.'); return; }
        const folders = add(host, 'div', 'q-folder-tree');
        for (const zone of data.zones) {
          const detail = add(folders, 'details');
          const summary = add(detail, 'summary'); symbol(summary, 'folder'); add(summary, 'span', '', zone.name);
          const list = add(detail, 'div', 'q-subfolders');
          if (!zone.plans.length) status(list, 'Aucun plan indexé pour cette zone.');
          for (const plan of zone.plans) row(list, plan.name, '', 'plans', async () => {
            if (!await a.openZonePlan(zone.name, plan.id, nodeId) && list.isConnected) status(list, 'Plan indisponible ou à synchroniser.');
          });
        }
      }, nodeId);
      if (caps.myDocuments === 'available') row(host, 'Documents à classer', '', 'folder', () => go('documents'));
    }
    function direction() {
      read(frame, 'readDirection', data => {
        for (const [title, key] of [
          ['Journées soumises', 'submittedDays'], ['Documents référencés', 'referencedDocuments'],
          ['Tâches en retard', 'overdueTasks'],
        ]) row(frame, title, data.metrics[key] ?? 'Indisponible', 'table');
        const coverage = data.coverage;
        add(frame, 'small', '', 'Périmètre par page : ' + coverage.membersPerPage + ' membres · ' +
          coverage.zonesPerMember + ' zones/membre · ' + coverage.daysPerZone + ' jours/zone · ' +
          coverage.referencesPerModule + ' références/module.');
        if (directionPage) button(frame, 'Précédent', () => { directionPage--; render(); }, 'q-back');
        if (data.hasMore) button(frame, 'Suivant', () => { directionPage++; render(); }, 'q-back');
      }, directionPage);
      team();
    }
    function administrative(includeIndividual = false) {
      const host = frame;
      read(host, 'readAdministrativeRegister', rows => {
        const toolbar = add(host, 'div', 'q-filter');
        const dimensions = [
          ['name', 'Ouvrage'], ['scope', 'Périmètre'], ['level', 'Niveau'], ['date', 'Date'],
          ['kind', 'Contrôle'], ['status', 'Statut'], ['className', 'Classe béton'],
          ['lot', 'Lot'], ['reference', 'Référence'], ['author', 'Auteur'],
          ...(includeIndividual ? [['origin', 'Source'], ['collaborator', 'Titulaire']] : []),
        ];
        const columns = dimensions.slice(0, 7).concat(dimensions.slice(7).filter(([key]) => rows.some(item => item[key])));
        const cellsOf = item => columns.map(([key]) => item[key]);
        const normalize = value => value.normalize('NFD').replace(/\p{M}/gu, '').trim().toLocaleLowerCase('fr');
        const search = add(toolbar, 'input');
        search.type = 'search';
        search.placeholder = 'Rechercher un ouvrage ou une référence';
        search.setAttribute('aria-label', 'Rechercher dans les contrôles');

        const advanced = add(toolbar, 'details');
        const filterToggle = add(advanced, 'summary', '', 'Filtres avancés');
        filterToggle.insertAdjacentHTML('afterbegin', '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16M8 3v6m8 0v6m-5 0v6"/></svg>');
        const natures = add(toolbar, 'div', 'q-nature-chips');
        const filterGrid = add(advanced, 'div', 'q-filter-grid');
        const choices = columns.filter(([key]) => !['name', 'date', 'className'].includes(key)).map(([key, label]) => {
          const field = add(filterGrid, 'label', '', label);
          const select = add(field, 'select');
          select.setAttribute('aria-label', label);
          add(select, 'option', '', 'Tous').value = '';
          for (const value of [...new Set(rows.map(item => item[key]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr')))
            add(select, 'option', '', value).value = value;
          return [key, label, select];
        });
        const dates = ['Du', 'Au'].map(label => {
          const field = add(filterGrid, 'label', '', label);
          const input = add(field, 'input');
          input.type = 'date';
          input.setAttribute('aria-label', label);
          return input;
        });
        const order = add(add(filterGrid, 'label', '', 'Ordre par date'), 'select');
        order.setAttribute('aria-label', 'Ordre par date');
        add(order, 'option', '', 'Les plus récents').value = 'desc';
        add(order, 'option', '', 'Les plus anciens').value = 'asc';
        const count = add(toolbar, 'output', 'q-filter-result');
        count.setAttribute('aria-live', 'polite');
        const chips = add(toolbar, 'div', 'q-actions');
        const pagination = add(host, 'div', 'q-actions');

        const scroll = add(host, 'div', 'q-table-wrap q-administration-table');
        scroll.tabIndex = 0;
        scroll.setAttribute('role', 'region');
        scroll.setAttribute('aria-label', includeIndividual ? 'Registre des contrôles autorisés' : 'Contrôles Terrain partagés');
        const table = add(scroll, 'table');
        const headers = add(add(table, 'thead'), 'tr');
        for (const [, title] of columns) add(headers, 'th', '', title).scope = 'col';
        const body = add(table, 'tbody');
        let pageIndex = 0, selected = rows;
        const pageSize = 40;
        const nature = choices.find(([key]) => key === 'kind')?.[2];
        const refresh = () => {
          for (const chip of natures.children) chip.setAttribute('aria-pressed', String(chip.value === nature?.value));
          const term = normalize(search.value);
          const [from, to] = dates.map(input => input.value);
          selected = rows.filter(item => choices.every(([key,, input]) => !input.value || item[key] === input.value) &&
            (!from || item.date >= from) && (!to || item.date && item.date <= to) &&
            normalize(cellsOf(item).join(' ')).includes(term));
          if (order.value === 'asc') selected.reverse();
          count.textContent = selected.length + ' / ' + rows.length + (includeIndividual ? ' contrôles autorisés' : ' contrôles partagés');
          body.replaceChildren();
          for (const item of selected.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize)) {
            const tr = add(body, 'tr');
            for (const value of cellsOf(item)) add(tr, 'td', '', value || '—');
          }
          previous.disabled = pageIndex === 0;
          next.disabled = (pageIndex + 1) * pageSize >= selected.length;
          chips.replaceChildren();
          for (const [label, input] of [...choices.map(([, label, input]) => [label, input]), ['Du', dates[0]], ['Au', dates[1]]]) {
            if (input.value) button(chips, label + ' : ' + input.value + ' ×', () => { input.value = ''; apply(); }, 'q-back');
          }
        };
        const apply = () => { pageIndex = 0; refresh(); };
        if (nature?.options.length > 1) {
          for (const option of nature.options) {
            const chip = button(natures, option.textContent, () => { nature.value = option.value; apply(); }, 'q-back');
            chip.value = option.value;
          }
        }
        const previous = button(pagination, 'Page précédente', () => { pageIndex--; refresh(); }, 'q-back');
        const next = button(pagination, 'Page suivante', () => { pageIndex++; refresh(); }, 'q-back');
        for (const input of [...choices.map(([, , input]) => input), ...dates, order]) input.onchange = apply;
        search.oninput = apply;
        button(advanced, 'Réinitialiser', () => {
          for (const input of [search, ...choices.map(([, , input]) => input), ...dates]) input.value = '';
          order.value = 'desc';
          apply();
        }, 'q-back');
        button(advanced, 'Appliquer', () => { apply(); advanced.open = false; }, 'q-back');

        for (const [label, all] of [['Exporter les résultats (Excel)', false], ['Exporter le registre (Excel)', true]]) {
          const control = button(toolbar, label, async () => {
            const chosen = all ? rows : selected;
            if (!chosen.length) { status(host, 'Aucun contrôle à exporter avec ce filtre.'); return; }
            control.disabled = true;
            try {
              const blob = await xlsxBlob([{ name: 'Contrôles du terrain', rows: [columns.map(([, title]) => title), ...chosen.map(cellsOf)], head: 1 }]);
              if (!host.isConnected || !live()) return;
              const fresh = await a.readAdministrativeRegister(includeIndividual);
              if (!host.isConnected || !live()) return;
              if (fresh.status !== 'ready' || JSON.stringify(fresh.data) !== JSON.stringify(rows)) {
                toolbar.remove(); pagination.remove(); scroll.remove();
                status(host, 'Les contrôles ou les droits ont changé. Rouvrez la page avant d’exporter.');
                return;
              }
              if (a.capabilities().status === 'ready') await shareBlob(blob, 'Suivi_administratif.xlsx');
            } catch { if (host.isConnected && live()) status(host, 'unavailable'); }
            finally { if (control.isConnected) control.disabled = false; }
          }, 'q-back');
        }
        refresh();
      }, includeIndividual);
      if (includeIndividual) return;
      const nav = add(host, 'div', 'q-list');
      if (links('documents').includes('docq')) {
        row(nav, 'Fiches de réception', '', 'folder', () => a.openDocCategory('pv'));
        if (links('services').includes('labo')) row(nav, 'PV Laboratoire', '', 'lab', () => go('laboratory'));
      }
      if (links('spatial').includes('localisation') && links('documents').includes('docq')) {
        row(nav, 'Matrice des pièces par ouvrage', 'Choisir un périmètre, puis Affectation et ouvrages', 'table', () => {
          structureAxis = 'location'; structurePath = []; structurePages = [null];
          workPages = [null]; evidenceSelection = null;
          go('spatial');
        });
      }
      if (links('services').includes('calc')) link(nav, 'Calculs et contrôles topographiques', 'services', 'calc');
      if (links('historical').includes('beton')) link(nav, 'Programme de bétonnage', 'historical', 'beton');
    }
    function projectStructure() {
      const host = frame;
      const tabs = add(host, 'div', 'q-tabs');
      for (const [axis, name] of [['location', 'Organisation spatiale'], ['technical', 'Organisation technique']]) {
        const control = button(tabs, name, () => {
          structureAxis = axis;
          structurePath = [];
          structurePages = [null];
          render();
        }, 'q-back');
        control.setAttribute('aria-pressed', String(axis === structureAxis));
        if (axis === structureAxis) control.classList.add('is-selected');
      }
      const list = add(host, 'div', 'q-list');
      const current = structurePath.at(-1);
      if (current) {
        status(list, structurePath.map(node => node.name).join(' › '));
        button(list, 'Niveau parent', () => { structurePath.pop(); structurePages = [null]; render(); }, 'q-back');
        if (structureAxis === 'location') {
          row(list, 'Affectation et ouvrages', current.name, 'case', () => {
            workPages = [null];
            evidenceSelection = null;
            go('mandate');
          });
        }
      }
      const edit = async node => {
        const answer = await formSheet(node ? 'Modifier le classement' : 'Ajouter un niveau de structure', [
          { name: 'kind', label: 'Type (ex. PK, plot, lot)', value: node?.kind || '' },
          { name: 'name', label: 'Nom', value: node?.name || '' },
        ], { quality: true });
        if (!answer || !list.isConnected || !live()) return;
        const ok = await a.saveStructure({
          axis: structureAxis, parent: current?.id || '', id: node?.id, revision: node?.revision,
          name: answer.name, kind: answer.kind,
        });
        if (!list.isConnected || !live()) return;
        if (ok) render();
        else status(list, 'Modification refusée ou fiche déjà modifiée. Actualisez et réessayez.');
      };
      read(list, 'readStructure', ({ nodes, next }) => {
        if (!nodes.length) status(list, 'Aucun élément configuré à ce niveau.');
        for (const node of nodes) {
          const entry = add(list, 'div', 'q-list');
          row(entry, node.name, node.kind, 'folder', () => {
            structurePath.push(node);
            structurePages = [null];
            render();
          });
          if (caps.editStructure) button(entry, 'Modifier ' + node.name, () => edit(node), 'q-back');
        }
        if (caps.editStructure) button(list, 'Ajouter un niveau', () => edit(null), 'q-back');
        if (structurePages.length > 1) button(list, 'Page précédente', () => { structurePages.pop(); render(); }, 'q-back');
        if (next) button(list, 'Page suivante', () => { structurePages.push(next); render(); }, 'q-back');
      }, structureAxis, current?.id || '', structurePages.at(-1));
    }
    function mandateDetails() {
      const host = frame, scope = structurePath.at(-1);
      if (!scope) { status(host, 'unavailable'); return; }
      profile(scope.name, scope.kind);
      const show = (text, action) => button(host, text, action, 'q-back');
      const save = async (operation, ...args) => {
        if (!host.isConnected || !live()) return false;
        try {
          const saved = await a[operation](...args);
          if (!host.isConnected || !live()) return false;
          if (saved) { render(); return true; }
          status(host, 'Modification refusée ou version modifiée entre-temps.');
        } catch {
          if (host.isConnected && live()) status(host, 'unavailable');
        }
        return false;
      };
      const fields = work => [
        { name: 'ref', label: 'Référence', value: work?.ref || '' },
        { name: 'name', label: 'Nom de l’ouvrage', value: work?.name || '' },
        { name: 'type', label: 'Type', value: work?.type || '' },
        { name: 'note', label: 'Observations', type: 'textarea', value: work?.note || '' },
      ];
      const editWork = async work => {
        const data = await formSheet(work ? 'Modifier l’ouvrage' : 'Créer une fiche ouvrage', fields(work), { quality: true });
        if (data) await save('saveWork', scope.id, { ...data, id: work?.id, revision: work?.revision });
      };
      if (evidenceSelection) {
        const { work, kind, mayAttach, mayReview } = evidenceSelection;
        add(host, 'h3', '', work.ref + ' · ' + evidenceLabels[kind]);
        show('Retour à la fiche ouvrage', () => { evidenceSelection = null; render(); });
        if (mayAttach) show('Associer une pièce du projet', () => save('attachEvidence', scope.id, work.id, kind));
        read(host, 'readEvidence', data => {
          for (const item of data.entries) {
            const folder = add(host, 'details', 'q-disclosure');
            add(folder, 'summary', '', item.title + ' · ' + evidenceStatuses[item.state]);
            if (item.available) button(folder, 'Ouvrir la pièce', async () => {
              if (!await a.openEvidence(scope.id, work.id, kind, item.file) && folder.isConnected && live())
                status(folder, 'Synchronisez la dernière version de la pièce, puis réessayez.');
            }, 'q-back');
            for (const entry of item.events) row(folder, evidenceStatuses[entry.state],
              [entry.by, entry.date ? new Date(entry.date).toLocaleString('fr') : '', entry.reason].filter(Boolean).join(' · '), 'tasks');
            if (item.available && mayReview && !item.own) button(folder, 'Donner un visa', async () => {
              const options = Object.entries(evidenceStatuses).filter(([state]) => state !== 'recu' && state !== item.state)
                .map(([value,label]) => ({ value, label }));
              const answer = await formSheet('Visa de la pièce', [
                { name: 'state', label: 'Décision', type: 'select', options },
                { name: 'reason', label: 'Motif (requis pour un rejet)', type: 'textarea' },
              ], { quality: true });
              if (answer) await save('reviewEvidence', scope.id, work.id, kind, item, answer.state, answer.reason);
            }, 'q-back');
          }
          if (data.hasMore) status(host, 'Seules les 30 premières pièces sont affichées.');
        }, scope.id, work.id, kind);
        return;
      }
      read(host, 'readMandate', data => {
        row(host, 'Titulaire', data.holder, 'user');
        if (data.transfer && (data.members.length || data.occupied)) {
          show(data.occupied ? 'Transférer ou laisser vacant' : 'Affecter un titulaire', async () => {
            const options = [...data.members, ...(data.occupied ? [{ value: '', label: 'Poste vacant' }] : [])];
            const answer = await formSheet('Passation du périmètre', [
              { name: 'holder', label: 'Nouveau titulaire', type: 'select', value: options[0].value, options },
              { name: 'reason', label: 'Motif', type: 'textarea' },
            ], { quality: true, okLabel: 'Appliquer' });
            if (answer) await save('transferMandate', scope.id, { ...answer, revision: data.revision });
          });
        }
        if (data.history.length) {
          const history = add(host, 'details', 'q-disclosure');
          add(history, 'summary', '', 'Historique des passations');
          for (const event of data.history.slice().reverse()) {
            row(history, event.from + ' → ' + event.to, [
              event.by, event.date ? new Date(event.date).toLocaleString('fr') : '', event.reason,
            ].filter(Boolean).join(' · '), 'tasks');
          }
        }
        if (!data.revision) return;
        if (caps.editStructure) {
          const grants = add(host, 'div', 'q-list');
          add(grants, 'h3', '', 'Administration déléguée');
          const editGrant = async grant => {
            const answer = await formSheet(grant ? 'Modifier les droits' : 'Déléguer sur ce périmètre', [
              ...(!grant ? [{ name: 'uid', label: 'Collaborateur', type: 'select', options: data.members }] : []),
              { name: 'edit', label: 'Modifier les ouvrages', type: 'select', value: grant?.edit ? 'oui' : 'non', options: ['non', 'oui'] },
              { name: 'transfer', label: 'Transférer le périmètre', type: 'select', value: grant?.transfer ? 'oui' : 'non', options: ['non', 'oui'] },
              { name: 'review', label: 'Donner un visa aux pièces', type: 'select', value: grant?.review ? 'oui' : 'non', options: ['non', 'oui'] },
            ], { quality: true, danger: grant ? 'Révoquer cette délégation' : null });
            if (answer) await save('saveDelegate', scope.id, {
              uid: grant?.uid || answer.uid, epoch: data.revision, revoke: answer.__danger === true,
              edit: answer.edit === 'oui', transfer: answer.transfer === 'oui', review: answer.review === 'oui',
            });
          };
          if (data.members.length) button(grants, 'Ajouter une délégation', () => editGrant(null), 'q-back');
          read(grants, 'readDelegates', items => {
            for (const item of items) row(grants, item.name,
              ['Lecture', item.edit ? 'Écriture' : '', item.transfer ? 'Passation' : '', item.review ? 'Visa' : ''].filter(Boolean).join(' · '),
              'shield', () => editGrant(item));
          }, scope.id, data.revision);
        }
        add(host, 'h3', '', 'Fiches ouvrages');
        if (data.edit) show('Créer une fiche ouvrage', () => editWork(null));
        read(host, 'readWorks', ({ works, next }) => {
          if (!works.length) status(host, 'Aucun ouvrage enregistré.');
          const openEvidence = (work, kind) => {
            evidenceSelection = { work, kind, mayAttach: data.edit, mayReview: data.review };
            render();
          };
          if (works.length >= 2 && data.edit && links('documents').includes('docq')) {
            show('Associer un PV à plusieurs ouvrages', async () => {
              const options = works.map(work => ({ value: work.id, label: work.ref + ' · ' + work.name }));
              const answer = await formSheet('PV commun · deux ouvrages du périmètre', [
                { name: 'first', label: 'Premier ouvrage', type: 'select', options, value: options[0].value },
                { name: 'second', label: 'Deuxième ouvrage', type: 'select', options, value: options[1].value },
                { name: 'kind', label: 'Type de rapport', type: 'select', value: 'lab-28',
                  options: Object.entries(evidenceLabels).map(([value, label]) => ({ value, label })) },
              ], { quality: true });
              if (!answer || !host.isConnected || !live()) return;
              if (answer.first === answer.second) { status(host, 'Choisissez deux ouvrages distincts.'); return; }
              if (await save('attachEvidenceMany', scope.id, [answer.first, answer.second], answer.kind))
                status(frame, 'PV associé aux deux ouvrages.');
            });
            status(host, 'Un seul PDF source ; deux liens par opération, visas indépendants.');
          }
          if (works.length && links('documents').includes('docq')) {
            const matrix = add(host, 'details', 'q-disclosure');
            add(matrix, 'summary', '', 'Matrice des pièces et des visas');
            const output = add(matrix, 'div', 'q-list'), size = 12;
            let offset = 0;
            const loadMatrix = () => {
              const visible = works.slice(offset, offset + size);
              output.replaceChildren();
              const table = add(add(output, 'div', 'q-table-wrap q-administration-table'), 'table');
              const headings = add(add(table, 'thead'), 'tr');
              add(headings, 'th', '', 'Ouvrage').scope = 'col';
              for (const title of Object.values(evidenceLabels)) add(headings, 'th', '', title).scope = 'col';
              const rows = add(table, 'tbody');
              read(output, 'readEvidenceMatrix', model => {
                for (const entry of model) {
                  const work = visible.find(item => item.id === entry.id);
                  if (!work) continue;
                  const tr = add(rows, 'tr');
                  add(tr, 'th', '', work.ref + ' · ' + work.name + (entry.limited ? ' (liste partielle)' : '')).scope = 'row';
                  for (const [kind, cell] of Object.entries(entry.cells)) {
                    const caption = [
                      cell.received ? cell.received + ' reçu(s)' : 'Aucune pièce',
                      cell.accepted ? cell.accepted + ' acceptée(s)' : '',
                      cell.rejected ? cell.rejected + ' rejetée(s)' : '',
                      cell.outdated ? cell.outdated + ' révision(s) indisponible(s)' : '',
                    ].filter(Boolean).join(' · ');
                    button(add(tr, 'td'), caption, () => openEvidence(work, kind), 'q-back');
                  }
                }
                // Exporter uniquement la tranche relue sur le serveur ; aucun état de visa issu du DOM.
                const exportMatrix = button(output, 'Exporter la matrice (Excel)', async () => {
                  exportMatrix.disabled = true;
                  const view = generation, stillCurrent = () => view === generation && output.isConnected && live();
                  try {
                    const fresh = await a.readEvidenceMatrix(scope.id, visible.map(work => work.id));
                    if (!stillCurrent()) return;
                    if (fresh.status !== 'ready' || JSON.stringify(fresh.data) !== JSON.stringify(model)) {
                      status(output, 'Les pièces ou les droits ont changé. Rouvrez la matrice avant d’exporter.');
                      return;
                    }
                    const headings = ['Identifiant ouvrage', 'Référence', 'Ouvrage', 'Périmètre', 'Justificatif',
                      'Reçus', 'Acceptés', 'Rejetés', 'Révisions indisponibles', 'Couverture'];
                    const lines = fresh.data.flatMap(entry => {
                      const work = visible.find(item => item.id === entry.id);
                      if (!work) return [];
                      return Object.entries(entry.cells).map(([kind, cell]) => [
                        work.id, work.ref, work.name, scope.name, evidenceLabels[kind] || kind, cell.received,
                        cell.accepted, cell.rejected, cell.outdated, entry.limited ? 'Partielle (30 pièces maximum)' : 'Page lue',
                      ]);
                    });
                    const blob = await xlsxBlob([{ name: 'Matrice des justificatifs', rows: [headings, ...lines], head: 1 }]);
                    if (stillCurrent()) {
                      const verified = await a.readEvidenceMatrix(scope.id, visible.map(work => work.id));
                      if (!stillCurrent()) return;
                      if (verified.status !== 'ready' || JSON.stringify(verified.data) !== JSON.stringify(fresh.data)) {
                        status(output, 'Les pièces ou les droits ont changé avant l’export.');
                        return;
                      }
                      await shareBlob(blob, 'Matrice_justificatifs_Qualite.xlsx');
                    }
                  } catch { if (stillCurrent()) status(output, 'unavailable'); }
                  finally { if (exportMatrix.isConnected) exportMatrix.disabled = false; }
                }, 'q-back');
              }, scope.id, visible.map(work => work.id));
              if (offset > 0) button(output, 'Précédents dans cette page', () => { offset -= size; loadMatrix(); }, 'q-back');
              if (offset + size < works.length) button(output, 'Suivants dans cette page', () => { offset += size; loadMatrix(); }, 'q-back');
            };
            matrix.ontoggle = () => { if (matrix.open && !output.hasChildNodes()) loadMatrix(); };
          }
          for (const work of works) {
            const record = add(host, 'details', 'q-disclosure');
            const heading = add(record, 'summary');
            symbol(heading, 'folder');
            add(heading, 'span', '', work.ref + ' · ' + work.name);
            status(record, 'Identifiant : ' + work.id);
            if (work.type) status(record, work.type);
            if (work.note) status(record, work.note);
            status(record, 'Créé par ' + work.author + ' · Révision ' + work.revision + ' par ' + work.by);
            if (data.edit) button(record, 'Modifier la fiche', () => editWork(work), 'q-back');
            if (links('documents').includes('docq')) {
              const preparation = add(record, 'details', 'q-disclosure');
              add(preparation, 'summary', '', 'Préparer le récolement de cet ouvrage');
              const panel = add(preparation, 'div', 'q-list');
              const load = () => {
                panel.replaceChildren();
                read(panel, 'readEvidenceMatrix', model => {
                  const entry = model.find(item => item.id === work.id);
                  if (!entry) { status(panel, 'unavailable'); return; }
                  status(panel, 'Sélectionnez les justificatifs applicables selon le marché.');
                  const draftPanel = add(panel, 'div', 'q-list');
                  const states = { brouillon: 'Brouillon', 'a-revoir': 'Demande de revue', 'a-corriger': 'À corriger',
                    'atteste-documentaire': 'Pièces contrôlées par le serveur' };
                  const form = add(panel, 'div', 'q-form'), selected = new Set();
                  const output = add(panel, 'div', 'q-list');
                  const check = () => {
                    output.replaceChildren();
                    if (!selected.size) { status(output, 'Sélectionnez les exigences du dossier.'); return; }
                    const counts = [...selected].map(kind => {
                      const cell = entry.cells[kind];
                      const ok = !entry.limited && cell.received > 0 && cell.received === cell.accepted && !cell.rejected && !cell.outdated;
                      return { kind, cell, ok };
                    });
                    const passed = counts.filter(item => item.ok).length;
                    status(output, passed + '/' + counts.length + ' rubriques documentaires satisfaites sur cette lecture.');
                    if (entry.limited) status(output, 'Lecture partielle : impossible de conclure à la complétude.');
                    for (const {kind, cell, ok} of counts) row(output, evidenceLabels[kind],
                      ok ? 'Pièces acceptées' : [cell.received ? cell.received + ' reçue(s)' : 'Pièce manquante',
                        cell.accepted + ' acceptée(s)', cell.rejected ? cell.rejected + ' rejetée(s)' : '',
                        cell.outdated ? cell.outdated + ' révision(s) indisponible(s)' : ''].filter(Boolean).join(' · '),
                      'file', () => openEvidence(work, kind));
                    status(output, 'Le contrôle Terrain, les réserves et les exigences contractuelles restent à vérifier avant soumission.');
                    if (passed === counts.length && !entry.limited) {
                      const view = generation, kinds = [...selected];
                      for (const [format, label] of [['zip', 'ZIP des pièces acceptées'], ['pdf', 'PDF assemblé (pièces PDF uniquement)']]) {
                        const control = button(output, label, async () => {
                          control.disabled = true;
                          const alive = () => view === generation && output.isConnected && control.isConnected && live();
                          try {
                            const blob = await a.exportRecolementPieces(scope.id, work.id, kinds, format);
                            if (!alive()) return;
                            if (!blob) { status(output, 'Export refusé : pièce, révision, droit, format ou taille à vérifier. Synchronisez les pièces originales.'); return; }
                            await shareBlob(blob, 'Preparation_recolement_non_validee.' + format);
                          } catch { if (alive()) status(output, 'unavailable'); }
                          finally { if (control.isConnected) control.disabled = false; }
                        }, 'q-back');
                      }
                      status(output, 'Exports préparatoires uniquement : 40 Mo de fichiers originaux au maximum ; PDF assemblé limité à 250 pages.');
                    }
                    button(output, 'Exporter le pré-contrôle (Excel)', async () => {
                      const view = generation, kinds = [...selected];
                      const fresh = await a.readEvidenceMatrix(scope.id, [work.id]);
                      if (view !== generation || !output.isConnected || !live()) return;
                      if (fresh.status !== 'ready' || JSON.stringify(fresh.data) !== JSON.stringify(model)) {
                        status(output, 'Les pièces ou les droits ont changé. Actualisez la lecture.'); return;
                      }
                      try {
                        const columns = ['Ouvrage ID', 'Référence', 'Périmètre', 'Justificatif', 'Reçus', 'Acceptés', 'Rejetés', 'Révisions indisponibles', 'Lecture'];
                        const rows = kinds.map(kind => { const cell = entry.cells[kind]; return [
                          work.id, work.ref, scope.name, evidenceLabels[kind], cell.received, cell.accepted, cell.rejected, cell.outdated,
                          entry.limited ? 'Partielle' : 'Pré-contrôle non validé',
                        ]; });
                        const blob = await xlsxBlob([{ name: 'Pré-contrôle documentaire', rows: [columns, ...rows], head: 1 }]);
                        const verified = await a.readEvidenceMatrix(scope.id, [work.id]);
                        if (view !== generation || !output.isConnected || !live()) return;
                        if (verified.status !== 'ready' || JSON.stringify(verified.data) !== JSON.stringify(model)) {
                          status(output, 'Les pièces ou les droits ont changé avant l’export.'); return;
                        }
                        await shareBlob(blob, 'Precontrole_recolement.xlsx');
                      } catch { if (view === generation && live() && output.isConnected) status(output, 'unavailable'); }
                    }, 'q-back');
                  };
                  for (const [kind, label] of Object.entries(evidenceLabels)) {
                    const line = add(form, 'label', 'q-check'), input = add(line, 'input');
                    input.type = 'checkbox'; input.disabled = true;
                    add(line, 'span', '', label);
                    input.onchange = () => { if (input.checked) selected.add(kind); else selected.delete(kind); check(); };
                  }
                  read(draftPanel, 'readRecolementDraft', draft => {
                    const title = draft.revision ? states[draft.state] + ' · Révision ' + draft.revision : 'Aucun brouillon enregistré';
                    add(draftPanel, 'h4', '', title);
                    for (const input of form.querySelectorAll('input[type=checkbox]')) {
                      const label = input.parentNode.textContent;
                      const kind = Object.keys(evidenceLabels).find(key => evidenceLabels[key] === label);
                      input.checked = draft.requirements.includes(kind);
                      if (input.checked) selected.add(kind);
                      input.disabled = !data.edit || !['brouillon', 'a-corriger'].includes(draft.state);
                    }
                    check();
                    const change = async (state, label) => {
                      const requirements = state === 'brouillon' ? [...selected] : draft.requirements;
                      if (!requirements.length) { status(draftPanel, 'Sélectionnez les exigences à enregistrer.'); return; }
                      const answer = await formSheet(label, [{ name: 'reason', label: 'Motif obligatoire', type: 'textarea' }], { quality: true });
                      if (!answer || !draftPanel.isConnected || !live()) return;
                      const ok = await a.saveRecolementDraft(scope.id, work.id, { revision: draft.revision, requirements, state, reason: answer.reason });
                      if (!draftPanel.isConnected || !live()) return;
                      if (!ok) { status(draftPanel, 'Action refusée : droits, révision ou pièces à vérifier.'); return; }
                      load();
                    };
                    if (data.edit && ['brouillon', 'a-corriger'].includes(draft.state))
                      button(draftPanel, 'Enregistrer les exigences', () => change('brouillon', 'Enregistrer le brouillon'), 'q-back');
                    if (data.edit && draft.revision && draft.state === 'brouillon')
                      button(draftPanel, 'Demander une revue documentaire', () => {
                        if (selected.size !== draft.requirements.length || draft.requirements.some(kind => !selected.has(kind))) {
                          status(draftPanel, 'Enregistrez d’abord la sélection modifiée.'); return;
                        }
                        change('a-revoir', 'Demander une revue (pas de validation finale)');
                      }, 'q-back');
                    if (data.review && draft.state === 'a-revoir' && !draft.lastBySelf)
                      button(draftPanel, 'Retourner pour correction', () => change('a-corriger', 'Motif du retour pour correction'), 'q-back');
                    if (data.review && draft.state === 'a-revoir' && !draft.lastBySelf && !draft.authorIsSelf) {
                      if (a.reviewServiceAvailable()) {
                        const action = button(draftPanel, 'Attester les pièces sur le serveur', async () => {
                          if (!await confirmBox('Attester les pièces et les visas du dossier ?', 'Attester') ||
                              !draftPanel.isConnected || !live()) return;
                          action.disabled = true;
                          const ok = await a.attestRecolementDraft(scope.id, work.id, draft.revision);
                          if (!draftPanel.isConnected || !live()) return;
                          if (ok) load();
                          else { action.disabled = false; status(draftPanel, 'Attestation refusée. Actualisez puis vérifiez les droits, les visas et les révisions des pièces.'); }
                        }, 'q-back');
                      } else status(draftPanel, 'Service d’attestation documentaire indisponible dans ce profil.');
                    }
                    if (draft.state === 'atteste-documentaire') {
                      status(draftPanel, 'Contrôles Terrain, réserves, décompte et archivage restent à traiter.');
                      if (draft.attestation) {
                        const receipt = add(draftPanel, 'details', 'q-disclosure');
                        add(receipt, 'summary', '', 'Révisions attestées');
                        const { by, at, categories } = draft.attestation;
                        status(receipt, [by, at && new Date(at).toLocaleString('fr')].filter(Boolean).join(' · '));
                        for (const { kind, revisions } of categories) row(receipt, evidenceLabels[kind],
                          revisions.length + ' pièce(s) · Révisions GED : ' + revisions.join(' · '), 'file');
                      } else status(draftPanel, 'Manifeste de l’attestation indisponible.');
                    }
                    if (draft.events.length) {
                      const history = add(draftPanel, 'details', 'q-disclosure');
                      add(history, 'summary', '', 'Historique du dossier de préparation');
                      for (const event of draft.events.slice().reverse()) row(history, states[event.state],
                        [event.reason, event.by, event.at ? new Date(event.at).toLocaleString('fr') : '',
                          event.requirements.map(kind => evidenceLabels[kind]).join(' · ')].filter(Boolean).join(' · '), 'archive');
                    }
                  }, scope.id, work.id);
                  check();
                }, scope.id, [work.id]);
              };
              preparation.ontoggle = () => { if (preparation.open && !panel.hasChildNodes()) load(); };
            }
            if (links('documents').includes('docq')) button(record, 'Pièces et visas', async () => {
              const kind = await menu('Type de justificatif', Object.entries(evidenceLabels).map(([value, label]) =>
                ({ value, label, icon: 'file' })), { quality: true });
              if (!kind || !host.isConnected || !live()) return;
              openEvidence(work, kind);
            }, 'q-back');
          }
          if (workPages.length > 1) show('Page précédente', () => { workPages.pop(); render(); });
          if (next) show('Page suivante', () => { workPages.push(next); render(); });
        }, scope.id, workPages.at(-1));
      }, scope.id);
    }
    function commonLibrary() {
      const host = frame, parent = libraryPath.at(-1) || '';
      const normalized = value => value.normalize('NFD').replace(/\p{M}/gu, '').replace(/[’']/g, ' ').toLocaleLowerCase('fr');
      const subjects = [
        { title: 'Cahiers du marché', aliases: ['CPS et CCTP'], folders: ['CPS', 'CPC', 'CCTP', 'GRH', 'CCAP', 'RC', 'BPU et DQE'] },
        { title: 'Matériaux et agréments', aliases: ['Dossiers d’agrément', 'Agrément des matériaux'], folders: [
          'Béton et mortiers', 'Ciments et liants', 'Armatures et aciers', 'Granulats et sables', 'Adjuvants',
          'Remblais et terrassements', 'Étanchéité', 'Préfabrication', 'Réseaux et équipements', 'Autres matériaux',
        ] },
      ];
      const subjectFor = name => subjects.find(subject => [subject.title, ...subject.aliases].some(label => normalized(label) === normalized(name)));
      const save = async (operation, ...args) => {
        try {
          const ok = await a[operation](...args);
          if (!host.isConnected || !live()) return;
          if (ok) render();
          else status(host, 'Action refusée, accès ou révision à actualiser.');
        } catch { if (host.isConnected && live()) status(host, 'unavailable'); }
      };
      function showFolders(container, folders, path) {
        const sorted = [...folders].sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true }));
        for (const folder of sorted) {
          if (path.includes(folder.id)) continue;
          const nextPath = [...path, folder.id];
          const branch = add(container, 'div', 'q-library-branch');
          const strip = add(branch, 'div', 'q-library-strip');
          const nested = add(branch, 'div', 'q-library-nested');
          nested.hidden = true;
          const toggle = button(strip, null, () => {
            const opening = nested.hidden;
            nested.hidden = !opening;
            toggle.setAttribute('aria-expanded', String(opening));
            toggle.setAttribute('aria-label', (opening ? 'Replier ' : 'Déplier ') + folder.name);
            nested.replaceChildren();
            if (!opening) return;
            const content = add(nested, 'div', 'q-list');
            read(content, 'readLibrary', preview => {
              if (!content.isConnected) return;
              showFolders(content, preview.children, nextPath);
              if (!preview.children.length) status(content, 'Aucun sous-dossier.');
              if (preview.limited) status(content, 'Aperçu limité aux 50 premiers sous-dossiers.');
            }, folder.id, { foldersOnly: true });
          }, 'q-library-toggle');
          toggle.setAttribute('aria-expanded', 'false');
          toggle.setAttribute('aria-label', 'Déplier ' + folder.name);
          toggle.innerHTML = icon('chevdown');
          row(strip, folder.name, 'Dossier partagé', 'folder', () => {
            libraryPath = nextPath; render();
          });
        }
      }
      read(host, 'readLibrary', data => {
        const canExport = data.folder && !data.limited && data.documents.some(doc => !doc.archived);
        const actions = data.manage || canExport ? add(host, 'div', 'q-library-actions') : null;
        if (actions) {
          actions.setAttribute('role', 'group');
          actions.setAttribute('aria-label', 'Actions de la bibliothèque');
        }
        const command = (name, label, pictogram, action) => {
          const control = button(actions, null, action, 'q-library-command');
          control.setAttribute('aria-label', name);
          control.innerHTML = icon(pictogram, 'aria-hidden="true"');
          add(control, 'span', '', label);
        };
        add(host, 'h3', '', data.folder?.name || 'Racine partagée');
        if (data.folder) {
          status(host, 'Révision du dossier : ' + data.folder.revision + ' · ' + data.folder.by);
          button(host, 'Dossier parent', () => {
            libraryPath.pop();
            if ((libraryPath.at(-1) || '') !== data.folder.parent) libraryPath = data.folder.parent ? [data.folder.parent] : [];
            render();
          }, 'q-back');
          if (data.folder.moves.length) {
            const log = add(host, 'details', 'q-disclosure');
            add(log, 'summary', '', 'Historique des déplacements du dossier');
            for (const event of [...data.folder.moves].reverse()) row(log,
              event.toRoot ? 'Déplacé vers la racine' : event.fromRoot ? 'Déplacé depuis la racine' : 'Dossier déplacé',
              [event.by, event.at ? new Date(event.at).toLocaleString('fr') : ''].filter(Boolean).join(' · '), 'folder');
          }
        }
        const filter = add(host, 'input');
        filter.type = 'search';
        filter.placeholder = 'Rechercher dans ce dossier';
        filter.setAttribute('aria-label', filter.placeholder);
        const results = add(host, 'div', 'q-list');
        const view = add(host, 'div', 'q-view');
        view.setAttribute('role', 'group'); view.setAttribute('aria-label', 'Affichage de la bibliothèque');
        let mode = 'list'; try { mode = localStorage.getItem('q360.libView') === 'grid' ? 'grid' : 'list'; } catch { /* préférence facultative */ }
        const setMode = next => {
          mode = next; results.classList.toggle('q-grid', mode === 'grid');
          for (const control of view.children) control.setAttribute('aria-pressed', String(control.dataset.mode === mode));
          try { localStorage.setItem('q360.libView', mode); } catch { /* préférence facultative */ }
        };
        for (const [key, label] of [['list', 'Vue liste'], ['grid', 'Vue grille']]) {
          const control = button(view, null, () => setMode(key), 'q-view-b');
          control.dataset.mode = key; control.setAttribute('aria-label', label); symbol(control, key);
        }
        filter.after(view);
        setMode(mode);
        const showDocs = (container, docs) => {
          for (const doc of docs) {
            const item = add(container, 'div', 'q-list');
            const subtitle = 'Révision ' + doc.revision + ' · ' + (doc.archived ? 'Lien archivé' :
              doc.available ? 'Disponible après synchronisation' : 'Révision indisponible');
            if (doc.archived) row(item, doc.title, subtitle, 'archive');
            else row(item, doc.title, subtitle, 'book', async () => {
              if (!await a.openLibraryDocument(parent, doc.id) && host.isConnected && live())
                status(host, 'La révision originale est indisponible ou l’accès a changé.');
            });
            if (doc.events.length) {
              const history = add(item, 'details', 'q-disclosure');
              add(history, 'summary', '', 'Historique du classement');
              for (const event of doc.events.slice().reverse()) row(history,
                event.previousFileRevision + ' → ' + event.fileRevision,
                [event.archived ? 'Archivé' : event.previousArchived ? 'Restauré' : 'Révisé',
                  event.reason, event.by, event.at ? new Date(event.at).toLocaleString('fr') : ''].filter(Boolean).join(' · '), 'archive');
            }
            if (data.archiveAvailable) {
              const revisions = new Set([doc.revision, ...doc.events.map(event => event.previousFileRevision)]);
              for (const revision of revisions) button(item, 'Télécharger l’archive ' + revision, async () => {
                try {
                  if (!await a.downloadLibraryRevision(parent, doc, revision) && host.isConnected && live())
                    status(item, 'Archive indisponible.');
                } catch {
                  if (host.isConnected && live()) status(item, 'Archive indisponible ou accès révoqué.');
                }
              }, 'q-back');
              if (data.manage && doc.available && !doc.archived) button(item, 'Préserver cette révision', async () => {
                try {
                  const saved = await a.preserveLibraryRevision(parent, doc);
                  if (host.isConnected && live()) status(item, saved ? 'Révision préservée.' : 'Archivage indisponible.');
                } catch {
                  if (host.isConnected && live()) status(item, 'Archivage indisponible pour cette pièce.');
                }
              }, 'q-back');
            }
            if (!data.manage) continue;
            const change = async (action, title) => {
              const answer = await formSheet(title, [{ name: 'reason', label: 'Motif obligatoire', type: 'textarea' }], { quality: true });
              if (answer && host.isConnected && live()) await save('changeLibraryLink', parent, doc, action, answer.reason);
            };
            button(item, doc.archived ? 'Restaurer le lien' : 'Mettre le lien à la corbeille',
              () => change(doc.archived ? 'restore' : 'archive', doc.archived ? 'Restaurer le classement' : 'Archiver le classement (fichier conservé)'), 'q-back');
            if (!doc.archived && doc.available) {
              button(item, 'Copier le lien GED', () => save('refileLibraryDocument', parent, doc, false), 'q-back');
              button(item, 'Déplacer le lien GED', () => save('refileLibraryDocument', parent, doc, true), 'q-back');
            }
            if (!doc.archived && doc.currentRevision && doc.currentRevision !== doc.revision)
              button(item, 'Adopter la nouvelle révision GED', () => change('revision',
                'Remplacer la référence ' + doc.revision + ' par ' + doc.currentRevision), 'q-back');
          }
        };
        const updateResults = () => {
          const query = normalized(filter.value.trim());
          const children = data.children.filter(child => normalized(child.name).includes(query));
          const documents = data.documents.filter(doc => normalized(doc.title).includes(query));
          results.replaceChildren();
          showFolders(results, children, libraryPath);
          showDocs(results, documents.filter(doc => !doc.archived));
          const archived = documents.filter(doc => doc.archived);
          if (archived.length) {
            const trash = add(results, 'details', 'q-disclosure');
            add(trash, 'summary', '', 'Corbeille des liens (' + archived.length + ')');
            showDocs(trash, archived);
          }
          if (!children.length && !documents.length)
            status(results, query ? 'Aucun résultat dans les éléments affichés.' : 'Ce dossier est vide.');
        };
        filter.oninput = updateResults;
        updateResults();
        if (data.limited) status(host, 'Vue limitée aux 50 premiers dossiers et 50 premières pièces.');
        if (canExport) {
          command('Exporter le bordereau du dossier (Excel)', 'Excel', 'sheet', async () => {
            try {
              const fresh = await a.readLibrary(parent);
              if (!host.isConnected || !live()) return;
              if (fresh.status !== 'ready' || fresh.data.limited) { status(host, 'unavailable'); return; }
              const rows = fresh.data.documents.filter(doc => !doc.archived).map(doc => [doc.title, doc.revision, doc.by]);
              const blob = await xlsxBlob([{ name: 'Bordereau GED', head: 1, rows: [['Document', 'Révision GED', 'Classé par'], ...rows] }]);
              if (host.isConnected && live() && a.capabilities().status === 'ready') await shareBlob(blob, 'Bordereau_GED.xlsx');
            } catch { if (host.isConnected && live()) status(host, 'unavailable'); }
          });
        }
        if (!data.manage) return;
        const edit = async (folder, suggestion = '') => {
          const answer = await formSheet(folder ? 'Renommer le dossier partagé' : 'Nouveau dossier partagé',
            [{ name: 'name', label: 'Nom du dossier', value: folder?.name || suggestion }], { quality: true });
          if (answer && host.isConnected && live()) await save('saveLibraryFolder', {
            id: folder?.id, parent, name: answer.name, revision: folder?.revision || 0,
          });
        };
        command('Créer un dossier partagé', 'Nouveau dossier', 'plus', () => edit(null));
        if (!data.limited) {
          const subject = data.folder && subjectFor(data.folder.name);
          const saved = new Set(data.children.map(folder => normalized(folder.name)));
          const suggestions = parent ? (subject?.folders || []).filter(name => !saved.has(normalized(name))) :
            subjects.filter(item => !data.children.some(folder => subjectFor(folder.name) === item)).map(item => item.title);
          if (suggestions.length) {
            const section = add(host, 'details', 'q-disclosure q-library-suggestions');
            add(section, 'summary', '', 'Dossiers à créer');
            for (const name of suggestions) row(section, name, 'Créer ce dossier', 'folder', () => edit(null, name));
          }
        }
        if (!parent && !data.limited) command('Créer une catégorie documentaire', 'Catégories', 'layers', async () => {
          const categories = [
            'Marchés et contrats', 'CPS et CCTP', 'Normes', 'Études et notes de calcul', 'Plans',
            'Maquettes BIM et IFC', 'PAQ et procédures', 'Matériaux et agréments', 'Réceptions et contrôles',
            'Laboratoire', 'Topographie', 'PV et comptes rendus', 'Non-conformités et réserves',
            'Planning et avancement', 'Métrés et décomptes', 'Correspondances', 'HSE', 'Photos et vidéos',
            'Modèles', 'Dossiers ouvrages', 'Récolement et DOE', 'Archives',
          ];
          const existing = new Set(data.children.map(folder => normalized(folder.name)));
          const options = categories.filter(name => !existing.has(normalized(name)))
            .map(name => ({ value: name, label: name, icon: 'folder' }));
          if (!options.length) return;
          const name = await menu('Catégories documentaires', options, { quality: true });
          if (name && host.isConnected && live()) await save('saveLibraryFolder', { parent: '', name });
        });

        if (data.folder) {
          command('Renommer le dossier partagé', 'Renommer', 'pen', () => edit(data.folder));
          command('Déplacer le dossier et ses sous-dossiers', 'Déplacer', 'move', () => save('moveLibraryFolder', data.folder));
          command('Classer un fichier GED existant', 'Classer', 'file', () => save('linkLibraryDocument', parent));
        }
      }, parent);
    }
    function laboratory() {
      if (links('documents').includes('docq'))
        row(frame, 'Rapports d’essais', 'Documents classés dans la GED', 'folder', () => a.openDocCategory('labo'));
      if (!links('services').includes('labo')) return;
      link(frame, 'Registre des essais existants', 'services', 'labo');
      add(frame, 'h3', '', 'Prélèvements de béton et échéances');
      const host = add(frame, 'div', 'q-list');
      read(host, 'readLaboratory', samples => {
        const filter = add(host, 'input');
        filter.type = 'search';
        filter.placeholder = 'Rechercher un laboratoire ou un ouvrage';
        filter.setAttribute('aria-label', 'Filtrer les prélèvements');
        const labels = { mesure: 'Mesure saisie', 'date-manquante': 'Date indisponible', retard: 'En retard',
          du: 'À effectuer aujourd’hui', attendu: 'Attendu' };
        const entries = samples.map(sample => {
          const section = add(host, 'details', 'q-disclosure');
          const summary = add(section, 'summary');
          symbol(summary, 'lab');
          add(summary, 'span', '', [sample.name || 'Prélèvement', sample.laboratory, sample.date].filter(Boolean).join(' · '));
          if (sample.concreteClass) status(section, 'Classe prescrite : ' + sample.concreteClass);
          for (const check of sample.checks) {
            const value = check.measurement === null ? labels[check.status] : check.measurement + ' ' + check.unit;
            row(section, check.title, [check.due, value].filter(Boolean).join(' · '), 'calendar');
          }
          return [section, summary.textContent.toLocaleLowerCase('fr')];
        });
        filter.oninput = () => {
          const term = filter.value.trim().toLocaleLowerCase('fr');
          for (const [element, value] of entries) element.hidden = !value.includes(term);
        };
      });
    }
    // Accueil du service : sous la barre, les entrées du menu Qualité rangées par catégorie (même gabarit que « Outils du projet »).
    // Hors du cadre (.q-frame reste vide) ; mêmes droits que le menu latéral (Quality360Route.menu()).
    // Accueil Qualité : navigation Quantum Glass (radial, liste, icônes 3D) construite sur les routes réelles et filtrée par les droits.
    // Chaque destination finale ouvre directement le vrai module ; aucune donnée métier n'est lue ici.
    function homeCategories(host, entries) {
      if (typeof QuantumNav === 'undefined') return;
      // 1.0.395 (rendu Perle) : catégorie « Espaces » construite depuis l'organigramme réel (Administratif / Terrain / Responsables →
      // personnes), anciens « Espaces admin. » et « Espaces professionnels » rangés dedans ; couleurs et pictogrammes bicolores par catégorie.
      const QE = typeof QEspaces !== 'undefined' ? QEspaces : null, full = typeof App !== 'undefined' && App.project && App.project.id === project.id ? App.project : null;
      const showSpaces = !!(QE && full && entries.some(([key]) => ['team', 'admin', 'direction'].includes(key)));
      const nodes = QuantumNav.qualityRegistry(entries, QE ? {
        order: ['technical', 'library', 'recolement', 'direction', 'espaces', 'spatial', 'planning'],
        extra: showSpaces ? [QE.radialNode(full)] : [], nest: showSpaces ? { espaces: ['admin', 'team'] } : {}, decorate: QE.decorate,
      } : undefined);
      if (!nodes.length) return;
      const box = add(host, 'div', 'q-home-cats');
      const click = sel => { const b = document.querySelector(sel); if (b && !b.hidden) b.click(); };
      QuantumNav.mount(box, {
        title: 'Service Qualité', nodes, icon, signal, listOnly: typeof QualityLibrary !== 'undefined' && !!a.libraryBooks, customKey: 'qual:' + (project && project.id ? project.id : 'p'), pearl: !!QE,
        // bas du cadre : Plans à gauche, Éco au centre, micro à droite — mêmes actions que les boutons flottants qu'ils remplacent ici
        footActions: [
          { place: 'left', cls: 'qg-fplans', label: 'Plans', html: globalThis.DockIcons3D?.badge('dashboard') || icon('plans'), onClick: () => click('#plansFab') },
          { place: 'right', cls: 'qg-fmic', label: 'Assistant vocal', html: globalThis.DockIcons3D?.badge('voice') || '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M4 8v5M20 8v5M2 10v1M22 10v1"/></svg>', onClick: () => click('#st-ai-fab'), visible: () => { const f = document.getElementById('st-ai-fab'); return !!f && !f.hidden; } },
        ],
        open: key => { if (!live()) return; if (QE && QE.open(key, project.id)) return; Quality360Route.navigate(key); },
      });
      if (typeof QualityLibrary !== 'undefined' && a.libraryBooks) {
        QualityLibrary.home(box, a.libraryBooks(), {
          state: booksState, action: bookAction, current: live,
          registry: links('historical').includes('reception') ? () => open('reception') : null,
          shared: caps.v6 && links('documents').includes('docq') ? () => { libraryPath = []; go('sharedLibrary'); } : null,
        });
      }
      // cloche des alertes dans le cadre (compteur réel) dès que le graphique est monté
      if (QE && typeof renderPointAlerts === 'function') setTimeout(() => { try { renderPointAlerts(document.getElementById('content')); } catch (e) { /* affichage seulement */ } }, 0);
    }

    function projectNavigation(layout, entries) {
      const sidebar = add(layout, 'aside', 'q-project-sidebar');
      const identity = add(sidebar, 'div', 'q-project-identity');
      identity.insertAdjacentHTML('beforeend', icon('plans', 'aria-hidden="true"'));
      add(identity, 'strong', '', project.name);
      const nav = add(sidebar, 'nav', 'q-project-menu');
      nav.setAttribute('aria-label', 'Navigation du projet Qualité');
      const captions = {
        home: 'Tableau de bord', direction: 'Organigramme', team: 'Équipes & rôles',
        technical: 'Suivi technique', administrative: 'Suivi administratif', spatial: 'Structure du projet',
        library: 'Documents', recolement: 'Récolement', planning: 'Planning', tasks: 'Mes tâches', histo: 'Historique',
      };
      for (const key of Object.keys(captions)) {
        const entry = entries.find(([destination]) => destination === key);
        if (!entry) continue;
        const control = projectAction(nav, captions[key], entry[2], () => Quality360Route.navigate(key));
        if (page === key || page === 'sharedLibrary' && key === 'library') control.setAttribute('aria-current', 'page');
      }
      if (links('drawings').includes('models3d') || links('drawings').includes('maquette'))
        projectAction(nav, 'BIM / Maquette', 'cube', () => open(links('drawings').includes('models3d') ? 'models3d' : 'maquette'));
      layout.prepend(sidebar);
    }

    function projectAction(host, label, pictogram, action) {
      const control = button(host, null, action, 'q-project-action');
      control.innerHTML = icon({ table: 'rows', form: 'sheet' }[pictogram] || pictogram, 'aria-hidden="true"');
      add(control, 'span', '', label);
      return control;
    }

    function projectDashboard(host, entries, loadIndicators) {
      const hero = add(host, 'header', 'q-project-hero');
      hero.insertAdjacentHTML('beforeend', icon('shield', 'aria-hidden="true"'));
      const heading = add(hero, 'div');
      const title = add(heading, 'h2');
      add(title, 'span', 'q-project-title-phone', 'Service Qualité');
      add(title, 'span', 'q-project-title-desktop', 'Tableau de bord');
      add(heading, 'p', '', project.name);

      const quick = ['technical', 'administrative', 'library', 'team'].map(key => entries.find(entry => entry[0] === key)).filter(Boolean);
      if (quick.length) {
        const nav = add(host, 'nav', 'q-project-quick');
        nav.setAttribute('aria-label', 'Actions Qualité');
        for (const [key, label, picture] of quick) projectAction(nav, key === 'technical' ? 'Suivi technique' : label, picture, () => Quality360Route.navigate(key));
      }
      homeCategories(host, entries);
      if (caps.privateAccess && caps.director && caps.direction === 'available') {
        const panel = add(host, 'section', 'q-project-panel');
        add(panel, 'h3', '', 'Indicateurs de supervision');
        const load = () => read(panel, 'readDirection', data => {
          const cards = add(panel, 'div', 'q-project-metrics');
          for (const [name, key, picture] of [
            ['Journées soumises', 'submittedDays', 'calendar'], ['Documents référencés', 'referencedDocuments', 'file'],
            ['Tâches en retard', 'overdueTasks', 'clock'],
          ]) {
            const value = data.metrics?.[key];
            if (!Number.isFinite(value)) continue;
            const card = add(cards, 'div', 'q-project-metric');
            card.insertAdjacentHTML('beforeend', icon(picture, 'aria-hidden="true"'));
            add(card, 'span', '', name);
            add(card, 'strong', '', String(value));
          }
          if (!cards.children.length) status(panel, 'Aucun indicateur disponible sur ce périmètre.');
          if (data.coverage) add(panel, 'small', '', 'Périmètre de lecture : jusqu’à ' + data.coverage.membersPerPage + ' membres et ' + data.coverage.zonesPerMember + ' zones par membre.');
        });
        if (loadIndicators) load();
        else {
          const refresh = projectAction(panel, 'Actualiser les indicateurs', 'redo', () => { refresh.remove(); load(); });
        }
      } else if (caps.privateAccess && caps.workspaces === 'available') {
        const panel = add(host, 'section', 'q-project-panel');
        add(panel, 'h3', '', 'Mon espace');
        read(panel, 'readWorkspaces', data => {
          const own = data.find(space => space.self);
          if (!own) { status(panel, 'Aucun bureau attribué.'); return; }
          projectAction(panel, a.actorName() || 'Ouvrir mon bureau', 'idcard', openOwnOffice);
          if (own.zones.length) {
            const zones = add(panel, 'ul', 'q-project-zones');
            for (const zone of own.zones) add(zones, 'li', '', zone);
          }
        });
      }
      if (caps.director && links('drawings').includes('avancement')) {
        const panel = add(host, 'section', 'q-project-panel q-project-progress-panel');
        add(panel, 'h3', '', 'Avancement par lot');
        const load = () => read(panel, 'readProjectProgress', lots => {
          for (const lot of lots) {
            const line = add(panel, 'div', 'q-project-progress');
            add(line, 'span', '', lot.name);
            add(line, 'strong', '', lot.percent + ' %');
            const progress = add(line, 'progress');
            progress.max = 100;
            progress.value = lot.percent;
            progress.setAttribute('aria-label', lot.name);
          }
        });
        if (loadIndicators) load();
        else {
          const refresh = projectAction(panel, 'Actualiser l’avancement', 'redo', () => { refresh.remove(); load(); });
        }
        projectAction(panel, 'Ouvrir l’avancement', 'grid', () => open('avancement'));
      }
    }
    function details() {
      switch (page) {
        case 'direction': direction(); break;
        case 'delegation': direction(); break;
        case 'team': team(); break;
        case 'administrative': administrative(); break;
        case 'mandate': mandateDetails(); break;
        case 'sharedLibrary': commonLibrary(); break;
        case 'library':
          if (links('documents').includes('docq')) {
            if (typeof QualityLibrary !== 'undefined' && a.libraryBooks) {
              const access = a.libraryBooks();
              if (access.live()) QualityLibrary.mount(frame, {
                ...access, state: booksState, action: bookAction,
                shared: caps.v6 ? () => { libraryPath = []; go('sharedLibrary'); } : null,
              });
            }
            if (caps.v6) row(frame, 'Arborescence commune', 'Dossiers partagés et références GED', 'folder', () => {
              libraryPath = []; go('sharedLibrary');
            });
            row(frame, 'Classement des documents', 'GED partagée du projet', 'book', () => a.openLibrary());
            for (const [label, key] of [['PAQ', 'paq'], ['Procédures', 'proc'], ['Plans de contrôle', 'pc'],
              ['Matériaux et agréments', 'ft'], ['Fiches de réception', 'pv'], ['Archives', 'archive']]) {
              row(frame, label, '', 'folder', () => a.openDocCategory(key));
            }
            row(frame, 'Dossiers ouvrages', '', 'folder', () => go('ouvrage'));
          }
          if (links('reference').includes('clauses')) link(frame, 'Clauses et normes', 'reference', 'clauses');
          if (links('documents').includes('fichiers')) link(frame, 'Fichiers du projet', 'documents', 'fichiers');
          break;
        case 'laboratory': laboratory(); break;
        case 'admin':
          if (links('documents').includes('docq')) {
            row(frame, 'GED & PV', '', 'folder', () => go('library'));
            row(frame, 'Récolement et archives', '', 'archive', () => go('recolement'));
          }
          if (links('services').includes('labo')) {
            if (caps.v6) row(frame, 'Laboratoire', '', 'lab', () => go('laboratory'));
            else link(frame, 'Laboratoire', 'services', 'labo');
          }
          if (caps.privateAccess && caps.teams === 'available') team();
          break;
        case 'terrain': team(); break;
        case 'office': office(); break;
        case 'customize': customize(); break;
        case 'technical': technical(); break;
        case 'documents': documents(false); break;
        case 'folder': folderTree(folderId); break;
        case 'zones': zones(); break;
        case 'photos': link(frame, 'Photos du projet', 'drawings', 'photos'); break;
        case 'recolement': documents(true); break;
        case 'planning':
          read(frame, 'readPlanning', items => items.forEach(item => row(frame, item.title, item.start + ' → ' + item.end, 'calendar')));
          link(frame, 'Planning complet', 'planning', 'planning');
          break;
        case 'tasks':
          unavailableHint = 'Aucun espace personnel de tâches pour votre profil. Ouvrez « Espaces professionnels » pour suivre celles d’un collaborateur.';
          read(frame, 'readMyTasks', data => data.entries.forEach(item => row(frame, item.title,
            [item.due, item.state === 'overdue' ? 'En retard' : item.state === 'closed' ? 'Terminée' : 'Ouverte'].filter(Boolean).join(' · '), 'tasks')));
          link(frame, 'Gérer mes tâches', 'workspaces', 'monespace');
          break;
        case 'tables':
          read(frame, 'readMyTables', data => data.entries.forEach(item => row(frame, item.title, item.columns.join(' · '), 'table')));
          button(frame, '+ Nouveau / Ouvrir le registre', async () => {
            if (!await a.openPersonalRegisters() && live()) status(frame, 'Aucun registre autorisé.');
          }, 'q-back');
          link(frame, 'Suivis historiques personnalisés', 'historical', 'reception');
          break;
        case 'ouvrage':
          read(frame, 'readOuvrageFolders', items => {
            for (const item of items) {
              const folder = add(frame, 'details', 'q-disclosure');
              add(folder, 'summary', '', item.name);
              const openFolder = async name => {
                if (!await a.openOuvrage(item.id, name) && live() && folder.isConnected) status(folder, 'unavailable');
              };
              row(folder, 'Ouvrir le dossier', '', 'folder', () => openFolder(null));
              for (const name of item.folders) row(folder, name, '', 'folder', () => openFolder(name));
            }
          });
          break;
        case 'spatial':
          projectScopeGuide(frame);
          if (caps.v6) projectStructure();
          read(frame, 'readSpatial', data => {
            for (const zone of data.zones) row(frame, zone, 'Zone', 'plans');
            for (const room of data.rooms) row(frame, room.name, room.level, 'plans');
          });
          link(frame, 'Localisation', 'spatial', 'localisation');
          break;
      }
    }

    function render(loadIndicators = true) {
      generation++;
      root.replaceChildren();
      root.insertAdjacentHTML('afterbegin', '<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' + symbols + '</defs></svg>');
      const layout = add(root, 'div', 'q-project-layout');
      const body = add(layout, 'main', 'q-project-content');
      frame = add(body, 'section', 'q-frame');
      if (!live()) {
        add(frame, 'h2', 'q-title', 'Service Qualité 360°');
        status(frame, document.hidden ? 'stale' : 'offline');
        return;
      }
      const access = a.capabilities();
      if (access.status !== 'ready') { status(frame, access.status); return; }
      caps = access.data;
      const entries = Quality360Route.menu();
      root.classList.toggle('qv6', caps.v6);
      root.classList.add('q-premium');
      root.classList.toggle('q-home', page === 'home');
      frame.classList.toggle('q-library', page === 'library' || page === 'sharedLibrary');
      frame.dataset.qPage = page;
      projectNavigation(layout, entries);
      if (page === 'home') { projectDashboard(body, entries, loadIndicators); return; }
      if (page === 'direction' && !caps.director) { go('home'); return; }
      const back = page === 'sharedLibrary' ? 'library' : page === 'mandate' ? 'spatial' : page === 'office' ? officeReturn : ['customize', 'folder'].includes(page) ? 'office' :
        moduleOf(page) && moduleReturn === 'office' ? 'office' : 'home';
      const head = add(frame, 'header', 'q-head');
      const backButton = button(head, null, () => go(back), 'q-back q-back-round');
      backButton.setAttribute('aria-label', '‹ Retour');
      symbol(backButton, 'back');
      if (frame.classList.contains('q-library')) symbol(add(head, 'span', 'q-library-emblem'), 'folder-outline');
      add(head, 'h2', '', page === 'office' ? (officeMember ? 'Espace de ' + officeMember.name : 'Mon bureau') :
        page === 'folder' ? 'Classement personnel' : titles[page] || moduleOf(page)?.[1]);
      details();
    }

    document.addEventListener('visibilitychange', render, { signal });
    window.addEventListener('offline', render, { signal });
    window.addEventListener('online', render, { signal });
    const timer = setInterval(() => render(false), 60_000);
    render();
    return () => { clearInterval(timer); generation++; };
  }

  Quality360Route.register(mount, { inline: true });
})();
