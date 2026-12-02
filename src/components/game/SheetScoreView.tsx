import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Camera,
  FileUp,
  Music2,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react'
import { PART_ORDER, VOICE_PARTS } from '../../lib/music/parts'
import type { PartId } from '../../lib/music/types'
import {
  combineSections,
  compileScorePages,
  isPdfFile,
  pdfFirstPageToPng,
  pdfPageCount,
  pdfPageToPng,
  recognizeScoreImage,
  type ScoreDocument,
  type ScoreSection,
  type SheetPracticeMode,
  type SheetPracticePlan,
} from '../../lib/score'

type Phase = 'pages' | 'reading' | 'ready'

type PageStatus = 'reading' | 'ok' | 'failed'

interface PageEntry {
  id: string
  label: string
  fileName: string
  previewUrl: string | null
  status: PageStatus
  score: ScoreDocument | null
  rejectHeading: string
  rejectMessage: string
  rejectTip: string
}

interface SheetScoreViewProps {
  preferredPart: PartId
  onBack: () => void
  onStart: (plan: SheetPracticePlan) => void
}

function newId(): string {
  return `pg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

export function SheetScoreView({ preferredPart, onBack, onStart }: SheetScoreViewProps) {
  const [phase, setPhase] = useState<Phase>('pages')
  const [pages, setPages] = useState<PageEntry[]>([])
  const [progressLabel, setProgressLabel] = useState('Reading the page…')
  const [readingPreview, setReadingPreview] = useState<string | null>(null)
  const [score, setScore] = useState<ScoreDocument | null>(null)
  const [partId, setPartId] = useState<PartId>(preferredPart)
  const [mode, setMode] = useState<SheetPracticeMode>('note')
  const [sectionId, setSectionId] = useState('whole')
  const [combineWith, setCombineWith] = useState<string | null>(null)
  const [distractor, setDistractor] = useState(false)
  const [replaceId, setReplaceId] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    setPartId(preferredPart)
  }, [preferredPart])

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
      for (const p of pages) {
        if (p.previewUrl) URL.revokeObjectURL(p.previewUrl)
      }
      if (readingPreview) URL.revokeObjectURL(readingPreview)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- revoke on unmount only
  }, [])

  const okPages = useMemo(() => pages.filter((p) => p.status === 'ok' && p.score), [pages])
  const failedPages = useMemo(() => pages.filter((p) => p.status === 'failed'), [pages])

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

  const relabel = (list: PageEntry[]): PageEntry[] =>
    list.map((p, i) => ({ ...p, label: `Page ${i + 1}` }))

  const readImage = useCallback(
    async (
      image: Blob,
      fileName: string,
      targetId: string | null,
    ): Promise<void> => {
      abortRef.current?.abort()
      const ac = new AbortController()
      abortRef.current = ac
      setPhase('reading')
      setProgressLabel('Opening your page…')

      const url = URL.createObjectURL(image)
      // Page list owns object URLs — do not revoke here (would blank earlier thumbs).
      setReadingPreview(url)

      const placeholder: PageEntry = {
        id: targetId ?? newId(),
        label: 'Page',
        fileName,
        previewUrl: url,
        status: 'reading',
        score: null,
        rejectHeading: '',
        rejectMessage: '',
        rejectTip: '',
      }

      setPages((prev) => {
        if (targetId) {
          return prev.map((p) => {
            if (p.id !== targetId) return p
            if (p.previewUrl && p.previewUrl !== url) URL.revokeObjectURL(p.previewUrl)
            return { ...placeholder, id: targetId, label: p.label }
          })
        }
        return relabel([...prev, placeholder])
      })

      try {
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

        setReplaceId(null)
        setPages((prev) => {
          const nextPages = relabel(
            prev.map((p) => {
              if (p.id !== placeholder.id && !(targetId && p.id === targetId)) return p
              if (!result.ok) {
                return {
                  ...p,
                  previewUrl: url,
                  status: 'failed' as const,
                  score: null,
                  rejectHeading: result.heading,
                  rejectMessage: result.message,
                  rejectTip: result.tip,
                }
              }
              return {
                ...p,
                previewUrl: url,
                status: 'ok' as const,
                score: result.score,
                rejectHeading: '',
                rejectMessage: '',
                rejectTip: '',
              }
            }),
          )
          // Single-page happy path: jump straight to ready (no extra click).
          const soleOk =
            result.ok &&
            nextPages.length === 1 &&
            nextPages[0]?.status === 'ok' &&
            nextPages[0].score
          if (soleOk && nextPages[0]?.score) {
            queueMicrotask(() => {
              setScore(nextPages[0]!.score)
              setSectionId('whole')
              setCombineWith(null)
              setPhase('ready')
            })
          } else {
            queueMicrotask(() => setPhase('pages'))
          }
          return nextPages
        })
      } catch (err) {
        if (ac.signal.aborted) return
        console.warn('[sheet] read failed', err)
        setPages((prev) =>
          relabel(
            prev.map((p) =>
              p.id === placeholder.id || (targetId && p.id === targetId)
                ? {
                    ...p,
                    previewUrl: url,
                    status: 'failed',
                    score: null,
                    rejectHeading: 'Something went wrong',
                    rejectMessage: 'Something went wrong while reading the page.',
                    rejectTip: 'Try again with the same page, or a sharper photo.',
                  }
                : p,
            ),
          ),
        )
        setReplaceId(null)
        setPhase('pages')
      }
    },
    [],
  )

  const ingestFile = useCallback(
    async (file: File, targetId: string | null) => {
      try {
        if (isPdfFile(file)) {
          setPhase('reading')
          setProgressLabel('Turning the PDF into pages…')
          const count = await pdfPageCount(file)
          // Multi-page PDF: add each page in order when not replacing a single slot.
          if (!targetId && count > 1) {
            for (let i = 1; i <= count; i++) {
              setProgressLabel(`Reading PDF page ${i} of ${count}…`)
              const image = await pdfPageToPng(file, i)
              await readImage(image, `${file.name} · p${i}`, null)
            }
            return
          }
          const image = await pdfFirstPageToPng(file)
          await readImage(image, file.name || 'score.pdf', targetId)
          return
        }
        await readImage(file, file.name || 'photo', targetId)
      } catch (err) {
        console.warn('[sheet] ingest failed', err)
        setPhase('pages')
      }
    },
    [readImage],
  )

  const onFile = (files: FileList | null) => {
    const file = files?.[0]
    if (!file) return
    void ingestFile(file, replaceId)
    if (fileRef.current) fileRef.current.value = ''
    if (cameraRef.current) cameraRef.current.value = ''
  }

  const movePage = (id: string, dir: -1 | 1) => {
    setPages((prev) => {
      const idx = prev.findIndex((p) => p.id === id)
      if (idx < 0) return prev
      const j = idx + dir
      if (j < 0 || j >= prev.length) return prev
      const next = [...prev]
      const tmp = next[idx]!
      next[idx] = next[j]!
      next[j] = tmp
      return relabel(next)
    })
  }

  const removePage = (id: string) => {
    setPages((prev) => {
      const victim = prev.find((p) => p.id === id)
      if (victim?.previewUrl) URL.revokeObjectURL(victim.previewUrl)
      return relabel(prev.filter((p) => p.id !== id))
    })
    if (replaceId === id) setReplaceId(null)
  }

  const compileAndReady = () => {
    const docs = okPages.map((p) => p.score!).filter(Boolean)
    const titleHint =
      docs.find((d) => d.title?.trim())?.title ??
      pages.find((p) => p.score?.title?.trim())?.score?.title ??
      null
    const compiled = compileScorePages(docs, titleHint)
    if (!compiled) return
    setScore(compiled)
    setSectionId('whole')
    setCombineWith(null)
    setPhase('ready')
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

  const openPicker = (mode: 'file' | 'camera', replace?: string | null) => {
    setReplaceId(replace ?? null)
    if (mode === 'file') fileRef.current?.click()
    else cameraRef.current?.click()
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
            Add one or more choir pages in order. We’ll compile your part — or ask for a clearer
            photo.
          </p>
        </div>
      </header>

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

      {phase === 'pages' && !(pages.length === 1 && pages[0]?.status === 'failed') && (
        <section className="panel-game sheet-upload-panel" data-testid="sheet-upload">
          {pages.length === 0 ? (
            <div className="sheet-upload-hero">
              <div className="sheet-upload-copy">
                <h2 className="sheet-upload-title">Bring a choir page</h2>
                <p className="sheet-upload-hint">
                  Photo or PDF of a choir page. Multi-page pieces: add pages in order. Best results:
                  straight-on, bright light, full page in frame. The reader stays on your device.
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
                  onClick={() => openPicker('file')}
                >
                  <FileUp size={18} /> Upload photo or PDF
                </button>
                <button
                  type="button"
                  className="btn-game"
                  data-testid="sheet-pick-camera"
                  onClick={() => openPicker('camera')}
                >
                  <Camera size={18} /> Take a photo
                </button>
                <button
                  type="button"
                  className="btn-game"
                  data-testid="sheet-try-sample"
                  onClick={() => {
                    void (async () => {
                      try {
                        const url = new URL(
                          'samples/satb-clean.png',
                          import.meta.env.BASE_URL || './',
                        ).toString()
                        const res = await fetch(url)
                        if (!res.ok) throw new Error('sample missing')
                        const blob = await res.blob()
                        await readImage(blob, 'satb-clean.png', null)
                      } catch {
                        /* keep reject/upload path unchanged if sample unavailable */
                      }
                    })()
                  }}
                >
                  <Music2 size={18} /> Try a sample hymn
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="sheet-pages-head">
                <h2 className="sheet-upload-title">Your pages</h2>
                <p className="sheet-upload-hint">
                  {okPages.length} read · {failedPages.length} need a re-shoot · {pages.length} total
                </p>
              </div>
              <ul className="sheet-page-list" data-testid="sheet-page-list">
                {pages.map((p, idx) => (
                  <li
                    key={p.id}
                    className={`sheet-page-card status-${p.status}`}
                    data-testid={`sheet-page-${idx}`}
                    data-status={p.status}
                  >
                    {p.previewUrl && (
                      <img src={p.previewUrl} alt="" className="sheet-page-thumb" />
                    )}
                    <div className="sheet-page-body">
                      <div className="sheet-page-topline">
                        <strong>{p.label}</strong>
                        <span
                          className={`sheet-page-status sheet-page-status--${p.status}`}
                          data-testid={`sheet-page-status-${idx}`}
                        >
                          {p.status === 'ok'
                            ? 'Read'
                            : p.status === 'failed'
                              ? 'Failed'
                              : 'Reading…'}
                        </span>
                      </div>
                      <p className="sheet-page-name">{p.fileName}</p>
                      {p.status === 'ok' && p.score && (
                        <p className="sheet-page-meta">
                          {p.score.title?.trim() ? `${p.score.title.trim()} · ` : ''}
                          {p.score.measureCount} measures
                        </p>
                      )}
                      {p.status === 'failed' && (
                        <div className="sheet-page-fail" data-testid={`sheet-page-fail-${idx}`}>
                          <p>{p.rejectMessage || p.rejectHeading}</p>
                          {p.rejectTip ? <p className="sheet-page-fail-tip">Tip: {p.rejectTip}</p> : null}
                          <button
                            type="button"
                            className="btn-game btn-slim"
                            data-testid={`sheet-reshoot-${idx}`}
                            onClick={() => openPicker('file', p.id)}
                          >
                            <RefreshCw size={14} /> Re-shoot this page
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="sheet-page-actions">
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Move ${p.label} up`}
                        data-testid={`sheet-page-up-${idx}`}
                        disabled={idx === 0}
                        onClick={() => movePage(p.id, -1)}
                      >
                        <ArrowUp size={16} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Move ${p.label} down`}
                        data-testid={`sheet-page-down-${idx}`}
                        disabled={idx === pages.length - 1}
                        onClick={() => movePage(p.id, 1)}
                      >
                        <ArrowDown size={16} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Remove ${p.label}`}
                        data-testid={`sheet-page-remove-${idx}`}
                        onClick={() => removePage(p.id)}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="sheet-pages-actions">
                <button
                  type="button"
                  className="btn-game"
                  data-testid="sheet-add-page"
                  onClick={() => openPicker('file')}
                >
                  <Plus size={16} /> Add another page
                </button>
                <button
                  type="button"
                  className="btn-game primary"
                  data-testid="sheet-compile"
                  disabled={okPages.length < 1}
                  onClick={compileAndReady}
                >
                  <Music2 size={16} />
                  {failedPages.length
                    ? `Continue with ${okPages.length} page${okPages.length === 1 ? '' : 's'}`
                    : `Practice ${okPages.length} page${okPages.length === 1 ? '' : 's'}`}
                </button>
              </div>
              {failedPages.length > 0 && okPages.length > 0 && (
                <p className="sheet-pages-note" data-testid="sheet-partial-note">
                  Failed pages stay out of the piece until you re-shoot them.
                </p>
              )}
            </>
          )}
        </section>
      )}

      {phase === 'reading' && (
        <section className="panel-game sheet-reading" data-testid="sheet-reading" aria-live="polite">
          {readingPreview && (
            <img src={readingPreview} alt="Score preview" className="sheet-preview-img" />
          )}
          <p className="sheet-reading-label">{progressLabel}</p>
          <p className="sheet-reading-sub">This stays on your device — nothing is uploaded.</p>
          <p className="sheet-reading-sub" data-testid="sheet-first-setup-note">
            First setup can take about a minute, especially off Wi‑Fi.
          </p>
        </section>
      )}

      {phase === 'ready' && score && (
        <section className="panel-game sheet-ready" data-testid="sheet-ready">
          <div className="sheet-ready-top">
            {okPages[0]?.previewUrl && (
              <img
                src={okPages[0].previewUrl}
                alt="Accepted score"
                className="sheet-preview-img sheet-preview-img--ready"
              />
            )}
            <div className="sheet-ready-copy">
              <p className="eyebrow">
                {okPages.length > 1 ? `${okPages.length} pages compiled` : 'Parts found'}
              </p>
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
              {noteCount < 1 && (
                <p className="sheet-no-part-notes" data-testid="sheet-no-part-notes" role="status">
                  No notes for {VOICE_PARTS[partId].label} on these pages — try another part, or add
                  the page where this voice enters.
                </p>
              )}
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

          <div className="sheet-ready-footer">
            <button
              type="button"
              className="btn-game"
              data-testid="sheet-add-page-ready"
              onClick={() => {
                setPhase('pages')
                setScore(null)
              }}
            >
              <Plus size={16} /> Add another page
            </button>
            <button
              type="button"
              className="linkish"
              data-testid="sheet-new-page"
              onClick={() => {
                setPhase('pages')
                setScore(null)
              }}
            >
              Back to pages
            </button>
          </div>
        </section>
      )}

      {/* Legacy single-reject surface for captures: first failed page with empty list handled above.
          Keep a reject panel when the only page failed so existing tests find sheet-reject. */}
      {phase === 'pages' && pages.length === 1 && pages[0]?.status === 'failed' && (
        <section className="panel-game sheet-reject" data-testid="sheet-reject" role="alert">
          {pages[0].previewUrl && (
            <img src={pages[0].previewUrl} alt="Rejected page" className="sheet-preview-img dim" />
          )}
          <h2 data-testid="sheet-reject-heading">{pages[0].rejectHeading}</h2>
          <p data-testid="sheet-reject-message">{pages[0].rejectMessage}</p>
          <p className="sheet-reject-tip" data-testid="sheet-reject-tip">
            Tip: {pages[0].rejectTip}
          </p>
          <button
            type="button"
            className="btn-game primary"
            data-testid="sheet-try-again"
            onClick={() => openPicker('file', pages[0]!.id)}
          >
            <RefreshCw size={16} /> Try another photo
          </button>
        </section>
      )}
    </div>
  )
}
