// Trace tools edit a separate vector layer, leaving the imported page intact.
const commands = {
  select: ['V', 'Select', 'mouse-pointer-2'],
  line: ['L', 'Line', 'move-diagonal-2'],
  polyline: ['PL', 'Polyline', 'pentagon'],
  rectangle: ['REC', 'Rectangle', 'square-dashed'],
  circle: ['C', 'Circle', 'circle-plus'],
  move: ['M', 'Move', 'move'],
  copy: ['CO', 'Copy', 'copy'],
  offset: ['O', 'Offset', 'layers-2'],
  trim: ['TR', 'Trim', 'minus'],
  extend: ['EX', 'Extend', 'plus'],
  rotate: ['RO', 'Rotate', 'rotate-ccw'],
  mirror: ['MI', 'Mirror', 'move-diagonal-2'],
  scale: ['SC', 'Scale object', 'maximize-2'],
  join: ['J', 'Join', 'link'],
  explode: ['X', 'Explode', 'grid-2x2'],
  erase: ['E', 'Erase', 'trash-2'],
  distance: ['DI', 'Distance', 'ruler'],
};
const aliases = {
  PLINE: 'polyline',
  RECTANG: 'rectangle',
  RECT: 'rectangle',
  DIST: 'distance',
  DEL: 'erase',
  CP: 'copy',
  U: 'undo',
  UNDO: 'undo',
  REDO: 'redo',
  Z: 'fit',
  ZOOM: 'fit',
  CAL: 'calibrate',
  CALIBRATE: 'calibrate',
};
for (const [name, [key]] of Object.entries(commands)) {
  aliases[key] = name;
  aliases[name.toUpperCase()] = name;
}
let traceMode = false,
  selected = -1,
  command = 'select',
  points = [],
  cursorPt = null,
  ortho = false,
  snapping = true,
  underlay = true,
  traceShown = true,
  hitSnap = null,
  grip = null,
  value = 0,
  boundary = -1;
const vectors = () => sheet()?.vectors || [];
const entity = () => vectors()[selected];
const inputsNeeded = ['move', 'copy', 'offset', 'rotate', 'mirror', 'scale', 'erase', 'explode', 'join'];
function resetCommand() {
  command = 'select';
  points = [];
  cursorPt = null;
  hitSnap = null;
  grip = null;
  boundary = -1;
  value = 0;
}
function resetCAD() {
  resetCommand();
  traceMode = false;
  selected = -1;
  underlay = true;
  traceShown = true;
}
function traceHeader() {
  const s = sheet();
  return (
    '<div class="take-floor">' +
    floorControls() +
    '<div class="flow mode-switch">' +
    btn('cadTake', 'ruler', 'Measure', !traceMode ? 'on' : '') +
    btn('cadOpen', 'pencil-ruler', 'Trace', traceMode ? 'on' : '') +
    btn('engineOpen', 'box', '3D Engine', engineMode ? 'on' : '') +
    '</div>' +
    unitPicker() +
    (s ? scaleControls(s) : '') +
    (s
      ? btn('item:new', 'plus', 'Take off item', 'primary tiny') +
        btn('find:start', 'scan-line', 'Find similar', 'outline tiny')
      : '') +
    '<span class="grow"></span>' +
    (s
      ? btn('cadAuto', 'scan-line', 'Auto trace', 'outline tiny') +
        btn('cadDXF', 'file-down', 'DXF', 'outline tiny', 'Export scaled DXF')
      : '') +
    '</div>'
  );
}
function traceBar() {
  return (
    '<div class="toolbar cad-toolbar">' +
    arrows() +
    separation +
    btn('cadCalibrate', 'ruler', 'Calibrate', 'outline tiny') +
    Object.entries(commands)
      .map(([k, [alias, title, ic]]) =>
        btn('cadCmd:' + k, ic, title, k === command ? 'on' : '', title + ' (' + alias + ')'),
      )
      .join('') +
    btn('import', 'file-up', 'Import drawing', 'outline') +
    '</div>'
  );
}
function instruction() {
  const v = entity();
  if (command === 'select') return 'Select a path or type a command. Drag a grip to edit.';
  if (['trim', 'extend'].includes(command))
    return boundary < 0 ? 'Pick a cutting boundary.' : 'Pick the end of the line to ' + command + '.';
  if (inputsNeeded.includes(command) && !v) return 'Select a path to ' + command + '.';
  if (command === 'join') return 'Pick another path with a touching end. J joins the next pair.';
  if (command === 'offset') return 'Pick which side to offset towards.';
  if (['scale', 'rotate'].includes(command)) return 'Pick a base point.';
  if (command === 'polyline' && points.length) return 'Pick next point. Enter ends, C closes.';
  if (command === 'circle' && points.length)
    return 'Pick a point or type a radius in ' + unitName('m') + '.';
  return points.length
    ? 'Pick a second point or enter @x,y in ' + unitName('m') + '.'
    : 'Click the first point.';
}
function traceInspector() {
  const v = entity(),
    s = sheet();
  let meta = '';
  if (v) {
    const length = CAD.segments(v).reduce((sum, [a, b]) => sum + CAD.dist(a, b), 0);
    const metric = s.scale > 0;
    meta =
      '<div class="inspect"><div class="between"><h3>' +
      (v.closed ? 'Closed path' : v.p.length === 2 ? 'Line' : 'Open polyline') +
      '</h3>' +
      badge(v.p.length + ' points') +
      '</div><div class="data">Length<b>' +
      (metric ? quantityText(length * s.scale) : fmt(length) + ' px') +
      '</b></div>' +
      (v.closed
        ? '<div class="data">Area<b>' +
          (metric ? quantityText(QS.polygon(v.p) * s.scale ** 2, 'm²') : fmt(QS.polygon(v.p)) + ' px²') +
          '</b></div>'
        : '') +
      '<div class="stack" style="margin-top:14px">' +
      (metric
        ? btn('cadBill', 'calculator', 'Use in BOQ', 'primary')
        : btn('cadCalibrate', 'ruler', 'Calibrate first', 'primary')) +
      btn('item:trace', 'plus', 'Linked item or formula', 'outline') +
      btn('find:start', 'scan-line', 'Find similar', 'outline') +
      (!v.closed ? btn('cadCmd:join', 'link', 'Join ends · J', 'outline') : '') +
      '<div class="flow">' +
      btn('cadCmd:copy', 'copy', 'Copy', 'outline grow') +
      btn('cadCmd:erase', 'trash-2', 'Erase', 'danger grow') +
      '</div></div></div>';
  }
  return (
    '<div class="head">Trace properties<div class="grow"></div>' +
    ico('drawer', 'x', 'Close', 'mobileOnly') +
    '</div><div class="pad stack trace-controls">' +
    btn('cadSnap', 'focus', 'Snap · F3 ' + (snapping ? 'on' : 'off'), snapping ? 'link' : 'outline') +
    btn('cadOrtho', 'move', 'Ortho · F8 ' + (ortho ? 'on' : 'off'), ortho ? 'link' : 'outline') +
    btn(
      'cadSource',
      underlay ? 'eye' : 'eye-off',
      underlay ? 'Hide original' : 'Show original',
      'outline',
    ) +
    btn('cadBlank', 'file-plus', 'Blank drawing', 'outline') +
    '</div>' +
    meta +
    '<div class="pad"><h4>Commands</h4><p class="tiny muted" style="margin:9px 0">Select a tool or type its shortcut below the drawing. Press Esc to cancel.</p><div class="cad-list">' +
    Object.entries(commands)
      .map(([k, [alias, title]]) => btn('cadCmd:' + k, '', '<kbd>' + alias + '</kbd>' + title, 'tiny'))
      .join('') +
    '</div>' +
    '<p class="tiny muted">Coordinates use ' +
    unitName('m') +
    ' from the lower left. @3000mm,0 goes 3 m right. @2000mm&lt;90 goes 2 m up.</p></div>'
  );
}
function commandLine() {
  return (
    '<div class="cmdline"><div class="flow">' +
    (entity() && sheet().scale && command === 'select'
      ? btn('cadBill', 'calculator', 'Use in BOQ', 'mobileOnly accent')
      : '') +
    '<strong id="cmdname">' +
    e(commands[command][1]) +
    '</strong><span id="cmdhint" class="clip">' +
    e(instruction()) +
    '</span></div><div class="flow"><input autocomplete="off" id="cad-input" placeholder="Command or distance in ' +
    unitName('m') +
    '" aria-label="CAD command">' +
    btn('cadEnter', '', 'Enter', 'outline tiny') +
    btn('cadEscape', 'x', '', 'ic', 'Cancel command') +
    '</div></div>'
  );
}
function tracePath(v, i, preview = false) {
  const chosen = !preview && (i === selected || i === boundary);
  const color = preview ? '#f1820b' : chosen ? '#ef6b19' : '#00778a';
  const shape = v.closed ? 'polygon' : 'polyline';
  const pos = ' points="' + v.p.map((p) => p.join(',')).join(' ') + '"';
  return (
    '<g data-entity="' +
    i +
    '">' +
    (traceMode && !preview
      ? '<' + shape + pos + ' fill="none" stroke="transparent" stroke-width="' + 10 / scalePx + '"/>'
      : '') +
    '<' +
    shape +
    pos +
    ' fill="' +
    (chosen && v.closed ? '#fdac4224' : 'none') +
    '" stroke="' +
    color +
    '" stroke-linejoin="round" stroke-width="' +
    (chosen ? 2.6 : 1.6) / scalePx +
    '" ' +
    (preview ? 'stroke-dasharray="' + 6 / scalePx + '"' : '') +
    '/></g>'
  );
}
function drawCAD() {
  const s = sheet();
  if (!s || !$('#traces')) return;
  $('.drawing').style.opacity = traceMode ? (underlay ? '.52' : '0') : '1';
  $('#traces').style.pointerEvents = traceMode ? 'auto' : 'none';
  const layer = $('#traces');
  const stamp = [scalePx, selected, boundary, traceMode, traceShown].join('/');
  // Panning changes only the transform. Reuse paths on dense PDF drawings.
  const rebuild = grip || layer.geometryState !== stamp;
  if (rebuild) {
    layer.geometryState = stamp;
    layer.innerHTML =
      traceMode || traceShown
        ? vectors()
            .map((v, i) => (!traceMode && (s.pdf || s.original) && !v.id ? '' : tracePath(v, i)))
            .join('')
        : '';
  }
  if (traceMode) {
    $('#marks').innerHTML = '';
    $('#guide').textContent = 'Trace · F3 snap · F8 ortho · Space + drag to pan · Esc to cancel';
    $('#paper').classList.toggle('busy', command !== 'select');
    $('#cmdhint').textContent = instruction();
    if (rebuild && entity() && command === 'select') {
      layer.insertAdjacentHTML(
        'beforeend',
        entity()
          .p.map(
            ([x, y], i) =>
              '<rect data-grip="' +
              i +
              '" x="' +
              (x - 4 / scalePx) +
              '" y="' +
              (y - 4 / scalePx) +
              '" width="' +
              8 / scalePx +
              '" height="' +
              8 / scalePx +
              '" fill="white" stroke="#cf5c1b" stroke-width="' +
              1.7 / scalePx +
              '" style="cursor:move"/>',
          )
          .join(''),
      );
    }
    previewCAD();
  }
}
function previewCAD() {
  const el = $('#cad-preview');
  if (!el) return;
  let html = '';
  if (hitSnap) {
    const [x, y] = hitSnap.point;
    html +=
      '<rect x="' +
      (x - 5 / scalePx) +
      '" y="' +
      (y - 5 / scalePx) +
      '" width="' +
      10 / scalePx +
      '" height="' +
      10 / scalePx +
      '" fill="none" stroke="#028945" stroke-width="' +
      2 / scalePx +
      '"/>';
  }
  let ghost = null;
  if (traceMode && cursorPt) {
    const p = points.concat([cursorPt]);
    if (['line', 'polyline', 'rectangle', 'circle', 'distance'].includes(command))
      ghost = CAD.sketch(command, p);
    if (entity() && ['move', 'copy', 'mirror'].includes(command) && points.length)
      ghost = CAD.transform(entity(), command, points[0], cursorPt, value);
    if (entity() && command === 'offset' && value)
      try {
        ghost = CAD.offset(entity(), value, cursorPt);
      } catch {}
    if (ghost) html += tracePath(ghost, -1, true);
    if (points.length) {
      const d = CAD.dist(points.at(-1), cursorPt);
      html += labelSvg(
        cursorPt[0],
        cursorPt[1] - 20 / scalePx,
        sheet().scale ? quantityText(d * sheet().scale) : fmt(d) + ' px',
        '#213851',
      );
    }
  }
  el.innerHTML = html;
}
function snapPoint(pt, skip = -1) {
  hitSnap = snapping ? CAD.snap(vectors(), pt, 9 / scalePx, skip) : null;
  return hitSnap ? [...hitSnap.point] : pt;
}
function cadPoint(ev) {
  const raw = clamp(toDrawing(localPoint(ev))),
    last = points.at(-1);
  let p = snapPoint(raw, grip ? selected : -1);
  if (last && (ortho || ev.shiftKey) && !['rectangle', 'circle', 'mirror'].includes(command)) {
    p = [...p];
    const k = Math.abs(last[0] - p[0]) > Math.abs(last[1] - p[1]) ? 1 : 0;
    p[k] = last[k];
  }
  return p;
}
function cadOK(v) {
  return (
    v &&
    CAD.bounded(v, sheet()) &&
    CAD.segments(v).every(([a, b]) => CAD.dist(a, b) > 1e-6) &&
    (!v.closed || QS.polygon(v.p) > 1e-6)
  );
}
function commitPath(v, replace = false) {
  if (!cadOK(v)) {
    notify('Use distinct points inside the sheet.');
    return false;
  }
  change(() => {
    const arr = (sheet().vectors ??= []);
    if (replace) arr[selected] = { ...v, id: arr[selected].id };
    else {
      arr.push({ ...v, id: id() });
      selected = arr.length - 1;
    }
    resetCommand();
  });
  return true;
}
function askValue(k) {
  const length = k === 'offset';
  if (length && !sheet().scale) {
    notify('Set a scale first.');
    return;
  }
  const prompt = length
    ? 'Offset distance (mm)'
    : k === 'rotate'
      ? 'Angle (degrees counterclockwise)'
      : 'Scale factor';
  dialog(
    commands[k][1],
    length
      ? distanceField('Offset distance', 'v', 0.1)
      : field(prompt, 'v', k === 'rotate' ? 90 : 1.5, 'number').replace(
          'min="0"',
          k === 'rotate' ? 'min="-36000"' : 'min="0"',
        ),
    (x) => {
      if (+x.v === 0) throw Error('Use a non-zero value.');
      value = length ? validatedLength(x.v) / sheet().scale : +x.v;
      render();
    },
    'Next',
  );
  modal.addEventListener(
    'close',
    () => {
      if (!value && traceMode) {
        resetCommand();
        render();
      }
    },
    { once: true },
  );
}
function startCommand(k) {
  if (!traceMode) return;
  if (k === 'undo' || k === 'redo') {
    historyMove(k === 'undo');
    return;
  }
  if (k === 'fit') {
    resetView();
    draw();
    return;
  }
  if (k === 'calibrate') {
    traceAction('cadCalibrate');
    return;
  }
  if (!Object.hasOwn(commands, k)) return notify('Unknown command. Use a shortcut in the right panel.');
  resetCommand();
  command = k;
  drawer = '';
  if (!inputsNeeded.includes(k)) selected = -1;
  if (entity()) {
    if (k === 'join' && entity().closed) {
      resetCommand();
      render();
      return notify('Select an open line or polyline first.');
    }
    if (k === 'erase') {
      const remove = () =>
        change(() => {
          sheet().vectors.splice(selected, 1);
          selected = -1;
          resetCommand();
        });
      if (isLinked(entity()))
        ask(
          'Erase linked trace?',
          'Erasing this path removes its linked BOQ measurements. Undo restores both.',
          remove,
          'Erase',
        );
      else remove();
      return;
    }
    if (k === 'explode') {
      if (isLinked(entity())) {
        resetCommand();
        render();
        return notify('Copy the linked path before exploding it.');
      }
      change(() => {
        sheet().vectors.splice(
          selected,
          1,
          ...CAD.segments(entity()).map((p) => ({ p, closed: false })),
        );
        selected = -1;
        resetCommand();
      });
      return;
    }
    if (['offset', 'scale', 'rotate'].includes(k)) {
      render();
      askValue(k);
      return;
    }
  }
  render();
}
function acceptPoint(p, idx = -1) {
  const v = entity();
  if (command === 'select') {
    selected = idx;
    drawer = '';
    render();
    return;
  }
  if (inputsNeeded.includes(command) && !v) {
    if (idx < 0) return notify('Pick a trace path first.');
    selected = idx;
    startCommand(command);
    return;
  }
  if (command === 'join') {
    if (idx < 0 || idx === selected) return notify('Select a different path to join.');
    try {
      if (isLinked(vectors()[idx])) return notify('Pick an unlinked second path.');
      const out = CAD.join(v, vectors()[idx], 7 / scalePx);
      if (!cadOK(out)) return notify('Check that the ends form a valid path.');
      change(() => {
        const arr = vectors();
        arr[selected] = { ...out, id: v.id };
        arr.splice(idx, 1);
        if (idx < selected) selected--;
        resetCommand();
      });
      notify(out.closed ? 'Joined into a closed outline.' : 'Paths joined. Press J to join another.');
    } catch (err) {
      notify(err.message);
    }
    return;
  }
  if (['trim', 'extend'].includes(command)) {
    if (idx < 0) return notify('Pick a trace line.');
    if (boundary === -1) {
      boundary = idx;
      render();
      return;
    }
    if (idx === boundary) return notify('Pick a separate line.');
    try {
      const out = CAD.cut(vectors()[idx], vectors()[boundary], p, command === 'extend');
      selected = idx;
      commitPath(out, true);
    } catch (err) {
      notify(err.message);
    }
    return;
  }
  if (!CAD.bounded({ p: [p] }, sheet())) return notify('The point is outside this sheet.');
  if (['rotate', 'scale'].includes(command)) {
    commitPath(CAD.transform(v, command, p, null, value), true);
    return;
  }
  if (command === 'offset') {
    try {
      commitPath(CAD.offset(v, value, p));
    } catch (err) {
      notify(err.message);
    }
    return;
  }
  if (points.length && CAD.dist(points.at(-1), p) < 0.00001) return;
  if (command === 'polyline' && points.length >= 3 && CAD.dist(points[0], p) * scalePx < 8) {
    commitPath(CAD.path(points, true));
    return;
  }
  if (points.length === 0 || command === 'polyline') {
    points.push(p);
    cursorPt = null;
    draw();
    return;
  }
  const a = points[0];
  if (['move', 'copy', 'mirror'].includes(command)) {
    commitPath(CAD.transform(v, command, a, p, value), command === 'move');
    return;
  }
  if (command === 'distance') {
    notify(
      'Distance ' +
        (sheet().scale
          ? quantityText(CAD.dist(a, p) * sheet().scale, 'm', 6)
          : fmt(CAD.dist(a, p)) + ' px'),
    );
    resetCommand();
    render();
    return;
  }
  commitPath(CAD.sketch(command, [a, p]));
}
function cadEnter(raw) {
  const str = raw.trim().toUpperCase();
  if (command === 'polyline' && (!str || str === 'C' || str === 'CLOSE')) {
    if (points.length < (str ? 3 : 2)) return notify('Pick more vertices.');
    return commitPath(CAD.path(points, !!str));
  }
  if (!str) return;
  if (Object.hasOwn(aliases, str)) return startCommand(aliases[str]);
  if (command === 'select') return notify('Enter a drawing command first, such as L, PL or REC.');
  if (!sheet().scale) return notify('Calibrate this drawing to enter distances.');
  const mm = sheet().scale,
    base = points.at(-1);
  const parts = str.replace(/^@/, '').split(/[,<]/);
  const [x, y] = parts.map((n, i) => (i === 1 && str.includes('<') ? Number(n) : readLength(n)));
  if (
    parts.length > 2 ||
    !Number.isFinite(x) ||
    (parts.length === 2 && (!parts[1] || !Number.isFinite(y)))
  )
    return notify('Example commands include L, PL, CO and @2000,0.');

  if (!base && (parts.length === 1 || str.startsWith('@'))) return notify('Pick the first point.');
  if (parts.length === 2) {
    const angle = (y * Math.PI) / 180;
    const delta = str.includes('<')
      ? [(x * Math.cos(angle)) / mm, (-x * Math.sin(angle)) / mm]
      : [x / mm, -y / mm];
    acceptPoint(CAD.add(str.startsWith('@') ? base : [0, sheet().h], delta));
  } else if (x > 0) {
    let v = cursorPt && CAD.dist(base, cursorPt) > 0 ? CAD.sub(cursorPt, base) : [1, 0];
    acceptPoint(CAD.add(base, CAD.mul(v, x / (mm * CAD.norm(v)))));
  }
}
function traceBill() {
  const v = entity();
  if (!v || !sheet().scale) return;
  if (v.closed && QS.intersects(v.p)) return notify('Correct crossing edges before measuring.');
  const choices = Q.items.flatMap((it) =>
    it.units
      .filter((u) => u === 'm' || (v.closed && ['m²', 'm³'].includes(u)))
      .map((u) => [it.no + '_' + u, Q.pad(it.no) + ' · ' + it.name + ' (' + unitName(u) + ')']),
  );
  dialog(
    'Measure selected trace',
    '<p class="tiny muted">This measurement follows edits to the selected trace. Widths, heights and room details can be edited from the workbook.</p>' +
      choose('BOQ work item', 'billtype', choices, v.closed ? '21_m²' : '23_m') +
      '<div id="depth-entry" class="hide">' +
      distanceField('Depth for volume', 'depth', 0.15) +
      '</div>' +
      field('Room / zone', 'room', 'Unassigned') +
      field('Rate per selected unit (' + project.currency + ')', 'rate', 0, 'number'),
    (x) => {
      const [n, u] = x.billtype.split('_'),
        item = Q.items[+n - 1],
        type = { m: 'length', 'm²': 'area', 'm³': 'volume' }[u];
      const depth = type === 'volume' ? validatedLength(x.depth) : 0.15;
      const p = clone(v.p);
      if (type === 'length' && v.closed) p.push([...p[0]]);
      const mid = id(),
        gid = id();
      change(() => {
        project.groups.push({
          id: gid,
          marks: [
            { id: mid, sheet: sheetId, name: 'Trace ' + (selected + 1), p, traceId: (v.id ??= id()) },
          ],
          floor: project.floor,
          itemNo: +n,
          room: x.room.trim(),
          category: categoryByNo(+n) || 'Custom items',
          code: 'TR-' + Q.pad(+n) + '-' + (project.groups.length + 1),
          name: item.name,
          unit: u,
          rate: +baseRate(x.rate, u),
          depth,
          type,
          color: colors[item.section],
        });
        resetCAD();
        groupId = gid;
        markId = mid;
        drawer = '';
      });
      notify('Measurement added to ' + currentFloor() + ' and the workbook.');
    },
    'Add to BOQ',
  );
  modal.querySelector('select').onchange = (ev) =>
    $('#depth-entry').classList.toggle('hide', !ev.target.value.endsWith('m³'));
}
async function detectLines() {
  const s = sheet();
  if (!s) return importDrawing();
  const img = new Image();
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
  await img.decode();
  if (s !== sheet()) return;
  const canvas = document.createElement('canvas'),
    factor = Math.min(1, 2400 / Math.max(s.w, s.h));
  canvas.width = Math.round(s.w * factor);
  canvas.height = Math.round(s.h * factor);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  dialog(
    'Auto trace straight lines',
    (vectors().length
      ? '<p class="notice">This sheet already has editable paths. Cancel and choose Trace to edit them. Running detection again can create duplicate lines.</p>'
      : '') +
      '<p class="tiny muted">Detect horizontal and vertical ink runs on the original sheet. Review the result. Select a line and use J to join touching ends. Remove text, hatches and dimension lines. Curves and diagonal walls may need manual tracing.</p>' +
      '<div class="flow">' +
      field('Darkness threshold (1–254)', 'threshold', 155, 'number') +
      field('Minimum length (% of width)', 'pct', 2, 'number') +
      '</div>' +
      (vectors().length
        ? choose(
            'Current editable paths',
            'policy',
            [
              ['keep', 'Keep existing and add detected lines'],
              ['replace', 'Replace paths and remove their linked measurements'],
            ],
            'keep',
          )
        : '') +
      '<small>Higher thresholds include lighter lines. Increase minimum length to skip small details.</small>',
    (x) => {
      if (+x.threshold < 1 || +x.threshold > 254 || +x.pct <= 0 || +x.pct > 100)
        throw Error('Check the threshold and length.');
      const found = CAD.raster(
        pixels,
        canvas.width,
        canvas.height,
        +x.threshold,
        Math.max(6, (canvas.width * x.pct) / 100),
      ).map((v) => ({
        closed: false,
        p: v.p.map((p) => p.map((z, i) => z * (i ? s.h / canvas.height : s.w / canvas.width))),
      }));
      if (!found.length || found.length > 8000)
        throw Error(
          found.length
            ? 'Over 8,000 lines. Increase the minimum length.'
            : 'No lines found. Reduce the length or increase the threshold.',
        );
      change(() => {
        s.vectors = x.policy === 'replace' ? found : vectors().concat(found);
        resetCAD();
        traceMode = true;
        drawer = '';
        tool = 'select';
        draft = [];
      });
      notify(found.length + ' lines detected. Review the trace before using quantities.');
    },
    'Trace lines',
  );
}
function traceAction(a, v) {
  const s = sheet();
  if (a === 'cadBlank') {
    dialog(
      'New blank drawing',
      field('Name', 'label', 'Floor sketch') +
        '<div class="flow">' +
        distanceField('Width', 'w', 30) +
        distanceField('Height', 'h', 20) +
        '</div>',
      (x) => {
        x.w = validatedLength(x.w);
        x.h = validatedLength(x.h);
        if (Math.min(x.w, x.h) < 0.1 || Math.max(x.w, x.h) > 10000)
          throw Error('Use 0.1 to 10,000 metres.');
        const canvas = document.createElement('canvas');
        canvas.width = 1;
        canvas.height = 1;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, 1, 1);
        change(() => {
          const sh = {
            id: id(),
            code: 'SK-' + (project.sheets.length + 1),
            name: x.label,
            scale: 0.01,
            nativeScale: 0.01,
            w: +x.w * 100,
            h: +x.h * 100,
            src: canvas.toDataURL(),
            vectors: [],
            floor: project.floor,
          };
          project.sheets.push(sh);
          sheetId = sh.id;
          resetView();
          resetCAD();
          traceMode = true;
          tool = 'select';
          draft = [];
          reference = null;
        });
      },
      'Create drawing',
    );
    return;
  }
  if (a === 'cadTake') {
    engineMode = false;
    resetCAD();
    traceMode = false;
    markId = null;
    drawer = '';
    draft = [];
    startMeasuring();
    return;
  }
  if (!s) return importDrawing();
  if (a === 'cadOpen') {
    engineMode = false;
    resetCAD();
    traceMode = true;
    markId = null;
    tool = 'select';
    drawer = '';
    draft = [];
    render();
    return;
  }
  if (a === 'cadCalibrate') {
    if (s.locked) return scaleMenu();
    resetCommand();
    traceMode = false;
    activate('scale');
    return;
  }
  if (a === 'cadCmd') return startCommand(v);
  if (a === 'cadEnter') {
    const input = $('#cad-input');
    const text = input.value;
    input.value = '';
    input.blur();
    return cadEnter(text);
  }
  if (a === 'cadEscape') return startCommand('select');
  if (a === 'cadSnap') snapping = !snapping;
  if (a === 'cadOrtho') ortho = !ortho;
  if (a === 'cadSource') underlay = !underlay;
  if (a === 'cadShow') traceShown = !traceShown;
  if (a === 'cadAuto') return detectLines();
  if (a === 'cadBill') return traceBill();
  if (a === 'cadDXF') {
    if (!s.scale) return notify('Calibrate this drawing before exporting.');
    if (!vectors().length) return notify('Create a trace before exporting.');
    return download(CAD.dxf(s), s.code + '-trace-mm.dxf', 'application/dxf');
  }
  render();
}
document.addEventListener('keydown', (ev) => {
  if (modal.open || page !== 'takeoff' || !traceMode || ev.metaKey || ev.ctrlKey || ev.altKey || drag)
    return;
  const t = ev.target,
    k = ev.key;
  if (k === 'Escape') {
    ev.preventDefault();
    startCommand('select');
    return;
  }
  if (k === 'F3' || k === 'F8') {
    ev.preventDefault();
    traceAction(k === 'F3' ? 'cadSnap' : 'cadOrtho');
    return;
  }
  if (t.id === 'cad-input') {
    if (k === 'Enter' || (k === ' ' && Object.hasOwn(aliases, t.value.toUpperCase()))) {
      ev.preventDefault();
      traceAction('cadEnter');
    }
    return;
  }
  if (t.matches('input,select,textarea')) return;
  if (k === 'Delete' && entity()) {
    ev.preventDefault();
    startCommand('erase');
    return;
  }
  if (k === 'Backspace') {
    ev.preventDefault();
    points.pop();
    draw();
    return;
  }
  if (k === 'Enter') {
    ev.preventDefault();
    cadEnter('');
    return;
  }
  if (k === ' ') {
    ev.preventDefault();
    space = true;
    return;
  }
  if (/^[a-z0-9@.\-]$/i.test(k)) {
    ev.preventDefault();
    const input = $('#cad-input');
    input.focus();
    input.value = k;
  }
});
document.addEventListener(
  'pointerdown',
  (ev) => {
    const paper = ev.target.closest('#paper');
    if (!traceMode || !paper || space || ev.button === 1 || ev.altKey) return;
    ev.stopImmediatePropagation();
    if (ev.button !== 0) return;
    if (ev.target.dataset.grip !== undefined) {
      grip = { index: +ev.target.dataset.grip, old: snapshot() };
      paper.setPointerCapture(ev.pointerId);
      return;
    }
    const idx = ev.target.closest('[data-entity]')?.dataset.entity;
    const p = cadPoint(ev);
    acceptPoint(p, idx == null ? -1 : +idx);
  },
  true,
);
document.addEventListener(
  'pointermove',
  (ev) => {
    if (!traceMode || !ev.target.closest('#paper') || drag || !sheet()) return;
    ev.stopImmediatePropagation();
    cursorPt = cadPoint(ev);
    if (grip) {
      entity().p[grip.index] = cursorPt;
      drawCAD();
      return;
    }
    const s = sheet();
    $('#coords').textContent = hitSnap
      ? hitSnap.label
      : s.scale
        ? 'X ' +
          quantityText(cursorPt[0] * s.scale) +
          ' Y ' +
          quantityText((s.h - cursorPt[1]) * s.scale)
        : 'Uncalibrated';
    previewCAD();
  },
  true,
);
function endGrip(ev) {
  if (!grip) return;
  const old = grip.old;
  grip = null;
  if (ev.type === 'pointercancel' || !cadOK(entity())) project = old.project;
  else {
    syncTraces();
    undoStack.push(old);
    if (undoStack.length > 40) undoStack.shift();
    redoStack = [];
    save();
  }
  render();
}
document.addEventListener('pointerup', endGrip);
document.addEventListener('pointercancel', endGrip);
