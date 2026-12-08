import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Capacitor } from '@capacitor/core'
import {
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react'
import { deviceAdapter } from '@/adapters/device'
import {
  APP_VERSION,
  APP_VERSION_CODE,
  downloadAndInstallApk,
  downloadApkViaAuthenticatedBrowser,
  fetchLatestRelease,
  formatBytes,
  getInstalledAppInfo,
  GITHUB_REPO,
  installPendingApk,
  isRemoteNewer,
  openExternalDownload,
  resolvePublicOrigin,
  type DownloadProgressEvent,
  type InstalledAppInfo,
  type RemoteReleaseInfo,
} from '@/adapters/updater'
import AppShell from '@/components/AppShell'
import ModalDialog from '@/components/ModalDialog'
import {
  buildFullBackupJson,
  formatRecipesToMarkdown,
  parseBackupPayload,
} from '@/core/exporter'
import { useAuthStore } from '@/stores/authStore'
import { useKitchenStore } from '@/stores/kitchenStore'
import { useRecipeStore } from '@/stores/recipeStore'
import { toast } from '@/stores/toastStore'

const TOKEN_EXPIRY_CHOICES = [
  { value: 0, label: '永不过期' },
  { value: 30, label: '30 天' },
  { value: 90, label: '90 天' },
] as const

function formatShortDate(iso?: string | null): string {
  if (!iso) return '未使用'
  return iso.slice(0, 10)
}

export default function ManagePage() {
  const navigate = useNavigate()
  const user = useAuthStore(s => s.user)
  const authType = useAuthStore(s => s.authType)
  const inviteToken = useAuthStore(s => s.inviteToken)
  const friendTaboos = useAuthStore(s => s.friendTaboos)
  const apiTokens = useAuthStore(s => s.apiTokens)
  const users = useAuthStore(s => s.users)
  const logout = useAuthStore(s => s.logout)
  const changePassword = useAuthStore(s => s.changePassword)
  const refreshSecurityLists = useAuthStore(s => s.refreshSecurityLists)
  const createApiToken = useAuthStore(s => s.createApiToken)
  const revokeApiToken = useAuthStore(s => s.revokeApiToken)
  const createUser = useAuthStore(s => s.createUser)
  const deleteUser = useAuthStore(s => s.deleteUser)
  const rotateInviteToken = useAuthStore(s => s.rotateInviteToken)
  const addFriendTaboo = useAuthStore(s => s.addFriendTaboo)
  const removeFriendTaboo = useAuthStore(s => s.removeFriendTaboo)

  const recipes = useRecipeStore(s => s.recipes)
  const managedTags = useRecipeStore(s => s.managedTags)
  const mergeImportedData = useRecipeStore(s => s.mergeImportedData)

  const pantryStaples = useKitchenStore(s => s.pantryStaples)
  const aisleCategories = useKitchenStore(s => s.aisleCategories)
  const ingredientZoneMap = useKitchenStore(s => s.ingredientZoneMap)
  const buildInviteUrl = useKitchenStore(s => s.buildInviteUrl)
  const addPantryStaple = useKitchenStore(s => s.addPantryStaple)
  const removePantryStaple = useKitchenStore(s => s.removePantryStaple)
  const resetDefaultPantryStaples = useKitchenStore(s => s.resetDefaultPantryStaples)
  const addAisleCategory = useKitchenStore(s => s.addAisleCategory)
  const removeAisleCategory = useKitchenStore(s => s.removeAisleCategory)
  const setIngredientZone = useKitchenStore(s => s.setIngredientZone)
  const removeIngredientZone = useKitchenStore(s => s.removeIngredientZone)

  // Account & password states
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [savingPassword, setSavingPassword] = useState(false)

  // Additional user creation states
  const [newUsername, setNewUsername] = useState('')
  const [newUserPassword, setNewUserPassword] = useState('')
  const [creatingUser, setCreatingUser] = useState(false)

  // API Token states
  const [tokenName, setTokenName] = useState('')
  const [tokenExpiryDays, setTokenExpiryDays] = useState<number>(0)
  const [issuingToken, setIssuingToken] = useState(false)
  const [newlyIssuedToken, setNewlyIssuedToken] = useState('')

  // Kitchen config states
  const [tabooPerson, setTabooPerson] = useState('')
  const [tabooContent, setTabooContent] = useState('')
  const [newStaple, setNewStaple] = useState('')
  const [newAisle, setNewAisle] = useState('')
  const [zoneIngName, setZoneIngName] = useState('')
  const [zoneTarget, setZoneTarget] = useState(aisleCategories[0] || '蔬果区')

  const [importOpen, setImportOpen] = useState(false)
  const [importJsonText, setImportJsonText] = useState('')

  useEffect(() => {
    void refreshSecurityLists()
  }, [refreshSecurityLists])

  const groupedTaboos = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const rule of friendTaboos) {
      const m = rule.match(/^([^：:]+)[：:](.+)$/)
      const key = m ? m[1].trim() : '通用忌口'
      if (!map.has(key)) map.set(key, [])
      map.get(key)!.push(rule)
    }
    return Array.from(map.entries())
  }, [friendTaboos])

  const handleLogout = async () => {
    await logout()
    toast('已退出当前账号')
    navigate('/login', { replace: true })
  }

  const handleChangePassword = async () => {
    if (!currentPassword || !newPassword.trim()) return
    setSavingPassword(true)
    try {
      const res = await changePassword(currentPassword, newPassword)
      if (!res.ok) {
        toast(res.message || '修改密码失败', 'error')
        return
      }
      setCurrentPassword('')
      setNewPassword('')
      toast('登录密码已更新，其他设备需重新登录', 'success')
    } finally {
      setSavingPassword(false)
    }
  }

  const handleCreateUser = async () => {
    if (!newUsername.trim() || !newUserPassword.trim()) return
    setCreatingUser(true)
    try {
      const res = await createUser(newUsername, newUserPassword)
      if (!res.ok) {
        toast(res.message || '创建账号失败', 'error')
        return
      }
      setNewUsername('')
      setNewUserPassword('')
      toast('新账号已创建', 'success')
    } finally {
      setCreatingUser(false)
    }
  }

  const handleIssueToken = async () => {
    if (!tokenName.trim()) return
    setIssuingToken(true)
    try {
      const res = await createApiToken(tokenName, tokenExpiryDays)
      if (!res.ok || !res.rawToken) {
        toast(res.message || '签发令牌失败', 'error')
        return
      }
      setNewlyIssuedToken(res.rawToken)
      setTokenName('')
      toast('访问令牌已生成，请及时复制保存', 'success')
    } finally {
      setIssuingToken(false)
    }
  }

  const handleRevokeToken = async (id: string, name: string) => {
    const res = await revokeApiToken(id)
    if (!res.ok) {
      toast(res.message || '吊销令牌失败', 'error')
      return
    }
    toast(`已吊销令牌：${name}`, 'success')
  }

  const handleAddTaboo = async () => {
    const content = tabooContent.trim()
    if (!content) return
    const rule = tabooPerson.trim() ? `${tabooPerson.trim()}：${content}` : content
    const ok = await addFriendTaboo(rule)
    if (ok) {
      setTabooContent('')
      toast('已添加忌口规则', 'success')
    }
  }

  const downloadFile = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleExportJson = () => {
    const json = buildFullBackupJson({
      recipes,
      tags: managedTags,
      pantryStaples,
      friendTaboos,
    })
    const day = new Date().toISOString().slice(0, 10)
    downloadFile(`liwa-kitchen-backup-${day}.json`, json, 'application/json')
    toast('已导出 JSON 备份文件', 'success')
  }

  const handleExportMarkdown = () => {
    const md = formatRecipesToMarkdown(recipes)
    const day = new Date().toISOString().slice(0, 10)
    downloadFile(`liwa-kitchen-recipes-${day}.md`, md, 'text/markdown')
    toast('已导出 Markdown 食谱集', 'success')
  }

  const handleMergeImport = async () => {
    const parsed = parseBackupPayload(importJsonText)
    if (!parsed.ok) {
      toast(parsed.message || 'JSON 格式错误', 'error')
      return
    }
    const res = await mergeImportedData(parsed.recipes, parsed.tags)
    setImportJsonText('')
    setImportOpen(false)
    toast(`合并完成：新增 ${res.added} 道，更新 ${res.updated} 道`, 'success')
  }

  const zoneEntries = Object.entries(ingredientZoneMap)

  return (
    <AppShell>
      <div className="max-w-4xl pb-8">
        <header className="flex items-center justify-between gap-3 pt-1 mb-2">
          <h1 className="font-display text-[2rem] leading-none text-rim m-0 lg:text-[2.25rem]">管理</h1>
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-glaze">
            <span className="w-2 h-2 rounded-full bg-glaze" aria-hidden="true" />
            {user?.username || 'admin'} 已登录
          </span>
        </header>

        {/* Account & password security */}
        <SettingsSection
          id="account"
          title="账号与密码"
          hint="进入厨房主页与 App 均需登录账号，确保私房菜本与饭局不被外人改动。"
          first
        >
          <div className="flex flex-col gap-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-line">
              <div className="min-w-0">
                <div className="text-xs text-ink-muted">
                  当前登录（{authType === 'api_token' ? '访问令牌会话' : '账号密码会话'}）
                </div>
                <div className="text-lg font-bold text-rim">{user?.username || 'admin'}</div>
              </div>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="btn btn-sm btn-quiet text-chili hover:text-chili-deep hover:border-chili shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                退出登录
              </button>
            </div>

            {/* Change password form */}
            <form
              method="post"
              action="/api/kitchen-sync"
              aria-labelledby="pw-change-heading"
              onSubmit={(e) => {
                e.preventDefault()
                void handleChangePassword()
              }}
              className="flex flex-col gap-3"
            >
              <h3 id="pw-change-heading" className="text-sm font-bold text-ink m-0">
                修改当前账号密码
              </h3>
              <input
                type="text"
                name="username"
                value={user?.username || 'admin'}
                readOnly
                autoComplete="username"
                tabIndex={-1}
                aria-hidden="true"
                className="sr-only"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="current-password" className="text-xs font-semibold text-ink-muted">
                    当前密码
                  </label>
                  <input
                    id="current-password"
                    name="currentPassword"
                    type="password"
                    value={currentPassword}
                    onChange={e => setCurrentPassword(e.target.value)}
                    autoComplete="current-password"
                    required
                    className="field !text-base"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between">
                    <label htmlFor="new-password" className="text-xs font-semibold text-ink-muted">
                      新密码（至少 4 位）
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowNewPassword(v => !v)}
                      aria-pressed={showNewPassword}
                      aria-label={showNewPassword ? '隐藏新密码' : '显示新密码'}
                      className="inline-flex items-center gap-1 text-xs text-ink-muted hover:text-rim cursor-pointer min-h-0"
                    >
                      {showNewPassword ? (
                        <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>{showNewPassword ? '隐藏' : '显示'}</span>
                    </button>
                  </div>
                  <input
                    id="new-password"
                    name="newPassword"
                    type={showNewPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    autoComplete="new-password"
                    minLength={4}
                    required
                    className="field !text-base"
                  />
                </div>
              </div>
              <div>
                <button type="submit" disabled={savingPassword} className="btn btn-quiet">
                  {savingPassword ? '正在更新…' : '更新密码'}
                </button>
              </div>
            </form>

            {/* Multi-account management */}
            <div className="pt-4 border-t border-line flex flex-col gap-3">
              <h3 id="users-list-heading" className="text-sm font-bold text-ink m-0">
                系统账号（{users.length || 1}）
              </h3>
              {users.length > 0 && (
                <ul className="list-none m-0 p-0 border-t border-line">
                  {users.map((u) => {
                    const isSelf = u.id === user?.id || u.username === user?.username
                    return (
                      <li key={u.id} className="flex items-center justify-between gap-3 py-2 border-b border-line">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[0.9375rem] font-semibold text-ink truncate">
                            {u.username}
                          </span>
                          {isSelf && (
                            <span className="px-2 py-0.5 rounded-full bg-rim-tint text-rim text-xs font-semibold">
                              当前
                            </span>
                          )}
                        </div>
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await deleteUser(u.id)
                              if (!res.ok) {
                                toast(res.message || '删除账号失败', 'error')
                                return
                              }
                              toast(`已删除账号：${u.username}`, 'success')
                            }}
                            aria-label={`删除账号 ${u.username}`}
                            className="btn btn-sm btn-quiet text-chili hover:border-chili shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            删除
                          </button>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}

              <form
                method="post"
                action="/api/kitchen-sync"
                aria-labelledby="create-user-heading"
                onSubmit={(e) => {
                  e.preventDefault()
                  void handleCreateUser()
                }}
                className="flex flex-col gap-2 mt-1"
              >
                <span id="create-user-heading" className="text-xs font-semibold text-ink-muted">
                  添加家人或备用账号
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2">
                  <div className="flex flex-col gap-1">
                    <label htmlFor="create-username" className="sr-only">
                      新账号名
                    </label>
                    <input
                      id="create-username"
                      name="newAccountUsername"
                      type="text"
                      value={newUsername}
                      onChange={e => setNewUsername(e.target.value)}
                      placeholder="新账号名"
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      required
                      className="field !text-base"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="create-user-password" className="sr-only">
                      新账号初始密码
                    </label>
                    <input
                      id="create-user-password"
                      name="newAccountPassword"
                      type="password"
                      value={newUserPassword}
                      onChange={e => setNewUserPassword(e.target.value)}
                      placeholder="初始密码（至少 4 位）"
                      autoComplete="new-password"
                      minLength={4}
                      required
                      className="field !text-base"
                    />
                  </div>
                  <button type="submit" disabled={creatingUser} className="btn btn-quiet shrink-0">
                    <UserPlus className="w-4 h-4" aria-hidden="true" />
                    <span>{creatingUser ? '创建中…' : '创建账号'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </SettingsSection>

        {/* API Access Tokens */}
        <SettingsSection
          id="tokens"
          title="访问令牌"
          hint="签发独立令牌，可用于备用设备免密登录，或在脚本请求头中携带 Authorization: Bearer <令牌> 访问同步接口。"
        >
          <div className="flex flex-col gap-4">
            <form
              method="post"
              action="/api/kitchen-sync"
              aria-labelledby="issue-token-heading"
              onSubmit={(e) => {
                e.preventDefault()
                void handleIssueToken()
              }}
              className="flex flex-col gap-3"
            >
              <div className="flex flex-col gap-1">
                <label htmlFor="token-name" id="issue-token-heading" className="text-sm font-semibold text-ink">
                  令牌用途名称
                </label>
                <input
                  id="token-name"
                  name="tokenName"
                  type="text"
                  value={tokenName}
                  onChange={e => setTokenName(e.target.value)}
                  placeholder="例如：厨房平板、自动化备份脚本"
                  autoComplete="off"
                  required
                  className="field !text-base"
                />
              </div>

              <fieldset className="border-0 p-0 m-0 flex flex-col gap-1.5">
                <legend className="text-xs font-semibold text-ink-muted p-0 mb-1">有效期</legend>
                <div className="flex flex-wrap items-center gap-4">
                  {TOKEN_EXPIRY_CHOICES.map(choice => (
                    <div key={choice.value} className="inline-flex items-center gap-1.5">
                      <input
                        type="radio"
                        id={`token-exp-${choice.value}`}
                        name="tokenExpiryDays"
                        value={choice.value}
                        checked={tokenExpiryDays === choice.value}
                        onChange={() => setTokenExpiryDays(choice.value)}
                        className="accent-rim w-4 h-4 cursor-pointer"
                      />
                      <label
                        htmlFor={`token-exp-${choice.value}`}
                        className="text-sm text-ink cursor-pointer"
                      >
                        {choice.label}
                      </label>
                    </div>
                  ))}
                </div>
              </fieldset>

              <div>
                <button type="submit" disabled={issuingToken} className="btn btn-primary">
                  <KeyRound className="w-4 h-4" aria-hidden="true" />
                  <span>{issuingToken ? '正在签发…' : '签发新令牌'}</span>
                </button>
              </div>
            </form>

            {newlyIssuedToken && (
              <div
                role="status"
                aria-live="polite"
                className="rounded-xl bg-glaze-tint border-[1.5px] border-glaze/40 p-4 flex flex-col gap-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-glaze">
                    新令牌已生成（仅本次显示完整明文，请立即复制保存）
                  </span>
                  <button
                    type="button"
                    onClick={() => setNewlyIssuedToken('')}
                    aria-label="关闭明文提示"
                    className="text-xs text-ink-muted hover:text-ink cursor-pointer min-h-0"
                  >
                    已知晓
                  </button>
                </div>
                <code className="block font-mono text-sm text-ink bg-surface rounded-lg px-3 py-2.5 break-all border border-line">
                  {newlyIssuedToken}
                </code>
                <div>
                  <button
                    type="button"
                    onClick={async () => {
                      await deviceAdapter.copyText(newlyIssuedToken)
                      toast('访问令牌已复制', 'success')
                    }}
                    className="btn btn-sm btn-glaze"
                  >
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    复制令牌
                  </button>
                </div>
              </div>
            )}

            {apiTokens.length === 0 ? (
              <p className="text-sm text-ink-muted m-0">当前尚未签发任何访问令牌。</p>
            ) : (
              <ul className="list-none m-0 p-0 border-t border-line">
                {apiTokens.map(tok => (
                  <li
                    key={tok.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-2.5 border-b border-line"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[0.9375rem] font-bold text-ink">{tok.name}</span>
                        <code className="font-mono text-xs text-ink-muted bg-surface-subtle px-2 py-0.5 rounded">
                          {tok.tokenPrefix}
                        </code>
                        {tok.expired && (
                          <span className="px-2 py-0.5 rounded-full bg-chili-tint text-chili text-xs font-semibold">
                            已过期
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-ink-muted mt-1 tabular-nums">
                        创建于 {formatShortDate(tok.createdAt)} · 最近使用 {formatShortDate(tok.lastUsedAt)} ·{' '}
                        {tok.expiresAt ? `${formatShortDate(tok.expiresAt)} 到期` : '永不过期'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRevokeToken(tok.id, tok.name)}
                      className="btn btn-sm btn-quiet text-chili hover:border-chili shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      吊销
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </SettingsSection>

        {/* Friend invite link */}
        <SettingsSection
          id="invite"
          title="好友点菜链接"
          hint="发到群里，朋友打开就能给当前饭局点菜，这是唯一无需登录的场景。"
        >
          <div className="flex flex-col gap-3">
            <code className="block font-mono text-sm text-ink bg-surface-subtle rounded-lg px-3.5 py-3 break-all">
              {buildInviteUrl()}
            </code>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await deviceAdapter.copyText(buildInviteUrl())
                  toast('点菜链接已复制', 'success')
                }}
                className="btn btn-primary"
              >
                <Copy className="w-4 h-4" aria-hidden="true" />
                复制链接
              </button>
              <button
                type="button"
                onClick={async () => {
                  await rotateInviteToken()
                  toast('已换新链接，旧链接已失效', 'success')
                }}
                className="btn btn-quiet text-chili hover:text-chili-deep hover:border-chili"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                换新链接
              </button>
            </div>
            <p className="text-sm text-ink-muted m-0">换新链接后，之前发出去的链接马上失效。</p>
            {inviteToken && (
              <p className="text-sm text-ink-muted m-0">
                当前邀请码 <code className="font-mono text-ink">{inviteToken}</code>
              </p>
            )}
          </div>
        </SettingsSection>

        {/* Friend taboos */}
        <SettingsSection id="taboos" title="好友忌口" hint="记下朋友不吃什么，安排菜单时心里有数。">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void handleAddTaboo()
            }}
            className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)] sm:grid-cols-[8rem_minmax(0,1fr)_auto] gap-2"
          >
            <input
              type="text"
              value={tabooPerson}
              onChange={e => setTabooPerson(e.target.value)}
              placeholder="谁（可不填）"
              aria-label="好友名字"
              className="field"
            />
            <input
              type="text"
              value={tabooContent}
              onChange={e => setTabooContent(e.target.value)}
              placeholder="不吃什么，如：香菜"
              aria-label="忌口内容"
              className="field"
            />
            <button type="submit" className="btn btn-quiet col-span-2 sm:col-span-1">
              <Plus className="w-4 h-4" aria-hidden="true" />
              添加忌口
            </button>
          </form>

          {groupedTaboos.length === 0 ? (
            <p className="text-sm text-ink-muted mt-4 mb-0">还没有记录。朋友说过不吃的，写在上面。</p>
          ) : (
            <ul className="list-none m-0 mt-3 p-0 border-t border-line">
              {groupedTaboos.flatMap(([person, rules]) =>
                rules.map(r => (
                  <li key={r} className="flex items-center gap-3 py-1 border-b border-line">
                    <span
                      className={`w-24 shrink-0 truncate text-[0.9375rem] font-bold ${
                        person === '通用忌口' ? 'text-ink-muted' : 'text-ink'
                      }`}
                    >
                      {person === '通用忌口' ? '所有人' : person}
                    </span>
                    <span className="flex-1 min-w-0 text-[0.9375rem] text-ink">
                      {r.replace(/^[^：:]+[：:]/, '')}
                    </span>
                    <button
                      type="button"
                      onClick={() => void removeFriendTaboo(r)}
                      aria-label={`移除忌口 ${r}`}
                      className="icon-btn shrink-0 text-ink-muted hover:!text-chili"
                    >
                      <X className="w-[18px] h-[18px]" aria-hidden="true" />
                    </button>
                  </li>
                )),
              )}
            </ul>
          )}
        </SettingsSection>

        {/* Shopping aisles & ingredient zone bindings */}
        <SettingsSection id="aisles" title="买菜分区" hint="买菜清单按这些分区归类，逛超市时一区一区买完。">
          <div className="flex flex-wrap gap-1.5">
            {aisleCategories.map(cat => (
              <RemovableToken
                key={cat}
                label={cat}
                removeLabel={`删除分区 ${cat}`}
                onRemove={aisleCategories.length > 1 ? () => void removeAisleCategory(cat) : undefined}
              />
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (newAisle.trim()) {
                void addAisleCategory(newAisle)
                setNewAisle('')
              }
            }}
            className="flex gap-2 mt-3"
          >
            <input
              type="text"
              value={newAisle}
              onChange={e => setNewAisle(e.target.value)}
              placeholder="新分区名，如：冻品区"
              aria-label="新分区名"
              className="field flex-1 min-w-0"
            />
            <button type="submit" className="btn btn-quiet shrink-0">
              添加分区
            </button>
          </form>

          <h3 className="text-sm font-bold text-ink mt-7 mb-1">指定食材所在分区</h3>
          <p className="text-sm text-ink-muted mt-0 mb-2.5">自动归错了的食材，在这里改。</p>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              if (!zoneIngName.trim()) return
              await setIngredientZone(zoneIngName, zoneTarget)
              setZoneIngName('')
              toast('已指定食材分区', 'success')
            }}
            className="grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_10rem_auto] gap-2"
          >
            <input
              type="text"
              value={zoneIngName}
              onChange={e => setZoneIngName(e.target.value)}
              placeholder="食材名"
              aria-label="食材名"
              className="field"
            />
            <select
              value={zoneTarget}
              onChange={e => setZoneTarget(e.target.value)}
              aria-label="选择目标分区"
              className="field !w-auto sm:!w-full"
            >
              {aisleCategories.map(c => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <button type="submit" className="btn btn-quiet col-span-2 sm:col-span-1">
              保存
            </button>
          </form>

          {zoneEntries.length > 0 && (
            <ul className="list-none m-0 mt-3 p-0 border-t border-line">
              {zoneEntries.map(([ing, zone]) => (
                <li key={ing} className="flex items-center gap-3 py-1 border-b border-line">
                  <span className="flex-1 min-w-0 text-[0.9375rem] font-semibold text-ink truncate">{ing}</span>
                  <span className="text-sm text-ink-muted shrink-0">归入 {zone}</span>
                  <button
                    type="button"
                    onClick={() => void removeIngredientZone(ing)}
                    aria-label={`解除 ${ing} 分区绑定`}
                    className="icon-btn shrink-0 text-ink-muted hover:!text-chili"
                  >
                    <X className="w-[18px] h-[18px]" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </SettingsSection>

        {/* Pantry staples */}
        <SettingsSection
          id="pantry"
          title={`常备调料（${pantryStaples.length}）`}
          hint="家里一直备着的调料，买菜清单会和要买的东西分开列。"
        >
          {pantryStaples.length > 0 ? (
            <div className="shelf">
              {pantryStaples.map(s => (
                <span key={s} className="shelf-item inline-flex items-center gap-0.5 !pr-0.5">
                  <span>{s}</span>
                  <button
                    type="button"
                    onClick={() => void removePantryStaple(s)}
                    aria-label={`移除常备 ${s}`}
                    className="relative inline-flex items-center justify-center w-6 h-6 min-h-0 rounded-full text-amber-shelf hover:text-chili hover:bg-chili-tint cursor-pointer after:absolute after:-inset-2.5 after:content-['']"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
          ) : (
            <p className="text-sm text-ink-muted m-0">调料架是空的。添加几样，或恢复默认。</p>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (newStaple.trim()) {
                void addPantryStaple(newStaple)
                setNewStaple('')
              }
            }}
            className="flex gap-2 mt-4"
          >
            <input
              type="text"
              value={newStaple}
              onChange={e => setNewStaple(e.target.value)}
              placeholder="调料名，如：花椒"
              aria-label="新常备调料"
              className="field flex-1 min-w-0"
            />
            <button type="submit" className="btn btn-quiet shrink-0">
              添加
            </button>
          </form>
          <button
            type="button"
            onClick={() => void resetDefaultPantryStaples().then(() => toast('已恢复默认常备调料'))}
            className="btn btn-sm -ml-3 mt-2 text-ink-muted hover:text-rim"
          >
            恢复默认调料
          </button>
        </SettingsSection>

        {/* Backup & export */}
        <SettingsSection id="backup" title="备份与导出" hint="JSON 备份可以在另一台设备上导入，Markdown 适合打印或分享。">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={handleExportJson} className="btn btn-quiet">
              <Download className="w-4 h-4" aria-hidden="true" />
              导出 JSON 备份
            </button>
            <button type="button" onClick={handleExportMarkdown} className="btn btn-quiet">
              <Download className="w-4 h-4" aria-hidden="true" />
              导出 Markdown 菜谱
            </button>
            <button type="button" onClick={() => setImportOpen(true)} className="btn btn-quiet">
              <Upload className="w-4 h-4" aria-hidden="true" />
              导入备份
            </button>
          </div>
        </SettingsSection>

        {/* Install & In-App Client Updater */}
        <ClientUpdateSection />

        <p className="text-xs text-ink-muted text-center mt-10 mb-0 tabular-nums">
          李娃厨房 v{APP_VERSION}
        </p>
      </div>

      <ModalDialog
        open={importOpen}
        title="导入备份"
        onClose={() => setImportOpen(false)}
        maxWidthClass="max-w-lg"
      >
        <div className="flex flex-col gap-3">
          <p className="text-sm text-ink-muted m-0">
            粘贴导出的 JSON 内容。已有的菜谱会被更新，新的菜谱会加进来，不会删除任何菜谱。
          </p>
          <textarea
            value={importJsonText}
            onChange={e => setImportJsonText(e.target.value)}
            rows={8}
            placeholder="粘贴 JSON 备份内容"
            aria-label="JSON 备份内容"
            className="field font-mono !text-xs"
          />
          <button
            type="button"
            onClick={() => void handleMergeImport()}
            className="btn btn-primary w-full"
          >
            合并导入
          </button>
        </div>
      </ModalDialog>
    </AppShell>
  )
}

function ClientUpdateSection() {
  const isNative = Capacitor.isNativePlatform()
  const authenticated = useAuthStore(s => s.authenticated)
  const [installed, setInstalled] = useState<InstalledAppInfo>({
    versionName: APP_VERSION,
    versionCode: APP_VERSION_CODE,
    canInstallPackages: true,
  })
  const [remote, setRemote] = useState<RemoteReleaseInfo | null>(null)
  const [checking, setChecking] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [browserTicketLoading, setBrowserTicketLoading] = useState(false)
  const [progress, setProgress] = useState<DownloadProgressEvent | null>(null)
  const [needsPermission, setNeedsPermission] = useState(false)

  const checkUpdates = async (notifyIfLatest = false) => {
    if (!useAuthStore.getState().authenticated) return
    setChecking(true)
    try {
      const [appInfo, latest] = await Promise.all([
        getInstalledAppInfo(),
        fetchLatestRelease(),
      ])
      setInstalled(appInfo)
      setRemote(latest)
      if (notifyIfLatest) {
        if (!latest) {
          toast('暂未获取到云端版本信息，请确认登录状态与网络', 'error')
        } else if (isRemoteNewer(latest, appInfo)) {
          toast(`发现新版本 v${latest.version}`, 'success')
        } else {
          toast(`当前已是最新版本 v${appInfo.versionName}`, 'success')
        }
      }
    } finally {
      setChecking(false)
    }
  }

  useEffect(() => {
    if (authenticated) {
      void checkUpdates(false)
    }
  }, [authenticated])

  if (!authenticated) {
    return null
  }

  const hasUpdate = Boolean(remote && isRemoteNewer(remote, installed))
  const fallbackApkUrl = `${resolvePublicOrigin()}/downloads/liwa-kitchen.apk`
  const fallbackGithubUrl = `https://github.com/${GITHUB_REPO}/releases/latest`
  const targetApkUrl = remote?.apkUrl || fallbackApkUrl
  const targetFileName = remote?.fileName || `liwa-kitchen-v${remote?.version || APP_VERSION}.apk`

  const handleAuthenticatedBrowserDownload = async () => {
    if (browserTicketLoading || downloading) return
    setBrowserTicketLoading(true)
    try {
      await downloadApkViaAuthenticatedBrowser(targetApkUrl)
      toast('已通过登录鉴权，开始下载安装包', 'success')
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err || '下载鉴权失败，请重新登录')
      toast(msg, 'error')
    } finally {
      setBrowserTicketLoading(false)
    }
  }

  const handleNativeDownload = async () => {
    if (downloading) return
    setDownloading(true)
    setNeedsPermission(false)
    setProgress({ receivedBytes: 0, totalBytes: remote?.sizeBytes || 0, percent: -1 })
    try {
      const res = await downloadAndInstallApk(
        {
          apkUrl: targetApkUrl,
          fileName: targetFileName,
          sha256: remote?.sha256,
        },
        evt => setProgress(evt),
      )
      if (res.status === 'needs_install_permission') {
        setNeedsPermission(true)
        toast(res.message || '请开启「允许安装此来源应用」权限后继续安装')
      } else {
        toast('安装包下载完成，已调起系统安装界面', 'success')
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err || '下载安装包失败')
      toast(msg, 'error')
    } finally {
      setDownloading(false)
    }
  }

  const handleResumeInstall = async () => {
    try {
      const res = await installPendingApk()
      if (res.status === 'installer_launched') {
        setNeedsPermission(false)
      } else if (res.message) {
        toast(res.message)
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '未找到待安装包，请重新点击下载'
      setNeedsPermission(false)
      toast(msg, 'error')
    }
  }

  return (
    <SettingsSection
      id="install"
      title={isNative ? '版本与客户端更新' : '客户端与安装'}
      hint={
        isNative
          ? '支持在 App 内直接拉取云端最新安装包并校验安装，无需打开电脑或应用商店。'
          : '在手机桌面上像原生应用一样打开，Android APK 支持后台计时通知与屏幕常亮。'
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-line">
          <div className="flex flex-col gap-0.5 tabular-nums">
            <span className="text-xs text-ink-muted">
              {isNative ? '当前已安装客户端' : '当前网页端版本'}
            </span>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-base font-bold text-ink">
                v{installed.versionName}
                {isNative ? ` (Build ${installed.versionCode})` : ''}
              </span>
              {remote && (
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                    hasUpdate ? 'bg-glaze-tint text-glaze' : 'bg-surface-subtle text-ink-muted'
                  }`}
                >
                  {hasUpdate ? `有新版 v${remote.version}` : '已是最新'}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={checking || downloading}
            onClick={() => void checkUpdates(true)}
            className="btn btn-sm btn-quiet"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{checking ? '检查中…' : '检查更新'}</span>
          </button>
        </div>

        {remote && (
          <div
            className={`rounded-xl border p-3.5 flex flex-col gap-1.5 ${
              hasUpdate ? 'bg-glaze-tint/60 border-glaze/40' : 'bg-surface-subtle border-line'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm tabular-nums">
              <strong className="font-bold text-ink">
                最新客户端 v{remote.version}
                {remote.sizeBytes ? ` · ${formatBytes(remote.sizeBytes)}` : ''}
              </strong>
              {remote.publishedAt && (
                <span className="text-xs text-ink-muted">
                  发布于 {remote.publishedAt.slice(0, 10)}
                </span>
              )}
            </div>
            {remote.notes && (
              <p className="text-xs text-ink-muted leading-relaxed m-0">{remote.notes}</p>
            )}
          </div>
        )}

        {isNative ? (
          <div className="flex flex-col gap-3">
            {downloading && progress && (
              <div className="flex flex-col gap-1.5">
                <div
                  id="apk-download-label"
                  role="status"
                  aria-live="polite"
                  className="flex items-center justify-between text-xs font-semibold text-rim tabular-nums"
                >
                  <span>正在下载最新客户端…</span>
                  <span>
                    {progress.percent >= 0
                      ? `${progress.percent}% (${formatBytes(progress.receivedBytes)}${
                          progress.totalBytes > 0 ? ` / ${formatBytes(progress.totalBytes)}` : ''
                        })`
                      : formatBytes(progress.receivedBytes) || '连接中…'}
                  </span>
                </div>
                <progress
                  id="apk-download-progress"
                  max={100}
                  value={progress.percent >= 0 ? progress.percent : undefined}
                  aria-labelledby="apk-download-label"
                  className="enamel-progress w-full h-2.5"
                />
              </div>
            )}

            {needsPermission && (
              <div className="rounded-xl bg-amber-tint p-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-ink">
                  开启「允许安装此来源应用」后，点右侧按钮即可直接安装已下好的安装包。
                </span>
                <button
                  type="button"
                  onClick={() => void handleResumeInstall()}
                  className="btn btn-sm btn-primary shrink-0"
                >
                  继续安装
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={downloading}
                onClick={() => void handleNativeDownload()}
                className={hasUpdate ? 'btn btn-primary' : 'btn btn-quiet'}
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>
                  {downloading
                    ? '正在下载安装包…'
                    : hasUpdate
                      ? `直接下载并更新 v${remote?.version}`
                      : `直接下载最新客户端${remote ? ` (v${remote.version})` : ''}`}
                </span>
              </button>

              <button
                type="button"
                disabled={downloading || browserTicketLoading}
                onClick={() => void handleAuthenticatedBrowserDownload()}
                className="btn btn-quiet"
              >
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
                <span>{browserTicketLoading ? '获取凭证…' : '浏览器下载'}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  void openExternalDownload(remote?.githubPageUrl || fallbackGithubUrl)
                }
                className="btn btn-quiet"
              >
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
                <span>GitHub Release</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <ul className="list-none m-0 p-0 flex flex-col gap-2 text-[0.9375rem] text-ink leading-relaxed">
              <li>
                <b className="font-semibold">iPhone：</b>用 Safari 打开，点「分享」，再点「添加到主屏幕」。
              </li>
              <li>
                <b className="font-semibold">Android：</b>直接下载安装下方最新 APK（仅限已登录账号下载；支持客户端内一键检查更新、后台倒计时响铃与做菜屏幕常亮）。
              </li>
            </ul>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={browserTicketLoading}
                onClick={() => void handleAuthenticatedBrowserDownload()}
                className="btn btn-primary"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>
                  {browserTicketLoading
                    ? '正在验证登录凭证…'
                    : `下载 Android 客户端${remote ? ` (v${remote.version})` : ` (v${APP_VERSION})`}`}
                </span>
              </button>
              <a
                href={remote?.githubPageUrl || fallbackGithubUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-quiet no-underline"
              >
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
                <span>GitHub Release 下载</span>
              </a>
            </div>
          </div>
        )}
      </div>
    </SettingsSection>
  )
}

function SettingsSection({
  id,
  title,
  hint,
  first = false,
  children,
}: {
  id: string
  title: string
  hint?: string
  first?: boolean
  children: ReactNode
}) {
  return (
    <section
      aria-labelledby={`${id}-heading`}
      className={`grid grid-cols-1 md:grid-cols-[12rem_minmax(0,1fr)] gap-x-10 gap-y-3 py-7 ${
        first ? '' : 'border-t border-line'
      }`}
    >
      <div>
        <h2 id={`${id}-heading`} className="text-base font-bold text-ink m-0 tabular-nums">
          {title}
        </h2>
        {hint && <p className="text-sm text-ink-muted leading-relaxed mt-1 mb-0">{hint}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  )
}

function RemovableToken({
  label,
  removeLabel,
  onRemove,
}: {
  label: string
  removeLabel: string
  onRemove?: () => void
}) {
  return (
    <span
      className={`inline-flex items-center gap-0.5 h-9 rounded-full bg-surface border-[1.5px] border-line text-sm font-medium text-ink ${
        onRemove ? 'pl-3.5 pr-1' : 'px-3.5'
      }`}
    >
      <span>{label}</span>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={removeLabel}
          className="relative inline-flex items-center justify-center w-7 h-7 min-h-0 rounded-full text-ink-muted hover:text-chili hover:bg-chili-tint cursor-pointer after:absolute after:-inset-2 after:content-['']"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      )}
    </span>
  )
}
