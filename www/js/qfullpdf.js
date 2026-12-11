/* PDF complet avec annexes originales (SiteTeam V7).
 * Synthèse + sommaire + un chapitre par ouvrage ; pour chaque catégorie, un bandeau de séparation au titre exact puis TOUTES les pages des originaux.
 * - Les originaux ne sont jamais rognés : chaque page est incorporée telle quelle dans une page un peu plus haute (bande de pagination).
 * - Pièces illisibles / protégées / format non pris en charge : page « pièce non intégrée » (jamais d'omission silencieuse).
 * - Signets (plan du document) et pagination « Page X / N ». Aucune mention « généré ».
 * Module pur (PDFLib injectée) : testable sous Node. */
(function (root, factory) {
  const m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m; else root.QFull = m;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const A4 = [595.28, 841.89], STRIP = 26, M = 40;
  const CYAN = [0.03, 0.55, 0.65], NAVY = [0.07, 0.22, 0.28], TXT = [0.12, 0.2, 0.25];
  const lat = s => String(s == null ? '' : s).normalize('NFC').replace(/œ/g, 'oe').replace(/Œ/g, 'OE').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/ /g, ' ').replace(/[^\x20-\xFF]/g, '?');
  const isPdf = f => /pdf/i.test(f.mime || '') || /\.pdf$/i.test(f.name || '');
  const isJpg = (f, b) => /jpe?g/i.test(f.mime || '') || (b && b[0] === 0xFF && b[1] === 0xD8);
  const isPng = (f, b) => /png/i.test(f.mime || '') || (b && b[0] === 0x89 && b[1] === 0x50);

  function wrap(font, text, size, maxW) {
    const out = []; let line = '';
    for (const w of lat(text).split(/\s+/)) {
      const t = line ? line + ' ' + w : w;
      if (font.widthOfTextAtSize(t, size) <= maxW) line = t;
      else { if (line) out.push(line); let x = w; while (font.widthOfTextAtSize(x, size) > maxW && x.length > 1) { let n = x.length - 1; while (n > 1 && font.widthOfTextAtSize(x.slice(0, n), size) > maxW) n--; out.push(x.slice(0, n)); x = x.slice(n); } line = x; }
    }
    if (line) out.push(line); return out;
  }

  /** chapters : [{ title, sub, sections:[{ title, files:[{name, mime, blob}] }] }] ; opts : { PDFLib, summaryBytes, meta:{project,company,periodLabel}, toJpeg, signal, onProgress } */
  async function build(chapters, opts) {
    const { PDFLib } = opts, { PDFDocument, StandardFonts, rgb, PDFName, PDFString, PDFNumber, PDFDict, PDFArray } = PDFLib;
    const check = () => { if (opts.signal && opts.signal.aborted) { const e = new Error('Annulé'); e.name = 'AbortError'; throw e; } };
    const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const meta = opts.meta || {};
    // 1. synthèse (jsPDF) recopiée telle quelle
    let nSummary = 0;
    if (opts.summaryBytes) { const sd = await PDFDocument.load(opts.summaryBytes); const pgs = await doc.copyPages(sd, sd.getPageIndices()); pgs.forEach(p => doc.addPage(p)); nSummary = pgs.length; }
    // 2. contenu : pages ajoutées à la suite, entrées de sommaire/signets enregistrées avec leur index de page
    const toc = [], footers = [], unreadable = []; let nFiles = 0, nPages = 0, done = 0;
    const totalFiles = chapters.reduce((n, c) => n + c.sections.reduce((m, s) => m + s.files.length, 0), 0);
    const banner = (title, sub, level, extra) => {
      const p = doc.addPage(A4), { width: W, height: H } = p.getSize();
      p.drawRectangle({ x: 0, y: 0, width: W, height: H, color: rgb(0.96, 0.98, 0.99) });
      p.drawRectangle({ x: 0, y: H * 0.5 - 6, width: W, height: 78, color: rgb(...(level === 0 ? NAVY : CYAN)) });
      const lines = wrap(bold, title, level === 0 ? 24 : 20, W - 2 * M - 30);
      lines.slice(0, 3).forEach((l, i) => p.drawText(l, { x: M + 14, y: H * 0.5 + 44 - i * 26, size: level === 0 ? 24 : 20, font: bold, color: rgb(1, 1, 1) }));
      let y = H * 0.5 - 30;
      if (sub) wrap(font, sub, 13, W - 2 * M).slice(0, 4).forEach(l => { p.drawText(l, { x: M, y, size: 13, font, color: rgb(...TXT) }); y -= 18; });
      (extra || []).slice(0, 14).forEach(l => { p.drawText(lat(l), { x: M, y, size: 11, font, color: rgb(...TXT) }); y -= 15; });
      footers.push({ page: p, strip: false });
      return p;
    };
    const entry = (level, title, page) => toc.push({ level, title, page });
    for (const ch of chapters) {
      check();
      const cp = banner(ch.title, ch.sub, 0); entry(0, ch.title, cp);
      for (const sec of ch.sections) {
        const stitle = `${sec.title}`;
        const sp = banner(stitle, ch.title + (ch.sub ? ' - ' + ch.sub : ''), 1, [sec.files.length + ' fichier(s)']); entry(1, stitle, sp);
        for (const f of sec.files) {
          check(); nFiles++;
          const before = doc.getPageCount();
          try {
            if (!f.blob) throw new Error('fichier absent du téléphone');
            const buf = new Uint8Array(await f.blob.arrayBuffer());
            if (isPdf(f) || (buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44)) {
              let src; try { src = await PDFDocument.load(buf); } catch (e) { throw new Error(/encrypt/i.test(String(e && e.message)) ? 'PDF protégé par mot de passe' : 'PDF illisible'); }
              for (const idx of src.getPageIndices()) {
                const sp0 = src.getPage(idx), rot = sp0.getRotation().angle % 360;
                if (rot === 0) {
                  const emb = await doc.embedPage(sp0), w = emb.width, h = emb.height, np = doc.addPage([w, h + STRIP]);
                  np.drawPage(emb, { x: 0, y: STRIP, width: w, height: h }); footers.push({ page: np, strip: true });
                } else { const [cpy] = await doc.copyPages(src, [idx]); doc.addPage(cpy); footers.push({ page: cpy, strip: false, corner: true }); }
              }
            } else {
              let img; const b = buf;
              if (isJpg(f, b)) img = await doc.embedJpg(b); else if (isPng(f, b)) img = await doc.embedPng(b);
              else if (opts.toJpeg) { const jb = await opts.toJpeg(f.blob); img = await doc.embedJpg(new Uint8Array(jb && jb.arrayBuffer ? await jb.arrayBuffer() : jb)); }
              else throw new Error('format d\'image non pris en charge dans le PDF (original conservé dans le ZIP)');
              const maxW = A4[0], maxH = A4[1] - STRIP, s = Math.min(1, maxW / img.width, maxH / img.height) || 1, w = img.width * s, h = img.height * s;
              const np = doc.addPage([Math.max(w, 200), Math.max(h, 120) + STRIP]); np.drawImage(img, { x: (np.getWidth() - w) / 2, y: STRIP, width: w, height: h }); footers.push({ page: np, strip: true });
            }
            nPages += doc.getPageCount() - before;
            const first = doc.getPage(before); entry(2, f.name || 'fichier', first);
          } catch (e) {
            unreadable.push({ title: sec.title, name: f.name, why: String(e && e.message || e) });
            const p = banner('Pièce non intégrée', (f.name || 'fichier'), 1, ['Motif : ' + (e && e.message || e), 'L\'original reste disponible dans le dossier ZIP.']); entry(2, (f.name || 'fichier') + ' (non intégré)', p);
          }
          done++; opts.onProgress && opts.onProgress({ done, total: totalFiles, path: f.name });
        }
      }
    }
    // 3. sommaire (inséré après la synthèse)
    const rowsPer = 40, nToc = Math.max(1, Math.ceil(toc.length / rowsPer));
    const pageIndexOf = (p) => doc.getPages().indexOf(p);
    const tocPages = [];
    for (let i = 0; i < nToc; i++) { const p = doc.insertPage(nSummary + i, A4); tocPages.push(p); }
    const all = doc.getPages();
    tocPages.forEach((p, ti) => {
      const { width: W, height: H } = p.getSize();
      p.drawText(lat(ti === 0 ? 'Sommaire' : 'Sommaire (suite)'), { x: M, y: H - 60, size: 22, font: bold, color: rgb(...NAVY) });
      p.drawLine({ start: { x: M, y: H - 70 }, end: { x: W - M, y: H - 70 }, thickness: 1.2, color: rgb(...CYAN) });
      let y = H - 96;
      toc.slice(ti * rowsPer, (ti + 1) * rowsPer).forEach(t => {
        const n = all.indexOf(t.page) + 1, ind = M + t.level * 16, size = t.level === 0 ? 11 : 9.5, f = t.level === 0 ? bold : font;
        let txt = lat(t.title); while (txt.length > 4 && f.widthOfTextAtSize(txt, size) > W - ind - M - 40) txt = txt.slice(0, -2);
        p.drawText(txt === lat(t.title) ? txt : txt + '...', { x: ind, y, size, font: f, color: rgb(...TXT) });
        const ns = String(n); p.drawText(ns, { x: W - M - f.widthOfTextAtSize(ns, size), y, size, font: f, color: rgb(...TXT) }); y -= t.level === 0 ? 17 : 14;
      });
      footers.push({ page: p, strip: false });
    });
    // 4. pagination « Page X / N » (pages de la synthèse comprises)
    const N = doc.getPageCount(), pages = doc.getPages();
    for (let i = 0; i < nSummary; i++) footers.push({ page: pages[i], strip: false, small: true });
    for (const f of footers) {
      const i = pages.indexOf(f.page); if (i < 0) continue; const w = f.page.getWidth(); const t = `Page ${i + 1} / ${N}`, sz = 8;
      const label = [meta.project, meta.periodLabel].filter(Boolean).map(lat).join('  -  ');
      if (f.strip) { f.page.drawText(lat(t), { x: w - M - font.widthOfTextAtSize(t, sz), y: 9, size: sz, font, color: rgb(...TXT) }); if (label) f.page.drawText(label.slice(0, 90), { x: M, y: 9, size: sz, font, color: rgb(...TXT) }); }
      else if (f.corner) f.page.drawText(t, { x: w - M - font.widthOfTextAtSize(t, sz), y: 4, size: sz, font, color: rgb(0.3, 0.3, 0.3) });
      else if (!f.small) { f.page.drawText(lat(t), { x: w - M - font.widthOfTextAtSize(t, sz), y: 18, size: sz, font, color: rgb(...TXT) }); if (label) f.page.drawText(label.slice(0, 90), { x: M, y: 18, size: sz, font, color: rgb(...TXT) }); }
    }
    // 5. signets (plan du document) : niveaux 0 / 1 / 2
    try {
      const ctx = doc.context, root0 = ctx.obj({}), rootRef = ctx.register(root0);
      const nodes = toc.map(t => ({ t, ref: ctx.nextRef(), dict: ctx.obj({}), kids: [], parent: null }));
      const stack = [];
      nodes.forEach(n => { while (stack.length && stack[stack.length - 1].t.level >= n.t.level) stack.pop(); n.parent = stack.length ? stack[stack.length - 1] : null; (n.parent ? n.parent.kids : (root0.__top = root0.__top || [])).push(n); stack.push(n); });
      const top = root0.__top || []; delete root0.__top;
      nodes.forEach(n => {
        const d = n.dict; d.set(PDFName.of('Title'), PDFString.of(lat(n.t.title).slice(0, 120)));
        d.set(PDFName.of('Parent'), n.parent ? n.parent.ref : rootRef);
        d.set(PDFName.of('Dest'), ctx.obj([n.t.page.ref, PDFName.of('Fit')]));
        const sibs = n.parent ? n.parent.kids : top, i = sibs.indexOf(n);
        if (i > 0) d.set(PDFName.of('Prev'), sibs[i - 1].ref); if (i < sibs.length - 1) d.set(PDFName.of('Next'), sibs[i + 1].ref);
        if (n.kids.length) { d.set(PDFName.of('First'), n.kids[0].ref); d.set(PDFName.of('Last'), n.kids[n.kids.length - 1].ref); d.set(PDFName.of('Count'), PDFNumber.of(n.kids.length)); }
        ctx.assign(n.ref, d);
      });
      if (top.length) {
        root0.set(PDFName.of('Type'), PDFName.of('Outlines')); root0.set(PDFName.of('First'), top[0].ref); root0.set(PDFName.of('Last'), top[top.length - 1].ref); root0.set(PDFName.of('Count'), PDFNumber.of(nodes.length));
        doc.catalog.set(PDFName.of('Outlines'), rootRef);
      }
    } catch (e) { /* signets facultatifs : le sommaire reste présent */ }
    doc.setTitle(lat((meta.project || 'Dossier') + ' - Dossier qualité')); doc.setCreator('SiteTeam');
    const bytes = await doc.save();
    return { bytes, pages: N, files: nFiles, originalPages: nPages, summaryPages: nSummary, tocPages: nToc, unreadable };
  }
  return { build, lat };
});
