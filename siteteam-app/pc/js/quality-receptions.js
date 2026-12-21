// Suivi technique nominatif. La fiche consultée ne change jamais l'identité Firebase.
const QualityReceptions = (() => {
  const workflowLabels = {
    brouillon: 'Brouillon', soumis: 'En attente de validation', a_corriger: 'À corriger', valide: 'Validé',
  };

  function context(project, section = 'reception') {
    if (!Team.qualityV3() || !project || App.project?.id !== project.id ||
        !Team.ready() || Team.sharedOf(project.id) || !Team.canSection(section)) return null;
    const uid = Team.uid(), cid = Team.cid();
    if (!uid || !cid) return null;
    const ref = firebase.firestore().collection('companies').doc(cid).collection('projects').doc(project.id);
    return { uid, cid, ref };
  }

  function scopeCollection(ctx) { return ctx.ref.collection('qualityReceptionScopes'); }

  async function scope(ctx) {
    const ref = scopeCollection(ctx), options = { source: 'server' };
    const [doc, delegates] = await Promise.all([
      ref.doc(ctx.uid).get(options),
      ref.where('reviewerUid', '==', ctx.uid).get(options),
    ]);
    const own = doc.data();
    const supervised = Object.assign(Object.create(null), own?.supervised);
    for (const delegate of delegates.docs) {
      const data = delegate.data();
      if ((data.zones.length || data.office)) supervised[delegate.id] = data;
    }
    return own || Object.keys(supervised).length ? { ...own, supervised } : null;
  }

  function glass(project) {
    return Team.qualityV3() && !!project && App.project?.id === project.id && Team.ready() &&
      !Team.sharedOf(project.id) && (Team.me()?.service === 'qualite' ||
        (Team.isAdmin() && ST.configuredServices().includes('qualite')));
  }

  function canManage(project, member) {
    const plan = Team.company()?.plan;
    return !member?.vacant && Team.qualityV3() && !!project && App.project?.id === project.id && Team.ready() &&
      Team.isAdmin() && !Team.sharedOf(project.id) && ['enterprise', 'business'].includes(plan)
      && (member?.service === 'qual' || member?.service === 'qualite' || tmRoleOf(roleOfMember(member)).s === 'qualite');
  }

  async function manage(project, member) {
    if (!canManage(project, member)) return;
    const cid = Team.cid(), actor = Team.uid();
    const ref = firebase.firestore().collection('companies').doc(cid).collection('projects').doc(project.id)
      .collection('qualityReceptionScopes');
    const members = Team.members().filter(person => (person.service || tmRoleOf(person.role).s) === 'qualite');
    const label = person => person.name || person.email || person.uid;
    try {
      const linked = await ref.where('nodeId', '==', member.id).get({ source: 'server' });
      if (linked.size > 1) throw new Error('Plusieurs comptes sont liés à cette fiche. Contactez l’administrateur de recette.');
      const current = linked.docs[0];
      const selected = current?.id || await menu('Compte à affecter', members.map(person => ({
        value: person.uid, label: label(person), icon: 'user',
      })), { quality: true });
      if (!selected) return;
      const doc = current || await ref.doc(selected).get({ source: 'server' });
      const saved = doc.data() || {};
      if (saved.nodeId && saved.nodeId !== member.id) throw new Error('Ce compte est déjà lié à une autre fiche.');
      const zones = [...new Set([...String(project.zones || '').split(/[,;\n]+/), ...(project.avZones || []), ...(saved.zones || [])]
        .map(zone => typeof zone === 'string' ? zone.trim() : String(zone?.name || '').trim())
        .filter(zone => zone && !zone.includes('/')))].sort();
      const reviewers = members.filter(person => person.uid !== selected && (person.perms?.projet >= 1 || person.perms?.reception >= 1));
      const nameOf = uid => label(Team.members().find(person => person.uid === uid) || { uid });
      const timeline = [...(saved.history || []), ...(saved.last ? [saved.last] : [])].reverse();
      const panel = sheet(`<div class="form qv-assignment">
        <p>${esc(label(members.find(person => person.uid === selected) || { uid: selected }))}</p>
        <fieldset><legend>Zones du tableau personnel</legend>
          ${zones.map(zone => `<label class="qv-check"><input type="checkbox" name="zone" value="${esc(zone)}" ${(saved.zones || []).includes(zone) ? 'checked' : ''}> ${esc(zone)}</label>`).join('') || '<p>Ajoutez d’abord les zones dans le projet.</p>'}
        </fieldset>
        <label class="qv-check"><input type="checkbox" name="office" ${saved.office ? 'checked' : ''}> Ouvrir l’espace administratif individuel</label>
        <label>Responsable délégué<select name="reviewer"><option value="">Aucun</option>${reviewers.map(person =>
          `<option value="${esc(person.uid)}">${esc(label(person))}</option>`).join('')}</select></label>
        <label class="qv-check"><input type="checkbox" name="review"> Autoriser la validation</label>
        <details><summary>Historique des affectations</summary>
          ${timeline.map(event => `<p>${esc(event.at.toDate().toLocaleString('fr-FR'))} · ${esc(nameOf(event.uid))}<br>
            ${esc(event.zones.join(', ') || 'Affectation retirée')}${event.reviewerUid ? ' · ' + esc(nameOf(event.reviewerUid)) +
            (event.review ? ' · Validation' : ' · Lecture') : ''}${event.office ? ' · Espace administratif' : ''}</p>`).join('') || '<p>Aucune modification enregistrée.</p>'}
        </details>
        <button type="button" class="btn" data-a="quality-save">Enregistrer</button>
        </div>`, { title: 'Affectation Qualité', onMount: el => el.classList.add('qv-glass-menu') });
      const reviewer = $('[name=reviewer]', panel.el), review = $('[name=review]', panel.el), save = $('[data-a=quality-save]', panel.el);
      if (!reviewer || !review || !save) return;
      reviewer.value = saved.reviewerUid || '';
      review.checked = saved.review === true;
      const updateReview = () => {
        review.disabled = !reviewers.some(person => person.uid === reviewer.value && person.perms.reception >= 3);
        if (review.disabled) review.checked = false;
      };
      reviewer.onchange = updateReview;
      updateReview();
      save.onclick = async () => {
        if (!canManage(project, member) || Team.cid() !== cid || Team.uid() !== actor) return;
        const picked = $$('[name=zone]:checked', panel.el).map(zone => zone.value);
        const office = $('[name=office]', panel.el).checked;
        const change = { zones: picked, office, nodeId: member.id, reviewerUid: picked.length || office ? reviewer.value : '',
          review: !!(picked.length && reviewer.value && review.checked) };
        save.disabled = true;
        try {
          await firebase.firestore().runTransaction(async tx => {
            const prior = (await tx.get(doc.ref)).data() || {};
            if ((prior.revision || 0) !== (saved.revision || 0)) throw new Error('Affectation modifiée. Rouvrez la fiche.');
            tx.set(doc.ref, { ...change, revision: (prior.revision || 0) + 1,
              supervised: prior.supervised || {},
              last: { ...change, uid: actor, at: firebase.firestore.FieldValue.serverTimestamp() },
              history: prior.last ? [...prior.history, prior.last] : [],
            });
          });
          panel.close();
          toast('Affectation enregistrée');
        } catch (error) {
          toast(error.code === 'permission-denied' ? 'Affectation refusée par le serveur.' : (error.message || 'Enregistrement impossible'));
        } finally { save.disabled = false; }
      };
    } catch (error) { toast(error.message || 'Affectations indisponibles'); }
  }

  function assigned(scopeData, uid, nodeId) {
    const supervised = Object.entries(scopeData.supervised || {}).filter(([subject]) => subject !== uid);
    if (nodeId) return supervised.filter(([, grant]) => grant.nodeId === nodeId);
    return [[uid, scopeData], ...supervised];
  }

  function entry(project, member) {
    if (!context(project)) return '';
    return `<button class="qr-entry" data-a="quality-receptions" hidden>${icon('check')}
      <span>${member ? 'Consulter le suivi professionnel' : 'Suivi technique professionnel'}</span>
      ${icon('chevright')}</button>`;
  }

  async function canOpen(project, nodeId) {
    const ctx = context(project);
    if (!ctx) return false;
    try {
      const data = await scope(ctx);
      if (!data || !nodeId) return !!data;
      const matches = assigned(data, ctx.uid, nodeId);
      if (matches.length !== 1) return false;
      const [uid, grant] = matches[0];
      const checks = await Promise.all((grant.zones || []).map(zone => receptionRef(ctx, uid, zone).limit(1)
        .get({ source: 'server' }).then(() => true, () => false)));
      return checks.includes(true);
    } catch {
      return false;
    }
  }

  function receptionRef(ctx, uid, zone) {
    return ctx.ref.collection('qualityReceptionMembers').doc(uid).collection('zones').doc(zone).collection('receptions');
  }

  const scopeKey = (uid, zone) => JSON.stringify([uid, zone]);

  async function read(ctx, assignments, pageSizes) {
    const tables = await Promise.all(assignments.flatMap(([uid, grant]) =>
      [...new Set(grant.zones || [])].map(async zone => {
        const rows = receptionRef(ctx, uid, zone);
        try {
          const count = pageSizes.get(scopeKey(uid, zone)) || 30;
          const docs = await rows.orderBy('date', 'desc').limit(count + 1).get({ source: 'server' });
          const days = docs.docs.slice(0, count).map(doc => ({ ref: doc.ref, data: doc.data() })).filter(day => !day.data.deleted);
          return { uid, zone, days, more: docs.size > count, review: grant.review === true };
        } catch (error) {
          if (error.code !== 'permission-denied') throw error;
          return { uid, zone, days: [], denied: true };
        }
      })));
    return tables;
  }

  function transitions(uid, actorUid, review, level, state) {
    if (uid === actorUid && level >= 2 && ['brouillon', 'a_corriger'].includes(state)) {
      return [['soumis', state === 'brouillon' ? 'Soumettre' : 'Soumettre à nouveau']];
    }
    if (uid !== actorUid && review && level >= 3 && state === 'soumis') {
      return [['valide', 'Valider'], ['a_corriger', 'Renvoyer pour correction']];
    }
    return [];
  }

  function workflowHTML(day, table, actorUid, actions) {
    const workflow = day.data.workflow;
    const state = workflow?.last?.state || 'brouillon';
    const revision = workflow?.last?.revision || 0;
    const available = transitions(table.uid, actorUid, table.review, Team.lvl('reception'), state);
    const buttons = available.filter(([next]) => next !== 'soumis' || day.data.rows.length).map(([next, label]) => {
      const index = actions.push({ ref: day.ref, revision, contentRev: day.data.contentRev || 0, next }) - 1;
      return `<button type="button" class="btn small ghost" data-qr-action="${index}">${label}</button>`;
    }).join('');
    const timeline = workflow?.last ? `<details class="qr-history"><summary>Historique de validation</summary><ol>
      ${[...workflow.history, workflow.last].map(event => {
        const actor = event.uid === actorUid ? 'Moi' : Team.members().find(member => member.uid === event.uid)?.name || event.uid;
        const date = event.at.toDate().toLocaleString('fr-FR');
        return `<li>${esc(workflowLabels[event.state])} · ${esc(actor)} · ${esc(date)}</li>`;
      }).join('')}</ol></details>` : '';
    return `<div class="qr-workflow"><b>${esc(workflowLabels[state])}</b>${buttons}</div>${timeline}`;
  }

  function requireCurrent(doc, revision, contentRev) {
    const current = doc.data();
    if (current && !current.deleted && (current.workflow?.last?.revision || 0) === revision &&
        (current.contentRev || 0) === contentRev) return current;
    const error = new Error('Le tableau a changé. Consultez sa version actuelle.');
    error.code = 'stale-reception';
    throw error;
  }

  async function applyTransition(ctx, { ref, revision, contentRev, next }) {
    await firebase.firestore().runTransaction(async tx => {
      const { workflow } = requireCurrent(await tx.get(ref), revision, contentRev);
      tx.update(ref, { workflow: {
        last: { revision: revision + 1, uid: ctx.uid, state: next, at: firebase.firestore.FieldValue.serverTimestamp() },
        history: workflow?.last ? [...workflow.history, workflow.last] : [],
      } });
    });
  }

  async function createDay(ctx, project, zone, kind) {
    const input = await formSheet('Nouveau tableau', [{ name: 'date', label: 'Date du tableau', type: 'date', value: todayISO() }], { okLabel: 'Créer' });
    if (!input?.date) return null;
    const { date } = input;
    if (date > todayISO()) { toast('Choisissez la date du jour ou une date passée.'); return null; }
    const id = date + (isBeton(kind) ? '-bet' : '-rec');
    const ref = receptionRef(ctx, ctx.uid, zone).doc(id);
    await firebase.firestore().runTransaction(async tx => {
      if (!(await tx.get(ref)).exists) tx.set(ref, { id, projectId: project.id, date, type: kind, rows: [], contentRev: 0 });
    });
    return ref.path;
  }

  async function editRow(day, zone, index) {
    const old = day.data.rows[index], kind = kindOf(day.data);
    const input = await formSheet(old ? 'Modifier la ligne' : 'Ajouter une ligne', [
      { name: 'niv', label: 'Niveau', value: old?.niv || '', list: NIVEAUX },
      { name: 'element', label: 'Ouvrage', value: old?.element || '' },
      ...(isBeton(kind) ? [{ name: 'classe', label: 'Classe béton', value: old?.classe || '', list: CLASSES }] :
        [{ name: 'avec', label: 'Réceptionné avec', value: old?.avec || '' }]),
      { name: 'status', label: 'Statut', type: 'select', value: old?.status || 'pending',
        options: statusesFor(kind).map(value => ({ value, label: stLabel(kind, value) })) },
      { name: 'obs', label: 'Observation', type: 'textarea', value: old?.obs || '' },
    ]);
    if (!input) return;
    if (!input.element) { toast('Indiquez un ouvrage.'); return; }
    const row = { ...old, id: old?.id || DB.uid(), zone, niv: input.niv, element: input.element,
      classe: input.classe ?? old?.classe ?? '', avec: input.avec ?? old?.avec ?? '', status: input.status, obs: input.obs };
    await firebase.firestore().runTransaction(async tx => {
      const revision = day.data.workflow?.last?.revision || 0, contentRev = day.data.contentRev || 0;
      const current = requireCurrent(await tx.get(day.ref), revision, contentRev);
      const rows = [...current.rows];
      rows[index] = row;
      tx.update(day.ref, { rows, contentRev: contentRev + 1, contentIndex: index });
    });
  }

  async function exportDay(project, day, verify) {
    const choice = await menu('Exporter le tableau', [
      { value: 'pdf', label: 'Exporter en PDF', icon: 'report' },
      { value: 'csv', label: 'Exporter en CSV', icon: 'grid' },
    ], { quality: true });
    if (!choice || !verify()) return;
    const fresh = (await day.ref.get({ source: 'server' })).data();
    if (!fresh || fresh.deleted || !verify()) return;
    if (choice === 'pdf') await receptionPdf(project, fresh, { tableOnly: true });
    if (choice === 'csv') await receptionCsv(project, fresh, { tableOnly: true });
  }

  function shareHistory(day) {
    const sharing = day.data.sharing;
    if (!sharing?.last) return '';
    return `<details class="qr-history"><summary>Historique du partage</summary><ol>
      ${[...sharing.history, sharing.last].map(event => {
        const recipient = Team.members().find(person => person.uid === event.uid);
        const label = event.uid ? 'Partagé avec ' + (recipient?.name || recipient?.email || event.uid) : 'Partage retiré';
        return `<li>${esc(label)} · ${esc(event.at.toDate().toLocaleString('fr-FR'))}</li>`;
      }).join('')}</ol></details>`;
  }

  async function shareDay(ctx, day, zone, project, verify) {
    const old = day.data.sharing || {};
    const members = Team.members().filter(person => person.uid !== ctx.uid
      && person.service === 'qualite' && (person.perms?.reception || 0) >= 1);
    const input = await formSheet('Partage interne du tableau', [{
      type: 'select', name: 'recipient', label: 'Collaborateur autorisé', value: old.last?.uid || '',
      options: [{ value: '', label: 'Retirer le partage' }, ...members.map(person => ({
        value: person.uid, label: person.name || person.email || person.uid,
      }))],
    }], { okLabel: 'Appliquer' });
    if (!input || !verify()) return;
    await firebase.firestore().runTransaction(async tx => {
      const fresh = (await tx.get(day.ref)).data();
      const sharing = fresh?.sharing;
      if (!fresh || fresh.deleted || (sharing?.history?.length || 0) !== (old.history?.length || 0) ||
          (sharing?.last?.uid || '') !== (old.last?.uid || '') || !verify()) throw new Error('Le partage a changé.');
      tx.update(day.ref, { sharing: {
        last: { uid: input.recipient, by: ctx.uid, at: firebase.firestore.FieldValue.serverTimestamp() },
        history: sharing ? [...sharing.history, sharing.last] : [],
      } });
    });
    if (!input.recipient || !verify()) return;
    // Référence de tableau, authentification et autorisation Firestore requises à chaque lecture.
    const reference = 'STQV1:' + encodeURIComponent(JSON.stringify([ctx.cid, project.id, ctx.uid, zone, day.ref.id]));
    const view = sheet(`<div class="form"><label>Référence du tableau<input readonly name="quality-share-ref" value="${esc(reference)}"></label>
      <button type="button" class="btn" data-copy-quality>Copier la référence</button></div>`, { title: 'Tableau partagé' });
    const copy = $('[data-copy-quality]', view.el);
    if (copy) copy.onclick = async () => {
      try { await navigator.clipboard.writeText(reference); toast('Référence copiée'); }
      catch { $('[name=quality-share-ref]', view.el)?.select(); }
    };
  }

  function sharedEntry(project) {
    return context(project) ? `<button class="btn ghost" data-a="quality-shared">${icon('team')} Ouvrir un tableau partagé</button>` : '';
  }

  async function openShared(project) {
    const ctx = context(project);
    if (!ctx) return;
    const input = await formSheet('Ouvrir un tableau partagé', [{ name: 'reference', label: 'Référence du tableau' }], { okLabel: 'Ouvrir' });
    if (!input?.reference) return;
    try {
      if (!input.reference.startsWith('STQV1:') || input.reference.length > 1800) throw new Error('Référence invalide');
      const [cid, pid, owner, zone, id] = JSON.parse(decodeURIComponent(input.reference.slice(6)));
      if (cid !== ctx.cid || pid !== project.id ||
          ![owner, zone, id].every(value => typeof value === 'string' && value.length && !value.includes('/'))) throw new Error('Référence invalide');
      const fresh = (await receptionRef(ctx, owner, zone).doc(id).get({ source: 'server' })).data();
      const same = () => {
        const active = context(project);
        return active?.cid === cid && active?.uid === ctx.uid;
      };
      if (!fresh || fresh.deleted || fresh.sharing?.last?.uid !== ctx.uid || !same() || !navigator.onLine) throw new Error('Partage indisponible');
      const panel = sheet(`<div class="qr-panel"><p>${esc(recDateLabel(fresh.date))} · ${esc(zone)}</p>
        <div class="rec-wrap">${receptionGrid(project, fresh, { scoped: true, view: typeof recViewPref === 'function' ? recViewPref(fresh) : 'detail' })}</div></div>`, { title: 'Tableau partagé · Lecture seule' });
      const close = () => panel.close();
      const onVisibility = () => { if (document.hidden) close(); };
      const interval = setInterval(async () => {
        try {
          const current = (await receptionRef(ctx, owner, zone).doc(id).get({ source: 'server' })).data();
          if (!same() || current?.sharing?.last?.uid !== ctx.uid || current.deleted) close();
        } catch { close(); }
      }, 30_000);
      const auth = firebase.auth().onAuthStateChanged(user => { if (user?.uid !== ctx.uid) close(); });
      window.addEventListener('offline', close);
      document.addEventListener('visibilitychange', onVisibility);
      panel.onClose = () => {
        clearInterval(interval);
        auth();
        window.removeEventListener('offline', close);
        document.removeEventListener('visibilitychange', onVisibility);
      };
    } catch { toast('Ce partage est indisponible avec ce compte ou dans ce projet.'); }
  }

  function referenceSource(ctx, kind) {
    return ctx.ref.collection('m').doc(kind === 'tasks' ? 'reserves' : kind).collection('r');
  }

  async function openReference(ctx, kind, target, verify) {
    if (!verify()) return;
    const source = (await referenceSource(ctx, kind).doc(kind + '__' + target).get({ source: 'server' })).data();
    if (!source || source.deleted || source.store !== kind || source.projectId !== ctx.ref.id || !verify()) {
      throw new Error('Ce document a été retiré ou n’est plus accessible.');
    }
    const local = await DB.get(kind, target);
    if (!verify()) return;
    if (!local || local.deleted || local.projectId !== source.projectId || local.updatedAt !== source.updatedAt) {
      throw new Error('Synchronisez la dernière version du projet avant d’ouvrir cette référence.');
    }
    if (kind === 'plans') return openPlanViewer(local, planCtx(() => {}));
    if (kind === 'tasks') return openTaskDetail(local);
    if (!local.blob) throw new Error('Ce fichier doit être téléchargé depuis les documents du projet.');
    return openFileRecord(local, local.name);
  }

  const dayEvidence = {
    pv: { name: 'PV du jour', icon: 'file', mime: 'application/pdf', accepts: file => file.mime === 'application/pdf' },
    photo: { name: 'Photos du jour', icon: 'camera', mime: 'image/*', accepts: file => file.mime?.startsWith('image/') },
  };

  async function references(ctx, day, editable, verify, purpose = '', openPrivate = null) {
    const links = day.ref.collection('qualityReferences');
    const data = await links.orderBy('at', 'desc').get({ source: 'server' });
    if (!verify()) return;
    const evidence = dayEvidence[purpose];
    const selected = data.docs.map((doc, index) => ({ link: doc.data(), index }))
      .filter(({ link }) => (link.purpose || '') === purpose);
    const options = await Promise.all(selected.map(async ({ link, index }) => {
      const type = evidence?.name || (link.kind === 'plans' ? 'Plan du projet' : 'Pièce du projet');
      let name = '';
      if (evidence && !link.removedAt) {
        try {
          const source = await referenceSource(ctx, 'files').doc('files__' + link.target).get({ source: 'server' });
          const file = projectRecord(source, ctx, { store: 'files' }, link.target);
          if (file?.name) name = ' · ' + file.name;
        } catch { /* La référence reste repérable sans exposer le nom d’une source indisponible. */ }
      }
      return { label: type + name + ' · ' + link.at.toDate().toLocaleDateString('fr-FR') + (link.removedAt ? ' · Retiré' : ''),
        value: index, icon: evidence?.icon || (link.kind === 'plans' ? 'layers' : 'file') };
    }));
    if (!verify()) return;
    if (openPrivate) options.unshift({ label: 'Gérer les pièces privées du jour', value: 'private', icon: 'file' });
    if (editable) options.unshift({ label: evidence ? 'Associer un fichier du projet' : 'Associer un plan ou une pièce', value: 'add', icon: 'plus' });
    if (!options.length) return toast('Aucune référence associée.');
    const choice = await menu(evidence?.name || 'Plans et pièces du tableau', options, { quality: true });
    if (!verify() || choice == null) return;
    if (choice === 'private') return openPrivate();
    if (choice === 'add') {
      const kind = evidence ? 'files' : await menu('Type de référence', [
        { value: 'plans', label: 'Plan existant du projet', icon: 'layers' },
        { value: 'files', label: 'Pièce existante du projet', icon: 'file' },
      ], { quality: true });
      if (!kind || !verify()) return;
      const records = await referenceSource(ctx, kind).where('store', '==', kind).get({ source: 'server' });
      if (!verify()) return;
      const list = records.docs.map(doc => doc.data()).filter(row => !row.deleted && row.projectId === ctx.ref.id)
        .flatMap(row => {
          let file;
          try { file = JSON.parse(row.data); } catch { return []; }
          if (evidence && !evidence.accepts(file)) return [];
          if (data.docs.some(ref => {
            const link = ref.data();
            return link.target === row.id && link.kind === kind && (link.purpose || '') === purpose && !link.removedAt;
          })) return [];
          return [{ value: row.id, label: file.name || row.id, icon: evidence?.icon || (kind === 'plans' ? 'layers' : 'file') }];
        });
      if (!list.length) return toast('Aucun élément accessible dans le projet.');
      const target = await menu('Associer un élément', list, { quality: true });
      if (!target || !verify()) return;
      await links.add({ kind, target, ...(purpose ? { purpose } : {}), by: ctx.uid, at: firebase.firestore.FieldValue.serverTimestamp() });
      toast('Référence associée');
      return;
    }
    const linkDoc = data.docs[choice], link = linkDoc.data();
    if (link.removedAt) return toast('Référence retirée le ' + link.removedAt.toDate().toLocaleDateString('fr-FR'));
    const action = await menu('Référence du tableau', [
      { label: 'Ouvrir', value: 'open', icon: 'folder' },
      ...(editable ? [{ label: 'Retirer du tableau', value: 'remove', icon: 'close' }] : []),
    ], { quality: true });
    if (!verify()) return;
    if (action === 'remove') {
      await linkDoc.ref.update({ removedAt: firebase.firestore.FieldValue.serverTimestamp(), removedBy: ctx.uid });
      toast('Référence retirée');
    }
    if (action === 'open') {
      const current = (await linkDoc.ref.get({ source: 'server' })).data();
      if (!current || current.removedAt) return toast('Référence retirée');
      return openReference(ctx, link.kind, link.target, verify);
    }
  }

  async function privateFiles(day, table, editable, verify, purpose = '') {
    const target = { projectId: day.data.projectId, owner: table.uid, zone: table.zone, dayId: day.ref.id, evidence: purpose };
    const links = day.ref.collection('qualityUploads');
    const data = await links.orderBy('at', 'desc').limit(100).get({ source: 'server' });
    if (!verify()) return;
    const evidence = dayEvidence[purpose];
    const options = data.docs.flatMap((doc, index) => {
      const file = doc.data();
      return !purpose || file.evidence === purpose ?
        [{ value: index, label: file.filename + (file.removedAt ? ' · Retirée' : ''), icon: evidence?.icon || 'file' }] : [];
    });
    if (editable) {
      options.unshift({ value: 'upload', label: 'Ajouter un fichier privé', icon: 'plus' });
      if (purpose === 'photo') options.unshift({ value: 'capture', label: 'Prendre une photo', icon: 'camera' });
    }
    if (!options.length) return toast('Aucun fichier privé.');
    const choice = await menu(evidence ? evidence.name + ' · pièces privées' : 'Pièces privées du tableau', options, { quality: true });
    if (!verify() || choice == null) return;
    if (choice === 'upload' || choice === 'capture') {
      const [file] = await pickFiles({ accept: evidence?.mime || 'application/pdf,image/*', multiple: false, capture: choice === 'capture' });
      if (!file || !verify()) return;
      await Team.qualityFileTransfer('POST', target, file);
      toast('Pièce privée ajoutée');
      return;
    }
    const file = data.docs[choice].data();
    if (file.removedAt) return toast('Pièce retirée le ' + file.removedAt.toDate().toLocaleDateString('fr-FR'));
    const action = await menu('Pièce privée', [
      { value: 'get', label: 'Télécharger', icon: 'file' },
      ...(editable ? [{ value: 'delete', label: 'Retirer la pièce', icon: 'close' }] : []),
    ], { quality: true });
    if (!verify()) return;
    if (action === 'delete' && await confirmBox('Retirer cette pièce du tableau ?', 'Retirer') && verify()) {
      await Team.qualityFileTransfer('DELETE', target, file.sref);
      toast('Pièce privée retirée');
    }
    if (action === 'get') {
      const blob = await Team.qualityFileTransfer('GET', target, file.sref);
      if (verify()) await shareBlob(blob, file.filename, { ask: false });
    }
  }

  function open(project, member = null, options = {}) {
    const ctx = context(project);
    if (!ctx) return;
    const panel = sheet('<div class="qr-panel" aria-live="polite"></div>', { title: 'Suivi technique professionnel' });
    const root = $('.qr-panel', panel.el);
    if (!root) { panel.close(); return; }

    let generation = 0, saving = false, activeScope = '', activeDay = null, kind = 'Ferraillage', custom = options.registers === true;
    const filters = {}, pageSizes = new Map(), registerViews = new Map();
    let activeRegisters = null;
    const scopeLabel = table => (table.uid === ctx.uid ? 'Mon tableau' :
      Team.members().find(m => m.uid === table.uid)?.name || 'Collaborateur') + ' · ' + table.zone;
    const reset = (message) => {
      generation++;
      activeRegisters = null;
      root.textContent = message;
    };
    const offline = () => reset('Connexion nécessaire pour vérifier le périmètre.');
    const sameContext = () => {
      const active = context(project);
      return root.isConnected && active?.cid === ctx.cid && active?.uid === ctx.uid;
    };
    const refresh = async () => {
      if (!sameContext()) { panel.close(); return; }
      if (!navigator.onLine) { offline(); return; }
      reset('Vérification des accès…');
      const request = generation;
      try {
        const data = await scope(ctx);
        const assignments = data ? assigned(data, ctx.uid, member?.id).filter(([uid]) => !options.ownOnly || uid === ctx.uid) : [];
        if (!assignments.length || (member && assignments.length !== 1)) {
          if (request === generation && sameContext()) reset('Aucun périmètre autorisé.');
          return;
        }
        const tables = await read(ctx, assignments, pageSizes);
        if (request !== generation || !sameContext() || !navigator.onLine) return;
        const view = member ? `Consultation · ${member.name || 'Collaborateur'}` : assignments.length > 1 ? 'Vue consolidée' : 'Mon tableau';
        const available = tables.filter(table => !table.denied);
        const table = available.find(item => scopeKey(item.uid, item.zone) === activeScope) || available[0];
        activeScope = table ? scopeKey(table.uid, table.zone) : '';
        const personal = !!table && table.uid === ctx.uid;
        if (!personal) custom = false;
        root.innerHTML = `<header><div><b>${esc(view)}</b><span>${esc(project.name || '')}</span></div>
          <div><button type="button" class="qr-refresh">Actualiser</button>
            ${!member ? '<button type="button" class="qr-refresh" data-a="quality-shared">Ouvrir un tableau partagé</button>' : ''}
            ${personal ? `<button type="button" class="qr-refresh" data-a="terrain-registers">${icon(custom ? 'back' : 'grid')} ${custom ? 'Retour au Suivi technique' : 'Tableaux personnalisés'}</button>` : ''}</div></header>
          ${available.length > 1 ? `<label class="qr-select">Tableau · zone<select data-qr-scope>${available.map(item =>
            `<option value="${esc(scopeKey(item.uid, item.zone))}">${esc(scopeLabel(item))}</option>`).join('')}</select></label>` : ''}
          ${tables.some(item => item.denied) ? '<p>Une affectation a changé ou n’est plus accessible.</p>' : ''}
          <div class="qr-reception"></div>`;
        const refreshButton = $('.qr-refresh', root);
        if (refreshButton) refreshButton.onclick = refresh;
        const sharedButton = $('[data-a=quality-shared]', root);
        if (sharedButton) sharedButton.onclick = () => openShared(project);
        const registerButton = $('[data-a=terrain-registers]', root);
        if (registerButton) registerButton.onclick = () => { custom = !custom; refresh(); };
        const select = $('[data-qr-scope]', root);
        if (select) {
          select.value = activeScope;
          select.onchange = () => { activeScope = select.value; activeDay = null; refresh(); };
        }
        const content = $('.qr-reception', root);
        if (!content) return;
        if (!table) { content.textContent = 'Aucun tableau dans ce périmètre.'; return; }

        const owner = personal && Team.lvl('reception') >= 2;
        if (custom) {
          const viewState = registerViews.get(activeScope) || { id: '' };
          registerViews.set(activeScope, viewState);
          const registers = receptionRef(ctx, ctx.uid, table.zone).parent.collection('registers');
          activeRegisters = registers;
          content.classList.add('qv-office', 'qv-glass-menu');
          if (options.registers) content.classList.add('qv3');
          content.innerHTML = `<b>Zone · ${esc(table.zone)}</b><div data-office-registers></div>`;
          const host = $('[data-office-registers]', content);
          await renderRegisters(host, project, ctx, registers, owner, viewState,
            () => request === generation && sameContext() && navigator.onLine && !document.hidden, refresh);
          return;
        }
        const day = table.days.find(item => item.ref.path === activeDay);
        const perform = async task => {
          if (saving || !sameContext() || !navigator.onLine) return;
          saving = true;
          try { await task(); }
          catch (error) {
            if (sameContext()) toast(error.code === 'stale-reception' ? error.message : 'Action refusée ou connexion indisponible.');
          } finally {
            saving = false;
            if (!document.hidden && sameContext()) refresh();
          }
        };
        if (!day) {
          await renderReceptions(content, kind, {
            project, filters, days: table.days.map(item => ({ ...item.data, id: item.ref.path })),
            switchKind: next => { kind = next; refresh(); },
            open: row => { activeDay = row.id; refresh(); },
            create: owner ? currentKind => perform(async () => { activeDay = await createDay(ctx, project, table.zone, currentKind); }) : null,
          });
          if (table.more && request === generation && sameContext()) {
            const more = document.createElement('button');
            more.className = 'btn ghost';
            more.textContent = 'Charger les journées précédentes';
            more.onclick = () => {
              pageSizes.set(activeScope, (pageSizes.get(activeScope) || 30) + 30);
              refresh();
            };
            content.appendChild(more);
          }
          return;
        }

        const editable = owner && ['brouillon', 'a_corriger'].includes(day.data.workflow?.last?.state || 'brouillon');
        const actions = [];
        content.innerHTML = `<button type="button" class="btn ghost" data-qr-back>${icon('back')} Tableaux</button>
          <h4>${esc(recTitle(kindOf(day.data)))} · ${esc(recDateLabel(day.data.date))}</h4>
          <div class="rec-wrap">${receptionGrid(project, day.data, { scoped: true, editable, view: typeof recViewPref === 'function' ? recViewPref(day.data) : 'detail' })}</div>
          ${workflowHTML(day, table, ctx.uid, actions)}
          <button type="button" class="btn small ghost" data-a="quality-references">${icon('file')} Plans et pièces</button>
          ${Team.lvl('files') >= 1 ? Object.entries(dayEvidence).map(([key, item]) =>
            `<button type="button" class="btn small ghost" data-day-evidence="${key}">${icon(item.icon)} ${item.name}</button>`).join('') : ''}
          ${Team.qualityFilesAvailable() && Team.lvl('files') >= 1 ? '<button type="button" class="btn small ghost" data-a="quality-private-files">Pièces privées</button>' : ''}
          ${owner ? '<div class="qr-workflow"><button type="button" class="btn small ghost" data-a="quality-export">Exporter</button>'
            + '<button type="button" class="btn small ghost" data-a="quality-share">Partager en interne</button></div>'
            + shareHistory(day) : ''}`;
        const online = () => navigator.onLine && sameContext();
        const linked = $('[data-a=quality-references]', content);
        if (linked) linked.onclick = () => perform(() => references(ctx, day, owner, online));
        $$('[data-day-evidence]', content).forEach(button => {
          const purpose = button.dataset.dayEvidence;
          const privateAction = Team.qualityFilesAvailable() ? () =>
            privateFiles(day, table, editable && Team.lvl('files') >= 2, online, purpose) : null;
          button.onclick = () => perform(() => references(ctx, day, editable, online, purpose, privateAction));
        });
        const privateButton = $('[data-a=quality-private-files]', content);
        if (privateButton) privateButton.onclick = () => perform(() => privateFiles(day, table, editable && Team.lvl('files') >= 2, online));
        const exportButton = $('[data-a=quality-export]', content);
        if (exportButton) exportButton.onclick = () => perform(() => exportDay(project, day, online));
        const shareButton = $('[data-a=quality-share]', content);
        if (shareButton) shareButton.onclick = () => perform(() => shareDay(ctx, day, table.zone, project, online));
        const back = $('[data-qr-back]', content);
        if (back) back.onclick = () => { activeDay = null; refresh(); };
        if (editable) {
          const add = $('[data-a=add]', content);
          if (add) add.onclick = () => perform(() => editRow(day, table.zone, day.data.rows.length));
          $$('tr[data-i]', content).forEach(row => { row.onclick = () => perform(() => editRow(day, table.zone, Number(row.dataset.i))); });
        }
        $$('[data-qr-action]', root).forEach(button => {
          button.disabled = saving;
          button.onclick = () => perform(() => applyTransition(ctx, actions[Number(button.dataset.qrAction)]));
        });
      } catch {
        if (request === generation && sameContext()) reset('Suivi indisponible. Vérifiez la connexion et les droits du projet.');
      }
    };

    // Ne conserver aucune réception dans IndexedDB ou dans la sauvegarde de l'application.
    const stopAuth = firebase.auth().onAuthStateChanged(user => { if (user?.uid !== ctx.uid) panel.close(); });
    const visibility = () => { if (document.hidden) reset('Vérification des accès…'); else refresh(); };
    const timer = setInterval(async () => {
      if (document.hidden) return;
      const registers = activeRegisters;
      if (!registers || !sameContext() || !navigator.onLine) { refresh(); return; }
      try { await registers.limit(1).get({ source: 'server' }); }
      catch { if (sameContext() && activeRegisters === registers) reset('Tableaux indisponibles. Vérifiez les droits du projet.'); }
    }, 60_000);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('offline', offline);
    window.addEventListener('online', refresh);
    panel.onClose = () => {
      generation++;
      stopAuth();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('offline', offline);
      window.removeEventListener('online', refresh);
    };
    refresh();
  }
  const officeTools = [
    { tab: 'documents', label: 'GED', icon: 'folder', store: 'files', section: 'docq', mod: 'files' },
    { tab: 'tasks', label: 'Tâches', icon: 'tasks', store: 'tasks', section: 'tasks', mod: 'reserves' },
  ];
  const officeRefs = (ctx, uid, tool) => ctx.ref.collection('qualityOffice').doc(uid).collection('modules')
    .doc(tool.mod).collection('references');
  const officeModules = () => officeTools.filter(tool => Team.canSection(tool.section) && sectionOn(tool.section));

  async function officeScope(ctx, nodeId) {
    const data = await scope(ctx);
    if (!data) return null;
    const grants = assigned(data, ctx.uid, nodeId).filter(([uid, grant]) => grant.office === true && (nodeId || uid === ctx.uid));
    return grants.length === 1 ? grants[0] : null;
  }

  async function bindOffice(root, project, member) {
    const button = $('[data-a=quality-office]', root), ctx = context(project, 'monespace');
    if (!button || !ctx) return;
    try {
      if (!await officeScope(ctx, member?.id) || !button.isConnected) return;
      button.hidden = false;
      button.onclick = () => openOffice(project, ctx, member);
    } catch { /* Les droits ne peuvent pas être confirmés. */ }
  }

  function officeEntry(project, member) {
    return context(project, 'monespace') ? `<button type="button" class="qr-entry" data-a="quality-office" hidden>
      ${icon('folder')}<span>${member ? 'Consulter l’espace administratif' : 'Mon espace administratif'}</span>${icon('chevright')}</button>` : '';
  }

  async function pickOfficeItem(ctx, tool, current, title, exclude = new Set()) {
    const base = referenceSource(ctx, tool.store).where('store', '==', tool.store).limit(100);
    const next = Symbol('suite');
    let cursor = null;
    while (current()) {
      const records = await (cursor ? base.startAfter(cursor) : base).get({ source: 'server' });
      if (!current()) return null;
      const options = records.docs.flatMap(doc => {
        const id = doc.data().id, record = projectRecord(doc, ctx, tool, id);
        return !record || exclude.has(id) ? [] : [{ value: id, label: record.title || record.name || id, icon: tool.icon }];
      });
      if (records.size === 100) options.push({ value: next, label: 'Éléments suivants', icon: 'chevright' });
      if (!options.length) { toast('Aucun élément synchronisé à rattacher.'); return null; }
      const target = await menu(title, options, { quality: true });
      if (target !== next) return target;
      cursor = records.docs.at(-1);
    }
    return null;
  }

  async function assignOfficeTask(project, member) {
    if (!canManage(project, member) || !Team.canSection('tasks') || !sectionOn('tasks') || Team.lvl('reserves') < 2) return;
    const ctx = context(project, 'tasks');
    if (!ctx) return;
    const current = () => canManage(project, member) && Team.cid() === ctx.cid && Team.uid() === ctx.uid;
    try {
      const linked = await scopeCollection(ctx).where('nodeId', '==', member.id).get({ source: 'server' });
      if (!current()) return;
      if (linked.size !== 1 || linked.docs[0].data().office !== true) return toast('Ouvrez d’abord le bureau de ce collaborateur.');
      const uid = linked.docs[0].id, tool = officeTools.find(item => item.store === 'tasks');
      const target = await pickOfficeItem(ctx, tool, current, 'Affecter à ' + member.name);
      if (!target || !current()) return;
      await officeRefs(ctx, uid, tool).doc(target).set({ by: ctx.uid, at: firebase.firestore.FieldValue.serverTimestamp() });
      toast('Tâche affectée au bureau');
    } catch (error) { if (current()) toast(error.code === 'permission-denied' ? 'Affectation refusée ou déjà enregistrée.' : 'Tâche indisponible.'); }
  }

  function projectRecord(snapshot, ctx, tool, id) {
    const record = snapshot.data();
    if (!record || record.deleted || record.store !== tool.store || record.id !== id || record.projectId !== ctx.ref.id) return null;
    try { return JSON.parse(record.data); } catch { return null; }
  }

  const officeRegisters = (ctx, uid) => ctx.ref.collection('qualityOffice').doc(uid).collection('registers');

  async function buildRegister(project, valid) {
    const form = await formSheet('Nouveau tableau individuel', [{ name: 'name', label: 'Nom du tableau' }],
      { okLabel: 'Définir les colonnes', quality: true });
    if (!form?.name || !valid()) return null;
    const columns = [];
    while (valid()) {
      const field = await SuivisPerso.colForm(null, new Set(columns.map(item => item.id)), true);
      if (!field || !valid()) return null;
      columns.push(field);
      const next = await menu('Colonnes du tableau', [
        { label: 'Enregistrer le tableau', value: 'save', icon: 'check' },
        ...(columns.length < 16 ? [{ label: 'Ajouter une colonne', value: 'next', icon: 'plus' }] : []),
      ], { quality: true });
      if (!valid() || !next) return null;
      if (next === 'save') {
        const ctx = SuivisPerso.ctxOf(project);
        return DocumentStudio.modele({ id: 's_' + DB.uid(), nom: form.name, ...ctx,
          serviceId: 'qualite', categorie: 'suivi', champs: columns });
      }
    }
    return null;
  }

  async function editRegister(model, valid) {
    const choice = await menu('Modifier le tableau', [
      { value: 'name', label: 'Renommer le tableau', icon: 'edit' },
      ...(model.champs.length < 16 ? [{ value: 'add', label: 'Ajouter une colonne', icon: 'plus' }] : []),
      ...(model.champs.length > 1 ? [{ value: 'order', label: 'Réorganiser les colonnes', icon: 'layers' }] : []),
      ...model.champs.map((field, index) => ({ value: index, label: 'Renommer la colonne « ' + field.libelle + ' »', icon: 'edit' })),
    ], { quality: true });
    if (choice == null || !valid()) return null;
    const updated = { ...model, champs: [...model.champs], version: model.version + 1 };
    if (choice === 'add') {
      const field = await SuivisPerso.colForm(null, new Set(model.champs.map(column => column.id)), true, true);
      if (!field || !valid()) return null;
      updated.champs.push(field);
    } else if (choice === 'order') {
      const from = await menu('Colonne à déplacer', model.champs.map((field, index) =>
        ({ value: index, label: field.libelle, icon: 'grid' })), { quality: true });
      if (from == null || !valid()) return null;
      const to = await menu('Nouvelle position', model.champs.map((_, index) =>
        ({ value: index, label: 'Position ' + (index + 1), icon: 'grid' })), { quality: true });
      if (to == null || to === from || !valid()) return null;
      updated.champs.splice(to, 0, ...updated.champs.splice(from, 1));
    } else {
      const value = choice === 'name' ? model.nom : model.champs[choice].libelle;
      const form = await formSheet(choice === 'name' ? 'Renommer le tableau' : 'Renommer la colonne',
        [{ name: 'name', label: 'Nouveau nom', value }], { quality: true });
      if (!form?.name || !valid()) return null;
      if (choice === 'name') updated.nom = form.name;
      else updated.champs[choice] = { ...model.champs[choice], libelle: form.name };
    }
    return DocumentStudio.modele(updated);
  }

  async function renderRegisters(root, project, ctx, registers, owner, view, current, refresh) {
    const snap = await registers.orderBy('at', 'desc').limit(100).get({ source: 'server' });
    if (!current()) return;
    const list = snap.docs.flatMap(doc => {
      try {
        const saved = doc.data(), parsed = JSON.parse(saved.schema);
        return [{ ...DocumentStudio.modele({ ...parsed, ...SuivisPerso.ctxOf(project), id: doc.id }), rev: saved.rev || 1 }];
      } catch { return []; }
    });
    const model = list.find(entry => entry.id === view.id);
    const rows = model ? registers.doc(model.id).collection('rows') : null;
    const page = rows ? await rows.orderBy('day', 'desc').limit(100).get({ source: 'server' }) : null;
    if (!current()) return;
    const data = (page?.docs || []).flatMap(doc => {
      try {
        const row = doc.data();
        const values = DocumentStudio.remplir(model, JSON.parse(row.values), SuivisPerso.ctxOf(project)).valeurs;
        return [{ id: doc.id, jour: row.day, valeurs: values, rev: row.rev }];
      } catch { return []; }
    });
    const vertical = view.orientation === 'vertical';
    const textValue = value => esc(typeof value === 'boolean' ? (value ? 'Oui' : 'Non') : value ?? '');
    const rowActions = row => `<button class="btn ghost small" data-reg-row="${esc(row.id)}">Modifier</button>
      <button class="btn ghost small" data-reg-copy="${esc(row.id)}">Copier la ligne</button>`;
    const verticalTable = model && `<table class="rec"><thead><tr><th scope="col">Champs</th>
      ${data.map(row => `<th scope="col">${esc(fmtDate(row.jour))}</th>`).join('')}</tr></thead><tbody>
      ${model.champs.map(field => `<tr><th scope="row">${esc(field.libelle)}</th>
        ${data.map(row => `<td>${textValue(row.valeurs[field.id])}</td>`).join('')}</tr>`).join('')}
      ${owner ? `<tr><th scope="row">Actions</th>${data.map(row => `<td>${rowActions(row)}</td>`).join('')}</tr>` : ''}</tbody></table>`;
    root.innerHTML = `<label>Tableau<select data-reg-select><option value="">Choisir un tableau</option>
      ${list.map(item => `<option value="${esc(item.id)}">${esc(item.nom)}</option>`).join('')}</select></label>
      ${owner ? `<div class="qv-office-nav"><button class="btn small" data-reg-new>${icon('plus')} Créer un tableau</button>
        ${model ? '<button class="btn ghost small" data-reg-edit>Modifier le tableau</button><button class="btn ghost small" data-reg-row="">Ajouter une ligne</button>' : ''}</div>` : ''}
      ${model ? `<div class="q-actions qv-office-nav">
        <button class="q-back btn ghost small" data-reg-orient="horizontal">Horizontal</button>
        <button class="q-back btn ghost small" data-reg-orient="vertical">Vertical</button>
      </div><details><summary>Dimensions d’affichage</summary><div class="q-actions">
        <label>Largeur des colonnes<input data-reg-size="column" type="range" min="90" max="320" value="${view.column || 110}"></label>
        <label>Hauteur des lignes<input data-reg-size="row" type="range" min="28" max="100" value="${view.row || 36}"></label>
      </div></details>` : ''}
      ${model && data.length ? `<div class="qv-office-nav">
        ${!vertical ? '<label>Filtrer les lignes<input type="search" data-reg-filter></label><button class="btn ghost small" data-reg-sort>Trier par date</button>' : ''}
        ${owner ? '<button class="btn ghost small" data-reg-export>Exporter le registre</button>' : ''}
      </div>` : ''}
      ${model ? `<div class="rec-wrap q-table-wrap">${vertical ? verticalTable : `<table class="rec"><thead><tr><th scope="col">Date</th>
        ${model.champs.map(field => `<th scope="col">${esc(field.libelle)}</th>`).join('')}
        ${owner ? '<th scope="col">Actions</th>' : ''}</tr></thead><tbody>
        ${data.map(row => `<tr><td>${esc(fmtDate(row.jour))}</td>${model.champs.map(field => {
          const value = row.valeurs[field.id];
          return `<td>${esc(typeof value === 'boolean' ? (value ? 'Oui' : 'Non') : (value ?? ''))}</td>`;
        }).join('')}${owner ? `<td><button class="btn ghost small" data-reg-row="${esc(row.id)}">Modifier</button> <button class="btn ghost small" data-reg-copy="${esc(row.id)}">Copier la ligne</button></td>` : ''}</tr>`).join('')}
      </tbody></table>`}</div>${data.length ? '' : '<p>Aucune ligne enregistrée.</p>'}` : ''}`;
    $$('[data-reg-orient]', root).forEach(control => {
      const orientation = control.dataset.regOrient;
      control.setAttribute('aria-pressed', String(orientation === (vertical ? 'vertical' : 'horizontal')));
      control.onclick = () => { view.orientation = orientation; refresh(); };
    });
    const size = () => {
      const table = $('.rec', root);
      if (!table) return;
      for (const cell of table.querySelectorAll('th, td')) {
        cell.style.minWidth = (view.column || 110) + 'px';
        cell.style.height = (view.row || 36) + 'px';
      }
    };
    $$('[data-reg-size]', root).forEach(control => control.oninput = () => {
      view[control.dataset.regSize] = control.valueAsNumber;
      size();
    });
    size();
    const select = $('[data-reg-select]', root);
    select.value = model?.id || '';
    select.onchange = () => { view.id = select.value; refresh(); };
    const create = $('[data-reg-new]', root);
    if (create) create.onclick = async () => {
      try {
        const next = await buildRegister(project, current);
        if (!next || !current()) return;
        await registers.doc(next.id).set({ schema: JSON.stringify(next), rev: 1, by: ctx.uid, at: firebase.firestore.FieldValue.serverTimestamp() });
        view.id = next.id;
        await refresh();
      } catch (error) { if (current()) toast(error.message || 'Tableau indisponible.'); }
    };
    const edit = $('[data-reg-edit]', root);
    if (edit) edit.onclick = async () => {
      try {
        const updated = await editRegister(model, current);
        if (!updated || !current()) return;
        const ref = registers.doc(model.id);
        await firebase.firestore().runTransaction(async tx => {
          const stored = await tx.get(ref);
          if (!stored.exists || (stored.data().rev || 1) !== model.rev) throw new Error('Tableau modifié ailleurs. Rechargez-le.');
          tx.update(ref, { schema: JSON.stringify(updated), rev: model.rev + 1, by: ctx.uid, at: firebase.firestore.FieldValue.serverTimestamp() });
        });
        await refresh();
      } catch (error) { if (current()) toast(error.message || 'Tableau indisponible.'); }
    };
    const body = $('tbody', root), filter = $('[data-reg-filter]', root), sort = $('[data-reg-sort]', root);
    if (filter) filter.oninput = () => {
      const query = filter.value.trim().toLocaleLowerCase('fr');
      for (const row of body.rows) row.hidden = ![...row.cells].slice(0, model.champs.length + 1)
        .some(cell => cell.textContent.toLocaleLowerCase('fr').includes(query));
    };
    if (sort) {
      let ascending = false;
      const lines = [...body.rows];
      sort.onclick = () => {
        ascending = !ascending;
        body.append(...(ascending ? lines.slice().reverse() : lines));
        sort.textContent = ascending ? 'Date croissante' : 'Date décroissante';
      };
    }
    const doExport = $('[data-reg-export]', root);
    if (doExport) doExport.onclick = async () => {
      try {
        if (!current()) return;
        const format = await menu('Exporter le registre', [
          { value: 'pdf', label: 'PDF', icon: 'report' }, { value: 'xlsx', label: 'Excel', icon: 'grid' },
        ], { quality: true });
        if (!format || !current()) return;
        const [latest, latestRows] = await Promise.all([
          registers.doc(model.id).get({ source: 'server' }),
          rows.orderBy('day', 'desc').limit(100).get({ source: 'server' }),
        ]);
        if (!current() || !latest.exists || latest.data().rev !== model.rev ||
            latestRows.size !== page.size || latestRows.docs.some((doc, index) =>
              doc.id !== page.docs[index].id || doc.data().rev !== page.docs[index].data().rev)) {
          if (current()) toast('Le registre a changé. Actualisez avant d’exporter.');
          return;
        }
        const title = model.nom;
        const headers = ['Date', ...model.champs.map(field => field.libelle)];
        const lines = data.map(row => [row.jour, ...model.champs.map(field => {
          const value = row.valeurs[field.id];
          return typeof value === 'boolean' ? (value ? 'Oui' : 'Non') : value ?? '';
        })]);
        const note = 'Les 100 dernières lignes au maximum';
        let blob;
        if (format === 'xlsx') {
          blob = await xlsxBlob([{ name: 'Registre', rows: [[note], headers, ...lines], title: true, head: 1 }]);
        } else {
          await loadScript('vendor/jspdf.umd.min.js');
          if (!current()) return;
          const report = newDoc(title, project);
          report.text(note);
          for (const line of lines) {
            report.need(18);
            report.text(line[0], { bold: true });
            line.slice(1).forEach((value, index) => report.text(headers[index + 1] + ' : ' + value));
          }
          report.finish();
          blob = report.doc.output('blob');
        }
        if (current()) await shareBlob(blob, safeName(title) + '.' + format, { ask: false });
      } catch (error) { if (current()) toast(error.message || 'Export indisponible.'); }
    };
    $$('[data-reg-row], [data-reg-copy]', root).forEach(button => button.onclick = async () => {
      if (!current()) return;
      const copied = data.find(row => row.id === button.dataset.regCopy);
      const existing = data.find(row => row.id === button.dataset.regRow);
      const initial = copied ? { ...copied, id: 'd_' + DB.uid() } : existing;
      await SuivisPerso.ligneForm(project, model, initial, { persist: async row => {
        if (!current()) throw new Error('Ce tableau doit être rouvert pour confirmer les droits.');
        const ref = rows.doc(row.id);
        await firebase.firestore().runTransaction(async tx => {
          const [stored, latestModel] = await Promise.all([tx.get(ref), tx.get(registers.doc(model.id))]);
          if (!latestModel.exists || (latestModel.data().rev || 1) !== model.rev) throw new Error('Tableau modifié ailleurs. Rechargez-le.');
          if ((stored.exists ? stored.data().rev : 0) !== (existing?.rev || 0)) throw new Error('Ligne modifiée ailleurs. Rechargez le tableau.');
          tx.set(ref, { values: JSON.stringify(row.valeurs), day: row.jour, rev: (existing?.rev || 0) + 1,
            by: ctx.uid, at: firebase.firestore.FieldValue.serverTimestamp() });
        });
      } });
      if (current()) refresh();
    });
  }

  function officeRows(entries, tool, owner, agenda) {
    if (!entries.length) return '<p>Aucune référence dans cette vue.</p>';
    const row = ({ id, record }) => `<div class="qv-office-row">
      ${icon(tool.icon)}<div class="grow"><b>${esc(record?.title || record?.name || 'Référence indisponible')}</b>
      <small>${esc(record?.due ? fmtDate(record.due) : record?.archived ? 'Archivé' : record?.rubrique || '')}</small></div>
      ${record && (tool.store === 'files' || owner && Team.lvl('reserves') >= 2) ? `<button class="btn small ghost" data-office-open="${esc(id)}">Ouvrir</button>` : ''}
      ${owner && !agenda ? `<button class="iconbtn" aria-label="Retirer la référence" data-office-remove="${esc(id)}">${icon('close')}</button>` : ''}
    </div>`;
    if (tool.store !== 'files') return entries.map(row).join('');
    const folders = new Map();
    for (const entry of entries) {
      const path = entry.record?.qPath;
      const folder = Array.isArray(path) && path.length > 1 ? path.slice(1).join(' / ') : 'Sans dossier';
      if (!folders.has(folder)) folders.set(folder, []);
      folders.get(folder).push(entry);
    }
    return [...folders].map(([folder, matches]) => `<details class="qv-office-folder" open>
      <summary>${icon('folder')}<span>${esc(folder)}</span>${icon('chevdown')}</summary>
      <div class="qv-office-list">${matches.map(row).join('')}</div></details>`).join('');
  }

  async function readOfficeModule(ctx, uid, tool, limit, sources = new Map()) {
    const refs = await officeRefs(ctx, uid, tool).orderBy('at', 'desc').limit(limit + 1).get({ source: 'server' });
    const entries = await Promise.all(refs.docs.slice(0, limit).map(async ref => {
      const key = tool.store + '__' + ref.id;
      if (!sources.has(key)) {
        sources.set(key, referenceSource(ctx, tool.store).doc(key).get({ source: 'server' })
          .then(snapshot => projectRecord(snapshot, ctx, tool, ref.id)));
      }
      return { id: ref.id, record: await sources.get(key) };
    }));
    return { ...tool, entries, more: refs.size > limit };
  }

  function supervisionEntry(project) {
    return context(project, 'monespace') ? `<button type="button" class="qr-entry" data-a="quality-overview" hidden>
      ${icon('grid')}<span>Supervision Qualité</span>${icon('chevright')}</button>` : '';
  }

  async function bindSupervision(root, project) {
    const button = $('[data-a=quality-overview]', root), ctx = context(project, 'monespace');
    if (!button || !ctx) return;
    try {
      const grant = await scope(ctx);
      if (!button.isConnected || !Object.values(grant?.supervised || {}).some(item => item.nodeId && (item.zones?.length || item.office))) return;
      button.hidden = false;
      button.onclick = () => openSupervision(project, ctx);
    } catch { /* La supervision reste masquée sans confirmation du serveur. */ }
  }

  async function exportSupervisionAgenda(project, schedule, format, current) {
    const note = 'Échéances consolidées · références accessibles de la page';
    const name = 'Echeances_Qualite_' + safeName(project.name || 'Projet');
    if (format === 'xlsx') {
      const rows = [['Échéance', 'Tâche', 'Collaborateurs', 'État'], ...schedule.map(({ task, people }) =>
        [task.due, task.title || 'Tâche', [...people].join(', '), isLate(task) ? 'En retard' : 'Ouverte'])];
      const blob = await xlsxBlob([{ name: 'Échéances', rows: [[note], ...rows], title: true, head: 1, widths: [14, 36, 34, 14] }]);
      if (current()) await shareBlob(blob, name + '.xlsx');
      return;
    }
    await loadScript('vendor/jspdf.umd.min.js');
    if (!current()) return;
    const report = newDoc('Échéances Qualité', project);
    report.text(note, { bold: true, size: 12 });
    for (const { task, people } of schedule) {
      report.need(15);
      report.text(fmtDate(task.due) + ' · ' + (task.title || 'Tâche'), { bold: true });
      report.text([...people].join(', ') + (isLate(task) ? ' · En retard' : ''), { indent: 3 });
    }
    report.finish();
    if (current()) await shareBlob(report.doc.output('blob'), name + '.pdf', { ask: false });
  }

  async function supervisionPage(ctx, selected) {
    const recentZones = selected.map(([uid, grant]) => [uid, { ...grant, zones: (grant.zones || []).slice(0, 5) }]);
    const reception = Team.canSection('reception') && sectionOn('reception');
    const limits = new Map(recentZones.flatMap(([uid, grant]) => (grant.zones || []).map(zone => [scopeKey(uid, zone), 7])));
    const modules = officeModules(), sources = new Map();
    const safe = async operation => {
      try { return await operation(); } catch (error) {
        if (error.code !== 'permission-denied') throw error;
        return null;
      }
    };
    const [terrain, offices] = await Promise.all([
      reception ? read(ctx, recentZones, limits) : [],
      Promise.all(selected.map(async ([uid, grant]) => {
        if (!grant.office) return { modules: [], registry: false, incomplete: false };
        const [items, registry] = await Promise.all([
          Promise.all(modules.map(tool => safe(() => readOfficeModule(ctx, uid, tool, 20, sources)))),
          safe(() => officeRegisters(ctx, uid).limit(1).get({ source: 'server' })),
        ]);
        return { modules: items.filter(Boolean), registry: !!registry, incomplete: items.includes(null) };
      })),
    ]);
    return { terrain, offices };
  }

  function openSupervision(project, ctx) {
    const panel = sheet('<div class="qv-office qv-supervision" aria-live="polite"></div>', { title: 'Supervision Qualité' });
    panel.el.classList.add('qv-glass-menu');
    const root = $('.qv-supervision', panel.el);
    let round = 0, page = 0, view = 'summary';
    let revalidate = null;
    const pageSize = 10;
    const active = () => {
      const session = context(project, 'monespace');
      return root.isConnected && !document.hidden && navigator.onLine && session?.uid === ctx.uid && session.cid === ctx.cid;
    };
    const clear = () => {
      round++;
      revalidate = null;
      root.textContent = 'Connexion nécessaire pour vérifier les délégations.';
    };

    async function refresh(exportFormat, retry = true) {
      if (!active()) { clear(); return; }
      const request = ++round, current = () => active() && request === round;
      revalidate = null;
      root.textContent = 'Vérification des délégations…';
      try {
        const scopeData = await scope(ctx);
        if (!current()) return;
        const delegations = Object.entries(scopeData?.supervised || {}).filter(([, grant]) => grant.nodeId);
        const start = Math.min(page * pageSize, Math.max(0, Math.ceil(delegations.length / pageSize) - 1) * pageSize);
        page = start / pageSize;
        const selected = delegations.slice(start, start + pageSize);
        const { terrain, offices } = await supervisionPage(ctx, selected);
        if (!current()) return;
        const cards = selected.flatMap(([uid, grant], index) => {
          const zones = terrain.filter(zone => zone.uid === uid && !zone.denied);
          const { modules: office, registry } = offices[index];
          if (!zones.length && !office.length && !registry) return [];
          const days = zones.flatMap(zone => zone.days);
          const documents = office.find(tool => tool.store === 'files')?.entries.filter(entry => entry.record);
          const tasks = office.find(tool => tool.store === 'tasks')?.entries.filter(entry => entry.record);
          const name = Team.members().find(member => member.uid === uid)?.name ||
            (project.team || []).find(person => person.id === grant.nodeId)?.name || 'Collaborateur';
          return [{ name, nodeId: grant.nodeId, zones, hasOffice: office.length > 0 || registry, days, documents, tasks }];
        });
        // Les contrôles périodiques revalident les chemins visibles sans relire leurs contenus.
        const checks = [
          ...terrain.filter(zone => !zone.denied).map(zone =>
            receptionRef(ctx, zone.uid, zone.zone)),
          ...selected.flatMap(([uid], index) => {
            const office = offices[index];
            return [...office.modules.map(tool => officeRefs(ctx, uid, tool)),
              ...(office.registry ? [officeRegisters(ctx, uid)] : [])];
          }),
        ];
        revalidate = async () => {
          try {
            await Promise.all(checks.map(ref => ref.limit(1).get({ source: 'server' })));
          } catch {
            if (current()) refresh();
          }
        };
        const docs = new Set(cards.flatMap(card => (card.documents || []).map(entry => entry.id)));
        const late = new Set(cards.flatMap(card => (card.tasks || []).filter(entry => isLate(entry.record)).map(entry => entry.id)));
        const submitted = days => days.filter(day => day.data.workflow?.last?.state === 'soumis').length;
        const agenda = new Map();
        for (const card of cards) for (const entry of card.tasks || []) {
          const task = entry.record;
          if (!/^\d{4}-\d{2}-\d{2}$/.test(task.due || '') || isLifted(task)) continue;
          if (!agenda.has(entry.id)) agenda.set(entry.id, { task, people: new Set() });
          agenda.get(entry.id).people.add(card.name);
        }
        const schedule = [...agenda.values()].sort((a, b) => a.task.due.localeCompare(b.task.due));
        root.innerHTML = `<div class="qv-office-hero"><b>${esc(project.name || 'Projet')}</b>
          <span>Délégations du projet · ${delegations.length ? start + 1 : 0}–${start + selected.length} sur ${delegations.length}</span></div>
          <div class="qv-office-nav" aria-label="Vues de supervision">
            <button class="btn ghost small" data-supervision-view="summary" aria-pressed="${view === 'summary'}">${icon('grid')} Synthèse</button>
            <button class="btn ghost small" data-supervision-view="agenda" aria-pressed="${view === 'agenda'}">${icon('calendar')} Échéances consolidées</button>
          </div>
          ${view === 'summary' ? `<div class="qv-office-kpi">
            <div>${icon('check')}<b data-supervision-submitted>${cards.reduce((sum, card) => sum + submitted(card.days), 0)}</b><small>Journées soumises</small></div>
            <div>${icon('folder')}<b>${docs.size}</b><small>Documents distincts</small></div>
            <div>${icon('calendar')}<b>${late.size}</b><small>Tâches distinctes en retard</small></div>
          </div>
          <small>Indicateurs de la page, sur 5 zones par collaborateur, les 7 derniers tableaux de chaque zone et les 20 dernières références par module. Les modules accessibles figurent sur chaque fiche.</small>
          <div class="qv-office-list">${cards.map((card, i) => `<div class="qv-office-row" data-supervision-person>
            <div class="grow"><b>${esc(card.name)}</b>
            ${card.zones.length ? `<small>${esc(card.zones.map(zone => zone.zone).join(', '))} · ${submitted(card.days)} journée(s) soumise(s)</small>` : ''}
            ${card.documents ? `<small>${card.documents.length} document(s) référencé(s)</small>` : ''}
            ${card.tasks ? `<small>${card.tasks.filter(task => isLate(task.record)).length} tâche(s) en retard</small>` : ''}</div>
            ${card.zones.length ? `<button class="btn ghost small" data-supervision-terrain="${i}">${icon('check')} Terrain</button>` : ''}
            ${card.hasOffice ? `<button class="btn ghost small" data-supervision-office="${i}">${icon('folder')} Bureau</button>` : ''}
          </div>`).join('') || '<p>Aucune délégation accessible sur cette page.</p>'}</div>` :
          `<div class="qv-office-list">${schedule.map(({ task, people }) => `<div class="qv-office-row">
            ${icon('calendar')}<div class="grow"><b>${esc(task.title || 'Tâche')}</b>
              <small>${esc(fmtDate(task.due))} · ${esc([...people].join(', '))}${isLate(task) ? ' · En retard' : ''}</small></div>
            </div>`).join('') || '<p>Aucune tâche ouverte avec échéance sur cette page.</p>'}</div>
            <small>Échéances des dernières références de tâches accessibles pour les collaborateurs affichés.</small>
            ${schedule.length ? '<div class="qv-office-nav"><button class="btn ghost small" data-supervision-export="pdf">Exporter en PDF</button><button class="btn ghost small" data-supervision-export="xlsx">Exporter en Excel</button></div>' : ''}`}
          <div class="qv-office-nav">
            ${page ? '<button class="btn ghost small" data-supervision-page="-1">Précédents</button>' : ''}
            <button class="btn ghost small" data-supervision-refresh>Actualiser la supervision</button>
            ${start + pageSize < delegations.length ? '<button class="btn ghost small" data-supervision-page="1">Suivants</button>' : ''}
          </div>`;
        $$('[data-supervision-view]', root).forEach(button => button.onclick = () => { view = button.dataset.supervisionView; refresh(); });
        $$('[data-supervision-page]', root).forEach(button => button.onclick = () => { page += Number(button.dataset.supervisionPage); refresh(); });
        ($('[data-supervision-refresh]', root) || {}).onclick = refresh;
        for (const [action, launch] of [
          ['terrain', person => open(project, person)], ['office', person => openOffice(project, ctx, person)],
        ]) {
          $$('[data-supervision-' + action + ']', root).forEach(button => button.onclick = () => {
            if (!current()) return;
            const card = cards[Number(button.getAttribute('data-supervision-' + action))];
            launch({ id: card.nodeId, name: card.name });
          });
        }
        $$('[data-supervision-export]', root).forEach(button => button.onclick = () => refresh(button.dataset.supervisionExport));
        if ((exportFormat === 'pdf' || exportFormat === 'xlsx') && schedule.length) {
          await exportSupervisionAgenda(project, schedule, exportFormat, current);
        }
      } catch (error) {
        if (!current()) return;
        if (retry && error.code === 'unavailable') {
          setTimeout(() => { if (current()) refresh(exportFormat, false); }, 700);
          return;
        }
        root.innerHTML = '<p>Supervision indisponible. Vérifiez la connexion et les délégations.</p>'
          + '<button class="btn ghost small" data-supervision-retry>Réessayer</button>';
        ($('[data-supervision-retry]', root) || {}).onclick = () => refresh();
      }
    }

    const visibility = () => { if (document.hidden) clear(); else refresh(); };
    window.addEventListener('offline', clear);
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', visibility);
    const stopAuth = firebase.auth().onAuthStateChanged(user => { if (user?.uid !== ctx.uid) panel.close(); });
    const timer = setInterval(() => { if (active()) revalidate?.(); else clear(); }, 30_000);
    panel.onClose = () => {
      round++;
      clearInterval(timer);
      stopAuth();
      window.removeEventListener('offline', clear);
      window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', visibility);
    };
    refresh();
  }

  async function openOffice(project, ctx, member, initialTab = 'home') {
    const panel = sheet('<div class="qv-office" aria-live="polite"></div>', { title: member ? member.name : 'Espace administratif individuel' });
    panel.el.classList.add('qv-glass-menu');
    const root = $('.qv-office', panel.el);
    if (initialTab === 'registers') root.classList.add('qv3');
    let tab = initialTab, filter = 'all', round = 0;
    const register = { id: '' };
    const limitByModule = { files: 100, reserves: 100 };
    const active = () => root.isConnected && !document.hidden && navigator.onLine &&
      Team.cid() === ctx.cid && Team.uid() === ctx.uid && !!context(project, 'monespace');
    const clear = () => { round++; root.textContent = 'Connexion nécessaire pour vérifier l’accès.'; };
    const change = () => { if (active()) refresh(); else clear(); };
    const checkedRef = async (uid, tool, id) => {
      if (!active() || !(await officeRefs(ctx, uid, tool).doc(id).get({ source: 'server' })).exists || !active()) {
        throw new Error('Cette référence n’est plus accessible.');
      }
    };

    async function refresh() {
      if (!active()) { clear(); return; }
      const request = ++round;
      const current = () => active() && request === round;
      try {
        const grant = await officeScope(ctx, member?.id);
        if (!current()) return;
        if (!grant) { root.textContent = 'Aucun espace administratif autorisé.'; return; }
        const [uid] = grant, owner = uid === ctx.uid, tools = officeModules();
        const collections = await Promise.all(tools.map(tool => readOfficeModule(ctx, uid, tool, limitByModule[tool.mod])));
        if (!current()) return;
        const documents = collections.find(tool => tool.tab === 'documents'), tasks = collections.find(tool => tool.tab === 'tasks');
        const nav = [['home', 'Synthèse', 'grid'], ...collections.map(t => [t.tab, t.label, t.icon]), ...(tasks ? [['agenda', 'Échéances', 'calendar']] : []), ['registers', 'Tableaux', 'grid']];
        if (!nav.some(item => item[0] === tab)) tab = 'home';
        const tool = collections.find(t => t.tab === tab) || (tab === 'agenda' ? tasks : null);
        const available = tool?.entries || [];
        const dated = task => /^\d{4}-\d{2}-\d{2}$/.test(task.record?.due || '');
        const upcoming = (tasks?.entries || []).filter(dated).sort((a, b) => a.record.due.localeCompare(b.record.due));
        const pending = (tasks?.entries || []).filter(entry => entry.record && !isLifted(entry.record));
        const overdue = pending.filter(entry => isLate(entry.record));
        const currentEntries = tab === 'agenda' ? upcoming : available.filter(item =>
          tab !== 'documents' || !item.record || filter === 'all' || !!item.record.archived === (filter === 'archive'));
        const projectTools = owner ? [['docq', 'Documentation du projet', 'folder'], ['tasks', 'Tâches du projet', 'tasks'], ['planning', 'Planning du projet', 'gantt']]
          .filter(([section]) => Team.canSection(section) && sectionOn(section)) : [];
        const header = nav.map(([id, label, svg]) => `<button class="btn small ghost" data-office-tab="${id}"
          aria-pressed="${id === tab}"><i aria-hidden="true">${icon(svg)}</i> ${label}</button>`).join('');
        root.innerHTML = `<div class="qv-office-hero"><b>${esc(project.name || 'Projet')}</b>
          <span>${esc(owner ? 'Mon espace administratif' : 'Consultation déléguée')}</span></div>
          <div class="qv-office-nav" aria-label="Sections de l’espace">${header}</div>
          ${tab === 'registers' ? '<div data-office-registers></div>' : tab === 'home' ? `<div class="qv-office-kpi">
            ${documents ? `<div>${icon('folder')}<b>${documents.entries.filter(x => x.record).length}</b><small>Documents référencés</small></div>` : ''}
            ${tasks ? `<div>${icon('tasks')}<b>${pending.length}</b><small>Tâches à traiter</small></div>
            <div>${icon('calendar')}<b>${upcoming.length}</b><small>Tâches avec échéance · ${overdue.length} en retard</small></div>` : ''}
          </div><div class="qv-office-nav">${projectTools.map(([section, label, svg]) =>
          `<button class="btn small ghost" data-office-project="${section}">${icon(svg)} ${label}</button>`).join('')}</div>` : `
          ${tab === 'documents' ? '<label>Afficher<select data-office-filter><option value="all">Tous les documents</option><option value="active">Documents actifs</option><option value="archive">Archives</option></select></label>' : ''}
          ${owner && tab !== 'agenda' ? `<button class="btn small" data-office-add>${icon('plus')} Rattacher ${tab === 'documents' ? 'un document' : 'une tâche'}</button>` : ''}
          <div class="qv-office-list">${officeRows(currentEntries, tool, owner, tab === 'agenda')}</div>
          ${tool.more ? '<button class="btn ghost small" data-office-more>Charger les références précédentes</button>' : ''}`}`;
        $$('[data-office-project]', root).forEach(button => button.onclick = () => {
          const section = button.dataset.officeProject;
          if (!current() || !sectionOn(section) || !Team.canSection(section)) return;
          panel.close();
          App.section = section;
          renderSection();
        });
        $$('[data-office-tab]', root).forEach(button => button.onclick = () => { tab = button.dataset.officeTab; refresh(); });
        const registerRoot = $('[data-office-registers]', root);
        if (registerRoot) { await renderRegisters(registerRoot, project, ctx, officeRegisters(ctx, uid), owner, register, current, refresh); return; }
        const more = $('[data-office-more]', root);
        if (more) more.onclick = () => { limitByModule[tool.mod] += 100; refresh(); };
        const picker = $('[data-office-filter]', root);
        if (picker) {
          picker.value = filter;
          picker.onchange = () => { filter = picker.value; refresh(); };
        }
        const attempt = action => async () => {
          try { if (current()) await action(); } catch (error) {
            if (current()) toast(error.code === 'permission-denied' ? 'Accès refusé par le serveur.' : error.message || 'Action indisponible.');
          }
        };
        const add = $('[data-office-add]', root);
        if (add) add.onclick = attempt(async () => {
          const id = await pickOfficeItem(ctx, tool, current, 'Rattacher depuis le projet', new Set(available.map(entry => entry.id)));
          if (!id || !current()) return;
          await officeRefs(ctx, uid, tool).doc(id).set({ by: ctx.uid, at: firebase.firestore.FieldValue.serverTimestamp() });
          await refresh();
        });
        $$('[data-office-remove]', root).forEach(button => button.onclick = attempt(async () => {
          if (!await confirmBox('Retirer ce lien de l’espace administratif ?', 'Retirer') || !current()) return;
          await officeRefs(ctx, uid, tool).doc(button.dataset.officeRemove).delete();
          await refresh();
        }));
        $$('[data-office-open]', root).forEach(button => button.onclick = attempt(async () => {
          const id = button.dataset.officeOpen;
          await checkedRef(uid, tool, id);
          await openReference(ctx, tool.store, id, current);
          if (current() && tool.store === 'tasks') refresh();
        }));
      } catch {
        if (current()) root.textContent = 'Accès administratif indisponible ou révoqué.';
      }
    }

    window.addEventListener('offline', clear);
    window.addEventListener('online', change);
    document.addEventListener('visibilitychange', change);
    const interval = setInterval(async () => {
      if (!active()) { clear(); return; }
      try {
        const grant = await officeScope(ctx, member?.id);
        if (!grant) { clear(); return; }
        const [uid] = grant;
        await Promise.all([...officeModules().map(tool => officeRefs(ctx, uid, tool).limit(1).get({ source: 'server' })),
          officeRegisters(ctx, uid).limit(1).get({ source: 'server' })]);
      } catch { clear(); }
    }, 30_000);
    panel.onClose = () => {
      round++;
      clearInterval(interval);
      window.removeEventListener('offline', clear);
      window.removeEventListener('online', change);
      document.removeEventListener('visibilitychange', change);
    };
    await refresh();
  }

  // Projections nominatives. Les lecteurs historiques gardent la responsabilité des chemins et des règles.
  async function integrationWorkspaces(project, current) {
    const ctx = context(project, 'monespace');
    if (!ctx) return null;
    const grants = await scope(ctx);
    if (!grants || !current()) return [];
    const tools = officeModules();
    const assignments = assigned(grants, ctx.uid);
    const workspaces = await Promise.all(assignments.map(async ([uid, grant]) => {
      const self = uid === ctx.uid;
      if (!self && !grant.nodeId) return null;
      const terrain = Team.canSection('reception') && sectionOn('reception')
        ? await read(ctx, [[uid, grant]], new Map((grant.zones || []).map(zone => [scopeKey(uid, zone), 1])))
        : [];
      if (!current()) return null;
      const canRead = async (ref) => {
        try { await ref.limit(1).get({ source: 'server' }); return true; }
        catch (error) { if (error.code !== 'permission-denied') throw error; return false; }
      };
      const [documents, tasks, tables] = grant.office === true ? await Promise.all([
        ...['files', 'tasks'].map(store => {
          const tool = tools.find(item => item.store === store);
          return !!tool && canRead(officeRefs(ctx, uid, tool));
        }),
        canRead(officeRegisters(ctx, uid)),
      ]) : [false, false, false];
      const zones = terrain.filter(zone => !zone.denied).map(zone => zone.zone);
      return zones.length || documents || tasks || tables ? {
        self, nodeId: grant.nodeId || null, zones, office: { documents, tasks, tables },
      } : null;
    }));
    const latest = await scope(ctx);
    if (!current() || assignments.some(([uid, grant]) =>
      !sameIntegrationGrant(grant, uid === ctx.uid ? latest : latest?.supervised?.[uid]))) return null;
    return workspaces.filter(Boolean);
  }

  function sameIntegrationGrant(grant, latest) {
    return !!latest && latest.nodeId === grant.nodeId && latest.office === grant.office &&
      JSON.stringify(latest.zones) === JSON.stringify(grant.zones);
  }

  async function integrationOpenOffice(project, member, current, tab) {
    const ctx = context(project, 'monespace');
    if (!ctx || !await officeScope(ctx, member?.id) || !current()) return false;
    await openOffice(project, ctx, member, tab);
    return true;
  }

  const integrationReference = (entry, project) => entry.record?.id === entry.id &&
    entry.record.projectId === project.id && !entry.record.deleted;

  async function integrationOfficeGrant(ctx, nodeId) {
    const own = await officeScope(ctx);
    if (!nodeId || own?.[1].nodeId === nodeId) return own;
    return officeScope(ctx, nodeId);
  }

  async function integrationDocument(project, id, nodeId, current) {
    const ctx = context(project, 'docq'), tool = officeModules().find(item => item.store === 'files');
    if (!ctx || !tool) return false;
    const grant = await integrationOfficeGrant(ctx, nodeId);
    if (!grant || !current() || !(await officeRefs(ctx, grant[0], tool).doc(id).get({ source: 'server' })).exists || !current()) return false;
    await openReference(ctx, tool.store, id, current);
    return true;
  }

  async function integrationPickDocument(project, current) {
    const ctx = context(project, 'docq'), tool = officeModules().find(item => item.store === 'files');
    if (!ctx || !tool || !await officeScope(ctx) || !current()) return null;
    const id = await pickOfficeItem(ctx, tool, current, 'Rattacher un document du projet');
    if (!id || !current()) return null;
    const ref = officeRefs(ctx, ctx.uid, tool).doc(id);
    if (!(await ref.get({ source: 'server' })).exists) {
      if (!current()) return null;
      await ref.set({ by: ctx.uid, at: firebase.firestore.FieldValue.serverTimestamp() });
    }
    return current() ? id : null;
  }

  async function integrationOffice(project, kind, current, nodeId, metadata = false) {
    const tool = officeModules().find(item => item.store === kind);
    const ctx = tool && context(project, 'monespace');
    if (!ctx) return null;
    const own = await integrationOfficeGrant(ctx, nodeId);
    if (!own || !current()) return null;
    const module = await readOfficeModule(ctx, own[0], tool, 20);
    const latest = await integrationOfficeGrant(ctx, nodeId);
    if (!current() || !latest || !sameIntegrationGrant(own[1], latest[1]) ||
        !officeModules().some(item => item.store === kind)) return null;
    const text = value => typeof value === 'string' ? value : '';
    const entries = module.entries.filter(entry => integrationReference(entry, project)).map(({ id, record }) => kind === 'files' ?
      { id, title: text(record.name), folders: Array.isArray(record.qPath) ? record.qPath.slice(1).filter(x => typeof x === 'string') : [],
        ...(metadata ? { ouvrage: text(record.partId), zone: text(record.zone), niveau: text(record.niv || record.level),
          lot: text(record.lotId || record.lot), periode: text(record.docDate).slice(0, 7),
          nature: text(record.rubrique || record.docCat) } : {}) } :
      { id, title: text(record.title), due: text(record.due),
        state: isLifted(record) ? 'closed' : isLate(record) ? 'overdue' : 'open' });
    return { entries, hasMore: module.more };
  }

  async function integrationTables(project, current) {
    const ctx = context(project, 'monespace');
    if (!ctx) return null;
    const own = await officeScope(ctx);
    if (!own || !current()) return null;
    const snap = await officeRegisters(ctx, ctx.uid).orderBy('at', 'desc').limit(21).get({ source: 'server' });
    const latest = await officeScope(ctx);
    if (!current() || !latest || !sameIntegrationGrant(own[1], latest[1])) return null;
    const entries = snap.docs.slice(0, 20).flatMap(doc => {
      try {
        const data = DocumentStudio.modele({ ...JSON.parse(doc.data().schema), ...SuivisPerso.ctxOf(project), id: doc.id });
        return [{ id: doc.id, title: data.nom, columns: data.champs.map(field => field.libelle) }];
      } catch { return []; }
    });
    return { entries, hasMore: snap.size > 20 };
  }

  // Registre transversal : mêmes journées que les bureaux, lues sous l'identité courante.
  async function integrationAuthorizedControls(project, current, projectRows) {
    const ctx = context(project);
    if (!ctx) return null;
    const grants = await scope(ctx);
    if (!grants || !current()) return [];
    const scoped = assigned(grants, ctx.uid).filter(([, grant]) => grant.zones?.length);
    const output = [];
    const size = 40;
    for (const [uid, grant] of scoped) {
      const collaborator = Team.members().find(member => member.uid === uid)?.name || '';
      for (const zone of new Set(grant.zones)) {
        let last = null, complete = false, rows = [];
        while (!complete) {
          if (!current()) return null;
          try {
            let query = receptionRef(ctx, uid, zone).orderBy(firebase.firestore.FieldPath.documentId()).limit(size);
            if (last) query = query.startAfter(last);
            const documents = await query.get({ source: 'server' });
            for (const doc of documents.docs) {
              const day = doc.data();
              if (day.projectId === project.id && day.id === doc.id && !day.deleted && Array.isArray(day.rows))
                rows.push(...projectRows(day, { zone, collaborator }));
            }
            last = documents.docs.at(-1)?.id;
            complete = documents.size < size;
          } catch (error) {
            if (error.code !== 'permission-denied') throw error;
            rows = [];
            break;
          }
        }
        output.push(...rows);
      }
    }
    const latest = await scope(ctx);
    if (!current() || scoped.some(([uid, grant]) =>
      !sameIntegrationGrant(grant, uid === ctx.uid ? latest : latest?.supervised?.[uid]))) return null;
    return output;
  }

  async function integrationDirection(project, page, current) {
    const ctx = context(project, 'monespace');
    if (!ctx) return null;
    const grants = await scope(ctx);
    if (!current()) return null;
    const delegations = Object.entries(grants?.supervised || {}).filter(([uid, grant]) =>
      uid !== ctx.uid && grant.nodeId && (grant.zones?.length || grant.office === true));
    const selected = delegations.slice(page * 10, page * 10 + 10);
    if (!selected.length) return { coverage: null, metrics: null, page, hasMore: false };
    const { terrain, offices } = await supervisionPage(ctx, selected);
    if (!current()) return null;
    const accessible = terrain.filter(zone => !zone.denied);
    const documents = offices.flatMap(office => office.modules.filter(tool => tool.store === 'files'));
    const tasks = offices.flatMap(office => office.modules.filter(tool => tool.store === 'tasks'));
    // Revalider les délégations après les lectures, avant de restituer les agrégats.
    const after = await scope(ctx);
    if (selected.some(([uid, grant]) => !sameIntegrationGrant(grant, after?.supervised?.[uid]))) return null;
    return {
      page, hasMore: (page + 1) * 10 < delegations.length,
      coverage: { membersPerPage: 10, zonesPerMember: 5, daysPerZone: 7, referencesPerModule: 20,
        limited: delegations.length > 10 || selected.some(([, grant]) => grant.zones?.length > 5) ||
          terrain.some(zone => zone.denied || zone.more) || offices.some(office =>
            office.incomplete || office.modules.some(tool => tool.more)) },
      metrics: {
        submittedDays: accessible.length ? accessible.reduce((sum, zone) => sum + zone.days
          .filter(day => day.data.workflow?.last?.state === 'soumis').length, 0) : null,
        referencedDocuments: documents.length ? new Set(documents.flatMap(tool => tool.entries
          .filter(entry => integrationReference(entry, project)).map(entry => entry.id))).size : null,
        overdueTasks: tasks.length ? new Set(tasks.flatMap(tool => tool.entries
          .filter(entry => integrationReference(entry, project) && isLate(entry.record)).map(entry => entry.id))).size : null,
      },
    };
  }

  async function integrationHasDelegation(project, current) {
    const ctx = context(project, 'monespace');
    if (!ctx) return null;
    const grants = await scope(ctx);
    if (!current()) return null;
    return Object.entries(grants?.supervised || {}).some(([uid, grant]) =>
      uid !== ctx.uid && !!grant.nodeId && (!!grant.zones?.length || grant.office === true));
  }

  return { entry, sharedEntry, openShared, canOpen, glass, canManage, manage, open, officeEntry, bindOffice, assignOfficeTask, supervisionEntry, bindSupervision, integrationWorkspaces, integrationAuthorizedControls, integrationDirection, integrationHasDelegation, integrationOffice, integrationTables, integrationOpenOffice, integrationPickDocument, integrationDocument };

})();
