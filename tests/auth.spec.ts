import { describe, expect, it } from 'vitest'
import { compareSemver, isRemoteNewer } from '@/adapters/updater'

describe('liwa-kitchen client updater version engine', () => {
  it('compares semantic versions and Android versionCodes accurately for in-app updates', () => {
    expect(compareSemver('1.1.0', '1.0.0')).toBe(1)
    expect(compareSemver('v1.1.0', '1.1.0')).toBe(0)
    expect(compareSemver('1.1.2', '1.2.0')).toBe(-1)

    const baseRemote = {
      version: '1.1.0',
      versionCode: 2,
      tag: 'v1.1.0',
      fileName: 'liwa-kitchen-v1.1.0.apk',
      apkUrl: 'http://134.175.43.231:29878/downloads/liwa-kitchen-v1.1.0.apk',
      latestUrl: 'http://134.175.43.231:29878/downloads/liwa-kitchen.apk',
      githubReleaseUrl:
        'https://github.com/GraythornThanks/liwa-kitchen/releases/download/v1.1.0/liwa-kitchen-v1.1.0.apk',
      githubPageUrl: 'https://github.com/GraythornThanks/liwa-kitchen/releases/tag/v1.1.0',
      source: 'cloud' as const,
    }

    expect(
      isRemoteNewer(baseRemote, { versionName: '1.0.0', versionCode: 1, canInstallPackages: true }),
    ).toBe(true)
    expect(
      isRemoteNewer(baseRemote, { versionName: '1.1.0', versionCode: 2, canInstallPackages: true }),
    ).toBe(false)
    expect(
      isRemoteNewer(
        { ...baseRemote, version: '1.2.0', versionCode: 0, source: 'github' },
        { versionName: '1.1.0', versionCode: 2, canInstallPackages: true },
      ),
    ).toBe(true)
  })
})
