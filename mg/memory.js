/* Genius Games — mind game "Juftini top" / "Найди пару" (memory pairs).
   Contract: mg/CONTRACT.md. One self-contained module, no dependencies. */
(function () {
  'use strict';
  var MG = window.MG = window.MG || {};
  var ID = 'memory';

  /* ---------- words ---------- */
  var T = {
    uz: {
      level: '{n}-bosqich', tries: 'Urinish', pairs: 'Juft', time: 'Vaqt', restart: 'Qayta boshlash',
      peek: 'Eslab qoling!', hint: 'Bir xil ikkita kartani toping', go: 'Boshladik!',
      win: 'Hammasi topildi!', next: 'Keyingi bosqich', again: 'Qayta', score: 'Ball',
      record: 'Yangi rekord!', best: 'Rekord', res: '{t} urinish · {time}', card: 'karta {n}',
      closed: 'yopiq', board: 'Kartalar'
    },
    ru: {
      level: 'Уровень {n}', tries: 'Попытки', pairs: 'Пары', time: 'Время', restart: 'Заново',
      peek: 'Запоминай!', hint: 'Найди две одинаковые карты', go: 'Поехали!',
      win: 'Все пары найдены!', next: 'Следующий уровень', again: 'Ещё раз', score: 'Очки',
      record: 'Новый рекорд!', best: 'Рекорд', res: '{t} · {time}', card: 'карта {n}',
      closed: 'закрыта', board: 'Карты'
    }
  };
  function ruTries(n) {
    var a = n % 10, b = n % 100;
    var w = (a === 1 && b !== 11) ? 'попытка' : (a >= 2 && a <= 4 && (b < 12 || b > 14)) ? 'попытки' : 'попыток';
    return n + ' ' + w;
  }

  /* ---------- shapes: 16 distinct shapes, each with its own colour ---------- */
  function flower() {
    var s = '';
    for (var k = 0; k < 5; k++) {
      var a = -Math.PI / 2 + k * 2 * Math.PI / 5;
      s += '<circle cx="' + (50 + 23 * Math.cos(a)).toFixed(1) + '" cy="' + (52 + 23 * Math.sin(a)).toFixed(1) + '" r="17"/>';
    }
    return s + '<circle cx="50" cy="52" r="12" fill="#fff6c2" stroke="none"/>';
  }
  var SHAPES = [
    { c: '#ef4444', uz: 'doira', ru: 'круг', d: '<circle cx="50" cy="50" r="35"/>' },
    { c: '#2563eb', uz: 'kvadrat', ru: 'квадрат', d: '<rect x="17" y="17" width="66" height="66" rx="10"/>' },
    { c: '#16a34a', uz: 'uchburchak', ru: 'треугольник', d: '<path d="M50 13 L87 82 H13Z"/>' },
    { c: '#f59e0b', uz: 'yulduz', ru: 'звезда', d: '<path d="M50 9 L61 38 L92 39 L67 58 L76 89 L50 71 L24 89 L33 58 L8 39 L39 38Z"/>' },
    { c: '#ec4899', uz: 'yurak', ru: 'сердце', d: '<path d="M50 86 C14 62 10 34 28 24 C40 17 50 26 50 32 C50 26 60 17 72 24 C90 34 86 62 50 86Z"/>' },
    { c: '#8b5cf6', uz: 'romb', ru: 'ромб', d: '<path d="M50 9 L87 50 L50 91 L13 50Z"/>' },
    { c: '#0d9488', uz: 'plyus', ru: 'плюс', d: '<path d="M37 13 H63 V37 H87 V63 H63 V87 H37 V63 H13 V37 H37Z"/>' },
    { c: '#f97316', uz: 'oy', ru: 'полумесяц', d: '<path d="M60 11 A40 40 0 1 0 60 89 A31 31 0 1 1 60 11Z"/>' },
    { c: '#06b6d4', uz: 'olti burchak', ru: 'шестиугольник', d: '<path d="M50 10 L85 30 L85 70 L50 90 L15 70 L15 30Z"/>' },
    { c: '#84cc16', uz: 'halqa', ru: 'кольцо', d: '<circle cx="50" cy="50" r="28" fill="none" stroke-width="15"/>' },
    { c: '#eab308', uz: 'chaqmoq', ru: 'молния', d: '<path d="M58 8 L22 56 H46 L39 92 L78 42 H55 L62 8Z"/>' },
    { c: '#6366f1', uz: 'tomchi', ru: 'капля', d: '<path d="M50 10 C40 26 20 46 20 63 A30 30 0 0 0 80 63 C80 46 60 26 50 10Z"/>' },
    { c: '#d946ef', uz: 'gul', ru: 'цветок', d: flower() },
    { c: '#fb7185', uz: 'besh burchak', ru: 'пятиугольник', d: '<path d="M50 11 L88 39 L74 85 L26 85 L12 39Z"/>' },
    { c: '#a16207', uz: 'strelka', ru: 'стрелка', d: '<path d="M50 9 L87 47 H64 V90 H36 V47 H13Z"/>' },
    { c: '#64748b', uz: 'bulut', ru: 'облако', d: '<circle cx="33" cy="60" r="18"/><circle cx="54" cy="45" r="23"/><circle cx="72" cy="61" r="16"/><rect x="33" y="58" width="40" height="19" rx="3"/>' }
  ];
  function shapeSvg(k) {
    var s = SHAPES[k];
    return '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false"><g fill="' + s.c + '" stroke="' + s.c +
      '" stroke-width="5" stroke-linejoin="round">' + s.d + '</g></svg>';
  }
  var BACK = '<svg viewBox="0 0 40 40" aria-hidden="true" focusable="false"><path d="M20 6 L23 17 L34 20 L23 23 L20 34 L17 23 L6 20 L17 17Z" fill="rgba(255,255,255,.55)"/></svg>';

  /* ---------- level rules ---------- */
  function layout(lv) {           // [columns, rows]
    if (lv <= 1) return [4, 3];
    if (lv === 2) return [4, 4];
    if (lv === 3) return [5, 4];
    return [6, 4];
  }
  function peekMs(lv) { return lv < 4 ? 0 : Math.max(0, 1500 - (lv - 4) * 300); } // 4:1.5s 5:1.2s … 9+: none
  function hideMs(lv) { return Math.max(480, 820 - lv * 30); }                       // mismatch stays open shorter later

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function fmt(s) { return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }

  /* ---------- styles ---------- */
  var CSS = [
    '.mg-memory{position:relative;width:100%;max-width:520px;min-height:400px;margin:0 auto;display:flex;flex-direction:column;align-items:center;gap:12px;color:var(--ink);-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none}',
    '.mg-memory *{box-sizing:border-box}',
    '.mg-memory .mg-memory__top{width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px}',
    '.mg-memory .mg-memory__lv{background:linear-gradient(135deg,#8f73ff,var(--accent));color:var(--accent-ink);font-weight:900;font-size:15px;border-radius:999px;padding:7px 14px;box-shadow:var(--shadow);white-space:nowrap}',
    '.mg-memory .mg-memory__btn{font:inherit;font-weight:800;font-size:15px;min-height:44px;border-radius:14px;padding:9px 16px;border:0;cursor:pointer;background:var(--accent);color:var(--accent-ink);box-shadow:var(--shadow);touch-action:manipulation;transition:transform .12s}',
    '.mg-memory .mg-memory__btn:active{transform:scale(.96)}',
    '.mg-memory .mg-memory__btn:disabled{opacity:.55;cursor:default;transform:none}',
    '.mg-memory .mg-memory__btn--ghost{background:var(--card);color:var(--ink);border:1px solid var(--line)}',
    '.mg-memory .mg-memory__btn svg{width:16px;height:16px;vertical-align:-3px;margin-right:6px}',
    '.mg-memory .mg-memory__hud{width:100%;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}',
    '.mg-memory .mg-memory__chip{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:6px 8px;text-align:center;box-shadow:var(--shadow);min-width:0}',
    '.mg-memory .mg-memory__chip span{display:block;font-size:12px;font-weight:800;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.mg-memory .mg-memory__chip b{display:block;font-size:19px;font-weight:900;line-height:1.2;font-variant-numeric:tabular-nums}',
    '.mg-memory .mg-memory__msg{min-height:22px;font-weight:800;font-size:15px;color:var(--muted);text-align:center;transition:color .2s}',
    '.mg-memory .mg-memory__msg.is-hot{color:var(--accent)}',
    '.mg-memory .mg-memory__grid{display:grid;gap:7px;width:100%;touch-action:manipulation}',
    '.mg-memory .mg-memory__c{position:relative;aspect-ratio:1;border:0;padding:0;margin:0;background:transparent;cursor:pointer;border-radius:12px;font:inherit;touch-action:manipulation}',
    '.mg-memory .mg-memory__c:focus-visible{outline:3px solid #ffb547;outline-offset:2px}',
    '.mg-memory .mg-memory__b,.mg-memory .mg-memory__f{position:absolute;inset:0;border-radius:12px;display:flex;align-items:center;justify-content:center;transition:transform .13s ease-in;will-change:transform}',
    '.mg-memory .mg-memory__b{background:radial-gradient(circle at 30% 22%,rgba(255,255,255,.28),rgba(255,255,255,0) 55%),linear-gradient(145deg,#8c6dff,#5b3df5);box-shadow:inset 0 0 0 2px rgba(255,255,255,.16),0 3px 8px rgba(70,40,190,.22);transform:scaleX(1);transition-delay:.13s}',
    '.mg-memory .mg-memory__b svg{width:42%;height:42%}',
    '.mg-memory .mg-memory__f{background:var(--card);border:1px solid var(--line);box-shadow:var(--shadow);transform:scaleX(0);transition-delay:0s;padding:14%}',
    '.mg-memory .mg-memory__f svg{width:100%;height:100%;display:block}',
    '.mg-memory .mg-memory__c.is-open .mg-memory__b{transform:scaleX(0);transition-delay:0s}',
    '.mg-memory .mg-memory__c.is-open .mg-memory__f{transform:scaleX(1);transition-delay:.13s;transition-timing-function:ease-out}',
    '.mg-memory .mg-memory__c.is-done .mg-memory__f{border-color:transparent;box-shadow:inset 0 0 0 3px #10b981,0 0 0 3px rgba(16,185,129,.18)}',
    '.mg-memory .mg-memory__c.is-done{animation:mg-memory-pop .42s ease-out .2s both;cursor:default}',
    '.mg-memory .mg-memory__c.is-bad{animation:mg-memory-shake .36s ease-in-out .22s}',
    '.mg-memory .mg-memory__c.is-bad .mg-memory__f{box-shadow:inset 0 0 0 3px #ef4444}',
    '@keyframes mg-memory-pop{0%{transform:scale(1)}45%{transform:scale(1.1)}100%{transform:scale(1)}}',
    '@keyframes mg-memory-shake{0%,100%{transform:translateX(0)}25%{transform:translateX(-5px)}75%{transform:translateX(5px)}}',
    '.mg-memory .mg-memory__over{position:absolute;inset:-6px;display:flex;align-items:center;justify-content:center;padding:16px;z-index:5;animation:mg-memory-fade .22s ease-out}',
    '.mg-memory .mg-memory__over::before{content:"";position:absolute;inset:0;background:var(--bg);opacity:.82;border-radius:20px}',
    '.mg-memory .mg-memory__box{position:relative;background:var(--card);border:1px solid var(--line);border-radius:24px;box-shadow:var(--shadow);padding:20px 18px;width:min(100%,320px);text-align:center;display:flex;flex-direction:column;align-items:center;gap:10px;animation:mg-memory-up .28s ease-out}',
    '.mg-memory .mg-memory__box h3{margin:0;font-size:23px;font-weight:900;line-height:1.15}',
    '.mg-memory .mg-memory__box p{margin:0;font-weight:800;color:var(--muted);font-size:16px}',
    '.mg-memory .mg-memory__score{font-size:15px;font-weight:800;color:var(--muted)}',
    '.mg-memory .mg-memory__score b{font-size:28px;color:var(--ink);font-weight:900;display:block;line-height:1.1}',
    '.mg-memory .mg-memory__rec{background:#fff1c7;color:#8a5a00;font-weight:900;font-size:13px;border-radius:999px;padding:4px 12px}',
    '.mg-memory .mg-memory__acts{display:flex;flex-direction:column;gap:8px;width:100%;margin-top:4px}',
    '.mg-memory .mg-memory__acts .mg-memory__btn{width:100%}',
    '.mg-memory .mg-memory__trophy{width:58px;height:58px}',
    '@keyframes mg-memory-fade{from{opacity:0}to{opacity:1}}',
    '@keyframes mg-memory-up{from{transform:translateY(14px) scale(.96);opacity:0}to{transform:none;opacity:1}}',
    '@media (max-width:380px){.mg-memory .mg-memory__grid{gap:5px}.mg-memory .mg-memory__b,.mg-memory .mg-memory__f,.mg-memory .mg-memory__c{border-radius:10px}.mg-memory .mg-memory__chip b{font-size:17px}}',
    '@media (prefers-reduced-motion:reduce){.mg-memory .mg-memory__b,.mg-memory .mg-memory__f{transition:none}.mg-memory .mg-memory__c.is-done,.mg-memory .mg-memory__c.is-bad,.mg-memory .mg-memory__over,.mg-memory .mg-memory__box{animation:none}}'
  ].join('\n');
  var ICON_RESTART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var TROPHY = '<svg class="mg-memory__trophy" viewBox="0 0 64 64" aria-hidden="true"><path d="M18 8h28v14a14 14 0 0 1-28 0z" fill="#f5b400"/><path d="M18 12H9a9 9 0 0 0 11 12M46 12h9a9 9 0 0 1-11 12" fill="none" stroke="#f5b400" stroke-width="4"/><rect x="28" y="35" width="8" height="10" fill="#e09a00"/><rect x="19" y="45" width="26" height="9" rx="3" fill="#7b5cf0"/><path d="M27 14l3 6 6 1-4.5 4 1 6-5.5-3-5.5 3 1-6L18 21l6-1z" fill="#fff6c2" transform="translate(5 -2) scale(.8)"/></svg>';

  MG[ID] = {
    mount: function (root, ctx) {
      if (!document.getElementById('mg-css-' + ID)) {
        var st = document.createElement('style'); st.id = 'mg-css-' + ID; st.textContent = CSS; document.head.appendChild(st);
      }
      var lang = ctx && ctx.lang === 'ru' ? 'ru' : 'uz';
      var L = T[lang];
      function tr(k, o) { var s = L[k]; if (o) for (var p in o) s = s.split('{' + p + '}').join(o[p]); return s; }
      function noop() {}
      var c = {
        save: (ctx && ctx.save) || noop, done: (ctx && ctx.done) || noop,
        haptic: function (k) { try { if (ctx && ctx.haptic) ctx.haptic(k); } catch (e) { } },
        sound: function (k) { try { if (ctx && ctx.sound) ctx.sound(k); } catch (e) { } }
      };
      var best = (ctx && ctx.best && typeof ctx.best === 'object') ? JSON.parse(JSON.stringify(ctx.best)) : {};
      if (!best.r) best.r = {};
      if (!best.lv) best.lv = 1;
      var level = Math.max(1, Math.floor((ctx && ctx.level) || 1));

      var timers = [], tick = 0, dead = false;
      function later(fn, ms) { var id = setTimeout(function () { timers.splice(timers.indexOf(id), 1); if (!dead) fn(); }, ms); timers.push(id); return id; }
      function clearAll() { timers.forEach(clearTimeout); timers = []; if (tick) { clearInterval(tick); tick = 0; } }

      root.classList.add('mg-' + ID);
      root.innerHTML =
        '<div class="mg-memory__top"><span class="mg-memory__lv"></span>' +
        '<button type="button" class="mg-memory__btn mg-memory__btn--ghost mg-memory__restart">' + ICON_RESTART + tr('restart') + '</button></div>' +
        '<div class="mg-memory__hud">' +
        '<div class="mg-memory__chip"><span>' + tr('tries') + '</span><b class="mg-memory__tries">0</b></div>' +
        '<div class="mg-memory__chip"><span>' + tr('pairs') + '</span><b class="mg-memory__pairs">0</b></div>' +
        '<div class="mg-memory__chip"><span>' + tr('time') + '</span><b class="mg-memory__time">0:00</b></div></div>' +
        '<div class="mg-memory__grid" role="group" aria-label="' + tr('board') + '"></div>' +
        '<div class="mg-memory__msg" aria-live="polite"></div>';
      function q(s) { return root.querySelector(s); }
      var elLv = q('.mg-memory__lv'), elTries = q('.mg-memory__tries'), elPairs = q('.mg-memory__pairs'),
        elTime = q('.mg-memory__time'), grid = q('.mg-memory__grid'), msg = q('.mg-memory__msg');


      /* energy: every round after the first must be paid via ctx.beforeRound() */
      var paying = false;
      function gate(btn, fn) {
        if (paying || dead) return;
        paying = true; if (btn) btn.disabled = true;
        var p;
        try { p = Promise.resolve(ctx && ctx.beforeRound ? ctx.beforeRound() : true); } catch (e) { p = Promise.resolve(false); }
        p.then(function (ok) { return ok; }, function () { return false; }).then(function (ok) {
          paying = false;
          if (dead) return;
          if (btn) btn.disabled = false;
          if (ok === true || (ok && ok !== false)) fn();
        });
      }

      var S = {};           // round state
      var cards = [];       // button elements

      function setMsg(t, hot) { msg.textContent = t; msg.classList.toggle('is-hot', !!hot); }
      function elapsed() { return S.t0 ? Math.floor(((S.t1 || Date.now()) - S.t0) / 1000) : 0; }
      function startClock() {
        if (S.t0) return;
        S.t0 = Date.now();
        tick = setInterval(function () { elTime.textContent = fmt(elapsed()); }, 250);
      }
      function stopClock() { if (tick) { clearInterval(tick); tick = 0; } if (S.t0 && !S.t1) S.t1 = Date.now(); elTime.textContent = fmt(elapsed()); }

      function label(i) {
        var el = cards[i];
        var open = el.classList.contains('is-open');
        el.setAttribute('aria-label', tr('card', { n: i + 1 }) + ', ' + (open ? SHAPES[S.deck[i]][lang] : L.closed));
      }

      function deal() {
        clearAll(); closePanel();
        var lc = layout(level), cols = lc[0], n = lc[0] * lc[1], P = n / 2;
        var rnd = (ctx && typeof ctx.seed === 'number') ? mulberry32((ctx.seed ^ Math.imul(level, 0x9E3779B1)) >>> 0) : Math.random;
        var pool = SHAPES.map(function (_, i) { return i; });
        for (var i = pool.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)); var t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
        var deck = [];
        pool.slice(0, P).forEach(function (k) { deck.push(k, k); });
        for (i = deck.length - 1; i > 0; i--) { j = Math.floor(rnd() * (i + 1)); t = deck[i]; deck[i] = deck[j]; deck[j] = t; }
        S = { deck: deck, P: P, open: [], found: 0, tries: 0, lock: false, t0: 0, t1: 0, over: false, peeking: false, done: [] };
        elLv.textContent = tr('level', { n: level });
        elTries.textContent = '0'; elPairs.textContent = '0 / ' + P; elTime.textContent = '0:00';
        grid.style.gridTemplateColumns = 'repeat(' + cols + ',minmax(0,1fr))';
        grid.style.maxWidth = (cols === 4 ? 340 : cols === 5 ? 390 : 430) + 'px';
        var h = '';
        for (i = 0; i < n; i++) {
          h += '<button type="button" class="mg-memory__c" data-i="' + i + '"><span class="mg-memory__b">' + BACK +
            '</span><span class="mg-memory__f">' + shapeSvg(deck[i]) + '</span></button>';
        }
        grid.innerHTML = h;
        cards = Array.prototype.slice.call(grid.children);
        cards.forEach(function (_, k) { label(k); });
        var pk = peekMs(level);
        if (pk > 0) {
          S.peeking = true; S.lock = true; setMsg(tr('peek'), true);
          later(function () { cards.forEach(function (el) { el.classList.add('is-open'); }); }, 280);
          later(function () {
            cards.forEach(function (el, k) { el.classList.remove('is-open'); label(k); });
            later(function () { S.peeking = false; S.lock = false; setMsg(tr('go'), true); later(function () { if (!S.over) setMsg(tr('hint')); }, 1500); }, 280);
          }, 280 + 260 + pk);
        } else setMsg(tr('hint'));
      }

      function onTap(e) {
        var b = e.target.closest ? e.target.closest('.mg-memory__c') : null;
        if (!b || !grid.contains(b) || S.lock || S.over) return;
        var i = +b.getAttribute('data-i');
        if (b.classList.contains('is-open')) return;
        startClock();
        b.classList.add('is-open'); label(i);
        S.open.push(i);
        c.haptic('light'); c.sound('tap');
        if (S.open.length < 2) return;
        S.tries++; elTries.textContent = S.tries;
        var a = S.open[0], d = S.open[1];
        S.open = [];
        if (S.deck[a] === S.deck[d]) {
          S.found++; S.done.push(a, d);
          cards[a].classList.add('is-done'); cards[d].classList.add('is-done');
          elPairs.textContent = S.found + ' / ' + S.P;
          if (S.found === S.P) finish();
          else c.haptic('success');
        } else {
          S.lock = true;
          cards[a].classList.add('is-bad'); cards[d].classList.add('is-bad');
          later(function () {
            [a, d].forEach(function (k) { cards[k].classList.remove('is-open', 'is-bad'); label(k); });
            S.lock = false;
          }, hideMs(level));
        }
      }

      function finish() {
        S.over = true; stopClock();
        var secs = elapsed(), P = S.P, extra = S.tries - P;
        var score = Math.max(50, Math.round(600 + P * 40 + level * 120 - extra * 22 - secs * 3));
        var key = String(level), prev = best.r[key], rec = !prev || score > prev.sc;
        var changed = false;
        if (rec) { best.r[key] = { t: S.tries, s: secs, sc: score }; changed = true; }
        if (best.lv < level + 1) { best.lv = level + 1; changed = true; }
        if (changed) { try { c.save(JSON.parse(JSON.stringify(best))); } catch (e) { } }
        var text = lang === 'ru' ? tr('res', { t: ruTries(S.tries), time: fmt(secs) }) : tr('res', { t: S.tries, time: fmt(secs) });
        c.haptic('success'); c.sound('win');
        setMsg(tr('win'), true);
        try { c.done({ win: true, level: level, score: score, moves: S.tries, time: secs, text: text }); } catch (e) { }
        later(function () { showPanel(text, score, rec && !!prev, rec ? null : prev); }, 650);
      }

      var panel = null;
      function closePanel() { if (panel) { panel.remove(); panel = null; } }
      function showPanel(text, score, newRec, prev) {
        closePanel();
        panel = document.createElement('div');
        panel.className = 'mg-memory__over';
        panel.innerHTML = '<div class="mg-memory__box" role="dialog" aria-modal="true">' + TROPHY +
          '<h3>' + tr('win') + '</h3><p>' + text + '</p>' +
          '<div class="mg-memory__score">' + tr('score') + '<b>' + score + '</b></div>' +
          (newRec ? '<span class="mg-memory__rec">' + tr('record') + '</span>' : prev ? '<span class="mg-memory__score">' + tr('best') + ': ' + prev.sc + '</span>' : '') +
          '<div class="mg-memory__acts"><button type="button" class="mg-memory__btn mg-memory__next">' + tr('next') + '</button>' +
          '<button type="button" class="mg-memory__btn mg-memory__btn--ghost mg-memory__again">' + tr('again') + '</button></div></div>';
        root.appendChild(panel);
        panel.querySelector('.mg-memory__next').addEventListener('click', function () { c.haptic('light'); gate(this, function () { level++; deal(); }); });
        panel.querySelector('.mg-memory__again').addEventListener('click', function () { c.haptic('light'); gate(this, deal); });
        try { panel.querySelector('.mg-memory__next').focus({ preventScroll: true }); } catch (e) { }
      }

      function onRestart() { c.haptic('light'); gate(rb, deal); }
      grid.addEventListener('click', onTap);
      var rb = q('.mg-memory__restart');
      rb.addEventListener('click', onRestart);

      // test / debug hook (read-only view of the round)
      root.__mg = {
        get level() { return level; }, get deck() { return S.deck.slice(); }, get tries() { return S.tries; },
        get found() { return S.found; }, get peeking() { return S.peeking; }, get locked() { return S.lock; },
        get over() { return S.over; }, get timers() { return timers.length + (tick ? 1 : 0); },
        peekMs: peekMs, layout: layout
      };

      deal();

      return {
        destroy: function () {
          dead = true; clearAll();
          grid.removeEventListener('click', onTap); rb.removeEventListener('click', onRestart);
          closePanel();
          try { delete root.__mg; } catch (e) { }
          root.innerHTML = ''; root.classList.remove('mg-' + ID);
        }
      };
    }
  };
})();
