// 3D engine: auto-detect/trace a 2D plan, review it on an editable overlay,
// then generate an editable Revit-style 3D model.
//
// Honesty rules (verify-first):
// - DXF/PDF vector geometry is exact linework, but calling a line a "wall"
//   is still an interpretation -> confidence + accept/reject per element.
// - PDF/DXF text gives room names and D/W opening tags only.
// - Raster images have no vectors: ink-run candidates are low confidence
//   and must be checked against the drawing before any quantity is used.
// - Nothing enters the BOQ until the user accepts elements and clicks
//   "Add accepted to BOQ". Quantities need a calibrated sheet scale.
const Engine3D = (() => {
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const polygonArea = (p) =>
    Math.abs(p.reduce((s, [x, y], i) => s + x * p[(i + 1) % p.length][1] - y * p[(i + 1) % p.length][0], 0)) / 2;
  const bbox = (p) => ({
    x0: Math.min(...p.map((v) => v[0])),
    y0: Math.min(...p.map((v) => v[1])),
    x1: Math.max(...p.map((v) => v[0])),
    y1: Math.max(...p.map((v) => v[1])),
  });
  const centroid = (p) => [
    p.reduce((s, v) => s + v[0], 0) / p.length,
    p.reduce((s, v) => s + v[1], 0) / p.length,
  ];
  let seq = 0;
  const nid = (p) => p + '-' + (++seq).toString(36) + Math.random().toString(36).slice(2, 7);
  const ROOM_WORDS =
    /\b(bed(room)?|living|dining|kitchen|bath(room)?|toilet|wc|study|lounge|hall|store|utility|balcony|terrace|pooja|office|room|garage|parking|stair|lift|lobby|pantry|wash|dress|foyer|verandah|sitout)\b/i;
  const tagOf = (text) =>
    String(text || '')
      .toUpperCase()
      .trim()
      .match(/^(?:D|W|V|SH|FD|SD|DW|DR|WIN)[\s-]*\d{1,4}[A-Z]?$/)?.[0]
      .replace(/[\s-]/g, '');

  function segmentsOf(vectors) {
    const out = [];
    for (const v of vectors || []) {
      if (!v || !Array.isArray(v.p) || v.p.length < 2) continue;
      const n = v.closed ? v.p.length : v.p.length - 1;
      for (let i = 0; i < n; i++) {
        const a = v.p[i],
          b = v.p[(i + 1) % v.p.length];
        if (a && b && dist(a, b) > 0) out.push({ a, b, closed: !!v.closed });
      }
    }
    return out;
  }

  // detect({vectors, labels, w, h, source}) -> candidate elements in sheet px.
  // source: 'dxf' | 'pdf' | 'image' (raster candidates) | 'trace'
  function detect(input = {}) {
    const { vectors = [], labels = [], w = 1000, h = 1000, source = 'pdf' } = input;
    const diag = Math.hypot(w, h) || 1;
    const baseConf = source === 'dxf' ? 0.9 : source === 'pdf' ? 0.75 : source === 'image' ? 0.45 : 0.65;
    let elements = [];
    const minSeg = Math.max(14, diag * 0.024);

    // Closed outlines -> rooms (large) / openings (small rectangles) / slab (huge)
    for (const v of vectors) {
      if (!v?.closed || v.p.length < 3) continue;
      const area = polygonArea(v.p),
        b = bbox(v.p),
        bw = b.x1 - b.x0,
        bh = b.y1 - b.y0;
      if (area < diag * diag * 0.00004 || bw < 6 || bh < 6) continue;
      const fill = area / Math.max(1, bw * bh);
      if (area > w * h * 0.42 && fill > 0.7) {
        elements.push(el('slab', 'Floor slab outline', v.p, baseConf - 0.1, source));
      } else if (area >= w * h * 0.004 && fill > 0.45) {
        elements.push(el('room', 'Room', v.p, baseConf - 0.15, source));
      } else if (bw < diag * 0.09 && bh < diag * 0.09 && fill > 0.6) {
        elements.push({
          ...el('opening', 'Opening?', [centroid(v.p)], baseConf - 0.25, source),
          widthPx: Math.max(bw, bh),
        });
      }
    }

    // Wall segments: pair parallel close lines (two faces of one wall) first.
    // Merge collinear fragments first (PDF linework splits walls), then filter.
    const rawSegs = mergeWalls(
      segmentsOf(vectors)
        .filter((s) => !s.closed && dist(s.a, s.b) >= 4)
        .map((s) => ({ kind: 'wall', status: 'pending', confidence: 0, p: [s.a, s.b] })),
      diag,
    ).map((x) => ({ a: x.p[0], b: x.p[1], closed: false }));
    const segs = rawSegs
      .filter((s) => dist(s.a, s.b) >= minSeg) // closed outlines already rooms/slab
      .sort((x, y) => dist(y.a, y.b) - dist(x.a, x.b))
      .slice(0, 1200);
    const used = new Set();
    const angle = (s) => Math.atan2(s.b[1] - s.a[1], s.b[0] - s.a[0]);
    const parallel = (x, y) => {
      let d = Math.abs(angle(x) - angle(y)) % Math.PI;
      if (d > Math.PI / 2) d = Math.PI - d;
      return d < 0.035;
    };
    const perpDist = (s, p) => {
      const L = dist(s.a, s.b) || 1;
      return Math.abs((s.b[0] - s.a[0]) * (s.a[1] - p[1]) - (s.a[0] - p[0]) * (s.b[1] - s.a[1])) / L;
    };
    const proj = (s, p) => {
      const vx = s.b[0] - s.a[0],
        vy = s.b[1] - s.a[1],
        L2 = vx * vx + vy * vy || 1;
      return ((p[0] - s.a[0]) * vx + (p[1] - s.a[1]) * vy) / L2;
    };
    for (let i = 0; i < segs.length; i++) {
      if (used.has(i)) continue;
      const s = segs[i];
      let partner = -1,
        partnerDist = 0;
      for (let j = i + 1; j < segs.length; j++) {
        if (used.has(j) || !parallel(s, segs[j])) continue;
        const d = perpDist(s, segs[j].a);
        if (d < 3 || d > diag * 0.02) continue;
        const t0 = proj(s, segs[j].a),
          t1 = proj(s, segs[j].b);
        const overlap = Math.min(1, Math.max(t0, t1)) - Math.max(0, Math.min(t0, t1));
        if (overlap > 0.55) {
          partner = j;
          partnerDist = d;
          break;
        }
      }
      used.add(i);
      if (partner >= 0) {
        used.add(partner);
        const o = segs[partner];
        const a = mid(s.a, proj(s, o.a) < proj(s, o.b) ? o.a : o.b);
        const b = mid(s.b, proj(s, o.a) < proj(s, o.b) ? o.b : o.a);
        elements.push({
          ...el('wall', 'Wall', [a, b], Math.min(0.97, baseConf + 0.05), source),
          thicknessPx: partnerDist,
        });
      } else if (dist(s.a, s.b) >= diag * 0.06) {
        elements.push(el('wall', 'Wall?', [s.a, s.b], baseConf - 0.2, source));
      }
      if (elements.length >= 320) break;
    }

    // Labels: room names name the nearest room / create a room candidate;
    // D/W tags become opening candidates.
    for (const t of labels || []) {
      const text = String(t.text || '').trim();
      if (!text || !Number.isFinite(t.x) || !Number.isFinite(t.y)) continue;
      const tag = tagOf(text);
      if (tag) {
        elements.push({
          ...el('opening', tag, [[t.x, t.y]], source === 'image' ? 0.4 : 0.8, source),
          tag,
          openingType: /^W|^WIN|^V/.test(tag) ? 'window' : 'door',
        });
      } else if (ROOM_WORDS.test(text) && text.length <= 40) {
        const near = elements
          .filter((x) => x.kind === 'room')
          .sort((x, y) => dist(centroid(x.p), [t.x, t.y]) - dist(centroid(y.p), [t.x, t.y]))[0];
        if (near && dist(centroid(near.p), [t.x, t.y]) < diag * 0.3 && near.name === 'Room') {
          near.name = titleCase(text);
          near.confidence = Math.min(0.97, near.confidence + 0.12);
        } else if (!near) {
          elements.push(el('room', titleCase(text), [[t.x, t.y]], 0.5, source));
        }
      }
    }
    // De-duplicate near-identical walls/openings, cap, number names.
    const kept = [];
    for (const x of elements.sort((a, b) => b.confidence - a.confidence)) {
      const c = centroid(x.p);
      if (
        kept.some(
          (k) =>
            k.kind === x.kind &&
            dist(centroid(k.p), c) < diag * 0.006 &&
            Math.abs(lengthPx(k) - lengthPx(x)) < diag * 0.01,
        )
      )
        continue;
      kept.push(x);
      if (kept.length >= 300) break;
    }
    const cleaned = cleanup(kept, diag);
    kept.length = 0;
    kept.push(...cleaned);
    const counts = {};
    for (const x of kept) {
      counts[x.kind] = (counts[x.kind] || 0) + 1;
      if (['Wall', 'Wall?', 'Room', 'Opening?'].includes(x.name))
        x.name = x.name.replace('?', '') + ' ' + counts[x.kind] + (x.confidence < 0.6 ? ' ?' : '');
    }
    return kept;
  }

  // Merge collinear/overlapping wall fragments (PDF/DXF linework splits one
  // wall into many segments) and drop tiny/text/dimension fragments.
  function mergeWalls(walls, diag) {
    const ang = (x) => Math.atan2(x.p[1][1] - x.p[0][1], x.p[1][0] - x.p[0][0]);
    const out = walls.map((x) => ({ ...x, p: x.p.map((v) => [...v]) }));
    let merged = true;
    while (merged) {
      merged = false;
      outer: for (let i = 0; i < out.length; i++) {
        for (let j = i + 1; j < out.length; j++) {
          const a = out[i], b = out[j];
          let da = Math.abs(ang(a) - ang(b)) % Math.PI;
          if (da > Math.PI / 2) da = Math.PI - da;
          if (da > 0.04) continue;
          const ux = Math.cos(ang(a)), uy = Math.sin(ang(a));
          const perp = (pt) => Math.abs(-(pt[0] - a.p[0][0]) * uy + (pt[1] - a.p[0][1]) * ux);
          if (Math.max(perp(b.p[0]), perp(b.p[1])) > Math.max(6, diag * 0.008)) continue;
          const proj = (pt) => (pt[0] - a.p[0][0]) * ux + (pt[1] - a.p[0][1]) * uy;
          const ia = [0, proj(a.p[1])], ib = [proj(b.p[0]), proj(b.p[1])];
          const lo = Math.min(...ia, ...ib), hi = Math.max(...ia, ...ib);
          const gap = Math.max(Math.min(...ia), Math.min(...ib)) - Math.min(Math.max(...ia), Math.max(...ib));
          if (gap > diag * 0.015) continue; // real opening gap: keep separate
          const off = (pt) => -(pt[0] - a.p[0][0]) * uy + (pt[1] - a.p[0][1]) * ux;
          const o = (off(a.p[0]) + off(a.p[1]) + off(b.p[0]) + off(b.p[1])) / 4;
          const at = (t) => [a.p[0][0] + ux * t - uy * o, a.p[0][1] + uy * t + ux * o];
          a.p = [at(lo), at(hi)];
          a.thicknessPx = Math.max(a.thicknessPx || 0, b.thicknessPx || 0) || undefined;
          a.confidence = Math.max(a.confidence, b.confidence);
          a.status = a.status === 'accepted' && b.status === 'accepted' ? 'accepted' : 'pending';
          a.verified = a.status === 'accepted';
          out.splice(j, 1);
          merged = true;
          break outer;
        }
      }
    }
    return out;
  }
  function cleanup(elements, diag) {
    const keep = (x) => x.status === 'accepted' || x.source === 'manual';
    let walls = (elements || []).filter((x) => x.kind === 'wall' && x.p.length >= 2);
    walls = walls.filter((x) => keep(x) || lengthPx(x) >= diag * 0.028);
    walls = mergeWalls(walls, diag)
      .sort((a, b) => lengthPx(b) - lengthPx(a))
      .slice(0, 64);
    const rest = (elements || []).filter((x) => x.kind !== 'wall');
    const rooms = rest.filter((x) => x.kind !== 'room' || keep(x) || lengthPx(x) >= diag * 0.05);
    return [...walls, ...rooms.filter((x) => x.kind !== 'wall')];
  }
  function el(kind, name, p, confidence, source) {
    return {
      id: nid(kind),
      kind,
      name,
      p: p.map((v) => [v[0], v[1]]),
      confidence: Math.max(0.05, Math.min(0.97, confidence)),
      source,
      status: 'pending', // pending | accepted | rejected
      verified: false,
      height: kind === 'wall' ? 3 : kind === 'opening' ? 2.1 : 0.15,
      thickness: 0.23,
      width: kind === 'opening' ? 0.9 : 0,
      sill: 0,
      material: kind === 'wall' ? 'Brick masonry' : kind === 'opening' ? 'Timber / aluminium' : 'RCC / floor finish',
      level: 'Ground',
    };
  }
  const titleCase = (t) => t.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
  function lengthPx(x) {
    if (x.p.length < 2) return x.widthPx || 0;
    let L = 0;
    const n = x.kind === 'room' || x.kind === 'slab' ? x.p.length : x.p.length - 1;
    for (let i = 0; i < n; i++) L += dist(x.p[i], x.p[(i + 1) % x.p.length]);
    return L;
  }
  // Quantities in metres given sheet scale (m per px). scale<=0 -> px only.
  function quantities(x, scale) {
    const s = scale > 0 ? scale : 0;
    const len = lengthPx(x) * s;
    const area = x.p.length >= 3 ? polygonArea(x.p) * s * s : 0;
    const thick = x.thicknessPx && s ? x.thicknessPx * s : x.thickness || 0.23;
    if (x.kind === 'wall') {
      // Raster (image) traces run ink-extent to ink-extent, i.e. outer corner
      // to outer corner. Centreline QS length deducts one wall thickness for
      // the two corner junctions (sample villa: 827px outer = 16.54 m at
      // 0.02 m/px, dimensioned centreline 816px = 16.32 m). Paired-face
      // vector walls already sit on the centreline, manual walls are placed
      // by the user — neither is adjusted.
      const centreline = x.source === 'image' && !x.thicknessPx && len > thick;
      const length = centreline ? len - thick : len;
      return {
        length, grossLength: len, centreline, thickness: thick,
        faceArea: length * x.height, volume: length * thick * x.height,
        unit: 'm³', qty: length * thick * x.height,
      };
    }
    if (x.kind === 'room' || x.kind === 'slab')
      return { perimeter: len, area, volume: area * (x.height || 0.15), unit: 'm²', qty: area };
    return {
      count: 1,
      width: x.widthPx && s ? x.widthPx * s : x.width || 0.9,
      area: (x.widthPx && s ? x.widthPx * s : x.width || 0.9) * x.height,
      unit: 'No.',
      qty: 1,
    };
  }
  function summary(elements, scale) {
    const live = elements.filter((x) => x.status !== 'rejected');
    const sum = (kind, f) => live.filter((x) => x.kind === kind).reduce((a, x) => a + f(quantities(x, scale)), 0);
    return {
      walls: live.filter((x) => x.kind === 'wall').length,
      rooms: live.filter((x) => x.kind === 'room').length,
      openings: live.filter((x) => x.kind === 'opening').length,
      accepted: elements.filter((x) => x.status === 'accepted').length,
      pending: elements.filter((x) => x.status === 'pending').length,
      wallLength: sum('wall', (q) => q.length),
      wallVolume: sum('wall', (q) => q.volume),
      floorArea: sum('room', (q) => q.area) + sum('slab', (q) => q.area),
      openingArea: sum('opening', (q) => q.area),
    };
  }
  // ---- 2D element editing (pure) ----
  const moveElement = (x, dx, dy) => ({ ...x, p: x.p.map(([a, b]) => [a + dx, b + dy]) });
  function resizeElement(x, factor) {
    const c = centroid(x.p);
    return {
      ...x,
      p: x.p.map(([a, b]) => [c[0] + (a - c[0]) * factor, c[1] + (b - c[1]) * factor]),
      widthPx: x.widthPx ? x.widthPx * factor : x.widthPx,
    };
  }
  function rotateElement(x, deg) {
    const c = centroid(x.p),
      r = (deg * Math.PI) / 180,
      cos = Math.cos(r),
      sin = Math.sin(r);
    return {
      ...x,
      p: x.p.map(([a, b]) => [c[0] + (a - c[0]) * cos - (b - c[1]) * sin, c[1] + (a - c[0]) * sin + (b - c[1]) * cos]),
    };
  }
  // ---- Generate editable 3D model (metres, plan coords x east / y north) ----
  function generateModel(elements, scale, opts = {}) {
    const s = scale > 0 ? scale : 0.02; // fallback labelled by caller
    const live = elements.filter((x) => x.status !== 'rejected');
    const elevOf = (x) => x.elevation ?? floorElevation(x.floorKey || opts.floorKey, x.floorHeight || opts.floorHeight);
    const pts = live.flatMap((x) => x.p);
    if (!pts.length) return [];
    const b = bbox(pts);
    const toM = ([x, y]) => [(x - b.x0) * s, (b.y1 - y) * s];
    const model = [];
    for (const x of live) {
      const q = quantities(x, s);
      if (x.kind === 'wall' && x.p.length >= 2) {
        const a = toM(x.p[0]),
          c = toM(x.p[x.p.length - 1]);
        model.push({
          id: nid('m3'), sourceId: x.id, kind: 'wall', name: x.name,
          x: (a[0] + c[0]) / 2, y: (a[1] + c[1]) / 2, z: elevOf(x), floorKey: x.floorKey, elevation: elevOf(x),
          length: Math.max(0.1, q.length || dist(a, c)), width: q.thickness, height: x.height || 3,
          angle: (Math.atan2(c[1] - a[1], c[0] - a[0]) * 180) / Math.PI,
          material: x.material, level: x.level, verified: !!x.verified, status: x.status,
        });
      } else if ((x.kind === 'room' || x.kind === 'slab') && x.p.length >= 3) {
        const poly = x.p.map(toM),
          bb = bbox(poly);
        model.push({
          id: nid('m3'), sourceId: x.id, kind: x.kind === 'slab' ? 'slab' : 'floor', name: x.name,
          x: (bb.x0 + bb.x1) / 2, y: (bb.y0 + bb.y1) / 2, z: elevOf(x), floorKey: x.floorKey, elevation: elevOf(x), poly,
          length: Math.max(0.1, bb.x1 - bb.x0), width: Math.max(0.1, bb.y1 - bb.y0),
          height: x.kind === 'slab' ? 0.15 : 0.05, angle: 0,
          material: x.material, level: x.level, verified: !!x.verified, status: x.status,
        });
      } else if (x.kind === 'opening') {
        const c = toM(x.p[0]);
        const isWin = x.openingType === 'window' || /^W/.test(x.name);
        model.push({
          id: nid('m3'), sourceId: x.id, kind: isWin ? 'window' : 'door', name: x.name,
          x: c[0], y: c[1], z: elevOf(x) + (isWin ? 0.9 : 0), floorKey: x.floorKey, elevation: elevOf(x),
          length: q.width || (isWin ? 1.2 : 0.9), width: 0.1, height: isWin ? 1.2 : x.height || 2.1,
          angle: x.angle || 0, material: x.material, level: x.level,
          verified: !!x.verified, status: x.status,
        });
      }
    }
    if (opts.slab !== false && !model.some((m) => m.kind === 'slab')) {
      const bb = bbox(model.flatMap((m) => m.poly || [[m.x, m.y]]));
      const fk = live[0]?.floorKey || opts.floorKey || 'ground';
      const elev = floorElevation(fk, opts.floorHeight);
      model.unshift({
        id: nid('m3'), kind: 'slab', name: (floorByKey(fk)?.label || 'Ground') + ' slab (auto)',
        x: (bb.x0 + bb.x1) / 2,
        y: (bb.y0 + bb.y1) / 2, z: elev - 0.15, floorKey: fk, elevation: elev,
        length: Math.max(0.1, bb.x1 - bb.x0),
        width: Math.max(0.1, bb.y1 - bb.y0), height: 0.15, angle: 0,
        material: 'RCC M25', level: floorByKey(fk)?.label || 'Ground', verified: false, status: 'pending',
      });
    }
    return model;
  }
  // Revit-style Modify operations on 3D elements (pure, return new object)
  const modify = {
    move: (m, dx, dy, dz = 0) => ({
      ...m, x: m.x + dx, y: m.y + dy, z: (m.z || 0) + dz,
      poly: m.poly?.map(([a, b]) => [a + dx, b + dy]),
    }),
    rotate: (m, deg) => ({ ...m, angle: ((m.angle || 0) + deg) % 360 }),
    resize: (m, patch) => ({
      ...m,
      length: Math.max(0.05, patch.length ?? m.length),
      width: Math.max(0.02, patch.width ?? m.width),
      height: Math.max(0.02, patch.height ?? m.height),
    }),
    mirror: (m, axisX = 0) => ({ ...m, x: 2 * axisX - m.x, angle: 180 - (m.angle || 0), poly: undefined }),
    copy: (m) => ({ ...m, id: nid('m3'), name: m.name + ' copy', x: m.x + 0.5, y: m.y + 0.5, poly: m.poly?.map(([a, b]) => [a + 0.5, b + 0.5]) }),
  };
  const modelQty = (m) =>
    m.kind === 'wall' ? m.length * m.width * m.height
    : m.kind === 'door' || m.kind === 'window' ? 1
    : m.length * m.width;
  // ---- Floor detection / assignment ----
  // Canonical stack. Elevation = storey * floorHeight (default 3 m).
  const FLOORS = [
    { key: 'basement', label: 'Basement', level: 'Basement', storey: -1 },
    { key: 'ground', label: 'Ground floor', level: 'G \u00b7 Ground floor', storey: 0 },
    { key: 'first', label: 'First floor', level: '1st floor', storey: 1 },
    { key: 'second', label: 'Second floor', level: '2nd floor', storey: 2 },
    { key: 'roof', label: 'Roof', level: 'Roof', storey: 3 },
  ];
  const floorByKey = (key) => FLOORS.find((f) => f.key === key) || null;
  const floorElevation = (key, floorHeight = 3) =>
    (floorByKey(key)?.storey ?? 0) * (floorHeight > 0 ? floorHeight : 3);
  // Patterns per floor; abbreviations need token boundaries so e.g. a
  // 1500 SF area note or a "W1" tag never reads as a floor.
  const FLOOR_PATTERNS = [
    ['basement', /\b(basement|cellar|bsmt|lower ground)\b/i, 0.95],
    ['basement', /(?:^|[\s_\-./(])B\s?-?1(?:$|[\s_\-./)])/i, 0.7],
    ['roof', /\b(roof plan|roof level|roof floor|terrace plan|terrace floor)\b/i, 0.95],
    ['roof', /(?:^|[\s_\-./(])RF(?:$|[\s_\-./)])/, 0.7],
    ['ground', /\b(ground floor|ground level|g\.?\s?floor|floor\s?0|level\s?0|l0)\b/i, 0.95],
    ['ground', /(?:^|[\s_\-./(])(GF|G\/F)(?:$|[\s_\-./)])/i, 0.85],
    ['first', /\b(first floor|1st floor|floor\s?1|level\s?1|l1)\b/i, 0.95],
    ['first', /(?:^|[\s_\-./(])(FF|F\/F)(?:$|[\s_\-./)])/i, 0.85],
    ['second', /\b(second floor|2nd floor|floor\s?2|level\s?2|l2)\b/i, 0.95],
    // SF = second floor only as a filename/title token, never after a number (sq ft).
    ['second', /(?:^|[\s_\-./(])SF(?:$|[\s_\-./)])/, 0.75],
  ];
  // detectFloor({name, code, labels:[{text}|string], texts:[]})
  // -> {key,label,confidence,source,evidence,uncertain,candidates}
  // Uncertain (no hit, weak hit, or conflicting floors) => caller must ask.
  function detectFloor(input = {}) {
    const fields = [
      ['filename', [input.name, input.code].filter(Boolean).join(' '), 1],
      ['sheet text', [...(input.labels || []).map((t) => t?.text ?? t), ...(input.texts || [])]
        .filter(Boolean).join(' \n '), 0.95],
    ];
    const hits = new Map();
    for (const [source, text, weight] of fields) {
      if (!text) continue;
      for (const [key, re, conf] of FLOOR_PATTERNS) {
        const m = String(text).match(re);
        if (!m) continue;
        const score = conf * weight;
        const prev = hits.get(key);
        if (!prev || score > prev.confidence)
          hits.set(key, { key, confidence: score, source, evidence: m[0].trim() });
      }
    }
    const candidates = [...hits.values()].sort((a, b) => b.confidence - a.confidence);
    const top = candidates[0];
    if (!top)
      return { key: null, label: '', confidence: 0, source: '', evidence: '', uncertain: true, candidates };
    const conflict = candidates[1] && candidates[1].confidence >= top.confidence - 0.15;
    return {
      ...top,
      label: floorByKey(top.key).label,
      uncertain: conflict || top.confidence < 0.8,
      candidates,
    };
  }
  // Stamp floor identity + stacked elevation onto traced elements.
  function assignFloor(elements, key, floorHeight = 3) {
    const f = floorByKey(key) || FLOORS[1];
    const elevation = floorElevation(f.key, floorHeight);
    return (elements || []).map((x) => ({
      ...x, floorKey: f.key, level: f.label, elevation, floorHeight,
    }));
  }
  // Accepted-element quantities grouped per floor, plus grand total.
  function boqByFloor(sheets) {
    const by = {};
    for (const sh of sheets || []) {
      const key = sh.floorKey || 'ground';
      const row = (by[key] ??= {
        key, label: floorByKey(key)?.label || key, elevation: floorElevation(key, sh.floorHeight),
        walls: 0, wallLength: 0, wallVolume: 0, floorArea: 0, openings: 0,
      });
      const sum = summary((sh.elements || []).filter((x) => x.status === 'accepted'), sh.scale || 0);
      row.walls += sum.walls; row.wallLength += sum.wallLength;
      row.wallVolume += sum.wallVolume; row.floorArea += sum.floorArea;
      row.openings += sum.openings;
    }
    const floors = FLOORS.map((f) => by[f.key]).filter(Boolean);
    const total = floors.reduce((t, r) => ({
      walls: t.walls + r.walls, wallLength: t.wallLength + r.wallLength,
      wallVolume: t.wallVolume + r.wallVolume, floorArea: t.floorArea + r.floorArea,
      openings: t.openings + r.openings,
    }), { walls: 0, wallLength: 0, wallVolume: 0, floorArea: 0, openings: 0 });
    return { floors, total };
  }
  return { detect, cleanup, mergeWalls, quantities, summary, lengthPx, polygonArea, bbox, centroid, moveElement, resizeElement, rotateElement, generateModel, modify, modelQty, tagOf, FLOORS, floorByKey, floorElevation, detectFloor, assignFloor, boqByFloor };
})();
if (typeof module !== 'undefined') module.exports = Engine3D;

// ============================ Browser UI ============================
let engineMode = false,
  engineLabels = false,
  engineSel = null,
  modelSel = null,
  modelView = { yaw: -0.7, pitch: 0.9, zoom: 1 };
const engineOf = (s) => (s.engine ??= { elements: [], model: [], source: '', detectedAt: '' });
const effScale = (s) => s?.scale || s?.nativeScale || 0;
const engineColors = { wall: '#d55757', room: '#008e81', opening: '#d7830a', slab: '#2876d6' };

// ---- Floor assignment (detect -> auto-assign, or ask the user) ----
const floorPromptQueue = [];
let floorPromptOpen = false;
function ensureFloorLevel(key) {
  const f = Engine3D.floorByKey(key) || Engine3D.FLOORS[1];
  let i = project.levels.findIndex((n) => n.toLowerCase() === f.level.toLowerCase());
  if (i < 0) i = project.levels.findIndex((n) => Engine3D.detectFloor({ name: n }).key === f.key);
  if (i < 0) { project.levels.push(f.level); i = project.levels.length - 1; } // append: never shift indices
  return i;
}
// Apply a floor to sheet + traced elements + 3D model + engine BOQ groups.
function applySheetFloor(s, key, floorHeight) {
  const f = Engine3D.floorByKey(key) || Engine3D.FLOORS[1];
  const h = floorHeight > 0 ? floorHeight : s.floorHeight || 3;
  const oldElev = Engine3D.floorElevation(s.floorKey || 'ground', s.floorHeight || 3);
  const elev = Engine3D.floorElevation(f.key, h);
  s.floorKey = f.key;
  s.floorHeight = h;
  s.floor = ensureFloorLevel(f.key);
  const eng = engineOf(s);
  eng.elements = Engine3D.assignFloor(eng.elements, f.key, h);
  for (const m of eng.model) {
    m.floorKey = f.key; m.level = f.label; m.elevation = elev;
    m.z = (m.z || 0) + (elev - oldElev);
  }
  for (const g of project.groups)
    if (g.engineSheet === s.id) { g.floor = s.floor; g.floorKey = f.key; }
  return f;
}
function floorSelectDialog(s, det) {
  floorPromptOpen = true;
  const guess = det.key || Engine3D.FLOORS[project.floor]?.key || 'ground';
  dialog(
    'Which floor is this drawing?',
    '<p class="muted">' + e(s.name || s.code || 'Imported sheet') +
      (det.key
        ? ' — floor looks like <b>' + e(det.label) + '</b> (' + Math.round(det.confidence * 100) +
          '% from ' + e(det.source) + ': \u201c' + e(det.evidence) + '\u201d) but it is not certain.'
        : ' — no floor found in the filename or sheet text.') +
      ' Select the floor so the 3D model stacks at the right level and BOQ groups go to that floor.</p>' +
      choose('Floor', 'floorKey', Engine3D.FLOORS.map((f) => [f.key, f.label + ' (level ' +
        (Engine3D.floorElevation(f.key) >= 0 ? '+' : '') + Engine3D.floorElevation(f.key).toFixed(1) + ' m)']), guess) +
      field('Floor height m (stacking)', 'floorHeight', s.floorHeight || 3, 'number'),
    (x) => {
      change(() => applySheetFloor(s, x.floorKey, +x.floorHeight || 3));
      notify('Assigned to ' + Engine3D.floorByKey(x.floorKey).label + ' — 3D level ' +
        Engine3D.floorElevation(x.floorKey, +x.floorHeight || 3).toFixed(1) + ' m, BOQ groups follow this floor.');
    },
    'Assign floor',
  );
  modal.addEventListener('close', () => {
    floorPromptOpen = false;
    const next = floorPromptQueue.shift();
    if (next) setTimeout(() => floorSelectDialog(next.s, next.det), 60);
  }, { once: true });
}
function assignDetectedFloor(s) {
  if (s.floorKey) return; // already assigned (editable in 3D Engine panel)
  const det = Engine3D.detectFloor({ name: s.name, code: s.code, labels: s.labels || [] });
  s.floorDetect = det;
  if (det.key && !det.uncertain) {
    applySheetFloor(s, det.key);
    save();
    notify('Floor detected: ' + det.label + ' (' + Math.round(det.confidence * 100) + '% from ' +
      det.source + ') — auto-assigned. Change it in 3D Engine if wrong.');
  } else if (floorPromptOpen || modal.open) {
    floorPromptQueue.push({ s, det });
    if (!floorPromptOpen)
      modal.addEventListener('close', () => {
        const next = floorPromptQueue.shift();
        if (next && !floorPromptOpen) setTimeout(() => floorSelectDialog(next.s, next.det), 60);
      }, { once: true });
  }
  else floorSelectDialog(s, det);
}
async function autoDetectSheet(s, opts = {}) {
  if (!s) return 0;
  assignDetectedFloor(s);
  if (s.engine?.elements?.length && !opts.force) {
    const before = s.engine.elements.length;
    s.engine.elements = Engine3D.cleanup(s.engine.elements, Math.hypot(s.w, s.h));
    if (s.engine.elements.length !== before) { save(); if (sheet() === s && page === 'takeoff') render(); }
    return s.engine.elements.length;
  }
  const source = s.original ? 'dxf' : s.pdf ? 'pdf' : 'image';
  let vectors = s.vectors?.length ? s.vectors : s.original || [];
  if (!vectors.length && (s.src || s.demo)) {
    try {
      vectors = await rasterCandidates(s);
    } catch (err) {
      console.error(err);
      notify('3D engine: could not read the drawing image for auto-trace — ' + err.message);
    }
  }
  if (!vectors.length && !(s.labels || []).length) {
    notify('3D engine: no linework found to auto-trace — import a DXF/PDF/image plan, or trace manually then Auto-detect.');
    return 0;
  }
  const elements = Engine3D.detect({ vectors, labels: s.labels || [], w: s.w, h: s.h, source });
  s.engine = { elements: Engine3D.assignFloor(elements, s.floorKey || 'ground', s.floorHeight || 3), model: s.engine?.model || [], source, detectedAt: new Date().toISOString() };
  save();
  if (sheet() === s && page === 'takeoff') render();
  notify(
    elements.length
      ? '3D engine traced ' + elements.length + ' candidate(s) from the 2D ' +
        (source === 'image' ? 'image (low confidence — verify each)' : source.toUpperCase()) +
        '. Open 3D Engine to accept/edit, then Generate 3D.'
      : '3D engine: linework found but nothing traced — check the drawing, or add walls/rooms manually in 3D Engine.',
  );
  return elements.length;
}
async function rasterCandidates(s) {
  const img = new Image();
  img.src = s.demo
    ? 'data:image/svg+xml;charset=utf-8,' +
      encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="' + s.w + '" height="' + s.h + '">' + floorPlan(s.demo) + '</svg>')
    : s.src;
  await img.decode();
  const factor = Math.min(1, 2000 / Math.max(s.w, s.h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(s.w * factor);
  canvas.height = Math.round(s.h * factor);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  return CAD.raster(pixels, canvas.width, canvas.height, 175, Math.max(14, canvas.width * 0.03)).map((v) => ({
    closed: false,
    p: v.p.map((p) => p.map((z, i) => z * (i ? s.h / canvas.height : s.w / canvas.width))),
  }));
}
function engineOverlay(s) {
  if (!engineMode || !s?.engine?.elements?.length) return '';
  return (
    '<g id="engine-overlay">' +
    s.engine.elements
      .filter((x) => x.status !== 'rejected')
      .map((x) => {
        const c = engineColors[x.kind] || '#333',
          sel = x.id === engineSel,
          dash = x.status === 'accepted' ? '' : ' stroke-dasharray="' + 7 / scalePx + ' ' + 5 / scalePx + '"';
        let shape = '';
        if (x.p.length >= 3)
          shape = '<polygon points="' + x.p.map((p) => p.join(',')).join(' ') + '" fill="' + c + '" fill-opacity="' + (sel ? 0.22 : 0.07) + '" stroke="' + c + '" stroke-width="' + (sel ? 3.4 : 2) / scalePx + '"' + dash + '/>';
        else if (x.p.length === 2)
          shape =
            '<line x1="' + x.p[0][0] + '" y1="' + x.p[0][1] + '" x2="' + x.p[1][0] + '" y2="' + x.p[1][1] +
            '" stroke="' + c + '" stroke-width="' + Math.min(x.thicknessPx || 0, 8 / scalePx) +
            '" stroke-opacity="0.3" stroke-linecap="round"' + dash + '/>' +
            '<line x1="' + x.p[0][0] + '" y1="' + x.p[0][1] + '" x2="' + x.p[1][0] + '" y2="' + x.p[1][1] +
            '" stroke="' + c + '" stroke-width="' + (sel ? 2.6 : 1.6) / scalePx + '"/>';
        else
          shape = '<circle cx="' + x.p[0][0] + '" cy="' + x.p[0][1] + '" r="' + (sel ? 13 : 10) / scalePx + '" fill="' + c + '" fill-opacity="0.85" stroke="white" stroke-width="' + 2 / scalePx + '"/>';
        const ctr = Engine3D.centroid(x.p);
        const handles = sel
          ? x.p.map((p, i) => '<circle data-engine-handle="' + i + '" cx="' + p[0] + '" cy="' + p[1] + '" r="' + 6 / scalePx + '" fill="white" stroke="' + c + '" stroke-width="' + 2.4 / scalePx + '" style="cursor:move"/>').join('')
          : '';
        return (
          '<g data-engine="' + x.id + '" style="cursor:move"><title>' + e(x.name) + ' ' +
          Math.round(x.confidence * 100) + '%</title>' + shape +
          (sel || engineLabels
            ? labelSvg(ctr[0], ctr[1] - 14 / scalePx, x.name + ' ' + Math.round(x.confidence * 100) + '%', c)
            : '') +
          handles + '</g>'
        );
      })
      .join('') +
    '</g>'
  );
}
function engineBar() {
  const s = sheet(),
    sum = s ? Engine3D.summary(engineOf(s).elements, effScale(s)) : null;
  return (
    '<div class="toolbar engine-bar">' + arrows() + separation +
    btn('engine:detect', 'scan-line', 'Auto-detect / trace', 'outline tiny') +
    btn('engine:acceptAll', 'check-check', 'Accept all', 'outline tiny') +
    btn('engine:addWall', 'plus', 'Wall', 'tiny') +
    btn('engine:addRoom', 'plus', 'Room', 'tiny') +
    btn('engine:addOpening', 'plus', 'Opening', 'tiny') +
    btn('engine:labels', 'tag', engineLabels ? 'Labels on' : 'Labels off', 'outline tiny') +
    '<div class="grow"></div>' +
    (sum
      ? '<span class="tiny muted">' + sum.walls + ' walls · ' + sum.rooms + ' rooms · ' + sum.openings +
        ' openings · ' + sum.accepted + ' accepted / ' + sum.pending + ' pending' +
        (effScale(s)
          ? ' · wall ' + quantityText(sum.wallLength) + ' · floor ' + quantityText(sum.floorArea, 'm²')
          : ' · calibrate scale for quantities') + '</span>'
      : '') +
    btn('engine:boq', 'table-2', 'Add accepted to BOQ', 'outline tiny') +
    btn('engine:generate', 'box', 'Generate 3D from 2D', 'primary') +
    '</div>'
  );
}
function engineInspector() {
  const s = sheet();
  const head = '<div class="head">3D Engine · traced overlay<div class="grow"></div>' + ico('drawer', 'x', 'Close', 'mobileOnly') + '</div>';
  if (!s) return head + '<div class="empty">Import a 2D drawing first.</div>';
  const eng = engineOf(s),
    scale = effScale(s),
    sel = eng.elements.find((x) => x.id === engineSel);
  const warn =
    '<div class="pad"><p class="notice">Verify-first: ' +
    (eng.source === 'image'
      ? 'image candidates are low confidence — check every element against the drawing.'
      : 'linework is exact, wall/room meaning is interpreted — accept or reject each element.') +
    (scale ? '' : ' <b>Calibrate scale</b> before trusting areas/lengths.') +
    '</p>' +
    btn('engine:detect', 'scan-line', eng.elements.length ? 'Re-detect' : 'Auto-detect from 2D', 'primary') +
    ' ' + btn('engine:generate', 'box', 'Generate 3D', 'accent') + '</div>';
  const list =
    '<div class="head">Elements <span class="bubble">' + eng.elements.length + '</span></div><div class="measures engine-list">' +
    (eng.elements
      .map((x) => {
        const q = Engine3D.quantities(x, scale);
        const qtyText = !scale
          ? Math.round(Engine3D.lengthPx(x)) + ' px'
          : x.kind === 'wall' ? quantityText(q.length) + ' · ' + quantityText(q.volume, 'm³')
          : x.kind === 'opening' ? quantityText(q.width) + ' × ' + quantityText(x.height)
          : quantityText(q.area, 'm²');
        return (
          '<div class="measurement flow ' + (x.id === engineSel ? 'selected' : '') + '" style="--color:' + engineColors[x.kind] + '">' +
          btn('engine:sel:' + x.id, '', '<span class="grow clip"><b>' + e(x.name) + '</b> <small>' + x.kind + ' · ' +
            Math.round(x.confidence * 100) + '% · ' + x.status + '</small><div class="tiny">' + e(qtyText) + '</div></span>', 'grow') +
          ico('engine:accept:' + x.id, 'check', 'Accept') +
          ico('engine:reject:' + x.id, 'x', 'Reject') +
          '</div>'
        );
      })
      .join('') || '<div class="empty">No candidates yet — Auto-detect.</div>') +
    '</div>';
  let edit = '';
  if (sel) {
    const q = Engine3D.quantities(sel, scale);
    edit =
      '<div class="inspect"><h3>Edit · ' + e(sel.name) + '</h3>' +
      '<div class="data">Type<b>' + sel.kind + ' · ' + Math.round(sel.confidence * 100) + '% · ' + sel.source + '</b></div>' +
      '<div class="data">Quantity<b>' + (scale ? e(quantityText(q.qty, q.unit)) : 'calibrate scale') + '</b></div>' +
      '<label>Name<input data-engine-field="name" value="' + e(sel.name) + '"></label>' +
      '<div class="flow">' +
      '<label>Height<input data-engine-field="height" type="number" step="any" min="0" value="' + U.rounded(sel.height, 3) + '"></label>' +
      '<label>Thickness m<input data-engine-field="thickness" type="number" step="any" min="0" value="' + U.rounded(sel.thickness, 4) + '"></label>' +
      (sel.kind === 'opening' ? '<label>Width m<input data-engine-field="width" type="number" step="any" min="0" value="' + U.rounded(sel.width, 3) + '"></label>' : '') +
      '</div><div class="flow">' +
      btn('engine:nudge:-1,0', 'move', '←', 'tiny') + btn('engine:nudge:1,0', 'move', '→', 'tiny') +
      btn('engine:nudge:0,-1', 'move', '↑', 'tiny') + btn('engine:nudge:0,1', 'move', '↓', 'tiny') +
      btn('engine:resize:0.9', 'minus', 'Resize −', 'tiny') + btn('engine:resize:1.1', 'plus', 'Resize +', 'tiny') +
      btn('engine:rotate:15', 'rotate-ccw', 'Rotate 15°', 'tiny') +
      '</div><p class="tiny muted">Drag element on the drawing to move; drag white handles to reshape/resize.</p>' +
      '<div class="flow">' +
      btn('engine:accept:' + sel.id, 'check', 'Accept', 'primary tiny') +
      btn('engine:reject:' + sel.id, 'x', 'Reject', 'outline tiny') +
      btn('engine:copy:' + sel.id, 'copy', 'Copy', 'tiny') +
      btn('engine:delete:' + sel.id, 'trash-2', 'Delete', 'danger tiny') +
      '</div></div>';
  }
  // Inline layout: this panel must not overlap even if engine3d.css is
  // stale/missing in the browser cache (live retest failure).
  const floorEdit =
    '<div class="pad" data-yqs-build="20261226b"><div class="engine-floor-head" style="display:block;min-width:0">' +
    '<b style="display:block">Floor</b><span class="tiny muted" style="display:block;overflow-wrap:anywhere;margin:2px 0 8px">' +
    (s.floorDetect?.key
      ? 'detected ' + e(s.floorDetect.label) + ' ' + Math.round(s.floorDetect.confidence * 100) + '% (' + e(s.floorDetect.source) + ')'
      : 'not detected') +
    ' · 3D level ' + Engine3D.floorElevation(s.floorKey, s.floorHeight).toFixed(1) + ' m</span></div>' +
    '<div class="engine-floor" style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,104px);gap:8px;align-items:end;min-width:0">' +
    '<label style="display:block;min-width:0;overflow:hidden">Assign floor' +
    '<select data-engine-floor style="display:block;width:100%;min-width:0;max-width:100%;box-sizing:border-box">' +
    Engine3D.FLOORS.map((f) => '<option value="' + f.key + '"' +
      ((s.floorKey || 'ground') === f.key ? ' selected' : '') + '>' + f.label + '</option>').join('') +
    '</select></label>' +
    '<label style="display:block;min-width:0;overflow:hidden">Floor height m' +
    '<input data-engine-floor-height type="number" step="any" min="0.5" ' +
    'style="display:block;width:100%;min-width:0;max-width:100%;box-sizing:border-box" value="' +
    U.rounded(s.floorHeight || 3, 3) + '"></label></div>' +
    '<p class="tiny muted">Changing floor restacks the 3D model and moves this sheet\u2019s engine BOQ groups.</p></div>';
  const perFloor = Engine3D.boqByFloor(project.sheets.map((sh) => ({
    floorKey: sh.floorKey, floorHeight: sh.floorHeight, scale: effScale(sh),
    elements: engineOf(sh).elements,
  })));
  const shownFloors = perFloor.floors.filter((r) => r.walls || r.floorArea || r.openings);
  const floorBoq = shownFloors.length
    ? '<div class="head">BOQ by floor (accepted trace)</div><div class="pad">' +
      shownFloors.map((r) =>
        '<div class="data">' + e(r.label) + ' (' + (r.elevation >= 0 ? '+' : '') + r.elevation.toFixed(1) + ' m)<b>' +
        'walls ' + quantityText(r.wallVolume, 'm\u00b3') + ' · floor ' + quantityText(r.floorArea, 'm\u00b2') +
        ' · openings ' + r.openings + '</b></div>').join('') +
      '<div class="data"><b>All floors total</b><b>walls ' + quantityText(perFloor.total.wallVolume, 'm\u00b3') +
      ' · floor ' + quantityText(perFloor.total.floorArea, 'm\u00b2') + ' · openings ' +
      perFloor.total.openings + '</b></div>' +
      '<p class="tiny muted">Workbook floor filter gives priced per-floor totals; All floors is the grand total.</p></div>'
    : '';
  return head + warn + floorEdit + edit + list + floorBoq;
}
function engineAction(key) {
  const parts = String(key).split(':');
  const a = parts.length > 1 ? parts[0] + ':' + parts[1] : parts[0];
  const v = parts.slice(2).join(':');
  const s = sheet();
  if (a === 'engineOpen') {
    engineMode = true;
    traceMode = false;
    render();
    if (s && !engineOf(s).elements.length) autoDetectSheet(s);
    return;
  }
  if (!s) return importDrawing();
  const eng = engineOf(s);
  const find = (id) => eng.elements.find((x) => x.id === id);
  const step = Math.max(4, Math.min(s.w, s.h) * 0.01);
  switch (a) {
    case 'engine:detect':
      return autoDetectSheet(s, { force: true });
    case 'engine:labels':
      engineLabels = !engineLabels;
      render();
      break;
    case 'engine:sel':
      engineSel = v;
      drawer = matchMedia('(max-width:960px)').matches ? 'right' : drawer;
      render();
      break;
    case 'engine:accept':
    case 'engine:reject':
      change(() => {
        const x = find(v);
        if (x) {
          x.status = a.endsWith('accept') ? 'accepted' : 'rejected';
          x.verified = a.endsWith('accept');
        }
        engineSel = v;
      });
      break;
    case 'engine:acceptAll':
      change(() => eng.elements.forEach((x) => { if (x.status === 'pending') { x.status = 'accepted'; x.verified = true; } }));
      break;
    case 'engine:delete':
      change(() => { eng.elements = eng.elements.filter((x) => x.id !== v); engineSel = null; });
      break;
    case 'engine:copy':
      change(() => {
        const x = find(v);
        if (x) {
          const c = Engine3D.moveElement(JSON.parse(JSON.stringify(x)), step, step);
          c.id = 'copy-' + Date.now().toString(36);
          c.name += ' copy';
          c.status = 'pending';
          eng.elements.push(c);
          engineSel = c.id;
        }
      });
      break;
    case 'engine:nudge': {
      const [dx, dy] = v.split(',').map(Number);
      change(() => {
        const i = eng.elements.findIndex((x) => x.id === engineSel);
        if (i >= 0) eng.elements[i] = Engine3D.moveElement(eng.elements[i], dx * step, dy * step);
      });
      break;
    }
    case 'engine:resize':
      change(() => {
        const i = eng.elements.findIndex((x) => x.id === engineSel);
        if (i >= 0) eng.elements[i] = Engine3D.resizeElement(eng.elements[i], +v);
      });
      break;
    case 'engine:rotate':
      change(() => {
        const i = eng.elements.findIndex((x) => x.id === engineSel);
        if (i >= 0) eng.elements[i] = Engine3D.rotateElement(eng.elements[i], +v);
      });
      break;
    case 'engine:addWall':
    case 'engine:addRoom':
    case 'engine:addOpening': {
      const kind = a === 'engine:addWall' ? 'wall' : a === 'engine:addRoom' ? 'room' : 'opening';
      const cx = s.w / 2, cy = s.h / 2, d = Math.min(s.w, s.h) * 0.12;
      const p = kind === 'wall' ? [[cx - d, cy], [cx + d, cy]]
        : kind === 'room' ? [[cx - d, cy - d], [cx + d, cy - d], [cx + d, cy + d], [cx - d, cy + d]]
        : [[cx, cy]];
      change(() => {
        const item = {
          id: 'manual-' + Date.now().toString(36), kind, name: kind + ' (manual)', p,
          confidence: 1, source: 'manual', status: 'accepted', verified: true,
          height: kind === 'wall' ? 3 : kind === 'opening' ? 2.1 : 0.15, thickness: 0.23,
          width: 0.9, material: '', level: Engine3D.floorByKey(s.floorKey)?.label || 'Ground', floorKey: s.floorKey || 'ground', elevation: Engine3D.floorElevation(s.floorKey, s.floorHeight),
        };
        eng.elements.push(item);
        engineSel = item.id;
      });
      break;
    }
    case 'engine:boq':
      engineToBOQ(s);
      break;
    case 'engine:generate':
      return generate3D(s);
  }
}
function engineToBOQ(s) {
  const eng = engineOf(s),
    scale = effScale(s);
  if (!scale) return notify('Calibrate the sheet scale first — BOQ quantities need real dimensions.');
  const accepted = eng.elements.filter((x) => x.status === 'accepted');
  if (!accepted.length) return notify('Accept at least one traced element first.');
  const floorLabel = Engine3D.floorByKey(s.floorKey)?.label || project.levels[s.floor] || 'Ground floor';
  const oldRates = {};
  for (const g of project.groups) if (g.engineSheet === s.id) oldRates[g.code] = g.rate;
  const mk = (code, name, type, unit, marks, depth) => ({
    id: id(), code, name: name + ' \u00b7 ' + floorLabel, type, unit, marks, depth: depth || 0.15,
    rate: oldRates[code] || 0,
    color: colors[project.groups.length % colors.length], floor: s.floor, floorKey: s.floorKey || 'ground',
    engineSheet: s.id,
    source: '3D engine (verified trace) \u00b7 ' + floorLabel,
  });
  const walls = accepted.filter((x) => x.kind === 'wall');
  const rooms = accepted.filter((x) => x.kind === 'room' || x.kind === 'slab');
  const openings = accepted.filter((x) => x.kind === 'opening');
  change(() => {
    project.groups = project.groups.filter((g) => g.engineSheet !== s.id); // re-assign, no duplicates
    if (walls.length)
      project.groups.push(mk('E3-WALL', 'Walls (3D engine trace)', 'volume', 'm³',
        walls.map((x) => {
          const q = Engine3D.quantities(x, scale);
          let [a, b] = [x.p[0], x.p[x.p.length - 1]];
          const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
          // Match the centreline-corrected length so the BOQ mark area
          // (length x thickness) equals quantities().volume / height.
          if (q.centreline) {
            const inset = (q.thickness / scale) / 2, ux = dx / L, uy = dy / L;
            a = [a[0] + ux * inset, a[1] + uy * inset];
            b = [b[0] - ux * inset, b[1] - uy * inset];
          }
          const t = (q.thickness / scale) / 2, nx = (-dy / L) * t, ny = (dx / L) * t;
          return { id: id(), sheet: s.id, name: x.name, p: [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]] };
        }), 3));
    if (rooms.length)
      project.groups.push(mk('E3-FLOOR', 'Floor area (3D engine trace)', 'area', 'm²',
        rooms.filter((x) => x.p.length >= 3).map((x) => ({ id: id(), sheet: s.id, name: x.name, p: x.p }))));
    if (openings.length)
      project.groups.push(mk('E3-OPEN', 'Openings (3D engine trace)', 'count', 'No.',
        openings.map((x) => ({ id: id(), sheet: s.id, name: x.name, p: [x.p[0]] }))));
  });
  notify('Accepted traced elements added to BOQ under ' + floorLabel + '. Set rates in the Workbook (floor filter = per-floor total, All floors = grand total).');
}
async function generate3D(s) {
  try {
  let eng = engineOf(s);
  if (eng.elements.length) eng.elements = Engine3D.cleanup(eng.elements, Math.hypot(s.w, s.h));
  if (!eng.elements.length) {
    notify('Auto-tracing the 2D drawing first…');
    await autoDetectSheet(s);
    eng = engineOf(s); // autoDetectSheet replaces s.engine
  }
  if (!eng.elements.length)
    return notify('Nothing traced yet — Auto-detect found no walls/rooms. Add them manually in 3D Engine, then Generate 3D.');
  const accepted = eng.elements.filter((x) => x.status === 'accepted');
  const use = accepted.length ? accepted : eng.elements.filter((x) => x.status === 'pending');
  if (!use.length) return notify('No elements to generate from — accept some traced elements.');
  const scale = effScale(s);
  change(() => {
    eng.model = Engine3D.generateModel(use, scale || 0.02, { floorKey: s.floorKey, floorHeight: s.floorHeight });
    modelSel = eng.model.find((m) => m.kind === 'wall')?.id || eng.model[0]?.id;
  });
  show3DEditor(s, !accepted.length, !scale);
  requestAnimationFrame(() => { if (modal.open) render3DEditor(s); });
  } catch (err) {
    console.error(err);
    notify('Generate 3D failed: ' + err.message);
  }
}
// ---- Revit-style 3D Modify editor (isometric canvas, no extra dependency) ----
function show3DEditor(s, usedPending, unscaled) {
  modal.classList.add('model-dialog');
  // Inline sizing: do not depend on engine3d.css being the fresh copy —
  // a cached stylesheet left the panel full-width with h-scroll live.
  if (modal.setAttribute)
    modal.setAttribute('style',
      'width:min(1180px,96vw);max-width:96vw;max-height:94dvh;overflow:hidden;box-sizing:border-box');
  modal.addEventListener('close', () => {
    modal.classList.remove('model-dialog');
    if (modal.removeAttribute) modal.removeAttribute('style');
  }, { once: true });
  dialog(
    '3D model from 2D · Modify',
    '<div class="model-grid" data-yqs-build="20261226b" style="display:flex;gap:16px;align-items:flex-start;min-width:0;width:100%;box-sizing:border-box">' +
      '<div id="engine3dView" style="position:relative;flex:1 1 62%;min-width:0;height:clamp(340px,62dvh,620px);background:#eef3f7;border:1px solid #d5dee6;border-radius:10px;overflow:hidden;box-sizing:border-box"></div>' +
      '<div class="stack" id="engine3dPanel" style="flex:0 1 340px;min-width:0;max-height:clamp(340px,62dvh,620px);overflow-y:auto;overflow-x:hidden;box-sizing:border-box"></div></div>' +
      '<p class="tiny muted">' +
      (usedPending ? 'Generated from pending candidates — accept/verify in the overlay. ' : '') +
      (unscaled ? 'Sheet uncalibrated: model uses an assumed scale — calibrate and regenerate. ' : '') +
      'Drag background to orbit, scroll to zoom, click an element to edit, drag a selected element to move it. Estimate only — QS sign-off required. <span data-yqs-build="20261226b">Build 20261226b</span></p>',
  );
  const content = modal.querySelector ? modal.querySelector('.content') : null;
  if (content) {
    content.style.overflowX = 'hidden';
    content.style.overflowY = 'auto';
    content.style.maxHeight = 'calc(94dvh - 58px)';
    content.style.boxSizing = 'border-box';
  }
  render3DEditor(s);
  if (typeof requestAnimationFrame === 'function')
    requestAnimationFrame(() => { if (modal.open) render3DEditor(s); });
  setTimeout(() => { if (modal.open) render3DEditor(s); }, 120);
}
function render3DEditor(s) {
  const host = $('#engine3dView'),
    panel = $('#engine3dPanel');
  if (!host || !panel) return;
  const model = engineOf(s).model,
    sel = model.find((m) => m.id === modelSel);
  // Backing store matches the laid-out host (x devicePixelRatio) so the
  // model is drawn at the size it is shown — a fixed 900x620 canvas in a
  // grid track sized by min-content overflowed the dialog / looked blank.
  const cw = Math.max(280, host.clientWidth || 640),
    ch = Math.max(240, host.clientHeight || 420),
    dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
  host.innerHTML =
    '<canvas id="engine3dCanvas" width="' + Math.round(cw * dpr) + '" height="' + Math.round(ch * dpr) +
    '" style="position:absolute;inset:0;display:block;width:100%;height:100%;touch-action:none;cursor:grab" aria-label="3D model view"></canvas>';
  draw3D(s);
  const qtyUnit = sel ? (sel.kind === 'wall' ? 'm³' : sel.kind === 'door' || sel.kind === 'window' ? 'No.' : 'm²') : '';
  panel.innerHTML =
    '<div class="flow"><b class="grow">Modify</b>' +
    ['move', 'copy', 'rotate', 'mirror', 'delete'].map((k) =>
      '<button type="button" class="tiny outline" data-model-act="' + k + '" ' + (sel ? '' : 'disabled') + '>' +
      k[0].toUpperCase() + k.slice(1) + '</button>').join('') + '</div>' +
    '<div class="engine-list" style="max-height:30vh;overflow:auto">' +
    model.map((m) =>
      '<div class="measurement flow ' + (m.id === modelSel ? 'selected' : '') + '">' +
      '<button type="button" class="grow" data-model-sel="' + m.id + '"><span class="grow clip"><b>' + e(m.name) +
      '</b> <small>' + m.kind + ' · ' + fmt(Engine3D.modelQty(m), 2) + ' ' +
      (m.kind === 'wall' ? 'm³' : m.kind === 'door' || m.kind === 'window' ? 'No.' : 'm²') +
      (m.verified ? ' · verified' : ' · verify') + '</small></span></button></div>').join('') +
    '</div>' +
    (sel
      ? '<div class="inspect"><h3>Edit element</h3>' +
        '<label>Name<input data-model-field="name" value="' + e(sel.name) + '"></label>' +
        '<div class="flow">' +
        ['x', 'y', 'z', 'length', 'width', 'height', 'angle'].map((f) =>
          '<label>' + f + (f === 'angle' ? ' °' : ' m') + '<input data-model-field="' + f +
          '" type="number" step="any" value="' + (+sel[f] || 0).toFixed(3) + '"></label>').join('') +
        '</div><label>Material<input data-model-field="material" value="' + e(sel.material || '') + '"></label>' +
        '<label>Level<input data-model-field="level" value="' + e(sel.level || 'Ground') + '"></label>' +
        '<div class="data">Quantity<b>' + fmt(Engine3D.modelQty(sel), 3) + ' ' + qtyUnit + '</b></div>' +
        '<div class="flow">' +
        '<button type="button" class="tiny" data-model-act="left">← Move</button>' +
        '<button type="button" class="tiny" data-model-act="right">Move →</button>' +
        '<button type="button" class="tiny" data-model-act="up">↑</button>' +
        '<button type="button" class="tiny" data-model-act="down">↓</button>' +
        '<button type="button" class="tiny primary" data-model-act="verify">' + (sel.verified ? 'Verified ✓' : 'Mark verified') + '</button>' +
        '</div></div>'
      : '<p class="muted">Select an element in 3D or the list.</p>') +
    '<button type="button" class="primary" data-model-act="boq">Add accepted trace to BOQ</button>';
}
let hitPolys = [];
function draw3D(s) {
  const canvas = $('#engine3dCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d'),
    model = engineOf(s).model.filter((m) =>
      [m.x, m.y, m.length, m.width, m.height].every(Number.isFinite));
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#eef3f7';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (!model.length) {
    ctx.fillStyle = '#485669';
    ctx.font = '600 16px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('No 3D elements yet — accept traced elements, then Generate 3D.', canvas.width / 2, canvas.height / 2);
    hitPolys = [];
    return;
  }
  const footOf = (m) => {
    if (m.poly && m.kind !== 'wall') return m.poly;
    const r = ((m.angle || 0) * Math.PI) / 180, ux = Math.cos(r), uy = Math.sin(r), vx = -uy, vy = ux;
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, c]) => [
      m.x + (a * m.length / 2) * ux + (c * m.width / 2) * vx,
      m.y + (a * m.length / 2) * uy + (c * m.width / 2) * vy,
    ]);
  };
  const parts = model.map((m) => ({ m, foot: footOf(m), z0: m.z || 0, z1: (m.z || 0) + m.height }));
  const all = parts.flatMap((x) => x.foot);
  const b = Engine3D.bbox(all), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
  // Unit-scale projection, then fit its actual bounds (footprint + height +
  // floor elevation) into the canvas. The old span-only scale centred at
  // 62% height could push tall/elevated models off-canvas (blank view).
  const raw = ([x, y], z = 0) => {
    const dx = x - cx, dy = y - cy;
    return [
      dx * Math.cos(modelView.yaw) - dy * Math.sin(modelView.yaw),
      (dx * Math.sin(modelView.yaw) + dy * Math.cos(modelView.yaw)) * Math.sin(modelView.pitch) - z,
    ];
  };
  const zBase = Math.min(...parts.map((x) => x.z0));
  const projected = [
    ...parts.flatMap((x) => x.foot.flatMap((p) => [raw(p, x.z0), raw(p, x.z1)])),
    // Grid corners at the model base elevation, so the grid fits too.
    raw([b.x0, b.y0], zBase), raw([b.x1, b.y0], zBase),
    raw([b.x0, b.y1], zBase), raw([b.x1, b.y1], zBase),
  ];
  const pb = Engine3D.bbox(projected);
  const pad = 36;
  const k = Math.min(
    (canvas.width - pad * 2) / Math.max(pb.x1 - pb.x0, 0.01),
    (canvas.height - pad * 2) / Math.max(pb.y1 - pb.y0, 0.01),
  ) * modelView.zoom;
  const pcx = (pb.x0 + pb.x1) / 2, pcy = (pb.y0 + pb.y1) / 2;
  const proj = (p, z = 0) => {
    const q = raw(p, z);
    return [canvas.width / 2 + (q[0] - pcx) * k, canvas.height / 2 + (q[1] - pcy) * k];
  };
  // grid (1 m, capped so huge models do not draw thousands of lines)
  ctx.strokeStyle = '#d5dee6';
  ctx.lineWidth = 1;
  const step = Math.max(1, Math.ceil(Math.max(b.x1 - b.x0, b.y1 - b.y0) / 40));
  for (let i = Math.floor(b.x0); i <= b.x1; i += step) { const a = proj([i, b.y0], zBase), c = proj([i, b.y1], zBase); ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...c); ctx.stroke(); }
  for (let i = Math.floor(b.y0); i <= b.y1; i += step) { const a = proj([b.x0, i], zBase), c = proj([b.x1, i], zBase); ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...c); ctx.stroke(); }
  const faces = [];
  const colors = { wall: '#c96f5a', floor: '#9fc5b8', slab: '#8aa3b8', door: '#8a5a33', window: '#5a9ec9' };
  for (const { m, foot, z0, z1 } of parts) {
    const depth = foot.reduce((a, p) => a + (p[0] - cx) * Math.sin(modelView.yaw) + (p[1] - cy) * Math.cos(modelView.yaw), 0) / foot.length;
    faces.push({ m, pts: foot.map((p) => proj(p, z1)), depth: depth + 0.01, top: true });
    for (let i = 0; i < foot.length; i++) {
      const a = foot[i], c = foot[(i + 1) % foot.length];
      faces.push({ m, pts: [proj(a, z0), proj(c, z0), proj(c, z1), proj(a, z1)], depth, top: false });
    }
  }
  hitPolys = [];
  for (const f of faces.sort((a, b2) => a.depth - b2.depth)) {
    ctx.beginPath();
    f.pts.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](p[0], p[1]));
    ctx.closePath();
    ctx.fillStyle = colors[f.m.kind] || '#999';
    ctx.globalAlpha = f.m.id === modelSel ? 0.95 : f.top ? 0.9 : 0.72;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = f.m.id === modelSel ? '#ef6b19' : '#3f5064';
    ctx.lineWidth = f.m.id === modelSel ? 2.6 : 1;
    ctx.stroke();
    hitPolys.push(f);
  }
  const sel = model.find((m) => m.id === modelSel);
  if (sel) {
    const p = proj([sel.x, sel.y], (sel.z || 0) + sel.height);
    ctx.fillStyle = '#25364e';
    ctx.font = '600 15px Arial';
    ctx.textAlign = 'center';
    ctx.fillText(sel.name + ' · ' + fmt(sel.length, 2) + '×' + fmt(sel.width, 2) + '×' + fmt(sel.height, 2) + ' m', p[0], p[1] - 10);
  }
}
if (typeof document !== 'undefined') {
  document.addEventListener('click', (ev) => {
    const s = typeof sheet === 'function' ? sheet() : null;
    if (!s) return;
    const selBtn = ev.target.closest('[data-model-sel]');
    if (selBtn) { modelSel = selBtn.dataset.modelSel; render3DEditor(s); return; }
    const actBtn = ev.target.closest('[data-model-act]');
    if (!actBtn) return;
    const eng = engineOf(s), i = eng.model.findIndex((m) => m.id === modelSel), m = eng.model[i];
    const act = actBtn.dataset.modelAct;
    if (act === 'boq') { modal.close(); engineToBOQ(s); return; }
    if (!m) return;
    change(() => {
      if (act === 'delete') { eng.model.splice(i, 1); modelSel = eng.model[0]?.id; }
      else if (act === 'copy') { const c = Engine3D.modify.copy(m); eng.model.push(c); modelSel = c.id; }
      else if (act === 'rotate') eng.model[i] = Engine3D.modify.rotate(m, 15);
      else if (act === 'mirror') eng.model[i] = Engine3D.modify.mirror(m, m.x);
      else if (act === 'verify') eng.model[i] = { ...m, verified: !m.verified };
      else if (act === 'left') eng.model[i] = Engine3D.modify.move(m, -0.1, 0);
      else if (act === 'right') eng.model[i] = Engine3D.modify.move(m, 0.1, 0);
      else if (act === 'up') eng.model[i] = Engine3D.modify.move(m, 0, 0.1);
      else if (act === 'down') eng.model[i] = Engine3D.modify.move(m, 0, -0.1);
      else if (act === 'move') notify('Drag the selected element in 3D, or use ← → ↑ ↓.');
    });
    if (modal.open) render3DEditor(s);
  });
  document.addEventListener('change', (ev) => {
    if (ev.target.dataset && ('engineFloor' in ev.target.dataset || 'engineFloorHeight' in ev.target.dataset)) {
      const s = sheet();
      if (!s) return;
      const key = 'engineFloor' in ev.target.dataset ? ev.target.value : s.floorKey || 'ground';
      const h = 'engineFloorHeight' in ev.target.dataset ? +ev.target.value || 3 : s.floorHeight || 3;
      change(() => applySheetFloor(s, key, h));
      notify('Floor: ' + Engine3D.floorByKey(key).label + ' · 3D level ' +
        Engine3D.floorElevation(key, h).toFixed(1) + ' m · engine BOQ groups moved to this floor.');
      return;
    }
    const f = ev.target.dataset?.modelField || ev.target.dataset?.engineField;
    if (!f) return;
    const s = sheet();
    if (!s) return;
    const eng = engineOf(s);
    if (ev.target.dataset.modelField) {
      const i = eng.model.findIndex((m) => m.id === modelSel);
      if (i < 0) return;
      change(() => {
        const m = { ...eng.model[i] };
        m[f] = ['name', 'material', 'level'].includes(f) ? ev.target.value : Math.max(f === 'angle' || f === 'x' || f === 'y' || f === 'z' ? -1e6 : 0.01, +ev.target.value || 0);
        eng.model[i] = m;
      });
      if (modal.open) render3DEditor(s);
    } else {
      const x = eng.elements.find((z) => z.id === engineSel);
      if (!x) return;
      change(() => { x[f] = f === 'name' ? ev.target.value : Math.max(0, +ev.target.value || 0); });
    }
  });
  // Overlay drag: move element / drag handle to reshape.
  let engineDrag = null;
  document.addEventListener('pointerdown', (ev) => {
    if (!engineMode || page !== 'takeoff') return;
    const g = ev.target.closest?.('[data-engine]');
    if (!g) return;
    const s = sheet(), eng = engineOf(s), x = eng.elements.find((z) => z.id === g.dataset.engine);
    if (!x) return;
    ev.preventDefault();
    engineSel = x.id;
    record();
    engineDrag = {
      id: x.id,
      handle: ev.target.dataset?.engineHandle != null ? +ev.target.dataset.engineHandle : -1,
      start: clamp(toDrawing(localPoint(ev))),
      orig: JSON.parse(JSON.stringify(x.p)),
    };
    render();
  });
  document.addEventListener('pointermove', (ev) => {
    if (!engineDrag) return;
    const s = sheet(), eng = engineOf(s), x = eng.elements.find((z) => z.id === engineDrag.id);
    if (!x) return;
    const p = clamp(toDrawing(localPoint(ev)));
    if (engineDrag.handle >= 0) x.p[engineDrag.handle] = p;
    else x.p = engineDrag.orig.map(([a, b]) => [a + p[0] - engineDrag.start[0], b + p[1] - engineDrag.start[1]]);
    draw();
    const ov = $('#engine-overlay');
    if (ov) ov.outerHTML = engineOverlay(s);
  });
  document.addEventListener('pointerup', () => {
    if (!engineDrag) return;
    engineDrag = null;
    save();
    render();
  });
  // 3D canvas orbit / select / drag-move / zoom
  let drag3d = null;
  document.addEventListener('pointerdown', (ev) => {
    if (ev.target.id !== 'engine3dCanvas') return;
    const rect = ev.target.getBoundingClientRect();
    const pt = [
      (ev.clientX - rect.left) * (ev.target.width / rect.width),
      (ev.clientY - rect.top) * (ev.target.height / rect.height),
    ];
    const hit = [...hitPolys].reverse().find((f) => pointInPoly(pt, f.pts));
    drag3d = { x: ev.clientX, y: ev.clientY, hit: hit?.m.id, moved: false };
    if (hit) { modelSel = hit.m.id; record(); }
  });
  document.addEventListener('pointermove', (ev) => {
    if (!drag3d || !modal.open) return;
    const dx = ev.clientX - drag3d.x, dy = ev.clientY - drag3d.y;
    if (Math.abs(dx) + Math.abs(dy) < 3) return;
    const s = sheet();
    if (drag3d.hit && drag3d.hit === modelSel && ev.shiftKey === false && drag3d.moved) {
      const eng = engineOf(s), i = eng.model.findIndex((m) => m.id === modelSel);
      if (i >= 0) {
        const step = 0.01;
        eng.model[i] = Engine3D.modify.move(eng.model[i], (dx - dy) * step, (-dx - dy) * step);
        draw3D(s);
      }
    } else if (!drag3d.hit || ev.shiftKey) {
      modelView.yaw += dx * 0.008;
      modelView.pitch = Math.max(0.25, Math.min(1.35, modelView.pitch + dy * 0.005));
      draw3D(s);
    }
    drag3d = { ...drag3d, x: ev.clientX, y: ev.clientY, moved: true };
  });
  document.addEventListener('pointerup', () => {
    if (!drag3d) return;
    const wasHit = drag3d.hit, moved = drag3d.moved;
    drag3d = null;
    if (modal.open && sheet()) { save(); render3DEditor(sheet()); }
    else if (wasHit && !moved) render3DEditor(sheet());
  });
  document.addEventListener('wheel', (ev) => {
    if (ev.target.id !== 'engine3dCanvas') return;
    ev.preventDefault();
    modelView.zoom = Math.max(0.3, Math.min(4, modelView.zoom * (ev.deltaY < 0 ? 1.12 : 0.89)));
    draw3D(sheet());
  }, { passive: false });
  function pointInPoly(pt, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
}
