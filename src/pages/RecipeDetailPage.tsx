import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Check,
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
import { Bowl, SeasoningShelf, isSeasoningBatch } from '@/components/Bowls'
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

  if (!recipe) {
    return (
      <AppShell hideNav>
        <div className="py-16 text-center">
          <p className="text-ink-muted mb-4">未找到该菜谱，可能已被移除。</p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="btn btn-primary"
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
    toast(`已删除「${recipe.title}」`)
    navigate('/')
  }

  const prepBatches = batches.filter(b => !isSeasoningBatch(b))
  const seasoningBatches = batches.filter(isSeasoningBatch)

  return (
    <AppShell hideNav currentRecipeId={recipe.id}>
      <div className="pb-28">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-2 -mx-2 mb-2">
          <button type="button" onClick={() => navigate(-1)} aria-label="返回" className="icon-btn">
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </button>

          {role === 'owner' && (
            <div className="flex items-center">
              <button
                type="button"
                onClick={() => void toggleSignature(recipe.id)}
                aria-label={recipe.isSignature ? '取消招牌' : '设为招牌'}
                aria-pressed={recipe.isSignature}
                className={`icon-btn ${recipe.isSignature ? 'text-chili' : ''}`}
              >
                <Star className={`w-5 h-5 ${recipe.isSignature ? 'fill-chili' : ''}`} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => navigate(`/recipes/${recipe.id}/edit`)}
                aria-label="编辑菜谱"
                className="icon-btn"
              >
                <Pencil className="w-5 h-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                aria-label="删除菜谱"
                className="icon-btn hover:!text-chili"
              >
                <Trash2 className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        {/* Title */}
        <header className="mb-6">
          {recipe.coverImage && (
            <img
              src={recipe.coverImage}
              alt={recipe.title}
              className="w-full max-h-80 object-cover rounded-2xl mb-5"
            />
          )}
          {(recipe.isSignature || recipe.isDraft) && (
            <div className="flex items-center gap-2 mb-1.5 text-sm font-bold">
              {recipe.isSignature && (
                <span className="inline-flex items-center gap-1 text-chili">
                  <Star className="w-3.5 h-3.5 fill-chili" aria-hidden="true" />
                  招牌菜
                </span>
              )}
              {recipe.isDraft && (
                <span className="px-2.5 py-0.5 rounded-full bg-amber-shelf text-white text-xs">草稿</span>
              )}
            </div>
          )}
          <h1 className="font-display text-[2.5rem] sm:text-[3rem] leading-[1.1] text-ink m-0">
            {recipe.title}
          </h1>
          {recipe.tags.length > 0 && (
            <p className="mt-2 mb-0 text-sm text-ink-muted">{recipe.tags.join('   ')}</p>
          )}
          {noteText && (
            <p className="mt-4 mb-0 pl-3.5 border-l-[3px] border-amber-shelf text-[0.9375rem] text-ink leading-relaxed max-w-[38em]">
              {noteText}
            </p>
          )}
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-x-10 gap-y-8 items-start">
          {/* Bowls on the counter */}
          <section className="lg:col-span-5 lg:sticky lg:top-4" aria-labelledby="bowls-heading">
            <h2 id="bowls-heading" className="text-base font-bold text-ink m-0 mb-3 tabular-nums">
              {prepBowlCount > 0 ? `用料（${prepBowlCount} 碗）` : '用料'}
            </h2>

            {prepBatches.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-x-3 gap-y-4 mb-6 items-start">
                {prepBatches.map(batch => (
                  <Bowl key={batch.id} batch={batch} index={batches.indexOf(batch)} />
                ))}
              </div>
            )}

            {seasoningBatches.map(batch => (
              <SeasoningShelf key={batch.id} batch={batch} />
            ))}
          </section>

          {/* Steps */}
          <section className="lg:col-span-7" aria-labelledby="steps-heading">
            <div className="flex items-baseline justify-between gap-3 mb-1">
              <h2 id="steps-heading" className="text-base font-bold text-ink m-0 tabular-nums">
                步骤（{recipe.steps.length}）
              </h2>
              <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
                <Timer className="w-3.5 h-3.5 text-rim" aria-hidden="true" />
                点时间就开始倒计时
              </span>
            </div>

            {recipe.steps.length === 0 ? (
              <p className="py-8 text-center text-sm text-ink-muted">还没写做法。</p>
            ) : (
              <ol className="list-none m-0 p-0">
                {recipe.steps.map((step) => {
                  const segments = buildStepSegments(step)
                  return (
                    <li
                      key={step.stepNo}
                      className="grid grid-cols-[2.25rem_1fr] gap-x-3 py-4 border-b border-line last:border-b-0"
                    >
                      <span
                        aria-hidden="true"
                        className="font-display text-[2rem] leading-none text-rim tabular-nums text-right pt-0.5"
                      >
                        {step.stepNo}
                      </span>
                      <div className="text-[1.0625rem] text-ink leading-[1.75] max-w-[34em]">
                        <span className="sr-only">第 {step.stepNo} 步：</span>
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
                              <Timer className="w-3.5 h-3.5" aria-hidden="true" />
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

      {/* Bottom action bar */}
      <div className="fixed bottom-0 left-0 right-0 z-30 bg-surface border-t border-line safe-bottom-bar">
        <div className="max-w-3xl mx-auto px-3 py-2.5 flex items-center gap-2.5">
          {recipe.isDraft && role === 'owner' ? (
            <button
              type="button"
              onClick={async () => {
                const ok = await markRecipeCompleted(recipe.id)
                if (ok) {
                  toast('已转为正式菜谱', 'success')
                } else {
                  toast('至少写 1 步做法，才能转为正式菜谱', 'error')
                }
              }}
              className="btn btn-glaze flex-1 !min-h-12"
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
                  className={`btn flex-1 !min-h-12 ${
                    isOrdered ? 'bg-glaze-tint text-glaze border-glaze/30' : 'btn-quiet'
                  }`}
                >
                  {isOrdered ? (
                    <Check className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <UtensilsCrossed className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>{isOrdered ? '已点，去看饭局' : '加入饭局'}</span>
                </button>
              )}
              {recipe.steps.length > 0 && (
                <button
                  type="button"
                  onClick={() => navigate(`/recipes/${recipe.id}/cook`)}
                  className="btn btn-primary flex-1 !min-h-12"
                >
                  <Play className="w-4 h-4 fill-white" aria-hidden="true" />
                  <span>开始跟做</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      <ModalDialog
        open={confirmDeleteOpen}
        title="删除这道菜？"
        onClose={() => setConfirmDeleteOpen(false)}
        maxWidthClass="max-w-sm"
      >
        <div className="flex flex-col gap-4">
          <p className="text-[0.9375rem] text-ink m-0">
            「<strong>{recipe.title}</strong>」会从菜本里删除，删除后不能恢复。
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <button type="button" onClick={() => setConfirmDeleteOpen(false)} autoFocus className="btn btn-quiet">
              取消
            </button>
            <button type="button" onClick={() => void handleDelete()} className="btn btn-danger">
              删除菜谱
            </button>
          </div>
        </div>
      </ModalDialog>
    </AppShell>
  )
}
