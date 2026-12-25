// Regression: Generate 3D / Auto-detect buttons did nothing.
// Root cause: app.js action() splits the key on ':' so 'engine:generate'
// gives a === 'engine', but the router checked a.startsWith('engine:'),
// which never matches — every engine:* button was silently dropped.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

test('app.js routes engine:* button keys to engineAction', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'src/app.js'), 'utf8');
  assert.ok(!app.includes("a.startsWith('engine:')"), 'dead engine: prefix check is back');
  assert.ok(/a === 'engineOpen' \|\| a === 'engine'/.test(app), 'engine router missing');
});

function load() {
  const calls = [];
  const wallPair = (a, b, off) => [
    { closed: false, p: [a, b] },
    { closed: false, p: [[a[0] + off[0], a[1] + off[1]], [b[0] + off[0], b[1] + off[1]]] },
  ];
  const sandbox = {
    console,
    document: { addEventListener() {} },
    window: { addEventListener() {} },
    matchMedia: () => ({ matches: false }),
    modal: { open: false, classList: { add() {}, remove() {} }, addEventListener() {}, close() {} },
    project: { sheets: [], groups: [], levels: ['Ground floor'], floor: 0 },
    page: 'takeoff',
    drawer: '',
    traceMode: false,
    scalePx: 1,
    colors: ['#000'],
    notify: (t) => calls.push(['notify', t]),
    render: () => calls.push(['render']),
    save: () => calls.push(['save']),
    change: (fn) => fn(),
    dialog: (title) => calls.push(['dialog', title]),
    importDrawing: () => calls.push(['import']),
    btn: () => '',
    ico: () => '',
    e: (x) => String(x),
    fmt: (x) => String(x),
    quantityText: (x) => String(x),
    arrows: () => '',
    separation: '',
    labelSvg: () => '',
    id: () => 'id1',
    $: () => null,
    _sheet: {
      id: 's1', name: 'GF plan', code: 'A-101', w: 800, h: 650, scale: 0.02,
      floorKey: 'ground', floorHeight: 3, floor: 0,
      labels: [{ x: 230, y: 200, text: 'LIVING' }, { x: 350, y: 400, text: 'D1' }],
      vectors: [
        ...wallPair([100, 100], [600, 100], [0, 12]),
        ...wallPair([100, 500], [600, 500], [0, -12]),
        ...wallPair([100, 100], [100, 500], [12, 0]),
        ...wallPair([600, 100], [600, 500], [-12, 0]),
        { closed: true, p: [[112, 112], [350, 112], [350, 300], [112, 300]] },
      ],
    },
  };
  sandbox.sheet = () => sandbox._sheet;
  sandbox.project.sheets = [sandbox._sheet];
  vm.createContext(sandbox);
  vm.runInContext(
    fs.readFileSync(path.join(__dirname, '..', 'src/engine3d.js'), 'utf8'),
    sandbox,
    { filename: 'src/engine3d.js' },
  );
  return { sandbox, calls };
}

test('Auto-detect button traces the imported 2D vectors', async () => {
  const { sandbox, calls } = load();
  await sandbox.engineAction('engine:detect');
  const els = sandbox._sheet.engine.elements;
  assert.ok(els.length >= 5, 'traced ' + els.length);
  assert.ok(els.some((x) => x.kind === 'wall'));
  assert.ok(calls.some((c) => c[0] === 'notify' && /traced/.test(c[1])));
});

test('Generate 3D button builds the model and opens the editor', async () => {
  const { sandbox, calls } = load();
  await sandbox.engineAction('engine:detect');
  await sandbox.engineAction('engine:generate');
  const model = sandbox._sheet.engine.model;
  assert.ok(model.length >= 5, 'model ' + model.length);
  assert.ok(model.some((m) => m.kind === 'wall' && m.height === 3));
  assert.ok(calls.some((c) => c[0] === 'dialog' && /3D model/.test(c[1])));
});

test('Generate 3D before any trace auto-traces first, then generates', async () => {
  const { sandbox } = load();
  assert.strictEqual(sandbox._sheet.engine, undefined);
  await sandbox.engineAction('engine:generate');
  assert.ok(sandbox._sheet.engine.elements.length >= 5);
  assert.ok(sandbox._sheet.engine.model.length >= 5);
});
