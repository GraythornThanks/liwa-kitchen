import type { Recipe } from '@/types/domain'

export interface ParsedTabooRule {
  raw: string
  person: string
  reason: string
  keywords: string[]
  matchAquaticCategory: boolean
}

export interface TabooConflict {
  ruleText: string
  person: string
  reason: string
  matchedItems: string[]
}

const EXPANSION_MAP: Array<{
  triggers: string[]
  keywords: string[]
  matchAquatic?: boolean
}> = [
  {
    triggers: ['海鲜', '水产', '鱼虾', '河鲜'],
    keywords: ['鱼', '虾', '蟹', '贝', '蛤', '蚝', '鱿', '鲍', '海鲜', '紫菜', '海带'],
    matchAquatic: true,
  },
  {
    triggers: ['香菜', '芫荽'],
    keywords: ['香菜', '芫荽'],
  },
  {
    triggers: ['辣', '辣椒', '辛辣'],
    keywords: [
      '辣椒',
      '青椒',
      '小米辣',
      '干辣椒',
      '线椒',
      '泡椒',
      '剁椒',
      '豆瓣酱',
      '辣酱',
      '辣椒面',
      '辣椒油',
      '酸辣',
      '麻辣',
      '香辣',
    ],
  },
  {
    triggers: ['葱'],
    keywords: ['小葱', '大葱', '葱花', '葱段', '香葱', '洋葱', '葱'],
  },
  {
    triggers: ['蒜', '大蒜'],
    keywords: ['大蒜', '蒜子', '蒜末', '蒜蓉', '蒜瓣', '蒜苗', '蒜'],
  },
  {
    triggers: ['姜', '生姜'],
    keywords: ['生姜', '姜片', '姜丝', '姜末', '老姜', '姜'],
  },
  {
    triggers: ['牛肉', '牛'],
    keywords: ['牛肉', '牛腩', '肥牛', '牛腱', '牛里脊'],
  },
  {
    triggers: ['羊肉', '羊'],
    keywords: ['羊肉', '羊排', '肥羊', '羊腩'],
  },
  {
    triggers: ['猪肉', '猪'],
    keywords: ['猪肉', '五花肉', '梅花肉', '排骨', '里脊', '叉烧'],
  },
  {
    triggers: ['花生', '坚果'],
    keywords: ['花生', '腰果', '核桃', '白芝麻', '黑芝麻'],
  },
]

export function parseTabooRule(rawRule: string): ParsedTabooRule | null {
  const trimmed = rawRule.trim()
  if (!trimmed) return null

  const sepMatch = trimmed.match(/^([^：::\s]{1,10})\s*[：:]\s*(.+)$/)
  const person = sepMatch ? sepMatch[1].trim() : '好友'
  const reason = sepMatch ? sepMatch[2].trim() : trimmed

  const cleanedCore = reason
    .replace(/^(不吃|不能吃|忌口|忌|少放|不要|免|拒绝)/g, '')
    .replace(/(过敏|不耐受|忌口)$/g, '')
    .trim()

  const kwSet = new Set<string>()
  let matchAquaticCategory = false

  for (const group of EXPANSION_MAP) {
    if (group.triggers.some(t => reason.includes(t) || cleanedCore === t)) {
      for (const k of group.keywords) kwSet.add(k)
      if (group.matchAquatic) matchAquaticCategory = true
    }
  }

  if (cleanedCore.length >= 1) {
    // 支持用顿号、斜杠或空格分隔的复合忌口（如「不吃葱蒜」「免香菜/折耳根」）
    const parts = cleanedCore
      .split(/[、/，,\s和与]+/)
      .map(s => s.trim())
      .filter(Boolean)
    for (const p of parts) {
      kwSet.add(p)
      for (const group of EXPANSION_MAP) {
        if (group.triggers.includes(p)) {
          for (const k of group.keywords) kwSet.add(k)
          if (group.matchAquatic) matchAquaticCategory = true
        }
      }
    }
  }

  return {
    raw: trimmed,
    person,
    reason,
    keywords: Array.from(kwSet),
    matchAquaticCategory,
  }
}

export function detectRecipeTabooConflicts(
  recipe: Recipe,
  tabooRules: string[],
): TabooConflict[] {
  if (!tabooRules || tabooRules.length === 0) return []

  const conflicts: TabooConflict[] = []

  for (const rawRule of tabooRules) {
    const parsed = parseTabooRule(rawRule)
    if (!parsed) continue

    const hits = new Set<string>()

    // 1. 检查归一化食材与水产分区
    for (const ing of recipe.ingredients) {
      if (parsed.matchAquaticCategory && ing.category === '水产区') {
        hits.add(ing.standardName)
      }
      for (const kw of parsed.keywords) {
        if (ing.standardName.includes(kw) || ing.rawName.includes(kw)) {
          // 海鲜过敏规则下排除常见“蚝油”误报，除非专门写了蚝油/生蚝
          if (
            parsed.matchAquaticCategory
            && (ing.standardName === '蚝油' || ing.rawName.includes('蚝油'))
            && !parsed.reason.includes('蚝')
          ) {
            continue
          }
          hits.add(ing.standardName)
        }
      }
    }

    // 2. 检查分批材料原文与菜名/标签（兜底未进词典的自由输入食材，如折耳根、香菜等）
    const textPool: string[] = [
      recipe.title,
      ...recipe.tags,
      ...(recipe.ingredientBowls?.flatMap(b => b.items) || []),
    ]

    for (const text of textPool) {
      for (const kw of parsed.keywords) {
        if (kw.length >= 1 && text.includes(kw)) {
          if (
            parsed.matchAquaticCategory
            && text.includes('蚝油')
            && !parsed.reason.includes('蚝')
          ) {
            continue
          }
          hits.add(kw)
        }
      }
    }

    if (hits.size > 0) {
      // 去重收敛：若既有「鲫鱼」又有泛词「鱼」，优先保留更具体的食材名
      const arr = Array.from(hits)
      const concise = arr.filter(
        item => !arr.some(other => other !== item && other.includes(item)),
      )
      conflicts.push({
        ruleText: parsed.raw,
        person: parsed.person,
        reason: parsed.reason,
        matchedItems: concise.slice(0, 3),
      })
    }
  }

  return conflicts
}
