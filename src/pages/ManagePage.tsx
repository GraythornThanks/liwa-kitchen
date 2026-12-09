import { useEffect, useId, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Capacitor } from '@capacitor/core'
import {
  ChevronRight,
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

type SheetKey =
  | 'taboo'
  | 'aisle'
  | 'pantry'
  | 'backup'
  | 'import'
  | 'password'
  | 'users'
  | 'tokens'

const SHEET_TITLES: Record<SheetKey, string> = {
  taboo: '好友忌口',
  aisle: '买菜分区',
  pantry: '常备调料',
  backup: '备份与导出',
  import: '导入备份',
  password: '修改密码',
  users: '系统账号',
  tokens: '访问令牌',
}

/** Sheets whose primary action is typing; the rest open browse-first without the keyboard. */
const TYPE_FIRST_SHEETS: ReadonlySet<SheetKey> = new Set(['password', 'import'])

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
  const [showCreateUserForm, setShowCreateUserForm] = useState(false)
  const [newUsername, setNewUsername] = useState('')
  const [newUserPassword, setNewUserPassword] = useState('')
  const [creatingUser, setCreatingUser] = useState(false)

  // API Token states
  const [showIssueTokenForm, setShowIssueTokenForm] = useState(false)
  const [tokenName, setTokenName] = useState('')
  const [tokenExpiryDays, setTokenExpiryDays] = useState<number>(0)
  const [issuingToken, setIssuingToken] = useState(false)
  const [newlyIssuedToken, setNewlyIssuedToken] = useState('')

  // Kitchen config states
  const [tabooPerson, setTabooPerson] = useState('')
  const [tabooContent, setTabooContent] = useState('')
  const [newStaple, setNewStaple] = useState('')
  const [newAisle, setNewAisle] = useState('')
  const [showZoneBindForm, setShowZoneBindForm] = useState(false)
  const [zoneIngName, setZoneIngName] = useState('')
  const [zoneTarget, setZoneTarget] = useState(aisleCategories[0] || '蔬果区')

  const [sheet, setSheet] = useState<SheetKey | null>(null)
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
      setSheet(null)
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
      setShowCreateUserForm(false)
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
      setShowIssueTokenForm(false)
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
    setSheet(null)
    toast(`合并完成：新增 ${res.added} 道，更新 ${res.updated} 道`, 'success')
  }

  const zoneEntries = Object.entries(ingredientZoneMap)
  const openSheet = (key: SheetKey) => setSheet(key)

  const renderSheetBody = (key: SheetKey): ReactNode => {
    switch (key) {
      case 'taboo':
        return (
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void handleAddTaboo()
              }}
              className="grid grid-cols-[minmax(0,6.5rem)_minmax(0,1fr)_auto] gap-2"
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
                placeholder="不吃什么"
                aria-label="忌口内容"
                className="field"
              />
              <button type="submit" aria-label="添加忌口" className="btn btn-quiet !px-3 shrink-0">
                <Plus className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>

            {groupedTaboos.length > 0 ? (
              <ul className="list-none m-0 mt-3 p-0 border-t border-line">
                {groupedTaboos.flatMap(([person, rules]) =>
                  rules.map(r => (
                    <li key={r} className="flex items-center gap-3 py-1 border-b border-line last:border-b-0">
                      <span
                        className={`w-20 shrink-0 truncate text-sm font-bold ${
                          person === '通用忌口' ? 'text-ink-muted' : 'text-ink'
                        }`}
                      >
                        {person === '通用忌口' ? '所有人' : person}
                      </span>
                      <span className="flex-1 min-w-0 text-sm text-ink">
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
            ) : (
              <p className="text-sm text-ink-muted m-0 mt-4">还没有忌口记录</p>
            )}
          </>
        )

      case 'aisle':
        return (
          <>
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
              <button type="submit" aria-label="添加分区" className="btn btn-quiet !px-3 shrink-0">
                <Plus className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>

            <div className="mt-5 pt-3.5 border-t border-line">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-ink tabular-nums">
                  指定食材分区{zoneEntries.length > 0 ? `（${zoneEntries.length}）` : ''}
                </span>
                <button
                  type="button"
                  aria-expanded={showZoneBindForm}
                  onClick={() => setShowZoneBindForm(v => !v)}
                  className="btn btn-sm btn-quiet"
                >
                  {showZoneBindForm ? (
                    <>
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                      收起
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      指定
                    </>
                  )}
                </button>
              </div>

              {showZoneBindForm && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault()
                    if (!zoneIngName.trim()) return
                    await setIngredientZone(zoneIngName, zoneTarget)
                    setZoneIngName('')
                    toast('已指定食材分区', 'success')
                  }}
                  className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-2 mt-3"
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
                    className="field !w-auto"
                  >
                    {aisleCategories.map(c => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <button type="submit" className="btn btn-quiet !px-3">
                    保存
                  </button>
                </form>
              )}

              {zoneEntries.length > 0 && (
                <ul className="list-none m-0 mt-2.5 p-0 border-t border-line">
                  {zoneEntries.map(([ing, zone]) => (
                    <li key={ing} className="flex items-center gap-3 py-1 border-b border-line last:border-b-0">
                      <span className="flex-1 min-w-0 text-sm font-semibold text-ink truncate">{ing}</span>
                      <span className="text-xs text-ink-muted shrink-0">{zone}</span>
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
            </div>
          </>
        )

      case 'pantry':
        return (
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (newStaple.trim()) {
                  void addPantryStaple(newStaple)
                  setNewStaple('')
                }
              }}
              className="flex gap-2 mb-3.5"
            >
              <input
                type="text"
                value={newStaple}
                onChange={e => setNewStaple(e.target.value)}
                placeholder="调料名，如：花椒"
                aria-label="新常备调料"
                className="field flex-1 min-w-0"
              />
              <button type="submit" aria-label="添加常备调料" className="btn btn-quiet !px-3 shrink-0">
                <Plus className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>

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
              <p className="text-sm text-ink-muted m-0">调料架是空的</p>
            )}

            <button
              type="button"
              onClick={() => void resetDefaultPantryStaples().then(() => toast('已恢复默认常备调料'))}
              className="btn btn-sm -ml-3 mt-2 text-ink-muted hover:text-rim"
            >
              恢复默认调料
            </button>
          </>
        )

      case 'backup':
        return (
          <div className="flex flex-col -mx-1">
            <SheetAction icon={<Download className="w-4 h-4" />} label="导出 JSON 备份" onClick={handleExportJson} />
            <SheetAction icon={<Download className="w-4 h-4" />} label="导出 Markdown 菜谱" onClick={handleExportMarkdown} />
            <SheetAction icon={<Upload className="w-4 h-4" />} label="导入备份" onClick={() => setSheet('import')} />
          </div>
        )

      case 'import':
        return (
          <div className="flex flex-col gap-3">
            <textarea
              value={importJsonText}
              onChange={e => setImportJsonText(e.target.value)}
              rows={8}
              placeholder="粘贴导出的 JSON 备份内容"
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
        )

      case 'password':
        return (
          <form
            method="post"
            action="/api/kitchen-sync"
            aria-label="修改当前账号密码"
            onSubmit={async (e) => {
              e.preventDefault()
              await handleChangePassword()
            }}
            className="flex flex-col gap-3"
          >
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
            <input
              id="current-password"
              name="currentPassword"
              type="password"
              value={currentPassword}
              onChange={e => setCurrentPassword(e.target.value)}
              placeholder="当前密码"
              aria-label="当前密码"
              autoComplete="current-password"
              required
              className="field !text-base"
            />
            <div className="relative">
              <input
                id="new-password"
                name="newPassword"
                type={showNewPassword ? 'text' : 'password'}
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                placeholder="新密码（至少 4 位）"
                aria-label="新密码"
                autoComplete="new-password"
                minLength={4}
                required
                className="field !text-base !pr-12"
              />
              <button
                type="button"
                onClick={() => setShowNewPassword(v => !v)}
                aria-pressed={showNewPassword}
                aria-label={showNewPassword ? '隐藏新密码' : '显示新密码'}
                className="icon-btn absolute right-0.5 top-1/2 -translate-y-1/2 text-ink-muted"
              >
                {showNewPassword ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
            <button type="submit" disabled={savingPassword} className="btn btn-primary w-full">
              {savingPassword ? '正在更新…' : '更新密码'}
            </button>
          </form>
        )

      case 'users':
        return (
          <>
            {users.length > 0 && (
              <ul className="list-none m-0 p-0 border-b border-line mb-3">
                {users.map((u) => {
                  const isSelf = u.id === user?.id || u.username === user?.username
                  return (
                    <li key={u.id} className="flex items-center justify-between gap-3 min-h-12 py-1 border-t border-line first:border-t-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-sm font-semibold text-ink truncate">{u.username}</span>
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
                          className="icon-btn shrink-0 text-ink-muted hover:!text-chili"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}

            {showCreateUserForm ? (
              <form
                method="post"
                action="/api/kitchen-sync"
                aria-label="创建新账号"
                onSubmit={(e) => {
                  e.preventDefault()
                  void handleCreateUser()
                }}
                className="flex flex-col gap-2.5"
              >
                <input
                  id="create-username"
                  name="newAccountUsername"
                  type="text"
                  value={newUsername}
                  onChange={e => setNewUsername(e.target.value)}
                  placeholder="新账号名"
                  aria-label="新账号名"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  className="field !text-base"
                />
                <input
                  id="create-user-password"
                  name="newAccountPassword"
                  type="password"
                  value={newUserPassword}
                  onChange={e => setNewUserPassword(e.target.value)}
                  placeholder="初始密码（至少 4 位）"
                  aria-label="新账号初始密码"
                  autoComplete="new-password"
                  minLength={4}
                  required
                  className="field !text-base"
                />
                <div className="flex items-center gap-2">
                  <button type="submit" disabled={creatingUser} className="btn btn-sm btn-primary">
                    <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{creatingUser ? '创建中…' : '创建账号'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCreateUserForm(false)}
                    className="btn btn-sm btn-quiet"
                  >
                    取消
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setShowCreateUserForm(true)}
                className="btn btn-sm btn-quiet"
              >
                <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                新增账号
              </button>
            )}
          </>
        )

      case 'tokens':
        return (
          <div className="flex flex-col gap-3">
            {newlyIssuedToken && (
              <div
                role="status"
                aria-live="polite"
                className="rounded-xl bg-glaze-tint border-[1.5px] border-glaze/40 p-3.5 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-glaze">新令牌仅本次显示，请立即复制保存</span>
                  <button
                    type="button"
                    onClick={() => setNewlyIssuedToken('')}
                    aria-label="关闭明文提示"
                    className="text-xs text-ink-muted hover:text-ink cursor-pointer min-h-0"
                  >
                    已知晓
                  </button>
                </div>
                <code className="block font-mono text-xs text-ink bg-surface rounded-lg px-3 py-2 break-all border border-line">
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

            {apiTokens.length > 0 && (
              <ul className="list-none m-0 p-0 border-b border-line">
                {apiTokens.map(tok => (
                  <li
                    key={tok.id}
                    className="flex items-center justify-between gap-2 py-2.5 border-t border-line first:border-t-0"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-ink">{tok.name}</span>
                        {tok.expired && (
                          <span className="px-2 py-0.5 rounded-full bg-chili-tint text-chili text-xs font-semibold">
                            已过期
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-ink-muted mt-0.5 tabular-nums truncate">
                        <code className="font-mono">{tok.tokenPrefix}</code>
                        {' / '}
                        {tok.expiresAt ? `${formatShortDate(tok.expiresAt)} 到期` : '永不过期'}
                        {' / '}
                        最近 {formatShortDate(tok.lastUsedAt)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRevokeToken(tok.id, tok.name)}
                      aria-label={`吊销令牌 ${tok.name}`}
                      className="icon-btn shrink-0 text-ink-muted hover:!text-chili"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {showIssueTokenForm ? (
              <form
                method="post"
                action="/api/kitchen-sync"
                aria-label="签发新令牌"
                onSubmit={(e) => {
                  e.preventDefault()
                  void handleIssueToken()
                }}
                className="flex flex-col gap-3"
              >
                <input
                  id="token-name"
                  name="tokenName"
                  type="text"
                  value={tokenName}
                  onChange={e => setTokenName(e.target.value)}
                  placeholder="令牌用途，如：厨房平板"
                  aria-label="令牌用途名称"
                  autoComplete="off"
                  required
                  className="field !text-base"
                />
                <div role="group" aria-label="有效期" className="flex flex-wrap items-center gap-1.5">
                  {TOKEN_EXPIRY_CHOICES.map(choice => (
                    <button
                      key={choice.value}
                      type="button"
                      aria-pressed={tokenExpiryDays === choice.value}
                      onClick={() => setTokenExpiryDays(choice.value)}
                      className="chip"
                    >
                      {choice.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <button type="submit" disabled={issuingToken} className="btn btn-sm btn-primary">
                    <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{issuingToken ? '正在签发…' : '签发'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowIssueTokenForm(false)}
                    className="btn btn-sm btn-quiet"
                  >
                    取消
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2">
                {apiTokens.length === 0 && !newlyIssuedToken && (
                  <span className="text-sm text-ink-muted">尚未签发访问令牌</span>
                )}
                <button
                  type="button"
                  onClick={() => setShowIssueTokenForm(true)}
                  className="btn btn-sm btn-quiet"
                >
                  <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                  签发新令牌
                </button>
              </div>
            )}
          </div>
        )
    }
  }

  return (
    <AppShell>
      <div className="max-w-2xl pb-10">
        <header className="pt-1 mb-4">
          <h1 className="font-display text-[2rem] leading-none text-rim m-0 lg:text-[2.25rem]">管理</h1>
        </header>

        {/* Current Account Strip */}
        <section
          aria-label="当前账号"
          className="panel border-t-[3px] border-t-rim px-4 py-3 mb-3 flex items-center justify-between gap-3"
        >
          <div className="min-w-0 flex items-center gap-2.5">
            <span className="w-2 h-2 rounded-full bg-glaze shrink-0" aria-hidden="true" />
            <span className="text-base font-bold text-rim truncate">{user?.username || 'admin'}</span>
            {authType === 'api_token' && (
              <span className="text-xs text-ink-muted shrink-0">令牌登录</span>
            )}
          </div>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="btn btn-sm btn-quiet text-chili hover:text-chili-deep hover:border-chili shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            退出
          </button>
        </section>

        {/* Friend Invite Link — high frequency, one-tap copy */}
        <section aria-labelledby="invite-heading" className="panel px-4 py-3 mb-6">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h2 id="invite-heading" className="text-[0.9375rem] font-bold text-ink m-0">
              好友点菜链接
            </h2>
            <button
              type="button"
              onClick={async () => {
                await rotateInviteToken()
                toast('已换新链接，旧链接已失效', 'success')
              }}
              className="relative inline-flex items-center gap-1 text-xs font-semibold text-ink-muted hover:text-chili cursor-pointer min-h-0 after:absolute after:-inset-3 after:content-['']"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              换新链接
            </button>
          </div>
          <div className="flex items-center gap-2">
            <code className="flex-1 min-w-0 truncate font-mono text-xs text-ink bg-surface-subtle rounded-lg px-3 py-2.5">
              {buildInviteUrl()}
            </code>
            <button
              type="button"
              onClick={async () => {
                await deviceAdapter.copyText(buildInviteUrl())
                toast('点菜链接已复制', 'success')
              }}
              className="btn btn-sm btn-primary shrink-0"
            >
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              复制
            </button>
          </div>
        </section>

        <SettingsGroup label="厨房设置">
          <SettingsRow
            title="好友忌口"
            summary={friendTaboos.length > 0 ? `${friendTaboos.length} 条` : '未设置'}
            onClick={() => openSheet('taboo')}
          />
          <SettingsRow
            title="买菜分区"
            summary={`${aisleCategories.length} 个`}
            onClick={() => openSheet('aisle')}
          />
          <SettingsRow
            title="常备调料"
            summary={`${pantryStaples.length} 样`}
            onClick={() => openSheet('pantry')}
          />
          <SettingsRow
            title="备份与导出"
            summary={`${recipes.length} 道菜`}
            onClick={() => openSheet('backup')}
          />
        </SettingsGroup>

        <SettingsGroup label="账号与安全">
          <SettingsRow title="修改密码" onClick={() => openSheet('password')} />
          <SettingsRow
            title="系统账号"
            summary={`${users.length || 1} 个`}
            onClick={() => openSheet('users')}
          />
          <SettingsRow
            title="访问令牌"
            summary={apiTokens.length > 0 ? `${apiTokens.length} 个` : '无'}
            onClick={() => openSheet('tokens')}
          />
        </SettingsGroup>

        <ClientUpdateSection />
      </div>

      <ModalDialog
        open={sheet !== null}
        title={sheet ? SHEET_TITLES[sheet] : ''}
        onClose={() => setSheet(null)}
        autoFocusBody={sheet !== null && TYPE_FIRST_SHEETS.has(sheet)}
      >
        {sheet && renderSheetBody(sheet)}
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
  const [open, setOpen] = useState(false)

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
    <>
      <SettingsGroup label="关于">
        <SettingsRow
          title={isNative ? '客户端版本' : '版本与安装'}
          summary={
            <>
              {downloading && progress && progress.percent >= 0 ? (
                <span className="text-rim font-semibold">下载中 {progress.percent}%</span>
              ) : hasUpdate && remote ? (
                <span className="px-2 py-0.5 rounded-full bg-glaze-tint text-glaze font-semibold">
                  有新版 v{remote.version}
                </span>
              ) : (
                <span>v{installed.versionName}</span>
              )}
            </>
          }
          onClick={() => setOpen(true)}
        />
      </SettingsGroup>

      <ModalDialog
        open={open}
        title={isNative ? '客户端版本' : '版本与安装'}
        onClose={() => setOpen(false)}
        autoFocusBody={false}
      >
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3 tabular-nums">
            <div className="flex items-center gap-2 flex-wrap min-w-0">
              <span className="text-base font-bold text-ink">
                v{installed.versionName}
                {isNative ? ` (Build ${installed.versionCode})` : ''}
              </span>
              {remote && !hasUpdate && (
                <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-surface-subtle text-ink-muted">
                  已是最新
                </span>
              )}
            </div>
            <button
              type="button"
              disabled={checking || downloading}
              onClick={() => void checkUpdates(true)}
              className="btn btn-sm btn-quiet shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{checking ? '检查中…' : '检查更新'}</span>
            </button>
          </div>

          {remote && hasUpdate && (
            <div className="rounded-lg border px-3 py-2.5 flex flex-col gap-1 bg-glaze-tint/60 border-glaze/40">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                <strong className="font-bold text-glaze">
                  新版 v{remote.version}
                  {remote.sizeBytes ? ` (${formatBytes(remote.sizeBytes)})` : ''}
                </strong>
                {remote.publishedAt && (
                  <span className="text-ink-muted">{remote.publishedAt.slice(0, 10)}</span>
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
                    <span>正在下载…</span>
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
                <div className="rounded-lg bg-amber-tint p-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-ink">
                    开启「允许安装此来源应用」后继续安装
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

              <button
                type="button"
                disabled={downloading}
                onClick={() => void handleNativeDownload()}
                className={hasUpdate ? 'btn btn-primary w-full' : 'btn btn-quiet w-full'}
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>
                  {downloading
                    ? '正在下载…'
                    : hasUpdate
                      ? `下载并更新 v${remote?.version}`
                      : '重新下载安装包'}
                </span>
              </button>

              <div className="flex items-center justify-center gap-4">
                <button
                  type="button"
                  disabled={downloading || browserTicketLoading}
                  onClick={() => void handleAuthenticatedBrowserDownload()}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-ink-muted hover:text-rim cursor-pointer min-h-9 disabled:opacity-50"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  {browserTicketLoading ? '获取凭证…' : '浏览器下载'}
                </button>
                <button
                  type="button"
                  onClick={() => void openExternalDownload(remote?.githubPageUrl || fallbackGithubUrl)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-ink-muted hover:text-rim cursor-pointer min-h-9"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  GitHub Release
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <ul className="list-none m-0 p-0 flex flex-col gap-1.5 text-sm text-ink leading-relaxed">
                <li>
                  <b className="font-semibold">iPhone：</b>Safari 打开 → 分享 → 添加到主屏幕
                </li>
                <li>
                  <b className="font-semibold">Android：</b>下载安装 APK
                </li>
              </ul>
              <button
                type="button"
                disabled={browserTicketLoading}
                onClick={() => void handleAuthenticatedBrowserDownload()}
                className="btn btn-primary w-full"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>
                  {browserTicketLoading
                    ? '正在验证…'
                    : `下载 Android 客户端 (v${remote?.version || APP_VERSION})`}
                </span>
              </button>
              <a
                href={remote?.githubPageUrl || fallbackGithubUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="self-center inline-flex items-center gap-1 text-xs font-semibold text-ink-muted hover:text-rim no-underline min-h-9"
              >
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                GitHub Release
              </a>
            </div>
          )}
        </div>
      </ModalDialog>
    </>
  )
}

function SettingsGroup({ label, children }: { label: string; children: ReactNode }) {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} className="mb-5">
      <h2 id={headingId} className="text-xs font-bold text-ink-muted m-0 mb-2 px-1">
        {label}
      </h2>
      <div className="panel overflow-hidden divide-y divide-line">{children}</div>
    </section>
  )
}

function SettingsRow({
  title,
  summary,
  onClick,
}: {
  title: string
  summary?: ReactNode
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={onClick}
      className="w-full min-h-[3.25rem] px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-surface-subtle/60 active:bg-surface-subtle transition-colors"
    >
      <span className="text-[0.9375rem] font-bold text-ink">{title}</span>
      <span className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted tabular-nums shrink-0">
        {summary}
        <ChevronRight className="w-4 h-4 text-ink-muted/70" aria-hidden="true" />
      </span>
    </button>
  )
}

function SheetAction({
  icon,
  label,
  onClick,
}: {
  icon: ReactNode
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full min-h-12 px-3 flex items-center gap-3 rounded-lg text-left text-[0.9375rem] font-semibold text-ink cursor-pointer hover:bg-surface-subtle transition-colors"
    >
      <span className="text-rim shrink-0" aria-hidden="true">{icon}</span>
      {label}
    </button>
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
      className={`inline-flex items-center gap-0.5 h-9 rounded-full bg-surface-subtle border border-line text-sm font-medium text-ink ${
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
