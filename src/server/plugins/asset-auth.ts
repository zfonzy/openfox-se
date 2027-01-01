const PLUGIN_ASSET_PATH = /^\/plugins\/[^/]+\/assets\//

/**
 * Plugin assets are loaded by sandboxed iframes, which cannot attach the
 * `x-session-token` header. They may instead present the session token as a
 * `token` query parameter, and only on asset URLs. Relative CSS and scripts
 * loaded by that iframe inherit the token from the iframe Referer.
 */
export function pluginAssetToken(req: {
  path: string
  query: Record<string, unknown>
  headers?: { referer?: string | string[] | undefined; host?: string | string[] | undefined }
}): string | undefined {
  if (!PLUGIN_ASSET_PATH.test(req.path)) return undefined
  const token = req.query['token']
  if (typeof token === 'string' && token.length > 0) return token
  return tokenFromAssetReferer(req.headers?.referer, req.headers?.host)
}

function tokenFromAssetReferer(
  referer: string | string[] | undefined,
  host: string | string[] | undefined,
): string | undefined {
  if (typeof referer !== 'string' || referer.length === 0) return undefined
  try {
    const url = new URL(referer)
    if (typeof host === 'string' && host.length > 0 && url.host !== host) return undefined
    const path = url.pathname.startsWith('/api/') ? url.pathname.slice('/api'.length) : url.pathname
    if (!PLUGIN_ASSET_PATH.test(path)) return undefined
    const token = url.searchParams.get('token')
    return token && token.length > 0 ? token : undefined
  } catch {
    return undefined
  }
}
