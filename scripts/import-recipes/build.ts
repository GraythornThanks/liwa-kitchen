/**
 * 逐菜整理的私房菜 → 系统 JSON 备份包（厨房管理 → 备份与导出 → 合并导入）。
 *
 * 用法（项目根目录）：
 *   node scripts/import-recipes/run.mjs
 *
 * 全程复用系统真实管线做校验：用料行解析、ingredients 派生、步骤计时标签、
 * parseBackupPayload（即「合并导入」实际走的解析代码）。
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { INGREDIENT_DICT } from '@/core/dict/ingredients'
import { parseBackupPayload } from '@/core/exporter'
import { countPrepBowls, parseFreeIngredientLine } from '@/core/parser'
import { buildStepSegments } from '@/core/timerTokens'
import type { Recipe } from '@/types/domain'
import { NEW_TAGS, RECIPES } from './recipes'

/** 录入页「粘贴 JSON 备份」文本框已设为无上限 (-1)，此处设 500KB 安全阈值 */
const IMPORT_TEXTAREA_MAXLENGTH = 500000

/** 合并导入对新菜谱逐条 unshift，倒序输出后列表顺序才与笔记一致 */
const bundle = {
  version: 1,
  exportedAt: new Date().toISOString(),
  tags: NEW_TAGS,
  recipes: [...RECIPES].reverse(),
}

const errors: string[] = []
const warnings: string[] = []
const err = (msg: string) => errors.push(msg)
const warn = (msg: string) => warnings.push(msg)

// ---------- 1. 结构校验 ----------
const idSet = new Set<string>()
const titleSet = new Set<string>()
for (const r of RECIPES) {
  if (idSet.has(r.id)) err(`重复 id：${r.id}`)
  idSet.add(r.id)
  if (titleSet.has(r.title)) err(`重复菜名：${r.title}`)
  titleSet.add(r.title)
  if (r.isPublicDemo || r.id.startsWith('demo-')) err(`${r.title}：不能是示例菜`)

  if (!r.isDraft) {
    if (r.ingredientBowls.length === 0) err(`${r.title}：已完成菜谱至少需要一批用料`)
    if (r.steps.length === 0) err(`${r.title}：已完成菜谱至少需要一步做法`)
  }

  const ALLOWED_SPECIAL_BOWLS = new Set([
    '腌肉',
    '腌鱼',
    '腌虾',
    '腌蛙',
    '料汁',
    '粉浆',
    '香料',
    '调料',
  ])
  const bowlIds = new Set<string>()
  let expectedBowlNo = 0
  r.ingredientBowls.forEach((b, bIdx) => {
    if (bowlIds.has(b.id)) err(`${r.title}：批次 id 重复 ${b.id}`)
    bowlIds.add(b.id)
    if (!b.name.trim()) err(`${r.title}：批次名不能为空`)
    if (b.items.length === 0) err(`${r.title}：批次「${b.name}」没有用料`)

    if (b.name === '调料') {
      if (bIdx !== r.ingredientBowls.length - 1) {
        err(`${r.title}：「调料」必须放在最后一张卡片`)
      }
      for (const item of b.items) {
        if (/[\s\d]/.test(item)) {
          err(`${r.title}：「调料」卡片仅写名称不写用量，发现 "${item}"`)
        }
      }
    } else {
      expectedBowlNo += 1
      if (!ALLOWED_SPECIAL_BOWLS.has(b.name) && b.name !== `碗 ${expectedBowlNo}`) {
        err(`${r.title}：非法分碗名称 "${b.name}"（期望 碗 ${expectedBowlNo} 或特殊碗标签）`)
      }
    }

    for (const item of b.items) {
      if (!item || item !== item.trim()) err(`${r.title}：用料行首尾空白 "${item}"`)
      if (/^[\d（(]/.test(item)) err(`${r.title}：用料行必须以名称开头 "${item}"`)
      if (/(?:适量|少许)/.test(item)) err(`${r.title}：用料行不应含「适量/少许」 "${item}"`)
      if (item.length > 500) err(`${r.title}：用料行超过 500 字 "${item}"`)
    }
  })

  r.steps.forEach((s, idx) => {
    if (s.stepNo !== idx + 1) err(`${r.title}：步骤序号不连续`)
    if (!s.text.trim()) err(`${r.title}：步骤 ${s.stepNo} 为空`)
    if (s.text.length > 1000) err(`${r.title}：步骤 ${s.stepNo} 超过 1000 字`)
  })

  if ((r.note ?? '').length > 500) err(`${r.title}：备注超过 500 字`)
  for (const t of r.tags) {
    if (t.length > 16) err(`${r.title}：标签超过 16 字 "${t}"`)
    if (t === '全部' || t === '招牌') err(`${r.title}：标签不能用保留字 "${t}"`)
  }
}

// ---------- 2. 用料行解析审查（与导入时派生 ingredients 的逻辑完全一致） ----------
const fuzzyItems: string[] = []
const suspiciousUnits: string[] = []
const BAD_UNIT = new Set(['小', '分', '秒', '时', '分半', '长', '余', '瓶', '来'])
for (const r of RECIPES) {
  for (const b of r.ingredientBowls) {
    for (const item of b.items) {
      const parsed = parseFreeIngredientLine(item)
      if (!parsed) {
        err(`${r.title}：用料行无法解析 "${item}"`)
        continue
      }
      if (/^[\d（(]/.test(parsed.standardName)) {
        err(`${r.title}：食材名异常 "${item}" → "${parsed.standardName}"`)
      }
      if (parsed.amount !== null && BAD_UNIT.has(parsed.unit)) {
        suspiciousUnits.push(`${r.title} › ${item}  (amount=${parsed.amount} unit=${parsed.unit})`)
      }
      // 分数（1/3勺）与区间（5-6片）本来就是按原文显示的模糊用量，属于预期
      const expectedFuzzy = /^\S+\s+\d+(?:\/\d|\-\d)/.test(item)
      if (parsed.amount === null && /\d/.test(item) && !expectedFuzzy) {
        fuzzyItems.push(`${r.title} › ${item}  → ${parsed.standardName}｜${parsed.amountText}`)
      }
    }
  }
}

// ---------- 3. 用料是否在步骤中被提到（防漏写） ----------
const MENTION_ALIAS: Record<string, string[]> = {
  食盐: ['盐'],
  猪肉: ['肉'],
  猪肉末: ['肉末'],
  牛肉末: ['肉末'],
  白胡椒粉: ['胡椒'],
  小苏打: ['苏打'],
  生姜: ['姜'],
  大蒜: ['蒜'],
  小葱: ['葱'],
  大葱: ['葱'],
  白糖: ['糖'],
  淀粉: ['粉'],
  食用油: ['油'],
  陈醋: ['醋'],
  香醋: ['醋'],
  白醋: ['醋'],
}
const unmentioned: string[] = []
for (const r of RECIPES) {
  if (r.steps.length === 0) continue
  const text = r.steps.map(s => s.text).join('\n')
  for (const b of r.ingredientBowls) {
    // 步骤里整批提到（如「下入香料」「倒入酱料」）即视为该批全部用到
    const bowlMentioned = text.includes(b.name)
    for (const item of b.items) {
      const name = parseFreeIngredientLine(item)?.standardName ?? item
      const keys = [
        ...name.split(/[或和与及/]/).filter(Boolean),
        name.slice(-2),
        ...(MENTION_ALIAS[name] ?? []),
      ]
      if (!bowlMentioned && !keys.some(k => k.length >= 1 && text.includes(k))) {
        unmentioned.push(`${r.title} › ${b.name} › ${item}`)
      }
    }
  }
}

// ---------- 4. 步骤计时标签审查 ----------
const timerLines: string[] = []
const TIMER_SUSPECT = /十分|一分为/
for (const r of RECIPES) {
  if (r.steps.length === 0) continue
  for (const s of r.steps) {
    const chips = buildStepSegments(s).filter(seg => seg.type === 'timer')
    if (TIMER_SUSPECT.test(s.text)) err(`${r.title} 步骤 ${s.stepNo}：正文含易误判时间的措辞 "${s.text}"`)
    if (chips.length === 0 && !s.timerSeconds) continue
    const labels = chips.map(c => (c.type === 'timer' ? `${c.label}=${c.seconds}` : '')).join(' | ')
    timerLines.push(`${r.title} › 步骤 ${s.stepNo}  卡片计时=${s.timerSeconds ?? '-'}  标签=[${labels}]`)
  }
}

// ---------- 5. 食材词典覆盖度 ----------
const dictKeys = new Set<string>()
for (const entry of INGREDIENT_DICT) {
  dictKeys.add(entry.standardName)
  for (const a of entry.aliases) dictKeys.add(a)
}
const unknown = new Map<string, { count: number, category: string, role: string }>()
for (const r of RECIPES) {
  for (const ing of r.ingredients) {
    if (dictKeys.has(ing.standardName)) continue
    const prev = unknown.get(ing.standardName)
    unknown.set(ing.standardName, {
      count: (prev?.count ?? 0) + 1,
      category: prev?.category ?? ing.category,
      role: prev?.role ?? ing.role,
    })
  }
}

// ---------- 6. 打包 + 走真实导入解析回环 ----------
const json = JSON.stringify(bundle)
if (json.length > IMPORT_TEXTAREA_MAXLENGTH) {
  err(`导入包 ${json.length} 字符，超过录入页上限 ${IMPORT_TEXTAREA_MAXLENGTH}`)
}
const imported = parseBackupPayload(json)
if (!imported.ok) {
  err(`parseBackupPayload 失败：${imported.message}`)
} else {
  if (imported.recipes.length !== RECIPES.length) {
    err(`回环数量不一致：${imported.recipes.length} vs ${RECIPES.length}`)
  }
  const byTitle = new Map(imported.recipes.map(r => [r.title, r]))
  for (const src of RECIPES) {
    const got = byTitle.get(src.title)
    if (!got) {
      err(`回环丢失：${src.title}`)
      continue
    }
    if (Boolean(got.isDraft) !== Boolean(src.isDraft)) err(`回环草稿标记不一致：${src.title}`)
    if (got.isSignature !== src.isSignature) err(`回环招牌标记不一致：${src.title}`)
    if (got.tags.join() !== src.tags.join()) err(`回环标签不一致：${src.title}`)
    if (got.ingredientBowls.flatMap(b => b.items).join('\n') !== src.ingredientBowls.flatMap(b => b.items).join('\n')) {
      err(`回环用料不一致：${src.title}`)
    }
    if (got.steps.map(s => `${s.stepNo}|${s.text}|${s.heat ?? ''}|${s.timerSeconds ?? ''}`).join('\n') !== src.steps.map(s => `${s.stepNo}|${s.text}|${s.heat ?? ''}|${s.timerSeconds ?? ''}`).join('\n')) {
      err(`回环步骤不一致：${src.title}`)
    }
    if (JSON.stringify(got.ingredients) !== JSON.stringify(src.ingredients)) err(`回环 ingredients 派生不一致：${src.title}`)
  }
}

// ---------- 7. 报告 ----------
const status = (r: Recipe) => (r.isDraft ? '草稿' : r.isSignature ? '招牌' : '完成')
const count = (pred: (r: Recipe) => boolean) => RECIPES.filter(pred).length
const bowlTotal = RECIPES.reduce((n, r) => n + countPrepBowls(r.ingredientBowls), 0)
const cardTotal = RECIPES.reduce((n, r) => n + r.ingredientBowls.length, 0)
const stepTotal = RECIPES.reduce((n, r) => n + r.steps.length, 0)
const timedSteps = RECIPES.reduce((n, r) => n + r.steps.filter(s => s.timerSeconds).length, 0)
const usedTags = new Set(RECIPES.flatMap(r => r.tags))

console.log('== 概览 ==')
console.log(`菜谱 ${RECIPES.length} 道：招牌 ${count(r => !r.isDraft && r.isSignature)} / 完成 ${count(r => !r.isDraft && !r.isSignature)} / 草稿 ${count(r => Boolean(r.isDraft))}`)
console.log(`备菜总碗数 ${bowlTotal}（卡片总数 ${cardTotal}），步骤 ${stepTotal}（含卡片计时 ${timedSteps}）`)
console.log(`标签 ${usedTags.size} 个：${[...usedTags].join('、')}`)
console.log(`导入包：${json.length} 字符 / ${Buffer.byteLength(json, 'utf-8')} 字节（录入页上限 ${IMPORT_TEXTAREA_MAXLENGTH} 字符）`)

console.log('\n== 菜谱清单 ==')
for (const r of RECIPES) {
  console.log(`${r.isDraft ? '□' : r.isSignature ? '★' : '●'} ${r.title}  [${status(r)}] 备菜${countPrepBowls(r.ingredientBowls)}碗/${r.ingredientBowls.reduce((n, b) => n + b.items.length, 0)}项 步骤${r.steps.length}  ${r.tags.join(' ')}`)
}

console.log('\n== 用量为模糊文本（含数字但无法结构化，买菜清单按原文显示）==')
console.log(fuzzyItems.length ? fuzzyItems.join('\n') : '（无）')
console.log('\n== 用量单位可疑（时间/瓶盖等被当成单位）==')
console.log(suspiciousUnits.length ? suspiciousUnits.join('\n') : '（无）')
console.log('\n== 用料未在任何步骤中出现 ==')
console.log(unmentioned.length ? unmentioned.join('\n') : '（无）')

console.log('\n== 步骤计时（卡片计时 = 跟做页顶部默认倒计时；标签 = 正文里可点的时间短语）==')
console.log(timerLines.join('\n'))

console.log('\n== 食材词典未覆盖（归为默认分区、按主料参与冰箱匹配）==')
const totalLines = RECIPES.reduce((n, r) => n + r.ingredients.length, 0)
const unknownLines = [...unknown.values()].reduce((n, v) => n + v.count, 0)
console.log(`用料行 ${totalLines} 条，其中 ${unknownLines} 条（${Math.round((unknownLines / totalLines) * 100)}%）的食材名不在 INGREDIENT_DICT 中`)
const unknownList = [...unknown.entries()].sort((a, b) => b[1].count - a[1].count)
console.log(unknownList.length ? unknownList.map(([k, v]) => `${k}×${v.count}(${v.category}/${v.role})`).join('、') : '（无）')

if (warnings.length) {
  console.log('\n== 提醒 ==')
  console.log(warnings.join('\n'))
}
if (errors.length) {
  console.log('\n== 错误 ==')
  console.log(errors.join('\n'))
  process.exitCode = 1
} else {
  const outPath = process.argv[2] ?? resolve(process.cwd(), 'scripts/import-recipes/recipe-import-bundle.json')
  mkdirSync(dirname(outPath), { recursive: true })
  writeFileSync(outPath, json, 'utf-8')
  console.log(`\n已写入 ${outPath}`)
}
