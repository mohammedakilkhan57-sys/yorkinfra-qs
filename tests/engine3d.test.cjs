const test = require('node:test');
const assert = require('node:assert');
const Engine3D = require('../src/engine3d.js');

// 10m x 8m plan at scale 0.02 m/px => 500x400 px outer walls (paired faces),
// one closed room outline, D1/W1 tags and a room label.
function fixture(source = 'dxf') {
  const wallPair = (a, b, off) => [
    { closed: false, p: [a, b] },
    { closed: false, p: [[a[0] + off[0], a[1] + off[1]], [b[0] + off[0], b[1] + off[1]]] },
  ];
  const vectors = [
    ...wallPair([100, 100], [600, 100], [0, 12]),
    ...wallPair([100, 500], [600, 500], [0, -12]),
    ...wallPair([100, 100], [100, 500], [12, 0]),
    ...wallPair([600, 100], [600, 500], [-12, 0]),
    { closed: true, p: [[112, 112], [350, 112], [350, 300], [112, 300]] },
  ];
  const labels = [
    { x: 230, y: 200, text: 'LIVING' },
    { x: 350, y: 400, text: 'D1' },
    { x: 450, y: 100, text: 'W1' },
  ];
  return Engine3D.detect({ vectors, labels, w: 800, h: 650, source });
}

test('DXF detect: paired wall faces, named room, opening tags', () => {
  const els = fixture('dxf');
  const walls = els.filter((x) => x.kind === 'wall');
  const rooms = els.filter((x) => x.kind === 'room');
  const openings = els.filter((x) => x.kind === 'opening');
  assert.ok(walls.length >= 4, 'walls ' + walls.length);
  assert.ok(walls.every((x) => x.confidence > 0.8));
  assert.ok(walls.some((x) => x.thicknessPx === 12));
  assert.strictEqual(rooms[0].name, 'Living');
  assert.deepStrictEqual(openings.map((x) => x.name).sort(), ['D1', 'W1']);
  assert.strictEqual(openings.find((x) => x.name === 'W1').openingType, 'window');
  assert.ok(els.every((x) => x.status === 'pending' && x.verified === false));
});

test('quantities auto-calculate from scale; image candidates low confidence', () => {
  const els = fixture('dxf');
  const wall = els.find((x) => x.kind === 'wall' && x.thicknessPx === 12);
  const q = Engine3D.quantities(wall, 0.02);
  assert.ok(q.length > 7 && q.length < 11, 'length ' + q.length);
  assert.ok(Math.abs(q.thickness - 0.24) < 0.01);
  assert.ok(q.volume > 0);
  const room = els.find((x) => x.kind === 'room');
  assert.ok(Math.abs(Engine3D.quantities(room, 0.02).area - 238 * 188 * 0.0004) < 0.01);
  const img = fixture('image');
  assert.ok(img.filter((x) => x.kind === 'wall').every((x) => x.confidence < 0.65));
  const sum = Engine3D.summary(els, 0.02);
  assert.ok(sum.wallLength > 30 && sum.floorArea > 10 && sum.openings === 2);
});

test('overlay editing ops: move, resize, rotate keep kind/status', () => {
  const [wall] = fixture().filter((x) => x.kind === 'wall');
  const moved = Engine3D.moveElement(wall, 10, -5);
  assert.strictEqual(moved.p[0][0], wall.p[0][0] + 10);
  const big = Engine3D.resizeElement(wall, 1.1);
  assert.ok(Engine3D.lengthPx(big) > Engine3D.lengthPx(wall));
  const rot = Engine3D.rotateElement(wall, 90);
  assert.ok(Math.abs(Engine3D.lengthPx(rot) - Engine3D.lengthPx(wall)) < 1e-6);
});

test('generate 3D from 2D + Revit-style Modify ops', () => {
  const els = fixture().map((x) => ({ ...x, status: 'accepted', verified: true }));
  const model = Engine3D.generateModel(els, 0.02);
  assert.ok(model.some((m) => m.kind === 'wall' && m.height === 3));
  assert.ok(model.some((m) => m.kind === 'floor' && m.name === 'Living'));
  assert.ok(model.some((m) => m.kind === 'door'));
  assert.ok(model.some((m) => m.kind === 'window' && m.z === 0.9));
  assert.ok(model.some((m) => m.kind === 'slab'));
  const wall = model.find((m) => m.kind === 'wall');
  assert.ok(Engine3D.modelQty(wall) > 0);
  assert.strictEqual(Engine3D.modify.move(wall, 1, 2).x, wall.x + 1);
  assert.strictEqual(Engine3D.modify.rotate(wall, 15).angle, (wall.angle + 15) % 360);
  assert.strictEqual(Engine3D.modify.resize(wall, { height: 3.3 }).height, 3.3);
  assert.notStrictEqual(Engine3D.modify.copy(wall).id, wall.id);
  assert.ok(Number.isFinite(Engine3D.modify.mirror(wall, wall.x).x));
  // rejected elements never generate
  const none = Engine3D.generateModel(els.map((x) => ({ ...x, status: 'rejected' })), 0.02);
  assert.strictEqual(none.length, 0);
});

test('floor detection: filename, abbreviations, sheet text, uncertain asks', () => {
  const d = (input) => Engine3D.detectFloor(input);
  assert.strictEqual(d({ name: 'GF plan' }).key, 'ground');
  assert.strictEqual(d({ name: 'A-102 First Floor Plan' }).key, 'first');
  assert.strictEqual(d({ name: 'FF layout' }).key, 'first');
  assert.strictEqual(d({ name: '2nd floor' }).key, 'second');
  assert.strictEqual(d({ name: 'Basement parking' }).key, 'basement');
  assert.strictEqual(d({ name: 'Roof Plan' }).key, 'roof');
  assert.strictEqual(d({ name: 'plan', labels: [{ text: 'FIRST FLOOR PLAN' }] }).key, 'first');
  assert.strictEqual(d({ name: 'plan', labels: [{ text: 'GROUND FLOOR PLAN' }] }).uncertain, false);
  // Uncertain -> caller must ask user to select.
  assert.strictEqual(d({ name: 'plan' }).uncertain, true);
  assert.strictEqual(d({ name: 'plan' }).key, null);
  assert.strictEqual(d({ name: 'house_SF' }).uncertain, true); // SF weak / sq-ft ambiguity
  assert.strictEqual(d({ name: '1500 SF villa' }).uncertain, true);
  assert.strictEqual(d({ name: 'GF and FF' }).uncertain, true); // conflict
});

test('floor assignment stacks 3D elevation and BOQ groups per floor + total', () => {
  assert.strictEqual(Engine3D.floorElevation('basement'), -3);
  assert.strictEqual(Engine3D.floorElevation('ground'), 0);
  assert.strictEqual(Engine3D.floorElevation('first'), 3);
  assert.strictEqual(Engine3D.floorElevation('second', 3.3), 6.6);
  assert.strictEqual(Engine3D.floorElevation('roof'), 9);
  const els = fixture().map((x) => ({ ...x, status: 'accepted', verified: true }));
  const first = Engine3D.assignFloor(els, 'first');
  assert.ok(first.every((x) => x.floorKey === 'first' && x.level === 'First floor' && x.elevation === 3));
  const model = Engine3D.generateModel(first, 0.02);
  assert.ok(model.filter((m) => m.kind === 'wall').every((m) => m.z === 3 && m.floorKey === 'first'));
  assert.ok(model.find((m) => m.kind === 'door').z === 3);
  assert.ok(model.find((m) => m.kind === 'window').z === 3.9);
  assert.ok(model.find((m) => m.kind === 'slab').z === 2.85);
  const ground = Engine3D.assignFloor(els, 'ground');
  const boq = Engine3D.boqByFloor([
    { floorKey: 'ground', scale: 0.02, elements: ground },
    { floorKey: 'first', scale: 0.02, elements: first },
    { floorKey: 'second', scale: 0.02, elements: els.map((x) => ({ ...x, status: 'pending' })) },
  ]);
  assert.deepStrictEqual(boq.floors.map((r) => r.key), ['ground', 'first', 'second']);
  assert.ok(boq.floors[0].wallVolume > 0 && boq.floors[0].floorArea > 0 && boq.floors[0].openings === 2);
  assert.strictEqual(boq.floors[2].wallVolume, 0); // pending never counts
  assert.ok(Math.abs(boq.total.wallVolume - 2 * boq.floors[0].wallVolume) < 1e-9);
  assert.strictEqual(boq.total.openings, 4);
});

test('auto-trace clutter: collinear fragments merge, tiny lines filtered', () => {
  const vectors = [];
  // One long wall split into 40 collinear fragments (paired faces)
  for (let i = 0; i < 40; i++) {
    vectors.push({ closed: false, p: [[100 + i * 12, 100], [112 + i * 12, 100]] });
    vectors.push({ closed: false, p: [[100 + i * 12, 112], [112 + i * 12, 112]] });
  }
  // Text/dimension scribbles: many tiny segments
  for (let i = 0; i < 80; i++)
    vectors.push({ closed: false, p: [[150 + (i % 10) * 30, 200 + Math.floor(i / 10) * 20], [158 + (i % 10) * 30, 204 + Math.floor(i / 10) * 20]] });
  const els = Engine3D.detect({ vectors, labels: [], w: 800, h: 650, source: 'pdf' });
  const walls = els.filter((x) => x.kind === 'wall');
  assert.ok(walls.length <= 4, 'walls merged/filtered, got ' + walls.length);
  assert.ok(walls.some((x) => Engine3D.lengthPx(x) > 400), 'long merged wall kept');
  // Cleanup also fixes an already-saved cluttered trace (126 walls -> few)
  const saved = Array.from({ length: 126 }, (_, i) => ({
    id: 'w' + i, kind: 'wall', name: 'Wall ' + i, status: 'pending', source: 'pdf',
    confidence: 0.7, height: 3, thickness: 0.23,
    p: [[100 + (i % 42) * 11, 100], [111 + (i % 42) * 11, 100]],
  }));
  const cleaned = Engine3D.cleanup(saved, Math.hypot(800, 650));
  assert.ok(cleaned.filter((x) => x.kind === 'wall').length <= 3, 'saved clutter cleaned');
});
