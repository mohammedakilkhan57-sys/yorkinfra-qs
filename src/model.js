// Render supported, independent DXF entities. Keep calibration explicit because
// model and paper-space units vary and plotted sheets may include scaled views.
async function readDXF(file) {
  const model = new DxfParser().parseSync(await file.text());
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  const paths = [],
    texts = [];
  let skipped = 0;
  for (const z of model.entities || []) {
    let p = [];
    if (z.inPaperSpace || z.visible === false) continue;
    if (['TEXT', 'MTEXT'].includes(z.type)) {
      const p = z.startPoint || z.position;
      if (p && z.text && Number.isFinite(p.x) && Number.isFinite(p.y))
        texts.push({
          x: p.x,
          y: p.y,
          text: String(z.text).replace(/\\P/g, ' ').slice(0, 160),
          size: z.textHeight || z.height || 1,
          angle: -(z.rotation || 0),
        });
      continue;
    }
    if (['LINE', 'LWPOLYLINE', 'POLYLINE'].includes(z.type)) {
      if (z.vertices.some((v) => v.bulge)) {
        skipped++;
        continue;
      }
      p = z.vertices.map((v) => [v.x, v.y]);
      if (z.shape) p.push(p[0]);
    } else if (z.type === 'CIRCLE' || z.type === 'ARC') {
      const a = z.type === 'ARC' ? z.startAngle : 0;
      let b = z.type === 'ARC' ? z.endAngle : Math.PI * 2;
      if (b < a) b += Math.PI * 2;
      p = Array.from({ length: 145 }, (_, i) => {
        const t = a + ((b - a) * i) / 144;
        return [z.center.x + z.radius * Math.cos(t), z.center.y + z.radius * Math.sin(t)];
      });
    } else {
      skipped++;
      continue;
    }
    if (p.length < 2 || !p.every((v) => v && v.every(Number.isFinite))) {
      skipped++;
      continue;
    }
    for (const [x, y] of p) {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
    paths.push(p);
  }
  const f = 3600 / Math.max(maxX - minX, maxY - minY);
  if (!paths.length || !(f > 0 && Number.isFinite(f)))
    throw Error('No supported DXF linework. Export a plotted PDF instead.');
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil((maxX - minX) * f) + 200;
  canvas.height = Math.ceil((maxY - minY) * f) + 200;
  const c = canvas.getContext('2d');
  c.fillStyle = '#fff';
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.lineWidth = 2;
  c.strokeStyle = '#243447';
  c.beginPath();
  for (const p of paths)
    p.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](100 + (x - minX) * f, 100 + (maxY - y) * f));
  c.stroke();
  const original = paths
    .map((p) => CAD.path(p.map(([x, y]) => [100 + (x - minX) * f, 100 + (maxY - y) * f])))
    .filter(Boolean);
  const labels = texts.map((t) => ({
    ...t,
    x: 100 + (t.x - minX) * f,
    y: 100 + (maxY - t.y) * f,
    size: t.size * f,
  }));
  const nativeScale =
    ({ 1: 0.0254, 2: 0.3048, 4: 0.001, 5: 0.01, 6: 1, 7: 1000 }[model.header?.$INSUNITS] || 0) / f;
  dialog(
    'Import DXF linework',
    '<p>' +
      paths.length +
      ' supported paths. ' +
      skipped +
      ' unsupported entities omitted.</p><p class="muted">Trace mode includes lines and polylines. Curves use short straight segments. Basic text is supported. For blocks or complex dimensions, use a plotted PDF. Confirm the scale before measuring.</p>',
    () => {
      addSheets([
        {
          name: file.name.replace(/\.dxf$/i, ''),
          vectors: clone(original),
          original,
          labels,
          nativeScale,
          src: canvas.toDataURL(),
          w: canvas.width,
          h: canvas.height,
        },
      ]);
    },
    'Add drawing',
  );
}
let enginePromise;
async function modelEngine() {
  const urls = await Promise.all(
    modelCode.map(async (data, i) => {
      const compressed = Uint8Array.from(atob(data), (s) => s.charCodeAt(0));
      const bytes = await new Response(
        new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip')),
      ).arrayBuffer();
      return URL.createObjectURL(
        new Blob([bytes], { type: i === 2 ? 'application/wasm' : 'text/javascript' }),
      );
    }),
  );
  const [THREE, IFC] = await Promise.all(urls.slice(0, 2).map((x) => import(x)));
  const api = new IFC.IfcAPI();
  await api.Init(() => urls[2], true);
  return { THREE, api };
}
async function showModel(file, host) {
  const { THREE: T, api } = await (enginePromise ??= modelEngine());
  if (!host.isConnected || !modal.open) return;
  const data = await file.arrayBuffer();
  const scene = new T.Scene(),
    meshes = new T.Group(),
    resources = new Set();
  const add = (r) => {
    resources.add(r);
    return r;
  };
  const reader = api.OpenModel(new Uint8Array(data), { COORDINATE_TO_ORIGIN: true });
  if (reader < 0) throw Error('Could not read model geometry.');
  try {
    api.StreamAllMeshes(reader, (element) => {
      const parts = element.geometries;
      for (let j = 0; j < parts.size(); j++) {
        const part = parts.get(j),
          geo = api.GetGeometry(reader, part.geometryExpressID);
        const verts = api.GetVertexArray(geo.GetVertexData(), geo.GetVertexDataSize()).slice();
        const indices = api.GetIndexArray(geo.GetIndexData(), geo.GetIndexDataSize()).slice();
        geo.delete();
        if (!verts.length || !indices.length) continue;
        const buffer = add(new T.BufferGeometry());
        const attributes = new T.InterleavedBuffer(verts, 6);
        buffer.setAttribute('position', new T.InterleavedBufferAttribute(attributes, 3, 0));
        buffer.setAttribute('normal', new T.InterleavedBufferAttribute(attributes, 3, 3));
        buffer.setIndex(new T.BufferAttribute(indices, 1));
        const rgba = part.color;
        const mat = add(
          new T.MeshPhongMaterial({
            color: new T.Color(rgba.x, rgba.y, rgba.z),
            side: T.DoubleSide,
            transparent: rgba.w < 1,
            opacity: rgba.w,
            shininess: 5,
          }),
        );
        const mesh = new T.Mesh(buffer, mat);
        mesh.userData.ref = element.expressID;
        mesh.applyMatrix4(new T.Matrix4().fromArray(part.flatTransformation));
        const edges = add(new T.EdgesGeometry(buffer, 25));
        mesh.add(
          new T.LineSegments(
            edges,
            add(new T.LineBasicMaterial({ color: 0x3f5064, transparent: true, opacity: 0.42 })),
          ),
        );
        meshes.add(mesh);
      }
    });
    if (!meshes.children.length) throw Error('No renderable elements in this IFC.');
    for (const mesh of meshes.children) {
      try {
        const meta = api.GetLine(reader, mesh.userData.ref);
        mesh.userData.label =
          '#' + mesh.userData.ref + ' · ' + (meta?.Name?.value || api.GetNameFromTypeCode(meta.type));
      } catch {
        mesh.userData.label = '#' + mesh.userData.ref;
      }
    }
  } finally {
    api.CloseModel(reader);
  }
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  const bounds = new T.Box3().setFromObject(meshes),
    center = bounds.getCenter(new T.Vector3());
  const size = bounds.getSize(new T.Vector3()).length() || 1;
  meshes.position.sub(center);
  scene.add(meshes);
  scene.add(new T.HemisphereLight(0xffffff, 0xd1dcee, 1.65));
  const sun = new T.DirectionalLight(0xffffff, 1.6);
  sun.position.set(7, 13, 6);
  scene.add(sun);
  const camera = new T.PerspectiveCamera(38, 1, size / 1000, size * 100);
  const canvas = renderer.domElement;
  host.replaceChildren(canvas);
  const info = document.createElement('div');
  info.className = 'model-info';
  info.textContent = 'Drag to rotate. Scroll to zoom. Click an element to inspect it.';
  host.append(info);
  const controls = new T.OrbitControls(camera, canvas);
  const renderModel = () => renderer.render(scene, camera);
  function resize() {
    if (!host.clientWidth || !host.clientHeight) return;
    camera.aspect = host.clientWidth / host.clientHeight;
    camera.position
      .set(1, 0.8, 1)
      .normalize()
      .multiplyScalar((size * 1.5) / Math.min(1, camera.aspect));
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(host.clientWidth, host.clientHeight);
    controls.update();
    renderModel();
  }
  const watcher = new ResizeObserver(resize);
  watcher.observe(host);
  controls.addEventListener('change', renderModel);
  resize();
  let start, selected;
  canvas.addEventListener('pointerdown', (ev) => (start = [ev.clientX, ev.clientY]));
  canvas.addEventListener('click', (ev) => {
    if (!start || QS.distance(start, [ev.clientX, ev.clientY]) > 4) return;
    const rect = canvas.getBoundingClientRect(),
      ray = new T.Raycaster();
    ray.setFromCamera(
      {
        x: (2 * (ev.clientX - rect.left)) / rect.width - 1,
        y: 1 - (2 * (ev.clientY - rect.top)) / rect.height,
      },
      camera,
    );
    const hit = ray.intersectObjects(meshes.children, false)[0];
    if (selected) selected.material.emissive.setHex(0);
    selected = hit?.object;
    if (selected) selected.material.emissive.setHex(0x005e52);
    info.textContent = selected ? selected.userData.label : 'Select an element to inspect it.';
    renderModel();
  });
  modal.addEventListener(
    'close',
    () => {
      watcher.disconnect();
      controls.dispose();
      for (const r of resources) r.dispose();
      renderer.dispose();
    },
    { once: true },
  );
}
async function importModel(file) {
  if (file.size > 40 * 1024 * 1024) throw Error('Select an IFC file under 40 MB.');
  const options = Files.ifc(await file.text());
  modal.classList.add('model-dialog');
  modal.addEventListener('close', () => modal.classList.remove('model-dialog'), { once: true });
  const choices = options
    .map(
      (a, i) =>
        '<label class="flow"><input style="width:auto" type="checkbox" name="' +
        i +
        '"><span class="grow">' +
        e(a.name) +
        '<br><small>' +
        a.count +
        ' records</small></span>' +
        qty(a) +
        '</label>',
    )
    .join('');
  const warning =
    'No supported quantities. Export explicit base quantities with SI units or import a CSV schedule.';
  dialog(
    'IFC model · ' + file.name,
    '<div class="model-grid" style="display:flex;gap:16px;align-items:flex-start;min-width:0;width:100%;box-sizing:border-box"><div id="modelView" style="position:relative;flex:1 1 62%;min-width:0;height:clamp(290px,57vh,540px);overflow:hidden;box-sizing:border-box">Loading geometry…</div><div class="stack" style="flex:0 1 340px;min-width:0;box-sizing:border-box"><div class="flow"><h3 class="grow">Quantity sets</h3>' +
      unitPicker() +
      '</div><p class="muted tiny">Choose one measure per scope. Check for overlapping gross and net totals. Selecting a model element only identifies it.</p><div class="stack" style="max-height:42vh;overflow:auto">' +
      (choices || warning) +
      '</div></div></div>',
    (x) => {
      const data = options.filter((a, i) => x[i]);
      if (!options.length) return;
      if (!data.length) throw Error('Select at least one quantity.');
      addImported(data, file.name);
    },
    options.length ? 'Import selection' : 'Close preview',
  );
  const host = $('#modelView');
  try {
    await showModel(file, host);
  } catch (err) {
    console.warn(err.message);
    host.textContent = '3D preview unavailable. Check WebGL 2 support and the IFC geometry.';
  }
}
