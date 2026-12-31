import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { PluginRegistry } from './registry.js'
import { loadPlugins } from './loader.js'

describe('bundled plugin root', () => {
  let tempDir: string

  afterEach(async () => {
    if (tempDir) await rm(tempDir, { recursive: true, force: true })
  })

  it('loads a bundled plugin and ignores a later copy with the same name', async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'openfox-se-bundled-'))
    const bundled = join(tempDir, 'bundled')
    const user = join(tempDir, 'plugins')
    for (const [root, marker] of [
      [bundled, 'bundled'],
      [user, 'user'],
    ] as const) {
      const dir = join(root, 'openfox-se-voice')
      await mkdir(dir, { recursive: true })
      await writeFile(
        join(dir, 'package.json'),
        JSON.stringify({
          name: 'openfox-se-voice',
          version: '1.0.0',
          openfoxSe: { apiVersion: 2, entry: 'index.js', displayName: marker },
        }),
      )
      await writeFile(join(dir, 'index.js'), 'export function register() {}')
    }

    const registry = new PluginRegistry({ mode: 'production', configDirectory: tempDir })
    const diagnostics = await loadPlugins({
      registry,
      configDirectory: tempDir,
      cwd: join(tempDir, 'none'),
      bundledPluginsDirectory: bundled,
    })

    expect(diagnostics).toHaveLength(1)
    expect(diagnostics[0]?.displayName).toBe('bundled')
    expect(diagnostics[0]?.loaded).toBe(true)
  })
})
