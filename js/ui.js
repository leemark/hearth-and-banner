'use strict';
/* HUD, menus, tooltips, adviser. Talks to the game only through GAME.cmd and VIEW's selection state. */
(function () {
  const D = window.DATA, $ = s => document.querySelector(s);
  const has = n => typeof window[n] !== 'undefined' && window[n];
  const V = () => has('VIEW') || {}, G = () => has('GAME') || {};
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem('hb.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('hb.' + k, JSON.stringify(v)); } catch (e) { /* storage blocked */ } },
  };
  const touch = () => matchMedia('(pointer:coarse)').matches;
  const KEYS = 'QWERTASDFGZXCVB';
  const snd = n => { try { has('AUDIO') && AUDIO.ui(n); } catch (e) { /* sound is optional */ } };

  /* ---------- icons: 32x32, inked outline, hand-cut shapes ---------- */
  const I = {
    edit: '<path fill="#ffdc87" d="M4 28l2-8L23 3q2-2 4 0l2 2q2 2 0 4L12 26z"/><path d="M6 20l6 6m7-19 6 6M9 23l13-13"/><path fill="#6a3b24" d="M4 28l1-4 3 3z"/>',
    f: '<path d="M16 30V11" stroke="#8a5a1c" stroke-width="2.4"/><g fill="#eebc4a"><path d="M16 2c3 3 3 6 0 9-3-3-3-6 0-9z"/><path d="M15 15c-5 0-7-2-7-6 4 0 7 2 7 6zM17 15c5 0 7-2 7-6-4 0-7 2-7 6z"/><path d="M15 21c-5 0-7-2-7-6 4 0 7 2 7 6zM17 21c5 0 7-2 7-6-4 0-7 2-7 6z"/><path d="M15 27c-5 0-7-2-7-6 4 0 7 2 7 6zM17 27c5 0 7-2 7-6-4 0-7 2-7 6z"/></g>',
    w: '<path fill="#8c5630" d="M8 18 23 9l5 8-15 9z"/><path d="m13 18 9-5M15 22l9-5" stroke-width="1.2"/><ellipse cx="9.5" cy="22" rx="5" ry="5.6" fill="#e0b57c" transform="rotate(-30 9.5 22)"/><ellipse cx="9.5" cy="22" rx="2" ry="2.4" fill="none" stroke-width="1.2"/>',
    g: '<ellipse cx="13" cy="24" rx="9" ry="4.5" fill="#b9791d"/><ellipse cx="13" cy="21" rx="9" ry="4.5" fill="#efb93a"/><circle cx="20" cy="12" r="8.5" fill="#f3c44a"/><circle cx="20" cy="12" r="5.4" fill="#dc9d28" stroke-width="1"/><path d="M17.5 12.5 20 9l2.5 3.500L20 15z" fill="#fbe28d" stroke-width=".8"/>',
    s: '<path fill="#9d9a97" d="M3 25 7 13l8-6 9 3 5 10-3 6H6z"/><path fill="#cbc7c0" d="m7 13 8-6 9 3-7 6z" stroke-width="1"/><path fill="none" d="m17 16-2 10M17 16l12 4" stroke-width="1"/>',
    pop: '<path fill="#c9553a" d="M2 17 16 5l14 12-3 2-11-9-11 9z"/><path fill="#ead5a8" d="M6 18 16 10l10 8v10H6z"/><path fill="#6b4024" d="M13 28v-7a3 3 0 0 1 6 0v7z"/>',
    die: '<g transform="rotate(-12 16 16)"><rect x="4" y="4" width="24" height="24" rx="5" fill="#f8d887"/><g fill="#482335" stroke="none"><circle cx="10" cy="10" r="2.1"/><circle cx="22" cy="10" r="2.1"/><circle cx="16" cy="16" r="2.1"/><circle cx="10" cy="22" r="2.1"/><circle cx="22" cy="22" r="2.1"/></g></g>',
    idle: '<circle cx="12" cy="12" r="5" fill="#e8bd92"/><path fill="#c98a3a" d="M5 11c1-7 13-7 14 0-4-2-10-2-14 0z"/><path fill="#7a9a58" d="M3 29c0-8 4-11 9-11s9 3 9 11z"/><path d="M21 5h6l-6 7h6" fill="none" stroke="#f1e6cf" stroke-width="2.4"/>',
    menu: '<g fill="#e7bd68"><path d="M4 6h24v4H4zM4 14h24v4H4zM4 22h24v4H4z"/></g>',
    sfx: '<path fill="#e7bd68" d="M4 12h6l8-7v22l-8-7H4z"/><path d="M22 11c3 3 3 7 0 10M25 7c6 5 6 13 0 18" fill="none" stroke="#f1e6cf" stroke-width="2.2"/>',
    music: '<path fill="#e7bd68" d="M11 6 26 3v18a4 3.5 0 1 1-3-3.300V10l-9 2v12a4 3.5 0 1 1-3-3.300z"/>',
    off: '<path d="M4 28 28 4" stroke="#ff6a4a" stroke-width="3.5"/>',
    x: '<path d="m8 8 16 16M24 8 8 24" stroke="#f1e6cf" stroke-width="4"/>',
    back: '<path fill="#e7bd68" d="M14 5 3 16l11 11v-7h14v-8H14z"/>',
    turn: '<path fill="#ffdc87" d="M3 15A13 13 0 0 1 25 7l4-4v12H17l4-4A8 8 0 0 0 8 15z"/><path fill="#eeb455" d="M29 17A13 13 0 0 1 7 25l-4 4V17h12l-4 4a8 8 0 0 0 13-4z"/>',
    relocate: '<path fill="#ffdc87" d="M16 1l6 7h-4v6h6v-4l7 6-7 6v-4h-6v6h4l-6 7-6-7h4v-6H8v4l-7-6 7-6v4h6V8h-4z"/>',
    landscape: '<path fill="#f8ce74" d="M23 4a5 5 0 1 0 .01 0z"/><path fill="#669c73" d="M1 23l10-9 6 3 5-4 9 9-10 5z"/><path fill="#6dc2d5" d="M31 21c-16-3-4 5-28 4l7 5c21-1 10-7 21-7z"/><path fill="#b57d48" d="M8 13h4v11H8z"/><path fill="#91c264" d="M10 1l7 11h-3l5 6H2l5-6H4z"/>',
    water: '<path fill="#72c8e3" d="M3 17q0-4 6-10l4-5 7 10q5 9-4 12t-13-7Z"/><path d="M7 16q0 4 4 4" stroke="#d9f7ff" stroke-width="2"/><path fill="#4fa6cc" d="M2 24q3-3 8 0t9 0 11 0v5q-4-3-10 0t-11 0-7 0z"/>',
    build: '<path fill="#8c5630" d="m5 24 12-12 4 4L9 28z"/><path fill="#c9cdd2" d="m12 8 5-5c6 1 9 4 12 9l-5 5-3-3-3 1-4-4z"/>',
    walls: '<path fill="#b9b2a6" d="M3 28V9h5v4h5V9h6v4h5V9h5v19z"/><path d="M3 19h26M10 13v6M21 13v6M15 19v9M7 19v9M25 19v9" fill="none" stroke-width="1.2"/>',
    repair: '<path fill="#c9cdd2" d="M19 4a8 8 0 0 0-7 11L4 23a3.5 3.5 0 0 0 5 5l8-8a8 8 0 0 0 11-9l-5 5-5-2-1-5z"/>',
    stop: '<path fill="#d8432b" d="M10 3h12l7 7v12l-7 7H10l-7-7V10z"/><path fill="#f1e6cf" d="M9 13.500h14v5H9z"/>',
    drop: '<path fill="none" stroke="#b27a3c" stroke-width="2.6" d="M8 17C8 3 24 3 24 17"/><path fill="#c98f4d" d="M4 16h24l-4 13H8z"/><path d="M5 20h22M7 24h18M12 16l1 13M20 16l-1 13" fill="none" stroke-width="1.1"/>',
    amove: '<path fill="#d9dde0" d="M27 3 12 15l5 5L29 5z"/><path fill="#d9a441" d="m9 13 10 10-2.5 2.500L6.5 15.500z"/><path fill="#8c5630" d="m10 18 4 4-7 7-4-4z"/><path fill="#d8432b" d="m22 20 7 4.5-7 4.500z"/>',
    del: '<path fill="#e8dcc2" d="M16 3C8 3 4 8 4 14c0 4 2 6 4 7v6h16v-6c2-1 4-3 4-7 0-6-4-11-12-11z"/><path fill="#34182a" d="M8 14a3.5 3.5 0 1 1 7 0 3.5 3.5 0 0 1-7 0zM17 14a3.5 3.5 0 1 1 7 0 3.5 3.5 0 0 1-7 0zM16 18l2 4h-4z"/><path d="M13 27v-3M19 27v-3" />',
    rally: '<path fill="#8c5630" d="M7 3h3v27H7z"/><path fill="#d8432b" d="M10 5c6-3 10 4 18 0v12c-8 4-12-3-18 0z"/>',
    armor: '<path fill="#aeb6bd" d="m10 4-7 5 3 7 3-1v13h14V15l3 1 3-7-7-5c-2 4-10 4-12 0z"/><path d="M16 8v20M9 19h14" fill="none" stroke-width="1.2"/>',
    cart: '<path fill="#b27a3c" d="M3 9h21l-3 11H7z"/><path d="M24 9h6" stroke="#8c5630" stroke-width="3"/><circle cx="13" cy="22" r="6" fill="#d9a441"/><circle cx="13" cy="22" r="1.8" fill="#34182a"/><path d="M13 16v12M7 22h12" stroke-width="1.3"/>',
    axe: '<path fill="#8c5630" d="m6 29-3-3L20 7l4 4z"/><path fill="#ccd2d6" d="M15 6c4-4 9-4 13-2 1 6 1 11-3 15-1-5-5-9-10-13z"/>',
    grain: '<path fill="#8c5630" d="M4 20h15l8-14 3 2-9 17H4z"/><path fill="#c3c9ce" d="M3 20h11l-3 10c-5-1-8-5-8-10z"/><path d="M2 30h28" stroke="#d9a441" stroke-width="2.2"/>',
    pick: '<path fill="#8c5630" d="m14 11 4-1 3 20h-4z"/><path fill="#c3c9ce" d="M2 14C8 3 23 1 30 9c-8-2-18-1-28 5z"/>',
    sword: '<path fill="#d9dde0" d="M28 3 12 15l5 5L29 4z"/><path fill="#d9a441" d="m8 13 11 11-3 3L5 16z"/><path fill="#8c5630" d="m9 19 4 4-6 6-4-4z"/>',
    bow: '<path d="M8 3c17 2 21 14 21 21" fill="none" stroke-width="5"/><path d="M8 3c17 2 21 14 21 21" fill="none" stroke="#b27a3c" stroke-width="2.8"/><path d="M8 3 29 24" stroke="#f1e6cf" stroke-width="1.2"/><path fill="#d9dde0" d="M27 5l-8 2 2 1.500L6 24l-3 1 1 3 3 1 1-3L23.5 10.5 25 13z"/>',
    shield: '<path fill="#d8432b" d="M16 3 28 7c0 11-4 18-12 23C8 25 4 18 4 7z"/><path fill="#d9a441" d="M14 4h4v25l-2 1-2-1zM5 12h22v4H5z" stroke-width="1"/>',
    horse: '<path fill="#a8683a" d="M8 29c0-8 3-10 2-14L4 18l-2-4 9-9 1-3 3 3c9 0 14 9 13 24z"/><path fill="#4a2a1a" d="M15 5c9 0 14 9 13 24h-5c1-10-1-19-8-24z"/><circle cx="11" cy="10" r="1.2" fill="#22100f"/>',
    tower: '<path fill="#b9b2a6" d="M7 3h4v3h3V3h4v3h3V3h4v8l-3 3v15H10V14l-3-3z"/><path fill="#34182a" d="M14 29v-6a2 2 0 0 1 4 0v6z"/>',
    crown: '<path fill="#efb93a" d="M3 9l7 6 6-10 6 10 7-6-3 17H6z"/><path fill="#d8432b" d="M6 23h20v4H6z"/>',
    lock: '<path d="M10 15v-4a6 6 0 0 1 12 0v4" fill="none" stroke-width="5"/><path d="M10 15v-4a6 6 0 0 1 12 0v4" fill="none" stroke="#c9cdd2" stroke-width="2.6"/><path fill="#d9a441" d="M6 14h20v14H6z"/><path fill="#34182a" d="M14.5 19h3v5h-3z"/>',
    hourglass: '<path fill="#e9dfc6" d="M8 5h16c0 7-5 8-5 11s5 4 5 11H8c0-7 5-8 5-11S8 12 8 5z"/><path fill="#d9a441" d="M10 26c1-4 4-5 6-5s5 1 6 5z"/><path fill="#8c5630" d="M6 3h20v3H6zM6 26h20v3H6z"/>',
    patrol: '<path d="M6 11h17M26 21H9" fill="none" stroke-width="6"/><path d="M6 11h17M26 21H9" fill="none" stroke="#e7bd68" stroke-width="3.4"/><path fill="#d8432b" d="m21 5 8 6-8 6z"/><path fill="#f1e6cf" d="m11 15-8 6 8 6z"/>',
    hold: '<path fill="#4f7fb4" d="M16 3 27 7c0 10-4 16-11 21C9 23 5 17 5 7z"/><path fill="#f1e6cf" d="M14 8h4v5h5v4h-5v6h-4v-6H9v-4h5z" stroke-width="1"/><path d="M3 30h26" stroke="#d9a441" stroke-width="3"/>',
    shelter: '<path fill="#b9b2a6" d="M4 5h5v3h4V5h6v3h4V5h5v24H4z"/><path fill="#34182a" d="M10 29V19a6 6 0 0 1 12 0v10z"/><path fill="#e7bd68" d="M14 15h4v6h4l-6 7-6-7h4z"/>',
    out: '<path fill="#b9b2a6" d="M4 5h5v3h4V5h6v3h4V5h5v24H4z"/><path fill="#34182a" d="M10 29V19a6 6 0 0 1 12 0v10z"/><path fill="#e7bd68" d="M14 29h4v-6h4l-6-7-6 7h4z"/>',
    bell: '<path d="M12 5a4 4 0 0 1 8 0" fill="none" stroke="#8c5630" stroke-width="3"/><path fill="#efb93a" d="M16 4c7 0 8 6 8 12 0 4 2 6 4 8H4c2-2 4-4 4-8 0-6 1-12 8-12z"/><path fill="#b9791d" d="M4 24h24v3H4z"/><circle cx="16" cy="28.5" r="2.5" fill="#8c5630"/>',
    heal: '<path fill="#f1e6cf" d="M12 3h8v9h9v8h-9v9h-8v-9H3v-8h9z"/><path fill="#d8432b" d="M14 6h4v8h8v4h-8v8h-4v-8H6v-4h8z" stroke-width="1"/>',
    cry: '<path fill="#e9dfc6" d="M3 12c6 5 11 3 19-7l7 10c-9 8-20 10-26-3z"/><path fill="#d9a441" d="m20 6 3-3 8 12-3 2z"/><path d="M7 21c0 5 8 6 12 1" fill="none" stroke="#d8432b" stroke-width="2.6"/>',
    strike: '<path fill="#8c5630" d="m14 3 4 0v17h-4z"/><path fill="#c9cdd2" d="M6 12h20v10H6z"/><path fill="none" stroke="#f3c44a" stroke-width="2.4" d="m16 24-3 3 4 2-2 2M7 25l-4 4M25 25l4 4"/>',
    light: '<path fill="#f3a53a" d="M16 2c2 7 10 10 10 18 0 6-4 10-10 10S6 26 6 20c0-4 2-6 4-9 1 2 2 3 3 3 1-4 0-8 3-12z"/><path fill="#fbe9a8" d="M16 15c1 4 5 5 5 9 0 3-2 5-5 5s-5-2-5-5c0-4 4-5 5-9z" stroke-width="1"/>',
    book: '<path fill="#8c3a2c" d="M3 7c5-3 10-2 13 1 3-3 8-4 13-1v20c-5-3-10-2-13 0-3-2-8-3-13 0z"/><path fill="#f1e6cf" d="M5 6c5-2 9-1 11 2v17c-3-2-7-3-11-1zM27 6c-5-2-9-1-11 2v17c3-2 7-3 11-1z"/><path d="M8 11l5 1M8 15l5 1M8 19l5 1M24 11l-5 1M24 15l-5 1M24 19l-5 1" stroke="#8c6a4a" stroke-width="1.3"/>',
    leaf: '<path fill="#7da24c" d="M28 3C12 3 5 10 5 19c0 3 1 5 3 7 12 1 20-6 20-23z"/><path d="M4 29C10 19 16 13 23 8" stroke-width="1.8"/><path d="M12 19l1-6M16 15l7 1M10 22l8 1" stroke-width="1.1"/>',
    pot: '<path fill="#c26a3c" d="M11 4h10v3l-2 3c6 2 8 6 8 10 0 5-3 8-6 9H11c-3-1-6-4-6-9 0-4 2-8 8-10l-2-3z"/><path d="M6 17c7 3 13 3 20 0M6 21c7 3 13 3 20 0" stroke="#f3d08a" stroke-width="2"/>',
    scroll: '<path fill="#f1e2bb" d="M8 4h18c-3 1-3 4-3 6v14c0 3-1 5-4 5H5c3-1 3-3 3-5z"/><path fill="#d9b978" d="M8 4c-4 0-5 5-1 6h1zM19 29c4 0 5-5 1-6H10c1 3 0 6-5 6z"/><path d="M11 11h9M11 15h9M11 19h7" stroke-width="1.3"/>',
    road: '<path fill="#9d9a97" d="M12 3h8l9 26H3z"/><path d="M16 5v4M16 13v5M16 22v6" stroke="#f1e6cf" stroke-width="2.4"/>',
    men: '<circle cx="10" cy="10" r="4.5" fill="#e8bd92"/><circle cx="22" cy="10" r="4.5" fill="#d9a477"/><path fill="#4f7fb4" d="M2 28c0-8 3-12 8-12s8 4 8 12z"/><path fill="#d8432b" d="M14 28c0-8 3-12 8-12s8 4 8 12z"/>',
    star: '<path fill="#f3c44a" d="M16 2l4 10 10 1-8 7 3 10-9-6-9 6 3-10-8-7 10-1z"/>',
    hands: '<path fill="#e8bd92" d="M2 12l7-4 7 3 7-3 7 4-3 9-8 7c-2 1-4 1-6 0l-8-7z"/><path d="M16 11l-5 5c2 2 4 1 6-1l7 7M12 23l2 2M16 21l3 3" stroke-width="1.4"/><path fill="#4f7fb4" d="M1 10l5-3 3 11-4 2z"/><path fill="#d8432b" d="M31 10l-5-3-3 11 4 2z"/>',
    flask: '<path fill="#e9dfc6" d="M12 3h8v3h-1v7l8 13c1 2 0 4-2 4H7c-2 0-3-2-2-4l8-13V6h-1z"/><path fill="#4f8fb4" d="M10.500 19h11l4.500 7c1 2 0 3-1 3H7c-1 0-2-1-1-3z" stroke-width="1"/><circle cx="14" cy="24" r="1.6" fill="#e9f4f6" stroke-width="1"/><circle cx="19" cy="22" r="1.1" fill="#e9f4f6" stroke-width="1"/>',
    ship: '<path fill="#8c5630" d="M3 21h26l-4 8H8z"/><path fill="#f1e6cf" d="M15 3c-7 4-9 9-10 15h10zM18 6c5 3 8 7 9 12h-9z"/><path d="M16.500 2v19" stroke="#8c5630" stroke-width="2.2"/><path fill="#d8432b" d="M17 2h6l-2 2 2 2h-6z" stroke-width="1"/>',
    compass: '<circle cx="16" cy="16" r="13" fill="#d9a441"/><circle cx="16" cy="16" r="9.500" fill="#f1e6cf"/><path fill="#d8432b" d="m16 7 3.500 9h-7z"/><path fill="#4f7fb4" d="m16 25 3.500-9h-7z"/>',
    gear: '<path fill="#c9a24f" d="M13.500 2h5l.8 4 3 1.200 3.400-2.300 3.400 3.400L26.800 11.700 28 14.700l4 .8v1l-4 .8-1.200 3 2.300 3.400-3.400 3.400-3.400-2.300-3 1.200-.8 4h-5l-.8-4-3-1.200-3.400 2.300-3.400-3.400 2.300-3.400-1.200-3-4-.8v-1l4-.8 1.200-3-2.300-3.400 3.400-3.400 3.400 2.300 3-1.200z"/><circle cx="16" cy="16" r="5" fill="#34182a"/>',
    cannon: '<path fill="#6a6f7e" d="M3 14 25 5l4 7L8 22c-4 1-7-5-5-8z"/><path fill="#d9a441" d="m23 5.500 3-1.500 4.500 8-3 1.500z"/><path fill="#8c5630" d="M4 21h15l3 6H2z"/><circle cx="13" cy="24" r="5.500" fill="#a8683a"/><circle cx="13" cy="24" r="1.6" fill="#22100f"/>',
    musket: '<path fill="#8c5630" d="M2 25 9 17l14-11 2 2.500L12 20l-6 8z"/><path fill="#c9cdd2" d="M13 13 28 2l1.500 2L15 15z"/><path fill="#d9a441" d="m13 13 3-1 1 3-3 1z"/><path d="M13 19c1 2 3 1 3-1" stroke-width="1.5"/>',
    rail: '<path d="M11 3 4 29M21 3l7 26" stroke="#22100f" stroke-width="5"/><path d="M9 8h14M7.500 15h17M6 22h20" stroke="#8c5630" stroke-width="4"/><path d="M11 3 4 29M21 3l7 26" stroke="#c9ced8" stroke-width="2.6"/>',
    train: '<path fill="#3f7ec8" d="M3 8h9v14H3z"/><path fill="#34182a" d="M1 5h13v3.500H1zM23 5h4v7h-4z"/><path fill="#5b7a72" d="M12 12h16c2 2 2 8 0 10H12z"/><path fill="#ffe2a0" d="M5.500 10.500H10V15H5.500z" stroke-width="1"/><path fill="#d9a441" d="M16 12h2.500v10H16z" stroke-width="1"/><circle cx="8" cy="24.500" r="4" fill="#c9a24f"/><circle cx="17.500" cy="25.500" r="3" fill="#c9a24f"/><circle cx="25" cy="25.500" r="3" fill="#c9a24f"/>',
    crate: '<path fill="#c08c52" d="M4 8h24v19H4z"/><path d="M4 13h24M4 22h24M8 13l16 9M9 8v5M23 8v5M9 22v5M23 22v5" stroke-width="1.5"/>',
    check: '<path d="m6 17 7 7L27 8" fill="none" stroke="#a9c66a" stroke-width="4.5"/>',
  };
  const ic = (n, cls) => `<svg class="ic ${cls || ''}" viewBox="0 0 32 32" aria-hidden="true"><g stroke="#22100f" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" fill="none">${I[n] || I.shield}</g></svg>`;
  const CREST = {
    thornwick: ['#3f6b3a', '<path fill="#e9dfc6" d="M16 6l7 9h-4l5 7h-6v5h-4v-5H8l5-7H9z"/>'],
    sunmere: ['#2f6f8f', '<circle cx="16" cy="13" r="5" fill="#f3c44a"/><path d="M6 21c3-3 5 3 10 0s7 3 10 0" stroke="#e9dfc6" stroke-width="2.6"/>'],
    karhold: ['#6a5a78', '<path fill="#e9dfc6" d="m6 23 7-14 4 7 3-4 6 11z"/>'],
    eshar: ['#b4552a', '<path fill="#e9dfc6" d="M11 25c0-6 2-7 1-10l-4 2-1-3 6-6 1-2 2 2c6 0 9 7 8 17z"/>'],
  };
  const crest = id => `<svg class="crest" viewBox="0 0 32 34" aria-hidden="true"><g stroke="#22100f" stroke-width="1.4" stroke-linejoin="round" fill="none"><path fill="${CREST[id][0]}" stroke="#d9a441" stroke-width="2" d="M3 3h26v13c0 8-6 13-13 16C9 29 3 24 3 16z"/>${CREST[id][1]}</g></svg>`;
  function mapArt(id) {
    const p = D.MAPS[id].pal, c = a => `rgb(${a})`;
    const leaf = { green: '#3f6a34', amber: '#c0662a', dune: '#5f8a3c', frost: '#47705f' }[id];
    const tree = (x, y, s) => `<path d="M${x} ${y - 13 * s}l${5 * s} ${11 * s}h-${10 * s}z" fill="${leaf}" stroke="#22100f" stroke-width="1"/><path d="M${x} ${y - 2 * s}v${3 * s}" stroke="#4a2a1a" stroke-width="2"/>`;
    const n = { green: [[20, 21], [27, 18], [58, 19]], amber: [[17, 23], [24, 19], [31, 16], [38, 13], [58, 22], [65, 25]], dune: [[61, 23]], frost: [[21, 22], [28, 17], [36, 14], [63, 24]] }[id];
    return `<svg viewBox="0 0 84 50" aria-hidden="true"><path d="M42 5 81 25 42 45 3 25z" fill="${c(p.c)}" transform="translate(0 4)"/><path d="M42 5 81 25 42 45 3 25z" fill="${c(p.a)}"/><path d="M42 5 61 15 38 28 18 18z" fill="${c(p.b)}" opacity=".7"/><path d="M30 31c4-6 16-9 24-5s2 9-6 12-22-1-18-7z" fill="${c(p.sand)}"/><path d="M33 31c4-4 13-6 18-3s1 6-5 8-16-1-13-5z" fill="${c(p.w1)}"/>${n.map(t => tree(t[0], t[1], .85)).join('')}</svg>`;
  }

  /* ---------- sprites cut from ART, trimmed and cached ---------- */
  const cuts = new Map();
  function sprite(k, t, color, age, extra) {
    const key = [k, t, color, age, extra?.lv, extra?.seed].join();
    if (cuts.has(key)) return cuts.get(key);
    let sp = null;
    try {
      if (k === 'u' && t === 'train') sp = has('ART_RAILS') ? ART_RAILS.car('engine', color, 1, 0) : null; else if (k === 'u' && has('ART_UNITS')) sp = ART_UNITS.get(t, color, age, Math.PI * .42, 'idle', 0, extra || {});
      else if (k === 's' && has('ART_BUILDINGS') && ART_BUILDINGS.site) sp = ART_BUILDINGS.site(t, color, age);
      else if (k === 'b' && has('ART_BUILDINGS')) sp = ART_BUILDINGS.get(t, color, age, { prog: 1, seed: extra?.seed ?? 1, food: 1, nb: t === 'palisade' || t === 'wall' || t === 'gate' ? 3 : 0, icon: true });
      else if (k === 'r' && has('ART_TERRAIN')) sp = ART_TERRAIN.node(sim, extra.n);
    } catch (e) { sp = null; }
    if (!sp || !sp.c) return null;
    const c = sp.c, r = { c, x: 0, y: 0, w: c.width, h: c.height };
    try {
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
      for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 70) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 > x0) { r.x = x0; r.y = y0; r.w = x1 - x0 + 1; r.h = y1 - y0 + 1; }
    } catch (e) { /* keep the full canvas */ }
    if (k !== 'r') cuts.set(key, r);
    return r;
  }
  function paint(cv, k, t, color, age, extra) {
    const g = cv.getContext('2d'), W = cv.width, H = cv.height; g.clearRect(0, 0, W, H);
    const s = sprite(k, t, color, age, extra);
    if (!s) { // art not available: a lettered shield
      g.fillStyle = color || '#777'; g.strokeStyle = '#22100f'; g.lineWidth = W / 26;
      g.beginPath(); g.moveTo(W * .2, H * .16); g.lineTo(W * .8, H * .16); g.lineTo(W * .8, H * .55); g.quadraticCurveTo(W * .75, H * .8, W * .5, H * .92); g.quadraticCurveTo(W * .25, H * .8, W * .2, H * .55); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#f1e6cf'; g.font = `700 ${H * .36}px serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t.slice(0, 2), W / 2, H * .5); return;
    }
    const pad = W * .05, f = Math.min((W - pad * 2) / s.w, (H - pad * 2) / s.h, k === 'u' ? 2.6 : 9);
    g.imageSmoothingQuality = 'high';
    g.drawImage(s.c, s.x, s.y, s.w, s.h, (W - s.w * f) / 2, k === 'u' ? H - pad - s.h * f : (H - s.h * f) / 2, s.w * f, s.h * f);
  }

  /* ---------- state ---------- */
  let sim = null, page = 'orders', cmds = [], armed = 0, lastSel = '', lastAlert = null, ended = false, steps = [], advSig = '', cyc = {}, said = {}, dialogKind = '', focusBack = null;
  const prefs = Object.assign({ sfx: .8, music: .5, sfxOn: true, musicOn: true }, store.get('prefs', {}));
  const form = Object.assign({ map: 'green', size: 'medium', opponents: 1, level: 'easy', people: 'thornwick', rich: false, mode: 'peace' }, store.get('form', {}));
  if (!['stand', 'conquest'].includes(form.mode)) form.mode = 'peace';
  if (!D.MAPS[form.map]) form.map = 'green'; if (!D.SIZES[form.size]) form.size = 'medium'; if (!D.LEVELS[form.level]) form.level = 'easy'; if (!D.PEOPLES[form.people]) form.people = 'thornwick';
  let ME = 0; // your number among the players: 0, or 1 as a guest in a friend's world
  const me = () => sim.players[ME], my = () => PC().of(sim, ME), NT = () => (has('NET') && NET.active ? NET : null);
  const townName = (p = ME) => G().townName ? G().townName(p) : '';
  const friendName = () => names(1 - ME) + (townName(1 - ME) ? ' of ' + townName(1 - ME) : '');
  const set = (el, k, v) => { if (el['_' + k] !== v) { el['_' + k] = v; if (k === 'html') el.innerHTML = v; else if (k === 'text') el.textContent = v; else if (k === 'w') el.style.width = v; else if (k === 'hidden') el.hidden = v; else if (k === 'cls') el.className = v; else el.setAttribute(k, v); } };
  const time = s => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
  const dt = () => (has('SIM') && SIM.DT) || .05;
  const num = v => Math.round(v * 10) / 10;
  const selEnts = () => { const es = (V().sel || []).map(id => sim.ents.get(id)).filter(e => e && !(e.k !== 'r' && e.hp <= 0)); return es.length > 1 ? es.filter(e => e.k === 'u' || e.k === 'b') : es; };
  const lvOf = e => (e.t === 'hero' ? { lv: e.lv || 1 } : e.t === 'house' ? { seed: e.id % 3 } : null);
  const people = () => sim.players.filter(p => !p.wild);

  function applySound() {
    if (!has('AUDIO')) return;
    try { AUDIO.setSfx(prefs.sfxOn ? prefs.sfx : 0); AUDIO.setMusic(prefs.musicOn ? prefs.music : 0); } catch (e) { /* optional */ }
  }
  function soundButtons() {
    for (const [id, k, n] of [['#b-sfx', 'sfx', 'Sound'], ['#b-music', 'music', 'Music']]) {
      const on = prefs[k + 'On'], b = $(id);
      set(b, 'html', `<svg class="ic" viewBox="0 0 32 32" aria-hidden="true"><g stroke="#22100f" stroke-width="1.7" stroke-linejoin="round">${I[k]}${on ? '' : I.off}</g></svg>`);
      set(b, 'aria-label', n + (on ? ' on' : ' off')); set(b, 'aria-pressed', String(on));
    }
  }
  function toggleSound(k) { prefs[k + 'On'] = !prefs[k + 'On']; store.set('prefs', prefs); applySound(); soundButtons(); }

  /* ---------- tooltip ---------- */
  const tip = $('#tip'); let tipEl = null, tipSig = '';
  function costHtml(cost) {
    const p = sim && me();
    return D.RES.filter(r => cost && cost[r]).map(r => `<span class="c${p && p.res[r] < cost[r] ? ' bad' : ''}">${ic(r)}${cost[r]}</span>`).join('');
  }
  function showTip(el) { tipEl = el; tipSig = ''; drawTip(); }
  function hideTip(el) { if (!el || el === tipEl) { tipEl = null; tip.hidden = true; } }
  function drawTip() {
    if (!tipEl) return;
    const h = tipEl.isConnected && !tipEl.hidden && tipEl._tip ? tipEl._tip() : '';
    if (!h) { tip.hidden = true; return; }
    if (h === tipSig && !tip.hidden) return;
    tipSig = h; tip.innerHTML = h; tip.hidden = false;
    const r = tipEl.getBoundingClientRect(), W = innerWidth, w = tip.offsetWidth, ht = tip.offsetHeight;
    const box = tipEl.closest('#cmd'), top = box ? $('#dock').getBoundingClientRect().top : r.top;
    let y = top - ht - 8; if (y < 4) y = r.bottom + 8; if (y + ht > innerHeight - 4) y = Math.max(4, innerHeight - ht - 4);
    tip.style.left = Math.max(6, Math.min(W - w - 6, box ? r.left - 8 : r.left + r.width / 2 - w / 2)) + 'px'; tip.style.top = y + 'px';
  }
  function tipOn(el, fn) {
    el._tip = fn; let timer = 0;
    el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') showTip(el); });
    el.addEventListener('pointerleave', () => { clearTimeout(timer); hideTip(el); });
    el.addEventListener('focus', () => { if (el.matches(':focus-visible')) showTip(el); });
    el.addEventListener('blur', () => hideTip(el));
    el.addEventListener('pointerdown', e => { el._lp = false; if (e.pointerType !== 'mouse') { clearTimeout(timer); timer = setTimeout(() => { el._lp = true; showTip(el); }, 420); } });
    const end = () => { clearTimeout(timer); if (el._lp) setTimeout(() => { hideTip(el); el._lp = false; }, 1600); };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', () => { clearTimeout(timer); hideTip(el); });
  }
  // Click that ignores the end of a long press and gives the keyboard back to the map after a mouse click.
  function press(el, fn) {
    el.addEventListener('click', e => { if (el._lp) { el._lp = false; return; } fn(e); if (e.detail && el.blur) el.blur(); });
  }

  /* ---------- commands ---------- */
  const cmd = o => (G().cmd ? G().cmd(o) : sim.cmd(ME, o));
  const err = t => { UI.toast(t, 'bad'); snd('error'); };
  const setMode = m => { if (V().setMode) V().setMode(m); else V().mode = m; };
  const mine = es => es.length && es.every(e => e.k !== 'r' && e.p === ME);
  function unitStats(t, own) {
    const s = sim && own !== false && sim.us ? sim.us(own || 0, t) : D.UNITS[t], u = D.UNITS[t];
    const bon = s.bonus ? Object.entries(s.bonus).map(([k, v]) => `+${v} vs ${({ bld: 'buildings', cav: 'cavalry', spear: 'spearmen', arc: 'archers', inf: 'infantry', vil: 'villagers', siege: 'siege', engine: 'landships' })[k]}`).join(', ') : '';
    return `Health ${num(s.hp)} · ${t === 'train' ? 'Seats ' + D.RAIL.places : u.heal ? `Heals ${num(s.heal || u.heal)} a second` : 'Attack ' + num(s.atk)}${s.rng ? ' · Range ' + num(s.rng) : ''} · Armour ${num(s.ma)}/${num(s.pa)} · Speed ${num(s.spd)}${bon ? '<br>' + bon : ''}`;
  }
  function place(t) {
    const c = sim.costOf('b', t, ME), m = sim.missing(ME, c);
    if (m) return err('Not enough ' + D.RES_NAME[m].toLowerCase());
    glow = null; snd('click'); setMode({ m: 'place', t });
  }
  function turnPlan() {
    const m = V().mode; if (m?.m !== 'place' || !sim.canTurn(m.t)) return false;
    m.flip = !m.flip; snd('click'); refresh(); return true;
  }
  let landResume = false;
  function closeLand() {
    closeDialog(); if (landResume) G().pause(false); landResume = false; refresh();
  }
  function landMenu() {
    const C = D.LANDSCAPE;
    const study = Object.keys(C.tools).some(a => LAND.lock(sim, ME, a)) ? '<button type="button" class="link" id="land-study">See discoveries</button>' : '';
    landResume = !NT() && !G().paused && !!G().pause;
    if (landResume) G().pause(true);
    const row = ([a, t]) => {
      const lock = LAND.lock(sim, ME, a), cost = costHtml(t.cost);
      return `<button type="button" data-land="${a}" aria-label="${t.n}" aria-describedby="info-${a} price-${a}" ${lock ? 'disabled' : ''}>${ic(t.ic)}<span><strong>${t.n}</strong><small id="info-${a}">${t.d}</small></span><span class="land-price" id="price-${a}">${lock ? ic('lock') + lock : cost ? '<span class="cost">' + cost + '</span> per tile' : 'Free'}</span></button>`;
    };
    openDialog('land', `<h1>Landscape</h1><p class="lead">Choose a tool, mark the ground, then press <b>Apply</b>.</p><div class="land-tools">${Object.entries(C.tools).map(row).join('')}</div><p class="land-note">Mark up to ${C.max} tiles at once. Leave room for paths, bridges and harbours.</p>${study}`, 'land-menu');
    if (study) {
      const b = $('#land-study');
      press(b, () => { snd('click'); landResume = false; tree(); });
      tipOn(b, () => '<h3>See discoveries</h3><p>Choose what to study to unlock more tools.</p>');
    }
    for (const b of $('#dialog').querySelectorAll('[data-land]')) {
      const a = b.dataset.land, t = C.tools[a];
      tipOn(b, () => `<h3>${t.n}</h3><p>${LAND.lock(sim, ME, a) || t.d}</p>`);
      press(b, () => { snd('click'); setMode({ m: 'land', a }); closeLand(); });
    }
  }
  function landBar(m, el) {
    // Villagers can move through a marked patch, or a friend can change it while we look.
    // Hold on to the original tiles and price. A different patch needs another click.
    if (m.order?.expected && (m.checked !== sim.tick || m.ground !== sim.terr)) {
      m.plan = LAND.plan(sim, ME, m.order); m.checked = sim.tick; m.ground = sim.terr;
    }
    const plan = m.plan, t = D.LANDSCAPE.tools[m.a], apply = $('#land-apply');
    let text = m.a === 'move' ? m.from ? 'Choose a new spot for the tree' : 'Choose a tree to move' : touch() ? 'Tap a tile or drag over a patch' : 'Click a tile or drag over a patch';
    if (plan) {
      const n = plan.tiles.length, unit = m.a === 'clear' || m.a === 'plant' || m.a === 'move' ? 'tree' : 'tile';
      const cost = Object.entries(plan.cost).map(([r, v]) => v + ' ' + D.RES_NAME[r].toLowerCase()).join(' + ');
      text = plan.no || `${n} ${unit}${n === 1 ? '' : 's'} · ${cost || (m.a === 'clear' ? 'No timber returned' : 'Free')}`;
    }
    set(el.firstChild, 'text', text); el.firstChild.classList.toggle('land-no', !!plan?.no);
    set($('#land-tool'), 'html', ic(t.ic) + t.n + ' ▾');
    apply.disabled = !plan || !!plan.no;
  }
  function applyLand() {
    const m = V().mode; if (m?.m !== 'land' || !m.plan || m.plan.no) return;
    const answer = cmd(m.order);
    if (answer === true) { snd('place'); setMode({ m: 'land', a: m.a }); }
    else if (typeof answer === 'string') m.plan.no = answer;
    refresh();
  }
  function wireApply(b) {
    // After a drag, touch browsers sometimes send both pointer events but omit click.
    // A tap must start and finish on Apply for the same plan. Ignore its later click.
    let tap, byTouch = false;
    b.addEventListener('pointerdown', e => {
      byTouch = e.pointerType === 'touch';
      tap = byTouch && e.isPrimary && !b.disabled && { id: e.pointerId, order: V().mode?.order };
    });
    b.addEventListener('pointercancel', () => { tap = null; });
    b.addEventListener('pointerup', e => {
      const t = tap; tap = null;
      if (!t || t.id !== e.pointerId || t.order !== V().mode?.order || b.disabled || b._lp) return;
      if (b.contains(document.elementFromPoint(e.clientX, e.clientY))) applyLand();
    });
    press(b, e => { if (!byTouch || !e.detail) applyLand(); }); // mouse, pen or keyboard
  }
  function shortest(bs) { return bs.reduce((a, b) => (b.queue.length < a.queue.length ? b : a)); }
  function train(bs, id, n) {
    for (let i = 0; i < n; i++) {
      if (i && sim.missing(ME, sim.costOf('u', id))) break;
      if (cmd({ c: 'train', b: shortest(bs).id, id }) !== true) break;
      if (!i) snd('click');
    }
  }
  function nearest(ids, res) {
    const u = sim.ents.get(ids[0]); let n = null;
    try { n = sim.nearestNode(res, u.x, u.y, 40, 0, 0); } catch (e) { n = null; }
    if (n && typeof n === 'number') n = sim.ents.get(n);
    if (!n && res === 'f') {
      const busy = new Set(sim.units.filter(o => o.p === ME && o.ord).map(o => o.ord.id));
      n = sim.blds.filter(b => b.p === ME && b.t === 'farm' && b.done && !busy.has(b.id)).sort((a, b) => Math.hypot(a.x - u.x, a.y - u.y) - Math.hypot(b.x - u.x, b.y - u.y))[0];
    }
    if (!n) return err(`No ${D.RES_NAME[res].toLowerCase()} within reach. ${res === 'f' ? 'Build a farm.' : ''}`);
    if (cmd({ c: 'gather', ids, id: n.id }) === true) snd('order');
  }
  /* The Captain: found on the map, or inside a shelter. */
  function hero() {
    const h = sim.ents.get(me().heroId); if (h && h.hp > 0) return h;
    for (const b of sim.blds) if (b.p === ME && b.gar) for (const u of b.gar) if (u.t === 'hero') return u;
    return null;
  }
  const coolOf = (h, a) => Math.max(0, Math.ceil((((h.cds || {})[a] || 0) - sim.tick) * dt()));
  const spellStats = S => `Ready again after ${S.cd} seconds · Reach ${S.r} tiles`;
  function cast(a) {
    const h = hero(), S = D.SPELLS[a]; if (!h) return err(me().heroAt ? 'Your Captain has fallen' : 'You have no Captain');
    if ((h.lv || 1) < S.lv) return err(`${S.n} needs level ${S.lv}`);
    if (cmd({ c: 'cast', id: h.id, a }) === true) snd('order'); drawCaptain(); refresh();
  }
  function pickHero(centre) {
    const h = hero(); if (!h) return err(me().heroAt ? 'Your Captain has fallen' : 'You have no Captain');
    const at = sim.ents.has(h.id) ? h : sim.blds.find(b => (b.gar || []).includes(h));
    if (V().select) V().select([at.id]); snd('select'); if (centre && V().centerOn) V().centerOn(at.x + (at.sz || 0) / 2, at.y + (at.sz || 0) / 2); refresh();
  }
  const cap = {};
  function makeCaptain() {
    const el = $('#captain'); if (!el || !D.SPELLS) return;
    el.innerHTML = '<button type="button" class="cp"><canvas width="112" height="112"></canvas><b></b></button><div class="cr"><div class="cs"></div><div class="bar"><i></i><span></span></div><div class="xp"><i></i></div></div>';
    cap.el = el; cap.p = el.querySelector('.cp'); cap.cv = el.querySelector('canvas'); cap.lv = el.querySelector('.cp b'); cap.bar = el.querySelector('.bar'); cap.xp = el.querySelector('.xp i'); let at = 0;
    press(cap.p, () => { const n = performance.now(); pickHero(n - at < 450); at = n; });
    tipOn(cap.p, () => { const h = sim && hero(); return `<h3>Captain${touch() ? '' : '<kbd>Y</kbd>'}</h3>${h ? `<p>Level ${h.lv || 1}. ${xpText(h)}</p>` : ''}<p>${esc(D.UNITS.hero.d)}</p>`; });
    cap.b = Object.entries(D.SPELLS).map(([a, S], i) => {
      const b = document.createElement('button'), key = 'UIO'[i]; b.type = 'button'; b.className = 'sp'; b.innerHTML = ic(a) + '<i></i><em></em>' + `<kbd>${key}</kbd>`; el.querySelector('.cs').append(b);
      press(b, () => cast(a)); tipOn(b, () => { const h = sim && hero(), low = h && (h.lv || 1) < S.lv; return `<h3>${esc(S.n)}${touch() ? '' : `<kbd>${key}</kbd>`}</h3>${low ? `<p class="why">Needs level ${S.lv}</p>` : ''}<p>${esc(S.d)}</p><p class="st">${spellStats(S)}</p>`; });
      return { a, S, b };
    });
  }
  const xpNext = h => D.HERO_XP[(h.lv || 1) + 1];
  const xpText = h => (xpNext(h) ? `${Math.floor(h.xp || 0)} / ${xpNext(h)} experience` : 'Highest level');
  function drawCaptain() {
    if (!cap.el) return; const h = hero(), down = !h && me().heroAt > 0; set(cap.el, 'hidden', !h && !down); if (!h && !down) return;
    if (h) cap.last = h.lv || 1; const lv = cap.last || 1; set(cap.el, 'cls', down ? 'down' : '');
    const k = lv + me().color; if (cap.k !== k) { cap.k = k; paint(cap.cv, 'u', 'hero', me().color, me().age, { lv }); }
    set(cap.lv, 'text', String(lv));
    const mx = h ? maxHp(h) : 1, f = h ? Math.max(0, Math.min(1, h.hp / mx)) : 0;
    set(cap.bar.firstChild, 'w', Math.round(f * 100) + '%'); set(cap.bar.firstChild, 'cls', hpCls(f)); set(cap.bar.lastChild, 'text', h ? Math.ceil(h.hp) + ' / ' + Math.round(mx) : me().heroAt > sim.tick ? 'Back in ' + time(Math.ceil((me().heroAt - sim.tick) * dt())) : 'No town centre');
    const a = D.HERO_XP[lv] || 0, z = h && xpNext(h); set(cap.xp, 'w', h ? (z ? Math.max(0, Math.min(100, Math.round(((h.xp || 0) - a) / (z - a) * 100))) : 100) + '%' : '0%');
    set(cap.p, 'aria-label', h ? `Captain, level ${lv}, ${Math.round(f * 100)}% health` : 'Captain, fallen');
    for (const { a, S, b } of cap.b) {
      const low = lv < S.lv, left = h ? Math.max(0, (((h.cds || {})[a] || 0) - sim.tick) * dt()) : 0;
      set(b, 'cls', 'sp' + (low || down ? ' off' : left > 0 ? ' cool' : '')); set(b, 'style', `--p:${Math.round(Math.min(1, left / S.cd) * 100)}%`); set(b.children[2], 'text', low ? 'Lv ' + S.lv : left > 0 ? String(Math.ceil(left)) : '');
      set(b, 'aria-label', S.n + (low ? ', needs level ' + S.lv : left > 0 ? ', ready in ' + Math.ceil(left) + ' seconds' : ''));
    }
  }
  function bell() { if (cmd({ c: 'bell' }) === true) snd('order'); refresh(); }
  function repair(ids) {
    const u = sim.ents.get(ids[0]);
    const b = sim.blds.filter(b => b.p === ME && (!b.done || b.step != null || b.hp < sim.bs(ME, b.t).hp - 1)).map(b => [Math.hypot(b.x + b.sz / 2 - u.x, b.y + b.sz / 2 - u.y), b]).sort((a, b) => a[0] - b[0])[0];
    if (!b) return err('Nothing needs building or repair');
    if (cmd({ c: 'help', ids, id: b[1].id }) === true) snd('order');
  }
  function del(ids) {
    if (!ids.length) return;
    if (performance.now() < armed) { armed = 0; cmd({ c: 'delete', ids }); snd('click'); } else { armed = performance.now() + 2500; snd('error'); }
    refresh();
  }
  // Same rounding as the trade order in sim.js
  const buyPrice = r => sim.buyPrice(ME, r), sellPrice = r => sim.sellPrice(ME, r);
  const plural = (n, w) => (n === 1 ? w : /man$/.test(w) ? w.slice(0, -2) + 'en' : /(ch|s)$/.test(w) ? w + 'es' : /y$/.test(w) ? w.slice(0, -1) + 'ies' : w + 's');

  function build(es) {
    const out = [], put = (i, o) => { o.key = KEYS[i]; out[i] = o; };
    if (!mine(es)) return out;
    const ids = es.map(e => e.id), color = me().color, age = me().age;
    const order = (i, icon, name, desc, act, x) => put(i, Object.assign({ kind: 'order', icon, name, desc, act }, x));
    const landscape = i => order(i, 'landscape', 'Landscape', 'Move, clear or plant trees, dig waterways and reclaim land. See which discoveries you need.', landMenu, { badge: 'Land' });
    const finePage = i => order(i, 'g', 'Fine places', 'Town squares, a swan lake, a clock tower, a palace and more. They are paid for with gold alone, and build a town worth looking at.', () => { page = 'fine'; snd('click'); refresh(); $('#grid').scrollLeft = 0; });
    const delCmd = () => order(14, 'del', es.length > 1 ? 'Delete selected' : 'Delete', 'Destroys your own ' + (es[0].k === 'u' ? 'unit' : 'building') + '. Press twice.', () => del(ids), { danger: performance.now() < armed, badge: performance.now() < armed ? 'Again?' : '' });
    if (es[0].k === 'u') {
      const vil = es.every(e => e.t === 'villager'), anyVil = es.some(e => e.t === 'villager');
      if (vil && page !== 'orders') {
        (page === 'town' ? D.CITY_MENU : page === 'steam' ? D.STEAM_MENU : page === 'projects' ? D.PROJECT_MENU : page === 'fine' ? D.FINE_MENU : page === 'build' ? D.BUILD_MENU.filter(t => !sim.peace || t !== 'wonder') : D.WALL_MENU).forEach((t, i) => {
          const b = D.BUILDINGS[t], s = sim.bs ? sim.bs(ME, t) : b;
          put(i, { kind: 'make', glow: glow === t, art: ['b', t, color, Math.max(age, b.age)], name: b.n, cost: sim.costOf('b', t, ME), lock: sim.lock(ME, 'b', t), desc: b.d, stats: b.fine ? fineStats(b, t) : `Health ${num(s.hp)}${b.pop ? ' · Room for ' + b.pop : ''}${b.atk ? ' · Attack ' + num(s.atk || b.atk) + ' · Range ' + num(s.rng || b.rng) : ''} · ${b.sz}×${b.sz} tiles${b.shore ? ' · Needs open water beside it' : ''}`, act: () => place(t) });
        });
        if (page === 'steam') order(5, 'rail', 'Railway track', railWords(), drawRail, { cost: D.RAIL.cost, lock: sim.lock(ME, 'b', 'station') });
        if (page === 'town') { order(12, 'road', 'Road', roadWords(), drawRoad, { cost: D.ROAD.cost }); finePage(13); landscape(14); }
        return out;
      }
      if (vil) {
        order(0, 'build', 'Build', 'Houses, camps, farms and military buildings.', () => { page = 'build'; snd('click'); refresh(); });
        if (sim.peace) order(3, 'leaf', 'Town', 'Gardens, fountains, libraries, statues and wonders.', () => { page = 'town'; snd('click'); refresh(); });
        if (sim.peace) order(11, 'star', 'Great projects', 'Cathedral Square, the Grand Harbour and the Water Gardens. Each is built in four stages and changes your whole town.', () => { page = 'projects'; snd('click'); refresh(); });
        if (sim.peace) finePage(13);
        if (me().age >= 5) order(sim.peace ? 12 : 11, 'train', 'Age of Steam', 'The engine house, railways, factories, steam docks and the World’s Fair.', () => { page = 'steam'; snd('click'); refresh(); });
        order(1, 'walls', 'Defence', 'Walls, gates, watchtowers, castles, the foundry and gun bastions.', () => { page = 'walls'; snd('click'); refresh(); });
        order(2, 'repair', 'Help build or repair', 'Goes to the nearest unfinished or damaged building.', () => repair(ids));
        [['f', 'Gather food'], ['w', 'Chop wood'], ['g', 'Mine gold'], ['s', 'Quarry stone']].forEach(([r, n], i) => order(5 + i, r, n, 'Sends them to the nearest source.', () => nearest(ids, r)));
      } else if (PC() && es.every(e => e.t === 'trader')) {
        const P = PC(), h = sim.blds.find(b => b.p === ME && b.t === 'market' && b.done) || P.town(sim, ME), l = P.others(sim, ME).filter(q => my().met[q]);
        l.forEach((q, i) => { const t = P.town(sim, q); if (t) order(i, 'cart', 'Trade with ' + sim.players[q].name, `Goes back and forth between your market and their town. Each round trip brings about ${h ? P.worth(sim, ME, h, t) : 0} gold and warms your friendship.`, () => { if (cmd({ c: 'route', ids, id: t.id }) === true) { snd('order'); if (V().flash) V().flash(t); } }, { badge: h ? '+' + P.worth(sim, ME, h, t) : '', on: es.every(e => e.ord && e.ord.t === 'route' && e.ord.q === q) }); });
      } else if (es.every(e => e.t === 'train')) {
        const stay = es.every(e => e.stay); order(0, 'train', 'Send to a station', `Then ${touch() ? 'tap' : 'click'} one of your stations. The train goes there first and carries on by itself afterwards.`, () => { snd('click'); setMode({ m: 'line' }); });
        order(1, stay ? 'check' : 'stop', stay ? 'Run again' : 'Wait at the next station', stay ? 'The train goes back to its rounds.' : 'The train finishes its trip and stands still until you say so.', () => { if (cmd({ c: 'stop', ids, go: stay }) === true) snd('order'); }, { on: stay }); delCmd(); return out;
      } else {
        const held = es.every(e => e.hold);
        order(2, 'patrol', 'Patrol', 'Walk back and forth between here and a place you choose, and fight on the way.', () => { snd('click'); setMode({ m: 'patrol' }); });
        order(5, 'hold', held ? 'Hold ground: on' : 'Hold ground: off', held ? 'They fight what is in reach and never chase. Press to let them chase again.' : 'Stand here and fight only what is in reach.', () => { if (cmd({ c: 'hold', ids, on: !es.every(e => e.hold) }) === true) snd('order'); }, { on: held });
        order(0, 'amove', 'Attack-move', 'March to a place and fight everything on the way.', () => { snd('click'); setMode({ m: 'amove' }); });
      }
      order(10, 'shelter', 'Shelter', 'Go inside a town centre, watchtower or castle. They heal there, and archers and villagers add arrows.' + (me().age > 5 ? ' Choose a station, and they take the train there.' : ''), () => { snd('click'); setMode({ m: 'garrison' }); }, { lock: sim.blds.some(b => b.p === ME && b.done && D.BUILDINGS[b.t].gar) ? null : 'Needs a town centre, tower or castle' });
      if (anyVil) order(sim.peace ? 9 : 3, 'drop', 'Return cargo', 'Carries the load to the nearest drop-off.', () => { if (cmd({ c: 'drop', ids }) === true) snd('order'); }, { lock: es.some(e => e.carry && e.carry.n > 0) ? null : 'Not carrying anything' });
      if (es.some(e => e.t === 'hero')) Object.entries(D.SPELLS || {}).forEach(([a, S], i) => {
        const h = es.find(e => e.t === 'hero'), left = coolOf(h, a);
        order(7 + i, a, S.n, S.d, () => cast(a), { lock: (h.lv || 1) < S.lv ? 'Needs level ' + S.lv : null, cool: left > 0, badge: left > 0 ? String(left) : '', stats: spellStats(S) });
      });
      order(vil ? 4 : es.every(e => e.t === 'trader') ? 11 : 1, 'stop', 'Stop', 'Drops all orders and stands still.', () => { if (cmd({ c: 'stop', ids }) === true) snd('order'); });
      delCmd(); return out;
    }
    const same = es.every(e => e.t === es[0].t), done = es.filter(e => e.done), t = es[0].t, B = D.BUILDINGS[t];
    delCmd();
    const moving = V().mode?.move === es[0].id;
    if (es.length === 1 && sim.canTurn(t)) order(11, 'turn', moving ? 'Turn preview' : 'Turn building', moving ? 'Face the other way when you move here.' : 'Face the other way for free. The building stays on the same ground and work carries on.', () => {
      if (moving) return turnPlan();
      if (cmd({ c: 'turn', id: es[0].id }) === true) snd('click');
    }, { on: moving ? !!V().mode.flip : !!es[0].flip });
    if (!done.length) return out;
    if (same) {
      (B.trains || []).forEach((id, i) => {
        const u = D.UNITS[id], n = done.reduce((a, b) => a + b.queue.filter(q => q.id === id).length, 0);
        put(i, { kind: 'make', art: ['u', id, color, age], name: 'Train ' + u.n.toLowerCase(), cost: sim.costOf('u', id), lock: sim.lock(ME, 'u', id), desc: u.d + (touch() ? '' : ' Shift for five.'), stats: unitStats(id), badge: n ? String(n) : '', act: sh => train(done, id, sh ? 5 : 1) });
      });
      if (t === 'house' && HM()) homeCmds(done, order);
      if (t === 'palace' && PC()) palaceCmds(order);
      if (B.project && PJ()) { projectCmds(done[0], put, order); harbourCmds(done[0], order); }
      if (RL()) steamCmds(done, t, ids, order);
      let slot = B.trains || t === 'market' || t === 'dock' ? 5 : 0;
      if (t === 'market') {
        slot = 10;
        ['f', 'w', 's'].forEach((r, i) => {
          const n = D.RES_NAME[r].toLowerCase(), cost = { g: buyPrice(r) }, get = sellPrice(r);
          put(i, { kind: 'trade', icon: r, sign: '+', name: `Buy 100 ${n}`, cost, badge: String(cost.g), desc: 'Each purchase raises the price.', act: sh => { for (let k = 0; k < (sh ? 5 : 1); k++) if ((k && sim.missing(ME, { g: buyPrice(r) })) || cmd({ c: 'trade', buy: r }) !== true) break; snd('click'); } });
          put(5 + i, { kind: 'trade', icon: r, sign: '−', name: `Sell 100 ${n}`, cost: { [r]: 100 }, badge: '+' + get, desc: `Brings ${get} gold. ` + 'Each sale lowers the price.', act: sh => { for (let k = 0; k < (sh ? 5 : 1); k++) if ((k && me().res[r] < 100) || cmd({ c: 'trade', sell: r }) !== true) break; snd('click'); } });
        });
      }
      if (sim.peace && t === 'market') { const n = done.reduce((a, b) => a + b.queue.length, 0); put(3, { kind: 'make', art: ['u', 'trader', color, Math.max(2, age)], name: 'Train trader', cost: sim.costOf('u', 'trader'), lock: sim.lock(ME, 'u', 'trader'), desc: D.UNITS.trader.d + ' Sets out by itself for a town you have met.', stats: `Health ${D.UNITS.trader.hp}`, badge: n ? String(n) : '', act: sh => train(done, 'trader', sh ? 5 : 1) }); }
      if (sim.peace && t === 'library') {
        order(0, 'men', 'Send a villager to study', `Calls the nearest villager inside, idle ones first. Each scholar brings ${D.SCHOLAR} knowledge a minute, or helps to write. Four fit in one library.`, () => sendScholar(done), { lock: done.every(b => (b.gar || []).length >= B.gar) ? 'All four desks are taken' : null });
        Object.keys(D.BOOKS).forEach((id, i) => { const T = D.BOOKS[id]; put(5 + i, { kind: 'tech', icon: T.ic, name: T.n, cost: T.cost, lock: PC().bookLock(sim, ME, id), desc: T.d, stats: `Takes four scholars ${T.work / 240 === 1 ? 'a minute' : T.work / 240 + ' minutes'}, fewer take longer. Brings ${D.BOOK_FAME} renown.`, act: () => { if (cmd({ c: 'write', b: shortest(done).id, id }) === true) snd('click'); } }); });
      }
      for (const id of sim.techsAt(ME, t)) {
        const T = D.TECHS[id]; let i = slot;
        const inq = done.some(b => b.queue.some(q => q.id === id));
        if (T.to) i = 4; else slot++;
        while (!T.to && out[i]) i = slot++;
        if (i > 13) break;
        put(i, { kind: 'tech', icon: T.to ? 'crown' : T.ic, name: T.to ? 'Advance to the ' + T.n : T.n, cost: sim.costOf('t', id), lock: inq ? 'Under way' : sim.lock(ME, 't', id), desc: T.d, stats: `Takes ${T.time} seconds`, big: !!T.to, act: () => { if (cmd({ c: 'research', b: shortest(done).id, id }) === true) snd('click'); } });
      }
    }
    if (es.some(e => D.BUILDINGS[e.t].gar)) order(12, 'out', same && (t === 'library' || B.desks) ? 'Back to work' : 'Everyone out', 'Sends everyone inside back to what they were doing.', () => { for (const b of es) if ((b.gar || []).length && cmd({ c: 'ungarrison', b: b.id }) !== true) break; snd('order'); }, { lock: es.some(e => (e.gar || []).length) ? null : 'Nobody is inside' });
    if (same && t === 'tc') order(9, 'bell', me().bell ? 'Town bell: ringing' : 'Town bell', me().bell ? 'Sounds the all clear. Villagers go back to work.' : 'Calls every villager into the nearest shelter.', bell, { on: !!me().bell });
    if (es.every(e => D.BUILDINGS[e.t].trains && e.t !== 'station')) order(13, 'rally', 'Gather point', 'Choose where new units go. Pick a resource and new villagers start work there.', () => { snd('click'); setMode({ m: 'rally' }); });
    if (sim.peace && es.length === 1) {
      if (t === 'tc' || t === 'lumber') landscape(t === 'tc' ? 1 : 3);
      const i = t === 'library' ? 13 : t === 'barracks' ? 12 : 10; // keep the same key as upgrades leave the grid
      order(i, 'relocate', 'Move building', 'Choose a new spot for free. Everyone inside, upgrades and work in progress go with it.' + (t === 'station' ? ' Stay beside the same line.' : ''), () => {
        armed = 0; snd('click'); setMode(moving ? null : { m: 'place', t, move: es[0].id, flip: !!es[0].flip });
      }, { on: moving, badge: 'Move' });
    }
    return out;
  }

  const btns = [];
  function makeGrid() {
    const g = $('#grid'), back = document.createElement('button');
    back.type = 'button'; back.id = 'b-back'; back.innerHTML = ic('back'); back.setAttribute('aria-label', 'Back to orders'); press(back, () => { page = 'orders'; refresh(); }); g.append(back);
    for (let i = 0; i < 15; i++) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'cb empty';
      b.innerHTML = '<canvas width="104" height="104"></canvas><span class="svg"></span><kbd></kbd><em></em><span class="lk">' + ic('lock') + '</span><span class="cn"></span>';
      const [cv, sv, kb, em] = b.children; btns.push({ b, cv, sv, kb, em, sig: '' });
      press(b, e => run(i, e.shiftKey)); tipOn(b, () => cmdTip(cmds[i])); g.append(b);
    }
  }
  function run(i, shift) {
    const c = cmds[i]; if (!c) return false;
    if (c.lock) err(c.lock); else c.act(shift);
    setTimeout(() => { if (sim) refresh(); }, 0); return true;
  }
  function cmdTip(c) {
    if (!c) return '';
    return `<h3>${esc(c.name)}${touch() ? '' : `<kbd>${c.key}</kbd>`}</h3>${c.cost ? `<div class="cost">${costHtml(c.cost)}</div>` : ''}${c.lock ? `<p class="why">${esc(c.lock)}</p>` : ''}<p>${esc(c.desc || '')}</p>${c.stats ? `<p class="st">${c.stats}</p>` : ''}`;
  }
  function drawCmds(es) {
    cmds = build(es);
    for (let i = 0; i < 15; i++) {
      const c = cmds[i], o = btns[i], poor = c && c.cost && !c.lock && sim.missing(ME, c.cost);
      const sig = c ? [c.name, c.kind, c.icon, c.art, c.lock, poor, c.badge, c.danger, c.on, c.cool, c.glow].join('|') : '';
      if (sig === o.sig) continue; o.sig = sig;
      if (!c) { o.b.className = 'cb empty'; o.b.tabIndex = -1; o.b.removeAttribute('aria-label'); continue; }
      o.b.tabIndex = 0;
      o.b.className = `cb ${c.kind}${c.lock ? ' locked' : ''}${poor ? ' poor' : ''}${c.danger ? ' danger' : ''}${c.on ? ' on' : ''}${c.cool ? ' cool' : ''}${c.big ? ' big' : ''}${c.glow ? ' glow' : ''}`;
      const ak = c.art ? c.art.join() : ''; if (o.ak !== ak) { o.ak = ak; if (c.art) paint(o.cv, ...c.art); }
      if (c.icon === 'turn' || c.icon === 'relocate' || c.icon === 'landscape') o.b.classList.add(c.icon);
      if (c.on == null) o.b.removeAttribute('aria-pressed'); else o.b.setAttribute('aria-pressed', String(c.on));
      o.cv.hidden = !c.art; set(o.sv, 'html', c.icon ? ic(c.icon) + (c.sign ? `<b>${c.sign}</b>` : '') : '');
      set(o.b.lastChild, 'text', c.name.replace(/^Train ./, m => m[6].toUpperCase())); set(o.kb, 'text', c.key); set(o.em, 'text', c.badge || '');
      o.b.setAttribute('aria-label', c.name + (c.lock ? ', ' + c.lock : poor ? ', not enough ' + D.RES_NAME[poor].toLowerCase() : '')); o.b.setAttribute('aria-disabled', String(!!c.lock));
    }
    const vil = mine(es) && es.every(e => e.t === 'villager');
    $('#grid').classList.toggle('paged', vil && page !== 'orders');
    const tabs = $('#tabs'), tm = (sim.peace ? 'vp' : 'v') + (me().age >= 5 ? 's' : '');
    if (vil) {
      if (tabs._mode !== tm) { tabs._mode = tm; tabs.innerHTML = ''; for (const [k, n] of [['orders', 'Orders'], ['build', 'Build'], ...(sim.peace ? [['town', 'Town'], ['projects', 'Projects']] : []), ...(me().age >= 5 ? [['steam', 'Steam']] : []), ['walls', 'Defence']]) { const b = document.createElement('button'); b.type = 'button'; b.dataset.p = k; b.textContent = n; press(b, () => { page = k; snd('click'); refresh(); }); tabs.append(b); } }
      for (const b of tabs.children) set(b, 'aria-pressed', String(b.dataset.p === (page === 'fine' ? 'town' : page)));
    } else { const n = 'Orders'; if (tabs._mode !== n) { tabs._mode = n; tabs.innerHTML = `<span>${n}</span>`; } }
    $('#cmd').hidden = !cmds.some(Boolean);
  }

  /* ---------- selection panel ---------- */
  const DOING = { w: 'Chopping wood', g: 'Mining gold', s: 'Quarrying stone', f: 'Gathering food', farm: 'Tending the farm', heal: 'Healing the wounded', build: 'Building' };
  const happy = e => { const P = PC(); if (!P) return ''; const k = P.charmOf(sim, e); return k.length ? `Happy (${k.length} of 4): ${k.map(c => D.CHARMS[c]).join(', ')}` : 'No garden, water or chapel close by'; };
  /* homes that grow (peaceful games) */
  const HM = () => (sim && sim.peace && has('HOMES') ? HOMES : null), HN = ['house', 'house', 'townhouse', 'manor'], lvName = l => D.HOMES[l].n;
  /* great projects (peaceful games) */
  const PJ = () => (sim && sim.peace && has('PROJECTS') ? PROJECTS : null), builders = e => sim.units.filter(u => u.p === ME && u.ord && u.ord.t === 'build' && u.ord.id === e.id).length;
  const pleased = e => { const J = PJ(), l = J.charms(e).map(k => J.reach(e, k)), r = l.length ? Math.max(...l) : -1; return sim.blds.filter(b => b.p === ME && b.t === 'house' && b.done && Math.hypot(b.x + b.sz / 2 - e.x - e.sz / 2, b.y + b.sz / 2 - e.y - e.sz / 2) - e.sz / 2 <= r).length; };
  function callFive(e) { // idle villagers first, then the nearest who are not building something already
    const far = u => Math.hypot(u.x - e.x - e.sz / 2, u.y - e.y - e.sz / 2) + (u.ord ? 1000 : 0), l = sim.units.filter(u => u.p === ME && u.t === 'villager' && !(u.ord && ['garrison', 'build', 'civic'].includes(u.ord.t))).sort((a, b) => far(a) - far(b) || a.id - b.id).slice(0, 5);
    if (!l.length) return err('No villager is free to come'); if (cmd({ c: 'help', ids: l.map(u => u.id), id: e.id }) === true) snd('order');
  }
  // fine places (peaceful games)
  const fineStats = (b, t) => { const n = sim.own(ME, t); return `${b.fine} renown a minute · ${b.sz}×${b.sz} tiles${n ? ` · You have ${n}` : ''}${b.more ? ` · Each further one costs ${Math.round(b.cost.g * b.more / 10) * 10} gold more` : ''}`; };
  function palaceCmds(order) {
    const P = PC(); order(0, 'star', 'Let off fireworks', `Rockets over the whole town. They bring ${D.SHOW.fame} renown and warm every neighbour you have met. The bigger your town, the more gold they take.`, () => { if (cmd({ c: 'fireworks' }) === true) snd('click'); }, { cost: P.showCost(sim, ME), lock: P.showLock(sim, ME) });
  }
  function projectCmds(e, put, order) {
    const J = PJ(), S = J.next(e), n = J.stage(e) + 1;
    if (S) put(0, { kind: 'make', art: ['b', e.t + n, me().color, Math.max(me().age, S.age)], name: 'Begin ' + small(S.n), cost: S.cost, lock: J.lock(sim, e), desc: S.d, stats: `Stage ${n} of ${J.stages(e).length} · ${S.fame} renown when it stands`, act: () => { if (cmd({ c: 'stage', b: e.id }) === true) snd('place'); } });
    if (e.step != null) order(1, 'men', 'Call five villagers', 'Sends the five nearest, idle ones first. The more who help, the sooner it stands. They go back to their old work afterwards.', () => callFive(e));
    if (!S) order(0, 'grain', 'Hold a feast day', `Sets tables for everybody at your town centre. Brings ${D.FEAST.fame} renown and warms every neighbour you have met. The bigger your town, the more food it takes.`, () => { if (cmd({ c: 'feast' }) === true) snd('click'); }, { cost: J.feastCost(sim, ME), lock: J.feastLock(sim, ME) });
  }
  const VG = () => (sim && sim.peace && has('VOYAGES') ? VOYAGES : null);
  function harbourCmds(e, order) {
    if (!VG() || e.t !== 'harbour' || !e.stage) return; const l = VG().peek(sim, ME).ships; order(2, 'compass', 'Open the chart', 'Send ships to unknown lands, answer them, and see what they have brought home.' + (touch() ? '' : ' Press L for it anywhere.'), () => chartRoom());
    l.forEach((v, i) => { const w = VG().view(sim, ME, v.n); order(5 + i, w.ask ? 'scroll' : 'ship', w.name, w.ask ? `They have met something: ${w.ask.title}. They wait for your answer.` : seaWords(w) + '.', () => shipRoom(v.n), { on: !!w.ask, badge: w.ask ? '!' : Math.floor(w.part * 100) + '%' }); });
  }
  function projectHint(e) {
    const J = PJ(), S = J.next(e), T = touch() ? 'tap' : 'right-click';
    if (e.step != null) { const n = builders(e); return n ? `${n} villager${n === 1 ? ' is' : 's are'} at work. Send more to finish it sooner.` : `Nobody is working on it. Call five villagers, or select some and ${T} it.`; }
    return S ? `Next: ${small(S.n)}. ${S.d}` : 'It stands complete, and your town may hold feast days.';
  }
  const artT = e => (e.k === 'b' && e.stage ? e.t + e.stage : e.k === 'b' && e.t === 'house' && e.lv ? HN[e.lv] : e.t);
  let needAt = '', needHas = null;
  function needOf(e) { const k = [e.id, e.lv, e.grow > 0, sim.tick / 10 | 0, sim.roadV, sim.blds.length].join(); if (k !== needAt) { needAt = k; needHas = HM().needs(sim, e); } return needHas; }
  const small = s => s[0].toLowerCase() + s.slice(1);
  function homeHint(e) {
    const N = needOf(e), P = me(); if (e.grow || !N) return N ? '' : 'As fine a home as there is.'; const miss = N.list.filter(q => !q.ok), to = N.to.n.toLowerCase();
    if (miss.length) return `To become a ${to} it still needs ${miss.map(q => small(q.t)).join('; ')}.`;
    if (P.stay) return `Ready to become a ${to}. You have asked homes to wait, so press Grow.`;
    return `Ready to become a ${to}. It starts by itself once your stores hold ${N.to.cost.f + D.HOME_KEEP.f} food and ${N.to.cost.g + D.HOME_KEEP.g} gold, or press Grow.`;
  }
  function homeCmds(done, order) {
    const H = HM(), ids = done.map(b => b.id), up = done.filter(b => HOMES.level(b) < 3 && !b.grow), go = (o, s) => { if (cmd(Object.assign({ ids }, o)) === true) snd(s || 'order'); };
    if (up.length) {
      const N = up.map(b => H.needs(sim, b)), ok = N.filter(n => n.ready), n = ok[0] || N[0], T = n.to, miss = ok.length ? null : n.list.find(q => !q.ok), one = up.length === 1;
      order(0, 'crown', one ? 'Grow into a ' + T.n.toLowerCase() : 'Grow', `${one ? 'Pays for the goods now' : 'Pays for the goods of every home that is ready'}, without waiting for full stores. A ${T.n.toLowerCase()} has room for ${T.pop} more people than a cottage and brings ${T.know} knowledge and ${T.fame} renown a minute.`, () => go({ c: 'grow' }), { cost: T.cost, lock: miss ? 'Needs ' + small(miss.t) : null, badge: ok.length > 1 ? String(ok.length) : '', stats: `Takes ${T.time} seconds` });
    }
    const on = H.linked(sim, ME), no = done.filter(b => H.beside(sim, b, on) < 2);
    order(1, 'road', 'Lay a road from here', `Finds the shortest way to your roads, your town centre or a market. ${D.ROAD.cost.w} wood a tile.`, () => go({ c: 'lane' }, 'place'), { lock: no.length ? null : 'It already has a road' });
    order(2, 'build', 'Draw roads', roadWords(), drawRoad);
    const stay = !!me().stay; order(5, 'leaf', stay ? 'Homes wait for you' : 'Homes grow by themselves', stay ? 'No home grows until you press Grow. Press to let them grow by themselves again.' : 'Homes that have what they need grow when your stores can spare the goods. Press if you would rather choose each one.', () => go({ c: 'stay', on: !me().stay }, 'click'), { on: !stay });
  }
  const roadWords = () => `Drag on the map to lay a road, in any direction. ${D.ROAD.cost.w} wood a tile. People walk a quarter faster on it, and homes need one to grow. Drag along a road to take it up.`;
  function drawRoad() { snd('click'); setMode({ m: 'road' }); }
  /* the Age of Steam */
  const RL = () => (sim && has('RAILS') ? RAILS : null);
  const railWords = () => `Drag on the map to lay track, from one station to the next. ${D.RAIL.cost.w} wood and ${D.RAIL.cost.g} gold a tile. It can cross roads and pass your own gates. Drag along track to take it up.`;
  function drawRail() { snd('click'); setMode({ m: 'rail' }); }
  let wayAt = '', wayIs = null; // the track that would join a station to the next one, worked out once a second
  function wayOf(b) { const k = [b.id, sim.railV, sim.blds.length, sim.tick / 20 | 0].join(); if (k !== wayAt) { wayAt = k; wayIs = RL().stations(sim, ME).length > 1 ? RL().link(sim, ME, b, null) : null; } return wayIs; }
  function sendWorker(bs) { // the nearest villager with nothing to do, or else the nearest at work
    const b = bs.reduce((a, c) => ((c.gar || []).length < (a.gar || []).length ? c : a)), far = u => Math.hypot(u.x - b.x - 1.5, u.y - b.y - 1.5) + (u.ord ? 1000 : 0);
    const u = sim.units.filter(u => u.p === ME && u.t === 'villager' && !(u.ord && ['garrison', 'build', 'civic'].includes(u.ord.t))).sort((a, c) => far(a) - far(c))[0];
    if (!u) return err('No villager is free to come'); if (cmd({ c: 'garrison', ids: [u.id], id: b.id }) === true) snd('order');
  }
  function steamCmds(done, t, ids, order) {
    const R = RL(), b = done[0], B = D.BUILDINGS[t];
    if (t === 'station') {
      const w = wayOf(b), far = R.linked(sim, b).length, all = R.stations(sim, ME).length - 1, here = R.trains(sim, ME).slice().sort((x, y) => (x.next ? 1e4 : 0) + Math.hypot(x.x - b.x, x.y - b.y) - (y.next ? 1e4 : 0) - Math.hypot(y.x - b.x, y.y - b.y))[0];
      order(1, 'rail', 'Lay track to the next station', `Finds the way to the nearest station it is not linked with. To choose another, ${touch() ? 'draw the track yourself' : 'right-click it'}.`, () => { if (cmd({ c: 'link', b: b.id }) === true) snd('place'); }, { cost: w && w.length ? R.cost(w.length) : null, lock: all < 1 ? 'Build a second station first' : far >= all ? 'It is linked to all your stations' : !w ? 'There is no way for track from here' : null });
      order(2, 'build', 'Draw track', railWords(), drawRail);
      order(3, 'train', 'Call a train', 'The nearest train comes here first.', () => { if (here && cmd({ c: 'line', ids: [here.id], id: b.id }) === true) snd('order'); }, { lock: !here ? 'You have no train' : far ? null : 'No track leads here' });
    } else if (B.desks) order(2, 'men', 'Send a villager to work', `Calls the nearest villager inside, idle ones first. One worker makes a crate every ${Math.round(D.FACTORY.time)} seconds from ${D.FACTORY.cost.f} food and ${D.FACTORY.cost.w} wood. Six fit in one factory.`, () => sendWorker(done), { lock: done.every(b => (b.gar || []).length >= B.gar) ? 'All six benches are taken' : null, badge: String(done.reduce((n, b) => n + (b.gar || []).length, 0)) });
    else if (t === 'dock') D.RES.forEach((r, i) => order(i, r, 'Bring ' + D.RES_NAME[r].toLowerCase(), `Each ship brings ${D.DOCK.load[r]} ${D.RES_NAME[r].toLowerCase()} and takes ${D.DOCK.time} seconds. The one at sea already carries what you choose now.`, () => { for (const d of done) if (cmd({ c: 'want', b: d.id, r }) !== true) return; snd('order'); }, { on: done.every(d => (d.want || 'f') === r), badge: '+' + D.DOCK.load[r] }));
  }
  const nof = (n, w) => `${n} ${n === 1 ? w : plural(n, w)}`;
  function steamSub(e) { // one line under the name
    const R = RL(); if (!R) return '';
    if (innerWidth < 821 || innerHeight < 521) return e.t === 'station' ? (R.linked(sim, e).length ? 'Linked' : 'No track') : e.t === 'factory' ? nof(Math.floor(e.crates || 0), 'crate') : e.t === 'dock' ? time(Math.ceil(e.sea == null ? D.DOCK.time : e.sea)) : e.t === 'fair' && !e.shut ? (e.openT != null ? time(Math.ceil(e.openT)) : `${Math.floor(e.got || 0)}/${D.FAIR.crates}`) : ''; // there is room for a word or two
    if (e.t === 'station') { const n = R.linked(sim, e).length, q = R.abroad(sim, e); return (n ? `Linked with ${nof(n, 'station')}` : 'Not linked yet') + (e.folk >= 1 ? `, ${nof(Math.floor(e.folk), 'traveller')} waiting` : '') + (q >= 0 ? `. Close to ${esc(names(q))}` : ''); }
    if (e.t === 'factory') return `${nof((e.gar || []).length, 'worker')}, ${nof(Math.floor(e.crates || 0), 'crate')} ready`;
    if (e.t === 'dock') return `${D.RES_NAME[e.want || 'f']} arrives in ${time(Math.ceil(e.sea == null ? D.DOCK.time : e.sea))}`;
    if (e.t === 'fair') return e.shut ? 'The great hall remains, and people still visit' : e.openT != null ? `Open to the world for ${time(Math.ceil(e.openT))} more` : `${Math.floor(e.got || 0)} of ${D.FAIR.crates} crates`;
    return '';
  }
  function steamHint(e) {
    const R = RL(), T = touch() ? 'tap' : 'right-click'; if (!R) return '';
    if (e.t === 'station') { const n = R.stations(sim, ME).length, f = R.works(sim, e).length, d = R.docks(sim, e).length; if (n < 2) return 'Build a second station far away: the longer the trip, the more travellers pay.'; if (!R.linked(sim, e).length) return 'Lay track to another station, by the button or by hand.'; if (!R.trains(sim, ME).length) return 'Build a train. It runs by itself.'; return R.fairAt(sim, e) ? 'Crates that arrive here go to the World’s Fair.' : f ? 'It loads crates from the factory nearby.' + (d ? ' Crates sold here go over the sea for half as much again.' : '') : d ? 'Crates sold here go over the sea for half as much again.' : `Trains bring gold with every trip. Select people and ${T} a station to send them by train.`; }
    if (e.t === 'factory') return !(e.gar || []).length ? `Nobody works here. Select villagers and ${T} the factory.` : R.stations(sim, ME).some(b => R.works(sim, b).includes(e)) ? 'Trains fetch the crates from the station nearby.' : `Build a station within ${D.RAIL.reach} tiles, so that trains can fetch the crates.`;
    if (e.t === 'dock') return 'Choose what the ship should bring.';
    if (e.t === 'fair') return e.shut ? '' : e.openT != null ? (sim.peace ? 'The whole world has come to see it.' : 'Hold it until the time is over, and you win.') : R.stations(sim, ME).some(b => R.fairAt(sim, b) === e) ? 'Trains bring crates from your factories to the station beside it.' : `Build a station within ${D.RAIL.reach} tiles, so that trains can bring crates.`;
    return e.t === 'engine' ? 'All gathering in your town is 6% faster.' : '';
  }
  const one = {}, qb = [], many = [];
  function makeSel() {
    const o = $('#one'); one.cv = o.querySelector('canvas'); one.h = o.querySelector('h2'); one.sub = o.querySelector('.sub'); one.bar = o.querySelector('.bar'); one.stats = o.querySelector('.stats'); one.work = o.querySelector('.work'); one.prog = o.querySelector('.prog'); one.hint = o.querySelector('.hint');
    press(o.querySelector('.portrait'), () => { const e = selEnts()[0]; if (e && V().centerOn) V().centerOn(e.x + (e.sz || 0) / 2, e.y + (e.sz || 0) / 2); });
    $('#b-desel').innerHTML = ic('x'); press($('#b-desel'), () => { if (V().select) V().select([]); refresh(); });
    for (let i = 0; i < 15; i++) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'q'; b.hidden = true; b.innerHTML = '<canvas width="72" height="72"></canvas><span class="svg"></span><i></i>';
      press(b, () => { const e = selEnts()[0]; if (e && e.queue && e.queue[i]) { cmd({ c: 'cancel', b: e.id, i }); snd('click'); refresh(); } });
      tipOn(b, () => { const e = sim && selEnts()[0], q = e && e.queue && e.queue[i]; return q ? `<h3>${esc(item(q).n)}</h3><p>${touch() ? 'Tap' : 'Click'} to cancel and get the cost back.</p>` : ''; });
      $('#queue').append(b); qb.push(b);
    }
  }
  const occ = [];
  const item = q => (q.k === 'w' ? D.BOOKS : q.k === 't' ? D.TECHS : D.UNITS)[q.id]; // what a queue entry makes
  // A library: villagers go in as scholars, and study or write.
  const studied = e => { const n = (e.gar || []).length, P = PC(); if (!P) return ''; return !n ? 'Nobody is studying here' : `${n} scholar${n > 1 ? 's' : ''}, ` + (P.writing(e) ? 'writing' : `+${num(n * D.SCHOLAR)} knowledge a minute`); };
  function sendScholar(bs) { // the nearest villager with nothing to do, or else the nearest at work
    const b = bs.reduce((a, c) => ((c.gar || []).length < (a.gar || []).length ? c : a)), far = u => Math.hypot(u.x - b.x - 1.5, u.y - b.y - 1.5) + (u.ord ? 1000 : 0);
    const u = sim.units.filter(u => u.p === ME && u.t === 'villager' && !(u.ord && ['garrison', 'build', 'civic'].includes(u.ord.t))).sort((a, c) => far(a) - far(c))[0];
    if (!u) return err('No villager is free to come'); if (cmd({ c: 'garrison', ids: [u.id], id: b.id }) === true) snd('order');
  }
  function drawOcc(e) {
    const cap = D.BUILDINGS[e.t].gar, box = $('#occ'), list = e.gar || []; set(box, 'hidden', !cap || !e.done); if (!cap || !e.done) return;
    set(box, 'cls', list.length ? '' : 'none'); set(box.firstElementChild, 'html', ic('shelter') + list.length + ' / ' + cap);
    list.forEach((u, i) => {
      let b = occ[i];
      if (!b) {
        b = occ[i] = document.createElement('button'); b.type = 'button'; b.className = 'q'; b.innerHTML = '<canvas width="60" height="60"></canvas>';
        press(b, () => { const h = selEnts()[0]; if (h && (h.gar || [])[i] && cmd({ c: 'ungarrison', b: h.id, i }) === true) snd('order'); refresh(); });
        tipOn(b, () => { const h = sim && selEnts()[0], o = h && h.gar && h.gar[i]; return o ? `<h3>${D.UNITS[o.t].n}</h3><p>${touch() ? 'Tap' : 'Click'} to send this one out.</p>` : ''; });
        box.lastElementChild.append(b);
      }
      set(b, 'hidden', false); const k = u.t + me().age; if (b._k !== k) { b._k = k; paint(b.firstChild, 'u', u.t, me().color, me().age); b.setAttribute('aria-label', 'Send out ' + D.UNITS[u.t].n.toLowerCase()); }
    });
    for (let i = list.length; i < occ.length; i++) set(occ[i], 'hidden', true);
  }
  function manyBtn(i) {
    if (many[i]) return many[i];
    const b = document.createElement('button'); b.type = 'button'; b.className = 'mini-p'; b.innerHTML = '<canvas width="80" height="80"></canvas><i><u></u></i>';
    press(b, e => { const v = V(); if (!v.select) return; snd('select'); v.select(e.shiftKey ? v.sel.filter(id => id !== b._id) : [b._id]); refresh(); });
    $('#many').lastElementChild.append(b); return (many[i] = b);
  }
  const maxHp = e => (sim.maxHp ? sim.maxHp(e) : e.k === 'u' ? sim.us(e.p, e.t).hp : sim.bs(e.p, e.t).hp);
  const hpCls = f => (f > .6 ? '' : f > .3 ? 'mid' : 'low');
  function drawSite(e) {
    const S = D.SITES[e.t], own = e.owner >= 0 ? sim.players[e.owner] : null, c = e.cap, pk = [e.id, e.owner, e.done].join(), who = p => (p === ME ? 'you' : esc(names(p)));
    if (one.pk !== pk) { one.pk = pk; paint(one.cv, 's', e.t, own ? own.color : null, !!e.done); } // stories' places are explained in the window of the story
    set(one.h, 'text', S.n);
    set(one.sub, 'html', e.t === 'shrine' ? (own ? `<i class="dot" style="background:${own.color}"></i>Held by ${who(e.owner)}` : 'Nobody holds it') : e.done ? { chest: 'Already claimed', camp: 'Cleared', ruin: 'Explored' }[e.t] || 'Two towns share it' : { chest: 'Unclaimed', camp: 'Guarded', ruin: 'Unexplored' }[e.t] || (e.work ? `${Math.floor(e.prog * 100)}% done` : 'Part of a story'));
    set(one.bar, 'hidden', !c); if (c) { set(one.bar.firstChild, 'w', Math.round(c.v * 100) + '%'); set(one.bar.firstChild, 'cls', 'node'); set(one.bar.lastChild, 'text', `${e.t === 'shrine' ? 'Claimed' : 'Searched'} by ${c.p === ME ? 'you' : names(c.p)}: ${Math.round(c.v * 100)}%`); }
    set(one.stats, 'html', e.done ? '' : `<p class="desc">${esc(e.work ? 'Select villagers and ' + (touch() ? 'tap' : 'right-click') + ' here to work.' : S.d)}</p>`); set(one.work, 'hidden', true);
  }
  function drawSel(es) {
    const isMany = es.length > 1; $('#one').hidden = isMany; $('#many').hidden = !isMany;
    if (isMany) {
      const kinds = {}; es.forEach(e => (kinds[e.t] = (kinds[e.t] || 0) + 1));
      const nm = t => (D.UNITS[t] || D.BUILDINGS[t] || D.NODES[t]).n, ord = Object.keys(kinds).sort((a, b) => kinds[b] - kinds[a]);
      set($('#many p'), 'text', es.length + ' selected: ' + ord.slice(0, 4).map(t => kinds[t] + ' ' + plural(kinds[t], nm(t).toLowerCase())).join(', '));
      const list = es.slice().sort((a, b) => ord.indexOf(a.t) - ord.indexOf(b.t) || a.id - b.id).slice(0, 60);
      list.forEach((e, i) => {
        const b = manyBtn(i), f = Math.max(0, e.hp / maxHp(e)), k = [e.k, e.t, e.p, e.stage, me().age, e.t === 'house' ? e.id % 3 : ''].join(); b._id = e.id; set(b, 'hidden', false);
        if (b._k !== k + (e.lv || '')) { b._k = k + (e.lv || ''); paint(b.firstChild, e.k, artT(e), sim.players[e.p].color, sim.players[e.p].age, lvOf(e)); }
        b.firstChild.classList.toggle('flipped', !!e.flip);
        const u = b.lastChild.firstChild; set(u, 'w', Math.round(f * 100) + '%'); set(u, 'cls', hpCls(f)); set(b, 'aria-label', `${nm(e.t)}, ${Math.round(f * 100)}% health`);
      });
      for (let i = list.length; i < many.length; i++) set(many[i], 'hidden', true);
      return;
    }
    const e = es[0], bar = one.bar.firstChild, btx = one.bar.lastChild;
    one.cv.classList.toggle('flipped', !!e.flip);
    set(one.bar, 'hidden', false);
    if (e.k === 's') return drawSite(e);
    const pk = [e.id, e.t, e.p, e.lv, e.stage, e.k === 'r' ? 0 : sim.players[e.p].age].join();
    if (one.pk !== pk) { one.pk = pk; if (e.k === 'r') paint(one.cv, 'r', e.t, '#8a7', 1, { n: e }); else paint(one.cv, e.k, artT(e), sim.players[e.p].color, sim.players[e.p].age, lvOf(e)); }
    if (e.k === 'r') {
      const N = D.NODES[e.t], f = e.n / (e.max || N.amt); set(one.h, 'text', N.n); set(one.sub, 'html', 'Gives ' + D.RES_NAME[N.r].toLowerCase());
      set(bar, 'w', f * 100 + '%'); set(bar, 'cls', 'node'); set(btx, 'text', `${Math.ceil(e.n)} left`); set(one.stats, 'html', ''); set(one.work, 'hidden', true); return;
    }
    const pl = sim.players[e.p], own = e.p === ME, mx = maxHp(e), f = Math.max(0, Math.min(1, e.hp / mx)), stat = (i, v, l) => `<span title="${l}">${ic(i)}<b>${v}</b><small>${l}</small></span>`;
    set(bar, 'w', Math.round(f * 1000) / 10 + '%'); set(bar, 'cls', hpCls(f)); set(btx, 'text', `${Math.ceil(e.hp)} / ${Math.round(mx)}`);
    const place = e.t === 'tc' && e.done ? townName(e.p) : '';
    const who = own ? '' : `<i class="dot" style="background:${pl.color}"></i>${esc(place ? friendName() : pl.name || D.PEOPLES[pl.people].n)}`;
    if (e.k === 'u') {
      const s = (sim.stat && e.t === 'hero' && sim.stat(e)) || sim.us(e.p, e.t); set(one.h, 'text', D.UNITS[e.t].n);
      const tr = e.t === 'train', to = tr && e.run && sim.ents.get(e.to);
      set(one.sub, 'html', tr ? who || (e.stay && !e.run ? 'Waiting for your word' : to ? 'On the way to a station' : 'In the station') : own && e.ord?.t === 'civic' ? (D.COUNCIL.fields[e.ord.job] || D.COUNCIL.works[e.ord.job]).n : e.t === 'trader' && own && e.ord && e.ord.t === 'route' ? (e.carry ? `Bringing home ${e.carry.n} gold` : 'On the way to ' + esc(names(e.ord.q))) : e.t === 'hero' ? (who ? who + ', level ' + (e.lv || 1) : `Level ${e.lv || 1} · ${xpText(e)}`) : who || (e.st === 'work' ? DOING[e.wk] || 'Working' : e.st === 'attack' ? 'Fighting' : e.ord && e.ord.t === 'patrol' ? 'On patrol' : e.st === 'walk' ? 'On the move' : e.hold ? 'Holding ground' : 'Idle'));
      set(one.stats, 'html', tr ? stat('armor', num(s.ma) + '/' + num(s.pa), 'Armour') + (own ? stat('men', `${(e.on || []).length}/${D.RAIL.places}`, 'Aboard') + stat('pop', Math.floor(e.folk || 0), 'Travellers') + stat('crate', e.load || 0, 'Crates') : '') : D.UNITS[e.t].trade ? stat('armor', num(s.ma) + '/' + num(s.pa), 'Armour') + (own && e.carry ? stat('g', Math.floor(e.carry.n), 'Carried') : '') : (D.UNITS[e.t].heal ? stat('heal', num(s.heal || D.UNITS[e.t].heal) + ' a second', 'Healing') : stat('sword', num(s.atk), 'Attack')) + stat('armor', num(s.ma) + '/' + num(s.pa), 'Armour') + (s.rng ? stat('bow', num(s.rng), 'Range') : '') + (own && e.carry && e.carry.n >= 1 ? stat(e.carry.r, Math.floor(e.carry.n), 'Carried') : ''));
      set(one.work, 'hidden', true); return;
    }
    const s = sim.bs(e.p, e.t), B = D.BUILDINGS[e.t];
    set(one.h, 'text', e.t === 'house' && e.done && HM() ? lvName(e.lv || 1) : B.n);
    if (own && place) drawTownName(one.sub, place);
    else set(one.sub, 'html', who || (e.done ? (e.t === 'house' ? happy(e) || 'Room for ' + B.pop : e.t === 'farm' ? `${Math.max(0, Math.ceil(e.food || 0))} food before replanting` : e.t === 'library' ? studied(e) : D.STEAM_MENU.includes(e.t) ? steamSub(e) : B.fine ? 'Homes nearby like it' : e.stage && PJ() ? innerWidth < 821 || innerHeight < 521 ? '' : `Stage ${e.stage} of ${PJ().stages(e).length}: ${small(PJ().stages(e)[e.stage - 1].n)}` : '') : 'Under construction'));
    set(one.stats, 'html', B.fine ? stat('star', B.fine, 'Renown a minute') : e.stage && PJ() ? stat('build', `${e.stage}/${PJ().stages(e).length}`, 'Stages') + stat('star', e.stage * D.PROJECT_FAME, 'Renown a minute') + (own ? stat('leaf', pleased(e), 'Homes pleased') : '') : (B.atk ? stat('bow', num(s.atk || B.atk), 'Attack') + stat('tower', num(s.rng || B.rng), 'Range') : '') + stat('armor', num(s.ma) + '/' + num(s.pa), 'Armour'));
    set(one.work, 'hidden', !own); if (!own) return;
    const Q = (e.done && e.queue) || [], q = Q[0];
    set(one.prog, 'hidden', e.done && !q && !e.grow && e.step == null);
    const pr = !e.done ? e.prog : q ? 1 - q.left / q.total : e.grow ? 1 - e.grow / D.HOMES[(e.lv || 1) + 1].time : e.step || 0;
    set(one.prog.firstChild, 'w', Math.round(pr * 1000) / 10 + '%'); set(one.prog.lastChild, 'text', !e.done ? `Building ${Math.floor(pr * 100)}%` : q ? `${item(q).n} ${Math.floor(pr * 100)}%` : e.grow ? `Growing into a ${lvName((e.lv || 1) + 1).toLowerCase()} ${Math.floor(pr * 100)}%` : e.step != null && PJ() ? `${PJ().next(e).n} ${Math.floor(pr * 100)}%` : '');
    qb.forEach((b, i) => {
      const it = Q[i]; set(b, 'hidden', !it); if (!it) return;
      const k = it.k + it.id + me().age; if (b._k !== k) { b._k = k; const u = it.k === 'u'; b.children[0].hidden = !u; if (u) paint(b.children[0], 'u', it.id, me().color, me().age); b.children[1].innerHTML = u ? '' : ic(item(it).to ? 'crown' : item(it).ic); b.setAttribute('aria-label', 'Cancel ' + item(it).n); }
      set(b.children[2], 'w', i ? '0%' : Math.round(pr * 100) + '%');
    });
    drawOcc(e);
    set(one.hint, 'text', !e.done ? 'Send more villagers to finish it faster.' : e.stage && PJ() ? projectHint(e) : e.t === 'house' && HM() ? homeHint(e) : D.STEAM_MENU.includes(e.t) ? (Q.length ? '' : steamHint(e)) : e.t === 'palace' ? 'From its terrace you can let off fireworks. They are best after dark.' : e.t === 'library' ? ((e.gar || []).length ? '' : q ? 'The book waits for scholars. Send villagers inside.' : `Select villagers and ${touch() ? 'tap' : 'right-click'} the library to send them in to study.`) : B.trains && !Q.length ? (e.rally ? 'Gather point is set.' : e.t === 'tc' ? (touch() ? 'Use Gather point and tap berries or trees: new villagers go straight to work there.' : 'Right-click berries or trees, and new villagers go straight to work there.') : touch() ? 'Use Gather point to choose where new units go.' : 'Right-click the map to set where new units go.') : '');
  }
  function refresh() {
    if (!sim || G().demo) return;
    const es = selEnts(), sig = es.map(e => e.id).join();
    if (sig !== lastSel) {
      if (V().mode?.m === 'land') setMode(null);
      const keep = es.length && es.every(e => e.k === 'u' && e.t === 'villager' && e.p === ME) && V().mode && !V().mode.move;
      if (!keep) { page = 'orders'; if (V().mode?.m === 'place') setMode(null); }
      lastSel = sig; armed = 0; if (tipEl && tipEl.closest('#dock')) hideTip(); $('#grid').scrollLeft = 0;
    }
    set($('#dock'), 'hidden', !es.length); document.body.classList.toggle('has-sel', !!es.length);
    if (es.length) { drawSel(es); drawCmds(es); }
    drawTip();
    const m = V().mode, el = $('#mode'), turn = m?.m === 'place' && sim.canTurn(m.t);
    const land = m?.m === 'land';
    set(el, 'hidden', !m); set(el, 'cls', land ? 'turnable landscaping' : turn || m?.move ? 'turnable' : '');
    set($('#land-tool'), 'hidden', !land); set($('#land-apply'), 'hidden', !land);
    if (!land) el.firstChild.classList.remove('land-no');
    // The fourth key in the villager's grid now turns the preview.
    if (btns[3]) set(btns[3].kb, 'hidden', turn);
    if (m) {
      const pic = $('#place-pic'), button = $('#turn-place');
      set(pic, 'hidden', !turn); set(button, 'hidden', !turn);
      if (land) return landBar(m, el);
      if (turn) {
        const t = m.move ? artT(es[0]) : m.t, seed = m.move || (m.t === 'house' ? sim.nid % 3 : 1), key = [t, me().color, me().age, seed].join();
        if (pic._key !== key) { pic._key = key; paint(pic, 'b', t, me().color, me().age, { seed }); }
        pic.classList.toggle('flipped', !!m.flip); set(button, 'aria-pressed', String(!!m.flip));
      }
      const T = touch(), w = m.m === 'place' ? D.BUILDINGS[m.t].wall : 0;
      set(el.firstChild, 'text', m.move ? (T ? 'Tap or slide to move' : (m.t === 'house' ? lvName(es[0].lv || 1) : D.BUILDINGS[m.t].n) + ' · Click a green spot to move') : m.m === 'road' ? (T ? 'Road: drag with one finger, or use two to move the map' : 'Road: drag to lay it, Esc when you are done') : m.m === 'rail' ? (T ? 'Track: drag with one finger' : 'Track: drag from station to station, Esc when you are done') : m.m === 'place' ? `${D.BUILDINGS[m.t].n} · ${w ? 'Drag to draw a line' : T ? 'Tap or slide to place' : 'Click to place, Shift for several'}` : m.m === 'amove' ? (T ? 'Tap' : 'Click') + ' where they should attack' : (T ? 'Tap' : 'Click') + ({ patrol: ' the far end of the patrol', garrison: ' a town centre, watchtower or castle to shelter in', line: ' one of your stations' }[m.m] || ' where new units should gather'));
    }
  }

  /* ---------- top bar ---------- */
  function makeTop() {
    for (const r of D.RES) { const el = $('#r-' + r); el.innerHTML = ic(r) + '<b>0</b><small></small>'; tipOn(el, () => { if (!sim) return ''; const n = sim.workers(ME)[r]; return `<h3>${D.RES_NAME[r]}</h3><p>${n || 'No'} villager${n === 1 ? '' : 's'} gathering.</p>`; }); }
    $('#r-pop').innerHTML = ic('pop') + '<b>0/0</b>';
    tipOn($('#r-pop'), () => (sim ? `<h3>Population</h3><p>${!me().cap ? 'You are on the march, without a town.' : me().pop >= me().cap ? (me().cap >= sim.most(ME) ? 'You have reached the largest possible population.' : 'No room left. Build a house.') : `Room for ${me().cap - me().pop} more.`}</p>` : ''));
    $('#b-idle').innerHTML = ic('idle') + '<b>0</b>'; press($('#b-idle'), e => cycle('v', e.shiftKey)); tipOn($('#b-idle'), () => '<h3>Idle villagers<kbd>.</kbd></h3><p>Jumps to the next villager with nothing to do. Hold Shift to select them all.</p>');
    press($('#b-speed'), () => { const S = [1, 1.5, 2, 3], n = S[(S.indexOf(G().speed) + 1) % 4]; if (G().setSpeed) G().setSpeed(n); snd('click'); drawTop(); }); tipOn($('#b-speed'), () => '<h3>Game speed</h3>');
    press($('#b-sky'), () => { if (!NT() && G().pause) G().pause(true); skyPage(); }); tipOn($('#b-sky'), () => { const k = skyNow(); return k ? `<h3>${skyWords(k).split('. ')[0].replace(/\.$/, '')}</h3><p>${V().sky.weather ? k.say + '. ' : ''}Only to look at: it changes nothing for your town.</p>` : ''; });
    press($('#b-sfx'), () => toggleSound('sfx')); press($('#b-music'), () => toggleSound('music')); tipOn($('#b-sfx'), () => '<h3>Sound<kbd>M</kbd></h3>'); tipOn($('#b-music'), () => '<h3>Music</h3>');
    $('#b-menu').innerHTML = ic('menu'); $('#b-menu').setAttribute('aria-label', 'Game menu'); press($('#b-menu'), () => pauseMenu()); $('#b-help').textContent = '?'; $('#b-help').setAttribute('aria-label', 'Guide'); press($('#b-help'), () => guide()); tipOn($('#b-help'), () => '<h3>Guide<kbd>?</kbd></h3><p>Search for anything in the game.</p>'); tipOn($('#b-menu'), () => '<h3>Game menu<kbd>Esc</kbd></h3>');
    const cancel = $('#mode button');
    cancel.insertAdjacentHTML('beforebegin', `<canvas id="place-pic" width="104" height="104" aria-hidden="true" hidden></canvas><button type="button" class="plain" id="turn-place" aria-label="Turn preview" aria-keyshortcuts="R" hidden>${ic('turn')}Turn<kbd>R</kbd></button>`);
    press($('#turn-place'), turnPlan);
    cancel.insertAdjacentHTML('beforebegin', '<button type="button" class="plain" id="land-tool" aria-label="Choose landscape tool" hidden></button><button type="button" class="plain" id="land-apply" hidden>Apply</button>');
    press($('#land-tool'), landMenu); wireApply($('#land-apply'));
    tipOn($('#land-tool'), () => '<h3>Change landscape tool</h3><p>Pick another tool or check the cost of each one.</p>');
    tipOn($('#land-apply'), () => '<h3>Apply</h3><p>Change the marked ground and pay the price shown. The tool stays in your hand.</p>');
    tipOn($('#turn-place'), () => '<h3>Turn building</h3><p>Face the other way. You can turn it again after building.</p>');
    press(cancel, () => { setMode(null); refresh(); });
  }
  const big = n => (n >= 1e6 ? (Math.floor(n / 1e5) / 10).toFixed(1) + 'm' : n >= 1e5 ? Math.floor(n / 1e3) + 'k' : Math.floor(n).toLocaleString('en')); // what fits beside an icon
  function drawTop() {
    const p = me(), w = sim.workers(ME);
    for (const r of D.RES) { const el = $('#r-' + r); set(el.children[1], 'text', big(p.res[r])); set(el.children[2], 'text', w[r] ? String(w[r]) : ''); }
    set($('#r-pop').children[1], 'text', p.cap ? p.pop + '/' + p.cap : String(p.pop)); set($('#r-pop'), 'cls', 'res pop' + (!p.cap ? '' : p.pop >= p.cap ? ' full' : p.cap - p.pop <= 2 ? ' near' : ''));
    let adv = null; for (const b of sim.blds) if (b.p === ME && b.queue) for (const q of b.queue) if (D.TECHS[q.id] && D.TECHS[q.id].to) adv = q;
    const a = $('#age'), f = adv ? 1 - adv.left / adv.total : 0, town = townName();
    // During an advance, keep the name in reach and put progress on the age line.
    const editable = G().canRename, next = adv && D.TECHS[adv.id].n, percent = Math.floor(f * 100) + '%';
    set(a.children[0], 'html', editable && adv ? `<em>${next}</em> ${percent}` : D.AGES[p.age]);
    drawTownName(a.children[1], !editable && adv ? next + ' ' + percent : town);
    set(a.children[2], 'w', f * 100 + '%'); set(a, 'cls', adv ? 'adv' : town ? 'named' : ''); set(a, 'title', editable ? '' : town);
    // While arranging the town, keep the middle of the map clear even on pause.
    const compact = G().paused && ($('#mode').classList.contains('turnable') || (!$('#dock').hidden && cmds.some(c => c.icon === 'turn' || c.icon === 'relocate')));
    set($('#clock'), 'text', compact ? 'Paused' : time(sim.tick * dt())); set($('#clock'), 'cls', compact ? 'paused' : ''); drawSky();
    const id = $('#b-idle'); set(id.children[1], 'text', String(w.idle || 0)); set(id, 'cls', w.idle ? 'some' : ''); set(id, 'aria-label', (w.idle || 0) + ' idle villagers');
    set($('#b-speed'), 'text', (G().speed || 1) + '×'); set($('#b-speed'), 'aria-label', 'Game speed ' + (G().speed || 1));
    set($('#pausedflag'), 'hidden', !G().paused || compact || !$('#shade').hidden || ended);
    drawCaptain();
    drawRealm();
    let won = null; if (!sim.peace) for (const b of sim.blds) if (b.t === 'wonder' && b.done && b.hp > 0) won = b;
    const we = $('#wonder'), wv = sim.wave, fr = won ? null : fairNow(); set(we, 'hidden', !won && !fr && (!wv || !!sim.over));
    if (fr) set(we, 'html', fr); else if (!won && wv) set(we, 'html', wv.n >= wv.total ? `${ic('sword')}<span>Last wave: finish them</span>` : `${ic('hourglass')}<span>Wave ${wv.n + 1} of ${wv.total} in</span><b>${time(Math.ceil((wv.at - sim.tick) * dt()))}</b>`);
    if (won) { const left = wonderLeft(won), pl = sim.players[won.p]; set(we, 'html', `${ic('hourglass')}<span>${won.p ? `${esc(pl.name)}’s Wonder wins in` : 'Hold your Wonder for'}</span><b>${time(left)}</b>`); }
  }
  function fairNow() { // a World's Fair that stands open, or your own still to be filled
    let mine = null; for (const b of sim.blds) if (b.t === 'fair' && b.done && !b.shut && b.hp > 0) { if (b.openT != null && (b.p === ME || !sim.peace || my().met[b.p])) return `${ic('star')}<span>${b.p === ME ? (sim.peace ? 'Your World’s Fair is open for' : 'Hold your World’s Fair for') : `${esc(names(b.p))}’s World’s Fair ${sim.peace ? 'is open for' : 'wins in'}`}</span><b>${time(Math.ceil(b.openT))}</b>`; if (b.p === ME) mine = b; }
    return mine && !sim.over ? `${ic('crate')}<span>Crates for your World’s Fair</span><b>${Math.floor(mine.got || 0)}/${D.FAIR.crates}</b>` : null;
  }
  function wonderLeft(b) { const v = b.wonderT; return v == null ? D.WONDER_TIME : v; }

  function cycle(kind, all) {
    const list = kind === 'h' ? sim.blds.filter(b => b.p === ME && b.t === 'tc') : sim.units.filter(u => u.p === ME && u.t !== 'train' && (u.t === 'villager') === (kind === 'v') && u.st === 'idle' && !u.ord);
    if (!list.length) return UI.toast(kind === 'v' ? 'No idle villagers' : kind === 'h' ? 'You have no town centre' : 'No idle soldiers');
    if (all) { snd('select'); V().select(list.map(u => u.id)); V().centerOn(list[0].x, list[0].y); return refresh(); }
    let i = list.findIndex(u => u.id > (cyc[kind] || 0)); if (i < 0) i = 0;
    const u = list[i]; cyc[kind] = u.id; snd('select');
    if (V().select) V().select([u.id]); if (V().centerOn) V().centerOn(u.x + (u.sz || 0) / 2, u.y + (u.sz || 0) / 2); refresh();
  }

  /* ---------- adviser ---------- */
  const own = (t, done) => sim.blds.filter(b => b.p === ME && (!t || t.includes(b.t)) && (!done || b.done)).length;
  // The guide page that says more about each step
  const MORE = { 'Gather food': 'gather', 'Train villagers until you have 8': 'training', 'Build a house': 'houses', 'Explore with your Captain': 'explore', 'Chop wood': 'gather', 'Build a mill or lumber camp': 'gather', 'Build a barracks': 'b-barracks', 'Advance to the Village Age': 'ages', 'Train an army of 8': 'fight', 'Choose a discovery': 'discoveries', 'Meet a neighbour': 'meet', 'Plant a garden': 'comforts', 'Send out a trader': 'trade', 'Answer a neighbour’s story': 'stories', 'Build a library': 'library', 'Send scholars to the library': 'library', 'Lay a road': 'roads', 'Let a home grow': 'homes', 'Send a ship to unknown lands': 'voyages', 'Begin a great project': 'projects', 'Build a fine place': 'fine', 'Enter the Age of Steam': 'steam', 'Run your first train': 'rails', 'Send crates by rail': 'factory' };
  const STEPS0 = [
    ['Gather food', 'Drag a box around your villagers, then % the berries or sheep near your town centre.', () => me().stats.gathered.f > 0],
    ['Train villagers until you have 8', 'Select the town centre and train more. Never let it stand idle.', () => sim.units.filter(u => u.p === ME && u.t === 'villager').length >= 8],
    ['Build a house', 'Select a villager, choose Build, then House. Each one makes room for five.', () => own(['house'], 1) > 0],
    ['Explore with your Captain', 'Send your Captain (Y) to a treasure, bandit camp or ruin beyond the fields.', () => !sim.sites || !sim.sites.length || sim.sites.some(s => (s.done && s.by === 0) || s.owner === ME)],
    ['Chop wood', 'Send three or four villagers to the trees.', () => me().stats.gathered.w > 0],
    ['Build a mill or lumber camp', 'Place it right beside the food or trees so nobody walks far.', () => own(['mill', 'lumber'], 1) > 0],
    ['Build a barracks', 'It costs 150 wood and trains your first soldiers.', () => own(['barracks'], 1) > 0],
    ['Advance to the Village Age', 'Finish two different Camp Age buildings and save 400 food, then use the crown at the town centre.', () => me().age >= 2],
    ['Train an army of 8', 'Mix spearmen and archers. Attack-move sends them out to fight.', () => sim.units.filter(u => u.p === ME && u.t !== 'villager').length >= 8],
  ];
  const PSTEPS = [
    STEPS0[0], STEPS0[1],
    ['Choose a discovery', 'Press the book at the top right (K). Your people think it over while they work.', () => me().study.cur || Object.keys(me().disc).length > 0],
    STEPS0[2], STEPS0[4],
    ['Meet a neighbour', 'Send your Captain (Y) out to explore. The other towns are friendly.', () => Object.keys(my().met).length > 0], STEPS0[5],
    ['Plant a garden', 'Discover Pottery first. Then select a villager, choose Town, and set the garden among your houses.', () => own(['garden'], 1) > 0],
    ['Advance to the Village Age', 'Finish two different Camp Age buildings and save 400 food, then use the crown at the town centre.', () => me().age >= 2],
    ['Send out a trader', 'Build a market and train a trader there. It finds its own way to a neighbour.', () => sim.peace.earned[ME] > 0 || sim.units.some(u => u.p === ME && u.t === 'trader')],
    ['Answer a neighbour’s story', 'When a neighbour has a story, a scroll shows under their name at the top right. Press it and choose what to do.', () => Object.keys(my().told || {}).length > 0 || Object.values(my().tales || {}).some(t => t.job) || !sim.players.some(p => p.level && !p.out)],
    ['Build a library', 'Discover Writing first. Libraries bring new discoveries sooner.', () => own(['library'], 1) > 0],
    ['Send scholars to the library', 'Select a villager or two and % the library. They study there, or write a book you choose.', () => Object.keys(me().books || {}).length > 0 || sim.blds.some(b => b.p === ME && b.t === 'library' && (b.gar || []).length)],
    ['Lay a road', 'Select a house and choose Lay a road from here, or draw one yourself: select a villager, choose Town, then Road.', () => sim.road.some(v => v === ME + 1)],
    ['Let a home grow', 'A house with two comforts and a road becomes a townhouse, once you have a mill and a market. Select one to see what it still needs.', () => HOMES.counts(sim, ME).slice(2).some(Boolean)],
    ['Begin a great project', 'In the Kingdom Age, select a villager and choose Projects. A square, a harbour or gardens grow in four stages, and use the food your farms have saved.', () => sim.blds.some(b => b.p === ME && D.BUILDINGS[b.t].project)],
    ['Build a fine place', 'Gold piles up in a rich town. Select a villager and choose Town, then Fine places. Squares, a lake or a bandstand cost gold and nothing else.', () => sim.blds.some(b => b.p === ME && D.BUILDINGS[b.t].fine)],
    ['Send a ship to unknown lands', 'Raise the first stage of a Grand Harbour, then open its chart (L). Choose a land, a crew and what they carry.', () => { const S = VG() && VG().peek(sim, ME); return !!S && (S.ships.length > 0 || S.logs.length > 0); }],
    ['Enter the Age of Steam', 'Study Steam power, raise an engine house, then advance at the town centre. Every discovery of this age opens a new building.', () => me().age > 5],
    ['Run your first train', 'Discover Railways. Build two stations far apart, select one and lay track to the other, then build a train.', () => !!RL() && RL().trains(sim, ME).some(u => u.run)],
    ['Send crates by rail', 'Discover Manufacture. Build a factory near a station and send villagers in to work.', () => sim.blds.some(b => b.p === ME && b.t === 'factory' && b.crates >= 1) || sim.units.some(u => u.p === ME && u.load)],
  ];
  function drawGoals() {
    const el = $('#adviser'), M = CAMPAIGN.byId(sim.mission.id), L = CAMPAIGN.goals(sim), cur = L.find(g => !g.ok && !g.opt && !g.end) || L.find(g => !g.ok && !g.end), small = UI._advSmall;
    const cnt = g => (g.left ? g.left : g.n ? `${Math.floor(g.n[0])}/${g.n[1]}${g.n[2] || ''}` : '');
    const sig = [small, L.map(g => g.id + +g.ok + cnt(g) + +!!g.at).join()].join('|'); set(el, 'hidden', false); if (sig === advSig) return; advSig = sig; el.className = 'goals' + (small ? ' small' : '');
    const li = g => `<li class="${g.ok ? 'ok' : g === cur ? 'now' : ''}${g.at ? ' go' : ''}" data-g="${g.id}" ${g.at ? 'role="button" tabindex="0" title="Show on the map"' : ''}><i>${g.ok ? ic('check') : ''}</i><span>${g.t}</span>${cnt(g) ? `<em>${cnt(g)}</em>` : ''}</li>`;
    const main = L.filter(g => !g.opt), opt = L.filter(g => g.opt), f = document.activeElement, was = f && el.contains(f) && f.dataset.g;
    el.innerHTML = `<button type="button" class="ah" aria-expanded="${!small}"><span>${M.n}</span><b>${main.filter(g => g.ok).length}/${main.length}</b></button><ol>${main.map(li).join('')}</ol>${opt.length ? `<p class="oh">If you can</p><ol class="extra">${opt.map(li).join('')}</ol>` : ''}` + (cur ? `<p class="cur"><b>${cur.t}${cnt(cur) ? ' (' + cnt(cur) + ')' : ''}. </b>${cur.h.replace('%', touch() ? 'tap' : 'right-click')}</p>` : '');
    press(el.querySelector('.ah'), () => { UI._advSmall = !UI._advSmall; drawAdviser(); });
    const go = e => { const g = CAMPAIGN.goals(sim).find(q => q.id === e.dataset.g); if (g && g.at) { sim.reveal(g.at[0], g.at[1], 3); V().centerOn(g.at[0], g.at[1]); if (V().ping) V().ping(g.at[0], g.at[1], '#ffd76a'); snd('click'); } };
    el.querySelectorAll('li.go').forEach(e => { e.addEventListener('click', () => go(e)); e.addEventListener('keydown', k => { if (k.key === 'Enter' || k.key === ' ') { k.preventDefault(); k.stopPropagation(); go(e); } }); if (e.dataset.g === was) e.focus(); });
  }
  /* ---------- people talking ---------- */
  let talk = [], talkEnd = 0, talkOf = null; // talkOf: the neighbour whose story the words on screen begin
  function nextLine() {
    const el = $('#talk'), l = talk.shift(); talkOf = l && l.tale != null ? l.tale : null; if (!l) { el.hidden = true; talkEnd = 0; return; }
    const w = CAMPAIGN.WHO[l.who]; paint(el.querySelector('canvas'), 'u', w.t, l.col || w.c, 3, w.lv ? { lv: w.lv } : null); el.querySelector('b').textContent = w.n; el.querySelector('i').textContent = l.text; el.classList.toggle('ask', talkOf != null); el.title = talkOf != null ? 'Answer' : '';
    el.hidden = true; void el.offsetWidth; el.hidden = false; talkEnd = 2600 + l.text.length * 62;
  }
  let talkAt = 0;
  function tickTalk() { const n = performance.now(), d = Math.min(250, n - talkAt); talkAt = n; if (G().paused || !$('#shade').hidden) return; if (talkEnd > 0) { talkEnd -= d; if (talkEnd <= 0) nextLine(); } else if (talk.length) nextLine(); }

  /* ---------- campaign ---------- */
  let campAt = -1;
  const goalWords = M => M.goals.filter(g => g.opt).length;
  function campaign(i) {
    const R = G().progress(), L = CAMPAIGN.MISSIONS; if (i == null) i = campAt >= 0 ? campAt : Math.min(R.done, L.length - 1); i = Math.max(0, Math.min(i, L.length - 1)); campAt = i;
    const M = L[i], open = i <= R.done, met = (R.met[M.id] || []).length, need = i > 0 && open && L[i - 1].perks.length && !R.perks[i - 1];
    let xp = R.xp[i] || 0, lv = 1; while (lv < 5 && xp >= D.HERO_XP[lv + 1]) lv++;
    const kept = R.perks.slice(0, i).filter(Boolean);
    openDialog('campaign', `<h2>The Captain’s Road</h2><div class="camp"><ol class="road">${L.map((m, k) => `<li><button type="button" data-m="${k}" class="${k === i ? 'on' : ''} ${k < R.done ? 'done' : k === R.done ? 'next' : 'shut'}" ${k > R.done ? 'disabled' : ''} ${k === i ? 'aria-current="true"' : ''}><i>${k < R.done ? ic('check') : k + 1}</i><span><b>${m.n}</b><small>${k > R.done ? 'Not reached yet' : k < R.done ? `Won. ${(R.met[m.id] || []).length} of ${goalWords(m)} extra goals` : 'Next on the road'}</small></span></button></li>`).join('')}</ol>
      <section class="brief"><h3>${M.n}</h3><p class="where">${D.MAPS[M.map].n}, about ${M.mins}</p>${M.brief.map(t => `<p>${t}</p>`).join('')}
      <p class="cap"><canvas width="96" height="96"></canvas><span><b>Your Captain, level ${Math.min(lv, M.cap)}</b>${kept.length ? kept.map(k => D.PERKS[k].n).join(', ') : 'No keepsakes yet'}</span></p>
      ${need ? perkHtml(i - 1) : ''}<div class="speeds" role="group" aria-label="Difficulty">${Object.keys(CAMPAIGN.SCALE).map(k => `<button type="button" data-l="${k}" aria-pressed="${R.level === k}">${D.LEVELS[k].n}</button>`).join('')}</div>
      <button type="button" class="big" data-first data-go>${i < R.done ? 'Play again' : 'March out'}</button></section></div><button type="button" class="plain back" data-a="closecamp">Back</button>`, 'wide campaign');
    const d = $('#dialog'); paint(d.querySelector('.cap canvas'), 'u', 'hero', D.COLORS[0], 3, { lv: Math.min(lv, M.cap) }); void met;
    d.querySelectorAll('[data-m]').forEach(b => b.addEventListener('click', () => { snd('click'); campaign(+b.dataset.m); }));
    d.querySelectorAll('[data-l]').forEach(b => b.addEventListener('click', () => { snd('click'); R.level = b.dataset.l; G().keepProgress(); d.querySelectorAll('[data-l]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); }));
    wirePerks(d, i - 1);
    d.querySelector('[data-go]').addEventListener('click', () => { snd('click'); march(i); });
  }
  function march(i) { closeDialog(); UI.hideMenu(); campAt = -1; try { if (has('AUDIO')) AUDIO.start(); } catch (e) { /* optional */ } applySound(); G().startMission(i); }
  const perkHtml = i => `<fieldset class="perks"><legend>Choose a keepsake for your Captain</legend><div>${CAMPAIGN.MISSIONS[i].perks.map(k => `<button type="button" data-p="${k}" aria-pressed="${G().progress().perks[i] === k}"><b>${D.PERKS[k].n}</b><small>${D.PERKS[k].d}</small></button>`).join('')}</div></fieldset>`;
  function wirePerks(d, i) { d.querySelectorAll('[data-p]').forEach(b => b.addEventListener('click', () => { snd('click'); G().pickPerk(i, b.dataset.p); d.querySelectorAll('[data-p]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); })); }
  function missionOver() {
    const m = sim.mission, i = CAMPAIGN.indexOf(m.id), M = CAMPAIGN.MISSIONS[i], win = sim.over.winner === ME, last = i === CAMPAIGN.MISSIONS.length - 1, P = me().stats;
    const li = g => `<li class="${m.got[g.id] ? 'ok' : 'no'}"><i>${m.got[g.id] ? ic('check') : ''}</i>${g.t}${g.opt ? ' <small>extra</small>' : ''}</li>`;
    openDialog('over', `<h1 class="${win ? 'won' : 'lost'}">${win ? (last ? 'The road ends' : 'Victory') : 'Defeat'}</h1><p class="lead">${win ? M.win : esc(m.text) + ' ' + M.lose}</p>
      <ul class="results">${M.goals.filter(g => win || !g.end).map(li).join('')}</ul><p class="tally">${time(sim.tick * dt())} played. ${P.kills} enemies beaten, ${P.lost} of yours lost.</p>
      ${win && M.perks.length ? perkHtml(i) : ''}<div class="col">${win ? (last ? '<button type="button" class="big" data-first data-a="doquit">Back to title</button>' : `<button type="button" class="big" data-first data-next>Next: ${CAMPAIGN.MISSIONS[i + 1].n}</button>`) : '<button type="button" class="big" data-first data-again>Try again</button>'}
      <div class="two"><button type="button" data-a="look">Look at the map</button><button type="button" data-a="doquit">Back to title</button></div></div>`, 'wide end mission');
    const d = $('#dialog'); wirePerks(d, i); const n = d.querySelector('[data-next]'), a = d.querySelector('[data-again]');
    if (n) n.addEventListener('click', () => { snd('click'); campaign(i + 1); }); if (a) a.addEventListener('click', () => { snd('click'); march(i); });
  }
  /* "Show me" does the first half of a step: it selects who is needed, opens the right page and points at the place. The order itself is left to the player. */
  const anyone = () => { const v = sim.units.filter(u => u.p === ME && u.t === 'villager'), i = v.filter(u => u.st === 'idle' && !u.ord); return i.length ? i : v.slice(0, 1); };
  function showPlace(x, y) { // Point into the clear strip of map between the phone panels.
    let offset = 0;
    if (innerWidth <= 820 && innerHeight > 520) {
      const top = Math.max(...['#adviser', '#minibox', '#toasts'].map(k => $(k).getBoundingClientRect().bottom));
      const bottom = $('#sel').getBoundingClientRect().top || $('#cmd').getBoundingClientRect().top;
      if (top < bottom) offset = ((top + bottom - innerHeight) / 2) / (32 * V().cam.z);
    }
    V().centerOn(x - offset, y - offset); V().ping(x, y, '#ffd76a');
  }
  function lead(es, pg, target) { // select, open a page of the panel, look there
    if (!es.length) return; V().select(es.map(e => e.id)); page = pg || 'orders'; refresh();
    if (target) { const d = D.NODES[target.t].animal ? 0 : .5; return showPlace(target.x + d, target.y + d); }
    const low = innerHeight * .12 / V().cam.z / 32; /* the panel covers the foot of the map */
    V().centerOn(es[0].x + (es[0].sz || 0) / 2 + low, es[0].y + (es[0].sz || 0) / 2 + low);
  }
  function toNode(r, words) {
    const v = anyone(); if (!v.length) return err('You have no villagers. Train one at the town centre');
    const choices = sim.nodes.filter(n => D.NODES[n.t].r === r && !n.dead && (sim.revealed || sim.fog[(n.y | 0) * sim.W + (n.x | 0)])).sort((a, b) => Math.hypot(a.x - v[0].x, a.y - v[0].y) - Math.hypot(b.x - v[0].x, b.y - v[0].y));
    const n = (r === 'f' && choices.find(n => n.t === 'berries')) || choices[0];
    if (!n) return lead(v);
    UI.toast(`Your villagers are selected. Now ${touch() ? 'tap' : 'right-click'} the ${D.NODES[n.t].animal ? n.t : words}`, 'gold');
    lead(v, 'orders', n);
  }
  const toBuild = (pg, t) => () => { lead(anyone().slice(0, 1), pg); glow = t; refresh(); }, toHall = t => () => { const b = sim.blds.find(b => b.p === ME && b.t === (t || 'tc') && b.done); if (b) lead([b]); else err('Build a ' + D.BUILDINGS[t || 'tc'].n.toLowerCase() + ' first'); };
  const toHero = () => { pickHero(true); UI.toast(`Your Captain is selected. ${touch() ? 'Tap' : 'Right-click'} the dark edge of the map to explore`, 'gold'); };
  let glow = null; // the button "Show me" points at
  const SHOW = {
    'Gather food': () => toNode('f', 'berries'), 'Chop wood': () => toNode('w', 'trees'), 'Train villagers until you have 8': toHall(), 'Build a house': toBuild('build', 'house'), 'Build a mill or lumber camp': toBuild('build', 'mill'), 'Build a barracks': toBuild('build', 'barracks'),
    'Explore with your Captain': toHero, 'Meet a neighbour': toHero, 'Choose a discovery': () => tree(), 'Plant a garden': toBuild('town', 'garden'), 'Advance to the Village Age': toHall(), 'Train an army of 8': toHall('barracks'), 'Send out a trader': toHall('market'), 'Answer a neighbour’s story': () => realm(),
    'Build a library': toBuild('town', 'library'), 'Send scholars to the library': toHall('library'), 'Lay a road': () => drawRoad(), 'Begin a great project': toBuild('projects'), 'Build a fine place': toBuild('fine'), 'Enter the Age of Steam': toHall(),
  };
  function drawAdviser() {
    const el = $('#adviser'); if (sim.mission) return drawGoals();
    if (store.get('adviser', 'on') === 'off' || UI._advOff) { set(el, 'hidden', true); return; }
    const STEPS = sim.peace ? PSTEPS : STEPS0; STEPS.forEach((s, i) => { try { if (!steps[i] && s[2]()) steps[i] = true; } catch (e) { /* stat not there yet */ } });
    const cur = STEPS.findIndex((s, i) => !steps[i]); if (cur < 0 && !UI._advDone) { UI._advDone = UI._advSmall = true; } // nothing left to teach: out of the way
    const small = UI._advSmall, sig = [cur, small, STEPS.map((s, i) => +!!steps[i]).join(''), cur < 0 && PC() ? PC().GOALS.map(g => g.now(sim, ME) + '' + !!my().won[g.id]).join() : ''].join('|');
    set(el, 'hidden', false);
    if (sig === advSig) return; advSig = sig;
    const n = steps.filter(Boolean).length, from = Math.max(0, Math.min(cur - 4, STEPS.length - 12)); // twelve lines at a time, or the list reaches down to the panel
    el.className = small ? 'small' : '';
    el.innerHTML = `<button type="button" class="ah" aria-expanded="${!small}"><span>${cur < 0 ? 'Ways to win' : 'Adviser'}</span><b>${cur < 0 ? '' : n + '/' + STEPS.length}</b></button>` + (cur < 0
      ? sim.peace ? `<ol class="ways">${PC().GOALS.map(goalLi).join('')}</ol><p class="cur"><b>${Object.keys(my().won).length} of ${PC().GOALS.length} reached. </b>${Object.keys(my().won).length ? '' : 'Reach any one of them, in your own time.'}</p>` : '<p class="cur">Your town stands on its own feet. Now take the field.</p>'
      : `<ol>${STEPS.map((s, i) => (i < from || i >= from + 12 ? '' : `<li class="${steps[i] ? 'ok' : i === cur ? 'now' : ''}"><i>${steps[i] ? ic('check') : ''}</i>${s[0]}</li>`)).join('')}</ol><p class="cur"><b>${STEPS[cur][0]}. </b>${touch() && !cur ? 'Press Show me, then tap the berries near your town centre.' : STEPS[cur][1].replace('%', touch() ? 'tap' : 'right-click')}</p>`) + `<div class="al">${cur >= 0 && SHOW[STEPS[cur][0]] ? '<button type="button" class="plain show">Show me</button>' : ''}<button type="button" class="link more">${cur < 0 ? 'Open the guide' : 'Tell me more'}</button><button type="button" class="link off">Hide</button></div>`; const sh = el.querySelector('.show'); if (sh) press(sh, () => { snd('click'); SHOW[STEPS[cur][0]](); });
    press(el.querySelector('.ah'), () => { UI._advSmall = !UI._advSmall; drawAdviser(); });
    press(el.querySelector('.more'), () => guide(cur < 0 ? null : MORE[STEPS[cur][0]])); press(el.querySelector('.off'), () => { store.set('adviser', 'off'); UI._advOff = true; drawAdviser(); UI.toast('You can bring the adviser back from the menu'); });
  }

  /* ---------- peaceful games: discoveries, neighbours and ways to win ---------- */
  const PC = () => sim && sim.peace && has('PEACE'), rl = {};
  const canMeet = () => PC() && !sim.over && has('COUNCIL_UI');
  const councilBtn = () => canMeet() ? `<button type="button" class="wc-enter" data-a="council">${ic('hands')}World Council</button>` : '';
  let council = null;
  function councilRoom(start) {
    if (!canMeet()) return;
    const back = dialogKind, draft = $('#dialog .sayf input')?.value || '';
    const gifts = () => {
      const text = $('#dialog .sayf input')?.value;
      realm(); if (text != null && $('#dialog .sayf input')) $('#dialog .sayf input').value = text;
    };
    const close = () => { if (back === 'realm') gifts(); else if (back === 'pause') pauseMenu(); else resume(); };
    const action = (a, id) => {
      if (id === 'trade' && NT()) return gifts();
      resume();
      if (a === 'map') { const b = COUNCIL.site(sim, ME, id); if (b) { lead([b]); showPlace(...sim.mid(b)); } }
      else if (id === 'visit') {
        const h = hero(), b = PC().town(sim, 1 - ME);
        if (!h || !b) return err('Wait for your Captain and a town centre');
        const xy = sim.nearFree(b.x + 2, b.y + 5, ME, 6);
        if (!xy) return err('There is no room near the other town');
        if (cmd({ c: 'move', ids: [h.id], x: xy[0], y: xy[1] }) === true) { V().select([h.id]); showPlace(...xy); }
      } else if (id === 'road') drawRoad();
      else if (id === 'sail') chartRoom();
      else if (id === 'study') toHall('library')();
      else if (id === 'rail') toHall('station')();
      else if (id === 'trade') toHall('market')();
      else toBuild('build', id)();
    };
    const open = html => openDialog('council', html, 'wide council');
    council = COUNCIL_UI.mount({ s: sim, p: ME, start, open, close, action, town: townName, cmd, esc, ic, press, tipOn, snd, chat: NT() ? sayBox() : '' });
    council.close = close;
    if (NT()) { wireFriend($('#dialog')); $('#dialog .sayf input').value = draft; }
  }
  const near1 = n => (Math.round(n * 10) / 10).toFixed(n < 10 ? 1 : 0);
  function makeRealm() {
    const el = $('#realm'); if (!el) return;
    el.innerHTML = `<button type="button" class="rk">${ic('book')}<span><b></b><i class="pb"><u></u></i></span><kbd>K</kbd></button><button type="button" class="rn">${ic('crown')}<span></span><kbd>N</kbd></button><div class="nbs sea"></div><div class="nbs"></div>`;
    rl.el = el; rl.k = el.querySelector('.rk'); rl.n = el.querySelector('.rn'); rl.sea = el.querySelector('.sea'); rl.box = el.querySelector('.nbs:not(.sea)');
    if (has('COUNCIL_UI')) {
      rl.n.insertAdjacentHTML('afterend', `<button type="button" class="wc-enter">${ic('hands')}<span>World Council<small></small></span></button>`);
      rl.wc = el.querySelector('.wc-enter');
      press(rl.wc, () => councilRoom()); tipOn(rl.wc, () => '<h3>World Council<kbd>Shift + N</kbd></h3><p>Choose a plan, build a landmark, invite visitors, renew resources or trade regularly.</p>');
    }
    press(rl.k, () => tree()); press(rl.n, () => realm()); tipOn(rl.k, () => PC() && (() => { const id = me().study.cur, T = id && D.DISC[id]; return `<h3>${T ? 'Studying: ' + T.n : 'Nothing is being studied'}<kbd>K</kbd></h3><p>${T ? T.d : 'Open the discoveries and choose what your people should learn.'}</p><p class="st">${near1(sim.peace.rate[ME])} knowledge a minute</p>`; })());
    tipOn(rl.n, () => PC() && `<h3>Your realm<kbd>N</kbd></h3><p>${NT() ? 'Give or ask for goods, start a trade route and see how close you are to becoming allies.' : 'Renown, neighbours and the ways to win.'}</p>`);
  }
  const TL = () => PC() && has('STORIES');
  const pct = v => (v == null ? '' : ` <em>${Math.floor(v * 100)}%</em>`);
  function taleHtml(q) { // the story a neighbour is telling: a question waiting for an answer, or a job under way
    const t = TL() && STORIES.view(sim, ME, q); if (!t) return ''; return `<button type="button" class="plain tale${t.job ? '' : ' ask'}" data-tale>${ic(t.job ? 'hourglass' : 'scroll')}<span>${esc(t.job ? t.job.d : t.n)}</span>${t.job ? pct(t.job.part) : ''}</button>`;
  }
  // One neighbour: friendship, what they ask for, and what you can do about it. Shared by the panel and the realm screen.
  function nbHtml(q, detail = false) {
    const P = PC(), L = sim.players[q], v = P.friend(sim, ME, q), r = P.rankOf(v), w = my().want[q], hu = !!P.of(sim, q), more = TL() && r < 3 ? STORIES.short(sim, ME, q) : 0, a = P.STEPS[r], b = P.STEPS[r + 1] || 100;
    const score = detail && !hu && r < 3 ? `<small class="bond">${Math.floor(v)}/${P.STEPS[3]} friendship · ${STORIES.BOND_NEED - more}/${STORIES.BOND_NEED} stories</small>` : '';
    return `<div class="nb" data-q="${q}"><b><i class="dot" style="background:${L.color}"></i>${esc(townName(q) ? friendName() : L.name)}</b><small>${P.RANK[r]}</small><i class="pb" ${more ? `title="Share ${more} more ${more === 1 ? 'story' : 'stories'} with them to become allies"` : ''}><u style="width:${r === 3 ? 100 : Math.round((v - a) / (b - a) * 100)}%"></u></i>${w ? `<p>Asks for ${w.n} ${D.RES_NAME[w.r].toLowerCase()}</p><button type="button" class="plain send" data-c="send">${ic(w.r)}Send it</button>` : ''}${hu ? '<button type="button" class="plain gift" data-share title="Give, ask or trade">Gifts</button>' : `<button type="button" class="plain gift" data-c="gift" title="Give 100 gold" ${v >= 100 ? 'hidden' : ''} ${(my().gift[q] || 0) > sim.tick || me().res.g < 100 ? 'disabled' : ''}>${ic('g')}Gift</button>`}${score}${taleHtml(q)}</div>`;
  }
  function wireNb(box, after) { box.querySelectorAll('[data-tale]').forEach(b => press(b, () => { snd('click'); story(+b.closest('.nb').dataset.q); })); box.querySelectorAll('[data-share]').forEach(b => press(b, () => realm())); box.querySelectorAll('[data-c]').forEach(b => press(b, () => { if (cmd({ c: b.dataset.c, q: +b.closest('.nb').dataset.q }) === true) snd('order'); after(); })); }
  const tiny = () => innerWidth <= 820 || innerHeight <= 520;
  function drawRealm() {
    if (!rl.el) return; const P = PC(); set(rl.el, 'hidden', !P); if (!P) return;
    if (rl.wc) {
      set(rl.wc, 'hidden', sim.over || me().age < D.COUNCIL.age);
      set(rl.wc.querySelector('small'), 'text', COUNCIL_UI.brief(sim.peace.council, ME));
      set(rl.wc, 'cls', 'wc-enter' + (sim.peace.council && COUNCIL_UI.pending(sim.peace.council, ME) ? ' ask' : ''));
    }
    const S = me().study, id = S.cur, T = id && D.DISC[id], all = Object.keys(D.DISC).every(k => me().disc[k]), E = sim.peace;
    set(rl.k, 'cls', 'rk' + (!T && !all ? ' idle' : '')); set(rl.k.querySelector('b'), 'text', T ? T.n : all ? (tiny() ? 'All made' : 'All discoveries made') : tiny() ? 'Discover' : 'Choose a discovery'); set(rl.k.querySelector('u'), 'w', T ? Math.min(100, Math.round((S.got[id] || 0) / T.cost * 100)) + '%' : all ? '100%' : '0%');
    const asks = Object.keys(my().want).length + (TL() ? STORIES.asks(sim, ME) : 0) + (VG() ? VG().asks(sim, ME) : 0); set(rl.n.querySelector('span'), 'html', `${NT() ? `<b class="fame" title="Renown">${big(E.fame[ME])}</b><i class="gifts">Gifts<span> &amp; trade</span></i>` : `<i class="w">Renown </i><b>${big(E.fame[ME])}</b>`}${asks ? `<em>${asks}</em>` : ''}`); set(rl.n, 'aria-label', `${NT() ? 'Gifts and trade. ' : ''}Your realm. Renown ${Math.floor(E.fame[ME])}${asks ? `, ${asks} request${asks > 1 ? 's' : ''}` : ''}`);
    const l = P.others(sim, ME).filter(q => my().met[q]), h = l.length ? l.map(q => nbHtml(q)).join('') : '<p class="none">You have not met anybody yet. Send your Captain to explore.</p>';
    const hs = seaHtml(); if (rl.hs !== hs) { rl.hs = hs; rl.sea.innerHTML = hs; wireSea(rl.sea); }
    if (rl.h !== h) { rl.h = h; const f = document.activeElement, was = f && rl.box.contains(f) && [f.closest('.nb').dataset.q, f.dataset.c || (f.hasAttribute('data-share') ? 'share' : 'tale')]; rl.box.innerHTML = h; wireNb(rl.box, drawRealm); if (was) { const n = rl.box.querySelector(`[data-q="${was[0]}"] ${was[1] === 'tale' || was[1] === 'share' ? `[data-${was[1]}]` : `[data-c=${was[1]}]`}`); if (n) n.focus(); } }
  }
  // The window of a story: what the neighbour says, and the ways to answer. Rules and words are in stories.js.
  function story(q) {
    const t = TL() && STORIES.view(sim, ME, q); if (!t) return; if (G().pause) G().pause(true); const L = sim.players[q], w = CAMPAIGN.WHO[PC().who(sim, q)], j = t.job, kbd = !touch();
    const price = c => (c ? `<span class="cost">${D.RES.filter(r => c[r]).map(r => `<i class="${me().res[r] < c[r] ? 'no' : ''}">${ic(r)}${c[r].toLocaleString('en')}</i>`).join('')}</span>` : '');
    const how = j && { find: 'Press Y to select your Captain, then % the place.', work: 'Select villagers, then % the place. More hands are quicker, and your neighbour’s people work beside them.', build: 'Select a villager, choose Town, and place it.', study: 'Send villagers into a finished library. The time counts while they study, not while they write.' }[j.k];
    openDialog('tale', `<div class="tl"><canvas width="120" height="120"></canvas><div><h2>${esc(t.n)}</h2><p class="by"><i class="dot" style="background:${L.color}"></i>${esc(L.name)}</p></div></div><p class="lead">${esc(t.text)}</p>${j
      ? `<p class="job"><b>${esc(j.d)}.</b> ${how ? how.replace('%', touch() ? 'tap' : 'right-click') : 'Nothing more to do. You will hear when it is over.'}${j.wolves ? ' Wolves have been seen there.' : ''}</p>${j.part != null ? `<i class="pb"><u style="width:${Math.round(j.part * 100)}%"></u></i>` : ''}<div class="col">${j.x != null ? '<button type="button" class="big" data-first data-show>Show me the place</button>' : ''}<div class="two"><button type="button" ${j.x != null ? '' : 'data-first'} data-a="resume">Back to your town</button><button type="button" data-i="-1">Give this up</button></div></div>`
      : `<div class="ans">${t.choices.map((c, n) => `<button type="button" data-i="${c.i}" class="${c.off ? 'off' : ''}" ${c.lock ? 'disabled' : ''} ${n ? '' : 'data-first'}><b>${kbd ? `<kbd>${n + 1}</kbd>` : ''}${esc(c.t)}</b>${price(c.cost)}<small>${c.off ? 'They will find another time to ask' : [c.lock, c.first, c.gain].filter(Boolean).map(esc).join('. ')}</small></button>`).join('')}</div>`}`, 'tale');
    const d = $('#dialog'); paint(d.querySelector('canvas'), 'u', w.t, L.color, 3, w.lv ? { lv: w.lv } : null);
    d.querySelectorAll('[data-i]').forEach(b => b.addEventListener('click', () => { if (cmd({ c: 'tale', q, i: +b.dataset.i, at: t.at }) === true) snd('order'); resume(); }));
    const m = d.querySelector('[data-show]'); if (m) m.addEventListener('click', () => { snd('click'); resume(); V().centerOn(j.x, j.y); if (V().ping) V().ping(j.x, j.y, '#ffd76a'); });
  }
  /* ---------- great voyages: the chart, fitting out a ship, what it meets, and its log. Rules and words are in voyages.js, pictures in art-voyages.js ---------- */
  const AV = () => window.ART_VOYAGES, theLand = id => D.LANDS[id].n.replace(/^The /, 'the '), theShip = n => VG().SHIPS[n].replace(/^t/, 'T');
  let landAt = null, fitAt = null, sailed = null, logSeen = 0, seaTab = 'land'; // land on the chart; what is packed; the answer just given: { n, from }; when the last log was read
  const seaWords = w => (w.leg === 'out' ? 'On the way to ' : 'Sailing home from ') + theLand(w.to), seaTime = w => time(Math.max(0, w.left));
  function seaHtml() { // the ships, for the panel at the top right and the realm screen
    if (!VG() || !VG().harbour(sim, ME) && !VG().peek(sim, ME).ships.length) return ''; const S = VG().peek(sim, ME), row = (n, k, i, t, x, cls) => `<div class="nb ship"><b>${ic('ship')}${theShip(n)}</b><button type="button" class="plain tale ${cls}" data-${k}="${i}">${ic(cls ? 'scroll' : 'compass')}<span>${esc(t)}</span>${x}</button></div>`;
    return S.ships.map(v => { const w = VG().view(sim, ME, v.n); return row(v.n, 'ship', v.n, w.ask ? w.ask.title : seaWords(w), w.ask ? '' : pct(w.part), w.ask ? 'ask' : ''); }).join('') + (S.logs[0] && S.logs[0].home > logSeen ? row(S.logs[0].n, 'log', 0, `Home from ${theLand(S.logs[0].to)}`, '', 'ask') : '');
  }
  function wireSea(box) { box.querySelectorAll('[data-ship]').forEach(b => press(b, () => { snd('click'); shipRoom(+b.dataset.ship); })); box.querySelectorAll('[data-log]').forEach(b => press(b, () => { snd('click'); logRoom(+b.dataset.log); })); }
  const pictures = d => { const A = AV(); if (!A) return; d.querySelectorAll('canvas[data-sc]').forEach(c => A.scene(c, c.dataset.sc, me().color)); d.querySelectorAll('canvas[data-face]').forEach(c => A.face(c, c.dataset.face)); d.querySelectorAll('canvas[data-find]').forEach(c => A.find(c, c.dataset.find, !!c.dataset.dim)); };
  const scene = sc => `<canvas class="scene" width="1240" height="400" data-sc="${sc}" aria-hidden="true"></canvas>`, findPic = (id, dim) => `<canvas width="112" height="112" data-find="${id}" ${dim ? 'data-dim="1"' : ''} aria-hidden="true"></canvas>`;
  const findLi = (id, got) => { const F = D.FINDS[id]; return `<li class="${got ? '' : 'dim'}">${findPic(id, !got)}<span><b>${got ? F.n : { animal: 'An animal', plant: 'A plant', treasure: 'A treasure' }[F.kind]}</b>${got ? `<small>${F.d}</small>` : '<small>Not brought home yet</small>'}</span></li>`; };
  const cargo = h => VG().HOLD.filter(k => h[k]).map(k => `<i title="${VG().crates(h[k], k)}">${ic(D.CRATES[k].ic)}${h[k]}</i>`).join('') || '<i>empty</i>';
  function chartRoom(to) {
    const X = VG(); if (!X) return; if (G().pause) G().pause(true); const S = X.peek(sim, ME), L = D.LANDS, F = X.finds(sim, ME), n = X.charted(sim, ME), all = Object.keys(L), k = Object.keys(F).length; if (to) { landAt = to; seaTab = 'land'; }
    if (!landAt) landAt = all.find(l => !S.been[l] && !X.lock(sim, ME, l)) || all.find(l => !S.been[l]) || all[0]; const st = l => (S.been[l] ? 'charted' : !L[l].from || L[l].from.some(q => S.been[q]) ? 'open' : 'dark'), T = L[landAt], s = st(landAt), no = X.lock(sim, ME, landAt), title = l => (st(l) === 'dark' ? 'Unknown waters' : L[l].n);
    const land = `<h3>${title(landAt)}</h3><p>${s === 'dark' ? 'The chart is blank here. Somebody has to find the way first.' : s === 'open' ? T.hint + ' Nobody from your town has been there.' : X.LAND[landAt].again}</p><p class="far">${['', 'Nearby seas', 'Open sea', 'The far ocean'][T.sea]}, about ${time(X.time(T.sea, [], me()) * 2)} there and back</p><ul class="finds">${T.finds.map(f => findLi(f, F[f])).join('')}</ul>${no ? `<p class="why">${esc(no)}.</p>` : ''}<button type="button" class="big" data-fit ${no ? 'disabled' : 'data-first'}>Fit out a ship</button>`;
    const got = k ? `<ul class="finds">${Object.keys(D.FINDS).filter(f => F[f]).map(f => findLi(f, 1)).join('')}</ul>` : '<p>Nothing yet. Every land has two things worth bringing home: an animal, a plant or a treasure.</p>';
    const logs = S.logs.length ? `<div class="logs">${S.logs.map((v, i) => `<button type="button" class="plain" data-log="${i}"><b>${theLand(v.to).replace(/^t/, 'T')}</b><small>${theShip(v.n)}${v.fresh ? ', first landing' : ''}</small></button>`).join('')}</div>` : '<p>No ship has come home yet. Their stories will be kept here.</p>';
    openDialog('chart', `<h2>The wide world</h2><p class="tn">${n} of ${all.length} lands charted, ${k} of ${Object.keys(D.FINDS).length} finds brought home</p><div class="vmap"><div><div class="cw"><canvas width="1500" height="930" aria-hidden="true"></canvas>${all.map(l => `<button type="button" class="ld ${st(l)}${L[l].at[0] > 76 ? ' edge' : ''}" data-l="${l}" style="left:${L[l].at[0]}%;top:${L[l].at[1]}%" aria-pressed="${l === landAt}" aria-label="${title(l)}${st(l) === 'charted' ? ', charted' : ''}">${st(l) === 'dark' ? '' : `<span>${L[l].n}</span>`}</button>`).join('')}</div>
      <div class="nbs sea">${seaHtml() || `<p class="none">${X.harbour(sim, ME) ? 'Your ships lie in the harbour.' : 'Ships need a home first. Build a Grand Harbour by the water, in the Kingdom Age: select a villager and choose Projects.'}</p>`}</div></div><section><div class="speeds" role="group" aria-label="What to show">${[['land', 'This land'], ['got', 'Finds'], ['logs', 'Logs']].map(([i, t]) => `<button type="button" data-tab="${i}" aria-pressed="${seaTab === i}">${t}</button>`).join('')}</div><div class="vside">${{ land, got, logs }[seaTab]}</div></section></div><button type="button" class="back" data-a="resume">Back to your town</button>`, 'wide chart');
    const d = $('#dialog'); if (AV()) AV().chart(d.querySelector('.cw canvas'), { color: me().color, lands: Object.fromEntries(all.map(l => [l, st(l)])), ships: S.ships.map(v => X.view(sim, ME, v.n)) }); pictures(d); wireSea(d);
    d.querySelectorAll('[data-l]').forEach(b => b.addEventListener('click', () => { snd('click'); chartRoom(b.dataset.l); const f = d.querySelector(`[data-l="${landAt}"]`); if (f) f.focus({ preventScroll: true }); if (innerWidth < 721) d.querySelector('.vside').scrollIntoView({ block: 'nearest' }); })); d.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { snd('click'); seaTab = b.dataset.tab; chartRoom(); d.querySelector(`[data-tab="${seaTab}"]`).focus({ preventScroll: true }); }));
    const f = d.querySelector('[data-fit]'); if (f) f.addEventListener('click', () => { snd('click'); fitOut(landAt); });
  }
  function fitOut(to) { // who goes, and what goes in the hold
    const X = VG(), V0 = D.VOYAGE, C = D.CREW, sea = D.LANDS[to].sea, st = X.stage(sim, ME), room = V0.hold[st], beds = V0.berths[st], away = X.peek(sim, ME).ships.flatMap(v => v.crew); if (G().pause) G().pause(true);
    if (!fitAt) fitAt = { crew: [], hold: { food: 0, timber: 1, goods: 1 } }; const f = fitAt; f.crew = f.crew.filter(k => !away.includes(k)).slice(0, beds);
    const fill = () => { const n = X.need(sea, f.crew); f.hold.food = Math.max(n, f.hold.food); let over = X.HOLD.reduce((t, k) => t + f.hold[k], 0) - room; for (const k of ['goods', 'timber', 'food']) { const m = Math.max(0, Math.min(over, f.hold[k] - (k === 'food' ? n : 0))); f.hold[k] -= m; over -= m; } }; f.hold.food = 0; fill();
    openDialog('fit', `<h2>To ${theLand(to)}</h2><p class="tn">Everybody comes home again. A good crew only means a better voyage.</p><div class="fout"><section><h3>Crew <small></small></h3><div class="crew">${Object.keys(C).map(k => `<button type="button" data-c="${k}" ${away.includes(k) ? 'disabled' : ''}><canvas width="128" height="128" data-face="${k}" aria-hidden="true"></canvas><span><b>${C[k].n}</b><i>${C[k].who}</i><small>${away.includes(k) ? 'At sea with the other ship' : C[k].d}</small></span><em>${costHtml(C[k].cost)}</em></button>`).join('')}</div></section>
      <section><h3>Hold <small></small></h3><div class="hold">${X.HOLD.map(k => `<div data-h="${k}">${ic(D.CRATES[k].ic)}<span><b>${D.CRATES[k].n}</b><small>${D.CRATES[k].d}</small></span><div class="stp"><button type="button" data-d="-1" aria-label="One crate of ${D.CRATES[k].n.toLowerCase()} less">−</button><b></b><button type="button" data-d="1" aria-label="One crate of ${D.CRATES[k].n.toLowerCase()} more">+</button></div></div>`).join('')}</div><p class="need"></p><p class="sum"></p><p class="why" role="status"></p><button type="button" class="big" data-first data-go>Set sail</button></section></div><button type="button" class="back" data-chart>Back to the chart</button>`, 'wide fit');
    const d = $('#dialog'), used = () => X.HOLD.reduce((t, k) => t + f.hold[k], 0); pictures(d);
    const draw = () => {
      const h = d.querySelectorAll('h3 small'), n = X.need(sea, f.crew), c = X.price(f.crew, f.hold), m = sim.missing(ME, c); h[0].textContent = `${f.crew.length} of ${beds} berths`; h[1].textContent = `${used()} of ${room} crates`;
      d.querySelectorAll('[data-c]').forEach(b => { const on = f.crew.includes(b.dataset.c); b.setAttribute('aria-pressed', String(on)); b.classList.toggle('full', !on && f.crew.length >= beds); });
      d.querySelectorAll('[data-h]').forEach(r => { const k = r.dataset.h; r.querySelector('.stp b').textContent = f.hold[k]; r.querySelector('[data-d="-1"]').disabled = f.hold[k] <= (k === 'food' ? n : 0); r.querySelector('[data-d="1"]').disabled = used() >= room; });
      d.querySelector('.need').textContent = `They need ${X.crates(n, 'food')}. The voyage takes about ${time(X.time(sea, f.crew, me()) * 2)}, not counting what they meet.`; d.querySelector('.sum').innerHTML = `<b>All together</b><span class="cost">${costHtml(c)}</span>`; d.querySelector('.why').textContent = m ? `You need more ${D.RES_NAME[m].toLowerCase()}.` : ''; d.querySelector('[data-go]').disabled = !!m;
    }; draw();
    d.querySelectorAll('[data-c]').forEach(b => b.addEventListener('click', () => { const k = b.dataset.c, i = f.crew.indexOf(k); if (i < 0 && f.crew.length >= beds) { d.querySelector('.why').textContent = `There are berths for only ${beds}. Leave somebody at home first.`; return snd('error'); } snd('click'); const was = X.need(sea, f.crew); if (i < 0) f.crew.push(k); else f.crew.splice(i, 1); if (f.hold.food === was) f.hold.food = X.need(sea, f.crew); fill(); draw(); }));
    d.querySelectorAll('[data-d]').forEach(b => b.addEventListener('click', () => { const k = b.closest('[data-h]').dataset.h; f.hold[k] = Math.max(0, f.hold[k] + +b.dataset.d); snd('click'); draw(); }));
    d.querySelector('[data-chart]').addEventListener('click', () => { snd('click'); chartRoom(); }); d.querySelector('[data-go]').addEventListener('click', () => { if (cmd({ c: 'sail', to, crew: f.crew.slice(), hold: Object.assign({}, f.hold) }) === true) { snd('order'); resume(); } });
  }
  const logLi = (e, big) => { const t = VG().entry(e); return t ? `<li><b>${esc(t.n)}</b>${t.did ? `<p class="did">${esc(t.did)}${t.ok ? '' : ' <em>Luck was against them</em>'}</p>` : ''}${t.say ? `<p>${esc(t.say)}</p>` : ''}${t.gain ? `<p class="gain">${esc(t.gain)}</p>` : ''}${big && t.finds && t.finds.length ? `<ul class="finds">${t.finds.map(f => findLi(f, 1)).join('')}</ul>` : ''}</li>` : ''; };
  function shipRoom(n) { // a ship at sea: a question that waits, what came of the last answer, or how it goes
    const X = VG(), w = X && X.view(sim, ME, n); if (!w) return chartRoom(); if (G().pause) G().pause(true); const kbd = !touch(), said = sailed && sailed.n === n && sailed.ok ? w.log.slice(sailed.from) : null, crates = c => (c ? `<span class="cost">${X.HOLD.filter(k => c[k]).map(k => `<i class="${w.hold[k] < c[k] ? 'no' : ''}">${ic(D.CRATES[k].ic)}${X.crates(c[k], k)}</i>`).join('')}</span>` : '');
    const foot = `<div class="aboard"><span class="faces">${w.crew.map(k => `<canvas width="80" height="80" data-face="${k}" title="${D.CREW[k].n}, ${D.CREW[k].who}"></canvas>`).join('') || 'Sailors only'}</span><span class="cost">${cargo(w.hold)}</span></div>`; let body, sc;
    if (said) { sailed = null; const e = said.map(q => X.entry(q)).find(q => q && q.sc); sc = (e && e.sc) || w.to; body = `<ol class="log one" role="status">${said.map(q => logLi(q, true)).join('')}</ol><div class="col"><button type="button" class="big" data-first data-on>${w.ask ? 'Go on' : 'Sail on'}</button></div>`; }
    else if (w.ask) { sc = w.ask.sc; body = `<h3>${esc(w.ask.title)}</h3><p class="lead">${esc(w.ask.text)}</p><div class="ans">${w.ask.choices.map((c, i) => `<button type="button" data-i="${c.i}" ${c.lock ? 'disabled' : ''} ${i ? '' : 'data-first'}><b>${kbd ? `<kbd>${i + 1}</kbd>` : ''}${esc(c.t)}</b>${crates(c.cost)}<small>${[c.lock, !c.lock && c.who ? D.CREW[c.who].who + ' can do this' : '', c.gain].filter(Boolean).map(esc).join('. ')}</small></button>`).join('')}</div>${foot}`; }
    else { sc = 'open'; body = `<p class="lead">${seaWords(w)}. ${w.leg === 'out' ? 'They arrive' : 'They are home'} in about ${seaTime(w)}, if nothing happens on the way.</p><i class="pb"><u style="width:${Math.round(w.part * 100)}%"></u></i>${foot}${w.log.length ? `<h3>The log so far</h3><ol class="log">${w.log.map(q => logLi(q)).join('')}</ol>` : ''}<div class="col"><button type="button" class="big" data-first data-a="resume">Back to your town</button><button type="button" data-chart>Open the chart</button></div>`; }
    openDialog('voyage', `${scene(sc)}<h2>${w.name}</h2>${body}`, 'voyage'); const d = $('#dialog'); pictures(d);
    d.querySelectorAll('[data-i]').forEach(b => b.addEventListener('click', () => { const from = w.log.length; if (cmd({ c: 'helm', n, i: +b.dataset.i, at: w.at }) === true) { snd('order'); sailed = { n, from, ok: false }; d.querySelectorAll('.ans button').forEach(x => (x.disabled = true)); } })); // the outcome comes as an event, at once or, with a friend, a moment later
    const on = d.querySelector('[data-on]'); if (on) on.addEventListener('click', () => { snd('click'); if (w.ask) shipRoom(n); else resume(); }); const c = d.querySelector('[data-chart]'); if (c) c.addEventListener('click', () => { snd('click'); chartRoom(); });
  }
  function logRoom(i) { // a voyage that is over
    const X = VG(), v = X && X.peek(sim, ME).logs[i]; if (!v) return chartRoom(); if (G().pause) G().pause(true); logSeen = Math.max(logSeen, v.home); const g = v.got, L = [v.fresh ? `${D.LANDS[v.to].n} ${/s$/.test(D.LANDS[v.to].n) ? 'are' : 'is'} on your chart now` : '', X.gainText({ fame: g.fame, know: g.know, res: g.res, folk: g.folk }), g.left ? `Back into the stores: ${D.RES.filter(r => g.left[r]).map(r => `${g.left[r].toLocaleString('en')} ${D.RES_NAME[r].toLowerCase()}`).join(', ')}` : ''].filter(Boolean);
    openDialog('voyage', `${scene(v.to)}<h2>Home from ${theLand(v.to)}</h2>${L.length ? `<p class="lead">${esc(L.join('. '))}.</p>` : ''}${g.finds.length ? `<ul class="finds">${g.finds.filter(f => D.FINDS[f]).map(f => findLi(f, 1)).join('')}</ul>` : ''}<h3>From the ship’s log</h3><p class="by">${theShip(v.n)}, with ${v.crew.length ? v.crew.filter(k => D.CREW[k]).map(k => `${D.CREW[k].who} the ${D.CREW[k].n.toLowerCase()}`).join(', ').replace(/, (?=[^,]*$)/, ' and ') : 'its sailors'}.</p><ol class="log">${v.log.map(q => logLi(q)).join('')}</ol><div class="col"><button type="button" class="big" data-first data-a="resume">Back to your town</button><button type="button" data-chart>Open the chart</button></div>`, 'voyage');
    pictures($('#dialog')); $('#dialog [data-chart]').addEventListener('click', () => { snd('click'); chartRoom(); }); drawRealm();
  }
  function voyageNews(ev) {
    const small = innerWidth < 821 || innerHeight < 521; if (ev.k === 'said') { if (sailed && sailed.n === ev.n) { sailed.ok = true; if (dialogKind === 'voyage') shipRoom(ev.n); else sailed = null; } return; }
    if (ev.k === 'sail') { UI.toast(ev.text + ' for ' + theLand(ev.to), 'good'); return; } if (ev.k === 'ask') { if (dialogKind !== 'voyage') UI.toast(ev.text + (small ? '. Answer in your realm.' : '. Answer at the top right.'), 'gold'); return; }
    if (ev.x != null) lastAlert = { x: ev.x, y: ev.y }; UI.banner(theShip(ev.n) + ' is home', ev.fresh ? `A new land is on your chart: ${theLand(ev.to)}.` : `Back from ${theLand(ev.to)}. Everything has been carried ashore.`, 'good');
  }
  // Refresh the other towns separately, so a request arriving never clears an unfinished chat message.
  function drawNeighbours() {
    const list = $('#dialog .npc'); if (!list) return;
    const others = PC().others(sim, ME).filter(q => !PC().of(sim, q)), known = others.filter(q => my().met[q]), un = others.length - known.length;
    const html = known.map(q => nbHtml(q, true)).join('') + (un ? `<p>${un === 1 ? 'One town has' : un + ' towns have'} yet to meet you. Send your Captain to explore.</p>` : '');
    if (html === list._rows) return;
    list._rows = html; list.innerHTML = html; wireNb(list, drawNeighbours);
  }
  // Keep the controls and chat in place while the world changes behind the window.
  function friendBox() {
    if (!NT()) return '';
    const row = (c, t) => `<div class="give"><b>${t}</b>${D.RES.map(r => `<button type="button" class="plain" data-f="${c}" data-r="${r}" aria-label="${t} 100 ${D.RES_NAME[r].toLowerCase()}">${ic(r)}100</button>`).join('')}</div>`;
    return `<h3>Gifts &amp; trade</h3><div class="fr">
      <div class="other"><b><i class="dot" style="background:${sim.players[1 - ME].color}"></i><span data-friend>${esc(friendName())}</span></b><button type="button" class="link" data-visit hidden>Show on map</button></div>
      <div data-explore><p>Find each other on the map to send gifts and start trading.</p><button type="button" data-find>Select your Captain</button></div>
      <div data-met hidden>
        <div class="ranks"><b></b><span></span></div><i class="pb"><u></u></i><p data-step></p>
        <div class="give stores"><b>Yours</b>${D.RES.map(r => `<span>${D.RES_NAME[r]}<b data-stock="${r}"></b></span>`).join('')}</div>
        ${row('gift', 'Give')}${row('ask', 'Ask for')}
        <p data-bonus></p><p class="thanks" role="status"></p>
        <button type="button" data-reply hidden></button>
        <div class="links"><p data-traders></p><button type="button" data-route></button>
        <p data-roads></p><button type="button" data-road>Lay a road</button>${canMeet() ? '<button type="button" data-a="agreement">Trade agreement</button>' : ''}</div>
      </div>${sayBox()}</div>`;
  }
  function tradeAction(q) {
    const t = PC().town(sim, q), idle = sim.units.find(u => u.p === ME && u.t === 'trader' && !u.ord && !u.dead);
    const market = sim.blds.filter(b => b.p === ME && b.t === 'market' && !b.dead), ready = market.filter(b => b.done);
    if (!t) return { label: 'Waiting for their town centre' };
    if (idle) return { label: 'Send an idle trader', order: { c: 'route', id: t.id, ids: [idle.id] } };
    if (me().age < D.BUILDINGS.market.age) return { label: 'Find your town centre', hint: `Reach the ${D.AGES[D.BUILDINGS.market.age]} to build a market.`, go: toHall() };
    if (!ready.length) {
      if (market.length) return { label: 'Market being built' };
      return { label: 'Build a market', hint: 'Train a trader at a market.', go: toBuild('build', 'market') };
    }
    if (ready.some(b => b.queue.some(o => o.id === 'trader' && o.to === q))) return { label: me().pop >= me().cap ? 'Trader waiting for a house' : 'Training a trader' };
    const cost = D.UNITS.trader.cost, missing = sim.missing(ME, cost), b = shortest(ready);
    const need = sim.lock(ME, 'u', 'trader') || (b.queue.length >= 12 ? 'The queue is full' : missing ? 'Not enough ' + D.RES_NAME[missing].toLowerCase() : '');
    return { label: `Train a trader · ${cost.f} food, ${cost.w} wood`, hint: need ? need + '.' : '', order: !need && { c: 'train', b: b.id, id: 'trader', q } };
  }
  function drawFriend() {
    if (dialogKind !== 'realm' || !NT()) return;
    drawRealmGoals(); drawNeighbours();
    const el = $('#dialog .fr'); if (!el) return;
    const find = k => el.querySelector(k), text = (k, t) => set(find(k), 'text', t), q = 1 - ME, E = my(), met = !!E.met[q];
    set(find('[data-visit]'), 'hidden', !met || !PC().town(sim, q));
    set(find('[data-explore]'), 'hidden', met); set(find('[data-met]'), 'hidden', !met); if (!met) return;
    const P = PC(), B = D.FRIENDSHIP, gain = n => +near1(P.gain(sim, ME, q, n)), v = P.friend(sim, ME, q), r = P.rankOf(v), goal = P.STEPS[3];
    text('.ranks b', P.RANK[r]); text('.ranks span', r === 3 ? `${Math.floor(v)} friendship` : `${Math.floor(v)} / ${goal} to Allies`);
    set(find('.pb u'), 'w', Math.min(100, Math.floor(100 * v / goal)) + '%');
    text('[data-step]', [`At ${P.STEPS[1]} you become good neighbours and see each other’s town.`, `At ${P.STEPS[2]} you become friends. Each town learns a craft or gets 200 gold.`, `At ${goal} you become allies. Each town gets 250 of every resource.`, 'Your traders earn 45% more on this route.'][r]);
    const status = find('.thanks');
    if (status.textContent && sim.tick >= status.until) status.textContent = '';
    const w = E.want[q], ask = P.of(sim, q).want[ME], wait = Math.ceil(((E.gift[q] || 0) - sim.tick) * dt());
    for (const a of D.RES) text(`[data-stock="${a}"]`, big(me().res[a]));
    for (const b of el.querySelectorAll('[data-f]')) b.disabled = b.dataset.f === 'gift' ? me().res[b.dataset.r] < 100 : !!ask;
    const tip = wait > 0 ? `You can still give. Next bonus in ${time(wait)}.` : `First gift each minute +${gain(B.gift)}.`;
    text('[data-bonus]', (r === 3 ? '' : tip + ` Answer a request +${gain(B.help)}.`) + (ask ? ` Waiting for ${ask.n} ${D.RES_NAME[ask.r].toLowerCase()}.` : ''));
    const reply = find('[data-reply]'); set(reply, 'hidden', !w);
    if (w) {
      const what = `${w.n} ${D.RES_NAME[w.r].toLowerCase()}`; reply.disabled = me().res[w.r] < w.n;
      set(reply, 'text', reply.disabled ? `Asked for ${what} · Not enough yet` : `Send the ${what} they asked for`);
    }
    const traders = (p, to) => sim.units.filter(u => u.t === 'trader' && u.p === p && !u.dead && u.ord && u.ord.t === 'route' && u.ord.q === to).length;
    const action = tradeAction(q), a = traders(ME, q), b = traders(q, ME), route = find('[data-route]');
    text('[data-traders]', (a + b ? `Traders on this route · ${a} yours, ${b} theirs. ` : '') + (r < 3 ? `Each trader visit in either direction adds ${gain(B.sharedVisit)} friendship. ` : '') + (action.hint || ''));
    set(route, 'text', action.label); route.disabled = !action.go && !action.order;
    const linked = HOMES.connected(sim, ME, q);
    text('[data-roads]', (linked ? 'Your towns are linked by road.' : 'Link your town centres or markets by road.') + (r < 3 ? ` +${gain(1)} every ${B.roadEvery} seconds.` : ''));
    set(find('[data-road]'), 'hidden', linked);
  }
  const sayBox = () => `<form class="sayf"><input type="text" maxlength="200" placeholder="Say something" aria-label="Say something"><button class="plain">Send</button></form>`;
  function wireFriend(d) {
    const q = 1 - ME, give = o => { if (cmd(o) === true) snd('order'); drawFriend(); };
    if (d.querySelector('.fr')) {
      press(d.querySelector('[data-find]'), () => { resume(); toHero(); });
      press(d.querySelector('[data-reply]'), () => give({ c: 'send', q }));
      press(d.querySelector('[data-visit]'), () => {
        const t = PC().town(sim, q); if (!t) return;
        resume(); showPlace(...sim.mid(t));
      });
      press(d.querySelector('[data-road]'), () => { resume(); drawRoad(); });
      press(d.querySelector('[data-route]'), e => {
        const action = tradeAction(q); if (e.currentTarget.textContent !== action.label) return drawFriend();
        if (action.go) { resume(); action.go(); } else if (action.order) give(action.order);
      });
      d.querySelectorAll('[data-f]').forEach(b => press(b, () => give({ c: b.dataset.f, q, r: b.dataset.r })));
      drawFriend();
    }
    d.querySelectorAll('.sayf').forEach(f => f.addEventListener('submit', e => { e.preventDefault(); const i = f.querySelector('input'); if (i.value.trim()) { NET.say(i.value); snd('click'); } i.value = ''; }));
  }
  const goalLi = g => { const P = PC(), [a, b] = g.now(sim, ME), ok = !!my().won[g.id]; return `<li class="${ok ? 'ok' : ''}"><i>${ok ? ic('check') : ''}</i><span>${g.t}</span><em>${ok ? '' : `${Math.min(a, b).toLocaleString('en')}/${b.toLocaleString('en')}`}</em></li>`; };
  function drawRealmGoals() {
    const el = $('#dialog .realm-goals'), second = Math.floor(sim.tick * dt());
    if (!el || el.second === second) return;
    el.second = second;
    const P = PC(), E = sim.peace, l = P.others(sim, ME), pl = me();
    const hc = HOMES.counts(sim, ME), rows = [['Happy homes', E.charm[ME] * .1], ['Townhouses and manors', HOMES.sum(sim, ME, 'fame')], ['Wonders', P.marvels(sim, ME).length * 8], ['Great projects', PROJECTS.raised(sim, ME) * D.PROJECT_FAME], ['Fine places', P.fineFame(sim, ME)], ['Libraries', Math.min(3, sim.own(ME, 'library', true)) * .5], ['Statues', Math.min(4, sim.own(ME, 'statue', true))], ['Shrines', sim.sites.filter(s => s.t === 'shrine' && s.owner === ME).length * 2], ['Friendships', l.reduce((n, q) => n + P.rank(sim, ME, q), 0)], [D.AGES[pl.age], pl.age - 1]].filter(r => r[1] > 0);
    set(el, 'html', `<h3>Ways to win</h3><p>Reach any of these. You can keep building afterwards and go for the rest.</p><ol class="ways">${P.GOALS.map(goalLi).join('')}</ol>
      <h3>Renown: ${big(E.fame[ME])}</h3><p>${rows.length ? 'Every minute brings ' + near1(P.fameRate(sim, ME)) + ': ' + rows.map(r => `${r[0].toLowerCase()} ${near1(r[1])}`).join(', ') + '.' : 'Discoveries, friendships, wonders and happy homes bring renown.'}</p>
      <h3>Happy homes: ${E.charm[ME]}</h3><p>A house is happier with a garden, fresh water, a chapel, a market, a library or something beautiful close by, up to four kinds each. Happy homes bring gold, knowledge and renown.</p><p>${hc[1]} cottage${hc[1] === 1 ? '' : 's'}, ${hc[2]} townhouse${hc[2] === 1 ? '' : 's'}, ${hc[3]} manor${hc[3] === 1 ? '' : 's'}. With comforts, a road and the right goods, a cottage grows into a townhouse and then a manor.</p>`);
  }
  function realm() {
    const P = PC(); if (!P) return; if (G().pause) G().pause(true);
    const neighbours = P.others(sim, ME).some(q => !P.of(sim, q));
    const back = `<button type="button" class="big" data-first data-a="resume">Back to your town</button>${bookBtn('more')}`;
    openDialog('realm', `<h2 class="place"></h2>${councilBtn()}<div class="rc${NT() ? ' together' : ''}"><section><div class="realm-goals"></div>${NT() ? back : ''}</section>
      <section class="neighbours">${friendBox()}${VG() && VG().harbour(sim, ME) ? `<h3>Your ships</h3><div class="nbs sea">${seaHtml()}</div><p>${VG().peek(sim, ME).ships.length ? '' : 'They lie in the harbour, ready to sail. '}<button type="button" class="link" data-chart>Open the chart</button></p>` : ''}${neighbours ? `<h3>Neighbours</h3><div class="nbs npc"></div><p>Trade, gifts and help build friendship. Computer towns need ${P.STEPS[3]} friendship and ${STORIES.BOND_NEED} shared stories to become allies.</p>` : ''}${boonHtml()}</section></div>${NT() ? '' : back}`, 'wide realm');
    drawTownName($('#dialog h2'), townName() || 'Your realm');
    drawRealmGoals(); drawNeighbours(); wireFriend($('#dialog')); wireSea($('#dialog')); const ch = $('#dialog [data-chart]'); if (ch) press(ch, () => { snd('click'); chartRoom(); });
  }
  const boonHtml = () => { const l = Object.keys(me().boons || {}).filter(k => D.BOONS[k]); return l.length ? `<h3>Lasting thanks</h3><ul class="boons">${l.map(k => `<li>${ic(D.BOONS[k].ic)}<span><b>${D.BOONS[k].n}.</b> ${D.BOONS[k].d}</span></li>`).join('')}</ul>` : ''; };
  let treeAt = null;
  function tree(focus) {
    const P = PC(); if (!P) return; if (G().pause) G().pause(true); const pl = me(), S = pl.study, X = D.DISC, W = D.AGES.length, H = 104, src = P.sources(sim, ME), pace = Math.max(.1, src.reduce((n, l) => n + l[1], 0));
    const pos = id => [(X[id].tier - 1) / W * 100, X[id].row * H], state = id => (pl.disc[id] ? 'known' : S.cur === id ? 'now' : !P.lock(sim, ME, id) ? 'can' : (S.plan || []).includes(id) ? 'plan' : 'shut'), wait = id => { const n = (S.plan || []).indexOf(id); return n < 0 ? '' : 'Next in line'; };
    const lines = Object.keys(X).flatMap(id => X[id].need.map(k => { const a = pos(k), b = pos(id), x0 = a[0] * 10 + 134, x1 = b[0] * 10 + 4, y0 = a[1] + H / 2 - 4, y1 = b[1] + H / 2 - 4, on = pl.disc[k]; return `<path class="${on ? 'on' : ''}" d="M${x0} ${y0}C${x0 + (x1 - x0) * .5} ${y0} ${x0 + (x1 - x0) * .5} ${y1} ${x1} ${y1}"/>`; })).join('');
    const node = id => { const T = X[id], st = state(id), [l, t] = pos(id), g = S.got[id] || 0, mins = Math.max(1, Math.round((T.cost - g) / pace)), soon = st !== 'known' && st !== 'shut'; /* further off, knowledge will come in faster than now, so a guess would only frighten */ return `<button type="button" class="dn ${st}" data-d="${id}" style="left:${l + .4}%;top:${t}px" aria-label="${T.n}. ${T.d} ${st === 'known' ? 'Known' : st === 'now' ? 'Being studied' : P.lock(sim, ME, id) || 'Ready to study'}${!soon ? '' : `. About ${mins} minute${mins === 1 ? '' : 's'}`}"><span class="di">${ic(T.ic)}${!soon ? '' : `<i>${mins} min</i>`}</span><span><b>${T.n}</b><small>${T.brief || T.d}</small></span>${st === 'known' ? `<i class="ck">${ic('check')}</i>` : g ? `<i class="pb"><u style="width:${Math.min(100, Math.round(g / T.cost * 100))}%"></u></i>` : ''}</button>`; };
    const cur = S.cur && X[S.cur], left = cur ? Math.max(0, cur.cost - (S.got[S.cur] || 0)) / pace * 60 : 0;
    const note = cur ? `Studying <b>${cur.n}</b>, ready in about ${time(Math.ceil(left))}${S.plan && S.plan.length ? `. Then ${S.plan.filter(k => !pl.disc[k]).map(k => X[k].n).join(', ') || 'your choice'}` : ''}.` : Object.keys(X).every(k => pl.disc[k]) ? 'Your people have made every discovery.' 
      : S.plan && S.plan.some(k => !pl.disc[k]) ? `Your people carry on with <b>${X[S.plan.find(k => !pl.disc[k])].n}</b> as soon as you reach the ${D.AGES[pl.age + 1] || 'next age'}. You can choose something else until then.` : 'Choose something to study. Pick one further along and your people will work toward it.';
    openDialog('tree', `<h2>Discoveries</h2><p class="tn" role="status">${note}</p><div class="tw"><div class="tg"><div class="th">${[1, 2, 3, 4, 5, 6].map(a => `<b class="${pl.age >= a ? 'on' : ''}">${D.AGES[a]}</b>`).join('')}<b class="${pl.disc.golden ? 'on' : ''}">The end of the road</b></div><div class="tb" style="height:${H * 5}px"><svg viewBox="0 0 1000 ${H * 5}" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>${Object.keys(X).map(node).join('')}</div></div></div>
      <p class="ks"><b>${near1(src.reduce((n, l) => n + l[1], 0))} knowledge a minute</b> ${src.map(l => `${l[0].toLowerCase()} ${near1(l[1])}`).join(', ')}</p><button type="button" class="big" data-first data-a="resume">Back to your town</button>`, 'tree');
    const d = $('#dialog'), tw = d.querySelector('.tw'); if (treeAt != null && focus) tw.scrollLeft = treeAt; else tw.scrollLeft = Math.max(0, (pl.age - 2) * 192);
    d.querySelectorAll('[data-d]').forEach(b => b.addEventListener('click', () => { const id = b.dataset.d; if (pl.disc[id] || S.cur === id) return; treeAt = tw.scrollLeft; if (cmd({ c: 'study', id }) === true) { snd('click'); tree(id); } }));
    if (focus) { const n = d.querySelector(`[data-d=${focus}]`); if (n) n.focus({ preventScroll: true }); }
  }
  function peaceWon(id) {
    const g = PC().GOALS.find(q => q.id === id), n = Object.keys(my().won).length, E = sim.peace; if (G().pause) G().pause(true);
    openDialog('peacewin', `<h1 class="won">${g.n}</h1><p class="lead">${g.win}</p><p class="tally">${n === 1 ? 'You have won this game' : `That is ${n} of ${PC().GOALS.length} ways to win`}, ${time(sim.tick * dt())} after lighting the first hearth.</p><ol class="ways">${PC().GOALS.map(goalLi).join('')}</ol>
      <p class="tally">${Object.keys(me().disc).length} discoveries, ${PC().marvels(sim, ME).length} wonders, ${PROJECTS.finished(sim, ME).length} great projects, ${D.FINE_MENU.filter(t => sim.own(ME, t, true)).length} kinds of fine place, ${VG() ? VG().charted(sim, ME) : 0} lands charted, ${Math.floor(E.earned[ME]).toLocaleString('en')} gold from trade, ${Math.floor(E.fame[ME])} renown.</p><div class="col"><button type="button" class="big" data-first data-a="resume">Keep building</button>${told() ? '<button type="button" data-a="film">Watch your town grow</button>' : ''}<button type="button" data-a="doquit">Save and go to the title</button></div>`, 'end');
  }

  /* ---------- dialogs ---------- */
  function openDialog(kind, html, cls) {
    council = null;
    if ($('#shade').hidden) focusBack = document.activeElement;
    dialogKind = kind; const d = $('#dialog'); d.className = cls || ''; d.innerHTML = html; $('#shade').hidden = false; $('#hud').inert = true; $('#title').inert = true; hideTip(); d.scrollTop = 0;
    const h = d.querySelector('h1,h2'); if (h) { h.id = 'dlg-h'; d.setAttribute('aria-labelledby', 'dlg-h'); }
    if (!['guide', 'book', 'over', 'confirm', 'join', 'rest', 'differ', 'wait'].includes(kind)) { const x = document.createElement('button'); x.type = 'button'; x.className = 'dx'; x.setAttribute('aria-label', 'Close'); x.innerHTML = ic('x'); x.addEventListener('click', () => { snd('click'); leave(); }); d.prepend(x); } // guide and book bring their own; the others need an answer
    (d.querySelector('[data-first]') || d).focus({ preventScroll: true });
    d.querySelectorAll('[data-a]').forEach(b => b.addEventListener('click', () => { snd('click'); act(b.dataset.a); }));
  }
  function leave() { // Escape, or the cross in the corner
    if (dialogKind === 'land') return closeLand();
    if (dialogKind === 'council') return council.close();
    if (dialogKind === 'rename') return $('#dialog [data-cancel]').click();
    const k = dialogKind; if (k === 'guide') closeGuide(); else if (k === 'book') BOOK.close(); else if (k === 'fit') chartRoom(); else if (['pause', 'tree', 'realm', 'tale', 'chart', 'voyage', 'peacewin'].includes(k)) resume();
    else act(k === 'over' ? 'look' : k === 'campaign' ? 'closecamp' : k === 'invite' || (k === 'towns' && document.body.classList.contains('title')) ? 'shut' : k === 'join' ? 'unjoin' : k === 'rest' || k === 'differ' ? 'stay' : k === 'wait' ? (NT() ? 'resume' : 'unhost') : 'menu');
  }
  function closeDialog() { council = null; $('#shade').hidden = true; $('#hud').inert = false; $('#title').inert = false; dialogKind = ''; if (focusBack && focusBack.focus && focusBack !== document.body && document.body.classList.contains('title')) focusBack.focus(); focusBack = null; }
  /* Saved games. Every solo game keeps its own save, so starting another never replaces a town. */
  const span = s => (s < 60 ? 'just begun' : s < 3600 ? Math.round(s / 60) + ' min played' : (s / 3600).toFixed(1).replace('.0', '') + ' h played');
  const kindOf = t => (t.kind === 'mission' ? 'Story campaign' : { peace: 'Peaceful', stand: 'Last stand', conquest: 'Conquest' }[t.kind] || '');
  const titleOf = t => t.name || (t.kind === 'mission' && CAMPAIGN.byId(t.mission) ? CAMPAIGN.byId(t.mission).n : 'Saved game');
  let townSaid = '';
  // The file travels with the player. Only the invite link needs to go to their friend.
  const copyBtn = '<button type="button" data-a="file">Copy to a file</button>';
  function copyFile(t) {
    const shared = t ? !!t.code : !!NT(), name = t ? (t.code ? t.town : titleOf(t)) : townName();
    const s = shared ? G().worldFile(t && t.code) : G().townFile(t && t.id), line = $('#dialog .note');
    const note = text => { if (line) line.textContent = text; else UI.toast(text); };
    if (!s) return note('That save could not be read.');
    const a = document.createElement('a'), label = (name || '').replace(/[^\p{L}\p{N} '-]/gu, '').trim() || 'Town';
    a.href = URL.createObjectURL(new Blob([s], { type: 'application/json' })); a.download = 'Hearth and Banner - ' + label + (shared ? ' - shared' : '') + '.json';
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    note(shared ? 'Both towns are in your download. Keep the file private and share the invite link.' : 'A copy of ' + label + ' is in your downloads.');
  }
  function addFile(text, separate = false) {
    const r = G().addTown(text, separate);
    if (r === false) {
      openDialog('towns', '<h2>Keep both worlds?</h2><p class="lead">You already have a world with this invite link. You can restore the file as a separate world with a new link. Your current world will stay as it is.</p><div class="col"><button type="button" class="big" data-separate>Restore with a new link</button><button type="button" data-a="towns">Cancel</button></div>');
      $('#dialog [data-separate]').addEventListener('click', () => addFile(text, true)); return;
    }
    townSaid = r === true ? (separate ? 'The restored world has a new invite link.' : 'The game has been added.') : r === 'full' ? 'Opened on this page only. Keep the file and download a fresh copy before closing.' : r;
    if (document.body.classList.contains('title')) savedButton(); else if (r === true || r === 'full') townSaid += ' Find it under Your towns on the title screen.';
    towns();
  }
  // The same button stays under the pointer as the clock and the selection panel update.
  const editButton = `<button type="button" class="town-edit" aria-haspopup="dialog"><span></span>${ic('edit')}</button>`;
  function drawTownName(el, town) {
    if (!G().canRename || !town) return set(el, 'html', esc(town));
    if (el._html !== editButton) {
      set(el, 'html', editButton);
      tipOn(el.firstChild, () => `<h3>Rename your town</h3><p>${esc(townName())}</p>`);
      press(el.firstChild, e => renameNow(e.currentTarget, !e.detail));
    }
    set(el.firstChild.firstChild, 'text', town);
    set(el.firstChild, 'aria-label', 'Rename your town, ' + town);
  }
  function renameNow(button, keyboard) {
    const back = dialogKind, draft = back === 'realm' && NT() ? $('#dialog .sayf input').value : null;
    snd('click');
    openDialog('rename', `<h2>Rename your town</h2><form>${townBox('new-town', true)}
      <div class="two"><button type="submit" class="big">Keep</button><button type="button" data-cancel>Cancel</button></div></form>`, 'rename-town');
    const f = $('#dialog form'); wireTownBox(f);
    editName(f, townName(), G().renameCurrent, () => {
      drawTop(); refresh();
      if (back === 'realm') { realm(); if (draft !== null) $('#dialog .sayf input').value = draft; }
      else if (back === 'pause') pauseMenu();
      else closeDialog();
      if (keyboard) (back ? $('#dialog .town-edit') : button).focus({ preventScroll: true });
    });
  }
  function editName(f, value, keep, close) {
    const i = f.querySelector('input'); i.value = value; i.focus(); i.select();
    f.addEventListener('submit', e => {
      e.preventDefault(); const name = i.value.replace(/\s+/g, ' ').trim();
      if (!name || !keep(name)) { i.setCustomValidity(name ? 'The name could not be saved. Check the space in this browser.' : 'Give your town a name.'); i.reportValidity(); return; }
      close();
    });
    i.addEventListener('input', () => i.setCustomValidity(''));
    f.addEventListener('keydown', e => { if (e.key === 'Escape' && !e.isComposing) { e.stopPropagation(); e.preventDefault(); close(); } });
    f.querySelector('[data-cancel]').addEventListener('click', close);
  }
  function wireRename(list, find, rename) {
    list.querySelectorAll('[data-name]').forEach(b => b.addEventListener('click', () => {
      snd('click'); const li = b.closest('li'), label = li.querySelector('span'), buttons = li.querySelector('.ta'), t = find(b.dataset.name);
      const f = document.createElement('form'); f.className = 'rename';
      f.innerHTML = `<input type="text" maxlength="28" aria-label="Name of this town" autocomplete="off" required><button class="plain">Keep</button><button type="button" class="plain" data-cancel>Cancel</button>`;
      label.hidden = buttons.hidden = true; li.append(f);
      editName(f, t.code ? t.town : t.name, name => {
        if (!rename(b.dataset.name, name)) return false;
        if (t.code) t.town = name; else t.name = name;
        label.querySelector('b').textContent = name; savedButton(); return true;
      }, () => { f.remove(); label.hidden = buttons.hidden = false; b.focus(); });
    }));
  }
  const withFriend = w => 'With ' + (w.friend && w.friend !== 'Your friend' ? w.friend : 'a friend');
  const loose = t => t.loose ? '<small class="loose">Only here until you close this page. Make room, then open and save again.</small>' : '';
  function sharedRows(worlds) {
    if (!worlds.length) return '';
    const row = w => `<li><span><b>${esc(w.town || 'Shared world')}</b><small>${esc(withFriend(w))}${w.friendTown ? ' of ' + esc(w.friendTown) : ''}</small><small>${esc([(D.MAPS[w.map] || {}).n, D.AGES[w.age], span(w.secs)].filter(Boolean).join(' · '))}</small><small>${esc(when(w.saved))}</small>${loose(w)}</span>
      <div class="ta"><button type="button" class="plain" data-open="${esc(w.code)}">Reopen</button><button type="button" class="plain" data-copy="${esc(w.code)}">Copy to a file</button><button type="button" class="plain" data-name="${esc(w.code)}">Rename</button><button type="button" class="plain" data-drop="${esc(w.code)}">Remove</button></div></li>`;
    return `<h3>Worlds you share</h3><ul class="worlds towns shared">${worlds.map(row).join('')}</ul>`;
  }
  function wireWorlds(worlds, redraw) {
    if (!worlds.length) return;
    const list = $('#dialog .shared');
    wireRename(list, code => worlds.find(w => w.code === code), G().renameShared);
    list.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => reopen(b.dataset.open, b)));
    list.querySelectorAll('[data-copy]').forEach(b => b.addEventListener('click', () => { snd('click'); copyFile(worlds.find(w => w.code === b.dataset.copy)); }));
    list.querySelectorAll('[data-drop]').forEach(b => b.addEventListener('click', () => {
      snd('click'); if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Remove from this browser?'; return; }
      G().dropShared(b.dataset.drop); savedButton(); redraw();
    }));
  }
  function towns() {
    const title = document.body.classList.contains('title'), l = G().towns(), worlds = title ? G().shared() : [], it = t => (D.MAPS[t.map] || { n: '' }).n;
    const row = t => `<li${t.here ? ' class="here"' : ''}><span><b>${esc(titleOf(t))}</b><small>${t.kind === 'bad' ? 'It may come from a newer version of the game' : esc([kindOf(t), it(t), D.AGES[t.age], span(t.secs)].filter(Boolean).join(' · '))}</small><small>${t.here ? 'You are here now. ' : ''}${t.kind === 'bad' ? '' : esc(when(t.saved).replace('Last played', 'Saved'))}</small>${loose(t)}</span>
      <div class="ta"><button type="button" class="plain" data-open="${esc(t.id)}">${t.here ? 'Go back to this save' : 'Open'}</button>${t.kind === 'bad' ? '' : `<button type="button" class="plain" data-copy="${esc(t.id)}">Copy to a file</button>`}${t.kind === 'bad' || t.kind === 'mission' ? '' : `<button type="button" class="plain" data-name="${esc(t.id)}">Rename</button>`}${t.here ? '' : `<button type="button" class="plain" data-drop="${esc(t.id)}">Remove</button>`}</div></li>`;
    let lead = l.length ? 'Keep a copy in a file for safekeeping or to play on another computer.' : 'Start a new game or bring a town here from a file.';
    if (worlds.length) lead = 'A shared backup holds both towns. Keep the file private and send your friend the invite link.';
    if ([...l, ...worlds].some(t => t.loose)) lead = 'This browser could not save every game. Download a copy before you close the page.';
    openDialog('towns', `<h2>Your towns</h2><p class="lead">${lead}</p><p class="note" role="status">${esc(townSaid)}</p>${sharedRows(worlds)}${worlds.length && l.length ? '<h3>Solo games</h3>' : ''}<ul class="worlds towns solo">${l.map(row).join('')}</ul><button type="button" class="wide-b" data-pick>Add a town from a file</button><input type="file" accept=".json,.txt,application/json,text/plain" hidden><button type="button" class="big" data-first data-a="${title ? 'shut' : 'menu'}">${title ? 'Back' : 'Back to the menu'}</button>`, 'friend saves');
    townSaid = ''; const d = $('#dialog'), note = t => { d.querySelector('.note').textContent = t; };
    const sure = (b, t) => { snd('click'); if (b.dataset.sure) return true; b.dataset.sure = 1; b.textContent = t; return false; };
    wireWorlds(worlds, towns);
    d.querySelectorAll('.solo [data-open]').forEach(b => b.addEventListener('click', () => {
      const id = b.dataset.open, t = l.find(q => q.id === id);
      if (t.here) { if (!sure(b, 'Lose what came after?')) return; } else if (!title && !sim.over) { snd('click'); if (G().save() !== true && !b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Open anyway'; note('There is no room to save the game you are in. Remove a town first, or it is lost when you close this page.'); return; } } // the game you leave is saved first
      wake(); if (G().load(id)) { closeDialog(); UI.hideMenu(); if (G().pause) G().pause(false); } else { b.disabled = true; note('That save could not be opened.'); }
    }));
    d.querySelectorAll('.solo [data-copy]').forEach(b => b.addEventListener('click', () => { snd('click'); copyFile(l.find(q => q.id === b.dataset.copy)); }));
    const pick = d.querySelector('[type=file]'); d.querySelector('[data-pick]').addEventListener('click', () => { snd('click'); pick.click(); });
    pick.addEventListener('change', async () => {
      const f = pick.files[0]; if (!f) return; let text;
      try { if (f.size <= 2e7) text = await f.text(); } catch (e) { /* cannot read it */ }
      if (dialogKind !== 'towns' || !pick.isConnected) return;
      if (text) addFile(text); else { townSaid = 'That file could not be read. Choose a game saved with Copy to a file.'; towns(); }
    });
    d.querySelectorAll('.solo [data-drop]').forEach(b => b.addEventListener('click', () => { if (!sure(b, 'Remove for good?')) return; const t = l.find(q => q.id === b.dataset.drop); G().dropTown(t.id); townSaid = titleOf(t) + ' has been removed.'; if (title) savedButton(); towns(); }));
    wireRename(d.querySelector('.solo'), id => l.find(t => t.id === id), G().renameTown);
  }
  function savedButton() {
    const l = G().towns ? G().towns() : [], t = l.find(q => q.kind !== 'bad'), c = $('#t-cont'), b = $('#t-towns');
    c.hidden = !t; c.disabled = false;
    if (t) { c.innerHTML = `<b>Continue ${esc(titleOf(t))}</b><small>${t.loose ? 'On this page only' : esc([kindOf(t), D.AGES[t.age]].join(', '))}</small>`; c.title = titleOf(t); c.dataset.id = t.id; }
    const worlds = G().shared ? G().shared() : [], w = worlds[0], sh = $('#t-shared'), n = l.length + worlds.length;
    sh.hidden = !w; sh.disabled = false;
    if (w) { sh.innerHTML = `<b>Reopen ${esc(w.town || 'your world')}</b><small>${w.loose ? 'On this page only' : esc(withFriend(w))}</small>`; sh.title = w.town || ''; sh.dataset.code = w.code; }
    b.innerHTML = n ? `<b>Your towns</b><small>${n} ${[...l, ...worlds].some(t => t.loose) ? 'listed' : 'saved'}</small>` : '<b>Open a town from a file</b>';
  }
  function pauseMenu() {
    if (!sim || G().demo) return; if (NT()) return netMenu();
    if (G().pause) G().pause(true);
    const adv = store.get('adviser', 'on') === 'off' && !sim.mission;
    openDialog('pause', `<h2 class="place">${townName() ? '<span data-town></span> <small>paused</small>' : 'Game paused'}</h2><div class="col"><button type="button" class="big" data-first data-a="resume">Resume</button>${councilBtn()}
      ${sim.over ? '' : `<div class="two"><button type="button" data-a="save">Save</button>${copyBtn}</div>`}<div class="${told() ? 'two' : 'col'}"><button type="button" data-a="towns">Your towns</button>${bookBtn()}</div>
      <div class="two"><button type="button" data-a="help">Guide</button><button type="button" data-a="controls">Map controls</button></div><div class="${sim.over ? 'col' : 'two'}"><button type="button" data-a="sky">Sky and seasons</button>${sim.over ? '' : '<button type="button" data-a="cheats">Cheats</button>'}</div>${adv ? '<button type="button" data-a="adviser">Bring back the adviser</button>' : ''}${document.fullscreenEnabled ? `<button type="button" data-a="full">${document.fullscreenElement ? 'Leave full screen' : 'Full screen'}</button>` : ''}
      <label class="vol">Sound<input type="range" min="0" max="100" value="${prefs.sfxOn ? prefs.sfx * 100 : 0}" data-v="sfx"></label><label class="vol">Music<input type="range" min="0" max="100" value="${prefs.musicOn ? prefs.music * 100 : 0}" data-v="music"></label>
      <div class="speeds" role="group" aria-label="Game speed">${[1, 1.5, 2, 3].map(s => `<button type="button" data-s="${s}" aria-pressed="${(G().speed || 1) === s}">${s}×</button>`).join('')}</div>
      ${sim.peace ? '<button type="button" data-a="doquit">Save and go to the title</button>' : '<div class="two"><button type="button" data-a="resign">Resign</button><button type="button" data-a="quit">Quit to title</button></div>'}</div><p class="note" role="status"></p>`); wireMenu();
  }
  function wireMenu() {
    const d = $('#dialog');
    const town = d.querySelector('[data-town]'); if (town) drawTownName(town, townName());
    d.querySelectorAll('[data-v]').forEach(r => r.addEventListener('input', () => { const k = r.dataset.v; prefs[k] = r.value / 100; prefs[k + 'On'] = +r.value > 0; store.set('prefs', prefs); applySound(); soundButtons(); }));
    d.querySelectorAll('[data-s]').forEach(b => b.addEventListener('click', () => { if (G().setSpeed) G().setSpeed(+b.dataset.s); d.querySelectorAll('[data-s]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); snd('click'); }));
  }
  const CAM = [
    ['scroll', 'Two fingers or wheel', [['auto', 'Automatic'], ['pan', 'Move the map'], ['zoom', 'Zoom']]],
    ['speed', 'Map speed', [[.6, 'Slow'], [1, 'Normal'], [1.6, 'Fast']]],
    ['edge', 'Move at the screen edge', [[true, 'On'], [false, 'Off']]],
  ];
  function controls() {
    const P = V().prefs, row = ([k, n, o]) => `<div class="set"><b>${n}</b><div class="speeds" role="group" aria-label="${n}">${o.map(([v, t], i) => `<button type="button" data-k="${k}" data-i="${i}" aria-pressed="${P[k] === v}">${t}</button>`).join('')}</div></div>`;
    openDialog('controls', `<h2>Map controls</h2>${CAM.map(row).join('')}<p class="dimp">Automatic lets a touchpad move the map with two fingers and a mouse wheel zoom. Pinching always zooms. You can also hold the right button and drag, use the arrow keys, or drag on the small map.</p><button type="button" class="big" data-first data-a="menu">Done</button>`);
    const d = $('#dialog'); d.querySelectorAll('[data-k]').forEach(b => b.addEventListener('click', () => { P[b.dataset.k] = CAM.find(c => c[0] === b.dataset.k)[2][+b.dataset.i][0]; store.set('cam', P); d.querySelectorAll(`[data-k=${b.dataset.k}]`).forEach(x => x.setAttribute('aria-pressed', String(x === b))); snd('click'); }));
  }
  /* ---------- the sky: what it is like now, and how much of it to show ---------- */
  const SKYSET = [['day', 'Day and night', 'On', 'Always day'], ['seasons', 'Seasons', 'On', 'Off'], ['weather', 'Weather', 'On', 'Off']];
  const skyNow = () => (window.SKY && sim ? SKY.at(sim, V().sky) : null);
  function skyWords(k) { // "Autumn evening. Rain."
    const P = V().sky || {}; return [P.seasons ? k.name + (P.day ? ' ' + (k.part === 'Midday' ? 'day' : k.part.toLowerCase()) : '') : P.day ? k.part : 'Daytime', P.weather ? k.say : ''].filter(Boolean).join('. ') + '.';
  }
  function skyIcon(k) {
    const night = k.part === 'Night', low = k.part === 'Evening' || k.part === 'Dawn', wet = k.now !== 'fair', c = '#d9dfe8', ray = []; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; ray.push(`M${(12 + Math.cos(a) * 7.4).toFixed(1)} ${(12 + Math.sin(a) * 7.4).toFixed(1)}L${(12 + Math.cos(a) * 10).toFixed(1)} ${(12 + Math.sin(a) * 10).toFixed(1)}`); }
    const orb = night ? '<path d="M15.5 4a8.4 8.4 0 1 0 5 12.6A7.2 7.2 0 0 1 15.5 4z" fill="#dfe6ff"/>' : `<circle cx="12" cy="12" r="5.2" fill="${low ? '#ff9a4a' : '#ffd45c'}"/><path d="${ray.join('')}" stroke="${low ? '#ff9a4a' : '#ffd45c'}" stroke-width="2" stroke-linecap="round"/>`, cloud = `<path d="M7 17.5a3.8 3.8 0 0 1 .3-7.6 5 5 0 0 1 9.5 1.1 3.3 3.3 0 0 1 .2 6.5z" fill="${c}" stroke="#2a1420" stroke-width="1"/>`;
    const fall = { rain: '<path d="M8.5 19.5l-1 3M12.5 19.5l-1 3M16.5 19.5l-1 3" stroke="#7fc1ee" stroke-width="1.8" stroke-linecap="round"/>', snow: '<g fill="#fff"><circle cx="8" cy="21" r="1.4"/><circle cx="12" cy="22" r="1.4"/><circle cx="16" cy="21" r="1.4"/></g>', mist: '<path d="M4 20h13M7 22.6h13" stroke="#cfd6de" stroke-width="1.6" stroke-linecap="round"/>', dust: '<path d="M4 20h13M7 22.6h13" stroke="#e9bf7a" stroke-width="1.6" stroke-linecap="round"/>' }[k.now] || '';
    return `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${wet ? `<g transform="translate(6 -3) scale(.8)">${orb}</g>${cloud}${fall}` : orb}</svg>`;
  }
  let wasSeason = -1;
  function drawSky() {
    const el = $('#b-sky'), k = skyNow(), P = V().sky; set(el, 'hidden', !k || !(P.day || P.seasons || P.weather)); if (!k) return;
    set(el, 'html', skyIcon(k) + (P.seasons ? `<span>${k.name}</span>` : '')); set(el, 'aria-label', 'Sky and seasons. ' + skyWords(k));
    const n = P.seasons ? k.season : -1; if (wasSeason >= 0 && n >= 0 && n !== wasSeason) UI.toast(['Spring is here. The trees are in blossom.', 'Summer is here. The days are warm and golden.', 'Autumn is here. The leaves are turning.', 'Winter is here. The town is snug, and work goes on as ever.'][n].replace(/\. .*/, m => (sim.map === 'dune' || sim.map === 'frost' ? '.' : m)), 'gold'); wasSeason = n;
  }
  function skyPage() {
    const P = V().sky, k = skyNow;
    openDialog('sky', `<h2>Sky and seasons</h2><p class="lead">${skyWords(k())}</p>${SKYSET.map(([id, n, on, off]) => `<div class="set"><b>${n}</b><div class="speeds" role="group" aria-label="${n}">${[[true, on], [false, off]].map(([v, t]) => `<button type="button" data-k="${id}" data-on="${v ? 1 : ''}" aria-pressed="${P[id] === v}">${t}</button>`).join('')}</div></div>`).join('')}<p class="dimp">All of this is only to look at. Rain and winter never slow your people or cost you anything.</p><div class="col"><button type="button" class="big" data-first data-a="resume">Back to the game</button><button type="button" data-a="menu">Menu</button></div>`);
    const d = $('#dialog'); d.querySelectorAll('[data-k]').forEach(b => b.addEventListener('click', () => { P[b.dataset.k] = !!b.dataset.on; store.set('sky', P); d.querySelectorAll(`[data-k=${b.dataset.k}]`).forEach(x => x.setAttribute('aria-pressed', String(x === b))); wasSeason = -1; d.querySelector('.lead').textContent = skyWords(k()); drawSky(); snd('click'); }));
  }
  function cheats() {
    const n = D.CHEAT.toLocaleString('en'), have = r => Math.floor(me().res[r]).toLocaleString('en');
    openDialog('cheats', `<h2>Cheats</h2><p class="lead">Help yourself, as often as you like. Only your own town gets them.</p><div class="col"><div class="two">${D.RES.map(r => `<button type="button" class="cheat" data-r="${r}">${ic(r)}<span>+${n} ${D.RES_NAME[r].toLowerCase()}<small>You have <b>${have(r)}</b></small></span></button>`).join('')}</div>
      <button type="button" data-r="">+${n} of everything</button><button type="button" class="big" data-first data-a="resume">Back to the game</button><button type="button" data-a="menu">Menu</button></div>`);
    const d = $('#dialog'); d.querySelectorAll('[data-r]').forEach(b => b.addEventListener('click', () => {
      if (G().cmd({ c: 'cheat', r: b.dataset.r || undefined }) === true) { snd('click'); drawTop(); drawCheats(); }
    }));
  }
  function drawCheats() { if (dialogKind === 'cheats') $('#dialog').querySelectorAll('.cheat').forEach(x => set(x.querySelector('small b'), 'text', Math.floor(me().res[x.dataset.r]).toLocaleString('en'))); } // also on every update: with a friend the game runs on behind the page, and a guest's order takes a moment
  const confirmBox = (h, p, yes, a) => openDialog('confirm', `<h2>${h}</h2><p>${p}</p><div class="two"><button type="button" data-first data-a="menu">Go back</button><button type="button" class="red" data-a="${a}">${yes}</button></div>`, 'narrow');
  // The story of the town (book.js): the book and the film, and the way back to wherever they were opened.
  const told = () => has('BOOK') && has('SAGA') && !!sim && !!sim.saga && !!sim.saga[ME] && !sim.mission && !G().demo, bookBtn = cls => (told() ? `<button type="button" ${cls ? `class="${cls}" ` : ''}data-a="book">The story of your town</button>` : '');
  function book(film) {
    if (!told()) return; const from = dialogKind, back = { pause: () => pauseMenu(), realm: () => realm(), over: () => { ended = false; UI.over(sim); } }[from] || resume; if (G().pause) G().pause(true);
    BOOK.open(sim, ME, { name: townName(), back, film: !!film });
  }
  function resume() { closeDialog(); if (G().pause) G().pause(false); refresh(); }
  function act(a) {
    const note = t => { const n = $('#dialog .note'); if (n) n.textContent = t; };
    if (a === 'resume') resume();
    else if (a === 'council') councilRoom();
    else if (a === 'agreement') councilRoom('trade');
    else if (a === 'save') { const ok = G().save && G().save(); note(ok === true ? 'Game saved.' : G().towns().length > 1 ? 'There is no room to save. Remove an old town first.' : 'This browser does not allow saving here.'); }
    else if (a === 'full') { const lock = navigator.keyboard, d = document; if (d.fullscreenElement) { d.exitFullscreen(); if (lock && lock.unlock) lock.unlock(); } else d.documentElement.requestFullscreen().then(() => lock && lock.lock && lock.lock(['Escape'])).catch(() => {}); /* so that Escape still opens the menu */ resume(); }
    else if (a === 'reload') location.reload();
    else if (a === 'towns') towns(); else if (a === 'file') copyFile();
    else if (a === 'load') { closeDialog(); if (G().load && G().load($('#t-cont').dataset.id)) { UI.hideMenu(); if (G().pause) G().pause(false); } else if (document.body.classList.contains('title')) { const c = $('#t-cont'); c.textContent = 'That save could not be opened'; c.disabled = true; } else UI.toast('The saved game could not be opened', 'bad'); }
    else if (a === 'friendship') realm(); else if (a === 'invite') invite(); else if (a === 'join') knock(); else if (a === 'hold') { G().pause(!G().paused, true); netMenu(); } else if (a === 'leave') { closeDialog(); G().quit(); }
    else if (a === 'help') guide(); else if (a === 'controls') controls(); else if (a === 'sky') skyPage(); else if (a === 'cheats') cheats(); else if (a === 'book') book(); else if (a === 'film') book(true);
    else if (a === 'adviser') { store.set('adviser', 'on'); UI._advOff = false; UI._advSmall = false; advSig = ''; drawAdviser(); resume(); }
    else if (a === 'resign') confirmBox('Give up the fight?', sim.mission ? 'The mission ends here. You can start it again from the campaign.' : 'Your banner falls and the game ends in defeat.', 'Resign', 'doresign');
    else if (a === 'quit') confirmBox('Leave this game?', sim.over ? 'The battle is already decided.' : 'It is saved first, so you can go on with it from Your towns.', 'Quit to title', 'doquit');
    else if (a === 'menu') { pauseMenu(); }
    else if (a === 'doresign') {
      closeDialog(); if (G().pause) G().pause(false);
      if (G().resign) G().resign(); else for (let n = 0; n < 2; n++) { for (const b of sim.blds.slice()) if (b.p === ME && (b.gar || []).length) sim.cmd(ME, { c: 'ungarrison', b: b.id }); sim.cmd(ME, { c: 'delete', ids: sim.units.concat(sim.blds).filter(e => e.p === ME).map(e => e.id) }); }
    }
    else if (a === 'doquit') { closeDialog(); if (G().pause) G().pause(false); if (G().quit) G().quit(); if (!document.body.classList.contains('title')) UI.showMenu(); }
    else if (a === 'again') { closeDialog(); start(); }
    else if (a === 'look') closeDialog();
    else if (a === 'link') waitRoom(true);
    else if (a === 'shut') closeDialog(); else if (a === 'unhost' || a === 'unjoin') { lobby = null; closeDialog(); NET.leave(); if (location.hash) history.replaceState(null, '', location.pathname + location.search); }
    else if (a === 'closecamp') { closeDialog(); campAt = -1; if (!document.body.classList.contains('title')) act('doquit'); }
  }
  /* ---------- playing with a friend ---------- */
  let lobby = null; // what the invite or join screen is doing
  const peopleSeg = () => `<fieldset class="folk"><legend>Your people</legend><div>${Object.entries(D.PEOPLES).map(([id, p]) => `<label><input type="radio" name="fpeople" value="${id}" ${form.people === id ? 'checked' : ''}><span>${crest(id)}<b>${p.n}</b></span></label>`).join('')}</div></fieldset>`;
  const townBox = (id, edit = false) => `<div class="town-name"><label for="${id}">Town name</label><div><input type="text" name="town" id="${id}" maxlength="28" autocomplete="off" ${edit ? 'required data-first' : 'placeholder="Random if left blank"'}><button type="button" class="plain" data-suggest aria-label="Suggest a town name">${ic('die')}</button></div></div>`;
  function wireTownBox(d) {
    const b = d.querySelector('[data-suggest]'), i = d.querySelector('.town-name input');
    tipOn(b, () => '<h3>Suggest a town name</h3><p>Roll again for another name, or write your own.</p>');
    press(b, () => { snd('click'); i.value = G().suggestTown(i.value); i.setCustomValidity(''); });
  }
  const nameBox = () => `<div class="both-names"><label class="nm">Your name<input type="text" id="f-name" maxlength="20" autocomplete="nickname" value="${esc(store.get('name', ''))}" placeholder="Your friend will see this"></label>${townBox('f-town')}</div>`;
  const takeName = () => { const v = ($('#f-name') ? $('#f-name').value : '').replace(/\s+/g, ' ').trim(); store.set('name', v); const p = $('#dialog [name=fpeople]:checked'); if (p) { form.people = p.value; store.set('form', form); } return v; };
  function invite() { // step one: who you are and what kind of world
    if (!has('NET')) return; if (!NT()) NET.leave(); lobby = null; const n = +form.opponents, old = G().shared();
    openDialog('invite', `<h2>Play with a friend</h2><p class="lead">Build, trade and become allies in one peaceful world. Your friend will see your name and your town’s name.</p>${sharedRows(old)}${old.length ? '<h3>A new world</h3>' : ''}${nameBox()}${peopleSeg()}
      <fieldset class="folk three"><legend>Other neighbours</legend><div>${[0, 1, 2].map(i => `<label><input type="radio" name="extra" value="${i}" ${i === Math.max(0, Math.min(2, n - 1)) ? 'checked' : ''}><span><b>${i || 'None'}</b></span></label>`).join('')}</div></fieldset>
      <p class="dimp">Land, map size and starting stores come from your choices under New game: ${D.MAPS[form.map].n}, ${D.SIZES[form.size].n.toLowerCase()}, ${form.rich ? 'rich' : 'standard'}.</p><button type="button" class="big" data-go>Make an invite link</button><button type="button" class="back" data-a="shut">Back</button>`, 'friend');
    wireWorlds(old, invite); wireTownBox($('#dialog'));
    $('#dialog [data-go]').addEventListener('click', () => { const name = takeName() || 'Your friend', extra = +$('#dialog [name=extra]:checked').value; wake(); G().hostNew({ name, town: $('#f-town').value, extra, map: form.map, size: form.size, rich: !!form.rich, people: form.people }); waitRoom(); });
  }
  const when = t => { const d = new Date(t || 0), h = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); return 'Last played ' + (d.toDateString() === new Date().toDateString() ? 'today at ' : d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' at ') + h; };
  function reopen(code, b) { wake(); if (!G().loadShared(code)) { b.textContent = 'Could not be opened'; b.disabled = true; } }
  const linkBox = () => `<div class="lnk"><input type="text" readonly value="${esc(NET.link())}" aria-label="Invite link"><button type="button" data-copy>Copy</button></div>`;
  function wireLink() {
    const i = $('.lnk input'), c = $('.lnk [data-copy]'); i.addEventListener('focus', () => i.select());
    c.addEventListener('click', async () => { snd('click'); let ok = false; try { await navigator.clipboard.writeText(i.value); ok = true; } catch (e) { i.select(); try { ok = document.execCommand('copy'); } catch (x) { /* they can copy it by hand */ } } c.textContent = ok ? 'Copied' : 'Press Ctrl+C'; }); return c;
  }
  function restRoom() { // your friend is not here, so the world waits
    lobby = 'rest'; const who = esc(friendName());
    openDialog('rest', `<h2>Waiting for ${who}</h2><p class="lead">${esc(townName() || 'Your world')} is resting. When your friend opens the world too, you both carry on from where you left off.</p>${linkBox()}<p class="stat" role="status"></p>
      <button type="button" data-alone>Carry on alone for now</button><p class="dimp">This continues your shared world. If you both play on apart, you may have to choose which copy to keep. For a separate town, go to the title and choose New game.</p><div class="two">${copyBtn}<button type="button" data-a="leave">Save and go to the title</button></div><p class="note" role="status"></p>`, 'friend');
    wireLink(); $('[data-alone]').addEventListener('click', () => { snd('click'); lobby = null; closeDialog(); NET.alone(); }); drawLobby();
  }
  function differRoom() { // both carried on apart: one copy has to be chosen, by both
    const d = NET.differ; if (!d) return; lobby = null; const host = NET.role === 'host', her = names(1 - ME), len = t => { const m = Math.max(1, Math.round(t / 1200)); return m < 60 ? m + (m === 1 ? ' minute' : ' minutes') : `${m / 60 | 0} h ${m % 60} min`; };
    const card = k => { const w = d[k], mine = (k === 'h') === host; return `<button type="button" class="copy" data-w="${k}" aria-pressed="${d.mine === k}"><b>${mine ? 'Your copy' : esc(her) + '’s copy'}</b><span>${len(w.tick)} played, ${len(w.alone)} of it alone</span><span>${esc(when(w.when))}</span><span>Your town: ${w.pops[ME] | 0} people. ${esc(her)}’s: ${w.pops[1 - ME] | 0}.</span>${d.theirs === k ? `<em>${esc(her)} chose this</em>` : ''}</button>`; };
    openDialog('differ', `<h2>Two versions of your world</h2><p class="lead">You each carried on alone, so the two saved copies are different. Choose together which one to go on with. The other one will be replaced in both browsers.</p><div class="copies">${card('h')}${card('g')}</div><p class="stat" role="status">${d.mine ? (d.theirs && d.theirs !== d.mine ? 'You chose different copies. It starts when you both choose the same one.' : `Waiting for ${esc(her)} to choose the same one.`) : ''}</p>${sayBox()}<button type="button" class="back" data-a="leave">Decide later</button>`, 'friend');
    $('#dialog').querySelectorAll('[data-w]').forEach(b => b.addEventListener('click', () => { snd('click'); NET.pick(b.dataset.w); })); wireFriend($('#dialog'));
  }
  const WHY = { blocked: 'The services that joining needs cannot be reached from here. Check your internet connection, and play at leemark.github.io/hearth-and-banner.', browser: 'This browser cannot connect directly to another one. A current Chrome, Edge, Firefox or Safari can.', service: 'The service that introduces the two browsers is not answering. Trying again.', taken: 'Reopening your world. This can take a minute.', away: 'Your friend does not have the world open right now. Trying again.', route: 'The two networks will not connect directly. Trying again. If it keeps failing, try another network, such as a phone hotspot.', gone: 'The connection dropped. Trying again.', full: 'Somebody else is already playing in this world.', ver: 'You and your friend have different versions of the game. Both of you should refresh the page.' };
  function waitRoom(inGame) { // step two: the link
    lobby = 'host';
    openDialog('wait', `<h2>Invite your friend</h2><p class="lead">Send them this link. When they open it and press Join, you both start.</p>${linkBox()}<p class="stat" role="status"></p>
      <ul class="tips"><li>Keep this page open until your friend is in.</li><li>The world is saved in both browsers. Either of you can open it again later, and the same link brings the other one back.</li><li>Only share it with the person you want to play with.</li></ul><button type="button" data-solo>${inGame ? 'Back to your town' : 'Start now, they can join later'}</button>${inGame ? '' : '<button type="button" class="back" data-a="unhost">Cancel</button>'}`, 'friend');
    const c = wireLink();
    $('[data-solo]').addEventListener('click', () => { lobby = null; closeDialog(); if (!inGame) G().hostNow(); }); c.focus({ preventScroll: true }); drawLobby();
  }
  function knock(code) { // the other side: opened from the link
    if (code) knock.code = code; if (!has('NET')) return; NET.leave(); lobby = null;
    openDialog('join', `<h2>A friend invited you</h2><p class="lead">Played here before? Press Join to return to your town. For a new game, choose the names your friend will see.</p>${nameBox()}${peopleSeg()}<p class="stat" role="status"></p><p class="dimp">Joining connects your browser straight to your friend’s, so each of you could see the other’s internet address.</p><button type="button" class="big" data-go>Join</button><button type="button" class="back" data-a="unjoin">Not now</button>`, 'friend');
    wireTownBox($('#dialog'));
    $('#dialog [data-go]').addEventListener('click', e => { const name = takeName() || 'Your friend'; wake(); lobby = 'guest'; e.target.disabled = true; e.target.textContent = 'Joining'; G().joinShared(knock.code, name, form.people, $('#f-town').value); drawLobby(); });
  }
  function drawLobby() {
    const p = $('#dialog .stat'); if (!p || !lobby) return; const st = NET.state, w = NET.why && NET.why !== 'gone' ? WHY[NET.why] : '';
    p.textContent = w || (lobby === 'host' ? (st === 'opening' ? 'Opening your world to your friend.' : st === 'playing' ? 'Your friend is here.' : 'Waiting for your friend.') : lobby === 'rest' ? (st === 'waiting' ? 'The world is open. Waiting.' : 'Looking for your friend.') : 'Looking for your friend’s world.'); p.classList.toggle('bad', !!w);
    if (st === 'off') { const g = $('#dialog [data-go]'); if (g) { g.disabled = false; g.textContent = 'Try again'; } }
  }
  function netMenu() {
    const N = NT(), host = N.role === 'host', st = N.state; lobby = null;
    openDialog('pause', `<h2 class="place"><span data-town></span>${G().paused ? ' <small>paused</small>' : ''}</h2><p class="lead">${st === 'playing' ? `Playing with <span data-friend>${esc(friendName())}</span>` : host ? 'Your friend is not here just now' : 'Not connected just now'}</p><div class="col"><button type="button" class="big" data-first data-a="resume">Back to your town</button>${councilBtn()}
      <div class="two"><button type="button" data-a="friendship">Gifts &amp; trade</button><button type="button" data-a="hold">${G().paused ? 'Carry on' : 'Pause for both of you'}</button></div><div class="two"><button type="button" data-a="link">Show the invite link</button>${copyBtn}</div>${bookBtn()}
      <div class="two"><button type="button" data-a="help">Guide</button><button type="button" data-a="controls">Map controls</button></div><div class="two"><button type="button" data-a="sky">Sky and seasons</button><button type="button" data-a="cheats">Cheats</button></div>
      <label class="vol">Sound<input type="range" min="0" max="100" value="${prefs.sfxOn ? prefs.sfx * 100 : 0}" data-v="sfx"></label><label class="vol">Music<input type="range" min="0" max="100" value="${prefs.musicOn ? prefs.music * 100 : 0}" data-v="music"></label>
      <div class="speeds" role="group" aria-label="Game speed for both of you">${[1, 1.5, 2, 3].map(s => `<button type="button" data-s="${s}" aria-pressed="${(G().speed || 1) === s}">${s}×</button>`).join('')}</div>
      <button type="button" data-a="leave">Save and go to the title</button></div><p class="note">One backup holds both towns. Keep it private and share the invite link.</p>`);
    wireMenu();
  }
  const wake = () => { try { if (has('AUDIO')) AUDIO.start(); } catch (e) { /* optional */ } applySound(); snd('click'); };

  // Score of every player, minute by minute. The SVG stretches, so its labels are HTML.
  function timeline() {
    const ps = people().filter(p => Array.isArray(p.hist) && p.hist.length > 1); if (!ps.length) return '';
    const T = Math.max(...ps.map(p => p.hist[p.hist.length - 1].t)), T0 = Math.min(...ps.map(p => p.hist[0].t)), M = Math.max(1, ...ps.flatMap(p => p.hist.map(h => h.s))), X = t => ((t - T0) / Math.max(1e-6, T - T0) * 600).toFixed(1), Y = v => (116 - v / M * 108).toFixed(1);
    const line = p => { const d = p.hist.map((h, i) => (i ? 'L' : 'M') + X(h.t) + ' ' + Y(h.s)).join(''); return `<path d="${d}" stroke="#0d0409" stroke-width="6"/><path d="${d}" stroke="${p.color}" stroke-width="3"/>`; };
    return `<figure class="hist"><figcaption><b>Score over time</b><span>highest ${Math.round(M)}</span></figcaption><svg viewBox="0 0 600 120" preserveAspectRatio="none" role="img" aria-label="Score of each player over time"><g fill="none" stroke-linejoin="round" stroke-linecap="round"><path d="M0 8H600M0 62H600M0 116H600" stroke="#f1e6cf" stroke-opacity=".14"/>${ps.slice().reverse().map(line).join('')}</g></svg><div><span>${Math.round(T0)} min</span><span>${Math.round(T)} min</span></div></figure>`;
  }
  /* ---------- the guide ---------- */
  // Pages and search are in guide.js. One window: a search box, a list on the left, a page on the right. On a narrow screen the list and the page take turns.
  let gd = null; // { q, id, from: where closing leads, was: paused before, back: pages to go back to }
  const narrow = () => innerWidth <= 820;
  function guide(id) {
    if (!has('GUIDE')) return; const title = document.body.classList.contains('title'), from = dialogKind === 'pause' ? 'menu' : title ? 'title' : 'game';
    gd = { q: '', id: null, from, was: !!G().paused, back: [] }; if (from !== 'title' && G().pause) G().pause(true);
    openDialog('guide', `<div class="gh"><h2>Guide</h2><label><span>Search</span><input type="search" id="g-q" placeholder="Search, for example: wonders" autocomplete="off" spellcheck="false" enterkeyhint="search"></label><button type="button" data-x aria-label="Close the guide">${ic('x')}</button></div><p class="gs" role="status"></p><div class="gb"><nav aria-label="Guide pages"></nav><article tabindex="-1"></article></div>`, 'guide');
    const d = $('#dialog'), q = $('#g-q');
    d.querySelector('[data-x]').addEventListener('click', () => { snd('click'); closeGuide(); });
    q.addEventListener('input', () => { gd.q = q.value; gd.id = null; gd.back = []; const l = found(); if (l.length && !narrow()) gd.id = l[0].id; drawGuide(); });
    q.addEventListener('keydown', e => { // the map ignores keys typed in a box, so Escape and the arrows are handled here
      if (e.key === 'Escape') { e.preventDefault(); if (q.value) { q.value = ''; q.dispatchEvent(new Event('input')); } else closeGuide(); }
      else if (e.key === 'Enter') { e.preventDefault(); const l = found(); if (l.length) show(l[0].id); }
      else if (e.key === 'ArrowDown') { const b = d.querySelector('nav button'); if (b) { e.preventDefault(); b.focus(); } }
    });
    d.querySelector('nav').addEventListener('keydown', e => { const s = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!s) return; e.preventDefault(); const l = [...d.querySelectorAll('nav button')], n = l.indexOf(document.activeElement) + s; if (n < 0) q.focus(); else if (l[n]) l[n].focus(); });
    d.querySelector('.gb').addEventListener('click', e => { const b = e.target.closest('[data-g],[data-home],[data-prev],[data-study]'); if (!b) return; snd('click'); if (b.dataset.g) show(b.dataset.g); else if (b.dataset.study) { cmd({ c: 'study', id: b.dataset.study }); drawGuide(); } else if (b.hasAttribute('data-prev')) { gd.id = gd.back.pop() || null; drawGuide(true); } else { gd.id = null; gd.back = []; drawGuide(true); } });
    if (GUIDE.byId[id]) gd.id = id; drawGuide(); if (!touch()) q.focus({ preventScroll: true });
  }
  const found = () => (gd.q.trim() ? GUIDE.search(gd.q) : []);
  function show(id) { if (id === gd.id) return; if (gd.id) gd.back.push(gd.id); gd.id = id; drawGuide(true); }
  function closeGuide() { const g = gd; gd = null; if (document.activeElement) document.activeElement.blur(); /* or the next key would still land in the hidden box */ if (g.from === 'menu') pauseMenu(); else if (g.from === 'title') closeDialog(); else { closeDialog(); if (G().pause) G().pause(g.was); refresh(); } }
  // What the page has to do with the game being played: what is still missing, or how far along you are.
  function guideNow(p) {
    if (!sim || gd.from === 'title') return ''; const [k, id] = [p.kind, p.id.slice(2)], P = PC(), small = t => t[0].toLowerCase() + t.slice(1), say = (t, x) => `<p class="gn"><b>In your game:</b> ${t}${x || ''}</p>`;
    if (p.live === 'captain') { const h = hero(); return h ? say(`your Captain is level ${h.lv || 1}, ${xpNext(h) ? 'with ' + xpText(h) : 'the highest there is'}.`) : ''; }
    if (p.live) { const g = P && P.GOALS.find(q => q.id === p.live); if (!g) return ''; const [a, b] = g.now(sim, ME), n = `${a.toLocaleString('en')} of ${b.toLocaleString('en')}`; return say({ wonders: `${n} wonders finished.`, learning: `${n} discoveries made.`, friends: `allies with ${n} neighbour${b === 1 ? '' : 's'}.`, trade: `${n} gold earned from trade.`, renown: `${n} renown.`, works: `${n} great projects finished.`, world: `${n} lands charted.`, fair: `${n} crates at the Fair.`, beauty: `${n} kinds of fine place built.` }[p.live]); }
    if (k === 'd') { if (!P) return say('there are no discoveries in this kind of game.'); const T = me(), l = P.lock(sim, ME, id); return T.disc[id] ? say('your people know this.') : T.study.cur === id ? say('your people are studying this now.') : (T.study.plan || []).includes(id) ? say('your people are working toward this.') : say(esc(l ? small(l) + '.' : 'ready to study.'), ` <button type="button" class="plain" data-study="${id}">${l ? 'Work toward it' : 'Study it now'}</button>`); }
    if (!'ubt'.includes(k || '-') || id === 'hero' || id === 'wolf') return '';
    if (id === 'trader' && !P) return say('there are no traders in this kind of game.');
    const l = sim.lock(ME, k, id), m = l ? null : sim.missing(ME, sim.costOf(k, id, ME)); return say(esc(l ? small(l) + '.' : m ? `available, but you need more ${D.RES_NAME[m].toLowerCase()}.` : 'you can afford this now.'));
  }
  function drawGuide(go) {
    const d = $('#dialog'), nav = d.querySelector('nav'), art = d.querySelector('article'), X = GUIDE, q = gd.q.trim(), l = found(), p = gd.id && X.byId[gd.id], b = (t, inner) => `<button type="button" data-g="${t.id}" ${t.id === gd.id ? 'aria-current="page"' : ''}>${inner}</button>`;
    nav.innerHTML = q ? l.map(t => b(t, `<b>${esc(t.n)}</b><small>${esc(X.label(t))}</small><span>${X.snippet(t, q)}</span>`)).join('') : X.GROUPS.map(([g, n]) => `<h3>${n}</h3>${X.ALL.filter(t => t.g === g && !t.kind).map(t => b(t, esc(t.n))).join('')}`).join('');
    set(d.querySelector('.gs'), 'text', q ? (l.length ? `${l.length} page${l.length === 1 ? '' : 's'} found` : 'Nothing found') : '');
    d.classList.toggle('reading', !!p); d.classList.toggle('searching', !!q); if (p) art.setAttribute('aria-label', p.n); else art.removeAttribute('aria-label');
    if (p) {
      art.innerHTML = `<div class="gp"><button type="button" class="plain" data-home>${q ? 'All results' : 'All pages'}</button>${gd.back.length ? '<button type="button" class="plain" data-prev>Back</button>' : ''}</div><div class="gt1">${p.art ? '<canvas width="144" height="144"></canvas>' : p.icon ? ic(p.icon) : ''}<div><small>${esc(X.label(p))}</small><h3>${esc(p.n)}</h3></div></div>${guideNow(p)}${X.html(p, touch())}`;
      const inGame = sim && gd.from !== 'title'; if (p.art) paint(art.querySelector('canvas'), p.art[0], p.art[1], p.art[1] === 'wolf' ? '#8b7f6c' : inGame ? me().color : D.COLORS[0], Math.max(inGame ? me().age : 1, (p.art[0] === 'u' ? D.UNITS : D.BUILDINGS)[p.art[1]].age), p.art[1] === 'hero' ? { lv: 1 } : null);
    } else if (q && !l.length) art.innerHTML = `<h3>Nothing found for “${esc(q)}”</h3><p>Try one or two plain words, such as <i>gold</i>, <i>house</i> or <i>neighbour</i>, or start from one of these.</p><div class="ga">${X.common.slice(0, 6).map(i => b(X.byId[i], esc(X.byId[i].ask))).join('')}</div>`;
    else {
      const e = gd.from !== 'title' && sim ? selEnts() : [], s = e.length && e.every(o => o.t === e[0].t) && { u: 'u-', b: 'b-' }[e[0].k], t = s && X.byId[s + e[0].t];
      art.innerHTML = `<h3>What would you like to know?</h3>${t ? `<p>You have this selected: <button type="button" class="gl" data-g="${t.id}">${esc(t.n)}</button></p>` : ''}<div class="ga">${X.common.map(i => b(X.byId[i], esc(X.byId[i].ask))).join('')}</div><p class="dimp">Type a word above to search every page.${touch() ? '' : ' Press <kbd>?</kbd> at any time in a game to open this guide.'}</p>`;
    }
    if (!go) { if (!p) nav.scrollTop = 0; art.scrollTop = 0; return; }
    art.scrollTop = 0; if (narrow()) d.scrollTop = 0; if (p) art.focus({ preventScroll: true }); else $('#g-q').focus({ preventScroll: true });
    const on = nav.querySelector('[aria-current]'); if (on && on.offsetParent) on.scrollIntoView({ block: 'nearest' });
  }

  /* ---------- title ---------- */
  function start() {
    store.set('form', form); snd('click'); closeDialog(); UI.hideMenu();
    try { if (has('AUDIO')) AUDIO.start(); } catch (e) { /* optional */ } applySound();
    const town = $('#town-name').value; $('#town-name').value = '';
    if (G().start) G().start({ town, map: form.map, size: form.size, opponents: +form.opponents, level: form.mode === 'peace' ? 'normal' : form.level, people: form.people, rich: !!form.rich, mode: form.mode });
  }
  const EMBLEM = '<svg class="emblem" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="em-c" x2="1" y2=".3"><stop stop-color="#e8553a"/><stop offset="1" stop-color="#a82a1e"/></linearGradient><linearGradient id="em-b" x2="0" y2="1"><stop stop-color="#f4d38a"/><stop offset="1" stop-color="#b67d2c"/></linearGradient><linearGradient id="em-f" x2="0" y2="1"><stop stop-color="#fff0b8"/><stop offset="1" stop-color="#f7b13c"/></linearGradient></defs><path d="M9 9H55V61L32 50L9 61Z" fill="url(#em-c)"/><path d="M33 14C35 21 46 26 46 36C46 43 40 47 32 47C24 47 18 43 18 36C18 31 21 28 23 24C24 27 25 28 27 29C28 24 29 19 33 14Z" fill="url(#em-f)"/><path d="M33 30C34 34 38 36 38 40C38 43 35.5 45 32 45C28.5 45 26 43 26 40C26 36 31 34 33 30Z" fill="#d8432b"/><rect x="3" y="4" width="58" height="8" rx="4" fill="url(#em-b)"/></svg>'; // the same banner as icons/favicon.svg
  let landT = 0;
  function setup(on, quiet) { // the opening screen has two faces: the menu, and the choices for a new game
    $('#front').hidden = on; $('#board').hidden = !on; if (on) { $('#board .scroll').scrollTop = 0; $('#town-name').value = ''; } if (!quiet) { const f = on ? $('#board [name=mode]:checked') : $('#t-new'); if (f) f.focus({ preventScroll: true }); }
  }
  function makeTitle() {
    const radio = (name, v, html) => `<label><input type="radio" name="${name}" value="${v}" ${String(form[name]) === String(v) ? 'checked' : ''}><span>${html}</span></label>`;
    const seg = (name, label, opts) => `<fieldset class="seg"><legend>${label}</legend><div>${opts.map(([v, n]) => radio(name, v, n)).join('')}</div></fieldset>`;
    const MODES = [['peace', 'Peaceful', 'Build, discover and trade. Nobody attacks.'], ['conquest', 'Conquest', 'Defeat every rival, or hold a Wonder.'], ['stand', 'Last stand', 'Hold out against 12 waves of raiders.']];
    $('#title').innerHTML = `<section id="front"><header>${EMBLEM}<h1>Hearth <i>&amp;</i> Banner</h1><p>Raise a town, from first camp to golden age</p></header>
      <nav aria-label="Main menu">
        <button type="button" id="t-cont" hidden></button>
        <button type="button" id="t-new"><b>New game</b><small>Choose your land and people</small></button>
        <button type="button" id="t-shared" hidden></button>
        <button type="button" id="t-camp"><b>Story campaign</b><small></small></button>
        <button type="button" id="t-friend"><b>Play with a friend</b><small>Neighbours in one world</small></button>
        <div class="minor"><button type="button" id="t-towns"><b>Your towns</b><small></small></button><button type="button" id="t-help"><b>How to play</b></button></div>
      </nav></section>
      <form id="board" aria-label="New game" hidden><header><button type="button" id="t-back"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>Back</button><h2>New game</h2></header><div class="scroll">
      ${townBox('town-name')}
      <fieldset class="modes"><legend>Kind of game</legend><div>${MODES.map(([v, n, d]) => radio('mode', v, `<b>${n}</b><small>${d}</small>`)).join('')}</div></fieldset>
      <fieldset class="maps"><legend>Land</legend><p id="mapd"></p><div>${Object.entries(D.MAPS).map(([id, m]) => radio('map', id, `${mapArt(id)}<b>${m.n}</b>`)).join('')}</div></fieldset>
      <fieldset class="people"><legend>Your people</legend><div>${Object.entries(D.PEOPLES).map(([id, p]) => radio('people', id, `${crest(id)}<span><b>${p.n}</b><small>${p.d}</small></span>`)).join('')}</div></fieldset>
      <div class="segs">${seg('size', 'Map size', Object.entries(D.SIZES).map(([k, v]) => [k, v.n]))}${seg('opponents', 'Opponents', [[1, '1'], [2, '2'], [3, '3']])}${seg('rich', 'Starting stores', [[false, 'Standard'], [true, 'Rich']])}${seg('level', 'Difficulty', Object.entries(D.LEVELS).map(([k, v]) => [k, v.n]))}</div></div>
      <div class="go"><button type="submit" class="start">Start game</button></div></form>`;
    const f = $('#board'), desc = () => { $('#mapd').textContent = D.MAPS[form.map].d + '.'; const st = form.mode === 'stand', pc = form.mode === 'peace', lv = f.querySelector('[name=level]').closest('fieldset'), op = f.querySelector('[name=opponents]').closest('fieldset'); op.hidden = op.disabled = st; lv.hidden = lv.disabled = pc; op.querySelector('legend').textContent = pc ? 'Neighbours' : 'Opponents'; };
    wireTownBox(f);
    f.addEventListener('change', e => {
      if (e.target.type !== 'radio') return; // a town belongs to this game only
      const n = e.target.name; form[n] = n === 'opponents' ? +e.target.value : n === 'rich' ? e.target.value === 'true' : e.target.value; store.set('form', form); desc(); snd('click');
      if (n === 'map') { clearTimeout(landT); landT = setTimeout(() => { if (G().demo && document.body.classList.contains('title')) G().startDemo(form.map); }, 180); } // show the land just chosen
    });
    f.addEventListener('submit', e => { e.preventDefault(); start(); });
    const on = (id, go) => $(id).addEventListener('click', () => { snd('click'); go(); });
    on('#t-new', () => setup(true)); on('#t-back', () => setup(false)); on('#t-towns', towns); on('#t-camp', () => { campAt = -1; campaign(); }); on('#t-help', () => guide()); on('#t-friend', () => invite());
    $('#t-shared').addEventListener('click', e => reopen(e.currentTarget.dataset.code, e.currentTarget)); $('#t-cont').addEventListener('click', () => { try { if (has('AUDIO')) AUDIO.start(); } catch (e) { /* optional */ } applySound(); act('load'); }); desc();
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !f.hidden && !dialogKind && document.body.classList.contains('title')) { e.preventDefault(); setup(false); } });
  }

  /* ---------- public ---------- */
  const names = p => (sim.players[p] ? sim.players[p].name || D.PEOPLES[sim.players[p].people].n : 'A rival');
  const once = (k, s) => { const n = performance.now(); if (said[k] && n - said[k] < s * 1000) return false; said[k] = n; return true; };
  let bannerT = 0;
  function talkBox() { // Enter opens a line to write in, Enter sends it
    let f = $('#sayline'); if (!f) { f = document.createElement('form'); f.id = 'sayline'; f.className = 'sayf'; f.innerHTML = '<input type="text" maxlength="200" aria-label="Say something" placeholder="Say something"><button class="plain">Send</button>'; $('#hud').append(f); const i = f.querySelector('input'); f.addEventListener('submit', e => { e.preventDefault(); NET.say(i.value); i.value = ''; f.hidden = true; i.blur(); }); i.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') { f.hidden = true; i.blur(); } }); i.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== f.querySelector('button')) f.hidden = true; }, 150)); }
    f.hidden = false; f.querySelector('input').focus();
  }
  const UI = {
    knock, lobbyOver() { lobby = null; if (['invite', 'wait', 'join', 'rest', 'differ'].includes(dialogKind)) closeDialog(); },
    net(kind, x) { // news about the connection
      if (kind === 'state' && dialogKind === 'pause' && NT()) netMenu();
      if (kind === 'town' || (kind === 'state' && NET.state === 'playing')) {
        const label = $('#dialog [data-friend]'); if (label) set(label, 'text', friendName());
      }
      if (kind === 'state') {
        drawLobby(); if (!sim || G().demo || !NT()) { if (NET.state === 'off' && NET.why && (!lobby || lobby === 'rest')) UI.toast(WHY[NET.why] || 'The connection ended', 'bad'); return; }
        const who = friendName(); if (NET.state === 'playing') { if (x === 'playing') return; if (['rest', 'differ', 'wait'].includes(dialogKind)) { lobby = null; closeDialog(); } UI.toast(who + ' is here', 'good'); } else if (NET.state === 'differ') differRoom(); else if (NT().resting) { if (dialogKind !== 'rest') restRoom(); } else if (x === 'playing') UI.toast(`${who} has left. You can carry on, and the link still works.`, 'bad');
      } else if (kind === 'rate') { drawTop(); if (x !== ME && NT()) UI.toast(G().paused ? names(x) + ' paused the game' : `${names(x)}: ${G().speed}× speed`, 'gold'); if (dialogKind === 'pause') netMenu(); }
      else if (kind === 'say') { if (council) council.say((x.mine ? 'You' : names(1 - ME)) + ' · ' + x.t); const t = document.createElement('div'); t.className = 'toast chat'; t.innerHTML = `<b>${x.mine ? 'You' : esc(names(1 - ME))}</b> ${esc(x.t)}`; const box = $('#toasts'); box.append(t); while (box.children.length > 4) box.firstChild.remove(); setTimeout(() => t.remove(), 9000); if (!x.mine) snd('select'); }
      else if (kind === 'differ') { if (dialogKind === 'differ') { const t = $('#dialog .sayf input').value; differRoom(); $('#dialog .sayf input').value = t; } }
      else if (kind === 'no') { if (council) council.say(x); else UI.toast(x, 'bad'); snd('error'); }
    },
    init() {
      const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Alegreya+Sans:wght@400;500;700;800&family=Grenze+Gotisch:wght@500;700&display=swap'; document.head.append(l);
      $('#talk').addEventListener('click', () => { const q = talkOf; nextLine(); if (q != null && TL() && STORIES.view(sim, ME, q)) { snd('click'); story(q); } });
      Object.assign(V().prefs || {}, store.get('cam', {})); Object.assign(V().sky || {}, store.get('sky', {})); press($('#z-in'), () => V().zoom(1.3)); press($('#z-out'), () => V().zoom(1 / 1.3));
      makeTop(); makeCaptain(); makeRealm(); makeGrid(); makeSel(); makeTitle(); soundButtons(); applySound();
      $('#hud').addEventListener('contextmenu', e => e.preventDefault());
      $('#dialog').addEventListener('keydown', e => {
        if (e.key !== 'Tab') return; const f = [...$('#dialog').querySelectorAll('button:not(:disabled),input,select')].filter(x => x.offsetParent); if (!f.length) return;
        if (e.shiftKey && (document.activeElement === f[0] || document.activeElement === $('#dialog'))) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      });
      addEventListener('resize', () => { tipSig = ''; drawTip(); });
      // The map clears the selection on Escape; an open build page closes first.
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && sim && !dialogKind && !V().mode && page !== 'orders' && !document.body.classList.contains('title')) { page = 'orders'; refresh(); e.preventDefault(); e.stopPropagation(); } }, true);
    },
    setSim(s) {
      wasSeason = -1;
      talk = []; talkEnd = 0; talkOf = null; $('#talk').hidden = true;
      sim = s; ME = (s && s.me) || 0; page = 'orders'; lastSel = '-'; lastAlert = null; ended = false; steps = []; advSig = ''; cyc = {}; said = {}; glow = null; UI._advDone = false; one.pk = ''; armed = 0; UI._advSmall = innerWidth < 820 || innerHeight < 520;
      $('#toasts').innerHTML = ''; $('#banner').hidden = true; if (has('VIEW')) VIEW.onSelect = refresh;
      cap.k = ''; cap.last = 1; rl.h = rl.hs = null; treeAt = null; landAt = null; sailed = null; fitAt = null; logSeen = sim && VG() && VG().peek(sim, ME).logs[0] ? VG().peek(sim, ME).logs[0].home : 0; if (sim && !G().demo) UI.update(sim);
    },
    update(s) { if (s && s !== sim) { UI.setSim(s); return; } if (!sim || G().demo) return; drawTop(); refresh(); drawAdviser(); tickTalk(); drawCheats(); drawFriend(); if (dialogKind === 'council') council.update(); },
    toast(text, kind) {
      if (kind === 'error') kind = 'bad';
      const box = $('#toasts'), last = box.lastElementChild; if (last && last.textContent === text) { clearTimeout(last._t); last._t = setTimeout(() => last.remove(), 3200); return; }
      const t = document.createElement('div'); t.className = 'toast ' + (kind || ''); t.textContent = text; box.append(t); while (box.children.length > 3) box.firstChild.remove(); t._t = setTimeout(() => t.remove(), kind === 'bad' ? 3200 : 4200);
    },
    banner(head, sub, kind) { const b = $('#banner'); b.hidden = true; void b.offsetWidth; b.className = kind || ''; b.innerHTML = `<b>${esc(head)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}`; b.hidden = false; clearTimeout(bannerT); bannerT = setTimeout(() => (b.hidden = true), 4200); },
    event(ev) {
      if (!sim || G().demo) return; const mineEv = ev.p === ME; if (['say', 'tale', 'voyage', 'ping', 'met', 'friends', 'thanks', 'gifted', 'peacewin'].includes(ev.e) && ev.p != null && !mineEv) return; // news for the other person
      switch (ev.e) {
        case 'relocated': case 'landscaped': needAt = wayAt = ''; break;
        case 'council': if (ev.p == null || mineEv) { if (council) council.say(ev.text); else UI.toast(ev.text, 'gold'); } break;
        case 'age': if (mineEv) UI.banner(D.AGES[ev.age], D.TECHS['age' + ev.age].d, 'good'); else UI.toast(`${names(ev.p)} has reached the ${D.AGES[ev.age]}`); break;
        case 'tech': if (mineEv && D.TECHS[ev.id] && !D.TECHS[ev.id].to) UI.toast(D.TECHS[ev.id].n + ' is ready', 'good'); break;
        case 'alert': if (mineEv) { lastAlert = { x: ev.x, y: ev.y }; if (once('al', 14)) UI.banner(ev.k === 'bld' ? 'Your town is under attack' : 'Your people are under attack', touch() ? '' : 'Press Space to go there', 'bad'); } break;
        case 'built': if (mineEv && !D.BUILDINGS[ev.t].wall && !['house', 'farm', 'gate', 'wonder', 'fair'].includes(ev.t) && !D.BUILDINGS[ev.t].marvel && !D.BUILDINGS[ev.t].project) UI.toast(D.BUILDINGS[ev.t].n + ' finished', 'good'); break;
        case 'grown': if (mineEv && once('grown' + ev.lv, 25)) UI.toast(`A home has grown into a ${lvName(ev.lv).toLowerCase()}`, 'good'); break;
        case 'wonder': UI.banner(mineEv ? 'Your Wonder stands' : names(ev.p) + ' has built a Wonder', mineEv ? 'Defend it for four minutes to win.' : 'Tear it down within four minutes or lose.', mineEv ? 'good' : 'bad'); if (!mineEv) lastAlert = { x: ev.x, y: ev.y }; break;
        case 'fair': if (!mineEv && sim.peace && !my().met[ev.p]) break; lastAlert = { x: ev.x, y: ev.y };
          if (ev.k === 'built') UI.banner(mineEv ? 'Your World’s Fair stands' : names(ev.p) + ' has built a World’s Fair', mineEv ? `Bring it ${D.FAIR.crates} crates by train, and it opens to the world.` : '', mineEv ? 'good' : 'bad');
          else if (ev.k === 'open') UI.banner(mineEv ? 'The World’s Fair is open' : names(ev.p) + '’s World’s Fair is open', sim.peace ? 'People come from everywhere to see it.' : mineEv ? 'Hold it for three minutes to win.' : 'Tear it down within three minutes or lose.', mineEv || sim.peace ? 'good' : 'bad');
          else if (ev.k === 'end') { if (mineEv) UI.toast('The World’s Fair closes its gates. The great hall remains.', 'gold'); }
          else UI.banner(mineEv ? 'Your World’s Fair has fallen' : names(ev.p) + '’s World’s Fair has fallen', '', mineEv ? 'bad' : 'good'); break;
        case 'crates': if (mineEv && once('crates', 20)) UI.toast(`The World’s Fair has ${ev.got} of ${D.FAIR.crates} crates`, 'good'); break;
        case 'railcut': if (mineEv) { lastAlert = { x: ev.x, y: ev.y }; UI.toast('Raiders have torn up your track' + (touch() ? '.' : '. Press Space to see where.'), 'bad'); } break;
        case 'ship': if (mineEv && once('ship', 60)) UI.toast(`A steamship has brought ${ev.n} ${D.RES_NAME[ev.r].toLowerCase()}`, 'good'); break;
        case 'wave': lastAlert = { x: ev.x, y: ev.y }; UI.banner(ev.n >= ev.total ? 'The last wave is coming' : `Wave ${ev.n} is coming`, touch() ? '' : 'Press Space to see where', 'bad'); break;
        case 'say': talk.push(ev); break;
        case 'found': if (mineEv) { const T = D.DISC[ev.id]; UI.banner(T.n, T.d, 'good'); if (!me().study.cur && Object.keys(me().disc).length < Object.keys(D.DISC).length) UI.toast('What should your people study next?' + (touch() ? '' : ' Press K to choose.'), 'gold'); } break;
        case 'book': if (mineEv) UI.banner(D.BOOKS[ev.id].n + (ev.id === 'copies' ? ' sent' : ' finished'), D.BOOKS[ev.id].warm ? 'Your neighbours will read them by the fire.' : D.BOOKS[ev.id].d, 'good'); break;
        case 'marvel': if (mineEv) UI.banner(D.BUILDINGS[ev.t].n, 'Your wonder stands, and people travel far to see it.', 'good'); else if (my().met[ev.p]) UI.toast(`${names(ev.p)} has finished a wonder: ${D.BUILDINGS[ev.t].n}`, 'gold'); break;
        case 'stage': { const S = D.PROJECTS[ev.t].stages[ev.n - 1], n = D.BUILDINGS[ev.t].n; if (mineEv) { lastAlert = { x: ev.x, y: ev.y }; UI.banner(ev.last ? n + ' is complete' : S.n, ev.last ? S.d + ' Now you can hold feast days.' : S.d, 'good'); } else if (my().met[ev.p] && ev.last) UI.toast(`${names(ev.p)} has finished a great project: ${n}`, 'gold'); break; }
        case 'fireworks': if (mineEv) UI.toast('Look up! Fireworks over the palace', 'gold'); else if (my().met[ev.p]) UI.toast(names(ev.p) + ' lets off fireworks', 'gold'); break;
        case 'feast': if (mineEv) UI.banner('A feast day', 'The tables are set at your town centre, and everybody is welcome.', 'good'); else if (my().met[ev.p]) UI.toast(names(ev.p) + ' holds a feast day', 'gold'); break;
        case 'tale': UI.toast(ev.k === 'ask' ? ev.text + '. Answer under their name' + (innerWidth < 821 || innerHeight < 521 ? ' in your realm.' : '.') : ev.text, ev.k === 'ask' ? 'gold' : 'good'); break;
        case 'voyage': voyageNews(ev); break;
        case 'met': if (ev.x != null) lastAlert = { x: ev.x, y: ev.y }; UI.toast(NT() && ev.q === 1 - ME ? `You have met ${friendName()}. Open Gifts${touch() ? '' : ' (N)'} to share and trade.` : ev.text, 'gold'); break;
        case 'friends': UI.banner(ev.text, ev.gift, 'good'); break;
        case 'thanks': case 'gifted': {
          const status = dialogKind === 'realm' && NT() && ev.q === 1 - ME && $('#dialog .fr .thanks');
          if (status && !ev.ask) { status.textContent = ev.text; status.until = sim.tick + 8 / dt(); }
          UI.toast(ev.text, ev.e === 'gifted' ? 'gold' : 'good'); if (ev.e === 'gifted') snd('order'); break;
        }
        case 'peacewin': if (dialogKind === 'rename' || (NT() && dialogKind)) UI.banner(PC().GOALS.find(g => g.id === ev.id).n, 'You have reached one of the ways to win.', 'good'); else peaceWon(ev.id); break;
        case 'raid': lastAlert = { x: ev.x, y: ev.y }; UI.banner(ev.text, touch() ? '' : 'Press Space to see where', 'bad'); break;
        case 'ping': lastAlert = { x: ev.x, y: ev.y }; break;
        case 'goal': UI.toast((ev.opt ? 'Extra goal met: ' : 'Done: ') + ev.text, 'gold'); snd('click'); break;
        case 'goalnew': UI.toast('New goal: ' + ev.text, 'good'); break;
        case 'wonderlost': UI.banner(mineEv ? 'Your Wonder has fallen' : names(ev.p) + '’s Wonder has fallen', '', mineEv ? 'bad' : 'good'); break;
        case 'defeat': if (!mineEv) UI.banner(names(ev.p) + ' is defeated', '', 'good'); break;
        case 'noroom': if (mineEv && once('room', 12)) UI.toast(me().cap >= sim.most(ME) ? 'Your population is at its limit' : 'No room for more people. Build a house.', 'bad'); break;
        case 'loot': if (mineEv) { lastAlert = { x: ev.x, y: ev.y }; UI.toast(ev.text, 'gold'); } break;
        case 'capture': if (mineEv || ev.from === ME) { lastAlert = { x: ev.x, y: ev.y }; UI.toast(mineEv ? 'The hearth shrine is yours. Gold will follow.' : ev.p >= 0 ? names(ev.p) + ' has taken your shrine' : 'You have lost a shrine', mineEv ? 'gold' : 'bad'); } break;
        case 'level': if (mineEv) { lastAlert = { x: ev.x, y: ev.y }; const S = Object.values(D.SPELLS).find(q => q.lv === ev.lv); UI.toast(`Your Captain is now level ${ev.lv}${S ? '. ' + S.n + ' learned.' : ''}`, 'gold'); } break;
        case 'herodown': if (mineEv) { lastAlert = { x: ev.x, y: ev.y }; UI.toast(sim.mission && !own(['tc']) ? 'Your Captain has fallen' : `Your Captain has fallen. Back in ${Math.round((me().heroAt - sim.tick) * dt())} seconds.`, 'bad'); } break;
        case 'heroback': if (mineEv) { lastAlert = { x: ev.x, y: ev.y }; UI.toast('Your Captain has returned', 'good'); } break;
        case 'bell': if (mineEv) UI.toast(ev.on ? 'The bell rings. Villagers run for shelter.' : 'All clear. Everyone back to work.', ev.on ? 'bad' : 'good'); break;
        case 'farmdry': if (mineEv && once('farm', 12)) UI.toast('A farm lies bare. Replanting takes 60 wood.', 'bad'); break;
      }
    },
    land: () => form.map, open: openDialog, close: closeDialog, get dialog() { return dialogKind; }, icon: ic,
    broken(saved) { openDialog('confirm', `<h2>Something went wrong</h2><p>The game has stopped working, and we are sorry. ${saved ? 'Your town was saved less than two minutes ago. Load the page again and choose Continue.' : 'Loading the page again should put it right.'}</p><button type="button" class="big" data-first data-a="reload">Load the page again</button>`, 'narrow'); },
    showMenu() { document.body.classList.add('title'); setup(false, true); closeDialog(); hideTip(); savedButton(); const cp = G().progress ? G().progress() : { done: 0 }, cn = CAMPAIGN.MISSIONS; $('#t-camp small').textContent = cp.done >= cn.length ? 'All six missions won' : cp.done ? `Next: ${cn[cp.done].n}` : 'Six missions with your Captain'; $('#hud').inert = true; },
    hideMenu() { document.body.classList.remove('title'); $('#hud').inert = false; if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); },
    over(s) {
      if (ended || G().demo) return; ended = true; if (s) sim = s; if (sim.mission) { talk = []; $('#talk').hidden = true; missionOver(); return; } const win = sim.over && sim.over.winner === ME, wd = sim.over && sim.over.why === 'wonder';
      const row = p => { const t = p.stats, g = D.RES.reduce((a, r) => a + (t.gathered[r] || 0), 0); return `<tr class="${sim.over && sim.over.winner === p.i ? 'win' : ''}"><th scope="row"><i class="dot" style="background:${p.color}"></i>${esc(p.i !== ME ? names(p.i) : 'You')}</th><td>${p.raid ? '' : D.AGES[p.age].replace(' Age', '')}</td><td>${p.raid ? '' : Math.round(g)}</td><td>${t.trained}</td><td>${t.kills}</td><td>${t.lost}</td><td>${t.razed}</td></tr>`; };
      openDialog('over', `<h1 class="${win ? 'won' : 'lost'}">${win ? 'Victory' : 'Defeat'}</h1><p class="lead">${win ? (sim.over.why === 'fair' ? 'The whole world came to your Fair, and nobody wants to fight any more.' : wd ? 'Your Wonder stood its ground.' : sim.over.why === 'stand' ? `You held the line through ${sim.wave ? sim.wave.total : 12} waves.` : 'No rival banner is left on the field.') : sim.wave ? (sim.wave.n ? `The raiders broke through on wave ${sim.wave.n}.` : 'Your town fell before the first wave.') : (sim.over.why === 'fair' ? 'A rival’s World’s Fair has won over the world.' : wd ? 'A rival held their Wonder to the end.' : 'Your hearth has gone cold.')} ${time(sim.tick * dt())} played.</p>
        <div class="tbl"><table><thead><tr><th scope="col">Player</th><th scope="col">Age</th><th scope="col">Gathered</th><th scope="col">Trained</th><th scope="col">Kills</th><th scope="col">Lost</th><th scope="col">Razed</th></tr></thead><tbody>${people().map(row).join('')}</tbody></table></div>${timeline()}
        <div class="col"><button type="button" class="big" data-first data-a="again">Play again</button>${told() ? '<div class="two"><button type="button" data-a="book">The story of your town</button><button type="button" data-a="film">Watch it grow</button></div>' : ''}<div class="two"><button type="button" data-a="look">Look at the map</button><button type="button" data-a="doquit">Back to title</button></div></div>`, 'wide end');
    },
    key(e) {
      const t = e.target, tag = t && t.tagName, k = e.key;
      if (['tale', 'voyage'].includes(dialogKind) && /^[1-9]$/.test(k)) { const b = $('#dialog').querySelectorAll('.ans button')[k - 1]; if (b && !b.disabled) b.click(); return true; }
      if (dialogKind) { if (k === 'Escape' || (dialogKind === 'council' && tag !== 'INPUT' && e.shiftKey && k.toLowerCase() === 'n')) { leave(); return true; } if ((dialogKind === 'tree' && (k === 'k' || k === 'K')) || (dialogKind === 'realm' && (k === 'n' || k === 'N'))) { resume(); return true; } return false; }
      if (document.body.classList.contains('title') || !sim || G().demo) return false;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return false;
      if (tag === 'BUTTON' && (k === ' ' || k === 'Enter')) return false;
      if (e.altKey || e.metaKey || e.ctrlKey) return false;
      if (k === 'Escape') {
        if (V().mode) { setMode(null); refresh(); } else if (page !== 'orders') { page = 'orders'; refresh(); } else if ((V().sel || []).length && V().select) { V().select([]); refresh(); } else pauseMenu();
        return true;
      }
      if (e.repeat && !'.,+=-_'.includes(k)) return false;
      const low = k.length === 1 ? k.toLowerCase() : k;
      if ((e.code === 'KeyR' || low === 'r') && turnPlan()) return true;
      switch (low) {
        case '.': case '>': cycle('v', e.shiftKey); return true;
        case ',': case '<': cycle('s', e.shiftKey); return true;
        case 'h': cycle('h'); return true;
        case '?': case '/': case 'F1': guide(); return true;
        case 'k': if (!PC()) return false; tree(); return true;
        case 'n': if (!PC()) return false; if (e.shiftKey && canMeet()) councilRoom(); else realm(); return true;
        case 'j': if (!told()) return false; book(); return true;
        case 'l': if (!VG()) return false; chartRoom(); return true;
        case 'Enter': if (!NT()) return false; talkBox(); return true;
        case 'p': if (G().pause) G().pause(!G().paused, true); drawTop(); return true;
        case 'y': { const h = hero(); pickHero(h && (V().sel || []).length === 1 && V().sel[0] === h.id); return true; }
        case 'u': case 'i': case 'o': if (!D.SPELLS) return false; cast(Object.keys(D.SPELLS)['uio'.indexOf(low)]); return true;
        case '+': case '=': V().zoom(1.25); return true;
        case '-': case '_': V().zoom(.8); return true;
        case 'm': toggleSound('sfx'); if (prefs.sfxOn !== prefs.musicOn) toggleSound('music'); return true;
        case ' ': { const a = lastAlert || me().alert; if (a && V().centerOn) V().centerOn(a.x, a.y); return true; }
        case 'Delete': del(selEnts().filter(x => x.k !== 'r' && x.p === ME).map(x => x.id)); return true;
      }
      const pos = /^Key[A-Z]$/.test(e.code || '') ? e.code[3] : k.toUpperCase(), i = pos.length === 1 ? KEYS.indexOf(pos) : -1;
      if (i >= 0 && selEnts().length && cmds[i]) return run(i, e.shiftKey);
      if (pos === 'G') { bell(); return true; }
      return false;
    },
  };
  window.UI = UI;
})();
