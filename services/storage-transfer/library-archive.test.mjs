import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import { createHandler } from './handler.mjs';
import { libraryArchive, libraryArchiveTarget } from './library-archive.mjs';

function fixture() {
  const root = 'companies/organisation/projects/projet';
  const folder = root + '/qualityLibrary/f_marches/references/document';
  const record = root + '/m/files/r/files__document';
  const source = root + '/files/vobj_' + 'a'.repeat(32);
  const archive = root + '/qualityLibraryArchives/document/125';
  const url = '/v1/quality-library-archive/organisation/projet/f_marches/document/125';
  const contents = 'Version originale fictive';
  const records = new Map([
    ['users/gestionnaire', { companyId: 'organisation' }],
    ['users/membre', { companyId: 'organisation' }],
    ['users/tiers', { companyId: 'ailleurs' }],
    ['companies/organisation', { kind: 'org', qualityV3: true, plan: 'enterprise' }],
    ['companies/organisation/members/gestionnaire', { admin: true, perms: { files: 2 } }],
    ['companies/organisation/members/membre', { allProjects: true, perms: { files: 1 } }],
    ['companies/ailleurs', { kind: 'org', qualityV3: true, plan: 'enterprise' }],
    ['companies/ailleurs/members/tiers', { admin: true, allProjects: true, perms: { files: 4 } }],
    [root, { teamEnabled: false }], [root + '/partners/ailleurs', { status: 'actif', mods: { files: 4 } }],
    ['config/services', { storage: true }],
    [folder, { file: 'document', fileRevision: 125 }],
    [record, { id: 'document', projectId: 'projet', store: 'files', updatedAt: 125,
      data: JSON.stringify({ id: 'document', projectId: 'projet', sref: source }) }],
  ]);
  const objects = new Map([[source, { contents, generation: '16', size: String(contents.length),
    metadata: { service: '', module: 'files' } }]]);
  const tx = { get: async path => ({ data: () => records.get(path) }) };
  const db = { doc: path => path, runTransaction: callback => callback(tx) };
  const bucket = {
    file(name, { generation } = {}) {
      const find = () => {
        const data = objects.get(name);
        if (!data || generation && data.generation !== generation) throw Object.assign(new Error('Absent'), { code: 404 });
        return data;
      };
      return {
        name,
        getMetadata: async () => [find()],
        async copy(destination, options) {
          assert.equal(generation, '16');
          assert.equal(options.preconditionOpts.ifGenerationMatch, 0);
          if (objects.has(destination.name)) throw Object.assign(new Error('Existe'), { code: 412 });
          const original = find();
          objects.set(destination.name, { contents: original.contents, size: original.size, generation: '58',
            metadata: options.metadata });
        },
        createReadStream: () => Readable.from([find().contents]),
      };
    },
  };
  return { db, bucket, folder, record, source, archive, url, contents, records, objects };
}

test('une révision est archivée une seule fois, sous permission, avec la génération du fichier original', async () => {
  const f = fixture(), target = libraryArchiveTarget(f.url);
  for (const actor of ['membre', 'tiers'])
    assert.equal((await libraryArchive(f.db, f.bucket, actor, target, 'write')).status, 403);
  assert.equal((await libraryArchive(f.db, f.bucket, 'gestionnaire', { ...target, revision: 126 }, 'write')).status, 409);
  assert.equal((await libraryArchive(f.db, f.bucket, 'gestionnaire', target, 'write')).status, 201);
  assert.equal((await libraryArchive(f.db, f.bucket, 'gestionnaire', target, 'write')).status, 200);
  assert.equal(f.objects.size, 2);
  assert.equal(f.objects.get(f.archive).contents, f.contents);

  f.records.set(f.folder, { file: 'document', fileRevision: 126, event: { previousFileRevision: 125 } });
  f.records.delete(f.record);
  f.objects.delete(f.source);
  const historical = await libraryArchive(f.db, f.bucket, 'membre', target, 'read');
  assert.equal(historical.status, 200);
  let result = '';
  for await (const part of historical.file.createReadStream()) result += part;
  assert.equal(result, f.contents);
  assert.equal((await libraryArchive(f.db, f.bucket, 'tiers', target, 'read')).status, 403);
  assert.equal((await libraryArchive(f.db, f.bucket, 'membre', { ...target, folder: 'f_irrelevant' }, 'read')).status, 404);
  f.records.get('companies/organisation/members/membre').until = { toMillis: () => 1 };
  assert.equal((await libraryArchive(f.db, f.bucket, 'membre', target, 'read')).status, 403);
});

test('la route impose une identité, un chemin exact et laisse le binaire hors du transfert générique', async t => {
  const f = fixture();
  const handler = createHandler({
    verify: async token => ({ uid: token }), bucket: f.bucket, origins: new Set(),
    readAccess: () => assert.fail('Cette route ne doit pas atteindre le transfert générique'),
    libraryArchive: (uid, target, operation) => libraryArchive(f.db, f.bucket, uid, target, operation),
  });
  const server = createServer(handler);
  t.after(() => new Promise(resolve => server.close(resolve)));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  const headers = { Authorization: 'Bearer gestionnaire' };
  assert.equal((await fetch(base + f.url)).status, 401);
  assert.equal((await fetch(base + f.url, { headers, method: 'POST', body: 'non autorisé' })).status, 400);
  const saved = await fetch(base + f.url, { headers, method: 'POST' });
  assert.equal(saved.status, 201);
  assert.deepEqual(await saved.json(), { archived: true });
  assert.equal((await fetch(base + f.url, { headers, method: 'HEAD' })).status, 200);
  assert.equal(await (await fetch(base + f.url, { headers })).text(), f.contents);
  assert.equal((await fetch(base + '/v1/objects/' + f.archive, { headers, method: 'DELETE' })).status, 404);
});
