import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Check, Plus, RefreshCw, Search, ShieldAlert, UtensilsCrossed } from 'lucide-react'
import { repository } from '@/adapters/repository'
import AppShell from '@/components/AppShell'
import ModalDialog from '@/components/ModalDialog'
import { countPrepBowls } from '@/core/parser'
import { useAuthStore } from '@/stores/authStore'
import { toast } from '@/stores/toastStore'
import type { MealEvent, OrderedDish, Recipe } from '@/types/domain'

export default function InvitePage() {
  const [searchParams] = useSearchParams()
  const eventId = searchParams.get('eventId') || ''
  const token = searchParams.get('token') || ''

  const savedNickname = useAuthStore(s => s.dinerNickname)
  const setDinerNickname = useAuthStore(s => s.setDinerNickname)

  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')
  const [event, setEvent] = useState<MealEvent | null>(null)
  const [recipes, setRecipes] = useState<Recipe[]>([])
  const [tags, setTags] = useState<string[]>([])
  const [taboos, setTaboos] = useState<string[]>([])

  const [nickname, setNickname] = useState(savedNickname || '')
  const [nicknameModalOpen, setNicknameModalOpen] = useState(!savedNickname)
  const [selectedTag, setSelectedTag] = useState('')
  const [keyword, setKeyword] = useState('')
  const [previewRecipe, setPreviewRecipe] = useState<Recipe | null>(null)

  const [tabooInput, setTabooInput] = useState('')
  const [tabooOpen, setTabooOpen] = useState(false)

  const loadInvite = async () => {
    setLoading(true)
    setErrorMsg('')
    const res = await repository.enterEventInvite(eventId, token, nickname)
    if (!res.ok) {
      setErrorMsg(res.message || '该聚餐邀约链接已失效，请联系主理人获取最新链接')
      setLoading(false)
      return
    }
    setEvent(res.event || null)
    setRecipes((res.recipes || []).filter(r => !r.isDraft))
    setTags(res.tags || [])
    setTaboos(res.friendTaboos || [])
    setLoading(false)
  }

  useEffect(() => {
    void loadInvite()
  }, [eventId, token])

  const orderedMap = useMemo(() => {
    const m = new Map<string, OrderedDish>()
    for (const d of event?.orderedDishes || []) {
      m.set(d.recipeId, d)
    }
    return m
  }, [event])

  const filteredRecipes = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    return recipes.filter((r) => {
      if (selectedTag && !r.tags.includes(selectedTag)) return false
      if (!q) return true
      return r.title.toLowerCase().includes(q) || r.tags.some(t => t.toLowerCase().includes(q))
    })
  }, [recipes, selectedTag, keyword])

  const isOrderedByMe = (dish?: OrderedDish) => {
    if (!dish || !nickname.trim()) return false
    return dish.orderedBy
      .split('、')
      .map(s => s.trim())
      .includes(nickname.trim())
  }

  const handleTapOrder = async (recipeId: string) => {
    if (!event) return
    if (!nickname.trim()) {
      setNicknameModalOpen(true)
      return
    }
    const res = await repository.friendMutateOrder({
      eventId: event.id,
      inviteToken: token,
      op: 'orderOrSecond',
      recipeId,
      orderedBy: nickname.trim(),
    })
    if (!res.ok) {
      toast(res.message || '点菜失败', 'error')
      return
    }
    if (res.event) setEvent(res.event)
    toast('已更新菜单', 'success')
  }

  const handleSubmitTaboo = async () => {
    if (!event || !tabooInput.trim()) return
    const who = nickname.trim() || '好友'
    const rule = tabooInput.includes('：') || tabooInput.includes(':')
      ? tabooInput.trim()
      : `${who}：${tabooInput.trim()}`
    const res = await repository.friendMutateOrder({
      eventId: event.id,
      inviteToken: token,
      op: 'addTaboo',
      tabooRule: rule,
      orderedBy: who,
    })
    if (!res.ok) {
      toast(res.message || '提交忌口失败', 'error')
      return
    }
    if (res.friendTaboos) setTaboos(res.friendTaboos)
    setTabooInput('')
    setTabooOpen(false)
    toast('忌口已同步给主理人', 'success')
  }

  return (
    <AppShell hideNav>
      <div className="max-w-4xl mx-auto pb-12">
        {loading ? (
          <div className="py-20 text-center text-sm text-ink-muted">正在进入黎哇厨房点菜...</div>
        ) : errorMsg ? (
          <div className="bg-surface border border-red-200 rounded-2xl p-8 text-center mt-8">
            <ShieldAlert className="w-10 h-10 text-red-500 mx-auto mb-3" aria-hidden="true" />
            <h1 className="text-lg font-bold text-ink m-0 mb-2">无法打开本次聚餐邀约</h1>
            <p className="text-sm text-ink-muted m-0">{errorMsg}</p>
          </div>
        ) : (
          <>
            {/* Event banner */}
            <header className="bg-surface border border-border-warm rounded-2xl p-4 sm:p-5 mb-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <img src="/icon.svg" alt="黎哇厨房" className="w-7 h-7 rounded-lg" />
                    <h1 className="text-lg sm:text-xl font-bold text-ink m-0">
                      {event?.title || '黎哇厨房聚餐点菜'}
                    </h1>
                  </div>
                  <p className="text-xs text-ink-muted mt-1 mb-0 tabular-nums">
                    {event?.mealDate} · {event?.status === 'open' ? '点菜开放中' : '主理人已截单'} · 已点{' '}
                    {event?.orderedDishes.length || 0} 道菜
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setNicknameModalOpen(true)}
                    className="px-3 py-1.5 rounded-xl bg-surface-subtle border border-border-warm text-xs font-semibold text-ink cursor-pointer"
                  >
                    我是：{nickname || '填昵称'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTabooOpen(true)}
                    className="px-3 py-1.5 rounded-xl bg-amber-tint text-amber-shelf text-xs font-semibold cursor-pointer"
                  >
                    报忌口
                  </button>
                  <button
                    type="button"
                    onClick={() => void loadInvite()}
                    aria-label="刷新菜单"
                    className="w-9 h-9 rounded-xl bg-surface-subtle border border-border-warm text-ink-muted flex items-center justify-center cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Currently ordered strip */}
              {event && event.orderedDishes.length > 0 && (
                <div className="mt-3 pt-3 border-t border-border-warm flex flex-wrap gap-1.5">
                  {event.orderedDishes.map((d) => {
                    const r = recipes.find(item => item.id === d.recipeId)
                    return (
                      <span
                        key={d.recipeId}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sage-tint text-sage text-xs font-semibold"
                      >
                        <UtensilsCrossed className="w-3 h-3" aria-hidden="true" />
                        <span>{r?.title || d.recipeId}</span>
                        <span className="opacity-75">({d.orderedBy})</span>
                      </span>
                    )
                  })}
                </div>
              )}
            </header>

            {/* Search & Category filter */}
            <div className="relative mb-3">
              <Search
                className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={keyword}
                onChange={e => setKeyword(e.target.value)}
                placeholder="搜想吃的菜"
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-surface border border-border-warm text-sm text-ink focus:outline-none focus:border-hearth"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-3 thin-scroll">
              <button
                type="button"
                onClick={() => setSelectedTag('')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border cursor-pointer ${
                  !selectedTag
                    ? 'bg-hearth text-white border-hearth'
                    : 'bg-surface text-ink border-border-warm'
                }`}
              >
                全部 {recipes.length}
              </button>
              {tags.map(t => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setSelectedTag(selectedTag === t ? '' : t)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border cursor-pointer ${
                    selectedTag === t
                      ? 'bg-hearth text-white border-hearth'
                      : 'bg-surface text-ink border-border-warm'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            {/* Menu cards */}
            <div className="recipes-grid-container">
              <div className="recipes-grid">
                {filteredRecipes.map((r) => {
                  const dish = orderedMap.get(r.id)
                  const mine = isOrderedByMe(dish)
                  const isOpen = event?.status === 'open'
                  return (
                    <article
                      key={r.id}
                      className={`bg-surface rounded-2xl p-3.5 border flex flex-col justify-between gap-2.5 ${
                        dish ? 'border-sage/40' : 'border-border-warm'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setPreviewRecipe(r)}
                        className="text-left cursor-pointer"
                      >
                        <div className="text-base font-bold text-ink">{r.title}</div>
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {r.tags.slice(0, 3).map(t => (
                            <span
                              key={t}
                              className="px-2 py-0.5 rounded-md bg-surface-subtle text-ink-muted text-[11px]"
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                      </button>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-border-warm/60">
                        <span className="text-xs text-ink-muted truncate">
                          {dish ? `已点：${dish.orderedBy}` : `${countPrepBowls(r.ingredientBowls)} 碗备菜`}
                        </span>

                        {isOpen && (
                          <button
                            type="button"
                            onClick={() => void handleTapOrder(r.id)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer min-h-0 ${
                              mine
                                ? 'bg-sage text-white'
                                : dish
                                  ? 'bg-sage-tint text-sage'
                                  : 'bg-hearth text-white'
                            }`}
                          >
                            {mine ? (
                              <>
                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>已点</span>
                              </>
                            ) : dish ? (
                              <span>+1 附议</span>
                            ) : (
                              <>
                                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>点这道</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </article>
                  )
                })}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Nickname modal */}
      <ModalDialog
        open={nicknameModalOpen}
        title="填写你的称呼"
        onClose={() => setNicknameModalOpen(false)}
        maxWidthClass="max-w-sm"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!nickname.trim()) {
              toast('请填写你的昵称')
              return
            }
            setDinerNickname(nickname)
            setNicknameModalOpen(false)
          }}
          className="flex flex-col gap-3"
        >
          <p className="text-sm text-ink-muted m-0">
            填一个群里大家认识的称呼，主理人就能知道每道菜是谁点的啦。
          </p>
          <input
            type="text"
            value={nickname}
            onChange={e => setNickname(e.target.value)}
            placeholder="你的昵称"
            autoFocus
            className="w-full px-3.5 py-2.5 rounded-xl bg-surface-subtle border border-border-warm text-sm text-ink"
          />
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-hearth text-white font-bold text-sm cursor-pointer"
          >
            开始点菜
          </button>
        </form>
      </ModalDialog>

      {/* Taboo report modal */}
      <ModalDialog
        open={tabooOpen}
        title="上报饮食忌口"
        onClose={() => setTabooOpen(false)}
        maxWidthClass="max-w-sm"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void handleSubmitTaboo()
          }}
          className="flex flex-col gap-3"
        >
          <input
            type="text"
            value={tabooInput}
            onChange={e => setTabooInput(e.target.value)}
            placeholder="不吃香菜 / 海鲜过敏 / 不吃辣"
            autoFocus
            className="w-full px-3.5 py-2.5 rounded-xl bg-surface-subtle border border-border-warm text-sm text-ink"
          />
          {taboos.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {taboos.map(t => (
                <span
                  key={t}
                  className="px-2.5 py-1 rounded-lg bg-amber-tint text-amber-shelf text-xs font-medium"
                >
                  {t}
                </span>
              ))}
            </div>
          )}
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-hearth text-white font-bold text-sm cursor-pointer"
          >
            提交给主理人
          </button>
        </form>
      </ModalDialog>

      {/* Recipe preview modal */}
      <ModalDialog
        open={Boolean(previewRecipe)}
        title={previewRecipe?.title || ''}
        onClose={() => setPreviewRecipe(null)}
        maxWidthClass="max-w-md"
      >
        {previewRecipe && (
          <div className="flex flex-col gap-3">
            {previewRecipe.note && (
              <div className="p-3 rounded-xl bg-amber-tint text-amber-900 text-xs">
                {previewRecipe.note}
              </div>
            )}
            <div className="flex flex-col gap-2">
              {previewRecipe.ingredientBowls.map((b, idx) => (
                <div key={b.id} className="flex items-start gap-2.5 text-sm">
                  <span className="px-2 py-0.5 rounded-lg bg-surface-subtle font-bold text-xs text-ink shrink-0">
                    {b.name || `碗 ${idx + 1}`}
                  </span>
                  <span className="text-ink-muted">{b.items.join('、')}</span>
                </div>
              ))}
            </div>
            {event?.status === 'open' && (
              <button
                type="button"
                onClick={() => {
                  const rid = previewRecipe.id
                  setPreviewRecipe(null)
                  void handleTapOrder(rid)
                }}
                className="w-full py-2.5 rounded-xl bg-hearth text-white font-bold text-sm cursor-pointer mt-2"
              >
                {isOrderedByMe(orderedMap.get(previewRecipe.id)) ? '取消点这道' : '就点这道'}
              </button>
            )}
          </div>
        )}
      </ModalDialog>
    </AppShell>
  )
}
