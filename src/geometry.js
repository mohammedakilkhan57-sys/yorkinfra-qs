// Geometry stored in drawing pixels. Model-space coordinates use the lower-left
// corner of the sheet as origin. Export converts metres to millimetres.
const CAD = (() => {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]],
    add = (a, b) => [a[0] + b[0], a[1] + b[1]],
    mul = (a, n) => [a[0] * n, a[1] * n];
  const norm = (a) => Math.hypot(...a),
    dist = (a, b) => norm(sub(a, b)),
    dot = (a, b) => a[0] * b[0] + a[1] * b[1],
    cross = (a, b) => a[0] * b[1] - a[1] * b[0];
  const normal = (v) => [-v[1] / norm(v), v[0] / norm(v)];
  const pointOk = (v, s) =>
    Array.isArray(v) &&
    v.length === 2 &&
    v.every((x, i) => Number.isFinite(x) && x >= 0 && x <= (i ? s.h : s.w));
  const bounded = (v, s) => v.p.every((pt) => pointOk(pt, s));
  function validate(s) {
    if (
      !Array.isArray(s.vectors) ||
      !s.vectors.every(
        (v) =>
          v &&
          typeof v.closed === 'boolean' &&
          Array.isArray(v.p) &&
          v.p.length >= (v.closed ? 3 : 2) &&
          bounded(v, s),
      )
    )
      throw Error('Invalid drawing geometry.');
  }
  function path(pts, closed = false) {
    const p = pts.filter((pt, i) => i === 0 || dist(pt, pts[i - 1]) > 1e-6);
    if (p.length >= 3 && dist(p[0], p.at(-1)) < 1e-5) {
      p.pop();
      closed = true;
    }
    return p.length < (closed ? 3 : 2) ? null : { p, closed };
  }
  const segments = (v) =>
    (v.closed ? v.p : v.p.slice(1)).map((_, i) => [v.p[i], v.p[(i + 1) % v.p.length]]);
  function projection(a, b, p) {
    const v = sub(b, a);
    return dot(sub(p, a), v) / (dot(v, v) || 1);
  }
  function near(a, b, p) {
    return add(a, mul(sub(b, a), Math.max(0, Math.min(1, projection(a, b, p)))));
  }
  function intersect(a, b, c, d) {
    const u = sub(b, a),
      v = sub(d, c),
      w = sub(c, a),
      det = cross(u, v);
    if (Math.abs(det) < 1e-9) return;
    const t = cross(w, v) / det,
      j = cross(w, u) / det;
    return { t, j, p: add(a, mul(u, t)) };
  }
  function snap(paths, p, tol, skip = -1) {
    let best,
      delta = tol,
      links = [];
    const offer = (point, label) => {
      const d = dist(p, point);
      if (d <= delta) {
        delta = d;
        best = { point, label };
      }
    };
    paths.forEach((v, i) => {
      if (i === skip) return;
      for (const a of v.p) offer(a, 'Endpoint');
      for (const [a, b] of segments(v)) {
        offer(mul(add(a, b), 0.5), 'Midpoint');
        if (links.length < 30 && dist(near(a, b, p), p) <= tol) links.push([a, b]);
      }
    });
    for (let i = 0; i < links.length; i++)
      for (let j = i + 1; j < links.length; j++) {
        const x = intersect(...links[i], ...links[j]);
        if (x && x.t >= 0 && x.t <= 1 && x.j >= 0 && x.j <= 1) offer(x.p, 'Intersection');
      }
    return best;
  }
  function transform(v, kind, a, b, value) {
    const f = (pt) => {
      const [x, y] = sub(pt, a),
        ang = (-value * Math.PI) / 180,
        s = Math.sin(ang),
        c = Math.cos(ang);
      if (kind === 'rotate') return add(a, [c * x - s * y, s * x + c * y]);
      if (kind === 'scale') return add(a, mul([x, y], value));
      if (kind === 'mirror') return sub(mul(add(a, mul(sub(b, a), projection(a, b, pt))), 2), pt);
      return add(pt, sub(b, a));
    };
    return { ...v, p: v.p.map(f) };
  }
  function offset(v, d, point) {
    const lines = segments(v);
    const [a, b] = [...lines].sort(
      ([a, b], [c, h]) => dist(point, near(a, b, point)) - dist(point, near(c, h, point)),
    )[0];
    const side = cross(sub(b, a), sub(point, a)) >= 0 ? 1 : -1;
    const edges = lines.map(([a, b]) => {
      const u = mul(normal(sub(b, a)), side * d);
      return [add(a, u), add(b, u)];
    });
    const p = v.p.map((p, i) => {
      if (!v.closed && !i) return edges[0][0];
      if (!v.closed && i === v.p.length - 1) return edges.at(-1)[1];
      return intersect(...edges.at(i - 1), ...edges[i])?.p || edges[i][0];
    });
    if (
      p.some((pt) => !pt.every(Number.isFinite)) ||
      segments({ p, closed: v.closed }).some(
        ([x, y], i) => dot(sub(y, x), sub(lines[i][1], lines[i][0])) <= 0,
      )
    )
      throw Error('Offset too large for this shape.');
    return { p, closed: v.closed };
  }
  // Trim/extend a straight line to the boundary closest to the picked end.
  function cut(v, boundary, point, extend) {
    if (v.p.length !== 2 || v.closed)
      throw Error('Select a single straight line. Use X to explode a path first.');
    const [a, b] = dist(point, v.p[0]) <= dist(point, v.p[1]) ? v.p : [v.p[1], v.p[0]];
    const hits = segments(boundary)
      .map((edge) => intersect(a, b, ...edge))
      .filter(
        (x) =>
          x &&
          x.j >= -1e-7 &&
          x.j <= 1.0000001 &&
          (extend ? x.t < -1e-7 : x.t > 1e-7 && x.t < 0.9999999),
      );
    hits.sort((a, b) => Math.abs(a.t) - Math.abs(b.t));
    if (!hits.length) throw Error('No suitable intersection. Check the boundary and the picked end.');
    return { p: [hits[0].p, b], closed: false };
  }
  // Join two selected paths only. Snap small gaps at scanned line endpoints.
  function join(first, second, tolerance) {
    if (first.closed || second.closed) throw Error('Choose two open lines or polylines.');
    const [a, b] = [first.p, [...first.p].reverse()]
      .flatMap((x) => [second.p, [...second.p].reverse()].map((y) => [x, y]))
      .sort(([x, y], [w, z]) => dist(x.at(-1), y[0]) - dist(w.at(-1), z[0]))[0];
    const meet = (prev, end, start, next) => {
      if (dist(end, start) > tolerance)
        throw Error('Endpoints are too far apart. Move a grip closer or zoom out.');
      const hit = intersect(prev, end, start, next);
      return hit && dist(hit.p, end) <= tolerance && dist(hit.p, start) <= tolerance
        ? hit.p
        : mul(add(end, start), 0.5);
    };
    const pts = [...a.slice(0, -1), meet(a.at(-2), a.at(-1), b[0], b[1]), ...b.slice(1)];
    const close = pts.length >= 4 && dist(pts[0], pts.at(-1)) <= tolerance;
    if (close) {
      pts[0] = meet(pts.at(-2), pts.at(-1), pts[0], pts[1]);
      pts.pop();
    }
    return path(pts, close);
  }
  function sketch(kind, points) {
    const [a, b] = points;
    if (!b) return null;
    if (kind === 'rectangle') return path([a, [b[0], a[1]], b, [a[0], b[1]]], true);
    if (kind === 'circle') {
      const r = dist(a, b);
      return path(
        Array.from({ length: 96 }, (_, i) =>
          add(a, mul([Math.cos((i * Math.PI) / 48), Math.sin((i * Math.PI) / 48)], r)),
        ),
        true,
      );
    }
    return path(points);
  }
  function raster(data, w, h, lim, minimum) {
    // Consolidate runs from adjacent scan lines to a single centreline. This is
    // deliberately conservative on small details such as lettering.
    const lines = [];
    for (const vertical of [false, true]) {
      let prev = [];
      const push = (r) => {
        const y = (r.y0 + r.y) / 2;
        if (r.x1 - r.x0 < minimum || r.y - r.y0 > (r.x1 - r.x0) * 0.55) return;
        const a = [r.x0, y],
          b = [r.x1, y];
        lines.push({ p: vertical ? [a.reverse(), b.reverse()] : [a, b], closed: false });
      };
      const W = vertical ? h : w,
        H = vertical ? w : h;
      for (let y = 0; y < H; y++) {
        const runs = [];
        let start = -1;
        for (let x = 0; x <= W; x++) {
          const i = 4 * (vertical ? x * w + y : y * w + x);
          if (
            x < W &&
            data[i + 3] > 80 &&
            data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114 < lim
          ) {
            if (start < 0) start = x;
            continue;
          }
          if (start >= 0 && x - start >= minimum) {
            const same = prev.find(
              (r) => !r.used && Math.abs(r.x0 - start) <= 3 && Math.abs(r.x1 - (x - 1)) <= 3,
            );
            if (same) same.used = true;
            runs.push({ x0: start, x1: x - 1, y, y0: same?.y0 ?? y });
          }
          start = -1;
        }
        for (const r of prev) if (!r.used) push(r);
        prev = runs;
      }
      prev.forEach(push);
    }
    return lines;
  }
  // Read the paths emitted by the PDF.js version vendored with this repository.
  async function pdfPaths(page, viewport, lib) {
    const { fnArray, argsArray } = await page.getOperatorList();
    const O = lib.OPS,
      paths = [],
      saved = [];
    let matrix = new DOMMatrix(viewport.transform),
      points = [],
      total = 0;
    const flush = (closed) => {
      let v = path(points, closed);
      points = [];
      if (
        !v ||
        v.p.length > 1600 ||
        v.p.some(
          (p) =>
            p[0] < -0.1 || p[0] > viewport.width + 0.1 || p[1] < -0.1 || p[1] > viewport.height + 0.1,
        )
      )
        return;
      v.p = v.p.map((p) =>
        p.map((x, i) =>
          Math.min(Math.ceil(i ? viewport.height : viewport.width), Math.max(0, +x.toFixed(4))),
        ),
      );
      if (segments(v).reduce((n, [a, b]) => n + dist(a, b), 0) < 4) return;
      paths.push(v);
      total += v.p.length;
    };
    for (let i = 0; i < fnArray.length && total < 90000; i++) {
      const op = fnArray[i],
        args = argsArray[i];
      if (op === O.save || op === O.paintFormXObjectBegin) saved.push(matrix);
      if (op === O.restore || op === O.paintFormXObjectEnd) {
        matrix = saved.pop() || matrix;
        continue;
      }
      let trans = op === O.transform ? args : op === O.paintFormXObjectBegin ? args?.[0] : null;
      if (trans?.length === 6) matrix = matrix.multiply(new DOMMatrix(trans));
      if (op !== O.constructPath || args[0] === O.endPath) continue;
      const a = args[1]?.[0];
      if (!a?.length) continue;
      let j = 0;
      const get = () => {
        const pt = matrix.transformPoint({ x: a[j++], y: a[j++] });
        return [pt.x, pt.y];
      };
      while (j < a.length && total < 90000) {
        const k = a[j++];
        if (k === 0) {
          flush(false);
          points = [get()];
        } else if (k === 1) points.push(get());
        else if (k === 4) flush(true);
        else if (k === 2 || k === 3) {
          const start = points.at(-1),
            one = get(),
            two = get(),
            end = k === 2 ? get() : two;
          if (!start) continue;
          for (let step = 1; step <= 12; step++) {
            const t = step / 12,
              q = 1 - t;
            points.push(
              start.map((p, n) =>
                k === 2
                  ? q ** 3 * p + 3 * q * q * t * one[n] + 3 * q * t * t * two[n] + t ** 3 * end[n]
                  : q * q * p + 2 * t * q * one[n] + t * t * two[n],
              ),
            );
          }
        } else break;
      }
      flush([O.closeStroke, O.closeFillStroke, O.closeEOFillStroke, O.fill, O.eoFill].includes(args[0]));
    }
    return paths;
  }
  function dxf(s) {
    const mm = s.scale * 1000;
    const parts = [
      '0',
      'SECTION',
      2,
      'HEADER',
      9,
      '$ACADVER',
      1,
      'AC1015',
      9,
      '$INSUNITS',
      70,
      4,
      0,
      'ENDSEC',
      0,
      'SECTION',
      2,
      'ENTITIES',
    ];
    for (const v of s.vectors) {
      parts.push(
        0,
        'LWPOLYLINE',
        100,
        'AcDbEntity',
        8,
        'YORK_TRACE',
        100,
        'AcDbPolyline',
        90,
        v.p.length,
        70,
        v.closed ? 1 : 0,
      );
      for (const [x, y] of v.p) parts.push(10, (x * mm).toFixed(5), 20, ((s.h - y) * mm).toFixed(5));
    }
    return parts.concat(0, 'ENDSEC', 0, 'EOF', '').join('\r\n');
  }
  return {
    path,
    segments,
    join,
    snap,
    transform,
    offset,
    cut,
    raster,
    pdfPaths,
    sketch,
    dxf,
    dist,
    norm,
    sub,
    add,
    mul,
    bounded,
    validate,
  };
})();
if (typeof module !== 'undefined') module.exports = CAD;
