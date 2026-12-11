import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Check, Plus, Search, X } from 'lucide-react'
import AppShell from '@/components/AppShell'
import { BowlGlyphs } from '@/components/Bowls'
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
      <div className="pb-28">
        <div className="flex items-center -mx-2 mb-1">
          <button type="button" onClick={() => navigate(-1)} aria-label="返回" className="icon-btn">
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <header className="flex items-end justify-between gap-4 mb-4">
          <div className="min-w-0">
            <h1 className="font-display text-[2rem] leading-none text-rim m-0 lg:text-[2.25rem]">选菜</h1>
            <p className="text-sm text-ink-muted mt-2 mb-0 truncate">给「{activeEvent?.title || '聚餐'}」加菜</p>
          </div>
          <div className="shrink-0 text-right leading-none">
            <span className="text-sm text-ink-muted">已选</span>
            <span className="font-display text-[2rem] text-glaze tabular-nums mx-1">{orderedSet.size}</span>
            <span className="text-sm text-ink-muted">道</span>
          </div>
        </header>

        <div className="relative mb-2">
          <Search
            className="w-[18px] h-[18px] text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={kw}
            onChange={e => setKw(e.target.value)}
            placeholder="搜菜名或分类"
            aria-label="搜索菜谱"
            className="field !rounded-full !pl-10 !pr-10 !py-2.5"
          />
          {kw && (
            <button
              type="button"
              onClick={() => setKw('')}
              aria-label="清空搜索"
              className="absolute right-1 top-1/2 -translate-y-1/2 icon-btn !w-9 !h-9 text-ink-muted"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="sticky top-0 z-20 -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 py-2 mb-1 bg-canvas">
          <div
            role="group"
            aria-label="按分类筛选"
            className="flex gap-1.5 overflow-x-auto no-scrollbar lg:flex-wrap lg:overflow-visible"
          >
            <button type="button" aria-pressed={!selectedTag} onClick={() => setSelectedTag('')} className="chip shrink-0">
              全部
            </button>
            {managedTags.map(tag => (
              <button
                key={tag}
                type="button"
                aria-pressed={selectedTag === tag}
                onClick={() => setSelectedTag(selectedTag === tag ? '' : tag)}
                className="chip shrink-0"
              >
                {tag}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="py-14 text-center">
            <p className="text-[0.9375rem] text-ink m-0">没有找到对应的菜。</p>
            <button
              type="button"
              onClick={() => {
                setKw('')
                setSelectedTag('')
              }}
              className="btn btn-quiet mt-4"
            >
              看全部菜
            </button>
          </div>
        ) : (
          <ul className="list-none m-0 p-0 grid grid-cols-1 md:grid-cols-2 md:gap-x-10 xl:grid-cols-3">
            {filtered.map((r) => {
              const selected = orderedSet.has(r.id)
              const bowls = countPrepBowls(r.ingredientBowls)
              return (
                <li key={r.id} className="flex items-center gap-3 py-3 border-b border-line">
                  <div className="min-w-0 flex-1">
                    <div
                      className={`font-display text-[1.25rem] leading-tight truncate ${
                        selected ? 'text-glaze' : 'text-ink'
                      }`}
                    >
                      {r.title}
                    </div>
                    <div className="flex items-center gap-2.5 mt-1 text-xs text-ink-muted tabular-nums min-w-0">
                      {bowls > 0 ? <BowlGlyphs count={bowls} className="text-rim shrink-0" /> : <span className="shrink-0">只用调料</span>}
                      {r.tags.length > 0 && <span className="truncate">{r.tags.slice(0, 2).join('  ')}</span>}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const status = await toggleDishInActiveEvent(r.id, '主理人')
                      if (status === 'locked') toast('这个聚餐已截单，不能再改菜', 'error')
                    }}
                    aria-pressed={selected}
                    aria-label={selected ? `从聚餐移出 ${r.title}` : `点 ${r.title}`}
                    className={`shrink-0 inline-flex items-center justify-center gap-1 h-9 min-h-0 px-3.5 rounded-full text-[0.8125rem] font-bold cursor-pointer border-[1.5px] transition-colors ${
                      selected
                        ? 'bg-glaze border-glaze text-white'
                        : 'border-rim/40 text-rim hover:bg-rim hover:border-rim hover:text-white'
                    }`}
                  >
                    {selected ? (
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>{selected ? '已选' : '点菜'}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <div className="fixed bottom-0 left-0 right-0 z-30 bg-surface/95 backdrop-blur-md border-t border-line safe-bottom-bar">
        <div className="max-w-lg mx-auto px-3 py-2">
          <button type="button" onClick={() => navigate('/events')} className="btn btn-primary w-full !min-h-12 tabular-nums">
            选好了，回聚餐（{orderedSet.size} 道）
          </button>
        </div>
      </div>
    </AppShell>
  )
}
