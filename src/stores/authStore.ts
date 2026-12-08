import { create } from 'zustand'
import { repository } from '@/adapters/repository'
import type { AccountUser, ApiTokenRecord, UserRole } from '@/types/domain'

interface AuthState {
  authenticated: boolean
  user: AccountUser | null
  authType: 'session' | 'api_token' | null
  role: UserRole
  initialized: boolean
  loading: boolean
  inviteToken: string
  friendTaboos: string[]
  dinerNickname: string
  apiTokens: ApiTokenRecord[]
  users: AccountUser[]

  initAuth: () => Promise<boolean>
  login: (username: string, password: string) => Promise<{ ok: boolean; message?: string }>
  loginByToken: (accessToken: string) => Promise<{ ok: boolean; message?: string }>
  logout: () => Promise<void>
  changePassword: (
    currentPassword: string,
    newPassword: string,
  ) => Promise<{ ok: boolean; message?: string }>
  refreshSecurityLists: () => Promise<void>
  createApiToken: (
    name: string,
    expiresInDays?: number,
  ) => Promise<{ ok: boolean; message?: string; rawToken?: string }>
  revokeApiToken: (tokenId: string) => Promise<{ ok: boolean; message?: string }>
  createUser: (username: string, password: string) => Promise<{ ok: boolean; message?: string }>
  deleteUser: (userId: string) => Promise<{ ok: boolean; message?: string }>
  rotateInviteToken: () => Promise<string>
  setDinerNickname: (name: string) => void
  setFriendTaboosFromSync: (taboos: string[]) => void
  setSecurityListsFromSync: (apiTokens?: ApiTokenRecord[], users?: AccountUser[]) => void
  addFriendTaboo: (rule: string) => Promise<boolean>
  removeFriendTaboo: (rule: string) => Promise<void>
  clearPersonTaboos: (person: string) => Promise<void>
}

export const useAuthStore = create<AuthState>((set, get) => ({
  authenticated: repository.hasCachedSession(),
  user: repository.getCachedUser(),
  authType: repository.getCachedAuthType(),
  role: repository.getCachedRole(),
  initialized: false,
  loading: false,
  inviteToken: repository.getInviteToken(),
  friendTaboos: [],
  dinerNickname: repository.getDinerNickname(),
  apiTokens: [],
  users: [],

  initAuth: async () => {
    set({ loading: true })
    try {
      const session = await repository.resolveSession()
      set({
        authenticated: session.authenticated,
        user: session.user,
        authType: session.authType,
        role: session.role,
        initialized: true,
        inviteToken: repository.getInviteToken(),
        dinerNickname: repository.getDinerNickname(),
      })
      return session.authenticated
    } finally {
      set({ loading: false, initialized: true })
    }
  },

  login: async (username: string, password: string) => {
    const res = await repository.loginWithPassword(username, password)
    if (res.ok && res.user) {
      set({
        authenticated: true,
        user: res.user,
        authType: res.authType || 'session',
        role: 'owner',
        initialized: true,
        inviteToken: repository.getInviteToken(),
        apiTokens: res.apiTokens || [],
        users: res.users || [],
      })
      return { ok: true }
    }
    return { ok: false, message: res.message || '账号或密码不正确' }
  },

  loginByToken: async (accessToken: string) => {
    const res = await repository.loginWithToken(accessToken)
    if (res.ok && res.user) {
      set({
        authenticated: true,
        user: res.user,
        authType: res.authType || 'api_token',
        role: 'owner',
        initialized: true,
        inviteToken: repository.getInviteToken(),
        apiTokens: res.apiTokens || [],
        users: res.users || [],
      })
      return { ok: true }
    }
    return { ok: false, message: res.message || '访问令牌无效或已过期' }
  },

  logout: async () => {
    await repository.logout()
    set({
      authenticated: false,
      user: null,
      authType: null,
      role: 'guest',
      apiTokens: [],
      users: [],
    })
  },

  changePassword: async (currentPassword: string, newPassword: string) => {
    return repository.changePassword(currentPassword, newPassword)
  },

  refreshSecurityLists: async () => {
    const [apiTokens, users] = await Promise.all([
      repository.listApiTokens(),
      repository.listUsers(),
    ])
    set({ apiTokens, users })
  },

  createApiToken: async (name: string, expiresInDays = 0) => {
    const res = await repository.createApiToken(name, expiresInDays)
    if (res.ok && res.apiTokens) {
      set({ apiTokens: res.apiTokens })
    }
    return { ok: res.ok, message: res.message, rawToken: res.rawToken }
  },

  revokeApiToken: async (tokenId: string) => {
    const res = await repository.revokeApiToken(tokenId)
    if (res.ok && res.apiTokens) {
      set({ apiTokens: res.apiTokens })
    }
    return { ok: res.ok, message: res.message }
  },

  createUser: async (username: string, password: string) => {
    const res = await repository.createUser(username, password)
    if (res.ok && res.users) {
      set({ users: res.users })
    }
    return { ok: res.ok, message: res.message }
  },

  deleteUser: async (userId: string) => {
    const res = await repository.deleteUser(userId)
    if (res.ok && res.users) {
      set({ users: res.users })
    }
    return { ok: res.ok, message: res.message }
  },

  rotateInviteToken: async () => {
    const nextToken = await repository.rotateInviteToken()
    set({ inviteToken: nextToken })
    return nextToken
  },

  setDinerNickname: (name: string) => {
    const clean = name.trim()
    repository.saveDinerNickname(clean)
    set({ dinerNickname: clean })
  },

  setFriendTaboosFromSync: (taboos: string[]) => {
    set({ friendTaboos: [...taboos] })
  },

  setSecurityListsFromSync: (apiTokens?: ApiTokenRecord[], users?: AccountUser[]) => {
    set(s => ({
      apiTokens: apiTokens !== undefined ? apiTokens : s.apiTokens,
      users: users !== undefined ? users : s.users,
    }))
  },

  addFriendTaboo: async (rule: string) => {
    const clean = rule.trim().slice(0, 40)
    if (!clean) return false
    const current = get().friendTaboos
    if (current.includes(clean)) return false
    const next = [...current, clean]
    set({ friendTaboos: next })
    await repository.saveFriendTaboos(next)
    return true
  },

  removeFriendTaboo: async (rule: string) => {
    const next = get().friendTaboos.filter(t => t !== rule)
    set({ friendTaboos: next })
    await repository.saveFriendTaboos(next)
  },

  clearPersonTaboos: async (person: string) => {
    const prefix = `${person}：`
    const altPrefix = `${person}:`
    const next = get().friendTaboos.filter(
      t => !t.startsWith(prefix) && !t.startsWith(altPrefix),
    )
    set({ friendTaboos: next })
    await repository.saveFriendTaboos(next)
  },
}))

repository.onUnauthorized(() => {
  useAuthStore.setState({
    authenticated: false,
    user: null,
    authType: null,
    role: 'guest',
    apiTokens: [],
    users: [],
  })
})
