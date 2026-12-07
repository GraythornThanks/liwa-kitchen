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
  FridgeItem,
  MealEvent,
  Recipe,
  ShoppingItem,
  StorageZone,
  UserRole,
} from '@/types/domain'

const DEFAULT_CLOUDBASE_URL =
  'https://cookbook-d6gsehp09c929ba9c.service.tcloudbase.com/kitchen-sync'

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
  OWNER_CLAIM_CODE: 'liwa_owner_claim_code_v1',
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

class CloudKitchenRepository {
  private cloudHttpUrl =
    (import.meta.env.VITE_CLOUDBASE_HTTP_URL as string | undefined) || DEFAULT_CLOUDBASE_URL
  private inflightRolePromise: Promise<UserRole> | null = null
  private cloudWriteQueue: Promise<unknown> = Promise.resolve()
  private errorListeners = new Set<CloudSyncStatusListener>()

  get isCloudConnected(): boolean {
    return Boolean(this.cloudHttpUrl)
  }

  onError(listener: CloudSyncStatusListener): () => void {
    this.errorListeners.add(listener)
    return () => this.errorListeners.delete(listener)
  }

  private emitError(message: string): void {
    for (const fn of this.errorListeners) {
      fn(message)
    }
  }

  getClientUid(): string {
    const existing = readLocal<string>(STORAGE_KEYS.CLIENT_UID, '')
    if (existing) return existing
    const uid = `uid-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
    writeLocal(STORAGE_KEYS.CLIENT_UID, uid)
    return uid
  }

  private async callKitchenSync(
    data: Record<string, unknown>,
  ): Promise<Record<string, unknown> | null> {
    if (!this.cloudHttpUrl) return null
    const action = typeof data.action === 'string' ? data.action : ''
    const isMutating =
      action === 'upsertRecipe'
      || action === 'deleteRecipe'
      || action === 'pushRecipes'
      || action === 'pushSpaceMeta'
      || action === 'pushEvents'
      || action === 'friendMutateOrder'

    const exec = () => this.executeSyncRequest(data)
    if (isMutating) {
      const queued = this.cloudWriteQueue.then(exec, exec)
      this.cloudWriteQueue = queued.catch(() => null)
      return queued
    }
    return exec()
  }

  private async executeSyncRequest(
    data: Record<string, unknown>,
  ): Promise<Record<string, unknown> | null> {
    if (typeof fetch === 'undefined') return null
    const clientUid = this.getClientUid()
    const payload = { ...data, clientUid }

    try {
      const res = await fetch(this.cloudHttpUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-client-uid': clientUid,
        },
        body: JSON.stringify(payload),
      })

      if (!res.ok) {
        return null
      }
      const parsed = (await res.json()) as Record<string, unknown>
      if (parsed?.ok === false && typeof parsed.message === 'string') {
        this.emitError(parsed.message)
      }
      return parsed
    } catch {
      return null
    }
  }

  async resolveUserRole(launchInviteToken?: string): Promise<UserRole> {
    const fallbackRole = readLocal<UserRole>(STORAGE_KEYS.ROLE, 'guest')
    if (!this.isCloudConnected) return fallbackRole

    if (this.inflightRolePromise && !launchInviteToken) {
      return this.inflightRolePromise
    }

    const req = (async (): Promise<UserRole> => {
      const res = await this.callKitchenSync({
        action: 'bootstrap',
        inviteToken: launchInviteToken || '',
        allowInitOwner: false,
      })
      if (res?.ok && (res.role === 'owner' || res.role === 'friend' || res.role === 'guest')) {
        const nextRole = res.role as UserRole
        writeLocal(STORAGE_KEYS.ROLE, nextRole)
        if (typeof res.inviteToken === 'string' && res.inviteToken) {
          writeLocal(STORAGE_KEYS.INVITE_TOKEN, res.inviteToken)
        }
        if (typeof res.ownerClaimCode === 'string' && res.ownerClaimCode) {
          writeLocal(STORAGE_KEYS.OWNER_CLAIM_CODE, res.ownerClaimCode)
        }
        if (Array.isArray(res.friendTaboos)) {
          writeLocal(STORAGE_KEYS.TABOOS, res.friendTaboos)
        }
        return nextRole
      }
      return fallbackRole
    })()

    if (!launchInviteToken) {
      this.inflightRolePromise = req
      req.finally(() => {
        this.inflightRolePromise = null
      })
    }
    return req
  }

  getCachedRole(): UserRole {
    return readLocal<UserRole>(STORAGE_KEYS.ROLE, 'guest')
  }

  saveUserRole(role: UserRole): void {
    writeLocal(STORAGE_KEYS.ROLE, role)
  }

  getOwnerClaimCode(): string {
    return readLocal<string>(STORAGE_KEYS.OWNER_CLAIM_CODE, '')
  }

  async claimOwnerByCode(code: string): Promise<{ ok: boolean; message?: string }> {
    const clean = code.trim()
    if (!clean) return { ok: false, message: '请输入主理人登录口令' }

    const res = await this.callKitchenSync({
      action: 'claimOwner',
      claimCode: clean,
    })

    if (!res) {
      return { ok: false, message: '网络异常，暂无法连接云端验证口令' }
    }
    if (!res.ok) {
      return { ok: false, message: String(res.message || '主理人口令错误') }
    }

    writeLocal(STORAGE_KEYS.ROLE, 'owner')
    if (typeof res.inviteToken === 'string' && res.inviteToken) {
      writeLocal(STORAGE_KEYS.INVITE_TOKEN, res.inviteToken)
    }
    if (typeof res.ownerClaimCode === 'string' && res.ownerClaimCode) {
      writeLocal(STORAGE_KEYS.OWNER_CLAIM_CODE, res.ownerClaimCode)
    }
    if (Array.isArray(res.recipes)) {
      writeLocal(
        STORAGE_KEYS.RECIPES,
        (res.recipes as Recipe[]).map(r => ensureRecipeCompat(r)),
      )
    }
    if (Array.isArray(res.tags)) {
      writeLocal(STORAGE_KEYS.TAGS, res.tags)
    }
    if (Array.isArray(res.events)) {
      writeLocal(STORAGE_KEYS.EVENTS, res.events)
    }
    if (typeof res.activeEventId === 'string') {
      writeLocal(STORAGE_KEYS.ACTIVE_EVENT_ID, res.activeEventId)
    }
    if (Array.isArray(res.friendTaboos)) {
      writeLocal(STORAGE_KEYS.TABOOS, res.friendTaboos)
    }
    return { ok: true }
  }

  async updateOwnerPasscode(newPasscode: string): Promise<{ ok: boolean; message?: string }> {
    const clean = newPasscode.trim()
    if (clean.length < 4) return { ok: false, message: '登录口令至少需 4 位字符' }
    const res = await this.callKitchenSync({
      action: 'setOwnerPasscode',
      newPasscode: clean,
    })
    if (!res) return { ok: false, message: '云端暂不可达，请稍后再试' }
    if (!res.ok) return { ok: false, message: String(res.message || '修改口令失败') }
    if (typeof res.ownerClaimCode === 'string') {
      writeLocal(STORAGE_KEYS.OWNER_CLAIM_CODE, res.ownerClaimCode)
    }
    return { ok: true }
  }

  getInviteToken(): string {
    return readLocal<string>(STORAGE_KEYS.INVITE_TOKEN, '')
  }

  async rotateInviteToken(): Promise<string> {
    const res = await this.callKitchenSync({ action: 'rotateInviteToken' })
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
    pantryStaples: string[]
    quickMiscItems: string[]
    quickFridgePicks: Record<StorageZone, string[]>
    aisleCategories: string[]
    ingredientZoneMap: Record<string, string>
  }> {
    const cloud = await this.callKitchenSync({ action: 'pullAll' })
    if (cloud?.ok && cloud.role !== 'guest') {
      const role = (cloud.role as UserRole) || 'owner'
      writeLocal(STORAGE_KEYS.ROLE, role)
      if (typeof cloud.inviteToken === 'string' && cloud.inviteToken) {
        writeLocal(STORAGE_KEYS.INVITE_TOKEN, cloud.inviteToken)
      }
      if (typeof cloud.ownerClaimCode === 'string' && cloud.ownerClaimCode) {
        writeLocal(STORAGE_KEYS.OWNER_CLAIM_CODE, cloud.ownerClaimCode)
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
      role: readLocal<UserRole>(STORAGE_KEYS.ROLE, 'guest'),
      recipes: readLocal<Recipe[]>(STORAGE_KEYS.RECIPES, []).map(r => ensureRecipeCompat(r)),
      tags,
      events: readLocal<MealEvent[]>(STORAGE_KEYS.EVENTS, []),
      activeEventId: readLocal<string>(STORAGE_KEYS.ACTIVE_EVENT_ID, ''),
      friendTaboos: readLocal<string[]>(STORAGE_KEYS.TABOOS, []),
      pantryStaples: readLocal<string[]>(STORAGE_KEYS.PANTRY_STAPLES, [...DEFAULT_PANTRY_STAPLES]),
      quickMiscItems: readLocal<string[]>(STORAGE_KEYS.QUICK_MISC, [...QUICK_SHOPPING_MISC]),
      quickFridgePicks,
      aisleCategories: readLocal<string[]>(STORAGE_KEYS.AISLES, [...AISLE_ORDER]),
      ingredientZoneMap: readLocal<Record<string, string>>(STORAGE_KEYS.INGREDIENT_ZONES, {}),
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
    if (this.getCachedRole() === 'owner') {
      await this.callKitchenSync({ action: 'upsertRecipe', recipe })
    }
  }

  async saveAllRecipes(recipes: Recipe[]): Promise<void> {
    writeLocal(STORAGE_KEYS.RECIPES, recipes)
    if (this.getCachedRole() !== 'owner') return
    const CHUNK = 20
    if (recipes.length <= CHUNK) {
      await this.callKitchenSync({ action: 'pushRecipes', mode: 'replace', recipes })
      return
    }
    for (let i = 0; i < recipes.length; i += CHUNK) {
      const chunk = recipes.slice(i, i + CHUNK)
      await this.callKitchenSync({
        action: 'pushRecipes',
        mode: i === 0 ? 'replace' : 'append',
        recipes: chunk,
      })
    }
  }

  async deleteRecipe(recipeId: string): Promise<void> {
    const list = readLocal<Recipe[]>(STORAGE_KEYS.RECIPES, []).filter(r => r.id !== recipeId)
    writeLocal(STORAGE_KEYS.RECIPES, list)
    if (this.getCachedRole() === 'owner') {
      await this.callKitchenSync({ action: 'deleteRecipe', recipeId })
    }
  }

  async saveTags(tags: string[]): Promise<void> {
    writeLocal(STORAGE_KEYS.TAGS, tags)
    if (this.getCachedRole() === 'owner') {
      await this.callKitchenSync({ action: 'pushSpaceMeta', tags })
    }
  }

  async saveEvents(events: MealEvent[], activeEventId?: string): Promise<void> {
    writeLocal(STORAGE_KEYS.EVENTS, events)
    if (activeEventId !== undefined) {
      writeLocal(STORAGE_KEYS.ACTIVE_EVENT_ID, activeEventId)
    }
    if (this.getCachedRole() === 'owner') {
      await this.callKitchenSync({
        action: 'pushEvents',
        events,
        ...(activeEventId !== undefined ? { activeEventId } : {}),
      })
    }
  }

  async saveActiveEventId(activeEventId: string): Promise<void> {
    writeLocal(STORAGE_KEYS.ACTIVE_EVENT_ID, activeEventId)
    if (this.getCachedRole() === 'owner') {
      await this.callKitchenSync({ action: 'pushEvents', activeEventId })
    }
  }

  async saveFriendTaboos(friendTaboos: string[]): Promise<void> {
    writeLocal(STORAGE_KEYS.TABOOS, friendTaboos)
    if (this.getCachedRole() !== 'guest') {
      await this.callKitchenSync({ action: 'pushSpaceMeta', friendTaboos })
    }
  }

  async savePantryStaples(pantryStaples: string[]): Promise<void> {
    writeLocal(STORAGE_KEYS.PANTRY_STAPLES, pantryStaples)
    if (this.getCachedRole() === 'owner') {
      await this.callKitchenSync({ action: 'pushSpaceMeta', pantryStaples })
    }
  }

  async saveQuickMiscItems(quickMiscItems: string[]): Promise<void> {
    writeLocal(STORAGE_KEYS.QUICK_MISC, quickMiscItems)
    if (this.getCachedRole() === 'owner') {
      await this.callKitchenSync({ action: 'pushSpaceMeta', quickMiscItems })
    }
  }

  async saveQuickFridgePicks(quickFridgePicks: Record<StorageZone, string[]>): Promise<void> {
    writeLocal(STORAGE_KEYS.QUICK_FRIDGE, quickFridgePicks)
    if (this.getCachedRole() === 'owner') {
      await this.callKitchenSync({ action: 'pushSpaceMeta', quickFridgePicks })
    }
  }

  async saveAisleCategories(aisleCategories: string[]): Promise<void> {
    writeLocal(STORAGE_KEYS.AISLES, aisleCategories)
    if (this.getCachedRole() === 'owner') {
      await this.callKitchenSync({ action: 'pushSpaceMeta', aisleCategories })
    }
  }

  async saveIngredientZoneMap(ingredientZoneMap: Record<string, string>): Promise<void> {
    writeLocal(STORAGE_KEYS.INGREDIENT_ZONES, ingredientZoneMap)
    if (this.getCachedRole() === 'owner') {
      await this.callKitchenSync({ action: 'pushSpaceMeta', ingredientZoneMap })
    }
  }

  listFridgeItems(): FridgeItem[] {
    const raw = readLocal<FridgeItem[]>(STORAGE_KEYS.FRIDGE, [])
    return raw.map(item => ({
      ...item,
      zone: item.zone || inferDefaultStorageZone(item.standardName, item.category),
    }))
  }

  saveFridgeItems(items: FridgeItem[]): void {
    writeLocal(STORAGE_KEYS.FRIDGE, items)
  }

  getShoppingList(): ShoppingItem[] {
    return readLocal<ShoppingItem[]>(STORAGE_KEYS.SHOPPING, [])
  }

  saveShoppingList(items: ShoppingItem[]): void {
    writeLocal(STORAGE_KEYS.SHOPPING, items)
  }

  async enterEventInvite(
    eventId: string,
    inviteToken: string,
    nickname?: string,
  ): Promise<InviteLandingPayload> {
    if (nickname?.trim()) {
      this.saveDinerNickname(nickname.trim())
    }
    const res = await this.callKitchenSync({
      action: 'enterEventInvite',
      eventId,
      inviteToken,
      allowInitOwner: false,
    })
    if (!res) {
      return { ok: false, message: '网络异常，请检查网络后重试' }
    }
    if (!res.ok) {
      return { ok: false, message: String(res.message || '该聚餐邀约链接已失效') }
    }
    const role = (res.role as UserRole) || 'friend'
    writeLocal(STORAGE_KEYS.ROLE, role)
    if (typeof res.inviteToken === 'string' && res.inviteToken) {
      writeLocal(STORAGE_KEYS.INVITE_TOKEN, res.inviteToken)
    }
    const recipes = Array.isArray(res.recipes)
      ? (res.recipes as Recipe[]).map(r => ensureRecipeCompat(r))
      : []
    const tags = Array.isArray(res.tags) ? (res.tags as string[]) : []
    const events = Array.isArray(res.events) ? (res.events as MealEvent[]) : []
    const friendTaboos = Array.isArray(res.friendTaboos) ? (res.friendTaboos as string[]) : []
    if (recipes.length > 0) writeLocal(STORAGE_KEYS.RECIPES, recipes)
    if (tags.length > 0) writeLocal(STORAGE_KEYS.TAGS, tags)
    if (events.length > 0) writeLocal(STORAGE_KEYS.EVENTS, events)
    writeLocal(STORAGE_KEYS.TABOOS, friendTaboos)

    return {
      ok: true,
      role,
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
    const res = await this.callKitchenSync({
      action: 'friendMutateOrder',
      ...params,
      allowInitOwner: false,
    })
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
