import { useToastStore } from '@/stores/toastStore'

export default function ToastHost() {
  const items = useToastStore(s => s.items)
  const dismiss = useToastStore(s => s.dismiss)

  if (items.length === 0) return null

  return (
    <div
      aria-live="polite"
      className="fixed top-[max(1rem,env(safe-area-inset-top))] left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-2 pointer-events-none px-4 w-full max-w-md"
    >
      {items.map(item => (
        <button
          key={item.id}
          type="button"
          onClick={() => dismiss(item.id)}
          className={`pointer-events-auto px-4 py-2 rounded-full text-sm font-medium shadow-lg border transition-opacity cursor-pointer ${
            item.tone === 'error'
              ? 'bg-chili text-white border-chili'
              : item.tone === 'success'
                ? 'bg-glaze text-white border-glaze'
                : 'bg-ink text-white border-ink/80'
          }`}
        >
          {item.text}
        </button>
      ))}
    </div>
  )
}
