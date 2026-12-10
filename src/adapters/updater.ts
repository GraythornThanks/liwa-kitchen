import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { repository } from '@/adapters/repository'

export const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.1.1'
export const APP_VERSION_CODE =
  typeof __APP_VERSION_CODE__ !== 'undefined' ? __APP_VERSION_CODE__ : 3

export const GITHUB_REPO = 'GraythornThanks/liwa-kitchen'

export interface InstalledAppInfo {
  versionName: string
  versionCode: number
  canInstallPackages: boolean
}

export interface DownloadProgressEvent {
  receivedBytes: number
  totalBytes: number
  percent: number
}

interface AppUpdaterNativePlugin {
  getAppInfo(): Promise<InstalledAppInfo>
  downloadAndInstall(options: {
    url: string
    authToken: string
    fileName?: string
    sha256?: string
  }): Promise<{ status: 'installer_launched' | 'needs_install_permission'; message?: string }>
  installPending(): Promise<{
    status: 'installer_launched' | 'needs_install_permission'
    message?: string
  }>
  openExternalUrl(options: { url: string }): Promise<{ ok: boolean }>
  addListener(
    eventName: 'downloadProgress',
    listenerFunc: (event: DownloadProgressEvent) => void,
  ): Promise<PluginListenerHandle>
}

const AppUpdater = registerPlugin<AppUpdaterNativePlugin>('AppUpdater')

export interface RemoteReleaseInfo {
  version: string
  versionCode: number
  tag: string
  publishedAt?: string
  fileName: string
  sizeBytes?: number
  sha256?: string
  apkUrl: string
  latestUrl: string
  githubReleaseUrl: string
  githubPageUrl: string
  notes?: string
  source: 'cloud' | 'github'
}

export function resolvePublicOrigin(): string {
  const configured = ((import.meta.env.VITE_PUBLIC_WEB_ORIGIN as string | undefined) || '')
    .trim()
    .replace(/\/+$/, '')
  if (configured) return configured

  const apiUrl = (
    (import.meta.env.VITE_API_BASE_URL as string | undefined)
    || (import.meta.env.VITE_CLOUDBASE_HTTP_URL as string | undefined)
    || ''
  ).trim()
  if (/^https?:\/\//i.test(apiUrl)) {
    try {
      return new URL(apiUrl).origin
    } catch {
      // ignore invalid URL
    }
  }
  if (typeof window !== 'undefined' && !Capacitor.isNativePlatform()) {
    return window.location.origin
  }
  return 'http://134.175.43.231:29878'
}

export function compareSemver(a: string, b: string): number {
  const clean = (v: string) =>
    v
      .trim()
      .replace(/^v/i, '')
      .split('.')
      .map(n => Number(n) || 0)
  const pa = clean(a)
  const pb = clean(b)
  const len = Math.max(pa.length, pb.length, 3)
  for (let i = 0; i < len; i += 1) {
    const da = pa[i] || 0
    const db = pb[i] || 0
    if (da > db) return 1
    if (da < db) return -1
  }
  return 0
}

export function isRemoteNewer(remote: RemoteReleaseInfo, installed: InstalledAppInfo): boolean {
  if (
    remote.versionCode > 0
    && installed.versionCode > 0
    && remote.versionCode !== installed.versionCode
  ) {
    return remote.versionCode > installed.versionCode
  }
  return compareSemver(remote.version, installed.versionName) > 0
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return ''
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export async function getInstalledAppInfo(): Promise<InstalledAppInfo> {
  if (Capacitor.isNativePlatform()) {
    try {
      return await AppUpdater.getAppInfo()
    } catch {
      // fall through to build-time version
    }
  }
  return {
    versionName: APP_VERSION,
    versionCode: APP_VERSION_CODE,
    canInstallPackages: true,
  }
}

export async function fetchLatestRelease(): Promise<RemoteReleaseInfo | null> {
  const authToken = repository.getAuthToken()
  if (!authToken || !repository.hasCachedSession()) {
    return null
  }

  const origin = resolvePublicOrigin()
  const cloudManifestUrl = `${origin}/downloads/version.json?t=${Date.now()}`

  try {
    const res = await fetch(cloudManifestUrl, {
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${authToken}`,
      },
    })
    if (res.ok) {
      const data = (await res.json()) as Partial<RemoteReleaseInfo>
      if (data && typeof data.version === 'string') {
        const tag = data.tag || `v${data.version}`
        const fileName = data.fileName || `liwa-kitchen-${tag}.apk`
        return {
          version: data.version,
          versionCode: Number(data.versionCode) || 0,
          tag,
          publishedAt: data.publishedAt,
          fileName,
          sizeBytes: typeof data.sizeBytes === 'number' ? data.sizeBytes : undefined,
          sha256: typeof data.sha256 === 'string' ? data.sha256 : undefined,
          apkUrl: data.apkUrl || `${origin}/downloads/${fileName}`,
          latestUrl: data.latestUrl || `${origin}/downloads/liwa-kitchen.apk`,
          githubReleaseUrl:
            data.githubReleaseUrl
            || `https://github.com/${GITHUB_REPO}/releases/download/${tag}/${fileName}`,
          githubPageUrl:
            data.githubPageUrl || `https://github.com/${GITHUB_REPO}/releases/tag/${tag}`,
          notes: data.notes,
          source: 'cloud',
        }
      }
    }
  } catch {
    // offline or unreachable
  }

  return null
}

function appendTicketParam(rawUrl: string, ticket: string): string {
  const sep = rawUrl.includes('?') ? '&' : '?'
  return `${rawUrl}${sep}ticket=${encodeURIComponent(ticket)}`
}

export async function downloadApkViaAuthenticatedBrowser(apkUrl: string): Promise<void> {
  if (!repository.hasCachedSession() || !repository.getAuthToken()) {
    throw new Error('请先登录账号后再下载客户端安装包')
  }
  const ticketRes = await repository.issueDownloadTicket()
  if (!ticketRes.ok || !ticketRes.ticket) {
    throw new Error(ticketRes.message || '登录状态已失效，请重新登录后再下载')
  }
  const authedUrl = appendTicketParam(apkUrl, ticketRes.ticket)
  if (Capacitor.isNativePlatform()) {
    await AppUpdater.openExternalUrl({ url: authedUrl })
    return
  }
  if (typeof window !== 'undefined') {
    const a = document.createElement('a')
    a.href = authedUrl
    a.rel = 'noopener'
    document.body.appendChild(a)
    a.click()
    a.remove()
  }
}

export async function downloadAndInstallApk(
  release: Pick<RemoteReleaseInfo, 'apkUrl' | 'fileName' | 'sha256'>,
  onProgress?: (event: DownloadProgressEvent) => void,
): Promise<{ status: 'installer_launched' | 'needs_install_permission'; message?: string }> {
  const authToken = repository.getAuthToken()
  if (!authToken || !repository.hasCachedSession()) {
    throw new Error('请先登录账号后再下载客户端安装包')
  }

  if (!Capacitor.isNativePlatform()) {
    await downloadApkViaAuthenticatedBrowser(release.apkUrl)
    return { status: 'installer_launched' }
  }

  let handle: PluginListenerHandle | null = null
  if (onProgress) {
    handle = await AppUpdater.addListener('downloadProgress', onProgress)
  }
  try {
    return await AppUpdater.downloadAndInstall({
      url: release.apkUrl,
      authToken,
      fileName: release.fileName,
      sha256: release.sha256 || '',
    })
  } finally {
    await handle?.remove()
  }
}

export async function installPendingApk(): Promise<{
  status: 'installer_launched' | 'needs_install_permission'
  message?: string
}> {
  if (!repository.hasCachedSession() || !repository.getAuthToken()) {
    throw new Error('请先登录账号后再安装客户端')
  }
  return AppUpdater.installPending()
}

export async function openExternalDownload(url: string): Promise<void> {
  if (!repository.hasCachedSession() || !repository.getAuthToken()) {
    throw new Error('请先登录账号')
  }
  if (Capacitor.isNativePlatform()) {
    await AppUpdater.openExternalUrl({ url })
    return
  }
  if (typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener,noreferrer')
  }
}
