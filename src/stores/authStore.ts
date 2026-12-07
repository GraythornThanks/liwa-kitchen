import { create } from 'zustand'
import { repository } from '@/adapters/repository'
import type { UserRole } from '@/types/domain'

interface AuthState {
  role: UserRole
  initialized: boolean
  loading: boolean
  inviteToken: string
  ownerClaimCode: string
  friendTaboos: string[]
  dinerNickname: string

  initAuth: (launchInviteToken?: string) => Promise<UserRole>
  claimOwner: (passcode: string) => Promise<{ ok: boolean; message?: string }>
  updateOwnerPasscode: (nextCode: string) => Promise<{ ok: boolean; message?: string }>
  rotateInviteToken: () => Promise<string>
  setDinerNickname: (name: string) => void
  setFriendTaboosFromSync: (taboos: string[]) => void
  addFriendTaboo: (rule: string) => Promise<boolean>
  removeFriendTaboo: (rule: string) => Promise<void>
  clearPersonTaboos: (person: string) => Promise<void>
  logoutOwner: () => void
}

export const useAuthStore = create<AuthState>((set, get) => ({
  role: repository.getCachedRole(),
  initialized: false,
  loading: false,
  inviteToken: repository.getInviteToken(),
  ownerClaimCode: repository.getOwnerClaimCode(),
  friendTaboos: [],
  dinerNickname: repository.getDinerNickname(),

  initAuth: async (launchInviteToken?: string) => {
    set({ loading: true })
    try {
      const role = await repository.resolveUserRole(launchInviteToken)
      set({
        role,
        initialized: true,
        inviteToken: repository.getInviteToken(),
        ownerClaimCode: repository.getOwnerClaimCode(),
        dinerNickname: repository.getDinerNickname(),
      })
      return role
    } finally {
      set({ loading: false, initialized: true })
    }
  },

  claimOwner: async (passcode: string) => {
    const res = await repository.claimOwnerByCode(passcode)
    if (res.ok) {
      set({
        role: 'owner',
        initialized: true,
        inviteToken: repository.getInviteToken(),
        ownerClaimCode: repository.getOwnerClaimCode(),
      })
    }
    return res
  },

  updateOwnerPasscode: async (nextCode: string) => {
    const res = await repository.updateOwnerPasscode(nextCode)
    if (res.ok) {
      set({ ownerClaimCode: repository.getOwnerClaimCode() })
    }
    return res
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

  logoutOwner: () => {
    repository.saveUserRole('guest')
    set({ role: 'guest' })
  },
}))
