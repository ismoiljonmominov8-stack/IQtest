// Pure helpers shared by the server function (and its tests).

const enc = new TextEncoder();

async function hmac(key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
}
const hex = (b: Uint8Array) => Array.from(b).map(x => x.toString(16).padStart(2, '0')).join('');

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export type TgUser = { id: number; first_name?: string };

/** Checks Telegram Mini App initData against the bot token. Returns the user, or null. */
export async function validateInitData(initData: string, botToken: string, maxAgeSec = 86400, nowSec = Math.floor(Date.now() / 1000)): Promise<TgUser | null> {
  if (!initData || !botToken) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return null;
  params.delete('hash');
  const dcs = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`).join('\n');
  const secret = await hmac(enc.encode('WebAppData'), enc.encode(botToken));
  const calc = hex(await hmac(secret, enc.encode(dcs)));
  if (!safeEqual(calc, hash)) return null;
  const authDate = Number(params.get('auth_date') || 0);
  if (!authDate || nowSec - authDate > maxAgeSec) return null;
  try {
    const user = JSON.parse(params.get('user') || 'null');
    return user && typeof user.id === 'number' ? user : null;
  } catch {
    return null;
  }
}

/** Anonymous, stable id for a Telegram user. */
export async function playerId(userId: number): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode('iq-app:tg:' + userId)));
  return hex(d).slice(0, 40);
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// deno-lint-ignore no-explicit-any
type Item = any;

/** Question as sent to the phone: no answer, no explanation. */
export const strip = (it: Item) => ({ type: it.type, level: it.level, data: it.data, options: it.options });

/** Validates the answers array and scores it. Returns null if malformed. */
export function score(items: Item[], answers: unknown) {
  if (!Array.isArray(answers) || answers.length !== items.length) return null;
  let raw = 0;
  const byType: Record<string, { c: number; t: number }> = {};
  for (let i = 0; i < items.length; i++) {
    const a = answers[i], it = items[i];
    if (a !== null && !(Number.isInteger(a) && (a as number) >= 0 && (a as number) < it.options.length)) return null;
    const b = byType[it.type] || (byType[it.type] = { c: 0, t: 0 });
    b.t++;
    if (a === it.answer) { raw++; b.c++; }
  }
  return { raw, byType };
}

export function cleanName(u: TgUser): string {
  return String(u.first_name || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 40) || '—';
}

/* ---- IQ from raw score (same maths as the app) ---- */
const FALLBACK: Record<string, { mean: number; sd: number }> = { full: { mean: 17, sd: 6 }, quick: { mean: 8.5, sd: 3.2 } };
export const MIN_NORM_N = 300;

export function invNorm(p: number): number {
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
export function normCdf(z: number): number {
  const k = 1 / (1 + 0.2316419 * Math.abs(z)), dd = 0.3989423 * Math.exp(-z * z / 2);
  const p = dd * k * (0.3193815 + k * (-0.3565638 + k * (1.781478 + k * (-1.821256 + k * 1.330274))));
  return z > 0 ? 1 - p : p;
}
export function iqFrom(raw: number, mode: string, hist: { raw: number; n: number }[]) {
  const N = hist.reduce((s, h) => s + h.n, 0);
  let z: number, pct: number;
  if (N >= MIN_NORM_N) {
    let below = 0, eq = 0;
    hist.forEach(h => { if (h.raw < raw) below += h.n; else if (h.raw === raw) eq += h.n; });
    const p = Math.min(Math.max((below + eq / 2) / N, 0.5 / N), 1 - 0.5 / N);
    z = invNorm(p); pct = p * 100;
  } else {
    z = (raw - FALLBACK[mode].mean) / FALLBACK[mode].sd;
    pct = NaN;
  }
  const iq = Math.round(Math.min(145, Math.max(55, 100 + 15 * z)));
  if (Number.isNaN(pct)) pct = normCdf((iq - 100) / 15) * 100;
  return { iq, pct: Math.round(Math.min(99, Math.max(1, pct))), cal: N >= MIN_NORM_N };
}
export const iqClass = (iq: number) => iq < 85 ? 'c1' : iq < 115 ? 'c2' : iq < 130 ? 'c3' : 'c4';
