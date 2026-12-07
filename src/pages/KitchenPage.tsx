import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Flame,
  Minus,
  PackageCheck,
  Pencil,
  Plus,
  RefreshCw,
  Refrigerator,
  ShoppingBasket,
  Trash2,
  X,
} from 'lucide-react'
import { deviceAdapter } from '@/adapters/device'
import AppShell from '@/components/AppShell'
import ModalDialog from '@/components/ModalDialog'
import { useKitchenStore } from '@/stores/kitchenStore'
import { useRecipeStore } from '@/stores/recipeStore'
import { toast } from '@/stores/toastStore'
import type { ShoppingItem, StorageZone } from '@/types/domain'

const ZONES: StorageZone[] = ['冷藏', '冷冻', '常温']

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
  const promoteStapleToBuy = useKitchenStore(s => s.promoteStapleToBuy)
  const demoteToStaple = useKitchenStore(s => s.demoteToStaple)
  const clearCheckedShoppingItems = useKitchenStore(s => s.clearCheckedShoppingItems)
  const restockCheckedToFridge = useKitchenStore(s => s.restockCheckedToFridge)
  const buildShoppingShareText = useKitchenStore(s => s.buildShoppingShareText)
  const setIngredientZone = useKitchenStore(s => s.setIngredientZone)

  const addQuickMiscOption = useKitchenStore(s => s.addQuickMiscOption)
  const removeQuickMiscOption = useKitchenStore(s => s.removeQuickMiscOption)
  const resetDefaultQuickMisc = useKitchenStore(s => s.resetDefaultQuickMisc)

  const addQuickFridgeItem = useKitchenStore(s => s.addQuickFridgeItem)
  const toggleQuickFridgeChip = useKitchenStore(s => s.toggleQuickFridgeChip)
  const toggleFridgeUrgent = useKitchenStore(s => s.toggleFridgeUrgent)
  const updateFridgeItemMeta = useKitchenStore(s => s.updateFridgeItemMeta)
  const removeFridgeItem = useKitchenStore(s => s.removeFridgeItem)

  const addQuickFridgePick = useKitchenStore(s => s.addQuickFridgePick)
  const removeQuickFridgePick = useKitchenStore(s => s.removeQuickFridgePick)
  const resetDefaultQuickFridgePicks = useKitchenStore(s => s.resetDefaultQuickFridgePicks)

  const [tab, setTab] = useState<'shopping' | 'fridge'>('shopping')
  const [miscInput, setMiscInput] = useState('')
  const [editingMiscPresets, setEditingMiscPresets] = useState(false)
  const [newMiscPreset, setNewMiscPreset] = useState('')
  const [showStaples, setShowStaples] = useState(false)
  const [editingShopItem, setEditingShopItem] = useState<ShoppingItem | null>(null)
  const [editItemAmount, setEditItemAmount] = useState('')
  const [editItemZone, setEditItemZone] = useState('')

  const [selectedZone, setSelectedZone] = useState<StorageZone>('冷藏')
  const [fridgeInput, setFridgeInput] = useState('')
  const [editingFridgePresets, setEditingFridgePresets] = useState(false)
  const [newFridgePreset, setNewFridgePreset] = useState('')

  const activeShoppingCount = shoppingItems.filter(i => !i.isStaple && !i.checked).length
  const checkedShoppingCount = shoppingItems.filter(i => !i.isStaple && i.checked).length
  const stapleItems = useMemo(() => shoppingItems.filter(i => i.isStaple), [shoppingItems])
  const fridgeNameSet = useMemo(
    () => new Set(fridgeItems.map(f => f.standardName)),
    [fridgeItems],
  )

  const handleAddMisc = () => {
    if (!miscInput.trim()) return
    addManualShoppingItem(miscInput)
    setMiscInput('')
  }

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

  return (
    <AppShell>
      {/* Mode switcher */}
      <div className="flex items-center justify-between gap-2 mb-4">
        <div className="grid grid-cols-2 bg-surface border border-border-warm rounded-2xl p-1 flex-1 max-w-md">
          <button
            type="button"
            onClick={() => setTab('shopping')}
            className={`py-2 rounded-xl text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer tabular-nums ${
              tab === 'shopping' ? 'bg-hearth text-white' : 'text-ink-muted hover:text-ink'
            }`}
          >
            <ShoppingBasket className="w-4 h-4" aria-hidden="true" />
            <span>清单 ({activeShoppingCount})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('fridge')}
            className={`py-2 rounded-xl text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer tabular-nums ${
              tab === 'fridge' ? 'bg-hearth text-white' : 'text-ink-muted hover:text-ink'
            }`}
          >
            <Refrigerator className="w-4 h-4" aria-hidden="true" />
            <span>冰箱 ({fridgeItems.length})</span>
          </button>
        </div>
      </div>

      {tab === 'shopping' ? (
        <div className="flex flex-col gap-4">
          {/* Quick add & misc presets */}
          <section className="bg-surface rounded-2xl p-4 border border-border-warm flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={miscInput}
                onChange={e => setMiscInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddMisc()
                }}
                placeholder="随手添项"
                className="flex-1 min-w-0 px-3.5 py-2 rounded-xl bg-surface-subtle border border-border-warm text-sm text-ink focus:outline-none focus:border-hearth"
              />
              <button
                type="button"
                onClick={handleAddMisc}
                aria-label="添加到清单"
                className="w-10 h-10 rounded-xl bg-hearth text-white flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Plus className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {quickMiscItems.map(item => (
                <div
                  key={item}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface-subtle border border-border-warm text-xs font-semibold text-ink"
                >
                  <button
                    type="button"
                    onClick={() => {
                      addManualShoppingItem(item)
                      toast(`已添加：${item}`)
                    }}
                    className="cursor-pointer min-h-0"
                  >
                    + {item}
                  </button>
                  {editingMiscPresets && (
                    <button
                      type="button"
                      onClick={() => void removeQuickMiscOption(item)}
                      aria-label={`移除快捷项 ${item}`}
                      className="text-red-500 cursor-pointer min-h-0 ml-0.5"
                    >
                      <X className="w-3 h-3" aria-hidden="true" />
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                onClick={() => setEditingMiscPresets(v => !v)}
                className="px-2.5 py-1 rounded-full text-xs text-ink-muted hover:text-hearth inline-flex items-center gap-1 cursor-pointer min-h-0"
              >
                <Pencil className="w-3 h-3" aria-hidden="true" />
                <span>{editingMiscPresets ? '完成' : '编辑'}</span>
              </button>
            </div>

            {editingMiscPresets && (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border-warm">
                <input
                  type="text"
                  value={newMiscPreset}
                  onChange={e => setNewMiscPreset(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newMiscPreset.trim()) {
                      void addQuickMiscOption(newMiscPreset)
                      setNewMiscPreset('')
                    }
                  }}
                  placeholder="新增快捷项"
                  className="flex-1 min-w-32 px-3 py-1.5 rounded-lg bg-surface-subtle border border-border-warm text-xs text-ink"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newMiscPreset.trim()) {
                      void addQuickMiscOption(newMiscPreset)
                      setNewMiscPreset('')
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-hearth text-white text-xs font-semibold cursor-pointer min-h-0"
                >
                  添加
                </button>
                <button
                  type="button"
                  onClick={() => void resetDefaultQuickMisc()}
                  className="px-2.5 py-1.5 rounded-lg bg-surface-subtle text-ink-muted text-xs cursor-pointer min-h-0"
                >
                  恢复默认
                </button>
              </div>
            )}

            {/* Quick action bar */}
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border-warm">
              {activeEvent && (
                <button
                  type="button"
                  onClick={() => {
                    rebuildShoppingFromEvent(activeEvent.id)
                    toast(`已按「${activeEvent.title}」重算清单`, 'success')
                  }}
                  className="px-3 py-1.5 rounded-xl bg-hearth-tint text-hearth text-xs font-semibold inline-flex items-center gap-1 cursor-pointer min-h-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>从饭局重算</span>
                </button>
              )}
              <button
                type="button"
                onClick={async () => {
                  const ok = await deviceAdapter.copyText(buildShoppingShareText())
                  toast(ok ? '清单已复制，可发微信' : '复制失败', ok ? 'success' : 'error')
                }}
                className="px-3 py-1.5 rounded-xl bg-surface-subtle border border-border-warm text-ink text-xs font-semibold inline-flex items-center gap-1 cursor-pointer min-h-0"
              >
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>复制清单</span>
              </button>
              {checkedShoppingCount > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const res = restockCheckedToFridge()
                      toast(
                        `已入库 ${res.addedCount} 项到冰箱${res.skippedMisc > 0 ? `（跳过 ${res.skippedMisc} 项日用品）` : ''}`,
                        'success',
                      )
                    }}
                    className="px-3 py-1.5 rounded-xl bg-sage text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer min-h-0"
                  >
                    <PackageCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>已购入库 ({checkedShoppingCount})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => clearCheckedShoppingItems()}
                    className="px-3 py-1.5 rounded-xl bg-surface-subtle text-ink-muted text-xs font-semibold cursor-pointer min-h-0"
                  >
                    清已勾
                  </button>
                </>
              )}
            </div>
          </section>

          {/* Grouped shopping aisles */}
          {groupedShopping.length === 0 ? (
            <div className="bg-surface border border-border-warm rounded-2xl p-8 text-center text-sm text-ink-muted">
              当前没有待买项，可从饭局一键生成或在上方随手添项。
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {groupedShopping.map(group => (
                <section
                  key={group.category}
                  className="bg-surface rounded-2xl p-4 border border-border-warm flex flex-col gap-2.5"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-ink m-0">{group.category}</h2>
                    <span className="text-xs text-ink-muted tabular-nums">
                      {group.items.length} 项
                    </span>
                  </div>

                  <div className="flex flex-col gap-2">
                    {group.items.map(item => (
                      <div
                        key={item.id}
                        className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 transition-opacity ${
                          item.checked
                            ? 'bg-surface-subtle/60 border-border-warm/50 opacity-60'
                            : 'bg-canvas border-border-warm/80'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleShoppingCheck(item.id)}
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer min-h-0"
                        >
                          <span
                            className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                              item.checked
                                ? 'bg-sage border-sage text-white'
                                : 'bg-surface border-border-warm'
                            }`}
                          >
                            {item.checked && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div
                              className={`text-sm font-semibold ${
                                item.checked ? 'line-through text-ink-muted' : 'text-ink'
                              }`}
                            >
                              {item.standardName}
                            </div>
                            <div className="text-[11px] text-ink-muted truncate">
                              {item.sources.join('、')}
                              {item.inFridgeHint ? ` · ${item.inFridgeHint}` : ''}
                            </div>
                          </div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => adjustShoppingItemAmount(item.id, -1)}
                            aria-label="减量"
                            className="w-7 h-7 rounded-lg bg-surface border border-border-warm flex items-center justify-center text-ink cursor-pointer min-h-0"
                          >
                            <Minus className="w-3 h-3" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingShopItem(item)
                              setEditItemAmount(item.displayAmount)
                              setEditItemZone(group.category)
                            }}
                            className="px-2 py-1 rounded-lg bg-surface border border-border-warm text-xs font-bold tabular-nums text-ink hover:border-hearth cursor-pointer min-h-0"
                          >
                            {item.displayAmount}
                          </button>
                          <button
                            type="button"
                            onClick={() => adjustShoppingItemAmount(item.id, 1)}
                            aria-label="加量"
                            className="w-7 h-7 rounded-lg bg-surface border border-border-warm flex items-center justify-center text-ink cursor-pointer min-h-0"
                          >
                            <Plus className="w-3 h-3" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeShoppingItem(item.id)}
                            aria-label="移除该项"
                            className="w-7 h-7 rounded-lg text-ink-muted hover:text-red-600 flex items-center justify-center cursor-pointer min-h-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}

          {/* Folded staples */}
          {stapleItems.length > 0 && (
            <section className="bg-surface rounded-2xl border border-border-warm overflow-hidden">
              <button
                type="button"
                onClick={() => setShowStaples(v => !v)}
                className="w-full px-4 py-3 flex items-center justify-between text-left cursor-pointer"
              >
                <span className="text-sm font-bold text-ink-muted tabular-nums">
                  家中常备调料（已自动折叠 {stapleItems.length} 项）
                </span>
                {showStaples ? (
                  <ChevronUp className="w-4 h-4 text-ink-muted" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-ink-muted" aria-hidden="true" />
                )}
              </button>
              {showStaples && (
                <div className="px-4 pb-4 flex flex-wrap gap-2 border-t border-border-warm pt-3">
                  {stapleItems.map(item => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        promoteStapleToBuy(item.id)
                        toast(`已将「${item.standardName}」移回待买清单`)
                      }}
                      className="px-3 py-1 rounded-full bg-surface-subtle border border-border-warm text-xs font-medium text-ink hover:border-hearth cursor-pointer min-h-0"
                    >
                      + 缺货补买：{item.standardName}
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      ) : (
        /* Fridge Tab */
        <div className="flex flex-col gap-4">
          <section className="bg-surface rounded-2xl p-4 border border-border-warm flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex bg-surface-subtle rounded-xl p-0.5 border border-border-warm">
                {ZONES.map(z => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => setSelectedZone(z)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer min-h-0 ${
                      selectedZone === z ? 'bg-surface text-hearth shadow-xs' : 'text-ink-muted'
                    }`}
                  >
                    {z}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setEditingFridgePresets(v => !v)}
                className="text-xs text-ink-muted hover:text-hearth inline-flex items-center gap-1 cursor-pointer min-h-0"
              >
                <Pencil className="w-3 h-3" aria-hidden="true" />
                <span>{editingFridgePresets ? '完成编辑' : '编辑常用'}</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={fridgeInput}
                onChange={e => setFridgeInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && fridgeInput.trim()) {
                    addQuickFridgeItem(fridgeInput, selectedZone)
                    setFridgeInput('')
                  }
                }}
                placeholder={`入库至${selectedZone}`}
                className="flex-1 min-w-0 px-3.5 py-2 rounded-xl bg-surface-subtle border border-border-warm text-sm text-ink focus:outline-none focus:border-hearth"
              />
              <button
                type="button"
                onClick={() => {
                  if (fridgeInput.trim()) {
                    addQuickFridgeItem(fridgeInput, selectedZone)
                    setFridgeInput('')
                  }
                }}
                aria-label="入库"
                className="w-10 h-10 rounded-xl bg-hearth text-white flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Plus className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {/* Editable quick fridge chips for current zone */}
            <div className="flex flex-wrap gap-1.5">
              {(quickFridgePicks[selectedZone] || []).map((name) => {
                const stocked = fridgeNameSet.has(name)
                return (
                  <div
                    key={name}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                      stocked
                        ? 'bg-sage-tint border-sage/35 text-sage'
                        : 'bg-surface-subtle border-border-warm text-ink'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        const action = toggleQuickFridgeChip(name, selectedZone)
                        toast(action === 'added' ? `已入库：${name}` : `已消耗移除：${name}`)
                      }}
                      className="cursor-pointer min-h-0"
                    >
                      {stocked ? '✓ ' : '+ '}
                      {name}
                    </button>
                    {editingFridgePresets && (
                      <button
                        type="button"
                        onClick={() => void removeQuickFridgePick(selectedZone, name)}
                        aria-label={`移除常用项 ${name}`}
                        className="text-red-500 cursor-pointer min-h-0 ml-0.5"
                      >
                        <X className="w-3 h-3" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                )
              })}
            </div>

            {editingFridgePresets && (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border-warm">
                <input
                  type="text"
                  value={newFridgePreset}
                  onChange={e => setNewFridgePreset(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newFridgePreset.trim()) {
                      void addQuickFridgePick(selectedZone, newFridgePreset)
                      setNewFridgePreset('')
                    }
                  }}
                  placeholder={`新增${selectedZone}常用项`}
                  className="flex-1 min-w-32 px-3 py-1.5 rounded-lg bg-surface-subtle border border-border-warm text-xs text-ink"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newFridgePreset.trim()) {
                      void addQuickFridgePick(selectedZone, newFridgePreset)
                      setNewFridgePreset('')
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-hearth text-white text-xs font-semibold cursor-pointer min-h-0"
                >
                  添加
                </button>
                <button
                  type="button"
                  onClick={() => void resetDefaultQuickFridgePicks(selectedZone)}
                  className="px-2.5 py-1.5 rounded-lg bg-surface-subtle text-ink-muted text-xs cursor-pointer min-h-0"
                >
                  恢复默认
                </button>
              </div>
            )}
          </section>

          {/* Stocked items by zone */}
          {fridgeItems.length === 0 ? (
            <div className="bg-surface border border-border-warm rounded-2xl p-8 text-center text-sm text-ink-muted">
              冰箱还是空的，点选上方常用胶囊即可快速入库。
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {ZONES.map((z) => {
                const items = fridgeItems.filter(f => (f.zone || '冷藏') === z)
                if (items.length === 0) return null
                return (
                  <section
                    key={z}
                    className="bg-surface rounded-2xl p-4 border border-border-warm flex flex-col gap-2"
                  >
                    <h3 className="text-sm font-bold text-ink m-0 tabular-nums">
                      {z}（{items.length}）
                    </h3>
                    {items.map(item => (
                      <div
                        key={item.id}
                        className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                          item.urgent
                            ? 'bg-red-50/70 border-red-200'
                            : 'bg-canvas border-border-warm/80'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-ink flex items-center gap-1.5">
                            <span>{item.standardName}</span>
                            {item.note && (
                              <span className="text-xs font-normal text-ink-muted">
                                {item.note}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => toggleFridgeUrgent(item.id)}
                            aria-label="标记临期急吃"
                            className={`px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer min-h-0 ${
                              item.urgent
                                ? 'bg-red-600 text-white'
                                : 'bg-surface border border-border-warm text-ink-muted'
                            }`}
                          >
                            急吃
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const nextZone = ZONES[(ZONES.indexOf(z) + 1) % ZONES.length]
                              updateFridgeItemMeta(item.id, { zone: nextZone })
                            }}
                            className="px-2 py-1 rounded-lg bg-surface border border-border-warm text-[11px] text-ink-muted cursor-pointer min-h-0"
                          >
                            换区
                          </button>
                          <button
                            type="button"
                            onClick={() => removeFridgeItem(item.id)}
                            aria-label="消耗移除"
                            className="w-7 h-7 rounded-lg text-ink-muted hover:text-red-600 flex items-center justify-center cursor-pointer min-h-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </section>
                )
              })}
            </div>
          )}

          {/* Fridge recipe recommendations */}
          <section className="bg-surface rounded-2xl p-4 border border-border-warm">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-bold text-ink m-0 tabular-nums">
                冰箱可做菜谱（{fridgeMatches.length}）
              </h2>
            </div>

            {fridgeMatches.length === 0 ? (
              <p className="text-sm text-ink-muted m-0">
                暂未匹配到可做菜谱，往冰箱里多点选几样主料试试。
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {fridgeMatches.map(m => (
                  <div
                    key={m.recipe.id}
                    className="p-3.5 rounded-xl bg-canvas border border-border-warm flex flex-col justify-between gap-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => navigate(`/recipes/${m.recipe.id}`)}
                        className="text-left text-sm font-bold text-ink hover:text-hearth cursor-pointer min-h-0"
                      >
                        {m.recipe.title}
                      </button>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-bold shrink-0 ${
                          m.status === 'ready'
                            ? 'bg-sage-tint text-sage'
                            : 'bg-amber-tint text-amber-shelf'
                        }`}
                      >
                        {m.status === 'ready' ? '立即可做' : `缺 ${m.missingMain.length} 味`}
                      </span>
                    </div>

                    <div className="text-xs text-ink-muted">
                      已有：{m.matchedMain.join('、')}
                      {m.usesExpiringSoon && (
                        <span className="ml-1.5 inline-flex items-center gap-0.5 text-red-600 font-semibold">
                          <Flame className="w-3 h-3" aria-hidden="true" />
                          优先清临期
                        </span>
                      )}
                    </div>

                    {m.missingMain.length > 0 && (
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-xs text-amber-shelf truncate">
                          还缺：{m.missingMain.join('、')}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const added = addMissingIngredientsToShopping(
                              m.missingMain,
                              m.recipe.title,
                            )
                            toast(`已将 ${added || m.missingMain.length} 项缺料加入买菜清单`, 'success')
                          }}
                          className="px-2.5 py-1 rounded-lg bg-hearth-tint text-hearth text-xs font-semibold shrink-0 cursor-pointer min-h-0"
                        >
                          补缺料
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Edit shopping item amount & zone modal */}
      <ModalDialog
        open={Boolean(editingShopItem)}
        title={`调整「${editingShopItem?.standardName || ''}」`}
        onClose={() => setEditingShopItem(null)}
        maxWidthClass="max-w-sm"
      >
        {editingShopItem && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-ink-muted">采购数量</label>
              <input
                type="text"
                value={editItemAmount}
                onChange={e => setEditItemAmount(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-surface-subtle border border-border-warm text-sm text-ink"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-ink-muted">
                所属采购分区（保存后记住该食材归属）
              </label>
              <div className="flex flex-wrap gap-1.5">
                {aisleCategories.map(cat => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setEditItemZone(cat)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer min-h-0 ${
                      editItemZone === cat
                        ? 'bg-hearth text-white border-hearth'
                        : 'bg-surface-subtle text-ink border-border-warm'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  demoteToStaple(editingShopItem.id)
                  setEditingShopItem(null)
                  toast('已折叠为家中常备')
                }}
                className="px-3 py-2 rounded-xl bg-surface-subtle text-xs font-semibold text-ink-muted cursor-pointer"
              >
                转为常备
              </button>
              <button
                type="button"
                onClick={() => void handleSaveShopEdit()}
                className="px-5 py-2 rounded-xl bg-hearth text-white text-sm font-bold cursor-pointer"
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
