import { useMemo, useState, type ReactNode } from 'react'
import { Copy, Download, Plus, RefreshCw, Upload, X } from 'lucide-react'
import { deviceAdapter } from '@/adapters/device'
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

export default function ManagePage() {
  const role = useAuthStore(s => s.role)
  const ownerClaimCode = useAuthStore(s => s.ownerClaimCode)
  const inviteToken = useAuthStore(s => s.inviteToken)
  const friendTaboos = useAuthStore(s => s.friendTaboos)
  const claimOwner = useAuthStore(s => s.claimOwner)
  const updateOwnerPasscode = useAuthStore(s => s.updateOwnerPasscode)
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
  const refreshFromCloud = useKitchenStore(s => s.refreshFromCloud)
  const addPantryStaple = useKitchenStore(s => s.addPantryStaple)
  const removePantryStaple = useKitchenStore(s => s.removePantryStaple)
  const resetDefaultPantryStaples = useKitchenStore(s => s.resetDefaultPantryStaples)
  const addAisleCategory = useKitchenStore(s => s.addAisleCategory)
  const removeAisleCategory = useKitchenStore(s => s.removeAisleCategory)
  const setIngredientZone = useKitchenStore(s => s.setIngredientZone)
  const removeIngredientZone = useKitchenStore(s => s.removeIngredientZone)

  const [loginCode, setLoginCode] = useState('')
  const [newPasscode, setNewPasscode] = useState('')
  const [tabooPerson, setTabooPerson] = useState('')
  const [tabooContent, setTabooContent] = useState('')
  const [newStaple, setNewStaple] = useState('')
  const [newAisle, setNewAisle] = useState('')
  const [zoneIngName, setZoneIngName] = useState('')
  const [zoneTarget, setZoneTarget] = useState(aisleCategories[0] || '蔬果区')

  const [importOpen, setImportOpen] = useState(false)
  const [importJsonText, setImportJsonText] = useState('')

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

  const handleBindOwner = async () => {
    const res = await claimOwner(loginCode)
    if (!res.ok) {
      toast(res.message || '口令不正确', 'error')
      return
    }
    setLoginCode('')
    await refreshFromCloud()
    toast('已绑定主理人身份并同步云端数据', 'success')
  }

  const handleUpdatePasscode = async () => {
    const res = await updateOwnerPasscode(newPasscode)
    if (!res.ok) {
      toast(res.message || '修改失败', 'error')
      return
    }
    setNewPasscode('')
    toast('主理人登录口令已更新', 'success')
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
          {role === 'owner' ? (
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-glaze">
              <span className="w-2 h-2 rounded-full bg-glaze" aria-hidden="true" />
              主理人已登录
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-muted">
              <span className="w-2 h-2 rounded-full bg-ink-muted/50" aria-hidden="true" />
              访客
            </span>
          )}
        </header>

        {/* Owner passcode */}
        <SettingsSection
          id="owner"
          title="主理人口令"
          hint={
            role === 'owner'
              ? '在其他手机或电脑上输入这个口令，就能看到同一份菜谱和饭局。'
              : '输入口令后，这台设备会同步主理人的菜谱和饭局。'
          }
          first
        >
          {role !== 'owner' ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void handleBindOwner()
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <input
                type="password"
                value={loginCode}
                onChange={e => setLoginCode(e.target.value)}
                placeholder="主理人口令"
                aria-label="主理人口令"
                className="field flex-1 min-w-0"
              />
              <button type="submit" className="btn btn-primary shrink-0">
                登录并同步
              </button>
            </form>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-line">
                <div className="min-w-0">
                  <div className="text-sm text-ink-muted">当前口令</div>
                  <code className="font-mono text-lg font-bold text-rim">{ownerClaimCode || '已设置'}</code>
                </div>
                {ownerClaimCode && (
                  <button
                    type="button"
                    onClick={async () => {
                      await deviceAdapter.copyText(ownerClaimCode)
                      toast('登录口令已复制', 'success')
                    }}
                    className="btn btn-sm btn-quiet shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    复制口令
                  </button>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void handleUpdatePasscode()
                }}
                className="flex flex-col gap-2"
              >
                <label htmlFor="new-passcode" className="text-sm font-semibold text-ink">
                  换一个口令
                </label>
                <div className="flex gap-2">
                  <input
                    id="new-passcode"
                    type="text"
                    value={newPasscode}
                    onChange={e => setNewPasscode(e.target.value)}
                    placeholder="至少 4 位"
                    className="field flex-1 min-w-0"
                  />
                  <button type="submit" className="btn btn-quiet shrink-0">
                    保存
                  </button>
                </div>
              </form>
            </div>
          )}
        </SettingsSection>

        {/* Friend invite link */}
        {role === 'owner' && (
          <SettingsSection
            id="invite"
            title="好友点菜链接"
            hint="发到群里，朋友打开就能给当前饭局点菜，不用登录。"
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
        )}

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

        {/* Install */}
        <SettingsSection id="install" title="装到手机上" hint="像普通 App 一样从桌面打开。">
          <ul className="list-none m-0 p-0 flex flex-col gap-2.5 text-[0.9375rem] text-ink leading-relaxed">
            <li>
              <b className="font-semibold">iPhone：</b>用 Safari 打开，点「分享」，再点「添加到主屏幕」。
            </li>
            <li>
              <b className="font-semibold">Android：</b>在浏览器菜单里点「安装应用」，或者直接装 APK。APK 版能在后台响倒计时提醒，做菜时屏幕不会熄灭。
            </li>
          </ul>
        </SettingsSection>

        <p className="text-xs text-ink-muted text-center mt-10 mb-0">李娃厨房 1.0.0</p>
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
