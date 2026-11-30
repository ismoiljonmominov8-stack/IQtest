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
