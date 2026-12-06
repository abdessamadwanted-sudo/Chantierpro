import { randomUUID } from 'node:crypto';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { coordinates, mayTransfer } from './access.mjs';
import { recolementTarget } from './recolement.mjs';
import { libraryArchiveTarget } from './library-archive.mjs';

export const maxBytes = 50 * 1024 * 1024 - 1;

export function createHandler({ verify, readAccess, bucket, origins, recordQualityAttachment, attestRecolement, libraryArchive, timestamp }) {
  return async function handle(req, res) {
    const origin = req.headers.origin;
    const send = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(body === undefined ? undefined : JSON.stringify(body));
    };
    try {
      if (origin && !origins.has(origin)) return send(403);
      if (origin) {
        res.setHeader('access-control-allow-origin', origin);
        res.setHeader('vary', 'Origin');
      }
      if (req.method === 'OPTIONS' && origin) {
        res.setHeader('access-control-allow-methods', 'GET, HEAD, POST, DELETE');
        res.setHeader('access-control-allow-headers', 'Authorization, Content-Type, X-SiteTeam-Filename, X-SiteTeam-Evidence');
        return send(204);
      }
      const token = /^Bearer ([A-Za-z0-9_.-]+)$/.exec(req.headers.authorization ?? '')?.[1];
      if (!token) return send(401);
      const identity = await verify(token).catch(() => null);
      if (!identity?.uid || !/^[A-Za-z0-9_-]{1,128}$/.test(identity.uid)) return send(401);

      if (req.method === 'POST' && attestRecolement && req.url?.startsWith('/v1/quality-recolement/')) {
        const dossier = recolementTarget(req.url);
        if (!dossier || req.headers['transfer-encoding'] || Number(req.headers['content-length'] || 0) !== 0) return send(400);
        const { status, ...body } = await attestRecolement(identity.uid, dossier);
        return send(status, body);
      }

      if (libraryArchive && req.url?.startsWith('/v1/quality-library-archive/')) {
        const archive = libraryArchiveTarget(req.url);
        if (!archive || !['GET', 'HEAD', 'POST'].includes(req.method) ||
            req.headers['transfer-encoding'] || Number(req.headers['content-length'] || 0) !== 0) return send(400);
        const { status, file } = await libraryArchive(identity.uid, archive, req.method === 'POST' ? 'write' : 'read');
        if (!file || req.method === 'HEAD') return send(status, req.method === 'POST' && status < 300 ? { archived: true } : undefined);
        res.writeHead(status, { 'content-type': 'application/octet-stream', 'cache-control': 'no-store',
          'x-content-type-options': 'nosniff', 'content-disposition': 'attachment' });
        await pipeline(file.createReadStream(), res, { signal: AbortSignal.timeout(175_000) });
        return;
      }

      const path = /^\/v1\/objects\/(.+)$/.exec(req.url)?.[1];
      const target = path && coordinates(path);
      const write = req.method === 'POST' && target && !target.fid;
      const operation = write ? 'write' : req.method === 'GET' ? 'read' : req.method === 'DELETE' ? 'delete' : '';
      if (!target || !operation || (!write && !target.fid)) return send(404);

      const access = await readAccess(identity.uid, target);
      const service = target.quality ? 'qualite' : target.scope ?? (access.host?.svcKey || null);
      const module = target.quality ? 'quality-reception' : 'files';
      const input = { ...target, uid: identity.uid, service, operation, mod: 'files' };
      if (target.quality && (!recordQualityAttachment || operation !== 'write' && access.attachment?.sref !== path)) return send(403);
      if (!mayTransfer(access, input, Date.now())) return send(403);

      if (write) {
        let filename, evidence;
        if (target.quality) {
          try { filename = decodeURIComponent(req.headers['x-siteteam-filename'] || ''); }
          catch { return send(400); }
          if (!filename || filename.length > 120 || /[\x00-\x1f/\\]/.test(filename)) return send(400);
          evidence = req.headers['x-siteteam-evidence'];
          const mime = req.headers['content-type'] || '';
          if (evidence !== undefined &&
              !(evidence === 'pv' && mime === 'application/pdf' || evidence === 'photo' && /^image\/[a-z0-9.+-]+$/i.test(mime))) {
            return send(400);
          }
        }
        const maxMb = access.storageSettings.maxMb;
        const limitBytes = Number.isFinite(maxMb) && maxMb > 0 ? Math.min(maxBytes, Math.floor(maxMb * 1024 * 1024)) : maxBytes;
        const length = Number(req.headers['content-length']);
        if (Number.isFinite(length) && (length < 1 || length > limitBytes)) return send(413);
        const sref = path + '/vobj_' + randomUUID().replaceAll('-', '');
        const file = bucket.file(sref);
        let received = 0;
        const limit = new Transform({
          transform(chunk, _encoding, next) {
            received += chunk.length;
            if (received > limitBytes) return next(Object.assign(new Error('taille'), { status: 413 }));
            next(null, chunk);
          },
          flush(next) {
            next(received ? null : Object.assign(new Error('fichier vide'), { status: 400 }));
          },
        });
        // Garder la réponse HTTP disponible si le flux dépasse la limite.
        req.pipe(limit);
        try {
          await pipeline(limit, file.createWriteStream({
            resumable: false,
            metadata: { contentType: 'application/octet-stream', metadata: { service: service ?? '', module } },
            preconditionOpts: { ifGenerationMatch: 0 },
          }), { signal: AbortSignal.timeout(175_000) });
        } finally {
          req.unpipe(limit);
        }
        if (target.quality) {
          const registered = await recordQualityAttachment(identity.uid, target, 'write',
            { sref, filename, size: received, by: identity.uid, at: timestamp(), ...(evidence ? { evidence } : {}) });
          if (!registered) {
            await file.delete({ ignoreNotFound: true }).catch(() => {});
            return send(403);
          }
        }
        return send(201, { sref, ssize: received });
      }

      const file = bucket.file(path);
      const [meta] = await file.getMetadata();
      const registered = meta.metadata;
      if ((target.quality || target.scope || registered?.module) &&
          (registered?.module !== module || registered.service !== (service ?? ''))) return send(403);
      // L’objet historique reste au même chemin. La génération interdit de toucher un remplacement concurrent.
      const version = bucket.file(path, { generation: meta.generation });
      if (operation === 'delete') {
        if (target.quality && !await recordQualityAttachment(identity.uid, target, 'delete', { removedAt: timestamp() })) return send(403);
        await version.delete({ ifGenerationMatch: meta.generation });
        return send(204);
      }
      res.writeHead(200, {
        'content-type': 'application/octet-stream',
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
        'content-disposition': 'attachment',
      });
      await pipeline(version.createReadStream(), res, { signal: AbortSignal.timeout(175_000) });
    } catch (error) {
      if (res.headersSent || res.destroyed) return res.destroy();
      const status = error?.status ?? Number(error?.code);
      return send([400, 404, 409, 412, 413].includes(status) ? status : 503);
    }
  };
}
