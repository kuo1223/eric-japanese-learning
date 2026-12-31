/** 把日文日和與子站的紀錄合在一起看：時間、連續天數、強項弱項、主線進度 */
import raw from './content/plan.txt?raw'
import { lessons, parsed, phrases, vocab, words } from './kotoba/content.ts'
import { C } from './lib/data.ts'
import { level, units } from './kotoba/kana.tsx'
import type { KState } from './kotoba/store.ts'
import { parsePlan, type PDay } from './lib/plan.ts'
import { dayKey, familiar, type Day, type Skill, type State } from './lib/store.ts'

export const plan = parsePlan(raw, parsed.lex)
if (plan.errors.length) console.warn(plan.errors)
export const days = plan.weeks.flatMap(w => w.days), dayOf = (id: string) => days.find(d => d.id === id)
export const nextDay = (s: State): PDay | undefined => days.find(d => !s.path.done[d.id])
export const doneToday = (s: State) => days.filter(d => s.path.done[d.id] && dayKey(new Date(s.path.done[d.id])) === dayKey())

/** 到期的抽查：整週學完滿 7 天、滿 30 天各一次。自行標記完成的（時間是 1）不抽查 */
export function checkDue(s: State, now = Date.now()) {
  for (const w of plan.weeks) {
    const at = w.days.map(d => s.path.done[d.id] ?? 0), t = Math.max(...at), age = (now - t) / 864e5
    if (at.some(x => !x) || t <= 1) continue
    if (age >= 30 ? !s.check[w.n + '-30'] : age >= 7 && !s.check[w.n + '-7']) return { w, days: age >= 30 ? 30 : 7, id: `${w.n}-${age >= 30 ? 30 : 7}` }
  }
}

const zero: Day = { sec: 0, right: 0, total: 0, review: 0, lessons: 0 }
export function dayAll(s: State, k: KState, key = dayKey()): Day { const a = s.days[key] ?? zero, b = k.days[key]; return b ? { ...a, right: a.right + b.right, total: a.total + b.total } : a }
export const sum = (s: State, k: KState, f: keyof Day) => [...new Set([...Object.keys(s.days), ...Object.keys(k.days)])].reduce((a, d) => a + (dayAll(s, k, d)[f] ?? 0), 0)
export function streak(s: State, k: KState) {
  const on = (d: Date) => { const x = dayAll(s, k, dayKey(d)); return x.sec >= 60 || x.total > 0 || x.review > 0 || x.lessons > 0 }
  const d = new Date(); let n = 0; if (!on(d)) d.setDate(d.getDate() - 1)
  while (on(d)) { n++; d.setDate(d.getDate() - 1) } return n
}
/** 兩邊都學過的同一個字只算一次 */
export const known = (s: State, k: KState) => familiar(s) + Object.entries(k.srs).filter(([i, v]) => v.box >= 3 && !((s.srs['w:' + i]?.box ?? 0) >= 3)).length

export interface SkillInfo { id: Skill; name: string; pct: number; n: number; tone: '' | 'good' | 'ok' | 'weak'; tip: string; act: string; to: string }
const NAMES: [Skill, string, string, string, string][] = [
  ['kana', '五十音', '先把標紅的假名練到連對兩次。', '練不熟的字', 'kotoba:kq-weak'], ['word', '單字', '複習時先說出日文，再看答案。', '複習單字', 'review'], ['gram', '文法', '回到答錯的課，重看例句再練一次。', '看基礎文法', 'kotoba:grammar'],
  ['listen', '聽力', '車上多用「中文→日文」模式，聽到就跟著說。', '練聽力', 'kotoba:quiz-listen'], ['talk', '開口說', '說不順的句子，看著中文多說三次。', '練開口說', 'talk']]
/** 至少要有 10 次紀錄才判斷。新功能上線前的舊紀錄，用累計的答對率代替 */
const MIN = 10
export function skills(s: State, k: KState): SkillInfo[] {
  const add = (o: { r: number; w: number }[]) => o.reduce((a, x) => [a[0] + x.r, a[1] + x.r + x.w], [0, 0]), srs = (o: Record<string, { right: number; wrong: number }>) => Object.values(o).map(v => ({ r: v.right, w: v.wrong })), g = Object.values(k.gram)
  const old: Partial<Record<Skill, number[]>> = { kana: add(Object.values(k.kana)), word: add([...srs(Object.fromEntries(Object.entries(s.srs).filter(([i]) => i[0] !== 's'))), ...srs(k.srs)]), gram: [g.reduce((a, x) => a + x.best, 0), g.length * 5] }
  return NAMES.map(([id, name, tip, act, to]) => {
    const h = s.skill[id] ?? '', o = old[id] ?? [0, 0], [r, n] = h.length >= MIN || h.length >= o[1] ? [h.split('1').length - 1, h.length] : o, pct = n ? Math.round(r / n * 100) : 0
    return { id, name, n, pct, tone: n < MIN ? '' : pct >= 85 ? 'good' : pct >= 70 ? 'ok' : 'weak', tip, act, to }
  })
}
export const need = (x: SkillInfo) => MIN - x.n
const chars = units.filter(u => u.kind === 'char').flatMap(u => u.rows.flatMap(r => r.items.map(i => i.k)))
/** 整體進度 */
export const totals = (s: State, k: KState) => [
  { name: '四週主線', v: days.filter(d => s.path.done[d.id]).length, of: days.length, unit: '天' }, { name: '五十音', v: chars.filter(c => level(k, c) === 'good').length, of: chars.length, unit: '個' },
  { name: '基礎單字', v: vocab.filter(w => k.srs[w.id]).length, of: vocab.length, unit: '個' }, { name: '基礎文法', v: lessons.filter(l => k.gram[l.id]).length, of: lessons.length, unit: '課' },
  { name: '常用短句', v: phrases.filter(w => k.srs[w.id]).length, of: phrases.length, unit: '句' }]

/** 學習資源總量：兩個網站合計，重複的只算一次，新增教材後自動更新。單字不含助詞、助動詞、接尾詞、人名和常用短句 */
const PHR = new Set(phrases.map(w => w.lemma.markup))
const kindOf = (...k: string[]) => C.lessons.filter(l => k.includes(l.kind)).length, textOf = (t: { surface: string }[]) => t.map(x => x.surface).join('')
export const resources = {
  words: new Set([...[...C.lex.values()].filter(l => !['p', 'aux', 'suf'].includes(l.pos) && l.id !== 'エリック'), ...vocab.map(w => w.lemma)].map(l => l.markup).filter(m => !PHR.has(m))).size,
  rest: [
    { name: '常用短句', n: phrases.length, unit: '句' },
    { name: '例句', n: new Set([...C.lessons.flatMap(l => l.sentences), ...words, ...lessons.flatMap(l => l.ex)].map(x => textOf(x.tokens))).size, unit: '句' },
    { name: '漢字', n: C.kanji.size, unit: '字' }, { name: '五十音', n: chars.length, unit: '個' },
    { name: '文法句型', n: lessons.length + kindOf('pattern'), unit: '課' }, { name: '情境會話', n: kindOf('dialog'), unit: '篇' }, { name: '短文', n: kindOf('text'), unit: '篇' }],
}
