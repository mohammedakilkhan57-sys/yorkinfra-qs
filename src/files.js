// Local I/O only. No source drawing or quantity data leaves the browser.
const Files = (() => {
  const encoder = new TextEncoder();
  const esc = (x) =>
    String(x)
      .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  const csv = (rows) =>
    '\ufeff' +
    rows
      .map((row) =>
        row
          .map((x) => {
            const raw = String(x ?? '');
            const safe = typeof x === 'string' && /^[\s\uFEFF]*[+@=\-]/.test(raw) ? "'" + raw : raw;
            return '"' + safe.replaceAll('"', '""') + '"';
          })
          .join(','),
      )
      .join('\r\n');
  function readTable(text) {
    text = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    const first = text.split('\n')[0],
      sep = first.includes('\t') ? '\t' : first.includes(';') ? ';' : ',';
    const rows = [];
    let row = [],
      field = '',
      q = false;
    for (let i = 0; i <= text.length; i++) {
      const c = text[i] ?? '\n';
      if (c === '"') {
        if (q && text[i + 1] === '"') {
          field += '"';
          i++;
        } else q = !q;
      } else if (!q && (c === sep || c === '\n')) {
        row.push(field.trim());
        field = '';
        if (c === '\n') {
          if (row.some(Boolean)) rows.push(row);
          row = [];
        }
      } else field += c;
    }
    if (q || rows.length < 2) throw Error('Choose a table with a header and at least one data row.');
    return rows;
  }
  // A small stored ZIP writer for the XML parts of an Excel workbook.
  const table = Array.from({ length: 256 }, (_, n) => {
    for (let i = 0; i < 8; i++) n = (n & 1 ? 0xedb88320 : 0) ^ (n >>> 1);
    return n >>> 0;
  });
  const le = (n, k = 4) => Array.from({ length: k }, (_, j) => (n >>> (8 * j)) & 255);
  const u16 = (x) => le(x, 2);
  function zip(parts) {
    const chunks = [],
      central = [];
    let offset = 0;
    for (const [path, s] of Object.entries(parts)) {
      const name = encoder.encode(path),
        bytes = encoder.encode(s);
      let crc = -1;
      for (const b of bytes) crc = (crc >>> 8) ^ table[(crc ^ b) & 255];
      const shared = [
        ...u16(20),
        0,
        0,
        0,
        0,
        0,
        0,
        33,
        0,
        ...le(~crc),
        ...le(bytes.length),
        ...le(bytes.length),
        ...u16(name.length),
        0,
        0,
      ];
      const header = Uint8Array.from([80, 75, 3, 4, ...shared, ...name]);
      chunks.push(header, bytes);
      central.push(80, 75, 1, 2, 20, 0, ...shared, ...new Array(10).fill(0), ...le(offset), ...name);
      offset += header.length + bytes.length;
    }
    const size = u16(Object.keys(parts).length);
    return new Blob(
      [
        ...chunks,
        Uint8Array.from(central),
        Uint8Array.from([
          80,
          75,
          5,
          6,
          0,
          0,
          0,
          0,
          ...size,
          ...size,
          ...le(central.length),
          ...le(offset),
          0,
          0,
        ]),
      ],
      { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
    );
  }
  function xlsx(p, rows, details) {
    const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const book = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
    const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
    const rels = (list) =>
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      list
        .map(
          ([k, path], i) =>
            '<Relationship Id="rId' + (i + 1) + '" Type="' + rel + '/' + k + '" Target="' + path + '"/>',
        )
        .join('') +
      '</Relationships>';
    const parts = {
      '[Content_Types].xml':
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
        [
          ['workbook', 'sheet.main'],
          ['worksheets/sheet1', 'worksheet'],
          ['worksheets/sheet2', 'worksheet'],
          ['styles', 'styles'],
        ]
          .map(
            ([path, k]) =>
              '<Override PartName="/xl/' + path + '.xml" ContentType="' + type + k + '+xml"/>',
          )
          .join('') +
        '</Types>',
      '_rels/.rels': rels([['officeDocument', 'xl/workbook.xml']]),
      'xl/workbook.xml':
        '<workbook xmlns="' +
        book +
        '" xmlns:r="' +
        rel +
        '"><sheets><sheet name="BOQ" sheetId="1" r:id="rId1"/><sheet name="Takeoff" sheetId="2" r:id="rId2"/></sheets><calcPr fullCalcOnLoad="1"/></workbook>',
      'xl/_rels/workbook.xml.rels': rels([
        ['worksheet', 'worksheets/sheet1.xml'],
        ['worksheet', 'worksheets/sheet2.xml'],
        ['styles', 'styles.xml'],
      ]),
      'xl/styles.xml':
        '<styleSheet xmlns="' +
        book +
        '"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1D3348"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFill="1" applyFont="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
    };
    function sheet(data, widths, boq) {
      const col = (i) => String.fromCharCode(65 + i);
      return (
        '<worksheet xmlns="' +
        book +
        '"><sheetViews><sheetView workbookViewId="0"><pane ySplit="3" topLeftCell="A4" state="frozen"/></sheetView></sheetViews><cols>' +
        widths
          .map(
            (w, i) =>
              '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>',
          )
          .join('') +
        '</cols><sheetData>' +
        data
          .map(
            (r, i) =>
              '<row r="' +
              (i + 1) +
              '" ht="19" customHeight="1">' +
              r
                .map((v, j) => {
                  const x =
                    '<c r="' + col(j) + (i + 1) + '" s="' + (i === 2 ? 1 : boq && j === 5 ? 2 : 0) + '"';
                  if (typeof v === 'number') return x + '><v>' + v + '</v></c>';
                  if (typeof v === 'object') return x + '><f>' + v.f + '</f><v>' + v.v + '</v></c>';
                  return x + ' t="inlineStr"><is><t>' + esc(v) + '</t></is></c>';
                })
                .join('') +
              '</row>',
          )
          .join('') +
        '</sheetData></worksheet>'
      );
    }
    const info = [[p.name], ['Currency', p.currency]];
    const data = [
      ...info,
      [
        'Code',
        'Description',
        'Unit',
        'Quantity',
        'Rate',
        'Amount',
        'Source',
        'Floor',
        ...(p.extraHeaders || []),
      ],
      ...rows.map((r, i) => [
        r.code,
        r.name,
        r.unit,
        r.qty,
        r.rate,
        { f: 'ROUND(D' + (4 + i) + '*E' + (4 + i) + ',2)', v: r.amount },
        r.source || r.type,
        r.level || '',
        ...(r.extra || []),
      ]),
    ];
    const s = QS.totals(rows, p.markup, p.tax),
      n = data.length + 1;
    data.push(
      ['', 'Subtotal', '', '', '', { f: rows.length ? 'SUM(F4:F' + (n - 1) + ')' : '0', v: s.base }],
      ['', 'Markup (%)', '', p.markup, '', { f: 'ROUND(F' + n + '*D' + (n + 1) + '/100,2)', v: s.fee }],
      [
        '',
        'Tax (%)',
        '',
        p.tax,
        '',
        { f: 'ROUND((F' + n + '+F' + (n + 1) + ')*D' + (n + 2) + '/100,2)', v: s.vat },
      ],
      ['', 'Total ' + p.currency, '', '', '', { f: 'SUM(F' + n + ':F' + (n + 2) + ')', v: s.total }],
    );
    parts['xl/worksheets/sheet1.xml'] = sheet(
      data,
      [16, 47, 13, 21, 24, 21, 24, 23, 22, 24, 20, 20, 20, 25, 12, 20, 20, 42, 22, 22, 22],
      true,
    );
    parts['xl/worksheets/sheet2.xml'] = sheet(
      [...info, ...details],
      [16, 34, 30, 35, 13, 15, 14, 18, 24, 105],
      false,
    );
    return zip(parts);
  }
  // Native STEP quantities only. Offer a single quantity family at a time to avoid
  // double counting gross/net or overlapping disciplines.
  function ifc(text) {
    const entities = new Map(),
      families = new Map();
    const re = /#(\d+)\s*=\s*IFC([A-Z0-9_]+)\s*\(((?:'(?:(?:'')|[^'])*'|[^';])*)\)\s*;/gi;
    const refs = (s) => Array.from(s.matchAll(/#(\d+)/g), (m) => m[1]);
    for (const m of text.matchAll(re)) entities.set(m[1], { type: m[2].toUpperCase(), args: m[3] });
    const unit = { LENGTH: 'm', AREA: 'm²', VOLUME: 'm³', COUNT: 'No.', WEIGHT: 'kg' };
    const scale = {};
    for (const e of entities.values()) {
      if (e.type !== 'UNITASSIGNMENT') continue;
      for (const key of refs(e.args)) {
        const u = entities.get(key);
        if (u?.type !== 'SIUNIT') continue;
        const [, dim, prefix, label] = u.args.split(',').map((x) => x.trim().replaceAll('.', ''));
        const f = { MILLI: 0.001, CENTI: 0.01, DECI: 0.1, KILO: 1000, $: 1 }[prefix];
        if (f === undefined) continue;
        if (dim === 'LENGTHUNIT' && label === 'METRE') scale.LENGTH = f;
        if (dim === 'AREAUNIT' && label === 'SQUARE_METRE') scale.AREA = f ** 2;
        if (dim === 'VOLUMEUNIT' && label === 'CUBIC_METRE') scale.VOLUME = f ** 3;
        if (dim === 'MASSUNIT' && label === 'GRAM') scale.WEIGHT = f / 1000;
      }
    }
    scale.COUNT = 1;
    for (const e of entities.values()) {
      if (e.type !== 'ELEMENTQUANTITY') continue;
      const qset = e.args.match(/^[^,]*,[^,]*,\s*'([^']+)'/)?.[1] || 'Base quantities';
      for (const key of refs(e.args.slice(e.args.lastIndexOf('(')))) {
        const q = entities.get(key);
        if (!q?.type.startsWith('QUANTITY')) continue;
        const kind = q.type.slice(8),
          v = q.args.match(/^\s*'([^']+)'\s*,\s*(?:\$|'[^']*')\s*,\s*\$\s*,\s*([-+.\deE]+)\s*(?:,|$)/);
        if (!v || scale[kind] === undefined || !Number.isFinite(Number(v[2])) || +v[2] < 0) continue;
        const name = qset + ' / ' + v[1] + ' (' + unit[kind] + ')';
        if (!families.has(name)) families.set(name, new Map());
        families.get(name).set(key, {
          key,
          qty: Number(v[2]) * scale[kind],
          unit: unit[kind],
          name: qset + ' / ' + v[1],
        });
      }
    }
    return [...families.values()].map((group) => {
      const items = [...group.values()];
      return {
        ...items[0],
        qty: QS.round(
          items.reduce((n, x) => n + x.qty, 0),
          3,
        ),
        count: items.length,
      };
    });
  }
  function dataURL(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = reject;
      r.readAsDataURL(file);
    });
  }
  let pdfLib;
  async function pdf(file) {
    // Support Chromium releases that predate Map upsert methods used by PDF.js.
    for (const proto of [Map.prototype, WeakMap.prototype]) {
      if (!proto.getOrInsertComputed)
        Object.defineProperty(proto, 'getOrInsertComputed', {
          configurable: true,
          writable: true,
          value: function (k, fn) {
            if (!this.has(k)) this.set(k, fn(k));
            return this.get(k);
          },
        });
      if (!proto.getOrInsert)
        Object.defineProperty(proto, 'getOrInsert', {
          configurable: true,
          writable: true,
          value: function (k, v) {
            if (!this.has(k)) this.set(k, v);
            return this.get(k);
          },
        });
    }
    if (!pdfLib) {
      const urls = window.pdfModules.map((x) =>
        URL.createObjectURL(
          new Blob([Uint8Array.from(atob(x), (n) => n.charCodeAt(0))], { type: 'text/javascript' }),
        ),
      );
      pdfLib = await import(urls[0]);
      pdfLib.GlobalWorkerOptions.workerSrc = urls[1];
    }
    return pdfLib.getDocument({
      data: await file.arrayBuffer(),
      isEvalSupported: false,
      useSystemFonts: true,
      useWasm: false,
    }).promise;
  }
  async function renderPage(doc, n) {
    const page = await doc.getPage(n),
      v = page.getViewport({ scale: 1 });
    const view = page.getViewport({ scale: Math.min(4, 4096 / Math.max(v.width, v.height)) });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(view.width);
    canvas.height = Math.ceil(view.height);
    let vectors = [],
      labels = [];
    try {
      labels = await extractLabels(page, view);
    } catch {}
    try {
      vectors = await CAD.pdfPaths(page, view, pdfLib);
    } catch (err) {
      console.warn('No editable PDF paths', err.message);
    }
    await page.render({ canvasContext: canvas.getContext('2d'), viewport: view }).promise;
    page.cleanup();
    return {
      w: canvas.width,
      h: canvas.height,
      paperMM: [(v.width * 25.4) / 72, (v.height * 25.4) / 72],
      paperSpan: [view.width, view.height],
      pdfZoom: view.scale,
      pageNo: n,
      labels,
      vectors,
      src: canvas.toDataURL('image/png'),
    };
  }
  return { esc, csv, readTable, xlsx, ifc, pdf, renderPage, dataURL };
})();
if (typeof module !== 'undefined') module.exports = Files;
