import { deriveIngredientsFromBowls, legacyIngredientsToBowls } from './parser'
import type { Recipe, StorageZone } from '@/types/domain'

export interface CookbookBackupBundle {
  version: number
  exportedAt: string
  recipes: Recipe[]
  tags?: string[]
  pantryStaples?: string[]
  quickMiscItems?: string[]
  quickFridgePicks?: Record<StorageZone, string[]>
  friendTaboos?: string[]
}

export function formatRecipesToMarkdown(recipes: Recipe[]): string {
  const today = new Date().toISOString().slice(0, 10)
  const header = [
    '# 私房食谱集',
    '',
    `> 导出日期：${today} · 共收录 ${recipes.length} 道拿手菜`,
    '',
  ]

  const sections = recipes.map((r) => {
    const lines: string[] = []
    const sigBadge = r.isSignature ? ' `招牌`' : ''
    const draftBadge = r.isDraft ? ' `暂存`' : ''
    lines.push(`## ${r.title}${sigBadge}${draftBadge}`)
    lines.push('')

    if (r.tags && r.tags.length > 0) {
      lines.push(`- **分类标签**：${r.tags.join(' · ')}`)
    }
    const noteText = r.note || r.pinnedTip
    if (noteText) {
      lines.push(`- **备注心得**：${noteText}`)
    }
    if ((r.tags && r.tags.length > 0) || noteText) {
      lines.push('')
    }

    const batches = r.ingredientBowls || []
    if (batches.length > 0) {
      lines.push('### 食材用料')
      for (let i = 0; i < batches.length; i += 1) {
        const b = batches[i]
        const label = b.name || `碗 ${i + 1}`
        if (b.items.length > 0) {
          lines.push(`- **${label}**：${b.items.join('、')}`)
        }
      }
      lines.push('')
    }

    if ( r.steps && r.steps.length > 0 ) {
      lines.push('### 烹饪步骤')
      r.steps.forEach((s, idx) => {
        const heatTag = s.heat ? `【${s.heat}】` : ''
        lines.push(`${idx + 1}. ${heatTag}${s.text}`)
      })
      lines.push('')
    }

    return lines.join('\n')
  })

  return [...header, sections.join('\n---\n\n')].join('\n').trim() + '\n'
}

export function buildFullBackupJson(input: {
  recipes: Recipe[]
  tags: string[]
  pantryStaples: string[]
  quickMiscItems?: string[]
  quickFridgePicks?: Record<StorageZone, string[]>
  friendTaboos: string[]
}): string {
  const bundle: CookbookBackupBundle = {
    version: 1,
    exportedAt: new Date().toISOString(),
    recipes: input.recipes,
    tags: input.tags,
    pantryStaples: input.pantryStaples,
    ...(input.quickMiscItems ? { quickMiscItems: input.quickMiscItems } : {}),
    ...(input.quickFridgePicks ? { quickFridgePicks: input.quickFridgePicks } : {}),
    friendTaboos: input.friendTaboos,
  }
  return JSON.stringify(bundle, null, 2)
}

export function parseBackupPayload(rawText: string): {
  ok: boolean
  message?: string
  recipes: Recipe[]
  tags?: string[]
  pantryStaples?: string[]
  quickMiscItems?: string[]
  quickFridgePicks?: Record<StorageZone, string[]>
  friendTaboos?: string[]
} {
  const trimmed = rawText.trim()
  if (!trimmed) {
    return { ok: false, message: '请先粘贴 JSON 备份内容', recipes: [] }
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(trimmed)
  } catch {
    return { ok: false, message: 'JSON 格式解析失败，请检查粘贴内容是否完整', recipes: [] }
  }

  const rawList: unknown[] = Array.isArray(parsed)
    ? parsed
    : (parsed && typeof parsed === 'object' && Array.isArray((parsed as CookbookBackupBundle).recipes)
        ? (parsed as CookbookBackupBundle).recipes
        : [])

  if (rawList.length === 0) {
    return { ok: false, message: '未在 JSON 中找到有效的菜谱数组', recipes: [] }
  }

  const validRecipes: Recipe[] = []
  const today = new Date().toISOString().slice(0, 10)

  for (let i = 0; i < rawList.length; i += 1) {
    const item = rawList[i] as Partial<Recipe> | null
    if (!item || typeof item !== 'object' || !String(item.title || '').trim()) {
      continue
    }

    const bowls =
      Array.isArray(item.ingredientBowls) && item.ingredientBowls.length > 0
        ? item.ingredientBowls.map((b, bIdx) => ({
            id: b.id || `imp-b-${i}-${bIdx}`,
            name: String(b.name || `碗 ${bIdx + 1}`),
            items: Array.isArray(b.items) ? b.items.map(x => String(x).trim()).filter(Boolean) : [],
          }))
        : legacyIngredientsToBowls(Array.isArray(item.ingredients) ? item.ingredients : [])

    const steps = Array.isArray(item.steps)
      ? item.steps
          .map((s, sIdx) => ({
            stepNo: sIdx + 1,
            text: String(s?.text || '').trim(),
            heat:
              typeof s?.heat === 'string' && s.heat.trim()
                ? s.heat.trim()
                : undefined,
            timerSeconds:
              typeof s?.timerSeconds === 'number' && s.timerSeconds > 0
                ? s.timerSeconds
                : undefined,
          }))
          .filter(s => Boolean(s.text))
      : []

    const isDraft = Boolean(item.isDraft) || steps.length === 0

    validRecipes.push({
      id: String(item.id || `imp-${Date.now()}-${i}`),
      title: String(item.title).trim(),
      coverImage: typeof item.coverImage === 'string' && item.coverImage ? item.coverImage : undefined,
      isPublicDemo: Boolean(item.isPublicDemo),
      isDraft: isDraft || undefined,
      isSignature: Boolean(item.isSignature),
      tags: Array.isArray(item.tags) ? item.tags.map(t => String(t).trim()).filter(Boolean) : [],
      ingredientBowls: bowls,
      ingredients: deriveIngredientsFromBowls(bowls),
      steps,
      note: item.note || item.pinnedTip || undefined,
      updatedAt: item.updatedAt || today,
    })
  }

  if (validRecipes.length === 0) {
    return { ok: false, message: 'JSON 中没有找到有效的菜谱记录', recipes: [] }
  }

  const bundleObj = (!Array.isArray(parsed) && parsed && typeof parsed === 'object')
    ? (parsed as CookbookBackupBundle)
    : undefined

  return {
    ok: true,
    recipes: validRecipes,
    tags: Array.isArray(bundleObj?.tags)
      ? bundleObj!.tags.map(t => String(t).trim()).filter(Boolean)
      : undefined,
    pantryStaples: Array.isArray(bundleObj?.pantryStaples)
      ? bundleObj!.pantryStaples.map(s => String(s).trim()).filter(Boolean)
      : undefined,
    quickMiscItems: Array.isArray(bundleObj?.quickMiscItems)
      ? bundleObj!.quickMiscItems.map(s => String(s).trim()).filter(Boolean)
      : undefined,
    quickFridgePicks:
      bundleObj?.quickFridgePicks
      && typeof bundleObj.quickFridgePicks === 'object'
      && !Array.isArray(bundleObj.quickFridgePicks)
        ? bundleObj.quickFridgePicks
        : undefined,
    friendTaboos: Array.isArray(bundleObj?.friendTaboos)
      ? bundleObj!.friendTaboos.map(t => String(t).trim()).filter(Boolean)
      : undefined,
  }
}
