/** 四週主線的解析。教材在 src/content/plan.txt */
import { parseTokens } from './content.ts'
import { sentItem, type LItem } from './listen.ts'
import type { Lemma } from './japanese.ts'

export type Kind = 'kana' | 'gram' | 'words' | 'lesson' | 'talk'
/** 單字的 a、b 是主題裡的第幾個到第幾個，從 1 開始 */
export interface Step { t: Kind; id: string; a: number; b: number }
export interface PDay { id: string; w: number; n: number; steps: Step[]; mission: boolean }
export interface Week { n: number; zh: string; book: string; say: LItem[]; days: PDay[] }
export function parsePlan(raw: string, lex: Map<string, Lemma>) {
  const weeks: Week[] = [], after: [string, string][] = [], errors: string[] = []
  for (const l of raw.split('\n').map(x => x.trim())) {
    if (!l || l.startsWith('//')) continue
    const k = l[0], p = l.slice(1).trim().split('|'), W = weeks.at(-1)
    if (k === '#') weeks.push({ n: +p[0], zh: p[1], book: p[2] ?? '', say: [], days: [] })
    else if (k === '@') after.push([p[0], p[1] ?? ''])
    else if (!W) errors.push('主線：不屬於任何一週：' + l)
    else if (k === '!') { if (!p[1]) errors.push('主線：缺中文：' + l); W.say.push({ ...sentItem(parseTokens(p[0], lex, errors), p[1]), ...(p[2] && { pic: p[2] }) }) }
    else if (k === '=') {
      const steps = p[0].split(/\s+/).map((x): Step => { const [t, id = '', r = ''] = x.split(':'), [a, b] = r.split('-').map(Number); if (!['kana', 'gram', 'words', 'lesson', 'talk'].includes(t) || (t === 'words' && !(a >= 1 && b >= a))) errors.push('主線：看不懂：' + x); return { t: t as Kind, id, a, b } })
      const n = W.days.length + 1; W.days.push({ id: `${W.n}-${n}`, w: W.n, n, steps: steps.filter(s => s.t !== 'talk'), mission: steps.some(s => s.t === 'talk') })
    } else errors.push('主線：看不懂：' + l)
  }
  return { weeks, after, errors }
}
