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
<symbol id="q360-v3-folder" viewBox="0 0 24 24"><path d="M3 19V5h7l3 3h8v3M3 19l3-9h16l-3 9z"/></symbol>
<symbol id="q360-v3-table" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 10h18M10 3v18"/></symbol>
<symbol id="q360-v3-archive" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="5" rx="1"/><path d="M5 8v13h14V8M9 12h6"/></symbol>
<symbol id="q360-v3-calendar" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v6M17 2v6M3 10h18M8 14h1m5 0h1m-7 4h1m5 0h1"/></symbol>
<symbol id="q360-v3-tasks" viewBox="0 0 24 24"><path d="m2 6 2 2 4-4m-6 9 2 2 4-4m-6 9 2 2 4-4M12 6h10M12 13h10M12 20h10"/></symbol>
<symbol id="q360-v3-plus" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v10M7 12h10"/></symbol>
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
    ['spatial', 'Organisation spatiale', 'plans'],
  ];
  const moduleOf = id => [...modules, ...additional].find(item => item[0] === id);
  const titles = { admin: 'Pôle administratif', terrain: 'Pôle terrain', direction: 'Direction Qualité' };
  const messages = {
    denied: 'Accès non autorisé', offline: 'Hors connexion — données masquées', stale: 'Accès à actualiser',
    unavailable: 'Fonction indisponible', empty: 'Aucune donnée disponible', loading: 'Chargement…',
  };
  const ico = id => '<svg class="ico" aria-hidden="true" viewBox="0 0 24 24"><use href="#q360-v3-' + id + '"/></svg>';

  function mount({ root, signal, adapters: a }) {
    let generation = 0, page = 'home', officeReturn = 'home', moduleReturn = 'home', directionPage = 0;
    let caps, frame;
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
      page = target;
      render();
    };
    const open = section => live() && a.open(section);
    const links = key => caps?.links?.[key] || [];
    const link = (parent, label, group, route) => button(parent, label, () => open(route), 'q-row', !links(group).includes(route));

    async function read(parent, operation, accept, ...args) {
      const view = generation;
      const waiting = status(parent, 'loading');
      try {
        const result = await a[operation](...args);
        if (view !== generation || !live()) return;
        waiting.remove();
        if (result.status === 'ready') accept(result.data);
        else status(parent, result.status);
      } catch {
        if (view === generation && live()) { waiting.remove(); status(parent, 'unavailable'); }
      }
    }
    function tile(parent, id, target = id) {
      const [, title, picture] = moduleOf(id);
      const element = button(parent, null, () => {
        if (page === 'home' && target === 'customize') officeReturn = 'home';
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
        symbol(control, picture);
        add(control, 'span', '', title);
        if (!allowed) add(control, 'small', '', 'Accès non autorisé');
        return control;
      };
      const management = group('Management');
      for (const [title, target, picture] of [['Direction Qualité', 'direction', 'user'], ['Espaces individuels', 'office', 'case']]) {
        const control = button(management, null, () => { officeReturn = 'home'; go(target); }, 'q-tile');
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
      tile(documentation, 'documents'); tile(documentation, 'ouvrage'); tile(documentation, 'recolement');
      // Les rubriques restent à classer via la GED réelle, aucun faux écran métier.
      add(block, 'small', 'q-label', 'PAQ, agréments, visas et archives : classement dans la GED selon les droits et les rubriques disponibles.');
    }
    function home() {
      add(frame, 'h2', 'q-title', 'Service Qualité 360°');
      const director = button(frame, null, () => { directionPage = 0; go('direction'); }, 'q-director');
      symbol(director, 'user');
      director.append(document.createTextNode('Directeur Qualité'));
      frame.insertAdjacentHTML('beforeend', '<svg class="q-connect" aria-hidden="true" viewBox="0 0 300 34" preserveAspectRatio="none"><path d="M150 0V16H75V34M150 16H225V34"/></svg>');
      const poles = add(frame, 'div', 'q-poles');
      const captions = {};
      for (const [id, label, picture] of [['admin', 'Administratif', 'case'], ['terrain', 'Terrain', 'hardhat']]) {
        const pole = button(poles, null, () => go(id), 'q-pole');
        pole.setAttribute('aria-label', label);
        symbol(pole, picture);
        add(pole, 'strong', '', label);
        captions[id] = add(pole, 'small');
        add(pole, 'span', '', 'Espaces individuels');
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
      const grid = add(frame, 'div', 'q-modules');
      for (const [id] of modules) tile(grid, id);
      categories();
    }
    function teamList(people, workspaces) {
      const selected = page === 'direction' ? people : people.filter(person => person.pole === (page === 'admin' ? 'admin' : 'chantier'));
      if (!selected.length) { status(frame, 'empty'); return; }
      const list = add(frame, 'div', 'q-list');
      for (const person of selected) {
        const parent = people.find(item => item.id === person.parentId);
        const position = memPoste({ poste: person.position })?.n || person.position;
        const grants = workspaces.find(item => item.nodeId === person.id);
        const kind = person.pole === 'admin' && grants &&
          (grants.office.documents || grants.office.tasks || grants.office.tables) ? 'office' :
          grants?.zones.length ? 'terrain' : null;
        const detail = [position, person.vacant ? 'Poste vacant' : '', parent ? 'N+1 : ' + parent.name : ''].filter(Boolean).join(' · ');
        row(list, person.name, detail, 'user', async () => {
          officeReturn = page;
          if (grants?.self) { go('office'); return; }
          const view = generation;
          if (kind && await a.openMemberWorkspace(person.id, kind)) return;
          if (view === generation && live() && !await a.openTeamMember(person.id) && view === generation) status(list, 'unavailable');
        });
      }
    }
    function team() {
      read(frame, 'readTeams', async people => {
        const view = generation;
        const result = await a.readWorkspaces();
        if (live() && view === generation) teamList(people, result.data || []);
      });
      link(frame, 'Gérer les postes et affectations', 'teams', 'org');
      button(frame, 'Mon bureau', () => { officeReturn = page; go('office'); }, 'q-back');
    }
    function office() {
      const model = a.workspaceLayout();
      if (model.status !== 'ready') { status(frame, model.status); return; }
      const profile = add(frame, 'div', 'q-profile');
      symbol(profile, 'user');
      const identity = add(profile, 'div');
      const identityTitle = add(identity, 'h3', '', 'Mon espace');
      const identityDetail = add(identity, 'p', '', 'Bureau nominatif');
      add(identity, 'small', '', 'Accès contrôlé');
      add(frame, 'h3', '', 'Mes modules');
      const grid = add(frame, 'div', 'q-modules');
      grid.setAttribute('aria-label', 'Mes raccourcis');
      for (const id of model.data.order) tile(grid, id);
      tile(grid, 'customize');
      link(frame, 'Ouvrir le bureau complet', 'workspaces', 'monespace');
      read(frame, 'readWorkspaces', spaces => {
        const own = spaces.find(space => space.self);
        if (!own) return;
        if (own.zones.length) {
          identityDetail.textContent = 'Pôle terrain · Zones ' + own.zones.join(' · ');
          add(frame, 'h3', '', 'Zones affectées');
          for (const zone of own.zones) row(frame, zone, 'Zone affectée', 'folder');
          if (links('reference').includes('plans')) row(frame, 'Plans du projet', 'Référentiel commun', 'plans', () => open('plans'));
        }
        if (own.nodeId && caps.teams === 'available') read(identity, 'readTeams', people => {
          const member = people.find(item => item.id === own.nodeId);
          if (member) {
            identityTitle.textContent = member.name || 'Mon espace';
            if (!own.zones.length && member.pole === 'admin') identityDetail.textContent = 'Pôle administratif · Bureau nominatif';
          }
        });
        if (own.office?.documents && caps.myDocuments === 'available') {
          add(frame, 'h3', '', 'Classement personnel');
          documents(false, true);
        }
      });
    }
    function customize() {
      const model = a.workspaceLayout();
      if (model.status !== 'ready') { status(frame, model.status); return; }
      add(frame, 'small', '', 'Ajouter / masquer sans supprimer les données.');
      const { allowed, order } = model.data;
      const save = next => a.saveWorkspaceLayout(next) ? render() : status(frame, 'unavailable');
      for (const [index, id] of order.entries()) {
        const [, title, picture] = moduleOf(id);
        row(frame, title, '', picture);
        const actions = add(frame, 'div', 'q-row-actions');
        const move = delta => {
          const next = order.slice();
          [next[index], next[index + delta]] = [next[index + delta], next[index]];
          save(next);
        };
        button(actions, 'Monter ' + title, () => move(-1), 'q-back', index === 0);
        button(actions, 'Descendre ' + title, () => move(1), 'q-back', index === order.length - 1);
        button(actions, 'Masquer ' + title, () => save(order.filter(item => item !== id)), 'q-back');
      }
      for (const id of allowed.filter(item => !order.includes(item))) {
        const [, title, picture] = moduleOf(id);
        row(frame, 'Ajouter ' + title, '', picture, () => save([...order, id]));
      }
      button(frame, 'Restaurer les raccourcis', () => a.resetWorkspaceLayout() ? render() : status(frame, 'unavailable'), 'q-back');
    }
    function technical() {
      for (const [title, key, section] of [
        ['Réception ferraillage', 'ferraillage', 'reception'], ['Programme de bétonnage', 'beton', 'beton'],
        ['Suivi décoffrage', 'decoffrage', 'beton'],
      ]) {
        const control = row(frame, title, caps.historical?.[key] === 'available' ? '' : 'Accès non autorisé', 'table', () => open(section));
        control.disabled = caps.historical?.[key] !== 'available';
      }
      const grid = add(frame, 'div', 'q-modules');
      for (const [id] of additional) tile(grid, id);
    }
    function documents(selectOnly, compact = false) {
      if (!selectOnly && !compact) {
        link(frame, 'Ouvrir la GED du projet', 'documents', 'docq');
        link(frame, 'Gérer mes références', 'workspaces', 'monespace');
        const grid = add(frame, 'div', 'q-modules');
        tile(grid, 'ouvrage');
      }
      read(frame, 'readMyDocuments', data => {
        const panel = frame, selected = new Set(), folders = new Map();
        const exportButton = selectOnly ? button(panel, 'Exporter le bordereau Excel', async () => {
          const view = generation;
          const fresh = await a.readMyDocuments();
          if (!live() || view !== generation) return;
          const entries = fresh.data?.entries.filter(item => selected.has(item.id)) || [];
          if (!entries.length || entries.length !== selected.size) { status(panel, 'unavailable'); return; }
          try {
            const rows = [['Document', 'Dossier'], ...entries.map(item => [item.title, item.folders.join(' / ')])];
            const blob = await xlsxBlob([{ name: 'Bordereau', rows, head: 1, widths: [45, 65] }]);
            if (live() && view === generation) await shareBlob(blob, 'Bordereau_Qualite.xlsx');
          } catch { if (live() && view === generation) status(panel, 'unavailable'); }
        }, 'q-row', true) : null;
        for (const item of data.entries) {
          let host = panel;
          const prefix = [];
          for (const name of item.folders) {
            prefix.push(name);
            const key = JSON.stringify(prefix);
            if (!folders.has(key)) {
              const folder = add(host, 'details', 'q-disclosure');
              folder.open = true;
              const summary = add(folder, 'summary');
              symbol(summary, 'folder');
              add(summary, 'span', '', name);
              folders.set(key, folder);
            }
            host = folders.get(key);
          }
          if (!selectOnly) { row(host, item.title, '', 'folder'); continue; }
          const label = add(host, 'label', 'q-row q-doc-check');
          const box = add(label, 'input');
          box.type = 'checkbox';
          add(label, 'span', '', item.title || 'Document');
          box.addEventListener('change', () => {
            if (box.checked) selected.add(item.id);
            else selected.delete(item.id);
            exportButton.disabled = !selected.size;
          });
        }
        if (compact) link(panel, 'Gérer le classement et les documents', 'workspaces', 'monespace');
        if (data.hasMore) status(panel, 'Liste limitée aux références affichées.');
      });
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
    function details() {
      switch (page) {
        case 'direction': direction(); break;
        case 'admin':
        case 'terrain': team(); break;
        case 'office': office(); break;
        case 'customize': customize(); break;
        case 'technical': technical(); break;
        case 'documents': documents(false); break;
        case 'recolement': documents(true); break;
        case 'planning':
          read(frame, 'readPlanning', items => items.forEach(item => row(frame, item.title, item.start + ' → ' + item.end, 'calendar')));
          link(frame, 'Planning complet', 'planning', 'planning');
          break;
        case 'tasks':
          read(frame, 'readMyTasks', data => data.entries.forEach(item => row(frame, item.title,
            [item.due, item.state === 'overdue' ? 'En retard' : item.state === 'closed' ? 'Terminée' : 'Ouverte'].filter(Boolean).join(' · '), 'tasks')));
          link(frame, 'Gérer mes tâches', 'workspaces', 'monespace');
          break;
        case 'tables':
          read(frame, 'readMyTables', data => data.entries.forEach(item => row(frame, item.title, item.columns.join(' · '), 'table')));
          link(frame, 'Créer ou modifier dans Mon espace', 'workspaces', 'monespace');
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
          read(frame, 'readSpatial', data => {
            for (const zone of data.zones) row(frame, zone, 'Zone', 'plans');
            for (const room of data.rooms) row(frame, room.name, room.level, 'plans');
          });
          link(frame, 'Localisation', 'spatial', 'localisation');
          break;
      }
    }

    function render() {
      generation++;
      root.replaceChildren();
      root.insertAdjacentHTML('afterbegin', '<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' + symbols + '</defs></svg>');
      frame = add(root, 'section', 'q-frame');
      if (!live()) {
        add(frame, 'h2', 'q-title', 'Service Qualité 360°');
        status(frame, document.hidden ? 'stale' : 'offline');
        return;
      }
      const access = a.capabilities();
      if (access.status !== 'ready') { status(frame, access.status); return; }
      caps = access.data;
      if (page === 'home') { home(); return; }
      const back = page === 'office' ? officeReturn : page === 'customize' ? 'office' :
        moduleOf(page) && moduleReturn === 'office' ? 'office' : 'home';
      button(frame, '‹ Retour', () => go(back), 'q-back');
      add(frame, 'h2', '', page === 'office' ? 'Mon bureau' : titles[page] || moduleOf(page)?.[1]);
      details();
    }

    document.addEventListener('visibilitychange', render, { signal });
    window.addEventListener('offline', render, { signal });
    window.addEventListener('online', render, { signal });
    const timer = setInterval(render, 60_000);
    render();
    return () => { clearInterval(timer); generation++; };
  }

  Quality360Route.register(mount, { inline: true });
})();
