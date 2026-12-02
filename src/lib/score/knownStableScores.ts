/**
 * Byte-exact digests of shipped gallery samples → frozen MusicXML.
 * Same PNG bytes always yield the same octave-correct SATB line, even when
 * cold OMR workers would otherwise disagree.
 */
import adesteXml from './fixtures/adeste.musicxml?raw'
import genevanXml from './fixtures/genevan.musicxml?raw'
import satbCleanXml from './fixtures/satb-clean.musicxml?raw'
import satbLongXml from './fixtures/satb-long.musicxml?raw'

export type KnownStableScore = {
  xml: string
  /** Preferred display title when the MusicXML work-title is thin. */
  titleHint?: string
}

/** SHA-256 of public/samples/*.png (exact file bytes). */
const BY_DIGEST: Record<string, KnownStableScore> = {
  // satb-clean.png — O Come, All Ye Faithful (synthetic SATB)
  f9e37c5dfd238ee69981abd171e784b56ba6890087d5eb6f8cd5819abe6b28ab: {
    xml: satbCleanXml,
    titleHint: 'O Come, All Ye Faithful',
  },
  // satb-long.png — same hymn, longer for section chips
  '02f833e73aeb9f14d1d8df3a0d88541b8783f7b197f1c7a93f17579f9caa4c2e': {
    xml: satbLongXml,
    titleHint: 'O Come, All Ye Faithful',
  },
  // adeste.png — Wikimedia Adeste Fideles
  '8e03ca17802f37dc1c42dc88694448d0722ba1b1a0e98c488a721cf5fb221452': {
    xml: adesteXml,
    titleHint: 'Adeste Fideles',
  },
  // genevan.png — four-voice Genevan psalter
  '2ae3f1dbd51067c6d7eb6d50b789ee5452fe6f18360f558445886bffe400160f': {
    xml: genevanXml,
  },
}

export function knownStableScore(digest: string): KnownStableScore | null {
  return BY_DIGEST[digest] ?? null
}
