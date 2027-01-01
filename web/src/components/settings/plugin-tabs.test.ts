import { describe, expect, it } from 'vitest'
import { visiblePluginSettingsTabs } from './plugin-tabs'
import type { PluginSettingsTab } from '@shared/plugin.js'

function tab(pluginId: string, id: string, order?: number): PluginSettingsTab {
  return {
    id,
    pluginId,
    label: { en: id, fr: id },
    content: [{ type: 'text', text: { en: id, fr: id } }],
    ...(order === undefined ? {} : { order }),
  }
}

describe('visiblePluginSettingsTabs', () => {
  it('hides the voice plugin settings tabs so only one Voice entry remains', () => {
    const tabs = [tab('openfox-se-voice', 'voice'), tab('openfox-voice', 'voice-legacy'), tab('other-plugin', 'misc')]
    expect(visiblePluginSettingsTabs(tabs).map((entry) => entry.id)).toEqual(['misc'])
  })

  it('sorts the remaining tabs by order', () => {
    const tabs = [tab('b', 'second', 80), tab('a', 'first', 10)]
    expect(visiblePluginSettingsTabs(tabs).map((entry) => entry.id)).toEqual(['first', 'second'])
  })

  it('handles a missing contribution list', () => {
    expect(visiblePluginSettingsTabs(undefined)).toEqual([])
  })
})
