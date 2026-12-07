import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  GalleryHorizontalEnd,
  LayoutList,
  Sun,
  Timer,
} from 'lucide-react'
import AppShell from '@/components/AppShell'
import StepHeatBadge from '@/components/StepHeatBadge'
import { countPrepBowls } from '@/core/parser'
import { buildStepSegments } from '@/core/timerTokens'
import { useRecipeStore } from '@/stores/recipeStore'
import { formatClock, useTimerStore } from '@/stores/timerStore'
import { toast } from '@/stores/toastStore'

export default function CookModePage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const recipe = useRecipeStore(s => s.recipes.find(r => r.id === id))
  const keepScreenAwake = useTimerStore(s => s.keepScreenAwake)
  const setPageKeepAwake = useTimerStore(s => s.setPageKeepAwake)
  const timers = useTimerStore(s => s.timers)
  const tapRecipeTimeTag = useTimerStore(s => s.tapRecipeTimeTag)
  const getTimer = useTimerStore(s => s.getTimer)

  const [layoutMode, setLayoutMode] = useState<'cards' | 'deck'>('cards')
  const [deckIndex, setDeckIndex] = useState(0)
  const [readyBowls, setReadyBowls] = useState<string[]>([])
  const [doneSteps, setDoneSteps] = useState<number[]>([])

  useEffect(() => {
    void setPageKeepAwake(true)
    return () => {
      void setPageKeepAwake(false)
    }
  }, [setPageKeepAwake])

  const batches = recipe?.ingredientBowls || []
  const prepBowlCount = useMemo(() => countPrepBowls(batches), [batches])

  const badgeMinWidth = useMemo(() => {
    const maxLen = batches.reduce((max, b, idx) => {
      const text = b.name || `碗 ${idx + 1}`
      return Math.max(max, text.replace(/\s+/g, '').length + (text.includes(' ') ? 0.5 : 0))
    }, 2)
    return `${(Math.min(Math.max(maxLen, 2), 6) + 2.0).toFixed(2)}em`
  }, [batches])

  if (!recipe || recipe.steps.length === 0) {
    return (
      <AppShell hideNav>
        <div className="py-16 text-center">
          <p className="text-ink-muted mb-4">该菜谱暂无可跟做的步骤。</p>
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="px-4 py-2 rounded-xl bg-hearth text-white text-sm font-semibold cursor-pointer"
          >
            返回
          </button>
        </div>
      </AppShell>
    )
  }

  const toggleBowl = (bowlId: string) => {
    setReadyBowls(prev =>
      prev.includes(bowlId) ? prev.filter(x => x !== bowlId) : [...prev, bowlId],
    )
  }

  const toggleStep = (stepNo: number) => {
    setDoneSteps(prev =>
      prev.includes(stepNo) ? prev.filter(x => x !== stepNo) : [...prev, stepNo],
    )
  }

  const currentStep = recipe.steps[Math.min(deckIndex, recipe.steps.length - 1)]

  const renderStepContent = (step: typeof currentStep) => {
    const segs = buildStepSegments(step)
    void timers
    return (
      <>
        <StepHeatBadge heat={step.heat} inline />
        {segs.map((seg) => {
          if (seg.type === 'text') return <span key={seg.key}>{seg.content}</span>
          const running = getTimer(recipe.id, seg.key)
          return (
            <button
              key={seg.key}
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                void tapRecipeTimeTag({
                  recipeId: recipe.id,
                  recipeTitle: recipe.title,
                  stepNo: step.stepNo,
                  segKey: seg.key,
                  label: seg.label,
                  seconds: seg.seconds,
                })
              }}
              className={`time-chip ${
                running ? (running.paused ? 'is-paused' : 'is-running') : ''
              }`}
            >
              <Timer className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{running ? formatClock(running.remainingSec) : seg.label}</span>
            </button>
          )
        })}
      </>
    )
  }

  return (
    <AppShell hideNav currentRecipeId={recipe.id}>
      <div className="pb-24">
        {/* Cook mode header */}
        <div className="flex items-center justify-between gap-2 mb-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-surface border border-border-warm text-sm font-semibold text-ink cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span className="truncate max-w-44">{recipe.title}</span>
          </button>

          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-hearth-tint text-hearth text-xs font-semibold">
              <Sun className="w-3.5 h-3.5" aria-hidden="true" />
              {keepScreenAwake ? '屏幕常亮中' : '跟做视图'}
            </span>

            <div className="flex items-center bg-surface border border-border-warm rounded-xl p-0.5">
              <button
                type="button"
                onClick={() => setLayoutMode('cards')}
                aria-label="多卡片流视图"
                className={`w-9 h-8 rounded-lg flex items-center justify-center cursor-pointer ${
                  layoutMode === 'cards' ? 'bg-hearth text-white' : 'text-ink-muted'
                }`}
              >
                <LayoutList className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode('deck')}
                aria-label="单卡翻页视图"
                className={`w-9 h-8 rounded-lg flex items-center justify-center cursor-pointer ${
                  layoutMode === 'deck' ? 'bg-hearth text-white' : 'text-ink-muted'
                }`}
              >
                <GalleryHorizontalEnd className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* Prep Bowls checklist */}
        {batches.length > 0 && (
          <section className="mb-4">
            <div className="flex items-center justify-between px-1 mb-2">
              <h2 className="text-sm font-bold text-ink m-0 tabular-nums">
                备菜核对（{readyBowls.length}/{batches.length}）· {prepBowlCount} 碗
              </h2>
              <span className="text-xs text-ink-muted">点选备齐打勾</span>
            </div>
            <div className="flex flex-col gap-2">
              {batches.map((batch, bIdx) => {
                const checked = readyBowls.includes(batch.id)
                const isSeasoning = batch.name.trim() === '调料'
                return (
                  <button
                    key={batch.id}
                    type="button"
                    onClick={() => toggleBowl(batch.id)}
                    className={`w-full text-left bg-surface rounded-2xl px-3.5 py-2.5 border flex items-start gap-3 transition-opacity cursor-pointer ${
                      checked ? 'border-sage/40 opacity-55' : 'border-border-warm'
                    }`}
                  >
                    <div className="shrink-0 pt-0.5 text-sm" style={{ minWidth: badgeMinWidth }}>
                      <span
                        className={`inline-flex items-center justify-center gap-1 w-full whitespace-nowrap text-xs font-bold px-2 py-1 rounded-lg ${
                          checked
                            ? 'bg-sage-tint text-sage'
                            : isSeasoning
                              ? 'bg-amber-tint text-amber-shelf'
                              : 'bg-hearth-tint text-hearth'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" aria-hidden="true" />}
                        {batch.name || `碗 ${bIdx + 1}`}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 flex-1">
                      {batch.items.map((line, iIdx) => (
                        <span
                          key={`${batch.id}-${iIdx}`}
                          className="text-sm bg-canvas text-ink px-2.5 py-0.5 rounded-lg border border-border-warm/70"
                        >
                          {line}
                        </span>
                      ))}
                    </div>
                  </button>
                )
              })}
            </div>
          </section>
        )}

        {/* Steps view */}
        {layoutMode === 'cards' ? (
          <div className="flex flex-col gap-3">
            {recipe.steps.map((step) => {
              const done = doneSteps.includes(step.stepNo)
              return (
                <div
                  key={step.stepNo}
                  onClick={() => toggleStep(step.stepNo)}
                  className={`bg-surface rounded-2xl p-4 sm:p-5 border transition-opacity cursor-pointer flex items-start gap-3.5 ${
                    done ? 'border-sage/40 opacity-55' : 'border-border-warm'
                  }`}
                >
                  <span
                    className={`w-8 h-8 rounded-full text-sm font-bold tabular-nums flex items-center justify-center shrink-0 mt-0.5 ${
                      done ? 'bg-sage text-white' : 'bg-hearth text-white'
                    }`}
                  >
                    {done ? <Check className="w-4 h-4" aria-hidden="true" /> : step.stepNo}
                  </span>
                  <div className="flex-1 text-lg font-medium text-ink leading-relaxed">
                    {renderStepContent(step)}
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="bg-surface rounded-3xl p-6 border border-border-warm shadow-sm min-h-64 flex flex-col justify-between gap-6">
            <div>
              <div className="flex items-center justify-between mb-4">
                <span className="px-3 py-1 rounded-full bg-hearth text-white text-sm font-bold tabular-nums">
                  #{currentStep.stepNo} / {recipe.steps.length}
                </span>
                <StepHeatBadge heat={currentStep.heat} />
              </div>
              <div className="text-xl sm:text-2xl font-bold text-ink leading-relaxed">
                {renderStepContent(currentStep)}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-4 border-t border-border-warm">
              <button
                type="button"
                disabled={deckIndex === 0}
                onClick={() => setDeckIndex(i => Math.max(0, i - 1))}
                className="flex-1 py-3 rounded-xl bg-surface-subtle border border-border-warm text-sm font-bold text-ink disabled:opacity-40 flex items-center justify-center gap-1 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                <span>上一步</span>
              </button>
              <button
                type="button"
                disabled={deckIndex >= recipe.steps.length - 1}
                onClick={() => setDeckIndex(i => Math.min(recipe.steps.length - 1, i + 1))}
                className="flex-1 py-3 rounded-xl bg-hearth text-white text-sm font-bold disabled:opacity-40 flex items-center justify-center gap-1 cursor-pointer"
              >
                <span>下一步</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="fixed bottom-0 left-0 right-0 z-30 bg-surface/95 backdrop-blur-md border-t border-border-warm safe-bottom-bar">
        <div className="max-w-lg mx-auto px-3 py-2">
          <button
            type="button"
            onClick={() => {
              toast(`「${recipe.title}」顺利出锅！`, 'success')
              navigate(-1)
            }}
            className="w-full py-3 rounded-xl bg-sage text-white font-bold text-base cursor-pointer"
          >
            出锅完成
          </button>
        </div>
      </div>
    </AppShell>
  )
}
