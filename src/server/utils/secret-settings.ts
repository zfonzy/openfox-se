export const SECRET_SETTING_SENTINEL = '__OPENFOX_SECRET_SET__'

const SECRET_SETTING_KEYS = new Set(['search.tavilyApiKey', 'search.searxngApiKey'])

export function isSecretSettingKey(key: string): boolean {
  return SECRET_SETTING_KEYS.has(key)
}

export function redactSettingValue(key: string, value: string | null): string | null {
  if (value == null) return value
  if (key === 'network.proxyUrl') return redactProxyUrl(value)
  if (isSecretSettingKey(key) && value.length > 0) return SECRET_SETTING_SENTINEL
  return value
}

export function shouldKeepExistingSecret(key: string, incoming: string): boolean {
  return isSecretSettingKey(key) && (incoming === '' || incoming === SECRET_SETTING_SENTINEL)
}

export function redactProxyUrl(value: string): string {
  if (!value) return value
  try {
    const parsed = new URL(value)
    if (!parsed.username && !parsed.password) return value
    parsed.username = ''
    parsed.password = ''
    return parsed.toString()
  } catch {
    return value
  }
}

export function mergeProxyUrl(incoming: string, existing: string | null): string {
  if (!incoming || !existing) return incoming
  try {
    const next = new URL(incoming)
    const previous = new URL(existing)
    if (next.username || next.password) return incoming
    if (!previous.username && !previous.password) return incoming
    if (next.protocol !== previous.protocol || next.host !== previous.host) return incoming
    next.username = previous.username
    next.password = previous.password
    return next.toString()
  } catch {
    return incoming
  }
}

export function redactSecretMap(values: Record<string, string> | undefined): Record<string, string> | undefined {
  if (!values) return values
  const redacted: Record<string, string> = {}
  for (const [key, value] of Object.entries(values)) {
    redacted[key] = value ? SECRET_SETTING_SENTINEL : value
  }
  return redacted
}

export function redactMcpConfig<T extends { env?: Record<string, string>; headers?: Record<string, string> }>(
  config: T,
): T {
  return {
    ...config,
    ...(config.env ? { env: redactSecretMap(config.env) } : {}),
    ...(config.headers ? { headers: redactSecretMap(config.headers) } : {}),
  }
}

export function redactMcpServer<
  T extends { config: { env?: Record<string, string>; headers?: Record<string, string> } },
>(server: T): T {
  return { ...server, config: redactMcpConfig(server.config) }
}

export function mergeSecretMap(
  incoming: Record<string, string>,
  existing: Record<string, string> | undefined,
): Record<string, string> {
  const merged: Record<string, string> = {}
  for (const [key, value] of Object.entries(incoming)) {
    if ((value === '' || value === SECRET_SETTING_SENTINEL) && existing?.[key]) {
      merged[key] = existing[key]
    } else {
      merged[key] = value
    }
  }
  return merged
}
