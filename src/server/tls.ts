import { execFile } from 'node:child_process'
import { X509Certificate } from 'node:crypto'
import { access, chmod, mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { homedir, hostname } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import tls from 'node:tls'
import { Agent, setGlobalDispatcher } from 'undici'
import type { Config } from '../shared/types.js'
import { logger } from './utils/logger.js'

const execFileAsync = promisify(execFile)

export type TlsSource = 'configured' | 'site' | 'self-signed'

export interface TlsMaterial {
  key: Buffer
  cert: Buffer
  certPath: string
  keyPath: string
  source: TlsSource
  caPath?: string
}

let activeProtocol: 'http' | 'https' = 'http'

export function setServerProtocol(protocol: 'http' | 'https'): void {
  activeProtocol = protocol
}

export function getServerProtocol(): 'http' | 'https' {
  return activeProtocol
}

export function tlsEnabled(config: Config): boolean {
  if (config.mode === 'test') return false
  return config.server.tls?.enabled !== false
}

function configDir(config: Config): string {
  const suffix = config.mode === 'development' ? '-dev' : ''
  const base = process.env['XDG_CONFIG_HOME'] || join(homedir(), '.config')
  return join(base, `openfox-se${suffix}`)
}

async function siteHosts(): Promise<string[]> {
  const hosts: string[] = []
  const add = (value: string) => {
    const host = value.trim().replace(/[^A-Za-z0-9.-]/g, '')
    if (host && !hosts.includes(host)) hosts.push(host)
  }
  add(hostname())
  try {
    const { stdout } = await execFileAsync('hostname', ['-f'], { timeout: 2000 })
    add(stdout)
  } catch {
    // The short hostname is enough when the fully qualified name is unavailable.
  }
  return hosts
}

async function readSiteCertificate(): Promise<TlsMaterial | null> {
  for (const siteHost of await siteHosts()) {
    const certPath = `/etc/letsencrypt/live/${siteHost}/fullchain.pem`
    const keyPath = `/etc/letsencrypt/live/${siteHost}/privkey.pem`
    const pair = await readPair(certPath, keyPath)
    if (pair) return { ...pair, certPath, keyPath, source: 'site' }
  }
  return null
}

async function readable(path: string): Promise<boolean> {
  try {
    await access(path)
    return true
  } catch {
    return false
  }
}

async function readPair(certPath: string, keyPath: string): Promise<{ cert: Buffer; key: Buffer } | null> {
  if (!(await readable(certPath)) || !(await readable(keyPath))) return null
  const [cert, key] = await Promise.all([readFile(certPath), readFile(keyPath)])
  if (cert.length === 0 || key.length === 0) return null
  return { cert, key }
}

function stillValid(certPem: Buffer): boolean {
  try {
    const cert = new X509Certificate(certPem)
    const expires = Date.parse(cert.validTo)
    return Number.isFinite(expires) && expires >= Date.now() + 7 * 24 * 60 * 60 * 1000
  } catch {
    return false
  }
}

function localServerCertUsable(certPem: Buffer, caPem: Buffer): boolean {
  try {
    const cert = new X509Certificate(certPem)
    const ca = new X509Certificate(caPem)
    if (!stillValid(certPem) || !stillValid(caPem)) return false
    if (!cert.checkIssued(ca) || !cert.verify(ca.publicKey)) return false
    const namesOk = cert.checkIP('127.0.0.1') !== undefined || cert.checkHost('localhost') !== undefined
    const serverAuth = cert.keyUsage?.includes('1.3.6.1.5.5.7.3.1') ?? false
    return namesOk && serverAuth && cert.ca === false
  } catch {
    return false
  }
}

async function localNames(): Promise<string[]> {
  const names = ['DNS:localhost', 'IP:127.0.0.1', 'IP:::1']
  for (const host of await siteHosts()) {
    if (host !== 'localhost' && !names.includes(`DNS:${host}`)) names.push(`DNS:${host}`)
  }
  return names
}

async function generateLocalAuthority(dir: string): Promise<void> {
  const caPath = join(dir, 'ca.pem')
  const caKeyPath = join(dir, 'ca-key.pem')
  const certPath = join(dir, 'cert.pem')
  const keyPath = join(dir, 'key.pem')
  const serverPath = join(dir, 'server.pem')
  const csrPath = join(dir, 'server.csr')
  const extPath = join(dir, 'server.ext')

  const existingCa = await readPair(caPath, caKeyPath)
  if (!existingCa || !stillValid(existingCa.cert)) {
    await execFileAsync('openssl', [
      'req',
      '-x509',
      '-newkey',
      'rsa:3072',
      '-sha256',
      '-days',
      '825',
      '-nodes',
      '-keyout',
      caKeyPath,
      '-out',
      caPath,
      '-subj',
      '/CN=OpenFox-se local CA',
      '-addext',
      'basicConstraints=critical,CA:TRUE,pathlen:0',
      '-addext',
      'keyUsage=critical,keyCertSign,cRLSign',
    ])
  }

  await execFileAsync('openssl', [
    'req',
    '-new',
    '-newkey',
    'rsa:3072',
    '-nodes',
    '-keyout',
    keyPath,
    '-out',
    csrPath,
    '-subj',
    '/CN=localhost',
  ])
  const names = await localNames()
  await writeFile(
    extPath,
    [
      'basicConstraints=critical,CA:FALSE',
      'keyUsage=critical,digitalSignature,keyEncipherment',
      'extendedKeyUsage=serverAuth',
      `subjectAltName=${names.join(',')}`,
      '',
    ].join('\n'),
  )
  await execFileAsync('openssl', [
    'x509',
    '-req',
    '-in',
    csrPath,
    '-CA',
    caPath,
    '-CAkey',
    caKeyPath,
    '-CAcreateserial',
    '-out',
    serverPath,
    '-days',
    '397',
    '-sha256',
    '-extfile',
    extPath,
  ])

  const [serverCert, caCert] = await Promise.all([readFile(serverPath), readFile(caPath)])
  await writeFile(certPath, Buffer.concat([serverCert, caCert]))
  await chmod(caKeyPath, 0o600)
  await chmod(keyPath, 0o600)
  await chmod(caPath, 0o644)
  await chmod(certPath, 0o644)
}

export async function ensureTlsMaterial(config: Config): Promise<TlsMaterial> {
  const configuredCert = config.server.tls?.cert || process.env['OPENFOX_TLS_CERT']
  const configuredKey = config.server.tls?.key || process.env['OPENFOX_TLS_KEY']
  if (configuredCert || configuredKey) {
    if (!configuredCert || !configuredKey) {
      throw new Error('TLS needs both a certificate and a key')
    }
    const pair = await readPair(configuredCert, configuredKey)
    if (!pair) throw new Error('Configured TLS certificate or key is unreadable')
    return { ...pair, certPath: configuredCert, keyPath: configuredKey, source: 'configured' }
  }

  const sitePair = await readSiteCertificate()
  if (sitePair) return sitePair

  const dir = join(configDir(config), 'tls')
  const certPath = join(dir, 'cert.pem')
  const keyPath = join(dir, 'key.pem')
  await mkdir(dir, { recursive: true, mode: 0o700 })
  await chmod(dir, 0o700)

  const caPath = join(dir, 'ca.pem')
  const existing = await readPair(certPath, keyPath)
  const ca = (await readable(caPath)) ? await readFile(caPath) : null
  if (!existing || !ca || !localServerCertUsable(existing.cert, ca)) {
    await generateLocalAuthority(dir)
  }
  await chmod(keyPath, 0o600)
  await chmod(join(dir, 'ca-key.pem'), 0o600)

  const created = await readPair(certPath, keyPath)
  if (!created) throw new Error('Local TLS certificate could not be created')
  return { ...created, certPath, keyPath, caPath, source: 'self-signed' }
}

/** Trust this certificate for in-process HTTPS calls, without dropping the public CA set. */
export function trustCertificate(certPem: Buffer | string): void {
  const pem = typeof certPem === 'string' ? certPem : certPem.toString('utf8')
  setGlobalDispatcher(
    new Agent({
      connect: {
        ca: [...tls.rootCertificates, pem],
      },
    }),
  )
}

const LOCAL_CERT_NICKNAME = 'OpenFox-se local'
const LOCAL_CA_NICKNAME = 'OpenFox-se local CA'

async function firefoxProfiles(): Promise<string[]> {
  const root = join(homedir(), '.mozilla', 'firefox')
  let names: string[]
  try {
    names = await readdir(root)
  } catch {
    return []
  }
  const profiles: string[] = []
  for (const name of names) {
    const dir = join(root, name)
    if (await readable(join(dir, 'cert9.db'))) profiles.push(dir)
  }
  return profiles
}

/** Make the local self-signed certificate usable in Firefox, without touching the system trust store. */
export async function trustSelfSignedInBrowser(material: TlsMaterial): Promise<void> {
  if (material.source !== 'self-signed') return
  if (process.env['OPENFOX_TLS_TRUST'] === '0') return

  const profiles = await firefoxProfiles()
  if (profiles.length === 0) return

  const caPath = material.caPath ?? material.certPath
  let trusted = 0
  for (const profile of profiles) {
    try {
      await execFileAsync('certutil', ['-d', `sql:${profile}`, '-D', '-n', LOCAL_CERT_NICKNAME]).catch(() => undefined)
      await execFileAsync('certutil', ['-d', `sql:${profile}`, '-D', '-n', LOCAL_CA_NICKNAME]).catch(() => undefined)
      await execFileAsync('certutil', [
        '-d',
        `sql:${profile}`,
        '-A',
        '-n',
        LOCAL_CA_NICKNAME,
        '-t',
        'CT,,',
        '-i',
        caPath,
      ])
      trusted += 1
    } catch {
      // Firefox may be using this profile. The next start retries.
    }
  }
  if (trusted > 0) logger.info('Local HTTPS certificate trusted in Firefox')
}

export function logTlsReady(material: TlsMaterial): void {
  const label =
    material.source === 'self-signed'
      ? 'self-signed certificate'
      : material.source === 'site'
        ? 'site certificate'
        : 'configured certificate'
  logger.info(`HTTPS enabled with a ${label}`)
}
