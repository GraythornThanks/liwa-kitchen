import { Pause, Play, Plus, Timer, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { formatClock, useTimerStore } from '@/stores/timerStore'
import ModalDialog from './ModalDialog'

interface GlobalTimerBarProps {
  currentRecipeId?: string
}

export default function GlobalTimerBar({ currentRecipeId }: GlobalTimerBarProps) {
  const navigate = useNavigate()
  const timers = useTimerStore(s => s.timers)
  const expiredAlert = useTimerStore(s => s.expiredAlert)
  const togglePause = useTimerStore(s => s.togglePause)
  const addSeconds = useTimerStore(s => s.addSeconds)
  const removeTimer = useTimerStore(s => s.removeTimer)
  const dismissExpiredAlert = useTimerStore(s => s.dismissExpiredAlert)

  return (
    <>
      {timers.length > 0 && (
        <div className="mb-3 flex flex-col gap-2">
          {timers.map(t => (
            <div
              key={t.key}
              className="flex items-center justify-between gap-2 bg-surface border border-hearth/30 rounded-2xl px-3.5 py-2 shadow-sm"
            >
              <button
                type="button"
                onClick={() => {
                  if (t.recipeId && t.recipeId !== currentRecipeId) {
                    navigate(`/recipes/${t.recipeId}`)
                  }
                }}
                className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
              >
                <span
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                    t.paused ? 'bg-amber-tint text-amber-shelf' : 'bg-hearth text-white'
                  }`}
                >
                  <Timer className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs text-ink-muted truncate">
                    {t.recipeTitle} · #{t.stepNo}
                  </div>
                  <div className="text-base font-bold tabular-nums text-ink leading-tight">
                    {formatClock(t.remainingSec)}
                  </div>
                </div>
              </button>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => void addSeconds(t.key, 30)}
                  aria-label="加30秒"
                  className="px-2 py-1 rounded-lg bg-surface-subtle text-xs font-semibold text-ink hover:bg-border-warm/60 cursor-pointer flex items-center gap-0.5"
                >
                  <Plus className="w-3 h-3" aria-hidden="true" />
                  30s
                </button>
                <button
                  type="button"
                  onClick={() => void togglePause(t.key)}
                  aria-label={t.paused ? '继续计时' : '暂停计时'}
                  className="w-8 h-8 rounded-lg bg-hearth-tint text-hearth flex items-center justify-center cursor-pointer"
                >
                  {t.paused ? (
                    <Play className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Pause className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void removeTimer(t.key)}
                  aria-label="取消计时"
                  className="w-8 h-8 rounded-lg bg-surface-subtle text-ink-muted flex items-center justify-center hover:text-red-600 cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ModalDialog
        open={Boolean(expiredAlert)}
        title="烹饪计时完成"
        onClose={dismissExpiredAlert}
        maxWidthClass="max-w-sm"
      >
        {expiredAlert && (
          <div className="flex flex-col gap-4">
            <p className="text-base text-ink m-0 leading-relaxed">
              「<strong className="font-bold">{expiredAlert.recipeTitle}</strong>」步骤{' '}
              {expiredAlert.stepNo}（{expiredAlert.label}）时间到啦！
            </p>
            <button
              type="button"
              onClick={dismissExpiredAlert}
              className="w-full py-2.5 rounded-xl bg-hearth text-white font-semibold cursor-pointer"
            >
              知道了
            </button>
          </div>
        )}
      </ModalDialog>
    </>
  )
}
