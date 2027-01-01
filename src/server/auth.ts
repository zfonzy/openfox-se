import { readFile, writeFile, mkdir, chmod } from 'node:fs/promises'
import { randomBytes } from 'node:crypto'
import { join, dirname, basename } from 'node:path'
import { createHash, privateDecrypt, createPublicKey, constants, timingSafeEqual } from 'node:crypto'
import { getRuntimeConfig } from './runtime-config.js'
import type { Mode } from '../cli/main.js'

function getAuthConfigPath(): string {
  const configDir = getRuntimeConfig()
  const mode: Mode =
    configDir.mode === 'development' ? 'development' : configDir.mode === 'test' ? 'test' : 'production'

  if (mode === 'test') {
    const cwd = process.cwd()
    const base = basename(cwd) === 'e2e' ? cwd : join(cwd, 'e2e')
    const testAuthPath = join(base, '.openfox-test', 'auth.json')
    return testAuthPath
  }

  const home = process.env['HOME'] || process.env['USERPROFILE'] || ''
  const basePath = process.env['XDG_CONFIG_HOME'] || `${home}/.config`

  const suffix = mode === 'development' ? '-dev' : ''

  return `${basePath}/openfox-se${suffix}/auth.json`
}

function getKeyPath(): string {
  const authPath = getAuthConfigPath()
  const dir = dirname(authPath)
  return join(dir, 'auth.key')
}

export interface AuthConfig {
  strategy: 'local' | 'network'
  encryptedPassword: string | null
  sessionKey?: string
}

let cachedAuth: AuthConfig | null = null
let cachedPrivateKey: string | null = null
let cachedLocalToken: string | null = null

export function resetAuthCache(): void {
  cachedAuth = null
  cachedPrivateKey = null
  cachedLocalToken = null
}

function localTokenPath(): string {
  return join(dirname(getAuthConfigPath()), 'local.token')
}

export function localApiAuthEnabled(): boolean {
  return getRuntimeConfig().mode !== 'test'
}

export async function ensureLocalToken(): Promise<string | null> {
  if (!localApiAuthEnabled()) return null
  if (cachedLocalToken) return cachedLocalToken
  const path = localTokenPath()
  try {
    const existing = (await readFile(path, 'utf8')).trim()
    if (existing.length >= 32) {
      cachedLocalToken = existing
      return existing
    }
  } catch {
    // Create the local token on first start.
  }
  const token = randomBytes(32).toString('hex')
  await mkdir(dirname(path), { recursive: true, mode: 0o700 })
  await writeFile(path, `${token}\n`, { mode: 0o600 })
  await chmod(path, 0o600)
  cachedLocalToken = token
  return token
}

function sameToken(left: string, right: string): boolean {
  const a = Buffer.from(left)
  const b = Buffer.from(right)
  return a.length === b.length && timingSafeEqual(a, b)
}

async function loadPrivateKey(): Promise<string> {
  if (cachedPrivateKey) {
    return cachedPrivateKey
  }

  const keyPath = getKeyPath()
  const keyDir = dirname(keyPath)

  try {
    cachedPrivateKey = await readFile(keyPath, 'utf-8')
    return cachedPrivateKey
  } catch {
    const { privateKey } = await import('node:crypto').then((c) =>
      c.generateKeyPairSync('rsa', {
        modulusLength: 2048,
        privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
        publicKeyEncoding: { type: 'spki', format: 'pem' },
      }),
    )

    await mkdir(keyDir, { recursive: true })
    await writeFile(keyPath, privateKey, { mode: 0o600 })

    cachedPrivateKey = privateKey
    return privateKey
  }
}

export async function loadServerAuthConfig(): Promise<AuthConfig | null> {
  const configDir = getRuntimeConfig()
  const isTestMode = configDir.mode === 'test'

  if (!isTestMode) {
    if (cachedAuth) {
      return cachedAuth
    }
  }

  try {
    const authPath = getAuthConfigPath()
    const data = await readFile(authPath, 'utf-8')
    const authConfig = JSON.parse(data)
    cachedAuth = authConfig
    return authConfig
  } catch {
    return null
  }
}

export function getAuthConfig(): AuthConfig | null {
  return cachedAuth
}

export function hashPassword(password: string): string {
  return createHash('sha256').update(password).digest('hex')
}

function decryptPassword(privateKey: string, encryptedPassword: string): Buffer | null {
  const data = Buffer.from(encryptedPassword, 'base64')
  try {
    return privateDecrypt({ key: privateKey, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, data)
  } catch {
    try {
      return privateDecrypt({ key: privateKey, padding: constants.RSA_PKCS1_PADDING }, data)
    } catch {
      try {
        const raw = privateDecrypt({ key: privateKey, padding: constants.RSA_NO_PADDING }, data)
        const start = raw[0] === 0 ? 2 : raw[0] === 2 ? 1 : -1
        if (start === -1) return null
        for (let i = start; i < raw.length; i++) {
          if (raw[i] === 0) {
            return raw.subarray(i + 1)
          }
        }
        return null
      } catch {
        return null
      }
    }
  }
}

export function requiresAuth(): boolean {
  return cachedAuth?.strategy === 'network'
}

export function hasPassword(): boolean {
  return cachedAuth?.encryptedPassword != null && cachedAuth.encryptedPassword.length > 0
}

export async function verifyPassword(password: string): Promise<boolean> {
  const encryptedPassword = cachedAuth?.encryptedPassword
  if (!encryptedPassword) return false

  const privateKey = await loadPrivateKey()

  const decrypted = decryptPassword(privateKey, encryptedPassword)
  if (!decrypted) return false
  const expected = Buffer.from(decrypted.toString())
  const actual = Buffer.from(password)
  if (expected.length !== actual.length) return false
  return timingSafeEqual(expected, actual)
}

export async function tokenFromPassword(password: string): Promise<string> {
  const privateKey = await loadPrivateKey()
  const passwordHash = hashPassword(password)

  const sign = await import('node:crypto').then((c) => {
    const s = c.createSign('SHA256')
    s.update(passwordHash)
    s.end()
    return s.sign(privateKey, 'base64')
  })

  return sign
}

/**
 * Compute a fresh valid session token for the currently configured password,
 * or null when no password is configured (local mode). Used by the MCP
 * self-bootstrap so a session can connect to this very server.
 */
export async function currentSessionToken(): Promise<string | null> {
  const local = await ensureLocalToken()
  if (local && getAuthConfig()?.strategy !== 'network') return local
  const auth = getAuthConfig()
  if (!auth?.encryptedPassword) return null

  const privateKey = await loadPrivateKey()

  const decrypted = decryptPassword(privateKey, auth.encryptedPassword)
  if (!decrypted) return null
  return await tokenFromPassword(decrypted.toString())
}

export async function isValidToken(token: string): Promise<boolean> {
  const local = cachedLocalToken ?? (await ensureLocalToken())
  if (local && sameToken(token, local)) return true
  if (!cachedAuth?.encryptedPassword) return false

  const privateKey = await loadPrivateKey()

  const decrypted = decryptPassword(privateKey, cachedAuth.encryptedPassword)
  if (!decrypted) return false
  const storedPassword = decrypted.toString()
  const storedHash = hashPassword(storedPassword)

  const verify = await import('node:crypto').then((c) => {
    const v = c.createVerify('SHA256')
    v.update(storedHash)
    v.end()
    return v
  })

  const publicKey = createPublicKey(privateKey).export({ type: 'spki', format: 'pem' })
  return verify.verify(publicKey, token, 'base64')
}
