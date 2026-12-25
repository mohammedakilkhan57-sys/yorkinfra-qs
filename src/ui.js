const $ = (s) => document.querySelector(s),
  all = (s) => [...document.querySelectorAll(s)];
const { esc: e } = Files;
const { id, round, units, colors } = QS;
const icon = (key, size = 17) =>
  '<svg aria-hidden="true" width="' +
  size +
  '" height="' +
  size +
  '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="icon">' +
  (ICONS[key] || ICONS['circle-plus']) +
  '</svg>';
const btn = (action, ic, text = '', cls = '', title = '', extra = '') =>
  '<button type="button" data-act="' +
  e(action) +
  '" class="' +
  cls +
  '" ' +
  (title ? 'title="' + e(title) + '" aria-label="' + e(title) + '"' : '') +
  ' ' +
  extra +
  '>' +
  (ic ? icon(ic) : '') +
  text +
  '</button>';
const ico = (action, k, label, cls = '') => btn(action, k, '', 'ic ' + cls, label);
const sym = { INR: '₹', USD: '$', GBP: '£', EUR: '€', AED: 'AED ', SAR: 'SAR ', AUD: 'A$', CAD: 'C$' };
let project,
  db,
  page = 'takeoff',
  sheetId,
  groupId,
  markId,
  revision,
  undoStack = [],
  redoStack = [],
  tool = 'select',
  draft = [],
  subtract = false,
  pointer = null,
  drag = null,
  zoom = 1,
  offset = [0, 0],
  hideAll = false,
  drawer = '',
  saveText = 'Saved locally',
  toastTimer,
  selectedRows,
  saveNo = 0;
const tools = {
  select: ['mouse-pointer-2', 'Select', 'V'],
  pan: ['hand', 'Pan', 'H'],
  scale: ['ruler', 'Calibrate', 'S'],
  area: ['pentagon', 'Area', 'A'],
  length: ['move-diagonal-2', 'Length', 'L'],
  volume: ['box', 'Volume', 'B'],
  count: ['hash', 'Count', 'C'],
};
const sheet = () => project.sheets.find((s) => s.id === sheetId);
const group = () => project.groups.find((g) => g.id === groupId);
const rowOf = (g) => selectedRows.find((x) => x.id === g?.id);
const findMark = () => group()?.marks.find((m) => m.id === markId);
const locale = () => (project.currency === 'INR' ? 'en-IN' : 'en-GB');
const fmt = (x, d = 3, min = 0) =>
  Number(x).toLocaleString(locale(), { minimumFractionDigits: min, maximumFractionDigits: d });
const money = (x) => sym[project.currency] + fmt(x, 2, 2);
const moneyShort = (x) => sym[project.currency] + fmt(x, 2);
const qty = (r, d = 3) => e(quantityText(r.qty, r.unit, Math.max(d, 4)));
const summary = () => QS.totals(selectedRows, project.markup, project.tax);
const listGroups = () => project.groups.filter((g) => g.type !== 'manual' && g.floor === project.floor);
const modal = $('#modal');
function notify(text) {
  const node = $('#toast');
  node.textContent = text;
  node.style.display = 'block';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (node.style.display = 'none'), 3500);
}
function field(title, name, value = '', type = 'text', attrs = '') {
  return (
    '<label>' +
    e(title) +
    '<input name="' +
    name +
    '" type="' +
    type +
    '" value="' +
    e(value) +
    '" ' +
    (type === 'number' ? 'min="0" max="99999999999" step="any"' : 'maxlength="240"') +
    ' required ' +
    attrs +
    '></label>'
  );
}
const choose = (title, name, items, value) =>
  '<label>' +
  e(title) +
  '<select name="' +
  name +
  '">' +
  items
    .map(
      ([v, t]) =>
        '<option value="' +
        e(v) +
        '" ' +
        (String(value) === String(v) ? 'selected' : '') +
        '>' +
        e(t) +
        '</option>',
    )
    .join('') +
  '</select></label>';
const option = (key, ic, title, body) =>
  btn(
    key,
    ic,
    '<span class="grow"><strong>' +
      e(title) +
      '</strong><small>' +
      e(body) +
      '</small></span>' +
      icon('chevron-right'),
    'option',
  );
function dialog(title, content, submit, label = 'Save', extra = '') {
  modal.innerHTML =
    '<div class="dialoghead between"><h3>' +
    e(title) +
    '</h3>' +
    ico('close', 'x', 'Close') +
    '</div><div class="content">' +
    (submit
      ? '<form class="form">' +
        content +
        '<small class="danger hide" id="error"></small><div class="footer">' +
        extra +
        '<div class="grow"></div>' +
        btn('close', '', 'Cancel') +
        '<button type="submit" class="primary">' +
        e(label) +
        '</button></div></form>'
      : content) +
    '</div>';
  if (!modal.open) modal.showModal();
  if (!submit) return;
  const form = modal.querySelector('form');
  form.onsubmit = async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    try {
      for (const x of form.querySelectorAll('input[required]'))
        if (!x.value.trim()) throw Error('Enter a value for ' + x.parentNode.textContent.trim() + '.');
      const ok = await submit(data);
      if (ok !== false && modal.contains(form)) modal.close();
    } catch (err) {
      const n = $('#error');
      if (n) {
        n.textContent = err.message;
        n.classList.remove('hide');
      } else notify(err.message);
    }
  };
  form.querySelector('input:not([type=color])')?.focus();
}
const ask = (title, msg, cb, cta = 'Remove') => dialog(title, '<p>' + e(msg) + '</p>', cb, cta);
function download(content, name, type = 'application/octet-stream') {
  const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = project.name.replace(/[^\p{L}\p{N} _-]/gu, '_') + ' - ' + name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function pick(accept, cb) {
  const input = $('#pick');
  input.accept = accept;
  input.value = '';
  input.onchange = async () => {
    if (input.files[0])
      try {
        await cb(input.files[0]);
      } catch (err) {
        dialog(
          'Import failed',
          '<p>' + e(err.message || 'Check that the file is supported and try again.') + '</p>',
        );
      }
  };
  input.click();
}
const clone = (x) =>
  Array.isArray(x)
    ? x.map(clone)
    : x && typeof x === 'object'
      ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, clone(v)]))
      : x;
function snapshot() {
  return { project: clone(project), sheetId, groupId, markId };
}
function record() {
  undoStack.push(snapshot());
  if (undoStack.length > 40) undoStack.shift();
  redoStack = [];
}
function change(cb) {
  record();
  cb();
  syncTraces();
  for (const x of [...project.groups, ...project.sheets]) x.floor ??= project.floor;
  save();
  render();
}
function historyMove(back) {
  const a = back ? undoStack : redoStack,
    b = back ? redoStack : undoStack;
  if (!a.length) return;
  const display = project.measureUnit;
  b.push(snapshot());
  ({ project, sheetId, groupId, markId } = a.pop());
  project.measureUnit = display;
  if (!project.levels[billFloor]) billFloor = 'all';
  tool = 'select';
  draft = [];
  drag = null;
  const was = traceMode;
  resetCAD();
  traceMode = was && !!sheet();
  save();
  render();
}
function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('york-qs-local', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('projects');
      req.result.createObjectStore('settings');
    };
    req.onerror = reject;
    req.onsuccess = () => resolve(req.result);
  });
}
function readDB(store, key) {
  return new Promise((resolve, reject) => {
    const req = db.transaction(store).objectStore(store).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = reject;
  });
}
let catalog = [];
function displaySave(text) {
  saveText = text;
  if ($('#saveState'))
    $('#saveState').innerHTML = icon(text.startsWith('Saved') ? 'check-check' : 'hard-drive') + e(text);
}
function save() {
  clearTimeout(calcTimer);
  calcTimer = null;
  if (!db) {
    displaySave('Memory only');
    return;
  }
  const n = ++saveNo;
  try {
    catalog = [{ id: project.id, name: project.name }, ...catalog.filter((p) => p.id !== project.id)];
    const tx = db.transaction(['projects', 'settings'], 'readwrite');
    tx.objectStore('projects').put(project, project.id);
    tx.objectStore('settings').put(catalog, 'catalog');
    displaySave('Saving…');
    tx.oncomplete = () => {
      if (n === saveNo) displaySave('Saved locally');
    };
    tx.onabort = () => {
      if (n === saveNo) saveError();
    };
  } catch {
    saveError();
  }
}
function saveError() {
  displaySave('Save failed');
  notify('Storage unavailable. Export your project JSON before closing.');
}
function loadProject(p) {
  resetReports();
  if (project && calcTimer) save();
  reference = null;
  project = floorSetup(QS.validate(p));
  resetCAD();
  editorId = '';
  billSection = 'all';
  billFloor = 'all';
  chooseItem(1);
  undoStack = [];
  redoStack = [];
  sheetId = levelSheets()[0]?.id;
  groupId = listGroups()[0]?.id;
  page = 'calc';
  markId = undefined;
  tool = 'select';
  draft = [];
  drag = null;
  revision = null;
  drawer = '';
  hideAll = false;
  zoom = 1;
  offset = [0, 0];
  save();
  render();
}
function renderHeader() {
  const brand =
    '<div class="brand flow"><svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M2 8L9 4L16 8L23 4L30 8L16 16Z" fill="#ffb046"/><path d="M2 11L14.5 18V30L8 26V21L2 17.5Z" fill="#f2f6ff"/><path d="M30 11L17.5 18V30L24 26V21L30 17.5Z" fill="#ffb046"/></svg><span>York <b>QS</b></span></div>';
  $('#top').innerHTML =
    brand +
    '<div class="sep"></div>' +
    btn(
      'projects',
      '',
      '<span class="clip">' + e(project.name) + '</span>' + icon('chevron-down'),
      'project',
      'Manage projects',
    ) +
    '<nav>' +
    [
      ['calc', 'calculator', 'Calculator'],
      ['takeoff', 'layers-2', 'Takeoff'],
      ['boq', 'table-2', 'Workbook'],
      ['rates', 'database', 'Rates'],
      ['revisions', 'history', 'Revisions'],
    ]
      .map(([key, i, l]) => btn('nav:' + key, i, l, key === page ? 'active' : ''))
      .join('') +
    '</nav>' +
    unitPicker() +
    '<div class="flow" id="saveState"></div>' +
    ico('help', 'circle-help', 'Help and shortcuts') +
    btn('export', 'download', 'Export', 'accent');
  displaySave(saveText);
}
function render() {
  const headerOffset = $('.take-floor')?.scrollLeft || 0;
  const old = $('#app').dataset.page === page ? $('.page')?.scrollTop || 0 : 0,
    gl = $('.group-list')?.scrollTop || 0,
    sl = $('.sheets')?.scrollTop || 0,
    rt = $('.rightpane')?.scrollTop || 0;
  $('#app').dataset.page = page;
  if (page !== 'takeoff' && pdfState) releaseDetail();
  selectedRows = QS.lines(project);
  renderHeader();
  $('#app').innerHTML = page === 'takeoff' ? takeoff() : page === 'calc' ? calculator() : tableView();
  if (page === 'takeoff') {
    draw();
    $('.take-floor').scrollLeft = headerOffset;
    $('.group-list').scrollTop = gl;
    $('.sheets').scrollTop = sl;
    $('.rightpane').scrollTop = rt;
  } else {
    $('.page').scrollTop = old;
    if (page === 'calc') {
      liveTotal(workDraft());
      const menu = $('.q-sections'),
        active = $('.section-card.selected');
      menu.scrollLeft = active.offsetLeft - menu.offsetLeft;
      const list = $('.q-list');
      const selected = $('.q-item.chosen');
      if (selected && !calcSearch)
        list.scrollTop = Math.max(0, selected.offsetTop - list.offsetTop - 55);
    }
  }
}
function arrows() {
  return (
    ico('undo', 'undo-2', 'Undo (Ctrl+Z)', undoStack.length ? '' : 'disabled') +
    ico('redo', 'redo-2', 'Redo (Ctrl+Y)', redoStack.length ? '' : 'disabled')
  );
}
const separation = '<div class="sep"></div>';
function takeoff() {
  const s = sheet(),
    g = group();
  const bar =
    '<div class="toolbar">' +
    arrows() +
    separation +
    Object.entries(tools)
      .map(
        ([key, [ic, l, k]]) =>
          (key === 'scale' || key === 'area' ? separation : '') +
          btn('tool:' + key, ic, l, tool === key ? 'on' : '', l + ' (' + k + ')'),
      )
      .join('') +
    '<div class="grow"></div>' +
    btn('item:tools', 'ruler', 'More tools', 'outline tiny') +
    btn('bim', 'box', 'IFC model', 'outline') +
    btn('import', 'file-up', 'Import drawing', 'outline') +
    '</div>';
  const drawings = levelSheets()
    .map((sh) =>
      btn(
        'sheet:' + sh.id,
        '',
        (sh.demo
          ? '<svg viewBox="0 0 1040 790" class="thumb">' + floorPlan(sh.demo) + '</svg>'
          : '<img class="thumb" alt="" src="' + sh.src + '">') +
          '<span class="grow clip"><b class="clip">' +
          e(sh.name) +
          '</b><small>' +
          e(sh.code) +
          '</small></span>',
        'sheet ' + (sh === s ? 'selected' : ''),
      ),
    )
    .join('');
  const groups = listGroups()
    .map(
      (z) =>
        '<div class="group ' +
        (z === g ? 'selected ' : '') +
        (z.hidden ? 'off' : '') +
        '" style="--color:' +
        z.color +
        '">' +
        btn(
          'group:' + z.id,
          '',
          '<span class="shape">' +
            icon(tools[z.type][0]) +
            '</span><span class="grow clip">' +
            e(z.name) +
            '</span><span class="qty">' +
            qty(rowOf(z), 2) +
            '</span>',
          'grow',
          z.name,
        ) +
        ico('visible:' + z.id, z.hidden ? 'eye-off' : 'eye', (z.hidden ? 'Show ' : 'Hide ') + z.name) +
        '</div>',
    )
    .join('');
  const left =
    '<aside class="leftpane"><div class="head">Drawings <span class="bubble">' +
    levelSheets().length +
    '</span><div class="grow"></div>' +
    ico('import', 'plus', 'Add drawing') +
    ico('drawer', 'x', 'Close panel', 'mobileOnly') +
    '</div><div class="sheets">' +
    (drawings || btn('import', 'file-up', 'Import drawing', 'outline')) +
    '</div><div class="groups"><div class="head">Measurement groups<div class="grow"></div>' +
    ico('addGroup', 'plus', 'Add measurement group') +
    '</div><div class="group-list">' +
    (groups || btn('addGroup', 'plus', 'Create a group', 'outline')) +
    '</div></div>' +
    '<div class="leftfoot"><div class="between"><small>Project total (' +
    project.currency +
    ')</small>' +
    ico('settings', 'settings-2', 'Project settings') +
    '</div><div class="big">' +
    money(summary().total) +
    '</div>' +
    btn('nav:boq', 'table-2', 'Open workbook ' + icon('arrow-up-right'), 'outline') +
    '</div></aside>';
  const stage =
    '<div class="stage"><div class="stagebar">' +
    ico('drawer:left', 'panel-left', 'Drawings and groups', 'floating mobileOnly') +
    (s
      ? btn(
          'editSheet',
          '',
          '<b>' + e(s.code) + '</b><span class="clip">' + e(s.name) + '</span>' + icon('chevron-down'),
          'floating crumb',
          'Drawing options',
        )
      : '') +
    '<div class="grow"></div>' +
    (s
      ? btn(
          'scale:menu',
          s.scale ? 'circle-check' : 'ruler',
          s.locked ? 'Locked' : s.scale ? 'Calibrated' : 'Set scale',
          'floating tiny ' + (s.scale ? 'green' : 'bad'),
          s.scale ? sheetSummary(s) + ' · Scale settings' : 'Set drawing scale',
        )
      : '') +
    ico('drawer:right', 'panel-right', 'Properties', 'floating mobileOnly') +
    '</div>' +
    '<svg id="paper" xmlns="http://www.w3.org/2000/svg" aria-label="Drawing canvas"><g id="matrix">' +
    (s
      ? '<g class="drawing"><rect width="' +
        s.w +
        '" height="' +
        s.h +
        '" fill="white"/>' +
        (s.demo ? floorPlan(s.demo) : underlayImage(s)) +
        '</g>'
      : '') +
    overlayLayer(s) +
    '<g id="traces"></g><g id="cad-preview" pointer-events="none"></g><g id="marks"></g>' + engineOverlay(s) + '<g id="preview"></g></g></svg>' +
    overlayBar() +
    (s
      ? '<div class="dock"><div class="floating">' +
        ico('zoomOut', 'minus', 'Zoom out') +
        btn('fit', '', '100%', 'zoom', 'Reset zoom') +
        ico('zoomIn', 'plus', 'Zoom in') +
        separation +
        ico('fit', 'maximize', 'Fit sheet') +
        '</div><div class="floating">' +
        ico(
          'toggleAll',
          (traceMode ? !underlay : hideAll) ? 'eye-off' : 'eye',
          traceMode
            ? underlay
              ? 'Hide original'
              : 'Show original'
            : hideAll
              ? 'Show measurements'
              : 'Hide measurements',
          hideAll ? 'on' : '',
        ) +
        (vectors().length && !traceMode
          ? ico('cadShow', 'layers-2', 'Toggle trace visibility', traceShown ? 'on' : '')
          : '') +
        ico('compare', 'square-stack', 'Compare drawings', activeRef() ? 'on' : '') +
        ico('png', 'image', 'Save marked drawing') +
        '</div></div>'
      : '<div class="empty"><h3>Start with a drawing</h3><p>Add a PDF, DXF, PNG or JPEG, then set its scale.</p>' +
        btn('import', 'file-up', 'Import drawing', 'primary') +
        btn('cadBlank', 'file-plus', 'Blank drawing', 'outline') +
        '</div>') +
    '<div id="hint" class="toolhint hide"></div></div>';
  return (
    traceHeader() +
    (engineMode ? engineBar() : traceMode ? traceBar() : bar) +
    '<div class="workspace ' +
    (drawer ? 'open-' + drawer : '') +
    '">' +
    left +
    stage +
    '<aside class="rightpane">' +
    (engineMode ? engineInspector() : traceMode ? traceInspector() : inspector(g)) +
    '</aside></div>' +
    (traceMode ? commandLine() : '') +
    '<div class="status"><span id="guide" class="grow clip"></span><span class="optional" id="coords"></span>' +
    separation +
    '<span>' +
    levelSheets().length +
    (levelSheets().length === 1 ? ' drawing</span>' : ' drawings</span>') +
    separation +
    '<span>' +
    ((n) => n + (n === 1 ? ' measurement' : ' measurements'))(
      listGroups().reduce((n, g) => n + g.marks.length, 0),
    ) +
    '</span></div>'
  );
}
function inspector(g) {
  const h =
    '<div class="head" style="border-bottom:1px solid var(--rule)">Properties<div class="grow"></div>' +
    ico('drawer', 'x', 'Close properties', 'mobileOnly') +
    '</div>';
  if (!g)
    return (
      h +
      '<div class="empty">Select a construction item, choose how to measure it and enter a rate. You can also create a custom formula.</div><div class="center">' +
      btn('item:new', 'plus', 'Take off item', 'primary') +
      '</div>'
    );
  const r = rowOf(g),
    m = findMark();
  return (
    h +
    '<div class="inspect"><div class="flow"><i class="swatch" style="background:' +
    g.color +
    '"></i><h3 class="grow clip">' +
    e(g.name) +
    '</h3>' +
    ico('editGroup:' + g.id, 'pencil', 'Edit group') +
    '</div>' +
    '<div class="sub">' +
    e(g.code) +
    ' &nbsp; / &nbsp; ' +
    e(Estimate.methods[g.method] || tools[g.type][1]) +
    '</div>' +
    breakdownBox(g, r) +
    (g.type === 'volume'
      ? '<div class="data">Depth (' +
        unitName('m') +
        ') <div class="currency"><input aria-label="Volume depth" data-update="depth:' +
        g.id +
        '" type="' +
        (displayUnit() === 'arch' ? 'text' : 'number') +
        '" min="0" step="any" value="' +
        showInput(g.depth) +
        '"></div></div>'
      : '') +
    '<div class="data">Net quantity <b>' +
    (paused(g) ? 'Set scale' : r.invalid ? 'Check formula' : qty(r)) +
    '</b></div><div class="data"><span>Rate / ' +
    e(unitName(g.unit, true)) +
    '</span><div class="currency"><span>' +
    sym[project.currency] +
    '</span><input aria-label="Unit rate" type="number" min="0" step="any" data-update="rate:' +
    g.id +
    '" value="' +
    asRate(r.rate, r.unit) +
    '"></div></div>' +
    '<div style="margin-top:7px" class="right">' +
    btn(
      'link:' + g.id,
      g.link ? 'link-2' : 'link-2-off',
      g.link ? 'Linked rate' : 'Link to library',
      'link',
      g.link ? 'Choose a library rate. Direct changes create an override.' : 'Choose a rate',
    ) +
    '</div>' +
    '<div class="cost data"><span>Amount</span><b>' +
    money(r.amount) +
    '</b></div></div>' +
    '<div class="head">Measurements <span class="bubble">' +
    g.marks.length +
    '</span></div><div class="measures">' +
    g.marks
      .map((item, i) => {
        const sh = project.sheets.find((z) => z.id === item.sheet);
        return (
          '<div style="--color:' +
          g.color +
          '" class="measurement flow ' +
          (item === m ? 'selected' : '') +
          '">' +
          btn(
            'mark:' + item.id,
            '',
            '<span class="measureidx">' +
              String(i + 1).padStart(2, '0') +
              '</span><span class="grow clip">' +
              e(item.name) +
              '<div class="tiny">' +
              e(sh.code) +
              '</div></span><span class="num">' +
              (g.type !== 'count' && !sh.scale
                ? 'Set scale'
                : e(quantityText(QS.quantity(project, g, item), g.unit))) +
              '</span>',
            'grow',
            'Locate ' + item.name,
          ) +
          ico('editMark:' + item.id, 'ellipsis', 'Edit ' + item.name) +
          '</div>'
        );
      })
      .join('') +
    (g.marks.length ? '' : '<div class="empty">No measurements yet</div>') +
    '</div>' +
    '<div class="actions">' +
    btn('addMark', 'plus', 'Measure', 'outline') +
    btn('deduct', 'minus', 'Deduct', 'outline') +
    '</div>' +
    (m
      ? '<div class="selectedInfo"><div class="between"><strong class="clip">' +
        e(m.name) +
        '</strong>' +
        ico('editMark:' + m.id, 'square-pen', 'Edit measurement') +
        '</div><div class="sub">' +
        (g.type === 'count'
          ? 'Move the point by dragging it.'
          : 'Drag a corner to edit your measurement.') +
        '</div><div class="flow" style="margin-top:10px">' +
        btn('deleteMark:' + m.id, 'trash-2', 'Remove', 'danger tiny') +
        btn('clear', '', 'Deselect', 'tiny') +
        '</div></div>'
      : '')
  );
}
