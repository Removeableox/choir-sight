# Choir Sight

Sight-singing flashcards for choir singers — instantaneous clef-reading in key, with live microphone pitch detection and a 3-part choir distractor so you can practice holding your own SATB part.

## Features

- **SATB parts** with realistic ranges and clefs (Bass default, Treble 8vb for Tenor)
- **Single note** and **phrase** modes (4 or 6 notes) with musical voice-leading
- **3-Part Choir Distractor** — hear the other three voices; your part stays muted
- **YIN pitch detection** (65–1200 Hz), octave-strict matching, and octave-slip coaching
- **VexFlow** staff engraving with key signatures and active-note highlighting
- Session stats: completed, streak, average lock-in time, octave slips

## Quick start

```bash
npm install
npm run dev
```

Open [http://127.0.0.1:43147](http://127.0.0.1:43147). Allow microphone access for pitch detection; headphones are recommended when the choir distractor is on.

## Scripts

| Command        | Description                |
| -------------- | -------------------------- |
| `npm run dev`  | Dev server on port 43147   |
| `npm test`     | Vitest unit tests          |
| `npm run build`| Typecheck + production build |

## Keyboard shortcuts

- `Space` — Play key / tonic cadence
- `H` — Play hint (marks card assisted)
- `R` — Replay choir distractor
- `N` / `→` — Skip / next card
