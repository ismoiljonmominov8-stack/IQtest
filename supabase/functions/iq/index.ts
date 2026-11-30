// IQ test server: hands out questions without answers, scores them, keeps the ranking.
// Secrets needed: BOT_TOKEN (from BotFather). SUPABASE_URL and the service key are provided by Supabase.
import './gen.js';
import { validateInitData, playerId, mulberry32, strip, score, cleanName } from './core.ts';

// deno-lint-ignore no-explicit-any
const G = (globalThis as any).IQGen;
const BOT_TOKEN = Deno.env.get('BOT_TOKEN') ?? '';
const SB_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SB_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const FORM_VERSION = 1;
const GRACE_SEC = 90;
const MODES = ['full', 'quick'];

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type, authorization, apikey, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

async function rpc(name: string, args: Record<string, unknown>) {
  const headers: Record<string, string> = { apikey: SB_KEY, 'Content-Type': 'application/json' };
  if (SB_KEY.startsWith('eyJ')) headers.Authorization = 'Bearer ' + SB_KEY;
  const r = await fetch(`${SB_URL}/rest/v1/rpc/${name}`, { method: 'POST', headers, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(`${name} ${r.status} ${await r.text()}`);
  return r.json();
}

const board = (mode: string, player: string) => rpc('iq_board', { p_mode: mode, p_form: FORM_VERSION, p_player: player });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);

  // deno-lint-ignore no-explicit-any
  let body: any;
  try { body = await req.json(); } catch { return json({ error: 'bad_json' }, 400); }
  const action = String(body.action || '');
  const mode = String(body.mode || '');
  if (!MODES.includes(mode)) return json({ error: 'bad_mode' }, 400);

  try {
    const user = await validateInitData(String(body.initData || ''), BOT_TOKEN);
    const player = user ? await playerId(user.id) : '';

    if (action === 'board') {
      return json(await board(mode, player));
    }

    if (!BOT_TOKEN) return json({ error: 'not_configured' }, 503);
    if (!user) return json({ error: 'unauthorized' }, 401);

    if (action === 'start') {
      const seed = crypto.getRandomValues(new Uint32Array(1))[0];
      const id = await rpc('iq_start', { p_player: player, p_mode: mode, p_seed: seed });
      if (!id) return json({ error: 'rate_limited' }, 429);
      const items = G.buildTest(mode, mulberry32(seed));
      return json({ attempt: id, minutes: G.MINUTES[mode], items: items.map(strip) });
    }

    if (action === 'finish') {
      const rows = await rpc('iq_take', { p_id: String(body.attempt || ''), p_player: player });
      if (!Array.isArray(rows) || !rows.length || rows[0].mode !== mode) return json({ error: 'attempt' }, 409);
      const { seed, duration_sec } = rows[0];
      const items = G.buildTest(mode, mulberry32(Number(seed)));
      const sc = score(items, body.answers);
      if (!sc) return json({ error: 'bad_answers' }, 400);

      const age = ['u16', '16-24', '25-39', '40+'].includes(body.age) ? body.age : '16-24';
      const lang = body.lang === 'ru' ? 'ru' : 'uz';
      const show = body.show === true && age !== 'u16';
      const counted = duration_sec <= G.MINUTES[mode] * 60 + GRACE_SEC;
      let stored = false;
      if (counted) {
        stored = await rpc('iq_save', {
          p_mode: mode, p_form: FORM_VERSION, p_raw: sc.raw, p_total: items.length, p_dur: duration_sec,
          p_age: age, p_lang: lang, p_player: player, p_name: show ? cleanName(user) : null,
          p_show: show, p_attempt: body.attempt
        });
      }
      return json({
        raw: sc.raw, total: items.length, byType: sc.byType, duration: duration_sec,
        counted, stored,
        keys: items.map((it: { answer: number; explain: unknown }) => ({ answer: it.answer, explain: it.explain })),
        board: await board(mode, player)
      });
    }

    if (action === 'visibility') {
      await rpc('iq_set_name', { p_player: player, p_show: body.show === true, p_name: cleanName(user) });
      return json(await board(mode, player));
    }

    return json({ error: 'bad_action' }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: 'server' }, 500);
  }
});
