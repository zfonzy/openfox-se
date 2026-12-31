function parts(version: string): number[] {
  return version
    .replace(/^v/, '')
    .split('.')
    .map((part) => {
      const value = Number.parseInt(part, 10)
      return Number.isFinite(value) ? value : 0
    })
}

/** True only when `latest` is a strictly newer dotted version than `current`. */
export function isNewerVersion(latest: string, current: string): boolean {
  const next = parts(latest)
  const installed = parts(current)
  const length = Math.max(next.length, installed.length)
  for (let index = 0; index < length; index++) {
    const left = next[index] ?? 0
    const right = installed[index] ?? 0
    if (left > right) return true
    if (left < right) return false
  }
  return false
}
