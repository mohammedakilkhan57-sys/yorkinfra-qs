// Regression: the Measure button must actually start measuring.
// Previously cadTake only switched mode and set tool='select', so clicking
// the drawing did nothing; and Measure on an uncalibrated sheet diverted to
// calibration and never resumed measuring afterwards.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function load() {
  const calls = [];
  const sandbox = {
    console,
    document: { addEventListener() {} },
    window: { addEventListener() {} },
    units: { area: 'm²', length: 'm', volume: 'm³', count: 'nr' },
    QS: { measure: () => 1, distance: () => 1, intersects: () => false },
    Estimate: { arc: () => null, one: () => 1 },
    tools: { area: ['', 'Area'], length: ['', 'Length'] },
    notify: (t) => calls.push(['notify', t]),
    importDrawing: () => calls.push(['import']),
    groupEditor: (g, kind) => calls.push(['groupEditor', kind]),
    scaleMenu: () => calls.push(['scaleMenu']),
    render: () => calls.push(['render']),
    // mutable app state, mirroring ui.js globals
    tool: 'select',
    draft: [],
    pointer: null,
    markId: null,
    subtract: false,
    drawer: '',
    hideAll: false,
    groupId: null,
    _sheet: { id: 's1', code: 'A-101', scale: 0.02, w: 1000, h: 800 },
    _group: { id: 'g1', type: 'area', hidden: false, marks: [] },
  };
  sandbox.sheet = () => sandbox._sheet;
  sandbox.group = () => sandbox._group;
  sandbox.listGroups = () => (sandbox._group ? [sandbox._group] : []);
  vm.createContext(sandbox);
  for (const f of ['src/drawing.js', 'src/trace.js'])
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), sandbox, {
      filename: f,
    });
  sandbox.get=(expr)=>vm.runInContext(expr,sandbox);
  return { sandbox, calls };
}

test('Measure button (cadTake) starts the group measure tool', () => {
  const { sandbox } = load();
  sandbox.traceAction('cadTake');
  assert.strictEqual(sandbox.tool, 'area');
  assert.strictEqual(sandbox.get('traceMode'), false);
});

test('Measure with no group opens group editor for area', () => {
  const { sandbox, calls } = load();
  sandbox._group = null;
  sandbox.traceAction('cadTake');
  assert.deepStrictEqual(calls.filter((c) => c[0] === 'groupEditor'), [['groupEditor', 'area']]);
});

test('Measure with no drawing prompts import instead of doing nothing', () => {
  const { sandbox, calls } = load();
  sandbox._sheet = null;
  sandbox.traceAction('cadTake');
  assert.ok(calls.some((c) => c[0] === 'import'));
  assert.ok(calls.some((c) => c[0] === 'notify'));
});

test('uncalibrated Measure calibrates first, then resumes measuring', () => {
  const { sandbox } = load();
  sandbox._sheet.scale = 0;
  sandbox.activate('area');
  assert.strictEqual(sandbox.tool, 'scale');
  assert.deepStrictEqual({ ...sandbox.get('pendingMeasure') }, { kind: 'area', negative: false });
  sandbox._sheet.scale = 0.02; // finishScale() applies the scale, then resumes
  assert.strictEqual(sandbox.resumePendingMeasure(), true);
  assert.strictEqual(sandbox.tool, 'area');
  assert.strictEqual(sandbox.get('pendingMeasure'), null);
});
