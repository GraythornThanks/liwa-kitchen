import {
  AISLE_ORDER,
  DEFAULT_PANTRY_STAPLES,
  inferDefaultStorageZone,
  QUICK_FRIDGE_PICKS,
  QUICK_SHOPPING_MISC,
} from '@/core/dict/ingredients'
import { legacyIngredientsToBowls } from '@/core/parser'
import { INITIAL_RECIPE_TAGS } from '@/core/seed/demoRecipes'
import type {
  AccountUser,
  ApiTokenRecord,
  FridgeItem,
  MealEvent,
  Recipe,
  ShoppingItem,
  StorageZone,
  UserRole,
} from '@/types/domain'

function resolveApiBaseUrl(): string {
  const explicit = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || '').trim()
  if (explicit) return explicit.replace(/\/+$/, '')

  const legacy = ((import.meta.env.VITE_CLOUDBASE_HTTP_URL as string | undefined) || '').trim()
  if (legacy && /\/api\/kitchen-sync\/?$/i.test(legacy)) {
    return legacy.replace(/\/kitchen-sync\/?$/i, '')
  }

  return '/api'
}

export const STORAGE_KEYS = {
  RECIPES: 'liwa_recipes_v1',
  TAGS: 'liwa_tags_v1',
  FRIDGE: 'liwa_fridge_v1',
  SHOPPING: 'liwa_shopping_v1',
  EVENTS: 'liwa_events_v1',
  ACTIVE_EVENT_ID: 'liwa_active_event_id_v1',
  TABOOS: 'liwa_taboos_v1',
  PANTRY_STAPLES: 'liwa_pantry_staples_v1',
  QUICK_MISC: 'liwa_quick_misc_v1',
  QUICK_FRIDGE: 'liwa_quick_fridge_v1',
  AISLES: 'liwa_aisles_v1',
  INGREDIENT_ZONES: 'liwa_ingredient_zones_v1',
  INVITE_TOKEN: 'liwa_invite_token_v1',
  AUTH_TOKEN: 'liwa_auth_token_v1',
  AUTH_USER: 'liwa_auth_user_v1',
  AUTH_TYPE: 'liwa_auth_type_v1',
  CLIENT_UID: 'liwa_client_uid_v1',
  DINER_NICKNAME: 'liwa_diner_nickname_v1',
  ROLE: 'liwa_user_role_v1',
} as const

const memoryFallback = new Map<string, string>()

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw =
      typeof localStorage !== 'undefined'
        ? localStorage.getItem(key)
        : memoryFallback.get(key) ?? null
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function writeLocal<T>(key: string, value: T): void {
  const serialized = JSON.stringify(value)
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, serialized)
    } else {
      memoryFallback.set(key, serialized)
    }
  } catch {
    memoryFallback.set(key, serialized)
  }
}

function removeLocal(key: string): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(key)
    }
    memoryFallback.delete(key)
  } catch {
    memoryFallback.delete(key)
  }
}

function ensureRecipeCompat(raw: Recipe & { coverEmoji?: string }): Recipe {
  const { coverEmoji: _deprecated, condiments, ...rest } = raw
  let batches =
    Array.isArray(rest.ingredientBowls) && rest.ingredientBowls.length > 0
      ? [...rest.ingredientBowls]
      : legacyIngredientsToBowls(rest.ingredients || [])

  if (Array.isArray(condiments) && condiments.length > 0) {
    batches = [
      ...batches,
      { id: `batch-cond-${rest.id}`, name: '调料', items: [...condiments] },
    ]
  }

  return {
    ...rest,
    ingredientBowls: batches,
  }
}

export interface InviteLandingPayload {
  ok: boolean
  message?: string
  role?: UserRole
  inviteToken?: string
  event?: MealEvent | null
  events?: MealEvent[]
  recipes?: Recipe[]
  tags?: string[]
  friendTaboos?: string[]
}

export interface FriendOrderMutateParams {
  eventId: string
  inviteToken: string
  op: 'orderOrSecond' | 'updateNote' | 'removeDish' | 'addTaboo'
  recipeId?: string
  orderedBy?: string
  note?: string
  portions?: number
  tabooRule?: string
}

export interface CloudSyncStatusListener {
  (errMessage: string): void
}

export interface UnauthorizedListener {
  (): void
}

export interface SessionResolution {
  authenticated: boolean
  role: UserRole
  user: AccountUser | null
  authType: 'session' | 'api_token' | null
}

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

interface RequestOptions {
  isPublic?: boolean
  suppressErrorToast?: boolean
  queued?: boolean
}

class CloudKitchenRepository {
  private apiBaseUrl = resolveApiBaseUrl()
  private inflightSessionPromise: Promise<SessionResolution> | null = null
  private cloudWriteQueue: Promise<unknown> = Promise.resolve()
  private errorListeners = new Set<CloudSyncStatusListener>()
  private unauthorizedListeners = new Set<UnauthorizedListener>()

  get isCloudConnected(): boolean {
    return Boolean(this.apiBaseUrl)
  }

  onError(listener: CloudSyncStatusListener): () => void {
    this.errorListeners.add(listener)
    return () => this.errorListeners.delete(listener)
  }

  onUnauthorized(listener: UnauthorizedListener): () => void {
    this.unauthorizedListeners.add(listener)
    return () => this.unauthorizedListeners.delete(listener)
  }

  private emitError(message: string): void {
    for (const fn of this.errorListeners) {
      fn(message)
    }
  }

  private emitUnauthorized(): void {
    for (const fn of this.unauthorizedListeners) {
      fn()
    }
  }

  getClientUid(): string {
    const existing = readLocal<string>(STORAGE_KEYS.CLIENT_UID, '')
    if (existing) return existing
    const uid = `uid-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
    writeLocal(STORAGE_KEYS.CLIENT_UID, uid)
    return uid
  }

  getAuthToken(): string {
    return readLocal<string>(STORAGE_KEYS.AUTH_TOKEN, '')
  }

  getCachedUser(): AccountUser | null {
    return readLocal<AccountUser | null>(STORAGE_KEYS.AUTH_USER, null)
  }

  getCachedAuthType(): 'session' | 'api_token' | null {
    return readLocal<'session' | 'api_token' | null>(STORAGE_KEYS.AUTH_TYPE, null)
  }

  hasCachedSession(): boolean {
    return Boolean(this.getAuthToken() && this.getCachedUser())
  }

  clearAuthSession(): void {
    removeLocal(STORAGE_KEYS.AUTH_TOKEN)
    removeLocal(STORAGE_KEYS.AUTH_USER)
    removeLocal(STORAGE_KEYS.AUTH_TYPE)
    writeLocal(STORAGE_KEYS.ROLE, 'guest')
  }

  private persistAuthSession(
    token: string,
    user: AccountUser,
    authType: 'session' | 'api_token' = 'session',
  ): void {
    writeLocal(STORAGE_KEYS.AUTH_TOKEN, token)
    writeLocal(STORAGE_KEYS.AUTH_USER, user)
    writeLocal(STORAGE_KEYS.AUTH_TYPE, authType)
    writeLocal(STORAGE_KEYS.ROLE, 'owner')
  }

  private hydrateSnapshotFromPayload(cloud: Record<string, unknown>): void {
    if (typeof cloud.inviteToken === 'string' && cloud.inviteToken) {
      writeLocal(STORAGE_KEYS.INVITE_TOKEN, cloud.inviteToken)
    }
    if (Array.isArray(cloud.pantryStaples)) {
      writeLocal(STORAGE_KEYS.PANTRY_STAPLES, cloud.pantryStaples)
    }
    if (Array.isArray(cloud.quickMiscItems)) {
      writeLocal(STORAGE_KEYS.QUICK_MISC, cloud.quickMiscItems)
    }
    if (
      cloud.quickFridgePicks
      && typeof cloud.quickFridgePicks === 'object'
      && !Array.isArray(cloud.quickFridgePicks)
    ) {
      writeLocal(STORAGE_KEYS.QUICK_FRIDGE, cloud.quickFridgePicks)
    }
    if (Array.isArray(cloud.aisleCategories) && cloud.aisleCategories.length > 0) {
      writeLocal(STORAGE_KEYS.AISLES, cloud.aisleCategories)
    }
    if (
      cloud.ingredientZoneMap
      && typeof cloud.ingredientZoneMap === 'object'
      && !Array.isArray(cloud.ingredientZoneMap)
    ) {
      writeLocal(STORAGE_KEYS.INGREDIENT_ZONES, cloud.ingredientZoneMap)
    }
    if (Array.isArray(cloud.tags)) {
      writeLocal(STORAGE_KEYS.TAGS, cloud.tags)
    }
    if (Array.isArray(cloud.friendTaboos)) {
      writeLocal(STORAGE_KEYS.TABOOS, cloud.friendTaboos)
    }
    if (Array.isArray(cloud.fridgeItems)) {
      const normalizedFridge = (cloud.fridgeItems as FridgeItem[]).map(item => ({
        ...item,
        zone: item.zone || inferDefaultStorageZone(item.standardName, item.category),
      }))
      writeLocal(STORAGE_KEYS.FRIDGE, normalizedFridge)
    }
    if (Array.isArray(cloud.shoppingItems)) {
      writeLocal(STORAGE_KEYS.SHOPPING, cloud.shoppingItems)
    }
    if (Array.isArray(cloud.events)) {
      writeLocal(STORAGE_KEYS.EVENTS, cloud.events)
    }
    if (typeof cloud.activeEventId === 'string') {
      writeLocal(STORAGE_KEYS.ACTIVE_EVENT_ID, cloud.activeEventId)
    }
    if (Array.isArray(cloud.recipes)) {
      const normalized = (cloud.recipes as Recipe[]).map(r => ensureRecipeCompat(r))
      writeLocal(STORAGE_KEYS.RECIPES, normalized)
    }
  }

  private async requestJson(
    method: HttpMethod,
    path: string,
    body?: unknown,
    options: RequestOptions = {},
  ): Promise<Record<string, unknown> | null> {
    if (!this.apiBaseUrl) return null
    const exec = () => this.executeHttpRequest(method, path, body, options)
    if (options.queued) {
      const queued = this.cloudWriteQueue.then(exec, exec)
      this.cloudWriteQueue = queued.catch(() => null)
      return queued
    }
    return exec()
  }

  private async executeHttpRequest(
    method: HttpMethod,
    path: string,
    body: unknown,
    options: RequestOptions,
  ): Promise<Record<string, unknown> | null> {
    if (typeof fetch === 'undefined') return null
    const clientUid = this.getClientUid()
    const authToken = this.getAuthToken()
    const normalizedPath = path.startsWith('/') ? path : `/${path}`
    const url = `${this.apiBaseUrl}${normalizedPath}`

    const headers: Record<string, string> = {
      'x-client-uid': clientUid,
    }
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json'
    }
    if (authToken) {
      headers.Authorization = `Bearer ${authToken}`
    }

    try {
      const res = await fetch(url, {
        method,
        headers,
        cache: 'no-store',
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      })

      let parsed: Record<string, unknown> | null = null
      try {
        parsed = (await res.json()) as Record<string, unknown>
      } catch {
        parsed = null
      }

      if (
        (res.status === 401 || parsed?.code === 'UNAUTHORIZED')
        && !options.isPublic
      ) {
        this.clearAuthSession()
        this.emitUnauthorized()
        return parsed
      }

      if (!res.ok && !parsed) {
        return null
      }

      if (parsed?.ok === false && typeof parsed.message === 'string' && !options.suppressErrorToast) {
        this.emitError(parsed.message)
      }
      return parsed
    } catch {
      return null
    }
  }

  async resolveSession(): Promise<SessionResolution> {
    const token = this.getAuthToken()
    if (!token) {
      this.clearAuthSession()
      return { authenticated: false, role: 'guest', user: null, authType: null }
    }

    if (this.inflightSessionPromise) {
      return this.inflightSessionPromise
    }

    const req = (async (): Promise<SessionResolution> => {
      const res = await this.requestJson('GET', '/auth/session', undefined, { isPublic: true })
      if (!res) {
        const cachedUser = this.getCachedUser()
        if (cachedUser) {
          return {
            authenticated: true,
            role: 'owner',
            user: cachedUser,
            authType: this.getCachedAuthType() || 'session',
          }
        }
        return { authenticated: false, role: 'guest', user: null, authType: null }
      }

      if (res.ok && res.authenticated === true && res.user && typeof res.user === 'object') {
        const user = res.user as AccountUser
        const authType = res.authType === 'api_token' ? 'api_token' : 'session'
        this.persistAuthSession(token, user, authType)
        if (typeof res.inviteToken === 'string' && res.inviteToken) {
          writeLocal(STORAGE_KEYS.INVITE_TOKEN, res.inviteToken)
        }
        if (Array.isArray(res.friendTaboos)) {
          writeLocal(STORAGE_KEYS.TABOOS, res.friendTaboos)
        }
        return { authenticated: true, role: 'owner', user, authType }
      }

      this.clearAuthSession()
      return { authenticated: false, role: 'guest', user: null, authType: null }
    })()

    this.inflightSessionPromise = req
    req.finally(() => {
      this.inflightSessionPromise = null
    })
    return req
  }

  getCachedRole(): UserRole {
    return this.hasCachedSession() ? 'owner' : 'guest'
  }

  saveUserRole(role: UserRole): void {
    writeLocal(STORAGE_KEYS.ROLE, role)
  }

  async loginWithPassword(
    username: string,
    password: string,
    deviceLabel?: string,
  ): Promise<{
    ok: boolean
    message?: string
    user?: AccountUser
    authType?: 'session' | 'api_token'
    apiTokens?: ApiTokenRecord[]
    users?: AccountUser[]
  }> {
    const cleanUser = username.trim()
    if (!cleanUser || !password) {
      return { ok: false, message: '请输入账号和密码' }
    }
    const res = await this.requestJson(
      'POST',
      '/auth/login',
      {
        username: cleanUser,
        password,
        deviceLabel:
          deviceLabel
          || (typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 40) : 'Web'),
      },
      { isPublic: true, suppressErrorToast: true },
    )
    if (!res) {
      return { ok: false, message: '网络异常，暂无法连接服务器验证账号' }
    }
    if (!res.ok || typeof res.token !== 'string' || !res.user) {
      return { ok: false, message: String(res.message || '账号或密码不正确') }
    }
    const user = res.user as AccountUser
    this.persistAuthSession(res.token, user, 'session')
    this.hydrateSnapshotFromPayload(res)
    return {
      ok: true,
      user,
      authType: 'session',
      apiTokens: Array.isArray(res.apiTokens) ? (res.apiTokens as ApiTokenRecord[]) : [],
      users: Array.isArray(res.users) ? (res.users as AccountUser[]) : [],
    }
  }

  async loginWithToken(accessToken: string): Promise<{
    ok: boolean
    message?: string
    user?: AccountUser
    authType?: 'session' | 'api_token'
    apiTokens?: ApiTokenRecord[]
    users?: AccountUser[]
  }> {
    const cleanToken = accessToken.trim()
    if (!cleanToken) {
      return { ok: false, message: '请输入访问令牌' }
    }
    const res = await this.requestJson(
      'POST',
      '/auth/login',
      { accessToken: cleanToken },
      { isPublic: true, suppressErrorToast: true },
    )
    if (!res) {
      return { ok: false, message: '网络异常，暂无法连接服务器验证令牌' }
    }
    if (!res.ok || typeof res.token !== 'string' || !res.user) {
      return { ok: false, message: String(res.message || '访问令牌无效或已过期') }
    }
    const user = res.user as AccountUser
    const authType = res.authType === 'api_token' ? 'api_token' : 'session'
    this.persistAuthSession(res.token, user, authType)
    this.hydrateSnapshotFromPayload(res)
    return {
      ok: true,
      user,
      authType,
      apiTokens: Array.isArray(res.apiTokens) ? (res.apiTokens as ApiTokenRecord[]) : [],
      users: Array.isArray(res.users) ? (res.users as AccountUser[]) : [],
    }
  }

  async logout(): Promise<void> {
    if (this.getAuthToken()) {
      await this.requestJson('POST', '/auth/logout', undefined, { isPublic: true })
    }
    this.clearAuthSession()
  }

  async changePassword(
    currentPassword: string,
    newPassword: string,
  ): Promise<{ ok: boolean; message?: string }> {
    if (!currentPassword) return { ok: false, message: '请输入当前密码' }
    if (newPassword.trim().length < 4) return { ok: false, message: '新密码至少需要 4 位字符' }
    const res = await this.requestJson('PUT', '/auth/password', {
      currentPassword,
      newPassword: newPassword.trim(),
    })
    if (!res) return { ok: false, message: '服务器暂不可达，请稍后再试' }
    if (!res.ok) return { ok: false, message: String(res.message || '修改密码失败') }
    return { ok: true }
  }

  async listApiTokens(): Promise<ApiTokenRecord[]> {
    const res = await this.requestJson('GET', '/auth/tokens')
    if (res?.ok && Array.isArray(res.apiTokens)) {
      return res.apiTokens as ApiTokenRecord[]
    }
    return []
  }

  async createApiToken(
    name: string,
    expiresInDays = 0,
  ): Promise<{
    ok: boolean
    message?: string
    rawToken?: string
    apiTokens?: ApiTokenRecord[]
  }> {
    const clean = name.trim()
    if (!clean) return { ok: false, message: '请填写令牌用途名称' }
    const res = await this.requestJson('POST', '/auth/tokens', {
      name: clean,
      expiresInDays,
    })
    if (!res) return { ok: false, message: '服务器暂不可达，请稍后再试' }
    if (!res.ok || typeof res.rawToken !== 'string') {
      return { ok: false, message: String(res.message || '创建令牌失败') }
    }
    return {
      ok: true,
      rawToken: res.rawToken,
      apiTokens: Array.isArray(res.apiTokens) ? (res.apiTokens as ApiTokenRecord[]) : undefined,
    }
  }

  async revokeApiToken(
    tokenId: string,
  ): Promise<{ ok: boolean; message?: string; apiTokens?: ApiTokenRecord[] }> {
    const res = await this.requestJson('DELETE', `/auth/tokens/${encodeURIComponent(tokenId)}`)
    if (!res) return { ok: false, message: '服务器暂不可达，请稍后再试' }
    if (!res.ok) return { ok: false, message: String(res.message || '吊销令牌失败') }
    return {
      ok: true,
      apiTokens: Array.isArray(res.apiTokens) ? (res.apiTokens as ApiTokenRecord[]) : undefined,
    }
  }

  async listUsers(): Promise<AccountUser[]> {
    const res = await this.requestJson('GET', '/auth/users')
    if (res?.ok && Array.isArray(res.users)) {
      return res.users as AccountUser[]
    }
    return []
  }

  async createUser(
    username: string,
    password: string,
  ): Promise<{ ok: boolean; message?: string; users?: AccountUser[] }> {
    const res = await this.requestJson('POST', '/auth/users', {
      username: username.trim(),
      password: password.trim(),
    })
    if (!res) return { ok: false, message: '服务器暂不可达，请稍后再试' }
    if (!res.ok) return { ok: false, message: String(res.message || '创建账号失败') }
    return {
      ok: true,
      users: Array.isArray(res.users) ? (res.users as AccountUser[]) : undefined,
    }
  }

  async deleteUser(
    userId: string,
  ): Promise<{ ok: boolean; message?: string; users?: AccountUser[] }> {
    const res = await this.requestJson('DELETE', `/auth/users/${encodeURIComponent(userId)}`)
    if (!res) return { ok: false, message: '服务器暂不可达，请稍后再试' }
    if (!res.ok) return { ok: false, message: String(res.message || '删除账号失败') }
    return {
      ok: true,
      users: Array.isArray(res.users) ? (res.users as AccountUser[]) : undefined,
    }
  }

  getInviteToken(): string {
    return readLocal<string>(STORAGE_KEYS.INVITE_TOKEN, '')
  }

  async issueDownloadTicket(): Promise<{ ok: boolean; ticket?: string; message?: string }> {
    if (!this.hasCachedSession()) {
      return { ok: false, message: '请先登录账号后再下载客户端安装包' }
    }
    const res = await this.requestJson('POST', '/auth/download-ticket')
    if (!res) {
      return { ok: false, message: '服务器暂不可达，请稍后再试' }
    }
    if (!res.ok || typeof res.ticket !== 'string') {
      return { ok: false, message: String(res.message || '获取下载凭证失败，请重新登录') }
    }
    return { ok: true, ticket: res.ticket }
  }

  async rotateInviteToken(): Promise<string> {
    const res = await this.requestJson('POST', '/space/invite-token/rotate')
    if (res?.ok && typeof res.inviteToken === 'string' && res.inviteToken) {
      writeLocal(STORAGE_KEYS.INVITE_TOKEN, res.inviteToken)
      return res.inviteToken
    }
    return this.getInviteToken()
  }

  getDinerNickname(): string {
    return readLocal<string>(STORAGE_KEYS.DINER_NICKNAME, '')
  }

  saveDinerNickname(name: string): void {
    writeLocal(STORAGE_KEYS.DINER_NICKNAME, name.trim())
  }

  async pullCloudSnapshot(): Promise<{
    ok: boolean
    role: UserRole
    recipes: Recipe[]
    tags: string[]
    events: MealEvent[]
    activeEventId: string
    friendTaboos: string[]
    fridgeItems: FridgeItem[]
    shoppingItems: ShoppingItem[]
    pantryStaples: string[]
    quickMiscItems: string[]
    quickFridgePicks: Record<StorageZone, string[]>
    aisleCategories: string[]
    ingredientZoneMap: Record<string, string>
    apiTokens?: ApiTokenRecord[]
    users?: AccountUser[]
  }> {
    // Wait for any in-flight local writes to land on the server before pulling
    await this.cloudWriteQueue
    const cloud = await this.requestJson('GET', '/space/snapshot')
    if (cloud?.ok && cloud.role !== 'guest') {
      this.hydrateSnapshotFromPayload(cloud)

      // One-time seamless migration: if cloud has never stored fridge/shopping yet,
      // seed existing local items upward instead of discarding them.
      const migratePayload: Record<string, unknown> = {}
      if (!Array.isArray(cloud.fridgeItems)) {
        const localFridge = this.listFridgeItems()
        if (localFridge.length > 0) migratePayload.fridgeItems = localFridge
      }
      if (!Array.isArray(cloud.shoppingItems)) {
        const localShopping = this.getShoppingList()
        if (localShopping.length > 0) migratePayload.shoppingItems = localShopping
      }
      if (Object.keys(migratePayload).length > 0 && this.hasCachedSession()) {
        void this.requestJson('PATCH', '/space/meta', migratePayload, { queued: true })
      }
    }

    const storedTags = readLocal<string[] | null>(STORAGE_KEYS.TAGS, null)
    const tags = storedTags && storedTags.length > 0 ? storedTags : [...INITIAL_RECIPE_TAGS]

    const storedPicks = readLocal<Partial<Record<StorageZone, string[]>> | null>(
      STORAGE_KEYS.QUICK_FRIDGE,
      null,
    )
    const quickFridgePicks: Record<StorageZone, string[]> = {
      冷藏: Array.isArray(storedPicks?.['冷藏']) ? storedPicks!['冷藏'] : [...QUICK_FRIDGE_PICKS['冷藏']],
      冷冻: Array.isArray(storedPicks?.['冷冻']) ? storedPicks!['冷冻'] : [...QUICK_FRIDGE_PICKS['冷冻']],
      常温: Array.isArray(storedPicks?.['常温']) ? storedPicks!['常温'] : [...QUICK_FRIDGE_PICKS['常温']],
    }

    return {
      ok: Boolean(cloud?.ok),
      role: this.getCachedRole(),
      recipes: readLocal<Recipe[]>(STORAGE_KEYS.RECIPES, []).map(r => ensureRecipeCompat(r)),
      tags,
      events: readLocal<MealEvent[]>(STORAGE_KEYS.EVENTS, []),
      activeEventId: readLocal<string>(STORAGE_KEYS.ACTIVE_EVENT_ID, ''),
      friendTaboos: readLocal<string[]>(STORAGE_KEYS.TABOOS, []),
      fridgeItems: this.listFridgeItems(),
      shoppingItems: this.getShoppingList(),
      pantryStaples: readLocal<string[]>(STORAGE_KEYS.PANTRY_STAPLES, [...DEFAULT_PANTRY_STAPLES]),
      quickMiscItems: readLocal<string[]>(STORAGE_KEYS.QUICK_MISC, [...QUICK_SHOPPING_MISC]),
      quickFridgePicks,
      aisleCategories: readLocal<string[]>(STORAGE_KEYS.AISLES, [...AISLE_ORDER]),
      ingredientZoneMap: readLocal<Record<string, string>>(STORAGE_KEYS.INGREDIENT_ZONES, {}),
      apiTokens: Array.isArray(cloud?.apiTokens) ? (cloud!.apiTokens as ApiTokenRecord[]) : undefined,
      users: Array.isArray(cloud?.users) ? (cloud!.users as AccountUser[]) : undefined,
    }
  }

  async saveRecipe(recipe: Recipe): Promise<void> {
    const list = readLocal<Recipe[]>(STORAGE_KEYS.RECIPES, [])
    const idx = list.findIndex(r => r.id === recipe.id)
    if (idx >= 0) {
      list[idx] = recipe
    } else {
      list.unshift(recipe)
    }
    writeLocal(STORAGE_KEYS.RECIPES, list)
    if (this.hasCachedSession()) {
      await this.requestJson('PUT', `/recipes/${encodeURIComponent(recipe.id)}`, recipe, {
        queued: true,
      })
    }
  }

  async saveAllRecipes(recipes: Recipe[]): Promise<void> {
    writeLocal(STORAGE_KEYS.RECIPES, recipes)
    if (!this.hasCachedSession()) return
    const CHUNK = 20
    if (recipes.length <= CHUNK) {
      await this.requestJson('POST', '/recipes/bulk', { mode: 'replace', recipes }, { queued: true })
      return
    }
    for (let i = 0; i < recipes.length; i += CHUNK) {
      const chunk = recipes.slice(i, i + CHUNK)
      await this.requestJson(
        'POST',
        '/recipes/bulk',
        { mode: i === 0 ? 'replace' : 'append', recipes: chunk },
        { queued: true },
      )
    }
  }

  async deleteRecipe(recipeId: string): Promise<void> {
    const list = readLocal<Recipe[]>(STORAGE_KEYS.RECIPES, []).filter(r => r.id !== recipeId)
    writeLocal(STORAGE_KEYS.RECIPES, list)
    if (this.hasCachedSession()) {
      await this.requestJson('DELETE', `/recipes/${encodeURIComponent(recipeId)}`, undefined, {
        queued: true,
      })
    }
  }

  async saveTags(tags: string[]): Promise<void> {
    writeLocal(STORAGE_KEYS.TAGS, tags)
    if (this.hasCachedSession()) {
      await this.requestJson('PATCH', '/space/meta', { tags }, { queued: true })
    }
  }

  async saveEvents(events: MealEvent[], activeEventId?: string): Promise<void> {
    writeLocal(STORAGE_KEYS.EVENTS, events)
    if (activeEventId !== undefined) {
      writeLocal(STORAGE_KEYS.ACTIVE_EVENT_ID, activeEventId)
    }
    if (this.hasCachedSession()) {
      await this.requestJson(
        'PUT',
        '/events',
        {
          events,
          ...(activeEventId !== undefined ? { activeEventId } : {}),
        },
        { queued: true },
      )
    }
  }

  async saveActiveEventId(activeEventId: string): Promise<void> {
    writeLocal(STORAGE_KEYS.ACTIVE_EVENT_ID, activeEventId)
    if (this.hasCachedSession()) {
      await this.requestJson('PUT', '/events/active', { activeEventId }, { queued: true })
    }
  }

  async saveFriendTaboos(friendTaboos: string[]): Promise<void> {
    writeLocal(STORAGE_KEYS.TABOOS, friendTaboos)
    if (this.hasCachedSession()) {
      await this.requestJson('PATCH', '/space/meta', { friendTaboos }, { queued: true })
    }
  }

  async savePantryStaples(pantryStaples: string[]): Promise<boolean> {
    writeLocal(STORAGE_KEYS.PANTRY_STAPLES, pantryStaples)
    if (this.hasCachedSession()) {
      const res = await this.requestJson('PATCH', '/space/meta', { pantryStaples }, { queued: true })
      return Boolean(res?.ok)
    }
    return false
  }

  async saveQuickMiscItems(quickMiscItems: string[]): Promise<boolean> {
    writeLocal(STORAGE_KEYS.QUICK_MISC, quickMiscItems)
    if (this.hasCachedSession()) {
      const res = await this.requestJson('PATCH', '/space/meta', { quickMiscItems }, { queued: true })
      return Boolean(res?.ok)
    }
    return false
  }

  async saveQuickFridgePicks(quickFridgePicks: Record<StorageZone, string[]>): Promise<boolean> {
    writeLocal(STORAGE_KEYS.QUICK_FRIDGE, quickFridgePicks)
    if (this.hasCachedSession()) {
      const res = await this.requestJson('PATCH', '/space/meta', { quickFridgePicks }, { queued: true })
      return Boolean(res?.ok)
    }
    return false
  }

  async saveAisleCategories(aisleCategories: string[]): Promise<boolean> {
    writeLocal(STORAGE_KEYS.AISLES, aisleCategories)
    if (this.hasCachedSession()) {
      const res = await this.requestJson('PATCH', '/space/meta', { aisleCategories }, { queued: true })
      return Boolean(res?.ok)
    }
    return false
  }

  async saveIngredientZoneMap(ingredientZoneMap: Record<string, string>): Promise<boolean> {
    writeLocal(STORAGE_KEYS.INGREDIENT_ZONES, ingredientZoneMap)
    if (this.hasCachedSession()) {
      const res = await this.requestJson('PATCH', '/space/meta', { ingredientZoneMap }, { queued: true })
      return Boolean(res?.ok)
    }
    return false
  }

  listFridgeItems(): FridgeItem[] {
    const raw = readLocal<FridgeItem[]>(STORAGE_KEYS.FRIDGE, [])
    return raw.map(item => ({
      ...item,
      zone: item.zone || inferDefaultStorageZone(item.standardName, item.category),
    }))
  }

  async saveFridgeItems(items: FridgeItem[]): Promise<boolean> {
    writeLocal(STORAGE_KEYS.FRIDGE, items)
    if (this.hasCachedSession()) {
      const res = await this.requestJson('PATCH', '/space/meta', { fridgeItems: items }, { queued: true })
      return Boolean(res?.ok)
    }
    return false
  }

  getShoppingList(): ShoppingItem[] {
    return readLocal<ShoppingItem[]>(STORAGE_KEYS.SHOPPING, [])
  }

  async saveShoppingList(items: ShoppingItem[]): Promise<boolean> {
    writeLocal(STORAGE_KEYS.SHOPPING, items)
    if (this.hasCachedSession()) {
      const res = await this.requestJson('PATCH', '/space/meta', { shoppingItems: items }, { queued: true })
      return Boolean(res?.ok)
    }
    return false
  }

  async saveFridgeAndShopping(
    fridgeItems: FridgeItem[],
    shoppingItems: ShoppingItem[],
  ): Promise<boolean> {
    writeLocal(STORAGE_KEYS.FRIDGE, fridgeItems)
    writeLocal(STORAGE_KEYS.SHOPPING, shoppingItems)
    if (this.hasCachedSession()) {
      const res = await this.requestJson(
        'PATCH',
        '/space/meta',
        { fridgeItems, shoppingItems },
        { queued: true },
      )
      return Boolean(res?.ok)
    }
    return false
  }

  async enterEventInvite(
    eventId: string,
    inviteToken: string,
    nickname?: string,
  ): Promise<InviteLandingPayload> {
    if (nickname?.trim()) {
      this.saveDinerNickname(nickname.trim())
    }
    const qs = new URLSearchParams()
    if (inviteToken) qs.set('token', inviteToken)
    if (eventId) qs.set('eventId', eventId)
    const res = await this.requestJson('GET', `/invite?${qs.toString()}`, undefined, {
      isPublic: true,
    })
    if (!res) {
      return { ok: false, message: '网络异常，请检查网络后重试' }
    }
    if (!res.ok) {
      return { ok: false, message: String(res.message || '该聚餐邀约链接已失效') }
    }
    const recipes = Array.isArray(res.recipes)
      ? (res.recipes as Recipe[]).map(r => ensureRecipeCompat(r))
      : []
    const tags = Array.isArray(res.tags) ? (res.tags as string[]) : []
    const events = Array.isArray(res.events) ? (res.events as MealEvent[]) : []
    const friendTaboos = Array.isArray(res.friendTaboos) ? (res.friendTaboos as string[]) : []

    return {
      ok: true,
      role: (res.role as UserRole) || 'friend',
      inviteToken: typeof res.inviteToken === 'string' ? res.inviteToken : inviteToken,
      event: (res.event as MealEvent | null) || null,
      events,
      recipes,
      tags,
      friendTaboos,
    }
  }

  async friendMutateOrder(
    params: FriendOrderMutateParams,
  ): Promise<{ ok: boolean; message?: string; event?: MealEvent; friendTaboos?: string[] }> {
    const isTaboo = params.op === 'addTaboo'
    const res = await this.requestJson(
      'POST',
      isTaboo ? '/invite/taboos' : '/invite/orders',
      isTaboo
        ? {
            inviteToken: params.inviteToken,
            eventId: params.eventId,
            tabooRule: params.tabooRule || '',
          }
        : {
            inviteToken: params.inviteToken,
            eventId: params.eventId,
            op: params.op,
            recipeId: params.recipeId || '',
            orderedBy: params.orderedBy || '好友',
            note: params.note,
            portions: params.portions,
          },
      { isPublic: true, queued: true },
    )
    if (!res) {
      return { ok: false, message: '网络开小差了，请稍后重试' }
    }
    if (!res.ok) {
      return {
        ok: false,
        message: String(res.message || '操作失败'),
        event: res.event as MealEvent | undefined,
      }
    }
    return {
      ok: true,
      event: res.event as MealEvent | undefined,
      friendTaboos: Array.isArray(res.friendTaboos)
        ? (res.friendTaboos as string[])
        : undefined,
    }
  }
}

export const repository = new CloudKitchenRepository()
