import { create } from 'zustand'
import { deviceAdapter } from '@/adapters/device'
import { toast } from './toastStore'

const TIMER_STORAGE_KEY = 'liwa_active_timers_v1'

export interface GlobalCookingTimer {
  key: string
  notificationId: number
  recipeId: string
  recipeTitle: string
  stepNo: number
  label: string
  totalSec: number
  endAtMs: number
  remainingSec: number
  paused: boolean
}

export function makeTimerKey(recipeId: string, segKey: string): string {
  return `${recipeId}::${segKey}`
}

export function formatClock(sec: number): string {
  const safe = Math.max(0, sec)
  const m = Math.floor(safe / 60).toString().padStart(2, '0')
  const s = (safe % 60).toString().padStart(2, '0')
  return `${m}:${s}`
}

function hashToNotifId(key: string): number {
  let hash = 0
  for (let i = 0; i < key.length; i += 1) {
    hash = ((hash << 5) - hash + key.charCodeAt(i)) | 0
  }
  return Math.abs(hash % 200000) + 1000
}

let tickerHandle: ReturnType<typeof setInterval> | null = null
let initializedFlag = false

interface TimerState {
  timers: GlobalCookingTimer[]
  pageForceAwake: boolean
  keepScreenAwake: boolean
  expiredAlert: { recipeTitle: string; stepNo: number; label: string } | null

  initTimers: () => Promise<void>
  setPageKeepAwake: (enable: boolean) => Promise<void>
  tapRecipeTimeTag: (params: {
    recipeId: string
    recipeTitle: string
    stepNo: number
    segKey: string
    label: string
    seconds: number
  }) => Promise<void>
  togglePause: (key: string) => Promise<void>
  addSeconds: (key: string, deltaSec: number) => Promise<void>
  removeTimer: (key: string) => Promise<void>
  dismissExpiredAlert: () => void
  getTimer: (recipeId: string, segKey: string) => GlobalCookingTimer | undefined
}

function persist(timers: GlobalCookingTimer[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(timers))
    }
  } catch {
    // ignore quota errors
  }
}

export const useTimerStore = create<TimerState>((set, get) => {
  const syncWakeLock = async () => {
    const { pageForceAwake, timers, keepScreenAwake } = get()
    const hasRunning = timers.some(t => !t.paused && t.remainingSec > 0)
    const shouldWake = pageForceAwake || hasRunning
    if (shouldWake && !keepScreenAwake) {
      const ok = await deviceAdapter.setKeepScreenOn(true)
      set({ keepScreenAwake: ok })
    } else if (!shouldWake && keepScreenAwake) {
      await deviceAdapter.setKeepScreenOn(false)
      set({ keepScreenAwake: false })
    }
  }

  const tickNow = () => {
    const now = Date.now()
    const expired: GlobalCookingTimer[] = []
    const nextTimers: GlobalCookingTimer[] = []

    for (const t of get().timers) {
      if (t.paused) {
        nextTimers.push(t)
      } else {
        const left = Math.max(0, Math.ceil((t.endAtMs - now) / 1000))
        if (left === 0) {
          expired.push(t)
        } else {
          nextTimers.push({ ...t, remainingSec: left })
        }
      }
    }

    if (expired.length > 0) {
      void deviceAdapter.vibrateAlert()
      const last = expired[expired.length - 1]
      set({
        timers: nextTimers,
        expiredAlert: {
          recipeTitle: last.recipeTitle,
          stepNo: last.stepNo,
          label: last.label,
        },
      })
      persist(nextTimers)
      void syncWakeLock()
    } else {
      set({ timers: nextTimers })
    }

    if (nextTimers.length === 0 && tickerHandle) {
      clearInterval(tickerHandle)
      tickerHandle = null
    }
  }

  const ensureTicker = () => {
    if (tickerHandle || typeof window === 'undefined') return
    tickerHandle = setInterval(tickNow, 500)
  }

  return {
    timers: [],
    pageForceAwake: false,
    keepScreenAwake: false,
    expiredAlert: null,

    initTimers: async () => {
      if (initializedFlag) return
      initializedFlag = true
      try {
        const raw =
          typeof localStorage !== 'undefined' ? localStorage.getItem(TIMER_STORAGE_KEY) : null
        if (raw) {
          const parsed = JSON.parse(raw) as GlobalCookingTimer[]
          if (Array.isArray(parsed) && parsed.length > 0) {
            const now = Date.now()
            const active = parsed
              .map(t =>
                t.paused
                  ? t
                  : { ...t, remainingSec: Math.max(0, Math.ceil((t.endAtMs - now) / 1000)) },
              )
              .filter(t => t.remainingSec > 0)
            set({ timers: active })
            persist(active)
            if (active.length > 0) {
              ensureTicker()
              await syncWakeLock()
            }
          }
        }
      } catch {
        set({ timers: [] })
      }
    },

    setPageKeepAwake: async (enable) => {
      set({ pageForceAwake: enable })
      await syncWakeLock()
    },

    tapRecipeTimeTag: async (params) => {
      await get().initTimers()
      const key = makeTimerKey(params.recipeId, params.segKey)
      const existing = get().timers.find(t => t.key === key)
      if (existing) {
        await get().togglePause(key)
        return
      }

      const now = Date.now()
      const endAtMs = now + params.seconds * 1000
      const notificationId = hashToNotifId(key)
      const next: GlobalCookingTimer[] = [
        ...get().timers,
        {
          key,
          notificationId,
          recipeId: params.recipeId,
          recipeTitle: params.recipeTitle,
          stepNo: params.stepNo,
          label: params.label,
          totalSec: params.seconds,
          endAtMs,
          remainingSec: params.seconds,
          paused: false,
        },
      ]
      set({ timers: next })
      persist(next)
      ensureTicker()
      await syncWakeLock()
      void deviceAdapter.vibrateTap()
      void deviceAdapter.scheduleTimerNotification({
        id: notificationId,
        title: '烹饪计时完成',
        body: `「${params.recipeTitle}」步骤 ${params.stepNo}（${params.label}）时间到了！`,
        atMs: endAtMs,
      })
      toast(`已开启计时 ${formatClock(params.seconds)}`)
    },

    togglePause: async (key) => {
      const target = get().timers.find(t => t.key === key)
      if (!target) return
      const now = Date.now()
      let updated: GlobalCookingTimer
      if (target.paused) {
        const endAtMs = now + target.remainingSec * 1000
        updated = { ...target, paused: false, endAtMs }
        ensureTicker()
        void deviceAdapter.scheduleTimerNotification({
          id: target.notificationId,
          title: '烹饪计时完成',
          body: `「${target.recipeTitle}」步骤 ${target.stepNo}（${target.label}）时间到了！`,
          atMs: endAtMs,
        })
        toast('继续计时')
      } else {
        const left = Math.max(1, Math.ceil((target.endAtMs - now) / 1000))
        updated = { ...target, paused: true, remainingSec: left }
        void deviceAdapter.cancelTimerNotification(target.notificationId)
        toast('已暂停计时')
      }
      const next = get().timers.map(t => (t.key === key ? updated : t))
      set({ timers: next })
      persist(next)
      await syncWakeLock()
    },

    addSeconds: async (key, deltaSec) => {
      const target = get().timers.find(t => t.key === key)
      if (!target) return
      const now = Date.now()
      let updated: GlobalCookingTimer
      if (target.paused) {
        updated = { ...target, remainingSec: Math.max(5, target.remainingSec + deltaSec) }
      } else {
        const endAtMs = Math.max(now + 5000, target.endAtMs + deltaSec * 1000)
        updated = {
          ...target,
          endAtMs,
          remainingSec: Math.max(5, Math.ceil((endAtMs - now) / 1000)),
        }
        await deviceAdapter.cancelTimerNotification(target.notificationId)
        void deviceAdapter.scheduleTimerNotification({
          id: target.notificationId,
          title: '烹饪计时完成',
          body: `「${target.recipeTitle}」步骤 ${target.stepNo}（${target.label}）时间到了！`,
          atMs: endAtMs,
        })
      }
      const next = get().timers.map(t => (t.key === key ? updated : t))
      set({ timers: next })
      persist(next)
    },

    removeTimer: async (key) => {
      const target = get().timers.find(t => t.key === key)
      if (target) {
        void deviceAdapter.cancelTimerNotification(target.notificationId)
      }
      const next = get().timers.filter(t => t.key !== key)
      set({ timers: next })
      persist(next)
      await syncWakeLock()
    },

    dismissExpiredAlert: () => set({ expiredAlert: null }),

    getTimer: (recipeId, segKey) => get().timers.find(t => t.key === makeTimerKey(recipeId, segKey)),
  }
})
