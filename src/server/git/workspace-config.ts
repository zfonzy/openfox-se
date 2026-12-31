import { createHash } from 'node:crypto'
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises'
import { resolve, join, dirname } from 'node:path'
import type { WorkspaceConfig } from '../../shared/workspace.js'
import { getProjectByWorkdir, updateProject } from '../db/projects.js'
import { getGlobalConfigDir } from '../../cli/paths.js'

const CONFIG_FILENAME = '.openfox-se/workspace.json'

let approvalPath = join(getGlobalConfigDir('production'), 'workspace-setup-approvals.json')

export function setWorkspaceSetupApprovalPath(path: string): void {
  approvalPath = path
}

function setupDigest(setup: string[]): string {
  return createHash('sha256').update(JSON.stringify(setup)).digest('hex')
}

async function readApprovals(): Promise<Record<string, string>> {
  try {
    const raw = await readFile(approvalPath, 'utf-8')
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const approvals: Record<string, string> = {}
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === 'string') approvals[key] = value
    }
    return approvals
  } catch {
    return {}
  }
}

async function writeApprovals(approvals: Record<string, string>): Promise<void> {
  await mkdir(dirname(approvalPath), { recursive: true })
  await writeFile(approvalPath, JSON.stringify(approvals, null, 2) + '\n', 'utf-8')
}

export async function approveWorkspaceSetup(workdir: string, setup: string[]): Promise<void> {
  const approvals = await readApprovals()
  const key = resolve(workdir)
  if (setup.length === 0) {
    delete approvals[key]
  } else {
    approvals[key] = setupDigest(setup)
  }
  await writeApprovals(approvals)
}

export async function isWorkspaceSetupApproved(workdir: string, setup: string[]): Promise<boolean> {
  if (setup.length === 0) return false
  const approvals = await readApprovals()
  return approvals[resolve(workdir)] === setupDigest(setup)
}

function getConfigPath(workdir: string): string {
  return join(resolve(workdir), CONFIG_FILENAME)
}

export async function loadWorkspaceConfig(workdir: string): Promise<WorkspaceConfig | null> {
  try {
    const configPath = getConfigPath(workdir)
    const raw = await readFile(configPath, 'utf-8')
    const parsed = JSON.parse(raw)
    const config: WorkspaceConfig = {}
    if (Array.isArray(parsed.setup)) {
      const setup = parsed.setup.filter((item: unknown): item is string => typeof item === 'string')
      if (setup.length > 0) config.setup = setup
    }

    // Migration: copy legacy rootDir from file to DB if project exists
    if (parsed.rootDir) {
      const project = getProjectByWorkdir(workdir)
      if (project && !project.workspaceRootDir) {
        try {
          updateProject(project.id, { workspaceRootDir: parsed.rootDir })
        } catch {
          // Non-critical — user can reconfigure rootDir via UI
        }
      }
    }

    return Object.keys(config).length > 0 ? config : null
  } catch {
    return null
  }
}

export async function saveWorkspaceConfig(workdir: string, config: WorkspaceConfig): Promise<void> {
  const configPath = getConfigPath(workdir)
  if (!config.setup || config.setup.length === 0) {
    await rm(configPath, { force: true })
    return
  }
  const resolved = resolve(workdir)
  const dirPath = join(resolved, '.openfox-se')
  await mkdir(dirPath, { recursive: true })
  await writeFile(configPath, JSON.stringify(config, null, 2) + '\n', 'utf-8')
}
