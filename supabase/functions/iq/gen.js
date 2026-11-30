/* IQ test item generators.
   Every call builds a brand-new question from rules, so each attempt is different,
   while the test structure (type + difficulty at each position) stays fixed so that
   scores from different attempts can be compared on one norm. */
(function (root) {
  'use strict';

  const int = (rng, a, b) => a + Math.floor(rng() * (b - a + 1));
  const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
  function shuffle(rng, arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* ---------- 1. Figure matrices (Raven-style) ---------- */
  const DOMAIN = {
    shape: ['circle', 'square', 'triangle', 'diamond', 'hexagon'],
    count: [1, 2, 3, 4],
    fill: ['empty', 'striped', 'solid'],
    mark: ['none', 'dot', 'bar']
  };
  const ATTRS = ['shape', 'count', 'fill', 'mark'];

  function ruleValue(rule, r, c) {
    switch (rule.type) {
      case 'const': return rule.v;
      case 'row': return rule.vals[r];
      case 'dist': return rule.vals[(c + rule.shift * r) % 3];
      case 'prog': return rule.starts[r] + c;
    }
  }

  function makeRule(attr, type, rng, shift) {
    if (type === 'prog') return { type, starts: [0, 1, 2].map(() => int(rng, 1, 2)) };
    const vals = shuffle(rng, DOMAIN[attr]).slice(0, 3);
    if (type === 'row') return { type, vals };
    return { type: 'dist', vals, shift };
  }

  function genMatrix(level, rng) {
    const vary = shuffle(rng, ATTRS).slice(0, level);
    const shifts = shuffle(rng, [1, 2]);
    let shiftIdx = 0;
    let forcedDist = level >= 4 ? 2 : level === 3 ? 1 : 0;
    const rules = {};
    vary.forEach(a => {
      let type;
      if (forcedDist > 0) { type = 'dist'; forcedDist--; }
      else if (level === 1) type = a === 'count' && rng() < 0.5 ? 'prog' : 'row';
      else type = pick(rng, a === 'count' ? ['row', 'prog', 'dist'] : ['row', 'dist']);
      rules[a] = makeRule(a, type, rng, type === 'dist' ? shifts[shiftIdx++ % 2] : 0);
    });
    ATTRS.forEach(a => { if (!rules[a]) rules[a] = { type: 'const', v: pick(rng, DOMAIN[a]) }; });

    const cells = [];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      const cell = {};
      ATTRS.forEach(a => { cell[a] = ruleValue(rules[a], r, c); });
      cells.push(cell);
    }
    const ans = cells[8];

    // Balanced distractors: 3 attributes, each switched between the right and one
    // plausible wrong value. From the 8 combinations a complementary pair is dropped,
    // so every attribute shows its right value in exactly 3 of 6 options and the
    // answer cannot be found by picking the "most common" features.
    const rest = shuffle(rng, ATTRS.filter(a => !vary.includes(a)));
    const tgt = vary.concat(rest).slice(0, 3);
    const alt = {};
    tgt.forEach(a => {
      const seen = [...new Set(cells.slice(0, 8).map(x => x[a]))].filter(v => v !== ans[a]);
      let pool = seen.length ? seen : DOMAIN[a].filter(v => v !== ans[a]);
      if (a === 'count') {
        const near = pool.filter(v => Math.abs(v - ans.count) === 1);
        if (near.length) pool = near;
      }
      alt[a] = pick(rng, pool);
    });
    const drop = pick(rng, [[1, 6], [2, 5], [4, 3]]);
    const combos = shuffle(rng, [0, 1, 2, 3, 4, 5, 6, 7].filter(k => !drop.includes(k)));
    const options = combos.map(k => {
      const o = Object.assign({}, ans);
      tgt.forEach((a, i) => { if ((k >> i) & 1) o[a] = alt[a]; });
      return o;
    });
    return {
      type: 'matrix', level,
      data: { cells: cells.slice(0, 8) },
      options, answer: combos.indexOf(0),
      explain: { rules: vary.concat(ATTRS.filter(a => !vary.includes(a))).map(a => [a, rules[a].type]) }
    };
  }

  /* ---------- 2. Number series ---------- */
  const SERIES_FAMILIES = {
    1: ['arith'],
    2: ['geom', 'arithNeg', 'square'],
    3: ['second', 'alt', 'inter'],
    4: ['fib', 'dbl', 'sqdiff', 'altmul']
  };

  function genSeries(level, rng) {
    const show = level >= 3 ? 6 : 5, N = show + 1;
    const fam = pick(rng, SERIES_FAMILIES[level]);
    const seq = [];
    let params = {};
    switch (fam) {
      case 'arith': { const a = int(rng, 1, 20), d = int(rng, 2, 9); params = { d }; for (let i = 0; i < N; i++) seq.push(a + d * i); break; }
      case 'arithNeg': { const d = int(rng, 3, 9), a = int(rng, d * N + 5, d * N + 40); params = { d }; for (let i = 0; i < N; i++) seq.push(a - d * i); break; }
      case 'geom': { let v = int(rng, 1, 4); const r = int(rng, 2, 3); params = { r }; for (let i = 0; i < N; i++) { seq.push(v); v *= r; } break; }
      case 'square': { const n0 = int(rng, 1, 4), c = pick(rng, [-1, 0, 1, 2, 3]); params = { c, n0 }; for (let i = 0; i < N; i++) seq.push((n0 + i) ** 2 + c); break; }
      case 'second': { let v = int(rng, 1, 10); const d0 = int(rng, 1, 4), k = int(rng, 1, 3); params = { k }; for (let i = 0; i < N; i++) { seq.push(v); v += d0 + k * i; } break; }
      case 'alt': { let v = int(rng, 10, 30); const a = int(rng, 3, 9), b = int(rng, 1, a - 1); params = { a, b }; for (let i = 0; i < N; i++) { seq.push(v); v += i % 2 === 0 ? a : -b; } break; }
      case 'inter': { const s1 = int(rng, 1, 10), a = int(rng, 2, 5), s2 = int(rng, 20, 40); let b = int(rng, 1, 6); if (b === a) b = a + 1; params = { a, b }; for (let i = 0; i < N; i++) { const j = i >> 1; seq.push(i % 2 === 0 ? s1 + a * j : s2 + b * j); } break; }
      case 'fib': { let x = int(rng, 1, 5), y = int(rng, 1, 6); for (let i = 0; i < N; i++) { seq.push(x); const z = x + y; x = y; y = z; } break; }
      case 'dbl': { let v = int(rng, 1, 5); const c = int(rng, 1, 3); params = { c }; for (let i = 0; i < N; i++) { seq.push(v); v = 2 * v + c; } break; }
      case 'sqdiff': { let v = int(rng, 1, 10); for (let i = 0; i < N; i++) { seq.push(v); v += (i + 1) ** 2; } break; }
      case 'altmul': { let v = int(rng, 1, 4); const m = int(rng, 2, 3), a = int(rng, 1, 5); params = { m, a }; for (let i = 0; i < N; i++) { seq.push(v); v = i % 2 === 0 ? v * m : v + a; } break; }
    }
    const ans = seq[N - 1], shown = seq.slice(0, show);
    const last = shown[show - 1], prev = shown[show - 2];
    const naive = last + (last - prev);
    const wrong = [];
    const add = v => { if (v >= 0 && v !== ans && !wrong.includes(v)) wrong.push(v); };
    add(naive);
    shuffle(rng, [ans + 1, ans - 1, ans + 2, ans - 2, ans + (last - prev), ans - (last - prev), shown[show - 2] + last, ans + 10]).forEach(add);
    const options = shuffle(rng, [ans].concat(wrong.slice(0, 3)));
    return { type: 'series', level, data: { shown }, options, answer: options.indexOf(ans), explain: { fam, params } };
  }

  /* ---------- 3. Polyomino helpers (rotation, odd-one-out) ---------- */
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  function norm(cs) {
    const mx = Math.min(...cs.map(p => p[0])), my = Math.min(...cs.map(p => p[1]));
    return cs.map(p => [p[0] - mx, p[1] - my]).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  }
  const key = cs => norm(cs).map(p => p.join(',')).join(';');
  const rot = cs => norm(cs.map(([x, y]) => [-y, x]));       // 90° clockwise on screen
  const mir = cs => norm(cs.map(([x, y]) => [-x, y]));
  function rotN(cs, n) { let c = norm(cs); for (let i = 0; i < n; i++) c = rot(c); return c; }
  const rotKeys = cs => [0, 1, 2, 3].map(n => key(rotN(cs, n)));
  const cls = cs => rotKeys(cs).sort()[0];
  const fits = cs => Math.max(...cs.map(p => p[0])) <= 3 && Math.max(...cs.map(p => p[1])) <= 3;

  function connected(cs) {
    const set = new Set(cs.map(p => p.join(',')));
    const seen = new Set([cs[0].join(',')]), st = [cs[0]];
    while (st.length) {
      const [x, y] = st.pop();
      for (const [dx, dy] of DIRS) {
        const k = (x + dx) + ',' + (y + dy);
        if (set.has(k) && !seen.has(k)) { seen.add(k); st.push([x + dx, y + dy]); }
      }
    }
    return seen.size === cs.length;
  }

  function polyomino(n, rng) {
    const cs = [[0, 0]];
    const has = (x, y) => cs.some(p => p[0] === x && p[1] === y);
    while (cs.length < n) {
      const [x, y] = pick(rng, cs), [dx, dy] = pick(rng, DIRS);
      if (!has(x + dx, y + dy)) cs.push([x + dx, y + dy]);
    }
    return norm(cs);
  }

  function chiralShape(n, rng, asym) {
    for (let t = 0; t < 2000; t++) {
      const s = polyomino(n, rng);
      if (!fits(s) || cls(s) === cls(mir(s))) continue;
      if (asym && new Set(rotKeys(s)).size < 4) continue;
      return s;
    }
    throw new Error('no chiral shape');
  }

  // Same size, one cell moved, belonging to neither the shape's nor its mirror's class.
  function nearShape(s, rng) {
    const bad = new Set([cls(s), cls(mir(s))]);
    for (let t = 0; t < 500; t++) {
      const i = int(rng, 0, s.length - 1);
      const rest = s.filter((_, j) => j !== i);
      if (!connected(rest)) continue;
      const [x, y] = pick(rng, rest), [dx, dy] = pick(rng, DIRS);
      const p = [x + dx, y + dy];
      if (rest.some(q => q[0] === p[0] && q[1] === p[1])) continue;
      if (p[0] === s[i][0] && p[1] === s[i][1]) continue;
      const cand = norm(rest.concat([p]));
      if (!fits(cand) || bad.has(cls(cand))) continue;
      return cand;
    }
    return null;
  }

  function genRotation(level, rng) {
    const s = chiralShape(level + 3, rng, false);
    const ks = shuffle(rng, [1, 2, 3]);
    let k = ks.find(q => key(rotN(s, q)) !== key(s));
    if (k === undefined) k = ks[0];
    const correct = rotN(s, k);
    const used = new Set([key(correct), key(s)]);
    let wrong = [];
    const m = mir(s);
    shuffle(rng, [0, 1, 2, 3]).forEach(j => {
      const w = rotN(m, j), kk = key(w);
      if (!used.has(kk)) { used.add(kk); wrong.push(w); }
    });
    wrong = wrong.slice(0, 3);
    let near = false;
    while (wrong.length < 3 || (level >= 4 && !near)) {
      const ns = nearShape(s, rng);
      if (!ns) break;
      const w = rotN(ns, int(rng, 0, 3));
      if (used.has(key(w))) continue;
      used.add(key(w));
      if (wrong.length >= 3) wrong[2] = w; else wrong.push(w);
      near = true;
    }
    const options = shuffle(rng, [correct].concat(wrong));
    return {
      type: 'rotation', level, data: { shape: s }, options,
      answer: options.findIndex(o => key(o) === key(correct)),
      explain: { deg: k * 90, near }
    };
  }

  /* ---------- 4. Odd one out ---------- */
  function genOdd(level, rng) {
    const odd = int(rng, 0, 3);
    let options, fam;
    if (level === 1) {
      fam = 'count';
      const shapes = shuffle(rng, DOMAIN.shape).slice(0, 4);
      const n = int(rng, 1, 4); let m; do { m = int(rng, 1, 4); } while (m === n);
      const f = shuffle(rng, DOMAIN.fill);
      const fills = shuffle(rng, [f[0], f[0], f[1], f[1]]);
      options = shapes.map((sh, i) => ({ kind: 'cell', at: { shape: sh, count: i === odd ? m : n, fill: fills[i], mark: 'none' } }));
      return { type: 'odd', level, data: {}, options, answer: odd, explain: { fam, n, m } };
    }
    if (level === 2) {
      fam = 'sides';
      const polys = shuffle(rng, [['triangle', 3], ['square', 4], ['pentagon', 5], ['hexagon', 6]]);
      options = polys.map(([shape, sides], i) => ({ kind: 'dots', shape, dots: i === odd ? sides + pick(rng, [-1, 1]) : sides }));
      return { type: 'odd', level, data: {}, options, answer: odd, explain: { fam } };
    }
    fam = 'chiral';
    const s = chiralShape(level === 3 ? 5 : 6, rng, true);
    const ks = shuffle(rng, [0, 1, 2, 3]);
    let r = 0;
    options = [0, 1, 2, 3].map(i => ({ kind: 'poly', cells: i === odd ? rotN(mir(s), int(rng, 0, 3)) : rotN(s, ks[r++]) }));
    return { type: 'odd', level, data: {}, options, answer: odd, explain: { fam } };
  }

  /* ---------- 5. Symbol equations ---------- */
  function genAlgebra(level, rng) {
    const [A, B, C] = shuffle(rng, ['▲', '●', '■', '◆']);
    let eqs, ans, vals;
    if (level === 1) {
      const a = int(rng, 2, 12), k = int(rng, 2, 3);
      const lhs = []; for (let i = 0; i < k; i++) { if (i) lhs.push('+'); lhs.push(A); }
      eqs = [lhs.concat(['=', k * a])]; ans = a; vals = [[A, a]];
    } else if (level === 2) {
      const a = int(rng, 2, 9); let b = int(rng, 2, 12); if (b === a) b++;
      eqs = [[A, '+', A, '=', 2 * a], [A, '+', B, '=', a + b]]; ans = b; vals = [[A, a], [B, b]];
    } else if (level === 3) {
      const a = int(rng, 2, 9), b = int(rng, 3, 12), c = int(rng, 1, b - 1);
      eqs = [[A, '×', A, '=', a * a], [A, '+', B, '=', a + b], [B, '−', C, '=', b - c]]; ans = c; vals = [[A, a], [B, b], [C, c]];
    } else {
      const a = int(rng, 4, 12), b = int(rng, 2, a - 1), c = int(rng, 2, 9);
      eqs = [[A, '+', B, '=', a + b], [A, '−', B, '=', a - b], [B, '×', C, '=', b * c]]; ans = c; vals = [[A, a], [B, b], [C, c]];
    }
    const ask = vals[vals.length - 1][0];
    const wrong = [];
    const add = v => { if (v > 0 && v !== ans && !wrong.includes(v)) wrong.push(v); };
    vals.slice(0, -1).forEach(v => add(v[1]));
    shuffle(rng, [ans + 1, ans - 1, ans + 2, ans * 2, ans + 3]).forEach(add);
    const options = shuffle(rng, [ans].concat(wrong.slice(0, 3)));
    return { type: 'algebra', level, data: { eqs, ask }, options, answer: options.indexOf(ans), explain: { vals } };
  }

  /* ---------- 6. Working memory (practice only) ---------- */
  function genMemory(level, rng) {
    const n = { 1: 4, 2: 5, 3: 5, 4: 6 }[level], reverse = level >= 3;
    const d = [];
    while (d.length < n) { const x = int(rng, 0, 9); if (x !== d[d.length - 1]) d.push(x); }
    const target = reverse ? d.slice().reverse() : d.slice();
    const tk = target.join('');
    const vars = [];
    const add = v => { const k = v.join(''); if (k !== tk && !vars.some(x => x.join('') === k)) vars.push(v); };
    if (reverse) add(d.slice());
    for (let t = 0; t < 60 && vars.length < 3; t++) {
      const v = target.slice(), r = rng();
      if (r < 0.4) { const i = int(rng, 0, n - 2); const q = v[i]; v[i] = v[i + 1]; v[i + 1] = q; }
      else if (r < 0.75) { const i = int(rng, 0, n - 1); let x; do { x = int(rng, 0, 9); } while (x === v[i]); v[i] = x; }
      else { const i = int(rng, 0, n - 3), j = int(rng, i + 2, n - 1); const q = v[i]; v[i] = v[j]; v[j] = q; }
      add(v);
    }
    const options = shuffle(rng, [target].concat(vars.slice(0, 3)));
    return {
      type: 'memory', level, data: { digits: d, reverse, showMs: 1000 + 700 * n },
      options, answer: options.findIndex(o => o.join('') === tk), explain: { digits: d }
    };
  }

  /* ---------- Test forms ---------- */
  const GEN = { matrix: genMatrix, series: genSeries, rotation: genRotation, odd: genOdd, algebra: genAlgebra, memory: genMemory };
  const LETTER = { m: 'matrix', s: 'series', r: 'rotation', o: 'odd', a: 'algebra' };
  const FORMS = {
    // Fixed structure: the same type and difficulty at every position, new content each time.
    full: 'm1 s1 a1 r1 m1 o1 m2 s2 r2 m2 a2 o2 m2 s2 m3 r3 a3 m3 s3 o3 m3 r3 s3 m3 m4 a4 o4 m4 r4 s4 m4 a4',
    quick: 'm1 s1 a1 m2 r2 o2 s2 m3 a3 r3 m3 o3 s3 m4 a4 m4'
  };
  const MINUTES = { full: 25, quick: 12 };
  const PRACTICE_LEVELS = [1, 1, 2, 2, 2, 3, 3, 3, 4, 4];

  function generate(type, level, rng) { return GEN[type](level, rng || Math.random); }

  function buildTest(mode, rng) {
    rng = rng || Math.random;
    return FORMS[mode].split(' ').map(code => generate(LETTER[code[0]], +code[1], rng));
  }

  function buildPractice(type, rng) {
    rng = rng || Math.random;
    return PRACTICE_LEVELS.map(l => generate(type, l, rng));
  }

  const api = {
    generate, buildTest, buildPractice, FORMS, MINUTES, TYPES: Object.keys(GEN),
    _: { key, cls, mir, rotN, ruleValue, ATTRS, DOMAIN }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (typeof globalThis !== 'undefined' ? globalThis : root).IQGen = api;
})(this);
