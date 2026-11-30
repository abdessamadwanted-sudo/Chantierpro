// Suivi technique nominatif de recette. La fiche consultée ne change jamais l'identité Firebase.
const QUALITY_RECEPTION_STAGING = false;
const QualityReceptions = (() => {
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
          return { uid, zone, days: docs.docs.map(doc => doc.data()).filter(day => !day.deleted) };
        } catch (error) {
          if (error.code !== 'permission-denied') throw error;
          return { uid, zone, days: [], denied: true };
        }
      })));
    return tables;
  }

  function section({ uid, zone, days }, actorUid) {
    const member = uid === actorUid ? 'Mon périmètre' : Team.members().find(m => m.uid === uid)?.name || 'Collaborateur';
    return `<details class="qr-zone" open><summary>${icon('layers')} ${esc(zone)} · ${esc(member)}${icon('chevdown')}</summary>
      ${days.map(day => `<section><h4>${esc(recTitle(kindOf(day)))} · ${esc(recDateLabel(day.date))}</h4>
        <ul>${(day.rows || []).map(row => `<li><b>${esc(row.element || 'Ouvrage')}</b><small>${esc([row.niv, stLabel(kindOf(day), row.status)].filter(Boolean).join(' · '))}</small></li>`).join('')}</ul>
      </section>`).join('')}</details>`;
  }

  function open(project, member = null) {
    const ctx = context(project);
    if (!ctx) return;
    const panel = sheet('<div class="qr-panel" aria-live="polite"></div>', { title: 'Suivi technique professionnel' });
    const root = $('.qr-panel', panel.el);
    if (!root) { panel.close(); return; }

    let generation = 0;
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
        root.innerHTML = `<header><b>${esc(view)}</b><span>${esc(project.name || '')} · Lecture seule</span></header>
          ${tables.some(table => table.denied) ? '<p>Une affectation a changé ou n’est plus accessible.</p>' : ''}
          ${tables.filter(table => table.days.length).map(table => section(table, ctx.uid)).join('') || '<p>Aucune réception affectée.</p>'}`;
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
