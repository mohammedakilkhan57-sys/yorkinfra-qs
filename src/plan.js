// Original demonstration plan. 50 drawing units = 1 metre between finished faces.
function floorPlan(floor) {
  const upper = floor === 2;
  let svg = '';
  const add = (s) => (svg += s);
  const box = (x, y, w, h, fill = 'none', r = 0) =>
    '<rect x="' +
    x +
    '" y="' +
    y +
    '" width="' +
    w +
    '" height="' +
    h +
    '" rx="' +
    r +
    '" fill="' +
    fill +
    '"/>';
  const line = (d, w = 1) => '<path d="' + d + '" stroke-width="' + w + '"/>';
  const circle = (x, y, r, fill = 'white') =>
    '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + fill + '"/>';
  const txt = (x, y, t, size = 12, bold = 400) =>
    '<text x="' +
    x +
    '" y="' +
    y +
    '" fill="#47505a" font-family="Arial,sans-serif" font-size="' +
    size +
    '" font-weight="' +
    bold +
    '" text-anchor="middle" stroke="none">' +
    t +
    '</text>';
  const at = (x, y, s, angle = 0) =>
    '<g transform="translate(' + x + ' ' + y + ') rotate(' + angle + ')">' + s + '</g>';
  const tile = (n, x, y) => at(x, y, txt(0, 0, n, 13, 600));
  const wall = (x1, y1, w, h) => box(x1, y1, w, h, '#39404b');
  const win = (x, y, w, a = 0) =>
    at(
      x,
      y,
      box(0, -6, w, 12, 'white') + line('M0,-2H' + w + 'M0,2H' + w + 'M' + w / 2 + ',-6v12', 1.5),
      a,
    );
  const door = (x, y, a = 0, r = 46) =>
    at(
      x,
      y,
      box(0, -6, r, 12, 'white') +
        line('M0,0V-' + r + 'h2V0', 1.8) +
        line('M0,-' + r + 'A' + r + ',' + r + ' 0 0 1 ' + r + ',0'),
      a,
    );
  const plant = () =>
    circle(0, 0, 15) +
    Array.from({ length: 9 }, (_, i) =>
      at(0, 0, line('M0 0Q-11 -14 0 -22Q10 -14 0 0Z M0 0V-15'), i * 40),
    ).join('');
  const bed =
    box(0, 0, 108, 123, 'white', 2) +
    box(3, 2, 102, 117, 'white', 4) +
    box(10, 6, 39, 22, 'white', 4) +
    box(58, 6, 39, 22, 'white', 4) +
    line('M3 32H105 M3 44H105 M12 44L3 65 M3 115L13 119') +
    [-33, 112]
      .map((x) => box(x, 0, 29, 30) + circle(x + 14.5, 15, 8) + circle(x + 14.5, 15, 4))
      .join('');
  const chair = box(-13, -12, 26, 26, 'white', 5) + box(-13, -13, 26, 6, 'white', 3);
  const sofa =
    box(0, 0, 146, 52, 'white', 6) +
    box(0, 8, 10, 44, 'white', 4) +
    box(136, 8, 10, 44, 'white', 4) +
    [10, 52, 94].map((x) => box(x, 10, 42, 41, 'white', 4) + box(x, 1, 42, 12, 'white', 3)).join('');
  const wc =
    box(0, 0, 28, 10, 'white', 2) +
    '<ellipse cx="14" cy="26" rx="13" ry="17"/>' +
    box(5, 13, 18, 25, 'white', 9);
  const sink = box(0, 0, 41, 28, 'white', 4) + box(4, 4, 33, 20, 'white', 6) + circle(20, 13, 2);
  const dims = (x, y, values, rot = 0) => {
    let a = 0,
      d = '';
    for (const v of values) {
      d +=
        line('M' + a + ' -8V21 M' + (a - 4) + ' 5l8 -10 M' + a + ' 0h' + v) +
        txt(a + v / 2, -6, (v * 20).toLocaleString('en-US'), 13);
      a += v;
    }
    add(at(x, y, d + line('M' + a + ' -8V21 M' + (a - 4) + ' 5l8 -10'), rot));
  };
  add(
    '<rect width="1040" height="790" fill="white"/><g fill="none" stroke="#bdc4cc">' +
      box(13, 13, 1014, 764),
  );
  add('<g stroke="#d8dee2" stroke-dasharray="9 4 2 4">');
  for (const x of [112, 366, 660, 928]) add(line('M' + x + ' 62V700'));
  for (const y of [96, 318, 414, 656]) add(line('M78 ' + y + 'H968'));
  add('</g><g stroke="#919ba4">');
  dims(112, 45, [254, 294, 268]);
  dims(112, 696, [816]);
  dims(50, 656, [242, 96, 222], -90);
  dims(990, 96, [560], 90);
  [112, 366, 660, 928].forEach((x, i) => add(circle(x, 73, 12) + txt(x, 77, 'ABCD'[i], 13)));
  [96, 318, 414, 656].forEach((y, i) => add(circle(82, y, 12) + txt(82, y + 4, i + 1, 13)));
  add('</g><g fill="none" stroke="#39404b">');
  add(
    wall(106, 90, 828, 12) + wall(106, 650, 828, 12) + wall(106, 102, 12, 548) + wall(922, 102, 12, 548),
  );
  for (const x of [362, 656]) add(wall(x, 102, 8, 212) + wall(x, 418, 8, 232));
  for (const y of [314, 410]) add(wall(118, y, 252, 8) + wall(656, y, 266, 8));
  add(wall(293, 322, 8, 88) + wall(743, 322, 8, 88));
  for (const x of [190, 444, 738]) add(win(x, 96, 118));
  for (const x of [175, 742]) add(win(x, 656, 126));
  for (const x of [112, 928]) for (const y of [164, 344, 488]) add(win(x, y, y === 344 ? 44 : 86, 90));
  add(door(308, 318) + door(672, 318) + door(297, 388, -90) + door(747, 342, 90) + door(719, 414, 180));
  add(door(479, 656, 0, 62) + door(366, 493, 90, 60));
  add('</g><g stroke="#85929b" stroke-width="1.35" fill="none" stroke-linejoin="round">');
  add(at(121, 260, bed, -90) + at(919, 151, bed, 90) + at(331, 131, plant()) + at(694, 131, plant()));
  const closet = box(0, 0, 95, 26) + line('M0 0L48 26L95 0 M0 26L48 0L95 26 M48 0V26');
  add(at(152, 287, closet) + at(801, 287, closet));
  if (!upper) {
    add(
      box(371, 103, 284, 32) +
        box(371, 135, 32, 138) +
        at(473, 103, sink) +
        at(518, 103, sink) +
        box(568, 104, 51, 29),
    );
    for (let x of [581, 606]) for (let y of [111, 125]) add(circle(x, y, 5));
    add(
      box(605, 136, 49, 50) + line('M605 136l49 50M605 186l49 -50') + box(457, 250, 119, 35, 'white', 3),
    );
    for (let x of [478, 516, 554]) add(at(x, 298, chair, 180));
  } else {
    add(at(452, 108, sofa) + at(404, 274, plant()) + box(482, 251, 92, 40, 'white', 12));
  }
  add(
    at(151, 323, wc) +
      at(208, 323, sink) +
      at(846, 324, sink) +
      box(764, 324, 60, 54) +
      circle(794, 351, 21),
  );
  add(
    at(136, 621, sofa, -90) +
      at(327, 619, plant()) +
      box(331, 467, 24, 132) +
      box(337, 479, 9, 108) +
      box(198, 506, 41, 81, 'white', 6),
  );
  add(at(272, 615, chair, 180) + at(225, 615, chair, 180));
  for (let x of [460, 514, 568]) add(at(x, 458, chair) + at(x, 552, chair, 180));
  add(
    at(417, 505, chair, -90) +
      at(612, 505, chair, 90) +
      box(430, 465, 168, 79, 'white', 6) +
      at(624, 619, plant()),
  );
  if (upper) add(at(919, 497, bed, 90));
  else {
    add(
      box(681, 613, 128, 34) +
        box(719, 620, 52, 20) +
        box(728, 618, 34, 4) +
        at(746, 598, chair, 180) +
        at(886, 453, plant()),
    );
    for (const x of [831, 862, 893]) add(box(x, 619, 28, 30));
  }
  for (let i = 0; i < 13; i++) add(line('M' + (380 + 14 * i) + ' 325v79'));
  add(box(380, 325, 168, 79) + line('M380 364H548 M399 345H530V384H402l10 -5M402 384l10 5'));
  add(txt(602, 371, upper ? 'DOWN' : 'UP', 13, 700));
  const labels = upper
    ? ['BEDROOM 03', 'LOUNGE', 'BEDROOM 04', 'BATH', 'BATH', 'FAMILY ROOM', 'LOUNGE', 'BEDROOM 05']
    : ['BEDROOM 01', 'KITCHEN', 'BEDROOM 02', 'BATH', 'UTILITY', 'LIVING', 'DINING', 'STUDY'];
  [
    [300, 174],
    [524, 164],
    [724, 174],
    [215, 391],
    [870, 394],
    [282, 489],
    [515, 590],
    [789, 538],
  ].forEach(([x, y], i) => add(tile(labels[i], x, y)));
  add(
    '</g>' +
      line('M13 724H1027M621 724V777M798 724V777M922 724V777') +
      txt(173, 756, 'J U B I L E E   H I L L S   V I L L A', 16, 700) +
      txt(711, 756, upper ? 'FIRST FLOOR PLAN' : 'GROUND FLOOR PLAN', 13, 700) +
      txt(858, 756, 'DIM. IN MM', 12) +
      txt(977, 757, upper ? 'A-102' : 'A-101', 18, 700),
  );
  add(
    at(960, 57, '<path d="M0 -14L-8 11L0 6L8 11Z" fill="#39404b"/>' + txt(0, -17, 'N', 11, 700)) +
      '</g>',
  );
  return svg;
}
