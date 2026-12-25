// Pack the source tree as a portable HTML file without a server or CDNs.
const fs = require('node:fs');
const read = (file) => fs.readFileSync(String(file).split('?')[0], 'utf8'); // strip ?v= cache-bust
const js = (name) => read(name).replace(/<\/script/gi, '<\\/script');
const loads = read('index.html')
  .replace(
    /<link rel="stylesheet" href="([^"]+)"\s*\/?>/g,
    (_, name) => '<style>' + read(name) + '</style>',
  )
  .replace(/<script src="([^"]+)"><\/script>/g, (_, name) => '<script>\n' + js(name) + '\n</script>');
if (/<(?:script src=|link rel="stylesheet")/.test(loads)) throw Error('Unbundled local dependency');
const notices = fs
  .readdirSync('vendor')
  .filter((n) => n.includes('LICENSE'))
  .map((n) => n + '\n' + read('vendor/' + n))
  .join('\n\n');
const licenses = read('NOTICE.md') + '\n\n' + notices;
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync(
  'dist/YorkQS.html',
  loads.replace(
    '</body>',
    () =>
      '<script type="text/plain" id="third-party-notices">' +
      licenses.replace(/<\/script/gi, '<\\/script') +
      '</script></body>',
  ),
);
