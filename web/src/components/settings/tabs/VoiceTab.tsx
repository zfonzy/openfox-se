import { useT } from '../../../hooks/useT'
import { Toggle } from '../../shared/Toggle'
import { PluginSettingsForm } from '../../plugins/PluginSettingsForm'
import { SETTINGS_KEYS, setSetting } from '../../../lib/resources'
import { useSetting } from '../../../hooks/useSetting'

export function VoiceTab() {
  const t = useT()
  const voiceSetting = useSetting(SETTINGS_KEYS.FEATURES_VOICE, 'true').value

  return (
    <div>
      <h3 className="text-sm font-medium text-text-primary mb-3">{t({ en: 'Voice', fr: 'Voix' })}</h3>
      <p className="text-sm text-text-muted mb-3">
        {t({
          en: 'Local Voxtral dictation. Turn this off to hide the voice bar and stop contacting the voice service.',
          fr: 'Dictée Voxtral locale. Désactivez cette option pour masquer la barre vocale et ne plus solliciter le service vocal.',
        })}
      </p>
      <div className="flex items-center justify-between py-2">
        <div className="flex-1">
          <span className="text-sm text-text-primary">
            {t({ en: 'Voice recognition', fr: 'Reconnaissance vocale' })}
          </span>
        </div>
        <Toggle
          enabled={voiceSetting !== 'false'}
          label={t({ en: 'Voice recognition', fr: 'Reconnaissance vocale' })}
          onClick={() => void setSetting(SETTINGS_KEYS.FEATURES_VOICE, voiceSetting !== 'false' ? 'false' : 'true')}
        />
      </div>
      <hr className="border-border my-4" />
      <div>
        <h4 className="text-sm font-medium text-text-primary mb-3">
          {t({ en: 'Voice settings', fr: 'Paramètres vocaux' })}
        </h4>
        <PluginSettingsForm pluginId="openfox-se-voice" hideScopeSelector />
      </div>
    </div>
  )
}
