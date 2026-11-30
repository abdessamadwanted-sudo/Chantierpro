'use strict';

const $ = selector => document.querySelector(selector);
const escapeText = value => String(value).replace(/[&<>"']/g, letter =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[letter]);

const nav = [
  ['dashboard', '◈', 'Accueil'], ['team', '⌘', 'Équipe'], ['terrain', '▦', 'Terrain'],
  ['files', '▤', 'Documents'], ['plans', '◇', 'Plans'], ['reports', '▥', 'Tableaux'],
  ['connect', '◉', 'Connect'], ['admin', '⚙', 'Super Admin'], ['context', '↔', 'Espaces'],
  ['access', '→', 'Accès'],
];
const iconPaths = {
  dashboard: 'M3 11 12 3l9 8v9h-6v-5H9v5H3z', team: 'M9 3h6v5H9zM3 16h6v5H3zM15 16h6v5h-6zM12 8v4M6 16v-4h12v4',
  terrain: 'M5 4h14v17H5zM8 9l2 2 5-5M8 16h8', files: 'M3 6h7l2 3h9v11H3z',
  plans: 'M4 4h16v16H4zM12 4v16M4 12h8M12 15h8', reports: 'M4 4v16h16M8 15v-4M12 15V7M16 15V9',
  connect: 'M3 6h12v12H3zM15 10l6-3v10l-6-3', admin: 'M4 6h16M4 12h16M4 18h16M8 4v4M15 10v4M11 16v4',
  context: 'M3 8h17l-4-4M21 16H4l4 4', access: 'M4 12h13m-5-5 5 5-5 5M20 4v16',
};
const iconFor = id => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${iconPaths[id]}"/></svg>`;
const roles = {
  director: ['Directeur Qualité', 'Couverture des contrôles', '91 %', 'Dossiers critiques', '3', 'team,terrain,reports'],
  chief: ['Chef Qualité', 'PV à valider', '8', 'Affectations du jour', '12', 'team,terrain,plans'],
  engineer: ['Ingénieur Qualité', 'Indices à revoir', '4', 'Actions correctives', '6', 'plans,terrain,reports'],
  tech: ['Technicien', 'Contrôles assignés', '5', 'Brouillons hors ligne', '2', 'terrain,plans'],
  document: ['Document Controller', 'Documents à diffuser', '9', 'Indices à classer', '3', 'files,plans,reports'],
  admin: ['Administratif', 'Invitations en attente', '4', 'Échéances à suivre', '7', 'team,files,reports'],
};
const initialPeople = [
  { name: 'Camille Atlas', title: 'Directeur Qualité', pole: 'Direction', manager: '', role: 'director' },
  { name: 'Samir Cèdre', title: 'Chef Qualité', pole: 'Chantier', manager: 'Camille Atlas', role: 'chief' },
  { name: 'Noor Rivage', title: 'Ingénieur Qualité', pole: 'Chantier', manager: 'Samir Cèdre', role: 'engineer' },
  { name: 'Yanis Dune', title: 'Technicien', pole: 'Chantier', manager: 'Samir Cèdre', role: 'tech' },
  { name: 'Lina Quartz', title: 'Document Controller', pole: 'Administratif', manager: 'Camille Atlas', role: 'document' },
  { name: 'Maya Horizon', title: 'Administratif', pole: 'Administratif', manager: 'Camille Atlas', role: 'admin' },
];
const packs = {
  Basic: 'Espace personnel permanent',
  Pro: 'Outils avancés pour son activité',
  Business: 'Équipe et projets partagés',
  Enterprise: 'Organisation et services configurables',
};
const records = [
  { name: 'PV ferraillage · Voile B12', zone: 'Nord', state: 'À valider', tone: 'pending' },
  { name: 'Contrôle coffrage · Niveau R+1', zone: 'Sud', state: 'Attribué', tone: '' },
  { name: 'Action corrective · Lot béton', zone: 'Nord', state: 'En retard', tone: 'late' },
];
const documents = [
  { name: 'Plan qualité chantier', detail: 'Procédures · Révision 03', folder: 'Procédures' },
  { name: 'PV réception voile B12', detail: 'PV · Version 02', folder: 'PV' },
  { name: 'Méthode essai béton', detail: 'Essais · Version 01', folder: 'Essais' },
];
const data = {
  role: 'director', pack: 'Enterprise', org: 'Atelier Atlas', service: 'Qualité',
  people: initialPeople.map(person => ({ ...person })), selected: 0,
  shortcutPrefs: {}, seatLimit: 8,
  zone: 'Toutes', folder: 'Tous', index: 'B', marked: false, room: false, mic: false,
  meetings: [{ title: 'Revue des contrôles', time: '14:00' }], note: '', sharing: false,
};
let screen = 'dashboard', feedbackTimer;

const hero = (title, subtitle, control = '') =>
  `<section class="hero"><div><h1>${title}</h1><p>${subtitle}</p></div>${control}</section>`;
const options = (values, selected) => values.map(value =>
  `<option${value === selected ? ' selected' : ''}>${escapeText(value)}</option>`).join('');
const control = (label, action, extra = '') => `<button type="button" data-action="${action}" ${extra}>${label}</button>`;
const tags = record => `<span class="pill ${record.tone}">${escapeText(record.state)}</span>`;
const taskRows = selected => selected.map(record =>
  `<div class="row"><div><strong>${escapeText(record.name)}</strong><br><small>Zone ${record.zone}</small></div>${tags(record)}</div>`).join('');

function notice(message) {
  clearTimeout(feedbackTimer);
  $('#status').textContent = message;
  feedbackTimer = setTimeout(() => { $('#status').textContent = ''; }, 3600);
}

function showSelectValues(root) {
  for (const select of root.querySelectorAll('select')) {
    const shell = document.createElement('span');
    const value = document.createElement('span');
    shell.className = 'select-shell';
    value.setAttribute('aria-hidden', 'true');
    const refresh = () => { value.textContent = select.selectedOptions[0]?.textContent ?? ''; };
    refresh();
    select.replaceWith(shell);
    shell.append(value, select);
    select.addEventListener('change', refresh);
  }
}

function dialog(title, content) {
  $('#panel-title').textContent = title;
  $('#panel-content').innerHTML = content;
  showSelectValues($('#panel-content'));
  if (!$('#panel').open) $('#panel').showModal();
}

function rolePicker() {
  return `<label>Profil de recette <select id="role" aria-label="Profil Qualité">${Object.entries(roles).map(([id, [label]]) =>
    `<option value="${id}"${id === data.role ? ' selected' : ''}>${label}</option>`).join('')}</select></label>`;
}

const shortcutKey = () => [data.pack, data.org, data.service, data.role].join('/');
function allowedTools() {
  const serviceTools = {
    Travaux: ['terrain', 'plans', 'reports'], HSE: ['terrain', 'plans', 'files'],
    BET: ['plans', 'files', 'connect'], Direction: ['reports', 'team', 'connect'],
    Personnel: ['terrain', 'files'],
  };
  const allowed = data.service === 'Qualité' ? roles[data.role][5].split(',') : serviceTools[data.service] ?? [];
  return data.pack === 'Basic' ? allowed.filter(id => !['team', 'reports', 'connect'].includes(id)) : allowed;
}
function selectedTools() {
  const allowed = allowedTools();
  return (data.shortcutPrefs[shortcutKey()] ?? allowed).filter(id => allowed.includes(id));
}
function shortcuts() {
  return `<section class="strip"><h2>Raccourcis métier</h2>${selectedTools().map(id => {
    const label = nav.find(entry => entry[0] === id)[2];
    return `<a class="shortcut" data-id="${id}" href="#${id}">${iconFor(id)} ${label}</a>`;
  }).join('') || '<small>Aucun raccourci pour ce profil.</small>'}${control('Personnaliser', 'shortcuts')}</section>`;
}

const views = {
  dashboard() {
    const [name, first, amount, second, count] = roles[data.role];
    const byPack = {
      Basic: [['Projets personnels', '1'], ['Tâches personnelles', '3']],
      Pro: [[first, amount], [second, count], ['Missions personnelles', '4']],
      Business: [[first, amount], [second, count], ['Projets partagés', '2']],
      Enterprise: [[first, amount], [second, count], ['Services actifs', '3']],
    };
    const quality = data.service === 'Qualité';
    const cards = quality || data.pack === 'Basic' ? byPack[data.pack] : [['Projets ouverts', '2'], ['Actions suivies', '5']];
    return hero(escapeText(quality ? name : `Espace ${data.service}`), `${escapeText(data.pack)} · Projet fictif Canopée · Suivi du jour`, quality ? rolePicker() : '') +
      `<div class="stack">${shortcuts()}<section class="grid">${cards.map(([label, number]) =>
        `<article class="card"><span class="metric">${number}</span><h3>${label}</h3></article>`).join('')}</section>
        <div class="two"><section class="card"><h2>À traiter</h2>${taskRows(records.slice(0, data.role === 'tech' ? 2 : 3))}</section>
        <section class="card"><h2>Équipe et périmètre</h2><p class="muted">Accéder aux postes, responsables et missions du projet.</p><p><a href="#team">Ouvrir l’organigramme</a></p></section></div></div>`;
  },
  team() {
    const person = data.people[data.selected];
    const personButton = member => {
      const index = data.people.indexOf(member);
      return `<button data-action="person" data-index="${index}" aria-pressed="${index === data.selected}"><strong>${escapeText(member.name)}</strong><small>${escapeText(member.title)}${member.manager ? ` · N+1 ${escapeText(member.manager)}` : ''}</small></button>`;
    };
    return hero('Organigramme Qualité', 'Projet Canopée · Pôles et responsabilités', control('Ajouter un poste', 'add-person')) +
      `<div class="two"><section class="card stack"><div class="actions" aria-label="Contrôles de l’organigramme">
      ${control('Zoom −', 'zoom-out')}${control('Zoom +', 'zoom-in')}${control('← Déplacer', 'pan-left')}${control('Déplacer →', 'pan-right')}</div>
      <div class="organigram" tabindex="0" aria-label="Organigramme défilable"><div class="tree"><div class="branch tree-director"><h3>Direction</h3>${personButton(data.people[0])}</div>
      ${['Chantier', 'Administratif'].map(pole => `<section class="branch"><h3>${pole}</h3>${data.people.filter(member => member.pole === pole).map(personButton).join('')}</section>`).join('')}</div></div>
      <label>Rechercher un poste dans la liste <select id="people" aria-label="Liste des postes">${data.people.map((member, i) =>
      `<option value="${i}"${i === data.selected ? ' selected' : ''}>${escapeText(member.title)} · ${escapeText(member.name)}</option>`).join('')}</select></label></section>
      <section class="card stack"><h2>Fiche collaborateur</h2><div><strong>${escapeText(person.name)}</strong><br><small>${escapeText(person.title)} · ${person.pole}</small></div>
      <div class="row"><span>Responsable N+1</span><strong>${escapeText(person.manager || 'Direction')}</strong></div>
      <div class="row"><span>Périmètre</span><strong>${person.pole === 'Chantier' ? 'Nord · R+1' : 'Projet Canopée'}</strong></div>
      <div class="actions">${control('Voir son tableau de bord', 'member-dashboard')}${control('Planifier une réunion', 'meeting')}${control('Historique', 'history')}${person.vacant ? control('Inviter sur ce poste', 'invite') : ''}</div></section></div>`;
  },
  terrain() {
    const filtered = data.zone === 'Toutes' ? records : records.filter(record => record.zone === data.zone);
    return hero('Zones et tâches', 'Projet Canopée · Lot béton et lots de contrôle') +
      `<section class="card"><label>Zone <select id="zone">${options(['Toutes', 'Nord', 'Sud'], data.zone)}</select></label>${taskRows(filtered)}
      ${control('Ouvrir un contrôle', 'checklist')}</section>`;
  },
  files() {
    const visible = data.folder === 'Tous' ? documents : documents.filter(document => document.folder === data.folder);
    return hero('Documents et archives', 'GED Qualité · Classement, indices et historique') +
      `<section class="card"><label>Dossier <select id="folder">${options(['Tous', 'Procédures', 'PV', 'Essais'], data.folder)}</select></label>
      ${visible.map(document => `<div class="row"><div><strong>${document.name}</strong><br><small>${document.detail}</small></div>${control('Ouvrir', 'file', `data-index="${documents.indexOf(document)}"`)}</div>`).join('')}
      ${control('Corbeille', 'trash')} ${control('Archives', 'archive')}</section>`;
  },
  plans() {
    return hero('Plans et annotations', 'Structure · Projet Canopée') +
      `<section class="card stack"><div class="actions"><label>Indice <select id="index">${options(['A', 'B', 'C'], data.index)}</select></label>
      ${control(data.marked ? 'Annuler l’annotation' : 'Ajouter un repère', 'mark')}${control('Calques', 'layers')}</div>
      <div class="plan" aria-label="Schéma de plan fictif"><div class="blueprint"><span>Nord · R+1</span><span>Voile B12</span><span>Zone Sud</span><span>Escalier</span></div>
      ${data.marked ? '<span class="pill pin">Contrôle 01</span>' : ''}</div><small>Indice ${data.index} · simulation locale</small></section>`;
  },
  reports() {
    return hero('Tableaux et reporting', 'Contrôles, réserves et délais') +
      `<div class="grid"><section class="card"><h2>Contrôles</h2><span class="metric">24</span><p>17 approuvés · 7 à traiter</p></section><section class="card"><h2>Écarts ouverts</h2><span class="metric">6</span><p>3 actions en retard</p></section></div>
      <section class="card"><h2>Journal d’activité</h2>${taskRows(records)}${control('Aperçu export PDF / Excel', 'export')}</section>`;
  },
  connect() {
    return hero('SiteTeam Connect', 'Réunions et salons · simulation sans accès caméra ni micro', control('Nouvelle réunion', 'meeting')) +
      `<div class="two"><section class="card stack"><h2>Salon Qualité</h2><div class="room"><div><h3>${data.room ? 'Réunion simulée en cours' : 'Revue des contrôles'}</h3><p>Organisation Atelier Atlas · 3 invités fictifs</p></div></div>
      <div class="actions">${control(data.room ? 'Quitter' : 'Rejoindre', 'room')}${control(data.mic ? 'Couper micro' : 'Activer micro', 'mic')}${control('Vidéo', 'video')}${control(data.sharing ? 'Arrêter le partage' : 'Partager écran', 'screen')}${control('Tableau blanc', 'whiteboard')}${control('Notes', 'notes')}</div></section>
      <section class="card"><h2>Agenda et décisions</h2><div class="stack">${data.meetings.map(meeting => `<div class="row">${escapeText(meeting.title)} <small>${escapeText(meeting.time)}</small></div>`).join('')}</div><div class="row">Diffuser le PV final <small>Document Controller</small></div></section></div>`;
  },
  admin() {
    return hero('Super Admin Control Center', 'Simulation · Packs, services, accès et quotas') +
      `<div class="grid">${[['Packs', 'Éditer le catalogue'], ['Services', 'Gérer les disponibilités'], ['Quotas', 'Examiner les sièges'], ['Accès', 'Voir le journal']].map(([title, action]) =>
        `<section class="card"><h2>${title}</h2>${control(action, 'admin-detail', `data-detail="${title}"`)}</section>`).join('')}</div>`;
  },
  context() {
    return hero('Organisations et services', 'Sélection du contexte de travail') +
      `<div class="grid"><section class="card form"><h2>Contexte</h2><label>Organisation<select id="organization">${options(['Atelier Atlas', 'Bureau Rivage', 'Espace personnel'], data.org)}</select></label><label>Service<select id="service">${options(['Qualité', 'Travaux', 'HSE', 'BET', 'Direction', 'Personnel'], data.service)}</select></label><a href="#dashboard">Continuer vers l’accueil</a></section>
      <section class="card"><h2>Pack</h2><div class="stack">${Object.entries(packs).map(([pack, label]) => `<div class="row"><div><strong>${pack}</strong><br><small>${label}</small></div>
      ${control(pack === data.pack ? 'Sélectionné' : 'Choisir', 'pack', `data-pack="${pack}" aria-pressed="${pack === data.pack}"`)}</div>`).join('')}</div></section></div>`;
  },
  access() {
    return hero('Accès SiteTeam', 'Parcours fictif de connexion et d’inscription') +
      `<section class="card form"><label>Adresse de démonstration<input type="email" value="recette@example.invalid"></label>
      <div class="actions">${control('Connexion simulée', 'login')}${control('Inscription', 'signup')}${control('Récupérer mon accès', 'recover')}</div></section>`;
  },
};

function render() {
  $('#nav').innerHTML = nav.map(([id, , title]) =>
    `<a href="#${id}"${id === screen ? ' aria-current="page"' : ''}><span class="nav-icon" aria-hidden="true">${iconFor(id)}</span>${title}</a>`).join('');
  $('#context').textContent = `${data.org} · ${data.service}`;
  $('#view').innerHTML = views[screen]();
  showSelectValues($('#view'));
}

const descriptions = {
  history: ['Historique', 'Mission de contrôle attribuée · Voile B12 · Hier.'],
  checklist: ['Contrôle de coffrage', 'Vérifier géométrie, calage et propreté avant soumission du PV.'],
  trash: ['Corbeille', 'Notice chantier · restauration possible dans la période de rétention.'],
  archive: ['Archives', 'Dossier de réception · version clôturée.'],
  layers: ['Calques', 'Contrôles Qualité, annotations et repères.'],
  export: ['Aperçu export', 'Projet Canopée · Contrôles et écarts · détail des filtres et de la période.'],
  video: ['Vidéo', 'Aperçu de l’état caméra et du refus de permission.'],
  screen: ['Partage d’écran', 'Aperçu de la sélection système et de l’arrêt de capture.'],
  whiteboard: ['Tableau blanc', 'Espace de dessin collectif proposé pour une prochaine étude.'],
  notes: ['Notes et décisions', 'Décision fictive · Joindre le PDF signé avant diffusion.'],
  signup: ['Inscription', 'Choisir le pack après simulation de vérification de l’adresse.'],
  recover: ['Récupération', 'Lien fictif de réinitialisation · aucun email envoyé.'],
};

const actions = {
  login() { location.hash = 'context'; },
  pack(button) { data.pack = button.dataset.pack; render(); notice(`Pack ${data.pack} sélectionné.`); },
  person(button) { data.selected = Number(button.dataset.index); render(); },
  'member-dashboard'() { data.role = data.people[data.selected].role; location.hash = 'dashboard'; },
  'add-person'() {
    dialog('Créer un poste', `<form id="new-person" class="form"><label>Nom fictif (facultatif)<input name="name" maxlength="50"></label>
      <label>Poste<input name="title" required maxlength="50"></label><label>Pôle<select name="pole">${options(['Chantier', 'Administratif'])}</select></label>
      <label>Responsable N+1<select name="manager">${options(data.people.filter(person => !person.vacant).map(person => person.name))}</select></label><button class="primary">Ajouter</button></form>`);
  },
  invite() {
    if (data.people.filter(person => !person.vacant).length >= data.seatLimit) return notice('Quota fictif atteint.');
    dialog('Invitation nominative', '<form id="invite" class="form"><label>Adresse fictive<input name="email" type="email" required></label><p class="muted">Aucun email ne sera envoyé.</p><button class="primary">Simuler l’invitation</button></form>');
  },
  'zoom-in'() { const tree = $('.tree'); tree.style.zoom = Math.min(1.8, (Number(tree.style.zoom) || 1) + 0.15); },
  'zoom-out'() { const tree = $('.tree'); tree.style.zoom = Math.max(0.65, (Number(tree.style.zoom) || 1) - 0.15); },
  'pan-left'() { $('.organigram').scrollLeft -= 180; },
  'pan-right'() { $('.organigram').scrollLeft += 180; },
  shortcuts() {
    const selected = selectedTools();
    dialog('Raccourcis du contexte', `<div class="stack">${allowedTools().map(id =>
      `<label class="shortcut-check"><input type="checkbox" data-shortcut="${id}"${selected.includes(id) ? ' checked' : ''}>${nav.find(entry => entry[0] === id)[2]}</label>`).join('')}
      <h3>Ordre d’affichage</h3>${selected.map((id, index) => `<div class="row"><strong>${nav.find(entry => entry[0] === id)[2]}</strong>
      ${control('Monter', 'raise', `data-index="${index}"${index === 0 ? ' disabled' : ''}`)}</div>`).join('')}</div>`);
  },
  raise(button) {
    const i = Number(button.dataset.index), selected = selectedTools();
    [selected[i - 1], selected[i]] = [selected[i], selected[i - 1]];
    data.shortcutPrefs[shortcutKey()] = selected;
    render();
    actions.shortcuts();
    $('#panel button[data-action="raise"]:not(:disabled)')?.focus();
  },
  file(button) {
    const doc = documents[Number(button.dataset.index)];
    dialog(doc.name, `<p>${doc.detail}</p><p>Version précédente disponible dans l’historique simulé.</p>`);
  },
  mark() { data.marked = !data.marked; render(); },
  room() { data.room = !data.room; data.mic = false; data.sharing = false; render(); },
  mic() { if (!data.room) return notice('Rejoignez le salon pour simuler le micro.'); data.mic = !data.mic; render(); },
  screen() {
    if (!data.room) return notice('Rejoignez le salon pour simuler le partage.');
    data.sharing = !data.sharing;
    render();
    notice(data.sharing ? 'Partage simulé · Projet Canopée.' : 'Partage simulé arrêté.');
  },
  signup() {
    dialog('Inscription', '<form id="signup" class="form"><label>Nom fictif<input required maxlength="50"></label><label>Adresse fictive<input type="email" required value="recette@example.invalid"></label><button class="primary">Simuler la vérification</button></form>');
  },
  'choose-pack'() { $('#panel').close(); location.hash = 'context'; },
  whiteboard() {
    dialog('Tableau blanc', '<p>Tracer au doigt ou à la souris sur ce tableau fictif.</p><canvas id="drawing" width="400" height="240" aria-label="Zone de dessin du prototype"></canvas><button type="button" id="clear-drawing">Effacer le dessin</button>');
    const canvas = $('#drawing'), context = canvas.getContext('2d');
    context.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--action');
    context.lineWidth = 3;
    context.lineCap = 'round';
    let drawing = false;
    function point(event) {
      const bounds = canvas.getBoundingClientRect();
      return [(event.clientX - bounds.x) * canvas.width / bounds.width, (event.clientY - bounds.y) * canvas.height / bounds.height];
    }
    canvas.onpointerdown = event => {
      canvas.setPointerCapture(event.pointerId);
      drawing = true;
      context.beginPath();
      context.moveTo(...point(event));
    };
    canvas.onpointermove = event => {
      if (!drawing) return;
      context.lineTo(...point(event));
      context.stroke();
    };
    canvas.onpointerup = canvas.onpointercancel = () => { drawing = false; };
    $('#clear-drawing').onclick = () => context.clearRect(0, 0, canvas.width, canvas.height);
  },
  meeting() {
    dialog('Planifier une réunion', '<form id="meeting" class="form"><label>Objet<input name="title" required maxlength="60"></label><label>Horaire<input name="time" type="time" required></label><button class="primary">Planifier la simulation</button></form>');
  },
  notes() { dialog('Notes et décisions', `<form id="save-note" class="form"><label>Note personnelle fictive<textarea name="note" maxlength="500">${escapeText(data.note)}</textarea></label><button class="primary">Conserver dans la simulation</button></form>`); },
  'admin-detail'(button) { dialog(button.dataset.detail, '<p>Valeurs fictives, réservées à cet aperçu du Control Center.</p>'); },
};

document.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const key = button.dataset.action;
  if (Object.hasOwn(actions, key)) actions[key](button);
  else if (Object.hasOwn(descriptions, key)) {
    const [title, description] = descriptions[key];
    dialog(title, `<p>${description}</p>`);
  }
});
document.addEventListener('change', event => {
  const shortcut = event.target.dataset.shortcut;
  if (shortcut && allowedTools().includes(shortcut)) {
    const selected = selectedTools();
    data.shortcutPrefs[shortcutKey()] = event.target.checked ? [...new Set([...selected, shortcut])] : selected.filter(id => id !== shortcut);
    render();
    actions.shortcuts();
    document.querySelector(`[data-shortcut="${shortcut}"]`)?.focus();
    return;
  }
  const fields = { role: 'role', organization: 'org', service: 'service', people: 'selected', zone: 'zone', folder: 'folder', index: 'index' };
  const key = fields[event.target.id];
  if (!key) return;
  data[key] = key === 'selected' ? Number(event.target.value) : event.target.value;
  render();
  document.getElementById(event.target.id)?.focus();
});
document.addEventListener('submit', event => {
  if (!['meeting', 'new-person', 'save-note', 'signup', 'invite'].includes(event.target.id)) return;
  event.preventDefault();
  const fields = new FormData(event.target);
  if (event.target.id === 'signup') {
    dialog('Adresse vérifiée dans la simulation', '<p>Choisissez maintenant un pack et un espace fictifs.</p>' + control('Choisir un pack', 'choose-pack'));
    return;
  }
  if (event.target.id === 'new-person') {
    const person = Object.fromEntries(fields), name = person.name.trim();
    if (!person.title.trim()) return notice('Renseignez un poste.');
    if (name && data.people.some(member => member.name === name)) return notice('Ce nom fictif existe déjà.');
    if (name && data.people.filter(member => !member.vacant).length >= data.seatLimit) return notice('Quota fictif atteint.');
    data.people.push({ ...person, name: name || 'Poste vacant', vacant: !name, title: person.title.trim(), role: person.pole === 'Chantier' ? 'tech' : 'admin' });
    data.selected = data.people.length - 1;
    render();
    notice('Poste fictif ajouté.');
  } else if (event.target.id === 'invite') {
    Object.assign(data.people[data.selected], { name: 'Invitation fictive en attente', vacant: false });
    render();
    notice('Invitation simulée, aucun email envoyé.');
  } else if (event.target.id === 'meeting') {
    const title = String(fields.get('title')).trim();
    if (!title) return notice('Renseignez un objet.');
    data.meetings.push({ title, time: fields.get('time') });
    if (screen === 'connect') render();
    notice('Réunion inscrite dans la simulation.');
  } else {
    data.note = String(fields.get('note')).trim();
    notice('Note conservée dans la simulation.');
  }
  $('#panel').close();
});
$('#theme').addEventListener('click', () => {
  const dark = document.documentElement.dataset.theme === 'dark';
  document.documentElement.dataset.theme = dark ? 'light' : 'dark';
  $('#theme').textContent = dark ? 'Mode sombre' : 'Mode clair';
});
function route() {
  const target = location.hash.slice(1);
  if (target === 'view') return;
  screen = Object.hasOwn(views, target) ? target : 'dashboard';
  render();
  if (target) $('#view').focus({ preventScroll: true });
}
window.addEventListener('hashchange', route);
route();
