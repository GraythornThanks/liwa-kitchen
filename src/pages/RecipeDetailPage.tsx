import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Check,
  Flame,
  Pencil,
  Play,
  Star,
  Timer,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react'
import AppShell from '@/components/AppShell'
import ModalDialog from '@/components/ModalDialog'
import StepHeatBadge from '@/components/StepHeatBadge'
import { countPrepBowls } from '@/core/parser'
import { buildStepSegments } from '@/core/timerTokens'
import { useAuthStore } from '@/stores/authStore'
import { useKitchenStore } from '@/stores/kitchenStore'
import { useRecipeStore } from '@/stores/recipeStore'
import { formatClock, useTimerStore } from '@/stores/timerStore'
import { toast } from '@/stores/toastStore'

export default function RecipeDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const role = useAuthStore(s => s.role)
  const recipe = useRecipeStore(s => s.recipes.find(r => r.id === id))
  const removeRecipe = useRecipeStore(s => s.removeRecipe)
  const toggleSignature = useRecipeStore(s => s.toggleSignature)
  const markRecipeCompleted = useRecipeStore(s => s.markRecipeCompleted)

  const activeEvent = useKitchenStore(s => s.getActiveEvent())
  const addDishToEvent = useKitchenStore(s => s.addDishToEvent)

  const timers = useTimerStore(s => s.timers)
  const tapRecipeTimeTag = useTimerStore(s => s.tapRecipeTimeTag)
  const getTimer = useTimerStore(s => s.getTimer)

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)

  const batches = recipe?.ingredientBowls || []
  const prepBowlCount = useMemo(() => countPrepBowls(batches), [batches])
  const isOrdered = Boolean(
    recipe && activeEvent?.orderedDishes.some(d => d.recipeId === recipe.id),
  )

  const badgeMinWidth = useMemo(() => {
    const maxLen = batches.reduce((max, b, idx) => {
      const text = b.name || `碗 ${idx + 1}`
      return Math.max(max, text.replace(/\s+/g, '').length + (text.includes(' ') ? 0.5 : 0))
    }, 2)
    return `${(Math.min(Math.max(maxLen, 2), 6) + 1.4).toFixed(2)}em`
  }, [batches])

  if (!recipe) {
    return (
      <AppShell hideNav>
        <div className="py-16 text-center">
          <p className="text-ink-muted mb-4">未找到该菜谱，可能已被移除。</p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="px-4 py-2 rounded-xl bg-hearth text-white text-sm font-semibold cursor-pointer"
          >
            返回菜本
          </button>
        </div>
      </AppShell>
    )
  }

  const noteText = recipe.note || recipe.pinnedTip || ''

  const handleOrder = async () => {
    if (isOrdered) {
      navigate('/events')
      return
    }
    const status = await addDishToEvent(recipe.id, role === 'owner' ? '主理人' : '我')
    if (status === 'locked') {
      toast('当前饭局已截单', 'error')
      return
    }
    toast(`已加入「${activeEvent?.title || '本场饭局'}」`, 'success')
  }

  const handleDelete = async () => {
    await removeRecipe(recipe.id)
    setConfirmDeleteOpen(false)
    toast(`已移除「${recipe.title}」`)
    navigate('/')
  }

  return (
    <AppShell hideNav currentRecipeId={recipe.id}>
      <div className="pb-28">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-2 mb-4">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="返回"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-surface border border-border-warm text-sm font-semibold text-ink hover:border-hearth/40 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>返回</span>
          </button>

          {role === 'owner' && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void toggleSignature(recipe.id)}
                aria-label={recipe.isSignature ? '取消招牌' : '设为招牌'}
                className={`w-10 h-10 rounded-xl border flex items-center justify-center cursor-pointer ${
                  recipe.isSignature
                    ? 'bg-amber-tint border-amber-300 text-amber-600'
                    : 'bg-surface border-border-warm text-ink-muted hover:text-amber-600'
                }`}
              >
                <Star
                  className={`w-4.5 h-4.5 ${recipe.isSignature ? 'fill-amber-500' : ''}`}
                  aria-hidden="true"
                />
              </button>
              <button
                type="button"
                onClick={() => navigate(`/recipes/${recipe.id}/edit`)}
                aria-label="编辑菜谱"
                className="w-10 h-10 rounded-xl bg-surface border border-border-warm text-ink flex items-center justify-center hover:border-hearth/50 cursor-pointer"
              >
                <Pencil className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                aria-label="删除菜谱"
                className="w-10 h-10 rounded-xl bg-surface border border-border-warm text-red-600 flex items-center justify-center hover:bg-red-50 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        {/* Cover & Header */}
        <div className="mb-5">
          {recipe.coverImage && (
            <img
              src={recipe.coverImage}
              alt={recipe.title}
              className="w-full max-h-72 object-cover rounded-2xl border border-border-warm mb-4"
            />
          )}

          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-ink m-0">{recipe.title}</h1>
            {recipe.isDraft && (
              <span className="px-2.5 py-0.5 rounded-full bg-amber-tint text-amber-shelf text-xs font-bold">
                草稿
              </span>
            )}
          </div>

          {recipe.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-2">
              {recipe.tags.map(tag => (
                <span
                  key={tag}
                  className="px-2.5 py-0.5 rounded-lg bg-surface border border-border-warm text-xs font-medium text-ink-muted"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}

          {noteText && (
            <div className="mt-3 p-3.5 rounded-2xl bg-amber-tint border border-amber-200/80 text-sm text-amber-900 leading-relaxed">
              {noteText}
            </div>
          )}
        </div>

        {/* Desktop side-by-side layout: Prep Bowls on left, Steps on right */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Bowls Section */}
          <section className="lg:col-span-5">
            <div className="flex items-center justify-between px-1 mb-2.5">
              <h2 className="text-base font-bold text-ink m-0 tabular-nums">
                {prepBowlCount > 0 ? `用料（${prepBowlCount} 碗）` : '用料'}
              </h2>
            </div>

            <div className="flex flex-col gap-2.5">
              {batches.map((batch, bIdx) => {
                const isSeasoning = batch.name.trim() === '调料'
                return (
                  <div
                    key={batch.id}
                    className="bg-surface rounded-2xl px-4 py-3.5 border border-border-warm flex items-start gap-3"
                  >
                    <div className="shrink-0 pt-0.5 text-sm" style={{ minWidth: badgeMinWidth }}>
                      <span
                        className={`inline-block w-full text-center whitespace-nowrap text-sm font-bold px-2.5 py-1 rounded-lg ${
                          isSeasoning
                            ? 'bg-amber-tint text-amber-shelf border border-amber-200/80'
                            : 'bg-hearth-tint text-hearth'
                        }`}
                      >
                        {batch.name || `碗 ${bIdx + 1}`}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2 flex-1">
                      {batch.items.map((line, iIdx) => (
                        <span
                          key={`${batch.id}-${iIdx}`}
                          className="text-sm bg-canvas text-ink px-3 py-1 rounded-lg border border-border-warm/80 leading-relaxed"
                        >
                          {line}
                        </span>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          </section>

          {/* Steps Section */}
          <section className="lg:col-span-7">
            <div className="flex items-center justify-between px-1 mb-2.5">
              <h2 className="text-base font-bold text-ink m-0 tabular-nums">
                步骤（{recipe.steps.length}）
              </h2>
              <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
                <Timer className="w-3.5 h-3.5 text-hearth" aria-hidden="true" />
                点击时间直接倒计时
              </span>
            </div>

            {recipe.steps.length === 0 ? (
              <div className="bg-surface border border-border-warm rounded-2xl p-6 text-center text-sm text-ink-muted">
                暂未填写烹饪步骤
              </div>
            ) : (
              <ol className="list-none m-0 p-0 flex flex-col gap-3">
                {recipe.steps.map((step) => {
                  const segments = buildStepSegments(step)
                  return (
                    <li
                      key={step.stepNo}
                      className="bg-surface rounded-2xl p-4 border border-border-warm flex items-start gap-3"
                    >
                      <span className="w-7 h-7 rounded-full bg-hearth text-white text-sm font-bold tabular-nums flex items-center justify-center shrink-0 mt-0.5">
                        {step.stepNo}
                      </span>
                      <div className="flex-1 text-base text-ink leading-relaxed">
                        <StepHeatBadge heat={step.heat} inline />
                        {segments.map((seg) => {
                          if (seg.type === 'text') {
                            return <span key={seg.key}>{seg.content}</span>
                          }
                          const running = getTimer(recipe.id, seg.key)
                          const stateClass = running
                            ? running.paused
                              ? 'is-paused'
                              : 'is-running'
                            : ''
                          // keep subscription active via `timers`
                          void timers
                          return (
                            <button
                              key={seg.key}
                              type="button"
                              onClick={() =>
                                void tapRecipeTimeTag({
                                  recipeId: recipe.id,
                                  recipeTitle: recipe.title,
                                  stepNo: step.stepNo,
                                  segKey: seg.key,
                                  label: seg.label,
                                  seconds: seg.seconds,
                                })
                              }
                              className={`time-chip ${stateClass}`}
                            >
                              <Timer className="w-3 h-3" aria-hidden="true" />
                              <span>
                                {running ? formatClock(running.remainingSec) : seg.label}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </li>
                  )
                })}
              </ol>
            )}
          </section>
        </div>
      </div>

      {/* Fixed Bottom CTA bar */}
      <div className="fixed bottom-0 left-0 right-0 z-30 bg-surface/95 backdrop-blur-md border-t border-border-warm safe-bottom-bar">
        <div className="max-w-3xl mx-auto px-3 py-2 flex items-center gap-2.5">
          {recipe.isDraft && role === 'owner' ? (
            <button
              type="button"
              onClick={async () => {
                const ok = await markRecipeCompleted(recipe.id)
                if (ok) {
                  toast('已移入正式菜谱', 'success')
                } else {
                  toast('请先补充至少 1 步做法', 'error')
                }
              }}
              className="flex-1 py-3 rounded-xl bg-sage text-white font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              <span>转为正式菜谱</span>
            </button>
          ) : (
            <>
              {role === 'owner' && (
                <button
                  type="button"
                  onClick={() => void handleOrder()}
                  className={`flex-1 py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-1.5 border cursor-pointer ${
                    isOrdered
                      ? 'bg-sage-tint text-sage border-sage/30'
                      : 'bg-surface-subtle text-ink border-border-warm hover:border-hearth/40'
                  }`}
                >
                  <UtensilsCrossed className="w-4 h-4" aria-hidden="true" />
                  <span>{isOrdered ? '已在菜单 · 查看饭局' : '加入本场饭局'}</span>
                </button>
              )}
              {recipe.steps.length > 0 && (
                <button
                  type="button"
                  onClick={() => navigate(`/recipes/${recipe.id}/cook`)}
                  className="flex-1 py-3 rounded-xl bg-hearth hover:bg-hearth-hover text-white font-bold text-sm flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-white" aria-hidden="true" />
                  <span>跟做模式</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      <ModalDialog
        open={confirmDeleteOpen}
        title="移除菜谱"
        onClose={() => setConfirmDeleteOpen(false)}
        maxWidthClass="max-w-sm"
      >
        <div className="flex flex-col gap-4">
          <p className="text-sm text-ink m-0">
            确定从菜本中永久移除「<strong>{recipe.title}</strong>」吗？
          </p>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(false)}
              autoFocus
              className="px-4 py-2 rounded-xl bg-surface-subtle text-sm font-semibold text-ink cursor-pointer"
            >
              取消
            </button>
            <button
              type="button"
              onClick={() => void handleDelete()}
              className="px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-semibold cursor-pointer"
            >
              确认移除
            </button>
          </div>
        </div>
      </ModalDialog>
    </AppShell>
  )
}
