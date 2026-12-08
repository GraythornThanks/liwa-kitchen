import { Flame, Power } from 'lucide-react'

interface StepHeatBadgeProps {
  heat?: string
  inline?: boolean
}

/**
 * Heat is drawn as fire intensity: 大火 = solid chili, 中火 = chili outline,
 * 小火 = amber ember, 关火 = grey. Flame count echoes the stove dial.
 */
export default function StepHeatBadge({ heat, inline = false }: StepHeatBadgeProps) {
  const value = (heat || '').trim()
  if (!value) return null

  const isOff = value === '关火'
  const isHigh = value === '大火' || value.startsWith('大火转')
  const isLow = value === '小火' || value === '中小火'

  const toneClass = isOff
    ? 'bg-surface-subtle text-ink-muted border-line'
    : isHigh
      ? 'bg-chili text-white border-chili'
      : isLow
        ? 'bg-amber-tint text-amber-shelf border-amber-shelf/30'
        : 'bg-chili-tint text-chili border-chili/35'

  const flames = isOff ? 0 : isHigh ? 3 : isLow ? 1 : 2

  return (
    <span
      className={`inline-flex items-center gap-1 pl-1.5 pr-2 py-px rounded-full border-[1.5px] text-[0.8em] font-bold whitespace-nowrap align-[0.1em] ${toneClass} ${
        inline ? 'mr-1.5' : ''
      }`}
    >
      {isOff ? (
        <Power className="w-3 h-3 shrink-0" aria-hidden="true" />
      ) : (
        <span className="inline-flex -space-x-1" aria-hidden="true">
          {Array.from({ length: flames }, (_, i) => (
            <Flame key={i} className="w-3 h-3 shrink-0 fill-current" />
          ))}
        </span>
      )}
      <span>{value}</span>
    </span>
  )
}
