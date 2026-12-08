import { useMemo, useState } from 'react'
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
  Snowflake,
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
          {/* Tools: quick add, presets, list actions */}
          <aside className="flex flex-col gap-3 lg:col-start-2 lg:row-start-1 lg:sticky lg:top-4">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={miscInput}
                onChange={e => setMiscInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddMisc()
                }}
                placeholder="随手添一样，比如葱"
                aria-label="添加一项到清单"
                className="field !rounded-full flex-1 min-w-0"
              />
              <button
                type="button"
                onClick={handleAddMisc}
                aria-label="添加到清单"
                className="btn btn-primary shrink-0 !px-4"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>添加</span>
              </button>
            </div>

            <div role="group" aria-label="常买的东西，点一下加入清单" className="flex flex-wrap items-center gap-1.5">
              {quickMiscItems.map(item =>
                editingMiscPresets ? (
                  <span key={item} className="chip !pr-1 !cursor-default">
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
                    <button
                      type="button"
                      onClick={() => void removeQuickMiscOption(item)}
                      aria-label={`移除快捷项 ${item}`}
                      className="w-7 h-7 min-h-0 rounded-full inline-flex items-center justify-center text-chili hover:bg-chili-tint cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </span>
                ) : (
                  <button
                    key={item}
                    type="button"
                    onClick={() => {
                      addManualShoppingItem(item)
                      toast(`已添加：${item}`)
                    }}
                    className="chip"
                  >
                    + {item}
                  </button>
                ),
              )}
              <button
                type="button"
                aria-pressed={editingMiscPresets}
                onClick={() => setEditingMiscPresets(v => !v)}
                className="chip !border-dashed !bg-transparent !text-ink-muted hover:!text-rim"
              >
                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{editingMiscPresets ? '完成' : '编辑常买'}</span>
              </button>
            </div>

            {editingMiscPresets && (
              <div className="flex flex-wrap items-center gap-2">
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
                  placeholder="新增常买的东西"
                  aria-label="新增常买的东西"
                  className="field flex-1 min-w-36"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newMiscPreset.trim()) {
                      void addQuickMiscOption(newMiscPreset)
                      setNewMiscPreset('')
                    }
                  }}
                  className="btn btn-quiet btn-sm"
                >
                  添加
                </button>
                <button
                  type="button"
                  onClick={() => void resetDefaultQuickMisc()}
                  className="btn btn-sm text-ink-muted hover:text-rim"
                >
                  恢复默认
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-line">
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
                  <span>从饭局重算</span>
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
              <div className="panel px-6 py-10 text-center flex flex-col items-center gap-3">
                <p className="m-0 text-base font-bold text-ink">清单是空的</p>
                <p className="m-0 max-w-xs text-sm text-ink-muted">在上面随手添一样，或者按饭局点的菜一键算好。</p>
                {activeEvent && (
                  <button
                    type="button"
                    onClick={() => {
                      rebuildShoppingFromEvent(activeEvent.id)
                      toast(`已按「${activeEvent.title}」重算清单`, 'success')
                    }}
                    className="btn btn-primary mt-1"
                  >
                    按饭局算清单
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
                    <div className="flex items-baseline justify-between gap-2 px-4 pt-3.5 pb-1">
                      <h2 className="m-0 text-sm font-bold text-rim">{group.category}</h2>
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

            {/* Folded staples: the seasoning shelf */}
            {stapleItems.length > 0 && (
              <section>
                <button
                  type="button"
                  aria-expanded={showStaples}
                  onClick={() => setShowStaples(v => !v)}
                  className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <span className="flex items-baseline gap-2">
                    <span className="text-base font-bold text-ink">家里常备的调料</span>
                    <span className="text-sm text-ink-muted tabular-nums">{stapleItems.length} 样，默认不买</span>
                  </span>
                  <ChevronDown
                    className={`w-5 h-5 text-ink-muted transition-transform ${showStaples ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>
                {showStaples && (
                  <div className="mt-2">
                    <p className="m-0 mb-3 text-sm text-ink-muted">哪样用完了，点一下就加回清单。</p>
                    <div className="shelf">
                      {stapleItems.map(item => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            promoteStapleToBuy(item.id)
                            toast(`已将「${item.standardName}」移回待买清单`)
                          }}
                          className="shelf-item inline-flex items-center gap-1 font-medium cursor-pointer hover:bg-amber-shelf hover:text-white transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>补买{item.standardName}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}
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
                placeholder={`放进${selectedZone}的食材`}
                aria-label={`入库至${selectedZone}`}
                className="field !rounded-full flex-1 min-w-0"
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
                className="btn btn-primary shrink-0 !px-4"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>入库</span>
              </button>
            </div>

            <div>
              <p className="m-0 mb-2 text-sm text-ink-muted">
                常放{selectedZone}的，点一下入库，再点一下算用完。
              </p>
              <div role="group" aria-label={`${selectedZone}常用食材`} className="flex flex-wrap gap-1.5">
                {(quickFridgePicks[selectedZone] || []).map((name) => {
                  const stocked = fridgeNameSet.has(name)
                  const stockedCls = stocked ? '!bg-glaze-tint !border-glaze/40 !text-glaze font-semibold' : ''
                  const onTap = () => {
                    const action = toggleQuickFridgeChip(name, selectedZone)
                    toast(action === 'added' ? `已入库：${name}` : `已消耗移除：${name}`)
                  }
                  return editingFridgePresets ? (
                    <span key={name} className={`chip !pr-1 !cursor-default ${stockedCls}`}>
                      <button type="button" onClick={onTap} className="cursor-pointer min-h-0">
                        {stocked ? '✓ ' : '+ '}
                        {name}
                      </button>
                      <button
                        type="button"
                        onClick={() => void removeQuickFridgePick(selectedZone, name)}
                        aria-label={`移除常用项 ${name}`}
                        className="w-7 h-7 min-h-0 rounded-full inline-flex items-center justify-center text-chili hover:bg-chili-tint cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </span>
                  ) : (
                    <button key={name} type="button" onClick={onTap} className={`chip ${stockedCls}`}>
                      {stocked ? '✓ ' : '+ '}
                      {name}
                    </button>
                  )
                })}
                <button
                  type="button"
                  aria-pressed={editingFridgePresets}
                  onClick={() => setEditingFridgePresets(v => !v)}
                  className="chip !border-dashed !bg-transparent !text-ink-muted hover:!text-rim"
                >
                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{editingFridgePresets ? '完成' : '编辑常用'}</span>
                </button>
              </div>
            </div>

            {editingFridgePresets && (
              <div className="flex flex-wrap items-center gap-2">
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
                  aria-label={`新增${selectedZone}常用项`}
                  className="field flex-1 min-w-36"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newFridgePreset.trim()) {
                      void addQuickFridgePick(selectedZone, newFridgePreset)
                      setNewFridgePreset('')
                    }
                  }}
                  className="btn btn-quiet btn-sm"
                >
                  添加
                </button>
                <button
                  type="button"
                  onClick={() => void resetDefaultQuickFridgePicks(selectedZone)}
                  className="btn btn-sm text-ink-muted hover:text-rim"
                >
                  恢复默认
                </button>
              </div>
            )}
          </aside>

          <div className="flex flex-col gap-8 lg:col-start-1 lg:row-start-1 min-w-0">
            {/* Three compartments */}
            <div className="flex flex-col gap-3">
              {fridgeItems.length === 0 && (
                <p className="m-0 text-sm text-ink-muted">
                  冰箱是空的。点上面的常用食材，一下就能放进去。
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
