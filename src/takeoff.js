// An open catalogue. A group may have many signed measurements on one floor.
const catalogue = [
  ['Openings', 'Doors|Windows|Ventilators|Shutters', 'count', [25, 26]],
  ['Structural', 'Footings|Columns|Beams|Slabs', 'volume', [5, 6, 7, 8]],
  ['Masonry', 'External walls|Internal walls|Partitions', 'wall', [12, 12, 13]],
  ['Flooring', 'Tiles|Marble|Granite|Skirting', 'area', [21, 29, 29, 23]],
  ['Finishing', 'Plastering|Painting|Cladding|False ceilings', 'area', [16, 19, 0, 24]],
  ['Staircases', 'Steps|Risers|Treads|Handrails', 'count', [9, 9, 9, 28]],
  ['Carpentry', 'Wardrobes|Cabinets|Kitchen units', 'area', [30, 30, 30]],
  ['Electrical', 'Switches|Sockets|Lights|Cables', 'count', [35, 35, 36, 33]],
  ['Plumbing', 'Pipes|Fittings|Sanitary fixtures', 'length', [31, 0, 37]],
  ['External works', 'Boundary walls|Paving|Landscaping', 'length', [43, 44, 45]],
  ['Custom items', 'Custom item', 'area', []],
];
let reportRoom = '*',
  reportCategory = '*';
const categoryByNo = (n) => catalogue.find((c) => c[3].includes(n) && n)?.[0];
const groupCategory = (g) =>
  g.category ||
  categoryByNo(numbered(g)) ||
  Q.sections[Q.items[numbered(g) - 1]?.section]?.[0] ||
  'Other';
const categoryItems = (n) => catalogue[n][1].split('|');
const roomOf = (g) => g.room || 'Unassigned';
const filterBy = (fn) => [
  ['*', 'All'],
  ...[...new Set(project.groups.map(fn))].sort().map((t) => [t, t]),
];
function reportFilters() {
  return (
    choose('Room', 'report-room', filterBy(roomOf), reportRoom) +
    choose('Category', 'report-category', filterBy(groupCategory), reportCategory) +
    btn('print', 'printer', 'PDF', 'outline', 'Print or save as PDF')
  );
}
function resetReports() {
  reportRoom = reportCategory = '*';
}
function inReport(g) {
  return (
    (reportRoom === '*' || reportRoom === roomOf(g)) &&
    (reportCategory === '*' || reportCategory === groupCategory(g))
  );
}
document.addEventListener('change', (ev) => {
  const t = ev.target;
  if (t.name === 'report-room') {
    reportRoom = t.value;
    render();
  }
  if (t.name === 'report-category') {
    reportCategory = t.value;
    render();
  }
});
function measureSummary(r) {
  const g = project.groups.find((g) => g.id === r.id);
  if (!g) return '';
  const details = breakdownFields(g, r);
  return (
    '<details class="breakdown"><summary>' +
    e(groupCategory(g) + ' · ' + roomOf(g)) +
    '</summary>' +
    details
      .filter(([, v]) => v !== '')
      .map(([n, v]) => '<div class="between"><span>' + e(n) + '</span><b>' + e(v) + '</b></div>')
      .join('') +
    '</details>'
  );
}
function breakdownFields(g, r) {
  const fmtD = (x) => (x ? quantityText(x) : '');
  const len =
    g.type === 'length' || g.method === 'perimeter' || (r.width && g.type !== 'count') ? r.run : g.len;
  return [
    ['Length', fmtD(len)],
    ['Width', fmtD(g.width || r.width)],
    ['Height', fmtD(g.method === 'height' ? r.run : g.height)],
    [
      'Thickness / depth',
      fmtD(g.method === 'thickness' ? r.run : g.type === 'volume' ? g.depth : g.thick),
    ],
    ['Items', r.totalCount ?? ''],
    ...(r.face && g.method === 'wallVolume'
      ? [
          ['Gross area', quantityText(r.face.gross, 'm²')],
          ['Deduct area', quantityText(r.face.deduction, 'm²')],
          ['Net area', quantityText(r.face.net, 'm²')],
        ]
      : []),
    ['Gross', quantityText(r.gross, g.unit)],
    ['Deductions', quantityText(r.deduction, g.unit)],
    ['Net', quantityText(r.qty, g.unit)],
  ];
}
function dimensionColumns(g, r) {
  const convert = (x) => (x ? x * unitFactor('m') : '');
  return [
    roomOf(g),
    groupCategory(g),
    convert(
      g.type === 'length' || g.method === 'perimeter' || (r.width && g.type !== 'count') ? r.run : g.len,
    ),
    convert(g.width || r.width),
    convert(g.method === 'height' ? r.run : g.height),
    convert(g.method === 'thickness' ? r.run : g.type === 'volume' ? g.depth : g.thick),
    r.totalCount ?? '',
    r.gross * unitFactor(g.unit),
    r.deduction * unitFactor(g.unit),
    g.formula || Estimate.methods[g.method] || g.source || g.type,
    ...['gross', 'deduction', 'net'].map((k) => (r.face ? r.face[k] * unitFactor('m²') : '')),
  ];
}
function detailHeaders() {
  const u = unitName('m', true);
  return [
    'Room',
    'Category',
    ...['Length', 'Width', 'Height', 'Thickness / depth'].map((t) => t + ' (' + u + ')'),
    'Items',
    'Gross',
    'Deductions',
    'Calculation',
    ...['Gross area', 'Deduct area', 'Net area'].map((label) => label + ' (' + unitName('m²') + ')'),
  ];
}
function breakdownBox(g, r) {
  return (
    '<div class="amount-split"><div>' +
    e(groupCategory(g) + ' · ' + roomOf(g)) +
    '</div>' +
    (paused(g) ? '<p class="notice">Set scale to restore paused quantities.</p>' : '') +
    (r.invalid ? '<p class="notice">Review formula or geometry.</p>' : '') +
    (r.face && g.method === 'wallVolume'
      ? '<div class="between"><span>Gross area</span><b>' +
        e(quantityText(r.face.gross, 'm²')) +
        '</b></div><div class="between"><span>Net area</span><b>' +
        e(quantityText(r.face.net, 'm²')) +
        '</b></div>'
      : '') +
    (g.openings?.length
      ? '<div class="between"><span>Openings</span><b>' +
        e(quantityText(r.openingArea, 'm²')) +
        '</b></div>'
      : '') +
    '<div class="between"><span>Gross</span><b>' +
    e(quantityText(r.gross, g.unit)) +
    '</b></div><div class="between"><span>Deductions</span><b>' +
    e(quantityText(r.deduction, g.unit)) +
    '</b></div></div>'
  );
}
function isLinked(v) {
  return v?.id && project.groups.some((g) => g.marks.some((m) => m.traceId === v.id));
}
function linkedPoints(v, g) {
  const p = clone(v.p);
  if (g.type === 'count') return [centre(v)];
  if (g.type === 'length' && v.closed) p.push([...p[0]]);
  return p;
}
function syncTraces() {
  const maps = new Map();
  for (const g of project.groups)
    g.marks = g.marks.filter((m) => {
      if (!m.traceId) return true;
      if (!maps.has(m.sheet))
        maps.set(
          m.sheet,
          new Map(
            (project.sheets.find((s) => s.id === m.sheet)?.vectors || [])
              .filter((v) => v.id)
              .map((v) => [v.id, v]),
          ),
        );
      const v = maps.get(m.sheet).get(m.traceId);
      if (!v) return false;
      m.p = linkedPoints(v, g);
      return true;
    });
}
function syncEditedMark(g, m) {
  if (!m.traceId) return;
  const v = vectors().find((v) => v.id === m.traceId);
  if (!v) return;
  if (g.type === 'count') {
    const c = centre(v),
      p = m.p[0],
      dp = CAD.sub(p, c);
    const moved = v.p.map((pt) => CAD.add(pt, dp));
    if (CAD.bounded({ p: moved }, sheet())) v.p = moved;
  } else v.p = clone(m.p.slice(0, v.p.length));
  syncTraces();
}
function centre(v) {
  let l = Infinity,
    t = Infinity,
    r = -Infinity,
    b = -Infinity;
  for (const [x, y] of v.p) {
    l = Math.min(l, x);
    r = Math.max(r, x);
    t = Math.min(t, y);
    b = Math.max(b, y);
  }
  return [(l + r) / 2, (b + t) / 2];
}
function duplicatePoint(pt, ignored, tag = '') {
  return listGroups().some(
    (g) =>
      g.type === 'count' &&
      g.marks.some(
        (m) =>
          m.id !== ignored &&
          m.sheet === sheetId &&
          !m.subtract &&
          ((tag && tag === m.sourceId) ||
            CAD.dist(pt, m.p[0]) < Math.max(0.01, Math.min(sheet().w, sheet().h) * 0.0028)),
      ),
  );
}
function itemAction(k) {
  if (k === 'tools') {
    const keys = [
      'count',
      'length',
      'height',
      'thickness',
      'arc',
      'area',
      'perimeter',
      'volume',
      'wall',
      'wallVolume',
      'opening',
      'solid',
      'customLength',
      'customArea',
      'customCount',
    ];
    return dialog(
      'Measurement tools',
      '<div class="tool-grid">' +
        keys.map((m) => btn('item:' + m, '', Estimate.methods[m], 'outline tiny')).join('') +
        '</div><p class="tiny muted">Pick a tool, then give the item a description and room. Use Measure or Deduct in the Properties panel to add or subtract marks.</p>',
    );
  }
  if (Object.hasOwn(Estimate.methods, k)) {
    if (!sheet()) {
      modal.close();
      return importDrawing();
    }
    return itemDialog(null, null, k);
  }
  if (k === 'details') {
    const rows = all('details.breakdown'),
      expand = rows.some((r) => !r.open);
    rows.forEach((r) => (r.open = expand));
    return;
  }
  if (k === 'new') return itemDialog(null, traceMode ? entity() : null);
  if (k === 'trace') return itemDialog(null, entity());
  if (k === 'edit') return itemDialog(group());
}
function itemDialog(g = null, v = null, preset = '') {
  if (!g && !sheet()) return importDrawing();
  const f = g?.floor ?? project.floor,
    cat = g
      ? catalogue.findIndex((a) => a[0] === groupCategory(g)) < 0
        ? 10
        : catalogue.findIndex((a) => a[0] === groupCategory(g))
      : v || preset
        ? 10
        : 0;
  const join = v ? ' · Selected trace' : '';
  const initial = preset || g?.method || g?.type || (v ? (v.closed ? 'area' : 'length') : 'count');
  const openings = project.groups.filter(
    (z) => z !== g && z.type === 'count' && z.floor === f && z.width && z.height,
  );
  const methods = Object.entries(Estimate.methods).filter(
    ([m]) =>
      (!v || !['area', 'volume'].includes(Estimate.types[m]) || v.closed) &&
      (!v || m !== 'arc') &&
      (!g || Estimate.types[m] === g.type),
  );
  const dim = (title, key, n) =>
    '<div data-dim="' + key + '">' + distanceField(title, key, n || 0) + '</div>';
  const choice = categoryItems(cat);
  const categoryIndex = cat;
  dialog(
    (g ? 'Edit measurement' : 'Take off item') + join,
    '<div class="item-form"><div class="flow">' +
      choose(
        'Category',
        'family',
        catalogue.map(([n], i) => [i, n]),
        categoryIndex,
      ) +
      choose(
        'Element',
        'element',
        choice.map((t, i) => [i, t]),
        Math.max(0, choice.indexOf(g?.name)),
      ) +
      '</div>' +
      '<div class="flow">' +
      field('Description', 'name', g?.name || (preset ? Estimate.methods[preset] : choice[0])) +
      field('Room / zone', 'room', g?.room || 'Unassigned') +
      '</div>' +
      '<div class="flow">' +
      field('Item code', 'code', g?.code || 'TO-' + String(project.groups.length + 1).padStart(3, '0')) +
      field('Highlight', 'color', g?.color || colors[project.groups.length % colors.length], 'color') +
      '</div>' +
      '<div class="flow">' +
      choose('Measurement', 'method', methods, initial) +
      field('Rate (' + project.currency + ')', 'rate', g ? asRate(rowOf(g).rate, g.unit) : 0, 'number') +
      '</div>' +
      '<div id="method-hint" class="tiny muted"></div><div class="dim-grid">' +
      dim('Length', 'len', g?.len) +
      dim('Width', 'width', g?.width) +
      dim('Height', 'height', g?.height) +
      dim('Thickness', 'thick', g?.thick) +
      dim('Depth', 'depth', g?.type === 'volume' ? g.depth : 0.15) +
      '</div>' +
      '<div id="custom-fields" class="stack"><div class="flow">' +
      field(
        'Formula per mark',
        'formula',
        g?.formula ||
          { customCount: 'N * W * H', customArea: 'A', customLength: 'L * H' }[initial] ||
          'L * H',
      ) +
      field('Output unit', 'resultUnit', g?.unit || 'm²') +
      '</div>' +
      '<small>Use + − × ÷ and parentheses. L = length, W = width, H = height, T = thickness, A = polygon area, P = perimeter, V = A × T, N = 1. Formulas use metres, m² and m³. For example, L * H * T.</small></div>' +
      '<div id="opening-fields" class="stack"><b>Automatic opening deductions</b><small>Choose opening groups on this floor that belong to this surface. Set width and height on the counted openings first.</small>' +
      openings
        .map(
          (o, i) =>
            '<label class="checkline"><input type="checkbox" data-op="' +
            i +
            '" ' +
            (g?.openings?.includes(o.id) ? 'checked' : '') +
            '>' +
            e(
              o.name +
                ' · ' +
                roomOf(o) +
                ' · ' +
                quantityText(o.width) +
                ' × ' +
                quantityText(o.height),
            ) +
            '</label>',
        )
        .join('') +
      (openings.length
        ? field('Faces to deduct per opening', 'faces', g?.faces || 1, 'number')
        : '<small>No sized openings on this floor.</small>') +
      '</div>' +
      '<div class="flow">' +
      choose(
        'Calculator item (optional)',
        'number',
        [[0, 'Unassigned'], ...Q.items.map((i) => [i.no, Q.pad(i.no) + ' · ' + i.name])],
        g?.itemNo ?? (v || preset ? 0 : 25),
      ) +
      '</div></div>',
    (x) => {
      const method = x.method,
        type = Estimate.types[method],
        custom = method.startsWith('custom');
      if (!g && type !== 'count' && !sheet()?.scale)
        throw Error('Set the drawing scale before measuring.');
      if (v && ['area', 'volume'].includes(type) && QS.intersects(v.p))
        throw Error('Correct any crossing edges before measuring.');
      if (v && type === 'count' && duplicatePoint(centre(v)))
        throw Error('An existing count covers that point.');
      const dims = {};
      for (const k of ['width', 'height', 'len', 'thick', 'depth']) {
        const initial = k === 'depth' && g?.type !== 'volume' ? 0.15 : g?.[k] || 0;
        dims[k] =
          g && x[k] === showInput(initial)
            ? initial
            : x[k] && readLength(x[k]) !== 0
              ? validatedLength(x[k])
              : 0;
      }
      for (const k of {
        opening: ['width', 'height'],
        solid: ['len', 'width', 'height'],
        wall: ['height'],
        wallVolume: ['height', 'thick'],
        volume: ['depth'],
      }[method] || [])
        if (!dims[k]) throw Error('Enter a positive ' + k + ' for this method.');
      const formula = custom ? x.formula.trim() : '';
      if (custom) Estimate.evaluate(formula, { L: 2, W: 3, H: 4, T: 0.2, A: 6, P: 10, V: 1.2, N: 1 });
      const unit = custom ? x.resultUnit.trim() : Estimate.unit[method];
      if (custom && !unit) throw Error('Specify a formula output unit.');
      const faces = +x.faces || 1;
      if (x.faces && (!(+x.faces > 0) || !Number.isInteger(faces)))
        throw Error('Use a positive whole number of faces.');
      const rate =
        g && unit === g.unit && x.rate === asRate(rowOf(g).rate, unit)
          ? rowOf(g).rate
          : +baseRate(x.rate, unit);
      if (!Number.isFinite(rate) || rate >= 1e12) throw Error('Choose a smaller unit rate.');
      const obj = {
        id: g?.id || id(),
        floor: f,
        method,
        type,
        unit,
        formula,
        ...dims,
        code: x.code.trim(),
        name: x.name.trim(),
        color: x.color,
        category: catalogue[+x.family][0],
        room: x.room.trim(),
        itemNo: +x.number,
        rate,
        faces,
        link: g && g.unit === unit && Math.abs(rate - rowOf(g).rate) < 1e-9 ? g.link : null,
        openings: all('[data-op]:checked').map((el) => openings[+el.dataset.op].id),
        marks: g?.marks || [],
      };
      if (method === 'arc' && obj.marks.some((m) => !Estimate.arc(m.p)))
        throw Error('An arc needs three non-collinear points.');
      if (v)
        obj.marks.push({
          id: id(),
          sheet: sheetId,
          name: 'Trace ' + (selected + 1),
          p: linkedPoints(v, obj),
        });
      if (Estimate.breakdown(project, obj).invalid)
        throw Error('Formula must give finite non-negative quantities on each mark.');
      change(() => {
        if (g) {
          Object.assign(g, obj);
          g.legacyRound = false;
          if (page === 'boq') resetReports();
        } else {
          if (v) obj.marks[0].traceId = v.id ??= id();
          project.groups.push(obj);
          groupId = obj.id;
          markId = obj.marks[0]?.id;
          resetCAD();
          drawer = '';
          tool = v ? 'select' : type;
          draft = [];
          pointer = null;
          hideAll = false;
          subtract = false;
        }
      });
    },
    g ? 'Save changes' : v ? 'Link to BOQ' : 'Start measuring',
    g ? btn('removeGroup:' + g.id, 'trash-2', 'Delete', 'danger') : '',
  );
  const form = modal.querySelector('form'),
    el = form.elements;
  const refresh = () => {
    const m = el.method.value,
      custom = m.startsWith('custom');
    const visible =
      {
        count: ['width', 'height'],
        opening: ['width', 'height'],
        solid: ['len', 'width', 'height'],
        wall: ['height'],
        wallVolume: ['height', 'thick'],
        volume: ['depth'],
      }[m] || [];
    const toggle = (box, on) => {
      box.hidden = !on;
      box.querySelectorAll('input').forEach((t) => (t.disabled = !on));
    };
    for (const box of all('[data-dim]'))
      toggle(
        box,
        visible.includes(box.dataset.dim) ||
          (custom && box.dataset.dim !== 'depth' && (box.dataset.dim !== 'len' || m === 'customCount')),
      );
    toggle($('#custom-fields'), custom);
    toggle($('#opening-fields'), ['wall', 'wallVolume', 'area'].includes(m));
    $('#method-hint').textContent =
      (custom ? 'Custom output' : 'Bills in ' + unitName(Estimate.unit[m])) +
      ' · ' +
      (m === 'count'
        ? 'Width and height are optional. Enter both for opening deductions.'
        : m === 'arc'
          ? 'Pick start, a point on the arc and end.'
          : v
            ? 'Linked to this trace.'
            : Estimate.types[m] === 'length'
              ? 'Click along the route. Press Enter to finish.'
              : 'Measure on the current floor.');
  };
  const selectItem = () => {
    const n = +el.family.value,
      i = +el.element.value,
      name = categoryItems(n)[i];
    el.namedItem('name').value = name;
    el.number.value = catalogue[n][3][i] || 0;
    const preferred =
      {
        Skirting: 'length',
        Handrails: 'length',
        Cables: 'length',
        Fittings: 'count',
        'Sanitary fixtures': 'count',
        Paving: 'area',
        Landscaping: 'area',
      }[name] || catalogue[n][2];
    if (!preset && !g && methods.some(([m]) => m === preferred)) el.method.value = preferred;
    refresh();
  };
  el.family.onchange = () => {
    el.element.replaceChildren(...categoryItems(+el.family.value).map((t, i) => new Option(t, i)));
    selectItem();
  };
  el.element.onchange = selectItem;
  el.method.onchange = () => {
    if (!g && el.method.value.startsWith('custom'))
      el.formula.value = { customCount: 'N * W * H', customArea: 'A', customLength: 'L * H' }[
        el.method.value
      ];
    refresh();
  };
  refresh();
}
