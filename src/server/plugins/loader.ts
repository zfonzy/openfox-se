import { readdir, readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { PluginContext, PluginDefinition, PluginManifest } from '../../plugin/index.js'
import { pluginManifestSchema } from '../../plugin/index.js'
import type { PluginContributionSummary, PluginCapability } from '../../shared/plugin.js'
import { EMPTY_PLUGIN_CONTRIBUTIONS } from '../../shared/plugin.js'
import type { PluginRegistry } from './registry.js'

export interface PluginDiagnostic {
  packageName: string
  version?: string
  source: string
  loaded: boolean
  apiVersion: number
  displayName: string
  description?: string
  author?: string
  icon?: string
  logo?: string
  capabilities: PluginCapability[]
  timeoutMs?: number
  enabled: boolean
  error?: string
  authAdapters: string[]
  transportAdapters: string[]
  presets: string[]
  contributions: PluginContributionSummary
}

export interface LoadPluginsOptions {
  registry: PluginRegistry
  configDirectory: string
  cwd?: string
  bundledPluginsDirectory?: string
  createContext?: (manifest: PluginManifest, source: string) => PluginContext
  onModule?: (packageName: string, module: Partial<PluginDefinition>) => void
  shouldLoad?: (packageName: string) => boolean
}

export function pluginRoots(configDirectory: string, cwd?: string, bundledPluginsDirectory?: string): string[] {
  const pluginsDir = join(configDirectory, 'plugins')
  const roots = [pluginsDir, join(pluginsDir, 'node_modules'), join(cwd ?? process.cwd(), 'node_modules')]
  return bundledPluginsDirectory ? [bundledPluginsDirectory, ...roots] : roots
}

export function resolvePluginEntry(manifest: PluginManifest): string | undefined {
  return manifest.openfoxSe.entry ?? manifest.openfoxSe.plugin
}

function parseAuthorString(rawPkg: Record<string, unknown>): string | undefined {
  const author = rawPkg['author']
  if (typeof author === 'string') {
    const cleaned = author
      .replace(/<[^>]*>/g, '')
      .replace(/\([^)]*\)/g, '')
      .trim()
    if (cleaned) return cleaned
  }
  if (
    typeof author === 'object' &&
    author !== null &&
    'name' in author &&
    typeof (author as { name?: unknown }).name === 'string'
  ) {
    const name = ((author as { name: string }).name || '').trim()
    if (name) return name
  }

  const repo = rawPkg['repository']
  const repoUrl =
    typeof repo === 'string'
      ? repo
      : typeof repo === 'object' &&
          repo !== null &&
          'url' in repo &&
          typeof (repo as { url?: unknown }).url === 'string'
        ? (repo as { url: string }).url
        : undefined
  if (repoUrl) {
    const m = repoUrl.match(/github\.com[/:]([^/]+)/)
    if (m?.[1]) return m[1]
  }

  const homepage = typeof rawPkg['homepage'] === 'string' ? rawPkg['homepage'] : undefined
  if (homepage) {
    const m = homepage.match(/github\.com[/:]([^/]+)/)
    if (m?.[1]) return m[1]
  }

  return undefined
}

export async function readPluginManifest(packageDir: string): Promise<PluginManifest | undefined> {
  try {
    const raw = JSON.parse(await readFile(join(packageDir, 'package.json'), 'utf8')) as unknown
    const parsed = pluginManifestSchema.safeParse(raw)
    if (!parsed.success) return undefined
    const data = parsed.data
    const author =
      data.openfoxSe.author ??
      (raw && typeof raw === 'object' ? parseAuthorString(raw as Record<string, unknown>) : undefined)
    return {
      name: data.name,
      version: data.version,
      ...(author ? { author } : {}),
      openfoxSe: {
        apiVersion: data.openfoxSe.apiVersion,
        ...(data.openfoxSe.entry ? { entry: data.openfoxSe.entry } : {}),
        ...(data.openfoxSe.plugin ? { plugin: data.openfoxSe.plugin } : {}),
        ...(data.openfoxSe.displayName ? { displayName: data.openfoxSe.displayName } : {}),
        ...(data.openfoxSe.description ? { description: data.openfoxSe.description } : {}),
        ...(author ? { author } : {}),
        ...(data.openfoxSe.icon ? { icon: data.openfoxSe.icon } : {}),
        ...(data.openfoxSe.logo ? { logo: data.openfoxSe.logo } : {}),
        ...(data.openfoxSe.capabilities ? { capabilities: data.openfoxSe.capabilities as PluginCapability[] } : {}),
        ...(data.openfoxSe.timeoutMs ? { timeoutMs: data.openfoxSe.timeoutMs } : {}),
      },
    }
  } catch {
    return undefined
  }
}

function baseDiagnostic(manifest: PluginManifest, source: string): PluginDiagnostic {
  return {
    packageName: manifest.name,
    version: manifest.version,
    source,
    loaded: false,
    apiVersion: manifest.openfoxSe.apiVersion,
    displayName: manifest.openfoxSe.displayName ?? manifest.name,
    ...(manifest.openfoxSe.description ? { description: manifest.openfoxSe.description } : {}),
    ...(manifest.author || manifest.openfoxSe.author ? { author: manifest.author ?? manifest.openfoxSe.author } : {}),
    ...(manifest.openfoxSe.icon ? { icon: manifest.openfoxSe.icon } : {}),
    ...(manifest.openfoxSe.logo ? { logo: manifest.openfoxSe.logo } : {}),
    capabilities: manifest.openfoxSe.capabilities ?? [],
    ...(manifest.openfoxSe.timeoutMs ? { timeoutMs: manifest.openfoxSe.timeoutMs } : {}),
    enabled: true,
    authAdapters: [],
    transportAdapters: [],
    presets: [],
    contributions: { ...EMPTY_PLUGIN_CONTRIBUTIONS },
  }
}

export async function loadPluginFromDirectory(options: {
  registry: PluginRegistry
  packageDir: string
  manifest: PluginManifest
  createContext?: (manifest: PluginManifest, source: string) => PluginContext
  onModule?: (packageName: string, module: Partial<PluginDefinition>) => void
  cacheBust?: boolean
}): Promise<PluginDiagnostic> {
  const { registry, packageDir, manifest } = options
  const diagnostic = baseDiagnostic(manifest, packageDir)

  if (manifest.openfoxSe.apiVersion !== 1 && manifest.openfoxSe.apiVersion !== 2) {
    diagnostic.error = `Unsupported OpenFox-se plugin API version: ${manifest.openfoxSe.apiVersion}`
    return diagnostic
  }

  const entry = resolvePluginEntry(manifest)
  if (!entry) {
    diagnostic.error = 'Plugin package.json is missing openfox-se.entry'
    return diagnostic
  }

  const context = options.createContext?.(manifest, packageDir) ?? noopContext(manifest)
  registry.beginPlugin(manifest.name, context)
  try {
    const entryUrl = pathToFileURL(join(packageDir, entry)).href
    const module = (await import(
      options.cacheBust ? `${entryUrl}?v=${Date.now()}` : entryUrl
    )) as Partial<PluginDefinition>
    if (typeof module.register !== 'function') throw new Error('Plugin does not export register(registry)')
    options.onModule?.(manifest.name, module)
    await module.register(registry)
    diagnostic.loaded = true
    diagnostic.contributions = registry.getContributionSummary(manifest.name)
    const conflicts = registry.getConflicts()
    if (conflicts.length > 0) {
      diagnostic.loaded = false
      diagnostic.error = conflicts.join('; ')
      registry.removePlugin(manifest.name)
      diagnostic.contributions = registry.getContributionSummary(manifest.name)
    }
    registry.clearConflicts()
    diagnostic.authAdapters = contributionIds(registry, manifest.name, 'auth')
    diagnostic.transportAdapters = contributionIds(registry, manifest.name, 'transport')
    diagnostic.presets = contributionIds(registry, manifest.name, 'preset')
  } catch (error) {
    diagnostic.error = error instanceof Error ? error.message : String(error)
    registry.removePlugin(manifest.name)
    registry.clearConflicts()
  } finally {
    registry.endPlugin()
  }

  return diagnostic
}

function contributionIds(registry: PluginRegistry, pluginId: string, kind: string): string[] {
  return registry
    .listContributions(pluginId)
    .filter((entry) => entry.kind === kind)
    .map((entry) => entry.id)
}

function noopContext(manifest: PluginManifest): PluginContext {
  return {
    id: manifest.name,
    version: manifest.version,
    runtime: { mode: 'production', configDirectory: '' },
    logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
    storage: { get: () => undefined, set: () => {} },
    settings: () => ({}),
    notify: () => {},
    publish: () => {},
  }
}

async function packageDirectories(root: string): Promise<string[]> {
  let entries
  try {
    entries = await readdir(root, { withFileTypes: true })
  } catch {
    return []
  }
  const directories: string[] = []
  for (const entry of entries) {
    const entryPath = join(root, entry.name)
    const isDirectory =
      entry.isDirectory() || (entry.isSymbolicLink() && (await stat(entryPath).catch(() => undefined))?.isDirectory())
    if (!isDirectory) continue
    if (entry.name.startsWith('@')) {
      const scoped = await readdir(entryPath, { withFileTypes: true }).catch(() => [])
      for (const child of scoped) {
        const childPath = join(entryPath, child.name)
        const childIsDirectory =
          child.isDirectory() ||
          (child.isSymbolicLink() && (await stat(childPath).catch(() => undefined))?.isDirectory())
        if (childIsDirectory) directories.push(childPath)
      }
    } else {
      directories.push(entryPath)
    }
  }
  return directories
}

export async function loadPlugins(options: LoadPluginsOptions): Promise<PluginDiagnostic[]> {
  const seen = new Set<string>()
  const diagnostics: PluginDiagnostic[] = []

  for (const root of pluginRoots(options.configDirectory, options.cwd, options.bundledPluginsDirectory)) {
    for (const packageDir of await packageDirectories(root)) {
      const manifest = await readPluginManifest(packageDir)
      if (!manifest) continue
      if (seen.has(manifest.name)) continue
      seen.add(manifest.name)
      if (options.shouldLoad && !options.shouldLoad(manifest.name)) {
        diagnostics.push({ ...baseDiagnostic(manifest, packageDir), enabled: false })
        continue
      }
      diagnostics.push(await loadPluginFromDirectory({ ...options, packageDir, manifest }))
    }
  }

  return diagnostics
}

export { loadPlugins as loadProviderPlugins }
export type { PluginDiagnostic as ProviderPluginDiagnostic }
