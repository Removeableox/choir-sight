import type { RejectReason } from './types'

const COPY: Record<RejectReason, { message: string; tip: string }> = {
  not_music: {
    message: 'That doesn’t look like choir sheet music.',
    tip: 'Try a photo of the printed page, or a clear PDF scan.',
  },
  blurry: {
    message: 'We couldn’t read the staves clearly enough.',
    tip: 'Hold the phone steady, get closer, and use brighter light.',
  },
  not_satb: {
    message: 'We found music, but not a clear four-part choir layout.',
    tip: 'Use a page with Soprano, Alto, Tenor, and Bass (or a grand-staff hymn).',
  },
  too_sparse: {
    message: 'Too few notes came through to practice safely.',
    tip: 'Capture a fuller system — straighter and sharper usually helps.',
  },
  engine: {
    message: 'Something went wrong while reading the page.',
    tip: 'Try again, or use a sharper photo. No account or key is needed.',
  },
  bad_input: {
    message: 'We couldn’t open that file.',
    tip: 'Use a photo (JPEG/PNG) or a PDF of the score.',
  },
}

export function rejectCopy(reason: RejectReason): { message: string; tip: string } {
  return COPY[reason]
}
