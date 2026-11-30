import { useEffect, useRef, useState } from 'react'
import { vexClef, vexKeySignature, pitchToVexKey } from '../lib/music/notation'
import type { ClefId, KeyDefinition, Pitch } from '../lib/music/types'

export type NoteHighlight = 'none' | 'active' | 'locked' | 'miss'

interface StaffNotationProps {
  pitches: Pitch[]
  clef: ClefId
  keyDef: KeyDefinition
  activeIndex?: number
  highlights?: NoteHighlight[]
  className?: string
  /** single = centered compact measure; phrase = wide fill */
  layout?: 'single' | 'phrase'
}

function highlightColor(h: NoteHighlight): string | null {
  if (h === 'active') return '#2f5d50'
  if (h === 'locked') return '#1f7a4c'
  if (h === 'miss') return '#a33b3b'
  return null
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
      // ~1.85× single / ~1.4× phrase; single measure is tight so notation fills the SVG
      const preferScale = layout === 'single' ? 1.85 : 1.4
      const maxLogical = Math.max(180, Math.floor((availWidth - 4) / preferScale))
      const logicalW =
        layout === 'single'
          ? Math.min(210, Math.max(180, Math.round(maxLogical * 0.42)))
          : Math.min(maxLogical, Math.max(240, maxLogical))
      const scale = Math.min(preferScale, (availWidth - 4) / logicalW)
      const logicalH = layout === 'single' ? 128 : 138
      const staveY = layout === 'single' ? 22 : 24
      const drawWidth = Math.round(logicalW * scale)
      const height = Math.round(logicalH * scale)

      host.innerHTML = ''
      host.style.width = `${drawWidth}px`
      host.style.maxWidth = '100%'
      host.style.marginLeft = 'auto'
      host.style.marginRight = 'auto'
      host.style.display = 'block'

      const renderer = new Renderer(host, Renderer.Backends.SVG)
      renderer.resize(drawWidth, height)
      const context = renderer.getContext()
      context.setFont('Source Sans 3', 10)
      context.scale(scale, scale)

      const clefInfo = vexClef(clef)
      const staveW = logicalW - 14
      const stave = new Stave(7, staveY, staveW)
      if (clefInfo.annotation) {
        stave.addClef(clefInfo.clef, 'default', clefInfo.annotation)
      } else {
        stave.addClef(clefInfo.clef)
      }
      stave.addKeySignature(vexKeySignature(keyDef))
      stave.setStyle({ strokeStyle: '#2a2a28', fillStyle: '#2a2a28' })
      stave.setContext(context).draw()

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
          layout === 'single' ? 88 : 88 + Math.min(24, keyDef.accidentals.length * 8)
        // Single: keep the note near the visual center of the short measure
        const noteArea = Math.max(
          layout === 'single' ? 70 : 170,
          layout === 'single' ? Math.round((staveW - reserved) * 0.55) : staveW - reserved,
        )
        const voice = new Voice({ numBeats: noteCount, beatValue: 4 })
        voice.setStrict(false)
        voice.addTickables(notes)
        new Formatter().joinVoices([voice]).format([voice], noteArea)
        voice.draw(context, stave)
      }

      finalizeSvg(host, drawWidth, height)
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
      />
    </div>
  )
}

/** Responsive SVG: viewBox + CSS sizing (never height="auto" attribute). */
function finalizeSvg(host: HTMLDivElement, drawWidth: number, height: number): void {
  const svg = host.querySelector('svg')
  if (!svg) return
  svg.setAttribute('viewBox', `0 0 ${drawWidth} ${height}`)
  svg.removeAttribute('width')
  svg.removeAttribute('height')
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet')
  svg.style.width = '100%'
  svg.style.height = 'auto'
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
