// Optional maintenance step. End users already have the vendored runtime.
const fs = require('node:fs'),
  path = require('node:path'),
  z = require('node:zlib');
const root = process.env.YORK_MODULES || path.resolve('node_modules');
const es = require(path.join(root, 'esbuild'));
const three = es.buildSync({
  stdin: {
    contents:
      "export * from 'three'; export { OrbitControls } from 'three/addons/controls/OrbitControls.js'",
    resolveDir: root,
  },
  write: false,
  bundle: true,
  minify: true,
  format: 'esm',
  nodePaths: [root],
}).outputFiles[0].contents;
const map = [
  three,
  ...['web-ifc/web-ifc-api.js', 'web-ifc/web-ifc.wasm'].map((p) => fs.readFileSync(path.join(root, p))),
];
fs.writeFileSync(
  'vendor/model.js',
  '// three@0.179.1 and web-ifc@0.0.72. See licenses in vendor.\nconst modelCode=' +
    JSON.stringify(map.map((m) => z.gzipSync(m, { level: 9 }).toString('base64'))) +
    ';\n',
);
fs.copyFileSync(path.join(root, 'dxf-parser/dist/dxf-parser.js'), 'vendor/dxf.js');
