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
        <div className="mb-3 flex flex-col gap-1.5" role="status" aria-live="polite">
          {timers.map(t => (
            <div
              key={t.key}
              className={`flex items-center justify-between gap-2 rounded-full pl-2 pr-1.5 py-1.5 text-white ${
                t.paused ? 'bg-amber-shelf' : 'bg-chili'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  if (t.recipeId && t.recipeId !== currentRecipeId) {
                    navigate(`/recipes/${t.recipeId}`)
                  }
                }}
                className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer pl-2"
              >
                <Timer className={`w-5 h-5 shrink-0 ${t.paused ? '' : 'motion-safe:animate-pulse'}`} aria-hidden="true" />
                <span className="font-display text-2xl leading-none tabular-nums">
                  {formatClock(t.remainingSec)}
                </span>
                <span className="text-xs text-white/85 truncate min-w-0">
                  {t.recipeTitle} 第 {t.stepNo} 步{t.paused ? '，已暂停' : ''}
                </span>
              </button>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => void addSeconds(t.key, 30)}
                  aria-label="加30秒"
                  className="h-9 px-2.5 rounded-full bg-white/15 text-xs font-bold hover:bg-white/25 cursor-pointer flex items-center gap-0.5 tabular-nums"
                >
                  <Plus className="w-3 h-3" aria-hidden="true" />
                  30秒
                </button>
                <button
                  type="button"
                  onClick={() => void togglePause(t.key)}
                  aria-label={t.paused ? '继续计时' : '暂停计时'}
                  className="w-9 h-9 rounded-full bg-white text-chili flex items-center justify-center cursor-pointer"
                >
                  {t.paused ? (
                    <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                  ) : (
                    <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void removeTimer(t.key)}
                  aria-label="取消计时"
                  className="w-9 h-9 rounded-full text-white/80 flex items-center justify-center hover:bg-white/15 cursor-pointer"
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
        title="时间到"
        onClose={dismissExpiredAlert}
        maxWidthClass="max-w-sm"
      >
        {expiredAlert && (
          <div className="flex flex-col gap-4">
            <p className="text-base text-ink m-0 leading-relaxed">
              {expiredAlert.recipeTitle}，第 {expiredAlert.stepNo} 步的{' '}
              <strong className="font-bold text-chili">{expiredAlert.label}</strong> 到了，看看锅里。
            </p>
            <button type="button" onClick={dismissExpiredAlert} className="btn btn-primary w-full">
              知道了
            </button>
          </div>
        )}
      </ModalDialog>
    </>
  )
}
