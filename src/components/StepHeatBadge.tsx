import { Flame, Power } from 'lucide-react'

interface StepHeatBadgeProps {
  heat?: string
  inline?: boolean
}

export default function StepHeatBadge({ heat, inline = false }: StepHeatBadgeProps) {
  const value = (heat || '').trim()
  if (!value) return null

  const isOff = value === '关火'
  const isHigh = value === '大火' || value.startsWith('大火转')
  const isLow = value === '小火' || value === '中小火'

  const toneClass = isOff
    ? 'bg-stone-100 text-stone-700 border-stone-300'
    : isHigh
      ? 'bg-red-50 text-red-700 border-red-200'
      : isLow
        ? 'bg-amber-50 text-amber-800 border-amber-200'
        : 'bg-hearth-tint text-hearth border-hearth/25'

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-xs font-bold whitespace-nowrap align-baseline ${toneClass} ${
        inline ? 'mr-1.5' : ''
      }`}
    >
      {isOff ? (
        <Power className="w-3 h-3 shrink-0" aria-hidden="true" />
      ) : (
        <Flame className="w-3 h-3 shrink-0" aria-hidden="true" />
      )}
      <span>{value}</span>
    </span>
  )
}
