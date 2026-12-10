import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { ChevronDown, Pencil, Plus, X } from 'lucide-react'

interface QuickPickComboInputProps {
  value: string
  onChange: (next: string) => void
  onSubmit: () => void
  placeholder: string
  inputAriaLabel: string
  submitLabel: string
  submitAriaLabel: string
  dropdownLabel: string
  panelTitle: string
  options: string[]
  isOptionActive?: (item: string) => boolean
  onPickOption: (item: string) => void
  onAddOption: (name: string) => Promise<boolean> | void
  onRemoveOption: (name: string) => Promise<void> | void
  newOptionPlaceholder: string
}

export default function QuickPickComboInput({
  value,
  onChange,
  onSubmit,
  placeholder,
  inputAriaLabel,
  submitLabel,
  submitAriaLabel,
  dropdownLabel,
  panelTitle,
  options,
  isOptionActive,
  onPickOption,
  onAddOption,
  onRemoveOption,
  newOptionPlaceholder,
}: QuickPickComboInputProps) {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [newOption, setNewOption] = useState('')

  const panelId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  // Dismiss when clicking/tapping outside or pressing Escape
  useEffect(() => {
    if (!open) return

    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false)
        setEditing(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        setEditing(false)
        triggerRef.current?.focus()
      }
    }

    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const displayedOptions = useMemo(() => {
    if (editing) return options
    const q = value.trim().toLowerCase()
    if (!q) return options
    const matched = options.filter(item => item.toLowerCase().includes(q))
    return matched.length > 0 ? matched : options
  }, [editing, options, value])

  const handleAddOption = async () => {
    const clean = newOption.trim()
    if (!clean) return
    await onAddOption(clean)
    setNewOption('')
  }

  return (
    <div ref={rootRef} className="relative z-20">
      <div className="flex items-center gap-2">
        <div className="flex-1 min-w-0 flex items-center rounded-full bg-surface border-[1.5px] border-line focus-within:border-rim focus-within:ring-2 focus-within:ring-rim/15 transition-colors">
          <input
            type="text"
            value={value}
            onChange={e => onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                onSubmit()
              }
            }}
            placeholder={placeholder}
            aria-label={inputAriaLabel}
            className="flex-1 min-w-0 h-11 bg-transparent pl-4 pr-1 text-[0.9375rem] text-ink placeholder:text-ink-muted/70 focus:outline-none"
          />
          <button
            ref={triggerRef}
            type="button"
            aria-label={dropdownLabel}
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => {
              setOpen((prev) => {
                if (prev) setEditing(false)
                return !prev
              })
            }}
            className={`shrink-0 inline-flex items-center justify-center w-10 h-10 mr-0.5 rounded-full transition-colors cursor-pointer ${
              open
                ? 'text-rim bg-rim-tint'
                : 'text-ink-muted hover:text-rim hover:bg-surface-subtle'
            }`}
          >
            <ChevronDown
              className={`w-4 h-4 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>
        </div>

        <button
          type="button"
          onClick={onSubmit}
          aria-label={submitAriaLabel}
          className="btn btn-primary shrink-0 !px-4"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>{submitLabel}</span>
        </button>
      </div>

      {open && (
        <div
          id={panelId}
          role="region"
          aria-label={panelTitle}
          className="absolute left-0 right-0 top-[calc(100%+0.375rem)] z-30 panel border-rim/25 shadow-[0_12px_32px_rgba(23,34,56,0.16)] p-3 flex flex-col gap-2.5 max-h-[55dvh] overflow-y-auto thin-scroll"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-ink-muted tabular-nums">
              {panelTitle}
              {options.length > 0 ? `（${options.length}）` : ''}
            </span>
            <button
              type="button"
              aria-pressed={editing}
              onClick={() => setEditing(v => !v)}
              className={`inline-flex items-center gap-1 px-2.5 h-8 min-h-0 rounded-full text-xs font-semibold border cursor-pointer transition-colors ${
                editing
                  ? 'border-rim bg-rim-tint text-rim'
                  : 'border-dashed border-line text-ink-muted hover:text-rim hover:border-rim/50'
              }`}
            >
              <Pencil className="w-3 h-3" aria-hidden="true" />
              <span>{editing ? '完成' : '编辑'}</span>
            </button>
          </div>

          {displayedOptions.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {displayedOptions.map((item) => {
                const active = Boolean(isOptionActive?.(item))
                const activeCls = active
                  ? '!bg-glaze-tint !border-glaze/40 !text-glaze font-semibold'
                  : ''
                return editing ? (
                  <span key={item} className={`chip !pr-1 !cursor-default ${activeCls}`}>
                    <button
                      type="button"
                      onClick={() => onPickOption(item)}
                      className="cursor-pointer min-h-0"
                    >
                      {active ? '✓ ' : '+ '}
                      {item}
                    </button>
                    <button
                      type="button"
                      onClick={() => void onRemoveOption(item)}
                      aria-label={`移除常用项 ${item}`}
                      className="w-7 h-7 min-h-0 rounded-full inline-flex items-center justify-center text-chili hover:bg-chili-tint cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </span>
                ) : (
                  <button
                    key={item}
                    type="button"
                    onClick={() => onPickOption(item)}
                    className={`chip ${activeCls}`}
                  >
                    {active ? '✓ ' : '+ '}
                    {item}
                  </button>
                )
              })}
            </div>
          ) : (
            <p className="m-0 text-xs text-ink-muted py-1">
              {editing ? '在下方添加常用项' : '还没有常用项，点右上角「编辑」添加'}
            </p>
          )}

          {editing && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void handleAddOption()
              }}
              className="flex items-center gap-2 pt-2 border-t border-line"
            >
              <input
                type="text"
                value={newOption}
                onChange={e => setNewOption(e.target.value)}
                placeholder={newOptionPlaceholder}
                aria-label={newOptionPlaceholder}
                className="field flex-1 min-w-0 !h-10 !text-sm"
              />
              <button type="submit" className="btn btn-quiet btn-sm shrink-0">
                添加
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  )
}
