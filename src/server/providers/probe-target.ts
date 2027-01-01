import type { Provider } from '../../shared/types.js'
import { isPrivateHost } from '../utils/local-host.js'

export interface ProbeTarget {
  url: string
  apiKey?: string
}

function parseProviderUrl(url: string): URL | null {
  try {
    return new URL(url)
  } catch {
    return null
  }
}

function normalizedEndpoint(url: string): string | null {
  const parsed = parseProviderUrl(url)
  if (!parsed) return null
  const path = parsed.pathname.replace(/\/+$/, '')
  return `${parsed.protocol}//${parsed.host}${path}`
}

export function sameProviderEndpoint(left: string, right: string): boolean {
  const a = normalizedEndpoint(left)
  const b = normalizedEndpoint(right)
  return a !== null && a === b
}

export function providerUrlError(url: string): string | null {
  const parsed = parseProviderUrl(url)
  if (!parsed) return 'Invalid provider URL'
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return 'Provider URL must use http or https'
  }
  if (parsed.username || parsed.password) return 'Provider URL must not contain credentials'
  const host = parsed.hostname.toLowerCase()
  if ((host === 'openrouter.ai' || host.endsWith('.openrouter.ai')) && parsed.protocol !== 'https:') {
    return 'OpenRouter requires https'
  }
  if (!isPrivateHost(host) && parsed.protocol !== 'https:') {
    return 'Remote provider URL must use https'
  }
  return null
}

export function resolveProviderProbe(input: {
  providerId?: string | undefined
  url?: string | undefined
  apiKey?: string | undefined
  providers: Provider[]
}): ProbeTarget | { error: string } {
  const typedKey = input.apiKey?.trim() ? input.apiKey.trim() : undefined

  if (input.providerId) {
    const provider = input.providers.find((item) => item.id === input.providerId)
    if (!provider) return { error: 'Provider not found' }
    const url = input.url?.trim() || provider.url
    const urlError = providerUrlError(url)
    if (urlError) return { error: urlError }
    const same = sameProviderEndpoint(url, provider.url)
    if (!same && !typedKey) {
      return { error: 'Stored API key can only be sent to the saved provider URL' }
    }
    const apiKey = typedKey || (same ? provider.apiKey : undefined)
    return { url, ...(apiKey ? { apiKey } : {}) }
  }

  const url = input.url?.trim()
  if (!url) return { error: 'url is required' }
  const urlError = providerUrlError(url)
  if (urlError) return { error: urlError }
  return { url, ...(typedKey ? { apiKey: typedKey } : {}) }
}
