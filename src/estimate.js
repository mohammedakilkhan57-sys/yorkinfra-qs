// Per-mark dimensions and arithmetic. Never execute user-provided code.
const Estimate = (() => {
  const types = {
    count: 'count',
    opening: 'count',
    solid: 'count',
    length: 'length',
    height: 'length',
    thickness: 'length',
    arc: 'length',
    wall: 'length',
    wallVolume: 'length',
    area: 'area',
    perimeter: 'area',
    volume: 'volume',
    customLength: 'length',
    customArea: 'area',
    customCount: 'count',
  };
  const methods = {
    count: 'Count',
    opening: 'Count × width × height',
    solid: 'Count × length × width × height',
    length: 'Length / polyline',
    height: 'Height',
    thickness: 'Thickness',
    arc: 'Curved length · 3 points',
    wall: 'Wall area · length × height',
    wallVolume: 'Wall volume · length × height × thickness',
    area: 'Area · polygon',
    perimeter: 'Perimeter · closed boundary',
    volume: 'Volume · area × depth',
    customLength: 'Custom formula · polyline',
    customArea: 'Custom formula · polygon',
    customCount: 'Custom formula · count',
  };
  const unit = {
    count: 'No.',
    opening: 'm²',
    solid: 'm³',
    length: 'm',
    height: 'm',
    thickness: 'm',
    arc: 'm',
    wall: 'm²',
    wallVolume: 'm³',
    area: 'm²',
    perimeter: 'm',
    volume: 'm³',
  };
  function evaluate(raw, vars) {
    const str = raw
      .toUpperCase()
      .replace(/[−]/g, '-')
      .replace(/[×]/g, '*')
      .replace(/[÷]/g, '/')
      .replace(/\s+/g, '');
    const tokens = str.match(/(?:\d+(?:\.\d*)?|\.\d+|[A-Z]+|[-+*/()])/g) || [];
    if (!tokens.length || tokens.length > 120 || tokens.join('') !== str)
      throw Error('Use numbers, dimension letters, parentheses and + − × ÷.');
    let i = 0;
    const atom = () => {
      const t = tokens[i++];
      if (t === '-') return -atom();
      if (t === '(') {
        const x = sum();
        if (tokens[i++] !== ')') throw Error('Check the parentheses.');
        return x;
      }
      if (Object.hasOwn(vars, t)) return vars[t];
      if (Number.isFinite(Number(t))) return +t;
      throw Error('Unknown formula term. Use L, W, H, T, N, P, A or V.');
    };
    const product = () => {
      let x = atom();
      while (['*', '/'].includes(tokens[i])) {
        const op = tokens[i++],
          y = atom();
        x = op === '*' ? x * y : x / y;
      }
      return x;
    };
    const sum = () => {
      let x = product();
      while (['+', '-'].includes(tokens[i])) {
        const op = tokens[i++],
          y = product();
        x += op === '+' ? y : -y;
      }
      return x;
    };
    const answer = sum();
    if (i !== tokens.length || !Number.isFinite(answer))
      throw Error('Check operators or division by zero.');
    return answer;
  }
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const walk = (p) => p.slice(1).reduce((n, b, i) => n + dist(p[i], b), 0);
  function arc(p) {
    if (p.length !== 3) return null;
    const [[x, y], [u, v], [a, b]] = p;
    const d = 2 * (x * (v - b) + u * (b - y) + a * (y - v));
    if (Math.abs(d) < 1e-9) return null;
    const r = x * x + y * y,
      s = u * u + v * v,
      t = a * a + b * b;
    const cx = (r * (v - b) + s * (b - y) + t * (y - v)) / d,
      cy = (r * (a - u) + s * (x - a) + t * (u - x)) / d;
    const [start, mid, end] = p.map(([i, j]) => Math.atan2(j - cy, i - cx)),
      tau = Math.PI * 2;
    const turn = (k) => (k - start + tau) % tau;
    const ang = turn(end) - (turn(mid) > turn(end) ? tau : 0),
      radius = Math.hypot(cx - x, cy - y);
    return {
      length: Math.abs(ang) * radius,
      points: Array.from({ length: 97 }, (_, i) => [
        cx + radius * Math.cos(start + (ang * i) / 96),
        cy + radius * Math.sin(start + (ang * i) / 96),
      ]),
    };
  }
  function measures(g, p, k) {
    const poly = g.type === 'area' || g.type === 'volume',
      points = p.length;
    const run = (g.method === 'arc' ? (arc(p)?.length ?? walk(p)) : walk(p)) * k;
    const P = run + (poly && points >= 3 ? dist(p.at(-1), p[0]) * k : 0);
    const A =
      poly && points >= 3
        ? Math.abs(
            p.reduce((n, [x, y], i) => {
              const [a, b] = p[(i + 1) % points];
              return n + x * b - y * a;
            }, 0),
          ) *
          0.5 *
          k *
          k
        : 0;
    let width = g.width || 0,
      len = g.len || 0;
    if (poly && p.length === 4) {
      const [a, b, c, d] = p;
      const ab = dist(a, b),
        bc = dist(b, c);
      if (
        Math.abs(ab * bc * k * k - A) <= 1e-7 * Math.max(A, 1e-14) &&
        Math.abs(ab - dist(c, d)) + Math.abs(bc - dist(a, d)) < 1e-6 * (ab + bc)
      ) {
        len = Math.max(ab, bc) * k;
        width = Math.min(ab, bc) * k;
      }
    }
    const L = g.type === 'length' ? run : len,
      H = g.method === 'height' ? run : g.height || 0,
      T = g.method === 'thickness' ? run : g.type === 'volume' ? g.depth : g.thick || 0;
    return { L, W: width, H, T, A, P, N: 1, V: A * (T || 0) };
  }
  function one(g, p, k) {
    if (!k && g.type !== 'count') return 0;
    const vars = measures(g, p, k),
      { A, L, W, H, T, P, V } = vars;
    if (g.formula) {
      try {
        return evaluate(g.formula, vars);
      } catch {
        return NaN;
      }
    }
    return (
      { opening: W * H, solid: L * W * H, wall: L * H, wallVolume: L * H * T, perimeter: P }[g.method] ??
      { area: A, volume: V, length: L, count: 1 }[g.type]
    );
  }
  function breakdown(project, g) {
    if (g.type === 'manual') {
      const qty = g.qty,
        minus = g.calc
          ? g.calc.rows.reduce(
              (a, r) =>
                a +
                (r.deduct
                  ? (typeof Measures !== 'undefined' ? Measures : require('./quantities.js')).modes[
                      r.kind
                    ].fn(...r.values.map(Number))
                  : 0),
              0,
            )
          : 0;
      return {
        gross: qty + minus,
        deduction: minus,
        qty,
        totalCount: g.unit === 'No.' ? qty : undefined,
      };
    }
    let gross = 0,
      deduction = 0,
      totalCount = 0,
      run = 0,
      openingArea = 0,
      invalid = false,
      area = 0,
      width = 0;
    for (const m of g.marks) {
      const s = project.sheets.find((s) => s.id === m.sheet);
      const value = one(g, m.p, s.scale),
        d = measures(g, m.p, s.scale);
      if (!Number.isFinite(value) || value < 0) invalid = true;
      else if (m.subtract) deduction += value;
      else gross += value;
      totalCount += m.subtract ? -1 : 1;
      run += (m.subtract ? -1 : 1) * (g.method === 'perimeter' ? d.P : d.L);
      area += d.A;
      if (g.marks.length === 1) width = d.W;
    }
    if (
      g.openings?.length &&
      g.marks.length &&
      g.marks.every((m) => project.sheets.find((s) => s.id === m.sheet)?.scale)
    ) {
      for (const item of project.groups.filter(
        (x) =>
          g.openings.includes(x.id) && x.floor === g.floor && x.type === 'count' && x.width && x.height,
      )) {
        const n = item.marks.reduce((sum, m) => sum + (m.subtract ? -1 : 1), 0);
        openingArea += Math.max(0, n) * item.width * item.height;
      }
      openingArea *= g.faces || 1;
      deduction += openingArea * (g.unit === 'm³' ? g.thick || g.depth || 0 : 1);
    }
    if (
      g.type !== 'count' &&
      g.marks.some((m) => !project.sheets.find((s) => s.id === m.sheet)?.scale)
    ) {
      gross = 0;
      deduction = 0;
    }
    let qty = +(gross - deduction).toPrecision(15);
    const surfaceFactor = g.method === 'wallVolume' ? g.thick : g.unit === 'm²' ? 1 : 0;
    const face = surfaceFactor
      ? { gross: gross / surfaceFactor, deduction: deduction / surfaceFactor, net: qty / surfaceFactor }
      : null;
    if (g.legacyRound || !project.measureUnit) qty = Math.round((qty + Number.EPSILON) * 1000) / 1000;
    return { gross, deduction, qty, totalCount, run, width, area, openingArea, face, invalid };
  }
  return { evaluate, one, breakdown, arc, methods, types, unit, measures };
})();
if (typeof module !== 'undefined') module.exports = Estimate;
