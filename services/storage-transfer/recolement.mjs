const key = /^[A-Za-z0-9_-]{1,128}$/;
const requirements = new Set(['reception', 'lab-frais', 'lab-7', 'lab-28', 'lab-sol', 'lab-proctor',
  'lab-compactage', 'lab-autre', 'topo', 'listing-beton', 'autre']);

export function recolementTarget(path) {
  const match = /^\/v1\/quality-recolement\/([A-Za-z0-9_-]{1,128})\/([A-Za-z0-9_-]{1,128})\/(q_[A-Za-z0-9_-]{1,60})\/(w_[A-Za-z0-9_-]{1,60})\/([1-9][0-9]{0,8})$/.exec(path);
  if (!match) return null;
  const [, cid, pid, scope, work, revision] = match;
  return { cid, pid, scope, work, revision: Number(revision) };
}

const active = (deadline, now) => deadline == null ||
  (typeof deadline.toMillis === 'function' && deadline.toMillis() > now);
const contains = (list, value) => Array.isArray(list) && list.includes(value);

function mayReview({ user, org, member, project, mandate, delegate, work }, uid, target, now) {
  if (!user || user.companyId !== target.cid || user.blocked === true || !org || org.kind === 'perso' ||
      org.deleted || org.qualityV3 !== true || org.plan !== 'enterprise' || org.planStatus === 'suspendu' ||
      !active(org.accessUntil, now) || !project || project.deleted || !work || !mandate || !member ||
      !active(member.until, now) || !Number.isInteger(member.perms?.files) || member.perms.files < 3 ||
      (org.modsOff != null && !Array.isArray(org.modsOff)) || contains(org.modsOff, 'files')) return false;
  if (member.admin === true) return true;
  return member.service === 'qualite' && Number.isInteger(member.perms?.projet) && member.perms.projet >= 1 &&
    !contains(org.modsOff, 'projet') && (member.allProjects === true || contains(member.projects, target.pid)) &&
    (org.teamsVersion !== 1 || (project.teamEnabled ?? false) === false || contains(project.teamUids, uid)) &&
    delegate?.epoch === mandate.revision && delegate.read === true && delegate.review === true;
}

export async function attestRecolement(db, uid, target, timestamp) {
  const expected = target && recolementTarget('/v1/quality-recolement/' +
    [target.cid, target.pid, target.scope, target.work, target.revision].join('/'));
  if (typeof uid !== 'string' || !key.test(uid) || !expected) return { status: 400 };
  const { cid, pid, scope, work, revision } = expected;
  const orgPath = 'companies/' + cid, projectPath = orgPath + '/projects/' + pid;
  const mandatePath = projectPath + '/qualityMandates/' + scope, workPath = mandatePath + '/works/' + work;
  const dossier = db.doc(workPath + '/recolement/current');
  return db.runTransaction(async tx => {
    const get = async path => (await tx.get(db.doc(path))).data();
    const [user, org, member, project, mandate, delegate, article] = await Promise.all([
      get('users/' + uid), get(orgPath), get(orgPath + '/members/' + uid), get(projectPath),
      get(mandatePath), get(mandatePath + '/delegates/' + uid), get(workPath),
    ]);
    if (!mayReview({ user, org, member, project, mandate, delegate, work: article }, uid, expected, Date.now()))
      return { status: 403 };
    const draft = (await tx.get(dossier)).data();
    if (!draft || draft.revision !== revision || draft.state !== 'a-revoir' ||
        !Array.isArray(draft.history) || draft.event?.state !== 'a-revoir' ||
        !Number.isSafeInteger(article.revision) || !Number.isSafeInteger(mandate.revision))
      return { status: 409, reason: 'revision' };
    if (draft.author === uid || draft.event?.by === uid) return { status: 403 };
    const kinds = draft.requirements;
    if (!Array.isArray(kinds) || !kinds.length || kinds.length > requirements.size ||
        new Set(kinds).size !== kinds.length || kinds.some(kind => !requirements.has(kind)))
      return { status: 409, reason: 'exigences' };

    // La requête fait partie de la transaction : un ajout ou un nouveau visa
    // concurrent doit également invalider l'instantané.
    const evidence = await tx.get(db.collection(workPath + '/evidence').limit(31));
    if (evidence.size > 30) return { status: 409, reason: 'volume' };
    const links = evidence.docs.map(doc => ({ id: doc.id, row: doc.data() })).filter(link => kinds.includes(link.row.kind));
    if (kinds.some(kind => !links.some(link => link.row.kind === kind)) || links.some(({ id, row }) =>
      !key.test(row.file ?? '') || !Number.isSafeInteger(row.fileRevision) || row.fileRevision < 1 ||
      !Number.isSafeInteger(row.revision) || row.revision < 2 || row.state !== 'accepte' ||
      row.event?.state !== 'accepte' || !key.test(row.event.by ?? '') || row.event.by === row.author ||
      id !== row.kind + '__' + row.file)) return { status: 409, reason: 'pieces' };
    const files = new Map(await Promise.all([...new Set(links.map(link => link.row.file))].map(async id =>
      [id, await get(projectPath + '/m/files/r/files__' + id)])));
    if (links.some(({ row }) => {
      const file = files.get(row.file);
      return !file || file.deleted || file.projectId !== pid || file.store !== 'files' ||
        file.id !== row.file || file.updatedAt !== row.fileRevision;
    })) return { status: 409, reason: 'pieces' };
    const event = { by: uid, at: timestamp(), state: 'atteste-documentaire',
      reason: 'Contrôle serveur des pièces et des visas', requirements: kinds };
    const next = revision + 1;
    tx.create(db.doc(workPath + '/recolementAttestations/a_' + next), {
      by: uid, at: event.at, requirements: kinds, dossierRevision: next,
      workRevision: article.revision, mandateRevision: mandate.revision,
      evidence: links.map(({ id, row }) => ({ id, kind: row.kind, file: row.file,
        fileRevision: row.fileRevision, evidenceRevision: row.revision, reviewedBy: row.event.by })),
    });
    tx.update(dossier, { revision: next, state: event.state, event, history: [...draft.history, draft.event] });
    return { status: 201, revision: next };
  });
}
