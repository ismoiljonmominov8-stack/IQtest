/* Genius Games — mind game "Ketma-ketlik" / "Повтори последовательность" (Simon-style colour sequence).
   Contract: mg/CONTRACT.md. One self-contained module, no dependencies. */
(function () {
  'use strict';
  var MG = window.MG = window.MG || {};
  var ID = 'simon';

  var T = {
    uz: {
      level: '{n}-bosqich', len: 'Uzunlik', best: 'Rekord', speed: 'Tezlik', restart: 'Qayta boshlash',
      start: 'Boshlash', tapStart: 'Boshlash uchun bosing', watch: 'Qarang…', repeat: 'Takrorlang',
      right: "To'g'ri!", win: 'Barakalla!', lose: 'Adashdingiz', next: 'Keyingi bosqich', again: 'Qayta',
      score: 'Ball', record: 'Yangi rekord!', resWin: '{n} ta rangni takrorladingiz',
      resLose: '{n} tagacha yetdingiz · maqsad {t}', resLose0: "Boshlang'ich ketma-ketlikda xato · maqsad {t}", pads: 'Rangli tugmalar', goal: 'Maqsad: {t} ta rang'
    },
    ru: {
      level: 'Уровень {n}', len: 'Длина', best: 'Рекорд', speed: 'Скорость', restart: 'Заново',
      start: 'Начать', tapStart: 'Нажми, чтобы начать', watch: 'Смотри…', repeat: 'Повтори',
      right: 'Верно!', win: 'Отлично!', lose: 'Ошибка', next: 'Следующий уровень', again: 'Ещё раз',
      score: 'Очки', record: 'Новый рекорд!', resWin: 'Повторено {n}',
      resLose: 'Дошли до {n} · цель {t}', resLose0: 'Ошибка в первой серии · цель {t}', pads: 'Цветные кнопки', goal: 'Цель: {t}'
    }
  };
  function ruColours(n) {
    var a = n % 10, b = n % 100;
    return n + ' ' + ((a === 1 && b !== 11) ? 'цвет' : (a >= 2 && a <= 4 && (b < 12 || b > 14)) ? 'цвета' : 'цветов');
  }

  /* pads: colour + its own symbol (colour-blind friendly) + tone */
  var PADS = [
    { c1: '#ff6b7d', c2: '#e11d48', uz: 'qizil doira', ru: 'красный круг', f: 330, s: '<circle cx="50" cy="50" r="27"/>' },
    { c1: '#5aa9ff', c2: '#1d6fe0', uz: "ko'k uchburchak", ru: 'синий треугольник', f: 392, s: '<path d="M50 20 L80 74 H20Z" stroke-linejoin="round" stroke-width="7"/>' },
    { c1: '#4ee0a0', c2: '#0e9f66', uz: 'yashil kvadrat', ru: 'зелёный квадрат', f: 494, s: '<rect x="25" y="25" width="50" height="50" rx="7"/>' },
    { c1: '#ffd35a', c2: '#f0a000', uz: 'sariq yulduz', ru: 'жёлтая звезда', f: 587, s: '<path d="M50 17 L58.5 39 L82 40 L63.5 54.5 L70 77 L50 64 L30 77 L36.5 54.5 L18 40 L41.5 39Z" stroke-linejoin="round" stroke-width="4"/>' },
    { c1: '#c09bff', c2: '#7c3aed', uz: 'binafsha romb', ru: 'фиолетовый ромб', f: 659, s: '<path d="M50 18 L80 50 L50 82 L20 50Z" stroke-linejoin="round" stroke-width="5"/>' },
    { c1: '#ffab6b', c2: '#f0640f', uz: "to'q sariq yurak", ru: 'оранжевое сердце', f: 784, s: '<path d="M50 78 C24 60 20 40 33 32 C42 27 50 34 50 39 C50 34 58 27 67 32 C80 40 76 60 50 78Z" stroke-linejoin="round" stroke-width="4"/>' }
  ];

  /* level rules */
  function padCount(lv) { return lv >= 5 ? 6 : 4; }
  function startLen(lv) { return Math.min(12, 2 + lv); }   // 1:3, 2:4, 3:5 …
  function target(lv) { return 5 + lv * 2; }                // 1:7, 2:9, 3:11 …
  function onMs(lv, len) {                                  // light-up time, faster from level 3
    var base = lv < 3 ? 540 : Math.max(250, 540 - (lv - 2) * 50);
    return Math.max(220, base - Math.max(0, len - 4) * 6);
  }
  function gapMs(lv) { return lv < 3 ? 210 : Math.max(100, 210 - (lv - 2) * 18); }

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  var CSS = [
    '.mg-simon{position:relative;width:100%;max-width:520px;min-height:400px;margin:0 auto;display:flex;flex-direction:column;align-items:center;gap:12px;color:var(--ink);-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none}',
    '.mg-simon *{box-sizing:border-box}',
    '.mg-simon .mg-simon__top{width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px}',
    '.mg-simon .mg-simon__lv{background:linear-gradient(135deg,#8f73ff,var(--accent));color:var(--accent-ink);font-weight:900;font-size:15px;border-radius:999px;padding:7px 14px;box-shadow:var(--shadow);white-space:nowrap}',
    '.mg-simon .mg-simon__btn{font:inherit;font-weight:800;font-size:15px;min-height:44px;border-radius:14px;padding:9px 16px;border:0;cursor:pointer;background:var(--accent);color:var(--accent-ink);box-shadow:var(--shadow);touch-action:manipulation;transition:transform .12s}',
    '.mg-simon .mg-simon__btn:active{transform:scale(.96)}',
    '.mg-simon .mg-simon__btn:disabled{opacity:.55;cursor:default;transform:none}',
    '.mg-simon .mg-simon__btn--ghost{background:var(--card);color:var(--ink);border:1px solid var(--line)}',
    '.mg-simon .mg-simon__btn--big{font-size:18px;font-weight:900;padding:12px 34px;min-height:52px;border-radius:18px}',
    '.mg-simon .mg-simon__btn svg{width:16px;height:16px;vertical-align:-3px;margin-right:6px}',
    '.mg-simon .mg-simon__hud{width:100%;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}',
    '.mg-simon .mg-simon__chip{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:6px 8px;text-align:center;box-shadow:var(--shadow);min-width:0}',
    '.mg-simon .mg-simon__chip span{display:block;font-size:12px;font-weight:800;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.mg-simon .mg-simon__chip b{display:block;font-size:19px;font-weight:900;line-height:1.2;font-variant-numeric:tabular-nums;white-space:nowrap}',
    '.mg-simon .mg-simon__chip .mg-simon__spd{display:inline-flex;gap:3px;align-items:flex-end;height:19px;padding-bottom:3px}',
    '.mg-simon .mg-simon__spd i{display:block;width:6px;border-radius:2px;background:var(--line)}',
    '.mg-simon .mg-simon__spd i.on{background:var(--accent)}',
    '.mg-simon .mg-simon__status{min-height:30px;font-weight:900;font-size:20px;text-align:center;transition:color .2s,transform .2s}',
    '.mg-simon .mg-simon__status.is-go{color:var(--accent)}',
    '.mg-simon .mg-simon__status.is-ok{color:#10b981}',
    '.mg-simon .mg-simon__status.is-bad{color:#ef4444}',
    '.mg-simon .mg-simon__prog{width:min(100%,320px);height:10px;border-radius:99px;background:var(--card2);overflow:hidden;border:1px solid var(--line)}',
    '.mg-simon .mg-simon__prog i{display:block;height:100%;width:0;border-radius:99px;background:linear-gradient(90deg,#8f73ff,var(--accent));transition:width .18s}',
    '.mg-simon .mg-simon__pads{display:grid;gap:12px;width:100%;padding:12px;border-radius:28px;background:var(--card2);border:1px solid var(--line);touch-action:manipulation}',
    '.mg-simon .mg-simon__pads.n4{grid-template-columns:repeat(2,minmax(0,1fr));max-width:330px}',
    '.mg-simon .mg-simon__pads.n6{grid-template-columns:repeat(3,minmax(0,1fr));max-width:420px;gap:10px;padding:10px}',
    '.mg-simon .mg-simon__pad{position:relative;aspect-ratio:1;min-width:90px;min-height:90px;border:0;padding:0;margin:0;border-radius:24px;cursor:pointer;font:inherit;',
    'background:linear-gradient(150deg,var(--p1),var(--p2));opacity:.5;filter:saturate(.8) brightness(.92);transform:scale(.96);',
    'box-shadow:inset 0 -5px 0 rgba(0,0,0,.14),0 2px 5px rgba(0,0,0,.12);transition:opacity .1s,filter .1s,transform .12s,box-shadow .12s;touch-action:manipulation}',
    '.mg-simon .mg-simon__pad svg{position:absolute;left:22%;top:22%;width:56%;height:56%;transition:transform .12s}',
    '.mg-simon .mg-simon__pad svg g{fill:rgba(0,0,0,.30);stroke:rgba(0,0,0,.30)}',
    '.mg-simon .mg-simon__pad.is-lit{opacity:1;filter:saturate(1.15) brightness(1.12);transform:scale(1.05);',
    'box-shadow:inset 0 0 0 4px rgba(255,255,255,.75),0 0 0 4px var(--p1),0 0 30px 6px var(--p1);z-index:1}',
    '.mg-simon .mg-simon__pad.is-lit svg{transform:scale(1.1)}',
    '.mg-simon .mg-simon__pad.is-lit svg g{fill:#fff;stroke:#fff}',
    '.mg-simon .mg-simon__pads.is-input .mg-simon__pad{opacity:.72;filter:saturate(.85) brightness(.95)}',
    '.mg-simon .mg-simon__pads.is-input .mg-simon__pad.is-lit{opacity:1;filter:saturate(1.15) brightness(1.12)}',
    '.mg-simon .mg-simon__pad.is-hint{animation:mg-simon-hint .5s ease-in-out 2}',
    '.mg-simon .mg-simon__pad.is-wrong{animation:mg-simon-shake .38s ease-in-out}',
    '.mg-simon .mg-simon__pad:focus-visible{outline:3px solid #ffb547;outline-offset:3px}',
    '@keyframes mg-simon-hint{0%,100%{opacity:.5;transform:scale(.96)}50%{opacity:1;transform:scale(1.06);box-shadow:0 0 0 4px var(--p1),0 0 26px 4px var(--p1)}}',
    '@keyframes mg-simon-shake{0%,100%{transform:translateX(0) scale(.96)}25%{transform:translateX(-7px) scale(.96)}75%{transform:translateX(7px) scale(.96)}}',
    '.mg-simon .mg-simon__foot{min-height:52px;display:flex;align-items:center;justify-content:center;color:var(--muted);font-weight:800;font-size:14px;text-align:center}',
    '.mg-simon .mg-simon__over{position:absolute;inset:-6px;display:flex;align-items:center;justify-content:center;padding:16px;z-index:5;animation:mg-simon-fade .22s ease-out}',
    '.mg-simon .mg-simon__over::before{content:"";position:absolute;inset:0;background:var(--bg);opacity:.82;border-radius:20px}',
    '.mg-simon .mg-simon__box{position:relative;background:var(--card);border:1px solid var(--line);border-radius:24px;box-shadow:var(--shadow);padding:20px 18px;width:min(100%,320px);text-align:center;display:flex;flex-direction:column;align-items:center;gap:10px;animation:mg-simon-up .28s ease-out}',
    '.mg-simon .mg-simon__box h3{margin:0;font-size:23px;font-weight:900;line-height:1.15}',
    '.mg-simon .mg-simon__box p{margin:0;font-weight:800;color:var(--muted);font-size:16px}',
    '.mg-simon .mg-simon__score{font-size:15px;font-weight:800;color:var(--muted)}',
    '.mg-simon .mg-simon__score b{font-size:28px;color:var(--ink);font-weight:900;display:block;line-height:1.1}',
    '.mg-simon .mg-simon__rec{background:#fff1c7;color:#8a5a00;font-weight:900;font-size:13px;border-radius:999px;padding:4px 12px}',
    '.mg-simon .mg-simon__acts{display:flex;flex-direction:column;gap:8px;width:100%;margin-top:4px}',
    '.mg-simon .mg-simon__acts .mg-simon__btn{width:100%}',
    '.mg-simon .mg-simon__ico{width:58px;height:58px}',
    '@keyframes mg-simon-fade{from{opacity:0}to{opacity:1}}',
    '@keyframes mg-simon-up{from{transform:translateY(14px) scale(.96);opacity:0}to{transform:none;opacity:1}}',
    '@media (max-width:380px){.mg-simon .mg-simon__pads.n6{gap:8px;padding:8px}.mg-simon .mg-simon__chip b{font-size:17px}}',
    '@media (prefers-reduced-motion:reduce){.mg-simon .mg-simon__pad,.mg-simon .mg-simon__pad svg{transition:none}.mg-simon .mg-simon__over,.mg-simon .mg-simon__box{animation:none}}'
  ].join('\n');
  var ICON_RESTART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var TROPHY = '<svg class="mg-simon__ico" viewBox="0 0 64 64" aria-hidden="true"><path d="M18 8h28v14a14 14 0 0 1-28 0z" fill="#f5b400"/><path d="M18 12H9a9 9 0 0 0 11 12M46 12h9a9 9 0 0 1-11 12" fill="none" stroke="#f5b400" stroke-width="4"/><rect x="28" y="35" width="8" height="10" fill="#e09a00"/><rect x="19" y="45" width="26" height="9" rx="3" fill="#7b5cf0"/></svg>';
  var OOPS = '<svg class="mg-simon__ico" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="26" fill="#ffd35a"/><circle cx="23" cy="27" r="3.5" fill="#5b3a00"/><circle cx="41" cy="27" r="3.5" fill="#5b3a00"/><path d="M22 44 Q32 37 42 44" fill="none" stroke="#5b3a00" stroke-width="3.5" stroke-linecap="round"/></svg>';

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

      var timers = [], dead = false, token = 0;
      function later(fn, ms) { var id = setTimeout(function () { var k = timers.indexOf(id); if (k >= 0) timers.splice(k, 1); if (!dead) fn(); }, ms); timers.push(id); return id; }
      function clearAll() { timers.forEach(clearTimeout); timers = []; token++; }

      /* ---- audio: created only after a user tap ---- */
      var ac = null;
      function audio() {
        if (dead) return null;
        try {
          if (!ac) { var A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ac = new A(); }
          if (ac.state === 'suspended' && ac.resume) ac.resume().catch(function () { });
          return ac;
        } catch (e) { return null; }
      }
      function tone(freq, dur, type, vol) {
        if (!ac) return;
        try {
          var t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
          o.type = type || 'sine'; o.frequency.value = freq;
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(vol || 0.16, t + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
          o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
        } catch (e) { }
      }

      root.classList.add('mg-' + ID);
      root.innerHTML =
        '<div class="mg-simon__top"><span class="mg-simon__lv"></span>' +
        '<button type="button" class="mg-simon__btn mg-simon__btn--ghost mg-simon__restart">' + ICON_RESTART + tr('restart') + '</button></div>' +
        '<div class="mg-simon__hud">' +
        '<div class="mg-simon__chip"><span>' + tr('len') + '</span><b class="mg-simon__len">0</b></div>' +
        '<div class="mg-simon__chip"><span>' + tr('best') + '</span><b class="mg-simon__best">0</b></div>' +
        '<div class="mg-simon__chip"><span>' + tr('speed') + '</span><b><span class="mg-simon__spd"></span></b></div></div>' +
        '<div class="mg-simon__status" aria-live="polite"></div>' +
        '<div class="mg-simon__prog" aria-hidden="true"><i></i></div>' +
        '<div class="mg-simon__pads" role="group" aria-label="' + tr('pads') + '"></div>' +
        '<div class="mg-simon__foot"></div>';
      function q(s) { return root.querySelector(s); }
      var elLv = q('.mg-simon__lv'), elLen = q('.mg-simon__len'), elBest = q('.mg-simon__best'), elSpd = q('.mg-simon__spd'),
        elSt = q('.mg-simon__status'), elProg = q('.mg-simon__prog i'), padsEl = q('.mg-simon__pads'), foot = q('.mg-simon__foot');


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

      var rb = q('.mg-simon__restart');
      var S = {}, pads = [], rnd = Math.random, panel = null;

      function status(t, cls) { elSt.textContent = t; elSt.className = 'mg-simon__status' + (cls ? ' ' + cls : ''); }
      function prog() { elProg.style.width = (S.seq.length ? Math.round(S.pos / S.seq.length * 100) : 0) + '%'; }
      function hud() {
        elLen.textContent = S.seq.length + ' / ' + S.target;
        var b = best.r[String(level)] || 0; elBest.textContent = b;
      }
      function setLit(i, on) { if (pads[i]) pads[i].classList.toggle('is-lit', on); }
      function allOff() { pads.forEach(function (p) { p.classList.remove('is-lit', 'is-hint', 'is-wrong'); }); }

      function build() {
        clearAll(); closePanel();
        var n = padCount(level);
        rnd = (ctx && typeof ctx.seed === 'number') ? mulberry32((ctx.seed ^ Math.imul(level, 0x85EBCA6B)) >>> 0) : Math.random;
        S = { n: n, seq: [], pos: 0, state: 'idle', target: target(level), start: startLen(level), t0: 0 };
        elLv.textContent = tr('level', { n: level });
        var spd = Math.min(5, 1 + Math.max(0, level - 2)), sh = '';
        for (var k = 1; k <= 5; k++) sh += '<i class="' + (k <= spd ? 'on' : '') + '" style="height:' + (5 + k * 3) + 'px"></i>';
        elSpd.innerHTML = sh;
        padsEl.className = 'mg-simon__pads n' + n;
        var h = '';
        for (var i = 0; i < n; i++) {
          var p = PADS[i];
          h += '<button type="button" class="mg-simon__pad" data-i="' + i + '" aria-label="' + p[lang] + '" style="--p1:' + p.c1 + ';--p2:' + p.c2 + '">' +
            '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false"><g>' + p.s + '</g></svg></button>';
        }
        padsEl.innerHTML = h;
        pads = Array.prototype.slice.call(padsEl.children);
        hud(); prog();
        status(tr('tapStart'));
        foot.innerHTML = '<button type="button" class="mg-simon__btn mg-simon__btn--big mg-simon__go">' + tr('start') + '</button>';
        foot.querySelector('.mg-simon__go').addEventListener('click', function () { audio(); c.haptic('light'); begin(); });
      }

      function begin() {
        clearAll(); closePanel(); allOff();
        S.seq = []; S.pos = 0; S.t0 = Date.now();
        for (var i = 0; i < S.start; i++) S.seq.push(Math.floor(rnd() * S.n));
        foot.textContent = tr('goal', { t: S.target });
        hud(); playSeq();
      }

      function playSeq() {
        var my = ++token, k = 0, len = S.seq.length;
        S.state = 'show'; S.pos = 0; prog();
        padsEl.classList.remove('is-input');
        status(tr('watch'));
        function step() {
          if (my !== token) return;
          if (k >= len) {
            later(function () {
              if (my !== token) return;
              S.state = 'input'; padsEl.classList.add('is-input'); status(tr('repeat'), 'is-go');
            }, 120);
            return;
          }
          var i = S.seq[k], on = onMs(level, len);
          setLit(i, true); tone(PADS[i].f, on / 1000 + 0.05);
          later(function () {
            setLit(i, false);
            later(function () { k++; step(); }, gapMs(level));
          }, on);
        }
        later(step, 650);
      }

      var flashT = {};
      function flash(i) {
        setLit(i, true); tone(PADS[i].f, 0.22);
        if (flashT[i]) { clearTimeout(flashT[i]); var x = timers.indexOf(flashT[i]); if (x >= 0) timers.splice(x, 1); }
        flashT[i] = later(function () { setLit(i, false); flashT[i] = 0; }, 190);
      }

      function onTap(e) {
        var b = e.target.closest ? e.target.closest('.mg-simon__pad') : null;
        if (!b || !padsEl.contains(b)) return;
        audio();
        if (S.state !== 'input') return;
        var i = +b.getAttribute('data-i');
        var want = S.seq[S.pos];
        if (i !== want) { fail(i, want); return; }
        flash(i); c.haptic('light');
        S.pos++; prog();
        if (S.pos < S.seq.length) return;
        // whole sequence repeated
        if (S.seq.length >= S.target) { win(); return; }
        S.state = 'wait'; padsEl.classList.remove('is-input');
        status(tr('right'), 'is-ok');
        var my = token;
        later(function () {
          if (my !== token) return;
          S.seq.push(Math.floor(rnd() * S.n)); hud(); playSeq();
        }, 700);
      }

      function record(v) {
        var key = String(level), changed = false;
        if (!(best.r[key] >= v)) { best.r[key] = v; changed = true; }
        return changed;
      }

      function fail(i, want) {
        S.state = 'over'; token++; padsEl.classList.remove('is-input');
        var got = Math.max(0, S.seq.length - 1);                 // longest sequence fully repeated
        if (S.seq.length - 1 < S.start) got = 0;
        var secs = Math.round((Date.now() - S.t0) / 1000);
        pads[i].classList.add('is-wrong'); pads[want].classList.add('is-hint');
        tone(140, 0.35, 'square', 0.09);
        c.haptic('error'); c.sound('bad');
        status(tr('lose'), 'is-bad');
        var rec = got > 0 && record(got);
        if (rec) { try { c.save(JSON.parse(JSON.stringify(best))); } catch (e) { } }
        var score = got * 15 + (got ? level * 10 : 0);
        var text = tr(got ? 'resLose' : 'resLose0', { n: got, t: S.target });
        try { c.done({ win: false, level: level, score: score, moves: got, time: secs, text: text }); } catch (e) { }
        hud(); foot.textContent = '';
        later(function () { showPanel(false, text, score, rec); }, 1150);
      }

      function win() {
        S.state = 'over'; token++; padsEl.classList.remove('is-input');
        var secs = Math.round((Date.now() - S.t0) / 1000), len = S.seq.length;
        var rec = record(len), changed = rec;
        if (best.lv < level + 1) { best.lv = level + 1; changed = true; }
        if (changed) { try { c.save(JSON.parse(JSON.stringify(best))); } catch (e) { } }
        var score = level * 100 + len * 20;
        var text = lang === 'ru' ? tr('resWin', { n: ruColours(len) }) : tr('resWin', { n: len });
        c.haptic('success'); c.sound('win');
        status(tr('win'), 'is-ok');
        [523, 659, 784].forEach(function (f, k) { later(function () { tone(f, 0.18, 'triangle', 0.12); }, 220 + k * 120); });
        var my = token;
        later(function () { if (my === token) pads.forEach(function (p) { p.classList.add('is-lit'); }); }, 200);
        later(function () { if (my === token) allOff(); }, 650);
        try { c.done({ win: true, level: level, score: score, moves: len, time: secs, text: text }); } catch (e) { }
        hud(); foot.textContent = '';
        later(function () { showPanel(true, text, score, rec); }, 900);
      }

      function closePanel() { if (panel) { panel.remove(); panel = null; } }
      function showPanel(won, text, score, rec) {
        closePanel();
        panel = document.createElement('div');
        panel.className = 'mg-simon__over';
        panel.innerHTML = '<div class="mg-simon__box" role="dialog" aria-modal="true">' + (won ? TROPHY : OOPS) +
          '<h3>' + tr(won ? 'win' : 'lose') + '</h3><p>' + text + '</p>' +
          '<div class="mg-simon__score">' + tr('score') + '<b>' + score + '</b></div>' +
          (rec ? '<span class="mg-simon__rec">' + tr('record') + '</span>' : '') +
          '<div class="mg-simon__acts">' +
          (won ? '<button type="button" class="mg-simon__btn mg-simon__next">' + tr('next') + '</button>' : '') +
          '<button type="button" class="mg-simon__btn ' + (won ? 'mg-simon__btn--ghost ' : '') + 'mg-simon__again">' + tr('again') + '</button></div></div>';
        root.appendChild(panel);
        var nx = panel.querySelector('.mg-simon__next');
        if (nx) nx.addEventListener('click', function () { audio(); c.haptic('light'); gate(nx, function () { level++; build(); begin(); }); });
        panel.querySelector('.mg-simon__again').addEventListener('click', function () { audio(); c.haptic('light'); gate(this, function () { build(); begin(); }); });
        try { (nx || panel.querySelector('.mg-simon__again')).focus({ preventScroll: true }); } catch (e) { }
      }

      function onRestart() { audio(); c.haptic('light'); if (S.state === 'idle') return; gate(rb, function () { build(); begin(); }); }
      padsEl.addEventListener('click', onTap);
      rb.addEventListener('click', onRestart);

      root.__mg = {
        get level() { return level; }, get seq() { return S.seq.slice(); }, get pos() { return S.pos; },
        get state() { return S.state; }, get target() { return S.target; }, get pads() { return S.n; },
        get timers() { return timers.length; }, get audio() { return !!ac; },
        startLen: startLen, targetFor: target, padCount: padCount, onMs: onMs
      };

      build();

      return {
        destroy: function () {
          dead = true; clearAll();
          padsEl.removeEventListener('click', onTap); rb.removeEventListener('click', onRestart);
          closePanel();
          if (ac) { try { ac.close(); } catch (e) { } ac = null; }
          try { delete root.__mg; } catch (e) { }
          root.innerHTML = ''; root.classList.remove('mg-' + ID);
        }
      };
    }
  };
})();
