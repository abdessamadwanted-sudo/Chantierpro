import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { createHandler } from './handler.mjs';
import { attestRecolement, recolementTarget } from './recolement.mjs';

const root = 'companies/org';
const project = root + '/projects/project';
const mandate = project + '/qualityMandates/q_desk';
const work = mandate + '/works/w_bridge';
const dossier = work + '/recolement/current';
const proof = work + '/recolementAttestations/a_3';
const links = work + '/evidence/';
const file = project + '/m/files/r/files__report';
const path = '/v1/quality-recolement/org/project/q_desk/w_bridge/2';
const target = recolementTarget(path);

function fixture() {
  const submitted = { by: 'author', state: 'a-revoir', requirements: ['lab-28'] };
  const docs = new Map([
    ['users/reviewer', { companyId: 'org' }],
    [root, { plan: 'enterprise', qualityV3: true, teamsVersion: 1 }],
    [root + '/members/reviewer', { service: 'qualite', projects: ['project'], perms: { files: 3, projet: 1 } }],
    [project, { teamEnabled: true, teamUids: ['reviewer'] }],
    [mandate, { holder: 'author', revision: 3 }],
    [mandate + '/delegates/reviewer', { read: true, review: true, epoch: 3 }],
    [work, { revision: 4 }],
    [dossier, { author: 'author', state: 'a-revoir', requirements: ['lab-28'], revision: 2, event: submitted, history: [] }],
    [links + 'lab-28__report', { file: 'report', fileRevision: 41, kind: 'lab-28', state: 'accepte', revision: 2,
      author: 'author', event: { by: 'visor', state: 'accepte' } }],
    [file, { id: 'report', store: 'files', projectId: 'project', updatedAt: 41 }],
  ]);
  const db = {
    doc: id => id,
    collection: prefix => ({ limit: size => ({ prefix, size }) }),
    async runTransaction(fn) {
      const writes = new Map();
      const result = await fn({
        async get(path) {
          if (typeof path === 'string') return { data: () => docs.get(path) };
          const { prefix, size } = path;
          const rows = [...docs].filter(([key]) => key.startsWith(prefix + '/')).slice(0, size)
            .map(([key, value]) => ({ id: key.slice(prefix.length + 1), data: () => value }));
          return { size: rows.length, docs: rows };
        },
        create(id, data) { assert.ok(!docs.has(id)); writes.set(id, data); },
        update(id, changes) { writes.set(id, { ...docs.get(id), ...changes }); },
      });
      for (const [id, data] of writes) docs.set(id, data);
      return result;
    },
  };
  return { docs, run: () => attestRecolement(db, 'reviewer', target, () => 99) };
}

test('attestation documentaire atomique et manifeste de révisions, y compris lors d’un nouvel envoi', async () => {
  const { docs, run } = fixture();
  const before = docs.get(dossier);
  assert.deepEqual(await run(), { status: 201, revision: 3 });
  assert.deepEqual(docs.get(proof), {
    by: 'reviewer', at: 99, requirements: ['lab-28'], dossierRevision: 3, workRevision: 4, mandateRevision: 3,
    evidence: [{ id: 'lab-28__report', kind: 'lab-28', file: 'report', fileRevision: 41, evidenceRevision: 2,
      reviewedBy: 'visor' }],
  });
  assert.equal(docs.get(dossier).state, 'atteste-documentaire');
  assert.deepEqual(docs.get(dossier).history, [before.event]);
  assert.deepEqual(await run(), { status: 409, reason: 'revision' });
  assert.equal(docs.get(dossier).revision, 3);
});

test('refuse les droits insuffisants, périmètres hors scope et auto-attestation sans écriture', async () => {
  for (const [id, change] of [
    ['users/reviewer', { companyId: 'other' }], ['users/reviewer', { blocked: true }],
    [root, { planStatus: 'suspendu' }], [root, { modsOff: ['files'] }],
    [root + '/members/reviewer', { service: 'autre' }], [root + '/members/reviewer', { until: { toMillis: () => 1 } }],
    [root + '/members/reviewer', { projects: 'other_project' }], [root + '/members/reviewer', { perms: { files: 2 } }],
    [project, { teamUids: 'other_reviewer' }], [mandate + '/delegates/reviewer', { epoch: 2 }],
    [mandate + '/delegates/reviewer', { review: false }], [dossier, { author: 'reviewer' }],
    [dossier, { event: { by: 'reviewer', state: 'a-revoir' } }],
  ]) {
    const { docs, run } = fixture();
    docs.set(id, { ...docs.get(id), ...change });
    const before = [...docs];
    assert.deepEqual(await run(), { status: 403 }, id);
    assert.deepEqual([...docs], before);
  }
});

test('refuse toute attestation si une exigence, un visa, une pièce ou sa révision est invalide', async () => {
  for (const [id, change, reason] of [
    [dossier, { revision: 4 }, 'revision'],
    [dossier, { requirements: ['lab-28', 'lab-28'] }, 'exigences'],
    [dossier, { requirements: ['lab-28', 'topo'] }, 'pieces'],
    [links + 'lab-28__report', { state: 'rejete' }, 'pieces'],
    [links + 'lab-28__report', { event: { by: 'author', state: 'accepte' } }, 'pieces'],
    [file, { updatedAt: 42 }, 'pieces'], [file, { projectId: 'other' }, 'pieces'],
    [file, { deleted: true }, 'pieces'],
  ]) {
    const { docs, run } = fixture();
    docs.set(id, { ...docs.get(id), ...change });
    const before = [...docs];
    assert.deepEqual(await run(), { status: 409, reason }, id);
    assert.deepEqual([...docs], before);
  }
  const { docs, run } = fixture();
  for (let index = 0; index < 30; index++) docs.set(links + index, { kind: 'topo' });
  assert.deepEqual(await run(), { status: 409, reason: 'volume' });
  assert.ok(!docs.has(proof));
});

test('route HTTP authentifiée, sans données client et à coordonnées exactes', async t => {
  const srv = createServer(createHandler({
    verify: async token => token === 'valid' ? { uid: 'reviewer' } : null,
    origins: new Set(['https://staging.example']),
    attestRecolement: async (uid, coords) => {
      assert.equal(uid, 'reviewer');
      assert.deepEqual(coords, target);
      return { status: 201, revision: 3 };
    },
  }));
  await new Promise(resolve => srv.listen(0, '127.0.0.1', resolve));
  t.after(() => srv.close());
  const origin = 'http://127.0.0.1:' + srv.address().port;
  const headers = { authorization: 'Bearer valid' };
  assert.equal((await fetch(origin + path, { method: 'POST' })).status, 401);
  assert.equal((await fetch(origin + path, { method: 'POST', headers: { authorization: 'Bearer revoked' } })).status, 401);
  assert.equal((await fetch(origin + path + '?data=unexpected', { method: 'POST', headers })).status, 400);
  assert.equal((await fetch(origin + path, { method: 'POST', headers, body: '{}' })).status, 400);
  assert.equal((await fetch(origin + path, { method: 'POST', headers: { ...headers, origin: 'https://other.example' } })).status, 403);
  const response = await fetch(origin + path, { method: 'POST', headers });
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { revision: 3 });
});
