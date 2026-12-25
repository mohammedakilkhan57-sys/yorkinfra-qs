// Retain the PDF once per import. Render only the visible region with a little
// overscan, keeping the previous tile in place until the next one is ready.
let pdfState = null,
  detailTimer,
  serial = 0,
  task;
function validateSources(p) {
  for (const [key, src] of Object.entries(p.sources || {})) {
    if (!/^[\w-]+$/.test(key) || typeof src !== 'string' || !/^[a-zA-Z0-9+/]+=*$/.test(src))
      throw Error('Invalid PDF source.');
  }
  for (const s of p.sheets) {
    if (
      s.pdf &&
      (!p.sources?.[s.pdf] ||
        !Number.isInteger(s.pageNo) ||
        !(s.paperMM?.length === 2 && s.paperMM.every(U.positive)))
    )
      throw Error('Missing PDF sheet information.');
    if (s.original) CAD.validate({ ...s, vectors: s.original });
    if (
      s.labels &&
      !s.labels.every(
        (t) => typeof t.text === 'string' && [t.x, t.y, t.size, t.angle].every(Number.isFinite),
      )
    )
      throw Error('Invalid drawing text.');
    if (s.nativeScale && !U.positive(s.nativeScale)) throw Error('Invalid native drawing unit.');
  }
  for (const g of p.groups) {
    if (
      ['height', 'width', 'thick', 'len', 'faces'].some(
        (k) => g[k] !== undefined && !(Number.isFinite(g[k]) && g[k] >= 0),
      )
    )
      throw Error('Invalid dimensions.');
    if (g.openings && !Array.isArray(g.openings)) throw Error('Invalid opening references.');
    if (g.formula && typeof g.formula !== 'string') throw Error('Invalid formula.');
  }
}
function underlayImage(s) {
  if (s.original) {
    const lines = s.original
      .map((v) => 'M' + v.p.map((pt) => pt.join(' ')).join(' L') + (v.closed ? ' Z' : ''))
      .join(' ');
    return (
      '<g class="source-vector"><path d="' +
      lines +
      '" stroke="#243447" stroke-width="1.25" vector-effect="non-scaling-stroke" fill="none"/>' +
      (s.labels || [])
        .map(
          (t) =>
            '<text font-family="Arial,sans-serif" fill="#233447" x="' +
            t.x +
            '" y="' +
            t.y +
            '" font-size="' +
            t.size +
            '" transform="rotate(' +
            t.angle +
            ' ' +
            t.x +
            ' ' +
            t.y +
            ')">' +
            e(t.text) +
            '</text>',
        )
        .join('') +
      '</g>'
    );
  }
  return (
    '<image width="' +
    s.w +
    '" height="' +
    s.h +
    '" preserveAspectRatio="none" href="' +
    s.src +
    '"/>' +
    (s.pdf ? '<image id="pdf-detail" preserveAspectRatio="none" pointer-events="none"/>' : '')
  );
}
async function extractLabels(page, view) {
  const content = await page.getTextContent();
  const matrix = new DOMMatrix(view.transform);
  return content.items
    .filter((t) => t.str?.trim() && t.transform)
    .map((t) => {
      const m = matrix.multiply(new DOMMatrix(t.transform)),
        angle = Math.atan2(m.b, m.a),
        size = Math.hypot(m.c, m.d),
        w = t.width * view.scale;
      return {
        text: t.str.trim().slice(0, 160),
        x: m.e + (w * Math.cos(angle)) / 2 + size * 0.4 * Math.sin(angle),
        y: m.f + (w * Math.sin(angle)) / 2 - size * 0.4 * Math.cos(angle),
        size,
        angle: (angle * 180) / Math.PI,
      };
    });
}
function releaseDetail() {
  serial++;
  clearTimeout(detailTimer);
  task?.cancel();
  task = null;
  if (pdfState) {
    const last = pdfState;
    pdfState = null;
    last.doc.then((doc) => doc.destroy()).catch(() => {});
  }
}
function renderDetail(s) {
  const tile = $('#pdf-detail'),
    paper = $('#paper');
  if (!tile || !s.pdf) {
    if (pdfState) releaseDetail();
    return;
  }
  if (pdfState?.id !== s.pdf) {
    releaseDetail();
    const raw = project.sources[s.pdf];
    const data = Uint8Array.from(atob(raw), (ch) => ch.charCodeAt(0));
    pdfState = { id: s.pdf, doc: Files.pdf(new Blob([data], { type: 'application/pdf' })) };
  }
  const width = paper.clientWidth,
    height = paper.clientHeight,
    z = scalePx;
  const pad = 85,
    left = Math.max(0, (-origin[0] - pad) / z),
    top = Math.max(0, (-origin[1] - pad) / z);
  const right = Math.min(s.w, (width + pad - origin[0]) / z),
    bottom = Math.min(s.h, (height + pad - origin[1]) / z);
  const seq = ++serial;
  clearTimeout(detailTimer);
  task?.cancel();
  task = null;
  if (right <= left || bottom <= top) return;
  if (tile._rect) {
    const [x, y, w, h, t] = tile._rect;
    if (t === z && left >= x && top >= y && right <= x + w && bottom <= y + h) return;
  }
  detailTimer = setTimeout(async () => {
    try {
      const doc = await pdfState.doc;
      if (seq !== serial) return;
      const pdfPage = await doc.getPage(s.pageNo);
      if (seq !== serial || !tile.isConnected) return;
      const width = right - left,
        height = bottom - top;
      const factor = Math.min(
        z * Math.max(1.7, window.devicePixelRatio * 1.35),
        Math.sqrt(12000000 / width / height),
        7900 / Math.max(width, height),
      );
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(width * factor);
      canvas.height = Math.ceil(height * factor);
      const viewport = pdfPage.getViewport({ scale: s.pdfZoom * factor });
      const current = pdfPage.render({
        canvasContext: canvas.getContext('2d'),
        viewport,
        transform: [1, 0, 0, 1, -left * factor, -top * factor],
      });
      task = current;
      await current.promise;
      if (seq !== serial || !tile.isConnected) return;
      task = null;
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (seq !== serial || !tile.isConnected || !blob) return;
      const href = await Files.dataURL(blob);
      if (seq !== serial || !tile.isConnected) return;
      const rect = [left, top, canvas.width / factor, canvas.height / factor, z];
      tile._rect = rect;
      ['x', 'y', 'width', 'height'].forEach((name, i) => tile.setAttribute(name, rect[i]));
      tile.setAttribute('href', href);
      tile.dataset.zoom = String(z);
    } catch (err) {
      if (seq === serial && tile.isConnected) {
        console.warn('PDF detail', err.message);
        notify('High-resolution PDF rendering failed. Showing the overview.');
      }
    }
  }, 90);
}
