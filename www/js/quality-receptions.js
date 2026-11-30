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

  async function read(ctx, assignments) {
    const members = ctx.ref.collection('qualityReceptionMembers');
    const tables = await Promise.all(assignments.flatMap(([uid, grant]) =>
      [...new Set(grant.zones || [])].map(async zone => {
        const rows = members.doc(uid).collection('zones').doc(zone).collection('receptions');
        try {
          const docs = await rows.orderBy('date', 'desc').limit(30).get({ source: 'server' });
          const days = docs.docs.map(doc => ({ ref: doc.ref, data: doc.data() })).filter(day => !day.data.deleted);
          return { uid, zone, days, review: grant.review === true };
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
    const buttons = transitions(table.uid, actorUid, table.review, Team.lvl('reception'), state).map(([next, label]) => {
      const index = actions.push({ ref: day.ref, revision, next }) - 1;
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

  function section(table, actorUid, actions) {
    const { uid, zone, days } = table;
    const member = uid === actorUid ? 'Mon périmètre' : Team.members().find(m => m.uid === uid)?.name || 'Collaborateur';
    return `<details class="qr-zone" open><summary>${icon('layers')} ${esc(zone)} · ${esc(member)}${icon('chevdown')}</summary>
      ${days.map(day => {
        const { date, rows } = day.data, kind = kindOf(day.data);
        return `<section><h4>${esc(recTitle(kind))} · ${esc(recDateLabel(date))}</h4>
          <ul>${(rows || []).map(row => `<li><b>${esc(row.element || 'Ouvrage')}</b><small>${esc([row.niv, stLabel(kind, row.status)].filter(Boolean).join(' · '))}</small></li>`).join('')}</ul>
          ${workflowHTML(day, table, actorUid, actions)}</section>`;
      }).join('')}</details>`;
  }

  async function applyTransition(ctx, { ref, revision, next }) {
    await firebase.firestore().runTransaction(async tx => {
      const doc = await tx.get(ref);
      const workflow = doc.data()?.workflow;
      if (!doc.exists || (workflow?.last?.revision || 0) !== revision) {
        const conflict = new Error('La réception a changé. Consultez son état actuel.');
        conflict.code = 'stale-reception';
        throw conflict;
      }
      tx.update(ref, { workflow: {
        last: { revision: revision + 1, uid: ctx.uid, state: next, at: firebase.firestore.FieldValue.serverTimestamp() },
        history: workflow?.last ? [...workflow.history, workflow.last] : [],
      } });
    });
  }

  function open(project, member = null) {
    const ctx = context(project);
    if (!ctx) return;
    const panel = sheet('<div class="qr-panel" aria-live="polite"></div>', { title: 'Suivi technique professionnel' });
    const root = $('.qr-panel', panel.el);
    if (!root) { panel.close(); return; }

    let generation = 0, saving = false;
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
        const tables = await read(ctx, assignments);
        if (request !== generation || !sameContext() || !navigator.onLine) return;
        const view = member ? `Consultation · ${member.name || 'Collaborateur'}` : assignments.length > 1 ? 'Vue consolidée' : 'Mon périmètre';
        const actions = [];
        root.innerHTML = `<header><div><b>${esc(view)}</b><span>${esc(project.name || '')}</span></div>
          <button type="button" class="qr-refresh">Actualiser</button></header>
          ${tables.some(table => table.denied) ? '<p>Une affectation a changé ou n’est plus accessible.</p>' : ''}
          ${tables.filter(table => table.days.length).map(table => section(table, ctx.uid, actions)).join('') || '<p>Aucune réception affectée.</p>'}`;
        const refreshButton = $('.qr-refresh', root);
        if (refreshButton) refreshButton.onclick = refresh;
        $$('[data-qr-action]', root).forEach(button => {
          button.disabled = saving;
          button.onclick = async () => {
            if (saving || !sameContext() || !navigator.onLine) return;
            saving = true;
            $$('[data-qr-action]', root).forEach(action => { action.disabled = true; });
            try {
              await applyTransition(ctx, actions[Number(button.dataset.qrAction)]);
            } catch (error) {
              if (sameContext()) toast(error.code === 'stale-reception' ? error.message : 'Action refusée ou connexion indisponible.');
            } finally {
              saving = false;
              if (!document.hidden && sameContext()) refresh();
            }
          };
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
