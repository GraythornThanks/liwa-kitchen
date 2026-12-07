import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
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
import {
  ArrowLeft,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Flame,
  GripVertical,
  Plus,
  Star,
  Timer,
  Trash2,
  X,
} from 'lucide-react'
import { deviceAdapter } from '@/adapters/device'
import AppShell from '@/components/AppShell'
import StepHeatBadge from '@/components/StepHeatBadge'
import { deriveIngredientsFromBowls, extractTimerSeconds, parseRecipeText } from '@/core/parser'
import { useRecipeStore } from '@/stores/recipeStore'
import { toast } from '@/stores/toastStore'
import {
  STEP_HEAT_OPTIONS,
  type IngredientBowl,
  type Recipe,
  type RecipeStep,
} from '@/types/domain'

const BATCH_NAME_PRESETS = ['腌肉', '料汁', '粉浆', '香料', '调料'] as const

interface BatchDraft {
  uid: string
  name: string
  showPresets: boolean
  items: Array<{ uid: string; text: string }>
}

interface StepDraft {
  uid: string
  text: string
  heat: string
  timerSeconds: number | ''
  showHeatOptions: boolean
  showTimerOptions: boolean
}

let seq = 0
const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${++seq}`

const emptyBatch = (): BatchDraft => ({
  uid: uid('batch'),
  name: '',
  showPresets: false,
  items: [{ uid: uid('item'), text: '' }],
})

const emptyStep = (): StepDraft => ({
  uid: uid('step'),
  text: '',
  heat: '',
  timerSeconds: '',
  showHeatOptions: false,
  showTimerOptions: false,
})

function formatTimerHint(sec: number | ''): string {
  const n = Number(sec)
  if (!n || n <= 0) return ''
  const m = Math.floor(n / 60)
  const s = n % 60
  if (m > 0 && s > 0) return `${m}分${s}秒`
  if (m > 0) return `${m}分钟`
  return `${s}秒`
}

function SortableBatchCard({
  batch,
  index,
  canDrag,
  onChange,
  onRemove,
}: {
  batch: BatchDraft
  index: number
  canDrag: boolean
  onChange: (next: BatchDraft) => void
  onRemove: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: batch.uid,
  })
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 20 : undefined,
    opacity: isDragging ? 0.9 : 1,
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="batch-drag-item bg-surface rounded-2xl p-4 border border-border-warm shadow-xs"
    >
      <div className="flex items-center gap-2 mb-3">
        {canDrag && (
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label="拖动调整顺序"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-ink-muted hover:bg-surface-subtle cursor-grab active:cursor-grabbing shrink-0 touch-none"
          >
            <GripVertical className="w-4 h-4" aria-hidden="true" />
          </button>
        )}

        <span className="px-2.5 py-1 rounded-lg bg-hearth-tint text-hearth text-xs font-bold tabular-nums shrink-0">
          #{index + 1}
        </span>

        <div
          className={`flex-1 min-w-0 rounded-xl pl-3 pr-1 border h-10 flex items-center gap-1 ${
            batch.showPresets
              ? 'bg-surface border-hearth'
              : 'bg-surface-subtle border-border-warm'
          }`}
        >
          <input
            type="text"
            value={batch.name}
            onChange={e => onChange({ ...batch, name: e.target.value })}
            placeholder="分组名（选填）"
            className="flex-1 min-w-0 bg-transparent text-sm text-ink focus:outline-none"
          />
          <button
            type="button"
            onClick={() => onChange({ ...batch, showPresets: !batch.showPresets })}
            aria-label="展开常用分组名"
            className="batch-preset-toggle w-8 h-8 rounded-lg flex items-center justify-center text-ink-muted hover:text-hearth shrink-0 cursor-pointer"
          >
            {batch.showPresets ? (
              <ChevronUp className="w-4 h-4 text-hearth" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={onRemove}
          aria-label="删除该组用料"
          className="w-9 h-9 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0 cursor-pointer"
        >
          <Trash2 className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {batch.showPresets && (
        <div className="flex flex-wrap gap-1.5 mb-3">
          {BATCH_NAME_PRESETS.map(preset => (
            <button
              key={preset}
              type="button"
              onClick={() =>
                onChange({
                  ...batch,
                  name: batch.name === preset ? '' : preset,
                  showPresets: false,
                })
              }
              className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                batch.name === preset
                  ? 'bg-hearth text-white'
                  : 'bg-surface-subtle text-ink border border-border-warm'
              }`}
            >
              {preset}
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-2">
        {batch.items.map((item, iIdx) => (
          <div key={item.uid} className="flex items-center gap-2">
            <input
              type="text"
              value={item.text}
              onChange={(e) => {
                const nextItems = batch.items.map((it, idx) =>
                  idx === iIdx ? { ...it, text: e.target.value } : it,
                )
                onChange({ ...batch, items: nextItems })
              }}
              placeholder="用料"
              className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-surface-subtle border border-border-warm text-sm text-ink focus:outline-none focus:bg-surface focus:border-hearth"
            />
            <button
              type="button"
              onClick={() => {
                if (batch.items.length <= 1) {
                  onChange({ ...batch, items: [{ uid: uid('item'), text: '' }] })
                } else {
                  onChange({
                    ...batch,
                    items: batch.items.filter((_, idx) => idx !== iIdx),
                  })
                }
              }}
              aria-label="删除该项用料"
              className="w-8 h-8 rounded-lg bg-surface-subtle text-ink-muted flex items-center justify-center hover:text-red-600 shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        ))}

        <button
          type="button"
          onClick={() =>
            onChange({
              ...batch,
              items: [...batch.items, { uid: uid('item'), text: '' }],
            })
          }
          className="w-full py-2 rounded-xl border border-dashed border-border-warm text-xs font-semibold text-ink-muted hover:text-hearth hover:border-hearth/40 flex items-center justify-center gap-1 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>添加食材</span>
        </button>
      </div>
    </div>
  )
}

function SortableStepCard({
  step,
  index,
  canDrag,
  onChange,
  onRemove,
}: {
  step: StepDraft
  index: number
  canDrag: boolean
  onChange: (next: StepDraft) => void
  onRemove: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: step.uid,
  })
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 20 : undefined,
    opacity: isDragging ? 0.9 : 1,
  }

  const adjustTimer = (deltaSec: number) => {
    const base = Number(step.timerSeconds) || 0
    const next = Math.max(0, base + deltaSec)
    onChange({ ...step, timerSeconds: next > 0 ? next : '' })
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="step-drag-item bg-surface rounded-2xl p-4 border border-border-warm shadow-xs"
    >
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          {canDrag && (
            <button
              type="button"
              {...attributes}
              {...listeners}
              aria-label="拖动调整步骤顺序"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-ink-muted hover:bg-surface-subtle cursor-grab active:cursor-grabbing touch-none"
            >
              <GripVertical className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
          <span className="w-7 h-7 rounded-full bg-hearth text-white text-xs font-bold tabular-nums flex items-center justify-center">
            {index + 1}
          </span>

          <button
            type="button"
            onClick={() => onChange({ ...step, showHeatOptions: !step.showHeatOptions })}
            aria-label="标注火候"
            className={`step-heat-toggle inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
              step.heat || step.showHeatOptions
                ? 'bg-hearth-tint text-hearth border-hearth/30'
                : 'bg-surface-subtle text-ink-muted border-border-warm'
            }`}
          >
            <Flame className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{step.heat || '火候'}</span>
          </button>

          <button
            type="button"
            onClick={() => onChange({ ...step, showTimerOptions: !step.showTimerOptions })}
            aria-label="设置倒计时"
            className={`step-timer-toggle inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer tabular-nums ${
              step.timerSeconds || step.showTimerOptions
                ? 'bg-hearth-tint text-hearth border-hearth/30'
                : 'bg-surface-subtle text-ink-muted border-border-warm'
            }`}
          >
            <Timer className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{formatTimerHint(step.timerSeconds) || '计时'}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onRemove}
          aria-label="删除该步骤"
          className="w-8 h-8 rounded-xl bg-red-50 text-red-600 flex items-center justify-center cursor-pointer"
        >
          <Trash2 className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {step.showHeatOptions && (
        <div className="flex flex-wrap gap-1.5 mb-3">
          {STEP_HEAT_OPTIONS.map(opt => (
            <button
              key={opt}
              type="button"
              onClick={() => onChange({ ...step, heat: step.heat === opt ? '' : opt })}
              className={`px-2.5 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                step.heat === opt
                  ? 'bg-hearth text-white'
                  : 'bg-surface-subtle text-ink border border-border-warm'
              }`}
            >
              {opt}
            </button>
          ))}
        </div>
      )}

      <textarea
        value={step.text}
        onChange={e => onChange({ ...step, text: e.target.value })}
        onBlur={() => {
          if (step.timerSeconds !== '') return
          const detected = extractTimerSeconds(step.text)
          if (detected) {
            onChange({ ...step, timerSeconds: detected, showTimerOptions: true })
          }
        }}
        rows={3}
        placeholder={`第 ${index + 1} 步做法`}
        className="w-full p-3 rounded-xl bg-surface-subtle border border-border-warm text-sm text-ink leading-relaxed focus:outline-none focus:bg-surface focus:border-hearth resize-y"
      />

      {step.showTimerOptions && (
        <div className="flex flex-wrap items-center gap-2 mt-2.5">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-surface-subtle border border-border-warm">
            <input
              type="number"
              min={0}
              value={step.timerSeconds}
              onChange={(e) => {
                const v = e.target.value === '' ? '' : Math.max(0, Number(e.target.value))
                onChange({ ...step, timerSeconds: v })
              }}
              placeholder="秒"
              className="w-16 bg-transparent text-sm text-ink tabular-nums focus:outline-none min-h-0"
            />
            <span className="text-xs text-ink-muted">秒</span>
          </div>
          {[
            { label: '-30s', delta: -30 },
            { label: '+30s', delta: 30 },
            { label: '+1m', delta: 60 },
            { label: '+5m', delta: 300 },
          ].map(btn => (
            <button
              key={btn.label}
              type="button"
              onClick={() => adjustTimer(btn.delta)}
              className="px-2.5 py-1 rounded-lg bg-surface-subtle border border-border-warm text-xs font-semibold text-ink hover:border-hearth/40 cursor-pointer tabular-nums"
            >
              {btn.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export default function RecipeEditPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const recipes = useRecipeStore(s => s.recipes)
  const managedTags = useRecipeStore(s => s.managedTags)
  const upsertRecipe = useRecipeStore(s => s.upsertRecipe)
  const addManagedTag = useRecipeStore(s => s.addManagedTag)

  const existing = useMemo(() => (id ? recipes.find(r => r.id === id) : undefined), [id, recipes])

  const [editingId, setEditingId] = useState(existing?.id || '')
  const [title, setTitle] = useState(existing?.title || '')
  const [coverImage, setCoverImage] = useState(existing?.coverImage || '')
  const [isSignature, setIsSignature] = useState(Boolean(existing?.isSignature))
  const [isDraftFlag, setIsDraftFlag] = useState(existing ? Boolean(existing.isDraft) : true)
  const [selectedTags, setSelectedTags] = useState<string[]>(existing?.tags || [])
  const [note, setNote] = useState(existing?.note || existing?.pinnedTip || '')

  const [batchCards, setBatchCards] = useState<BatchDraft[]>(() => {
    if (existing?.ingredientBowls && existing.ingredientBowls.length > 0) {
      return existing.ingredientBowls.map(b => ({
        uid: b.id || uid('batch'),
        name: /^(?:碗|材料)\s*\d+$/.test(b.name) ? '' : b.name,
        showPresets: false,
        items:
          b.items.length > 0
            ? b.items.map(text => ({ uid: uid('item'), text }))
            : [{ uid: uid('item'), text: '' }],
      }))
    }
    return [emptyBatch()]
  })

  const [stepCards, setStepCards] = useState<StepDraft[]>(() => {
    if (existing?.steps && existing.steps.length > 0) {
      return existing.steps.map(s => ({
        uid: uid('step'),
        text: s.text,
        heat: s.heat || '',
        timerSeconds: s.timerSeconds ?? '',
        showHeatOptions: Boolean(s.heat),
        showTimerOptions: Boolean(s.timerSeconds && s.timerSeconds > 0),
      }))
    }
    return [emptyStep()]
  })

  const [showPasteDrawer, setShowPasteDrawer] = useState(false)
  const [rawMemo, setRawMemo] = useState('')
  const [showTagDropdown, setShowTagDropdown] = useState(false)
  const [quickTagInput, setQuickTagInput] = useState('')
  const [autoSaveText, setAutoSaveText] = useState('改动自动保存')

  const fileInputRef = useRef<HTMLInputElement>(null)
  const hydratedRef = useRef(false)
  const lastSnapRef = useRef('')

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 160, tolerance: 5 } }),
  )

  const selectableTags = useMemo(() => {
    const merged = [...managedTags]
    for (const r of recipes) {
      for (const t of r.tags) {
        if (!merged.includes(t)) merged.push(t)
      }
    }
    for (const t of selectedTags) {
      if (!merged.includes(t)) merged.push(t)
    }
    return merged
  }, [managedTags, recipes, selectedTags])

  const editBowlCount = useMemo(
    () => batchCards.filter(b => b.name.trim() !== '调料').length,
    [batchCards],
  )

  const collectParts = useCallback(() => {
    let bowlSeq = 0
    const validBatches: IngredientBowl[] = batchCards
      .map(b => ({
        id: b.uid,
        rawName: b.name.trim(),
        items: b.items.map(i => i.text.trim()).filter(Boolean),
      }))
      .filter(b => b.items.length > 0)
      .map((b) => {
        if (b.rawName === '调料') {
          return { id: b.id, name: '调料', items: b.items }
        }
        bowlSeq += 1
        return { id: b.id, name: b.rawName || `碗 ${bowlSeq}`, items: b.items }
      })

    const validSteps: RecipeStep[] = stepCards
      .map(s => ({
        text: s.text.trim(),
        heat: s.heat.trim() || undefined,
        timerSeconds: Number(s.timerSeconds) > 0 ? Number(s.timerSeconds) : undefined,
      }))
      .filter(s => Boolean(s.text))
      .map((s, idx) => ({ stepNo: idx + 1, ...s }))

    return { validBatches, validSteps }
  }, [batchCards, stepCards])

  // Real-time auto-save (debounced 800ms)
  useEffect(() => {
    const { validBatches, validSteps } = collectParts()
    const trimmedTitle = title.trim()
    const snap = JSON.stringify({
      title: trimmedTitle,
      coverImage,
      isSignature,
      isDraftFlag,
      selectedTags,
      note: note.trim(),
      validBatches,
      validSteps,
    })

    if (!hydratedRef.current) {
      hydratedRef.current = true
      lastSnapRef.current = snap
      return
    }
    if (snap === lastSnapRef.current) return
    if (!trimmedTitle) {
      setAutoSaveText('填写菜名后自动保存')
      return
    }

    const handle = window.setTimeout(async () => {
      const targetId = editingId || `private-${Date.now()}`
      if (!editingId) setEditingId(targetId)
      const draftRecipe: Recipe = {
        id: targetId,
        title: trimmedTitle,
        coverImage: coverImage || undefined,
        isPublicDemo: false,
        isDraft: isDraftFlag || undefined,
        isSignature,
        tags: [...selectedTags],
        ingredientBowls: validBatches,
        ingredients: deriveIngredientsFromBowls(validBatches),
        steps: validSteps,
        note: note.trim() || undefined,
        updatedAt: new Date().toISOString().slice(0, 10),
      }
      await upsertRecipe(draftRecipe)
      lastSnapRef.current = snap
      const now = new Date()
      const clock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
      setAutoSaveText(`已自动保存 ${clock}`)
    }, 800)

    return () => window.clearTimeout(handle)
  }, [
    title,
    coverImage,
    isSignature,
    isDraftFlag,
    selectedTags,
    note,
    collectParts,
    editingId,
    upsertRecipe,
  ])

  const commitPendingQuickTag = async (): Promise<string[]> => {
    const clean = quickTagInput.trim().slice(0, 16)
    if (!clean || clean === '全部' || clean === '招牌') return selectedTags
    await addManagedTag(clean)
    const nextTags = selectedTags.includes(clean) ? selectedTags : [...selectedTags, clean]
    setSelectedTags(nextTags)
    setQuickTagInput('')
    return nextTags
  }

  const handleConfirmTags = async () => {
    await commitPendingQuickTag()
    setShowTagDropdown(false)
  }

  const handleApplyMemo = () => {
    if (!rawMemo.trim()) {
      toast('请先粘贴菜谱文本')
      return
    }
    const parsed = parseRecipeText(rawMemo)
    if (parsed.title) setTitle(parsed.title)
    if (parsed.ingredientBowls.length > 0) {
      setBatchCards(
        parsed.ingredientBowls.map(b => ({
          uid: uid('batch'),
          name: /^(?:碗|材料)\s*\d+$/.test(b.name) ? '' : b.name,
          showPresets: false,
          items: b.items.map(text => ({ uid: uid('item'), text })),
        })),
      )
    }
    if (parsed.steps.length > 0) {
      setStepCards(
        parsed.steps.map(s => ({
          uid: uid('step'),
          text: s.text,
          heat: s.heat || '',
          timerSeconds: s.timerSeconds ?? '',
          showHeatOptions: Boolean(s.heat),
          showTimerOptions: Boolean(s.timerSeconds && s.timerSeconds > 0),
        })),
      )
    }
    setShowPasteDrawer(false)
    toast(`已拆解出 ${parsed.ingredientBowls.length} 组用料与 ${parsed.steps.length} 步`, 'success')
  }

  const handleCoverUpload = async (file?: File) => {
    if (!file) return
    try {
      const compressed = await deviceAdapter.compressImageFile(file)
      setCoverImage(compressed)
      toast('成品配图已压缩载入', 'success')
    } catch {
      toast('图片读取失败', 'error')
    }
  }

  const handleBatchDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    setBatchCards((items) => {
      const oldIdx = items.findIndex(i => i.uid === active.id)
      const newIdx = items.findIndex(i => i.uid === over.id)
      return oldIdx >= 0 && newIdx >= 0 ? arrayMove(items, oldIdx, newIdx) : items
    })
  }

  const handleStepDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    setStepCards((items) => {
      const oldIdx = items.findIndex(i => i.uid === active.id)
      const newIdx = items.findIndex(i => i.uid === over.id)
      return oldIdx >= 0 && newIdx >= 0 ? arrayMove(items, oldIdx, newIdx) : items
    })
  }

  const handleSaveFinish = async () => {
    const finalTags = await commitPendingQuickTag()
    const trimmedTitle = title.trim()
    if (!trimmedTitle) {
      toast('请先填写菜谱名称', 'error')
      return
    }
    const { validBatches, validSteps } = collectParts()
    if (validSteps.length === 0) {
      toast('请至少填写 1 步做法', 'error')
      return
    }

    const targetId = editingId || `private-${Date.now()}`
    const finalRecipe: Recipe = {
      id: targetId,
      title: trimmedTitle,
      coverImage: coverImage || undefined,
      isPublicDemo: false,
      isDraft: false,
      isSignature,
      tags: finalTags,
      ingredientBowls: validBatches,
      ingredients: deriveIngredientsFromBowls(validBatches),
      steps: validSteps,
      note: note.trim() || undefined,
      updatedAt: new Date().toISOString().slice(0, 10),
    }

    setIsDraftFlag(false)
    await upsertRecipe(finalRecipe)
    toast('菜谱已保存', 'success')
    navigate(`/recipes/${targetId}`, { replace: true })
  }

  return (
    <AppShell hideNav>
      <div className="pb-28 max-w-3xl mx-auto">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-2 mb-4">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-surface border border-border-warm text-sm font-semibold text-ink cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>{existing ? '编辑食谱' : '新建食谱'}</span>
          </button>

          <span className="text-xs text-ink-muted tabular-nums">{autoSaveText}</span>
        </div>

        {/* Paste text parser drawer */}
        <div className="bg-surface rounded-2xl border border-border-warm mb-4 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowPasteDrawer(v => !v)}
            className="w-full px-4 py-3 flex items-center justify-between text-left cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-hearth-tint text-hearth flex items-center justify-center">
                <ClipboardPaste className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <div className="text-sm font-bold text-ink">粘贴文本拆解</div>
                <div className="text-xs text-ink-muted">备忘录食谱自动拆入分碗用料与步骤</div>
              </div>
            </div>
            {showPasteDrawer ? (
              <ChevronUp className="w-4 h-4 text-ink-muted" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-4 h-4 text-ink-muted" aria-hidden="true" />
            )}
          </button>

          {showPasteDrawer && (
            <div className="px-4 pb-4 flex flex-col gap-2.5 border-t border-border-warm pt-3">
              <textarea
                value={rawMemo}
                onChange={e => setRawMemo(e.target.value)}
                rows={6}
                placeholder="粘贴完整食谱文本"
                className="w-full p-3 rounded-xl bg-surface-subtle border border-border-warm text-sm text-ink focus:outline-none focus:border-hearth"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleApplyMemo}
                  className="px-4 py-2 rounded-xl bg-hearth text-white text-sm font-semibold cursor-pointer"
                >
                  拆解填入下方
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Basic Info card */}
        <section className="bg-surface rounded-2xl p-4 border border-border-warm mb-5 flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="菜谱名称"
              className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-surface-subtle border border-border-warm text-base font-bold text-ink focus:outline-none focus:bg-surface focus:border-hearth"
            />
            <button
              type="button"
              onClick={() => setIsSignature(v => !v)}
              aria-label={isSignature ? '取消招牌' : '设为招牌'}
              className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 cursor-pointer ${
                isSignature
                  ? 'bg-amber-tint border-amber-300 text-amber-600'
                  : 'bg-surface-subtle border-border-warm text-ink-muted'
              }`}
            >
              <Star
                className={`w-5 h-5 ${isSignature ? 'fill-amber-500' : ''}`}
                aria-hidden="true"
              />
            </button>
          </div>

          {/* Cover upload */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={e => void handleCoverUpload(e.target.files?.[0])}
          />
          {coverImage ? (
            <div className="relative rounded-xl overflow-hidden border border-border-warm">
              <img src={coverImage} alt="成品配图" className="w-full max-h-56 object-cover" />
              <div className="absolute top-2 right-2 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-2.5 py-1 rounded-lg bg-ink/75 text-white text-xs font-semibold cursor-pointer"
                >
                  换图
                </button>
                <button
                  type="button"
                  onClick={() => setCoverImage('')}
                  aria-label="移除配图"
                  className="w-7 h-7 rounded-lg bg-ink/75 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-3 rounded-xl border border-dashed border-border-warm bg-surface-subtle/60 text-sm text-ink-muted hover:text-hearth hover:border-hearth/40 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Camera className="w-4 h-4" aria-hidden="true" />
              <span>成品配图（选填）</span>
            </button>
          )}

          {/* Category multi-select dropdown */}
          <div>
            <button
              type="button"
              onClick={() => setShowTagDropdown(v => !v)}
              className={`tag-dropdown-trigger w-full rounded-xl px-3.5 py-2.5 border flex items-center justify-between gap-2 text-left cursor-pointer ${
                showTagDropdown
                  ? 'bg-surface border-hearth'
                  : 'bg-surface-subtle border-border-warm'
              }`}
            >
              <div className="flex-1 min-w-0 flex flex-wrap gap-1.5">
                {selectedTags.length > 0 ? (
                  selectedTags.map(tag => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-hearth-tint text-hearth text-xs font-semibold"
                    >
                      {tag}
                    </span>
                  ))
                ) : (
                  <span className="text-sm text-ink-muted">分类标签（点击下拉多选）</span>
                )}
              </div>
              {showTagDropdown ? (
                <ChevronUp className="w-4 h-4 text-hearth shrink-0" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4 text-ink-muted shrink-0" aria-hidden="true" />
              )}
            </button>

            {showTagDropdown && (
              <div className="mt-2 bg-surface rounded-xl border border-border-warm p-3 flex flex-col gap-3">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-52 overflow-y-auto thin-scroll">
                  {selectableTags.map((tag) => {
                    const active = selectedTags.includes(tag)
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() =>
                          setSelectedTags(prev =>
                            prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag],
                          )
                        }
                        className={`px-2.5 py-2 rounded-xl border text-left text-xs font-semibold flex items-center gap-2 cursor-pointer ${
                          active
                            ? 'bg-hearth-tint border-hearth/40 text-hearth'
                            : 'bg-surface-subtle border-border-warm text-ink'
                        }`}
                      >
                        <span
                          className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                            active
                              ? 'bg-hearth border-hearth text-white'
                              : 'bg-surface border-border-warm'
                          }`}
                        >
                          {active && <Check className="w-3 h-3" aria-hidden="true" />}
                        </span>
                        <span className="truncate">{tag}</span>
                      </button>
                    )
                  })}
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-border-warm">
                  <input
                    type="text"
                    value={quickTagInput}
                    onChange={e => setQuickTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        void handleConfirmTags()
                      }
                    }}
                    placeholder="新建标签"
                    className="flex-1 min-w-0 px-3 py-1.5 rounded-lg bg-surface-subtle border border-border-warm text-sm text-ink focus:outline-none focus:border-hearth"
                  />
                  <button
                    type="button"
                    onClick={() => void handleConfirmTags()}
                    aria-label="确认分类标签"
                    className="w-9 h-9 rounded-lg bg-hearth text-white flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <Check className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </div>

          <textarea
            value={note}
            onChange={e => setNote(e.target.value)}
            rows={2}
            placeholder="心得备注（选填）"
            className="w-full p-3 rounded-xl bg-surface-subtle border border-border-warm text-sm text-ink focus:outline-none focus:bg-surface focus:border-hearth"
          />
        </section>

        {/* Prep Bowls section with dnd-kit */}
        <section className="mb-6">
          <div className="flex items-center justify-between px-1 mb-2.5">
            <h2 className="text-base font-bold text-ink m-0 tabular-nums">
              {editBowlCount > 0 ? `用料（${editBowlCount} 碗）` : '用料'}
            </h2>
            <span className="text-xs text-ink-muted">按装碗顺序分组 · 拖拽排序</span>
          </div>

          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleBatchDragEnd}
          >
            <SortableContext
              items={batchCards.map(b => b.uid)}
              strategy={verticalListSortingStrategy}
            >
              <div className="flex flex-col gap-3">
                {batchCards.map((batch, idx) => (
                  <SortableBatchCard
                    key={batch.uid}
                    batch={batch}
                    index={idx}
                    canDrag={batchCards.length > 1}
                    onChange={next =>
                      setBatchCards(prev => prev.map(b => (b.uid === batch.uid ? next : b)))
                    }
                    onRemove={() =>
                      setBatchCards(prev =>
                        prev.length <= 1 ? [emptyBatch()] : prev.filter(b => b.uid !== batch.uid),
                      )
                    }
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>

          <button
            type="button"
            onClick={() => setBatchCards(prev => [...prev, emptyBatch()])}
            className="mt-3 w-full py-2.5 rounded-2xl border border-dashed border-hearth/50 bg-hearth-tint/50 text-hearth text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>新增一碗 / 调料组</span>
          </button>
        </section>

        {/* Steps section with dnd-kit */}
        <section className="mb-6">
          <div className="flex items-center justify-between px-1 mb-2.5">
            <h2 className="text-base font-bold text-ink m-0 tabular-nums">
              步骤（{stepCards.length}）
            </h2>
            <span className="text-xs text-ink-muted">点击火焰/时钟按需标注</span>
          </div>

          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleStepDragEnd}
          >
            <SortableContext
              items={stepCards.map(s => s.uid)}
              strategy={verticalListSortingStrategy}
            >
              <div className="flex flex-col gap-3">
                {stepCards.map((step, idx) => (
                  <SortableStepCard
                    key={step.uid}
                    step={step}
                    index={idx}
                    canDrag={stepCards.length > 1}
                    onChange={next =>
                      setStepCards(prev => prev.map(s => (s.uid === step.uid ? next : s)))
                    }
                    onRemove={() =>
                      setStepCards(prev =>
                        prev.length <= 1 ? [emptyStep()] : prev.filter(s => s.uid !== step.uid),
                      )
                    }
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>

          <button
            type="button"
            onClick={() => setStepCards(prev => [...prev, emptyStep()])}
            className="mt-3 w-full py-2.5 rounded-2xl border border-dashed border-hearth/50 bg-hearth-tint/50 text-hearth text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>新增一步</span>
          </button>
        </section>
      </div>

      {/* Bottom full-width Save CTA */}
      <div className="fixed bottom-0 left-0 right-0 z-30 bg-surface/95 backdrop-blur-md border-t border-border-warm safe-bottom-bar">
        <div className="max-w-3xl mx-auto px-3 py-2">
          <button
            type="button"
            onClick={() => void handleSaveFinish()}
            className="w-full py-3 rounded-xl bg-hearth hover:bg-hearth-hover text-white font-bold text-base flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Check className="w-5 h-5" aria-hidden="true" />
            <span>完成</span>
          </button>
        </div>
      </div>
    </AppShell>
  )
}
