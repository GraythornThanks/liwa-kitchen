import { Capacitor } from '@capacitor/core'
import { KeepAwake } from '@capacitor-community/keep-awake'
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics'
import { LocalNotifications } from '@capacitor/local-notifications'

export interface CookingNotificationParams {
  id: number
  title: string
  body: string
  atMs: number
}

class DeviceAdapter {
  private webWakeLock: WakeLockSentinel | null = null
  private keepScreenDesired = false
  private visibilityListenerBound = false

  get isNativeAndroid(): boolean {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
  }

  get isNativeApp(): boolean {
    return Capacitor.isNativePlatform()
  }

  private bindVisibilityReacquire(): void {
    if (this.visibilityListenerBound || typeof document === 'undefined') return
    this.visibilityListenerBound = true
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.keepScreenDesired) {
        void this.setKeepScreenOn(true)
      }
    })
  }

  async setKeepScreenOn(enable: boolean): Promise<boolean> {
    this.keepScreenDesired = enable
    this.bindVisibilityReacquire()

    if (this.isNativeApp) {
      try {
        if (enable) {
          await KeepAwake.keepAwake()
        } else {
          await KeepAwake.allowSleep()
        }
        return enable
      } catch {
        return false
      }
    }

    if (typeof navigator !== 'undefined' && 'wakeLock' in navigator) {
      try {
        if (enable) {
          if (this.webWakeLock) {
            try {
              await this.webWakeLock.release()
            } catch {
              // ignore
            }
          }
          this.webWakeLock = await navigator.wakeLock.request('screen')
          return true
        }
        if (this.webWakeLock) {
          await this.webWakeLock.release()
          this.webWakeLock = null
        }
        return false
      } catch {
        return false
      }
    }
    return false
  }

  playTimerChime(): void {
    if (typeof window === 'undefined') return
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioCtx) return
      const ctx = new AudioCtx()
      const notes = [880, 1174.66, 1318.51]
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.16)
        gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.16)
        gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + idx * 0.16 + 0.03)
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.16 + 0.32)
        osc.connect(gain)
        gain.connect(ctx.destination)
        osc.start(ctx.currentTime + idx * 0.16)
        osc.stop(ctx.currentTime + idx * 0.16 + 0.35)
      })
    } catch {
      // autoplay policy may block without gesture
    }
  }

  async vibrateTap(): Promise<void> {
    if (this.isNativeApp) {
      try {
        await Haptics.impact({ style: ImpactStyle.Light })
        return
      } catch {
        // ignore
      }
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(15)
    }
  }

  async vibrateAlert(): Promise<void> {
    this.playTimerChime()
    if (this.isNativeApp) {
      try {
        await Haptics.notification({ type: NotificationType.Success })
        return
      } catch {
        // ignore
      }
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([220, 120, 220, 120, 320])
    }
  }

  async scheduleTimerNotification(params: CookingNotificationParams): Promise<void> {
    if (!this.isNativeApp) return
    try {
      const perm = await LocalNotifications.checkPermissions()
      if (perm.display !== 'granted') {
        const req = await LocalNotifications.requestPermissions()
        if (req.display !== 'granted') return
      }
      await LocalNotifications.schedule({
        notifications: [
          {
            id: params.id,
            title: params.title,
            body: params.body,
            schedule: { at: new Date(params.atMs), allowWhileIdle: true },
          },
        ],
      })
    } catch {
      // non-fatal on unsupported devices
    }
  }

  async cancelTimerNotification(id: number): Promise<void> {
    if (!this.isNativeApp) return
    try {
      await LocalNotifications.cancel({ notifications: [{ id }] })
    } catch {
      // ignore
    }
  }

  async copyText(text: string): Promise<boolean> {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text)
        return true
      }
    } catch {
      // fallback below
    }
    try {
      const textarea = document.createElement('textarea')
      textarea.value = text
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      const ok = document.execCommand('copy')
      document.body.removeChild(textarea)
      return ok
    } catch {
      return false
    }
  }

  /** 将用户选择的菜谱成品图在前端压缩为轻量化 JPEG DataURL（宽 <= 960px），实现多端无缝同步 */
  async compressImageFile(file: File, maxWidth = 960, quality = 0.78): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onerror = () => reject(new Error('读取图片失败'))
      reader.onload = () => {
        const img = new Image()
        img.onerror = () => reject(new Error('解析图片失败'))
        img.onload = () => {
          const scale = img.width > maxWidth ? maxWidth / img.width : 1
          const width = Math.max(1, Math.round(img.width * scale))
          const height = Math.max(1, Math.round(img.height * scale))
          const canvas = document.createElement('canvas')
          canvas.width = width
          canvas.height = height
          const ctx = canvas.getContext('2d')
          if (!ctx) {
            resolve(String(reader.result || ''))
            return
          }
          ctx.drawImage(img, 0, 0, width, height)
          resolve(canvas.toDataURL('image/jpeg', quality))
        }
        img.src = String(reader.result || '')
      }
      reader.readAsDataURL(file)
    })
  }
}

export const deviceAdapter = new DeviceAdapter()
