import { describe, expect, it } from 'vitest'
import { isNewerVersion } from './version-compare.js'

describe('isNewerVersion', () => {
  it('accepts a strictly newer release', () => {
    expect(isNewerVersion('2.0.164', '2.0.163')).toBe(true)
    expect(isNewerVersion('v2.1.0', '2.0.163')).toBe(true)
  })

  it('rejects the same version and an older registry version', () => {
    expect(isNewerVersion('2.0.163', '2.0.163')).toBe(false)
    expect(isNewerVersion('2.0.161', '2.0.163')).toBe(false)
  })
})
