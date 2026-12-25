// A non-destructive reference sheet. Only current-sheet marks affect the BOQ.
let reference = null;
function activeRef() {
  if (!reference || !sheetId || reference.sheet !== sheetId) return;
  return project.sheets.find((s) => s.id === reference.other);
}
function compareDialog() {
  const s = sheet(),
    others = project.sheets.filter((x) => x !== s);
  if (!s || !others.length) {
    dialog('Drawing overlay', '<p>Import a second drawing to compare sheets.</p>');
    return;
  }
  dialog(
    'Compare drawings',
    choose(
      'Reference drawing',
      'other',
      others.map((x) => [x.id, x.code + ' · ' + x.name]),
      activeRef()?.id,
    ) +
      '<p class="muted tiny">Calibrated drawings align at the top left at the same physical scale. Without both scales, the reference fits the sheet width. Drag with Alt to align manually. Check known dimensions before measuring.</p>' +
      '<p class="muted tiny">The reference is a visual guide. New measurements apply only to the current drawing.</p>',
    (x) => {
      reference = { sheet: s.id, other: x.other, strength: 55, x: 0, y: 0 };
      tool = 'select';
      draft = [];
      markId = null;
      render();
    },
    'Show overlay',
  );
}
function overlayLayer(s) {
  const ref = activeRef();
  if (!s || !ref) return '';
  const factor = s.scale && ref.scale ? ref.scale / s.scale : s.w / ref.w;
  return (
    '<g id="overlay" pointer-events="none" transform="translate(' +
    reference.x +
    ' ' +
    reference.y +
    ')"><g opacity="' +
    reference.strength / 100 +
    '" style="mix-blend-mode:multiply;filter:sepia(1) saturate(4) hue-rotate(165deg)" transform="scale(' +
    factor +
    ')">' +
    (ref.demo
      ? floorPlan(ref.demo)
      : '<image width="' + ref.w + '" height="' + ref.h + '" href="' + ref.src + '"/>') +
    '</g></g>'
  );
}
function overlayBar() {
  const ref = activeRef();
  if (!ref) return '';
  return (
    '<div class="overlaybar floating flow">' +
    btn('compare', 'layers-2', e(ref.code), 'tiny', 'Change reference') +
    '<span class="optional tiny muted">' +
    (sheet().scale && ref.scale ? 'Scaled' : 'Width fit') +
    ' · Alt + drag</span><input aria-label="Reference opacity" type="range" min="0" max="100" value="' +
    reference.strength +
    '" id="opacity">' +
    ico('align', 'rotate-ccw', 'Reset alignment') +
    ico('endCompare', 'x', 'Close overlay') +
    '</div>'
  );
}
function breakdownEditor(r) {
  const b = r.parts || { material: r.rate, labour: 0, plant: 0, other: 0, overhead: 0, profit: 0 };
  dialog(
    'Unit rate analysis',
    '<p>' +
      e(r.code) +
      ' · ' +
      e(r.name) +
      ' (' +
      project.currency +
      ' / ' +
      e(r.unit) +
      ')</p>' +
      '<div class="flow">' +
      field('Materials', 'material', b.material, 'number') +
      field('Labour', 'labour', b.labour, 'number') +
      '</div>' +
      '<div class="flow">' +
      field('Plant and equipment', 'plant', b.plant, 'number') +
      field('Other direct costs', 'other', b.other, 'number') +
      '</div>' +
      '<div class="flow">' +
      field('Overheads (%)', 'overhead', b.overhead, 'number') +
      field('Profit (%)', 'profit', b.profit, 'number') +
      '</div>' +
      '<div class="data cost">Calculated unit rate <b id="proposed"></b></div>' +
      '<small>Overheads apply to direct costs. Profit applies to cost plus overheads. Check the workbook markup for overlap. A direct price edit clears this breakdown.</small>',
    (x) => {
      const parts = Object.fromEntries(Object.entries(x).map(([k, v]) => [k, +v]));
      const price = QS.buildRate(parts);
      if (price >= 1e12) throw Error('Calculated price exceeds the supported range.');
      change(() => {
        r.parts = parts;
        r.rate = price;
      });
    },
    'Apply to linked items',
  );
  const form = modal.querySelector('form');
  form.oninput = () =>
    ($('#proposed').textContent = money(QS.buildRate(Object.fromEntries(new FormData(form)))));
  form.oninput();
}
