import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { ensureDefaultAdmin } from './auth.mjs'

const inputPath = process.argv[2]
const targetPath = path.resolve(process.argv[3] || process.env.DATA_FILE || './data/kitchen-state.json')

if (!inputPath) {
  console.error('Usage: node server/import-backup.mjs <backup.zip|backup.json> [target-state.json]')
  process.exit(1)
}

function readBackupJson(filePath) {
  const abs = path.resolve(filePath)
  if (!fs.existsSync(abs)) {
    throw new Error(`Backup file not found: ${abs}`)
  }
  if (abs.toLowerCase().endsWith('.zip')) {
    const listing = execFileSync('unzip', ['-Z1', abs], { encoding: 'utf8' })
      .split(/\r?\n/)
      .map(s => s.trim())
      .filter(Boolean)
    const jsonEntry = listing.find(entry => entry.toLowerCase().endsWith('.json'))
    if (!jsonEntry) {
      throw new Error(`No .json file found inside zip: ${abs}`)
    }
    const content = execFileSync('unzip', ['-p', abs, jsonEntry], {
      encoding: 'utf8',
      maxBuffer: 50 * 1024 * 1024,
    })
    return JSON.parse(content)
  }
  return JSON.parse(fs.readFileSync(abs, 'utf8'))
}

const backup = readBackupJson(inputPath)
if (!Array.isArray(backup.recipes)) {
  throw new Error('Invalid backup JSON: missing recipes array')
}

let existing = {}
if (fs.existsSync(targetPath)) {
  try {
    existing = JSON.parse(fs.readFileSync(targetPath, 'utf8'))
  } catch {
    existing = {}
  }
}

const inviteToken =
  (process.env.INVITE_TOKEN || '').trim()
  || existing.inviteToken
  || `inv-${crypto.randomBytes(6).toString('hex')}`

const nextState = {
  version: backup.version || 1,
  schemaVersion: 2,
  dataVersion: backup.dataVersion || 'v1.0.0',
  importedFrom: path.basename(inputPath),
  importedAt: new Date().toISOString(),
  inviteToken,
  users: Array.isArray(existing.users) ? existing.users : [],
  sessions: Array.isArray(existing.sessions) ? existing.sessions : [],
  apiTokens: Array.isArray(existing.apiTokens) ? existing.apiTokens : [],
  tags: Array.isArray(backup.tags) ? backup.tags : [],
  recipes: backup.recipes,
  events: Array.isArray(backup.events) ? backup.events : [],
  activeEventId: typeof backup.activeEventId === 'string' ? backup.activeEventId : '',
  friendTaboos: Array.isArray(backup.friendTaboos) ? backup.friendTaboos : [],
  pantryStaples:
    Array.isArray(backup.pantryStaples) && backup.pantryStaples.length > 0
      ? backup.pantryStaples
      : null,
  quickMiscItems: Array.isArray(backup.quickMiscItems) ? backup.quickMiscItems : null,
  quickFridgePicks:
    backup.quickFridgePicks && typeof backup.quickFridgePicks === 'object'
      ? backup.quickFridgePicks
      : null,
  aisleCategories:
    Array.isArray(backup.aisleCategories) && backup.aisleCategories.length > 0
      ? backup.aisleCategories
      : null,
  ingredientZoneMap:
    backup.ingredientZoneMap && typeof backup.ingredientZoneMap === 'object'
      ? backup.ingredientZoneMap
      : null,
  updatedAt: new Date().toISOString(),
}

ensureDefaultAdmin(
  nextState,
  (process.env.ADMIN_USERNAME || 'admin').trim() || 'admin',
  (process.env.ADMIN_PASSWORD || '108155').trim() || '108155',
)

fs.mkdirSync(path.dirname(targetPath), { recursive: true })
const tmpFile = `${targetPath}.tmp.${process.pid}`
fs.writeFileSync(tmpFile, JSON.stringify(nextState, null, 2), 'utf8')
fs.renameSync(tmpFile, targetPath)

console.log(
  JSON.stringify(
    {
      ok: true,
      targetPath,
      users: nextState.users.map(u => u.username),
      recipes: nextState.recipes.length,
      tags: nextState.tags.length,
      events: nextState.events.length,
      friendTaboos: nextState.friendTaboos.length,
      activeEventId: nextState.activeEventId,
      inviteToken: nextState.inviteToken,
    },
    null,
    2,
  ),
)
