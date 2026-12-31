import type { Provider } from '../../shared/types.js'

export type PublicProvider = Omit<Provider, 'apiKey'> & { apiKeySet: boolean }

export function redactProvider(provider: Provider): PublicProvider {
  const { apiKey, ...rest } = provider
  return { ...rest, apiKeySet: Boolean(apiKey) }
}

export function redactProviders(providers: Provider[]): PublicProvider[] {
  return providers.map(redactProvider)
}
