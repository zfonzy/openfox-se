import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const VOICE_PLUGIN_NAME = 'openfox-voice'
export const VOICE_SETTING_KEY = 'features.voice'

export function findOpenfoxRoot(start = dirname(fileURLToPath(import.meta.url))): string | undefined {
  let dir = start
  for (let i = 0; i < 8; i++) {
    const pkgPath = join(dir, 'package.json')
    if (existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as { name?: string }
        if (pkg.name === 'openfox') return dir
      } catch {
        // Keep walking.
      }
    }
    const parent = dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  return undefined
}

export function bundledPluginsDirectory(): string | undefined {
  const root = findOpenfoxRoot()
  if (!root) return undefined
  const dir = join(root, 'bundled')
  return existsSync(join(dir, VOICE_PLUGIN_NAME, 'package.json')) ? dir : undefined
}

export function bundledVoiceServiceDir(): string | undefined {
  const plugins = bundledPluginsDirectory()
  if (!plugins) return undefined
  const dir = join(plugins, VOICE_PLUGIN_NAME, 'service')
  return existsSync(join(dir, 'install-user.sh')) ? dir : undefined
}
