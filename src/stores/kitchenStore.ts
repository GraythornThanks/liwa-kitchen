import { Capacitor } from '@capacitor/core'
import { create } from 'zustand'
import { repository } from '@/adapters/repository'
import { aggregateShoppingList } from '@/core/aggregator'
import {
  AISLE_ORDER,
  DEFAULT_PANTRY_STAPLES,
  inferDefaultStorageZone,
  normalizeIngredient,
  QUICK_FRIDGE_PICKS,
  QUICK_SHOPPING_MISC,
} from '@/core/dict/ingredients'
import { matchRecipesByFridge, type RecipeMatchResult } from '@/core/matcher'
import { parseFreeIngredientLine } from '@/core/parser'
import { detectRecipeTabooConflicts, type TabooConflict } from '@/core/taboo'
import type {
  EventStatus,
  FridgeItem,
  MealEvent,
  OrderedDish,
  ShoppingItem,
  StorageZone,
} from '@/types/domain'
import { useAuthStore } from './authStore'
import { useRecipeStore } from './recipeStore'
import { toast } from './toastStore'

function formatTodayOffset(daysOffset = 0): string {
  const d = new Date()
  d.setDate(d.getDate() + daysOffset)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

const NON_STOCKABLE_MISC_RE = /(?:纸|餐巾纸|抽纸|保鲜膜|垃圾袋|一次性|手套|铝箔|锡纸|牙签|洗洁精|百洁布)/

let lastInventorySyncWarnAt = 0
function syncInventoryWrite(task: Promise<boolean>): void {
  void task.then((synced) => {
    if (!synced && useAuthStore.getState().authenticated) {
      const now = Date.now()
      if (now - lastInventorySyncWarnAt > 5000) {
        lastInventorySyncWarnAt = now
        toast('已暂存本地，云端同步失败，请检查网络', 'error')
      }
    }
  })
}

export interface ActiveEventTabooItem {
  recipeId: string
  recipeTitle: string
  hits: TabooConflict[]
}

interface KitchenState {
  initialized: boolean
  syncing: boolean
  lastSyncedAt: number
  events: MealEvent[]
  activeEventId: string
  fridgeItems: FridgeItem[]
  shoppingItems: ShoppingItem[]
  pantryStaples: string[]
  quickMiscItems: string[]
  quickFridgePicks: Record<StorageZone, string[]>
  aisleCategories: string[]
  ingredientZoneMap: Record<string, string>

  ensureInitialized: (forceRefresh?: boolean) => Promise<void>
  refreshFromCloud: () => Promise<void>
  resetSessionState: () => void

  // Derived helpers
  getActiveEvent: () => MealEvent | null
  getActiveEventTabooSummary: () => ActiveEventTabooItem[]
  getFridgeMatches: () => RecipeMatchResult[]
  getGroupedShopping: () => Array<{ category: string; items: ShoppingItem[] }>
  buildInviteUrl: (eventId?: string) => string
  buildEventShareText: (eventId?: string) => string
  buildShoppingShareText: () => string

  // Events
  selectEvent: (id: string) => Promise<void>
  createEvent: (input: { title: string; mealDate?: string; headcount?: number }) => Promise<MealEvent>
  updateEventMeta: (id: string, patch: { title?: string; mealDate?: string; headcount?: number }) => Promise<void>
  setEventStatus: (id: string, status: EventStatus) => Promise<void>
  cloneEventAsNew: (id: string) => Promise<MealEvent | null>
  deleteEvent: (id: string) => Promise<void>
  addDishToEvent: (recipeId: string, orderedBy?: string, note?: string) => Promise<'added' | 'exists' | 'locked'>
  toggleDishInActiveEvent: (recipeId: string, orderedBy?: string) => Promise<'added' | 'removed' | 'locked'>
  adjustDishPortions: (recipeId: string, delta: number) => Promise<void>
  updateDishOrderInfo: (recipeId: string, patch: { orderedBy?: string; note?: string }) => Promise<void>
  reorderOrderedDishes: (nextDishes: OrderedDish[]) => Promise<void>
  removeDishFromEvent: (recipeId: string) => Promise<void>
  applySyncedEvent: (event: MealEvent) => void

  // Shopping
  rebuildShoppingFromEvent: (eventId?: string) => void
  addManualShoppingItem: (input: string, preferredCategory?: string) => boolean
  addMissingIngredientsToShopping: (names: string[], recipeTitle: string) => number
  promoteStapleToBuy: (id: string) => void
  demoteToStaple: (id: string) => void
  toggleShoppingCheck: (id: string) => void
  updateShoppingItem: (id: string, patch: { standardName?: string; displayAmount?: string; category?: string }) => void
  adjustShoppingItemAmount: (id: string, delta: number) => void
  removeShoppingItem: (id: string) => void
  /** 清空某个买菜分区的全部待买项（不动折叠的常备项），返回清除数量 */
  clearShoppingCategory: (category: string) => number
  clearCheckedShoppingItems: () => void
  clearAllShoppingItems: () => void
  restockCheckedToFridge: () => { addedCount: number; skippedMisc: number }

  // Fridge
  addQuickFridgeItem: (input: string, zone?: StorageZone) => boolean
  toggleQuickFridgeChip: (name: string, zone: StorageZone) => 'added' | 'removed'
  toggleFridgeUrgent: (id: string) => void
  updateFridgeItemMeta: (id: string, patch: { zone?: StorageZone; note?: string }) => void
  removeFridgeItem: (id: string) => void

  // Settings (staples, quick misc, quick fridge picks, aisles, zone map)
  addPantryStaple: (name: string) => Promise<boolean>
  removePantryStaple: (name: string) => Promise<void>

  addQuickMiscOption: (name: string) => Promise<boolean>
  removeQuickMiscOption: (name: string) => Promise<void>
  renameQuickMiscOption: (oldName: string, nextName: string) => Promise<boolean>

  addQuickFridgePick: (zone: StorageZone, name: string) => Promise<boolean>
  removeQuickFridgePick: (zone: StorageZone, name: string) => Promise<void>
  renameQuickFridgePick: (zone: StorageZone, oldName: string, nextName: string) => Promise<boolean>

  addAisleCategory: (name: string) => Promise<boolean>
  renameAisleCategory: (oldName: string, nextName: string) => Promise<boolean>
  removeAisleCategory: (name: string) => Promise<boolean>
  reorderAisleCategories: (nextOrder: string[]) => Promise<void>

  setIngredientZone: (ingredientName: string, zoneName: string) => Promise<void>
  removeIngredientZone: (ingredientName: string) => Promise<void>
}

export const useKitchenStore = create<KitchenState>((set, get) => ({
  initialized: false,
  syncing: false,
  lastSyncedAt: 0,
  events: [],
  activeEventId: '',
  fridgeItems: repository.listFridgeItems(),
  shoppingItems: repository.getShoppingList(),
  pantryStaples: [...DEFAULT_PANTRY_STAPLES],
  quickMiscItems: [...QUICK_SHOPPING_MISC],
  quickFridgePicks: {
    冷藏: [...QUICK_FRIDGE_PICKS['冷藏']],
    冷冻: [...QUICK_FRIDGE_PICKS['冷冻']],
    常温: [...QUICK_FRIDGE_PICKS['常温']],
  },
  aisleCategories: [...AISLE_ORDER],
  ingredientZoneMap: {},

  ensureInitialized: async (forceRefresh = false) => {
    if (get().initialized && !forceRefresh) return
    await get().refreshFromCloud()
  },

  refreshFromCloud: async () => {
    set({ syncing: true })
    try {
      const snap = await repository.pullCloudSnapshot()
      useAuthStore.getState().setFriendTaboosFromSync(snap.friendTaboos)
      useAuthStore.getState().setSecurityListsFromSync(snap.apiTokens, snap.users)
      useRecipeStore.getState().hydrateFromSnapshot(snap.recipes, snap.tags)

      const activeId =
        snap.activeEventId && snap.events.some(e => e.id === snap.activeEventId)
          ? snap.activeEventId
          : snap.events.find(e => e.status === 'open')?.id || snap.events[0]?.id || ''

      set({
        initialized: true,
        lastSyncedAt: Date.now(),
        events: snap.events,
        activeEventId: activeId,
        fridgeItems: snap.fridgeItems,
        shoppingItems: snap.shoppingItems,
        pantryStaples: snap.pantryStaples,
        quickMiscItems: snap.quickMiscItems,
        quickFridgePicks: snap.quickFridgePicks,
        aisleCategories: snap.aisleCategories,
        ingredientZoneMap: snap.ingredientZoneMap,
      })
    } finally {
      set({ syncing: false, initialized: true })
    }
  },

  resetSessionState: () => {
    set({ initialized: false, lastSyncedAt: 0 })
  },

  getActiveEvent: () => {
    const { events, activeEventId } = get()
    return events.find(e => e.id === activeEventId) || events[0] || null
  },

  getActiveEventTabooSummary: () => {
    const evt = get().getActiveEvent()
    if (!evt) return []
    const taboos = useAuthStore.getState().friendTaboos
    if (taboos.length === 0) return []
    const recipes = useRecipeStore.getState().recipes
    const out: ActiveEventTabooItem[] = []
    for (const d of evt.orderedDishes) {
      const r = recipes.find(item => item.id === d.recipeId)
      if (!r) continue
      const hits = detectRecipeTabooConflicts(r, taboos)
      if (hits.length > 0) {
        out.push({ recipeId: r.id, recipeTitle: r.title, hits })
      }
    }
    return out
  },

  getFridgeMatches: () => {
    const completed = useRecipeStore.getState().getCompletedRecipes()
    return matchRecipesByFridge(completed, get().fridgeItems, get().pantryStaples)
  },

  getGroupedShopping: () => {
    const { shoppingItems, aisleCategories, ingredientZoneMap } = get()
    const active = shoppingItems.filter(i => !i.isStaple)
    const buckets = new Map<string, ShoppingItem[]>()
    for (const cat of aisleCategories) {
      buckets.set(cat, [])
    }

    for (const item of active) {
      const targetCat = ingredientZoneMap[item.standardName] || item.category || '其他百货'
      if (!buckets.has(targetCat)) {
        buckets.set(targetCat, [])
      }
      buckets.get(targetCat)!.push(item)
    }

    return Array.from(buckets.entries())
      .filter(([, list]) => list.length > 0)
      .map(([category, items]) => ({
        category,
        items: [...items].sort((a, b) => Number(a.checked) - Number(b.checked)),
      }))
  },

  buildInviteUrl: (eventId?: string) => {
    const evt = eventId
      ? get().events.find(e => e.id === eventId)
      : (() => {
          const active = get().getActiveEvent()
          return active && active.status !== 'done' ? active : null
        })()
    const token = useAuthStore.getState().inviteToken || repository.getInviteToken()
    const configuredOrigin = ((import.meta.env.VITE_PUBLIC_WEB_ORIGIN as string | undefined) || '')
      .trim()
      .replace(/\/+$/, '')
    let origin = configuredOrigin
    if (!origin && Capacitor.isNativePlatform()) {
      const apiUrl =
        (import.meta.env.VITE_API_BASE_URL as string | undefined)
        || (import.meta.env.VITE_CLOUDBASE_HTTP_URL as string | undefined)
        || ''
      try {
        if (/^https?:\/\//i.test(apiUrl)) {
          origin = new URL(apiUrl).origin
        }
      } catch {
        // ignore invalid URL
      }
    }
    if (!origin && typeof window !== 'undefined') {
      origin = window.location.origin
    }
    const params = new URLSearchParams()
    if (evt?.id) params.set('eventId', evt.id)
    if (token) params.set('token', token)
    return `${origin}/invite?${params.toString()}`
  },

  buildEventShareText: (eventId?: string) => {
    const evt = eventId
      ? get().events.find(e => e.id === eventId)
      : get().getActiveEvent()
    if (!evt) return ''
    const url = get().buildInviteUrl(evt.id)
    const recipes = useRecipeStore.getState().recipes
    const dishLines = evt.orderedDishes.map((d, idx) => {
      const r = recipes.find(item => item.id === d.recipeId)
      const portions = d.portions || 1
      const portionText = portions > 1 ? ` ×${portions}份` : ''
      const noteText = d.note ? `（${d.note}）` : ''
      return `${idx + 1}. ${r?.title || d.recipeId}${portionText} - ${d.orderedBy}${noteText}`
    })
    return [
      `🍽️ 李娃私厨邀你点菜｜${evt.title}（${evt.mealDate}）`,
      dishLines.length > 0 ? `当前已点：\n${dishLines.join('\n')}` : '菜单虚位以待，快来点你想吃的菜！',
      `👇 点开链接直接选菜/附议/填忌口：`,
      url,
    ].join('\n\n')
  },

  buildShoppingShareText: () => {
    const groups = get().getGroupedShopping()
    if (groups.length === 0) return '购物清单为空'
    const evt = get().getActiveEvent()
    const header = evt ? `🛒 李娃私厨买菜清单（${evt.title}）` : '🛒 李娃私厨买菜清单'
    const body = groups.map(g => {
      const lines = g.items.map(
        i => `${i.checked ? '✅' : '⬜'} ${i.standardName} ${i.displayAmount}${i.inFridgeHint ? `（${i.inFridgeHint}）` : ''}`,
      )
      return `【${g.category}】\n${lines.join('\n')}`
    })
    return `${header}\n\n${body.join('\n\n')}`
  },

  selectEvent: async (id: string) => {
    set({ activeEventId: id })
    await repository.saveActiveEventId(id)
  },

  createEvent: async ({ title, mealDate, headcount }) => {
    const cleanTitle = title.trim() || '好友聚餐'
    const evt: MealEvent = {
      id: `evt-${Date.now().toString(36)}`,
      eventType: 'gathering',
      title: cleanTitle,
      mealDate: mealDate || formatTodayOffset(1),
      mealSlot: '晚餐',
      headcount: Math.max(1, headcount || 4),
      status: 'open',
      orderedDishes: [],
      createdAt: formatTodayOffset(0),
    }
    const nextEvents = [evt, ...get().events]
    set({ events: nextEvents, activeEventId: evt.id })
    await repository.saveEvents(nextEvents, evt.id)
    return evt
  },

  updateEventMeta: async (id, patch) => {
    const nextEvents = get().events.map(e =>
      e.id === id
        ? {
            ...e,
            ...(patch.title !== undefined ? { title: patch.title.trim() || e.title } : {}),
            ...(patch.mealDate !== undefined ? { mealDate: patch.mealDate } : {}),
            ...(patch.headcount !== undefined ? { headcount: Math.max(1, patch.headcount) } : {}),
          }
        : e,
    )
    set({ events: nextEvents })
    await repository.saveEvents(nextEvents)
  },

  setEventStatus: async (id, status) => {
    const nextEvents = get().events.map(e => (e.id === id ? { ...e, status } : e))
    set({ events: nextEvents })
    await repository.saveEvents(nextEvents)
  },

  cloneEventAsNew: async (id) => {
    const source = get().events.find(e => e.id === id)
    if (!source) return null
    const cloned: MealEvent = {
      ...source,
      id: `evt-${Date.now().toString(36)}`,
      title: `${source.title}（复刻）`,
      mealDate: formatTodayOffset(1),
      status: 'open',
      orderedDishes: source.orderedDishes.map(d => ({ ...d })),
      createdAt: formatTodayOffset(0),
    }
    const nextEvents = [cloned, ...get().events]
    set({ events: nextEvents, activeEventId: cloned.id })
    await repository.saveEvents(nextEvents, cloned.id)
    return cloned
  },

  deleteEvent: async (id) => {
    const nextEvents = get().events.filter(e => e.id !== id)
    const nextActive =
      get().activeEventId === id ? nextEvents[0]?.id || '' : get().activeEventId
    set({ events: nextEvents, activeEventId: nextActive })
    await repository.saveEvents(nextEvents, nextActive)
  },

  addDishToEvent: async (recipeId, orderedBy = '主理人', note) => {
    let evt = get().getActiveEvent()
    if (!evt) {
      evt = await get().createEvent({ title: '本场聚餐' })
    }
    if (evt.status !== 'open') return 'locked'
    if (evt.orderedDishes.some(d => d.recipeId === recipeId)) return 'exists'

    const nextDishes: OrderedDish[] = [
      ...evt.orderedDishes,
      { recipeId, portions: 1, orderedBy, note: note?.trim() || undefined },
    ]
    const nextEvents = get().events.map(e =>
      e.id === evt!.id ? { ...e, orderedDishes: nextDishes } : e,
    )
    set({ events: nextEvents })
    await repository.saveEvents(nextEvents)
    return 'added'
  },

  toggleDishInActiveEvent: async (recipeId, orderedBy = '主理人') => {
    let evt = get().getActiveEvent()
    if (!evt) {
      evt = await get().createEvent({ title: '本场聚餐' })
    }
    if (evt.status !== 'open') return 'locked'
    const exists = evt.orderedDishes.some(d => d.recipeId === recipeId)
    const nextDishes = exists
      ? evt.orderedDishes.filter(d => d.recipeId !== recipeId)
      : [...evt.orderedDishes, { recipeId, portions: 1, orderedBy }]
    const nextEvents = get().events.map(e =>
      e.id === evt!.id ? { ...e, orderedDishes: nextDishes } : e,
    )
    set({ events: nextEvents })
    await repository.saveEvents(nextEvents)
    return exists ? 'removed' : 'added'
  },

  adjustDishPortions: async (recipeId, delta) => {
    const evt = get().getActiveEvent()
    if (!evt || evt.status !== 'open') return
    const nextDishes = evt.orderedDishes.map(d =>
      d.recipeId === recipeId
        ? { ...d, portions: Math.min(10, Math.max(1, (d.portions || 1) + delta)) }
        : d,
    )
    const nextEvents = get().events.map(e =>
      e.id === evt.id ? { ...e, orderedDishes: nextDishes } : e,
    )
    set({ events: nextEvents })
    await repository.saveEvents(nextEvents)
  },

  updateDishOrderInfo: async (recipeId, patch) => {
    const evt = get().getActiveEvent()
    if (!evt || evt.status !== 'open') return
    const nextDishes = evt.orderedDishes.map(d =>
      d.recipeId === recipeId
        ? {
            ...d,
            ...(patch.orderedBy !== undefined ? { orderedBy: patch.orderedBy.trim() || d.orderedBy } : {}),
            ...(patch.note !== undefined ? { note: patch.note.trim() || undefined } : {}),
          }
        : d,
    )
    const nextEvents = get().events.map(e =>
      e.id === evt.id ? { ...e, orderedDishes: nextDishes } : e,
    )
    set({ events: nextEvents })
    await repository.saveEvents(nextEvents)
  },

  reorderOrderedDishes: async (nextDishes) => {
    const evt = get().getActiveEvent()
    if (!evt) return
    const nextEvents = get().events.map(e =>
      e.id === evt.id ? { ...e, orderedDishes: nextDishes } : e,
    )
    set({ events: nextEvents })
    await repository.saveEvents(nextEvents)
  },

  removeDishFromEvent: async (recipeId) => {
    const evt = get().getActiveEvent()
    if (!evt) return
    const nextDishes = evt.orderedDishes.filter(d => d.recipeId !== recipeId)
    const nextEvents = get().events.map(e =>
      e.id === evt.id ? { ...e, orderedDishes: nextDishes } : e,
    )
    set({ events: nextEvents })
    await repository.saveEvents(nextEvents)
  },

  applySyncedEvent: (event) => {
    set((s) => {
      const exists = s.events.some(e => e.id === event.id)
      return {
        events: exists ? s.events.map(e => (e.id === event.id ? event : e)) : [event, ...s.events],
      }
    })
  },

  rebuildShoppingFromEvent: (eventId) => {
    const evt = eventId
      ? get().events.find(e => e.id === eventId)
      : get().getActiveEvent()
    if (!evt) return

    const recipes = useRecipeStore.getState().recipes
    const plans = evt.orderedDishes
      .map(d => {
        const recipe = recipes.find(r => r.id === d.recipeId)
        return recipe ? { recipe, portions: d.portions } : null
      })
      .filter((p): p is { recipe: NonNullable<typeof p>['recipe']; portions: number } => Boolean(p))

    const prevManual = get().shoppingItems.filter(i => i.isManual)
    const prevCheckedMap = new Map(get().shoppingItems.map(i => [i.standardName, i.checked]))
    const aggregated = aggregateShoppingList(plans, get().pantryStaples, get().fridgeItems)
    const zoneMap = get().ingredientZoneMap

    const merged = aggregated.map(item => ({
      ...item,
      category: zoneMap[item.standardName] || item.category,
      checked: prevCheckedMap.get(item.standardName) || false,
    }))

    for (const manual of prevManual) {
      if (!merged.some(m => m.standardName === manual.standardName)) {
        merged.push(manual)
      }
    }

    set({ shoppingItems: merged })
    syncInventoryWrite(repository.saveShoppingList(merged))
  },

  addManualShoppingItem: (input, preferredCategory) => {
    const clean = input.trim()
    if (!clean) return false
    const parsed = parseFreeIngredientLine(clean)
    if (!parsed) return false

    const zoneMap = get().ingredientZoneMap
    const category =
      preferredCategory
      || zoneMap[parsed.standardName]
      || (NON_STOCKABLE_MISC_RE.test(parsed.standardName) ? '其他百货' : parsed.category)
    const displayAmount =
      parsed.amount !== null ? `${parsed.amount}${parsed.unit}` : parsed.amountText || '1份'

    const existing = get().shoppingItems.find(i => i.standardName === parsed.standardName)
    let next: ShoppingItem[]
    if (existing) {
      next = get().shoppingItems.map(i =>
        i.id === existing.id
          ? { ...i, isStaple: false, checked: false, displayAmount, category }
          : i,
      )
    } else {
      next = [
        ...get().shoppingItems,
        {
          id: `shop-manual-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
          standardName: parsed.standardName,
          category,
          totalAmount: parsed.amount,
          unit: parsed.unit,
          displayAmount,
          sources: ['随手添项'],
          isStaple: false,
          isManual: true,
          checked: false,
        },
      ]
    }
    set({ shoppingItems: next })
    syncInventoryWrite(repository.saveShoppingList(next))
    return true
  },

  addMissingIngredientsToShopping: (names, recipeTitle) => {
    let added = 0
    const next = [...get().shoppingItems]
    const zoneMap = get().ingredientZoneMap
    for (const rawName of names) {
      const clean = rawName.trim()
      if (!clean) continue
      const existing = next.find(i => i.standardName === clean)
      if (existing) {
        existing.isStaple = false
        existing.checked = false
        if (!existing.sources.includes(recipeTitle)) {
          existing.sources = [...existing.sources, recipeTitle]
        }
      } else {
        const norm = normalizeIngredient(clean)
        next.push({
          id: `shop-miss-${Date.now().toString(36)}-${added}`,
          standardName: norm.standardName,
          category: zoneMap[norm.standardName] || norm.category,
          totalAmount: null,
          unit: '',
          displayAmount: '适量',
          sources: [recipeTitle],
          isStaple: false,
          isManual: true,
          checked: false,
        })
        added += 1
      }
    }
    set({ shoppingItems: next })
    syncInventoryWrite(repository.saveShoppingList(next))
    return added
  },

  promoteStapleToBuy: (id) => {
    const next = get().shoppingItems.map(i =>
      i.id === id ? { ...i, isStaple: false, checked: false } : i,
    )
    set({ shoppingItems: next })
    syncInventoryWrite(repository.saveShoppingList(next))
  },

  demoteToStaple: (id) => {
    const next = get().shoppingItems.map(i =>
      i.id === id ? { ...i, isStaple: true, checked: false } : i,
    )
    set({ shoppingItems: next })
    syncInventoryWrite(repository.saveShoppingList(next))
  },

  toggleShoppingCheck: (id) => {
    const next = get().shoppingItems.map(i => (i.id === id ? { ...i, checked: !i.checked } : i))
    set({ shoppingItems: next })
    syncInventoryWrite(repository.saveShoppingList(next))
  },

  updateShoppingItem: (id, patch) => {
    const next = get().shoppingItems.map(i =>
      i.id === id
        ? {
            ...i,
            ...(patch.standardName !== undefined ? { standardName: patch.standardName.trim() || i.standardName } : {}),
            ...(patch.displayAmount !== undefined ? { displayAmount: patch.displayAmount.trim() || i.displayAmount } : {}),
            ...(patch.category !== undefined ? { category: patch.category } : {}),
          }
        : i,
    )
    set({ shoppingItems: next })
    syncInventoryWrite(repository.saveShoppingList(next))
  },

  adjustShoppingItemAmount: (id, delta) => {
    const next = get().shoppingItems.map((i) => {
      if (i.id !== id) return i
      if (i.totalAmount !== null && i.unit) {
        const step = i.unit === 'g' || i.unit === 'ml' ? 50 : 1
        const nextVal = Math.max(step, i.totalAmount + delta * step)
        return { ...i, totalAmount: nextVal, displayAmount: `${nextVal}${i.unit}` }
      }
      const m = i.displayAmount.match(/^(\d+(?:\.\d+)?)(.*)$/)
      if (m) {
        const cur = Number.parseFloat(m[1])
        const unit = m[2] || '份'
        const step = unit === 'g' || unit === 'ml' ? 50 : 1
        const nextVal = Math.max(step, cur + delta * step)
        return { ...i, totalAmount: nextVal, unit, displayAmount: `${nextVal}${unit}` }
      }
      const nextVal = Math.max(1, 1 + delta)
      return { ...i, totalAmount: nextVal, unit: '份', displayAmount: `${nextVal}份` }
    })
    set({ shoppingItems: next })
    syncInventoryWrite(repository.saveShoppingList(next))
  },

  removeShoppingItem: (id) => {
    const next = get().shoppingItems.filter(i => i.id !== id)
    set({ shoppingItems: next })
    syncInventoryWrite(repository.saveShoppingList(next))
  },

  clearShoppingCategory: (category) => {
    const removed = get().shoppingItems.filter(i => !i.isStaple && i.category === category).length
    if (removed === 0) return 0
    const next = get().shoppingItems.filter(i => i.isStaple || i.category !== category)
    set({ shoppingItems: next })
    syncInventoryWrite(repository.saveShoppingList(next))
    return removed
  },

  clearCheckedShoppingItems: () => {
    const next = get().shoppingItems.filter(i => !i.checked)
    set({ shoppingItems: next })
    syncInventoryWrite(repository.saveShoppingList(next))
  },

  clearAllShoppingItems: () => {
    set({ shoppingItems: [] })
    syncInventoryWrite(repository.saveShoppingList([]))
  },

  restockCheckedToFridge: () => {
    const checked = get().shoppingItems.filter(i => i.checked && !i.isStaple)
    if (checked.length === 0) return { addedCount: 0, skippedMisc: 0 }

    const fridge = [...get().fridgeItems]
    let addedCount = 0
    let skippedMisc = 0

    for (const item of checked) {
      if (NON_STOCKABLE_MISC_RE.test(item.standardName) || item.category === '其他百货') {
        skippedMisc += 1
        continue
      }
      const exists = fridge.find(f => f.standardName === item.standardName)
      if (exists) {
        exists.note = item.displayAmount !== '适量' ? item.displayAmount : exists.note
      } else {
        fridge.unshift({
          id: `fr-${Date.now().toString(36)}-${addedCount}`,
          standardName: item.standardName,
          category: item.category,
          zone: inferDefaultStorageZone(item.standardName, item.category),
          quantity: item.totalAmount ?? undefined,
          unit: item.unit || undefined,
          note: item.displayAmount !== '适量' ? item.displayAmount : undefined,
          urgent: false,
        })
      }
      addedCount += 1
    }

    const remainingShopping = get().shoppingItems.filter(i => !i.checked)
    set({ fridgeItems: fridge, shoppingItems: remainingShopping })
    syncInventoryWrite(repository.saveFridgeAndShopping(fridge, remainingShopping))
    return { addedCount, skippedMisc }
  },

  addQuickFridgeItem: (input, zone) => {
    const clean = input.trim()
    if (!clean) return false
    const parts = clean.split(/[、，,]/).map(s => s.trim()).filter(Boolean)
    const fridge = [...get().fridgeItems]
    let changed = false

    for (const part of parts) {
      const parsed = parseFreeIngredientLine(part)
      if (!parsed) continue
      const targetZone = zone || inferDefaultStorageZone(parsed.standardName, parsed.category)
      const note =
        parsed.amount !== null
          ? `${parsed.amount}${parsed.unit}`
          : parsed.amountText && parsed.amountText !== '适量'
            ? parsed.amountText
            : undefined

      const exists = fridge.find(f => f.standardName === parsed.standardName)
      if (exists) {
        exists.zone = targetZone
        if (note) exists.note = note
      } else {
        fridge.unshift({
          id: `fr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
          standardName: parsed.standardName,
          category: parsed.category,
          zone: targetZone,
          quantity: parsed.amount ?? undefined,
          unit: parsed.unit || undefined,
          note,
          urgent: false,
        })
      }
      changed = true
    }

    if (changed) {
      set({ fridgeItems: fridge })
      syncInventoryWrite(repository.saveFridgeItems(fridge))
    }
    return changed
  },

  toggleQuickFridgeChip: (name, zone) => {
    const existing = get().fridgeItems.find(f => f.standardName === name)
    if (existing) {
      get().removeFridgeItem(existing.id)
      return 'removed'
    }
    get().addQuickFridgeItem(name, zone)
    return 'added'
  },

  toggleFridgeUrgent: (id) => {
    const next = get().fridgeItems.map(f => (f.id === id ? { ...f, urgent: !f.urgent } : f))
    set({ fridgeItems: next })
    syncInventoryWrite(repository.saveFridgeItems(next))
  },

  updateFridgeItemMeta: (id, patch) => {
    const next = get().fridgeItems.map(f =>
      f.id === id
        ? {
            ...f,
            ...(patch.zone !== undefined ? { zone: patch.zone } : {}),
            ...(patch.note !== undefined ? { note: patch.note.trim() || undefined } : {}),
          }
        : f,
    )
    set({ fridgeItems: next })
    syncInventoryWrite(repository.saveFridgeItems(next))
  },

  removeFridgeItem: (id) => {
    const next = get().fridgeItems.filter(f => f.id !== id)
    set({ fridgeItems: next })
    syncInventoryWrite(repository.saveFridgeItems(next))
  },

  addPantryStaple: async (name) => {
    const clean = name.trim()
    if (!clean || get().pantryStaples.includes(clean)) return false
    const next = [...get().pantryStaples, clean]
    set({ pantryStaples: next })
    const synced = await repository.savePantryStaples(next)
    if (!synced && useAuthStore.getState().authenticated) {
      toast('已暂存本地，云端同步失败，请检查网络', 'error')
    }
    return true
  },

  removePantryStaple: async (name) => {
    const next = get().pantryStaples.filter(s => s !== name)
    set({ pantryStaples: next })
    const synced = await repository.savePantryStaples(next)
    if (!synced && useAuthStore.getState().authenticated) {
      toast('已暂存本地，云端同步失败，请检查网络', 'error')
    }
  },

  addQuickMiscOption: async (name) => {
    const clean = name.trim()
    if (!clean || get().quickMiscItems.includes(clean)) return false
    const next = [...get().quickMiscItems, clean]
    set({ quickMiscItems: next })
    const synced = await repository.saveQuickMiscItems(next)
    if (!synced && useAuthStore.getState().authenticated) {
      toast('已暂存本地，云端同步失败，请检查网络', 'error')
    }
    return true
  },

  removeQuickMiscOption: async (name) => {
    const next = get().quickMiscItems.filter(s => s !== name)
    set({ quickMiscItems: next })
    const synced = await repository.saveQuickMiscItems(next)
    if (!synced && useAuthStore.getState().authenticated) {
      toast('已暂存本地，云端同步失败，请检查网络', 'error')
    }
  },

  renameQuickMiscOption: async (oldName, nextName) => {
    const clean = nextName.trim()
    if (!clean || (clean !== oldName && get().quickMiscItems.includes(clean))) return false
    const next = get().quickMiscItems.map(s => (s === oldName ? clean : s))
    set({ quickMiscItems: next })
    const synced = await repository.saveQuickMiscItems(next)
    if (!synced && useAuthStore.getState().authenticated) {
      toast('已暂存本地，云端同步失败，请检查网络', 'error')
    }
    return true
  },

  addQuickFridgePick: async (zone, name) => {
    const clean = name.trim()
    const current = get().quickFridgePicks[zone] || []
    if (!clean || current.includes(clean)) return false
    const next = { ...get().quickFridgePicks, [zone]: [...current, clean] }
    set({ quickFridgePicks: next })
    const synced = await repository.saveQuickFridgePicks(next)
    if (!synced && useAuthStore.getState().authenticated) {
      toast('已暂存本地，云端同步失败，请检查网络', 'error')
    }
    return true
  },

  removeQuickFridgePick: async (zone, name) => {
    const next = {
      ...get().quickFridgePicks,
      [zone]: (get().quickFridgePicks[zone] || []).filter(i => i !== name),
    }
    set({ quickFridgePicks: next })
    const synced = await repository.saveQuickFridgePicks(next)
    if (!synced && useAuthStore.getState().authenticated) {
      toast('已暂存本地，云端同步失败，请检查网络', 'error')
    }
  },

  renameQuickFridgePick: async (zone, oldName, nextName) => {
    const clean = nextName.trim()
    const list = get().quickFridgePicks[zone] || []
    if (!clean || (clean !== oldName && list.includes(clean))) return false
    const next = {
      ...get().quickFridgePicks,
      [zone]: list.map(i => (i === oldName ? clean : i)),
    }
    set({ quickFridgePicks: next })
    const synced = await repository.saveQuickFridgePicks(next)
    if (!synced && useAuthStore.getState().authenticated) {
      toast('已暂存本地，云端同步失败，请检查网络', 'error')
    }
    return true
  },

  addAisleCategory: async (name) => {
    const clean = name.trim()
    if (!clean || get().aisleCategories.includes(clean)) return false
    const next = [...get().aisleCategories, clean]
    set({ aisleCategories: next })
    await repository.saveAisleCategories(next)
    return true
  },

  renameAisleCategory: async (oldName, nextName) => {
    const clean = nextName.trim()
    if (!clean || (clean !== oldName && get().aisleCategories.includes(clean))) return false
    const nextAisles = get().aisleCategories.map(a => (a === oldName ? clean : a))
    const nextMap: Record<string, string> = {}
    for (const [k, v] of Object.entries(get().ingredientZoneMap)) {
      nextMap[k] = v === oldName ? clean : v
    }
    const nextShop = get().shoppingItems.map(i =>
      i.category === oldName ? { ...i, category: clean } : i,
    )
    set({ aisleCategories: nextAisles, ingredientZoneMap: nextMap, shoppingItems: nextShop })
    await repository.saveShoppingList(nextShop)
    await repository.saveAisleCategories(nextAisles)
    await repository.saveIngredientZoneMap(nextMap)
    return true
  },

  removeAisleCategory: async (name) => {
    if (get().aisleCategories.length <= 1) return false
    const nextAisles = get().aisleCategories.filter(a => a !== name)
    const fallback = nextAisles[nextAisles.length - 1]
    const nextMap: Record<string, string> = {}
    for (const [k, v] of Object.entries(get().ingredientZoneMap)) {
      if (v !== name) nextMap[k] = v
    }
    const nextShop = get().shoppingItems.map(i =>
      i.category === name ? { ...i, category: fallback } : i,
    )
    set({ aisleCategories: nextAisles, ingredientZoneMap: nextMap, shoppingItems: nextShop })
    await repository.saveShoppingList(nextShop)
    await repository.saveAisleCategories(nextAisles)
    await repository.saveIngredientZoneMap(nextMap)
    return true
  },

  reorderAisleCategories: async (nextOrder) => {
    set({ aisleCategories: nextOrder })
    await repository.saveAisleCategories(nextOrder)
  },

  setIngredientZone: async (ingredientName, zoneName) => {
    const cleanIng = ingredientName.trim()
    const cleanZone = zoneName.trim()
    if (!cleanIng || !cleanZone) return
    const nextMap = { ...get().ingredientZoneMap, [cleanIng]: cleanZone }
    const nextShop = get().shoppingItems.map(i =>
      i.standardName === cleanIng ? { ...i, category: cleanZone } : i,
    )
    set({ ingredientZoneMap: nextMap, shoppingItems: nextShop })
    await repository.saveShoppingList(nextShop)
    await repository.saveIngredientZoneMap(nextMap)
  },

  removeIngredientZone: async (ingredientName) => {
    const nextMap = { ...get().ingredientZoneMap }
    delete nextMap[ingredientName]
    set({ ingredientZoneMap: nextMap })
    await repository.saveIngredientZoneMap(nextMap)
  },
}))
