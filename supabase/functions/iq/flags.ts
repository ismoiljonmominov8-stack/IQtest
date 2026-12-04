// Flag quiz: show a flag, pick the country (A/B/C).
// Row: [iso code, tier 1-3, region, uz name, ru name, look-alike group?]
// Tier = how well known the flag is, not the country. Hard questions use look-alike flags as wrong answers.
// Left out on purpose: Afghanistan (two flags in use), Israel, Palestine, Kosovo, Taiwan, Western Sahara,
// and Chad (same flag as Romania). Monaco stays, but never next to Indonesia (identical red-white flags).
import { FILES } from './flagfiles.ts';

type Row = [string, number, string, string, string, string?];

const ROWS: Row[] = [
  // ---- tier 1: everyone knows these ----
  ['uz', 1, 'ca', 'O\'zbekiston', 'Узбекистан'],
  ['kz', 1, 'ca', 'Qozog\'iston', 'Казахстан'],
  ['kg', 1, 'ca', 'Qirg\'iziston', 'Киргизия', 'redstar'],
  ['tj', 1, 'ca', 'Tojikiston', 'Таджикистан', 'hbg'],
  ['tm', 1, 'ca', 'Turkmaniston', 'Туркменистан'],
  ['az', 1, 'ca', 'Ozarbayjon', 'Азербайджан'],
  ['ge', 1, 'ca', 'Gruziya', 'Грузия'],
  ['ru', 1, 'eu', 'Rossiya', 'Россия', 'slav'],
  ['tr', 1, 'me', 'Turkiya', 'Турция', 'cres'],
  ['jp', 1, 'ap', 'Yaponiya', 'Япония', 'disc'],
  ['cn', 1, 'ap', 'Xitoy', 'Китай', 'redstar'],
  ['kr', 1, 'ap', 'Janubiy Koreya', 'Южная Корея'],
  ['in', 1, 'ap', 'Hindiston', 'Индия'],
  ['pk', 1, 'ap', 'Pokiston', 'Пакистан', 'cres'],
  ['sa', 1, 'me', 'Saudiya Arabistoni', 'Саудовская Аравия'],
  ['us', 1, 'am', 'AQSh', 'США', 'stripes'],
  ['ca', 1, 'am', 'Kanada', 'Канада', 'rwr'],
  ['br', 1, 'am', 'Braziliya', 'Бразилия'],
  ['ar', 1, 'am', 'Argentina', 'Аргентина'],
  ['mx', 1, 'am', 'Meksika', 'Мексика', 'gwo'],
  ['gb', 1, 'eu', 'Buyuk Britaniya', 'Великобритания'],
  ['de', 1, 'eu', 'Germaniya', 'Германия'],
  ['fr', 1, 'eu', 'Fransiya', 'Франция'],
  ['it', 1, 'eu', 'Italiya', 'Италия', 'gwo'],
  ['es', 1, 'eu', 'Ispaniya', 'Испания'],
  ['pt', 1, 'eu', 'Portugaliya', 'Португалия'],
  ['ch', 1, 'eu', 'Shveytsariya', 'Швейцария'],
  ['ua', 1, 'eu', 'Ukraina', 'Украина'],
  ['gr', 1, 'eu', 'Gretsiya', 'Греция', 'stripes'],
  ['se', 1, 'eu', 'Shvetsiya', 'Швеция', 'nordic'],
  // ---- tier 2: standard ----
  ['am', 2, 'ca', 'Armaniston', 'Армения'],
  ['mn', 2, 'ca', 'Mongoliya', 'Монголия'],
  ['by', 2, 'eu', 'Belarus', 'Беларусь'],
  ['fi', 2, 'eu', 'Finlyandiya', 'Финляндия', 'nordic'],
  ['no', 2, 'eu', 'Norvegiya', 'Норвегия', 'nordic'],
  ['dk', 2, 'eu', 'Daniya', 'Дания', 'nordic'],
  ['ie', 2, 'eu', 'Irlandiya', 'Ирландия', 'gwo'],
  ['be', 2, 'eu', 'Belgiya', 'Бельгия', 'ro'],
  ['nl', 2, 'eu', 'Niderlandiya', 'Нидерланды', 'nl'],
  ['pl', 2, 'eu', 'Polsha', 'Польша', 'idmc'],
  ['at', 2, 'eu', 'Avstriya', 'Австрия', 'rwr'],
  ['cz', 2, 'eu', 'Chexiya', 'Чехия', 'czph'],
  ['hu', 2, 'eu', 'Vengriya', 'Венгрия', 'hbg'],
  ['hr', 2, 'eu', 'Xorvatiya', 'Хорватия', 'slav'],
  ['rs', 2, 'eu', 'Serbiya', 'Сербия', 'slav'],
  ['bg', 2, 'eu', 'Bolgariya', 'Болгария', 'hbg'],
  ['ro', 2, 'eu', 'Ruminiya', 'Румыния', 'ro'],
  ['lt', 2, 'eu', 'Litva', 'Литва', 'lbo'],
  ['lv', 2, 'eu', 'Latviya', 'Латвия', 'rwr'],
  ['ee', 2, 'eu', 'Estoniya', 'Эстония'],
  ['eg', 2, 'me', 'Misr', 'Египет', 'arab'],
  ['ir', 2, 'me', 'Eron', 'Иран', 'hbg'],
  ['iq', 2, 'me', 'Iroq', 'Ирак', 'arab'],
  ['sy', 2, 'me', 'Suriya', 'Сирия', 'arab'],
  ['jo', 2, 'me', 'Iordaniya', 'Иордания', 'arab'],
  ['lb', 2, 'me', 'Livan', 'Ливан'],
  ['ae', 2, 'me', 'BAA', 'ОАЭ', 'arab'],
  ['qa', 2, 'me', 'Qatar', 'Катар', 'qabh'],
  ['vn', 2, 'ap', 'Vyetnam', 'Вьетнам', 'redstar'],
  ['th', 2, 'ap', 'Tailand', 'Таиланд'],
  ['my', 2, 'ap', 'Malayziya', 'Малайзия', 'stripes'],
  ['id', 2, 'ap', 'Indoneziya', 'Индонезия', 'idmc'],
  ['ph', 2, 'ap', 'Filippin', 'Филиппины', 'czph'],
  ['sg', 2, 'ap', 'Singapur', 'Сингапур'],
  ['bd', 2, 'ap', 'Bangladesh', 'Бангладеш', 'disc'],
  ['np', 2, 'ap', 'Nepal', 'Непал'],
  ['au', 2, 'ap', 'Avstraliya', 'Австралия', 'aunz'],
  ['za', 2, 'af', 'Janubiy Afrika', 'ЮАР'],
  ['ng', 2, 'af', 'Nigeriya', 'Нигерия'],
  ['ke', 2, 'af', 'Keniya', 'Кения'],
  ['ma', 2, 'af', 'Marokash', 'Марокко', 'redstar'],
  ['dz', 2, 'af', 'Jazoir', 'Алжир', 'cres'],
  ['tn', 2, 'af', 'Tunis', 'Тунис', 'cres'],
  ['co', 2, 'am', 'Kolumbiya', 'Колумбия', 'grc'],
  ['pe', 2, 'am', 'Peru', 'Перу', 'rwr'],
  ['cl', 2, 'am', 'Chili', 'Чили'],
  ['cu', 2, 'am', 'Kuba', 'Куба'],
  ['jm', 2, 'am', 'Yamayka', 'Ямайка'],
  // ---- tier 3: hard (look-alikes and rarely seen) ----
  ['nz', 3, 'ap', 'Yangi Zelandiya', 'Новая Зеландия', 'aunz'],
  ['is', 3, 'eu', 'Islandiya', 'Исландия', 'nordic'],
  ['md', 3, 'eu', 'Moldova', 'Молдова', 'ro'],
  ['sk', 3, 'eu', 'Slovakiya', 'Словакия', 'slav'],
  ['si', 3, 'eu', 'Sloveniya', 'Словения', 'slav'],
  ['lu', 3, 'eu', 'Lyuksemburg', 'Люксембург', 'nl'],
  ['mc', 3, 'eu', 'Monako', 'Монако'],   // same flag as Indonesia: kept out of the look-alike group on purpose
  ['al', 3, 'eu', 'Albaniya', 'Албания'],
  ['mk', 3, 'eu', 'Shimoliy Makedoniya', 'Северная Македония'],
  ['ba', 3, 'eu', 'Bosniya va Gertsegovina', 'Босния и Герцеговина'],
  ['me', 3, 'eu', 'Chernogoriya', 'Черногория'],
  ['cy', 3, 'eu', 'Kipr', 'Кипр'],
  ['mt', 3, 'eu', 'Malta', 'Мальта'],
  ['kw', 3, 'me', 'Quvayt', 'Кувейт', 'arab'],
  ['bh', 3, 'me', 'Bahrayn', 'Бахрейн', 'qabh'],
  ['om', 3, 'me', 'Ummon', 'Оман'],
  ['ye', 3, 'me', 'Yaman', 'Йемен', 'arab'],
  ['sd', 3, 'af', 'Sudan', 'Судан', 'arab'],
  ['kp', 3, 'ap', 'Shimoliy Koreya', 'Северная Корея'],
  ['la', 3, 'ap', 'Laos', 'Лаос'],
  ['kh', 3, 'ap', 'Kambodja', 'Камбоджа'],
  ['bt', 3, 'ap', 'Butan', 'Бутан'],
  ['mv', 3, 'ap', 'Maldiv orollari', 'Мальдивы'],
  ['mm', 3, 'ap', 'Myanma', 'Мьянма'],
  ['lk', 3, 'ap', 'Shri-Lanka', 'Шри-Ланка'],
  ['gh', 3, 'af', 'Gana', 'Гана', 'paf'],
  ['sn', 3, 'af', 'Senegal', 'Сенегал', 'paf'],
  ['ml', 3, 'af', 'Mali', 'Мали', 'paf'],
  ['cm', 3, 'af', 'Kamerun', 'Камерун', 'paf'],
  ['ci', 3, 'af', 'Kot-d\'Ivuar', 'Кот-д’Ивуар', 'gwo'],
  ['et', 3, 'af', 'Efiopiya', 'Эфиопия', 'lbo'],
  ['ug', 3, 'af', 'Uganda', 'Уганда'],
  ['tz', 3, 'af', 'Tanzaniya', 'Танзания'],
  ['zw', 3, 'af', 'Zimbabve', 'Зимбабве'],
  ['ao', 3, 'af', 'Angola', 'Ангола'],
  ['mg', 3, 'af', 'Madagaskar', 'Мадагаскар'],
  ['so', 3, 'af', 'Somali', 'Сомали'],
  ['ec', 3, 'am', 'Ekvador', 'Эквадор', 'grc'],
  ['ve', 3, 'am', 'Venesuela', 'Венесуэла', 'grc'],
  ['bo', 3, 'am', 'Boliviya', 'Боливия', 'lbo'],
  ['uy', 3, 'am', 'Urugvay', 'Уругвай', 'stripes'],
  ['py', 3, 'am', 'Paragvay', 'Парагвай', 'nl'],
  ['gt', 3, 'am', 'Gvatemala', 'Гватемала', 'cam'],
  ['hn', 3, 'am', 'Gonduras', 'Гондурас', 'cam'],
  ['ni', 3, 'am', 'Nikaragua', 'Никарагуа', 'cam'],
  ['sv', 3, 'am', 'Salvador', 'Сальвадор', 'cam'],
  ['cr', 3, 'am', 'Kosta-Rika', 'Коста-Рика'],
  ['do', 3, 'am', 'Dominikan Respublikasi', 'Доминиканская Республика'],
  ['pa', 3, 'am', 'Panama', 'Панама']
];

export const FLAG_ISOS = ROWS.map(r => r[0]);
type Txt = { uz: string; ru: string };
const name = (i: number): Txt => ({ uz: ROWS[i][3], ru: ROWS[i][4] });

function shuffle<T>(rng: () => number, a: T[]): T[] {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}

/** 15 flag questions: 5 easy, 5 standard, 5 hard. `avoid` = row indexes from the previous session. */
export function buildFlags(rng: () => number, avoid: number[] = []) {
  const skip = new Set(avoid);
  // deno-lint-ignore no-explicit-any
  const items: any[] = [];
  for (const tier of [1, 2, 3]) {
    let pool = ROWS.map((_, i) => i).filter(i => ROWS[i][1] === tier && !skip.has(i));
    if (pool.length < 5) pool = ROWS.map((_, i) => i).filter(i => ROWS[i][1] === tier);
    for (const i of shuffle(rng, pool).slice(0, 5)) items.push(makeItem(i, rng));
  }
  return items;
}

function makeItem(i: number, rng: () => number) {
  const [iso, tier, region, , , group] = ROWS[i];
  const all = ROWS.map((_, k) => k).filter(k => k !== i);
  // Wrong answers: look-alike flags first (tier 2+), then the same region; anything well known for tier 1.
  const mates = tier >= 2 && group ? shuffle(rng, all.filter(k => ROWS[k][5] === group)) : [];
  const near = shuffle(rng, all.filter(k => tier === 1 ? ROWS[k][1] <= 2 : ROWS[k][2] === region));
  const wrongIdx: number[] = [];
  for (const k of [...mates.slice(0, tier === 3 ? 2 : 1), ...near, ...shuffle(rng, all)]) {
    if (wrongIdx.length >= 2) break;
    if (!wrongIdx.includes(k)) wrongIdx.push(k);
  }
  const options = shuffle(rng, [i, ...wrongIdx]);
  const n = name(i);
  return {
    type: 'flag' + tier, level: tier, c: i,
    data: { q: { uz: 'Bu qaysi davlatning bayrog\'i?', ru: 'Флаг какой страны?' }, flag: `f/${FILES[iso]}.svg` },
    options: options.map(name), answer: options.indexOf(i),
    explain: { uz: `Bu ${n.uz} bayrog'i.`, ru: `Это флаг страны «${n.ru}».` }
  };
}
