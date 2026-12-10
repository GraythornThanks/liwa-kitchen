import { describe, expect, it } from 'vitest'
import { aggregateShoppingList } from '@/core/aggregator'
import { DEFAULT_PANTRY_STAPLES, normalizeIngredient } from '@/core/dict/ingredients'
import { buildFullBackupJson, formatRecipesToMarkdown, parseBackupPayload } from '@/core/exporter'
import { matchRecipesByFridge } from '@/core/matcher'
import {
  countPrepBowls,
  deriveIngredientsFromBowls,
  extractStepHeat,
  parseFreeIngredientLine,
  parseRecipeText,
} from '@/core/parser'
import { DEMO_FRIDGE_ITEMS, DEMO_RECIPES } from '@/core/seed/demoRecipes'
import { detectRecipeTabooConflicts } from '@/core/taboo'
import { buildStepSegments } from '@/core/timerTokens'
import { matchesSelectedTags, useRecipeStore } from '@/stores/recipeStore'
import { STEP_HEAT_OPTIONS } from '@/types/domain'

describe('liwa-kitchen core domain engine', () => {
  it('preserves user-typed ingredient names verbatim while inferring aisle categories', () => {
    expect(normalizeIngredient('豆腐')).toMatchObject({
      standardName: '豆腐',
      category: '豆制品冷藏',
    })
    expect(normalizeIngredient('西红柿')).toMatchObject({
      standardName: '西红柿',
      category: '蔬果区',
    })
    expect(normalizeIngredient('洋芋')).toMatchObject({
      standardName: '洋芋',
      category: '蔬果区',
    })
    expect(normalizeIngredient('耗油')).toMatchObject({
      standardName: '耗油',
      category: '粮油调味',
    })
  })

  it('tokenizes inline time phrases in step text into clickable timer tags', () => {
    const segs = buildStepSegments({
      stepNo: 2,
      text: '茄子切八瓣，大火滚煮 8 分钟至汤白，下豆腐再炖 5 分钟入味，最后 15s 出锅。',
      timerSeconds: 480,
    })
    const timerSegs = segs.filter(s => s.type === 'timer')
    expect(timerSegs).toHaveLength(3)
    expect(timerSegs[0]).toMatchObject({ label: '8分钟', seconds: 480 })
    expect(timerSegs[1]).toMatchObject({ label: '5分钟', seconds: 300 })
    expect(timerSegs[2]).toMatchObject({ label: '15s', seconds: 15 })
  })

  it('supports single-select on tag click and multi-select intersection via checkbox toggle', () => {
    useRecipeStore.setState({ selectedFilterTags: [], onlySignature: false })
    const store = useRecipeStore.getState()

    store.handleTagClick('🐟 鱼')
    expect(useRecipeStore.getState().selectedFilterTags).toEqual(['🐟 鱼'])

    store.handleTagClick('🧈 豆腐')
    expect(useRecipeStore.getState().selectedFilterTags).toEqual(['🧈 豆腐'])

    store.toggleTagCheck('🐟 鱼')
    expect(useRecipeStore.getState().selectedFilterTags).toEqual(['🧈 豆腐', '🐟 鱼'])

    store.handleTagClick('🐷 猪肉')
    expect(useRecipeStore.getState().selectedFilterTags).toEqual(['🐷 猪肉'])
  })

  it('renames a managed tag in place and updates recipes and active filters', async () => {
    useRecipeStore.setState({
      managedTags: ['🐷 猪肉', '🐮 牛肉', '🥬 素菜'],
      selectedFilterTags: ['🐷 猪肉'],
      recipes: [
        {
          ...DEMO_RECIPES[0],
          id: 'r-tag-test',
          tags: ['🐷 猪肉', '🥬 素菜'],
        },
      ],
    })

    const ok = await useRecipeStore.getState().renameManagedTag('🐷 猪肉', '🥓 五花肉')
    expect(ok).toBe(true)
    const next = useRecipeStore.getState()
    expect(next.managedTags).toEqual(['🥓 五花肉', '🐮 牛肉', '🥬 素菜'])
    expect(next.selectedFilterTags).toEqual(['🥓 五花肉'])
    expect(next.recipes[0].tags).toEqual(['🥓 五花肉', '🥬 素菜'])

    // Reject duplicate target name
    expect(await useRecipeStore.getState().renameManagedTag('🐮 牛肉', '🥓 五花肉')).toBe(false)
  })

  it('filters recipes by multi-selected ingredient emoji tags intersection', () => {
    const fishAndTofuHits = DEMO_RECIPES.filter(r =>
      matchesSelectedTags(r.tags, ['🐟 鱼', '🧈 豆腐']),
    )
    expect(fishAndTofuHits).toHaveLength(1)
    expect(fishAndTofuHits[0].title).toBe('奶白鲫鱼豆腐汤')
  })

  it('counts physical prep bowls excluding seasoning shelf and deduplicates bare seasoning names', () => {
    const bowls = [
      { id: 'b1', name: '碗 1', items: ['五花肉 1小块 剁末'] },
      { id: 'b2', name: '碗 2', items: ['螺丝椒 拍松滚刀切'] },
      { id: 'b3', name: '料汁', items: ['生抽 10g', '蚝油 20g'] },
      { id: 'b4', name: '调料', items: ['食盐', '生抽', '蚝油', '老抽'] },
    ]
    expect(countPrepBowls(bowls)).toBe(3)

    const porkLine = parseFreeIngredientLine('五花肉 1小块 剁末')
    expect(porkLine).toMatchObject({ standardName: '五花肉', amount: 1, unit: '小块' })

    const pepperLine = parseFreeIngredientLine('螺丝椒 拍松滚刀切')
    expect(pepperLine).toMatchObject({ standardName: '螺丝椒', amount: null, amountText: '适量' })

    const derived = deriveIngredientsFromBowls(bowls)
    const soyEntries = derived.filter(i => i.standardName === '生抽')
    expect(soyEntries).toHaveLength(1)
    expect(soyEntries[0]).toMatchObject({ amount: 10, unit: 'g' })
    expect(derived.map(i => i.standardName)).toEqual([
      '五花肉',
      '螺丝椒',
      '生抽',
      '蚝油',
      '食盐',
      '老抽',
    ])
  })

  it('parses pasted memo text into bowls, heat badges, and timed steps', () => {
    const raw = `
# 农家辣椒炒肉
碗 1：
五花肉 切薄片
碗 2：
螺丝椒 拍松滚刀切
调料：
食盐、生抽、蚝油
做法：
1. 【中火】起锅下五花肉煸炒 2 分钟出油
2. 【大火】下螺丝椒爆炒 1 分钟调味出锅
    `
    const draft = parseRecipeText(raw)
    expect(draft.title).toBe('农家辣椒炒肉')
    expect(draft.ingredientBowls.map(b => b.name)).toEqual(['碗 1', '碗 2', '调料'])
    expect(draft.steps.map(s => s.heat)).toEqual(['中火', '大火'])
    expect(draft.steps.map(s => s.timerSeconds)).toEqual([120, 60])
    expect(STEP_HEAT_OPTIONS).toContain('大火转小火')
    expect(extractStepHeat('大火烧开转小火慢炖')).toBe('大火转小火')
  })

  it('aggregates shopping list across recipes, scales portions, and flags fridge stock', () => {
    const brisket = DEMO_RECIPES.find(r => r.id === 'demo-zhuhou-brisket')!
    const list = aggregateShoppingList(
      [{ recipe: brisket, portions: 2 }],
      DEFAULT_PANTRY_STAPLES,
      DEMO_FRIDGE_ITEMS,
    )
    const beef = list.find(i => i.standardName === '牛腩')
    expect(beef).toBeDefined()
    expect(beef?.totalAmount).toBe(1200)
    expect(beef?.unit).toBe('g')
  })

  it('matches ready-to-cook and missing-one recipes from virtual fridge', () => {
    const res = matchRecipesByFridge(DEMO_RECIPES, DEMO_FRIDGE_ITEMS, DEFAULT_PANTRY_STAPLES)
    expect(res.length).toBeGreaterThan(0)
    expect(res.some(r => r.status === 'ready' || r.status === 'almost')).toBe(true)
  })

  it('detects dietary taboo conflicts without false oyster-sauce seafood alarms', () => {
    const brisket = DEMO_RECIPES.find(r => r.id === 'demo-zhuhou-brisket')!
    const fishSoup = DEMO_RECIPES.find(r => r.id === 'demo-crucian-tofu-soup')!
    expect(detectRecipeTabooConflicts(brisket, ['小明：海鲜过敏'])).toHaveLength(0)
    expect(detectRecipeTabooConflicts(fishSoup, ['小明：海鲜过敏']).length).toBeGreaterThan(0)
  })

  it('round-trips recipes with heat and bowls via JSON backup and Markdown export', () => {
    const sample = DEMO_RECIPES[0]
    const md = formatRecipesToMarkdown([sample])
    expect(md).toContain('【大火】')
    const json = buildFullBackupJson({
      recipes: [sample],
      tags: ['🐮 牛肉'],
      pantryStaples: DEFAULT_PANTRY_STAPLES,
      friendTaboos: [],
    })
    const restored = parseBackupPayload(json)
    expect(restored.ok).toBe(true)
    expect(restored.recipes[0].steps[0].heat).toBe('大火')
    expect(restored.recipes[0].ingredientBowls.length).toBe(sample.ingredientBowls.length)
  })
})
