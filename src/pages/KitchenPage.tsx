import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Check,
  ChevronDown,
  Copy,
  Flame,
  Minus,
  Package,
  PackageCheck,
  Pencil,
  Plus,
  RefreshCw,
  Refrigerator,
  ShoppingBasket,
  Snowflake,
  Trash2,
  X,
} from 'lucide-react'
import { deviceAdapter } from '@/adapters/device'
import AppShell from '@/components/AppShell'
import ModalDialog from '@/components/ModalDialog'
import QuickPickComboInput from '@/components/QuickPickComboInput'
import { useKitchenStore } from '@/stores/kitchenStore'
import { useRecipeStore } from '@/stores/recipeStore'
import { toast } from '@/stores/toastStore'
import type { ShoppingItem, StorageZone } from '@/types/domain'

const ZONES: StorageZone[] = ['冷藏', '冷冻', '常温']

/** Each zone gets its own shelf colour + icon so the three compartments read apart at a glance. */
const ZONE_META: Record<StorageZone, { icon: typeof Refrigerator; rule: string; tint: string; text: string }> = {
  冷藏: { icon: Refrigerator, rule: 'border-t-rim', tint: 'bg-rim-tint', text: 'text-rim' },
  冷冻: { icon: Snowflake, rule: 'border-t-rim-deep', tint: 'bg-rim-tint', text: 'text-rim-deep' },
  常温: { icon: Package, rule: 'border-t-amber-shelf', tint: 'bg-amber-tint', text: 'text-amber-shelf' },
}

export default function KitchenPage() {
  const navigate = useNavigate()

  const recipes = useRecipeStore(s => s.recipes)
  const activeEvent = useKitchenStore(s => s.getActiveEvent())
  const shoppingItems = useKitchenStore(s => s.shoppingItems)
  const aisleCategories = useKitchenStore(s => s.aisleCategories)
  const ingredientZoneMap = useKitchenStore(s => s.ingredientZoneMap)
  const quickMiscItems = useKitchenStore(s => s.quickMiscItems)
  const fridgeItems = useKitchenStore(s => s.fridgeItems)
  const pantryStaples = useKitchenStore(s => s.pantryStaples)
  const quickFridgePicks = useKitchenStore(s => s.quickFridgePicks)
  const getGroupedShopping = useKitchenStore(s => s.getGroupedShopping)
  const getFridgeMatches = useKitchenStore(s => s.getFridgeMatches)

  const groupedShopping = useMemo(
    () => getGroupedShopping(),
    [getGroupedShopping, shoppingItems, aisleCategories, ingredientZoneMap],
  )
  const fridgeMatches = useMemo(
    () => getFridgeMatches(),
    [getFridgeMatches, recipes, fridgeItems, pantryStaples],
  )

  const rebuildShoppingFromEvent = useKitchenStore(s => s.rebuildShoppingFromEvent)
  const addManualShoppingItem = useKitchenStore(s => s.addManualShoppingItem)
  const addMissingIngredientsToShopping = useKitchenStore(s => s.addMissingIngredientsToShopping)
  const toggleShoppingCheck = useKitchenStore(s => s.toggleShoppingCheck)
  const adjustShoppingItemAmount = useKitchenStore(s => s.adjustShoppingItemAmount)
  const updateShoppingItem = useKitchenStore(s => s.updateShoppingItem)
  const removeShoppingItem = useKitchenStore(s => s.removeShoppingItem)
  const clearShoppingCategory = useKitchenStore(s => s.clearShoppingCategory)
  const promoteStapleToBuy = useKitchenStore(s => s.promoteStapleToBuy)
  const demoteToStaple = useKitchenStore(s => s.demoteToStaple)
  const clearCheckedShoppingItems = useKitchenStore(s => s.clearCheckedShoppingItems)
  const restockCheckedToFridge = useKitchenStore(s => s.restockCheckedToFridge)
  const buildShoppingShareText = useKitchenStore(s => s.buildShoppingShareText)
  const setIngredientZone = useKitchenStore(s => s.setIngredientZone)

  const addQuickMiscOption = useKitchenStore(s => s.addQuickMiscOption)
  const removeQuickMiscOption = useKitchenStore(s => s.removeQuickMiscOption)

  const addQuickFridgeItem = useKitchenStore(s => s.addQuickFridgeItem)
  const toggleQuickFridgeChip = useKitchenStore(s => s.toggleQuickFridgeChip)
  const toggleFridgeUrgent = useKitchenStore(s => s.toggleFridgeUrgent)
  const updateFridgeItemMeta = useKitchenStore(s => s.updateFridgeItemMeta)
  const removeFridgeItem = useKitchenStore(s => s.removeFridgeItem)

  const addQuickFridgePick = useKitchenStore(s => s.addQuickFridgePick)
  const removeQuickFridgePick = useKitchenStore(s => s.removeQuickFridgePick)
  const addPantryStaple = useKitchenStore(s => s.addPantryStaple)
  const removePantryStaple = useKitchenStore(s => s.removePantryStaple)
  const addAisleCategory = useKitchenStore(s => s.addAisleCategory)
  const removeAisleCategory = useKitchenStore(s => s.removeAisleCategory)
  const removeIngredientZone = useKitchenStore(s => s.removeIngredientZone)

  const [tab, setTab] = useState<'shopping' | 'fridge'>('shopping')
  const [miscInput, setMiscInput] = useState('')
  const [showStaples, setShowStaples] = useState(false)
  const [shelfSheetOpen, setShelfSheetOpen] = useState(false)
  const [showOtherStaples, setShowOtherStaples] = useState(false)
  const [editingStaples, setEditingStaples] = useState(false)
  const [newStaple, setNewStaple] = useState('')
  const [aisleSheetOpen, setAisleSheetOpen] = useState(false)
  const [newAisle, setNewAisle] = useState('')
  const [showZoneBindForm, setShowZoneBindForm] = useState(false)
  const [zoneIngName, setZoneIngName] = useState('')
  const [zoneTarget, setZoneTarget] = useState(aisleCategories[0] || '蔬果区')
  const [editingShopItem, setEditingShopItem] = useState<ShoppingItem | null>(null)
  const [editItemAmount, setEditItemAmount] = useState('')
  const [editItemZone, setEditItemZone] = useState('')

  const [selectedZone, setSelectedZone] = useState<StorageZone>('冷藏')
  const [fridgeInput, setFridgeInput] = useState('')

  // Refresh shopping list & fridge from cloud when navigating to KitchenPage if stale
  useEffect(() => {
    const { initialized, syncing, lastSyncedAt, refreshFromCloud } = useKitchenStore.getState()
    if (initialized && !syncing && Date.now() - lastSyncedAt > 5000) {
      void refreshFromCloud()
    }
  }, [])

  const activeShoppingCount = shoppingItems.filter(i => !i.isStaple && !i.checked).length
  const checkedShoppingCount = shoppingItems.filter(i => !i.isStaple && i.checked).length
  const stapleItems = useMemo(() => shoppingItems.filter(i => i.isStaple), [shoppingItems])
  const shopItemByName = useMemo(
    () => new Map(shoppingItems.map(i => [i.standardName, i])),
    [shoppingItems],
  )
  const activeBuyNameSet = useMemo(
    () => new Set(shoppingItems.filter(i => !i.isStaple).map(i => i.standardName)),
    [shoppingItems],
  )
  const shelfStapleNames = useMemo(() => {
    const seen = new Set<string>()
    const out: string[] = []
    for (const name of pantryStaples) {
      if (!seen.has(name)) {
        seen.add(name)
        out.push(name)
      }
    }
    for (const item of stapleItems) {
      if (!seen.has(item.standardName)) {
        seen.add(item.standardName)
        out.push(item.standardName)
      }
    }
    return out
  }, [pantryStaples, stapleItems])
  const fridgeNameSet = useMemo(
    () => new Set(fridgeItems.map(f => f.standardName)),
    [fridgeItems],
  )
  /** 本次聚餐菜谱用到、且被当成「家里有」折进货架的调料（买菜前最该确认够不够的几样） */
  const eventStapleUses = useMemo(() => {
    if (!activeEvent) return []
    const shelfSet = new Set(shelfStapleNames)
    const dishUse = new Map<string, Set<string>>()
    for (const dish of activeEvent.orderedDishes) {
      const recipe = recipes.find(r => r.id === dish.recipeId)
      if (!recipe) continue
      const label =
        dish.portions !== undefined && dish.portions > 1 ? `${recipe.title}×${dish.portions}` : recipe.title
      for (const ing of recipe.ingredients) {
        if (!shelfSet.has(ing.standardName)) continue
        const usedBy = dishUse.get(ing.standardName) || new Set<string>()
        usedBy.add(label)
        dishUse.set(ing.standardName, usedBy)
      }
    }
    return shelfStapleNames
      .filter(name => dishUse.has(name))
      .map(name => ({ name, dishes: Array.from(dishUse.get(name)!) }))
  }, [activeEvent, recipes, shelfStapleNames])
  const eventStapleNames = useMemo(
    () => new Set(eventStapleUses.map(u => u.name)),
    [eventStapleUses],
  )
  const otherStapleNames = useMemo(
    () => shelfStapleNames.filter(name => !eventStapleNames.has(name)),
    [shelfStapleNames, eventStapleNames],
  )
  const zoneEntries = useMemo(() => Object.entries(ingredientZoneMap), [ingredientZoneMap])

  const handleAddMisc = () => {
    if (!miscInput.trim()) return
    addManualShoppingItem(miscInput)
    setMiscInput('')
  }

  /** 与冰箱常用食材一致：点一下加入待买，再点一下撤回 */
  const handleToggleStapleBuy = (name: string) => {
    const item = shopItemByName.get(name)
    if (!item) {
      addManualShoppingItem(name)
      toast(`已加入待买：${name}`, 'success')
      return
    }
    if (item.isStaple) {
      promoteStapleToBuy(item.id)
      toast(`已加入待买：${name}`, 'success')
    } else if (item.isManual) {
      removeShoppingItem(item.id)
      toast(`已撤回：${name}`)
    } else {
      demoteToStaple(item.id)
      toast(`已撤回：${name}`)
    }
  }

  const handleToggleStaplesExpanded = () => {
    setShowStaples((v) => {
      if (v) {
        setEditingStaples(false)
        setShowOtherStaples(false)
      }
      return !v
    })
  }

  const handleToggleEditingStaples = () => {
    setEditingStaples((v) => {
      if (!v) setShowStaples(true)
      else setShowOtherStaples(false)
      return !v
    })
  }

  // 本次菜谱用到货架调料时整块自动展开（同步晚到也只展开这一次，不抢用户手动收起）
  const staplesAutoExpandedRef = useRef(false)
  useEffect(() => {
    if (!staplesAutoExpandedRef.current && eventStapleUses.length > 0) {
      staplesAutoExpandedRef.current = true
      setShowStaples(true)
    }
  }, [eventStapleUses.length])

  const seasoningShelfProps = {
    eventUses: eventStapleUses,
    otherNames: otherStapleNames,
    expanded: showStaples,
    onToggleExpanded: handleToggleStaplesExpanded,
    editing: editingStaples,
    onToggleEditing: handleToggleEditingStaples,
    buyNameSet: activeBuyNameSet,
    onToggleBuy: handleToggleStapleBuy,
    pantryStaples,
    onRemoveStaple: (name: string) => void removePantryStaple(name),
    onAddStaple: (name: string) => void addPantryStaple(name),
    newStaple,
    onNewStapleChange: setNewStaple,
    showOther: showOtherStaples,
    onToggleOther: () => setShowOtherStaples(v => !v),
  }

  /** 手机端调料弹层标题栏的铅笔（增删模式开关），与桌面端内联货架的铅笔同款 */
  const seasoningPencil = (
    <button
      type="button"
      aria-pressed={editingStaples}
      aria-label={editingStaples ? '完成增删调料' : '增删家里调料'}
      title={editingStaples ? '完成增删' : '增删调料'}
      onClick={handleToggleEditingStaples}
      className={`relative inline-flex items-center justify-center w-9 h-9 min-h-0 rounded-full shrink-0 cursor-pointer hover:bg-surface-subtle transition-colors ${
        editingStaples ? 'text-rim' : 'text-ink-muted hover:text-rim'
      }`}
    >
      <Pencil className="w-4 h-4" aria-hidden="true" />
    </button>
  )

  const handleSaveShopEdit = async () => {
    if (!editingShopItem) return
    updateShoppingItem(editingShopItem.id, {
      displayAmount: editItemAmount,
      category: editItemZone,
    })
    if (editItemZone && editItemZone !== editingShopItem.category) {
      await setIngredientZone(editingShopItem.standardName, editItemZone)
    }
    setEditingShopItem(null)
    toast('已更新并记住该食材分区', 'success')
  }

  const segBtn = (active: boolean) =>
    `inline-flex items-center justify-center gap-1.5 px-3 min-[380px]:px-4 rounded-full text-[0.9375rem] font-semibold cursor-pointer transition-colors ${
      active ? 'bg-rim text-white' : 'text-ink-muted hover:text-ink'
    }`
  const segCount = (active: boolean) =>
    `min-w-5 px-1.5 rounded-full text-xs font-bold tabular-nums leading-5 text-center ${
      active ? 'bg-white/20 text-white' : 'bg-surface-subtle text-ink-muted'
    }`

  return (
    <AppShell>
      {/* Masthead + two-segment switch */}
      <header className="flex items-center justify-between gap-3 pt-1 mb-4">
        <h1 className="font-display text-[1.75rem] min-[380px]:text-[2rem] leading-none whitespace-nowrap text-rim m-0 lg:text-[2.25rem]">
          {tab === 'shopping' ? '买菜清单' : '冰箱'}
        </h1>
        <div
          role="group"
          aria-label="切换清单和冰箱"
          className="inline-flex p-1 gap-0.5 rounded-full bg-surface border border-line shrink-0"
        >
          <button
            type="button"
            aria-pressed={tab === 'shopping'}
            onClick={() => setTab('shopping')}
            className={segBtn(tab === 'shopping')}
          >
            <span>清单</span>
            <span className={segCount(tab === 'shopping')}>{activeShoppingCount}</span>
          </button>
          <button
            type="button"
            aria-pressed={tab === 'fridge'}
            onClick={() => setTab('fridge')}
            className={segBtn(tab === 'fridge')}
          >
            <span>冰箱</span>
            <span className={segCount(tab === 'fridge')}>{fridgeItems.length}</span>
          </button>
        </div>
      </header>

      {tab === 'shopping' ? (
        <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-8 lg:items-start">
          {/* Tools: quick add with dropdown presets, list actions */}
          <aside className="flex flex-col gap-3 lg:col-start-2 lg:row-start-1 lg:sticky lg:top-4">
            <QuickPickComboInput
              value={miscInput}
              onChange={setMiscInput}
              onSubmit={handleAddMisc}
              placeholder="随手添一样，比如葱"
              inputAriaLabel="添加一项到清单"
              submitLabel="添加"
              submitAriaLabel="添加到清单"
              dropdownLabel="展开常买选项"
              panelTitle="常买的东西"
              options={quickMiscItems}
              onPickOption={(item) => {
                addManualShoppingItem(item)
                toast(`已添加：${item}`)
              }}
              onAddOption={name => addQuickMiscOption(name)}
              onRemoveOption={name => removeQuickMiscOption(name)}
              newOptionPlaceholder="新增常买的东西"
            />

            {/* Desktop: seasoning shelf lives in the toolbar, next to 常买 as the restock entry */}
            <div className="hidden lg:block">
              <SeasoningShelf {...seasoningShelfProps} />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeEvent && (
                <button
                  type="button"
                  onClick={() => {
                    rebuildShoppingFromEvent(activeEvent.id)
                    toast(`已按「${activeEvent.title}」重算清单`, 'success')
                  }}
                  title={`按「${activeEvent.title}」的菜重新算一遍`}
                  className="btn btn-quiet btn-sm"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>从聚餐重算</span>
                </button>
              )}
              <button
                type="button"
                onClick={async () => {
                  const ok = await deviceAdapter.copyText(buildShoppingShareText())
                  toast(ok ? '清单已复制，可发微信' : '复制失败，请长按清单手动复制', ok ? 'success' : 'error')
                }}
                className="btn btn-quiet btn-sm"
              >
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>复制清单</span>
              </button>
            </div>
          </aside>

          {/* The list */}
          <div className="flex flex-col gap-6 lg:col-start-1 lg:row-start-1 min-w-0">
            {groupedShopping.length === 0 ? (
              <div className="min-h-[calc(100dvh-21rem)] lg:min-h-[calc(100dvh-14rem)] px-6 pb-10 text-center flex flex-col items-center justify-center">
                <ShoppingBasket className="w-10 h-10 text-rim/30 mb-3" aria-hidden="true" />
                <p className="font-display text-2xl text-ink m-0">清单是空的</p>
                <p className="m-0 mt-2 max-w-xs text-sm text-ink-muted">在上面随手添一样，或者按聚餐点的菜一键算好。</p>
                {activeEvent && (
                  <button
                    type="button"
                    onClick={() => {
                      rebuildShoppingFromEvent(activeEvent.id)
                      toast(`已按「${activeEvent.title}」重算清单`, 'success')
                    }}
                    className="btn btn-primary mt-5"
                  >
                    按聚餐算清单
                  </button>
                )}
              </div>
            ) : (
              <section aria-label="要买的东西" className="panel overflow-hidden">
                {checkedShoppingCount > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-glaze-tint border-b border-line">
                    <p className="m-0 text-sm font-semibold text-glaze tabular-nums">
                      已买 {checkedShoppingCount} 样
                    </p>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => clearCheckedShoppingItems()}
                        className="btn btn-sm text-ink-muted hover:text-ink"
                      >
                        清掉已买
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const res = restockCheckedToFridge()
                          toast(
                            `已入库 ${res.addedCount} 项到冰箱${res.skippedMisc > 0 ? `（跳过 ${res.skippedMisc} 项日用品）` : ''}`,
                            'success',
                          )
                        }}
                        className="btn btn-glaze btn-sm"
                      >
                        <PackageCheck className="w-4 h-4" aria-hidden="true" />
                        <span className="tabular-nums">已购入库 {checkedShoppingCount}</span>
                      </button>
                    </div>
                  </div>
                )}

                {groupedShopping.map((group, gi) => (
                  <section key={group.category} className={gi > 0 ? 'border-t border-line' : ''}>
                    <div className="flex items-center gap-1.5 px-4 pt-3 pb-1">
                      <h2 className="m-0 flex-1 text-sm font-bold text-rim">{group.category}</h2>
                      <button
                        type="button"
                        onClick={() => setAisleSheetOpen(true)}
                        aria-label={`编辑买菜分区 ${group.category}`}
                        title="编辑买菜分区"
                        className="relative inline-flex items-center justify-center w-7 h-7 min-h-0 rounded-full text-ink-muted hover:text-rim hover:bg-surface-subtle cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const n = clearShoppingCategory(group.category)
                          toast(n > 0 ? `已清空「${group.category}」${n} 项` : '该分区没有待买项')
                        }}
                        aria-label={`清空分区 ${group.category} 的待买项`}
                        title="一键清空这个分区的待买项"
                        className="relative inline-flex items-center justify-center w-7 h-7 min-h-0 rounded-full text-ink-muted hover:!text-chili hover:bg-chili-tint cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <span className="text-xs text-ink-muted tabular-nums">{group.items.length} 样</span>
                    </div>

                    <ul className="m-0 p-0 list-none">
                      {group.items.map(item => (
                        <li
                          key={item.id}
                          className="flex items-center gap-1.5 pl-2 pr-1.5 sm:pr-3 py-1 border-b border-line/70 last:border-b-0"
                        >
                          <div className="min-w-[4.5rem] min-[380px]:min-w-[5.5rem] flex-1">
                            <button
                              type="button"
                              data-shot="check"
                              aria-pressed={item.checked}
                              onClick={() => toggleShoppingCheck(item.id)}
                              className="group flex items-center gap-2.5 w-full min-h-11 px-1 text-left cursor-pointer rounded-lg"
                            >
                              <span
                                className={`w-7 h-7 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                                  item.checked
                                    ? 'bg-glaze border-glaze text-white'
                                    : 'bg-surface border-line group-hover:border-glaze'
                                }`}
                              >
                                {item.checked && <Check className="w-4 h-4" strokeWidth={3} aria-hidden="true" />}
                              </span>
                              <span
                                className={`min-w-0 text-[0.9375rem] font-semibold leading-snug ${
                                  item.checked ? 'line-through decoration-2 text-ink-muted/80' : 'text-ink'
                                }`}
                              >
                                {item.standardName}
                              </span>
                            </button>
                            {(item.sources.length > 0 || item.inFridgeHint) && (
                              <div
                                className={`-mt-1.5 pb-1 pl-[2.625rem] text-xs leading-snug truncate ${
                                  item.checked ? 'text-ink-muted/70' : 'text-ink-muted'
                                }`}
                              >
                                {item.sources.length > 0 && <span>{item.sources.join('、')}</span>}
                                {item.inFridgeHint && (
                                  <span className="ml-1.5 font-semibold text-glaze">{item.inFridgeHint}</span>
                                )}
                              </div>
                            )}
                          </div>

                          <div
                            className={`flex items-center shrink-0 rounded-full border border-line bg-surface ${
                              item.checked ? 'opacity-50' : ''
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => adjustShoppingItemAmount(item.id, -1)}
                              aria-label={`${item.standardName} 减量`}
                              className="w-9 h-9 min-h-0 rounded-full flex items-center justify-center text-ink-muted hover:text-rim cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingShopItem(item)
                                setEditItemAmount(item.displayAmount)
                                setEditItemZone(group.category)
                              }}
                              title="改数量或分区"
                              className="min-w-10 max-w-[4rem] min-[380px]:max-w-[6.5rem] h-9 min-h-0 px-1 text-sm font-bold tabular-nums text-ink text-center truncate hover:text-rim cursor-pointer"
                            >
                              {item.displayAmount}
                            </button>
                            <button
                              type="button"
                              onClick={() => adjustShoppingItemAmount(item.id, 1)}
                              aria-label={`${item.standardName} 加量`}
                              className="w-9 h-9 min-h-0 rounded-full flex items-center justify-center text-ink-muted hover:text-rim cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeShoppingItem(item.id)}
                            aria-label={`从清单移除 ${item.standardName}`}
                            className="icon-btn !w-10 shrink-0 text-ink-muted hover:!text-chili"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </section>
            )}

            {/* Mobile: tap to pop the shelf up as a bottom sheet — browse without scrolling */}
            <section className="lg:hidden">
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => setShelfSheetOpen(true)}
                className="w-full flex items-center justify-between gap-2 min-h-11 text-left cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <span className="text-base font-bold text-ink">家里的调料</span>
                  {eventStapleUses.length > 0 && (
                    <span className="text-sm font-bold text-amber-shelf tabular-nums">· {eventStapleUses.length}</span>
                  )}
                </span>
                <ChevronDown className="w-4 h-4 text-ink-muted" aria-hidden="true" />
              </button>
            </section>
          </div>
        </div>
      ) : (
        /* Fridge Tab */
        <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-8 lg:items-start">
          {/* Tools: choose zone, type or tap to stock */}
          <aside className="flex flex-col gap-3 lg:col-start-2 lg:row-start-1 lg:sticky lg:top-4">
            <div className="flex items-center justify-between gap-2">
              <div role="group" aria-label="放进哪一层" className="flex items-center gap-1.5">
                <span className="text-sm font-semibold text-ink-muted mr-0.5">放进</span>
                {ZONES.map(z => (
                  <button
                    key={z}
                    type="button"
                    aria-pressed={selectedZone === z}
                    onClick={() => setSelectedZone(z)}
                    className="chip"
                  >
                    {z}
                  </button>
                ))}
              </div>
            </div>

            <QuickPickComboInput
              value={fridgeInput}
              onChange={setFridgeInput}
              onSubmit={() => {
                if (fridgeInput.trim()) {
                  addQuickFridgeItem(fridgeInput, selectedZone)
                  setFridgeInput('')
                }
              }}
              placeholder={`放进${selectedZone}的食材`}
              inputAriaLabel={`入库至${selectedZone}`}
              submitLabel="入库"
              submitAriaLabel="入库"
              dropdownLabel={`展开${selectedZone}常用食材`}
              panelTitle={`${selectedZone}常用食材`}
              options={quickFridgePicks[selectedZone] || []}
              isOptionActive={name => fridgeNameSet.has(name)}
              onPickOption={(name) => {
                const action = toggleQuickFridgeChip(name, selectedZone)
                toast(action === 'added' ? `已入库：${name}` : `已消耗移除：${name}`)
              }}
              onAddOption={name => addQuickFridgePick(selectedZone, name)}
              onRemoveOption={name => removeQuickFridgePick(selectedZone, name)}
              newOptionPlaceholder={`新增${selectedZone}常用项`}
            />
          </aside>

          <div className="flex flex-col gap-8 lg:col-start-1 lg:row-start-1 min-w-0">
            {/* Three compartments */}
            <div className="flex flex-col gap-3">
              {fridgeItems.length === 0 && (
                <p className="m-0 text-sm text-ink-muted">
                  冰箱是空的。在上面输入或点下拉按钮快速放进去。
                </p>
              )}
              {ZONES.map((z) => {
                const items = fridgeItems.filter(f => (f.zone || '冷藏') === z)
                const meta = ZONE_META[z]
                const ZoneIcon = meta.icon
                const nextZone = ZONES[(ZONES.indexOf(z) + 1) % ZONES.length]
                return (
                  <section key={z} aria-label={z} className={`panel overflow-hidden border-t-4 ${meta.rule}`}>
                    <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-2">
                      <h2 className="m-0 flex items-center gap-2 text-base font-bold text-ink">
                        <span className={`w-7 h-7 rounded-full flex items-center justify-center ${meta.tint} ${meta.text}`}>
                          <ZoneIcon className="w-4 h-4" aria-hidden="true" />
                        </span>
                        {z}
                      </h2>
                      <span className="text-sm text-ink-muted tabular-nums">
                        {items.length > 0 ? `${items.length} 样` : '空着'}
                      </span>
                    </div>

                    {items.length > 0 && (
                      <ul className="m-0 p-0 list-none border-t border-line">
                        {items.map(item => (
                          <li
                            key={item.id}
                            className={`flex items-center gap-2 pl-4 pr-1.5 sm:pr-3 py-1.5 border-b border-line/70 last:border-b-0 ${
                              item.urgent ? 'bg-chili-tint/60' : ''
                            }`}
                          >
                            <div className="min-w-0 flex-1 flex items-baseline gap-2 flex-wrap">
                              <span className="text-[0.9375rem] font-semibold text-ink">{item.standardName}</span>
                              {item.note && <span className="text-xs text-ink-muted">{item.note}</span>}
                            </div>
                            <button
                              type="button"
                              aria-pressed={Boolean(item.urgent)}
                              onClick={() => toggleFridgeUrgent(item.id)}
                              aria-label="标记临期急吃"
                              title={item.urgent ? '取消临期标记' : '标记为临期，优先吃掉'}
                              className={`inline-flex items-center gap-1 h-8 min-h-0 px-2.5 rounded-full text-[0.8125rem] font-semibold border-[1.5px] cursor-pointer shrink-0 ${
                                item.urgent
                                  ? 'bg-chili border-chili text-white'
                                  : 'border-line text-ink-muted hover:border-chili hover:text-chili'
                              }`}
                            >
                              <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>临期</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => updateFridgeItemMeta(item.id, { zone: nextZone })}
                              className="h-8 min-h-0 px-2.5 rounded-full text-[0.8125rem] font-semibold text-ink-muted hover:text-rim cursor-pointer shrink-0"
                            >
                              挪到{nextZone}
                            </button>
                            <button
                              type="button"
                              onClick={() => removeFridgeItem(item.id)}
                              aria-label={`${item.standardName} 用完了，移除`}
                              className="icon-btn !w-10 shrink-0 text-ink-muted hover:!text-chili"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                )
              })}
            </div>

            {/* Fridge recipe recommendations */}
            <section>
              <div className="flex items-baseline justify-between gap-2 mb-2">
                <h2 className="text-base font-bold text-ink m-0">用冰箱里的能做</h2>
                <span className="text-sm text-ink-muted tabular-nums">{fridgeMatches.length} 道</span>
              </div>

              {fridgeMatches.length === 0 ? (
                <p className="text-sm text-ink-muted m-0">
                  还配不出菜。往冰箱里多放几样主料，这里会自动列出能做的菜。
                </p>
              ) : (
                <ul className="panel m-0 p-0 list-none overflow-hidden">
                  {fridgeMatches.map(m => (
                    <li
                      key={m.recipe.id}
                      className="px-4 py-3 border-b border-line last:border-b-0 flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-4"
                    >
                      <div className="min-w-0 flex-1 flex flex-col gap-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => navigate(`/recipes/${m.recipe.id}`)}
                            className="font-display text-xl leading-tight text-left text-ink hover:text-rim cursor-pointer min-h-0"
                          >
                            {m.recipe.title}
                          </button>
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-bold shrink-0 ${
                              m.status === 'ready'
                                ? 'bg-glaze-tint text-glaze'
                                : 'bg-amber-tint text-amber-shelf'
                            }`}
                          >
                            {m.status === 'ready' ? '现在就能做' : `缺 ${m.missingMain.length} 样`}
                          </span>
                          {m.usesExpiringSoon && (
                            <span className="inline-flex items-center gap-0.5 text-xs font-bold text-chili">
                              <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                              先吃临期的
                            </span>
                          )}
                        </div>
                        <p className="m-0 text-sm text-ink-muted">
                          <span>有{m.matchedMain.join('、')}</span>
                          {m.missingMain.length > 0 && (
                            <span className="text-amber-shelf">，还缺{m.missingMain.join('、')}</span>
                          )}
                        </p>
                      </div>

                      {m.missingMain.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const added = addMissingIngredientsToShopping(
                              m.missingMain,
                              m.recipe.title,
                            )
                            toast(`已将 ${added || m.missingMain.length} 项缺料加入买菜清单`, 'success')
                          }}
                          className="btn btn-quiet btn-sm self-start sm:self-center shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>缺料加入清单</span>
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}

      {/* 买菜分区：分区增删 + 指定食材分区（自设置页迁入） */}
      <ModalDialog
        open={aisleSheetOpen}
        title="买菜分区"
        onClose={() => {
          setAisleSheetOpen(false)
          setShowZoneBindForm(false)
        }}
        maxWidthClass="sm:max-w-md"
        autoFocusBody={false}
      >
        <div className="flex flex-wrap gap-1.5">
          {aisleCategories.map(cat => (
            <RemovableToken
              key={cat}
              label={cat}
              removeLabel={`删除分区 ${cat}`}
              onRemove={aisleCategories.length > 1 ? () => void removeAisleCategory(cat) : undefined}
            />
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (newAisle.trim()) {
              void addAisleCategory(newAisle)
              setNewAisle('')
            }
          }}
          className="flex gap-2 mt-3"
        >
          <input
            type="text"
            value={newAisle}
            onChange={e => setNewAisle(e.target.value)}
            placeholder="新分区名，如：冻品区"
            aria-label="新分区名"
            className="field flex-1 min-w-0"
          />
          <button type="submit" aria-label="添加分区" className="btn btn-quiet !px-3 shrink-0">
            <Plus className="w-4 h-4" aria-hidden="true" />
          </button>
        </form>

        <div className="mt-5 pt-3.5 border-t border-line">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-bold text-ink tabular-nums">
              指定食材分区{zoneEntries.length > 0 ? `（${zoneEntries.length}）` : ''}
            </span>
            <button
              type="button"
              aria-expanded={showZoneBindForm}
              onClick={() => setShowZoneBindForm(v => !v)}
              className="btn btn-sm btn-quiet"
            >
              {showZoneBindForm ? (
                <>
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  收起
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  指定
                </>
              )}
            </button>
          </div>

          {showZoneBindForm && (
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                if (!zoneIngName.trim()) return
                await setIngredientZone(zoneIngName, zoneTarget)
                setZoneIngName('')
                toast('已指定食材分区', 'success')
              }}
              className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-2 mt-3"
            >
              <input
                type="text"
                value={zoneIngName}
                onChange={e => setZoneIngName(e.target.value)}
                placeholder="食材名"
                aria-label="食材名"
                className="field"
              />
              <select
                value={zoneTarget}
                onChange={e => setZoneTarget(e.target.value)}
                aria-label="选择目标分区"
                className="field !w-auto"
              >
                {aisleCategories.map(c => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <button type="submit" className="btn btn-quiet !px-3">
                保存
              </button>
            </form>
          )}

          {zoneEntries.length > 0 && (
            <ul className="list-none m-0 mt-2.5 p-0 border-t border-line">
              {zoneEntries.map(([ing, zone]) => (
                <li key={ing} className="flex items-center gap-3 py-1 border-b border-line last:border-b-0">
                  <span className="flex-1 min-w-0 text-sm font-semibold text-ink truncate">{ing}</span>
                  <span className="text-xs text-ink-muted shrink-0">{zone}</span>
                  <button
                    type="button"
                    onClick={() => void removeIngredientZone(ing)}
                    aria-label={`解除 ${ing} 分区绑定`}
                    className="icon-btn shrink-0 text-ink-muted hover:!text-chili"
                  >
                    <X className="w-[18px] h-[18px]" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </ModalDialog>

      {/* Mobile: seasoning shelf bottom sheet — browse without scrolling */}
      <ModalDialog
        open={shelfSheetOpen}
        title="家里的调料"
        onClose={() => {
          setShelfSheetOpen(false)
          setEditingStaples(false)
          setShowOtherStaples(false)
        }}
        maxWidthClass="sm:max-w-md"
        autoFocusBody={false}
        headerExtra={seasoningPencil}
      >
        <SeasoningSheetBody {...seasoningShelfProps} />
      </ModalDialog>

      {/* Edit shopping item amount & zone modal */}
      <ModalDialog
        open={Boolean(editingShopItem)}
        title={`调整「${editingShopItem?.standardName || ''}」`}
        onClose={() => setEditingShopItem(null)}
        maxWidthClass="max-w-sm"
      >
        {editingShopItem && (
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="shop-edit-amount" className="text-sm font-semibold text-ink">
                买多少
              </label>
              <input
                id="shop-edit-amount"
                type="text"
                value={editItemAmount}
                onChange={e => setEditItemAmount(e.target.value)}
                className="field tabular-nums"
              />
            </div>

            <div className="flex flex-col gap-2">
              <div>
                <p className="m-0 text-sm font-semibold text-ink">在哪个区买</p>
                <p className="m-0 text-xs text-ink-muted">保存后，下次这样食材会自动归到这里。</p>
              </div>
              <div role="group" aria-label="采购分区" className="flex flex-wrap gap-1.5">
                {aisleCategories.map(cat => (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={editItemZone === cat}
                    onClick={() => setEditItemZone(cat)}
                    className="chip"
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  demoteToStaple(editingShopItem.id)
                  setEditingShopItem(null)
                  toast('已折叠为家中常备')
                }}
                title="家里一直有，以后默认不买"
                className="btn btn-quiet"
              >
                设为常备
              </button>
              <button
                type="button"
                onClick={() => void handleSaveShopEdit()}
                className="btn btn-primary !px-6"
              >
                保存
              </button>
            </div>
          </div>
        )}
      </ModalDialog>
    </AppShell>
  )
}

interface StapleUse {
  name: string
  dishes: string[]
}

interface SeasoningShelfProps {
  eventUses: StapleUse[]
  otherNames: string[]
  expanded: boolean
  onToggleExpanded: () => void
  editing: boolean
  onToggleEditing: () => void
  buyNameSet: Set<string>
  onToggleBuy: (name: string) => void
  pantryStaples: string[]
  onRemoveStaple: (name: string) => void
  onAddStaple: (name: string) => void
  newStaple: string
  onNewStapleChange: (value: string) => void
  showOther: boolean
  onToggleOther: () => void
}

type SeasoningSheetBodyProps = Omit<SeasoningShelfProps, 'expanded' | 'onToggleExpanded'>

/** One seasoning chip: name only; amber when not bought, green + ✓ once in the buy list; tap again to undo. */
function StapleChip({ name, added, onToggle }: { name: string; added: boolean; onToggle: (name: string) => void }) {
  return (
    <button
      type="button"
      aria-pressed={added}
      aria-label={added ? `撤回 ${name}` : `补买 ${name}`}
      onClick={() => onToggle(name)}
      className={`shelf-item inline-flex items-center gap-1 font-medium cursor-pointer transition-colors ${
        added ? '!bg-glaze-tint !text-glaze' : 'hover:bg-amber-shelf hover:text-white'
      }`}
    >
      {added && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
      <span>{name}</span>
    </button>
  )
}

/** 两层货架：「这次要用」（本次聚餐菜谱用到的）默认展开，「其他」默认折叠。 */
function SeasoningLayers({ eventUses, otherNames, buyNameSet, onToggleBuy, showOther, onToggleOther }: SeasoningLayersProps) {
  return (
    <div className="flex flex-col gap-4">
      {eventUses.length > 0 && (
        <div>
          <p className="m-0 mb-1.5 text-[0.8125rem] font-bold text-amber-shelf">
            这次要用 <span className="tabular-nums">· {eventUses.length}</span>
          </p>
          <div className="shelf">
            {eventUses.map(u => (
              <StapleChip key={u.name} name={u.name} added={buyNameSet.has(u.name)} onToggle={onToggleBuy} />
            ))}
          </div>
        </div>
      )}
      {otherNames.length > 0 && (
        <div>
          <button
            type="button"
            aria-expanded={showOther}
            onClick={onToggleOther}
            className="inline-flex items-center gap-1 min-h-8 text-[0.8125rem] font-bold text-ink-muted hover:text-ink cursor-pointer"
          >
            <span>其他</span>
            <span className="tabular-nums">· {otherNames.length}</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform ${showOther ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>
          {showOther && (
            <div className="shelf mt-1.5">
              {otherNames.map(name => (
                <StapleChip key={name} name={name} added={buyNameSet.has(name)} onToggle={onToggleBuy} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

interface SeasoningLayersProps {
  eventUses: StapleUse[]
  otherNames: string[]
  buyNameSet: Set<string>
  onToggleBuy: (name: string) => void
  showOther: boolean
  onToggleOther: () => void
}

/** 增删模式：常备调料逐个带 ×，底部输入框新增。 */
function SeasoningEditForm({ pantryStaples, onRemoveStaple, onAddStaple, newStaple, onNewStapleChange }: Pick<SeasoningShelfProps, 'pantryStaples' | 'onRemoveStaple' | 'onAddStaple' | 'newStaple' | 'onNewStapleChange'>) {
  return (
    <div>
      <div className="shelf">
        {pantryStaples.map((name) => (
          <span key={name} className="shelf-item inline-flex items-center gap-0.5 !pr-0.5">
            <span>{name}</span>
            <button
              type="button"
              onClick={() => onRemoveStaple(name)}
              aria-label={`移除调料 ${name}`}
              className="relative inline-flex items-center justify-center w-6 h-6 min-h-0 rounded-full text-amber-shelf hover:text-chili hover:bg-chili-tint cursor-pointer after:absolute after:-inset-2.5 after:content-['']"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </span>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (newStaple.trim()) {
            onAddStaple(newStaple)
            onNewStapleChange('')
          }
        }}
        className="flex gap-2 mt-3"
      >
        <input
          type="text"
          value={newStaple}
          onChange={e => onNewStapleChange(e.target.value)}
          placeholder="调料名，如：花椒"
          aria-label="新增家里调料"
          className="field flex-1 min-w-0 !h-10 !text-sm"
        />
        <button type="submit" className="btn btn-quiet btn-sm shrink-0">
          添加
        </button>
      </form>
    </div>
  )
}

/** 桌面端内联货架（右侧工具栏）：标题行收展 + 铅笔增删。 */
function SeasoningShelf(props: SeasoningShelfProps) {
  const {
    eventUses,
    expanded,
    onToggleExpanded,
    editing,
    onToggleEditing,
  } = props

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={expanded}
          onClick={onToggleExpanded}
          className="flex items-center gap-1.5 min-h-11 text-left cursor-pointer"
        >
          <span className="text-base font-bold text-ink">家里的调料</span>
          {eventUses.length > 0 && (
            <span className="text-sm font-bold text-amber-shelf tabular-nums">· {eventUses.length}</span>
          )}
          <ChevronDown
            className={`w-4 h-4 text-ink-muted transition-transform ${expanded ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>
        <button
          type="button"
          aria-pressed={editing}
          aria-label={editing ? '完成增删调料' : '增删家里调料'}
          title={editing ? '完成增删' : '增删调料'}
          onClick={onToggleEditing}
          className={`relative inline-flex items-center justify-center w-9 h-9 min-h-0 rounded-full shrink-0 cursor-pointer hover:bg-surface-subtle transition-colors ${
            editing ? 'text-rim' : 'text-ink-muted hover:text-rim'
          }`}
        >
          <Pencil className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {expanded && (editing ? <SeasoningEditForm {...props} /> : <SeasoningLayers {...props} />)}
    </div>
  )
}

/** 手机端弹层内容：一眼浏览两层调料；铅笔在弹窗标题栏。 */
function SeasoningSheetBody({ editing, ...rest }: SeasoningSheetBodyProps) {
  return editing ? <SeasoningEditForm {...rest} /> : <SeasoningLayers {...rest} />
}

function RemovableToken({
  label,
  removeLabel,
  onRemove,
}: {
  label: string
  removeLabel: string
  onRemove?: () => void
}) {
  return (
    <span
      className={`inline-flex items-center gap-0.5 h-9 rounded-full bg-surface-subtle border border-line text-sm font-medium text-ink ${
        onRemove ? 'pl-3.5 pr-1' : 'px-3.5'
      }`}
    >
      <span>{label}</span>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={removeLabel}
          className="relative inline-flex items-center justify-center w-7 h-7 min-h-0 rounded-full text-ink-muted hover:text-chili hover:bg-chili-tint cursor-pointer after:absolute after:-inset-2 after:content-['']"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      )}
    </span>
  )
}
