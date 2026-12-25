const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const q = (global.QS = require('../src/core.js'));
const files = require('../src/files.js');
const box = [
  [0, 0],
  [500, 0],
  [500, 400],
  [0, 400],
];
test('Calibrated length, area, volume and count', () => {
  assert.equal(q.measure('area', box, 0.02), 80);
  assert.equal(q.measure('area', box.toReversed(), 0.02), 80);
  assert.equal(q.measure('length', box, 0.02), 28);
  assert.equal(q.measure('volume', box, 0.02, 0.15), 12);
  assert.equal(q.measure('count', [[1, 2]], 0), 1);
});
test('Concave footprints and intersecting edges', () => {
  const l = [
    [0, 0],
    [5, 0],
    [5, 4],
    [2, 4],
    [2, 7],
    [0, 7],
  ];
  assert.equal(q.polygon(l), 26);
  assert.equal(q.intersects(l), false);
  assert.equal(
    q.intersects([
      [0, 0],
      [3, 3],
      [0, 3],
      [3, 0],
    ]),
    true,
  );
});
test('Signed quantities use the scale of each sheet and the linked rate', () => {
  const p = q.sample(),
    g = p.groups[0];
  p.sheets[1].scale = 0.01;
  g.marks = [
    { p: box, sheet: p.sheets[0].id },
    { p: box, sheet: p.sheets[1].id, subtract: true },
  ];
  p.rates[0].rate = 20;
  assert.equal(q.lines(p)[0].amount, 1200);
  g.link = null;
  g.rate = 10;
  assert.equal(q.lines(p)[0].amount, 600);
});
test('Unit rates compound overhead and profit on direct cost', () => {
  assert.equal(
    q.buildRate({ material: 800, labour: 100, plant: 80, other: 20, overhead: 10, profit: 10 }),
    1210,
  );
});
test('Tax follows markup with two-decimal money totals', () => {
  assert.deepEqual(q.totals([{ amount: 150.35 }], 10, 5), {
    base: 150.35,
    fee: 15.04,
    vat: 8.27,
    total: 173.66,
  });
});
test('Revisions use stable row IDs', () => {
  const a = [
      { id: '1', rate: 20, amount: 20 },
      { id: '2', amount: 5 },
    ],
    b = [
      { id: '1', rate: 5, amount: 5 },
      { id: '3', amount: 19 },
    ];
  assert.deepEqual(
    q.diff(a, b).map((r) => [r.status, r.delta]),
    [
      ['Changed', -15],
      ['Removed', -5],
      ['Added', 19],
    ],
  );
});
test('Quoted schedule, escaped CSV and practice estimate', () => {
  const rows = files.readTable(fs.readFileSync('examples/schedule.csv', 'utf8'));
  assert.equal(q.totals(rows.slice(1).map((r) => ({ amount: r[2] * r[4] }))).total, 359296.5);
  assert.deepEqual(files.readTable('Name,Unit\n"Brick, \"\"red\"\"",m³')[1], ['Brick, "red"', 'm³']);
  assert.ok(files.csv([['=2+3']]).includes("'=2+3"));
  assert.equal(files.readTable('Descr\tQty\nWall\t90')[1][1], '90');
});
test('IFC reads explicit volume sets only when compatible units are defined', () => {
  const file = fs.readFileSync('examples/studio.ifc', 'utf8');
  assert.deepEqual(
    files.ifc(file).map((x) => [x.qty, x.count]),
    [
      [12, 1],
      [24.777, 8],
    ],
  );
  assert.equal(files.ifc(file.replace('CUBIC_METRE', 'UNSUPPORTED')).length, 0);
});
test('Project round-trip and rejection of invalid scales, sources and links', () => {
  const p = q.sample();
  assert.deepEqual(q.validate(JSON.parse(JSON.stringify(p))), p);
  p.sheets[0].scale = 0;
  assert.throws(() => q.validate(p));
  p.sheets[0].scale = 0.02;
  p.groups[0].link = 'missing';
  assert.throws(() => q.validate(p));
  const x = q.sample();
  x.sheets[0].demo = null;
  x.sheets[0].src = 'https://example.org/test.png';
  assert.throws(() => q.validate(x));
});
