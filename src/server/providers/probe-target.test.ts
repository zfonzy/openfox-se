import { describe, expect, it } from 'vitest'
import { providerUrlError, resolveProviderProbe, sameProviderEndpoint } from './probe-target.js'
import type { Provider } from '../../shared/types.js'

const provider: Provider = {
  id: 'or-1',
  name: 'OpenRouter',
  url: 'https://openrouter.ai/api/v1',
  backend: 'unknown',
  apiKey: 'stored-secret',
  models: [],
  isActive: true,
  createdAt: '2026-01-01T00:00:00.000Z',
}

describe('provider probe target', () => {
  it('treats a trailing slash as the same saved endpoint', () => {
    expect(sameProviderEndpoint('https://openrouter.ai/api/v1/', 'https://openrouter.ai/api/v1')).toBe(true)
  })

  it('refuses to send a stored key to a different URL', () => {
    const result = resolveProviderProbe({
      providerId: 'or-1',
      url: 'http://127.0.0.1:9/v1',
      providers: [provider],
    })
    expect(result).toEqual({ error: 'Stored API key can only be sent to the saved provider URL' })
  })

  it('uses the stored key only for the saved OpenRouter URL', () => {
    const result = resolveProviderProbe({
      providerId: 'or-1',
      url: 'https://openrouter.ai/api/v1',
      providers: [provider],
    })
    expect(result).toEqual({ url: 'https://openrouter.ai/api/v1', apiKey: 'stored-secret' })
  })

  it('requires https for OpenRouter and other public providers', () => {
    expect(providerUrlError('http://openrouter.ai/api/v1')).toBe('OpenRouter requires https')
    expect(providerUrlError('http://api.mistral.ai/v1')).toBe('Remote provider URL must use https')
    expect(providerUrlError('http://127.0.0.1:8080')).toBeNull()
    expect(providerUrlError('https://openrouter.ai/api/v1')).toBeNull()
  })
})
