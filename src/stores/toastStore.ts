import { create } from 'zustand'

export interface ToastItem {
  id: number
  text: string
  tone: 'default' | 'success' | 'error'
}

interface ToastState {
  items: ToastItem[]
  show: (text: string, tone?: ToastItem['tone'], durationMs?: number) => void
  dismiss: (id: number) => void
}

let toastSeq = 0

export const useToastStore = create<ToastState>((set) => ({
  items: [],
  show: (text, tone = 'default', durationMs = 2400) => {
    const id = ++toastSeq
    set(s => ({ items: [...s.items.slice(-2), { id, text, tone }] }))
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        set(s => ({ items: s.items.filter(item => item.id !== id) }))
      }, durationMs)
    }
  },
  dismiss: id => set(s => ({ items: s.items.filter(item => item.id !== id) })),
}))

export function toast(text: string, tone: ToastItem['tone'] = 'default'): void {
  useToastStore.getState().show(text, tone)
}
