import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Check, Plus, Search } from 'lucide-react'
import AppShell from '@/components/AppShell'
import { countPrepBowls } from '@/core/parser'
import { useKitchenStore } from '@/stores/kitchenStore'
import { useRecipeStore } from '@/stores/recipeStore'
import { toast } from '@/stores/toastStore'

export default function EventMatchPage() {
  const navigate = useNavigate()
  const recipes = useRecipeStore(s => s.recipes)
  const completedRecipes = useMemo(() => recipes.filter(r => !r.isDraft), [recipes])
  const managedTags = useRecipeStore(s => s.managedTags)
  const activeEvent = useKitchenStore(s => s.getActiveEvent())
  const toggleDishInActiveEvent = useKitchenStore(s => s.toggleDishInActiveEvent)

  const [kw, setKw] = useState('')
  const [selectedTag, setSelectedTag] = useState('')

  const orderedSet = useMemo(
    () => new Set((activeEvent?.orderedDishes || []).map(d => d.recipeId)),
    [activeEvent],
  )

  const filtered = useMemo(() => {
    const q = kw.trim().toLowerCase()
    return completedRecipes.filter((r) => {
      if (selectedTag && !r.tags.includes(selectedTag)) return false
      if (!q) return true
      return r.title.toLowerCase().includes(q) || r.tags.some(t => t.toLowerCase().includes(q))
    })
  }, [completedRecipes, kw, selectedTag])

  return (
    <AppShell hideNav>
      <div className="pb-24">
        <div className="flex items-center justify-between gap-2 mb-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-surface border border-border-warm text-sm font-semibold text-ink cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>为「{activeEvent?.title || '饭局'}」选菜</span>
          </button>
          <span className="px-3 py-1 rounded-full bg-hearth-tint text-hearth text-xs font-bold tabular-nums">
            已选 {orderedSet.size} 道
          </span>
        </div>

        <div className="relative mb-3">
          <Search
            className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={kw}
            onChange={e => setKw(e.target.value)}
            placeholder="搜索菜名或分类"
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-surface border border-border-warm text-sm text-ink focus:outline-none focus:border-hearth"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-3 thin-scroll">
          <button
            type="button"
            onClick={() => setSelectedTag('')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border cursor-pointer ${
              !selectedTag
                ? 'bg-hearth text-white border-hearth'
                : 'bg-surface text-ink border-border-warm'
            }`}
          >
            全部
          </button>
          {managedTags.map(tag => (
            <button
              key={tag}
              type="button"
              onClick={() => setSelectedTag(selectedTag === tag ? '' : tag)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border cursor-pointer ${
                selectedTag === tag
                  ? 'bg-hearth text-white border-hearth'
                  : 'bg-surface text-ink border-border-warm'
              }`}
            >
              {tag}
            </button>
          ))}
        </div>

        <div className="recipes-grid-container">
          <div className="recipes-grid">
            {filtered.map((r) => {
              const selected = orderedSet.has(r.id)
              return (
                <div
                  key={r.id}
                  className={`bg-surface rounded-2xl p-3.5 border flex items-center justify-between gap-3 ${
                    selected ? 'border-sage/50 bg-sage-tint/30' : 'border-border-warm'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-ink">{r.title}</div>
                    <div className="text-xs text-ink-muted mt-0.5 tabular-nums">
                      {countPrepBowls(r.ingredientBowls)} 碗备菜 · {r.tags.slice(0, 2).join(' ')}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const status = await toggleDishInActiveEvent(r.id, '主理人')
                      if (status === 'locked') toast('当前饭局已截单', 'error')
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer ${
                      selected
                        ? 'bg-sage text-white'
                        : 'bg-hearth-tint text-hearth hover:bg-hearth hover:text-white'
                    }`}
                  >
                    {selected ? (
                      <>
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>已选</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>点菜</span>
                      </>
                    )}
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      <div className="fixed bottom-0 left-0 right-0 z-30 bg-surface/95 backdrop-blur-md border-t border-border-warm safe-bottom-bar">
        <div className="max-w-lg mx-auto px-3 py-2">
          <button
            type="button"
            onClick={() => navigate('/events')}
            className="w-full py-3 rounded-xl bg-hearth text-white font-bold text-sm cursor-pointer"
          >
            选好了，返回饭局（已选 {orderedSet.size} 道）
          </button>
        </div>
      </div>
    </AppShell>
  )
}
