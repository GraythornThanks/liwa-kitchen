import { useEffect, useId, useRef, type ReactNode, type SyntheticEvent } from 'react'
import { X } from 'lucide-react'

interface ModalDialogProps {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  maxWidthClass?: string
  /** Focus the first field in the body on open. Disable for browse-first sheets to avoid popping the mobile keyboard. */
  autoFocusBody?: boolean
  /** Optional controls rendered in the title row, left of the close button. */
  headerExtra?: ReactNode
}

export default function ModalDialog({
  open,
  title,
  onClose,
  children,
  maxWidthClass = 'max-w-lg',
  autoFocusBody = true,
  headerExtra,
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
      if (!autoFocusBody) return
      // showModal() focuses the first focusable (the close button). Move focus to the
      // first field, or else the first action in the body, so typing can start at once.
      const body = dialog.querySelector('[data-dialog-body]')
      const target = body?.querySelector<HTMLElement>(
        'input:not([type="hidden"]):not([disabled]), textarea, select, button:not([disabled])',
      )
      target?.focus()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  // Safari fallback for light-dismiss when <dialog closedby="any"> is unsupported
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if ('closedBy' in HTMLDialogElement.prototype) return

    let pressedOutside = false
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect()
      return (
        e.clientX < r.left
        || e.clientX > r.right
        || e.clientY < r.top
        || e.clientY > r.bottom
      )
    }

    const onDown = (e: PointerEvent) => {
      pressedOutside = e.target === dialog && isOutside(e)
    }
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && e.target === dialog && isOutside(e)) {
        dialog.close()
      }
      pressedOutside = false
    }

    dialog.addEventListener('pointerdown', onDown)
    dialog.addEventListener('pointerup', onUp)
    return () => {
      dialog.removeEventListener('pointerdown', onDown)
      dialog.removeEventListener('pointerup', onUp)
    }
  }, [])

  const handleClose = (e: SyntheticEvent<HTMLDialogElement>) => {
    e.stopPropagation()
    if (e.target !== dialogRef.current) return
    if (dialogRef.current) {
      dialogRef.current.returnValue = ''
    }
    onClose()
  }

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby={titleId}
      onClose={handleClose}
      className={`sheet ${maxWidthClass}`}
    >
      <div className="bg-surface rounded-t-[1.25rem] sm:rounded-2xl overflow-hidden flex flex-col max-h-[88dvh] shadow-[0_-8px_40px_rgba(16,28,56,0.25)] sm:shadow-[0_20px_60px_rgba(16,28,56,0.3)]">
        <div aria-hidden="true" className="sm:hidden mx-auto mt-2.5 h-1 w-10 rounded-full bg-line" />
        <div className="flex items-center justify-between gap-3 pl-5 pr-3 pt-3 sm:pt-4 pb-1">
          <h1 id={titleId} className="font-display text-[1.375rem] text-ink m-0 leading-tight">
            {title}
          </h1>
          {headerExtra && <div className="flex items-center gap-1">{headerExtra}</div>}
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="关闭弹窗"
            className="icon-btn text-ink-muted"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
        <div data-dialog-body className="px-5 pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom))] overflow-y-auto thin-scroll">{children}</div>
      </div>
    </dialog>
  )
}
