'use strict';
/* The three new wings of a town centre and the painted invitations at the World Council.
   These are ornaments on the existing footprint, so even a full old town has space for them. */
(function (root) {
  const ink = '#492e26', cream = '#ffe9ad', gold = '#e6a33a', roof = '#36495a', moss = '#477344';
  const pictures = new Map(), wings = new Map();
  function paint(g) {
    g.lineJoin = 'round'; g.lineCap = 'round';
    const path = (pts, c, edge = ink, w = .9) => {
      g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
      if (c) { g.closePath(); g.fillStyle = c; g.fill(); } if (edge) { g.strokeStyle = edge; g.lineWidth = w; g.stroke(); }
    };
    const line = (pts, c = ink, w = 1) => path(pts, null, c, w);
    const oval = (x, y, w, h, c, edge) => {
      g.beginPath(); g.ellipse(x, y, w, h, 0, 0, 2 * Math.PI); g.fillStyle = c; g.fill();
      if (edge) { g.strokeStyle = edge; g.lineWidth = .8; g.stroke(); }
    };
    const glow = (x, y, r) => {
      const l = g.createRadialGradient(x, y, 0, x, y, r);
      l.addColorStop(0, '#fff9a8'); l.addColorStop(.37, '#ffb541b2'); l.addColorStop(1, '#ff973000'); oval(x, y, r, r, l);
    };
    return { path, line, oval, glow };
  }
  // The same models are used for the proposals and on the map. Cache the masonry, not the moving crowd.
  function wing(id, stage, busy, col) {
    const key = [id, stage, busy, col].join('|'); if (wings.has(key)) return wings.get(key);
    const cv = document.createElement('canvas'); cv.width = 176; cv.height = 240;
    const g = cv.getContext('2d'), { path, line, oval, glow } = paint(g);
    g.scale(2, 2); g.translate(44, 99);
    const drum = (x, y, r, h, top = cream, left = '#d9b48a', right = '#997660') => {
      const t = y - h, d = .47 * r;
      path([x - r, t, x, t + d, x, y + d, x - r, y], left);
      path([x, t + d, x + r, t, x + r, y, x, y + d], right);
      path([x - r, t, x, t - d, x + r, t, x, t + d], top);
    };
    const crown = (x, y, r, h) => {
      path([x - r, y, x, y - h, x, y + r * .46], '#547993');
      path([x, y + r * .46, x, y - h, x + r, y], roof);
      line([x - r, y, x, y + r * .46, x + r, y], gold, 1.5);
      line([x, y - h, x, y + r * .46], cream, .8);
      oval(x, y - h - 1, 2.1, 2.2, gold, ink);
    };
    const lamp = (x, y, r) => {
      glow(x, y, 3.2 * r); oval(x, y, r, r * 1.22, '#ff9632', ink); oval(x, y, r * .6, r, '#fff3a2');
      for (const d of [-1, 1]) line([x - r * .54, y + d * r, x + r * .54, y + d * r], ink, 1.4);
    };
    oval(3, 2, id === 'spire' ? 20 : 32, 10, '#30162155');
    if (id === 'gate') {
      path([-33, 0, -12, -11, 33, -1, 13, 11], '#b89f80');
      for (let i = 0; i < 5; i++) line([-33 + 9 * i, 2 * i, -12 + 9 * i, -11 + 2 * i], '#776256', .8);
      for (const x of [-20, 20]) {
        const y = x / 5;
        drum(x, y, 10, 5); drum(x, y - 5, 7, 10); drum(x, y - 15, 9, 3);
        if (stage >= 2) {
          drum(x, y - 18, 7, 19); drum(x, y - 37, 9, 3, cream, gold);
          line([x - 4, y - 17, x - 4, y - 34], '#fff8da', 1.5);
          if (stage === 3) { crown(x, y - 40, 10, 14); lamp(x + 4, y - 26, 3.2); }
        }
      }
      if (stage >= 2) {
        path([-20, -45, 20, -37, 13, -21, 9, -29, 4, -33, -4, -35, -9, -33, -14, -27], '#dcb98e');
        path([-25, -46, -16, -50, 25, -42, 16, -38], cream);
        path([-25, -46, 16, -38, 16, -34, -25, -42], '#b77e45');
        line([-13, -28, -9, -33, -4, -35, 4, -33, 9, -29, 13, -21], cream, 1.8);
      }
      if (stage === 3) {
        path([-9, -49, 9, -46, 9, -36, 0, -30, -9, -39], col, gold, 1.7);
        line([-6, -44, 6, -42, 4, -39, 7, -39, 6, -42, 0, -43, 0, -36, -3, -36, 3, -35], cream, 1.2);
        path([-6, -44, -8, -40, -4, -39], cream, gold, .6);
      }
    } else if (id === 'glass') {
      drum(0, 0, 29, 5); drum(0, -5, 25, 4, '#779748');
      for (let i = -2; i <= 2; i++) {
        const x = i * 8, y = -12 - (i % 2 ? 3 : 0);
        oval(x, y, 7, 9, moss, '#405324'); oval(x - 2, y - 3, 4, 6, '#8caf37');
        for (let a = 0; a < 3; a++) oval(x - 4 + a * 3, y - a % 2 * 3, 1.5, 1.5, a ? gold : '#e6612a');
      }
      if (stage >= 2) {
        for (let i = -3; i < 3; i++) {
          const point = x => [x * 8, 2 - Math.abs(x) * 3.6], high = x => [x * 7, -27 - Math.abs(x) * 1.6];
          const a = point(i), b = point(i + 1), u = high(i), v = high(i + 1);
          if (stage === 3) {
            path([...a, ...b, ...v, ...u], i < 0 ? '#80ecf277' : '#136e8988', roof);
            path([...u, ...v, 0, -46], i < 0 ? '#9beddf' : '#52a4ad', roof);
            line([u[0] + 2, u[1] + 3, a[0] + 2, a[1] - 6], '#e2fcf5cc', 1.1);
          }
          line([...a, ...u, 0, -46, ...v, ...b], roof, 1.5);
        }
        line([-24, -20, 0, -12, 24, -20], gold, 1.6); line([-21, -32, 0, -27, 21, -32], cream, 1.3);
        if (stage === 3) { drum(0, -44, 5, 5); crown(0, -50, 6, 9); }
      }
    } else {
      drum(0, 0, 17, 5); drum(0, -5, 13, 15); drum(0, -20, 15, 4);
      if (stage >= 2) {
        drum(0, -24, 10, 22); drum(0, -46, 14, 4, cream, gold);
        for (const x of [-5, 5]) { line([x, -37, x, -28], roof, 3.5); line([x, -37, x, -29], cream); }
        for (const x of [-10, 0, 10]) line([x, -50 + (!x ? 5 : 0), x, -67], roof, 2);
        if (stage === 3) { lamp(0, -58, 7); crown(0, -67, 16, 23); }
        else drum(0, -66, 13, 3);
      } else lamp(0, -27, 3);
      path([-8, -15, 0, -11, 8, -15, 8, -8, 0, -2, -8, -8], col, gold);
    }
    if (busy) {
      const y = [-19, -39, -56][stage];
      for (const x of [-16, 0, 16]) line([x, y, x, 8], '#653e28', 2.2);
      for (let i = 4; i > y; i -= 14) { line([-17, i, 17, i], ink, 3.2); line([-17, i - .5, 17, i - .5], '#ce985b', 1.9); line([-16, i, 0, i - 12, 16, i], '#946336', 1.6); }
    }
    if (wings.size >= 36) wings.clear(); wings.set(key, cv); return cv;
  }
  function centre(g, x, y, W, p, col) {
    for (const [id, dx, dy] of [['glass', -82, 76], ['spire', 84, 77], ['gate', 0, 105]]) {
      const w = W.works[id]; if (!w || !w.sides[p]) continue;
      const busy = w.sides[p].paid;
      if (w.stage || busy) g.drawImage(wing(id, w.stage, busy, col), x + dx - 44, y + dy - 99, 88, 120);
    }
  }

  const scenes = { atlas: 'stars', ports: 'strangers', lanterns: 'lanterns', orchard: 'orchard' };
  const places = { harvest: 'mill', arts: 'opera', lights: 'bandstand', stone: 'monument', keys: 'palace',
    relay: 'market', letters: 'library', rail: 'station', reunion: 'arch', circuit: 'carousel', pilgrims: 'tc',
    parade: 'station', press: 'archive', trade: 'exchange' };
  function landscape(cv, id, col) {
    const g = cv.getContext('2d'), { path, line, oval, glow } = paint(g), night = ['lights', 'rail', 'spire', 'circuit'].includes(id);
    const dusk = ['keys', 'gate', 'arts', 'reunion', 'harvest', 'letters'].includes(id);
    const sky = g.createLinearGradient(0, 0, 0, 115);
    sky.addColorStop(0, night ? '#141439' : dusk ? '#ab6470' : '#4c9abb');
    sky.addColorStop(1, night ? '#8d6295' : dusk ? '#ffdb8d' : '#ffeebe');
    g.fillStyle = sky; g.fillRect(0, 0, 560, 180);
    let seed = 17; for (const c of id) seed = 31 * seed + c.charCodeAt(0);
    const r = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
    if (night) for (let i = 0; i < 92; i++) oval(r() * 560, r() * 88, .85, .85, cream);
    const sun = id.charCodeAt(0) % 2 ? 146 : 420;
    glow(sun, 47, 72); oval(sun, 47, 22, 22, night ? '#fff7e1' : '#fff1aa');
    for (let i = 0; i < 13; i++) {
      const x = r() * 560, y = r() * 60 + 20;
      for (let j = 0; j < 6; j++) oval(x + r() * 28, y + r() * 5, r() * 35 + 3, r() * 3 + 1, night ? '#ffe3ed1f' : '#ffefc446');
    }
    for (let k = 0; k < 3; k++) {
      const pts = [-1, 180]; for (let i = -1; i <= 585; i += 18) pts.push(i, 78 + k * 24 + Math.sin(i / 57 + k * 6 + id.length) * 8 - r() * (26 - k * 10));
      path(pts.concat(584, 180), (night ? ['#565079', '#353766', '#2d3550'] : dusk ? ['#bd836b', '#836756', '#ac8c3f'] : ['#81a8a2', '#4e8474', '#8ea149'])[k], null);
    }
    path([0, 131, 228, 109, 560, 127, 560, 181, 0, 181], night ? '#242639' : dusk ? '#777239' : '#617f3c', null);
    path([0, 138, 305, 124, 560, 162, 560, 178, 290, 144, 0, 147], night ? '#61526b' : '#ceab70', null);
    for (let i = 0; i < 67; i++) {
      const x = r() * 560, y = 104 + r() * 18, h = 16 + r() * (Math.abs(x - 280) / 6);
      path([x - h * .28, y, x, y - h, x + h * .28, y], night ? '#191836' : '#294939', null);
      path([x, y - h, x - h * .27, y, x, y - 5], night ? '#364163' : '#597747', null);
    }
    for (let i = 0; i < 170; i++) {
      const x = r() * 560, y = r() * 36 + 144;
      oval(x, y, 1 + r() * 3, 1.5, night ? '#a18fbe66' : ['#cad060', '#f8ba4b', '#ac452b', '#3a5323'][i % 4]);
    }
    const house = (t, x, y, h) => {
      const s = root.ART_BUILDINGS.icon(t, col, 5), w = s.w * h / s.h;
      oval(x, y - 13, w * .49, 11, '#170c2147'); g.drawImage(s.c, x - w / 2, y - h, w, h);
    };
    house('manor', 117, 130, 64); house(dusk ? 'house' : 'clock', 454, 135, 85);
    if (places[id]) house(places[id], 280, 163, 142);
    else { const k = id === 'spire' ? 1.5 : 2; g.drawImage(wing(id, 3, false, col), 280 - 44 * k, 151 - 99 * k, 88 * k, 120 * k); }
    const flag = (x, y) => {
      line([x, y, x, y + 107], ink, 4); line([x, y, x, y + 107], gold, 2); oval(x, y, 4, 4, cream, ink);
      path([x, y + 4, x + 35, y + 7, x + 29, y + 15, x + 35, y + 23, x, y + 21], col, cream, 1.3);
    };
    flag(41, 50); flag(492, 40);
    for (const side of [1, -1]) for (let i = 0; i < 8; i++) {
      const x = side > 0 ? i * 33 : 560 - i * 33, y = 4 + (8 - Math.abs(i - 4) * 2) * 3 - 3;
      if (night) { glow(x, y + 13, 16); oval(x, y + 13, 5, 7, '#ffcf5a', '#9c4822'); }
      else path([x, y, x + 9 * side, y + 16, x + 18 * side, y], i % 3 ? i % 2 ? '#edb34c' : '#b03927' : col, '#5d4029');
      line([x, y, x + 33 * side, y + (i < 4 ? 6 : -6)], ink, 1.6);
    }
    const shade = g.createRadialGradient(280, 88, 91, 280, 88, 304);
    shade.addColorStop(0, '#2f112000'); shade.addColorStop(1, '#290f2077'); g.fillStyle = shade; g.fillRect(0, 0, 560, 180);
  }
  function picture(cv, id, col) {
    const key = id + col; let panel = pictures.get(key);
    if (!panel) {
      panel = document.createElement('canvas'); panel.width = 560; panel.height = 180;
      if (scenes[id]) root.ART_VOYAGES.scene(panel, scenes[id], col); else landscape(panel, id, col);
      if (pictures.size >= 24) pictures.clear(); pictures.set(key, panel);
    }
    cv.getContext('2d').drawImage(panel, 0, 0);
  }
  root.ART_COUNCIL = { picture, centre };
})(window);
