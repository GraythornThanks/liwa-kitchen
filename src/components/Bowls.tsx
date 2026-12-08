import type { IngredientBowl } from '@/types/domain'

/** "牛肉 逆纹切片" → { name: "牛肉", note: "逆纹切片" } */
export function splitBowlItem(line: string): { name: string; note: string } {
  const trimmed = line.trim()
  const idx = trimmed.search(/\s/)
  if (idx < 0) return { name: trimmed, note: '' }
  return { name: trimmed.slice(0, idx), note: trimmed.slice(idx).trim() }
}

export const isSeasoningBatch = (b: IngredientBowl) => b.name.trim() === '调料'

/** One tiny bowl silhouette per prep bowl. */
export function BowlGlyphs({ count, className = '' }: { count: number; className?: string }) {
  if (count <= 0) return null
  const shown = Math.min(count, 5)
  return (
    <span className={`bowl-glyphs ${className}`} role="img" aria-label={`${count} 碗备菜`}>
      {Array.from({ length: shown }, (_, i) => (
        <span key={i} className="bowl-glyph" />
      ))}
      {count > shown && <span className="text-[0.625rem] leading-none font-bold ml-0.5">+{count - shown}</span>}
    </span>
  )
}

interface BowlProps {
  batch: IngredientBowl
  index: number
  ready?: boolean
  onToggle?: () => void
}

export function Bowl({ batch, index, ready = false, onToggle }: BowlProps) {
  const label = batch.name || `碗 ${index + 1}`
  const body = (
    <>
      <span className="bowl-rim">{label}</span>
      <span className="bowl-body">
        {batch.items.map((line, i) => {
          const { name, note } = splitBowlItem(line)
          return (
            <span key={`${batch.id}-${i}`} className="bowl-item">
              <b>{name}</b>
              {note && <small>{note}</small>}
            </span>
          )
        })}
      </span>
    </>
  )
  if (onToggle) {
    return (
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={ready}
        aria-label={`${label}${ready ? '，已备齐' : ''}`}
        className={`bowl cursor-pointer ${ready ? 'is-ready' : ''}`}
      >
        {body}
      </button>
    )
  }
  return <div className={`bowl ${ready ? 'is-ready' : ''}`}>{body}</div>
}

/** Seasonings are not bowls: they stand on the shelf, taken straight from the cabinet. */
export function SeasoningShelf({ batch }: { batch: IngredientBowl }) {
  return (
    <div>
      <div className="flex items-baseline justify-between mb-2">
        <span className="font-display text-lg text-amber-shelf">调料</span>
        <span className="text-xs text-ink-muted">从柜子里拿出来，摆在灶台边</span>
      </div>
      <div className="shelf">
        {batch.items.map((item, i) => (
          <span key={`${batch.id}-${i}`} className="shelf-item">
            {item}
          </span>
        ))}
      </div>
    </div>
  )
}
