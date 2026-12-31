import { spawnSync } from 'node:child_process'
import { VERSION } from '../constants.js'
import { isNewerVersion } from '../server/utils/version-compare.js'
import { cliT } from './i18n.js'

/**
 * Run npm with fixed args. On Windows npm is npm.cmd, which Node refuses to
 * spawn directly (CVE-2024-27980), so go through the shell — as a single
 * command string to avoid DEP0190 (args are fixed literals, no injection).
 */
function npm(args: string[], inherit = false): { ok: boolean; stdout: string } {
  const win = process.platform === 'win32'
  const result = spawnSync(win ? ['npm', ...args].join(' ') : 'npm', win ? [] : args, {
    encoding: 'utf-8',
    ...(inherit ? { stdio: 'inherit' as const } : {}),
    shell: win,
    windowsHide: true,
  })
  return { ok: result.status === 0, stdout: (result.stdout ?? '').trim() }
}

export async function runUpdate(options: { refreshLauncher?: () => Promise<number> } = {}): Promise<number> {
  const view = npm(['view', 'openfox-se', 'version'])
  if (!view.ok) {
    console.error(
      cliT({
        en: 'Failed to check the latest version (npm view openfox-se version)',
        fr: 'Échec de la vérification de la dernière version (npm view openfox-se version)',
      }),
    )
    return 1
  }
  const latest = view.stdout

  if (!isNewerVersion(latest, VERSION)) {
    console.log(
      cliT({
        en: `OpenFox-se is already at the latest version: ${VERSION}`,
        fr: `OpenFox-se est déjà à la dernière version : ${VERSION}`,
      }),
    )
    return 0
  }

  console.log(
    cliT({
      en: `Updating OpenFox-se: ${VERSION} -> ${latest}`,
      fr: `Mise à jour d’OpenFox-se : ${VERSION} -> ${latest}`,
    }),
  )
  if (!npm(['install', '-g', 'openfox-se@latest'], true).ok) {
    return 1
  }
  const refreshLauncher =
    options.refreshLauncher ??
    (async () => {
      const { runInstall } = await import('./install.js')
      return runInstall({ quiet: true })
    })
  const installCode = await refreshLauncher()
  if (installCode !== 0) {
    console.error(
      cliT({
        en: 'OpenFox-se updated, but the persistent launcher could not be refreshed.',
        fr: 'OpenFox-se a été mis à jour, mais le lanceur persistant n’a pas pu être actualisé.',
      }),
    )
    return installCode
  }
  console.log(cliT({ en: `Updated: ${latest}`, fr: `Mis à jour : ${latest}` }))
  console.log(
    cliT({
      en: 'Please restart OpenFox-se to use the new version.',
      fr: 'Veuillez redémarrer OpenFox-se pour utiliser la nouvelle version.',
    }),
  )
  return 0
}
