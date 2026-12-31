import { spawn } from 'node:child_process'
import { access } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { bundledVoiceServiceDir } from './bundled.js'

const HEALTH_URL = 'http://127.0.0.1:8791/health'
const UNIT = 'openfox-se-voice.service'

export interface VoiceServiceLogger {
  info: (message: string, meta?: Record<string, unknown>) => void
  warn: (message: string, meta?: Record<string, unknown>) => void
  error: (message: string, meta?: Record<string, unknown>) => void
}

function unitPath(): string {
  const configHome = process.env['XDG_CONFIG_HOME'] ?? join(homedir(), '.config')
  return join(configHome, 'systemd', 'user', UNIT)
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path)
    return true
  } catch {
    return false
  }
}

export async function voiceServiceHealthy(): Promise<boolean> {
  try {
    const response = await fetch(HEALTH_URL, { signal: AbortSignal.timeout(2000) })
    return response.ok
  } catch {
    return false
  }
}

function run(command: string, args: string[]): Promise<{ code: number; output: string }> {
  return new Promise((resolve) => {
    const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
    let output = ''
    child.stdout?.on('data', (chunk: Buffer) => {
      output += chunk.toString()
    })
    child.stderr?.on('data', (chunk: Buffer) => {
      output += chunk.toString()
    })
    child.on('error', (error) => resolve({ code: 1, output: error.message }))
    child.on('exit', (code) => resolve({ code: code ?? 1, output }))
  })
}

async function waitUntilHealthy(timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (await voiceServiceHealthy()) return true
    await new Promise((resolve) => setTimeout(resolve, 1000))
  }
  return false
}

export async function startVoiceService(logger: VoiceServiceLogger): Promise<boolean> {
  if (process.platform !== 'linux') {
    logger.warn('Voice service install is available on Linux only')
    return false
  }
  if (await voiceServiceHealthy()) return true

  if (await exists(unitPath())) {
    const started = await run('systemctl', ['--user', 'start', UNIT])
    if (started.code === 0 && (await waitUntilHealthy(120_000))) return true
    logger.warn('Existing voice service did not become ready', { output: started.output.trim() })
  }

  const serviceDir = bundledVoiceServiceDir()
  if (!serviceDir) {
    logger.error('Bundled voice service is missing')
    return false
  }

  logger.info('Installing the bundled voice service')
  const installed = await run('bash', [join(serviceDir, 'install-user.sh')])
  if (installed.code !== 0) {
    logger.error('Voice service install failed', { output: installed.output.trim().slice(-2000) })
    return false
  }
  return voiceServiceHealthy()
}

export async function stopVoiceService(logger: VoiceServiceLogger): Promise<void> {
  if (process.platform !== 'linux') return
  if (!(await exists(unitPath()))) return
  const stopped = await run('systemctl', ['--user', 'stop', UNIT])
  if (stopped.code !== 0) {
    logger.warn('Could not stop the voice service', { output: stopped.output.trim() })
  }
}
