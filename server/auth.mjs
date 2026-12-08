import crypto from 'node:crypto'

const SCRYPT_KEYLEN = 64
const SESSION_TTL_MS = 90 * 24 * 60 * 60 * 1000 // 90 days sliding session
const RATE_WINDOW_MS = 5 * 60 * 1000 // 5 minutes
const MAX_FAILED_ATTEMPTS = 10

export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const derived = crypto.scryptSync(String(password), salt, SCRYPT_KEYLEN).toString('hex')
  return { salt, hash: derived }
}

export function verifyPassword(password, salt, expectedHash) {
  if (!salt || !expectedHash) return false
  try {
    const derived = crypto.scryptSync(String(password), salt, SCRYPT_KEYLEN)
    const expected = Buffer.from(expectedHash, 'hex')
    if (derived.length !== expected.length) return false
    return crypto.timingSafeEqual(derived, expected)
  } catch {
    return false
  }
}

export function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex')
}

export function generateSessionToken() {
  return `lks_${crypto.randomBytes(24).toString('hex')}`
}

export function generateApiToken() {
  return `lkt_${crypto.randomBytes(24).toString('hex')}`
}

export function ensureDefaultAdmin(state, defaultUsername = 'admin', defaultPassword = '108155') {
  let mutated = false
  if (!Array.isArray(state.users)) {
    state.users = []
    mutated = true
  }
  if (!Array.isArray(state.sessions)) {
    state.sessions = []
    mutated = true
  }
  if (!Array.isArray(state.apiTokens)) {
    state.apiTokens = []
    mutated = true
  }

  const hasAdmin = state.users.some(
    u => u && typeof u.username === 'string' && u.username.toLowerCase() === defaultUsername.toLowerCase(),
  )
  if (!hasAdmin) {
    const { salt, hash } = hashPassword(defaultPassword)
    const now = new Date().toISOString()
    state.users.push({
      id: `usr-${defaultUsername.toLowerCase()}`,
      username: defaultUsername,
      role: 'owner',
      passwordSalt: salt,
      passwordHash: hash,
      createdAt: now,
      updatedAt: now,
    })
    mutated = true
  }
  return mutated
}

export function createLoginRateLimiter() {
  const attempts = new Map()

  return {
    check(ip) {
      const key = ip || 'unknown'
      const now = Date.now()
      const entry = attempts.get(key)
      if (!entry) return { allowed: true }
      if (now - entry.firstAt > RATE_WINDOW_MS) {
        attempts.delete(key)
        return { allowed: true }
      }
      if (entry.count >= MAX_FAILED_ATTEMPTS) {
        const retrySeconds = Math.max(1, Math.ceil((RATE_WINDOW_MS - (now - entry.firstAt)) / 1000))
        return { allowed: false, retrySeconds }
      }
      return { allowed: true }
    },
    recordFailure(ip) {
      const key = ip || 'unknown'
      const now = Date.now()
      const entry = attempts.get(key)
      if (!entry || now - entry.firstAt > RATE_WINDOW_MS) {
        attempts.set(key, { count: 1, firstAt: now })
      } else {
        entry.count += 1
      }
    },
    reset(ip) {
      attempts.delete(ip || 'unknown')
    },
  }
}

export function extractBearerToken(authHeader, bodyToken) {
  if (typeof authHeader === 'string') {
    const m = authHeader.match(/^Bearer\s+(\S+)$/i)
    if (m && m[1]) return m[1].trim()
  }
  if (typeof bodyToken === 'string' && bodyToken.trim()) {
    return bodyToken.trim()
  }
  return ''
}

export function authenticateToken(state, rawToken) {
  if (!rawToken) return null
  const digest = hashToken(rawToken)
  const now = Date.now()
  const nowIso = new Date(now).toISOString()

  // 1. Check login sessions (lks_...)
  if (Array.isArray(state.sessions)) {
    for (let i = state.sessions.length - 1; i >= 0; i -= 1) {
      const sess = state.sessions[i]
      if (sess.expiresAt && Date.parse(sess.expiresAt) <= now) {
        state.sessions.splice(i, 1)
        continue
      }
      if (sess.tokenHash === digest) {
        const user = state.users.find(u => u.id === sess.userId) || {
          id: sess.userId,
          username: sess.username,
          role: 'owner',
        }
        sess.lastUsedAt = nowIso
        sess.expiresAt = new Date(now + SESSION_TTL_MS).toISOString()
        return {
          authType: 'session',
          sessionId: sess.id,
          user: { id: user.id, username: user.username, role: user.role || 'owner' },
        }
      }
    }
  }

  // 2. Check issued API tokens (lkt_...)
  if (Array.isArray(state.apiTokens)) {
    for (const tok of state.apiTokens) {
      if (tok.expiresAt && Date.parse(tok.expiresAt) <= now) {
        continue
      }
      if (tok.tokenHash === digest) {
        const user = state.users.find(u => u.id === tok.userId) || {
          id: tok.userId,
          username: tok.username,
          role: 'owner',
        }
        tok.lastUsedAt = nowIso
        return {
          authType: 'api_token',
          tokenId: tok.id,
          tokenName: tok.name,
          user: { id: user.id, username: user.username, role: user.role || 'owner' },
        }
      }
    }
  }

  return null
}

export function issueSessionForUser(state, user, label = '') {
  const rawToken = generateSessionToken()
  const now = Date.now()
  const nowIso = new Date(now).toISOString()
  const session = {
    id: `ses-${crypto.randomBytes(6).toString('hex')}`,
    userId: user.id,
    username: user.username,
    label: String(label || '').trim().slice(0, 40) || '默认设备',
    tokenPrefix: `${rawToken.slice(0, 10)}…`,
    tokenHash: hashToken(rawToken),
    createdAt: nowIso,
    lastUsedAt: nowIso,
    expiresAt: new Date(now + SESSION_TTL_MS).toISOString(),
  }
  state.sessions.push(session)
  // Keep at most 30 recent sessions per user to prevent unbounded growth
  const userSessions = state.sessions.filter(s => s.userId === user.id)
  if (userSessions.length > 30) {
    const oldestIds = new Set(userSessions.slice(0, userSessions.length - 30).map(s => s.id))
    state.sessions = state.sessions.filter(s => !oldestIds.has(s.id))
  }
  return { rawToken, session }
}

export function sanitizeApiTokens(state) {
  const now = Date.now()
  return (state.apiTokens || []).map(t => ({
    id: t.id,
    name: t.name,
    username: t.username,
    tokenPrefix: t.tokenPrefix,
    createdAt: t.createdAt,
    lastUsedAt: t.lastUsedAt || null,
    expiresAt: t.expiresAt || null,
    expired: Boolean(t.expiresAt && Date.parse(t.expiresAt) <= now),
  }))
}

export function sanitizeUsers(state) {
  return (state.users || []).map(u => ({
    id: u.id,
    username: u.username,
    role: u.role || 'owner',
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
  }))
}
