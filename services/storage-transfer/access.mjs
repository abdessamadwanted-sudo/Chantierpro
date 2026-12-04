const key = /^[a-zA-Z0-9_-]{1,128}$/;
const modules = new Set(['files', 'plans', 'photos']);
const deadline = (value, now) => value == null || (typeof value.toMillis === 'function' && value.toMillis() > now);
const live = (space, config, now) => space && !space.deleted && space.planStatus !== 'suspendu' &&
  deadline(space.accessUntil, now) && (space.kind !== 'perso' || !config?.inviteOnly || space.allowed === true);
const assigned = (member, pid) => member.allProjects === true || (Array.isArray(member.projects) && member.projects.includes(pid));
const level = (permissions, mod, min) => Number.isInteger(permissions?.[mod]) && permissions[mod] >= min;

export function coordinates(path) {
  const parts = path.split('/');
  if (!parts.every(part => key.test(part)) || parts[0] !== 'companies' || parts[2] !== 'projects') return null;
  const [_, cid, _projects, pid] = parts;
  if (parts[4] === 'qualityReceptionFiles' && [8, 9].includes(parts.length)) {
    const [subject, hex, rid, fid] = parts.slice(5);
    if (!/^(?:[a-f0-9]{2}){1,60}$/.test(hex) || fid && !/^vobj_[a-f0-9]{32}$/.test(fid)) return null;
    let zone;
    try { zone = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(hex, 'hex')); }
    catch { return null; }
    if (!zone || zone.includes('/') || zone === '.' || zone === '..') return null;
    return { cid, pid, fid, scope: null, quality: { subject, zone, rid } };
  }
  if (parts[4] === 'files' && [5, 6].includes(parts.length)) return { cid, pid, fid: parts[5], scope: null };
  if (parts[4] === 'services' && parts[6] === 'files' && [7, 8].includes(parts.length)) {
    return { cid, pid, fid: parts[7], scope: parts[5] };
  }
  return null;
}

function qualityAccess(data, input, now, min) {
  const { user, host, project, member, owner, ownerProfile, day, targetScope, actorScope, attachment } = data;
  const { uid, cid, pid, operation, quality, fid } = input;
  const { subject, zone } = quality;
  const limited = host.teamsVersion === 1 && project.teamEnabled === true;
  if (user.companyId !== cid || host.qualityV3 !== true || !['business', 'enterprise'].includes(host.plan) || member.service !== 'qualite' ||
      host.modsOff?.includes('reception') || host.modsOff?.includes('files') || !level(member.perms, 'reception', min) ||
      !day || day.deleted || !targetScope?.zones?.includes(zone) ||
      (!member.admin && (!assigned(member, pid) || limited && !project.teamUids?.includes(uid)))) return false;
  if (fid && (!attachment || attachment.removedAt)) return false;
  if (uid === subject) {
    return operation === 'read' || ['brouillon', 'a_corriger'].includes(day.workflow?.last?.state ?? 'brouillon');
  }
  if (operation !== 'read' || owner?.service !== 'qualite' || ownerProfile?.blocked === true || !deadline(owner.until, now) ||
      !assigned(owner, pid) || limited && !project.teamUids?.includes(subject)) return false;
  return targetScope.revision > 0 ? targetScope.reviewerUid === uid : !!actorScope?.supervised?.[subject]?.zones?.includes(zone);
}

export function mayTransfer(data, input, now) {
  const { user, host, active, project, member, partner, config, serviceScope, serviceGrant, storagePolicy, storageSettings } = data;
  const { uid, cid, pid, mod, operation, scope } = input;
  const min = operation === 'read' ? 1 : ['write', 'delete'].includes(operation) ? 2 : 0;
  if (!min || storageSettings?.storage !== true || !modules.has(mod) || !user || user.blocked === true || !project || project.deleted ||
      !live(host, config, now) || !live(active, config, now) || !member || !deadline(member.until, now) ||
      !level(member.perms, mod, min)) return false;

  if (input.quality) return qualityAccess(data, input, now, min);

  // En espace autonome, le périmètre de service vient du document d’organisation.
  const service = host.svcKey || null;
  if ((service !== null && !key.test(service)) || (host.kind === 'service' && service === null) ||
      input.service !== (scope ?? service)) return false;
  if (scope) {
    if (service && scope !== service) return false;
    if (serviceScope?.enabled !== true || serviceGrant?.organizationId !== user.companyId ||
        !deadline(serviceGrant.until, now) || !level(serviceGrant.perms, mod, min)) return false;
  } else if (operation === 'write' && storagePolicy?.requireService === true) return false;

  if (user.companyId !== cid) {
    return partner?.status === 'actif' && assigned(member, pid) && level(partner.mods, mod, min);
  }
  const admin = member.admin === true;
  const limitedTeam = host.teamsVersion === 1 && !['basic', 'pro', 'personnel'].includes(host.plan ?? 'basic') &&
    project.teamEnabled === true;
  return (admin || assigned(member, pid)) && (!limitedTeam || admin ||
    (Array.isArray(project.teamUids) && project.teamUids.includes(uid)));
}

function attachmentPath({ cid, pid, quality }, fid) {
  return `companies/${cid}/projects/${pid}/qualityReceptionMembers/${quality.subject}/zones/${quality.zone}/receptions/${quality.rid}/qualityUploads/${fid}`;
}

async function readAccessIn(db, tx, uid, target) {
  const { cid, pid, scope, quality, fid } = target;
  const get = async path => (await tx.get(db.doc(path))).data();
  const user = await get('users/' + uid);
  if (!key.test(user?.companyId ?? '')) return { user };
  const org = 'companies/' + cid, activeOrg = 'companies/' + user.companyId;
  const projectPath = org + '/projects/' + pid;
  const scopePath = scope ? projectPath + '/storageServices/' + scope : null;
  const [host, active, project, member, partner, config, storageSettings, storagePolicy, serviceScope, serviceGrant] = await Promise.all([
    get(org), activeOrg === org ? Promise.resolve(null) : get(activeOrg), get(projectPath),
    get(activeOrg + '/members/' + uid),
    activeOrg === org ? Promise.resolve(null) : get(projectPath + '/partners/' + user.companyId),
    get('config/app'), get('config/services'), get(projectPath + '/storagePolicy/default'),
    scopePath ? get(scopePath) : Promise.resolve(null),
    scopePath ? get(scopePath + '/members/' + uid) : Promise.resolve(null),
  ]);
  const result = { user, host, active: activeOrg === org ? host : active, project, member, partner, config,
    storagePolicy, serviceScope, serviceGrant, storageSettings };
  if (!quality || user.companyId !== cid) return result;
  const { subject, zone, rid } = quality;
  const [owner, ownerProfile, day, targetScope, actorScope, attachment] = await Promise.all([
    get(org + '/members/' + subject), get('users/' + subject),
    get(projectPath + '/qualityReceptionMembers/' + subject + '/zones/' + zone + '/receptions/' + rid),
    get(projectPath + '/qualityReceptionScopes/' + subject),
    uid !== subject ? get(projectPath + '/qualityReceptionScopes/' + uid) : Promise.resolve(null),
    fid ? get(attachmentPath(target, fid)) : Promise.resolve(null),
  ]);
  return { ...result, owner, ownerProfile, day, targetScope, actorScope, attachment };
}

export async function readAccess(db, uid, target) {
  return db.runTransaction(tx => readAccessIn(db, tx, uid, target), { readOnly: true });
}

export async function recordQualityAttachment(db, uid, target, operation, value) {
  return db.runTransaction(async tx => {
    const access = await readAccessIn(db, tx, uid, target);
    if (!mayTransfer(access, { ...target, uid, mod: 'files', operation }, Date.now())) return false;
    const ref = db.doc(attachmentPath(target, target.fid || value.sref.split('/').at(-1)));
    if (operation === 'write') tx.create(ref, value);
    else tx.update(ref, { removedAt: value.removedAt, removedBy: uid });
    return true;
  });
}
