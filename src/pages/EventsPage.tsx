import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  Archive,
  CalendarHeart,
  Copy,
  Link2,
  Lock,
  Minus,
  Plus,
  RefreshCw,
  ShoppingBasket,
  Trash2,
  Unlock,
  UtensilsCrossed,
} from 'lucide-react'
import { deviceAdapter } from '@/adapters/device'
import AppShell from '@/components/AppShell'
import MealDatePicker from '@/components/MealDatePicker'
import ModalDialog from '@/components/ModalDialog'
import { useAuthStore } from '@/stores/authStore'
import { useKitchenStore } from '@/stores/kitchenStore'
import { useRecipeStore } from '@/stores/recipeStore'
import { toast } from '@/stores/toastStore'

function tomorrowIso(): string {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export default function EventsPage() {
  const navigate = useNavigate()
  const recipes = useRecipeStore(s => s.recipes)
  const friendTaboos = useAuthStore(s => s.friendTaboos)

  const events = useKitchenStore(s => s.events)
  const activeEvent = useKitchenStore(s => s.getActiveEvent())
  const getActiveEventTabooSummary = useKitchenStore(s => s.getActiveEventTabooSummary)
  const tabooSummary = useMemo(
    () => getActiveEventTabooSummary(),
    [getActiveEventTabooSummary, activeEvent, recipes, friendTaboos],
  )
  const selectEvent = useKitchenStore(s => s.selectEvent)
  const createEvent = useKitchenStore(s => s.createEvent)
  const setEventStatus = useKitchenStore(s => s.setEventStatus)
  const cloneEventAsNew = useKitchenStore(s => s.cloneEventAsNew)
  const deleteEvent = useKitchenStore(s => s.deleteEvent)
  const adjustDishPortions = useKitchenStore(s => s.adjustDishPortions)
  const updateDishOrderInfo = useKitchenStore(s => s.updateDishOrderInfo)
  const removeDishFromEvent = useKitchenStore(s => s.removeDishFromEvent)
  const rebuildShoppingFromEvent = useKitchenStore(s => s.rebuildShoppingFromEvent)
  const buildInviteUrl = useKitchenStore(s => s.buildInviteUrl)
  const buildEventShareText = useKitchenStore(s => s.buildEventShareText)
  const refreshFromCloud = useKitchenStore(s => s.refreshFromCloud)

  const [createOpen, setCreateOpen] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newDate, setNewDate] = useState(tomorrowIso())
  const [newGuests, setNewGuests] = useState(4)

  const [editingNoteId, setEditingNoteId] = useState<string | null>(null)
  const [noteDraft, setNoteDraft] = useState('')
  const [ordererDraft, setOrdererDraft] = useState('')

  const recipeMap = useMemo(() => new Map(recipes.map(r => [r.id, r])), [recipes])
  const ongoingEvents = useMemo(() => events.filter(e => e.status !== 'done'), [events])
  const archivedEvents = useMemo(() => events.filter(e => e.status === 'done'), [events])

  const handleCreate = async () => {
    if (!newTitle.trim()) {
      toast('请填写饭局名称', 'error')
      return
    }
    await createEvent({ title: newTitle, mealDate: newDate, headcount: newGuests })
    setNewTitle('')
    setCreateOpen(false)
    toast('新饭局已创建，快发给群友点菜吧', 'success')
  }

  const handleCopyInviteLink = async () => {
    const url = buildInviteUrl(activeEvent?.id)
    const ok = await deviceAdapter.copyText(url)
    toast(ok ? '点菜网页链接已复制，可直接发微信群' : '复制失败', ok ? 'success' : 'error')
  }

  const handleCopyShareText = async () => {
    const text = buildEventShareText(activeEvent?.id)
    const ok = await deviceAdapter.copyText(text)
    toast(ok ? '饭局邀约文案与链接已复制' : '复制失败', ok ? 'success' : 'error')
  }

  const handleGenerateShopping = () => {
    if (!activeEvent || activeEvent.orderedDishes.length === 0) {
      toast('请先给饭局点几道菜')
      return
    }
    rebuildShoppingFromEvent(activeEvent.id)
    toast('已按本场饭局生成买菜清单', 'success')
    navigate('/kitchen')
  }

  return (
    <AppShell>
      {/* Top header */}
      <header className="flex items-center justify-between gap-2 mb-4">
        <div>
          <h1 className="text-xl font-bold text-ink m-0">饭局与群友点菜</h1>
          <p className="text-xs text-ink-muted m-0 mt-0.5">
            发一条网页链接到微信群，好友免安装直接点菜、附议和填忌口
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void refreshFromCloud().then(() => toast('已拉取好友最新点菜'))}
            aria-label="刷新饭局"
            className="w-10 h-10 rounded-xl bg-surface border border-border-warm text-ink-muted flex items-center justify-center cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl bg-hearth hover:bg-hearth-hover text-white text-sm font-semibold shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>建新局</span>
          </button>
        </div>
      </header>

      {/* Event switcher chips */}
      {ongoingEvents.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-3 thin-scroll">
          {ongoingEvents.map(evt => (
            <button
              key={evt.id}
              type="button"
              onClick={() => void selectEvent(evt.id)}
              className={`px-3.5 py-2 rounded-xl border text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                activeEvent?.id === evt.id
                  ? 'bg-hearth text-white border-hearth'
                  : 'bg-surface text-ink border-border-warm hover:border-hearth/40'
              }`}
            >
              <span>{evt.title}</span>
              <span className="text-xs opacity-80 tabular-nums">({evt.orderedDishes.length})</span>
            </button>
          ))}
        </div>
      )}

      {!activeEvent ? (
        <div className="bg-surface border border-border-warm rounded-2xl p-10 text-center">
          <CalendarHeart className="w-10 h-10 text-ink-muted/40 mx-auto mb-2" aria-hidden="true" />
          <div className="text-base font-bold text-ink">还没有进行中的饭局</div>
          <p className="text-sm text-ink-muted mt-1 mb-4">
            新建一场周末小聚，生成网页链接发到微信群即可邀请大家一起点菜。
          </p>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="px-5 py-2.5 rounded-xl bg-hearth text-white text-sm font-semibold cursor-pointer"
          >
            立即建一场饭局
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {/* Active event summary card */}
          <section className="bg-surface rounded-2xl p-4 sm:p-5 border border-border-warm">
            <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-lg font-bold text-ink m-0">{activeEvent.title}</h2>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                      activeEvent.status === 'open'
                        ? 'bg-sage-tint text-sage'
                        : activeEvent.status === 'locked'
                          ? 'bg-amber-tint text-amber-shelf'
                          : 'bg-surface-subtle text-ink-muted'
                    }`}
                  >
                    {activeEvent.status === 'open'
                      ? '点菜中'
                      : activeEvent.status === 'locked'
                        ? '已截单'
                        : '已归档'}
                  </span>
                </div>
                <div className="text-xs text-ink-muted mt-1 tabular-nums">
                  日期：{activeEvent.mealDate} · 预计 {activeEvent.headcount || 4} 人 · 已点{' '}
                  {activeEvent.orderedDishes.length} 道菜
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {activeEvent.status === 'open' && (
                  <button
                    type="button"
                    onClick={() => void setEventStatus(activeEvent.id, 'locked')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-tint text-amber-shelf text-xs font-semibold cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>截单</span>
                  </button>
                )}
                {activeEvent.status === 'locked' && (
                  <button
                    type="button"
                    onClick={() => void setEventStatus(activeEvent.id, 'open')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-sage-tint text-sage text-xs font-semibold cursor-pointer"
                  >
                    <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>重开点菜</span>
                  </button>
                )}
                {activeEvent.status !== 'done' && (
                  <button
                    type="button"
                    onClick={() => void setEventStatus(activeEvent.id, 'done')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-surface-subtle text-ink-muted text-xs font-semibold cursor-pointer"
                  >
                    <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>归档</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void deleteEvent(activeEvent.id)}
                  aria-label="删除该饭局"
                  className="w-8 h-8 rounded-xl bg-red-50 text-red-600 flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Action buttons */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => navigate('/events/match')}
                disabled={activeEvent.status !== 'open'}
                className="py-2.5 px-3 rounded-xl bg-hearth text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
              >
                <UtensilsCrossed className="w-4 h-4" aria-hidden="true" />
                <span>去选菜</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyInviteLink()}
                className="py-2.5 px-3 rounded-xl bg-hearth-tint text-hearth border border-hearth/25 text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Link2 className="w-4 h-4" aria-hidden="true" />
                <span>复制点菜链接</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyShareText()}
                className="py-2.5 px-3 rounded-xl bg-surface-subtle text-ink border border-border-warm text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-4 h-4" aria-hidden="true" />
                <span>复制群邀约</span>
              </button>
              <button
                type="button"
                onClick={handleGenerateShopping}
                className="py-2.5 px-3 rounded-xl bg-sage text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ShoppingBasket className="w-4 h-4" aria-hidden="true" />
                <span>生成买菜清单</span>
              </button>
            </div>
          </section>

          {/* Taboo conflict alert */}
          {tabooSummary.length > 0 && (
            <section className="bg-red-50 border border-red-200 rounded-2xl p-4 flex flex-col gap-2">
              <div className="flex items-center gap-2 text-red-700 font-bold text-sm">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>检测到 {tabooSummary.length} 道菜与好友忌口冲突</span>
              </div>
              <div className="flex flex-col gap-1">
                {tabooSummary.map(item => (
                  <div key={item.recipeId} className="text-xs text-red-800">
                    <strong>{item.recipeTitle}</strong>：
                    {item.hits.map(h => `${h.ruleText}（含 ${h.matchedItems.join('、')}）`).join('；')}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Ordered dishes list */}
          <section className="bg-surface rounded-2xl p-4 border border-border-warm">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-ink m-0 tabular-nums">
                本场菜单（{activeEvent.orderedDishes.length}）
              </h3>
            </div>

            {activeEvent.orderedDishes.length === 0 ? (
              <div className="py-8 text-center text-sm text-ink-muted">
                菜单还是空的，点击「去选菜」或把点菜链接发给好友吧。
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {activeEvent.orderedDishes.map((dish) => {
                  const recipe = recipeMap.get(dish.recipeId)
                  const conflict = tabooSummary.find(c => c.recipeId === dish.recipeId)
                  return (
                    <div
                      key={dish.recipeId}
                      className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
                        conflict
                          ? 'bg-red-50/50 border-red-200'
                          : 'bg-canvas border-border-warm/80'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => navigate(`/recipes/${dish.recipeId}`)}
                            className="text-base font-bold text-ink hover:text-hearth text-left cursor-pointer min-h-0"
                          >
                            {recipe?.title || dish.recipeId}
                          </button>
                          {conflict && (
                            <span className="px-2 py-0.5 rounded-md bg-red-100 text-red-700 text-[11px] font-bold">
                              忌口冲突
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-ink-muted mt-1 flex flex-wrap items-center gap-2">
                          <span>点菜人：{dish.orderedBy}</span>
                          {dish.note && (
                            <span className="px-2 py-0.5 rounded-md bg-surface border border-border-warm text-ink">
                              备注：{dish.note}
                            </span>
                          )}
                          {activeEvent.status === 'open' && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingNoteId(dish.recipeId)
                                setOrdererDraft(dish.orderedBy)
                                setNoteDraft(dish.note || '')
                              }}
                              className="text-hearth hover:underline cursor-pointer min-h-0"
                            >
                              改备注
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="inline-flex items-center gap-1 bg-surface border border-border-warm rounded-xl p-0.5">
                          <button
                            type="button"
                            disabled={activeEvent.status !== 'open' || (dish.portions || 1) <= 1}
                            onClick={() => void adjustDishPortions(dish.recipeId, -1)}
                            aria-label="减少份数"
                            className="w-7 h-7 rounded-lg flex items-center justify-center text-ink disabled:opacity-35 cursor-pointer min-h-0"
                          >
                            <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <span className="px-2 text-xs font-bold tabular-nums text-ink">
                            ×{dish.portions || 1}份
                          </span>
                          <button
                            type="button"
                            disabled={activeEvent.status !== 'open'}
                            onClick={() => void adjustDishPortions(dish.recipeId, 1)}
                            aria-label="增加份数"
                            className="w-7 h-7 rounded-lg flex items-center justify-center text-ink disabled:opacity-35 cursor-pointer min-h-0"
                          >
                            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>

                        {activeEvent.status === 'open' && (
                          <button
                            type="button"
                            onClick={() => void removeDishFromEvent(dish.recipeId)}
                            aria-label="移出菜单"
                            className="w-8 h-8 rounded-lg text-ink-muted hover:text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>

          {/* Archived history */}
          {archivedEvents.length > 0 && (
            <section className="bg-surface rounded-2xl p-4 border border-border-warm">
              <h3 className="text-sm font-bold text-ink-muted m-0 mb-2.5">
                历史归档饭局（{archivedEvents.length}）
              </h3>
              <div className="flex flex-col gap-2">
                {archivedEvents.map(evt => (
                  <div
                    key={evt.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-canvas border border-border-warm/70 text-sm"
                  >
                    <button
                      type="button"
                      onClick={() => void selectEvent(evt.id)}
                      className="text-left font-semibold text-ink hover:text-hearth cursor-pointer min-h-0"
                    >
                      {evt.title}{' '}
                      <span className="text-xs text-ink-muted font-normal tabular-nums">
                        {evt.mealDate} · {evt.orderedDishes.length} 道
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void cloneEventAsNew(evt.id).then(() => toast('已复刻为新饭局', 'success'))}
                      className="px-2.5 py-1 rounded-lg bg-hearth-tint text-hearth text-xs font-semibold cursor-pointer min-h-0"
                    >
                      复刻一局
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Create Event Modal */}
      <ModalDialog
        open={createOpen}
        title="新建一场饭局"
        onClose={() => setCreateOpen(false)}
        maxWidthClass="max-w-sm"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void handleCreate()
          }}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-ink-muted">饭局主题</label>
            <input
              type="text"
              value={newTitle}
              onChange={e => setNewTitle(e.target.value)}
              placeholder="饭局名称"
              autoFocus
              className="w-full px-3.5 py-2.5 rounded-xl bg-surface-subtle border border-border-warm text-sm text-ink focus:outline-none focus:border-hearth"
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-ink-muted">聚餐日期</label>
              <MealDatePicker value={newDate} onChange={setNewDate} />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-ink-muted">预计人数</label>
              <div className="inline-flex items-center gap-2 bg-surface-subtle border border-border-warm rounded-xl px-2 py-1">
                <button
                  type="button"
                  onClick={() => setNewGuests(g => Math.max(1, g - 1))}
                  className="w-7 h-7 rounded-lg bg-surface text-ink flex items-center justify-center cursor-pointer min-h-0"
                >
                  <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <span className="text-sm font-bold tabular-nums w-8 text-center">{newGuests}</span>
                <button
                  type="button"
                  onClick={() => setNewGuests(g => Math.min(30, g + 1))}
                  className="w-7 h-7 rounded-lg bg-surface text-ink flex items-center justify-center cursor-pointer min-h-0"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-hearth text-white font-bold text-sm cursor-pointer"
          >
            创建饭局
          </button>
        </form>
      </ModalDialog>

      {/* Edit dish note modal */}
      <ModalDialog
        open={Boolean(editingNoteId)}
        title="修改点菜备注"
        onClose={() => setEditingNoteId(null)}
        maxWidthClass="max-w-sm"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (editingNoteId) {
              void updateDishOrderInfo(editingNoteId, {
                orderedBy: ordererDraft,
                note: noteDraft,
              })
              setEditingNoteId(null)
              toast('备注已更新', 'success')
            }
          }}
          className="flex flex-col gap-3"
        >
          <input
            type="text"
            value={ordererDraft}
            onChange={e => setOrdererDraft(e.target.value)}
            placeholder="点菜人"
            className="w-full px-3.5 py-2.5 rounded-xl bg-surface-subtle border border-border-warm text-sm text-ink"
          />
          <input
            type="text"
            value={noteDraft}
            onChange={e => setNoteDraft(e.target.value)}
            placeholder="口味要求或备注"
            autoFocus
            className="w-full px-3.5 py-2.5 rounded-xl bg-surface-subtle border border-border-warm text-sm text-ink"
          />
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-hearth text-white font-bold text-sm cursor-pointer"
          >
            保存
          </button>
        </form>
      </ModalDialog>
    </AppShell>
  )
}
