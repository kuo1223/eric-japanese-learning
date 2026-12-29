import lexRaw from '../content/lexicon.txt?raw'
import lessonRaw from '../content/lessons.txt?raw'
import kanjiRaw from '../content/kanji.txt?raw'
import partRaw from '../content/particles.txt?raw'
import { parseContent, parseTokens, type Token } from './content.ts'
import { forms, toHira, type Lemma } from './japanese.ts'

export const C = parseContent(lexRaw, lessonRaw, kanjiRaw)
export const particles = partRaw.split('\n').filter(l => l.trim() && !l.startsWith('//')).map((l, i) => {
  const [q, a, o, zh, why] = l.split('|'), [pre, post] = q.split('＿')
  const T = (s: string) => s.trim() ? parseTokens(s, C.lex, C.errors) : []
  return { id: 'pt' + (i + 1), pre: T(pre), ans: T(a)[0], post: T(post), others: T(o), zh, why }
})
if (C.errors.length) console.warn('教材問題', C.errors)

export const COURSES = [
  { id: 'kana', name: '入門', desc: '平假名、片假名、濁音、拗音' }, { id: 'n5', name: 'N5', desc: '基礎單字、助詞、基本句型、短文' },
  { id: 'n4', name: 'N4', desc: '動詞變化、日常表達、短文' }, { id: 'n3', name: 'N3', desc: '普通形短文、進階表達' },
  { id: 'travel', name: '旅遊', desc: '飯店、餐廳、交通、購物' }, { id: 'pro', name: '專業', desc: '建材、圖面、施工、業主溝通' },
]
export const KIND: Record<string, string> = { kana: '假名', words: '單字', pattern: '句型', dialog: '情境會話', text: '短文' }

const g = (s: string) => s.split('/').map(r => r.split(' ').map(x => { const [k, ro] = x.split(':'); return ro ? { k, ro } : null }))
const H = 'あ:a い:i う:u え:e お:o/か:ka き:ki く:ku け:ke こ:ko/さ:sa し:shi す:su せ:se そ:so/た:ta ち:chi つ:tsu て:te と:to/な:na に:ni ぬ:nu ね:ne の:no/は:ha ひ:hi ふ:fu へ:he ほ:ho/ま:ma み:mi む:mu め:me も:mo/や:ya - ゆ:yu - よ:yo/ら:ra り:ri る:ru れ:re ろ:ro/わ:wa - - - を:o/ん:n - - - -'
const D = 'が:ga ぎ:gi ぐ:gu げ:ge ご:go/ざ:za じ:ji ず:zu ぜ:ze ぞ:zo/だ:da ぢ:ji づ:zu で:de ど:do/ば:ba び:bi ぶ:bu べ:be ぼ:bo/ぱ:pa ぴ:pi ぷ:pu ぺ:pe ぽ:po'
const Y = 'きゃ:kya きゅ:kyu きょ:kyo/しゃ:sha しゅ:shu しょ:sho/ちゃ:cha ちゅ:chu ちょ:cho/にゃ:nya にゅ:nyu にょ:nyo/ひゃ:hya ひゅ:hyu ひょ:hyo/みゃ:mya みゅ:myu みょ:myo/りゃ:rya りゅ:ryu りょ:ryo/ぎゃ:gya ぎゅ:gyu ぎょ:gyo/じゃ:ja じゅ:ju じょ:jo/びゃ:bya びゅ:byu びょ:byo/ぴゃ:pya ぴゅ:pyu ぴょ:pyo'
export const toKata = (s: string) => s.replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 96))
type Row = ({ k: string; ro: string } | null)[]
export interface KanaLesson { id: string; title: string; zh: string; note: string; rows: Row[] }
const kata = (r: Row[]) => r.map(x => x.map(y => y && { k: toKata(y.k), ro: y.ro }))
const h = g(H), d = g(D), y = g(Y)
const both: [string, string, string, Row[]][] = [['1', 'あ〜さ行', '「し」唸 shi。', h.slice(0, 3)], ['2', 'た〜は行', '「ち」唸 chi，「つ」唸 tsu，「ふ」唸 fu。', h.slice(3, 6)], ['3', 'ま〜ん', '「を」和「お」同音，主要當助詞使用。', h.slice(6)], ['4', '濁音・半濁音', '「゛」是濁音，「゜」是半濁音。「ぢ」與「じ」、「づ」與「ず」現在通常同音。', d], ['5', '拗音', '小寫的「ゃゅょ」和前一個假名合成一拍。', y]]
export const kanaLessons: KanaLesson[] = [
  ...both.map(([n, t, note, rows]) => ({ id: 'hira' + n, title: '平假名 ' + t, zh: '', note, rows })),
  ...both.map(([n, t, note, rows]) => ({ id: 'kata' + n, title: '片假名 ' + toKata(t), zh: '', note: toKata(note), rows: kata(rows) })),
]
export interface Item { id: string; course: string; title: string; zh: string; kind: string }
export const items: Item[] = [...kanaLessons.map(k => ({ id: k.id, course: 'kana', title: k.title, zh: '', kind: 'kana' })), ...C.lessons]
export const itemOf = (id: string) => items.find(i => i.id === id)
export const lessonOf = (id: string) => C.lessons.find(l => l.id === id)
export const readings = C.lessons.filter(l => l.kind === 'text')
export const basic = C.lessons.filter(l => l.kind === 'words').flatMap(l => l.extra.split(' ').map(w => C.lex.get(w)!))

/** 個人教材自動斷詞：以字典與變化形做最長比對 */
let idx: Map<string, Token> | undefined
export function segment(text: string, extra: Lemma[] = []): Token[] {
  if (!idx) {
    idx = new Map()
    for (const l of C.lex.values()) for (const f of [{ surface: l.surface, kana: l.kana, markup: l.markup, name: '' }, ...forms(l)]) if (f.surface.length > (l.id.includes('#') ? 99 : 0) && !idx.has(f.surface)) idx.set(f.surface, { surface: f.surface, kana: f.kana, markup: f.markup, lemma: l, form: f.name && f.surface !== l.surface ? f : undefined })
    for (const s of C.lessons.flatMap(l => l.sentences)) for (const t of s.tokens) if (!idx.has(t.surface)) idx.set(t.surface, t)
  }
  const ex = new Map(extra.map(l => [l.surface, { surface: l.surface, kana: l.kana, markup: l.markup, lemma: l } as Token])), out: Token[] = []
  for (let i = 0; i < text.length;) {
    let hit: Token | undefined, n = Math.min(14, text.length - i)
    for (; n > 0 && !hit; n--) hit = ex.get(text.slice(i, i + n)) ?? idx.get(text.slice(i, i + n))
    if (hit) { out.push(hit); i += hit.surface.length; continue }
    const last = out[out.length - 1]
    if (last && !last.lemma) { last.surface += text[i]; last.markup += text[i]; last.kana += text[i] } else out.push({ markup: text[i], surface: text[i], kana: text[i] })
    i++
  }
  return out
}
export const same = (a: string, b: string) => toHira(a) === toHira(b)
