// Contrat métier de la racine .q360. Les DTO sont des instantanés sans référence Firebase.
const Quality360Adapters = (() => {
  const routes = Object.freeze({
    teams: ['org', 'team'],
    workspaces: ['monespace'],
    customTables: ['reception', 'beton'],
    documents: ['docq', 'fichiers'],
    spatial: ['localisation', 'lotsuivi'],
    planning: ['planning', 'tasks'],
    drawings: ['plans', 'models3d', 'maquette', 'avancement', 'photos'],
    reference: ['plans', 'maquette', 'clauses'],
    historical: ['reception', 'beton'],
  });
  const destinations = Object.freeze([...new Set(Object.values(routes).flat())]);
  const strings = list => Array.isArray(list) ? list.filter(value => typeof value === 'string') : [];
  const str = value => typeof value === 'string' ? value : '';
  function freeze(value) {
    if (value && typeof value === 'object') {
      Object.values(value).forEach(freeze);
      Object.freeze(value);
    }
    return value;
  }

  function create({ project, current, permitted, openSection }) {
    const result = (status, data) => data === undefined ? Object.freeze({ status }) : freeze({ status, data });
    const noData = value => (Array.isArray(value) && !value.length) || value?.metrics === null ||
    (Array.isArray(value?.entries) && !value.entries.length && !value.hasMore);
    const can = section => current() && !ST.preview() && permitted(section);
    const usable = () => current() && !ST.preview() && navigator.onLine && !document.hidden;
    const lifecycle = () => !current() || document.hidden ? 'stale' : !navigator.onLine ? 'offline' : null;

    async function read(section, operation) {
      const state = lifecycle();
      if (state) return result(state);
      if (!can(section)) return result('denied');
      try {
        const value = await operation();
        const after = lifecycle();
        if (after) return result(after);
        if (!can(section)) return result('denied');
        if (value == null) return result('unavailable');
        return result(noData(value) ? 'empty' : 'ready', value);
      } catch (error) {
        return result(lifecycle() || (error.code === 'permission-denied' ? 'denied' : 'unavailable'));
      }
    }

    // Métadonnées partagées du projet courant. Aucun paramètre d'organisation ni de projet.
    async function projectMetadata() {
      const snapshot = await firebase.firestore().collection('companies').doc(Team.cid())
        .collection('projects').doc(project.id).collection('m').doc('projet').collection('r')
        .doc('projects__' + project.id).get({ source: 'server' });
      const outer = snapshot.data();
      if (!outer || outer.store !== 'projects' || outer.deleted || outer.id !== project.id ||
          outer.projectId !== project.id) return null;
      const data = JSON.parse(outer.data);
      return data?.id === project.id && !data.deleted ? data : null;
    }

    async function listParties() {
      if (!Team.flag('qdocs') || !window.QualiteDocs) return null;
      const source = await projectMetadata();
      if (!source) return null;
      return QualiteDocs.partsOf(source).flatMap(part => typeof part.id === 'string' ?
        [{ id: part.id, name: str(part.nom), folders: strings(part.rub) }] : []);
    }

    // Ne stocker que des identifiants de modules, dans l'identité de montage.
    const workspaceKey = JSON.stringify([Team.uid(), Team.cid(), project.id, 'qualite']);
    const settingsKey = 'q360.layout.v1.' + workspaceKey;
    const foldersKey = 'q360.folders.v1.' + workspaceKey;
    const workspaceModules = ['technical', 'documents', 'recolement', 'ouvrage', 'tables', 'tasks', 'planning', 'spatial', 'zones', 'photos'];
    const defaultModules = ['tables', 'documents', 'tasks'];
    function workspaceLayout() {
      if (!current() || ST.preview()) return result('stale');
      const allowed = workspaceModules.filter(id => ({
        technical: can('reception') || can('beton'), documents: can('docq'), ouvrage: can('docq'),
        tables: can('monespace'), tasks: can('tasks'), planning: can('planning'), spatial: can('localisation'),
        recolement: can('docq'), zones: can('plans') && can('reception'), photos: can('photos'),
      })[id]);
      let saved;
      try { saved = JSON.parse(localStorage.getItem(settingsKey)); } catch { /* Réglages locaux illisibles. */ }
      const source = Array.isArray(saved) ? saved : defaultModules;
      return result('ready', { allowed, order: [...new Set(source.filter(id => allowed.includes(id)))] });
    }

    function personalFolders() {
      try {
        const list = JSON.parse(localStorage.getItem(foldersKey));
        if (Array.isArray(list)) return list;
      } catch { /* Préférences réinitialisables. */ }
      return [];
    }

    const officeDocuments = (node, metadata) => QualityReceptions.integrationOffice(project, 'files', usable, node, metadata);
    const liveSection = section => () => usable() && can(section);

    async function zonePlans(nodeId) {
      const spaces = await QualityReceptions.integrationWorkspaces(project, usable);
      const space = spaces?.find(item => nodeId ? item.nodeId === nodeId : item.self);
      const zones = [...new Set(space?.zones || [])];
      if (!zones.length || !usable()) return { zones: [] };
      const store = firebase.firestore().collection('companies').doc(Team.cid())
        .collection('projects').doc(project.id).collection('m').doc('plans').collection('r');
      const [metadata, snapshot] = await Promise.all([
        projectMetadata(),
        store.where('store', '==', 'plans').limit(300).get({ source: 'server' }),
      ]);
      const confirmed = (await QualityReceptions.integrationWorkspaces(project, usable))
        ?.find(item => nodeId ? item.nodeId === nodeId : item.self);
      if (!usable() || !confirmed?.zones?.length) return { zones: [] };
      const rooms = Array.isArray(metadata?.locs) ? metadata.locs : [];
      const byZone = new Map(zones.filter(zone => confirmed.zones.includes(zone)).map(zone => [zone, []]));
      for (const doc of snapshot.docs) {
        const envelope = doc.data();
        if (envelope.deleted || envelope.projectId !== project.id) continue;
        let plan;
        try { plan = JSON.parse(envelope.data); } catch { continue; }
        if (plan?.id !== envelope.id || plan.projectId !== project.id || plan.deleted || !isCurrentPlan(plan)) continue;
        const assigned = new Set([plan.zone, ...strings(plan.zones), ...rooms.filter(room => room?.planId === plan.id).map(room => room.zone)]);
        for (const zone of assigned) {
          if (byZone.has(zone)) byZone.get(zone).push({ id: plan.id, name: str(plan.name), revision: envelope.updatedAt ?? null });
        }
      }
      return { zones: [...byZone].map(([name, plans]) => ({ name, plans })), hasMore: snapshot.size === 300 };
    }

    return Object.freeze({
      version: 1,
      actorName: () => current() ? str(Team.me()?.name) : '',
      projectScopeModel: () => current() && typeof Wizard !== 'undefined' ? freeze(Wizard.scopeModel(project)) : null,
      workspaceLayout,
      saveWorkspaceLayout(order) {
        const layout = workspaceLayout();
        if (layout.status !== 'ready' || !Array.isArray(order) || order.length > workspaceModules.length ||
            new Set(order).size !== order.length || order.some(id => !layout.data.allowed.includes(id))) return false;
        try {
          localStorage.setItem(settingsKey, JSON.stringify(order));
          return true;
        } catch { return false; }
      },
      resetWorkspaceLayout() {
        if (!current() || ST.preview()) return false;
        try {
          localStorage.removeItem(settingsKey);
          return true;
        } catch { return false; }
      },
      capabilities() {
        if (!current()) return result('stale');
        const engine = (section, exists = true) => !exists ? 'unavailable' : can(section) ? 'available' : 'denied';
        return result('ready', {
          privateAccess: Team.qualityV3(),
          links: Object.fromEntries(Object.entries(routes).map(([area, sections]) => [area, sections.filter(can)])),
          direction: engine('monespace'), teams: engine('org'), workspaces: engine('monespace'),
          ouvrageFolders: engine('docq', !!window.QualiteDocs && Team.flag('qdocs')),
          myDocuments: engine('docq'), myTasks: engine('tasks'), myTables: engine('monespace'),
          planningData: engine('planning'), spatialData: engine('localisation'),
          projectModelsData: 'unavailable', fullProjectIndicators: 'unavailable',
          historical: { ferraillage: engine('reception'), beton: engine('beton'),
            decoffrage: engine('beton') },
        });
      },
      readDirection(page = 0) {
        if (!Number.isSafeInteger(page) || page < 0 || page > Math.floor(Number.MAX_SAFE_INTEGER / 10) - 1) return Promise.resolve(result('unavailable'));
        return read('monespace', () => QualityReceptions.integrationDirection(project, page, usable));
      },
      readTeams() {
        return read('org', async () => {
          const source = await projectMetadata();
          if (!source) return null;
          const people = Array.isArray(source.team) ? source.team : [];
          const quality = people.filter(person => person && typeof person.id === 'string' &&
            (['qual', 'qualite'].includes(person.service) || tmRoleOf(roleOfMember(person)).s === 'qualite'));
          return quality.map(person => ({ id: person.id, name: str(person.name), position: str(person.poste), vacant: person.vacant === true,
            pole: ['admin', 'chantier'].includes(person.branche) ? person.branche : null,
            parentId: memParent(quality, person) }));
        });
      },
      readWorkspaces() {
        return read('monespace', () => QualityReceptions.integrationWorkspaces(project, usable));
      },
      readMyTables() {
        return read('monespace', () => QualityReceptions.integrationTables(project, usable));
      },
      readMyDocuments() {
        return read('docq', () => QualityReceptions.integrationOffice(project, 'files', usable));
      },
      readOfficeDocuments(nodeId = null) {
        return read('docq', () => officeDocuments(nodeId, true));
      },
      readFolderTree() {
        return read('docq', async () => {
          if (!await officeDocuments(null, false) || !usable()) return null;
          return { folders: personalFolders() };
        });
      },
      async saveFolder({ id, parent = null, name }) {
        const title = str(name).trim();
        if (!title || title.length > 100 || !can('docq') || !usable()) return false;
        try {
          if (!await officeDocuments(null, false) || !usable() || !can('docq')) return false;
          const list = personalFolders();
          const existing = id && list.find(folder => folder.id === id);
          if (id && !existing || parent && !list.some(folder => folder.id === parent) || list.length >= 200 && !existing) return false;
          const container = existing ? existing.parent : parent;
          if (list.some(folder => folder.parent === container && folder.id !== id &&
              folder.name.toLocaleLowerCase('fr') === title.toLocaleLowerCase('fr'))) return false;
          if (existing) existing.name = title;
          else list.push({ id: DB.uid(), parent: container, name: title, entries: [] });
          localStorage.setItem(foldersKey, JSON.stringify(list));
          return true;
        } catch { return false; }
      },
      async addFolderDocument(folderId) {
        if (!liveSection('docq')() || !personalFolders().some(folder => folder.id === folderId)) return false;
        try {
          const id = await QualityReceptions.integrationPickDocument(project, liveSection('docq'));
          if (!id || !liveSection('docq')()) return false;
          const list = personalFolders();
          const folder = list.find(item => item.id === folderId);
          if (!folder) return false;
          folder.entries = [...new Set([...folder.entries, id])];
          localStorage.setItem(foldersKey, JSON.stringify(list));
          return true;
        } catch { return false; }
      },
      async classifyFolderDocument({ from, to, id, copy = false }) {
        if (!liveSection('docq')() || from === to || typeof id !== 'string') return false;
        try {
          const documents = await officeDocuments(null, false);
          if (!liveSection('docq')() || !documents?.entries.some(entry => entry.id === id)) return false;
          const folders = personalFolders();
          const source = folders.find(item => item.id === from);
          const target = folders.find(item => item.id === to);
          if (!source?.entries.includes(id) || !target) return false;
          target.entries = [...new Set([...target.entries, id])];
          if (!copy) source.entries = source.entries.filter(entry => entry !== id);
          localStorage.setItem(foldersKey, JSON.stringify(folders));
          return true;
        } catch { return false; }
      },
      async openOfficeDocument(id, nodeId = null) {
        if (typeof id !== 'string' || !liveSection('docq')()) return false;
        try { return await QualityReceptions.integrationDocument(project, id, nodeId, liveSection('docq')); }
        catch { return false; }
      },
      readZonePlans(nodeId = null) {
        return read('plans', () => zonePlans(nodeId));
      },
      async openZonePlan(zone, id, nodeId = null) {
        if (typeof zone !== 'string' || typeof id !== 'string') return false;
        const { data } = await read('plans', () => zonePlans(nodeId));
        const access = data?.zones.find(item => item.name === zone)?.plans.find(item => item.id === id);
        if (!access) return false;
        const plan = await DB.get('plans', id);
        if (!liveSection('plans')() || !plan || plan.projectId !== project.id || !isCurrentPlan(plan) ||
            plan.deleted || access.revision != null && plan.updatedAt !== access.revision) return false;
        openPlanViewer(plan, planCtx(() => {}));
        return true;
      },
      async openPersonalRegisters() {
        if (!usable()) return false;
        try {
          if (can('monespace') && await QualityReceptions.integrationOpenOffice(project, null,
            liveSection('monespace'), 'registers')) return true;
          if (!can('reception')) return false;
          const spaces = await QualityReceptions.integrationWorkspaces(project, usable);
          if (!liveSection('reception')() || !spaces?.some(space => space.self && space.zones.length)) return false;
          QualityReceptions.open(project, null, { registers: true });
          return true;
        } catch { return false; }
      },
      readMyTasks() {
        return read('tasks', () => QualityReceptions.integrationOffice(project, 'tasks', usable));
      },
      readOuvrageFolders() { return read('docq', listParties); },
      readSpatial() {
        return read('localisation', async () => {
          const source = await projectMetadata();
          if (!source) return null;
          const zones = str(source.zones).split(/[,;\n]+/).map(zone => zone.trim()).filter(Boolean);
          const rooms = Array.isArray(source.locs) ? source.locs.filter(room => typeof room?.id === 'string') : [];
          return { zones: [...new Set(zones)], rooms: rooms.map(room =>
            ({ id: room.id, name: str(room.name), level: str(room.niv) })) };
        });
      },
      readPlanning() {
        return read('planning', async () => {
          const source = await projectMetadata();
          if (!source) return null;
          const tasks = Array.isArray(source.plan?.tasks) ? source.plan.tasks : [];
          return tasks.filter(task => typeof task?.id === 'string').map(task =>
            ({ id: task.id, title: str(task.nom), start: str(task.deb), end: str(task.fin) }));
        });
      },
      async openMemberWorkspace(nodeId, kind) {
        if (typeof nodeId !== 'string' || !usable()) return false;
        const member = (App.project.team || []).find(person => person.id === nodeId);
        if (!member || member.vacant) return false;
        try {
          if (kind === 'office' && can('monespace')) return await QualityReceptions.integrationOpenOffice(project, member,
            () => can('monespace') && usable());
          if (kind !== 'terrain' || !can('reception') || !await QualityReceptions.canOpen(project, nodeId) ||
              !usable() || !can('reception')) return false;
          QualityReceptions.open(project, member);
          return true;
        } catch { return false; }
      },
      async openTeamMember(nodeId) {
        if (typeof nodeId !== 'string') return false;
        const { data } = await this.readTeams();
        if (!data?.some(member => member.id === nodeId) || !can('org') || !usable()) return false;
        if (!(App.project.team || []).some(member => member.id === nodeId)) return false;
        App.q360OrgMember = { projectId: project.id, nodeId };
        return openSection('org');
      },
      open(section) { return can(section) && openSection(section); },
      openDocCategory(category) {
        if (!['paq', 'visa', 'labo', 'pv', 'archive'].includes(category) || !can('docq') || !usable()) return false;
        App.docView = 'type';
        App.docCat = category;
        return openSection('docq');
      },
      async openOuvrage(partId, folder = null) {
        if (typeof partId !== 'string' || !(folder === null || typeof folder === 'string')) return false;
        const { status, data } = await read('docq', listParties);
        const part = status === 'ready' && data.find(item => item.id === partId);
        if (!part || (folder !== null && !part.folders.includes(folder)) || !usable() ||
            !can('docq') || !Team.flag('qdocs')) return false;
        // Le routeur Documentation utilise le dossier présent dans le projet synchronisé.
        const local = QualiteDocs.partsOf(App.project).find(item => item.id === partId);
        if (!local || (folder !== null && !strings(local.rub).includes(folder))) return false;
        App.docCat = null;
        App.docView = 'parties';
        App.qSt = { pid: project.id, part: partId, rub: folder };
        return openSection('docq');
      },
    });
  }
  return Object.freeze({ create, destinations });
})();
