import type { PluginSettingsTab } from '@shared/plugin.js'

/**
 * The voice plugin is configured from the dedicated Voice tab, so its own
 * settings tabs must not show up as a second "Voice" entry. The legacy plugin
 * id is kept here so an older installed copy cannot reintroduce the duplicate.
 */
const HIDDEN_SETTINGS_TAB_PLUGINS = new Set(['openfox-se-voice', 'openfox-voice'])

export function visiblePluginSettingsTabs(tabs: PluginSettingsTab[] | undefined): PluginSettingsTab[] {
  return [...(tabs ?? [])]
    .filter((tab) => !HIDDEN_SETTINGS_TAB_PLUGINS.has(tab.pluginId ?? ''))
    .sort((a, b) => (a.order ?? 50) - (b.order ?? 50))
}
