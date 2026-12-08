import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  DndContext,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ArrowLeft, GripVertical, Plus, Trash2 } from 'lucide-react'
import AppShell from '@/components/AppShell'
import { INGREDIENT_EMOJI_PALETTE } from '@/core/seed/demoRecipes'
import { useRecipeStore } from '@/stores/recipeStore'
import { toast } from '@/stores/toastStore'

function SortableTagRow({ tag, onRemove }: { tag: string; onRemove: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: tag })
  const style = { transform: CSS.Transform.toString(transform), transition }

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={`relative flex items-center gap-1 pl-1 pr-1 py-0.5 bg-surface first:rounded-t-[9px] last:rounded-b-[9px] ${
        isDragging ? 'z-10 rounded-lg ring-2 ring-rim' : 'border-b border-line last:border-b-0'
      }`}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`拖动排序 ${tag}`}
        className="icon-btn shrink-0 text-ink-muted cursor-grab active:cursor-grabbing touch-none"
      >
        <GripVertical className="w-[18px] h-[18px]" aria-hidden="true" />
      </button>
      <span className="flex-1 min-w-0 truncate text-[0.9375rem] font-semibold text-ink">{tag}</span>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`删除分类 ${tag}`}
        className="icon-btn shrink-0 text-ink-muted hover:!text-chili hover:!bg-chili-tint"
      >
        <Trash2 className="w-[18px] h-[18px]" aria-hidden="true" />
      </button>
    </li>
  )
}

export default function TagsManagePage() {
  const navigate = useNavigate()
  const managedTags = useRecipeStore(s => s.managedTags)
  const addManagedTag = useRecipeStore(s => s.addManagedTag)
  const removeManagedTag = useRecipeStore(s => s.removeManagedTag)
  const reorderManagedTags = useRecipeStore(s => s.reorderManagedTags)

  const [pickedEmoji, setPickedEmoji] = useState('🍳')
  const [tagName, setTagName] = useState('')

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 140, tolerance: 5 } }),
  )

  const handleAdd = async () => {
    const clean = tagName.trim()
    if (!clean) {
      toast('请输入分类名称')
      return
    }
    const label = pickedEmoji ? `${pickedEmoji} ${clean}` : clean
    const ok = await addManagedTag(label)
    if (ok) {
      setTagName('')
      toast(`已新增分类：${label}`, 'success')
    } else {
      toast('分类已存在或名称无效', 'error')
    }
  }

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIdx = managedTags.indexOf(String(active.id))
    const newIdx = managedTags.indexOf(String(over.id))
    if (oldIdx >= 0 && newIdx >= 0) {
      void reorderManagedTags(arrayMove(managedTags, oldIdx, newIdx))
    }
  }

  return (
    <AppShell hideNav>
      <div className="max-w-xl mx-auto pb-12">
        <div className="flex items-center gap-1 -mx-2 mb-1">
          <button type="button" onClick={() => navigate(-1)} aria-label="返回" className="icon-btn">
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
        <header className="flex items-baseline justify-between gap-3 mb-6">
          <h1 className="font-display text-[2rem] leading-none text-rim m-0">分类</h1>
          <span className="text-sm text-ink-muted tabular-nums">共 {managedTags.length} 个</span>
        </header>

        <section aria-labelledby="new-tag-heading" className="mb-8">
          <h2 id="new-tag-heading" className="text-base font-bold text-ink m-0 mb-3">
            新建分类
          </h2>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void handleAdd()
            }}
            className="flex items-center gap-2"
          >
            <span
              className="w-11 h-11 rounded-lg bg-surface border-[1.5px] border-line flex items-center justify-center text-xl shrink-0"
              aria-hidden="true"
            >
              {pickedEmoji}
            </span>
            <input
              type="text"
              value={tagName}
              onChange={e => setTagName(e.target.value)}
              placeholder="分类名，如：海鲜"
              aria-label="分类名"
              className="field flex-1 min-w-0"
            />
            <button type="submit" className="btn btn-primary shrink-0">
              <Plus className="w-4 h-4" aria-hidden="true" />
              添加
            </button>
          </form>

          <div className="text-sm text-ink-muted mt-4 mb-2">选一个图标</div>
          <div role="group" aria-label="分类图标" className="flex flex-wrap gap-1.5">
            {INGREDIENT_EMOJI_PALETTE.map(em => (
              <button
                key={em}
                type="button"
                onClick={() => setPickedEmoji(em)}
                aria-pressed={pickedEmoji === em}
                aria-label={`图标 ${em}`}
                className={`w-11 h-11 rounded-full text-xl flex items-center justify-center border-[1.5px] cursor-pointer transition-colors ${
                  pickedEmoji === em
                    ? 'bg-rim-tint border-rim'
                    : 'bg-surface border-transparent hover:border-line'
                }`}
              >
                {em}
              </button>
            ))}
          </div>
        </section>

        <section aria-labelledby="tag-order-heading">
          <h2 id="tag-order-heading" className="text-base font-bold text-ink m-0">
            排序
          </h2>
          <p className="text-sm text-ink-muted mt-1 mb-3">按住左边的把手上下拖，菜本里的分类按这个顺序显示。</p>

          {managedTags.length === 0 ? (
            <p className="text-sm text-ink-muted m-0">还没有分类。在上面建一个，比如「猪肉」或「素菜」。</p>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext items={managedTags} strategy={verticalListSortingStrategy}>
                <ul className="panel list-none m-0 p-0">
                  {managedTags.map(tag => (
                    <SortableTagRow
                      key={tag}
                      tag={tag}
                      onRemove={() => void removeManagedTag(tag)}
                    />
                  ))}
                </ul>
              </SortableContext>
            </DndContext>
          )}
        </section>
      </div>
    </AppShell>
  )
}
