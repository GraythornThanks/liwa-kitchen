import { create } from 'zustand'
import { repository } from '@/adapters/repository'
import { normalizeIngredient } from '@/core/dict/ingredients'
import { INITIAL_RECIPE_TAGS } from '@/core/seed/demoRecipes'
import type { Recipe } from '@/types/domain'

export function matchesSelectedTags(recipeTags: string[], selectedTags: string[]): boolean {
  if (selectedTags.length === 0) return true
  return selectedTags.every(tag => recipeTags.includes(tag))
}

interface RecipeState {
  recipes: Recipe[]
  managedTags: string[]
  statusFilter: 'completed' | 'draft'
  keyword: string
  selectedFilterTags: string[]
  onlySignature: boolean
  loaded: boolean

  hydrateFromSnapshot: (recipes: Recipe[], tags: string[]) => void
  setStatusFilter: (status: 'completed' | 'draft') => void
  setKeyword: (kw: string) => void
  handleSignatureClick: () => void
  toggleSignatureCheck: () => void
  handleTagClick: (tag: string) => void
  toggleTagCheck: (tag: string) => void
  clearFilters: () => void

  getById: (id: string) => Recipe | undefined
  getAllIngredientTags: () => string[]
  getVisibleRecipes: () => Recipe[]
  getCompletedRecipes: () => Recipe[]
  getDraftRecipes: () => Recipe[]

  upsertRecipe: (recipe: Recipe) => Promise<void>
  markRecipeCompleted: (id: string) => Promise<boolean>
  removeRecipe: (id: string) => Promise<void>
  toggleSignature: (id: string) => Promise<void>
  addManagedTag: (tag: string) => Promise<boolean>
  renameManagedTag: (oldTag: string, nextTag: string) => Promise<boolean>
  removeManagedTag: (tag: string) => Promise<void>
  reorderManagedTags: (nextTags: string[]) => Promise<void>
  mergeImportedData: (
    incomingRecipes: Recipe[],
    incomingTags?: string[],
  ) => Promise<{ added: number; updated: number }>
  replaceAllRecipes: (nextRecipes: Recipe[], nextTags?: string[]) => Promise<void>
}

export const useRecipeStore = create<RecipeState>((set, get) => ({
  recipes: [],
  managedTags: [...INITIAL_RECIPE_TAGS],
  statusFilter: 'completed',
  keyword: '',
  selectedFilterTags: [],
  onlySignature: false,
  loaded: false,

  hydrateFromSnapshot: (recipes, tags) => {
    set({
      recipes,
      managedTags: tags.length > 0 ? tags : [...INITIAL_RECIPE_TAGS],
      loaded: true,
    })
  },

  setStatusFilter: status => set({ statusFilter: status }),
  setKeyword: keyword => set({ keyword }),

  handleSignatureClick: () => {
    const { onlySignature, selectedFilterTags } = get()
    if (onlySignature && selectedFilterTags.length === 0) {
      set({ onlySignature: false })
    } else {
      set({ selectedFilterTags: [], onlySignature: true })
    }
  },

  toggleSignatureCheck: () => {
    set(s => ({ onlySignature: !s.onlySignature }))
  },

  handleTagClick: (tag: string) => {
    const { onlySignature, selectedFilterTags } = get()
    if (!onlySignature && selectedFilterTags.length === 1 && selectedFilterTags[0] === tag) {
      set({ selectedFilterTags: [] })
    } else {
      set({ onlySignature: false, selectedFilterTags: [tag] })
    }
  },

  toggleTagCheck: (tag: string) => {
    set((s) => {
      const exists = s.selectedFilterTags.includes(tag)
      return {
        selectedFilterTags: exists
          ? s.selectedFilterTags.filter(t => t !== tag)
          : [...s.selectedFilterTags, tag],
      }
    })
  },

  clearFilters: () => set({ selectedFilterTags: [], onlySignature: false, keyword: '' }),

  getById: (id: string) => get().recipes.find(r => r.id === id),

  getCompletedRecipes: () => get().recipes.filter(r => !r.isDraft),

  getDraftRecipes: () => get().recipes.filter(r => Boolean(r.isDraft)),

  getAllIngredientTags: () => {
    const { managedTags, statusFilter } = get()
    const pool = statusFilter === 'draft' ? get().getDraftRecipes() : get().getCompletedRecipes()
    const ordered = [...managedTags]
    const seen = new Set(ordered)
    for (const r of pool) {
      for (const t of r.tags) {
        if (!seen.has(t)) {
          seen.add(t)
          ordered.push(t)
        }
      }
    }
    return ordered
  },

  getVisibleRecipes: () => {
    const { statusFilter, keyword, selectedFilterTags, onlySignature } = get()
    const base = statusFilter === 'draft' ? get().getDraftRecipes() : get().getCompletedRecipes()
    const kw = keyword.trim().toLowerCase()
    const normKw = kw ? normalizeIngredient(kw).standardName.toLowerCase() : ''

    return base.filter((recipe) => {
      if (onlySignature && !recipe.isSignature) return false
      if (!matchesSelectedTags(recipe.tags, selectedFilterTags)) return false
      if (!kw) return true

      const noteText = (recipe.note || recipe.pinnedTip || '').toLowerCase()
      const hitBowl = recipe.ingredientBowls?.some(
        b =>
          b.name.toLowerCase().includes(kw)
          || b.items.some(line => line.toLowerCase().includes(kw)),
      )
      return (
        recipe.title.toLowerCase().includes(kw)
        || noteText.includes(kw)
        || Boolean(hitBowl)
        || recipe.tags.some(t => t.toLowerCase().includes(kw))
        || recipe.ingredients.some(
          i =>
            i.rawName.toLowerCase().includes(kw)
            || i.standardName.toLowerCase().includes(normKw),
        )
      )
    })
  },

  upsertRecipe: async (recipe: Recipe) => {
    const { recipes, managedTags } = get()
    const idx = recipes.findIndex(r => r.id === recipe.id)
    const nextRecipes =
      idx >= 0
        ? recipes.map((r, i) => (i === idx ? recipe : r))
        : [recipe, ...recipes]

    let nextTags = managedTags
    let tagsChanged = false
    for (const rawTag of recipe.tags) {
      const clean = rawTag.trim()
      if (clean && clean !== '全部' && clean !== '招牌' && !nextTags.includes(clean)) {
        nextTags = [...nextTags, clean]
        tagsChanged = true
      }
    }

    set({ recipes: nextRecipes, managedTags: nextTags })
    if (tagsChanged) {
      await repository.saveTags(nextTags)
    }
    await repository.saveRecipe(recipe)
  },

  markRecipeCompleted: async (id: string) => {
    const target = get().recipes.find(r => r.id === id)
    if (!target || target.steps.length === 0) return false
    const updated: Recipe = {
      ...target,
      isDraft: false,
      updatedAt: new Date().toISOString().slice(0, 10),
    }
    await get().upsertRecipe(updated)
    return true
  },

  removeRecipe: async (id: string) => {
    set(s => ({ recipes: s.recipes.filter(r => r.id !== id) }))
    await repository.deleteRecipe(id)
  },

  toggleSignature: async (id: string) => {
    const target = get().recipes.find(r => r.id === id)
    if (!target) return
    await get().upsertRecipe({ ...target, isSignature: !target.isSignature })
  },

  addManagedTag: async (tag: string) => {
    const clean = tag.trim().slice(0, 16)
    if (!clean || clean === '全部' || clean === '招牌') return false
    if (get().managedTags.includes(clean)) return false
    const next = [...get().managedTags, clean]
    set({ managedTags: next })
    await repository.saveTags(next)
    return true
  },

  renameManagedTag: async (oldTag: string, nextTag: string) => {
    const clean = nextTag.trim().slice(0, 16)
    if (!clean || clean === '全部' || clean === '招牌') return false
    const currentTags = get().managedTags
    if (!currentTags.includes(oldTag)) return false
    if (clean === oldTag) return true
    if (currentTags.includes(clean)) return false

    const nextTags = currentTags.map(t => (t === oldTag ? clean : t))
    const changedRecipes: Recipe[] = []
    const nextRecipes = get().recipes.map((r) => {
      if (!r.tags.includes(oldTag)) return r
      const replaced = Array.from(new Set(r.tags.map(t => (t === oldTag ? clean : t))))
      const updated = { ...r, tags: replaced }
      changedRecipes.push(updated)
      return updated
    })

    set(s => ({
      managedTags: nextTags,
      recipes: nextRecipes,
      selectedFilterTags: s.selectedFilterTags.map(t => (t === oldTag ? clean : t)),
    }))
    await repository.saveTags(nextTags)
    for (const r of changedRecipes) {
      await repository.saveRecipe(r)
    }
    return true
  },

  removeManagedTag: async (tag: string) => {
    const next = get().managedTags.filter(t => t !== tag)
    set(s => ({
      managedTags: next,
      selectedFilterTags: s.selectedFilterTags.filter(t => t !== tag),
    }))
    await repository.saveTags(next)
  },

  reorderManagedTags: async (nextTags: string[]) => {
    set({ managedTags: nextTags })
    await repository.saveTags(nextTags)
  },

  mergeImportedData: async (incomingRecipes, incomingTags) => {
    const current = [...get().recipes]
    let added = 0
    let updated = 0

    for (const incoming of incomingRecipes) {
      const idx = current.findIndex(r => r.id === incoming.id || r.title === incoming.title)
      if (idx >= 0) {
        current[idx] = { ...incoming, id: current[idx].id }
        updated += 1
      } else {
        current.unshift(incoming)
        added += 1
      }
    }

    const nextTags = [...get().managedTags]
    for (const t of [...(incomingTags || []), ...incomingRecipes.flatMap(r => r.tags)]) {
      const clean = t.trim()
      if (clean && clean !== '全部' && clean !== '招牌' && !nextTags.includes(clean)) {
        nextTags.push(clean)
      }
    }

    set({ recipes: current, managedTags: nextTags })
    await repository.saveTags(nextTags)
    await repository.saveAllRecipes(current)
    return { added, updated }
  },

  replaceAllRecipes: async (nextRecipes, nextTags) => {
    const tags = nextTags && nextTags.length > 0 ? nextTags : get().managedTags
    set({ recipes: nextRecipes, managedTags: tags })
    await repository.saveTags(tags)
    await repository.saveAllRecipes(nextRecipes)
  },
}))
