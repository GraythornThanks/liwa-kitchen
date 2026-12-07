import type { RecipeStep } from '@/types/domain'

export type StepSegment =
  | {
      type: 'text'
      key: string
      content: string
    }
  | {
      type: 'timer'
      key: string
      label: string
      seconds: number
    }

const CN_DIGIT_MAP: Record<string, number> = {
  一: 1,
  二: 2,
  两: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
  十: 10,
}

const INLINE_TIME_RE =
  /(?:(\d+(?:\.\d+)?)\s*(小时|分钟|分半钟?|分(?!熟|之|成|为|开)|秒|min|s|h)|([一二两三四五六七八九十])\s*(小时|分钟|分半钟?))(?![a-zA-Z])/gi

export function unitToSeconds(rawNum: string | number, rawUnit: string): number {
  const num =
    typeof rawNum === 'number'
      ? rawNum
      : (CN_DIGIT_MAP[rawNum] ?? Number.parseFloat(rawNum))
  if (!num || Number.isNaN(num)) return 0
  const unit = rawUnit.toLowerCase()
  if (unit === '小时' || unit === 'h') return Math.round(num * 3600)
  if (unit.startsWith('分半')) return Math.round((num + 0.5) * 60)
  if (unit === '分钟' || unit === '分' || unit === 'min') return Math.round(num * 60)
  return Math.round(num)
}

export function formatDurationBadge(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  if (m >= 60 && m % 60 === 0 && s === 0) {
    return `${m / 60}小时`
  }
  if (m > 0 && s > 0) return `${m}分${s}秒`
  if (m > 0) return `${m}分钟`
  return `${s}秒`
}

/**
 * 将烹饪步骤正文拆分为普通文本片段与可点击直接计时的「时间标签」片段
 */
export function buildStepSegments(step: RecipeStep): StepSegment[] {
  const segments: StepSegment[] = []
  const text = step.text || ''
  const matchedSeconds = new Set<number>()

  let lastIndex = 0
  let matchIdx = 0
  INLINE_TIME_RE.lastIndex = 0

  let match = INLINE_TIME_RE.exec(text)
  while (match !== null) {
    const fullMatch = match[0]
    const rawNum = match[1] || match[3]
    const unit = match[2] || match[4]
    const seconds = unitToSeconds(rawNum, unit)
    const start = match.index

    if (start > lastIndex) {
      segments.push({
        type: 'text',
        key: `s${step.stepNo}-txt-${matchIdx}`,
        content: text.slice(lastIndex, start),
      })
    }

    if (seconds > 0) {
      matchedSeconds.add(seconds)
      segments.push({
        type: 'timer',
        key: `s${step.stepNo}-tm-${matchIdx}`,
        label: fullMatch.replace(/\s+/g, ''),
        seconds,
      })
    } else {
      segments.push({
        type: 'text',
        key: `s${step.stepNo}-raw-${matchIdx}`,
        content: fullMatch,
      })
    }

    lastIndex = start + fullMatch.length
    matchIdx += 1
    match = INLINE_TIME_RE.exec(text)
  }

  if (lastIndex < text.length) {
    segments.push({
      type: 'text',
      key: `s${step.stepNo}-tail`,
      content: text.slice(lastIndex),
    })
  }

  // 若卡片单独设置了不同于正文内的倒计时秒数，在句尾补一枚可点击时间标签
  if (step.timerSeconds && step.timerSeconds > 0 && !matchedSeconds.has(step.timerSeconds)) {
    segments.push({
      type: 'timer',
      key: `s${step.stepNo}-tm-extra`,
      label: formatDurationBadge(step.timerSeconds),
      seconds: step.timerSeconds,
    })
  }

  return segments
}
