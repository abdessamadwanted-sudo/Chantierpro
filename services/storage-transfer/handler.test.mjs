import { createServer } from 'node:http';
import { Readable, Writable } from 'node:stream';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mayTransfer } from './access.mjs';
import { createHandler } from './handler.mjs';

const host = { kind: 'service', svcKey: 'aut_0', plan: 'pro' };
const member = { allProjects: true, perms: { files: 2 } };
const access = { user: { companyId: 'org' }, host, active: host, project: {}, member, storageSettings: { storage: true } };
const request = { uid: 'a', cid: 'org', pid: 'project', mod: 'files', service: 'aut_0', operation: 'write' };
const allowed = (data, override = {}) => mayTransfer(data, { ...request, ...override }, 1000);

test('les droits sont bornés par compte, organisation, projet, service et opération', () => {
  assert.equal(allowed(access), true);
  assert.equal(allowed({ ...access, storageSettings: { storage: false } }), false);
  assert.equal(allowed({ ...access, storageSettings: undefined }), false);
  assert.equal(allowed(access, { service: 'aut_1' }), false);
  assert.equal(allowed({ ...access, user: { companyId: 'org', blocked: true } }), false);
  assert.equal(allowed({ ...access, project: null }), false);
  assert.equal(allowed({ ...access, host: { ...host, planStatus: 'suspendu' } }), false);
  assert.equal(allowed({ ...access, member: { ...member, until: { toMillis: () => 1000 } } }), false);
  assert.equal(allowed({ ...access, member: { allProjects: false, projects: ['autre'], perms: { files: 4 } } }), false);
  assert.equal(allowed({ ...access, member: { ...member, perms: { files: 1 } } }), false);
  assert.equal(allowed({ ...access, member: { ...member, perms: { files: 1 } } }, { operation: 'read' }), true);
});

test('un partenaire conserve uniquement les droits partagés dans un espace actif', () => {
  const data = { ...access, user: { companyId: 'partner' }, active: { kind: 'org' }, partner: { status: 'actif', mods: { files: 1 } } };
  assert.equal(allowed(data, { operation: 'read' }), true);
  assert.equal(allowed(data), false);
  assert.equal(allowed({ ...data, partner: null }, { operation: 'read' }), false);
  assert.equal(allowed({ ...data, active: { ...data.active, planStatus: 'suspendu' } }, { operation: 'read' }), false);
});

test('les services d’un même projet ont des octrois individuels, séparés et révocables', () => {
  const sharedOrg = { kind: 'entreprise' };
  const scoped = {
    ...access, host: sharedOrg, active: sharedOrg,
    serviceScope: { enabled: true },
    serviceGrant: { organizationId: 'org', perms: { files: 2 } },
    storagePolicy: { requireService: true },
  };
  const quality = { service: 'qualite', scope: 'qualite' };
  assert.equal(allowed(scoped, quality), true);
  assert.equal(allowed({ ...scoped, serviceScope: null }, quality), false);
  assert.equal(allowed({ ...scoped, serviceGrant: { organizationId: 'other', perms: { files: 4 } } }, quality), false);
  assert.equal(allowed({ ...scoped, serviceGrant: { ...scoped.serviceGrant, until: { toMillis: () => 999 } } }, quality), false);
  assert.equal(allowed(scoped, { service: null, scope: null }), false);
  assert.equal(allowed(scoped, { service: null, scope: null, operation: 'read' }), true);
});
test('les routes authentifiées transfèrent un objet, contrôlent chaque requête et conservent les anciennes références', async t => {
  const old = 'companies/org/projects/project/files/old';
  const objects = new Map([[old, { bytes: Buffer.from('ancien'), metadata: {} }]]);
  const calls = [];
  const bucket = {
    file(path, options) {
      return {
        async getMetadata() {
          const object = objects.get(path);
          if (!object) throw Object.assign(new Error(), { code: 404 });
          return [{ ...object, generation: '123' }];
        },
        createWriteStream(opts) {
          assert.equal(opts.preconditionOpts.ifGenerationMatch, 0);
          const parts = [];
          return new Writable({
            write(chunk, _encoding, next) { parts.push(chunk); next(); },
            final(next) { objects.set(path, { bytes: Buffer.concat(parts), metadata: opts.metadata.metadata }); next(); },
          });
        },
        createReadStream() {
          assert.equal(options.generation, '123');
          return Readable.from([objects.get(path).bytes]);
        },
        async delete(opts) {
          assert.equal(opts.ifGenerationMatch, '123');
          objects.delete(path);
        },
      };
    },
  };
  const srv = createServer(createHandler({
    verify: async token => { if (token !== 'member') throw new Error(); return { uid: 'a' }; },
    readAccess: async (uid, target) => {
      calls.push(uid);
      if (target.cid !== 'org') return { ...access, host: null };
      return target.scope === 'aut_0' ? { ...access, serviceScope: { enabled: true },
        serviceGrant: { organizationId: 'org', perms: { files: 2 } } } : access;
    },
    bucket, origins: new Set(),
  }));
  await new Promise(resolve => srv.listen(0, '127.0.0.1', resolve));
  t.after(() => srv.close());
  const base = 'http://127.0.0.1:' + srv.address().port + '/v1/objects/';
  const headers = { authorization: 'Bearer member' };
  assert.equal((await fetch(base + old)).status, 401);
  assert.equal((await fetch(base + old, { headers: { authorization: 'Bearer revoked' } })).status, 401);
  assert.equal((await fetch(base + old.replace('/org/', '/other/'), { headers })).status, 403);
  assert.equal(await (await fetch(base + old, { headers })).text(), 'ancien');
  const created = await fetch(base + 'companies/org/projects/project/files', { method: 'POST', headers, body: 'nouveau' });
  assert.equal(created.status, 201);
  const { sref, ssize } = await created.json();
  assert.match(sref, /\/vobj_[a-f0-9]{32}$/);
  assert.equal(ssize, 7);
  assert.equal(await (await fetch(base + sref, { headers })).text(), 'nouveau');
  objects.get(sref).metadata.service = 'aut_1';
  assert.equal((await fetch(base + sref, { headers })).status, 403);
  objects.get(sref).metadata.service = 'aut_0';
  assert.equal((await fetch(base + sref, { method: 'DELETE', headers })).status, 204);
  assert.equal((await fetch(base + sref, { headers })).status, 404);
  const scoped = 'companies/org/projects/project/services/aut_0/files';
  const createdScoped = await fetch(base + scoped, { method: 'POST', headers, body: 'isolé' });
  assert.equal(createdScoped.status, 201);
  const scopedRef = (await createdScoped.json()).sref;
  assert.ok(scopedRef.startsWith(scoped + '/'));
  assert.equal(await (await fetch(base + scopedRef, { headers })).text(), 'isolé');
  assert.equal((await fetch(base + scopedRef.replace('aut_0', 'aut_1'), { headers })).status, 403);
  assert.ok(calls.every(uid => uid === 'a'));
});

test('les pièces d’un tableau restent bornées au titulaire et à la délégation courante', () => {
  const organization = { kind: 'org', plan: 'enterprise', qualityV3: true };
  const person = { service: 'qualite', allProjects: true, perms: { files: 2, reception: 2 } };
  const scope = { zones: ['Zone A'], revision: 1, reviewerUid: 'chef' };
  const data = { ...access, host: organization, active: organization, member: person, owner: person,
    targetScope: scope, attachment: { sref: 'fictif' }, day: {} };
  const payload = { cid: 'org', pid: 'project', mod: 'files', operation: 'write',
    quality: { subject: 'a', zone: 'Zone A', rid: '2026-11-30-rec' }, uid: 'a' };
  assert.equal(mayTransfer(data, payload, 1000), true);
  assert.equal(mayTransfer({ ...data, host: { ...organization, qualityV3: false } }, payload, 1000), false);
  assert.equal(mayTransfer({ ...data, day: { workflow: { last: { state: 'soumis' } } } }, payload, 1000), false);
  assert.equal(mayTransfer(data, { ...payload, uid: 'chef' }, 1000), false);
  const read = { ...payload, operation: 'read', uid: 'chef', fid: 'vobj_fictif' };
  assert.equal(mayTransfer(data, read, 1000), true);
  assert.equal(mayTransfer({ ...data, ownerProfile: { blocked: true } }, read, 1000), false);
  assert.equal(mayTransfer({ ...data, targetScope: { ...scope, reviewerUid: '' },
    actorScope: { supervised: { a: { zones: ['Zone A'] } } } }, read, 1000), false);
  assert.equal(mayTransfer({ ...data, attachment: { removedAt: 1 } }, read, 1000), false);
  assert.equal(mayTransfer({ ...data, attachment: null }, read, 1000), false);
  assert.equal(mayTransfer(data, { ...read, uid: 'autre' }, 1000), false);
  assert.equal(mayTransfer({ ...data, user: { companyId: 'autre' } }, read, 1000), false);
});
