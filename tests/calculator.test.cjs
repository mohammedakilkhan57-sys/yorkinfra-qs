const test = require('node:test');
const assert = require('node:assert/strict');
const Q = require('../src/quantities.js');
const CAD = require('../src/geometry.js');
test('all 50 calculators have a working example for every supported unit and each method', () => {
  assert.equal(Q.sections.length, 5);
  assert.equal(Q.items.length, 50);
  for (const s of Q.sections.keys()) {
    assert.deepEqual(
      Q.items.filter((a) => a.section === s).map((a) => a.no),
      Array.from({ length: 10 }, (_, i) => s * 10 + i + 1),
    );
  }
  for (const { no, units } of Q.items) {
    assert.ok(units.length);
    for (const u of units) {
      const c = Q.sample(no, u);
      assert.ok(Q.isDraft(c));
      assert.equal(Q.result(c).issue, '', no + ' ' + u);
      for (const k of Q.allowed(no, u)) {
        c.rows = [Q.row(k, false, Q.modes[k].example)];
        assert.ok(Q.isDraft(c));
        assert.equal(Q.result(c).issue, '', no + ' ' + k);
        assert.ok(Q.result(c).qty > 0);
      }
    }
  }
});
test('sample quantities include deductions, thickness, rebar and a rate', () => {
  for (const [n, qty] of [
    [2, 60],
    [8, 12],
    [10, 961.98],
    [12, 11.592],
    [21, 84],
    [23, 20.2],
    [38, 40],
  ]) {
    assert.equal(Q.result(Q.sample(n)).qty, qty);
  }
  const c = Q.sample(12);
  c.rate = '6500';
  assert.equal(Q.result(c).amount, 75348);
  assert.ok(Math.abs(Q.result(c).rows[1] + 0.966) < 1e-10);
});
test('rejects incomplete, fractional counts, incompatible units and excessive deductions', () => {
  assert.ok(Q.result(Q.fresh(2)).issue);
  const c = Q.sample(25);
  c.rows[0].values[0] = '1.5';
  assert.ok(Q.result(c).issue);
  c.unit = 'm²';
  assert.equal(Q.isDraft(c), false);
  const r = Q.sample(1);
  r.rows.push(Q.row('area', true, [81]));
  assert.ok(Q.result(r).issue);
  r.rows.pop();
  r.rate = '-1';
  assert.ok(Q.result(r).issue);
});
const line = (...p) => CAD.path(p);
test('snapping, move, rotate, mirror, scale, offset and line cuts', () => {
  const a = line([0, 0], [10, 0]),
    b = line([3, 4], [3, -4]);
  assert.deepEqual(CAD.snap([a, b], [3.05, 0.1], 0.2).point, [3, 0]);
  assert.deepEqual(CAD.transform(a, 'move', [0, 0], [1, 2], 0).p, [
    [1, 2],
    [11, 2],
  ]);
  assert.deepEqual(CAD.transform(a, 'mirror', [2, 0], [2, 1], 0).p, [
    [4, 0],
    [-6, 0],
  ]);
  assert.deepEqual(CAD.transform(a, 'scale', [0, 0], null, 2).p[1], [20, 0]);
  assert.ok(CAD.dist(CAD.transform(a, 'rotate', [0, 0], null, 90).p[1], [0, -10]) < 1e-8);
  assert.deepEqual(CAD.offset(a, 2, [8, 4]).p, [
    [0, 2],
    [10, 2],
  ]);
  assert.deepEqual(CAD.cut(a, b, [0, 0], false).p, [
    [3, 0],
    [10, 0],
  ]);
  assert.deepEqual(CAD.cut(line([0, 0], [2, 0]), b, [2, 0], true).p, [
    [3, 0],
    [0, 0],
  ]);
  assert.throws(() => CAD.cut(a, b, [0, 0], true));
});
test('scan, join and export a scaled outline in millimetres', () => {
  const w = 110,
    h = 90,
    buf = new Uint8Array(w * h * 4).fill(255);
  for (let y = 5; y <= 85; y++)
    for (let x = 5; x <= 105; x++) {
      if (x === 5 || x === 105 || y === 5 || y === 85) buf.fill(0, 4 * (y * w + x), 4 * (y * w + x) + 3);
    }
  const vs = CAD.raster(buf, w, h, 160, 6);
  assert.equal(vs.length, 4);
  const joined = [vs[0], vs[2], vs[1], vs[3]].reduce((a, b) => CAD.join(a, b, 1));
  assert.ok(joined.closed);
  assert.equal(joined.p.length, 4);
  const sheet = { vectors: [joined], w, h, scale: 0.1 };
  CAD.validate(sheet);
  const dxf = CAD.dxf(sheet);
  assert.ok(dxf.includes('$INSUNITS\r\n70\r\n4'));
  assert.ok(dxf.includes('10500.00000'));
  assert.ok(dxf.includes('8500.00000'));
  assert.throws(() => CAD.join(vs[0], vs[1], 2));
  assert.throws(() => CAD.validate({ ...sheet, w: 45 }));
});
