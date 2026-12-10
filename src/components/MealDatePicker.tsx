import { useMemo, useState } from 'react'
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react'
import { formatMealDate } from '@/core/formatDate'
import ModalDialog from './ModalDialog'

interface MealDatePickerProps {
  value: string
  onChange: (isoDate: string) => void
}

function toIso(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function parseIso(iso: string): Date {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return new Date()
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
}

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日']

export default function MealDatePicker({ value, onChange }: MealDatePickerProps) {
  const [open, setOpen] = useState(false)
  const initialDate = parseIso(value || toIso(new Date()))
  const [viewYear, setViewYear] = useState(initialDate.getFullYear())
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth())

  const today = new Date()
  const todayIso = toIso(today)
  const isAtMinMonth =
    viewYear < today.getFullYear()
    || (viewYear === today.getFullYear() && viewMonth <= today.getMonth())

  const presets = useMemo(() => {
    const now = new Date()
    const tomorrow = new Date(now)
    tomorrow.setDate(now.getDate() + 1)
    const weekend = new Date(now)
    const diffToSat = (6 - now.getDay() + 7) % 7 || 7
    weekend.setDate(now.getDate() + diffToSat)
    return [
      { label: '今天', iso: toIso(now) },
      { label: '明天', iso: toIso(tomorrow) },
      { label: '本周末', iso: toIso(weekend) },
    ]
  }, [])

  const cells = useMemo(() => {
    const first = new Date(viewYear, viewMonth, 1)
    const startPad = (first.getDay() + 6) % 7 // Monday = 0
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
    const list: Array<{ iso: string | null; day: number | null }> = []
    for (let i = 0; i < startPad; i += 1) list.push({ iso: null, day: null })
    for (let d = 1; d <= daysInMonth; d += 1) {
      const dt = new Date(viewYear, viewMonth, d)
      list.push({ iso: toIso(dt), day: d })
    }
    return list
  }, [viewYear, viewMonth])

  const shiftMonth = (delta: number) => {
    if (delta < 0 && isAtMinMonth) return
    const d = new Date(viewYear, viewMonth + delta, 1)
    setViewYear(d.getFullYear())
    setViewMonth(d.getMonth())
  }

  const pick = (iso: string) => {
    if (iso < todayIso) return
    onChange(iso)
    setOpen(false)
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          const cur = parseIso(value || todayIso)
          setViewYear(cur.getFullYear())
          setViewMonth(cur.getMonth())
          setOpen(true)
        }}
        className="date-trigger inline-flex items-center gap-2 px-3.5 h-11 rounded-full bg-surface border-[1.5px] border-line text-[0.9375rem] font-semibold text-ink hover:border-rim cursor-pointer tabular-nums"
      >
        <Calendar className="w-4 h-4 text-rim shrink-0" aria-hidden="true" />
        <span>{formatMealDate(value || todayIso)}</span>
      </button>

      <ModalDialog open={open} title="哪天吃" onClose={() => setOpen(false)} maxWidthClass="max-w-sm">
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            {presets.map(p => (
              <button
                key={p.label}
                type="button"
                onClick={() => pick(p.iso)}
                aria-pressed={value === p.iso}
                className="chip flex-1 justify-center"
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              disabled={isAtMinMonth}
              onClick={() => shiftMonth(-1)}
              aria-label="上个月"
              className="icon-btn disabled:opacity-30 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <span className="font-display text-xl text-ink tabular-nums" aria-live="polite">
              {viewYear} 年 {viewMonth + 1} 月
            </span>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="下个月"
              className="icon-btn"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-xs text-ink-muted font-medium">
            {WEEKDAYS.map(w => (
              <div key={w} className="py-1">
                {w}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {cells.map((cell, idx) => {
              if (!cell.iso) return <div key={`pad-${idx}`} />
              const isPast = cell.iso < todayIso
              return (
                <button
                  key={cell.iso}
                  type="button"
                  disabled={isPast}
                  onClick={() => pick(cell.iso!)}
                  aria-pressed={value === cell.iso}
                  aria-current={cell.iso === todayIso ? 'date' : undefined}
                  className={`h-10 rounded-full text-sm tabular-nums font-medium flex items-center justify-center transition-colors ${
                    isPast
                      ? 'text-ink-muted/35 bg-surface-subtle/60 cursor-not-allowed'
                      : value === cell.iso
                        ? 'bg-rim text-white font-bold cursor-pointer'
                        : cell.iso === todayIso
                          ? 'text-rim font-bold ring-[1.5px] ring-inset ring-rim/40 cursor-pointer hover:bg-surface-subtle'
                          : 'text-ink cursor-pointer hover:bg-surface-subtle'
                  }`}
                >
                  {cell.day}
                </button>
              )
            })}
          </div>
        </div>
      </ModalDialog>
    </>
  )
}
