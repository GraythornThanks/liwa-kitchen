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

const quietAddPill =
  'btn btn-sm bg-transparent border-dashed border-line text-ink-muted hover:border-rim hover:text-rim'

function SortableBatchCard({
  batch,
  index,
  bowlNo,
  canDrag,
  onChange,
  onRemove,
}: {
  batch: BatchDraft
  index: number
  bowlNo: number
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

  const isShelf = batch.name.trim() === '调料'
  const groupLabel = batch.name.trim() || `碗 ${bowlNo}`

  const updateItem = (iIdx: number, text: string) => {
    const nextItems = batch.items.map((it, idx) => (idx === iIdx ? { ...it, text } : it))
    onChange({ ...batch, items: nextItems })
  }

  const removeItem = (iIdx: number) => {
    if (batch.items.length <= 1) {
      onChange({ ...batch, items: [{ uid: uid('item'), text: '' }] })
    } else {
      onChange({ ...batch, items: batch.items.filter((_, idx) => idx !== iIdx) })
    }
  }

  const addItem = () =>
    onChange({ ...batch, items: [...batch.items, { uid: uid('item'), text: '' }] })

  const dragHandle = canDrag ? (
    <button
      type="button"
      {...attributes}
      {...listeners}
      aria-label={`拖动「${groupLabel}」调整顺序`}
      className="icon-btn shrink-0 cursor-grab active:cursor-grabbing touch-none"
    >
      <GripVertical className="w-4 h-4" aria-hidden="true" />
    </button>
  ) : null

  const nameInput = (
    <input
      type="text"
      value={batch.name}
      onChange={e => onChange({ ...batch, name: e.target.value })}
      placeholder={`碗 ${bowlNo}`}
      aria-label={`第 ${index + 1} 组用料的名字`}
      className="flex-1 min-w-0 bg-transparent focus:outline-none"
    />
  )

  const presetToggle = (
    <button
      type="button"
      onClick={() => onChange({ ...batch, showPresets: !batch.showPresets })}
      aria-label="选常用名字"
      aria-expanded={batch.showPresets}
      className="batch-preset-toggle icon-btn shrink-0"
    >
      {batch.showPresets ? (
        <ChevronUp className="w-5 h-5" aria-hidden="true" />
      ) : (
        <ChevronDown className="w-5 h-5" aria-hidden="true" />
      )}
    </button>
  )

  const removeButton = (
    <button
      type="button"
      onClick={onRemove}
      aria-label={`删除「${groupLabel}」这组用料`}
      className="icon-btn shrink-0"
    >
      <Trash2 className="w-4 h-4" aria-hidden="true" />
    </button>
  )

  const presets = batch.showPresets && (
    <div className="flex flex-wrap gap-1.5 pb-3 mb-3 border-b border-line">
      {BATCH_NAME_PRESETS.map(preset => (
        <button
          key={preset}
          type="button"
          aria-pressed={batch.name === preset}
          onClick={() =>
            onChange({
              ...batch,
              name: batch.name === preset ? '' : preset,
              showPresets: false,
            })
          }
          className={`chip ${
            preset === '调料'
              ? 'text-amber-shelf aria-pressed:bg-amber-shelf aria-pressed:border-amber-shelf aria-pressed:text-white'
              : ''
          }`}
        >
          {preset}
        </button>
      ))}
    </div>
  )

  const itemRows = (
    <div className="flex flex-col gap-2">
      {batch.items.map((item, iIdx) => (
        <div key={item.uid} className="flex items-center gap-1">
          <input
            type="text"
            value={item.text}
            onChange={e => updateItem(iIdx, e.target.value)}
            placeholder="用料"
            aria-label={`${groupLabel}：第 ${iIdx + 1} 样`}
            className={`field flex-1 min-w-0 ${
              isShelf ? '!bg-amber-tint/60 !border-amber-shelf/25 focus:!border-amber-shelf' : ''
            }`}
          />
          <button
            type="button"
            onClick={() => removeItem(iIdx)}
            aria-label={`删除这样${isShelf ? '调料' : '用料'}`}
            className="icon-btn shrink-0 text-ink-muted hover:!text-chili"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  )

  if (isShelf) {
    return (
      <div ref={setNodeRef} style={style} className="batch-drag-item relative">
        <div className="flex items-center gap-0.5 text-ink-muted -mx-2">
          {dragHandle}
          <div className="flex-1 min-w-0 flex items-center font-display text-xl text-amber-shelf pl-1">
            {nameInput}
          </div>
          <span className="hidden sm:inline text-xs text-ink-muted mr-1">直接从柜子里拿，不装碗</span>
          <span className="text-ink-muted">{presetToggle}</span>
          <span className="text-ink-muted [&_.icon-btn:hover]:!text-chili">{removeButton}</span>
        </div>
        <div className="pt-2 pb-3 border-b-[3px] border-amber-shelf">
          {presets}
          {itemRows}
          <button type="button" onClick={addItem} className={`${quietAddPill} mt-2.5`}>
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>添加调料</span>
          </button>
        </div>
      </div>
    )
  }

  return (
    <div ref={setNodeRef} style={style} className="batch-drag-item relative">
      <div className="bowl-rim !justify-start !gap-0 !px-1 !py-0 min-h-12 !text-lg [&_.icon-btn]:text-white [&_.icon-btn:hover]:bg-white/15 [&_.icon-btn:hover]:text-white [&_input::placeholder]:text-white/60">
        {dragHandle}
        <div className={`flex-1 min-w-0 flex items-center ${canDrag ? '' : 'pl-3'}`}>{nameInput}</div>
        {presetToggle}
        {removeButton}
      </div>
      <div className="mx-1.5 -mt-1.5 px-3 pt-4 pb-6 bg-surface border-[1.5px] border-t-0 border-line rounded-b-[2rem]">
        {presets}
        {itemRows}
        <button type="button" onClick={addItem} className={`${quietAddPill} mt-2.5`}>
          <Plus className="w-4 h-4" aria-hidden="true" />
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

  const timerHint = formatTimerHint(step.timerSeconds)

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={`step-drag-item grid grid-cols-[2.5rem_1fr] gap-x-2.5 py-4 border-b border-line last:border-b-0 ${
        isDragging ? 'bg-canvas' : ''
      }`}
    >
      <div className="flex flex-col items-center">
        <span
          aria-hidden="true"
          className="font-display text-[2rem] leading-none text-rim tabular-nums pt-2"
        >
          {index + 1}
        </span>
        {canDrag && (
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label={`拖动第 ${index + 1} 步调整顺序`}
            className="icon-btn mt-1 text-ink-muted cursor-grab active:cursor-grabbing touch-none"
          >
            <GripVertical className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="min-w-0">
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
          aria-label={`第 ${index + 1} 步做法`}
          className="field leading-relaxed resize-y"
        />

        <div className="flex items-center gap-2 mt-2">
          <button
            type="button"
            onClick={() => onChange({ ...step, showHeatOptions: !step.showHeatOptions })}
            aria-label="标注火候"
            aria-expanded={step.showHeatOptions}
            className={`step-heat-toggle chip ${
              step.heat
                ? '!bg-chili-tint !text-chili !border-chili/35 font-bold'
                : step.showHeatOptions
                  ? '!border-chili/50 !text-chili'
                  : 'text-ink-muted'
            }`}
          >
            <Flame className={`w-4 h-4 ${step.heat ? 'fill-current' : ''}`} aria-hidden="true" />
            <span>{step.heat || '火候'}</span>
          </button>

          <button
            type="button"
            onClick={() => onChange({ ...step, showTimerOptions: !step.showTimerOptions })}
            aria-label="设置倒计时"
            aria-expanded={step.showTimerOptions}
            className={`step-timer-toggle chip tabular-nums ${
              timerHint
                ? '!bg-rim-tint !text-rim !border-rim/30 font-bold'
                : step.showTimerOptions
                  ? '!border-rim/50 !text-rim'
                  : 'text-ink-muted'
            }`}
          >
            <Timer className="w-4 h-4" aria-hidden="true" />
            <span>{timerHint || '计时'}</span>
          </button>

          <button
            type="button"
            onClick={onRemove}
            aria-label={`删除第 ${index + 1} 步`}
            className="icon-btn ml-auto -mr-2 text-ink-muted hover:!text-chili"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {step.showHeatOptions && (
          <div className="flex flex-wrap gap-1.5 mt-2.5" role="group" aria-label="火候">
            {STEP_HEAT_OPTIONS.map(opt => (
              <button
                key={opt}
                type="button"
                aria-pressed={step.heat === opt}
                onClick={() => onChange({ ...step, heat: step.heat === opt ? '' : opt })}
                className="chip aria-pressed:bg-chili aria-pressed:border-chili aria-pressed:text-white"
              >
                {opt}
              </button>
            ))}
          </div>
        )}

        {step.showTimerOptions && (
          <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
            <label className="inline-flex items-center gap-1.5">
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={step.timerSeconds}
                onChange={(e) => {
                  const v = e.target.value === '' ? '' : Math.max(0, Number(e.target.value))
                  onChange({ ...step, timerSeconds: v })
                }}
                placeholder="0"
                aria-label="倒计时秒数"
                className="field !w-24 tabular-nums !py-1.5"
              />
              <span className="text-sm text-ink-muted">秒</span>
            </label>
            {[
              { label: '-30秒', delta: -30 },
              { label: '+30秒', delta: 30 },
              { label: '+1分', delta: 60 },
              { label: '+5分', delta: 300 },
            ].map(btn => (
              <button
                key={btn.label}
                type="button"
                onClick={() => adjustTimer(btn.delta)}
                className="btn btn-quiet btn-sm tabular-nums"
              >
                {btn.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </li>
  )
}

/**
 * The editor seeds its form state from the stored recipe once, on mount. When the page is
 * opened directly (refresh / deep link) the store may not be loaded yet, so wait for it.
 */
export default function RecipeEditPage() {
  const { id } = useParams()
  const loaded = useRecipeStore(s => s.loaded)
  const found = useRecipeStore(s => (id ? s.recipes.some(r => r.id === id) : true))
  if (id && !found && !loaded) {
    return (
      <AppShell hideNav>
        <p className="py-24 text-center text-sm text-ink-muted">正在打开菜谱…</p>
      </AppShell>
    )
  }
  return <RecipeEditor key={id || 'new'} />
}

function RecipeEditor() {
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
        showHeatOptions: false,
        showTimerOptions: false,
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
          showHeatOptions: false,
          showTimerOptions: false,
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
        <div className="flex items-center justify-between gap-2 -mx-2 mb-1">
          <button type="button" onClick={() => navigate(-1)} aria-label="返回" className="icon-btn">
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setShowPasteDrawer(v => !v)}
            aria-expanded={showPasteDrawer}
            className={`btn btn-sm ${showPasteDrawer ? 'bg-rim-tint text-rim border-rim/30' : 'btn-quiet'}`}
          >
            <ClipboardPaste className="w-4 h-4" aria-hidden="true" />
            <span>粘贴文本拆解</span>
          </button>
        </div>

        <h1 className="font-display text-[2rem] leading-tight text-rim m-0 mb-4">
          {existing ? '编辑菜谱' : '新建菜谱'}
        </h1>

        {/* Paste text parser drawer */}
        {showPasteDrawer && (
          <section className="mb-6 pb-5 border-b border-line flex flex-col gap-2.5" aria-label="粘贴文本拆解">
            <p className="m-0 text-sm text-ink-muted">
              把备忘录里的整篇菜谱贴进来，会自动拆成分碗用料和步骤，覆盖下面已填的内容。
            </p>
            <textarea
              value={rawMemo}
              onChange={e => setRawMemo(e.target.value)}
              rows={6}
              placeholder="粘贴完整菜谱文本"
              aria-label="菜谱原文"
              className="field resize-y"
            />
            <div className="flex justify-end">
              <button type="button" onClick={handleApplyMemo} className="btn btn-primary btn-sm">
                拆解填入下方
              </button>
            </div>
          </section>
        )}

        {/* Basic info */}
        <section className="mb-8 flex flex-col gap-3" aria-label="基本信息">
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="菜谱名称"
              aria-label="菜谱名称"
              className="field flex-1 min-w-0 !text-lg font-bold !py-3"
            />
            <button
              type="button"
              onClick={() => setIsSignature(v => !v)}
              aria-label={isSignature ? '取消招牌' : '设为招牌'}
              aria-pressed={isSignature}
              className={`icon-btn shrink-0 ${isSignature ? '!text-chili' : 'text-ink-muted'}`}
            >
              <Star className={`w-6 h-6 ${isSignature ? 'fill-chili' : ''}`} aria-hidden="true" />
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
            <div className="relative rounded-xl overflow-hidden border border-line">
              <img src={coverImage} alt="成品配图" className="w-full max-h-56 object-cover" />
              <div className="absolute top-2 right-2 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="btn btn-sm bg-ink/75 text-white hover:bg-ink"
                >
                  换图
                </button>
                <button
                  type="button"
                  onClick={() => setCoverImage('')}
                  aria-label="移除配图"
                  className="icon-btn !w-9 !h-9 bg-ink/75 !text-white hover:!bg-ink"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full min-h-12 rounded-xl border-[1.5px] border-dashed border-line text-sm text-ink-muted hover:text-rim hover:border-rim flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Camera className="w-4 h-4" aria-hidden="true" />
              <span>加一张成品图（选填）</span>
            </button>
          )}

          {/* Category multi-select */}
          <div>
            <button
              type="button"
              onClick={() => setShowTagDropdown(v => !v)}
              aria-expanded={showTagDropdown}
              className={`tag-dropdown-trigger field flex items-center justify-between gap-2 text-left cursor-pointer min-h-12 ${
                showTagDropdown ? '!border-rim' : ''
              }`}
            >
              <span className="flex-1 min-w-0 flex flex-wrap gap-1.5">
                {selectedTags.length > 0 ? (
                  selectedTags.map(tag => (
                    <span
                      key={tag}
                      className="px-2.5 py-0.5 rounded-full bg-rim-tint text-rim text-sm font-semibold"
                    >
                      {tag}
                    </span>
                  ))
                ) : (
                  <span className="text-ink-muted">选分类</span>
                )}
              </span>
              {showTagDropdown ? (
                <ChevronUp className="w-5 h-5 text-rim shrink-0" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-5 h-5 text-ink-muted shrink-0" aria-hidden="true" />
              )}
            </button>

            {showTagDropdown && (
              <div className="mt-3 flex flex-col gap-3">
                <div className="flex flex-wrap gap-1.5 max-h-52 overflow-y-auto thin-scroll" role="group" aria-label="分类">
                  {selectableTags.map((tag) => {
                    const active = selectedTags.includes(tag)
                    return (
                      <button
                        key={tag}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          setSelectedTags(prev =>
                            prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag],
                          )
                        }
                        className="chip"
                      >
                        {active && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                        <span>{tag}</span>
                      </button>
                    )
                  })}
                </div>

                <div className="flex items-center gap-2">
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
                    placeholder="新建分类"
                    aria-label="新建分类"
                    className="field flex-1 min-w-0"
                  />
                  <button
                    type="button"
                    onClick={() => void handleConfirmTags()}
                    className="btn btn-quiet shrink-0"
                  >
                    <Check className="w-4 h-4" aria-hidden="true" />
                    <span>选好了</span>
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
            aria-label="心得备注"
            className="field !border-l-[3px] !border-l-amber-shelf resize-y"
          />
        </section>

        {/* Prep bowls */}
        <section className="mb-8" aria-labelledby="edit-bowls-heading">
          <div className="flex items-baseline justify-between gap-3 mb-3">
            <h2 id="edit-bowls-heading" className="text-base font-bold text-ink m-0 tabular-nums">
              {editBowlCount > 0 ? `用料（${editBowlCount} 碗）` : '用料'}
            </h2>
            <span className="text-xs text-ink-muted text-right">按下锅顺序装碗，按住把手拖动排序</span>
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
              <div className="flex flex-col gap-5">
                {batchCards.map((batch, idx) => (
                  <SortableBatchCard
                    key={batch.uid}
                    batch={batch}
                    index={idx}
                    bowlNo={
                      batchCards.slice(0, idx + 1).filter(b => b.name.trim() !== '调料').length
                    }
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
            className="mt-4 w-full btn border-dashed border-rim/45 text-rim bg-transparent hover:bg-rim-tint"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>再加一碗</span>
          </button>
          <p className="mt-2 mb-0 text-xs text-ink-muted text-center">
            调料不用装碗：把名字选成「调料」，它会单独摆在调料架上。
          </p>
        </section>

        {/* Steps */}
        <section className="mb-6" aria-labelledby="edit-steps-heading">
          <div className="flex items-baseline justify-between gap-3 mb-1">
            <h2 id="edit-steps-heading" className="text-base font-bold text-ink m-0 tabular-nums">
              步骤（{stepCards.length}）
            </h2>
            <span className="text-xs text-ink-muted text-right">需要时再标火候和计时</span>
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
              <ol className="list-none m-0 p-0">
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
              </ol>
            </SortableContext>
          </DndContext>

          <button
            type="button"
            onClick={() => setStepCards(prev => [...prev, emptyStep()])}
            className="mt-2 w-full btn border-dashed border-rim/45 text-rim bg-transparent hover:bg-rim-tint"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>再加一步</span>
          </button>
        </section>
      </div>

      {/* Sticky save bar */}
      <div className="fixed bottom-0 left-0 right-0 z-30 bg-surface border-t border-line safe-bottom-bar">
        <div className="max-w-3xl mx-auto px-3 py-2.5 flex items-center gap-3">
          <span className="flex-1 min-w-0 text-xs text-ink-muted tabular-nums" aria-live="polite">
            {autoSaveText}
          </span>
          <button
            type="button"
            onClick={() => void handleSaveFinish()}
            className="btn btn-primary !min-h-12 px-8 sm:px-10 text-base"
          >
            <Check className="w-5 h-5" aria-hidden="true" />
            <span>完成</span>
          </button>
        </div>
      </div>
    </AppShell>
  )
}
