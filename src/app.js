function projects() {
  dialog(
    'Projects',
    option('new', 'file-plus', 'New project', 'Start with an empty workbook') +
      option('open', 'folder-open', 'Open project file', 'Import a York QS JSON backup as a new copy') +
      option('settings', 'settings', 'Project settings', 'Change the name and currency') +
      option(
        'sample',
        'building-2',
        'New sample project',
        'Practise with a furnished residential plan',
      ) +
      (catalog.length
        ? '<hr><small>Saved in this browser</small>' +
          catalog
            .map((p) =>
              option(
                'load:' + p.id,
                p.id === project.id ? 'circle-check' : 'folder-open',
                p.name,
                p.id === project.id ? 'Current project' : 'Open local copy',
              ),
            )
            .join('')
        : '') +
      '<p class="tiny muted">Keep a JSON backup before clearing browser data or moving this app.</p>',
  );
}
function projectEditor(create) {
  dialog(
    create ? 'New project' : 'Project settings',
    field('Project name', 'name', create ? '' : project.name) +
      choose(
        'Currency',
        'currency',
        Object.keys(sym).map((k) => [k, k + '  ' + sym[k]]),
        project.currency,
      ) +
      '<p class="tiny muted">Currency changes the display only. Enter unit rates in the chosen currency.</p>',
    (x) => {
      if (create) loadProject(QS.blank(x.name.trim(), x.currency));
      else {
        if (x.currency !== project.currency && project.history.length)
          throw Error(
            'A project with revisions must keep its original currency. Start a new project for other currencies.',
          );
        change(() => {
          project.name = x.name.trim();
          project.currency = x.currency;
        });
      }
    },
    create ? 'Create project' : 'Save',
  );
}
function help() {
  dialog(
    'Using York QS',
    '<div class="stack"><p>Choose a floor and one of the five calculator sections. Add measurements or deductions, then click Add to BOQ. Filter the Workbook by room, floor, section or category. Expand the item description to review gross quantities and deductions.</p><p>Import a plan. Open Set scale for two reference points, a paper ratio or a multiplier. Verify a second dimension, then lock the sheet. Change units at any time. Feet and inches use decimal feet for rates and exports.</p><p>Take off item creates a room-specific measurement. More tools offers arcs, perimeters and custom formulas. Find similar checks selected paths, opening labels or a sample box. Review the suggestions before adding counts. Supply widths and heights on those groups, then link them as deductions on a wall or finish.</p><p>Choose Trace for editable PDF or DXF paths. For scans, use Auto trace and check the lines. Select a line, type J and press Enter to join it to a touching line. Select an outline and choose Use in BOQ to link it to the bill. Editing a linked trace updates its measurements.</p><p>Select a measurement group, then click Measure or Deduct. Click each corner and press Enter or Finish. Click a count once per item.</p><p>Use Select to drag a measurement vertex. Changes feed the workbook. Editing a linked rate here overrides the library price for this item.</p><hr><b>Measure shortcuts</b>' +
      [
        ['V / H', 'Select / pan'],
        ['A / L', 'Area / length'],
        ['B / C', 'Volume / count'],
        ['S', 'Calibrate'],
        ['Shift', 'Constrain line'],
        ['Space + drag', 'Pan'],
        ['Enter / Esc', 'Finish / cancel'],
        ['Backspace', 'Remove last point'],
        ['Ctrl Z / Ctrl Y', 'Undo / redo'],
        ['Ctrl S', 'Download backup'],
      ]
        .map(([k, l]) => '<div class="between"><span>' + l + '</span><kbd>' + k + '</kbd></div>')
        .join('') +
      '<p class="tiny muted">Demonstration rates are illustrative. Confirm every scale, quantity and deduction before issuing a priced bill.</p></div>',
  );
}
function exportMenu() {
  dialog(
    page === 'boq' ? 'Export · ' + billScope() : 'Export project',
    option('xlsx', 'file-spreadsheet', 'Excel workbook', 'Priced BOQ with formulas and takeoff detail') +
      option('csv', 'table-2', 'BOQ as CSV', 'Item codes, units, quantities, rates and amounts') +
      option('print', 'printer', 'Print BOQ or save as PDF', 'Use your browser’s print dialog') +
      (sheet()
        ? option('png', 'image', 'Marked drawing', 'Current sheet and visible measurements as a PNG')
        : '') +
      option(
        'backup',
        'save',
        'Project backup',
        'JSON file including imported PDFs, traces, rates and revisions',
      ),
  );
}
function exportFile(
  type,
  rows = page === 'boq' ? billLines() : selectedRows,
  scope = page === 'boq' ? billScope() : '',
) {
  const part = scope ? scope + ' - ' : '';
  const picked = new Set(rows.map((r) => r.id));
  if (
    ['csv', 'xlsx', 'print'].includes(type) &&
    project.groups.some((g) => picked.has(g.id) && (paused(g) || rowOf(g)?.invalid))
  )
    return dialog(
      'Review measurements',
      '<p>Recalibrate paused drawings and correct invalid formulas before issuing this selection.</p>',
    );
  rows = rows.map((r) => {
    const g = project.groups.find((g) => g.id === r.id);
    return { ...displayRow(r), level: project.levels[g.floor], extra: dimensionColumns(g, r) };
  });
  const details = [
    [
      'Code',
      'Group',
      'Drawing',
      'Measurement',
      'Unit',
      'Quantity',
      'Depth (' + unitName('m', true) + ')',
      'Scale (' + unitName('m', true) + '/px)',
      'Floor',
      'Calculation',
    ],
  ];
  for (const g of project.groups.filter((g) => picked.has(g.id) && g.calc)) {
    const detail = calcDetails(g.calc),
      totals = Q.result(g.calc);
    g.calc.rows.forEach((r, i) =>
      details.push([
        g.code,
        g.name,
        'Calculator',
        r.label || Q.modes[r.kind].name,
        unitName(g.unit, true),
        totals.rows[i] * unitFactor(g.unit),
        '',
        '',
        project.levels[g.floor],
        detail[i],
      ]),
    );
  }
  for (const g of project.groups.filter((g) => picked.has(g.id) && g.type !== 'manual'))
    for (const m of g.marks) {
      const sh = project.sheets.find((s) => s.id === m.sheet);
      details.push([
        g.code,
        g.name,
        sh.code,
        m.name,
        unitName(g.unit, true),
        QS.quantity(project, g, m) * unitFactor(g.unit),
        g.type === 'volume' ? g.depth * unitFactor('m') : '',
        sh.scale * unitFactor('m'),
        project.levels[g.floor],
        [
          roomOf(g),
          groupCategory(g),
          g.formula || Estimate.methods[g.method] || g.type,
          m.traceId ? 'Linked trace' : '',
          g.openings?.length ? 'Opening deduction ' + quantityText(rowOf(g).openingArea, 'm²') : '',
        ]
          .filter(Boolean)
          .join(' / '),
      ]);
    }
  if (type === 'backup') download(JSON.stringify(project), 'project.json', 'application/json');
  if (type === 'xlsx')
    download(
      Files.xlsx(
        { ...project, extraHeaders: detailHeaders(), name: part + project.name },
        rows,
        details,
      ),
      part + 'BOQ.xlsx',
    );
  if (type === 'csv')
    download(
      Files.csv([
        [
          'Code',
          'Description',
          'Unit',
          'Quantity',
          'Rate',
          'Amount',
          'Currency',
          'Source',
          'Floor',
          ...detailHeaders(),
        ],
        ...rows.map((r) => [
          r.code,
          r.name,
          r.unit,
          r.qty,
          r.rate,
          r.amount,
          project.currency,
          r.source || r.type,
          r.level,
          ...r.extra,
        ]),
      ]),
      part + 'BOQ.csv',
      'text/csv;charset=utf-8',
    );
  if (type === 'print') {
    if (page !== 'boq') {
      resetReports();
      billFloor = 'all';
      billSection = 'all';
    }
    page = 'boq';
    render();
    for (const row of all('details.breakdown')) row.open = true;
    window.print();
  }
  if (type === 'png') {
    page = 'takeoff';
    render();
    return savePNG();
  }
}
function importDrawing() {
  pick('.png,.jpg,.jpeg,.webp,.pdf,.dxf', async (file) => {
    const srcName = file.name.replace(/\.[^.]+$/, '');
    if (file.size > 65 * 1024 * 1024) throw Error('Use a drawing under 65 MB.');
    if (/\.dxf$/i.test(file.name)) return readDXF(file);
    if (/\.pdf$/i.test(file.name)) {
      notify('Reading PDF…');
      const doc = await Files.pdf(file);
      dialog(
        'Choose PDF pages',
        '<p class="muted">' +
          e(file.name) +
          ' · ' +
          doc.numPages +
          ' pages</p><div class="flow">' +
          field('First page', 'from', 1, 'number') +
          field('Last page', 'to', 1, 'number') +
          '</div><p class="tiny muted">Import up to 10 pages at a time. Calibrate each sheet separately.</p>',
        async (x) => {
          const a = +x.from,
            b = +x.to;
          if (
            !Number.isInteger(a) ||
            !Number.isInteger(b) ||
            a < 1 ||
            b > doc.numPages ||
            b < a ||
            b - a >= 10
          )
            throw Error('Enter a valid range of 1 to 10 pages.');
          const sheets = [],
            pdf = id(),
            source = (await Files.dataURL(file)).split(',')[1];
          const submit = modal.querySelector('[type=submit]');
          submit.disabled = true;
          try {
            for (let i = a; i <= b; i++) {
              submit.textContent = 'Rendering page ' + i + '…';
              const data = await Files.renderPage(doc, i);
              if (!modal.open || !modal.contains(submit)) return;
              sheets.push({ ...data, pdf, name: srcName + ' p' + i });
            }
            addSheets(sheets, { [pdf]: source });
          } finally {
            submit.disabled = false;
            submit.textContent = 'Import pages';
          }
        },
        'Import pages',
      );
      modal.addEventListener('close', () => doc.destroy(), { once: true });
    } else {
      const src = await Files.dataURL(file);
      if (!/^data:image\/(png|jpeg|webp);base64,/.test(src))
        throw Error('Select a PDF, JPEG, PNG or WebP drawing.');
      const im = new Image();
      im.src = src;
      await im.decode();
      if (im.width * im.height > 64000000) throw Error('Reduce the image to 64 megapixels or less.');
      addSheets([{ src, w: im.width, h: im.height, name: srcName }]);
    }
  });
}
function addSheets(items, sources = {}) {
  resetCAD();
  const prepared = items.map((a, i) => ({
    ...a,
    id: id(),
    code: 'A-' + (101 + project.sheets.length + i),
    scale: 0,
  }));
  change(() => {
    project.sources = { ...project.sources, ...sources };
    project.sheets.push(...prepared);
    sheetId = prepared[0].id;
    tool = 'scale';
    draft = [];
    pointer = null;
    drawer = '';
    markId = null;
    resetView();
  });
  notify(
    (prepared[0].vectors?.length ? 'Editable paths imported. ' : '') +
      'Pick two points a known distance apart.',
  );
  // 3D engine: auto-detect/trace the imported 2D plan (verify-first overlay).
  for (const s of prepared) autoDetectSheet(s, { silent: true });
}
function editSheet() {
  const s = sheet();
  dialog(
    'Drawing options',
    field('Drawing number', 'code', s.code) +
      field('Drawing name', 'name', s.name) +
      '<small>' +
      (s.scale ? e(scaleTitle(s) + ' · ' + sheetSummary(s)) : 'No scale assigned.') +
      '</small>',
    (x) => {
      change(() => Object.assign(s, x));
    },
    'Save',
    btn('removeSheet', 'trash-2', 'Delete', 'danger'),
  );
}
function markDialog(mid) {
  const g = group(),
    m = g.marks.find((m) => m.id === mid);
  dialog(
    'Measurement',
    field('Description', 'name', m.name) +
      choose(
        'Operation',
        'sign',
        [
          ['add', 'Add to group'],
          ['subtract', 'Deduct from group'],
        ],
        m.subtract ? 'subtract' : 'add',
      ) +
      '<small>' +
      e(g.name) +
      ' · ' +
      e(quantityText(QS.quantity(project, g, m), g.unit)) +
      '</small>',
    (x) => {
      change(() => {
        m.name = x.name;
        m.subtract = x.sign === 'subtract';
      });
    },
    'Save',
    btn('deleteMark:' + mid, 'trash-2', 'Delete', 'danger'),
  );
}
function removeMark(mid) {
  const g = group();
  change(() => {
    g.marks = g.marks.filter((m) => m.id !== mid);
    markId = null;
  });
  notify('Measurement removed. Ctrl+Z to undo.');
}
function navigate(key) {
  resetCAD();
  page = key;
  draft = [];
  tool = 'select';
  drawer = '';
  pointer = null;
  subtract = false;
  render();
}
async function action(key) {
  const [a, v] = key.split(':'),
    g = project.groups.find((g) => g.id === v),
    r = project.rates.find((r) => r.id === v);
  if (a === 'scale') return v === 'correct' ? useVerified() : scaleAction(v);
  if (a === 'item') return itemAction(v);
  if (a === 'find') return detectionAction(v);
  if (a === 'qBillExport') return exportFile('xlsx');
  if (a.startsWith('q')) return calculatorAction(a, v);
  if (a.startsWith('cad')) return traceAction(a, v);
  // key is 'engine:generate' etc.; split(':') above makes a === 'engine'.
  if (a === 'engineOpen' || a === 'engine') return engineAction(key);
  switch (a) {
    case 'close':
      modal.close();
      break;
    case 'nav':
      if (v === 'boq') {
        resetReports();
        billFloor = 'all';
        billSection = 'all';
      }
      navigate(v);
      break;
    case 'projects':
      projects();
      break;
    case 'help':
      help();
      break;
    case 'new':
      projectEditor(true);
      break;
    case 'settings':
      projectEditor(false);
      break;
    case 'load': {
      const p = await readDB('projects', v);
      modal.close();
      if (project.id !== v) loadProject(p);
      break;
    }
    case 'sample':
      modal.close();
      loadProject(QS.sample());
      navigate('takeoff');
      break;
    case 'open':
      modal.close();
      pick('.json', async (f) => {
        const p = floorSetup(QS.validate(JSON.parse(await f.text())));
        p.id = id();
        loadProject(p);
      });
      break;
    case 'export':
      exportMenu();
      break;
    case 'print':
    case 'backup':
    case 'csv':
    case 'xlsx':
    case 'png':
      modal.close();
      await exportFile(a);
      break;
    case 'undo':
      historyMove(true);
      break;
    case 'redo':
      historyMove(false);
      break;
    case 'import':
      importDrawing();
      break;
    case 'drawer':
      drawer = v || '';
      render();
      break;
    case 'sheet':
      resetCAD();
      reference = null;
      sheetId = v;
      markId = null;
      resetView();
      drawer = '';
      activate('select');
      break;
    case 'editSheet':
      editSheet();
      break;
    case 'removeSheet':
      ask(
        'Delete drawing?',
        'This removes the drawing and all its measurements from the workbook.',
        () => {
          change(() => {
            reference = null;
            const source = sheet()?.pdf;
            project.sheets = project.sheets.filter((s) => s.id !== sheetId);
            if (source && !project.sheets.some((s) => s.pdf === source)) delete project.sources[source];
            for (const g of project.groups) g.marks = g.marks.filter((m) => m.sheet !== sheetId);
            resetCAD();
            sheetId = levelSheets()[0]?.id;
            markId = null;
            draft = [];
            tool = 'select';
            resetView();
          });
        },
      );
      break;
    case 'editGroup':
      if (g.type !== 'manual') itemDialog(g);
      else if (g.calc) editCalculation(g);
      else groupEditor(g);
      break;
    case 'addGroup':
      if (traceMode) {
        resetCAD();
        render();
      }
      groupEditor();
      break;
    case 'manual':
      groupEditor(null, 'manual');
      break;
    case 'removeGroup':
      ask('Remove item?', g.name + ' and its measurements will be removed from this bill.', () =>
        change(() => {
          delete project.pendingCalcs['c-' + g.floor + '-' + g.calc?.no + '-' + g.id];
          project.groups = project.groups.filter((x) => x !== g);
          if (groupId === v) {
            groupId = listGroups()[0]?.id;
            markId = null;
            draft = [];
            tool = 'select';
          }
        }),
      );
      break;
    case 'group':
    case 'locate':
      if (project.floor !== g.floor) setFloor(g.floor);
      resetCAD();
      groupId = v;
      markId = null;
      page = 'takeoff';
      draft = [];
      tool = 'select';
      g.hidden = false;
      hideAll = false;
      drawer = matchMedia('(max-width:960px)').matches ? 'right' : '';
      if (g.marks.length && !g.marks.some((m) => m.sheet === sheetId)) {
        sheetId = g.marks[0].sheet;
        resetView();
      }
      render();
      break;
    case 'visible':
      g.hidden = !g.hidden;
      if (g.hidden && groupId === v) {
        markId = null;
        tool = 'select';
        draft = [];
      }
      save();
      render();
      break;
    case 'mark':
      markId = v;
      sheetId = findMark().sheet;
      tool = 'select';
      draft = [];
      drawer = '';
      resetView();
      hideAll = false;
      group().hidden = false;
      render();
      break;
    case 'clear':
      markId = null;
      render();
      break;
    case 'addMark':
    case 'deduct':
      activate(group().type, a === 'deduct');
      break;
    case 'editMark':
      markDialog(v);
      break;
    case 'deleteMark':
      modal.close();
      removeMark(v);
      break;
    case 'tool':
      activate(v);
      break;
    case 'cancel':
      activate('select');
      break;
    case 'backPoint':
      draft.pop();
      preview();
      break;
    case 'finish':
      endMark();
      break;
    case 'zoomIn':
      zoomAt(1.22);
      break;
    case 'zoomOut':
      zoomAt(1 / 1.22);
      break;
    case 'fit':
      resetView();
      draw();
      break;
    case 'toggleAll':
      if (traceMode) {
        underlay = !underlay;
        render();
        break;
      }
      hideAll = !hideAll;
      markId = null;
      render();
      break;
    case 'link':
      linkEditor(g);
      break;
    case 'compare':
      compareDialog();
      break;
    case 'align':
      reference.x = 0;
      reference.y = 0;
      render();
      break;
    case 'endCompare':
      reference = null;
      render();
      break;
    case 'breakdown':
      breakdownEditor(r);
      break;
    case 'editRate':
      rateEditor(r);
      break;
    case 'rateNew':
      rateEditor();
      break;
    case 'useRate':
      groupEditor(null, 'manual', r);
      break;
    case 'removeRate':
      ask(
        'Remove library rate?',
        'Linked BOQ items will keep their last price as an independent rate.',
        () =>
          change(() => {
            for (const z of project.groups)
              if (z.link === r.id) {
                z.rate = r.rate;
                z.link = null;
              }
            project.rates = project.rates.filter((z) => z !== r);
          }),
      );
      break;
    case 'snapshot':
      dialog(
        'Save estimate revision',
        field('Revision name', 'name', 'Revision ' + (project.history.length + 1)) +
          '<p class="tiny muted">This preserves item quantities, rates, markup and tax. Export a JSON backup to preserve the drawings.</p>',
        (x) =>
          change(() => {
            revision = id();
            project.history.unshift({
              id: revision,
              name: x.name,
              time: new Date().toISOString(),
              rows: clone(selectedRows),
              tax: project.tax,
              markup: project.markup,
            });
          }),
      );
      break;
    case 'removeRev':
      ask('Delete this revision?', 'The current workbook will be unchanged.', () =>
        change(() => {
          project.history = project.history.filter((x) => x.id !== v);
          revision = null;
        }),
      );
      break;
    case 'bim':
      pick('.ifc', importModel);
      break;
    case 'importData':
      importData();
      break;
    case 'schedule':
      modal.close();
      pick('.csv,.tsv,.txt', loadTable);
      break;
    case 'ifc':
      modal.close();
      pick('.ifc', importModel);
      break;
  }
}
document.addEventListener('click', (event) => {
  const el = event.target.closest('button[data-act]');
  if (el && !el.classList.contains('disabled'))
    action(el.dataset.act).catch((err) => {
      console.error(err);
      notify(err.message);
    });
});
document.addEventListener('input', (ev) => {
  if (ev.target.id === 'opacity' && activeRef()) {
    reference.strength = +ev.target.value;
    $('#overlay > g').setAttribute('opacity', reference.strength / 100);
  }
  if (ev.target.id === 'filter') {
    const q = ev.target.value.toLowerCase();
    for (const r of all('tbody tr')) r.hidden = !r.textContent.toLowerCase().includes(q);
  }
});
document.addEventListener('change', (event) => {
  const t = event.target;
  if (t.name === 'revision') {
    revision = t.value;
    render();
    return;
  }
  if (!t.dataset.update) return;
  const [a, v] = t.dataset.update.split(':'),
    g = project.groups.find((z) => z.id === v),
    x =
      a === 'qty'
        ? readInput(t.value, g.unit)
        : a === 'depth'
          ? readLength(t.value)
          : a === 'rate'
            ? +baseRate(t.value, g.unit)
            : Number(t.value);
  if (!t.value || !Number.isFinite(x) || x < 0 || x >= 1e12 || (a === 'depth' && x === 0)) {
    notify('Enter a valid non-negative number. Depth must be positive.');
    render();
    return;
  }
  change(() => {
    if (a === 'lib') {
      const r = project.rates.find((r) => r.id === v);
      delete r.parts;
      r.rate = x;
    } else if (a === 'markup' || a === 'tax') project[a] = x;
    else {
      g[a] = x;
      if (a === 'rate' && g.link) {
        g.link = null;
        notify('Independent rate applied to this item.');
      }
    }
  });
});
document.addEventListener('keydown', (ev) => {
  if (modal.open || ev.target.matches('input,textarea,select')) return;
  const k = ev.key.toLowerCase();
  if (ev.ctrlKey || ev.metaKey) {
    if (['s', 'z', 'y'].includes(k)) {
      ev.preventDefault();
      if (k === 's') exportFile('backup');
      else historyMove(k === 'z' && !ev.shiftKey);
    }
    return;
  }
  if (page !== 'takeoff' || drag || traceMode) return;
  if (k === ' ' && !ev.target.matches('button')) {
    space = true;
    ev.preventDefault();
  }
  if (k === 'escape') activate('select');
  if (k === 'enter' && draft.length && units[tool]) {
    ev.preventDefault();
    endMark();
  }
  if (k === 'backspace' && draft.length) {
    ev.preventDefault();
    draft.pop();
    preview();
  }
  if (k === 'delete' && markId) removeMark(markId);
  for (const [key, v] of Object.entries(tools)) if (k === v[2].toLowerCase()) activate(key);
});
document.addEventListener('keyup', (ev) => {
  if (ev.key === ' ') space = false;
});
window.addEventListener('blur', () => (space = false));
(async () => {
  let previous;
  try {
    db = await openDB();
    catalog = (await readDB('settings', 'catalog')) || [];
    if (catalog.length) previous = floorSetup(QS.validate(await readDB('projects', catalog[0].id)));
  } catch (err) {
    db = null;
    catalog = [];
    notify('Local storage unavailable. Download a project backup before closing.');
  }
  loadProject(previous || QS.blank('My estimate'));
})();
