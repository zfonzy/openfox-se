// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { sanitizeHighlightedHtml } from './sanitize'

describe('sanitizeHighlightedHtml', () => {
  it('keeps shiki markup and drops scripts', () => {
    const html =
      '<pre class="shiki"><code><span style="color:#fff">const x = 1</span></code></pre><script>alert(1)</script>'
    const clean = sanitizeHighlightedHtml(html)
    expect(clean).toContain('<pre')
    expect(clean).toContain('const x = 1')
    expect(clean).not.toContain('<script')
    expect(clean).not.toContain('alert')
  })
})
