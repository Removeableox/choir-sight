# Choir Sight — Hold Your Part

**Live:** [https://removeableox.github.io/choir-sight/](https://removeableox.github.io/choir-sight/)

Sight-singing flashcards for **Soprano, Alto, Tenor, and Bass**. See the note, sing it in the right octave, hold ±35¢ to lock, then survive a 3-part choir distractor. Campaign levels, daily 7-card runs, combos, XP ranks, and trophies — with on-device YIN pitch detection (nothing uploaded).

## Quick start

```bash
npm install
npm run dev
```

Open [http://127.0.0.1:43147](http://127.0.0.1:43147). Allow the microphone for pitch locks; headphones recommended with the choir distractor.

## How to use

1. Pick your voice part on first launch (clef and range follow the part).
2. Start **Daily**, a **Campaign** level, or **Free Practice**.
3. Enable the mic, sing the written pitch (right octave matters), and hold to lock.
4. Optional Settings → **Test mic**; Help covers scoring, stars, combos, and Octave Guard.

Progress stays in this browser’s `localStorage` (Settings → Reset progress).

## Modes

- **Campaign** — 10 progressive levels (Unlock All available)
- **Daily Run** — deterministic 7-card gauntlet (UTC date seed) + shareable result
- **Free Practice** — sandbox (Settings → key / mode / distractor)

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Dev server on port 43147 |
| `npm test` | Vitest unit tests |
| `npm run build` | Typecheck + production `dist/` (PWA-ready) |
| `npm run build:single` | One-file `choir-sight.html` (file:// friendly) |
| `npm run capture:r9` | Playwright visual / clipping capture suite |

### Shareable single file

```bash
npm run build:single
```

Open `choir-sight.html` in Chrome, Safari, or Edge. The service worker is **not** registered on `file://`, so the single-file build keeps working offline as a plain page.

## Deploy (GitHub Pages)

Hosted at **https://removeableox.github.io/choir-sight/** via `.github/workflows/deploy-pages.yml`. Vite uses `base: './'` so assets resolve on the `/choir-sight/` subpath (and any other static host).

1. Push to `main` on [Removeableox/choir-sight](https://github.com/Removeableox/choir-sight).
2. Repo **Settings → Pages → Build and deployment → Source: GitHub Actions** (or enable via API with `build_type=workflow`).
3. The workflow builds `dist/` and deploys Pages.
4. Friends can open the live URL and **Add to Home Screen** on supported browsers.

## Shortcuts (in play)

- `Space` — Play tonic
- `H` — Hint
- `R` — Replay choir
- `N` / `→` — Skip

## Privacy

Microphone audio is processed on-device only. No accounts, no uploads. Installable hosted builds cache the app shell via a service worker for offline practice.
