import type { Request, Response, NextFunction } from 'express'

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1'])

export function hostnameFromHostHeader(hostHeader: string | undefined): string | null {
  if (!hostHeader) return null
  const trimmed = hostHeader.trim().toLowerCase()
  if (!trimmed) return null
  if (trimmed.startsWith('[')) {
    const end = trimmed.indexOf(']')
    if (end === -1) return null
    return trimmed.slice(1, end)
  }
  const colon = trimmed.lastIndexOf(':')
  if (colon !== -1 && trimmed.indexOf(':') === colon) return trimmed.slice(0, colon)
  return trimmed
}

export function isLoopbackHostname(hostname: string): boolean {
  const bare = hostname.replace(/^\[|\]$/g, '').toLowerCase()
  return LOOPBACK_HOSTS.has(bare) || bare.endsWith('.localhost') || bare.startsWith('127.')
}

export function isAllowedBrowserOrigin(origin: string | undefined, requestHost: string | undefined): boolean {
  if (!origin) return true
  let parsed: URL
  try {
    parsed = new URL(origin)
  } catch {
    return false
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false
  const originHost = parsed.hostname.toLowerCase()
  if (isLoopbackHostname(originHost)) return true
  const host = hostnameFromHostHeader(requestHost)
  return host !== null && originHost === host
}

export function hostAllowedForBind(hostHeader: string | undefined, bindHost: string): boolean {
  const hostname = hostnameFromHostHeader(hostHeader)
  if (!hostname) return false
  const bind = bindHost.toLowerCase()
  const loopbackBind = bind === '127.0.0.1' || bind === 'localhost' || bind === '::1' || bind === ''
  if (loopbackBind) return isLoopbackHostname(hostname)
  return true
}

export function createBrowserGuard(bindHost: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!hostAllowedForBind(req.headers.host, bindHost)) {
      res.status(403).json({ error: 'Forbidden host' })
      return
    }
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined
    if (!isAllowedBrowserOrigin(origin, req.headers.host)) {
      res.status(403).json({ error: 'Forbidden origin' })
      return
    }
    next()
  }
}
