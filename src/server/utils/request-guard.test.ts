import { describe, expect, it } from 'vitest'
import { hostAllowedForBind, isAllowedBrowserOrigin } from './request-guard.js'

describe('request guard', () => {
  it('allows loopback hosts when bound to localhost', () => {
    expect(hostAllowedForBind('127.0.0.1:10369', '127.0.0.1')).toBe(true)
    expect(hostAllowedForBind('localhost:10369', '127.0.0.1')).toBe(true)
    expect(hostAllowedForBind('[::1]:10369', '127.0.0.1')).toBe(true)
  })

  it('rejects a foreign Host header on a loopback bind', () => {
    expect(hostAllowedForBind('evil.example:10369', '127.0.0.1')).toBe(false)
  })

  it('allows requests without an Origin header', () => {
    expect(isAllowedBrowserOrigin(undefined, '127.0.0.1:10369')).toBe(true)
  })

  it('allows loopback browser origins, including the Vite dev port', () => {
    expect(isAllowedBrowserOrigin('http://localhost:5173', 'localhost:10469')).toBe(true)
  })

  it('rejects a cross-site browser origin', () => {
    expect(isAllowedBrowserOrigin('https://evil.example', '127.0.0.1:10369')).toBe(false)
  })
})
