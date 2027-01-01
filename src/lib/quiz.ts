/** 出題。題目是純資料，可直接存進錯題本。 */
import { basic, C, kanaLessons, lessonOf, particles, toKata } from './data.ts'
import { type Lemma } from './japanese.ts'
import { sayToken, spoken, type Token } from './content.ts'

export interface Question {
  id: string; type: 'choice' | 'order' | 'input'; ask: string
  ja?: string; say?: string; options?: string[]; optJa?: boolean; answer: string; full?: string; reveal?: string; zh: string; why: string; keys: string[]; hideJa?: boolean; bind?: number[]
}
export const shuffle = <T,>(a: T[]) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
const mk = (t: Token[]) => t.map(x => x.markup).join('')
const word = (l: Lemma) => 'w:' + l.id
const others = (l: Lemma, pool: Lemma[], n = 3) => { const out: Lemma[] = []; for (const o of [...shuffle(pool.filter(x => x.pos === l.pos)), ...shuffle(pool)]) if (o.id !== l.id && o.kana !== l.kana && o.zh !== l.zh && !out.some(x => x.id === o.id || x.zh === o.zh || x.kana === o.kana)) { out.push(o); if (out.length === n) break } return out }

export const TYPES = [
  { id: 'listen', name: '聽音選字', desc: '聽發音，選出正確的字' }, { id: 'flash', name: '單字翻卡', desc: '看日文回想意思' },
  { id: 'order', name: '句子排列', desc: '把詞組排成句子' }, { id: 'particle', name: '助詞填空', desc: '選出適合的助詞' },
  { id: 'scene', name: '情境選擇', desc: '旅遊與工地該怎麼說' }, { id: 'input', name: '假名輸入', desc: '打出單字讀音' },
  { id: 'kana', name: '五十音聽辨', desc: '聽假名選字' },
]
/** 選項不能露出答案：聽音選字只看漢字，四個選項露出的假名要一樣（高い、安い）；找不到三個就改考意思，題目只給假名 */
const shape = (l: Lemma) => l.surface.replace(/[一-龥々]+/g, '＊'), alike = (l: Lemma, pool: Lemma[]) => others(l, pool.filter(x => x.surface !== l.surface && shape(x) === shape(l)))
const canListen = (l: Lemma, pool: Lemma[]) => hasKanji(l) && alike(l, pool).length === 3
const listen = (l: Lemma, pool: Lemma[]): Question => !canListen(l, pool) ? mean(l, pool) : ({ id: 'listen:' + l.id, type: 'choice', ask: '聽到的是哪一個？', say: l.say, options: shuffle([l, ...alike(l, pool)]).map(x => x.markup), optJa: true, answer: l.markup, reveal: l.markup, zh: l.zh, why: `讀音是「${l.kana}」。${l.note}`, keys: [word(l)] })
const mean = (l: Lemma, pool: Lemma[]): Question => ({ id: 'mean:' + l.id, type: 'choice', ask: '這個詞是什麼意思？', ja: l.kana, say: l.say, options: shuffle([l, ...others(l, pool)]).map(x => x.zh), answer: l.zh, reveal: l.markup, zh: l.zh, why: `讀音是「${l.kana}」。${l.note}`, keys: [word(l)] })
const input = (l: Lemma): Question => ({ id: 'input:' + l.id, type: 'input', ask: '這個詞怎麼唸？請輸入讀音', ja: l.surface, answer: l.kana, reveal: l.markup, say: l.say, zh: l.zh, why: l.note || '可以用平假名、片假名或羅馬字輸入。', keys: [word(l)] })
const kanaQ = (x: { k: string; ro: string }, pool: { k: string; ro: string }[]): Question => ({ id: 'kana:' + x.k, type: 'choice', ask: '聽到的是哪個假名？', say: toKata(x.k), options: shuffle([x, ...shuffle(pool.filter(p => p.ro !== x.ro)).filter((p, i, a) => a.findIndex(q => q.ro === p.ro) === i).slice(0, 3)]).map(p => p.k), optJa: true, answer: x.k, reveal: x.k, zh: '羅馬字：' + x.ro, why: '', keys: ['k:' + x.k] })
const partQ = (p: (typeof particles)[0]): Question => ({ id: p.id, type: 'choice', ask: '空格要填哪個助詞？', ja: mk(p.pre) + '（　）' + mk(p.post), options: shuffle([p.ans, ...p.others]).map(t => t.surface), optJa: true, answer: p.ans.surface, reveal: mk(p.pre) + p.ans.surface + mk(p.post), say: [...p.pre, p.ans, ...p.post].map(spoken).join(''), zh: p.zh, why: p.why, keys: ['w:' + p.ans.lemma!.id], hideJa: false })
const scenes = C.lessons.filter(l => l.choice)
const sceneQ = (l: (typeof scenes)[0]): Question => { const c = l.choice!; return { id: 'scene:' + l.id, type: 'choice', ask: c.q, options: shuffle(c.options.map(mk)), optJa: true, answer: mk(c.options[0]), reveal: mk(c.options[0]), say: c.options[0].map(spoken).join(''), zh: l.zh, why: c.why, keys: [] } }

/** 將詞合併成詞組（名詞＋助詞） */
interface Chunk { m: string; toks: Token[] }
export function chunks(tokens: Token[]): Chunk[] {
  const out: Chunk[] = []
  for (const t of tokens) {
    if (!t.lemma) continue
    const p = t.lemma.pos, last = out[out.length - 1]
    if (last && (['p', 'aux', 'suf'].includes(p) || t.lemma.id.includes('#補助') || t.surface === 'ください' && !last.m.endsWith('を'))) { last.toks.push(t); last.m += t.markup } else out.push({ m: t.markup, toks: [t] })
  }
  return out
}
const orderable = C.lessons.filter(l => l.kind === 'words' || l.kind === 'pattern').flatMap(l => l.sentences).filter((s, i, a) => {
  const c = chunks(s.tokens), inner = c.slice(0, -1)
  return c.length >= 3 && c.length <= 5 && !s.text.includes('、') && !inner.some(x => x.toks.some(t => /^v/.test(t.lemma!.pos))) && a.findIndex(y => y.text === s.text) === i && !s.tokens.some(t => ['と', 'より', 'ので'].includes(t.lemma?.id ?? ''))
})
export const orderQ = (s: { id: string; tokens: Token[]; zh: string }): Question => {
  const c = chunks(s.tokens)
  // 修飾語必須緊接被修飾的詞；其他成分允許換位
  const bind = c.flatMap((x, i) => { const t = x.toks[x.toks.length - 1]; return i < c.length - 1 && (t.surface === 'の' || t.surface === 'な' || ['ai', 'ren'].includes(t.lemma!.pos) || t.lemma!.pos === 'num') ? [i] : [] })
  let o = shuffle(c.map(x => x.m)); if (o.join() === c.map(x => x.m).join()) o = [...o.slice(1), o[0]]
  return { id: 'order:' + s.id, type: 'order', ask: '排成正確的句子', options: o, optJa: true, answer: c.map(x => x.m).join('|'), bind, reveal: mk(s.tokens), say: s.tokens.map(spoken).join(''), zh: s.zh, why: '日文的動詞或「です」放在句尾，助詞跟在名詞後面。', keys: [] }
}
export function checkOrder(q: Question, got: string[]): 'exact' | 'ok' | 'no' {
  const a = q.answer.split('|'); if (got.join('|') === q.answer) return 'exact'
  if (got[got.length - 1] !== a[a.length - 1] || a.some((x, i) => /は$/.test(x) && i === 0 && got[0] !== x)) return 'no'
  if (a[0].endsWith('の') || a[0].endsWith('この')) { const h = a.findIndex(x => /は$/.test(x)); if (h > 0 && got.slice(0, h + 1).join() !== a.slice(0, h + 1).join()) return 'no' }
  return (q.bind ?? []).every(i => { const j = got.indexOf(a[i]); return got[j + 1] === a[i + 1] }) ? 'ok' : 'no'
}
const content = [...C.lex.values()].filter(l => !['p', 'aux', 'suf'].includes(l.pos) && !l.id.includes('#') && l.id !== 'エリック')
const hasKanji = (l: Lemma) => /\p{Script=Han}/u.test(l.surface)

/** 錯題本裡存的是當時的題目；聽音、選意思重新出一次，代號不變才能消掉 */
export const renew = (q: Question): Question => { const [k, id] = q.id.split(/:(.*)/s), l = C.lex.get(id); return l && (k === 'listen' || k === 'mean') ? { ...(k === 'listen' ? listen : mean)(l, content), id: q.id } : { ...q, options: q.options && shuffle(q.options) } }
export function build(kind: string, n = 10): Question[] {
  const take = <T,>(a: T[], k = n) => shuffle(a).slice(0, k)
  if (kind.startsWith('lesson-')) {
    const id = kind.slice(7), kl = kanaLessons.find(k => k.id === id)
    if (kl) { const all = kl.rows.flat().filter(x => !!x) as { k: string; ro: string }[]; return take(all).map(x => kanaQ(x, all)) }
    const l = lessonOf(id); if (!l) return []
    const w = l.kind === 'words' ? l.extra.split(' ').map(x => C.lex.get(x)!) : [...new Set(l.sentences.flatMap(s => s.tokens.map(t => t.lemma)))].filter((x): x is Lemma => !!x && content.includes(x))
    const pool = w.length > 5 ? w : [...w, ...basic], qs: Question[] = shuffle(w).slice(0, 9).map((x, i) => i % 3 === 0 ? listen(x, pool) : i % 3 === 1 ? mean(x, pool) : hasKanji(x) ? input(x) : mean(x, pool))
    const o = orderable.filter(s => s.lesson === id); if (o.length) qs.push(orderQ(shuffle(o)[0])); if (l.choice) qs.push(sceneQ(l)); return qs
  }
  switch (kind) {
    case 'listen': return take(basic.filter(l => canListen(l, basic))).map(l => listen(l, basic))
    case 'order': return take(orderable, 8).map(orderQ)
    case 'particle': return take(particles).map(partQ)
    case 'scene': return take(scenes).map(sceneQ)
    case 'input': return take(basic.filter(hasKanji)).map(input)
    case 'kana': { const all = kanaLessons.flatMap(k => k.rows.flat()).filter(x => !!x) as { k: string; ro: string }[]; return take(all).map(x => kanaQ(x, all.filter(y => /[ァ-ヶ]/.test(y.k) === /[ァ-ヶ]/.test(x.k)))) }
    default: return shuffle([...take(basic.filter(l => canListen(l, basic)), 3).map(l => listen(l, basic)), ...take(basic, 2).map(l => mean(l, basic)), ...take(particles, 2).map(partQ), ...take(orderable, 1).map(orderQ), ...take(scenes, 1).map(sceneQ), ...take(basic.filter(hasKanji), 1).map(input)])
  }
}
export { sayToken }
