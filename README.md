# Choir Sight — Hold Your Part

**Live:** [https://removeableox.github.io/choir-sight/](https://removeableox.github.io/choir-sight/)

Sight-singing flashcards for **Soprano, Alto, Tenor, and Bass**. See the note, sing it in the right octave, hold ±35¢ to lock, then survive a 3-part choir distractor. Campaign levels, daily 7-card runs, combos, XP ranks, trophies, and adaptive weak-spot training — with on-device YIN pitch detection (nothing uploaded).

Guest mode works with no account. When Supabase is configured, sign in to sync progress across devices.

## Quick start

```bash
npm install
npm run dev
```

Open [http://127.0.0.1:43147](http://127.0.0.1:43147). Allow the microphone for pitch locks; headphones recommended with the choir distractor.

## How to use

1. Pick your voice part on first launch (clef and range follow the part).
2. Start **Daily**, a **Campaign** level, **Free Practice**, **Weak Spots**, or **Sing from a score**.
3. Enable the mic, sing the written pitch (right octave matters), and hold to lock.
4. Open **Stats** for a mastery heatmap and drill your weakest pitches.
5. Optional: **Sign in** to sync XP, trophies, and attempts across devices.

Progress stays in this browser’s `localStorage` until you sign in (Settings → Reset progress).

### Practice time, daily goals & streaks

- Only **active** practice counts (in a run, tab visible). Idle home, results screens, and hidden tabs do not.
- Set a daily time goal on the home hub (5 / 10 / 15 / 20 min or custom). Streaks are consecutive days you hit that goal.
- The shared calendar day for Daily Run seeds and streaks is **America/Toronto** (so the day does not flip at 7pm Eastern).
- An existing activity streak is preserved when you update; from then on the time goal is required.
- **Storage:** practice minutes, goal, and related counters live in the existing synced `progress` row — specifically inside the `mastery` JSON blob as `practiceSync`, plus `daily_streak` / `last_daily_date` columns already on the table. **No new Supabase migration is required.** RLS is unchanged. `practiceSync` is stripped before mastery heatmap / Weak Spots / Stats.

## Modes

- **Campaign** — 10 progressive levels (Unlock All available)
- **Daily Run** — deterministic 7-card gauntlet (UTC date seed) + shareable result
- **Free Practice** — sandbox (Settings → key / mode / distractor / Adaptive)
- **Weak Spots** — 8-card drill from your weakest pitches (works for guests too)
- **Sing from a score** — upload a photo or PDF of an SATB page; practice note-by-note or in time with piano. Time counts toward your daily goal and shows under Stats → Where time went. Unclear pages are rejected (no half-read guesses).
- **Steps & jumps** — short flash-card lines (3–5 notes) for practicing steps and leaps. Lock each written note in the right octave; tap Steps / Mixed / Jumps to lean the line. Works with the choir distractor.

### Score reader (on-device)

Choir Sight uses [homr-web](https://github.com/jymen/homr-web) (AGPL-3.0; see `LICENSE.homr-web` / `NOTICE.homr-web`) entirely in the browser — no server key. Models download on first use (or during `npm run omr:models` / CI deploy).

**Reads well:** clear, straight-on printed hymn-style grand staff with S+A on the treble staff and T+B on the bass staff (chorded voices).

**Usually rejects:** non-music photos, blurry/angled shots it can’t trust, dense published chorales it can’t read confidently, open-score pages with unnamed “Voice” parts, and layouts that don’t yield balanced SATB. Clear crowded scans get a density tip — not “hold the phone steady.”

```bash
npm run omr:models   # fetch ONNX models into public/models (gitignored)
```

## Set up Supabase

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor**, paste the contents of [`supabase/setup.sql`](supabase/setup.sql), and run it.
   - If an older paste left tables without privileges (clients get `42501 permission denied`), also run [`supabase/grants.sql`](supabase/grants.sql). This only grants table access to `authenticated`; RLS still limits each user to their own rows.
3. **Authentication → URL configuration**
   - Site URL: `https://removeableox.github.io/choir-sight/`
   - Redirect URLs: add `https://removeableox.github.io/choir-sight/` (and `http://127.0.0.1:43147/` for local)
4. Enable **Email** (magic link + password).
   - For smoother friend testing, Auth → Providers → Email → turn **Confirm email** off (otherwise new sign-ups must click the mail link before password sign-in works).
   - Google is **off by default** in the app (`enableGoogle` / `VITE_ENABLE_GOOGLE`). Only flip it on after enabling the Google provider in Supabase Auth and adding the Pages redirect URL — otherwise users hit a raw “Unsupported provider” error page.
5. Copy **Project URL** and the **anon / publishable** key (`sb_publishable_…` is fine).
6. Prefer GitHub repo **Settings → Secrets and variables → Actions → Variables**:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - Optional: `VITE_ENABLE_GOOGLE=true` once Google OAuth is configured
   - The app also ships client-safe defaults in `src/config.ts` when those variables aren’t set.
7. Re-run the **Deploy to GitHub Pages** workflow (or push to `main`).

Local env file (optional, never commit secrets):

```bash
# .env.local
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Dev server on port 43147 |
| `npm test` | Vitest unit tests |
| `npm run build` | Typecheck + production `dist/` (PWA-ready) |
| `npm run build:single` | One-file `choir-sight.html` (file:// friendly) |
| `npm run omr:models` | Download on-device score-reader models into `public/models` |
| `npm run capture:r11` | Playwright Round 11 visual suite |
| `node scripts/capture-sheet.mjs` | Screenshots for Sing from a score |

## Deploy (GitHub Pages)

Hosted at **https://removeableox.github.io/choir-sight/** via `.github/workflows/deploy-pages.yml`. Vite uses `base: './'` so assets resolve on the `/choir-sight/` subpath.

1. Push to `main` on [Removeableox/choir-sight](https://github.com/Removeableox/choir-sight).
2. Pages → Source: **GitHub Actions**.
3. Friends open the live URL; **Add to Home Screen** works on supported browsers.

## Shortcuts (in play)

- `Space` — Play tonic
- `H` — Hint
- `R` — Replay choir
- `N` / `→` — Skip

## Privacy

Microphone audio is processed on-device only. Account data (when signed in) lives in your Supabase project under RLS — users can only read/write their own rows. Installable hosted builds cache the app shell via a service worker for offline practice; attempts queue locally and sync when online.
