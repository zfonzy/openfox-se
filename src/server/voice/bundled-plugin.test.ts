import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { closeDatabase, initDatabase } from '../db/index.js'
import { loadConfig } from '../config.js'
import { setSetting } from '../db/settings.js'
import { PluginHost } from '../plugins/host.js'
import { bundledPluginsDirectory } from './bundled.js'

const logger = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }

describe('bundled voice plugin', () => {
  let configDirectory: string

  beforeEach(async () => {
    closeDatabase()
    const config = loadConfig()
    config.database.path = ':memory:'
    initDatabase(config)
    configDirectory = await mkdtemp(join(tmpdir(), 'openfox-se-voice-host-'))
  })

  afterEach(async () => {
    await rm(configDirectory, { recursive: true, force: true })
    closeDatabase()
  })

  it('loads the included voice plugin by default', async () => {
    const bundled = bundledPluginsDirectory()
    expect(bundled).toBeTruthy()
    const host = new PluginHost({
      configDirectory,
      mode: 'production',
      logger,
      cwd: join(configDirectory, 'none'),
      bundledPluginsDirectory: bundled!,
    })
    await host.start()
    const voice = host.getPlugins().find((plugin) => plugin.id === 'openfox-se-voice')
    expect(voice?.loaded).toBe(true)
    expect(voice?.enabled).toBe(true)
    expect(host.getUiContributions().components.some((component) => component.id === 'voice-bar')).toBe(true)
  })

  it('keeps a previously disabled voice plugin off until the option is turned on', async () => {
    setSetting('plugin.disabled', JSON.stringify(['openfox-se-voice']))
    const host = new PluginHost({
      configDirectory,
      mode: 'production',
      logger,
      cwd: join(configDirectory, 'none'),
      bundledPluginsDirectory: bundledPluginsDirectory()!,
    })
    await host.start()
    const voice = host.getPlugins().find((plugin) => plugin.id === 'openfox-se-voice')
    expect(voice?.loaded).toBe(false)
    expect(voice?.enabled).toBe(false)
  })

  it('keeps the included voice plugin off when the option is disabled', async () => {
    setSetting('features.voice', 'false')
    const host = new PluginHost({
      configDirectory,
      mode: 'production',
      logger,
      cwd: join(configDirectory, 'none'),
      bundledPluginsDirectory: bundledPluginsDirectory()!,
    })
    await host.start()
    const voice = host.getPlugins().find((plugin) => plugin.id === 'openfox-se-voice')
    expect(voice?.loaded).toBe(false)
    expect(voice?.enabled).toBe(false)
    expect(host.getUiContributions().components.some((component) => component.id === 'voice-bar')).toBe(false)
  })

  it('offers the voice bar toggle and the CPU/GPU choice in its settings schema', async () => {
    const host = new PluginHost({
      configDirectory,
      mode: 'production',
      logger,
      cwd: join(configDirectory, 'none'),
      bundledPluginsDirectory: bundledPluginsDirectory()!,
    })
    await host.start()
    const fields = host.getSettingsSchema('openfox-se-voice')?.fields ?? []
    const barField = fields.find((field) => field.key === 'barVisible')
    const deviceField = fields.find((field) => field.key === 'sttDevice')
    expect(barField?.type).toBe('boolean')
    expect(deviceField?.type).toBe('select')
    expect(deviceField?.options?.map((option) => option.value)).toEqual(['cpu', 'cuda'])
  })

  it('hides the voice bar when the bar toggle is off and shows it again when on', async () => {
    const host = new PluginHost({
      configDirectory,
      mode: 'production',
      logger,
      cwd: join(configDirectory, 'none'),
      bundledPluginsDirectory: bundledPluginsDirectory()!,
    })
    await host.start()
    const context = { sessionId: 'session-1', workdir: configDirectory }
    const shown = (await host.invokeRpc('openfox-se-voice', 'voice.frame', {}, context)) as {
      content: { type: string }
    }
    expect(shown.content.type).toBe('iframe')

    host.updateSettings('openfox-se-voice', { serviceUrl: 'http://127.0.0.1:8791', barVisible: false })
    const hidden = (await host.invokeRpc('openfox-se-voice', 'voice.frame', {}, context)) as {
      content: { type: string; children?: unknown[] }
    }
    expect(hidden.content.type).toBe('stack')
    expect(hidden.content.children).toEqual([])

    host.updateSettings('openfox-se-voice', { serviceUrl: 'http://127.0.0.1:8791', barVisible: true })
    const back = (await host.invokeRpc('openfox-se-voice', 'voice.frame', {}, context)) as {
      content: { type: string }
    }
    expect(back.content.type).toBe('iframe')
  })
})
