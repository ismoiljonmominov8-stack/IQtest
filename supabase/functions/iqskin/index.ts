// Buying a board style with credits. Kept apart from the main "iq" function: it only checks the
// Telegram login and calls one database function, which knows the prices and charges once.
// Secret needed: BOT_TOKEN. SUPABASE_URL and the service key are provided by Supabase.
import { validateInitData, playerId } from './core.ts';

const BOT_TOKEN = Deno.env.get('BOT_TOKEN') ?? '';
const SB_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SB_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type, authorization, apikey, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  let body: any;
  try { body = await req.json(); } catch { return json({ error: 'bad_json' }, 400); }
  try {
    if (!body || body.action !== 'pf_skin') return json({ error: 'unknown_action' }, 400);
    if (!BOT_TOKEN) return json({ error: 'not_configured' }, 503);
    const u = await validateInitData(String(body.initData || ''), BOT_TOKEN, 6 * 3600);
    if (!u) return json({ error: 'unauthorized' }, 401);
    const headers: Record<string, string> = { apikey: SB_KEY, 'Content-Type': 'application/json' };
    if (SB_KEY.startsWith('eyJ')) headers.Authorization = 'Bearer ' + SB_KEY;
    const r = await fetch(`${SB_URL}/rest/v1/rpc/iq_cr_buy`, {
      method: 'POST', headers, body: JSON.stringify({ p_player: await playerId(u.id), p_item: String(body.item || '').slice(0, 40) })
    });
    if (!r.ok) throw new Error('iq_cr_buy ' + r.status + ' ' + await r.text());
    return json({ cr: await r.json() });
  } catch (e) {
    console.error(e);
    return json({ error: 'server' }, 500);
  }
});
