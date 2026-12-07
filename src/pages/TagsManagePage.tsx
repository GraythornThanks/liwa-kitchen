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
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: tag })
  const style = { transform: CSS.Transform.toString(transform), transition }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="bg-surface rounded-xl px-3.5 py-2.5 border border-border-warm flex items-center justify-between gap-2"
    >
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={`拖动排序 ${tag}`}
          className="w-8 h-8 rounded-lg flex items-center justify-center text-ink-muted hover:bg-surface-subtle cursor-grab touch-none"
        >
          <GripVertical className="w-4 h-4" aria-hidden="true" />
        </button>
        <span className="text-sm font-semibold text-ink">{tag}</span>
      </div>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`删除分类 ${tag}`}
        className="w-8 h-8 rounded-lg text-ink-muted hover:text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
      >
        <Trash2 className="w-4 h-4" aria-hidden="true" />
      </button>
    </div>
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
        <div className="flex items-center justify-between gap-2 mb-4">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-surface border border-border-warm text-sm font-semibold text-ink cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>分类管理</span>
          </button>
          <span className="text-xs text-ink-muted tabular-nums">共 {managedTags.length} 个分类</span>
        </div>

        <section className="bg-surface rounded-2xl p-4 border border-border-warm mb-4 flex flex-col gap-3">
          <div className="flex flex-wrap gap-1.5">
            {INGREDIENT_EMOJI_PALETTE.map(em => (
              <button
                key={em}
                type="button"
                onClick={() => setPickedEmoji(em)}
                className={`w-9 h-9 rounded-xl text-lg flex items-center justify-center border cursor-pointer ${
                  pickedEmoji === em
                    ? 'bg-hearth-tint border-hearth'
                    : 'bg-surface-subtle border-transparent'
                }`}
              >
                {em}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <span className="w-10 h-10 rounded-xl bg-surface-subtle border border-border-warm flex items-center justify-center text-lg shrink-0">
              {pickedEmoji}
            </span>
            <input
              type="text"
              value={tagName}
              onChange={e => setTagName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleAdd()
              }}
              placeholder="输入新分类名"
              className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-surface-subtle border border-border-warm text-sm text-ink focus:outline-none focus:border-hearth"
            />
            <button
              type="button"
              onClick={() => void handleAdd()}
              className="px-3.5 h-10 rounded-xl bg-hearth text-white text-sm font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>新增</span>
            </button>
          </div>
        </section>

        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={managedTags} strategy={verticalListSortingStrategy}>
            <div className="flex flex-col gap-2">
              {managedTags.map(tag => (
                <SortableTagRow
                  key={tag}
                  tag={tag}
                  onRemove={() => void removeManagedTag(tag)}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      </div>
    </AppShell>
  )
}
