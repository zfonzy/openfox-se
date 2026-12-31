import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { bundledPluginsDirectory, bundledVoiceServiceDir, findOpenfoxSeRoot } from '../server/voice/bundled.js'

describe('bundled voice', () => {
  it('finds the OpenFox-se package root and the bundled voice plugin', () => {
    expect(findOpenfoxSeRoot()).toBeTruthy()
    expect(bundledPluginsDirectory()).toMatch(/bundled$/)
    expect(bundledVoiceServiceDir()).toMatch(/openfox-se-voice\/service$/)
  })

  it('skips the package.json copied into dist and keeps the real package root', async () => {
    const root = await mkdtemp(join(tmpdir(), 'openfox-se-root-'))
    try {
      await mkdir(join(root, 'dist', 'cli'), { recursive: true })
      await mkdir(join(root, 'bundled', 'openfox-se-voice'), { recursive: true })
      await writeFile(join(root, 'package.json'), JSON.stringify({ name: 'openfox-se' }))
      await writeFile(join(root, 'dist', 'package.json'), JSON.stringify({ name: 'openfox-se' }))
      await writeFile(
        join(root, 'bundled', 'openfox-se-voice', 'package.json'),
        JSON.stringify({ name: 'openfox-se-voice' }),
      )
      expect(findOpenfoxSeRoot(join(root, 'dist', 'cli'))).toBe(root)
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })
})
