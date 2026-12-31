import { cliT } from './i18n.js'
import { bundledPluginsDirectory, bundledVoiceServiceDir } from '../server/voice/bundled.js'
import { startVoiceService, voiceServiceHealthy } from '../server/voice/service.js'

export async function runVoiceCommand(_mode: unknown, subcommand: string | undefined, _from?: string): Promise<number> {
  if (!subcommand || subcommand === 'help' || subcommand === '--help' || subcommand === 'status') {
    const bundled = Boolean(bundledPluginsDirectory())
    const ready = await voiceServiceHealthy()
    console.log(
      cliT({
        en: `Voice: ${bundled ? 'included' : 'missing from this OpenFox-se install'}\nService: ${ready ? 'ready on 127.0.0.1:8791' : 'stopped'}`,
        fr: `Voix : ${bundled ? 'incluse' : 'absente de cette installation OpenFox-se'}\nService : ${ready ? 'prêt sur 127.0.0.1:8791' : 'arrêté'}`,
      }),
    )
    if (!subcommand || subcommand === 'status') return bundled && ready ? 0 : 1
    return 0
  }

  if (subcommand !== 'install') {
    console.error(cliT({ en: `Unknown voice command: ${subcommand}`, fr: `Commande vocale inconnue : ${subcommand}` }))
    return 1
  }

  if (!bundledVoiceServiceDir()) {
    console.error(
      cliT({
        en: 'This OpenFox-se install does not include the voice service.',
        fr: 'Cette installation OpenFox-se n’inclut pas le service vocal.',
      }),
    )
    return 1
  }

  const logger = {
    info: (message: string) => console.log(message),
    warn: (message: string) => console.error(message),
    error: (message: string) => console.error(message),
  }
  const ready = await startVoiceService(logger)
  return ready ? 0 : 1
}
