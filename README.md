# IQ test — Telegram Mini App (UZ / RU)

A free IQ test that opens inside Telegram. Every attempt generates new questions; the IQ score
calibrates itself from real players' results stored in Supabase.

## Files

| File | What it is |
|---|---|
| `index.html` | Page, styles (follows the user's Telegram theme) |
| `app.js` | Screens, timer, scoring, Supabase, sharing. **Settings at the top** |
| `gen.js` | Question generators (matrices, number series, rotation, odd one out, symbol equations, memory) |
| `i18n.js` | All Uzbek and Russian text |
| `supabase.sql` | Database schema (already applied to your project) |
| `supabase/functions/iq/` | Server function: questions, scoring, ranking (already deployed) |
| `cover.png` | 640×360 picture BotFather asks for |

## Setup

**Already done for you:** Supabase project `iq-test` (Frankfurt) with the database (`supabase.sql`)
and the server function `iq` (`supabase/functions/iq/`) deployed. `API_URL` in `app.js` already points to it.

### 1. Bot — BotFather
1. `/newbot` → name and username (e.g. `IqTestUzBot`). BotFather replies with a **token**. Keep it private.
2. In Supabase: **project iq-test → Edge Functions → Secrets → Add new secret**
   name `BOT_TOKEN`, value = the token. (Until this is set, tests still work but are not ranked.)

### 2. Hosting — GitHub Pages
1. Create a public repo, e.g. `iq-test`, and upload `index.html`, `app.js`, `gen.js`, `i18n.js`
   (the `supabase/` folder doesn't need to be public, but it does no harm).
2. **Settings → Pages → Branch: main, folder: / (root) → Save** → `https://ismoiljonmominov8-stack.github.io/iq-test/`.

### 3. Mini App link
1. BotFather `/newapp` → choose the bot → title, description, send `cover.png`, `/empty` for GIF
   → paste the GitHub Pages URL → short name, e.g. `test`. Link: `https://t.me/IqTestUzBot/test`.
2. Put that link in `APP_LINK` at the top of `app.js` and commit.
3. Optional: `/setmenubutton` → same URL, so the test also opens from the bot chat.

## Ranking (live table)
- Questions for ranked tests are created **on the server**; the phone gets them without answers.
  Answers are scored on the server, so a score can't be faked by editing the app.
- Every request is checked against Telegram's signature (`BOT_TOKEN`), so each result belongs to a real Telegram account.
- The ranking keeps each person's **best** attempt; one attempt per 24 hours is counted (others are shown but not ranked).
  IQ norms still use only each person's **first** attempt, so practice doesn't inflate scores. Max 30 attempts per person per day.
- Names are opt-in (Telegram first name only) and can be switched off on the ranking page. Under-16s are never shown.
- Attempts over the time limit (+90 s) or finished too fast (< 4 min full / < 2 min quick) don't enter the ranking.
- Outside Telegram (normal browser) the test still works but is not ranked.
- The table refreshes every 30 seconds while open.

## Notifications and sharing
- Players can switch on **rank notifications**. Every hour the server checks; if someone dropped 3+ places,
  the bot writes to them (at most once per 48 h) with a button to retake the test. A new personal record also gets a message.
  Turning notifications off deletes the stored Telegram ID.
- **Share** creates a picture card on the server (IQ, curve, rank) and Telegram's share dialog sends it with a short caption
  and a "take the test" button. Older Telegram versions fall back to a short text + `t.me/IQvsAIbot`.
- The bot replies to /start with an "open test" button and has a menu button that opens the app.
- Server parts: Supabase function `iq` (`supabase/functions/iq/`), hourly job `iq-notify` (Database → Cron), bucket `share` (Storage).

## How the score works
- **Fixed structure, random content.** The 32-question test always has the same type and difficulty
  at each position, so raw scores from different attempts are comparable.
- Until **300** valid results exist (`MIN_NORM_N`), the score uses a guessed norm and says so on screen.
- After that, IQ = the player's percentile among real results, converted to the IQ scale (mean 100, SD 15).
- Counted: each person's **first** attempt, ages 16+, not finished suspiciously fast.
- If you change the questions or their order, raise `FORM_VERSION` in `supabase/functions/iq/index.ts`
  and redeploy — norms and ranking restart from zero. `gen.js` exists twice (site + server); keep both copies identical.

## Known limits
- Someone can still cheat by looking things up or asking a friend during the test; no online test can stop that.
- The norm describes people who play IQ tests on Telegram, not the whole population.
