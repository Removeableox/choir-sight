import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Camera, FileUp, Music2, RefreshCw } from 'lucide-react'
import { PART_ORDER, VOICE_PARTS } from '../../lib/music/parts'
import type { PartId } from '../../lib/music/types'
import {
  combineSections,
  isPdfFile,
  pdfFirstPageToPng,
  recognizeScoreImage,
  type ScoreDocument,
  type ScoreSection,
  type SheetPracticeMode,
  type SheetPracticePlan,
} from '../../lib/score'

type Phase = 'pick' | 'reading' | 'reject' | 'ready'

interface SheetScoreViewProps {
  preferredPart: PartId
  onBack: () => void
  onStart: (plan: SheetPracticePlan) => void
}

export function SheetScoreView({ preferredPart, onBack, onStart }: SheetScoreViewProps) {
  const [phase, setPhase] = useState<Phase>('pick')
  const [progressLabel, setProgressLabel] = useState('Reading the page…')
  const [rejectHeading, setRejectHeading] = useState('We couldn’t read this page')
  const [rejectMessage, setRejectMessage] = useState('')
  const [rejectTip, setRejectTip] = useState('')
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [score, setScore] = useState<ScoreDocument | null>(null)
  const [partId, setPartId] = useState<PartId>(preferredPart)
  const [mode, setMode] = useState<SheetPracticeMode>('note')
  const [sectionId, setSectionId] = useState('whole')
  const [combineWith, setCombineWith] = useState<string | null>(null)
  const [distractor, setDistractor] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    setPartId(preferredPart)
  }, [preferredPart])

  // Revoke prior preview URLs without aborting an in-flight read.
  const previewUrlRef = useRef<string | null>(null)
  useEffect(() => {
    previewUrlRef.current = previewUrl
  }, [previewUrl])
  useEffect(() => {
    return () => {
      abortRef.current?.abort()
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current)
    }
  }, [])

  const activeSection: ScoreSection = useMemo(() => {
    if (!score) return { id: 'whole', label: 'Whole piece', start: 0, end: 0 }
    const base = score.sections.find((s) => s.id === sectionId) ?? score.sections[0]!
    if (combineWith) {
      const other = score.sections.find((s) => s.id === combineWith)
      if (other) return combineSections(base, other)
    }
    return base
  }, [score, sectionId, combineWith])

  const noteCount = useMemo(() => {
    if (!score) return 0
    return score.byPart[partId].filter(
      (n) => n.eventIndex >= activeSection.start && n.eventIndex < activeSection.end,
    ).length
  }, [score, partId, activeSection])

  const runRead = useCallback(async (file: File) => {
    abortRef.current?.abort()
    setPhase('reading')
    setProgressLabel('Opening your page…')
    setScore(null)
    setRejectMessage('')
    setSectionId('whole')
    setCombineWith(null)

    let ac: AbortController | null = null
    try {
      let image: Blob = file
      if (isPdfFile(file)) {
        setProgressLabel('Turning the PDF into a page…')
        image = await pdfFirstPageToPng(file)
      }
      const url = URL.createObjectURL(image)
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev)
        return url
      })
      // Start the abort controller after preview is set so a preview URL
      // update cannot cancel the read we are about to start.
      ac = new AbortController()
      abortRef.current = ac
      setProgressLabel('Looking for choir staves…')
      const result = await recognizeScoreImage(image, {
        signal: ac.signal,
        onProgress: ({ stage, done, total }) => {
          if (stage === 'models') {
            setProgressLabel(
              total > 0 && done < total
                ? 'First-time setup — downloading the reader…'
                : 'Preparing the reader…',
            )
          } else if (stage === 'segment' || stage === 'detect') {
            setProgressLabel('Finding the staves…')
          } else if (stage === 'staff' || stage === 'dewarp') {
            setProgressLabel('Tracing the notes…')
          } else if (stage === 'xml') {
            setProgressLabel('Sorting Soprano, Alto, Tenor, Bass…')
          } else if (stage === 'title') {
            setProgressLabel('Looking for a title on the page…')
          }
        },
      })
      if (ac.signal.aborted) return
      if (!result.ok) {
        setRejectHeading(result.heading)
        setRejectMessage(result.message)
        setRejectTip(result.tip)
        setPhase('reject')
        return
      }
      setScore(result.score)
      setPhase('ready')
    } catch (err) {
      if (ac?.signal.aborted) return
      console.warn('[sheet] read failed', err)
      setRejectHeading('Something went wrong')
      setRejectMessage('Something went wrong while reading the page.')
      setRejectTip('Try again with the same page, or a sharper photo.')
      setPhase('reject')
    }
  }, [])

  const onFile = (files: FileList | null) => {
    const file = files?.[0]
    if (file) void runRead(file)
  }

  const cyclePart = () => {
    const idx = PART_ORDER.indexOf(partId)
    setPartId(PART_ORDER[(idx + 1) % PART_ORDER.length]!)
  }

  const onSectionTap = (id: string) => {
    if (id === sectionId) {
      setCombineWith(null)
      return
    }
    if (sectionId !== 'whole' && id !== 'whole' && !combineWith) {
      // Second tap combines with the first selection.
      setCombineWith(id)
      return
    }
    setSectionId(id)
    setCombineWith(null)
  }

  const start = () => {
    if (!score || noteCount < 1) return
    onStart({
      score,
      partId,
      mode,
      start: activeSection.start,
      end: activeSection.end,
      sectionId: activeSection.id,
      distractor: mode === 'melody' ? distractor : false,
    })
  }

  return (
    <div className="sheet-score-view" data-testid="sheet-score-view">
      <header className="sheet-score-head">
        <button type="button" className="btn-game btn-slim" onClick={onBack} data-testid="sheet-back">
          <ArrowLeft size={16} /> Back
        </button>
        <div>
          <p className="eyebrow">Choir Sight</p>
          <h1>Sing from a score</h1>
          <p className="sheet-score-sub">
            Upload a choir page. We’ll find the parts — or ask for a clearer photo.
          </p>
        </div>
      </header>

      {phase === 'pick' && (
        <section className="panel-game sheet-upload-panel" data-testid="sheet-upload">
          <div className="sheet-upload-hero">
            <div className="sheet-upload-copy">
              <h2 className="sheet-upload-title">Bring a choir page</h2>
              <p className="sheet-upload-hint">
                Photo or PDF of a choir page. Best results: straight-on, bright light, full page in
                frame. The reader stays on your device.
              </p>
              <p className="sheet-upload-hint sheet-upload-setup">
                First setup can take about a minute, especially off Wi‑Fi.
              </p>
            </div>
            <div className="sheet-upload-actions">
              <button
                type="button"
                className="btn-game primary"
                data-testid="sheet-pick-file"
                onClick={() => fileRef.current?.click()}
              >
                <FileUp size={18} /> Upload photo or PDF
              </button>
              <button
                type="button"
                className="btn-game"
                data-testid="sheet-pick-camera"
                onClick={() => cameraRef.current?.click()}
              >
                <Camera size={18} /> Take a photo
              </button>
            </div>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*,application/pdf"
            className="sr-only"
            data-testid="sheet-file-input"
            onChange={(e) => onFile(e.target.files)}
          />
          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            data-testid="sheet-camera-input"
            onChange={(e) => onFile(e.target.files)}
          />
        </section>
      )}

      {phase === 'reading' && (
        <section className="panel-game sheet-reading" data-testid="sheet-reading" aria-live="polite">
          {previewUrl && (
            <img src={previewUrl} alt="Score preview" className="sheet-preview-img" />
          )}
          <p className="sheet-reading-label">{progressLabel}</p>
          <p className="sheet-reading-sub">This stays on your device — nothing is uploaded.</p>
          <p className="sheet-reading-sub" data-testid="sheet-first-setup-note">
            First setup can take about a minute, especially off Wi‑Fi.
          </p>
        </section>
      )}

      {phase === 'reject' && (
        <section className="panel-game sheet-reject" data-testid="sheet-reject" role="alert">
          {previewUrl && (
            <img src={previewUrl} alt="Rejected page" className="sheet-preview-img dim" />
          )}
          <h2 data-testid="sheet-reject-heading">{rejectHeading}</h2>
          <p data-testid="sheet-reject-message">{rejectMessage}</p>
          <p className="sheet-reject-tip" data-testid="sheet-reject-tip">
            Tip: {rejectTip}
          </p>
          <button
            type="button"
            className="btn-game primary"
            data-testid="sheet-try-again"
            onClick={() => {
              setPhase('pick')
              setScore(null)
            }}
          >
            <RefreshCw size={16} /> Try another photo
          </button>
        </section>
      )}

      {phase === 'ready' && score && (
        <section className="panel-game sheet-ready" data-testid="sheet-ready">
          <div className="sheet-ready-top">
            {previewUrl && (
              <img
                src={previewUrl}
                alt="Accepted score"
                className="sheet-preview-img sheet-preview-img--ready"
              />
            )}
            <div className="sheet-ready-copy">
              <p className="eyebrow">Parts found</p>
              {score.title?.trim() ? (
                <h2 data-testid="sheet-title">{score.title.trim()}</h2>
              ) : (
                <h2 data-testid="sheet-title" className="sheet-title-fallback">
                  Sing from a score
                </h2>
              )}
              <p className="sheet-parts-list" data-testid="sheet-parts-list">
                {PART_ORDER.map((id) => VOICE_PARTS[id].label).join(' · ')}
              </p>
              <p className="sheet-ready-meta">
                {score.measureCount} measures · {score.events.length} beats · singing as{' '}
                <strong>{VOICE_PARTS[partId].label}</strong>
              </p>
            </div>
          </div>

          <div className="sheet-controls">
            <button
              type="button"
              className="btn-game"
              data-testid="sheet-cycle-part"
              onClick={cyclePart}
            >
              Part: {VOICE_PARTS[partId].label}
            </button>
            <div className="sheet-mode-toggle" role="group" aria-label="Practice mode">
              <button
                type="button"
                className={mode === 'note' ? 'btn-game primary' : 'btn-game'}
                data-testid="sheet-mode-note"
                aria-pressed={mode === 'note'}
                onClick={() => setMode('note')}
              >
                Note practice
              </button>
              <button
                type="button"
                className={mode === 'melody' ? 'btn-game primary' : 'btn-game'}
                data-testid="sheet-mode-melody"
                aria-pressed={mode === 'melody'}
                onClick={() => setMode('melody')}
              >
                Melody practice
              </button>
            </div>
          </div>

          <p className="sheet-mode-blurb">
            {mode === 'note'
              ? 'Waits on each note — sing and hold to lock.'
              : 'Keeps time with a simple piano. Score comes at the end.'}
          </p>

          {mode === 'melody' && (
            <label className="sheet-distractor-row">
              <input
                type="checkbox"
                checked={distractor}
                onChange={(e) => setDistractor(e.target.checked)}
                data-testid="sheet-distractor"
              />
              Play the other parts softly
            </label>
          )}

          <div className="sheet-sections" data-testid="sheet-sections">
            <p className="eyebrow">Section</p>
            <div className="sheet-section-chips">
              {score.sections.map((s) => {
                const selected =
                  s.id === sectionId || s.id === combineWith || activeSection.id === s.id
                return (
                  <button
                    key={s.id}
                    type="button"
                    className={selected ? 'sheet-chip on' : 'sheet-chip'}
                    data-testid={`sheet-section-${s.id}`}
                    aria-pressed={selected}
                    onClick={() => onSectionTap(s.id)}
                  >
                    {s.label}
                  </button>
                )
              })}
            </div>
            {combineWith && (
              <p className="sheet-combine-hint">Combined range — tap Whole piece to reset.</p>
            )}
          </div>

          <button
            type="button"
            className="btn-game primary sheet-start"
            data-testid="sheet-start"
            disabled={noteCount < 1}
            onClick={start}
          >
            <Music2 size={18} /> Start · {noteCount} note{noteCount === 1 ? '' : 's'}
          </button>

          <button
            type="button"
            className="linkish"
            data-testid="sheet-new-page"
            onClick={() => {
              setPhase('pick')
              setScore(null)
            }}
          >
            Use a different page
          </button>
        </section>
      )}
    </div>
  )
}
