// node test/world/mapgen.test.js [seeds per combination, default 10]
const M = require('../../js/mapgen.js');
let bad = 0, runs = 0, worst = 0; const share = {};
const fail = (k, m) => { if (bad++ < 25) console.log('FAIL', k, m); };
for (const map of ['green', 'amber', 'dune', 'frost']) for (const W of [72, 96, 120]) for (const players of [2, 3, 4]) for (let s = 0; s < (+process.argv[2] || 10); s++) {
  const seed = s * 7919 + 13, k = [map, W, players, seed].join('/'), t0 = performance.now();
  const g = M.generate({ map, W, seed, players }); worst = Math.max(worst, runs ? performance.now() - t0 : 0); runs++;
  if (s < 3 && JSON.stringify(g) !== JSON.stringify(M.generate({ map, W, seed, players }))) fail(k, 'not deterministic');
  const blk = new Uint8Array(W * W), used = new Set(), animal = n => n.t === 'sheep' || n.t === 'deer';
  for (let i = 0; i < W * W; i++) blk[i] = g.terr[i] === 4 ? 1 : 0;
  for (const c of g.starts) { if (c.x < 6 || c.y < 6 || c.x > W - 10 || c.y > W - 10) fail(k, 'start near edge ' + c.x + ',' + c.y); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) blk[(c.y + j) * W + c.x + i] = 2; }
  for (const n of g.nodes) {
    const i = Math.floor(n.y) * W + Math.floor(n.x);
    if (!(n.x >= 0 && n.y >= 0 && n.x < W && n.y < W)) fail(k, 'out of map ' + n.t);
    if (animal(n)) continue;
    if (blk[i]) fail(k, n.t + ' on blocked tile'); if (n.x % 1 || n.y % 1) fail(k, 'non-integer'); blk[i] = 1;
  }
  const seen = new Uint8Array(W * W), st = [(g.starts[0].y + 4) * W + g.starts[0].x]; seen[st[0]] = 1;
  while (st.length) { const i = st.pop(), x = i % W; for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < W * W && !blk[j] && !seen[j]) { seen[j] = 1; st.push(j); } }
  const reach = n => { const x = Math.floor(n.x), y = Math.floor(n.y); if (animal(n)) return seen[y * W + x]; return (x && seen[y * W + x - 1]) || (x < W - 1 && seen[y * W + x + 1]) || (y && seen[(y - 1) * W + x]) || (y < W - 1 && seen[(y + 1) * W + x]); };
  for (const n of g.nodes) if (n.t !== 'tree' && !reach(n) && !(g.nodes.some(m => m.t === n.t && Math.hypot(m.x - n.x, m.y - n.y) < 3 && reach(m)))) fail(k, 'unreachable ' + n.t);
  g.starts.forEach((c, q) => {
    if (!seen[(c.y + 4) * W + c.x]) fail(k, 'start ' + q + ' cut off');
    const cx = c.x + 2, cy = c.y + 2, cnt = (t, a, b) => g.nodes.filter(n => { const o = animal(n) ? 0 : .5, d = Math.hypot(n.x + o - cx, n.y + o - cy); return n.t === t && d >= a && d <= b; }).length;
    const v = { berries: cnt('berries', 4.5, 9.6), gold: cnt('gold', 6.5, 11.8), stone: cnt('stone', 8.5, 13.6), sheep: cnt('sheep', 2, 5.2), deer: cnt('deer', 11, 17), tree: cnt('tree', 0, 16.5), close: cnt('tree', 0, 6.9) };
    if (v.berries !== 6 || v.gold < 4 || v.stone < 3 || v.sheep < 4 || v.deer < 4 || v.tree < 50 || v.close) fail(k, 'start ' + q + ' ' + JSON.stringify(v));
  });
  const S = share[map] = share[map] || { trees: 0, water: 0, n: 0 }; S.n++; S.trees += g.nodes.filter(n => n.t === 'tree').length / W / W; S.water += g.terr.filter(t => t === 4).length / W / W;
}
for (const m in share) console.log(m, 'forest', (share[m].trees / share[m].n * 100).toFixed(1) + '%', 'water', (share[m].water / share[m].n * 100).toFixed(1) + '%');
console.log(runs, 'maps,', bad, 'failures, slowest', worst.toFixed(0) + 'ms'); process.exit(bad ? 1 : 0);
