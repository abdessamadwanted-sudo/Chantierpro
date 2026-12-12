/* SiteTeam — écriture XLSX native (1.0.381) : styles, dates réelles, filtre automatique, volets figés, mise en forme conditionnelle,
 * impression paysage avec titres répétés, formules de synthèse, liens relatifs. Brique pure (navigateur + Node), dépend de fflate (injecté).
 * Les textes saisis par les utilisateurs sont neutralisés contre l'injection de formules (=, +, -, @ en tête → apostrophe). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.QXlsx = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const X = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, '');
  const colName = i => { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; };
  /** Texte saisi → texte sûr : une valeur qui commencerait par une formule est préfixée d'une apostrophe (les nombres purs restent intacts). */
  const neutral = v => { const s = String(v == null ? '' : v); return /^[=+\-@\t\r]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s) ? "'" + s : s; };
  const serial = ymd => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ymd || '')); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000 + 25569 : null; };

  function build(sheets, opt = {}) {
    const F = opt.fflate || (typeof require === 'function' ? (() => { try { return require('../vendor/fflate.min.js'); } catch (e) { return null; } })() : null) || (typeof self !== 'undefined' ? self.fflate : null);
    if (!F || !F.zipSync) throw new Error('fflate indisponible');
    const enc = s => F.strToU8(s);
    // ---- registre de styles ----
    const fonts = ['<font><sz val="10"/><name val="Arial"/></font>'], fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
    const borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>'], numFmts = [], xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
    const idx = (arr, xml) => { let i = arr.indexOf(xml); if (i < 0) { i = arr.length; arr.push(xml); } return i; };
    const styleId = new Map(), named = opt.styles || {};
    const sid = name => {
      if (!name) return 0; if (styleId.has(name)) return styleId.get(name);
      const s = named[name] || {};
      const f = idx(fonts, `<font>${s.b ? '<b/>' : ''}${s.i ? '<i/>' : ''}<sz val="${s.sz || 10}"/><color rgb="FF${s.color || '000000'}"/><name val="Arial"/></font>`);
      const fl = s.fill ? idx(fills, `<fill><patternFill patternType="solid"><fgColor rgb="FF${s.fill}"/><bgColor indexed="64"/></patternFill></fill>`) : 0;
      const bd = s.border ? idx(borders, `<border><left style="thin"><color rgb="FF${s.border}"/></left><right style="thin"><color rgb="FF${s.border}"/></right><top style="thin"><color rgb="FF${s.border}"/></top><bottom style="thin"><color rgb="FF${s.border}"/></bottom><diagonal/></border>`) : 0;
      let nf = 0; if (s.numFmt) { let k = numFmts.indexOf(s.numFmt); if (k < 0) { k = numFmts.length; numFmts.push(s.numFmt); } nf = 164 + k; }
      const al = `<alignment horizontal="${s.h || 'left'}" vertical="${s.v || 'center'}" wrapText="${s.wrap ? 1 : 0}"/>`;
      xfs.push(`<xf numFmtId="${nf}" fontId="${f}" fillId="${fl}" borderId="${bd}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"${nf ? ' applyNumberFormat="1"' : ''}>${al}</xf>`);
      styleId.set(name, xfs.length - 1); return xfs.length - 1;
    };
    const dxfs = (opt.dxfs || []).map(d => `<dxf><font><color rgb="FF${d.color || '000000'}"/></font><fill><patternFill><bgColor rgb="FF${d.fill}"/></patternFill></fill></dxf>`);
    const files = {};
    // ---- feuilles ----
    const lg = opt.logo && opt.logo.bytes && opt.logo.bytes.length ? opt.logo : null, lext = lg && /^jpe?g$/i.test(lg.ext || '') ? 'jpeg' : 'png', logoOk = !!lg;
    sheets.forEach((s, i) => {
      const rows = s.rows || [], rowXml = [];
      rows.forEach((r, ri) => {
        const rn = ri + 1, ht = s.heights && s.heights[rn] ? ` ht="${s.heights[rn]}" customHeight="1"` : '';
        const cells = (r || []).map((c, ci) => {
          if (c == null) return ''; const ref = colName(ci) + rn; if (typeof c !== 'object') c = { v: c };
          const st = sid(c.s) ? ` s="${sid(c.s)}"` : '';
          if (c.f) return `<c r="${ref}"${st}${typeof c.v === 'string' ? ' t="str"' : ''}><f>${X(c.f)}</f>${c.v != null ? `<v>${X(c.v)}</v>` : ''}</c>`;
          if (c.d) { const n = serial(c.d); return n == null ? `<c r="${ref}"${st}/>` : `<c r="${ref}"${st}><v>${n}</v></c>`; }
          if (typeof c.v === 'number' && isFinite(c.v)) return `<c r="${ref}"${st}><v>${c.v}</v></c>`;
          if (c.v === '' || c.v == null) return `<c r="${ref}"${st}/>`;
          return `<c r="${ref}"${st} t="inlineStr"><is><t xml:space="preserve">${X(c.raw ? c.v : neutral(c.v))}</t></is></c>`;
        }).join('');
        rowXml.push(`<row r="${rn}"${ht}>${cells}</row>`);
      });
      const maxC = rows.reduce((m, r) => Math.max(m, (r || []).length), 1), last = colName(maxC - 1) + Math.max(1, rows.length);
      const cols = (s.widths || []).map((w, k) => `<col min="${k + 1}" max="${k + 1}" width="${w}" customWidth="1"/>`).join('');
      const fz = s.freeze ? `<sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ${s.freeze.col ? `xSplit="${s.freeze.col}" ` : ''}ySplit="${s.freeze.row}" topLeftCell="${colName(s.freeze.col || 0)}${s.freeze.row + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` : '<sheetViews><sheetView workbookViewId="0" showGridLines="0"/></sheetViews>';
      const cf = (s.cf || []).map(g => `<conditionalFormatting sqref="${g.sqref}">${g.rules.map((r, k) => `<cfRule type="containsText" dxfId="${r.dxf}" priority="${g.p0 + k}" operator="containsText" text="${X(r.text)}"><formula>NOT(ISERROR(SEARCH("${X(r.text)}",${g.sqref.split(':')[0]})))</formula></cfRule>`).join('')}</conditionalFormatting>`).join('');
      files[`xl/worksheets/sheet${i + 1}.xml`] = enc(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetPr>${s.tab ? `<tabColor rgb="FF${s.tab}"/>` : ''}<pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:${last}"/>${fz}<sheetFormatPr defaultRowHeight="15"/>${cols ? `<cols>${cols}</cols>` : ''}<sheetData>${rowXml.join('')}</sheetData>${s.filter ? `<autoFilter ref="${s.filter}"/>` : ''}${(s.merges || []).length ? `<mergeCells count="${s.merges.length}">${s.merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''}${cf}<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="${s.paper || 8}" orientation="${s.portrait ? 'portrait' : 'landscape'}" fitToWidth="1" fitToHeight="0"/><headerFooter><oddFooter>${X(s.footer || '&amp;LSiteTeam / Quality Management&amp;RPage &amp;P / &amp;N').replace(/&amp;amp;/g, '&amp;')}</oddFooter></headerFooter>${i === 0 && logoOk ? '<drawing r:id="rId1"/>' : ''}</worksheet>`);
    });
    const names = sheets.map((s, i) => s.titleRows ? `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${X(s.name).replace(/'/g, "''")}'!${s.titleRows}</definedName>` : '').join('') + sheets.map((s, i) => s.filter ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${X(s.name).replace(/'/g, "''")}'!${s.filter.replace(/([A-Z]+)(\d+)/g, '$$$1$$$2')}</definedName>` : '').join('');
    files['[Content_Types].xml'] = enc(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${logoOk ? `<Default Extension="${lext}" ContentType="image/${lext}"/><Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>` : ''}<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>${sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`);
    if (logoOk) {
      const w = 70, ratio = lg.ratio > 0 ? lg.ratio : 1, h = Math.round(w / ratio), E = 9525;
      files['xl/media/logo.' + lext] = lg.bytes;
      files['xl/drawings/drawing1.xml'] = enc(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><xdr:oneCellAnchor><xdr:from><xdr:col>1</xdr:col><xdr:colOff>${12 * E}</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>${4 * E}</xdr:rowOff></xdr:from><xdr:ext cx="${w * E}" cy="${h * E}"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="2" name="Logo" descr="Logo société"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${w * E}" cy="${h * E}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>`);
      files['xl/drawings/_rels/drawing1.xml.rels'] = enc(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/logo.${lext}"/></Relationships>`);
      files['xl/worksheets/_rels/sheet1.xml.rels'] = enc('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/></Relationships>');
    }
    files['_rels/.rels'] = enc('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>');
    files['docProps/core.xml'] = enc(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${X(opt.title || 'SiteTeam Qualité')}</dc:title><dc:creator>SiteTeam</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date(opt.now || Date.now()).toISOString()}</dcterms:created></cp:coreProperties>`);
    files['xl/workbook.xml'] = enc(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>${sheets.map((s, i) => `<sheet name="${X(s.name).slice(0, 31)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${names ? `<definedNames>${names}</definedNames>` : ''}<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`);
    files['xl/_rels/workbook.xml.rels'] = enc(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
    // les styles sont enregistrés pendant l'écriture des feuilles : styles.xml en dernier
    files['xl/styles.xml'] = enc(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${numFmts.length ? `<numFmts count="${numFmts.length}">${numFmts.map((f, k) => `<numFmt numFmtId="${164 + k}" formatCode="${X(f)}"/>`).join('')}</numFmts>` : ''}<fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills><borders count="${borders.length}">${borders.join('')}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>${dxfs.length ? `<dxfs count="${dxfs.length}">${dxfs.join('')}</dxfs>` : ''}</styleSheet>`);
    return F.zipSync(files);
  }
  return { build, neutral, serial, colName };
});
