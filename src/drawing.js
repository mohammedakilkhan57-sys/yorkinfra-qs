let scalePx = 1,
  origin = [0, 0];
function fitScale() {
  const el = $('#paper'),
    s = sheet();
  return s ? Math.max(0.001, Math.min((el.clientWidth - 48) / s.w, (el.clientHeight - 146) / s.h)) : 1;
}
function localPoint(ev) {
  const r = $('#paper').getBoundingClientRect();
  return [ev.clientX - r.left, ev.clientY - r.top];
}
function toDrawing(pt) {
  return pt.map((z, i) => (z - origin[i]) / scalePx);
}
function clamp(p) {
  return p.map((z, i) => Math.min(i ? sheet().h : sheet().w, Math.max(0, z)));
}
function zoomAt(factor, p) {
  const paper = $('#paper');
  if (!paper || !sheet()) return;
  const c = [paper.clientWidth / 2, paper.clientHeight / 2],
    focus = p || c;
  const next = Math.min(160, Math.max(0.2, zoom * factor));
  offset = offset.map((v, i) => v + (focus[i] - c[i] - v) * (1 - next / zoom));
  zoom = next;
  cameraFrame();
}
let cameraRequest = 0;
function cameraFrame() {
  if (cameraRequest) return;
  cameraRequest = requestAnimationFrame(() => {
    cameraRequest = 0;
    if (page === 'takeoff') draw();
  });
}
function resetView() {
  offset = [0, 0];
  zoom = 1;
}
function labelSvg(x, y, label, color) {
  const fs = 11.8 / scalePx,
    w = (label.length * 6.5 + 16) / scalePx,
    h = 21 / scalePx;
  return (
    '<g pointer-events="none"><rect x="' +
    (x - w / 2) +
    '" y="' +
    (y - h / 2) +
    '" width="' +
    w +
    '" height="' +
    h +
    '" rx="' +
    4 / scalePx +
    '" fill="' +
    color +
    '"/><text x="' +
    x +
    '" y="' +
    (y + fs * 0.33) +
    '" font-size="' +
    fs +
    '" font-weight="600" font-family="Arial,sans-serif" fill="white" text-anchor="middle">' +
    e(label) +
    '</text></g>'
  );
}
function pointSvg(p, color, i) {
  return (
    '<circle class="handle" data-point="' +
    i +
    '" cx="' +
    p[0] +
    '" cy="' +
    p[1] +
    '" r="' +
    4.8 / scalePx +
    '" stroke="' +
    color +
    '" fill="white" stroke-width="' +
    2 / scalePx +
    '"/>'
  );
}
function shape(g, m, index) {
  const p = m.p,
    type = g.type,
    area = type === 'area' || type === 'volume',
    c = m.subtract ? '#c53541' : g.color;
  const sel = m.id === markId;
  const center = [0, 1].map((k) => p.reduce((sum, pt) => sum + pt[k], 0) / p.length);
  let str = '<g data-mark="' + m.id + '" class="mark">';
  if (type === 'count') {
    str +=
      '<circle cx="' +
      p[0][0] +
      '" cy="' +
      p[0][1] +
      '" r="' +
      10 / scalePx +
      '" fill="' +
      c +
      '" stroke="white" stroke-width="' +
      1.7 / scalePx +
      '"/><text x="' +
      p[0][0] +
      '" y="' +
      (p[0][1] + 3.7 / scalePx) +
      '" font-size="' +
      11 / scalePx +
      '" text-anchor="middle" fill="white" font-weight="600" font-family="Arial" pointer-events="none">' +
      (m.subtract ? '−' : index + 1) +
      '</text>';
  } else {
    const curve = g.method === 'arc' ? Estimate.arc(p) : null;
    const attr =
      'points="' +
      (curve?.points || p).map((v) => v.join(',')).join(' ') +
      '" stroke="' +
      c +
      '" stroke-linejoin="round"';
    if (!area)
      str +=
        '<polyline ' + attr + ' stroke-width="' + 13 / scalePx + '" fill="none" stroke-opacity="0"/>';
    str +=
      '<' +
      (area ? 'polygon' : 'polyline') +
      ' ' +
      attr +
      ' stroke-width="' +
      (sel ? 3.3 : area ? 1.9 : 3) / scalePx +
      '" fill="' +
      (area ? c : 'none') +
      '" fill-opacity="' +
      (sel ? 0.28 : g.id === groupId ? 0.19 : 0.125) +
      '" ' +
      (m.subtract ? 'stroke-dasharray="' + 6 / scalePx + '"' : '') +
      '/>';
    const pxWidth = (Math.max(...p.map((z) => z[0])) - Math.min(...p.map((z) => z[0]))) * scalePx;
    const xy = area ? center : [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2];
    if ((pxWidth > 100 && scalePx * sheet().w > 480) || sel)
      str += labelSvg(
        xy[0],
        xy[1] + (area ? 0 : 16 / scalePx),
        !sheet().scale && g.type !== 'count'
          ? 'Set scale'
          : quantityText(QS.quantity(project, g, m), g.unit),
        c,
      );
  }
  if (sel) str += p.map((a, i) => pointSvg(a, c, i)).join('');
  return str + '</g>';
}
function draw() {
  const el = $('#paper'),
    s = sheet();
  if (!el) return;
  el.classList.toggle('busy', tool !== 'select' && tool !== 'pan');
  el.classList.toggle('pan', tool === 'pan');
  if (s) {
    scalePx = zoom * fitScale();
    origin = [
      (el.clientWidth - s.w * scalePx) / 2 + offset[0],
      (el.clientHeight - s.h * scalePx) / 2 + offset[1],
    ];
    $('#matrix').setAttribute('transform', 'translate(' + origin.join(' ') + ') scale(' + scalePx + ')');
    $('.zoom').textContent = Math.round(zoom * 100) + '%';
    const marks = $('#marks');
    if (!traceMode && (drag?.type !== 'pan' || !marks.dataset.ready))
      marks.innerHTML = hideAll
        ? ''
        : listGroups()
            .filter((g) => !g.hidden)
            .flatMap((g) =>
              g.marks.map((m, i) => (m.sheet === s.id ? { g, m, i } : null)).filter(Boolean),
            )
            .sort(
              (a, b) =>
                (a.m.id === markId) * 10 +
                (a.g.type === 'count') * 5 +
                (a.g === group()) -
                ((b.m.id === markId) * 10 + (b.g.type === 'count') * 5 + (b.g === group())),
            )
            .map((a) => shape(a.g, a.m, a.i))
            .join('');
    marks.dataset.ready = 'true';
  }
  preview();
  drawCAD();
  if (s) renderDetail(s);
}
function preview() {
  const h = $('#hint'),
    s = sheet(),
    g = group(),
    active = tool !== 'select' && tool !== 'pan',
    scaling = ['scale', 'verify'].includes(tool);
  if (!h) return;
  $('#guide').textContent =
    tool === 'select'
      ? 'Select a measurement to edit it. Scroll to zoom. Hold Space to pan.'
      : tool === 'pan'
        ? 'Drag to pan. Scroll to zoom.'
        : scaling
          ? 'Pick two points a known distance apart.'
          : 'Hold Shift for horizontal or vertical lines. Esc cancels.';
  h.classList.toggle('hide', !active || !s);
  if (!active || !s) {
    $('#preview').innerHTML = '';
    return;
  }
  if (tool === 'template') {
    previewTemplate();
    return;
  }
  const p = draft.slice();
  if (pointer) p.push(pointer);
  const c = scaling ? '#25364e' : subtract ? '#ce3744' : g?.color;
  const area = tool === 'area' || tool === 'volume';
  let label = scaling
    ? draft.length
      ? 'Pick the second point'
      : tool === 'verify'
        ? 'Verify scale · Pick first point'
        : 'Pick first reference point'
    : tool === 'count'
      ? 'Click to place a count'
      : !draft.length
        ? 'Click to start'
        : 'Click to add a point';
  if (p.length >= 2 && draft.length && !scaling) {
    label = quantityText(Estimate.one(g, p, s.scale), g.unit);
    if (area) label += ' · Edge ' + quantityText(QS.distance(p.at(-2), p.at(-1)) * s.scale);
  }
  const canFinish = !scaling && draft.length >= (area ? 3 : 2);
  h.innerHTML =
    '<span>' +
    (subtract ? 'Deduct · ' : '') +
    e(label) +
    '</span>' +
    (tool === 'scale' && !draft.length ? btn('scale:menu', '', 'Other scales', 'tiny') : '') +
    (draft.length ? btn('backPoint', 'undo-2', '', '', 'Remove last point') : '') +
    (canFinish ? btn('finish', 'check', 'Finish', 'accent') : '') +
    ico('cancel', 'x', 'Cancel');
  $('#preview').innerHTML =
    '<g pointer-events="none">' +
    (p.length > 1
      ? '<' +
        (area ? 'polygon' : 'polyline') +
        ' points="' +
        p.map((pt) => pt.join(',')).join(' ') +
        '" stroke="' +
        c +
        '" stroke-width="' +
        2 / scalePx +
        '" fill="' +
        (area ? c : 'none') +
        '" fill-opacity=".17" stroke-dasharray="' +
        6 / scalePx +
        '"/>'
      : '') +
    draft.map((pt, i) => pointSvg(pt, c, i)).join('') +
    '</g>';
}
let pendingMeasure = null;
function startMeasuring() {
  if (!sheet()) {
    notify('Import a drawing first, then click Measure.');
    importDrawing();
    return;
  }
  activate(group()?.type || 'area');
}
function resumePendingMeasure() {
  if (!pendingMeasure || !sheet()?.scale) return false;
  const pending = pendingMeasure;
  pendingMeasure = null;
  activate(pending.kind, pending.negative);
  return true;
}
function activate(kind, negative = false) {
  if (kind === 'scale' && sheet()?.locked) return scaleMenu();
  if (traceMode) resetCAD();
  if (!sheet() && kind !== 'select') {
    notify('Import a drawing first, then click Measure.');
    importDrawing();
    return;
  }
  if (units[kind] && kind !== 'count' && !sheet().scale) {
    pendingMeasure = { kind, negative };
    activate('scale');
    notify('Calibrate this sheet first — measuring starts straight after.');
    return;
  }
  if (units[kind] || kind === 'select') pendingMeasure = null;
  pointer = null;
  markId = null;
  draft = [];
  subtract = negative;
  drawer = '';
  if (units[kind]) {
    if (group()?.type !== kind) {
      const found = listGroups().find((g) => g.type === kind);
      if (!found) {
        tool = 'select';
        render();
        return groupEditor(null, kind);
      }
      groupId = found.id;
    }
    group().hidden = false;
    hideAll = false;
  }
  tool = kind;
  render();
}
function endMark() {
  const g = group(),
    s = sheet();
  if (!g || !units[tool] || draft.length < (tool === 'count' ? 1 : tool === 'length' ? 2 : 3)) return;
  if ((tool === 'area' || tool === 'volume') && QS.intersects(draft))
    return notify('Edges cross. Undo the last point or press Esc.');
  if (tool === 'count' && !subtract && duplicatePoint(draft[0])) {
    draft = [];
    preview();
    return notify('An item is already counted at this point.');
  }
  if (g.method === 'arc' && !Estimate.arc(draft))
    return notify('Pick three distinct points on the curve.');
  if (!Number.isFinite(Estimate.one(g, draft, s.scale)) || Estimate.one(g, draft, s.scale) < 0)
    return notify('Check formula inputs.');
  if (!(QS.measure(tool, draft, s.scale, g.depth) > 0)) return notify('Choose distinct points.');
  const m = {
    id: id(),
    sheet: s.id,
    subtract,
    p: draft,
    name: (subtract ? 'Deduction' : tools[tool][1]) + ' ' + (g.marks.length + 1),
  };
  change(() => {
    g.marks.push(m);
    draft = [];
    pointer = null;
    if (tool !== 'count') {
      tool = 'select';
      markId = m.id;
      subtract = false;
    }
  });
}
let space = false;
function pointAt(ev) {
  let p = clamp(toDrawing(localPoint(ev)));
  if (
    !traceMode &&
    traceShown &&
    vectors().length &&
    !['pan', 'select', 'count'].includes(tool) &&
    !ev.altKey
  )
    p = snapPoint(p);
  if (ev.shiftKey && draft.length && tool !== 'count') {
    const prev = draft.at(-1),
      k = Math.abs(prev[0] - p[0]) < Math.abs(prev[1] - p[1]) ? 0 : 1;
    p[k] = prev[k];
  }
  return p;
}
document.addEventListener(
  'wheel',
  (ev) => {
    if (!ev.target.closest('#paper') || !sheet()) return;
    ev.preventDefault();
    zoomAt(Math.exp(-Math.sign(ev.deltaY) * 0.14), localPoint(ev));
  },
  { passive: false },
);
document.addEventListener('pointerdown', (ev) => {
  const el = ev.target.closest('#paper');
  if (!el || !sheet() || ev.button === 2 || drag) return;
  if (typeof engineMode !== 'undefined' && engineMode && ev.target.closest('[data-engine]')) return;
  if (tool === 'template' && !space && ev.button === 0) {
    templatePoint(clamp(toDrawing(localPoint(ev))));
    return;
  }
  const item = ev.target.closest('[data-mark]'),
    idx = ev.target.dataset.point;
  const pt = localPoint(ev),
    p = toDrawing(pt);
  if (ev.altKey && activeRef()) {
    drag = { type: 'ref', pt, x: reference.x, y: reference.y };
  } else if (tool === 'pan' || space || ev.button === 1) {
    drag = { type: 'pan', pt, offset };
    el.classList.add('drag');
  } else if (tool === 'select') {
    if (item && idx != null && findMark()) drag = { type: 'edit', idx: +idx, old: snapshot() };
    else if (item) {
      markId = item.dataset.mark;
      groupId = listGroups().find((g) => g.marks.some((m) => m.id === markId)).id;
      render();
      return;
    } else {
      drag = { type: 'pan', pt, offset, clear: true };
    }
  } else {
    if (p[0] < 0 || p[1] < 0 || p[0] > sheet().w || p[1] > sheet().h) return;
    const dot = pointAt(ev);
    if (
      draft.length >= 3 &&
      QS.distance(dot, draft[0]) * scalePx < 9 &&
      ['area', 'volume'].includes(tool)
    ) {
      endMark();
      return;
    }
    if (draft.length && QS.distance(dot, draft.at(-1)) * scalePx < 2) return;
    draft.push(dot);
    pointer = null;
    if (tool === 'count' || (group()?.method === 'arc' && tool === 'length' && draft.length === 3)) {
      endMark();
      return;
    }
    preview();
    if (['scale', 'verify'].includes(tool) && draft.length === 2) calibrate(draft);
    return;
  }
  el.setPointerCapture(ev.pointerId);
});
document.addEventListener('pointermove', (ev) => {
  const el = ev.target.closest('#paper');
  if (!el || !sheet()) return;
  const pt = localPoint(ev);
  if (drag?.type === 'ref') {
    reference.x = drag.x + (pt[0] - drag.pt[0]) / scalePx;
    reference.y = drag.y + (pt[1] - drag.pt[1]) / scalePx;
    $('#overlay').setAttribute('transform', 'translate(' + reference.x + ' ' + reference.y + ')');
    return;
  }
  if (drag?.type === 'pan') {
    offset = pt.map((x, i) => drag.offset[i] + x - drag.pt[i]);
    cameraFrame();
    return;
  }
  const p = pointAt(ev);
  if (!traceMode && tool !== 'select' && tool !== 'pan') previewCAD();
  if (drag?.type === 'edit') {
    findMark().p[drag.idx] = p;
    draw();
    return;
  }
  $('#coords').textContent = sheet().scale
    ? 'X ' +
      quantityText(p[0] * sheet().scale) +
      '   Y ' +
      quantityText((sheet().h - p[1]) * sheet().scale)
    : 'Unscaled';
  if (draft.length) {
    pointer = p;
    preview();
  }
});
function release(ev) {
  if (!drag) return;
  const old = drag;
  drag = null;
  $('#paper')?.classList.remove('drag');
  if (old.type === 'edit') {
    const g = group(),
      m = findMark();
    if (
      ev.type === 'pointercancel' ||
      (['area', 'volume'].includes(g.type) && QS.intersects(m.p)) ||
      (g.method === 'arc' && !Estimate.arc(m.p)) ||
      (g.type === 'count' && duplicatePoint(m.p[0], m.id)) ||
      !QS.measure(g.type, m.p, sheet().scale, g.depth)
    ) {
      project = old.old.project;
      notify('Edit cancelled. Check the shape.');
    } else {
      syncEditedMark(g, m);
      undoStack.push(old.old);
      if (undoStack.length > 40) undoStack.shift();
      redoStack = [];
      save();
    }
    render();
  } else if (old.clear && QS.distance(old.pt, localPoint(ev)) < 3) {
    markId = null;
    drawer = '';
    render();
  }
}
document.addEventListener('pointerup', release);
document.addEventListener('pointercancel', release);
document.addEventListener('dblclick', (ev) => {
  if (ev.target.closest('#paper') && draft.length && units[tool]) endMark();
});
window.addEventListener('resize', draw);
async function savePNG() {
  if (!sheet()) return;
  const s = sheet(),
    f = Math.min(3, 4200 / Math.max(s.w, s.h));
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    Math.round(s.w * f) +
    '" height="' +
    Math.round(s.h * f) +
    '" viewBox="0 0 ' +
    s.w +
    ' ' +
    s.h +
    '">' +
    $('.drawing').innerHTML +
    (traceShown
      ? vectors()
          .map((v, i) => tracePath(v, i))
          .join('')
      : '') +
    $('#marks').innerHTML.replace(/<circle class="handle"[^>]*>(<\/circle>)?/g, '') +
    '</svg>';
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    c.getContext('2d').drawImage(img, 0, 0);
    c.toBlob((b) => {
      if (b) download(b, s.code + '.png');
    }, 'image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}
