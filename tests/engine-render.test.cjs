// Regression: Generate 3D dialog showed no model (Modify panel filled the
// modal, blank white, horizontal scroll); unit displays carried long
// decimals; floor panel text overlapped; raster wall read 16.54 m against
// the 16.32 m dimension.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const root = path.join(__dirname, '..');
const Engine3D = require('../src/engine3d.js');
const U = require('../src/units.js');

test('3D dialog CSS: fitted canvas left, panel right, no horizontal scroll', () => {
  const css = fs.readFileSync(path.join(root, 'src/engine3d.css'), 'utf8');
  assert.match(css, /grid-template-columns:\s*minmax\(0,\s*1\.7fr\)\s*minmax\(260px,\s*1fr\)/);
  assert.match(css, /#engine3dView canvas\s*\{[^}]*position:\s*absolute/);
  assert.match(css, /overflow-x:\s*hidden/);
  assert.match(css, /@media \(max-width: 820px\)/);
  // Floor panel: shrinkable tracks + wrapping head, labels cannot overlap.
  assert.match(css, /\.engine-floor\s*\{[^}]*minmax\(0,\s*1fr\)\s*minmax\(0,\s*104px\)/);
  assert.match(css, /\.engine-floor-head\s*\{[^}]*flex-wrap:\s*wrap/);
  const js = fs.readFileSync(path.join(root, 'src/engine3d.js'), 'utf8');
  assert.ok(!js.includes('width="900" height="620"'), 'fixed-size canvas is back');
  assert.ok(!js.includes('900 / rect.width'), 'stale pointer scale is back');
});

test('draw3D fits the whole model inside the canvas', () => {
  const pts = [];
  const ctx = {
    clearRect() {}, fillRect() {}, beginPath() {}, closePath() {},
    fill() {}, stroke() {}, fillText() {},
    moveTo(x, y) { pts.push([x, y]); },
    lineTo(x, y) { pts.push([x, y]); },
  };
  const canvas = { width: 760, height: 520, getContext: () => ctx };
  const sheetObj = {
    id: 's1', w: 1040, h: 790, scale: 0.02, floorKey: 'second', floorHeight: 3,
    engine: {
      elements: [],
      model: [
        { id: 'a', kind: 'slab', name: 'Slab', x: 8.28, y: 5.6, z: 5.85, length: 16.56, width: 11.2, height: 0.15, angle: 0 },
        { id: 'b', kind: 'wall', name: 'Wall 1', x: 8.28, y: 11.2, z: 6, length: 16.32, width: 0.24, height: 3, angle: 0 },
        { id: 'c', kind: 'wall', name: 'Wall 2', x: 0, y: 5.6, z: 6, length: 11.2, width: 0.24, height: 3, angle: 90 },
        { id: 'd', kind: 'door', name: 'D1', x: 4, y: 0, z: 6, length: 0.9, width: 0.1, height: 2.1, angle: 0 },
      ],
    },
  };
  const sandbox = {
    console,
    document: { addEventListener() {} },
    window: {},
    modal: { open: true, classList: { add() {}, remove() {} }, addEventListener() {} },
    project: { sheets: [sheetObj], groups: [], levels: ['Ground floor'], floor: 0 },
    page: 'takeoff', drawer: '', traceMode: false, scalePx: 1, colors: ['#000'],
    notify() {}, render() {}, save() {}, change: (fn) => fn(),
    dialog() {}, btn: () => '', ico: () => '', e: (x) => String(x),
    fmt: (x, d = 3) => Number(x).toFixed(d),
    quantityText: (x) => String(x), arrows: () => '', separation: '',
    labelSvg: () => '', id: () => 'id1',
    $: (sel) => (sel === '#engine3dCanvas' ? canvas : null),
    sheet: () => sheetObj,
  };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(root, 'src/engine3d.js'), 'utf8'), sandbox);
  sandbox.draw3D(sheetObj);
  assert.ok(pts.length > 20, 'model faces drawn: ' + pts.length);
  for (const [x, y] of pts) {
    assert.ok(Number.isFinite(x) && Number.isFinite(y), 'finite point');
    assert.ok(x >= -1 && x <= canvas.width + 1, 'x inside canvas: ' + x);
    assert.ok(y >= -1 && y <= canvas.height + 1, 'y inside canvas: ' + y);
  }
  // Model actually fills a good part of the view, not a speck / off-screen.
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  assert.ok(Math.max(...xs) - Math.min(...xs) > canvas.width * 0.5, 'model spans view width');
  assert.ok(Math.max(...ys) - Math.min(...ys) > canvas.height * 0.4, 'model spans view height');
});

test('unit conversion display decimals are rounded, inputs stay precise', () => {
  assert.strictEqual(U.rounded(857.8505), '857.85');
  assert.strictEqual(U.rounded(2545.4233), '2545.42');
  assert.strictEqual(U.rounded(11.5921), '11.592');
  assert.strictEqual(U.rounded(0.75464), '0.7546');
  assert.strictEqual(U.rounded(184.123456, 4), '184.1235');
  // Input fields show rounded values on unit switch (live retest:
  // raw decimals like 0.754593175853... were shown); the stored value
  // keeps full precision separately and untouched fields never write back.
  assert.strictEqual(U.fieldValue(0.23, 'm', 'ft'), '0.7546');
  assert.strictEqual(U.fieldValue(3.2004, 'm', 'mm'), '3200.4');
  assert.strictEqual(U.fieldValue(11.5921, 'm³', 'ft'), '409.37');
  assert.strictEqual(U.fieldValue(3.2131, 'm', 'arch'), '10\u2032-6.5\u2033');
  for (const key of ['m', 'ft', 'in', 'mm', 'cm', 'arch'])
    assert.ok(!/\.\d{7,}/.test(U.fieldValue(1.12457, 'm', key)), key + ' raw decimals');
  const q = 1.12457;
  assert.ok(Math.abs(U.fromField(U.fieldValue(q, 'm', 'ft'), 'm', 'ft') - q) < 1e-3);
  const display = fs.readFileSync(path.join(root, 'src/display.js'), 'utf8');
  assert.match(display, /Math\.abs\(n\) >= 100 \? 2 : Math\.abs\(n\) >= 1 \? 3 : 4/);
});

test('raster wall length is centreline: 16.54 m outer reads ~16.32 m', () => {
  // Sample villa outer wall: 827 px ink extent at 0.02 m/px = 16.54 m;
  // dimensioned centreline is 816 px = 16.32 m (one 0.24 m thickness less).
  const wall = {
    kind: 'wall', source: 'image', height: 3, thickness: 0.24,
    p: [[106, 96], [933, 96]],
  };
  const q = Engine3D.quantities(wall, 0.02);
  assert.ok(Math.abs(q.grossLength - 16.54) < 0.01, 'gross ' + q.grossLength);
  // 16.54 - 0.24 = 16.30, within 20 mm (1 raster px) of the 16.32 dimension.
  assert.ok(Math.abs(q.length - 16.32) < 0.03, 'centreline ' + q.length);
  assert.strictEqual(q.centreline, true);
  // Paired-face vector wall already on centreline: unchanged.
  const paired = { ...wall, source: 'dxf', thicknessPx: 12, p: [[112, 96], [928, 96]] };
  const qp = Engine3D.quantities(paired, 0.02);
  assert.ok(Math.abs(qp.length - 16.32) < 0.01 && !qp.centreline);
  // Manual wall placed by user: unchanged.
  const manual = { ...wall, source: 'manual' };
  assert.ok(Math.abs(Engine3D.quantities(manual, 0.02).length - 16.54) < 0.01);
  // Generated 3D wall uses the corrected length too.
  const model = Engine3D.generateModel([{ ...wall, status: 'accepted', name: 'Wall 1' }], 0.02);
  const m = model.find((x) => x.kind === 'wall');
  assert.ok(Math.abs(m.length - 16.32) < 0.03, 'model length ' + m.length);
});

test('live cache/layout: cache-busted assets, inline critical + dialog/floor layout', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  // Every local css/js carries a version query so a stale cached
  // engine3d.css/engine3d.js can never pair with fresh markup.
  const refs = [...html.matchAll(/(?:href|src)="((?:src|vendor)\/[^"]+)"/g)].map((m) => m[1]);
  assert.ok(refs.length >= 20, 'asset refs ' + refs.length);
  for (const r of refs) assert.match(r, /\?v=[\w-]+$/, 'unversioned asset ' + r);
  assert.ok(refs.some((r) => r.startsWith('src/engine3d.css?v=')), 'engine3d.css versioned');
  assert.ok(refs.some((r) => r.startsWith('src/engine3d.js?v=')), 'engine3d.js versioned');
  // Inline critical style in the document itself.
  assert.match(html, /id="yqs-critical"/);
  assert.match(html, /#engine3dView\{[^}]*height:clamp/);
  assert.match(html, /\.engine-floor\{[^}]*minmax\(0,1fr\) minmax\(0,104px\)/);
  // Dialog + floor markup carry inline layout (selector/cache-proof).
  const js = fs.readFileSync(path.join(root, 'src/engine3d.js'), 'utf8');
  assert.match(js, /modal\.style\.width = 'min\(1180px,96vw\)'/);
  assert.match(js, /class="model-grid" style="display:grid;grid-template-columns:minmax\(0,1\.7fr\) minmax\(260px,1fr\)/);
  assert.match(js, /id="engine3dView" style="position:relative;min-width:0;height:clamp/);
  assert.match(js, /id="engine3dPanel" style="min-width:0;[^"]*overflow-x:hidden/);
  assert.match(js, /position:absolute;inset:0;display:block;width:100%;height:100%/);
  assert.match(js, /class="engine-floor" style="display:grid;grid-template-columns:minmax\(0,1fr\) minmax\(0,104px\)/);
  assert.match(js, /data-engine-floor style="display:block;width:100%/);
  assert.match(js, /content\.style\.overflowX = 'hidden'/);
});
