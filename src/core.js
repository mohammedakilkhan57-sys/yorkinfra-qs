// All drawing geometry remains in source pixels. A scale is metres per pixel.
const QS = (() => {
  const estimator = typeof Estimate === 'undefined' ? require('./estimate.js') : Estimate;
  const units = { area: 'm²', length: 'm', volume: 'm³', count: 'No.' };
  const colors = [
    '#008e81',
    '#8761d5',
    '#d7830a',
    '#2876d6',
    '#d55757',
    '#ce4590',
    '#61768f',
    '#549127',
  ];
  const id = () =>
    globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
  const round = (x, d = 2) => Math.round((x + Number.EPSILON) * 10 ** d) / 10 ** d;
  const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  function polygon(p) {
    return (
      Math.abs(
        p.reduce((s, [x, y], i) => {
          const [a, b] = p[(i + 1) % p.length];
          return s + x * b - y * a;
        }, 0),
      ) / 2
    );
  }
  function intersects(p) {
    const side = ([x, y], [u, v], [h, k]) => (u - x) * (k - y) - (v - y) * (h - x);
    for (let i = 0; i < p.length; i++)
      for (let j = i + 2; j < p.length; j++) {
        if (i === 0 && j === p.length - 1) continue;
        const a = p[i],
          b = p[i + 1],
          c = p[j],
          d = p[(j + 1) % p.length];
        const on = (a, b, c) =>
          side(a, b, c) === 0 &&
          c.every((x, k) => x >= Math.min(a[k], b[k]) && x <= Math.max(a[k], b[k]));
        if (
          on(a, b, c) ||
          on(a, b, d) ||
          on(c, d, a) ||
          on(c, d, b) ||
          (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0)
        )
          return true;
      }
    return false;
  }
  function measure(kind, p, s, depth = 1) {
    if (kind === 'count') return 1;
    if (kind === 'length') return p.slice(1).reduce((sum, b, i) => sum + distance(p[i], b), 0) * s;
    return polygon(p) * s * s * (kind === 'volume' ? depth : 1);
  }
  function quantity(project, g, m) {
    const sheet = project.sheets.find((s) => s.id === m.sheet);
    return (m.subtract ? -1 : 1) * estimator.one(g, m.p, sheet.scale);
  }
  function lines(project) {
    const rates = new Map(project.rates.map((r) => [r.id, r]));
    return project.groups.map((g) => {
      const details = estimator.breakdown(project, g),
        qty = details.qty;
      const rate = rates.get(g.link)?.rate ?? g.rate;
      return {
        id: g.id,
        ...details,
        code: g.code,
        name: g.name,
        unit: g.unit,
        qty,
        rate,
        amount: round(qty * rate),
        type: g.type,
        source: g.source || '',
      };
    });
  }
  function buildRate(b) {
    const base = +b.material + +b.labour + +b.plant + +b.other;
    return round(base * (1 + b.overhead / 100) * (1 + b.profit / 100));
  }
  function totals(rows, markup = 0, tax = 0) {
    const base = round(rows.reduce((acc, r) => acc + r.amount, 0)),
      fee = round((base * markup) / 100),
      vat = round(((base + fee) * tax) / 100);
    return { base, fee, vat, total: round(base + fee + vat) };
  }
  function diff(prev, next) {
    const a = new Map(prev.map((r) => [r.id, r])),
      b = new Map(next.map((r) => [r.id, r]));
    return Array.from(new Set([...a.keys(), ...b.keys()])).map((id) => {
      const old = a.get(id),
        cur = b.get(id);
      const status = !old
        ? 'Added'
        : !cur
          ? 'Removed'
          : ['name', 'qty', 'unit', 'code', 'rate'].some((k) => cur[k] !== old[k])
            ? 'Changed'
            : 'Unchanged';
      return { id, old, cur, status, delta: round((cur?.amount || 0) - (old?.amount || 0)) };
    });
  }
  function blank(name = 'New project', currency = 'INR') {
    return {
      version: 1,
      id: id(),
      name,
      currency,
      markup: 0,
      tax: 0,
      sheets: [],
      groups: [],
      rates: [],
      history: [],
    };
  }
  function sample() {
    const o = blank('Jubilee Hills Villa');
    o.sheets = [
      { name: 'Ground floor plan', code: 'A-101' },
      { name: 'First floor plan', code: 'A-102' },
    ].map((v, i) => ({ ...v, id: id(), demo: i + 1, w: 1040, h: 790, scale: 0.02 }));
    const rect = (name, x, y, w, h) => ({
      name,
      p: [
        [x, y],
        [x + w, y],
        [x + w, y + h],
        [x, y + h],
      ],
    });
    function group(code, name, type, rate, marks, depth = 0.15) {
      const link = id(),
        unit = units[type];
      o.rates.push({ id: link, name, code, unit, rate });
      o.groups.push({
        id: id(),
        name,
        code,
        unit,
        type,
        link,
        rate,
        depth,
        color: colors[o.groups.length],
        marks: marks.map((m) => ({ ...m, id: id(), sheet: o.sheets[0].id })),
      });
    }
    group('FL-01', 'Porcelain tiling', 'area', 1250, [
      rect('Living room', 118, 418, 244, 232),
      rect('Dining room', 370, 418, 286, 232),
      rect('Kitchen', 370, 102, 286, 212),
    ]);
    group('FL-02', 'Timber flooring', 'area', 2150, [
      rect('Bedroom 01', 118, 102, 244, 212),
      rect('Bedroom 02', 664, 102, 258, 212),
    ]);
    group('FL-03', 'Anti-skid tiling', 'area', 980, [
      rect('Bathroom', 118, 322, 175, 88),
      rect('Utility', 751, 322, 171, 88),
    ]);
    group(
      'DR-01',
      'Timber doors',
      'count',
      8500,
      [
        [331, 318],
        [695, 318],
        [297, 365],
        [747, 365],
        [696, 414],
        [510, 656],
      ].map((p, i) => ({ p: [p], name: 'Door ' + (i + 1) })),
    );
    group('FN-01', 'Wall skirting', 'length', 160, [
      {
        name: 'Study perimeter',
        p: [
          [730, 418],
          [922, 418],
          [922, 650],
          [664, 650],
          [664, 418],
          [673, 418],
        ],
      },
    ]);
    group('ST-01', 'RCC slab M25', 'volume', 7500, []);
    o.rates.push(
      ...[
        ['FN-02', 'Internal plaster', 'm²', 310],
        ['EW-01', 'Earth excavation', 'm³', 350],
        ['ST-02', 'Fe500 reinforcement', 'kg', 75],
        ['MS-01', 'Brick masonry', 'm³', 6500],
      ].map(([code, name, unit, rate]) => ({ id: id(), code, name, unit, rate })),
    );
    return o;
  }
  const str = (x) => typeof x === 'string' && x.length < 1024;
  const num = (x) => Number.isFinite(x) && x >= 0 && x < 1e12;
  function validate(o) {
    const check = (c) => {
      if (!c) throw Error('Invalid or unsupported York QS project file.');
    };
    check(
      o?.version === 1 &&
        str(o.id) &&
        str(o.name) &&
        ['INR', 'SAR', 'AED', 'USD', 'GBP', 'EUR', 'AUD', 'CAD'].includes(o.currency) &&
        num(o.tax) &&
        num(o.markup),
    );
    const ids = new Set();
    const checkId = (r) => {
      check(str(r.id) && /^[a-zA-Z0-9-]+$/.test(r.id) && !ids.has(r.id));
      ids.add(r.id);
    };
    const row = (r) => {
      check(str(r.code) && str(r.name) && str(r.unit) && num(r.rate));
    };
    for (const k of ['sheets', 'groups', 'rates', 'history']) check(Array.isArray(o[k]));
    for (const s of o.sheets) {
      checkId(s);
      check(str(s.name) && str(s.code) && num(s.scale) && num(s.w) && s.w > 0 && num(s.h) && s.h > 0);
      check(
        [1, 2].includes(s.demo) || /^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/.test(s.src),
      );
    }
    for (const r of o.rates) {
      checkId(r);
      row(r);
      if (r.parts)
        check(
          ['material', 'labour', 'plant', 'other', 'overhead', 'profit'].every((k) => num(r.parts[k])) &&
            buildRate(r.parts) === r.rate,
        );
    }
    for (const g of o.groups) {
      checkId(g);
      row(g);
      check(!g.link || o.rates.some((r) => r.id === g.link && r.unit === g.unit));
      check(/^#[0-9a-f]{6}$/i.test(g.color) && Array.isArray(g.marks));
      if (g.type === 'manual') {
        check(num(g.qty) && !g.marks.length);
        continue;
      }
      check(
        Object.hasOwn(units, g.type) &&
          (g.method ? estimator.types[g.method] === g.type : g.unit === units[g.type]) &&
          (g.type !== 'volume' || (num(g.depth) && g.depth > 0)),
      );
      for (const m of g.marks) {
        checkId(m);
        const s = o.sheets.find((x) => x.id === m.sheet);
        check(
          s &&
            str(m.name) &&
            (s.scale > 0 || s.resetScale === true || g.type === 'count') &&
            Array.isArray(m.p),
        );
        check(g.type === 'count' ? m.p.length === 1 : m.p.length >= (g.type === 'length' ? 2 : 3));
        check(
          m.p.every(
            (p) =>
              Array.isArray(p) && p.length === 2 && num(p[0]) && num(p[1]) && p[0] <= s.w && p[1] <= s.h,
          ),
        );
      }
    }
    for (const h of o.history) {
      checkId(h);
      check(
        str(h.name) &&
          str(h.time) &&
          Number.isFinite(Date.parse(h.time)) &&
          num(h.tax) &&
          num(h.markup) &&
          Array.isArray(h.rows),
      );
      for (const r of h.rows) {
        row(r);
        check(str(r.id) && Number.isFinite(r.qty) && Number.isFinite(r.amount));
      }
    }
    return o;
  }
  return {
    units,
    colors,
    id,
    round,
    distance,
    polygon,
    intersects,
    measure,
    quantity,
    lines,
    buildRate,
    totals,
    diff,
    blank,
    sample,
    validate,
  };
})();
if (typeof module !== 'undefined') module.exports = QS;
