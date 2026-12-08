import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'

export const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.1.0'
export const APP_VERSION_CODE =
  typeof __APP_VERSION_CODE__ !== 'undefined' ? __APP_VERSION_CODE__ : 2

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

  const apiUrl = ((import.meta.env.VITE_CLOUDBASE_HTTP_URL as string | undefined) || '').trim()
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
  if (remote.versionCode > 0 && installed.versionCode > 0 && remote.versionCode !== installed.versionCode) {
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
  const origin = resolvePublicOrigin()
  const cloudManifestUrl = `${origin}/downloads/version.json?t=${Date.now()}`

  // 1. Prefer self-hosted cloud server (fast and reachable in mainland China)
  try {
    const res = await fetch(cloudManifestUrl, { cache: 'no-store' })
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
    // fall back to GitHub Releases API
  }

  // 2. Fallback: GitHub Releases latest API
  try {
    const ghRes = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
    })
    if (ghRes.ok) {
      const gh = (await ghRes.json()) as {
        tag_name?: string
        published_at?: string
        html_url?: string
        body?: string
        assets?: Array<{ name?: string; size?: number; browser_download_url?: string }>
      }
      const tag = String(gh.tag_name || '').trim()
      const version = tag.replace(/^v/i, '')
      const apkAsset = (gh.assets || []).find(a =>
        String(a.name || '').toLowerCase().endsWith('.apk'),
      )
      if (version && apkAsset?.browser_download_url) {
        const fileName = apkAsset.name || `liwa-kitchen-${tag}.apk`
        return {
          version,
          versionCode: 0,
          tag,
          publishedAt: gh.published_at,
          fileName,
          sizeBytes: apkAsset.size,
          apkUrl: apkAsset.browser_download_url,
          latestUrl: apkAsset.browser_download_url,
          githubReleaseUrl: apkAsset.browser_download_url,
          githubPageUrl: gh.html_url || `https://github.com/${GITHUB_REPO}/releases`,
          notes: gh.body ? gh.body.split('\n')[0].replace(/^[#*\-\s]+/, '').slice(0, 120) : undefined,
          source: 'github',
        }
      }
    }
  } catch {
    // offline or blocked
  }

  return null
}

export async function downloadAndInstallApk(
  release: Pick<RemoteReleaseInfo, 'apkUrl' | 'fileName' | 'sha256'>,
  onProgress?: (event: DownloadProgressEvent) => void,
): Promise<{ status: 'installer_launched' | 'needs_install_permission'; message?: string }> {
  if (!Capacitor.isNativePlatform()) {
    await openExternalDownload(release.apkUrl)
    return { status: 'installer_launched' }
  }

  let handle: PluginListenerHandle | null = null
  if (onProgress) {
    handle = await AppUpdater.addListener('downloadProgress', onProgress)
  }
  try {
    return await AppUpdater.downloadAndInstall({
      url: release.apkUrl,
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
  return AppUpdater.installPending()
}

export async function openExternalDownload(url: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    await AppUpdater.openExternalUrl({ url })
    return
  }
  if (typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener,noreferrer')
  }
}
