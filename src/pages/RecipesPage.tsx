import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Check,
  ChefHat,
  Dices,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Star,
  UtensilsCrossed,
  X,
} from 'lucide-react'
import AppShell from '@/components/AppShell'
import ModalDialog from '@/components/ModalDialog'
import { countPrepBowls } from '@/core/parser'
import { useAuthStore } from '@/stores/authStore'
import { useKitchenStore } from '@/stores/kitchenStore'
import { useRecipeStore } from '@/stores/recipeStore'
import { toast } from '@/stores/toastStore'

export default function RecipesPage() {
  const navigate = useNavigate()
  const role = useAuthStore(s => s.role)
  const claimOwner = useAuthStore(s => s.claimOwner)

  const recipes = useRecipeStore(s => s.recipes)
  const statusFilter = useRecipeStore(s => s.statusFilter)
  const keyword = useRecipeStore(s => s.keyword)
  const selectedFilterTags = useRecipeStore(s => s.selectedFilterTags)
  const onlySignature = useRecipeStore(s => s.onlySignature)
  const setStatusFilter = useRecipeStore(s => s.setStatusFilter)
  const setKeyword = useRecipeStore(s => s.setKeyword)
  const handleSignatureClick = useRecipeStore(s => s.handleSignatureClick)
  const toggleSignatureCheck = useRecipeStore(s => s.toggleSignatureCheck)
  const handleTagClick = useRecipeStore(s => s.handleTagClick)
  const toggleTagCheck = useRecipeStore(s => s.toggleTagCheck)
  const clearFilters = useRecipeStore(s => s.clearFilters)
  const getAllIngredientTags = useRecipeStore(s => s.getAllIngredientTags)
  const getVisibleRecipes = useRecipeStore(s => s.getVisibleRecipes)
  const getCompletedRecipes = useRecipeStore(s => s.getCompletedRecipes)
  const getDraftRecipes = useRecipeStore(s => s.getDraftRecipes)

  const syncing = useKitchenStore(s => s.syncing)
  const refreshFromCloud = useKitchenStore(s => s.refreshFromCloud)
  const activeEvent = useKitchenStore(s => s.getActiveEvent())
  const toggleDishInActiveEvent = useKitchenStore(s => s.toggleDishInActiveEvent)

  const [loginOpen, setLoginOpen] = useState(false)
  const [passcode, setPasscode] = useState('')
  const [loggingIn, setLoggingIn] = useState(false)

  const [randomDishId, setRandomDishId] = useState<string | null>(null)

  const allTags = getAllIngredientTags()
  const visibleRecipes = getVisibleRecipes()
  const completedCount = getCompletedRecipes().length
  const draftCount = getDraftRecipes().length

  const orderedSet = useMemo(
    () => new Set((activeEvent?.orderedDishes || []).map(d => d.recipeId)),
    [activeEvent],
  )

  const randomDish = useMemo(
    () => (randomDishId ? recipes.find(r => r.id === randomDishId) || null : null),
    [randomDishId, recipes],
  )

  const handleRandomPick = () => {
    const pool = visibleRecipes.length > 0 ? visibleRecipes : getCompletedRecipes()
    if (pool.length === 0) {
      toast('当前筛选范围内暂无可抽取的菜谱')
      return
    }
    const picked = pool[Math.floor(Math.random() * pool.length)]
    setRandomDishId(picked.id)
  }

  const handleOwnerLogin = async () => {
    if (!passcode.trim()) {
      toast('请输入主理人口令', 'error')
      return
    }
    setLoggingIn(true)
    try {
      const res = await claimOwner(passcode)
      if (!res.ok) {
        toast(res.message || '口令错误', 'error')
        return
      }
      await refreshFromCloud()
      setLoginOpen(false)
      setPasscode('')
      toast('已绑定主理人厨房并同步云端菜谱', 'success')
    } finally {
      setLoggingIn(false)
    }
  }

  const handleQuickOrder = async (recipeId: string, title: string) => {
    const status = await toggleDishInActiveEvent(recipeId, '主理人')
    if (status === 'locked') {
      toast('当前饭局已截单锁定', 'error')
      return
    }
    toast(status === 'added' ? `已加入饭局：${title}` : `已移出饭局：${title}`, 'success')
  }

  return (
    <AppShell>
      {/* Top toolbar */}
      <header className="flex flex-wrap items-center gap-2 mb-3">
        <div className="relative flex-1 min-w-[11rem]">
          <Search
            className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={keyword}
            onChange={e => setKeyword(e.target.value)}
            placeholder="搜索菜名、食材或标签"
            aria-label="搜索菜谱"
            className="w-full pl-9 pr-8 py-2 rounded-xl bg-surface border border-border-warm text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-hearth"
          />
          {keyword && (
            <button
              type="button"
              onClick={() => setKeyword('')}
              aria-label="清空搜索"
              className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-ink-muted hover:text-ink cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex items-center bg-surface border border-border-warm rounded-xl p-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setStatusFilter('completed')}
            className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer tabular-nums ${
              statusFilter === 'completed'
                ? 'bg-hearth text-white'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            菜谱 {completedCount}
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('draft')}
            className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer tabular-nums ${
              statusFilter === 'draft'
                ? 'bg-hearth text-white'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            草稿 {draftCount}
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleRandomPick}
            aria-label="随机抽一道菜"
            title="今天吃什么"
            className="w-10 h-10 rounded-xl bg-surface border border-border-warm text-ink flex items-center justify-center hover:border-hearth/50 cursor-pointer"
          >
            <Dices className="w-4 h-4 text-hearth" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => void refreshFromCloud().then(() => toast('已同步云端最新数据'))}
            aria-label="同步云端"
            title="刷新云端数据"
            className="w-10 h-10 rounded-xl bg-surface border border-border-warm text-ink-muted flex items-center justify-center hover:text-ink cursor-pointer"
          >
            <RefreshCw
              className={`w-4 h-4 ${syncing ? 'animate-spin text-hearth' : ''}`}
              aria-hidden="true"
            />
          </button>

          {role === 'owner' ? (
            <button
              type="button"
              onClick={() => navigate('/recipes/new')}
              className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl bg-hearth hover:bg-hearth-hover text-white text-sm font-semibold shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>新建</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setLoginOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl bg-hearth text-white text-sm font-semibold shadow-sm cursor-pointer"
            >
              <KeyRound className="w-4 h-4" aria-hidden="true" />
              <span>主理人登录</span>
            </button>
          )}
        </div>
      </header>

      {/* Guest prompt banner */}
      {role !== 'owner' && recipes.length === 0 && (
        <div className="mb-4 p-4 rounded-2xl bg-surface border border-hearth/30 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-bold text-ink">欢迎来到李娃厨房</div>
            <p className="text-xs text-ink-muted mt-0.5 mb-0">
              输入主理人登录口令即可同步云端 92 道私房菜谱与 15 个默认分类，本设备自动记住登录态。
            </p>
          </div>
          <button
            type="button"
            onClick={() => setLoginOpen(true)}
            className="px-4 py-2 rounded-xl bg-hearth text-white text-sm font-semibold cursor-pointer"
          >
            输入口令绑定
          </button>
        </div>
      )}

      {/* Active multi-filter strip */}
      {(selectedFilterTags.length > 0 || onlySignature) && (
        <div className="flex flex-wrap items-center gap-1.5 mb-3">
          {onlySignature && (
            <button
              type="button"
              onClick={toggleSignatureCheck}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-tint text-amber-shelf text-xs font-semibold border border-amber-200 cursor-pointer"
            >
              <span>⭐ 招牌</span>
              <X className="w-3 h-3" aria-hidden="true" />
            </button>
          )}
          {selectedFilterTags.map(t => (
            <button
              key={t}
              type="button"
              onClick={() => toggleTagCheck(t)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-hearth-tint text-hearth text-xs font-semibold border border-hearth/25 cursor-pointer"
            >
              <span>{t}</span>
              <X className="w-3 h-3" aria-hidden="true" />
            </button>
          ))}
          <button
            type="button"
            onClick={clearFilters}
            className="text-xs text-ink-muted hover:text-hearth px-2 py-1 cursor-pointer"
          >
            清空筛选
          </button>
        </div>
      )}

      {/* Main split layout: left category rail + right adaptive recipe grid */}
      <div className="flex items-start gap-3">
        {/* Category sidebar */}
        <aside className="w-24 sm:w-32 shrink-0 sticky top-3 flex flex-col bg-surface border border-border-warm rounded-2xl overflow-hidden max-h-[calc(100dvh-9.5rem)] lg:max-h-[calc(100dvh-6.5rem)]">
          <div className="overflow-y-auto thin-scroll flex-1 py-1.5 flex flex-col gap-0.5">
            <button
              type="button"
              onClick={() => clearFilters()}
              className={`w-full px-2.5 py-2 text-left text-xs sm:text-sm font-semibold flex items-center justify-between cursor-pointer transition-colors ${
                !onlySignature && selectedFilterTags.length === 0
                  ? 'bg-hearth-tint text-hearth'
                  : 'text-ink-muted hover:bg-surface-subtle hover:text-ink'
              }`}
            >
              <span>全部</span>
              <span className="text-[11px] tabular-nums opacity-75">
                {statusFilter === 'draft' ? draftCount : completedCount}
              </span>
            </button>

            <div
              className={`flex items-center px-2 py-1.5 gap-1.5 transition-colors ${
                onlySignature ? 'bg-amber-tint text-amber-shelf font-semibold' : 'text-ink-muted hover:bg-surface-subtle'
              }`}
            >
              <button
                type="button"
                onClick={toggleSignatureCheck}
                aria-label="叠加勾选招牌菜"
                className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 cursor-pointer min-h-0 ${
                  onlySignature
                    ? 'bg-amber-shelf border-amber-shelf text-white'
                    : 'border-border-warm bg-surface'
                }`}
              >
                {onlySignature && <Check className="w-3 h-3" aria-hidden="true" />}
              </button>
              <button
                type="button"
                onClick={handleSignatureClick}
                className="flex-1 text-left text-xs sm:text-sm truncate cursor-pointer min-h-0 py-0.5"
              >
                ⭐ 招牌
              </button>
            </div>

            {allTags.map((tag) => {
              const checked = selectedFilterTags.includes(tag)
              return (
                <div
                  key={tag}
                  className={`flex items-center px-2 py-1.5 gap-1.5 transition-colors ${
                    checked
                      ? 'bg-hearth-tint text-hearth font-semibold'
                      : 'text-ink hover:bg-surface-subtle'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleTagCheck(tag)}
                    aria-label={`多选分类 ${tag}`}
                    className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 cursor-pointer min-h-0 ${
                      checked
                        ? 'bg-hearth border-hearth text-white'
                        : 'border-border-warm bg-surface'
                    }`}
                  >
                    {checked && <Check className="w-3 h-3" aria-hidden="true" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTagClick(tag)}
                    className="flex-1 text-left text-xs sm:text-sm truncate cursor-pointer min-h-0 py-0.5"
                  >
                    {tag}
                  </button>
                </div>
              )
            })}
          </div>

          {role === 'owner' && (
            <button
              type="button"
              onClick={() => navigate('/tags')}
              className="border-t border-border-warm py-2 px-2 text-xs font-medium text-ink-muted hover:text-hearth hover:bg-surface-subtle flex items-center justify-center gap-1 shrink-0 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>管理分类</span>
            </button>
          )}
        </aside>

        {/* Recipe cards container */}
        <section className="flex-1 min-w-0 recipes-grid-container">
          {visibleRecipes.length === 0 ? (
            <div className="bg-surface border border-border-warm rounded-2xl p-8 text-center">
              <ChefHat className="w-9 h-9 text-ink-muted/50 mx-auto mb-2" aria-hidden="true" />
              <div className="text-sm font-semibold text-ink">
                {statusFilter === 'draft' ? '暂无草稿菜谱' : '没有找到匹配的菜谱'}
              </div>
              <p className="text-xs text-ink-muted mt-1 mb-4">
                {selectedFilterTags.length > 0 || keyword
                  ? '试试切换左侧分类或清空搜索词。'
                  : '点击右上角「新建」录入你的第一道私房菜。'}
              </p>
              {(selectedFilterTags.length > 0 || keyword) && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="px-4 py-1.5 rounded-xl bg-hearth-tint text-hearth text-xs font-semibold cursor-pointer"
                >
                  显示全部菜谱
                </button>
              )}
            </div>
          ) : (
            <div className="recipes-grid">
              {visibleRecipes.map((r) => {
                const bowls = countPrepBowls(r.ingredientBowls || [])
                const isOrdered = orderedSet.has(r.id)
                return (
                  <article
                    key={r.id}
                    className="recipe-card-item bg-surface border border-border-warm rounded-2xl p-3.5 flex flex-col justify-between gap-2.5 hover:border-hearth/40 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => navigate(`/recipes/${r.id}`)}
                      className="text-left w-full flex items-start gap-3 cursor-pointer"
                    >
                      {r.coverImage && (
                        <img
                          src={r.coverImage}
                          alt={r.title}
                          loading="lazy"
                          className="w-16 h-16 rounded-xl object-cover shrink-0 border border-border-warm"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <h2 className="text-base font-bold text-ink m-0 leading-snug">
                            {r.title}
                          </h2>
                          {r.isSignature && (
                            <Star
                              className="w-3.5 h-3.5 text-amber-500 fill-amber-500 shrink-0"
                              aria-label="招牌菜"
                            />
                          )}
                        </div>

                        {r.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1.5">
                            {r.tags.slice(0, 3).map(tag => (
                              <span
                                key={tag}
                                className="px-2 py-0.5 rounded-md bg-surface-subtle text-ink-muted text-[11px] font-medium"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-border-warm/60 text-xs text-ink-muted">
                      <span className="tabular-nums">
                        {bowls > 0 ? `${bowls} 碗备菜` : '纯调料'} · {r.steps.length} 步
                      </span>

                      {!r.isDraft && role === 'owner' && (
                        <button
                          type="button"
                          onClick={() => void handleQuickOrder(r.id, r.title)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer min-h-0 ${
                            isOrdered
                              ? 'bg-sage-tint text-sage'
                              : 'bg-hearth-tint text-hearth hover:bg-hearth hover:text-white'
                          }`}
                        >
                          <UtensilsCrossed className="w-3 h-3" aria-hidden="true" />
                          <span>{isOrdered ? '已点' : '点菜'}</span>
                        </button>
                      )}
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>
      </div>

      {/* Owner login modal */}
      <ModalDialog
        open={loginOpen}
        title="绑定主理人厨房"
        onClose={() => setLoginOpen(false)}
        maxWidthClass="max-w-sm"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void handleOwnerLogin()
          }}
          className="flex flex-col gap-4"
        >
          <p className="text-sm text-ink-muted m-0">
            输入你的主理人口令，绑定当前浏览器或手机设备，实时同步云端全部私房菜谱与饭局。
          </p>
          <input
            type="password"
            value={passcode}
            onChange={e => setPasscode(e.target.value)}
            placeholder="主理人登录口令"
            autoFocus
            className="w-full px-3.5 py-2.5 rounded-xl bg-surface-subtle border border-border-warm text-sm text-ink focus:outline-none focus:border-hearth"
          />
          <button
            type="submit"
            disabled={loggingIn}
            className="w-full py-2.5 rounded-xl bg-hearth hover:bg-hearth-hover text-white font-semibold cursor-pointer disabled:opacity-60"
          >
            {loggingIn ? '验证同步中...' : '验证并同步'}
          </button>
        </form>
      </ModalDialog>

      {/* Random dish modal */}
      <ModalDialog
        open={Boolean(randomDish)}
        title="今天吃这道"
        onClose={() => setRandomDishId(null)}
        maxWidthClass="max-w-sm"
      >
        {randomDish && (
          <div className="flex flex-col gap-4">
            <div className="p-4 rounded-2xl bg-surface-subtle border border-border-warm">
              <div className="text-lg font-bold text-ink">{randomDish.title}</div>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {randomDish.tags.map(t => (
                  <span
                    key={t}
                    className="px-2 py-0.5 rounded-md bg-surface text-xs text-ink-muted border border-border-warm"
                  >
                    {t}
                  </span>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleRandomPick}
                className="py-2.5 rounded-xl bg-surface-subtle border border-border-warm text-sm font-semibold text-ink cursor-pointer"
              >
                换一道
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = randomDish.id
                  setRandomDishId(null)
                  navigate(`/recipes/${id}`)
                }}
                className="py-2.5 rounded-xl bg-hearth text-white text-sm font-semibold cursor-pointer"
              >
                看做法
              </button>
            </div>
          </div>
        )}
      </ModalDialog>
    </AppShell>
  )
}
