/* SiteTeam — moteur de dossiers qualité (1.0.379)
 * Brique pure (navigateur + Node) : ZIP réel sans compression (originaux octet pour octet), ZIP64, CRC-32 et SHA-256
 * calculés par tranches (mémoire bornée), noms sûrs, collisions gérées, bordereau, manifeste, annulation.
 * Aucune dépendance. Les PDF (synthèse, compilé) et le XLSX sont produits par qdossier.js avec jsPDF / pdf-lib / fflate. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.QZip = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const enc = new TextEncoder();
  const SLICE = 1 << 20;                                   // 1 Mo : mémoire bornée quel que soit le fichier
  const U32 = 0xffffffff, U16 = 0xffff;

  // ---------- CRC-32 incrémental ----------
  const T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crcUpdate = (crc, b) => { let c = crc ^ -1; for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };

  // ---------- SHA-256 incrémental ----------
  const K = new Uint32Array([0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
  function Sha256() { this.h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]); this.buf = new Uint8Array(64); this.n = 0; this.len = 0; this.w = new Uint32Array(64); }
  Sha256.prototype._block = function (b, o) {
    const w = this.w, h = this.h;
    for (let i = 0; i < 16; i++) w[i] = (b[o + 4 * i] << 24) | (b[o + 4 * i + 1] << 16) | (b[o + 4 * i + 2] << 8) | b[o + 4 * i + 3];
    for (let i = 16; i < 64; i++) { const a = w[i - 15], c = w[i - 2]; w[i] = (((a >>> 7 | a << 25) ^ (a >>> 18 | a << 14) ^ (a >>> 3)) + w[i - 7] + ((c >>> 17 | c << 15) ^ (c >>> 19 | c << 13) ^ (c >>> 10)) + w[i - 16]) | 0; }
    let a = h[0], b1 = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
    for (let i = 0; i < 64; i++) {
      const t1 = (hh + ((e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = (((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + ((a & b1) ^ (a & c) ^ (b1 & c))) | 0;
      hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b1; b1 = a; a = (t1 + t2) | 0;
    }
    h[0] = (h[0] + a) | 0; h[1] = (h[1] + b1) | 0; h[2] = (h[2] + c) | 0; h[3] = (h[3] + d) | 0; h[4] = (h[4] + e) | 0; h[5] = (h[5] + f) | 0; h[6] = (h[6] + g) | 0; h[7] = (h[7] + hh) | 0;
  };
  Sha256.prototype.update = function (data) {
    this.len += data.length; let i = 0;
    if (this.n) { while (i < data.length && this.n < 64) this.buf[this.n++] = data[i++]; if (this.n === 64) { this._block(this.buf, 0); this.n = 0; } }
    for (; i + 64 <= data.length; i += 64) this._block(data, i);
    while (i < data.length) this.buf[this.n++] = data[i++];
  };
  Sha256.prototype.hex = function () {
    const bits = this.len * 8, pad = new Uint8Array(((this.len + 9 + 63) & ~63) - this.len);
    pad[0] = 0x80; const dv = new DataView(pad.buffer); dv.setUint32(pad.length - 8, Math.floor(bits / 4294967296)); dv.setUint32(pad.length - 4, bits >>> 0);
    const keep = this.len; this.update(pad); this.len = keep;
    return Array.from(this.h, x => (x >>> 0).toString(16).padStart(8, '0')).join('');
  };

  // ---------- Noms ----------
  const safe = (s, max = 80) => String(s == null || s === '' ? 'Sans_reference' : s).normalize('NFC').replace(/[\\/:*?"<>|#%\x00-\x1f]/g, '_').replace(/\s+/g, ' ').trim().replace(/^\.+|\.+$/g, '_').slice(0, max) || '_';
  const slug = (s, max = 40) => safe(s, max).replace(/[ ()]/g, '_').replace(/_+/g, '_');
  const extOf = (name, mime) => { const m = String(name || '').match(/\.([A-Za-z0-9]{1,5})$/); if (m) return m[1].toLowerCase(); return ({ 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic' })[mime] || 'bin'; };
  function uniquePath(used, path) {
    if (!used.has(path.toLowerCase())) { used.add(path.toLowerCase()); return path; }
    const dot = path.lastIndexOf('.'), base = dot > path.lastIndexOf('/') ? path.slice(0, dot) : path, ext = dot > path.lastIndexOf('/') ? path.slice(dot) : '';
    for (let i = 2; ; i++) { const p = `${base}_${i}${ext}`; if (!used.has(p.toLowerCase())) { used.add(p.toLowerCase()); return p; } }
  }
  const badPath = p => !p || p.startsWith('/') || /(^|\/)\.\.?(\/|$)/.test(p) || /[\x00-\x1f\\]/.test(p);

  // ---------- Lecture par tranches : CRC + SHA en une passe ----------
  async function digest(blob, { sha = true, signal, onBytes } = {}) {
    let crc = 0, h = sha ? new Sha256() : null;
    for (let o = 0; o < blob.size; o += SLICE) {
      if (signal && signal.aborted) throw abortError();
      const b = new Uint8Array(await blob.slice(o, Math.min(blob.size, o + SLICE)).arrayBuffer());
      crc = crcUpdate(crc, b); if (h) h.update(b); if (onBytes) onBytes(b.length);
    }
    return { crc, sha256: h ? h.hex() : null, size: blob.size };
  }
  const abortError = () => { const e = new Error('Annulé'); e.name = 'AbortError'; e.code = 'ABORT'; return e; };

  // ---------- ZIP (stockage sans compression : originaux octet pour octet) ----------
  const dosDT = d => { d = d instanceof Date && !isNaN(d) ? d : new Date(); const y = Math.max(1980, d.getFullYear()); return { t: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), d: ((y - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() }; };
  /** entries : [{ path, blob? | data?(Uint8Array|string), mtime? }]  →  { blob, files:[{path,size,crc,sha256}] }
   *  opt : { signal, onProgress({done,total,path}), forceZip64 (tests), sha256 (défaut true) } */
  async function zip(entries, opt = {}) {
    const { signal, onProgress, forceZip64 = false, sha = true } = opt;
    const parts = [], central = [], files = [], used = new Set(); let offset = 0, cdSize = 0;
    const totalBytes = entries.reduce((a, e) => a + (e.blob ? e.blob.size : e.data == null ? 0 : (typeof e.data === 'string' ? enc.encode(e.data).length : e.data.length)), 0); let done = 0;
    for (const e of entries) {
      if (signal && signal.aborted) throw abortError();
      if (badPath(e.path)) throw new Error('Chemin invalide : ' + e.path);
      const lp = e.path.toLowerCase(); if (used.has(lp)) throw new Error('Doublon : ' + e.path); used.add(lp);
      const blob = e.blob || new Blob([typeof e.data === 'string' ? enc.encode(e.data) : (e.data || new Uint8Array(0))]);
      const dg = e.dg || await digest(blob, { sha, signal, onBytes: n => { done += n; onProgress && onProgress({ done, total: totalBytes, path: e.path }); } });
      const name = enc.encode(e.path), big = forceZip64 || dg.size >= U32, off64 = forceZip64 || offset >= U32, tm = dosDT(e.mtime);
      const lx = big ? 20 : 0, lh = new Uint8Array(30 + name.length + lx), lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, big ? 45 : 20, true); lv.setUint16(6, 0x0800, true); lv.setUint16(8, 0, true); lv.setUint16(10, tm.t, true); lv.setUint16(12, tm.d, true);
      lv.setUint32(14, dg.crc, true); lv.setUint32(18, big ? U32 : dg.size, true); lv.setUint32(22, big ? U32 : dg.size, true); lv.setUint16(26, name.length, true); lv.setUint16(28, lx, true);
      lh.set(name, 30);
      if (big) { const x = 30 + name.length; lv.setUint16(x, 1, true); lv.setUint16(x + 2, 16, true); lv.setBigUint64(x + 4, BigInt(dg.size), true); lv.setBigUint64(x + 12, BigInt(dg.size), true); }
      const cx = (big ? 16 : 0) + (off64 ? 8 : 0), cx4 = cx ? 4 + cx : 0, ch = new Uint8Array(46 + name.length + cx4), cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, big || off64 ? 45 : 20, true); cv.setUint16(6, big || off64 ? 45 : 20, true); cv.setUint16(8, 0x0800, true); cv.setUint16(10, 0, true);
      cv.setUint16(12, tm.t, true); cv.setUint16(14, tm.d, true); cv.setUint32(16, dg.crc, true); cv.setUint32(20, big ? U32 : dg.size, true); cv.setUint32(24, big ? U32 : dg.size, true);
      cv.setUint16(28, name.length, true); cv.setUint16(30, cx4, true); cv.setUint32(42, off64 ? U32 : offset, true); ch.set(name, 46);
      if (cx4) { let x = 46 + name.length; cv.setUint16(x, 1, true); cv.setUint16(x + 2, cx, true); x += 4; if (big) { cv.setBigUint64(x, BigInt(dg.size), true); cv.setBigUint64(x + 8, BigInt(dg.size), true); x += 16; } if (off64) cv.setBigUint64(x, BigInt(offset), true); }
      parts.push(lh, blob); central.push(ch); offset += lh.length + dg.size; cdSize += ch.length;
      files.push({ path: e.path, size: dg.size, crc: dg.crc, sha256: dg.sha256 });
    }
    const n = entries.length, z64 = forceZip64 || n >= U16 || offset >= U32 || cdSize >= U32, tail = [];
    if (z64) {
      const r = new Uint8Array(56 + 20), v = new DataView(r.buffer);
      v.setUint32(0, 0x06064b50, true); v.setBigUint64(4, 44n, true); v.setUint16(12, 45, true); v.setUint16(14, 45, true); v.setBigUint64(24, BigInt(n), true); v.setBigUint64(32, BigInt(n), true); v.setBigUint64(40, BigInt(cdSize), true); v.setBigUint64(48, BigInt(offset), true);
      v.setUint32(56, 0x07064b50, true); v.setUint32(60, 0, true); v.setBigUint64(64, BigInt(offset + cdSize), true); v.setUint32(72, 1, true);
      tail.push(r);
    }
    const end = new Uint8Array(22), ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, z64 ? U16 : n, true); ev.setUint16(10, z64 ? U16 : n, true); ev.setUint32(12, z64 ? U32 : cdSize, true); ev.setUint32(16, z64 ? U32 : offset, true);
    return { blob: new Blob([...parts, ...central, ...tail, end], { type: 'application/zip' }), files, zip64: z64 };
  }

  // ---------- Dossier qualité : arborescence, nommage, bordereau, manifeste ----------
  const CATS = [
    { key: 'photo', label: 'Photo réserve', short: 'PhotoReserve', kind: 'photo' }, { key: 'retour', label: 'Photo retour', short: 'PhotoRetour', kind: 'photo' },
    { key: 'croquis', label: 'Croquis', short: 'Croquis', kind: 'sketch' }, { key: 'topo', label: 'Fiche Topo', short: 'FicheTopo', kind: 'doc' }, { key: 'impl', label: 'Implantation', short: 'Implantation', kind: 'doc' },
    { key: 'labo', label: 'Fiche Labo', short: 'FicheLabo', kind: 'doc' }, { key: 'listing', label: 'Listing', short: 'Listing', kind: 'doc' }, { key: 'pv', label: 'PV', short: 'PV', kind: 'doc' }];
  const DOC_STATES = { absent: 'Absent', todo: 'À contrôler', ok: 'Complet', nc: 'Non conforme', na: 'N/A', part: 'Incomplet' };
  const ymd = d => String(d || '').replace(/-/g, '').slice(0, 8) || 'sansdate';
  const ouvrageRef = o => slug(o.element || o.name || o.id, 30);
  const zoneTag = z => { const s = String(z == null ? '' : z).trim(); return /^\d+$/.test(s) ? 'Z' + s.padStart(2, '0') : slug(s || 'SansZone', 12); };
  const cell = x => { let s = String(x == null ? '' : x); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const csvLine = a => a.map(cell).join(';');
  const BORD_COLS = ['Projet', 'Date', 'Zone', 'Niveau', 'Ouvrage', 'Statut ouvrage', 'Catégorie', 'État pièce', 'Fichier dans le dossier', 'Nom d’origine', 'Type', 'Taille (octets)', 'SHA-256', 'Observation'];

  /** items : [{ id, projectName, date, zone, niv, element, status, obs, row(any), docs:{ [catKey]:{ state, files:[{id,name,mime,blob?,missing?,reason?,author?,at?}] } } }]
   *  opt : { project, mode:'complet'|'pieces'|'photos'|'selection', cats:[keys], signal, onProgress, forceZip64, extra:[{path,data|blob}] , pdfSummary(manifest)->Uint8Array, pdfCompiled(files)->Uint8Array, xlsx(rows,cols)->Uint8Array }
   *  → { blob, manifest, missing, stats } */
  async function buildDossier(items, opt = {}) {
    const mode = opt.mode || 'complet', want = new Set(opt.cats || CATS.map(c => c.key));
    const used = new Set(), entries = [], manifest = [], missing = [], bord = [], pickFor = [];
    const proj = safe(opt.project || 'Projet', 60), now = new Date();
    const cats = CATS.filter(c => want.has(c.key) && (mode !== 'photos' || c.kind === 'photo' || c.kind === 'sketch'));
    for (const it of items) {
      const base = [proj, safe(it.zone ? 'Zone ' + it.zone : 'Sans zone', 40), safe(it.niv || 'Sans niveau', 40), safe((it.element || it.id) + '_' + String(it.id || '').slice(-4), 70), ...(it.step ? [safe(it.step, 40)] : [])].join('/');
      if (mode === 'complet') entries.push({ path: uniquePath(used, base + '/00_identification.json'), data: JSON.stringify({ id: it.id, projet: opt.project || '', date: it.date, zone: it.zone, niveau: it.niv, ouvrage: it.element, statut: it.status, observation: it.obs || '', classe: it.classe || '', historique: it.hist || [], controles: it.ctl || {} }, null, 2) });
      for (const c of cats) {
        const d = (it.docs && it.docs[c.key]) || { state: 'absent', files: [] }, ok = [];
        const state = DOC_STATES[d.state] || d.state || 'Absent';
        if (!d.files.length) { missing.push({ ouvrage: it.element, zone: it.zone, niv: it.niv, cat: c.label, raison: d.state === 'na' ? 'N/A' : 'Aucune pièce' }); bord.push([opt.project, it.date, it.zone, it.niv, it.element, it.status, c.label, state, '', '', '', '', '', it.obs || '']); continue; }
        d.files.forEach((f, i) => {
          if (!f.blob) { missing.push({ ouvrage: it.element, zone: it.zone, niv: it.niv, cat: c.label, fichier: f.name, raison: f.reason || 'Fichier inaccessible sur cet appareil' }); bord.push([opt.project, it.date, it.zone, it.niv, it.element, it.status, c.label, 'Inaccessible', '', f.name || '', f.mime || '', '', '', f.reason || '']); return; }
          const ext = extOf(f.name, f.mime || f.blob.type), rev = 'R' + String(i + 1).padStart(2, '0');
          const nm = `${zoneTag(it.zone)}_${slug(it.niv || 'NIV', 12)}_${ouvrageRef(it)}_${c.short}_${ymd(it.date)}_${rev}.${ext}`;
          const path = uniquePath(used, `${base}/${safe(c.label)}/${nm}`);
          entries.push({ path, blob: f.blob, expect: f.sha256 }); ok.push(path);
          manifest.push({ ouvrage: it.element, ouvrageId: it.id, zone: it.zone, niveau: it.niv, date: it.date, categorie: c.label, etat: state, chemin: path, nomOrigine: f.name || '', mime: f.mime || f.blob.type || '', taille: f.blob.size, revision: rev, auteur: f.author || '', ajouteLe: f.at || '' });
        });
      }
    }
    if (opt.dryRun) return { plan: entries.filter(e => e.blob).map(e => ({ path: e.path, size: e.blob.size })).concat(mode === 'complet' ? [{ path: '00_Manifeste.json', size: 0 }, { path: '00_Bordereau.csv', size: 0 }, { path: '00_Bordereau.xlsx', size: 0 }, { path: '00_Synthese.pdf', size: 0 }] : [{ path: '00_Manifeste.json', size: 0 }, { path: '00_Bordereau.csv', size: 0 }]), missing, stats: { pieces: manifest.length, bytes: entries.reduce((n, e) => n + (e.blob ? e.blob.size : 0), 0) } };
    if (!entries.some(e => e.blob) && !opt.allowEmpty) { const e = new Error('Aucune pièce à exporter'); e.code = 'EMPTY'; e.missing = missing; throw e; }
    // pièces : CRC-32 + SHA-256 en une seule passe (tranches de 1 Mo), réutilisés par le ZIP
    const total = entries.reduce((n, e) => n + (e.blob ? e.blob.size : 0), 0); let done = 0;
    for (const e of entries) if (e.blob) e.dg = await digest(e.blob, { signal: opt.signal, onBytes: n => { done += n; opt.onProgress && opt.onProgress({ done, total, path: e.path }); } });
    const z1 = { files: entries.filter(e => e.dg).map(e => ({ path: e.path, size: e.dg.size, crc: e.dg.crc, sha256: e.dg.sha256 })) };
    const byPath = new Map(z1.files.map(f => [f.path, f]));
    const expect = new Map(entries.filter(e => e.expect).map(e => [e.path, e.expect]));
    manifest.forEach(m => { const f = byPath.get(m.chemin); m.sha256 = f.sha256; m.integrite = expect.has(m.chemin) ? (expect.get(m.chemin) === f.sha256 ? 'conforme à l’import' : 'ALTÉRÉ depuis l’import') : 'non vérifiable (import ancien)'; if (m.integrite[0] === 'A') missing.push({ ouvrage: m.ouvrage, zone: m.zone, niv: m.niveau, cat: m.categorie, fichier: m.nomOrigine, raison: 'Empreinte différente de celle enregistrée à l’import (fichier altéré)' }); m.crc32 = f.crc.toString(16).padStart(8, '0'); bord.push([opt.project, m.date, m.zone, m.niveau, m.ouvrage, '', m.categorie, m.etat, m.chemin, m.nomOrigine, m.mime, m.taille, m.sha256, '']); });
    const extra = [];
    const man = { genereLe: now.toISOString(), projet: opt.project || '', mode, ouvrages: items.length, pieces: manifest.length, absentesOuInaccessibles: missing.length, pieces_detail: manifest, manquants: missing };
    extra.push({ path: '00_Manifeste.json', data: JSON.stringify(man, null, 2) });
    extra.push({ path: '00_Bordereau.csv', data: '﻿' + [csvLine(BORD_COLS), ...bord.map(csvLine)].join('\r\n') });
    if (missing.length) extra.push({ path: '00_Pieces_manquantes.csv', data: '﻿' + [csvLine(['Ouvrage', 'Zone', 'Niveau', 'Catégorie', 'Fichier', 'Raison']), ...missing.map(m => csvLine([m.ouvrage, m.zone, m.niv, m.cat, m.fichier || '', m.raison]))].join('\r\n') });
    if (mode === 'complet' || mode === 'selection') {
      if (opt.xlsx) { try { extra.push({ path: '00_Bordereau.xlsx', data: opt.xlsx(bord, BORD_COLS) }); } catch (e) { missing.push({ cat: 'Bordereau XLSX', raison: String(e.message || e) }); } }
      if (opt.pdfSummary) { try { extra.push({ path: '00_Synthese.pdf', data: await opt.pdfSummary(man) }); } catch (e) { missing.push({ cat: 'Synthèse PDF', raison: String(e.message || e) }); } }
      if (opt.pdfCompiled) { try { const pdf = await opt.pdfCompiled(entries.filter(e => e.blob && /\.(pdf|jpe?g|png)$/i.test(e.path))); if (pdf) extra.push({ path: '00_Dossier_compile.pdf', data: pdf }); } catch (e) { missing.push({ cat: 'PDF compilé', raison: String(e.message || e) }); } }
    }
    for (const x of opt.extra || []) extra.push(x);
    const all = entries.concat(extra.map(x => ({ path: uniquePath(used, x.path), data: x.data, blob: x.blob })));
    const z2 = await zip(all, { signal: opt.signal, onProgress: opt.onProgress, forceZip64: opt.forceZip64, sha: false });
    return { blob: z2.blob, manifest: man, missing, stats: { entries: all.length, pieces: manifest.length, bytes: z2.blob.size, zip64: z2.zip64 } };
  }
  return { zip, digest, Sha256, crcUpdate, safe, slug, extOf, uniquePath, buildDossier, CATS, DOC_STATES, BORD_COLS, zoneTag, abortError, SLICE };
});
