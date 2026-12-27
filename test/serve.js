// Tiny static server for playtesting: node test/serve.js [port]
const http = require('http'), fs = require('fs'), path = require('path'), root = path.resolve(__dirname, '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (!f.startsWith(root)) { r.writeHead(403); return r.end(); } fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(f)] || 'text/plain', 'cache-control': 'no-store' }); r.end(e ? 'not found' : d); }); }).listen(+process.argv[2] || 8766, '127.0.0.1');
