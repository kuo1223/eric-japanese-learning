/** 基礎單字、基礎文法 教材解析 */
import { parseLexicon, parseTokens, type Token } from '../lib/content.ts'
import type { Lemma } from '../lib/japanese.ts'
export interface Pic { note?: string; tag?: string; icon?: string; label?: string; num?: number; img?: string; times?: number; color?: string; week?: number; month?: number; day?: number; clock?: [number, number]; half?: 'am' | 'pm' }
export interface Word { id: string; theme: string; lemma: Lemma; pic: Pic; picKey: string; tokens: Token[]; zh: string }
export interface Theme { id: string; ja: string; zh: string; cover: Pic; tip: string; cat: string; words: Word[]; ready: boolean }
/** 類別寫「常用短句：分組」的主題是整句，獨立放在「常用短句」，不列入基礎單字 */
export const PHRASE = '常用短句', isPhraseCat = (cat: string) => cat.startsWith(PHRASE), groupName = (cat: string) => cat.split('：').pop()!
export interface Slot { token: Token; zh: string; pic?: Pic }
export interface Drill { pre: Token[]; post: Token[]; zh: string; slots: Slot[] }
export interface Fill { id: string; pre: Token[]; post: Token[]; ans: Token; others: Token[]; zh: string; why: string }
export interface Lesson { id: string; title: Token[]; zh: string; tip: string; ex: { id: string; pic?: Pic; tokens: Token[]; zh: string }[]; drill?: Drill; fills: Fill[] }
export function parsePic(s: string): Pic {
  let m: RegExpMatchArray | null
  if ((m = s.match(/^n(\d+)$/))) return { num: +m[1] }
  if ((m = s.match(/^x(\d):(.+)$/))) return { times: +m[1], img: m[2] }
  if ((m = s.match(/^c(#\w{6}):(.+)$/))) return { color: m[1], img: m[2] }
  if ((m = s.match(/^w(\d):(.+)$/))) return { week: +m[1], img: m[2] }
  if ((m = s.match(/^e([^:]+):(.+)$/))) return { icon: m[1], label: m[2] }
  if ((m = s.match(/^i([^:]+):(.+)$/))) return { img: m[1], tag: m[2] }
  if ((m = s.match(/^m(\d+)$/))) return { month: +m[1] }
  if ((m = s.match(/^d(\d+)$/))) return { day: +m[1] }
  if ((m = s.match(/^t(\d+):(\d+)$/))) return { clock: [+m[1], +m[2]] }
  if (s === 'am' || s === 'pm') return { half: s }
  if (s[0] === 'e') return { icon: s.slice(1) }
  return { img: s }
}
const cut = (line: string) => line.replace(/\{([^|}]+)\|([^}]+)\}/g, '{$1¦$2}').split('|').map(x => x.replace(/¦/g, '|').trim())
/** has：這張插圖是否已經有檔案。還沒有插圖的主題先不開放 */
export function parseThemes(mainLex: string, ownLex: string, raw: string, has: (img: string) => boolean) {
  const errors: string[] = [], waiting = new Set<string>(), lex = parseLexicon(mainLex + '\n' + ownLex, errors), themes: Theme[] = []; let T: Theme | undefined
  /* 19-1~🍬：有插圖用插圖，還沒有就先用圖示 */
  const pick = (x: string) => { const [img, alt] = x.split('~'); if (!alt || has(img)) return img; waiting.add(img); return 'e' + alt }
  for (const line of raw.split('\n').map(l => l.trim())) {
    if (!line || line.startsWith('//')) continue
    const p = cut(line)
    if (line.startsWith('# ')) { T = { id: p[0].slice(2), ja: p[1], zh: p[2], cover: parsePic(pick(p[3])), tip: p[4], cat: p[5] ?? '其他', words: [], ready: true }; themes.push(T); continue }
    const lemma = lex.get(p[0]); if (!lemma || !T) { errors.push('查無單字：' + line); continue }
    const key = pick(p[1])
    const tokens = parseTokens(p[2], lex, errors), pic = parsePic(key), note = p[1].split('~')[1]?.split(':')[1]; if (note && pic.img) pic.note = note; if (!p[3]) errors.push('缺中文：' + line)
    if (pic.img && !has(pic.img)) { waiting.add(pic.img); if (pic.week === undefined) T.ready = false }
    T.words.push({ id: p[0], theme: T.id, lemma, pic, picKey: key, tokens, zh: p[3] })
  }
  return { lex, themes, errors, waiting }
}
export function parseGrammar(raw: string, lex: Map<string, Lemma>, has: (img: string) => boolean) {
  const errors: string[] = [], waiting = new Set<string>(), out: Lesson[] = []; let L: Lesson | undefined
  const T = (s: string) => s.trim() ? parseTokens(s, lex, errors) : [], pic = (s: string) => { if (!s || s === '-') return undefined; const p = parsePic(s); if (p.img && !has(p.img)) { waiting.add(p.img); return undefined } return p }
  for (const line of raw.split('\n').map(l => l.trim())) {
    if (!line || line.startsWith('//')) continue
    const k = line[0], p = cut(line.slice(1).trim())
    if (k === '#') { L = { id: p[0], title: T(p[1]), zh: p[2], tip: p[3], ex: [], fills: [] }; out.push(L); continue }
    if (!L) { errors.push('不屬於任何課：' + line); continue }
    if (k === '-') { L.ex.push({ id: `${L.id}-${L.ex.length + 1}`, pic: pic(p[0]), tokens: T(p[1]), zh: p[2] }); continue }
    const [a, b] = p[0].split('＿')
    if (k === '~') L.drill = { pre: T(a), post: T(b), zh: p[1], slots: p[2].split(';').map(o => { const [ja, zh, im] = o.split('>'); return { token: T(ja)[0], zh, pic: pic(im) } }) }
    else if (k === '?') { L.fills.push({ id: `${L.id}-q${L.fills.length + 1}`, pre: T(a), post: T(b), ans: T(p[1])[0], others: T(p[2]), zh: p[3], why: p[4] }); if (!p[4]) errors.push('題目缺解析：' + line) }
    else errors.push('看不懂：' + line)
  }
  for (const l of out) if (l.ex.length < 3 || !l.drill || l.fills.length < 3) errors.push('文法課內容不足：' + l.id)
  return { lessons: out, errors, waiting }
}
