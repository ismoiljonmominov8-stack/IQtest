// Geography quiz: countries and capitals in Uzbek and Russian.
// Row: [tier 1-3, region, uz country, uz capital, ru country, ru capital, uz trap city?, ru trap city?]
// tier 1 = easy, 2 = standard, 3 = hard. A trap is a famous city that is NOT the capital (used from tier 2).
// Left out on purpose: disputed or split capitals (Israel, Palestine, Kosovo, Western Sahara, Taiwan,
// Bolivia, South Africa, Sri Lanka, Eswatini, Benin, Yemen, Sudan, Indonesia) and countries whose capital
// has the same name (Singapore, Kuwait, Luxembourg...).
type Row = [number, string, string, string, string, string, string?, string?];

const ROWS: Row[] = [
  // ---- tier 1: easy ----
  [1, 'eu', 'Fransiya', 'Parij', 'Франция', 'Париж'],
  [1, 'eu', 'Germaniya', 'Berlin', 'Германия', 'Берлин'],
  [1, 'eu', 'Italiya', 'Rim', 'Италия', 'Рим'],
  [1, 'eu', 'Ispaniya', 'Madrid', 'Испания', 'Мадрид'],
  [1, 'eu', 'Buyuk Britaniya', 'London', 'Великобритания', 'Лондон'],
  [1, 'eu', 'Rossiya', 'Moskva', 'Россия', 'Москва'],
  [1, 'eu', 'Ukraina', 'Kiyev', 'Украина', 'Киев'],
  [1, 'eu', 'Belarus', 'Minsk', 'Беларусь', 'Минск'],
  [1, 'eu', 'Portugaliya', 'Lissabon', 'Португалия', 'Лиссабон'],
  [1, 'eu', 'Gretsiya', 'Afina', 'Греция', 'Афины'],
  [1, 'eu', 'Avstriya', 'Vena', 'Австрия', 'Вена'],
  [1, 'eu', 'Polsha', 'Varshava', 'Польша', 'Варшава'],
  [1, 'eu', 'Chexiya', 'Praga', 'Чехия', 'Прага'],
  [1, 'eu', 'Niderlandiya', 'Amsterdam', 'Нидерланды', 'Амстердам'],
  [1, 'ca', 'Qirg\'iziston', 'Bishkek', 'Киргизия', 'Бишкек'],
  [1, 'ca', 'Tojikiston', 'Dushanbe', 'Таджикистан', 'Душанбе'],
  [1, 'ca', 'Turkmaniston', 'Ashxobod', 'Туркменистан', 'Ашхабад'],
  [1, 'ca', 'Afg\'oniston', 'Kobul', 'Афганистан', 'Кабул'],
  [1, 'ca', 'Ozarbayjon', 'Boku', 'Азербайджан', 'Баку'],
  [1, 'ca', 'Gruziya', 'Tbilisi', 'Грузия', 'Тбилиси'],
  [1, 'ca', 'Armaniston', 'Yerevan', 'Армения', 'Ереван'],
  [1, 'ca', 'Mongoliya', 'Ulan-Bator', 'Монголия', 'Улан-Батор'],
  [1, 'me', 'Eron', 'Tehron', 'Иран', 'Тегеран'],
  [1, 'me', 'Saudiya Arabistoni', 'Ar-Riyod', 'Саудовская Аравия', 'Эр-Рияд'],
  [1, 'me', 'Iroq', 'Bag\'dod', 'Ирак', 'Багдад'],
  [1, 'me', 'Misr', 'Qohira', 'Египет', 'Каир'],
  [1, 'ap', 'Yaponiya', 'Tokio', 'Япония', 'Токио'],
  [1, 'ap', 'Xitoy', 'Pekin', 'Китай', 'Пекин'],
  [1, 'ap', 'Janubiy Koreya', 'Seul', 'Южная Корея', 'Сеул'],
  [1, 'ap', 'Shimoliy Koreya', 'Pxenyan', 'Северная Корея', 'Пхеньян'],
  [1, 'ap', 'Hindiston', 'Nyu-Dehli', 'Индия', 'Нью-Дели'],
  [1, 'ap', 'Tailand', 'Bangkok', 'Таиланд', 'Бангкок'],
  [1, 'am', 'AQSh', 'Vashington', 'США', 'Вашингтон'],
  [1, 'am', 'Meksika', 'Mexiko', 'Мексика', 'Мехико'],
  [1, 'am', 'Argentina', 'Buenos-Ayres', 'Аргентина', 'Буэнос-Айрес'],
  [1, 'am', 'Kuba', 'Gavana', 'Куба', 'Гавана'],
  // ---- tier 2: standard ----
  [2, 'ca', 'Qozog\'iston', 'Astana', 'Казахстан', 'Астана', 'Olmaota', 'Алматы'],
  [2, 'me', 'Turkiya', 'Anqara', 'Турция', 'Анкара', 'Istanbul', 'Стамбул'],
  [2, 'am', 'Kanada', 'Ottava', 'Канада', 'Оттава', 'Toronto', 'Торонто'],
  [2, 'ap', 'Avstraliya', 'Kanberra', 'Австралия', 'Канберра', 'Sidney', 'Сидней'],
  [2, 'am', 'Braziliya', 'Braziliya', 'Бразилия', 'Бразилиа', 'Rio-de-Janeyro', 'Рио-де-Жанейро'],
  [2, 'eu', 'Shveytsariya', 'Bern', 'Швейцария', 'Берн', 'Syurix', 'Цюрих'],
  [2, 'ap', 'Pokiston', 'Islomobod', 'Пакистан', 'Исламабад', 'Karachi', 'Карачи'],
  [2, 'me', 'BAA', 'Abu-Dabi', 'ОАЭ', 'Абу-Даби', 'Dubay', 'Дубай'],
  [2, 'ap', 'Vyetnam', 'Xanoy', 'Вьетнам', 'Ханой', 'Xoshimin', 'Хошимин'],
  [2, 'af', 'Marokash', 'Rabot', 'Марокко', 'Рабат', 'Kasablanka', 'Касабланка'],
  [2, 'eu', 'Vengriya', 'Budapesht', 'Венгрия', 'Будапешт'],
  [2, 'eu', 'Shvetsiya', 'Stokgolm', 'Швеция', 'Стокгольм'],
  [2, 'eu', 'Norvegiya', 'Oslo', 'Норвегия', 'Осло'],
  [2, 'eu', 'Finlyandiya', 'Xelsinki', 'Финляндия', 'Хельсинки'],
  [2, 'eu', 'Daniya', 'Kopengagen', 'Дания', 'Копенгаген'],
  [2, 'eu', 'Irlandiya', 'Dublin', 'Ирландия', 'Дублин'],
  [2, 'eu', 'Belgiya', 'Bryussel', 'Бельгия', 'Брюссель'],
  [2, 'eu', 'Ruminiya', 'Buxarest', 'Румыния', 'Бухарест'],
  [2, 'eu', 'Bolgariya', 'Sofiya', 'Болгария', 'София'],
  [2, 'eu', 'Serbiya', 'Belgrad', 'Сербия', 'Белград'],
  [2, 'eu', 'Xorvatiya', 'Zagreb', 'Хорватия', 'Загреб'],
  [2, 'eu', 'Litva', 'Vilnyus', 'Литва', 'Вильнюс'],
  [2, 'eu', 'Latviya', 'Riga', 'Латвия', 'Рига'],
  [2, 'eu', 'Estoniya', 'Tallin', 'Эстония', 'Таллин'],
  [2, 'eu', 'Moldova', 'Kishinyov', 'Молдова', 'Кишинёв'],
  [2, 'me', 'Iordaniya', 'Ammon', 'Иордания', 'Амман'],
  [2, 'me', 'Suriya', 'Damashq', 'Сирия', 'Дамаск'],
  [2, 'me', 'Livan', 'Bayrut', 'Ливан', 'Бейрут'],
  [2, 'me', 'Qatar', 'Doha', 'Катар', 'Доха'],
  [2, 'ap', 'Filippin', 'Manila', 'Филиппины', 'Манила'],
  [2, 'ap', 'Malayziya', 'Kuala-Lumpur', 'Малайзия', 'Куала-Лумпур'],
  [2, 'ap', 'Nepal', 'Katmandu', 'Непал', 'Катманду'],
  [2, 'ap', 'Bangladesh', 'Dakka', 'Бангладеш', 'Дакка'],
  [2, 'af', 'Keniya', 'Nayrobi', 'Кения', 'Найроби'],
  [2, 'af', 'Efiopiya', 'Addis-Abeba', 'Эфиопия', 'Аддис-Абеба'],
  [2, 'af', 'Liviya', 'Tripoli', 'Ливия', 'Триполи'],
  [2, 'am', 'Kolumbiya', 'Bogota', 'Колумбия', 'Богота'],
  [2, 'am', 'Peru', 'Lima', 'Перу', 'Лима'],
  [2, 'am', 'Chili', 'Santyago', 'Чили', 'Сантьяго'],
  [2, 'am', 'Venesuela', 'Karakas', 'Венесуэла', 'Каракас'],
  // ---- tier 3: hard ----
  [3, 'ap', 'Yangi Zelandiya', 'Vellington', 'Новая Зеландия', 'Веллингтон', 'Oklend', 'Окленд'],
  [3, 'af', 'Nigeriya', 'Abuja', 'Нигерия', 'Абуджа', 'Lagos', 'Лагос'],
  [3, 'ap', 'Myanma', 'Naypyido', 'Мьянма', 'Нейпьидо', 'Yangon', 'Янгон'],
  [3, 'af', 'Tanzaniya', 'Dodoma', 'Танзания', 'Додома', 'Dar-es-Salom', 'Дар-эс-Салам'],
  [3, 'af', 'Kot-d\'Ivuar', 'Yamusukro', 'Кот-д’Ивуар', 'Ямусукро', 'Abidjan', 'Абиджан'],
  [3, 'am', 'Ekvador', 'Kito', 'Эквадор', 'Кито', 'Guayakil', 'Гуаякиль'],
  [3, 'af', 'Kamerun', 'Yaunde', 'Камерун', 'Яунде', 'Duala', 'Дуала'],
  [3, 'eu', 'Slovakiya', 'Bratislava', 'Словакия', 'Братислава'],
  [3, 'eu', 'Sloveniya', 'Lyublyana', 'Словения', 'Любляна'],
  [3, 'eu', 'Islandiya', 'Reykyavik', 'Исландия', 'Рейкьявик'],
  [3, 'eu', 'Albaniya', 'Tirana', 'Албания', 'Тирана'],
  [3, 'eu', 'Shimoliy Makedoniya', 'Skopye', 'Северная Македония', 'Скопье'],
  [3, 'eu', 'Bosniya va Gertsegovina', 'Sarayevo', 'Босния и Герцеговина', 'Сараево'],
  [3, 'eu', 'Chernogoriya', 'Podgoritsa', 'Черногория', 'Подгорица'],
  [3, 'eu', 'Kipr', 'Nikosiya', 'Кипр', 'Никосия'],
  [3, 'eu', 'Malta', 'Valletta', 'Мальта', 'Валлетта'],
  [3, 'me', 'Ummon', 'Masqat', 'Оман', 'Маскат'],
  [3, 'me', 'Bahrayn', 'Manama', 'Бахрейн', 'Манама'],
  [3, 'ap', 'Kambodja', 'Pnompen', 'Камбоджа', 'Пномпень'],
  [3, 'ap', 'Laos', 'Vyentyan', 'Лаос', 'Вьентьян'],
  [3, 'ap', 'Butan', 'Thimphu', 'Бутан', 'Тхимпху'],
  [3, 'ap', 'Maldiv orollari', 'Male', 'Мальдивы', 'Мале'],
  [3, 'af', 'Gana', 'Akkra', 'Гана', 'Аккра'],
  [3, 'af', 'Senegal', 'Dakar', 'Сенегал', 'Дакар'],
  [3, 'af', 'Angola', 'Luanda', 'Ангола', 'Луанда'],
  [3, 'af', 'Zimbabve', 'Xarare', 'Зимбабве', 'Хараре'],
  [3, 'af', 'Uganda', 'Kampala', 'Уганда', 'Кампала'],
  [3, 'af', 'Madagaskar', 'Antananarivu', 'Мадагаскар', 'Антананариву'],
  [3, 'af', 'Mali', 'Bamako', 'Мали', 'Бамако'],
  [3, 'af', 'Somali', 'Mogadishu', 'Сомали', 'Могадишо'],
  [3, 'am', 'Urugvay', 'Montevideo', 'Уругвай', 'Монтевидео'],
  [3, 'am', 'Paragvay', 'Asunson', 'Парагвай', 'Асунсьон'],
  [3, 'am', 'Yamayka', 'Kingston', 'Ямайка', 'Кингстон']
];

export const GEO_SECONDS = 150;
export const GEO_PER_TIER = 5;
type Txt = { uz: string; ru: string };
export type GeoItem = {
  type: string; level: number; c: number;          // c = row index, used to avoid repeats next session
  data: { q: Txt }; options: Txt[]; answer: number; explain: Txt;
};

const country = (i: number): Txt => ({ uz: ROWS[i][2], ru: ROWS[i][4] });
const capital = (i: number): Txt => ({ uz: ROWS[i][3], ru: ROWS[i][5] });

function shuffle<T>(rng: () => number, a: T[]): T[] {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}

/** 15 questions: 5 easy, 5 standard, 5 hard. `avoid` = row indexes from the player's previous session. */
export function buildGeo(rng: () => number, avoid: number[] = []): GeoItem[] {
  const skip = new Set(avoid);
  const items: GeoItem[] = [];
  for (const tier of [1, 2, 3]) {
    let pool = ROWS.map((_, i) => i).filter(i => ROWS[i][0] === tier && !skip.has(i));
    if (pool.length < GEO_PER_TIER) pool = ROWS.map((_, i) => i).filter(i => ROWS[i][0] === tier);
    for (const i of shuffle(rng, pool).slice(0, GEO_PER_TIER)) items.push(makeItem(i, rng));
  }
  return items;
}

function makeItem(i: number, rng: () => number): GeoItem {
  const [tier, region, , , , , trapUz, trapRu] = ROWS[i];
  const hasTrap = tier >= 2 && !!trapUz;
  // Mostly "capital of X?", sometimes reversed. Trap countries are always asked capital-first.
  const reverse = !hasTrap && rng() < 0.4;
  // Wrong answers: same region from tier 2 up (so elimination doesn't help), anything well known for tier 1.
  const others = ROWS.map((_, k) => k).filter(k => k !== i &&
    (tier === 1 ? ROWS[k][0] <= 2 : ROWS[k][1] === region));
  const picked = shuffle(rng, others);
  const wrong: Txt[] = [];
  if (!reverse && hasTrap) wrong.push({ uz: trapUz!, ru: trapRu! });
  for (const k of picked) {
    if (wrong.length >= 2) break;
    const w = reverse ? country(k) : capital(k);
    const right = reverse ? country(i) : capital(i);
    if (w.uz !== right.uz && !wrong.some(x => x.uz === w.uz)) wrong.push(w);
  }
  const right = reverse ? country(i) : capital(i);
  const options = shuffle(rng, [right, ...wrong]);
  const c = country(i), cap = capital(i);
  const q = reverse
    ? { uz: `${cap.uz} qaysi davlatning poytaxti?`, ru: `${cap.ru} — столица какой страны?` }
    : { uz: `${c.uz}ning poytaxti qaysi shahar?`, ru: `Какой город — столица страны «${c.ru}»?` };
  let explain = { uz: `${c.uz} poytaxti — ${cap.uz}.`, ru: `Столица страны «${c.ru}» — ${cap.ru}.` };
  if (hasTrap) explain = {
    uz: `${explain.uz} ${trapUz} — mashhur shahar, lekin poytaxt emas.`,
    ru: `${explain.ru} ${trapRu} — известный город, но не столица.`
  };
  return { type: 'geo' + tier, level: tier, c: i, data: { q }, options, answer: options.indexOf(right), explain };
}

export const GEO_COUNT = ROWS.length;
