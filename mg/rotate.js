/* Genius Games — mind game "Burab tikla" / "Поверни кусочки" (rotate the tiles until the picture is upright).
   One self-contained module: registers window.MG.rotate = { mount(root, ctx) }. See mg/CONTRACT. */
(function () {
  'use strict';
  var MG = window.MG = window.MG || {};

  /* ---------- pictures: 8 inline SVG scenes, 300×300 (same code in slide.js and rotate.js) ---------- */
  var PICS = (function () {
    function rng(a) { return function () { a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
    function f1(n) { return Math.round(n * 10) / 10; }
    function lg(id, cols, dir) {
      var d = dir === 'h' ? 'x2="1" y2="0"' : dir === 'd' ? 'x2="1" y2="1"' : 'x2="0" y2="1"';
      return '<linearGradient id="' + id + '" x1="0" y1="0" ' + d + '>' + cols.map(function (c, i) {
        return '<stop offset="' + (cols.length > 1 ? f1(i / (cols.length - 1)) : 0) + '" stop-color="' + c + '"/>';
      }).join('') + '</linearGradient>';
    }
    function rg(id, inner, outer) { return '<radialGradient id="' + id + '"><stop offset="0" stop-color="' + inner + '"/><stop offset="1" stop-color="' + outer + '"/></radialGradient>'; }
    function svg(defs, body) { return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><defs>' + defs + '</defs>' + body + '</svg>'; }
    function cloud(x, y, s, c) {
      return '<g fill="' + (c || '#fff') + '" opacity=".92"><ellipse cx="' + x + '" cy="' + y + '" rx="' + f1(26 * s) + '" ry="' + f1(9 * s) + '"/><circle cx="' + f1(x - 9 * s) + '" cy="' + f1(y - 5 * s) + '" r="' + f1(10 * s) + '"/><circle cx="' + f1(x + 7 * s) + '" cy="' + f1(y - 8 * s) + '" r="' + f1(13 * s) + '"/></g>';
    }
    function bird(x, y, c, s) { s = s || 1; return '<path d="M' + x + ' ' + y + 'q' + f1(4 * s) + ' ' + f1(-5 * s) + ' ' + f1(8 * s) + ' 0q' + f1(4 * s) + ' ' + f1(-5 * s) + ' ' + f1(8 * s) + ' 0" fill="none" stroke="' + (c || '#4b3f6b') + '" stroke-width="1.8" stroke-linecap="round"/>'; }
    function arch(x, y, w, h, c) { var r = w / 2; return '<path d="M' + x + ' ' + (y + h) + 'V' + f1(y + r) + 'Q' + x + ' ' + y + ' ' + f1(x + r) + ' ' + y + 'Q' + f1(x + w) + ' ' + y + ' ' + f1(x + w) + ' ' + f1(y + r) + 'V' + (y + h) + 'Z" fill="' + c + '"/>'; }
    function pointed(x, y, w, h, c) { return '<path d="M' + x + ' ' + (y + h) + 'V' + f1(y + w * .7) + 'Q' + x + ' ' + f1(y + w * .15) + ' ' + f1(x + w / 2) + ' ' + y + 'Q' + f1(x + w) + ' ' + f1(y + w * .15) + ' ' + f1(x + w) + ' ' + f1(y + w * .7) + 'V' + (y + h) + 'Z" fill="' + c + '"/>'; }

    /* 1. Registan-like madrasa with blue domes */
    function registan() {
      var r = rng(11), s = '', i, j;
      s += '<rect width="300" height="300" fill="url(#sk)"/>';
      s += '<circle cx="252" cy="42" r="30" fill="#fff6c4" opacity=".4"/><circle cx="252" cy="42" r="19" fill="#fff3b0"/>';
      s += cloud(46, 40, 1) + cloud(168, 28, .8) + cloud(120, 70, .55) + cloud(222, 92, .5);
      s += bird(92, 28) + bird(108, 37, 0, .8) + bird(196, 58, 0, .9);
      [[66, 122], [234, 122]].forEach(function (d) {
        var cx = d[0], b = d[1];
        s += '<rect x="' + (cx - 26) + '" y="' + (b - 4) + '" width="52" height="18" fill="#e3b97f"/><rect x="' + (cx - 26) + '" y="' + (b - 1) + '" width="52" height="5" fill="#1d6fb5"/>';
        s += '<path d="M' + (cx - 30) + ' ' + b + 'C' + (cx - 34) + ' ' + (b - 34) + ' ' + (cx - 14) + ' ' + (b - 54) + ' ' + cx + ' ' + (b - 56) + 'C' + (cx + 14) + ' ' + (b - 54) + ' ' + (cx + 34) + ' ' + (b - 34) + ' ' + (cx + 30) + ' ' + b + 'Z" fill="url(#dm)"/>';
        for (i = -3; i <= 3; i++) s += '<path d="M' + (cx + i * 8.5) + ' ' + b + 'Q' + (cx + i * 9.5) + ' ' + (b - 34) + ' ' + cx + ' ' + (b - 56) + '" fill="none" stroke="#0c4f86" stroke-width="1.6" opacity=".7"/>';
        s += '<path d="M' + (cx - 18) + ' ' + (b - 14) + 'Q' + (cx - 16) + ' ' + (b - 40) + ' ' + (cx - 4) + ' ' + (b - 50) + '" fill="none" stroke="#bdf2ff" stroke-width="3" stroke-linecap="round" opacity=".6"/>';
        s += '<path d="M' + cx + ' ' + (b - 56) + 'V' + (b - 68) + '" stroke="#e8b84a" stroke-width="2.4"/><circle cx="' + cx + '" cy="' + (b - 70) + '" r="3" fill="#f5c542"/>';
      });
      s += '<rect x="34" y="132" width="232" height="128" fill="#ecca92"/><rect x="34" y="132" width="232" height="10" fill="url(#tl)"/>';
      for (i = 38; i < 264; i += 8) s += '<path d="M' + i + ' 137l3 -3l3 3l-3 3z" fill="#fff" opacity=".85"/>';
      [40, 204].forEach(function (x0) {
        for (j = 0; j < 2; j++) for (i = 0; i < 2; i++) {
          var x = x0 + i * 29, y = 150 + j * 52;
          s += '<rect x="' + x + '" y="' + y + '" width="25" height="44" rx="2" fill="#d6a462"/>';
          s += pointed(x + 3, y + 4, 19, 38, '#1a62a8') + pointed(x + 6, y + 9, 13, 33, '#3aa6dc');
          s += '<rect x="' + (x + 9) + '" y="' + (y + 24) + '" width="7" height="18" rx="3" fill="#0f3f70"/>';
        }
      });
      s += '<g fill="#1d6fb5">';
      for (i = 40; i < 262; i += 12) s += '<rect x="' + i + '" y="246" width="7" height="7" transform="rotate(45 ' + (i + 3.5) + ' 249.5)"/>';
      s += '</g>';
      [[14, 74], [264, 74]].forEach(function (m) {
        var x = m[0], y = m[1];
        s += '<rect x="' + x + '" y="' + y + '" width="22" height="' + (260 - y) + '" fill="#e2b678"/>';
        for (j = y + 16; j < 250; j += 22) {
          s += '<rect x="' + x + '" y="' + j + '" width="22" height="7" fill="url(#tl)"/>';
          for (i = 0; i < 3; i++) s += '<circle cx="' + (x + 4 + i * 7) + '" cy="' + (j + 3.5) + '" r="1.6" fill="#ffe9a8"/>';
        }
        s += '<rect x="' + (x - 3) + '" y="' + (y - 8) + '" width="28" height="9" rx="2" fill="#c98f4e"/><path d="M' + (x - 2) + ' ' + (y - 8) + 'Q' + (x + 11) + ' ' + (y - 26) + ' ' + (x + 24) + ' ' + (y - 8) + 'Z" fill="url(#dm)"/>';
        for (i = 0; i < 3; i++) s += '<rect x="' + (x + 3 + i * 7) + '" y="' + (y - 6) + '" width="3" height="5" fill="#6b3e1f"/>';
      });
      s += '<rect x="98" y="86" width="104" height="174" fill="#f3d7a5"/><rect x="104" y="92" width="92" height="168" fill="url(#tl)"/>';
      for (j = 96; j < 256; j += 9) for (i = 107; i < 194; i += 9) if (r() > .25) s += '<circle cx="' + i + '" cy="' + j + '" r="1.3" fill="#c9f1ff" opacity=".8"/>';
      s += '<rect x="112" y="100" width="76" height="160" fill="#f3d7a5"/><rect x="112" y="100" width="76" height="13" fill="#0f4e8a"/>';
      for (i = 116; i < 184; i += 6) s += '<path d="M' + i + ' 110l3 -6l3 6" fill="none" stroke="#fff" stroke-width="1.2"/>';
      s += pointed(120, 122, 60, 138, '#155a9a') + pointed(127, 130, 46, 130, 'url(#tl)');
      for (j = 0; j < 3; j++) for (i = 0; i < 5 - j; i++) s += '<path d="M' + (132 + j * 4 + i * 8) + ' ' + (160 + j * 9) + 'q4 -7 8 0" fill="#bfe8ff" opacity=".75"/>';
      s += '<path d="M138 260V218Q150 202 162 218V260Z" fill="#7a4521"/><path d="M150 210V260" stroke="#4e2a12" stroke-width="2"/><circle cx="146" cy="238" r="1.6" fill="#f5c542"/><circle cx="154" cy="238" r="1.6" fill="#f5c542"/>';
      [[114, 128], [186, 128]].forEach(function (p) { s += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="5" fill="#f5c542"/><circle cx="' + p[0] + '" cy="' + p[1] + '" r="2" fill="#155a9a"/>'; });
      s += '<rect y="258" width="300" height="42" fill="url(#sd)"/>';
      for (j = 266; j < 300; j += 10) s += '<path d="M0 ' + j + 'H300" stroke="#c98f55" stroke-width="1" opacity=".6"/>';
      for (i = -150; i <= 450; i += 30) s += '<path d="M150 258L' + i + ' 300" stroke="#c98f55" stroke-width="1" opacity=".5"/>';
      [[20, 262, 14], [52, 268, 11], [248, 268, 11], [282, 262, 14]].forEach(function (t) { s += '<rect x="' + (t[0] - 2) + '" y="' + t[1] + '" width="4" height="16" fill="#7a4a24"/><circle cx="' + t[0] + '" cy="' + (t[1] - 2) + '" r="' + t[2] + '" fill="#3f9a52"/><circle cx="' + (t[0] - 4) + '" cy="' + (t[1] - 6) + '" r="' + (t[2] * .45) + '" fill="#6cc46e"/>'; });
      for (i = 0; i < 5; i++) { var px = 80 + i * 35 + r() * 10; s += '<circle cx="' + f1(px) + '" cy="282" r="3.2" fill="#7b3fa0"/><rect x="' + f1(px - 3) + '" y="284" width="6" height="10" rx="2" fill="' + ['#e8344a', '#1e88e5', '#f5a623', '#10b981', '#e84f9a'][i] + '"/>'; }
      return svg(lg('sk', ['#79c6f6', '#bfe6ff', '#ffe6c2']) + lg('tl', ['#3cbbe9', '#1462ad']) + lg('dm', ['#7fe0f5', '#1c86c8', '#0d4f8e'], 'h') + lg('sd', ['#f2cf98', '#d9a160']), s);
    }

    /* 2. Samarkand dome at sunset */
    function samarkand() {
      var r = rng(23), s = '', i;
      s += '<rect width="300" height="300" fill="url(#sk)"/>';
      for (i = 0; i < 26; i++) s += '<circle cx="' + f1(r() * 300) + '" cy="' + f1(r() * 80) + '" r="' + f1(.6 + r() * 1.2) + '" fill="#fff" opacity="' + f1(.5 + r() * .5) + '"/>';
      s += '<circle cx="240" cy="190" r="48" fill="#ffe9a8" opacity=".25"/><circle cx="240" cy="190" r="32" fill="#ffe08a"/>';
      [[40, 108, 50], [118, 124, 36], [250, 104, 42], [200, 140, 34], [70, 150, 30]].forEach(function (c) { s += '<rect x="' + (c[0] - c[2]) + '" y="' + c[1] + '" width="' + (c[2] * 2) + '" height="7" rx="3.5" fill="#ffb0c0" opacity=".7"/><rect x="' + (c[0] - c[2] * .6) + '" y="' + (c[1] + 9) + '" width="' + (c[2] * 1.3) + '" height="5" rx="2.5" fill="#ff8fa6" opacity=".6"/>'; });
      s += '<path d="M0 220V200h14v-10l6-8 6 8v10h20v-16q10-14 20 0v16h12v-22h6v22h18V220Z" fill="#7a3a7e"/><path d="M228 220V196h16q8-14 16 0h10v-18h6v18h24V220Z" fill="#7a3a7e"/>';
      s += '<rect x="40" y="104" width="16" height="176" fill="#5a2a62"/><rect x="36" y="98" width="24" height="9" rx="2" fill="#6e3576"/><path d="M38 98q10-18 20 0z" fill="#2a8fb8"/>';
      s += '<rect x="244" y="104" width="16" height="176" fill="#5a2a62"/><rect x="240" y="98" width="24" height="9" rx="2" fill="#6e3576"/><path d="M242 98q10-18 20 0z" fill="#2a8fb8"/>';
      for (i = 120; i < 270; i += 24) s += '<rect x="40" y="' + i + '" width="16" height="4" fill="#2a8fb8"/><rect x="244" y="' + i + '" width="16" height="4" fill="#2a8fb8"/>';
      s += '<rect x="70" y="206" width="160" height="74" fill="#5e2c64"/><rect x="70" y="206" width="160" height="7" fill="#2a8fb8"/>';
      for (i = 0; i < 6; i++) s += pointed(78 + i * 25, 222, 18, 30, '#ffcf6b') + pointed(81 + i * 25, 227, 12, 25, '#ff9f45');
      s += pointed(130, 228, 40, 52, '#3b1640') + pointed(136, 236, 28, 44, '#ffcf6b');
      s += '<rect x="102" y="146" width="96" height="62" fill="#2a8fb8"/><rect x="102" y="154" width="96" height="17" fill="#0e4f7a"/>';
      for (i = 106; i < 194; i += 7) s += '<path d="M' + i + ' 166q2 -' + f1(4 + r() * 5) + ' 4 0" fill="none" stroke="#fff" stroke-width="1.3"/>';
      for (i = 108; i < 196; i += 11) s += '<rect x="' + i + '" y="178" width="6" height="22" rx="3" fill="#0e4f7a"/>';
      s += '<path d="M96 150C88 110 112 62 150 58C188 62 212 110 204 150Z" fill="url(#dm)"/>';
      for (i = -4; i <= 4; i++) s += '<path d="M' + (150 + i * 12.5) + ' 150Q' + (150 + i * 14.5) + ' 88 150 58" fill="none" stroke="#0b5578" stroke-width="2.2" opacity=".75"/>';
      s += '<path d="M112 136Q108 96 136 70" fill="none" stroke="#c4fbff" stroke-width="4" stroke-linecap="round" opacity=".55"/>';
      s += '<path d="M150 58V40" stroke="#f5c542" stroke-width="3"/><circle cx="150" cy="44" r="4" fill="#f5c542"/><path d="M146 32a6 6 0 1 0 8 0a4.5 4.5 0 1 1 -8 0z" fill="#f5c542"/>';
      s += '<path d="M0 272Q80 262 150 270T300 268V300H0Z" fill="#2b1638"/>';
      [[14, 190, 13], [32, 210, 10], [268, 200, 12], [288, 186, 13]].forEach(function (p) { s += '<ellipse cx="' + p[0] + '" cy="' + p[1] + '" rx="' + p[2] + '" ry="' + (290 - p[1]) * .55 + '" fill="#1e2a3a"/><ellipse cx="' + (p[0] - 3) + '" cy="' + (p[1] - 8) + '" rx="' + p[2] * .45 + '" ry="' + (290 - p[1]) * .3 + '" fill="#2f4a4a"/>'; });
      for (i = 0; i < 9; i++) s += '<circle cx="' + (60 + i * 22) + '" cy="' + (284 + (i % 2) * 4) + '" r="2.5" fill="#ffd66b"/><circle cx="' + (60 + i * 22) + '" cy="' + (284 + (i % 2) * 4) + '" r="6" fill="#ffd66b" opacity=".25"/>';
      s += bird(170, 30, '#2b1638') + bird(186, 22, '#2b1638', .8) + bird(90, 46, '#2b1638', .9);
      return svg(lg('sk', ['#2d1f6b', '#8a3f9a', '#ff6f61', '#ffb347', '#ffe08a']) + lg('dm', ['#7ff0ff', '#22a6cf', '#0d5f8c'], 'h'), s);
    }

    /* 3. Mountains with a lake */
    function lake() {
      var r = rng(37), s = '', i;
      s += '<rect width="300" height="300" fill="url(#sk)"/>';
      s += '<circle cx="60" cy="46" r="20" fill="#fff6c4"/><circle cx="60" cy="46" r="30" fill="#fff6c4" opacity=".35"/>';
      s += cloud(150, 34, .9) + cloud(250, 52, .7) + cloud(30, 92, .5) + bird(110, 60, '#3d4f7a') + bird(126, 54, '#3d4f7a', .8);
      s += '<path d="M0 150L40 96L70 120L110 62L150 116L190 76L232 124L268 82L300 112V190H0Z" fill="#8e9fdc"/>';
      s += '<path d="M110 62L96 82L104 80L110 88L117 79L126 84Z M190 76L178 92L186 90L192 97L198 89L205 92Z M268 82L258 96L265 95L270 101L276 94L282 98Z M40 96L32 108L38 107L43 112L48 106Z" fill="#fff"/>';
      s += '<path d="M0 170L30 132L62 156L96 118L138 162L176 128L214 160L250 130L300 166V200H0Z" fill="#5b78c0"/>';
      s += '<path d="M96 118L86 132L93 131L98 137L104 130L110 134Z M176 128L167 140L174 139L179 144L185 138L190 141Z M250 130L241 141L248 140L253 145L258 139Z" fill="#eaf4ff"/>';
      s += '<path d="M0 186Q60 160 120 178T240 172T300 178V200H0Z" fill="#3f8f5a"/>';
      for (i = 0; i < 34; i++) { var x = i * 9 + r() * 5 - 2, h = 14 + r() * 14, y = 192 - r() * 6, c = r() > .5 ? '#1f6b45' : '#2a7d52'; s += '<path d="M' + f1(x) + ' ' + f1(y - h) + 'l' + f1(-h * .32) + ' ' + f1(h) + 'h' + f1(h * .64) + 'z" fill="' + c + '"/><rect x="' + f1(x - 1) + '" y="' + f1(y) + '" width="2" height="3" fill="#5a3a1e"/>'; }
      s += '<rect y="194" width="300" height="60" fill="url(#lk)"/>';
      s += '<path d="M0 196L30 226L62 206L96 236L138 200L176 228L214 202L250 226L300 198Z" fill="#5b78c0" opacity=".35"/>';
      for (i = 0; i < 40; i++) { var wx = r() * 290, wy = 200 + r() * 50; s += '<rect x="' + f1(wx) + '" y="' + f1(wy) + '" width="' + f1(6 + r() * 14) + '" height="1.6" rx=".8" fill="#e8fbff" opacity="' + f1(.4 + r() * .5) + '"/>'; }
      s += '<path d="M188 226h30l-5 7h-20z" fill="#8a4b25"/><path d="M203 226V202l12 22z" fill="#ff6b5a"/><path d="M201 226V208l-9 16z" fill="#fff"/>';
      s += '<path d="M0 252Q70 238 150 250T300 246V300H0Z" fill="url(#gr)"/>';
      [[30, 270, 14], [262, 264, 18], [234, 284, 10]].forEach(function (k) { s += '<ellipse cx="' + k[0] + '" cy="' + k[1] + '" rx="' + k[2] + '" ry="' + k[2] * .6 + '" fill="#8a8fa8"/><ellipse cx="' + (k[0] - 3) + '" cy="' + (k[1] - 3) + '" rx="' + k[2] * .5 + '" ry="' + k[2] * .25 + '" fill="#b8bcd0"/>'; });
      var fc = ['#ff5f7e', '#ffd23f', '#ffffff', '#b77cff', '#ff9a3c'];
      for (i = 0; i < 46; i++) { var fx = r() * 300, fy = 256 + r() * 42; s += '<path d="M' + f1(fx) + ' ' + f1(fy + 6) + 'v-6" stroke="#2f7a32" stroke-width="1.2"/><circle cx="' + f1(fx) + '" cy="' + f1(fy) + '" r="' + f1(2 + r() * 1.6) + '" fill="' + fc[i % 5] + '"/>'; }
      for (i = 0; i < 30; i++) { var gx = r() * 300, gy = 258 + r() * 40; s += '<path d="M' + f1(gx) + ' ' + f1(gy) + 'l2 -7l2 7" fill="none" stroke="#3a8a2e" stroke-width="1.2"/>'; }
      return svg(lg('sk', ['#5fb9f7', '#bfe6ff', '#e9f7ff']) + lg('lk', ['#58c8e8', '#1e7fb8']) + lg('gr', ['#7acb52', '#4c9b38']), s);
    }

    /* 4. Desert with camels */
    function desert() {
      var r = rng(41), s = '', i;
      function camel(x, y, sc, flip, blanket) {
        var g = '<g transform="translate(' + x + ' ' + y + ') scale(' + (flip ? -sc : sc) + ' ' + sc + ')">';
        g += '<g fill="#9a5f2c"><rect x="-20" y="-2" width="5" height="30" rx="2"/><rect x="-11" y="-2" width="5" height="30" rx="2"/><rect x="12" y="-2" width="5" height="30" rx="2"/><rect x="21" y="-2" width="5" height="30" rx="2"/></g>';
        g += '<path d="M-28 4Q-32 -12 -16 -18Q-8 -40 4 -20Q12 -38 22 -18Q34 -14 32 4Z" fill="#c4813f"/>';
        g += '<path d="M28 -8Q40 -16 38 -36L48 -40Q52 -36 50 -32L44 -30Q46 -10 32 4Z" fill="#c4813f"/><circle cx="46" cy="-36" r="1.4" fill="#3a2210"/>';
        g += '<path d="M-28 -4q-8 6 -6 16" fill="none" stroke="#9a5f2c" stroke-width="2.5" stroke-linecap="round"/>';
        g += '<path d="M-10 -22h26v14h-26z" fill="' + blanket + '"/><path d="M-10 -15h26" stroke="#ffe08a" stroke-width="2.4" stroke-dasharray="3 2"/>';
        for (var t = 0; t < 5; t++) g += '<rect x="' + (-9 + t * 6) + '" y="-8" width="2" height="5" fill="#ffe08a"/>';
        return g + '</g>';
      }
      s += '<rect width="300" height="300" fill="url(#sk)"/>';
      s += '<circle cx="230" cy="58" r="38" fill="#fff3c4" opacity=".35"/><circle cx="230" cy="58" r="24" fill="#fff1b0"/>';
      s += cloud(70, 40, .7) + cloud(150, 26, .55) + cloud(118, 104, .6) + cloud(276, 118, .55) + cloud(288, 20, .45) + cloud(18, 64, .45) + bird(176, 98, '#7a4a2a') + bird(192, 92, '#7a4a2a', .8) + bird(120, 64, '#7a4a2a') + bird(136, 58, '#7a4a2a', .8) + bird(60, 80, '#7a4a2a', .7);
      s += '<path d="M0 150Q50 118 110 140T220 128T300 142V300H0Z" fill="#f6c77d"/>';
      s += '<ellipse cx="44" cy="150" rx="26" ry="5" fill="#3cb4d6"/>';
      [[30, 150, -1], [52, 148, 1]].forEach(function (p) { s += '<path d="M' + p[0] + ' ' + p[1] + 'Q' + (p[0] + p[2] * 4) + ' ' + (p[1] - 18) + ' ' + (p[0] + p[2] * 2) + ' ' + (p[1] - 34) + '" fill="none" stroke="#8a5a2c" stroke-width="3"/>'; var tx = p[0] + p[2] * 2, ty = p[1] - 34; s += '<g fill="#2f9a4a"><path d="M' + tx + ' ' + ty + 'q-14 -4 -18 6q8 -6 18 -6z"/><path d="M' + tx + ' ' + ty + 'q14 -4 18 6q-8 -6 -18 -6z"/><path d="M' + tx + ' ' + ty + 'q-8 -12 -18 -10q10 2 18 10z"/><path d="M' + tx + ' ' + ty + 'q8 -12 18 -10q-10 2 -18 10z"/></g>'; });
      s += '<path d="M0 182Q60 150 140 176T300 168V300H0Z" fill="#eeaa58"/>';
      for (i = 0; i < 9; i++) s += '<path d="M' + (150 + i * 16) + ' ' + (180 + i * 2) + 'q10 -4 20 0" fill="none" stroke="#d08b3c" stroke-width="1.5"/>';
      s += '<path d="M110 204L270 190" stroke="#7a4a24" stroke-width="1.2" stroke-dasharray="2 3"/>';
      s += camel(120, 190, .8, false, '#d9483b') + camel(185, 184, .8, false, '#2a7fc0') + camel(248, 178, .72, false, '#10a070');
      s += '<path d="M0 226Q80 196 160 222T300 214V300H0Z" fill="#e39541"/>';
      for (i = 0; i < 14; i++) { var y = 232 + (i % 4) * 8, x = (i * 23) % 290; s += '<path d="M' + x + ' ' + y + 'q12 -5 24 0" fill="none" stroke="#c97a2c" stroke-width="1.5"/>'; }
      s += '<path d="M0 262Q90 236 180 258T300 252V300H0Z" fill="#f3bd6a"/>';
      for (i = 0; i < 18; i++) { var rx = (i * 37) % 300, ry = 266 + (i % 5) * 7; s += '<path d="M' + rx + ' ' + ry + 'q14 -6 28 0" fill="none" stroke="#dba052" stroke-width="1.6"/>'; }
      for (i = 0; i < 12; i++) s += '<ellipse cx="' + (40 + i * 20) + '" cy="' + (290 - i * 2.5) + '" rx="2" ry="1.2" fill="#c9883e"/>';
      [[24, 244], [272, 272], [214, 240]].forEach(function (b) { for (var k = 0; k < 7; k++) s += '<path d="M' + b[0] + ' ' + b[1] + 'l' + f1((k - 3) * 4 + r() * 2) + ' ' + f1(-8 - r() * 8) + '" stroke="#6b7a2a" stroke-width="2" stroke-linecap="round"/>'; s += '<circle cx="' + (b[0] - 6) + '" cy="' + (b[1] - 14) + '" r="2" fill="#8faa3a"/><circle cx="' + (b[0] + 7) + '" cy="' + (b[1] - 12) + '" r="2" fill="#8faa3a"/>'; });
      return svg(lg('sk', ['#58b6ee', '#a9dcf5', '#ffe3a8']), s);
    }

    /* 5. Cotton field */
    function cotton() {
      var r = rng(53), s = '', i, j;
      function boll(x, y, k) { return '<g><path d="M' + f1(x - 7 * k) + ' ' + f1(y + 5 * k) + 'l' + f1(7 * k) + ' ' + f1(-3 * k) + 'l' + f1(7 * k) + ' ' + f1(3 * k) + '" fill="none" stroke="#7a4a24" stroke-width="' + f1(1.6 * k) + '"/><circle cx="' + f1(x - 4 * k) + '" cy="' + y + '" r="' + f1(5 * k) + '" fill="#fff"/><circle cx="' + f1(x + 4 * k) + '" cy="' + y + '" r="' + f1(5 * k) + '" fill="#f4f4f9"/><circle cx="' + x + '" cy="' + f1(y - 4 * k) + '" r="' + f1(5.4 * k) + '" fill="#fff"/><circle cx="' + f1(x + 1 * k) + '" cy="' + f1(y - 1 * k) + '" r="' + f1(1.4 * k) + '" fill="#dfe0ea"/></g>'; }
      s += '<rect width="300" height="300" fill="url(#sk)"/>';
      s += '<circle cx="246" cy="40" r="20" fill="#fff3b0"/><circle cx="246" cy="40" r="30" fill="#fff3b0" opacity=".35"/>';
      s += cloud(60, 34, .9) + cloud(160, 52, .7) + cloud(110, 20, .5) + bird(200, 70, '#3d5a7a') + bird(214, 64, '#3d5a7a', .8);
      s += '<path d="M0 108Q60 86 130 104T300 100V140H0Z" fill="#9fd08a"/>';
      for (i = 0; i < 20; i++) { var px = 4 + i * 11 + r() * 3; if (px > 196 && px < 250) continue; s += '<ellipse cx="' + f1(px) + '" cy="' + f1(104 - r() * 4) + '" rx="3.5" ry="' + f1(14 + r() * 6) + '" fill="' + (i % 2 ? '#2f7d3d' : '#3d9a4a') + '"/>'; }
      s += '<rect x="206" y="92" width="38" height="24" fill="#fff2dc"/><path d="M202 94L225 76L248 94Z" fill="#d9483b"/><rect x="212" y="100" width="9" height="8" fill="#3a9ad9"/><rect x="229" y="100" width="9" height="16" fill="#8a4b25"/>';
      s += '<rect y="116" width="300" height="184" fill="#5e9e47"/>';
      var rows = [122, 132, 144, 158, 175, 195, 220, 252];
      rows.forEach(function (y, n) {
        var k = .45 + n * .2, step = 13 * k + 4;
        s += '<rect x="0" y="' + f1(y - 2 * k) + '" width="300" height="' + f1(9 * k) + '" rx="' + f1(4 * k) + '" fill="' + (n % 2 ? '#3f7f33' : '#356f2b') + '"/>';
        for (j = (n % 2) * step / 2; j < 306; j += step) {
          s += '<circle cx="' + f1(j) + '" cy="' + f1(y) + '" r="' + f1(6 * k) + '" fill="' + (r() > .5 ? '#2e6a28' : '#4b8f3a') + '"/>';
          if (r() > .2) s += boll(f1(j + (r() - .5) * 4 * k), f1(y - 3 * k), k * .85);
        }
      });
      s += '<path d="M14 300Q20 270 40 262M40 262Q50 250 70 252M40 262Q36 248 44 236" fill="none" stroke="#6b4423" stroke-width="3"/>';
      s += boll(44, 234, 2) + boll(72, 250, 1.7) + boll(16, 278, 1.8);
      s += '<path d="M228 300l8 -40h54l8 40z" fill="#b07a3e"/>';
      for (i = 0; i < 4; i++) s += '<path d="M' + (232 - i) + ' ' + (268 + i * 9) + 'H' + (296 + i) + '" stroke="#8a5a2c" stroke-width="2"/>';
      for (i = 0; i < 6; i++) s += '<path d="M' + (244 + i * 8) + ' 260l' + (i - 2.5) + ' 40" stroke="#8a5a2c" stroke-width="1.5"/>';
      for (i = 0; i < 6; i++) s += '<circle cx="' + (240 + i * 9) + '" cy="' + (256 - (i % 2) * 3) + '" r="7" fill="#fff"/>';
      s += '<path d="M186 272q-6 -8 0 -12q6 4 0 12q6 -8 12 -4q-4 8 -12 4" fill="#ffb02e"/><circle cx="186" cy="266" r="1.4" fill="#3a2210"/>';
      return svg(lg('sk', ['#6cc2f6', '#bfe6ff', '#eaf7ff']), s);
    }

    /* 6. Melon and grapes still life */
    function stillLife() {
      var r = rng(67), s = '', i, j;
      s += '<rect width="300" height="300" fill="#f6e3c4"/>';
      for (j = 0; j < 4; j++) for (i = 0; i < 5; i++) {
        var cx = 30 + i * 60 + (j % 2) * 30, cy = 22 + j * 44;
        s += '<g transform="translate(' + cx + ' ' + cy + ')">';
        for (var p = 0; p < 8; p++) s += '<ellipse cx="0" cy="-11" rx="4" ry="8" fill="' + (j % 2 ? '#e8a53a' : '#3f9a7a') + '" transform="rotate(' + p * 45 + ')"/>';
        s += '<circle r="8" fill="' + (j % 2 ? '#2a6fb8' : '#d9483b') + '"/><circle r="3.5" fill="#ffe08a"/></g>';
      }
      s += '<rect y="166" width="300" height="134" fill="#7b3fa0"/>';
      var bands = ['#e8a53a', '#d9483b', '#2a7fc0', '#ffe08a', '#10a070'];
      for (j = 0; j < 6; j++) { var y = 172 + j * 22, d = 'M0 ' + y; for (i = 0; i <= 300; i += 15) d += 'L' + i + ' ' + (y + (i / 15 % 2 ? 8 : 0)); s += '<path d="' + d + '" fill="none" stroke="' + bands[j % 5] + '" stroke-width="6"/>'; }
      s += '<rect y="164" width="300" height="5" fill="#5a2a7a"/>';
      s += '<ellipse cx="118" cy="232" rx="104" ry="34" fill="#16509a"/><ellipse cx="118" cy="230" rx="96" ry="29" fill="#fff"/><ellipse cx="118" cy="230" rx="80" ry="22" fill="none" stroke="#2a7fc0" stroke-width="3" stroke-dasharray="6 4"/>';
      for (i = 0; i < 16; i++) { var a = i / 16 * Math.PI * 2; s += '<circle cx="' + f1(118 + Math.cos(a) * 89) + '" cy="' + f1(230 + Math.sin(a) * 26) + '" r="2" fill="#16509a"/>'; }
      s += '<g transform="rotate(-10 104 196)"><ellipse cx="104" cy="196" rx="70" ry="34" fill="url(#ml)"/>';
      for (i = 0; i < 90; i++) { var mx = r() * 2 - 1, my = r() * 2 - 1; if (mx * mx + my * my > .8) continue; s += '<path d="M' + f1(104 + mx * 70) + ' ' + f1(196 + my * 34) + 'l' + f1(r() * 8 - 4) + ' ' + f1(r() * 6 - 3) + 'l' + f1(r() * 8 - 4) + ' ' + f1(r() * 6 - 3) + '" fill="none" stroke="#b9871f" stroke-width="1.3" opacity=".75"/>'; }
      s += '<path d="M48 188Q52 170 72 166" fill="none" stroke="#fff6c8" stroke-width="5" stroke-linecap="round" opacity=".7"/><path d="M172 194q12 -2 16 -12" fill="none" stroke="#4e7a2a" stroke-width="3"/><path d="M186 184q10 -10 18 -2q-8 6 -18 2z" fill="#4caa3a"/></g>';
      s += '<path d="M112 268Q160 212 212 262Q160 244 112 268Z" fill="#3f9a3a"/><path d="M118 264Q160 220 206 259Q160 244 118 264Z" fill="#fff0b0"/><path d="M124 262Q160 228 200 257Q160 246 124 262Z" fill="#ff9e4a"/>';
      for (i = 0; i < 7; i++) s += '<ellipse cx="' + (140 + i * 7) + '" cy="' + f1(249 - Math.sin(i / 6 * Math.PI) * 6) + '" rx="2" ry="1.1" fill="#fff3c8"/>';
      s += '<path d="M222 110q8 10 0 22" fill="none" stroke="#6b4423" stroke-width="3"/><path d="M224 116q24 -16 40 -4q-14 4 -18 18q-12 -2 -22 -14z" fill="#4caa3a"/><path d="M228 118q14 -4 30 -4" stroke="#2f7a2a" stroke-width="1.2"/>';
      var gr = [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [-1.5, 1], [-.5, 1], [.5, 1], [1.5, 1], [-1, 2], [0, 2], [1, 2], [-.5, 3], [.5, 3], [0, 4]];
      gr.forEach(function (g) { var gx = 220 + g[0] * 13, gy = 140 + g[1] * 12; s += '<circle cx="' + gx + '" cy="' + gy + '" r="8" fill="url(#gp)"/><circle cx="' + (gx - 2.5) + '" cy="' + (gy - 3) + '" r="2" fill="#e5c8ff" opacity=".8"/>'; });
      [[30, 214], [42, 220], [24, 226], [38, 232], [52, 228]].forEach(function (g) { s += '<circle cx="' + g[0] + '" cy="' + g[1] + '" r="7" fill="#a8d64a"/><circle cx="' + (g[0] - 2) + '" cy="' + (g[1] - 2.5) + '" r="1.8" fill="#eaffb8"/>'; });
      s += '<circle cx="262" cy="232" r="28" fill="#d9283b"/><path d="M254 206l3 -8l5 6l5 -6l3 8z" fill="#b01e30"/><path d="M246 222Q252 212 262 210" fill="none" stroke="#ff8a8a" stroke-width="4" stroke-linecap="round"/>';
      s += '<ellipse cx="226" cy="278" rx="24" ry="13" fill="#d99a4a"/><ellipse cx="226" cy="278" rx="14" ry="7" fill="#f3c98a"/>';
      for (i = 0; i < 10; i++) s += '<circle cx="' + f1(220 + r() * 12) + '" cy="' + f1(275 + r() * 6) + '" r="1" fill="#8a5a2c"/>';
      for (i = 0; i < 9; i++) { var a2 = i / 9 * Math.PI * 2; s += '<circle cx="' + f1(226 + Math.cos(a2) * 19) + '" cy="' + f1(278 + Math.sin(a2) * 10) + '" r="1.4" fill="#a8652a"/>'; }
      return svg(lg('ml', ['#ffe680', '#f3b532', '#d98d1a'], 'd') + rg('gp', '#a865e0', '#5b2390'), s);
    }

    /* 7. City night skyline */
    function nightCity() {
      var r = rng(79), s = '', i, j;
      s += '<rect width="300" height="300" fill="url(#sk)"/>';
      for (i = 0; i < 60; i++) s += '<circle cx="' + f1(r() * 300) + '" cy="' + f1(r() * 150) + '" r="' + f1(.5 + r() * 1.3) + '" fill="#fff" opacity="' + f1(.4 + r() * .6) + '"/>';
      [[40, 30], [180, 18], [268, 96], [110, 70]].forEach(function (p) { s += '<path d="M' + p[0] + ' ' + (p[1] - 5) + 'V' + (p[1] + 5) + 'M' + (p[0] - 5) + ' ' + p[1] + 'H' + (p[0] + 5) + '" stroke="#fff6c4" stroke-width="1.4"/>'; });
      s += '<circle cx="64" cy="64" r="34" fill="#fff3c0" opacity=".12"/><path d="M72 40A24 24 0 1 0 72 88A30 30 0 0 1 72 40Z" fill="#fff3c0"/><circle cx="58" cy="58" r="3" fill="#e8dca0"/><circle cx="54" cy="74" r="2" fill="#e8dca0"/>';
      [[150, 50, '#ff7ab8'], [206, 70, '#7ae0ff']].forEach(function (f) { for (var k = 0; k < 12; k++) { var a = k / 12 * Math.PI * 2; s += '<path d="M' + f1(f[0] + Math.cos(a) * 6) + ' ' + f1(f[1] + Math.sin(a) * 6) + 'L' + f1(f[0] + Math.cos(a) * 18) + ' ' + f1(f[1] + Math.sin(a) * 18) + '" stroke="' + f[2] + '" stroke-width="2" stroke-linecap="round"/><circle cx="' + f1(f[0] + Math.cos(a) * 21) + '" cy="' + f1(f[1] + Math.sin(a) * 21) + '" r="1.6" fill="' + f[2] + '"/>'; } });
      s += '<g transform="translate(240 0)"><path d="M-12 232L-3 60h6l9 172z" fill="#3a3577"/><path d="M-2 60V18h4v42z" fill="#d9d6f5"/><circle cx="0" cy="18" r="2.4" fill="#ff4a5a"/>';
      s += '<ellipse cx="0" cy="100" rx="14" ry="8" fill="#5b54a8"/><rect x="-12" y="98" width="24" height="3" fill="#ffd66b"/><ellipse cx="0" cy="138" rx="9" ry="5" fill="#5b54a8"/><rect x="-8" y="137" width="16" height="2" fill="#7ae0ff"/>';
      s += '<path d="M-30 232L-6 170M30 232L6 170" stroke="#3a3577" stroke-width="5"/></g>';
      var x = 0;
      while (x < 300) {
        var w = 18 + r() * 22, h = 50 + r() * 70; s += '<rect x="' + f1(x) + '" y="' + f1(236 - h) + '" width="' + f1(w) + '" height="' + f1(h) + '" fill="#2b2a5e"/>';
        for (j = 236 - h + 6; j < 230; j += 9) for (i = x + 4; i < x + w - 5; i += 7) if (r() > .55) s += '<rect x="' + f1(i) + '" y="' + f1(j) + '" width="3.5" height="4" fill="#8a84d8"/>';
        x += w + 2;
      }
      s += '<g transform="translate(56 176)"><circle r="40" fill="none" stroke="#9b82ff" stroke-width="3"/>';
      for (i = 0; i < 12; i++) { var a3 = i / 12 * Math.PI * 2; s += '<path d="M0 0L' + f1(Math.cos(a3) * 40) + ' ' + f1(Math.sin(a3) * 40) + '" stroke="#6b5cc8" stroke-width="1.2"/><circle cx="' + f1(Math.cos(a3) * 40) + '" cy="' + f1(Math.sin(a3) * 40) + '" r="4" fill="' + ['#ff7ab8', '#ffd66b', '#7ae0ff'][i % 3] + '"/>'; }
      s += '<path d="M-14 60L0 0L14 60" fill="none" stroke="#6b5cc8" stroke-width="3"/></g>';
      x = 6;
      while (x < 300) {
        var w2 = 22 + r() * 26, h2 = 30 + r() * 60;
        if (x > 120 && x < 170) { s += '<rect x="118" y="186" width="54" height="50" fill="#1b1a44"/><path d="M122 188Q122 150 145 146Q168 150 168 188Z" fill="#2f6fd6"/><path d="M145 146V134" stroke="#ffd66b" stroke-width="2"/>'; for (i = 0; i < 5; i++) s += '<rect x="' + (124 + i * 10) + '" y="200" width="5" height="12" rx="2.5" fill="#ffd66b"/>'; s += '<rect x="118" y="186" width="54" height="3" fill="#7ae0ff"/>'; x = 176; continue; }
        s += '<rect x="' + f1(x) + '" y="' + f1(236 - h2) + '" width="' + f1(w2) + '" height="' + f1(h2) + '" fill="#1b1a44"/>';
        for (j = 236 - h2 + 5; j < 232; j += 8) for (i = x + 3; i < x + w2 - 4; i += 6) if (r() > .4) s += '<rect x="' + f1(i) + '" y="' + f1(j) + '" width="3.5" height="4" fill="' + (r() > .2 ? '#ffd66b' : '#ff9f6b') + '"/>';
        x += w2 + 4;
      }
      s += '<rect y="236" width="300" height="64" fill="url(#wt)"/>';
      for (i = 0; i < 70; i++) { var rx = r() * 300, ry = 240 + r() * 56; s += '<rect x="' + f1(rx) + '" y="' + f1(ry) + '" width="' + f1(3 + r() * 9) + '" height="1.6" fill="' + ['#ffd66b', '#9b82ff', '#7ae0ff', '#ff7ab8'][i % 4] + '" opacity="' + f1(.35 + r() * .5) + '"/>'; }
      s += '<path d="M0 252Q50 236 100 252Q150 236 200 252Q250 236 300 252" fill="none" stroke="#6b5cc8" stroke-width="3"/>';
      for (i = 0; i <= 12; i++) s += '<circle cx="' + (i * 25) + '" cy="' + (252 - Math.abs(Math.sin(i * Math.PI / 4)) * 11) + '" r="2" fill="#ffd66b"/>';
      return svg(lg('sk', ['#0a1035', '#2a1f6b', '#6b2f7a']) + lg('wt', ['#2a2470', '#0b0f30']), s);
    }

    /* 8. Sea with a sailboat */
    function sea() {
      var r = rng(97), s = '', i, j;
      s += '<rect width="300" height="300" fill="url(#sk)"/>';
      s += '<g stroke="#fff3b0" stroke-width="3" stroke-linecap="round">';
      for (i = 0; i < 12; i++) { var a = i / 12 * Math.PI * 2; s += '<path d="M' + f1(250 + Math.cos(a) * 30) + ' ' + f1(48 + Math.sin(a) * 30) + 'L' + f1(250 + Math.cos(a) * 40) + ' ' + f1(48 + Math.sin(a) * 40) + '"/>'; }
      s += '</g><circle cx="250" cy="48" r="22" fill="#ffe680"/>';
      s += cloud(60, 42, 1) + cloud(160, 30, .75) + cloud(120, 86, .55) + cloud(30, 110, .45);
      s += bird(170, 70, '#3d4f7a') + bird(186, 62, '#3d4f7a', .8) + bird(210, 96, '#3d4f7a', .9) + bird(90, 66, '#3d4f7a', .7);
      s += '<path d="M0 152Q20 118 52 126Q76 112 96 152Z" fill="#4caa5a"/><path d="M0 152Q24 132 46 140Q70 128 96 152Z" fill="#3a8f4a"/>';
      s += '<rect x="58" y="104" width="10" height="34" fill="#fff"/>';
      for (i = 0; i < 3; i++) s += '<rect x="58" y="' + (108 + i * 10) + '" width="10" height="5" fill="#e8344a"/>';
      s += '<rect x="56" y="98" width="14" height="7" fill="#3a3a5a"/><path d="M56 98L63 90L70 98Z" fill="#e8344a"/><path d="M70 101L96 94V108Z" fill="#fff6a8" opacity=".7"/>';
      s += '<rect x="20" y="136" width="12" height="9" fill="#fff2dc"/><path d="M18 137l8 -7l8 7z" fill="#d9483b"/>';
      s += '<path d="M222 146h40l-4 6h-34z" fill="#5a5a7a"/><rect x="232" y="138" width="16" height="8" fill="#e8e8f5"/><rect x="236" y="132" width="4" height="6" fill="#d9483b"/>';
      s += '<rect y="150" width="300" height="150" fill="url(#se)"/>';
      for (j = 0; j < 13; j++) {
        var y = 158 + j * 11 + j * j * .25, sw = 1 + j * .2, step = 22 + j * 4, off = r() * step;
        for (i = -off; i < 300; i += step) s += '<path d="M' + f1(i) + ' ' + f1(y) + 'q' + f1(step * .25) + ' ' + f1(-3 - j * .3) + ' ' + f1(step * .5) + ' 0" fill="none" stroke="#c8f3ff" stroke-width="' + f1(sw) + '" opacity="' + f1(.45 + j * .03) + '" stroke-linecap="round"/>';
      }
      s += '<path d="M108 222h88l-14 18h-62z" fill="#a8452a"/><path d="M112 226h80" stroke="#ffd66b" stroke-width="3"/>';
      for (i = 0; i < 4; i++) s += '<circle cx="' + (128 + i * 16) + '" cy="' + 233 + '" r="2.6" fill="#fff"/>';
      s += '<path d="M150 222V112" stroke="#6b3e1f" stroke-width="4"/>';
      s += '<path d="M154 116L196 214H154Z" fill="#fff"/>';
      for (i = 0; i < 4; i++) { var y0 = 136 + i * 22; s += '<path d="M154 ' + y0 + 'L' + f1(154 + (y0 - 116) * .43) + ' ' + y0 + 'L' + f1(154 + (y0 + 10 - 116) * .43) + ' ' + (y0 + 10) + 'H154Z" fill="#ff7a45"/>'; }
      s += '<path d="M146 124L114 210H146Z" fill="#ffe08a"/><path d="M146 150L126 182H146Z" fill="#2a7fc0" opacity=".85"/>';
      s += '<path d="M150 112l16 5l-16 5z" fill="#e8344a"/>';
      s += '<path d="M100 244q50 8 104 0" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".8"/>';
      s += '<g transform="translate(60 250)"><path d="M-8 0h16l-3 -16h-10z" fill="#e8344a"/><rect x="-6" y="-10" width="12" height="4" fill="#fff"/><path d="M0 -16v-8" stroke="#3a3a5a" stroke-width="2"/><circle cy="-26" r="3" fill="#ffd66b"/><path d="M-14 2q14 6 28 0" stroke="#fff" stroke-width="2" fill="none"/></g>';
      s += '<path d="M226 256q14 -28 38 -12q-10 -2 -14 6q-8 -6 -14 10q-4 -6 -10 -4z" fill="#5a8fc8"/><circle cx="252" cy="244" r="1.6" fill="#1b2a4a"/><path d="M262 246l8 -4l-2 8z" fill="#5a8fc8"/>';
      for (i = 0; i < 6; i++) s += '<circle cx="' + (226 + i * 4) + '" cy="' + (262 - i % 2 * 3) + '" r="2" fill="#fff" opacity=".85"/>';
      s += '<path d="M0 284Q25 270 50 284T100 284T150 284T200 284T250 284T300 284V300H0Z" fill="#0a5a94"/><path d="M0 284Q25 270 50 284T100 284T150 284T200 284T250 284T300 284" fill="none" stroke="#e6fbff" stroke-width="3"/>';
      return svg(lg('sk', ['#3fa9ee', '#9fd8fb', '#e2f5ff']) + lg('se', ['#36bde0', '#1a86c4', '#0b5f9e']), s);
    }

    var list = [
      { uz: 'Registon', ru: 'Регистан', f: registan },
      { uz: 'Samarqand shomi', ru: 'Закат в Самарканде', f: samarkand },
      { uz: 'Tog‘ ko‘li', ru: 'Горное озеро', f: lake },
      { uz: 'Cho‘ldagi karvon', ru: 'Караван в пустыне', f: desert },
      { uz: 'Paxta dalasi', ru: 'Хлопковое поле', f: cotton },
      { uz: 'Qovun va uzum', ru: 'Дыня и виноград', f: stillLife },
      { uz: 'Tungi shahar', ru: 'Ночной город', f: nightCity },
      { uz: 'Dengiz va yelkanli qayiq', ru: 'Море и парусник', f: sea }
    ];
    var cache = {};
    return {
      count: list.length,
      name: function (i, lang) { var p = list[i % list.length]; return lang === 'ru' ? p.ru : p.uz; },
      url: function (i) { i = i % list.length; if (!cache[i]) cache[i] = 'url("data:image/svg+xml,' + encodeURIComponent(list[i].f()).replace(/'/g, '%27').replace(/\(/g, '%28').replace(/\)/g, '%29') + '")'; return cache[i]; },
      svg: function (i) { return list[i % list.length].f(); }
    };
  })();

  var WORDS = {
    uz: {
      lv: function (n) { return n + '-bosqich'; }, moves: 'Bosish', time: 'Vaqt', best: 'Rekord',
      peek: 'Rasm', restart: 'Qayta',
      tip: 'Bo‘lakni bosing — u soat mili bo‘yicha buriladi',
      peekTip: 'Rasmga qarash uchun bosing yoki bosib turing',
      win: 'Zo‘r! Rasm to‘g‘ri', rec: 'Yangi rekord!', next: 'Keyingi bosqich', again: 'Qayta',
      text: function (m, t) { return m + ' bosish · ' + t; },
      board: 'Rasm bo‘laklari', tile: function (n, d) { return 'bo‘lak ' + n + ', ' + d + '°'; }
    },
    ru: {
      lv: function (n) { return 'Уровень ' + n; }, moves: 'Нажатия', time: 'Время', best: 'Рекорд',
      peek: 'Картинка', restart: 'Заново',
      tip: 'Нажмите на кусочек — он повернётся по часовой стрелке',
      peekTip: 'Нажмите или удерживайте, чтобы увидеть картинку',
      win: 'Отлично! Картинка собрана', rec: 'Новый рекорд!', next: 'Следующий уровень', again: 'Ещё раз',
      text: function (m, t) { return m + ' ' + ruPlural(m, 'нажатие', 'нажатия', 'нажатий') + ' · ' + t; },
      board: 'Кусочки картинки', tile: function (n, d) { return 'кусочек ' + n + ', ' + d + '°'; }
    }
  };
  function ruPlural(n, one, few, many) { var a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many; }
  function fmt(s) { return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  function mulberry32(a) { return function () { a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  var ICON = {
    eye: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    restart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4.5h4.5"/></svg>',
    star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9z"/></svg>'
  };

  var CSS = [
    '.mg-rotate{--mgr:16px;max-width:440px;margin:0 auto;display:flex;flex-direction:column;align-items:stretch;gap:10px;color:var(--ink);user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent}',
    '.mg-rotate *{box-sizing:border-box}',
    '.mg-rotate .mg-rotate-top{display:flex;align-items:center;gap:8px;min-width:0}',
    '.mg-rotate .mg-rotate-lv{flex:none;font-weight:900;font-size:14px;color:var(--accent-ink);background:linear-gradient(135deg,#ff7a45,var(--accent));padding:6px 12px;border-radius:99px;box-shadow:0 3px 10px rgba(255,122,69,.3)}',
    '.mg-rotate .mg-rotate-pic{flex:1;min-width:0;font-weight:800;font-size:15px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.mg-rotate .mg-rotate-size{flex:none;font-weight:900;font-size:13px;color:var(--accent);background:var(--card);border:1px solid var(--line);padding:4px 9px;border-radius:10px}',
    '.mg-rotate .mg-rotate-hud{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}',
    '.mg-rotate .mg-rotate-chip{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:6px 8px;text-align:center;box-shadow:var(--shadow);min-width:0}',
    '.mg-rotate .mg-rotate-chip small{display:block;font-size:12px;font-weight:800;color:var(--muted);line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.mg-rotate .mg-rotate-chip b{display:block;font-size:20px;font-weight:900;line-height:1.2;font-variant-numeric:tabular-nums}',
    '.mg-rotate .mg-rotate-stage{position:relative;width:100%;max-width:max(260px,calc(100vh - 290px));margin:0 auto;aspect-ratio:1/1;background:var(--card2);border-radius:var(--mgr);padding:6px;box-shadow:inset 0 0 0 1px var(--line),var(--shadow);transition:box-shadow .4s}',
    '.mg-rotate .mg-rotate-grid{position:absolute;inset:6px;display:grid;grid-template-columns:repeat(var(--n),minmax(0,1fr));grid-template-rows:repeat(var(--n),minmax(0,1fr));touch-action:manipulation}',
    '.mg-rotate .mg-rotate-t{position:relative;border:0;margin:0;padding:2px;background:none;cursor:pointer;font:inherit;color:inherit;outline:none;min-width:0;min-height:0;transition:padding .5s}',
    '.mg-rotate .mg-rotate-t i{display:block;width:100%;height:100%;border-radius:var(--tr);background-repeat:no-repeat;box-shadow:inset 0 0 0 1px rgba(255,255,255,.4),0 2px 5px rgba(20,10,60,.25);transition:transform .24s cubic-bezier(.3,.7,.35,1.25),border-radius .5s,box-shadow .5s;will-change:transform}',
    '.mg-rotate .mg-rotate-t:focus-visible i{box-shadow:inset 0 0 0 3px #ffb547}',
    '.mg-rotate .mg-rotate-t:active i{filter:brightness(1.08)}',
    '.mg-rotate.mg-rotate-won .mg-rotate-t{padding:0;cursor:default}',
    '.mg-rotate.mg-rotate-won .mg-rotate-t i{border-radius:0;box-shadow:none}',
    '.mg-rotate.mg-rotate-won .mg-rotate-stage{box-shadow:inset 0 0 0 1px var(--line),0 0 0 4px rgba(255,122,69,.35),0 10px 30px rgba(255,122,69,.3)}',
    '.mg-rotate .mg-rotate-peek{position:absolute;inset:6px;border-radius:10px;background-size:100% 100%;opacity:0;transform:scale(.96);transition:opacity .2s,transform .2s;pointer-events:none;box-shadow:0 8px 24px rgba(20,10,60,.35)}',
    '.mg-rotate.mg-rotate-peeking .mg-rotate-peek{opacity:1;transform:none}',
    '.mg-rotate .mg-rotate-peek::after{content:"";position:absolute;inset:0;border-radius:10px;pointer-events:none;background:linear-gradient(115deg,transparent 35%,rgba(255,255,255,.55) 50%,transparent 65%);background-size:250% 100%;background-position:120% 0;opacity:0}',
    '.mg-rotate.mg-rotate-won .mg-rotate-peek{opacity:1;transform:none;box-shadow:none;transition:opacity .3s .5s}',
    '.mg-rotate.mg-rotate-won .mg-rotate-peek::after{animation:mg-rotate-shine 1.1s .7s ease-out both}',
    '@keyframes mg-rotate-shine{0%{opacity:1;background-position:120% 0}100%{opacity:1;background-position:-30% 0}}',
    '.mg-rotate .mg-rotate-tools{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}',
    '.mg-rotate button.mg-rotate-btn{font:inherit;font-weight:900;font-size:15px;min-height:50px;border-radius:14px;border:1px solid var(--line);background:var(--card);color:var(--ink);display:flex;align-items:center;justify-content:center;gap:7px;padding:6px 8px;cursor:pointer;box-shadow:var(--shadow);touch-action:manipulation;min-width:0;transition:transform .1s,background .2s}',
    '.mg-rotate button.mg-rotate-btn span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.mg-rotate button.mg-rotate-btn:active{transform:scale(.96)}',
    '.mg-rotate button.mg-rotate-btn:disabled{opacity:.55;cursor:default;transform:none}',
    '.mg-rotate button.mg-rotate-btn:focus-visible{outline:3px solid #ffb547;outline-offset:2px}',
    '.mg-rotate button.mg-rotate-btn svg{flex:none;width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}',
    '.mg-rotate button.mg-rotate-pri{background:linear-gradient(135deg,var(--accent),#5b3df5);color:var(--accent-ink);border-color:transparent;font-size:16px}',
    '.mg-rotate .mg-rotate-tip{margin:0;text-align:center;font-size:13px;font-weight:700;color:var(--muted);line-height:1.35}',
    '.mg-rotate .mg-rotate-over{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:14px;box-shadow:var(--shadow);display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center;animation:mg-rotate-up .35s cubic-bezier(.3,.7,.4,1)}',
    '.mg-rotate .mg-rotate-over[hidden]{display:none}',
    '@keyframes mg-rotate-up{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}',
    '.mg-rotate .mg-rotate-stars{display:flex;gap:6px}',
    '.mg-rotate .mg-rotate-stars svg{width:34px;height:34px;fill:var(--line);stroke:none}',
    '.mg-rotate .mg-rotate-stars svg.on{fill:#ffc23d;animation:mg-rotate-pop .4s both}',
    '.mg-rotate .mg-rotate-stars svg.on:nth-child(2){animation-delay:.12s}.mg-rotate .mg-rotate-stars svg.on:nth-child(3){animation-delay:.24s}',
    '@keyframes mg-rotate-pop{0%{transform:scale(0)}70%{transform:scale(1.25)}100%{transform:scale(1)}}',
    '.mg-rotate .mg-rotate-over h3{margin:0;font-size:21px;font-weight:900;line-height:1.2}',
    '.mg-rotate .mg-rotate-over p{margin:0;font-size:15px;font-weight:800;color:var(--muted)}',
    '.mg-rotate .mg-rotate-rec{font-size:13px;font-weight:900;color:#fff;background:linear-gradient(135deg,#ff9a3c,#ff5f7e);padding:3px 10px;border-radius:99px}',
    '.mg-rotate .mg-rotate-rec[hidden]{display:none}',
    '.mg-rotate .mg-rotate-acts{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:8px;width:100%;margin-top:4px}',
    '.mg-rotate.mg-rotate-won .mg-rotate-tools,.mg-rotate.mg-rotate-won .mg-rotate-tip{display:none}',
    '@media (prefers-reduced-motion:reduce){.mg-rotate .mg-rotate-t i{transition:none}.mg-rotate .mg-rotate-over,.mg-rotate .mg-rotate-stars svg.on,.mg-rotate.mg-rotate-won .mg-rotate-peek::after{animation:none}}'
  ].join('\n');

  function addCss() {
    if (document.getElementById('mg-css-rotate')) return;
    var st = document.createElement('style'); st.id = 'mg-css-rotate'; st.textContent = CSS; document.head.appendChild(st);
  }

  function sizeFor(lv) { return lv <= 2 ? 3 : lv <= 5 ? 4 : 5; }
  // share of tiles that start turned: grows with the level
  function shareFor(lv) { return Math.min(1, 0.6 + (lv - 1) * 0.08); }

  MG.rotate = {
    mount: function (root, ctx) {
      addCss();
      var L = WORDS[ctx.lang === 'ru' ? 'ru' : 'uz'];
      var best = ctx.best && typeof ctx.best === 'object' ? JSON.parse(JSON.stringify(ctx.best)) : {};
      if (!best.rec) best.rec = {};
      var level = Math.max(1, ctx.level | 0 || 1);
      var alive = true, timers = [], tick = 0, winT = 0;
      var n, rot, ang, startRot, minTaps, moves, t0, elapsed, won;

      root.classList.add('mg-rotate');
      root.innerHTML =
        '<div class="mg-rotate-top"><span class="mg-rotate-lv" data-k="lv"></span><span class="mg-rotate-pic" data-k="pic"></span><span class="mg-rotate-size" data-k="size"></span></div>' +
        '<div class="mg-rotate-hud"><div class="mg-rotate-chip"><small>' + L.moves + '</small><b data-k="mv">0</b></div><div class="mg-rotate-chip"><small>' + L.time + '</small><b data-k="tm">0:00</b></div><div class="mg-rotate-chip"><small>' + L.best + '</small><b data-k="best">—</b></div></div>' +
        '<div class="mg-rotate-stage"><div class="mg-rotate-grid" role="group" aria-label="' + L.board + '" data-k="grid"></div><div class="mg-rotate-peek" data-k="peekimg" aria-hidden="true"></div></div>' +
        '<div class="mg-rotate-tools"><button type="button" class="mg-rotate-btn" data-k="peek" title="' + L.peekTip + '">' + ICON.eye + '<span>' + L.peek + '</span></button>' +
        '<button type="button" class="mg-rotate-btn" data-k="restart">' + ICON.restart + '<span>' + L.restart + '</span></button></div>' +
        '<p class="mg-rotate-tip">' + L.tip + '</p>' +
        '<div class="mg-rotate-over" data-k="over" hidden><div class="mg-rotate-stars" data-k="stars"></div><h3>' + L.win + '</h3><p data-k="sum"></p><span class="mg-rotate-rec" data-k="rec" hidden>' + L.rec + '</span>' +
        '<div class="mg-rotate-acts"><button type="button" class="mg-rotate-btn mg-rotate-pri" data-k="next">' + L.next + '</button><button type="button" class="mg-rotate-btn" data-k="again">' + ICON.restart + '<span>' + L.again + '</span></button></div></div>';
      var E = {};
      Array.prototype.forEach.call(root.querySelectorAll('[data-k]'), function (el) { E[el.getAttribute('data-k')] = el; });

      function later(fn, ms) { var id = setTimeout(function () { cancel(id); if (alive) fn(); }, ms); timers.push(id); return id; }
      function cancel(id) { var k = timers.indexOf(id); clearTimeout(id); if (k >= 0) timers.splice(k, 1); }
      function rngFor(lv) { return typeof ctx.seed === 'number' && isFinite(ctx.seed) ? mulberry32((ctx.seed | 0) * 31 + lv * 7919) : Math.random; }

      function startTimer() { if (tick) return; t0 = Date.now() - elapsed * 1000; tick = setInterval(function () { elapsed = Math.floor((Date.now() - t0) / 1000); E.tm.textContent = fmt(elapsed); }, 250); }
      function stopTimer() { if (tick) { clearInterval(tick); tick = 0; elapsed = Math.floor((Date.now() - t0) / 1000); } }

      function newPuzzle() {
        var rnd = rngFor(level), k, want, idx = [];
        n = sizeFor(level);
        rot = []; for (k = 0; k < n * n; k++) { rot.push(0); idx.push(k); }
        want = Math.max(3, Math.round(n * n * shareFor(level)));
        for (k = idx.length - 1; k > 0; k--) { var j = Math.floor(rnd() * (k + 1)), t = idx[k]; idx[k] = idx[j]; idx[j] = t; }
        for (k = 0; k < want; k++) rot[idx[k]] = 1 + Math.floor(rnd() * 3);
        startRot = rot.slice();
        resetRound();
      }
      function resetRound() {
        stopTimer(); cancel(winT);
        rot = startRot.slice();
        ang = rot.map(function (q) { return q * 90; });
        minTaps = rot.reduce(function (a, q) { return a + (4 - q) % 4; }, 0);
        moves = 0; elapsed = 0; won = false;
        root.classList.remove('mg-rotate-won', 'mg-rotate-peeking');
        E.over.hidden = true;
        build(); paintHud();
      }
      function paintHud() {
        E.lv.textContent = L.lv(level);
        E.pic.textContent = PICS.name(level - 1, ctx.lang);
        E.size.textContent = n + '×' + n;
        E.mv.textContent = moves; E.tm.textContent = fmt(elapsed);
        var rec = best.rec[level]; E.best.textContent = rec ? rec.m : '—';
      }
      function build() {
        var url = PICS.url(level - 1), html = '', bs = n * 100 + '% ' + n * 100 + '%';
        E.grid.style.setProperty('--n', n);
        E.grid.style.setProperty('--tr', n === 3 ? '10px' : n === 4 ? '8px' : '6px');
        E.peekimg.style.backgroundImage = url;
        for (var v = 0; v < n * n; v++) {
          var st = 'background-image:' + url + ';background-size:' + bs + ';background-position:' + (v % n) / (n - 1) * 100 + '% ' + Math.floor(v / n) / (n - 1) * 100 + '%;transform:rotate(' + ang[v] + 'deg)';
          html += '<button type="button" class="mg-rotate-t" data-v="' + v + '" aria-label="' + L.tile(v + 1, rot[v] * 90) + '"><i style="' + st.replace(/"/g, '&quot;') + '"></i></button>';
        }
        E.grid.innerHTML = html;
        E.tiles = Array.prototype.slice.call(E.grid.querySelectorAll('.mg-rotate-t'));
      }
      function tapAt(v) {
        if (won || v < 0 || v >= rot.length) return false;
        rot[v] = (rot[v] + 1) % 4; ang[v] += 90; moves++;
        var b = E.tiles[v];
        b.firstChild.style.transform = 'rotate(' + ang[v] + 'deg)';
        b.setAttribute('aria-label', L.tile(v + 1, rot[v] * 90));
        E.mv.textContent = moves;
        startTimer();
        ctx.haptic('light'); ctx.sound('tap');
        for (var k = 0; k < rot.length; k++) if (rot[k]) return true;
        win();
        return true;
      }
      function stars() { var r = moves / Math.max(1, minTaps); return r <= 1 ? 3 : r <= 1.5 ? 2 : 1; }
      function win() {
        won = true; stopTimer();
        var time = Math.max(1, elapsed);
        var eff = Math.min(1, minTaps / Math.max(1, moves)), tf = Math.min(1, minTaps * 0.9 / time);
        var score = Math.max(1, Math.round(n * n * 30 * (0.4 + 0.45 * eff + 0.35 * tf)));
        var prev = best.rec[level], isRec = !prev || score > prev.s;
        if (isRec) best.rec[level] = { m: moves, t: time, s: score };
        best.lv = Math.max(best.lv | 0, level + 1);
        ctx.save(best);
        var text = L.text(moves, fmt(time));
        ctx.done({ win: true, level: level, score: score, moves: moves, time: time, text: text });
        ctx.haptic('success'); ctx.sound('win');
        var st = stars(), sh = '';
        for (var i = 0; i < 3; i++) sh += ICON.star.replace('<svg ', '<svg class="' + (i < st ? 'on' : '') + '" ');
        E.stars.innerHTML = sh; E.stars.setAttribute('aria-label', st + '/3');
        E.sum.textContent = text; E.tm.textContent = fmt(time);
        E.rec.hidden = !(isRec && prev);
        if (isRec) E.best.textContent = moves;
        // let the last turn finish, then close the gaps and show the panel
        winT = later(function () {
          root.classList.add('mg-rotate-won');
          winT = later(function () { E.over.hidden = false; }, 750);
        }, 260);
      }

      /* --- input --- */
      function onGrid(e) {
        var b = e.target.closest ? e.target.closest('.mg-rotate-t') : null;
        if (!b || !E.grid.contains(b)) return;
        tapAt(+b.getAttribute('data-v'));
      }
      var peekDown = 0, peekHide = 0;
      function peekOn() { root.classList.add('mg-rotate-peeking'); }
      function peekOff() { root.classList.remove('mg-rotate-peeking'); }
      function onPeekDown(e) { if (won) return; if (e.button > 0) return; peekDown = Date.now(); cancel(peekHide); peekOn(); ctx.haptic('light'); }
      function onPeekUp() {
        if (!peekDown) return;
        var held = Date.now() - peekDown; peekDown = 0;
        cancel(peekHide);
        if (held > 350) peekOff(); else peekHide = later(peekOff, 1500);
      }
      function onPeekKey(e) { if (e.detail === 0 && !won) { cancel(peekHide); peekOn(); peekHide = later(peekOff, 1500); } }
      /* energy: every round after the first one asks the app first (ctx.beforeRound); buttons stay disabled while waiting */
      var gating = false;
      function setBusy(on) { [E.restart, E.next, E.again].forEach(function (b) { b.disabled = on; b.setAttribute('aria-busy', on ? 'true' : 'false'); }); }
      function gate(start) {
        if (gating) return;
        gating = true; setBusy(true); ctx.haptic('light');
        var p;
        try { p = Promise.resolve(ctx.beforeRound ? ctx.beforeRound() : true); } catch (e) { p = Promise.resolve(false); }
        p.then(function (ok) { gating = false; if (!alive) return; setBusy(false); if (ok) start(); },
          function () { gating = false; if (alive) setBusy(false); });
      }
      function onRestart() { gate(resetRound); }
      function onNext() { gate(function () { level++; newPuzzle(); }); }
      function onAgain() { gate(newPuzzle); }
      E.grid.addEventListener('click', onGrid);
      E.peek.addEventListener('pointerdown', onPeekDown);
      E.peek.addEventListener('pointerup', onPeekUp);
      E.peek.addEventListener('pointercancel', onPeekUp);
      E.peek.addEventListener('pointerleave', onPeekUp);
      E.peek.addEventListener('click', onPeekKey);
      E.peek.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      E.restart.addEventListener('click', onRestart);
      E.next.addEventListener('click', onNext);
      E.again.addEventListener('click', onAgain);

      newPuzzle();

      /* test hook: puzzle state and the taps that straighten every tile */
      root.__mg = {
        id: 'rotate',
        state: function () { return { level: level, n: n, rot: rot.slice(), moves: moves, minTaps: minTaps, time: elapsed, won: won, timer: !!tick, pending: timers.length }; },
        solution: function () { var out = []; rot.forEach(function (q, i) { for (var k = 0; k < (4 - q) % 4; k++) out.push(i); }); return out; },
        tap: tapAt
      };

      return {
        destroy: function () {
          alive = false;
          stopTimer();
          timers.forEach(clearTimeout); timers = [];
          E.grid.removeEventListener('click', onGrid);
          root.innerHTML = '';
          root.classList.remove('mg-rotate', 'mg-rotate-won', 'mg-rotate-peeking');
          delete root.__mg;
        }
      };
    }
  };
})();
