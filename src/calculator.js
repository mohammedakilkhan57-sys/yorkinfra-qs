// Floor and item selection are independent of the active takeoff tool.
let itemNo = 1,
  editorId = '',
  sectionMemory = [1, 11, 21, 31, 41],
  billFloor = 'all',
  billSection = 'all',
  calcSearch = '',
  calcTimer;
const Q = Measures;
const currentItem = () => Q.items[itemNo - 1];
const currentFloor = () => project.levels[project.floor];
const levelSheets = () => project.sheets.filter((s) => s.floor === project.floor);
const floorOptions = () => project.levels.map((name, i) => [i, name]);
function floorSetup(p) {
  if (!p.measureUnit) {
    for (const g of p.groups) {
      if (g.calc) g.calc.legacyRound = true;
      else if (g.type !== 'manual') g.legacyRound = true;
    }
    p.measureUnit = 'm';
  }
  if (!U.choices.some(([k]) => k === p.measureUnit)) throw Error('Unknown measurement unit.');
  validateSources(p);
  if (!p.levels) {
    p.levels = ['G · Ground floor', '1st floor', '2nd floor'];
    p.floor = 0;
    for (const s of p.sheets)
      s.floor = s.demo === 2 && !p.groups.some((g) => g.marks?.some((m) => m.sheet === s.id)) ? 1 : 0;
    for (const g of p.groups) g.floor = 0;
  }
  if (
    !Array.isArray(p.levels) ||
    !p.levels.every((n) => typeof n === 'string' && n.trim() && n.length < 81) ||
    !Number.isInteger(p.floor) ||
    !p.levels[p.floor]
  )
    throw Error('Check the project floors.');
  for (const a of [...p.sheets, ...p.groups]) {
    if (!Number.isInteger(a.floor) || !p.levels[a.floor]) throw Error('Missing floor in the project.');
    if (a.calc) {
      if (
        !Q.isDraft(a.calc) ||
        a.type !== 'manual' ||
        a.unit !== a.calc.unit ||
        Q.result(a.calc).issue ||
        a.qty !== Q.result(a.calc).qty
      )
        throw Error('A saved calculation is invalid.');
    }
    if (a.itemNo && (!Number.isInteger(a.itemNo) || !Q.items[a.itemNo - 1]))
      throw Error('Unknown work item.');
    if (a.vectors) CAD.validate(a);
  }
  if (!p.pendingCalcs || typeof p.pendingCalcs !== 'object' || Array.isArray(p.pendingCalcs))
    p.pendingCalcs = {};
  for (const [key, d] of Object.entries(p.pendingCalcs))
    if (!Q.isDraft(d) || !key.startsWith('c-')) delete p.pendingCalcs[key];
  return p;
}
function floorControls() {
  return (
    '<div class="floor-controls flow"><span class="muted">' +
    icon('layers-2') +
    '</span>' +
    choose('', 'active-floor', floorOptions(), project.floor).replace(
      '<select',
      '<select aria-label="Current floor"',
    ) +
    btn('qFloor', 'plus', 'Add floor', 'outline') +
    '</div>'
  );
}
function setFloor(n) {
  project.floor = n;
  sheetId = levelSheets()[0]?.id;
  groupId = listGroups()[0]?.id;
  editorId = '';
  markId = null;
  calcSearch = '';
  drawer = '';
  tool = 'select';
  draft = [];
  pointer = null;
  drag = null;
  reference = null;
  hideAll = false;
  resetView();
  resetCAD();
}
function floorDialog() {
  const n = project.levels.length,
    ord = n % 100 >= 11 && n % 100 <= 13 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th';
  dialog(
    'Add floor',
    field('Floor name', 'name', n + ord + ' floor') +
      '<small>You can also name a basement, roof or mezzanine.</small>',
    (x) => {
      const name = x.name.trim();
      if (name.length > 80 || project.levels.some((y) => y.toLowerCase() === name.toLowerCase()))
        throw Error('Enter a unique floor name up to 80 characters.');
      change(() => {
        project.levels.push(name);
        setFloor(n);
        billFloor = String(n);
        billSection = 'all';
      });
    },
    'Add floor',
  );
}
function numbered(g) {
  return g.calc?.no || g.itemNo || 0;
}
function matchesSection(g, section) {
  return section === 'all' || Q.items[numbered(g) - 1]?.section === Number(section);
}
function sectionEntries(i) {
  return project.groups.filter((g) => g.floor === project.floor && matchesSection(g, i));
}
const calcGroups = () =>
  project.groups.filter((g) => g.floor === project.floor && g.calc?.no === itemNo);
const editLine = () => calcGroups().find((g) => g.id === editorId);
const draftKey = () => 'c-' + project.floor + '-' + itemNo + '-' + (editLine()?.id || 'new');
function workDraft() {
  const g = editLine(),
    draft = project.pendingCalcs[draftKey()];
  if (draft && draft.no === itemNo) return draft;
  if (g) return { ...clone(g.calc), rate: String(rowOf(g).rate), name: g.name };
  return Q.fresh(itemNo);
}
function chooseItem(n, specific = '') {
  itemNo = n;
  sectionMemory[currentItem().section] = n;
  calcSearch = '';
  editorId = specific || '';
  if (!specific && !project.pendingCalcs[draftKey()]) editorId = calcGroups()[0]?.id || '';
}
function editCalculation(g) {
  setFloor(g.floor);
  chooseItem(g.calc.no, g.id);
  navigate('calc');
  save();
}
function keepDraft(c, redraw = false) {
  project.pendingCalcs[draftKey()] = c;
  if (redraw) {
    save();
    render();
  } else {
    displaySave('Saving…');
    clearTimeout(calcTimer);
    calcTimer = setTimeout(save, 300);
    liveTotal(c);
  }
}
function calculateBill() {
  const c = workDraft(),
    v = Q.result(c),
    g = editLine();
  if (v.issue) {
    notify(v.issue);
    return;
  }
  const no = Q.pad(c.no);
  const code = 'QS-' + no;
  const matches = project.groups.filter((x) => x.floor === project.floor && numbered(x) === c.no);
  let number = matches.length + 1;
  while (matches.some((x) => x.code === code + (number === 1 ? '' : '-' + number))) number++;
  const next = {
    name: c.name.trim(),
    code: g?.code || code + (number === 1 ? '' : '-' + number),
    unit: c.unit,
    rate: v.rate,
    qty: v.qty,
    type: 'manual',
    floor: project.floor,
    marks: [],
    color: colors[currentItem().section],
    source: 'Calculator ' + no,
    calc: clone(c),
    link: g?.link && g.unit === c.unit && rowOf(g).rate === v.rate ? g.link : null,
  };
  change(() => {
    delete project.pendingCalcs[draftKey()];
    if (g) Object.assign(g, next);
    else {
      editorId = id();
      project.groups.push({ ...next, id: editorId });
    }
  });
  notify((g ? 'Updated ' : 'Added ') + next.name + ' · ' + currentFloor() + ' · ' + qty(next));
}
function listOfItems() {
  const query = calcSearch.trim().toLowerCase();
  const found = Q.items.filter((it) =>
    query
      ? it.name.toLowerCase().includes(query) || Q.pad(it.no).includes(query)
      : it.section === currentItem().section,
  );
  return (
    found
      .map((it) => {
        const saved = project.groups.filter((g) => g.floor === project.floor && numbered(g) === it.no);
        const pending = Object.keys(project.pendingCalcs).some((k) =>
          k.startsWith('c-' + project.floor + '-' + it.no + '-'),
        );
        return btn(
          'qItem:' + it.no,
          '',
          '<span class="qnum">' +
            Q.pad(it.no) +
            '</span><span class="grow">' +
            e(it.name) +
            '</span>' +
            (pending
              ? '<i class="pending" title="Draft"></i>'
              : saved.length
                ? icon('circle-check')
                : '') +
            '<small>' +
            e(it.units.length > 1 ? 'Units' : unitName(it.units[0])) +
            '</small>',
          'q-item ' + (it.no === itemNo ? 'chosen' : ''),
          it.name,
        );
      })
      .join('') || '<div class="empty">No items found</div>'
  );
}
function qInput(k, label, val, placeholder = '', type = 'text') {
  return (
    '<label>' +
    e(label) +
    '<input data-q="' +
    k +
    '" aria-label="' +
    e(label) +
    '" type="' +
    type +
    '" value="' +
    e(val) +
    '" placeholder="' +
    e(placeholder) +
    '" ' +
    (type === 'text' ? 'maxlength="220"' : 'inputmode="decimal" step="any" min="0"') +
    '></label>'
  );
}
function rowForm(r, i, c) {
  const methods = Q.allowed(c.no, c.unit),
    m = Q.modes[r.kind],
    sample = m.example;
  return (
    '<div class="q-row ' +
    (r.deduct ? 'deduction' : '') +
    '"><div class="q-row-top flow">' +
    '<strong class="line-id">' +
    (r.deduct ? '− Deduct' : '+ Add') +
    ' ' +
    Q.pad(i + 1) +
    '</strong>' +
    (methods.length > 1
      ? choose(
          '',
          'rowmethod',
          methods.map((k) => [k, Q.modes[k].name]),
          r.kind,
        ).replace('<select', '<select aria-label="Row ' + (i + 1) + ' method" data-method="' + i + '"')
      : '<span class="muted tiny">' + e(m.name) + '</span>') +
    '<div class="grow"></div><span class="line-result" data-line="' +
    i +
    '"></span>' +
    ico('qCopy:' + i, 'copy', 'Copy row ' + (i + 1)) +
    (c.rows.length > 1 ? ico('qRemove:' + i, 'trash-2', 'Delete row ' + (i + 1)) : '') +
    '</div><div class="q-fields">' +
    qInput('label-' + i, 'Location / mark', r.label, 'Optional') +
    m.fields.map((f, j) => calcField(f, r.values[j], i, j, sample[j])).join('') +
    '</div>' +
    '<div class="q-formula">' +
    icon('sigma') +
    e(formulaLabel(m)) +
    '</div></div>'
  );
}
function liveTotal(c) {
  const v = Q.result(c),
    item = editLine(),
    pending = !!project.pendingCalcs[draftKey()];
  if (!$('#qnet')) return;
  const complete = v.rows.every((x) => x !== null);
  for (const [i, x] of v.rows.entries())
    $('[data-line="' + i + '"]').textContent = x === null ? '—' : quantityText(x, c.unit);
  $('#qnet').textContent = complete ? quantityText(v.qty, c.unit) : '— ' + unitName(c.unit);
  $('#qmath').textContent = complete
    ? 'Gross ' + quantityText(v.gross, c.unit) + ' − ' + quantityText(v.minus, c.unit) + ' deducted'
    : 'Fill in the measurements above';
  $('#qcost').textContent = v.issue ? '—' : money(v.amount);
  $('#qmessage').textContent =
    (!complete && !pending
      ? ''
      : v.issue.replace(/\((mm|m|m²|m³)\)/g, (_, u) => '(' + unitName(u) + ')')) ||
    (item && !pending
      ? 'Saved in the workbook'
      : !+c.rate
        ? 'You can add quantities now and price them later.'
        : 'Only saved items appear in the workbook.');
  $('#qmessage').classList.toggle('danger', !!v.issue && pending);
  $('[data-act=qApply]').disabled = !!v.issue || !!(item && !pending);
  $('#qstatus').textContent = pending ? 'Draft' : item ? 'In BOQ' : 'New item';
  $('#qstatus').className = 'tag ' + (pending ? 'bad' : item ? 'good' : '');
  if ($('#q-items')) $('#q-items').innerHTML = listOfItems();
}
function calculator() {
  const it = currentItem(),
    c = workDraft(),
    g = editLine(),
    saved = calcGroups(),
    s = it.section;
  const sect = sectionEntries(s);
  const sum = (groups) => QS.totals(groups.map(rowOf)).base;
  const activeFloor = project.groups.filter((x) => x.floor === project.floor);
  const title =
    '<div class="q-title between"><div><h2>BOQ calculator</h2><p class="sub">Choose a section and work item, then enter your measurements.</p></div><div class="flow q-actions">' +
    floorControls() +
    unitPicker() +
    btn('qImport', 'file-up', 'Import 2D', 'outline import-2d', 'Import a 2D drawing for this floor') +
    btn('nav:boq', 'table-2', 'Workbook ' + badge(selectedRows.length), 'primary') +
    '</div></div>';
  const sections =
    '<div class="q-sections">' +
    Q.sections
      .map(([title, ic], i) => {
        const entries = sectionEntries(i);
        return btn(
          'qSection:' + i,
          '',
          '<span class="flow">' +
            icon(ic) +
            '<span class="q-range">' +
            Q.pad(i * 10 + 1) +
            ' – ' +
            Q.pad(i * 10 + 10) +
            '</span></span><b>' +
            title +
            '</b><small>' +
            (entries.length
              ? moneyShort(sum(entries)) + ' · ' + entries.length + ' saved'
              : '10 items') +
            '</small>',
          'section-card ' + (s === i ? 'selected' : ''),
          title,
          'aria-pressed="' + (s === i) + '"',
        );
      })
      .join('') +
    '</div>';
  const menu =
    '<div class="q-list panel"><div class="q-search flow">' +
    icon('search') +
    '<input id="q-search" type="search" aria-label="Search all 50 items" placeholder="Search all 50 items" value="' +
    e(calcSearch) +
    '"></div><div id="q-items">' +
    listOfItems() +
    '</div></div>';
  const header =
    '<div class="between q-item-head"><div class="flow"><span class="q-number">' +
    Q.pad(it.no) +
    '</span><h3>' +
    e(it.name) +
    '</h3><span id="qstatus" class="tag"></span></div><div class="flow">' +
    btn('qExample', 'calculator', 'Try example', 'tiny') +
    btn('qReset', 'rotate-ccw', 'Reset', 'tiny') +
    '</div></div>';
  const switcher = saved.length
    ? '<div class="q-switch flow">' +
      choose(
        '',
        'calc-line',
        saved
          .map((x) => [x.id, x.code + ' · ' + x.name + ' · ' + qty(rowOf(x))])
          .concat([['', 'New bill line']]),
        g?.id || '',
      ).replace('<select', '<select aria-label="Bill line"') +
      btn('qAnother', 'plus', 'New bill line', 'outline tiny') +
      '</div>'
    : '';
  const details =
    '<div class="q-description">' +
    qInput('name', 'BOQ description', c.name) +
    (it.units.length > 1
      ? choose(
          'Billing unit',
          'q-unit',
          it.units.map((u) => [u, unitName(u)]),
          c.unit,
        )
      : '<label>Unit<strong class="unit">' + e(unitName(c.unit)) + '</strong></label>') +
    qInput(
      'rate',
      'Rate per ' + unitName(c.unit, true) + ' (' + project.currency + ')',
      asRate(c.rate, c.unit),
      'Optional',
      'number',
    ) +
    '</div>';
  const controls =
    '<div class="between q-measure"><h4>Measurements</h4><div class="flow">' +
    btn('qAdd', 'plus', 'Add row', 'outline tiny') +
    btn('qMinus', 'minus', 'Deduct', 'outline tiny') +
    '</div></div>';
  const totals =
    '<div class="q-result"><div><small>Net quantity</small><strong id="qnet"></strong><small id="qmath"></small></div><div><small>Item amount</small><strong id="qcost"></strong></div>' +
    btn('qApply', g ? 'check' : 'plus', g ? 'Update BOQ' : 'Add to BOQ', 'accent') +
    '</div><div id="qmessage" role="status"></div>';
  const footer =
    '<div class="q-summary between"><div><small>Section subtotal</small><b>' +
    money(sum(sect)) +
    '</b></div><div><small>Floor subtotal</small><b>' +
    money(sum(activeFloor)) +
    '</b></div><div class="flow">' +
    btn('qReview', 'list', 'View section', 'outline') +
    btn(
      'qExcel',
      'file-spreadsheet',
      'Section Excel',
      'outline',
      'Export saved section to Excel',
      sect.length ? '' : 'disabled',
    ) +
    '</div></div>';
  return (
    '<section class="page q-page"><div class="q-inner">' +
    title +
    sections +
    '<div class="q-layout">' +
    menu +
    '<div class="q-work"><div class="q-editor panel">' +
    header +
    '<p class="q-tip">' +
    e(it.hint.replaceAll('in millimetres', 'in ' + unitName('m'))) +
    '</p>' +
    switcher +
    details +
    controls +
    c.rows.map((r, i) => rowForm(r, i, c)).join('') +
    totals +
    '</div>' +
    footer +
    '</div></div></div></section>'
  );
}
function openSection() {
  resetReports();
  billFloor = String(project.floor);
  billSection = String(currentItem().section);
  navigate('boq');
}
function calculatorAction(a, v) {
  const c = workDraft(),
    i = +v;
  switch (a) {
    case 'qFloor':
      floorDialog();
      return;
    case 'qImport':
      navigate('takeoff');
      importDrawing();
      return;
    case 'qReview':
      openSection();
      return;
    case 'qExcel':
      exportFile(
        'xlsx',
        sectionEntries(currentItem().section).map(rowOf),
        currentFloor() + ' - ' + Q.sections[currentItem().section][0],
      );
      return;
    case 'qItem':
    case 'qSection':
      chooseItem(a === 'qItem' ? i : sectionMemory[i]);
      render();
      if (innerWidth >= 790 || a === 'qSection') $('.q-page').scrollTop = 0;
      if (innerWidth < 790 && a === 'qItem') $('.q-editor').scrollIntoView({ block: 'start' });
      return;
    case 'qApply':
      calculateBill();
      return;
    case 'qAnother':
      editorId = '';
      render();
      return;
    case 'qReset': {
      const reset = () => {
        delete project.pendingCalcs[draftKey()];
        save();
        render();
      };
      if (project.pendingCalcs[draftKey()])
        ask(
          'Reset draft?',
          'Discard the current draft. Saved BOQ lines stay in the workbook.',
          reset,
          'Reset',
        );
      else
        notify(
          editLine()
            ? 'Choose New bill line to start another calculation.'
            : 'There are no entries to reset.',
        );
      return;
    }
    case 'qExample': {
      const apply = () => {
        const ex = Q.sample(c.no, c.unit);
        ex.name = c.name;
        ex.rate = c.rate;
        keepDraft(ex, true);
      };
      if (project.pendingCalcs[draftKey()] || editLine())
        ask(
          'Try example dimensions?',
          'Replace these draft measurements with an example. Saved quantities stay unchanged until you update the BOQ.',
          apply,
          'Use example',
        );
      else apply();
      return;
    }
    case 'qCopy':
      c.rows.splice(i + 1, 0, clone(c.rows[i]));
      break;
    case 'qRemove':
      c.rows.splice(i, 1);
      break;
    case 'qMinus':
    case 'qAdd': {
      const keys = Q.allowed(c.no, c.unit),
        minus = a === 'qMinus';
      const method = minus
        ? keys.find((k) => ['cut', 'opening', 'run'].includes(k)) || keys[0]
        : keys[0];
      const row = Q.row(method, minus);
      if (method === 'cut') row.values[3] = c.rows[0].values[3] || '';
      if (method === 'layer') row.values[3] = c.rows[0].values[3] || '';
      c.rows.push(row);
      break;
    }
    default:
      return;
  }
  keepDraft(c, true);
  if (['qAdd', 'qMinus'].includes(a)) all('.q-row').at(-1).scrollIntoView({ block: 'nearest' });
}
document.addEventListener('input', (ev) => {
  const t = ev.target;
  if (t.id === 'q-search') {
    calcSearch = t.value;
    $('#q-items').innerHTML = listOfItems();
    return;
  }
  if (!t.dataset.q) return;
  const [k, i, j] = t.dataset.q.split('-'),
    c = workDraft();
  if (k === 'v') {
    c.rows[i].values[j] = calcSource(Q.modes[c.rows[i].kind].fields[j], t.value);
    delete c.legacyRound;
  } else if (k === 'rate') c.rate = baseRate(t.value, c.unit);
  else if (k === 'label') c.rows[i].label = t.value;
  else c[k] = t.value;
  keepDraft(c);
});
document.addEventListener('change', (ev) => {
  const t = ev.target;
  if (t.name === 'active-floor') {
    setFloor(+t.value);
    chooseItem(itemNo);
    save();
    render();
    return;
  }
  if (t.name === 'bill-floor') {
    billFloor = t.value;
    render();
    return;
  }
  if (t.name === 'bill-section') {
    billSection = t.value;
    render();
    return;
  }
  if (page !== 'calc') return;
  if (t.name === 'calc-line') {
    editorId = t.value;
    render();
    return;
  }
  const c = workDraft();
  if (t.name === 'q-unit') {
    const u = t.value;
    t.value = c.unit;
    const apply = () => {
      const x = Q.fresh(c.no, u);
      x.name = c.name;
      keepDraft(x, true);
    };
    if (JSON.stringify(c) === JSON.stringify(Q.fresh(c.no, c.unit))) apply();
    else
      ask(
        'Change billing unit?',
        'This resets the draft dimensions and rate. The previous saved line remains until you update the BOQ.',
        apply,
        'Change unit',
      );
  }
  if (t.name === 'rowmethod') {
    const i = +t.dataset.method,
      r = c.rows[i];
    c.rows[i] = Q.row(t.value, r.deduct, null, r.label);
    keepDraft(c, true);
  }
});
window.addEventListener('pagehide', () => {
  if (project && calcTimer) {
    clearTimeout(calcTimer);
    save();
  }
});
function billLines() {
  return selectedRows.filter(
    (r, i) =>
      (billFloor === 'all' || +billFloor === project.groups[i].floor) &&
      inReport(project.groups[i]) &&
      matchesSection(project.groups[i], billSection),
  );
}
function billScope() {
  return (
    (billFloor === 'all' ? 'All floors' : project.levels[billFloor]) +
    ' - ' +
    (billSection === 'all' ? 'All sections' : Q.sections[billSection][0]) +
    (reportRoom === '*' ? '' : ' - ' + reportRoom) +
    (reportCategory === '*' ? '' : ' - ' + reportCategory)
  );
}
function billFilters() {
  return (
    '<div class="flow billfilters no-print">' +
    unitPicker() +
    reportFilters() +
    choose('Floor', 'bill-floor', [['all', 'All floors'], ...floorOptions()], billFloor) +
    choose(
      'Section',
      'bill-section',
      [['all', 'All sections'], ...Q.sections.map(([s], i) => [i, s])],
      billSection,
    ) +
    btn('qBillExport', 'file-spreadsheet', 'Export visible rows', 'outline') +
    btn('item:details', 'list', 'Show / hide details', 'outline') +
    '</div>'
  );
}
