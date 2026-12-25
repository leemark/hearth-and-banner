// real-time run: node rt.js outPrefix  -> frame timings with real rAF through the actual index.html
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const root = path.join(__dirname, '..', '..'), out = process.argv[2], size = process.argv[3] || '1920,1080';
const inject = '<script src="/test/view/rt-page.js"></script>';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hbv')); let ch;
const srv = http.createServer((q, r) => {
  if (q.method === 'POST') { let b = []; q.on('data', d => b.push(d)); q.on('end', () => { const t = Buffer.concat(b); r.end(); if (q.url.startsWith('/img')) fs.writeFileSync(out + q.url.slice(4) + '.png', Buffer.from(t.toString().split(',')[1], 'base64')); else console.log(t.toString()); if (q.url === '/done') { ch.kill(); srv.close(); setTimeout(() => process.exit(), 500); } }); return; }
  const f = path.join(root, decodeURIComponent(q.url.split('?')[0]) === '/' ? 'index.html' : decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(root) || !fs.existsSync(f)) { r.statusCode = 404; return r.end(); }
  let b = fs.readFileSync(f); if (f.endsWith('index.html')) b = b.toString() + inject; r.setHeader('content-type', { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(f)] || 'application/octet-stream'); r.end(b);
}).listen(0, '127.0.0.1', () => { ch = cp.spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-first-run', '--user-data-dir=' + dir, '--window-size=' + size, 'http://127.0.0.1:' + srv.address().port + '/'], { stdio: 'ignore' }); });
setTimeout(() => { console.log('timeout'); if (ch) ch.kill(); process.exit(1); }, 90000);
