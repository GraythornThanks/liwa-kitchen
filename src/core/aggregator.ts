import type { FridgeItem, Recipe, ShoppingItem } from '@/types/domain'
import { formatScaledNumber, scaleIngredients, scaleIngredientsByMultiplier } from './scaler'

function formatFridgeHint(f: FridgeItem): string {
  if (f.note?.trim()) {
    return `冰箱已有 ${f.note.trim()}`
  }
  if (f.quantity !== undefined && f.quantity > 0) {
    return `冰箱已有 ${f.quantity}${f.unit || ''}`
  }
  return f.zone ? `冰箱${f.zone}已有` : '冰箱已有'
}

export interface SelectedRecipePlan {
  recipe: Recipe
  /** 中式合餐制：本道菜做几份（默认 1 份即原配方用量，2 份即双倍用量） */
  portions?: number
  /** 兼容按人数等比换算的调用方式 */
  servings?: number
}

export function aggregateShoppingList(
  plans: SelectedRecipePlan[],
  pantryStaples: string[],
  fridgeItems: FridgeItem[] = [],
): ShoppingItem[] {
  const stapleSet = new Set(pantryStaples)
  const fridgeMap = new Map<string, FridgeItem>()
  for (const f of fridgeItems) {
    fridgeMap.set(f.standardName, f)
  }

  interface Bucket {
    standardName: string
    category: ShoppingItem['category']
    unitAmounts: Map<string, number>
    fuzzyNotes: Set<string>
    sources: Set<string>
    isStaple: boolean
  }

  const buckets = new Map<string, Bucket>()

  for (const { recipe, portions, servings } of plans) {
    const dishPortions = portions !== undefined && portions > 0 ? portions : undefined
    const scaledList =
      dishPortions !== undefined
        ? scaleIngredientsByMultiplier(recipe.ingredients, dishPortions)
        : scaleIngredients(recipe.ingredients, recipe.baseServings, servings)
    const sourceLabel =
      dishPortions && dishPortions > 1 ? `${recipe.title}×${dishPortions}` : recipe.title

    for (const ing of scaledList) {
      const key = ing.standardName
      let bucket = buckets.get(key)
      if (!bucket) {
        bucket = {
          standardName: key,
          category: ing.category,
          unitAmounts: new Map(),
          fuzzyNotes: new Set(),
          sources: new Set(),
          isStaple: stapleSet.has(key),
        }
        buckets.set(key, bucket)
      }

      bucket.sources.add(sourceLabel)
      if (ing.scaledAmount !== null) {
        const prev = bucket.unitAmounts.get(ing.unit) || 0
        bucket.unitAmounts.set(ing.unit, formatScaledNumber(prev + ing.scaledAmount))
      } else {
        bucket.fuzzyNotes.add(ing.displayText)
      }
    }
  }

  const result: ShoppingItem[] = []
  for (const bucket of buckets.values()) {
    const amountParts: string[] = []
    let primaryAmount: number | null = null
    let primaryUnit = ''

    for (const [unit, sum] of bucket.unitAmounts.entries()) {
      amountParts.push(`${sum}${unit}`)
      if (primaryAmount === null && bucket.unitAmounts.size === 1) {
        primaryAmount = sum
        primaryUnit = unit
      }
    }
    if (amountParts.length === 0 && bucket.fuzzyNotes.size > 0) {
      amountParts.push(...bucket.fuzzyNotes)
    }

    const fridgeHit = fridgeMap.get(bucket.standardName)
    result.push({
      id: `shop-${bucket.standardName}`,
      standardName: bucket.standardName,
      category: bucket.category,
      totalAmount: primaryAmount,
      unit: primaryUnit,
      displayAmount: amountParts.join(' + ') || '适量',
      sources: Array.from(bucket.sources),
      isStaple: bucket.isStaple,
      inFridgeHint: fridgeHit ? formatFridgeHint(fridgeHit) : undefined,
      checked: false,
    })
  }

  return result.sort((a, b) => Number(a.isStaple) - Number(b.isStaple))
}
