export interface ServerState {
  version: number
  schemaVersion: number
  inviteToken: string
  users: Array<{
    id: string
    username: string
    role: string
    passwordSalt: string
    passwordHash: string
    createdAt: string
    updatedAt: string
  }>
  sessions: Array<Record<string, unknown>>
  apiTokens: Array<Record<string, unknown>>
  tags: string[]
  recipes: Array<Record<string, unknown>>
  events: Array<Record<string, unknown>>
  activeEventId: string
  friendTaboos: string[]
  [key: string]: unknown
}

export function createDefaultState(): ServerState

export function createKitchenDispatcher(manager: {
  state: ServerState
  saveState: (s: ServerState) => void
}): {
  dispatch: (
    body: Record<string, unknown>,
    ctx?: { authHeader?: string; clientIp?: string },
  ) => { statusCode: number; payload: Record<string, any> }
  verifyDownloadAccess: (ctx?: { authHeader?: string; ticket?: string }) => {
    ok: boolean
    user?: { id: string; username: string; role: string }
    via?: string
  }
}
