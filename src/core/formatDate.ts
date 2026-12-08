/** "2026-12-12" → "12月12日 周六" */
export function formatMealDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '')
  if (!m) return iso
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return `${Number(m[2])}月${Number(m[3])}日 周${'日一二三四五六'[d.getDay()]}`
}
