import type { FridgeItem, Recipe } from '@/types/domain'

export interface RecipeMatchResult {
  recipe: Recipe
  status: 'ready' | 'almost' | 'missing_many'
  matchedMain: string[]
  missingMain: string[]
  usesExpiringSoon: boolean
}

export function matchRecipesByFridge(
  recipes: Recipe[],
  fridgeItems: FridgeItem[],
  pantryStaples: string[],
  nowIsoDate = new Date().toISOString().slice(0, 10),
): RecipeMatchResult[] {
  const isAvailable = (i: FridgeItem) => i.quantity === undefined || i.quantity > 0

  const availableSet = new Set<string>([
    ...pantryStaples,
    ...fridgeItems.filter(isAvailable).map(i => i.standardName),
  ])

  const expiringSoonSet = new Set<string>(
    fridgeItems
      .filter((item) => {
        if (!isAvailable(item)) return false
        if (item.urgent) return true
        if (!item.expireDate) return false
        const diffMs = new Date(item.expireDate).getTime() - new Date(nowIsoDate).getTime()
        const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24))
        return diffDays <= 2
      })
      .map(i => i.standardName),
  )

  const results: RecipeMatchResult[] = recipes.map((recipe) => {
    const mainList = recipe.ingredients.filter(
      ing => ing.role === 'main' && !pantryStaples.includes(ing.standardName),
    )

    const matchedMain: string[] = []
    const missingMain: string[] = []
    let usesExpiringSoon = false

    for (const ing of mainList) {
      if (availableSet.has(ing.standardName)) {
        matchedMain.push(ing.standardName)
        if (expiringSoonSet.has(ing.standardName)) {
          usesExpiringSoon = true
        }
      } else {
        missingMain.push(ing.standardName)
      }
    }

    let status: RecipeMatchResult['status'] = 'missing_many'
    if (missingMain.length === 0 && matchedMain.length > 0) {
      status = 'ready'
    } else if (missingMain.length <= 2 && matchedMain.length > 0) {
      status = 'almost'
    }

    return {
      recipe,
      status,
      matchedMain,
      missingMain,
      usesExpiringSoon,
    }
  })

  const rankWeight = { ready: 0, almost: 1, missing_many: 2 }
  return results
    .filter(r => r.status !== 'missing_many')
    .sort((a, b) => {
      if (rankWeight[a.status] !== rankWeight[b.status]) {
        return rankWeight[a.status] - rankWeight[b.status]
      }
      if (a.usesExpiringSoon !== b.usesExpiringSoon) {
        return a.usesExpiringSoon ? -1 : 1
      }
      return a.missingMain.length - b.missingMain.length
    })
}
