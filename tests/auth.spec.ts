import { describe, expect, it } from 'vitest'
import { compareSemver, isRemoteNewer } from '@/adapters/updater'
import { createDefaultState, createKitchenDispatcher } from '../server/index.mjs'

function setupTestServer() {
  const state = createDefaultState()
  state.inviteToken = 'inv-test-room'
  state.recipes = [
    {
      id: 'r-1',
      title: '农家小炒肉',
      isPublicDemo: false,
      isSignature: true,
      tags: ['🐷 猪肉'],
      ingredientBowls: [{ id: 'b1', name: '碗 1', items: ['五花肉'] }],
      ingredients: [],
      steps: [{ stepNo: 1, text: '大火爆炒' }],
      updatedAt: '2026-12-08',
    },
  ]
  state.events = [
    {
      id: 'evt-1',
      eventType: 'gathering',
      title: '周末家宴',
      mealDate: '2026-12-12',
      mealSlot: '晚餐',
      status: 'open',
      orderedDishes: [],
    },
  ]
  state.activeEventId = 'evt-1'

  let saves = 0
  const saveState = () => {
    saves += 1
  }
  const { dispatch, verifyDownloadAccess } = createKitchenDispatcher({ state, saveState })
  return { state, dispatch, verifyDownloadAccess, getSaves: () => saves }
}

describe('liwa-kitchen account authentication & API token engine', () => {
  it('seeds admin / 108155 with salted scrypt hash and blocks unauthenticated access', () => {
    const { state, dispatch } = setupTestServer()

    expect(state.users).toHaveLength(1)
    expect(state.users[0].username).toBe('admin')
    expect(state.users[0].passwordHash).not.toBe('108155')
    expect(state.users[0].passwordSalt).toHaveLength(32)

    const boot = dispatch({ action: 'bootstrap' })
    expect(boot.statusCode).toBe(200)
    expect(boot.payload).toMatchObject({ ok: true, authenticated: false, role: 'guest' })

    const pull = dispatch({ action: 'pullAll' })
    expect(pull.statusCode).toBe(401)
    expect(pull.payload).toMatchObject({ ok: false, code: 'UNAUTHORIZED' })

    const mutate = dispatch({ action: 'upsertRecipe', recipe: { id: 'r-x', title: 'hack' } })
    expect(mutate.statusCode).toBe(401)
  })

  it('authenticates admin / 108155, issues session token, and supports logout', () => {
    const { dispatch } = setupTestServer()

    const bad = dispatch({ action: 'login', username: 'admin', password: 'wrong' })
    expect(bad.statusCode).toBe(401)

    const good = dispatch({ action: 'login', username: 'admin', password: '108155' })
    expect(good.statusCode).toBe(200)
    expect(good.payload.ok).toBe(true)
    expect(good.payload.token).toMatch(/^lks_[0-9a-f]{48}$/)
    expect(good.payload.user.username).toBe('admin')
    expect(good.payload.recipes).toHaveLength(1)

    const authHeader = `Bearer ${good.payload.token}`
    const pull = dispatch({ action: 'pullAll' }, { authHeader })
    expect(pull.statusCode).toBe(200)
    expect(pull.payload.authenticated).toBe(true)

    dispatch({ action: 'logout' }, { authHeader })
    const afterLogout = dispatch({ action: 'pullAll' }, { authHeader })
    expect(afterLogout.statusCode).toBe(401)
  })

  it('issues, authenticates, and revokes personal API tokens (lkt_...)', () => {
    const { dispatch } = setupTestServer()
    const loginRes = dispatch({ action: 'login', username: 'admin', password: '108155' })
    const sessionHeader = `Bearer ${loginRes.payload.token}`

    const created = dispatch(
      { action: 'createApiToken', name: '自动化同步令牌', expiresInDays: 30 },
      { authHeader: sessionHeader },
    )
    expect(created.statusCode).toBe(200)
    expect(created.payload.rawToken).toMatch(/^lkt_[0-9a-f]{48}$/)

    const apiToken = created.payload.rawToken

    // Use API token directly as Bearer header
    const apiPull = dispatch({ action: 'pullAll' }, { authHeader: `Bearer ${apiToken}` })
    expect(apiPull.statusCode).toBe(200)
    expect(apiPull.payload.authType).toBe('api_token')

    // Use API token on login screen
    const tokenLogin = dispatch({ action: 'login', accessToken: apiToken })
    expect(tokenLogin.statusCode).toBe(200)
    expect(tokenLogin.payload.user.username).toBe('admin')

    // Revoke token and verify immediate rejection
    const tokenId = created.payload.tokenInfo.id
    const revoked = dispatch(
      { action: 'revokeApiToken', tokenId },
      { authHeader: sessionHeader },
    )
    expect(revoked.statusCode).toBe(200)

    const rejected = dispatch({ action: 'pullAll' }, { authHeader: `Bearer ${apiToken}` })
    expect(rejected.statusCode).toBe(401)
  })

  it('allows friend invite ordering WITHOUT account login only when inviteToken matches', () => {
    const { dispatch } = setupTestServer()

    const badInvite = dispatch({
      action: 'enterEventInvite',
      eventId: 'evt-1',
      inviteToken: 'wrong-token',
    })
    expect(badInvite.payload.ok).toBe(false)

    const enter = dispatch({
      action: 'enterEventInvite',
      eventId: 'evt-1',
      inviteToken: 'inv-test-room',
    })
    expect(enter.statusCode).toBe(200)
    expect(enter.payload.ok).toBe(true)
    expect(enter.payload.role).toBe('friend')
    expect(enter.payload.recipes).toHaveLength(1)

    const order = dispatch({
      action: 'friendMutateOrder',
      eventId: 'evt-1',
      inviteToken: 'inv-test-room',
      op: 'orderOrSecond',
      recipeId: 'r-1',
      orderedBy: '阿强',
    })
    expect(order.statusCode).toBe(200)
    expect(order.payload.ok).toBe(true)
    expect(order.payload.event.orderedDishes).toEqual([
      { recipeId: 'r-1', portions: 1, orderedBy: '阿强' },
    ])
  })

  it('supports password updates and rate-limits brute-force login attempts', () => {
    const { dispatch } = setupTestServer()
    const loginRes = dispatch({ action: 'login', username: 'admin', password: '108155' })
    const authHeader = `Bearer ${loginRes.payload.token}`

    const changed = dispatch(
      { action: 'changePassword', currentPassword: '108155', newPassword: 'new-secret-88' },
      { authHeader },
    )
    expect(changed.statusCode).toBe(200)
    expect(changed.payload.ok).toBe(true)

    expect(dispatch({ action: 'login', username: 'admin', password: '108155' }).statusCode).toBe(401)
    expect(
      dispatch({ action: 'login', username: 'admin', password: 'new-secret-88' }).statusCode,
    ).toBe(200)

    // Brute-force from a single IP triggers 429 after 10 failed attempts
    for (let i = 0; i < 10; i += 1) {
      dispatch({ action: 'login', username: 'admin', password: 'bad' }, { clientIp: '10.0.0.9' })
    }
    const throttled = dispatch(
      { action: 'login', username: 'admin', password: 'new-secret-88' },
      { clientIp: '10.0.0.9' },
    )
    expect(throttled.statusCode).toBe(429)
  })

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
      githubReleaseUrl: 'https://github.com/GraythornThanks/liwa-kitchen/releases/download/v1.1.0/liwa-kitchen-v1.1.0.apk',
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

  it('strictly restricts APK download verification to authenticated tokens and short-lived tickets', () => {
    const { dispatch, verifyDownloadAccess } = setupTestServer()

    // Unauthenticated download check & ticket issuance are rejected
    expect(verifyDownloadAccess({})).toEqual({ ok: false })
    expect(verifyDownloadAccess({ authHeader: 'Bearer invalid_token' })).toEqual({ ok: false })
    expect(verifyDownloadAccess({ ticket: 'dl_fake' })).toEqual({ ok: false })
    expect(dispatch({ action: 'issueDownloadTicket' }).statusCode).toBe(401)

    // Login as admin
    const loginRes = dispatch({ action: 'login', username: 'admin', password: '108155' })
    const authHeader = `Bearer ${loginRes.payload.token}`

    // Direct Bearer token download access (used by Android native AppUpdaterPlugin)
    expect(verifyDownloadAccess({ authHeader })).toMatchObject({
      ok: true,
      via: 'session',
    })

    // Short-lived download ticket (used by authenticated browser download)
    const ticketRes = dispatch({ action: 'issueDownloadTicket' }, { authHeader })
    expect(ticketRes.statusCode).toBe(200)
    expect(ticketRes.payload.ticket).toMatch(/^dl_[0-9a-f]{40}$/)

    const ticket = ticketRes.payload.ticket
    expect(verifyDownloadAccess({ ticket })).toMatchObject({
      ok: true,
      via: 'download_ticket',
    })

    // Logging out invalidates both session token and issued download tickets immediately
    dispatch({ action: 'logout' }, { authHeader })
    expect(verifyDownloadAccess({ authHeader })).toEqual({ ok: false })
    expect(verifyDownloadAccess({ ticket })).toEqual({ ok: false })
  })
})
