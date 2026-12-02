import { useEffect, useRef, useState } from 'react'
import { vexClef, vexKeySignature, pitchToVexKey } from '../lib/music/notation'
import type { ClefId, KeyDefinition, Pitch } from '../lib/music/types'

export type NoteHighlight = 'none' | 'active' | 'locked' | 'miss'

/** VexFlow default distance between staff lines (px in the viewBox). */
export const VF_LINE_SPACING = 10
/** Five-line staff span in viewBox units (4 gaps). */
export const VF_STAFF_SPAN = VF_LINE_SPACING * 4
/** Ledger / clef room above & below the five-line staff (±2.5 spaces). */
export const VF_LEDGER_ROOM = VF_LINE_SPACING * 2.5

interface StaffNotationProps {
  pitches: Pitch[]
  clef: ClefId
  keyDef: KeyDefinition
  activeIndex?: number
  highlights?: NoteHighlight[]
  className?: string
  /** single = centered measure; phrase = fill card width */
  layout?: 'single' | 'phrase'
}

function highlightColor(h: NoteHighlight): string | null {
  if (h === 'active') return '#2f5d50'
  if (h === 'locked') return '#1f7a4c'
  if (h === 'miss') return '#a33b3b'
  return null
}

/**
 * Classic stem rule: at/above staff middle → stem down; below → stem up.
 * Returns VexFlow Stem.UP (1) / Stem.DOWN (-1).
 */
export function stemDirectionForMidi(midi: number, clef: ClefId): 1 | -1 {
  // Staff-middle sounding pitch per clef (bass D3, treble B4, octave-down treble B3).
  const mid = clef === 'bass' ? 50 : clef === 'treble8vb' ? 59 : 71
  return midi >= mid ? -1 : 1
}

/**
 * CSS width for the notation host:
 * - single: 55–65% of card (min ~420px on desktop, nearly full width on mobile)
 * - phrase: full width minus a little padding
 */
export function staffCssWidth(availWidth: number, layout: 'single' | 'phrase'): number {
  if (layout === 'phrase') {
    return Math.max(200, Math.round(availWidth - 8))
  }
  if (availWidth < 420) {
    return Math.max(200, Math.round(availWidth - 12))
  }
  const pct = Math.round(availWidth * 0.6)
  return Math.min(availWidth - 8, Math.max(420, pct))
}

/** Target rendered line spacing from available width. */
export function targetLineSpacing(availWidth: number): number {
  if (availWidth >= 900) return 16
  if (availWidth >= 600) return 14
  if (availWidth >= 400) return 11
  return 10
}

/** Fixed vertical crop around the five-line staff — never depends on getBBox. */
export function staffViewBoxVertical(staveY: number): { vbY: number; vbH: number } {
  const staffTop = staveY
  const staffBot = staveY + VF_STAFF_SPAN
  // Ledger room + stem room, identical on every draw so mic/UI reflows cannot rescale.
  const padY = VF_LEDGER_ROOM + VF_LINE_SPACING * 6
  const vbY = staffTop - padY
  const vbH = staffBot + padY - vbY
  return { vbY, vbH }
}

export function StaffNotation({
  pitches,
  clef,
  keyDef,
  activeIndex = 0,
  highlights,
  className = '',
  layout = 'phrase',
}: StaffNotationProps) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const hostRef = useRef<HTMLDivElement>(null)
  const [availWidth, setAvailWidth] = useState(0)

  // Content fingerprints — parent re-renders (mic permission, pitch meter) must not
  // redraw VexFlow just because `pitches` / `highlights` are new array identities.
  const pitchKey = pitches.map((p) => p.midi).join(',')
  const highlightKey = (highlights ?? []).join(',')
  const keySig = `${keyDef.id}:${keyDef.accidentals.length}`

  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const update = () => {
      const w = el.clientWidth
      if (w <= 0) return
      // Ignore scrollbar / sub-pixel jitter so listening UI cannot shrink the staff.
      setAvailWidth((prev) => (prev > 0 && Math.abs(prev - w) < 2 ? prev : w))
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const host = hostRef.current
    if (!host || availWidth < 40) return
    let cancelled = false
    let fontRedrawTimer: number | null = null
    let fontRetryUsed = false

    const paint = async () => {
      // Import first so VexFlow registers Bravura/Academico faces, then wait briefly.
      // Never block forever: iOS Safari / in-app WKWebView can leave fonts.load pending
      // indefinitely → blank staff card with only centered "C MAJOR · ADAPTIVE".
      let vf: typeof import('vexflow')
      try {
        vf = await import('vexflow')
      } catch (err) {
        console.error('StaffNotation: vexflow import failed', err)
        return
      }
      if (cancelled || !hostRef.current) return

      await ensureMusicFonts(900)
      if (cancelled || !hostRef.current) return

      const { Accidental, BarlineType, Formatter, Renderer, Stave, StaveNote } = vf

      const cssW = staffCssWidth(availWidth, layout)
      const spacingPx = targetLineSpacing(availWidth)
      const scale = spacingPx / VF_LINE_SPACING
      const logicalW = Math.max(160, Math.round(cssW / scale))

      // Tall canvas so stems/ledgers paint; final crop is deterministic (not getBBox).
      const staveY = Math.ceil(VF_LEDGER_ROOM + VF_LINE_SPACING * 4) // ~65
      const canvasH = staveY + VF_STAFF_SPAN + Math.ceil(VF_LINE_SPACING * 14)

      host.style.maxWidth = '100%'
      host.style.marginLeft = 'auto'
      host.style.marginRight = 'auto'
      host.style.display = 'block'
      host.style.overflow = 'visible'

      try {
        // Clear only inside try, after fonts wait, so a hang/failure cannot wipe a prior draw.
        host.innerHTML = ''

        const renderer = new Renderer(host, Renderer.Backends.SVG)
        renderer.resize(logicalW, canvasH)
        const context = renderer.getContext()
        context.setFont('Source Sans 3', 10)

        const clefInfo = vexClef(clef)
        const staveW = logicalW - 12
        const stave = new Stave(6, staveY, staveW)
        if (clefInfo.annotation) {
          stave.addClef(clefInfo.clef, 'default', clefInfo.annotation)
        } else {
          stave.addClef(clefInfo.clef)
        }
        stave.addKeySignature(vexKeySignature(keyDef))
        // Flash-card lines are not measures — suppress begin/end barlines.
        stave.setBegBarType(BarlineType.NONE)
        stave.setEndBarType(BarlineType.NONE)
        stave.setStyle({ strokeStyle: '#2a2a28', fillStyle: '#2a2a28' })
        stave.setContext(context).draw()

        if (pitches.length > 0) {
          const notes = pitches.map((p, i) => {
            const key = pitchToVexKey(p, clef, keyDef)
            const stemDirection = stemDirectionForMidi(p.midi, clef)
            const note = new StaveNote({
              keys: [key],
              duration: 'q',
              clef: clefInfo.clef,
              autoStem: false,
              stemDirection,
            })
            note.setStemDirection(stemDirection)

            const accidental = extractAccidental(key)
            if (accidental && needsPrintedAccidental(p, keyDef)) {
              note.addModifier(new Accidental(accidental))
            }

            const h: NoteHighlight =
              highlights?.[i] ??
              (i === activeIndex ? 'active' : i < activeIndex ? 'locked' : 'none')
            const color = highlightColor(h)
            const ink = color ?? '#1c1c1a'
            note.setStyle({ fillStyle: ink, strokeStyle: ink })
            note.setStemStyle({ fillStyle: ink, strokeStyle: ink })
            return note
          })

          // FormatAndDraw (no Voice) — avoids measure/barline artifacts on short cards.
          Formatter.FormatAndDraw(context, stave, notes)
        }

        // Deterministic crop: fixed vertical band; full stave width horizontally.
        // getBBox was changing between mic idle → listening redraws and rescaled the staff.
        const padX = 10
        const { vbY, vbH } = staffViewBoxVertical(staveY)
        const vbX = 0 - padX
        const vbW = logicalW + padX * 2

        host.dataset.lineSpacing = String(spacingPx)
        host.dataset.staffSpan = String(VF_STAFF_SPAN * scale)
        host.dataset.cssWidth = String(cssW)
        host.dataset.viewBox = `${vbX} ${vbY} ${vbW} ${vbH}`

        finalizeSvg(host, vbX, vbY, vbW, vbH, cssW)
      } catch (err) {
        console.error('StaffNotation: draw failed', err)
        return
      }

      // If fonts raced anyway, notehead hitboxes stay ~31px — redraw once ready.
      if (noteheadMetricsLookBroken(host) && !cancelled && !fontRetryUsed) {
        fontRetryUsed = true
        fontRedrawTimer = window.setTimeout(() => {
          void paint()
        }, 160)
      }
    }

    void paint()

    return () => {
      cancelled = true
      if (fontRedrawTimer != null) window.clearTimeout(fontRedrawTimer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pitchKey/highlightKey/keySig stabilize array props
  }, [availWidth, pitchKey, clef, keySig, activeIndex, highlightKey, layout])

  return (
    <div
      ref={wrapRef}
      className={`staff-wrap w-full ${className}`}
      data-testid="staff-notation"
      data-layout={layout}
      role="img"
      aria-label="Musical staff with practice notes"
    >
      <div
        ref={hostRef}
        className={`staff-notation ${layout === 'single' ? 'staff-single' : 'staff-phrase'}`}
        data-testid="staff-host"
      />
    </div>
  )
}

/**
 * Apply viewBox from measured content bounds, then CSS-scale to cssW so
 * line spacing = VF_LINE_SPACING × (cssW / viewBoxWidth).
 */
function finalizeSvg(
  host: HTMLDivElement,
  vbX: number,
  vbY: number,
  vbW: number,
  vbH: number,
  cssW: number,
): void {
  const svg = host.querySelector('svg')
  if (!svg) return
  const cssH = Math.round(vbH * (cssW / vbW))
  host.style.width = `${cssW}px`
  host.style.height = `${cssH}px`
  host.style.overflow = 'visible'
  svg.setAttribute('viewBox', `${vbX} ${vbY} ${vbW} ${vbH}`)
  svg.removeAttribute('width')
  svg.removeAttribute('height')
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet')
  svg.style.width = `${cssW}px`
  svg.style.height = `${cssH}px`
  svg.style.overflow = 'visible'
  svg.style.display = 'block'
  svg.style.maxWidth = '100%'
  svg.style.marginInline = 'auto'
}

function extractAccidental(vexKey: string): string | null {
  // Match accidental after the letter only — plain "b/3" is B natural, not flat.
  const body = vexKey.split('/')[0] ?? ''
  if (body.includes('#')) return '#'
  if (body.length > 1 && body.endsWith('b')) return 'b'
  return null
}

function needsPrintedAccidental(pitch: Pitch, key: KeyDefinition): boolean {
  return !key.scalePcs.includes(pitch.pitchClass)
}

/**
 * Wait until Bravura can measure noteheads; otherwise stems attach to fallback widths.
 * Always time out — some iOS / in-app browsers never resolve fonts.load / fonts.ready.
 */
async function ensureMusicFonts(budgetMs = 900): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return
  const deadline = new Promise<void>((resolve) => {
    window.setTimeout(resolve, budgetMs)
  })
  try {
    await Promise.race([
      deadline,
      (async () => {
        await Promise.all([
          document.fonts.load('30pt Bravura'),
          document.fonts.load('30pt Academico'),
        ])
        await document.fonts.ready
      })(),
    ])
  } catch {
    // Draw with whatever is available; paint() may retry if metrics look broken.
  }
}

/** Fallback glyph metrics make the notehead hitbox ~31px; real Bravura is ~12px. */
function noteheadMetricsLookBroken(host: HTMLElement): boolean {
  const rect = host.querySelector('.vf-stavenote rect')
  if (!rect) return false
  const w = Number(rect.getAttribute('width') || 0)
  return w > 20
}
