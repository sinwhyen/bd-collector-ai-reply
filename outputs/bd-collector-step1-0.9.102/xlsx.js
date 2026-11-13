// xlsx.js —— 极简 .xlsx 生成器（支持在单元格里嵌入图片），不依赖第三方库
(function (g) {
  'use strict';
  const enc = new TextEncoder();
  const NS_MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const NS_PKG = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const T_DOC = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const EMU = 9525; // 1 像素 = 9525 EMU

  // ---------- ZIP（不压缩） ----------
  const CRC = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(b) {
    let c = 0xffffffff;
    for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  function zip(files) {
    const parts = [], central = [];
    let offset = 0;
    for (const f of files) {
      const name = enc.encode(f.name);
      const d = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
      const crc = crc32(d);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true);
      h.setUint16(12, 0x21, true); h.setUint32(14, crc, true);
      h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, name.length, true);
      parts.push(new Uint8Array(h.buffer), name, d);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true);
      c.setUint16(8, 0x0800, true); c.setUint16(14, 0x21, true); c.setUint32(16, crc, true);
      c.setUint32(20, d.length, true); c.setUint32(24, d.length, true); c.setUint16(28, name.length, true);
      c.setUint32(42, offset, true);
      central.push(new Uint8Array(c.buffer), name);
      offset += 30 + name.length + d.length;
    }
    const size = central.reduce((n, x) => n + x.length, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, size, true); e.setUint32(16, offset, true);
    return new Blob([...parts, ...central, new Uint8Array(e.buffer)], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
  }

  // ---------- XML 工具 ----------
  const BAD = /[\x00-\x08\x0B\x0C\x0E-\x1F￾￿]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
  const x = (s) => String(s ?? '').replace(BAD, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function col(i) {
    let s = '';
    for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s;
    return s;
  }

  function cellXml(v, r, c, style) {
    const ref = col(c) + (r + 1);
    if (v === null || v === undefined || v === '') return '';
    if (v instanceof Date && Number.isFinite(v.getTime())) {
      const serial = Date.UTC(v.getFullYear(), v.getMonth(), v.getDate(), v.getHours(), v.getMinutes(), v.getSeconds()) / 86400000 + 25569;
      return `<c r="${ref}" s="3"><v>${serial}</v></c>`;
    }
    if (typeof v === 'number' && isFinite(v)) return `<c r="${ref}" s="${style === 5 ? 1 : style}"><v>${v}</v></c>`;
    let s = String(v);
    if (s.length > 32000) s = s.slice(0, 32000) + '…';
    return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${x(s)}</t></is></c>`;
  }

  function sheetXml(sh, hasDrawing) {
    const cols = (sh.cols || []).map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
    const rows = sh.rows.map((row, r) => {
      const ht = sh.rowHeights && sh.rowHeights[r];
      const attr = ht ? ` ht="${ht}" customHeight="1"` : '';
      const style = r === 0 ? (sh.autoFilter ? 4 : 2) : (sh.autoFilter ? 5 : 1);
      return `<row r="${r + 1}"${attr}>${row.map((v, c) => cellXml(v, r, c, style)).join('')}</row>`;
    }).join('');
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="${NS_MAIN}" xmlns:r="${NS_R}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${cols ? `<cols>${cols}</cols>` : ''}<sheetData>${rows}</sheetData>${sh.autoFilter && sh.rows.length > 1 ? `<autoFilter ref="A1:${col(sh.rows.reduce((n, r) => Math.max(n, r.length), 0) - 1)}${sh.rows.length}"/>` : ''}${hasDrawing ? '<drawing r:id="rId1"/>' : ''}</worksheet>`;
  }

  function drawingXml(images, startId) {
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${NS_R}">${images.map((im, i) => {
      const cx = Math.round(im.w * EMU), cy = Math.round(im.h * EMU), id = startId + i;
      return `<xdr:oneCellAnchor><xdr:from><xdr:col>${im.col}</xdr:col><xdr:colOff>${4 * EMU}</xdr:colOff><xdr:row>${im.row}</xdr:row><xdr:rowOff>${3 * EMU}</xdr:rowOff></xdr:from><xdr:ext cx="${cx}" cy="${cy}"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${id}" name="图片 ${id}"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId${i + 1}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>`;
    }).join('')}</xdr:wsDr>`;
  }

  const rels = (items) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="${NS_PKG}">${items.map((it) => `<Relationship Id="${it.id}" Type="${it.type}" Target="${it.target}"/>`).join('')}</Relationships>`;

  const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="${NS_MAIN}"><numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy-mm-dd hh:mm:ss"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF2F3F5"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

  /**
   * build({ sheets: [{ name, cols:[宽度], rows:[[值]], rowHeights:{行号:磅}, images:[{row,col,bytes,w,h}] }] }) → Blob
   */
  function build(book) {
    const files = [];
    const ct = [
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
      '<Default Extension="xml" ContentType="application/xml"/>',
      '<Default Extension="jpeg" ContentType="image/jpeg"/>',
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>',
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>',
    ];
    const wbRels = [];
    let media = 0, drawings = 0, picId = 1;
    book.sheets.forEach((sh, i) => {
      const n = i + 1;
      const imgs = sh.images || [];
      files.push({ name: `xl/worksheets/sheet${n}.xml`, data: sheetXml(sh, imgs.length > 0) });
      ct.push(`<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`);
      wbRels.push({ id: `rId${n}`, type: `${T_DOC}/worksheet`, target: `worksheets/sheet${n}.xml` });
      if (imgs.length) {
        const d = ++drawings;
        files.push({ name: `xl/worksheets/_rels/sheet${n}.xml.rels`, data: rels([{ id: 'rId1', type: `${T_DOC}/drawing`, target: `../drawings/drawing${d}.xml` }]) });
        files.push({ name: `xl/drawings/drawing${d}.xml`, data: drawingXml(imgs, picId) });
        picId += imgs.length;
        ct.push(`<Override PartName="/xl/drawings/drawing${d}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`);
        const dr = imgs.map((im, k) => {
          const m = ++media;
          files.push({ name: `xl/media/image${m}.jpeg`, data: im.bytes });
          return { id: `rId${k + 1}`, type: `${T_DOC}/image`, target: `../media/image${m}.jpeg` };
        });
        files.push({ name: `xl/drawings/_rels/drawing${d}.xml.rels`, data: rels(dr) });
      }
    });
    wbRels.push({ id: `rId${book.sheets.length + 1}`, type: `${T_DOC}/styles`, target: 'styles.xml' });
    const sheetsTag = book.sheets.map((sh, i) => `<sheet name="${x(String(sh.name).slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('');
    files.unshift(
      { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">${ct.join('')}</Types>` },
      { name: '_rels/.rels', data: rels([{ id: 'rId1', type: `${T_DOC}/officeDocument`, target: 'xl/workbook.xml' }]) },
      { name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="${NS_MAIN}" xmlns:r="${NS_R}"><sheets>${sheetsTag}</sheets></workbook>` },
      { name: 'xl/_rels/workbook.xml.rels', data: rels(wbRels) },
      { name: 'xl/styles.xml', data: STYLES },
    );
    return zip(files);
  }

  g.MiniXlsx = { build };
})(typeof self !== 'undefined' ? self : globalThis);
