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
  X,
} from 'lucide-react'
import { deviceAdapter } from '@/adapters/device'
import { formatMealDate } from '@/core/formatDate'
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
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [noteDraft, setNoteDraft] = useState('')
  const [ordererDraft, setOrdererDraft] = useState('')

  const recipeMap = useMemo(() => new Map(recipes.map(r => [r.id, r])), [recipes])
  const ongoingEvents = useMemo(() => events.filter(e => e.status !== 'done'), [events])
  const archivedEvents = useMemo(() => events.filter(e => e.status === 'done'), [events])

  const handleCreate = async () => {
    if (!newTitle.trim()) {
      toast('给饭局起个名字', 'error')
      return
    }
    await createEvent({ title: newTitle, mealDate: newDate, headcount: newGuests })
    setNewTitle('')
    setCreateOpen(false)
    toast('饭局已新建，把点菜链接发到群里吧', 'success')
  }

  const handleCopyInviteLink = async () => {
    const url = buildInviteUrl(activeEvent?.id)
    const ok = await deviceAdapter.copyText(url)
    toast(ok ? '点菜链接已复制，粘贴到微信群就行' : '复制失败，请长按链接手动复制', ok ? 'success' : 'error')
  }

  const handleCopyShareText = async () => {
    const text = buildEventShareText(activeEvent?.id)
    const ok = await deviceAdapter.copyText(text)
    toast(ok ? '邀请文案和链接已复制' : '复制失败，请稍后再试', ok ? 'success' : 'error')
  }

  const handleGenerateShopping = () => {
    if (!activeEvent || activeEvent.orderedDishes.length === 0) {
      toast('先给饭局点几道菜')
      return
    }
    rebuildShoppingFromEvent(activeEvent.id)
    toast('已按本场饭局生成买菜清单', 'success')
    navigate('/kitchen')
  }

  const statusLabel = (st: string) => (st === 'open' ? '点菜中' : st === 'locked' ? '已截单' : '已归档')

  return (
    <AppShell>
      <header className="flex items-center justify-between gap-2 pt-1 mb-1">
        <h1 className="font-display text-[2rem] leading-none text-rim m-0 lg:text-[2.25rem]">饭局</h1>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => void refreshFromCloud().then(() => toast('已拉取朋友们的最新点菜'))}
            aria-label="刷新饭局"
            className="icon-btn"
          >
            <RefreshCw className="w-5 h-5" aria-hidden="true" />
          </button>
          <button type="button" onClick={() => setCreateOpen(true)} className="btn btn-primary ml-1.5">
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>新饭局</span>
          </button>
        </div>
      </header>
      <p className="text-sm text-ink-muted m-0 mb-4 max-w-[36em]">
        把点菜链接发到微信群，朋友不用装 App 就能点菜、附议、报忌口。
      </p>

      {ongoingEvents.length > 1 && (
        <div role="group" aria-label="切换饭局" className="flex gap-1.5 overflow-x-auto no-scrollbar mb-3 -mx-4 px-4 sm:mx-0 sm:px-0">
          {ongoingEvents.map(evt => (
            <button
              key={evt.id}
              type="button"
              aria-pressed={activeEvent?.id === evt.id}
              onClick={() => void selectEvent(evt.id)}
              className="chip"
            >
              <span>{evt.title}</span>
              <span className="tabular-nums opacity-70">{evt.orderedDishes.length}</span>
            </button>
          ))}
        </div>
      )}

      {!activeEvent ? (
        <div className="py-16 text-center">
          <CalendarHeart className="w-11 h-11 text-rim/30 mx-auto mb-3" aria-hidden="true" />
          <p className="font-display text-2xl text-ink m-0">还没有饭局</p>
          <p className="text-sm text-ink-muted mt-2 mb-5">建一场周末小聚，把链接发到群里，大家一起点菜。</p>
          <button type="button" onClick={() => setCreateOpen(true)} className="btn btn-primary">
            <Plus className="w-4 h-4" aria-hidden="true" />
            新建饭局
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* The order slip */}
          <article className="lg:col-span-8 rounded-2xl bg-surface border border-line overflow-hidden">
            <header className="bg-rim text-white px-5 pt-4 pb-5">
              <div className="flex items-start justify-between gap-3">
                <h2 className="font-display text-[1.875rem] leading-tight m-0">{activeEvent.title}</h2>
                <span
                  className={`shrink-0 mt-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold ${
                    activeEvent.status === 'open'
                      ? 'bg-white text-rim'
                      : activeEvent.status === 'locked'
                        ? 'bg-amber-tint text-amber-shelf'
                        : 'bg-white/20 text-white'
                  }`}
                >
                  {statusLabel(activeEvent.status)}
                </span>
              </div>
              <dl className="flex flex-wrap gap-x-6 gap-y-1 mt-3 mb-0 text-sm tabular-nums">
                <div className="flex gap-1.5">
                  <dt className="text-white/65">日期</dt>
                  <dd className="m-0 font-semibold">{formatMealDate(activeEvent.mealDate)} {activeEvent.mealSlot}</dd>
                </div>
                <div className="flex gap-1.5">
                  <dt className="text-white/65">人数</dt>
                  <dd className="m-0 font-semibold">{activeEvent.headcount || 4} 人</dd>
                </div>
                <div className="flex gap-1.5">
                  <dt className="text-white/65">已点</dt>
                  <dd className="m-0 font-semibold">{activeEvent.orderedDishes.length} 道</dd>
                </div>
              </dl>
            </header>

            {tabooSummary.length > 0 && (
              <div role="alert" className="px-5 py-3.5 bg-chili-tint border-b border-chili/20 text-chili">
                <p className="m-0 flex items-center gap-2 font-bold text-sm">
                  <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  {tabooSummary.length} 道菜碰到了朋友的忌口
                </p>
                <ul className="list-none m-0 mt-1.5 p-0 pl-6 flex flex-col gap-0.5 text-[0.8125rem]">
                  {tabooSummary.map(item => (
                    <li key={item.recipeId}>
                      <strong>{item.recipeTitle}</strong>：
                      {item.hits.map(h => `${h.ruleText}（含${h.matchedItems.join('、')}）`).join('；')}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Dish lines */}
            <div className="px-5">
              <h3 className="sr-only">本场菜单（{activeEvent.orderedDishes.length}）</h3>
              {activeEvent.orderedDishes.length === 0 ? (
                <p className="py-10 text-center text-sm text-ink-muted m-0">
                  菜单还是空的。去菜本里选几道，或者先把点菜链接发到群里。
                </p>
              ) : (
                <ul className="list-none m-0 p-0">
                  {activeEvent.orderedDishes.map((dish) => {
                    const recipe = recipeMap.get(dish.recipeId)
                    const conflict = tabooSummary.find(c => c.recipeId === dish.recipeId)
                    const editable = activeEvent.status === 'open'
                    return (
                      <li
                        key={dish.recipeId}
                        className="py-3.5 border-b border-line last:border-b-0 flex items-center gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() => navigate(`/recipes/${dish.recipeId}`)}
                              className={`font-display text-[1.3125rem] leading-tight text-left cursor-pointer min-h-0 hover:text-rim ${
                                conflict ? 'text-chili' : 'text-ink'
                              }`}
                            >
                              {recipe?.title || dish.recipeId}
                            </button>
                            {conflict && (
                              <span className="inline-flex items-center gap-1 text-[0.6875rem] font-bold text-chili">
                                <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                                忌口
                              </span>
                            )}
                          </div>
                          <div className="text-[0.8125rem] text-ink-muted mt-0.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                            <span>{dish.orderedBy} 点的</span>
                            {dish.note && <span className="text-ink">“{dish.note}”</span>}
                            {editable && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingNoteId(dish.recipeId)
                                  setOrdererDraft(dish.orderedBy)
                                  setNoteDraft(dish.note || '')
                                }}
                                className="text-rim font-semibold cursor-pointer min-h-0 hover:underline"
                              >
                                {dish.note ? '改备注' : '加备注'}
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center shrink-0 rounded-full border-[1.5px] border-line">
                          <button
                            type="button"
                            disabled={!editable || (dish.portions || 1) <= 1}
                            onClick={() => void adjustDishPortions(dish.recipeId, -1)}
                            aria-label="减少份数"
                            className="w-9 h-9 min-h-0 rounded-full flex items-center justify-center text-ink disabled:opacity-30 cursor-pointer hover:bg-surface-subtle"
                          >
                            <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <span className="min-w-8 text-center font-display text-lg leading-none tabular-nums text-ink" aria-label={`${dish.portions || 1} 份`}>
                            ×{dish.portions || 1}
                          </span>
                          <button
                            type="button"
                            disabled={!editable}
                            onClick={() => void adjustDishPortions(dish.recipeId, 1)}
                            aria-label="增加份数"
                            className="w-9 h-9 min-h-0 rounded-full flex items-center justify-center text-ink disabled:opacity-30 cursor-pointer hover:bg-surface-subtle"
                          >
                            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>

                        {editable && (
                          <button
                            type="button"
                            onClick={() => void removeDishFromEvent(dish.recipeId)}
                            aria-label={`移出菜单：${recipe?.title || ''}`}
                            className="icon-btn !w-9 !h-9 -mr-2 text-ink-muted hover:!text-chili"
                          >
                            <X className="w-4 h-4" aria-hidden="true" />
                          </button>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>

            {/* Slip foot: status controls */}
            <footer className="px-5 py-3 bg-surface-subtle border-t border-line flex flex-wrap items-center gap-x-1 gap-y-1">
              {activeEvent.status === 'open' && (
                <button
                  type="button"
                  onClick={() => void setEventStatus(activeEvent.id, 'locked')}
                  className="btn btn-sm !px-3 text-ink hover:text-amber-shelf"
                >
                  <Lock className="w-4 h-4" aria-hidden="true" />
                  截单
                </button>
              )}
              {activeEvent.status === 'locked' && (
                <button
                  type="button"
                  onClick={() => void setEventStatus(activeEvent.id, 'open')}
                  className="btn btn-sm !px-3 text-glaze"
                >
                  <Unlock className="w-4 h-4" aria-hidden="true" />
                  重新开放点菜
                </button>
              )}
              {activeEvent.status !== 'done' && (
                <button
                  type="button"
                  onClick={() => void setEventStatus(activeEvent.id, 'done')}
                  className="btn btn-sm !px-3 text-ink"
                >
                  <Archive className="w-4 h-4" aria-hidden="true" />
                  归档
                </button>
              )}
              <button
                type="button"
                onClick={() => setConfirmDeleteId(activeEvent.id)}
                className="btn btn-sm !px-3 text-chili ml-auto"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                删除饭局
              </button>
            </footer>
          </article>

          {/* Next steps */}
          <aside className="lg:col-span-4 lg:sticky lg:top-4 flex flex-col gap-5">
            <section aria-labelledby="share-heading">
              <h2 id="share-heading" className="text-base font-bold text-ink m-0 mb-1">发到微信群</h2>
              <p className="text-[0.8125rem] text-ink-muted m-0 mb-3">朋友点开链接就能点菜，不用安装。</p>
              <div className="grid grid-cols-2 lg:grid-cols-1 gap-2">
                <button type="button" onClick={() => void handleCopyInviteLink()} className="btn btn-primary">
                  <Link2 className="w-4 h-4" aria-hidden="true" />
                  复制点菜链接
                </button>
                <button type="button" onClick={() => void handleCopyShareText()} className="btn btn-quiet">
                  <Copy className="w-4 h-4" aria-hidden="true" />
                  复制邀请文案
                </button>
              </div>
            </section>

            <section aria-labelledby="next-heading">
              <h2 id="next-heading" className="text-base font-bold text-ink m-0 mb-3">接下来</h2>
              <div className="grid grid-cols-2 lg:grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => navigate('/events/match')}
                  disabled={activeEvent.status !== 'open'}
                  className="btn btn-quiet"
                >
                  <UtensilsCrossed className="w-4 h-4" aria-hidden="true" />
                  去选菜
                </button>
                <button type="button" onClick={handleGenerateShopping} className="btn btn-glaze">
                  <ShoppingBasket className="w-4 h-4" aria-hidden="true" />
                  生成买菜清单
                </button>
              </div>
            </section>

            {archivedEvents.length > 0 && (
              <section aria-labelledby="archive-heading">
                <h2 id="archive-heading" className="text-base font-bold text-ink m-0 mb-1 tabular-nums">
                  办过的饭局
                </h2>
                <ul className="list-none m-0 p-0">
                  {archivedEvents.map(evt => (
                    <li key={evt.id} className="flex items-center justify-between gap-2 py-2.5 border-b border-line last:border-b-0">
                      <button
                        type="button"
                        onClick={() => void selectEvent(evt.id)}
                        className="text-left min-w-0 cursor-pointer min-h-0"
                      >
                        <span className="block font-semibold text-ink truncate hover:text-rim">{evt.title}</span>
                        <span className="block text-xs text-ink-muted tabular-nums">
                          {formatMealDate(evt.mealDate)}，{evt.orderedDishes.length} 道菜
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void cloneEventAsNew(evt.id).then(() => toast('已按这桌菜新建饭局', 'success'))}
                        className="btn btn-sm btn-quiet shrink-0"
                      >
                        再办一次
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </aside>
        </div>
      )}

      <ModalDialog
        open={Boolean(confirmDeleteId)}
        title="删除这场饭局？"
        onClose={() => setConfirmDeleteId(null)}
        maxWidthClass="max-w-sm"
      >
        <div className="flex flex-col gap-4">
          <p className="text-[0.9375rem] text-ink m-0">点过的菜和朋友的附议都会一起删除，不能恢复。</p>
          <div className="grid grid-cols-2 gap-2.5">
            <button type="button" autoFocus onClick={() => setConfirmDeleteId(null)} className="btn btn-quiet">
              取消
            </button>
            <button
              type="button"
              onClick={() => {
                if (confirmDeleteId) void deleteEvent(confirmDeleteId)
                setConfirmDeleteId(null)
                toast('饭局已删除')
              }}
              className="btn btn-danger"
            >
              删除饭局
            </button>
          </div>
        </div>
      </ModalDialog>

      {/* Create Event Modal */}
      <ModalDialog
        open={createOpen}
        title="新饭局"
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
            <label htmlFor="new-event-title" className="text-sm font-semibold text-ink">叫什么</label>
            <input
              id="new-event-title"
              type="text"
              value={newTitle}
              onChange={e => setNewTitle(e.target.value)}
              placeholder="比如：周六老同学小聚"
              autoFocus
              className="field"
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold text-ink">哪天吃</span>
              <MealDatePicker value={newDate} onChange={setNewDate} />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold text-ink">几个人</span>
              <div className="inline-flex items-center rounded-full border-[1.5px] border-line bg-surface">
                <button
                  type="button"
                  onClick={() => setNewGuests(g => Math.max(1, g - 1))}
                  aria-label="少一个人"
                  className="w-10 h-10 rounded-full text-ink flex items-center justify-center cursor-pointer hover:bg-surface-subtle"
                >
                  <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <span className="font-display text-xl leading-none tabular-nums w-8 text-center" aria-live="polite">{newGuests}</span>
                <button
                  type="button"
                  onClick={() => setNewGuests(g => Math.min(30, g + 1))}
                  aria-label="多一个人"
                  className="w-10 h-10 rounded-full text-ink flex items-center justify-center cursor-pointer hover:bg-surface-subtle"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          <button type="submit" className="btn btn-primary w-full">
            新建饭局
          </button>
        </form>
      </ModalDialog>

      {/* Edit dish note modal */}
      <ModalDialog
        open={Boolean(editingNoteId)}
        title="点菜备注"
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
              toast('备注已保存', 'success')
            }
          }}
          className="flex flex-col gap-3"
        >
          <input
            type="text"
            value={ordererDraft}
            onChange={e => setOrdererDraft(e.target.value)}
            placeholder="谁点的"
            aria-label="点菜人"
            className="field"
          />
          <input
            type="text"
            value={noteDraft}
            onChange={e => setNoteDraft(e.target.value)}
            placeholder="口味要求，比如少辣"
            aria-label="备注"
            autoFocus
            className="field"
          />
          <button type="submit" className="btn btn-primary w-full">
            保存备注
          </button>
        </form>
      </ModalDialog>
    </AppShell>
  )
}
