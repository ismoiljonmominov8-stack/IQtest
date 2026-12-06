importScripts('ch.js?v=1');
onmessage = e => { const { id, s, level } = e.data; postMessage({ id, m: CH.bestMove(s, level) }); };
