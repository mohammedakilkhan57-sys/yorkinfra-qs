const editNum = (key, val, title) =>
  '<input type="number" step="any" min="0" data-update="' +
  e(key) +
  '" aria-label="' +
  e(title) +
  '" value="' +
  val +
  '">';
const badge = (text, cl = '') => '<span class="tag ' + cl + '">' + e(text) + '</span>';
const nameForStatus = { Added: 'good', Removed: 'bad', Changed: 'blue', Unchanged: '' };
function viewHeader(title, note, actions) {
  return (
    '<div class="page-title"><div><h2>' +
    e(title) +
    '</h2><p class="sub">' +
    e(project.name) +
    ' &nbsp; / &nbsp; ' +
    e(note) +
    '</p></div><div class="flow">' +
    actions +
    '</div></div>'
  );
}
function grid(labels, body, numeric = [], foot = '') {
  return (
    '<div class="panel"><div class="table-scroll"><table><thead><tr>' +
    labels
      .map((h, i) => '<th class="' + (numeric.includes(i) ? 'right' : '') + '">' + h + '</th>')
      .join('') +
    '</tr></thead><tbody>' +
    body +
    '</tbody></table>' +
    (!body ? '<div class="empty">No items to display.</div>' : '') +
    '</div>' +
    foot +
    '</div>'
  );
}
function tableView() {
  let content = '';
  if (page === 'boq') {
    const visible = billLines();
    const totals = QS.totals(visible, project.markup, project.tax);
    const foot =
      '<div class="foot-totals"><div class="stack"><h4>Pricing summary</h4><p class="muted tiny">' +
      visible.length +
      ' items priced in ' +
      project.currency +
      '. Tax applies after markup.</p>' +
      (visible.some((r) => r.invalid || paused(project.groups.find((g) => g.id === r.id)))
        ? '<p class="notice">Incomplete total. Review paused drawings and formulas.</p>'
        : '') +
      (visible.some((r) => r.qty < 0)
        ? '<p class="notice">Review negative quantities before issuing.</p>'
        : '') +
      (visible.some((r) => !r.rate && r.qty) ? '<p class="notice">Some items have no price.</p>' : '') +
      '</div><div class="summary"><span>Subtotal</span><span>' +
      money(totals.base) +
      '</span><span>Markup (%) ' +
      editNum('markup', project.markup, 'Markup') +
      '</span><span>' +
      money(totals.fee) +
      '</span><span>Tax (%) ' +
      editNum('tax', project.tax, 'Tax') +
      '</span><span>' +
      money(totals.vat) +
      '</span><b>Visible total</b><b>' +
      money(totals.total) +
      '</b></div></div>';
    content = viewHeader(
      'Bill of quantities',
      billScope() + ' · ' + project.currency,
      arrows() +
        separation +
        btn('importData', 'upload', 'Import quantities', 'outline') +
        btn('manual', 'plus', 'Add item', 'primary'),
    );
    content +=
      billFilters() +
      grid(
        [
          'Code',
          'Description',
          'Floor',
          'Source',
          'Unit',
          'Net quantity',
          'Unit rate',
          'Amount (' + project.currency + ')',
          '',
        ],
        visible
          .map((r, i) => {
            const g = project.groups.find((x) => x.id === r.id),
              manual = g.type === 'manual';
            return (
              '<tr><td>' +
              e(r.code) +
              '</td><td><div class="flow"><span style="color:' +
              g.color +
              '">' +
              icon(g.calc ? 'calculator' : manual ? 'square-pen' : tools[g.type][0]) +
              '</span><strong>' +
              e(r.name) +
              '</strong></div>' +
              measureSummary(r) +
              '</td><td>' +
              e(project.levels[g.floor]) +
              '</td><td>' +
              (g.calc
                ? btn('editGroup:' + g.id, 'calculator', Q.pad(g.calc.no), 'link', 'Open calculation')
                : manual
                  ? '<small title="' + e(r.source) + '">' + (r.source ? 'Import' : 'Manual') + '</small>'
                  : btn('locate:' + r.id, 'link-2', tools[r.type][1], 'link', 'View drawing group')) +
              '</td><td>' +
              e(unitName(r.unit)) +
              '</td><td class="right">' +
              (manual && !g.calc
                ? editNum('qty:' + g.id, showInput(r.qty, r.unit), 'Quantity for ' + r.name).replace(
                    'type="number"',
                    unitName(r.unit) === 'ft-in' ? 'type="text"' : 'type="number"',
                  )
                : paused(g)
                  ? 'Set scale'
                  : r.invalid
                    ? 'Formula error'
                    : quantityText(r.qty, r.unit, 5, false)) +
              '</td><td class="right">' +
              ico(
                'link:' + r.id,
                g.link ? 'link-2' : 'link-2-off',
                g.link ? 'Library rate linked. Typing a rate will unlink it.' : 'Choose library rate',
                g.link ? 'green' : '',
              ) +
              editNum('rate:' + r.id, asRate(r.rate, r.unit), 'Rate for ' + r.name) +
              '<span class="printed-rate">' +
              e(asRate(r.rate, r.unit)) +
              '</span>' +
              '</td><td class="right"><strong>' +
              money(r.amount) +
              '</strong></td><td class="right no-print">' +
              ico('editGroup:' + r.id, 'pencil', 'Edit ' + r.name) +
              ico('removeGroup:' + r.id, 'trash-2', 'Remove ' + r.name) +
              '</td></tr>'
            );
          })
          .join(''),
        [5, 6, 7],
        foot,
      );
  } else if (page === 'rates') {
    content = viewHeader(
      'Rate library',
      'Edit prices directly or use the calculator for a unit rate breakdown.',
      arrows() +
        separation +
        '<div class="search">' +
        icon('search') +
        '<input id="filter" placeholder="Search rates" type="search"></div>' +
        btn('rateNew', 'plus', 'New rate', 'primary'),
    );
    content += grid(
      ['Code', 'Rate description', 'Unit', 'Unit rate (' + project.currency + ')', 'Linked items', ''],
      project.rates
        .map((r) => {
          const n = project.groups.filter((g) => g.link === r.id).length;
          return (
            '<tr><td>' +
            e(r.code) +
            '</td><td><strong>' +
            e(r.name) +
            '</strong></td><td>' +
            e(r.unit) +
            '</td><td class="right">' +
            editNum('lib:' + r.id, r.rate, 'Library rate for ' + r.name) +
            '</td><td class="right">' +
            n +
            '</td><td class="right">' +
            ico(
              'breakdown:' + r.id,
              'calculator',
              'Analyse unit rate for ' + r.name,
              r.parts ? 'green' : '',
            ) +
            btn('useRate:' + r.id, 'plus', 'Add to BOQ', 'outline') +
            ico('editRate:' + r.id, 'pencil', 'Edit rate') +
            ico('removeRate:' + r.id, 'trash-2', 'Delete rate') +
            '</td></tr>'
          );
        })
        .join(''),
      [3, 4],
    );
  } else {
    const base = project.history.find((h) => h.id === revision) || project.history[0];
    content = viewHeader(
      'Estimate revisions',
      'Compare a saved estimate with the current workbook.',
      btn('snapshot', 'history', 'Save revision', 'primary'),
    );
    if (!base)
      content +=
        '<div class="empty panel">' +
        icon('history') +
        '<h3>No revisions yet</h3><p>Save a baseline now to track future changes in quantities, rates and totals.</p></div>';
    else {
      const prev = QS.totals(base.rows, base.markup, base.tax).total,
        now = summary().total;
      const rows = QS.diff(base.rows, selectedRows);
      content +=
        '<div class="panel pad page-title"><div class="flow">' +
        choose(
          'Compare against',
          'revision',
          project.history.map((h) => [h.id, h.name]),
          base.id,
        ) +
        ico('removeRev:' + base.id, 'trash-2', 'Delete revision') +
        '</div><div><small>' +
        e(new Date(base.time).toLocaleString()) +
        '</small><h3>' +
        money(prev) +
        '</h3></div><div><small>Current total</small><h3>' +
        money(now) +
        '</h3></div><div><small>Change incl. markup and tax</small><h3>' +
        (now > prev ? '+' : '') +
        money(round(now - prev)) +
        '</h3></div></div>';
      content += grid(
        [
          'Status',
          'Item',
          'Previous qty',
          'Current qty',
          'Previous rate',
          'Current rate',
          'Amount change',
        ],
        rows
          .map((r) => {
            const item = r.cur || r.old;
            return (
              '<tr><td>' +
              badge(r.status, nameForStatus[r.status]) +
              '</td><td>' +
              e(item.code) +
              ' &nbsp; ' +
              e(item.name) +
              '</td><td class="right">' +
              (r.old ? qty(r.old) : '—') +
              '</td><td class="right">' +
              (r.cur ? qty(r.cur) : '—') +
              '</td><td class="right">' +
              (r.old ? moneyShort(+asRate(r.old.rate, r.old.unit)) : '—') +
              '</td><td class="right">' +
              (r.cur ? moneyShort(+asRate(r.cur.rate, r.cur.unit)) : '—') +
              '</td><td class="right"><b>' +
              money(r.delta) +
              '</b></td></tr>'
            );
          })
          .join(''),
        [2, 3, 4, 5, 6],
      );
      content +=
        '<p class="sub">Item changes exclude markup and tax. The revision stores quantities and prices, without the drawing geometry.</p>';
    }
  }
  return '<section class="page"><div class="page-inner">' + content + '</div></section>';
}
function groupEditor(g, kind = 'area', rate = null) {
  const type = g?.type || kind,
    manual = type === 'manual';
  const lib = rate || project.rates.find((r) => r.id === g?.link);
  const head = manual ? 'BOQ item' : 'measurement group';
  const base = lib || g;
  const inputs =
    '<div class="flow">' +
    field(
      'Item code',
      'code',
      g?.code || base?.code || 'QS-' + String(project.groups.length + 1).padStart(2, '0'),
    ) +
    (manual
      ? field('Unit', 'unit', base?.unit || 'm²')
      : g
        ? '<label>Measure<input disabled value="' +
          tools[type][1] +
          ' (' +
          unitName(units[type]) +
          ')"></label>'
        : choose(
            'Measurement',
            'kind',
            Object.keys(units).map((k) => [k, tools[k][1] + ' (' + unitName(units[k]) + ')']),
            type,
          )) +
    '</div>' +
    field('Description', 'name', g?.name || base?.name || '') +
    (manual
      ? choose(
          'Floor',
          'level',
          floorOptions(),
          g?.floor ?? (page === 'boq' && billFloor !== 'all' ? +billFloor : project.floor),
        )
      : '') +
    choose(
      'BOQ work item',
      'category',
      [[0, 'Unassigned'], ...Q.items.map((it) => [it.no, Q.pad(it.no) + ' · ' + it.name])],
      g?.itemNo || 0,
    ) +
    '<div class="flow">' +
    field('Unit rate (' + project.currency + ')', 'rate', base?.rate || 0, 'number') +
    (manual
      ? field('Quantity', 'qty', g?.qty ?? 1, 'number')
      : field(
          'Drawing colour',
          'color',
          g?.color || colors[project.groups.length % colors.length],
          'color',
        )) +
    '</div>' +
    (!manual
      ? '<div id="depthBox" class="' +
        (type === 'volume' ? '' : 'hide') +
        '">' +
        distanceField('Depth', 'depth', g?.depth || 0.15) +
        '</div>'
      : '') +
    (lib
      ? '<p class="tiny muted">Linked to ' +
        e(lib.code) +
        '. Editing the rate or unit creates an independent price.</p>'
      : '');
  dialog(
    (g ? 'Edit ' : 'Add ') + head,
    inputs,
    (x) => {
      const kind = x.kind || type,
        unit = x.unit?.trim() || units[kind];
      if (kind === 'volume') x.depth = validatedLength(x.depth);
      if (!manual) x.rate = baseRate(x.rate, unit);
      const obj = {
        id: g?.id || id(),
        floor: manual ? +x.level : (g?.floor ?? project.floor),
        itemNo: +x.category,
        code: x.code.trim(),
        name: x.name.trim(),
        unit,
        type: kind,
        color: x.color || '#64748b',
        rate: +x.rate,
        depth: x.depth ? +x.depth : 0.15,
        qty: +x.qty || 0,
        link: lib && +x.rate === lib.rate && unit === lib.unit ? lib.id : null,
      };
      change(() => {
        if (g) Object.assign(g, obj);
        else project.groups.push({ ...obj, marks: [] });
        if (manual) {
          page = 'boq';
          billFloor = 'all';
          billSection = 'all';
        } else if (page === 'takeoff') {
          groupId = obj.id;
          markId = null;
          draft = [];
          drawer = '';
          tool = !g && sheet() && (sheet().scale || kind === 'count') ? kind : 'select';
          subtract = false;
          hideAll = false;
        }
      });
    },
    g ? 'Save changes' : 'Add ' + (manual ? 'item' : 'group'),
    g ? btn('removeGroup:' + g.id, 'trash-2', 'Delete', 'danger') : '',
  );
  const category = modal.querySelector('[name=category]');
  category.onchange = () => {
    const it = Q.items[+category.value - 1];
    if (!it || g) return;
    const name = modal.querySelector('[name=name]');
    if (!name.value.trim() || Q.items.some((x) => x.name === name.value)) name.value = it.name;
    if (manual && !lib) modal.querySelector('[name=unit]').value = it.units[0];
    if (select && !it.units.includes(units[select.value])) {
      const match = Object.keys(units).find((k) => it.units.includes(units[k]));
      if (match) {
        select.value = match;
        select.onchange();
      }
    }
  };
  const select = modal.querySelector('[name=kind]');
  if (select) select.onchange = () => $('#depthBox').classList.toggle('hide', select.value !== 'volume');
}
function rateEditor(r) {
  dialog(
    r ? 'Edit rate' : 'New rate',
    field('Description', 'name', r?.name || '') +
      '<div class="flow">' +
      field('Code', 'code', r?.code || 'R-' + (project.rates.length + 1)) +
      field('Unit', 'unit', r?.unit || 'm²') +
      '</div>' +
      field('Rate (' + project.currency + ')', 'rate', r?.rate ?? 0, 'number'),
    (x) => {
      if (r && project.groups.some((g) => g.link === r.id) && r.unit !== x.unit.trim())
        throw Error('Unlink the items before changing the unit.');
      x.rate = +x.rate;
      x.unit = x.unit.trim();
      change(() => {
        if (r) {
          if (r.rate !== x.rate || r.unit !== x.unit) delete r.parts;
          Object.assign(r, x);
        } else project.rates.push({ id: id(), ...x });
      });
    },
  );
}
function linkEditor(g) {
  const r = rowOf(g);
  dialog(
    'Link unit rate',
    '<p>' +
      e(g.name) +
      ' (' +
      e(g.unit) +
      ')</p>' +
      choose(
        'Rate library',
        'rate',
        [
          ['', 'Independent rate'],
          ...project.rates
            .filter((x) => x.unit === g.unit)
            .map((x) => [x.id, x.code + '  ' + x.name + '  ·  ' + moneyShort(x.rate)]),
        ],
        g.link || '',
      ) +
      '<small>Only matching units are shown. Linked prices change with the rate library.</small>',
    (x) => {
      change(() => {
        g.link = x.rate || null;
        g.rate = r.rate;
      });
    },
    'Apply',
  );
}
function importData() {
  dialog(
    'Import quantities',
    option(
      'schedule',
      'table-2',
      'Revit or Excel schedule',
      'CSV or tab-separated file with a header row',
    ) +
      option('ifc', 'box', 'IFC quantity sets', 'Read explicit SI quantities from a STEP file') +
      '<hr><p class="tiny muted">Imports add independent BOQ rows. Check units, repeated totals and scope before pricing.</p>',
  );
}
async function loadTable(file) {
  let bytes = new Uint8Array(await file.arrayBuffer());
  const text = new TextDecoder(bytes[0] === 255 && bytes[1] === 254 ? 'utf-16le' : 'utf-8').decode(
    bytes,
  );
  const [headers, ...rows] = Files.readTable(text);
  const choices = headers.map((h, i) => [String(i), h || 'Column ' + (i + 1)]);
  const match = (rx, fallback) => {
    const idx = headers.findIndex((h) => rx.test(h));
    return idx === -1 ? fallback : idx;
  };
  dialog(
    'Map schedule columns',
    '<p class="tiny muted">' +
      e(file.name) +
      ' · ' +
      rows.length +
      ' data rows. Use plain numbers and a decimal point. Remove all subtotal rows first.</p>' +
      choose('Item description', 'name', choices, match(/description|name|family|type/i, 0)) +
      choose('Quantity', 'qty', choices, match(/qty|quantity|count|volume|area|length/i, 1)) +
      '<div class="flow">' +
      choose('Unit column', 'unit', [['', 'Use default'], ...choices], match(/^(unit|uom)$/i, '')) +
      field('Default unit', 'fallback', 'm²') +
      '</div>' +
      '<div class="flow">' +
      choose('Code', 'code', [['', 'Generate'], ...choices], match(/code|^item$/i, '')) +
      choose('Rate', 'rate', [['', 'Leave unpriced'], ...choices], match(/^rate|unit price/i, '')) +
      '</div>',
    (x) => {
      if (x.name === x.qty) throw Error('Choose a separate quantity column.');
      if (rows.length > 5000) throw Error('Use a file with at most 5,000 rows.');
      const data = rows.map((a, i) => {
        const q = a[x.qty],
          v = x.rate === '' ? '0' : a[x.rate],
          unit = x.unit === '' ? x.fallback : a[x.unit];
        if (
          !a[x.name] ||
          !unit ||
          ![q, v].every((k) => k && Number.isFinite(+k) && +k >= 0 && +k < 1e12)
        )
          throw Error(
            'Check data row ' + (i + 1) + '. Enter non-negative numbers without units or commas.',
          );
        return { name: a[x.name], code: a[x.code], unit, qty: +q, rate: +v };
      });
      addImported(data, file.name);
    },
    'Import rows',
  );
}
function addImported(data, file) {
  const mapped = data.map((x, i) => ({
    id: id(),
    code: (x.code || 'IM-' + (project.groups.length + i + 1)).slice(0, 200),
    name: x.name.slice(0, 240),
    type: 'manual',
    source: file,
    floor: page === 'boq' && billFloor !== 'all' ? +billFloor : project.floor,
    color: '#537497',
    unit: x.unit.slice(0, 32),
    qty: x.qty,
    rate: x.rate || 0,
    marks: [],
  }));
  QS.validate({ ...project, groups: [...project.groups, ...mapped] });
  change(() => {
    project.groups.push(...mapped);
    billFloor = 'all';
    billSection = 'all';
    page = 'boq';
  });
  notify(mapped.length + ' items added to the workbook.');
}
