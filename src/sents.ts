/** 所有可以複習的句子：基礎文法的例句與換字句、課程的句子、每週開口任務。複習卡的鍵是 s: 加上日文標記 */
import { C } from './lib/data.ts'
import { sentItem, type LItem } from './lib/listen.ts'
import { due, get, grade, set, dueIn } from './lib/store.ts'
import { lessons } from './kotoba/content.ts'
import { heard } from './kotoba/grammar.tsx'
import { plan } from './stats.ts'

export interface Sent { item: LItem; note: string }
let map: Map<string, Sent> | undefined
export function sentOf(m: string) {
  if (!map) {
    map = new Map(); const add = (item: LItem, note: string) => { if (item.show && !map!.has(item.m)) map!.set(item.m, { item, note }) }
    for (const l of lessons) for (const x of heard(l)) add(x.item, l.tip)
    for (const w of plan.weeks) for (const x of w.say) add(x, '')
    for (const l of C.lessons) for (const x of l.sentences) add(sentItem(x.tokens, x.zh), '')
  }
  return map.get(m)
}
/** 開口說的自評：沒學過的句子從此排進複習；還沒到期的，說得順不提前升級，說不順就明天再來 */
export function sayGrade(m: string, ok: boolean) {
  if (!sentOf(m)) return
  const k = 's:' + m, o = get().srs[k]
  if (ok && o && !due(get()).includes(k)) return
  void grade(k, ok)
}
/** 學完一課：前幾句例句明天開始複習 */
export function addSents(items: LItem[], n = 3) {
  const srs = { ...get().srs }; for (const x of items.slice(0, n)) if (sentOf(x.m)) srs['s:' + x.m] ??= { box: 0, due: dueIn(1), right: 0, wrong: 0 }
  void set({ srs })
}
