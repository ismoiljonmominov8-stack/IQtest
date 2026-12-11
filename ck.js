/* Russian checkers (shashki), 8x8: rules engine and computer player.
   Board: 64 cells, index = row * 8 + col, row 0 at the top. Only dark cells ((row + col) odd) are used.
   Pieces: 0 empty, 1 white man, 2 white king, -1 black man, -2 black king. White starts at the bottom and moves first.
   Rules: men move one step diagonally forward, capture forward AND backward; capturing is compulsory;
   a capture continues while possible; any capture sequence may be chosen (no "take the most" rule);
   kings move and capture along a whole diagonal ("flying"); after a capture a king must land on a square
   from which it can keep capturing, if such a square exists; a man that reaches the last row during a
   capture becomes a king at once and continues capturing as a king; captured pieces are removed only
   when the move ends, they can't be jumped twice and they block the way ("Turkish strike" rule). */
(function (root) {
  'use strict';
  const DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const on = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
  const side = p => (p > 0 ? 1 : p < 0 ? -1 : 0);

  function initial() {
    const b = new Array(64).fill(0);
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if ((r + c) % 2) {
      if (r < 3) b[r * 8 + c] = -1; else if (r > 4) b[r * 8 + c] = 1;
    }
    return b;
  }

  // All capture sequences for the piece on `from`. Each move: { from, to, path: [cells landed on], caps: [cells captured], king }.
  function captures(b, from) {
    const me = side(b[from]), out = [];
    const walk = (cell, king, path, caps) => {
      const r0 = cell >> 3, c0 = cell & 7;
      const found = [];   // { land, cap, king }
      for (const [dr, dc] of DIRS) {
        if (king) {
          let r = r0 + dr, c = c0 + dc;
          while (on(r, c) && b[r * 8 + c] === 0 || (on(r, c) && r * 8 + c === from)) { r += dr; c += dc; }
          if (!on(r, c)) continue;
          const cap = r * 8 + c;
          if (side(b[cap]) !== -me || caps.includes(cap)) continue;
          let lr = r + dr, lc = c + dc;
          const lands = [];
          while (on(lr, lc) && (b[lr * 8 + lc] === 0 || lr * 8 + lc === from)) { lands.push(lr * 8 + lc); lr += dr; lc += dc; }
          if (!lands.length) continue;
          // Must land where the capture can continue, if any such square exists.
          const cont = lands.filter(l => canCapFrom(b, from, l, true, me, caps.concat(cap)));
          for (const l of (cont.length ? cont : lands)) found.push({ land: l, cap, king: true });
        } else {
          const r = r0 + dr, c = c0 + dc, lr = r0 + 2 * dr, lc = c0 + 2 * dc;
          if (!on(lr, lc)) continue;
          const cap = r * 8 + c, land = lr * 8 + lc;
          if (side(b[cap]) !== -me || caps.includes(cap)) continue;
          if (b[land] !== 0 && land !== from) continue;
          const promote = (me === 1 && lr === 0) || (me === -1 && lr === 7);
          found.push({ land, cap, king: promote });
        }
      }
      if (!found.length) {
        if (caps.length) out.push({ from, to: cell, path: path.slice(), caps: caps.slice(), king });
        return;
      }
      for (const f of found) walk(f.land, f.king, path.concat(f.land), caps.concat(f.cap));
    };
    walk(from, Math.abs(b[from]) === 2, [], []);
    return out;
  }

  // Can a piece of side `me` standing on `cell` capture anything (with pieces in `caps` already taken)?
  function canCapFrom(b, from, cell, king, me, caps) {
    const r0 = cell >> 3, c0 = cell & 7;
    for (const [dr, dc] of DIRS) {
      if (king) {
        let r = r0 + dr, c = c0 + dc;
        while (on(r, c) && (b[r * 8 + c] === 0 || r * 8 + c === from)) { r += dr; c += dc; }
        if (!on(r, c)) continue;
        const cap = r * 8 + c;
        if (side(b[cap]) !== -me || caps.includes(cap)) continue;
        const lr = r + dr, lc = c + dc;
        if (on(lr, lc) && (b[lr * 8 + lc] === 0 || lr * 8 + lc === from)) return true;
      } else {
        const r = r0 + dr, c = c0 + dc, lr = r0 + 2 * dr, lc = c0 + 2 * dc;
        if (!on(lr, lc)) continue;
        const cap = r * 8 + c, land = lr * 8 + lc;
        if (side(b[cap]) === -me && !caps.includes(cap) && (b[land] === 0 || land === from)) return true;
      }
    }
    return false;
  }

  function quiet(b, from) {
    const p = b[from], me = side(p), out = [], r0 = from >> 3, c0 = from & 7;
    for (const [dr, dc] of DIRS) {
      if (Math.abs(p) === 2) {
        let r = r0 + dr, c = c0 + dc;
        while (on(r, c) && b[r * 8 + c] === 0) { out.push({ from, to: r * 8 + c, path: [r * 8 + c], caps: [], king: true }); r += dr; c += dc; }
      } else {
        if (dr !== -me) continue;   // white (1) moves up (row - 1), black down
        const r = r0 + dr, c = c0 + dc;
        if (on(r, c) && b[r * 8 + c] === 0) out.push({ from, to: r * 8 + c, path: [r * 8 + c], caps: [], king: (me === 1 && r === 0) || (me === -1 && r === 7) });
      }
    }
    return out;
  }

  /** Legal moves for `turn` (1 white, -1 black). Captures are compulsory. */
  function moves(b, turn) {
    let caps = [];
    for (let i = 0; i < 64; i++) if (side(b[i]) === turn) caps = caps.concat(captures(b, i));
    if (caps.length) return dedupe(caps);
    let q = [];
    for (let i = 0; i < 64; i++) if (side(b[i]) === turn) q = q.concat(quiet(b, i));
    return q;
  }
  // Two routes that take the same pieces and end on the same square are the same move.
  function dedupe(ms) {
    const seen = new Set(), out = [];
    for (const m of ms) { const k = m.from + ':' + m.to + ':' + m.caps.slice().sort((x, y) => x - y).join(','); if (!seen.has(k)) { seen.add(k); out.push(m); } }
    return out;
  }

  function apply(b, m) {
    const n = b.slice(), p = n[m.from];
    n[m.from] = 0;
    for (const c of m.caps) n[c] = 0;
    n[m.to] = m.king ? 2 * side(p) : p;
    return n;
  }

  /* ---------- computer player ---------- */
  const PST = new Array(64).fill(0);   // small bonus for central and advanced men
  for (let i = 0; i < 64; i++) { const c = i & 7; PST[i] = (c >= 2 && c <= 5 ? 4 : 0) + (c === 0 || c === 7 ? -2 : 0); }
  function evaluate(b, turn) {
    let s = 0, wm = 0, bm = 0;
    for (let i = 0; i < 64; i++) {
      const p = b[i]; if (!p) continue;
      const r = i >> 3;
      if (p === 1) { s += 100 + (7 - r) * 3 + PST[i] + (r === 7 ? 6 : 0); wm++; }
      else if (p === -1) { s -= 100 + r * 3 + PST[i] + (r === 0 ? 6 : 0); bm++; }
      else if (p === 2) { s += 320; wm++; }
      else { s -= 320; bm++; }
    }
    if (!wm) return turn === 1 ? -100000 : 100000;
    if (!bm) return turn === 1 ? 100000 : -100000;
    return s * turn;
  }
  function order(ms) { return ms.sort((x, y) => (y.caps.length - x.caps.length) || (y.king - x.king)); }

  function search(b, turn, depth, alpha, beta, ply, deadline, stats) {
    if ((++stats.n & 1023) === 0 && Date.now() > deadline) throw stats;
    const ms = moves(b, turn);
    if (!ms.length) return -100000 + ply;   // no move = loss
    if (depth <= 0 && !ms[0].caps.length) return evaluate(b, turn);
    if (depth <= -6) return evaluate(b, turn);   // capture chains: look a little further, but not forever
    let best = -Infinity;
    for (const m of order(ms)) {
      const v = -search(apply(b, m), -turn, depth - 1, -beta, -alpha, ply + 1, deadline, stats);
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    return best;
  }

  const LEVELS = { easy: { depth: 2, blunder: 0.45, ms: 300 }, standard: { depth: 5, blunder: 0.08, ms: 700 }, hard: { depth: 12, blunder: 0, ms: 1300 } };

  /** Picks a move for `turn` at the given level. `rng` is Math.random by default. */
  function bestMove(b, turn, level, rng, cap) {   // cap: optional time limit in ms (the server keeps bots fast)
    rng = rng || Math.random;
    const L = LEVELS[level] || LEVELS.standard;
    const ms = order(moves(b, turn));
    if (ms.length <= 1) return ms[0] || null;
    if (rng() < L.blunder) return ms[Math.floor(rng() * ms.length)];
    const deadline = Date.now() + Math.min(L.ms, cap || L.ms), stats = { n: 0 };
    let scored = ms.map(m => ({ m, v: 0 }));
    for (let d = 1; d <= L.depth; d++) {
      try {
        const next = scored.map(({ m }) => ({ m, v: -search(apply(b, m), -turn, d - 1, -Infinity, Infinity, 1, deadline, stats) }));
        next.sort((x, y) => y.v - x.v);
        scored = next;
        if (Math.abs(scored[0].v) > 90000) break;   // a forced win or loss is found
      } catch (e) { if (e !== stats) throw e; break; }
    }
    const top = scored.filter(s => s.v >= scored[0].v - (level === 'hard' ? 0 : 6));
    return top[Math.floor(rng() * top.length)].m;
  }

  const api = { initial, moves, apply, bestMove, evaluate, side, LEVELS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (typeof globalThis !== 'undefined' ? globalThis : root).CK = api;
})(this);
