import { getSetting, setSetting } from '../db/settings.js'
import type { PluginHost } from '../plugins/host.js'
import { VOICE_PLUGIN_NAME, VOICE_SETTING_KEY } from './bundled.js'
import { startVoiceService, stopVoiceService, type VoiceServiceLogger } from './service.js'

const DISABLED_PLUGINS_KEY = 'plugin.disabled'

function previouslyDisabled(): boolean {
  const raw = getSetting(DISABLED_PLUGINS_KEY)
  if (!raw) return false
  try {
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed) && parsed.includes(VOICE_PLUGIN_NAME)
  } catch {
    return false
  }
}

/** The integrated voice option is the switch. A previous plugin disable is kept once. */
export function ensureVoiceSetting(): boolean {
  const current = getSetting(VOICE_SETTING_KEY)
  if (current === 'true' || current === 'false') return current === 'true'
  const enabled = !previouslyDisabled()
  setSetting(VOICE_SETTING_KEY, enabled ? 'true' : 'false')
  return enabled
}

export function voiceEnabled(): boolean {
  return ensureVoiceSetting()
}

export async function applyVoiceOption(host: PluginHost, enabled: boolean, logger: VoiceServiceLogger): Promise<void> {
  setSetting(VOICE_SETTING_KEY, enabled ? 'true' : 'false')
  const installed = host.getPlugins().some((plugin) => plugin.id === VOICE_PLUGIN_NAME)
  if (!installed) return
  if (enabled) {
    await host.enable(VOICE_PLUGIN_NAME)
    void startVoiceService(logger)
    return
  }
  await host.disable(VOICE_PLUGIN_NAME)
  await stopVoiceService(logger)
}

export async function syncVoiceRuntime(host: PluginHost, logger: VoiceServiceLogger): Promise<void> {
  if (voiceEnabled()) {
    await startVoiceService(logger)
    return
  }
  if (host.getPlugins().some((plugin) => plugin.id === VOICE_PLUGIN_NAME && plugin.enabled)) {
    await host.disable(VOICE_PLUGIN_NAME)
  }
  await stopVoiceService(logger)
}
