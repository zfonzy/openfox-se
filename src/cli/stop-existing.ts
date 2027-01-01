import { spawnSync } from 'node:child_process'
import { readdirSync, readFileSync, readlinkSync } from 'node:fs'
import { cliT } from './i18n.js'

const VOICE_PORT = 8791
const ENGINE_PORT = 8080
const STOP_WAIT_MS = 8_000
const ENGINE_WAIT_MS = 120_000

export type ServiceRole = 'openfox' | 'voice' | 'engine'

export interface Listener {
  port: number
  pid: number
  command: string
}

export function commandOf(pid: number): string {
  try {
    return readFileSync(`/proc/${pid}/cmdline`, 'utf8').replace(/\0/g, ' ').trim()
  } catch {
    return ''
  }
}

export function roleOf(command: string): ServiceRole | null {
  const text = command.trim()
  if (!text || /\bfirefox\b/i.test(text)) return null
  if (/\bajean\s+web\b/.test(text) || /\/ajean\s+web\b/.test(text)) return null
  if (
    /(?:^|[/\s])openfox(?:-se)?(?:-dev)?(?:\s|$)/.test(text) ||
    text.includes('/dist/cli/index.js') ||
    text.includes('/dist/cli/dev.js')
  ) {
    return 'openfox'
  }
  if (
    text.includes('voice_service.app') ||
    text.includes('openfox-voice') ||
    text.includes('openfox-se-voice') ||
    text.includes('plugin-openfox-vocal')
  ) {
    return 'voice'
  }
  if (
    text.includes('ajean-engine') ||
    /(?:^|[/\s])ajean\s+serve(?:\s|$)/.test(text) ||
    (text.includes('llama-server') && (text.includes('/etc/ajean/') || text.includes('ajean')))
  ) {
    return 'engine'
  }
  return null
}

export function protectedPids(pid = process.pid): Set<number> {
  const kept = new Set<number>([pid])
  let current = pid
  for (let depth = 0; depth < 12; depth += 1) {
    const parent = parentPid(current)
    if (!parent || parent <= 1 || kept.has(parent)) break
    kept.add(parent)
    current = parent
  }
  return kept
}

function parentPid(pid: number): number {
  try {
    const stat = readFileSync(`/proc/${pid}/stat`, 'utf8')
    const close = stat.lastIndexOf(')')
    const fields = stat.slice(close + 2).split(' ')
    return Number.parseInt(fields[1] ?? '', 10) || 0
  } catch {
    return 0
  }
}

export function listListeners(): Listener[] {
  const sockets = listeningInodes()
  if (sockets.size === 0) return []
  const found: Listener[] = []
  for (const entry of readdirSync('/proc')) {
    if (!/^\d+$/.test(entry)) continue
    const pid = Number.parseInt(entry, 10)
    let fds: string[]
    try {
      fds = readdirSync(`/proc/${pid}/fd`)
    } catch {
      continue
    }
    for (const fd of fds) {
      let target: string
      try {
        target = readlinkSync(`/proc/${pid}/fd/${fd}`)
      } catch {
        continue
      }
      const match = /^socket:\[(\d+)\]$/.exec(target)
      if (!match) continue
      const port = sockets.get(match[1]!)
      if (!port) continue
      found.push({ port, pid, command: commandOf(pid) })
    }
  }
  return found
}

function listeningInodes(): Map<string, number> {
  const ports = new Map<string, number>()
  for (const file of ['/proc/net/tcp', '/proc/net/tcp6']) {
    let text: string
    try {
      text = readFileSync(file, 'utf8')
    } catch {
      continue
    }
    for (const line of text.split('\n').slice(1)) {
      const cols = line.trim().split(/\s+/)
      if (cols.length < 10 || cols[3] !== '0A') continue
      const local = cols[1] ?? ''
      const portHex = local.split(':')[1]
      const inode = cols[9]
      if (!portHex || !inode) continue
      ports.set(inode, Number.parseInt(portHex, 16))
    }
  }
  return ports
}

export function listenersOn(port: number, listeners = listListeners()): Listener[] {
  const unique = new Map<number, Listener>()
  for (const listener of listeners) {
    if (listener.port === port) unique.set(listener.pid, listener)
  }
  return [...unique.values()]
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

async function terminate(pid: number, label: string): Promise<void> {
  if (!alive(pid)) return
  try {
    process.kill(pid, 'SIGTERM')
  } catch {
    return
  }
  const deadline = Date.now() + STOP_WAIT_MS
  while (Date.now() < deadline && alive(pid)) await sleep(100)
  if (!alive(pid)) return
  try {
    process.kill(pid, 'SIGKILL')
  } catch {
    return
  }
  const killDeadline = Date.now() + 2_000
  while (Date.now() < killDeadline && alive(pid)) await sleep(100)
  if (alive(pid)) {
    throw new Error(
      cliT({
        en: `Could not stop ${label} (pid ${pid}).`,
        fr: `Impossible d’arrêter ${label} (pid ${pid}).`,
      }),
    )
  }
}

function run(command: string, args: string[]): { code: number; output: string } {
  const result = spawnSync(command, args, { encoding: 'utf8', windowsHide: true })
  return {
    code: result.status ?? 1,
    output: `${result.stdout ?? ''}${result.stderr ?? ''}`.trim(),
  }
}

async function waitUntilFree(port: number, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (listenersOn(port).length === 0) return true
    await sleep(150)
  }
  return listenersOn(port).length === 0
}

function fuserPids(port: number): number[] {
  const result = run('fuser', [`${port}/tcp`])
  const listed = result.output.includes(':') ? result.output.slice(result.output.indexOf(':') + 1) : result.output
  return [...listed.matchAll(/\b(\d+)\b/g)].map((match) => Number.parseInt(match[1]!, 10)).filter((pid) => pid > 1)
}

function holdersOf(port: number): number[] {
  return [...new Set([...listenersOn(port).map((listener) => listener.pid), ...fuserPids(port)])]
}

function holdersAreManaged(port: number, role: ServiceRole, kept: Set<number>): boolean {
  const holders = holdersOf(port).filter((pid) => !kept.has(pid))
  if (holders.length === 0) return listenersOn(port).length === 0
  return holders.every((pid) => roleOf(commandOf(pid)) === role)
}

async function forceFreePort(port: number, role: ServiceRole, kept: Set<number>): Promise<void> {
  if (await waitUntilFree(port, 1_000)) return
  for (const pid of holdersOf(port)) {
    if (kept.has(pid) || roleOf(commandOf(pid)) !== role) continue
    try {
      process.kill(pid, 'SIGKILL')
    } catch {
      // The process may already have exited between the scan and the signal.
    }
  }
  if (await waitUntilFree(port, 2_000)) return
  if (!holdersAreManaged(port, role, kept)) return
  run('fuser', ['-k', '-TERM', `${port}/tcp`])
  if (await waitUntilFree(port, 2_000)) return
  run('fuser', ['-k', '-KILL', `${port}/tcp`])
  await waitUntilFree(port, 3_000)
}

export async function ensurePortFree(port: number, role: ServiceRole, kept = protectedPids()): Promise<void> {
  if (listenersOn(port).length === 0) return
  await forceFreePort(port, role, kept)
  if (!(await waitUntilFree(port, STOP_WAIT_MS))) {
    throw new Error(
      cliT({
        en: `Port ${port} is still in use.`,
        fr: `Le port ${port} est encore occupé.`,
      }),
    )
  }
}

async function assertPortsFree(ports: number[]): Promise<void> {
  const busy = ports.filter((port) => listenersOn(port).length > 0)
  if (busy.length === 0) return
  throw new Error(
    cliT({
      en: `Ports still in use after cleanup: ${busy.join(', ')}.`,
      fr: `Ports encore occupés après le nettoyage : ${busy.join(', ')}.`,
    }),
  )
}

async function waitUntilListening(port: number, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (listenersOn(port).length > 0) return true
    await sleep(400)
  }
  return listenersOn(port).length > 0
}

function assertOwned(port: number, role: ServiceRole, listeners: Listener[]): void {
  for (const listener of listeners) {
    if (roleOf(listener.command) === role) continue
    throw new Error(
      cliT({
        en: `Port ${port} is used by another application (pid ${listener.pid}). OpenFox-se did not stop it.`,
        fr: `Le port ${port} est utilisé par une autre application (pid ${listener.pid}). OpenFox-se ne l’a pas arrêtée.`,
      }),
    )
  }
}

async function stopOwned(port: number, role: ServiceRole, label: string, kept: Set<number>): Promise<number[]> {
  const listeners = listenersOn(port)
  assertOwned(port, role, listeners)
  const stopped: number[] = []
  for (const listener of listeners) {
    if (kept.has(listener.pid)) continue
    await terminate(listener.pid, label)
    stopped.push(listener.pid)
  }
  return stopped
}

async function stopNamed(role: ServiceRole, label: string, kept: Set<number>): Promise<number[]> {
  const stopped: number[] = []
  for (const entry of readdirSync('/proc')) {
    if (!/^\d+$/.test(entry)) continue
    const pid = Number.parseInt(entry, 10)
    if (kept.has(pid) || stopped.includes(pid)) continue
    if (roleOf(commandOf(pid)) !== role) continue
    await terminate(pid, label)
    stopped.push(pid)
  }
  return stopped
}

export async function prepareCleanStartup(options: { port: number; restartEngine?: boolean }): Promise<void> {
  if (process.platform !== 'linux') return
  const kept = protectedPids()
  const port = options.port

  const openfox = await stopOwned(port, 'openfox', 'OpenFox-se', kept)
  const extraOpenfox = await stopNamed('openfox', 'OpenFox-se', kept)
  if (!(await waitUntilFree(port, STOP_WAIT_MS))) {
    await forceFreePort(port, 'openfox', kept)
  }
  await ensurePortFree(port, 'openfox', kept)

  run('systemctl', ['--user', 'stop', 'openfox-se-voice.service'])
  const voice = await stopOwned(VOICE_PORT, 'voice', 'Voxtral', kept)
  await stopNamed('voice', 'Voxtral', kept)
  if (!(await waitUntilFree(VOICE_PORT, STOP_WAIT_MS))) {
    await forceFreePort(VOICE_PORT, 'voice', kept)
  }
  await ensurePortFree(VOICE_PORT, 'voice', kept)

  const engineWasUp = listenersOn(ENGINE_PORT).length > 0 || rolePresent('engine', kept)
  if (engineWasUp) {
    const stopped = run('sudo', ['-n', '/bin/systemctl', 'stop', 'ajean-engine'])
    if (stopped.code !== 0) {
      await stopOwned(ENGINE_PORT, 'engine', 'Nemo', kept)
      await stopNamed('engine', 'Nemo', kept)
    } else {
      await stopNamed('engine', 'Nemo', kept)
    }
    if (!(await waitUntilFree(ENGINE_PORT, STOP_WAIT_MS + 4_000))) {
      await forceFreePort(ENGINE_PORT, 'engine', kept)
    }
    await ensurePortFree(ENGINE_PORT, 'engine', kept)
  }

  await assertPortsFree([port, VOICE_PORT, ENGINE_PORT])
  if (rolePresent('openfox', kept) || rolePresent('voice', kept) || rolePresent('engine', kept)) {
    throw new Error(
      cliT({
        en: 'An OpenFox-se, Voxtral or Nemo process is still running after cleanup.',
        fr: 'Un processus OpenFox-se, Voxtral ou Nemo tourne encore après le nettoyage.',
      }),
    )
  }

  const stoppedCount = openfox.length + extraOpenfox.length + voice.length
  if (stoppedCount > 0 || engineWasUp) {
    console.log(
      cliT({
        en: 'Stopped the previous OpenFox-se services before starting.',
        fr: 'Services OpenFox-se précédents arrêtés avant le démarrage.',
      }),
    )
  }

  if (options.restartEngine !== false && engineWasUp) {
    const started = run('sudo', ['-n', '/bin/systemctl', 'start', 'ajean-engine'])
    if (started.code !== 0 || !(await waitUntilListening(ENGINE_PORT, ENGINE_WAIT_MS))) {
      console.error(
        cliT({
          en: 'Nemo did not start again on 127.0.0.1:8080.',
          fr: 'Nemo n’a pas redémarré sur 127.0.0.1:8080.',
        }),
      )
    }
  }
}

function rolePresent(role: ServiceRole, kept: Set<number>): boolean {
  for (const entry of readdirSync('/proc')) {
    if (!/^\d+$/.test(entry)) continue
    const pid = Number.parseInt(entry, 10)
    if (kept.has(pid)) continue
    if (roleOf(commandOf(pid)) === role) return true
  }
  return false
}
