import { useMemo, useState } from 'react'
import {
  Copy,
  Download,
  KeyRound,
  Link2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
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

  return (
    <AppShell>
      <div className="max-w-3xl mx-auto flex flex-col gap-4 pb-6">
        <header className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-ink m-0">厨房管理</h1>
            <p className="text-xs text-ink-muted mt-0.5 mb-0">
              黎哇厨房 v1.0.0 · React + Vite PWA &amp; Android APK
            </p>
          </div>
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-sage-tint text-sage text-xs font-bold">
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            {role === 'owner' ? '主理人已连接' : '访客模式'}
          </span>
        </header>

        {/* Owner auth & passcode */}
        <section className="bg-surface rounded-2xl p-4 sm:p-5 border border-border-warm flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-hearth" aria-hidden="true" />
            <h2 className="text-base font-bold text-ink m-0">主理人身份与多端同步</h2>
          </div>

          {role !== 'owner' ? (
            <div className="flex items-center gap-2">
              <input
                type="password"
                value={loginCode}
                onChange={e => setLoginCode(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleBindOwner()
                }}
                placeholder="输入主理人登录口令"
                className="flex-1 min-w-0 px-3.5 py-2 rounded-xl bg-surface-subtle border border-border-warm text-sm text-ink"
              />
              <button
                type="button"
                onClick={() => void handleBindOwner()}
                className="px-4 py-2 rounded-xl bg-hearth text-white text-sm font-semibold cursor-pointer shrink-0"
              >
                绑定设备
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-canvas border border-border-warm text-sm">
                <span>
                  当前主理人口令：
                  <code className="font-mono font-bold text-hearth ml-1">
                    {ownerClaimCode || '已绑定'}
                  </code>
                </span>
                {ownerClaimCode && (
                  <button
                    type="button"
                    onClick={async () => {
                      await deviceAdapter.copyText(ownerClaimCode)
                      toast('登录口令已复制', 'success')
                    }}
                    className="px-2.5 py-1 rounded-lg bg-surface border border-border-warm text-xs font-semibold text-ink inline-flex items-center gap-1 cursor-pointer min-h-0"
                  >
                    <Copy className="w-3 h-3" aria-hidden="true" />
                    <span>复制</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newPasscode}
                  onChange={e => setNewPasscode(e.target.value)}
                  placeholder="修改新口令（至少4位）"
                  className="flex-1 min-w-0 px-3.5 py-2 rounded-xl bg-surface-subtle border border-border-warm text-sm text-ink"
                />
                <button
                  type="button"
                  onClick={() => void handleUpdatePasscode()}
                  className="px-4 py-2 rounded-xl bg-surface-subtle border border-border-warm text-ink text-sm font-semibold hover:border-hearth cursor-pointer shrink-0"
                >
                  更新口令
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Friend invite link */}
        {role === 'owner' && (
          <section className="bg-surface rounded-2xl p-4 sm:p-5 border border-border-warm flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Link2 className="w-4 h-4 text-hearth" aria-hidden="true" />
                <h2 className="text-base font-bold text-ink m-0">好友点菜邀约口令</h2>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await rotateInviteToken()
                  toast('已重置好友邀约口令，旧链接立即失效', 'success')
                }}
                className="text-xs text-ink-muted hover:text-hearth inline-flex items-center gap-1 cursor-pointer min-h-0"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>重置口令</span>
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-canvas border border-border-warm text-xs">
              <code className="font-mono text-ink-muted break-all">{buildInviteUrl()}</code>
              <button
                type="button"
                onClick={async () => {
                  await deviceAdapter.copyText(buildInviteUrl())
                  toast('点菜链接已复制', 'success')
                }}
                className="px-3 py-1.5 rounded-lg bg-hearth text-white font-semibold shrink-0 cursor-pointer min-h-0"
              >
                复制链接
              </button>
            </div>
            {inviteToken && (
              <div className="text-xs text-ink-muted">
                当前口令：<code className="font-mono">{inviteToken}</code>
              </div>
            )}
          </section>
        )}

        {/* Friend taboos */}
        <section className="bg-surface rounded-2xl p-4 sm:p-5 border border-border-warm flex flex-col gap-3">
          <h2 className="text-base font-bold text-ink m-0">好友忌口档案</h2>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={tabooPerson}
              onChange={e => setTabooPerson(e.target.value)}
              placeholder="好友姓名（选填）"
              className="w-32 px-3 py-2 rounded-xl bg-surface-subtle border border-border-warm text-sm text-ink"
            />
            <input
              type="text"
              value={tabooContent}
              onChange={e => setTabooContent(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleAddTaboo()
              }}
              placeholder="忌口内容"
              className="flex-1 min-w-36 px-3 py-2 rounded-xl bg-surface-subtle border border-border-warm text-sm text-ink"
            />
            <button
              type="button"
              onClick={() => void handleAddTaboo()}
              className="px-3.5 h-10 rounded-xl bg-hearth text-white text-sm font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>添加</span>
            </button>
          </div>

          {groupedTaboos.length === 0 ? (
            <p className="text-xs text-ink-muted m-0">暂无忌口记录。</p>
          ) : (
            <div className="flex flex-col gap-2">
              {groupedTaboos.map(([person, rules]) => (
                <div
                  key={person}
                  className="p-3 rounded-xl bg-canvas border border-border-warm flex flex-wrap items-center gap-2"
                >
                  <span className="text-xs font-bold text-ink">{person}</span>
                  {rules.map(r => (
                    <span
                      key={r}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-tint text-amber-shelf text-xs font-medium"
                    >
                      <span>{r.replace(/^[^：:]+[：:]/, '')}</span>
                      <button
                        type="button"
                        onClick={() => void removeFriendTaboo(r)}
                        aria-label={`移除忌口 ${r}`}
                        className="cursor-pointer min-h-0"
                      >
                        <X className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </span>
                  ))}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Shopping aisles & custom ingredient zone bindings */}
        <section className="bg-surface rounded-2xl p-4 sm:p-5 border border-border-warm flex flex-col gap-3">
          <h2 className="text-base font-bold text-ink m-0">采购分区与食材归属</h2>
          <div className="flex flex-wrap gap-1.5">
            {aisleCategories.map(cat => (
              <span
                key={cat}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-surface-subtle border border-border-warm text-xs font-semibold text-ink"
              >
                <span>{cat}</span>
                {aisleCategories.length > 1 && (
                  <button
                    type="button"
                    onClick={() => void removeAisleCategory(cat)}
                    aria-label={`删除分区 ${cat}`}
                    className="text-ink-muted hover:text-red-600 cursor-pointer min-h-0"
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
              </span>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newAisle}
              onChange={e => setNewAisle(e.target.value)}
              placeholder="新增采购分区"
              className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-surface-subtle border border-border-warm text-sm text-ink"
            />
            <button
              type="button"
              onClick={() => {
                if (newAisle.trim()) {
                  void addAisleCategory(newAisle)
                  setNewAisle('')
                }
              }}
              className="px-3.5 h-10 rounded-xl bg-surface-subtle border border-border-warm text-sm font-semibold text-ink cursor-pointer"
            >
              添加分区
            </button>
          </div>

          {/* Bind specific ingredient to a zone */}
          <div className="pt-2 border-t border-border-warm flex flex-col gap-2">
            <div className="text-xs font-semibold text-ink-muted">指定食材归属分区</div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={zoneIngName}
                onChange={e => setZoneIngName(e.target.value)}
                placeholder="食材名"
                className="flex-1 min-w-28 px-3 py-2 rounded-xl bg-surface-subtle border border-border-warm text-sm text-ink"
              />
              <select
                value={zoneTarget}
                onChange={e => setZoneTarget(e.target.value)}
                aria-label="选择目标分区"
                className="px-3 py-2 rounded-xl bg-surface-subtle border border-border-warm text-sm text-ink"
              >
                {aisleCategories.map(c => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={async () => {
                  if (!zoneIngName.trim()) return
                  await setIngredientZone(zoneIngName, zoneTarget)
                  setZoneIngName('')
                  toast('已绑定食材归属分区', 'success')
                }}
                className="px-3.5 h-10 rounded-xl bg-hearth text-white text-sm font-semibold cursor-pointer"
              >
                绑定
              </button>
            </div>

            {Object.keys(ingredientZoneMap).length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-1">
                {Object.entries(ingredientZoneMap).map(([ing, zone]) => (
                  <span
                    key={ing}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-hearth-tint text-hearth text-xs font-medium"
                  >
                    <span>
                      {ing} → {zone}
                    </span>
                    <button
                      type="button"
                      onClick={() => void removeIngredientZone(ing)}
                      aria-label={`解除 ${ing} 分区绑定`}
                      className="cursor-pointer min-h-0"
                    >
                      <X className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Pantry staples */}
        <section className="bg-surface rounded-2xl p-4 sm:p-5 border border-border-warm flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-ink m-0 tabular-nums">
              家中常备调料（{pantryStaples.length}）
            </h2>
            <button
              type="button"
              onClick={() => void resetDefaultPantryStaples().then(() => toast('已恢复默认常备调料'))}
              className="text-xs text-ink-muted hover:text-hearth cursor-pointer min-h-0"
            >
              恢复默认
            </button>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newStaple}
              onChange={e => setNewStaple(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && newStaple.trim()) {
                  void addPantryStaple(newStaple)
                  setNewStaple('')
                }
              }}
              placeholder="新增常备调料"
              className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-surface-subtle border border-border-warm text-sm text-ink"
            />
            <button
              type="button"
              onClick={() => {
                if (newStaple.trim()) {
                  void addPantryStaple(newStaple)
                  setNewStaple('')
                }
              }}
              className="px-3.5 h-10 rounded-xl bg-surface-subtle border border-border-warm text-sm font-semibold text-ink cursor-pointer"
            >
              添加
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {pantryStaples.map(s => (
              <span
                key={s}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface-subtle text-xs text-ink"
              >
                <span>{s}</span>
                <button
                  type="button"
                  onClick={() => void removePantryStaple(s)}
                  aria-label={`移除常备 ${s}`}
                  className="text-ink-muted hover:text-red-600 cursor-pointer min-h-0"
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>
        </section>

        {/* Backup & Export */}
        <section className="bg-surface rounded-2xl p-4 sm:p-5 border border-border-warm flex flex-col gap-3">
          <h2 className="text-base font-bold text-ink m-0">数据备份与导出</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={handleExportJson}
              className="py-2.5 px-3 rounded-xl bg-surface-subtle border border-border-warm text-sm font-semibold text-ink flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4 text-hearth" aria-hidden="true" />
              <span>导出 JSON 备份</span>
            </button>
            <button
              type="button"
              onClick={handleExportMarkdown}
              className="py-2.5 px-3 rounded-xl bg-surface-subtle border border-border-warm text-sm font-semibold text-ink flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4 text-sage" aria-hidden="true" />
              <span>导出 Markdown</span>
            </button>
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="py-2.5 px-3 rounded-xl bg-hearth-tint text-hearth border border-hearth/25 text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>合并导入 JSON</span>
            </button>
          </div>
        </section>

        {/* PWA & Android info */}
        <section className="bg-surface rounded-2xl p-4 border border-border-warm flex items-start gap-3">
          <Smartphone className="w-5 h-5 text-hearth shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-xs text-ink-muted leading-relaxed">
            <strong className="text-ink">安装到桌面 / 手机：</strong>
            在 iPhone Safari 点击「分享 → 添加到主屏幕」，或在 Android 浏览器点击「安装应用」，也可以直接安装打包好的 Android APK（支持后台倒计时通知提醒与原生屏幕常亮）。
          </div>
        </section>
      </div>

      <ModalDialog
        open={importOpen}
        title="合并导入 JSON 备份"
        onClose={() => setImportOpen(false)}
        maxWidthClass="max-w-lg"
      >
        <div className="flex flex-col gap-3">
          <textarea
            value={importJsonText}
            onChange={e => setImportJsonText(e.target.value)}
            rows={8}
            placeholder="粘贴导出的 JSON 备份内容"
            className="w-full p-3 rounded-xl bg-surface-subtle border border-border-warm text-xs font-mono text-ink"
          />
          <button
            type="button"
            onClick={() => void handleMergeImport()}
            className="w-full py-2.5 rounded-xl bg-hearth text-white font-bold text-sm cursor-pointer"
          >
            解析并合并导入
          </button>
        </div>
      </ModalDialog>
    </AppShell>
  )
}
