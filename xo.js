/* XO (tic-tac-toe), shared by the app and the server.
   Board: 9 cells, row by row; 1 = X, -1 = O, 0 = empty.
   A tournament match is best of 3 rounds: who starts swaps every round, a drawn round counts for nobody,
   first to 2 round wins takes the match. Still level after 3 rounds: one sudden-death round; if that is a
   draw too, a coin decides. White in the game row plays X, black plays O. */
(function (root) {
  'use strict';
  const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  const empty = () => [0, 0, 0, 0, 0, 0, 0, 0, 0];

  // 1 or -1 when someone has three in a row, 0 for a full board with no line, null while the round goes on
  function winner(b) {
    for (const [a, c, d] of LINES) if (b[a] && b[a] === b[c] && b[a] === b[d]) return b[a];
    return b.every(x => x) ? 0 : null;
  }
  const line = b => LINES.find(([a, c, d]) => b[a] && b[a] === b[c] && b[a] === b[d]) || null;
  const moves = b => b.map((x, i) => (x ? -1 : i)).filter(i => i >= 0);

  // perfect play value for `turn` to move: 1 win, 0 draw, -1 loss (faster wins score higher)
  function negamax(b, turn, depth) {
    const w = winner(b);
    if (w !== null) return w === 0 ? 0 : (w === turn ? 10 - depth : depth - 10);
    let best = -Infinity;
    for (const i of moves(b)) { b[i] = turn; const v = -negamax(b, -turn, depth + 1); b[i] = 0; if (v > best) best = v; }
    return best;
  }
  // easy: mostly random, takes an obvious win; medium: wins / blocks, otherwise random; hard: never loses
  function bestMove(b, turn, level, rng) {
    rng = rng || Math.random;
    const ms = moves(b);
    if (!ms.length) return null;
    const pick = a => a[Math.floor(rng() * a.length)];
    const winning = side => ms.filter(i => { const c = b.slice(); c[i] = side; return winner(c) === side; });
    if (level === 'easy') { const w = winning(turn); return w.length && rng() < 0.6 ? pick(w) : pick(ms); }
    if (level !== 'hard') {
      const w = winning(turn); if (w.length) return pick(w);
      const block = winning(-turn); if (block.length && rng() < 0.9) return pick(block);
      if (b[4] === 0 && rng() < 0.5) return 4;
      return pick(ms);
    }
    let top = [], best = -Infinity;
    for (const i of ms) { const c = b.slice(); c[i] = turn; const v = -negamax(c, -turn, 1); if (v > best) { best = v; top = [i]; } else if (v === best) top.push(i); }
    return pick(top);
  }

  // ---- a best-of-3 match ----
  // s = { b, round (1..4), start (who opened this round), sc: [X wins, O wins], rounds: [winner per round], t (to move) }
  function matchInit() { return { b: empty(), round: 1, start: 1, sc: [0, 0], rounds: [], t: 1 }; }
  // Plays `cell` for side `t`. Returns { s, roundOver, roundWinner, result } (result: 1 / -1 when the match is
  // decided, null while it goes on) or null for an illegal move. `coin` decides a level match after round 4.
  function play(s, cell, t, coin) {
    if (t !== s.t || !Number.isInteger(cell) || cell < 0 || cell > 8 || s.b[cell] || winner(s.b) !== null) return null;
    const b = s.b.slice(); b[cell] = t;
    const w = winner(b);
    if (w === null) return { s: { ...s, b, t: -t }, roundOver: false, roundWinner: null, result: null };
    const sc = s.sc.slice(); if (w === 1) sc[0]++; else if (w === -1) sc[1]++;
    const rounds = s.rounds.concat([w]);
    let result = null;
    if (sc[0] >= 2) result = 1; else if (sc[1] >= 2) result = -1;
    else if (s.round >= 3 && sc[0] !== sc[1]) result = sc[0] > sc[1] ? 1 : -1;     // after round 3, ahead wins
    else if (s.round >= 4) result = coin === -1 ? -1 : 1;                          // sudden death drawn: coin
    const start = -s.start;
    const next = result === null ? { b: empty(), round: s.round + 1, start, sc, rounds, t: start, last: b } : { b, round: s.round, start: s.start, sc, rounds, t: -t, last: b };
    return { s: next, roundOver: true, roundWinner: w, result };
  }

  const api = { LINES, empty, winner, line, moves, bestMove, matchInit, play };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (typeof globalThis !== 'undefined' ? globalThis : root).XO = api;
})(this);
