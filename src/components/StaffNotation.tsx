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

  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const update = () => {
      const w = el.clientWidth
      if (w > 0) setAvailWidth(w)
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

    void (async () => {
      const { Accidental, Formatter, Renderer, Stave, StaveNote, Voice } = await import('vexflow')
      if (cancelled || !hostRef.current) return

      const noteCount = Math.max(1, pitches.length)
      const cssW = staffCssWidth(availWidth, layout)
      const spacingPx = targetLineSpacing(availWidth)
      const scale = spacingPx / VF_LINE_SPACING
      const logicalW = Math.max(160, Math.round(cssW / scale))

      // Tall canvas first so down-stems / low ledgers are actually drawn (not clipped
      // by the SVG viewport) before we crop with getBBox.
      const staveY = Math.ceil(VF_LEDGER_ROOM + VF_LINE_SPACING * 4) // ~65
      const canvasH = staveY + VF_STAFF_SPAN + Math.ceil(VF_LINE_SPACING * 14) // room for long stems

      host.innerHTML = ''
      host.style.maxWidth = '100%'
      host.style.marginLeft = 'auto'
      host.style.marginRight = 'auto'
      host.style.display = 'block'
      host.style.overflow = 'visible'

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
      stave.setStyle({ strokeStyle: '#2a2a28', fillStyle: '#2a2a28' })
      stave.setContext(context).draw()

      const drawnNotes: InstanceType<typeof StaveNote>[] = []
      if (pitches.length > 0) {
        const notes = pitches.map((p, i) => {
          const key = pitchToVexKey(p, clef, keyDef)
          const note = new StaveNote({
            keys: [key],
            duration: 'q',
            clef: clefInfo.clef,
            autoStem: true,
          })

          const accidental = extractAccidental(key)
          if (accidental && needsPrintedAccidental(p, keyDef)) {
            note.addModifier(new Accidental(accidental))
          }

          const h: NoteHighlight =
            highlights?.[i] ??
            (i === activeIndex ? 'active' : i < activeIndex ? 'locked' : 'none')
          const color = highlightColor(h)
          if (color) {
            note.setStyle({ fillStyle: color, strokeStyle: color })
          } else {
            note.setStyle({ fillStyle: '#1c1c1a', strokeStyle: '#1c1c1a' })
          }
          return note
        })

        const reserved =
          layout === 'single' ? 92 : 90 + Math.min(24, keyDef.accidentals.length * 8)
        const noteArea = Math.max(
          layout === 'single' ? 80 : 180,
          staveW - reserved,
        )
        const voice = new Voice({ numBeats: noteCount, beatValue: 4 })
        voice.setStrict(false)
        voice.addTickables(notes)
        new Formatter().joinVoices([voice]).format([voice], noteArea)
        voice.draw(context, stave)
        drawnNotes.push(...notes)
      }

      // Real bounds from VexFlow + SVG getBBox (clefs, ledgers, stems, noteheads)
      const pad = 10
      let minX = 0
      let minY = 0
      let maxX = logicalW
      let maxY = canvasH

      const absorb = (bb: { getX(): number; getY(): number; getW(): number; getH(): number } | null | undefined) => {
        if (!bb) return
        minX = Math.min(minX, bb.getX())
        minY = Math.min(minY, bb.getY())
        maxX = Math.max(maxX, bb.getX() + bb.getW())
        maxY = Math.max(maxY, bb.getY() + bb.getH())
      }

      try {
        // Reset to stave first, then expand
        const sb = stave.getBoundingBox?.()
        if (sb) {
          minX = sb.getX()
          minY = sb.getY()
          maxX = sb.getX() + sb.getW()
          maxY = sb.getY() + sb.getH()
        }
        for (const n of drawnNotes) absorb(n.getBoundingBox?.())
      } catch {
        /* fall through to SVG bbox */
      }

      const svgEl = host.querySelector('svg')
      if (svgEl) {
        try {
          const gb = svgEl.getBBox()
          if (gb.width > 0 && gb.height > 0) {
            minX = Math.min(minX, gb.x)
            minY = Math.min(minY, gb.y)
            maxX = Math.max(maxX, gb.x + gb.width)
            maxY = Math.max(maxY, gb.y + gb.height)
          }
        } catch {
          /* getBBox can throw if not in DOM */
        }
      }

      // Ensure at least ±2.5 spaces around the five-line staff itself,
      // plus extra stem room so CSS height matches painted ink.
      const staffTop = staveY
      const staffBot = staveY + VF_STAFF_SPAN
      const stemRoom = VF_LINE_SPACING * 6
      minY = Math.min(minY, staffTop - VF_LEDGER_ROOM - stemRoom * 0.35)
      maxY = Math.max(maxY, staffBot + VF_LEDGER_ROOM + stemRoom)

      // Prefer SVG getBBox again after notes exist (includes stems/ledgers).
      if (svgEl) {
        try {
          const gb2 = svgEl.getBBox()
          if (gb2.width > 0 && gb2.height > 0) {
            minX = Math.min(minX, gb2.x)
            minY = Math.min(minY, gb2.y)
            maxX = Math.max(maxX, gb2.x + gb2.width)
            maxY = Math.max(maxY, gb2.y + gb2.height)
          }
        } catch {
          /* ignore */
        }
      }

      const vbX = minX - pad
      const vbY = minY - pad
      const vbW = Math.max(40, maxX - minX + pad * 2)
      const vbH = Math.max(40, maxY - minY + pad * 2)

      host.dataset.lineSpacing = String(spacingPx)
      host.dataset.staffSpan = String(VF_STAFF_SPAN * scale)
      host.dataset.cssWidth = String(cssW)
      host.dataset.viewBox = `${vbX} ${vbY} ${vbW} ${vbH}`

      finalizeSvg(host, vbX, vbY, vbW, vbH, cssW)
    })()

    return () => {
      cancelled = true
    }
  }, [availWidth, pitches, clef, keyDef, activeIndex, highlights, layout])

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
  if (vexKey.includes('#')) return '#'
  if (vexKey.includes('b')) return 'b'
  return null
}

function needsPrintedAccidental(pitch: Pitch, key: KeyDefinition): boolean {
  return !key.scalePcs.includes(pitch.pitchClass)
}
