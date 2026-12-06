// Les chemins et les hôtes sont fixes afin que ce script ne puisse écrire que dans les émulateurs.
const project = 'demo-siteteam-dev';
const users = [
  { email: 'site-dev@example.invalid', name: 'Direction fictive', role: 'dirqualite', admin: true, nodeId: 'direction-demo' },
  { email: 'terrain-dev@example.invalid', name: 'Terrain fictif', role: 'techqualite', admin: false, nodeId: 'terrain-demo' },
];
const password = 'recette-locale-fictive-2026';
const auth = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:';
const firestore = 'http://127.0.0.1:8080/v1/projects/' + project + '/databases/(default)/documents/';
const fields = input => Object.fromEntries(Object.entries(input).map(([key, value]) => [key, encode(value)]));
function encode(value) {
  if (typeof value === 'string') return { stringValue: value };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') return { integerValue: String(value) };
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(encode) } };
  return { mapValue: { fields: fields(value) } };
}
async function write(path, values) {
  const url = firestore + path;
  const existing = await fetch(url, { headers: { authorization: 'Bearer owner' } });
  if (existing.ok) return; // les données saisies pendant la recette restent en place
  if (existing.status !== 404) throw new Error('Lecture émulateur : ' + path);
  const response = await fetch(url, { method: 'PATCH', headers: {
    'content-type': 'application/json', authorization: 'Bearer owner',
  }, body: JSON.stringify({ fields: fields(values) }) });
  if (!response.ok) throw new Error('Écriture émulateur : ' + path + ' (' + response.status + ')');
}
async function request(action, email) {
  return fetch(auth + action + '?key=fixtures-local-only', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
}
for (const user of users) {
  let response = await request('signUp', user.email);
  if (!response.ok && (await response.json()).error?.message === 'EMAIL_EXISTS')
    response = await request('signInWithPassword', user.email);
  if (!response.ok) throw new Error('Démarrez Firebase Auth Emulator avant de charger les comptes fictifs.');
  user.uid = (await response.json()).localId;
}
const [director, technician] = users;
const cid = 'organisation-fictive', pid = 'pont-fictif', org = 'companies/' + cid, ref = org + '/projects/' + pid;
await write('config/app', { fp: { svcqual: { enterprise: 'pub' }, monespace: { enterprise: 'pub' },
  qdocs: { enterprise: 'pub' }, orgq: { enterprise: 'pub' }, qualityv6: { enterprise: 'pub' } } });
await write(org, { name: 'Entreprise fictive', kind: 'org', orgType: 'entreprise', services: ['qualite'],
  plan: 'enterprise', planStatus: 'actif', ownerUid: director.uid, qualityV3: true });
await write(ref, { name: 'Pont de démonstration' });
const now = new Date(), day = now.toISOString().slice(0, 10);
const record = { id: pid, name: 'Pont de démonstration', type: 'pont', zones: 'Travée A\nTravée B',
  team: users.map(user => ({ id: user.nodeId, name: user.name, poste: user.admin ? 'dirq' : 'tsq', service: 'qualite', branche: 'chantier' })) };
await write(ref + '/m/projet/r/projects__' + pid, {
  store: 'projects', id: pid, projectId: pid, data: JSON.stringify(record), srv: now, updatedAt: now.getTime(),
});
for (const user of users) {
  await write('users/' + user.uid, { companyId: cid, name: user.name, workspaces: [{ cid, name: 'Entreprise fictive', kind: 'org' }] });
  await write(org + '/members/' + user.uid, { name: user.name, role: user.role, service: 'qualite', admin: user.admin,
    allProjects: true, projects: [], perms: { projet: user.admin ? 4 : 1, equipe: user.admin ? 4 : 1,
      files: user.admin ? 4 : 1, reception: user.admin ? 4 : 2, plans: 1, reserves: 2, forms: 1 } });
}
await write(ref + '/qualityReceptionScopes/' + director.uid, { zones: [], supervised: {
  [technician.uid]: { nodeId: technician.nodeId, zones: ['Travée A'], review: true },
} });
await write(ref + '/qualityReceptionScopes/' + technician.uid, { nodeId: technician.nodeId, zones: ['Travée A'] });
await write(ref + '/qualityReceptionMembers/' + technician.uid + '/zones/Travée A/receptions/' + day + '-rec',
  { id: day + '-rec', date: day, projectId: pid, type: 'Ferraillage',
    rows: [{ id: 'ligne-fictive', zone: 'Travée A', element: 'Pile A1', status: 'pending' }] });
console.log('Comptes fictifs : ' + users.map(user => user.email).join(', ') + ' · mot de passe de recette : ' + password);
