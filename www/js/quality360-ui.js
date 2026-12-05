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
    ['spatial', 'Organisation spatiale', 'plans'], ['zones', 'Plans de ma zone', 'plans'],
    ['photos', 'Photos', 'folder'],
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
    let caps, frame, officeMember = null, folderId = null;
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
      if (!caps.privateAccess) status(frame, 'Les outils du projet restent accessibles. Les bureaux individuels et les données nominatives nécessitent l’activation par l’organisation.');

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
          officeMember = grants?.self ? null : person;
          if (grants?.self || kind) { go('office'); return; }
          const view = generation;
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
      button(frame, 'Mon bureau', () => { officeReturn = page; officeMember = null; go('office'); }, 'q-back');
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
      projectScopeGuide(frame);
      const tabs = add(frame, 'div', 'q-tabs');
      for (const [title, key, section] of [
        ['Réception ferraillage', 'ferraillage', 'reception'], ['Programme de bétonnage', 'beton', 'beton'],
        ['Suivi décoffrage', 'decoffrage', 'beton'],
      ]) {
        button(tabs, title, () => open(section), 'q-back', caps.historical?.[key] !== 'available');
      }
      row(frame, 'Tableaux personnalisés', '', 'table', () => go('tables'));
    }
    function documents(selectOnly, compact = false) {
      if (!selectOnly && !compact) {
        if (!officeMember) { folderTree(); return; }
        link(frame, 'Ouvrir la GED du projet', 'documents', 'docq');
      }
      const host = frame, nodeId = officeMember?.id || null;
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
    function details() {
      switch (page) {
        case 'direction': direction(); break;
        case 'admin':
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
      const back = page === 'office' ? officeReturn : ['customize', 'folder'].includes(page) ? 'office' :
        moduleOf(page) && moduleReturn === 'office' ? 'office' : 'home';
      button(frame, '‹ Retour', () => go(back), 'q-back');
      add(frame, 'h2', '', page === 'office' ? (officeMember ? 'Espace de ' + officeMember.name : 'Mon bureau') :
        page === 'folder' ? 'Classement personnel' : titles[page] || moduleOf(page)?.[1]);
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
