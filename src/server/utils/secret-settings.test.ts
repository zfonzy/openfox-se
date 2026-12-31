import { describe, expect, it } from 'vitest'
import {
  SECRET_SETTING_SENTINEL,
  mergeProxyUrl,
  mergeSecretMap,
  redactProxyUrl,
  redactSettingValue,
  shouldKeepExistingSecret,
} from './secret-settings.js'

describe('secret settings', () => {
  it('redacts stored search API keys', () => {
    expect(redactSettingValue('search.tavilyApiKey', 'tvly-secret')).toBe(SECRET_SETTING_SENTINEL)
    expect(redactSettingValue('display.theme', 'dark')).toBe('dark')
  })

  it('keeps an existing secret when the client sends the sentinel', () => {
    expect(shouldKeepExistingSecret('search.tavilyApiKey', SECRET_SETTING_SENTINEL)).toBe(true)
    expect(shouldKeepExistingSecret('search.tavilyApiKey', 'tvly-new')).toBe(false)
  })

  it('strips proxy credentials from the public URL', () => {
    expect(redactProxyUrl('http://user:pass@proxy.example:8080')).toBe('http://proxy.example:8080/')
  })

  it('preserves stored proxy credentials when the host is unchanged', () => {
    expect(mergeProxyUrl('http://proxy.example:8080/', 'http://user:pass@proxy.example:8080')).toBe(
      'http://user:pass@proxy.example:8080/',
    )
  })

  it('keeps stored MCP secrets when the client echoes the sentinel', () => {
    expect(mergeSecretMap({ Authorization: SECRET_SETTING_SENTINEL }, { Authorization: 'Bearer abc' })).toEqual({
      Authorization: 'Bearer abc',
    })
  })
})
