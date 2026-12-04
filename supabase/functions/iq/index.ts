// IQ test server: questions without answers, scoring, ranking, share cards,
// rank notifications and the bot's /start reply.
// Secret needed: BOT_TOKEN. SUPABASE_URL and the service key are provided by Supabase.
import './gen.js';
import { Image } from 'https://deno.land/x/imagescript@1.3.0/mod.ts';
import { validateInitData, playerId, mulberry32, strip, score, cleanName, iqFrom, iqClass } from './core.ts';
import { renderCard, renderGeoCard } from './card.ts';
import { buildGeo, GEO_SECONDS } from './geo.ts';
import { buildFlags } from './flags.ts';
// Knowledge quizzes: questions are stored with the attempt instead of re-generated from the seed.
const QUIZ: Record<string, (rng: () => number, avoid?: number[]) => { c: number }[]> = { geo: buildGeo, flag: buildFlags };

// deno-lint-ignore no-explicit-any
const G = (globalThis as any).IQGen;
const BOT_TOKEN = Deno.env.get('BOT_TOKEN') ?? '';
const SB_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SB_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const FORM_VERSION = 1;
const GRACE_SEC = 90;
const MODES = ['full', 'quick', 'geo', 'flag'];
const GEO_GRACE = 15;   // seconds of network slack on the 150 s geography quiz
const APP_URL = 'https://ismoiljonmominov8-stack.github.io/IQtest/';   // the Mini App page
const BOT_LINK = 'https://t.me/IQvsAIbot';                             // short link people share
const FN_URL = 'https://sralcnznpcgnqwdbxmeu.supabase.co/functions/v1/iq';
const FONT = 'https://cdn.jsdelivr.net/npm/dejavu-fonts-ttf@2.37.3/ttf/';

const T = {
  uz: {
    full: 'To\'liq test', quick: 'Tezkor test', geo: 'Poytaxtlar', flag: 'Bayroqlar',
    flagLabel: 'Geografiya: davlat bayroqlari', flagCta: 'Sen nechta bayroqni taniysan?',
    flagCaption: '🚩 Bayroqlardan {r}/15 topdim!\nSen nechta bayroqni taniysan? Tekshirib ko\'r 👇', btnFlag: '🚩 Bayroqlarni sinab ko\'rish',
    geoLabel: 'Geografiya: davlatlar va poytaxtlar', geoTime: 'Vaqt: {t} · 15 savol',
    g1: 'Endi boshlayapsiz', g2: 'Yaxshi bilasiz', g3: 'Geografiya bilimdoni', g4: 'Haqiqiy globus!',
    geoCta: 'Sen nechta poytaxtni bilasan?', geoCaption: '🌍 Geografiyadan {r}/15 topdim!\nSen nechta poytaxtni bilasan? Tekshirib ko\'r 👇',
    label: 'Mening IQ balim', c1: 'O\'rtachadan past', c2: 'O\'rtacha', c3: 'O\'rtachadan yuqori', c4: 'Juda yuqori',
    pct: 'Odamlarning taxminan {p}% idan yuqori', rank: 'Reytingda: #{r} / {n}',
    cta: 'Sen meni ortda qoldira olasanmi? 😎', caption: 'Mening IQ balim: {iq} 🧠\nSen meni ortda qoldira olasanmi? 😎',
    btnTest: '🧠 IQ testni topshirish', btnOpen: '🧠 Testni boshlash', btnGeo: '🌍 Geografiyani sinab ko\'rish',
    drop: '📉 {k} kishi sizni ortda qoldirdi: endi «{m}» reytingida #{r} / {n} o\'rindasiz.\nQayta topshirib, o\'rningizni qaytarib oling! 💪',
    up: '📈 Yangi rekord! «{m}» reytingida #{a} → #{b}. Shunday davom eting! 🔥',
    on: '🔔 Eslatmalar yoqildi! Kechqurun mashg\'ulot haqida eslatib turaman, kimdir sizni reytingda ortda qoldirsa, xabar beraman.\nO\'chirish: /stop'
  },
  ru: {
    full: 'Полный тест', quick: 'Быстрый тест', geo: 'Столицы', flag: 'Флаги',
    flagLabel: 'География: флаги стран', flagCta: 'А сколько флагов узнаешь ты?',
    flagCaption: '🚩 Я узнал {r}/15 флагов!\nА сколько флагов узнаешь ты? Проверь себя 👇', btnFlag: '🚩 Проверить знание флагов',
    geoLabel: 'География: страны и столицы', geoTime: 'Время: {t} · 15 вопросов',
    g1: 'Только начинаете', g2: 'Хорошие знания', g3: 'Знаток географии', g4: 'Ходячий глобус!',
    geoCta: 'А сколько столиц знаешь ты?', geoCaption: '🌍 Я ответил на {r}/15 по географии!\nА сколько столиц знаешь ты? Проверь себя 👇',
    label: 'Мой IQ', c1: 'Ниже среднего', c2: 'Средний', c3: 'Выше среднего', c4: 'Очень высокий',
    pct: 'Выше, чем примерно у {p}% людей', rank: 'Место в рейтинге: {r} из {n}',
    cta: 'Сможешь обойти меня? 😎', caption: 'Мой IQ: {iq} 🧠\nСможешь обойти меня? 😎',
    btnTest: '🧠 Пройти IQ-тест', btnOpen: '🧠 Начать тест', btnGeo: '🌍 Проверить знание географии',
    drop: '📉 Вас обогнали ({k}): теперь вы #{r} из {n} в рейтинге «{m}».\nПройдите тест снова и верните своё место! 💪',
    up: '📈 Новый рекорд! В рейтинге «{m}»: #{a} → #{b}. Так держать! 🔥',
    on: '🔔 Напоминания включены! Вечером напомню о тренировке, а если вас обгонят в рейтинге, сообщу.\nОтключить: /stop'
  }
};
type Lang = keyof typeof T;

// Evening reminders (21:00 Tashkent). {r} = place in ranking. Rotated by day.
const DAILY = {
  uz: {
    any: [
      '🧠 Kechki mashq vaqti! Tezkor test atigi 12 daqiqa, savollar esa har safar yangi.',
      '🧩 Matritsalar, sonlar qatori, figuralar… Bugun 10 daqiqa ajratib, miyangizni charxlang.',
      '⚡ Mashq mahoratni oshiradi. Bugun bitta tezkor test yoki mashq bo\'limini yeching!',
      '🌙 Uxlashdan oldin miya uchun kichik mashq: qaysi turdagi savollarda eng kuchlisiz?',
      '🎯 Kichik maqsad: bugun bitta mashq bo\'limini 10 dan 10 ga yechish. Uddalaysizmi?'
    ],
    ranked: [
      '🏆 Reytingdagi o\'rningiz: #{r}. Bugungi urinish hisobga olinadi, rekordni yangilash vaqti!',
      '🔥 #{r} o\'rindasiz. Bitta yaxshi urinish sizni bir necha pog\'ona yuqoriga ko\'taradi!',
      '💪 Bugun #{r} o\'rindan yuqoriga chiqishga tayyormisiz? Yangi savollar sizni kutmoqda.'
    ],
    stop: 'Xabarlarni to\'xtatish: /stop'
  },
  ru: {
    any: [
      '🧠 Время вечерней тренировки! Быстрый тест всего 12 минут, а вопросы каждый раз новые.',
      '🧩 Матрицы, числовые ряды, фигуры… Уделите сегодня 10 минут, чтобы размять мозг.',
      '⚡ Тренировка делает сильнее. Пройдите сегодня быстрый тест или один раздел тренировки!',
      '🌙 Небольшая разминка для ума перед сном: в каких вопросах вы сильнее всего?',
      '🎯 Маленькая цель: решить сегодня один раздел тренировки на 10 из 10. Получится?'
    ],
    ranked: [
      '🏆 Ваше место в рейтинге: #{r}. Сегодняшняя попытка засчитается, время обновить рекорд!',
      '🔥 Вы на #{r} месте. Одна удачная попытка поднимет вас на несколько позиций!',
      '💪 Готовы подняться выше #{r} места? Новые вопросы уже ждут.'
    ],
    stop: 'Отключить сообщения: /stop'
  }
};
function dailyText(lang: Lang, rank: number | null, canRetake: boolean) {
  const day = Math.floor(Date.now() / 86400000);
  const pool = rank && canRetake && day % 2 === 0 ? DAILY[lang].ranked : DAILY[lang].any;
  return pool[day % pool.length].split('{r}').join(String(rank)) + '\n\n' + DAILY[lang].stop;
}
// deno-lint-ignore no-explicit-any
function adminText(st: any) {
  const now = new Date().toLocaleString('uz-UZ', { timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const ages = st.ages || {};
  const top = (st.top || []).map((t: { name: string; raw: number; sec: number }, i: number) =>
    `${['🥇', '🥈', '🥉'][i]} ${t.name}: ${t.raw}/32 · ${Math.floor(t.sec / 60)}:${String(t.sec % 60).padStart(2, '0')}`).join('\n') || '—';
  // deno-lint-ignore no-explicit-any
  const quizBlock = (title: string, q: any = {}) => [
    title,
    `O'ynaganlar: ${q.players || 0} · reytingda: ${q.ranked || 0} · o'rtacha: ${q.avg ?? '—'}/15`,
    `Bugun: boshlangan ${q.started_today || 0} · yakunlangan ${q.finished_today || 0}`,
    (q.top || []).map((t: { name: string; raw: number; sec: number }, i: number) =>
      `${['🥇', '🥈', '🥉'][i]} ${t.name}: ${t.raw}/15 · ${Math.floor(t.sec / 60)}:${String(t.sec % 60).padStart(2, '0')}`).join('\n') || '—',
    ''
  ].join('\n');
  return [
    `📊 IQ test statistikasi · ${now}`,
    '',
    '👥 Foydalanuvchilar',
    `Jami: ${st.players} · bugun yangi: ${st.players_today}`,
    `Faol: bugun ${st.active_today} · 7 kunda ${st.active_7d}`,
    '',
    '🧠 Testlar',
    `Bugun: boshlangan ${st.started_today} · yakunlangan ${st.finished_today}`,
    `Jami: boshlangan ${st.started_total} · yakunlangan ${st.finished_total}`,
    '',
    '🔔 Obunachilar (eslatmalar)',
    `Jami: ${st.subs} · bugun yangi: ${st.subs_today} · bugun eslatma olgan: ${st.reminded_today}`,
    '',
    '🏆 Reyting',
    `To'liq: ${st.rank_full} · Tezkor: ${st.rank_quick} · ismi ko'rinadigan: ${st.named}`,
    top,
    '',
    quizBlock('🌍 Poytaxtlar', (st.quiz || {}).geo),
    quizBlock('🚩 Bayroqlar', (st.quiz || {}).flag),
    `💬 Fikrlar: ${st.feedback || 0}`,
    `🌐 Til: UZ ${st.lang_uz} · RU ${st.lang_ru}`,
    `🎂 Yosh: <16: ${ages['u16'] || 0} · 16-24: ${ages['16-24'] || 0} · 25-39: ${ages['25-39'] || 0} · 40+: ${ages['40+'] || 0}`
  ].join('\n');
}
const ADMIN_CMDS = [{ command: 'send', description: 'Obunachilarga xabar yuborish' }, { command: 'stats', description: 'Statistika' }, { command: 'survey', description: 'So\'rovnoma yuborish' }, { command: 'feedbacks', description: 'Foydalanuvchi fikrlari' }, { command: 'cancel', description: 'Yuborishni bekor qilish' }, { command: 'stop', description: 'Eslatmalarni o\'chirish' }];
const adminKeyboard = { inline_keyboard: [[{ text: '🔄 Yangilash', callback_data: 'stats' }]] };
// Persistent button panel for the admin. Each button sends its own text, mapped to a command below.
const BTN = { stats: '📊 Statistika', send: '📨 Xabar yuborish', survey: '📝 So\'rovnoma', fb: '💬 Fikrlar', cancel: '❌ Bekor qilish', stop: '🔕 Stop' };
const adminPanel = { keyboard: [[{ text: BTN.stats }, { text: BTN.send }], [{ text: BTN.survey }, { text: BTN.fb }], [{ text: BTN.cancel }, { text: BTN.stop }]], resize_keyboard: true, is_persistent: true };
const BTN_CMD: Record<string, string> = { [BTN.stats]: '/stats', [BTN.send]: '/send', [BTN.survey]: '/survey', [BTN.fb]: '/feedbacks', [BTN.cancel]: '/cancel', [BTN.stop]: '/stop' };

const CHOICES = ['matrix', 'series', 'verbal', 'memory', 'speed', 'other'] as const;
const SURVEY = {
  uz: {
    q: '🤔 Fikringiz biz uchun muhim!\nBotda qaysi turdagi savollarni ko\'proq ko\'rishni xohlaysiz?',
    opt: { matrix: '🧩 Matritsalar', series: '🔢 Sonlar qatori', verbal: '🔤 So\'z va mantiq', memory: '🧠 Xotira', speed: '⚡ Tezlik testlari', other: '✍️ Boshqa' },
    voted: '✅ Ovozingiz qabul qilindi!\nXohlasangiz, qisqacha fikr yoki taklifingizni shu yerga yozib yuboring.',
    other: '✍️ Qanday savollarni ko\'rishni xohlaysiz? Shu yerga yozib yuboring.',
    ask: '✍️ Fikr yoki taklifingizni shu yerga yozib yuboring.',
    thanks: '🙏 Fikringiz uchun rahmat! Uni albatta ko\'rib chiqamiz.'
  },
  ru: {
    q: '🤔 Нам важно ваше мнение!\nКакие вопросы вы хотите чаще видеть в боте?',
    opt: { matrix: '🧩 Матрицы', series: '🔢 Числовые ряды', verbal: '🔤 Слова и логика', memory: '🧠 Память', speed: '⚡ Тесты на скорость', other: '✍️ Другое' },
    voted: '✅ Ваш голос учтён!\nЕсли хотите, напишите сюда короткий отзыв или предложение.',
    other: '✍️ Какие вопросы вы хотели бы видеть? Напишите сюда.',
    ask: '✍️ Напишите сюда ваш отзыв или предложение.',
    thanks: '🙏 Спасибо за отзыв! Мы обязательно его рассмотрим.'
  }
};
const surveyKeyboard = (lang: Lang) => ({ inline_keyboard: [
  [{ text: SURVEY[lang].opt.matrix, callback_data: 'fb:matrix' }, { text: SURVEY[lang].opt.series, callback_data: 'fb:series' }],
  [{ text: SURVEY[lang].opt.verbal, callback_data: 'fb:verbal' }, { text: SURVEY[lang].opt.memory, callback_data: 'fb:memory' }],
  [{ text: SURVEY[lang].opt.speed, callback_data: 'fb:speed' }, { text: SURVEY[lang].opt.other, callback_data: 'fb:other' }]] });

// deno-lint-ignore no-explicit-any
function feedbackText(f: any) {
  const v = f.votes || {};
  const bars = CHOICES.map(c => `${SURVEY.uz.opt[c]}: ${v[c] || 0}`).join('\n');
  const last = (f.last || []).map((m: { name: string; user: string; text: string; at: string }) => {
    const when = new Date(m.at).toLocaleString('uz-UZ', { timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    return `• ${m.name || '—'}${m.user ? ' (@' + m.user + ')' : ''} · ${when}\n  ${m.text}`;
  }).join('\n\n') || '—';
  return `📝 So'rovnoma natijalari (${f.voters} kishi ovoz berdi)\n${bars}\n\n💬 Oxirgi fikrlar (jami ${f.messages}):\n\n${last}`;
}

const tr = (lang: Lang, k: keyof typeof T.uz, p: Record<string, string | number> = {}) =>
  Object.keys(p).reduce((s, x) => s.split('{' + x + '}').join(String(p[x])), T[lang][k]);

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type, authorization, apikey, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

function sbHeaders(extra: Record<string, string> = {}) {
  const h: Record<string, string> = { apikey: SB_KEY, ...extra };
  if (SB_KEY.startsWith('eyJ')) h.Authorization = 'Bearer ' + SB_KEY;
  return h;
}
async function rpc(name: string, args: Record<string, unknown>) {
  const r = await fetch(`${SB_URL}/rest/v1/rpc/${name}`, { method: 'POST', headers: sbHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(args) });
  const body = await r.text();
  if (!r.ok) throw new Error(`${name} ${r.status} ${body}`);
  return body ? JSON.parse(body) : null;   // functions that return nothing send an empty body
}
const board = (mode: string, player: string) => rpc('iq_board', { p_mode: mode, p_form: FORM_VERSION, p_player: player });

// deno-lint-ignore no-explicit-any
async function tgApi(method: string, payload: Record<string, unknown>): Promise<any> {
  const r = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
  });
  return r.json();
}
const openButton = (lang: Lang) => ({ inline_keyboard: [[{ text: tr(lang, 'btnTest'), web_app: { url: APP_URL } }]] });
const sendTo = (chatId: number, text: string, lang: Lang) =>
  tgApi('sendMessage', { chat_id: chatId, text, reply_markup: openButton(lang), link_preview_options: { is_disabled: true } });

// Uploads the card picture and asks Telegram to prepare a shareable message with it.
async function prepareShare(userId: number, path: string, jpg: Uint8Array, caption: string, btn: string) {
  const up = await fetch(`${SB_URL}/storage/v1/object/share/${path}`, {
    method: 'POST', headers: sbHeaders({ 'Content-Type': 'image/jpeg', 'x-upsert': 'true', 'cache-control': '60' }), body: jpg
  });
  if (!up.ok) throw new Error('upload ' + up.status + ' ' + await up.text());
  const url = `${SB_URL}/storage/v1/object/public/share/${path}?v=${Date.now()}`;
  const prep = await tgApi('savePreparedInlineMessage', {
    user_id: userId,
    result: {
      type: 'photo', id: crypto.randomUUID().slice(0, 32), photo_url: url, thumbnail_url: url,
      photo_width: 900, photo_height: 1120, caption,
      reply_markup: { inline_keyboard: [[{ text: btn, url: BOT_LINK }]] }
    },
    allow_user_chats: true, allow_group_chats: true, allow_channel_chats: true
  });
  if (!prep.ok) throw new Error('prepare ' + (prep.description || ''));
  return { id: prep.result.id, image: url };
}

async function webhookSecret() {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(BOT_TOKEN), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const s = new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode('iq-webhook')));
  return Array.from(s).map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 48);
}

let fontCache: { bold: Uint8Array; reg: Uint8Array } | null = null;
async function fonts() {
  if (!fontCache) {
    const [b, r] = await Promise.all(['DejaVuSans-Bold.ttf', 'DejaVuSans.ttf'].map(f => fetch(FONT + f).then(x => x.arrayBuffer())));
    fontCache = { bold: new Uint8Array(b), reg: new Uint8Array(r) };
  }
  return fontCache;
}

// Copies the admin's message to every subscriber, each with an "open test" button in their language.
async function runBroadcast(id: number, adminChat: number, b: { chat_id: number; message_id: number; to: { player: string; tg_id: number; lang: string }[] }) {
  let sent = 0, failed = 0;
  for (const r of b.to) {
    const lang: Lang = r.lang === 'ru' ? 'ru' : 'uz';
    let res = await tgApi('copyMessage', { chat_id: r.tg_id, from_chat_id: b.chat_id, message_id: b.message_id, reply_markup: openButton(lang) });
    if (res.error_code === 429) {
      await new Promise(x => setTimeout(x, ((res.parameters && res.parameters.retry_after) || 2) * 1000));
      res = await tgApi('copyMessage', { chat_id: r.tg_id, from_chat_id: b.chat_id, message_id: b.message_id, reply_markup: openButton(lang) });
    }
    if (res.ok) sent++;
    else {
      failed++;
      if (res.error_code === 403) await rpc('iq_notify_set', { p_player: r.player, p_tg: r.tg_id, p_lang: lang, p_on: false }).catch(() => null);
    }
    await new Promise(x => setTimeout(x, 40));   // ~25 messages/second, under Telegram's limit
  }
  await rpc('iq_bc_finish', { p_id: id, p_status: 'done', p_total: b.to.length, p_sent: sent, p_failed: failed });
  await tgApi('sendMessage', { chat_id: adminChat, text: `✅ Xabar yuborildi: ${sent} / ${b.to.length}` + (failed ? `\n⚠️ Yetib bormadi: ${failed} (botni bloklaganlar ro'yxatdan chiqarildi)` : '') });
}

async function runSurvey(adminChat: number, to: { player: string; tg_id: number; lang: string }[]) {
  let sent = 0, failed = 0;
  for (const r of to) {
    const lang: Lang = r.lang === 'ru' ? 'ru' : 'uz';
    const res = await tgApi('sendMessage', { chat_id: r.tg_id, text: SURVEY[lang].q, reply_markup: surveyKeyboard(lang) });
    if (res.ok) sent++;
    else { failed++; if (res.error_code === 403) await rpc('iq_notify_set', { p_player: r.player, p_tg: r.tg_id, p_lang: lang, p_on: false }).catch(() => null); }
    await new Promise(x => setTimeout(x, res.error_code === 429 ? 2000 : 40));
  }
  await tgApi('sendMessage', { chat_id: adminChat, text: `✅ So'rovnoma yuborildi: ${sent} / ${to.length}`, reply_markup: adminPanel });
}
// Before 21:00 Tashkent the next evening send is today, after it tomorrow.
const dayWord = () => Number(new Date().toLocaleString('en-GB', { timeZone: 'Asia/Tashkent', hour: '2-digit', hour12: false })) < 21 ? 'Bugun' : 'Ertaga';
// deno-lint-ignore no-explicit-any
const bg = (job: Promise<unknown>) => { const rt = (globalThis as any).EdgeRuntime; if (rt && rt.waitUntil) rt.waitUntil(job); else return job; };

// deno-lint-ignore no-explicit-any
async function handleUpdate(req: Request, upd: any) {
  if (req.headers.get('x-telegram-bot-api-secret-token') !== await webhookSecret()) return json({ ok: false }, 401);
  const cb = upd.callback_query;
  if (cb && cb.from && typeof cb.data === 'string' && /^bc_(ok|no|at):\d+$/.test(cb.data)) {
    const [kind, idStr] = cb.data.split(':'); const id = Number(idStr);
    const chat = cb.message.chat.id, mid = cb.message.message_id;
    if (kind === 'bc_at') {
      const r = await rpc('iq_bc_schedule', { p_id: id, p_tg: cb.from.id });
      await tgApi('answerCallbackQuery', { callback_query_id: cb.id, text: r < 0 ? 'Allaqachon yuborilgan yoki eskirgan.' : '🕘' });
      if (r >= 0) {
        const st = await rpc('iq_admin_stats', {});
        await tgApi('editMessageText', { chat_id: chat, message_id: mid,
          text: `🕘 Rejalashtirildi: ${dayWord().toLowerCase()} soat 21:00 da ${st.subs} obunachiga yuboriladi.\nShu oqshom avtomatik eslatma o'rniga sizning xabaringiz boradi.` + (r > 0 ? '\n♻️ Oldingi rejalashtirilgan xabar almashtirildi.' : ''),
          reply_markup: { inline_keyboard: [[{ text: '🚀 Hozir yuborish', callback_data: `bc_ok:${id}` }, { text: '❌ Bekor qilish', callback_data: `bc_no:${id}` }]] } });
      }
      return json({ ok: true });
    }
    if (kind === 'bc_no') {
      await rpc('iq_bc_cancel', { p_id: id, p_tg: cb.from.id });
      await tgApi('editMessageText', { chat_id: chat, message_id: mid, text: '❌ Bekor qilindi.' });
      await tgApi('answerCallbackQuery', { callback_query_id: cb.id });
      return json({ ok: true });
    }
    const b = await rpc('iq_bc_claim', { p_id: id, p_tg: cb.from.id });
    if (!b) { await tgApi('answerCallbackQuery', { callback_query_id: cb.id, text: 'Allaqachon yuborilgan yoki eskirgan.' }); return json({ ok: true }); }
    await tgApi('editMessageText', { chat_id: chat, message_id: mid, text: `⏳ Yuborilmoqda: ${b.to.length} kishiga…` });
    await tgApi('answerCallbackQuery', { callback_query_id: cb.id });
    const job = runBroadcast(id, chat, b).catch(async (e) => {
      console.error(e);
      await rpc('iq_bc_finish', { p_id: id, p_status: 'done', p_total: b.to.length, p_sent: 0, p_failed: b.to.length }).catch(() => null);
      await tgApi('sendMessage', { chat_id: chat, text: '⚠️ Yuborishda xatolik bo\'ldi.' });
    });
    // deno-lint-ignore no-explicit-any
    const rt = (globalThis as any).EdgeRuntime;
    if (rt && rt.waitUntil) rt.waitUntil(job); else await job;
    return json({ ok: true });
  }
  if (cb && cb.from && typeof cb.data === 'string' && cb.data.startsWith('fb:')) {
    const choice = cb.data.slice(3);
    const lang: Lang = cb.from.language_code === 'ru' ? 'ru' : 'uz';
    if ((CHOICES as readonly string[]).includes(choice)) {
      await rpc('iq_fb_vote', { p_tg: cb.from.id, p_name: cleanName(cb.from), p_user: cb.from.username || null, p_lang: lang, p_choice: choice });
      await tgApi('answerCallbackQuery', { callback_query_id: cb.id, text: '✅' });
      await tgApi('editMessageReplyMarkup', { chat_id: cb.message.chat.id, message_id: cb.message.message_id, reply_markup: { inline_keyboard: [] } });
      await tgApi('sendMessage', { chat_id: cb.message.chat.id, text: choice === 'other' ? SURVEY[lang].other : SURVEY[lang].voted });
    }
    return json({ ok: true });
  }
  if (cb && cb.from && (cb.data === 'sv_ok' || cb.data === 'sv_no')) {
    if (!await rpc('iq_is_admin', { p_tg: cb.from.id })) { await tgApi('answerCallbackQuery', { callback_query_id: cb.id }); return json({ ok: true }); }
    const chat = cb.message.chat.id, mid = cb.message.message_id;
    await tgApi('answerCallbackQuery', { callback_query_id: cb.id });
    if (cb.data === 'sv_no') { await tgApi('editMessageText', { chat_id: chat, message_id: mid, text: '❌ Bekor qilindi.' }); return json({ ok: true }); }
    // Edit first: a second tap finds no button, so the survey can't go out twice.
    const ed = await tgApi('editMessageText', { chat_id: chat, message_id: mid, text: '⏳ So\'rovnoma yuborilmoqda…' });
    if (!ed.ok) return json({ ok: true });
    const r = await fetch(`${SB_URL}/rest/v1/iq_notify?select=player,tg_id,lang`, { headers: sbHeaders() });
    const to = r.ok ? await r.json() : [];
    await bg(runSurvey(chat, to));
    return json({ ok: true });
  }
  if (cb && cb.data === 'stats' && cb.from) {
    if (!await rpc('iq_is_admin', { p_tg: cb.from.id })) { await tgApi('answerCallbackQuery', { callback_query_id: cb.id }); return json({ ok: true }); }
    const st = await rpc('iq_admin_stats', {});
    await tgApi('editMessageText', { chat_id: cb.message.chat.id, message_id: cb.message.message_id, text: adminText(st), reply_markup: adminKeyboard });
    await tgApi('answerCallbackQuery', { callback_query_id: cb.id, text: '✅' });
    return json({ ok: true });
  }
  const msg = upd.message;
  const anyPriv = msg && msg.chat && msg.chat.type === 'private' && msg.from;
  const rawTxt = anyPriv && typeof msg.text === 'string' ? msg.text : '';
  const txt = BTN_CMD[rawTxt] || rawTxt;
  if (anyPriv && txt !== rawTxt) msg.text = txt;   // panel button pressed
  if (anyPriv && (txt.startsWith('/survey') || txt.startsWith('/feedbacks'))) {
    if (await rpc('iq_is_admin', { p_tg: msg.from.id })) {
      if (txt.startsWith('/survey')) {
        const st = await rpc('iq_admin_stats', {});
        await tgApi('sendMessage', { chat_id: msg.chat.id, text: SURVEY.uz.q, reply_markup: surveyKeyboard('uz') });
        await tgApi('sendMessage', { chat_id: msg.chat.id, text: `👆 Obunachilar shu so'rovnomani o'z tilida oladi.\nYuborilsinmi? Qabul qiluvchilar: ${st.subs} kishi.`,
          reply_markup: { inline_keyboard: [[{ text: `✅ Yuborish (${st.subs})`, callback_data: 'sv_ok' }, { text: '❌ Bekor qilish', callback_data: 'sv_no' }]] } });
      } else {
        const f = await rpc('iq_fb_summary', {});
        await tgApi('sendMessage', { chat_id: msg.chat.id, text: feedbackText(f), reply_markup: adminPanel });
      }
      return json({ ok: true });
    }
  }
  if (anyPriv && (txt.startsWith('/send') || txt.startsWith('/cancel'))) {
    if (await rpc('iq_is_admin', { p_tg: msg.from.id })) {
      const on = txt.startsWith('/send');
      await rpc('iq_bc_await', { p_tg: msg.from.id, p_on: on });
      const dropped = on ? 0 : await rpc('iq_bc_cancel_scheduled', { p_tg: msg.from.id });
      await tgApi('setMyCommands', { commands: ADMIN_CMDS, scope: { type: 'chat', chat_id: msg.chat.id } });
      await tgApi('sendMessage', { chat_id: msg.chat.id, text: on
        ? '✍️ Obunachilarga yubormoqchi bo\'lgan xabarni yuboring: matn, rasm (izoh bilan) yoki video.\nXabar ostiga «🧠 IQ testni topshirish» tugmasi avtomatik qo\'shiladi.\nKeyin «hozir» yoki «21:00 da» yuborishni tanlaysiz.\nBekor qilish: /cancel'
        : '❌ Bekor qilindi.' + (dropped ? '\n🕘 21:00 ga rejalashtirilgan xabar ham bekor qilindi.' : ''), reply_markup: adminPanel });
      return json({ ok: true });
    }
  }
  if (anyPriv && !txt.startsWith('/')) {
    const id = await rpc('iq_bc_draft', { p_tg: msg.from.id, p_chat: msg.chat.id, p_msg: msg.message_id });
    if (id) {
      const st = await rpc('iq_admin_stats', {});
      await tgApi('copyMessage', { chat_id: msg.chat.id, from_chat_id: msg.chat.id, message_id: msg.message_id, reply_markup: openButton('uz') });
      await tgApi('sendMessage', { chat_id: msg.chat.id,
        text: `👆 Obunachilar xabarni shunday ko'radi.\nQachon yuborilsin? Qabul qiluvchilar: ${st.subs} kishi.`,
        reply_markup: { inline_keyboard: [
          [{ text: `🚀 Hozir yuborish (${st.subs})`, callback_data: `bc_ok:${id}` }],
          [{ text: `🕘 ${dayWord()} 21:00 da`, callback_data: `bc_at:${id}` }],
          [{ text: '❌ Bekor qilish', callback_data: `bc_no:${id}` }]] } });
      return json({ ok: true });
    }
    if (txt) {
      const lang: Lang = msg.from.language_code === 'ru' ? 'ru' : 'uz';
      const name = cleanName(msg.from), user = msg.from.username || null;
      const saved = await rpc('iq_fb_text', { p_tg: msg.from.id, p_name: name, p_user: user, p_lang: lang, p_text: txt });
      if (saved) {
        await tgApi('sendMessage', { chat_id: msg.chat.id, text: SURVEY[lang].thanks, reply_markup: openButton(lang) });
        // Forward to admins right away.
        const ar = await fetch(`${SB_URL}/rest/v1/iq_admins?select=tg_id`, { headers: sbHeaders() });
        for (const a of (ar.ok ? await ar.json() : [])) {
          await tgApi('sendMessage', { chat_id: a.tg_id, text: `💬 Yangi fikr: ${name}${user ? ' (@' + user + ')' : ''}\n\n${txt.slice(0, 2000)}` });
        }
        return json({ ok: true });
      }
    }
  }
  if (anyPriv && txt.startsWith('/feedback')) {
    const lang: Lang = msg.from.language_code === 'ru' ? 'ru' : 'uz';
    await rpc('iq_fb_wait', { p_tg: msg.from.id });
    await tgApi('sendMessage', { chat_id: msg.chat.id, text: SURVEY[lang].ask });
    return json({ ok: true });
  }
  const isPriv = msg && msg.chat && msg.chat.type === 'private' && typeof msg.text === 'string' && msg.from;
  if (isPriv && msg.text.startsWith('/admin')) {
    const code = msg.text.split(/\s+/)[1] || '';
    const ok = await rpc('iq_admin_claim', { p_tg: msg.from.id, p_code: code });
    if (ok) {
      await tgApi('setMyCommands', { commands: ADMIN_CMDS, scope: { type: 'chat', chat_id: msg.chat.id } });
      await tgApi('sendMessage', { chat_id: msg.chat.id, text: '✅ Siz admin sifatida qo\'shildingiz.', reply_markup: adminPanel });
    } else {
      await tgApi('sendMessage', { chat_id: msg.chat.id, text: '❌ Kod noto\'g\'ri yoki eskirgan.' });
    }
    return json({ ok: true });
  }
  if (isPriv && msg.text.startsWith('/stats')) {
    if (await rpc('iq_is_admin', { p_tg: msg.from.id })) {
      const st = await rpc('iq_admin_stats', {});
      await tgApi('setMyCommands', { commands: ADMIN_CMDS, scope: { type: 'chat', chat_id: msg.chat.id } });
      await tgApi('sendMessage', { chat_id: msg.chat.id, text: adminText(st), reply_markup: adminPanel });
      return json({ ok: true });
    }
  }
  if (msg && msg.chat && msg.chat.type === 'private' && typeof msg.text === 'string' && msg.text.startsWith('/stop') && msg.from) {
    const lang: Lang = msg.from.language_code === 'ru' ? 'ru' : 'uz';
    await rpc('iq_notify_set', { p_player: await playerId(msg.from.id), p_tg: msg.from.id, p_lang: lang, p_on: false });
    await tgApi('sendMessage', { chat_id: msg.chat.id, text: lang === 'ru'
      ? '🔕 Сообщения отключены. Включить снова можно кнопкой 🔔 в приложении.'
      : '🔕 Xabarlar o\'chirildi. Qayta yoqish uchun ilovadagi 🔔 tugmasini bosing.',
      ...(await rpc('iq_is_admin', { p_tg: msg.from.id }) ? { reply_markup: adminPanel } : {}) });
    return json({ ok: true });
  }
  if (msg && msg.chat && msg.chat.type === 'private' && typeof msg.text === 'string' && msg.text.startsWith('/start')) {
    const lang: Lang = (msg.from && msg.from.language_code === 'ru') ? 'ru' : 'uz';
    const hello = lang === 'ru'
      ? 'Привет! 👋 Это IQ-тест: каждый раз новые вопросы, рейтинг и тренировка.\nНажмите кнопку ниже, чтобы начать.'
      : 'Salom! 👋 Bu IQ test: har safar yangi savollar, reyting va mashq rejimi.\nBoshlash uchun pastdagi tugmani bosing.';
    await tgApi('sendMessage', { chat_id: msg.chat.id, text: hello, reply_markup: { inline_keyboard: [[{ text: tr(lang, 'btnOpen'), web_app: { url: APP_URL } }]] } });
    if (msg.from && await rpc('iq_is_admin', { p_tg: msg.from.id })) {
      await tgApi('sendMessage', { chat_id: msg.chat.id, text: '🛠 Admin paneli 👇', reply_markup: adminPanel });
    }
  }
  return json({ ok: true });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);

  // deno-lint-ignore no-explicit-any
  let body: any;
  try { body = await req.json(); } catch { return json({ error: 'bad_json' }, 400); }

  try {
    if (body && typeof body.update_id === 'number') return await handleUpdate(req, body);   // Telegram webhook
    const action = String(body.action || '');

    // Safe to call by anyone: idempotent, fixed targets.
    if (action === 'setup') {
      if (!BOT_TOKEN) return json({ error: 'not_configured' }, 503);
      const hook = await tgApi('setWebhook', { url: FN_URL, secret_token: await webhookSecret(), allowed_updates: ['message', 'callback_query'] });
      const menu = await tgApi('setChatMenuButton', { menu_button: { type: 'web_app', text: 'IQ test', web_app: { url: APP_URL } } });
      return json({ webhook: hook.ok, menu: menu.ok, hook_desc: hook.description || null });
    }
    if (action === 'notify') {
      if (!BOT_TOKEN) return json({ error: 'not_configured' }, 503);
      const due = await rpc('iq_notify_job', {});
      let sent = 0;
      for (const d of due) {
        const lang: Lang = d.lang === 'ru' ? 'ru' : 'uz';
        const res = await sendTo(d.tg_id, tr(lang, 'drop', { k: d.new - d.old, m: tr(lang, d.mode), r: d.new, n: d.total }), lang);
        if (res.ok) sent++;
        else if (res.error_code === 403 || res.error_code === 400) await rpc('iq_notify_set', { p_player: d.player, p_tg: d.tg_id, p_lang: lang, p_on: false });
      }
      return json({ due: due.length, sent });
    }

    if (action === 'daily') {
      if (!BOT_TOKEN) return json({ error: 'not_configured' }, 503);
      const owner = await rpc('iq_bc_due', {});
      if (owner && owner.items) {
        await rpc('iq_daily_skip', {});   // tonight the owner's message replaces the auto reminder
        const job = (async () => {
          for (const it of owner.items) {
            await runBroadcast(it.id, it.admin_tg, { chat_id: it.chat_id, message_id: it.message_id, to: owner.to }).catch(async (e) => {
              console.error(e);
              await rpc('iq_bc_finish', { p_id: it.id, p_status: 'done', p_total: owner.to.length, p_sent: 0, p_failed: owner.to.length }).catch(() => null);
            });
          }
        })();
        await bg(job);
        return json({ owner: owner.items.length, to: owner.to.length });
      }
      const due = await rpc('iq_daily_job', {});
      let sent = 0;
      for (const d of due) {
        const lang: Lang = d.lang === 'ru' ? 'ru' : 'uz';
        const res = await sendTo(d.tg_id, dailyText(lang, d.rank, d.can_retake), lang);
        if (res.ok) sent++;
        else if (res.error_code === 403 || res.error_code === 400) await rpc('iq_notify_set', { p_player: d.player, p_tg: d.tg_id, p_lang: lang, p_on: false });
        if (res.error_code === 429) await new Promise(r => setTimeout(r, 1500));
        else await new Promise(r => setTimeout(r, 40));   // stay under Telegram's ~30 messages/second
      }
      return json({ due: due.length, sent });
    }

    const mode = String(body.mode || '');
    if (!MODES.includes(mode)) return json({ error: 'bad_mode' }, 400);
    // Login data older than 3 h is refused, so links that once leaked it can't be replayed.
    const user = await validateInitData(String(body.initData || ''), BOT_TOKEN, 3 * 3600);
    const player = user ? await playerId(user.id) : '';
    const lang: Lang = body.lang === 'ru' ? 'ru' : 'uz';

    if (action === 'board') return json(await board(mode, player));
    if (action === 'start' && QUIZ[mode] && !user) {
      const items = QUIZ[mode](mulberry32(crypto.getRandomValues(new Uint32Array(1))[0]));
      return json({ guest: true, seconds: GEO_SECONDS, items });
    }

    if (!BOT_TOKEN) return json({ error: 'not_configured' }, 503);
    if (!user) return json({ error: 'unauthorized' }, 401);

    if (action === 'start' && QUIZ[mode]) {
      // Don't repeat the countries of the player's previous session in this quiz.
      const pr = await fetch(`${SB_URL}/rest/v1/iq_attempts?select=items&player=eq.${player}&mode=eq.${mode}&items=not.is.null&order=issued_at.desc&limit=1`, { headers: sbHeaders() });
      const prev = pr.ok ? await pr.json() : [];
      const avoid = prev.length ? (prev[0].items as { c: number }[]).map(x => x.c) : [];
      const seed = crypto.getRandomValues(new Uint32Array(1))[0];
      const id = await rpc('iq_start', { p_player: player, p_mode: mode, p_seed: seed });
      if (!id) return json({ error: 'rate_limited' }, 429);
      const items = QUIZ[mode](mulberry32(seed), avoid);
      const up = await fetch(`${SB_URL}/rest/v1/iq_attempts?id=eq.${id}`, {
        method: 'PATCH', headers: sbHeaders({ 'Content-Type': 'application/json', Prefer: 'return=minimal' }), body: JSON.stringify({ items })
      });
      if (!up.ok) throw new Error('geo items ' + up.status + ' ' + await up.text());
      return json({ attempt: id, seconds: GEO_SECONDS, items: items.map(strip) });
    }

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
      // deno-lint-ignore no-explicit-any
      let items: any[];
      if (QUIZ[mode]) {
        const ir = await fetch(`${SB_URL}/rest/v1/iq_attempts?select=items&id=eq.${encodeURIComponent(String(body.attempt))}`, { headers: sbHeaders() });
        const got = ir.ok ? await ir.json() : [];
        if (!got.length || !Array.isArray(got[0].items)) return json({ error: 'attempt' }, 409);
        items = got[0].items;
      } else items = G.buildTest(mode, mulberry32(Number(seed)));
      const sc = score(items, body.answers);
      if (!sc) return json({ error: 'bad_answers' }, 400);

      const age = ['u16', '16-24', '25-39', '40+'].includes(body.age) ? body.age : '16-24';
      const show = body.show === true && age !== 'u16';
      const inTime = QUIZ[mode] ? duration_sec <= GEO_SECONDS + GEO_GRACE : duration_sec <= G.MINUTES[mode] * 60 + GRACE_SEC;
      // deno-lint-ignore no-explicit-any
      let rec: any = { counted: false, improved: false };
      if (inTime) {
        rec = await rpc('iq_record', {
          p_mode: mode, p_form: FORM_VERSION, p_raw: sc.raw, p_total: items.length, p_dur: duration_sec,
          p_age: age, p_lang: lang, p_player: player, p_name: show ? cleanName(user) : null,
          p_show: show, p_attempt: body.attempt
        });
      }
      await rpc('iq_touch_finished', { p_player: player, p_lang: lang }).catch(() => null);
      const bd = await board(mode, player);
      // A better place after a retake: tell them in the bot chat too (only if notifications are on).
      if (rec.improved && rec.prev_rank && rec.rank && rec.rank < rec.prev_rank && bd.notify) {
        await sendTo(user.id, tr(lang, 'up', { m: tr(lang, mode as 'full'), a: rec.prev_rank, b: rec.rank }), lang).catch(() => null);
      }
      return json({
        raw: sc.raw, total: items.length, byType: sc.byType, duration: duration_sec,
        inTime, counted: !!rec.counted, improved: !!rec.improved, first: !!rec.first, next_at: rec.next_at || null,
        keys: items.map((it: { answer: number; explain: unknown }) => ({ answer: it.answer, explain: it.explain })),
        board: bd
      });
    }

    if (action === 'visibility') {
      await rpc('iq_set_name', { p_player: player, p_show: body.show === true, p_name: cleanName(user) });
      return json(await board(mode, player));
    }

    if (action === 'notify_set') {
      if (body.on === true) {
        // The confirmation message doubles as the permission check.
        const res = await sendTo(user.id, tr(lang, 'on'), lang);
        if (!res.ok) return json({ error: 'no_write_access' }, 403);
      }
      await rpc('iq_notify_set', { p_player: player, p_tg: user.id, p_lang: lang, p_on: body.on === true });
      return json(await board(mode, player));
    }

    if (action === 'share') {
      // Card shows the IQ of the player's own finished attempt; never a number sent by the phone.
      const r = await fetch(`${SB_URL}/rest/v1/iq_attempts?select=raw,mode,issued_at,finished_at&id=eq.${encodeURIComponent(String(body.attempt || ''))}&player=eq.${player}&finished_at=not.is.null`,
        { headers: sbHeaders() });
      const rows = r.ok ? await r.json() : [];
      if (!rows.length || rows[0].raw === null || rows[0].mode !== mode) return json({ error: 'attempt' }, 404);
      const raw = rows[0].raw;
      const bd = await board(mode, player);
      const isBestRow = bd.me && bd.me.raw === raw;
      if (QUIZ[mode]) {
        const fl = mode === 'flag';
        const sec = Math.max(0, Math.round((Date.parse(rows[0].finished_at) - Date.parse(rows[0].issued_at)) / 1000));
        const jpgG = await renderGeoCard(Image, {
          score: raw, total: 15, label: tr(lang, fl ? 'flagLabel' : 'geoLabel'),
          cls: tr(lang, (raw >= 14 ? 'g4' : raw >= 10 ? 'g3' : raw >= 6 ? 'g2' : 'g1') as 'g1'),
          timeLine: tr(lang, 'geoTime', { t: `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` }),
          rankLine: isBestRow ? tr(lang, 'rank', { r: bd.me.rank, n: bd.total }) : undefined,
          cta: tr(lang, fl ? 'flagCta' : 'geoCta'), link: BOT_LINK
        }, await fonts());
        return json(await prepareShare(user.id, `${player}-${mode}.jpg`, jpgG, tr(lang, fl ? 'flagCaption' : 'geoCaption', { r: raw }), tr(lang, fl ? 'btnFlag' : 'btnGeo')));
      }
      const s = iqFrom(raw, mode, bd.hist);
      const isBest = bd.me && bd.me.raw === raw;
      const jpg = await renderCard(Image, {
        iq: s.iq, label: tr(lang, 'label'), cls: tr(lang, iqClass(s.iq) as 'c1'),
        pctLine: tr(lang, 'pct', { p: s.pct }),
        rankLine: isBest ? tr(lang, 'rank', { r: bd.me.rank, n: bd.total }) : undefined,
        cta: tr(lang, 'cta'), link: BOT_LINK
      }, await fonts());
      return json(await prepareShare(user.id, `${player}-${mode}.jpg`, jpg, tr(lang, 'caption', { iq: s.iq }), tr(lang, 'btnTest')));
    }

    return json({ error: 'bad_action' }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: 'server' }, 500);
  }
});
