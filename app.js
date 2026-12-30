/* Genius Games — Telegram Mini App */
(function () {
  'use strict';

  /* ======== SETTINGS ======== */
  const CONFIG = {
    API_URL: 'https://sralcnznpcgnqwdbxmeu.supabase.co/functions/v1/iq',  // your Supabase server function
    APP_LINK: 'https://t.me/IQvsAIbot',   // short link used when sharing
    MIN_NORM_N: 300          // results needed before the score uses real data
  };
  // Used until enough real results exist. These are educated guesses, not measured.
  const FALLBACK = { full: { mean: 17, sd: 6, rel: 0.85 }, quick: { mean: 8.5, sd: 3.2, rel: 0.75 } };
  /* ============================================================================ */

  const G = window.IQGen, L = window.I18N;
  const tg = window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData !== undefined ? window.Telegram.WebApp : null;
  const app = document.getElementById('app');
  const inTg = !!(tg && tg.platform && tg.platform !== 'unknown');

  const store = {
    get(k, d) { try { const v = localStorage.getItem('iq.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('iq.' + k, JSON.stringify(v)); } catch (e) { /* ignore */ } }
  };

  const tgLang = tg && tg.initDataUnsafe && tg.initDataUnsafe.user && tg.initDataUnsafe.user.language_code;
  const S = {
    lang: store.get('lang', tgLang === 'ru' ? 'ru' : 'uz'),
    screen: 'menu', mode: null, ptype: null, items: [], answers: [], idx: 0,
    start: 0, deadline: 0, timer: null, memTimer: null, revealed: false,
    age: store.get('age', null), result: null,
    showName: store.get('showName', false), theme: store.get('theme', 'auto'), ranked: false, attempt: null, startNote: null,
    boardMode: 'full', board: null, boardErr: false, boardAt: null, boardTimer: null, boardBusy: false,
    // tournament: room view, room chat, game chats (by game id), games already opened, muted names
    tn: null, tnId: null, tnMsgs: [], tnSince: 0, gMsgs: {}, gSince: {}, tnOpened: new Set(), tnMute: new Set(), chatSeen: {}, chatOpen: {},
    wg: {}, wPolls: new Set(), watch: null, lvNames: {}, frSeq: 0,   // watched tournament games: latest view by id, ids being followed, the one shown big
    // profile: name + character (null until made), first-open form, results shown on the profile page
    pf: null, pfState: 'idle', pfTg: '', ob: null, pfStats: null, pfEdit: null, scn: null
  };
  // Login data is trusted only inside a real Telegram window (app webview or web.telegram.org frame).
  // A copied link that carries someone else's #tgWebAppData opened in a browser is treated as a guest.
  const realTg = !!(window.TelegramWebviewProxy || window.external && 'notify' in window.external || window.parent !== window);
  const initData = (realTg && tg && tg.initData) || '';

  // Knowledge quizzes (capitals, flags): 15 questions, 3 text answers, server-made questions.
  const isGeo = it => it && typeof it.type === 'string' && (it.type.indexOf('geo') === 0 || it.type.indexOf('flag') === 0 || it.type.indexOf('map') === 0);
  const QUIZ_MODES = ['geo', 'flag', 'map'];
  const isQuizMode = m => QUIZ_MODES.indexOf(m) >= 0;
  const geoClass = r => r >= 14 ? 'gc4' : r >= 10 ? 'gc3' : r >= 6 ? 'gc2' : 'gc1';
  const GEO_SEC = 150;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function t(k, p) {
    let s = (L[S.lang] && L[S.lang][k]) || L.uz[k] || k;
    if (p) Object.keys(p).forEach(x => { s = s.split('{' + x + '}').join(p[x]); });
    return s;
  }
  const haptic = (kind, v) => { try { tg && tg.HapticFeedback && tg.HapticFeedback[kind](v); } catch (e) { /* ignore */ } };

  /* ---------------- Drawing ---------------- */
  function poly(cx, cy, r, n, rot) {
    const p = [];
    for (let i = 0; i < n; i++) { const a = rot + i * 2 * Math.PI / n; p.push((cx + r * Math.cos(a)).toFixed(1) + ',' + (cy + r * Math.sin(a)).toFixed(1)); }
    return p.join(' ');
  }
  function shapeSVG(shape, cx, cy, r, cls) {
    switch (shape) {
      case 'circle': return `<circle class="${cls}" cx="${cx}" cy="${cy}" r="${(r * 0.9).toFixed(1)}"/>`;
      case 'square': { const h = r * 0.8; return `<rect class="${cls}" x="${(cx - h).toFixed(1)}" y="${(cy - h).toFixed(1)}" width="${(2 * h).toFixed(1)}" height="${(2 * h).toFixed(1)}"/>`; }
      case 'triangle': return `<polygon class="${cls}" points="${poly(cx, cy + r * 0.15, r * 1.05, 3, -Math.PI / 2)}"/>`;
      case 'diamond': return `<polygon class="${cls}" points="${poly(cx, cy, r * 1.02, 4, -Math.PI / 2)}"/>`;
      case 'pentagon': return `<polygon class="${cls}" points="${poly(cx, cy + r * 0.05, r, 5, -Math.PI / 2)}"/>`;
      case 'hexagon': return `<polygon class="${cls}" points="${poly(cx, cy, r * 0.95, 6, 0)}"/>`;
    }
    return '';
  }
  const LAYOUT = { 1: [[.5, .5]], 2: [[.29, .5], [.71, .5]], 3: [[.5, .29], [.28, .71], [.72, .71]], 4: [[.29, .29], [.71, .29], [.29, .71], [.71, .71]] };
  const FILLCLS = { empty: 'f0', striped: 'f1', solid: 'f2' };
  function cellSVG(at, ox, oy, s) {
    const r = s * (at.count === 1 ? 0.3 : 0.15);
    return LAYOUT[at.count].map(([px, py]) => {
      const cx = ox + px * s, cy = oy + py * s;
      let out = shapeSVG(at.shape, cx, cy, r, FILLCLS[at.fill]);
      if (at.mark === 'dot') out += `<circle class="mk" cx="${cx}" cy="${cy}" r="${(r * 0.3).toFixed(1)}"/>`;
      if (at.mark === 'bar') out += `<rect class="mk" x="${(cx - r * 0.5).toFixed(1)}" y="${(cy - r * 0.14).toFixed(1)}" width="${r.toFixed(1)}" height="${(r * 0.28).toFixed(1)}" rx="1"/>`;
      return out;
    }).join('');
  }
  function matrixSVG(cells) {
    let out = '<svg class="matrix" viewBox="0 0 306 306" role="img">';
    for (let i = 0; i < 9; i++) {
      const x = 3 + (i % 3) * 100, y = 3 + Math.floor(i / 3) * 100;
      if (i < 8) out += `<rect class="cellbox" x="${x}" y="${y}" width="100" height="100"/>` + cellSVG(cells[i], x, y, 100);
      else out += `<rect class="cellq" x="${x + 6}" y="${y + 6}" width="88" height="88" rx="8"/><text class="qmark" x="${x + 50}" y="${y + 62}">?</text>`;
    }
    return out + '</svg>';
  }
  const cellOnly = at => `<svg viewBox="0 0 100 100">${cellSVG(at, 0, 0, 100)}</svg>`;
  function polySVG(cells, size) {
    const w = Math.max(...cells.map(p => p[0])) + 1, h = Math.max(...cells.map(p => p[1])) + 1;
    const u = Math.min(78 / w, 78 / h, size || 22), ox = (100 - w * u) / 2, oy = (100 - h * u) / 2;
    return `<svg viewBox="0 0 100 100">${cells.map(([x, y]) => `<rect class="pc" x="${(ox + x * u).toFixed(1)}" y="${(oy + y * u).toFixed(1)}" width="${u.toFixed(1)}" height="${u.toFixed(1)}" rx="2"/>`).join('')}</svg>`;
  }
  function dotsSVG(o) {
    const sides = { triangle: 3, square: 4, pentagon: 5, hexagon: 6 }[o.shape];
    let out = `<svg viewBox="0 0 100 100">${shapeSVG(o.shape, 50, 52, 40, 'f0')}`;
    const rr = o.dots === 1 ? 0 : 12 + o.dots * 1.2, cy = o.shape === 'triangle' ? 62 : 52;
    for (let i = 0; i < o.dots; i++) {
      const a = -Math.PI / 2 + i * 2 * Math.PI / o.dots;
      out += `<circle class="dot" cx="${(50 + rr * Math.cos(a)).toFixed(1)}" cy="${(cy + rr * Math.sin(a)).toFixed(1)}" r="4.6"/>`;
    }
    return out + `<desc>${sides}</desc></svg>`;
  }
  const SYM = { '▲': 's1', '●': 's2', '■': 's3', '◆': 's4' };
  const tok = x => SYM[x] ? `<span class="sym ${SYM[x]}">${x}</span>` : `<span class="op">${esc(x)}</span>`;

  function stimulusHTML(it, review) {
    if (it.data && it.data.flag) return `<div class="stim flagbox"><img src="${esc(it.data.flag)}" alt=""></div>`;
    if (it.data && it.data.map) return `<div class="stim mapbox"><img src="${esc(it.data.map)}" alt=""></div>`;
    switch (it.type) {
      case 'matrix': return `<div class="stim">${matrixSVG(it.data.cells)}</div>`;
      case 'series': return `<div class="stim series">${it.data.shown.map(n => `<span class="num">${n}</span>`).join('')}<span class="num q">?</span></div>`;
      case 'rotation': return `<div class="stim"><div class="poly-orig">${polySVG(it.data.shape)}</div></div>`;
      case 'odd': return '';
      case 'algebra': return `<div class="stim eqs">${it.data.eqs.map(e => `<div class="eq">${e.map(tok).join('')}</div>`).join('')}<div class="eq ask">${tok(it.data.ask)}<span class="op">=</span><span class="op">?</span></div></div>`;
      case 'memory': {
        if (S.revealed || review) return '';
        return `<div class="stim memshow">${it.data.digits.map(d => `<span class="num big">${d}</span>`).join('')}<div class="membar"><i style="animation-duration:${it.data.showMs}ms"></i></div></div>`;
      }
    }
    return '';
  }
  function optionInner(it, o) {
    if (isGeo(it)) return `<span class="optgeo">${esc(o[S.lang] || o.uz)}</span>`;
    switch (it.type) {
      case 'matrix': return cellOnly(o);
      case 'series': case 'algebra': return `<span class="optnum">${o}</span>`;
      case 'rotation': return polySVG(o);
      case 'odd': return o.kind === 'cell' ? cellOnly(o.at) : o.kind === 'dots' ? dotsSVG(o) : polySVG(o.cells);
      case 'memory': return `<span class="optnum mono">${o.join(' ')}</span>`;
    }
    return '';
  }
  function promptText(it) {
    if (isGeo(it)) return esc(it.data.q[S.lang] || it.data.q.uz);
    if (it.type === 'algebra') return t('p_algebra', { s: it.data.ask });
    if (it.type === 'memory') return S.revealed ? t(it.data.reverse ? 'p_memRev' : 'p_mem') : t('p_memShow');
    return t('p_' + it.type);
  }
  function optionsHTML(it, chosen, mode) {
    // mode: 'pick' | 'feedback' | 'review'
    if (it.type === 'memory' && !S.revealed && mode === 'pick') return '';
    const cols = isGeo(it) ? 'c1' : it.options.length === 6 ? 'c3' : (it.type === 'memory' || it.type === 'series' || it.type === 'algebra') ? 'c2' : 'c4';
    return `<div class="opts ${cols} t-${it.type}">${it.options.map((o, i) => {
      let st = '';
      if (mode === 'pick' && chosen === i) st = ' sel';
      if (mode !== 'pick') { if (i === it.answer) st = ' ok'; else if (chosen === i) st = ' no'; }
      return `<button class="opt${st}" data-act="pick" data-i="${i}" ${mode !== 'pick' ? 'disabled' : ''} aria-label="${i + 1}">${optionInner(it, o)}<b class="lbl">${'ABCDEF'[i]}</b></button>`;
    }).join('')}</div>`;
  }
  function explainText(it) {
    const e = it.explain;
    if (isGeo(it)) return e ? (e[S.lang] || e.uz) : '';
    switch (it.type) {
      case 'matrix': return e.rules.map(([a, r]) => `${t('a_' + a)}: ${t('r_' + r)}`).join('; ') + '.';
      case 'series': return t('s_' + e.fam, e.params);
      case 'rotation': return t('x_rot', { deg: e.deg, near: e.near ? t('x_rotNear') : '' });
      case 'odd': return e.fam === 'count' ? t('x_oddCount', { n: e.n, m: e.m }) : e.fam === 'sides' ? t('x_oddSides') : t('x_oddChiral');
      case 'algebra': return t('x_alg', { v: e.vals.map(v => v[0] + ' = ' + v[1]).join(', ') });
      case 'memory': return t('x_mem', { s: e.digits.join(' ') });
    }
    return '';
  }

  function typeIcon(type) {
    const ic = {
      matrix: `<svg viewBox="0 0 40 40"><rect class="cellbox" x="2" y="2" width="36" height="36"/><path class="cellbox" d="M14 2v36M26 2v36M2 14h36M2 26h36"/><circle class="f2" cx="8" cy="8" r="3.5"/><rect class="f0" x="17" y="17" width="6" height="6"/><text class="qmark sm" x="32" y="35">?</text></svg>`,
      series: `<svg viewBox="0 0 40 40"><text class="ictext" x="20" y="25">2·4·8</text></svg>`,
      rotation: `<svg viewBox="0 0 40 40"><path class="pc" d="M8 8h8v8H8zM16 8h8v8h-8zM16 16h8v8h-8zM16 24h8v8h-8z"/><path class="arc" d="M30 10a12 12 0 0 1 2 14"/></svg>`,
      odd: `<svg viewBox="0 0 40 40"><circle class="f0" cx="11" cy="11" r="6"/><circle class="f0" cx="29" cy="11" r="6"/><circle class="f0" cx="11" cy="29" r="6"/><rect class="f2" x="23" y="23" width="12" height="12"/></svg>`,
      algebra: `<svg viewBox="0 0 40 40"><text class="ictext" x="20" y="25">▲+●</text></svg>`,
      memory: `<svg viewBox="0 0 40 40"><rect class="cellq" x="4" y="9" width="32" height="22" rx="5"/><text class="ictext" x="20" y="25">739</text></svg>`
    };
    return ic[type];
  }

  function bellSVG(iq) {
    const W = 320, H = 120, x = v => 10 + (v - 55) / 90 * (W - 20), y = z => H - 24 - Math.exp(-z * z / 2) * (H - 40);
    let curve = '', fill = '';
    for (let v = 55; v <= 145; v += 1) {
      const p = x(v).toFixed(1) + ',' + y((v - 100) / 15).toFixed(1);
      curve += (v === 55 ? 'M' : 'L') + p;
      if (v <= iq) fill += (v === 55 ? 'M' + x(55).toFixed(1) + ',' + (H - 24) + 'L' : 'L') + p;
    }
    fill += `L${x(iq).toFixed(1)},${H - 24}Z`;
    const ticks = [70, 85, 100, 115, 130].map(v => `<text class="tick" x="${x(v).toFixed(1)}" y="${H - 6}">${v}</text><line class="tickline" x1="${x(v).toFixed(1)}" x2="${x(v).toFixed(1)}" y1="${H - 24}" y2="${H - 20}"/>`).join('');
    return `<svg class="bell" viewBox="0 0 ${W} ${H}"><path class="bellfill" d="${fill}"/><path class="bellline" d="${curve}"/><line class="base" x1="10" x2="${W - 10}" y1="${H - 24}" y2="${H - 24}"/>${ticks}<line class="marker" x1="${x(iq).toFixed(1)}" x2="${x(iq).toFixed(1)}" y1="14" y2="${H - 24}"/><circle class="markerdot" cx="${x(iq).toFixed(1)}" cy="${y((iq - 100) / 15).toFixed(1)}" r="5"/></svg>`;
  }

  /* ---------------- Scoring ---------------- */
  function invNorm(p) {
    const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239],
      b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572],
      c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783],
      d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416], pl = 0.02425;
    let q, r;
    if (p < pl) { q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
    if (p > 1 - pl) { q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
    q = p - 0.5; r = q * q;
    return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  }
  function normCdf(z) {
    const k = 1 / (1 + 0.2316419 * Math.abs(z)), dd = 0.3989423 * Math.exp(-z * z / 2);
    const p = dd * k * (0.3193815 + k * (-0.3565638 + k * (1.781478 + k * (-1.821256 + k * 1.330274))));
    return z > 0 ? 1 - p : p;
  }
  function computeIQ(raw, mode, hist) {
    const fb = FALLBACK[mode];
    const N = hist ? hist.reduce((s, h) => s + h.n, 0) : 0;
    let z, pct, cal = false;
    if (hist && N >= CONFIG.MIN_NORM_N) {
      let below = 0, eq = 0;
      hist.forEach(h => { if (h.raw < raw) below += h.n; else if (h.raw === raw) eq += h.n; });
      let p = (below + eq / 2) / N;
      p = Math.min(Math.max(p, 0.5 / N), 1 - 0.5 / N);
      z = invNorm(p); pct = p * 100; cal = true;
    } else {
      z = (raw - fb.mean) / fb.sd;
    }
    const iq = Math.round(Math.min(145, Math.max(55, 100 + 15 * z)));
    if (!cal) pct = normCdf((iq - 100) / 15) * 100;
    const half = Math.round(1.645 * 15 * Math.sqrt(1 - fb.rel));
    return { iq, pct: Math.round(Math.min(99, Math.max(1, pct))), lo: Math.max(55, iq - half), hi: Math.min(145, iq + half), n: N, cal };
  }
  const iqClass = iq => iq < 85 ? 'c1' : iq < 115 ? 'c2' : iq < 130 ? 'c3' : 'c4';

  /* ---------------- Server ---------------- */
  // ms: how long to wait for an answer. Waiting requests (game and tournament state) are held by the
  // server for up to 20 s until something changes, so they get longer than the usual 15 s.
  async function api(action, payload, ms) {
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), ms || 15000);
    try {
      const r = await fetch(CONFIG.API_URL + (action === 'pf_skin' ? 'skin' : ''), {   // buying styles has its own small function
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctl.signal,
        body: JSON.stringify(Object.assign({ action, initData }, payload))
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) { const e = new Error(data.error || 'http_' + r.status); e.code = data.error || 'http'; throw e; }
      return data;
    } finally { clearTimeout(tm); }
  }

  /* ---------------- Screens ---------------- */
  /* ---------- Theme: auto (Telegram) / light / dark ---------- */
  const THEME_BG = { light: '#0b0a09', dark: '#0b0a09' };
  function systemDark() {
    if (tg && tg.colorScheme) return tg.colorScheme === 'dark';
    return !!(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
  }
  const effectiveTheme = () => 'dark';   // one look: black and gold
  function applyTheme() {
    const th = effectiveTheme();
    document.documentElement.dataset.theme = th;
    try {
      if (tg && tg.isVersionAtLeast && tg.isVersionAtLeast('6.1')) {
        tg.setHeaderColor(THEME_BG[th]); tg.setBackgroundColor(THEME_BG[th]);
      }
      if (tg && tg.isVersionAtLeast && tg.isVersionAtLeast('7.10') && tg.setBottomBarColor) tg.setBottomBarColor(THEME_BG[th]);
    } catch (e) { /* older Telegram */ }
  }
  const SUN = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></svg>';
  const MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
  const themeBtn = () => '';

  function langSwitch() {
    return `<div class="lang" role="group">${['uz', 'ru'].map(l => `<button data-act="lang" data-l="${l}" class="${S.lang === l ? 'on' : ''}">${l.toUpperCase()}</button>`).join('')}</div>`;
  }

  // Inside Telegram the native Back button is used; in a normal browser we draw our own.
  const backBtn = () => inTg ? '' : `<button class="back" data-act="back" aria-label="${t('back')}">‹</button>`;
  const top = title => `<header class="top">${backBtn()}<h1>${title}</h1>${CR_SCREENS.includes(S.screen) ? crChipHTML() : ''}${initData && CR_SCREENS.includes(S.screen) && S.cr ? '' : themeBtn()}${langSwitch()}</header>`;

  const ICON = {
    guide: '<svg viewBox="0 0 24 24"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/><path d="M9 8h7M9 12h5"/></svg>',
    full: '<svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 8h8M8 12h8M8 16h5"/><path d="m14.5 16 1.5 1.5 3-3"/></svg>',
    quick: '<svg viewBox="0 0 24 24"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>',
    board: '<svg viewBox="0 0 24 24"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4"/></svg>',
    flag: '<svg viewBox="0 0 24 24"><path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/></svg>',
    map: '<svg viewBox="0 0 24 24"><path d="m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/></svg>',
    ck: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/><circle cx="6" cy="6" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18" cy="18" r="1.6"/></svg>',
    geo: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 4 5.6 4 9s-1.4 6.4-4 9c-2.6-2.6-4-5.6-4-9s1.4-6.4 4-9z"/></svg>',
    go: '<svg viewBox="0 0 24 24" class="chev"><path d="m9 6 6 6-6 6"/></svg>',
    xo: '<svg viewBox="0 0 24 24"><path d="M4 4l6 6M10 4l-6 6"/><circle cx="17" cy="17" r="3.5"/><path d="M12 3v18M3 12h18" opacity=".45"/></svg>',
    cs: '<svg viewBox="0 0 24 24"><path d="M6.5 21h11"/><path d="M8 21v-1.5c0-2.6 1.6-4.4 3.6-5.6l-1.1-1.4-3.3 1.2-1.2-2.3 4.3-4.6.3-2.3 1.7 1.4c3.4.2 5.7 2.8 5.7 7.1V21"/><circle cx="12.6" cy="8.6" r=".8"/></svg>',
    games: '<svg viewBox="0 0 24 24"><rect x="2.5" y="7" width="19" height="11" rx="5.5"/><path d="M7 10.5v4M5 12.5h4"/><circle cx="15.5" cy="11.5" r="1"/><circle cx="18" cy="13.8" r="1"/></svg>',
    search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-4.5-4.5"/></svg>',
    home: '<svg viewBox="0 0 24 24"><path d="M3.5 11 12 4l8.5 7"/><path d="M6 9.5V20h4.5v-5.5h3V20H18V9.5"/></svg>',
    pen: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/></svg>',
    drill: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.2"/><path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4"/></svg>',
    user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7.5 8-7.5s8 3.1 8 7.5"/></svg>'
  };
  const SPARK = '<svg viewBox="0 0 24 24"><path d="M12 1c.9 5.6 4.4 9.1 10 10-5.6.9-9.1 4.4-10 10-.9-5.6-4.4-9.1-10-10C7.6 10.1 11.1 6.6 12 1z"/></svg>';
  // Bottom tab bar on the main screens (lives outside #app, so the characters never stand on it).
  const BNAV = [['menu', 'home', 'tabHome'], ['test', 'pen', 'tabTests'], ['games', 'games', 'games'], ['board', 'board', 'tabRank'], ['profile', 'user', 'tabMe']];
  function bottomNav() {
    let el = document.getElementById('bnav');
    if (!el) {
      el = document.createElement('nav'); el.id = 'bnav'; document.body.appendChild(el);
      el.addEventListener('click', e => {
        const b = e.target.closest('[data-k]'); if (!b) return;
        const k = b.dataset.k; haptic('selectionChanged'); stopTimers();
        if (k === 'menu') go('menu');
        else if (k === 'test') go('tests');
        else if (k === 'board') { S.board = null; S.boardErr = false; go('board'); }
        else if (k === 'profile') go('profile');
        else go('games');
      });
    }
    const on = S.screen === 'menu' || S.screen === 'tests' || S.screen === 'board' || S.screen === 'drill' || S.screen === 'about' || S.screen === 'games' || S.screen === 'profile' || (S.screen === 'ck' && !S.ck && !S.ckConn) || (S.screen === 'cs' && !S.cs && !S.csConn);
    document.body.classList.toggle('has-bnav', on);
    el.hidden = !on;
    if (!on) return;
    const cur = S.screen === 'drill' || S.screen === 'tests' ? 'test' : (S.screen === 'ck' || S.screen === 'cs') ? 'games' : S.screen;
    const dot = k => k === 'profile' && S.fr && S.fr.incoming.length ? '<i class="bdot" aria-hidden="true"></i>' : '';
    el.innerHTML = BNAV.map(([k, ic, lb]) => `<button class="${cur === k ? 'on' : ''}" data-k="${k}"${cur === k ? ' aria-current="page"' : ''}><span class="bi">${ICON[ic]}${dot(k)}</span><span class="bl">${t(lb)}</span></button>`).join('');
  }
  const navCard = (cls, act, extra, icon, title, meta) =>
    `<button class="nav ${cls}" data-act="${act}" ${extra}><span class="ic">${ICON[icon]}</span><span class="tx"><span class="ct">${title}</span><span class="cm">${meta}</span></span>${ICON.go}</button>`;

  // A game as a card with two clear doors: practice against the bot, or a tournament with people.
  function gameCardHTML(k) {
    const G = k === 'xo' ? S.xoLocal : S[k], botOn = !!(G && !G.over && !G.online);
    return `<div class="gcard g-${k}">
      <div class="gc-head"><span class="gc-ic" aria-hidden="true">${ICON[k]}</span><span class="gc-tx"><b>${t(k)}</b><span>${t(k + 'Sub')}</span></span></div>
      <div class="gc-btns">
        <button class="gbtn bot" data-act="gplay" data-g="${k}" data-t="bot"><b><span aria-hidden="true">${botOn ? '▶' : '🤖'}</span> ${t(botOn ? 'gmContinue' : 'gmBot')}</b><small>${t('gmBotSub')}</small></button>
        ${k === 'xo' ? '' : `<button class="gbtn tn" data-act="gplay" data-g="${k}" data-t="tn"><b><span aria-hidden="true">🏆</span> ${t('gmTn')}</b><small>${t('gmTnSub')}</small></button>`}
        <button class="gbtn glv" data-act="glive" data-g="${k}"><b><i class="lvdot" aria-hidden="true"></i> ${t('gmLive')}</b><small data-lvn>${liveSubText()}</small></button>
      </div></div>`;
  }
  const tnStepsHTML = () => `<div class="ghow"><h3>${t('gmHowT')}</h3><ol>${[1, 2, 3].map(i => `<li><i aria-hidden="true">${i}</i><span><b>${t('gmS' + i + 't')}</b>${t('gmS' + i)}</span></li>`).join('')}</ol></div>`;
  const modeSwitchHTML = (act, tab) => `<div class="gmode${act.startsWith('xo') ? ' two' : ''}" role="tablist">${(act.startsWith('xo') ? ['bot'] : ['bot', 'tn']).map(x => `<button role="tab" aria-selected="${x === tab}" class="m-${x}${x === tab ? ' on' : ''}" data-act="${act}" data-t="${x}"><span class="gm-ic" aria-hidden="true">${x === 'bot' ? '🤖' : '🏆'}</span><b>${t(x === 'bot' ? 'gmBot' : 'gmTn')}</b><small>${t(x === 'bot' ? 'gmBotSub' : 'gmTnSub')}</small></button>`).join('')}<button class="m-live" data-act="glive" data-g="${act.slice(0, 2)}"><span class="gm-ic" aria-hidden="true">🟢</span><b>${t('gmLive')}</b><small data-lvn>${liveSubText()}</small></button></div>`;

  /* ---------------- Mind games (Boshqotirmalar) ----------------
     Each game is its own file, mg/<id>.js, loaded the first time it is opened. It registers window.MG[id] with
     mount(root, ctx) and plays its own levels; the app keeps the unlocked level and records each round. */
  const MG_V = 1;
  const MG_IDS = ['slide', 'rotate', 'memory', 'spot', 'simon', 'sort'];
  const MG_ICON = {
    slide: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><path d="M15 17h5m-2-2 2 2-2 2"/></svg>',
    rotate: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="11" height="11" rx="2"/><path d="M20 10a8 8 0 0 1-8 10m0 0 3-1m-3 1 1-3"/></svg>',
    memory: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="8" height="12" rx="2"/><rect x="13" y="8" width="8" height="12" rx="2"/><circle cx="17" cy="14" r="2"/></svg>',
    spot: '<svg viewBox="0 0 24 24"><circle cx="10" cy="10" r="6"/><path d="m15 15 6 6M8 10h4"/></svg>',
    simon: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="8" height="8" rx="3"/><rect x="13" y="3" width="8" height="8" rx="3"/><rect x="3" y="13" width="8" height="8" rx="3"/><rect x="13" y="13" width="8" height="8" rx="3"/></svg>',
    sort: '<svg viewBox="0 0 24 24"><path d="M5 4v13a3 3 0 0 0 6 0V4M13 4v13a3 3 0 0 0 6 0V4"/><circle cx="8" cy="16" r="1.5"/><circle cx="16" cy="12" r="1.5"/></svg>'
  };
  const mgSaved = id => store.get('mg_' + id, null) || {};
  function mgSectionHTML() {
    return `<h2 class="sec" id="sec-mg">🧩 ${t('mgSection')}</h2><div class="mggrid">${MG_IDS.map(id => {
      const lv = mgSaved(id).lv | 0;
      return `<button class="mgt m-${id}" data-act="mg" data-g="${id}"><span class="mgic" aria-hidden="true">${MG_ICON[id]}</span><span class="mgtx"><b>${t('mg_' + id)}</b><small>${t('mg_' + id + 'Sub')}</small></span>${lv > 1 ? `<span class="mglv">${t('lvl', { n: lv })}</span>` : `<span class="mglv new">${t('mgNew')}</span>`}</button>`;
    }).join('')}</div>`;
  }
  // Home: the same six games as a sideways strip, so they are one tap from the first screen.
  function mgHomeHTML() {
    return `<div class="fyhead"><h2>🧩 ${t('mgSection')}</h2><button class="fyall" data-act="mgall">${t('fyAll')}</button></div>
      <div class="mgrow">${MG_IDS.map(id => {
      const lv = mgSaved(id).lv | 0;
      return `<button class="mgt mgs m-${id}" data-act="mg" data-g="${id}"><span class="mgic" aria-hidden="true">${MG_ICON[id]}</span><b>${t('mg_' + id)}</b>${lv > 1 ? `<span class="mglv">${t('lvl', { n: lv })}</span>` : `<span class="mglv new">${t('mgNew')}</span>`}</button>`;
    }).join('')}</div>`;
  }
  function mgLoad(id) {
    if (window.MG && window.MG[id]) return Promise.resolve();
    return new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = `mg/${id}.js?v=${MG_V}`; sc.onload = () => (window.MG && window.MG[id] ? ok() : no()); sc.onerror = () => { sc.remove(); no(); }; document.head.appendChild(sc); });
  }
  function mgStop() { if (S.mgInst) { try { S.mgInst.destroy(); } catch (e) { /* ignore */ } S.mgInst = null; } }
  function mgCtx(id) {
    const key = 'mg_' + id, sv = mgSaved(id);
    return {
      lang: S.lang, level: Math.max(1, sv.lv | 0), best: sv.best || null,
      save(o) { const x = mgSaved(id); x.best = o; store.set(key, x); },
      done(r) {
        if (!r) return;
        const x = mgSaved(id), lv = Math.max(1, r.level | 0);
        if (r.win && lv + 1 > (x.lv | 0)) x.lv = lv + 1;
        x.plays = (x.plays | 0) + 1; store.set(key, x);
        if (initData) api('pf_mg', { g: id, lv, win: !!r.win, score: Math.round(+r.score || 0) }).catch(() => { });
      },
      haptic(k) { if (k === 'light') haptic('impactOccurred', 'light'); else haptic('notificationOccurred', k === 'error' ? 'error' : 'success'); },
      sound() { },
      beforeRound: () => true   // mind games are free now (no energy)
    };
  }
  /* Energy: each mind-game round costs 1 (the server counts: iq_energy). 3 to start, +1 every 20 minutes up to
     the maximum. A friend who opens the app with my invite link and finishes a round fills me up and adds +1 to
     my maximum (up to 10). Outside Telegram there is no account, so the games are simply free there. */
  const EN_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>';
  function enNow() {
    const E = S.en; if (!E) return null;
    const passed = Math.floor((Date.now() - E.got) / 1000);
    let e = E.e, next = E.next ? E.next - passed : 0;
    while (next <= 0 && e < E.max && E.next) { e++; next += 1200; }
    if (e >= E.max) next = 0;
    return { e, max: E.max, next, invites: E.invites | 0, id: E.id };
  }
  function enBarHTML() {
    if (!initData) return '';
    const N = enNow();
    if (!N) return `<div class="enbar" id="enbar"><span class="enic">${EN_ICON.repeat(3)}</span><span class="entx">…</span></div>`;
    const cells = Array.from({ length: N.max }, (_, i) => `<i class="${i < N.e ? 'on' : ''}">${EN_ICON}</i>`).join('');
    const tx = N.e >= N.max ? t('enFull') : t('enNext', { t: fmtClock(N.next) });
    return `<div class="enbar" id="enbar"><span class="enic${N.max > 5 ? ' many' : ''}" role="img" aria-label="${t('enAria', { e: N.e, m: N.max })}">${cells}</span><span class="entx"><b>${N.e} / ${N.max}</b><small>${tx}</small></span><button class="eninv" data-act="eninvite">＋ ${t('enInvite')}</button></div>`;
  }
  const fmtClock = sec => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  function enApply(en) { if (en && typeof en.e === 'number') { S.en = { e: en.e, max: en.max | 0 || 3, next: en.next | 0, invites: en.invites | 0, id: en.id, got: Date.now() }; enRefresh(); } }
  function enRefresh() {
    const el = document.getElementById('enbar'); if (el) el.outerHTML = enBarHTML();
    const sh = document.getElementById('ensheet'); if (sh) { const N = enNow(); const w = sh.querySelector('.enwait'); if (w && N) w.textContent = N.e > 0 ? t('enReady') : t('enNext', { t: fmtClock(N.next) }); }
  }
  async function enLoad(force) {
    if (!initData || S.enBusy || (!force && S.en && Date.now() - S.en.got < 60000)) return;
    S.enBusy = true;
    try { enApply((await api('pf_en', { lang: S.lang })).en); } catch (e) { /* keep the old numbers */ }
    S.enBusy = false;
  }
  // the bar counts down by itself while it is on screen
  function enTick() {
    clearInterval(S.enTimer);
    S.enTimer = setInterval(() => {
      if (!document.getElementById('enbar') && !document.getElementById('ensheet')) { clearInterval(S.enTimer); S.enTimer = null; return; }
      if (!document.hidden) enRefresh();
    }, 1000);
  }
  // pay one energy for a round: true = go ahead; false = none left (the sheet is shown)
  async function enPay() {
    if (!initData) return true;
    if (S.enPaying) return false;
    S.enPaying = true;
    try {
      const r = await api('pf_enuse', { lang: S.lang });
      enApply(r.en);
      if (r.en && r.en.ok) return true;
      enSheet();
      return false;
    } catch (e) { return true; }   // a network hiccup shouldn't block a round
    finally { S.enPaying = false; }
  }
  function enSheet() {
    document.getElementById('ensheet')?.remove();
    const N = enNow() || { e: 0, max: 3, next: 1200 };
    const d = document.createElement('div');
    d.id = 'ensheet'; d.className = 'enbg';
    d.innerHTML = `<div class="ensh" role="dialog" aria-modal="true" aria-labelledby="enh"><span class="enbig" aria-hidden="true">${EN_ICON}</span><h2 id="enh">${t('enOutT')}</h2><p>${t('enOut')}</p><p class="enwait">${t('enNext', { t: fmtClock(N.next) })}</p><button class="btn primary" data-en="inv">＋ ${t('enInviteFull')}</button><button class="btn ghost" data-en="x">${t('enLater')}</button></div>`;
    d.addEventListener('click', e => { const b = e.target.closest('[data-en]'); if (e.target === d || (b && b.dataset.en === 'x')) d.remove(); else if (b && b.dataset.en === 'inv') enInvite(); });
    document.body.appendChild(d);
    enTick();
  }
  async function enInvite() {
    if (!S.en) await enLoad(true);
    if (!S.en || !S.en.id) { toast(t('serverErr')); return; }
    const link = `https://t.me/IQvsAIbot?startapp=r_${S.en.id}`, text = t('enShareText');
    haptic('impactOccurred', 'light');
    if (tg && tg.openTelegramLink) tg.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`);
    else if (navigator.share) navigator.share({ text: text + ' ' + link }).catch(() => { });
    else { try { await navigator.clipboard.writeText(link); toast(t('ckCopied')); } catch (e) { toast(link); } }
  }
  /* ---------------- Credits ----------------
     New players start with 100 🪙 (shown top right on Home and in the games). The server keeps the count:
     a game vs the phone's bot holds 50 (XO 10) and gives 60% back on a win or draw; beating a person +40;
     a friend who came through my link and played a game +500; tournaments 100 to enter, prizes 90/50/20 when 2+ people
     played; a balance under 100 comes back to 100 after 24 hours. At 0 only bot games are closed. */
  // Everything is free and unlimited: no coins, no ads, no Stars packs, no daily game limit, every board style open.
  // Set FREE to false to bring the coin system back (the database functions have to be restored too).
  const FREE = true;
  const CR_SCREENS = FREE ? [] : ['ck', 'cs', 'xo', 'games', 'tn', 'live'];
  const crFmt = n => String(Math.max(0, n | 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  function crChipHTML() {
    if (FREE || !initData) return '';
    if (!S.cr) return '<button class="crchip" hidden></button>';   // filled in when the balance arrives
    const c = S.cr.c | 0, pct = Math.max(3, Math.min(100, c));   // full bar = the starting 100
    return `<button class="crchip${c < 50 ? ' low' : ''}" data-act="crsheet" aria-label="${esc(t('crAria', { n: crFmt(c) }))}"><span class="crcoin" aria-hidden="true">🪙</span><span class="crtx"><b>${crFmt(c)}</b><i class="crbar" aria-hidden="true"><i style="width:${pct}%"></i></i></span></button>`;
  }
  function crApply(cr) {
    if (!cr || typeof cr.c !== 'number') return;
    const prev = S.cr ? S.cr.c : null;
    S.cr = { ...(S.cr || {}), ...cr };
    if (typeof cr.wait === 'number') S.cr.fullAt = cr.wait > 0 ? Date.now() + cr.wait * 1000 : 0;
    document.querySelectorAll('.crchip').forEach(el => { el.outerHTML = crChipHTML(); });
    if (prev !== null && cr.c > prev && !cr.refill) crPop('+' + crFmt(cr.c - prev));
    const sh = document.querySelector('#crsheet .crbig b'); if (sh) sh.textContent = crFmt(S.cr.c);
    const w = document.getElementById('crwait'); if (w) w.textContent = crWaitText();
    if (Array.isArray(cr.own)) { store.set('bdown', cr.own); applyBoard(); }
    document.querySelectorAll('.crleft').forEach(el => { el.outerHTML = gamesLeftHTML(); });
    // the games window closes by itself when more games have arrived (a friend joined, or a new day)
    const gs = document.querySelector('#crsheet[data-mode="games"]');
    if (gs && S.cr.g && S.cr.g.left > 0 && !S.adBusy) { gs.remove(); toast(t('gmMore', { n: S.cr.g.left })); }
    crAdPaint();
  }
  // credits below 1 000 come back to 1 000 after 24 hours (the server does it; this only shows the time left)
  function crWaitText() {
    const min = S.cr && S.cr.fullAt ? Math.ceil((S.cr.fullAt - Date.now()) / 60000) : 0;
    return min > 0 ? t('crWait', { h: Math.floor(min / 60), m: min % 60 }) : '';
  }
  function crPop(txt) {
    const el = document.querySelector('.crchip'); if (!el) { toast(txt + ' 🪙'); return; }
    const p = document.createElement('span'); p.className = 'crpop'; p.textContent = txt;
    el.appendChild(p); setTimeout(() => p.remove(), 1600);
    haptic('notificationOccurred', 'success');
  }
  async function crLoad(force) {
    if (FREE || !initData || S.crBusyLoad) return;
    if (!force && S.crAt && Date.now() - S.crAt < 60000) return;
    S.crBusyLoad = true;
    try {
      const r = await api('pf_cr', { lang: S.lang });
      if (r && r.cr) { S.crAt = Date.now(); crApply(r.cr); if (r.cr.refill > 0) toast(t('crRefill', { n: crFmt(r.cr.refill) })); }
    } catch (e) { }
    S.crBusyLoad = false;
  }
  // Games against the bot or a person: 3 a day together, for everyone (the server counts them; tournaments are not counted).
  // After the third, a window offers an
  // ad or an invited friend for 3 more. A game starts at once; the server is told in the background.
  const gamesOut = () => !!(S.cr && S.cr.g && S.cr.g.left <= 0);
  function gamesLeftHTML() {
    return initData && S.cr && S.cr.g ? `<p class="muted small crleft">${t('gmLeft', { n: S.cr.g.left })}</p>` : '';
  }
  async function crStart(kind, make) {
    if (FREE) {
      make();
      // still noted on the server, only so that games against the bot can be counted
      if (initData) api('pf_crbot', { k: kind, ref: Array.from(crypto.getRandomValues(new Uint8Array(12)), x => 'abcdefghijkmnpqrstuvwxyz23456789'[x % 32]).join('') }).catch(() => { });
      return;
    }
    if (initData && gamesOut()) {
      if (S.crChecking) return;
      S.crChecking = true;
      await crLoad(true);   // a new day, or a friend who just joined, may have opened more games
      S.crChecking = false;
      if (gamesOut()) { crGames(); return; }
      if (S.screen !== kind) return;
    }
    make();
    const G = kind === 'ck' ? S.ck : kind === 'cs' ? S.cs : S.xoLocal;
    if (!G || !initData) return;
    const ref = Array.from(crypto.getRandomValues(new Uint8Array(12)), x => 'abcdefghijkmnpqrstuvwxyz23456789'[x % 32]).join('');
    G.cr = ref;
    if (S.cr && S.cr.g) crApply({ c: S.cr.c, g: { ...S.cr.g, left: Math.max(0, S.cr.g.left - 1) } });
    G.crPaid = api('pf_crbot', { k: kind, ref }).then(r => {
      const cr = r && r.cr;
      if (cr && typeof cr.c === 'number') crApply(cr.g ? { c: cr.c, g: cr.g } : { c: cr.c });
      if (cr && cr.ok) return;
      G.cr = 'free';
      // the server says today's games are used up (played on another phone, or the count here was old)
      if (cr && cr.g && cr.g.left <= 0) {
        if (kind === 'ck' && S.ck === G) S.ck = null; else if (kind === 'cs' && S.cs === G) S.cs = null; else if (kind === 'xo' && S.xoLocal === G) S.xoLocal = null; else return;
        if (S.screen === kind) { render(); crGames(); }
      }
    }).catch(() => { G.cr = 'free'; crLoad(true); });   // no connection: the game is not blocked
  }
  // a game against the bot ended: a win or draw gets part of the cost back
  function crSettle(G) {
    if (!G || !G.cr || !G.over || G.crDone) return;
    G.crDone = true;
    const res = G.over;
    Promise.resolve(G.crPaid).then(() => G.cr === 'free' ? null : api('pf_crend', { ref: G.cr, res }))
      .then(r => {
        if (r && r.cr && typeof r.cr.c === 'number') crApply(r.cr.g ? { c: r.cr.c, g: r.cr.g } : { c: r.cr.c });
        if (gamesOut()) setTimeout(() => { if ((S.ck === G || S.cs === G || S.xoLocal === G) && ['ck', 'cs', 'xo'].includes(S.screen) && !document.getElementById('crsheet')) crGames(); }, 2500);
      }).catch(() => { });
  }
  function crAfterGames() {
    crSettle(S.ck); crSettle(S.cs); crSettle(S.xoLocal);
    // a game against a person just ended: the server may have added the win (+100)
    const G = S.screen === 'ck' ? S.ck : S.screen === 'cs' ? S.cs : S.screen === 'xo' ? S.xo : null;
    if (G && G.online && G.over && !G.crSeen) {
      G.crSeen = true;
      const sc = S.screen;
      setTimeout(async () => {
        await crLoad(true);
        if (gamesOut()) setTimeout(() => { if (S.screen === sc && (S.ck === G || S.cs === G || S.xo === G) && !document.getElementById('crsheet')) crGames(); }, 2500);
      }, 1500);
    }
    if (S.screen === 'tn' && S.tn && S.crTnSeen !== S.tnId + S.tn.status) { S.crTnSeen = S.tnId + S.tn.status; setTimeout(() => crLoad(true), 1200); }
  }
  // credit packs for Telegram Stars; the server fixes the real price and size (these are the labels)
  const CR_PACKS = [[1, 500, 25], [2, 1500, 60], [3, 5000, 150]];
  const crCanBuy = () => !!(initData && tg && tg.openInvoice && (!tg.isVersionAtLeast || tg.isVersionAtLeast('6.1')));
  function crPacksHTML() {
    if (!crCanBuy()) return '';
    return `<div class="crpacks" role="group" aria-label="${t('crBuyT')}">${CR_PACKS.map(([n, c, s]) => `<button class="crpack" data-cr="buy" data-pack="${n}"><b>🪙 ${crFmt(c)}</b><span>${s} ⭐</span></button>`).join('')}</div>
      <p class="muted small crterm">${t('crTermsNote')} <button class="crlink" data-cr="terms">${t('crTerms')}</button></p>
      <p id="crterms" class="muted small" hidden>${t('crTermsText')}</p>`;
  }
  async function crBuy(pack) {
    if (S.crBuying) return;
    S.crBuying = true;
    const before = S.cr ? S.cr.c : 0;
    const done = () => { S.crBuying = false; };
    try {
      const r = await api('pf_buy', { pack });
      if (!r || !r.link) throw new Error('no link');
      tg.openInvoice(r.link, async status => {
        done();
        if (status === 'failed') { toast(t('crBuyFail')); return; }
        if (status !== 'paid' && status !== 'pending') return;
        toast(t('crBuyWait'));
        // the credits arrive when Telegram tells the server: ask a few times
        for (let i = 0; i < 8; i++) {
          await new Promise(x => setTimeout(x, i ? 2000 : 800));
          await crLoad(true);
          if (S.cr && S.cr.c > before) { document.getElementById('crsheet')?.remove(); toast(t('crBought', { n: crFmt(S.cr.c) })); return; }
        }
      });
      setTimeout(done, 4000);   // a client that never calls back must not leave the buttons dead
    } catch (e) { done(); toast(t('crBuyFail')); }
  }
  // rewarded video (AdsGram). The server says who sees the button, how many are left today and what one pays.
  const AD_BLOCK = '68635', AD_TEST_BLOCK = '68612';   // the real block, and the one on AdsGram's test platform
  let adSdk = null, adCtl = null, adTest = null;
  function adLoad() {
    if (window.Adsgram) return Promise.resolve();
    if (!adSdk) adSdk = new Promise((ok, no) => {
      const s = document.createElement('script'); s.src = 'https://sad.adsgram.ai/js/sad.min.js';
      const fail = () => { adSdk = null; s.remove(); no(new Error('sdk')); };
      const tm = setTimeout(fail, 10000);
      s.onload = () => { clearTimeout(tm); window.Adsgram ? ok() : fail(); };
      s.onerror = () => { clearTimeout(tm); fail(); };
      document.head.appendChild(s);
    });
    return adSdk;
  }
  function crAdHTML() {
    const a = S.cr && S.cr.ad;
    if (!a) return '';
    const games = document.getElementById('crsheet')?.dataset.mode === 'games';
    if (a.left <= 0) return `<p class="muted small">${t('crAdNone')}</p>`;
    const btn = `<button class="btn primary adbig" data-cr="ad"${S.adBusy ? ' disabled' : ''}>🎬 ${games ? t('gmAd', { left: a.left }) : t('crAd', { n: a.add, left: a.left })}</button>`;
    return games ? `<p class="gmplea">${t('gmPlea')}</p>${btn}` : btn;
  }
  function crAdPaint() {
    const el = document.getElementById('crad'); if (!el) return;
    const html = crAdHTML();
    if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; }
    if (S.cr && S.cr.ad && S.cr.ad.left > 0) adLoad().catch(() => { });   // ready before the tap
  }
  async function crAd() {
    const a = S.cr && S.cr.ad;
    if (!a || a.left <= 0 || S.adBusy) return;
    const games = document.getElementById('crsheet')?.dataset.mode === 'games';
    S.adBusy = true; crAdPaint();
    try {
      try {
        await adLoad();
        if (!adCtl || adTest !== !!a.test) { adTest = !!a.test; adCtl = window.Adsgram.init({ blockId: adTest ? AD_TEST_BLOCK : AD_BLOCK, debug: adTest }); }
        await adCtl.show();   // resolves only when watched to the end
      } catch (e) { toast(t('crAdFail')); return; }
      // a ref starting "0g" tells the server this ad was for games, not coins (the random letters never include 0)
      const ref = (games ? '0g' : '') + Array.from(crypto.getRandomValues(new Uint8Array(12)), x => 'abcdefghijkmnpqrstuvwxyz23456789'[x % 32]).join('');
      let r = null;
      for (let i = 0; i < 3 && !r; i++) {   // the same ref: a repeated call pays once
        if (i) await new Promise(x => setTimeout(x, 2000));
        try { r = (await api('pf_crad', { ref })).cr || null; } catch (e) { }
      }
      if (r && r.ad) S.cr.ad = r.ad;
      if (r && typeof r.c === 'number') crApply({ c: r.c });
      if (r && r.ok) {
        if (games) document.querySelector('#crsheet[data-mode="games"]')?.remove();
        toast(t(games ? 'gmGot' : 'crAdGot', { n: games ? 3 : a.add }));
      } else toast(t('crAdFail'));
      if (r && r.g) crApply({ c: S.cr.c, g: r.g });
    } finally { S.adBusy = false; crAdPaint(); }
  }
  // today's games are used up: an ad or an invited friend gives 3 more; tournaments and tests stay open
  function crGames() {
    document.getElementById('crsheet')?.remove();
    const d = document.createElement('div');
    d.id = 'crsheet'; d.className = 'enbg'; d.dataset.mode = 'games';
    d.innerHTML = `<div class="ensh crsh" role="dialog" aria-modal="true" aria-labelledby="crh">
      <div class="crbig"><span aria-hidden="true">🎮</span></div>
      <h2 id="crh">${t('gmOutT')}</h2>
      <div id="crad"></div>
      <button class="btn" data-cr="inv">📨 ${t('gmInvite')}</button>
      <p class="muted small">${t('gmInvNote')}</p>
      <p class="muted small">${t('gmOut')}</p>
      <button class="btn ghost" data-cr="x">${t('crClose')}</button></div>`;
    d.addEventListener('click', e => {
      const b = e.target.closest('[data-cr]');
      if (e.target === d || (b && b.dataset.cr === 'x')) d.remove();
      else if (b && b.dataset.cr === 'inv') crInvite();
      else if (b && b.dataset.cr === 'ad') crAd();
    });
    document.body.appendChild(d);
    crAdPaint();
    crLoad(true);
  }
  function crSheet() {
    document.getElementById('crsheet')?.remove();
    const c = S.cr ? S.cr.c : 0;
    const d = document.createElement('div');
    d.id = 'crsheet'; d.className = 'enbg';
    d.innerHTML = `<div class="ensh crsh" role="dialog" aria-modal="true" aria-labelledby="crh">
      <div class="crbig"><span aria-hidden="true">🪙</span><b>${crFmt(c)}</b></div>
      <h2 id="crh">${t('crTitle')}</h2>
      <p id="crwait" class="muted small">${crWaitText()}</p>
      <div id="crad"></div>
      ${crPacksHTML()}
      <ul class="crrules"><li>⚔️ ${t('crR2')}</li><li>📨 ${t('crR4')}</li><li>🏆 ${t('crR3')}</li><li>🤖 ${t('crR1')}</li><li>🎁 ${t('crR5')}</li></ul>
      <button class="btn primary" data-cr="people">⚔️ ${t('crPlayPeople')}</button>
      <button class="btn" data-cr="inv">📨 ${t('crInvite')}</button>
      ${S.cr && S.cr.inv ? `<p class="muted small">${t('crInvites', { n: S.cr.inv })}</p>` : ''}
      <button class="btn ghost" data-cr="x">${t('crClose')}</button></div>`;
    d.addEventListener('click', e => {
      const b = e.target.closest('[data-cr]');
      if (e.target === d || (b && b.dataset.cr === 'x')) d.remove();
      else if (b && b.dataset.cr === 'inv') crInvite();
      else if (b && b.dataset.cr === 'buy') crBuy(Number(b.dataset.pack));
      else if (b && b.dataset.cr === 'ad') crAd();
      else if (b && b.dataset.cr === 'terms') { const p = d.querySelector('#crterms'); p.hidden = !p.hidden; }
      else if (b && b.dataset.cr === 'people') { d.remove(); liveOpen(); }
    });
    document.body.appendChild(d);
    crAdPaint();
    crLoad(true);
  }
  async function crInvite() {
    if (!S.cr || !S.cr.id) await crLoad(true);
    if (!S.cr || !S.cr.id) { toast(t('serverErr')); return; }
    const link = `https://t.me/IQvsAIbot?startapp=r_${S.cr.id}`, text = t('crShareText');
    haptic('impactOccurred', 'light');
    if (tg && tg.openTelegramLink) tg.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`);
    else if (navigator.share) navigator.share({ text: text + ' ' + link }).catch(() => { });
    else { try { await navigator.clipboard.writeText(link); toast(t('ckCopied')); } catch (e) { toast(link); } }
  }
  /* Tournament waiting room: invite people who have the app open right now (a pop-up on their phone). */
  function tnInviteListHTML() {
    const T = S.tn; if (!T || !initData) return '';
    const inRoom = new Set(T.players.map(p => p.name));
    const L = S.live ? S.live.online.filter(p => !p.busy && !inRoom.has(p.name)).slice(0, 8) : null;
    const sent = S.tnInvSent || (S.tnInvSent = new Set());
    const list = !L ? `<div class="loading small">…</div>` : !L.length ? `<p class="muted small">${t('tnInvNobody')}</p>`
      : `<ul class="lvlist tninv">${L.map(p => `<li class="lvp"><img class="lvav" src="${avSrc(p.avatar)}" alt=""><span class="lvname"><b>${esc(p.name || '—')}</b><small><i class="lvst" aria-hidden="true"></i>${t('lvFree')}</small></span><button class="btn lvch" data-act="tninv" data-p="${esc(p.id)}" ${sent.has(S.tnId + p.id) ? 'disabled' : ''}>${sent.has(S.tnId + p.id) ? '✓ ' + t('tnInvSent') : '📨 ' + t('tnInvBtn')}</button></li>`).join('')}</ul>`;
    return `<div id="tninvbox"><h2 class="sec">🟢 ${t('tnInvT')}</h2>${list}</div>`;
  }
  async function tnInvitePlayer(pid) {
    const sent = S.tnInvSent || (S.tnInvSent = new Set());
    if (!S.tnId || sent.has(S.tnId + pid)) return;
    sent.add(S.tnId + pid);
    const box = document.getElementById('tninvbox'); if (box) box.outerHTML = tnInviteListHTML();
    try {
      const r = await ckApi('tn_invite', { id: S.tnId, to: pid });
      if (r && r.error && r.error !== 'sent') { sent.delete(S.tnId + pid); toast(t('tnInvErr_' + r.error) !== 'tnInvErr_' + r.error ? t('tnInvErr_' + r.error) : t('serverErr')); }
      else { haptic('impactOccurred', 'light'); toast(t('tnInvDone')); }
    } catch (e) { sent.delete(S.tnId + pid); toast(t('ckErrNet')); }
    const b2 = document.getElementById('tninvbox'); if (b2) b2.outerHTML = tnInviteListHTML();
  }
  async function mgStart(id) {
    if (!MG_IDS.includes(id) || S.mgStarting) return;
    S.mgStarting = true;
    const ok = true;
    S.mgStarting = false;
    if (!ok) return;
    S.mgFrom = S.screen === 'menu' ? 'menu' : 'tests';
    S.mgId = id; stopTimers(); go('mg');
  }

  function renderMG() {
    mgStop();
    const id = S.mgId;
    app.innerHTML = `${top(t('mg_' + id))}<div id="mgroot" class="mgroot"><div class="loading">…</div></div>`;
    if (initData) { enLoad(); enTick(); }
    mgLoad(id).then(() => {
      const root = document.getElementById('mgroot');
      if (S.screen !== 'mg' || S.mgId !== id || !root) return;
      root.innerHTML = '';
      try { S.mgInst = window.MG[id].mount(root, mgCtx(id)); }
      catch (e) { root.innerHTML = `<div class="ckempty">${t('mgErr')}</div>`; }
    }, () => {
      const root = document.getElementById('mgroot');
      if (root && S.screen === 'mg') root.innerHTML = `<div class="ckempty">${t('mgErr')}</div><div class="actions"><button class="btn primary" data-act="mg" data-g="${id}">${t('retry')}</button></div>`;
    });
  }

  // All tests and quizzes in one place (the "Testlar" tab).
  const testsHTML = () => {
    const pill = (cls, act, extra, icon, title, meta) => navCard('pill ' + cls, act, extra, icon, title, meta);
    return `<h2 class="sec">🧠 ${t('iqSection')}</h2>
      <button class="hero2" data-act="intro" data-m="full">
        <span class="hic">${ICON.full}</span>
        <span class="tx"><span class="ct">${t('full')}</span><span class="cm">${t('fullMeta')}</span></span>
        <span class="hgo">${ICON.go}</span>
        <i class="spk k1" aria-hidden="true">${SPARK}</i><i class="spk k2" aria-hidden="true">${SPARK}</i><i class="spk k3" aria-hidden="true">${SPARK}</i>
      </button>
      <button class="qlink" data-act="intro" data-m="quick"><span aria-hidden="true">⚡</span> ${t('quickLink')}</button>
      <div class="plist">
        ${pill('c-drill', 'drill', '', 'drill', t('practice'), t('practiceMeta'))}
        ${pill('c-guide', 'about', '', 'guide', t('guide'), t('guideMeta'))}
      </div>
      <div class="plist" id="sec-geo"><details class="geobox"${S.geoOpen ? ' open' : ''}><summary class="nav pill c-geoall"><span class="ic">${ICON.geo}</span><span class="tx"><span class="ct">${t('geoAll')}</span><span class="cm">${t('geoAllSub')}</span></span>${ICON.go}</summary>
      <div class="plist">
        ${pill('c-geo', 'intro', 'data-m="geo"', 'geo', t('geo'), t('geoShort'))}
        ${pill('c-flag', 'intro', 'data-m="flag"', 'flag', t('flag'), t('flagShort'))}
        ${pill('c-map', 'intro', 'data-m="map"', 'map', t('map'), t('mapShort'))}
      </div></details></div>
      ${mgSectionHTML()}`;
  };
  function renderTests() {
    app.innerHTML = `${top(t('tabTests'))}<p class="lead">${t('testsLead')}</p>${testsHTML()}
      <footer class="foot"><span class="muted small">${t('disclaimer')}</span></footer>`;
    const gb = app.querySelector('.geobox');
    if (gb) gb.addEventListener('toggle', () => { S.geoOpen = gb.open; });
    if (initData) { enLoad(); enTick(); }
  }
  // Home (Instagram style): who is around (active first), me, today's challenge, and four doors.
  // Every test is in the Testlar tab, every game in O'yinlar; the 🔍 button finds anyone by name.
  function renderMenu() {
    app.innerHTML = `
      <header class="top home${initData ? ' hascr' : ''}"><span class="brand"><span class="brand-mark" aria-hidden="true">G<i>✦</i></span><b>Genius <em>Games</em></b></span><div class="hctl">${crChipHTML()}${initData ? `<button class="bell srch" data-act="people" aria-label="${t('pplTitle')}">${ICON.search}</button>` : ''}${bellBtn()}${langSwitch()}${initData ? '' : themeBtn()}</div></header>
      <div class="homegrid${initData ? ' two' : ''}"><div class="homemain">
      ${S.pf && initData ? hubHTML() : `<h1 class="big">${t('title')}</h1>
      <p class="lead">${t('lead')}</p>`}
      ${dailyCardHTML()}
      <div id="fy">${forYouHTML()}</div>
      </div>${initData ? `<div class="homeside">${storiesHTML()}</div>` : ''}</div>
      <footer class="foot"><span class="muted small">${t('disclaimer')}</span></footer>`;
    homeFresh();
    if (S.pf && initData) { achvLoad(); if (!S.pfStats || Date.now() - S.pfStats.at > 60000) pfLoadStats(); }
    crLoad();
  }
  function forYouHTML() {
    const A = achvState(), on = S.live ? S.live.n : 0;
    const tile = (cls, act, extra, ic, title, sub, chip, live) => `<button class="fy ${cls}" data-act="${act}" ${extra}><span class="fybg" aria-hidden="true">${ICON[ic]}</span>
      <span class="fytop"><span class="fyic" aria-hidden="true">${ICON[ic]}</span>${chip ? `<span class="fychip${live ? ' on' : ''}">${chip}</span>` : ''}</span>
      <span class="fytx"><b>${title}</b><small>${sub}</small></span></button>`;
    return `<div class="fyhead"><h2>${t('fyTitle')}</h2><button class="fyall" data-act="tests">${t('fyAll')}</button></div>
      <div class="fygrid">
        ${tile('f-iq', 'intro', 'data-m="full"', 'full', t('full'), t('fyFullSub'), A && A.iq ? 'IQ ' + A.iq : '')}
        ${tile('f-quick', 'intro', 'data-m="quick"', 'quick', t('quick'), t('fyQuickSub'), '')}
        ${tile('f-ck', 'gplay', 'data-g="ck" data-t="bot"', 'ck', t('ck'), t('fyGameSub'), on ? '● ' + on : '', true)}
        ${tile('f-cs', 'gplay', 'data-g="cs" data-t="bot"', 'cs', t('cs'), t('fyGameSub'), '')}
      </div>`;
  }
  // Practice: pick a question type.
  function renderDrill() {
    app.innerHTML = `${top(t('practice'))}
      <p class="lead">${t('practiceMeta')}</p>
      <div class="tiles">${G.TYPES.map(ty => `<button class="tile t-${ty}" data-act="practice" data-t="${ty}"><span class="tic">${typeIcon(ty)}</span><span>${t('t_' + ty)}</span></button>`).join('')}</div>`;
  }

  /* ---- Little characters on every screen (decor only: never over words, icons or pictures, never block taps) ---- */
  const PET = { walk: { w: 44, h: 40 }, read: { w: 47, h: 40 }, lie: { w: 92.0, h: 42 } };
  const LIE_PARTS = '<i class="kick bFootL"></i><i class="kick k2 bFootR"></i><i class="kick k3 gFootL"></i><i class="kick k4 gFootR"></i><i class="base"></i>';
  const STILL = matchMedia('(prefers-reduced-motion: reduce)');
  let petSeed = 0;
  function pets() {
    app.querySelector('.pets')?.remove();
    if (S.screen === 'onboard' || S.screen === 'tn' || S.screen === 'menu') return;   // the room has its own characters
    // Loading / waiting message: one big reading pair above the text.
    app.querySelectorAll('.loading').forEach(el => {
      if (!el.querySelector('.pet-big')) el.insertAdjacentHTML('afterbegin', '<div class="pet-big" aria-hidden="true"><div class="pet-read"></div></div>');
    });
    const base = app.getBoundingClientRect();
    if (base.width < 200) return;
    const rel = r => ({ l: r.left - base.left, r: r.right - base.left, t: r.top - base.top, b: r.bottom - base.top });
    // Everything a character must not cover: every line of text, icons, pictures, inputs, timer, progress bar.
    const blocks = [];
    const tw = document.createTreeWalker(app, NodeFilter.SHOW_TEXT, { acceptNode: n => n.nodeValue.trim() && !n.parentElement.closest('.pets,.pet-big') ? 1 : 2 });
    const rg = document.createRange();
    for (let n; (n = tw.nextNode());) { rg.selectNodeContents(n); for (const r of rg.getClientRects()) if (r.width) blocks.push(rel(r)); }
    app.querySelectorAll('svg,img,input,.timer,.progress,.pet-big,.ic,.tic,.lbl,.ckb,.brand-pet,.hic,.hgo').forEach(el => { if (!el.closest('.pets')) { const r = el.getBoundingClientRect(); if (r.width) blocks.push(rel(r)); } });
    const free = (x, y, w, h) => !blocks.some(k => x < k.r + 3 && x + w > k.l - 3 && y < k.b + 3 && y + h > k.t - 3);
    // Places to stand: the top edge of any card-like box.
    const anchors = [...app.querySelectorAll('.nav,.hero2,.tile,.stim,.opt,.score-big,.ltable,.card,.facts li,.rv,.notify,.fb,.check,.prose,.share-big,.btn')]
      .filter(el => !el.closest('.pets') && el.offsetWidth >= 110 && el.offsetHeight >= 34)
      .map(el => rel(el.getBoundingClientRect()));
    if (!anchors.length) return;
    const W = base.width;
    // Same screen, same places (no jumping when the screen redraws); a new screen reshuffles.
    let sd = petSeed; const rnd = () => ((sd = (sd * 16807 + 11) % 2147483647) / 2147483647);
    const spots = [];
    for (const a of anchors) {
      const top = a.t + 3;
      for (const kind of ['walk', 'lie', 'read']) {
        const { w, h } = PET[kind], y = top - h;
        if (y < 0) continue;
        const ok = [];
        for (let x = Math.max(4, a.l + 8); x + w <= Math.min(W - 4, a.r - 8); x += 4) ok.push(free(x, y, w, h) ? x : null);
        // longest free run along this edge
        let best = null, cur = null;
        ok.forEach(x => { if (x === null) cur = null; else { if (!cur) cur = { s: x, e: x }; else cur.e = x; if (!best || cur.e - cur.s > best.e - best.s) best = { ...cur }; } });
        if (!best) continue;
        if (kind === 'walk' && best.e - best.s < 70) continue;
        spots.push({ kind, y, top, s: best.s, e: best.e, a });
      }
    }
    if (!spots.length) return;
    const layer = document.createElement('div');
    layer.className = 'pets'; layer.setAttribute('aria-hidden', 'true');
    app.appendChild(layer);
    const max = Math.min(4, Math.max(1, Math.round(app.scrollHeight / 330)));
    const used = [], kinds = { walk: 0, read: 0, lie: 0 };
    const order = spots.map(sp => ({ sp, k: rnd() })).sort((p, q) => p.k - q.k).map(p => p.sp);
    order.sort((p, q) => kinds[p.kind] - kinds[q.kind]);   // stable: keep shuffle, prefer variety below
    const placed = [];
    for (let round = 0; round < 3 && placed.length < max; round++) {
      for (const sp of order) {
        if (placed.length >= max) break;
        if (kinds[sp.kind] > round) continue;
        if (used.some(u => Math.abs(u - sp.top) < 120)) continue;   // keep them spread out
        const { w } = PET[sp.kind];
        const x = sp.kind === 'walk' ? sp.s : sp.s + Math.floor(rnd() * Math.max(1, sp.e - sp.s + 1) / 4) * 4;
        // one more check for this exact spot (and the whole walking run)
        if (!free(sp.kind === 'walk' ? sp.s : x, sp.y, sp.kind === 'walk' ? sp.e - sp.s + w : w, PET[sp.kind].h)) continue;
        const d = document.createElement('div');
        d.className = 'pet pet-' + sp.kind;
        d.style.left = x + 'px'; d.style.top = sp.y + 'px';
        if (sp.kind === 'lie') d.innerHTML = LIE_PARTS;
        layer.appendChild(d);
        blocks.push({ l: sp.kind === 'walk' ? sp.s : x, r: (sp.kind === 'walk' ? sp.e : x) + w, t: sp.y, b: sp.y + PET[sp.kind].h });
        used.push(sp.top); kinds[sp.kind]++;
        placed.push({ d, sp });
      }
    }
    if (STILL.matches) return;
    for (const { d, sp } of placed) if (sp.kind === 'walk') walkLoop(d, 0, sp.e - sp.s, rnd);
  }
  function walkLoop(w, min, max, rnd) {
    let x = min + rnd() * (max - min), dir = rnd() < .5 ? 1 : -1, last = 0, pause = 0;
    const step = now => {
      if (!w.isConnected) return;
      const dt = Math.min(64, now - (last || now)); last = now;
      if (pause > 0) { pause -= dt; if (pause <= 0) w.classList.remove('rest'); }
      else {
        x += dir * dt * 0.022;
        if (x >= max || x <= min) { x = Math.max(min, Math.min(max, x)); dir = -dir; pause = 1200 + rnd() * 1800; w.classList.add('rest'); }
      }
      w.style.transform = `translateX(${x.toFixed(1)}px)` + (dir > 0 ? ' scaleX(-1)' : '');
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  // Redraw the characters whenever a screen is drawn (any change of the app's direct content).
  let petTimer, petScreen = '';
  new MutationObserver(muts => {
    if (muts.every(m => [...m.addedNodes, ...m.removedNodes].every(n => n.nodeType === 1 && n.classList.contains('pets')))) return;
    const key = S.screen + ':' + (S.idx || 0);
    if (key !== petScreen) { petScreen = key; petSeed = (petSeed * 31 + key.length * 977 + (S.idx || 0) * 131 + Date.now() % 1000) % 2147483647 || 1; }
    clearTimeout(petTimer); petTimer = setTimeout(() => requestAnimationFrame(pets), 60);
  }).observe(app, { childList: true });
  let petResize;
  addEventListener('resize', () => { clearTimeout(petResize); petResize = setTimeout(pets, 200); });
  // images change the layout when they arrive: place again once they are in
  app.addEventListener('load', () => { clearTimeout(petTimer); petTimer = setTimeout(() => requestAnimationFrame(pets), 60); }, true);

  function renderIntro() {
    const geo = isQuizMode(S.mode);
    const n = geo ? 15 : G.FORMS[S.mode].split(' ').length;
    const rk = S.mode === 'flag' ? 'flagRules' : S.mode === 'map' ? 'mapRules' : geo ? 'geoRules' : 'rules';
    app.innerHTML = `
      ${top(t(S.mode))}
      <p class="meta-big">${t(S.mode + 'Meta')}</p>
      <h2 class="sec">${t('before')}</h2>
      <ol class="rules"><li>${t(rk + '1')}</li><li>${t(rk + '2')}</li><li>${t(rk + '3')}</li></ol>
      <h2 class="sec">${t('age')}</h2>
      <div class="chips">${['u16', '16-24', '25-39', '40+'].map(a => `<button class="chip ${S.age === a ? 'on' : ''}" data-act="age" data-a="${a}">${a === 'u16' ? t('ageU16') : a}</button>`).join('')}</div>
      <p class="muted small">${t('ageNote')}</p>
      ${initData && S.age !== 'u16' ? `<label class="check"><input type="checkbox" id="showName" data-act="showname" ${S.showName ? 'checked' : ''}><span>${t('showName')}<small>${t('showNameNote')}</small></span></label>` : ''}
      <button class="btn primary wide" data-act="start" ${S.age ? '' : 'disabled'}>${t('start')} · ${n}</button>`;
  }

  function fmtTime(ms) { const s = Math.max(0, Math.round(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }

  function renderTest() {
    const it = S.items[S.idx], n = S.items.length, practice = S.mode === 'practice';
    dailySave();
    const chosen = S.answers[S.idx];
    const showFeedback = practice && chosen !== null;
    const head = practice
      ? `<span class="pill">${t('t_' + S.ptype)}</span>`
      : `<span class="timer ${S.deadline - Date.now() < (isQuizMode(S.mode) ? 30000 : 60000) ? 'warn' : ''}" id="timer">${fmtTime(S.deadline - Date.now())}</span>`;
    let nav;
    if (practice) {
      nav = showFeedback ? `<button class="btn primary wide" data-act="next">${S.idx === n - 1 ? t('finish') : t('next')}</button>` : '';
    } else {
      nav = `<div class="nav"><button class="btn" data-act="prev" ${S.idx === 0 ? 'disabled' : ''}>${t('back')}</button>` +
        (S.idx === n - 1 ? `<button class="btn primary" data-act="finish">${t('finish')}</button>` : `<button class="btn ${chosen === null ? '' : 'primary'}" data-act="next">${chosen === null ? t('skip') : t('next')}</button>`) + '</div>';
    }
    app.innerHTML = `
      <header class="qhead">${backBtn()}<span class="count">${t('of', { i: S.idx + 1, n })}</span>${head}</header>
      <div class="progress"><i style="width:${(S.idx / n * 100).toFixed(1)}%"></i></div>
      <p class="prompt">${promptText(it)}</p>
      ${stimulusHTML(it, false)}
      ${optionsHTML(it, chosen, showFeedback ? 'feedback' : 'pick')}
      ${showFeedback ? `<div class="fb ${chosen === it.answer ? 'good' : 'bad'}"><b>${chosen === it.answer ? t('right') : t('wrongA')}</b> ${esc(explainText(it))}</div>` : ''}
      ${nav}`;
    if (it.type === 'memory' && !S.revealed) {
      clearTimeout(S.memTimer);
      S.memTimer = setTimeout(() => { S.revealed = true; renderTest(); }, it.data.showMs);
    }
  }

  function tickTimer() {
    const left = S.deadline - Date.now();
    const el = document.getElementById('timer');
    if (el) { el.textContent = fmtTime(left); el.classList.toggle('warn', left < (isQuizMode(S.mode) ? 30000 : 60000)); }
    if (left <= 0) finish();
  }

  function renderResult() {
    const R = S.result;
    if (S.mode === 'practice') {
      app.innerHTML = `
        ${top(t('practiceDone'))}
        <div class="score-big"><span class="iq">${R.raw}<small>/${R.total}</small></span><span class="cls">${t('t_' + S.ptype)}</span></div>
        <div class="actions">
          <button class="btn primary" data-act="practice" data-t="${S.ptype}">${t('again')}</button>
          <button class="btn" data-act="review">${t('review')}</button>
          <button class="btn" data-act="menu">${t('menu')}</button>
        </div>`;
      return;
    }

    if (R.error) {
      app.innerHTML = `${top(t(S.mode))}<div class="loading">${t('serverErr')}</div>
        <div class="actions"><button class="btn primary" data-act="retryfinish">${t('retry')}</button><button class="btn" data-act="menu">${t('menu')}</button></div>`;
      return;
    }
    if (!R.score) {
      app.innerHTML = `${top(t(S.mode))}<div class="loading">${t('calculating')}</div>`;
      return;
    }
    if (isQuizMode(S.mode)) { renderGeoResult(R); return; }
    const sc = R.score;
    const breakdown = Object.keys(R.byType).map(ty => {
      const b = R.byType[ty];
      return `<div class="brow"><span class="bname">${t('t_' + ty)}</span><span class="bbar"><i style="width:${(b.c / b.t * 100).toFixed(0)}%"></i></span><span class="bval">${b.c}/${b.t}</span></div>`;
    }).join('');
    let note = sc.cal ? t('calibrated', { n: sc.n }) : R.offline ? t('offline') : t('provisional', { n: sc.n, m: CONFIG.MIN_NORM_N });
    const extra = [];
    let rankNote = '';
    if (!S.ranked) extra.push(S.startNote === 'rate_limited' ? esc(limitMsg(false)) : t('notRanked'));
    else if (!R.inTime) extra.push(t('timeout'));
    else if (R.improved && R.me) rankNote = t('improved', { r: R.me.rank });
    else if (R.counted && R.me) rankNote = t('notImproved', { iq: computeIQ(R.me.raw, S.mode, R.hist).iq });
    else if (!R.counted && R.nextAt) rankNote = t('notCountedYet', { t: fmtWhen(R.nextAt) });
    if (S.age === 'u16') extra.push(t('u16'));
    app.innerHTML = `
      ${top(t(S.mode))}
      <div class="score-big"><span class="lbl2">${t('yourIQ')}</span><span class="iq">${sc.iq}</span><span class="cls">${t(iqClass(sc.iq))}</span></div>
      ${bellSVG(sc.iq)}
      <ul class="facts">
        <li>${t(sc.cal ? 'beat' : 'beatEst', { p: sc.pct })}</li>
        <li>${t('range', { a: sc.lo, b: sc.hi })}</li>
        ${R.me ? `<li class="rankli">${t('rankLine', { r: R.me.rank, n: R.boardTotal })}${rankNote ? `<small>${rankNote}</small>` : ''}</li>` : ''}
        <li>${t('correct', { c: R.raw, t: R.total })}</li>
        <li>${t('time', { m: fmtTime(R.duration * 1000) })}</li>
      </ul>
      <h2 class="sec">${t('bySection')}</h2>
      <div class="breakdown">${breakdown}</div>
      <p class="note">${note}</p>
      ${extra.map(x => `<p class="note">${x}</p>`).join('')}
      ${S.ranked && R.me ? notifyBox(R.notify) : ''}
      <div class="actions">
        <button class="btn primary share-big" data-act="share" ${S.sharing ? 'disabled' : ''}><span class="sb-ic" aria-hidden="true">🤝</span><span>${S.sharing ? t('sharing') : t('share')}</span></button>
        <button class="btn tint-green" data-act="board">${t('board')}</button>
        <button class="btn tint-purple" data-act="review">${t('review')}</button>
        <button class="btn tint-orange" data-act="intro" data-m="${S.mode}">${t('again')}</button>
        <button class="btn" data-act="menu">${t('menu')}</button>
      </div>`;
  }

  function renderGeoResult(R) {
    const breakdown = ['1', '2', '3'].map(n => S.mode + n).filter(k => R.byType[k]).map(k => {
      const b = R.byType[k];
      return `<div class="brow"><span class="bname">${t('t_geo' + k.slice(-1))}</span><span class="bbar"><i style="width:${(b.c / b.t * 100).toFixed(0)}%"></i></span><span class="bval">${b.c}/${b.t}</span></div>`;
    }).join('');
    const extra = [];
    let rankNote = '';
    if (!S.ranked) extra.push(S.startNote === 'rate_limited' ? esc(limitMsg(false)) : t('notRanked'));
    else if (!R.inTime) extra.push(t('timeout'));
    else if (R.improved && R.me) rankNote = t('improved', { r: R.me.rank });
    else if (R.counted && R.me) rankNote = t('geoNotImproved', { r: R.me.raw });
    else if (!R.counted && R.nextAt) rankNote = t('notCountedYet', { t: fmtWhen(R.nextAt) });
    if (S.age === 'u16') extra.push(t('u16'));
    app.innerHTML = `
      ${top(t(S.mode))}
      <div class="score-big geo"><span class="lbl2">${t(S.mode + 'Your')}</span><span class="iq">${R.raw}<small>/${R.total}</small></span><span class="cls">${t(geoClass(R.raw))}</span></div>
      <div class="geodots">${S.items.map((it, i) => `<i class="${S.answers[i] === it.answer ? 'ok' : ''}"></i>`).join('')}</div>
      <ul class="facts">
        ${R.me ? `<li class="rankli">${t('rankLine', { r: R.me.rank, n: R.boardTotal })}${rankNote ? `<small>${rankNote}</small>` : ''}</li>` : ''}
        <li>${t('correct', { c: R.raw, t: R.total })}</li>
        <li>${t('time', { m: fmtTime(R.duration * 1000) })}</li>
      </ul>
      <h2 class="sec">${t('bySection')}</h2>
      <div class="breakdown">${breakdown}</div>
      <p class="note">${t('geoNote')}</p>
      ${extra.map(x => `<p class="note">${x}</p>`).join('')}
      ${S.ranked && R.me ? notifyBox(R.notify) : ''}
      <div class="actions">
        <button class="btn primary share-big" data-act="share" ${S.sharing ? 'disabled' : ''}><span class="sb-ic" aria-hidden="true">🤝</span><span>${S.sharing ? t('sharing') : t('share')}</span></button>
        <button class="btn tint-green" data-act="board">${t('board')}</button>
        <button class="btn tint-purple" data-act="review">${t('review')}</button>
        <button class="btn tint-orange" data-act="intro" data-m="${S.mode}">${t('again')}</button>
        <button class="btn" data-act="menu">${t('menu')}</button>
      </div>`;
  }

  function fmtWhen(iso) {
    const d = new Date(iso), now = new Date();
    const time = d.toLocaleTimeString(S.lang === 'ru' ? 'ru-RU' : 'uz-UZ', { hour: '2-digit', minute: '2-digit' });
    return d.toDateString() === now.toDateString() ? time : t('tomorrowAt', { t: time });
  }

  // Opt-in switch for "you were overtaken" messages from the bot.
  function notifyBox(on) {
    return `<div class="notify${on ? ' on' : ''}">
      <div><b>${t('notifyTitle')}</b><small>${S.notifyErr ? t('notifyDenied') : t('notifyText')}</small></div>
      <button class="btn ${on ? '' : 'primary'}" data-act="notify" data-on="${on ? '0' : '1'}" ${S.notifyBusy ? 'disabled' : ''}>${on ? t('notifyOff') : t('notifyOn')}</button>
    </div>`;
  }

  function renderReview() {
    app.innerHTML = `
      ${top(t('review'))}
      ${S.items.map((it, i) => {
        const a = S.answers[i], okk = a === it.answer;
        return `<article class="rv ${okk ? 'good' : 'bad'}">
          <div class="rvh"><span class="count">${i + 1}</span><span class="pill">${t('t_' + it.type)}</span><span class="rvs">${okk ? '✓' : (a === null ? t('noAnswer') : '✗')}</span></div>
          <p class="prompt sm">${it.type === 'memory' ? t(it.data.reverse ? 'p_memRev' : 'p_mem') : promptText(it)}</p>
          ${it.type === 'memory' ? `<div class="stim series">${it.data.digits.map(d => `<span class="num">${d}</span>`).join('')}</div>` : stimulusHTML(it, true)}
          ${optionsHTML(it, a, 'review')}
          <p class="fbx">${esc(explainText(it))}</p>
        </article>`;
      }).join('')}
      <div class="actions"><button class="btn primary" data-act="menu">${t('menu')}</button></div>`;
  }

  function renderBoard() {
    const B = S.board, mode = S.boardMode;
    const tabs = `<div class="tabs">${['full', 'quick', 'geo', 'flag', 'map'].map(m => `<button class="${m === mode ? 'on' : ''}" data-act="boardmode" data-m="${m}">${t('tab_' + m)}</button>`).join('')}</div>`;
    let body;
    if (!B && S.boardErr) body = `<div class="loading">${t('boardOffline')}</div>`;
    else if (!B) body = `<div class="loading">…</div>`;
    else {
      const rows = B.top.map(r => {
        const val = isQuizMode(mode) ? r.raw + '/15' : computeIQ(r.raw, mode, B.hist).iq;
        const name = r.me ? (r.name ? esc(r.name) + ' · ' + t('you') : t('hiddenYou')) : (r.name ? esc(r.name) : t('hiddenPlayer'));
        const medal = r.rank <= 3 ? ` m${r.rank}` : '';
        return `<li class="lrow${r.me ? ' me' : ''}"><span class="place${medal}">${r.rank}</span><span class="lname">${name}</span><span class="liq">${val}</span><span class="ltime">${fmtTime(r.sec * 1000)}</span></li>`;
      }).join('');
      const meIn = B.top.some(r => r.me);
      const meRow = B.me && !meIn ? `<li class="lgap">⋯</li><li class="lrow me"><span class="place">${B.me.rank}</span><span class="lname">${B.me.show ? t('you') : t('hiddenYou')}</span><span class="liq">${isQuizMode(mode) ? B.me.raw + '/15' : computeIQ(B.me.raw, mode, B.hist).iq}</span><span class="ltime">${fmtTime(B.me.sec * 1000)}</span></li>` : '';
      const head = `<li class="lrow lhead"><span>${t('colPlace')}</span><span>${t('colName')}</span><span>${t(isQuizMode(mode) ? 'colScore' : 'colIQ')}</span><span>${t('colTime')}</span></li>`;
      const toggle = initData && B.me && !B.minor
        ? `<label class="check"><input type="checkbox" data-act="visibility" ${B.me.show ? 'checked' : ''}><span>${t('showName')}<small>${t('showNameNote')}</small></span></label>`
        : '';
      const status = B.me ? '' : `<p class="note">${initData ? t('youNotYet') : t('notRanked')}</p>`;
      body = `<p class="muted small livebar"><i class="live"></i>${t('participants', { n: B.total })} · ${t('updated', { t: S.boardAt ? S.boardAt.toLocaleTimeString(S.lang === 'ru' ? 'ru-RU' : 'uz-UZ', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '' })}</p>
        ${B.top.length ? `<ol class="ltable">${head}${rows}${meRow}</ol>` : `<div class="loading">${t('emptyBoard')}</div>`}
        ${status}${B.minor ? `<p class="note">${t('minorNote')}</p>` : ''}${toggle}
        ${initData && B.me ? notifyBox(B.notify) : ''}
        <p class="note">${isQuizMode(mode) ? t('geoNote') : B.total >= CONFIG.MIN_NORM_N ? t('calibrated', { n: B.total }) : t('provisional', { n: B.total, m: CONFIG.MIN_NORM_N })}</p>`;
    }
    app.innerHTML = `${top(t('board'))}${tabs}${body}
      <div class="actions"><button class="btn primary" data-act="intro" data-m="${mode}">${t(mode)}</button><button class="btn" data-act="menu">${t('menu')}</button></div>`;
  }

  async function loadBoard() {
    if (S.boardBusy) return;
    S.boardBusy = true;
    const mode = S.boardMode;
    try {
      const b = await api('board', { mode });
      if (mode === S.boardMode) { S.board = b; S.boardErr = false; S.boardAt = new Date(); }
    } catch (e) { S.boardErr = true; }
    S.boardBusy = false;
    if (S.screen === 'board') renderBoard();
  }

  /* ---------------- Checkers (shashki) vs the computer ---------------- */
  const CKL = ['easy', 'standard', 'hard'];
  let ckWorker = null, ckReq = 0;
  try { ckWorker = new Worker('ck-worker.js?v=1'); } catch (e) { ckWorker = null; }
  function ckThink(b, turn, level) {
    // The bot thinks in a background worker; if that is unavailable, on the page itself.
    return new Promise(resolve => {
      const id = ++ckReq, local = () => setTimeout(() => resolve(CK.bestMove(b, turn, level)), 30);
      if (!ckWorker) return local();
      let done = false;
      const fail = setTimeout(() => { if (!done) { done = true; ckWorker = null; local(); } }, 6000);
      const onMsg = e => { if (e.data.id !== id || done) return; done = true; clearTimeout(fail); ckWorker.removeEventListener('message', onMsg); resolve(e.data.m); };
      ckWorker.addEventListener('message', onMsg);
      ckWorker.onerror = () => { if (!done) { done = true; clearTimeout(fail); ckWorker = null; local(); } };
      ckWorker.postMessage({ id, b, t: turn, level });
    });
  }
  if (/[?&]ckdebug/.test(location.search)) window.__ck = () => S.ck;   // for automated tests only
  function ckNew(level, color) {
    const b = CK.initial();
    const me = color === 'black' ? -1 : color === 'white' ? 1 : (Math.random() < .5 ? 1 : -1);   // 1 = white (moves first)
    S.ck = { level, color, me, b, turn: 1, sel: null, steps: [], last: null, quiet: 0, over: null, busy: false,
      pieces: b.map((v, i) => v ? { id: i, cell: i, v } : null).filter(Boolean) };
    store.set('ckLevel', level);
  }
  const ckMoves = () => CK.moves(S.ck.b, S.ck.turn);
  const ckView = c => (S.ck && S.ck.me === -1 ? 63 - c : c);   // board cell <-> screen position (same in both directions)
  function renderCk() {
    if (S.ckConn && S.ckConn.step !== 'ok' && !S.ckWaitingReq) S.ckConn = null;   // left mid-request: don't get stuck
    if (S.ckConn) { renderCkConn(); if (S.ck && S.ck.online && !S.ck.over && S.ckConn.step === 'ok') ckPoll(); return; }
    const G = S.ck;
    if (!G) {
      const lv = S.ckLevel || store.get('ckLevel') || 'standard';
      const col = S.ckColor || store.get('ckColor') || 'white';
      const tab = S.ckTab === 'tn' ? 'tn' : 'bot';   // two tabs: against the bot, or a tournament with people
      const colors = `<h2 class="sec">${t('ckColor')}</h2>
        <div class="ckcol">${['white', 'black', 'random'].map(c => `<button class="ckcol-b${c === col ? ' on' : ''}" data-act="ckcolor" data-c="${c}"><i class="ckdot ${c === 'white' ? 'w' : c === 'black' ? 'b' : 'r'}"></i>${t('ckc_' + c)}</button>`).join('')}</div>`;
      let body;
      if (tab === 'bot') body = `
        <h2 class="sec">${t('ckLevel')}</h2>
        <div class="cklv">${CKL.map(l => `<button class="cklv-b${l === lv ? ' on' : ''}" data-act="cklvl" data-l="${l}"><b>${t('ck_' + l)}</b><span>${t('ck_' + l + 'D')}</span></button>`).join('')}</div>
        ${colors}
        <p class="muted small ckcolnote">${t('ckColNote')}</p>
        <button class="btn primary ckstart" data-act="ckstart" data-l="${lv}" data-c="${col}">${t('ckPlay')}</button>
        ${gamesLeftHTML()}
        <p class="muted small">${t('ckBotNote')}</p>`;
      else if (!initData) body = `<div class="ckempty">${t('ckNeedTg')}</div>`;
      else body = `<div id="cklobby">${tnTabHTML('ck')}</div>`;
      app.innerHTML = `${top(t('ck'))}
        ${modeSwitchHTML('cktab', tab)}
        ${body}
        <h2 class="sec">🏆 ${t('ckRank')}</h2>
        ${ckRankHTML()}
        <h2 class="sec">${t('ckRulesT')}</h2>
        <ol class="rules"><li>${t('ckR1')}</li><li>${t('ckR2')}</li><li>${t('ckR3')}</li><li>${t('ckR4')}</li></ol>`;
      if (!S.ckBoard && !S.ckBoardLoading) ckLoadBoard();
      if (tab === 'tn' && initData) ckLobbyStart();
      return;
    }
    if (G.online && G.status === 'waiting') { renderCkWait(); ckPoll(); return; }
    const caps = n => G.pieces.filter(p => CK.side(p.v) === n).length;
    let status;
    if (G.over) status = t(G.over === 'win' ? 'ckWin' : G.over === 'lose' ? (G.online ? 'ckLoseP' : 'ckLose') : G.over === 'cancel' ? 'ckCancelled' : 'ckDraw');
    else if (G.turn === G.me) status = t(ckMoves().some(m => m.caps.length) ? 'ckMustCap' : 'ckYour');
    else status = t(G.online ? 'ckOppTurn' : 'ckThinking');
    const endSub = !G.over ? '' : G.online ? t('ckEnd_' + (G.reason || 'nomoves') + (G.over === 'win' ? 'W' : G.over === 'lose' ? 'L' : ''), { n: G.opp && G.opp.name ? esc(G.opp.name) : '—' }) + (G.ranked ? ' ' + t('ckRanked') : '')
      : t(G.over === 'win' ? 'ckWinSub' : G.over === 'lose' ? 'ckLoseSub' : 'ckDrawSub');
    app.innerHTML = `${top(t('ck'))}
      <div class="ckbar${G.online ? ' on' : ''}">${G.online ? `<span class="ckchip ckopp">${G.tourney ? '🏆' : '👤'} ${esc((G.opp && G.opp.name) || '—')}</span>` : `<span class="ckchip">${t('ck_' + G.level)}</span>`}<span class="ckchip"><i class="ckdot ${G.me === 1 ? 'w' : 'b'}"></i>${t(G.me === 1 ? 'ckc_white' : 'ckc_black')}</span><span class="ckst ${G.turn === G.me && !G.over ? 'me' : ''}">${status}</span>
        ${G.online && !G.over ? `<span class="ckchip ckclock${G.turn === G.me ? ' me' : ''}" id="ckclock">⏱ ${ckClock(G)}</span>` : ''}
        <span class="ckcount"><i class="ckdot w"></i>${caps(1)} <i class="ckdot b"></i>${caps(-1)}</span></div>
      <div class="ckwrap"><div class="ckb" id="ckb">${ckBoardHTML()}</div></div>
      ${bdToolsHTML()}
      ${G.over ? `<div class="ckend ${G.over}"><div class="pet-big" aria-hidden="true"><div class="${G.over === 'win' ? 'pet-walkbig' : 'pet-read'}"></div></div>
        <b>${status}</b><span>${endSub}</span></div>` : ''}
      <div class="ckact">
        ${G.tourney ? tnGameButtons(G, 'ckresign') : `${G.over ? `<button class="btn primary" data-act="${G.online ? 'live' : 'ckagain'}">${G.online ? '⚔️ ' + t('lvMore') : t('ckAgain')}</button>` : `<button class="btn ghost" data-act="ckresign">${t('ckResign')}</button>`}
        ${G.online ? (G.over ? `<button class="btn ghost" data-act="menu">${t('menu')}</button>` : '') : `<button class="btn ghost" data-act="cklevels">${t('ckChange')}</button>`}`}
      </div>${G.tourney && G.over ? `<p class="muted small tnback">${t('tnAutoBack')}</p>` : ''}${G.tourney ? `<div id="wothers">${tnOthersHTML(!!G.over)}</div>` : ''}`;
    if (G.tourney) watchEnsure(tnLiveOthers().map(x => x.id));
    if (G.tourney && G.over) tnReturnSoon('ck', G);
    if (G.online) { if (!G.over) { ckPoll(); ckTickStart(); } }
    else if (!G.over && G.turn !== G.me && !G.busy) ckBot();
  }
  /* ---------------- XO (tic-tac-toe) ----------------
     Against the bot on the phone (easy / medium / unbeatable, score kept for the session), or in tournaments:
     best of 3 rounds, checked on the server (xo.js is shared), 15 s per move. */
  const XOL = ['easy', 'medium', 'hard'];
  const xoMark = v => v === 1 ? '<svg viewBox="0 0 100 100" class="xm x" aria-hidden="true"><path d="M26 26 74 74M74 26 26 74"/></svg>'
    : v === -1 ? '<svg viewBox="0 0 100 100" class="xm o" aria-hidden="true"><circle cx="50" cy="50" r="26"/></svg>' : '';
  // cells; `act` = clickable, `mini` = small watch board
  function xoCellsHTML(b, act, mini, fresh) {
    const ln = new Set(XO.line(b) || []);
    return b.map((v, i) => {
      const lbl = v === 1 ? '✕' : v === -1 ? '○' : t('xoEmpty');
      const cls = `xoc${ln.has(i) ? ' win' : ''}${fresh === i ? ' new' : ''}`;
      return mini ? `<div class="${cls}">${xoMark(v)}</div>`
        : `<button type="button" class="${cls}" data-act="xocell" data-i="${i}"${act && !v ? '' : ' disabled'} aria-label="${i + 1}: ${lbl}">${xoMark(v)}</button>`;
    }).join('');
  }
  function xoSound(r, mine) {   // after a move: place sound, then the end of a round
    if (!r || !r.roundOver) { SFX.play('move'); return; }
    SFX.play('move');
    SFX.play(r.roundWinner === 0 ? 'draw' : mine ? 'ding' : 'check', 0.15);
  }
  // ---- against the bot ----
  function xoLocalStart(again) {
    const L = S.xoLocal, level = S.xoLevel || store.get('xoLevel') || 'medium';
    const first = again && L ? -L.first : 1;    // who opens swaps every game
    S.xoLocal = { level, b: XO.empty(), turn: first, first, me: 1, over: null, sc: L && again ? L.sc : { me: 0, bot: 0, draw: 0 }, fresh: null };
    renderXo();
    if (first !== 1) xoLocalBot();
  }
  function xoLocalEnd(L) {
    const w = XO.winner(L.b);
    if (w === null) return false;
    L.over = w === 0 ? 'draw' : w === L.me ? 'win' : 'lose';
    crSettle(L);
    L.sc[L.over === 'win' ? 'me' : L.over === 'lose' ? 'bot' : 'draw']++;
    haptic('notificationOccurred', L.over === 'win' ? 'success' : 'warning');
    setTimeout(() => FX.end(document.getElementById('xob'), L.over), 120);
    return true;
  }
  function xoLocalTap(i) {
    const L = S.xoLocal; if (!L || L.over || L.turn !== L.me || L.b[i]) return;
    L.b = L.b.slice(); L.b[i] = L.me; L.fresh = i; L.turn = -L.me; haptic('impactOccurred', 'light'); SFX.play('move');
    if (!xoLocalEnd(L)) xoLocalBot();
    renderXo();
  }
  function xoLocalBot() {
    const L = S.xoLocal; if (!L || L.over) return;
    setTimeout(() => {
      if (S.xoLocal !== L || L.over || L.turn === L.me) return;
      const i = XO.bestMove(L.b, -L.me, L.level);
      if (i === null) return;
      L.b = L.b.slice(); L.b[i] = -L.me; L.fresh = i; L.turn = L.me; SFX.play('move');
      xoLocalEnd(L);
      if (S.screen === 'xo') renderXo();
    }, 450 + Math.random() * 350);
  }
  // ---- tournament match ----
  function xoFromServer(v) {
    return { online: true, id: v.id, me: v.me, opp: v.opp, s: v.board, turn: v.turn, status: v.status, version: v.version, plies: v.plies,
      left: v.left, leftAt: Date.now(), tourney: v.tourney, bot: !!v.bot, last: v.last, reason: v.reason,
      over: v.status === 'over' ? (v.result === v.me ? 'win' : 'lose') : null, showLast: 0 };
  }
  async function xoOpen(id) {
    try {
      const r = await ckApi('xo_state', { id, v: -1 });
      if (!r.game) { toast(t('ckErrNet')); go('games'); return; }
      S.xo = xoFromServer(r.game); S.xoLocal = null; S.screen = 'xo'; render();
    } catch (e) { toast(t('ckErrNet')); go('games'); }
  }
  // a finished round stays on screen for a moment (with its line) before the empty board of the next one
  const ROUND_SHOW_MS = 1400;
  function xoApply(G, v) {
    const theirs = v.last && v.last.by !== G.me && v.version !== G.version;
    if (theirs) { haptic('impactOccurred', 'light'); xoSound(v.last, false); }
    if (v.last && v.last.roundOver && v.version !== G.version) { G.showLast = Date.now() + ROUND_SHOW_MS; setTimeout(() => { if (S.screen === 'xo' && S.xo === G) renderXo(); }, ROUND_SHOW_MS + 30); }
    Object.assign(G, { s: v.board, turn: v.turn, status: v.status, version: v.version, plies: v.plies, left: v.left, leftAt: Date.now() + (v.last && v.last.roundOver && v.status === 'active' ? ROUND_SHOW_MS : 0), last: v.last, reason: v.reason, opp: v.opp || G.opp });
    if (v.status === 'over' && !G.over) {
      G.over = v.result === G.me ? 'win' : 'lose';
      haptic('notificationOccurred', G.over === 'win' ? 'success' : 'warning');
      setTimeout(() => fxEnd(G.id, v.plies, G.over, document.getElementById('xob')), G.showLast > Date.now() ? ROUND_SHOW_MS : 100);
    }
    if (S.screen === 'xo' && S.xo === G) { renderXo(); crAfterGames(); }   // XO redraws without render()
  }
  async function xoPoll() {
    const G = S.xo; if (!G || G.over || G.polling) return;
    G.polling = true; let fails = 0;
    while (S.xo === G && !G.over) {
      try {
        const r = await ckApi('xo_state', { id: G.id, v: G.version, since: G.bot ? undefined : (S.gSince[G.id] || 0) }, WAIT_MS);
        if (S.xo !== G) break;
        if (r.msgs && r.msgs.length) tnAddMsgs(G.id, r.msgs);
        fails = 0;
        if (r.error) break;
        if (r.game && (r.game.version !== G.version || r.game.status === 'over')) xoApply(G, r.game);
      } catch (e) {
        if (S.xo !== G) break;
        if (++fails > 2) toast(t('ckErrNet'));
        await new Promise(x => setTimeout(x, Math.min(8000, 2000 * fails)));
      }
    }
    G.polling = false;
  }
  async function xoSend(cell) {
    const G = S.xo;
    if (!G || G.over || G.busy || G.turn !== G.me || G.showLast > Date.now() || !G.s || G.s.b[cell]) return;
    const r0 = XO.play(G.s, cell, G.me, 1);   // shown at once; the server has the final word
    if (!r0) return;
    G.busy = true; const was = { s: G.s, turn: G.turn };
    G.s = r0.s; G.turn = r0.s.t; G.fresh = cell; haptic('impactOccurred', 'light'); xoSound(r0, true);
    // the next turn's clock: full 15 s (after the round pause when a round just ended)
    G.left = 15; G.leftAt = Date.now() + (r0.roundOver ? ROUND_SHOW_MS : 0);
    if (r0.roundOver) G.showLast = Date.now() + ROUND_SHOW_MS;
    renderXo();
    try {
      const r = await ckApi('xo_move', { id: G.id, v: G.version, from: cell, path: [cell] });
      if (r.game) { const keep = G.showLast; G.version = -1; xoApply(G, r.game); if (keep > Date.now()) G.showLast = keep; }
      else { G.s = was.s; G.turn = was.turn; G.showLast = 0; }
      if (r.error && r.error !== 'stale') toast(t('ckErrNet'));
    } catch (e) { G.s = was.s; G.turn = was.turn; G.showLast = 0; toast(t('ckErrNet')); }
    finally { G.busy = false; if (S.screen === 'xo' && S.xo === G) renderXo(); }
  }
  function xoResign() {
    const G = S.xo; if (!G || G.over) return;
    confirmBox(t('ckResignQ'), async ok => {
      if (!ok) return;
      try { const r = await ckApi('xo_resign', { id: G.id }); if (r.game) { G.version = -1; xoApply(G, r.game); } } catch (e) { toast(t('ckErrNet')); }
    });
  }
  const xoLeft = G => Math.max(0, Math.min(15, Math.round((G.left || 0) - Math.max(0, Date.now() - G.leftAt) / 1000)));
  function xoTickStart() {
    if (S.xoTick) return;
    S.xoTick = setInterval(() => {
      const G = S.xo, el = document.getElementById('xoclock');
      if (!G || G.over || S.screen !== 'xo') { clearInterval(S.xoTick); S.xoTick = null; return; }
      const sec = xoLeft(G);
      if (el) { el.textContent = '⏱ 0:' + String(sec).padStart(2, '0'); el.classList.toggle('low', G.turn === G.me && sec <= 5); }
      if (G.turn === G.me && sec > 0 && sec <= 5 && G.tk !== sec) { G.tk = sec; SFX.play('tick'); }
    }, 1000);
  }
  function xoLobbyStart() {
    if (S.xoLobbyTimer) return;
    const tick = async () => {
      if (S.screen !== 'xo' || S.xo || S.xoLocal || S.xoTab !== 'tn') { clearInterval(S.xoLobbyTimer); S.xoLobbyTimer = null; return; }
      try { S.xoLobby = await ckApi('tn_lobby', { game: 'xo' }); } catch (e) { if (!S.xoLobby) S.xoLobby = { tourneys: [], tmine: null }; }
      const el = document.getElementById('xolobby');
      if (el && S.screen === 'xo' && !S.xo && !S.xoLocal) el.innerHTML = tnTabHTML('xo');
    };
    tick(); S.xoLobbyTimer = setInterval(() => { if (!document.hidden && !isIdle()) tick(); }, 8000);
  }
  function renderXo() {
    const G = S.xo, L = S.xoLocal;
    if (G) {   // tournament match
      const showing = G.showLast > Date.now() && G.s.last;
      const b = showing ? G.s.last : G.s.b, myTurn = !G.over && !showing && G.turn === G.me;
      const sc = G.s.sc || [0, 0], mine = G.me === 1 ? sc[0] : sc[1], theirs = G.me === 1 ? sc[1] : sc[0];
      const lastRound = G.s.rounds && G.s.rounds.length ? G.s.rounds[G.s.rounds.length - 1] : null;
      const status = G.over ? t(G.over === 'win' ? 'ckWin' : 'ckLoseP')
        : showing ? t(lastRound === 0 ? 'xoRoundDraw' : lastRound === G.me ? 'xoRoundWin' : 'xoRoundLose')
        : t(myTurn ? 'ckYour' : 'ckOppTurn');
      const endSub = G.over ? t('xoEnd_' + (G.reason || 'rounds') + (G.over === 'win' ? 'W' : 'L'), { n: esc((G.opp && G.opp.name) || '—'), a: mine, b: theirs }) : '';
      const round = Math.min(G.s.round || 1, 4);
      app.innerHTML = `${top(t('xo'))}
        <div class="ckbar on"><span class="ckchip ckopp">${G.tourney ? '🏆' : '⚔️'} ${esc((G.opp && G.opp.name) || '—')}</span><span class="ckchip xome">${t('xoYou')} ${xoMark(G.me)}</span><span class="ckst ${myTurn ? 'me' : ''}">${status}</span>
          ${!G.over ? `<span class="ckchip ckclock${myTurn ? ' me' : ''}" id="xoclock">⏱ 0:${String(xoLeft(G)).padStart(2, '0')}</span>` : ''}</div>
        <div class="xoscore" aria-live="polite"><span>${t(round >= 4 ? 'xoSudden' : 'xoRound', { r: round })}</span><b>${t('you')} ${mine} : ${theirs}</b></div>
        <div class="ckwrap"><div class="ckb xob" id="xob">${xoCellsHTML(b, myTurn, false, showing ? null : G.fresh)}</div></div>
        ${bdToolsHTML()}
        ${G.over ? `<div class="ckend ${G.over}"><div class="pet-big" aria-hidden="true"><div class="${G.over === 'win' ? 'pet-walkbig' : 'pet-read'}"></div></div><b>${status}</b><span>${endSub}</span></div>` : ''}
        <div class="ckact">${G.tourney ? tnGameButtons(G, 'xoresign') : G.over ? `<button class="btn primary" data-act="live">⚔️ ${t('lvMore')}</button><button class="btn ghost" data-act="menu">${t('menu')}</button>` : `<button class="btn ghost" data-act="xoresign">${t('ckResign')}</button>`}</div>${G.over && G.tourney ? `<p class="muted small tnback">${t('tnAutoBack')}</p>` : ''}${G.tourney ? `<div id="wothers">${tnOthersHTML(!!G.over)}</div>` : ''}`;
      G.fresh = null;
      if (G.tourney) watchEnsure(tnLiveOthers().map(x => x.id));
      if (G.over) { if (G.tourney) tnReturnSoon('xo', G); } else { xoPoll(); xoTickStart(); }
      return;
    }
    if (L) {   // against the bot
      const myTurn = !L.over && L.turn === L.me;
      const status = L.over ? t(L.over === 'win' ? 'xoWin' : L.over === 'lose' ? 'xoLose' : 'xoDraw') : t(myTurn ? 'ckYour' : 'ckThinking');
      app.innerHTML = `${top(t('xo'))}
        <div class="ckbar"><span class="ckchip">🤖 ${t('xo_' + L.level)}</span><span class="ckchip xome">${t('xoYou')} ${xoMark(L.me)}</span><span class="ckst ${myTurn ? 'me' : ''}">${status}</span></div>
        <div class="xoscore"><span>${t('xoScoreT')}</span><b>${t('you')} ${L.sc.me} : ${L.sc.bot} 🤖 · ${t('xoDraws', { n: L.sc.draw })}</b></div>
        <div class="ckwrap"><div class="ckb xob" id="xob">${xoCellsHTML(L.b, myTurn, false, L.fresh)}</div></div>
        ${bdToolsHTML()}
        <div class="ckact">${L.over ? `<button class="btn primary" data-act="xoagain">${t('xoAgain')}</button>` : ''}<button class="btn ghost" data-act="xolevels">${t('ckChange')}</button></div>`;
      L.fresh = null;
      return;
    }
    const lv = S.xoLevel || store.get('xoLevel') || 'medium', tab = S.xoTab === 'tn' ? 'tn' : 'bot';
    let body;
    if (tab === 'bot') body = `<h2 class="sec">${t('ckLevel')}</h2>
      <div class="cklv">${XOL.map(l => `<button class="cklv-b${l === lv ? ' on' : ''}" data-act="xolvl" data-l="${l}"><b>${t('xo_' + l)}</b><span>${t('xo_' + l + 'D')}</span></button>`).join('')}</div>
      <button class="btn primary ckstart" data-act="xostart">${t('ckPlay')}</button>
      ${gamesLeftHTML()}`;
    else if (!initData) body = `<div class="ckempty">${t('ckNeedTg')}</div>`;
    else body = `<div id="xolobby">${tnTabHTML('xo')}</div>`;
    app.innerHTML = `${top(t('xo'))}${modeSwitchHTML('xotab', tab)}${body}
      <h2 class="sec">${t('ckRulesT')}</h2><ol class="rules"><li>${t('xoR1')}</li><li>${t('xoR2')}</li><li>${t('xoR3')}</li></ol>`;
    if (tab === 'tn' && initData) xoLobbyStart();
  }
  // Checkers ranking: only games between two real players count (games, wins, losses, draws, rating).
  function ckRankHTML() {
    const B = S.ckBoard;
    if (!B) return `<div class="loading small">…</div>`;
    const head = `<li class="ckrow lhead"><span>${t('colPlace')}</span><span>${t('colName')}</span><span>${t('ckColGames')}</span><span>${t('ckColWLD')}</span><span>${t('ckColRating')}</span></li>`;
    const row = (r, me) => `<li class="ckrow${me ? ' me' : ''}"><span class="place${r.rank <= 3 ? ' m' + r.rank : ''}">${r.rank}</span><span class="lname">${me ? (r.name ? esc(r.name) + ' · ' + t('you') : t('you')) : (r.name ? esc(r.name) : t('hiddenPlayer'))}</span><span>${r.games}</span><span class="ckwld"><b class="w">${r.wins}</b>–<b class="l">${r.losses}</b>–${r.draws}</span><span class="ckrt">${r.rating}</span></li>`;
    const meIn = B.top.some(r => r.me);
    const rows = B.top.map(r => row(r, r.me)).join('') + (B.me && !meIn ? `<li class="lgap">⋯</li>` + row(B.me, true) : '');
    const mine = B.me ? `<p class="ckme">${t('ckMine', { r: B.me.rank, n: B.total, g: B.me.games, w: B.me.wins, l: B.me.losses })}</p>` : '';
    return B.top.length ? `${mine}<ol class="ltable">${head}${rows}</ol><p class="muted small">${t('ckRankHow')}</p>`
      : `<div class="ckempty">${t('ckRankEmpty')}</div><p class="muted small">${t('ckRankHow')}</p>`;
  }
  async function ckLoadBoard() {
    S.ckBoardLoading = true;
    try { S.ckBoard = await api('ck_board', {}); }
    catch (e) { S.ckBoard = { top: [], total: 0, me: null }; }   // no games recorded yet (or offline): show the empty table
    S.ckBoardLoading = false;
    if (S.screen === 'ck' && !S.ck) renderCk();
  }
  function ckBoardHTML() {
    const G = S.ck, ms = G.turn === G.me && !G.over && !G.busy ? ckMoves() : [];
    const movable = new Set(ms.map(m => m.from));
    const cand = G.sel === null ? [] : ms.filter(m => m.from === G.sel && G.steps.every((c, k) => m.path[k] === c));
    const targets = new Set(cand.map(m => m.path[G.steps.length]).filter(x => x !== undefined));
    const lastCells = new Set(G.last ? [G.last.from, ...G.last.path] : []);
    let sq = '';
    // When playing black the board is turned round, so your own pieces are always at the bottom.
    for (let d = 0; d < 64; d++) {
      const i = ckView(d), dark = ((i >> 3) + (i & 7)) % 2 === 1;
      sq += `<div class="cks ${dark ? 'd' : 'l'}${lastCells.has(i) ? ' last' : ''}${targets.has(i) ? ' tgt' : ''}"${dark ? ` data-act="cksq" data-i="${i}"` : ''}></div>`;
    }
    const capNow = new Set(G.sel !== null && cand.length ? cand[0].caps.slice(0, G.steps.length) : []);
    const pcs = G.pieces.map(p => {
      const at = p.id === G.selId && G.steps.length ? G.steps[G.steps.length - 1] : p.cell;
      const cls = ['ckp', p.v > 0 ? 'w' : 'b', Math.abs(p.v) === 2 ? 'k' : '', movable.has(p.cell) && G.sel === null ? 'can' : '', p.cell === G.sel ? 'sel' : '', capNow.has(p.cell) ? 'gone' : ''].filter(Boolean).join(' ');
      return `<div class="${cls}" data-pid="${p.id}" style="left:${(ckView(at) & 7) * 12.5}%;top:${(ckView(at) >> 3) * 12.5}%"></div>`;
    }).join('');
    return sq + pcs;
  }
  function ckSync() {   // redraw the board only, so pieces glide instead of jumping
    const el = document.getElementById('ckb');
    if (!el) return render();
    const G = S.ck, ms = G.turn === G.me && !G.over && !G.busy ? ckMoves() : [];
    const html = ckBoardHTML();
    const tmp = document.createElement('div'); tmp.innerHTML = html;
    // squares: replace classes in place
    const newSq = tmp.querySelectorAll('.cks'), oldSq = el.querySelectorAll('.cks');
    newSq.forEach((n, i) => { oldSq[i].className = n.className; });
    // pieces: move existing elements (CSS transition does the glide), drop captured ones
    const keep = new Set();
    tmp.querySelectorAll('.ckp').forEach(n => {
      keep.add(n.dataset.pid);
      let o = el.querySelector(`.ckp[data-pid="${n.dataset.pid}"]`);
      if (!o) { el.appendChild(n.cloneNode()); return; }
      o.className = n.className; o.style.left = n.style.left; o.style.top = n.style.top;
    });
    el.querySelectorAll('.ckp').forEach(o => { if (!keep.has(o.dataset.pid)) { o.classList.add('gone'); setTimeout(() => o.remove(), 260); } });
    void ms;
  }
  function ckCommit(m) {
    const G = S.ck, wasMan = Math.abs(G.b[m.from]) === 1, before = G.b;
    G.b = CK.apply(G.b, m);
    ckFxMove(m, before, G.b);
    const p = G.pieces.find(x => x.cell === m.from);
    G.pieces = G.pieces.filter(x => !m.caps.includes(x.cell));
    p.cell = m.to; p.v = G.b[m.to];
    G.last = m; G.sel = null; G.selId = null; G.steps = [];
    G.quiet = (m.caps.length || wasMan) ? 0 : G.quiet + 1;
    G.turn = -G.turn;
    haptic('impactOccurred', m.caps.length ? 'medium' : 'light');
    if (!CK.moves(G.b, G.turn).length) G.over = G.turn === G.me ? 'lose' : 'win';
    else if (G.quiet >= 30) G.over = 'draw';   // 15 moves each with only kings moving and nothing taken
    if (G.over) { haptic('notificationOccurred', G.over === 'win' ? 'success' : 'warning'); fxEnd(G.id, G.plies, G.over, document.getElementById('ckb')); setTimeout(() => { if (S.screen === 'ck') render(); }, 450); }
  }
  async function ckBot() {
    const G = S.ck; G.busy = true;
    const [m] = await Promise.all([ckThink(G.b.slice(), -G.me, G.level), new Promise(r => setTimeout(r, 450))]);
    if (S.ck !== G || G.over || !m) { if (S.ck === G) G.busy = false; return; }
    // show the bot's move step by step
    const p = G.pieces.find(x => x.cell === m.from);
    G.sel = m.from; G.selId = p.id; G.steps = [];
    for (let k = 0; k < m.path.length; k++) {
      G.steps.push(m.path[k]);
      if (S.screen === 'ck' && S.ck === G) ckSyncBot(m, k);
      await new Promise(r => setTimeout(r, 300));
    }
    if (S.ck !== G) return;
    ckCommit(m); G.busy = false;
    if (S.screen === 'ck') { if (G.over) return; render(); }
  }
  function ckSyncBot(m, k) {
    const el = document.getElementById('ckb'); if (!el) return;
    const G = S.ck, p = G.pieces.find(x => x.id === G.selId), at = m.path[k];
    const o = el.querySelector(`.ckp[data-pid="${p.id}"]`);
    if (o) { o.style.left = (ckView(at) & 7) * 12.5 + '%'; o.style.top = (ckView(at) >> 3) * 12.5 + '%'; o.classList.add('sel'); }
    const capCell = m.caps[k];
    if (capCell !== undefined) { const c = G.pieces.find(x => x.cell === capCell); const co = c && el.querySelector(`.ckp[data-pid="${c.id}"]`); if (co) co.classList.add('gone'); }
  }
  /* ---- playing against real people (friend link, lobby) ---- */
  const ckApi = (action, extra, ms) => api(action, Object.assign({ lang: S.lang, show: !!S.showName }, extra || {}), ms);
  const WAIT_MS = 30000;   // for state requests the server holds open (see api)
  // Opens the Mini App itself (BotFather: Main Mini App), straight into this game.
  const ckLink = id => `https://t.me/IQvsAIbot?startapp=ck_${id}`;   // opens the app straight into the game (bot's Main Mini App)
  // Connecting screen between the two players: 'make' (creating), 'join' (joining), 'ok' (both in).
  function ckConn(step, name) {
    clearTimeout(S.ckConnT);
    S.ckConn = step ? { step, name: name || '', at: Date.now() } : null;
    if (step === 'ok') S.ckConnT = setTimeout(() => { S.ckConn = null; if (S.screen === 'ck') render(); }, 1700);
    if (S.screen === 'ck') render();
  }
  function renderCkConn() {
    const C = S.ckConn, G = S.ck, ok = C.step === 'ok';
    const myCol = G && G.me ? (G.me === 1 ? 'w' : 'b') : C.step === 'make' && S.ckMakeColor !== 'random' ? (S.ckMakeColor === 'black' ? 'b' : 'w') : 'r';
    const oppCol = myCol === 'w' ? 'b' : myCol === 'b' ? 'w' : 'r';
    const title = t(ok ? 'ckConnOk' : C.step === 'join' ? 'ckConnJoin' : 'ckConnMake');
    const sub = ok ? t('ckConnOkSub', { n: esc(C.name || '—') }) : t('ckConnSub');
    app.innerHTML = `${top(t('ck'))}
      <div class="ckconn${ok ? ' ok' : ''}" role="status" aria-live="polite">
        <div class="ckc-row">
          <div class="ckc-p"><span class="ckc-av"><i class="ckdot big ${myCol}"></i></span><small>${t('ckYou')}</small></div>
          <div class="ckc-line" aria-hidden="true"><i></i><i></i><i></i><b>${ok ? '✓' : ''}</b></div>
          <div class="ckc-p"><span class="ckc-av${ok ? '' : ' q'}">${ok ? `<i class="ckdot big ${oppCol}"></i>` : '?'}</span><small>${ok ? esc(C.name || '—') : t('ckFriendWord')}</small></div>
        </div>
        <b class="ckc-t">${title}</b><span class="ckc-s">${sub}</span>
      </div>`;
  }
  function ckFromServer(v) {
    const over = v.status !== 'over' ? null : v.result === null ? 'cancel' : v.result === 0 ? 'draw' : v.result === v.me ? 'win' : 'lose';
    return { online: true, id: v.id, version: v.version, me: v.me, b: v.board, turn: v.turn, last: v.last, plies: v.plies,
      status: v.status, over, reason: v.reason, opp: v.opp, left: v.left, leftAt: Date.now(), ranked: v.ranked, creator: v.creator, open: v.open, tourney: tnAdopt(v), bot: !!v.bot,
      sel: null, selId: null, steps: [], busy: false, pieces: v.board.map((p, i) => p ? { id: i, cell: i, v: p } : null).filter(Boolean) };
  }
  function ckOpen(v) {   // show a game the server sent
    if (!v) return;
    if (v.game === 'cs') { csOpen(v); return; }   // a chess game id: show it on the chess screen
    S.ck = ckFromServer(v); S.screen = 'ck';
    if (S.ck.over) haptic('notificationOccurred', S.ck.over === 'win' ? 'success' : 'warning');
    render();
  }
  const ckErr = e => toast(t(e === 'taken' ? 'ckErrTaken' : e === 'ended' ? 'ckErrEnded' : e === 'not_found' ? 'ckErrNotFound' : e === 'offline' ? 'ckErrOffline' : e === 'busy' ? 'ckErrBusy' : e === 'in_tourney' ? 'tnErr_in_tourney' : 'ckErrNet'));
  async function ckStartOnline(kind, extra) {
    if (S.ckWaitingReq) return; S.ckWaitingReq = true;
    const joining = kind === 'ck_join';
    S.ckMakeColor = (extra && extra.color) || 'random';
    S.ck = null; S.screen = 'ck'; ckConn(joining ? 'join' : 'make');
    const t0 = Date.now();
    let r = null, err = null;
    try { r = await ckApi(kind, extra); if (r.error && !r.game) err = r.error; } catch (e) { err = e.code || 'net'; }
    await new Promise(x => setTimeout(x, Math.max(0, 900 - (Date.now() - t0))));   // no flicker on fast networks
    S.ckWaitingReq = false;
    if (err) { ckConn(null); ckErr(err); if (err === 'in_tourney' && r && r.tourney) tnEnter(r.tourney); return; }
    if (r.error === 'busy') toast(t('ckErrBusy'));
    const v = r.game;
    if (v.game === 'cs') { ckConn(null); S.screen = 'cs'; csOpen(v); return; }
    S.ck = ckFromServer(v);
    if (v.status === 'active' && !S.ck.over && (joining || r.error !== 'busy') && v.plies === 0) {
      haptic('notificationOccurred', 'success');
      ckConn('ok', v.opp && v.opp.name);
    } else { ckConn(null); ckOpen(v); }
  }
  function renderCkWait() {
    const G = S.ck, myCol = G.me === 1 ? 'w' : 'b';
    app.innerHTML = `${top(t('ck'))}
      <div class="ckconn wait" role="status">
        <div class="ckc-row">
          <div class="ckc-p"><span class="ckc-av"><i class="ckdot big ${myCol}"></i></span><small>${t('ckYou')} · ${t(G.me === 1 ? 'ckc_white' : 'ckc_black')}</small></div>
          <div class="ckc-line" aria-hidden="true"><i></i><i></i><i></i></div>
          <div class="ckc-p"><span class="ckc-av q">?</span><small>${t(G.open ? 'ckOppWord' : 'ckFriendWord')}</small></div>
        </div>
        <b class="ckc-t">${t(G.open ? 'ckWaitOpen' : 'ckWaitFriend')}</b>
        ${G.open ? `<span class="ckc-s">${t('ckWaitOpenSub')}</span>` : ''}
      </div>
      ${G.open ? '' : `<ol class="cksteps">
          <li><b>1</b><span>${t('ckStep1')}</span></li>
          <li><b>2</b><span>${t('ckStep2')}</span></li>
          <li><b>3</b><span>${t('ckStep3')}</span></li>
        </ol>
        <button class="btn primary share-big wait-share" data-act="ckshare"><span class="sb-ic" aria-hidden="true">📨</span><span>${t('ckShareBtn')}</span></button>
        <button class="btn ghost ckcopy1" data-act="ckcopy">🔗 ${t('ckCopyLink')}</button>`}
      <div class="ckact"><button class="btn ghost" data-act="ckresign">${t('ckCancelWait')}</button></div>`;
  }
  // Best: a picture card with a "Play" button, sent to any chat (Telegram 8.0+). Otherwise the plain link.
  async function gameShareCard(kind, id) {
    if (!(tg && tg.shareMessage && tg.isVersionAtLeast && tg.isVersionAtLeast('8.0'))) return false;
    if (S.gameSharing) return true;   // second tap while the card is being made: ignore it
    S.gameSharing = true;
    try {
      const r = await api(kind + '_share', { id, lang: S.lang });
      if (!r || !r.id) return false;
      tg.shareMessage(r.id);
      return true;
    } catch (e) { return false; } finally { S.gameSharing = false; }
  }
  async function ckShare() {
    const G = S.ck; if (!G) return;
    if (await gameShareCard('ck', G.id)) return;
    const link = ckLink(G.id), text = t('ckShareText');
    if (tg && tg.openTelegramLink) tg.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`);
    else if (navigator.share) navigator.share({ text: text + ' ' + link }).catch(() => { });
    else ckCopy();
  }
  function ckCopy() {
    const link = ckLink(S.ck.id);
    (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(() => toast(t('ckCopied')), () => toast(link));
  }
  const ckClock = G => { const s = Math.max(0, Math.round((G.left || 0) - (Date.now() - G.leftAt) / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  function ckTickStart() {
    if (S.ckTick) return;
    S.ckTick = setInterval(() => {
      const G = S.ck, el = document.getElementById('ckclock');
      if (!G || !G.online || G.over || S.screen !== 'ck') { clearInterval(S.ckTick); S.ckTick = null; return; }
      if (el) el.textContent = '⏱ ' + ckClock(G);
      const sec = Math.round((G.left || 0) - (Date.now() - G.leftAt) / 1000);
      if (G.turn === G.me && sec > 0 && sec <= 10 && G.tk !== sec) { G.tk = sec; SFX.play('tick'); if (el) el.classList.add('low'); }
    }, 1000);
  }
  // Waits for the other player: the server answers as soon as something changes (or after ~20 s).
  async function ckPoll() {
    if (S.ckPolling) return;
    S.ckPolling = true;
    let fails = 0;
    while (S.screen === 'ck' && S.ck && S.ck.online && !S.ck.over) {
      const G = S.ck;
      try {
        const r = await ckApi('ck_state', { id: G.id, v: G.version, since: G.bot ? undefined : (S.gSince[G.id] || 0) }, WAIT_MS);
        if (r.msgs && r.msgs.length) tnAddMsgs(G.id, r.msgs);
        fails = 0;
        if (S.ck === G && r.game) await ckApplyServer(r.game);
        else if (r.error) { ckErr(r.error); break; }
      } catch (e) { if (++fails > 2) toast(t('ckErrNet')); await new Promise(x => setTimeout(x, 2000)); }
    }
    S.ckPolling = false;
  }
  async function ckApplyServer(v) {
    const G = S.ck;
    if (!G || G.id !== v.id) return;
    if (v.version === G.version) { G.left = v.left; G.leftAt = Date.now(); return; }
    if (v.version < G.version) return;
    const wasWaiting = G.status === 'waiting';
    const oppMove = v.last && v.last.by !== G.me && v.plies === G.plies + 1 && G.status === 'active' && !G.busy;
    if (oppMove && S.screen === 'ck') {
      // the opponent's move glides across the board, one jump at a time
      const m = v.last; G.busy = true;
      const p = G.pieces.find(x => x.cell === m.from);
      if (p) {
        G.sel = m.from; G.selId = p.id; G.steps = [];
        for (let k = 0; k < m.path.length; k++) { G.steps.push(m.path[k]); ckSyncBot(m, k); await new Promise(x => setTimeout(x, 300)); }
        G.pieces = G.pieces.filter(x => !m.caps.includes(x.cell));
        p.cell = m.path[m.path.length - 1]; p.v = v.board[p.cell];
        haptic('impactOccurred', m.caps.length ? 'medium' : 'light');
        ckFxMove(m, G.b, v.board);
      }
      if (S.ck !== G) return;
      Object.assign(G, { b: v.board, turn: v.turn, last: v.last, plies: v.plies, version: v.version, status: v.status, left: v.left, leftAt: Date.now(), ranked: v.ranked, opp: v.opp, sel: null, selId: null, steps: [], busy: false });
      if (!p) G.pieces = v.board.map((q, i) => q ? { id: i, cell: i, v: q } : null).filter(Boolean);
    } else if (v.last && v.last.by === G.me && v.plies === G.plies && !wasWaiting) {
      Object.assign(G, { version: v.version, left: v.left, leftAt: Date.now(), status: v.status, ranked: v.ranked });   // our own move, already on screen
    } else {
      const keepPieces = G.b.join() === v.board.join();
      const fresh = ckFromServer(v); if (keepPieces) fresh.pieces = G.pieces;
      S.ck = fresh;
    }
    const N = S.ck;
    if (v.status === 'over') {
      N.over = v.result === null ? 'cancel' : v.result === 0 ? 'draw' : v.result === N.me ? 'win' : 'lose';
      N.reason = v.reason; N.ranked = v.ranked;
      haptic('notificationOccurred', N.over === 'win' ? 'success' : 'warning');
      fxEnd(N.id, v.plies, N.over, document.getElementById('ckb'));
      S.ckBoard = null;
    }
    if (wasWaiting && v.status === 'active' && !N.over) { haptic('notificationOccurred', 'success'); ckConn('ok', N.opp && N.opp.name); return; }
    if (S.screen === 'ck') render();
  }
  async function ckSendMove(m) {
    const G = S.ck;
    // show it at once, then let the server confirm
    G.busy = true;
    const p = G.pieces.find(x => x.cell === m.from);
    G.pieces = G.pieces.filter(x => !m.caps.includes(x.cell));
    p.cell = m.to; p.v = m.king ? 2 * G.me : G.b[m.from];
    const before = G.b;
    G.b = CK.apply(G.b, m); G.turn = -G.turn; G.last = Object.assign({ by: G.me }, m); G.plies++;
    ckFxMove(m, before, G.b);
    G.sel = null; G.selId = null; G.steps = [];
    haptic('impactOccurred', m.caps.length ? 'medium' : 'light');
    ckSync();
    let r = null;
    for (let tries = 0; tries < 2 && !r; tries++) {
      try { r = await ckApi('ck_move', { id: G.id, v: G.version, from: m.from, path: m.path }); }
      catch (e) { await new Promise(x => setTimeout(x, 1200)); }
    }
    if (S.ck !== G) return;
    G.busy = false;
    if (!r) { toast(t('ckErrNet')); try { const s2 = await ckApi('ck_state', { id: G.id, v: -1 }); if (s2.game) { S.ck = ckFromServer(s2.game); } } catch (e) { } if (S.screen === 'ck') render(); return; }
    if (r.error) {
      if (r.error !== 'stale') toast(t('ckErrSync'));
      if (r.game) S.ck = ckFromServer(r.game);
      if (S.screen === 'ck') render(); return;
    }
    const v = r.game;
    Object.assign(G, { version: v.version, left: v.left, leftAt: Date.now(), status: v.status, ranked: v.ranked, b: v.board, turn: v.turn });
    if (v.status === 'over') { G.over = v.result === 0 ? 'draw' : v.result === G.me ? 'win' : 'lose'; G.reason = v.reason; S.ckBoard = null; haptic('notificationOccurred', G.over === 'win' ? 'success' : 'warning'); }
    setTimeout(() => { if (S.screen === 'ck' && S.ck === G) render(); }, 280);
  }
  // Lobby: who is online, open challenges, invitations for me (refreshed every 4 s while open).
  function ckLobbyHTML() {
    const L = S.ckLobby;
    if (!L) return `<div class="loading small">…</div>`;
    const sec = (title, inner) => `<h2 class="sec">${title}</h2>${inner}`;
    let h = '';
    if (L.mine && L.mine.status === 'active') h += `<button class="btn primary ckstart" data-act="ckresume">${t('ckResume')}</button>`;
    if (L.invites.length) h += sec(t('ckInvites'), `<ul class="cklist">${L.invites.map(x => `<li><span class="ckwho">♟ ${esc(x.name)}</span><span class="ckbtns"><button class="btn primary sm" data-act="ckjoin" data-id="${x.id}">${t('ckAccept')}</button></span></li>`).join('')}</ul>`);
    if (L.open.length) h += sec(t('ckOpenGames'), `<ul class="cklist">${L.open.map(x => `<li><span class="ckwho">${esc(x.name)} <i class="ckdot ${x.color === 1 ? 'w' : 'b'}"></i></span><button class="btn primary sm" data-act="ckjoin" data-id="${x.id}">${t('ckJoin')}</button></li>`).join('')}</ul>`);
    h += sec(`🟢 ${t('ckOnline')} · ${L.online.length}`, L.online.length
      ? `<ul class="cklist">${L.online.map(x => `<li><span class="ckwho"><i class="ckon${x.playing ? ' busy' : ''}"></i>${esc(x.name)}</span>${x.playing ? `<span class="muted small">${t('ckPlaying')}</span>` : `<button class="btn ghost sm" data-act="ckinvite" data-id="${x.id}">${t('ckInvite')}</button>`}</li>`).join('')}</ul>`
      : `<div class="ckempty">${t('ckNobody')}</div>`);
    h += `<button class="btn primary ckstart" data-act="ckopen">📣 ${t('ckOpenBtn')}</button><p class="muted small">${t('ckOpenNote')}</p>`;
    return h;
  }
  function ckLobbyStart() {
    if (S.ckLobbyTimer) return;
    const tick = async () => {
      if (S.screen !== 'ck' || S.ck || S.ckTab !== 'tn') { clearInterval(S.ckLobbyTimer); S.ckLobbyTimer = null; return; }
      try { S.ckLobby = await ckApi('ck_lobby'); } catch (e) { if (!S.ckLobby) S.ckLobby = { online: [], open: [], invites: [], mine: null, tourneys: [], tmine: null }; }
      const el = document.getElementById('cklobby');
      if (el && S.screen === 'ck' && !S.ck) el.innerHTML = tnTabHTML('ck');
    };
    tick(); S.ckLobbyTimer = setInterval(() => { if (!document.hidden && !isIdle()) tick(); }, 8000);
  }

  function ckTap(i) {
    const G = S.ck; if (!G || G.over || G.busy || G.turn !== G.me) return;
    const ms = ckMoves();
    const own = CK.side(G.b[i]) === G.me;
    if (own && G.steps.length === 0) {
      if (!ms.some(m => m.from === i)) { toast(t(ms.some(m => m.caps.length) ? 'ckMustCapT' : 'ckNoMove')); return; }
      G.sel = G.sel === i ? null : i; G.selId = G.sel === null ? null : G.pieces.find(x => x.cell === i).id; G.steps = [];
      haptic('selectionChanged'); ckSync(); return;
    }
    if (G.sel === null) return;
    const cand = ms.filter(m => m.from === G.sel && G.steps.every((c, k) => m.path[k] === c) && m.path[G.steps.length] === i);
    if (!cand.length) { if (G.steps.length === 0) { G.sel = null; G.selId = null; ckSync(); } return; }
    G.steps.push(i);
    const done = cand.find(m => m.path.length === G.steps.length);
    if (done && cand.every(m => m.path.length === G.steps.length)) {
      if (G.online) { ckSendMove(done); return; }
      ckCommit(done); ckSync(); setTimeout(() => { if (S.screen === 'ck' && S.ck === G) render(); }, 280); return;
    }
    haptic('selectionChanged'); ckSync();
  }

  /* ---------------- Chess: bot, friend link, live players ---------------- */
  const PCN = ['', 'p', 'n', 'b', 'r', 'q', 'k'];
  const csPiece = v => `<svg viewBox="0 0 40 40" aria-hidden="true"><use href="#cp-${v > 0 ? 'w' : 'b'}${PCN[Math.abs(v)]}"/></svg>`;
  // Piece pictures (Cburnett, Wikimedia Commons, CC BY-SA 3.0) are loaded once, the first time chess opens.
  function csSprite() {
    if (document.getElementById('cs-sprite') || S.csSpriteLoading) return;
    S.csSpriteLoading = true;
    fetch('chpieces.svg?v=1').then(r => r.text()).then(x => {
      const d = document.createElement('div'); d.id = 'cs-sprite'; d.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden'; d.innerHTML = x;
      document.body.appendChild(d);
      if (S.screen === 'cs') render();
    }).catch(() => { S.csSpriteLoading = false; });
  }
  let csWorker = null, csReq = 0;
  function csThink(s, level) {
    // The bot thinks in a background worker; if that is unavailable, on the page itself.
    return new Promise(resolve => {
      const id = ++csReq, local = () => setTimeout(() => resolve(CH.bestMove(s, level)), 30);
      if (csWorker === null) { try { csWorker = new Worker('ch-worker.js?v=1'); } catch (e) { csWorker = false; } }
      if (!csWorker) return local();
      let done = false;
      const fail = setTimeout(() => { if (!done) { done = true; csWorker = false; local(); } }, 9000);
      const onMsg = e => { if (e.data.id !== id || done) return; done = true; clearTimeout(fail); csWorker.removeEventListener('message', onMsg); resolve(e.data.m); };
      csWorker.addEventListener('message', onMsg);
      csWorker.onerror = () => { if (!done) { done = true; clearTimeout(fail); csWorker = false; local(); } };
      csWorker.postMessage({ id, s, level });
    });
  }
  if (/[?&]ckdebug/.test(location.search)) window.__cs = () => S.cs;   // for automated tests only
  const csPiecesOf = b => b.map((v, i) => v ? { id: 'p' + i, cell: i, v } : null).filter(Boolean);
  // Moves the piece elements for move m so they glide; falls back to a fresh set if anything disagrees.
  function csMovePieces(G, m, nb) {
    let pcs = G.pieces.slice();
    const capAt = m.k === 2 ? m.to + 8 * (G.s.b[m.from] > 0 ? 1 : -1) : m.to;
    pcs = pcs.filter(p => p.cell !== capAt || p.cell === m.from);
    const p = pcs.find(x => x.cell === m.from);
    if (p) { p.cell = m.to; p.v = nb[m.to]; }
    if (m.k === 3 || m.k === 4) { const rf = m.k === 3 ? m.from + 3 : m.from - 4, rt = m.k === 3 ? m.from + 1 : m.from - 1, r = pcs.find(x => x.cell === rf); if (r) r.cell = rt; }
    const okSet = pcs.length === nb.filter(Boolean).length && pcs.every(x => nb[x.cell] === x.v);
    G.pieces = okSet ? pcs : csPiecesOf(nb);
  }
  function csNew(level, color) {
    const s = CH.initial();
    const me = color === 'black' ? -1 : color === 'white' ? 1 : (Math.random() < .5 ? 1 : -1);
    S.cs = { level, color, me, s, sel: null, last: null, over: null, reason: null, busy: false, promo: null, pieces: csPiecesOf(s.b) };
    store.set('csLevel', level);
  }
  const csView = c => (S.cs && S.cs.me === -1 ? 63 - c : c);
  const csMyMoves = () => { const G = S.cs; return G && !G.over && !G.busy && G.s.t === G.me && (!G.online || G.status === 'active') ? CH.moves(G.s) : []; };
  // Captured pieces: what is missing from the starting set, and the material difference.
  function csCaptured(b) {
    const start = { 1: 8, 2: 2, 3: 2, 4: 2, 5: 1 }, have = { 1: {}, '-1': {} };
    for (const v of b) if (v && Math.abs(v) !== 6) { const sd = v > 0 ? 1 : -1; have[sd][Math.abs(v)] = (have[sd][Math.abs(v)] || 0) + 1; }
    const val = { 1: 1, 2: 3, 3: 3, 4: 5, 5: 9 }, lost = { 1: [], '-1': [] }; let mat = 0;
    for (const sd of [1, -1]) for (const a of [5, 4, 3, 2, 1]) {
      const n = Math.max(0, start[a] - (have[sd][a] || 0));
      for (let k = 0; k < n; k++) lost[sd].push(a * sd);
      mat += sd * val[a] * (have[sd][a] || 0);
    }
    return { lost, mat };   // lost[1] = white pieces taken by black; mat > 0 = white is ahead
  }
  function csCapRow(side, G) {
    const c = csCaptured(G.s.b), taken = c.lost[-side], plus = side * c.mat;
    return `<div class="cscap">${taken.map(v => `<i>${csPiece(v)}</i>`).join('')}${plus > 0 ? `<b>+${plus}</b>` : ''}</div>`;
  }
  function renderCs() {
    csSprite();
    if (S.csConn && S.csConn.step !== 'ok' && !S.csWaitingReq) S.csConn = null;
    if (S.csConn) { renderCsConn(); if (S.cs && S.cs.online && !S.cs.over && S.csConn.step === 'ok') csPoll(); return; }
    const G = S.cs;
    if (!G) {
      const lv = S.csLevel || store.get('csLevel') || 'standard';
      const col = S.csColor || store.get('csColor') || 'white';
      const tab = S.csTab === 'tn' ? 'tn' : 'bot';   // two tabs: against the bot, or a tournament with people
      const colors = `<h2 class="sec">${t('ckColor')}</h2>
        <div class="ckcol">${['white', 'black', 'random'].map(c => `<button class="ckcol-b${c === col ? ' on' : ''}" data-act="cscolor" data-c="${c}"><i class="ckdot ${c === 'white' ? 'w' : c === 'black' ? 'b' : 'r'}"></i>${t('ckc_' + c)}</button>`).join('')}</div>`;
      let body;
      if (tab === 'bot') body = `
        <h2 class="sec">${t('ckLevel')}</h2>
        <div class="cklv">${CKL.map(l => `<button class="cklv-b${l === lv ? ' on' : ''}" data-act="cslvl" data-l="${l}"><b>${t('ck_' + l)}</b><span>${t('cs_' + l + 'D')}</span></button>`).join('')}</div>
        ${colors}
        <p class="muted small ckcolnote">${t('csColNote')}</p>
        <button class="btn primary ckstart" data-act="csstart" data-l="${lv}" data-c="${col}">${t('ckPlay')}</button>
        ${gamesLeftHTML()}
        <p class="muted small">${t('ckBotNote')}</p>`;
      else if (!initData) body = `<div class="ckempty">${t('ckNeedTg')}</div>`;
      else body = `<div id="cslobby">${tnTabHTML('cs')}</div>`;
      app.innerHTML = `${top(t('cs'))}
        ${modeSwitchHTML('cstab', tab)}
        ${body}
        <h2 class="sec">🏆 ${t('csRank')}</h2>
        ${csRankHTML()}
        <h2 class="sec">${t('ckRulesT')}</h2>
        <ol class="rules"><li>${t('csR1')}</li><li>${t('csR2')}</li><li>${t('csR3')}</li><li>${t('csR4')}</li></ol>
        <p class="muted small">${t('csCredit')}</p>`;
      if (!S.csBoard && !S.csBoardLoading) csLoadBoard();
      if (tab === 'tn' && initData) csLobbyStart();
      return;
    }
    if (G.online && G.status === 'waiting') { renderCsWait(); csPoll(); return; }
    const check = !G.over && CH.inCheck(G.s);
    let status;
    if (G.over) status = t(G.over === 'win' ? 'ckWin' : G.over === 'lose' ? (G.online ? 'ckLoseP' : 'ckLose') : G.over === 'cancel' ? 'ckCancelled' : 'ckDraw');
    else if (G.s.t === G.me) status = t(check ? 'csCheckYou' : 'ckYour');
    else status = t(G.online ? 'ckOppTurn' : 'ckThinking');
    const oppName = G.online ? esc((G.opp && G.opp.name) || '—') : '🤖 ' + t('ck_' + G.level);
    const endSub = !G.over ? '' : csEndText(G);
    app.innerHTML = `${top(t('cs'))}
      <div class="ckbar${G.online ? ' on' : ''}"><span class="ckchip ckopp">${G.online ? (G.tourney ? '🏆 ' : '👤 ') : ''}${oppName}</span><span class="ckchip"><i class="ckdot ${G.me === 1 ? 'w' : 'b'}"></i>${t(G.me === 1 ? 'ckc_white' : 'ckc_black')}</span><span class="ckst ${G.s.t === G.me && !G.over ? 'me' : ''}${check ? ' chk' : ''}">${status}</span>
        ${G.online && !G.over ? csClocksHTML(G) : ''}</div>
      ${csCapRow(-G.me, G)}
      <div class="ckwrap"><div class="ckb csb" id="csb">${csBoardHTML()}</div></div>
      ${csCapRow(G.me, G)}
      ${bdToolsHTML()}
      ${G.promo ? csPromoHTML() : ''}
      ${G.over ? `<div class="ckend ${G.over}"><div class="pet-big" aria-hidden="true"><div class="${G.over === 'win' ? 'pet-walkbig' : 'pet-read'}"></div></div>
        <b>${status}</b><span>${endSub}</span></div>` : ''}
      <div class="ckact">
        ${G.tourney ? tnGameButtons(G, 'csresign') : `${G.over ? `<button class="btn primary" data-act="${G.online ? 'live' : 'csagain'}">${G.online ? '⚔️ ' + t('lvMore') : t('ckAgain')}</button>` : `<button class="btn ghost" data-act="csresign">${t('ckResign')}</button>`}
        ${G.online ? (G.over ? `<button class="btn ghost" data-act="menu">${t('menu')}</button>` : '') : `<button class="btn ghost" data-act="cslevels">${t('ckChange')}</button>`}`}
      </div>${G.tourney && G.over ? `<p class="muted small tnback">${t('tnAutoBack')}</p>` : ''}${G.tourney ? `<div id="wothers">${tnOthersHTML(!!G.over)}</div>` : ''}`;
    if (G.tourney) watchEnsure(tnLiveOthers().map(x => x.id));
    if (G.tourney && G.over) tnReturnSoon('cs', G);
    if (G.online) { if (!G.over) { csPoll(); csTickStart(); } }
    else if (!G.over && G.s.t !== G.me && !G.busy) csBot();
  }
  function csEndText(G) {
    const r = G.reason || 'mate', n = G.opp && G.opp.name ? esc(G.opp.name) : '—';
    if (r === 'mate' || r === 'resign' || r === 'timeout') {
      const key = 'csEnd_' + r + (G.over === 'win' ? 'W' : 'L') + (G.online ? '' : 'B');
      return t(key, { n }) + (G.online && G.ranked ? ' ' + t('ckRanked') : '');
    }
    if (r === 'cancel' || r === 'expired') return t('ckEnd_' + r);
    return t('csEnd_' + r) + (G.online && G.ranked ? ' ' + t('ckRanked') : '');
  }
  function csBoardHTML() {
    const G = S.cs, ms = csMyMoves();
    const movable = new Set(ms.map(m => m.from));
    const tg2 = G.sel === null ? [] : ms.filter(m => m.from === G.sel);
    const targets = new Map(tg2.map(m => [m.to, m.cap ? 'cap' : 'mv']));
    const lastCells = new Set(G.last ? [G.last.from, G.last.to] : []);
    const kChk = !G.over && CH.inCheck(G.s) ? G.s.b.indexOf(6 * G.s.t) : -1;
    let sq = '';
    for (let d = 0; d < 64; d++) {
      const i = csView(d), dark = ((i >> 3) + (i & 7)) % 2 === 1, r = d >> 3, c = d & 7;
      const coord = (c === 0 ? `<em class="rk">${8 - (i >> 3)}</em>` : '') + (r === 7 ? `<em class="fl">${'abcdefgh'[i & 7]}</em>` : '');
      sq += `<div class="cks css ${dark ? 'd' : 'l'}${lastCells.has(i) ? ' last' : ''}${i === G.sel ? ' sel' : ''}${targets.has(i) ? ' tgt ' + targets.get(i) : ''}${i === kChk ? ' chk' : ''}${movable.has(i) && G.sel === null ? ' can' : ''}" data-act="cssq" data-i="${i}">${coord}</div>`;
    }
    const pcs = G.pieces.map(p => `<div class="csp${p.cell === G.sel ? ' sel' : ''}" data-pid="${p.id}" style="left:${(csView(p.cell) & 7) * 12.5}%;top:${(csView(p.cell) >> 3) * 12.5}%">${csPiece(p.v)}</div>`).join('');
    return sq + pcs;
  }
  function csSync() {   // redraw squares and slide pieces, without rebuilding the page
    const el = document.getElementById('csb');
    if (!el) return render();
    const tmp = document.createElement('div'); tmp.innerHTML = csBoardHTML();
    const newSq = tmp.querySelectorAll('.cks'), oldSq = el.querySelectorAll('.cks');
    newSq.forEach((n, i) => { if (oldSq[i]) oldSq[i].className = n.className; });
    const keep = new Set();
    tmp.querySelectorAll('.csp').forEach(n => {
      keep.add(n.dataset.pid);
      const o = el.querySelector(`.csp[data-pid="${n.dataset.pid}"]`);
      if (!o) { el.appendChild(n); return; }
      o.className = n.className; o.style.left = n.style.left; o.style.top = n.style.top;
      if (o.innerHTML !== n.innerHTML) o.innerHTML = n.innerHTML;   // promotion
    });
    el.querySelectorAll('.csp').forEach(o => { if (!keep.has(o.dataset.pid)) { o.classList.add('gone'); setTimeout(() => o.remove(), 260); } });
  }
  function csPromoHTML() {
    const me = S.cs.me;
    return `<div class="cspromo" role="dialog" aria-label="${t('csPromo')}"><b>${t('csPromo')}</b><div>${[5, 4, 3, 2].map(p => `<button data-act="cspromo" data-p="${p}" aria-label="${t('csPc' + p)}">${csPiece(p * me)}</button>`).join('')}</div>
      <button class="btn ghost sm" data-act="cspromo" data-p="0">${t('ckCancelWait')}</button></div>`;
  }
  function csTap(i) {
    const G = S.cs; if (!G || G.over || G.busy || G.promo || G.s.t !== G.me) return;
    const ms = csMyMoves();
    const v = G.s.b[i], own = v && (v > 0 ? 1 : -1) === G.me;
    if (G.sel !== null) {
      const cand = ms.filter(m => m.from === G.sel && m.to === i);
      if (cand.length) {
        if (cand.length > 1) { G.promo = { from: G.sel, to: i }; render(); return; }   // pawn reaches the last row: choose a piece
        csPlay(cand[0]); return;
      }
    }
    if (own) {
      if (!ms.some(m => m.from === i)) { G.sel = null; toast(t(CH.inCheck(G.s) ? 'csInCheckT' : 'csNoMove')); csSync(); return; }
      G.sel = G.sel === i ? null : i; haptic('selectionChanged'); csSync(); return;
    }
    if (G.sel !== null) { G.sel = null; csSync(); }
  }
  function csPlay(m) {
    const G = S.cs; G.sel = null; G.promo = null;
    if (G.online) { csSendMove(m); return; }
    csCommit(m); csSync();
    setTimeout(() => { if (S.screen === 'cs' && S.cs === G) render(); }, 280);
  }
  function csCommit(m) {
    const G = S.cs, ns = CH.apply(G.s, m);
    csFxMove(m, G.s, ns);
    csMovePieces(G, m, ns.b);
    G.s = ns; G.last = m; G.sel = null;
    haptic('impactOccurred', m.cap ? 'medium' : 'light');
    const st = CH.status(ns);
    if (st) {
      G.over = st.result === 0 ? 'draw' : st.result === G.me ? 'win' : 'lose'; G.reason = st.reason;
      haptic('notificationOccurred', G.over === 'win' ? 'success' : 'warning');
      fxEnd(G.id, G.plies, G.over, document.getElementById('csb'));
      setTimeout(() => { if (S.screen === 'cs') render(); }, 450);
    }
  }
  async function csBot() {
    const G = S.cs; G.busy = true;
    const [m] = await Promise.all([csThink(G.s, G.level), new Promise(r => setTimeout(r, 350))]);
    if (S.cs !== G || G.over || !m) { if (S.cs === G) G.busy = false; return; }
    const real = CH.find(G.s, m.from, m.to, m.promo);   // the worker's answer is checked like any other move
    G.busy = false;
    if (!real) { csBot(); return; }
    csCommit(real);
    if (S.screen === 'cs') { csSync(); if (!G.over) setTimeout(() => { if (S.screen === 'cs' && S.cs === G) render(); }, 280); }
  }
  // Chess ranking: games between real players only.
  function csRankHTML() {
    const keep = S.ckBoard; S.ckBoard = S.csBoard;
    const html = ckRankHTML().replace(t('ckRankEmpty'), t('csRankEmpty'));
    S.ckBoard = keep; return html;
  }
  async function csLoadBoard() {
    S.csBoardLoading = true;
    try { S.csBoard = await api('cs_board', {}); }
    catch (e) { S.csBoard = { top: [], total: 0, me: null }; }
    S.csBoardLoading = false;
    if (S.screen === 'cs' && !S.cs) renderCs();
  }
  /* ---- chess against real people ---- */
  const csLink = id => `https://t.me/IQvsAIbot?startapp=cs_${id}`;   // opens the app straight into the game (bot's Main Mini App)
  function csConn(step, name) {
    clearTimeout(S.csConnT);
    S.csConn = step ? { step, name: name || '', at: Date.now() } : null;
    if (step === 'ok') S.csConnT = setTimeout(() => { S.csConn = null; if (S.screen === 'cs') render(); }, 1700);
    if (S.screen === 'cs') render();
  }
  const csKingIcon = col => col === 'r' ? '<i class="ckdot big r"></i>' : `<span class="cskic">${csPiece(col === 'w' ? 6 : -6)}</span>`;
  function renderCsConn() {
    const C = S.csConn, G = S.cs, ok = C.step === 'ok';
    const myCol = G && G.me ? (G.me === 1 ? 'w' : 'b') : C.step === 'make' && S.csMakeColor !== 'random' ? (S.csMakeColor === 'black' ? 'b' : 'w') : 'r';
    const oppCol = myCol === 'w' ? 'b' : myCol === 'b' ? 'w' : 'r';
    app.innerHTML = `${top(t('cs'))}
      <div class="ckconn${ok ? ' ok' : ''}" role="status" aria-live="polite">
        <div class="ckc-row">
          <div class="ckc-p"><span class="ckc-av">${csKingIcon(myCol)}</span><small>${t('ckYou')}</small></div>
          <div class="ckc-line" aria-hidden="true"><i></i><i></i><i></i><b>${ok ? '✓' : ''}</b></div>
          <div class="ckc-p"><span class="ckc-av${ok ? '' : ' q'}">${ok ? csKingIcon(oppCol) : '?'}</span><small>${ok ? esc(C.name || '—') : t('ckFriendWord')}</small></div>
        </div>
        <b class="ckc-t">${t(ok ? 'ckConnOk' : C.step === 'join' ? 'ckConnJoin' : 'ckConnMake')}</b><span class="ckc-s">${ok ? t('ckConnOkSub', { n: esc(C.name || '—') }) : t('ckConnSub')}</span>
      </div>`;
  }
  function csFromServer(v) {
    const over = v.status !== 'over' ? null : v.result === null ? 'cancel' : v.result === 0 ? 'draw' : v.result === v.me ? 'win' : 'lose';
    return { online: true, id: v.id, version: v.version, me: v.me, s: v.board, last: v.last, plies: v.plies,
      status: v.status, over, reason: v.reason, opp: v.opp, left: v.left, clocks: v.clocks || null, leftAt: Date.now(), ranked: v.ranked, creator: v.creator, open: v.open, tourney: tnAdopt(v), bot: !!v.bot,
      sel: null, promo: null, busy: false, pieces: csPiecesOf(v.board.b) };
  }
  function csOpen(v) {
    if (!v) return;
    if (v.game !== 'cs') { ckOpen(v); return; }   // a checkers game id: show it on the checkers screen
    S.cs = csFromServer(v); S.screen = 'cs';
    if (S.cs.over) haptic('notificationOccurred', S.cs.over === 'win' ? 'success' : 'warning');
    render();
  }
  async function csStartOnline(kind, extra) {
    if (S.csWaitingReq) return; S.csWaitingReq = true;
    const joining = kind === 'cs_join';
    S.csMakeColor = (extra && extra.color) || 'random';
    S.cs = null; S.screen = 'cs'; csConn(joining ? 'join' : 'make');
    const t0 = Date.now();
    let r = null, err = null;
    try { r = await ckApi(kind, extra); if (r.error && !r.game) err = r.error; } catch (e) { err = e.code || 'net'; }
    await new Promise(x => setTimeout(x, Math.max(0, 900 - (Date.now() - t0))));
    S.csWaitingReq = false;
    if (err) { csConn(null); ckErr(err); if (err === 'in_tourney' && r && r.tourney) tnEnter(r.tourney); return; }
    if (r.error === 'busy') toast(t('ckErrBusy'));
    const v = r.game;
    if (v.game !== 'cs') { csConn(null); S.screen = 'ck'; ckOpen(v); return; }
    S.cs = csFromServer(v);
    if (v.status === 'active' && !S.cs.over && (joining || r.error !== 'busy') && v.plies === 0) {
      haptic('notificationOccurred', 'success');
      csConn('ok', v.opp && v.opp.name);
    } else { csConn(null); csOpen(v); }
  }
  function renderCsWait() {
    const G = S.cs, myCol = G.me === 1 ? 'w' : 'b';
    app.innerHTML = `${top(t('cs'))}
      <div class="ckconn wait" role="status">
        <div class="ckc-row">
          <div class="ckc-p"><span class="ckc-av">${csKingIcon(myCol)}</span><small>${t('ckYou')} · ${t(G.me === 1 ? 'ckc_white' : 'ckc_black')}</small></div>
          <div class="ckc-line" aria-hidden="true"><i></i><i></i><i></i></div>
          <div class="ckc-p"><span class="ckc-av q">?</span><small>${t(G.open ? 'ckOppWord' : 'ckFriendWord')}</small></div>
        </div>
        <b class="ckc-t">${t(G.open ? 'ckWaitOpen' : 'ckWaitFriend')}</b>
        ${G.open ? `<span class="ckc-s">${t('ckWaitOpenSub')}</span>` : ''}
      </div>
      ${G.open ? '' : `<ol class="cksteps">
          <li><b>1</b><span>${t('ckStep1')}</span></li>
          <li><b>2</b><span>${t('ckStep2')}</span></li>
          <li><b>3</b><span>${t('ckStep3')}</span></li>
        </ol>
        <button class="btn primary share-big wait-share" data-act="csshare"><span class="sb-ic" aria-hidden="true">📨</span><span>${t('ckShareBtn')}</span></button>
        <button class="btn ghost ckcopy1" data-act="cscopy">🔗 ${t('ckCopyLink')}</button>`}
      <div class="ckact"><button class="btn ghost" data-act="csresign">${t('ckCancelWait')}</button></div>`;
  }
  async function csShare() {
    const G = S.cs; if (!G) return;
    if (await gameShareCard('cs', G.id)) return;
    const link = csLink(G.id), text = t('csShareText');
    if (tg && tg.openTelegramLink) tg.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`);
    else if (navigator.share) navigator.share({ text: text + ' ' + link }).catch(() => { });
    else csCopy();
  }
  function csCopy() {
    const link = csLink(S.cs.id);
    (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(() => toast(t('ckCopied')), () => toast(link));
  }
  // Blitz: each player's own clock. Only the side to move counts down (from the last server update).
  const csClockSec = (G, side) => { const c = G.clocks, base = side === 1 ? c.w : c.b, run = G.s.t === side && !G.over; return Math.max(0, Math.round(base - (run ? (Date.now() - G.leftAt) / 1000 : 0))); };
  const mmssS = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  function csClocksHTML(G) {
    if (!G.clocks) return `<span class="ckchip ckclock${G.s.t === G.me ? ' me' : ''}" id="ckclock">⏱ ${ckClock(G)}</span>`;   // a game from before the clocks
    return [-G.me, G.me].map(side => { const sec = csClockSec(G, side);
      return `<span class="ckchip ckclock cs2${G.s.t === side ? ' run' : ''}${side === G.me ? ' me' : ''}${sec < 30 ? ' low' : ''}" data-side="${side}">${t(side === G.me ? 'csClockMe' : 'csClockOpp')} ⏱ <b>${mmssS(sec)}</b></span>`; }).join('');
  }
  function csTickStart() {
    if (S.csTick) return;
    S.csTick = setInterval(() => {
      const G = S.cs, el = document.getElementById('ckclock');
      if (!G || !G.online || G.over || S.screen !== 'cs') { clearInterval(S.csTick); S.csTick = null; return; }
      if (el) el.textContent = '⏱ ' + ckClock(G);
      const sec = G.clocks ? csClockSec(G, G.me) : Math.round((G.left || 0) - (Date.now() - G.leftAt) / 1000);
      if (G.s.t === G.me && sec > 0 && sec <= 10 && G.tk !== sec) { G.tk = sec; SFX.play('tick'); }
      if (G.clocks) document.querySelectorAll('.ckclock.cs2').forEach(ch => { const side = Number(ch.dataset.side), sec = csClockSec(G, side); ch.querySelector('b').textContent = mmssS(sec); ch.classList.toggle('low', sec < 30); });
    }, 1000);
  }
  async function csPoll() {
    if (S.csPolling) return;
    S.csPolling = true;
    let fails = 0;
    while (S.screen === 'cs' && S.cs && S.cs.online && !S.cs.over) {
      const G = S.cs;
      try {
        const r = await ckApi('cs_state', { id: G.id, v: G.version, since: G.bot ? undefined : (S.gSince[G.id] || 0) }, WAIT_MS);
        if (r.msgs && r.msgs.length) tnAddMsgs(G.id, r.msgs);
        fails = 0;
        if (S.cs === G && r.game) await csApplyServer(r.game);
        else if (r.error) { ckErr(r.error); break; }
      } catch (e) { if (++fails > 2) toast(t('ckErrNet')); await new Promise(x => setTimeout(x, 2000)); }
    }
    S.csPolling = false;
  }
  async function csApplyServer(v) {
    const G = S.cs;
    if (!G || G.id !== v.id) return;
    if (v.version === G.version) { G.left = v.left; G.leftAt = Date.now(); return; }
    if (v.version < G.version) return;
    const wasWaiting = G.status === 'waiting';
    const oppMove = v.last && v.last.by !== G.me && v.plies === G.plies + 1 && G.status === 'active' && !G.busy;
    if (oppMove) {
      const m = v.last;
      csFxMove(m, G.s, v.board);
      csMovePieces(G, m, v.board.b);
      Object.assign(G, { s: v.board, last: m, plies: v.plies, version: v.version, status: v.status, left: v.left, clocks: v.clocks || null, leftAt: Date.now(), ranked: v.ranked, opp: v.opp, sel: null, promo: null });
      haptic('impactOccurred', m.cap ? 'medium' : 'light');
      if (S.screen === 'cs') csSync();
      await new Promise(x => setTimeout(x, 280));
    } else if (v.last && v.last.by === G.me && v.plies === G.plies && !wasWaiting) {
      Object.assign(G, { version: v.version, left: v.left, clocks: v.clocks || null, leftAt: Date.now(), status: v.status, ranked: v.ranked });
    } else {
      const fresh = csFromServer(v);
      if (G.s && G.s.b.join() === v.board.b.join()) fresh.pieces = G.pieces;
      S.cs = fresh;
    }
    const N = S.cs;
    if (v.status === 'over') {
      N.over = v.result === null ? 'cancel' : v.result === 0 ? 'draw' : v.result === N.me ? 'win' : 'lose';
      N.reason = v.reason; N.ranked = v.ranked;
      haptic('notificationOccurred', N.over === 'win' ? 'success' : 'warning');
      fxEnd(N.id, v.plies, N.over, document.getElementById('csb'));
      S.csBoard = null;
    }
    if (wasWaiting && v.status === 'active' && !N.over) { haptic('notificationOccurred', 'success'); csConn('ok', N.opp && N.opp.name); return; }
    if (S.screen === 'cs') render();
  }
  async function csSendMove(m) {
    const G = S.cs;
    G.busy = true;
    const ns = CH.apply(G.s, m);
    csFxMove(m, G.s, ns);
    csMovePieces(G, m, ns.b);
    G.s = ns; G.last = Object.assign({ by: G.me }, m); G.plies++;
    haptic('impactOccurred', m.cap ? 'medium' : 'light');
    csSync();
    let r = null;
    for (let tries = 0; tries < 2 && !r; tries++) {
      try { r = await ckApi('cs_move', { id: G.id, v: G.version, from: m.from, path: m.promo ? [m.to, m.promo] : [m.to] }); }
      catch (e) { await new Promise(x => setTimeout(x, 1200)); }
    }
    if (S.cs !== G) return;
    G.busy = false;
    if (!r) { toast(t('ckErrNet')); try { const s2 = await ckApi('cs_state', { id: G.id, v: -1 }); if (s2.game) S.cs = csFromServer(s2.game); } catch (e) { } if (S.screen === 'cs') render(); return; }
    if (r.error) {
      if (r.error !== 'stale') toast(t('ckErrSync'));
      if (r.game) S.cs = csFromServer(r.game);
      if (S.screen === 'cs') render(); return;
    }
    const v = r.game;
    Object.assign(G, { version: v.version, left: v.left, clocks: v.clocks || null, leftAt: Date.now(), status: v.status, ranked: v.ranked, s: v.board });
    if (v.status === 'over') { G.over = v.result === 0 ? 'draw' : v.result === G.me ? 'win' : 'lose'; G.reason = v.reason; S.csBoard = null; haptic('notificationOccurred', G.over === 'win' ? 'success' : 'warning'); }
    setTimeout(() => { if (S.screen === 'cs' && S.cs === G) render(); }, 280);
  }
  function csLobbyHTML() {
    const L = S.csLobby;
    if (!L) return `<div class="loading small">…</div>`;
    const sec = (title, inner) => `<h2 class="sec">${title}</h2>${inner}`;
    let h = '';
    if (L.mine && L.mine.status === 'active') h += `<button class="btn primary ckstart" data-act="csresume">${t('csResume')}</button>`;
    if (L.invites.length) h += sec(t('ckInvites'), `<ul class="cklist">${L.invites.map(x => `<li><span class="ckwho">♞ ${esc(x.name)}</span><span class="ckbtns"><button class="btn primary sm" data-act="csjoin" data-id="${x.id}">${t('ckAccept')}</button></span></li>`).join('')}</ul>`);
    if (L.open.length) h += sec(t('ckOpenGames'), `<ul class="cklist">${L.open.map(x => `<li><span class="ckwho">${esc(x.name)} <i class="ckdot ${x.color === 1 ? 'w' : 'b'}"></i></span><button class="btn primary sm" data-act="csjoin" data-id="${x.id}">${t('ckJoin')}</button></li>`).join('')}</ul>`);
    h += sec(`🟢 ${t('ckOnline')} · ${L.online.length}`, L.online.length
      ? `<ul class="cklist">${L.online.map(x => `<li><span class="ckwho"><i class="ckon${x.playing ? ' busy' : ''}"></i>${esc(x.name)}</span>${x.playing ? `<span class="muted small">${t('ckPlaying')}</span>` : `<button class="btn ghost sm" data-act="csinvite" data-id="${x.id}">${t('ckInvite')}</button>`}</li>`).join('')}</ul>`
      : `<div class="ckempty">${t('csNobody')}</div>`);
    h += `<button class="btn primary ckstart" data-act="csopen">📣 ${t('ckOpenBtn')}</button><p class="muted small">${t('ckOpenNote')}</p>`;
    return h;
  }
  function csLobbyStart() {
    if (S.csLobbyTimer) return;
    const tick = async () => {
      if (S.screen !== 'cs' || S.cs || S.csTab !== 'tn') { clearInterval(S.csLobbyTimer); S.csLobbyTimer = null; return; }
      try { S.csLobby = await ckApi('cs_lobby'); } catch (e) { if (!S.csLobby) S.csLobby = { online: [], open: [], invites: [], mine: null, tourneys: [], tmine: null }; }
      const el = document.getElementById('cslobby');
      if (el && S.screen === 'cs' && !S.cs) el.innerHTML = tnTabHTML('cs');
    };
    tick(); S.csLobbyTimer = setInterval(() => { if (!document.hidden && !isIdle()) tick(); }, 8000);
  }
  /* ---------------- Tournaments: waiting room, draw, bracket, chat ---------------- */
  // The server runs the tournament; the phone shows the room, opens my games and carries the chat.
  const tnLink = id => `https://t.me/IQvsAIbot?startapp=tn_${id}`;
  const TN_ON = ['waiting', 'countdown', 'running'];
  const tnActive = () => !!(S.tnId && (!S.tn || TN_ON.includes(S.tn.status)));
  const TNERR = ['in_tourney', 'started', 'ended', 'full', 'not_found', 'not_creator', 'alone', 'busy_retry'];
  const tnErr = e => (TNERR.includes(e) ? toast(t('tnErr_' + e)) : ckErr(e));
  // A tournament game arrived from the server: follow its tournament (room, chat, next games).
  function tnAdopt(v) {
    if (!v || !v.tourney) return null;
    if (S.tnId !== v.tourney) tnAttach(v.tourney);
    S.tnOpened.add(v.id);
    return v.tourney;
  }
  function tnClear() {
    S.tnId = null; S.tn = null; S.tnMsgs = []; S.tnSince = 0; S.tnRoomReady = false; S.scn = null; S.gMsgs = {}; S.gSince = {}; S.tnOpened = new Set(); S.tnMute = new Set(); S.chatSeen = {}; S.chatOpen = {}; S.wg = {}; S.watch = null;
    clearInterval(S.tnCdT); S.tnCdT = null;
    chatRender();
  }
  function tnAttach(id) {   // start following a tournament without changing the screen
    if (S.tnId === id) return;
    tnClear(); S.tnId = id;
    tnPoll();
  }
  function tnEnter(id, r) {   // open the room
    if (S.tnId !== id) tnAttach(id);   // chats start closed: room messages show as bubbles over the characters
    S.screen = 'tn';
    if (r) tnApply(id, r);
    render();
    tnPoll();
  }
  function tnShowRoom() {
    if (!S.tnId) { go('games'); return; }
    S.screen = 'tn'; render(); tnPoll();
    tnMaybeOpen();
  }
  async function tnPoll() {
    const id = S.tnId;
    if (!id || S.tnPolling === id) return;
    S.tnPolling = id;
    let fails = 0;
    while (S.tnId === id && (!S.tn || TN_ON.includes(S.tn.status))) {
      try {
        const r = await ckApi('tn_state', { id, sig: S.tn ? S.tn.sig : '', since: S.tnSince }, WAIT_MS);
        if (S.tnId !== id) break;
        fails = 0;
        if (r.error) { if (r.error === 'not_found') { tnClear(); if (S.screen === 'tn') go('games'); } break; }
        tnApply(id, r);
      } catch (e) {
        if (S.tnId !== id) break;
        if (++fails > 2) toast(t('ckErrNet'));
        await new Promise(x => setTimeout(x, Math.min(8000, 2000 * fails)));
      }
    }
    if (S.tnPolling === id) S.tnPolling = null;
  }
  function tnApply(id, r) {
    if (S.tnId !== id || !r || !r.tourney) return;
    const T = r.tourney, was = S.tn;
    S.tn = T; S.tnRecvAt = Date.now();
    const on = TN_ON.includes(T.status);
    if (!T.member && on) {   // taken out of the waiting room (away too long)
      const k = tnK(T.game);
      tnClear(); toast(t('tnRemoved'));
      if (S.screen === 'tn') { S[k + 'Tab'] = 'tn'; go(k); }
      return;
    }
    if (r.msgs && r.msgs.length) tnAddMsgs('room', r.msgs);
    S.tnRoomReady = true;   // messages after the first answer show as bubbles (the backlog does not)
    if (!on) { S.tnMsgs = []; S.gMsgs = {}; }   // the server deletes the chat when the tournament ends
    if (was && was.status !== T.status) {
      if (T.status === 'countdown' || T.status === 'running') haptic('notificationOccurred', 'success');
      if (T.status === 'over') haptic('notificationOccurred', tnIsMe(T, T.winner) ? 'success' : 'warning');
    }
    if (S.screen === 'tn') { tnRefresh(); if (T.status === 'waiting' && (!S.liveAt || Date.now() - S.liveAt > 15000)) liveList().then(() => { const b = document.getElementById('tninvbox'); if (b) b.outerHTML = tnInviteListHTML(); }); } else tnOthersRefresh();
    if (S.screen === 'watch' && S.watch) { const box = document.getElementById('wbox'); if (box && tnFindGame(S.watch)) box.innerHTML = watchBoxHTML(); }
    tnMaybeOpen();
    chatRender();
  }
  const tnK = g => (g === 'cs' ? 'cs' : g === 'xo' ? 'xo' : 'ck');
  const tnIsMe = (T, i) => i !== null && i !== undefined && !!(T.players[i] && T.players[i].me);
  // My next game is ready: open it, unless the person is in the middle of something else.
  function tnMaybeOpen() {
    const v = S.tn && S.tn.myGame;
    if (!v || v.status !== 'active' || S.tnOpened.has(v.id)) return;
    // still looking at the result of the last tournament game: it goes back to the room first, then opens this
    const G = S.screen === 'ck' ? S.ck : S.screen === 'cs' ? S.cs : S.screen === 'xo' ? S.xo : null;
    if (G && G.tourney && G.over && G.tnBack) return;
    tnOpenGame(v);
  }
  function tnOpenGame(v) {
    S.tnOpened.add(v.id);
    const busyBot = (S.screen === 'ck' && S.ck && !S.ck.online && !S.ck.over) || (S.screen === 'cs' && S.cs && !S.cs.online && !S.cs.over) || (S.screen === 'xo' && S.xoLocal && !S.xoLocal.over);
    if (S.screen === 'test' || busyBot) { toast(t('tnYourGame')); return; }
    haptic('notificationOccurred', 'success');
    if (v.game === 'xo') { S.xo = xoFromServer(v); S.xoLocal = null; S.screen = 'xo'; render(); }
    else if (v.game === 'cs') { S.cs = csFromServer(v); S.screen = 'cs'; csConn('ok', v.opp && v.opp.name); }
    else { S.ck = ckFromServer(v); S.screen = 'ck'; ckConn('ok', v.opp && v.opp.name); }
  }
  // After a tournament game: back to the room by itself a few seconds later.
  function tnReturnSoon(kind, G) {
    if (G.tnBack) return;
    G.tnBack = setTimeout(() => { if (S.screen === kind && S[kind] === G && S.tnId) tnShowRoom(); }, 5000);
  }
  function tnGameButtons(G, resignAct) {
    return G.over ? `<button class="btn primary" data-act="tnroom">🏆 ${t('tnRoomBtn')}</button>`
      : `<button class="btn ghost" data-act="${resignAct}">${t('ckResign')}</button><button class="btn ghost" data-act="tnroom">🏆 ${t('tnTitle')}</button>`;
  }
  async function tnNew(kind) {
    if (S.tnBusy) return; S.tnBusy = true;
    try {
      const r = await ckApi('tn_new', { game: kind });
      if (r.error) { tnErr(r.error); if (r.error === 'in_tourney' && r.id) tnEnter(r.id); return; }
      haptic('notificationOccurred', 'success');
      tnEnter(r.tourney.id, r);
    } catch (e) { tnErr(e.code || 'net'); } finally { S.tnBusy = false; }
  }
  async function tnJoin(id) {
    if (S.tnBusy) return; S.tnBusy = true;
    try {
      const r = await ckApi('tn_join', { id });
      if (r.error) {
        tnErr(r.error);
        if (r.error === 'in_tourney' && r.id) tnEnter(r.id);
        else if (S.screen !== 'ck' && S.screen !== 'cs') go('games');
        return;
      }
      haptic('notificationOccurred', 'success');
      tnEnter(id, r);
    } catch (e) { tnErr(e.code || 'net'); if (S.screen !== 'ck' && S.screen !== 'cs') go('games'); } finally { S.tnBusy = false; }
  }
  function tnLeave() {
    const T = S.tn; if (!T) return;
    confirmBox(t('tnLeaveQ'), async ok => {
      if (!ok) return;
      try {
        const r = await ckApi('tn_leave', { id: T.id });
        if (r.error) { tnErr(r.error); return; }
        const k = tnK(T.game);
        tnClear(); S[k + 'Tab'] = 'tn'; S[k] = null; S[k + 'Lobby'] = null; go(k);
      } catch (e) { toast(t('ckErrNet')); }
    });
  }
  // Creator's buttons in the waiting room: start now (2+ players), one more minute, or end it for everyone.
  async function tnControl(what) {
    const T = S.tn; if (!T || S.tnBusy) return;
    const run = async () => {
      S.tnBusy = true;
      try {
        const r = await ckApi('tn_' + what, { id: T.id });
        if (r.error) { tnErr(r.error); return; }
        haptic('notificationOccurred', 'success');
        tnApply(T.id, r);
      } catch (e) { toast(t('ckErrNet')); } finally { S.tnBusy = false; }
    };
    if (what === 'end') confirmBox(t('tnEndQ'), ok => { if (ok) run(); }); else run();
  }
  async function tnShare() {
    const T = S.tn; if (!T) return;
    if (await gameShareCard('tn', T.id)) return;
    const link = tnLink(T.id), text = t('tnShareText');
    if (tg && tg.openTelegramLink) tg.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`);
    else if (navigator.share) navigator.share({ text: text + ' ' + link }).catch(() => { });
    else tnCopy();
  }
  function tnCopy() {
    if (!S.tn) return;
    const link = tnLink(S.tn.id);
    (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(() => toast(t('ckCopied')), () => toast(link));
  }
  // "Turnir" tab in the game setup: create a tournament (1-minute gathering) or join an open one.
  const mmss = ms => { const x = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(x / 60) + ':' + String(x % 60).padStart(2, '0'); };
  function tnTabHTML(kind) {
    const L = S[kind + 'Lobby'];
    const mineId = tnActive() ? S.tnId : L && L.tmine ? L.tmine.id : null;
    let h = mineId ? `<button class="btn primary ckstart tnresume" data-act="tnback" data-id="${esc(mineId)}">🏆 ${t('tnBack')}</button>` : '';
    h += `<button class="btn primary ckstart tncreate" data-act="tnnew" data-g="${kind}"${mineId ? ' disabled' : ''}><b>🏆 ${t('tnCreate')}</b><small>${t('tnCreateSub')}</small></button>
      <div id="tnopen"><h2 class="sec">${t('tnOpenList')}</h2>`;
    if (!L) h += `<div class="loading small">…</div>`;
    else if (!L.tourneys || !L.tourneys.length) h += `<div class="ckempty">${t('tnNone')}</div>`;
    else h += `<ul class="cklist">${L.tourneys.map(x => `<li><span class="ckwho">🏆 ${esc(x.name)} <span class="muted small">· 👥 ${x.count}/${x.size}${x.left ? ' · ⏱ ' + t('tnLeftT', { t: mmss(x.left) }) : ''}</span></span>${x.id === mineId ? `<span class="muted small">${t('you')}</span>` : `<button class="btn primary sm" data-act="tnjoin" data-id="${esc(x.id)}"${mineId ? ' disabled' : ''}>${t('tnJoin')}</button>`}</li>`).join('')}</ul>`;
    h += `</div>${tnStepsHTML()}<p class="muted small">${t('tnRules')}</p>`;
    return h;
  }
  /* the room */
  const tnRoundName = (T, r) => { const left = T.size >> r; return left > 8 ? t('tnR_n', { n: left / 2 }) : t(left === 2 ? 'tnR_final' : left === 4 ? 'tnR_semi' : 'tnR_quarter'); };
  const tnLeft = T => Math.max(0, Math.ceil(((T.drawIn || 0) - (Date.now() - (S.tnRecvAt || Date.now()))) / 1000));
  // The room: the library scene with everyone's character on top, the status and buttons under it.
  // The scene is built once per visit (#tnstage); state changes only redraw #tnroom and move the characters.
  function renderTn() {
    const T = S.tn;
    const scene = T && T.status !== 'cancelled';
    app.innerHTML = `${top(T ? t(T.game === 'cs' ? 'tnCs' : T.game === 'xo' ? 'tnXo' : 'tnCk') : t('tnTitle'))}${scene ? '<div id="tnstage"></div>' : ''}<div id="tnroom">${T ? tnRoomHTML() : '<div class="loading small">…</div>'}</div>`;
    if (scene) sceneMount(document.getElementById('tnstage'));
    tnCdStart();
    watchEnsure(tnLiveOthers().map(x => x.id));
  }
  function tnRefresh() {
    const el = document.getElementById('tnroom');
    const needStage = S.tn && S.tn.status !== 'cancelled';
    if (!el || needStage !== !!document.getElementById('tnstage')) { render(); return; }
    el.innerHTML = tnRoomHTML();
    sceneSync(); sceneChip(); sceneFocus();
    tnCdStart();
    watchEnsure(tnLiveOthers().map(x => x.id));
  }
  // Waiting-room clock (counts down between server updates).
  function tnCdStart() {
    if (S.tnCdT || !S.tn || S.tn.status !== 'waiting' || S.tn.drawIn === null) return;
    S.tnCdT = setInterval(() => {
      if (!S.tn || S.tn.status !== 'waiting' || S.tn.drawIn === null || S.screen !== 'tn') { clearInterval(S.tnCdT); S.tnCdT = null; return; }
      const v = mmss(tnLeftMs(S.tn));
      document.querySelectorAll('[data-cd]').forEach(el => { el.textContent = v; });
    }, 250);
  }
  // time on the room clock: the gathering countdown, then (countdown over, 2+ players) the time until it starts by itself
  const tnLeftMs = T => Math.max(0, (T.autoIn != null ? T.autoIn : (T.drawIn || 0)) - (Date.now() - (S.tnRecvAt || Date.now())));
  function tnRoomHTML() {
    const T = S.tn, me = T.players.find(p => p.me);
    const name = i => (i === null || i === undefined || !T.players[i]) ? null : T.players[i];
    let head, body = '';
    if (T.status === 'waiting' || T.status === 'countdown') {
      if (T.autoIn != null) {
        // countdown over with 2+ players: the creator starts now or waits 30 s more; otherwise it starts by itself
        head = `<div class="tncd" data-cd aria-live="off">${mmss(tnLeftMs(T))}</div><b>${t('tnDecideT', { k: T.count })}</b><span>${t(T.creator ? 'tnDecideSub' : 'tnDecideWait')}</span>`;
        if (T.creator) body += `<div class="tndecide"><button class="btn primary ckstart tnplay" data-act="tnstart">▶ ${t('tnStartNow')}</button><button class="btn ghost tnmore" data-act="tnmore">⏱ ${t('tnMore')}</button></div>`;
        body += `<button class="btn ghost ckcopy1" data-act="tnshare">📨 ${t('tnInvite')}</button>`;
      } else if (!T.paused) {
        head = `<div class="tncd" data-cd aria-live="off">${mmss(tnLeftMs(T))}</div><b>${t('tnGather', { k: T.count, z: T.max || 8 })}</b><span>${t('tnGatherSub')}</span>`;
        if (T.creator && T.count >= 2) body += `<button class="btn primary ckstart tnplay" data-act="tnstart">▶ ${t('tnStartNow')}</button>`;
        body += `<button class="btn primary share-big wait-share" data-act="tnshare"><span class="sb-ic" aria-hidden="true">📨</span><span>${t('tnInvite')}</span></button>
          <button class="btn ghost ckcopy1" data-act="tncopy">🔗 ${t('ckCopyLink')}</button>`;
        if (T.creator) body += `<p class="muted small tnnote">${t('tnStartNote')}</p>`;
      } else if (T.creator) {
        head = `<div class="tnic" aria-hidden="true">⏳</div><b>${T.count >= 2 ? t('tnGather', { k: T.count, z: T.max || 8 }) : t('tnAloneT')}</b><span>${t('tnAloneSub')}</span>`;
        if (T.count >= 2) body += `<button class="btn primary ckstart tnplay" data-act="tnstart">▶ ${t('tnStartNow')}</button>`;
        body += `<div class="ckact"><button class="btn ${T.count >= 2 ? 'ghost' : 'primary'}" data-act="tnretry">⏱ ${t('tnRetry')}</button><button class="btn ghost" data-act="tnend">${t('tnEnd')}</button></div>
          <button class="btn ghost ckcopy1" data-act="tnshare">📨 ${t('tnInvite')}</button>`;
      } else {
        head = `<div class="tnic" aria-hidden="true">⏳</div><b>${t('tnGather', { k: T.count, z: T.max || 8 })}</b><span>${t('tnWaitCreator')}</span>`;
      }
      body += tnInviteListHTML();
      body += `<button class="tnbd" data-act="bdpick">🎨 ${t('bdWait')}</button>`;   // pick a board while waiting
      body += `<div class="ckact"><button class="btn ghost" data-act="tnleave">${t('tnLeave')}</button></div>`;
    } else if (T.status === 'cancelled') {
      head = `<div class="tnic" aria-hidden="true">⌛</div><b>${t('tnCancelled')}</b>`;
      body = `<div class="ckact"><button class="btn primary" data-act="tnagain">${t('tnNewT')}</button><button class="btn ghost" data-act="menu">${t('menu')}</button></div>`;
    } else {
      const rounds = T.rounds || [];
      if (T.status === 'over') {
        const w = name(T.winner), mine = tnIsMe(T, T.winner);
        head = `<div class="tnic" aria-hidden="true">${mine ? '🥇' : '🏆'}</div><b>${mine ? t('tnYouWon') : t('tnChampion', { n: esc(w ? w.name : '—') })}</b><span>${t('tnOverSub')}</span>`;
      } else {
        // the round of my own game if I'm playing, else the earliest round still being played
        const myR = T.myGame ? rounds.findIndex(row => row.some(m => (m.games || []).some(g => g.mine && g.st === 'active'))) : -1;
        const cur = myR >= 0 ? myR : Math.max(0, rounds.findIndex(row => row.some(m => m.w === null)));
        const sub = me && me.out ? t('tnOut') : T.myGame ? t('tnPlayNow') : t('tnWaitNext');
        head = `<div class="tnic" aria-hidden="true">⚔️</div><b>${tnRoundName(T, cur)}</b><span>${sub}</span>`;
      }
      if (T.myGame && T.myGame.status === 'active') body += `<button class="btn primary ckstart tnplay" data-act="tnmygame">▶ ${t('tnMyGame')}</button>`;
      body += tnOthersHTML(true);
      body += `<div class="tnbrw"><div class="tnbr">${rounds.map((row, r) => `<div class="tncol"><h3>${tnRoundName(T, r)}</h3>${row.map(m => tnMatchHTML(T, m)).join('')}</div>`).join('')}</div></div>`;
      if (T.status === 'over') body += `<div class="ckact"><button class="btn primary" data-act="tnagain">${t('tnNewT')}</button><button class="btn ghost" data-act="menu">${t('menu')}</button></div>`;
    }
    return `<div class="tnhead${T.status === 'over' && tnIsMe(T, T.winner) ? ' win' : ''}">${head}</div>${body}
      ${T.status !== 'cancelled' && T.status !== 'over' ? `<p class="muted small">${t('tnHint')}</p>` : ''}
      <p class="muted small">${t('tnRules')}</p>`;
  }
  function tnMatchHTML(T, m) {
    const row = (i, side) => {
      const p = i === null || i === undefined ? null : T.players[i];
      const cls = !p ? 'tbd' : m.w === side ? 'w' : m.w ? 'l' : '';
      return `<div class="tnp ${cls}${p && p.me ? ' me' : ''}"><span>${p ? esc(p.name) : '—'}</span></div>`;
    };
    const gs = m.games || [], live = gs.find(g => g.st === 'active');
    let note = '';
    if (live) note = `<div class="tng on">● ${t('tnLive')}</div>`;
    else if (m.bye) note = `<div class="tng">🎟 ${t('tnBye')}</div>`;
    else if (m.lot) note = `<div class="tng">🎲 ${t('tnLot')}</div>`;
    else if (gs.length && gs.some(g => g.st === 'over' && g.res === 0)) note = `<div class="tng">${t('tnRematch')}</div>`;
    return `<div class="tnm${gs.some(g => g.mine) ? ' mine' : ''}">${row(m.a, 'a')}${row(m.b, 'b')}${note}</div>`;
  }
  /* Watching the other games of my tournament: small live boards in the room and under my own game,
     and a full-size view. View only: the players' chat stays private, nothing can be moved. */
  // The live games I'm not playing in, with the bracket match they belong to.
  function tnLiveOthers() {
    const T = S.tn, out = [];
    if (!T || T.status !== 'running' || !T.rounds) return out;
    T.rounds.forEach(row => row.forEach(m => (m.games || []).forEach(g => { if (g.st === 'active' && !g.mine) out.push({ id: g.id, m, aw: g.aw }); })));
    return out;
  }
  function tnFindGame(id) {
    const T = S.tn;
    if (!T || !T.rounds) return null;
    for (const row of T.rounds) for (const m of row) for (const g of (m.games || [])) if (g.id === id) return { id, m, aw: g.aw, mine: g.mine };
    return null;
  }
  function tnNames(x) {   // white and black names of a bracket game
    const T = S.tn, nm = i => (i !== null && i !== undefined && T.players[i]) ? T.players[i].name : '—';
    const a = nm(x.m.a), b = nm(x.m.b);
    return x.aw ? { w: a, b: b } : { w: b, b: a };
  }
  const wKind = () => (S.tn ? tnK(S.tn.game) : 'ck');
  // Is anyone still looking at this game's board?
  function watchWanted(id) {
    if (!S.tnId || !S.tn || S.tn.status !== 'running') return false;
    if (S.screen === 'watch') return S.watch === id;
    const G = S.screen === 'ck' ? S.ck : S.screen === 'cs' ? S.cs : S.screen === 'xo' ? S.xo : null;
    const onRoomOrGame = S.screen === 'tn' || !!(G && G.tourney === S.tnId);
    return onRoomOrGame && tnLiveOthers().some(x => x.id === id);
  }
  function watchEnsure(ids) { for (const id of ids) if (!S.wPolls.has(id) && watchWanted(id)) watchLoop(id); }
  async function watchLoop(id) {
    S.wPolls.add(id);
    let fails = 0;
    try {
      while (watchWanted(id)) {
        await spectateGap(S.wPollAt && S.wPollAt[id]);
        if (!watchWanted(id)) break;
        (S.wPollAt = S.wPollAt || {})[id] = Date.now();
        const cur = S.wg[id];
        try {
          const r = await ckApi(wKind() + '_state', { id, v: cur ? cur.v.version : -1 }, WAIT_MS);
          if (!r.game) break;
          fails = 0;
          if (!cur || r.game.version !== cur.v.version || r.game.left !== cur.v.left) { S.wg[id] = { v: r.game, at: Date.now() }; watchPaint(id); }
          else cur.at = Date.now(), cur.v.left = r.game.left;
          if (r.game.status === 'over') break;
        } catch (e) {
          if (++fails > 3) break;
          await new Promise(x => setTimeout(x, 2000 * fails));
        }
      }
    } finally { S.wPolls.delete(id); }
  }
  // Watching someone else's game: at most one board update every 2.5 s, none while the app is minimised
  // (quick games and bot matches would otherwise make a server call for every single move).
  async function spectateGap(lastAt) {
    const wait = lastAt ? 2500 - (Date.now() - lastAt) : 0;
    if (wait > 0) await new Promise(x => setTimeout(x, wait));
    while (document.hidden) await new Promise(x => setTimeout(x, 3000));
  }
  // Board picture, white at the bottom, nothing clickable.
  function wBoardHTML(id) {
    const W = S.wg[id];
    if (!W) return `<div class="wload">…</div>`;
    const v = W.v;
    if (v.game === 'xo') return xoCellsHTML(v.board.last && v.board.rounds && v.status === 'over' ? v.board.last : v.board.b, null, true);
    const cs = !!(v.board && v.board.b), b = cs ? v.board.b : v.board;
    const last = new Set(v.last ? (cs ? [v.last.from, v.last.to] : [v.last.from, ...(v.last.path || [])]) : []);
    const chk = cs && v.status === 'active' && CH.inCheck(v.board) ? b.indexOf(6 * v.board.t) : -1;
    let h = '';
    for (let i = 0; i < 64; i++) {
      const dark = ((i >> 3) + (i & 7)) % 2 === 1;
      h += `<div class="cks ${dark ? 'd' : 'l'}${last.has(i) ? ' last' : ''}${i === chk ? ' chk' : ''}"></div>`;
    }
    for (let i = 0; i < 64; i++) {
      const p = b[i];
      if (!p) continue;
      const pos = `left:${(i & 7) * 12.5}%;top:${(i >> 3) * 12.5}%`;
      h += cs ? `<div class="csp" style="${pos}">${csPiece(p)}</div>` : `<div class="ckp ${p > 0 ? 'w' : 'b'}${Math.abs(p) === 2 ? ' k' : ''}" style="${pos}"></div>`;
    }
    return h;
  }
  const wLeft = W => Math.max(0, Math.round((W.v.left || 0) - (Date.now() - W.at) / 1000));
  const wClock = W => { const s = wLeft(W); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  // Small boards of the other live games. While my own game is on they can't be opened (my clock would run).
  function tnOthersHTML(open) {
    const L = tnLiveOthers();
    if (!L.length) return '';
    if (wKind() === 'cs') csSprite();
    const cards = L.map(x => {
      const n = tnNames(x), tag = open ? 'button' : 'div';
      return `<${tag} class="wcard"${open ? ` data-act="tnwatch" data-g="${esc(x.id)}" type="button"` : ''}><div class="ckb wmini${wKind() === 'cs' ? ' csb' : wKind() === 'xo' ? ' xob' : ''}" data-wm="${esc(x.id)}">${wBoardHTML(x.id)}</div><span class="wnames"><i class="ckdot w"></i>${esc(n.w)} <i class="ckdot b"></i>${esc(n.b)}</span></${tag}>`;
    }).join('');
    return `<h2 class="sec">👁 ${t('tnLiveGames')}</h2><div class="wgrid">${cards}</div>${open ? '' : `<p class="muted small wothers-hint">${t('tnOthersHint')}</p>`}`;
  }
  // After the tournament view changes: refresh the small boards on the game screen and start watching new games.
  function tnOthersRefresh() {
    const G = S.screen === 'ck' ? S.ck : S.screen === 'cs' ? S.cs : S.screen === 'xo' ? S.xo : null;
    const el = document.getElementById('wothers');
    if (el && G && G.tourney === S.tnId) el.innerHTML = tnOthersHTML(!!G.over);
    watchEnsure(tnLiveOthers().map(x => x.id));
  }
  function watchPaint(id) {
    document.querySelectorAll(`[data-wm="${CSS.escape(id)}"]`).forEach(el => { el.innerHTML = wBoardHTML(id); });
    if (S.screen === 'watch' && S.watch === id) { const box = document.getElementById('wbox'); if (box) box.innerHTML = watchBoxHTML(); }
  }
  function watchBoxHTML() {
    const id = S.watch, x = tnFindGame(id), n = x ? tnNames(x) : { w: '—', b: '—' }, W = S.wg[id], v = W && W.v;
    const over = !!(v && v.status === 'over');
    const row = (side, name) => {
      const on = !!(v && !over && v.turn === side);
      return `<div class="wpl${on ? ' on' : ''}"><i class="ckdot ${side === 1 ? 'w' : 'b'}"></i><b>${esc(name)}</b>${on ? `<span class="wclock" id="wclock">⏱ ${wClock(W)}</span>` : ''}</div>`;
    };
    const res = !over ? '' : v.result === 1 ? t('tnWWon', { n: esc(n.w) }) : v.result === -1 ? t('tnWWon', { n: esc(n.b) }) : t('tnWDraw');
    return `${row(-1, n.b)}<div class="ckwrap"><div class="ckb wbig${wKind() === 'cs' ? ' csb' : wKind() === 'xo' ? ' xob' : ''}">${wBoardHTML(id)}</div></div>${row(1, n.w)}
      ${over ? `<div class="ckend"><b>${res}</b></div>` : ''}`;
  }
  function renderWatch() {
    if (!S.tn || !tnFindGame(S.watch)) { S.screen = S.tnId ? 'tn' : 'games'; render(); return; }
    if (wKind() === 'cs') csSprite();
    app.innerHTML = `${top('👁 ' + t('tnWatch'))}<div id="wbox">${watchBoxHTML()}</div>
      <div class="ckact"><button class="btn primary" data-act="tnroom">🏆 ${t('tnRoomBtn')}</button></div>
      <p class="muted small">${t('tnWatchNote')}</p>`;
    watchEnsure([S.watch]);
    if (!S.wTick) S.wTick = setInterval(() => {
      if (S.screen !== 'watch') { clearInterval(S.wTick); S.wTick = null; return; }
      const W = S.wg[S.watch], el = document.getElementById('wclock');
      if (el && W) el.textContent = '⏱ ' + wClock(W);
    }, 1000);
  }

  /* ---------------- Tournament room: the library scene ----------------
     A drawn library seen from above (3 rooms). Every player is their profile character. In the waiting room
     and between games they wander, read at the desks and sit on the sofa; players in a game sit facing each
     other at a table in the right room (tap to watch); knocked-out players sit in the lounge; the champion
     stands in the middle with a crown. Room chat messages appear as bubbles over the writer's head.
     Coordinates are in the picture's own pixels (1920 x 1280); the scene is drawn at a fixed height. */
  const AV_N = 8, AV_V = 1;
  const avSrc = i => `room/a${Math.max(0, Math.min(AV_N - 1, i | 0))}.webp?v=${AV_V}`;
  const RM = { w: 1920, h: 1280, ch: 150, speed: 120 };
  // floor points that can be walked between (doorways join the rooms)
  const RN = {
    ENT: [940, 250], C1: [940, 300], C2: [850, 440], C3: [1060, 430], C4: [940, 560], C5: [800, 640], C6: [1090, 640], C7: [950, 690],
    C8: [747, 800], C9: [1160, 827], S0: [800, 1067], S1: [1120, 1067],
    DL1: [700, 575], DL2: [627, 933], DR1: [1205, 575], DR2: [1290, 990],
    L1: [450, 420], L2: [420, 620], L3: [390, 850], L6: [600, 600], LD: [560, 880], P0: [267, 880],
    R1: [1420, 420], R2: [1620, 420], R3: [1400, 600], R4: [1620, 600], R5: [1400, 860], RA: [1600, 865], RL: [1445, 1013], RB: [1650, 1165]
  };
  const RE = 'ENT-C1 C1-C2 C1-C3 C2-C3 C2-C4 C3-C4 C4-C5 C4-C6 C4-C7 C5-C7 C6-C7 C2-C5 C3-C6 C5-C8 C6-C9 C8-S0 C9-S1 C7-C8 C7-C9 '
    + 'C5-DL1 C2-DL1 C3-DR1 C6-DR1 C8-DL2 C9-DR2 DL1-L6 DL2-LD L6-L1 L6-L2 L1-L2 L2-L3 L3-LD L3-P0 '
    + 'DR1-R3 R3-R1 R1-R2 R2-R4 R3-R4 R3-R5 R4-RA R5-RA DR2-R5 R5-RL RL-RB';
  // places to be: [x, y, nearest walk point, pose]  (sit = only the top of the character shows, on the seat)
  const RS = {
    bean: [1020, 345, 'C3', 'sit'], sofa1: [868, 1115, 'S0', 'sit'], sofa2: [975, 1115, 'S0', 'sit'], sofa3: [1082, 1115, 'S1', 'sit'],
    armL: [760, 955, 'C8', 'sit'], armR: [1150, 955, 'C9', 'sit'], pink: [185, 1040, 'P0', 'sit'],
    rd1: [300, 392, 'L1', 'read'], rd2: [570, 392, 'L1', 'read'], rd3: [255, 572, 'L2', 'read'], rd4: [520, 578, 'L2', 'read'], rd5: [210, 792, 'L3', 'read'], rd6: [470, 802, 'L3', 'read'],
    t1a: [1500, 655, 'R3', 'sit'], t1b: [1527, 842, 'RA', 'sit'], t2a: [1653, 655, 'R4', 'sit'], t2b: [1683, 842, 'RA', 'sit'],
    t3a: [1547, 902, 'RA', 'sit'], t3b: [1570, 1115, 'RB', 'sit'], t4a: [1713, 902, 'RA', 'sit'], t4b: [1744, 1115, 'RB', 'sit'],
    champ: [950, 600, 'C4', 'stand']
  };
  const LOUNGE = ['sofa2', 'sofa1', 'sofa3', 'armL', 'armR', 'bean', 'pink'];
  const READ = ['rd1', 'rd2', 'rd3', 'rd4', 'rd5', 'rd6'];
  const WANDER = ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'L1', 'L2', 'L3', 'L6', 'R1', 'R2', 'R3'];
  const RADJ = {};
  RE.split(' ').forEach(e => { const [a, b] = e.split('-'); (RADJ[a] = RADJ[a] || []).push(b); (RADJ[b] = RADJ[b] || []).push(a); });
  const rdist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  function rRoute(from, to) {   // shortest walk between two named points (Dijkstra on ~30 points)
    const dist = { [from]: 0 }, prev = {}, todo = new Set(Object.keys(RN));
    while (todo.size) {
      let u = null;
      for (const n of todo) if (dist[n] !== undefined && (u === null || dist[n] < dist[u])) u = n;
      if (u === null || u === to) break;
      todo.delete(u);
      for (const v of RADJ[u] || []) { const d = dist[u] + rdist(RN[u], RN[v]); if (dist[v] === undefined || d < dist[v]) { dist[v] = d; prev[v] = u; } }
    }
    const out = [];
    for (let n = to; n; n = prev[n]) { out.unshift(n); if (n === from) break; }
    return out[0] === from ? out : [from, to];
  }
  const rNear = p => Object.keys(RN).filter(n => n !== 'ENT').reduce((a, n) => (rdist(RN[n], p) < rdist(RN[a], p) ? n : a), 'C4');
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.floor(Math.random() * a.length)];

  // Where each player should be right now, from the tournament state.
  function sceneRoles(T) {
    const roles = {};   // key -> { spot, pose, game?, crown? }  (missing = free to wander)
    if (!T || !T.players) return roles;
    const key = i => (i !== null && i !== undefined && T.players[i]) ? T.players[i].k : null;
    if (T.status === 'running' && T.rounds) {
      const live = [];
      T.rounds.forEach(row => row.forEach(m => { const g = (m.games || []).find(x => x.st === 'active'); if (g) live.push({ m, g }); }));
      live.slice(0, 4).forEach(({ m, g }, n) => {
        const w = g.aw ? m.a : m.b, b = g.aw ? m.b : m.a;   // white sits on the top chair
        if (key(w)) roles[key(w)] = { spot: 't' + (n + 1) + 'a', game: g.id, mine: g.mine };
        if (key(b)) roles[key(b)] = { spot: 't' + (n + 1) + 'b', game: g.id, mine: g.mine };
      });
    }
    let seat = 0;
    T.players.forEach(p => {
      if (roles[p.k]) return;
      if (T.status === 'over' && T.winner === p.i) roles[p.k] = { spot: 'champ', crown: true };
      else if (p.out && seat < LOUNGE.length) roles[p.k] = { spot: LOUNGE[seat++] };
    });
    return roles;
  }
  function sceneState() {
    const T = S.tn;
    if (!S.scn || S.scn.id !== (T && T.id)) S.scn = { id: T && T.id, actors: {}, bubbles: {}, scroll: null };
    return S.scn;
  }
  // Called after every tournament update: add / remove characters and give them their places.
  function sceneSync() {
    const T = S.tn, sc = sceneState(), root = document.getElementById('rscene');
    if (!T || !root) return;
    const roles = sceneRoles(T), keep = new Set();
    root.classList.toggle('crowd', T.players.length > 12);
    for (const p of T.players) {
      keep.add(p.k);
      let a = sc.actors[p.k];
      if (!a) {   // new arrival: walks in through the top arch
        a = sc.actors[p.k] = { k: p.k, x: RN.ENT[0], y: RN.ENT[1], path: [], pose: 'stand', spot: null, next: 0, flip: false };
        if (sc.fresh) { const n = pick(WANDER); a.x = RN[n][0]; a.y = RN[n][1]; }   // first draw: already in the room
      }
      a.name = p.name; a.av = p.av; a.me = p.me; a.out = p.out;
      const r = roles[p.k], was = a.role;
      a.role = r || null;
      if (r && sc.fresh) { const sp = RS[r.spot]; a.x = sp[0]; a.y = sp[1]; a.path = []; a.spot = r.spot; a.pose = sp[3]; }   // opening the room: already seated
      else if (r && (!was || was.spot !== r.spot)) sceneGo(a, r.spot);
      else if (!r && was) { a.spot = null; a.next = 0; }   // released: back to wandering
      if (!a.el) sceneMakeEl(a, root);
      sceneDecor(a);
    }
    for (const k of Object.keys(sc.actors)) if (!keep.has(k)) { const a = sc.actors[k]; if (a.el) a.el.remove(); delete sc.actors[k]; }
    // someone wandering on a seat that a player now needs: they get up and go elsewhere
    const need = new Set(Object.values(roles).map(r => r.spot));
    for (const a of Object.values(sc.actors)) if (!a.role && a.spot && need.has(a.spot)) { a.spot = null; a.next = 0; a.path = []; a.pose = 'stand'; }
    sc.fresh = false;
    sceneLoop();
  }
  function sceneGo(a, spot) {
    const sp = RS[spot]; if (!sp) return;
    const from = rNear([a.x, a.y]);
    const route = rRoute(from, sp[2]).map(n => RN[n]);
    a.path = [...route, [sp[0], sp[1]]];
    a.spot = spot; a.pose = 'walk';
    a.fast = !!(a.role && (a.role.game || a.role.crown));   // going to a game (or to be crowned): hurry
    if (STILL.matches) { a.x = sp[0]; a.y = sp[1]; a.path = []; a.pose = sp[3]; }
    sceneDecor(a);
  }
  function sceneMakeEl(a, root) {
    const el = document.createElement('button');
    el.type = 'button'; el.className = 'ra';
    el.innerHTML = `<span class="rb" hidden></span><span class="rp" aria-hidden="true"></span><span class="rw"><img alt="" draggable="false"></span><span class="rn"></span>`;
    root.appendChild(el); a.el = el;
  }
  function sceneDecor(a) {
    const el = a.el; if (!el) return;
    const img = el.querySelector('img'), src = avSrc(a.av);
    if (img.getAttribute('src') !== src) img.setAttribute('src', src);
    el.querySelector('.rn').textContent = a.name;
    el.classList.toggle('me', !!a.me);
    el.querySelector('.rp').textContent = a.role && a.role.crown ? '👑' : a.pose === 'read' ? '📖' : '';
    el.classList.toggle('crown', !!(a.role && a.role.crown));
    const r = a.role;
    if (r && r.game) { el.dataset.act = r.mine ? 'tnmygame' : 'tnwatch'; el.dataset.g = r.game; el.disabled = false; }
    else { delete el.dataset.act; delete el.dataset.g; el.disabled = true; }
    el.setAttribute('aria-label', a.name);
  }
  // Free characters: every few seconds pick something to do.
  function sceneIdle(a, now, sc) {
    if (a.role || a.path.length || now < a.next) return;
    const taken = new Set(Object.values(sc.actors).filter(o => o !== a && o.spot).map(o => o.spot));
    const r = Math.random();
    let spot = null;
    if (r < 0.3) spot = pick(READ.filter(x => !taken.has(x)).concat(['']));
    else if (r < 0.5) spot = pick(LOUNGE.filter(x => !taken.has(x)).concat(['']));
    if (spot) { sceneGo(a, spot); a.next = now + rnd(9000, 16000); }
    else {   // a short walk
      a.spot = null;
      const to = pick(WANDER), from = rNear([a.x, a.y]);
      a.path = rRoute(from, to).map(n => RN[n]).map(p => [p[0] + rnd(-30, 30), p[1] + rnd(-20, 20)]);
      a.pose = 'walk'; a.fast = false; a.next = now + rnd(5000, 11000);
      sceneDecor(a);
    }
    if (STILL.matches && a.path.length) { const e = a.path[a.path.length - 1]; a.x = e[0]; a.y = e[1]; a.path = []; a.pose = a.spot ? RS[a.spot][3] : 'stand'; }
  }
  function sceneMount(stage) {
    const sc = sceneState();
    const H = Math.round(Math.min(460, Math.max(300, innerHeight * 0.5))), k = H / RM.h, W = Math.round(RM.w * k);
    sc.k = k;
    stage.innerHTML = `<div class="rstage"><div class="rwrap" id="rwrap"><div class="rscene" id="rscene" style="width:${W}px;height:${H}px;--k:${k};--ch:${Math.round(RM.ch * k)}px">
      <img class="rbg" src="room/room.webp?v=${AV_V}" alt="" draggable="false"></div></div><div class="rchip" id="rchip" hidden></div></div>`;
    for (const a of Object.values(sc.actors)) a.el = null;
    if (!Object.keys(sc.actors).length) sc.fresh = true;   // opening the room: people are already inside
    sceneSync();
    const wrap = document.getElementById('rwrap');
    // where the person left it if they moved it themselves, else where the action is now
    wrap.scrollLeft = sc.moved && sc.scroll !== null ? sc.scroll : Math.max(0, sceneFocusX() * k - wrap.clientWidth / 2);
    sc.focus = sceneFocusX();
    // only a real swipe / scroll counts as "moved it myself" (a tap on a character does not)
    let held = false;
    ['pointerdown', 'touchstart'].forEach(ev => wrap.addEventListener(ev, () => { held = true; }, { passive: true }));
    ['pointerup', 'pointercancel', 'touchend', 'touchcancel'].forEach(ev => wrap.addEventListener(ev, () => { setTimeout(() => { held = false; }, 400); }, { passive: true }));
    wrap.addEventListener('wheel', () => { sc.moved = true; }, { passive: true });
    wrap.addEventListener('scroll', () => { sc.scroll = wrap.scrollLeft; if (held) sc.moved = true; }, { passive: true });
    sceneChip();
  }
  // What the room shows first on a phone: the lounge, or the game tables while games are on.
  const sceneFocusX = () => (S.tn && S.tn.status === 'running' ? 1350 : 950);
  function sceneFocus() {   // games started / ended: slide there, unless the person moved the room themselves
    const sc = S.scn, wrap = document.getElementById('rwrap'), x = sceneFocusX();
    if (!sc || !wrap || sc.focus === x) return;
    sc.focus = x;
    if (sc.moved) return;
    const left = Math.max(0, x * sc.k - wrap.clientWidth / 2);
    try { wrap.scrollTo({ left, behavior: STILL.matches ? 'auto' : 'smooth' }); } catch (e) { wrap.scrollLeft = left; }
  }
  function sceneChip() {
    const el = document.getElementById('rchip'), T = S.tn;
    if (!el || !T) return;
    const on = T.status === 'waiting' && T.drawIn !== null;
    el.hidden = !on;
    if (on) el.innerHTML = `⏱ <b data-cd>${mmss(tnLeftMs(T))}</b> · 👥 ${T.count}/${T.max || 8}`;
  }
  let sceneRaf = 0, sceneLast = 0;
  function sceneLoop() {
    if (sceneRaf) return;
    const step = now => {
      sceneRaf = 0;
      const root = document.getElementById('rscene'), sc = S.scn;
      if (!root || S.screen !== 'tn' || !sc) return;
      const dt = Math.min(80, now - (sceneLast || now)); sceneLast = now;
      const k = sc.k, tnow = Date.now();
      for (const a of Object.values(sc.actors)) {
        sceneIdle(a, tnow, sc);
        if (a.path.length) {
          const [tx, ty] = a.path[0], d = rdist([a.x, a.y], [tx, ty]), move = RM.speed * (a.fast ? 2.4 : 1) * dt / 1000;
          if (Math.abs(tx - a.x) > 2) a.flip = tx > a.x;
          if (d <= move) { a.x = tx; a.y = ty; a.path.shift(); }
          else { a.x += (tx - a.x) / d * move; a.y += (ty - a.y) / d * move; }
          if (!a.path.length) { a.pose = a.spot ? RS[a.spot][3] : 'stand'; sceneDecor(a); }
        }
        const el = a.el; if (!el) continue;
        el.style.transform = `translate(${(a.x * k).toFixed(1)}px,${(a.y * k).toFixed(1)}px)`;
        el.style.zIndex = String(Math.round(a.y) + (a.pose === 'sit' ? 0 : 5));
        el.classList.toggle('walk', a.pose === 'walk');
        el.classList.toggle('sit', a.pose === 'sit');
        el.classList.toggle('flip', a.flip);
      }
      sceneBubbles(sc);
      sceneRaf = requestAnimationFrame(step);
    };
    sceneRaf = requestAnimationFrame(step);
  }
  // Chat bubbles over heads: the newest message of each person for 6 s; close neighbours are stacked.
  function sceneSay(m) {
    const T = S.tn, sc = S.scn;
    if (!T || !sc || m.p === undefined || m.p < 0 || !T.players[m.p]) return;
    const txt = Array.from(String(m.t || '')), short = txt.length > 40 ? txt.slice(0, 39).join('') + '…' : txt.join('');
    sc.bubbles[T.players[m.p].k] = { t: short, until: Date.now() + 6000 };
  }
  function sceneBubbles(sc) {
    const now = Date.now(), shown = [];
    for (const a of Object.values(sc.actors)) {
      const b = sc.bubbles[a.k], el = a.el && a.el.querySelector('.rb');
      if (!el) continue;
      const on = !!(b && b.until > now);
      if (a.el.classList.contains('talk') !== on) a.el.classList.toggle('talk', on);   // in a crowd, only talkers show their name
      if (!on) { if (!el.hidden) el.hidden = true; if (b) delete sc.bubbles[a.k]; continue; }
      if (el.textContent !== b.t) el.textContent = b.t;
      el.hidden = false;
      shown.push({ a, el });
    }
    shown.sort((p, q) => q.a.y - p.a.y);
    const wrap = document.getElementById('rwrap'), vw = wrap ? wrap.clientWidth : 0, sl = wrap ? wrap.scrollLeft : 0;
    shown.forEach((s1, i) => {
      const lift = shown.slice(0, i).filter(s0 => Math.abs(s0.a.x - s1.a.x) < 170 && Math.abs(s0.a.y - s1.a.y) < 140).length;
      const v = lift * 30 + 'px';
      if (s1.el.style.getPropertyValue('--lift') !== v) s1.el.style.setProperty('--lift', v);
      // keep the bubble on screen near the edges (the little tail still points at the person)
      const w = s1.el.offsetWidth, cx = s1.a.x * sc.k - sl, left = cx - w / 2;
      const dx = vw ? Math.round(Math.min(Math.max(left, 6), Math.max(6, vw - w - 6)) - left) : 0;
      if (s1.el.style.getPropertyValue('--dx') !== dx + 'px') s1.el.style.setProperty('--dx', dx + 'px');
    });
  }

  /* chat: the room chat in the waiting room / bracket, and a chat with the opponent inside tournament games.
     It lives outside #app, so redrawing the page never wipes what someone is typing. */
  function tnAddMsgs(ch, list) {
    const arr = ch === 'room' ? S.tnMsgs : (S.gMsgs[ch] = S.gMsgs[ch] || []);
    const have = new Set(arr.map(m => m.id)), backlog = ch === 'room' && !S.tnRoomReady;
    let fresh = 0;
    for (const m of list) {
      if (have.has(m.id)) continue;
      arr.push(m); have.add(m.id);
      if (ch === 'room' && !backlog && (m.me || !S.tnMute.has(m.n))) sceneSay(m);
      if (!m.me && !S.tnMute.has(m.n)) fresh++;
    }
    arr.sort((a, b) => a.id - b.id);
    if (arr.length > 200) arr.splice(0, arr.length - 200);
    const max = arr.length ? arr[arr.length - 1].id : 0;
    if (ch === 'room') S.tnSince = Math.max(S.tnSince, max); else S.gSince[ch] = Math.max(S.gSince[ch] || 0, max);
    if (fresh) { haptic('impactOccurred', 'light'); chatRender(); }
  }
  // Text chat (next to the mic): the tournament room, and any game against a person (not a bot).
  function chatCtx() {
    if (!initData) return null;
    if (S.screen === 'tn') return S.tnId && S.tn && TN_ON.includes(S.tn.status) && S.tn.member ? { ch: 'room' } : null;
    const G = vGame();
    const conn = S.screen === 'ck' ? S.ckConn : S.screen === 'cs' ? S.csConn : null;
    if (G && !conn) return { ch: G.id, opp: G.opp, kind: S.screen };
    return null;
  }
  function chatEl() {
    let el = document.getElementById('tnchat');
    if (el) return el;
    el = document.createElement('section'); el.id = 'tnchat'; el.hidden = true;
    el.innerHTML = `<div class="tc-head"><button class="tc-bar" type="button" aria-expanded="false"><span aria-hidden="true">💬</span><b class="tc-title"></b><span class="tc-last"></span><i class="tc-badge" hidden></i><span class="tc-chev" aria-hidden="true">▴</span></button><button class="tc-unmute" type="button" hidden></button></div>
      <div class="tc-body"><ul class="tc-list" aria-live="polite"></ul>
        <form class="tc-form" autocomplete="off"><input class="tc-in" maxlength="200" enterkeyhint="send"><button type="submit" class="tc-send">➤</button></form>
        <p class="tc-note"></p></div>`;
    document.body.appendChild(el);
    el.querySelector('.tc-bar').addEventListener('click', () => { const c = chatCtx(); if (!c) return; S.chatOpen[c.ch] = !S.chatOpen[c.ch]; chatRender(true); });
    el.querySelector('.tc-unmute').addEventListener('click', () => { S.tnMute = new Set(); toast(t('chatUnmuted')); chatRender(); });
    el.querySelector('.tc-list').addEventListener('click', e => {
      const b = e.target.closest('[data-mute]'); if (!b) return;
      const n = b.dataset.mute;
      S.tnMute.add(n); toast(t('chatMuted', { n })); chatRender();
    });
    el.querySelector('.tc-form').addEventListener('submit', e => { e.preventDefault(); chatSend(); });
    return el;
  }
  // the voice bar sits just above the chat, whatever height the chat has (closed bar or open panel)
  function chatHeight(el) {
    if (S.chatObs || !window.ResizeObserver) return;
    S.chatObs = new ResizeObserver(() => { if (el.offsetHeight) document.documentElement.style.setProperty('--chat-h', el.offsetHeight + 'px'); });
    S.chatObs.observe(el);
  }
  function chatRender(scroll) {
    const c = chatCtx();
    const el = c ? chatEl() : document.getElementById('tnchat');
    document.body.classList.toggle('has-chat', !!c);
    if (!el) return;
    el.hidden = !c;
    if (!c) return;
    chatHeight(el);
    const arr = c.ch === 'room' ? S.tnMsgs : (S.gMsgs[c.ch] || []);
    const shown = arr.filter(m => m.me || !S.tnMute.has(m.n));
    const lastId = arr.length ? arr[arr.length - 1].id : 0, open = !!S.chatOpen[c.ch];
    if (open) S.chatSeen[c.ch] = lastId;
    const unread = shown.filter(m => !m.me && m.id > (S.chatSeen[c.ch] || 0)).length;
    el.classList.toggle('open', open);
    el.querySelector('.tc-bar').setAttribute('aria-expanded', open ? 'true' : 'false');
    el.querySelector('.tc-title').textContent = c.ch === 'room' ? t('chatRoom') : t('chatGame', { n: (c.opp && c.opp.name) || '—' });
    const last = shown[shown.length - 1];
    el.querySelector('.tc-last').textContent = open || !last ? '' : (last.me ? t('you') : last.n) + ': ' + last.t;
    const badge = el.querySelector('.tc-badge'); badge.hidden = !unread || open; badge.textContent = unread > 9 ? '9+' : String(unread);
    const muted = S.tnMute.size, um = el.querySelector('.tc-unmute');
    um.hidden = !muted; um.textContent = '🔇 ' + muted;
    um.setAttribute('aria-label', t('chatUnmuteAll'));
    const inp = el.querySelector('.tc-in');
    inp.placeholder = t('chatPh'); el.querySelector('.tc-send').setAttribute('aria-label', t('chatSend'));
    el.querySelector('.tc-note').textContent = t('chatNote');
    const list = el.querySelector('.tc-list');
    const html = shown.length ? shown.map(m => `<li class="tc-m${m.me ? ' me' : ''}">${m.me ? '' : `<button type="button" class="tc-n" data-mute="${esc(m.n)}" title="${esc(t('chatMuteHint'))}">${esc(m.n)}</button>`}<span>${esc(m.t)}</span></li>`).join('')
      : `<li class="tc-empty">${t(c.ch === 'room' ? 'chatEmpty' : 'chatEmptyGame')}</li>`;
    const key = c.ch + '|' + html.length + '|' + lastId + '|' + muted + '|' + S.lang;
    if (list.dataset.key !== key) {
      const atEnd = list.scrollTop + list.clientHeight >= list.scrollHeight - 30;
      list.innerHTML = html; list.dataset.key = key;
      if (atEnd || scroll) list.scrollTop = list.scrollHeight;
    } else if (scroll) list.scrollTop = list.scrollHeight;
  }
  async function chatSend() {
    const c = chatCtx(), el = document.getElementById('tnchat');
    if (!c || !el || S.chatBusy) return;
    const inp = el.querySelector('.tc-in'), text = inp.value.replace(/\s+/g, ' ').trim();
    if (!text) return;
    if (text.length > 200) { toast(t('chatErr_too_long')); return; }
    S.chatBusy = true; el.querySelector('.tc-send').disabled = true;
    try {
      const r = c.ch === 'room' ? await ckApi('tn_say', { id: S.tnId, text }) : await ckApi(c.kind + '_say', { id: c.ch, text });
      if (r.error) { toast(t('chatErr_' + r.error) !== 'chatErr_' + r.error ? t('chatErr_' + r.error) : t('ckErrNet')); return; }
      inp.value = '';
      if (r.msg) tnAddMsgs(c.ch, [r.msg]);
      chatRender(true);
    } catch (e) { toast(t('ckErrNet')); } finally { S.chatBusy = false; el.querySelector('.tc-send').disabled = false; }
  }

  /* ---------------- Profile: name + character ----------------
     First open inside Telegram: pick a name and a character, tick the box (notifications + bot messages),
     then Start. Telegram's own "allow messages" window appears only if the bot can't message the person yet.
     The profile page shows the character, the results in every ranking and the settings to change both. */
  async function pfLoad() {
    S.pfState = 'loading';
    try {
      const r = await api('pf_get', { lang: S.lang }, 10000);
      S.pf = r.profile || null; S.pfTg = r.tgName || ''; S.pfState = 'ok';
    } catch (e) { S.pfState = 'err'; }
  }
  const avGrid = (act, cur) => `<div class="avgrid" role="radiogroup">${Array.from({ length: AV_N }, (_, i) =>
    `<button type="button" class="avb${cur === i ? ' on' : ''}" data-act="${act}" data-a="${i}" role="radio" aria-checked="${cur === i}" aria-label="${i + 1}"><img src="${avSrc(i)}" alt="" draggable="false"></button>`).join('')}</div>`;
  function renderOnboard() {
    const O = S.ob || (S.ob = { nick: S.pfTg && S.pfTg !== '—' ? S.pfTg.slice(0, 24) : '', av: null, ok: false, note: '' });
    app.innerHTML = `
      <header class="top home"><span class="brand"><span class="brand-pet" aria-hidden="true"></span><b>Genius Games</b></span><div class="hctl">${bellBtn()}${langSwitch()}${themeBtn()}</div></header>
      <h1 class="big">${t('obTitle')}</h1>
      <p class="lead">${t('obLead')}</p>
      <label class="obl" for="obName">${t('obName')}</label>
      <input id="obName" class="obin" maxlength="24" autocomplete="off" placeholder="${esc(t('obNamePh'))}" value="${esc(O.nick)}">
      <h2 class="sec">${t('obChar')}</h2>
      ${avGrid('obav', O.av)}
      <label class="check obchk"><input type="checkbox" id="obChk" data-act="obchk"${O.ok ? ' checked' : ''}><span>${t('obCheck')}<small>${t('obCheckSub')}</small></span></label>
      <p class="note obnote" id="obNote"${O.note ? '' : ' hidden'}>${esc(O.note)}</p>
      <button class="btn primary wide obgo" id="obGo" data-act="obgo">${t(O.busy ? 'obSaving' : 'obStart')}</button>`;
    obCheck();
  }
  // Start can't be pressed until there is a name, a character and the box is ticked.
  function obCheck() {
    const O = S.ob, b = document.getElementById('obGo');
    if (b && O) b.disabled = !!O.busy || !O.ok || O.av === null || !O.nick.trim();
  }
  async function obGo() {
    const O = S.ob;
    if (!O || O.busy || !O.ok || O.av === null || !O.nick.trim()) return;
    O.busy = true; O.note = ''; render();
    try {
      // Telegram's "allow messages" window, only when the bot can't write to this person yet.
      const u = tg && tg.initDataUnsafe && tg.initDataUnsafe.user;
      if (!(u && u.allows_write_to_pm) && tg && tg.requestWriteAccess && tg.isVersionAtLeast && tg.isVersionAtLeast('6.9')) {
        const ok = await new Promise(res => { try { tg.requestWriteAccess(x => res(!!x)); } catch (e) { res(true); } });
        if (!ok) { O.note = t('obNeedAllow'); return; }
      }
      const r = await api('pf_set', { nick: O.nick.trim(), avatar: O.av, lang: S.lang });
      if (r.error) { O.note = t('pfErr_' + r.error) !== 'pfErr_' + r.error ? t('pfErr_' + r.error) : t('ckErrNet'); return; }
      S.pf = r.profile; S.pfStats = null;
      // Reminders on (the bot sends one confirmation message). Best effort: the profile is saved either way.
      api('notify_set', { mode: 'full', on: true, lang: S.lang }).then(() => store.set('notifyOn', true)).catch(() => { });
      store.set('notifyAsk', { n: 2, at: Date.now() });   // the old "turn on reminders?" window is not needed any more
      haptic('notificationOccurred', 'success');
      S.ob = null;
      if (!routeStart()) go('profile');
      return;
    } catch (e) { O.note = t('ckErrNet'); }
    finally { if (S.ob) { S.ob.busy = false; if (S.screen === 'onboard') render(); } }
  }
  async function pfLoadStats() {
    if (S.pfStatsBusy) return;
    S.pfStatsBusy = true;
    const modes = ['full', 'quick', 'geo', 'flag', 'map'];
    const res = await Promise.all([...modes.map(m => api('board', { mode: m }).catch(() => null)),
      api('ck_board', { lang: S.lang }).catch(() => null), api('cs_board', { lang: S.lang }).catch(() => null)]);
    S.pfStats = { at: Date.now() };
    modes.forEach((m, i) => { S.pfStats[m] = res[i]; });
    S.pfStats.ck = res[5]; S.pfStats.cs = res[6];
    S.pfStatsBusy = false;
    if (S.screen === 'profile' || S.screen === 'ach') render();
    else if (S.screen === 'menu') { const h = document.getElementById('hub'); if (h) h.outerHTML = hubHTML(); const f = document.getElementById('fy'); if (f) f.innerHTML = forYouHTML(); }
  }
  function pfRowsHTML() {
    const P = S.pfStats;
    if (!P) return `<div class="loading small">…</div>`;
    const row = (act, m, icon, label, val, rank) => `<button class="pfr pi-${m}" data-act="${act}" data-m="${m}"><span class="pfi">${ICON[icon]}</span><span class="pfl">${label}</span><span class="pfv">${val}</span><span class="pfk">${rank}</span></button>`;
    const none = `<span class="muted">${t('pfNoResult')}</span>`;
    const iqRow = m => { const B = P[m], me = B && B.me; return row('pfboard', m, m, t(m), me ? 'IQ ' + computeIQ(me.raw, m, B.hist).iq : none, me ? `#${me.rank} / ${B.total}` : ''); };
    const qRow = m => { const B = P[m], me = B && B.me; return row('pfboard', m, m, t(m), me ? me.raw + '/15' : none, me ? `#${me.rank} / ${B.total}` : ''); };
    const gRow = k => { const B = P[k], me = B && B.me; return row('pfgame', k, k, t(k), me ? me.rating + ' ' + t('pfPts') : none, me ? `#${me.rank} / ${B.total}` : ''); };
    return `<div class="pfres grid2">${iqRow('full')}${iqRow('quick')}${qRow('geo')}${qRow('flag')}${qRow('map')}${gRow('ck')}${gRow('cs')}</div>
      <p class="muted small">${t('pfResNote')}</p>`;
  }
  /* ---------------- The bell: news and personal notes ----------------
     The unread number comes with the live ping (every 10 s). Opening the bell lists the last 30 days: news
     from the admin (sent to everyone) and personal notes (friend requests, accepted requests). */
  const bellBtn = () => initData ? `<button class="bell" data-act="inbox" aria-label="${t('ntTitle')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>${S.ntUnread ? `<i class="bcount">${S.ntUnread > 9 ? '9+' : S.ntUnread}</i>` : ''}</button>` : '';
  // Something new while the app is open: a friend request pops up here (no bot message then), an accepted
  // request shows as a short message. What arrived while the app was closed is only in the bell.
  async function ntWatch() {
    if (!initData || S.ntWatching) return;
    S.ntWatching = true;
    try {
      const r = await api('nt_list', { lang: S.lang });
      const items = r.items || [], top = items.length ? items[0].id : 0;
      if (S.ntMax == null) S.ntMax = top;               // first look after opening: nothing pops up
      else {
        const fresh = items.filter(it => it.id > S.ntMax).reverse();
        S.ntMax = Math.max(S.ntMax, top);
        for (const it of fresh) {
          const d = it.data || {};
          if (it.kind === 'fr_req' && d.rid) frPopup(d);
          else if (it.kind === 'fr_ok') { toast(t('ntFrOkToast', { n: d.n || '—' })); frLoad(true); }
        }
      }
    } catch (e) { }
    S.ntWatching = false;
  }
  function frPopup(d) {
    if (S.screen === 'test' || S.screen === 'onboard' || lvDone('fr:' + d.rid)) return;
    if (document.querySelector('.sheet-bg.frin')) { (S.frQueue = S.frQueue || []).push(d); return; }
    lvDoneAdd('fr:' + d.rid);
    const bg = sheetOpen('frin', `<div class="sheet" role="alertdialog" aria-modal="true" aria-labelledby="frI"><img class="lvinav" src="${avSrc(d.av | 0)}" alt=""><h2 id="frI"></h2><p>${t('frPopSub')}</p>
      <div class="lvans"><button class="btn primary" data-a="1">✓ ${t('frAccept')}</button><button class="btn ghost" data-a="0">${t('frDecline')}</button></div>
      <button class="btn ghost wide frlater" data-a="x">${t('frLater')}</button></div>`);
    bg.querySelector('h2').textContent = t('frPopT', { n: d.n || '—' });
    haptic('notificationOccurred', 'success'); SFX.play('ding');
    bg.addEventListener('click', e => {
      const a = e.target.closest('[data-a]'); if (!a) return;
      sheetClose('.frin');
      if (a.dataset.a === '1') frDo('fr_set', { rid: d.rid, do: 'accept' }, 'frNowFriends');
      else if (a.dataset.a === '0') frDo('fr_set', { rid: d.rid, do: 'decline' });
      else frLoad(true);
      const next = (S.frQueue || []).shift(); if (next) setTimeout(() => frPopup(next), 400);
    });
  }
  function bellUpdate(n) {
    if (n > (S.ntUnread || 0) || S.ntMax == null) ntWatch();
    if (n === S.ntUnread) return;
    S.ntUnread = n;
    document.querySelectorAll('.bell').forEach(b => { b.outerHTML = bellBtn(); });
    const el = document.querySelector('.bell'); if (el && n) el.classList.add('ring');
  }
  async function ntLoad() {
    if (!initData) return;
    try {
      const r = await api('nt_list', { lang: S.lang });
      S.nt = { seen: r.seen | 0, items: r.items || [] }; S.ntErr = false;
      const top = S.nt.items.length ? S.nt.items[0].id : 0;
      if (top > S.nt.seen) api('nt_seen', { id: top, lang: S.lang }).catch(() => { });
      S.ntUnread = 0;
    } catch (e) { S.ntErr = true; }
    if (S.screen === 'inbox') render();
  }
  const NT_GO = { test: 'test', geo: 'menu', game: 'games', chess: 'games', tn: 'games' };
  function ntItemHTML(it, fresh) {
    const d = it.data || {}, when = agoText(it.at);
    if (it.kind === 'news') {
      const text = d.text || d[S.lang] || d.uz || '';
      return `<li class="nti news${fresh ? ' new' : ''}"><span class="ntic" aria-hidden="true">📢</span><span class="nttx"><b>${t('ntNews')}</b><span class="ntbody">${esc(text).replace(/\n/g, '<br>')}</span>
        <span class="ntfoot"><small>${when}</small>${d.go && NT_GO[d.go] ? `<button class="btn ntgo" data-act="ntgo" data-g="${esc(NT_GO[d.go])}">${t('ntOpen')}</button>` : ''}</span></span></li>`;
    }
    const nm = esc(d.n || '—');
    const msg = it.kind === 'fr_req' ? t('ntFrReq', { n: nm }) : t('ntFrOk', { n: nm });
    return `<li class="nti${fresh ? ' new' : ''}"><img class="ntav" src="${avSrc(d.av | 0)}" alt=""><span class="nttx"><span class="ntbody">${msg}</span>
      <span class="ntfoot"><small>${when}</small><button class="btn ntgo" data-act="friends">${t(it.kind === 'fr_req' ? 'ntSeeReq' : 'ntSeeFr')}</button></span></span></li>`;
  }
  function renderInbox() {
    const N = S.nt;
    let body;
    if (!initData) body = `<div class="loading">${t('ckNeedTg')}</div>`;
    else if (!N) body = `<div class="loading">${S.ntErr ? t('serverErr') : '…'}</div>`;
    else if (!N.items.length) body = `<div class="frempty"><span aria-hidden="true">🔔</span><b>${t('ntEmpty')}</b><small>${t('ntEmptySub')}</small></div>`;
    else body = `<ul class="ntlist">${N.items.map(it => ntItemHTML(it, it.id > N.seen)).join('')}</ul>`;
    app.innerHTML = `${top(t('ntTitle'))}${body}`;
  }

  /* ---------------- Friends ----------------
     Everyone with a profile can be found by name and asked to be friends. The other player accepts or declines
     inside the app (the bot only sends a short note with a button). Friends show on the profile, with who is
     online now; an online friend can be challenged straight away (the live section's challenge). */
  async function frLoad(force) {
    if (!initData || S.frBusy || (!force && S.fr && Date.now() - S.frAt < 20000)) return;
    S.frBusy = true;
    try { const r = await api('fr_mine', { lang: S.lang }); S.fr = { friends: r.friends || [], incoming: r.incoming || [], sent: r.sent || [] }; S.frAt = Date.now(); } catch (e) { }
    S.frBusy = false;
    bottomNav();
    // (not while typing in the search box: a redraw would close the keyboard)
    if ((S.screen === 'friends' && S.frTab !== 'all') || S.screen === 'profile') render();
  }
  async function frSearch() {
    if (!initData) return;
    const q = S.frQ || '', my = ++S.frSeq;
    try { const r = await api('fr_list', { q, lang: S.lang }); if (my !== S.frSeq) return; S.frAll = { q, total: r.total | 0, list: r.list || [] }; } catch (e) { if (my === S.frSeq) S.frAll = { q, err: true, list: [] }; }
    if (S.screen === 'friends' && S.frTab === 'all') { const el = document.getElementById('frlist'); if (el) el.innerHTML = frAllHTML(); else render(); tourHook(); }
  }
  function agoText(iso) {
    if (!iso) return t('frSeenLong');
    const m = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60000));
    return m < 60 ? t('frSeenM', { n: m }) : m < 1440 ? t('frSeenH', { n: Math.round(m / 60) }) : t('frSeenD', { n: Math.round(m / 1440) });
  }
  // one person row; the button depends on how they relate to me
  function frRowHTML(p, rel, rid) {
    const st = p.online ? `<small class="fron">● ${t('frOnline')}</small>` : `<small>${agoText(p.seen || p.at)}</small>`;
    return `<li class="frp"><button class="frwho" data-act="pview" data-id="${esc(p.id)}"><span class="fravw"><img class="frav" src="${avSrc(p.avatar)}" alt="">${p.online ? '<i class="frdot"></i>' : ''}</span><span class="frname"><b>${esc(p.name || '—')}</b>${st}</span></button><span class="fracts">${relActHTML(p, rel, rid)}</span></li>`;
  }
  function relActHTML(p, rel, rid) {
    const id = esc(p.id), nm = esc(p.name || '—'), r = esc(rid || p.rid || '');
    let act = '';
    if (rel === 'friend') act = `${p.online ? `<button class="btn frb ch" data-act="frch" data-p="${id}" data-n="${nm}">⚔️</button>` : ''}<button class="btn frb ghost" data-act="frrm" data-r="${r}" data-n="${nm}" aria-label="${t('frRemove')}">⋯</button>`;
    else if (rel === 'received') act = `<button class="btn frb ok" data-act="fracc" data-r="${r}">✓ ${t('frAccept')}</button><button class="btn frb ghost" data-act="frdec" data-r="${r}" aria-label="${t('frDecline')}">✕</button>`;
    else if (rel === 'sent') act = `<button class="btn frb ghost" data-act="frcan" data-r="${r}">⏳ ${t('frSent')}</button>`;
    else act = `<button class="btn frb add" data-act="fradd" data-p="${id}">＋ ${t('frAdd')}</button>`;
    return act;
  }
  function frAllHTML() {
    const A = S.frAll;
    if (!A) return `<div class="loading">…</div>`;
    if (A.err) return `<div class="loading">${t('serverErr')}</div>`;
    if (!A.list.length) return `<div class="frempty">${A.q ? t('frNoMatch') : t('frNobody')}</div>`;
    return `<ul class="frlist">${A.list.map(p => frRowHTML(p, p.rel, p.rid)).join('')}</ul>${A.total > A.list.length ? `<p class="muted small center">${t('frMore', { n: A.total - A.list.length })}</p>` : ''}`;
  }
  function renderFriends() {
    if (!initData) { app.innerHTML = `${top(t('frTitle'))}<div class="loading">${t('ckNeedTg')}</div>`; return; }
    const F = S.fr, tab = S.frTab || (F && F.incoming.length ? 'req' : F && F.friends.length ? 'friends' : 'all');
    S.frTab = tab;
    const n = k => F ? F[k].length : 0;
    const tabs = [['friends', t('frTabFriends'), n('friends')], ['req', t('frTabReq'), n('incoming')], ['all', t('frTabAll'), null]];
    let body;
    if (tab === 'all') {
      body = `<div class="frsearch"><input id="frq" type="search" maxlength="24" placeholder="${t('frSearch')}" value="${esc(S.frQ || '')}" autocomplete="off" enterkeyhint="search"></div><div id="frlist">${frAllHTML()}</div>`;
      if (!S.frAll || S.frAll.q !== (S.frQ || '')) frSearch();
    } else if (!F) body = `<div class="loading">…</div>`;
    else if (tab === 'req') body = (F.incoming.length ? `<ul class="frlist">${F.incoming.map(p => frRowHTML(p, 'received')).join('')}</ul>` : `<div class="frempty">${t('frNoReq')}</div>`)
      + (F.sent.length ? `<h2 class="sec">${t('frSentTitle')}</h2><ul class="frlist">${F.sent.map(p => frRowHTML(p, 'sent')).join('')}</ul>` : '');
    else body = F.friends.length ? `<ul class="frlist">${F.friends.map(p => frRowHTML(p, 'friend')).join('')}</ul>`
      : `<div class="frempty"><span aria-hidden="true">👥</span><b>${t('frNoFriends')}</b><small>${t('frNoFriendsSub')}</small><button class="btn primary" data-act="frtab" data-t="all">${t('frFind')}</button></div>`;
    app.innerHTML = `${top('👥 ' + t('frTitle'))}
      <button class="frhelp" data-act="frhelp">❓ ${t('frHow')}</button>
      <div class="frtabs" role="tablist">${tabs.map(([k, l, c]) => `<button role="tab" aria-selected="${tab === k}" class="${tab === k ? 'on' : ''}" data-act="frtab" data-t="${k}">${l}${c ? ` <span class="frc${k === 'req' ? ' hot' : ''}">${c}</span>` : ''}</button>`).join('')}</div>
      ${body}`;
    const q = document.getElementById('frq');
    if (q) q.addEventListener('input', () => { S.frQ = q.value; clearTimeout(S.frT); S.frT = setTimeout(frSearch, 300); });
    frLoad();
  }
  // the friends block on the profile
  function frCardHTML() {
    const F = S.fr, n = F ? F.friends.length : 0, inc = F ? F.incoming.length : 0, on = F ? F.friends.filter(x => x.online).length : 0;
    const avs = F ? F.friends.slice(0, 5).map(p => `<img src="${avSrc(p.avatar)}" alt="">`).join('') : '';
    return `<button class="frcard" data-act="friends"><span class="frcic" aria-hidden="true">👥</span>
      <span class="achtx"><b>${t('frTitle')} · ${F ? n : '…'}</b><small>${inc ? `<span class="frc hot">${inc}</span> ${t('frNewReq')}` : n ? (on ? t('frOnlineN', { n: on }) : t('frTapToSee')) : t('frFindSub')}</small></span>
      ${avs ? `<span class="lvavs" aria-hidden="true">${avs}</span>` : ''}<span class="dgo">${ICON.go}</span></button>`;
  }
  async function frDo(action, data, okMsg) {
    try {
      const r = await api(action, { ...data, lang: S.lang });
      if (okMsg) toast(t(r.status === 'friends' && action === 'fr_add' ? 'frNowFriends' : okMsg));
      haptic('impactOccurred', 'light');
    } catch (e) { toast(t({ rate: 'frErrRate', declined_recent: 'frErrDeclined', not_found: 'frErrGone', gone: 'frErrGone' }[e.code] || 'serverErr')); }
    S.frAll = null; S.ppl = null;
    await frLoad(true);
    if (S.screen === 'friends' && S.frTab === 'all') frSearch();
    else if (S.screen === 'people') pplSearch();
    else if (S.screen === 'pview') pvLoad();
  }

  /* ---------------- People: the home row, search, and other players' profiles ----------------
     The home row comes with the regular check (live_ping with home), search uses fr_list: everyone with a profile, online first, then by last visit.
     "In a game" comes from the live list. A profile opens with pf_view: public counts only, and the IQ
     only when it is 100 or more (the server leaves it out otherwise). */
  const AV_BG = ['#E6ECF5', '#FCE4EF', '#E1EAFA', '#ECE4FA', '#E4F1E1', '#FFF3D1', '#FBE1DF', '#FFE9D9'];
  // a character's head and shoulders in a round frame (the pictures are full-body)
  // per character (240 px tall picture): chin line, middle of the face, and how many pixels of height to show
  const AV_FACE = [[118, 67, 130], [88, 50, 108], [98, 65, 112], [98, 48, 112], [98, 60, 112], [98, 70, 112], [98, 62, 112], [98, 57, 112]];
  function faceHTML(av, cls) {
    const i = Math.max(0, Math.min(AV_FACE.length - 1, av | 0)), [chin, cx, v] = AV_FACE[i];
    const st = `--fbg:${AV_BG[i % AV_BG.length]};--fh:${(24000 / v).toFixed(1)}%;--ft:${(-100 * (chin + 12 - v) / v).toFixed(1)}%;--fl:${(50 - 100 * cx / v).toFixed(1)}%`;
    return `<span class="face ${cls || ''}" style="${st}"><img src="${avSrc(av)}" alt="" loading="lazy"></span>`;
  }
  // on = online now, game = online and playing, recent = here in the last day, old = longer ago
  function actState(p) {
    if (p.online) return p.busy ? 'game' : 'on';
    return p.seen && Date.now() - Date.parse(p.seen) < 86400000 ? 'recent' : 'old';
  }
  function actText(p, st, short) {
    if (st === 'on') return t('frOnline');
    if (st === 'game') return t('stInGame');
    if (!p.seen) return t('frSeenLong');
    const m = Math.max(1, Math.round((Date.now() - Date.parse(p.seen)) / 60000));
    if (!short) return agoText(p.seen);
    return m < 60 ? t('stM', { n: m }) : m < 1440 ? t('stH', { n: Math.round(m / 60) }) : m < 10080 ? t('stD', { n: Math.round(m / 1440) }) : t('frSeenLong');
  }
  const ST_RANK = { on: 0, game: 1, recent: 2, old: 3 };
  function withBusy(p) {
    const o = S.live && S.live.online.find(x => x.id === p.id);
    return o ? { ...p, online: true, busy: !!o.busy } : p;
  }
  const peopleSorted = list => list.map(withBusy).map((p, i) => ({ p, i, r: ST_RANK[actState(p)] })).sort((a, b) => a.r - b.r || a.i - b.i).map(x => x.p);
  function storiesHTML() {
    if (!initData) return '';
    const P = S.ppl;
    let body;
    if (!P) body = '<span class="story sk"><span class="sring"></span></span>'.repeat(5);
    else if (!P.list.length) body = `<span class="stempty">${t(P.err ? 'serverErr' : 'stNobody')}</span>`;
    else body = peopleSorted(P.list).slice(0, 24).map(p => {
      const st = actState(p), tx = actText(p, st, true);
      return `<button class="story s-${st}" data-act="pview" data-id="${esc(p.id)}" aria-label="${esc(p.name)} — ${esc(tx)}"><span class="sring">${faceHTML(p.avatar)}${st === 'on' || st === 'game' ? '<i class="sdot"></i>' : ''}</span><b>${esc(p.name)}</b><small>${esc(tx)}</small></button>`;
    }).join('');
    const now = P ? P.list.map(withBusy).filter(p => p.online).length : 0;
    return `<aside class="stories" id="stories" aria-label="${t('stLabel')}"><div class="sthead"><i class="${now ? 'on' : ''}"></i>${t('stHead')}<em>${now}</em></div><div class="stlist">${body}</div></aside>`;
  }
  function storiesRefresh() {
    const el = document.getElementById('stories'); if (!el) return;
    const l = el.querySelector('.stlist'), y = l ? l.scrollTop : 0; el.outerHTML = storiesHTML();
    const n = document.querySelector('#stories .stlist'); if (n) n.scrollTop = y;
  }

  // 🔍 Search: anyone by name, with quick filters
  function renderPeople() {
    if (!initData) { app.innerHTML = `${top(t('pplTitle'))}<div class="loading">${t('ckNeedTg')}</div>`; return; }
    const chip = S.pplChip || 'all';
    app.innerHTML = `${top(t('pplTitle'))}
      <div class="frsearch"><input id="pplq" type="search" maxlength="24" placeholder="${t('pplSearch')}" value="${esc(S.pplQ || '')}" autocomplete="off" enterkeyhint="search" aria-label="${t('pplSearch')}"></div>
      <div class="pchips" role="tablist">${[['all', 'pplAll'], ['on', 'pplOn'], ['fr', 'pplFr']].map(([k, l]) => `<button role="tab" aria-selected="${chip === k}" class="${chip === k ? 'on' : ''}" data-act="pplchip" data-t="${k}">${t(l)}</button>`).join('')}</div>
      <div id="ppllist">${pplListHTML()}</div>`;
    const q = document.getElementById('pplq');
    q.addEventListener('input', () => { S.pplQ = q.value; clearTimeout(S.pplT); S.pplT = setTimeout(pplSearch, 300); });
    if (!S.pplRes || S.pplRes.q !== (S.pplQ || '')) pplSearch();
  }
  async function pplSearch() {
    if (!initData) return;
    const q = S.pplQ || '', my = S.pplSeq = (S.pplSeq || 0) + 1;
    try { const r = await api('fr_list', { q, lang: S.lang }); if (my !== S.pplSeq) return; S.pplRes = { q, total: r.total | 0, list: Array.isArray(r.list) ? r.list : [] }; }
    catch (e) { if (my === S.pplSeq) S.pplRes = { q, err: true, list: [] }; }
    if (S.screen === 'people') { const el = document.getElementById('ppllist'); if (el) el.innerHTML = pplListHTML(); }
  }
  function pplListHTML() {
    const R = S.pplRes, chip = S.pplChip || 'all';
    if (!R) return `<div class="loading">…</div>`;
    if (R.err) return `<div class="loading">${t('serverErr')}</div>`;
    const list = peopleSorted(R.list).filter(p => chip === 'on' ? p.online : chip === 'fr' ? p.rel === 'friend' : true);
    if (!list.length) return `<div class="frempty">${R.q ? t('frNoMatch') : chip === 'on' ? t('pplNoneOn') : chip === 'fr' ? t('frNoFriends') : t('frNobody')}</div>`;
    return `<ul class="frlist pplist">${list.map(p => {
      const st = actState(p);
      return `<li class="frp"><button class="frwho" data-act="pview" data-id="${esc(p.id)}"><span class="pring s-${st}">${faceHTML(p.avatar)}${st === 'on' || st === 'game' ? '<i class="sdot"></i>' : ''}</span><span class="frname"><b>${esc(p.name || '—')}</b><small class="st-${st}">${esc(actText(p, st))}</small></span></button><span class="fracts">${relActHTML(p, p.rel, p.rid)}</span></li>`;
    }).join('')}</ul>${chip === 'all' && R.total > R.list.length ? `<p class="muted small center">${t('frMore', { n: R.total - R.list.length })}</p>` : ''}`;
  }

  // Another player's profile
  function pvOpen(id) {
    if (!/^[0-9a-f]{12}$/.test(String(id || ''))) return;
    haptic('selectionChanged');
    S.pvFrom = S.screen === 'pview' ? S.pvFrom : S.screen;
    S.pv = { id, tab: 'ach' };
    stopTimers(); go('pview'); pvLoad();
  }
  async function pvLoad() {
    const P = S.pv; if (!P || !initData) return;
    try {
      const r = await api('pf_view', { id: P.id, lang: S.lang });
      if (S.pv !== P) return;
      if (r.view && r.view.me) { S.pv = null; if (S.screen === 'pview') go('profile'); return; }
      P.v = r.view; P.err = null;
    } catch (e) { if (S.pv === P && !P.v) P.err = e.code === 'gone' || e.code === 'bad' ? 'gone' : 'net'; }
    if (S.screen === 'pview' && S.pv === P) render();
  }
  function renderPView() {
    const P = S.pv;
    if (!P) { go('menu'); return; }
    const v = P.v;
    if (!v) {
      app.innerHTML = `${top(t('pvTitle'))}${P.err ? `<div class="ckempty">${t(P.err === 'gone' ? 'frErrGone' : 'serverErr')}</div>${P.err === 'net' ? `<div class="actions"><button class="btn primary" data-act="pview" data-id="${esc(P.id)}">${t('retry')}</button></div>` : ''}` : '<div class="loading">…</div>'}`;
      return;
    }
    const A = achvFrom(v.achv || {}, v.iq | 0), st = actState(v);
    const c = (val, k) => `<span class="mcnt"><b>${val}</b><small>${k}</small></span>`;
    let rel;
    if (v.rel === 'friend') rel = `<button class="btn pvfr isfr" data-act="frrm" data-r="${esc(v.rid || '')}" data-n="${esc(v.name)}">✓ ${t('pvIsFriend')}</button>`;
    else if (v.rel === 'received') rel = `<button class="btn pvfr add" data-act="fracc" data-r="${esc(v.rid || '')}">✓ ${t('frAccept')}</button>`;
    else if (v.rel === 'sent') rel = `<button class="btn pvfr sent" data-act="frcan" data-r="${esc(v.rid || '')}">⏳ ${t('frSent')}</button>`;
    else rel = `<button class="btn pvfr add" data-act="fradd" data-p="${esc(v.id)}">＋ ${t('frAdd')}</button>`;
    const duel = st === 'on' ? `<button class="btn pvduel" data-act="frch" data-p="${esc(v.id)}" data-n="${esc(v.name)}">⚔️ ${t('pvDuel')}</button>` : '';
    const tab = P.tab || 'ach';
    const tabs = [['ach', t('achTitle')], ['res', t('pvResults')], ['games', t('games')]];
    let body;
    if (tab === 'res') body = pvResultsHTML(v, A);
    else if (tab === 'games') body = pvGamesHTML(v);
    else {
      const L = A.list.slice().sort((a, b) => (b.done - a.done) || (b.cur / b.goal - a.cur / a.goal));
      body = `<div class="pvachh"><span>${t('pvGot', { a: A.got, b: A.total })}</span><span class="xpbar gold"><i style="width:${Math.round(100 * A.got / A.total)}%"></i></span></div>
        <ul class="pvbadges">${L.map(b => `<li class="${b.done ? 'done' : 'lock'} t-${b.tier}"><span class="pvmedal" aria-hidden="true"><span>${b.ic}</span></span><b>${t('bd_' + b.id)}</b><small>${b.done ? '✓' : b.cur + ' / ' + b.goal}</small></li>`).join('')}</ul>`;
    }
    app.innerHTML = `${top(t('pvTitle'))}
      <section class="pvhead">
        <span class="pvav s-${st}"><span class="sring">${faceHTML(v.avatar, 'xl')}</span><span class="pvlv">${t('lvl', { n: A.lv })}</span></span>
        <div class="mecnts">${c(v.iq ? v.iq : '–', t('pvIq'))}${c(A.wins, t('hubWins'))}${c(v.friends | 0, t('pvFriends'))}</div>
      </section>
      <div class="pvname"><b>${esc(v.name)}</b><span class="pvst st-${st}">${st === 'on' || st === 'game' ? '● ' : ''}${esc(actText(v, st))}</span></div>
      <div class="pvbtns">${duel}${rel}</div>
      <div class="pvtabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" aria-selected="${tab === k}" class="${tab === k ? 'on' : ''}" data-act="pvtab" data-t="${k}">${l}</button>`).join('')}</div>
      ${body}`;
  }
  function pvResultsHTML(v, A) {
    const a = v.achv || {}, w = a.winsBy || {}, b = a.best || {};
    const card = (cls, k, val, sub) => `<div class="pvres ${cls}"><small>${k}</small><b>${val}</b><small>${sub}</small></div>`;
    const cards = [
      v.iq ? card('r-iq', t('pfBestIq'), v.iq, t('full')) : '',
      card('r-day', t('pvBestStreak'), a.dBest | 0, t('pvDays', { n: a.dDays | 0 })),
      card('r-ck', t('ck'), w.ck | 0, t('hubWins')),
      card('r-cs', t('cs'), w.cs | 0, t('hubWins')),
      card('r-xo', t('xo'), w.xo | 0, t('hubWins')),
      card('r-tn', t('pfTourneys'), a.tPlayed | 0, t('pvTnWon', { n: a.tWon | 0 })),
      ...['geo', 'flag', 'map'].filter(m => b[m] > 0).map(m => card('r-' + m, t(m), b[m] + ' / 15', t('pvBest')))
    ].join('');
    return `<div class="pvgrid">${cards}</div>${!A.got && !(a.tests | 0) && !(a.games | 0) ? `<p class="muted small center">${t('pvNew')}</p>` : ''}`;
  }
  function pvGamesHTML(v) {
    const G = Array.isArray(v.games) ? v.games : [];
    if (!G.length) return `<div class="frempty">${t('pvNoGames')}</div>`;
    return `<ul class="pvgames">${G.map(g => {
      const res = g.res === 1 ? ['win', 'pvWin'] : g.res === -1 ? ['loss', 'pvLoss'] : ['draw', 'pvDraw'];
      const opp = g.opp === 'bot' ? '🤖 ' + t('pvBot') : g.opp ? esc(g.opp) : t('pvOpp');
      return `<li><span class="pvgic g-${esc(g.game)}" aria-hidden="true">${ICON[g.game] || ICON.games}</span><span class="frname"><b>${t(g.game) || g.game} · ${opp}</b><small>${agoText(g.at)}</small></span><span class="pvgres ${res[0]}">${t(res[1])}</span></li>`;
    }).join('')}</ul>`;
  }

  /* ---------------- Character stage, level and badges ----------------
     The player's character stands on a lit podium that tilts with the phone (or a finger) and sways gently on its
     own. Level and badges are worked out here from counts the server sends (pf_achv): tests, daily days and
     streaks, wins against people, tournaments. The best IQ comes from the rankings already loaded (pfStats). */
  const BADGES = [
    { id: 'test1', ic: '🧠', tier: 'b', v: A => [A.tests, 1] },
    { id: 'iq110', ic: '🎓', tier: 's', v: (A, iq) => [iq, 110] },
    { id: 'iq130', ic: '💎', tier: 'g', v: (A, iq) => [iq, 130] },
    { id: 'day1', ic: '📅', tier: 'b', v: A => [A.dDays, 1] },
    { id: 'str3', ic: '🔥', tier: 's', v: A => [A.dBest, 3] },
    { id: 'str7', ic: '☄️', tier: 'g', v: A => [A.dBest, 7] },
    { id: 'day30', ic: '🗓️', tier: 'g', v: A => [A.dDays, 30] },
    { id: 'perfect', ic: '💯', tier: 'g', v: A => [A.dPerfect, 1] },
    { id: 'ckwin', ic: '♟️', tier: 'b', v: A => [(A.winsBy || {}).ck, 1] },
    { id: 'cswin', ic: '♞', tier: 's', v: A => [(A.winsBy || {}).cs, 1] },
    { id: 'xo5', ic: '⭕', tier: 's', v: A => [(A.winsBy || {}).xo, 5] },
    { id: 'duel10', ic: '⚔️', tier: 'g', v: A => [A.wins, 10] },
    { id: 'tn1', ic: '🏟️', tier: 'b', v: A => [A.tPlayed, 1] },
    { id: 'tnwin', ic: '👑', tier: 'g', v: A => [A.tWon, 1] },
    { id: 'geo13', ic: '🌍', tier: 's', v: A => [(A.best || {}).geo, 13] },
    { id: 'flag13', ic: '🚩', tier: 's', v: A => [(A.best || {}).flag, 13] },
    { id: 'map13', ic: '🗺️', tier: 's', v: A => [(A.best || {}).map, 13] }
  ];
  function bestIQ() {
    const P = S.pfStats; if (!P) return 0;
    let best = 0;
    for (const m of ['full', 'quick']) { const B = P[m]; if (B && B.me) best = Math.max(best, computeIQ(B.me.raw, m, B.hist).iq || 0); }
    return best;
  }
  // [{...badge, cur, goal, done}] and the level from experience points
  function achvState() { return S.achv ? achvFrom(S.achv, bestIQ()) : null; }
  function achvFrom(A, iq) {
    const list = BADGES.map(b => { const [c, g] = b.v(A, iq); const cur = Math.max(0, c | 0); return { ...b, cur: Math.min(cur, g), goal: g, done: cur >= g }; });
    const got = list.filter(x => x.done).length;
    const xp = (A.tests | 0) * 20 + (A.dDays | 0) * 30 + (A.games | 0) * 10 + (A.wins | 0) * 25 + (A.tPlayed | 0) * 30 + (A.tWon | 0) * 100 + got * 50;
    let lv = 1; while (50 * lv * (lv + 1) <= xp) lv++;          // level n from 50·(n-1)·n XP
    const from = 50 * (lv - 1) * lv, to = 50 * lv * (lv + 1);
    return { list, got, total: list.length, xp, lv, from, to, pct: Math.round(100 * (xp - from) / (to - from)), streak: A.dCur | 0, wins: A.wins | 0, iq };
  }
  async function achvLoad() {
    if (!initData || S.achvBusy || (S.achv && Date.now() - S.achvAt < 60000)) return;
    S.achvBusy = true;
    try { const r = await api('pf_achv', { lang: S.lang }); S.achv = r.achv || {}; S.achvAt = Date.now(); } catch (e) { }
    S.achvBusy = false;
    if (S.screen === 'menu') { const h = document.getElementById('hub'); if (h) h.outerHTML = hubHTML(); const f = document.getElementById('fy'); if (f) f.innerHTML = forYouHTML(); }
    else if (S.screen === 'profile' || S.screen === 'ach') render();
  }
  function stageHTML(av, size) {
    return `<div class="stage ${size}" data-stage aria-hidden="true"><div class="st3d">
      <i class="st-glow"></i><i class="st-rays"></i>
      <i class="st-pod"><i class="st-side"></i><i class="st-top"></i><i class="st-ring"></i></i>
      <i class="st-shadow"></i>
      <img class="st-char" src="${avSrc(av)}" alt="">
      <i class="st-spk p1">✦</i><i class="st-spk p2">✦</i><i class="st-spk p3">✧</i>
    </div></div>`;
  }
  // tilt: Telegram's gyroscope where it is offered, else the browser's, plus dragging with a finger
  let tiltOn = false;
  function stageBind() {
    const els = [...document.querySelectorAll('[data-stage]')];
    if (!els.length) return;
    const set = (rx, ry) => els.forEach(el => { el.style.setProperty('--rx', rx.toFixed(1) + 'deg'); el.style.setProperty('--ry', ry.toFixed(1) + 'deg'); el.classList.add('live'); });
    els.forEach(el => {
      el.onpointermove = e => { const r = el.getBoundingClientRect(); set(-((e.clientY - r.top) / r.height - .5) * 18, ((e.clientX - r.left) / r.width - .5) * 26); };
      el.onpointerleave = () => els.forEach(x => x.classList.remove('live'));
    });
    if (tiltOn) return;
    tiltOn = true;
    const onTilt = (beta, gamma) => {
      const list = document.querySelectorAll('[data-stage]'); if (!list.length) return;
      const rx = Math.max(-12, Math.min(12, (beta - 45) * .35)), ry = Math.max(-18, Math.min(18, gamma * .6));
      list.forEach(el => { el.style.setProperty('--rx', (-rx).toFixed(1) + 'deg'); el.style.setProperty('--ry', ry.toFixed(1) + 'deg'); el.classList.add('live'); });
    };
    const DO = tg && tg.DeviceOrientation;
    if (DO && tg.isVersionAtLeast && tg.isVersionAtLeast('8.0')) {
      try { DO.start({ refresh_rate: 50 }); tg.onEvent('deviceOrientationChanged', () => onTilt((DO.beta || 0) * 180 / Math.PI, (DO.gamma || 0) * 180 / Math.PI)); } catch (e) { }
    } else window.addEventListener('deviceorientation', e => { if (e.beta != null) onTilt(e.beta, e.gamma || 0); });
  }
  // Home: my picture in a story ring, three counts and the level bar (the full stage is on the Profile tab).
  function hubHTML() {
    const pf = S.pf; if (!pf) return '';
    const A = achvState();
    const c = (act, v, k) => `<button class="mcnt" data-act="${act}"><b>${v}</b><small>${k}</small></button>`;
    return `<section class="mestrip" id="hub">
      <button class="mering" data-act="profile" aria-label="${t('pfTitle')}">${faceHTML(pf.avatar, 'lg')}</button>
      <button class="mexpt" data-act="profile"><b>${esc(pf.nick)}</b><span class="lvpill">${t('lvl', { n: A ? A.lv : '…' })}</span></button>
      <div class="mecnts">${c('daily', A ? A.streak : '–', t('hubStreak'))}${c('ach', A ? A.got + '/' + A.total : '–', t('hubBadges'))}${c('games', A ? A.wins : '–', t('hubWins'))}</div>
      <button class="mexp" data-act="profile"><small>${A ? A.xp + ' / ' + A.to + ' XP' : ''}</small><span class="xpbar gold"><i style="width:${A ? A.pct : 0}%"></i></span></button></section>`;
  }
  // the professional "achievements" entry: progress ring + next badge
  function achBtnHTML(A) {
    const next = A && A.list.filter(x => !x.done).sort((a, b) => b.cur / b.goal - a.cur / a.goal)[0];
    const pct = A ? Math.round(100 * A.got / A.total) : 0;
    return `<button class="achbtn" data-act="ach">
      <span class="achring" style="--p:${pct}"><b>${A ? A.got : '–'}</b><small>/${A ? A.total : '–'}</small></span>
      <span class="achtx"><b>${t('achTitle')}</b><small>${next ? t('achNext', { b: next.ic + ' ' + t('bd_' + next.id), c: next.cur, g: next.goal }) : A ? t('achAll') : '…'}</small></span>
      <span class="dgo">${ICON.go}</span></button>`;
  }
  function badgeHTML(b) {
    return `<li class="bdg t-${b.tier}${b.done ? ' done' : ''}"><span class="medal"><span class="mic">${b.ic}</span>${b.done ? '<i class="mok">✓</i>' : ''}</span>
      <b>${t('bd_' + b.id)}</b><small>${t('bdd_' + b.id, { g: b.goal })}</small>
      ${b.done ? `<span class="bdone">${t('achGot')}</span>` : `<span class="bprog"><i style="width:${Math.round(100 * b.cur / b.goal)}%"></i></span><span class="bnum">${b.cur} / ${b.goal}</span>`}</li>`;
  }
  function renderAch() {
    const A = achvState();
    if (!A) { app.innerHTML = `${top('🏅 ' + t('achTitle'))}<div class="loading">…</div>`; achvLoad(); return; }
    const L = A.list.slice().sort((a, b) => (b.done - a.done) || (b.cur / b.goal - a.cur / a.goal));
    app.innerHTML = `${top('🏅 ' + t('achTitle'))}
      <div class="achhead"><span class="achring big" style="--p:${Math.round(100 * A.got / A.total)}"><b>${A.got}</b><small>/${A.total}</small></span>
        <span class="achtx"><b>${t('lvl', { n: A.lv })} · ${A.xp} XP</b><span class="xpbar wide"><i style="width:${A.pct}%"></i></span><small>${t('xpNext', { n: A.to - A.xp })}</small></span></div>
      <ul class="bgrid">${L.map(badgeHTML).join('')}</ul>
      <p class="muted small">${t('achNote')}</p>`;
    if (!S.pfStats || Date.now() - S.pfStats.at > 60000) pfLoadStats();
  }
  function renderProfile() {
    if (!initData) { app.innerHTML = `${top(t('pfTitle'))}<div class="ckempty">${t('ckNeedTg')}</div>`; return; }
    if (!S.pf) {
      if (S.pfState === 'ok') { S.screen = 'onboard'; renderOnboard(); return; }
      app.innerHTML = `${top(t('pfTitle'))}${S.pfState === 'err' ? `<div class="ckempty">${t('pfOffline')}</div><div class="actions"><button class="btn primary" data-act="pfretry">${t('retry')}</button></div>` : '<div class="loading">…</div>'}`;
      if (S.pfState === 'idle') pfLoad().then(() => { if (S.screen === 'profile') render(); });
      return;
    }
    const A = achvState();
    const stat = (ic, v, k) => `<span class="pstat"><b>${ic} ${v}</b><small>${k}</small></span>`;
    const E = S.pfEdit || (S.pfEdit = { nick: S.pf.nick, av: S.pf.avatar });
    app.innerHTML = `${top(t('pfTitle')).replace('</h1>', '</h1>' + bellBtn())}
      <section class="pfhero">
        ${stageHTML(S.pfEditing ? E.av : S.pf.avatar, 'lg')}
        <b class="pfnick">${esc(S.pf.nick)}</b>
        <span class="lvrow center"><span class="lvpill">${t('lvl', { n: A ? A.lv : '…' })}</span><span class="xpbar"><i style="width:${A ? A.pct : 0}%"></i></span><small class="xpt">${A ? A.xp + ' / ' + A.to + ' XP' : ''}</small></span>
        <div class="pstats">${stat('🔥', A ? A.streak : '–', t('pfStreakShort'))}${stat('⚔️', A ? A.wins : '–', t('hubWins'))}${stat('🧠', A && A.iq ? A.iq : '–', t('pfBestIq'))}${stat('🏟️', S.achv ? S.achv.tPlayed | 0 : '–', t('pfTourneys'))}</div>
      </section>
      ${achBtnHTML(A)}
      ${frCardHTML()}
      <h2 class="sec">${t('pfResults')}</h2>
      ${pfRowsHTML()}
      ${S.pfEditing ? `<section class="pfedit"><h2 class="sec">${t('pfEdit')}</h2>
        <label class="obl" for="pfName">${t('obName')}</label>
        <input id="pfName" class="obin" maxlength="24" autocomplete="off" value="${esc(E.nick)}">
        <label class="obl">${t('obChar')}</label>
        ${avGrid('pfav', E.av)}
        <button class="btn primary wide" data-act="pfsave"${S.pfSaving ? ' disabled' : ''}>${t(S.pfSaving ? 'obSaving' : 'pfSave')}</button>
        <button class="btn ghost wide" data-act="pfeditx">${t('lvCancel')}</button></section>`
        : `<button class="btn wide pfeditbtn" data-act="pfedit">✏️ ${t('pfEditBtn')}</button>`}
      <button class="btn ghost wide pftour" data-act="tourreset">❓ ${t('tourReplay')}</button>`;
    stageBind();
    if (!S.pfStats || Date.now() - S.pfStats.at > 60000) pfLoadStats();
    achvLoad(); frLoad();
  }
  async function pfSave() {
    const E = S.pfEdit; if (!E || S.pfSaving) return;
    S.pfSaving = true; render();
    try {
      const r = await api('pf_set', { nick: E.nick.trim(), avatar: E.av, lang: S.lang });
      if (r.error) toast(t('pfErr_' + r.error) !== 'pfErr_' + r.error ? t('pfErr_' + r.error) : t('ckErrNet'));
      else { S.pf = r.profile; S.pfEdit = null; S.pfEditing = false; S.pfStats = null; S.ckBoard = null; S.csBoard = null; S.board = null; toast(t('pfSaved')); haptic('notificationOccurred', 'success'); }
    } catch (e) { toast(t('ckErrNet')); }
    S.pfSaving = false;
    if (S.screen === 'profile') render();
  }

  // Games: both board games in one place (bottom tab).
  function renderGames() {
    app.innerHTML = `${top(t('games'))}
      ${tnActive() ? `<button class="btn primary ckstart tnresume" data-act="tnroom">🏆 ${t('tnBack')}</button>` : ''}
      ${liveCardHTML()}
      <div class="glist">${gameCardHTML('ck')}${gameCardHTML('cs')}${gameCardHTML('xo')}</div>
      ${tnStepsHTML()}`;
    liveList();
  }

  function renderAbout() {
    app.innerHTML = `
      ${top(t('guide'))}
      <ol class="steps">${[1, 2, 3, 4, 5].map(i => `<li><b>${t('g' + i + 't')}</b><span>${t('g' + i)}</span></li>`).join('')}</ol>
      <div class="howto">
        ${navCard('c-full', 'intro', 'data-m="full"', 'full', t('full'), t('fullMeta'))}
      </div>
      <h2 class="sec">${t('aboutTitle')}</h2>
      <div class="prose">${['about1', 'about2', 'about3', 'about4', 'about5'].map(k => `<p>${t(k, { m: CONFIG.MIN_NORM_N })}</p>`).join('')}</div>
      <div class="actions"><button class="btn primary" data-act="menu">${t('menu')}</button></div>`;
  }

  /* ---------------- Guide ----------------
     The first time someone reaches a part of the app, the screen dims and a bubble points at the real
     buttons one by one (Next / Skip). Each part is shown once; Profile has a button to see them again.
     A step whose button isn't on screen (e.g. "Start now" for someone who didn't create the room) is left out. */
  const TOURS = {
    profile: [['#bnav [data-k="menu"]', 'profile1']],
    home: [['#stories .sthead', 'home1'], ['.hctl .srch', 'home2'], ['.fygrid', 'home3'], ['#bnav [data-k="test"]', 'home4'], ['#bnav [data-k="profile"]', 'home5']],
    games: [['.glist .gbtn.bot', 'games1'], ['.glist .gbtn.tn', 'games2'], ['.ghow', 'games3']],
    tn: [['.tncreate', 'tn1'], ['#tnopen', 'tn2']],
    pffr: [['.frcard', 'pf2'], ['.achbtn', 'pf3']],
    friends: [['.frtabs', 'fr1'], ['#frq', 'fr2'], ['.frp [data-act="fradd"]', 'fr3'], ['.frtabs [data-t="req"]', 'fr4'], ['.frhelp', 'fr5']],
    room: [['#tnstage', 'room1'], ['#tnroom [data-act="tnshare"]', 'room2'], ['#tnroom [data-act="tnstart"]', 'room3'], ['#tnchat .tc-bar', 'room4']]
  };
  const tourEl = sel => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return r.width > 4 && r.height > 4 ? el : null; };
  function tourWhich() {
    const sc = S.screen;
    if (sc === 'menu') return 'home';
    if (sc === 'games') return 'games';
    if (sc === 'profile') return S.pf ? (store.get('tour_profile', false) ? 'pffr' : 'profile') : null;
    if (sc === 'friends') return S.frTab === 'all' && S.frAll && !S.frAll.err ? 'friends' : null;   // on "Hamma", once the list is there
    if (sc === 'ck' && !S.ck && !S.ckConn && S.ckTab === 'tn' && initData) return 'tn';
    if (sc === 'cs' && !S.cs && !S.csConn && S.csTab === 'tn' && initData) return 'tn';
    if (sc === 'xo' && !S.xo && !S.xoLocal && S.xoTab === 'tn' && initData) return 'tn';
    if (sc === 'tn' && S.tn && S.tn.status === 'waiting' && !S.tn.paused) return 'room';
    return null;
  }
  let tourT = null;
  function tourHook(tries = 0) {
    clearTimeout(tourT);
    tourT = setTimeout(() => {
      if (S.tour || S.screen === 'onboard' || document.querySelector('.sheet-bg')) return;
      const n = tourWhich();
      if (!n) { if (S.screen === 'tn' && !S.tn && tries < 8) tourHook(tries + 1); return; }   // the room is still loading
      if (store.get('tour_' + n, false)) return;
      const steps = TOURS[n].filter(st => tourEl(st[0]));
      if (!steps.length) { if (tries < 8) tourHook(tries + 1); return; }
      tourStart(n, steps);
    }, tries ? 500 : 650);
  }
  function tourStart(n, steps) {
    S.tour = { n, steps, i: 0, screen: S.screen };
    const o = document.createElement('div');
    o.id = 'tour'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true');
    o.innerHTML = `<div class="tour-hole"></div><div class="tour-tip"><i class="tour-arr" aria-hidden="true"></i><b class="tour-t"></b><p class="tour-p"></p>
      <div class="tour-foot"><span class="tour-dots"></span><button class="tour-skip" type="button"></button><button class="tour-next btn primary" type="button"></button></div></div>`;
    document.body.appendChild(o);
    o.addEventListener('click', e => {
      if (e.target.closest('.tour-skip')) tourClose(true);
      else if (e.target.closest('.tour-next') || e.target.closest('.tour-hole')) { haptic('selectionChanged'); tourGo(S.tour.i + 1); }
    });
    window.addEventListener('resize', tourPlace);
    document.addEventListener('keydown', tourKey);
    tourGo(0);
  }
  const tourKey = e => { if (e.key === 'Escape' && S.tour) tourClose(true); };
  function tourGo(i) {
    const T = S.tour; if (!T) return;
    while (i < T.steps.length && !tourEl(T.steps[i][0])) i++;   // its button went away meanwhile
    if (i >= T.steps.length) { tourClose(true); return; }
    T.i = i;
    const [sel, k] = T.steps[i], el = tourEl(sel), o = document.getElementById('tour');
    if (getComputedStyle(el).position !== 'fixed' && !el.closest('#bnav,#tnchat')) el.scrollIntoView({ block: 'center' });
    o.querySelector('.tour-t').textContent = t('tu_' + k + 't');
    o.querySelector('.tour-p').textContent = t('tu_' + k);
    o.querySelector('.tour-dots').textContent = T.steps.length > 1 ? (i + 1) + ' / ' + T.steps.length : '';
    const last = i === T.steps.length - 1;
    o.querySelector('.tour-next').textContent = t(last ? 'tourDone' : 'tourNext');
    const sk = o.querySelector('.tour-skip'); sk.textContent = t('tourSkip'); sk.hidden = last;
    requestAnimationFrame(tourPlace);
  }
  function tourPlace() {
    const T = S.tour, o = document.getElementById('tour'); if (!T || !o) return;
    const [sel, , withNext] = T.steps[T.i], el = tourEl(sel); if (!el) return;
    let r = el.getBoundingClientRect();
    const nx = withNext && el.nextElementSibling;
    if (nx) { const q = nx.getBoundingClientRect(); r = { left: Math.min(r.left, q.left), top: r.top, right: Math.max(r.right, q.right), bottom: q.bottom }; }
    const vw = window.innerWidth, vh = window.innerHeight, pad = 6;
    const hole = { x: Math.max(4, r.left - pad), y: Math.max(4, r.top - pad) };
    hole.w = Math.min(vw - 4, r.right + pad) - hole.x; hole.h = Math.min(vh - 4, r.bottom + pad) - hole.y;
    Object.assign(o.querySelector('.tour-hole').style, { left: hole.x + 'px', top: hole.y + 'px', width: hole.w + 'px', height: hole.h + 'px' });
    const tip = o.querySelector('.tour-tip'), tw = tip.offsetWidth, th = tip.offsetHeight;
    const below = vh - (hole.y + hole.h) >= th + 18 || hole.y < th + 18;
    let top = below ? hole.y + hole.h + 12 : hole.y - th - 12;
    top = Math.max(8, Math.min(vh - th - 8, top));
    const cx = hole.x + hole.w / 2, left = Math.max(12, Math.min(vw - tw - 12, cx - tw / 2));
    tip.style.top = top + 'px'; tip.style.left = left + 'px';
    tip.classList.toggle('below', below); tip.classList.toggle('above', !below);
    tip.querySelector('.tour-arr').style.left = Math.max(14, Math.min(tw - 30, cx - left - 8)) + 'px';
  }
  // seen = true: finished or skipped, don't show this part again. false: the screen changed under it, show it next time.
  function tourClose(seen) {
    const T = S.tour; if (!T) return;
    if (seen) { store.set('tour_' + T.n, true); if (T.n === 'home') store.set('tour_mgh', true); }   // the home guide already shows the games strip
    S.tour = null; clearTimeout(tourT);
    const o = document.getElementById('tour'); if (o) o.remove();
    window.removeEventListener('resize', tourPlace);
    document.removeEventListener('keydown', tourKey);
  }
  function tourReset() { Object.keys(TOURS).forEach(n => store.set('tour_' + n, false)); }

  function render() {
    if (S.tour && S.tour.screen !== S.screen) tourClose(false);
    if (tg && tg.BackButton) { if (S.screen === 'menu' || S.screen === 'onboard') tg.BackButton.hide(); else tg.BackButton.show(); }
    if (S.screen !== 'mg') mgStop();
    ({ mg: renderMG, onboard: renderOnboard, profile: renderProfile, menu: renderMenu, tests: renderTests, people: renderPeople, pview: renderPView, ach: renderAch, friends: renderFriends, inbox: renderInbox, mic: renderMic, daily: renderDaily, live: renderLive, lwatch: renderLiveWatch, intro: renderIntro, test: renderTest, result: renderResult, review: renderReview, about: renderAbout, board: renderBoard, ck: renderCk, drill: renderDrill, cs: renderCs, xo: renderXo, games: renderGames, tn: renderTn, watch: renderWatch })[S.screen]();
    bottomNav();
    chatRender();
    voiceSync();
    if (initData && CR_SCREENS.includes(S.screen) && !S.cr) crLoad();
    crAfterGames();
    window.scrollTo(0, 0);
    tourHook();
  }

  /* ---------------- Flow ---------------- */
  function go(screen) {
    S.screen = screen;
    clearInterval(S.boardTimer); S.boardTimer = null;
    if (screen === 'board') { loadBoard(); S.boardTimer = setInterval(() => { if (!document.hidden) loadBoard(); }, 30000); }
    render();
  }

  // Start limit (50 per mode per 5 hours): ask the server when the next start frees up.
  async function limitTime(mode) {
    try {
      const b = await api('board', { mode });
      const at = b && b.limit && b.limit.retry_at ? new Date(b.limit.retry_at) : null;
      if (!at || isNaN(at)) return '';
      const hm = at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
      return at.toDateString() === new Date().toDateString() ? hm : hm + ' (' + t('tmrw') + ')';
    } catch (e) { return ''; }
  }
  const limitMsg = quiz => t(quiz ? 'limitBaseQuiz' : 'limitBase') + ' ' + (S.limitT ? t('limitAt', { t: S.limitT }) : t('limitLater'));

  /* ---------------- Live: people online now, in-app duels, 🤖 bot matches to watch ----------------
     While the app is open it pings the server every 10 s (every 3-4 s on the live screens or while waiting for an
     answer). A challenge shows up on the other phone as a pop-up (Accept / Decline); nothing goes to the bot chat.
     The bot matches are real games played on the server between two 🤖 bots; anyone can watch them. */
  const LIVE_GAMES = ['ck', 'cs', 'xo'];
  const lvIcon = g => g === 'cs' ? '♞' : g === 'xo' ? '⭕' : '♟';
  const LV_ERR = { offline: 'lvErrOffline', target_busy: 'lvErrTBusy', declined_recent: 'lvErrDeclined', rate: 'lvErrRate', in_tourney: 'lvErrTourney', busy: 'lvErrBusy', opp_busy: 'lvErrOppBusy', gone: 'lvErrGone', opp_no_games: 'lvErrOppNoGames' };
  // challenges this phone already dealt with (kept across a reload, so an answered one isn't shown again)
  const lvDone = id => (store.get('lvDone', []) || []).includes(id);
  const lvDoneAdd = id => { const a = (store.get('lvDone', []) || []).filter(x => x !== id); a.push(id); store.set('lvDone', a.slice(-30)); };
  /* How often the app asks the server "anything new for me?". Every call counts against the server's monthly
     allowance, so the app asks less when nobody is touching it, while a game is on (challenges can't be taken
     then) and not at all while it is minimised. Waiting for an answer to my own challenge stays fast. */
  let lvTimer = null;
  const IDLE_MS = 120000;                       // no touch, key or scroll this long = nobody is looking closely
  let lastTouch = Date.now();
  const isIdle = () => Date.now() - lastTouch > IDLE_MS;
  const GAME_SCREENS = ['ck', 'cs', 'xo', 'tn', 'watch', 'test', 'dtest'];
  ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(ev => addEventListener(ev, () => {
    const woke = isIdle(); lastTouch = Date.now();
    if (woke && initData && Date.now() - (S.pingAt || 0) > 15000) liveTick();   // back from idle: catch up now
  }, { passive: true, capture: true }));
  // a challenge to me waits 40 s, so even the slowest pace leaves time to answer it
  function liveDelay() {
    if (S.liveOut) return 2500;                 // my challenge is waiting for an answer
    if (S.screen === 'live' || S.screen === 'lwatch') return isIdle() ? 15000 : 5000;
    if (playingNow()) return 30000;             // in a game or a test: a challenge can't be taken anyway
    return isIdle() ? 20000 : 15000;
  }
  function playingNow() {
    const G = S.screen === 'ck' ? S.ck : S.screen === 'cs' ? S.cs : S.screen === 'xo' ? S.xo : null;
    return (G ? !G.over : false) || GAME_SCREENS.includes(S.screen) && !['ck', 'cs', 'xo'].includes(S.screen);
  }
  function liveSchedule(ms) { clearTimeout(lvTimer); lvTimer = setTimeout(liveTick, ms); }
  // the link this visit was opened with, for "where do players come from" (a game or tournament id is left out)
  function srcOf(sp) {
    const v = String(sp || '').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 40);
    if (!v) return 'direct';
    if (/^(r|c)_[a-z0-9_]+$/.test(v)) return v;
    return v.split('_')[0] === 'go' ? v : v.split('_')[0];
  }
  async function liveTick() {
    if (!initData) return;
    if (document.visibilityState === 'hidden') { liveSchedule(10000); return; }
    if (S.pingBusy) { S.pingAgain = true; return; }   // one is on its way: another follows it (the screen may have changed)
    clearTimeout(lvTimer); lvTimer = null; S.pingAgain = false;
    const home = S.screen === 'menu', withList = S.screen === 'live', src = S.srcSent ? undefined : srcOf(startParam());
    S.pingBusy = true;
    try {
      const r = await api('live_ping', { lang: S.lang, home: home || undefined, list: withList || undefined, src });
      S.pingAt = Date.now(); if (src) S.srcSent = true;
      liveIncoming(r.incoming);
      if (typeof r.unread === 'number') bellUpdate(r.unread);
      liveOutgoing(r.outgoing);
      if (r.home) homeApply(r.home);
      if (r.list) liveApply(r.list);
    } catch (e) { }
    S.pingBusy = false;
    if (S.pingAgain) { S.pingAgain = false; liveSchedule(0); }
    else if (!lvTimer) liveSchedule(liveDelay());
  }
  // the home screen's players row and online count arrive with the regular check
  function homeApply(h) {
    if (h.people && Array.isArray(h.people.list)) S.ppl = { at: Date.now(), list: h.people.list };
    if (h.live && Array.isArray(h.live.online)) { S.live = { n: h.live.n | 0, online: h.live.online, shows: S.live ? S.live.shows : [] }; S.liveAt = Date.now(); S.lvErr = false; }
    if (S.screen === 'menu') { storiesRefresh(); const f = document.getElementById('fy'); if (f) f.innerHTML = forYouHTML(); }
  }
  // home opened: fresh enough data is kept, otherwise the next check comes now (one call brings everything)
  function homeFresh() {
    if (!initData) return;
    if (!S.ppl || !S.liveAt || Date.now() - S.liveAt > 20000) liveTick();
  }
  async function liveList() {
    if (!initData || S.lvListBusy) return;
    S.lvListBusy = true;
    try { liveApply(await api('live_list', { lang: S.lang })); }
    catch (e) { S.lvErr = true; S.lvListBusy = false; if (S.screen === 'live') liveRefresh(); }
    S.lvListBusy = false;
  }
  // a Live list from live_list, or from the regular check on the Live screen
  function liveApply(r) {
    if (!r) return;
    S.live = { n: r.n | 0, online: Array.isArray(r.online) ? r.online : [], shows: Array.isArray(r.shows) ? r.shows : [] }; S.lvErr = false; S.liveAt = Date.now();
    for (const v of S.live.shows) {
      S.lvNames[v.id] = { w: v.w, b: v.b };
      const W = S.wg[v.id];
      if (!W || v.version >= W.v.version) S.wg[v.id] = { v, at: Date.now() };
    }
    if (S.screen === 'live') liveRefresh();
    else if (S.screen === 'games') { const el = document.getElementById('lvcard'); if (el) el.outerHTML = liveCardHTML(); }
    else if (S.screen === 'menu') { storiesRefresh(); const f = document.getElementById('fy'); if (f) f.innerHTML = forYouHTML(); }
    document.querySelectorAll('[data-lvn]').forEach(el => { el.textContent = liveSubText(); });
  }
  const liveSubText = () => (!S.live && initData && !S.lvListBusy && setTimeout(liveList, 0), 0) || S.live ? (S.live.n ? t('gmLiveN', { n: S.live.n }) : t('gmLiveBots')) : t('gmLiveSub');
  function liveCardHTML() {
    const L = S.live, n = L ? L.n : null;
    const sub = !initData ? t('lvCardSub') : n === null ? t('lvCardSub') : n ? t('lvCardN', { n }) : t('lvCardNone');
    const avs = L && L.online.length ? `<span class="lvavs" aria-hidden="true">${L.online.slice(0, 3).map(p => `<img src="${avSrc(p.avatar)}" alt="">`).join('')}</span>` : '';
    return `<button class="lvcard" id="lvcard" data-act="live"><span class="lvdot" aria-hidden="true"></span><span class="tx"><b>${t('lvTitle')}</b><small>${sub}</small></span>${avs}<span class="dgo">${ICON.go}</span></button>`;
  }
  function livePeopleHTML() {
    const L = S.live;
    if (!L) return `<div class="loading">${S.lvErr ? t('serverErr') : '…'}</div>`;
    if (!L.online.length) return `<div class="lvempty"><span aria-hidden="true">🌙</span><b>${t('lvNobody')}</b><small>${t('lvNobodySub')}</small><button class="btn" data-act="lvinvite">📨 ${t('lvInvite')}</button></div>`;
    const O = S.liveOut;
    return `<ul class="lvlist">${L.online.map(p => {
      const waiting = O && O.to === p.id;
      const btn = p.busy ? '' : `<button class="btn lvch" data-act="lvpick" data-p="${esc(p.id)}" data-n="${esc(p.name || '—')}" ${O ? 'disabled' : ''}>${waiting ? '⏳' : '⚔️'} ${t('lvChallenge')}</button>`;
      return `<li class="lvp${p.busy ? ' busy' : ''}"><img class="lvav" src="${avSrc(p.avatar)}" alt=""><span class="lvname"><b>${esc(p.name || '—')}</b><small><i class="lvst" aria-hidden="true"></i>${p.busy ? t('lvPlaying') : t('lvFree')}</small></span>${btn}</li>`;
    }).join('')}</ul>`;
  }
  function liveShowsHTML() {
    const L = S.live;
    if (!L) return '';
    if ((L.shows || []).some(x => x.game === 'cs')) csSprite();
    const shows = (L.shows || []).slice().sort((a, b) => (b.game === S.lvGame) - (a.game === S.lvGame));
    return `<div class="wgrid lvgrid">${shows.map(x => `<button class="wcard lvshow" type="button" data-act="lvwatch" data-g="${esc(x.id)}">
      <span class="lvtag">${lvIcon(x.game)} ${t(x.game)}</span>
      <div class="ckb wmini${x.game === 'cs' ? ' csb' : x.game === 'xo' ? ' xob' : ''}" data-wm="${esc(x.id)}">${wBoardHTML(x.id)}</div>
      <span class="wnames"><span>${esc(x.w)}</span><span>${esc(x.b)}</span></span>
      ${x.status === 'over' ? `<small class="lvover">${t('lvOver')}</small>` : `<small class="lvlive">● ${t('lvLiveNow')}</small>`}</button>`).join('')}</div>`;
  }
  function renderLive() {
    if (!initData) {
      app.innerHTML = `${top(t('lvTitle'))}<div class="loading">${t('lvNeedTg')}</div><div class="actions"><button class="btn" data-act="games">${t('games')}</button></div>`;
      return;
    }
    app.innerHTML = `${top(S.lvGame ? t('lvTitle') + ' · ' + t(S.lvGame) : t('lvTitle'))}
      <p class="lead lvlead">${t(S.lvGame ? 'lvLeadG' : 'lvLead', { g: S.lvGame ? lvIcon(S.lvGame) + ' ' + t(S.lvGame) : '' })}</p>
      ${gamesLeftHTML()}
      <h2 class="sec">🟢 ${t('lvOnline')} <span class="muted small" id="lvn">${S.live ? '· ' + S.live.n : ''}</span></h2>
      <div id="lvpeople">${livePeopleHTML()}</div>
      <h2 class="sec">🤖 ${t('lvBots')}</h2>
      <p class="muted small lvbotsub">${t('lvBotsSub')}</p>
      <div id="lvshows">${liveShowsHTML()}</div>`;
    if (!S.live) liveList();
    crLoad();
  }
  // Updates the lists without redrawing the screen (no jump while scrolling).
  function liveRefresh() {
    if (S.screen !== 'live') return;
    const a = document.getElementById('lvpeople'), b = document.getElementById('lvshows'), n = document.getElementById('lvn');
    if (!a || !b) { renderLive(); return; }
    a.innerHTML = livePeopleHTML(); b.innerHTML = liveShowsHTML();
    if (n) n.textContent = S.live ? '· ' + S.live.n : '';
  }
  function liveOpen() {
    if (S.lvGame === undefined) S.lvGame = null;
    // a finished duel (not a tournament game) is put away when going back to the live list
    for (const k of ['ck', 'cs', 'xo']) if (S[k] && S[k].online && S[k].over && !S[k].tourney) S[k] = null;
    go('live'); liveTick();
  }
  function sheetOpen(cls, html) {
    const bg = document.createElement('div');
    bg.className = 'sheet-bg ' + cls;
    bg.innerHTML = html;
    document.body.appendChild(bg);
    requestAnimationFrame(() => bg.classList.add('open'));
    return bg;
  }
  function sheetClose(sel) { document.querySelectorAll(sel).forEach(bg => { bg.classList.remove('open'); setTimeout(() => bg.remove(), 250); }); }
  // Choose the game for a challenge.
  function livePick(pid, name) {
    if (S.liveOut || document.querySelector('.sheet-bg.lvpicksh')) return;
    if (S.lvGame) { liveChallenge(pid, name, S.lvGame); return; }
    const bg = sheetOpen('lvpicksh', `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="lvT"><div class="bell" aria-hidden="true">⚔️</div><h2 id="lvT"></h2><p>${t('lvPickSub')}</p>
      <div class="lvgames">${LIVE_GAMES.map(g => `<button class="btn lvg g-${g}" data-g="${g}"><span aria-hidden="true">${lvIcon(g)}</span>${t(g)}</button>`).join('')}</div>
      <button class="btn wide ghost" data-x>${t('lvCancel')}</button></div>`);
    bg.querySelector('h2').textContent = t('lvPickT', { n: name });
    bg.addEventListener('click', e => {
      const g = e.target.closest('[data-g]');
      if (g) { sheetClose('.lvpicksh'); liveChallenge(pid, name, g.dataset.g); return; }
      if (e.target.closest('[data-x]') || e.target === bg) sheetClose('.lvpicksh');
    });
  }
  // true when a game with a person may start; otherwise the window with the ad and the invite opens
  async function gamesLeftForPeople() {
    if (!gamesOut()) return true;
    await crLoad(true);   // a new day, or a friend who just joined, may have opened more games
    if (!gamesOut()) return true;
    crGames(); return false;
  }
  async function liveChallenge(pid, name, game) {
    if (!(await gamesLeftForPeople())) return;
    try {
      const r = await api('live_challenge', { to: pid, game, lang: S.lang });
      S.liveOut = { id: r.id, to: pid, name: r.name || name, game, until: Date.now() + (r.left || 40) * 1000 };
      haptic('impactOccurred', 'light');
      liveWaitSheet(); liveRefresh(); liveSchedule(2500);
    } catch (e) {
      if (e.code === 'no_games') { await crLoad(true); crGames(); return; }
      toast(t(LV_ERR[e.code] || 'serverErr'));
    }
  }
  // Waiting for the other player's answer.
  function liveWaitSheet() {
    sheetClose('.lvwait');
    const O = S.liveOut; if (!O) return;
    const bg = sheetOpen('lvwait', `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="lvW"><div class="lvring" aria-hidden="true"><span>${lvIcon(O.game)}</span></div><h2 id="lvW"></h2><p class="lvsec"></p><button class="btn wide ghost" data-x>${t('lvCancelCh')}</button></div>`);
    bg.querySelector('h2').textContent = t('lvWaitT', { n: O.name });
    const upd = () => { const p = bg.querySelector('.lvsec'); if (p) p.textContent = t('lvWaitS', { s: Math.max(0, Math.ceil((O.until - Date.now()) / 1000)), g: t(O.game) }); };
    upd(); clearInterval(O.tick); O.tick = setInterval(upd, 500);
    bg.addEventListener('click', e => { if (e.target.closest('[data-x]')) liveCancel(); });
  }
  function liveWaitEnd() { const O = S.liveOut; if (O) { clearInterval(O.tick); lvDoneAdd(O.id); } S.liveOut = null; sheetClose('.lvwait'); }
  async function liveCancel() {
    const O = S.liveOut; if (!O) return;
    liveWaitEnd(); liveRefresh();
    try {
      const r = await api('live_cancel', { id: O.id });
      // answered at the same moment: the game is on
      if (r.duel && r.duel.status === 'accepted' && r.duel.gameId) liveOpenGame(r.duel.game, r.duel.gameId);
    } catch (e) { }
  }
  function liveOutgoing(o) {
    if (!o) return;
    let O = S.liveOut;
    // the app was reopened while a challenge of mine was still waiting: show it again
    if (!O && o.status === 'pending' && !lvDone(o.id)) { S.liveOut = O = { id: o.id, to: null, name: o.name, game: o.game, until: Date.now() + o.left * 1000 }; liveWaitSheet(); }
    if (!O && o.status === 'accepted' && o.gameId && !lvDone(o.id)) { lvDoneAdd(o.id); liveOpenGame(o.game, o.gameId); return; }
    if (!O || o.id !== O.id) return;
    if (o.status === 'pending') { O.until = Date.now() + o.left * 1000; return; }
    if (o.status === 'accepted' && !o.gameId) return;   // the game is being made
    liveWaitEnd();
    if (o.status === 'accepted') liveOpenGame(o.game, o.gameId);
    else { toast(t(o.status === 'declined' ? 'lvDeclined' : o.status === 'expired' ? 'lvExpired' : o.status === 'failed' ? 'lvFailed' : 'lvCancelled', { n: O.name || '—' })); haptic('notificationOccurred', 'warning'); }
    liveRefresh();
  }
  async function liveOpenGame(kind, id) {
    if (S.screen === 'test') { toast(t('lvStartedAway')); return; }
    try {
      const r = await ckApi(kind + '_state', { id, v: -1 });
      if (r.game) duelOpen(r.game); else toast(t('ckErrNet'));
    } catch (e) { toast(t('ckErrNet')); }
  }
  function duelOpen(v) {
    sheetClose('.sheet-bg');
    haptic('notificationOccurred', 'success'); SFX.play('ding');
    setTimeout(() => crLoad(true), 800);   // this game counts for today
    if (v.game === 'xo') { S.xo = xoFromServer(v); S.xoLocal = null; S.screen = 'xo'; render(); }
    else if (v.game === 'cs') { S.cs = csFromServer(v); S.screen = 'cs'; csConn('ok', v.opp && v.opp.name); }
    else { S.ck = ckFromServer(v); S.screen = 'ck'; ckConn('ok', v.opp && v.opp.name); }
  }
  // Someone challenges me: a pop-up over whatever is on screen (not over a test).
  function liveIncoming(i) {
    const I = S.liveIn;
    if (I && (!i || i.id !== I.id)) liveInEnd();          // withdrawn or expired
    if (!i || lvDone(i.id) || S.screen === 'test' || S.screen === 'onboard') return;
    if (S.liveIn) { S.liveIn.until = Date.now() + i.left * 1000; return; }
    S.liveIn = { ...i, until: Date.now() + i.left * 1000 };
    const bg = sheetOpen('lvin', `<div class="sheet" role="alertdialog" aria-modal="true" aria-labelledby="lvI"><img class="lvinav" src="${avSrc(i.avatar)}" alt=""><h2 id="lvI"></h2><p class="lvsec"></p>
      <div class="lvans"><button class="btn primary" data-a="1">✅ ${t('lvAccept')}</button><button class="btn ghost" data-a="0">${t('lvDecline')}</button></div></div>`);
    // game 'tnck' / 'tncs' / 'tnxo' = an invite into the sender's tournament waiting room
    const tnk = String(i.game).startsWith('tn') ? i.game.slice(2) : null;
    bg.querySelector('h2').textContent = t(tnk ? 'tnInT' : 'lvInT', { n: i.name || '—', g: lvIcon(tnk || i.game) + ' ' + t(tnk || i.game) });
    const upd = () => {
      const L = S.liveIn; if (!L) return;
      const s = Math.max(0, Math.ceil((L.until - Date.now()) / 1000)), p = bg.querySelector('.lvsec');
      if (p) p.textContent = t('lvInS', { s });
      if (s <= 0) liveInEnd();
    };
    upd(); S.liveIn.tick = setInterval(upd, 500);
    haptic('notificationOccurred', 'warning'); SFX.play('ding');
    bg.addEventListener('click', e => { const a = e.target.closest('[data-a]'); if (a) liveAnswer(a.dataset.a === '1'); });
  }
  function liveInEnd() { const I = S.liveIn; if (I) clearInterval(I.tick); S.liveIn = null; sheetClose('.lvin'); }
  async function liveAnswer(accept) {
    const I = S.liveIn; if (!I) return;
    lvDoneAdd(I.id); liveInEnd();
    const game = !String(I.game).startsWith('tn');
    // no games left: the invitation is left to run out while the window offers more
    if (accept && game && !(await gamesLeftForPeople())) return;
    try {
      const r = await api('live_answer', { id: I.id, accept, lang: S.lang });
      if (accept && r.game) duelOpen(r.game);
      else if (accept && r.tn && r.tn.tourney) { sheetClose('.sheet-bg'); tnEnter(r.tid, r.tn); setTimeout(() => crLoad(true), 800); }
      else if (accept && r.error) tnErr(r.error);
    } catch (e) {
      if (!accept) return;
      if (!game) { tnErr(e.code || 'net'); return; }
      toast(t(LV_ERR[e.code] || 'serverErr'));
      await crLoad(true); if (gamesOut()) crGames();   // used up on another phone
    }
  }
  // Watching one bot match.
  function liveWatchBoxHTML() {
    const id = S.lvWatch, W = S.wg[id], v = W.v, n = S.lvNames[id] || { w: '🤖', b: '🤖' }, over = v.status === 'over';
    const mark = side => v.game === 'xo' ? `<span class="wmk">${xoMark(side)}</span>` : `<i class="ckdot ${side === 1 ? 'w' : 'b'}"></i>`;
    const row = side => `<div class="wpl${!over && v.turn === side ? ' on' : ''}">${mark(side)}<b>${esc(side === 1 ? n.w : n.b)}</b>${!over && v.turn === side ? `<span class="wclock">${t('lvThinking')}</span>` : ''}</div>`;
    const sc = v.game === 'xo' && v.board && v.board.sc ? `<div class="xoscore"><span>${t(Math.min(v.board.round || 1, 4) >= 4 ? 'xoSudden' : 'xoRound', { r: Math.min(v.board.round || 1, 4) })}</span><b>X ${v.board.sc[0]} : ${v.board.sc[1]} O</b></div>` : '';
    const res = !over ? '' : v.result === 1 ? t('tnWWon', { n: esc(n.w) }) : v.result === -1 ? t('tnWWon', { n: esc(n.b) }) : t('tnWDraw');
    return `${row(-1)}${sc}<div class="ckwrap"><div class="ckb wbig${v.game === 'cs' ? ' csb' : v.game === 'xo' ? ' xob' : ''}">${wBoardHTML(id)}</div></div>${row(1)}
      ${over ? `<div class="ckend"><b>${res}</b><span>${t('lvNextSoon')}</span></div>` : ''}`;
  }
  function renderLiveWatch() {
    const W = S.wg[S.lvWatch];
    if (!W) { go('live'); return; }
    if (W.v.game === 'cs') csSprite();
    app.innerHTML = `${top('👁 ' + t('lvWatchT'))}<div id="wbox">${liveWatchBoxHTML()}</div>
      <p class="muted small">${t('lvWatchNote')}</p>
      <div class="ckact"><button class="btn primary" data-act="live">🟢 ${t('lvBack')}</button></div>`;
    liveWatchLoop(S.lvWatch);
  }
  async function liveWatchLoop(id) {
    if (S.lvPolling === id) return;
    S.lvPolling = id;
    let fails = 0;
    const here = () => S.screen === 'lwatch' && S.lvWatch === id;
    let at = 0;
    while (here()) {
      await spectateGap(at); at = Date.now();
      if (!here()) break;
      const W = S.wg[id];
      if (W.v.status === 'over') break;
      try {
        const r = await ckApi(W.v.game + '_state', { id, v: W.v.version }, WAIT_MS);
        if (!r.game) break;
        fails = 0;
        if (r.game.version !== W.v.version) {
          S.wg[id] = { v: r.game, at: Date.now() };
          if (here()) { const box = document.getElementById('wbox'); if (box) box.innerHTML = liveWatchBoxHTML(); SFX.play('move'); }
        }
      } catch (e) { if (++fails > 3) break; await new Promise(x => setTimeout(x, 2000 * fails)); }
    }
    if (S.lvPolling === id) S.lvPolling = null;
    // the match is over: after a moment the next one of the same game is shown
    if (here() && S.wg[id] && S.wg[id].v.status === 'over') setTimeout(async () => {
      if (!here()) return;
      S.live = null; await liveList();
      const nx = S.live && (S.live.shows || []).find(x => x.game === S.wg[id].v.game && x.status === 'active');
      if (here() && nx) { S.lvWatch = nx.id; renderLiveWatch(); }
    }, 16000);
  }
  function liveInvite() {
    const link = CONFIG.APP_LINK, text = t('lvInviteText');
    const url = 'https://t.me/share/url?url=' + encodeURIComponent(link) + '&text=' + encodeURIComponent(text);
    if (tg && tg.openTelegramLink) tg.openTelegramLink(url); else window.open(url, '_blank');
  }

  /* ---------------- Voice in 1-on-1 games ----------------
     In a game against a person (duel or tournament game) each player can switch their microphone on and the
     opponent's sound on or off. The two phones connect directly (WebRTC). The server only passes the set-up
     messages between the two players of that game; no sound goes through it. The mic is off until the player
     taps it, and the voice ends when the game ends or the player leaves the game screen.
     White makes the offer, black answers; each offer carries a session id so a stale answer is ignored. */
  const VOICE_ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
  const V = { gid: null, side: 0, since: 0, pc: null, sid: null, stream: null, mic: false, oppMic: false, mute: false,
    state: 'idle', tries: 0, busy: false, needTap: false, startedAt: 0, hinted: false };
  const vGame = () => {
    const G = S.screen === 'ck' ? S.ck : S.screen === 'cs' ? S.cs : S.screen === 'xo' ? S.xo : null;
    return G && G.online && !G.over && G.status === 'active' && !G.bot && G.opp && initData ? G : null;
  };
  const vRid = () => Math.random().toString(36).slice(2, 10).padEnd(8, '0');
  // a sleep the mic button can cut short (V.wake)
  const vSleep = ms => new Promise(x => { const tm = setTimeout(() => { V.wake = null; x(); }, ms); V.wake = () => { clearTimeout(tm); V.wake = null; x(); }; });
  function vAudio() {
    let a = document.getElementById('vaudio');
    if (!a) { a = document.createElement('audio'); a.id = 'vaudio'; a.autoplay = true; a.setAttribute('playsinline', ''); document.body.appendChild(a); }
    return a;
  }
  function vPlay() {
    const a = document.getElementById('vaudio');
    if (!a || !a.srcObject) return;
    a.muted = V.mute;
    const p = a.play();
    if (p && p.then) p.then(() => { if (V.needTap) { V.needTap = false; vbarUpdate(); } }).catch(() => { if (!V.needTap) { V.needTap = true; vbarUpdate(); } });
  }
  function vbarHTML() {
    const link = V.state === 'on' ? t('vcLinked') : V.state === 'connecting' ? t('vcLinking') : V.state === 'fail' ? t('vcFail') : '';
    return `<button class="vbtn mic${V.mic ? ' on' : ''}" data-act="vmic" aria-pressed="${V.mic}" aria-label="${t(V.mic ? 'vcMicOn' : 'vcMicOff')}"><span class="vic" aria-hidden="true">🎙</span><span>${t(V.mic ? 'vcMicOn' : 'vcMicOff')}</span></button>
      <button class="vbtn spk${V.mute ? '' : ' on'}" data-act="vmute" aria-pressed="${!V.mute}" aria-label="${t(V.mute ? 'vcSpkOff' : 'vcSpkOn')}"><span class="vic" aria-hidden="true">${V.mute ? '🔇' : '🔊'}</span><span>${t(V.mute ? 'vcSpkOff' : 'vcSpkOn')}</span></button>
      <span class="vinfo"><span><i class="vdot${V.oppMic ? ' on' : ''}" aria-hidden="true"></i>${t(V.oppMic ? 'vcOppOn' : 'vcOppOff')}</span>${link ? `<small class="vst ${V.state}">${link}</small>` : ''}</span>
      ${V.needTap ? `<button class="vbtn tap" data-act="vplay">🔊 ${t('vcTapToHear')}</button>` : ''}`;
  }
  function vbarUpdate() {
    let el = document.getElementById('vbar');
    const show = !!V.gid;
    document.body.classList.toggle('has-voice', show);
    if (!show) { if (el) el.remove(); return; }
    if (!el) {
      el = document.createElement('div'); el.id = 'vbar'; el.setAttribute('role', 'group'); el.setAttribute('aria-label', t('vcTitle'));
      // the bar sits outside #app (it survives the game screen redrawing), so it has its own click handler
      el.addEventListener('click', e => {
        const b = e.target.closest('[data-act]'); if (!b) return;
        if (b.dataset.act === 'vmic') vMicToggle(); else if (b.dataset.act === 'vmute') vMuteToggle(); else if (b.dataset.act === 'vplay') vPlay();
      });
      document.body.appendChild(el);
    }
    el.innerHTML = vbarHTML();
  }
  // Called after every render: starts voice for the game on screen, stops it when there is none.
  function voiceSync() {
    const G = vGame();
    if (!G) { if (V.gid) voiceStop(); return; }
    if (V.gid !== G.id) { voiceStop(); V.gid = G.id; vbarUpdate(); vLoop(G.id); }
    else vbarUpdate();
  }
  function vStopStream() { if (V.stream) { V.stream.getTracks().forEach(x => x.stop()); V.stream = null; } }
  function vClosePc() { if (V.pc) { try { V.pc.close(); } catch (e) { } V.pc = null; } }
  function voiceStop() {
    const gid = V.gid;
    if (gid) {
      if (V.pc) api('voice_send', { id: gid, kind: 'bye', sid: V.sid || '' }).catch(() => { });
      if (V.mic) api('voice_send', { id: gid, kind: 'mic', on: false }).catch(() => { });
    }
    vClosePc(); vStopStream();
    const a = document.getElementById('vaudio'); if (a) a.srcObject = null;
    Object.assign(V, { gid: null, side: 0, since: 0, sid: null, mic: false, oppMic: false, state: 'idle', tries: 0, busy: false, needTap: false });
    vbarUpdate();
  }
  function vGathered(pc) {
    return new Promise(done => {
      if (pc.iceGatheringState === 'complete') return done();
      const t0 = setTimeout(done, 2500);
      pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t0); done(); } });
    });
  }
  function vNewPc() {
    const pc = new RTCPeerConnection({ iceServers: VOICE_ICE });
    V.pc = pc;
    pc.ontrack = e => { const a = vAudio(); a.srcObject = (e.streams && e.streams[0]) || new MediaStream([e.track]); vPlay(); };
    const onState = () => {
      if (V.pc !== pc) return;
      const s = pc.connectionState || pc.iceConnectionState;
      if (s === 'connected' || s === 'completed') { if (V.state !== 'on') { V.state = 'on'; V.tries = 0; vPlay(); } }
      else if (s === 'failed') {
        V.state = 'fail';
        if (V.side === 1 && V.tries < 3) setTimeout(() => { if (V.pc === pc) vOffer(); }, 1000);
      } else if (s === 'disconnected' || s === 'checking' || s === 'connecting') { if (V.state !== 'connecting') V.state = 'connecting'; }
      vbarUpdate();
    };
    pc.onconnectionstatechange = onState;
    pc.oniceconnectionstatechange = onState;
    return pc;
  }
  async function vSetTrack(pc) {
    const tr = pc && pc.getTransceivers()[0];
    if (!tr) return;
    try { await tr.sender.replaceTrack(V.stream ? V.stream.getAudioTracks()[0] : null); } catch (e) { }
  }
  async function vOffer() {
    if (V.busy || !V.gid) return;
    V.busy = true;
    const gid = V.gid;
    try {
      vClosePc();
      const pc = vNewPc();
      pc.addTransceiver('audio', { direction: 'sendrecv' });
      await vSetTrack(pc);
      V.sid = vRid(); V.tries++; V.state = 'connecting'; V.startedAt = Date.now(); vbarUpdate();
      await pc.setLocalDescription(await pc.createOffer());
      await vGathered(pc);
      if (V.pc === pc && V.gid === gid) await api('voice_send', { id: gid, kind: 'offer', sid: V.sid, sdp: pc.localDescription.sdp });
    } catch (e) { if (V.gid === gid) { V.state = 'fail'; vbarUpdate(); } }
    V.busy = false;
  }
  async function vAnswer(d) {
    const gid = V.gid;
    vClosePc();
    const pc = vNewPc();
    V.sid = d.sid; V.state = 'connecting'; V.startedAt = Date.now(); vbarUpdate();
    await pc.setRemoteDescription({ type: 'offer', sdp: d.sdp });
    const tr = pc.getTransceivers()[0];
    if (tr) { try { tr.direction = 'sendrecv'; } catch (e) { } }
    await vSetTrack(pc);
    await pc.setLocalDescription(await pc.createAnswer());
    await vGathered(pc);
    if (V.pc === pc && V.gid === gid) await api('voice_send', { id: gid, kind: 'answer', sid: d.sid, sdp: pc.localDescription.sdp });
  }
  async function vMsgs(list) {
    // only the newest offer / answer of a batch matters (an old one may be from before a reload)
    const lastOf = k => { for (let i = list.length - 1; i >= 0; i--) if (list[i].kind === k) return list[i]; return null; };
    const off = lastOf('offer'), ans = lastOf('answer'), bye = lastOf('bye');
    if (bye && (!off || bye.id > off.id) && (!ans || bye.id > ans.id)) { vClosePc(); V.state = V.mic || V.oppMic ? 'connecting' : 'idle'; vbarUpdate(); return; }
    if (off && V.side === -1) { try { await vAnswer(off.data || {}); } catch (e) { V.state = 'fail'; vbarUpdate(); } }
    if (ans && V.side === 1 && V.pc && (ans.data || {}).sid === V.sid && V.pc.signalingState === 'have-local-offer') {
      try { await V.pc.setRemoteDescription({ type: 'answer', sdp: ans.data.sdp }); } catch (e) { V.state = 'fail'; vbarUpdate(); }
    }
  }
  // White starts (or restarts) the connection once either microphone is on.
  async function vEnsure() {
    if (!(V.mic || V.oppMic) || V.side !== 1 || V.busy) return;
    const stuck = V.pc && V.state === 'connecting' && Date.now() - V.startedAt > 15000;
    if (!V.pc || stuck || (V.state === 'fail' && V.tries < 3)) { if (stuck && V.tries >= 3) { V.state = 'fail'; vbarUpdate(); return; } await vOffer(); }
  }
  async function vLoop(gid) {
    let fails = 0;
    while (V.gid === gid) {
      try {
        const r = await api('voice_poll', { id: gid, since: V.since });
        if (V.gid !== gid) break;
        fails = 0;
        V.side = r.side;
        if (!r.active) { voiceStop(); break; }
        const opp = !!r.oppMic;
        if (opp !== V.oppMic) {
          V.oppMic = opp;
          if (opp && !V.mic) toast(t('vcOppStarted', { n: (vGame() && vGame().opp && vGame().opp.name) || '—' }));
          if (!opp && !V.mic && V.side === 1) { vClosePc(); V.state = 'idle'; }
          vbarUpdate();
        }
        V.since = Math.max(V.since, r.last || 0);
        if (r.msgs && r.msgs.length) await vMsgs(r.msgs);
        await vEnsure();
      } catch (e) {
        if (e && (e.code === 'gone' || e.code === 'not_player' || e.code === 'bot')) { if (V.gid === gid) voiceStop(); break; }
        if (++fails > 20) break;
      }
      // nobody's microphone on: the opponent switching theirs on is noticed within 8 s, at a third of the calls
      await vSleep(V.state === 'connecting' ? 1200 : (V.mic || V.oppMic || V.pc) ? 2500 : document.hidden ? 15000 : 8000);
    }
  }
  async function vMicToggle() {
    if (!V.gid) return;
    if (!V.mic) {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.RTCPeerConnection) { toast(t('vcNoMic')); return; }
      try { V.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
      catch (e) { toast(t('vcDenied')); return; }
      if (!V.gid) { vStopStream(); return; }
      V.mic = true;
      if (!V.hinted) { V.hinted = true; toast(t('vcHint')); }
    } else { V.mic = false; vStopStream(); }
    await vSetTrack(V.pc);
    haptic('impactOccurred', 'light');
    vbarUpdate(); vPlay();
    api('voice_send', { id: V.gid, kind: 'mic', on: V.mic }).catch(() => { });
    vEnsure();
    if (V.wake) V.wake();
  }
  function vMuteToggle() {
    V.mute = !V.mute;
    const a = document.getElementById('vaudio'); if (a) a.muted = V.mute;
    vbarUpdate(); vPlay();
  }

  /* ---------------- Microphone check (before voice chat is built) ----------------
     Opened with t.me/IQvsAIbot?startapp=go_mic. Shows whether this phone's Telegram lets a Mini App use the
     microphone, and whether a direct (peer-to-peer) voice connection could be set up from this network.
     Nothing is recorded or sent anywhere: the sound only moves the level bar. */
  const MIC = {
    uz: { title: 'Mikrofon sinovi', lead: 'O\'yinlarda ovozli suhbat qo\'shishdan oldin telefoningizda ishlashini tekshiramiz. Ovoz yozilmaydi va hech qayerga yuborilmaydi.', go: '🎙 Sinovni boshlash', again: 'Yana sinash',
      api: 'Brauzerda mikrofon funksiyasi', perm: 'Mikrofonga ruxsat', level: 'Ovoz darajasi (gapiring)', rtc: 'To\'g\'ridan-to\'g\'ri ulanish (WebRTC)', net: 'Tarmoq manzili (STUN)',
      yes: 'bor', no: 'yo\'q', ok: 'ishlaydi', fail: 'ishlamadi', heard: 'ovoz eshitildi', silent: 'ovoz eshitilmadi', shot: 'Shu ekranning skrinshotini menga yuboring.' },
    ru: { title: 'Проверка микрофона', lead: 'Перед добавлением голосового чата в игры проверим, работает ли он на вашем телефоне. Звук не записывается и никуда не отправляется.', go: '🎙 Начать проверку', again: 'Проверить ещё раз',
      api: 'Функция микрофона в браузере', perm: 'Доступ к микрофону', level: 'Уровень звука (говорите)', rtc: 'Прямое соединение (WebRTC)', net: 'Сетевой адрес (STUN)',
      yes: 'есть', no: 'нет', ok: 'работает', fail: 'не работает', heard: 'звук слышен', silent: 'звука нет', shot: 'Пришлите мне скриншот этого экрана.' }
  };
  function renderMic() {
    const M = MIC[S.lang] || MIC.uz, R = S.micRes;
    const row = (k, v, good) => `<li class="mcrow ${good === true ? 'good' : good === false ? 'bad' : ''}"><span>${esc(k)}</span><b>${esc(v)}</b></li>`;
    const info = `${tg ? 'Telegram ' + esc(tg.platform || '?') + ' ' + esc(tg.version || '?') : 'Browser'} · ${esc((navigator.userAgent.match(/(iPhone OS|Android) [\d_.]+/) || ['?'])[0])}`;
    app.innerHTML = `${top('🎙 ' + M.title)}<p class="lead">${M.lead}</p>
      ${R ? `<ul class="mclist">${R.map(x => row(x[0], x[1], x[2])).join('')}</ul>
        <div class="mcmeter" aria-hidden="true"><i id="mcbar"></i></div>
        <p class="muted small">${info}</p><p class="note">${M.shot}</p>` : ''}
      <div class="actions"><button class="btn primary" data-act="mictest" ${S.micBusy ? 'disabled' : ''}>${R ? M.again : M.go}</button><button class="btn" data-act="menu">${t('menu')}</button></div>`;
  }
  async function micTest() {
    if (S.micBusy) return;
    const M = MIC[S.lang] || MIC.uz, R = [];
    S.micBusy = true; S.micRes = R;
    const show = () => { if (S.screen === 'mic') renderMic(); };
    const md = navigator.mediaDevices;
    R.push([M.api, md && md.getUserMedia ? M.yes : M.no, !!(md && md.getUserMedia)]); show();
    let stream = null;
    if (md && md.getUserMedia) {
      try { stream = await md.getUserMedia({ audio: true }); R.push([M.perm, M.ok, true]); }
      catch (e) { R.push([M.perm, M.fail + ': ' + (e && (e.name || e.message) || '?'), false]); }
      show();
    }
    if (stream) {
      let peak = 0;
      try {
        const AC = window.AudioContext || window.webkitAudioContext, ac = new AC(), an = ac.createAnalyser();
        ac.createMediaStreamSource(stream).connect(an); an.fftSize = 512;
        const buf = new Uint8Array(an.fftSize), end = Date.now() + 5000;
        R.push([M.level, '…', null]); show();
        await new Promise(done => {
          const step = () => {
            an.getByteTimeDomainData(buf);
            let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v - 128));
            peak = Math.max(peak, m);
            const bar = document.getElementById('mcbar'); if (bar) bar.style.width = Math.min(100, m * 1.6) + '%';
            if (Date.now() < end) requestAnimationFrame(step); else done();
          };
          step();
        });
        ac.close();
      } catch (e) { }
      R[R.length - 1] = [M.level, peak > 6 ? M.heard + ' (' + peak + ')' : M.silent + ' (' + peak + ')', peak > 6];
      stream.getTracks().forEach(x => x.stop());
      show();
    }
    if (window.RTCPeerConnection) {
      const types = new Set();
      try {
        const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
        pc.createDataChannel('t');
        pc.onicecandidate = e => { if (e.candidate && e.candidate.candidate) { const m = e.candidate.candidate.match(/ typ (\w+)/); if (m) types.add(m[1]); } };
        await pc.setLocalDescription(await pc.createOffer());
        await new Promise(x => setTimeout(x, 3000));
        pc.close();
        R.push([M.rtc, M.yes, true]);
        R.push([M.net, types.size ? [...types].join(', ') : M.fail, types.has('srflx')]);
      } catch (e) { R.push([M.rtc, M.fail + ': ' + (e && (e.name || e.message) || '?'), false]); }
    } else R.push([M.rtc, M.no, false]);
    S.micBusy = false; show();
  }

  /* ---------------- Daily challenge ---------------- */
  // The same 10 questions for everyone today (Tashkent day), one try, a streak of days in a row, today's board.
  // Questions, time and score all come from the server; the phone only keeps the answers so a reopened app resumes.
  const DKEY = 'dailyAns';
  function dailySave() { if (S.mode === 'daily' && S.dayKey) store.set(DKEY, { day: S.dayKey, a: S.answers }); }
  async function dailyLoad() {
    if (!initData || S.dailyBusy) return;
    S.dailyBusy = true;
    try { S.daily = await api('daily_state', { lang: S.lang }); S.dailyErr = false; } catch (e) { S.dailyErr = true; }
    S.dailyBusy = false;
    if (S.screen === 'daily') render();
    else if (S.screen === 'menu') { const c = document.getElementById('dcard'); if (c) c.outerHTML = dailyCardHTML(); }
  }
  // Time to the next set of questions (midnight in Tashkent, UTC+5).
  function dailyNextIn() {
    const n = Date.now() + 5 * 3600000, left = 86400000 - (n % 86400000);
    const h = Math.floor(left / 3600000), m = Math.floor(left % 3600000 / 60000);
    return h ? t('dInH', { h, m }) : t('dInM', { m: Math.max(1, m) });
  }
  function dailyCardHTML() {
    const D = S.daily, me = D && D.me, done = !!(me && me.finished);
    let meta = t('dMeta');
    if (!initData) meta = t('dMeta');
    else if (done) meta = t('dDoneShort', { r: me.raw, k: D.rank || '–', n: D.total });
    else if (me) meta = t('dGoing');
    else if (D && D.streak) meta = t('dKeep');
    const fire = D && D.streak ? `<span class="dfire">🔥 ${D.streak}</span>` : '';
    return `<button class="dcard${done ? ' done' : ''}" id="dcard" data-act="daily"><span class="dic" aria-hidden="true">📅</span><span class="tx"><span class="ct">${t('daily')}</span><span class="cm">${meta}</span></span>${fire}<span class="dgo">${ICON.go}</span></button>`;
  }
  function dailyBoardHTML(D) {
    if (!D.top.length) return `<div class="loading">${t('dEmpty')}</div>`;
    const head = `<li class="lrow lhead"><span>${t('colPlace')}</span><span>${t('colName')}</span><span>${t('colScore')}</span><span>${t('colTime')}</span></li>`;
    const rows = D.top.map(r => `<li class="lrow${r.me ? ' me' : ''}"><span class="place${r.rank <= 3 ? ' m' + r.rank : ''}">${r.rank}</span><span class="lname"><img class="dav" src="${avSrc(r.avatar)}" alt="">${esc(r.name || '—')}${r.me ? ' · ' + t('you') : ''}</span><span class="liq">${r.raw}/10</span><span class="ltime">${fmtTime(r.dur * 1000)}</span></li>`).join('');
    const meIn = D.top.some(r => r.me);
    const meRow = D.rank && !meIn && D.me ? `<li class="lgap">⋯</li><li class="lrow me"><span class="place">${D.rank}</span><span class="lname">${t('you')}</span><span class="liq">${D.me.raw}/10</span><span class="ltime">${fmtTime(D.me.dur * 1000)}</span></li>` : '';
    return `<ol class="ltable dboard">${head}${rows}${meRow}</ol>`;
  }
  function renderDaily() {
    const D = S.daily;
    const back = `<div class="actions"><button class="btn" data-act="menu">${t('menu')}</button></div>`;
    if (!initData) { app.innerHTML = `${top(t('daily'))}<div class="loading">${t('dNeedTg')}</div>${back}`; return; }
    if (S.dailySending) { app.innerHTML = `${top(t('daily'))}<div class="loading">${t('calculating')}</div>`; return; }
    if (S.dailyFail) {
      app.innerHTML = `${top(t('daily'))}<div class="loading">${t('serverErr')}</div>
        <div class="actions"><button class="btn primary" data-act="dretry">${t('retry')}</button></div>`;
      return;
    }
    if (!D) {
      app.innerHTML = `${top(t('daily'))}<div class="loading">${S.dailyErr ? t('serverErr') : '…'}</div>` +
        (S.dailyErr ? `<div class="actions"><button class="btn primary" data-act="daily">${t('retry')}</button><button class="btn" data-act="menu">${t('menu')}</button></div>` : '');
      return;
    }
    const me = D.me, done = !!(me && me.finished);
    const L = S.dailyLast && S.dailyLast.day === D.day ? S.dailyLast : null;
    const streak = `<div class="dstreak${D.streak ? '' : ' zero'}"><span class="dflame" aria-hidden="true">🔥</span><span class="dsn"><b>${D.streak}</b><span>${t('dStreak')}</span></span><span class="dbest">${t('dBest', { b: D.best })}</span></div>`;
    let main;
    if (done) {
      const late = L && !L.inTime;
      main = `<div class="score-big geo" id="dscore"><span class="lbl2">${t('dYour')}</span><span class="iq">${me.raw}<small>/10</small></span><span class="cls">${D.rank ? t('dRank', { r: D.rank, n: D.total }) : ''}</span></div>
        ${late ? `<p class="note">${t('dLate')}</p>` : ''}
        <div class="actions">
          <button class="btn primary share-big" data-act="dshare" ${S.sharing ? 'disabled' : ''}><span class="sb-ic" aria-hidden="true">🤝</span><span>${S.sharing ? t('sharing') : t('dShare')}</span></button>
          ${L ? `<button class="btn tint-purple" data-act="review">${t('review')}</button>` : ''}
        </div>
        <p class="muted small dnext">${t('dNext', { t: dailyNextIn() })}</p>`;
    } else {
      main = `<ol class="rules"><li>${t('dRule1')}</li><li>${t('dRule2')}</li><li>${t('dRule3')}</li></ol>
        <button class="btn primary wide" data-act="dstart" ${S.dailyStarting ? 'disabled' : ''}>${me ? t('dResume') : t('dStart')}</button>
        ${D.streak && !me ? `<p class="note">${t('dKeepLong', { s: D.streak })}</p>` : ''}`;
    }
    app.innerHTML = `${top(t('daily'))}${streak}${main}
      <h2 class="sec">${t('dToday')} <span class="muted small">· ${t('participants', { n: D.total })}</span></h2>
      ${dailyBoardHTML(D)}${back}`;
    if (done && L && L.fx) { L.fx = false; const box = document.getElementById('dscore'); if (box && me.raw >= 7) FX.end(box, 'win'); }
  }
  function dailyOpen() { go('daily'); dailyLoad(); }
  async function dailyStart() {
    if (S.dailyStarting) return;
    S.dailyStarting = true; render();
    let r;
    try { r = await api('daily_start', { lang: S.lang }); }
    catch (e) { S.dailyStarting = false; toast(t('serverErr')); render(); return; }
    S.dailyStarting = false;
    if (r.done) { S.daily = r; render(); return; }
    S.mode = 'daily'; S.dayKey = r.day; S.items = r.items; S.dailyLast = null;
    r.items.forEach(it => { const src = it.data && (it.data.flag || it.data.map); if (src) { const im = new Image(); im.src = src; } });
    const saved = store.get(DKEY, null);
    S.answers = saved && saved.day === r.day && Array.isArray(saved.a) && saved.a.length === r.items.length ? saved.a.slice() : r.items.map(() => null);
    S.ranked = true; S.attempt = null; S.revealed = false;
    const first = S.answers.indexOf(null);
    S.idx = first < 0 ? S.items.length - 1 : first;
    S.start = Date.now() - (r.seconds - r.left) * 1000; S.deadline = Date.now() + r.left * 1000;
    if (r.left <= 0) { S.screen = 'test'; finish(); return; }   // time ran out while away: send what was answered
    clearInterval(S.timer); S.timer = setInterval(tickTimer, 1000);
    if (tg && tg.enableClosingConfirmation) tg.enableClosingConfirmation();
    go('test');
  }
  async function dailySubmit() {
    S.dailySending = true; S.dailyFail = false; go('daily');
    try {
      const r = await api('daily_finish', { day: S.dayKey, answers: S.answers, lang: S.lang });
      r.keys.forEach((k, i) => { S.items[i].answer = k.answer; S.items[i].explain = k.explain; });
      S.dailyLast = { day: S.dayKey, raw: r.raw, inTime: r.inTime, fx: true };
      S.daily = r; store.set(DKEY, null);
      haptic('notificationOccurred', 'success');
    } catch (e) {
      if (e.code === 'attempt') { store.set(DKEY, null); S.daily = null; S.dailySending = false; dailyLoad(); return; }
      S.dailyFail = true;
    }
    S.dailySending = false;
    if (S.screen === 'daily') render();
  }
  async function dailyShare() {
    const D = S.daily, me = D && D.me;
    if (!me) return;
    if (tg && tg.shareMessage && tg.isVersionAtLeast && tg.isVersionAtLeast('8.0')) {
      S.sharing = true; render();
      try { const r = await api('daily_share', { lang: S.lang }); S.sharing = false; render(); tg.shareMessage(r.id); return; }
      catch (e) { S.sharing = false; render(); }
    }
    const link = CONFIG.APP_LINK.replace(/\?.*$/, '') + '?startapp=go_daily';
    const text = t('dShareText', { r: me.raw });
    const url = 'https://t.me/share/url?url=' + encodeURIComponent(link) + '&text=' + encodeURIComponent(text);
    if (tg && tg.openTelegramLink) tg.openTelegramLink(url);
    else if (navigator.share) navigator.share({ text, url: link }).catch(() => { });
    else window.open(url, '_blank');
  }

  async function startTest() {
    app.innerHTML = `<div class="loading">${t('loadingTest')}</div>`;
    S.ranked = false; S.attempt = null; S.startNote = null; S.limitT = '';
    let items = null;
    if (isQuizMode(S.mode)) {
      // Questions always come from the server; without Telegram login they are unranked practice.
      try {
        const r = await api('start', { mode: S.mode });
        items = r.items;
        // Load all flag pictures now so each question appears instantly.
        items.forEach(it => { const src = it.data && (it.data.flag || it.data.map); if (src) { const im = new Image(); im.src = src; } });
        if (!r.guest) { S.attempt = r.attempt; S.ranked = true; }
      } catch (e) {
        S.startNote = e.code || 'network';
        if (S.startNote === 'rate_limited') S.limitT = await limitTime(S.mode);
        app.innerHTML = `${top(t(S.mode))}<div class="loading">${S.startNote === 'rate_limited' ? esc(limitMsg(true)) : t('serverErr')}</div>
          <div class="actions"><button class="btn primary" data-act="start">${t('retry')}</button><button class="btn" data-act="menu">${t('menu')}</button></div>`;
        return;
      }
    } else if (initData) {
      try {
        const r = await api('start', { mode: S.mode });
        items = r.items; S.attempt = r.attempt; S.ranked = true;
      } catch (e) { S.startNote = e.code || 'network'; if (S.startNote === 'rate_limited') S.limitT = await limitTime(S.mode); }
    }
    if (!items) items = G.buildTest(S.mode);   // outside Telegram or server down: local, unranked
    S.items = items;
    S.answers = S.items.map(() => null);
    S.idx = 0; S.start = Date.now(); S.deadline = S.start + (isQuizMode(S.mode) ? GEO_SEC * 1000 : G.MINUTES[S.mode] * 60000);
    clearInterval(S.timer); S.timer = setInterval(tickTimer, 1000);
    if (tg && tg.enableClosingConfirmation) tg.enableClosingConfirmation();
    go('test');
  }
  function startPractice(type) {
    S.mode = 'practice'; S.ptype = type;
    S.items = G.buildPractice(type);
    S.answers = S.items.map(() => null);
    S.idx = 0; S.revealed = false; S.start = Date.now();
    go('test');
  }
  function stopTimers() { clearInterval(S.timer); S.timer = null; clearTimeout(S.memTimer); clearTimeout(S.advance); }

  function confirmBox(msg, cb) {
    if (tg && tg.showConfirm && tg.isVersionAtLeast && tg.isVersionAtLeast('6.2')) tg.showConfirm(msg, cb);
    else cb(window.confirm(msg));
  }

  async function finish() {
    if (S.screen !== 'test') return;
    stopTimers();
    if (tg && tg.disableClosingConfirmation) tg.disableClosingConfirmation();
    if (S.mode === 'daily') { dailySubmit(); return; }
    const duration = Math.round((Date.now() - S.start) / 1000);
    S.result = { total: S.items.length, duration, score: null };
    if (S.mode === 'practice') {
      Object.assign(S.result, localScore());
      go('result');
      return;
    }
    go('result');
    haptic('notificationOccurred', 'success');
    if (S.ranked) await submitRanked();
    else await scoreLocal();
  }

  function localScore() {
    const byType = {};
    let raw = 0;
    S.items.forEach((it, i) => {
      const b = byType[it.type] || (byType[it.type] = { c: 0, t: 0 });
      b.t++;
      if (S.answers[i] === it.answer) { b.c++; raw++; }
    });
    return { raw, byType };
  }

  async function scoreLocal() {
    Object.assign(S.result, localScore());
    if (isQuizMode(S.mode)) { S.result.score = { geo: true }; if (S.screen === 'result') render(); return; }
    let hist = null;
    try { hist = (await api('board', { mode: S.mode })).hist; } catch (e) { S.result.offline = true; }
    S.result.score = computeIQ(S.result.raw, S.mode, hist);
    if (S.screen === 'result') render();
  }

  async function submitRanked() {
    S.result.error = false;
    try {
      const r = await api('finish', { mode: S.mode, attempt: S.attempt, answers: S.answers, age: S.age, lang: S.lang, show: !!S.showName });
      r.keys.forEach((k, i) => { S.items[i].answer = k.answer; S.items[i].explain = k.explain; });
      Object.assign(S.result, {
        raw: r.raw, total: r.total, byType: r.byType, duration: r.duration,
        inTime: r.inTime, counted: r.counted, improved: r.improved, nextAt: r.next_at,
        me: r.board.me, boardTotal: r.board.total, hist: r.board.hist, notify: !!r.board.notify
      });
      S.result.score = isQuizMode(S.mode) ? { geo: true } : computeIQ(r.raw, S.mode, r.board.hist);
      S.board = r.board; S.boardMode = S.mode; S.boardAt = new Date();
    } catch (e) {
      S.result.error = true;
    }
    if (S.screen === 'result') render();
  }

  // Best: a picture card prepared by the bot (Telegram 8.0+). Otherwise a short text + bot link.
  async function share() {
    const text = isQuizMode(S.mode) ? t(S.mode === 'flag' ? 'shareTextFlag' : S.mode === 'map' ? 'shareTextMap' : 'shareTextGeo', { r: S.result.raw }) : t('shareText', { iq: S.result.score.iq });
    if (tg && tg.shareMessage && tg.isVersionAtLeast && tg.isVersionAtLeast('8.0') && S.ranked && S.attempt) {
      S.sharing = true; render();
      try {
        const r = await api('share', { mode: S.mode, attempt: S.attempt, lang: S.lang });
        S.sharing = false; render();
        tg.shareMessage(r.id);
        return;
      } catch (e) { S.sharing = false; render(); }
    }
    const link = 'https://t.me/share/url?url=' + encodeURIComponent(CONFIG.APP_LINK) + '&text=' + encodeURIComponent(text);
    if (tg && tg.openTelegramLink) tg.openTelegramLink(link);
    else if (navigator.share) navigator.share({ text, url: CONFIG.APP_LINK }).catch(() => { });
    else window.open(link, '_blank');
  }

  async function setNotify(on) {
    S.notifyErr = false;
    if (on && tg && tg.requestWriteAccess && tg.isVersionAtLeast && tg.isVersionAtLeast('6.9')) {
      const allowed = (tg.initDataUnsafe && tg.initDataUnsafe.user && tg.initDataUnsafe.user.allows_write_to_pm)
        || await new Promise(res => tg.requestWriteAccess(ok => res(ok)));
      if (!allowed) { S.notifyErr = true; rerender(); return; }
    }
    S.notifyBusy = true; rerender();
    const mode = (S.screen === 'board' ? S.boardMode : S.mode) || 'full';
    try {
      const b = await api('notify_set', { mode, on, lang: S.lang });
      store.set('notifyOn', on);
      if (S.screen === 'board') { S.board = b; S.boardAt = new Date(); }
      if (S.result) S.result.notify = !!b.notify;
      haptic('notificationOccurred', 'success');
    } catch (e) { S.notifyErr = true; }
    S.notifyBusy = false; rerender();
    return !S.notifyErr;
  }

  function toast(msg) {
    const el = document.createElement('div');
    el.className = 'toast'; el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 3500);
  }

  /* ---------------- Sound ----------------
     Made in code with Web Audio (nothing to download). On by default; the choice is kept on this device.
     iPhone only lets a page make sound after the first tap, so the sound engine starts on the first touch. */
  const SFX = (() => {
    let ctx = null, master = null, noiseBuf = null;
    const on = () => store.get('sound', true) !== false;
    function init() {
      if (ctx) return ctx;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
        const n = ctx.sampleRate; noiseBuf = ctx.createBuffer(1, n, n);
        const d = noiseBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      } catch (e) { ctx = null; }
      return ctx;
    }
    const unlock = () => { if (!on()) return; const c = init(); if (c && c.state === 'suspended') c.resume().catch(() => { }); };
    ['pointerdown', 'touchstart', 'keydown'].forEach(ev => document.addEventListener(ev, unlock, { passive: true }));
    function env(g, t0, dur, vol, attack) { g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + attack); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); }
    function tone(f, t0, dur, o = {}) {
      const osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(f, t0); if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t0 + dur);
      env(g, t0, dur, o.vol || 0.3, o.attack || 0.005); osc.connect(g); g.connect(master); osc.start(t0); osc.stop(t0 + dur + 0.03);
    }
    function noise(t0, dur, o = {}) {
      const src = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = noiseBuf; src.loop = true;
      fl.type = o.type || 'bandpass'; fl.frequency.setValueAtTime(o.f || 1000, t0); if (o.f2) fl.frequency.exponentialRampToValueAtTime(o.f2, t0 + dur); fl.Q.value = o.q || 1;
      env(g, t0, dur, o.vol || 0.3, o.attack || 0.003); src.connect(fl); fl.connect(g); g.connect(master);
      src.start(t0, Math.random() * 0.5); src.stop(t0 + dur + 0.03);
    }
    const SOUNDS = {
      move: t => { noise(t, 0.07, { f: 1800, q: 2, vol: 0.35 }); tone(190, t, 0.09, { type: 'triangle', vol: 0.35, f2: 120 }); },          // wooden "tok"
      crack: t => { noise(t, 0.16, { type: 'highpass', f: 2500, vol: 0.45 }); noise(t + 0.02, 0.24, { f: 700, f2: 250, q: 0.7, vol: 0.3 }); tone(420, t, 0.12, { type: 'square', vol: 0.06, f2: 90 }); },
      thunder: (t, k = 0) => { const v = Math.min(0.9, 0.35 + 0.18 * k); noise(t, 0.05, { type: 'highpass', f: 3000, vol: v }); noise(t + 0.02, 0.9 + 0.2 * k, { type: 'lowpass', f: 900, f2: 120, vol: v, attack: 0.01 }); tone(70, t + 0.02, 0.7, { type: 'sawtooth', vol: 0.08 * (1 + k * 0.5), f2: 40 }); },
      whoosh: t => { noise(t, 0.7, { f: 300, f2: 2400, q: 3, vol: 0.4, attack: 0.15 }); noise(t + 0.3, 0.5, { f: 2400, f2: 500, q: 3, vol: 0.3, attack: 0.05 }); },
      ding: t => { tone(1318, t, 0.9, { vol: 0.25 }); tone(1976, t + 0.06, 0.8, { vol: 0.15 }); tone(2637, t + 0.12, 0.6, { vol: 0.08 }); },
      check: t => { tone(440, t, 0.16, { type: 'square', vol: 0.12 }); tone(330, t + 0.17, 0.22, { type: 'square', vol: 0.12 }); },
      promo: t => [523, 659, 784, 1046].forEach((f, i) => tone(f, t + i * 0.07, 0.35, { type: 'triangle', vol: 0.2 })),
      win: t => [[523, 0], [659, 0.12], [784, 0.24], [1046, 0.38], [784, 0.55], [1046, 0.65]].forEach(([f, d], i) => tone(f, t + d, i === 5 ? 0.8 : 0.25, { type: 'triangle', vol: 0.22 })),
      lose: t => [[392, 0], [349, 0.2], [311, 0.4], [262, 0.6]].forEach(([f, d], i) => tone(f, t + d, i === 3 ? 0.7 : 0.28, { vol: 0.2 })),
      draw: t => { tone(660, t, 0.3, { type: 'triangle', vol: 0.18 }); tone(660, t + 0.3, 0.5, { type: 'triangle', vol: 0.18 }); },
      tick: t => tone(1600, t, 0.04, { type: 'square', vol: 0.08 })
    };
    return {
      on,
      set(v) { store.set('sound', !!v); if (v) unlock(); },
      play(name, delay = 0, k) {
        if (!on() || !SOUNDS[name]) return;
        const c = init(); if (!c) return;
        if (c.state === 'suspended') c.resume().catch(() => { });
        try { SOUNDS[name](c.currentTime + 0.01 + delay, k); } catch (e) { /* no sound is fine */ }
      }
    };
  })();

  /* ---------------- Move effects ----------------
     Drawn in a layer laid over the board (outside #app, so a redraw never cuts them short); they never block a
     move and are over within about a second. Checkers: one piece taken -> it breaks; two or more -> lightning
     strikes each one in turn; a new king -> a tornado and a crown. Chess: capture breaks, promotion bursts, check rings. */
  const FX = (() => {
    const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
    const at = d => ({ x: ((d & 7) + 0.5) * 12.5, y: ((d >> 3) + 0.5) * 12.5 });
    // The layer follows the board on every frame: after a move the page is redrawn (and scrolled back to the
    // top), so the board moves on screen while the effect plays. The board is found again by its id each frame.
    function layer(board, ms) {
      const id = board.id, L = document.createElement('div');
      L.className = 'fxl';
      const place = () => {
        const bd = document.getElementById(id) || board, r = bd.getBoundingClientRect();
        Object.assign(L.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
      };
      place(); document.body.appendChild(L);
      let alive = true;
      const loop = () => { if (!alive) return; place(); requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
      setTimeout(() => { alive = false; L.remove(); }, ms || 1700);
      return L;
    }
    const el = (L, cls, css, html) => { const e = document.createElement('i'); e.className = cls; e.style.cssText = css; if (html) e.innerHTML = html; L.appendChild(e); return e; };
    function shards(L, d, color, delay = 0) {
      const p = at(d), w = L.clientWidth || 300;
      el(L, 'fx-flash', `left:${p.x}%;top:${p.y}%;animation-delay:${delay}ms`);
      for (let i = 0; i < 9; i++) {
        const a = i / 9 * Math.PI * 2 + Math.random() * 0.6, dist = w * (0.07 + Math.random() * 0.07);
        el(L, 'fx-sh', `left:${p.x}%;top:${p.y}%;background:${color};--dx:${(Math.cos(a) * dist).toFixed(1)}px;--dy:${(Math.sin(a) * dist + w * 0.02).toFixed(1)}px;--r:${Math.round(Math.random() * 540 - 270)}deg;animation-delay:${delay}ms`);
      }
    }
    function bolt(L, d, delay) {
      const p = at(d), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'fx-bolt'); svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none');
      let x = p.x + (Math.random() * 24 - 12), y = -8; const pts = [[x, y]];
      while (y < p.y - 6) { y = Math.min(p.y, y + 7 + Math.random() * 9); x = Math.min(98, Math.max(2, x + (Math.random() * 16 - 8) + (p.x - x) * 0.25)); pts.push([x, y]); }
      pts.push([p.x, p.y]);
      const pl = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
      pl.setAttribute('points', pts.map(q => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(' '));
      svg.appendChild(pl); svg.style.animationDelay = delay + 'ms'; L.appendChild(svg);
    }
    function shake(board, delay) { const id = board.id; setTimeout(() => { const bd = document.getElementById(id); if (!bd) return; bd.classList.remove('fx-shake'); void bd.offsetWidth; bd.classList.add('fx-shake'); setTimeout(() => bd.classList.remove('fx-shake'), 420); }, delay); }
    const colorOf = (board, white) => getComputedStyle(board).getPropertyValue(white ? '--pw2' : '--pb2').trim() || (white ? '#eee' : '#333');
    return {
      // checkers: caps = [{d, white}], king = view index of a new king (or -1)
      ck(board, caps, king) {
        if (caps.length === 0) SFX.play('move');
        else if (caps.length === 1) SFX.play('crack');
        else caps.forEach((c, k) => SFX.play('thunder', k * 0.16, k));
        if (king >= 0) { SFX.play('whoosh', caps.length > 1 ? caps.length * 0.16 : 0.05); SFX.play('ding', (caps.length > 1 ? caps.length * 0.16 : 0.05) + 0.6); }
        if (!board || calm() || (!caps.length && king < 0)) return;
        const storm = caps.length > 1, L = layer(board, storm ? 900 + caps.length * 160 + 700 : 1700);
        if (storm) {
          el(L, 'fx-dark', `--t:${500 + caps.length * 160}ms`);
          caps.forEach((c, k) => { bolt(L, c.d, 60 + k * 160); shards(L, c.d, colorOf(board, c.white), 120 + k * 160); });
          shake(board, 80);
        } else if (caps.length === 1) shards(L, caps[0].d, colorOf(board, caps[0].white), 0);
        if (king >= 0) {
          const p = at(king), wait = storm ? caps.length * 160 : 0;
          const tw = el(L, 'fx-tor', `left:${p.x}%;top:${p.y}%`, '<b></b><b></b><b></b><b></b>');
          tw.querySelectorAll('b').forEach((b, i) => { b.style.animationDelay = (wait + i * 50) + 'ms'; });
          el(L, 'fx-crown', `left:${p.x}%;top:${p.y}%;animation-delay:${wait + 550}ms`, '♛');
        }
      },
      // chess: cap = view index or -1 (white = the taken piece was white), promo / check = view index or -1
      cs(board, cap, white, promo, check) {
        if (cap >= 0) SFX.play('crack'); else SFX.play('move');
        if (promo >= 0) SFX.play('promo', 0.08);
        if (check >= 0) SFX.play('check', 0.12);
        if (!board || calm() || (cap < 0 && promo < 0 && check < 0)) return;
        const L = layer(board, 1400);
        if (cap >= 0) shards(L, cap, white ? '#f4f1ea' : '#2b2b2b', 0);
        if (promo >= 0) { const p = at(promo); el(L, 'fx-burst', `left:${p.x}%;top:${p.y}%`); }
        if (check >= 0) { const p = at(check); el(L, 'fx-chk', `left:${p.x}%;top:${p.y}%;animation-delay:150ms`); }
      },
      // end of a game: confetti for a win
      end(board, result) {
        SFX.play(result === 'win' ? 'win' : result === 'lose' ? 'lose' : 'draw', 0.15);
        if (result !== 'win' || !board || calm()) return;
        const L = layer(board, 2200), cols = ['#ffd25e', '#7b5cf0', '#ff7aa8', '#4cc38a', '#4aa8ff', '#ff9f43'];
        for (let i = 0; i < 34; i++) el(L, 'fx-cf', `left:${(Math.random() * 100).toFixed(1)}%;background:${cols[i % cols.length]};--dx:${Math.round(Math.random() * 60 - 30)}px;--dy:${Math.round((L.clientHeight || 300) * (0.8 + Math.random() * 0.3))}px;--r:${Math.round(Math.random() * 720 - 360)}deg;animation-delay:${Math.round(Math.random() * 350)}ms`);
      }
    };
  })();
  // one end-of-game moment per game, however many updates report it
  function fxEnd(id, plies, result, board) {
    const key = (id || 'local') + ':' + plies + ':' + result;
    if (S.fxEndKey === key || result === 'cancel') return;
    S.fxEndKey = key; FX.end(board, result);
  }
  // checkers move: before / after boards (cell values), the move (from, caps)
  function ckFxMove(m, before, after) {
    const board = document.getElementById('ckb'), to = m.path ? m.path[m.path.length - 1] : m.to;
    const caps = (m.caps || []).map(c => ({ d: ckView(c), white: before[c] > 0 }));
    const king = Math.abs(before[m.from]) === 1 && Math.abs(after[to]) === 2 ? ckView(to) : -1;
    FX.ck(board, caps, king);
  }
  // chess move: before state, after state, the move
  function csFxMove(m, before, after) {
    const board = document.getElementById('csb');
    const capCell = m.cap ? (before.b[m.to] ? m.to : m.to + (before.t === 1 ? 8 : -8)) : -1;   // en passant takes the pawn behind
    const kAt = CH.inCheck(after) ? after.b.indexOf(6 * after.t) : -1;
    FX.cs(board, capCell >= 0 ? csView(capCell) : -1, before.t !== 1, m.promo ? csView(m.to) : -1, kAt >= 0 ? csView(kAt) : -1);
  }

  /* ---------------- Board styles ---------------- */
  const BOARDS = ['classic', 'lav', 'marble', 'night', 'felt', 'samarkand', 'gold', 'sakura'];
  const BD_PRICE = { samarkand: 300, gold: 600, sakura: 900 };   // bought with credits; the server charges its own price
  const bdOwned = b => FREE || !BD_PRICE[b] || ((S.cr && S.cr.own) || store.get('bdown', [])).includes('bd:' + b);
  const applyBoard = () => { const b = store.get('board', 'classic'); document.documentElement.dataset.board = BOARDS.includes(b) && bdOwned(b) ? b : 'classic'; };
  applyBoard();
  const bdToolsHTML = () => `<div class="bdtools"><button type="button" data-act="bdpick">🎨 ${t('bdBtn')}</button><button type="button" data-act="sndtog" aria-pressed="${SFX.on()}">${SFX.on() ? '🔊 ' + t('sndOn') : '🔇 ' + t('sndOff')}</button></div>`;
  function bdPicker() {
    if (document.querySelector('.sheet-bg')) return;
    const bg = document.createElement('div');
    bg.className = 'sheet-bg';
    let ask = '', busy = false;   // ask = the locked style that was tapped once
    const draw = () => {
      const cur = document.documentElement.dataset.board || 'classic';
      bg.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="bdT"><h2 id="bdT">🎨 ${t('bdTitle')}</h2>
        <div class="bdgrid">${BOARDS.map(b => `<button type="button" class="bdopt${b === cur ? ' on' : ''}" data-bd="${b}" aria-pressed="${b === cur}"><span class="bdprev" data-b="${b}">${[0, 1, 2, 3].map(r => [0, 1, 2, 3].map(c => `<i class="${(r + c) % 2 ? 'd' : 'l'}"></i>`).join('')).join('')}<b class="w"></b><b class="b"></b></span>${t('bd_' + b)}${bdOwned(b) ? '' : `<small class="bdprice">${ask === b ? t('bdAgain') : '🔒 ' + BD_PRICE[b] + ' 🪙'}</small>`}</button>`).join('')}</div>
        <div class="bdsnd"><span>${t('sndLabel')}</span><button type="button" data-snd class="${SFX.on() ? '' : 'off'}">${SFX.on() ? '🔊 ' + t('sndOn') : '🔇 ' + t('sndOff')}</button></div>
        <button class="btn primary wide" data-bdclose>${t('bdDone')}</button></div>`;
    };
    const redraw = () => { draw(); bg.querySelector('.sheet').style.transform = 'none'; };
    const use = b => { store.set('board', b); applyBoard(); SFX.play('move'); haptic('selectionChanged'); redraw(); };
    async function buy(b) {
      if (busy) return;
      if (!initData) { toast(t('bdTg')); return; }
      if (ask !== b) { ask = b; haptic('selectionChanged'); redraw(); return; }   // second tap confirms
      busy = true;
      let r = null;
      try { r = (await api('pf_skin', { item: 'bd:' + b })).cr || null; } catch (e) { }
      busy = false; ask = '';
      if (r && r.ok) {
        const own = [...new Set([...((S.cr && S.cr.own) || store.get('bdown', [])), 'bd:' + b])];
        if (typeof r.c === 'number') crApply({ c: r.c, own });
        toast(t('bdBought')); use(b); return;
      }
      if (r && typeof r.c === 'number') { crApply({ c: r.c }); toast(t('bdPoor', { n: BD_PRICE[b] })); close(); crSheet(); return; }
      toast(t('bdFail')); redraw();
    }
    draw();
    document.body.appendChild(bg);
    requestAnimationFrame(() => bg.classList.add('open'));
    if (initData) Promise.resolve(crLoad(true)).then(() => { if (bg.isConnected && !busy) redraw(); });
    const close = () => { bg.classList.remove('open'); setTimeout(() => bg.remove(), 250); bdToolsRefresh(); };
    bg.addEventListener('click', e => {
      const o = e.target.closest('[data-bd]');
      if (o) {
        const b = o.dataset.bd;
        if (!bdOwned(b)) { buy(b); return; }
        ask = ''; use(b); return;
      }
      if (e.target.closest('[data-snd]')) { SFX.set(!SFX.on()); SFX.play('ding'); draw(); bg.querySelector('.sheet').style.transform = 'none'; return; }
      if (e.target.closest('[data-bdclose]') || e.target === bg) close();
    });
  }
  function bdToolsRefresh() { document.querySelectorAll('[data-act="sndtog"]').forEach(b => { b.textContent = SFX.on() ? '🔊 ' + t('sndOn') : '🔇 ' + t('sndOff'); b.setAttribute('aria-pressed', String(SFX.on())); }); }

  // First visit inside Telegram: explain the reminders and ask once (again after 3 days, max twice).
  function maybeAskNotify() {
    if (!initData || S.tour || store.get('notifyOn', false) || S.screen === 'ck' || S.screen === 'cs' || S.screen === 'test' || S.screen === 'onboard' || !S.pf) return;   // never over a game, a test or the first-open form
    const ask = store.get('notifyAsk', { n: 0, at: 0 });
    if (ask.n >= 2 || Date.now() - ask.at < 3 * 86400000) return;
    store.set('notifyAsk', { n: ask.n + 1, at: Date.now() });
    const bg = document.createElement('div');
    bg.className = 'sheet-bg';
    bg.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="askT">
        <div class="bell" aria-hidden="true">🔔</div>
        <h2 id="askT"></h2><p></p>
        <button class="btn primary wide" data-ask="yes"></button>
        <button class="btn wide ghost" data-ask="no"></button>
      </div>`;
    bg.querySelector('h2').textContent = t('askTitle');
    bg.querySelector('p').textContent = t('askText');
    bg.querySelector('[data-ask=yes]').textContent = t('askAllow');
    bg.querySelector('[data-ask=no]').textContent = t('askLater');
    document.body.appendChild(bg);
    requestAnimationFrame(() => bg.classList.add('open'));
    const close = () => { bg.classList.remove('open'); setTimeout(() => bg.remove(), 250); };
    bg.addEventListener('click', async e => {
      const b = e.target.closest('[data-ask]');
      if (!b && e.target !== bg) return;
      close();
      if (b && b.dataset.ask === 'yes') toast((await setNotify(true)) ? t('askDone') : t('askFail'));
    });
  }
  const rerender = () => (S.screen === 'board' ? renderBoard() : S.screen === 'result' ? renderResult() : null);

  function goBack() {
    if (S.screen === 'onboard') return;   // the first-open form has to be finished
    if (S.screen === 'test' && S.mode !== 'practice') {
      const daily = S.mode === 'daily';
      confirmBox(t(daily ? 'dExitQ' : 'exitQ'), ok => { if (ok) { stopTimers(); if (tg && tg.disableClosingConfirmation) tg.disableClosingConfirmation(); if (daily) dailyOpen(); else go('menu'); } });
    } else if (S.screen === 'watch') { tnShowRoom(); }
    else if (S.screen === 'lwatch') go('live');
    else if (S.screen === 'ach' || S.screen === 'friends') go('profile');
    else if (S.screen === 'pview') { const f = S.pvFrom; S.pv = null; go(['people', 'friends', 'inbox', 'profile', 'ach'].includes(f) ? f : 'menu'); }
    else if (S.screen === 'live') go('games');
    else if (S.screen === 'mg') go(S.mgFrom === 'menu' ? 'menu' : 'tests');
    else if (S.screen === 'tn' && S.tn) { const k = tnK(S.tn.game); S[k + 'Tab'] = 'tn'; S[k] = null; go(k); }
    else { stopTimers(); go('menu'); }
  }

  app.addEventListener('input', e => {
    if (e.target.id === 'obName' && S.ob) { S.ob.nick = e.target.value; obCheck(); }
    else if (e.target.id === 'pfName' && S.pfEdit) S.pfEdit.nick = e.target.value;
  });
  app.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b || (b.disabled && b.type !== 'checkbox')) return;
    const act = b.dataset.act;
    switch (act) {
      case 'theme':
        S.theme = effectiveTheme() === 'dark' ? 'light' : 'dark';
        store.set('theme', S.theme); applyTheme(); haptic('impactOccurred', 'light'); render(); break;
      case 'lang': S.lang = b.dataset.l; store.set('lang', S.lang); render(); break;
      case 'intro': stopTimers(); S.mode = b.dataset.m; go('intro'); break;
      case 'age': S.age = b.dataset.a; store.set('age', S.age); render(); break;
      case 'start': startTest(); break;
      case 'practice': startPractice(b.dataset.t); break;
      case 'about': go('about'); break;
      case 'drill': stopTimers(); go('drill'); break;
      case 'menu': stopTimers(); go('menu'); break;
      case 'back': goBack(); break;
      case 'board': stopTimers(); S.board = null; S.boardErr = false; go('board'); break;
      case 'boardmode': S.boardMode = b.dataset.m; S.board = null; renderBoard(); loadBoard(); break;
      case 'retryfinish': S.result.error = false; render(); submitRanked(); break;
      case 'showname': S.showName = b.checked; store.set('showName', S.showName); break;
      case 'visibility': {
        const show = b.checked;
        b.disabled = true;
        api('visibility', { mode: S.boardMode, show }).then(bd => { S.board = bd; S.boardAt = new Date(); S.showName = show; store.set('showName', show); })
          .catch(() => { }).finally(() => { if (S.screen === 'board') renderBoard(); });
        break;
      }
      case 'review': go('review'); break;
      case 'ck': stopTimers(); S.ckBoard = null; S.ckLobby = null; go('ck'); break;
      case 'cklvl': S.ckLevel = b.dataset.l; store.set('ckLevel', S.ckLevel); renderCk(); break;
      case 'ckstart': { const l = b.dataset.l, c = b.dataset.c; crStart('ck', () => { ckNew(l, c); render(); }); break; }
      case 'ckagain': { const l = S.ck.level, c = S.ck.color; crStart('ck', () => { ckNew(l, c); render(); }); break; }
      case 'ckcolor': S.ckColor = b.dataset.c; store.set('ckColor', S.ckColor); renderCk(); break;
      case 'cklevels': if (S.ck && !S.ck.over && S.ck.last) { confirmBox(t('ckQuitQ'), ok => { if (ok) { S.ck = null; render(); } }); } else { S.ck = null; render(); } break;
      case 'ckresign': {
        const G = S.ck; if (!G) break;
        if (G.online) {
          const go2 = async () => { try { const r = await ckApi('ck_resign', { id: G.id }); if (r.game) { if (r.game.status === 'over' && r.game.result === null) { S.ck = null; render(); } else ckOpen(r.game); } } catch (e) { toast(t('ckErrNet')); } };
          if (G.status === 'waiting') go2(); else confirmBox(t('ckResignQ'), ok => { if (ok) go2(); });
        } else confirmBox(t('ckResignQ'), ok => { if (ok && S.ck) { S.ck.over = 'lose'; render(); } });
        break;
      }
      case 'cksq': ckTap(+b.dataset.i); break;
      case 'cktab': S.ckTab = b.dataset.t; clearInterval(S.ckLobbyTimer); S.ckLobbyTimer = null; renderCk(); tourHook(); break;
      case 'ckfriend': ckStartOnline('ck_new', { color: b.dataset.c }); break;
      case 'ckopen': ckStartOnline('ck_new', { color: 'random', open: true }); break;
      case 'ckinvite': ckStartOnline('ck_invite', { target: b.dataset.id, color: 'random' }); break;
      case 'ckjoin': ckStartOnline('ck_join', { id: b.dataset.id }); break;
      case 'ckresume': if (S.ckLobby && S.ckLobby.mine) ckOpen(S.ckLobby.mine); break;
      case 'ckshare': ckShare(); break;
      case 'ckcopy': ckCopy(); break;
      case 'cknewgame': S.ck = null; S.ckLobby = null; render(); break;
      case 'games': stopTimers(); go('games'); break;
      case 'tests': stopTimers(); go('tests'); break;
      case 'people': go('people'); break;
      case 'mg': mgStart(b.dataset.g); break;
      case 'crsheet': crSheet(); break;
      case 'tninv': tnInvitePlayer(b.dataset.p); break;
      case 'mgall': { S.geoOpen = false; go('tests'); const h = document.getElementById('sec-mg'); if (h) h.scrollIntoView({ block: 'start' }); break; }
      case 'eninvite': enInvite(); break;
      case 'pview': pvOpen(b.dataset.id); break;
      case 'pvtab': if (S.pv) { S.pv.tab = b.dataset.t; render(); } break;
      case 'pplchip': S.pplChip = b.dataset.t; { const el = document.getElementById('ppllist'); if (el) el.innerHTML = pplListHTML(); } app.querySelectorAll('[data-act="pplchip"]').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-selected', on); }); break;
      case 'cs': stopTimers(); S.csBoard = null; S.csLobby = null; go('cs'); break;
      case 'cslvl': S.csLevel = b.dataset.l; store.set('csLevel', S.csLevel); renderCs(); break;
      case 'cscolor': S.csColor = b.dataset.c; store.set('csColor', S.csColor); renderCs(); break;
      case 'csstart': { const l = b.dataset.l, c = b.dataset.c; crStart('cs', () => { csNew(l, c); render(); }); break; }
      case 'csagain': { const l = S.cs.level, c = S.cs.color; crStart('cs', () => { csNew(l, c); render(); }); break; }
      case 'cslevels': if (S.cs && !S.cs.over && S.cs.last) { confirmBox(t('ckQuitQ'), ok => { if (ok) { S.cs = null; render(); } }); } else { S.cs = null; render(); } break;
      case 'csresign': {
        const G = S.cs; if (!G) break;
        if (G.online) {
          const go2 = async () => { try { const r = await ckApi('cs_resign', { id: G.id }); if (r.game) { if (r.game.status === 'over' && r.game.result === null) { S.cs = null; render(); } else csOpen(r.game); } } catch (e) { toast(t('ckErrNet')); } };
          if (G.status === 'waiting') go2(); else confirmBox(t('ckResignQ'), ok => { if (ok) go2(); });
        } else confirmBox(t('ckResignQ'), ok => { if (ok && S.cs && !S.cs.over) { S.cs.over = 'lose'; S.cs.reason = 'resign'; render(); } });
        break;
      }
      case 'cssq': csTap(+b.dataset.i); break;
      case 'cspromo': { const G = S.cs; if (!G || !G.promo) break; const p = +b.dataset.p, pr = G.promo; G.promo = null; if (!p) { G.sel = null; render(); break; } const m = CH.moves(G.s).find(x => x.from === pr.from && x.to === pr.to && x.promo === p); if (m) { render(); csPlay(m); } break; }
      case 'cstab': S.csTab = b.dataset.t; clearInterval(S.csLobbyTimer); S.csLobbyTimer = null; renderCs(); tourHook(); break;
      case 'csfriend': csStartOnline('cs_new', { color: b.dataset.c }); break;
      case 'csopen': csStartOnline('cs_new', { color: 'random', open: true }); break;
      case 'csinvite': csStartOnline('cs_invite', { target: b.dataset.id, color: 'random' }); break;
      case 'csjoin': csStartOnline('cs_join', { id: b.dataset.id }); break;
      case 'csresume': if (S.csLobby && S.csLobby.mine) csOpen(S.csLobby.mine); break;
      case 'csshare': csShare(); break;
      case 'cscopy': csCopy(); break;
      case 'csnewgame': S.cs = null; S.csLobby = null; render(); break;
      case 'obav': if (S.ob) { S.ob.av = +b.dataset.a; app.querySelectorAll('[data-act="obav"]').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); }); haptic('selectionChanged'); obCheck(); } break;
      case 'obchk': if (S.ob) { S.ob.ok = b.checked; obCheck(); } break;
      case 'obgo': obGo(); break;
      case 'pfav': if (S.pfEdit) { S.pfEdit.av = +b.dataset.a; app.querySelectorAll('[data-act="pfav"]').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); }); haptic('selectionChanged'); } break;
      case 'pfsave': pfSave(); break;
      case 'tourreset': tourReset(); toast(t('tourReplayed')); go('menu'); break;
      case 'gplay': {   // a game card's two doors: against the bot, or the tournament
        const k = b.dataset.g, tab = b.dataset.t, G = S[k];
        if (tab === 'tn' && tnActive()) { tnShowRoom(); break; }
        if (k === 'xo') {
          const L = S.xoLocal, openXo = () => { if (S.xoLocal && S.xoLocal.over) S.xoLocal = null; if (S.xo && S.xo.over) S.xo = null; S.xoTab = tab; S.xoLobby = null; go('xo'); };
          if (tab === 'tn' && L && !L.over) confirmBox(t('gmQuitBot'), ok => { if (ok) { S.xoLocal = null; openXo(); } });
          else openXo();
          break;
        }
        const open = () => { stopTimers(); if (S[k] && S[k].over) S[k] = null; S[k + 'Board'] = null; S[k + 'Lobby'] = null; S[k + 'Tab'] = tab; go(k); };
        if (tab === 'tn' && G && !G.over && !G.online) confirmBox(t('gmQuitBot'), ok => { if (ok) { S[k] = null; open(); } });
        else open();
        break;
      }
      case 'pfretry': S.pfState = 'idle'; render(); break;
      case 'ach': go('ach'); break;
      case 'profile': go('profile'); break;
      case 'inbox': S.nt = null; go('inbox'); ntLoad(); break;
      case 'ntgo': { const g = b.dataset.g; if (g === 'test') { S.mode = 'full'; go('intro'); } else go(g === 'games' ? 'games' : 'menu'); break; }
      case 'friends': S.frTab = null; go('friends'); break;
      case 'frtab': S.frTab = b.dataset.t; render(); break;
      case 'frhelp': store.set('tour_friends', false); if (S.frTab !== 'all') { S.frTab = 'all'; render(); } else tourHook(); break;
      case 'fradd': frDo('fr_add', { to: b.dataset.p }, 'frSentToast'); break;
      case 'fracc': frDo('fr_set', { rid: b.dataset.r, do: 'accept' }, 'frNowFriends'); break;
      case 'frdec': frDo('fr_set', { rid: b.dataset.r, do: 'decline' }); break;
      case 'frcan': confirmBox(t('frCancelQ'), y => { if (y) frDo('fr_set', { rid: b.dataset.r, do: 'cancel' }); }); break;
      case 'frrm': confirmBox(t('frRemoveQ', { n: b.dataset.n }), y => { if (y) frDo('fr_set', { rid: b.dataset.r, do: 'remove' }); }); break;
      case 'frch': S.lvGame = null; livePick(b.dataset.p, b.dataset.n); break;
      case 'pfedit': S.pfEditing = true; S.pfEdit = null; render(); break;
      case 'pfeditx': S.pfEditing = false; S.pfEdit = null; render(); break;
      case 'pfboard': stopTimers(); S.boardMode = b.dataset.m; S.board = null; S.boardErr = false; go('board'); break;
      case 'pfgame': stopTimers(); S[b.dataset.m + 'Board'] = null; go(b.dataset.m === 'cs' ? 'cs' : 'ck'); break;
      case 'tnstart': tnControl('start'); break;
      case 'tnretry': tnControl('retry'); break;
      case 'tnmore': tnControl('more'); break;
      case 'bdpick': bdPicker(); break;
      case 'xotab': S.xoTab = b.dataset.t; clearInterval(S.xoLobbyTimer); S.xoLobbyTimer = null; renderXo(); tourHook(); break;
      case 'xolvl': S.xoLevel = b.dataset.l; store.set('xoLevel', S.xoLevel); renderXo(); break;
      case 'xostart': crStart('xo', () => xoLocalStart()); break;
      case 'xocell': if (S.xo) xoSend(Number(b.dataset.i)); else xoLocalTap(Number(b.dataset.i)); break;
      case 'xoagain': crStart('xo', () => xoLocalStart(true)); break;
      case 'xolevels': S.xoLocal = null; renderXo(); break;
      case 'xoresign': xoResign(); break;
      case 'sndtog': SFX.set(!SFX.on()); bdToolsRefresh(); SFX.play('ding'); break;
      case 'tnend': tnControl('end'); break;
      case 'tnnew': tnNew(tnK(b.dataset.g)); break;
      case 'tnjoin': tnJoin(b.dataset.id); break;
      case 'tnback': tnEnter(b.dataset.id); break;
      case 'tnroom': tnShowRoom(); break;
      case 'tnwatch': if (b.dataset.g && tnFindGame(b.dataset.g)) { S.watch = b.dataset.g; S.screen = 'watch'; render(); } break;
      case 'tnmygame': if (S.tn && S.tn.myGame) { S.tnOpened.add(S.tn.myGame.id); const mg = S.tn.myGame; if (mg.game === 'xo') { if (!S.xo || S.xo.id !== mg.id) S.xo = xoFromServer(mg); S.xoLocal = null; go('xo'); } else if (mg.game === 'cs') csOpen(mg); else ckOpen(mg); } break;
      case 'tnleave': tnLeave(); break;
      case 'tnshare': tnShare(); break;
      case 'tncopy': tnCopy(); break;
      case 'tnagain': { const k = S.tn ? tnK(S.tn.game) : 'ck'; tnClear(); S[k + 'Tab'] = 'tn'; S[k] = null; S[k + 'Lobby'] = null; go(k); break; }
      case 'share': share(); break;
      case 'daily': dailyOpen(); break;
      case 'mictest': micTest(); break;
      case 'live': S.lvGame = null; liveOpen(); break;
      case 'glive': S.lvGame = LIVE_GAMES.includes(b.dataset.g) ? b.dataset.g : null; liveOpen(); break;
      case 'lvpick': livePick(b.dataset.p, b.dataset.n); break;
      case 'lvwatch': if (S.wg[b.dataset.g]) { S.lvWatch = b.dataset.g; go('lwatch'); } break;
      case 'lvinvite': liveInvite(); break;
      case 'dstart': dailyStart(); break;
      case 'dretry': dailySubmit(); break;
      case 'dshare': dailyShare(); break;
      case 'notify': setNotify(b.dataset.on === '1'); break;
      case 'pick': {
        const i = +b.dataset.i;
        S.answers[S.idx] = i;
        if (S.mode === 'practice') haptic('notificationOccurred', i === S.items[S.idx].answer ? 'success' : 'error');
        else haptic('selectionChanged');
        renderTest();
        if (S.mode !== 'practice' && S.idx < S.items.length - 1) {
          clearTimeout(S.advance);
          const at = S.idx;
          S.advance = setTimeout(() => { if (S.screen === 'test' && S.idx === at) { S.idx++; renderTest(); window.scrollTo(0, 0); } }, 260);
        }
        break;
      }
      case 'next':
        if (S.idx === S.items.length - 1) { finish(); break; }
        S.idx++; S.revealed = false; renderTest(); window.scrollTo(0, 0); break;
      case 'prev': if (S.idx > 0) { S.idx--; renderTest(); window.scrollTo(0, 0); } break;
      case 'finish': {
        const k = S.answers.filter(a => a === null).length;
        if (k) confirmBox(t('unansweredQ', { k }), ok => { if (ok) finish(); });
        else finish();
        break;
      }
    }
  });

  if (tg) {
    tg.ready();
    if (tg.expand) tg.expand();
    if (tg.BackButton) tg.BackButton.onClick(goBack);
    document.documentElement.classList.add('in-tg');
  }
  applyTheme();
  if (tg && tg.onEvent) tg.onEvent('themeChanged', () => { if (S.theme === 'auto') { applyTheme(); render(); } });
  // Where the app was opened to go: a tournament invite (?tn= / startapp=tn_), a tournament game from a bot
  // message (?ck= / ?cs=), a section (?go=). Old friend-game links (startapp=ck_ / cs_) say that mode is gone.
  // Returns true if it went somewhere.
  // the start parameter of the link the app was opened with (t.me/IQvsAIbot?startapp=...)
  function startParam() {
    const ip = (window.Telegram && window.Telegram.WebView && window.Telegram.WebView.initParams) || {};
    const rawStart = () => { if (ip.tgWebAppStartParam) return String(ip.tgWebAppStartParam); const m = (location.hash + '&' + location.search).match(/[#?&]tgWebAppStartParam=([^&]*)/); try { return m ? decodeURIComponent(m[1]) : ''; } catch (e) { return ''; } };
    return String((tg && tg.initDataUnsafe && tg.initDataUnsafe.start_param) || rawStart() || '');
  }
  function routeStart() {
    const sp = startParam();
    if (S.routed) return false;   // only once per opening
    S.routed = true;
    const q = new URLSearchParams(location.search);
    const tn = (q.get('tn') || (sp.startsWith('tn_') ? sp.slice(3) : '')).match(/^[a-z0-9]{8}$/);
    if (tn) {
      if (initData) tnJoin(tn[0]); else { go('games'); toast(t('ckNeedTg')); }
      return true;
    }
    const old = sp.match(/^(ck|cs)_[a-z0-9]{8}$/);
    if (old) { S[old[1] + 'Tab'] = 'tn'; go(old[1]); toast(t('ckGone')); return true; }
    const xq = (q.get('xo') || '').match(/^[a-z0-9]{8}$/);
    if (xq) {
      S.xoTab = 'tn'; S.screen = 'xo';
      if (initData) xoOpen(xq[0]); else { render(); toast(t('ckNeedTg')); }
      return true;
    }
    const cs = (q.get('cs') || '').match(/^[a-z0-9]{8}$/);
    if (cs) {
      S.csTab = 'tn'; S.screen = 'cs';
      if (initData) csStartOnline('cs_join', { id: cs[0] }); else { render(); toast(t('ckNeedTg')); }
      return true;
    }
    const m = (q.get('ck') || '').match(/^[a-z0-9]{8}$/);
    if (m) {
      S.ckTab = 'tn'; S.screen = 'ck';
      if (initData) ckStartOnline('ck_join', { id: m[0] }); else { render(); toast(t('ckNeedTg')); }
      return true;
    }
    // Buttons in the bot's section messages: ?go=test | geo | ck | cs | games | profile
    const g = q.get('go') || (sp.startsWith('go_') ? sp.slice(3) : '');
    if (g === 'test') { S.mode = 'full'; go('intro'); }
    else if (g === 'ck') { S.ckTab = 'bot'; go('ck'); }
    else if (g === 'cs') { S.csTab = 'bot'; go('cs'); }
    else if (g === 'games') go('games');
    else if (g === 'daily') dailyOpen();
    else if (g === 'mic') go('mic');
    else if (g === 'inbox') { S.nt = null; go('inbox'); ntLoad(); }
    else if (g === 'friends') { S.frTab = null; go('friends'); }
    else if (g === 'profile') go(initData ? 'profile' : 'menu');
    else if (g === 'geo' || g === 'mg') { S.geoOpen = g === 'geo'; go('tests'); const h = document.getElementById('sec-' + g); if (h) h.scrollIntoView({ block: 'start' }); }
    else return false;
    return true;
  }
  render();
  if (initData) {
    // Inside Telegram: the profile decides whether the first-open form comes first.
    dailyLoad();
    liveTick();
    frLoad();
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') liveTick(); });
    pfLoad().then(() => {
      if (S.pfState === 'ok' && !S.pf) { S.ob = null; go('onboard'); }
      else if (!routeStart() && S.screen === 'menu' && S.pf) render();   // the home screen now has the profile hub
    });
  } else routeStart();
  setTimeout(maybeAskNotify, 1200);
})();
