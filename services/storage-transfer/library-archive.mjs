import { coordinates, mayTransfer, readAccess } from './access.mjs';

const key = /^[A-Za-z0-9_-]{1,128}$/;

export function libraryArchiveTarget(path) {
  const match = /^\/v1\/quality-library-archive\/([A-Za-z0-9_-]{1,128})\/([A-Za-z0-9_-]{1,128})\/(f_[A-Za-z0-9_-]{1,60})\/([A-Za-z0-9_-]{1,128})\/([1-9][0-9]{0,15})$/.exec(path);
  if (!match || !Number.isSafeInteger(Number(match[5]))) return null;
  const [, cid, pid, folder, file, revision] = match;
  return { cid, pid, folder, file, revision: Number(revision) };
}

function libraryAccess(access, target, uid, write) {
  return access.user?.companyId === target.cid && access.host?.qualityV3 === true &&
    access.host?.plan === 'enterprise' && !access.host.modsOff?.includes('files') &&
    (!write || access.member?.admin === true) &&
    mayTransfer(access, { ...target, uid, service: access.host.svcKey ?? null, mod: 'files',
      operation: 'read' }, Date.now()) &&
    (!write || (access.member.perms.files >= 2));
}

function sourceCoordinates(path, target) {
  const source = typeof path === 'string' && coordinates(path);
  return source && source.cid === target.cid && source.pid === target.pid && !source.quality &&
    /^vobj_[a-f0-9]{32}$/.test(source.fid ?? '') ? source : null;
}

export async function libraryArchive(db, bucket, uid, target, operation) {
  if (!key.test(uid ?? '') || !['read', 'write'].includes(operation)) return { status: 400 };
  const { cid, pid, folder, file, revision } = target;
  if (!libraryArchiveTarget('/v1/quality-library-archive/' + [cid, pid, folder, file, revision].join('/')))
    return { status: 400 };

  const write = operation === 'write';
  const projectPath = 'companies/' + cid + '/projects/' + pid;
  const archive = bucket.file(projectPath + '/qualityLibraryArchives/' + [file, revision].join('/'));
  const access = await readAccess(db, uid, target);
  if (!libraryAccess(access, target, uid, write)) return { status: 403 };

  const authorizeSource = async path => {
    const source = sourceCoordinates(path, target);
    if (!source) return false;
    const permissions = await readAccess(db, uid, source);
    if (!libraryAccess(permissions, target, uid, write)) return false;
    return mayTransfer(permissions, { ...source, uid, service: source.scope ?? permissions.host.svcKey ?? null,
      mod: 'files', operation: write ? 'write' : 'read' }, Date.now());
  };

  if (!write) {
    const link = await db.runTransaction(async tx => (await tx.get(db.doc(
      projectPath + '/qualityLibrary/' + folder + '/references/' + file))).data(), { readOnly: true });
    const revisions = Array.isArray(link?.history) ? [...link.history, link.event] : [link?.event];
    if (link?.file !== file || link.fileRevision !== revision &&
        !revisions.some(event => event?.fileRevision === revision || event?.previousFileRevision === revision))
      return { status: 404 };
    const [meta] = await archive.getMetadata();
    const source = meta.metadata?.source;
    if (!(await authorizeSource(source))) return { status: 403 };
    return { status: 200, file: bucket.file(archive.name, { generation: meta.generation }) };
  }

  const { link, record } = await db.runTransaction(async tx => {
    const get = async path => (await tx.get(db.doc(path))).data();
    const [link, record] = await Promise.all([
      get(projectPath + '/qualityLibrary/' + folder + '/references/' + file),
      get(projectPath + '/m/files/r/files__' + file),
    ]);
    return { link, record };
  }, { readOnly: true });
  if (link?.file !== file || link.archived || link.fileRevision !== revision ||
      record?.store !== 'files' || record.projectId !== pid || record.id !== file || record.deleted || record.updatedAt !== revision)
    return { status: 409 };

  let data;
  try { data = JSON.parse(record.data); } catch { return { status: 409 }; }
  if (data?.id !== file || data.projectId !== pid || data.deleted) return { status: 409 };
  const source = data.sref;
  if (!(await authorizeSource(source))) return { status: 403 };
  const [meta] = await bucket.file(source).getMetadata();
  if (!meta.generation || !(Number(meta.size) > 0)) return { status: 409 };
  const sourceScope = sourceCoordinates(source, target).scope ?? (access.host.svcKey || '');
  if (meta.metadata?.module !== 'files' || meta.metadata?.service !== sourceScope) return { status: 403 };
  const previousArchive = async () => {
    try {
      const [existing] = await archive.getMetadata();
      return { status: existing.metadata?.source === source &&
        existing.metadata?.sourceGeneration === String(meta.generation) ? 200 : 409 };
    } catch (error) {
      if (Number(error.code) !== 404) throw error;
      return null;
    }
  };
  const previous = await previousArchive();
  if (previous) return previous;
  try {
    await bucket.file(source, { generation: meta.generation }).copy(archive, {
      preconditionOpts: { ifGenerationMatch: 0 },
      contentType: 'application/octet-stream',
      metadata: { source, sourceGeneration: String(meta.generation), archivedBy: uid },
    });
  } catch (error) {
    if (Number(error.code) !== 412) throw error;
    return await previousArchive() || { status: 409 };
  }
  return { status: 201 };
}
