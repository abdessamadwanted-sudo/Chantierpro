// Suivi technique nominatif de recette. La fiche consultée ne change jamais l'identité Firebase.
const QUALITY_RECEPTION_STAGING = false;
const QualityReceptions = (() => {
  const workflowLabels = {
    brouillon: 'Brouillon', soumis: 'En attente de validation', a_corriger: 'À corriger', valide: 'Validé',
  };

  function context(project) {
    if (!QUALITY_RECEPTION_STAGING || !project || App.project?.id !== project.id ||
        !Team.ready() || Team.sharedOf(project.id) || !Team.canSection('reception')) return null;
    const uid = Team.uid(), cid = Team.cid();
    if (!uid || !cid) return null;
    const ref = firebase.firestore().collection('companies').doc(cid).collection('projects').doc(project.id);
    return { uid, cid, ref };
  }

  async function scope(ctx) {
    const doc = await ctx.ref.collection('qualityReceptionScopes').doc(ctx.uid).get({ source: 'server' });
    return doc.data();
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
      return !!data && (!nodeId || assigned(data, ctx.uid, nodeId).length === 1);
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

  function open(project, member = null) {
    const ctx = context(project);
    if (!ctx) return;
    const panel = sheet('<div class="qr-panel" aria-live="polite"></div>', { title: 'Suivi technique professionnel' });
    const root = $('.qr-panel', panel.el);
    if (!root) { panel.close(); return; }

    let generation = 0, saving = false, activeScope = '', activeDay = null, kind = 'Ferraillage';
    const filters = {}, pageSizes = new Map();
    const scopeLabel = table => (table.uid === ctx.uid ? 'Mon tableau' :
      Team.members().find(m => m.uid === table.uid)?.name || 'Collaborateur') + ' · ' + table.zone;
    const reset = (message) => {
      generation++;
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
        const assignments = data ? assigned(data, ctx.uid, member?.id) : [];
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
        root.innerHTML = `<header><div><b>${esc(view)}</b><span>${esc(project.name || '')}</span></div>
          <button type="button" class="qr-refresh">Actualiser</button></header>
          ${available.length > 1 ? `<label class="qr-select">Tableau · zone<select data-qr-scope>${available.map(item =>
            `<option value="${esc(scopeKey(item.uid, item.zone))}">${esc(scopeLabel(item))}</option>`).join('')}</select></label>` : ''}
          ${tables.some(item => item.denied) ? '<p>Une affectation a changé ou n’est plus accessible.</p>' : ''}
          <div class="qr-reception"></div>`;
        const refreshButton = $('.qr-refresh', root);
        if (refreshButton) refreshButton.onclick = refresh;
        const select = $('[data-qr-scope]', root);
        if (select) {
          select.value = activeScope;
          select.onchange = () => { activeScope = select.value; activeDay = null; refresh(); };
        }
        const content = $('.qr-reception', root);
        if (!content) return;
        if (!table) { content.textContent = 'Aucun tableau dans ce périmètre.'; return; }

        const owner = table.uid === ctx.uid && Team.lvl('reception') >= 2;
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
          <div class="rec-wrap">${receptionGrid(project, day.data, { scoped: true, editable })}</div>
          ${workflowHTML(day, table, ctx.uid, actions)}`;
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
    const timer = setInterval(() => { if (!document.hidden) refresh(); }, 60_000);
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
  return { entry, canOpen, open };
})();
