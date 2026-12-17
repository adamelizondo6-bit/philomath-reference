// A small static server that behaves like GitHub Pages for this site (path prefix, ETag, max-age=600)
// and can be told to fail, hang, or serve another release, so service worker behaviour can be tested.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.md': 'text/markdown; charset=utf-8' };
function create(root) {
  const st = { root, mode: 'up', filter: null, log: [], prefix: '/philomath-reference/', maxAge: 600, hung: new Set() };
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    let verdict = st.mode;
    if (st.filter) { const v = st.filter(u, req); if (v) verdict = v; }
    st.log.push({ path: u.pathname + u.search, verdict, dest: req.headers['sec-fetch-dest'] || '', cond: !!req.headers['if-none-match'] });
    if (verdict === 'down') { req.socket.destroy(); return; }
    if (verdict === 'hang') { st.hung.add(req.socket); req.socket.on('close', () => st.hung.delete(req.socket)); return; }
    if (u.pathname === st.prefix.slice(0, -1)) { res.writeHead(301, { Location: st.prefix }); res.end(); return; }
    if (!u.pathname.startsWith(st.prefix)) { res.writeHead(404, { 'Content-Type': 'text/html' }); res.end('<h1>404</h1>'); return; }
    let rel = decodeURIComponent(u.pathname.slice(st.prefix.length)) || 'index.html';
    if (rel.endsWith('/')) rel += 'index.html';
    const file = path.join(st.root, rel);
    if (!file.startsWith(st.root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404, { 'Content-Type': 'text/html' }); res.end('<h1>404</h1>'); return; }
    const buf = fs.readFileSync(file);
    const etag = '"' + crypto.createHash('sha1').update(buf).digest('hex').slice(0, 16) + '"';
    const headers = { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'max-age=' + st.maxAge, 'ETag': etag };
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); res.end(); return; }
    res.writeHead(200, headers); res.end(buf);
  });
  st.set = (mode, filter) => { st.mode = mode; st.filter = filter || null; for (const s of st.hung) s.destroy(); st.hung.clear(); };
  st.listen = () => new Promise(r => server.listen(0, '127.0.0.1', () => { st.port = server.address().port; st.base = 'http://127.0.0.1:' + st.port + st.prefix; r(st); }));
  st.close = () => new Promise(r => { for (const s of st.hung) s.destroy(); server.close(() => r()); if (server.closeAllConnections) server.closeAllConnections(); });
  st.count = (re, since) => st.log.slice(since || 0).filter(l => re.test(l.path)).length;
  return st;
}
module.exports = { create };
if (require.main === module) { const s = create(path.resolve(process.argv[2] || path.join(__dirname, '..'))); s.listen().then(() => console.log(s.base)); }
