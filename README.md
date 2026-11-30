# Choir Sight — Hold Your Part

A Krillion-inspired choir sight-singing game: campaign levels, daily 7-card runs, combos, XP ranks, and trophies — powered by VexFlow notation, YIN pitch detection, and a 3-part choir distractor.

## Quick start

```bash
npm install
npm run dev
```

Open [http://127.0.0.1:43147](http://127.0.0.1:43147). Allow the microphone for pitch locks; headphones recommended with the choir distractor.

## Modes

- **Campaign** — 10 progressive levels (Unlock All available)
- **Daily Run** — deterministic 7-card gauntlet (UTC date seed) + shareable emoji grid
- **Free Practice** — open sandbox (Settings → key / mode / distractor)

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Dev server on port 43147 |
| `npm test` | Vitest unit tests |
| `npm run build` | Typecheck + production build |
| `npm run build:single` | One-file `choir-sight.html` (open in Chrome/Safari/Edge) |

### Shareable build

```bash
npm run build:single
```

Open `choir-sight.html` directly in a desktop browser. Allow the microphone when prompted. Progress is stored in that browser’s `localStorage` (Settings → Reset progress to clear).

## Shortcuts (in play)

- `Space` — Play tonic
- `H` — Hint
- `R` — Replay choir
- `N` / `→` — Skip
