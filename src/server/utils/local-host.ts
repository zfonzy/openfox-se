export function isLoopbackHost(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase()
  return host === 'localhost' || host === '::1' || host === '127.0.0.1' || host.startsWith('127.')
}

export function isPrivateHost(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase()
  if (isLoopbackHost(host)) return true
  if (host.endsWith('.local') || host.endsWith('.lan') || host.endsWith('.localhost')) return true
  const parts = host.split('.').map(Number)
  if (parts.length === 4 && parts.every((part) => Number.isInteger(part))) {
    const [a, b] = parts
    if (a === 10 || a === 127) return true
    if (a === 192 && b === 168) return true
    if (a === 172 && b !== undefined && b >= 16 && b <= 31) return true
  }
  return false
}
