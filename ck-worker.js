/* Runs the checkers bot off the main thread so the page stays smooth while it thinks. */
importScripts('ck.js?v=1');
onmessage = e => {
  const { id, b, t, level } = e.data;
  postMessage({ id, m: CK.bestMove(b, t, level) });
};
