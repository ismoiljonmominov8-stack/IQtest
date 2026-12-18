/* Genius Games mind game: "Farqini top" / "Найди отличия" (spot the difference).
   Two generated SVG scenes; the second one has N differences. Tap where they differ on either picture.
   Scenes are built from drawn objects placed on one of six backgrounds; differences are made by changing
   objects (colour, removed, extra, mirrored, moved, size, one more/less window/apple/stripe). */
(function () {
  'use strict';
  var MG = window.MG = window.MG || {};
  var ID = 'spot', VW = 300, VH = 200;

  var L = {
    uz: { lv: 'Bosqich', found: 'Topildi', time: 'Vaqt', hint: 'Yordam', restart: 'Yangi rasm',
      next: 'Keyingi bosqich', again: 'Qayta', win: 'Barcha farqlar topildi!', pic1: 'Birinchi rasm', pic2: 'Ikkinchi rasm',
      tip: function (n) { return 'Rasmlar orasida ' + n + ' ta farq bor. Farqni istalgan rasmda bosing.'; },
      diffs: function (n) { return n + ' ta farq'; }, pen: 'Jarima', best: 'Eng yaxshi' },
    ru: { lv: 'Уровень', found: 'Найдено', time: 'Время', hint: 'Подсказка', restart: 'Новая картинка',
      next: 'Следующий уровень', again: 'Ещё раз', win: 'Все отличия найдены!', pic1: 'Первая картинка', pic2: 'Вторая картинка',
      tip: function (n) { return 'На картинках ' + n + ' ' + ruPl(n, 'отличие', 'отличия', 'отличий') + '. Нажмите на отличие на любой картинке.'; },
      diffs: function (n) { return n + ' ' + ruPl(n, 'отличие', 'отличия', 'отличий'); }, pen: 'Штраф', best: 'Рекорд' }
  };
  function ruPl(n, a, b, c) { var m = n % 10, h = n % 100; return m === 1 && h !== 11 ? a : (m >= 2 && m <= 4 && (h < 12 || h > 14) ? b : c); }
  function fmt(s) { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + (s % 60 < 10 ? '0' : '') + (s % 60); }
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function diffCount(lv) { return [3, 4, 5, 5, 6, 7, 7, 8, 8][lv - 1] || (lv < 14 ? 8 : 9); }

  /* ---------------- drawn objects (local coords: (0,0) = bottom centre, y goes up negative) ---------------- */
  var HW = [[-15, -25, 10], [15, -25, 10], [0, -25, 10]];
  var APL = [[-8, -43, 9], [8, -36, 9], [-4, -30, 9], [10, -47, 9], [-12, -35, 9]];
  var BOWS = [[3, -15, 9], [-2, -8, 9], [1, -2, 9]];
  var NUTS = [[4, -46, 8], [10, -45, 8], [7, -41, 8]];
  var PICK = [[-25, -11, 10], [-15, -11, 10], [-5, -11, 10], [5, -11, 10], [15, -11, 10], [25, -11, 10]];
  var ROWS = [[0, -9, 14], [0, -21, 14], [0, -33, 14], [0, -45, 14], [0, -57, 14]];
  var T = {
    house: { bb: [-31, -59, 31, 0], sc: [1.05, 1.2],
      pal: { c: ['#fff1d6', '#ffd3df', '#d5ecff', '#dff5cf'], c2: ['#e0533d', '#3f7fd8', '#8a5cd6', '#2fa36b'] },
      ops: [{ k: 'color', key: 'c2', reg: [0, -45, 18] }, { k: 'color', key: 'c', reg: [0, -17, 20] }, { k: 'count', key: 'n', min: 1, max: 3, slots: HW }],
      draw: function (o, nt) {
        var w = nt ? '#ffd86b' : '#9fdcff', s = '<rect x="-24" y="-34" width="48" height="34" fill="' + o.c + '"/>' +
          '<path d="M-31 -32 L0 -59 L31 -32Z" fill="' + o.c2 + '"/><path d="M-31 -32 L31 -32 L28 -30 L-28 -30Z" fill="rgba(0,0,0,.12)"/>' +
          '<rect x="-6" y="-17" width="12" height="17" rx="2" fill="#8a5a33"/><circle cx="3" cy="-8" r="1.3" fill="#ffd23f"/>';
        for (var i = 0; i < o.n; i++) s += '<rect x="' + (HW[i][0] - 5) + '" y="' + (HW[i][1] - 5) + '" width="10" height="10" rx="1.5" fill="' + w + '" stroke="#fff" stroke-width="1.6"/>';
        return s;
      } },
    tower: { bb: [-17, -72, 17, 0], sc: [1, 1.12],
      pal: { c: ['#8fa3cc', '#e8a07a', '#79c2b5', '#b79ad9'] },
      ops: [{ k: 'color', key: 'c', reg: [0, -38, 24] }, { k: 'count', key: 'n', min: 2, max: 5, slots: ROWS }],
      draw: function (o, nt) {
        var w = nt ? '#ffe27a' : '#e6f6ff', s = '<rect x="-16" y="-70" width="32" height="70" rx="2" fill="' + o.c + '"/><rect x="-17" y="-72" width="34" height="5" rx="2" fill="rgba(0,0,0,.18)"/>' +
          '<rect x="-4" y="-9" width="8" height="9" fill="#5b4a6b"/>';
        for (var r = 1; r <= o.n; r++) for (var c = 0; c < 3; c++) if (!(r === 1 && c === 1)) s += '<rect x="' + (-12 + c * 9) + '" y="' + (ROWS[r - 1][1] - 3.5 - 0) + '" width="6" height="7" rx="1" fill="' + w + '"/>';
        return s;
      } },
    tree: { bb: [-21, -57, 21, 0], sc: [1, 1.15], pal: { c: ['#3a9a4f', '#9ccc3c', '#f0a030'] },
      ops: [{ k: 'color', key: 'c', reg: [0, -38, 20] }, { k: 'count', key: 'n', min: 0, max: 4, slots: APL }, { k: 'size' }],
      draw: function (o) {
        var s = '<rect x="-3.5" y="-24" width="7" height="24" rx="2" fill="#8a5a33"/><g fill="' + o.c + '"><circle cx="0" cy="-40" r="17"/><circle cx="-10" cy="-31" r="11"/><circle cx="10" cy="-31" r="11"/></g>';
        for (var i = 0; i < o.n; i++) s += '<circle cx="' + APL[i][0] + '" cy="' + APL[i][1] + '" r="3.4" fill="#e8344a"/>';
        return s;
      } },
    pine: { bb: [-17, -62, 17, 0], sc: [1, 1.15], pal: { c: ['#2f8f5b', '#a3cf3f'] },
      ops: [{ k: 'color', key: 'c', reg: [0, -34, 22] }, { k: 'size' }],
      draw: function (o) {
        return '<rect x="-3" y="-12" width="6" height="12" fill="#7a4e2d"/><g fill="' + o.c + '"><path d="M-17 -10 L0 -36 L17 -10Z"/><path d="M-14 -25 L0 -50 L14 -25Z"/><path d="M-10 -40 L0 -62 L10 -40Z"/></g>';
      } },
    palm: { bb: [-16, -63, 30, 0], sc: [1, 1.1], pal: { c: ['#2fa36b', '#9ccc3c'] }, asym: 1,
      ops: [{ k: 'mirror' }, { k: 'count', key: 'n', min: 0, max: 3, slots: NUTS }, { k: 'color', key: 'c', reg: [7, -52, 18] }],
      draw: function (o) {
        var s = '<path d="M-3 0 Q-2 -30 5 -49 L9 -48 Q4 -30 3 0Z" fill="#b07a45"/><g fill="' + o.c + '">' +
          '<ellipse cx="-3" cy="-50" rx="12" ry="4" transform="rotate(18 -3 -50)"/><ellipse cx="0" cy="-57" rx="11" ry="3.6" transform="rotate(-28 0 -57)"/>' +
          '<ellipse cx="15" cy="-57" rx="11" ry="3.6" transform="rotate(28 15 -57)"/><ellipse cx="18" cy="-48" rx="11" ry="4" transform="rotate(-18 18 -48)"/></g>';
        for (var i = 0; i < o.n; i++) s += '<circle cx="' + NUTS[i][0] + '" cy="' + NUTS[i][1] + '" r="3" fill="#6b4423"/>';
        return s;
      } },
    sun: { bb: [-20, -40, 20, 0], sc: [1, 1.15], pal: { c: ['#ffd23f', '#ff8f3d'] },
      ops: [{ k: 'color', key: 'c', reg: [0, -20, 20] }, { k: 'count', key: 'n', min: 0, max: 1, slots: [[0, -20, 21]] }, { k: 'size' }],
      draw: function (o) {
        var s = '';
        if (o.n) { s += '<g stroke="' + o.c + '" stroke-width="3" stroke-linecap="round">'; for (var i = 0; i < 8; i++) { var an = i * Math.PI / 4, c = Math.cos(an), d = Math.sin(an); s += '<line x1="' + (c * 16).toFixed(1) + '" y1="' + (-20 + d * 16).toFixed(1) + '" x2="' + (c * 19.5).toFixed(1) + '" y2="' + (-20 + d * 19.5).toFixed(1) + '"/>'; } s += '</g>'; }
        return s + '<circle cx="0" cy="-20" r="13" fill="' + o.c + '"/>';
      } },
    moon: { bb: [-10, -28, 14, 0], sc: [1.1, 1.3], pal: { c: ['#fff1a8'] }, asym: 1,
      ops: [{ k: 'mirror' }, { k: 'size' }],
      draw: function () { return '<path d="M4 -27 A13 13 0 1 0 4 -1 A16 16 0 0 1 4 -27Z" fill="#fff1a8"/>'; } },
    cloud: { bb: [-23, -25, 24, 0], sc: [1, 1.2], pal: { c: ['#ffffff'] }, small: 1,
      ops: [{ k: 'remove' }, { k: 'size' }, { k: 'move' }],
      draw: function (o, nt) { return '<g fill="' + (nt ? '#5d64a8' : '#fff') + '"><circle cx="-12" cy="-9" r="9"/><circle cx="0" cy="-14" r="11"/><circle cx="13" cy="-9" r="9"/><rect x="-12" y="-9" width="25" height="9"/></g>'; } },
    bird: { bb: [-11, -16, 16, 0], sc: [1.15, 1.3], pal: { c: ['#3d8bfd', '#ff5c5c', '#ffc93c', '#9b6bff'] }, asym: 1, small: 1, extra: 'sky',
      ops: [{ k: 'color', key: 'c', reg: [2, -8, 12] }, { k: 'mirror' }, { k: 'remove' }],
      draw: function (o) {
        return '<g fill="' + o.c + '"><path d="M-7 -8 L-11 -12 L-11 -4Z"/><ellipse cx="0" cy="-7" rx="8" ry="5.5"/><circle cx="7" cy="-11" r="4.5"/></g>' +
          '<path d="M11 -12.5 L16 -10.5 L11 -9Z" fill="#ff9a1f"/><circle cx="8.3" cy="-12" r="1.1" fill="#1d1846"/><path d="M-4 -8 Q0 -15 5 -8Z" fill="rgba(0,0,0,.2)"/>';
      } },
    car: { bb: [-23, -24, 23, 1], sc: [1, 1.15], pal: { c: ['#e8344a', '#3d8bfd', '#ffc93c', '#2fae66', '#9b6bff'] }, asym: 1,
      ops: [{ k: 'color', key: 'c', reg: [0, -12, 20] }, { k: 'mirror' }, { k: 'move' }, { k: 'remove' }],
      draw: function (o) {
        return '<path d="M-14 -13 L-9 -23 L5 -23 L11 -13Z" fill="' + o.c + '"/><path d="M-11 -14 L-7.5 -21 L-3 -21 L-3 -14Z M-1 -14 L-1 -21 L4 -21 L8 -14Z" fill="#d4f0ff"/>' +
          '<rect x="-22" y="-15" width="44" height="11" rx="4" fill="' + o.c + '"/><circle cx="19.5" cy="-11" r="1.9" fill="#fff3a0"/><rect x="-22" y="-12" width="2.5" height="3" fill="#b3122a"/>' +
          '<circle cx="-12" cy="-4" r="5" fill="#2b2b3a"/><circle cx="-12" cy="-4" r="2" fill="#c9c9d6"/><circle cx="12" cy="-4" r="5" fill="#2b2b3a"/><circle cx="12" cy="-4" r="2" fill="#c9c9d6"/>';
      } },
    flower: { bb: [-9, -28, 9, 0], sc: [1.1, 1.3], pal: { c: ['#ff5c8a', '#9b6bff', '#ff8c1a', '#3d8bfd', '#ffffff'] }, small: 1, extra: 'ground',
      ops: [{ k: 'color', key: 'c', reg: [0, -19, 11] }, { k: 'remove' }, { k: 'size' }],
      draw: function (o) {
        var s = '<path d="M0 0 V-16" stroke="#2f8f4a" stroke-width="2"/><ellipse cx="4" cy="-7" rx="4" ry="2" fill="#3aa35a" transform="rotate(-30 4 -7)"/><g fill="' + o.c + '">';
        for (var i = 0; i < 5; i++) { var an = -Math.PI / 2 + i * 2 * Math.PI / 5; s += '<circle cx="' + (Math.cos(an) * 5).toFixed(1) + '" cy="' + (-20 + Math.sin(an) * 5).toFixed(1) + '" r="4.2"/>'; }
        return s + '</g><circle cx="0" cy="-20" r="3" fill="' + (o.c === '#ff8c1a' ? '#ffe680' : '#ffd23f') + '"/>';
      } },
    fence: { bb: [-29, -22, 29, 0], sc: [1, 1.1], pal: { c: ['#ffffff', '#c98f4e', '#ff8a65', '#7fb3ff'] },
      ops: [{ k: 'color', key: 'c', reg: [0, -11, 26] }, { k: 'count', key: 'n', min: 4, max: 6, slots: PICK }],
      draw: function (o) {
        var end = -25 + 10 * (o.n - 1), s = '<g fill="' + o.c + '" stroke="rgba(0,0,0,.18)" stroke-width=".8"><rect x="-28" y="-15" width="' + (end + 31) + '" height="3"/><rect x="-28" y="-7" width="' + (end + 31) + '" height="3"/>';
        for (var i = 0; i < o.n; i++) { var x = -25 + 10 * i; s += '<path d="M' + (x - 3.5) + ' 0 V-17 L' + x + ' -21.5 L' + (x + 3.5) + ' -17 V0Z"/>'; }
        return s + '</g>';
      } },
    balloon: { bb: [-12, -46, 12, 0], sc: [1.05, 1.2], pal: { c: ['#e8344a', '#3d8bfd', '#ffc93c', '#2fae66', '#ff5cad'] }, small: 1, extra: 'sky',
      ops: [{ k: 'color', key: 'c', reg: [0, -31, 15] }, { k: 'count', key: 'n', min: 0, max: 1, slots: [[0, -31, 15]] }, { k: 'remove' }, { k: 'move' }],
      draw: function (o) {
        return '<path d="M0 -17 Q-4 -10 0 -6 T0 0" stroke="#777" stroke-width="1" fill="none"/><path d="M-2 -16 L2 -16 L0 -18.5Z" fill="' + o.c + '"/>' +
          '<ellipse cx="0" cy="-31" rx="11" ry="14" fill="' + o.c + '"/>' + (o.n ? '<ellipse cx="0" cy="-31" rx="4" ry="13.6" fill="rgba(255,255,255,.75)"/>' : '') +
          '<ellipse cx="-5" cy="-37" rx="2.5" ry="4" fill="rgba(255,255,255,.55)"/>';
      } },
    cat: { bb: [-11, -31, 17, 0], sc: [1.15, 1.3], pal: { c: ['#ff9f43', '#8a8a9c', '#f3e9d8'] }, asym: 1, small: 1, extra: 'ground',
      ops: [{ k: 'color', key: 'c', reg: [1, -15, 14] }, { k: 'mirror' }, { k: 'remove' }],
      draw: function (o) {
        return '<path d="M6 -3 Q17 -4 14 -16" stroke="' + o.c + '" stroke-width="3.4" fill="none" stroke-linecap="round"/><g fill="' + o.c + '" stroke="rgba(0,0,0,.22)" stroke-width=".7">' +
          '<ellipse cx="0" cy="-9" rx="8.5" ry="9"/><path d="M-8.5 -24 L-7.5 -31 L-3 -26.5Z M-0.5 -26.5 L3.5 -31 L4.5 -24Z"/><circle cx="-2" cy="-21" r="6.5"/></g>' +
          '<circle cx="-4.6" cy="-21.5" r="1.2" fill="#1d1846"/><circle cx="0.6" cy="-21.5" r="1.2" fill="#1d1846"/><path d="M-3 -18.6 L-1 -18.6 L-2 -17.4Z" fill="#e86a8a"/>';
      } },
    kite: { bb: [-11, -49, 11, 0], sc: [1, 1.15], pal: { c: ['#ff5cad', '#3d8bfd', '#ffc93c', '#2fae66'] }, small: 1,
      ops: [{ k: 'color', key: 'c', reg: [0, -34, 15] }, { k: 'count', key: 'n', min: 1, max: 3, slots: BOWS }, { k: 'remove' }],
      draw: function (o) {
        var s = '<path d="M0 -20 Q6 -13 0 -8 T0 0" stroke="#666" stroke-width="1.1" fill="none"/>';
        for (var i = 0; i < o.n; i++) { var x = BOWS[i][0], y = BOWS[i][1]; s += '<path d="M' + (x - 3.5) + ' ' + (y - 2.5) + ' L' + (x + 3.5) + ' ' + (y + 2.5) + ' L' + (x + 3.5) + ' ' + (y - 2.5) + ' L' + (x - 3.5) + ' ' + (y + 2.5) + 'Z" fill="#ff5c5c"/>'; }
        return s + '<path d="M0 -49 L10 -34 L0 -20 L-10 -34Z" fill="' + o.c + '"/><path d="M0 -49 V-20 M-10 -34 H10" stroke="rgba(255,255,255,.7)" stroke-width="1.2"/>';
      } },
    bench: { bb: [-21, -21, 21, 0], sc: [1, 1.15], pal: { c: ['#c98f4e', '#3d8bfd', '#e8344a', '#2fae66'] },
      ops: [{ k: 'color', key: 'c', reg: [0, -12, 20] }, { k: 'remove' }],
      draw: function (o) {
        return '<g fill="#4a4a5a"><rect x="-17" y="-10" width="3" height="10"/><rect x="14" y="-10" width="3" height="10"/><rect x="-17" y="-21" width="2.5" height="10"/><rect x="14.5" y="-21" width="2.5" height="10"/></g>' +
          '<g fill="' + o.c + '"><rect x="-20" y="-12" width="40" height="4" rx="1.5"/><rect x="-19" y="-21" width="38" height="3.5" rx="1.5"/><rect x="-19" y="-16.5" width="38" height="3.5" rx="1.5"/></g>';
      } },
    lamp: { bb: [-8, -66, 8, 0], sc: [1, 1.1], pal: { c: ['#3a3a52'], c2: ['#ffe066', '#7fd6ff', '#ff9ad5'] },
      ops: [{ k: 'color', key: 'c2', reg: [0, -57, 13] }, { k: 'remove' }],
      draw: function (o, nt) {
        return (nt ? '<circle cx="0" cy="-57" r="15" fill="' + o.c2 + '" opacity=".25"/>' : '') + '<rect x="-4.5" y="-4" width="9" height="4" rx="1" fill="#3a3a52"/><rect x="-1.6" y="-56" width="3.2" height="53" fill="#3a3a52"/>' +
          '<rect x="-4.5" y="-61" width="9" height="8" rx="1.5" fill="' + o.c2 + '" stroke="#3a3a52" stroke-width="1.2"/><path d="M-7 -60.5 L7 -60.5 L0 -66Z" fill="#3a3a52"/>';
      } },
    star: { bb: [-6, -12, 6, 0], sc: [1.1, 1.4], pal: { c: ['#fff3b0'] }, small: 1, extra: 'sky',
      ops: [{ k: 'remove' }],
      draw: function () { return '<path d="M0 -12 L1.7 -7.7 L6 -6 L1.7 -4.3 L0 0 L-1.7 -4.3 L-6 -6 L-1.7 -7.7Z" fill="#fff3b0"/>'; } },
    umbrella: { bb: [-20, -42, 20, 0], sc: [1, 1.15], pal: { c: ['#e8344a', '#3d8bfd', '#ffc93c', '#2fae66'] },
      ops: [{ k: 'color', key: 'c', reg: [0, -35, 18] }, { k: 'remove' }],
      draw: function (o) {
        return '<path d="M0 0 V-33" stroke="#7a5a3a" stroke-width="2.2"/><path d="M-19 -30 Q0 -52 19 -30Z" fill="' + o.c + '"/><path d="M0 -41 Q4 -37 6 -30 L-6 -30 Q-4 -37 0 -41Z" fill="rgba(255,255,255,.85)"/>';
      } },
    boat: { bb: [-21, -38, 21, 1], sc: [1, 1.15], pal: { c: ['#c9573a', '#3d6fd8', '#2f2f45'], c2: ['#ffffff', '#ffc93c', '#ff5c8a', '#7fe0a0'] }, asym: 1,
      ops: [{ k: 'color', key: 'c2', reg: [8, -22, 15] }, { k: 'mirror' }, { k: 'move' }, { k: 'remove' }],
      draw: function (o) {
        return '<rect x="-1" y="-37" width="2" height="29" fill="#6b4a2a"/><path d="M1.5 -36 L1.5 -10 L17 -10Z" fill="' + o.c2 + '" stroke="rgba(0,0,0,.15)" stroke-width=".8"/>' +
          '<path d="M-20 -8 L20 -8 L14 0 L-14 0Z" fill="' + o.c + '"/>';
      } }
  };

  /* ---------------- backgrounds ---------------- */
  function sky(u, c1, c2) { return '<defs><linearGradient id="' + u + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + c1 + '"/><stop offset="1" stop-color="' + c2 + '"/></linearGradient></defs><rect width="300" height="200" fill="url(#' + u + ')"/>'; }
  var BG = {
    village: { h: 128, zones: { sky: [30, 118], ground: [142, 197] },
      draw: function (u) { return sky(u, '#8fd6ff', '#e2f5ff') + '<path d="M0 132 Q60 100 130 122 T300 112 V200 H0Z" fill="#a8dc80"/><path d="M0 134 Q150 120 300 134 V200 H0Z" fill="#7cc66a"/>'; },
      rec: [['house', 1, 2, 'ground'], ['tree', 2, 3, 'ground'], ['fence', 0, 1, 'ground'], ['car', 0, 1, 'ground'], ['cat', 1, 1, 'ground'], ['flower', 2, 4, 'ground'],
        ['sun', 1, 1, 'sky'], ['cloud', 1, 2, 'sky'], ['kite', 0, 1, 'sky'], ['balloon', 0, 1, 'sky'], ['bird', 1, 2, 'sky']] },
    park: { h: 125, zones: { sky: [30, 116], ground: [140, 197] },
      draw: function (u) { return sky(u, '#9edcff', '#eaf8ff') + '<path d="M0 130 Q150 116 300 130 V200 H0Z" fill="#86cf6a"/><path d="M110 200 Q140 160 205 136 L222 138 Q170 165 160 200Z" fill="#f0dfb3"/>'; },
      rec: [['tree', 2, 3, 'ground'], ['bench', 1, 1, 'ground'], ['lamp', 1, 2, 'ground'], ['cat', 1, 1, 'ground'], ['flower', 2, 4, 'ground'],
        ['sun', 1, 1, 'sky'], ['cloud', 1, 2, 'sky'], ['balloon', 1, 1, 'sky'], ['kite', 0, 1, 'sky'], ['bird', 1, 2, 'sky']] },
    beach: { h: 108, zones: { sky: [30, 100], water: [124, 146], ground: [168, 197] },
      draw: function (u) {
        return sky(u, '#7fd3ff', '#eafaff') + '<rect y="108" width="300" height="46" fill="#38aee0"/><path d="M0 108 H300 V112 H0Z" fill="#2b93c8"/>' +
          '<path d="M20 122 q8 -4 16 0 M120 116 q8 -4 16 0 M220 126 q8 -4 16 0 M70 138 q8 -4 16 0 M180 144 q8 -4 16 0" stroke="#bfeaff" stroke-width="2" fill="none" stroke-linecap="round"/>' +
          '<path d="M0 152 Q150 142 300 154 V200 H0Z" fill="#f6dc8f"/>';
      },
      rec: [['palm', 1, 2, 'ground'], ['umbrella', 1, 2, 'ground'], ['cat', 0, 1, 'ground'], ['boat', 2, 2, 'water'],
        ['sun', 1, 1, 'sky'], ['cloud', 1, 2, 'sky'], ['kite', 1, 1, 'sky'], ['balloon', 0, 1, 'sky'], ['bird', 1, 2, 'sky']] },
    city: { h: 150, zones: { sky: [30, 100], ground: [152, 168], road: [188, 197] },
      draw: function (u) {
        return sky(u, '#a9d8ff', '#ffe6c2') + '<g fill="#cfc8ee"><rect x="8" y="96" width="26" height="60"/><rect x="60" y="84" width="22" height="70"/><rect x="128" y="100" width="30" height="55"/><rect x="200" y="88" width="24" height="66"/><rect x="262" y="102" width="30" height="52"/></g>' +
          '<rect y="150" width="300" height="24" fill="#d9d6e4"/><rect y="172" width="300" height="28" fill="#646a7c"/><path d="M8 186 H28 M58 186 H78 M108 186 H128 M158 186 H178 M208 186 H228 M258 186 H278" stroke="#fff" stroke-width="2"/>';
      },
      rec: [['tower', 2, 3, 'ground'], ['tree', 1, 2, 'ground'], ['lamp', 1, 2, 'ground'], ['bench', 0, 1, 'ground'], ['cat', 0, 1, 'ground'], ['car', 1, 2, 'road'],
        ['sun', 1, 1, 'sky'], ['cloud', 1, 2, 'sky'], ['balloon', 1, 1, 'sky'], ['bird', 1, 2, 'sky']] },
    mountains: { h: 135, zones: { sky: [30, 80], ground: [150, 197] },
      draw: function (u) {
        return sky(u, '#86c8ff', '#e9f6ff') + '<path d="M-10 140 L60 70 L120 140Z" fill="#8b9dc3"/><path d="M60 70 L46 84 L54 82 L60 88 L66 81 L74 84Z" fill="#fff"/>' +
          '<path d="M80 140 L170 58 L260 140Z" fill="#6f84b3"/><path d="M170 58 L152 75 L162 72 L170 79 L178 71 L188 75Z" fill="#fff"/><path d="M200 140 L265 82 L320 140Z" fill="#8b9dc3"/>' +
          '<path d="M0 138 Q150 126 300 140 V200 H0Z" fill="#86c96a"/>';
      },
      rec: [['house', 1, 1, 'ground'], ['pine', 2, 3, 'ground'], ['tree', 0, 1, 'ground'], ['fence', 0, 1, 'ground'], ['cat', 0, 1, 'ground'], ['flower', 2, 3, 'ground'],
        ['sun', 1, 1, 'sky'], ['cloud', 1, 2, 'sky'], ['bird', 1, 2, 'sky'], ['kite', 0, 1, 'sky']] },
    night: { h: 135, night: 1, zones: { sky: [24, 122], ground: [150, 197] },
      draw: function (u) { return sky(u, '#151a4a', '#3d4290') + '<path d="M0 138 Q80 112 170 132 T300 126 V200 H0Z" fill="#26503a"/><path d="M0 142 Q150 130 300 142 V200 H0Z" fill="#2f6044"/>'; },
      rec: [['house', 1, 2, 'ground'], ['tree', 1, 2, 'ground'], ['lamp', 1, 2, 'ground'], ['fence', 0, 1, 'ground'], ['car', 0, 1, 'ground'], ['cat', 1, 1, 'ground'], ['flower', 1, 2, 'ground'],
        ['moon', 1, 1, 'sky'], ['cloud', 1, 1, 'sky'], ['star', 4, 6, 'sky']] }
  };
  var BGK = ['village', 'park', 'beach', 'city', 'mountains', 'night'];

  /* ---------------- geometry ---------------- */
  function wbb(o) { // world bounding box
    var b = T[o.t].bb, s = o.s, x0 = b[0] * s, x1 = b[2] * s;
    if (o.f < 0) { var t = x0; x0 = -x1; x1 = -t; }
    return [o.x + x0, o.y + b[1] * s, o.x + x1, o.y + b[3] * s];
  }
  function hit(p, q, pad) { return p[0] < q[2] + pad && q[0] < p[2] + pad && p[1] < q[3] + pad && q[1] < p[3] + pad; }
  function inside(b) { return b[0] >= 2 && b[2] <= VW - 2 && b[1] >= 2 && b[3] <= VH - 1; }
  function union(p, q) { return [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[2], q[2]), Math.max(p[3], q[3])]; }
  function circ(b, max) { return { x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, r: clamp(Math.max(b[2] - b[0], b[3] - b[1]) / 2 + 2, 14, max || 30) }; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function local(o, p) { return { x: o.x + p[0] * o.s * o.f, y: o.y + p[1] * o.s, r: clamp(p[2] * o.s, 14, 30) }; }

  function generate(level, R) {
    var N = diffCount(level);
    function ri(a, b) { return a + Math.floor(R() * (b - a + 1)); }
    function pick(arr) { return arr[Math.floor(R() * arr.length)]; }
    function mk(t, zone, bg, others) {
      var d = T[t], z = bg.zones[zone];
      for (var tr = 0; tr < 70; tr++) {
        var o = { t: t, s: d.sc[0] + R() * (d.sc[1] - d.sc[0]), f: d.asym && R() < 0.5 ? -1 : 1, x: 10 + R() * (VW - 20), y: z[0] + R() * (z[1] - z[0]) };
        if (zone === 'water' || zone === 'road') o.y = Math.round(o.y);
        var b = wbb(o);
        if (!inside(b) || hit(b, [0, 0, 22, 22], 2)) continue;
        var ok = true;
        for (var i = 0; i < others.length; i++) if (hit(b, others[i].bb, 5)) { ok = false; break; }
        if (!ok) continue;
        for (var k in d.pal) o[k] = pick(d.pal[k]);
        d.ops.forEach(function (op) { if (op.k === 'count') o[op.key] = ri(op.min, op.max); });
        if (t === 'sun') o.n = R() < 0.7 ? 1 : 0;
        o.bb = b; o.zone = zone;
        return o;
      }
      return null;
    }
    for (var attempt = 0; attempt < 80; attempt++) {
      var bgk = BGK[Math.floor(R() * BGK.length)], bg = BG[bgk], objs = [];
      bg.rec.forEach(function (r) {
        var n = ri(r[1], r[2]);
        if (level >= 4 && T[r[0]].small && R() < 0.5) n++;
        for (var i = 0; i < n; i++) { var o = mk(r[0], r[3], bg, objs); if (o) objs.push(o); }
      });
      objs.forEach(function (o, i) { o.id = i; });
      var res = pickDiffs(objs, bg, N, R, mk);
      if (res) {
        var sorter = function (p, q) { return p.y - q.y; };
        return { bg: bgk, a: objs.slice().sort(sorter), b: res.b.sort(sorter), diffs: res.diffs, n: N };
      }
    }
    return null;
  }

  function pickDiffs(objs, bg, N, R, mk) {
    var cands = [];
    function others(o) { return objs.filter(function (q) { return q !== o; }); }
    function free(b, o) { if (!inside(b)) return false; var os = others(o); for (var i = 0; i < os.length; i++) if (hit(b, os[i].bb, 4)) return false; return true; }
    objs.forEach(function (o) {
      var d = T[o.t];
      d.ops.forEach(function (op) {
        var c = null;
        if (op.k === 'color') {
          var pal = d.pal[op.key].filter(function (x) { return x !== o[op.key]; });
          if (!pal.length) return;
          var nc = pal[Math.floor(R() * pal.length)];
          c = { kind: 'color', reg: local(o, op.reg), fx: function (q) { q[op.key] = nc; } };
        } else if (op.k === 'count') {
          var opts = [];
          if (o[op.key] < op.max) opts.push(o[op.key] + 1);
          if (o[op.key] > op.min) opts.push(o[op.key] - 1);
          var nn = opts[Math.floor(R() * opts.length)], slot = op.slots[Math.max(nn, o[op.key]) - 1];
          c = { kind: 'count', reg: local(o, slot), fx: function (q) { q[op.key] = nn; } };
        } else if (op.k === 'remove') {
          c = { kind: 'remove', reg: circ(o.bb), fx: function (q) { q.hide = 1; } };
        } else if (op.k === 'mirror') {
          var m = { t: o.t, x: o.x, y: o.y, s: o.s, f: -o.f }, mb = wbb(m);
          if (!free(mb, o)) return;
          c = { kind: 'mirror', reg: circ(union(o.bb, mb)), nb: mb, fx: function (q) { q.f = -q.f; } };
        } else if (op.k === 'move') {
          var dx = (R() < 0.5 ? -1 : 1) * (24 + R() * 8), mo = { t: o.t, x: o.x + dx, y: o.y, s: o.s, f: o.f }, mvb = wbb(mo);
          if (!free(mvb, o)) { dx = -dx; mo.x = o.x + dx; mvb = wbb(mo); if (!free(mvb, o)) return; }
          c = { kind: 'move', reg: circ(union(o.bb, mvb), 36), nb: mvb, fx: function (q) { q.x += dx; } };
        } else if (op.k === 'size') {
          var bw = o.bb[2] - o.bb[0];
          var fac = bw * 0.7 >= 18 && R() < 0.45 ? 0.7 : 1.38, so = { t: o.t, x: o.x, y: o.y, s: o.s * fac, f: o.f }, sb = wbb(so);
          if (!free(sb, o)) { if (fac > 1 && bw * 0.7 >= 16) { fac = 0.7; so.s = o.s * fac; sb = wbb(so); } else return; }
          if (fac > 1 && Math.max(sb[2] - sb[0], sb[3] - sb[1]) > 66) return;
          c = { kind: 'size', reg: circ(union(o.bb, sb), 34), nb: sb, fx: function (q) { q.s *= fac; } };
        }
        if (c) { c.obj = o; cands.push(c); }
      });
    });
    // extra objects that appear only in the second picture
    var exTypes = Object.keys(T).filter(function (k) { return T[k].extra && bg.rec.some(function (r) { return r[0] === k; }); });
    for (var e = 0; e < 6 && exTypes.length; e++) {
      var tk = exTypes[Math.floor(R() * exTypes.length)], zone = T[tk].extra, eo = mk(tk, zone, bg, objs);
      if (eo) (function (eo) { cands.push({ kind: 'extra', reg: circ(eo.bb), nb: eo.bb, add: eo }); })(eo);
    }
    // shuffle, then pick greedily preferring kinds used least
    for (var i = cands.length - 1; i > 0; i--) { var j = Math.floor(R() * (i + 1)), t = cands[i]; cands[i] = cands[j]; cands[j] = t; }
    var picked = [], used = {}, kinds = {}, newBoxes = [];
    while (picked.length < N) {
      var best = null, bestK = 1e9;
      for (var c = 0; c < cands.length; c++) {
        var cd = cands[c];
        if (cd.obj && used[cd.obj.id]) continue;
        var kc = kinds[cd.kind] || 0;
        if (kc >= bestK || kc >= Math.ceil(N / 2)) continue;
        var ok = picked.every(function (p) { return Math.hypot(p.reg.x - cd.reg.x, p.reg.y - cd.reg.y) >= p.reg.r + cd.reg.r + 4; });
        if (ok && cd.nb) ok = newBoxes.every(function (b) { return !hit(b, cd.nb, 3); });
        if (ok) { best = cd; bestK = kc; if (kc === 0) break; }
      }
      if (!best) return null;
      picked.push(best); kinds[best.kind] = (kinds[best.kind] || 0) + 1;
      if (best.obj) used[best.obj.id] = 1;
      if (best.nb) newBoxes.push(best.nb);
      cands.splice(cands.indexOf(best), 1);
    }
    var b = objs.map(function (o) { var q = {}; for (var k in o) q[k] = o[k]; return q; });
    picked.forEach(function (p) {
      if (p.add) { var q = {}; for (var k in p.add) q[k] = p.add[k]; q.id = 1000 + b.length; b.push(q); p.added = q; }
      else p.fx(b[p.obj.id]);
    });
    var diffs = picked.map(function (p) { return { x: +p.reg.x.toFixed(1), y: +p.reg.y.toFixed(1), r: +p.reg.r.toFixed(1), kind: p.kind, type: (p.obj || p.add).t }; });
    return { b: b, diffs: diffs };
  }

  function drawScene(sc, objs, uid) {
    var bg = BG[sc.bg], nt = !!bg.night, s = bg.draw(uid);
    objs.forEach(function (o) {
      if (o.hide) return;
      s += '<g transform="translate(' + o.x.toFixed(1) + ' ' + o.y.toFixed(1) + ') scale(' + (o.s * o.f).toFixed(3) + ' ' + o.s.toFixed(3) + ')">' + T[o.t].draw(o, nt) + '</g>';
    });
    return s;
  }

  /* ---------------- styles ---------------- */
  var CSS = [
    '.mg-spot{position:relative;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;color:var(--ink)}',
    '.mg-spot .sp-hud{display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:center;margin:0 auto 10px}',
    '.mg-spot .sp-badge{background:linear-gradient(135deg,#9b7dff,#6a46f0);color:#fff;font-weight:900;font-size:14px;border-radius:999px;padding:7px 14px;box-shadow:0 4px 12px rgba(106,70,240,.28)}',
    '.mg-spot .sp-chip{background:var(--card);border:1px solid var(--line);border-radius:999px;padding:6px 12px;font-weight:800;font-size:14px;color:var(--muted);white-space:nowrap;font-variant-numeric:tabular-nums}',
    '.mg-spot .sp-chip b{color:var(--ink);font-weight:900}',
    '.mg-spot .sp-chip.pen{animation:mgsp-pen .6s}',
    '@keyframes mgsp-pen{0%,100%{background:var(--card)}30%{background:#ffd6dc;color:#c0283a}}',
    '.mg-spot .sp-tip{text-align:center;color:var(--muted);font-size:13.5px;font-weight:700;margin:-2px 8px 10px;line-height:1.35}',
    '.mg-spot .sp-pics{display:flex;flex-direction:column;gap:10px;width:min(100%,430px);margin:0 auto}',
    '.mg-spot.wide .sp-pics{flex-direction:row;width:100%;max-width:900px}',
    '.mg-spot.wide .sp-pic{flex:1 1 0}',
    '.mg-spot .sp-pic{position:relative;border-radius:18px;overflow:hidden;background:var(--card);border:3px solid var(--card);box-shadow:var(--shadow);touch-action:manipulation}',
    '.mg-spot .sp-pic svg{display:block;width:100%;height:auto;cursor:pointer}',
    '.mg-spot .sp-no{position:absolute;top:7px;left:7px;width:24px;height:24px;border-radius:50%;background:rgba(29,24,70,.62);color:#fff;font-weight:900;font-size:13px;display:grid;place-items:center;pointer-events:none}',
    '.mg-spot .sp-pic.shake{animation:mgsp-shake .36s}',
    '@keyframes mgsp-shake{0%,100%{transform:none}20%{transform:translateX(-6px)}40%{transform:translateX(5px)}60%{transform:translateX(-4px)}80%{transform:translateX(3px)}}',
    '.mg-spot .sp-mk{transform-box:fill-box;transform-origin:center;animation:mgsp-pop .32s cubic-bezier(.3,1.6,.5,1)}',
    '@keyframes mgsp-pop{0%{transform:scale(.2);opacity:0}100%{transform:scale(1);opacity:1}}',
    '.mg-spot .sp-hint{animation:mgsp-blink .5s ease-in-out infinite alternate}',
    '@keyframes mgsp-blink{from{opacity:1}to{opacity:.35}}',
    '.mg-spot .sp-pen{position:absolute;transform:translate(-50%,-50%);background:#e8344a;color:#fff;font-weight:900;font-size:13px;border-radius:999px;padding:3px 9px;pointer-events:none;animation:mgsp-up .9s forwards;box-shadow:0 3px 10px rgba(232,52,74,.35)}',
    '@keyframes mgsp-up{0%{opacity:0;margin-top:4px}15%{opacity:1}100%{opacity:0;margin-top:-30px}}',
    '.mg-spot .sp-row{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:12px}',
    '.mg-spot .sp-btn{font:inherit;font-weight:900;font-size:15px;border:1px solid var(--line);border-radius:14px;padding:10px 16px;min-height:44px;background:var(--card);color:var(--ink);cursor:pointer;display:inline-flex;align-items:center;gap:7px;box-shadow:var(--shadow);touch-action:manipulation}',
    '.mg-spot .sp-btn small{font-weight:800;color:var(--muted);font-size:12.5px}',
    '.mg-spot .sp-btn:disabled{opacity:.45;cursor:default}',
    '.mg-spot .sp-btn.pri{background:var(--accent);color:var(--accent-ink);border-color:transparent}',
    '.mg-spot .sp-btn svg{width:18px;height:18px;flex:none}',
    '.mg-spot .sp-btn:active:not(:disabled){transform:scale(.97)}',
    '.mg-spot .sp-btn:focus-visible,.mg-spot .sp-pic:focus-visible{outline:3px solid #ffb547;outline-offset:2px}',
    '.mg-spot .sp-over{position:absolute;inset:0;z-index:5;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(244,241,252,.72);background:color-mix(in srgb,var(--bg) 72%,transparent);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);border-radius:18px;animation:mgsp-fade .25s}',
    '@keyframes mgsp-fade{from{opacity:0}to{opacity:1}}',
    '.mg-spot .sp-card{background:var(--card);border:1px solid var(--line);border-radius:24px;box-shadow:var(--shadow);padding:20px 18px 18px;text-align:center;width:min(100%,320px);animation:mgsp-pop .35s cubic-bezier(.3,1.5,.5,1)}',
    '.mg-spot .sp-card h3{margin:6px 0 4px;font-size:21px;font-weight:900;line-height:1.2}',
    '.mg-spot .sp-card p{margin:0 0 4px;color:var(--muted);font-weight:800;font-size:15px}',
    '.mg-spot .sp-stars{display:flex;justify-content:center;gap:6px}',
    '.mg-spot .sp-stars svg{width:34px;height:34px}',
    '.mg-spot .sp-card .sp-row{margin-top:14px}',
    '.mg-spot .sp-card .sp-btn{flex:1 1 auto;justify-content:center}',
    '@media(prefers-reduced-motion:reduce){.mg-spot .sp-pic.shake,.mg-spot .sp-mk,.mg-spot .sp-hint,.mg-spot .sp-card,.mg-spot .sp-over{animation:none}}'
  ].join('\n');

  var IC = {
    hint: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/></svg>',
    restart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4h4"/></svg>',
    next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>'
  };
  function stars(n) {
    var s = '';
    for (var i = 0; i < 3; i++) s += '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17l-5.9 3.3 1.3-6.5L2.5 9.3l6.6-.8z" fill="' + (i < n ? '#ffc23d' : 'var(--card2)') + '" stroke="' + (i < n ? '#f0a020' : 'var(--line)') + '" stroke-width="1.2" stroke-linejoin="round"/></svg>';
    return '<div class="sp-stars" aria-label="' + n + '/3">' + s + '</div>';
  }

  var mountN = 0;
  MG[ID] = {
    mount: function (root, ctx) {
      if (!document.getElementById('mg-css-' + ID)) { var st = document.createElement('style'); st.id = 'mg-css-' + ID; st.textContent = CSS; document.head.appendChild(st); }
      var lang = ctx.lang === 'ru' ? 'ru' : 'uz', W = L[lang], uid = 'mgsp' + (++mountN);
      root.classList.add('mg-' + ID);
      var timeouts = [], clock = 0, ro = null, dead = false;
      var gating = false;
      // every round after the first costs energy: ask the app first, start only if it says yes
      function gate(btn, fn) {
        if (gating || dead) return;
        gating = true; if (btn) btn.disabled = true;
        var p;
        try { p = Promise.resolve(ctx.beforeRound ? ctx.beforeRound() : true); } catch (e) { p = Promise.resolve(false); }
        p.then(function (ok) { return ok; }, function () { return false; }).then(function (ok) {
          gating = false; if (dead) return;
          if (btn) btn.disabled = false;
          if (ok) fn();
        });
      }
      function later(fn, ms) { var id = setTimeout(function () { var i = timeouts.indexOf(id); if (i >= 0) timeouts.splice(i, 1); if (!dead) fn(); }, ms); timeouts.push(id); return id; }
      var best = ctx.best && typeof ctx.best === 'object' ? JSON.parse(JSON.stringify(ctx.best)) : {};
      if (!best.t) best.t = {};
      var level = Math.max(1, ctx.level | 0 || 1), sc = null, found = [], t0 = 0, pen = 0, lastPen = 0, hintUsed = false, over = false, endTime = 0, hintIdx = -1;

      root.innerHTML = '<div class="sp-hud"><span class="sp-badge"></span><span class="sp-chip">' + W.found + ': <b class="sp-f">0</b> / <b class="sp-n">0</b></span><span class="sp-chip sp-tc">' + W.time + ': <b class="sp-t">0:00</b></span></div>' +
        '<div class="sp-tip"></div><div class="sp-pics"><div class="sp-pic" data-p="0"><span class="sp-no">1</span></div><div class="sp-pic" data-p="1"><span class="sp-no">2</span></div></div>' +
        '<div class="sp-row"><button class="sp-btn sp-h" type="button">' + IC.hint + W.hint + ' <small>+10 s</small></button><button class="sp-btn sp-r" type="button">' + IC.restart + W.restart + '</button></div>';
      var q = function (s) { return root.querySelector(s); };
      var elBadge = q('.sp-badge'), elF = q('.sp-f'), elN = q('.sp-n'), elT = q('.sp-t'), elTc = q('.sp-tc'), elTip = q('.sp-tip'), btnH = q('.sp-h'), btnR = q('.sp-r');
      var pics = [].slice.call(root.querySelectorAll('.sp-pic'));

      function elapsed() { return over ? endTime : (Date.now() - t0) / 1000 + pen; }
      function tick() { elT.textContent = fmt(elapsed()); }
      function rng() { return ctx.seed != null && isFinite(ctx.seed) ? mulberry32(((ctx.seed | 0) ^ Math.imul(level, 2654435761)) >>> 0) : Math.random; }

      function newRound() {
        var ov = q('.sp-over'); if (ov) ov.remove();
        sc = generate(level, rng());
        found = []; pen = 0; lastPen = 0; hintUsed = false; over = false; hintIdx = -1; t0 = Date.now();
        elBadge.textContent = W.lv + ' ' + level; elN.textContent = sc.n; elF.textContent = 0;
        elTip.textContent = W.tip(sc.n);
        btnH.disabled = false;
        [sc.a, sc.b].forEach(function (objs, i) {
          var old = pics[i].querySelector('svg'); if (old) old.remove();
          pics[i].insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 300 200" role="img" aria-label="' + (i ? W.pic2 : W.pic1) + '">' + drawScene(sc, objs, uid + 'g' + i) + '<g class="sp-marks"></g></svg>');
        });
        clearInterval(clock); clock = setInterval(tick, 250); tick();
      }

      function mark(k, cls, color) {
        var d = sc.diffs[k];
        pics.forEach(function (p) {
          p.querySelector('.sp-marks').insertAdjacentHTML('beforeend', '<g class="' + cls + '" data-k="' + k + '"><circle cx="' + d.x + '" cy="' + d.y + '" r="' + d.r + '" fill="none" stroke="#fff" stroke-width="6" opacity=".85"' + (cls === 'sp-hint' ? ' stroke-dasharray="7 5"' : '') + '/><circle cx="' + d.x + '" cy="' + d.y + '" r="' + d.r + '" fill="none" stroke="' + color + '" stroke-width="3.4"' + (cls === 'sp-hint' ? ' stroke-dasharray="7 5"' : '') + '/></g>');
        });
      }
      function clearHint() { [].forEach.call(root.querySelectorAll('.sp-hint'), function (g) { g.remove(); }); hintIdx = -1; }

      function onTap(e) {
        if (over || !sc) return;
        var pic = e.currentTarget, svg = pic.querySelector('svg'); if (!svg) return;
        var r = svg.getBoundingClientRect(); if (!r.width) return;
        var x = (e.clientX - r.left) / r.width * VW, y = (e.clientY - r.top) / r.height * VH;
        var k = -1, bd = 1e9;
        sc.diffs.forEach(function (d, i) { var dd = Math.hypot(d.x - x, d.y - y); if (dd <= d.r + 7 && dd - d.r < bd && found.indexOf(i) < 0) { bd = dd - d.r; k = i; } });
        if (k >= 0) {
          found.push(k); if (hintIdx === k) clearHint();
          mark(k, 'sp-mk', '#ff2d55');
          elF.textContent = found.length;
          ctx.haptic('light'); ctx.sound('tap');
          if (found.length === sc.n) win();
          return;
        }
        var onFound = sc.diffs.some(function (d, i) { return found.indexOf(i) >= 0 && Math.hypot(d.x - x, d.y - y) <= d.r + 7; });
        if (onFound) return;
        var now = Date.now();
        if (now - lastPen < 700) return;
        lastPen = now; pen += 3;
        pics.forEach(function (p) { p.classList.remove('shake'); void p.offsetWidth; p.classList.add('shake'); });
        later(function () { pics.forEach(function (p) { p.classList.remove('shake'); }); }, 400);
        elTc.classList.remove('pen'); void elTc.offsetWidth; elTc.classList.add('pen');
        var pr = pic.getBoundingClientRect(), fl = document.createElement('span');
        fl.className = 'sp-pen'; fl.textContent = '+3 s';
        fl.style.left = (e.clientX - pr.left) + 'px'; fl.style.top = (e.clientY - pr.top) + 'px';
        pic.appendChild(fl); later(function () { fl.remove(); }, 950);
        ctx.haptic('error'); ctx.sound('bad'); tick();
      }
      pics.forEach(function (p) { p.addEventListener('click', onTap); });

      btnH.addEventListener('click', function () {
        if (over || hintUsed || !sc) return;
        var left = []; sc.diffs.forEach(function (d, i) { if (found.indexOf(i) < 0) left.push(i); });
        if (!left.length) return;
        hintUsed = true; btnH.disabled = true; pen += 10; tick();
        hintIdx = left[Math.floor(Math.random() * left.length)];
        mark(hintIdx, 'sp-hint', '#ffb020');
        ctx.haptic('light');
        later(clearHint, 2200);
      });
      btnR.addEventListener('click', function () { ctx.haptic('light'); gate(btnR, newRound); });

      function win() {
        over = true; endTime = (Date.now() - t0) / 1000 + pen; clearInterval(clock); clock = 0; tick();
        btnH.disabled = true; clearHint();
        var time = Math.round(endTime), n = sc.n, per = endTime / n;
        var nst = per <= 7 ? 3 : per <= 13 ? 2 : 1;
        var score = Math.max(10, Math.round(n * 120 + level * 40 - time * 4));
        var text = W.diffs(n) + ' · ' + fmt(time);
        var prev = best.t[level], rec = prev == null || time < prev;
        if (rec) best.t[level] = time;
        best.lv = Math.max(best.lv | 0, level + 1);
        try { ctx.save(JSON.parse(JSON.stringify(best))); } catch (e) { /* ignore */ }
        ctx.haptic('success'); ctx.sound('win');
        ctx.done({ win: true, level: level, score: score, time: time, text: text });
        later(function () {
          var ov = document.createElement('div'); ov.className = 'sp-over';
          ov.innerHTML = '<div class="sp-card" role="dialog" aria-live="polite">' + stars(nst) + '<h3>' + W.win + '</h3><p>' + text + '</p>' +
            (prev != null ? '<p style="font-size:13px">' + W.best + ': ' + fmt(Math.min(prev, time)) + '</p>' : '') +
            '<div class="sp-row"><button class="sp-btn sp-again" type="button">' + IC.restart + W.again + '</button><button class="sp-btn pri sp-next" type="button">' + W.next + IC.next + '</button></div></div>';
          root.appendChild(ov);
          var bn = ov.querySelector('.sp-next'), ba = ov.querySelector('.sp-again');
          bn.addEventListener('click', function () { ctx.haptic('light'); gate(bn, function () { level++; newRound(); }); });
          ba.addEventListener('click', function () { ctx.haptic('light'); gate(ba, newRound); });
          var nb = ov.querySelector('.sp-next'); if (nb.focus) try { nb.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
        }, 650);
      }

      function layout() { root.classList.toggle('wide', root.clientWidth > 640); }
      if (window.ResizeObserver) { ro = new ResizeObserver(layout); ro.observe(root); }
      else window.addEventListener('resize', layout);
      layout();

      root.__mg = {
        get level() { return level; }, get total() { return sc ? sc.n : 0; }, get found() { return found.slice(); },
        get diffs() { return sc ? sc.diffs.map(function (d, i) { return { x: d.x, y: d.y, r: d.r, kind: d.kind, type: d.type, found: found.indexOf(i) >= 0 }; }) : []; },
        get bg() { return sc && sc.bg; }, get time() { return elapsed(); }, get over() { return over; }, get hintUsed() { return hintUsed; },
        get running() { return !!clock; }, get gating() { return gating; }, get timers() { return timeouts.length + (clock ? 1 : 0); }
      };
      newRound();

      return {
        destroy: function () {
          dead = true; clearInterval(clock); clock = 0;
          timeouts.forEach(clearTimeout); timeouts = [];
          if (ro) ro.disconnect(); else window.removeEventListener('resize', layout);
          pics.forEach(function (p) { p.removeEventListener('click', onTap); });
          root.innerHTML = ''; root.classList.remove('mg-' + ID, 'wide');
        }
      };
    }
  };
})();
