// Per-sheet calibration in metres per source coordinate. Camera zoom is unrelated.
const scaleTitle = (s) => (s.scale ? s.calibration?.title || 'Calibrated' : 'Set scale');
const sheetSummary = (s) =>
  s.scale ? quantityText(s.w * s.scale) + ' × ' + quantityText(s.h * s.scale) : 'No scale assigned';
function scaleControls(s) {
  return (
    btn('scale:menu', 'ruler', e(scaleTitle(s)), 'outline tiny scale-button', 'Scale and calibration') +
    btn(
      'scale:verify',
      'circle-check',
      'Verify scale',
      'outline tiny',
      'Check another dimension',
      s.scale ? '' : 'disabled',
    ) +
    (s.scale
      ? btn(
          'scale:lock',
          '',
          s.locked ? '🔒 Locked' : 'Lock',
          'tiny ' + (s.locked ? 'good' : 'outline'),
          s.locked ? 'Unlock scale' : 'Lock scale',
        )
      : '')
  );
}
function verifyStats(test) {
  return (
    '<div class="scale-values">' +
    [
      ['Measured', quantityText(test.actual, 'm', 6)],
      ['Expected', quantityText(test.expected, 'm', 6)],
      ['Difference', fmt(test.percent, 6) + '%'],
    ]
      .map(([label, n]) => '<div><small>' + label + '</small><strong>' + e(n) + '</strong></div>')
      .join('') +
    '</div>'
  );
}
function scaleMenu() {
  const s = sheet();
  if (!s) return importDrawing();
  dialog(
    'Scale & calibration',
    '<div class="stack"><div class="cal-info"><b>' +
      e(s.code + ' · ' + s.name) +
      '</b><small>' +
      e(currentFloor() + ' · ' + scaleTitle(s)) +
      '</small><strong>' +
      e(sheetSummary(s)) +
      '</strong></div>' +
      (s.verification
        ? verifyStats(s.verification) +
          (!s.locked ? btn('scale:correct', '', 'Use last expected length', 'outline') : '')
        : '') +
      (s.locked
        ? '<p>Scale is locked. You can still check a known dimension.</p>'
        : option(
            'scale:reference',
            'ruler',
            '1 · Reference dimension',
            'Pick two points and enter the actual length.',
          ) +
          option(
            'scale:ratio',
            'file',
            '2 · Drawing ratio',
            'Use 1:50, 1:100 or a custom ratio with a confirmed sheet size.',
          ) +
          option(
            'scale:factor',
            'maximize-2',
            '3 · Manual scale factor',
            'Multiply the current scale or a confirmed baseline.',
          )) +
      (s.scale
        ? '<div class="flow wrap">' +
          btn('scale:verify', 'circle-check', 'Verify scale', 'primary') +
          btn('scale:lock', '', s.locked ? 'Unlock scale' : 'Lock scale', 'outline') +
          (!s.locked ? btn('scale:reset', '', 'Reset scale', 'danger') : '') +
          '</div>'
        : '') +
      '</div>',
  );
}
function finishScale(s, scale, title, extra = {}) {
  if (s !== sheet() || s.locked) throw Error('Unlock the current drawing scale first.');
  if (!U.positive(scale) || scale >= 1e12)
    throw Error('Check the scale. A positive finite value is required.');
  change(() => {
    s.scale = scale;
    s.calibration = { title, ...extra };
    delete s.verification;
    delete s.resetScale;
    tool = 'select';
    pointer = null;
    draft = [];
    hitSnap = null;
  });
  if (resumePendingMeasure())
    notify('Scale applied to ' + s.code + '. Now click points on the drawing to measure.');
  else notify('Scale applied to ' + s.code + '. Verify another dimension before takeoff.');
}
function previewFactor(compute) {
  const form = modal.querySelector('form'),
    out = $('#scale-preview');
  const run = () => {
    try {
      const n = compute(Object.fromEntries(new FormData(form)));
      if (!U.positive(n)) throw Error('Enter a positive scale.');
      out.textContent = 'Drawing extents · ' + sheetSummary({ ...sheet(), scale: n });
    } catch (err) {
      out.textContent = err.message;
    }
  };
  form.addEventListener('input', run);
  run();
}
function ratioMenu(s) {
  const pdf = s.paperMM,
    old = s.calibration?.paper || pdf || ['', ''];
  const calc = (x) => U.paperScale(s, +x.width, +x.height, x.ratio);
  dialog(
    'Drawing ratio',
    field('Drawing scale', 'ratio', s.calibration?.ratio || '1:100') +
      '<div class="ratio-picks">' +
      ['1:20', '1:50', '1:100', '1:200']
        .map(
          (n) => '<button type="button" class="outline tiny" data-ratio="' + n + '">' + n + '</button>',
        )
        .join('') +
      '</div>' +
      choose(
        'Original paper size',
        'paper',
        [
          [0, 'Confirm width and height'],
          ...(pdf ? [['pdf', 'PDF page size']] : []),
          ...['A0', 'A1', 'A2', 'A3', 'A4'].map((t) => [t, t + ' · match sheet orientation']),
        ],
        !s.calibration?.paper && pdf ? 'pdf' : '0',
      ) +
      '<div class="flow">' +
      field('Width (mm)', 'width', old[0], 'number') +
      field('Height (mm)', 'height', old[1], 'number') +
      '</div>' +
      '<small>Use the original plotted size, including margins. For a cropped view or multiple scales, use a reference dimension instead.</small><div class="cal-info" id="scale-preview"></div>',
    (x) => {
      finishScale(s, calc(x), x.ratio, { ratio: x.ratio, paper: [+x.width, +x.height] });
    },
    'Apply ratio',
  );
  const f = modal.querySelector('form').elements;
  for (const el of all('[data-ratio]'))
    el.onclick = () => {
      f.ratio.value = el.dataset.ratio;
      f.ratio.dispatchEvent(new Event('input', { bubbles: true }));
    };
  f.paper.oninput = () => {
    const dimensions = {
      pdf,
      A0: [841, 1189],
      A1: [594, 841],
      A2: [420, 594],
      A3: [297, 420],
      A4: [210, 297],
    }[f.paper.value];
    if (!dimensions) return;
    const [a, b] = dimensions;
    f.width.value = s.w > s.h ? Math.max(a, b) : Math.min(a, b);
    f.height.value = s.w > s.h ? Math.min(a, b) : Math.max(a, b);
  };
  for (const input of [f.width, f.height])
    input.oninput = () => {
      f.paper.value = '0';
    };
  previewFactor(calc);
}
function factorMenu(s) {
  const scale =
    s.scale || s.nativeScale || (s.paperMM ? s.paperMM[0] / (s.paperSpan?.[0] || s.w) / 1000 : 0);
  const calc = (x) => +x.factor * (scale || +x.base / 1000);
  dialog(
    'Manual scale factor',
    '<p class="muted">' +
      (scale
        ? 'Base · ' +
          (s.scale
            ? 'current calibrated size'
            : s.nativeScale
              ? 'DXF model units'
              : 'PDF paper at 1:1') +
          ' · ' +
          e(sheetSummary({ ...s, scale }))
        : 'No physical scale was found. Enter the known size of one source pixel, or use a reference dimension first.') +
      '</p>' +
      (scale ? '' : field('Baseline (mm per source pixel)', 'base', '', 'number')) +
      field('Length multiplier', 'factor', 1, 'number') +
      '<div class="ratio-picks">' +
      [0.5, 1, 2, 10]
        .map(
          (n) => '<button type="button" class="outline tiny" data-mult="' + n + '">× ' + n + '</button>',
        )
        .join('') +
      '</div><small>2 doubles lengths and quadruples areas. Entered heights and thicknesses stay fixed.</small><div id="scale-preview" class="cal-info"></div>',
    (x) => {
      if (!U.positive(+x.factor)) throw Error('Enter a positive multiplier.');
      finishScale(s, calc(x), 'Factor × ' + U.number(+x.factor), {
        factor: +x.factor,
        base: scale || +x.base / 1000,
      });
    },
    'Apply factor',
  );
  const f = modal.querySelector('[name=factor]');
  for (const el of all('[data-mult]'))
    el.onclick = () => {
      f.value = el.dataset.mult;
      f.dispatchEvent(new Event('input', { bubbles: true }));
    };
  previewFactor(calc);
}
function scaleAction(k) {
  const s = sheet();
  if (!s) return importDrawing();
  if (k === 'menu') return scaleMenu();
  if (k === 'lock') {
    if (!s.scale) return;
    modal.close();
    change(() => {
      s.locked = !s.locked;
      if (tool === 'scale') {
        tool = 'select';
        draft = [];
        pointer = null;
      }
    });
    return notify(s.locked ? 'Scale locked.' : 'Scale unlocked.');
  }
  if (k === 'verify' && s.scale) {
    modal.close();
    activate('verify');
    return;
  }
  if (s.locked) return scaleMenu();
  if (k === 'reference') {
    modal.close();
    activate('scale');
    return;
  }
  if (k === 'ratio') return ratioMenu(s);
  if (k === 'factor') return factorMenu(s);
  if (k === 'reset')
    return ask(
      'Reset this drawing scale?',
      'Geometry stays on the drawing. Scaled quantities on this sheet will pause until you set a new scale. Counts remain available.',
      () =>
        change(() => {
          s.scale = 0;
          delete s.calibration;
          delete s.verification;
          s.resetScale = true;
          resetCAD();
          tool = 'select';
          draft = [];
          pointer = null;
        }),
      'Reset scale',
    );
}
function calibrate(p) {
  const s = sheet(),
    d = QS.distance(...p),
    verify = tool === 'verify',
    actual = d * s.scale;
  if (!d) {
    draft.pop();
    return;
  }
  if (s.locked && !verify) return scaleMenu();
  const key = displayUnit();
  dialog(
    verify ? 'Verify scale' : 'Reference dimension',
    '<p class="muted">' +
      e(s.code + ' · ' + currentFloor()) +
      '<br>' +
      (verify
        ? 'Enter the expected length of this second dimension.'
        : 'Enter the actual distance between the two points. This updates the whole sheet.') +
      '</p>' +
      '<div class="flow">' +
      field(
        verify ? 'Expected length' : 'Known distance',
        'length',
        '',
        'text',
        'placeholder="' + (key === 'arch' ? '10′-6″' : 'Actual length') + '"',
      ) +
      choose('Unit', 'unit', U.choices, key) +
      '</div>' +
      (verify ? '<div id="verify-live"></div>' : '') +
      '<small>Feet and inches accept 10′-6″ or 10\'-6 1/2".</small>',
    (x) => {
      const expected = validatedLength(x.length, x.unit);
      if (!verify) {
        finishScale(s, expected / d, 'Reference', { expected, distance: d });
        return;
      }
      const check = U.check(actual, expected);
      change(() => {
        s.verification = { ...check, distance: d };
        tool = 'select';
        draft = [];
        pointer = null;
      });
      dialog(
        'Scale verification',
        verifyStats(check) +
          '<p class="muted" style="margin:16px 0">' +
          e(s.name) +
          ' · Absolute difference ' +
          e(quantityText(Math.abs(check.difference), 'm', 6)) +
          '</p><div class="flow wrap">' +
          (!s.locked
            ? btn('scale:correct', '', 'Recalibrate to expected', 'outline') +
              btn('scale:lock', '', 'Lock scale', 'outline')
            : '<small>Scale locked</small>') +
          btn('close', '', 'Done', 'primary') +
          '</div>',
      );
    },
    verify ? 'Verify scale' : 'Set scale',
  );
  const form = modal.querySelector('form'),
    input = form.querySelector('[name=length]');
  const sel = form.querySelector('[name=unit]');
  let previous = key;
  const update = () => {
    if (!verify) return;
    const x = U.parse(input.value, sel.value);
    $('#verify-live').innerHTML = U.positive(x)
      ? verifyStats(U.check(actual, x))
      : '<div class="cal-info">Measured · ' + e(quantityText(actual, 'm', 6)) + '</div>';
  };
  sel.onchange = () => {
    const n = U.parse(input.value, previous);
    if (U.positive(n)) input.value = U.fieldValue(n, 'm', sel.value);
    previous = sel.value;
    update();
  };
  input.oninput = update;
  update();
  modal.addEventListener(
    'close',
    () => {
      if (['scale', 'verify'].includes(tool)) {
        draft = [];
        pointer = null;
        preview();
      }
    },
    { once: true },
  );
}
function useVerified() {
  const s = sheet(),
    t = s.verification;
  if (!t || s.locked) return;
  finishScale(s, t.expected / t.distance, 'Reference', { expected: t.expected, distance: t.distance });
  modal.close();
}
const paused = (g) =>
  g.type !== 'count' && g.marks?.some((m) => !project.sheets.find((s) => s.id === m.sheet)?.scale);
