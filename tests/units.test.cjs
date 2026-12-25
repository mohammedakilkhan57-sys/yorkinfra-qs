const test = require('node:test');
const assert = require('node:assert/strict');
const U = require('../src/units.js');
const E = require('../src/estimate.js');
const Q = require('../src/core.js');
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' vs ' + b);
test('inches, feet and fractional architectural input', () => {
  for (const v of ['10′-6″', '10 ft 6 in', '10.5', '10\'-6"']) near(U.parse(v, 'arch'), 3.2004);
  near(U.parse('10\' 6 1/2"', 'arch'), 3.2131);
  near(U.parse('-.75', 'in'), -0.01905);
  near(U.parse('3200.4', 'mm'), 3.2004);
  assert.equal(U.fieldValue(3.2004, 'm', 'arch'), '10′-6″');
  assert.equal(U.architectural(1.999999999), '2′-0″');
  assert.ok(Number.isNaN(U.parse('2\'-15"', 'arch')));
});
test('dimensional conversions and prices stay inverse', () => {
  for (const [key] of U.choices)
    for (const u of ['m', 'm²', 'm³', 'mm', 'ft', 'kg', 'No.', 'm²·month']) {
      const factor = U.multiplier(u, key),
        q = 1.12457;
      near(q * factor * (123.81 / factor), q * 123.81);
      // Input display is rounded; stored value keeps full precision and
      // untouched fields are never written back, so only display error.
      // ft-in shows 0.01in = 0.254mm steps, so mm display error up to ~0.13mm.
      assert.ok(Math.abs(U.fromField(U.fieldValue(q, u, key), u, key) - q) < (u === 'mm' ? 0.15 : Math.max(1e-3, q * 0.01)), u + '/' + key);
    }
  near(U.multiplier('m²', 'mm'), 1e6);
  near(U.multiplier('m³', 'ft'), 1 / 0.3048 ** 3);
  assert.equal(U.label('m²', 'arch'), 'ft²');
});
test('ratio considers sheet size, drawing units and aspect', () => {
  const s = { w: 4200, h: 2970 };
  near(U.paperScale(s, 420, 297, '1:50'), 0.005);
  near(U.paperScale(s, 420, 297, '2:250'), 0.0125);
  near(U.check(10.3, 10).percent, 3);
  assert.throws(() => U.paperScale(s, 297, 420, '1:100'));
  for (const r of ['0:100', '1:0', 'abc', '1::100']) assert.throws(() => U.ratio(r));
});
test('arc, perimeter, solid, wall and custom formulas', () => {
  const rect = [
    [0, 0],
    [10, 0],
    [10, 6],
    [0, 6],
  ];
  near(E.one({ method: 'perimeter', type: 'area' }, rect, 0.5), 16);
  near(
    E.arc([
      [0, 0],
      [1, 1],
      [2, 0],
    ]).length,
    Math.PI,
  );
  near(E.one({ method: 'solid', type: 'count', len: 3, width: 2, height: 0.75 }, [[1, 1]], 0), 4.5);
  near(E.one({ method: 'wallVolume', type: 'length', height: 3, thick: 0.2 }, rect.slice(0, 2), 1), 6);
  near(E.evaluate('((L * H) - A) * 2', { L: 10, H: 3, A: 2.1 }), 55.8);
  for (const bad of ['1/0', 'A;', 'alert()', 'x.y', '3+', '2.5.4'])
    assert.throws(() => E.evaluate(bad, {}));
});
test('opening deductions follow corrected counts and preserve gross quantities', () => {
  const door = {
    id: 'd',
    width: 1,
    height: 2,
    unit: 'No.',
    floor: 1,
    type: 'count',
    rate: 0,
    marks: [{ p: [[0, 0]], sheet: 's' }],
  };
  const wall = {
    id: 'w',
    floor: 1,
    type: 'length',
    rate: 200,
    unit: 'm³',
    height: 3,
    thick: 0.2,
    method: 'wallVolume',
    openings: ['d'],
    marks: [
      {
        p: [
          [0, 0],
          [10, 0],
        ],
        sheet: 's',
      },
    ],
  };
  const job = { measureUnit: 'ft', rates: [], groups: [door, wall], sheets: [{ scale: 1, id: 's' }] };
  const line = () => Q.lines(job)[1];
  near(line().gross, 6);
  near(line().deduction, 0.4);
  near(line().qty, 5.6);
  near(line().amount, 1120);
  door.marks.push({ p: [[2, 1]], sheet: 's' });
  near(line().qty, 5.2);
  near(line().face.net, 26);
  door.floor = 0;
  near(line().qty, 6);
});
