/** 分段練習：把句子切成可以單獨唸的小段（文節）。詞和後面的助詞、助動詞不拆開，沒有介面相依，可單獨測試。 */
import { PUNCT, sayToken, type Token } from './content.ts'

const SMALL = 'ゃゅょぁぃぅぇぉャュョァィゥェォ'
/** 一拍一拍拆開：拗音算一拍，長音、っ、ん 各算一拍 */
export function moras(tokens: Token[]): string[] {
  const out: string[] = []
  for (const t of tokens) if (!PUNCT.test(t.surface)) for (const c of sayToken(t).replace(/^こん(にち|ばん)は$/, 'こん$1わ')) if (SMALL.includes(c) && out.length) out[out.length - 1] += c; else out.push(c)
  return out
}
/** 接在て形後面、意思已經虛化的動詞 */
const AFTER_TE = new Set(['いる', 'ある', 'みる', 'しまう', 'くれる', 'くる', '来る', 'いく', '行く', 'おく', 'もらう', 'あげる', 'いただく'])
/** 一定要跟著前面的詞才有意思 */
const TAIL = new Set(['よって', 'とって', 'かもしれない', 'という', 'として', 'について'])
const FORMAL = new Set(['こと', 'とき', '時', 'ほう', '方', 'まま', 'ぶん', '後', 'ため', 'もの', 'はず', 'つもり', '前'])
const OPEN = /^[「『（(]+$/
const te = (t: Token) => t.lemma?.pos[0] === 'v' && !!t.form?.name.startsWith('て形')
const plain = (t: Token) => t.lemma?.pos === 'ai' && !t.form || t.lemma?.pos[0] === 'v' && (!t.form || /^(た形|ない形|過去否定)/.test(t.form.name))
/** 前一段是不是在修飾後一段的名詞 */
const modifies = (t: Token) => plain(t) || t.lemma?.pos === 'ren' || t.lemma?.id === 'の' || ['という', 'いう', 'な'].includes(t.surface)

function sticks(t: Token, p: Token, before: Token[]) {
  const l = t.lemma!, pos = l.pos
  if (['p', 'aux', 'suf'].includes(pos) || TAIL.has(t.surface)) return true
  if (pos === 'conj') return !!p.lemma && before.length > 0
  if (p.lemma?.pos === 'ren') return true
  if (['いう', '言う'].includes(t.surface) && p.surface === 'と') return true
  if (l.surface === 'ください' && (te(p) || p.surface === 'を')) return true
  if (te(p) && AFTER_TE.has(l.surface)) return true
  if (l.surface === 'なる' && p.form?.name.startsWith('否定條件')) return true
  if (l.surface === 'ない' && ['で', 'は'].includes(p.surface)) return true
  if (l.surface === 'ある' && p.surface === 'も' && before.at(-2)?.surface === 'で') return true
  return pos === 'n' && FORMAL.has(l.surface) && modifies(p)
}
/** 切成小段。標點跟著前一段，左引號跟著後一段 */
export function chunks(tokens: Token[]): Token[][] {
  if (tokens.some(t => !t.lemma && !PUNCT.test(t.surface))) return []
  const out: Token[][] = []; let cur: Token[] = [], open: Token[] = [], cut = true
  for (const t of tokens) {
    if (OPEN.test(t.surface)) { open.push(t); continue }
    if (!t.lemma) { cur.push(t); if (!/^[」』）)・]+$/.test(t.surface)) cut = true; continue }
    const words = cur.filter(x => x.lemma), p = words.at(-1)
    if (!p || cut || !sticks(t, p, words)) { if (cur.length) out.push(cur); cur = [...open, t] } else cur.push(...open, t)
    open = []; cut = false
  }
  if (cur.length) out.push([...cur, ...open])
  /* 太短的段落單獨唸不自然：短名詞接回修飾它的前一段，「もう一枚」這種接到後一段 */
  const r: Token[][] = []
  for (const c of out) {
    const a = r.at(-1), p = a?.at(-1), n = moras(c).length, h = c.find(t => t.lemma)
    const ok = a && p?.lemma && moras(a).length + n <= 9
    if (ok && (n <= 3 && h?.lemma?.pos === 'n' && modifies(p) || a.length === 1 && p.surface === 'もう' && h?.lemma?.pos === 'num')) a.push(...c); else r.push([...c])
  }
  return r
}
/** 拿掉頭尾的標點，朗讀和顯示才乾淨 */
export function trim(t: Token[]) { let a = 0, b = t.length; while (a < b && PUNCT.test(t[a].surface)) a++; while (b > a && PUNCT.test(t[b - 1].surface)) b--; return t.slice(a, b) }
