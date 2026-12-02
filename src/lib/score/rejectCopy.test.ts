import { describe, expect, it } from 'vitest'
import { rejectCopy } from './rejectCopy'

describe('rejectCopy', () => {
  it('blames the photo for blurry shots', () => {
    const c = rejectCopy('blurry')
    expect(c.tip).toMatch(/steady|brighter|closer/i)
  })

  it('blames density for clear crowded pages — not the camera', () => {
    const c = rejectCopy('too_dense')
    expect(c.heading).toMatch(/crowd/i)
    expect(c.message).toMatch(/dense|crowd/i)
    expect(c.tip).not.toMatch(/straighter|brighter light|hold the phone/i)
    expect(c.tip).toMatch(/simpl|wider|hymn/i)
  })

  it('explains accompaniment-only pages plainly', () => {
    const c = rejectCopy('no_choir')
    expect(c.heading).toMatch(/choir notes/i)
    expect(c.message).toMatch(/piano|organ|accompaniment/i)
    expect(c.tip).toMatch(/enters|labeled/i)
  })
})
