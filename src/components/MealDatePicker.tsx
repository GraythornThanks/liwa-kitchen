import { useMemo, useState } from 'react'
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react'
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

  const todayIso = toIso(new Date())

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
    const d = new Date(viewYear, viewMonth + delta, 1)
    setViewYear(d.getFullYear())
    setViewMonth(d.getMonth())
  }

  const pick = (iso: string) => {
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
        className="date-trigger inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-surface-subtle border border-border-warm text-sm font-medium text-ink hover:border-hearth/50 cursor-pointer tabular-nums"
      >
        <Calendar className="w-4 h-4 text-hearth shrink-0" aria-hidden="true" />
        <span>{value || todayIso}</span>
      </button>

      <ModalDialog open={open} title="选择饭局日期" onClose={() => setOpen(false)} maxWidthClass="max-w-sm">
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            {presets.map(p => (
              <button
                key={p.label}
                type="button"
                onClick={() => pick(p.iso)}
                className={`flex-1 py-1.5 rounded-xl text-sm font-semibold border cursor-pointer ${
                  value === p.iso
                    ? 'bg-hearth text-white border-hearth'
                    : 'bg-surface-subtle text-ink border-border-warm hover:border-hearth/40'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="上个月"
              className="w-9 h-9 rounded-xl bg-surface-subtle flex items-center justify-center text-ink cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <span className="text-sm font-bold text-ink tabular-nums">
              {viewYear} 年 {viewMonth + 1} 月
            </span>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="下个月"
              className="w-9 h-9 rounded-xl bg-surface-subtle flex items-center justify-center text-ink cursor-pointer"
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
            {cells.map((cell, idx) =>
              cell.iso ? (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => pick(cell.iso!)}
                  className={`h-9 rounded-xl text-sm tabular-nums font-medium flex items-center justify-center cursor-pointer transition-colors ${
                    value === cell.iso
                      ? 'bg-hearth text-white font-bold'
                      : cell.iso === todayIso
                        ? 'bg-hearth-tint text-hearth font-bold border border-hearth/30'
                        : 'text-ink hover:bg-surface-subtle'
                  }`}
                >
                  {cell.day}
                </button>
              ) : (
                <div key={`pad-${idx}`} />
              ),
            )}
          </div>
        </div>
      </ModalDialog>
    </>
  )
}
