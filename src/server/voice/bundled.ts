import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const VOICE_PLUGIN_NAME = 'openfox-se-voice'
export const VOICE_SETTING_KEY = 'features.voice'

function isOpenfoxSeRoot(dir: string): boolean {
  return existsSync(join(dir, 'bundled', VOICE_PLUGIN_NAME, 'package.json')) || existsSync(join(dir, 'src', 'cli'))
}

export function findOpenfoxSeRoot(start = dirname(fileURLToPath(import.meta.url))): string | undefined {
  let dir = start
  for (let i = 0; i < 8; i++) {
    const pkgPath = join(dir, 'package.json')
    if (existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as { name?: string }
        // The production build copies package.json into dist/. That copy is not
        // the package root: bundled plugins live next to the real package.json.
        if (pkg.name === 'openfox-se' && isOpenfoxSeRoot(dir)) return dir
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
  const root = findOpenfoxSeRoot()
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
