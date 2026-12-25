// Actual rendered paths (live retest kept showing old behaviour):
// calculator Length/Width inputs are built by display.js calcField ->
// calcDisplay -> showInput -> U.fieldValue (not a direct conversion);
// Generate 3D dialog is engine3d.js show3DEditor (model.js is the IFC
// dialog, same .model-grid class); floor panel is engineInspector only.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('calculator Length/Width inputs round on unit switch (actual calcField)', () => {
  const sandbox = {
    console,
    document: { addEventListener() {} },
    project: { measureUnit: 'ft' },
    choose: () => '<select></select>',
    field: (t, n, v) => '<input name="' + n + '" value="' + v + '">',
    // qInput is calculator.js's renderer; stub keeps label/value/placeholder.
    qInput: (k, label, val, placeholder, type) =>
      '<label>' + label + '<input data-q="' + k + '" type="' + type +
      '" value="' + val + '" placeholder="' + placeholder + '"></label>',
    fmt: (x, d = 3) => Number(x).toFixed(d),
    save() {}, render() {},
  };
  vm.createContext(sandbox);
  vm.runInContext(read('src/units.js'), sandbox);
  vm.runInContext(read('src/display.js'), sandbox);
  // 10 m x 8 m entered in metres, then unit switched: fields must show
  // rounded conversions, never 32.80839895013 / 26.2467191601.
  const cases = {
    ft: ['32.808', '26.247'],
    in: ['393.7', '314.96'],
    mm: ['10000', '8000'],
    cm: ['1000', '800'],
    m: ['10', '8'],
  };
  for (const [unit, [len, wid]] of Object.entries(cases)) {
    sandbox.project.measureUnit = unit;
    const html =
      sandbox.calcField('Length (m)', '10', 0, 1, 10) +
      sandbox.calcField('Width (m)', '8', 0, 2, 8);
    assert.ok(html.includes('value="' + len + '"'), unit + ' length: ' + html);
    assert.ok(html.includes('value="' + wid + '"'), unit + ' width: ' + html);
    assert.ok(!/\d\.\d{5,}/.test(html), unit + ' raw decimals: ' + html);
  }
  sandbox.project.measureUnit = 'arch';
  const arch = sandbox.calcField('Length (m)', '10', 0, 1, 10);
  assert.ok(!/\d\.\d{3,}/.test(arch), 'arch raw decimals: ' + arch);
  // The calculator really renders rows through calcField, and neither
  // file bypasses fieldValue with U.number / direct conversion.
  assert.match(read('src/calculator.js'), /m\.fields\.map\(\(f, j\) => calcField\(f, r\.values\[j\], i, j, sample\[j\]\)\)/);
  assert.ok(!read('src/calculator.js').includes('U.number'));
  assert.ok(!read('src/display.js').includes('U.number'));
  assert.match(read('src/display.js'), /const showInput = \(v, u = 'm'\) => U\.fieldValue\(v, u, displayUnit\(\)\)/);
});

function engineSandbox(sheetObj, captured) {
  const sandbox = {
    console,
    document: { addEventListener() {} },
    window: {},
    requestAnimationFrame: (fn) => fn(),
    setTimeout: () => 0,
    modal: {
      open: true,
      attrs: {},
      setAttribute(k, v) { this.attrs[k] = v; },
      classList: { add() {}, remove() {} },
      addEventListener() {},
      querySelector: () => ({ style: {} }),
      removeAttribute() {},
    },
    project: { sheets: [sheetObj], groups: [], levels: ['Ground floor'], floor: 0 },
    page: 'takeoff', drawer: '', traceMode: false, scalePx: 1, colors: ['#000'],
    notify() {}, render() {}, save() {}, change: (fn) => fn(),
    dialog: (title, content) => { captured.title = title; captured.content = content; },
    btn: (a, ic, text) => '<button data-act="' + a + '">' + text + '</button>',
    ico: () => '',
    e: (x) => String(x),
    fmt: (x, d = 3) => Number(x).toFixed(d),
    quantityText: (x) => String(x),
    arrows: () => '', separation: '', labelSvg: () => '', id: () => 'id1',
    $: () => null,
    sheet: () => sheetObj,
  };
  vm.createContext(sandbox);
  vm.runInContext(read('src/units.js'), sandbox);
  vm.runInContext(read('src/engine3d.js'), sandbox);
  return sandbox;
}

test('Generate 3D dialog markup: flex view left, panel right, build stamp', () => {
  const sheetObj = {
    id: 's1', w: 1040, h: 790, scale: 0.02, floorKey: 'ground', floorHeight: 3,
    floorDetect: { key: 'ground', label: 'Ground floor', confidence: 0.95, source: 'filename' },
    engine: {
      elements: [],
      model: [{ id: 'a', kind: 'wall', name: 'Wall 1', x: 8, y: 5, z: 0, length: 16, width: 0.24, height: 3, angle: 0 }],
    },
  };
  const captured = {};
  const sandbox = engineSandbox(sheetObj, captured);
  sandbox.show3DEditor(sheetObj, false, false);
  assert.strictEqual(captured.title, '3D model from 2D · Modify');
  assert.match(captured.content, /class="model-grid" data-yqs-build="20261226b" style="display:flex;/);
  assert.match(captured.content, /id="engine3dView" style="[^"]*flex:1 1 62%;min-width:0;height:clamp/);
  assert.match(captured.content, /id="engine3dPanel" style="flex:0 1 340px;min-width:0;[^"]*overflow-x:hidden/);
  assert.ok(captured.content.indexOf('engine3dView') < captured.content.indexOf('engine3dPanel'),
    'view before panel');
  assert.match(captured.content, /Build 20261226b/);
  assert.match(sandbox.modal.attrs.style, /width:min\(1180px,96vw\);max-width:96vw;max-height:94dvh;overflow:hidden/);
  // No grid tracks anywhere in the actual dialog path (stale CSS proof).
  assert.ok(!captured.content.includes('grid-template-columns'));
  // IFC dialog (model.js) uses the same inline flex, not bare .model-grid.
  assert.match(read('src/model.js'), /class="model-grid" style="display:flex;/);
  assert.ok(!read('src/model.js').includes('<div class="model-grid"><div id="modelView">'));
});

test('floor panel markup: stacked head, no flex-row overlap, build stamp', () => {
  const sheetObj = {
    id: 's1', w: 1040, h: 790, scale: 0.02, floorKey: 'ground', floorHeight: 3,
    floorDetect: { key: 'ground', label: 'Ground floor', confidence: 0.95, source: 'filename' },
    engine: { elements: [], model: [] },
  };
  const sandbox = engineSandbox(sheetObj, {});
  const html = sandbox.engineInspector();
  assert.match(html, /data-yqs-build="20261226b"/);
  assert.match(html, /class="engine-floor-head" style="display:block;min-width:0"/);
  assert.match(html, /<b style="display:block">Floor<\/b><span class="tiny muted" style="display:block;[^"]*">detected Ground floor 95% \(filename\) · 3D level 0\.0 m<\/span>/);
  assert.match(html, /class="engine-floor" style="display:grid;grid-template-columns:minmax\(0,1fr\) minmax\(0,104px\)/);
  assert.match(html, /Assign floor<select data-engine-floor style="display:block;width:100%/);
  // Only one Assign-floor panel exists in the whole app.
  const all = fs.readdirSync(path.join(root, 'src')).filter((f) => f.endsWith('.js'))
    .map((f) => read('src/' + f)).join('\n');
  assert.strictEqual((all.match(/data-engine-floor[ >]/g) || []).length, 1);
});

test('asset version bumped so stale index/assets cannot pair', () => {
  const html = read('index.html');
  const refs = [...html.matchAll(/(?:href|src)="((?:src|vendor)\/[^"]+)"/g)].map((m) => m[1]);
  assert.ok(refs.length >= 20);
  for (const r of refs) assert.match(r, /\?v=20261226b$/, 'stale version ' + r);
  assert.match(html, /dialog\.model-dialog \.model-grid\{display:flex!important;/);
});
