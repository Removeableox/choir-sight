import { useEffect, useRef } from 'react'
import { vexClef, vexKeySignature, pitchToVexKey } from '../lib/music/notation'
import type { ClefId, KeyDefinition, Pitch } from '../lib/music/types'

export type NoteHighlight = 'none' | 'active' | 'locked' | 'miss'

interface StaffNotationProps {
  pitches: Pitch[]
  clef: ClefId
  keyDef: KeyDefinition
  /** Index of the currently active note in phrase mode; -1 for none */
  activeIndex?: number
  /** Highlight state per index (optional); falls back to activeIndex */
  highlights?: NoteHighlight[]
  className?: string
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
}: StaffNotationProps) {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    let cancelled = false

    void (async () => {
      const { Accidental, Formatter, Renderer, Stave, StaveNote, Voice } = await import('vexflow')
      if (cancelled || !containerRef.current) return
      const host = containerRef.current
      host.innerHTML = ''

      const width = Math.min(720, Math.max(320, host.clientWidth || 560))
      const height = 160
      const renderer = new Renderer(host, Renderer.Backends.SVG)
      renderer.resize(width, height)
      const context = renderer.getContext()
      context.setFont('Source Sans 3', 10)

      const clefInfo = vexClef(clef)
      const stave = new Stave(16, 24, width - 32)
      if (clefInfo.annotation) {
        stave.addClef(clefInfo.clef, undefined, clefInfo.annotation)
      } else {
        stave.addClef(clefInfo.clef)
      }
      stave.addKeySignature(vexKeySignature(keyDef))
      stave.setStyle({ strokeStyle: '#2a2a28', fillStyle: '#2a2a28' })
      stave.setContext(context).draw()

      if (pitches.length === 0) return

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

      const voice = new Voice({ numBeats: pitches.length, beatValue: 4 })
      voice.setStrict(false)
      voice.addTickables(notes)
      new Formatter().joinVoices([voice]).format([voice], width - 120)
      voice.draw(context, stave)
    })()

    return () => {
      cancelled = true
    }
  }, [pitches, clef, keyDef, activeIndex, highlights])

  return (
    <div
      ref={containerRef}
      className={`staff-notation w-full overflow-hidden ${className}`}
      role="img"
      aria-label="Musical staff with practice notes"
    />
  )
}

function extractAccidental(vexKey: string): string | null {
  if (vexKey.includes('#')) return '#'
  if (vexKey.includes('b')) return 'b'
  return null
}

function needsPrintedAccidental(pitch: Pitch, key: KeyDefinition): boolean {
  return !key.scalePcs.includes(pitch.pitchClass)
}
