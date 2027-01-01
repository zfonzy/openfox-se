import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { X509Certificate } from 'node:crypto'
import { ensureTlsMaterial, tlsEnabled, trustSelfSignedInBrowser } from './tls.js'
import type { Config } from '../shared/types.js'

const dirs: string[] = []

afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
  delete process.env['XDG_CONFIG_HOME']
  delete process.env['OPENFOX_TLS_CERT']
  delete process.env['OPENFOX_TLS_KEY']
})

function config(partial: Partial<Config> & { tls?: Config['server']['tls'] } = {}): Config {
  return {
    mode: 'production',
    server: { port: 10369, host: '127.0.0.1', ...(partial.tls ? { tls: partial.tls } : {}) },
    ...partial,
  } as Config
}

describe('tls', () => {
  it('stays off in test mode and on otherwise', () => {
    expect(tlsEnabled(config({ mode: 'test' }))).toBe(false)
    expect(tlsEnabled(config())).toBe(true)
    expect(tlsEnabled(config({ tls: { enabled: false } }))).toBe(false)
  })

  it('creates a reusable self-signed certificate when no site certificate is configured', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'openfox-tls-'))
    dirs.push(dir)
    process.env['XDG_CONFIG_HOME'] = dir

    const first = await ensureTlsMaterial(config())
    const second = await ensureTlsMaterial(config())
    expect(first.source).toBe('self-signed')
    expect(second.cert.equals(first.cert)).toBe(true)
    expect(first.cert.toString()).toContain('BEGIN CERTIFICATE')
    expect(first.caPath).toBeTruthy()
    const served = new X509Certificate(first.cert)
    expect(served.ca).toBe(false)
    expect(served.keyUsage).toContain('1.3.6.1.5.5.7.3.1')
    const keyMode = (await stat(first.keyPath)).mode & 0o777
    expect(keyMode).toBe(0o600)
    const caKeyMode = (await stat(join(dir, 'openfox-se', 'tls', 'ca-key.pem'))).mode & 0o777
    expect(caKeyMode).toBe(0o600)
  })

  it('uses a configured certificate instead of generating one', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'openfox-tls-'))
    dirs.push(dir)
    process.env['XDG_CONFIG_HOME'] = dir
    const generated = await ensureTlsMaterial(config())
    const cert = await readFile(generated.certPath)
    const key = await readFile(generated.keyPath)

    const chosen = await ensureTlsMaterial(config({ tls: { cert: generated.certPath, key: generated.keyPath } }))
    expect(chosen.source).toBe('configured')
    expect(chosen.cert.equals(cert)).toBe(true)
    expect(chosen.key.equals(key)).toBe(true)
  })

  it('does not change browser trust for a configured certificate', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'openfox-tls-'))
    dirs.push(dir)
    process.env['XDG_CONFIG_HOME'] = dir
    const generated = await ensureTlsMaterial(config())
    await expect(
      trustSelfSignedInBrowser({
        ...generated,
        source: 'configured',
      }),
    ).resolves.toBeUndefined()
  })
})
