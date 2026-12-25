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
