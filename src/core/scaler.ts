import type { RecipeIngredient } from '@/types/domain'

export interface ScaledIngredient extends RecipeIngredient {
  scaledAmount: number | null
  displayText: string
}

export function formatScaledNumber(val: number): number {
  if (val >= 10) {
    return Math.round(val)
  }
  return Math.round(val * 10) / 10
}

export function scaleIngredientsByMultiplier(
  ingredients: RecipeIngredient[],
  multiplier = 1,
): ScaledIngredient[] {
  const safeMultiplier = multiplier > 0 ? multiplier : 1

  return ingredients.map((item) => {
    if (item.amount === null || Number.isNaN(item.amount)) {
      return {
        ...item,
        scaledAmount: null,
        displayText: item.amountText || item.unit || '适量',
      }
    }

    const scaled = formatScaledNumber(item.amount * safeMultiplier)
    return {
      ...item,
      scaledAmount: scaled,
      displayText: `${scaled}${item.unit}`,
    }
  })
}

export function scaleIngredients(
  ingredients: RecipeIngredient[],
  baseServings = 2,
  targetServings = 2,
): ScaledIngredient[] {
  const safeBase = baseServings > 0 ? baseServings : 2
  const safeTarget = targetServings > 0 ? targetServings : safeBase
  return scaleIngredientsByMultiplier(ingredients, safeTarget / safeBase)
}
