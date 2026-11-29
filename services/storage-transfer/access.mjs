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
  if (parts[4] === 'files' && [5, 6].includes(parts.length)) return { cid, pid, fid: parts[5], scope: null };
  if (parts[4] === 'services' && parts[6] === 'files' && [7, 8].includes(parts.length)) {
    return { cid, pid, fid: parts[7], scope: parts[5] };
  }
  return null;
}

export function mayTransfer(data, input, now) {
  const { user, host, active, project, member, partner, config, serviceScope, serviceGrant, storagePolicy, storageSettings } = data;
  const { uid, cid, pid, mod, operation, scope } = input;
  const min = operation === 'read' ? 1 : ['write', 'delete'].includes(operation) ? 2 : 0;
  if (!min || storageSettings?.storage !== true || !modules.has(mod) || !user || user.blocked === true || !project || project.deleted ||
      !live(host, config, now) || !live(active, config, now) || !member || !deadline(member.until, now) ||
      !level(member.perms, mod, min)) return false;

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

export async function readAccess(db, uid, { cid, pid, scope }) {
  return db.runTransaction(async tx => {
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
    return { user, host, active: activeOrg === org ? host : active, project, member, partner, config,
      storagePolicy, serviceScope, serviceGrant, storageSettings };
  }, { readOnly: true });
}
