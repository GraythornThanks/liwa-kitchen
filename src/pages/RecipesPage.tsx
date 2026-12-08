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
  X,
} from 'lucide-react'
import AppShell from '@/components/AppShell'
import { BowlGlyphs } from '@/components/Bowls'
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
  const toggleSignatureCheck = useRecipeStore(s => s.toggleSignatureCheck)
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

  const noFilter = !onlySignature && selectedFilterTags.length === 0
  const totalInView = statusFilter === 'draft' ? draftCount : completedCount

  return (
    <AppShell>
      {/* Masthead */}
      <header className="flex items-center justify-between gap-2 pt-1 mb-3">
        <h1 className="font-display text-[1.75rem] min-[360px]:text-[2rem] leading-none text-rim m-0 whitespace-nowrap lg:text-[2.25rem]">
          <span className="lg:hidden">李娃厨房</span>
          <span className="hidden lg:inline">菜本</span>
        </h1>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={handleRandomPick}
            aria-label="随机抽一道菜"
            title="今天吃什么"
            className="icon-btn"
          >
            <Dices className="w-5 h-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => void refreshFromCloud().then(() => toast('已同步云端最新数据'))}
            aria-label="同步云端"
            title="刷新云端数据"
            className="icon-btn"
          >
            <RefreshCw className={`w-5 h-5 ${syncing ? 'animate-spin text-rim' : ''}`} aria-hidden="true" />
          </button>
          {role === 'owner' ? (
            <button type="button" onClick={() => navigate('/recipes/new')} className="btn btn-primary ml-1.5">
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>新建</span>
            </button>
          ) : (
            <button type="button" onClick={() => setLoginOpen(true)} className="btn btn-primary ml-1.5">
              <KeyRound className="w-4 h-4" aria-hidden="true" />
              <span>主理人登录</span>
            </button>
          )}
        </div>
      </header>

      <div className="relative mb-2">
        <Search
          className="w-[18px] h-[18px] text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          type="search"
          value={keyword}
          onChange={e => setKeyword(e.target.value)}
          placeholder="搜菜名、食材或分类"
          aria-label="搜索菜谱"
          className="field !rounded-full !pl-10 !pr-10 !py-2.5"
        />
        {keyword && (
          <button
            type="button"
            onClick={() => setKeyword('')}
            aria-label="清空搜索"
            className="absolute right-1 top-1/2 -translate-y-1/2 icon-btn !w-9 !h-9 text-ink-muted"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Category chips — tap to combine several */}
      <div className="sticky top-0 z-20 -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 py-2 bg-canvas">
        <div
          role="group"
          aria-label="按分类筛选，可多选"
          className="flex gap-1.5 overflow-x-auto no-scrollbar lg:flex-wrap lg:overflow-visible"
        >
          <button type="button" aria-pressed={noFilter} onClick={clearFilters} className="chip">
            全部
          </button>
          <button
            type="button"
            aria-pressed={onlySignature}
            onClick={toggleSignatureCheck}
            className="chip"
          >
            <Star
              className={`w-3.5 h-3.5 ${onlySignature ? 'fill-white' : 'fill-chili text-chili'}`}
              aria-hidden="true"
            />
            招牌
          </button>
          {allTags.map(tag => (
            <button
              key={tag}
              type="button"
              aria-pressed={selectedFilterTags.includes(tag)}
              onClick={() => toggleTagCheck(tag)}
              className="chip"
            >
              {tag}
            </button>
          ))}
          {role === 'owner' && (
            <button
              type="button"
              onClick={() => navigate('/tags')}
              className="chip !border-dashed !bg-transparent text-ink-muted"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              管理分类
            </button>
          )}
        </div>
      </div>

      {/* Count + drafts switch */}
      <div className="flex items-center justify-between gap-2 mt-1 mb-2.5 text-sm">
        <p className="m-0 text-ink-muted tabular-nums">
          {statusFilter === 'draft' ? '草稿' : noFilter && !keyword ? '全部' : '找到'}{' '}
          <strong className="text-ink font-semibold">{visibleRecipes.length}</strong>
          {!noFilter || keyword ? ` / ${totalInView}` : ''} 道
        </p>
        <div className="flex items-center gap-2">
          {!noFilter && (
            <button type="button" onClick={clearFilters} className="text-rim font-semibold cursor-pointer min-h-0 px-1">
              清空筛选
            </button>
          )}
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'draft' ? 'completed' : 'draft')}
            aria-pressed={statusFilter === 'draft'}
            className={`inline-flex items-center gap-1 px-3 h-8 min-h-0 rounded-full text-[0.8125rem] font-semibold tabular-nums cursor-pointer border-[1.5px] ${
              statusFilter === 'draft'
                ? 'bg-amber-shelf border-amber-shelf text-white'
                : 'border-line text-ink-muted hover:text-ink'
            }`}
          >
            {statusFilter === 'draft' ? `回到菜谱 ${completedCount}` : `草稿箱 ${draftCount}`}
          </button>
        </div>
      </div>

      {/* Locked kitchen welcome */}
      {role !== 'owner' && recipes.length === 0 && (
        <section className="mb-4 px-5 py-6 rounded-2xl bg-rim text-white">
          <h2 className="font-display text-2xl m-0">菜本还锁着</h2>
          <p className="text-sm text-white/80 mt-1.5 mb-4 max-w-[34em]">
            输入主理人口令，同步云端的私房菜谱和分类。这台设备会记住登录状态。
          </p>
          <button
            type="button"
            onClick={() => setLoginOpen(true)}
            className="btn bg-white text-rim hover:bg-rim-tint"
          >
            <KeyRound className="w-4 h-4" aria-hidden="true" />
            输入口令
          </button>
        </section>
      )}

      <section className="recipes-grid-container" aria-label="菜谱">
        {visibleRecipes.length === 0 ? (
          recipes.length > 0 && (
            <div className="py-14 text-center">
              <ChefHat className="w-10 h-10 text-ink-muted/40 mx-auto mb-3" aria-hidden="true" />
              <p className="font-display text-xl text-ink m-0">
                {statusFilter === 'draft' ? '草稿箱是空的' : '没有找到匹配的菜'}
              </p>
              <p className="text-sm text-ink-muted mt-1.5 mb-4">
                {statusFilter === 'draft'
                  ? '新建菜谱时只填菜名，就能先存成草稿。'
                  : '换个分类，或者清空搜索词再试试。'}
              </p>
              {(selectedFilterTags.length > 0 || onlySignature || keyword) && (
                <button
                  type="button"
                  onClick={() => {
                    clearFilters()
                    setKeyword('')
                  }}
                  className="btn btn-quiet"
                >
                  显示全部菜谱
                </button>
              )}
            </div>
          )
        ) : (
          <div className="recipes-grid">
            {visibleRecipes.map((r) => {
              const bowls = countPrepBowls(r.ingredientBowls || [])
              const isOrdered = orderedSet.has(r.id)
              const canOrder = !r.isDraft && role === 'owner'
              return (
                <article
                  key={r.id}
                  className={`recipe-card-item relative flex flex-col rounded-xl bg-surface border transition-colors hover:border-rim/50 ${
                    isOrdered ? 'border-glaze/60' : 'border-line'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => navigate(`/recipes/${r.id}`)}
                    className="text-left w-full flex-1 flex flex-col cursor-pointer rounded-xl"
                  >
                    {r.coverImage && (
                      <img
                        src={r.coverImage}
                        alt=""
                        loading="lazy"
                        className="w-full aspect-[4/3] object-cover rounded-t-xl"
                      />
                    )}
                    <span className="flex-1 flex flex-col px-3.5 pt-3 pb-14">
                      {r.isSignature && (
                        <span className="self-start mb-1 inline-flex items-center gap-0.5 text-[0.6875rem] font-bold text-chili">
                          <Star className="w-3 h-3 fill-chili" aria-hidden="true" />
                          招牌
                        </span>
                      )}
                      <h2 className="font-display text-[1.3125rem] leading-[1.2] text-ink m-0">
                        {r.title}
                      </h2>
                      <span className="mt-1.5 text-xs text-ink-muted truncate tabular-nums">
                        {r.steps.length} 步{r.tags.length > 0 && <span className="ml-2">{r.tags.slice(0, 3).join('  ')}</span>}
                      </span>
                    </span>
                  </button>

                  <div className="absolute left-3.5 right-2 bottom-2 flex items-center justify-between gap-2 pointer-events-none">
                    <span className="flex items-center gap-2 text-xs text-ink-muted tabular-nums whitespace-nowrap min-w-0">
                      {bowls > 0 ? (
                        <BowlGlyphs count={bowls} className="text-rim" />
                      ) : (
                        <span>只用调料</span>
                      )}
                    </span>
                    {canOrder && (
                      <button
                        type="button"
                        onClick={() => void handleQuickOrder(r.id, r.title)}
                        aria-pressed={isOrdered}
                        aria-label={isOrdered ? `从饭局移出 ${r.title}` : `点 ${r.title}`}
                        className={`pointer-events-auto shrink-0 inline-flex items-center justify-center gap-1 h-9 min-h-0 w-9 sm:w-auto sm:px-3 rounded-full text-[0.8125rem] font-bold cursor-pointer border-[1.5px] transition-colors ${
                          isOrdered
                            ? 'bg-glaze border-glaze text-white'
                            : 'border-rim/40 text-rim hover:bg-rim hover:border-rim hover:text-white'
                        }`}
                      >
                        {isOrdered ? (
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span className="hidden sm:inline">{isOrdered ? '已点' : '点菜'}</span>
                      </button>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>

      {/* Owner login modal */}
      <ModalDialog
        open={loginOpen}
        title="主理人登录"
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
            口令验证通过后，这台设备会同步云端的菜谱和饭局，之后不用再输。
          </p>
          <input
            type="password"
            value={passcode}
            onChange={e => setPasscode(e.target.value)}
            placeholder="主理人登录口令"
            autoFocus
            aria-label="主理人登录口令"
            className="field"
          />
          <button type="submit" disabled={loggingIn} className="btn btn-primary w-full">
            {loggingIn ? '正在验证…' : '验证并同步'}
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
          <div className="flex flex-col gap-5">
            <div className="py-6 text-center">
              <div className="font-display text-[2.5rem] leading-tight text-rim">{randomDish.title}</div>
              <div className="flex items-center justify-center gap-2.5 mt-3 text-sm text-ink-muted tabular-nums">
                <BowlGlyphs count={countPrepBowls(randomDish.ingredientBowls || [])} className="text-rim" />
                <span>{randomDish.steps.length} 步</span>
                {randomDish.tags.length > 0 && <span>{randomDish.tags.join('  ')}</span>}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button type="button" onClick={handleRandomPick} className="btn btn-quiet">
                <Dices className="w-4 h-4" aria-hidden="true" />
                换一道
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = randomDish.id
                  setRandomDishId(null)
                  navigate(`/recipes/${id}`)
                }}
                className="btn btn-primary"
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
