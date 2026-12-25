// Similarity results are suggestions. Nothing enters the BOQ until approved.
const tagOf = (text) =>
  text
    .toUpperCase()
    .trim()
    .match(/^(?:D|W|V|SH|FD|SD|DW|DR|WIN)[\s-]*\d{1,4}[A-Z]?$/)?.[0]
    .replace(/[\s-]/g, '');
const detectedTags = () =>
  (sheet().labels || [])
    .map((t, i) => ({ ...t, i, tag: tagOf(t.text) }))
    .filter((t) => t.tag && t.x >= 0 && t.x <= sheet().w && t.y >= 0 && t.y <= sheet().h);
function pathShape(v) {
  const c = centre(v),
    d = CAD.segments(v)
      .map(([a, b]) => CAD.dist(a, b))
      .sort((a, b) => a - b);
  const radii = v.p.map((p) => CAD.dist(p, c)).sort((a, b) => a - b);
  const side = v.p
    .reduce(
      (m, p) => [Math.max(m[0], Math.abs(p[0] - c[0]) * 2), Math.max(m[1], Math.abs(p[1] - c[1]) * 2)],
      [0, 0],
    )
    .sort((a, b) => b - a);
  return { c, side, features: [...d, ...radii] };
}
function matchShapes(v, tolerance) {
  const ref = pathShape(v),
    tags = detectedTags();
  const nearest = ({ c, side }) => {
    let best = Math.max(...side) * 0.7,
      tag = '';
    for (const t of tags) {
      const dist = CAD.dist(c, [t.x, t.y]);
      if (dist < best) {
        tag = t.tag;
        best = dist;
      }
    }
    return tag;
  };
  const filter = nearest(ref);
  return vectors().flatMap((b, i) => {
    if (b.closed !== v.closed || b.p.length !== v.p.length) return [];
    const shape = pathShape(b),
      tag = nearest(shape);
    if (filter && tag && filter !== tag) return [];
    const err = shape.features.reduce(
      (m, n, j) => Math.max(m, Math.abs(n - ref.features[j]) / Math.max(0.0001, ref.features[j])),
      0,
    );
    if (err > tolerance) return [];
    const dim = shape.side
      .filter((x) => x > 0.001)
      .map((x) => (sheet().scale ? quantityText(x * sheet().scale, 'm', 3) : fmt(x, 1) + ' px'))
      .join(' × ');
    return [
      {
        pt: shape.c,
        tag: tag || filter || 'Similar shape',
        sourceId: 'shape-' + (b.id || i),
        vector: b,
        dim,
      },
    ];
  });
}
function detectionAction(k) {
  const s = sheet();
  if (!s) return importDrawing();
  if (k !== 'start') return;
  const tags = detectedTags(),
    v = traceMode && entity(),
    names = [...new Set(tags.map((t) => t.tag))].sort();
  dialog(
    'Find similar items',
    '<div class="stack">' +
      (v
        ? '<div class="cal-info">Selected path · ' +
          v.p.length +
          ' points</div>' +
          field('Geometry tolerance (%)', 'tolerance', 1, 'number') +
          btn('matchShape', 'scan-line', 'Match shape and size', 'primary')
        : '<p class="muted">Select a path in Trace to match its geometry. For a scan, draw a sample box around one symbol.</p>') +
      (names.length
        ? choose('Drawing tags', 'tags', [['*', 'All opening tags'], ...names.map((t) => [t, t])], '*') +
          btn('matchTags', 'list', 'Review ' + tags.length + ' readable tags', 'outline')
        : '<small>No readable opening tags found on this sheet.</small>') +
      btn('matchSample', 'square-dashed', 'Select a sample box', 'outline') +
      '<small>Box matching looks for the same orientation and size. Select just the symbol. Remove unwanted suggestions during review.</small></div>',
  );
  if (v)
    modal.querySelector('[data-act=matchShape]').onclick = () => {
      const n = +modal.querySelector('[name=tolerance]').value;
      if (n < 0 || n > 20) return notify('Use a tolerance from 0 to 20%.');
      reviewMatches(matchShapes(v, n / 100));
    };
  if (names.length)
    modal.querySelector('[data-act=matchTags]').onclick = () => {
      const t = modal.querySelector('[name=tags]').value;
      reviewMatches(
        tags
          .filter((x) => t === '*' || x.tag === t)
          .map((x) => ({ pt: [x.x, x.y], tag: x.tag, sourceId: 'tag-' + x.i })),
      );
    };
  modal.querySelector('[data-act=matchSample]').onclick = () => {
    modal.close();
    resetCAD();
    draft = [];
    pointer = null;
    tool = 'template';
    drawer = '';
    render();
  };
}
function previewTemplate() {
  $('#hint').innerHTML =
    '<span>' +
    (draft.length ? 'Pick opposite corner' : 'Pick the first corner of a sample') +
    '</span>' +
    ico('cancel', 'x', 'Cancel');
  const a = draft[0],
    b = pointer;
  $('#preview').innerHTML =
    !a || !b
      ? ''
      : '<rect x="' +
        Math.min(a[0], b[0]) +
        '" y="' +
        Math.min(a[1], b[1]) +
        '" width="' +
        Math.abs(a[0] - b[0]) +
        '" height="' +
        Math.abs(a[1] - b[1]) +
        '" stroke="#007465" stroke-width="' +
        2 / scalePx +
        '" fill="#0d9b721a"/>';
}
async function templatePoint(pt) {
  if (!draft.length) {
    draft = [pt];
    pointer = null;
    previewTemplate();
    return;
  }
  const a = draft[0],
    s = sheet();
  draft = [];
  tool = 'select';
  pointer = null;
  render();
  try {
    const image = new Image();
    image.src = s.demo
      ? 'data:image/svg+xml;charset=utf-8,' +
        encodeURIComponent(
          '<svg xmlns="http://www.w3.org/2000/svg" width="' +
            s.w +
            '" height="' +
            s.h +
            '">' +
            floorPlan(s.demo) +
            '</svg>',
        )
      : s.src;
    await image.decode();
    if (s !== sheet()) return;
    const z = Math.min(1, 2200 / Math.max(s.w, s.h)),
      ctx = document.createElement('canvas').getContext('2d');
    const W = (ctx.canvas.width = Math.round(s.w * z)),
      H = (ctx.canvas.height = Math.round(s.h * z));
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(image, 0, 0, W, H);
    const pixels = ctx.getImageData(0, 0, W, H).data,
      bits = new Uint8Array(W * H);
    for (let i = 0; i < bits.length; i++)
      bits[i] = pixels[i * 4] + pixels[i * 4 + 1] + pixels[i * 4 + 2] < 560;
    const x0 = Math.round(Math.min(a[0], pt[0]) * z),
      y0 = Math.round(Math.min(a[1], pt[1]) * z);
    const w = Math.min(W - x0, Math.round(Math.abs(a[0] - pt[0]) * z)),
      h = Math.min(H - y0, Math.round(Math.abs(a[1] - pt[1]) * z));
    if (w < 6 || h < 6) throw Error('Choose a larger sample containing the full symbol.');
    const dark = [],
      light = [];
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const pos = j * W + i;
        (bits[y0 * W + x0 + pos] ? dark : light).push(pos);
      }
    if (Math.min(dark.length, light.length) < 5)
      throw Error('Include ink and some white background in the sample.');
    const sample = (arr, n) =>
      Array.from({ length: n }, (_, i) => arr[Math.floor(((i + 0.5) * arr.length) / n)]);
    const a1 = sample(dark, 60),
      a2 = sample(light, 60),
      found = [];
    for (let y = 0; y <= H - h; y++) {
      if (y % 160 === 0) {
        await new Promise((done) => setTimeout(done, 0));
        if (s !== sheet() || page !== 'takeoff') return;
      }
      for (let x = 0; x <= W - w; x++) {
        let miss = 0;
        const pos = y * W + x;
        for (let j = 0; j < a1.length && miss <= 15; j++)
          miss += 1 - bits[pos + a1[j]] + bits[pos + a2[j]];
        if (miss <= 15) {
          found.push({ x, y, miss });
          x += Math.floor(w * 0.18);
        }
      }
    }
    found.unshift({ x: x0, y: y0, miss: -1 });
    const chosen = [];
    for (const m of found.sort((a, b) => a.miss - b.miss)) {
      if (!chosen.some((t) => Math.abs(t.x - m.x) < w * 0.6 && Math.abs(t.y - m.y) < h * 0.6))
        chosen.push(m);
    }
    reviewMatches(
      chosen.map((m) => ({
        pt: [(m.x + w / 2) / z, (m.y + h / 2) / z],
        tag: 'Matched symbol',
        sourceId: 'box-' + m.x + '-' + m.y,
        dim: Math.min(100, Math.round((1 - m.miss / 120) * 100)) + '% match',
      })),
    );
  } catch (err) {
    notify(err.message);
  }
}
function reviewMatches(candidates) {
  const s = sheet(),
    hits = [],
    seen = [];
  for (const c of candidates) {
    if (
      duplicatePoint(c.pt, null, c.sourceId) ||
      seen.some((p) => CAD.dist(p, c.pt) < Math.min(s.w, s.h) * 0.0015)
    )
      continue;
    seen.push(c.pt);
    hits.push(c);
  }
  if (!hits.length)
    return dialog('Review matches', '<p>No new matches. Existing counts are excluded.</p>');
  const tags = [...new Set(hits.map((c) => c.tag))];
  const colour = (tag) => colors[(project.groups.length + tags.indexOf(tag)) % colors.length];
  const groups = tags
    .map(
      (tag, i) =>
        '<div class="tag-inputs"><b style="color:' +
        colour(tag) +
        '">' +
        e(tag) +
        '</b>' +
        field('BOQ description', 'item' + i, tag) +
        distanceField('Width', 'width' + i, 0) +
        distanceField('Height', 'height' + i, 0) +
        '</div>',
    )
    .join('');
  const rows = hits
    .map(
      (h, i) =>
        '<label class="checkline"><input type="checkbox" data-check="' +
        i +
        '" checked><b style="color:' +
        colour(h.tag) +
        '">' +
        (i + 1) +
        ' · ' +
        e(h.tag) +
        '</b><small>' +
        e(h.dim || 'Drawing tag') +
        '</small></label>',
    )
    .join('');
  dialog(
    'Review matches',
    '<div class="match-review"><div><div class="between"><strong id="match-total"></strong><button type="button" class="tiny outline" id="match-toggle">Select none</button></div><p class="tiny muted">Click a numbered point or checkbox to include or exclude it. Check tags against the drawing. Existing counts were skipped.</p>' +
      '<canvas id="match-map"></canvas></div><div class="match-list">' +
      rows +
      '</div></div>' +
      '<div class="flow">' +
      field('Room / zone', 'room', 'Unassigned') +
      choose(
        'Category',
        'family',
        catalogue.map(([name]) => [name, name]),
        tags.some((t) => tagOf(t)) ? 'Openings' : 'Custom items',
      ) +
      '</div><small>Width and height are optional. Enter opening sizes for automatic deductions. Edit prices in the workbook.</small>' +
      groups,
    (x) => {
      const items = [];
      tags.forEach((tag, i) => {
        const groupHits = hits.filter((h, j) => h.tag === tag && checks[j].checked);
        if (!groupHits.length) return;
        const w = readLength(x['width' + i]),
          h = readLength(x['height' + i]);
        if (!(w >= 0 && h >= 0 && Number.isFinite(w + h))) throw Error('Check the opening sizes.');
        items.push({
          id: id(),
          code: 'CT-' + (project.groups.length + items.length + 1),
          name: x['item' + i].trim(),
          category: x.family,
          room: x.room.trim(),
          itemNo: /^D\d/.test(tag) ? 25 : /^W\d/.test(tag) ? 26 : 0,
          method: 'count',
          type: 'count',
          width: w,
          height: h,
          floor: project.floor,
          unit: 'No.',
          rate: 0,
          color: colour(tag),
          marks: groupHits.map((c, j) => ({
            id: id(),
            sheet: s.id,
            sourceId: c.sourceId,
            p: [c.pt],
            name: tag + ' ' + (j + 1),
            vector: c.vector,
          })),
        });
      });
      if (!items.length) throw Error('Select at least one item.');
      change(() => {
        for (const g of items)
          for (const m of g.marks) {
            if (m.vector) m.traceId = m.vector.id ??= id();
            delete m.vector;
          }
        project.groups.push(...items);
        groupId = items[0].id;
        markId = null;
        resetCAD();
        draft = [];
        tool = 'select';
        drawer = '';
        hideAll = false;
      });
    },
    'Add reviewed counts',
  );
  const checks = all('[data-check]'),
    map = $('#match-map'),
    ctx = map.getContext('2d'),
    img = new Image();
  const z = Math.min(1100 / s.w, 660 / s.h);
  map.width = s.w * z;
  map.height = s.h * z;
  function drawMap() {
    if (!map.isConnected) return;
    const n = checks.filter((c) => c.checked).length;
    $('#match-total').textContent = n + ' selected of ' + hits.length;
    $('#match-toggle').textContent = n ? 'Select none' : 'Select all';
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, map.width, map.height);
    if (img.naturalWidth) ctx.drawImage(img, 0, 0, map.width, map.height);
    hits.forEach((c, j) => {
      const [x, y] = c.pt.map((v) => v * z);
      ctx.fillStyle = checks[j].checked ? colour(c.tag) : '#8999a699';
      ctx.beginPath();
      ctx.arc(x, y, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(j + 1, x, y + 5);
    });
  }
  checks.forEach((c) => (c.onchange = drawMap));
  $('#match-toggle').onclick = () => {
    const any = checks.some((c) => c.checked);
    checks.forEach((c) => (c.checked = !any));
    drawMap();
  };
  map.onclick = (ev) => {
    const pt = [
      (ev.offsetX * map.width) / map.clientWidth / z,
      (ev.offsetY * map.height) / map.clientHeight / z,
    ];
    const i = hits.map((h, j) => [CAD.dist(h.pt, pt), j]).sort((a, b) => a[0] - b[0])[0];
    if (i[0] * z < 34) {
      checks[i[1]].checked = !checks[i[1]].checked;
      drawMap();
    }
  };
  img.onload = drawMap;
  img.src = s.demo
    ? 'data:image/svg+xml;charset=utf-8,' +
      encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="' +
          s.w +
          '" height="' +
          s.h +
          '">' +
          floorPlan(s.demo) +
          '</svg>',
      )
    : s.src;
  drawMap();
}
