import type { IngredientBowl, RecipeIngredient, RecipeStep, StepHeat } from '@/types/domain'
import { normalizeIngredient } from './dict/ingredients'

export interface ParsedRecipeDraft {
  title: string
  ingredientBowls: IngredientBowl[]
  ingredients: RecipeIngredient[]
  steps: RecipeStep[]
}

const UNIT_TOKEN = '(?:ml|ML|kg|KG|mg|g|G|L|l|毫升|千克|毫克|汤匙|茶匙|满调味勺|大调味勺|调味勺|调料勺|饭勺|汤勺|小勺|大勺|满勺|平勺|平铲|小泵|大泵|瓶盖|小块|大块|中块|大片|小片|长片|小把|大把|小段|长段|[个颗只根片瓣朵盒罐袋包块条把勺碗杯滴斤两克升份铲泵圈盖株]|[\u4e00-\u9fa5])'
const FREE_ING_WITH_NUM_RE = new RegExp(`^([^\\s\\d：:，,()（）]+)[\\s：:]*(\\d+(?:\\.\\d+)?)(?!\\s*[\\/-]\\d)\\s*(${UNIT_TOKEN})`)
const FREE_ING_SPLIT_RE = /^([^\s：:，,()（）]+)(?:[\s：:]+(.+))?$/
const LEADING_QTY_TEXT_RE = /^((?:\d+(?:[./-]\d+)?|[一二两三四五六七八九十半几少适多整]+)\s*(?:调味勺|调料勺|饭勺|汤勺|小勺|大勺|瓶盖|ml|ML|kg|KG|mg|g|G|L|l|[个颗只根片瓣朵盒罐袋包块条把勺碗杯滴斤两克升份铲泵圈盖许量])?)/
const STEP_PREFIX_RE = /^(?:第?\s*\d+\s*[步.、:：)\]]|[-•*])\s*/
const STEP_HEAT_BRACKET_RE = /^(?:【([大中小微猛文武]+火(?:转[大中小微猛文武]+火)?|关火)】|\[([大中小微猛文武]+火(?:转[大中小微猛文武]+火)?|关火)\])\s*/
const BATCH_HEADER_RE = /^(?:【(.+?)】[：:]?|((?:碗|材料)\s*\d+|[^\d\s：:，,]{1,10})[：:])$/
const TIMER_RE = /(\d+(?:\.\d+)?)\s*(小时|分钟|分(?!熟|之|成)|秒|min|s|h)(?![a-zA-Z])/i

export function extractStepHeat(text: string): StepHeat | undefined {
  const s = text.trim()
  if (!s) return undefined
  const bracketMatch = s.match(STEP_HEAT_BRACKET_RE)
  if (bracketMatch) {
    return (bracketMatch[1] || bracketMatch[2]).trim()
  }
  if (/大火[^。；\n]{0,12}转(?:最?小火|微火)/.test(s)) return '大火转小火'
  if (/大火[^。；\n]{0,12}转中火/.test(s)) return '大火转中火'
  if (/中火[^。；\n]{0,12}转(?:最?小火|微火)/.test(s)) return '中火转小火'
  if (/中小火/.test(s)) return '中小火'
  if (/(?:猛火|旺火|大火)/.test(s)) return '大火'
  if (/中火/.test(s)) return '中火'
  if (/(?:最小火|微火|文火|小火)/.test(s)) return '小火'
  if (/关火/.test(s)) return '关火'
  return undefined
}

export function extractTimerSeconds(text: string): number | undefined {
  const match = text.match(TIMER_RE)
  if (!match) return undefined
  const num = Number.parseFloat(match[1])
  const unit = match[2].toLowerCase()
  if (unit === '小时' || unit === 'h') return Math.round(num * 3600)
  if (unit === '分钟' || unit === '分' || unit === 'min') return Math.round(num * 60)
  return Math.round(num)
}

export function parseFreeIngredientLine(lineText: string): RecipeIngredient | null {
  const cleaned = lineText.trim()
  if (!cleaned) return null

  const numMatch = cleaned.match(FREE_ING_WITH_NUM_RE)
  if (numMatch) {
    const rawName = numMatch[1].trim()
    const amount = Number.parseFloat(numMatch[2])
    const unit = numMatch[3].trim()
    const norm = normalizeIngredient(rawName)
    return {
      rawName: cleaned,
      standardName: norm.standardName,
      category: norm.category,
      amount,
      unit,
      role: norm.isDefaultStaple ? 'seasoning' : 'main',
    }
  }

  const splitMatch = cleaned.match(FREE_ING_SPLIT_RE)
  const headName = splitMatch ? splitMatch[1].trim() : cleaned
  const rawRest = splitMatch?.[2]?.trim() || ''
  const qtyMatch = rawRest.match(LEADING_QTY_TEXT_RE)
  const restText = qtyMatch?.[1]?.trim() || '适量'
  const headNorm = normalizeIngredient(headName)

  return {
    rawName: cleaned,
    standardName: headNorm.standardName,
    category: headNorm.category,
    amount: null,
    unit: '',
    amountText: restText,
    role: headNorm.isDefaultStaple ? 'seasoning' : 'main',
  }
}

export function countPrepBowls(batches: IngredientBowl[]): number {
  return batches.filter(b => b.name.trim() !== '调料').length
}

export function deriveIngredientsFromBowls(batches: IngredientBowl[]): RecipeIngredient[] {
  const derived: RecipeIngredient[] = []
  const seenStandardNames = new Set<string>()
  for (const batch of batches) {
    const isSeasoningShelf = batch.name.trim() === '调料'
    for (const item of batch.items) {
      const parsed = parseFreeIngredientLine(item)
      if (!parsed) continue
      if (
        isSeasoningShelf
        && parsed.amount === null
        && (!parsed.amountText || parsed.amountText === '适量')
        && seenStandardNames.has(parsed.standardName)
      ) {
        continue
      }
      derived.push(parsed)
      seenStandardNames.add(parsed.standardName)
    }
  }
  return derived
}

export function legacyIngredientsToBowls(ingredients: RecipeIngredient[]): IngredientBowl[] {
  const items = ingredients.map((ing) => {
    if (ing.amount !== null && !Number.isNaN(ing.amount)) {
      return `${ing.rawName} ${ing.amount}${ing.unit}`
    }
    const suffix = ing.amountText || ing.unit || ''
    return suffix ? `${ing.rawName} ${suffix}` : ing.rawName
  })
  return [
    {
      id: 'batch-default-1',
      name: '碗 1',
      items: items.length > 0 ? items : [''],
    },
  ]
}

export function parseRecipeText(rawText: string): ParsedRecipeDraft {
  const lines = rawText
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean)

  let title = ''
  const batches: IngredientBowl[] = []
  let currentBatch: IngredientBowl | null = null
  const steps: RecipeStep[] = []
  let section: 'auto' | 'ingredients' | 'steps' = 'auto'

  const ensureBatch = (name = '') => {
    if (!currentBatch) {
      currentBatch = {
        id: `batch-${batches.length + 1}`,
        name: name || `碗 ${batches.length + 1}`,
        items: [],
      }
      batches.push(currentBatch)
    }
    return currentBatch
  }

  for (const line of lines) {
    if (/^(食材|用料|备菜|材料)[：:]?$/.test(line)) {
      section = 'ingredients'
      continue
    }
    if (/^(步骤|做法|制作步骤)[：:]?$/.test(line)) {
      section = 'steps'
      continue
    }

    if (section !== 'steps') {
      const headerMatch = line.match(BATCH_HEADER_RE)
      if (headerMatch && (title || !line.startsWith('#'))) {
        const batchTitle = (headerMatch[1] || headerMatch[2] || '').trim()
        if (batchTitle && !/^(步骤|做法|制作步骤)$/.test(batchTitle)) {
          section = 'ingredients'
          currentBatch = {
            id: `batch-${batches.length + 1}`,
            name: batchTitle,
            items: [],
          }
          batches.push(currentBatch)
          continue
        }
      }
    }

    if (
      !title
      && section === 'auto'
      && !STEP_PREFIX_RE.test(line)
      && !FREE_ING_WITH_NUM_RE.test(line)
    ) {
      title = line.replace(/^[#【\[]+|[】\]]+$/g, '').trim()
      continue
    }

    if (STEP_PREFIX_RE.test(line) || section === 'steps') {
      section = 'steps'
      const rawStep = line.replace(STEP_PREFIX_RE, '').trim()
      const detectedHeat = extractStepHeat(rawStep)
      const cleanedStep = rawStep.replace(STEP_HEAT_BRACKET_RE, '').trim()
      if (cleanedStep) {
        steps.push({
          stepNo: steps.length + 1,
          text: cleanedStep,
          heat: detectedHeat,
          timerSeconds: extractTimerSeconds(cleanedStep),
        })
      }
      continue
    }

    if (section === 'ingredients' || FREE_ING_WITH_NUM_RE.test(line) || line.length <= 24) {
      // 支持同一行用顿号分写多项材料（如：生抽 1勺、蚝油 1勺、柱侯酱 2勺）
      const parts =
        line.includes('、')
          ? line.split('、').map(s => s.trim()).filter(Boolean)
          : [line]
      ensureBatch().items.push(...parts)
      continue
    }

    const fallbackHeat = extractStepHeat(line)
    const cleanedFallback = line.replace(STEP_HEAT_BRACKET_RE, '').trim()
    if (cleanedFallback) {
      steps.push({
        stepNo: steps.length + 1,
        text: cleanedFallback,
        heat: fallbackHeat,
        timerSeconds: extractTimerSeconds(cleanedFallback),
      })
    }
  }

  const nonEmptyBatches = batches.filter(b => b.items.length > 0)
  return {
    title,
    ingredientBowls: nonEmptyBatches,
    ingredients: deriveIngredientsFromBowls(nonEmptyBatches),
    steps,
  }
}
