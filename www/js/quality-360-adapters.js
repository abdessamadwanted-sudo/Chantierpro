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
    finance: ['finance', 'gestion'],
    historical: ['reception', 'beton'],
    services: ['labo', 'forms', 'calc', 'visa', 'suiviq', 'histo', 'settings'],
  });
  const destinations = Object.freeze([...new Set(Object.values(routes).flat())]);
  const strings = list => Array.isArray(list) ? list.filter(value => typeof value === 'string') : [];
  const str = value => typeof value === 'string' ? value : '';
  const v6Enabled = () => Team.qualityV3() && !!Team.appCfg().fp?.qualityv6?.enterprise && Team.flag('qualityv6');
  const isDirector = () => Team.isAdmin() || Team.me()?.role === 'dirqualite';
  function isoDay(value) {
    const day = str(value);
    const date = new Date(day + 'T00:00:00Z');
    return /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(date.valueOf()) &&
      date.toISOString().slice(0, 10) === day ? day : '';
  }
  function samplingChecks(sample, today) {
    const start = isoDay(sample.date);
    const date = new Date(start + 'T00:00:00Z');
    const number = value => {
      const text = String(value ?? '').trim().replace(',', '.');
      return /^\d+(?:\.\d+)?$/.test(text) && Number.isFinite(+text) ? +text : null;
    };
    return [[0, 'slump', 'Béton frais', 'cm'], [7, 'r7', 'Résistance à 7 j', 'MPa'],
      [28, 'r28', 'Résistance à 28 j', 'MPa']].map(([days, key, title, unit]) => {
      const due = start ? new Date(date.valueOf() + days * 86400000).toISOString().slice(0, 10) : '';
      const measurement = number(sample[key]);
      const status = measurement !== null ? 'mesure' : !due ? 'date-manquante' : due < today ? 'retard' : due === today ? 'du' : 'attendu';
      return { title, measurement, unit, due, status };
    });
  }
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
      // Repli local (projet déjà ouvert par l'utilisateur) UNIQUEMENT si le document serveur n'existe pas encore ou n'est pas lisible
      // hors refus de droits : sans lui, Planning, Périmètres et Dossiers ouvrages affichaient « Fonction indisponible » sur un projet non synchronisé.
      // Un projet supprimé ou un refus d'accès ne retombe jamais sur la copie locale ; les droits sont revérifiés par read() avant et après.
      const local = () => App.project?.id === project.id && !App.project.deleted ? App.project : null;
      let outer;
      try {
        const snapshot = await firebase.firestore().collection('companies').doc(Team.cid())
          .collection('projects').doc(project.id).collection('m').doc('projet').collection('r')
          .doc('projects__' + project.id).get({ source: 'server' });
        outer = snapshot.data();
      } catch (error) {
        if (error?.code === 'permission-denied') throw error;
        return local();
      }
      if (!outer) return local();
      if (outer.store !== 'projects' || outer.deleted || outer.id !== project.id ||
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

    function controlRows(source, { zone, collaborator } = {}) {
      const kind = str(source.type).trim() || kindOf(source);
      return source.rows.filter(row => str(row?.element).trim()).map(row => ({
        name: str(row.element), scope: zone || str(row.zone), level: str(row.niv), date: isoDay(source.date),
        lot: str(row.lot), reference: str(row.reference), author: str(row.authorName), collaborator: collaborator || '',
        origin: zone ? 'Nominatif' : 'Partagé', kind, status: stLabel(kindOf(source), row.status) || '', className: str(row.classe),
      }));
    }

    async function administrativeRows(after) {
      let query = firebase.firestore().collection('companies').doc(Team.cid())
        .collection('projects').doc(project.id).collection('m').doc('reception').collection('r')
        .where('store', '==', 'receptions').orderBy(firebase.firestore.FieldPath.documentId()).limit(41);
      if (after) query = query.startAfter(after);
      const snapshot = await query.get({ source: 'server' });
      // Les valeurs terrain proviennent des journées partagées, sans écriture de lignes dérivées.
      const records = snapshot.docs.slice(0, 40);
      const rows = records.flatMap(doc => {
        const outer = doc.data();
        if (outer.deleted || outer.projectId !== project.id || doc.id !== 'receptions__' + outer.id) return [];
        let source;
        try { source = JSON.parse(outer.data); } catch { return []; }
        if (source?.id !== outer.id || source.projectId !== project.id || source.deleted || !Array.isArray(source.rows)) return [];
        return controlRows(source);
      }).sort((left, right) => right.date.localeCompare(left.date));
      return { rows, next: snapshot.size > records.length ? records.at(-1).id : null };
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
    const canOpenDecompte = () => liveSection('finance')() && can('gestion');

    const validAxis = axis => ['location', 'technical'].includes(axis);
    const validNode = id => typeof id === 'string' && /^q_[A-Za-z0-9_-]{1,60}$/.test(id);
    const structure = () => firebase.firestore().collection('companies').doc(Team.cid())
      .collection('projects').doc(project.id).collection('qualityStructure');
    const structureAvailable = () => v6Enabled() && liveSection('localisation')();
    const canEditStructure = () => structureAvailable() && Team.isAdmin();
    const server = { source: 'server' };
    const timestamp = () => firebase.firestore.FieldValue.serverTimestamp();
    const mandate = id => structure().parent.collection('qualityMandates').doc(id);
    const validWork = id => typeof id === 'string' && /^w_[A-Za-z0-9_-]{1,60}$/.test(id);
    const evidenceTypes = ['reception', 'lab-frais', 'lab-7', 'lab-28', 'lab-sol', 'lab-proctor',
      'lab-compactage', 'lab-autre', 'topo', 'listing-beton', 'autre'];
    const evidenceStates = ['a-verifier', 'accepte', 'rejete'];
    const fileKey = id => typeof id === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(id);
    const nameOf = uid => Team.members().find(member => member.uid === uid)?.name || 'Collaborateur';
    const memberOptions = () => Team.members().filter(member => member.service === 'qualite' && member.uid)
      .map(member => ({ value: member.uid, label: member.name || 'Collaborateur' }));

    async function readMandate(id) {
      if (!validNode(id) || !structureAvailable()) return result('denied');
      return read('localisation', async () => {
        const ref = mandate(id), admin = canEditStructure(), actor = Team.uid();
        const [snapshot, ownGrant] = await Promise.all([
          ref.get(server), admin ? null : ref.collection('delegates').doc(actor).get(server),
        ]);
        if (!structureAvailable()) return null;
        const data = snapshot.data(), grant = ownGrant?.data(), revision = data?.revision || 0;
        const valid = grant?.epoch === revision && data?.holder !== actor;
        const transfer = admin || valid && grant.transfer;
        const edit = admin || can('reception') && Team.lvl('reception') >= 2 && (data?.holder === actor || valid && grant.edit);
        return {
          revision, holder: data?.holder ? nameOf(data.holder) : 'Poste vacant', occupied: !!data?.holder,
          edit, transfer, review: (admin || valid && grant.review) && can('docq') && Team.lvl('files') >= 3,
          members: transfer ? memberOptions().filter(member => member.value !== data?.holder && (admin || member.value !== actor)) : [],
          history: (data ? [...data.history, data.last] : []).map(event => ({
            from: event.from ? nameOf(event.from) : 'Poste vacant', to: event.to ? nameOf(event.to) : 'Poste vacant',
            by: nameOf(event.by), date: event.at?.toMillis?.() || null, reason: str(event.reason),
          })),
        };
      });
    }

    async function transferMandate(id, input) {
      const reason = str(input.reason).trim();
      if (!validNode(id) || !structureAvailable() || !reason || reason.length > 240 ||
          typeof input.holder !== 'string' || !Number.isSafeInteger(input.revision)) return false;
      const actor = Team.uid(), ref = mandate(id);
      try {
        return await firebase.firestore().runTransaction(async tx => {
          const before = (await tx.get(ref)).data();
          const previous = before?.holder || '', revision = before?.revision || 0;
          if (!structureAvailable() || revision !== input.revision || previous === input.holder) return false;
          tx.set(ref, {
            holder: input.holder, revision: revision + 1,
            history: before ? [...before.history, before.last] : [],
            last: { from: previous, to: input.holder, by: actor, at: timestamp(), reason },
          });
          return true;
        });
      } catch { return false; }
    }

    async function readDelegates(id, revision) {
      if (!validNode(id) || !canEditStructure()) return result('denied');
      return read('localisation', async () => {
        const snapshot = await mandate(id).collection('delegates').where('epoch', '==', revision).get(server);
        return canEditStructure() ? snapshot.docs.map(doc => ({ uid: doc.id, name: nameOf(doc.id),
          edit: doc.data().edit === true, transfer: doc.data().transfer === true, review: doc.data().review === true })) : null;
      });
    }

    async function saveDelegate(id, { uid, epoch, edit, transfer, review, revoke }) {
      if (!validNode(id) || !canEditStructure() || !fileKey(uid) ||
          !revoke && !memberOptions().some(person => person.value === uid)) return false;
      const ref = mandate(id).collection('delegates').doc(uid);
      try {
        if (revoke) await ref.delete();
        else await ref.set({ epoch, read: true, edit: edit === true, transfer: transfer === true, review: review === true,
          by: Team.uid(), at: timestamp() });
        return structureAvailable();
      } catch { return false; }
    }

    async function readWorks(id, after = null) {
      if (!validNode(id) || after != null && !validWork(after) || !structureAvailable()) return result('denied');
      return read('localisation', async () => {
        let query = mandate(id).collection('works').orderBy(firebase.firestore.FieldPath.documentId()).limit(51);
        if (after) query = query.startAfter(after);
        const snapshot = await query.get(server), docs = snapshot.docs.slice(0, 50);
        return { works: docs.map(doc => {
          const item = doc.data();
          return { id: doc.id, ref: str(item.ref), name: str(item.name), type: str(item.type), note: str(item.note),
            revision: item.revision, author: nameOf(item.author), by: nameOf(item.by) };
        }), next: snapshot.size > docs.length ? docs.at(-1).id : null };
      });
    }

    async function saveWork(scope, input) {
      if (!validNode(scope) || !structureAvailable() || input.id != null && !validWork(input.id)) return false;
      const data = Object.fromEntries(['ref', 'name', 'type', 'note'].map(key => [key, str(input[key]).trim()]));
      if (!data.ref || !data.name || data.ref.length > 80 || data.name.length > 160 ||
          data.type.length > 80 || data.note.length > 2000) return false;
      const actor = Team.uid(), ref = mandate(scope).collection('works').doc(input.id || 'w_' + DB.uid());
      try {
        return await firebase.firestore().runTransaction(async tx => {
          const before = (await tx.get(ref)).data(), revision = before?.revision || 0;
          if (!structureAvailable() || revision !== (input.revision ?? 0) || !!before !== !!input.id) return false;
          const values = { ...data, by: actor, at: timestamp(), revision: revision + 1 };
          if (before) tx.update(ref, values);
          else tx.set(ref, { ...values, author: actor, createdAt: timestamp() });
          return true;
        });
      } catch { return false; }
    }

    const evidenceOf = (scope, work) => mandate(scope).collection('works').doc(work).collection('evidence');
    const evidenceAvailable = (scope, work) => validNode(scope) && validWork(work) && structureAvailable() && can('docq');
    const projectFiles = () => structure().parent.collection('m').doc('files').collection('r');
    function fileMetadata(snapshot) {
      const outer = snapshot.data();
      if (outer?.store !== 'files' || outer.projectId !== project.id || outer.deleted ||
          !fileKey(outer.id) || snapshot.id !== 'files__' + outer.id ||
          !Number.isSafeInteger(outer.updatedAt) || outer.updatedAt <= 0) return null;
      try {
        const source = JSON.parse(outer.data);
        if (source?.id !== outer.id || source.projectId !== project.id || source.deleted) return null;
        return { id: outer.id, title: str(source.name), updatedAt: outer.updatedAt };
      } catch { return null; }
    }
    async function readEvidence(scope, work, kind) {
      if (!evidenceAvailable(scope, work) || !evidenceTypes.includes(kind)) return result('denied');
      return read('docq', async () => {
        const ref = evidenceOf(scope, work);
        const items = await ref.where('kind', '==', kind).limit(31).get(server);
        const entries = await Promise.all(items.docs.slice(0, 30).map(async doc => {
          const item = doc.data();
          if (!fileKey(item.file)) return null;
          const file = fileMetadata(await projectFiles().doc('files__' + item.file).get(server));
          const available = file?.updatedAt === item.fileRevision;
          return {
            file: item.file, title: available ? file.title : 'Révision de la pièce indisponible', available,
            state: item.state, revision: item.revision, own: item.author === Team.uid(),
            events: [...item.history, item.event].filter(event => event?.state).map(event =>
              ({ state: event.state, by: nameOf(event.by), reason: str(event.reason), date: event.at?.toMillis?.() || null })),
          };
        }));
        return evidenceAvailable(scope, work) ? { entries: entries.filter(Boolean), hasMore: items.size > 30 } : null;
      });
    }
    async function readEvidenceMatrix(scope, ids) {
      if (!Array.isArray(ids) || ids.length > 12 || new Set(ids).size !== ids.length ||
          ids.some(id => !evidenceAvailable(scope, id))) return result('denied');
      return read('docq', async () => {
        const fileReads = new Map();
        const needs = id => {
          if (!fileReads.has(id)) fileReads.set(id, projectFiles().doc('files__' + id).get(server).then(fileMetadata));
          return fileReads.get(id);
        };
        return Promise.all(ids.map(async id => {
          const snapshot = await evidenceOf(scope, id).limit(31).get(server);
          const cells = Object.fromEntries(evidenceTypes.map(kind => [kind, { received: 0, accepted: 0, outdated: 0, rejected: 0 }]));
          await Promise.all(snapshot.docs.slice(0, 30).map(async doc => {
            const item = doc.data();
            if (!evidenceTypes.includes(item.kind) || !fileKey(item.file)) return;
            const file = await needs(item.file), cell = cells[item.kind];
            if (!file || file.updatedAt !== item.fileRevision) { cell.outdated++; return; }
            cell.received++;
            if (item.state === 'accepte') cell.accepted++;
            if (item.state === 'rejete') cell.rejected++;
          }));
          return { id, cells, limited: snapshot.size > 30 };
        }));
      });
    }
    const recolementOf = (scope, work) => mandate(scope).collection('works').doc(work).collection('recolement').doc('current');
    const validRequirements = values => Array.isArray(values) && values.length > 0 && values.length <= evidenceTypes.length &&
      new Set(values).size === values.length && values.every(kind => evidenceTypes.includes(kind));
    async function readRecolementDraft(scope, work) {
      if (!evidenceAvailable(scope, work)) return result('denied');
      return read('docq', async () => {
        const snap = await recolementOf(scope, work).get(server);
        if (!evidenceAvailable(scope, work)) return null;
        if (!snap.exists) return { revision: 0, state: 'brouillon', requirements: [], events: [], lastBySelf: false };
        const d = snap.data();
        if (!validRequirements(d.requirements)) return null;
        let attestation = null;
        if (d.state === 'atteste-documentaire') {
          const ref = mandate(scope).collection('works').doc(work).collection('recolementAttestations').doc('a_' + d.revision);
          const receipt = (await ref.get(server)).data();
          if (!evidenceAvailable(scope, work)) return null;
          if (receipt?.dossierRevision === d.revision && receipt.by === d.event.by &&
              Array.isArray(receipt.evidence) && receipt.evidence.length <= 30 &&
              receipt.evidence.every(item => d.requirements.includes(item.kind) && Number.isSafeInteger(item.fileRevision)) &&
              d.requirements.every(kind => receipt.evidence.some(item => item.kind === kind))) {
            attestation = { by: nameOf(receipt.by), at: receipt.at?.toMillis?.() || null,
              categories: d.requirements.map(kind => ({ kind, revisions: receipt.evidence.filter(item => item.kind === kind)
                .map(item => item.fileRevision) })) };
          }
        }
        return { revision: d.revision, state: d.state, requirements: d.requirements,
          lastBySelf: d.event.by === Team.uid(), authorIsSelf: d.author === Team.uid(), attestation,
          events: [...d.history, d.event].map(event => ({ state: event.state, reason: str(event.reason),
            requirements: event.requirements, by: nameOf(event.by), at: event.at?.toMillis?.() || null })) };
      });
    }
    async function saveRecolementDraft(scope, work, { revision, requirements, state, reason }) {
      const motif = str(reason).trim();
      if (!evidenceAvailable(scope, work) || !validRequirements(requirements) || !Number.isSafeInteger(revision) ||
          revision < 0 || !motif || motif.length > 240 || !['brouillon', 'a-revoir', 'a-corriger'].includes(state)) return false;
      const actor = Team.uid(), ref = recolementOf(scope, work);
      if (state === 'a-revoir') {
        const matrix = await readEvidenceMatrix(scope, [work]);
        const row = matrix.data?.[0];
        if (matrix.status !== 'ready' || !row || row.limited || requirements.some(kind => {
          const cell = row.cells[kind];
          return !cell || !cell.received || cell.received !== cell.accepted || cell.rejected || cell.outdated;
        })) return false;
      }
      try {
        return await firebase.firestore().runTransaction(async tx => {
          const snapshot = await tx.get(ref), old = snapshot.data();
          if (!evidenceAvailable(scope, work) || actor !== Team.uid() || (old?.revision || 0) !== revision) return false;
          if (!old && state !== 'brouillon') return false;
          if (state !== 'brouillon' && JSON.stringify(requirements) !== JSON.stringify(old.requirements)) return false;
          const event = { by: actor, at: timestamp(), reason: motif, state, requirements };
          const change = { requirements, state, revision: revision + 1, event, history: old ? [...old.history, old.event] : [] };
          if (old) tx.update(ref, change);
          else tx.set(ref, { ...change, author: actor, createdAt: timestamp() });
          return true;
        });
      } catch { return false; }
    }
    async function attestRecolementDraft(scope, work, revision) {
      if (!evidenceAvailable(scope, work) || !Team.qualityReviewAvailable()) return false;
      try {
        const ok = await Team.attestQualityRecolement(project.id, scope, work, revision);
        return ok && evidenceAvailable(scope, work);
      } catch { return false; }
    }

    // Un seul emballage pour les exports préparatoires du bureau et de la fiche ouvrage.
    async function preparePieces(items, alive) {
      const files = [], limit = 40 * 1024 * 1024;
      let total = 0;
      for (const item of items) {
        const local = await DB.get('files', item.file);
        if (!alive() || local?.projectId !== project.id || local.deleted || local.updatedAt !== item.revision ||
            !(local.blob instanceof Blob) || !local.blob.size) return null;
        total += local.blob.size;
        if (total > limit) return null;
        const title = str(item.title).replace(/[^\p{L}\p{N}._ -]/gu, '_').replace(/^\.+/, '').slice(0, 120) || 'document';
        const name = String(files.length + 1).padStart(2, '0') + '_' + title;
        files.push({ item, name, bytes: new Uint8Array(await local.blob.arrayBuffer()) });
      }
      return alive() ? files : null;
    }

    async function zipPreparation(manifest, files, alive) {
      await loadScript('vendor/fflate.min.js');
      const entries = Object.create(null), index = [];
      for (const { item, name, bytes } of files) {
        if (!alive()) return null;
        const path = 'pieces/' + name;
        const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
        const sha256 = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
        index.push({ id: item.file, revision: item.revision, path, size: bytes.length, sha256 });
        entries[path] = bytes;
      }
      if (!alive()) return null;
      entries['sommaire.json'] = new TextEncoder().encode(JSON.stringify({ ...manifest, files: index }, null, 2));
      return new Blob([fflate.zipSync(entries, { level: 0 })], { type: 'application/zip' });
    }

    async function exportOfficeRecolement(ids, group) {
      if (!Array.isArray(ids) || !ids.length || ids.length > 20 || new Set(ids).size !== ids.length || ids.some(id => !fileKey(id)))
        return null;
      if (!['ouvrage', 'zone', 'niveau', 'lot', 'periode', 'nature'].includes(group)) return null;
      const actor = Team.uid(), alive = () => actor === Team.uid() && liveSection('docq')();
      if (!alive()) return null;
      const inspect = async () => {
        const [files, office] = await Promise.all([
          Promise.all(ids.map(id => projectFiles().doc('files__' + id).get(server).then(fileMetadata))),
          officeDocuments(null, true),
        ]);
        if (!alive() || files.some(file => !file) || !ids.every(id => office?.entries.some(entry => entry.id === id))) return null;
        const byId = new Map(office.entries.map(entry => [entry.id, entry]));
        return files.map(file => ({ file: file.id, revision: file.updatedAt, title: file.title, group: byId.get(file.id)[group] }));
      };
      try {
        const before = await inspect();
        if (!before) return null;
        const files = await preparePieces(before, alive);
        if (!files) return null;
        const archive = await zipPreparation({ status: 'Preparation documentaire non validee', project: project.id,
          criterion: group, items: before }, files, alive);
        if (!archive) return null;
        const after = await inspect();
        return alive() && after && JSON.stringify(before) === JSON.stringify(after) ? archive : null;
      } catch { return null; }
    }

    // Export de préparation : pièces acceptées, révisions exactes, et aucune décision de conformité créée.
    async function exportRecolementPieces(scope, work, requirements, format) {
      if (!evidenceAvailable(scope, work) || !validRequirements(requirements) || !['zip', 'pdf'].includes(format)) return null;
      const actor = Team.uid(), alive = () => actor === Team.uid() && evidenceAvailable(scope, work);
      const inspect = async () => {
        const [workSnap, evidenceSnap] = await Promise.all([
          mandate(scope).collection('works').doc(work).get(server), evidenceOf(scope, work).limit(31).get(server),
        ]);
        if (!alive() || !workSnap.exists || evidenceSnap.size > 30) return null;
        const selected = evidenceSnap.docs.filter(doc => requirements.includes(doc.data().kind));
        if (!requirements.every(kind => selected.some(doc => doc.data().kind === kind))) return null;
        const items = [], files = new Map();
        for (const doc of selected) {
          const link = doc.data();
          if (!fileKey(link.file) || link.state !== 'accepte' || !Number.isSafeInteger(link.revision)) return null;
          if (!files.has(link.file)) files.set(link.file, fileMetadata(await projectFiles().doc('files__' + link.file).get(server)));
          const source = files.get(link.file);
          if (!alive() || !source || source.updatedAt !== link.fileRevision) return null;
          items.push({ id: doc.id, kind: link.kind, file: link.file, revision: link.fileRevision, visaRevision: link.revision,
            title: source.title });
        }
        return { work, scope, workRevision: workSnap.data().revision, requirements: [...requirements], items };
      };
      try {
        const before = await inspect();
        if (!before) return null;
        const manifest = { ...before, status: 'Preparation documentaire non validee' };
        const unique = [...new Map(before.items.map(item => [item.file, item])).values()];
        const files = await preparePieces(unique, alive);
        if (!files) return null;
        let blob;
        if (format === 'zip') {
          blob = await zipPreparation(manifest, files, alive);
          if (!blob) return null;
        } else {
          if (!files.every(file => String.fromCharCode(...file.bytes.slice(0, 5)) === '%PDF-')) return null;
          if (!window.PDFLib) await loadScript('lib/pdf-lib.min.js');
          if (!window.PDFLib) return null;
          const pdf = await PDFLib.PDFDocument.create();
          pdf.setTitle('Preparation documentaire non validee');
          for (const file of files) {
            if (!alive()) return null;
            const source = await PDFLib.PDFDocument.load(file.bytes);
            if (pdf.getPageCount() + source.getPageCount() > 250) return null;
            for (const page of await pdf.copyPages(source, source.getPageIndices())) pdf.addPage(page);
          }
          if (!pdf.getPageCount()) return null;
          blob = new Blob([await pdf.save()], { type: 'application/pdf' });
        }
        const after = await inspect();
        if (!alive() || !after || JSON.stringify(before) !== JSON.stringify(after)) return null;
        return blob;
      } catch { return null; }
    }

    // Le rapport reste dans la GED ; chaque ouvrage reçoit un lien indépendant et son propre visa.
    // Deux ouvrages maximum par opération atomique pour borner les lectures de règles Firestore.
    async function attachEvidenceMany(scope, works, kind) {
      if (!Array.isArray(works) || !works.length || works.length > 2 || new Set(works).size !== works.length ||
          works.some(work => !evidenceAvailable(scope, work)) || !evidenceTypes.includes(kind) || Team.lvl('files') < 2) return false;
      try {
        const snapshot = await projectFiles().where('store', '==', 'files').limit(150).get(server);
        if (works.some(work => !evidenceAvailable(scope, work))) return false;
        const options = snapshot.docs.map(fileMetadata).filter(Boolean).map(file =>
          ({ value: file.id, revision: file.updatedAt, label: file.title || file.id, icon: 'file' }));
        if (!options.length) return false;
        const file = await menu('Associer une pièce du projet', options, { quality: true });
        const selected = options.find(option => option.value === file);
        if (!selected || works.some(work => !evidenceAvailable(scope, work))) return false;
        const actor = Team.uid();
        const refs = works.map(work => evidenceOf(scope, work).doc(kind + '__' + file));
        const done = await firebase.firestore().runTransaction(async tx => {
          const [current, ...previous] = await Promise.all([
            tx.get(projectFiles().doc('files__' + file)), ...refs.map(ref => tx.get(ref)),
          ]);
          if (Team.uid() !== actor || works.some(work => !evidenceAvailable(scope, work)) ||
              fileMetadata(current)?.updatedAt !== selected.revision) return false;
          // Ne jamais écraser un lien existant, son auteur ou son visa ; une ancienne révision reste visible.
          if (previous.some(doc => doc.exists && doc.data().fileRevision !== selected.revision)) return false;
          refs.forEach((ref, i) => {
            if (!previous[i].exists) tx.set(ref, {
              kind, file, fileRevision: selected.revision, author: actor, createdAt: timestamp(),
              state: 'recu', event: {}, history: [], revision: 1,
            });
          });
          return true;
        });
        return done && works.every(work => evidenceAvailable(scope, work));
      } catch { return false; }
    }
    const attachEvidence = (scope, work, kind) => attachEvidenceMany(scope, [work], kind);
    async function reviewEvidence(scope, work, kind, item, state, reason) {
      if (!evidenceAvailable(scope, work) || !evidenceTypes.includes(kind) || !evidenceStates.includes(state) ||
          !fileKey(item.file) || str(reason).length > 240 || Team.lvl('files') < 3) return false;
      const ref = evidenceOf(scope, work).doc(kind + '__' + item.file), actor = Team.uid();
      try {
        return await firebase.firestore().runTransaction(async tx => {
          const previous = (await tx.get(ref)).data();
          if (!evidenceAvailable(scope, work) || !previous || previous.revision !== item.revision) return false;
          tx.update(ref, { state, revision: previous.revision + 1, event: { state, by: actor, at: timestamp(), reason: str(reason) },
            history: previous.event?.state ? [...previous.history, previous.event] : previous.history });
          return true;
        });
      } catch { return false; }
    }
    async function openEvidence(scope, work, kind, file) {
      if (!evidenceAvailable(scope, work) || !evidenceTypes.includes(kind) || !fileKey(file)) return false;
      try {
        const ref = evidenceOf(scope, work).doc(kind + '__' + file);
        const [grant, snapshot, local] = await Promise.all([
          ref.get(server), projectFiles().doc('files__' + file).get(server), DB.get('files', file),
        ]);
        const currentFile = fileMetadata(snapshot);
        if (!grant.exists || !currentFile || grant.data().fileRevision !== currentFile.updatedAt ||
            !evidenceAvailable(scope, work) || !local?.blob ||
            local.projectId !== project.id || local.deleted || local.updatedAt !== currentFile.updatedAt) return false;
        await openFileRecord(local, currentFile.title);
        return true;
      } catch { return false; }
    }

    const validFolder = id => typeof id === 'string' && /^f_[A-Za-z0-9_-]{1,60}$/.test(id);
    const library = () => structure().parent.collection('qualityLibrary');
    const libraryAvailable = () => v6Enabled() && liveSection('docq')() && Team.lvl('files') >= 1;
    const libraryManager = () => libraryAvailable() && Team.isAdmin() && Team.lvl('files') >= 2;
    async function readLibrary(parent = '', { foldersOnly = false } = {}) {
      if (!libraryAvailable() || parent !== '' && !validFolder(parent)) return result('denied');
      return read('docq', async () => {
        const folderRef = parent ? library().doc(parent) : null;
        const [folder, children, refs] = await Promise.all([
          folderRef ? folderRef.get(server) : null,
          library().where('parent', '==', parent).limit(51).get(server),
          folderRef && !foldersOnly ? folderRef.collection('references').limit(51).get(server) : null,
        ]);
        if (!libraryAvailable() || folderRef && !folder.exists) return null;
        const dto = doc => ({ id: doc.id, name: str(doc.data().name), parent: str(doc.data().parent),
          revision: doc.data().revision, author: nameOf(doc.data().author), by: nameOf(doc.data().by),
          moves: [...(doc.data().moves || []), doc.data().move].filter(Boolean).map(event => ({
            by: nameOf(event.by), at: event.at?.toMillis?.() || null, fromRoot: event.previousParent === '', toRoot: !event.path?.length,
          })) });
        const documents = await Promise.all((refs?.docs || []).slice(0, 50).map(async doc => {
          const ref = doc.data();
          if (!fileKey(doc.id) || ref.file !== doc.id) return null;
          const currentFile = fileMetadata(await projectFiles().doc('files__' + doc.id).get(server));
          const available = currentFile?.updatedAt === ref.fileRevision;
          return { id: doc.id, revision: ref.fileRevision, available, title: currentFile?.title || 'Pièce indisponible',
            by: nameOf(ref.by), at: ref.at?.toMillis?.() || null, archived: ref.archived === true,
            linkRevision: ref.revision || 1, currentRevision: currentFile?.updatedAt || null,
            events: [...(ref.history || []), ref.event].filter(Boolean).map(event => ({
              by: nameOf(event.by), at: event.at?.toMillis?.() || null, reason: str(event.reason),
              fileRevision: event.fileRevision, archived: event.archived === true,
              previousFileRevision: event.previousFileRevision, previousArchived: event.previousArchived === true,
            })) };
        }));
        if (!libraryAvailable()) return null;
        return { folder: folder ? dto(folder) : null, children: children.docs.slice(0, 50).map(dto),
          documents: documents.filter(Boolean), limited: children.size > 50 || (refs?.size || 0) > 50,
          manage: libraryManager(), archiveAvailable: Team.qualityFilesAvailable() };
      });
    }
    async function saveLibraryFolder({ id, parent = '', name, revision = 0 }) {
      const title = str(name).trim();
      if (!libraryManager() || !title || title.length > 100 || parent !== '' && !validFolder(parent) ||
          id != null && !validFolder(id)) return false;
      const actor = Team.uid(), ref = library().doc(id || 'f_' + DB.uid());
      try {
        return await firebase.firestore().runTransaction(async tx => {
          const snapshot = await tx.get(ref);
          if (!libraryManager() || actor !== Team.uid() || snapshot.exists !== !!id ||
              (snapshot.data()?.revision || 0) !== revision) return false;
          const change = { name: title, by: actor, at: timestamp(), revision: revision + 1 };
          if (snapshot.exists) tx.update(ref, change);
          else tx.set(ref, { ...change, parent, author: actor, createdAt: timestamp() });
          return true;
        });
      } catch { return false; }
    }
    async function linkLibraryDocument(folderId) {
      if (!libraryManager() || !validFolder(folderId)) return false;
      try {
        const snapshot = await projectFiles().where('store', '==', 'files').limit(150).get(server);
        if (!libraryManager()) return false;
        const options = snapshot.docs.map(fileMetadata).filter(Boolean).map(file =>
          ({ value: file.id, revision: file.updatedAt, label: file.title || file.id, icon: 'file' }));
        const file = await menu('Classer un fichier GED existant', options, { quality: true });
        const chosen = options.find(option => option.value === file);
        if (!chosen || !libraryManager()) return false;
        const actor = Team.uid(), ref = library().doc(folderId).collection('references').doc(file);
        return await firebase.firestore().runTransaction(async tx => {
          const [old, source] = await Promise.all([tx.get(ref), tx.get(projectFiles().doc('files__' + file))]);
          if (!libraryManager() || actor !== Team.uid() || fileMetadata(source)?.updatedAt !== chosen.revision) return false;
          if (old.exists) return old.data().fileRevision === chosen.revision;
          tx.set(ref, { file, fileRevision: chosen.revision, by: actor, at: timestamp() });
          return true;
        });
      } catch { return false; }
    }
    async function changeLibraryLink(folderId, doc, action, reason) {
      const motif = str(reason).trim();
      if (!libraryManager() || !validFolder(folderId) || !fileKey(doc?.id) || !motif || motif.length > 240 ||
          !['archive', 'restore', 'revision'].includes(action)) return false;
      const actor = Team.uid(), ref = library().doc(folderId).collection('references').doc(doc.id);
      try {
        if (action === 'revision' && Team.qualityFilesAvailable() &&
            !await Team.qualityLibraryArchive('HEAD', project.id, folderId, doc.id, doc.revision)) return false;
        return await firebase.firestore().runTransaction(async tx => {
          const [snapshot, file] = await Promise.all([tx.get(ref), tx.get(projectFiles().doc('files__' + doc.id))]);
          if (!libraryManager() || actor !== Team.uid() || !snapshot.exists) return false;
          const old = snapshot.data(), revision = old.revision || 1;
          if (revision !== doc.linkRevision) return false;
          const archived = old.archived === true;
          if (action === 'archive' && archived || action === 'restore' && !archived || action === 'revision' && archived) return false;
          const fileRevision = action === 'revision' ? fileMetadata(file)?.updatedAt : old.fileRevision;
          if (!fileRevision || action === 'revision' && (fileRevision === old.fileRevision || fileRevision !== doc.currentRevision)) return false;
          const nextArchived = action === 'archive';
          const event = { by: actor, at: timestamp(), reason: motif, fileRevision, archived: nextArchived,
            previousFileRevision: old.fileRevision, previousArchived: archived };
          tx.update(ref, { fileRevision, archived: nextArchived, revision: revision + 1, event,
            history: revision === 1 ? [] : [...old.history, old.event] });
          return true;
        });
      } catch { return false; }
    }
    async function pickLibraryDestination(title, excluded, foldersCanMoveToRoot = false) {
      const actor = Team.uid();
      let path = [];
      while (libraryManager() && Team.uid() === actor) {
        const parent = path[0] || '';
        const folders = await library().where('parent', '==', parent).limit(51).get(server);
        if (!libraryManager() || Team.uid() !== actor) return null;
        const options = folders.docs.slice(0, 50).filter(item => item.id !== excluded &&
          (!foldersCanMoveToRoot || path.length < 5)).map(item => ({ value: item.id, label: str(item.data().name), icon: 'folder' }));
        if (parent && parent !== excluded || !parent && foldersCanMoveToRoot)
          options.unshift({ value: 'choose', label: parent ? 'Utiliser ce dossier' : 'Déplacer à la racine', icon: 'check' });
        if (parent) options.unshift({ value: 'up', label: 'Dossier parent', icon: 'back' });
        if (!options.length) return null;
        const selected = await menu(title, options, { quality: true });
        if (selected === 'choose') return path;
        if (selected === 'up') path = path.slice(1);
        else if (options.some(option => option.value === selected)) path = [selected, ...path];
        else return null;
      }
      return null;
    }
    async function moveLibraryFolder(folder) {
      if (!libraryManager() || !validFolder(folder?.id)) return false;
      try {
        const actor = Team.uid(), collection = library();
        const path = await pickLibraryDestination('Déplacer le dossier et ses sous-dossiers', folder.id, true);
        if (!path || !libraryManager() || Team.uid() !== actor) return false;
        const parent = path[0] || '';
        if (parent === folder.parent) return false;
        const ref = collection.doc(folder.id);
        return await firebase.firestore().runTransaction(async tx => {
          const [currentFolder, ...ancestors] = await Promise.all([tx.get(ref), ...path.map(id => tx.get(collection.doc(id)))]);
          const current = currentFolder.data();
          if (!libraryManager() || Team.uid() !== actor || current?.revision !== folder.revision ||
              ancestors.some((item, index) => item.id === ref.id || item.data()?.parent !== (path[index + 1] || ''))) return false;
          const move = { path, previousParent: current.parent, by: actor, at: timestamp() };
          tx.update(ref, { parent, by: actor, at: timestamp(), revision: current.revision + 1, move,
            moves: current.move ? [...current.moves, current.move] : [] });
          return true;
        });
      } catch { return false; }
    }
    async function refileLibraryDocument(folderId, doc, move) {
      if (!libraryManager() || !validFolder(folderId) || !fileKey(doc?.id) || doc.archived) return false;
      try {
        const actor = Team.uid();
        const destination = (await pickLibraryDestination(move ? 'Déplacer le lien GED' : 'Copier le lien GED', ''))?.[0];
        if (!destination || destination === folderId || !libraryManager() || Team.uid() !== actor) return false;
        const targetFolder = library().doc(destination);
        const from = library().doc(folderId).collection('references').doc(doc.id);
        const to = targetFolder.collection('references').doc(doc.id);
        return await firebase.firestore().runTransaction(async tx => {
          const [oldLink, newLink, folder, file] = await Promise.all([
            tx.get(from), tx.get(to), tx.get(targetFolder), tx.get(projectFiles().doc('files__' + doc.id)),
          ]);
          if (!libraryManager() || Team.uid() !== actor || !oldLink.exists || newLink.exists || !folder.exists) return false;
          const old = oldLink.data(), revision = old.revision || 1;
          const fileRevision = fileMetadata(file)?.updatedAt;
          if (old.archived || revision !== doc.linkRevision || !fileRevision || fileRevision !== old.fileRevision) return false;
          tx.set(to, { file: doc.id, fileRevision, by: actor, at: timestamp() });
          if (move) {
            const event = { by: actor, at: timestamp(), reason: 'Déplacement vers ' + str(folder.data().name).slice(0, 100),
              fileRevision, archived: true, previousFileRevision: fileRevision, previousArchived: false };
            tx.update(from, { archived: true, revision: revision + 1, event, history: revision === 1 ? [] : [...old.history, old.event] });
          }
          return true;
        });
      } catch { return false; }
    }
    async function preserveLibraryRevision(folderId, doc) {
      if (!libraryManager() || !validFolder(folderId) || !fileKey(doc?.id) || doc.archived || !doc.available) return false;
      const saved = await Team.qualityLibraryArchive('POST', project.id, folderId, doc.id, doc.revision);
      return libraryManager() && saved?.archived === true;
    }
    async function downloadLibraryRevision(folderId, doc, revision) {
      if (!libraryAvailable() || !validFolder(folderId) || !fileKey(doc?.id)) return false;
      const blob = await Team.qualityLibraryArchive('GET', project.id, folderId, doc.id, revision);
      if (!blob || !libraryAvailable()) return false;
      await shareBlob(blob, 'Révision_' + revision + '_' + doc.title.replace(/[\\/]/g, '-'));
      return true;
    }

    async function openLibraryDocument(folderId, file) {
      if (!libraryAvailable() || !validFolder(folderId) || !fileKey(file)) return false;
      try {
        const [ref, source, local] = await Promise.all([
          library().doc(folderId).collection('references').doc(file).get(server),
          projectFiles().doc('files__' + file).get(server), DB.get('files', file),
        ]);
        const currentFile = fileMetadata(source);
        if (!libraryAvailable() || !ref.exists || ref.data().archived === true || !currentFile || ref.data().fileRevision !== currentFile.updatedAt ||
            !local?.blob || local.deleted || local.projectId !== project.id || local.updatedAt !== currentFile.updatedAt) return false;
        await openFileRecord(local, currentFile.title);
        return true;
      } catch { return false; }
    }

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
          privateAccess: Team.qualityV3(), v6: v6Enabled(), director: isDirector(),
          manageAssignments: Team.qualityV3() && Team.isAdmin(),
          links: Object.fromEntries(Object.entries(routes).map(([area, sections]) => [area, sections.filter(can)])),
          direction: engine('monespace'), teams: engine('org'), workspaces: engine('monespace'),
          ouvrageFolders: engine('docq', !!window.QualiteDocs && Team.flag('qdocs')),
          myDocuments: engine('docq'), myTasks: engine('tasks'), myTables: engine('monespace'),
          planningData: engine('planning'), spatialData: engine('localisation'),
          editStructure: canEditStructure(),
          projectModelsData: 'unavailable', fullProjectIndicators: 'unavailable',
          historical: { ferraillage: engine('reception'), beton: engine('beton'),
            decoffrage: engine('beton') },
        });
      },
      readDirection(page = 0) {
        if (!Number.isSafeInteger(page) || page < 0 || page > Math.floor(Number.MAX_SAFE_INTEGER / 10) - 1) return Promise.resolve(result('unavailable'));
        return read('monespace', () => QualityReceptions.integrationDirection(project, page, usable));
      },
      readProjectProgress() {
        if (!isDirector()) return Promise.resolve(result('denied'));
        return read('avancement', async () => {
          const source = await projectMetadata();
          if (!source) return null;
          const lots = Array.isArray(source.lots) ? source.lots.filter(lot => lot?.id && str(lot.name)) : [];
          if (!lots.length || !source.avNiveaux?.length) return [];
          const { nivs, locaux } = await avData(source);
          const levels = new Set(nivs.map(level => level.id));
          const tracked = locaux.filter(room => levels.has(room.nivId));
          if (!tracked.length) return [];
          return lots.slice(0, 6).map(lot => ({ name: lot.name, percent: avStats(tracked, lot.id).pct }));
        });
      },
      readDelegation() {
        return read('monespace', () => QualityReceptions.integrationHasDelegation(project, usable));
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
      readMandate, transferMandate, readDelegates, saveDelegate, readWorks, saveWork,
      readEvidence, readEvidenceMatrix, attachEvidence, attachEvidenceMany, reviewEvidence, openEvidence,
      readLibrary, saveLibraryFolder, moveLibraryFolder, linkLibraryDocument, changeLibraryLink, refileLibraryDocument, openLibraryDocument, preserveLibraryRevision, downloadLibraryRevision,
      readRecolementDraft, saveRecolementDraft, exportRecolementPieces, attestRecolementDraft,
      reviewServiceAvailable: () => usable() && Team.qualityReviewAvailable(),
      readLaboratory() {
        if (!v6Enabled()) return Promise.resolve(result('denied'));
        return read('labo', async () => {
          const source = await projectMetadata();
          if (!source) return null;
          const now = todayISO(), samples = Array.isArray(source.gs?.pre) ? source.gs.pre : [];
          return samples.filter(sample => typeof sample?.id === 'string').map(sample => ({
            id: sample.id, name: str(sample.ouv), laboratory: str(sample.lab), date: str(sample.date),
            concreteClass: str(sample.cl), checks: samplingChecks(sample, now),
          }));
        });
      },
      async readAdministrative(after = null) {
        if (after !== null && (typeof after !== 'string' || !after.startsWith('receptions__') || after.includes('/')))
          return result('unavailable');
        if (!v6Enabled() || !can('reception') || !can('docq')) return result('denied');
        const response = await read('reception', () => administrativeRows(after));
        return can('docq') && v6Enabled() ? response : result('denied');
      },
      async readAdministrativeRegister(includeIndividual = false) {
        const allowed = () => v6Enabled() && can('reception') &&
          (includeIndividual ? isDirector() : can('docq'));
        if (!allowed()) return result('denied');
        const response = await read('reception', async () => {
          const rows = [];
          let after = null;
          do {
            if (!usable() || !allowed()) return null;
            const batch = await administrativeRows(after);
            rows.push(...batch.rows);
            after = batch.next;
          } while (after);
          if (includeIndividual) {
            const individual = await QualityReceptions.integrationAuthorizedControls(project, () => usable() && allowed(), controlRows);
            if (!individual) return null;
            rows.push(...individual);
          }
          return rows.sort((left, right) => right.date.localeCompare(left.date));
        });
        return allowed() ? response : result('denied');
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
      exportOfficeRecolement,
      canOpenDecompte,
      openDecompte() {
        if (!canOpenDecompte()) return false;
        App.gsTab = 'dec';
        return openSection('gestion');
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
      async openOwnTechnical() {
        if (!liveSection('reception')()) return false;
        try {
          const spaces = await QualityReceptions.integrationWorkspaces(project, liveSection('reception'));
          if (!spaces?.some(space => space.self && space.zones.length) || !liveSection('reception')()) return false;
          QualityReceptions.open(project, null, { ownOnly: true });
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
      readStructure(axis, parent = '', after = null) {
        if (!validAxis(axis) || parent !== '' && !validNode(parent) || after !== null && !validNode(after))
          return Promise.resolve(result('unavailable'));
        if (!v6Enabled()) return Promise.resolve(result('denied'));
        return read('localisation', async () => {
          const collection = structure(), source = { source: 'server' };
          if (parent) {
            const selected = await collection.doc(parent).get(source);
            if (selected.data()?.axis !== axis || !structureAvailable()) return null;
          }
          let query = collection.where('axis', '==', axis).where('parent', '==', parent)
            .orderBy(firebase.firestore.FieldPath.documentId()).limit(51);
          if (after) query = query.startAfter(after);
          const snapshot = await query.get(source);
          if (!structureAvailable()) return null;
          const docs = snapshot.docs.slice(0, 50);
          return { nodes: docs.map(doc => {
            const value = doc.data();
            return { id: doc.id, name: str(value.name), kind: str(value.kind), revision: value.revision };
          }), next: snapshot.size > docs.length ? docs.at(-1).id : null };
        });
      },
      async saveStructure({ axis, parent = '', id = null, revision = 0, name, kind }) {
        const label = str(name).trim(), type = str(kind).trim();
        if (!canEditStructure() || !validAxis(axis) || parent !== '' && !validNode(parent) ||
            id !== null && !validNode(id) || !Number.isSafeInteger(revision) ||
            !label || label.length > 120 || !type || type.length > 60) return false;
        const collection = structure(), target = collection.doc(id || 'q_' + DB.uid());
        const by = Team.uid(), at = firebase.firestore.FieldValue.serverTimestamp();
        try {
          return await firebase.firestore().runTransaction(async transaction => {
            if (!canEditStructure()) return false;
            const stored = await transaction.get(target), previous = stored.data();
            if (!canEditStructure()) return false;
            const values = { name: label, kind: type, by, at, revision: revision + 1 };
            if (id) {
              if (previous?.axis !== axis || previous.parent !== parent || previous.revision !== revision) return false;
              transaction.update(target, values);
            } else {
              if (stored.exists || revision !== 0) return false;
              transaction.set(target, { ...values, axis, parent });
            }
            return true;
          });
        } catch { return false; }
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
      openDecoffrage() {
        if (!v6Enabled() || !liveSection('beton')()) return false;
        openDecof(App.project);
        return true;
      },
      libraryBooks() {
        const uid = Team.uid(), company = Team.cid(), pid = project.id;
        const live = () => usable() && can('docq') && uid === Team.uid() && company === Team.cid() && Team.lvl('files') >= 1;
        const write = () => live() && Team.lvl('files') >= 2;
        let records = new Map();
        return {
          name: project.name, key: 'st.library.' + workspaceKey, live, write,
          async load() {
            if (!live()) return [];
            const files = await DB.byProject('files', pid);
            if (!live()) return [];
            records = new Map(files.filter(f => f.role === 'doc' && f.docCat).map(f => [f.id, f]));
            return Array.from(records.values(), ({ id, name, docCat, archived, qualityPath }) => ({ id, name, docCat, archived, qualityPath }));
          },
          async store(file, qualityPath, docCat) {
            if (!write()) throw new Error('Accès indisponible');
            await DB.put('files', { projectId: pid, role: 'doc', docCat, qualityPath, archived: qualityPath.at(-1) === 'Archives',
              blob: file, mime: mimeFromName(file.name, file.type), name: file.name, by: uid });
          },
          open({ id }) {
            const file = records.get(id);
            if (live() && file) return openFileRecord(file, file.name);
          },
        };
      },
      openLibrary() {
        if (!liveSection('docq')()) return false;
        App.docView = 'type';
        App.docCat = null;
        return openSection('docq');
      },
      openDocCategory(category) {
        if (!['paq', 'proc', 'pc', 'ft', 'visa', 'labo', 'pv', 'archive'].includes(category) || !can('docq') || !usable()) return false;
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
  return Object.freeze({ create, destinations, v6Destinations: Object.freeze(routes.services), v6Enabled, isDirector });
})();
