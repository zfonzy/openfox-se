import { describe, expect, it } from 'vitest'
import { pluginAssetToken } from './asset-auth.js'

describe('pluginAssetToken', () => {
  it('reads the token query parameter on plugin asset paths', () => {
    expect(pluginAssetToken({ path: '/plugins/demo/assets/panel.html', query: { token: 'abc' } })).toBe('abc')
  })

  it('ignores the token on other API paths', () => {
    expect(pluginAssetToken({ path: '/plugins/demo/rpc/ping', query: { token: 'abc' } })).toBeUndefined()
    expect(pluginAssetToken({ path: '/sessions', query: { token: 'abc' } })).toBeUndefined()
  })

  it('ignores non-string or empty tokens', () => {
    expect(pluginAssetToken({ path: '/plugins/demo/assets/panel.html', query: { token: 123 } })).toBeUndefined()
    expect(pluginAssetToken({ path: '/plugins/demo/assets/panel.html', query: { token: '' } })).toBeUndefined()
    expect(pluginAssetToken({ path: '/plugins/demo/assets/panel.html', query: {} })).toBeUndefined()
  })

  it('reads the token from a same-host plugin iframe referer', () => {
    expect(
      pluginAssetToken({
        path: '/plugins/demo/assets/voice.css',
        query: {},
        headers: {
          host: '127.0.0.1:10369',
          referer: 'https://127.0.0.1:10369/api/plugins/demo/assets/voice.html?token=abc',
        },
      }),
    ).toBe('abc')
  })

  it('ignores a referer token from another host or a non-asset page', () => {
    expect(
      pluginAssetToken({
        path: '/plugins/demo/assets/voice.css',
        query: {},
        headers: {
          host: '127.0.0.1:10369',
          referer: 'https://evil.example/api/plugins/demo/assets/voice.html?token=abc',
        },
      }),
    ).toBeUndefined()
    expect(
      pluginAssetToken({
        path: '/plugins/demo/assets/voice.css',
        query: {},
        headers: {
          host: '127.0.0.1:10369',
          referer: 'https://127.0.0.1:10369/api/sessions?token=abc',
        },
      }),
    ).toBeUndefined()
  })
})
