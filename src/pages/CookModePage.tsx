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
import { Bowl, isSeasoningBatch } from '@/components/Bowls'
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

  if (!recipe || recipe.steps.length === 0) {
    return (
      <AppShell hideNav>
        <div className="py-16 text-center">
          <p className="text-ink-muted mb-4">该菜谱暂无可跟做的步骤。</p>
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="btn btn-primary"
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
              <Timer className="w-4 h-4" aria-hidden="true" />
              <span>{running ? formatClock(running.remainingSec) : seg.label}</span>
            </button>
          )
        })}
      </>
    )
  }

  const prepBatches = batches.filter(b => !isSeasoningBatch(b))
  const seasoningBatches = batches.filter(isSeasoningBatch)
  const nextStepNo = recipe.steps.find(st => !doneSteps.includes(st.stepNo))?.stepNo

  return (
    <AppShell hideNav currentRecipeId={recipe.id} theme="cook" narrow>
      <div className="pb-28">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 -mx-2 mb-4">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="返回"
            className="icon-btn !text-ink hover:!bg-surface"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </button>
          <h1 className="flex-1 min-w-0 font-display text-2xl leading-none text-ink m-0 truncate">
            {recipe.title}
          </h1>
          <span
            className="hidden sm:inline-flex items-center gap-1 text-xs text-ink-muted"
            title={keepScreenAwake ? '屏幕常亮中' : '跟做视图'}
          >
            <Sun className="w-3.5 h-3.5" aria-hidden="true" />
            {keepScreenAwake ? '屏幕常亮' : '跟做中'}
          </span>
          <div className="flex items-center rounded-full p-0.5 bg-surface border border-line">
            <button
              type="button"
              onClick={() => setLayoutMode('cards')}
              aria-label="多卡片流视图"
              aria-pressed={layoutMode === 'cards'}
              className={`w-10 h-9 min-h-0 rounded-full flex items-center justify-center cursor-pointer ${
                layoutMode === 'cards' ? 'bg-ink text-canvas' : 'text-ink-muted'
              }`}
            >
              <LayoutList className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode('deck')}
              aria-label="单卡翻页视图"
              aria-pressed={layoutMode === 'deck'}
              className={`w-10 h-9 min-h-0 rounded-full flex items-center justify-center cursor-pointer ${
                layoutMode === 'deck' ? 'bg-ink text-canvas' : 'text-ink-muted'
              }`}
            >
              <GalleryHorizontalEnd className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Prep bowls: tap each one once it is ready */}
        {batches.length > 0 && (
          <section className="mb-6" aria-labelledby="prep-heading">
            <div className="flex items-baseline justify-between mb-3">
              <h2 id="prep-heading" className="text-sm font-bold text-ink m-0 tabular-nums">
                备齐 {readyBowls.length}/{batches.length}
                {prepBowlCount > 0 && <span className="font-normal text-ink-muted">，共 {prepBowlCount} 碗</span>}
              </h2>
              <span className="text-xs text-ink-muted">备好一碗点一下</span>
            </div>
            {prepBatches.length > 0 && (
              <div className="flex gap-3 overflow-x-auto no-scrollbar -mx-4 px-4 sm:-mx-6 sm:px-6 pb-1 items-start">
                {prepBatches.map(batch => (
                  <div key={batch.id} className="shrink-0 w-[9.5rem] [&>.bowl]:w-full">
                    <Bowl
                      batch={batch}
                      index={batches.indexOf(batch)}
                      ready={readyBowls.includes(batch.id)}
                      onToggle={() => toggleBowl(batch.id)}
                    />
                  </div>
                ))}
              </div>
            )}
            {seasoningBatches.map(batch => {
              const ready = readyBowls.includes(batch.id)
              return (
                <button
                  key={batch.id}
                  type="button"
                  onClick={() => toggleBowl(batch.id)}
                  aria-pressed={ready}
                  className={`mt-3 w-full text-left rounded-xl px-3.5 py-2.5 border-[1.5px] cursor-pointer flex items-start gap-3 ${
                    ready ? 'border-[#7FD1A4] bg-[#1B5B57]' : 'border-line'
                  }`}
                >
                  <span
                    className={`shrink-0 mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                      ready ? 'bg-[#7FD1A4] border-[#7FD1A4] text-[#0E3A26]' : 'border-ink-muted'
                    }`}
                  >
                    {ready && <Check className="w-3 h-3" strokeWidth={3} aria-hidden="true" />}
                  </span>
                  <span className="min-w-0">
                    <span className="font-display text-lg leading-none text-ink">调料</span>
                    <span className="block text-sm text-ink-muted mt-1">{batch.items.join('、')}</span>
                  </span>
                </button>
              )
            })}
          </section>
        )}

        {/* Steps */}
        {layoutMode === 'cards' ? (
          <ol className="list-none m-0 p-0 flex flex-col gap-2">
            {recipe.steps.map((step) => {
              const done = doneSteps.includes(step.stepNo)
              const isNext = step.stepNo === nextStepNo
              return (
                <li key={step.stepNo}>
                  <div
                    role="button"
                    tabIndex={0}
                    aria-pressed={done}
                    onClick={() => toggleStep(step.stepNo)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        toggleStep(step.stepNo)
                      }
                    }}
                    className={`grid grid-cols-[2.5rem_1fr] gap-x-3 rounded-xl p-4 cursor-pointer transition-[opacity,background-color] ${
                      done
                        ? 'opacity-45'
                        : isNext
                          ? 'bg-surface ring-2 ring-ink/80'
                          : 'bg-surface/50'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="font-display text-[2.25rem] leading-none text-ink tabular-nums text-right"
                    >
                      {done ? <Check className="w-7 h-7 ml-auto text-[#7FD1A4]" strokeWidth={3} /> : step.stepNo}
                    </span>
                    <div className="text-xl font-medium text-ink leading-[1.7]">
                      <span className="sr-only">第 {step.stepNo} 步{done ? '，已完成' : ''}：</span>
                      {renderStepContent(step)}
                    </div>
                  </div>
                </li>
              )
            })}
          </ol>
        ) : (
          <div className="rounded-2xl bg-surface p-6 sm:p-8 min-h-[22rem] flex flex-col justify-between gap-8">
            <div>
              <div className="flex items-center justify-between mb-5">
                <span className="font-display text-ink tabular-nums leading-none">
                  <span className="text-[3.5rem]">{currentStep.stepNo}</span>
                  <span className="text-xl text-ink-muted"> / {recipe.steps.length}</span>
                </span>
                <span className="text-lg">
                  <StepHeatBadge heat={currentStep.heat} />
                </span>
              </div>
              <div className="text-2xl sm:text-[1.75rem] font-semibold text-ink leading-[1.65]">
                {renderStepContent({ ...currentStep, heat: undefined })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={deckIndex === 0}
                onClick={() => setDeckIndex(i => Math.max(0, i - 1))}
                className="btn !min-h-14 border-line text-ink disabled:opacity-30"
              >
                <ChevronLeft className="w-5 h-5" aria-hidden="true" />
                <span>上一步</span>
              </button>
              <button
                type="button"
                disabled={deckIndex >= recipe.steps.length - 1}
                onClick={() => setDeckIndex(i => Math.min(recipe.steps.length - 1, i + 1))}
                className="btn !min-h-14 bg-ink text-canvas disabled:opacity-30"
              >
                <span>下一步</span>
                <ChevronRight className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="fixed bottom-0 left-0 right-0 z-30 bg-canvas/95 border-t border-line safe-bottom-bar">
        <div className="max-w-lg mx-auto px-3 py-2.5">
          <button
            type="button"
            onClick={() => {
              toast(`「${recipe.title}」出锅了`, 'success')
              navigate(-1)
            }}
            className="btn w-full !min-h-13 bg-ink text-canvas text-base"
          >
            <Check className="w-5 h-5" aria-hidden="true" />
            出锅完成
          </button>
        </div>
      </div>
    </AppShell>
  )
}
