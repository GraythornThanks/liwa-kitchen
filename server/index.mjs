import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import {
  authenticateToken,
  createLoginRateLimiter,
  ensureDefaultAdmin,
  extractBearerToken,
  generateApiToken,
  hashPassword,
  hashToken,
  issueSessionForUser,
  sanitizeApiTokens,
  sanitizeUsers,
  verifyPassword,
} from './auth.mjs'

const PORT = Number(process.env.PORT || 3001)
const HOST = process.env.HOST || '0.0.0.0'
const DATA_FILE = path.resolve(process.env.DATA_FILE || '/data/kitchen-state.json')
const MAX_BODY_BYTES = 10 * 1024 * 1024 // 10 MB
const DEFAULT_ADMIN_USER = (process.env.ADMIN_USERNAME || 'admin').trim() || 'admin'
const DEFAULT_ADMIN_PASSWORD = (process.env.ADMIN_PASSWORD || '108155').trim() || '108155'

function generateInviteToken() {
  return `inv-${crypto.randomBytes(6).toString('hex')}`
}

export function createDefaultState() {
  const base = {
    version: 1,
    schemaVersion: 2,
    inviteToken: (process.env.INVITE_TOKEN || '').trim() || generateInviteToken(),
    users: [],
    sessions: [],
    apiTokens: [],
    tags: [],
    recipes: [],
    events: [],
    activeEventId: '',
    friendTaboos: [],
    pantryStaples: null,
    quickMiscItems: null,
    quickFridgePicks: null,
    aisleCategories: null,
    ingredientZoneMap: null,
    updatedAt: new Date().toISOString(),
  }
  ensureDefaultAdmin(base, DEFAULT_ADMIN_USER, DEFAULT_ADMIN_PASSWORD)
  return base
}

export function createKitchenStateManager(dataFile = DATA_FILE) {
  function saveState(state) {
    state.updatedAt = new Date().toISOString()
    fs.mkdirSync(path.dirname(dataFile), { recursive: true })
    const tmpFile = `${dataFile}.tmp.${process.pid}.${Date.now()}`
    fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf8')
    fs.renameSync(tmpFile, dataFile)
  }

  function loadState() {
    fs.mkdirSync(path.dirname(dataFile), { recursive: true })
    if (!fs.existsSync(dataFile)) {
      const fresh = createDefaultState()
      saveState(fresh)
      return fresh
    }

    const raw = JSON.parse(fs.readFileSync(dataFile, 'utf8'))
    const base = createDefaultState()
    const state = {
      ...base,
      ...raw,
      schemaVersion: 2,
      inviteToken: (process.env.INVITE_TOKEN || '').trim() || raw.inviteToken || base.inviteToken,
      users: Array.isArray(raw.users) ? raw.users : [],
      sessions: Array.isArray(raw.sessions) ? raw.sessions : [],
      apiTokens: Array.isArray(raw.apiTokens) ? raw.apiTokens : [],
      tags: Array.isArray(raw.tags) ? raw.tags : [],
      recipes: Array.isArray(raw.recipes) ? raw.recipes : [],
      events: Array.isArray(raw.events) ? raw.events : [],
      activeEventId: typeof raw.activeEventId === 'string' ? raw.activeEventId : '',
      friendTaboos: Array.isArray(raw.friendTaboos) ? raw.friendTaboos : [],
    }
    ensureDefaultAdmin(state, DEFAULT_ADMIN_USER, DEFAULT_ADMIN_PASSWORD)
    saveState(state)
    return state
  }

  const state = loadState()
  return { state, saveState }
}

export function createKitchenDispatcher({ state, saveState }) {
  const rateLimiter = createLoginRateLimiter()
  const downloadTickets = new Map()
  const DOWNLOAD_TICKET_TTL_MS = 5 * 60 * 1000 // 5 minutes

  function pruneDownloadTickets() {
    const now = Date.now()
    for (const [k, rec] of downloadTickets.entries()) {
      if (!rec || rec.expiresAt <= now) {
        downloadTickets.delete(k)
      }
    }
  }

  function verifyDownloadAccess({ authHeader = '', ticket = '' } = {}) {
    const rawToken = extractBearerToken(authHeader, '')
    if (rawToken) {
      const authCtx = authenticateToken(state, rawToken)
      if (authCtx) {
        return { ok: true, user: authCtx.user, via: authCtx.authType }
      }
    }
    pruneDownloadTickets()
    const cleanTicket = String(ticket || '').trim()
    if (cleanTicket && downloadTickets.has(cleanTicket)) {
      const rec = downloadTickets.get(cleanTicket)
      const userStillExists = state.users.some(u => u.id === rec.userId)
      if (rec && rec.expiresAt > Date.now() && userStillExists) {
        return {
          ok: true,
          user: { id: rec.userId, username: rec.username, role: 'owner' },
          via: 'download_ticket',
        }
      }
      downloadTickets.delete(cleanTicket)
    }
    return { ok: false }
  }

  function buildPullPayload(authCtx) {
    const payload = {
      ok: true,
      authenticated: true,
      role: 'owner',
      user: authCtx.user,
      authType: authCtx.authType,
      inviteToken: state.inviteToken,
      recipes: state.recipes,
      tags: state.tags,
      events: state.events,
      activeEventId: state.activeEventId,
      friendTaboos: state.friendTaboos,
      apiTokens: sanitizeApiTokens(state),
      users: sanitizeUsers(state),
    }
    if (Array.isArray(state.pantryStaples)) {
      payload.pantryStaples = state.pantryStaples
    }
    if (Array.isArray(state.quickMiscItems)) {
      payload.quickMiscItems = state.quickMiscItems
    }
    if (
      state.quickFridgePicks
      && typeof state.quickFridgePicks === 'object'
      && !Array.isArray(state.quickFridgePicks)
    ) {
      payload.quickFridgePicks = state.quickFridgePicks
    }
    if (Array.isArray(state.aisleCategories) && state.aisleCategories.length > 0) {
      payload.aisleCategories = state.aisleCategories
    }
    if (
      state.ingredientZoneMap
      && typeof state.ingredientZoneMap === 'object'
      && !Array.isArray(state.ingredientZoneMap)
    ) {
      payload.ingredientZoneMap = state.ingredientZoneMap
    }
    return payload
  }

  function unauthorizedResponse(message = '登录状态已失效，请重新登录') {
    return {
      statusCode: 401,
      payload: {
        ok: false,
        code: 'UNAUTHORIZED',
        authenticated: false,
        role: 'guest',
        message,
      },
    }
  }

  function dispatch(body, { authHeader = '', clientIp = '' } = {}) {
    const action = String(body.action || '')
    const rawToken = extractBearerToken(authHeader, body.authToken)
    const authCtx = authenticateToken(state, rawToken)

    switch (action) {
      case 'bootstrap': {
        if (authCtx) {
          saveState(state)
          return {
            statusCode: 200,
            payload: {
              ok: true,
              authenticated: true,
              role: 'owner',
              user: authCtx.user,
              authType: authCtx.authType,
              inviteToken: state.inviteToken,
              friendTaboos: state.friendTaboos,
            },
          }
        }
        return {
          statusCode: 200,
          payload: {
            ok: true,
            authenticated: false,
            role: 'guest',
          },
        }
      }

      case 'login': {
        const rate = rateLimiter.check(clientIp)
        if (!rate.allowed) {
          return {
            statusCode: 429,
            payload: {
              ok: false,
              message: `登录尝试过于频繁，请 ${rate.retrySeconds} 秒后再试`,
            },
          }
        }

        // Mode A: Login directly with an issued API Token (lkt_...)
        const tokenLoginInput = String(body.accessToken || '').trim()
        if (tokenLoginInput) {
          const verified = authenticateToken(state, tokenLoginInput)
          if (!verified) {
            rateLimiter.recordFailure(clientIp)
            return {
              statusCode: 401,
              payload: { ok: false, message: '访问令牌无效或已过期' },
            }
          }
          rateLimiter.reset(clientIp)
          saveState(state)
          return {
            statusCode: 200,
            payload: {
              ...buildPullPayload(verified),
              token: tokenLoginInput,
            },
          }
        }

        // Mode B: Standard Username + Password login
        const username = String(body.username || '').trim()
        const password = String(body.password || '')
        if (!username || !password) {
          return {
            statusCode: 400,
            payload: { ok: false, message: '请输入账号和密码' },
          }
        }

        const matchedUser = state.users.find(
          u => u.username.toLowerCase() === username.toLowerCase(),
        )
        if (
          !matchedUser
          || !verifyPassword(password, matchedUser.passwordSalt, matchedUser.passwordHash)
        ) {
          rateLimiter.recordFailure(clientIp)
          return {
            statusCode: 401,
            payload: { ok: false, message: '账号或密码不正确' },
          }
        }

        rateLimiter.reset(clientIp)
        const { rawToken: sessionToken, session } = issueSessionForUser(
          state,
          matchedUser,
          body.deviceLabel || '',
        )
        saveState(state)

        const nextAuthCtx = {
          authType: 'session',
          sessionId: session.id,
          user: {
            id: matchedUser.id,
            username: matchedUser.username,
            role: matchedUser.role || 'owner',
          },
        }
        return {
          statusCode: 200,
          payload: {
            ...buildPullPayload(nextAuthCtx),
            token: sessionToken,
            expiresAt: session.expiresAt,
          },
        }
      }

      case 'logout': {
        if (rawToken) {
          const digest = hashToken(rawToken)
          const before = state.sessions.length
          state.sessions = state.sessions.filter(s => s.tokenHash !== digest)
          if (state.sessions.length !== before) {
            saveState(state)
          }
        }
        if (authCtx?.user?.id) {
          for (const [k, rec] of downloadTickets.entries()) {
            if (rec.userId === authCtx.user.id) {
              downloadTickets.delete(k)
            }
          }
        }
        return {
          statusCode: 200,
          payload: { ok: true, authenticated: false, role: 'guest' },
        }
      }

      // Public friend invite endpoints (ONLY exempt flow, gated by inviteToken!)
      case 'enterEventInvite': {
        const token = String(body.inviteToken || '').trim()
        if (!token || token !== state.inviteToken) {
          return {
            statusCode: 200,
            payload: {
              ok: false,
              message: '该聚餐邀约链接已失效，请联系主理人获取最新链接',
            },
          }
        }
        const reqEventId = String(body.eventId || '').trim()
        const event = reqEventId
          ? state.events.find(e => e.id === reqEventId) || null
          : state.events.find(e => e.id === state.activeEventId) || state.events[0] || null
        if (reqEventId && !event) {
          return {
            statusCode: 200,
            payload: { ok: false, message: '未找到对应的聚餐场次' },
          }
        }
        return {
          statusCode: 200,
          payload: {
            ok: true,
            role: authCtx ? 'owner' : 'friend',
            inviteToken: state.inviteToken,
            event,
            events: state.events,
            recipes: state.recipes.filter(r => !r.isDraft),
            tags: state.tags,
            friendTaboos: state.friendTaboos,
          },
        }
      }

      case 'friendMutateOrder': {
        const token = String(body.inviteToken || '').trim()
        if (!token || token !== state.inviteToken) {
          return {
            statusCode: 200,
            payload: { ok: false, message: '邀约口令已失效，请向主理人获取最新链接' },
          }
        }
        const eventId = String(body.eventId || '').trim()
        const event = state.events.find(e => e.id === eventId)
        if (!event) {
          return {
            statusCode: 200,
            payload: { ok: false, message: '未找到对应的聚餐场次' },
          }
        }
        const op = String(body.op || '')

        if (op === 'addTaboo') {
          const rule = String(body.tabooRule || '').trim().slice(0, 60)
          if (rule && !state.friendTaboos.includes(rule)) {
            state.friendTaboos.push(rule)
            saveState(state)
          }
          return {
            statusCode: 200,
            payload: { ok: true, event, friendTaboos: state.friendTaboos },
          }
        }

        if (event.status !== 'open') {
          return {
            statusCode: 200,
            payload: { ok: false, message: '主理人已截单，暂不可修改菜单', event },
          }
        }

        if (!Array.isArray(event.orderedDishes)) {
          event.orderedDishes = []
        }
        const recipeId = String(body.recipeId || '').trim()
        const diner = String(body.orderedBy || '好友').trim() || '好友'

        if (op === 'orderOrSecond' && recipeId) {
          const idx = event.orderedDishes.findIndex(d => d.recipeId === recipeId)
          if (idx < 0) {
            event.orderedDishes.push({
              recipeId,
              portions: Number(body.portions) > 0 ? Number(body.portions) : 1,
              orderedBy: diner,
              ...(typeof body.note === 'string' && body.note.trim()
                ? { note: body.note.trim() }
                : {}),
            })
          } else {
            const existing = event.orderedDishes[idx]
            const names = String(existing.orderedBy || '')
              .split('、')
              .map(s => s.trim())
              .filter(Boolean)
            if (names.includes(diner)) {
              const remaining = names.filter(n => n !== diner)
              if (remaining.length === 0) {
                event.orderedDishes.splice(idx, 1)
              } else {
                existing.orderedBy = remaining.join('、')
              }
            } else {
              existing.orderedBy = [...names, diner].join('、')
            }
          }
          saveState(state)
          return { statusCode: 200, payload: { ok: true, event } }
        }

        if (op === 'updateNote' && recipeId) {
          const dish = event.orderedDishes.find(d => d.recipeId === recipeId)
          if (dish) {
            if (typeof body.note === 'string') dish.note = body.note.trim() || undefined
            if (typeof body.portions === 'number' && body.portions > 0) dish.portions = body.portions
            saveState(state)
          }
          return { statusCode: 200, payload: { ok: true, event } }
        }

        if (op === 'removeDish' && recipeId) {
          event.orderedDishes = event.orderedDishes.filter(d => d.recipeId !== recipeId)
          saveState(state)
          return { statusCode: 200, payload: { ok: true, event } }
        }

        return { statusCode: 400, payload: { ok: false, message: `不支持的操作: ${op}` } }
      }

      default:
        break
    }

    // =========================================================================
    // Everything below STRICTLY requires a valid authenticated account token!
    // =========================================================================
    if (!authCtx) {
      return unauthorizedResponse('请先登录账号')
    }

    switch (action) {
      case 'pullAll': {
        saveState(state)
        return { statusCode: 200, payload: buildPullPayload(authCtx) }
      }

      case 'changePassword': {
        const currentPassword = String(body.currentPassword || '')
        const newPassword = String(body.newPasscode || body.newPassword || '').trim()
        if (!currentPassword) {
          return { statusCode: 400, payload: { ok: false, message: '请输入当前密码' } }
        }
        if (newPassword.length < 4) {
          return { statusCode: 400, payload: { ok: false, message: '新密码至少需要 4 位字符' } }
        }
        const userRecord = state.users.find(u => u.id === authCtx.user.id)
        if (
          !userRecord
          || !verifyPassword(currentPassword, userRecord.passwordSalt, userRecord.passwordHash)
        ) {
          return { statusCode: 400, payload: { ok: false, message: '当前密码不正确' } }
        }
        const { salt, hash } = hashPassword(newPassword)
        userRecord.passwordSalt = salt
        userRecord.passwordHash = hash
        userRecord.updatedAt = new Date().toISOString()
        // Revoke other login sessions for this user, keeping current session active
        if (authCtx.sessionId) {
          state.sessions = state.sessions.filter(
            s => s.userId !== userRecord.id || s.id === authCtx.sessionId,
          )
        }
        saveState(state)
        return { statusCode: 200, payload: { ok: true } }
      }

      case 'createUser': {
        const username = String(body.username || '').trim()
        const password = String(body.password || '').trim()
        if (!username || username.length < 2 || username.length > 32) {
          return { statusCode: 400, payload: { ok: false, message: '账号名需为 2–32 个字符' } }
        }
        if (password.length < 4) {
          return { statusCode: 400, payload: { ok: false, message: '密码至少需要 4 位字符' } }
        }
        const exists = state.users.some(u => u.username.toLowerCase() === username.toLowerCase())
        if (exists) {
          return { statusCode: 400, payload: { ok: false, message: '该账号名已存在' } }
        }
        const { salt, hash } = hashPassword(password)
        const now = new Date().toISOString()
        state.users.push({
          id: `usr-${crypto.randomBytes(5).toString('hex')}`,
          username,
          role: 'owner',
          passwordSalt: salt,
          passwordHash: hash,
          createdAt: now,
          updatedAt: now,
        })
        saveState(state)
        return { statusCode: 200, payload: { ok: true, users: sanitizeUsers(state) } }
      }

      case 'deleteUser': {
        const targetId = String(body.userId || '').trim()
        if (!targetId) {
          return { statusCode: 400, payload: { ok: false, message: '缺少账号 ID' } }
        }
        if (targetId === authCtx.user.id) {
          return { statusCode: 400, payload: { ok: false, message: '不能删除当前正在登录的账号' } }
        }
        if (state.users.length <= 1) {
          return { statusCode: 400, payload: { ok: false, message: '至少需要保留一个账号' } }
        }
        state.users = state.users.filter(u => u.id !== targetId)
        state.sessions = state.sessions.filter(s => s.userId !== targetId)
        state.apiTokens = state.apiTokens.filter(t => t.userId !== targetId)
        saveState(state)
        return { statusCode: 200, payload: { ok: true, users: sanitizeUsers(state) } }
      }

      case 'listUsers': {
        return { statusCode: 200, payload: { ok: true, users: sanitizeUsers(state) } }
      }

      case 'createApiToken': {
        const name = String(body.name || '').trim().slice(0, 40)
        if (!name) {
          return { statusCode: 400, payload: { ok: false, message: '请填写令牌用途名称' } }
        }
        const expiresInDays = Number(body.expiresInDays || 0)
        const now = Date.now()
        const nowIso = new Date(now).toISOString()
        const expiresAt =
          expiresInDays > 0
            ? new Date(now + expiresInDays * 24 * 60 * 60 * 1000).toISOString()
            : null

        const rawApiToken = generateApiToken()
        const record = {
          id: `tok-${crypto.randomBytes(6).toString('hex')}`,
          userId: authCtx.user.id,
          username: authCtx.user.username,
          name,
          tokenPrefix: `${rawApiToken.slice(0, 10)}…${rawApiToken.slice(-4)}`,
          tokenHash: hashToken(rawApiToken),
          createdAt: nowIso,
          lastUsedAt: null,
          expiresAt,
        }
        state.apiTokens.unshift(record)
        saveState(state)
        return {
          statusCode: 200,
          payload: {
            ok: true,
            rawToken: rawApiToken,
            tokenInfo: {
              id: record.id,
              name: record.name,
              username: record.username,
              tokenPrefix: record.tokenPrefix,
              createdAt: record.createdAt,
              lastUsedAt: null,
              expiresAt: record.expiresAt,
              expired: false,
            },
            apiTokens: sanitizeApiTokens(state),
          },
        }
      }

      case 'listApiTokens': {
        return {
          statusCode: 200,
          payload: { ok: true, apiTokens: sanitizeApiTokens(state) },
        }
      }

      case 'revokeApiToken': {
        const tokenId = String(body.tokenId || '').trim()
        if (!tokenId) {
          return { statusCode: 400, payload: { ok: false, message: '缺少令牌 ID' } }
        }
        state.apiTokens = state.apiTokens.filter(t => t.id !== tokenId)
        saveState(state)
        return {
          statusCode: 200,
          payload: { ok: true, apiTokens: sanitizeApiTokens(state) },
        }
      }

      case 'issueDownloadTicket': {
        pruneDownloadTickets()
        const ticket = `dl_${crypto.randomBytes(20).toString('hex')}`
        const expiresAt = Date.now() + DOWNLOAD_TICKET_TTL_MS
        downloadTickets.set(ticket, {
          userId: authCtx.user.id,
          username: authCtx.user.username,
          expiresAt,
        })
        return {
          statusCode: 200,
          payload: {
            ok: true,
            ticket,
            expiresAt: new Date(expiresAt).toISOString(),
            expiresInSeconds: Math.floor(DOWNLOAD_TICKET_TTL_MS / 1000),
          },
        }
      }

      case 'rotateInviteToken': {
        state.inviteToken = generateInviteToken()
        saveState(state)
        return { statusCode: 200, payload: { ok: true, inviteToken: state.inviteToken } }
      }

      case 'upsertRecipe': {
        const recipe = body.recipe
        if (!recipe || typeof recipe !== 'object' || !recipe.id) {
          return { statusCode: 400, payload: { ok: false, message: '无效的菜谱数据' } }
        }
        const idx = state.recipes.findIndex(r => r.id === recipe.id)
        if (idx >= 0) {
          state.recipes[idx] = recipe
        } else {
          state.recipes.unshift(recipe)
        }
        saveState(state)
        return { statusCode: 200, payload: { ok: true } }
      }

      case 'deleteRecipe': {
        const recipeId = String(body.recipeId || '')
        state.recipes = state.recipes.filter(r => r.id !== recipeId)
        saveState(state)
        return { statusCode: 200, payload: { ok: true } }
      }

      case 'pushRecipes': {
        if (!Array.isArray(body.recipes)) {
          return { statusCode: 400, payload: { ok: false, message: '菜谱列表格式错误' } }
        }
        if (body.mode === 'append') {
          const byId = new Map(state.recipes.map(r => [r.id, r]))
          for (const r of body.recipes) {
            if (r && typeof r === 'object' && r.id) {
              byId.set(r.id, r)
            }
          }
          state.recipes = Array.from(byId.values())
        } else {
          state.recipes = body.recipes
        }
        saveState(state)
        return { statusCode: 200, payload: { ok: true, count: state.recipes.length } }
      }

      case 'pushEvents': {
        if (Array.isArray(body.events)) {
          state.events = body.events
        }
        if (typeof body.activeEventId === 'string') {
          state.activeEventId = body.activeEventId
        }
        saveState(state)
        return { statusCode: 200, payload: { ok: true } }
      }

      case 'pushSpaceMeta': {
        if (Array.isArray(body.tags)) state.tags = body.tags
        if (Array.isArray(body.friendTaboos)) state.friendTaboos = body.friendTaboos
        if (Array.isArray(body.pantryStaples)) state.pantryStaples = body.pantryStaples
        if (Array.isArray(body.quickMiscItems)) state.quickMiscItems = body.quickMiscItems
        if (
          body.quickFridgePicks
          && typeof body.quickFridgePicks === 'object'
          && !Array.isArray(body.quickFridgePicks)
        ) {
          state.quickFridgePicks = body.quickFridgePicks
        }
        if (Array.isArray(body.aisleCategories)) state.aisleCategories = body.aisleCategories
        if (
          body.ingredientZoneMap
          && typeof body.ingredientZoneMap === 'object'
          && !Array.isArray(body.ingredientZoneMap)
        ) {
          state.ingredientZoneMap = body.ingredientZoneMap
        }
        saveState(state)
        return { statusCode: 200, payload: { ok: true } }
      }

      default:
        return { statusCode: 400, payload: { ok: false, message: `未知操作: ${action}` } }
    }
  }

  return { dispatch, verifyDownloadAccess }
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-client-uid',
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload)
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...CORS_HEADERS,
  })
  res.end(body)
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let total = 0
    req.on('data', (chunk) => {
      total += chunk.length
      if (total > MAX_BODY_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8')
        resolve(text ? JSON.parse(text) : {})
      } catch {
        reject(new Error('INVALID_JSON'))
      }
    })
    req.on('error', reject)
  })
}

function extractTicketFromUri(uriStr) {
  if (!uriStr || typeof uriStr !== 'string') return ''
  const qIdx = uriStr.indexOf('?')
  if (qIdx < 0) return ''
  try {
    const params = new URLSearchParams(uriStr.slice(qIdx + 1))
    return (params.get('ticket') || '').trim()
  } catch {
    return ''
  }
}

export function createHttpServer(manager = createKitchenStateManager(DATA_FILE)) {
  const { state } = manager
  const { dispatch, verifyDownloadAccess } = createKitchenDispatcher(manager)

  return http.createServer(async (req, res) => {
    const rawReqUrl = req.url || ''
    const url = rawReqUrl.split('?')[0]

    if (req.method === 'OPTIONS') {
      res.writeHead(204, CORS_HEADERS)
      res.end()
      return
    }

    if (
      (req.method === 'GET' || req.method === 'HEAD')
      && (url === '/auth/verify-download' || url === '/api/auth/verify-download')
    ) {
      const authHeader =
        typeof req.headers.authorization === 'string' ? req.headers.authorization : ''
      const originalUri =
        typeof req.headers['x-original-uri'] === 'string' ? req.headers['x-original-uri'] : ''
      const ticket = extractTicketFromUri(rawReqUrl) || extractTicketFromUri(originalUri)
      const check = verifyDownloadAccess({ authHeader, ticket })
      if (check.ok) {
        sendJson(res, 200, { ok: true, username: check.user.username, via: check.via })
      } else {
        sendJson(res, 401, {
          ok: false,
          code: 'UNAUTHORIZED',
          message: '请先登录账号后再下载客户端安装包',
        })
      }
      return
    }

    if (req.method === 'GET' && (url === '/health' || url === '/api/health')) {
      sendJson(res, 200, {
        ok: true,
        authEnabled: true,
        usersCount: state.users.length,
        recipesCount: state.recipes.length,
        tagsCount: state.tags.length,
        eventsCount: state.events.length,
        friendTaboosCount: state.friendTaboos.length,
      })
      return
    }

    if (req.method === 'POST' && (url === '/kitchen-sync' || url === '/api/kitchen-sync')) {
      try {
        const body = await readJsonBody(req)
        const authHeader =
          typeof req.headers.authorization === 'string' ? req.headers.authorization : ''
        const forwardedIp =
          typeof req.headers['x-real-ip'] === 'string'
            ? req.headers['x-real-ip']
            : typeof req.headers['x-forwarded-for'] === 'string'
              ? req.headers['x-forwarded-for'].split(',')[0].trim()
              : req.socket?.remoteAddress || ''
        const { statusCode, payload } = dispatch(body, {
          authHeader,
          clientIp: forwardedIp,
        })
        sendJson(res, statusCode, payload)
      } catch (err) {
        if (err && err.message === 'PAYLOAD_TOO_LARGE') {
          sendJson(res, 413, { ok: false, message: '请求体过大' })
          return
        }
        sendJson(res, 400, { ok: false, message: '请求 JSON 格式错误' })
      }
      return
    }

    sendJson(res, 404, { ok: false, message: 'Not Found' })
  })
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)

if (isMainModule) {
  const manager = createKitchenStateManager(DATA_FILE)
  const server = createHttpServer(manager)
  server.listen(PORT, HOST, () => {
    console.log(
      `[liwa-kitchen-api] listening on http://${HOST}:${PORT} | data=${DATA_FILE} | users=${manager.state.users.length} | recipes=${manager.state.recipes.length}`,
    )
  })
}
