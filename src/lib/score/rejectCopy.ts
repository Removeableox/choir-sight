import type { RejectReason } from './types'

const COPY: Record<RejectReason, { message: string; tip: string; heading: string }> = {
  not_music: {
    heading: 'That isn’t a choir page',
    message: 'That doesn’t look like choir sheet music.',
    tip: 'Try a photo of a printed choir page, or a clear PDF scan.',
  },
  blurry: {
    heading: 'We couldn’t read this page',
    message: 'We couldn’t make out the notes clearly enough.',
    tip: 'Hold the phone steady, get closer, and use brighter light.',
  },
  too_dense: {
    heading: 'This page is too crowded to read',
    message: 'The scan looks clear, but the notes are too dense for a confident read.',
    tip: 'Try a simpler hymn page, or a wider shot of just one or two systems.',
  },
  not_satb: {
    heading: 'Not a four-part choir page',
    message: 'We found music, but not a clear four-part choir layout.',
    tip: 'Use a hymn or octavo with Soprano and Alto on the top staff and Tenor and Bass on the bottom — or four labeled choir parts. Pages with a big piano reduction under open SATB often need a simpler choir-only page.',
  },
  no_choir: {
    heading: 'No choir notes on this page',
    message: 'This looks like piano or organ only — we don’t have choir notes to practice here.',
    tip: 'Add the page where your voice enters, or a page with labeled choir staves (S/A/T/B or Sopranos/Altos/Tenors/Basses).',
  },
  unstable: {
    heading: 'We couldn’t get a steady read',
    message: 'The parts didn’t come through consistently enough to practice.',
    tip: 'Hold the page square to the camera, or try a simpler choir page with clearer parts.',
  },
  too_sparse: {
    heading: 'Not enough notes to practice',
    message: 'Too few notes came through to practice safely.',
    tip: 'Capture a fuller system — a straighter, complete choir page usually helps.',
  },
  engine: {
    heading: 'Something went wrong',
    message: 'Something went wrong while reading the page.',
    tip: 'Try again with the same page, or a sharper photo. No account or key is needed.',
  },
  bad_input: {
    heading: 'We couldn’t open that file',
    message: 'We couldn’t open that file.',
    tip: 'Use a photo (JPEG/PNG) or a PDF of the score.',
  },
}

export function rejectCopy(
  reason: RejectReason,
): { message: string; tip: string; heading: string } {
  return COPY[reason]
}
