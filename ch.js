/* Chess: rules engine and computer player.
   Board: 64 cells, index = row * 8 + col, row 0 = rank 8 (top), so a8 = 0, h8 = 7, a1 = 56, h1 = 63.
   Pieces: 0 empty; white 1 pawn, 2 knight, 3 bishop, 4 rook, 5 queen, 6 king; black the same, negative.
   A position (state) is plain JSON, so the server can store it:
     { b: [64], t: 1 | -1 (side to move), c: castling bits (1 white O-O, 2 white O-O-O, 4 black O-O, 8 black O-O-O),
       ep: en-passant target cell or -1, h: half-moves since the last capture or pawn move, rep: [position keys] }
   Moves: { from, to, promo? (2..5) }. Full rules: castling (not out of, through or into check), en passant,
   promotion, check, checkmate, stalemate, 50-move rule, threefold repetition, insufficient material. */
(function (root) {
  'use strict';
  const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
  const KN = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  const KG = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]], ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const on = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
  const sgn = p => (p > 0 ? 1 : p < 0 ? -1 : 0);
  // Castling rights lost when a piece leaves or arrives on these cells.
  const CMASK = new Array(64).fill(15);
  CMASK[60] = 15 & ~3; CMASK[63] = 15 & ~1; CMASK[56] = 15 & ~2;
  CMASK[4] = 15 & ~12; CMASK[7] = 15 & ~4; CMASK[0] = 15 & ~8;

  function initial() {
    const b = new Array(64).fill(0), back = [R, N, B, Q, K, B, N, R];
    for (let c = 0; c < 8; c++) { b[c] = -back[c]; b[8 + c] = -P; b[48 + c] = P; b[56 + c] = back[c]; }
    const s = { b, t: 1, c: 15, ep: -1, h: 0, rep: [] };
    s.rep = [key(s)];
    return s;
  }

  // Is cell `sq` attacked by side `by`?
  function attacked(b, sq, by) {
    const r0 = sq >> 3, c0 = sq & 7;
    const pr = r0 + by;                       // white pawns attack upwards: they stand one row below (r + 1)
    if (pr >= 0 && pr < 8) {
      if (c0 > 0 && b[pr * 8 + c0 - 1] === P * by) return true;
      if (c0 < 7 && b[pr * 8 + c0 + 1] === P * by) return true;
    }
    for (const [dr, dc] of KN) { const r = r0 + dr, c = c0 + dc; if (on(r, c) && b[r * 8 + c] === N * by) return true; }
    for (const [dr, dc] of KG) { const r = r0 + dr, c = c0 + dc; if (on(r, c) && b[r * 8 + c] === K * by) return true; }
    for (const [dr, dc] of DIAG) {
      let r = r0 + dr, c = c0 + dc;
      while (on(r, c)) { const p = b[r * 8 + c]; if (p) { if (p === B * by || p === Q * by) return true; break; } r += dr; c += dc; }
    }
    for (const [dr, dc] of ORTH) {
      let r = r0 + dr, c = c0 + dc;
      while (on(r, c)) { const p = b[r * 8 + c]; if (p) { if (p === R * by || p === Q * by) return true; break; } r += dr; c += dc; }
    }
    return false;
  }
  const kingAt = (b, side) => b.indexOf(K * side);
  const inCheck = (s, side) => { const k = kingAt(s.b, side === undefined ? s.t : side); return k >= 0 && attacked(s.b, k, -(side === undefined ? s.t : side)); };

  // Pseudo-legal moves (may leave own king in check). k: 0 normal, 1 double pawn push, 2 en passant, 3 O-O, 4 O-O-O.
  function pseudo(b, t, c, ep, out) {
    for (let i = 0; i < 64; i++) {
      const p = b[i]; if (!p || sgn(p) !== t) continue;
      const a = p * t, r0 = i >> 3, c0 = i & 7;
      if (a === P) {
        const r1 = r0 - t, last = t === 1 ? 0 : 7, start = t === 1 ? 6 : 1;
        const push = (to, cap, k) => {
          if ((to >> 3) === last) for (const pr of [Q, R, B, N]) out.push({ from: i, to, promo: pr, cap, k });
          else out.push({ from: i, to, cap, k });
        };
        if (r1 >= 0 && r1 < 8) {
          const f = r1 * 8 + c0;
          if (!b[f]) {
            push(f, 0, 0);
            const f2 = (r0 - 2 * t) * 8 + c0;
            if (r0 === start && !b[f2]) out.push({ from: i, to: f2, cap: 0, k: 1 });
          }
          for (const dc of [-1, 1]) {
            const cc = c0 + dc; if (cc < 0 || cc > 7) continue;
            const to = r1 * 8 + cc, q = b[to];
            if (q && sgn(q) === -t) push(to, q, 0);
            else if (to === ep) out.push({ from: i, to, cap: -P * t, k: 2 });
          }
        }
      } else if (a === N || a === K) {
        for (const [dr, dc] of (a === N ? KN : KG)) {
          const r = r0 + dr, cc = c0 + dc; if (!on(r, cc)) continue;
          const to = r * 8 + cc, q = b[to];
          if (!q || sgn(q) === -t) out.push({ from: i, to, cap: q, k: 0 });
        }
        if (a === K && i === (t === 1 ? 60 : 4)) {
          const kSide = t === 1 ? 1 : 4, qSide = t === 1 ? 2 : 8;
          if ((c & kSide) && !b[i + 1] && !b[i + 2] && b[i + 3] === R * t &&
              !attacked(b, i, -t) && !attacked(b, i + 1, -t) && !attacked(b, i + 2, -t)) out.push({ from: i, to: i + 2, cap: 0, k: 3 });
          if ((c & qSide) && !b[i - 1] && !b[i - 2] && !b[i - 3] && b[i - 4] === R * t &&
              !attacked(b, i, -t) && !attacked(b, i - 1, -t) && !attacked(b, i - 2, -t)) out.push({ from: i, to: i - 2, cap: 0, k: 4 });
        }
      } else {
        const dirs = a === B ? DIAG : a === R ? ORTH : DIAG.concat(ORTH);
        for (const [dr, dc] of dirs) {
          let r = r0 + dr, cc = c0 + dc;
          while (on(r, cc)) {
            const to = r * 8 + cc, q = b[to];
            if (!q) out.push({ from: i, to, cap: 0, k: 0 });
            else { if (sgn(q) === -t) out.push({ from: i, to, cap: q, k: 0 }); break; }
            r += dr; cc += dc;
          }
        }
      }
    }
    return out;
  }

  // Plays move m on a mutable position {b, t, c, ep, h}; returns what is needed to take it back.
  function make(pos, m) {
    const b = pos.b, p = b[m.from];
    const u = { c: pos.c, ep: pos.ep, h: pos.h, moved: p, capd: b[m.to], capAt: m.to };
    b[m.to] = m.promo ? m.promo * pos.t : p; b[m.from] = 0;
    if (m.k === 2) { u.capAt = m.to + 8 * pos.t; u.capd = b[u.capAt]; b[u.capAt] = 0; }
    else if (m.k === 3) { b[m.from + 1] = b[m.from + 3]; b[m.from + 3] = 0; }
    else if (m.k === 4) { b[m.from - 1] = b[m.from - 4]; b[m.from - 4] = 0; }
    pos.c &= CMASK[m.from] & CMASK[m.to];
    pos.ep = m.k === 1 ? (m.from + m.to) >> 1 : -1;
    pos.h = (Math.abs(p) === P || u.capd) ? 0 : pos.h + 1;
    pos.t = -pos.t;
    return u;
  }
  function unmake(pos, m, u) {
    const b = pos.b;
    pos.t = -pos.t;
    b[m.from] = u.moved; b[m.to] = 0;
    if (m.k === 2) b[u.capAt] = u.capd; else b[m.to] = u.capd;
    if (m.k === 3) { b[m.from + 3] = b[m.from + 1]; b[m.from + 1] = 0; }
    else if (m.k === 4) { b[m.from - 4] = b[m.from - 1]; b[m.from - 1] = 0; }
    pos.c = u.c; pos.ep = u.ep; pos.h = u.h;
  }

  function legalOn(pos) {
    const out = [], t = pos.t;
    for (const m of pseudo(pos.b, t, pos.c, pos.ep, [])) {
      const u = make(pos, m);
      const k = kingAt(pos.b, t);
      if (!attacked(pos.b, k, -t)) out.push(m);
      unmake(pos, m, u);
    }
    return out;
  }
  const work = s => ({ b: s.b.slice(), t: s.t, c: s.c, ep: s.ep, h: s.h });

  /** Legal moves of the side to move. */
  function moves(s) { return legalOn(work(s)).map(m => (m.promo ? { from: m.from, to: m.to, promo: m.promo, k: m.k, cap: m.cap } : { from: m.from, to: m.to, k: m.k, cap: m.cap })); }

  // Repetition key: placement, side, castling, and the en-passant cell only when a capture there is possible.
  function key(s) {
    let ep = -1;
    if (s.ep >= 0) {
      const r = (s.ep >> 3) + s.t, c = s.ep & 7;
      if ((c > 0 && s.b[r * 8 + c - 1] === P * s.t) || (c < 7 && s.b[r * 8 + c + 1] === P * s.t)) ep = s.ep;
    }
    return s.b.map(x => 'kqrbnp.PNBRQK'[x + 6]).join('') + (s.t === 1 ? 'w' : 'b') + s.c + ':' + ep;
  }

  /** Finds the legal move matching {from, to, promo} (promo defaults to queen) or null. */
  function find(s, from, to, promo) {
    const ms = moves(s).filter(m => m.from === from && m.to === to);
    if (!ms.length) return null;
    if (ms.length === 1) return ms[0];
    return ms.find(m => m.promo === (promo || Q)) || null;
  }

  /** New position after a legal move (does not check legality: use find() first). */
  function apply(s, m) {
    const pos = work(s);
    make(pos, m);
    const n = { b: pos.b, t: pos.t, c: pos.c, ep: pos.ep, h: pos.h, rep: [] };
    n.rep = (pos.h === 0 ? [] : (s.rep || []).slice(-100)).concat(key(n));
    return n;
  }

  function insufficient(b) {
    const minors = [];
    for (let i = 0; i < 64; i++) {
      const a = Math.abs(b[i]);
      if (a === P || a === R || a === Q) return false;
      if (a === N || a === B) minors.push([a, ((i >> 3) + (i & 7)) & 1]);
    }
    if (minors.length <= 1) return true;
    return minors.every(m => m[0] === B) && minors.every(m => m[1] === minors[0][1]);   // bishops all on one colour
  }

  /** null while the game goes on, else { result: 1 white wins | -1 black wins | 0 draw, reason }. */
  function status(s) {
    if (!moves(s).length) return inCheck(s) ? { result: -s.t, reason: 'mate' } : { result: 0, reason: 'stalemate' };
    if (insufficient(s.b)) return { result: 0, reason: 'material' };
    if (s.h >= 100) return { result: 0, reason: 'fifty' };
    const k = s.rep && s.rep[s.rep.length - 1];
    if (k && s.rep.filter(x => x === k).length >= 3) return { result: 0, reason: 'repetition' };
    return null;
  }

  /** Reads a FEN position (used by tests). */
  function fromFen(fen) {
    const [pl, side, cas, ep, h] = fen.trim().split(/\s+/), b = [];
    for (const ch of pl.replace(/\//g, '')) {
      if (/\d/.test(ch)) for (let i = 0; i < +ch; i++) b.push(0);
      else { const v = 'pnbrqk'.indexOf(ch.toLowerCase()) + 1; b.push(ch === ch.toUpperCase() ? v : -v); }
    }
    let c = 0;
    if (cas && cas !== '-') { if (cas.includes('K')) c |= 1; if (cas.includes('Q')) c |= 2; if (cas.includes('k')) c |= 4; if (cas.includes('q')) c |= 8; }
    const e = ep && ep !== '-' ? (8 - +ep[1]) * 8 + (ep.charCodeAt(0) - 97) : -1;
    const s = { b, t: side === 'b' ? -1 : 1, c, ep: e, h: +(h || 0), rep: [] };
    s.rep = [key(s)];
    return s;
  }
  function perft(s, depth) {
    const pos = work(s);
    const go = d => {
      const ms = legalOn(pos);
      if (d === 1) return ms.length;
      let n = 0;
      for (const m of ms) { const u = make(pos, m); n += go(d - 1); unmake(pos, m, u); }
      return n;
    };
    return depth ? go(depth) : 1;
  }

  /* ---------- computer player ---------- */
  const VAL = [0, 100, 320, 330, 500, 900, 0];
  // Piece-square tables from white's side, row 0 = rank 8 (Simplified Evaluation Function, T. Michniewski).
  const PST = {
    1: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5,
      0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
    2: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30,
      -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
    3: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10,
      -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
    4: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5,
      -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
    5: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5,
      0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
    6: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30,
      -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
    7: [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30,
      -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50]
  };
  function evaluate(pos) {
    const b = pos.b;
    let s = 0, mat = 0;
    for (let i = 0; i < 64; i++) { const a = Math.abs(b[i]); if (a && a !== P && a !== K) mat += VAL[a]; }
    const endgame = mat <= 1300;                       // kings come out once most pieces are gone
    for (let i = 0; i < 64; i++) {
      const p = b[i]; if (!p) continue;
      const a = Math.abs(p), tab = PST[a === K && endgame ? 7 : a];
      if (p > 0) s += VAL[a] + tab[i];
      else s -= VAL[a] + tab[(7 - (i >> 3)) * 8 + (i & 7)];
    }
    return s * pos.t;
  }
  const MATE = 100000;
  function orderMoves(ms, b) { for (const m of ms) m.o = (m.cap ? 10 * VAL[Math.abs(m.cap)] - VAL[Math.abs(b[m.from])] + 1000 : 0) + (m.promo ? VAL[m.promo] : 0); return ms.sort((x, y) => y.o - x.o); }

  function quies(pos, alpha, beta, ctx, qd) {
    if ((++ctx.n & 2047) === 0 && Date.now() > ctx.deadline) throw ctx;
    const stand = evaluate(pos);
    if (stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
    if (qd > 6) return stand;
    let best = stand;
    const t = pos.t;
    for (const m of orderMoves(pseudo(pos.b, t, pos.c, pos.ep, []).filter(x => x.cap || x.promo === Q), pos.b)) {
      const u = make(pos, m);
      if (attacked(pos.b, kingAt(pos.b, t), -t)) { unmake(pos, m, u); continue; }
      const v = -quies(pos, -beta, -alpha, ctx, qd + 1);
      unmake(pos, m, u);
      if (v >= beta) return v;
      if (v > best) best = v;
      if (v > alpha) alpha = v;
    }
    return best;
  }
  function search(pos, depth, alpha, beta, ply, ctx) {
    if ((++ctx.n & 2047) === 0 && Date.now() > ctx.deadline) throw ctx;
    if (pos.h >= 100) return 0;
    const t = pos.t, check = attacked(pos.b, kingAt(pos.b, t), -t);
    if (depth <= 0 && !check) return quies(pos, alpha, beta, ctx, 0);
    const ms = orderMoves(pseudo(pos.b, t, pos.c, pos.ep, []), pos.b);
    let best = -Infinity, any = false;
    for (const m of ms) {
      const u = make(pos, m);
      if (attacked(pos.b, kingAt(pos.b, t), -t)) { unmake(pos, m, u); continue; }
      any = true;
      const v = -search(pos, depth - 1, -beta, -alpha, ply + 1, ctx);
      unmake(pos, m, u);
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    if (!any) return check ? -MATE + ply : 0;
    return best;
  }

  const LEVELS = { easy: { depth: 1, blunder: 0.3, ms: 400, slack: 60 }, standard: { depth: 3, blunder: 0.04, ms: 1000, slack: 15 }, hard: { depth: 8, blunder: 0, ms: 2200, slack: 0 } };

  /** Picks a move for the side to move at the given level. */
  function bestMove(s, level, rng, cap) {   // cap: optional time limit in ms (the server keeps bots fast)
    rng = rng || Math.random;
    const L = LEVELS[level] || LEVELS.standard;
    const pos = work(s), root = orderMoves(legalOn(pos), pos.b);
    if (root.length <= 1) return root[0] || null;
    if (rng() < L.blunder) return root[Math.floor(rng() * root.length)];
    const end = Date.now() + Math.min(L.ms, cap || L.ms), ctx = { n: 0, deadline: Infinity };   // depth 1 always finishes
    // A move that repeats a position twice already seen is a draw: avoid it unless losing.
    const repeats = m => { const n = apply(s, m); return (n.rep.filter(x => x === n.rep[n.rep.length - 1]).length >= 3); };
    let scored = root.map(m => ({ m, v: 0 }));
    for (let d = 1; d <= L.depth; d++) {
      if (d === 2) ctx.deadline = end;
      try {
        const next = [];
        let alpha = -Infinity;
        for (const { m } of scored) {
          const u = make(pos, m);
          const low = alpha - L.slack;
          let v = -search(pos, d - 1, -Infinity, -low, 1, ctx);   // exact scores for moves near the best
          if (alpha !== -Infinity && v <= low) v = low - 1;         // only "at most this good": keep it out of the near-best group
          unmake(pos, m, u);
          next.push({ m, v });
          if (v > alpha) alpha = v;
        }
        next.sort((x, y) => y.v - x.v);
        scored = next;
        if (Math.abs(scored[0].v) > MATE - 100) break;
      } catch (e) { if (e !== ctx) throw e; break; }
    }
    if (scored[0].v >= 0) { const nr = scored.filter(x => !repeats(x.m)); if (nr.length) scored = nr; }
    const top = scored.filter(x => x.v >= scored[0].v - L.slack);
    return top[Math.floor(rng() * top.length)].m;
  }

  const api = { initial, moves, find, apply, status, inCheck, attacked, key, fromFen, perft, bestMove, evaluate: s => evaluate(work(s)), LEVELS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (typeof globalThis !== 'undefined' ? globalThis : root).CH = api;
})(this);
