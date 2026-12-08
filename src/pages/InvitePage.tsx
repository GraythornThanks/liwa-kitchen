import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Check, Plus, RefreshCw, Search, ShieldAlert } from 'lucide-react'
import { repository } from '@/adapters/repository'
import AppShell from '@/components/AppShell'
import { Bowl, BowlGlyphs, isSeasoningBatch } from '@/components/Bowls'
import ModalDialog from '@/components/ModalDialog'
import { formatMealDate } from '@/core/formatDate'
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
    toast('菜单已更新', 'success')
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
    toast('主理人已经收到你的忌口', 'success')
  }

  const isOpen = event?.status === 'open'
  const myDishes = (event?.orderedDishes || []).filter(d => isOrderedByMe(d))

  return (
    <AppShell hideNav>
      <div className="max-w-4xl mx-auto pb-12">
        {loading ? (
          <div className="py-24 text-center">
            <p className="font-display text-2xl text-rim m-0">李娃厨房</p>
            <p className="text-sm text-ink-muted mt-2">正在打开菜单…</p>
          </div>
        ) : errorMsg ? (
          <div className="py-20 text-center max-w-sm mx-auto">
            <ShieldAlert className="w-11 h-11 text-chili mx-auto mb-3" aria-hidden="true" />
            <h1 className="font-display text-2xl text-ink m-0 mb-2">这个点菜链接打不开</h1>
            <p className="text-sm text-ink-muted m-0">{errorMsg}</p>
          </div>
        ) : (
          <>
            {/* Invitation */}
            <header className="-mx-4 -mt-[max(0.75rem,env(safe-area-inset-top))] pt-[calc(max(0.75rem,env(safe-area-inset-top))+0.75rem)] sm:mx-0 sm:mt-0 sm:pt-5 sm:rounded-2xl bg-rim text-white px-5 pb-4 mb-4">
              <div className="flex items-center justify-between gap-3">
                <span className="font-display text-base text-white/75">李娃厨房请你点菜</span>
                <button
                  type="button"
                  onClick={() => setNicknameModalOpen(true)}
                  className="inline-flex items-center gap-1 h-9 min-h-0 px-3 rounded-full bg-white/15 hover:bg-white/25 text-sm font-semibold cursor-pointer"
                >
                  {nickname ? `我是${nickname}` : '填昵称'}
                </button>
              </div>
              <h1 className="font-display text-[2.25rem] leading-tight m-0 mt-2">
                {event?.title || '饭局点菜'}
              </h1>
              <p className="text-sm text-white/80 mt-1 mb-0 tabular-nums">
                {formatMealDate(event?.mealDate || '')} {event?.mealSlot}
                <span className="mx-2 opacity-50">/</span>
                {isOpen ? '正在点菜' : '主理人已截单，菜单不能再改'}
              </p>

              {event && event.orderedDishes.length > 0 && (
                <div className="mt-4 pt-3 border-t border-white/20">
                  <p className="text-xs text-white/70 m-0 mb-2 tabular-nums">
                    已经点了 {event.orderedDishes.length} 道
                  </p>
                  <ul className="list-none m-0 p-0 flex flex-wrap gap-1.5">
                    {event.orderedDishes.map((d) => {
                      const r = recipes.find(item => item.id === d.recipeId)
                      return (
                        <li
                          key={d.recipeId}
                          className="inline-flex items-baseline gap-1.5 px-3 py-1 rounded-full bg-white text-ink text-sm"
                        >
                          <span className="font-semibold">{r?.title || d.recipeId}</span>
                          <span className="text-xs text-ink-muted">{d.orderedBy}</span>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )}
            </header>

            <div className="flex items-center gap-2 mb-2">
              <div className="relative flex-1">
                <Search
                  className="w-[18px] h-[18px] text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={keyword}
                  onChange={e => setKeyword(e.target.value)}
                  placeholder="搜想吃的菜"
                  aria-label="搜索菜品"
                  className="field !rounded-full !pl-10"
                />
              </div>
              <button type="button" onClick={() => setTabooOpen(true)} className="btn btn-quiet shrink-0">
                <ShieldAlert className="w-4 h-4 text-amber-shelf" aria-hidden="true" />
                报忌口
              </button>
              <button
                type="button"
                onClick={() => void loadInvite()}
                aria-label="刷新菜单"
                className="icon-btn shrink-0"
              >
                <RefreshCw className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div
              role="group"
              aria-label="按分类筛选"
              className="sticky top-0 z-20 -mx-4 px-4 sm:mx-0 sm:px-0 py-2 bg-canvas flex gap-1.5 overflow-x-auto no-scrollbar mb-1"
            >
              <button type="button" aria-pressed={!selectedTag} onClick={() => setSelectedTag('')} className="chip">
                全部 <span className="tabular-nums opacity-70">{recipes.length}</span>
              </button>
              {tags.map(t => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={selectedTag === t}
                  onClick={() => setSelectedTag(selectedTag === t ? '' : t)}
                  className="chip"
                >
                  {t}
                </button>
              ))}
            </div>

            {myDishes.length > 0 && (
              <p className="text-sm text-glaze font-semibold m-0 mb-2.5 mt-1 tabular-nums">
                你点了 {myDishes.length} 道，点错了再按一次可以取消。
              </p>
            )}

            {filteredRecipes.length === 0 ? (
              <p className="py-12 text-center text-sm text-ink-muted">没有找到这道菜，换个词试试。</p>
            ) : (
              <div className="recipes-grid-container">
                <div className="recipes-grid">
                  {filteredRecipes.map((r) => {
                    const dish = orderedMap.get(r.id)
                    const mine = isOrderedByMe(dish)
                    const bowls = countPrepBowls(r.ingredientBowls)
                    return (
                      <article
                        key={r.id}
                        className={`rounded-xl bg-surface border flex flex-col ${
                          mine ? 'border-glaze' : dish ? 'border-glaze/40' : 'border-line'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setPreviewRecipe(r)}
                          className="text-left flex-1 px-3.5 pt-3 pb-2 cursor-pointer rounded-t-xl"
                        >
                          <h2 className="font-display text-[1.25rem] leading-[1.2] text-ink m-0">{r.title}</h2>
                          <span className="flex items-center gap-2 mt-2 text-xs text-ink-muted">
                            {bowls > 0 && <BowlGlyphs count={bowls} className="text-rim/70" />}
                            <span className="truncate">{r.tags.slice(0, 2).join('  ')}</span>
                          </span>
                          {dish && (
                            <span className="block mt-1.5 text-xs text-glaze font-semibold truncate">
                              已点：{dish.orderedBy}
                            </span>
                          )}
                        </button>

                        {isOpen && (
                          <div className="px-2 pb-2">
                            <button
                              type="button"
                              onClick={() => void handleTapOrder(r.id)}
                              aria-pressed={mine}
                              className={`btn btn-sm w-full ${
                                mine ? 'btn-glaze' : dish ? 'bg-glaze-tint text-glaze' : 'btn-primary'
                              }`}
                            >
                              {mine ? (
                                <>
                                  <Check className="w-4 h-4" aria-hidden="true" />
                                  <span>我点了</span>
                                </>
                              ) : dish ? (
                                <span>+1 附议</span>
                              ) : (
                                <>
                                  <Plus className="w-4 h-4" aria-hidden="true" />
                                  <span>点这道</span>
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </article>
                    )
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Nickname modal */}
      <ModalDialog
        open={nicknameModalOpen}
        title="你是谁？"
        onClose={() => setNicknameModalOpen(false)}
        maxWidthClass="max-w-sm"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!nickname.trim()) {
              toast('填一个昵称，主理人才知道是谁点的')
              return
            }
            setDinerNickname(nickname)
            setNicknameModalOpen(false)
          }}
          className="flex flex-col gap-3"
        >
          <p className="text-sm text-ink-muted m-0">
            填你在群里的称呼，主理人就知道每道菜是谁点的。
          </p>
          <input
            type="text"
            value={nickname}
            onChange={e => setNickname(e.target.value)}
            placeholder="你的昵称"
            aria-label="你的昵称"
            autoFocus
            className="field"
          />
          <button type="submit" className="btn btn-primary w-full">
            开始点菜
          </button>
        </form>
      </ModalDialog>

      {/* Taboo report modal */}
      <ModalDialog
        open={tabooOpen}
        title="报忌口"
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
            placeholder="比如：不吃香菜、海鲜过敏"
            aria-label="你的忌口"
            autoFocus
            className="field"
          />
          {taboos.length > 0 && (
            <div>
              <p className="text-xs text-ink-muted m-0 mb-1.5">大家已经报的</p>
              <div className="flex flex-wrap gap-1.5">
                {taboos.map(t => (
                  <span key={t} className="px-2.5 py-1 rounded-full bg-amber-tint text-ink text-xs">
                    {t}
                  </span>
                ))}
              </div>
            </div>
          )}
          <button type="submit" className="btn btn-primary w-full">
            告诉主理人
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
          <div className="flex flex-col gap-4">
            {previewRecipe.note && (
              <p className="m-0 pl-3 border-l-[3px] border-amber-shelf text-sm text-ink">{previewRecipe.note}</p>
            )}
            {previewRecipe.ingredientBowls.some(b => !isSeasoningBatch(b)) && (
              <div className="grid grid-cols-2 gap-x-2.5 gap-y-3 items-start">
                {previewRecipe.ingredientBowls.filter(b => !isSeasoningBatch(b)).map((b) => (
                  <Bowl key={b.id} batch={b} index={previewRecipe.ingredientBowls.indexOf(b)} />
                ))}
              </div>
            )}
            {event?.status === 'open' && (
              <button
                type="button"
                onClick={() => {
                  const rid = previewRecipe.id
                  setPreviewRecipe(null)
                  void handleTapOrder(rid)
                }}
                className="btn btn-primary w-full"
              >
                {isOrderedByMe(orderedMap.get(previewRecipe.id)) ? '不点这道了' : '就点这道'}
              </button>
            )}
          </div>
        )}
      </ModalDialog>
    </AppShell>
  )
}
