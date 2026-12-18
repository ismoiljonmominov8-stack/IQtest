/* Genius Games mind game: "Rang saralash" / "Сортировка шаров" (ball sort).
   Tap a tube to lift its top ball, tap another tube to drop it there (onto the same colour or into an empty
   tube, capacity 4). Every puzzle is random and checked by a DFS solver before it is shown. */
(function () {
  'use strict';
  var MG = window.MG = window.MG || {};
  var ID = 'sort', CAP = 4;

  var L = {
    uz: { lv: 'Bosqich', moves: 'Yurish', time: 'Vaqt', undo: 'Orqaga', restart: 'Qayta boshlash', next: 'Keyingi bosqich', again: 'Qayta',
      win: 'Saralandi!', tip: 'Sharni bosing, keyin naychani tanlang. Bir rangni bir naychaga!', tube: 'naycha', balls: 'ta shar', empty: "bo'sh",
      mv: function (n) { return n + ' yurish'; }, best: 'Eng yaxshi', col: ['qizil', "to'q sariq", 'sariq', 'yashil', "ko'k", 'binafsha', 'pushti'] },
    ru: { lv: 'Уровень', moves: 'Ходы', time: 'Время', undo: 'Отменить', restart: 'Заново', next: 'Следующий уровень', again: 'Ещё раз',
      win: 'Отсортировано!', tip: 'Нажмите на колбу, потом на другую. Один цвет — в одну колбу!', tube: 'колба', balls: 'шар.', empty: 'пусто',
      mv: function (n) { return n + ' ' + ruPl(n, 'ход', 'хода', 'ходов'); }, best: 'Рекорд', col: ['красный', 'оранжевый', 'жёлтый', 'зелёный', 'синий', 'фиолетовый', 'розовый'] }
  };
  function ruPl(n, a, b, c) { var m = n % 10, h = n % 100; return m === 1 && h !== 11 ? a : (m >= 2 && m <= 4 && (h < 12 || h > 14) ? b : c); }
  function fmt(s) { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + (s % 60 < 10 ? '0' : '') + (s % 60); }
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function colours(lv) { return lv <= 1 ? 3 : lv === 2 ? 4 : lv <= 4 ? 5 : lv <= 6 ? 6 : 7; }

  // colour + a white (or dark on yellow) symbol so colours can be told apart without colour vision
  var BALL = [
    { c: '#ef3b4f', d: '#b81d33', ink: '#fff', sym: '<circle cx="12" cy="12" r="3.6"/>' },
    { c: '#ff8a1f', d: '#cf5e00', ink: '#fff', sym: '<path d="M12 6.5l5.5 9.5h-11z"/>' },
    { c: '#ffd23a', d: '#d9a400', ink: '#5a4300', sym: '<rect x="8" y="8" width="8" height="8" rx="1"/>' },
    { c: '#25b35f', d: '#137a3c', ink: '#fff', sym: '<path d="M12 6l1.8 3.9 4.2.4-3.2 2.8.9 4.2L12 15.1l-3.7 2.2.9-4.2L6 10.3l4.2-.4z"/>' },
    { c: '#2f73f0', d: '#1846b0', ink: '#fff', sym: '<path d="M12 5.8l6 6.2-6 6.2-6-6.2z"/>' },
    { c: '#9152f2', d: '#5f25b8', ink: '#fff', sym: '<path d="M12 17.5s-5.5-3.4-5.5-7a3 3 0 0 1 5.5-1.7 3 3 0 0 1 5.5 1.7c0 3.6-5.5 7-5.5 7z"/>' },
    { c: '#ff6fb8', d: '#d23a88', ink: '#fff', sym: '<path d="M10.3 6.5h3.4v3.8h3.8v3.4h-3.8v3.8h-3.4v-3.8H6.5v-3.4h3.8z"/>' }
  ];

  /* ---------------- puzzle logic ---------------- */
  function solved(t) { for (var i = 0; i < t.length; i++) { var x = t[i]; if (x.length && (x.length !== CAP || x.some(function (v) { return v !== x[0]; }))) return false; } return true; }
  function uniform(x) { for (var i = 1; i < x.length; i++) if (x[i] !== x[0]) return false; return true; }
  function canMove(t, i, j) { return i !== j && t[i].length > 0 && t[j].length < CAP && (!t[j].length || t[j][t[j].length - 1] === t[i][t[i].length - 1]); }
  function key(t) { return t.map(function (x) { return x.join(''); }).sort().join('|'); }
  // depth-first search with a visited set and a node limit; returns a list of [from, to] moves or null
  function solve(start, limit) {
    var t = start.map(function (x) { return x.slice(); }), seen = new Set(), path = [], nodes = 0, aborted = false;
    function moves() {
      var out = [];
      for (var i = 0; i < t.length; i++) {
        var a = t[i]; if (!a.length) continue;
        if (a.length === CAP && uniform(a)) continue;
        var top = a[a.length - 1], run = 1;
        while (run < a.length && a[a.length - 1 - run] === top) run++;
        for (var j = 0; j < t.length; j++) {
          if (i === j) continue;
          var b = t[j];
          if (b.length >= CAP) continue;
          if (!b.length) {
            if (uniform(a)) continue; // moving a single-colour tube into an empty one does nothing useful
            out.push([i, j, 1]);
          } else if (b[b.length - 1] === top) {
            var sc = uniform(b) ? 4 : 2; if (run === a.length) sc++;
            out.push([i, j, sc + (CAP - b.length >= run ? 1 : 0)]);
          }
        }
      }
      // only one of the empty tubes is worth trying for each source
      var seenEmpty = {};
      out = out.filter(function (m) { if (t[m[1]].length) return true; var k = m[0]; if (seenEmpty[k]) return false; seenEmpty[k] = 1; return true; });
      out.sort(function (p, q) { return q[2] - p[2]; });
      return out;
    }
    function rec() {
      if (solved(t)) return true;
      if (++nodes > limit) { aborted = true; return false; }
      var k = key(t); if (seen.has(k)) return false; seen.add(k);
      var ms = moves();
      for (var m = 0; m < ms.length; m++) {
        var i = ms[m][0], j = ms[m][1];
        t[j].push(t[i].pop()); path.push([i, j]);
        if (rec()) return true;
        if (aborted) return false;
        t[i].push(t[j].pop()); path.pop();
      }
      return false;
    }
    var ok = rec();
    return ok ? path.slice() : null;
  }
  function makePuzzle(level, R) {
    var n = colours(level), tries = 0;
    while (tries++ < 200) {
      var balls = [];
      for (var c = 0; c < n; c++) for (var k = 0; k < CAP; k++) balls.push(c);
      for (var i = balls.length - 1; i > 0; i--) { var j = Math.floor(R() * (i + 1)), x = balls[i]; balls[i] = balls[j]; balls[j] = x; }
      var tubes = [];
      for (var tI = 0; tI < n; tI++) tubes.push(balls.slice(tI * CAP, tI * CAP + CAP));
      if (tubes.some(function (x) { return uniform(x); })) continue; // never show an already sorted tube
      // not too easy: at most one tube whose top three balls already match
      if (tubes.filter(function (x) { return x[1] === x[2] && x[2] === x[3]; }).length > (level < 3 ? 1 : 0)) continue;
      tubes.push([], []);
      var sol = solve(tubes, 40000);
      if (sol) return { tubes: tubes, sol: sol, n: n };
    }
    return null;
  }

  /* ---------------- styles ---------------- */
  var CSS = [
    '.mg-sort{position:relative;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;color:var(--ink)}',
    '.mg-sort .so-hud{display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:center;margin:0 auto 10px}',
    '.mg-sort .so-badge{background:linear-gradient(135deg,#ffb547,#f5862a);color:#fff;font-weight:900;font-size:14px;border-radius:999px;padding:7px 14px;box-shadow:0 4px 12px rgba(245,134,42,.3)}',
    '.mg-sort .so-chip{background:var(--card);border:1px solid var(--line);border-radius:999px;padding:6px 12px;font-weight:800;font-size:14px;color:var(--muted);white-space:nowrap;font-variant-numeric:tabular-nums}',
    '.mg-sort .so-chip b{color:var(--ink);font-weight:900}',
    '.mg-sort .so-tip{text-align:center;color:var(--muted);font-size:13.5px;font-weight:700;margin:-2px 8px 4px;line-height:1.35}',
    '.mg-sort .so-board{display:flex;flex-direction:column;align-items:center;gap:6px;margin:0 auto;padding:4px 0 6px}',
    '.mg-sort .so-rowt{display:flex;justify-content:center;align-items:flex-end}',
    '.mg-sort .so-tube{position:relative;flex:none;border:0;background:none;padding:0;margin:0;cursor:pointer;font:inherit;color:inherit;touch-action:manipulation;-webkit-appearance:none;appearance:none}',
    '.mg-sort .so-glass{position:absolute;left:0;right:0;bottom:0;border:3px solid var(--line);border:3px solid color-mix(in srgb,var(--ink) 20%,transparent);border-top:0;border-radius:0 0 999px 999px;background:linear-gradient(90deg,rgba(255,255,255,.0),rgba(255,255,255,.35) 22%,rgba(255,255,255,0) 40%),var(--card);box-shadow:var(--shadow);transition:border-color .15s,box-shadow .2s}',
    '.mg-sort .so-glass::before{content:"";position:absolute;left:-4px;right:-4px;top:-3px;height:6px;border-radius:6px;background:var(--line);background:color-mix(in srgb,var(--ink) 20%,transparent)}',
    '.mg-sort .so-tube.sel .so-glass{border-color:var(--accent)}',
    '.mg-sort .so-tube.sel .so-glass::before{background:var(--accent)}',
    '.mg-sort .so-tube.full .so-glass{border-color:#25b35f;box-shadow:0 0 0 3px rgba(37,179,95,.18),var(--shadow)}',
    '.mg-sort .so-tube.full .so-glass::before{background:#25b35f}',
    '.mg-sort .so-tube.bad{animation:mgso-shake .34s}',
    '@keyframes mgso-shake{0%,100%{transform:none}25%{transform:translateX(-5px)}50%{transform:translateX(4px)}75%{transform:translateX(-3px)}}',
    '.mg-sort .so-ball{position:absolute;left:50%;border-radius:50%;transition:transform .16s cubic-bezier(.3,1.4,.5,1);will-change:transform}',
    '.mg-sort .so-ball svg,.mg-sort .so-ghost svg{display:block;width:100%;height:100%}',
    '.mg-sort .so-ghost{position:absolute;z-index:4;pointer-events:none;border-radius:50%}',
    '.mg-sort .so-tube:focus-visible{outline:3px solid #ffb547;outline-offset:3px;border-radius:12px}',
    '.mg-sort .so-row{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:10px}',
    '.mg-sort .so-btn{font:inherit;font-weight:900;font-size:15px;border:1px solid var(--line);border-radius:14px;padding:10px 16px;min-height:44px;background:var(--card);color:var(--ink);cursor:pointer;display:inline-flex;align-items:center;gap:7px;box-shadow:var(--shadow);touch-action:manipulation}',
    '.mg-sort .so-btn:disabled{opacity:.45;cursor:default}',
    '.mg-sort .so-btn.pri{background:var(--accent);color:var(--accent-ink);border-color:transparent}',
    '.mg-sort .so-btn svg{width:18px;height:18px;flex:none}',
    '.mg-sort .so-btn:active:not(:disabled){transform:scale(.97)}',
    '.mg-sort .so-btn:focus-visible{outline:3px solid #ffb547;outline-offset:2px}',
    '.mg-sort .so-over{position:absolute;inset:0;z-index:6;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(244,241,252,.72);background:color-mix(in srgb,var(--bg) 72%,transparent);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);border-radius:18px;animation:mgso-fade .25s}',
    '@keyframes mgso-fade{from{opacity:0}to{opacity:1}}',
    '.mg-sort .so-card{background:var(--card);border:1px solid var(--line);border-radius:24px;box-shadow:var(--shadow);padding:20px 18px 18px;text-align:center;width:min(100%,320px);animation:mgso-pop .35s cubic-bezier(.3,1.5,.5,1)}',
    '@keyframes mgso-pop{0%{transform:scale(.6);opacity:0}100%{transform:scale(1);opacity:1}}',
    '.mg-sort .so-card h3{margin:6px 0 4px;font-size:21px;font-weight:900;line-height:1.2}',
    '.mg-sort .so-card p{margin:0 0 4px;color:var(--muted);font-weight:800;font-size:15px}',
    '.mg-sort .so-stars{display:flex;justify-content:center;gap:6px}',
    '.mg-sort .so-stars svg{width:34px;height:34px}',
    '.mg-sort .so-card .so-row{margin-top:14px}',
    '.mg-sort .so-card .so-btn{flex:1 1 auto;justify-content:center}',
    '@media(prefers-reduced-motion:reduce){.mg-sort .so-ball,.mg-sort .so-glass{transition:none}.mg-sort .so-tube.bad,.mg-sort .so-card,.mg-sort .so-over{animation:none}}'
  ].join('\n');
  var IC = {
    undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>',
    restart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4h4"/></svg>',
    next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>'
  };
  function ballSVG(c, uid) {
    var b = BALL[c], g = uid + 'b' + c;
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11.5" fill="url(#' + g + ')"/>' +
      '<g fill="' + b.ink + '" opacity=".92">' + b.sym + '</g><ellipse cx="8.2" cy="6.6" rx="3.2" ry="2" fill="#fff" opacity=".45" transform="rotate(-30 8.2 6.6)"/></svg>';
  }
  function defsSVG(uid) {
    var s = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>';
    BALL.forEach(function (b, i) { s += '<radialGradient id="' + uid + 'b' + i + '" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="' + b.c + '"/><stop offset=".75" stop-color="' + b.c + '"/><stop offset="1" stop-color="' + b.d + '"/></radialGradient>'; });
    return s + '</defs></svg>';
  }
  function stars(n) {
    var s = '';
    for (var i = 0; i < 3; i++) s += '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17l-5.9 3.3 1.3-6.5L2.5 9.3l6.6-.8z" fill="' + (i < n ? '#ffc23d' : 'var(--card2)') + '" stroke="' + (i < n ? '#f0a020' : 'var(--line)') + '" stroke-width="1.2" stroke-linejoin="round"/></svg>';
    return '<div class="so-stars" aria-label="' + n + '/3">' + s + '</div>';
  }

  var mountN = 0;
  MG[ID] = {
    mount: function (root, ctx) {
      if (!document.getElementById('mg-css-' + ID)) { var st = document.createElement('style'); st.id = 'mg-css-' + ID; st.textContent = CSS; document.head.appendChild(st); }
      var lang = ctx.lang === 'ru' ? 'ru' : 'uz', W = L[lang], uid = 'mgso' + (++mountN) + '_';
      root.classList.add('mg-' + ID);
      var best = ctx.best && typeof ctx.best === 'object' ? JSON.parse(JSON.stringify(ctx.best)) : {};
      if (!best.m) best.m = {};
      var level = Math.max(1, ctx.level | 0 || 1), pz = null, t = null, sel = -1, moves = 0, hist = [], t0 = 0, endT = 0, over = false, started = false;
      var timeouts = [], clock = 0, ro = null, dead = false, anims = [], geo = null;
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

      root.innerHTML = defsSVG(uid) + '<div class="so-hud"><span class="so-badge"></span><span class="so-chip">' + W.moves + ': <b class="so-m">0</b></span><span class="so-chip">' + W.time + ': <b class="so-t">0:00</b></span></div>' +
        '<div class="so-tip">' + W.tip + '</div><div class="so-board" role="group"></div>' +
        '<div class="so-row"><button class="so-btn so-u" type="button">' + IC.undo + W.undo + '</button><button class="so-btn so-r" type="button">' + IC.restart + W.restart + '</button></div>';
      var q = function (s) { return root.querySelector(s); };
      var elBadge = q('.so-badge'), elM = q('.so-m'), elT = q('.so-t'), board = q('.so-board'), btnU = q('.so-u'), btnR = q('.so-r');

      function elapsed() { return over ? endT : started ? (Date.now() - t0) / 1000 : 0; }
      function tick() { elT.textContent = fmt(elapsed()); }
      function rng() { return ctx.seed != null && isFinite(ctx.seed) ? mulberry32(((ctx.seed | 0) ^ Math.imul(level, 2654435761)) >>> 0) : Math.random; }

      // sizes: tubes in one row if they fit (each at least 48 px), otherwise two rows
      function measure() {
        var n = t.length, gap = 10, w = Math.min(root.clientWidth || 340, 560);
        var perMax = Math.max(1, Math.floor((w + gap) / (48 + gap)));
        var rows = n <= perMax ? 1 : 2, per = Math.ceil(n / rows);
        var tw = Math.max(44, Math.min(62, Math.floor((w - gap * (per - 1)) / per)));
        var ball = Math.max(30, Math.min(44, tw - 14)), pad = 5, lift = Math.round(ball * 0.75 + 6);
        return { rows: rows, per: per, tw: tw, ball: ball, gap: gap, pad: pad, lift: lift, th: CAP * ball + (CAP - 1) * 3 + pad * 2 + 6 };
      }
      function ballY(g, k) { return g.th - g.pad - 3 - (k + 1) * g.ball - k * 3; }

      function render() {
        geo = measure();
        var g = geo, h = '';
        for (var r = 0; r < g.rows; r++) {
          h += '<div class="so-rowt" style="gap:' + g.gap + 'px">';
          for (var i = r * g.per; i < Math.min(t.length, (r + 1) * g.per); i++) {
            var x = t[i], full = x.length === CAP && uniform(x);
            var lab = W.tube + ' ' + (i + 1) + ': ' + (x.length ? x.map(function (c) { return W.col[c]; }).join(', ') : W.empty);
            h += '<button type="button" class="so-tube' + (i === sel ? ' sel' : '') + (full ? ' full' : '') + '" data-i="' + i + '" aria-label="' + lab + '" aria-pressed="' + (i === sel) + '" style="width:' + g.tw + 'px;height:' + (g.th + g.lift) + 'px">' +
              '<span class="so-glass" style="height:' + g.th + 'px"></span>';
            for (var k = 0; k < x.length; k++) {
              var y = g.lift + ballY(g, k), up = i === sel && k === x.length - 1 ? 2 - y : 0;
              h += '<span class="so-ball" data-k="' + k + '" style="width:' + g.ball + 'px;height:' + g.ball + 'px;margin-left:' + (-g.ball / 2) + 'px;top:' + y + 'px;transform:translateY(' + up + 'px)">' + ballSVG(x[k], uid) + '</span>';
            }
            h += '</button>';
          }
          h += '</div>';
        }
        board.innerHTML = h;
        elM.textContent = moves;
        btnU.disabled = !hist.length || over;
      }

      function finishAnims() { anims.slice().forEach(function (a) { try { a.finish(); } catch (e) { /* ignore */ } }); anims = []; }
      function flyBall(fromRect, i) {
        // animate a copy of the ball from where it was lifted to its new place in tube i
        var tube = board.querySelector('.so-tube[data-i="' + i + '"]');
        var el = tube && tube.querySelector('.so-ball[data-k="' + (t[i].length - 1) + '"]');
        if (!el || !fromRect || !el.animate) return;
        var rr = root.getBoundingClientRect(), to = el.getBoundingClientRect();
        var gh = document.createElement('span'); gh.className = 'so-ghost';
        gh.style.cssText = 'left:' + (to.left - rr.left) + 'px;top:' + (to.top - rr.top) + 'px;width:' + to.width + 'px;height:' + to.height + 'px';
        gh.innerHTML = el.innerHTML; root.appendChild(gh); el.style.visibility = 'hidden';
        var dx = fromRect.left - to.left, dy = fromRect.top - to.top, topY = Math.min(dy, 0) - 18;
        var an = gh.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'translate(' + dx * 0.5 + 'px,' + topY + 'px)', offset: 0.45 }, { transform: 'translate(0,' + Math.min(0, topY + 30) + 'px)', offset: 0.75 }, { transform: 'translate(0,0)' }], { duration: 260, easing: 'ease-in-out' });
        anims.push(an);
        an.onfinish = an.oncancel = function () { gh.remove(); el.style.visibility = ''; var k = anims.indexOf(an); if (k >= 0) anims.splice(k, 1); };
      }

      function newRound(same) {
        var ov = q('.so-over'); if (ov) ov.remove();
        finishAnims();
        if (!same || !pz) pz = makePuzzle(level, rng());
        t = pz.tubes.map(function (x) { return x.slice(); });
        sel = -1; moves = 0; hist = []; over = false; started = false; t0 = Date.now(); endT = 0;
        elBadge.textContent = W.lv + ' ' + level;
        clearInterval(clock); clock = setInterval(tick, 500); tick();
        render();
      }
      function startClock() { if (!started) { started = true; t0 = Date.now(); } }

      function onBoard(e) {
        var b = e.target.closest && e.target.closest('.so-tube'); if (!b || over) return;
        var i = +b.dataset.i;
        startClock();
        if (sel < 0) {
          if (!t[i].length) { shake(i); return; }
          finishAnims(); sel = i; render(); ctx.haptic('light'); ctx.sound('tap'); return;
        }
        if (i === sel) { sel = -1; render(); ctx.haptic('light'); return; }
        if (!canMove(t, sel, i)) {
          sel = -1; render(); shake(i); return;
        }
        var fromEl = board.querySelector('.so-tube[data-i="' + sel + '"] .so-ball[data-k="' + (t[sel].length - 1) + '"]');
        var fromRect = fromEl ? fromEl.getBoundingClientRect() : null;
        finishAnims();
        hist.push(t.map(function (x) { return x.slice(); }));
        t[i].push(t[sel].pop()); moves++; sel = -1;
        render(); flyBall(fromRect, i);
        ctx.haptic('light'); ctx.sound('tap');
        if (solved(t)) win();
      }
      function shake(i) {
        var el = board.querySelector('.so-tube[data-i="' + i + '"]'); if (!el) return;
        el.classList.remove('bad'); void el.offsetWidth; el.classList.add('bad');
        later(function () { el.classList.remove('bad'); }, 380);
        ctx.haptic('error'); ctx.sound('bad');
      }
      board.addEventListener('click', onBoard);
      btnU.addEventListener('click', function () {
        if (over || !hist.length) return;
        finishAnims(); t = hist.pop(); moves++; sel = -1; render(); ctx.haptic('light');
      });
      btnR.addEventListener('click', function () { ctx.haptic('light'); gate(btnR, function () { newRound(true); }); });

      function win() {
        over = true; endT = started ? (Date.now() - t0) / 1000 : 0; clearInterval(clock); clock = 0; tick(); btnU.disabled = true;
        var time = Math.round(endT), opt = pz.sol.length;
        var nst = moves <= opt ? 3 : moves <= Math.ceil(opt * 1.4) ? 2 : 1;
        var score = Math.max(10, Math.round(pz.n * 150 + level * 30 - moves * 6 - time));
        var text = W.mv(moves) + ' · ' + fmt(time);
        var prev = best.m[level], rec = prev == null || moves < prev;
        if (rec) best.m[level] = moves;
        best.lv = Math.max(best.lv | 0, level + 1);
        try { ctx.save(JSON.parse(JSON.stringify(best))); } catch (e) { /* ignore */ }
        ctx.haptic('success'); ctx.sound('win');
        ctx.done({ win: true, level: level, score: score, moves: moves, time: time, text: text });
        later(function () {
          var ov = document.createElement('div'); ov.className = 'so-over';
          ov.innerHTML = '<div class="so-card" role="dialog" aria-live="polite">' + stars(nst) + '<h3>' + W.win + '</h3><p>' + text + '</p>' +
            (prev != null ? '<p style="font-size:13px">' + W.best + ': ' + W.mv(Math.min(prev, moves)) + '</p>' : '') +
            '<div class="so-row"><button class="so-btn so-again" type="button">' + IC.restart + W.again + '</button><button class="so-btn pri so-next" type="button">' + W.next + IC.next + '</button></div></div>';
          root.appendChild(ov);
          var bn = ov.querySelector('.so-next'), ba = ov.querySelector('.so-again');
          bn.addEventListener('click', function () { ctx.haptic('light'); gate(bn, function () { level++; newRound(false); }); });
          ba.addEventListener('click', function () { ctx.haptic('light'); gate(ba, function () { newRound(false); }); });
          var nb = ov.querySelector('.so-next'); try { nb.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
        }, 600);
      }

      var lastW = 0;
      function onResize() { var w = root.clientWidth; if (w && w !== lastW && t) { lastW = w; finishAnims(); render(); } }
      if (window.ResizeObserver) { ro = new ResizeObserver(onResize); ro.observe(root); }
      else window.addEventListener('resize', onResize);

      root.__mg = {
        get level() { return level; }, get colours() { return pz ? pz.n : 0; }, get moves() { return moves; }, get over() { return over; },
        get tubes() { return t ? t.map(function (x) { return x.slice(); }) : []; }, get start() { return pz ? pz.tubes.map(function (x) { return x.slice(); }) : []; },
        get solution() { return pz ? pz.sol.map(function (m) { return m.slice(); }) : []; }, get sel() { return sel; },
        solve: function () { return solve(t, 200000); }, verify: function (tubes) { return solve(tubes, 200000); },
        get layout() { return geo ? { rows: geo.rows, per: geo.per, tw: geo.tw } : null; },
        get running() { return !!clock; }, get gating() { return gating; }, get timers() { return timeouts.length + (clock ? 1 : 0) + anims.length; }
      };
      newRound(false);
      lastW = root.clientWidth;

      return {
        destroy: function () {
          dead = true; clearInterval(clock); clock = 0;
          timeouts.forEach(clearTimeout); timeouts = [];
          anims.slice().forEach(function (a) { try { a.cancel(); } catch (e) { /* ignore */ } }); anims = [];
          if (ro) ro.disconnect(); else window.removeEventListener('resize', onResize);
          board.removeEventListener('click', onBoard);
          root.innerHTML = ''; root.classList.remove('mg-' + ID);
        }
      };
    }
  };
})();
